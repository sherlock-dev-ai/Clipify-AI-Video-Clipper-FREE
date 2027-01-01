package dev.sherlock.clipifyai.media

import android.content.Context
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.cos
import kotlin.math.sin

data class SfxCue(
    val soundId: String,
    val atSec: Double,
    val volume: Float
)

data class FxCue(
    val effect: String,
    val startSec: Double,
    val endSec: Double,
    val intensity: Float
)

/**
 * Mixes bundled 16-bit PCM mono/stereo WAV sound effects directly into the clip audio
 * stream inside Media3 Transformer at exact sample offsets with linear resampling.
 */
@OptIn(UnstableApi::class)
class SfxMixAudioProcessor(
    private val context: Context,
    private val cues: List<SfxCue>
) : BaseAudioProcessor() {

    private data class LoadedSfx(
        val startFrame: Long,
        val volume: Float,
        val sampleRate: Int,
        val channels: Int,
        val pcm: ShortArray
    )

    private var loaded: List<LoadedSfx> = emptyList()
    private var frameCursor: Long = 0L

    private fun parseWavAsset(assetName: String): Triple<Int, Int, ShortArray>? {
        return try {
            val safe = assetName.substringAfterLast('/').substringAfterLast('\\')
            val bytes = context.assets.open("sfx/$safe").use { it.readBytes() }
            if (bytes.size < 44) return null
            val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
            if (bytes[0].toInt().toChar() != 'R' || bytes[1].toInt().toChar() != 'I') return null
            var pos = 12
            var channels = 1
            var sampleRate = 44100
            var bits = 16
            var dataOff = -1
            var dataLen = 0
            while (pos + 8 <= bytes.size) {
                val id = String(bytes, pos, 4, Charsets.US_ASCII)
                val sz = bb.getInt(pos + 4)
                pos += 8
                if (id == "fmt " && pos + 16 <= bytes.size) {
                    channels = bb.getShort(pos + 2).toInt().coerceAtLeast(1)
                    sampleRate = bb.getInt(pos + 4).coerceAtLeast(8000)
                    bits = bb.getShort(pos + 14).toInt()
                } else if (id == "data") {
                    dataOff = pos
                    dataLen = sz.coerceAtMost(bytes.size - pos)
                    break
                }
                pos += sz + (sz and 1)
            }
            if (dataOff < 0 || bits != 16 || dataLen < 2) return null
            val sampleCount = dataLen / 2
            val out = ShortArray(sampleCount)
            for (i in 0 until sampleCount) {
                out[i] = bb.getShort(dataOff + i * 2)
            }
            Triple(sampleRate, channels, out)
        } catch (_: Exception) {
            null
        }
    }

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
            return AudioProcessor.AudioFormat.NOT_SET
        }
        return inputAudioFormat
    }

    override fun onFlush() {
        frameCursor = 0L
        val sr = inputAudioFormat.sampleRate.coerceAtLeast(8000)
        loaded = cues.mapNotNull { cue ->
            val parsed = parseWavAsset(cue.soundId) ?: return@mapNotNull null
            val startFrame = (cue.atSec.coerceAtLeast(0.0) * sr).toLong()
            LoadedSfx(
                startFrame = startFrame,
                volume = cue.volume.coerceIn(0.05f, 2.0f),
                sampleRate = parsed.first,
                channels = parsed.second,
                pcm = parsed.third
            )
        }
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return
        val channels = inputAudioFormat.channelCount.coerceAtLeast(1)
        val outSr = inputAudioFormat.sampleRate.coerceAtLeast(8000)
        val bytesPerFrame = channels * 2
        val frames = remaining / bytesPerFrame
        val outBuf = replaceOutputBuffer(remaining)
        outBuf.order(ByteOrder.LITTLE_ENDIAN)
        inputBuffer.order(ByteOrder.LITTLE_ENDIAN)

        if (loaded.isEmpty()) {
            outBuf.put(inputBuffer)
            outBuf.flip()
            frameCursor += frames
            return
        }

        for (f in 0 until frames) {
            val curFrame = frameCursor + f
            for (ch in 0 until channels) {
                var sample = inputBuffer.short.toFloat()
                for (sfx in loaded) {
                    val rel = curFrame - sfx.startFrame
                    if (rel < 0L) continue
                    val srcPos = rel.toDouble() * sfx.sampleRate.toDouble() / outSr.toDouble()
                    val srcIdx = srcPos.toInt()
                    val totalSrcFrames = sfx.pcm.size / sfx.channels
                    if (srcIdx >= totalSrcFrames - 1) continue
                    val srcCh = if (sfx.channels == 1) 0 else (ch % sfx.channels)
                    val s0 = sfx.pcm[srcIdx * sfx.channels + srcCh].toFloat()
                    val s1 = sfx.pcm[(srcIdx + 1) * sfx.channels + srcCh].toFloat()
                    val frac = (srcPos - srcIdx).toFloat()
                    sample += (s0 + (s1 - s0) * frac) * sfx.volume
                }
                val clamped = sample.toInt().coerceIn(-32768, 32767).toShort()
                outBuf.putShort(clamped)
            }
        }
        outBuf.flip()
        frameCursor += frames
    }
}

