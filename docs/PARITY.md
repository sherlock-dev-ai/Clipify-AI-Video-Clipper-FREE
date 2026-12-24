# Clipify AI 7 — Windows vs Android Parity Audit (`docs/PARITY.md`)

**Generated:** 2026-12-24 · **Branch:** `release-7`

## Root Cause: Why Mobile Looked Old
1. **Static, manually copied HTML snapshot:** Android loads a local bundled WebView (`android/app/src/main/assets/www/index.html`) — it does **not** render Flask Jinja2 templates (`templates/index.html` + `templates/_sidebar_nav.html`). Earlier edits updated `templates/` and *some* `static/*.js` files, leaving `android/app/src/main/assets/www/index.html` (`369,775` B) stale with old sidebar items, old Promotion `BETA` overlay/tag, missing **AI Video** section, missing **Projects Hub** 9:16 tiles, old **VIP** copy, and missing **Animated Stories** 2D/2.5D `BETA` + poster markup.
2. **Missing v7 static bundles in Android:** The following desktop `static/` assets were **completely absent** from `android/app/src/main/assets/www/static/`:

## Summary Counts (`static/` vs `android/app/src/main/assets/www/static/`)
- **Matching byte-for-byte:** 77
- **Missing from Android:** 0
- **Differing (out of sync):** 1

## HTML Feature & Copy Parity Matrix

| Feature / Marker | Windows (`templates/index.html` + `_sidebar_nav.html`) | Android (`assets/www/index.html`) | Status |
| --- | --- | --- | --- |
| Sidebar: AI Video (`#navAiVideoLink`) | `True` | `True` | MATCH |
| Section: AI Video (`#ai-video`) | `True` | `True` | MATCH |
| Projects Hub (9:16 tiles) | `True` | `True` | MATCH |
| Animated Stories 2D/2.5D BETA | `True` | `True` | MATCH |
| Story Example Poster (`story_example_poster.jpg`) | `True` | `True` | MATCH |
| Promote Clips (`BETA` overlay removed) | `True` | `True` | MATCH |
| `v7_features.js` wired | `True` | `True` | MATCH |
| Diamond `7` / `CREATOR STUDIO` header | `False` | `True` | DRIFT |
| Contains stale `v6.0.x` strings | `True` | `True` | STALE |

## Android WebView Loading & Caching (`MainActivity.kt`)
- `loadUrl(...)` calls: `['loadUrl(target)', 'loadUrl("file:///android_asset/www/index.html")', 'loadUrl(target)', 'loadUrl("file:///android_asset/www/live.html")', 'loadUrl("file:///android_asset/www/narrate.html")', 'loadUrl("file:///android_asset/www/index.html")', 'loadUrl("file:///android_asset/www/index.html#$target")', 'loadUrl("file:///android_asset/www/index.html")']`
- Cache / debug settings:
  - `WebView.setWebContentsDebuggingEnabled(true)`
  - `cacheMode = android.webkit.WebSettings.LOAD_DEFAULT`
  - `binding.webView.clearCache(true)`
  - `binding.webView.loadUrl("file:///android_asset/www/index.html")`
  - `val isLocalAsset = currentUrl.startsWith("file:///android_asset/www/")`
  - `"live" -> binding.webView.loadUrl("file:///android_asset/www/live.html")`
  - `"narrate" -> binding.webView.loadUrl("file:///android_asset/www/narrate.html")`
  - `"more" -> binding.webView.loadUrl("file:///android_asset/www/index.html")`
  - `else -> binding.webView.loadUrl("file:///android_asset/www/index.html#$target")`
  - `if (!currentUrl.startsWith("file:///android_asset/www/")) {`
  - `binding.webView.loadUrl("file:///android_asset/www/index.html")`
  - `binding.webView.clearCache(true)`

## Differing Files (`static/` vs Android)
| File | Desktop Size | Android Size | Desktop SHA | Android SHA |
| --- | ---: | ---: | --- | --- |
| `android_bridge.js` | 114,191 | 188,057 | `1b7ac49bc1b3` | `9433e4c54e0d` |

## Missing Files in Android
| File | Desktop Size | Desktop SHA |
| --- | ---: | --- |
