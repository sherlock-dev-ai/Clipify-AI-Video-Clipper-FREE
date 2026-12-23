# Creator Studio Final Upgrade — Final Report

**Branch:** `final-upgrade` · **Safety tag:** `pre-final-upgrade` · **Date:** 2026-12-23  
**Test Suite Result:** 34/34 pytest checks passing across W1–W6 (`node --check` passing on all modified JS files; zero console errors in live browser verification).

---

## 1. Status Table

| Item | Status | Evidence | What Remains / Honest Notes |
| --- | --- | --- | --- |
| **W1. Sidebar Never Changes** | **PASS** | `templates/_sidebar_nav.html`, `tests/test_w1_sidebar.py` (pass), live browser check across `/`, `/live`, `/narrate` (19/19 identical links in exact order; `Animated Stories` & `AI Video` stay visible) | Minor polish: `GPU: RTX A3000` pill omitted on `/narrate`, and `Models` count badge differs (`2` on `/` vs `5` on `/live` & `/narrate`). |
| **W2. Projects Hub (6 9:16 Tiles)** | **PASS** | `static/projects_hub.css`, `static/projects_hub.js`, `tests/test_w2_projects_hub.py` (pass), `qa/browser/w2_projects_1440.png`, `qa/browser/w2_projects_filtered_ai_video.png`, `qa/browser/w2_projects_390.png` | Pro Editor intact below tiles; zero horizontal scroll on 390×844. Minor note: mobile top-right `Refresh` button sits close to heading edge. |
| **W3. AI Video (Real Wan/Agnes + Model Manager)** | **PARTIAL** | `ai_video_service.py`, `static/ai_video_creation.{css,js}`, `tests/test_ai_video_creation.py` (8/8 pass), `qa/browser/w3_ai_video_1440.png`, `qa/browser/w3_model_manager_drawer.png` | Fake static generator completely removed; real DPAPI HF token storage, SSE resumable downloads, Ollama shot planner, and 9 verified HF repos implemented. **Hardware blocker**: local real Wan diffusion cannot execute on this laptop (`torch 2.8.0+cpu`, `cuda: False`, missing `diffusers` & `accelerate`, `6 GB VRAM`). |
| **W4. Animated Stories Caption Panel (Image 4)** | **PASS** | `story_visuals.py`, `static/story_captions.{css,js}`, `static/fonts/` (11 local OFL/Apache-2.0 TTFs), `qa/stories/caption_presets_rendered.png`, `qa/browser/w4_story_caption_presets.png`, `qa/browser/w4_story_swatches_fonts.png` | Applied `paint-order: stroke fill;` and visible licence tags + `"Press Start 2P"` label polish after browser audit caught stroke eating thin glyphs. |
| **W5. Animated Stories Script-Matched Backgrounds** | **PASS** | `story_visuals.py`, `stories_service.py`, `tests/test_w4_w5_stories.py` + `tests/test_stories_v3.py` (19/19 pass), `qa/stories/locations_sheet_2d.png`, `qa/stories/locations_sheet_2.5d.png` | All 16 locations & 26 props verified visually with translucent 2.5D glow cones, crisp `3:07` clock font, no outdoor floor lamps, zero overlaps, variety rule >=4 looks per 9 scenes. |
| **W6. Clip Engine (Variable Length, Not Blind 60s)** | **PASS** | `highlight_engine.py`, `sludge_service.py`, `static/sludge.js`, `app.py` (`/api/highlights/analyze`), `AndroidMediaProcessor.kt`, `android_bridge.js`, `tests/test_w6_highlights.py` (5/5 pass) | Unified desktop & Android highlight scoring (energy, reaction burst, speech rate, scene cuts, optional Ollama/HF LLM judgement) with silence/sentence snapping and variable lengths (`20–60s`). |
| **W7. Real YouTube Test (`eyo9Bb9HAjc`)** | **PARTIAL** | `qa/clips/create/report.json` + frames, `qa/clips/instant/report.json` + frames, `qa/clips/sludge/report.json` + frames | All 6 desktop MP4s (`1080×1920`, 9:16, `-14.9` to `-15.1 dB`, `0` black/freeze events, varied `33.24s–45.52s` lengths) generated & inspected visually. Defects caught: `307.28s` started on pause/sponsor menu (added sponsor-word penalty & bounded 18s keyframe scene scan), Sludge bottom panel dark because optional ~783 MB `default_bg.mp4` isn't cached, small top-right facecam edge clipped in center crop. On-phone full YouTube clip run pending HyperOS input unlock. |
| **W8. Phone Install & Test (Xiaomi 15T Pro)** | **PARTIAL** | Built signed `app-release.apk` (`96,062,260` bytes), `adb install -r` -> `Success` on `dev.sherlock.clipify` v6.0.51 (`MFSKAYPJCY95DI5T`), `qa/phone/01_launch.png` | App updated in-place and launched cleanly with zero crashes. Automated UI taps blocked by Xiaomi HyperOS `INJECT_EVENTS` (`SecurityException`) until **"USB debugging (Security settings)"** is enabled; screen locked during Chrome check (`qa/phone/02_chrome_projects.png`). |

