# Clipify AI 7 (`v7.0.0`) — Final Master QA, Fix Pass & Release Report

**Date:** 2026-12-24 · **QA Branch:** `final-qa-7.0.0` (tag `pre-final-qa-7.0.0` at `c9618718`; prior `release-7.0.0` `b53376fb` and `pre-7.0.0` `d68d0522` preserved untouched)  
**Android Device:** `MFSKAYPJCY95DI5T` — Xiaomi 15T Pro (`2506BPN68G`), Android `17` (API `37`), `1280×2772` @ `520 dpi`  
**Windows PC:** Windows 11, `15.2 GB` RAM, `NVIDIA RTX A3000 Laptop GPU` (`6144 MiB` VRAM, CPU-only `torch 2.8.0+cpu`), Ollama (`qwen3:4b`, `llava:7b`), FFmpeg `9.0.1`, Node `v24.19.0`, OpenJDK `17.0.21.1`  
**Rule followed:** Every row is strictly marked `PASS`, `PARTIAL`, or `BLOCKED` by real runtime evidence.

---

## 1. Feature & Real-Media Matrix (M1–M10)

| ID | Area | Windows | Android (`code 26`) | Status | Evidence & Honest Notes |
| --- | --- | --- | --- | --- | --- |
| **M1** | Sidebar & Brand Header | `SIDEBAR_PARITY_OK=True` across `/`, `/narrate`, `/live`; `Clipify AI 7` + `CREATOR STUDIO`; `overflowX=false` | `scrollW/innerW = 394/394`, `overflowX=false`; `syncActiveTab` fix verified on `stories` & `ai-video` | **PASS** | `qa/final/windows_audit.json`, `qa/final/baseline/win_1440_*.png`, `qa/final/after_v25/v25_stories.png`, `v25_ai-video.png`. Preserves latest sidebar order & badges (`NEW` on Stories, `BETA` on AI Video & Auto Clipping, `LIVE` on Trending, no `BETA` on Instant or Promote — see `DECISIONS.md`). All 9 `right>1440` DOM items verified to be closed off-canvas Clippy/Help drawers. |
| **M2** | Beta Unlock (`B3TA2027`) | `WRONGCODE→401`, `"  b3ta2027  "→200`, persists, `BETACLIPPY2027→200` | Auto Clipping lock preserved | **PASS** | Verified via Flask test client & Android CDP audit (`qa/final/android_audit/android_m1_m10.json`). |
| **M3** | Narrate | `30` voices (`Kokoro 82M + Windows SAPI`), `78` gameplay clips (`extra_clips_enabled=True`), `max="180"` | Bundled & synced (`zero drift`) | **PASS** | Fixed `60s → 180s` cap in `templates/narrate.html` & `app.py:2899,2944,2970` (`D-10`); `win_1440_narrate.png`. |
| **M4** | Animated Stories | `8` presets, `11` OFL/Apache-2.0 fonts, `16` locations, `5` moods, `2D` default + `2.5D BETA`, `story_example.mp4` (`720×1280`, `102.1s`, `8.06 MB`) | Bundled `story_example.mp4` + poster, `0` `ERR_FILE_NOT_FOUND` console errors | **PASS** | Visually inspected 4 rendered `720×1280` MP4 frames (`qa/final/stories_frames/*.jpg`) — distinct room/wardrobe/forest/window backgrounds, characters, and live spoken-word highlights. Fixed missing `story_example.mp4` in installer/zip (`D-05`) and `file://` font fetch errors (`D-11` + `animated_stories.js`). |
| **M5** | AI Video | `9` models listed; `/api/ai-video/jobs` refuses fake output (`400`, cites `RTX A3000 6 GB` + `torch 2.8.0+cpu`) | `My PC (Paired)` vs `Cloud (BYOK)` toggle, zero fakes | **PASS (Honest Gate)** | Hardware cannot execute local Wan 2.x diffusion (`torch 2.8.0+cpu`, `cuda: False`, `6 GB` VRAM). No silent static-image fallback. |
| **M6** | Trending (`LIVE`) & Real YouTube (`eyo9Bb9HAjc`) | `/api/trending/youtube?region=US` HTTP `200` (`11` gameplay + `1` live stream). `eyo9Bb9HAjc.mp4` (`901.2s`, `190.8 MB`) analyzed & rendered to `720×1280` MP4 (`0` black frames, `-14.7 dB` mean). OAuth routes (`youtube`/`instagram`/`tiktok`) + `direct_links` respond cleanly. | `180s` min/max selector verified live (`phone_create_180s.png`, `phone_sludge_180s.png`, `phone_instant_180s.png`) | **PARTIAL** | Variable highlight durations (`32s, 42s, 54s` for `20–60s`; `108s` for `90–150s`) and non-uniform scores (`43.66, 42.54, 42.24`). Note: `snapped=false` when run with `use_whisper=False`, and earlier `9MAuzlm2llc.mp4` check noted blind center-crop on wide 2-speaker podcasts. |
| **M7** | Projects & Editor | Category tiles, `overflowX=false`, lazy `9:16` thumbnails synced in `L:\ClipifyAI` & installer/zip | `394/394`, `decoding=0`, `60.2 fps`, `0.0%` rAF jank (`code 23`+) | **PASS** | `qa/final/baseline/win_1440_08_projects.png`, `qa/final/android_audit/mob_projects.png`. Note: separate pre-existing install at `Z:\Clipify Clipper` on port `5000` predates v7 fixes (`D-08`/`D-09`). |
| **M8** | Promote Clips & VIP Economy | Isolated DB test: `1`-coin cost (`2.0→1.0`), insufficient-coin `402` block, 7-day expiry filter, VIP 24h top pin, `15` claims allowed + `16th` blocked (`429`) | No `BETA` badge/blur; `overflowX=false` | **PASS** | Removed internal `supabase/v7_schema.sql` leak from UI (`D-06`); `mob_promote.png`, `win_1440_10_promote.png`. |
| **M9** | Roles, Cooldowns & Admin Panel | Normal `1/hr` (2nd blocked), Bug Hunter `10/hr` (11th blocked), VIP `∞` (`12/12`), Admin `/api/admin/user-role` `403` on non-admin & Android header/UA, `200` on `sherlock.fy` + Windows | Admin endpoint returns `403` on Android header/UA | **PASS** | Verified via isolated `v7_service` DB + Flask HTTP tests. |
| **M10** | Updater & Master Fix Files | Live `audit_master_files` vs `master_manifest.json`: **`117/117 healthy, 0 issues`**; mock missing/corrupted/outdated detected cleanly; `version.json` synced to live `patch_id=935615461` | Release `v7.0.0` updated; `0` crashes | **PASS** | Fixed false `"Update Available"` toast caused by stale `patch_id=932105051` (`D-05`). |

