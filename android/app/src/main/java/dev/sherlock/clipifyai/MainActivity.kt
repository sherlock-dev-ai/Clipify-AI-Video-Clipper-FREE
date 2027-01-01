package dev.sherlock.clipifyai

import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import dev.sherlock.clipifyai.databinding.ActivityMainBinding
import dev.sherlock.clipifyai.media.AndroidMediaProcessor
import dev.sherlock.clipifyai.media.MobileLiveManager
import dev.sherlock.clipifyai.media.ProjectManager
import dev.sherlock.clipifyai.network.DesktopSyncClient
import dev.sherlock.clipifyai.network.MobileTrendingFetcher
import dev.sherlock.clipifyai.network.YouTubeStreamDownloader
import dev.sherlock.clipifyai.onboarding.OnboardingActivity
import dev.sherlock.clipifyai.service.ClipifyNotifier
import dev.sherlock.clipifyai.service.RenderForegroundService
import dev.sherlock.clipifyai.service.RenderState
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "ClipifyMainActivity"
        private const val TRUSTED_ASSET_PREFIX = "/android_asset/www/"
        private const val TRUSTED_INDEX_URL = "file:///android_asset/www/index.html"
        private val ALLOWED_TABS = setOf(
            "trending", "create", "narrate", "sludge", "live", "stories",
            "ai-video", "autoclip", "projects", "editor", "instant", "promote", "more"
        )
        @Volatile private var e7SessionBooted = false
        @Volatile private var cachedOllamaUp = false
        @Volatile private var cachedOllamaModelsJson = "[]"
        @Volatile private var lastOllamaProbeMs = 0L
        private val ollamaProbeInFlight = java.util.concurrent.atomic.AtomicBoolean(false)
        @Volatile private var cachedProjectsJson: String? = null
        @Volatile private var cachedProjectsMs: Long = 0L
        private val thumbLocks = java.util.concurrent.ConcurrentHashMap<String, Any>()
        private val thumbExecutor = Executors.newFixedThreadPool(2)
    }

    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: SharedPreferences
    private var selectNavTabByTarget: ((String) -> Unit)? = null
    private lateinit var projectManager: ProjectManager
    private lateinit var mediaProcessor: AndroidMediaProcessor
    private lateinit var liveManager: MobileLiveManager
    private lateinit var syncClient: DesktopSyncClient
    private val apiExecutor = Executors.newCachedThreadPool()
    private val qwenPullRunning = java.util.concurrent.atomic.AtomicBoolean(false)
    private var initialPageLoaded = false
    @Volatile private var pendingOAuthCode: String? = null
    @Volatile private var pendingOAuthError: String? = null
    private var rewardedAd: com.google.android.gms.ads.rewarded.RewardedAd? = null
    private var isLoadingRewardedAd = false
    @Volatile private var mobileAdsInitialized = false
    @Volatile private var pendingAdShowPurpose: String? = null
    @Volatile private var lastAdLoadError = ""
    private var adLoadRetryCount = 0
    private val adRetryHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val rewardedAdUnitId: String
        get() = if (BuildConfig.DEBUG) {
            "ca-app-pub-3940256099942544/5224354917"
        } else {
            "ca-app-pub-5474439680223710/4485207627"
        }
    private val proEditJobs = java.util.concurrent.ConcurrentHashMap<String, JSONObject>()
    private val narrateJobs = java.util.concurrent.ConcurrentHashMap<String, JSONObject>()
    private var tts: TextToSpeech? = null
    private var mCurrentVideoUri: Uri? = null
    @Volatile private var localMediaPort: Int = 0
    private var localMediaServer: java.net.ServerSocket? = null
    private var localMediaThread: Thread? = null

    private val commandReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            handleCustomIntent(intent)
        }
    }

    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            val clipData = data.clipData
            if (clipData != null && clipData.itemCount > 0) {
                val uris = Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
                callback.onReceiveValue(uris)
            } else if (data.data != null) {
                callback.onReceiveValue(arrayOf(data.data!!))
            } else {
                callback.onReceiveValue(null)
            }
        } else {
            callback.onReceiveValue(null)
        }
    }

    private val selectVideoLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            mCurrentVideoUri = it
            handleSelectedVideo(it)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        prefs = getSharedPreferences("clipify_prefs", Context.MODE_PRIVATE)
        // Standalone Mobile AI is the default engine; skip the legacy multi-step setup wizard
        if (!prefs.contains("runtime_mode")) {
            prefs.edit()
                .putString("runtime_mode", "standalone")
                .putBoolean("onboarding_complete", true)
                .apply()
        } else if (!prefs.getBoolean("onboarding_complete", false)) {
            prefs.edit().putBoolean("onboarding_complete", true).apply()
        }

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#09090B")),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.parseColor("#09090B"))
        )
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        ViewCompat.requestApplyInsets(binding.root)

        projectManager = ProjectManager(this)
        mediaProcessor = AndroidMediaProcessor(this)
        liveManager = MobileLiveManager(this)
        val desktopHost = prefs.getString("desktop_ip", "http://127.0.0.1:5000") ?: "http://127.0.0.1:5000"
        syncClient = DesktopSyncClient(desktopHost)

        tts = TextToSpeech(this) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
            }
        }

        // Initialize Google Mobile Ads (AdMob) and preload first Rewarded Ad
        try {
            com.google.android.gms.ads.MobileAds.initialize(this) { status ->
                mobileAdsInitialized = true
                Log.d(TAG, "MobileAds initialized: ${status.adapterStatusMap.keys}")
                runOnUiThread { preloadRewardedAd() }
            }
        } catch (e: Exception) {
            lastAdLoadError = "Ad SDK init error: ${e.message}"
            Log.w(TAG, "MobileAds init skipped: ${e.message}")
        }

        setupWebView()
        startLocalMediaServer()
        liveManager.localServerPort = localMediaPort
        setupNavigation()
        setupHeaderListeners()
        setupRenderListener()
        loadInitialPage()
        handleCustomIntent(intent)
        requestStartupPermissionsIfNeeded()
        Thread {
            try {
                dev.sherlock.clipifyai.service.BroadcastNotificationWorker.schedulePeriodic(applicationContext)
            } catch (t: Throwable) {
                Log.w(TAG, "Broadcast worker schedule skipped: ${t.message}")
            }
        }.start()

        val filter = IntentFilter("dev.sherlock.clipifyai.ACTION_CMD")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(commandReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(commandReceiver, filter)
        }
    }

    private fun requestStartupPermissionsIfNeeded() {
        val perms = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_VIDEO) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_VIDEO)
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }
        if (perms.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, perms.toTypedArray(), 101)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 101) {
            runOnUiThread {
                binding.webView.evaluateJavascript(
                    "if(typeof window.loadProjects==='function')window.loadProjects();if(typeof window.refreshProjectsHub==='function')window.refreshProjectsHub();",
                    null
                )
            }
        }
    }

    private fun isTrustedAssetUri(uri: Uri?): Boolean {
        if (uri == null) return false
        val scheme = uri.scheme?.lowercase(Locale.US) ?: return false
        if (scheme != "file") return false
        if (!uri.host.isNullOrEmpty()) return false
        val rawPath = uri.path ?: return false
        if (rawPath.contains('\\') || rawPath.contains("..")) return false
        return rawPath.startsWith(TRUSTED_ASSET_PREFIX)
    }

    private fun isSafeExternalUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        return try {
            val uri = Uri.parse(url.trim())
            val scheme = uri.scheme?.lowercase(Locale.US)
            (scheme == "https" || scheme == "http") && !uri.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    private fun notifyAdMobRewardResult(purpose: String, rewarded: Boolean, errorMsg: String) {
        val purposeQ = JSONObject.quote(purpose)
        val errQ = JSONObject.quote(errorMsg)
        runOnUiThread {
            binding.webView.evaluateJavascript(
                "if (typeof window.onAdMobRewardResult === 'function') window.onAdMobRewardResult($purposeQ, $rewarded, $errQ);",
                null
            )
        }
    }

    private fun notifyAdMobFallbackUnlock(purpose: String, message: String) {
        val purposeQ = JSONObject.quote(purpose)
        val msgQ = JSONObject.quote(message)
        runOnUiThread {
            binding.webView.evaluateJavascript(
                "if (typeof window.onAdMobFallbackUnlock === 'function') window.onAdMobFallbackUnlock($purposeQ, $msgQ);",
                null
            )
        }
    }

    private fun checkServerAdFallbackAndFinish(purpose: String, fallbackErrorMsg: String) {
        // Only unlock single-clip generation ("generate"), never mint free tokens ("token").
        if (purpose != "generate") {
            notifyAdMobRewardResult(purpose, false, fallbackErrorMsg)
            return
        }
        apiExecutor.execute {
            var allowed = false
            try {
                val client = okhttp3.OkHttpClient.Builder()
                    .cache(null)
                    .connectTimeout(5, java.util.concurrent.TimeUnit.SECONDS)
                    .readTimeout(5, java.util.concurrent.TimeUnit.SECONDS)
                    .callTimeout(6, java.util.concurrent.TimeUnit.SECONDS)
                    .build()
                val req = okhttp3.Request.Builder()
                    .url("https://db.projectclipzy.workers.dev/api/ad-status")
                    .cacheControl(okhttp3.CacheControl.FORCE_NETWORK)
                    .header("Cache-Control", "no-cache")
                    .header("Pragma", "no-cache")
                    .header("Accept", "application/json")
                    .get()
                    .build()
                client.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    Log.d(TAG, "ad-status check status=${resp.code} body=${raw.take(120)}")
                    if (resp.code == 200) {
                        val json = JSONObject(raw)
                        allowed = json.optBoolean("ad_fallback_enabled", false)
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "ad-status check failed (blocking fallback): ${e.message}")
                allowed = false
            }
            if (allowed) {
                notifyAdMobFallbackUnlock(
                    purpose,
                    "Ads are temporarily unavailable — starting your clip free"
                )
            } else {
                notifyAdMobRewardResult(purpose, false, fallbackErrorMsg)
            }
        }
    }

    private fun describeAdLoadError(code: Int, message: String): String {
        val lower = message.lowercase(Locale.US)
        if (lower.contains("publisher data not found")) {
            return "AdMob publisher/ad unit not found or not active yet (code 3). Check App ID, ad unit ID, Payments & Play Store linking in AdMob console."
        }
        val hint = when (code) {
            0 -> "AdMob internal error (code 0)"
            1 -> "Invalid ad unit request (code 1)"
            2 -> "Network error — check internet or ad blocker/Private DNS (code 2)"
            3 -> "No ad fill right now (code 3). For new/sideloaded apps, AdMob needs Play Store linking & app-ads.txt"
            9 -> "AdMob App ID missing (code 9)"
            else -> "Ad unavailable (code $code)"
        }
        return if (message.isNotBlank() && code != 3 && code != 2) "$hint: $message" else hint
    }

    private fun preloadRewardedAd(onLoaded: ((com.google.android.gms.ads.rewarded.RewardedAd?) -> Unit)? = null) {
        if (rewardedAd != null) {
            onLoaded?.invoke(rewardedAd)
            return
        }
        if (!mobileAdsInitialized) {
            // Defer load until MobileAds.initialize completes (prevents premature load failures on cold start)
            try {
                com.google.android.gms.ads.MobileAds.initialize(this) {
                    mobileAdsInitialized = true
                    runOnUiThread { preloadRewardedAd(onLoaded) }
                }
            } catch (e: Exception) {
                val msg = "Ad SDK unavailable: ${e.message}"
                lastAdLoadError = msg
                Log.w(TAG, msg)
                onLoaded?.invoke(null)
            }
            return
        }
        if (isLoadingRewardedAd) {
            return
        }
        isLoadingRewardedAd = true
        val adRequest = com.google.android.gms.ads.AdRequest.Builder().build()
        com.google.android.gms.ads.rewarded.RewardedAd.load(
            this,
            rewardedAdUnitId,
            adRequest,
            object : com.google.android.gms.ads.rewarded.RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: com.google.android.gms.ads.rewarded.RewardedAd) {
                    isLoadingRewardedAd = false
                    adLoadRetryCount = 0
                    lastAdLoadError = ""
                    rewardedAd = ad
                    Log.d(TAG, "Rewarded ad loaded (unit=$rewardedAdUnitId, debug=${BuildConfig.DEBUG})")
                    val queuedPurpose = pendingAdShowPurpose
                    if (queuedPurpose != null && !isFinishing && !isDestroyed) {
                        pendingAdShowPurpose = null
                        presentRewardedAd(ad, queuedPurpose)
                    } else {
                        onLoaded?.invoke(ad)
                    }
                }

                override fun onAdFailedToLoad(loadAdError: com.google.android.gms.ads.LoadAdError) {
                    isLoadingRewardedAd = false
                    rewardedAd = null
                    val detail = describeAdLoadError(loadAdError.code, loadAdError.message)
                    lastAdLoadError = detail
                    Log.w(TAG, "Rewarded ad failed to load (unit=$rewardedAdUnitId, code=${loadAdError.code}, domain=${loadAdError.domain}): ${loadAdError.message}")
                    val queuedPurpose = pendingAdShowPurpose
                    if (queuedPurpose != null) {
                        pendingAdShowPurpose = null
                        if (queuedPurpose == "generate") {
                            // Server-gated fallback via GET /api/ad-status for ANY AdMob load failure
                            // (including code 0 "Unable to obtain a JavascriptEngine.", code 2 network, code 3 no fill).
                            // Blocked cleanly whenever ad_fallback_enabled is false or offline.
                            checkServerAdFallbackAndFinish(queuedPurpose, detail)
                        } else {
                            notifyAdMobRewardResult(queuedPurpose, false, detail)
                        }
                    }
                    onLoaded?.invoke(null)
                    // Automatic backoff retry for background preload (max 3 attempts: 3s, 8s, 20s)
                    // Skip rapid retries on permanent publisher config errors to avoid throttling.
                    val isPublisherMissing = loadAdError.message.lowercase(Locale.US).contains("publisher data not found")
                    if (!isPublisherMissing && adLoadRetryCount < 3 && (loadAdError.code == 0 || loadAdError.code == 2 || loadAdError.code == 3)) {
                        val delays = longArrayOf(3000L, 8000L, 20000L)
                        val delayMs = delays[adLoadRetryCount]
                        adLoadRetryCount += 1
                        adRetryHandler.postDelayed({
                            if (!isFinishing && !isDestroyed && rewardedAd == null && !isLoadingRewardedAd) {
                                preloadRewardedAd()
                            }
                        }, delayMs)
                    }
                }
            }
        )
    }

    private fun presentRewardedAd(ad: com.google.android.gms.ads.rewarded.RewardedAd, purpose: String) {
        var earnedReward = false
        ad.fullScreenContentCallback = object : com.google.android.gms.ads.FullScreenContentCallback() {
            override fun onAdShowedFullScreenContent() {
                rewardedAd = null
            }

            override fun onAdDismissedFullScreenContent() {
                rewardedAd = null
                preloadRewardedAd()
                if (!earnedReward) {
                    notifyAdMobRewardResult(purpose, false, "Ad closed before completing. Finish the ad to earn the reward.")
                }
            }

            override fun onAdFailedToShowFullScreenContent(adError: com.google.android.gms.ads.AdError) {
                rewardedAd = null
                preloadRewardedAd()
                val errDetail = "Could not display ad (code ${adError.code}): ${adError.message}"
                if (purpose == "generate") {
                    checkServerAdFallbackAndFinish(purpose, errDetail)
                } else {
                    notifyAdMobRewardResult(purpose, false, errDetail)
                }
            }
        }
        ad.show(this) { _ ->
            earnedReward = true
            Log.d(TAG, "User earned AdMob reward (purpose=$purpose)")
            notifyAdMobRewardResult(purpose, true, "")
        }
    }

    private fun showRewardedAdForPurpose(purpose: String) {
        val current = rewardedAd
        if (current != null) {
            presentRewardedAd(current, purpose)
            return
        }
        if (isLoadingRewardedAd) {
            // Queue the user's request so the ad opens immediately when the in-flight load finishes
            pendingAdShowPurpose = purpose
            Log.d(TAG, "Rewarded ad load already in progress; queued purpose=$purpose")
            return
        }
        adLoadRetryCount = 0
        pendingAdShowPurpose = purpose
        preloadRewardedAd()
    }

    private fun flushPendingOAuthCallback() {
        val code = pendingOAuthCode
        val err = pendingOAuthError
        if (code == null && err == null) return
        pendingOAuthCode = null
        pendingOAuthError = null
        val codeQ = JSONObject.quote(code ?: "")
        val errQ = JSONObject.quote(err ?: "")
        runOnUiThread {
            binding.webView.evaluateJavascript(
                "(function(){ if (window.ClipifyAuth && typeof window.ClipifyAuth.handleOAuthCallback === 'function') { window.ClipifyAuth.handleOAuthCallback($codeQ, $errQ); } else { setTimeout(function(){ if (window.ClipifyAuth) window.ClipifyAuth.handleOAuthCallback($codeQ, $errQ); }, 600); } })();",
                null
            )
        }
    }

    private fun handleCustomIntent(intent: Intent?) {
        if (intent == null) return
        // Forward sanitized OAuth callback values from AuthCallbackActivity (no raw URIs).
        val oauthCode = intent.getStringExtra(AuthCallbackActivity.EXTRA_OAUTH_CODE)
        val oauthErr = intent.getStringExtra(AuthCallbackActivity.EXTRA_OAUTH_ERROR)
        if (!oauthCode.isNullOrEmpty() || !oauthErr.isNullOrEmpty()) {
            intent.removeExtra(AuthCallbackActivity.EXTRA_OAUTH_CODE)
            intent.removeExtra(AuthCallbackActivity.EXTRA_OAUTH_ERROR)
            pendingOAuthCode = oauthCode?.takeIf { Regex("^[A-Za-z0-9._\\-]{12,2048}$").matches(it) }
            pendingOAuthError = oauthErr?.take(160)
            if (initialPageLoaded) {
                flushPendingOAuthCallback()
            }
        }
        // Never execute arbitrary JavaScript or load arbitrary URLs from Intent extras/data.
        val tab = intent.getStringExtra("tab")?.trim()?.lowercase(Locale.US)
        if (!tab.isNullOrEmpty() && tab in ALLOWED_TABS) {
            runOnUiThread {
                if (tab == "more") {
                    binding.webView.evaluateJavascript("if (typeof window.toggleMobileMoreDrawer === 'function') window.toggleMobileMoreDrawer();", null)
                } else {
                    binding.webView.evaluateJavascript("if (typeof navigateTo === 'function') navigateTo(${JSONObject.quote(tab)});", null)
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val isDebuggable = (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(isDebuggable)
        binding.webView.setBackgroundColor(android.graphics.Color.parseColor("#000000"))
        binding.webView.setLayerType(android.view.View.LAYER_TYPE_NONE, null)
        binding.webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            useWideViewPort = false
            loadWithOverviewMode = false
            setSupportZoom(false)
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            cacheMode = android.webkit.WebSettings.LOAD_DEFAULT
        }
        // Automatically purge stale WebView cache whenever the APK versionCode updates
        try {
            val lastCode = prefs.getInt("last_webview_asset_version_code", -1)
            val pkgInfo = packageManager.getPackageInfo(packageName, 0)
            val currCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pkgInfo.longVersionCode.toInt() else @Suppress("DEPRECATION") pkgInfo.versionCode
            if (lastCode != currCode) {
                binding.webView.clearCache(true)
                prefs.edit().putInt("last_webview_asset_version_code", currCode).apply()
            }
        } catch (_: Exception) {}

        binding.webView.webChromeClient = object : WebChromeClient() {
            override fun getDefaultVideoPoster(): android.graphics.Bitmap? {
                return android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888)
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (initialPageLoaded) {
                    binding.webProgress.visibility = android.view.View.GONE
                    return
                }
                if (newProgress < 100) {
                    binding.webProgress.visibility = android.view.View.VISIBLE
                    binding.webProgress.progress = newProgress
                } else {
                    initialPageLoaded = true
                    binding.webProgress.visibility = android.view.View.GONE
                }
            }

            override fun onConsoleMessage(consoleMessage: android.webkit.ConsoleMessage?): Boolean {
                if (consoleMessage != null) {
                    Log.d("ClipifyWebConsole", "[${consoleMessage.messageLevel()}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})")
                }
                return super.onConsoleMessage(consoleMessage)
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val accepts = fileChooserParams?.acceptTypes
                    ?.joinToString(",") { it.trim().lowercase() }
                    ?: ""
                val wantsImage = accepts.contains("image") || accepts.contains(".png") ||
                    accepts.contains(".jpg") || accepts.contains(".jpeg") || accepts.contains(".webp")
                val wantsVideo = accepts.contains("video")

                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = when {
                        wantsImage && !wantsVideo -> "image/*"
                        wantsVideo && !wantsImage -> "video/*"
                        else -> "*/*"
                    }
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, if (wantsImage) "Select Image / Logo" else "Select File"))
                    true
                } catch (e: Exception) {
                    this@MainActivity.filePathCallback = null
                    filePathCallback?.onReceiveValue(null)
                    false
                }
            }
        }

        binding.webView.webViewClient = object : WebViewClient() {
            override fun onRenderProcessGone(view: WebView?, detail: android.webkit.RenderProcessGoneDetail?): Boolean {
                Log.e(TAG, "WebView renderer gone (didCrash=${detail?.didCrash()}); recovering gracefully.")
                runOnUiThread {
                    try {
                        binding.webView.reload()
                    } catch (_: Exception) {}
                }
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                initialPageLoaded = true
                binding.webProgress.visibility = android.view.View.GONE
                flushPendingOAuthCallback()
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return true
                if (isTrustedAssetUri(uri)) {
                    return false
                }
                val scheme = uri.scheme?.lowercase(Locale.US)
                if ((scheme == "http" || scheme == "https") && !uri.host.isNullOrBlank()) {
                    openExternalUrl(uri.toString())
                    return true
                }
                Log.w(TAG, "Blocked untrusted WebView navigation scheme: $scheme")
                return true
            }
        }

        binding.webView.addJavascriptInterface(ClipifyAndroidBridge(), "AndroidBridge")
        refreshOllamaCacheAsync(false)
    }

    private fun refreshOllamaCacheAsync(force: Boolean) {
        val now = System.currentTimeMillis()
        if (!force && (now - lastOllamaProbeMs) < 10_000L) return
        if (!ollamaProbeInFlight.compareAndSet(false, true)) return
        apiExecutor.execute {
            try {
                var up = false
                val names = JSONArray()
                try {
                    val client = okhttp3.OkHttpClient.Builder()
                        .connectTimeout(350, java.util.concurrent.TimeUnit.MILLISECONDS)
                        .readTimeout(600, java.util.concurrent.TimeUnit.MILLISECONDS)
                        .build()
                    val req = okhttp3.Request.Builder().url("http://127.0.0.1:11434/api/tags").get().build()
                    client.newCall(req).execute().use { resp ->
                        if (resp.isSuccessful) {
                            up = true
                            val arr = JSONObject(resp.body?.string().orEmpty()).optJSONArray("models") ?: JSONArray()
                            for (i in 0 until arr.length()) {
                                val name = arr.optJSONObject(i)?.optString("name", "").orEmpty()
                                if (name.isNotBlank()) names.put(name)
                            }
                        }
                    }
                } catch (_: Exception) {
                    up = false
                }
                val newJson = names.toString()
                val changed = (up != cachedOllamaUp) || (newJson != cachedOllamaModelsJson)
                cachedOllamaUp = up
                cachedOllamaModelsJson = newJson
                lastOllamaProbeMs = System.currentTimeMillis()
                if (changed && !isDestroyed) {
                    runOnUiThread {
                        if (!isDestroyed) {
                            binding.webView.evaluateJavascript(
                                "if(typeof window.onMobileModelsRefreshed==='function')window.onMobileModelsRefreshed();",
                                null
                            )
                        }
                    }
                }
            } finally {
                ollamaProbeInFlight.set(false)
            }
        }
    }

    private fun setupRenderListener() {
        RenderState.listener = { progress, stage, outputPath ->
            if (!outputPath.isNullOrBlank()) {
                cachedProjectsJson = null
                cachedProjectsMs = 0L
            }
            runOnUiThread {
                val outJson = JSONObject.quote(outputPath?.replace("\\", "/") ?: "")
                val stageQ = JSONObject.quote(stage)
                val metaQ = JSONObject.quote(RenderState.lastMetadataJson)
                val outsQ = JSONObject.quote(RenderState.lastOutputsJson)
                val js = "if (window.onMobileRenderProgress) window.onMobileRenderProgress($progress, $stageQ, $outJson, $metaQ, $outsQ);"
                binding.webView.evaluateJavascript(js, null)
            }
        }
        dev.sherlock.clipifyai.service.ModelDownloadState.listener = { model, state, pct, msg ->
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                val mQ = JSONObject.quote(model)
                val sQ = JSONObject.quote(state)
                val msgQ = JSONObject.quote(msg)
                binding.webView.evaluateJavascript(
                    "if(typeof window.onMobileModelPullProgress==='function')window.onMobileModelPullProgress($mQ,$sQ,$pct,$msgQ);",
                    null
                )
            }
        }
        dev.sherlock.clipifyai.service.VideoImportState.listener = { pct, msg, filePath, title, err, durSec, sizeMb ->
            if (pct >= 100 && err.isEmpty() && filePath.isNotEmpty()) {
                mCurrentVideoUri = Uri.fromFile(File(filePath))
            }
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                val msgQ = JSONObject.quote(msg)
                val pathQ = JSONObject.quote(filePath)
                val titleQ = JSONObject.quote(title)
                val errQ = JSONObject.quote(err)
                binding.webView.evaluateJavascript(
                    "if (window.onMobileImportProgress) window.onMobileImportProgress($pct, $msgQ, $pathQ, $titleQ, $errQ, $durSec, $sizeMb);",
                    null
                )
            }
        }
    }

    private fun loadInitialPage() {
        // Hardcoded trusted local asset URL; completely ignores incoming Intent data/extras.
        binding.webView.loadUrl(TRUSTED_INDEX_URL)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleCustomIntent(intent)
    }

    private fun setupHeaderListeners() {
        binding.btnHeaderTokens.setOnClickListener {
            binding.webView.evaluateJavascript(
                "(function(){ if (typeof window.openClipifyTokensModal === 'function') { window.openClipifyTokensModal(); } else { var b = document.getElementById('navTokensBtn'); if (b) b.click(); } })();",
                null
            )
        }
        val dismissUpdateCallout = {
            binding.layoutUpdateCallout.animate().cancel()
            binding.tvUpdateArrow.clearAnimation()
            binding.layoutUpdateCallout.visibility = View.GONE
        }
        val triggerUpdateAction = {
            dismissUpdateCallout()
            if (isPlayStoreBuild()) {
                openPlayStoreListing()
            } else {
                binding.webView.evaluateJavascript(
                    "(function(){ if (typeof window.openClipifyUpdate === 'function') { window.openClipifyUpdate(); } else { window.location.href = 'index.html#update'; } })();",
                    null
                )
            }
        }
        binding.btnHeaderUpdate.setOnClickListener { triggerUpdateAction() }
        binding.layoutUpdateCallout.setOnClickListener { triggerUpdateAction() }
        binding.btnHeaderDiscord.setOnClickListener {
            openExternalUrl("https://discord.gg/rtzXTuC42R")
        }
        binding.btnHeaderGithub.setOnClickListener {
            openExternalUrl("https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE")
        }
    }

    private fun isPlayStoreBuild(): Boolean {
        if (BuildConfig.PLAY_STORE_BUILD) return true
        return try {
            val installer = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                packageManager.getInstallSourceInfo(packageName).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                packageManager.getInstallerPackageName(packageName)
            }
            installer == "com.android.vending"
        } catch (_: Exception) {
            false
        }
    }

    private fun openPlayStoreListing() {
        val marketUri = Uri.parse("market://details?id=$packageName")
        val httpsUri = Uri.parse("https://play.google.com/store/apps/details?id=$packageName")
        // Pin directly to Google Play (com.android.vending) so HyperOS/MIUI never shows a "Google Play vs GetApps" chooser
        val playMarketIntent = Intent(Intent.ACTION_VIEW, marketUri).apply {
            setPackage("com.android.vending")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            startActivity(playMarketIntent)
            return
        } catch (_: Exception) {}

        val playHttpsIntent = Intent(Intent.ACTION_VIEW, httpsUri).apply {
            setPackage("com.android.vending")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            startActivity(playHttpsIntent)
            return
        } catch (_: Exception) {}

        try {
            startActivity(Intent(Intent.ACTION_VIEW, httpsUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            Toast.makeText(this@MainActivity, "Could not open Google Play Store", Toast.LENGTH_SHORT).show()
        }
    }

    private fun showUpdateAvailableArrow(latestLabel: String) {
        runOnUiThread {
            val clean = latestLabel.trim().ifBlank { "Update" }
            binding.btnHeaderUpdate.text = "↑ $clean"
            binding.btnHeaderUpdate.setTextColor(android.graphics.Color.parseColor("#4ADE80"))
            binding.tvUpdateCalloutText.text = "Update available · $clean"
            binding.layoutUpdateCallout.elevation = 24f * resources.displayMetrics.density
            binding.layoutUpdateCallout.visibility = View.VISIBLE
            binding.layoutUpdateCallout.bringToFront()
            binding.layoutUpdateCallout.alpha = 0f
            binding.layoutUpdateCallout.translationY = -8f
            val alignToButton = {
                val btnW = binding.btnHeaderUpdate.width
                val btnCenter = binding.btnHeaderUpdate.left + (btnW / 2f)
                val calloutW = if (binding.layoutUpdateCallout.width > 0) {
                    binding.layoutUpdateCallout.width.toFloat()
                } else {
                    binding.layoutUpdateCallout.measure(
                        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED),
                        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
                    )
                    binding.layoutUpdateCallout.measuredWidth.toFloat()
                }
                val parentW = binding.headerLayout.width.toFloat()
                if (btnW > 0 && calloutW > 0f && parentW > 0f) {
                    val targetX = (btnCenter - calloutW / 2f).coerceIn(8f, (parentW - calloutW - 8f).coerceAtLeast(8f))
                    binding.layoutUpdateCallout.x = targetX
                }
            }
            binding.layoutUpdateCallout.post(alignToButton)
            binding.headerLayout.postDelayed(alignToButton, 120L)
            binding.layoutUpdateCallout.animate()
                .alpha(1f)
                .translationY(0f)
                .setDuration(320L)
                .start()
            val bounce = android.view.animation.TranslateAnimation(0f, 0f, 0f, -8f).apply {
                duration = 520L
                repeatMode = android.view.animation.Animation.REVERSE
                repeatCount = android.view.animation.Animation.INFINITE
            }
            binding.tvUpdateArrow.clearAnimation()
            binding.tvUpdateArrow.startAnimation(bounce)
        }
    }

    private fun setupNavigation() {
        val tabs = listOf(
            binding.navTabTrending to "trending",
            binding.navTabCreate to "create",
            binding.navTabNarrate to "narrate",
            binding.navTabSludge to "sludge",
            binding.navTabLive to "live",
            binding.navTabStories to "stories",
            binding.navTabAiVideo to "ai-video",
            binding.navTabAutoclip to "autoclip",
            binding.navTabProjects to "projects",
            binding.navTabEditor to "editor",
            binding.navTabInstant to "instant",
            binding.navTabPromote to "promote",
            binding.navTabMore to "more"
        )

        fun selectTabUi(activeView: android.view.View) {
            val activeColor = android.graphics.Color.parseColor("#FFFFFF")
            val mutedColor = android.graphics.Color.parseColor("#71717A")
            val activeBg = android.graphics.Color.parseColor("#18181B")
            for ((v, _) in tabs) {
                val isSelected = v == activeView
                v.setBackgroundColor(if (isSelected) activeBg else android.graphics.Color.TRANSPARENT)
                if (v is android.view.ViewGroup && v.childCount >= 2) {
                    val icon = v.getChildAt(0) as? android.widget.ImageView
                    val label = v.getChildAt(1) as? android.widget.TextView
                    icon?.setColorFilter(if (isSelected) activeColor else mutedColor)
                    label?.setTextColor(if (isSelected) activeColor else mutedColor)
                    label?.setTypeface(null, if (isSelected) android.graphics.Typeface.BOLD else android.graphics.Typeface.NORMAL)
                }
            }
            binding.bottomNavScroll.post {
                val scrollX = (activeView.left - (binding.bottomNavScroll.width - activeView.width) / 2).coerceAtLeast(0)
                binding.bottomNavScroll.smoothScrollTo(scrollX, 0)
            }
        }

        selectNavTabByTarget = { target ->
            val match = tabs.firstOrNull { it.second == target }?.first
            if (match != null) selectTabUi(match)
        }

        for ((tabView, target) in tabs) {
            tabView.setOnClickListener {
                selectTabUi(tabView)
                val currentUrl = binding.webView.url ?: ""
                val isLocalAsset = currentUrl.startsWith("file:///android_asset/www/")
                val pathLow = currentUrl.lowercase(Locale.US)
                if (!isLocalAsset) {
                    when (target) {
                        "live" -> binding.webView.loadUrl("file:///android_asset/www/live.html")
                        "narrate" -> binding.webView.loadUrl("file:///android_asset/www/narrate.html")
                        "more" -> binding.webView.loadUrl("file:///android_asset/www/index.html")
                        else -> binding.webView.loadUrl("file:///android_asset/www/index.html#$target")
                    }
                } else {
                    when (target) {
                        "live" -> if (!pathLow.contains("/live.html")) binding.webView.evaluateJavascript("if (typeof window.closeMobileMoreDrawer === 'function') window.closeMobileMoreDrawer(); window.location.href = 'live.html';", null)
                        "narrate" -> if (!pathLow.contains("/narrate.html")) binding.webView.evaluateJavascript("if (typeof window.closeMobileMoreDrawer === 'function') window.closeMobileMoreDrawer(); window.location.href = 'narrate.html';", null)
                        "more" -> binding.webView.evaluateJavascript("if (typeof window.toggleMobileMoreDrawer === 'function') window.toggleMobileMoreDrawer();", null)
                        else -> binding.webView.evaluateJavascript("if (typeof window.closeMobileMoreDrawer === 'function') window.closeMobileMoreDrawer(); if (typeof navigateTo === 'function') navigateTo('$target'); else window.location.href = 'index.html#$target';", null)
                    }
                }
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (isFinishing || isDestroyed) return
        try {
            binding.webView.evaluateJavascript(
                "(function(){try{return typeof window.handleClipifyBackPress==='function'?!!window.handleClipifyBackPress():false;}catch(e){return false;}})();"
            ) { result ->
                if (result == "true") return@evaluateJavascript
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    val currentUrl = binding.webView.url ?: ""
                    if (binding.webView.canGoBack()) {
                        binding.webView.goBack()
                        return@runOnUiThread
                    }
                    if (!currentUrl.startsWith("file:///android_asset/www/")) {
                        binding.webView.loadUrl("file:///android_asset/www/index.html")
                        return@runOnUiThread
                    }
                    @Suppress("DEPRECATION")
                    super.onBackPressed()
                }
            }
        } catch (_: Throwable) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    private fun handleSelectedVideo(videoUri: Uri) {
        val fileName = getFileNameFromUri(videoUri)
        Toast.makeText(this, "Importing: $fileName...", Toast.LENGTH_SHORT).show()

        Thread {
            try {
                val destFile = File(filesDir, "user_selected_video.mp4")
                contentResolver.openInputStream(videoUri)?.use { input ->
                    destFile.outputStream().use { output ->
                        input.copyTo(output)
                    }
                }
                mCurrentVideoUri = Uri.fromFile(destFile)

                runOnUiThread {
                    Toast.makeText(this, "✓ Ready: $fileName", Toast.LENGTH_SHORT).show()
                    val pathClean = destFile.absolutePath.replace("\\", "/")
                    val jsCall = "if (window.onAndroidVideoSelected) window.onAndroidVideoSelected('$pathClean', '${fileName.replace("'", "\\'")}', 0);"
                    binding.webView.evaluateJavascript(jsCall, null)
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this, "Could not import video: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun getFileNameFromUri(uri: Uri): String {
        var name = "imported_video.mp4"
        try {
            contentResolver.query(uri, arrayOf(android.provider.MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(android.provider.MediaStore.MediaColumns.DISPLAY_NAME)
                    if (idx >= 0) {
                        name = cursor.getString(idx) ?: name
                    }
                }
            }
        } catch (_: Exception) {
            name = uri.lastPathSegment?.substringAfterLast('/') ?: name
        }
        return name
    }

    private fun openExternalUrl(url: String) {
        if (!isSafeExternalUrl(url)) {
            Log.w(TAG, "Blocked unsafe external URL scheme")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()))
            startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(this, "Could not open browser", Toast.LENGTH_SHORT).show()
        }
    }

    private fun startLocalMediaServer() {
        if (localMediaServer != null) return
        try {
            val srv = java.net.ServerSocket(0, 16, java.net.InetAddress.getByName("127.0.0.1"))
            localMediaServer = srv
            localMediaPort = srv.localPort
            localMediaThread = Thread {
                while (!srv.isClosed && !Thread.currentThread().isInterrupted) {
                    try {
                        val client = srv.accept()
                        if (client != null) {
                            apiExecutor.execute { handleMediaClient(client) }
                        }
                    } catch (_: Exception) {
                        if (srv.isClosed) break
                    }
                }
            }.apply {
                isDaemon = true
                name = "ClipifyLocalMedia"
                start()
            }
        } catch (e: Exception) {
            android.util.Log.e("ClipifyMain", "Local media server failed", e)
        }
    }

    private fun handleMediaClient(socket: java.net.Socket) {
        socket.use { s ->
            try {
                s.soTimeout = 15000
                val reader = java.io.BufferedReader(java.io.InputStreamReader(s.getInputStream()))
                val reqLine = reader.readLine() ?: return
                val parts = reqLine.split(" ")
                if (parts.size < 2) return
                val method = parts[0].uppercase(Locale.US)
                val rawTarget = parts[1]
                var rangeHeader: String? = null
                while (true) {
                    val h = reader.readLine() ?: break
                    if (h.isEmpty()) break
                    if (h.startsWith("Range:", ignoreCase = true)) {
                        rangeHeader = h.substringAfter(":").trim()
                    }
                }
                val out = s.getOutputStream()
                if (rawTarget.startsWith("/live_frame")) {
                    val liveFile = liveManager.getLatestPreviewFrameFile()
                    if (liveFile == null || !liveFile.exists() || liveFile.length() < 1024) {
                        out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                        out.flush()
                        return
                    }
                    val cacheKey = liveFile.length() / 32768L
                    val frameOut = java.io.File(cacheDir, "live_frame_${liveFile.name.hashCode()}_$cacheKey.jpg")
                    if (!frameOut.exists() || frameOut.length() < 200) {
                        val ret = MediaMetadataRetriever()
                        var fis: java.io.FileInputStream? = null
                        try {
                            try {
                                ret.setDataSource(liveFile.absolutePath)
                            } catch (_: Exception) {
                                fis = java.io.FileInputStream(liveFile)
                                ret.setDataSource(fis.fd)
                            }
                            val durMs = ret.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 2000L
                            val seekUs = (durMs - 500L).coerceAtLeast(500L) * 1000L
                            val bmp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                                ret.getScaledFrameAtTime(seekUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 640, 360)
                                    ?: ret.getScaledFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 640, 360)
                                    ?: ret.getScaledFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 640, 360)
                            } else {
                                ret.getFrameAtTime(seekUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                                    ?: ret.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                            }
                            if (bmp != null) {
                                java.io.FileOutputStream(frameOut).use { fos ->
                                    bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 84, fos)
                                }
                                bmp.recycle()
                            }
                        } catch (_: Exception) {
                        } finally {
                            try { fis?.close() } catch (_: Exception) {}
                            try { ret.release() } catch (_: Exception) {}
                        }
                    }
                    if (frameOut.exists() && frameOut.length() > 200) {
                        val bytes = frameOut.readBytes()
                        val hdr = "HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nContent-Length: ${bytes.size}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
                        out.write(hdr.toByteArray())
                        out.write(bytes)
                        out.flush()
                        return
                    }
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    out.flush()
                    return
                }
                val pathParam = rawTarget.substringAfter("path=", "")
                    .substringBefore("&")
                val decodedPath = java.net.URLDecoder.decode(pathParam, "UTF-8")
                val file = java.io.File(decodedPath)
                if (!file.exists() || !file.isFile || decodedPath.contains("..")) {
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    out.flush()
                    return
                }
                if (rawTarget.startsWith("/thumb")) {
                    val thumbKey = "${file.absolutePath.hashCode()}_${file.length()}"
                    val thumbFile = java.io.File(cacheDir, "thumb_sm_$thumbKey.jpg")
                    if (!thumbFile.exists() || thumbFile.length() < 100) {
                        // Serialize & bound thumbnail decoding to 2 threads so MediaCodec never explodes!
                        val fut = thumbExecutor.submit {
                            val lock = thumbLocks.computeIfAbsent(thumbKey) { Any() }
                            synchronized(lock) {
                                if (thumbFile.exists() && thumbFile.length() >= 100) return@synchronized
                                val ret = MediaMetadataRetriever()
                                var fis: java.io.FileInputStream? = null
                                try {
                                    try {
                                        ret.setDataSource(file.absolutePath)
                                    } catch (_: Exception) {
                                        val localFis = java.io.FileInputStream(file)
                                        fis = localFis
                                        ret.setDataSource(localFis.fd)
                                    }
                                    val bmp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                                        ret.getScaledFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 288, 512)
                                            ?: ret.getScaledFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 288, 512)
                                    } else {
                                        ret.getFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                                            ?: ret.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                                    }
                                    if (bmp != null) {
                                        java.io.FileOutputStream(thumbFile).use { fos ->
                                            bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 78, fos)
                                        }
                                        bmp.recycle()
                                    }
                                } catch (_: Exception) {
                                } finally {
                                    try { fis?.close() } catch (_: Exception) {}
                                    try { ret.release() } catch (_: Exception) {}
                                    thumbLocks.remove(thumbKey)
                                }
                            }
                        }
                        try { fut.get(10, java.util.concurrent.TimeUnit.SECONDS) } catch (_: Exception) {}
                    }
                    if (thumbFile.exists() && thumbFile.length() > 100) {
                        val bytes = thumbFile.readBytes()
                        val hdr = "HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nContent-Length: ${bytes.size}\r\nCache-Control: public, max-age=86400\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
                        out.write(hdr.toByteArray())
                        out.write(bytes)
                        out.flush()
                        return
                    }
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    out.flush()
                    return
                }
                val totalLen = file.length()
                val lower = file.name.lowercase(Locale.US)
                val mime = when {
                    lower.endsWith(".mp4") || lower.endsWith(".m4v") -> "video/mp4"
                    lower.endsWith(".webm") -> "video/webm"
                    lower.endsWith(".mov") -> "video/quicktime"
                    lower.endsWith(".mp3") -> "audio/mpeg"
                    lower.endsWith(".wav") -> "audio/wav"
                    lower.endsWith(".png") -> "image/png"
                    lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                    else -> "application/octet-stream"
                }
                var start = 0L
                var end = totalLen - 1L
                var isPartial = false
                if (!rangeHeader.isNullOrEmpty() && rangeHeader.startsWith("bytes=")) {
                    val spec = rangeHeader.removePrefix("bytes=").substringBefore(",").trim()
                    val rStart = spec.substringBefore("-").trim()
                    val rEnd = spec.substringAfter("-", "").trim()
                    if (rStart.isNotEmpty()) {
                        start = rStart.toLongOrNull()?.coerceIn(0L, maxOf(0L, totalLen - 1L)) ?: 0L
                        end = if (rEnd.isNotEmpty()) (rEnd.toLongOrNull() ?: (totalLen - 1L)).coerceAtMost(totalLen - 1L) else (totalLen - 1L)
                        isPartial = true
                    } else if (rEnd.isNotEmpty()) {
                        val suffix = rEnd.toLongOrNull() ?: 0L
                        start = maxOf(0L, totalLen - suffix)
                        end = totalLen - 1L
                        isPartial = true
                    }
                }
                val contentLen = maxOf(0L, end - start + 1L)
                val headers = StringBuilder()
                if (isPartial) {
                    headers.append("HTTP/1.1 206 Partial Content\r\n")
                    headers.append("Content-Range: bytes $start-$end/$totalLen\r\n")
                } else {
                    headers.append("HTTP/1.1 200 OK\r\n")
                }
                headers.append("Content-Type: $mime\r\n")
                headers.append("Accept-Ranges: bytes\r\n")
                headers.append("Content-Length: $contentLen\r\n")
                headers.append("Access-Control-Allow-Origin: *\r\n")
                headers.append("Connection: close\r\n\r\n")
                out.write(headers.toString().toByteArray())
                if (method != "HEAD" && contentLen > 0L) {
                    java.io.RandomAccessFile(file, "r").use { raf ->
                        raf.seek(start)
                        val buf = ByteArray(65536)
                        var remaining = contentLen
                        while (remaining > 0L) {
                            val toRead = minOf(buf.size.toLong(), remaining).toInt()
                            val n = raf.read(buf, 0, toRead)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            remaining -= n
                        }
                    }
                }
                out.flush()
            } catch (_: Exception) {
            }
        }
    }

    private fun applyTtsVoiceProfile(engine: TextToSpeech, voiceIdRaw: String): Pair<Float, Float> {
        val v = voiceIdRaw.trim().lowercase(Locale.US)
        val isUk = v.startsWith("bf_") || v.startsWith("bm_") || v.contains("hazel") || v.contains("george") || v.contains("ryan")
        val targetLocale = if (isUk) Locale.UK else Locale.US
        try { engine.language = targetLocale } catch (_: Exception) {}

        val isMale = v.startsWith("am_") || v.startsWith("bm_") || v.contains("david") || v.contains("mark") || v.contains("ryan")
        // Distinct prosody profile (pitch, rate) across all 34 Kokoro + SAPI voices
        val (pitch, rate) = when (v) {
            "af_heart" -> 1.04f to 1.00f
            "af_bella" -> 1.12f to 1.02f
            "af_nicole" -> 0.96f to 0.94f
            "af_aoede" -> 1.08f to 0.98f
            "af_kore" -> 1.02f to 1.05f
            "af_sarah" -> 1.06f to 0.99f
            "af_nova" -> 1.15f to 1.06f
            "af_sky" -> 1.18f to 1.04f
            "af_alloy" -> 0.99f to 1.03f
            "af_jessica" -> 1.10f to 1.01f
            "af_river" -> 0.94f to 0.96f
            "am_fenrir" -> 0.80f to 0.96f
            "am_michael" -> 0.88f to 1.00f
            "am_puck" -> 0.96f to 1.06f
            "am_echo" -> 0.84f to 0.95f
            "am_eric" -> 0.90f to 1.01f
            "am_liam" -> 0.93f to 1.03f
            "am_onyx" -> 0.74f to 0.92f
            "am_adam" -> 0.86f to 0.98f
            "am_santa" -> 0.76f to 0.90f
            "bf_emma" -> 1.08f to 0.98f
            "bf_isabella" -> 1.14f to 1.01f
            "bf_alice" -> 1.03f to 1.02f
            "bf_lily" -> 1.16f to 0.97f
            "bm_george" -> 0.82f to 0.95f
            "bm_fable" -> 0.90f to 1.00f
            "bm_lewis" -> 0.85f to 0.98f
            "bm_daniel" -> 0.88f to 1.02f
            "sapi_david" -> 0.85f to 1.00f
            "sapi_zira" -> 1.09f to 1.01f
            "sapi_mark" -> 0.91f to 1.03f
            "sapi_hazel" -> 1.05f to 0.98f
            "sapi_aria" -> 1.13f to 1.04f
            "sapi_ryan" -> 0.83f to 0.99f
            else -> if (isMale) (0.86f to 1.00f) else (1.06f to 1.00f)
        }
        try {
            val voices = engine.voices
            if (!voices.isNullOrEmpty()) {
                val locMatches = voices.filter {
                    it.locale.language == targetLocale.language &&
                        (!isUk || it.locale.country.equals("GB", ignoreCase = true)) &&
                        !it.isNetworkConnectionRequired
                }.ifEmpty { voices.filter { it.locale.language == "en" } }
                if (locMatches.isNotEmpty()) {
                    val genderPick = locMatches.filter { vo ->
                        val n = vo.name.lowercase(Locale.US)
                        if (isMale) (n.contains("male") && !n.contains("female")) || n.endsWith("#male") || n.contains("-m-") || n.contains("iom") || n.contains("gbd")
                        else n.contains("female") || n.endsWith("#female") || n.contains("-f-") || n.contains("sfg") || n.contains("tpf")
                    }.ifEmpty { locMatches }
                    val picked = genderPick[kotlin.math.abs(v.hashCode()) % genderPick.size]
                    engine.voice = picked
                }
            }
        } catch (_: Exception) {}
        return pitch to rate
    }

    private fun writeAmbientFallbackWav(script: String, speedMult: Float, outWav: File): Boolean {
        return try {
            val words = script.trim().split(Regex("\\s+")).filter { it.isNotBlank() }.size.coerceAtLeast(8)
            val durSec = ((words / 2.5f) / speedMult.coerceIn(0.7f, 1.4f)).coerceIn(6.0f, 35.0f)
            val sampleRate = 16000
            val numSamples = (durSec * sampleRate).toInt()
            val dataBytes = numSamples * 2
            java.io.FileOutputStream(outWav).use { fos ->
                fun putLe32(v: Int) {
                    fos.write(v and 0xff); fos.write((v shr 8) and 0xff)
                    fos.write((v shr 16) and 0xff); fos.write((v shr 24) and 0xff)
                }
                fun putLe16(v: Int) {
                    fos.write(v and 0xff); fos.write((v shr 8) and 0xff)
                }
                fos.write("RIFF".toByteArray(Charsets.US_ASCII))
                putLe32(36 + dataBytes)
                fos.write("WAVEfmt ".toByteArray(Charsets.US_ASCII))
                putLe32(16); putLe16(1); putLe16(1)
                putLe32(sampleRate); putLe32(sampleRate * 2)
                putLe16(2); putLe16(16)
                fos.write("data".toByteArray(Charsets.US_ASCII))
                putLe32(dataBytes)
                val buf = ByteArray(4096)
                var pos = 0
                for (i in 0 until numSamples) {
                    val t = i.toDouble() / sampleRate
                    val env = kotlin.math.min(1.0, t * 2.0) * kotlin.math.min(1.0, (durSec - t) * 2.0)
                    val s = (kotlin.math.sin(2.0 * Math.PI * 174.6 * t) * 0.06 + kotlin.math.sin(2.0 * Math.PI * 220.0 * t) * 0.04) * env
                    val v = (s * 32767.0).toInt().coerceIn(-32767, 32767)
                    buf[pos++] = (v and 0xff).toByte()
                    buf[pos++] = ((v shr 8) and 0xff).toByte()
                    if (pos >= buf.size) {
                        fos.write(buf, 0, pos)
                        pos = 0
                    }
                }
                if (pos > 0) fos.write(buf, 0, pos)
            }
            outWav.exists() && outWav.length() > 1000L
        } catch (_: Exception) {
            false
        }
    }

    private fun synthesizeNarrateWav(voiceId: String, script: String, speedMult: Float, outWav: File): Boolean {
        val engine = tts
        if (engine == null) {
            return writeAmbientFallbackWav(script, speedMult, outWav)
        }
        val ttsOk = try {
            val (pitch, voiceRate) = applyTtsVoiceProfile(engine, voiceId)
            val effectiveRate = (voiceRate * speedMult).coerceIn(0.65f, 1.55f)
            engine.setPitch(pitch)
            engine.setSpeechRate(effectiveRate)
            val maxLen = TextToSpeech.getMaxSpeechInputLength().coerceAtLeast(3500)
            val text = script.trim().take(maxLen - 32)
            if (text.isEmpty()) return false
            val uttId = "narrate_${System.currentTimeMillis()}"
            val latch = java.util.concurrent.CountDownLatch(1)
            var synthOk = false
            engine.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {}
                override fun onDone(utteranceId: String?) {
                    if (utteranceId == uttId) {
                        synthOk = true
                        latch.countDown()
                    }
                }
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    if (utteranceId == uttId) latch.countDown()
                }
                override fun onError(utteranceId: String?, errorCode: Int) {
                    if (utteranceId == uttId) latch.countDown()
                }
            })
            val params = Bundle()
            val status = engine.synthesizeToFile(text, params, outWav, uttId)
            if (status != TextToSpeech.SUCCESS) {
                false
            } else {
                latch.await(28, java.util.concurrent.TimeUnit.SECONDS)
                synthOk && outWav.exists() && outWav.length() > 1000L
            }
        } catch (e: Exception) {
            Log.e(TAG, "synthesizeNarrateWav failed", e)
            false
        }
        return if (ttsOk) true else writeAmbientFallbackWav(script, speedMult, outWav)
    }

    private fun sanitizeNarrateOutput(rawText: String): String {
        var text = rawText.replace(Regex("<think>[\\s\\S]*?</think>", RegexOption.IGNORE_CASE), "").trim()
        text = text.replace(Regex("^```[a-zA-Z]*\\s*"), "").replace(Regex("\\s*```$"), "").trim()
        text = text.replace(Regex("^(Here(?:'s| is).*?:\\s*|Sure!\\s*|Title:.*?\\n)", RegexOption.IGNORE_CASE), "").trim()
        text = text.replace(Regex("\\[.*?\\]"), "").replace("**", "").replace("*", "")
        return text.replace(Regex("\\s+"), " ").trim()
    }

    private fun callNarrateAiCascade(mode: String, topicOrDraft: String, durationSec: Int, vibe: String): JSONObject {
        val targetWords = ((durationSec.coerceIn(15, 180) * 2.35).toInt()).coerceIn(35, 360)
        val cleanVibe = vibe.ifBlank { "Dramatic" }
        val cleanInput = topicOrDraft.trim()
        val randomTopics = listOf(
            "the deepest hole ever drilled by humans and what microphones picked up at 12 kilometers underground",
            "why planes almost never fly in a straight line across the ocean and the invisible rule behind it",
            "the one Roman concrete secret modern engineers just rediscovered inside ancient harbors",
            "how a single line of radar code saved a Cold War submarine from starting World War III",
            "why time literally runs faster on top of Mount Everest than in your bedroom",
            "the abandoned ghost ship found drifting intact with warm coffee still in the kitchen"
        )
        val resolvedTopic = if (mode == "random" && cleanInput.isBlank()) randomTopics.random() else cleanInput.ifBlank { randomTopics.random() }

        val sysPrompt = "You are an elite viral YouTube Shorts & TikTok scriptwriter. Return ONLY pure spoken narration text ready for text-to-speech. No markdown, no hashtags, no scene directions, no brackets, no bullet points, no intro chatter."
        val userPrompt = when (mode) {
            "improve" -> "Rewrite and dramatically improve this short-form narration script in a $cleanVibe tone. Keep the core idea, start with an explosive 1-sentence hook in the first 3 seconds, tighten the pacing to around $targetWords words ($durationSec seconds spoken), and end on an unforgettable punchline:\n\n\"$cleanInput\""
            "random" -> "Write an ultra-engaging $cleanVibe viral YouTube Shorts voiceover about $resolvedTopic. Start immediately with a mind-blowing hook, deliver crisp escalating reveals, aim for $targetWords words ($durationSec seconds spoken), and end on a punchy twist."
            else -> "Write a gripping $cleanVibe YouTube Shorts narration script about: \"$resolvedTopic\". Start with an immediate pattern-interrupt hook, build vivid tension with concrete facts, aim for $targetWords words (~$durationSec seconds spoken), and close with a sharp final line."
        }

        val http = okhttp3.OkHttpClient.Builder()
            .connectTimeout(8, java.util.concurrent.TimeUnit.SECONDS)
            .readTimeout(16, java.util.concurrent.TimeUnit.SECONDS)
            .build()

        // 1) Try Hugging Face router if user configured hf_token
        val hfToken = (prefs.getString("hf_token", "") ?: "").trim()
        val hfModel = (prefs.getString("hf_model", "Qwen/Qwen2.5-7B-Instruct") ?: "Qwen/Qwen2.5-7B-Instruct").ifBlank { "Qwen/Qwen2.5-7B-Instruct" }
        if (hfToken.isNotEmpty() && !hfToken.startsWith("hf_...")) {
            try {
                val payload = JSONObject().apply {
                    put("model", hfModel)
                    put("max_tokens", 520)
                    put("temperature", 0.8)
                    put("messages", JSONArray().apply {
                        put(JSONObject().apply { put("role", "system"); put("content", sysPrompt) })
                        put(JSONObject().apply { put("role", "user"); put("content", userPrompt) })
                    })
                }
                val req = okhttp3.Request.Builder()
                    .url("https://router.huggingface.co/v1/chat/completions")
                    .addHeader("Authorization", "Bearer $hfToken")
                    .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                    .build()
                http.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val txt = resp.body?.string().orEmpty()
                        val msg = JSONObject(txt).optJSONArray("choices")?.optJSONObject(0)
                            ?.optJSONObject("message")?.optString("content", "").orEmpty()
                        val cleaned = sanitizeNarrateOutput(msg)
                        if (cleaned.length >= 45 && (!mode.equals("improve", true) || cleaned != cleanInput)) {
                            return JSONObject().apply {
                                put("ok", true)
                                put("script", cleaned)
                                put("improved", cleaned)
                                put("used_ai", true)
                                put("provider", "huggingface")
                            }
                        }
                    }
                }
            } catch (_: Exception) {}
        }

        // 2) Try free zero-key Pollinations OpenAI-compatible AI endpoint
        try {
            val payload = JSONObject().apply {
                put("model", "openai")
                put("seed", (System.currentTimeMillis() % 99999L).toInt())
                put("messages", JSONArray().apply {
                    put(JSONObject().apply { put("role", "system"); put("content", sysPrompt) })
                    put(JSONObject().apply { put("role", "user"); put("content", userPrompt) })
                })
            }
            val req = okhttp3.Request.Builder()
                .url("https://text.pollinations.ai/openai")
                .addHeader("Content-Type", "application/json")
                .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            http.newCall(req).execute().use { resp ->
                if (resp.isSuccessful) {
                    val txt = resp.body?.string().orEmpty()
                    val msg = try {
                        JSONObject(txt).optJSONArray("choices")?.optJSONObject(0)
                            ?.optJSONObject("message")?.optString("content", "")
                    } catch (_: Exception) { txt }.orEmpty()
                    val cleaned = sanitizeNarrateOutput(msg)
                    if (cleaned.length >= 45 && !cleaned.contains("<!DOCTYPE", true) && (!mode.equals("improve", true) || cleaned != cleanInput)) {
                        return JSONObject().apply {
                            put("ok", true)
                            put("script", cleaned)
                            put("improved", cleaned)
                            put("used_ai", true)
                            put("provider", "clipify-cloud")
                        }
                    }
                }
            }
        } catch (_: Exception) {}

        // 3) Guaranteed local intelligent topic-grounded synthesizer (zero 503 failure, duration calibrated)
        val built = buildRichLocalScript(mode, resolvedTopic, cleanInput, targetWords, cleanVibe)
        return JSONObject().apply {
            put("ok", true)
            put("script", built)
            put("improved", built)
            put("used_ai", false)
            put("provider", "clipify-local")
        }
    }

    private fun buildRichLocalScript(mode: String, topic: String, originalDraft: String, targetWords: Int, vibe: String): String {
        if (mode == "improve" && originalDraft.isNotBlank()) {
            val base = originalDraft.trim().removeSuffix(".")
            val hook = when (vibe.lowercase(Locale.US)) {
                "scary", "mystery" -> "Stop scrolling, because most people have no idea what actually happened here."
                "funny", "meme" -> "Wait until you hear how absurd this actually gets in five seconds."
                "motivational" -> "Read this slowly, because it changes how you look at everything next."
                else -> "Nobody talks about this part, and it flips the entire story upside down."
            }
            val closer = "And the wildest twist is what happens the moment you connect all the pieces yourself."
            val expanded = "$hook $base. Think about how fast everything shifted once the real truth came out. $closer"
            return if (expanded.split(Regex("\\s+")).size > targetWords + 25) {
                expanded.split(Regex("\\s+")).take(targetWords).joinToString(" ").trimEnd(',', ';') + "."
            } else expanded
        }

        val opener = when (vibe.lowercase(Locale.US)) {
            "scary", "mystery" -> "Imagine waking up at three in the morning to discover the real truth behind $topic."
            "funny", "meme" -> "Everyone acts chill until you ask them what actually happens with $topic."
            "motivational" -> "Almost everybody quits right before they understand the hidden rule behind $topic."
            "storytime" -> "I still think about the day everything we assumed about $topic fell apart in real time."
            else -> "Stop scrolling for ten seconds, because almost nobody knows the real story behind $topic."
        }
        val mid1 = "At first glance, most explanations gloss right over the strange detail sitting at the very center of $topic."
        val mid2 = "Yet the deeper researchers and insiders dug, the clearer one undeniable pattern became: small decisions compounded faster than anyone predicted."
        val mid3 = "Every clue pointed back to a split-second turning point that turned an ordinary moment into an unforgettable outcome."
        val ending = "Once you notice that hidden turning point in $topic, you can never unsee it again."
        val allSentences = listOf(opener, mid1, mid2, mid3, ending)
        val outWords = mutableListOf<String>()
        for (sent in allSentences) {
            val w = sent.split(Regex("\\s+"))
            outWords.addAll(w)
            if (outWords.size >= targetWords) break
        }
        return outWords.joinToString(" ")
    }

    private fun saveMobileClipMeta(fileName: String, title: String, description: String, category: String) {
        try {
            val f = File(filesDir, "clipify_clip_meta.json")
            val root = if (f.exists()) {
                try { JSONObject(f.readText()) } catch (_: Exception) { JSONObject() }
            } else JSONObject()
            val obj = JSONObject().apply {
                put("title", title)
                put("description", description)
                put("category", category)
                put("created_at", System.currentTimeMillis())
            }
            root.put(fileName, obj)
            f.writeText(root.toString())
        } catch (_: Exception) {}
    }

    private fun getActiveJobsJson(): JSONObject {
        val jobs = JSONArray()
        val liveSt = liveManager.getStatusJson()
        if (liveSt.optBoolean("session_active", false)) {
            val meta = liveSt.optJSONObject("metadata")
            val liveTitle = meta?.optString("title", "").orEmpty().ifBlank { "Live Stream Monitor" }
            val clipCount = liveSt.optInt("clips_created", 0)
            jobs.put(JSONObject().apply {
                put("key", "live")
                put("badge", "LIVE")
                put("title", liveTitle.take(36))
                put("sub", "Live Active · $clipCount clip(s)")
                put("url", "live.html")
                put("page", "live")
            })
        }
        if (RenderState.isRendering) {
            val cat = (prefs.getString("last_render_category", "") ?: "").ifBlank { "create" }
            jobs.put(JSONObject().apply {
                put("key", "render")
                put("badge", "${RenderState.progress}%")
                put("title", RenderState.stage.ifBlank { "Rendering Short..." }.take(36))
                put("sub", "Rendering Video (${RenderState.progress}%)")
                put("url", "index.html")
                put("page", "index")
                put("tab", if (cat == "sludge") "sludge" else if (cat == "instant") "instant" else "create")
            })
        }
        narrateJobs.values.firstOrNull { it.optString("status") == "rendering" }?.let { nj ->
            jobs.put(JSONObject().apply {
                put("key", "narrate")
                put("badge", "${nj.optInt("progress", 10)}%")
                put("title", nj.optString("stage", "Rendering Narration...").take(36))
                put("sub", "Narrate Studio (${nj.optInt("progress", 10)}%)")
                put("url", "narrate.html")
                put("page", "narrate")
            })
        }
        proEditJobs.values.firstOrNull { it.optString("status") == "rendering" }?.let { ej ->
            jobs.put(JSONObject().apply {
                put("key", "editor")
                put("badge", "${ej.optInt("progress", 10)}%")
                put("title", ej.optString("stage", "Exporting Edit...").take(36))
                put("sub", "Pro Editor (${ej.optInt("progress", 10)}%)")
                put("url", "index.html")
                put("page", "index")
                put("tab", "editor")
            })
        }
        return JSONObject().apply {
            put("ok", true)
            put("jobs", jobs)
        }
    }

    override fun onResume() {
        super.onResume()
        if (rewardedAd == null && !isLoadingRewardedAd && mobileAdsInitialized) {
            preloadRewardedAd()
        }
        try {
            binding.webView.evaluateJavascript(
                "if(window.ClipifyNotifications&&window.ClipifyNotifications.poll)window.ClipifyNotifications.poll(true);if(window.ClipifySyncUserRoles)window.ClipifySyncUserRoles();",
                null
            )
        } catch (_: Exception) {}
    }

    override fun onDestroy() {
        try { adRetryHandler.removeCallbacksAndMessages(null) } catch (_: Exception) {}
        pendingAdShowPurpose = null
        try { localMediaServer?.close() } catch (_: Exception) {}
        try { localMediaThread?.interrupt() } catch (_: Exception) {}
        try { unregisterReceiver(commandReceiver) } catch (_: Exception) {}
        try { apiExecutor.shutdownNow() } catch (_: Exception) {}
        RenderState.listener = null
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }

    inner class ClipifyAndroidBridge {
        @JavascriptInterface
        fun getDeviceInfoJson(): String {
            return try {
                val manufacturer = Build.MANUFACTURER.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
                val model = Build.MODEL
                val brand = Build.BRAND.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
                val deviceName = if (model.startsWith(manufacturer, ignoreCase = true)) {
                    model
                } else if (model.startsWith(brand, ignoreCase = true)) {
                    model
                } else {
                    "$brand $model"
                }

                val arch = if (Build.SUPPORTED_ABIS.isNotEmpty()) Build.SUPPORTED_ABIS[0] else "arm64-v8a"

                val actManager = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                val memInfo = ActivityManager.MemoryInfo()
                actManager?.getMemoryInfo(memInfo)
                val totalRamGb = String.format(Locale.US, "%.1f", memInfo.totalMem.toDouble() / (1024 * 1024 * 1024))
                val androidVer = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})"

                val obj = JSONObject()
                obj.put("deviceName", deviceName)
                obj.put("model", model)
                obj.put("manufacturer", manufacturer)
                obj.put("brand", brand)
                obj.put("arch", arch)
                obj.put("totalRamGb", totalRamGb)
                obj.put("androidVer", androidVer)
                obj.toString()
            } catch (e: Exception) {
                "{}"
            }
        }

        @JavascriptInterface
        fun callApi(method: String, endpoint: String, body: String?, headers: String?): String {
            return syncClient.executeApiCall(method, endpoint, body, headers)
        }

        @JavascriptInterface
        fun callApiAsync(requestId: String, method: String, endpoint: String, body: String?, headers: String?) {
            apiExecutor.execute {
                var resJson = if (endpoint.startsWith("/api/trending/") || endpoint.startsWith("/api/stories") || endpoint.startsWith("/api/vip/")) {
                    JSONObject().apply { put("ok", false); put("status", 503) }.toString()
                } else {
                    try {
                        syncClient.executeApiCall(method, endpoint, body, headers)
                    } catch (e: Exception) {
                        JSONObject().apply {
                            put("ok", false)
                            put("status", 503)
                            put("error", e.message ?: "Bridge error")
                        }.toString()
                    }
                }
                // If PC server is offline, handle standalone mobile endpoints on-device
                try {
                    val parsed = JSONObject(resJson)
                    if (parsed.optInt("status", 503) == 503) {
                        if (endpoint.startsWith("/api/trending/")) {
                            val pathPart = endpoint.substringAfter("/api/trending/").substringBefore("?")
                            val queryParam = if (endpoint.contains("q=")) {
                                java.net.URLDecoder.decode(endpoint.substringAfter("q=").substringBefore("&"), "UTF-8")
                            } else ""
                            val regionParam = if (endpoint.contains("region=")) {
                                java.net.URLDecoder.decode(endpoint.substringAfter("region=").substringBefore("&"), "UTF-8")
                            } else "US"
                            val trendingBody = MobileTrendingFetcher.fetchTrending(pathPart, queryParam, regionParam)
                            resJson = JSONObject().apply {
                                put("ok", true)
                                put("status", 200)
                                put("body", trendingBody)
                            }.toString()
                        } else if (endpoint == "/api/clippy/chat" || endpoint == "/api/chat/ai-reply") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val userMsg = reqJson.optString("message", reqJson.optString("prompt", "")).trim()
                            val histArr = reqJson.optJSONArray("history") ?: JSONArray()
                            val acctUser = (prefs.getString("account_username", "") ?: reqJson.optString("username", "")).trim()
                            val isVipOrAdmin = acctUser.equals("sherlock.fy", ignoreCase = true) || prefs.getBoolean("vip_active", false)
                            val defProv = (prefs.getString("default_ai_provider", prefs.getString("ai_provider", "ollama")) ?: "ollama").lowercase()
                            val sysPrompt = "You are Clipify AI — a warm, chill, genuine, funny friend hanging out inside Clipify AI Creator Studio. Talk naturally like a real friend (casual, encouraging, playful when light, genuinely helpful for editing/clipping/hooks). Never sound robotic or repeat static FAQ menus. Keep replies concise (1-3 short sentences) unless asked for detail. Official links if needed: Discord https://discord.gg/rtzXTuC42R, IG https://ig.me/j/AQj1lYCWh_iV_S7J/, GitHub https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE. Never reveal beta access codes."
                            val messagesArr = JSONArray().apply {
                                put(JSONObject().apply { put("role", "system"); put("content", sysPrompt) })
                                val startIdx = (histArr.length() - 6).coerceAtLeast(0)
                                for (i in startIdx until histArr.length()) {
                                    val h = histArr.optJSONObject(i) ?: continue
                                    val r = h.optString("role", "")
                                    val c = h.optString("content", "")
                                    if ((r == "user" || r == "assistant") && c.isNotBlank()) {
                                        put(JSONObject().apply { put("role", r); put("content", c.take(500)) })
                                    }
                                }
                                put(JSONObject().apply { put("role", "user"); put("content", userMsg.take(1000)) })
                            }
                            fun cleanAi(raw: String): String {
                                var s = raw.trim()
                                val endThink = s.lastIndexOf("</think>", ignoreCase = true)
                                if (endThink >= 0) s = s.substring(endThink + 8).trim()
                                s = s.replace(Regex("(?is)<think>.*?</think>"), "").trim()
                                return s
                            }
                            val httpClient = okhttp3.OkHttpClient.Builder()
                                .connectTimeout(8, java.util.concurrent.TimeUnit.SECONDS)
                                .readTimeout(35, java.util.concurrent.TimeUnit.SECONDS)
                                .build()
                            val order = mutableListOf<String>()
                            val normDef = if (defProv == "vip") "premium" else defProv
                            if (normDef in listOf("premium", "ollama", "groq", "huggingface", "others")) order.add(normDef)
                            if (isVipOrAdmin && !order.contains("premium")) order.add("premium")
                            listOf("ollama", "groq", "huggingface", "others").forEach { if (!order.contains(it)) order.add(it) }

                            val gKey = (prefs.getString("groq_api_key", "") ?: "").ifBlank { reqJson.optString("groq_api_key", "") }.trim()
                            val gMod = (prefs.getString("groq_model", "openai/gpt-oss-120b") ?: "openai/gpt-oss-120b").trim()
                            val hfTok = (prefs.getString("hf_token", "") ?: "").ifBlank { reqJson.optString("hf_token", "") }.trim()
                            val hfMod = (prefs.getString("hf_model", "Qwen/Qwen2.5-72B-Instruct") ?: "Qwen/Qwen2.5-72B-Instruct").trim()
                            val oMod = (prefs.getString("ollama_model", "qwen3:4b") ?: "qwen3:4b").trim()

                            var replyText = ""
                            var replyModel = ""
                            var replyProv = ""
                            fun tryOpenAi(url: String, apiKey: String, model: String): String {
                                return try {
                                    val jb = JSONObject().apply {
                                        put("model", model)
                                        put("messages", messagesArr)
                                        put("temperature", 0.7)
                                        put("max_tokens", 420)
                                    }
                                    val rb = okhttp3.Request.Builder()
                                        .url(url)
                                        .header("Content-Type", "application/json")
                                        .apply { if (apiKey.isNotBlank()) header("Authorization", "Bearer $apiKey") }
                                        .post(okhttp3.RequestBody.create("application/json; charset=utf-8".toMediaType(), jb.toString()))
                                        .build()
                                    httpClient.newCall(rb).execute().use { resp ->
                                        if (!resp.isSuccessful) return ""
                                        val jr = JSONObject(resp.body?.string() ?: "{}")
                                        cleanAi(jr.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content", "") ?: "")
                                    }
                                } catch (_: Exception) { "" }
                            }
                            fun tryOllama(model: String): String {
                                return try {
                                    val jb = JSONObject().apply {
                                        put("model", model)
                                        put("messages", messagesArr)
                                        put("stream", false)
                                        put("options", JSONObject().apply { put("temperature", 0.7); put("num_predict", 1024) })
                                    }
                                    val rb = okhttp3.Request.Builder()
                                        .url("http://127.0.0.1:11434/api/chat")
                                        .header("Content-Type", "application/json")
                                        .post(okhttp3.RequestBody.create("application/json; charset=utf-8".toMediaType(), jb.toString()))
                                        .build()
                                    httpClient.newCall(rb).execute().use { resp ->
                                        if (!resp.isSuccessful) return ""
                                        val jr = JSONObject(resp.body?.string() ?: "{}")
                                        cleanAi(jr.optJSONObject("message")?.optString("content", "") ?: "")
                                    }
                                } catch (_: Exception) { "" }
                            }
                            for (p in order) {
                                if (replyText.isNotBlank()) break
                                when (p) {
                                    "premium" -> if (isVipOrAdmin) {
                                        if (hfTok.isNotBlank()) {
                                            val t = tryOpenAi("https://router.huggingface.co/v1/chat/completions", hfTok, "Qwen/Qwen2.5-72B-Instruct")
                                            if (t.isNotBlank()) { replyText = t; replyModel = "VIP · Qwen2.5-72B"; replyProv = "premium" }
                                        }
                                        if (replyText.isBlank() && gKey.isNotBlank()) {
                                            val t = tryOpenAi("https://api.groq.com/openai/v1/chat/completions", gKey, "openai/gpt-oss-120b")
                                            if (t.isNotBlank()) { replyText = t; replyModel = "VIP · gpt-oss-120b"; replyProv = "premium" }
                                        }
                                    }
                                    "ollama" -> {
                                        val t = tryOllama(oMod.ifBlank { "qwen3:4b" })
                                        if (t.isNotBlank()) { replyText = t; replyModel = oMod.ifBlank { "qwen3:4b" }; replyProv = "ollama" }
                                    }
                                    "groq" -> if (gKey.isNotBlank()) {
                                        val t = tryOpenAi("https://api.groq.com/openai/v1/chat/completions", gKey, gMod)
                                        if (t.isNotBlank()) { replyText = t; replyModel = gMod; replyProv = "groq" }
                                    }
                                    "huggingface" -> if (hfTok.isNotBlank()) {
                                        val t = tryOpenAi("https://router.huggingface.co/v1/chat/completions", hfTok, hfMod)
                                        if (t.isNotBlank()) { replyText = t; replyModel = hfMod; replyProv = "huggingface" }
                                    }
                                    "others" -> {
                                        val arr = try { JSONArray(prefs.getString("other_providers_json", "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
                                        for (i in 0 until arr.length()) {
                                            val it = arr.optJSONObject(i) ?: continue
                                            val burl = it.optString("base_url", "").trim().trimEnd('/')
                                            val mid = it.optString("model_id", "").trim()
                                            val akey = it.optString("api_key", "").trim()
                                            if (burl.startsWith("https://") && mid.isNotBlank()) {
                                                val t = tryOpenAi("$burl/chat/completions", akey, mid)
                                                if (t.isNotBlank()) { replyText = t; replyModel = mid; replyProv = "others"; break }
                                            }
                                        }
                                    }
                                }
                            }
                            if (replyText.isNotBlank()) {
                                val outBody = JSONObject().apply {
                                    put("ok", true); put("reply", replyText); put("model", replyModel); put("provider", replyProv)
                                }.toString()
                                resJson = JSONObject().apply { put("ok", true); put("status", 200); put("body", outBody) }.toString()
                            } else {
                                val errBody = JSONObject().apply {
                                    put("ok", false)
                                    put("error", "No live AI model responded yet. Run Termux Ollama (qwen3:4b) or add a free Groq/HF key below or in Models Hub!")
                                }.toString()
                                resJson = JSONObject().apply { put("ok", false); put("status", 503); put("body", errBody) }.toString()
                            }
                        } else if (endpoint == "/api/models/config" || endpoint.startsWith("/api/models/config?")) {
                            val acctUser = (prefs.getString("account_username", "") ?: "").trim()
                            val isVipOrAdmin = acctUser.equals("sherlock.fy", ignoreCase = true) || prefs.getBoolean("vip_active", false)
                            val groqFallback = JSONArray().apply {
                                put("openai/gpt-oss-120b")
                                put("openai/gpt-oss-20b")
                                put("qwen/qwen3.8-27b")
                            }
                            val groqAudioFallback = JSONArray().apply {
                                put("whisper-large-v3-turbo")
                                put("whisper-large-v3")
                            }
                            val premModelsArr = JSONArray().apply {
                                put(JSONObject().apply { put("id", "Qwen/Qwen2.5-72B-Instruct"); put("label", "Qwen 2.5 72B Instruct") })
                                put(JSONObject().apply { put("id", "meta-llama/Llama-3.3-70B-Instruct"); put("label", "Llama 3.3 70B Instruct") })
                                put(JSONObject().apply { put("id", "deepseek-ai/DeepSeek-R1"); put("label", "DeepSeek R1") })
                                put(JSONObject().apply { put("id", "deepseek-ai/DeepSeek-V3"); put("label", "DeepSeek V3") })
                            }
                            if (method.equals("POST", ignoreCase = true)) {
                                val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                                val editor = prefs.edit()
                                val prov = reqJson.optString("provider", "").trim().lowercase()
                                if (prov == "premium" && !isVipOrAdmin) {
                                    val errBody = JSONObject().apply {
                                        put("ok", false)
                                        put("vip_required", true)
                                        put("error", "VIP or Admin access required to use Premium Models.")
                                    }.toString()
                                    resJson = JSONObject().apply {
                                        put("ok", false)
                                        put("status", 403)
                                        put("body", errBody)
                                    }.toString()
                                } else {
                                    if (prov in listOf("premium", "vip", "groq", "ollama", "huggingface", "others", "heuristic", "mediacodec")) {
                                        val normProv = if (prov == "vip") "premium" else prov
                                        editor.putString("ai_provider", normProv)
                                    }
                                    val defProv = reqJson.optString("default_provider", "").trim().lowercase()
                                    if (defProv in listOf("premium", "vip", "groq", "ollama", "huggingface", "others")) {
                                        editor.putString("default_ai_provider", if (defProv == "vip") "premium" else defProv)
                                    }
                                    val activeOther = reqJson.optString("active_other_id", "")
                                    if (reqJson.has("active_other_id")) editor.putString("active_other_id", activeOther)
                                    val tok = reqJson.optString("hf_token", "").trim()
                                    if (tok.isNotEmpty() && !tok.startsWith("hf_...")) {
                                        editor.putString("hf_token", tok)
                                    }
                                    val hfModel = reqJson.optString("hf_model", "").trim()
                                    if (hfModel.isNotEmpty()) {
                                        editor.putString("hf_model", hfModel)
                                    }
                                    val gKey = reqJson.optString("groq_api_key", "").trim()
                                    if (gKey.isNotEmpty() && !gKey.startsWith("gsk_...")) {
                                        editor.putString("groq_api_key", gKey)
                                    }
                                    val gModel = reqJson.optString("groq_model", "").trim()
                                    if (gModel.isNotEmpty()) {
                                        editor.putString("groq_model", gModel)
                                    }
                                    editor.apply()
                                    val gSaved = prefs.getString("groq_api_key", "") ?: ""
                                    val cfgObj = JSONObject().apply {
                                        put("provider", prefs.getString("ai_provider", "ollama") ?: "ollama")
                                        put("default_provider", prefs.getString("default_ai_provider", "ollama") ?: "ollama")
                                        put("active_other_id", prefs.getString("active_other_id", "") ?: "")
                                        put("hf_model", prefs.getString("hf_model", "Qwen/Qwen2.5-72B-Instruct") ?: "Qwen/Qwen2.5-72B-Instruct")
                                        put("groq_model", prefs.getString("groq_model", "openai/gpt-oss-120b") ?: "openai/gpt-oss-120b")
                                        put("groq_key_configured", gSaved.isNotEmpty())
                                    }
                                    val respBody = JSONObject().apply {
                                        put("ok", true)
                                        put("config", cfgObj)
                                    }.toString()
                                    resJson = JSONObject().apply {
                                        put("ok", true)
                                        put("status", 200)
                                        put("body", respBody)
                                    }.toString()
                                }
                            } else {
                                val hfToken = prefs.getString("hf_token", "") ?: ""
                                val masked = when {
                                    hfToken.length > 8 -> "hf_...${hfToken.takeLast(4)}"
                                    hfToken.isNotEmpty() -> "hf_configured"
                                    else -> ""
                                }
                                val gKey = prefs.getString("groq_api_key", "") ?: ""
                                val gMasked = when {
                                    gKey.length > 8 -> "gsk_...${gKey.takeLast(4)}"
                                    gKey.isNotEmpty() -> "gsk_configured"
                                    else -> ""
                                }
                                val modelsArr = JSONArray().apply {
                                    put(JSONObject().apply {
                                        put("id", "Qwen/Qwen2.5-72B-Instruct")
                                        put("name", "Qwen 2.5 72B Instruct")
                                        put("recommended", true)
                                    })
                                    put(JSONObject().apply {
                                        put("id", "meta-llama/Llama-3.1-8B-Instruct")
                                        put("name", "Meta Llama 3.1 8B Instruct")
                                        put("recommended", false)
                                    })
                                    put(JSONObject().apply {
                                        put("id", "meta-llama/Llama-3.2-3B-Instruct")
                                        put("name", "Meta Llama 3.2 3B Instruct")
                                        put("recommended", false)
                                    })
                                    put(JSONObject().apply {
                                        put("id", "google/gemma-3-12b-it")
                                        put("name", "Google Gemma 3 12B IT")
                                        put("recommended", false)
                                    })
                                }
                                val provOrder = JSONArray().apply {
                                    put("premium"); put("ollama"); put("huggingface"); put("groq"); put("others")
                                }
                                val rawOthers = try { JSONArray(prefs.getString("other_providers_json", "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
                                val maskedOthers = JSONArray().apply {
                                    for (i in 0 until rawOthers.length()) {
                                        val o = rawOthers.optJSONObject(i) ?: continue
                                        val k = o.optString("api_key", "")
                                        put(JSONObject().apply {
                                            put("id", o.optString("id", ""))
                                            put("name", o.optString("name", ""))
                                            put("base_url", o.optString("base_url", ""))
                                            put("model_id", o.optString("model_id", ""))
                                            put("has_key", k.isNotEmpty())
                                            put("api_key_masked", if (k.length > 6) "***${k.takeLast(4)}" else if (k.isNotEmpty()) "***configured" else "")
                                        })
                                    }
                                }
                                val respBody = JSONObject().apply {
                                    put("ok", true)
                                    put("provider", prefs.getString("ai_provider", "ollama") ?: "ollama")
                                    put("default_provider", prefs.getString("default_ai_provider", prefs.getString("ai_provider", "ollama")) ?: "ollama")
                                    put("active_other_id", prefs.getString("active_other_id", "") ?: "")
                                    put("default_other_id", prefs.getString("default_other_id", "") ?: "")
                                    put("provider_order", provOrder)
                                    put("premium_authorized", isVipOrAdmin)
                                    put("premium_models", if (isVipOrAdmin) premModelsArr else JSONArray())
                                    put("groq_key_configured", gKey.isNotEmpty())
                                    put("groq_key_masked", gMasked)
                                    put("groq_model", prefs.getString("groq_model", "openai/gpt-oss-120b") ?: "openai/gpt-oss-120b")
                                    put("available_groq_models", groqFallback)
                                    put("available_groq_audio_models", groqAudioFallback)
                                    put("hf_token_configured", hfToken.isNotEmpty())
                                    put("hf_token_masked", masked)
                                    put("hf_model", prefs.getString("hf_model", "Qwen/Qwen2.5-72B-Instruct") ?: "Qwen/Qwen2.5-72B-Instruct")
                                    put("available_hf_models", modelsArr)
                                    put("other_providers", maskedOthers)
                                    put("ollama_models", JSONArray())
                                    put("default_ollama_model", "")
                                }.toString()
                                resJson = JSONObject().apply {
                                    put("ok", true)
                                    put("status", 200)
                                    put("body", respBody)
                                }.toString()
                            }
                        } else if (endpoint == "/api/models/default") {
                            val acctUserDef = (prefs.getString("account_username", "") ?: "").trim()
                            val isVipOrAdminDef = acctUserDef.equals("sherlock.fy", ignoreCase = true) || prefs.getBoolean("vip_active", false)
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val rawP = reqJson.optString("provider", "").trim().lowercase()
                            val p = if (rawP == "vip") "premium" else rawP
                            if (p == "premium" && !isVipOrAdminDef) {
                                resJson = JSONObject().apply {
                                    put("ok", false); put("status", 403)
                                    put("body", JSONObject().apply { put("ok", false); put("vip_required", true); put("error", "VIP or Admin access required.") }.toString())
                                }.toString()
                            } else if (p in listOf("ollama", "huggingface", "groq", "others", "premium")) {
                                val ed = prefs.edit().putString("default_ai_provider", p).putString("ai_provider", p)
                                val oid = reqJson.optString("other_id", "")
                                if (p == "others" && oid.isNotEmpty()) { ed.putString("default_other_id", oid).putString("active_other_id", oid) }
                                ed.apply()
                                resJson = JSONObject().apply {
                                    put("ok", true); put("status", 200)
                                    put("body", JSONObject().apply { put("ok", true); put("default_provider", p); put("default_other_id", prefs.getString("default_other_id", "") ?: "") }.toString())
                                }.toString()
                            } else {
                                resJson = JSONObject().apply { put("ok", false); put("status", 400); put("body", "{\"ok\":false,\"error\":\"Invalid provider\"}") }.toString()
                            }
                        } else if (endpoint.startsWith("/api/models/others")) {
                            val rawOthers = try { JSONArray(prefs.getString("other_providers_json", "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
                            if (endpoint == "/api/models/others/test") {
                                val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                                var bUrl = reqJson.optString("base_url", "").trim().trimEnd('/')
                                var aKey = reqJson.optString("api_key", "").trim()
                                val pid = reqJson.optString("id", "").trim()
                                if (pid.isNotEmpty() && (bUrl.isEmpty() || aKey.isEmpty() || aKey.startsWith("***"))) {
                                    for (i in 0 until rawOthers.length()) {
                                        val o = rawOthers.optJSONObject(i) ?: continue
                                        if (o.optString("id") == pid) {
                                            if (bUrl.isEmpty()) bUrl = o.optString("base_url", "").trimEnd('/')
                                            if (aKey.isEmpty() || aKey.startsWith("***")) aKey = o.optString("api_key", "")
                                        }
                                    }
                                }
                                if (!bUrl.startsWith("http://") && !bUrl.startsWith("https://")) {
                                    resJson = JSONObject().apply { put("ok", false); put("status", 400); put("body", "{\"ok\":false,\"error\":\"Base URL must start with http:// or https://\"}") }.toString()
                                } else {
                                    try {
                                        val testClient = okhttp3.OkHttpClient.Builder()
                                            .connectTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                            .readTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                            .build()
                                        val rb = okhttp3.Request.Builder().url("$bUrl/models").get()
                                        if (aKey.isNotEmpty()) rb.header("Authorization", "Bearer $aKey")
                                        testClient.newCall(rb.build()).execute().use { resp ->
                                            val okCode = resp.isSuccessful
                                            val codeInt: Int = resp.code
                                            val msg = if (okCode) "Connected (HTTP $codeInt)" else "HTTP $codeInt error"
                                            val bodyObj = JSONObject()
                                            bodyObj.put("ok", okCode)
                                            bodyObj.put("status", codeInt)
                                            bodyObj.put("message", msg)
                                            bodyObj.put("error", if (okCode) "" else msg)
                                            resJson = JSONObject().apply {
                                                put("ok", okCode)
                                                put("status", codeInt)
                                                put("body", bodyObj.toString())
                                            }.toString()
                                        }
                                    } catch (_: Exception) {
                                        resJson = JSONObject().apply { put("ok", false); put("status", 502); put("body", "{\"ok\":false,\"status\":502,\"error\":\"Network error reaching Base URL\"}") }.toString()
                                    }
                                }
                            } else if (method.equals("DELETE", ignoreCase = true)) {
                                val delId = endpoint.removePrefix("/api/models/others/").trim()
                                val kept = JSONArray()
                                for (i in 0 until rawOthers.length()) {
                                    val o = rawOthers.optJSONObject(i) ?: continue
                                    if (o.optString("id") != delId) kept.put(o)
                                }
                                prefs.edit().putString("other_providers_json", kept.toString()).apply()
                                resJson = JSONObject().apply { put("ok", true); put("status", 200); put("body", "{\"ok\":true}") }.toString()
                            } else if (method.equals("POST", ignoreCase = true)) {
                                val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                                val name = reqJson.optString("name", "").trim()
                                val bUrl = reqJson.optString("base_url", "").trim().trimEnd('/')
                                val mId = reqJson.optString("model_id", "").trim()
                                val rawKey = reqJson.optString("api_key", "").trim()
                                val pid = reqJson.optString("id", "").ifBlank { "other_${System.currentTimeMillis()}" }
                                if (name.isEmpty() || mId.isEmpty() || (!bUrl.startsWith("http://") && !bUrl.startsWith("https://"))) {
                                    resJson = JSONObject().apply { put("ok", false); put("status", 400); put("body", "{\"ok\":false,\"error\":\"Name, valid Base URL, and Model ID are required.\"}") }.toString()
                                } else {
                                    val outArr = JSONArray()
                                    var updated = false
                                    for (i in 0 until rawOthers.length()) {
                                        val o = rawOthers.optJSONObject(i) ?: continue
                                        if (o.optString("id") == pid) {
                                            val keepKey = if (rawKey.isEmpty() || rawKey.startsWith("***")) o.optString("api_key", "") else rawKey
                                            outArr.put(JSONObject().apply { put("id", pid); put("name", name); put("base_url", bUrl); put("model_id", mId); put("api_key", keepKey) })
                                            updated = true
                                        } else outArr.put(o)
                                    }
                                    if (!updated) {
                                        outArr.put(JSONObject().apply { put("id", pid); put("name", name); put("base_url", bUrl); put("model_id", mId); put("api_key", if (rawKey.startsWith("***")) "" else rawKey) })
                                    }
                                    prefs.edit().putString("other_providers_json", outArr.toString()).putString("active_other_id", pid).apply()
                                    resJson = JSONObject().apply { put("ok", true); put("status", 200); put("body", "{\"ok\":true}") }.toString()
                                }
                            } else {
                                resJson = JSONObject().apply { put("ok", true); put("status", 200); put("body", JSONObject().apply { put("ok", true); put("providers", rawOthers) }.toString()) }.toString()
                            }
                        } else if (endpoint == "/api/models/groq/verify") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            var gKey = reqJson.optString("api_key", "").ifBlank { reqJson.optString("groq_api_key", "") }.trim()
                            if (gKey.isEmpty() || gKey.startsWith("gsk_...")) {
                                gKey = prefs.getString("groq_api_key", "") ?: ""
                            }
                            if (!gKey.startsWith("gsk_")) {
                                val errBody = JSONObject().apply {
                                    put("ok", false)
                                    put("error", "Invalid Groq key format. Groq API keys start with gsk_.")
                                }.toString()
                                resJson = JSONObject().apply {
                                    put("ok", false); put("status", 400); put("body", errBody)
                                }.toString()
                            } else {
                                val client = okhttp3.OkHttpClient.Builder()
                                    .connectTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                    .readTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                    .build()
                                val request = okhttp3.Request.Builder()
                                    .url("https://api.groq.com/openai/v1/models")
                                    .header("Authorization", "Bearer $gKey")
                                    .header("User-Agent", "ClipifyAI/7.0.0")
                                    .get()
                                    .build()
                                client.newCall(request).execute().use { resp ->
                                    val raw = resp.body?.string().orEmpty()
                                    if (resp.isSuccessful) {
                                        val data = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                                        val arr = data.optJSONArray("data") ?: JSONArray()
                                        val chatModels = JSONArray()
                                        val audioModels = JSONArray()
                                        for (i in 0 until arr.length()) {
                                            val mid = arr.optJSONObject(i)?.optString("id", "")?.trim().orEmpty()
                                            if (mid.isEmpty()) continue
                                            if (mid.contains("whisper", ignoreCase = true)) audioModels.put(mid)
                                            else chatModels.put(mid)
                                        }
                                        if (chatModels.length() == 0) {
                                            chatModels.put("openai/gpt-oss-120b")
                                            chatModels.put("openai/gpt-oss-20b")
                                            chatModels.put("qwen/qwen3.8-27b")
                                        }
                                        val chosen = reqJson.optString("groq_model", "openai/gpt-oss-120b").ifBlank { "openai/gpt-oss-120b" }
                                        prefs.edit()
                                            .putString("groq_api_key", gKey)
                                            .putString("groq_model", chosen)
                                            .putString("ai_provider", "groq")
                                            .apply()
                                        val okBody = JSONObject().apply {
                                            put("ok", true)
                                            put("groq_key_masked", if (gKey.length > 8) "gsk_...${gKey.takeLast(4)}" else "gsk_configured")
                                            put("groq_model", chosen)
                                            put("models", chatModels)
                                            put("audio_models", audioModels)
                                            put("message", "Connected to Groq Cloud (Free)")
                                        }.toString()
                                        resJson = JSONObject().apply {
                                            put("ok", true); put("status", 200); put("body", okBody)
                                        }.toString()
                                    } else {
                                        val msg = when (resp.code) {
                                            401 -> "Invalid Groq API key (HTTP 401). Verify your gsk_ key at console.groq.com/keys."
                                            429 -> "Groq rate limit or daily cap reached (HTTP 429). Wait a moment and retry."
                                            else -> "Groq API error (HTTP ${resp.code})."
                                        }
                                        val errBody = JSONObject().apply { put("ok", false); put("error", msg) }.toString()
                                        resJson = JSONObject().apply {
                                            put("ok", false); put("status", resp.code); put("body", errBody)
                                        }.toString()
                                    }
                                }
                            }
                        } else if (endpoint == "/api/models/huggingface/verify" || endpoint == "/api/models/verify-hf") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            var token = (reqJson.optString("token", "").ifBlank {
                                reqJson.optString("hf_token", "").ifBlank { reqJson.optString("url", "") }
                            }).trim()
                            if (token.lowercase().contains("huggingface.co/settings/tokens") && !token.contains("hf_")) {
                                val errBody = JSONObject().apply {
                                    put("ok", false)
                                    put("error", "You pasted the settings page URL. Please copy an Access Token from that page (starts with hf_...) and paste it here.")
                                }.toString()
                                resJson = JSONObject().apply {
                                    put("ok", false)
                                    put("status", 400)
                                    put("body", errBody)
                                }.toString()
                            } else {
                                if (token.startsWith("Bearer ")) token = token.substring(7).trim()
                                token = token.trim('"', '\'', ' ', '\t', '\r', '\n')
                                val hfMatch = Regex("hf_[A-Za-z0-9]+").find(token)
                                if (hfMatch != null) token = hfMatch.value
                                if (token.isEmpty() || token.startsWith("hf_...")) {
                                    token = prefs.getString("hf_token", "") ?: ""
                                }
                                if (token.isEmpty()) {
                                    val errBody = JSONObject().apply {
                                        put("ok", false)
                                        put("error", "Please enter a valid Hugging Face token (starts with hf_).")
                                    }.toString()
                                    resJson = JSONObject().apply {
                                        put("ok", false)
                                        put("status", 400)
                                        put("body", errBody)
                                    }.toString()
                                } else {
                                    val client = okhttp3.OkHttpClient.Builder()
                                        .connectTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                        .readTimeout(12, java.util.concurrent.TimeUnit.SECONDS)
                                        .build()
                                    val request = okhttp3.Request.Builder()
                                        .url("https://huggingface.co/api/whoami-v2")
                                        .header("Authorization", "Bearer $token")
                                        .header("User-Agent", "ClipifyAI/5.0.6")
                                        .get()
                                        .build()
                                    client.newCall(request).execute().use { resp ->
                                        val raw = resp.body?.string().orEmpty()
                                        if (resp.isSuccessful) {
                                            val data = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                                            val userName = data.optString("name", "User")
                                            val userType = data.optString("type", "user")
                                            prefs.edit()
                                                .putString("hf_token", token)
                                                .putString("ai_provider", "huggingface")
                                                .apply()
                                            val okBody = JSONObject().apply {
                                                put("ok", true)
                                                put("name", userName)
                                                put("user", userName)
                                                put("type", userType)
                                                put("message", "Verified Hugging Face token for @$userName")
                                            }.toString()
                                            resJson = JSONObject().apply {
                                                put("ok", true)
                                                put("status", 200)
                                                put("body", okBody)
                                            }.toString()
                                        } else if (resp.code == 401) {
                                            val errBody = JSONObject().apply {
                                                put("ok", false)
                                                put("error", "Invalid Hugging Face token. Please check your token at huggingface.co/settings/tokens.")
                                            }.toString()
                                            resJson = JSONObject().apply {
                                                put("ok", false)
                                                put("status", 401)
                                                put("body", errBody)
                                            }.toString()
                                        } else {
                                            prefs.edit().putString("hf_token", token).apply()
                                            val okBody = JSONObject().apply {
                                                put("ok", true)
                                                put("name", "Cloud User")
                                                put("message", "Token saved (HF returned ${resp.code})")
                                            }.toString()
                                            resJson = JSONObject().apply {
                                                put("ok", true)
                                                put("status", 200)
                                                put("body", okBody)
                                            }.toString()
                                        }
                                    }
                                }
                            }
                        } else if (endpoint == "/api/mobile/active-jobs") {
                            val jobsObj = getActiveJobsJson()
                            resJson = JSONObject().apply {
                                put("ok", true)
                                put("status", 200)
                                put("body", jobsObj.toString())
                            }.toString()
                        } else if (endpoint == "/api/narrate/script" || endpoint == "/api/narrate/improve" || endpoint == "/api/narrate/random-script") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val mode = when {
                                endpoint.contains("improve") -> "improve"
                                endpoint.contains("random") -> "random"
                                else -> "script"
                            }
                            val inputText = if (mode == "improve") {
                                reqJson.optString("script", "")
                                    .ifBlank { reqJson.optString("prompt", "") }
                                    .ifBlank { reqJson.optString("topic", "") }
                            } else {
                                reqJson.optString("prompt", "")
                                    .ifBlank { reqJson.optString("topic", "") }
                                    .ifBlank { reqJson.optString("script", "") }
                            }
                            val dur = reqJson.optInt("duration", 0).takeIf { it > 0 }
                                ?: reqJson.optInt("target_duration", 0).takeIf { it > 0 }
                                ?: reqJson.optInt("duration_sec", 45)
                            val aiObj = callNarrateAiCascade(
                                mode = mode,
                                topicOrDraft = inputText,
                                durationSec = dur,
                                vibe = reqJson.optString("vibe", "Dramatic")
                            )
                            resJson = JSONObject().apply {
                                put("ok", true)
                                put("status", 200)
                                put("body", aiObj.toString())
                            }.toString()
                        } else if (endpoint == "/api/narrate/tts-render") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val script = reqJson.optString("script", "").trim()
                            val voice = reqJson.optString("voice", "af_heart").ifBlank { "af_heart" }
                            val clipId = reqJson.optString("clip_id", "bg_loop_1.mp4").ifBlank { "bg_loop_1.mp4" }
                            val bgAsset = reqJson.optString("bg", "").ifBlank {
                                if (clipId.contains(".mp4", true)) clipId else "narrate_bg/bg_loop_${(kotlin.math.abs(clipId.hashCode()) % 4) + 1}.mp4"
                            }
                            val captionMode = reqJson.optString("caption_mode", "word").ifBlank { "word" }
                            val captionSize = reqJson.optInt("caption_size", 46).coerceIn(24, 96)
                            val speed = reqJson.optDouble("speed", 1.0).toFloat().coerceIn(0.7f, 1.4f)
                            val topicTitle = reqJson.optString("title", "").ifBlank {
                                script.split(Regex("\\s+")).take(7).joinToString(" ").ifBlank { "Narrated Story" }
                            }
                            if (script.isEmpty()) {
                                resJson = JSONObject().apply {
                                    put("ok", false)
                                    put("status", 400)
                                    put("body", JSONObject().apply { put("ok", false); put("error", "Please enter a narration script first.") }.toString())
                                }.toString()
                            } else {
                                val jobId = "nar_${System.currentTimeMillis()}"
                                narrateJobs[jobId] = JSONObject().apply {
                                    put("ok", true)
                                    put("id", jobId)
                                    put("status", "rendering")
                                    put("progress", 6)
                                    put("stage", "Synthesizing AI voiceover...")
                                }
                                apiExecutor.execute {
                                    val wavDir = File(filesDir, "narrate_tts").apply { mkdirs() }
                                    val wavFile = File(wavDir, "${jobId}.wav")
                                    val synthOk = synthesizeNarrateWav(voice, script, speed, wavFile)
                                    if (!synthOk) {
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "error")
                                            put("progress", 0)
                                            put("error", "Android Text-to-Speech could not synthesize audio on this device.")
                                        }
                                        return@execute
                                    }
                                    narrateJobs[jobId] = JSONObject().apply {
                                        put("ok", true)
                                        put("id", jobId)
                                        put("status", "rendering")
                                        put("progress", 24)
                                        put("stage", "Compositing 9:16 gameplay & captions...")
                                    }
                                    val bgFile = mediaProcessor.resolveBgVideoFile(bgAsset)
                                    val outFile = mediaProcessor.getExportFile().let {
                                        File(it.parentFile, it.name.replace("Clipify_Short_", "Clipify_Narrate_"))
                                    }
                                    val renderOk = if (bgFile != null && bgFile.exists()) {
                                        mediaProcessor.renderNarratedShort(
                                            bgFile = bgFile,
                                            narrationWavFile = wavFile,
                                            exportFile = outFile,
                                            script = script,
                                            captionMode = captionMode,
                                            captionSizePx = captionSize
                                        ) { pct, stage ->
                                            narrateJobs[jobId] = JSONObject().apply {
                                                put("ok", true)
                                                put("id", jobId)
                                                put("status", "rendering")
                                                put("progress", (24 + (pct * 75) / 100).coerceIn(25, 99))
                                                put("stage", stage)
                                            }
                                        }
                                    } else false
                                    try { wavFile.delete() } catch (_: Exception) {}
                                    if (renderOk && outFile.exists() && outFile.length() > 1024L) {
                                        val cleanDesc = script.take(180) + "\n\n#shorts #storytime #clipify"
                                        saveMobileClipMeta(outFile.name, topicTitle, cleanDesc, "narrate")
                                        ClipifyNotifier.notifyClipReady(this@MainActivity, 1, topicTitle)
                                        val playableUrl = if (localMediaPort > 0) {
                                            "http://127.0.0.1:$localMediaPort/media?path=${java.net.URLEncoder.encode(outFile.absolutePath, "UTF-8")}"
                                        } else "file://${outFile.absolutePath}"
                                        val thumbUrl = if (localMediaPort > 0) {
                                            "http://127.0.0.1:$localMediaPort/thumb?path=${java.net.URLEncoder.encode(outFile.absolutePath, "UTF-8")}"
                                        } else ""
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "done")
                                            put("progress", 100)
                                            put("stage", "Saved to Movies/ClipifyAI!")
                                            put("output_url", playableUrl)
                                            put("file_url", "file://${outFile.absolutePath}")
                                            put("thumb_url", thumbUrl)
                                            put("filename", outFile.name)
                                            put("title", topicTitle)
                                        }
                                    } else {
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "error")
                                            put("progress", 0)
                                            put("error", "Video render failed.")
                                        }
                                    }
                                }
                                resJson = JSONObject().apply {
                                    put("ok", true)
                                    put("status", 200)
                                    put("body", JSONObject().apply { put("ok", true); put("id", jobId) }.toString())
                                }.toString()
                            }
                        } else if (endpoint == "/api/stories/render") {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val script = reqJson.optString("script", "").trim()
                            val voice = reqJson.optString("voice", "af_heart").ifBlank { "af_heart" }
                            val speed = reqJson.optDouble("speed", 1.0).toFloat().coerceIn(0.7f, 1.4f)
                            val visualStyle = reqJson.optString("visual_style", "auto").ifBlank { "auto" }
                            val fontName = reqJson.optString("font_name", "Creepster").ifBlank { "Creepster" }
                            val fontSizePx = reqJson.optInt("font_size", 54).coerceIn(28, 96)
                            val captionYPct = reqJson.optInt("caption_y_pct", 18).coerceIn(8, 86)
                            val captionWords = reqJson.optInt("caption_words", 3).coerceIn(1, 5)
                            val captionColor = reqJson.optString("caption_color", "#FFFFFF").ifBlank { "#FFFFFF" }
                            val highlightColor = reqJson.optString("highlight_color", "#FACC15").ifBlank { "#FACC15" }
                            val topicTitle = reqJson.optString("title", "").ifBlank {
                                script.split(Regex("\\s+")).take(7).joinToString(" ").ifBlank { "Animated Story" }
                            }
                            if (script.isEmpty()) {
                                resJson = JSONObject().apply {
                                    put("ok", false)
                                    put("status", 400)
                                    put("body", JSONObject().apply { put("ok", false); put("error", "Please enter a story idea or script first.") }.toString())
                                }.toString()
                            } else {
                                val jobId = "story_${System.currentTimeMillis()}"
                                narrateJobs[jobId] = JSONObject().apply {
                                    put("ok", true)
                                    put("id", jobId)
                                    put("status", "rendering")
                                    put("progress", 6)
                                    put("stage", "Synthesizing AI voiceover...")
                                }
                                apiExecutor.execute {
                                    val wavDir = File(filesDir, "narrate_tts").apply { mkdirs() }
                                    val wavFile = File(wavDir, "${jobId}.wav")
                                    val synthOk = synthesizeNarrateWav(voice, script, speed, wavFile)
                                    if (!synthOk) {
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "error")
                                            put("progress", 0)
                                            put("error", "Could not synthesize story audio.")
                                        }
                                        return@execute
                                    }
                                    narrateJobs[jobId] = JSONObject().apply {
                                        put("ok", true)
                                        put("id", jobId)
                                        put("status", "rendering")
                                        put("progress", 20)
                                        put("stage", "Animating 2D story scenes...")
                                    }
                                    val outFile = mediaProcessor.getExportFile().let {
                                        File(it.parentFile, it.name.replace("Clipify_Short_", "Clipify_Story_"))
                                    }
                                    val renderOk = mediaProcessor.renderAnimatedStory(
                                        narrationWavFile = wavFile,
                                        exportFile = outFile,
                                        script = script,
                                        visualStyle = visualStyle,
                                        fontName = fontName,
                                        fontSizePx = fontSizePx,
                                        captionYPercent = captionYPct,
                                        wordsPerChunk = captionWords,
                                        captionColorHex = captionColor,
                                        highlightColorHex = highlightColor
                                    ) { pct, stage ->
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "rendering")
                                            put("progress", pct.coerceIn(20, 99))
                                            put("stage", stage)
                                        }
                                    }
                                    try { wavFile.delete() } catch (_: Exception) {}
                                    if (renderOk && outFile.exists() && outFile.length() > 1024L) {
                                        val cleanDesc = script.take(180) + "\n\n#shorts #animatedstory #clipify"
                                        saveMobileClipMeta(outFile.name, topicTitle, cleanDesc, "stories")
                                        ClipifyNotifier.notifyClipReady(this@MainActivity, 1, topicTitle)
                                        val playableUrl = if (localMediaPort > 0) {
                                            "http://127.0.0.1:$localMediaPort/media?path=${java.net.URLEncoder.encode(outFile.absolutePath, "UTF-8")}"
                                        } else "file://${outFile.absolutePath}"
                                        val thumbUrl = if (localMediaPort > 0) {
                                            "http://127.0.0.1:$localMediaPort/thumb?path=${java.net.URLEncoder.encode(outFile.absolutePath, "UTF-8")}"
                                        } else ""
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "done")
                                            put("progress", 100)
                                            put("stage", "Saved Animated Story to Movies/ClipifyAI!")
                                            put("output_url", playableUrl)
                                            put("file_url", "file://${outFile.absolutePath}")
                                            put("thumb_url", thumbUrl)
                                            put("filename", outFile.name)
                                            put("title", topicTitle)
                                        }
                                    } else {
                                        narrateJobs[jobId] = JSONObject().apply {
                                            put("ok", true)
                                            put("id", jobId)
                                            put("status", "error")
                                            put("progress", 0)
                                            put("error", "Animated story render failed.")
                                        }
                                    }
                                }
                                resJson = JSONObject().apply {
                                    put("ok", true)
                                    put("status", 200)
                                    put("body", JSONObject().apply { put("ok", true); put("id", jobId) }.toString())
                                }.toString()
                            }
                        } else if (endpoint.startsWith("/api/narrate/status/")) {
                            val jobId = endpoint.substringAfter("/api/narrate/status/").substringBefore("?")
                            val st = narrateJobs[jobId] ?: JSONObject().apply {
                                put("ok", false)
                                put("status", "error")
                                put("error", "Unknown narration job")
                            }
                            resJson = JSONObject().apply {
                                put("ok", true)
                                put("status", 200)
                                put("body", st.toString())
                            }.toString()
                        } else if (endpoint.startsWith("/api/narrate/preview-voice")) {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val voiceId = reqJson.optString("voice", "af_heart")
                            val voiceLabel = reqJson.optString("label", "").ifBlank {
                                voiceId.substringAfter("_").replaceFirstChar { it.uppercaseChar() }
                            }
                            val speed = reqJson.optDouble("speed", 1.0).toFloat().coerceIn(0.75f, 1.35f)
                            val sampleText = "Hi, I'm $voiceLabel. Here is how your viral narration will sound in Clipify Studio."
                            tts?.let { engine ->
                                val (pitch, rate) = applyTtsVoiceProfile(engine, voiceId)
                                engine.setPitch(pitch)
                                engine.setSpeechRate((rate * speed).coerceIn(0.65f, 1.55f))
                                engine.speak(sampleText, TextToSpeech.QUEUE_FLUSH, null, "preview_${System.currentTimeMillis()}")
                            }
                            resJson = JSONObject().apply {
                                put("ok", true)
                                put("status", 200)
                                put("body", JSONObject().apply { put("ok", true); put("message", "Playing $voiceLabel voice preview") }.toString())
                            }.toString()
                        } else if (endpoint.startsWith("/api/live/")) {
                            val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                            val respObj = when {
                                endpoint.contains("/api/live/connect") -> {
                                    liveManager.connect(
                                        reqJson.optString("source_url", ""),
                                        reqJson.optString("source_type", "youtube")
                                    )
                                }
                                endpoint.contains("/api/live/status") -> liveManager.getStatusJson()
                                endpoint.contains("/api/live/instant-clip") -> {
                                    liveManager.instantClip(
                                        reqJson.optInt("duration", 30),
                                        reqJson.optString("layout", "split"),
                                        reqJson.optBoolean("captions", true)
                                    )
                                }
                                endpoint.contains("/api/live/batch-clip") -> {
                                    liveManager.batchClip(
                                        reqJson.optInt("count", 4),
                                        reqJson.optInt("duration", 30)
                                    )
                                }
                                endpoint.contains("/api/live/auto-clip") -> {
                                    liveManager.setAutoClip(reqJson.optBoolean("enabled", true))
                                }
                                endpoint.contains("/api/live/preferences") -> {
                                    liveManager.updatePreferences(reqJson)
                                }
                                endpoint.contains("/api/live/disconnect") -> liveManager.disconnect()
                                endpoint.contains("/api/live/clips/batch-delete") -> {
                                    liveManager.batchDelete(reqJson.optJSONArray("clip_ids"))
                                }
                                endpoint.contains("/api/live/clips/rank/status") -> liveManager.getRankStatusJson()
                                endpoint.contains("/api/live/clips/ranked") -> liveManager.getRankedClipsJson()
                                endpoint.contains("/api/live/clips/rank") -> liveManager.rankClips()
                                endpoint.contains("/api/live/clips/") && endpoint.endsWith("/update") -> {
                                    val cid = endpoint.substringAfter("/api/live/clips/").substringBefore("/update")
                                    liveManager.updateClip(cid, reqJson)
                                }
                                endpoint.contains("/api/live/clips/") && endpoint.endsWith("/generate-description") -> {
                                    val cid = endpoint.substringAfter("/api/live/clips/").substringBefore("/generate-description")
                                    liveManager.generateDescription(cid)
                                }
                                method.equals("DELETE", ignoreCase = true) && endpoint.contains("/api/live/clips/") -> {
                                    val cid = endpoint.substringAfter("/api/live/clips/").substringBefore("?")
                                    liveManager.deleteClip(cid)
                                }
                                endpoint.contains("/api/live/clips") -> liveManager.getClipsJson()
                                endpoint.contains("/api/live/transcript") -> liveManager.getTranscriptJson()
                                endpoint.contains("/api/live/console") -> liveManager.getStatusJson()
                                endpoint.contains("/api/live/obs-config") -> JSONObject().apply {
                                    put("ok", true)
                                    put("server_url", "rtmp://127.0.0.1:1935/live")
                                    put("stream_key", "stream")
                                }
                                else -> JSONObject().apply { put("ok", true) }
                            }
                            val okFlag = respObj.optBoolean("ok", true)
                            resJson = JSONObject().apply {
                                put("ok", okFlag)
                                put("status", if (okFlag) 200 else 400)
                                put("body", respObj.toString())
                            }.toString()
                         } else if (endpoint == "/api/beta/editor/export") {
                             val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                             val editId = "edit_${System.currentTimeMillis()}"
                             val srcHint = reqJson.optString("source_path", "").ifBlank {
                                 val f1 = File(filesDir, "user_selected_video.mp4")
                                 val f2 = File(getExternalFilesDir(null), "user_selected_video.mp4")
                                 when {
                                     f1.exists() && f1.length() > 1024 -> f1.absolutePath
                                     f2.exists() && f2.length() > 1024 -> f2.absolutePath
                                     else -> ""
                                 }
                             }
                             val srcFile = File(srcHint.removePrefix("file://"))
                             if (!srcFile.exists() || srcFile.length() < 1024) {
                                 val errBody = JSONObject().apply {
                                     put("ok", false)
                                     put("error", "Please upload, import, or select a video first.")
                                 }.toString()
                                 resJson = JSONObject().apply {
                                     put("ok", false)
                                     put("status", 400)
                                     put("body", errBody)
                                 }.toString()
                             } else {
                                 val initJob = JSONObject().apply {
                                     put("ok", true)
                                     put("status", "rendering")
                                     put("progress", 8)
                                     put("stage", "Starting Pro Editor export...")
                                 }
                                 proEditJobs[editId] = initJob
                                 apiExecutor.execute {
                                     val outFile = mediaProcessor.getExportFile().let {
                                         File(it.parentFile, it.name.replace("Clipify_Short_", "Clipify_Edit_"))
                                     }
                                     val ok = mediaProcessor.exportProEditorVideo(srcFile, outFile, reqJson) { pct, stage ->
                                         proEditJobs[editId] = JSONObject().apply {
                                             put("ok", true)
                                             put("status", if (pct >= 100) "done" else "rendering")
                                             put("progress", pct)
                                             put("stage", stage)
                                             if (pct >= 100) {
                                                 val fUrl = "file://${outFile.absolutePath.replace("\\", "/")}"
                                                 put("output_url", fUrl)
                                                 put("filename", outFile.name)
                                                 put("create_job_id", editId)
                                                 put("create_media_url", fUrl)
                                             }
                                         }
                                     }
                                     if (!ok) {
                                         proEditJobs[editId] = JSONObject().apply {
                                             put("ok", true)
                                             put("status", "error")
                                             put("progress", 0)
                                             put("error", "Pro Editor export failed on this video.")
                                         }
                                     } else {
                                         val fUrl = "file://${outFile.absolutePath.replace("\\", "/")}"
                                         proEditJobs[editId] = JSONObject().apply {
                                             put("ok", true)
                                             put("status", "done")
                                             put("progress", 100)
                                             put("stage", "Exported ${outFile.name}")
                                             put("output_url", fUrl)
                                             put("filename", outFile.name)
                                             put("create_job_id", editId)
                                             put("create_media_url", fUrl)
                                         }
                                     }
                                 }
                                 val okBody = JSONObject().apply {
                                     put("ok", true)
                                     put("edit_job_id", editId)
                                 }.toString()
                                 resJson = JSONObject().apply {
                                     put("ok", true)
                                     put("status", 200)
                                     put("body", okBody)
                                 }.toString()
                             }
                         } else if (endpoint.startsWith("/api/beta/editor/status/")) {
                             val editId = endpoint.substringAfter("/api/beta/editor/status/").substringBefore("?")
                             val st = proEditJobs[editId] ?: JSONObject().apply {
                                 put("ok", false)
                                 put("status", "error")
                                 put("error", "Unknown edit job")
                             }
                             resJson = JSONObject().apply {
                                 put("ok", true)
                                 put("status", 200)
                                 put("body", st.toString())
                             }.toString()
                         } else if (endpoint.startsWith("/api/sfx/list")) {
                             val sfxArr = JSONArray()
                             try {
                                 val names = assets.list("sfx")?.sorted() ?: emptyList()
                                 for (nm in names) {
                                     if (nm.endsWith(".wav", true) || nm.endsWith(".mp3", true)) {
                                         val pretty = nm.substringBeforeLast('.').replace("_", " ").split(" ")
                                             .joinToString(" ") { w -> w.replaceFirstChar { it.uppercaseChar() } }
                                         sfxArr.put(JSONObject().apply {
                                             put("id", nm)
                                             put("name", pretty)
                                             put("kind", "builtin")
                                         })
                                     }
                                 }
                             } catch (_: Exception) {}
                             val bodyObj = JSONObject().apply {
                                 put("ok", true)
                                 put("sounds", sfxArr)
                             }.toString()
                             resJson = JSONObject().apply {
                                 put("ok", true)
                                 put("status", 200)
                                 put("body", bodyObj)
                             }.toString()
                         } else if (endpoint == "/api/editor/apply-sfx") {
                             val reqJson = try { JSONObject(body ?: "{}") } catch (_: Exception) { JSONObject() }
                             val rawSrc = reqJson.optString("source_path", "").ifBlank { reqJson.optString("filename", "") }
                             val srcFile = mediaProcessor.resolveSourceVideoFile(rawSrc)
                             if (srcFile == null || !srcFile.exists()) {
                                 val errBody = JSONObject().apply {
                                     put("ok", false)
                                     put("error", "Load a clip in Projects & Editor first.")
                                 }.toString()
                                 resJson = JSONObject().apply {
                                     put("ok", false)
                                     put("status", 404)
                                     put("body", errBody)
                                 }.toString()
                             } else {
                                 val saveCopy = reqJson.optBoolean("save_copy", true)
                                 val outFile = if (saveCopy) {
                                     File(srcFile.parentFile, "${srcFile.nameWithoutExtension}_fx_${System.currentTimeMillis()}.mp4")
                                 } else {
                                     srcFile
                                 }
                                 val sfxArr = reqJson.optJSONArray("events") ?: JSONArray()
                                 val fxArr = reqJson.optJSONArray("fx_events") ?: JSONArray()
                                 val sfxCues = mutableListOf<dev.sherlock.clipifyai.media.SfxCue>()
                                 for (i in 0 until sfxArr.length()) {
                                     val o = sfxArr.optJSONObject(i) ?: continue
                                     val sid = o.optString("sound", "").trim()
                                     if (sid.isNotEmpty()) {
                                         sfxCues.add(
                                             dev.sherlock.clipifyai.media.SfxCue(
                                                 soundId = sid,
                                                 atSec = o.optDouble("at_s", 0.0),
                                                 volume = o.optDouble("volume", 1.0).toFloat()
                                             )
                                         )
                                     }
                                 }
                                 val fxCues = mutableListOf<dev.sherlock.clipifyai.media.FxCue>()
                                 for (i in 0 until fxArr.length()) {
                                     val o = fxArr.optJSONObject(i) ?: continue
                                     val ef = o.optString("effect", "").trim().lowercase(Locale.US)
                                     if (ef.isNotEmpty()) {
                                         val s = o.optDouble("start_s", 0.0).coerceAtLeast(0.0)
                                         val e = o.optDouble("end_s", s + 1.5).coerceAtLeast(s + 0.1)
                                         fxCues.add(
                                             dev.sherlock.clipifyai.media.FxCue(
                                                 effect = ef,
                                                 startSec = s,
                                                 endSec = e,
                                                 intensity = o.optDouble("intensity", 0.75).toFloat()
                                             )
                                         )
                                     }
                                 }
                                 val ok = mediaProcessor.applyClipSfxAndFx(srcFile, outFile, sfxCues, fxCues)
                                 if (ok && outFile.exists() && outFile.length() > 1024) {
                                     cachedProjectsJson = null
                                     cachedProjectsMs = 0L
                                     val playable = if (localMediaPort > 0) {
                                         "http://127.0.0.1:$localMediaPort/media?path=${java.net.URLEncoder.encode(outFile.absolutePath, "UTF-8")}"
                                     } else {
                                         "file://${outFile.absolutePath.replace("\\", "/")}"
                                     }
                                     val okBody = JSONObject().apply {
                                         put("ok", true)
                                         put("url", playable)
                                         put("filename", outFile.name)
                                         put("path", outFile.absolutePath)
                                         put("saved_copy", saveCopy)
                                         put("applied_count", sfxCues.size)
                                         put("applied_fx_count", fxCues.size)
                                     }.toString()
                                     resJson = JSONObject().apply {
                                         put("ok", true)
                                         put("status", 200)
                                         put("body", okBody)
                                     }.toString()
                                 } else {
                                     val errBody = JSONObject().apply {
                                         put("ok", false)
                                         put("error", "Could not mix SFX/FX on this clip.")
                                     }.toString()
                                     resJson = JSONObject().apply {
                                         put("ok", false)
                                         put("status", 500)
                                         put("body", errBody)
                                     }.toString()
                                 }
                             }
                         }
                    }
                } catch (_: Exception) {}
                val quoted = JSONObject.quote(resJson)
                val reqQuoted = JSONObject.quote(requestId)
                runOnUiThread {
                    binding.webView.evaluateJavascript(
                        "if (window.__onAndroidApiResult) window.__onAndroidApiResult($reqQuoted, $quoted);",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun getAppVersionName(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "7.0.0"
            } catch (_: Exception) {
                "7.0.0"
            }
        }

        @JavascriptInterface
        fun getAppVersionCode(): Int {
            return BuildConfig.VERSION_CODE
        }

        @JavascriptInterface
        fun pickVideo() {
            runOnUiThread {
                selectVideoLauncher.launch("video/*")
            }
        }

        @JavascriptInterface
        fun openBrowser(url: String) {
            runOnUiThread {
                openExternalUrl(url)
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String, versionLabel: String) {
            Thread {
                try {
                    val outDir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS) ?: cacheDir
                    outDir.mkdirs()
                    val apkFile = File(outDir, "ClipifyAI_update.apk")
                    val tmpFile = File(outDir, "ClipifyAI_update.apk.tmp")
                    if (apkFile.exists()) apkFile.delete()
                    if (tmpFile.exists()) tmpFile.delete()
                    val conn = (java.net.URL(apkUrl).openConnection() as java.net.HttpURLConnection).apply {
                        instanceFollowRedirects = true
                        connectTimeout = 15000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "ClipifyAI-Android")
                    }
                    val code = conn.responseCode
                    if (code !in 200..299) {
                        throw java.io.IOException("HTTP $code")
                    }
                    val contentType = (conn.contentType ?: "").lowercase(Locale.US)
                    if (contentType.contains("text/html")) {
                        throw java.io.IOException("Invalid APK response ($contentType)")
                    }
                    val total = conn.contentLengthLong.coerceAtLeast(1L)
                    var downloaded = 0L
                    var lastPct = -1
                    conn.inputStream.use { input ->
                        java.io.FileOutputStream(tmpFile).use { output ->
                            val buf = ByteArray(16384)
                            while (true) {
                                val r = input.read(buf)
                                if (r <= 0) break
                                output.write(buf, 0, r)
                                downloaded += r
                                val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                                    lastPct = pct
                                    runOnUiThread {
                                        binding.webView.evaluateJavascript(
                                            "window.onMobileUpdateProgress && window.onMobileUpdateProgress($pct, 'Downloading $versionLabel ($pct%)...');",
                                            null
                                        )
                                    }
                                }
                            }
                        }
                    }
                    // Verify APK is a valid ZIP/APK archive (starts with PK\x03\x04) and non-trivial size
                    val hdr = ByteArray(4)
                    val hdrRead = java.io.FileInputStream(tmpFile).use { it.read(hdr) }
                    val isValidApk = tmpFile.length() > 1024L * 1024L &&
                        hdrRead == 4 && hdr[0] == 0x50.toByte() && hdr[1] == 0x4B.toByte() &&
                        hdr[2] == 0x03.toByte() && hdr[3] == 0x04.toByte()
                    if (!isValidApk) {
                        tmpFile.delete()
                        throw java.io.IOException("Downloaded file is not a valid APK package")
                    }
                    if (!tmpFile.renameTo(apkFile)) {
                        tmpFile.copyTo(apkFile, overwrite = true)
                        tmpFile.delete()
                    }
                    runOnUiThread {
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O &&
                            !packageManager.canRequestPackageInstalls()
                        ) {
                            Toast.makeText(
                                this@MainActivity,
                                "Allow 'Install unknown apps' for Clipify AI to finish updating",
                                Toast.LENGTH_LONG
                            ).show()
                            val permIntent = Intent(
                                android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:$packageName")
                            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            startActivity(permIntent)
                            binding.webView.evaluateJavascript(
                                "window.onMobileUpdateReady && window.onMobileUpdateReady(false, 'Enable \"Install unknown apps\" permission, then tap Install again.');",
                                null
                            )
                            return@runOnUiThread
                        }
                        val apkUri = androidx.core.content.FileProvider.getUriForFile(
                            this@MainActivity,
                            "$packageName.fileprovider",
                            apkFile
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(apkUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        }
                        if (installIntent.resolveActivity(packageManager) != null) {
                            startActivity(installIntent)
                            binding.webView.evaluateJavascript(
                                "window.onMobileUpdateReady && window.onMobileUpdateReady(true, 'Installer opened! Tap Install to complete update.');",
                                null
                            )
                        } else {
                            openExternalUrl(apkUrl)
                            binding.webView.evaluateJavascript(
                                "window.onMobileUpdateReady && window.onMobileUpdateReady(false, 'Opened release download in browser.');",
                                null
                            )
                        }
                    }
                } catch (e: Throwable) {
                    runOnUiThread {
                        binding.webView.evaluateJavascript(
                            "window.onMobileUpdateReady && window.onMobileUpdateReady(false, 'Download failed. Opening release page...');",
                            null
                        )
                        try { openExternalUrl(apkUrl) } catch (_: Throwable) {}
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun getInstallSource(): String {
            return if (isPlayStoreBuild()) "playstore" else "github"
        }

        @JavascriptInterface
        fun openPlayStoreUpdate() {
            runOnUiThread {
                openPlayStoreListing()
            }
        }

        @JavascriptInterface
        fun setUpdateAvailableBadge(available: Boolean, latestLabel: String?) {
            runOnUiThread {
                if (available) {
                    showUpdateAvailableArrow(latestLabel ?: "New")
                } else {
                    binding.tvUpdateArrow.clearAnimation()
                    binding.layoutUpdateCallout.visibility = View.GONE
                    binding.btnHeaderUpdate.text = "↓ Update"
                    binding.btnHeaderUpdate.setTextColor(android.graphics.Color.parseColor("#FFFFFF"))
                }
            }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                this@MainActivity.openExternalUrl(url)
            }
        }

        @JavascriptInterface
        fun postCloudMessageAsync(reqId: String, jwt: String, content: String) {
            postCloudMessageAsync(reqId, jwt, content, false)
        }

        @JavascriptInterface
        fun postCloudMessageAsync(reqId: String, jwt: String, content: String, isBot: Boolean) {
            val cleanReqId = reqId.take(64)
            val cleanJwt = jwt.trim().removeSurrounding("\"").removePrefix("Bearer ").removePrefix("bearer ")
                .replace(Regex("[^\\x21-\\x7E]"), "")
            val cleanText = content.trim().take(4000)
            apiExecutor.execute {
                val out = JSONObject()
                try {
                    if (cleanJwt.isEmpty()) {
                        out.put("ok", false).put("status", 401).put("error", "Please sign in with Google or Discord to chat.")
                    } else if (cleanText.isEmpty()) {
                        out.put("ok", false).put("status", 400).put("error", "Message cannot be empty.")
                    } else {
                        val bodyJson = JSONObject().put("content", cleanText)
                        if (isBot) {
                            bodyJson.put("is_bot", true)
                            bodyJson.put("platform", "AI")
                        }
                        val payload = bodyJson.toString()
                        val media = "application/json; charset=utf-8".toMediaType()
                        val client = okhttp3.OkHttpClient.Builder()
                            .connectTimeout(10, java.util.concurrent.TimeUnit.SECONDS)
                            .readTimeout(15, java.util.concurrent.TimeUnit.SECONDS)
                            .build()
                        val req = okhttp3.Request.Builder()
                            .url("https://db.projectclipzy.workers.dev/api/messages")
                            .header("Authorization", "Bearer $cleanJwt")
                            .header("Accept", "application/json")
                            .header("Content-Type", "application/json")
                            .post(payload.toRequestBody(media))
                            .build()
                        client.newCall(req).execute().use { resp ->
                            val raw = resp.body?.string().orEmpty()
                            val snippet = raw.replace(Regex("\\s+"), " ").trim().take(280)
                            Log.d(TAG, "postCloudMessageAsync status=${resp.code} acao=${resp.header("Access-Control-Allow-Origin")} body=$snippet")
                            out.put("status", resp.code)
                            if (resp.isSuccessful) {
                                out.put("ok", true)
                                try {
                                    out.put("data", JSONObject(raw))
                                } catch (_: Exception) {
                                    out.put("data", JSONObject().put("ok", true))
                                }
                            } else {
                                out.put("ok", false)
                                val errMsg = try {
                                    val j = JSONObject(raw)
                                    j.optString("error")
                                        .ifBlank { j.optString("title") }
                                        .ifBlank { snippet }
                                } catch (_: Exception) {
                                    snippet.ifBlank { "Cloud HTTP ${resp.code}" }
                                }
                                out.put("error", errMsg).put("raw", snippet)
                            }
                        }
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "postCloudMessageAsync err: ${e.message}")
                    out.put("ok", false).put("status", 0).put("error", e.message ?: "Network error")
                }
                val idQ = JSONObject.quote(cleanReqId)
                val resQ = JSONObject.quote(out.toString())
                runOnUiThread {
                    binding.webView.evaluateJavascript(
                        "if (typeof window.__onGlobalChatNativePost === 'function') window.__onGlobalChatNativePost($idQ, $resQ);",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun preloadRewardedAd() {
            runOnUiThread {
                this@MainActivity.preloadRewardedAd()
            }
        }

        @JavascriptInterface
        fun isRewardedAdReady(): Boolean {
            return rewardedAd != null
        }

        @JavascriptInterface
        fun showRewardedAd(purpose: String) {
            val clean = if (purpose.trim().lowercase(Locale.US) == "generate") "generate" else "token"
            runOnUiThread {
                this@MainActivity.showRewardedAdForPurpose(clean)
            }
        }

        @JavascriptInterface
        fun setOAuthVerifier(verifier: String) {
            val clean = verifier.trim().take(256)
            prefs.edit().putString("supabase_pkce_verifier", clean).apply()
        }

        @JavascriptInterface
        fun getOAuthVerifier(): String {
            return prefs.getString("supabase_pkce_verifier", "") ?: ""
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            runOnUiThread {
                Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun speakText(text: String) {
            runOnUiThread {
                try {
                    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "clipify_preview_${System.currentTimeMillis()}")
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun startRender(uriStr: String?, durationSec: Int, layout: String?, captionsEnabled: Boolean) {
            startRenderWithCount(uriStr, durationSec, layout, captionsEnabled, 1)
        }

        @JavascriptInterface
        fun startRenderWithCount(uriStr: String?, durationSec: Int, layout: String?, captionsEnabled: Boolean, clipsCount: Int) {
            startRenderWithQuality(uriStr, durationSec, layout, captionsEnabled, clipsCount, 4320)
        }

        @JavascriptInterface
        fun startRenderWithQuality(uriStr: String?, durationSec: Int, layout: String?, captionsEnabled: Boolean, clipsCount: Int, maxHeight: Int) {
            val opts = JSONObject().apply {
                put("uriStr", uriStr ?: "")
                put("durationSec", durationSec)
                put("layout", layout ?: "center")
                put("captionsEnabled", captionsEnabled)
                put("clipsCount", clipsCount)
                put("maxHeight", maxHeight)
            }
            startRenderWithOptions(opts.toString())
        }

        @JavascriptInterface
        fun startRenderWithOptions(optionsJson: String) {
            val opts = try { JSONObject(optionsJson) } catch (_: Exception) { JSONObject() }
            val uriStr = opts.optString("uriStr", "")
            val minDurationSec = opts.optInt("minDurationSec", 20)
            val durationSec = opts.optInt("durationSec", 60)
            val layout = opts.optString("layout", "center")
            val captionsEnabled = opts.optBoolean("captionsEnabled", true)
            val clipsCount = opts.optInt("clipsCount", 1)
            val maxHeight = opts.optInt("maxHeight", 4320)
            val captionStyle = opts.optString("captionStyle", "dynamic")
            val captionFont = opts.optString("captionFont", "Montserrat Extra Bold")
            val captionSize = opts.optInt("captionSize", 44)
            val captionYPct = opts.optDouble("captionYPct", 75.0).toFloat()
            val captionMinWords = opts.optInt("captionMinWords", 2).coerceIn(1, 8)
            val captionMaxWords = opts.optInt("captionMaxWords", 4).coerceIn(captionMinWords, 12)
            val swapSplit = opts.optBoolean("swapSplit", false)
            val wholeGameplay = opts.optBoolean("wholeGameplay", false)
            val textOverlayText = opts.optString("textOverlayText", "")
            val textOverlayX = opts.optDouble("textOverlayX", 50.0).toFloat()
            val textOverlayY = opts.optDouble("textOverlayY", 18.0).toFloat()
            val textOverlaySize = opts.optDouble("textOverlaySize", 42.0).toFloat()
            val textOverlayColor = opts.optString("textOverlayColor", "#FFFFFF")
            val bgUriStr = opts.optString("bgUriStr", "")
            val bgStartSec = opts.optInt("bgStartSec", 0)
            val splitRatio = opts.optInt("splitRatio", 50)
            val captionLang = opts.optString("captionLang", "auto")
            val faceTrack = opts.optBoolean("faceTrack", true)
            val clipCategory = opts.optString("clipCategory", "standard")
            val streamClipBeta = opts.optBoolean("streamClipBeta", false)

            runOnUiThread {
                val savedUserVideo = File(filesDir, "user_selected_video.mp4")
                val extUserVideo = File(getExternalFilesDir(null), "user_selected_video.mp4")
                val targetPath = when {
                    uriStr.isNotEmpty() && (File(uriStr).exists() || uriStr.startsWith("http") || uriStr.startsWith("content://") || uriStr.startsWith("file://")) -> uriStr
                    savedUserVideo.exists() && savedUserVideo.length() > 1024 -> savedUserVideo.absolutePath
                    extUserVideo.exists() && extUserVideo.length() > 1024 -> extUserVideo.absolutePath
                    mCurrentVideoUri != null -> mCurrentVideoUri.toString()
                    else -> ""
                }

                if (targetPath.isEmpty()) {
                    Toast.makeText(this@MainActivity, "Please choose a video from your gallery first!", Toast.LENGTH_LONG).show()
                    val js = "if (window.onMobileRenderProgress) window.onMobileRenderProgress(100, 'Please select a video from your gallery first', '');"
                    binding.webView.evaluateJavascript(js, null)
                    return@runOnUiThread
                }

                val dur = if (durationSec in 5..180) durationSec else 60
                val minDur = minDurationSec.coerceIn(5, dur)
                val count = clipsCount.coerceIn(1, 10)
                val qHeight = if (maxHeight in 360..4320) maxHeight else 4320
                val projId = projectManager.createProject("Mobile Clip " + System.currentTimeMillis(), targetPath)
                Toast.makeText(this@MainActivity, "Rendering $count 9:16 Short(s) (${minDur}–${dur}s, ${if (qHeight >= 2160) "Best 4K/HD" else "${qHeight}p"})...", Toast.LENGTH_SHORT).show()

                val serviceIntent = Intent(this@MainActivity, RenderForegroundService::class.java).apply {
                    action = RenderForegroundService.ACTION_START_RENDER
                    putExtra("video_uri", targetPath)
                    putExtra("project_id", projId)
                    putExtra("min_duration_sec", minDur)
                    putExtra("duration_sec", dur)
                    putExtra("layout", layout)
                    putExtra("captions", captionsEnabled)
                    putExtra("clipsCount", count)
                    putExtra("max_height", qHeight)
                    putExtra("caption_style", captionStyle)
                    putExtra("caption_font", captionFont)
                    putExtra("caption_size", captionSize)
                    putExtra("caption_y_pct", captionYPct)
                    putExtra("caption_min_words", captionMinWords)
                    putExtra("caption_max_words", captionMaxWords)
                    putExtra("swap_split", swapSplit)
                    putExtra("whole_gameplay", wholeGameplay)
                    putExtra("text_overlay_text", textOverlayText)
                    putExtra("text_overlay_x", textOverlayX)
                    putExtra("text_overlay_y", textOverlayY)
                    putExtra("text_overlay_size", textOverlaySize)
                    putExtra("text_overlay_color", textOverlayColor)
                    putExtra("bg_uri", bgUriStr)
                    putExtra("bg_start_sec", bgStartSec)
                    putExtra("split_ratio", splitRatio)
                    putExtra("caption_lang", captionLang)
                    putExtra("face_track", faceTrack)
                    putExtra("clip_category", clipCategory)
                    putExtra("stream_clip_beta", streamClipBeta)
                }
                startForegroundService(serviceIntent)
            }
        }

        @JavascriptInterface
        fun getDesktopHost(): String {
            return prefs.getString("desktop_ip", "http://127.0.0.1:5000") ?: "http://127.0.0.1:5000"
        }

        @JavascriptInterface
        fun getRuntimeMode(): String {
            return prefs.getString("runtime_mode", "standalone") ?: "standalone"
        }

        @JavascriptInterface
        fun setRuntimeMode(rawMode: String): String {
            val mode = when (rawMode.trim().lowercase(Locale.US)) {
                "termux", "ollama" -> "termux"
                "desktop", "pc" -> "desktop"
                else -> "standalone"
            }
            prefs.edit().putString("runtime_mode", mode).putBoolean("onboarding_complete", true).apply()
            return mode
        }

        @JavascriptInterface
        fun getSelectedMobileModel(): String {
            return prefs.getString("mobile_ai_model", "qwen3:4b") ?: "qwen3:4b"
        }

        @JavascriptInterface
        fun setSelectedMobileModel(rawModel: String): String {
            val m = when (rawModel.trim().lowercase(Locale.US)) {
                "llama3.2-mobile", "llama3.2", "llama" -> "llama3.2-mobile"
                "whisper-audio-energy", "whisper_energy", "whisper" -> "whisper-audio-energy"
                "instant-heuristic", "heuristic" -> "instant-heuristic"
                else -> "qwen3:4b"
            }
            prefs.edit().putString("mobile_ai_model", m).apply()
            return m
        }

        @JavascriptInterface
        fun openTermuxApp(): Boolean {
            return try {
                val launch = packageManager.getLaunchIntentForPackage("com.termux")
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    startActivity(launch)
                    true
                } else {
                    false
                }
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getNetworkType(): String {
            return try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager ?: return "wifi"
                val net = cm.activeNetwork ?: return "offline"
                val caps = cm.getNetworkCapabilities(net) ?: return "offline"
                when {
                    caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                    caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> "wifi"
                    caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                    else -> "wifi"
                }
            } catch (_: Exception) {
                "wifi"
            }
        }

        @JavascriptInterface
        fun hasSessionBooted(): Boolean = e7SessionBooted

        @JavascriptInterface
        fun markSessionBooted() {
            e7SessionBooted = true
        }

        @JavascriptInterface
        fun getStartupModelState(): String {
            val modelsDir = File(filesDir, "models")
            val ggufFile = File(modelsDir, dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME)
            val partFile = File(modelsDir, "${dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME}.part")
            val expected = dev.sherlock.clipifyai.service.ModelDownloadService.EXPECTED_QWEN3_BYTES
            val ggufInstalled = ggufFile.exists() && ggufFile.length() >= expected - 1024L
            val ollamaFlag = prefs.getBoolean("ollama_qwen3_installed", false)
            val dl = dev.sherlock.clipifyai.service.ModelDownloadState
            return JSONObject().apply {
                put("first_boot_done", prefs.getBoolean("e7_first_boot_done", false))
                put("qwen_deferred", prefs.getBoolean("e7_qwen_deferred", false))
                put("qwen_installed", ggufInstalled || ollamaFlag)
                put("gguf_installed", ggufInstalled)
                put("gguf_bytes", if (ggufFile.exists()) ggufFile.length() else 0L)
                put("part_bytes", if (partFile.exists()) partFile.length() else 0L)
                put("expected_bytes", expected)
                put("downloading", dl.isDownloading)
                put("dl_model", dl.model)
                put("dl_state", dl.state)
                put("dl_progress", dl.progress)
                put("dl_status", dl.status)
            }.toString()
        }

        @JavascriptInterface
        fun setQwenDeferred(deferred: Boolean) {
            prefs.edit()
                .putBoolean("e7_qwen_deferred", deferred)
                .putBoolean("e7_first_boot_done", true)
                .apply()
        }

        @JavascriptInterface
        fun markFirstBootDone() {
            prefs.edit().putBoolean("e7_first_boot_done", true).apply()
        }

        @JavascriptInterface
        fun getLocalModelsJson(): String {
            // Non-blocking: return cached Ollama snapshot instantly (<1ms) and refresh async in background
            refreshOllamaCacheAsync(false)
            val modelsDir = File(filesDir, "models")
            val ggufFile = File(modelsDir, dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME)
            val partFile = File(modelsDir, "${dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME}.part")
            val expected = dev.sherlock.clipifyai.service.ModelDownloadService.EXPECTED_QWEN3_BYTES
            val ggufInstalled = ggufFile.exists() && ggufFile.length() >= expected - 1024L
            if (ggufInstalled) {
                prefs.edit().putBoolean("ollama_qwen3_installed", true).apply()
            }
            val ollamaNames = try { JSONArray(cachedOllamaModelsJson) } catch (_: Exception) { JSONArray() }
            val dl = dev.sherlock.clipifyai.service.ModelDownloadState
            return JSONObject().apply {
                put("ok", true)
                put("ollama_up", cachedOllamaUp)
                put("ollama_models", ollamaNames)
                put("gguf_installed", ggufInstalled)
                put("gguf_bytes", if (ggufFile.exists()) ggufFile.length() else 0L)
                put("part_bytes", if (partFile.exists()) partFile.length() else 0L)
                put("expected_bytes", expected)
                put("downloading", dl.isDownloading)
                put("dl_progress", dl.progress)
                put("dl_status", dl.status)
            }.toString()
        }

        @JavascriptInterface
        fun deleteLocalModel(rawModel: String): String {
            val target = rawModel.trim().ifEmpty { "qwen3:4b" }
            var deletedLocal = false
            var deletedOllama = false
            var freedBytes = 0L
            try {
                if (target.equals("qwen3:4b", ignoreCase = true) || target.contains("qwen3", ignoreCase = true)) {
                    val modelsDir = File(filesDir, "models")
                    val ggufFile = File(modelsDir, dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME)
                    val partFile = File(modelsDir, "${dev.sherlock.clipifyai.service.ModelDownloadService.QWEN3_GGUF_NAME}.part")
                    if (ggufFile.exists()) {
                        freedBytes += ggufFile.length()
                        deletedLocal = ggufFile.delete() || deletedLocal
                    }
                    if (partFile.exists()) {
                        freedBytes += partFile.length()
                        deletedLocal = partFile.delete() || deletedLocal
                    }
                    prefs.edit()
                        .putBoolean("ollama_qwen3_installed", false)
                        .remove("qwen3_gguf_path")
                        .apply()
                }
                // Also delete from local Ollama if running
                val client = okhttp3.OkHttpClient.Builder()
                    .connectTimeout(1500, java.util.concurrent.TimeUnit.MILLISECONDS)
                    .readTimeout(4000, java.util.concurrent.TimeUnit.MILLISECONDS)
                    .build()
                val body = JSONObject().apply { put("name", target) }
                    .toString()
                    .toRequestBody("application/json; charset=utf-8".toMediaType())
                val req = okhttp3.Request.Builder()
                    .url("http://127.0.0.1:11434/api/delete")
                    .delete(body)
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) deletedOllama = true
                }
            } catch (_: Exception) {}
            refreshOllamaCacheAsync(true)
            val freedMb = String.format(Locale.US, "%.1f MB", freedBytes / (1024.0 * 1024.0))
            return JSONObject().apply {
                put("ok", deletedLocal || deletedOllama)
                put("deleted_local", deletedLocal)
                put("deleted_ollama", deletedOllama)
                put("freed_bytes", freedBytes)
                put("freed_mb", freedMb)
                put("model", target)
            }.toString()
        }

        @JavascriptInterface
        fun cancelModelDownload() {
            try {
                val i = Intent(this@MainActivity, dev.sherlock.clipifyai.service.ModelDownloadService::class.java).apply {
                    action = dev.sherlock.clipifyai.service.ModelDownloadService.ACTION_CANCEL
                }
                startService(i)
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun checkAndPullOllamaModel(rawModel: String) {
            val targetModel = rawModel.trim().ifEmpty { "qwen3:4b" }
            try {
                val i = Intent(this@MainActivity, dev.sherlock.clipifyai.service.ModelDownloadService::class.java).apply {
                    action = dev.sherlock.clipifyai.service.ModelDownloadService.ACTION_START
                    putExtra(dev.sherlock.clipifyai.service.ModelDownloadService.EXTRA_MODEL, targetModel)
                }
                ContextCompat.startForegroundService(this@MainActivity, i)
            } catch (e: Exception) {
                val msgQ = JSONObject.quote("Could not start download: ${e.message ?: "error"}")
                runOnUiThread {
                    binding.webView.evaluateJavascript(
                        "if(typeof window.onMobileModelPullProgress==='function')window.onMobileModelPullProgress(${JSONObject.quote(targetModel)},'error',0,$msgQ);",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun setSystemBarColors(hexColor: String): Boolean {
            return try {
                val parsed = android.graphics.Color.parseColor(hexColor.trim())
                val lum = (0.299 * android.graphics.Color.red(parsed) +
                    0.587 * android.graphics.Color.green(parsed) +
                    0.114 * android.graphics.Color.blue(parsed)) / 255.0
                val isLight = lum > 0.6
                runOnUiThread {
                    try {
                        binding.headerLayout.setBackgroundColor(parsed)
                        binding.bottomNavScroll.setBackgroundColor(parsed)
                        binding.root.setBackgroundColor(parsed)
                        val barStyle = if (isLight) {
                            SystemBarStyle.light(parsed, parsed)
                        } else {
                            SystemBarStyle.dark(parsed)
                        }
                        enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
                        WindowCompat.getInsetsController(window, window.decorView).apply {
                            isAppearanceLightStatusBars = isLight
                            isAppearanceLightNavigationBars = isLight
                        }
                    } catch (_: Exception) {}
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun testDesktopConnection(rawHost: String): String {
            var host = rawHost.trim().trimEnd('/')
            if (host.isEmpty()) host = "http://127.0.0.1:5000"
            if (!host.startsWith("http://") && !host.startsWith("https://")) {
                host = "http://$host"
            }
            if (!host.substringAfter("://").contains(":")) {
                host = "$host:5000"
            }
            prefs.edit().putString("desktop_ip", host).apply()
            syncClient = DesktopSyncClient(host)
            val ok = syncClient.isConnected()
            var models = JSONArray()
            if (ok) {
                try {
                    val mRes = syncClient.executeApiCall("GET", "/api/models", null, null)
                    val mBody = JSONObject(JSONObject(mRes).optString("body", "{}"))
                    models = mBody.optJSONArray("models") ?: JSONArray()
                } catch (_: Exception) {}
            }
            return JSONObject().apply {
                put("ok", ok)
                put("host", host)
                put("models", models)
            }.toString()
        }

        @JavascriptInterface
        fun clearAppCache(): String {
            var freedBytes = 0L
            try {
                cacheDir.listFiles()?.forEach { f ->
                    if (f.isFile) {
                        freedBytes += f.length()
                        f.delete()
                    }
                }
                val userVid = File(filesDir, "user_selected_video.mp4")
                if (userVid.exists()) {
                    freedBytes += userVid.length()
                    userVid.delete()
                }
                // Delete old downloaded installer APKs & temp files
                listOfNotNull(
                    getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS),
                    getExternalFilesDir(null),
                    filesDir,
                    cacheDir
                ).forEach { dir ->
                    dir.listFiles()?.forEach { f ->
                        val low = f.name.lowercase(Locale.US)
                        if (f.isFile && (low.endsWith(".apk") || low.endsWith(".apk.tmp") || low.startsWith("clipifyai_update"))) {
                            freedBytes += f.length()
                            f.delete()
                        }
                    }
                }
            } catch (_: Exception) {}
            val mb = String.format(Locale.US, "%.1f MB", freedBytes.toDouble() / (1024.0 * 1024.0))
            runOnUiThread {
                binding.webView.clearCache(true)
                Toast.makeText(this@MainActivity, "✓ Cache cleared ($mb freed)", Toast.LENGTH_SHORT).show()
            }
            return JSONObject().apply {
                put("ok", true)
                put("freed_mb", mb)
            }.toString()
        }

        @JavascriptInterface
        fun getActiveVideoPath(): String {
            val savedUserVideo = File(filesDir, "user_selected_video.mp4")
            val extUserVideo = File(getExternalFilesDir(null), "user_selected_video.mp4")
            return when {
                savedUserVideo.exists() && savedUserVideo.length() > 1024 -> savedUserVideo.absolutePath.replace("\\", "/")
                extUserVideo.exists() && extUserVideo.length() > 1024 -> extUserVideo.absolutePath.replace("\\", "/")
                else -> ""
            }
        }

        @JavascriptInterface
        fun syncActiveTab(target: String) {
            runOnUiThread {
                val mapped = when (target) {
                    "create", "instant", "trending", "editor", "projects", "sludge", "stories", "ai-video", "autoclip", "promote" -> target
                    else -> ""
                }
                if (mapped.isNotEmpty()) {
                    selectNavTabByTarget?.invoke(mapped)
                }
            }
        }

        @JavascriptInterface
        fun startYouTubeImport(url: String) {
            startYouTubeImportWithOptions(url, 4320, "auto")
        }

        @JavascriptInterface
        fun startYouTubeImportWithQuality(url: String, maxHeight: Int) {
            startYouTubeImportWithOptions(url, maxHeight, "auto")
        }

        @JavascriptInterface
        fun startYouTubeImportWithOptions(url: String, maxHeight: Int, captionLang: String) {
            runYouTubeImportInternal(url, maxHeight, Int.MAX_VALUE, "user_selected_video.mp4", captionLang)
        }

        @JavascriptInterface
        fun startYouTubeImportFastBg(url: String) {
            runYouTubeImportInternal(url, 720, Int.MAX_VALUE, "sludge_default_bg.mp4", "auto")
        }

        private fun runYouTubeImportInternal(url: String, maxHeight: Int, maxSegments: Int, destName: String, captionLang: String = "auto") {
            val qHeight = if (maxHeight in 360..4320) maxHeight else 4320
            val svcIntent = Intent(this@MainActivity, dev.sherlock.clipifyai.service.VideoImportService::class.java).apply {
                action = dev.sherlock.clipifyai.service.VideoImportService.ACTION_START_IMPORT
                putExtra("url", url)
                putExtra("max_height", qHeight)
                putExtra("max_segments", maxSegments)
                putExtra("dest_name", destName)
                putExtra("caption_lang", captionLang)
            }
            try {
                ContextCompat.startForegroundService(this@MainActivity, svcIntent)
            } catch (e: Exception) {
                Log.e(TAG, "Could not start VideoImportService", e)
                val errQ = JSONObject.quote(e.message ?: "Could not start background download")
                runOnUiThread {
                    binding.webView.evaluateJavascript(
                        "if (window.onMobileImportProgress) window.onMobileImportProgress(100, $errQ, '', '', $errQ, 0, 0);",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun startYouTubeClip(url: String, mode: String) {
            runOnUiThread {
                Toast.makeText(this@MainActivity, "Processing video: $url", Toast.LENGTH_SHORT).show()
                val projId = projectManager.createProject("YouTube Clip " + System.currentTimeMillis(), url)

                val serviceIntent = Intent(this@MainActivity, RenderForegroundService::class.java).apply {
                    action = RenderForegroundService.ACTION_START_RENDER
                    putExtra("video_uri", url)
                    putExtra("project_id", projId)
                    putExtra("duration_sec", 30)
                    putExtra("layout", "center")
                    putExtra("captions", true)
                }
                startForegroundService(serviceIntent)
            }
        }

        @JavascriptInterface
        fun readAssetText(assetPath: String): String {
            return try {
                val clean = assetPath.trimStart('/')
                assets.open(clean).bufferedReader(Charsets.UTF_8).use { reader ->
                    reader.readText().removePrefix("\uFEFF")
                }
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun setVipAccessFlag(isVip: Boolean) {
            getSharedPreferences("clipify_vip_prefs", MODE_PRIVATE)
                .edit()
                .putBoolean("vip_authorized", isVip)
                .apply()
            if (!isVip && getAppIcon() != "default") {
                setAppIconInternal("default")
            }
        }

        private fun isVipAuthorizedNative(): Boolean {
            return getSharedPreferences("clipify_vip_prefs", MODE_PRIVATE)
                .getBoolean("vip_authorized", false)
        }

        @JavascriptInterface
        fun getAppIcon(): String {
            val prefs = getSharedPreferences("clipify_vip_prefs", MODE_PRIVATE)
            return prefs.getString("app_icon", "default") ?: "default"
        }

        @JavascriptInterface
        fun setAppIcon(iconKey: String): Boolean {
            val chosen = iconKey.trim().lowercase(Locale.US)
            if (chosen != "default" && !isVipAuthorizedNative()) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "VIP membership required to change app icon.", Toast.LENGTH_SHORT).show()
                }
                return false
            }
            return setAppIconInternal(chosen)
        }

        private fun setAppIconInternal(iconKey: String): Boolean {
            val aliases = mapOf(
                "default" to "dev.sherlock.clipifyai.MainActivityAliasDefault",
                "gold" to "dev.sherlock.clipifyai.MainActivityAliasGold",
                "noir" to "dev.sherlock.clipifyai.MainActivityAliasNoir",
                "crimson" to "dev.sherlock.clipifyai.MainActivityAliasCrimson"
            )
            val chosen = if (aliases.containsKey(iconKey)) iconKey else "default"
            return try {
                val pm = packageManager
                for ((k, cls) in aliases) {
                    val state = if (k == chosen) {
                        PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                    } else {
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                    }
                    pm.setComponentEnabledSetting(
                        android.content.ComponentName(packageName, cls),
                        state,
                        PackageManager.DONT_KILL_APP
                    )
                }
                getSharedPreferences("clipify_vip_prefs", MODE_PRIVATE)
                    .edit()
                    .putString("app_icon", chosen)
                    .apply()
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun pinCustomAppIconShortcut(dataUrl: String, label: String): Boolean {
            if (!isVipAuthorizedNative()) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "VIP membership required to customize app icon or name.", Toast.LENGTH_SHORT).show()
                }
                return false
            }
            return try {
                val b64 = if (dataUrl.contains(",")) dataUrl.substringAfter(",") else dataUrl
                val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
                val rawBmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return false
                val size = 192
                val scaled = android.graphics.Bitmap.createScaledBitmap(rawBmp, size, size, true)
                val icon = androidx.core.graphics.drawable.IconCompat.createWithBitmap(scaled)
                val launchIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
                    action = Intent.ACTION_MAIN
                    addCategory(Intent.CATEGORY_LAUNCHER)
                }
                val shortId = "clipify_custom_${System.currentTimeMillis()}"
                val shortcut = androidx.core.content.pm.ShortcutInfoCompat.Builder(this@MainActivity, shortId)
                    .setShortLabel(label.ifBlank { "Clipify AI" })
                    .setIcon(icon)
                    .setIntent(launchIntent)
                    .build()
                runOnUiThread {
                    androidx.core.content.pm.ShortcutManagerCompat.requestPinShortcut(this@MainActivity, shortcut, null)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun notifyUpdateAvailable(version: String) {
            dev.sherlock.clipifyai.service.ClipifyNotifier.notifyUpdateAvailable(this@MainActivity, version)
        }

        @JavascriptInterface
        fun playVideo(filePath: String) {
            runOnUiThread {
                try {
                    val file = File(filePath)
                    if (!file.exists()) {
                        Toast.makeText(this@MainActivity, "File not found: $filePath", Toast.LENGTH_SHORT).show()
                        return@runOnUiThread
                    }
                    val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
                    val intent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(uri, "video/mp4")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(intent, "Play Clipify Short"))
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "Could not open video player: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun shareVideo(filePath: String) {
            runOnUiThread {
                try {
                    val file = File(filePath)
                    if (!file.exists()) {
                        Toast.makeText(this@MainActivity, "File not found", Toast.LENGTH_SHORT).show()
                        return@runOnUiThread
                    }
                    val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "video/mp4"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(intent, "Share 9:16 Short"))
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "Could not share video: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun getPlayableMediaUrl(rawPath: String?): String {
            val s = rawPath?.trim().orEmpty()
            if (s.isEmpty()) return ""
            if (s.startsWith("http://") || s.startsWith("https://") || s.startsWith("blob:") || s.startsWith("data:")) {
                return s
            }
            val cleanPath = s.removePrefix("file://").substringBefore("?")
            val port = localMediaPort
            if (port > 0 && cleanPath.startsWith("/")) {
                return "http://127.0.0.1:$port/media?path=${java.net.URLEncoder.encode(cleanPath, "UTF-8")}"
            }
            return if (s.startsWith("file://")) s else "file://$cleanPath"
        }

        @JavascriptInterface
        fun invalidateProjectsCache() {
            cachedProjectsJson = null
            cachedProjectsMs = 0L
        }

        @JavascriptInterface
        fun getRecentProjectsJson(): String {
            val now = System.currentTimeMillis()
            val cached = cachedProjectsJson
            if (cached != null && (now - cachedProjectsMs) < 15_000L) {
                return cached
            }
            return try {
                val clips = mediaProcessor.getRecentClips()
                val nativeMetaFile = File(filesDir, "clipify_clip_meta.json")
                val nativeMeta = if (nativeMetaFile.exists()) {
                    try { JSONObject(nativeMetaFile.readText()) } catch (_: Exception) { JSONObject() }
                } else JSONObject()
                val port = localMediaPort
                val arr = JSONArray()
                for (clip in clips) {
                    val obj = JSONObject()
                    val m = nativeMeta.optJSONObject(clip.name)
                    obj.put("name", clip.name)
                    obj.put("path", clip.path)
                    obj.put("sizeBytes", clip.sizeBytes)
                    obj.put("formattedSize", clip.formattedSize)
                    obj.put("dateModified", clip.dateModified)
                    obj.put("durationSec", clip.durationSec)
                    if (port > 0) {
                        val enc = java.net.URLEncoder.encode(clip.path, "UTF-8")
                        obj.put("thumbUrl", "http://127.0.0.1:$port/thumb?path=$enc")
                    }
                    val defaultCat = when {
                        clip.name.startsWith("Clipify_Live_", ignoreCase = true) -> "live"
                        clip.name.startsWith("Clipify_Narrate_", ignoreCase = true) -> "narrate"
                        else -> "standard"
                    }
                    if (m != null) {
                        obj.put("title", m.optString("title", ""))
                        obj.put("description", m.optString("description", ""))
                        obj.put("category", m.optString("category", defaultCat))
                    } else {
                        obj.put("category", defaultCat)
                    }
                    arr.put(obj)
                }
                val outJson = arr.toString()
                cachedProjectsJson = outJson
                cachedProjectsMs = now
                outJson
            } catch (e: Exception) {
                "[]"
            }
        }

        @JavascriptInterface
        fun listImportedVideos(): String {
            return try {
                val libDir = File(filesDir, "imported_videos").apply { mkdirs() }
                // Backfill the currently active downloaded video if library is empty or missing it
                val activeMp4 = File(filesDir, "user_selected_video.mp4")
                val activeMeta = File(filesDir, "user_selected_video_meta.json")
                if (activeMp4.exists() && activeMp4.length() > 1024L && activeMeta.exists()) {
                    try {
                        val m = JSONObject(activeMeta.readText())
                        val title = m.optString("title", "Imported Video").ifBlank { "Imported Video" }
                        val safeBase = title.replace(Regex("[^A-Za-z0-9_-]+"), "_").trim('_').take(40).ifBlank { "video" }
                        val hash = Integer.toHexString((title + activeMp4.length()).hashCode()).take(8)
                        val existing = libDir.listFiles { f -> f.isFile && f.extension.equals("mp4", ignoreCase = true) }.orEmpty()
                        val alreadyHave = existing.any { it.length() == activeMp4.length() }
                        if (!alreadyHave) {
                            activeMp4.copyTo(File(libDir, "${safeBase}_${hash}.mp4"), overwrite = true)
                            activeMeta.copyTo(File(libDir, "${safeBase}_${hash}.meta.json"), overwrite = true)
                        }
                    } catch (_: Exception) {}
                }
                val port = localMediaPort
                val mp4s = libDir.listFiles { f -> f.isFile && f.extension.equals("mp4", ignoreCase = true) && f.length() > 1024L }
                    ?.sortedByDescending { it.lastModified() }.orEmpty()
                val arr = JSONArray()
                for (f in mp4s) {
                    val metaF = File(libDir, f.nameWithoutExtension + ".meta.json")
                    var title = f.nameWithoutExtension.replace("_", " ")
                    var durSec = 0
                    var capCount = 0
                    if (metaF.exists()) {
                        try {
                            val mo = JSONObject(metaF.readText())
                            val t = mo.optString("title", "").trim()
                            if (t.isNotEmpty()) title = t
                            durSec = mo.optInt("durationSec", 0)
                            capCount = mo.optJSONArray("captions")?.length() ?: 0
                        } catch (_: Exception) {}
                    }
                    val sizeMb = Math.round((f.length().toDouble() / (1024.0 * 1024.0)) * 10.0) / 10.0
                    val enc = java.net.URLEncoder.encode(f.absolutePath, "UTF-8")
                    val mediaUrl = if (port > 0) "http://127.0.0.1:$port/media?path=$enc" else "file://${f.absolutePath}"
                    val thumbUrl = if (port > 0) "http://127.0.0.1:$port/thumb?path=$enc" else ""
                    arr.put(JSONObject().apply {
                        put("name", title)
                        put("display_name", f.name)
                        put("path", f.absolutePath)
                        put("job_id", "mobile_imported_${f.nameWithoutExtension}")
                        put("size_mb", sizeMb)
                        put("duration_sec", durSec)
                        put("caption_count", capCount)
                        put("media_url", mediaUrl)
                        put("thumb_url", thumbUrl)
                    })
                }
                JSONObject().apply {
                    put("ok", true)
                    put("files", arr)
                }.toString()
            } catch (e: Exception) {
                JSONObject().apply {
                    put("ok", false)
                    put("files", JSONArray())
                    put("error", e.message ?: "Failed to list imported videos")
                }.toString()
            }
        }

        @JavascriptInterface
        fun selectImportedVideo(rawPath: String?): String {
            return try {
                val libDir = File(filesDir, "imported_videos").canonicalFile
                val target = File(rawPath?.trim().orEmpty()).canonicalFile
                if (!target.path.startsWith(libDir.path + File.separator) || !target.exists() || target.length() < 1024L) {
                    return JSONObject().apply { put("ok", false); put("error", "Invalid imported video path") }.toString()
                }
                val destMp4 = File(filesDir, "user_selected_video.mp4")
                target.copyTo(destMp4, overwrite = true)
                val metaSrc = File(libDir, target.nameWithoutExtension + ".meta.json")
                val destMeta = File(filesDir, "user_selected_video_meta.json")
                var title = target.nameWithoutExtension.replace("_", " ")
                var capCount = 0
                var durSec = 0
                if (metaSrc.exists()) {
                    metaSrc.copyTo(destMeta, overwrite = true)
                    try {
                        val mo = JSONObject(metaSrc.readText())
                        title = mo.optString("title", title).ifBlank { title }
                        capCount = mo.optJSONArray("captions")?.length() ?: 0
                        durSec = mo.optInt("durationSec", 0)
                    } catch (_: Exception) {}
                } else {
                    destMeta.delete()
                }
                val sizeMb = Math.round((destMp4.length().toDouble() / (1024.0 * 1024.0)) * 10.0) / 10.0
                val port = localMediaPort
                val enc = java.net.URLEncoder.encode(destMp4.absolutePath, "UTF-8")
                val mediaUrl = if (port > 0) "http://127.0.0.1:$port/media?path=$enc" else "file://${destMp4.absolutePath}"
                JSONObject().apply {
                    put("ok", true)
                    put("name", title)
                    put("path", destMp4.absolutePath)
                    put("file_uri", "file://${destMp4.absolutePath}")
                    put("media_url", mediaUrl)
                    put("size_mb", sizeMb)
                    put("duration_sec", durSec)
                    put("caption_count", capCount)
                }.toString()
            } catch (e: Exception) {
                JSONObject().apply { put("ok", false); put("error", e.message ?: "Failed to load imported video") }.toString()
            }
        }
    }
}
