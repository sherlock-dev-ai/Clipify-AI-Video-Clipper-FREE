# Phase 0 Recon — Clipify AI Creator Studio

## Stack & Architecture
- **Backend:** Python `3.11.9`, Flask (`app.py`, ~10,160 lines, `ThreadedWSGIServer`) on port `5000`.
- **Blueprints / Services:**
  - `sludge_service.py` (`sludge_bp`) — dual-panel Sludge Clips
  - `stories_service.py` — Animated Stories (`animated-stories-kit-v3` integrated, Kokoro TTS + Pillow + FFmpeg)
  - `ai_video_service.py` (`ai_video_bp`) — AI Video Creation (isolated module at `/api/ai-video`)
  - `auto_clipping/` — Auto Clipping engine
  - `live/` — Live Studio
- **Frontend:** Vanilla HTML/CSS/JS Jinja templates (`templates/index.html`, `templates/live.html`, `templates/narrate.html`, `templates/uninstall.html`) + modular scripts under `static/`. No JS bundler (served directly by Flask).
- **Android / Mobile Wrapper:** Native Android app (`android/`, `applicationId: dev.sherlock.clipify`, `versionCode 4`, `versionName 6.0.51`) wrapping `android/app/src/main/assets/www/` with `MainActivity.kt` + `AndroidMediaProcessor.kt` + `android_bridge.js`.
- **Job Queue & Storage:** In-process `ThreadPoolExecutor` workers + JSON index files (`jobs/_stories/jobs.json`, `jobs/_ai_video/jobs.json`, `jobs/<project>/...`) + SQLite (`vip_accounts.db`, promote DB).
- **FFmpeg:** Bundled `L:\ClipifyAI\tools\ffmpeg\ffmpeg-9.0.1-essentials_build\bin\ffmpeg.exe` (`ffmpeg version 7.1-essentials_build-www.gyan.dev`).
- **yt-dlp:** `L:\ClipifyAI\yt-dlp.exe` + Python module `yt_dlp`.
- **Ollama:** Installed at `C:\Users\Dell\AppData\Local\Programs\Ollama\ollama.exe`. Models available locally: `qwen3:4b` (2.5 GB), `llava:7b` (4.7 GB).

## Root Causes Found in Recon
1. **W1 (Sidebar disappears in Live Studio):**
   - `templates/index.html` defines **14** hardcoded sidebar links (`VIP`, `Create`, `Narrate`, `Animated Stories`, `AI Video`, `Sludge Clips`, `Projects & Editor`, `Auto Clipping`, `Trending`, `Live Studio`, `Instant Clipping`, `Promote Clips`, `Storage`, `Models`).
   - `templates/live.html` and `templates/narrate.html` have **separate stale hardcoded sidebars** with only **10** links (missing `VIP`, `Animated Stories`, `AI Video`, `Sludge Clips`, `Promote Clips`, `Storage`, and still showing legacy `Projects`, `Editor`, `Beta`).
2. **W3 (Fake AI Video output — Image 3):**
   - `local-cinematic-ffmpeg` inside `ai_video_service.py` rendered a static procedural skyline/moon + scrolling text/rain via Pillow/FFmpeg. Must be removed completely per Rule 5 ("No fakes").
   - `CloudAgnesProvider` requires a real BYOK key on `https://api.rokoapi.com/v1/videos` (Image 5 showed HTTP 401 Invalid token when empty/invalid).
3. **W4 (Caption panel — Image 4):**
   - Animated Stories currently shows a minimal `<select>` dropdown for 4 fonts and raw `<input type="color">` pickers instead of Image 4's rich live-preview caption card grid + curated colour swatches + custom picker + presets.
