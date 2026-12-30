package dev.sherlock.clipifyai.network

import android.util.Log
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.StringReader
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.TimeUnit

object MobileTrendingFetcher {
    private const val TAG = "MobileTrendingFetcher"

    private data class RegionMeta(
        val gl: String,
        val hl: String,
        val geo: String,
        val label: String,
        val liveQuery: String,
        val vidQuery: String,
    )

    private val REGION_MAP = mapOf(
        "US" to RegionMeta("US", "en", "US", "USA", "live stream USA gaming", "trending today USA"),
        "GB" to RegionMeta("GB", "en", "GB", "UK", "UK live stream BBC Sky gaming", "trending UK today"),
        "IN" to RegionMeta("IN", "en", "IN", "India", "India live stream gaming", "trending India today"),
        "CA" to RegionMeta("CA", "en", "CA", "Canada", "Canada live stream gaming", "trending Canada today"),
        "DE" to RegionMeta("DE", "de", "DE", "Germany", "Deutschland livestream tagesschau", "Deutschland trends heute"),
        "JP" to RegionMeta("JP", "ja", "JP", "Japan", "日本 ライブ配信 ゲーム", "日本 トレンド 今日"),
        "BR" to RegionMeta("BR", "pt", "BR", "Brazil", "Brasil ao vivo noticias", "em alta Brasil hoje"),
        "ALL" to RegionMeta("US", "en", "", "Global", "worldwide live stream gaming", "top viral videos 2026"),
    )

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(14, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    private fun normalizeRegion(raw: String): String {
        val up = raw.trim().uppercase(Locale.US)
        if (up == "UK") return "GB"
        return if (REGION_MAP.containsKey(up)) up else "US"
    }

    fun fetchTrending(platform: String, query: String, region: String = "US"): String {
        val cleanQuery = query.trim()
        val regCode = normalizeRegion(region)
        val meta = REGION_MAP[regCode] ?: REGION_MAP["US"]!!
        val topics = if (cleanQuery.isEmpty() && meta.geo.isNotEmpty()) fetchGoogleTrendsTopics(meta.geo, 5) else emptyList()

        val gameplayVideos = JSONArray()
        val seenVidIds = HashSet<String>()
        if (cleanQuery.isNotEmpty()) {
            val found = fetchYouTubeInnertube(cleanQuery, meta.gl, meta.hl, liveOnly = false, limit = 10)
            for (i in 0 until found.length()) {
                val item = found.optJSONObject(i) ?: continue
                val id = item.optString("id")
                if (id.isNotEmpty() && seenVidIds.add(id)) gameplayVideos.put(item)
            }
        } else if (topics.isNotEmpty()) {
            for (topic in topics.take(4)) {
                val found = fetchYouTubeInnertube(topic, meta.gl, meta.hl, liveOnly = false, limit = 3)
                for (i in 0 until found.length()) {
                    val item = found.optJSONObject(i) ?: continue
                    val id = item.optString("id")
                    if (id.isNotEmpty() && seenVidIds.add(id)) gameplayVideos.put(item)
                }
            }
        }
        if (gameplayVideos.length() == 0) {
            val fallback = fetchYouTubeInnertube(meta.vidQuery, meta.gl, meta.hl, liveOnly = false, limit = 10)
            for (i in 0 until fallback.length()) {
                val item = fallback.optJSONObject(i) ?: continue
                val id = item.optString("id")
                if (id.isNotEmpty() && seenVidIds.add(id)) gameplayVideos.put(item)
            }
        }

        val liveQ = if (cleanQuery.isNotEmpty()) "$cleanQuery live" else meta.liveQuery
        val liveStreams = fetchYouTubeInnertube(liveQ, meta.gl, meta.hl, liveOnly = true, limit = 8)

        val topicsArr = JSONArray().apply { topics.forEach { put(it) } }
        return JSONObject().apply {
            put("ok", true)
            put("platform", platform)
            put("query", cleanQuery)
            put("region", regCode)
            put("region_label", meta.label)
            put("trending_topics", topicsArr)
            put("source", "youtube_regional_innertube")
            put("gameplay_videos", gameplayVideos)
            put("live_streams", liveStreams)
        }.toString()
    }

    private fun fetchGoogleTrendsTopics(geo: String, limit: Int): List<String> {
        val out = ArrayList<String>()
        try {
            val url = "https://trends.google.com/trending/rss?geo=${URLEncoder.encode(geo, "UTF-8")}"
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
                .get()
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return out
                val xml = resp.body?.string().orEmpty()
                if (xml.isBlank()) return out
                val parser = XmlPullParserFactory.newInstance().newPullParser()
                parser.setInput(StringReader(xml))
                var inItem = false
                var inTitle = false
                var event = parser.eventType
                while (event != XmlPullParser.END_DOCUMENT && out.size < limit) {
                    when (event) {
                        XmlPullParser.START_TAG -> {
                            when (parser.name) {
                                "item" -> inItem = true
                                "title" -> if (inItem) inTitle = true
                            }
                        }
                        XmlPullParser.TEXT -> {
                            if (inItem && inTitle) {
                                val t = parser.text?.trim().orEmpty()
                                if (t.isNotEmpty() && !out.contains(t)) out.add(t)
                            }
                        }
                        XmlPullParser.END_TAG -> {
                            when (parser.name) {
                                "title" -> inTitle = false
                                "item" -> inItem = false
                            }
                        }
                    }
                    event = parser.next()
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Google Trends RSS failed for $geo: ${e.message}")
        }
        return out
    }

    private fun fetchYouTubeInnertube(query: String, gl: String, hl: String, liveOnly: Boolean, limit: Int): JSONArray {
        val arr = JSONArray()
        try {
            val payload = JSONObject().apply {
                put("context", JSONObject().apply {
                    put("client", JSONObject().apply {
                        put("clientName", "WEB")
                        put("clientVersion", "2.20250101.00.00")
                        put("gl", gl)
                        put("hl", hl)
                    })
                })
                put("query", query)
                if (liveOnly) put("params", "EgJAAQ%3D%3D")
            }
            val req = Request.Builder()
                .url("https://www.youtube.com/youtubei/v1/search?prettyPrint=false")
                .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
                .header("Accept-Language", "$hl-$gl,$hl;q=0.9,en;q=0.5")
                .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return arr
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return arr
                val data = JSONObject(body)
                collectVideoRenderers(data, arr, liveOnly, limit)
            }
        } catch (e: Exception) {
            Log.w(TAG, "YouTube Innertube failed ($gl/$hl '$query'): ${e.message}")
        }
        return arr
    }

    private fun collectVideoRenderers(node: Any?, out: JSONArray, liveOnly: Boolean, limit: Int) {
        if (out.length() >= limit || node == null) return
        when (node) {
            is JSONObject -> {
                if (node.has("videoRenderer")) {
                    val vr = node.optJSONObject("videoRenderer")
                    if (vr != null) {
                        parseVideoRenderer(vr, liveOnly)?.let { out.put(it) }
                    }
                    return
                }
                val keys = node.keys()
                while (keys.hasNext() && out.length() < limit) {
                    val k = keys.next()
                    collectVideoRenderers(node.opt(k), out, liveOnly, limit)
                }
            }
            is JSONArray -> {
                for (i in 0 until node.length()) {
                    if (out.length() >= limit) break
                    collectVideoRenderers(node.opt(i), out, liveOnly, limit)
                }
            }
        }
    }

    private fun parseVideoRenderer(vr: JSONObject, liveOnly: Boolean): JSONObject? {
        val videoId = vr.optString("videoId", "")
        if (videoId.isEmpty()) return null

        val title = readText(vr.optJSONObject("title"))
        if (title.isEmpty()) return null

        val channel = readText(vr.optJSONObject("ownerText")).ifEmpty {
            readText(vr.optJSONObject("longBylineText")).ifEmpty { "Creator" }
        }
        val lengthText = readText(vr.optJSONObject("lengthText"))
        val viewText = readText(vr.optJSONObject("shortViewCountText")).ifEmpty {
            readText(vr.optJSONObject("viewCountText"))
        }

        val badgesStr = vr.optJSONArray("badges")?.toString().orEmpty().uppercase(Locale.US)
        val isLive = badgesStr.contains("BADGE_STYLE_TYPE_LIVE_NOW") || (lengthText.isEmpty() && viewText.lowercase(Locale.US).contains("watching"))
        if (liveOnly && !isLive) return null
        if (!liveOnly && isLive) return null

        val thumb = "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
        return JSONObject().apply {
            put("id", videoId)
            put("title", title)
            put("channel", channel)
            put("thumbnail", thumb)
            put("url", "https://www.youtube.com/watch?v=$videoId")
            put("is_live", isLive)
            put("game", if (isLive) "Live Stream" else "Trending")
            if (isLive) {
                put("viewers", viewText.replace(" watching", "").ifEmpty { "LIVE" })
            } else {
                put("duration", lengthText)
                put("views", viewText.replace(" views", ""))
            }
        }
    }

    private fun readText(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText", "")
        if (simple.isNotEmpty()) return simple
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            sb.append(runs.optJSONObject(i)?.optString("text", "") ?: "")
        }
        return sb.toString().trim()
    }
}