/**
 * GPU-accelerated timed visual effects shader supporting all 10 Clipify Studio FX cues:
 * zoom_punch, shake, flash, glitch, noir, vignette, blur, sepia, contrast, invert.
 */
@OptIn(UnstableApi::class)
class TimedClipGlEffect(private val cues: List<FxCue>) : GlEffect {
    override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram {
        return TimedClipShaderProgram(cues, useHdr)
    }
}

@OptIn(UnstableApi::class)
private class TimedClipShaderProgram(
    private val cues: List<FxCue>,
    useHdr: Boolean
) : BaseGlShaderProgram(useHdr, 2) {

    private val glProgram: GlProgram
    private var texW: Int = 1080
    private var texH: Int = 1920

    init {
        val vertexShader = """
            attribute vec4 aFramePosition;
            varying vec2 vTexSamplingCoord;
            void main() {
              gl_Position = aFramePosition;
              vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
            }
        """.trimIndent()

        val fragmentShader = """
            precision mediump float;
            uniform sampler2D uTexSampler;
            uniform int uFxType;
            uniform float uIntensity;
            uniform float uTimeSec;
            uniform vec2 uTexel;
            varying vec2 vTexSamplingCoord;
            void main() {
              vec2 uv = vTexSamplingCoord;
              if (uFxType == 1) {
                float sc = 1.0 + 0.28 * uIntensity;
                uv = (uv - 0.5) / sc + 0.5;
                gl_FragColor = texture2D(uTexSampler, clamp(uv, 0.0, 1.0));
                return;
              }
              if (uFxType == 2) {
                vec2 off = vec2(sin(uTimeSec * 58.0), cos(uTimeSec * 49.0)) * (0.024 * uIntensity);
                uv = (uv - 0.5) / 1.08 + 0.5 + off;
                gl_FragColor = texture2D(uTexSampler, clamp(uv, 0.0, 1.0));
                return;
              }
              if (uFxType == 4) {
                float shift = 0.018 * uIntensity * (0.5 + 0.5 * sin(uTimeSec * 45.0));
                float r = texture2D(uTexSampler, clamp(uv + vec2(shift, 0.0), 0.0, 1.0)).r;
                float g = texture2D(uTexSampler, uv).g;
                float b = texture2D(uTexSampler, clamp(uv - vec2(shift, 0.0), 0.0, 1.0)).b;
                gl_FragColor = vec4(r, g, b, 1.0);
                return;
              }
              if (uFxType == 7) {
                float rad = 1.5 + 7.5 * uIntensity;
                vec2 d = uTexel * rad;
                vec4 sum = texture2D(uTexSampler, uv) * 0.28;
                sum += texture2D(uTexSampler, clamp(uv + vec2(d.x, 0.0), 0.0, 1.0)) * 0.12;
                sum += texture2D(uTexSampler, clamp(uv - vec2(d.x, 0.0), 0.0, 1.0)) * 0.12;
                sum += texture2D(uTexSampler, clamp(uv + vec2(0.0, d.y), 0.0, 1.0)) * 0.12;
                sum += texture2D(uTexSampler, clamp(uv - vec2(0.0, d.y), 0.0, 1.0)) * 0.12;
                sum += texture2D(uTexSampler, clamp(uv + vec2(d.x, d.y), 0.0, 1.0)) * 0.06;
                sum += texture2D(uTexSampler, clamp(uv + vec2(-d.x, d.y), 0.0, 1.0)) * 0.06;
                sum += texture2D(uTexSampler, clamp(uv + vec2(d.x, -d.y), 0.0, 1.0)) * 0.06;
                sum += texture2D(uTexSampler, clamp(uv + vec2(-d.x, -d.y), 0.0, 1.0)) * 0.06;
                gl_FragColor = sum;
                return;
              }
              vec4 c = texture2D(uTexSampler, uv);
              if (uFxType == 3) {
                vec3 boosted = clamp(c.rgb + vec3(0.55 * uIntensity), 0.0, 1.0);
                gl_FragColor = vec4(boosted, c.a);
                return;
              }
              if (uFxType == 5) {
                float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
                gl_FragColor = vec4(mix(c.rgb, vec3(lum), uIntensity), c.a);
                return;
              }
              if (uFxType == 6) {
                float dist = distance(uv, vec2(0.5));
                float vig = smoothstep(0.32, 0.85, dist) * (0.75 * uIntensity);
                gl_FragColor = vec4(c.rgb * (1.0 - vig), c.a);
                return;
              }
              if (uFxType == 8) {
                vec3 sep = vec3(
                  dot(c.rgb, vec3(0.393, 0.769, 0.189)),
                  dot(c.rgb, vec3(0.349, 0.686, 0.168)),
                  dot(c.rgb, vec3(0.272, 0.534, 0.131))
                );
                gl_FragColor = vec4(clamp(mix(c.rgb, sep, uIntensity), 0.0, 1.0), c.a);
                return;
              }
              if (uFxType == 9) {
                float ct = 1.0 + 0.72 * uIntensity;
                vec3 cc = clamp((c.rgb - 0.5) * ct + 0.5, 0.0, 1.0);
                float lum = dot(cc, vec3(0.299, 0.587, 0.114));
                gl_FragColor = vec4(clamp(mix(vec3(lum), cc, 1.0 + 0.4 * uIntensity), 0.0, 1.0), c.a);
                return;
              }
              if (uFxType == 10) {
                gl_FragColor = vec4(mix(c.rgb, vec3(1.0) - c.rgb, uIntensity), c.a);
                return;
              }
              gl_FragColor = c;
            }
        """.trimIndent()

        glProgram = GlProgram(vertexShader, fragmentShader)
        glProgram.setBufferAttribute(
            "aFramePosition",
            GlUtil.getNormalizedCoordinateBounds(),
            GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE
        )
    }

    private fun fxCode(name: String): Int = when (name.lowercase()) {
        "zoom_punch" -> 1
        "shake" -> 2
        "flash" -> 3
        "glitch" -> 4
        "noir" -> 5
        "vignette" -> 6
        "blur" -> 7
        "sepia" -> 8
        "contrast" -> 9
        "invert" -> 10
        else -> 0
    }

    override fun configure(inputWidth: Int, inputHeight: Int): Size {
        texW = inputWidth.coerceAtLeast(1)
        texH = inputHeight.coerceAtLeast(1)
        return Size(texW, texH)
    }

    override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
        val tSec = presentationTimeUs / 1_000_000.0
        val active = cues.lastOrNull { tSec >= it.startSec && tSec <= it.endSec }
        glProgram.use()
        glProgram.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
        glProgram.setIntUniform("uFxType", if (active != null) fxCode(active.effect) else 0)
        glProgram.setFloatUniform("uIntensity", active?.intensity?.coerceIn(0.15f, 1.0f) ?: 0f)
        glProgram.setFloatUniform("uTimeSec", tSec.toFloat())
        glProgram.setFloatsUniform("uTexel", floatArrayOf(1f / texW.toFloat(), 1f / texH.toFloat()))
        glProgram.bindAttributesAndUniforms()
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    override fun release() {
        super.release()
        glProgram.delete()
    }
}