4. **W5 (Backgrounds don't match script):**
   - `stories_service.py` only supports 6 places (`room`, `hall`, `street`, `forest`, `meadow`, `cave`), uses a single-step LLM prompt without structured `time_of_day` / `lighting` / `props` fields, lacks a script-to-scene visual matcher & variety validator, and has no outline/critique/repair pass.
5. **W6 (Mobile 60s blind clip bug):**
   - Let's inspect `AndroidMediaProcessor.kt` & `android_bridge.js` & `app.py` clip engine in detail during W6 to find the exact 60s/blind-cut root cause and unify mobile + desktop scoring & sentence/silence snapping.

## Hardware & Environment Check (2026-12-23)
- **GPU:** `NVIDIA RTX A3000 Laptop GPU` — **6144 MiB (6 GB VRAM)**, free `5989 MiB`, driver `596.86`.
- **PyTorch in `L:\tester\runtime`:** `torch 2.8.0+cpu`, **`cuda: False`**, `device: none` (CPU-only wheel!).
- **RAM:** `15.2 GB` total, **`0.63 GB` free** at recon time (heavy background apps running).
- **Disk Free:** `C:\` `35.06 GB`, `L:\` `27.45 GB`, `Z:\` `225.49 GB`.
- **Node:** `v24.19.0`. **Python:** `3.11.9`.
- **Installed AI/Media Packages:** `yt_dlp`, `faster_whisper 1.2.1`, `whisperx`, `transformers 4.57.6`, `huggingface_hub 0.36.2`, `safetensors 0.8.0`, `cv2 4.11.0`, `scenedetect 0.7.3`, `kokoro` (torch), `soundfile`, `PIL`, `numpy`, `dotenv`, `flask`, `pytest`.
- **Missing Packages:** `diffusers`, `accelerate`, `cryptography`, `keyring`, `librosa`, `imageio_ffmpeg`.

## Verified Hugging Face Repos (queried live via `HfApi.model_info`)
### Wan Family (Apache 2.0, ungated)
- `Wan-AI/Wan2.1-T2V-1.3B` — `17.57 GB` (raw) / `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` — `28.94 GB`
- `Wan-AI/Wan2.2-TI2V-5B` — `34.20 GB` / `Wan-AI/Wan2.2-TI2V-5B-Diffusers` — `34.20 GB`
- `QuantStack/Wan2.2-TI2V-5B-GGUF` — `45.43 GB` (multi-quant repo)
- `Wan-AI/Wan2.1-T2V-14B-Diffusers` — `80.41 GB`
- `Wan-AI/Wan2.1-I2V-14B-480P-Diffusers` — `90.10 GB`
- `Wan-AI/Wan2.1-I2V-14B-720P-Diffusers` — `90.10 GB`
- `Wan-AI/Wan2.2-T2V-A14B-Diffusers` — `126.20 GB`
- `Wan-AI/Wan2.2-I2V-A14B-Diffusers` — `126.20 GB`

### Agnes-AI Family (queried live on `huggingface.co/Agnes-AI`)
- `Agnes-AI/Agnes-Video-2.0-MoE` — `43.35 GB`, `apache-2.0`, ungated (far exceeds 6 GB VRAM)
- `Agnes-AI/Agnes-Video-H3-MoE` — `144.80 GB`, `license=other`, ungated (far exceeds 6 GB VRAM)
- Hosted API models (`agnes-video-2.5-flash`, `agnes-video-2.5`): cloud BYOK via `https://api.rokoapi.com/v1/videos` (not open-weight local downloads).

## Phone Setup (`adb`)
- `adb.exe` located at `Z:\LDPlayer\LDPlayer14\adb.exe` (not on default `PATH`).
- `adb devices -l` returned empty (`List of devices attached` — no phone or emulator currently attached over ADB). Will re-check during W8.

## Reference Images Studied (from conversation attachments)
- Image 1 (`media_1798035171127_d1864f18.png`): "2 tasks running" background task indicator.
- Image 2 (`media_1798035192598_ec0377c2.jpg`): Current `Projects & Editor` page with squeezed `_stories` card and `S...` chips; sidebar shows `GPU: RTX A3000`.
- Image 3 (`media_1798035339130_56b4b0f7.png`): Fake static AI Video output (`"flying monkey god"` over cone trees & moon) — must be removed.
- Image 4 (`media_1798035482853_d437c178.png`): Target caption design grid (`Dynamic Multi-Color (Viral Mix)`, `Viral Yellow Punch`, `Cyber Lime Green`, `Hormozi Bold White`, `TikTok Cyan Pop`, `Crimson Fire`, `Typewriter Retro`, `Neon Lavender`) — live styled preview cards!
- Image 5 (`media_1798036125830_a2373af1.jpg`): `Cloud (Agnes BYOK)` HTTP 401 Invalid token failure when API key is missing/invalid.

## Baseline Tests & Git Safety Net
- Git branch `final-upgrade` created at tag `pre-final-upgrade` (off `feature/cross-platform`, preserving all working tree edits untouched).
- Baseline pytest (`tests/test_ai_video_creation.py`, `tests/test_animated_stories_integration.py`, `tests/test_stories_v3.py`): **24 passed, 1 warning**.


## v7.0.0 Ultimate Release Recon (2026-12-23)
- **Branch:** `release-7.0.0` · **Tag:** `pre-7.0.0` (`d68d0522`)
- **Remote:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git`
- **Connected Android Device:** `MFSKAYPJCY95DI5T` — Xiaomi 15T Pro (`2506BPN68G`), Android `17`, SDK `37` (via `Z:\LDPlayer\LDPlayer14\adb.exe`).
- **Cloud DB (Supabase `ssfhnidbfelpzwnmmjvu.supabase.co`):**
  - `clipify_accounts`: `HTTP 200` (live & reachable)
  - `clipify_promoted_clips`: `HTTP 404` (needs `supabase/v7_schema.sql`)
  - `clipify_promoted_claims`: `HTTP 404` (needs `supabase/v7_schema.sql`)
  - `clipify_usage_events`: `HTTP 404` (needs `supabase/v7_schema.sql`)

### Carried-Over v6.0.50 Assets (Verified Local == GitHub Release)
| Asset | Bytes | SHA-256 |
| --- | --- | --- |
| `Clipify.1.0.0.BETA.ipa` (`L:\ClipifyAI\Clipify 1.0.0 BETA.ipa`) | `13,268,365` | `4406C70FCC69F30C08BCEAC6108AC93A7A76E67A911AC78D7E57D799A3E0AD62` |
| `Clipify.AI.mac.beta.0.01.dmg` (`L:\ClipifyAI\clipify MAC\dist\Clipify.AI.mac.beta.0.01.dmg`) | `275,575,514` | `990F88C442DBDBFE1EC9C1EAADE0019D5806F90D830074F8249C7A9AB741C6EE` |

### DO NOT TOUCH (Shared / Legacy Folders & Assets)
- `L:\ClipifyAI\website data\` (`index.html` SHA256 `A987A54C...`, `supabase_setup.sql` SHA256 `8D6EDC8B...`)
- `L:\ClipifyAI\playstore-assets\` (`playstore-icon-512.png` SHA256 `D6D26BB0...`)
- `L:\ClipifyAI\ClipifyAI\` (nested duplicate repo snapshot)
- `L:\ClipifyAI\clipify MAC\` (read-only carry-over `.dmg`)
- `L:\ClipifyAI\ios\` (read-only iOS archive)
- `L:\ClipifyAI\Clipify 1.0.0 BETA.ipa` (read-only carry-over `.ipa`)
- Legacy release files: `Clipify.AI.Setup.6.0.30.exe`, `Clipify.AI.v6.0.30.apk`, `Clipify.AI.v6.0.50.apk`, `update-v6.0.30.zip`, `update-v6.0.50.zip`
