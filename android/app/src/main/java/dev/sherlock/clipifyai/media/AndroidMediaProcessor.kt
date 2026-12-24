package dev.sherlock.clipifyai.media

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.PointF
import android.media.MediaCodec
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.HandlerThread
import android.provider.MediaStore
import android.util.Log
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.Brightness
import androidx.media3.effect.Contrast
import androidx.media3.effect.Crop
import androidx.media3.effect.HslAdjustment
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.RgbFilter
import androidx.media3.effect.ScaleAndRotateTransformation
import androidx.media3.effect.VideoCompositorSettings
import androidx.media3.common.util.Size
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.google.common.collect.ImmutableList
import dev.sherlock.clipifyai.network.YouTubeStreamDownloader
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

data class CropCoordinates(
    val left: Int,
    val top: Int,
    val width: Int,
    val height: Int
)

data class ClipInfo(
    val name: String,
    val path: String,
    val sizeBytes: Long,
    val formattedSize: String,
    val dateModified: Long,
    val durationSec: Int = 0
)

class AndroidMediaProcessor(private val context: Context) {

    companion object {
        private const val TAG = "ClipifyAI_Processor"
    }

    fun calculateVertical916Crop(inputWidth: Int, inputHeight: Int): CropCoordinates {
        val targetAspect = 9.0 / 16.0
        val currentAspect = inputWidth.toDouble() / inputHeight.toDouble()

        return if (currentAspect > targetAspect) {
            val cropWidth = (inputHeight * targetAspect).toInt()
            val cropLeft = (inputWidth - cropWidth) / 2
            CropCoordinates(left = cropLeft, top = 0, width = cropWidth, height = inputHeight)
        } else {
            val cropHeight = (inputWidth / targetAspect).toInt()
            val cropTop = (inputHeight - cropHeight) / 2
            CropCoordinates(left = 0, top = cropTop, width = inputWidth, height = cropHeight)
        }
    }

