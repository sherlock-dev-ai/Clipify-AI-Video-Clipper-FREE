package dev.sherlock.clipifyai

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.util.Log

/**
 * Minimal exported trampoline Activity (no WebView) for OAuth deep link:
 *   clipify://auth/callback?token=<JWT>
 *
 * Play Store Cross-App Scripting hardening:
 * - MainActivity remains android:exported="false".
 * - Validates scheme/host/path strictly and forwards only a regex-checked JWT
 *   token (or short error message) via explicit internal Intent extras.
 */
class AuthCallbackActivity : Activity() {

    companion object {
        private const val TAG = "ClipifyAuthCallback"
        private val TOKEN_REGEX = Regex("^[A-Za-z0-9._\\-]{12,2048}$")
        const val EXTRA_OAUTH_CODE = "clipify_oauth_code"
        const val EXTRA_OAUTH_ERROR = "clipify_oauth_error"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val uri = intent?.data
        val forward = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }

        if (uri != null &&
            "clipify".equals(uri.scheme, ignoreCase = true) &&
            "auth".equals(uri.host, ignoreCase = true) &&
            uri.path == "/callback"
        ) {
            val rawToken = (uri.getQueryParameter("token") ?: uri.getQueryParameter("code"))?.trim().orEmpty()
            val rawErr = (uri.getQueryParameter("error_description")
                ?: uri.getQueryParameter("error"))?.trim().orEmpty()

            if (rawToken.isNotEmpty() && TOKEN_REGEX.matches(rawToken)) {
                forward.putExtra(EXTRA_OAUTH_CODE, rawToken)
            } else if (rawErr.isNotEmpty()) {
                forward.putExtra(EXTRA_OAUTH_ERROR, rawErr.take(160))
            } else {
                Log.w(TAG, "OAuth callback missing valid token")
                forward.putExtra(EXTRA_OAUTH_ERROR, "Sign-in response was missing a token.")
            }
        } else {
            Log.w(TAG, "Ignored non-matching deep link URI")
        }

        try {
            startActivity(forward)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to hand OAuth callback to MainActivity: ${e.message}")
        }
        finish()
    }
}
