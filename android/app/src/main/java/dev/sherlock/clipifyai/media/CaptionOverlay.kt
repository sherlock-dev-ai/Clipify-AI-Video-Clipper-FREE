package dev.sherlock.clipifyai.media

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.SpannableString
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.ForegroundColorSpan
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlaySettings
import dev.sherlock.clipifyai.network.YouTubeStreamDownloader

data class CaptionStyleConfig(
    val styleId: String = "dynamic",
    val fontName: String = "Montserrat Extra Bold",
    val fontSizePx: Int = 44,
    val yPercent: Float = 75f,
    val minWords: Int = 2,
    val maxWords: Int = 4
)

/**
 * Burns crisp, proportionally-scaled TikTok/Reels/Shorts-style captions into any output resolution
 * (720x1280, 1080x1920, 1440x2560, 2160x3840) with 2-4 word viral pacing,
 * all 8 Windows Caption Playground styles (including Dynamic Multi-Color),
 * custom font family mapping, and configurable vertical placement.
 */
@UnstableApi
class CaptionBitmapOverlay(
    private val captions: List<YouTubeStreamDownloader.CaptionSegment>,
    private val clipStartMs: Long,
    private val fallbackTitle: String = "",
    private val outWidth: Int = 1080,
    private val outHeight: Int = 1920,
    private val isSplitScreen: Boolean = false,
    private val styleConfig: CaptionStyleConfig = CaptionStyleConfig()
) : BitmapOverlay() {

    private val width = (outWidth * 0.92f).toInt().coerceAtLeast(640)
    private val height = (outHeight * 0.24f).toInt().coerceAtLeast(240)
    private var lastText: String? = null
    private var cachedBitmap: Bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)

    private val chunkedCaptions: List<YouTubeStreamDownloader.CaptionSegment> = buildViralChunks(captions)

    private val sizeMultiplier = (styleConfig.fontSizePx.coerceIn(20, 80) / 44f).coerceIn(0.55f, 1.75f)
    private val scaledTextSize = ((outWidth * 0.068f) * sizeMultiplier).coerceIn(40f, 210f)
    private val boldTypeface = resolveTypeface(styleConfig.fontName, styleConfig.styleId)

    private val strokePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.BLACK
        textSize = scaledTextSize
        typeface = boldTypeface
        style = Paint.Style.STROKE
        strokeWidth = (scaledTextSize * 0.24f).coerceAtLeast(10f)
        strokeJoin = Paint.Join.ROUND
        setShadowLayer(scaledTextSize * 0.16f, 0f, scaledTextSize * 0.08f, Color.argb(235, 0, 0, 0))
    }
    private val fillPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = scaledTextSize
        typeface = boldTypeface
        style = Paint.Style.FILL
    }

    private fun resolveTypeface(fontName: String, styleId: String): Typeface {
        if (styleId == "retro") {
            return Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        }
        val lower = fontName.lowercase()
        return when {
            lower.contains("georgia") || lower.contains("serif") && !lower.contains("sans") ->
                Typeface.create(Typeface.SERIF, Typeface.BOLD)
            lower.contains("courier") || lower.contains("mono") ->
                Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            lower.contains("impact") ->
                Typeface.create("sans-serif-condensed", Typeface.BOLD)
            lower.contains("comic") || lower.contains("casual") ->
                Typeface.create("casual", Typeface.BOLD)
            lower.contains("black") || lower.contains("extra") || lower.contains("montserrat") || lower.contains("hormozi") ->
                Typeface.create("sans-serif-black", Typeface.BOLD)
            else ->
                Typeface.create("sans-serif-medium", Typeface.BOLD)
        }
    }

    private fun resolveAccentPalette(styleId: String): List<Int> {
        return when (styleId.lowercase()) {
            "dynamic" -> listOf(
                Color.parseColor("#48FF5C"),
                Color.WHITE,
                Color.parseColor("#FFE600"),
                Color.parseColor("#FF4444"),
                Color.parseColor("#00F2FE")
            )
            "lime_green" -> listOf(Color.parseColor("#39FF14"))
            "hormozi" -> listOf(Color.parseColor("#FFD700"))
            "cyan_sky" -> listOf(Color.parseColor("#00F2FE"))
            "coral_red" -> listOf(Color.parseColor("#FF3344"))
            "retro" -> listOf(Color.parseColor("#00FF66"))
            "pink_lavender" -> listOf(Color.parseColor("#E879F9"))
            else -> listOf(Color.parseColor("#FFE500")) // gold_yellow default
        }
    }

    private fun buildViralChunks(src: List<YouTubeStreamDownloader.CaptionSegment>): List<YouTubeStreamDownloader.CaptionSegment> {
        if (src.isEmpty()) return emptyList()
        val minW = styleConfig.minWords.coerceIn(1, 8)
        val maxW = styleConfig.maxWords.coerceIn(minW, 12)
        val out = mutableListOf<YouTubeStreamDownloader.CaptionSegment>()
        for (seg in src) {
            val words = seg.text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
            if (words.isEmpty()) continue
            if (words.size <= maxW) {
                out.add(seg)
                continue
            }
            val groups = words.chunked(maxW).map { it.toMutableList() }.toMutableList()
            if (groups.size >= 2 && groups.last().size < minW) {
                val tail = groups.removeAt(groups.lastIndex)
                if (groups.last().size + tail.size <= maxW + 1) {
                    groups.last().addAll(tail)
                } else {
                    val combined = groups.last() + tail
                    val splitAt = (combined.size + 1) / 2
                    groups[groups.lastIndex] = combined.subList(0, splitAt).toMutableList()
                    groups.add(combined.subList(splitAt, combined.size).toMutableList())
                }
            }
            val totalDur = (seg.endMs - seg.startMs).coerceAtLeast(600L)
            val perGroup = (totalDur / groups.size).coerceAtLeast(350L)
            groups.forEachIndexed { idx, grp ->
                val s = seg.startMs + idx * perGroup
                val e = if (idx == groups.lastIndex) seg.endMs.coerceAtLeast(s + 400L) else (s + perGroup)
                out.add(YouTubeStreamDownloader.CaptionSegment(s, e, grp.joinToString(" ")))
            }
        }
        return out
    }

    override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
        val yAnchor = if (isSplitScreen && kotlin.math.abs(styleConfig.yPercent - 75f) < 1f) {
            -0.02f
        } else {
            // Map 0% (top) -> +0.85, 50% (center) -> 0.0, 100% (bottom) -> -0.85
            ((50f - styleConfig.yPercent.coerceIn(10f, 92f)) / 50f) * 0.85f
        }
        return OverlaySettings.Builder()
            .setOverlayFrameAnchor(0f, 0f)
            .setBackgroundFrameAnchor(0f, yAnchor)
            .build()
    }

    override fun getBitmap(presentationTimeUs: Long): Bitmap {
        val absMs = clipStartMs + (presentationTimeUs / 1000L)
        val activeSeg = chunkedCaptions.firstOrNull { absMs in it.startMs..it.endMs }
        val textToDraw = activeSeg?.text?.takeIf { it.isNotBlank() }
            ?: if ((presentationTimeUs / 1_000_000L) < 3L && fallbackTitle.isNotBlank()) fallbackTitle else ""

        if (textToDraw == lastText) {
            return cachedBitmap
        }
        lastText = textToDraw

        cachedBitmap.eraseColor(Color.TRANSPARENT)
        if (textToDraw.isEmpty()) {
            return cachedBitmap
        }

        val canvas = Canvas(cachedBitmap)
        val displayTxt = if (styleConfig.styleId == "retro") textToDraw.take(64) else textToDraw.take(64).uppercase()
        val textWidth = (width - 48).coerceAtLeast(320)
        val palette = resolveAccentPalette(styleConfig.styleId)
        val styledText = SpannableString(displayTxt)
        val wordRegex = Regex("\\S+")
        val matches = wordRegex.findAll(displayTxt).toList()

        if (styleConfig.styleId == "dynamic" && matches.isNotEmpty()) {
            // Multi-color viral mix: every word pops with vibrant alternating colors
            matches.forEachIndexed { idx, m ->
                val color = palette[idx % palette.size]
                styledText.setSpan(
                    ForegroundColorSpan(color),
                    m.range.first,
                    m.range.last + 1,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }
        } else {
            val accentColor = palette.first()
            matches.forEachIndexed { idx, m ->
                if (idx == matches.lastIndex || (matches.size >= 3 && idx % 3 == 1)) {
                    styledText.setSpan(
                        ForegroundColorSpan(accentColor),
                        m.range.first,
                        m.range.last + 1,
                        Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                    )
                }
            }
        }

        val strokeLayout = StaticLayout.Builder.obtain(displayTxt, 0, displayTxt.length, strokePaint, textWidth)
            .setAlignment(Layout.Alignment.ALIGN_CENTER)
            .setMaxLines(3)
            .build()
        val fillLayout = StaticLayout.Builder.obtain(styledText, 0, styledText.length, fillPaint, textWidth)
            .setAlignment(Layout.Alignment.ALIGN_CENTER)
            .setMaxLines(3)
            .build()

        val boxH = (fillLayout.height + 24f).coerceAtMost(height.toFloat() - 8f)
        val topY = (height - boxH) / 2f

        canvas.save()
        canvas.translate(24f, topY + 12f)
        strokeLayout.draw(canvas)
        fillLayout.draw(canvas)
        canvas.restore()

        return cachedBitmap
    }
}