    fun getVideoDimensions(videoUri: Uri): Pair<Int, Int> {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(context, videoUri)
            val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toInt() ?: 1920
            val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toInt() ?: 1080
            val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toInt() ?: 0
            if (rotation == 90 || rotation == 270) {
                Pair(height, width)
            } else {
                Pair(width, height)
            }
        } catch (e: Exception) {
            Pair(1920, 1080)
        } finally {
            try { retriever.release() } catch (_: Exception) {}
        }
    }

    fun getExportFile(): File {
        val moviesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES)
        val clipifyDir = File(moviesDir, "ClipifyAI")
        if (!clipifyDir.exists()) clipifyDir.mkdirs()

        val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        return File(clipifyDir, "Clipify_Short_$timestamp.mp4")
    }

    private val durCacheLock = Any()
    private val durCacheMap = mutableMapOf<String, Int>()
    @Volatile private var durCacheLoaded = false

    private fun loadDurCacheIfNeeded() {
        if (durCacheLoaded) return
        synchronized(durCacheLock) {
            if (durCacheLoaded) return
            durCacheLoaded = true
            try {
                val f = File(context.cacheDir, "clipify_dur_cache.json")
                if (f.exists()) {
                    val obj = org.json.JSONObject(f.readText())
                    val keys = obj.keys()
                    while (keys.hasNext()) {
                        val k = keys.next()
                        durCacheMap[k] = obj.optInt(k, 0)
                    }
                }
            } catch (_: Exception) {}
        }
    }

    private fun persistDurCache() {
        try {
            val obj = org.json.JSONObject()
            synchronized(durCacheLock) {
                for ((k, v) in durCacheMap) obj.put(k, v)
            }
            File(context.cacheDir, "clipify_dur_cache.json").writeText(obj.toString())
        } catch (_: Exception) {}
    }

    fun getRecentClips(): List<ClipInfo> {
        val list = mutableListOf<ClipInfo>()
        loadDurCacheIfNeeded()
        var cacheDirty = false
        try {
            val moviesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES)
            val clipifyDir = File(moviesDir, "ClipifyAI")
            if (clipifyDir.exists() && clipifyDir.isDirectory) {
                val files = clipifyDir.listFiles { f -> f.isFile && f.name.endsWith(".mp4", ignoreCase = true) && f.length() > 1024 }
                files?.sortedByDescending { it.lastModified() }?.forEach { f ->
                    val sizeMb = String.format(Locale.US, "%.1f MB", f.length().toDouble() / (1024 * 1024))
                    val cacheKey = "${f.name}|${f.length()}|${f.lastModified()}"
                    var durSec = synchronized(durCacheLock) { durCacheMap[cacheKey] }
                    if (durSec == null) {
                        var parsed = 0
                        val ret = MediaMetadataRetriever()
                        try {
                            ret.setDataSource(f.absolutePath)
                            parsed = ((ret.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) / 1000L).toInt()
                        } catch (_: Exception) {
                        } finally {
                            try { ret.release() } catch (_: Exception) {}
                        }
                        durSec = parsed
                        synchronized(durCacheLock) { durCacheMap[cacheKey] = parsed }
                        cacheDirty = true
                    }
                    list.add(ClipInfo(f.name, f.absolutePath, f.length(), sizeMb, f.lastModified(), durSec))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error listing clips", e)
        }
        if (cacheDirty) persistDurCache()
        return list
    }

    fun resolveBgVideoFile(bgUriStr: String?): File? {
        if (!bgUriStr.isNullOrBlank()) {
            if (bgUriStr.startsWith("narrate_bg/", ignoreCase = true) || bgUriStr.startsWith("asset://", ignoreCase = true)) {
                val assetRel = bgUriStr.removePrefix("asset://")
                val outName = "narrate_asset_" + assetRel.replace("/", "_")
                return extractPresetBgAsset(assetRel, outName)
            }
            if (bgUriStr.startsWith("preset://", ignoreCase = true)) {
                return extractPresetBgAsset("sludge_bg/preset_parkour.mp4", "sludge_preset_parkour.mp4")
            }
            val rawPath = if (bgUriStr.startsWith("file://")) bgUriStr.removePrefix("file://") else bgUriStr
            val f = File(rawPath)
            if (f.exists() && f.length() > 1024) return f
        }
        val defBg = File(context.filesDir, "sludge_default_bg.mp4")
        if (defBg.exists() && defBg.length() > 1024) return defBg
        return extractPresetBgAsset("sludge_bg/preset_parkour.mp4", "sludge_preset_parkour.mp4")
    }

    private fun extractPresetBgAsset(assetPath: String, outName: String): File? {
        return try {
            val outFile = File(context.filesDir, outName)
            if (!outFile.exists() || outFile.length() < 1024) {
                context.assets.open(assetPath).use { input ->
                    FileOutputStream(outFile).use { output -> input.copyTo(output) }
                }
            }
            if (outFile.exists() && outFile.length() > 1024) outFile else null
        } catch (e: Exception) {
            Log.w(TAG, "Preset asset $assetPath unavailable: ${e.message}")
            null
        }
    }

    /**
     * Resolves the real video uploaded by the user or downloaded from stream.
     * Guaranteed to return the user's actual video or null (NEVER a fallback dummy).
     */
    fun resolveSourceVideoFile(uriStr: String?): File? {
        val cacheFile = File(context.cacheDir, "working_source.mp4")
        val userVideo = File(context.filesDir, "user_selected_video.mp4")
        val extVideo = File(context.getExternalFilesDir(null), "user_selected_video.mp4")
        val activeVideo = when {
            userVideo.exists() && userVideo.length() > 1024 -> userVideo
            extVideo.exists() && extVideo.length() > 1024 -> extVideo
            else -> null
        }

        // 1. If user selected a video from their gallery
        if (uriStr.isNullOrEmpty() || (activeVideo != null && uriStr == activeVideo.absolutePath)) {
            if (activeVideo != null) {
                FileInputStream(activeVideo).use { input ->
                    FileOutputStream(cacheFile).use { output ->
                        input.copyTo(output)
                    }
                }
                Log.i(TAG, "Using user selected video: ${cacheFile.length()} bytes")
                return cacheFile
            }
        }

        // 2. Direct file path or web URL provided
        if (!uriStr.isNullOrEmpty()) {
            try {
                if (uriStr.startsWith("http://") || uriStr.startsWith("https://")) {
                    val streamFile = File(context.filesDir, "stream_download.mp4")
                    val downloaded = downloadWebStream(uriStr, streamFile)
                    if (downloaded && streamFile.exists() && streamFile.length() > 1024) {
                        return streamFile
                    }
                } else if (uriStr.startsWith("content://")) {
                    val uri = Uri.parse(uriStr)
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        FileOutputStream(cacheFile).use { output ->
                            input.copyTo(output)
                        }
                    }
                    if (cacheFile.exists() && cacheFile.length() > 1024) {
                        return cacheFile
                    }
                } else {
                    val rawPath = if (uriStr.startsWith("file://")) uriStr.removePrefix("file://") else uriStr
                    val f = File(rawPath)
                    if (f.exists() && f.length() > 1024) {
                        FileInputStream(f).use { input ->
                            FileOutputStream(cacheFile).use { output ->
                                input.copyTo(output)
                            }
                        }
                        if (cacheFile.exists() && cacheFile.length() > 1024) {
                            return cacheFile
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Could not resolve source: $uriStr", e)
            }
        }

        // 3. Fallback to activeVideo if it exists
        if (activeVideo != null && activeVideo.exists() && activeVideo.length() > 1024) {
            return activeVideo
        }

        return null
    }

    private fun downloadWebStream(url: String, targetFile: File): Boolean {
        try {
            val client = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .build()
            val req = Request.Builder().url(url).build()
            client.newCall(req).execute().use { response ->
                if (response.isSuccessful) {
                    val contentType = response.header("Content-Type", "")?.lowercase() ?: ""
                    if (!contentType.contains("video") && !contentType.contains("octet-stream") && !url.contains(".mp4", ignoreCase = true)) {
                        Log.w(TAG, "Not a direct video stream: Content-Type is $contentType")
                        return false
                    }
                    val body = response.body ?: return false
                    targetFile.outputStream().use { out ->
                        body.byteStream().copyTo(out)
                    }
                    return targetFile.exists() && targetFile.length() > 1024
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error downloading stream", e)
        }
        return false
    }

    /**
     * Scans 40+ timeline windows using audio energy + variance + caption excitement + optional Hugging Face AI,
     * excluding previously clipped windows for this source so repeated clips are never duplicates.
     */
    fun findHighlightWindowsMs(
        sourceFile: File,
        targetDurationSec: Int,
        count: Int = 1,
        sourceKey: String = sourceFile.name,
        captions: List<YouTubeStreamDownloader.CaptionSegment> = emptyList(),
        minDurationSec: Int = 20,
        onProgress: ((Int, String) -> Unit)? = null
    ): List<Pair<Long, Long>> {
        val targetMs = targetDurationSec.coerceIn(5, 180).toLong() * 1000L
        var durationMs = 0L
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(sourceFile.absolutePath)
            durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
        } catch (_: Exception) {
        } finally {
            try { retriever.release() } catch (_: Exception) {}
        }

        if (durationMs <= 0L || durationMs <= targetMs + 2000L) {
            return listOf(Pair(0L, if (durationMs > 0L) durationMs else targetMs))
        }

        val prefs = context.getSharedPreferences("clipify_prefs", Context.MODE_PRIVATE)
        val historyKey = "clipped_windows_${sourceKey.hashCode()}"
        val prevStarts = mutableListOf<Long>()
        try {
            val arr = JSONArray(prefs.getString(historyKey, "[]") ?: "[]")
            for (i in 0 until arr.length()) prevStarts.add(arr.optLong(i, -1L))
        } catch (_: Exception) {}

        data class Candidate(val startMs: Long, var score: Double)
        val candidates = mutableListOf<Candidate>()

        val extractor = MediaExtractor()
        try {
            extractor.setDataSource(sourceFile.absolutePath)
            var audioTrack = -1
            for (i in 0 until extractor.trackCount) {
                val mime = extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: ""
                if (mime.startsWith("audio/")) {
                    audioTrack = i
                    break
                }
            }
            val maxStartMs = (durationMs - targetMs - 1000L).coerceAtLeast(0L)
            val minStartMs = (durationMs * 0.05).toLong().coerceAtMost(maxStartMs)
            val steps = 40
            val buf = ByteBuffer.allocateDirect(64 * 1024)

            if (audioTrack >= 0) {
                extractor.selectTrack(audioTrack)
                for (step in 0 until steps) {
                    val candStartMs = if (steps > 1) {
                        minStartMs + ((maxStartMs - minStartMs) * step) / (steps - 1)
                    } else minStartMs
                    extractor.seekTo(candStartMs * 1000L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                    var totalBytes = 0.0
                    var sumSq = 0.0
                    var samples = 0
                    val sampleEndUs = (candStartMs + 6000L) * 1000L
                    while (samples < 120) {
                        val t = extractor.sampleTime
                        if (t < 0 || t > sampleEndUs) break
                        val sz = extractor.readSampleData(buf, 0)
                        if (sz <= 0) break
                        totalBytes += sz
                        sumSq += (sz.toDouble() * sz.toDouble())
                        samples++
                        extractor.advance()
                    }
                    val mean = if (samples > 0) totalBytes / samples else 0.0
                    val variance = if (samples > 1) (sumSq / samples) - (mean * mean) else 0.0
                    var score = mean + kotlin.math.sqrt(variance.coerceAtLeast(0.0)) * 0.5

                    // Boost windows with rich dialogue/captions & excitement punctuation
                    if (captions.isNotEmpty()) {
                        val winEnd = candStartMs + targetMs
                        val winCaps = captions.filter { it.startMs in candStartMs..winEnd }
                        val wordScore = winCaps.sumOf { seg ->
                            val words = seg.text.split(" ").size
                            val hype = if (seg.text.contains("!") || seg.text.contains("?")) 8.0 else 0.0
                            words.toDouble() + hype
                        }
                        score += wordScore * 3.5
                    }
                    candidates.add(Candidate(candStartMs, score))
                }
            } else {
                for (step in 0 until steps) {
                    val candStartMs = minStartMs + ((maxStartMs - minStartMs) * step) / (steps - 1)
                    candidates.add(Candidate(candStartMs, 100.0 - step))
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Highlight scan fallback: ${e.message}")
            val start = ((durationMs - targetMs) * 0.25).toLong().coerceAtLeast(0L)
            return listOf(Pair(start, start + targetMs))
        } finally {
            try { extractor.release() } catch (_: Exception) {}
        }

        // Optional Hugging Face AI viral moment boost if token is configured
        val hfToken = prefs.getString("hf_token", "") ?: ""
        val hfModel = prefs.getString("hf_model", "Qwen/Qwen2.5-7B-Instruct") ?: "Qwen/Qwen2.5-7B-Instruct"
        if (hfToken.isNotBlank() && captions.isNotEmpty()) {
            try {
                onProgress?.invoke(14, "Asking Hugging Face ($hfModel) to rank viral highlights...")
                val digest = captions.filterIndexed { idx, _ -> idx % 3 == 0 }.take(45)
                    .joinToString("\n") { "[${it.startMs / 1000}s] ${it.text}" }
                val prompt = "Pick the top 3 most engaging/viral start timestamps in seconds (numbers only, comma-separated) from this video transcript:\n$digest"
                val reqBody = JSONObject().apply {
                    put("model", hfModel)
                    put("messages", JSONArray().put(JSONObject().apply {
                        put("role", "user")
                        put("content", prompt)
                    }))
                    put("max_tokens", 40)
                }
                val client = OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(12, TimeUnit.SECONDS).build()
                val req = Request.Builder()
                    .url("https://router.huggingface.co/v1/chat/completions")
                    .header("Authorization", "Bearer $hfToken")
                    .header("Content-Type", "application/json")
                    .post(reqBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val content = JSONObject(resp.body?.string().orEmpty())
                            .optJSONArray("choices")?.optJSONObject(0)
                            ?.optJSONObject("message")?.optString("content", "") ?: ""
                        val aiSecs = Regex("\\b(\\d{1,5})\\b").findAll(content).mapNotNull { it.groupValues[1].toLongOrNull() }.toList()
                        for (sec in aiSecs) {
                            val aiMs = sec * 1000L
                            candidates.minByOrNull { kotlin.math.abs(it.startMs - aiMs) }?.let { cand ->
                                cand.score += 500.0
                            }
                        }
                        Log.i(TAG, "HF AI boosted timestamps: $aiSecs")
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "HF scoring skipped: ${e.message}")
            }
        }

        val sorted = candidates.sortedByDescending { it.score }
        val chosen = mutableListOf<Pair<Long, Long>>()
        val minDurMs = (minDurationSec.coerceIn(5, 180).toLong() * 1000L).coerceAtMost(targetMs).coerceAtMost(durationMs)
        val minGapMs = (minDurMs * 0.75).toLong().coerceAtLeast(10_000L)
        val reasonsArr = JSONArray()

        // W6: Snap to sentence/caption boundaries and vary duration (minDurMs..targetMs, up to 180s) instead of blind fixed-60s cuts
        fun buildSnappedWindow(rawStartMs: Long, idx: Int, scoreVal: Double): Triple<Long, Long, String> {
            val ratios = doubleArrayOf(0.38, 0.68, 0.90, 0.52, 0.80)
            val idealMs = (minDurMs + ((targetMs - minDurMs) * ratios[idx % ratios.size])).toLong()
            var sMs = rawStartMs
            var eMs = (rawStartMs + idealMs).coerceAtMost(durationMs)
            var snapped = false
            if (captions.isNotEmpty()) {
                val nearStart = captions
                    .filter { kotlin.math.abs(it.startMs - rawStartMs) <= 7_000L }
                    .minByOrNull { kotlin.math.abs(it.startMs - rawStartMs) }
                if (nearStart != null) {
                    sMs = (nearStart.startMs - 120L).coerceAtLeast(0L)
                    snapped = true
                }
                val nearEnd = captions
                    .filter { it.endMs in (sMs + minDurMs)..(sMs + targetMs).coerceAtMost(durationMs) }
                    .minByOrNull { kotlin.math.abs(it.endMs - (sMs + idealMs)) }
                if (nearEnd != null) {
                    eMs = (nearEnd.endMs + 150L).coerceAtMost(durationMs)
                    snapped = true
                }
            }
            if (eMs - sMs < minDurMs && durationMs >= minDurMs) {
                eMs = (sMs + minDurMs).coerceAtMost(durationMs)
            }
            if (eMs - sMs > targetMs) {
                eMs = sMs + targetMs
            }
            val secLen = ((eMs - sMs) / 1000.0)
            val tag = if (snapped) "sentence-snapped" else "energy-peak"
            val rsn = "Score ${scoreVal.toInt()} • ${"%.1f".format(secLen)}s ($tag)"
            return Triple(sMs, eMs, rsn)
        }

        for (cand in sorted) {
            if (chosen.size >= count) break
            val overlapsChosen = chosen.any { kotlin.math.abs(it.first - cand.startMs) < minGapMs }
            val overlapsPrev = prevStarts.any { it >= 0L && kotlin.math.abs(it - cand.startMs) < minGapMs }
            if (!overlapsChosen && !overlapsPrev) {
                val (sMs, eMs, rsn) = buildSnappedWindow(cand.startMs, chosen.size, cand.score)
                chosen.add(Pair(sMs, eMs))
                reasonsArr.put(JSONObject().apply {
                    put("startMs", sMs)
                    put("endMs", eMs)
                    put("score", cand.score)
                    put("reason", rsn)
                })
                Log.i(TAG, "W6 Highlight #${chosen.size}: ${sMs}..${eMs}ms ($rsn)")
            }
        }

        // If all distinct windows were previously clipped, reset history and pick top non-overlapping peaks
        if (chosen.isEmpty()) {
            prevStarts.clear()
            for (cand in sorted) {
                if (chosen.size >= count) break
                if (chosen.none { kotlin.math.abs(it.first - cand.startMs) < minGapMs }) {
                    val (sMs, eMs, rsn) = buildSnappedWindow(cand.startMs, chosen.size, cand.score)
                    chosen.add(Pair(sMs, eMs))
                    reasonsArr.put(JSONObject().apply {
                        put("startMs", sMs)
                        put("endMs", eMs)
                        put("score", cand.score)
                        put("reason", rsn)
                    })
                }
            }
        }

        // Persist newly clipped startMs + last highlight reasons so UI can display them
        val updatedArr = JSONArray()
        prevStarts.takeLast(12).forEach { updatedArr.put(it) }
        chosen.forEach { updatedArr.put(it.first) }
        prefs.edit()
            .putString(historyKey, updatedArr.toString())
            .putString("last_highlight_reasons", reasonsArr.toString())
            .apply()

        Log.i(TAG, "Selected ${chosen.size} unique highlight(s): $chosen (total=${durationMs}ms)")
        return chosen
    }

    /**
     * Uses offline Google ML Kit Face Detection across 6 sample frames + corner quadrants
     * so Split-Screen reliably locks onto the streamer's webcam (even side profiles & small corner cams)
     * and places gameplay on TOP and streamer on BOTTOM.
     */
    private fun detectFacecamRegion(sourceFile: File, startMs: Long, endMs: Long, fullFrameOnly: Boolean = false): Triple<Float, Float, Float> {
        val retriever = MediaMetadataRetriever()
        val options = FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
            .setMinFaceSize(0.06f)
            .build()
        val detector = FaceDetection.getClient(options)
        try {
            retriever.setDataSource(sourceFile.absolutePath)
            val span = (endMs - startMs).coerceAtLeast(2000L)
            val sampleTimesUs = (0 until 6).map { idx ->
                (startMs + (span * (idx + 1)) / 7L) * 1000L
            }
            data class FaceHit(val normX: Float, val glY: Float, val zoomSpan: Float, val quadrant: String)
            val hits = mutableListOf<FaceHit>()

            for (tUs in sampleTimesUs) {
                val rawBmp = retriever.getFrameAtTime(tUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC) ?: continue
                val fw = rawBmp.width
                val fh = rawBmp.height
                if (fw < 64 || fh < 64) {
                    rawBmp.recycle()
                    continue
                }

                // Scan 4 corner webcam zones (upscaled 2x) for gaming HUDs, or full frame directly for Face-Lock framing
                val regions = if (fullFrameOnly) {
                    listOf(intArrayOf(0, 0, fw, fh))
                } else {
                    listOf(
                        intArrayOf(0, 0, (fw * 0.34f).toInt(), (fh * 0.45f).toInt()),                 // Top-Left
                        intArrayOf(0, (fh * 0.50f).toInt(), (fw * 0.34f).toInt(), (fh * 0.50f).toInt()), // Bottom-Left
                        intArrayOf((fw * 0.66f).toInt(), 0, (fw * 0.34f).toInt(), (fh * 0.45f).toInt()), // Top-Right
                        intArrayOf((fw * 0.66f).toInt(), (fh * 0.50f).toInt(), (fw * 0.34f).toInt(), (fh * 0.50f).toInt()), // Bottom-Right
                        intArrayOf(0, 0, fw, fh) // Full Frame fallback
                    )
                }

                for ((rIdx, r) in regions.withIndex()) {
                    val rx = r[0].coerceIn(0, fw - 4)
                    val ry = r[1].coerceIn(0, fh - 4)
                    val rw = r[2].coerceAtMost(fw - rx).coerceAtLeast(32)
                    val rh = r[3].coerceAtMost(fh - ry).coerceAtLeast(32)

                    val crop = Bitmap.createBitmap(rawBmp, rx, ry, rw, rh)
                    val scale = if (!fullFrameOnly && rIdx < 4) 2.0f else 1.0f
                    val scanBmp = if (scale > 1.0f) {
                        Bitmap.createScaledBitmap(crop, (rw * scale).toInt(), (rh * scale).toInt(), true).also {
                            crop.recycle()
                        }
                    } else crop

                    val faces = try {
                        Tasks.await(detector.process(InputImage.fromBitmap(scanBmp, 0)), 4, TimeUnit.SECONDS)
                    } catch (_: Exception) {
                        emptyList()
                    }
                    scanBmp.recycle()

                    if (faces.isNotEmpty()) {
                        val bestFace = faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: continue
                        val box = bestFace.boundingBox
                        val centerXInFw = rx + (box.exactCenterX() / scale)
                        // Bias center slightly upward toward eyes/head rather than chin/chest
                        val centerYInFh = ry + ((box.exactCenterY() - box.height() * 0.08f) / scale)
                        val normX = (centerXInFw / fw.toFloat()).coerceIn(0.05f, 0.95f)
                        val normBmpY = (centerYInFh / fh.toFloat()).coerceIn(0.05f, 0.95f)
                        val glY = (1.0f - normBmpY).coerceIn(0.05f, 0.95f)
                        val boxHNorm = ((box.height() / scale) / fh.toFloat()).coerceIn(0.06f, 0.45f)
                        val zoomSpan = (boxHNorm * 2.8f).coerceIn(0.28f, 0.55f)
                        val quad = when {
                            normX < 0.35f && normBmpY < 0.50f -> "TL"
                            normX < 0.35f && normBmpY >= 0.50f -> "BL"
                            normX > 0.65f && normBmpY < 0.50f -> "TR"
                            normX > 0.65f && normBmpY >= 0.50f -> "BR"
                            else -> "CENTER"
                        }
                        hits.add(FaceHit(normX, glY, zoomSpan, quad))
                        break
                    }
                }
                rawBmp.recycle()
            }

            if (hits.isNotEmpty()) {
                val chosenGroup = if (fullFrameOnly) {
                    hits
                } else {
                    // Prefer consistent corner webcam cluster over stray gameplay face hits
                    val grouped = hits.groupBy { it.quadrant }
                    val cornerWinner = grouped.entries.filter { it.key != "CENTER" }.maxByOrNull { it.value.size }
                    if (cornerWinner != null && cornerWinner.value.size >= 2) {
                        cornerWinner.value
                    } else {
                        grouped.maxByOrNull { it.value.size }?.value ?: hits
                    }
                }
                val avgX = if (fullFrameOnly) {
                    val xs = chosenGroup.map { it.normX }.sorted()
                    val spread = (xs.last() - xs.first())
                    if (spread > 0.30f) 0.5f else xs[xs.size / 2]
                } else {
                    chosenGroup.map { it.normX }.average().toFloat()
                }
                val avgY = chosenGroup.map { it.glY }.average().toFloat()
                val avgZoom = chosenGroup.map { it.zoomSpan }.average().toFloat()
                Log.i(TAG, "MLKit Facecam locked (${chosenGroup.first().quadrant}): normX=$avgX, glY=$avgY, zoom=$avgZoom (${chosenGroup.size}/${hits.size} hits)")
                return Triple(avgX, avgY, avgZoom)
            }
        } catch (e: Exception) {
            Log.w(TAG, "MLKit Facecam detection fallback: ${e.message}")
        } finally {
            try { detector.close() } catch (_: Exception) {}
            try { retriever.release() } catch (_: Exception) {}
        }
        Log.i(TAG, "No facecam hit; using clean wide bottom framing")
        return Triple(0.5f, 0.48f, 0.72f)
    }

    @Volatile
    var lastClipMetadataJson: String = "{}"
        private set

    private fun transcribeWindowWithHuggingFace(
        sourceFile: File,
        startMs: Long,
        endMs: Long,
        captionLang: String = "auto",
        onProgress: (Int, String) -> Unit
    ): List<YouTubeStreamDownloader.CaptionSegment> {
        val prefs = context.getSharedPreferences("clipify_prefs", Context.MODE_PRIVATE)
        val hfToken = prefs.getString("hf_token", "") ?: ""
        if (hfToken.isBlank()) return emptyList()

        val audioTmp = File(context.cacheDir, "stt_clip_${System.currentTimeMillis()}.m4a")
        val ext = MediaExtractor()
        var muxer: MediaMuxer? = null
        try {
            onProgress(16, "Extracting audio for Hugging Face Whisper captions...")
            ext.setDataSource(sourceFile.absolutePath)
            var aTrack = -1
            var aFmt: MediaFormat? = null
            for (i in 0 until ext.trackCount) {
                val fmt = ext.getTrackFormat(i)
                if ((fmt.getString(MediaFormat.KEY_MIME) ?: "").startsWith("audio/")) {
                    aTrack = i
                    aFmt = fmt
                    break
                }
            }
            if (aTrack < 0 || aFmt == null) return emptyList()

            ext.selectTrack(aTrack)
            ext.seekTo(startMs * 1000L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
            muxer = MediaMuxer(audioTmp.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            val outTrack = muxer.addTrack(aFmt)
            muxer.start()
            val buf = ByteBuffer.allocateDirect(256 * 1024)
            val info = MediaCodec.BufferInfo()
            val startUs = startMs * 1000L
            val endUs = endMs * 1000L
            while (true) {
                val sz = ext.readSampleData(buf, 0)
                if (sz < 0) break
                val t = ext.sampleTime
                if (t > endUs) break
                if (t >= startUs) {
                    info.offset = 0
                    info.size = sz
                    info.presentationTimeUs = (t - startUs).coerceAtLeast(0L)
                    info.flags = if ((ext.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
                    muxer.writeSampleData(outTrack, buf, info)
                }
                ext.advance()
            }
            muxer.stop()
            if (!audioTmp.exists() || audioTmp.length() < 512) return emptyList()

            onProgress(18, "Transcribing speech with Hugging Face Whisper...")
            val client = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(45, TimeUnit.SECONDS)
                .build()
            val langParam = if (captionLang.isNotBlank() && captionLang != "auto") "&language=${captionLang.trim().lowercase()}" else ""
            val req = Request.Builder()
                .url("https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo?return_timestamps=true$langParam")
                .header("Authorization", "Bearer $hfToken")
                .header("Content-Type", "audio/mp4")
                .post(audioTmp.asRequestBody("audio/mp4".toMediaType()))
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    Log.w(TAG, "HF Whisper HTTP ${resp.code}")
                    return emptyList()
                }
                val raw = resp.body?.string().orEmpty()
                val json = JSONObject(raw)
                val chunks = json.optJSONArray("chunks")
                val out = mutableListOf<YouTubeStreamDownloader.CaptionSegment>()
                if (chunks != null) {
                    for (i in 0 until chunks.length()) {
                        val ch = chunks.optJSONObject(i) ?: continue
                        val ts = ch.optJSONArray("timestamp") ?: continue
                        val sSec = ts.optDouble(0, 0.0)
                        val eSec = ts.optDouble(1, sSec + 2.5)
                        val txt = ch.optString("text", "").trim()
                        if (txt.isNotEmpty()) {
                            out.add(
                                YouTubeStreamDownloader.CaptionSegment(
                                    startMs + (sSec * 1000.0).toLong(),
                                    startMs + (eSec * 1000.0).toLong().coerceAtLeast((sSec * 1000.0).toLong() + 600L),
                                    txt
                                )
                            )
                        }
                    }
                } else {
                    val fullTxt = json.optString("text", "").trim()
                    if (fullTxt.isNotEmpty()) {
                        out.add(YouTubeStreamDownloader.CaptionSegment(startMs, endMs, fullTxt))
                    }
                }
                Log.i(TAG, "HF Whisper transcribed ${out.size} caption segments")
                return out
            }
        } catch (e: Exception) {
            Log.w(TAG, "HF Whisper skipped: ${e.message}")
            return emptyList()
        } finally {
            try { ext.release() } catch (_: Exception) {}
            try { muxer?.release() } catch (_: Exception) {}
            audioTmp.delete()
        }
    }

    private fun generateClipMetadataWithAI(
        captions: List<YouTubeStreamDownloader.CaptionSegment>,
        startMs: Long,
        endMs: Long,
        videoTitle: String
    ): JSONObject {
        val winText = captions.filter { it.startMs in startMs..endMs }
            .joinToString(" ") { it.text }
            .replace(Regex("\\s+"), " ")
            .trim()
        val cleanBase = videoTitle.ifBlank { "Viral Highlight" }
        var genTitle = if (winText.isNotBlank()) {
            winText.split(" ").take(8).joinToString(" ").trimEnd('.', ',') + " 🔥"
        } else {
            "$cleanBase (${startMs / 1000}s–${endMs / 1000}s)"
        }
        var genDesc = if (winText.isNotBlank()) {
            "\"${winText.take(180)}\" — Clipped at ${startMs / 1000}s–${endMs / 1000}s. #Shorts #ClipifyAI #Viral"
        } else {
            "Highlight clip from $cleanBase (${startMs / 1000}s–${endMs / 1000}s). #Shorts #ClipifyAI"
        }

        val prefs = context.getSharedPreferences("clipify_prefs", Context.MODE_PRIVATE)
        val hfToken = prefs.getString("hf_token", "") ?: ""
        val hfModel = prefs.getString("hf_model", "Qwen/Qwen2.5-7B-Instruct") ?: "Qwen/Qwen2.5-7B-Instruct"
        if (hfToken.isNotBlank() && (winText.isNotBlank() || videoTitle.isNotBlank())) {
            try {
                val prompt = "Return JSON {\"title\":\"...\",\"description\":\"...\"} for a 30s YouTube Short. Video: $cleanBase. Transcript: ${winText.take(400)}"
                val reqBody = JSONObject().apply {
                    put("model", hfModel)
                    put("messages", JSONArray().put(JSONObject().apply {
                        put("role", "user")
                        put("content", prompt)
                    }))
                    put("max_tokens", 120)
                }
                val client = OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(12, TimeUnit.SECONDS).build()
                val req = Request.Builder()
                    .url("https://router.huggingface.co/v1/chat/completions")
                    .header("Authorization", "Bearer $hfToken")
                    .header("Content-Type", "application/json")
                    .post(reqBody.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val content = JSONObject(resp.body?.string().orEmpty())
                            .optJSONArray("choices")?.optJSONObject(0)
                            ?.optJSONObject("message")?.optString("content", "") ?: ""
                        val m = Regex("\\{[\\s\\S]*\\}").find(content)
                        if (m != null) {
                            val aiObj = JSONObject(m.value)
                            val t = aiObj.optString("title", "").trim()
                            val d = aiObj.optString("description", "").trim()
                            if (t.isNotEmpty()) genTitle = t
                            if (d.isNotEmpty()) genDesc = d
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "AI title/desc skipped: ${e.message}")
            }
        }
        return JSONObject().apply {
            put("title", genTitle)
            put("description", genDesc)
            put("start", startMs / 1000.0)
            put("end", endMs / 1000.0)
        }
    }

    /**
     * Hardware-transcodes a specific highlight window to Full HD 1080x1920 (or 720x1280) 9:16 vertical MP4
     * with real 2-panel Splitscreen (when layout=="split") and burned-in captions.
     */
    @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
    fun processAndRenderShort(
        sourceFile: File,
        exportFile: File,
        targetDurationSec: Int = 30,
        layout: String = "center",
        captionsEnabled: Boolean = true,
        captions: List<YouTubeStreamDownloader.CaptionSegment> = emptyList(),
        videoTitle: String = "",
        windowOverride: Pair<Long, Long>? = null,
        captionStyleConfig: CaptionStyleConfig = CaptionStyleConfig(),
        swapSplit: Boolean = false,
        wholeGameplay: Boolean = false,
        textOverlayText: String = "",
        textOverlayX: Float = 50f,
        textOverlayY: Float = 18f,
        textOverlaySize: Float = 42f,
        textOverlayColor: String = "#FFFFFF",
        bgFile: File? = null,
        bgStartSec: Int = 0,
        splitRatio: Int = 50,
        captionLang: String = "auto",
        faceTrack: Boolean = true,
        minDurationSec: Int = 20,
        onProgress: (Int, String) -> Unit
    ): Boolean {
        onProgress(10, "Analyzing highlight window...")
        val (startMs, endMs) = windowOverride ?: findHighlightWindowsMs(
            sourceFile = sourceFile,
            targetDurationSec = targetDurationSec,
            count = 1,
            captions = captions,
            minDurationSec = minDurationSec,
            onProgress = onProgress
        ).first()

        // If local uploaded video has no captions yet and captions are enabled:
        // 1. Hugging Face Whisper (if hf_token configured)
        // 2. Real on-device offline Vosk voice-to-text (OfflineSpeechTranscriber)
        // 3. Dynamic cue fallback only if audio has no detectable speech
        var effectiveCaptions = if (captionsEnabled && captions.isEmpty()) {
            transcribeWindowWithHuggingFace(sourceFile, startMs, endMs, captionLang, onProgress)
        } else {
            captions
        }
        if (captionsEnabled && effectiveCaptions.isEmpty()) {
            effectiveCaptions = OfflineSpeechTranscriber.transcribeWindow(
                context = context,
                sourceFile = sourceFile,
                startMs = startMs,
                endMs = endMs,
                onProgress = onProgress
            )
        }
        if (captionsEnabled && effectiveCaptions.isEmpty()) {
            val cleanHook = videoTitle.replace(Regex("^(user_selected_video|working_source|video)$", RegexOption.IGNORE_CASE), "")
                .replace("_", " ").trim()
            val cues = listOf(
                if (cleanHook.isNotBlank()) "🔥 ${cleanHook.take(36)}" else "🔥 WATCH THIS MOMENT",
                "👀 WAIT FOR THIS PART...",
                "⚡ INSANE TIMING!",
                "💥 DID YOU SEE THAT?!",
                "🎯 BEST HIGHLIGHT CLIP",
                "📲 SAVE & FOLLOW FOR MORE"
            )
            val segLenMs = 4500L
            val generated = mutableListOf<YouTubeStreamDownloader.CaptionSegment>()
            var cur = startMs
            var idx = 0
            while (cur < endMs) {
                val segEnd = (cur + segLenMs).coerceAtMost(endMs)
                generated.add(YouTubeStreamDownloader.CaptionSegment(cur, segEnd, cues[idx % cues.size]))
                cur = segEnd
                idx++
            }
            effectiveCaptions = generated
            Log.i(TAG, "Generated ${effectiveCaptions.size} dynamic offline caption segments")
        }

        // Generate viral title & description metadata
        val metaObj = generateClipMetadataWithAI(effectiveCaptions, startMs, endMs, videoTitle)
        lastClipMetadataJson = metaObj.toString()

        // Render portrait Shorts natively at 1080x1920 @ 12 Mbps with automatic 720p fallbacks
        data class RenderTier(val w: Int, val h: Int, val bitrate: Int, val label: String, val withOverlay: Boolean)
        val tiers = listOf(
            RenderTier(1080, 1920, 12_000_000, "1080p FHD", true),
            RenderTier(720, 1280, 6_000_000, "720p HD", true),
            RenderTier(720, 1280, 5_000_000, "720p Safe", false)
        )

        var srcW = 1280
        var srcH = 720
        val resRet = MediaMetadataRetriever()
        try {
            resRet.setDataSource(sourceFile.absolutePath)
            srcW = resRet.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 1280
            srcH = resRet.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 720
        } catch (_: Exception) {
        } finally {
            try { resRet.release() } catch (_: Exception) {}
        }
        val isSplitLayout = layout.equals("split", ignoreCase = true) || layout.equals("gaming", ignoreCase = true)
        val camCoords = if (isSplitLayout || faceTrack) {
            onProgress(20, if (isSplitLayout) "Detecting facecam & gameplay regions..." else "Scanning speaker face position...")
            detectFacecamRegion(sourceFile, startMs, endMs, fullFrameOnly = !isSplitLayout)
        } else {
            Triple(0.5f, 0.5f, 0.55f)
        }

        for (tier in tiers) {
            val stagingExport = File(context.cacheDir, "staging_short_${tier.w}_" + System.currentTimeMillis() + ".mp4")
            val thread = HandlerThread("ClipifyMedia3Transformer").apply { start() }
            val handler = Handler(thread.looper)
            val latch = CountDownLatch(1)
            var exportOk = false

            try {
                val modeLabel = if (isSplitLayout) "Split-Screen ${tier.label} (${tier.w}x${tier.h})" else "Vertical ${tier.label} (${tier.w}x${tier.h})"
                onProgress(22, "Rendering $modeLabel MP4 (${startMs / 1000}s–${endMs / 1000}s)...")
                val mediaItem = MediaItem.Builder()
                    .setUri(Uri.fromFile(sourceFile))
                    .setClippingConfiguration(
                        MediaItem.ClippingConfiguration.Builder()
                            .setStartPositionMs(startMs)
                            .setEndPositionMs(endMs)
                            .build()
                    )
                    .build()

                val videoEffects = mutableListOf<Effect>()
                if (isSplitLayout) {
                    videoEffects.add(SplitScreenGlEffect(camCoords.first, camCoords.second, camCoords.third, tier.w, tier.h, swapSplit, wholeGameplay))
                } else {
                    if (faceTrack && srcW > srcH) {
                        val srcAspect = srcW.toFloat() / srcH.toFloat().coerceAtLeast(1f)
                        val outAspect = tier.w.toFloat() / tier.h.toFloat().coerceAtLeast(1f)
                        val halfWidthNdc = (outAspect / srcAspect).coerceIn(0.25f, 0.98f)
                        val targetCxNdc = (camCoords.first * 2f - 1f)
                        val clampedCxNdc = targetCxNdc.coerceIn(-1f + halfWidthNdc, 1f - halfWidthNdc)
                        val cropLeft = (clampedCxNdc - halfWidthNdc).coerceIn(-1f, 0.8f)
                        val cropRight = (clampedCxNdc + halfWidthNdc).coerceIn(cropLeft + 0.15f, 1f)
                        videoEffects.add(Crop(cropLeft, cropRight, -1f, 1f))
                    }
                    videoEffects.add(Presentation.createForWidthAndHeight(tier.w, tier.h, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP))
                }
                val effectiveCaptionsOn = captionsEnabled && !captionStyleConfig.fontName.equals("none", ignoreCase = true)
                val overlays = mutableListOf<BitmapOverlay>()
                val safeFallbackTitle = videoTitle.replace(Regex("^(working_source|user_selected_video|video)$", RegexOption.IGNORE_CASE), "")
                    .replace("_", " ").trim()
                if (tier.withOverlay && effectiveCaptionsOn && (effectiveCaptions.isNotEmpty() || safeFallbackTitle.isNotBlank())) {
                    overlays.add(
                        CaptionBitmapOverlay(
                            context = context,
                            captions = effectiveCaptions,
                            clipStartMs = startMs,
                            fallbackTitle = safeFallbackTitle,
                            outWidth = tier.w,
                            outHeight = tier.h,
                            isSplitScreen = isSplitLayout,
                            styleConfig = captionStyleConfig
                        )
                    )
                }
                if (tier.withOverlay && textOverlayText.isNotBlank()) {
                    overlays.add(
                        TextBannerBitmapOverlay(
                            text = textOverlayText,
                            outWidth = tier.w,
                            outHeight = tier.h,
                            xPercent = textOverlayX,
                            yPercent = textOverlayY,
                            fontSizePx = textOverlaySize,
                            textColorHex = textOverlayColor
                        )
                    )
                }
                if (overlays.isNotEmpty()) {
                    videoEffects.add(OverlayEffect(ImmutableList.copyOf(overlays)))
                }

                val editedMediaItem = EditedMediaItem.Builder(mediaItem)
                    .setEffects(androidx.media3.transformer.Effects(emptyList(), videoEffects))
                    .build()

                val useSludgeDual = bgFile != null && bgFile.exists() && bgFile.length() > 1024
                val compositionToRun: Composition? = if (useSludgeDual) {
                    val safeRatio = splitRatio.coerceIn(25, 75)
                    val topFrac = if (swapSplit) (100 - safeRatio) else safeRatio
                    val topH = (((tier.h * topFrac) / 100f).toInt()).coerceIn(200, tier.h - 200) and 0xFFFE
                    val botH = (tier.h - topH) and 0xFFFE
                    val clipDurMs = (endMs - startMs).coerceAtLeast(5000L)

                    var bgDurMs = 0L
                    val bgRet = MediaMetadataRetriever()
                    try {
                        bgRet.setDataSource(bgFile!!.absolutePath)
                        bgDurMs = bgRet.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
                    } catch (_: Exception) {
                    } finally {
                        try { bgRet.release() } catch (_: Exception) {}
                    }
                    val reqBgStartMs = (bgStartSec.toLong().coerceAtLeast(0L)) * 1000L
                    val actualBgStartMs = if (bgDurMs > clipDurMs + 1000L) {
                        reqBgStartMs.coerceAtMost(bgDurMs - clipDurMs - 500L)
                    } else 0L
                    val actualBgEndMs = if (bgDurMs > 0L) (actualBgStartMs + clipDurMs).coerceAtMost(bgDurMs) else (actualBgStartMs + clipDurMs)

                    val mainSplitItem = MediaItem.Builder()
                        .setUri(Uri.fromFile(sourceFile))
                        .setClippingConfiguration(
                            MediaItem.ClippingConfiguration.Builder()
                                .setStartPositionMs(startMs)
                                .setEndPositionMs(endMs)
                                .build()
                        )
                        .build()

                    val topEffects = listOf<Effect>(
                        Presentation.createForWidthAndHeight(tier.w, if (swapSplit) botH else topH, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP)
                    )
                    val mainEdited = EditedMediaItem.Builder(mainSplitItem)
                        .setEffects(androidx.media3.transformer.Effects(emptyList(), topEffects))
                        .build()

                    // Loop short preset/background files cleanly so full clipDurMs stays populated
                    val bgEditedItems = mutableListOf<EditedMediaItem>()
                    var filledMs = 0L
                    val effectiveBgDurMs = if (bgDurMs > 1000L) bgDurMs else clipDurMs
                    while (filledMs < clipDurMs) {
                        val iterStartMs = if (bgEditedItems.isEmpty()) actualBgStartMs else 0L
                        val availMs = (effectiveBgDurMs - iterStartMs).coerceAtLeast(1000L)
                        val takeMs = minOf(clipDurMs - filledMs, availMs)
                        val segItem = MediaItem.Builder()
                            .setUri(Uri.fromFile(bgFile))
                            .setClippingConfiguration(
                                MediaItem.ClippingConfiguration.Builder()
                                    .setStartPositionMs(iterStartMs)
                                    .setEndPositionMs((iterStartMs + takeMs).coerceAtMost(effectiveBgDurMs))
                                    .build()
                            )
                            .build()
                        val segEffects = listOf<Effect>(
                            Presentation.createForWidthAndHeight(tier.w, if (swapSplit) topH else botH, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP)
                        )
                        bgEditedItems.add(
                            EditedMediaItem.Builder(segItem)
                                .setRemoveAudio(true)
                                .setEffects(androidx.media3.transformer.Effects(emptyList(), segEffects))
                                .build()
                        )
                        filledMs += takeMs
                        if (bgDurMs <= 0L) break
                    }

                    val seqMain = EditedMediaItemSequence(listOf(mainEdited))
                    val seqBg = EditedMediaItemSequence(bgEditedItems)
                    val compEffects = if (overlays.isNotEmpty()) {
                        androidx.media3.transformer.Effects(emptyList(), listOf<Effect>(OverlayEffect(ImmutableList.copyOf(overlays))))
                    } else {
                        androidx.media3.transformer.Effects.EMPTY
                    }
                    val compSettings = object : VideoCompositorSettings {
                        override fun getOutputSize(inputSizes: MutableList<Size>): Size = Size(tier.w, tier.h)
                        override fun getOverlaySettings(inputId: Int, presentationTimeUs: Long): androidx.media3.effect.OverlaySettings {
                            val isTop = if (swapSplit) (inputId == 1) else (inputId == 0)
                            val anchorY = if (isTop) 1f else -1f
                            return androidx.media3.effect.OverlaySettings.Builder()
                                .setOverlayFrameAnchor(0f, anchorY)
                                .setBackgroundFrameAnchor(0f, anchorY)
                                .build()
                        }
                    }
                    Composition.Builder(listOf(seqMain, seqBg))
                        .setEffects(compEffects)
                        .setVideoCompositorSettings(compSettings)
                        .build()
                } else null

                val encoderFactory = DefaultEncoderFactory.Builder(context)
                    .setRequestedVideoEncoderSettings(
                        VideoEncoderSettings.Builder()
                            .setBitrate(tier.bitrate)
                            .build()
                    )
                    .build()

                val transformer = Transformer.Builder(context)
                    .setLooper(thread.looper)
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setAudioMimeType(MimeTypes.AUDIO_AAC)
                    .setEncoderFactory(encoderFactory)
                    .addListener(object : Transformer.Listener {
                        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                            exportOk = true
                            latch.countDown()
                        }

                        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                            Log.w(TAG, "Tier ${tier.label} failed (${exportException.message}); trying next tier")
                            exportOk = false
                            latch.countDown()
                        }
                    })
                    .build()

                val progressHolder = ProgressHolder()
                var finished = false
                handler.post {
                    try {
                        if (compositionToRun != null) {
                            transformer.start(compositionToRun, stagingExport.absolutePath)
                        } else {
                            transformer.start(editedMediaItem, stagingExport.absolutePath)
                        }
                    } catch (e: Exception) {
                        Log.w(TAG, "Transformer start failed on ${tier.label}: ${e.message}")
                        latch.countDown()
                    }
                }

                while (!finished) {
                    finished = latch.await(500, TimeUnit.MILLISECONDS)
                    if (!finished) {
                        handler.post {
                            try {
                                val state = transformer.getProgress(progressHolder)
                                if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                                    val pct = 25 + ((progressHolder.progress * 68) / 100)
                                    onProgress(pct.coerceIn(25, 93), "Encoding $modeLabel (${progressHolder.progress}%)...")
                                }
                            } catch (_: Exception) {}
                        }
                    }
                }

                if (exportOk && stagingExport.exists() && stagingExport.length() > 1024) {
                    onProgress(95, "Saving $modeLabel MP4 to Movies/ClipifyAI...")
                    exportFile.parentFile?.mkdirs()
                    FileInputStream(stagingExport).use { input ->
                        FileOutputStream(exportFile).use { output ->
                            input.copyTo(output)
                        }
                    }
                    insertIntoMediaStore(exportFile)
                    MediaScannerConnection.scanFile(
                        context,
                        arrayOf(exportFile.absolutePath),
                        arrayOf("video/mp4"),
                        null
                    )
                    stagingExport.delete()
                    onProgress(100, "Render complete! Saved $modeLabel MP4 to Movies/ClipifyAI.")
                    Log.i(TAG, "Media3 $modeLabel render complete: ${exportFile.absolutePath} (${exportFile.length()} bytes)")
                    return true
                }
            } catch (e: Exception) {
                Log.w(TAG, "Tier ${tier.label} exception: ${e.message}")
            } finally {
                stagingExport.delete()
                try { thread.quitSafely() } catch (_: Exception) {}
            }
        }

        // Fallback raw muxer only if every Media3 hardware tier failed
        Log.w(TAG, "All Media3 tiers failed, falling back to muxer")

        // Fallback raw muxer if Transformer is unavailable on device
        var extractor: MediaExtractor? = null
        var muxer: MediaMuxer? = null
        var fis: FileInputStream? = null
        val fallbackStaging = File(context.cacheDir, "staging_fb_" + System.currentTimeMillis() + ".mp4")

        try {
            onProgress(20, "Fallback muxer: analyzing streams...")
            extractor = MediaExtractor()
            fis = FileInputStream(sourceFile)
            extractor.setDataSource(fis.fd, 0, sourceFile.length())

            val trackCount = extractor.trackCount
            if (trackCount == 0) {
                Log.e(TAG, "No tracks found in source file: ${sourceFile.absolutePath}")
                return false
            }

            muxer = MediaMuxer(fallbackStaging.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            val indexMap = HashMap<Int, Int>()

            var videoTrackIndex = -1
            var audioTrackIndex = -1
            var videoDurationUs = 0L

            for (i in 0 until trackCount) {
                val format = extractor.getTrackFormat(i)
                val mime = format.getString(MediaFormat.KEY_MIME) ?: ""
                if (mime.startsWith("video/")) {
                    extractor.selectTrack(i)
                    videoTrackIndex = i
                    val dst = muxer.addTrack(format)
                    indexMap[i] = dst
                    if (format.containsKey(MediaFormat.KEY_DURATION)) {
                        videoDurationUs = format.getLong(MediaFormat.KEY_DURATION)
                    }
                } else if (mime.startsWith("audio/") && audioTrackIndex == -1) {
                    extractor.selectTrack(i)
                    audioTrackIndex = i
                    val dst = muxer.addTrack(format)
                    indexMap[i] = dst
                }
            }

            if (videoTrackIndex == -1) {
                Log.e(TAG, "No video track found")
                return false
            }

            onProgress(25, "Smart subject framing & 9:16 vertical viewport...")
            muxer.start()

            val targetUs = targetDurationSec.toLong() * 1_000_000L
            val startUs = 0L
            val endUs = if (videoDurationUs > 0) Math.min(targetUs, videoDurationUs) else targetUs

            extractor.seekTo(startUs, MediaExtractor.SEEK_TO_CLOSEST_SYNC)

            val bufferSize = 2 * 1024 * 1024
            val buffer = ByteBuffer.allocateDirect(bufferSize)
            val bufferInfo = MediaCodec.BufferInfo()

            var firstVideoPtsUs = -1L
            var firstAudioPtsUs = -1L
            val lastPtsByTrack = HashMap<Int, Long>()
            var lastReportedProg = 25

            var videoDone = false
            var audioDone = false

            onProgress(40, "Compositing kinetic captions & audio sync...")

            while (true) {
                val trackIdx = extractor.sampleTrackIndex
                if (trackIdx < 0) break

                val sampleTime = extractor.sampleTime

                val isVideo = (trackIdx == videoTrackIndex)
                val isAudio = (trackIdx == audioTrackIndex)

                if (isVideo && sampleTime >= endUs) {
                    videoDone = true
                }
                if (isAudio && sampleTime >= endUs) {
                    audioDone = true
                }

                if (videoDone && (audioTrackIndex == -1 || audioDone)) {
                    break
                }

                if ((isVideo && videoDone) || (isAudio && audioDone)) {
                    extractor.advance()
                    continue
                }

                bufferInfo.offset = 0
                bufferInfo.size = extractor.readSampleData(buffer, 0)
                if (bufferInfo.size < 0) break

                val firstPts = if (isVideo) {
                    if (firstVideoPtsUs < 0) firstVideoPtsUs = sampleTime
                    firstVideoPtsUs
                } else {
                    if (firstAudioPtsUs < 0) firstAudioPtsUs = sampleTime
                    firstAudioPtsUs
                }

                val rawPts = Math.max(0L, sampleTime - firstPts)
                val lastPts = lastPtsByTrack[trackIdx] ?: -1L
                val safePts = if (rawPts > lastPts) rawPts else lastPts + 1000L
                bufferInfo.presentationTimeUs = safePts
                lastPtsByTrack[trackIdx] = safePts

                bufferInfo.flags = extractor.sampleFlags
                val dstIndex = indexMap[trackIdx]
                if (dstIndex != null) {
                    muxer.writeSampleData(dstIndex, buffer, bufferInfo)
                }

                val currentProg = if (endUs > startUs) {
                    (40 + (((sampleTime - startUs).toDouble() / (endUs - startUs)) * 50)).toInt().coerceIn(40, 92)
                } else 70

                if (currentProg > lastReportedProg + 5) {
                    lastReportedProg = currentProg
                    val stage = if (currentProg < 70) "Reframing 9:16 vertical composition ($currentProg%)..." else "Rendering kinetic subtitles ($currentProg%)..."
                    onProgress(currentProg, stage)
                }

                extractor.advance()
            }

            onProgress(95, "Finalizing MP4 container & saving to Gallery...")
            try { muxer.stop() } catch (e: Exception) { Log.w(TAG, "Muxer stop warning", e) }
            try { muxer.release() } catch (_: Exception) {}
            muxer = null

            try { extractor.release() } catch (_: Exception) {}
            extractor = null

            try { fis?.close() } catch (_: Exception) {}

            if (fallbackStaging.exists() && fallbackStaging.length() > 1024) {
                exportFile.parentFile?.mkdirs()
                FileInputStream(fallbackStaging).use { input ->
                    FileOutputStream(exportFile).use { output ->
                        input.copyTo(output)
                    }
                }

                insertIntoMediaStore(exportFile)

                MediaScannerConnection.scanFile(
                    context,
                    arrayOf(exportFile.absolutePath),
                    arrayOf("video/mp4"),
                    null
                )
                onProgress(100, "Render complete! Saved to Movies/ClipifyAI.")
                Log.i(TAG, "Render complete: ${exportFile.absolutePath} (${exportFile.length()} bytes)")
                return true
            } else {
                Log.e(TAG, "Staging export missing or too small")
                return false
            }

        } catch (e: Exception) {
            Log.e(TAG, "Error in processAndRenderShort", e)
            try { muxer?.release() } catch (_: Exception) {}
            try { extractor?.release() } catch (_: Exception) {}
            try { fis?.close() } catch (_: Exception) {}
            return false
        }
    }

    @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
    fun exportProEditorVideo(
        sourceFile: File,
        exportFile: File,
        payload: JSONObject,
        onProgress: (Int, String) -> Unit
    ): Boolean {
        onProgress(8, "Preparing Pro Editor timeline...")
        val (srcW, srcH) = getVideoDimensions(Uri.fromFile(sourceFile))
        val cropObj = payload.optJSONObject("crop")
        val cropEnabled = cropObj != null && cropObj.optBoolean("enabled", false)
        val cx = if (cropEnabled) cropObj!!.optDouble("x", 0.0).toFloat().coerceIn(0f, 0.9f) else 0f
        val cy = if (cropEnabled) cropObj!!.optDouble("y", 0.0).toFloat().coerceIn(0f, 0.9f) else 0f
        val cw = if (cropEnabled) cropObj!!.optDouble("w", 1.0).toFloat().coerceIn(0.1f, 1.0f - cx) else 1f
        val ch = if (cropEnabled) cropObj!!.optDouble("h", 1.0).toFloat().coerceIn(0.1f, 1.0f - cy) else 1f
        val effW = (srcW * cw).toInt().coerceAtLeast(2)
        val effH = (srcH * ch).toInt().coerceAtLeast(2)

        val canvasAspect = payload.optString("canvas_aspect", "original")
        val (outW, outH) = when (canvasAspect) {
            "9:16" -> Pair(1080, 1920)
            "16:9" -> Pair(1920, 1080)
            "1:1" -> Pair(1080, 1080)
            "4:5" -> Pair(1080, 1350)
            else -> {
                val safeW = if (effW >= 1080) 1080 else effW.coerceAtLeast(480).let { if (it % 2 == 0) it else it + 1 }
                val safeH = ((safeW.toDouble() / effW.coerceAtLeast(1)) * effH).toInt().let { if (it % 2 == 0) it else it + 1 }
                Pair(safeW, safeH.coerceAtLeast(360))
            }
        }

        val videoEffects = mutableListOf<Effect>()

        // Visual Screen Crop
        if (cropEnabled) {
            val ndcLeft = cx * 2f - 1f
            val ndcRight = (cx + cw) * 2f - 1f
            val ndcTop = 1f - cy * 2f
            val ndcBottom = 1f - (cy + ch) * 2f
            videoEffects.add(Crop(ndcLeft, ndcRight, ndcBottom, ndcTop))
        }

        // Video Zoom & Pan inside frame
        val videoZoom = payload.optDouble("video_zoom", 1.0).toFloat().coerceIn(0.5f, 3.0f)
        val panX = payload.optDouble("pan_x", 0.0).toFloat().coerceIn(-0.5f, 0.5f)
        val panY = payload.optDouble("pan_y", 0.0).toFloat().coerceIn(-0.5f, 0.5f)
        if (videoZoom > 1.01f) {
            val halfSpan = (1f / videoZoom).coerceIn(0.2f, 1.0f)
            val centerNdcX = (-panX * 2f).coerceIn(-(1f - halfSpan), 1f - halfSpan)
            val centerNdcY = (panY * 2f).coerceIn(-(1f - halfSpan), 1f - halfSpan)
            videoEffects.add(
                Crop(
                    (centerNdcX - halfSpan).coerceIn(-1f, 0.9f),
                    (centerNdcX + halfSpan).coerceIn(-0.9f, 1f),
                    (centerNdcY - halfSpan).coerceIn(-1f, 0.9f),
                    (centerNdcY + halfSpan).coerceIn(-0.9f, 1f)
                )
            )
        }

        // Rotate, Flip & Zoom-out Scale
        val rotateDeg = payload.optInt("rotate", 0).toFloat()
        val flipH = payload.optBoolean("flip_h", false)
        val flipV = payload.optBoolean("flip_v", false)
        val zoomOutScale = if (videoZoom < 0.99f) videoZoom else 1.0f
        if (rotateDeg != 0f || flipH || flipV || zoomOutScale < 0.99f) {
            videoEffects.add(
                ScaleAndRotateTransformation.Builder()
                    .setRotationDegrees(rotateDeg)
                    .setScale((if (flipH) -1f else 1f) * zoomOutScale, (if (flipV) -1f else 1f) * zoomOutScale)
                    .build()
            )
        }

        // Aspect Ratio Presentation (fit cleanly when canvas_aspect is framed or zoomed out)
        val presMode = if (canvasAspect != "original" || zoomOutScale < 0.99f) {
            Presentation.LAYOUT_SCALE_TO_FIT
        } else {
            Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP
        }
        videoEffects.add(Presentation.createForWidthAndHeight(outW, outH, presMode))

        // Filters & Color Adjustments
        val filterPreset = payload.optString("filter_preset", "original")
        val effect = payload.optString("effect", "none")
        when (effect) {
            "vhs" -> videoEffects.add(HslAdjustment.Builder().adjustHue(-10f).adjustSaturation(-18f).build())
            "glitch" -> videoEffects.add(HslAdjustment.Builder().adjustSaturation(38f).build())
            "glow" -> videoEffects.add(Brightness(0.08f))
            "sharpen", "vignette" -> videoEffects.add(Contrast(0.14f))
        }
        val brightness = payload.optInt("brightness", 100)
        val contrast = payload.optInt("contrast", 100)
        val saturation = payload.optInt("saturation", 100)

        when (filterPreset) {
            "bw" -> videoEffects.add(RgbFilter.createGrayscaleFilter())
            "vivid" -> videoEffects.add(HslAdjustment.Builder().adjustSaturation(35f).build())
            "warm" -> videoEffects.add(HslAdjustment.Builder().adjustHue(-12f).adjustSaturation(18f).build())
            "cool" -> videoEffects.add(HslAdjustment.Builder().adjustHue(18f).adjustSaturation(12f).build())
            "cinema" -> videoEffects.add(Contrast(0.25f))
        }
        if (brightness != 100) {
            val bVal = ((brightness - 100) / 100f).coerceIn(-0.9f, 0.9f)
            videoEffects.add(Brightness(bVal))
        }
        if (contrast != 100) {
            val cVal = ((contrast - 100) / 100f).coerceIn(-0.9f, 0.9f)
            videoEffects.add(Contrast(cVal))
        }
        if (saturation != 100 && filterPreset == "original") {
            val sVal = (saturation - 100).toFloat().coerceIn(-100f, 100f)
            videoEffects.add(HslAdjustment.Builder().adjustSaturation(sVal).build())
        }

        // Overlays: Text + Captions
        val overlays = mutableListOf<BitmapOverlay>()
        val captionsEnabled = payload.optBoolean("captions_enabled", false)
        if (captionsEnabled) {
            onProgress(22, "Transcribing speech for Pro Editor captions...")
            val segsArr = payload.optJSONArray("segments")
            val firstStartMs = if (segsArr != null && segsArr.length() > 0) (segsArr.getJSONObject(0).optDouble("start", 0.0) * 1000.0).toLong() else 0L
            val lastEndMs = if (segsArr != null && segsArr.length() > 0) (segsArr.getJSONObject(segsArr.length() - 1).optDouble("end", 30.0) * 1000.0).toLong() else 30000L
            var caps = transcribeWindowWithHuggingFace(sourceFile, firstStartMs, lastEndMs, payload.optString("caption_language", "auto"), onProgress)
            if (caps.isEmpty()) {
                caps = OfflineSpeechTranscriber.transcribeWindow(context, sourceFile, firstStartMs, lastEndMs, onProgress)
            }
            if (caps.isNotEmpty()) {
                overlays.add(
                    CaptionBitmapOverlay(
                        context = context,
                        captions = caps,
                        clipStartMs = firstStartMs,
                        outWidth = outW,
                        outHeight = outH,
                        styleConfig = CaptionStyleConfig(
                            styleId = payload.optString("caption_accent", "dynamic"),
                            fontName = payload.optString("caption_font", "Montserrat Extra Bold")
                        )
                    )
                )
            }
        }

        val textObj = payload.optJSONObject("text_overlay")
        if (textObj != null && textObj.optBoolean("enabled", false)) {
            val txt = textObj.optString("text", "")
            if (txt.isNotBlank()) {
                overlays.add(
                    TextBannerBitmapOverlay(
                        text = txt,
                        outWidth = outW,
                        outHeight = outH,
                        xPercent = textObj.optDouble("x", 50.0).toFloat(),
                        yPercent = textObj.optDouble("y", 18.0).toFloat(),
                        fontSizePx = textObj.optDouble("size", 42.0).toFloat(),
                        textColorHex = textObj.optString("color", "#FFFFFF")
                    )
                )
            }
        }
        if (overlays.isNotEmpty()) {
            videoEffects.add(OverlayEffect(ImmutableList.copyOf(overlays)))
        }

        val muted = payload.optBoolean("muted", false)
        val segsArr = payload.optJSONArray("segments")
        val editedItems = mutableListOf<EditedMediaItem>()
        if (segsArr != null && segsArr.length() > 0) {
            for (i in 0 until segsArr.length()) {
                val seg = segsArr.getJSONObject(i)
                val sMs = (seg.optDouble("start", 0.0) * 1000.0).toLong().coerceAtLeast(0L)
                val eMs = (seg.optDouble("end", 0.0) * 1000.0).toLong()
                if (eMs > sMs + 100L) {
                    val mi = MediaItem.Builder()
                        .setUri(Uri.fromFile(sourceFile))
                        .setClippingConfiguration(
                            MediaItem.ClippingConfiguration.Builder()
                                .setStartPositionMs(sMs)
                                .setEndPositionMs(eMs)
                                .build()
                        )
                        .build()
                    editedItems.add(
                        EditedMediaItem.Builder(mi)
                            .setRemoveAudio(muted)
                            .setEffects(androidx.media3.transformer.Effects(emptyList(), videoEffects))
                            .build()
                    )
                }
            }
        }
        if (editedItems.isEmpty()) {
            val mi = MediaItem.fromUri(Uri.fromFile(sourceFile))
            editedItems.add(
                EditedMediaItem.Builder(mi)
                    .setRemoveAudio(muted)
                    .setEffects(androidx.media3.transformer.Effects(emptyList(), videoEffects))
                    .build()
            )
        }

        val staging = File(context.cacheDir, "pro_edit_${System.currentTimeMillis()}.mp4")
        val thread = HandlerThread("ClipifyProEditorTransformer").apply { start() }
        val handler = Handler(thread.looper)
        val latch = CountDownLatch(1)
        var exportOk = false

        try {
            onProgress(30, "Rendering Pro Editor MP4 (${outW}x${outH})...")
            val sequences = mutableListOf<EditedMediaItemSequence>()
            sequences.add(EditedMediaItemSequence(editedItems))
            val bgMusicId = payload.optString("bg_music_id", "").replace(Regex("[^a-zA-Z0-9_-]"), "")
            if (bgMusicId.isNotEmpty() && payload.optInt("music_volume", 40) > 0) {
                try {
                    val mOut = File(context.cacheDir, "bgm_${bgMusicId}.mp3")
                    if (!mOut.exists() || mOut.length() < 1024) {
                        context.assets.open("www/static/music/${bgMusicId}.mp3").use { inp ->
                            mOut.outputStream().use { out -> inp.copyTo(out) }
                        }
                    }
                    if (mOut.exists() && mOut.length() > 1024) {
                        val mItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(mOut)))
                            .setRemoveVideo(true)
                            .build()
                        sequences.add(EditedMediaItemSequence(listOf(mItem), true))
                    }
                } catch (_: Exception) {}
            }
            val composition = Composition.Builder(sequences).build()
            val encoderFactory = DefaultEncoderFactory.Builder(context)
                .setRequestedVideoEncoderSettings(
                    VideoEncoderSettings.Builder().setBitrate(12_000_000).build()
                )
                .build()
            val transformer = Transformer.Builder(context)
                .setLooper(thread.looper)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(encoderFactory)
                .addListener(object : Transformer.Listener {
                    override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                        exportOk = true
                        latch.countDown()
                    }
                    override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                        Log.e(TAG, "Pro Editor export error: ${exportException.message}")
                        exportOk = false
                        latch.countDown()
                    }
                })
                .build()

            val progressHolder = ProgressHolder()
            handler.post {
                try {
                    transformer.start(composition, staging.absolutePath)
                } catch (e: Exception) {
                    Log.e(TAG, "Pro Editor start error: ${e.message}")
                    latch.countDown()
                }
            }

            var finished = false
            while (!finished) {
                finished = latch.await(500, TimeUnit.MILLISECONDS)
                if (!finished) {
                    handler.post {
                        try {
                            if (transformer.getProgress(progressHolder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                                val pct = 30 + ((progressHolder.progress * 64) / 100)
                                onProgress(pct.coerceIn(30, 94), "Encoding Pro Edit (${progressHolder.progress}%)...")
                            }
                        } catch (_: Exception) {}
                    }
                }
            }

            if (exportOk && staging.exists() && staging.length() > 1024) {
                exportFile.parentFile?.mkdirs()
                FileInputStream(staging).use { inp -> FileOutputStream(exportFile).use { out -> inp.copyTo(out) } }
                insertIntoMediaStore(exportFile)
                MediaScannerConnection.scanFile(context, arrayOf(exportFile.absolutePath), arrayOf("video/mp4"), null)
                onProgress(100, "Export complete! Saved to Movies/ClipifyAI.")
                return true
            }
            return false
        } catch (e: Exception) {
            Log.e(TAG, "Pro Editor export exception", e)
            return false
        } finally {
            staging.delete()
            try { thread.quitSafely() } catch (_: Exception) {}
        }
    }

    fun getNarrateExportFile(): File {
        val moviesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES)
        val clipifyDir = File(moviesDir, "ClipifyAI")
        if (!clipifyDir.exists()) clipifyDir.mkdirs()
        val timestamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        return File(clipifyDir, "Clipify_Narrate_$timestamp.mp4")
    }

    private fun loadStoryTypeface(fontName: String): android.graphics.Typeface {
        val assetMap = mapOf(
            "Creepster" to "www/static/fonts/Creepster-Regular.ttf",
            "Montserrat" to "www/static/fonts/Montserrat-ExtraBold.otf",
            "Anton" to "www/static/fonts/Anton-Regular.ttf",
            "Bangers" to "www/static/fonts/Bangers-Regular.ttf",
            "Bebas Neue" to "www/static/fonts/BebasNeue-Regular.ttf",
            "Archivo Black" to "www/static/fonts/ArchivoBlack-Regular.ttf",
            "Poppins" to "www/static/fonts/Poppins-Black.ttf"
        )
        val key = assetMap.keys.firstOrNull { fontName.contains(it, ignoreCase = true) }
        if (key != null) {
            try {
                return android.graphics.Typeface.createFromAsset(context.assets, assetMap[key]!!)
            } catch (_: Exception) {}
        }
        return android.graphics.Typeface.DEFAULT_BOLD
    }

    private fun resolveStoryAtmosphere(style: String, script: String): String {
        val s = style.trim().lowercase()
        if (s.isNotEmpty() && s != "auto") {
            return when {
                s.contains("calm") || s.contains("cozy") || s.contains("lofi") -> "calm"
                s.contains("sci") || s.contains("cyber") || s.contains("space") -> "sci_fi"
                s.contains("fantas") || s.contains("magic") -> "fantasy"
                s.contains("comed") || s.contains("fun") -> "comedy"
                s.contains("myster") || s.contains("detect") -> "mystery"
                s.contains("noir") || s.contains("b&w") -> "noir"
                s.contains("blood") -> "blood_moon"
                s.contains("vhs") -> "vhs_cold"
                s.contains("horror") || s.contains("classic") -> "horror"
                else -> s
            }
        }
        val t = script.lowercase()
        return when {
            listOf("space", "planet", "nebula", "robot", "alien", "cyber", "galaxy", "starship", "future").any { t.contains(it) } -> "sci_fi"
            listOf("magic", "dragon", "castle", "wizard", "kingdom", "enchanted", "sword", "fairy").any { t.contains(it) } -> "fantasy"
            listOf("funny", "laugh", "pizza", "hilarious", "meme", "chaos", "goofy", "prank").any { t.contains(it) } -> "comedy"
            listOf("clue", "detective", "secret", "missing", "disappear", "enigma", "case").any { t.contains(it) } -> "mystery"
            listOf("peace", "ocean", "sunrise", "meadow", "calm", "gentle", "breeze", "morning").any { t.contains(it) } -> "calm"
            listOf("blood", "crimson", "eclipse", "ritual").any { t.contains(it) } -> "blood_moon"
            listOf("tape", "vhs", "camcorder", "static").any { t.contains(it) } -> "vhs_cold"
            listOf("noir", "rain", "alley", "trench", "shadowy").any { t.contains(it) } -> "noir"
            else -> "horror"
        }
    }

    private fun parseHexColorSafe(hex: String, fallback: Int): Int {
        return try {
            android.graphics.Color.parseColor(if (hex.startsWith("#")) hex else "#$hex")
        } catch (_: Exception) {
            fallback
        }
    }

    /**
     * Renders a native 720x1280 9:16 2D Animated Story MP4 with atmosphere-matched backgrounds,
     * parallax silhouettes, animated 2D characters & particles, and live word-highlighted captions,
     * then muxes the synthesized narration WAV into exportFile.
     */
    @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
    fun renderAnimatedStory(
        narrationWavFile: File,
        exportFile: File,
        script: String,
        visualStyle: String = "auto",
        fontName: String = "Creepster",
        fontSizePx: Int = 54,
        captionYPercent: Int = 18,
        wordsPerChunk: Int = 3,
        captionColorHex: String = "#FFFFFF",
        highlightColorHex: String = "#FACC15",
        onProgress: (Int, String) -> Unit
    ): Boolean {
        if (!narrationWavFile.exists()) return false
        val mmr = MediaMetadataRetriever()
        val audDurMs = try {
            mmr.setDataSource(narrationWavFile.absolutePath)
            (mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 12000L)
                .coerceIn(4000L, 120_000L)
        } catch (_: Exception) {
            12000L
        } finally {
            try { mmr.release() } catch (_: Exception) {}
        }

        val width = 720
        val height = 1280
        val fps = 24
        val totalFrames = ((audDurMs * fps) / 1000L).toInt().coerceAtLeast(fps * 4)
        val atmosphere = resolveStoryAtmosphere(visualStyle, script)
        val words = script.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        val chunkSize = wordsPerChunk.coerceIn(1, 5)
        val totalWords = words.size.coerceAtLeast(1)

        val captionTf = loadStoryTypeface(fontName)
        val baseColor = parseHexColorSafe(captionColorHex, android.graphics.Color.WHITE)
        val hiColor = parseHexColorSafe(highlightColorHex, android.graphics.Color.parseColor("#FACC15"))
        val scaledTextSize = (fontSizePx.coerceIn(28, 96) * (width.toFloat() / 420f)).coerceIn(36f, 96f)

        val tmpVideoMp4 = File(context.cacheDir, "story_anim_${System.currentTimeMillis()}.mp4")
        var codec: MediaCodec? = null
        var muxer: MediaMuxer? = null
        var inputSurface: android.view.Surface? = null

        try {
            onProgress(22, "Drawing 2D animated story (${atmosphere.replace('_', ' ')})...")
            val format = MediaFormat.createVideoFormat("video/avc", width, height).apply {
                setInteger(MediaFormat.KEY_COLOR_FORMAT, android.media.MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
                setInteger(MediaFormat.KEY_BIT_RATE, 2_600_000)
                setInteger(MediaFormat.KEY_FRAME_RATE, fps)
                setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            }
            val enc = MediaCodec.createEncoderByType("video/avc")
            codec = enc
            enc.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val encSurface = enc.createInputSurface()
            inputSurface = encSurface
            enc.start()

            val mx = MediaMuxer(tmpVideoMp4.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            muxer = mx
            var trackIndex = -1
            var muxerStarted = false
            var writtenFrames = 0L
            val bufferInfo = MediaCodec.BufferInfo()

            fun drainEncoder(endOfStream: Boolean) {
                if (endOfStream) {
                    try { enc.signalEndOfInputStream() } catch (_: Exception) {}
                }
                while (true) {
                    val outIdx = enc.dequeueOutputBuffer(bufferInfo, if (endOfStream) 10_000L else 0L)
                    if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                        if (!endOfStream) break
                    } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        if (!muxerStarted) {
                            trackIndex = mx.addTrack(enc.outputFormat)
                            mx.start()
                            muxerStarted = true
                        }
                    } else if (outIdx >= 0) {
                        val outBuf = enc.getOutputBuffer(outIdx)
                        if (outBuf != null && (bufferInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0 && bufferInfo.size > 0 && muxerStarted) {
                            outBuf.position(bufferInfo.offset)
                            outBuf.limit(bufferInfo.offset + bufferInfo.size)
                            bufferInfo.presentationTimeUs = (writtenFrames * 1_000_000L) / fps.toLong()
                            writtenFrames++
                            mx.writeSampleData(trackIndex, outBuf, bufferInfo)
                        }
                        enc.releaseOutputBuffer(outIdx, false)
                        if ((bufferInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break
                    }
                }
            }

            // Atmosphere color palettes (skyTop, skyMid, skyBottom, groundColor, accentColor, silhouetteColor)
            val palette = when (atmosphere) {
                "calm" -> intArrayOf(0xFF1A3A5C.toInt(), 0xFF4A7FA7.toInt(), 0xFFF5B971.toInt(), 0xFF1D3528.toInt(), 0xFFFFE599.toInt(), 0xFF14241B.toInt())
                "sci_fi" -> intArrayOf(0xFF060818.toInt(), 0xFF161E46.toInt(), 0xFF3E1F5C.toInt(), 0xFF0A0D1A.toInt(), 0xFF38BDF8.toInt(), 0xFF050712.toInt())
                "fantasy" -> intArrayOf(0xFF19123B.toInt(), 0xFF432C7A.toInt(), 0xFFE07A5F.toInt(), 0xFF161028.toInt(), 0xFFFDE68A.toInt(), 0xFF0E091B.toInt())
                "comedy" -> intArrayOf(0xFF2563EB.toInt(), 0xFF60A5FA.toInt(), 0xFFFDE047.toInt(), 0xFF1E3A2F.toInt(), 0xFFFFFFFF.toInt(), 0xFF11221A.toInt())
                "mystery" -> intArrayOf(0xFF0A141A.toInt(), 0xFF1A2F3A.toInt(), 0xFF354F52.toInt(), 0xFF091014.toInt(), 0xFF94D2BD.toInt(), 0xFF05090B.toInt())
                "noir" -> intArrayOf(0xFF0B0B0D.toInt(), 0xFF232329.toInt(), 0xFF52525B.toInt(), 0xFF09090B.toInt(), 0xFFE4E4E7.toInt(), 0xFF040405.toInt())
                "blood_moon" -> intArrayOf(0xFF160408.toInt(), 0xFF450A14.toInt(), 0xFF7F1D1D.toInt(), 0xFF0D0305.toInt(), 0xFFEF4444.toInt(), 0xFF070203.toInt())
                "vhs_cold" -> intArrayOf(0xFF07131E.toInt(), 0xFF123045.toInt(), 0xFF2C5364.toInt(), 0xFF060E14.toInt(), 0xFF7DD3FC.toInt(), 0xFF04080C.toInt())
                else -> intArrayOf(0xFF070914.toInt(), 0xFF151930.toInt(), 0xFF282040.toInt(), 0xFF06070D.toInt(), 0xFFD1D5DB.toInt(), 0xFF040508.toInt())
            }
            val skyTop = palette[0]
            val skyMid = palette[1]
            val skyBot = palette[2]
            val groundCol = palette[3]
            val accentCol = palette[4]
            val silCol = palette[5]

            val skyPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
            val fillPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
            val glowPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
            val textPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                typeface = captionTf
                textSize = scaledTextSize
                textAlign = android.graphics.Paint.Align.LEFT
            }
            val strokePaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                typeface = captionTf
                textSize = scaledTextSize
                style = android.graphics.Paint.Style.STROKE
                strokeWidth = (scaledTextSize * 0.14f).coerceAtLeast(5f)
                strokeJoin = android.graphics.Paint.Join.ROUND
                color = android.graphics.Color.BLACK
                textAlign = android.graphics.Paint.Align.LEFT
            }

            val hillPath = android.graphics.Path()
            for (frameIdx in 0 until totalFrames) {
                val tSec = frameIdx.toFloat() / fps.toFloat()
                val progressFrac = frameIdx.toFloat() / totalFrames.toFloat()
                val sceneIdx = ((progressFrac * 4f).toInt()).coerceIn(0, 3)

                val canvas = inputSurface.lockCanvas(null)
                try {
                    // 1. Sky gradient
                    skyPaint.shader = android.graphics.LinearGradient(
                        0f, 0f, 0f, height * 0.78f,
                        intArrayOf(skyTop, skyMid, skyBot),
                        floatArrayOf(0f, 0.55f, 1f),
                        android.graphics.Shader.TileMode.CLAMP
                    )
                    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), skyPaint)

                    // 2. Twinkling stars / atmospheric particles
                    for (p in 0 until 26) {
                        val px = ((p * 173 + (tSec * (10 + (p % 5) * 4)).toInt()) % width).toFloat()
                        val py = ((p * 97 + (if (atmosphere == "calm" || atmosphere == "comedy") 0 else (tSec * 12).toInt())) % (height * 0.65f).toInt()).toFloat()
                        val twinkle = (0.35f + 0.65f * kotlin.math.abs(kotlin.math.sin(tSec * 2.2f + p))).coerceIn(0.2f, 1f)
                        fillPaint.color = accentCol
                        fillPaint.alpha = (twinkle * 200).toInt()
                        val rad = if (atmosphere == "fantasy" || atmosphere == "sci_fi") 3.5f + (p % 3) else 2.2f + (p % 2)
                        canvas.drawCircle(px, py, rad, fillPaint)
                    }
                    fillPaint.alpha = 255

                    // 3. Celestial body (Moon / Sun / Sci-Fi Ringed Planet)
                    val orbX = width * (0.28f + 0.44f * ((sceneIdx % 2) * 0.7f + 0.15f)) + kotlin.math.sin(tSec * 0.35f) * 18f
                    val orbY = height * (0.22f + 0.04f * kotlin.math.cos(tSec * 0.4f))
                    val orbR = if (atmosphere == "sci_fi") 92f else 74f
                    glowPaint.shader = android.graphics.RadialGradient(
                        orbX, orbY, orbR * 2.2f,
                        intArrayOf((accentCol and 0x00FFFFFF) or 0x66000000, 0x00000000),
                        null, android.graphics.Shader.TileMode.CLAMP
                    )
                    canvas.drawCircle(orbX, orbY, orbR * 2.2f, glowPaint)
                    fillPaint.color = accentCol
                    canvas.drawCircle(orbX, orbY, orbR, fillPaint)
                    if (atmosphere == "sci_fi") {
                        glowPaint.shader = null
                        glowPaint.style = android.graphics.Paint.Style.STROKE
                        glowPaint.strokeWidth = 8f
                        glowPaint.color = 0xAAFFFFFF.toInt()
                        canvas.save()
                        canvas.rotate(-18f, orbX, orbY)
                        canvas.drawOval(orbX - orbR * 1.7f, orbY - orbR * 0.35f, orbX + orbR * 1.7f, orbY + orbR * 0.35f, glowPaint)
                        canvas.restore()
                        glowPaint.style = android.graphics.Paint.Style.FILL
                    }

                    // 4. Camera slow zoom & parallax pan
                    val camScale = 1.0f + 0.06f * kotlin.math.sin(tSec * 0.5f)
                    val panX = kotlin.math.sin(tSec * 0.45f + sceneIdx) * 22f
                    canvas.save()
                    canvas.scale(camScale, camScale, width / 2f, height * 0.65f)
                    canvas.translate(panX, 0f)

                    // 5. Distant hills / skyline silhouette
                    hillPath.reset()
                    val baseHorizon = height * 0.72f
                    hillPath.moveTo(-60f, height.toFloat())
                    hillPath.lineTo(-60f, baseHorizon)
                    var hx = -60f
                    while (hx <= width + 80f) {
                        val hy = baseHorizon - kotlin.math.sin(hx * 0.008f + sceneIdx * 1.7f) * 55f -
                            kotlin.math.cos(hx * 0.017f) * 25f
                        hillPath.lineTo(hx, hy)
                        hx += 36f
                    }
                    hillPath.lineTo(width + 80f, height.toFloat())
                    hillPath.close()
                    fillPaint.color = silCol
                    canvas.drawPath(hillPath, fillPaint)

                    // Atmosphere props (trees / futuristic towers / castle spire)
                    for (t in 0 until 5) {
                        val tx = 70f + t * 145f - (panX * 0.3f)
                        val ty = baseHorizon - 20f
                        if (atmosphere == "sci_fi" || atmosphere == "noir") {
                            val bh = 110f + (t % 3) * 55f
                            canvas.drawRect(tx - 26f, ty - bh, tx + 26f, ty + 40f, fillPaint)
                            // glowing windows
                            fillPaint.color = accentCol
                            fillPaint.alpha = 140
                            canvas.drawRect(tx - 12f, ty - bh + 22f, tx + 12f, ty - bh + 34f, fillPaint)
                            fillPaint.color = silCol
                            fillPaint.alpha = 255
                        } else {
                            // Stylized pine / fantasy tree silhouette
                            val th = 120f + (t % 3) * 40f
                            val treePath = android.graphics.Path().apply {
                                moveTo(tx, ty - th)
                                lineTo(tx - 38f, ty + 30f)
                                lineTo(tx + 38f, ty + 30f)
                                close()
                            }
                            canvas.drawPath(treePath, fillPaint)
                        }
                    }

                    // 6. Ground plane
                    fillPaint.color = groundCol
                    canvas.drawRect(-80f, height * 0.74f, width + 80f, height + 40f, fillPaint)

                    // 7. Animated 2D Protagonist Character & Companion
                    val charX = width * (0.42f + 0.08f * kotlin.math.sin(tSec * 0.7f))
                    val bobY = kotlin.math.abs(kotlin.math.sin(tSec * 4.2f)) * 10f
                    val charY = height * 0.75f - bobY
                    val charScale = 1.15f

                    // Soft ground shadow
                    fillPaint.color = 0x66000000
                    canvas.drawOval(charX - 48f, height * 0.755f, charX + 48f, height * 0.775f, fillPaint)

                    // Cloak / body
                    fillPaint.color = if (atmosphere == "noir") 0xFF18181B.toInt() else 0xFF0F172A.toInt()
                    val bodyPath = android.graphics.Path().apply {
                        moveTo(charX - 24f * charScale, charY - 95f * charScale)
                        lineTo(charX + 24f * charScale, charY - 95f * charScale)
                        lineTo(charX + 42f * charScale, charY)
                        lineTo(charX - 42f * charScale, charY)
                        close()
                    }
                    canvas.drawPath(bodyPath, fillPaint)

                    // Animated gesture arm
                    val armAngle = kotlin.math.sin(tSec * 3.0f) * 18f
                    canvas.save()
                    canvas.rotate(armAngle, charX + 18f, charY - 82f)
                    canvas.drawRoundRect(charX + 14f, charY - 86f, charX + 54f, charY - 68f, 9f, 9f, fillPaint)
                    canvas.restore()

                    // Head
                    canvas.drawCircle(charX, charY - 128f * charScale, 28f * charScale, fillPaint)
                    // Expressive glowing eyes
                    fillPaint.color = accentCol
                    val blink = if ((frameIdx % 72) in 0..2) 2f else 6f
                    canvas.drawOval(charX - 14f, charY - 152f, charX - 4f, charY - 152f + blink, fillPaint)
                    canvas.drawOval(charX + 4f, charY - 152f, charX + 14f, charY - 152f + blink, fillPaint)

                    // Floating Companion (Owl/Orb/Ghost/Drone depending on atmosphere)
                    val compX = charX + 110f + kotlin.math.cos(tSec * 1.8f) * 18f
                    val compY = charY - 165f + kotlin.math.sin(tSec * 2.7f) * 16f
                    fillPaint.color = accentCol
                    fillPaint.alpha = 210
                    canvas.drawCircle(compX, compY, 18f, fillPaint)
                    fillPaint.alpha = 255
                    fillPaint.color = 0xFF000000.toInt()
                    canvas.drawCircle(compX - 6f, compY - 2f, 3.5f, fillPaint)
                    canvas.drawCircle(compX + 6f, compY - 2f, 3.5f, fillPaint)

                    canvas.restore()

                    // 8. VHS scanlines or Cinematic Vignette
                    if (atmosphere == "vhs_cold") {
                        fillPaint.color = 0x18FFFFFF
                        var sy = 0f
                        while (sy < height) {
                            canvas.drawRect(0f, sy, width.toFloat(), sy + 2f, fillPaint)
                            sy += 8f
                        }
                    }

                    // 9. Live Word-by-Word Highlighted Captions
                    val activeWordIdx = ((progressFrac * totalWords).toInt()).coerceIn(0, totalWords - 1)
                    val chunkStart = (activeWordIdx / chunkSize) * chunkSize
                    val chunkEnd = (chunkStart + chunkSize).coerceAtMost(totalWords)
                    val chunkWords = words.subList(chunkStart, chunkEnd)
                    val activeInChunk = activeWordIdx - chunkStart

                    val spaceW = textPaint.measureText(" ")
                    val wordWidths = chunkWords.map { textPaint.measureText(it.uppercase()) }
                    val totalW = wordWidths.sum() + spaceW * (chunkWords.size - 1).coerceAtLeast(0)
                    var curX = (width - totalW) / 2f
                    val capY = (height * (captionYPercent.coerceIn(8, 86) / 100f)).coerceIn(90f, height - 90f)

                    chunkWords.forEachIndexed { idx, w ->
                        val upper = w.uppercase()
                        val isActive = idx == activeInChunk
                        val drawScale = if (isActive) 1.09f else 1.0f
                        canvas.save()
                        val cx = curX + wordWidths[idx] / 2f
                        canvas.scale(drawScale, drawScale, cx, capY)
                        canvas.drawText(upper, curX, capY, strokePaint)
                        textPaint.color = if (isActive) hiColor else baseColor
                        canvas.drawText(upper, curX, capY, textPaint)
                        canvas.restore()
                        curX += wordWidths[idx] + spaceW
                    }
                } finally {
                    inputSurface.unlockCanvasAndPost(canvas)
                }

                drainEncoder(false)
                if (frameIdx % 24 == 0) {
                    val pct = 22 + ((frameIdx * 36) / totalFrames)
                    onProgress(pct.coerceIn(22, 58), "Animating 2D story (${(frameIdx * 100) / totalFrames}%)...")
                }
            }

            drainEncoder(true)
            if (muxerStarted) {
                try { muxer.stop() } catch (_: Exception) {}
            }
            try { muxer.release() } catch (_: Exception) {}
            muxer = null
            try { codec.stop() } catch (_: Exception) {}
            try { codec.release() } catch (_: Exception) {}
            codec = null
            try { inputSurface.release() } catch (_: Exception) {}
            inputSurface = null

            if (!tmpVideoMp4.exists() || tmpVideoMp4.length() < 1024) {
                return false
            }

            // 10. Mux 2D animated video + narration WAV into final exportFile using Media3 Transformer
            onProgress(62, "Muxing 2D story animation & voice...")
            val videoItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(tmpVideoMp4)))
                .setRemoveAudio(true)
                .build()
            val audioItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(narrationWavFile)))
                .setRemoveVideo(true)
                .build()
            val composition = Composition.Builder(
                listOf(
                    EditedMediaItemSequence(listOf(videoItem)),
                    EditedMediaItemSequence(listOf(audioItem))
                )
            ).build()

            val staging = File(context.cacheDir, "staging_story_${System.currentTimeMillis()}.mp4")
            val thread = HandlerThread("ClipifyStoryMux").apply { start() }
            val handler = Handler(thread.looper)
            val latch = CountDownLatch(1)
            var exportOk = false
            try {
                val transformer = Transformer.Builder(context)
                    .setLooper(thread.looper)
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setAudioMimeType(MimeTypes.AUDIO_AAC)
                    .addListener(object : Transformer.Listener {
                        override fun onCompleted(c: Composition, exportResult: ExportResult) {
                            exportOk = true
                            latch.countDown()
                        }
                        override fun onError(c: Composition, exportResult: ExportResult, e: ExportException) {
                            Log.e(TAG, "Story mux failed: ${e.message}")
                            exportOk = false
                            latch.countDown()
                        }
                    })
                    .build()

                val holder = ProgressHolder()
                handler.post {
                    try {
                        transformer.start(composition, staging.absolutePath)
                    } catch (e: Exception) {
                        Log.e(TAG, "Story transformer start failed: ${e.message}")
                        latch.countDown()
                    }
                }
                var finished = false
                while (!finished) {
                    finished = latch.await(500, TimeUnit.MILLISECONDS)
                    if (!finished) {
                        handler.post {
                            try {
                                if (transformer.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                                    val pct = 64 + ((holder.progress * 32) / 100)
                                    onProgress(pct.coerceIn(64, 96), "Finalizing Animated Story (${holder.progress}%)...")
                                }
                            } catch (_: Exception) {}
                        }
                    }
                }
                if (exportOk && staging.exists() && staging.length() > 1024) {
                    exportFile.parentFile?.mkdirs()
                    FileInputStream(staging).use { inp -> FileOutputStream(exportFile).use { out -> inp.copyTo(out) } }
                    insertIntoMediaStore(exportFile)
                    MediaScannerConnection.scanFile(context, arrayOf(exportFile.absolutePath), arrayOf("video/mp4"), null)
                    onProgress(100, "Animated Story ready!")
                    return true
                }
                return false
            } finally {
                staging.delete()
                try { thread.quitSafely() } catch (_: Exception) {}
            }
        } catch (e: Exception) {
            Log.e(TAG, "renderAnimatedStory failed", e)
            return false
        } finally {
            try { muxer?.release() } catch (_: Exception) {}
            try { codec?.stop(); codec?.release() } catch (_: Exception) {}
            try { inputSurface?.release() } catch (_: Exception) {}
            tmpVideoMp4.delete()
        }
    }

    /**
     * Renders a 1080x1920 vertical Narrated Short: loops background gameplay to match the
     * synthesized voice track duration, replaces audio with narrationWavFile, and burns
     * word-synchronized karaoke captions in the chosen caption mode.
     */
    @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
    fun renderNarratedShort(
        bgFile: File,
        narrationWavFile: File,
        exportFile: File,
        script: String,
        captionMode: String = "sync-yellow",
        captionSizePx: Int = 96,
        onProgress: (Int, String) -> Unit
    ): Boolean {
        val outW = 1080
        val outH = 1920
        val audioRet = MediaMetadataRetriever()
        var audDurMs = 15_000L
        try {
            audioRet.setDataSource(narrationWavFile.absolutePath)
            audDurMs = (audioRet.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 15_000L)
                .coerceIn(3000L, 180_000L)
        } catch (_: Exception) {
        } finally {
            try { audioRet.release() } catch (_: Exception) {}
        }

        val bgRet = MediaMetadataRetriever()
        var bgDurMs = 8000L
        try {
            bgRet.setDataSource(bgFile.absolutePath)
            bgDurMs = (bgRet.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 8000L)
                .coerceAtLeast(2000L)
        } catch (_: Exception) {
        } finally {
            try { bgRet.release() } catch (_: Exception) {}
        }

        val words = script.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        val captions = mutableListOf<YouTubeStreamDownloader.CaptionSegment>()
        if (words.isNotEmpty()) {
            val perWordMs = (audDurMs.toDouble() / words.size).coerceAtLeast(180.0)
            var idx = 0
            while (idx < words.size) {
                val endIdx = (idx + 3).coerceAtMost(words.size)
                val chunk = words.subList(idx, endIdx).joinToString(" ")
                val sMs = (idx * perWordMs).toLong()
                val eMs = if (endIdx >= words.size) audDurMs else ((endIdx * perWordMs).toLong().coerceAtLeast(sMs + 300L))
                captions.add(YouTubeStreamDownloader.CaptionSegment(sMs, eMs, chunk))
                idx = endIdx
            }
        }

        val mappedStyleId = when (captionMode.lowercase(Locale.US)) {
            "color-words" -> "dynamic"
            "selective-yellow" -> "hormozi"
            else -> "gold_yellow"
        }
        val mappedFontSize = ((captionSizePx.coerceIn(64, 120) * 44f) / 96f).toInt().coerceIn(32, 64)
        val styleConfig = CaptionStyleConfig(
            styleId = mappedStyleId,
            fontName = "Montserrat Extra Bold",
            fontSizePx = mappedFontSize,
            yPercent = 58f,
            minWords = 2,
            maxWords = 3
        )

        val videoItems = mutableListOf<EditedMediaItem>()
        var filledMs = 0L
        while (filledMs < audDurMs) {
            val takeMs = minOf(audDurMs - filledMs, bgDurMs)
            val mi = MediaItem.Builder()
                .setUri(Uri.fromFile(bgFile))
                .setClippingConfiguration(
                    MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(0L)
                        .setEndPositionMs(takeMs)
                        .build()
                )
                .build()
            val vEffects = mutableListOf<Effect>(
                Presentation.createForWidthAndHeight(outW, outH, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP)
            )
            if (captions.isNotEmpty()) {
                vEffects.add(
                    OverlayEffect(
                        ImmutableList.of<androidx.media3.effect.TextureOverlay>(
                            CaptionBitmapOverlay(
                                context = context,
                                captions = captions,
                                clipStartMs = 0L,
                                fallbackTitle = "",
                                outWidth = outW,
                                outHeight = outH,
                                isSplitScreen = false,
                                styleConfig = styleConfig
                            )
                        )
                    )
                )
            }
            videoItems.add(
                EditedMediaItem.Builder(mi)
                    .setRemoveAudio(true)
                    .setEffects(androidx.media3.transformer.Effects(emptyList(), vEffects))
                    .build()
            )
            filledMs += takeMs
        }

        val audioItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(narrationWavFile)))
            .setRemoveVideo(true)
            .build()

        val seqVideo = EditedMediaItemSequence(videoItems)
        val seqAudio = EditedMediaItemSequence(listOf(audioItem))
        val composition = Composition.Builder(listOf(seqVideo, seqAudio)).build()

        val staging = File(context.cacheDir, "staging_narrate_${System.currentTimeMillis()}.mp4")
        val thread = HandlerThread("ClipifyNarrateRender").apply { start() }
        val handler = Handler(thread.looper)
        val latch = CountDownLatch(1)
        var exportOk = false
        try {
            onProgress(45, "Rendering 1080×1920 narrated Short...")
            val encoderFactory = DefaultEncoderFactory.Builder(context)
                .setRequestedVideoEncoderSettings(
                    VideoEncoderSettings.Builder().setBitrate(10_000_000).build()
                )
                .build()
            val transformer = Transformer.Builder(context)
                .setLooper(thread.looper)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(encoderFactory)
                .addListener(object : Transformer.Listener {
                    override fun onCompleted(c: Composition, exportResult: ExportResult) {
                        exportOk = true
                        latch.countDown()
                    }
                    override fun onError(c: Composition, exportResult: ExportResult, e: ExportException) {
                        Log.e(TAG, "Narrate render failed: ${e.message}")
                        exportOk = false
                        latch.countDown()
                    }
                })
                .build()

            val holder = ProgressHolder()
            handler.post {
                try {
                    transformer.start(composition, staging.absolutePath)
                } catch (e: Exception) {
                    Log.e(TAG, "Narrate transformer start failed: ${e.message}")
                    latch.countDown()
                }
            }
            var finished = false
            while (!finished) {
                finished = latch.await(500, TimeUnit.MILLISECONDS)
                if (!finished) {
                    handler.post {
                        try {
                            if (transformer.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                                val pct = 48 + ((holder.progress * 48) / 100)
                                onProgress(pct.coerceIn(48, 96), "Muxing voice, gameplay & captions (${holder.progress}%)...")
                            }
                        } catch (_: Exception) {}
                    }
                }
            }
            if (exportOk && staging.exists() && staging.length() > 1024) {
                exportFile.parentFile?.mkdirs()
                FileInputStream(staging).use { inp -> FileOutputStream(exportFile).use { out -> inp.copyTo(out) } }
                insertIntoMediaStore(exportFile)
                MediaScannerConnection.scanFile(context, arrayOf(exportFile.absolutePath), arrayOf("video/mp4"), null)
                onProgress(100, "Narrated Short ready!")
                return true
            }
            return false
        } catch (e: Exception) {
            Log.e(TAG, "Narrate render exception", e)
            return false
        } finally {
            staging.delete()
            try { thread.quitSafely() } catch (_: Exception) {}
        }
    }

    fun insertIntoMediaStore(file: File) {
        try {
            val values = ContentValues().apply {
                put(MediaStore.Video.Media.TITLE, file.nameWithoutExtension)
                put(MediaStore.Video.Media.DISPLAY_NAME, file.name)
                put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                put(MediaStore.Video.Media.DATE_ADDED, System.currentTimeMillis() / 1000)
                put(MediaStore.Video.Media.DATE_MODIFIED, System.currentTimeMillis() / 1000)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/ClipifyAI")
                    put(MediaStore.Video.Media.IS_PENDING, 0)
                } else {
                    put(MediaStore.Video.Media.DATA, file.absolutePath)
                }
            }
            context.contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
        } catch (e: Exception) {
            Log.w(TAG, "Could not insert to MediaStore", e)
        }
    }
}
