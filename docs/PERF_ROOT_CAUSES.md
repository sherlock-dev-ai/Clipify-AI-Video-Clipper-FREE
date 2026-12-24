# Clipify AI 7 — Confirmed Performance Root Causes

Every root cause below is proven by live measurements taken on the physical **Xiaomi 15T Pro (`versionCode 21`)** and exact source locations.

## RC1 — CRITICAL: 156 `<video>` Elements in Projects / Editor Tray -> 79 Simultaneous Decoders, 1.22 GB PSS, 3.24s Paint, and Renderer Crash
- **Proof:** `qa/perf/before/video_source_audit.json` reports:
  - `projects :: project-thumb [preload=metadata]`: **78** `<video>` tags
  - `projects :: card-video-thumb [preload=none]`: **78** `<video>` tags
  - Total `<video>` elements at startup: **168**, with **34–79 decoding simultaneously (`readyState >= 2`)**.
  - Process PSS hits **`1,219.9 MB`**; `logcat` emits `PipelineStatus::PIPELINE_ERROR_DECODE` followed by Crashpad renderer termination.
  - `projects` paint spikes to **`3,240.5 ms`**, DOM hits **`2,868`** nodes, `241` network requests fire, scroll drops to **`15.5 fps` / `38.8%` jank**.
- **Exact locations:**
  - `static/app.js:3457–3459` (`loadProjects()` creates `<video preload="metadata" src="...#t=0.5">` even though every Android clip already has `x.thumbUrl` JPEG!)
  - `static/app.js:6425` (`renderEditorShortsTray()` creates `<video class="card-video-thumb" src="...#t=0.5">` with no `<img>` poster thumbnail!)
  - `static/projects_hub.js:232, 284` (`renderHub()` promotes tile videos to `preload="metadata"` and renders `<video preload="metadata">` on every filtered row!)
  - `static/app.js:68` (`.dl-preview-vid` uses `preload="auto"`)
- **Fix:** Always render lightweight `<img loading="lazy" decoding="async">` thumbnails from `thumbUrl` (288×512 cached JPEGs on Android) in `loadProjects()`, `renderEditorShortsTray()`, and `projects_hub.js`. Never create `<video>` tags in lists/grids; only mount/play a single `<video>` when the user taps Preview/Play. Paginate/batch `loadProjects()` (20 rows initially + "Show more") so DOM stays well under 1,500 nodes. Pause any active `<video>` automatically when switching sections.

## RC2 — CRITICAL: Synchronous `MediaMetadataRetriever` Loop on 78 MP4 Files Inside JS Bridge Thread
- **Proof:** Opening `projects` triggers `/api/projects` **3 times** (`loadProjects()`, `refreshProjectsHub()`, `renderEditorShortsTray()`), plus `/api/sludge/projects` calls it too! Each call invokes `AndroidBridge.getRecentProjectsJson()` → `AndroidMediaProcessor.getRecentClips()`, which opens `MediaMetadataRetriever` **synchronously on all 78 MP4 files** (`3 × 78 = 234+` synchronous metadata reads on the WebView JS thread!).
- **Exact locations:**
  - `android/app/src/main/java/dev/sherlock/clipifyai/media/AndroidMediaProcessor.kt:131–150`
  - `android/app/src/main/java/dev/sherlock/clipifyai/MainActivity.kt:2835`
  - `android/app/src/main/assets/www/static/android_bridge.js:971, 1858`
- **Fix:** Cache clip metadata (`name|size|lastModified -> durationSec`) in memory + persistent JSON (`clipify_dur_cache.json`) inside `AndroidMediaProcessor.kt`, and cache the serialized `getRecentProjectsJson()` response with a 15-second TTL (invalidated immediately on render/delete/import). Also add a short-TTL JS response cache in `android_bridge.js` for `/api/projects` and `/api/sludge/projects`.