---

## 2. Root Causes Found
1. **W1 (Disappearing Sidebar Items):** `templates/live.html` and `templates/narrate.html` had separate stale hardcoded `<nav>` blocks (10 links) instead of sharing `templates/index.html`'s full nav list. Unified into `templates/_sidebar_nav.html`.
2. **W2 (Squeezed Projects Hub):** Missing responsive `9:16` category grid; `S...` chips wrapped poorly without `flex-wrap: wrap`.
3. **W3 (Fake Static AI Video):** `ai_video_service.py` previously routed local jobs to `_render_local_cinematic_clip` (fake static cone-trees/moon FFmpeg clip). Removed entirely and replaced with real verified HF repo registry, hardware detection, and honest GPU/VRAM/dependency gating.
4. **W4 (Caption Preview vs Render Drift & Thin Stroke):** Only 1 TTF (`Creepster-Regular.ttf`) was cached locally, causing preview/renderer font mismatch. Cached all 11 OFL/Apache-2.0 TTFs locally under `static/fonts/`, and added `paint-order: stroke fill;` after visual audit showed `-webkit-text-stroke` cutting into thin glyphs.
5. **W5 (Generic/Overlapping Backdrops):** Tiny 6-place list with overlapping centered shapes (`wardrobe` over `bed`, `window` over `chalkboard`, `mirror` over `door`, indoor `lamp` outdoors, PIL alpha-overwrite producing opaque cones). Fixed with location-aware prop coordinates, proper `ImageDraw.Draw(m, "RGBA")` + blurred `glow_layer` alpha compositing, and TrueType clock rendering.
6. **W6 (Blind Fixed-60s Cuts):**
   - `AndroidMediaProcessor.kt:451` returned fixed `cand.startMs + targetMs` with zero sentence/silence snapping or variable durations.
   - `sludge_service.py:194` sliced evenly by arbitrary fractions `(0.55, 0.85, 0.4, 0.95, ...)` and passed `ass_path=None` (skipping captions).
7. **W7 (Slow 5-min Analysis Hang on VP9 60fps):** `cv2.VideoCapture.set(CAP_PROP_POS_FRAMES, idx)` random-seeking VP9 60fps hung >5 min on CPU. Replaced with single-pass FFmpeg `-skip_frame nokey` keyframe scene detection (bounded timeout) + 16 kHz mono WAV extraction before `faster_whisper`.

---

## 3. AI Video Models: Hardware Compatibility (Honest Matrix)
Laptop hardware: **`NVIDIA RTX A3000 Laptop GPU` (6.0 GB VRAM)**, **15.2 GB RAM**, **`torch 2.8.0+cpu` (`cuda: False`)**, missing `diffusers` & `accelerate`. Free disk on `Z:\ClipifyAI_Models`: **225.49 GB**.

| Model / Repo | Disk Size | Ran Locally? | Reason |
| --- | --- | --- | --- |
| `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` | 28.94 GB | NO | CPU-only PyTorch (`2.8.0+cpu`), missing `diffusers`/`accelerate`, 6 GB VRAM (8–12 GB recommended) |
| `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | 34.20 GB | NO | Same runtime blocker + 16–24 GB VRAM needed |
| `Wan-AI/Wan2.1-T2V-14B-Diffusers` / `I2V-14B-*` | 80–90 GB | NO | Same + 40–80 GB VRAM needed |
| `Wan-AI/Wan2.2-T2V-A14B-Diffusers` / `I2V-A14B` | 126.20 GB | NO | Same + multi-GPU / 80+ GB VRAM needed |
| `Agnes-AI/Agnes-Video-2.0-MoE` | 43.35 GB | NO | Verified Apache-2.0 MoE repo; requires multi-GPU VRAM + CUDA PyTorch |
| `Agnes-AI/Agnes-Video-H3-MoE` | 144.80 GB | NO | Verified repo (`license=other`); requires datacenter VRAM |
| Cloud Agnes BYOK (`api.rokoapi.com/v1/videos`) | Cloud | NO | Requires valid user-supplied API key (reference screenshot showed HTTP 401 Invalid token) |

---

## 4. W7 YouTube Test Results (`https://www.youtube.com/watch?v=eyo9Bb9HAjc`)
Source (`qa/clips/_src/eyo9Bb9HAjc.mp4`, gitignored): `1280×720`, 60fps VP9 + Opus, `901.14s` (`210.9 MB`). Whisper `tiny.en` transcribed `312` segments in `69.50s`.

