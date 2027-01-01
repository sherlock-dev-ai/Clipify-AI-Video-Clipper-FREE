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
 * Single-pass 9:16 Blur-Fill GL effect for landscape videos with no streamer cam / face.
 * Renders a softly blurred cover-scaled background behind the full uncropped foreground
 * so wide content never suffers from an aggressive 3.16x center zoom.
 */
@UnstableApi
class BlurFillGlEffect(
    private val outWidth: Int = 1080,
    private val outHeight: Int = 1920
) : GlEffect {

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram {
        return BlurFillShaderProgram(useHdr, outWidth, outHeight)
    }

    private class BlurFillShaderProgram(
        useHdr: Boolean,
        private val outWidth: Int,
        private val outHeight: Int
    ) : BaseGlShaderProgram(useHdr, 2) {

        private var glProgram: GlProgram? = null
        private var srcWidth = 1280
        private var srcHeight = 720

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

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            val program = glProgram ?: return
            val srcAspect = srcWidth.toFloat() / srcHeight.toFloat()
            val outAspect = outWidth.toFloat() / outHeight.toFloat()
            try {
                program.use()
                program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
                program.setFloatUniform("uSrcAspect", srcAspect)
                program.setFloatUniform("uOutAspect", outAspect)
                program.setFloatUniform("uTexelX", 1.0f / srcWidth.toFloat())
                program.setFloatUniform("uTexelY", 1.0f / srcHeight.toFloat())
                program.bindAttributesAndUniforms()
                GLES20.glClearColor(0.03f, 0.03f, 0.05f, 1.0f)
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
                uniform float uSrcAspect;
                uniform float uOutAspect;
                uniform float uTexelX;
                uniform float uTexelY;
                varying vec2 vTexCoords;

                vec4 sampleBlurred(vec2 uv) {
                    vec2 r = vec2(uTexelX * 14.0, uTexelY * 14.0);
                    vec4 acc = texture2D(uTexSampler, clamp(uv, 0.0, 1.0)) * 0.20;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(r.x, 0.0), 0.0, 1.0)) * 0.12;
                    acc += texture2D(uTexSampler, clamp(uv - vec2(r.x, 0.0), 0.0, 1.0)) * 0.12;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(0.0, r.y), 0.0, 1.0)) * 0.12;
                    acc += texture2D(uTexSampler, clamp(uv - vec2(0.0, r.y), 0.0, 1.0)) * 0.12;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(r.x, r.y) * 0.85, 0.0, 1.0)) * 0.08;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(-r.x, r.y) * 0.85, 0.0, 1.0)) * 0.08;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(r.x, -r.y) * 0.85, 0.0, 1.0)) * 0.08;
                    acc += texture2D(uTexSampler, clamp(uv + vec2(-r.x, -r.y) * 0.85, 0.0, 1.0)) * 0.08;
                    return vec4(acc.rgb * 0.56, 1.0);
                }

                void main() {
                    // Check if pixel lies inside the fit-centered foreground rectangle
                    vec2 fgUv = vTexCoords;
                    bool inFg = true;
                    if (uSrcAspect > uOutAspect) {
                        float fgH = uOutAspect / uSrcAspect;
                        float fgMinY = (1.0 - fgH) * 0.5;
                        float fgMaxY = fgMinY + fgH;
                        if (vTexCoords.y < fgMinY || vTexCoords.y > fgMaxY) {
                            inFg = false;
                        } else {
                            fgUv.y = (vTexCoords.y - fgMinY) / fgH;
                        }
                    } else {
                        float fgW = uSrcAspect / uOutAspect;
                        float fgMinX = (1.0 - fgW) * 0.5;
                        float fgMaxX = fgMinX + fgW;
                        if (vTexCoords.x < fgMinX || vTexCoords.x > fgMaxX) {
                            inFg = false;
                        } else {
                            fgUv.x = (vTexCoords.x - fgMinX) / fgW;
                        }
                    }

                    if (inFg) {
                        gl_FragColor = texture2D(uTexSampler, clamp(fgUv, 0.0, 1.0));
                        return;
                    }

                    // Cover-scaled blurred background
                    vec2 bgUv = vTexCoords;
                    if (uSrcAspect > uOutAspect) {
                        float spanX = uOutAspect / uSrcAspect;
                        bgUv.x = 0.5 + (vTexCoords.x - 0.5) * spanX;
                    } else {
                        float spanY = uSrcAspect / uOutAspect;
                        bgUv.y = 0.5 + (vTexCoords.y - 0.5) * spanY;
                    }
                    gl_FragColor = sampleBlurred(bgUv);
                }
            """
        }
    }
}