## RC3 — HIGH: Unbounded Thread Pool & Oversized Thumbnails on Local Media Server
- **Proof:** When 241 requests hit `localMediaServer` (`MainActivity.kt:676`), `apiExecutor = Executors.newCachedThreadPool()` spawns unbounded threads running simultaneous `MediaMetadataRetriever.getScaledFrameAtTime(..., 480, 854)` calls, spiking CPU & RAM to 1.22 GB.
- **Exact location:** `MainActivity.kt:66, 676, 772–806`
- **Fix:** Route thumbnail generation through a dedicated bounded executor (`Executors.newFixedThreadPool(2)`), generate appropriately sized `288×512` JPEG q=`78` cached thumbnails (with `Cache-Control: public, max-age=86400`), and deduplicate concurrent thumbnail requests for the same path.

## RC4 — HIGH: Double GPU Compositing Layer on Android WebView + Unthrottled Decorative Animations / Canvas
- **Proof:** `MainActivity.kt:283` calls `binding.webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)` (forcing a duplicate full-screen GPU texture above Chromium's compositor). `startup_audit` also shows `3` running CSS animations (`buttonShine`, `clippyHelpPopGlow`, `clippyBadgePulse`) and `5` visible `<canvas>` elements (`sidebar-forest-game` 880×270). `sludge.js:820` runs an unconditional `setInterval(..., 95)` typewriter loop even when Sludge is hidden!
- **Exact locations:**
  - `MainActivity.kt:283` (remove redundant `setLayerType(LAYER_TYPE_HARDWARE, null)` -> `LAYER_TYPE_NONE` default hardware accelerated compositor)
  - `static/sludge.js:820` (pause typewriter interval when `#sludge` is hidden or `document.hidden`)
  - `static/neko_fluid.js:276`, `static/beta_matrix.js:228` (skip canvas allocation/RAF loops completely on Android/touch-only)
  - `mobile.css` (pause `buttonShine`, `clippyHelpPopGlow`, `clippyBadgePulse`, and give `.bottom-nav` clean compositor isolation)

## RC5 — HIGH: Repeated Eager Initialization & Unnecessary Work on Navigation (`sludge`, `instant`, `promote`, `projects`)
- **Proof:** `sludge` took `105.7–619.2 ms`, `instant` `73.7–175.7 ms`, `promote` `14.6–394.1 ms` due to synchronous `callApi` / repeated `loadProjects()` / `renderEditorShortsTray()` / `refreshProjectsHub()` / `loadSludgeProjects()` calls at startup (`app.js:3975`, `projects_hub.js:370`, `sludge.js:841`) and re-running heavy DOM rebuilds on every visit instead of stale-while-revalidate caching.
- **Exact locations:**
  - `static/app.js:3745–3770` (`navigateTo` runs `loadProjects()` + `refreshProjectsHub()` + `renderEditorShortsTray()` simultaneously every tap!)
  - `static/app.js:3975` (eager `loadProjects()` on app launch before user visits Projects)
  - `static/projects_hub.js:370` (eager `refreshProjectsHub()` on `DOMContentLoaded` before user visits Projects)
  - `static/sludge.js:841` (eager `loadSludgeProjects()` on `DOMContentLoaded`)
  - `android/app/src/main/assets/www/index.html:32–55` (synchronous `window.AndroidBridge.callApi` fallback)
- **Fix:** Defer `loadProjects()`, `refreshProjectsHub()`, `renderEditorShortsTray()`, and `loadSludgeProjects()` until their section is first visited (keeping an instant stale-while-revalidate cache after first load so revisits render in `< 30 ms`!). Pause all `<video>` elements when navigating away from any section.

## RC6 — MEDIUM: Full-Document Reloads for `narrate.html` and `live.html` + 26 Synchronous Script Tags
- **Proof:** `audit_bundle.py` shows `index.html` parses `1.20 MB` JS + `360 KB` CSS synchronously, and `live.html` / `narrate.html` trigger full page reloads re-parsing `567–628 KB` JS (including unused desktop scripts `forest_game.js`, `neko_fluid.js`, `tour.js`).
- **Fix:** Add `defer` cleanly to non-critical scripts where load order is safe (keeping strict execution order!), and skip initializing desktop-only modules (`forest_game.js`, `neko_fluid.js`, `beta_matrix.js`) inside Android WebView!
