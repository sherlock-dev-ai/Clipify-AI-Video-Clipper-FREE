# Clipify AI — Deployment & Operations Guide

## 1. Requirements
- **OS**: Windows 10/11 (x64) recommended (Windows DPAPI encrypts Hugging Face tokens at rest; Linux/macOS fallback uses `0o600` file permissions).
- **Python**: `3.11.x` (repo runtime: `L:\tester\runtime\Scripts\python.exe`).
- **Node.js**: `18+` (verified on `v24.19.0`; also enables `yt-dlp --js-runtimes node` for YouTube extraction).
- **FFmpeg / FFprobe**: bundled under `tools/ffmpeg/ffmpeg-9.0.1-essentials_build/bin/` or on `PATH`.
- **Ollama (local LLM)**: optional but recommended (`qwen3:4b` for story scripts, shot-list planning, and highlight hook scoring; `think=False` is passed automatically).
- **Disk Space**:
  - App + dependencies: ~2–4 GB.
  - Optional AI video model weights (`CLIPIFY_MODELS_DIR`, defaults to `Z:\ClipifyAI_Models`): 29 GB (`Wan2.1-T2V-1.3B-Diffusers`) to 145 GB (`Agnes-Video-H3-MoE`).
- **GPU / VRAM (for local AI video diffusion only)**:
  - **Core features (Clips, Sludge, Narration, Animated Stories, Editor)**: run on CPU or any GPU.
  - **Local Wan / Agnes Video Generation**: requires NVIDIA CUDA-enabled PyTorch (`torch` with CUDA, NOT `+cpu`) + `diffusers` + `accelerate`:
    - `Wan-AI/Wan2.1-T2V-1.3B-Diffusers`: ~8–12 GB VRAM recommended (28.9 GB disk)
    - `Wan-AI/Wan2.2-TI2V-5B-Diffusers`: ~16–24 GB VRAM (34.2 GB disk)
    - `Wan-AI/Wan2.1-T2V-14B-Diffusers` / `I2V-14B-*`: ~40–80 GB VRAM (80–90 GB disk)
    - `Agnes-AI/Agnes-Video-2.0-MoE`: multi-GPU / server VRAM (43.4 GB disk)
    - On machines without CUDA or with <=6 GB VRAM, use Cloud Agnes BYOK or set `CLIPIFY_REMOTE_GPU_URL`.

## 2. Configuration
1. Copy `.env.example` to `.env` and adjust paths/ports as needed.
2. **Never commit `.env`, `data/hf_token.dpapi`, `android/keystore.properties`, or `*.jks` files.**
3. Enter your Hugging Face token inside **AI Video → Model Manager** so it is encrypted server-side via Windows DPAPI (`data/hf_token.dpapi`) rather than stored in plain text.
4. Animated Stories caption fonts (11 OFL/Apache-2.0 Google Fonts) are gitignored (`*.ttf`) and auto-download to `static/fonts/` on demand (or pre-warm via `stories_service.py`).

## 3. Running the Server
```powershell
$env:CLIPPEDAI_NO_BROWSER = "1"
& "L:\tester\runtime\Scripts\python.exe" "L:\ClipifyAI\app.py"
```
Default URL: `http://127.0.0.1:5000`

### Health Check
- Fast liveness + free disk: `GET http://127.0.0.1:5000/api/health?fast=1`
- Full readiness (Ollama status, models, runtime, disk): `GET http://127.0.0.1:5000/api/health`

## 4. Running Tests & Checks
```powershell
# Python test suite (W1–W6)
& "L:\tester\runtime\Scripts\python.exe" -m pytest `
  tests/test_w1_sidebar.py `
  tests/test_w2_projects_hub.py `
  tests/test_ai_video_creation.py `
  tests/test_w4_w5_stories.py `
  tests/test_stories_v3.py `
  tests/test_animated_stories_integration.py `
  tests/test_w6_highlights.py -v

# Frontend syntax checks
node --check static/projects_hub.js
node --check static/ai_video_creation.js
node --check static/story_captions.js
node --check static/sludge.js
node --check android/app/src/main/assets/www/static/android_bridge.js
```

## 5. Android Build (Optional Update)
```powershell
cd L:\ClipifyAI\android
.\gradlew.bat assembleRelease
# Update existing app in place (preserves user data & signing key):
& "Z:\LDPlayer\LDPlayer14\adb.exe" install -r app\build\outputs\apk\release\app-release.apk
```

## 6. Updating & Temp Cleanup
- Pull latest changes on branch `final-upgrade`, reinstall any added packages if listed in `DECISIONS.md`, and restart the Flask server.
- Clean old temporary renders periodically:
  - `jobs/` older completed jobs (keep projects you want)
  - `cache/sludge/` unused downloaded backgrounds
  - `qa/clips/_src/` local test source videos (never committed)

## 7. Rollback Procedure
A safety tag `pre-final-upgrade` was created before any changes in this upgrade.
```powershell
git checkout pre-final-upgrade
# Or create a rollback branch without losing work:
git checkout -b rollback-check pre-final-upgrade
```
Do **not** force-push or delete user `jobs/`, `data/`, or downloaded models during rollback.