/**
 * Static text / watermark overlay burned into the output video via Media3 OverlayEffect.
 */
@UnstableApi
class TextBannerBitmapOverlay(
    private val text: String,
    private val outWidth: Int = 1080,
    private val outHeight: Int = 1920,
    private val xPercent: Float = 50f,
    private val yPercent: Float = 18f,
    private val fontSizePx: Float = 42f,
    private val textColorHex: String = "#FFFFFF",
    private val bgOpacity: Float = 0.55f
) : BitmapOverlay() {

    private val bmpWidth = (outWidth * 0.88f).toInt().coerceAtLeast(320)
    private val bmpHeight = (outHeight * 0.14f).toInt().coerceAtLeast(120)
    private val bitmap: Bitmap by lazy { renderBanner() }

    private fun renderBanner(): Bitmap {
        val bmp = Bitmap.createBitmap(bmpWidth, bmpHeight, Bitmap.Config.ARGB_8888)
        if (text.isBlank()) return bmp
        val canvas = Canvas(bmp)
        val scaledSize = (outWidth * (fontSizePx / 1080f) * 1.4f).coerceIn(28f, 140f)
        val parsedColor = try { Color.parseColor(textColorHex) } catch (_: Exception) { Color.WHITE }

        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = parsedColor
            textSize = scaledSize
            typeface = Typeface.create("sans-serif-black", Typeface.BOLD)
            textAlign = Paint.Align.CENTER
            setShadowLayer(8f, 0f, 3f, Color.argb(200, 0, 0, 0))
        }
        val cleanText = text.trim().take(48)
        val textW = paint.measureText(cleanText)
        val fm = paint.fontMetrics
        val textH = fm.descent - fm.ascent

        val padX = scaledSize * 0.55f
        val padY = scaledSize * 0.30f
        val rectW = (textW + padX * 2).coerceAtMost(bmpWidth - 16f)
        val rectH = (textH + padY * 2).coerceAtMost(bmpHeight - 8f)
        val left = (bmpWidth - rectW) / 2f
        val top = (bmpHeight - rectH) / 2f

        if (bgOpacity > 0.02f) {
            val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb((bgOpacity.coerceIn(0f, 1f) * 255).toInt(), 10, 10, 14)
            }
            canvas.drawRoundRect(RectF(left, top, left + rectW, top + rectH), 22f, 22f, bgPaint)
        }

        val baseline = bmpHeight / 2f - (fm.ascent + fm.descent) / 2f
        canvas.drawText(cleanText, bmpWidth / 2f, baseline, paint)
        return bmp
    }

    override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
        val xAnchor = ((xPercent.coerceIn(10f, 90f) - 50f) / 50f) * 0.75f
        val yAnchor = ((50f - yPercent.coerceIn(8f, 92f)) / 50f) * 0.85f
        return OverlaySettings.Builder()
            .setOverlayFrameAnchor(0f, 0f)
            .setBackgroundFrameAnchor(xAnchor, yAnchor)
            .build()
    }

    override fun getBitmap(presentationTimeUs: Long): Bitmap = bitmap
}
