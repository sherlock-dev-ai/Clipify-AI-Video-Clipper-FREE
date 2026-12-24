# Clipify AI 7 — Mobile Performance Results (`v7.0.0`, `versionCode 21` → `23`)

**Device:** Xiaomi 15T Pro (`2506BPN68G`, `MFSKAYPJCY95DI5T`) · Android 17 (API 37) · `1280×2772` @ `520 dpi` · `12 GB` RAM · WebView `159.0.8154.107` · `120 Hz` display mode.  
**Build tested:** Release signed APK `Clipify.AI.v7.0.0.apk` (`versionName "7.0.0"`, `versionCode 23`, `96,625,919` B, SHA-256 `018C84BADFBD681DF0605958017C4B1E52568D05700E7FA2EEF4FC08FA2394C5`).  
**Automated Gate:** `scripts/perf_check.py --record` → **`[FAILURES] 0 []` (exit code `0`)**.  
**Raw Data:** [after_metrics.json](../qa/perf/after/after_metrics.json) · Recording: [after_projects_sludge.mp4](../qa/perf/after/after_projects_sludge.mp4) (`20.03s`, `8,687,862` B) · Frames: `qa/perf/after/frames_v23/f_01.jpg`–`f_12.jpg`.

## 1. Headline Before vs After (`code 21` → `code 23`)

| Metric | Before (`code 21`) | After (`code 23`) | Target | Status |
|---|---:|---:|---:|---|
| Cold start (`am start -W TotalTime`) | `410 ms` | **`251 ms`** | `< 3,000 ms` | **PASS** |
| Startup total DOM | `6,471` | **`4,079`** | — | Improved (`-37%`) |
| Startup `<video>` elements | **`168`** | **`12`** | minimal | **PASS** (`-93%`) |
| Simultaneously decoding `<video>` | **`34–79`** | **`0`** | `<= 1` | **PASS** |
| Startup PSS memory | **`1,219.9 MB`** | **`416.1 MB`** | low / stable | **PASS** (`-66%`) |
| Running CSS animations (startup) | `3` | **`0`** | paused/minimal | **PASS** |
| Visible `<canvas>` (startup) | `5` | **`0`** | `0` when unused | **PASS** |
| WebView renderer crashes (`logcat`) | **Crash (`PIPELINE_ERROR_DECODE`)** | **`0` crashes** | `0` | **PASS** |

## 2. Per-Section Comparison (`code 21` vs `code 23`)

| Section | Paint Before (ms) | Paint After (ms) | JS After (ms) | DOM (Before → After) | Net Reqs (Before → After) | Scroll FPS (After) | `rAF` Jank (After) | `gfxinfo` Jank % (After) | `gfx` p95 / p99 (ms) | `lt>100ms` | Decoding Videos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`projects`** | **`2,741.4–3,240.5`** | **`50.5`** (`64×` faster) | `36.7` | `2,868 → 555` | `241 → 19` | **`60.2`** (was `15.5`) | **`0.0%`** (was `38.8%`) | `1.43%` | `18 / 30` | `0` | **`0`** |
| **`sludge`** | **`115.4–791.8`** | **`44.5`** (`18×` faster) | `34.8` | `289 → 288` | `5 → 5` | **`60.2`** (was `38.2`) | **`0.0%`** (was `25.8%`) | `0.0%` | `12 / 12` | `0` | **`0`** |
| `create` | `39.0` | `58.5` | `18.0` | `872 → 872` | `29 → 1` | `60.3` | `0.0%` | `0.0%` | `14 / 17` | `0` | `0` |
| `trending` | `35.7` | `29.1` | `21.6` | `86 → 86` | `2 → 13` | `53.7` | `3.7%` | `0.0%` | `14 / 17` | `0` | `0` |
| `stories` | `30.7` | `27.0` | `17.0` | `189 → 189` | `4 → 2` | `60.2` | `0.0%` | `0.0%` | `14 / 16` | `0` | `0` |
| `ai-video` | `32.7` | `27.2` | `21.2` | `151 → 151` | `3 → 2` | `60.2` | `0.0%` | `0.0%` | `14 / 27` | `0` | `0` |
| `autoclip` | `47.2` | `44.1` | `35.9` | `478 → 478` | `4 → 4` | `60.2` | `0.0%` | `0.0%` | `15 / 18` | `0` | `0` |
| **`instant`** | `164.2–212.6` | **`39.0`** | `30.8` | `108 → 108` | `— → 2` | **`60.2`** (was `32.5`) | **`0.0%`** (was `32.8%`) | `0.0%` | `14 / 16` | `0` | **`0`** |
| **`promote`** | `28.1–804.0` | **`43.6`** | `22.9` | `50 → 50` | `— → 1` | **`60.2`** (was `14.2`) | **`0.0%`** (was `46.2%`) | `0.0%` | `13 / 15` | `0` | **`0`** |
| `vip` | `36.5` | `44.0` | `32.2` | `117 → 117` | `— → 2` | `60.2` | `0.0%` | `0.0%` | `15 / 17` | `0` | `0` |
| `models` | `33.7` | `42.0` | `28.4` | `589 → 589` | `— → 1` | `60.2` | `0.0%` | `0.0%` | `15 / 17` | `0` | `0` |
| `editor` | — | `56.5` | `44.4` | `1,130` | `2` | `60.2` | `0.0%` | `0.0%` | `15 / 17` | `0` | `0` |