| Mode | Clip | Range (s) | Length (s) | Res / Aspect | Mean Vol | Black / Freeze | Score | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Create** | `create_01.mp4` | `317.64–359.27` | `41.65s` | `1080×1920` (9:16) | `-14.9 dB` | `0 / 0` | `91.84` | Crisp yellow captions; clean hauling action |
| **Create** | `create_02.mp4` | `9.24–50.81` | `41.60s` | `1080×1920` (9:16) | `-15.0 dB` | `0 / 0` | `91.14` | Clean truck intro & cliff drive |
| **Instant** | `instant_01.mp4` | `307.28–340.53` | `33.25s` | `1080×1920` (9:16) | `-15.1 dB` | `0 / 0` | `94.46` | Caught `.COM` pause menu at start (penalty added after run) |
| **Instant** | `instant_02.mp4` | `9.24–54.73` | `45.52s` | `1080×1920` (9:16) | `-15.0 dB` | `0 / 0` | `94.14` | Varied length vs clip #1; crisp cyan captions |
| **Sludge** | `sludge_01.mp4` | `307.28–340.53` | `33.24s` | `1080×1920` (9:16) | `-15.1 dB` | `0 / 0` | `95.96` | Multi-color captions burned in; bottom dark (default BG not cached) |
| **Sludge** | `sludge_02.mp4` | `9.24–50.81` | `41.57s` | `1080×1920` (9:16) | `-15.0 dB` | `0 / 0` | `95.64` | Top-right facecam edge clipped in center crop |

---

## 5. Key Files Changed / Added
- **Sidebar & Projects:** `templates/_sidebar_nav.html`, `templates/index.html`, `templates/live.html`, `templates/narrate.html`, `static/projects_hub.css`, `static/projects_hub.js`, `static/app.js`
- **AI Video:** `ai_video_service.py`, `static/ai_video_creation.css`, `static/ai_video_creation.js`
- **Animated Stories:** `story_visuals.py`, `stories_service.py`, `static/story_captions.css`, `static/story_captions.js`, `static/fonts/*.ttf` (11 local fonts, gitignored)
- **Clip Engine & Mobile:** `highlight_engine.py`, `sludge_service.py`, `static/sludge.js`, `app.py`, `android/app/src/main/java/dev/sherlock/clipifyai/media/AndroidMediaProcessor.kt`, `android/app/src/main/assets/www/static/android_bridge.js`
- **Tests & Docs:** `tests/test_w1_sidebar.py`, `tests/test_w2_projects_hub.py`, `tests/test_ai_video_creation.py`, `tests/test_w4_w5_stories.py`, `tests/test_w6_highlights.py`, `tests/test_animated_stories_integration.py`, `.env.example`, `.gitignore`, `DEPLOY.md`, `DECISIONS.md`, `docs/RECON.md`, `PROGRESS.md`, `FINAL_REPORT.md`

---

## 6. Known Limits & User Action Items
1. **Local AI Video Generation:** To run Wan 2.1/2.2 locally, install CUDA-enabled PyTorch + `diffusers` + `accelerate` on a GPU with >=8–12 GB VRAM (for 1.3B) or >=16–24 GB VRAM (for 5B). Otherwise configure a valid Cloud Agnes API key or `CLIPIFY_REMOTE_GPU_URL`.
2. **Hugging Face Token & Agnes-AI Info:** Enter your HF token in **AI Video → Model Manager** (stored DPAPI-encrypted). `Agnes-AI/Agnes-Video-2.0-MoE` & `Agnes-Video-H3-MoE` are real HF repos but require datacenter VRAM; confirm if "Agnes" should target a specific smaller cloud endpoint/key.
3. **Xiaomi 15T Pro Automated Taps:** Enable **Developer Options → USB debugging (Security settings)** on the phone if you want ADB to drive interactive UI taps automatically.
4. **Sludge Default Gameplay Background:** Click **Download** inside Sludge Clips (~783 MB `default_bg.mp4`) to populate the bottom split-screen panel.
5. **Cleanup:** `qa/clips/_src/eyo9Bb9HAjc.mp4` is gitignored and kept strictly for local testing (delete anytime to reclaim 211 MB).
