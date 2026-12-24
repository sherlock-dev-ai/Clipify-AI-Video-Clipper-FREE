# Clipify AI 7 — Mobile Performance Baseline (`v7.0.0`, `versionCode 21`)

**Device:** Xiaomi 15T Pro (`2506BPN68G`) · Android 17 (API 37) · `1280×2772` @ `520 dpi` · `12 GB` RAM · WebView `com.google.android.webview` `159.0.8154.107` · Active display mode: `120 Hz` (modes: 60/90/120/144 Hz).
**Loading mode:** Local bundled assets (`file:///android_asset/www/index.html`, `27.7 MB` total `www/`, `1.20 MB` unminified JS across `26` synchronous `<script>` tags + `360 KB` CSS across `15` stylesheets). API calls are intercepted by `android_bridge.js` (some synchronous IPC to `AndroidBridge`). `live.html` (`628 KB` JS + `238 KB` CSS) and `narrate.html` (`567 KB` JS + `212 KB` CSS) perform full WebView document reloads.
**Note on input tool:** Xiaomi HyperOS blocks `adb shell input tap` (`SecurityException: INJECT_EVENTS` unless "USB debugging (Security settings)" is enabled). Scroll/touch measurements were taken on the real device via CDP `Input.dispatchTouchEvent` + `dumpsys gfxinfo framestats` + `rAF` frame timers + `dumpsys meminfo` + `logcat`.

## Baseline Measurements (Real Physical Phone, Release APK `code 21`)

| Metric | Value | Target | Status |
|---|---|---|---|
| Cold start (`am start -W TotalTime`) | `410 ms` (native activity launch) | `< 3,000 ms` | PASS (native activity) |
| Total DOM nodes on startup | `6,471` | `< 1,500` per section | FAIL (total) |
| Total `<video>` elements at startup | **`168`** (`78` `project-thumb` + `78` `card-video-thumb` + `12` others) | minimal | **CRITICAL FAIL** |
| Simultaneously decoding `<video>` (`readyState >= 2`) | **`34–79`** (triggers `PIPELINE_ERROR_DECODE`!) | `<= 1` | **CRITICAL FAIL** |
| Process PSS Memory (startup, before stress) | **`1,219.9 MB`** (`1.22 GB`!) | stable, low | **CRITICAL FAIL** |
| JS Heap Used | `2.70 MB` | stable | OK (memory is native MediaCodec/GPU!) |
| Running CSS animations | `3` (`buttonShine`, `clippyHelpPopGlow`, `clippyBadgePulse`) | paused/minimal | Minor |
| Visible `<canvas>` elements on startup | `5` (incl. hidden `sidebar-forest-game` `880×270`) | `0` when unused | FAIL |

### Per-Section Baseline (`qa/perf/before/`)

| Section | Sync JS (ms) | Paint (ms) | Section DOM | Net Reqs | Scroll FPS (`rAF`) | Jank (`rAF`) | `gfxinfo` Jank % | Decoding Videos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `create` | `20.9` | `39.0` | `872` | `29` | `57.8` | `1.6%` | `0.34%` | `59` |
| `trending` | `25.6` | `35.7` | `86` | `2` | `60.2` | `0.0%` | `0.0%` | `79` |
| `sludge` | **`105.7–619.2`** | **`115.4–791.8`** | `289` | `5` | `38.2–60.2` | **`0.0–25.8%`** | `0.0–1.36%` | `79` |
| `stories` | `18.3` | `30.7` | `189` | `4` | `59.9` | `0.5%` | `0.0%` | `79` |
| `ai-video` | `25.0` | `32.7` | `151` | `3` | `60.2` | `0.0%` | `0.0%` | `79` |
| `autoclip` | `32.9` | `47.2` | `478` | `4` | `60.2` | `0.0%` | `0.0%` | `79` |
| **`projects`** | **`98.3–102.5`** | **`2,741.4–3,240.5`** | **`2,868`** | **`241`** | **`15.5–43.9`** | **`15.0–38.8%`** | `0.0%` | **`79`** |
| `instant` | **`73.7–175.7`** | **`164.2–212.6`** | `108` | — | `32.5` | **`32.8%`** | `0.0%` | `79` |
| `promote` | **`14.6–394.1`** | **`28.1–804.0`** | `50` | — | `14.2` | **`46.2%`** | `0.0%` | `79` |
| `vip` | `19.5` | `36.5` | `117` | — | — | — | — | — |
| `models` | `22.5` | `33.7` | `589` | — | — | — | — | — |

### Renderer Crash Proof (`logcat`)
- In both `baseline_perf.py` and `baseline_part2.py`, after visiting `projects` (78 real videos in `Movies/ClipifyAI`), Android WebView logged:
  - `WARNING:media/renderers/video_renderer_impl.cc:623 PipelineStatus::PIPELINE_ERROR_DECODE`
  - Crashpad dump -> `VM exiting` / `TargetClosedError` / `Execution context was destroyed`!
- Artifacts saved in `qa/perf/before/`:
  - `video_source_audit.json`
  - `remaining_sections.json`
  - `baseline_projects_sludge.mp4` (`280,745` B)
