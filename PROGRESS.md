# Clipify AI 7 — Master Checklist (`v7.0.0`)

Last updated: 2026-12-24 21:20 IST · Branch: `perf-mobile-instant` · Android: `versionName "7.0.0"`, `versionCode 23`

- [x] **Mobile Performance Optimization (`PASS` — `0` gate failures on `versionCode 23`):**
  - Baseline measured on real Xiaomi 15T Pro (`code 21`): [docs/PERF_BASELINE.md](docs/PERF_BASELINE.md), [docs/PERF_ROOT_CAUSES.md](docs/PERF_ROOT_CAUSES.md).
  - Final verified results (`code 23`): [docs/PERF_RESULTS.md](docs/PERF_RESULTS.md) — `cold_start=251 ms`, `projects paint 3,240.5 -> 50.5 ms` (`60.2 fps`, `0.0%` rAF jank), `sludge paint 791.8 -> 44.5 ms` (`60.2 fps`, `0.0%` rAF jank), `videos_decoding 34–79 -> 0`, `startup PSS 1,219.9 -> 416.1 MB`, `lt>100=0` across all 12 sections, `0` crashes, `stress_30 avg=15.9 ms / max=32.3 ms`.
  - Visual proof inspected: `qa/perf/after/after_projects_sludge.mp4` (`20.03s`, `8,687,862` B) & `qa/perf/after/frames_v23/f_01.jpg`–`f_12.jpg`.
- [x] **9 Android v17 Fixes & Zero Mid-Session Splash (`PASS`):** Live Ollama/local `/api/models`, model download/delete, Top 10 VIP Cloud Models, mobile VIP App Icon/Theme Editor, low-end mode, persistent `"Later"`, `ModelDownloadService.kt`, `hasSessionBooted()` zero-delay repeat launches.
- [x] **TikTok Auto Clipping Fix (`PASS`):** Fixed `oauth_ready` / `account_name` in `tools/mcp_publish.py`, `direct_links` in `auto_clipping/storage.py` & `engine.py`, `publish_tiktok` in `app.py`, Android bridge OAuth/state handlers, and `file:///` callback URL fix. Verified visually on Windows & Android (outbound `urllib` to `www.tiktok.com` timed out on this PC network).
- [x] **Sync Guard & Tests (`PASS`):** `scripts/sync_android.py --check` (`ANDROID_SYNC_CHECK=OK (zero drift)`), `pytest tests/ -q` (`42 passed, 0 failed, 1 warning`).
- [x] **Windows Smoke Check (`PASS`):** `/`, `/narrate`, `/live`, `/api/projects`, `/api/sludge/projects` all HTTP `200`; `example_clip.mp4` & `#storyExampleVideo` verified `preload="none"` with posters.
- [x] **GitHub Release `v7.0.0` Asset Upload (`PASS`):** Uploaded final `Clipify.AI.v7.0.0.apk` (`code 23`, `96,625,919` B), `update-v7.0.0.zip` (`4,493,016` B), and `SHA256SUMS.txt` (`454` B) — **all 6 live asset digests verified `match=True`** via GitHub API (no new Discord post).
- [x] **Clean Commit on `perf-mobile-instant` (`DONE`):** Committed scoped performance, sync, docs, and TikTok fix files cleanly (no secrets or unrelated deletions).
- [ ] **Previously Tracked Partial Items (Unchanged):**
  - Windows `9MAuzlm2llc.mp4` podcast center-crop limitation (documented in `FINAL_REPORT.md`).
  - Minor `syncActiveTab()` whitelist in `MainActivity.kt:2606` omits `"stories"` and `"ai-video"` on programmatic `navigateTo()`.
  - `pss_delta_mb=+209.1 MB` across 30 switches from decoded image caching (`416.1 -> 625.2 MB`, `0` crashes).
  - HyperOS blocks `adb shell input tap` (`INJECT_EVENTS`); CDP touch injection used instead.