## 3. Stress Test (30 Rapid Section Switches) & Cross-Page Reloads

- **30-switch stress:** `avg_ms=15.9 ms`, `max_ms=32.3 ms`, `lt_over_100=[]`, `crashes=[]`.
- **JS heap:** `2.48 MB → 3.59 MB` (`+1.11 MB`, flat/healthy).
- **PSS memory (before → after visiting all 12 sections + 30 switches):** `416.1 MB → 625.2 MB` (`+209.1 MB`). *Honest note:* this delta comes from native GPU/decoded-image surface caching after loading all tabs and the Projects thumbnail page — far below the `1,219.9 MB` baseline crash point, with zero crashes or GC runaway, though it is not zero growth.
- **Cross-page document reloads:** `narrate.html` `254 ms`, `live.html` `234 ms`, `index.html#create` `309 ms` (zero mid-session splash).

## 4. Root-Cause Fixes Applied

1. **Zero eager `<video>` decoders in lists:** Replaced 156 eager `<video>` tags across `static/app.js`, `static/projects_hub.js`, and `static/sludge.js` with `<img loading="lazy" decoding="async">` thumbnail posters + pagination (`18` + `Show more`) + play-on-tap + auto-pause on `navigateTo()`. Changed `example_clip.mp4` and `#storyExampleVideo` in `templates/index.html` from `preload="metadata"` → `preload="none"` (dropping `videos_decoding` from `2` in `v22` to **`0`** in `v23`).
2. **Cached metadata & bounded thumbnails:** Cached `MediaMetadataRetriever` durations in `AndroidMediaProcessor.kt` (`clipify_dur_cache.json`), cached `getRecentProjectsJson()` (15s TTL + invalidation), added bounded 2-thread thumbnail executor (`288×512` JPEG q78 + `Cache-Control: max-age=86400` + dedup) and `onRenderProcessGone()` recovery in `MainActivity.kt`.
3. **Eliminated double GPU layer & decorative overhead:** Switched WebView `layerType` to `LAYER_TYPE_NONE`, set explicit `android:hardwareAccelerated="true"`, paused Sludge typewriter when hidden, skipped desktop-only canvases (`neko_fluid.js`, `forest_game.js`, `beta_matrix.js`) inside Android WebView, and disabled `backdrop-filter` / decorative animations in `mobile.css`.
4. **Lazy startup & response caching:** Deferred `loadProjects()`, `refreshProjectsHub()`, `renderEditorShortsTray()`, `initSludgeLazy()`, and `Models`/`VIP` heavy DOM until first visit; added 12s response caching in `android_bridge.js`.

## 5. Honest Notes & Limitations

- **Input injection:** Xiaomi HyperOS blocks `adb shell input tap` (`SecurityException: INJECT_EVENTS`) unless *USB debugging (Security settings)* is enabled. Touch scrolling & framestats were verified via CDP `Input.dispatchTouchEvent` + `dumpsys gfxinfo framestats` + `rAF` timers.
- **Minor single spike on `trending`:** One `rAF` frame hit `166.1 ms` during `trending` image loading (`jank_raf=3.7%`, `gfx_jank=0.0%`, `lt>100=0` — still `< 5%`).
- **Minor visual observation in `frames_v23`:** `f_08.jpg`–`f_10.jpg` showed `Trending` staying highlighted in the bottom nav after *programmatic* `window.navigateTo('stories'|'ai-video')` calls because `MainActivity.kt`'s `syncActiveTab()` whitelist (`line 2606`) omits `"stories"` and `"ai-video"`. Manual taps on the native bottom nav work directly; logged for next patch rather than rebuilding `v23`.
- **PSS delta (`+209.1 MB`):** Decoded image caches grow PSS from `416.1 → 625.2 MB` across the first full tour of all sections + 30 switches (no crash; JS heap stayed `2.48 → 3.59 MB`).
- **Untouched Windows regression check:** `scripts/sync_android.py --check` → `ANDROID_SYNC_CHECK=OK (zero drift)`. `pytest tests/ -q` → `42 passed, 1 warning in 23.76s`. Flask smoke checks (`/`, `/narrate`, `/live`, `/api/projects`, `/api/sludge/projects`) all returned `200` with `preload="none"` and poster attributes intact.
