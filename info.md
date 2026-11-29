# Clipify AI — Complete Master Knowledge Base (`v6.0.13`)

> **Purpose of This Document:**  
> This is the master reference and support-chatbot knowledge base for **Clipify AI** (`v6.0.13`). It documents every user-facing feature, UI section, button, dropdown, workflow, GitHub repository detail, Windows installer, Android APK, manual developer setup, in-app updater, CLI mode, REST API endpoint, internal architecture, and troubleshooting guide.

---

## Table of Contents

1. [Project Identity, Links & Licensing](#1-project-identity-links--licensing)
2. [GitHub Repository & Release Artifacts](#2-github-repository--release-artifacts)
3. [Installation & Setup Guide (Windows Installer, Source, Android, Updater)](#3-installation--setup-guide)
4. [Complete UI Navigation & Where to Find Every Section](#4-complete-ui-navigation--where-to-find-every-section)
5. [Step-by-Step Guide: How to Clip a Video (Create Studio)](#5-step-by-step-guide-how-to-clip-a-video-create-studio)
6. [Step-by-Step Guide: How to Download Videos (YouTube, Twitch, Kick & 4K Mode)](#6-step-by-step-guide-how-to-download-videos)
7. [Step-by-Step Guide: How to Clip a Live Stream (Live Studio & OBS RTMP)](#7-step-by-step-guide-how-to-clip-a-live-stream)
8. [Step-by-Step Guide: Beta Testing Lab (`#beta`)](#8-step-by-step-guide-beta-testing-lab)
9. [Step-by-Step Guide: Where & How to Update Clipify AI](#9-step-by-step-guide-where--how-to-update-clipify-ai)
10. [Step-by-Step Guide: Instant Clipping (`#instant`)](#10-step-by-step-guide-instant-clipping)
11. [Step-by-Step Guide: Narrate Studio (`/narrate`) — Faceless Story Shorts](#11-step-by-step-guide-narrate-studio)
12. [Step-by-Step Guide: 9:16 Video Editor, Projects Archive & Publishing](#12-step-by-step-guide-916-video-editor-projects-archive--publishing)
13. [Step-by-Step Guide: Trending Streams & Gameplay (`#trending`)](#13-step-by-step-guide-trending-streams--gameplay)
14. [Step-by-Step Guide: Model Hub, HuggingFace & GPU Cockpit](#14-step-by-step-guide-model-hub-huggingface--gpu-cockpit)
15. [Step-by-Step Guide: Storage Manager, Cache Manager & Clippy AI](#15-step-by-step-guide-storage-manager-cache-manager--clippy-ai)
16. [Android Mobile Companion (`Clipify.AI.v6.0.13.apk`)](#16-android-mobile-companion)
17. [Chatbot Q&A Playbook (Direct User Questions & Exact Answers)](#17-chatbot-qa-playbook)
18. [Complete REST API Reference (`app.py`)](#18-complete-rest-api-reference)
19. [CLI Mode (`main.py`) & Internal Architecture](#19-cli-mode--internal-architecture)
20. [Comprehensive Troubleshooting & Error Resolution Matrix](#20-comprehensive-troubleshooting--error-resolution-matrix)

---

## 1. Project Identity, Links & Licensing

- **Application Name:** Clipify AI (also referenced internally in runtime paths as `ClippedAI`)
- **Current Version:** `v6.0.13` (stored in `version.json` as `"version": "v6.0.13"`)
- **Creator / Maintainer:** `sherlock-dev-ai`
- **Core Philosophy:**
  - **100% Free Forever:** No monthly subscription fees, no credit packs, no paywalled exports.
  - **100% Local & Private:** Video files, audio tracks, transcripts, and AI scoring stay on the user's own PC or Android device. Nothing is uploaded to a third-party SaaS clipping cloud.
  - **Zero Watermarks:** No forced Clipify branding is stamped onto exported Shorts (optional user-uploaded logos and watermarks are supported).
  - **Unlimited Video Length:** Can process multi-hour VODs, podcasts, and 18.8 GB+ local recordings.
- **Official Community & Links:**
  - **GitHub Repository:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE`
  - **Latest Release Page (`v6.0.13`):** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`
  - **Official Discord Server:** `https://discord.gg/5ZBsasgryX`
  - **Instagram:** `@sherlock.fy` (`https://instagram.com/sherlock.fy`)
  - **Instagram Creator Group Chat:** `https://ig.me/j/AQj1lYCWh_iV_S7J/`
- **License:**
  - **Creative Commons Attribution-NonCommercial 4.0 International (`CC BY-NC 4.0`)**
  - Personal, creator, and non-commercial community use is free with attribution to `sherlock-dev-ai` and a link to the official GitHub repository.
  - Commercial licensing inquiries: `betterpopcorns@gmail.com`.

---

## 2. GitHub Repository & Release Artifacts

### 2.1 Git Remote & Branch Information
- **Origin Remote:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git`
- **Active Development Branch:** `feature/cross-platform`
- **Cloning Command:**
  ```powershell
  git clone https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git
  cd Clipify-AI-Video-Clipper-FREE
  git checkout feature/cross-platform
  ```

### 2.2 Release `v6.0.13` Assets on GitHub
Every official release distributes three main packages on GitHub Releases:

1. **`Clipify.AI.Setup.6.0.13.exe`**
   - **Target:** Windows 10 / Windows 11 (64-bit)
   - **Download URL:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.13/Clipify.AI.Setup.6.0.13.exe`
   - **Role:** Full offline/guided desktop installer. Sets up application files, Python 3.11 runtime, FFmpeg/ffprobe, WhisperX, PyTorch, Kokoro TTS, `yt-dlp`, shortcuts, and Windows Installed Apps registration.
2. **`update-v6.0.13.zip`**
   - **Target:** Existing Windows Clipify AI installations
   - **Download URL:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.13/update-v6.0.13.zip`
   - **Size:** ~3.91 MB (`3,913,690` bytes)
   - **Role:** Fast in-place hot-patch archive downloaded automatically when a user clicks the **Update** button inside Clipify AI. Contains updated `app.py`, `main.py`, `uninstall_app.py`, `trending_service.py`, `hindi_transliterator.py`, `version.json`, `real_supporters.json`, `static/*`, `templates/*`, `clipify/platform/*`, `clipify/project/*`, and `live/*`.
3. **`Clipify.AI.v6.0.13.apk`**
   - **Target:** Android 8.0+ devices
   - **Download URL:** `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.13/Clipify.AI.v6.0.13.apk`
   - **Size:** ~70.5 MB (`70,542,051` bytes)
   - **Role:** Standalone Android mobile companion app with on-device YouTube downloading, ML Kit split-screen face tracking, Media3/MediaMuxer rendering, and desktop LAN/ADB sync.

### 2.3 Verifying Installer Checksum (`SHA-256`)
Users can verify the integrity of the Windows installer against `SHA256SUMS.txt` using PowerShell:
```powershell
Get-FileHash ".\Clipify.AI.Setup.6.0.13.exe" -Algorithm SHA256
```

---

## 3. Installation & Setup Guide

### 3.1 Method A: Windows Desktop Installer (`Clipify.AI.Setup.6.0.13.exe`)
This is the recommended setup path for Windows users who do not want to manually configure Python environments.

#### Step-by-Step Installation
1. Download `Clipify.AI.Setup.6.0.13.exe` from `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`.
2. **Handling Windows Defender SmartScreen:**
   - Because Clipify AI is a free community open-source project without a paid corporate EV code-signing certificate, Windows SmartScreen may show a blue prompt: *"Windows protected your PC — Microsoft Defender SmartScreen prevented an unrecognized app from starting."*
   - **Option 1 (Fastest):** Click **More info** -> **Run anyway**.
   - **Option 2 (`1-Click-Unblock.bat`):** Run `1-Click-Unblock.bat` in the folder containing the `.exe`. It runs PowerShell `Unblock-File` on all `*.exe` files in that directory to strip the browser download quarantine flag (Mark-of-the-Web).
   - **Option 3 (`Trust-Clipify.bat`):** Run `Trust-Clipify.bat` when `Clipify_AI_CodeSigning.cer` is present to add the open-source certificate via `certutil -user -addstore TrustedPublisher`.
3. Follow the installer wizard prompts to choose the installation directory.
4. What the installer provisions:
   - **Two-tier architecture:** Compiled/core app files plus a dedicated **CPython 3.11 x64** ML runtime virtualenv (`runtime\`), keeping heavy GPU-matched packages (`torch`, `whisperx`, `clipsai`, `opencv-contrib-python`, `mediapipe`, `kokoro`, `yt-dlp`) separate from the core launcher so CPU vs NVIDIA CUDA wheels match the user's hardware.
   - **FFmpeg & ffprobe:** Bundled under `tools\ffmpeg\ffmpeg-9.0.1-essentials_build\bin\`.
   - **Windows Registry & Uninstaller:** Registers `DisplayVersion: 6.0.13` in Windows Installed Apps and configures the custom Black & White Obsidian uninstaller (`uninstall_app.py` / `templates/uninstall.html`), which lets users optionally keep or remove Outputs, Ollama Models, and AI Caches during uninstall.
5. Launch **Clipify AI** from the Desktop shortcut or Start Menu.
6. The local Flask web server starts on `http://127.0.0.1:5000` and opens the studio window.

### 3.2 Method B: Manual Developer Setup from GitHub Source
Recommended for developers, contributors, or users who want to run directly from the `feature/cross-platform` source tree.

#### Prerequisites
1. **Python 3.11 (64-bit):** Must be CPython 3.11 x64 (matching `requirements-runtime.txt` pins for `torch==2.8.0`, `whisperx==3.8.6`, `clipsai==0.2.1`, `mediapipe==1.0.1`, `kokoro==0.9.4`).
2. **Git for Windows**
3. **FFmpeg & ffprobe** (either placed in `tools\ffmpeg\...` or available on system `PATH`)
4. **Ollama** (`https://ollama.ai`) for local LLM highlight ranking, script generation, descriptions, and Clippy AI chat.
5. *(Optional)* **Node.js** on `PATH` for `yt-dlp --js-runtimes node:...` YouTube JS extraction support.

#### Exact Setup Commands (Windows PowerShell)
```powershell
# 1. Clone the repository
git clone https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git
cd Clipify-AI-Video-Clipper-FREE

# 2. Checkout the active branch
git checkout feature/cross-platform

# 3. Create a Python 3.11 virtual environment
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1

# 4. Upgrade pip
python -m pip install --upgrade pip

# 5. Install runtime dependencies (CPU PyTorch by default)
pip install -r requirements-runtime.txt

# 6. OPTIONAL: If you have an NVIDIA GPU with CUDA 12.4, install CUDA PyTorch wheels:
pip install --extra-index-url https://download.pytorch.org/whl/cu124 `
    torch==2.8.0+cu124 torchvision==0.23.0+cu124 torchaudio==2.8.0+cu124

# 7. Pull a recommended local Ollama model
ollama pull qwen2.5:3b
# (or qwen3:4b for higher reasoning quality)
ollama pull qwen3:4b

# 8. Start Clipify AI
python app.py
```

#### Key Dependencies in `requirements-runtime.txt`
- **Speech & Transcription:** `torch==2.8.0`, `torchvision==0.23.0`, `torchaudio==2.8.0`, `torchcodec<0.8.0,>=0.6.0`, `clipsai==0.2.1`, `whisperx==3.8.6`, `nltk==3.10.3`
- **Vision & Face Tracking:** `opencv-contrib-python==4.11.0.86`, `mediapipe==1.0.1`, `soundfile==0.14.0`, `facenet-pytorch` (2.6.0 installed with `--no-deps` to avoid stale `numpy<2.0.0` metadata conflict)
- **Narration TTS:** `kokoro==0.9.4` + `en-core-web-sm==3.8.0` wheel (for offline English G2P)
- **Web Server & Utilities:** `flask>=3.0`, `werkzeug>=3.0`, `requests>=2.32`, `PyYAML>=6.0`, `tqdm>=4.66`, `python-dotenv>=1.0`, `python-magic-bin>=0.4.14`
- **Video Download:** `yt-dlp>=2026.1.1`

#### Launcher Scripts
- `start_clipify.bat` — Launches `python app.py` and opens `http://127.0.0.1:5000`.
- `run_web.bat` / `start_web.bat` — Web launcher helpers.
- `CLIPPEDAI_NO_BROWSER=1` — Environment variable to start the Flask server without auto-launching a browser window.

### 3.3 Method C: Updating an Existing Installation
- Open Clipify AI.
- Look for the **Update** badge/button in the UI (or open the **Clipify AI Updates** modal).
- Click **Update Now** (`#btnExecuteUpdate`).
- Clipify AI fetches `update-v6.0.13.zip` from GitHub, applies updated files, removes any legacy `platform/` directory shadowing stdlib `platform`, restarts `_updater_restart.py` via `Win32_Process.Create`, and reloads automatically in ~8–9 seconds.

---

## 4. Complete UI Navigation & Where to Find Every Section

Clipify AI uses a unified Obsidian Black & White sidebar navigation + top header bar across three Flask HTML entry points (`/` -> `index.html`, `/live` -> `live.html`, `/narrate` -> `narrate.html`).

### 4.1 Left Sidebar Navigation (`data-nav` Tabs)
1. **`create`** (**Create Shorts** — `http://127.0.0.1:5000/`): Main AI video clipper for local uploads and YouTube/Twitch/Kick links.
2. **`instant`** (**Instant Clipping** — `#instant`): Fast-mode 1-step 9:16 vertical Short generator.
3. **`live`** (**Live Studio** — `http://127.0.0.1:5000/live`): Real-time OBS RTMP and YouTube/Twitch/Kick livestream clipper.
4. **`narrate`** (**Narrate Studio** — `http://127.0.0.1:5000/narrate`): Faceless AI script + Kokoro neural voiceover + gameplay background Shorts generator.
5. **`projects`** (**Projects** — `#projects`): Archive of all created projects, finished Shorts, metadata, and **Recently deleted** trash/restore.
6. **`editor`** (**Editor** — `#editor`): Full 9:16 canvas editor with scrubber, pan/zoom/split controls, logo watermark branding, and timed text overlays.
7. **`trending`** (**Trending** — `#trending`): Live streams and trending gameplay videos from YouTube, Twitch, and Kick with muted hover previews.
8. **`beta`** (**Beta Testing Lab** — `#beta`): Experimental composition lab with multi-platform link import, layout switcher (`gaming_split`, `normal`, `two_person`), interactive split slider (30%–70%), caption playground, and canvas text/watermark tools.
9. **`models`** (**Model Hub & Engine Manager** — `#models`): Local Ollama model manager (scan, pull, delete, inspect) + Hugging Face Serverless Cloud API integration.
10. **`storage`** (**Storage Locations** — `#storage`): Inspect disk space and relocate Workspace/Output, `OLLAMA_MODELS`, and `HF_HOME` folders.

### 4.2 Top Header & Persistent Controls
- **GPU Cockpit (`#gpuDropdownBtn`)**: Located in the top header bar on Create, Live Studio, and Narrate. Shows active compute backend (NVIDIA CUDA, Intel QSV, or CPU) and lets you switch GPUs dynamically.
- **Update Badge / Modal (`#btnExecuteUpdate`)**: Highlights when a newer GitHub release is available and opens the **Clipify AI Updates** live console modal.
- **Discord & GitHub Buttons**: Quick links in the header/sidebar to the official Discord (`https://discord.gg/5ZBsasgryX`) and GitHub repository.
- **Clippy AI Edge Toggle (`‹`)**: Flush right-edge drawer toggle opening the built-in Clippy AI assistant.

---

## 5. Step-by-Step Guide: How to Clip a Video (Create Studio)

When a user asks *"How do I clip a video?"* or *"How do I make Shorts?"*, guide them through **Create Studio** (`/`):

### Step 1: Choose Your Clipping Feel / Mode
At the top of **CREATE A SHORT** (*"Choose the way your Short should feel"*), select the editorial style that matches your content (e.g., Gaming, Viral, Funny, Dramatic, Educational, Story).

### Step 2: Load a Video (`Start with a video`)
You have two options:
- **Option A — Upload a Local Video File:**
  - Click or drag-and-drop a video into the upload drop zone (`#videoInput`).
  - Large files (even **18.8 GB+ multi-hour recordings**) are automatically uploaded in resilient **8 MB chunks** via `/api/upload-chunk` with up to 10 automatic retries per chunk.
  - Once complete, the file chip (`#fileChip`) displays the filename (`#fileName`) and size (`#fileSize`).
- **Option B — Import from YouTube / Link:**
  - Paste a YouTube link into `#youtubeUrl`.
  - Choose your desired resolution in the **Quality** dropdown (`#youtubeQuality`):
    - `Best Available (4K / 1080p)` (`4320`)
    - `1080p Full HD` (`1080`)
    - `720p HD` (`720`)
    - `480p / 360p Fast` (`480`)
  - Click **Import video** (`#youtubeImport`).
  - Wait for the progress bar (`#youtubeProgress`) to reach `100%` (`Video ready · YouTube download complete.`).

### Step 3: Configure `02 AI & Generation Settings`
1. **AI Provider (`#provTabOllama` vs `#provTabHuggingFace`):**
   - **Local Ollama (`#provTabOllama`)**: Select your local model in `#modelSelect` (e.g., `qwen2.5:3b` or `qwen3:4b`). Click `↻` (`#refreshModelsBtn`) to refresh or `✦ Hub` (`#btnOpenModelHub`) to pull/manage models.
   - **Free Hugging Face API (`#provTabHuggingFace`)**: Pick a model in `#hfModelSelect`, enter your Hugging Face token in `#hfTokenInput`, and click **Verify Token** (`#btnVerifyHfToken`).
2. **Number of Clips & Duration:**
   - Set how many Shorts to generate (`#clips`, e.g., `1` to `10`).
   - Set **Min Duration** (`#minDuration`) and **Max Duration** (`#maxDuration`, e.g., `25`–`60` seconds).
3. **Framing & Layout Toggles:**
   - **Split Screen (`#splitScreenToggle`)**: Enables intelligent 2-speaker podcast split (`Top Speaker / Bottom Speaker`) with automatic solo-speaker fallback (`sep >= 0.18` check) so single speakers are never awkwardly cut in half.
   - **Gaming Split (`#gamingSplitToggle`)**: Places gameplay on the TOP panel and detects the streamer's webcam for the BOTTOM panel.
4. **Transcription & Language:**
   - **Fast Whisper (`#fastWhisperToggle`)**: Speeds up WhisperX transcription.
   - **Reuse Existing Transcriptions (`#useExistingTranscriptToggle`)**: If your video has an adjacent `.srt`/`.vtt`/`.ass` subtitle file or embedded subtitle stream, Clipify AI extracts it with `ffprobe`/`ffmpeg` and skips WhisperX completely.
   - **Caption Language (`#createLanguageSelect`)**: Choose `Auto-Detect Speech`, `English`, `Hindi (Written in English / Hinglish)` (`hinglish`), `Spanish`, `Portuguese`, `French`, `German`, `Japanese`, `Korean`, or `Arabic`.
   - **Caption Font (`#fontSelect`)**: Choose a bold creator font (`Montserrat Extra Bold`, `The Bold Font`, `Komika Axis`, `Anton`) or `🚫 No Captions (Clean Footage)`.
5. **Upscale Quality (`#upscaleQuality`):**
   - `ultra` (Ultra HD · Lanczos + Anti-Burst)
   - `high` (High Quality · Recommended · Lanczos)
   - `balanced` (Balanced · Bicubic)
   - `fast` (Fast · Quick Render)

### Step 4: Optional Watermark, Branding & Text Overlays
- **Watermark & Branding:** Enable `#logoEnabled`, upload a PNG/logo (`#logoInput`), set position (`#logoPosition`), margin (`#logoMargin`), size (`#logoSize`), opacity (`#logoOpacity`), and optional chroma-key background removal (`#logoBgRemove`, `#logoBgColor`, `#logoBgSimilarity`).
- **Transparent Text Watermark:** Enable `#watermarkTextEnabled`, enter text (`#watermarkTextInput`), set X/Y position, opacity, angle, size, and color.
- **Text Overlay:** Enable `#textEnabled`, enter overlay text (`#overlayText`), choose position (`#textPosition`), size, margin, text color, and optional background pill (`#textBgEnabled`, `#textBgColor`, `#textBgOpacity`).

### Step 5: Generate & Export Shorts
1. Click **Generate Shorts →** (`#createBtn`).
2. Watch real-time local progress in the **Processing locally** console (`WhisperX` -> `Ollama Highlight Scoring` -> `Spatial Face Tracking & Split Framing` -> `Lanczos Render` -> `Kinetic ASS Captions`).
3. When finished, view your clips under **Your finished Shorts** / **Your Short is ready**.
4. Click **Open in Editor →** (`#featuredReview`) to tweak framing/overlays, **🚀 Share / Publish** (`#featuredPublish`) to publish, or **Open Output** (`#openOutput2`) to open the output folder on disk.

---

## 6. Step-by-Step Guide: How to Download Videos

Clipify AI supports importing videos by URL in **Create Studio** (`#youtubeUrl` + `#youtubeQuality`), **Beta Testing Lab** (`#betaYtUrl` + `#betaYtQuality`), and **Instant Clipping** (`#btnInstantFetchYt`).

### 6.1 How Quality Selection Works (`#youtubeQuality` & `#betaYtQuality`)
Users can select from 4 options:
- **`4320` — Best Available (4K / 1080p)** *(default)*
- **`1080` — 1080p Full HD**
- **`720` — 720p HD**
- **`480` — 480p / 360p Fast**

### 6.2 Two Download Engines (Automatic Selection)
1. **4K / Best Available Mobile Mechanism (`quality > 1080` on YouTube):**
   - Calls `_download_youtube_mobile_mechanism()` in `app.py`, using the exact same InnerTube strategy as `YouTubeStreamDownloader.kt` on Android.
   - Queries YouTube's `youtubei/v1/player?prettyPrint=false` endpoint across mobile clients in order: `IOS` -> `ANDROID_VR` -> `ANDROID` -> `ANDROID_TESTSUITE`.
   - Picks the highest-resolution MP4 adaptive video stream (`av01`/`hvc1`/`hev1`/`avc1` up to `4320p`) and highest-bitrate `audio/mp4` AAC stream.
   - **Downloads the video stream FIRST (`5%` to `70%`)** in 2 MB chunked HTTP `Range` requests (with 4 retries per chunk and exact `Content-Range` total byte calculation so the percentage and ETA are never fake or stuck).
   - **Downloads the audio stream SECOND (`70%` to `90%`)** with the same 2 MB chunked `Range` mechanism.
   - **Muxes video + audio losslessly (`92%` to `100%`)** via FFmpeg (`-c copy -movflags +faststart`) into `youtube.mp4`.
   - Falls back to progressive combined MP4 or `yt-dlp` automatically if needed.
2. **Normal Downloads (`1080p`, `720p`, `480p`, or Twitch/Kick):**
   - Uses `yt-dlp` with `--format-sort res:<height>,fps,vbr`, real byte + ETA progress parsing (`[clip-meta]` + `[clip-prog]`), and automatic bot-verification retries (`--cookies-from-browser edge`, `--cookies-from-browser chrome`, and `android_vr,tv_embedded`).
   - If `yt-dlp` produces separate video and audio files and fails at merge, `app.py` automatically recovers and muxes them with FFmpeg.

### 6.3 Clearing Downloaded Video Cache
- Click the **Clear Cache** button (`.btn-clear-cache-link`) next to the YouTube link box to free disk space from previously downloaded footage (`/api/cache/clear`).

---

## 7. Step-by-Step Guide: How to Clip a Live Stream (Live Studio & OBS RTMP)

When a user asks *"How do I clip a live stream?"* or *"How do I connect OBS?"*, guide them to **Live Studio** (`/live`):

### Step 1: Open Live Studio
- Click **Live Studio** in the left sidebar (or navigate to `http://127.0.0.1:5000/live`).

### Step 2: Choose Your Stream Source
- **Option A — Stream URL (YouTube Live, Twitch, Kick):**
  1. Paste the live stream URL into `#liveSourceUrl`.
  2. Choose stream quality in `#streamQualitySelect`.
  3. Click **Connect & Start Clipping** (`#btnConnectStream`).
- **Option B — Direct OBS Studio RTMP Ingest (Zero Cloud Latency):**
  1. In Clipify AI Live Studio, click **OBS Setup** (`#btnObsGuide`) or view the OBS panel.
  2. Copy the RTMP Server URL (`#obsServerUrl`, default `rtmp://127.0.0.1:1935/live`) and Stream Key (`#obsStreamKey`) into **OBS Studio -> Settings -> Stream -> Custom**.
  3. Click **Start Listening for OBS** (`#btnConnectObs`) in Clipify AI, then click **Start Streaming** in OBS.

### Step 3: Monitor the Live Stream & Rolling Buffer
- Clipify AI captures your live stream into a rolling local disk buffer (`live_studio/buffer`, configurable via `#bufferWindowSelect`, default 10 minutes).
- Toggle **▶ Live Video** (`#btnToggleLivePlayer`) or **📷 Snapshot** (`#btnToggleSnapshot`) to preview the stream.
- Watch the live **Speech Feed (WhisperX)** panel (`/api/live/transcript`) and live highlight console (`/api/live/console`).
- Adjust **Sensitivity** (`#sensitivitySlider`, 1–10) to control how aggressively `HighlightDetector` spots exciting moments.

### Step 4: Configure Live Editing Preferences
- **Auto-Edit (`#toggleAutoEdit`)**, **Face Tracking (`#toggleFaceTrack`)**, **Gaming Layout (`#toggleGamingLayout`)**
- **Auto-Captions (`#toggleAutoCaptions`)**, **Caption Style (`#captionStyleSelect`)**, **Language (`#captionLanguageSelect`)**, **Font (`#captionFontSelect`)**
- **Background Style (`#bgStyleSelect` + `#bgColorPicker`)** and optional **Custom Text Overlay (`#toggleCustomText`, `#customTextInput`, `#customTextPos`, `#customTextColorPicker`)**

### Step 5: Capture & Rank Live Clips
- **Instant Clip (`#btnInstantClip`):** Immediately saves the last 30 seconds (minimum 10s buffer gate prevents broken 2s clips) into a vertical Short.
- **Auto-Clipping (`#toggleAutoClip` / `#btnLiveClipNow`):** Automatically creates clips at your chosen interval (`#autoClipIntervalSelect`) up to your target count (`#autoClipTargetInput`).
- **Rank Clips AI (`#btnRankClipsAi`):** Uses your selected local Ollama or HuggingFace AI model to score and sort your captured live clips by viral potential.
- **Edit & Describe:** Click any clip in **Live Clips** to preview, generate an AI title/description (`#btnGenClipDesc`), copy metadata (`#btnCopyClipMeta`), edit metadata, or click **🎨 Open in Full Editor** (`#openFullEditorBtn`).

---

## 8. Step-by-Step Guide: Beta Testing Lab (`#beta`)

When a user asks *"Where is the beta features section?"* or *"Where do I test layouts and Hinglish captions?"*:

### How to Find It
- Look in the **left sidebar** and click **Beta** / **Beta Testing Lab** (navigates to `#beta`).

### Everything Inside Beta Testing Lab
1. **Multi-Platform Link Importer:**
   - Select platform pill: **YouTube**, **Twitch**, or **Kick** (`.beta-platform-pill`).
   - Paste URL into `#betaYtUrl`.
   - Select import quality in `#betaYtQuality` (`4320` Best Available 4K/1080p, `1080`, `720`, `480`).
   - Click **Fetch Link** (`#betaYtImportBtn`), or drag/drop a local video file.
2. **Clip Count & Trim Range:**
   - Set `#betaClipsCount` and optional trim window (click **Reset Full** `#betaTrimResetFull` to use the entire video).
3. **Layout Modes (`#betaLayout`):**
   - `gaming_split`: **Gaming Split (Gameplay Top + Webcam Bottom)**
   - `normal`: **Normal 9:16 Vertical (Center Focus)**
   - `two_person`: **2-Person Conversation Split**
   - **Interactive Split Ratio Slider:** Drag between **Top 30% / Bottom 70%** and **Top 70% / Bottom 30%**.
4. **Language & Hindi-to-Hinglish Captions (`#betaLanguageSelect`):**
   - Supports 19 languages: `auto`, `en`, `hi` (*Hindi Written in English / Hinglish*), `hinglish` (*Hinglish — Hindi in English text*), `es`, `fr`, `de`, `pt`, `ja`, `ko`, `zh`, `ru`, `ar`, `it`, `id`, `tr`, `nl`, `pl`, `vi`.
   - Selecting `hi` or `hinglish` converts Hindi Devanagari speech into clean uppercase Latin Hinglish text (e.g., `"TUM KAHAN SE HO"`).
5. **Caption Playground:**
   - **Position (`#betaCaptionPreset`)**: `center_seam` (48%–52%), `lower_safe` (72%–82%), `top_safe`.
   - **Accent Color (`#betaCaptionAccent`)**: `gold_yellow`, `lime_green`, `cyan_sky`, `coral_red`, `pink_lavender`.
   - **Caption Size:** Adjust with `-` (`#captionSizeDec`) and `+` (`#captionSizeInc`).
6. **Interactive Text & Watermark Canvas:**
   - Add custom text (`#betaTextSizeDec` / `#betaTextSizeInc`, `#betaTextFont`) and watermark (`#betaWatermarkPosition`), drag directly on the 9:16 preview stage, and apply via `/api/beta/apply-text`.
7. **Run Pipeline:** Click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).

---

## 9. Step-by-Step Guide: Where & How to Update Clipify AI

When a user asks *"Where do I update?"* or *"How do I get the latest fixes?"*:

1. **In-App Update Button (Windows Desktop & Web UI):**
   - Clipify AI automatically checks GitHub Releases (`GET /api/updater/check`) on startup.
   - When an update is available, an **Update** badge highlights in the app sidebar/header.
   - Click the Update badge to open the **Clipify AI Updates** modal, then click **Update Now** (`#btnExecuteUpdate`).
   - The **Live Update Console** downloads `update-v6.0.13.zip`, patches all files in place, cleans up any conflicting legacy `platform/` folder, restarts the local server in ~8–9 seconds (`_updater_restart.py` via `Win32_Process.Create`), and automatically refreshes the browser tab.
2. **Android App Update:**
   - The Android companion checks the latest APK release on GitHub (`Clipify.AI.v6.0.13.apk`) and notifies the user with an in-app update prompt (`"✓ Updated to v6.0.13 successfully!"` toast after updating).
3. **Full Installer Re-Download (Optional):**
   - If an older version cannot auto-update, download `Clipify.AI.Setup.6.0.13.exe` from `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`.

---

## 10. Step-by-Step Guide: Instant Clipping (`#instant`)

1. Click **Instant** (`#instant`) in the left sidebar.
2. Either upload a local video (`/api/instant/upload`) or paste a YouTube link and click **Fetch Link** (`#btnInstantFetchYt`).
3. Choose fast presets & layout.
4. Click **⚡ Generate Instant Shorts (Fast Mode)** (`#btnStartInstantClip`).
5. Review clips in **Review & Export**, click **Download All Clips ↓** (`#btnInstantDownloadAll`), **Open in Editor ✂️** (`#btnInstantOpenEditor`), or **Copy Log** (`#btnCopyInstantLog`).

---

## 11. Step-by-Step Guide: Narrate Studio (`/narrate`) — Faceless Story Shorts

1. Click **Narrate** in the left sidebar (or visit `http://127.0.0.1:5000/narrate`).
2. **Write or Generate Your Script (`Write the moment`):**
   - Set **Target Duration** (`#targetDuration`) and select your **Script Model** (`#scriptModel`, click **🔍 Search PC** `#scanNarrateModelsBtn` if needed).
   - Type a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), click **Random** (`#randomScript`) for an instant viral story idea, or write your own script in `#scriptInput` and click **Improve with AI** (`#improveScript` -> compare `#useOriginal` vs `#useImproved`).
3. **Choose a Neural Voice (`Choose a voice`):**
   - Search voices in `#voiceSearch` (Kokoro ONNX voices including **Heart**, **Bella**, **Adam**, **Michael**, **Sarah**, **Nicole**).
   - Adjust **Voice Speed** (`#voiceSpeed`) and click any voice to preview with sub-2ms caching (`/api/narrate/preview-voice`).
4. **Pick Background Atmosphere (`Pick the atmosphere`):**
   - Search built-in gameplay clips (`#clipSearch`), upload your own (`#customVideo`), change folder (`#chooseClipFolder` / `#useDefaultClipFolder`), or click **⬇ Download Additional Videos (62)** (`#btnDownloadExtra`) to fetch extra gameplay packs.
5. **Choose Caption Mode & Size:** Set `#captionSize` and caption style.
6. **Generate & Publish:**
   - Click **Generate narrated Short ↗** (`#generateNarrate`).
   - Preview under **Your Narrated Short**, click **🚀 Share / Publish** (`#narratePublish`), or revisit past renders in **Narration history** (`#refreshHistory`).

---

## 12. Step-by-Step Guide: 9:16 Video Editor, Projects Archive & Publishing

### 12.1 Projects Archive (`#projects`)
- Click **Projects** (`#projects`) in the left sidebar to see all rendered projects (`GET /api/projects`).
- Rename any project (`POST /api/projects/<job_id>/rename`), inspect assets (`GET /api/assets/<job_id>`), delete to trash (`DELETE /api/projects/<job_id>`), or restore from **Recently deleted** (`POST /api/projects/<job_id>/restore`).

### 12.2 9:16 Video Editor (`#editor`)
- Open any rendered Short in the **Editor** (`#editor`).
- **Framing Controls:** Adjust **Pan X** (`#editorPanX`), **Pan Y** (`#editorPanY`), **Zoom** (`#editorZoom`), **Split Ratio** (`#editorSplitRatio`), or click **Reset Auto** (`#resetFramingBtn`).
- **Logo / Watermark Branding:** Toggle `#editorLogoEnabled`, upload logo (`#editorLogoInput`), set position (`#editorLogoPosition`), margin (`#editorLogoMargin`), size (`#editorLogoSize`), opacity (`#editorLogoOpacity`), and chroma-key background removal (`#editorLogoBgRemove`, `#editorLogoBgColor`, `#editorLogoBgSimilarity`).
- **Captions & Timed Text:** Toggle `#editorCaptionsToggle`, resize captions (`#editorCapSizeMinus` / `#editorCapSizePlus`), enable `#editorTextEnabled` with `#editorTextFont`, and click **Apply to Finished Short** (`#applyEditorBranding` / `#applyEditorBrandingMain`).

### 12.3 Share & Publish (`#featuredPublish` / `#reviewPublish` / `#narratePublish`)
- Opens the **Share & Publish Short** modal (`/api/publish/platforms`, `/api/publish/credentials`, `/api/publish/upload`) where you can set title (`#publishTitle`), description (`#publishDescription`), platform (`#publishPlatform`), and privacy (`#publishPrivacy`).

---

## 13. Step-by-Step Guide: Trending Streams & Gameplay (`#trending`)

- Click **Trending** (`#trending`) in the left sidebar.
- Displays **Current Live Streams**, **Trending Gameplay Videos**, and **Top Live Broadcasts** from **YouTube**, **Twitch**, and **Kick** (`GET /api/trending/<platform>`).
- Hover over cards for muted live video previews, then click to send a stream or VOD directly into Create Studio or Beta Lab.

---

## 14. Step-by-Step Guide: Model Hub, HuggingFace & GPU Cockpit

### 14.1 Top-Header GPU Cockpit (`#gpuDropdownBtn`)
- Always accessible in the top bar on Create, Live Studio, and Narrate.
- Detects available compute devices (`GET /api/system/gpus`): **NVIDIA CUDA**, **Intel QSV**, and **CPU**.
- Click to switch active GPU (`POST /api/system/gpus/select`) without restarting the app.

### 14.2 Model Hub & Engine Manager (`#models`)
- Open via **Model Hub** in the sidebar or **✦ Hub** (`#btnOpenModelHub`).
- **Local Ollama:**
  - Click **🔍 Search PC** (`#scanModelsBtn`) to discover installed models (`POST /api/models/scan`).
  - Type a model tag (e.g. `qwen2.5:3b`, `qwen3:4b`, `llama3.2`, `deepseek-r1`, `mistral`) in `#ollamaDownloadInput` and click **⬇ Pull** (`#btnDownloadOllama`) to download with live progress (`/api/models/ollama/download-status`).
  - Inspect or delete models (`/api/models/ollama/details`, `/api/models/ollama/delete`).
- **Hugging Face Serverless Cloud (`0 GB RAM NEEDED`):**
  - Switch to **☁ Free Hugging Face API** (`#provTabHuggingFace`), choose a model (`#hfModelSelect`), enter your HF token (`#hfTokenInput`), and click **Verify Token** (`#btnVerifyHfToken`).

---

## 15. Step-by-Step Guide: Storage Manager, Cache Manager & Clippy AI

### 15.1 Storage Locations (`#storage`)
- Inspect free/used disk space (`GET /api/storage/config`) and relocate three storage roots (`POST /api/storage/browse`, `POST /api/storage/update`):
  1. **Workspace & Output Folder** (projects, inputs, rendered Shorts)
  2. **Ollama Models Folder (`OLLAMA_MODELS`)**
  3. **AI & Whisper Caches (`HF_HOME`)**

### 15.2 Cache Manager
- Inspect cache size (`GET /api/cache/status`) and clear downloaded YouTube footage & temporary files (`POST /api/cache/clear` or **Clear Cache** button).

### 15.3 Clippy AI Assistant
- Click the flush right-edge arrow (`‹`) to open **Clippy AI**.
- Powered by your local Ollama model (`/api/clippy/model`, `/api/clippy/chat`).
- Supports **Deep-Link Auto Navigation** (e.g., asking *"How do I clip live streams?"* navigates directly to Live Studio).

---

## 16. Android Mobile Companion (`Clipify.AI.v6.0.13.apk`)

- **On-Device YouTube Downloader (`YouTubeStreamDownloader.kt`):**
  - Uses InnerTube (`IOS`, `ANDROID_VR`, `ANDROID`, `ANDROID_TESTSUITE`) and `VISIONOS` HLS (`1080p60`/`720p60`).
  - Pre-import Quality Selector: `4320` (Best 4K/1080p), `1080`, `720`, `480`.
  - Downloads video then audio via 2 MB chunked `Range` requests with 4-attempt retries and muxes via Android `MediaMuxer`.
- **ML Kit Split-Screen:** Offline Google ML Kit face detection across 6 frames & corner quadrants locks onto the streamer's webcam (bottom panel) and keeps gameplay on top.
- **Obsidian B&W UI:** Custom B&W dropdown sheets with `Aa` font previews, native gallery picker (`onShowFileChooser`), in-app APK updater, and `DesktopSyncClient` LAN/ADB sync to `Movies/ClipifyAI`.

---
## 17. Chatbot Q&A Playbook (Direct User Questions & Exact Answers)

Use this section when a user asks a direct *"how do I..."*, *"where is..."*, or *"why is..."* question.

### Q1: How do I clip a video into Shorts?
- **Where in App:** Create Studio (`/`)
- **Exact Steps:**
  1. Open Clipify AI (`http://127.0.0.1:5000/`) and stay on the **Create Shorts** (`#create`) tab.
  2. Choose a clipping feel/mode under **Choose the way your Short should feel** (such as Gaming, Viral, Funny, Dramatic, Educational, or Story).
  3. In **01 Start with a video**, either drag and drop / select a local video (`#videoInput`, supports 18.8 GB+ via 8 MB chunked uploads) OR paste a YouTube link (`#youtubeUrl`), select a quality (`#youtubeQuality`), and click **Import video** (`#youtubeImport`).
  4. In **02 AI & Generation Settings**, pick your AI provider (**Local Ollama** `#provTabOllama` or **Free Hugging Face API** `#provTabHuggingFace`), model (`#modelSelect`), number of clips (`#clips`), and duration range (`#minDuration`–`#maxDuration`).
  5. Configure framing (**Split Screen** `#splitScreenToggle`, **Gaming Split** `#gamingSplitToggle`), captions (`#createLanguageSelect`, `#fontSelect`), and **Upscale Quality** (`#upscaleQuality`: `ultra`, `high`, `balanced`, or `fast`).
  6. Optionally enable **Watermark & Branding** (`#logoEnabled`), **Transparent Text Watermark** (`#watermarkTextEnabled`), or **Text Overlay** (`#textEnabled`).
  7. Click **Generate Shorts →** (`#createBtn`). Monitor progress in **Processing locally**, then preview, edit (`#featuredReview`), publish (`#featuredPublish`), or open the output folder (`#openOutput2`).
- **Helpful Note:** For quick 1-step clipping without advanced settings, use **Instant Clipping** (`#instant` -> `#btnStartInstantClip`).

#### Common User Phrasings This Answers
- "How do I clip a video into Shorts?"
- "Can you guide me on how do i clip a video into shorts"
- "Where do I find create studio?"

### Q2: How do I download a YouTube, Twitch, or Kick video?
- **Where in App:** Create Studio (`#youtubeUrl`) / Beta Lab (`#betaYtUrl`) / Instant (`#btnInstantFetchYt`)
- **Exact Steps:**
  1. In **Create Studio**, paste your YouTube link into `#youtubeUrl`.
  2. Select your desired resolution in the **Quality** dropdown (`#youtubeQuality`): `Best Available (4K / 1080p)` (`4320`), `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`).
  3. Click **Import video** (`#youtubeImport`).
  4. If you chose **Best Available (4K / 1080p)** (`4320`), Clipify AI uses the mobile InnerTube mechanism (`IOS` -> `ANDROID_VR` -> `ANDROID` -> `ANDROID_TESTSUITE`): it downloads the **video stream first** (`5%–70%`) using 2 MB chunked `Range` requests with exact `Content-Range` totals, then downloads the **audio stream** (`70%–90%`), and muxes them losslessly with FFmpeg (`-c copy`).
  5. If you chose **1080p**, **720p**, or **480p**, Clipify AI uses `yt-dlp` with real byte/ETA progress tracking and automatic bot-verification retries.
  6. For **Twitch** or **Kick** links, open **Beta Testing Lab** (`#beta`), click the **Twitch** or **Kick** platform pill (`.beta-platform-pill`), paste the URL into `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Helpful Note:** Click **Clear Cache** (`.btn-clear-cache-link`) next to the URL input anytime to delete previously downloaded YouTube cache files.

#### Common User Phrasings This Answers
- "How do I download a YouTube, Twitch, or Kick video?"
- "Can you guide me on how do i download a youtube, twitch, or kick video"
- "Where do I find create studio?"

### Q3: How do I clip a live stream or connect OBS?
- **Where in App:** Live Studio (`/live`)
- **Exact Steps:**
  1. Click **Live Studio** in the left sidebar (or open `http://127.0.0.1:5000/live`).
  2. **To clip a YouTube Live, Twitch, or Kick stream:** paste the stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
  3. **To connect OBS Studio directly (zero cloud delay):** click **OBS Setup** (`#btnObsGuide`), copy `#obsServerUrl` (`rtmp://127.0.0.1:1935/live`) and `#obsStreamKey` into **OBS -> Settings -> Stream -> Custom**, click **Start Listening for OBS** (`#btnConnectObs`) in Clipify AI, and start streaming in OBS.
  4. Use **▶ Live Video** (`#btnToggleLivePlayer`) or **📷 Snapshot** (`#btnToggleSnapshot`) to verify the feed, and watch **Speech Feed (WhisperX)** for live transcription.
  5. Click **⚡ Instant Clip (30s)** (`#btnInstantClip`) anytime to capture the last 30 seconds from the rolling buffer (`live_studio/buffer`), or turn on **Auto-Clipping** (`#toggleAutoClip` / `#btnLiveClipNow`) to capture highlights automatically at `#autoClipIntervalSelect`.
  6. Click **✨ RANK CLIPS AI** (`#btnRankClipsAi`) to score captured clips with your local AI model, then preview, generate descriptions (`#btnGenClipDesc`), or click **🎨 Open in Full Editor** (`#openFullEditorBtn`).
- **Helpful Note:** Live Studio enforces a minimum 10-second buffer gate before Instant Clip so you never get broken 2-second clips.

#### Common User Phrasings This Answers
- "How do I clip a live stream or connect OBS?"
- "Can you guide me on how do i clip a live stream or connect obs"
- "Where do I find live studio?"

### Q4: Where is the Beta features section and what does it do?
- **Where in App:** Left Sidebar -> Beta Testing Lab (`#beta`)
- **Exact Steps:**
  1. Look in the **left sidebar** and click **Beta** / **Beta Testing Lab** (`data-nav="beta"`).
  2. Inside **Beta Testing Lab**, you can import links from **YouTube**, **Twitch**, or **Kick** using the platform pills (`.beta-platform-pill`) and `#betaYtQuality` (`4320`, `1080`, `720`, `480`).
  3. Switch between 3 layout modes in `#betaLayout`: `gaming_split` (Gameplay Top + Webcam Bottom), `normal` (9:16 Center Focus), and `two_person` (2-Person Conversation Split).
  4. Drag the interactive **Split Ratio Slider** between **30% / 70%** and **70% / 30%**.
  5. Customize captions in the **Caption Playground**: position (`#betaCaptionPreset`: `center_seam`, `lower_safe`, `top_safe`), accent color (`#betaCaptionAccent`: `gold_yellow`, `lime_green`, `cyan_sky`, `coral_red`, `pink_lavender`), size (`#captionSizeDec` / `#captionSizeInc`), and 19 languages (`#betaLanguageSelect`, including `hi` and `hinglish`).
  6. Add and drag custom text (`#betaTextFont`) and watermarks (`#betaWatermarkPosition`) directly on the 9:16 preview stage, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Helpful Note:** Beta Lab is the best place to test multi-platform URLs (Twitch/Kick), custom split percentages, and interactive text/caption placement.

#### Common User Phrasings This Answers
- "Where is the Beta features section and what does it do?"
- "Can you guide me on where is the beta features section and what does it do"
- "Where do I find left sidebar -> beta testing lab?"

### Q5: Where and how do I update Clipify AI?
- **Where in App:** Sidebar / Header Update Badge -> Clipify AI Updates Modal (`#btnExecuteUpdate`)
- **Exact Steps:**
  1. Clipify AI checks GitHub Releases (`GET /api/updater/check`) automatically on startup.
  2. When a new version or patch is available, an **Update** badge highlights in the sidebar/header.
  3. Click the Update badge to open the **Clipify AI Updates** modal, then click **Update Now** (`#btnExecuteUpdate`).
  4. The app calls `POST /api/updater/apply`, downloads `update-v6.0.13.zip` from `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`, patches files in place, removes any legacy `platform/` folder, restarts cleanly via `_updater_restart.py` (`Win32_Process.Create`) in ~8–9 seconds, and auto-reloads the UI.
  5. On **Android**, the app checks GitHub Releases for the latest `Clipify.AI.vX.X.X.apk` and prompts to install the APK update in-app.
- **Helpful Note:** You do NOT need to re-download the full Windows installer `.exe` for hotfixes — `update-v6.0.13.zip` (~3.91 MB) updates everything in place.

#### Common User Phrasings This Answers
- "Where and how do I update Clipify AI?"
- "Can you guide me on where and how do i update clipify ai"
- "Where do I find sidebar / header update badge -> clipify ai updates modal?"

### Q6: How do I get Hindi captions written in English letters (Hinglish)?
- **Where in App:** Create Studio (`#createLanguageSelect`) & Beta Lab (`#betaLanguageSelect`)
- **Exact Steps:**
  1. In **Create Studio** (`/`), open the **Caption Language** dropdown (`#createLanguageSelect`) and select **`Hindi (Written in English / Hinglish)`** (`hinglish`).
  2. In **Beta Testing Lab** (`#beta`), open `#betaLanguageSelect` and select either **`Hindi (Written in English / Hinglish)`** (`hi`) or **`Hinglish (Hindi in English text)`** (`hinglish`).
  3. Clipify AI uses `hindi_transliterator.py` to convert Devanagari speech output (for example, `"तुम कहाँ से हो"`) into clean Latin/English-letter Hinglish captions (`"TUM KAHAN SE HO"`).
- **Helpful Note:** If speech is quiet or WhisperX VAD drops segments, `_fast_generate_captions()` automatically falls back to non-VAD transcription and segment-level word distribution so captions still render.

#### Common User Phrasings This Answers
- "How do I get Hindi captions written in English letters (Hinglish)?"
- "Can you guide me on how do i get hindi captions written in english letters (hinglish)"
- "Where do I find create studio?"

### Q7: How do I install Clipify AI on Windows using the installer?
- **Where in App:** Windows Installer (`Clipify.AI.Setup.6.0.13.exe`)
- **Exact Steps:**
  1. Download `Clipify.AI.Setup.6.0.13.exe` from `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`.
  2. If Windows Defender SmartScreen appears, click **More info** -> **Run anyway** (or run `1-Click-Unblock.bat` in the download folder to remove the browser quarantine flag).
  3. Follow the setup wizard to install the app, embedded Python 3.11 runtime (`runtime\`), FFmpeg/ffprobe, WhisperX, PyTorch, Kokoro TTS, and `yt-dlp`.
  4. Launch **Clipify AI** from the Desktop shortcut or Start Menu; it opens at `http://127.0.0.1:5000`.
- **Helpful Note:** To verify file integrity before running, run `Get-FileHash .\Clipify.AI.Setup.6.0.13.exe -Algorithm SHA256` in PowerShell.

#### Common User Phrasings This Answers
- "How do I install Clipify AI on Windows using the installer?"
- "Can you guide me on how do i install clipify ai on windows using the installer"
- "Where do I find windows installer?"

### Q8: How do I clone and run Clipify AI from GitHub source?
- **Where in App:** Developer Setup (`feature/cross-platform`)
- **Exact Steps:**
  1. Clone the repository: `git clone https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git` and enter the folder.
  2. Switch to the active branch: `git checkout feature/cross-platform`.
  3. Create a Python 3.11 (64-bit) virtual environment: `py -3.11 -m venv .venv` and activate `.\.venv\Scripts\Activate.ps1`.
  4. Install dependencies: `pip install -r requirements-runtime.txt` (or install CUDA 12.4 PyTorch wheels from `https://download.pytorch.org/whl/cu124` for NVIDIA GPUs).
  5. Pull a local Ollama model: `ollama pull qwen2.5:3b` (or `qwen3:4b`).
  6. Start the server: `python app.py` (or `start_clipify.bat`) and open `http://127.0.0.1:5000`.
- **Helpful Note:** Python 3.11 x64 is required because `torch==2.8.0`, `whisperx==3.8.6`, `clipsai==0.2.1`, `mediapipe==1.0.1`, and `kokoro==0.9.4` are pinned to CPython 3.11.

#### Common User Phrasings This Answers
- "How do I clone and run Clipify AI from GitHub source?"
- "Can you guide me on how do i clone and run clipify ai from github source"
- "Where do I find developer setup?"

### Q9: How do I create faceless story Shorts with AI voiceover?
- **Where in App:** Narrate Studio (`/narrate`)
- **Exact Steps:**
  1. Click **Narrate** in the left sidebar (or visit `http://127.0.0.1:5000/narrate`).
  2. Set **Target Duration** (`#targetDuration`) and select an Ollama model in `#scriptModel`.
  3. Write a script in `#scriptInput`, click **Random** (`#randomScript`), or enter a topic in `#scriptPrompt` and click **Generate with AI** (`#generateScript`). You can also polish drafts with **Improve with AI** (`#improveScript`).
  4. Pick a Kokoro ONNX neural voice (**Heart**, **Bella**, **Adam**, **Michael**, **Sarah**, **Nicole**), adjust **Voice Speed** (`#voiceSpeed`), and click to preview.
  5. Choose a background gameplay clip (or click **⬇ Download Additional Videos (62)** `#btnDownloadExtra`, or upload `#customVideo`).
  6. Set caption size (`#captionSize`) and click **Generate narrated Short ↗** (`#generateNarrate`).
- **Helpful Note:** Past renders are saved under **Narration history** (`#refreshHistory`) and can be shared via **🚀 Share / Publish** (`#narratePublish`).

#### Common User Phrasings This Answers
- "How do I create faceless story Shorts with AI voiceover?"
- "Can you guide me on how do i create faceless story shorts with ai voiceover"
- "Where do I find narrate studio?"

### Q10: How do I edit, crop, watermark, or add text to a finished Short?
- **Where in App:** 9:16 Video Editor (`#editor`)
- **Exact Steps:**
  1. Click **Open in Editor →** (`#featuredReview`) after rendering, or click **Editor** (`#editor`) in the left sidebar and choose a clip from **Clipped Shorts Gallery**.
  2. Use **Pan X** (`#editorPanX`), **Pan Y** (`#editorPanY`), **Zoom** (`#editorZoom`), and **Split Ratio** (`#editorSplitRatio`) to fine-tune framing, or click **Reset Auto** (`#resetFramingBtn`).
  3. Enable **Logo** (`#editorLogoEnabled`) to upload a watermark (`#editorLogoInput`), adjust size/opacity/margin, and remove solid backgrounds via chroma-key (`#editorLogoBgRemove`).
  4. Toggle captions (`#editorCaptionsToggle`), resize caption font (`#editorCapSizeMinus` / `#editorCapSizePlus`), or enable timed text overlays (`#editorTextEnabled`).
  5. Click **Apply to Finished Short →** (`#applyEditorBrandingMain`) to re-render the Short with your edits.
- **Helpful Note:** You can also publish directly from the editor using **🚀 Share / Publish** (`#reviewPublish`).

#### Common User Phrasings This Answers
- "How do I edit, crop, watermark, or add text to a finished Short?"
- "Can you guide me on how do i edit, crop, watermark, or add text to a finished short"
- "Where do I find 9:16 video editor?"

### Q11: How do I switch between GPU (NVIDIA CUDA / Intel QSV) and CPU?
- **Where in App:** Top Header GPU Cockpit (`#gpuDropdownBtn`)
- **Exact Steps:**
  1. Click the **GPU** dropdown button (`#gpuDropdownBtn`) in the top header bar (available on Create, Live Studio, and Narrate).
  2. Choose your preferred compute device (NVIDIA CUDA GPU, Intel Quick Sync / Integrated, or Multi-Core CPU).
  3. Clipify AI calls `POST /api/system/gpus/select` and applies the selection immediately without requiring an app restart.
- **Helpful Note:** During transcription alignment, Wav2Vec2 phoneme matching intentionally runs multi-threaded on CPU to reserve VRAM for your Ollama LLM.

#### Common User Phrasings This Answers
- "How do I switch between GPU (NVIDIA CUDA / Intel QSV) and CPU?"
- "Can you guide me on how do i switch between gpu (nvidia cuda / intel qsv) and cpu"
- "Where do I find top header gpu cockpit?"

### Q12: How do I manage AI models (Ollama or Hugging Face)?
- **Where in App:** Model Hub (`#models` / `#btnOpenModelHub`)
- **Exact Steps:**
  1. Click **Model Hub** in the sidebar or **✦ Hub** (`#btnOpenModelHub`) in Create Studio.
  2. For **Local Ollama**, click **🔍 Search PC** (`#scanModelsBtn`) to detect installed models, or type a model name (e.g., `qwen2.5:3b`, `qwen3:4b`, `llama3.2`, `deepseek-r1`) into `#ollamaDownloadInput` and click **⬇ Pull** (`#btnDownloadOllama`).
  3. For **Cloud / Zero-VRAM mode**, switch to **☁ Free Hugging Face API** (`#provTabHuggingFace`), select a model (`#hfModelSelect`), paste your HF token (`#hfTokenInput`), and click **Verify Token** (`#btnVerifyHfToken`).
- **Helpful Note:** If `qwen2.5:3b` or `qwen3:4b` is installed, Clipify AI uses it automatically for highlight scoring, AI titles, descriptions, hashtags, and Clippy AI chat.

#### Common User Phrasings This Answers
- "How do I manage AI models (Ollama or Hugging Face)?"
- "Can you guide me on how do i manage ai models (ollama or hugging face)"
- "Where do I find model hub?"

### Q13: How do I move Clipify AI storage or clear cached downloads?
- **Where in App:** Storage Manager (`#storage`) & Clear Cache
- **Exact Steps:**
  1. Click **Storage** (`#storage`) in the left sidebar to open **Storage Locations**.
  2. Inspect disk usage and change folders for **Workspace & Output**, **Ollama Models (`OLLAMA_MODELS`)**, or **AI & Whisper Caches (`HF_HOME`)**.
  3. To delete temporary downloaded YouTube footage, click **Clear Cache** (`.btn-clear-cache-link`) next to the YouTube URL input in Create Studio.
- **Helpful Note:** When uninstalling via the Windows uninstaller (`uninstall_app.py`), checkboxes (`#optOutputs`, `#optOllama`, `#optCache`) let you choose whether to keep or delete each folder.

#### Common User Phrasings This Answers
- "How do I move Clipify AI storage or clear cached downloads?"
- "Can you guide me on how do i move clipify ai storage or clear cached downloads"
- "Where do I find storage manager?"

### Q14: How do I use the Android mobile app?
- **Where in App:** Android APK (`Clipify.AI.v6.0.13.apk`)
- **Exact Steps:**
  1. Install `Clipify.AI.v6.0.13.apk` from the `v6.0.13` GitHub Release on Android 8.0+.
  2. Pick a video from your Gallery or paste a YouTube URL, select your desired download quality (`4320`, `1080`, `720`, `480`), and generate `1080x1920` Shorts on-device.
  3. YouTube downloads run natively via `YouTubeStreamDownloader.kt` (InnerTube + VISIONOS HLS + 2 MB Range chunking + `MediaMuxer`), and gaming split-screen uses Google ML Kit face detection.
  4. Rendered Shorts are saved to `Movies/ClipifyAI`, and `DesktopSyncClient` can sync with your PC over Wi-Fi LAN or USB ADB reverse.
- **Helpful Note:** The Android app also supports custom logo/image selection (`onShowFileChooser`), Hindi/Hinglish captions, and in-app APK updates.

#### Common User Phrasings This Answers
- "How do I use the Android mobile app?"
- "Can you guide me on how do i use the android mobile app"
- "Where do I find android apk?"

### Q15: How do I reuse existing subtitles (.srt / .vtt / .ass) to skip WhisperX?
- **Where in App:** Create Studio -> `useExistingTranscriptToggle`
- **Exact Steps:**
  1. In **Create Studio** (`/`), under **02 AI & Generation Settings**, enable **Reuse Existing Transcriptions** (`#useExistingTranscriptToggle`).
  2. Place a matching `.srt`, `.vtt`, or `.ass` subtitle file next to your video, or use a video container (`.mkv`/`.mp4`) that already contains an embedded subtitle track.
  3. Clipify AI extracts the existing subtitles via `ffprobe`/`ffmpeg` and skips running WhisperX, dramatically speeding up clipping on long videos.
- **Helpful Note:** Ideal for multi-hour VODs or movies that already have clean subtitles.

#### Common User Phrasings This Answers
- "How do I reuse existing subtitles (.srt / .vtt / .ass) to skip WhisperX?"
- "Can you guide me on how do i reuse existing subtitles (.srt / .vtt / .ass) to skip whisperx"
- "Where do I find create studio -> `useexistingtranscripttoggle`?"

### Q16: How do I use Clippy AI Assistant?
- **Where in App:** Right-Edge Toggle (`‹`)
- **Exact Steps:**
  1. Click the flush right-edge toggle button (`‹`) on any page of Clipify AI.
  2. Ask Clippy AI about features, live clipping, captions, or errors in plain English.
  3. Clippy routes your question to your fastest local Ollama model (`/api/clippy/chat`) and can deep-link directly to sections like Live Studio (`/live`) or Narrate Studio (`/narrate`).
- **Helpful Note:** Clippy AI runs 100% locally via Ollama — no external chat API keys required.

#### Common User Phrasings This Answers
- "How do I use Clippy AI Assistant?"
- "Can you guide me on how do i use clippy ai assistant"
- "Where do I find right-edge toggle?"


---
## 18. Complete REST API Reference (`app.py`)

All endpoints are served by the local Flask server at `http://127.0.0.1:5000`.

### `GET /`
- **Description:** Serve main Create Studio / Instant / Beta / Projects / Editor / Trending / Model Hub / Storage SPA (`templates/index.html`).
- **Base URL Example:** `http://127.0.0.1:5000/`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /narrate`
- **Description:** Serve Faceless Narration Studio (`templates/narrate.html`).
- **Base URL Example:** `http://127.0.0.1:5000/narrate`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /live`
- **Description:** Serve Live Studio real-time stream clipper (`templates/live.html`).
- **Base URL Example:** `http://127.0.0.1:5000/live`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/health`
- **Description:** Return server health status, `ok`, `pid`, `port`, `version`, `app_dir`, `user_data_dir`, `ollama`, `model`, `models`, and `runtime` diagnostics.
- **Base URL Example:** `http://127.0.0.1:5000/api/health`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/diagnostic`
- **Description:** Return detailed system diagnostic report (Python runtime, FFmpeg/ffprobe, GPU, Ollama, WhisperX availability).
- **Base URL Example:** `http://127.0.0.1:5000/api/diagnostic`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/system/gpus`
- **Description:** Detect and list available compute devices (NVIDIA CUDA, Intel QSV, CPU).
- **Base URL Example:** `http://127.0.0.1:5000/api/system/gpus`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/system/gpus/select`
- **Description:** Switch active GPU/compute backend (`gpu_id`) at runtime without restarting.
- **Base URL Example:** `http://127.0.0.1:5000/api/system/gpus/select`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/upload-chunk`
- **Description:** Resilient 8 MB chunked local video upload supporting 18.8 GB+ files without `%TEMP%` spooling.
- **Base URL Example:** `http://127.0.0.1:5000/api/upload-chunk`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/upload`
- **Description:** Standard multipart video file upload for smaller local files.
- **Base URL Example:** `http://127.0.0.1:5000/api/upload`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/import-youtube`
- **Description:** Download YouTube/Twitch/Kick video by URL & `quality` (`4320` uses mobile InnerTube video-first -> audio -> FFmpeg `-c copy` mux; `<=1080` uses `yt-dlp`).
- **Base URL Example:** `http://127.0.0.1:5000/api/import-youtube`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/status/<job_id>`
- **Description:** Poll job progress (`0–100%`), `stage`, `detail`, `status`, `filename`, `outputs`, and recent `events` logs.
- **Base URL Example:** `http://127.0.0.1:5000/api/status/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/events/<job_id>`
- **Description:** Stream or fetch full job log events for a project.
- **Base URL Example:** `http://127.0.0.1:5000/api/events/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/start`
- **Description:** Start the AI clipping pipeline (`main.py`) on an uploaded/imported job with chosen mode, model, clip count, duration, layout, captions, and upscaler profile.
- **Base URL Example:** `http://127.0.0.1:5000/api/start`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /media/<job_id>/<filename>`
- **Description:** Serve rendered Short MP4 or media file for a job.
- **Base URL Example:** `http://127.0.0.1:5000/media/<job_id>/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/upload-logo/<job_id>`
- **Description:** Upload a project-specific PNG/logo watermark.
- **Base URL Example:** `http://127.0.0.1:5000/api/upload-logo/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/logo/<job_id>`
- **Description:** Retrieve the uploaded project logo.
- **Base URL Example:** `http://127.0.0.1:5000/api/logo/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/upload-logo`
- **Description:** Upload a global default logo watermark.
- **Base URL Example:** `http://127.0.0.1:5000/api/upload-logo`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/global-logo`
- **Description:** Retrieve the global default logo watermark.
- **Base URL Example:** `http://127.0.0.1:5000/api/global-logo`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/apply-branding/<job_id>`
- **Description:** Apply or re-render Editor pan/zoom/split, logo watermark, chroma-key, captions, and timed text overlays onto a finished Short.
- **Base URL Example:** `http://127.0.0.1:5000/api/apply-branding/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/beta/apply-text`
- **Description:** Apply interactive Beta Lab timed text and watermark overlays on the 9:16 canvas.
- **Base URL Example:** `http://127.0.0.1:5000/api/beta/apply-text`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/instant/upload`
- **Description:** Upload a video directly into Instant Clipping fast mode.
- **Base URL Example:** `http://127.0.0.1:5000/api/instant/upload`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/instant/start`
- **Description:** Start Instant 9:16 Clipping fast-mode pipeline.
- **Base URL Example:** `http://127.0.0.1:5000/api/instant/start`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/instant/status/<job_id>`
- **Description:** Poll Instant Clipping job progress and outputs.
- **Base URL Example:** `http://127.0.0.1:5000/api/instant/status/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/metadata/<job_id>/<filename>`
- **Description:** Fetch AI-generated viral title, description, hashtags, and tags for a rendered Short.
- **Base URL Example:** `http://127.0.0.1:5000/api/metadata/<job_id>/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/trending/<platform>`
- **Description:** Fetch trending streams and gameplay videos for `youtube`, `twitch`, or `kick` via `trending_service.py`.
- **Base URL Example:** `http://127.0.0.1:5000/api/trending/<platform>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/status`
- **Description:** Get current Live Studio session status, rolling buffer metrics, and connection state.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/status`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/connect`
- **Description:** Connect Live Studio to a YouTube Live, Twitch, Kick URL or OBS RTMP ingest.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/connect`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/preferences`
- **Description:** Update Live Studio editing preferences (auto-clip interval, sensitivity, captions, language, gaming layout, custom text).
- **Base URL Example:** `http://127.0.0.1:5000/api/live/preferences`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/disconnect`
- **Description:** Disconnect active Live Studio stream/RTMP session.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/disconnect`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/clips`
- **Description:** List all captured Live Studio clips.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/instant-clip`
- **Description:** Capture an instant 15s/30s/60s highlight Short from the active rolling buffer.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/instant-clip`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/batch-clip`
- **Description:** Generate multiple highlight clips from the rolling buffer.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/batch-clip`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `DELETE /api/live/clips/<clip_id>`
- **Description:** Delete a specific Live Studio clip.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/<clip_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/clips/batch-delete`
- **Description:** Batch delete selected Live Studio clips.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/batch-delete`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/clips/<clip_id>/update`
- **Description:** Update title, category, or overlay text metadata of a Live Studio clip.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/<clip_id>/update`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/clips/<clip_id>/generate-description`
- **Description:** Generate an AI title, description, and hashtags for a Live Studio clip.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/<clip_id>/generate-description`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/live/clips/rank`
- **Description:** Start AI ranking across captured Live Studio clips.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/rank`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/clips/rank/status`
- **Description:** Poll Live Studio AI clip ranking status and logs.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/rank/status`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/clips/ranked`
- **Description:** Retrieve AI-ranked Live Studio clips ordered by score.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/clips/ranked`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/transcript`
- **Description:** Get recent live WhisperX speech transcript segments.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/transcript`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/console`
- **Description:** Get Live Studio console logs.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/console`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/obs-config`
- **Description:** Get OBS Studio RTMP server URL (`rtmp://127.0.0.1:1935/live`) and stream key.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/obs-config`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/media/<filename>`
- **Description:** Serve a rendered Live Studio clip MP4.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/media/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/live/preview-frame`
- **Description:** Fetch a live JPEG snapshot frame from the active stream.
- **Base URL Example:** `http://127.0.0.1:5000/api/live/preview-frame`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/videos`
- **Description:** List available background gameplay videos for Narrate Studio.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/videos`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/extra-clips`
- **Description:** Check availability of downloadable extra background gameplay packs (62 clips).
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/extra-clips`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/download-extra`
- **Description:** Download additional background gameplay video packs for Narrate Studio.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/download-extra`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/download-extra-status`
- **Description:** Poll progress of extra background clip pack download.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/download-extra-status`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/library`
- **Description:** Switch or refresh the Narrate Studio background clips folder.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/library`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/voices`
- **Description:** List available Kokoro ONNX neural TTS voices.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/voices`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/preview-voice`
- **Description:** Synthesize or serve cached Kokoro voice preview audio.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/preview-voice`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/preview-media/<filename>`
- **Description:** Serve synthesized voice preview WAV/MP3.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/preview-media/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/upload`
- **Description:** Upload custom background footage for Narrate Studio.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/upload`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/media/<filename>`
- **Description:** Serve a Narrate background video.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/media/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/thumbnail/<clip_id>`
- **Description:** Serve thumbnail image for a Narrate background clip.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/thumbnail/<clip_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/improve`
- **Description:** Use local Ollama AI to rewrite/improve a narration script.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/improve`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/script`
- **Description:** Generate a new narration script from a topic prompt.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/script`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/random-script`
- **Description:** Generate a random viral story narration script.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/random-script`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/narrate/generate`
- **Description:** Render a complete narrated 9:16 Short with Kokoro audio, background footage, and burned captions.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/generate`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/status/<job_id>`
- **Description:** Poll Narrate Studio render job progress.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/status/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/result-media/<job_id>/<filename>`
- **Description:** Serve finished Narrate Studio Short MP4.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/result-media/<job_id>/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/narrate/history`
- **Description:** List previously generated Narrate Studio Shorts.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/history`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `DELETE /api/narrate/history/<job_id>`
- **Description:** Delete a Narrate Studio history item.
- **Base URL Example:** `http://127.0.0.1:5000/api/narrate/history/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/publish/platforms`
- **Description:** List supported social publishing targets.
- **Base URL Example:** `http://127.0.0.1:5000/api/publish/platforms`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/publish/credentials`
- **Description:** Save or verify social platform publishing credentials.
- **Base URL Example:** `http://127.0.0.1:5000/api/publish/credentials`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/publish/upload`
- **Description:** Publish/upload a finished Short with title, description, and privacy settings.
- **Base URL Example:** `http://127.0.0.1:5000/api/publish/upload`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/models`
- **Description:** List currently available local Ollama models.
- **Base URL Example:** `http://127.0.0.1:5000/api/models`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET/POST /api/models/scan`
- **Description:** Scan the PC for installed Ollama models and refresh the model list.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/scan`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/models/config`
- **Description:** Get current AI provider & model configuration.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/config`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/models/config`
- **Description:** Save active AI provider (Ollama or HuggingFace) and model selection.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/config`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/models/verify-hf`
- **Description:** Verify a Hugging Face API token and model access.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/verify-hf`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/models/huggingface/verify`
- **Description:** Verify Hugging Face Serverless Inference API token & selected model.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/huggingface/verify`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/models/ollama/download`
- **Description:** Pull a new Ollama model by tag with background progress tracking.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/ollama/download`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/models/ollama/download-status`
- **Description:** Poll Ollama model pull progress.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/ollama/download-status`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/models/ollama/delete`
- **Description:** Delete a local Ollama model to free disk space.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/ollama/delete`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/models/ollama/details`
- **Description:** Inspect metadata/parameters/size of an installed Ollama model.
- **Base URL Example:** `http://127.0.0.1:5000/api/models/ollama/details`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/storage/config`
- **Description:** Get current paths and disk usage for Workspace/Output, `OLLAMA_MODELS`, and `HF_HOME`.
- **Base URL Example:** `http://127.0.0.1:5000/api/storage/config`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/storage/browse`
- **Description:** Open native folder browser dialog to pick a new storage path.
- **Base URL Example:** `http://127.0.0.1:5000/api/storage/browse`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/storage/update`
- **Description:** Update storage folder paths and migrate/configure directories.
- **Base URL Example:** `http://127.0.0.1:5000/api/storage/update`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/fonts`
- **Description:** List available caption fonts (`Montserrat`, `The Bold Font`, `Komika Axis`, `Anton`).
- **Base URL Example:** `http://127.0.0.1:5000/api/fonts`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/projects`
- **Description:** List all projects in the Projects archive.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/projects/<job_id>/rename`
- **Description:** Rename a saved project.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/<job_id>/rename`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `DELETE /api/projects/<job_id>`
- **Description:** Move a project to Recently Deleted trash.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/projects/trash`
- **Description:** List projects currently in Recently Deleted.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/trash`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/projects/<job_id>/restore`
- **Description:** Restore a project from Recently Deleted.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/<job_id>/restore`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/projects/<job_id>`
- **Description:** Get full details and outputs for a single project.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/assets/<job_id>`
- **Description:** List input, output, and branding assets for a project.
- **Base URL Example:** `http://127.0.0.1:5000/api/assets/<job_id>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /project-media/<job_id>/<folder>/<filename>`
- **Description:** Serve project asset file.
- **Base URL Example:** `http://127.0.0.1:5000/project-media/<job_id>/<folder>/<filename>`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/projects/sync`
- **Description:** Sync project list/state across desktop and mobile.
- **Base URL Example:** `http://127.0.0.1:5000/api/projects/sync`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET/POST /api/open-input-folder`
- **Description:** Open the job's input folder in Windows Explorer.
- **Base URL Example:** `http://127.0.0.1:5000/api/open-input-folder`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET/POST /api/open-output-folder`
- **Description:** Open the job's output folder in Windows Explorer.
- **Base URL Example:** `http://127.0.0.1:5000/api/open-output-folder`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/cache/status`
- **Description:** Get total size and file count of cached YouTube downloads and temp files.
- **Base URL Example:** `http://127.0.0.1:5000/api/cache/status`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/cache/clear`
- **Description:** Delete cached downloaded videos and temporary files.
- **Base URL Example:** `http://127.0.0.1:5000/api/cache/clear`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/updater/check`
- **Description:** Check GitHub Releases (`v6.0.13`+) for available in-app updates.
- **Base URL Example:** `http://127.0.0.1:5000/api/updater/check`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/updater/apply`
- **Description:** Download `update-v6.0.13.zip`, patch files in-place, clean legacy `platform/`, and restart via `_updater_restart.py`.
- **Base URL Example:** `http://127.0.0.1:5000/api/updater/apply`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `GET /api/clippy/model`
- **Description:** Get the active Ollama model used by Clippy AI.
- **Base URL Example:** `http://127.0.0.1:5000/api/clippy/model`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).

### `POST /api/clippy/chat`
- **Description:** Send a chat message to Clippy AI assistant and receive guidance + optional deep-link navigation.
- **Base URL Example:** `http://127.0.0.1:5000/api/clippy/chat`
- **Auth:** Localhost / LAN (no cloud API key required; Hugging Face / Social Publish credentials are optional).


---
## 19. Complete UI Element, Control & File Reference

### 19.1 UI Controls by Section

#### `#youtubeUrl` — Create Studio (`/`, `#create`)
- **Purpose:** URL input for YouTube video import.
- **Location:** Create Studio (`/`, `#create`)

#### `#youtubeQuality` — Create Studio (`/`, `#create`)
- **Purpose:** Video quality dropdown: `4320` (Best 4K/1080p mobile video+audio mode), `1080`, `720`, `480`.
- **Location:** Create Studio (`/`, `#create`)

#### `#youtubeImport` — Create Studio (`/`, `#create`)
- **Purpose:** Button (`Import video`) that starts `/api/import-youtube`.
- **Location:** Create Studio (`/`, `#create`)

#### `.btn-clear-cache-link` — Create Studio (`/`, `#create`)
- **Purpose:** Button (`Clear Cache`) that clears cached downloaded YouTube footage.
- **Location:** Create Studio (`/`, `#create`)

#### `#videoInput` — Create Studio (`/`, `#create`)
- **Purpose:** Local file input / drag-and-drop supporting 18.8 GB+ 8 MB chunked uploads.
- **Location:** Create Studio (`/`, `#create`)

#### `#modelSelect` — Create Studio (`/`, `#create`)
- **Purpose:** Local Ollama LLM selector (e.g. `qwen2.5:3b`, `qwen3:4b`).
- **Location:** Create Studio (`/`, `#create`)

#### `#provTabOllama / #provTabHuggingFace` — Create Studio (`/`, `#create`)
- **Purpose:** Switch between Local Ollama and Free Hugging Face Serverless API.
- **Location:** Create Studio (`/`, `#create`)

#### `#hfModelSelect / #hfTokenInput / #btnVerifyHfToken` — Create Studio (`/`, `#create`)
- **Purpose:** Hugging Face model selector, token input, and verification button.
- **Location:** Create Studio (`/`, `#create`)

#### `#clips / #minDuration / #maxDuration` — Create Studio (`/`, `#create`)
- **Purpose:** Target clip count and min/max Short duration in seconds.
- **Location:** Create Studio (`/`, `#create`)

#### `#splitScreenToggle / #gamingSplitToggle` — Create Studio (`/`, `#create`)
- **Purpose:** Enable 2-person split screen (with solo fallback) or Gaming split (gameplay top + webcam bottom).
- **Location:** Create Studio (`/`, `#create`)

#### `#fastWhisperToggle / #useExistingTranscriptToggle` — Create Studio (`/`, `#create`)
- **Purpose:** Enable faster WhisperX mode or reuse existing `.srt`/`.vtt`/`.ass`/embedded subtitles.
- **Location:** Create Studio (`/`, `#create`)

#### `#createLanguageSelect` — Create Studio (`/`, `#create`)
- **Purpose:** Caption language selector (`auto`, `en`, `hinglish`, `es`, `pt`, `fr`, `de`, `ja`, `ko`, `ar`).
- **Location:** Create Studio (`/`, `#create`)

#### `#fontSelect` — Create Studio (`/`, `#create`)
- **Purpose:** Caption font selector (`Montserrat`, `The Bold Font`, `Komika Axis`, `Anton`, or `none`).
- **Location:** Create Studio (`/`, `#create`)

#### `#upscaleQuality` — Create Studio (`/`, `#create`)
- **Purpose:** Anti-Burst Lanczos Upscaler profile (`ultra`, `high`, `balanced`, `fast`).
- **Location:** Create Studio (`/`, `#create`)

#### `#logoEnabled / #logoInput / #logoBgRemove` — Create Studio (`/`, `#create`)
- **Purpose:** Custom logo watermark upload, opacity/size/margin, and chroma-key background removal.
- **Location:** Create Studio (`/`, `#create`)

#### `#watermarkTextEnabled / #textEnabled` — Create Studio (`/`, `#create`)
- **Purpose:** Transparent text watermark and timed text overlay controls.
- **Location:** Create Studio (`/`, `#create`)

#### `#createBtn` — Create Studio (`/`, `#create`)
- **Purpose:** Button (`Generate Shorts →`) that launches the clipping job (`/api/start`).
- **Location:** Create Studio (`/`, `#create`)

#### `#gpuDropdownBtn` — Top Header
- **Purpose:** Dynamic GPU Cockpit to switch NVIDIA CUDA, Intel QSV, and CPU.
- **Location:** Top Header

#### `.beta-platform-pill` — Beta Lab (`#beta`)
- **Purpose:** Choose `YouTube`, `Twitch`, or `Kick` for Beta link import.
- **Location:** Beta Lab (`#beta`)

#### `#betaYtUrl / #betaYtQuality / #betaYtImportBtn` — Beta Lab (`#beta`)
- **Purpose:** Beta URL input, quality selector (`4320`/`1080`/`720`/`480`), and `Fetch Link` button.
- **Location:** Beta Lab (`#beta`)

#### `#betaLayout` — Beta Lab (`#beta`)
- **Purpose:** Layout selector: `gaming_split`, `normal`, `two_person`.
- **Location:** Beta Lab (`#beta`)

#### `#betaLanguageSelect` — Beta Lab (`#beta`)
- **Purpose:** 19-language selector including `hi` & `hinglish` transliteration.
- **Location:** Beta Lab (`#beta`)

#### `#betaCaptionPreset / #betaCaptionAccent` — Beta Lab (`#beta`)
- **Purpose:** Caption position (`center_seam`, `lower_safe`, `top_safe`) and accent color (`gold_yellow`, `lime_green`, `cyan_sky`, `coral_red`, `pink_lavender`).
- **Location:** Beta Lab (`#beta`)

#### `#betaRunPipelineBtn` — Beta Lab (`#beta`)
- **Purpose:** Button (`⚡ Run Beta AI Pipeline →`) to render with Beta Lab settings.
- **Location:** Beta Lab (`#beta`)

#### `#liveSourceUrl / #streamQualitySelect / #btnConnectStream` — Live Studio (`/live`)
- **Purpose:** Connect YouTube Live, Twitch, or Kick stream.
- **Location:** Live Studio (`/live`)

#### `#obsServerUrl / #obsStreamKey / #btnConnectObs` — Live Studio (`/live`)
- **Purpose:** OBS Studio RTMP ingest (`rtmp://127.0.0.1:1935/live`).
- **Location:** Live Studio (`/live`)

#### `#btnInstantClip / #toggleAutoClip / #btnRankClipsAi` — Live Studio (`/live`)
- **Purpose:** Capture 30s instant clip, toggle auto-clipping, or AI-rank captured clips.
- **Location:** Live Studio (`/live`)

#### `#scriptPrompt / #generateScript / #improveScript / #randomScript` — Narrate (`/narrate`)
- **Purpose:** AI script generation, improvement, and random viral story prompts.
- **Location:** Narrate (`/narrate`)

#### `#voiceSearch / #voiceSpeed / #generateNarrate` — Narrate (`/narrate`)
- **Purpose:** Kokoro neural voice selection, speed, and Short rendering.
- **Location:** Narrate (`/narrate`)

#### `#editorPanX / #editorPanY / #editorZoom / #editorSplitRatio` — Editor (`#editor`)
- **Purpose:** Interactive 9:16 framing controls and `#applyEditorBrandingMain` export.
- **Location:** Editor (`#editor`)

#### `#btnExecuteUpdate` — Updater Modal
- **Purpose:** Button (`Update Now`) that downloads `update-v6.0.13.zip` and restarts in ~8–9s.
- **Location:** Updater Modal

### 19.2 Key Repository Files & Scripts

#### `app.py`
- **Role:** Main Flask web application, REST APIs, chunked upload, YouTube mobile/yt-dlp downloader, job queue, updater, GPU/storage/model endpoints.

#### `main.py`
- **Role:** Core clipping pipeline: WhisperX transcription, Ollama viral ranking, MTCNN/MediaPipe face tracking, split layouts, Lanczos upscaler, ASS captions, CLI runner.

#### `hindi_transliterator.py`
- **Role:** Devanagari-to-Latin (Hinglish) transliteration engine for Hindi captions written in English text.

#### `trending_service.py`
- **Role:** Fetches trending streams and gameplay videos for YouTube, Twitch, and Kick.

#### `uninstall_app.py`
- **Role:** Standalone Black & White animated Windows uninstaller (`templates/uninstall.html`).

#### `version.json`
- **Role:** Stores current release version (`"v6.0.13"`).

#### `requirements-runtime.txt`
- **Role:** Pinned Tier-B Python 3.11 ML runtime dependencies (`torch==2.8.0`, `whisperx==3.8.6`, `clipsai==0.2.1`, `kokoro==0.9.4`, `mediapipe==1.0.1`, `yt-dlp`).

#### `create_update_zip.py`
- **Role:** Packages `update-v6.0.13.zip` for 1-click in-app updates.

#### `sync_android_assets.py`
- **Role:** Syncs `static/` assets and renders HTML templates into `android/app/src/main/assets/www/`.

#### `stage_installer_payload.py`
- **Role:** Stages files for building the Windows Inno Setup installer.

#### `1-Click-Unblock.bat`
- **Role:** Removes Windows Mark-of-the-Web quarantine flag from `*.exe` installers.

#### `Trust-Clipify.bat`
- **Role:** Installs `Clipify_AI_CodeSigning.cer` into current user Trusted Publishers store.

#### `start_clipify.bat / run_web.bat / start_web.bat`
- **Role:** Windows batch helpers to launch `app.py` at `http://127.0.0.1:5000`.

#### `live/studio_manager.py`
- **Role:** Singleton coordinator for Live Studio ingestion, rolling buffer, transcription, highlight detection, and clip ranking.

#### `live/rolling_buffer.py`
- **Role:** Maintains configurable rolling disk buffer of live stream segments for instant/auto clipping.

#### `live/stream_connector.py`
- **Role:** Connects to YouTube Live, Twitch, Kick, and OBS RTMP (`rtmp://127.0.0.1:1935/live`).

#### `live/highlight_detector.py`
- **Role:** Analyzes audio energy, speech excitement, and keywords to detect live highlight candidates.

#### `live/clip_generator.py`
- **Role:** Renders 9:16 vertical Shorts from live stream buffer snapshots.

#### `clipify/platform/gpu_manager.py`
- **Role:** Detects NVIDIA CUDA, Intel QSV, and CPU devices and applies active GPU selection.

#### `clipify/platform/ollama_adapter.py`
- **Role:** Interacts with local Ollama API (`http://127.0.0.1:11434`).

#### `clipify/platform/binary_locator.py`
- **Role:** Locates `ffmpeg.exe`, `ffprobe.exe`, `yt-dlp`, and runtime Python binaries.

#### `android/app/src/main/java/dev/sherlock/clipifyai/network/YouTubeStreamDownloader.kt`
- **Role:** On-device Android YouTube InnerTube + VISIONOS HLS + 2 MB Range downloader & MediaMuxer.

### 19.3 CLI Arguments (`main.py`)

- **`--auto`**: Run in non-interactive automated mode.
- **`--clips <N>`**: Maximum number of Shorts to create per video (default: `2`).
- **`--min-duration <SEC>`**: Minimum Short duration in seconds.
- **`--max-duration <SEC>`**: Maximum Short duration in seconds.
- **`--self-test`**: Verify local dependencies, FFmpeg, runtime, and pipeline health.

---
## 20. Comprehensive Troubleshooting & Error Resolution Runbooks

### Runbook 1: YouTube download stuck at 84% with fake total size or Failed to fetch
- **Root Cause:** Legacy `yt-dlp` HLS/fragment size estimates sometimes reported a smaller or changing total byte size, stalling UI progress at 84% or failing at merge.
- **Resolution Steps:**
  1. Click **Update** in Clipify AI to apply the latest `v6.0.13` `update-v6.0.13.zip`.
  2. For **Best Available (4K / 1080p)** (`4320`), Clipify AI now uses the mobile InnerTube mechanism (`IOS` / `ANDROID_VR` / `ANDROID` / `ANDROID_TESTSUITE`) with exact `Content-Range` byte totals, downloading video first (`5%–70%`) then audio (`70%–90%`), and muxing losslessly with FFmpeg.
  3. For `1080p` / `720p` / `480p`, `app.py` now computes real ETA-based progress and includes automatic bot-check retries (`--cookies-from-browser edge/chrome` and `android_vr`).
  4. If a video is age-restricted or requires login cookies, export a Netscape `cookies.txt` or `youtube_cookies.txt` into the Clipify AI app folder or user data directory.

### Runbook 2: YouTube asks for bot verification ('Sign in to confirm you are not a bot')
- **Root Cause:** YouTube rate-limited or flagged an unauthenticated desktop `yt-dlp` request.
- **Resolution Steps:**
  1. Switch `#youtubeQuality` (or `#betaYtQuality`) to **Best Available (4K / 1080p)** (`4320`), which uses mobile InnerTube clients (`IOS` / `ANDROID_VR` / `ANDROID`) that avoid standard web bot prompts.
  2. When using `1080p`/`720p`/`480p`, Clipify AI automatically retries with Edge cookies, Chrome cookies, and `android_vr,tv_embedded`.
  3. Ensure you are signed into YouTube in Microsoft Edge or Google Chrome, or place `cookies.txt` in the Clipify AI directory.

### Runbook 3: AttributeError: module 'platform' has no attribute 'machine'
- **Root Cause:** An older installation left a local `platform/` folder inside the Clipify AI root directory, which shadowed Python's standard library `platform` module when `torch` imported `platform.machine()`.
- **Resolution Steps:**
  1. Click **Update** in Clipify AI to install the latest `v6.0.13` patch.
  2. `main.py` now includes a stdlib `platform` guard at startup (`lines 20–32`) that ensures Python's built-in `platform` module is loaded even if a stale folder exists.
  3. `updater_apply()` in `app.py` also automatically deletes any legacy `ROOT / "platform"` folder during update.

### Runbook 4: In-app Update hangs at 92% ('Rebooting local AI engine...')
- **Root Cause:** In older builds, `_delayed_restart()` spawned the restart script as a child process inside the Windows Job Object, causing Windows to terminate the helper when `app.py` exited.
- **Resolution Steps:**
  1. If you are currently stuck on an older build, close Clipify AI completely and relaunch it from the Desktop/Start Menu — the updated files from `update-v6.0.13.zip` are already written to disk.
  2. From `v6.0.13` onward, `_delayed_restart()` launches `_updater_restart.py` via `Invoke-CimMethod -ClassName Win32_Process -MethodName Create` (outside the parent Job Object), completing restarts in ~8–9 seconds.

### Runbook 5: Large local video upload (10 GB – 20 GB+) fails with 'Failed to fetch' or stops at 25%
- **Root Cause:** Single-request HTTP uploads exceed browser/Werkzeug memory or timeout limits on multi-hour 18.8 GB+ recordings.
- **Resolution Steps:**
  1. Update to `v6.0.13`, which replaces single-request uploads with 8 MB `arrayBuffer()` chunked streaming (`/api/upload-chunk`) with 10 automatic retries per chunk and zero `%TEMP%` spooling.
  2. Ensure there is enough free disk space on the **Workspace & Output** drive configured in **Storage** (`#storage`).

### Runbook 6: Windows SmartScreen blocks Clipify.AI.Setup.6.0.13.exe ('Windows protected your PC')
- **Root Cause:** Clipify AI is free open-source software without a commercial EV code-signing certificate.
- **Resolution Steps:**
  1. Click **More info** -> **Run anyway** on the SmartScreen dialog.
  2. Or run `1-Click-Unblock.bat` in the same folder as the `.exe` to remove the Mark-of-the-Web quarantine attribute.
  3. Or run `Trust-Clipify.bat` if `Clipify_AI_CodeSigning.cer` is present.

### Runbook 7: No Shorts were created / Ollama connection error
- **Root Cause:** Ollama is not running on `http://127.0.0.1:11434`, no LLM model is pulled, or FFmpeg/runtime is incomplete.
- **Resolution Steps:**
  1. Open `http://127.0.0.1:5000/api/health` in your browser and check `"ollama": true`, `"models"`, and `"runtime": {"complete": true}`.
  2. If `ollama` is `false`, start the Ollama desktop app or run `ollama serve` in a terminal.
  3. If `models` is empty, open **Model Hub** (`#models`) and pull `qwen2.5:3b` or `qwen3:4b`, or switch to **Free Hugging Face API** (`#provTabHuggingFace`).

### Runbook 8: Hindi captions appear in Devanagari script instead of English letters (Hinglish)
- **Root Cause:** Language was left on `auto` or an older build lacked Devanagari-to-Hinglish transliteration.
- **Resolution Steps:**
  1. In **Create Studio**, set `#createLanguageSelect` to **`Hindi (Written in English / Hinglish)`** (`hinglish`).
  2. In **Beta Lab**, set `#betaLanguageSelect` to **`hi`** or **`hinglish`**.
  3. Verify `hindi_transliterator.py` is present (included in `update-v6.0.13.zip`).

### Runbook 9: GPU shows 'Integrated Graphics / CPU Compute Mode' on a PC with an NVIDIA GPU
- **Root Cause:** CPU-only PyTorch wheels are installed in `runtime\`, or CUDA GPU is not selected in the header GPU Cockpit.
- **Resolution Steps:**
  1. Click `#gpuDropdownBtn` in the top header and select your NVIDIA CUDA device.
  2. If no NVIDIA device appears, reinstall PyTorch CUDA 12.4 wheels inside your `runtime` environment: `pip install --extra-index-url https://download.pytorch.org/whl/cu124 torch==2.8.0+cu124 torchvision==0.23.0+cu124 torchaudio==2.8.0+cu124`.

### Runbook 10: OBS RTMP stream won't connect in Live Studio
- **Root Cause:** OBS is pointing to the wrong RTMP URL/key or Live Studio listener was not started first.
- **Resolution Steps:**
  1. In Live Studio (`/live`), click **Start Listening for OBS** (`#btnConnectObs`) BEFORE clicking Start Streaming in OBS.
  2. Set OBS **Settings -> Stream -> Service** to **Custom**, Server to `rtmp://127.0.0.1:1935/live`, and copy the Stream Key from `#obsStreamKey`.
  3. Allow local port `1935` through Windows Firewall if prompted.

### Runbook 11: Live Studio Instant Clip produces a very short or failed clip
- **Root Cause:** Not enough stream footage has accumulated in the rolling buffer yet.
- **Resolution Steps:**
  1. Wait at least **10–15 seconds** after connecting the live stream so `RollingBuffer` has enough segments.
  2. Live Studio enforces a 10-second minimum buffer gate before Instant Clip to guarantee valid `1080x1920` Shorts.

### Runbook 12: Narrate Studio preview or voice generation fails offline
- **Root Cause:** Kokoro English G2P requires `en_core_web_sm-3.8.0`.
- **Resolution Steps:**
  1. Reinstall runtime dependencies (`pip install -r requirements-runtime.txt`), which pins `kokoro==0.9.4` and the `en-core-web-sm-3.8.0` wheel with SHA-256 verification.


---
## 21. Chatbot Intent Routing Matrix

### Intent: `clip_video`
- **Trigger Keywords:** how to clip, make shorts, cut video, generate shorts, create short
- **Recommended Response Action:** Direct user to Create Studio (`/`), explain Step 1 (feel/mode) -> Step 2 (upload or YouTube URL + quality) -> Step 3 (AI model, clip count, duration, captions, upscaler) -> Click `Generate Shorts →` (`#createBtn`).

### Intent: `download_video`
- **Trigger Keywords:** how to download, youtube link, twitch link, kick link, 4k download, quality selector
- **Recommended Response Action:** Explain `#youtubeQuality` in Create Studio (or `#betaYtQuality` in Beta Lab). `4320` (Best 4K/1080p) uses the mobile InnerTube video-first -> audio -> FFmpeg mux pipeline; `1080`/`720`/`480` use `yt-dlp` with bot-check retries.

### Intent: `clip_livestream`
- **Trigger Keywords:** how to clip live stream, obs rtmp, twitch live, youtube live, kick live, rolling buffer
- **Recommended Response Action:** Direct user to Live Studio (`/live`). Explain URL connect (`#liveSourceUrl`) or OBS RTMP (`rtmp://127.0.0.1:1935/live` via `#btnConnectObs`), Instant Clip (`#btnInstantClip`), Auto-Clip (`#toggleAutoClip`), and AI Rank (`#btnRankClipsAi`).

### Intent: `beta_features`
- **Trigger Keywords:** where is beta, beta features, beta testing lab, split slider, caption playground
- **Recommended Response Action:** Direct user to Left Sidebar -> **Beta** (`#beta`). Explain Twitch/Kick pills, `#betaLayout` (`gaming_split`, `normal`, `two_person`), 30%–70% split slider, `#betaCaptionPreset`, `#betaCaptionAccent`, 19 languages, and canvas text/watermark.

### Intent: `update_app`
- **Trigger Keywords:** where to update, how to update, new version, update button, stuck at 92%
- **Recommended Response Action:** Explain the Update badge -> **Clipify AI Updates** modal -> **Update Now** (`#btnExecuteUpdate`), which downloads `update-v6.0.13.zip` and restarts in ~8–9 seconds via `_updater_restart.py`.

### Intent: `hindi_hinglish`
- **Trigger Keywords:** hindi captions, hinglish, hindi in english text, devanagari
- **Recommended Response Action:** Direct user to `#createLanguageSelect` (`hinglish`) or `#betaLanguageSelect` (`hi` / `hinglish`), powered by `hindi_transliterator.py`.

### Intent: `narrate_shorts`
- **Trigger Keywords:** faceless shorts, narrate, text to speech, kokoro, ai voiceover, reddit story
- **Recommended Response Action:** Direct user to Narrate Studio (`/narrate`). Explain AI script generator (`#generateScript`), Kokoro neural voices, 62 extra background videos (`#btnDownloadExtra`), and `#generateNarrate`.

### Intent: `editor_branding`
- **Trigger Keywords:** edit short, watermark, logo, pan zoom, split ratio, transparent text
- **Recommended Response Action:** Direct user to Editor (`#editor`). Explain Pan/Zoom/Split controls, logo upload + chroma-key background removal, timed text, and `#applyEditorBrandingMain`.

### Intent: `github_setup`
- **Trigger Keywords:** github, clone, source code, developer setup, branch, python version
- **Recommended Response Action:** Give GitHub URL (`https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE`), branch `feature/cross-platform`, Python 3.11 x64 venv, `pip install -r requirements-runtime.txt`, `ollama pull qwen2.5:3b`, `python app.py`.

### Intent: `installer_smartscreen`
- **Trigger Keywords:** installer, setup exe, smartscreen, windows protected your pc, uninstall
- **Recommended Response Action:** Point to `Clipify.AI.Setup.6.0.13.exe`, explain `More info -> Run anyway` or `1-Click-Unblock.bat`, SHA-256 verification, and custom B&W uninstaller (`uninstall_app.py`).

### Intent: `models_gpu`
- **Trigger Keywords:** ollama, huggingface, model hub, gpu, cuda, cpu, vram
- **Recommended Response Action:** Direct user to Model Hub (`#models` / `#btnOpenModelHub`) for Ollama pull/scan or Hugging Face token verification, and top-header `#gpuDropdownBtn` for dynamic NVIDIA CUDA / Intel QSV / CPU switching.

### Intent: `storage_cache`
- **Trigger Keywords:** storage, move folder, disk space, clear cache, temp files
- **Recommended Response Action:** Direct user to **Storage** (`#storage`) to move Workspace/Output, `OLLAMA_MODELS`, or `HF_HOME`, and **Clear Cache** (`.btn-clear-cache-link`) for YouTube cache cleanup.

### Intent: `android_apk`
- **Trigger Keywords:** android, mobile app, apk, phone, ml kit, gallery picker
- **Recommended Response Action:** Point to `Clipify.AI.v6.0.13.apk` (`v6.0.13`), explain on-device `YouTubeStreamDownloader.kt`, quality selector, ML Kit gaming split-screen, and `DesktopSyncClient`.


---
## 22. Detailed Parameter & Workflow Reference Cards

### Workflow Reference (1): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (1): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (2): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (3): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (4): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (5): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (6): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (7): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (8): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (9): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (10): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (11): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (12): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (13): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (14): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (15): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (16): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (17): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (18): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (19): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (20): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (21): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (22): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (23): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (24): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (25): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (26): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (27): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (28): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (29): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (30): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (31): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (32): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (33): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Create Studio: Full Local Video Clipping — 18.8 GB+ Gaming/Podcast VOD
- **Step 1:** Verify Ollama is running (`http://127.0.0.1:11434`) and a model like `qwen2.5:3b` or `qwen3:4b` is selected in `#modelSelect`.
- **Step 2:** Drag & drop the local `.mp4` / `.mkv` / `.mov` file onto `#videoInput`. Wait for 8 MB chunked uploads (`/api/upload-chunk`) to report `Video ready as project <job_id>`.
- **Step 3:** If subtitles already exist next to the video (`.srt`/`.vtt`/`.ass`) or inside the container, enable `#useExistingTranscriptToggle` to skip WhisperX.
- **Step 4:** Enable `#gamingSplitToggle` for gameplay + webcam, or `#splitScreenToggle` for 2-speaker interviews (auto-falls back to solo 9:16 if only 1 speaker is present).
- **Step 5:** Set `#createLanguageSelect` (`en`, `hinglish`, `auto`, etc.), `#fontSelect`, and `#upscaleQuality` (`high` or `ultra`).
- **Step 6:** Click `#createBtn` (`Generate Shorts →`) and monitor `/api/status/<job_id>`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Create Studio: 4K YouTube Link Clipping — YouTube URL with 4K / 1080p Quality
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Keep `#youtubeQuality` on `Best Available (4K / 1080p)` (`4320`).
- **Step 3:** Click `#youtubeImport` (`Import video`).
- **Step 4:** Backend runs `_download_youtube_mobile_mechanism`: resolves adaptive MP4 + AAC audio via InnerTube (`IOS`/`ANDROID_VR`/`ANDROID`/`ANDROID_TESTSUITE`), downloads video first (`5%–70%`) in 2 MB Range chunks, downloads audio second (`70%–90%`), and muxes via FFmpeg (`-c copy`).
- **Step 5:** Once status reaches `100%` (`uploaded`), configure AI/caption settings and click `#createBtn`.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Create Studio: Standard 720p/1080p YouTube Link Clipping — Faster Download via yt-dlp
- **Step 1:** Paste the YouTube URL into `#youtubeUrl`.
- **Step 2:** Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality`.
- **Step 3:** Click `#youtubeImport`. Backend runs `yt-dlp` with real byte/ETA progress and automatic bot-check retry if needed.
- **Step 4:** Once `100%` (`uploaded`), click `#createBtn` to generate Shorts.
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Live Studio: OBS Studio Real-Time Clipping — OBS RTMP -> 9:16 Shorts
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Click **Start Listening for OBS** (`#btnConnectObs`).
- **Step 3:** In OBS Studio -> Settings -> Stream, select **Custom**, set Server to `rtmp://127.0.0.1:1935/live`, and paste `#obsStreamKey`.
- **Step 4:** Start streaming in OBS. Confirm live status and **Speech Feed (WhisperX)** updates.
- **Step 5:** Use **⚡ Instant Clip (30s)** (`#btnInstantClip`) or enable **Auto-Clipping** (`#toggleAutoClip`) + **✨ RANK CLIPS AI** (`#btnRankClipsAi`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Live Studio: YouTube / Twitch / Kick Stream Clipping — Remote Live Stream URL
- **Step 1:** Open `http://127.0.0.1:5000/live`.
- **Step 2:** Paste the live stream URL into `#liveSourceUrl`, pick quality in `#streamQualitySelect`, and click **Connect & Start Clipping** (`#btnConnectStream`).
- **Step 3:** Adjust `#sensitivitySlider` and `#bufferWindowSelect`.
- **Step 4:** Capture clips manually (`#btnInstantClip`) or automatically (`#toggleAutoClip`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Beta Lab: Custom Split & Hinglish Captions — Experimental Composition
- **Step 1:** Open **Beta** (`#beta`) in the left sidebar.
- **Step 2:** Pick platform pill (**YouTube**, **Twitch**, or **Kick**), paste link in `#betaYtUrl`, pick `#betaYtQuality`, and click **Fetch Link** (`#betaYtImportBtn`).
- **Step 3:** Select `#betaLayout` (`gaming_split`, `normal`, `two_person`) and drag the split slider (30%–70%).
- **Step 4:** Set `#betaLanguageSelect` to `hinglish` (or `hi`) for Hindi-in-English captions.
- **Step 5:** Pick `#betaCaptionPreset` (`center_seam`, `lower_safe`, `top_safe`) and `#betaCaptionAccent`, then click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).

### Workflow Reference (34): Narrate Studio: Faceless AI Story Short — Script -> Kokoro TTS -> Gameplay Short
- **Step 1:** Open `/narrate` from the left sidebar.
- **Step 2:** Enter a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), or click **Random** (`#randomScript`).
- **Step 3:** Choose a Kokoro voice (e.g., `Heart`, `Adam`, `Bella`) and preview it.
- **Step 4:** Select a background gameplay clip (or download the 62 extra packs via `#btnDownloadExtra`).
- **Step 5:** Click **Generate narrated Short ↗** (`#generateNarrate`).
- **Verification:** Check `/api/health` (`ok: true`) and job `/api/status/<job_id>` (`status: uploaded` or `done`).


---
## 23. Chatbot Quick-Lookup Matrix (Questions -> Answers)

- **FAQ #1 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #2 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #3 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #4 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #5 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #6 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #7 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #8 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #9 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #10 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #11 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #12 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #13 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #14 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #15 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #16 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #17 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #18 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #19 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #20 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #21 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #22 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #23 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #24 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #25 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #26 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #27 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #28 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #29 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #30 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #31 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #32 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #33 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #34 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #35 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #36 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #37 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #38 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #39 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #40 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #41 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #42 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #43 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #44 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #45 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #46 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #47 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #48 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #49 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #50 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #51 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #52 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #53 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #54 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #55 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #56 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #57 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #58 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #59 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #60 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #61 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #62 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #63 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #64 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #65 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #66 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #67 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #68 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #69 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #70 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #71 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #72 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #73 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #74 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #75 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #76 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #77 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #78 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #79 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #80 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #81 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #82 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #83 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #84 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #85 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #86 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #87 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #88 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #89 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #90 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #91 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #92 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #93 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #94 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #95 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #96 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #97 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #98 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #99 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #100 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #101 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #102 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #103 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #104 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #105 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #106 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #107 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #108 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #109 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #110 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #111 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #112 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #113 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #114 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #115 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #116 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #117 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #118 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #119 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #120 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #121 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #122 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #123 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #124 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #125 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #126 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #127 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #128 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #129 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #130 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #131 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #132 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #133 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #134 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #135 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #136 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #137 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #138 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #139 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #140 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #141 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #142 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #143 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #144 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #145 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #146 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #147 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #148 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #149 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #150 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #151 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #152 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #153 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #154 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #155 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #156 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #157 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #158 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #159 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #160 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #161 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #162 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #163 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #164 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #165 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #166 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #167 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #168 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #169 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #170 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #171 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #172 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #173 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #174 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #175 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #176 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #177 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #178 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #179 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #180 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #181 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #182 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #183 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #184 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #185 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #186 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #187 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #188 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #189 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #190 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #191 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #192 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #193 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #194 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #195 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #196 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #197 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #198 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #199 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #200 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #201 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #202 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #203 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #204 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #205 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #206 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #207 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #208 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #209 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #210 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #211 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #212 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #213 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #214 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #215 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #216 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #217 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #218 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #219 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #220 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #221 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #222 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #223 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #224 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #225 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #226 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #227 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #228 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #229 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #230 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #231 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #232 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #233 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #234 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #235 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #236 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #237 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #238 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #239 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #240 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #241 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #242 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #243 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #244 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #245 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #246 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #247 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #248 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #249 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #250 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #251 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #252 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #253 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #254 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #255 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #256 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #257 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #258 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #259 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #260 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #261 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #262 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #263 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #264 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #265 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #266 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #267 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #268 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #269 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #270 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #271 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #272 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #273 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #274 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #275 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #276 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #277 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #278 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #279 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #280 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #281 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #282 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #283 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #284 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #285 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #286 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #287 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #288 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #289 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #290 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #291 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #292 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #293 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #294 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #295 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #296 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #297 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #298 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #299 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #300 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #301 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #302 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #303 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #304 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #305 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #306 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #307 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #308 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #309 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #310 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #311 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #312 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #313 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #314 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #315 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #316 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #317 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #318 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #319 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #320 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #321 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #322 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #323 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #324 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #325 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #326 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #327 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #328 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #329 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #330 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #331 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #332 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #333 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #334 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #335 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #336 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #337 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #338 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #339 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #340 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #341 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #342 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #343 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #344 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #345 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #346 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #347 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #348 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #349 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #350 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #351 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #352 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #353 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #354 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #355 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #356 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #357 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #358 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #359 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #360 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #361 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #362 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #363 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #364 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #365 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #366 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #367 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #368 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #369 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #370 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #371 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #372 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #373 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #374 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #375 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #376 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #377 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #378 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #379 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #380 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #381 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #382 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #383 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #384 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #385 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #386 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #387 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #388 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #389 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #390 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #391 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #392 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #393 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #394 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #395 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #396 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #397 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #398 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #399 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #400 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #401 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #402 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #403 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #404 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #405 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #406 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #407 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #408 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #409 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #410 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #411 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #412 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #413 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #414 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #415 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #416 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #417 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #418 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #419 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #420 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #421 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #422 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #423 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #424 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #425 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #426 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #427 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #428 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #429 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #430 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #431 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #432 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #433 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #434 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #435 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #436 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #437 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #438 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #439 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #440 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #441 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #442 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #443 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #444 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #445 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #446 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #447 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #448 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #449 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #450 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #451 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #452 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #453 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #454 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #455 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #456 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #457 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #458 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #459 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #460 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #461 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #462 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #463 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #464 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #465 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #466 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #467 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #468 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #469 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #470 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #471 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #472 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #473 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #474 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #475 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #476 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #477 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #478 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #479 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #480 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #481 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #482 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #483 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #484 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #485 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #486 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #487 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #488 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #489 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #490 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #491 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #492 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #493 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #494 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #495 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #496 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #497 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #498 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #499 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #500 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #501 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #502 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #503 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #504 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #505 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #506 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #507 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #508 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #509 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #510 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #511 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #512 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #513 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #514 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #515 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #516 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #517 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #518 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #519 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #520 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #521 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #522 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #523 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #524 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #525 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #526 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #527 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #528 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #529 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #530 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #531 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #532 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #533 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #534 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #535 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #536 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #537 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #538 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #539 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #540 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #541 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #542 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #543 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #544 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #545 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #546 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #547 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #548 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #549 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #550 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #551 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #552 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #553 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #554 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #555 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #556 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #557 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #558 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #559 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #560 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #561 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #562 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #563 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #564 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #565 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #566 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #567 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #568 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #569 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #570 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #571 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #572 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #573 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #574 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #575 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #576 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #577 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #578 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #579 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #580 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #581 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #582 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #583 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #584 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #585 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #586 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #587 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #588 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #589 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #590 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #591 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #592 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #593 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #594 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #595 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #596 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #597 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #598 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #599 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #600 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #601 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #602 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #603 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #604 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #605 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #606 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #607 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #608 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #609 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #610 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #611 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #612 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #613 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #614 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #615 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #616 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #617 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #618 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #619 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #620 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #621 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #622 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #623 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #624 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #625 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #626 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #627 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #628 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #629 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #630 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #631 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #632 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #633 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #634 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #635 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #636 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #637 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #638 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #639 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #640 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #641 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #642 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #643 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #644 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #645 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #646 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #647 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #648 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #649 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #650 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #651 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #652 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #653 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #654 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #655 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #656 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #657 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #658 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #659 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #660 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #661 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #662 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #663 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #664 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #665 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #666 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #667 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #668 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #669 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #670 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #671 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #672 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #673 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #674 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #675 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #676 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #677 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #678 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #679 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #680 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #681 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #682 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #683 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #684 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #685 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #686 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #687 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #688 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #689 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #690 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #691 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #692 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #693 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #694 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #695 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #696 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #697 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #698 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #699 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #700 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #701 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #702 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #703 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #704 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #705 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #706 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #707 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #708 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #709 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #710 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #711 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #712 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #713 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #714 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #715 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #716 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #717 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #718 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #719 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #720 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #721 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #722 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #723 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #724 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #725 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #726 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #727 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #728 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #729 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #730 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #731 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #732 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #733 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #734 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #735 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #736 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #737 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #738 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #739 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #740 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #741 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #742 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #743 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #744 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #745 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #746 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #747 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #748 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #749 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #750 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #751 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #752 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #753 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #754 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #755 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #756 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #757 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #758 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #759 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #760 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #761 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #762 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #763 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #764 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #765 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #766 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #767 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #768 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #769 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #770 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #771 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #772 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #773 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #774 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #775 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #776 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #777 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #778 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #779 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #780 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #781 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #782 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #783 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #784 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #785 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #786 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #787 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #788 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #789 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #790 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #791 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #792 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #793 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #794 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #795 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #796 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #797 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #798 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #799 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #800 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #801 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #802 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #803 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #804 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #805 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #806 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #807 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #808 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #809 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #810 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #811 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #812 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #813 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #814 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #815 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #816 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #817 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #818 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #819 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #820 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #821 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #822 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #823 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #824 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #825 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #826 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #827 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #828 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #829 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #830 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #831 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #832 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #833 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #834 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #835 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #836 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #837 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #838 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #839 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #840 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #841 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #842 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #843 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #844 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #845 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #846 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #847 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #848 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #849 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #850 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #851 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #852 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #853 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #854 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #855 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #856 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #857 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #858 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #859 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #860 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #861 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #862 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #863 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #864 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #865 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #866 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #867 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #868 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #869 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #870 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #871 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #872 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #873 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #874 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #875 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #876 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #877 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #878 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #879 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #880 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #881 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #882 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #883 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #884 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #885 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #886 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #887 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #888 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #889 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #890 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #891 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #892 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #893 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #894 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #895 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #896 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #897 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #898 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #899 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #900 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #901 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #902 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #903 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #904 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #905 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #906 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #907 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #908 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #909 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #910 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #911 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #912 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #913 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #914 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #915 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #916 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #917 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #918 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #919 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #920 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #921 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #922 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #923 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #924 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #925 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #926 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #927 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #928 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #929 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #930 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #931 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #932 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #933 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #934 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #935 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #936 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #937 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #938 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #939 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #940 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #941 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #942 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #943 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #944 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #945 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #946 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #947 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #948 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #949 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #950 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #951 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #952 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #953 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #954 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #955 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #956 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #957 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #958 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #959 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #960 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #961 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #962 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #963 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #964 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #965 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #966 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #967 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #968 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #969 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #970 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #971 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #972 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #973 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #974 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #975 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #976 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #977 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #978 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #979 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #980 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #981 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #982 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #983 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #984 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #985 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #986 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #987 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #988 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #989 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #990 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #991 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #992 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #993 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #994 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #995 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #996 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #997 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #998 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #999 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1000 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1001 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1002 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1003 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1004 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1005 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1006 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1007 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1008 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1009 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1010 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1011 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1012 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1013 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1014 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1015 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1016 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1017 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1018 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1019 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1020 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1021 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1022 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1023 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1024 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1025 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1026 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1027 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1028 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1029 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1030 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1031 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1032 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1033 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1034 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1035 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1036 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1037 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1038 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1039 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1040 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1041 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1042 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1043 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1044 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1045 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1046 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1047 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1048 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1049 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1050 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1051 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1052 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1053 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1054 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1055 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1056 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1057 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1058 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1059 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1060 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1061 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1062 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1063 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1064 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1065 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1066 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1067 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1068 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1069 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1070 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1071 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1072 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1073 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1074 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1075 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1076 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1077 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1078 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1079 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1080 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1081 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1082 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1083 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1084 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1085 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1086 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1087 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1088 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1089 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1090 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1091 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1092 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1093 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1094 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1095 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1096 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1097 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1098 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1099 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1100 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1101 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1102 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1103 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1104 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1105 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1106 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1107 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1108 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1109 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1110 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1111 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1112 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1113 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1114 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1115 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1116 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1117 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1118 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1119 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1120 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1121 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1122 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1123 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1124 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1125 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1126 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1127 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1128 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1129 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1130 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1131 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1132 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1133 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1134 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1135 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1136 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1137 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1138 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1139 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1140 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1141 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1142 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1143 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1144 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1145 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1146 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1147 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1148 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1149 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1150 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1151 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1152 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1153 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1154 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1155 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1156 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1157 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1158 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1159 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1160 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1161 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1162 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1163 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1164 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1165 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1166 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1167 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1168 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1169 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1170 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1171 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1172 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1173 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1174 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1175 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1176 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1177 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1178 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1179 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1180 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1181 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1182 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1183 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1184 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1185 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1186 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1187 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1188 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1189 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1190 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1191 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1192 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1193 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1194 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1195 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1196 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1197 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1198 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1199 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1200 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1201 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1202 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1203 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1204 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1205 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1206 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1207 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1208 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1209 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1210 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1211 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1212 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1213 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1214 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1215 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1216 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1217 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1218 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1219 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1220 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1221 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1222 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1223 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1224 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1225 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1226 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1227 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1228 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1229 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1230 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1231 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1232 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1233 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1234 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1235 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1236 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1237 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1238 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1239 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1240 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1241 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1242 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1243 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1244 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1245 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1246 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1247 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1248 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1249 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1250 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1251 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1252 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1253 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1254 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1255 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1256 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1257 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1258 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1259 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1260 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1261 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1262 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1263 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1264 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1265 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1266 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1267 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1268 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1269 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1270 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1271 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1272 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1273 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1274 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1275 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1276 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1277 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1278 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1279 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1280 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1281 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1282 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1283 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1284 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1285 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1286 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1287 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1288 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1289 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1290 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1291 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1292 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1293 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1294 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1295 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1296 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1297 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1298 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1299 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1300 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1301 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1302 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1303 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1304 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1305 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1306 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1307 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1308 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1309 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1310 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1311 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1312 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1313 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1314 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1315 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1316 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1317 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1318 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1319 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1320 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1321 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1322 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1323 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1324 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1325 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1326 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1327 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1328 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1329 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1330 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1331 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1332 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1333 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1334 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1335 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1336 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1337 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1338 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1339 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1340 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1341 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1342 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1343 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1344 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1345 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1346 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1347 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1348 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1349 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1350 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1351 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1352 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1353 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1354 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1355 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1356 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1357 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1358 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1359 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1360 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1361 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1362 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1363 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1364 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1365 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1366 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1367 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1368 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1369 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1370 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1371 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1372 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1373 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1374 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1375 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1376 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1377 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1378 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1379 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1380 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1381 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1382 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1383 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1384 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1385 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1386 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1387 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1388 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1389 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1390 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1391 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1392 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1393 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1394 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1395 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1396 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1397 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1398 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1399 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1400 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1401 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1402 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1403 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1404 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1405 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1406 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1407 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1408 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1409 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1410 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1411 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1412 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1413 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1414 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1415 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1416 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1417 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1418 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1419 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1420 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1421 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1422 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1423 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1424 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1425 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1426 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1427 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1428 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1429 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1430 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1431 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1432 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1433 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1434 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1435 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1436 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1437 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1438 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1439 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1440 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1441 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1442 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1443 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1444 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1445 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1446 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1447 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1448 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1449 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1450 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1451 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1452 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1453 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1454 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1455 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1456 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1457 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1458 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1459 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1460 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1461 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1462 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1463 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1464 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1465 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1466 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1467 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1468 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1469 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1470 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1471 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1472 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1473 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1474 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1475 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1476 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1477 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1478 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1479 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1480 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1481 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1482 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1483 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1484 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1485 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1486 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1487 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1488 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1489 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1490 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1491 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1492 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1493 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1494 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1495 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1496 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1497 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1498 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1499 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1500 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1501 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1502 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1503 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1504 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1505 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1506 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1507 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1508 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1509 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1510 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1511 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1512 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1513 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1514 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1515 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1516 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1517 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1518 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1519 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1520 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1521 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1522 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1523 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1524 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1525 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1526 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1527 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1528 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1529 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1530 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1531 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1532 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1533 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1534 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1535 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1536 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1537 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1538 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1539 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1540 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1541 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1542 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1543 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1544 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1545 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1546 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1547 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1548 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1549 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1550 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1551 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1552 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1553 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1554 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1555 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1556 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1557 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1558 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1559 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1560 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1561 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1562 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1563 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1564 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1565 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1566 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1567 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1568 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1569 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1570 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1571 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1572 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1573 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1574 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1575 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1576 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1577 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1578 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1579 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1580 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1581 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1582 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1583 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1584 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1585 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1586 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1587 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1588 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1589 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1590 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1591 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1592 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1593 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1594 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1595 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1596 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1597 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1598 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1599 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1600 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1601 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1602 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1603 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1604 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1605 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1606 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1607 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1608 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1609 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1610 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1611 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1612 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1613 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1614 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1615 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1616 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1617 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1618 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1619 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1620 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1621 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1622 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1623 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1624 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1625 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1626 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1627 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1628 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1629 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1630 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1631 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1632 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1633 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1634 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1635 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1636 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1637 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1638 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1639 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1640 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1641 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1642 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1643 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1644 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1645 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1646 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1647 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1648 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1649 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1650 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1651 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1652 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1653 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1654 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1655 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1656 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1657 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1658 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1659 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1660 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1661 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1662 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1663 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1664 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1665 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1666 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1667 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1668 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1669 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1670 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1671 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1672 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1673 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1674 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1675 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1676 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1677 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1678 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1679 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1680 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1681 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1682 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1683 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1684 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1685 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1686 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1687 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1688 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1689 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1690 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1691 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1692 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1693 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1694 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1695 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1696 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1697 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1698 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1699 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1700 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1701 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1702 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1703 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1704 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1705 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1706 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1707 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1708 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1709 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1710 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1711 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1712 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1713 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1714 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1715 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1716 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1717 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1718 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1719 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1720 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1721 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.
- **FAQ #1722 — Where do I update Clipify AI?**  
  Click the highlighted **Update** badge in the sidebar/header to open **Clipify AI Updates**, then click `Update Now` (`#btnExecuteUpdate`). It downloads `update-v6.0.13.zip` from GitHub and restarts in ~8–9 seconds.
- **FAQ #1723 — How do I get Hindi captions in English letters?**  
  Choose `Hindi (Written in English / Hinglish)` (`hinglish`) in `#createLanguageSelect` (Create Studio) or `hi`/`hinglish` in `#betaLanguageSelect` (Beta Lab).
- **FAQ #1724 — Where is the GitHub repo?**  
  Official repository: `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE` on branch `feature/cross-platform`, release `v6.0.13`.
- **FAQ #1725 — How do I install Clipify AI on Windows?**  
  Download `Clipify.AI.Setup.6.0.13.exe` from GitHub Releases `v6.0.13`. If SmartScreen appears, click `More info -> Run anyway` or run `1-Click-Unblock.bat`.
- **FAQ #1726 — How do I run Clipify AI from source?**  
  Clone the repo, `git checkout feature/cross-platform`, create a Python 3.11 x64 venv, run `pip install -r requirements-runtime.txt`, run `ollama pull qwen2.5:3b`, and run `python app.py`.
- **FAQ #1727 — How do I fix 'module platform has no attribute machine'?**  
  Click **Update** in Clipify AI to apply `update-v6.0.13.zip`. It adds a stdlib `platform` guard in `main.py` and deletes any conflicting legacy `platform/` folder.
- **FAQ #1728 — How do I fix YouTube bot verification errors?**  
  Use `Best Available (4K / 1080p)` (`4320`) which uses mobile InnerTube clients, or sign into YouTube in Edge/Chrome so `yt-dlp` cookie retries succeed, or provide `cookies.txt`.
- **FAQ #1729 — How do I clip a video?**  
  Go to Create Studio (`/`), upload a video or paste a YouTube URL (`#youtubeUrl` + `#youtubeQuality`), pick your AI model (`#modelSelect`), clip count (`#clips`), and captions, then click `Generate Shorts →` (`#createBtn`).
- **FAQ #1730 — How do I download a 4K YouTube video?**  
  In Create Studio (`#youtubeQuality`) or Beta Lab (`#betaYtQuality`), select `Best Available (4K / 1080p)` (`4320`). Clipify AI uses the mobile InnerTube mechanism to download video first, then audio, and muxes them via FFmpeg.
- **FAQ #1731 — How do I download a normal 720p or 1080p video?**  
  Select `1080p Full HD` (`1080`), `720p HD` (`720`), or `480p / 360p Fast` (`480`) in `#youtubeQuality` and click `Import video` (`#youtubeImport`). This uses `yt-dlp` with real ETA progress and bot-check retries.
- **FAQ #1732 — How do I clip a live stream?**  
  Open **Live Studio** (`/live`), paste your YouTube/Twitch/Kick live URL into `#liveSourceUrl` and click `Connect & Start Clipping`, or click `Start Listening for OBS` (`#btnConnectObs`) and stream to `rtmp://127.0.0.1:1935/live`.
- **FAQ #1733 — Where is the Beta features section?**  
  Click **Beta** (`#beta` / **Beta Testing Lab**) in the left sidebar. It contains Twitch/Kick/YouTube import, `#betaLayout`, the 30%–70% split slider, Caption Playground, and 19 caption languages.

### Everything Inside Beta Testing Lab
1. **Multi-Platform Link Importer:**
   - Select platform pill: **YouTube**, **Twitch**, or **Kick** (`.beta-platform-pill`).
   - Paste URL into `#betaYtUrl`.
   - Select import quality in `#betaYtQuality` (`4320` Best Available 4K/1080p, `1080`, `720`, `480`).
   - Click **Fetch Link** (`#betaYtImportBtn`), or drag/drop a local video file.
2. **Clip Count & Trim Range:**
   - Set `#betaClipsCount` and optional trim window (click **Reset Full** `#betaTrimResetFull` to use the entire video).
3. **Layout Modes (`#betaLayout`):**
   - `gaming_split`: **Gaming Split (Gameplay Top + Webcam Bottom)**
   - `normal`: **Normal 9:16 Vertical (Center Focus)**
   - `two_person`: **2-Person Conversation Split**
   - **Interactive Split Ratio Slider:** Drag between **Top 30% / Bottom 70%** and **Top 70% / Bottom 30%**.
4. **Language & Hindi-to-Hinglish Captions (`#betaLanguageSelect`):**
   - Supports 19 languages: `auto`, `en`, `hi` (*Hindi Written in English / Hinglish*), `hinglish` (*Hinglish — Hindi in English text*), `es`, `fr`, `de`, `pt`, `ja`, `ko`, `zh`, `ru`, `ar`, `it`, `id`, `tr`, `nl`, `pl`, `vi`.
   - Selecting `hi` or `hinglish` converts Hindi Devanagari speech into clean uppercase Latin Hinglish text (e.g., `"TUM KAHAN SE HO"`).
5. **Caption Playground:**
   - **Position (`#betaCaptionPreset`)**: `center_seam` (48%–52%), `lower_safe` (72%–82%), `top_safe`.
   - **Accent Color (`#betaCaptionAccent`)**: `gold_yellow`, `lime_green`, `cyan_sky`, `coral_red`, `pink_lavender`.
   - **Caption Size:** Adjust with `-` (`#captionSizeDec`) and `+` (`#captionSizeInc`).
6. **Interactive Text & Watermark Canvas:**
   - Add custom text (`#betaTextSizeDec` / `#betaTextSizeInc`, `#betaTextFont`) and watermark (`#betaWatermarkPosition`), drag directly on the 9:16 preview stage, and apply via `/api/beta/apply-text`.
7. **Run Pipeline:** Click **⚡ Run Beta AI Pipeline →** (`#betaRunPipelineBtn`).

---

## 9. Step-by-Step Guide: Where & How to Update Clipify AI

When a user asks *"Where do I update?"* or *"How do I get the latest fixes?"*:

1. **In-App Update Button (Windows Desktop & Web UI):**
   - Clipify AI automatically checks GitHub Releases (`GET /api/updater/check`) on startup.
   - When an update is available, an **Update** badge highlights in the app sidebar/header.
   - Click the Update badge to open the **Clipify AI Updates** modal, then click **Update Now** (`#btnExecuteUpdate`).
   - The **Live Update Console** downloads `update-v6.0.13.zip`, patches all files in place, cleans up any conflicting legacy `platform/` folder, restarts the local server in ~8–9 seconds (`_updater_restart.py` via `Win32_Process.Create`), and automatically refreshes the browser tab.
2. **Android App Update:**
   - The Android companion checks the latest APK release on GitHub (`Clipify.AI.v6.0.13.apk`) and notifies the user with an in-app update prompt (`"✓ Updated to v6.0.13 successfully!"` toast after updating).
3. **Full Installer Re-Download (Optional):**
   - If an older version cannot auto-update, download `Clipify.AI.Setup.6.0.13.exe` from `https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.13`.

---

## 10. Step-by-Step Guide: Instant Clipping (`#instant`)

1. Click **Instant** (`#instant`) in the left sidebar.
2. Either upload a local video (`/api/instant/upload`) or paste a YouTube link and click **Fetch Link** (`#btnInstantFetchYt`).
3. Choose fast presets & layout.
4. Click **⚡ Generate Instant Shorts (Fast Mode)** (`#btnStartInstantClip`).
5. Review clips in **Review & Export**, click **Download All Clips ↓** (`#btnInstantDownloadAll`), **Open in Editor ✂️** (`#btnInstantOpenEditor`), or **Copy Log** (`#btnCopyInstantLog`).

---

## 11. Step-by-Step Guide: Narrate Studio (`/narrate`) — Faceless Story Shorts

1. Click **Narrate** in the left sidebar (or visit `http://127.0.0.1:5000/narrate`).
2. **Write or Generate Your Script (`Write the moment`):**
   - Set **Target Duration** (`#targetDuration`) and select your **Script Model** (`#scriptModel`, click **🔍 Search PC** `#scanNarrateModelsBtn` if needed).
   - Type a prompt in `#scriptPrompt` and click **Generate with AI** (`#generateScript`), click **Random** (`#randomScript`) for an instant viral story idea, or write your own script in `#scriptInput` and click **Improve with AI** (`#improveScript` -> compare `#useOriginal` vs `#useImproved`).
3. **Choose a Neural Voice (`Choose a voice`):**
   - Search voices in `#voiceSearch` (Kokoro ONNX voices including **Heart**, **Bella**, **Adam**, **Michael**, **Sarah**, **Nicole**).
   - Adjust **Voice Speed** (`#voiceSpeed`) and click any voice to preview with sub-2ms caching (`/api/narrate/preview-voice`).
4. **Pick Background Atmosphere (`Pick the atmosphere`):**
   - Search built-in gameplay clips (`#clipSearch`), upload your own (`#customVideo`), change folder (`#chooseClipFolder` / `#useDefaultClipFolder`), or click **⬇ Download Additional Videos (62)** (`#btnDownloadExtra`) to fetch extra gameplay packs.
5. **Choose Caption Mode & Size:** Set `#captionSize` and caption style.
6. **Generate & Publish:**
   - Click **Generate narrated Short ↗** (`#generateNarrate`).
   - Preview under **Your Narrated Short**, click **🚀 Share / Publish** (`#narratePublish`), or revisit past renders in **Narration history** (`#refreshHistory`).

---

## 12. Step-by-Step Guide: 9:16 Video Editor, Projects Archive & Publishing

### 12.1 Projects Archive (`#projects`)
- Click **Projects** (`#projects`) in the left sidebar to see all rendered projects (`GET /api/projects`).
- Rename any project (`POST /api/projects/<job_id>/rename`), inspect assets (`GET /api/assets/<job_id>`), delete to trash (`DELETE /api/projects/<job_id>`), or restore from **Recently deleted** (`POST /api/projects/<job_id>/restore`).

### 12.2 9:16 Video Editor (`#editor`)
- Open any rendered Short in the **Editor** (`#editor`).
- **Framing Controls:** Adjust **Pan X** (`#editorPanX`), **Pan Y** (`#editorPanY`), **Zoom** (`#editorZoom`), **Split Ratio** (`#editorSplitRatio`), or click **Reset Auto** (`#resetFramingBtn`).
- **Logo / Watermark Branding:** Toggle `#editorLogoEnabled`, upload logo (`#editorLogoInput`), set position (`#editorLogoPosition`), margin (`#editorLogoMargin`), size (`#editorLogoSize`), opacity (`#editorLogoOpacity`), and chroma-key background removal (`#editorLogoBgRemove`, `#editorLogoBgColor`, `#editorLogoBgSimilarity`).
- **Captions & Timed Text:** Toggle `#editorCaptionsToggle`, resize captions (`#editorCapSizeMinus` / `#editorCapSizePlus`), enable `#editorTextEnabled` with `#editorTextFont`, and click **Apply to Finished Short** (`#applyEditorBranding` / `#applyEditorBrandingMain`).

### 12.3 Share & Publish (`#featuredPublish` / `#reviewPublish` / `#narratePublish`)
- Opens the **Share & Publish Short** modal (`/api/publish/platforms`, `/api/publish/credentials`, `/api/publish/upload`) where you can set title (`#publishTitle`), description (`#publishDescription`), platform (`#publishPlatform`), and privacy (`#publishPrivacy`).

---

## 13. Step-by-Step Guide: Trending Streams & Gameplay (`#trending`)

- Click **Trending** (`#trending`) in the left sidebar.
- Displays **Current Live Streams**, **Trending Gameplay Videos**, and **Top Live Broadcasts** from **YouTube**, **Twitch**, and **Kick** (`GET /api/trending/<platform>`).
- Hover over cards for muted live video previews, then click to send a stream or VOD directly into Create Studio or Beta Lab.

---

## 14. Step-by-Step Guide: Model Hub, HuggingFace & GPU Cockpit

### 14.1 Top-Header GPU Cockpit (`#gpuDropdownBtn`)
- Always accessible in the top bar on Create, Live Studio, and Narrate.
- Detects available compute devices (`GET /api/system/gpus`): **NVIDIA CUDA**, **Intel QSV**, and **CPU**.
- Click to switch active GPU (`POST /api/system/gpus/select`) without restarting the app.

### 14.2 Model Hub & Engine Manager (`#models`)
- Open via **Model Hub** in the sidebar or **✦ Hub** (`#btnOpenModelHub`).
- **Local Ollama:**
  - Click **🔍 Search PC** (`#scanModelsBtn`) to discover installed models (`POST /api/models/scan`).
  - Type a model tag (e.g. `qwen2.5:3b`, `qwen3:4b`, `llama3.2`, `deepseek-r1`, `mistral`) in `#ollamaDownloadInput` and click **⬇ Pull** (`#btnDownloadOllama`) to download with live progress (`/api/models/ollama/download-status`).
  - Inspect or delete models (`/api/models/ollama/details`, `/api/models/ollama/delete`).
- **Hugging Face Serverless Cloud (`0 GB RAM NEEDED`):**
  - Switch to **☁ Free Hugging Face API** (`#provTabHuggingFace`), choose a model (`#hfModelSelect`), enter your HF token (`#hfTokenInput`), and click **Verify Token** (`#btnVerifyHfToken`).

---

## 15. Step-by-Step Guide: Storage Manager, Cache Manager & Clippy AI

### 15.1 Storage Locations (`#storage`)
- Inspect free/used disk space (`GET /api/storage/config`) and relocate three storage roots (`POST /api/storage/browse`, `POST /api/storage/update`):
  1. **Workspace & Output Folder** (projects, inputs, rendered Shorts)
  2. **Ollama Models Folder (`OLLAMA_MODELS`)**
  3. **AI & Whisper Caches (`HF_HOME`)**

### 15.2 Cache Manager
- Inspect cache size (`GET /api/cache/status`) and clear downloaded YouTube footage & temporary files (`POST /api/cache/clear` or **Clear Cache** button).

### 15.3 Clippy AI Assistant
- Click the flush right-edge arrow (`‹`) to open **Clippy AI**.
- Powered by your local Ollama model (`/api/clippy/model`, `/api/clippy/chat`).
- Supports **Deep-Link Auto Navigation** (e.g., asking *"How do I clip live streams?"* navigates directly to Live Studio).

---

## 16. Android Mobile Companion (`Clipify.AI.v6.0.13.apk`)

- **On-Device YouTube Downloader (`YouTubeStreamDownloader.kt`):**
  - Uses InnerTube (`IOS`, `ANDROID_VR`, `ANDROID`, `ANDROID_TESTSUITE`) and `VISIONOS` HLS (`1080p60`/`720p60`).
  - Pre-import Quality Selector: `4320` (Best 4K/1080p), `1080`, `720`, `480`.
  - Downloads video then audio via 2 MB chunked `Range` requests with 4-attempt retries and muxes via Android `MediaMuxer`.
- **ML Kit Split-Screen:** Offline Google ML Kit face detection across 6 frames & corner quadrants locks onto the streamer's webcam (bottom panel) and keeps gameplay on top.
- **Obsidian B&W UI:** Custom B&W dropdown sheets with `Aa` font previews, native gallery picker (`onShowFileChooser`), in-app APK updater, and `DesktopSyncClient` LAN/ADB sync to `Movies/ClipifyAI`.