---

## 2. Defect Resolution Summary (`qa/final/DEFECTS.md`)

| ID | Fix Applied |
| --- | --- |
| **D-02** | Added `"stories"` and `"ai-video"` to `syncActiveTab()` whitelist in [MainActivity.kt](file:///L:/ClipifyAI/android/app/src/main/java/dev/sherlock/clipifyai/MainActivity.kt#L2608). |
| **D-05** | Added `static/story_example.mp4`, `static/sludge_examples/example_clip.mp4`, `tools/mcp_publish.py`, `auto_clipping/{engine,storage}.py` into `master_manifest.json`, `update-v7.0.0.zip` (`118` entries), and Windows installer payload; synced `version.json` to live `patch_id=935615461`. |
| **D-06** | Removed internal `supabase/v7_schema.sql` developer filename from user-facing messages in [v7_features.js](file:///L:/ClipifyAI/static/v7_features.js). |
| **D-10** | Raised Narrate duration slider & backend clamps from `60s` → **`180s`** in [narrate.html](file:///L:/ClipifyAI/templates/narrate.html#L198) and [app.py](file:///L:/ClipifyAI/app.py#L2899). |
| **D-11** | Guarded `/api/autoclip/console/stream` and `/api/stories/fonts/*` against `file://` / `AndroidBridge` in [auto_clip.js](file:///L:/ClipifyAI/static/auto_clip.js), [story_captions.js](file:///L:/ClipifyAI/static/story_captions.js), and [animated_stories.js](file:///L:/ClipifyAI/static/animated_stories.js) — bringing Android WebView to **`0` console errors, `0` failed requests, `0` page errors, `0` logcat errors**. |

---

## 3. Zero-Problems, Tests & Security Verification

- **Android Sync Guard:** `scripts/sync_android.py --check` → **`ANDROID_SYNC_CHECK=OK (zero drift)`**
- **Python Syntax (`py_compile`):** `app.py`, `main.py`, `sludge_service.py`, `highlight_engine.py`, `v7_service.py`, `tools/mcp_publish.py`, `auto_clipping/{engine,storage}.py` → **`PY_COMPILE_OK`**
- **JS Syntax (`node --check`):** All 10 modified/core scripts incl. `android_bridge.js` & `animated_stories.js` → **`NODE_CHECK_OK`**
- **Installer UI Contract:** `node build/installer_app/tools/test_custom_ui_contract.js` → **`PASS`**
- **Test Suite:** `pytest tests/ -q` → **`42 passed, 0 failed, 1 warning`** (`9.57s`, unrelated `pynvml` FutureWarning)
- **Android Build:** `gradlew assembleRelease bundleRelease --no-daemon` → **`BUILD SUCCESSFUL`** (`0` errors, `jar verified.`)
- **Android Live Device (`versionCode 26`):** `qa/final/after_v26/v26_verify.json` → `console_errors: []`, `failed_requests: []`, `page_errors: []`, `logcat_errors: []`
- **Windows Installer Build:** `npm.cmd run dist` (`electron-builder`) → **exit `0`** (signed with `signtool.exe`)
- **DO NOT TOUCH Checksums:** All 5 legacy/shared files verified **`MATCH=True`** (`website data/index.html`, `supabase_setup.sql`, `playstore-icon-512.png`, `Clipify 1.0.0 BETA.ipa`, `Clipify.AI.mac.beta.0.01.dmg`)
- **Secret Scan:** **`SECRET_SCAN_HITS=[]`** across all modified files
- **Known External IDE Notice (`D-04`):** VS Code Java Language Server references a stale temp init script (`AppData\Local\Temp\db3b08fc...gradle`) outside the repo; our actual Gradle release builds succeed with `0` errors. Clear in IDE with `Ctrl+Shift+P → Java: Clean Java Language Server Workspace`.

---

## 4. Final Live GitHub Release `v7.0.0` Artifacts (`ALL_6_DIGESTS_MATCH=True`)

Release URL: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v7.0.0` (8 screenshots embedded inline in Markdown body, 0 PNG download attachments).

| Asset | Local Path | Bytes | SHA-256 | Live GitHub Match |
| --- | --- | ---: | --- | --- |
| `Clipify.AI.Setup.7.0.0.exe` | [Clipify.AI.Setup.7.0.0.exe](file:///L:/ClipifyAI/Clipify.AI.Setup.7.0.0.exe) | `355,448,723` | `F94C11A9618A77AAF0FFAA22A4B14C7DFA03EAF19A5BDB75410F5A99EFA16141` | `match=True` (`id=935728795`) |
| `update-v7.0.0.zip` | [update-v7.0.0.zip](file:///L:/ClipifyAI/update-v7.0.0.zip) | `19,733,590` | `3155F97651725E68E4D75129AED5F13A0B3A36460715E039C57EA172996169F3` | `match=True` (`id=935615461`) |
| `Clipify.AI.v7.0.0.apk` (`code 26`) | [Clipify.AI.v7.0.0.apk](file:///L:/ClipifyAI/Clipify.AI.v7.0.0.apk) | `96,626,347` | `8C94AB628F5B3058B15E91690095068336DB94488AA5F1346D95C9668EB452D0` | `match=True` (`id=935623459`) |
| `Clipify.1.0.0.BETA.ipa` (carry-over) | [Clipify 1.0.0 BETA.ipa](file:///L:/ClipifyAI/Clipify%201.0.0%20BETA.ipa) | `13,268,365` | `4406C70FCC69F30C08BCEAC6108AC93A7A76E67A911AC78D7E57D799A3E0AD62` | `match=True` (`id=930178365`) |
| `Clipify.AI.mac.beta.0.01.dmg` (carry-over) | [Clipify.AI.mac.beta.0.01.dmg](file:///L:/ClipifyAI/clipify%20MAC/dist/Clipify.AI.mac.beta.0.01.dmg) | `275,575,514` | `990F88C442DBDBFE1EC9C1EAADE0019D5806F90D830074F8249C7A9AB741C6EE` | `match=True` (`id=930196549`) |
| `SHA256SUMS.txt` | [SHA256SUMS.txt](file:///L:/ClipifyAI/SHA256SUMS.txt) | `454` | `3EE7548680270AB17C765B98AF50E32124421D28F8F5D5F4CE27101C619AFA1F` | `match=True` (`id=935652620`) |
| `Clipify.AI.v7.0.0.aab` (`code 26`, local Play Store bundle) | [Clipify.AI.v7.0.0.aab](file:///L:/ClipifyAI/Clipify.AI.v7.0.0.aab) | `65,359,589` | `B13FBCDB92633DE9A51669B14A72FE626674B663303D1BE6C6EF03BDDFA9D5DD` | Local signed bundle |

---

## 5. Remaining Manual / Hardware Notes
1. **Local AI Video:** Requires a CUDA PyTorch runtime + >6 GB VRAM GPU (this PC has RTX A3000 6 GB with CPU-only PyTorch). Use **Remote GPU** or **Cloud (BYOK)** for real diffusion output.
2. **Pre-existing `Z:\Clipify Clipper` install (`D-08`/`D-09`):** Port `5000` is serving an older installed copy on `Z:`; install the newly published `Clipify.AI.Setup.7.0.0.exe` (or apply `update-v7.0.0.zip`) to upgrade it in place.
3. **IDE stale Gradle temp script (`D-04`):** Run `Java: Clean Java Language Server Workspace` in VS Code/Antigravity to clear the single temp-script diagnostic.
4. **Podcast framing / Whisper sentence snapping:** Run clipping with Whisper enabled for exact sentence-end snapping, and use smart speaker-tracking / split-screen on wide 2-speaker podcasts.
5. **Cloud DB schema:** Apply `supabase/v7_schema.sql` in Supabase if cross-device cloud Promote Clips / role sync tables aren't yet created.
