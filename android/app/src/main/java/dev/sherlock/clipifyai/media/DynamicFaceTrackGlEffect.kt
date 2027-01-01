package dev.sherlock.clipifyai.media

import android.content.Context
import android.opengl.GLES20
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

/**
 * Keyframe for dynamic per-frame horizontal face/subject lock used exclusively
 * by mobile Instant Clips (9:16 portrait reframe from landscape sources).
 */
data class FaceTrackKeyframe(
    val timeUs: Long,
    val centerXNorm: Float,
    val isSceneCut: Boolean = false
)

/**
 * Media3 GL effect that dynamically tracks and locks the 9:16 horizontal crop window
 * onto the detected speaker/subject per frame. Snaps cleanly on scene cuts and
 * smoothly pans within continuous shots — never freezing on an empty wall.
 */
@UnstableApi
class DynamicFaceTrackGlEffect(
    private val keyframes: List<FaceTrackKeyframe>,
    private val outWidth: Int = 1080,
    private val outHeight: Int = 1920
) : GlEffect {

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram {
        return FaceTrackShaderProgram(useHdr, keyframes, outWidth, outHeight)
    }

    private class FaceTrackShaderProgram(
        useHdr: Boolean,
        keyframesInput: List<FaceTrackKeyframe>,
        private val outWidth: Int,
        private val outHeight: Int
    ) : BaseGlShaderProgram(useHdr, 2) {

        private val keyframes: List<FaceTrackKeyframe> =
            if (keyframesInput.isEmpty()) listOf(FaceTrackKeyframe(0L, 0.5f, false))
            else keyframesInput.sortedBy { it.timeUs }

        private var glProgram: GlProgram? = null
        private var srcWidth = 1280
        private var srcHeight = 720
        private var firstFramePtsUs: Long = -1L

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            srcWidth = inputWidth.coerceAtLeast(1)
            srcHeight = inputHeight.coerceAtLeast(1)
            if (glProgram == null) {
                try {
                    glProgram = GlProgram(VERTEX_SHADER, FRAGMENT_SHADER).apply {
                        setBufferAttribute(
                            "aFramePosition",
                            GlUtil.getNormalizedCoordinateBounds(),
                            GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE
                        )
                    }
                } catch (e: Exception) {
                    throw VideoFrameProcessingException(e)
                }
            }
            return Size(outWidth, outHeight)
        }

        private fun resolveCenterX(relTimeUs: Long): Float {
            if (keyframes.size == 1) return keyframes[0].centerXNorm.coerceIn(0f, 1f)
            if (relTimeUs <= keyframes.first().timeUs) return keyframes.first().centerXNorm.coerceIn(0f, 1f)
            if (relTimeUs >= keyframes.last().timeUs) return keyframes.last().centerXNorm.coerceIn(0f, 1f)

            // Binary search for the bracketing keyframes [lo, hi]
            var lo = 0
            var hi = keyframes.lastIndex
            while (hi - lo > 1) {
                val mid = (lo + hi) ushr 1
                if (keyframes[mid].timeUs <= relTimeUs) lo = mid else hi = mid
            }
            val k0 = keyframes[lo]
            val k1 = keyframes[hi]
            // Snap cleanly on scene cuts — never pan across an empty wall between shots!
            if (k1.isSceneCut) {
                return k0.centerXNorm.coerceIn(0f, 1f)
            }
            val dt = (k1.timeUs - k0.timeUs).coerceAtLeast(1L).toFloat()
            val t = ((relTimeUs - k0.timeUs).toFloat() / dt).coerceIn(0f, 1f)
            return (k0.centerXNorm + (k1.centerXNorm - k0.centerXNorm) * t).coerceIn(0f, 1f)
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            val program = glProgram ?: return
            if (firstFramePtsUs < 0L) {
                firstFramePtsUs = presentationTimeUs
            }
            val relPtsUs = (presentationTimeUs - firstFramePtsUs).coerceAtLeast(0L)
            val srcAspect = srcWidth.toFloat() / srcHeight.toFloat()
            val outAspect = outWidth.toFloat() / outHeight.toFloat()
            val centerX = resolveCenterX(relPtsUs)

            val spanX: Float
            val spanY: Float
            if (srcAspect > outAspect) {
                spanX = (outAspect / srcAspect).coerceIn(0.20f, 1.0f)
                spanY = 1.0f
            } else {
                spanX = 1.0f
                spanY = (srcAspect / outAspect).coerceIn(0.20f, 1.0f)
            }

            val halfSpanX = spanX * 0.5f
            val clampedCx = centerX.coerceIn(halfSpanX, 1.0f - halfSpanX)
            val uvMinX = clampedCx - halfSpanX
            val uvMinY = (1.0f - spanY) * 0.5f

            try {
                program.use()
                program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
                program.setFloatUniform("uUvMinX", uvMinX)
                program.setFloatUniform("uUvMinY", uvMinY)
                program.setFloatUniform("uSpanX", spanX)
                program.setFloatUniform("uSpanY", spanY)
                program.bindAttributesAndUniforms()
                GLES20.glClearColor(0f, 0f, 0f, 1f)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            } catch (e: Exception) {
                throw VideoFrameProcessingException(e)
            }
        }

        override fun release() {
            super.release()
            try {
                glProgram?.delete()
            } catch (_: Exception) {}
            glProgram = null
        }

        companion object {
            private const val VERTEX_SHADER = """
                attribute vec4 aFramePosition;
                varying vec2 vTexCoords;
                void main() {
                    gl_Position = aFramePosition;
                    vTexCoords = vec2(aFramePosition.x * 0.5 + 0.5, aFramePosition.y * 0.5 + 0.5);
                }
            """

            private const val FRAGMENT_SHADER = """
                precision mediump float;
                uniform sampler2D uTexSampler;
                uniform float uUvMinX;
                uniform float uUvMinY;
                uniform float uSpanX;
                uniform float uSpanY;
                varying vec2 vTexCoords;
                void main() {
                    vec2 uv = vec2(
                        uUvMinX + vTexCoords.x * uSpanX,
                        uUvMinY + vTexCoords.y * uSpanY
                    );
                    gl_FragColor = texture2D(uTexSampler, clamp(uv, 0.0, 1.0));
                }
            """
        }
    }
}
