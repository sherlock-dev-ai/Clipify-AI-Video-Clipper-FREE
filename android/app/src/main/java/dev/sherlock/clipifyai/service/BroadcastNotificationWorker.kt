package dev.sherlock.clipifyai.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import dev.sherlock.clipifyai.BuildConfig
import dev.sherlock.clipifyai.MainActivity
import dev.sherlock.clipifyai.R
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

class BroadcastNotificationWorker(
    appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {

    override fun doWork(): Result {
        return try {
            pollAndPost(applicationContext)
            Result.success()
        } catch (t: Throwable) {
            Log.w(TAG, "Broadcast poll skipped: ${t.message}")
            Result.success()
        }
    }

    companion object {
        private const val TAG = "BroadcastNotifWorker"
        const val CHANNEL_ID = "clipify_broadcasts"
        private const val WORK_NAME = "clipify_broadcast_poll"
        private const val PREFS_NAME = "clipify_broadcast_prefs"
        private const val KEY_LAST_ID = "last_seen_notif_id"
        private const val KEY_LAST_AT = "last_seen_notif_at"
        private const val API_BASE = "https://db.projectclipzy.workers.dev"

        fun createChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val existing = mgr.getNotificationChannel(CHANNEL_ID)
                if (existing == null) {
                    val ch = NotificationChannel(
                        CHANNEL_ID,
                        "Clipify Announcements",
                        NotificationManager.IMPORTANCE_DEFAULT
                    ).apply {
                        description = "Important updates, promos, and announcements from Clipify AI"
                    }
                    mgr.createNotificationChannel(ch)
                }
            }
        }

        fun schedulePeriodic(context: Context) {
            try {
                createChannel(context)
                val constraints = Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
                val req = PeriodicWorkRequestBuilder<BroadcastNotificationWorker>(15, TimeUnit.MINUTES)
                    .setConstraints(constraints)
                    .build()
                WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                    WORK_NAME,
                    ExistingPeriodicWorkPolicy.KEEP,
                    req
                )
            } catch (t: Throwable) {
                Log.w(TAG, "WorkManager schedule skipped: ${t.message}")
            }
        }

        private fun isSafeHttpsUrl(raw: String): Boolean {
            if (raw.isBlank()) return false
            return try {
                val uri = Uri.parse(raw.trim())
                uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank()
            } catch (_: Exception) {
                false
            }
        }

        private fun pollAndPost(context: Context) {
            createChannel(context)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    return
                }
            }

            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val lastId = prefs.getString(KEY_LAST_ID, "") ?: ""
            val lastAt = prefs.getString(KEY_LAST_AT, "") ?: ""
            val sinceParam = if (lastAt.isNotBlank()) "&since=${Uri.encode(lastAt)}" else ""
            val urlStr = "$API_BASE/api/notifications?platform=android&version_code=${BuildConfig.VERSION_CODE}$sinceParam"

            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Cache-Control", "no-cache")
            }
            val code = conn.responseCode
            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect()
                return
            }
            val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            conn.disconnect()

            val arr: JSONArray = try {
                val trimmed = body.trim()
                if (trimmed.startsWith("[")) JSONArray(trimmed)
                else JSONObject(trimmed).optJSONArray("notifications") ?: JSONArray()
            } catch (_: Exception) {
                return
            }
            if (arr.length() == 0) return

            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                if (obj.optBoolean("active", true).not() || obj.optString("status") == "paused") continue
                val id = obj.optString("id", "").trim()
                val title = obj.optString("title", "").trim()
                val message = obj.optString("message", "").trim()
                if (id.isEmpty() || title.isEmpty()) continue
                if (id == lastId) break

                val ctaUrl = obj.optString("cta_url", "").trim()
                val clickIntent = if (isSafeHttpsUrl(ctaUrl)) {
                    Intent(Intent.ACTION_VIEW, Uri.parse(ctaUrl)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                } else {
                    Intent(context, MainActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    }
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
                val pi = PendingIntent.getActivity(context, id.hashCode(), clickIntent, flags)

                val notif = NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title)
                    .setContentText(message)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(message))
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .build()

                try {
                    NotificationManagerCompat.from(context).notify(id.hashCode(), notif)
                } catch (_: SecurityException) {}

                val createdAt = obj.optString("created_at", "")
                prefs.edit()
                    .putString(KEY_LAST_ID, id)
                    .putString(KEY_LAST_AT, createdAt)
                    .apply()
                break
            }
        }
    }
}
