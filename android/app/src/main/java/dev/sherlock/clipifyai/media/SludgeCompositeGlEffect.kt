package dev.sherlock.clipifyai.media

import android.content.Context
import android.graphics.SurfaceTexture
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Single-input Sludge split-screen GL compositor that bypasses Media3 1.3.1's buggy
 * DefaultVideoCompositor (which crashes with "Textures are all in use. Please release
 * in-use textures before calling useTexture." across all tiers).
 *
 * Main video flows through a normal single-sequence Media3 Transformer (preserving audio,
 * clipping, and OverlayEffect captions), while the looping background MP4 is decoded on
 * a dedicated MediaCodec -> SurfaceTexture OES texture and composited in ONE shader pass.
 */
@UnstableApi
class SludgeCompositeGlEffect(
    private val bgFile: File,
    private val bgStartMs: Long = 0L,
    private val splitRatio: Int = 50,
    private val swapSplit: Boolean = false,
    private val wholeGameplay: Boolean = false,
    private val outWidth: Int = 1080,
    private val outHeight: Int = 1920
) : GlEffect {

    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram {
        return SludgeCompositeShaderProgram(
            useHdr = useHdr,
            bgFile = bgFile,
            bgStartMs = bgStartMs.coerceAtLeast(0L),
            splitRatio = splitRatio.coerceIn(25, 75),
            swapSplit = swapSplit,
            wholeGameplay = wholeGameplay,
            outWidth = outWidth,
            outHeight = outHeight
        )
    }

    private class SludgeCompositeShaderProgram(
        useHdr: Boolean,
        private val bgFile: File,
        private val bgStartMs: Long,
        private val splitRatio: Int,
        private val swapSplit: Boolean,
        private val wholeGameplay: Boolean,
        private val outWidth: Int,
        private val outHeight: Int
    ) : BaseGlShaderProgram(useHdr, 2) {

        private var glProgram: GlProgram? = null
        private var bgTexId: Int = -1
        private var bgSurfaceTexture: SurfaceTexture? = null
        private var bgSurface: Surface? = null
        private var bgExtractor: MediaExtractor? = null
        private var bgCodec: MediaCodec? = null
        private var bgCallbackThread: HandlerThread? = null
        private val bgFrameAvailable = AtomicBoolean(false)
        private val bgTransformMatrix = FloatArray(16)
        private var hasBgFrame = false

        private var mainWidth = 1280
        private var mainHeight = 720
        private var bgWidth = 720
        private var bgHeight = 640
        private var bgDurationUs = 0L
        private var bgStartPtsUs = 0L
        private var bgDecoderReady = false
        private var firstMainPtsUs = -1L
        private var bgLoopBaseUs = 0L
        private var lastBgDecodedPtsUs = -1L
        private val bufferInfo = MediaCodec.BufferInfo()
        private var bgInputEos = false

        override fun configure(inputWidth: Int, inputHeight: Int): Size {
            mainWidth = inputWidth.coerceAtLeast(1)
            mainHeight = inputHeight.coerceAtLeast(1)
            android.opengl.Matrix.setIdentityM(bgTransformMatrix, 0)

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

            if (!bgDecoderReady && bgFile.exists() && bgFile.length() > 1024) {
                initBgDecoder()
            }
            return Size(outWidth, outHeight)
        }

        private fun initBgDecoder() {
            try {
                val texIds = IntArray(1)
                GLES20.glGenTextures(1, texIds, 0)
                bgTexId = texIds[0]
                GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, bgTexId)
                GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
                GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
                GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)

                val cbThread = HandlerThread("ClipifySludgeBgST").apply { start() }
                bgCallbackThread = cbThread
                val st = SurfaceTexture(bgTexId).apply {
                    setOnFrameAvailableListener({ bgFrameAvailable.set(true) }, Handler(cbThread.looper))
                }
                bgSurfaceTexture = st
                val surf = Surface(st)
                bgSurface = surf

                val extractor = MediaExtractor()
                extractor.setDataSource(bgFile.absolutePath)
                var vTrack = -1
                var vFmt: MediaFormat? = null
                for (i in 0 until extractor.trackCount) {
                    val fmt = extractor.getTrackFormat(i)
                    val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
                    if (mime.startsWith("video/")) {
                        vTrack = i
                        vFmt = fmt
                        break
                    }
                }
                if (vTrack < 0 || vFmt == null) {
                    Log.w(TAG, "Sludge bg has no video track: ${bgFile.name}")
                    extractor.release()
                    return
                }
                extractor.selectTrack(vTrack)
                bgWidth = vFmt.getInteger(MediaFormat.KEY_WIDTH).coerceAtLeast(1)
                bgHeight = vFmt.getInteger(MediaFormat.KEY_HEIGHT).coerceAtLeast(1)
                val rot = if (vFmt.containsKey(MediaFormat.KEY_ROTATION)) vFmt.getInteger(MediaFormat.KEY_ROTATION) else 0
                if (rot == 90 || rot == 270) {
                    val tmp = bgWidth
                    bgWidth = bgHeight
                    bgHeight = tmp
                }
                bgDurationUs = if (vFmt.containsKey(MediaFormat.KEY_DURATION)) vFmt.getLong(MediaFormat.KEY_DURATION) else 0L
                val safeStartUs = if (bgDurationUs > 2_000_000L) {
                    (bgStartMs * 1000L).coerceIn(0L, bgDurationUs - 1_500_000L)
                } else 0L
                if (safeStartUs > 0L) {
                    extractor.seekTo(safeStartUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                }
                bgStartPtsUs = safeStartUs

                val mime = vFmt.getString(MediaFormat.KEY_MIME) ?: "video/avc"
                val codec = MediaCodec.createDecoderByType(mime)
                codec.configure(vFmt, surf, null, 0)
                codec.start()

                bgExtractor = extractor
                bgCodec = codec
                bgDecoderReady = true
                bgInputEos = false
                // Prime first frame quickly
                pumpBgDecoder(targetRelUs = 0L, maxLoops = 24)
            } catch (e: Exception) {
                Log.w(TAG, "Sludge bg decoder init failed: ${e.message}", e)
                releaseBgDecoder()
            }
        }

        private fun pumpBgDecoder(targetRelUs: Long, maxLoops: Int = 10) {
            val codec = bgCodec ?: return
            val extractor = bgExtractor ?: return
            val st = bgSurfaceTexture ?: return

            var loops = 0
            while (loops < maxLoops) {
                loops++
                // 1. Feed input buffers
                if (!bgInputEos) {
                    val inIdx = try { codec.dequeueInputBuffer(1500L) } catch (_: Exception) { -1 }
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)
                        if (inBuf != null) {
                            val sz = extractor.readSampleData(inBuf, 0)
                            if (sz < 0) {
                                // Loop background seamlessly from start!
                                extractor.seekTo(0L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                                val sz2 = extractor.readSampleData(inBuf, 0)
                                if (sz2 >= 0) {
                                    val pts = extractor.sampleTime.coerceAtLeast(0L)
                                    val baseAdvance = if (bgDurationUs > 0L) bgDurationUs else (lastBgDecodedPtsUs + 33_333L).coerceAtLeast(1_000_000L)
                                    bgLoopBaseUs += baseAdvance
                                    codec.queueInputBuffer(inIdx, 0, sz2, bgLoopBaseUs + pts, 0)
                                    extractor.advance()
                                } else {
                                    codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                    bgInputEos = true
                                }
                            } else {
                                val pts = extractor.sampleTime.coerceAtLeast(0L)
                                codec.queueInputBuffer(inIdx, 0, sz, bgLoopBaseUs + pts, 0)
                                extractor.advance()
                            }
                        }
                    }
                }

                // 2. Drain output buffers up to targetRelUs
                val outIdx = try { codec.dequeueOutputBuffer(bufferInfo, 2500L) } catch (_: Exception) { MediaCodec.INFO_TRY_AGAIN_LATER }
                if (outIdx >= 0) {
                    val pts = bufferInfo.presentationTimeUs - bgStartPtsUs
                    val shouldRender = !hasBgFrame || pts >= targetRelUs - 18_000L
                    codec.releaseOutputBuffer(outIdx, shouldRender)
                    if (shouldRender) {
                        lastBgDecodedPtsUs = pts
                        // Briefly wait for SurfaceTexture latch when priming or stepping
                        var waited = 0
                        while (!bgFrameAvailable.get() && waited < 10) {
                            try { Thread.sleep(2) } catch (_: InterruptedException) { break }
                            waited++
                        }
                        if (bgFrameAvailable.getAndSet(false)) {
                            try {
                                st.updateTexImage()
                                st.getTransformMatrix(bgTransformMatrix)
                                hasBgFrame = true
                            } catch (_: Exception) {}
                        }
                        if (pts >= targetRelUs - 18_000L) break
                    }
                } else if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                    if (hasBgFrame && loops >= 3) break
                }
            }
            if (bgFrameAvailable.getAndSet(false)) {
                try {
                    st.updateTexImage()
                    st.getTransformMatrix(bgTransformMatrix)
                    hasBgFrame = true
                } catch (_: Exception) {}
            }
        }

        override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
            val program = glProgram ?: return
            if (firstMainPtsUs < 0L) firstMainPtsUs = presentationTimeUs
            val relPtsUs = (presentationTimeUs - firstMainPtsUs).coerceAtLeast(0L)

            if (bgDecoderReady && (!hasBgFrame || relPtsUs > lastBgDecodedPtsUs + 16_000L)) {
                try {
                    pumpBgDecoder(targetRelUs = relPtsUs, maxLoops = if (!hasBgFrame) 24 else 6)
                } catch (e: Exception) {
                    Log.w(TAG, "Bg frame step warning: ${e.message}")
                }
            }

            // Compute top/bottom split fraction in GL UV space (y=1 top, y=0 bottom)
            val mainFrac = (splitRatio / 100f).coerceIn(0.25f, 0.75f)
            val topFrac = if (swapSplit) (1f - mainFrac) else mainFrac
            val seamY = 1f - topFrac // boundary in GL coordinates (bottom of top panel)

            val topH = (outHeight * topFrac).coerceAtLeast(1f)
            val botH = (outHeight * (1f - topFrac)).coerceAtLeast(1f)
            val mainAspect = mainWidth.toFloat() / mainHeight.toFloat()
            val bgAspect = bgWidth.toFloat() / bgHeight.toFloat()
            val mainPanelAspect = outWidth.toFloat() / (if (swapSplit) botH else topH)
            val bgPanelAspect = outWidth.toFloat() / (if (swapSplit) topH else botH)

            try {
                program.use()
                program.setSamplerTexIdUniform("uMainTex", inputTexId, 0)
                if (bgTexId >= 0) {
                    program.setSamplerTexIdUniform("uBgTex", bgTexId, 1)
                }
                program.setFloatsUniform("uBgTexTransform", bgTransformMatrix)
                program.setFloatUniform("uSeamY", seamY)
                program.setFloatUniform("uSwapSplit", if (swapSplit) 1f else 0f)
                program.setFloatUniform("uWholeMain", if (wholeGameplay) 1f else 0f)
                program.setFloatUniform("uHasBg", if (hasBgFrame && bgTexId >= 0) 1f else 0f)
                program.setFloatUniform("uMainAspect", mainAspect)
                program.setFloatUniform("uBgAspect", bgAspect)
                program.setFloatUniform("uMainPanelAspect", mainPanelAspect)
                program.setFloatUniform("uBgPanelAspect", bgPanelAspect)
                program.bindAttributesAndUniforms()
                GLES20.glClearColor(0.03f, 0.03f, 0.05f, 1.0f)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
                GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            } catch (e: Exception) {
                throw VideoFrameProcessingException(e)
            }
        }

        private fun releaseBgDecoder() {
            bgDecoderReady = false
            hasBgFrame = false
            try { bgCodec?.stop() } catch (_: Exception) {}
            try { bgCodec?.release() } catch (_: Exception) {}
            bgCodec = null
            try { bgExtractor?.release() } catch (_: Exception) {}
            bgExtractor = null
            try { bgSurface?.release() } catch (_: Exception) {}
            bgSurface = null
            try { bgSurfaceTexture?.release() } catch (_: Exception) {}
            bgSurfaceTexture = null
            try { bgCallbackThread?.quitSafely() } catch (_: Exception) {}
            bgCallbackThread = null
            if (bgTexId >= 0) {
                try { GLES20.glDeleteTextures(1, intArrayOf(bgTexId), 0) } catch (_: Exception) {}
                bgTexId = -1
            }
        }

        override fun release() {
            super.release()
            releaseBgDecoder()
            try { glProgram?.delete() } catch (_: Exception) {}
            glProgram = null
        }

        companion object {
            private const val TAG = "ClipifySludgeGL"

            private const val VERTEX_SHADER = """
                attribute vec4 aFramePosition;
                varying vec2 vTexCoords;
                void main() {
                    gl_Position = aFramePosition;
                    vTexCoords = vec2(aFramePosition.x * 0.5 + 0.5, aFramePosition.y * 0.5 + 0.5);
                }
            """

            private const val FRAGMENT_SHADER = """
                #extension GL_OES_EGL_image_external : require
                precision mediump float;
                uniform sampler2D uMainTex;
                uniform samplerExternalOES uBgTex;
                uniform mat4 uBgTexTransform;
                uniform float uSeamY;
                uniform float uSwapSplit;
                uniform float uWholeMain;
                uniform float uHasBg;
                uniform float uMainAspect;
                uniform float uBgAspect;
                uniform float uMainPanelAspect;
                uniform float uBgPanelAspect;
                varying vec2 vTexCoords;

                vec2 coverUv(vec2 uv, float srcAspect, float dstAspect) {
                    if (srcAspect > dstAspect) {
                        float spanX = dstAspect / srcAspect;
                        return vec2(0.5 + (uv.x - 0.5) * spanX, uv.y);
                    } else {
                        float spanY = srcAspect / dstAspect;
                        return vec2(uv.x, 0.5 + (uv.y - 0.5) * spanY);
                    }
                }

                void main() {
                    bool isTop = vTexCoords.y >= uSeamY;
                    bool isMainPanel = (uSwapSplit > 0.5) ? (!isTop) : isTop;
                    float localY = isTop
                        ? ((vTexCoords.y - uSeamY) / max(0.001, 1.0 - uSeamY))
                        : (vTexCoords.y / max(0.001, uSeamY));
                    vec2 localUv = vec2(vTexCoords.x, clamp(localY, 0.0, 1.0));

                    if (isMainPanel) {
                        if (uWholeMain > 0.5 && uMainAspect > uMainPanelAspect) {
                            float fgH = uMainPanelAspect / uMainAspect;
                            float fgMinY = (1.0 - fgH) * 0.5;
                            float fgMaxY = fgMinY + fgH;
                            if (localUv.y < fgMinY || localUv.y > fgMaxY) {
                                vec2 bUv = coverUv(localUv, uMainAspect, uMainPanelAspect);
                                gl_FragColor = vec4(texture2D(uMainTex, clamp(bUv, 0.0, 1.0)).rgb * 0.35, 1.0);
                            } else {
                                vec2 fUv = vec2(localUv.x, (localUv.y - fgMinY) / fgH);
                                gl_FragColor = texture2D(uMainTex, clamp(fUv, 0.0, 1.0));
                            }
                        } else {
                            vec2 mUv = coverUv(localUv, uMainAspect, uMainPanelAspect);
                            gl_FragColor = texture2D(uMainTex, clamp(mUv, 0.0, 1.0));
                        }
                    } else {
                        if (uHasBg > 0.5) {
                            vec2 bUv = coverUv(localUv, uBgAspect, uBgPanelAspect);
                            vec2 stUv = (uBgTexTransform * vec4(clamp(bUv, 0.0, 1.0), 0.0, 1.0)).xy;
                            gl_FragColor = texture2D(uBgTex, clamp(stUv, 0.0, 1.0));
                        } else {
                            gl_FragColor = vec4(0.07, 0.07, 0.09, 1.0);
                        }
                    }
                }
            """
        }
    }
}
