# Clipify AI 7 (`v7.0.0`) — Final Report

**Date:** 2026-12-24 · **Branch:** `perf-mobile-instant` · **Android:** `versionName "7.0.0"`, `versionCode 23` (`dev.sherlock.clipify`)  
**Rule followed:** Every item is marked `PASS`, `PARTIAL`, or `BLOCKED` strictly by actual evidence.

## 1. Mobile Performance Verification (`code 21` → `code 23`, Real Xiaomi 15T Pro)

Full table and root causes: [docs/PERF_BASELINE.md](docs/PERF_BASELINE.md), [docs/PERF_ROOT_CAUSES.md](docs/PERF_ROOT_CAUSES.md), [docs/PERF_RESULTS.md](docs/PERF_RESULTS.md).

| Metric | Before (`code 21`) | After (`code 23`) | Target | Status |
|---|---:|---:|---:|---|
| Cold start (`am start -W TotalTime`) | `410 ms` | **`251 ms`** | `< 3,000 ms` | **PASS** |
| Startup `<video>` tags / decoding | `168` / **`34–79`** | **`12` / `0`** | `<= 1` decoding | **PASS** |
| Startup PSS memory | **`1,219.9 MB`** | **`416.1 MB`** | low & stable | **PASS** |
| `projects` paint / FPS / `rAF` jank | **`3,240.5 ms`** / `15.5` / `38.8%` | **`50.5 ms` / `60.2` / `0.0%`** | `<150 ms` / `<5%` | **PASS** |
| `sludge` paint / FPS / `rAF` jank | **`791.8 ms`** / `38.2` / `25.8%` | **`44.5 ms` / `60.2` / `0.0%`** | `<150 ms` / `<5%` | **PASS** |
| All 12 sections (`paint` / `dom` / `lt>100` / `dec`) | spikes to `3.24s`, `2,868` dom, crashes | **`27.0–58.5 ms` / `50–1,130` / `0` / `0`** | all pass | **PASS** |
| 30-switch stress (`avg` / `max` / `lt>100` / `crashes`) | crashed | **`15.9 ms` / `32.3 ms` / `0` / `0`** | stable | **PASS** |
| 30-switch PSS delta (`heap` delta) | crashed | **`+209.1 MB`** (`416.1→625.2 MB`) / `+1.11 MB` | no growth | **PARTIAL** (cached decoded image surfaces; 0 crashes) |

Automated gate: `scripts/perf_check.py --record` → **`[FAILURES] 0 []` (exit `0`)**.  
Visual recording inspected: `qa/perf/after/after_projects_sludge.mp4` (`20.03s`, `8,687,862` B) and `qa/perf/after/frames_v23/f_01.jpg`–`f_12.jpg`.

## 2. Feature & Parity Status

| Feature / Area | Windows | Android (`code 23`) | Evidence / Honest Notes |
| --- | --- | --- | --- |
| Phone Connection (`platform-tools` only) | — | **PASS** | `MFSKAYPJCY95DI5T`, Android 17 (API 37), `1280×2772`, `520 dpi` |
| Sync Guard & `pytest` | **PASS** | **PASS** | `sync_android.py --check` (`zero drift`); `pytest` (`42 passed, 0 failed, 1 warning`) |
| 9 Android v17 Fixes & Zero Mid-Session Splash | — | **PASS** | `ModelDownloadService.kt`, live `/api/models`, download/delete, Top 10 VIP Cloud Models, App Icon & Theme Editor, persistent `"Later"`, zero repeat splash |
| TikTok Auto Clipping Fix | **PASS** | **PASS** | `oauth_ready` + `direct_links` fixed on Windows & Android (outbound `urllib` to `www.tiktok.com` timed out on this PC network) |
| Projects Hub & Sludge Clips | **PASS** | **PASS** | Real `9:16` `<img>` thumbnails, pagination (`18` + `Show more`), play-on-tap, `0` eager decoders |
| Animated Stories / AI Video / VIP / Promote | **PASS** | **PASS (UI/Gate)** | `2D` default + `2.5D BETA` badge, `preload="none"` + posters, Promote unlocked (no `BETA`). Hardware note: laptop lacks CUDA VRAM for local Wan 2.x. |
| Windows Flask Smoke Check | **PASS** | — | `/`, `/narrate`, `/live`, `/api/projects`, `/api/sludge/projects` all HTTP `200` |
| Highlight Clipping (`9MAuzlm2llc.mp4`) | **PARTIAL** | **PARTIAL** | Earlier run rendered 6 MP4s; blind center-crop misses left/right speakers on wide 2-speaker podcasts. |
| Bottom-nav programmatic sync | — | **NOTE** | `MainActivity.kt:2606` `syncActiveTab()` omits `"stories"` and `"ai-video"` on programmatic `navigateTo()` (native taps unaffected). |
| HyperOS `INJECT_EVENTS` | — | **NOTE** | `adb shell input tap` blocked by HyperOS without *USB debugging (Security settings)*; CDP `Input.dispatchTouchEvent` verified scrolling/framestats. |
| Discord Announcement | **PASS** | — | Existing message `1585405225156616202` kept untouched (no duplicate post). |

## 3. Release Artifacts & Checksums (`v7.0.0`)

| Asset | Size (bytes) | SHA-256 |
| --- | ---: | --- |
| `Clipify.AI.Setup.7.0.0.exe` | `347,514,418` | `65D3CE0FCC2C6E6F19AC23A2199E7C949FD4261BBC71C9ECA72CC08022E3DA03` |
| `update-v7.0.0.zip` | `4,493,016` | `CC127F0D8C738111AC63CEFEB20DF361AA00F376F5316BD9306A15FE8FB961C8` |
| `Clipify.AI.v7.0.0.apk` (`code 23`) | `96,625,919` | `018C84BADFBD681DF0605958017C4B1E52568D05700E7FA2EEF4FC08FA2394C5` |
| `Clipify.AI.v7.0.0.aab` (`code 23`) | `65,359,494` | `6C13ACDDF43248F91BD6CE449928EE67C0C0E3F04C7244567D13AEE6C07D48DE` (Play Store local bundle) |
| `Clipify.1.0.0.BETA.ipa` | `13,268,365` | `4406C70FCC69F30C08BCEAC6108AC93A7A76E67A911AC78D7E57D799A3E0AD62` |
| `Clipify.AI.mac.beta.0.01.dmg` | `275,575,514` | `990F88C442DBDBFE1EC9C1EAADE0019D5806F90D830074F8249C7A9AB741C6EE` |
