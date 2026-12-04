<div align="center">

# 🎬 Clipify AI: Free & Open-Source AI Video Clipper, LIVE Stream Clipping & Shorts Studio

### The 100% Free, Private, Local Alternative to OpusClip, Munch & Submagic.
#### Turn long videos & livestreams into viral vertical 9:16 Shorts with local AI highlight ranking, animated captions, Clippy AI assistant & faceless narration.

**100% Free · 100% Private & Local · Zero Subscriptions · Zero Watermarks · Unlimited Video Length**

<p align="center">
  <a href="https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.15"><strong>🚀 Download v6.0.15 Unified Release (Windows x64 &amp; Android APK) »</strong></a>
  <br><br>
  <a href="https://discord.gg/5ZBsasgryX"><strong>💬 Join Official Discord Server</strong></a> ·
  <a href="#-whys-clipify-the-best">🏆 Why's Clipify the Best?</a> ·
  <a href="#-clipify-ai-vs-paid-clippers-battle">🥊 Competitor Battle</a> ·
  <a href="#-desktop-studio-tour">📸 Studio Tour</a> ·
  <a href="#-live-studio-obs--streams">🔴 Live Studio</a> ·
  <a href="#-anti-burst-lanczos-upscaler">✨ Anti-Burst Upscaler</a> ·
  <a href="#-quick-start">⚡ Quick Start</a>
</p>

[![Release](https://img.shields.io/badge/Release-v6.0.15-10b981?style=for-the-badge&logo=github&logoColor=white)](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.15)
[![Discord](https://img.shields.io/badge/Discord-Join%20Server-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/5ZBsasgryX)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20%2B%20Android-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v6.0.15)
[![License](https://img.shields.io/badge/License-CC%20BY--NC%204.0-6366f1?style=for-the-badge)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11+-3776ab?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![Local AI](https://img.shields.io/badge/AI%20Engine-Ollama%20%2F%20Qwen-000000?style=for-the-badge&logo=ollama&logoColor=white)](https://ollama.ai)
[![WhisperX](https://img.shields.io/badge/Speech-WhisperX-ff6b6b?style=for-the-badge)](https://github.com/m-bain/whisperX)

</div>

<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="Clipify AI v6.0.15 Create Studio Dashboard" width="100%">
</p>

<details>
<summary><b>📸 View v6.0.15 Desktop &amp; Mobile Screenshots (Click to Expand)</b></summary>
<br>
<table>
  <tr>
    <td align="center" width="50%"><b>Live Studio (YouTube / Twitch / Kick / OBS)</b><br><img src="docs/screenshots/live_studio.png" width="100%"></td>
    <td align="center" width="50%"><b>Android Mobile Companion (1080p60 HLS)</b><br><img src="docs/screenshots/mobile_studio.png" width="48%"> <img src="docs/screenshots/mobile_discord.png" width="48%"></td>
  </tr>
  <tr>
    <td align="center"><b>ML Kit Gaming Split-Screen (Mobile)</b><br><img src="docs/screenshots/mobile_splitscreen.png" width="42%"></td>
    <td align="center"><b>4K UHD 60fps Live Clip + Viral Captions</b><br><img src="docs/screenshots/mobile_live_4k.png" width="42%"></td>
  </tr>
</table>
</details>

---

> [!TIP]
> 💬 **Official Discord & Creator Community**: Get live help, share viral clips, and suggest features on our [**Discord Server**](https://discord.gg/5ZBsasgryX) or [**Instagram Community Chat**](https://ig.me/j/AQj1lYCWh_iV_S7J/).

---

## 📥 Download Clipify AI (v6.0.15 Unified Release)

### ✨ What's New in v6.0.15 (Desktop & Mobile)
- **🎬 Pro Video Editor & Visual Cropper (`#beta` — Desktop & Android)**: Full CapCut-style timeline editor with **Trim, Split, Delete Left/Right, Undo/Redo**, interactive **Visual Screen Crop**, **Canvas Aspect Ratios** (`9:16`, `16:9`, `1:1`, `4:5`, `Original`), **Rotate & Flip**, **Speed** (`0.25x–3x`), **Audio Volume/Mute/Fade**, **Color Filters** (`Vivid`, `B&W`, `Warm`, `Cool`, `Cinema`) + Brightness/Contrast/Saturation, **Draggable Text Overlays**, and **Multi-Color Kinetic Captions**.
- **🎨 8 Multi-Color Caption Styles & 13+ Caption Font Families**: Includes **Dynamic Multi-Color (Viral Mix)**, **Viral Yellow Punch**, **Cyber Lime Green**, **Hormozi Bold White**, **TikTok Cyan Pop**, **Crimson Fire**, **Typewriter Retro**, and **Neon Lavender**, paired with 13+ fonts (`Montserrat Extra Bold`, `Impact`, `Arial Black`, `Georgia`, `Comic Sans MS`, `None`, etc.) and an interactive drag/resize 9:16 Caption Playground.
- **🚀 Unified Create Studio UI**: Quality selector (`4K`/`1080p`/`720p`), Upscale & Render Quality (`High`/`Ultra`), Speech & Caption Language (`Auto-Detect`, `English`, `Hindi/Hinglish`, `Spanish`, etc.), Watermark/Logo/Text Overlays, and Reuse Existing Subtitles.
- **📱 Full Mobile Parity (`v6.0.15` Android APK)**: On-device Media3 `Transformer` engine now supports all 8 caption styles & font families, Pro Video Editor export directly to `Movies/ClipifyAI`, touch-friendly timeline/cropper/caption playground, Trending Streams & Gameplay discovery, Live Studio, AI Narrator, and 1-tap In-App Updater.
- **🔧 Stability & Twitch/Live Fixes**: Guarded `cublas64_12.dll` CPU fallback, `h264_nvenc` fallback, Twitch/Kick import reliability, WMI detached auto-updater restart, and smooth `yt-dlp` ETA progress.
- **📦 Unlimited Chunked Video Uploads (18.8 GB+ Fixed)**: Replaced single-request upload limits with resilient 8 MB `arrayBuffer()` chunked streaming (`/api/upload-chunk`) with 10 automatic retries and zero `%TEMP%` spooling, fixing `Failed to fetch` / `Network error uploading video` at 25% on huge multi-hour recordings.
- **📱 Mobile HD Quality, Split-Screen & Live Clips Overhaul**:
  - **1080p+ Adaptive YouTube Downloads + Chunked Retries**: H.264 `avc1` adaptive download with 4-attempt Range retry and video-only mux fallback — no more 360p fallback or `"Downloaded file was empty or interrupted"`.
  - **ML Kit Face Detection Split-Screen**: Offline Google ML Kit face detection across 6 frames & corner quadrants reliably locks onto the streamer's webcam (BOTTOM panel) while keeping gameplay on the TOP panel.
  - **Professional Viral TikTok Captions**: Resolution-aware typography, 2–3 word viral bursts, white & yellow emphasis, 2-line max.
  - **30s+ Live Stream Clips**: Minimum 10s buffer gate & atomic buffer snapshot eliminate the 2-second live clip bug.
- **⚡ Dynamic Top-Header GPU Cockpit**: Instant GPU switching (NVIDIA CUDA, Intel QSV, CPU) across Create, Live Studio, and Narrate Studio with cached detection (eliminates `GPU: Detecting...` hangs).
- **💬 Official Discord Integration**: Discord community buttons added cleanly alongside GitHub in the Windows app, Mobile drawer, Windows Installer, and Clippy AI chatbot (`https://discord.gg/5ZBsasgryX`).
- **💾 Windows Storage Manager (`#storage`)**: Monochrome Storage tab to inspect disk usage and change/move folders for Workspace & Output, Ollama Models (`OLLAMA_MODELS`), and AI/Whisper Caches (`HF_HOME`).
- **📝 Reuse Existing Video Transcriptions**: Toggle in Create Shorts to reuse `.srt`/`.vtt`/`.ass` sidecars or extract embedded subtitle tracks via `ffprobe`/`ffmpeg` and skip WhisperX.
- **🏷️ Automatic AI Titles, Descriptions, Hashtags & Tags**: Smart installed-model resolution (e.g. `qwen3:4b`) in both Instant & Main pipelines, live descriptions in Results/Projects/Editor, and duplicate-start job guard.
- **🎮 Beta Lab Platform Selector & Caption Playground**: Choose **YouTube**, **Twitch**, or **Kick** when importing links, plus 7 caption presets and interactive mouse drag/resize stage.
- **🔔 Seamless 1-Click In-Place Updater**: Highlighted Update badge when a new release is out, PID-aware restart detection, and hands-free auto-reload without manual Force Reload prompts.
- **📱 Standalone Android Companion (`v6.0.11`)**:
  - **4K / 1080p Adaptive YouTube Downloads + Pre-Import Quality Selector** (`Best Available 4K/1080p`, `1080p`, `720p`, `360p/480p`) with automatic H.264 `avc1` fallback.
  - **Seamless Edge-to-Edge Split Screen** (eliminated all top/middle grey bars) & **Bold ALL CAPS Box-Free White & Yellow Captions**.
  - **Black & White Obsidian Mobile UI**: Custom B&W dropdown sheets with live **`Aa`** font previews, B&W alert modals, and in-app APK updater (`"Updated to v6.0.11"`).

> [!IMPORTANT]
> **🛡️ Note on Windows SmartScreen**:
> Clipify AI is **100% free, local, clean, and open-source software**.
> Commercial vendors pay thousands of dollars annually for EV Code Signing Certificates. Because Clipify AI is a free community open-source project without expensive corporate certificates, Microsoft Windows Defender SmartScreen may display **"Windows protected your PC (unrecognized app)"**.
>
> **How to run in 2 clicks:**
> 1. Click **"More info"** on the Windows SmartScreen blue prompt.
> 2. Click the **"Run anyway"** button.

| Package | Platform | Version | Download Link | Notes |
| :--- | :---: | :---: | :--- | :--- |
| **`Clipify.AI.Setup.6.0.15.exe`** | Windows 10/11 (64-bit) | `v6.0.15` | [**📥 Download Windows Installer (v6.0.15)**](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.15/Clipify.AI.Setup.6.0.15.exe) | Full offline desktop installer |
| **`update-v6.0.15.zip`** | In-Place Hot Patch | `v6.0.15` | [**⚡ Download Fast Update ZIP (v6.0.15)**](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.15/update-v6.0.15.zip) | 1-click in-app updater package |
| **`Clipify.AI.v6.0.15.apk`** | Android 8.0+ | `v6.0.15` | [**📱 Download Android APK (v6.0.15)**](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v6.0.15/Clipify.AI.v6.0.15.apk) | Full-screen mobile studio + tap-only dropdowns |

#### Verify Installer SHA-256 Integrity:
```powershell
Get-FileHash ".\Clipify.AI.Setup.6.0.15.exe" -Algorithm SHA256
```

---

# 🏆 Whys Clipify the best?

Clipify AI was built with a single goal: **liberate content creators from predatory SaaS subscriptions, cloud upload queues, and artificial duration caps.** 

Here is why Clipify AI is the most powerful, complete, and creator-friendly video clipping studio ever built:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 THE CLIPPED ECOSYSTEM                                  │
├─────────────────────────┬──────────────────────────────┬───────────────────────────────┤
│ 1. HIGHLIGHT DETECTOR   │ 2. REFRAMING & SPLIT ENGINE  │ 3. POST-PRODUCTION SUITE      │
│  • WhisperX Word Sync   │  • Smart Face & Body Tracking│  • Kinetic Word-by-Word ASS   │
│  • Ollama Viral Scoring │  • 2-Speaker Podcast Split   │  • In-App 9:16 Canvas Editor  │
│  • Emotion & Hook Model │  • Solo Fallback (No Half-Cut│  • Logo Brand Transparency    │
│  • Climax Sound Detection│  • Gaming Facecam Cluster    │  • Kokoro Faceless Narrator   │
│  • OBS / RTMP Stream In │  • Draggable Split (30%-70%) │  • Anti-Burst Lanczos Upscaler│
└─────────────────────────┴──────────────────────────────┴───────────────────────────────┘
```

---

### 1. 💸 100% Free Forever — Zero Subscription Rent
- **Stop paying $19 – $119 every single month.** Over a year, cloud clippers like OpusClip, Munch, and Submagic charge you **$240 to $1,400+**.
- Clipify AI is **completely free and open-source**. Every single feature—transcription, viral ranking, split-screen reframing, faceless narration, and export—is included at zero cost.

### 2. 🔒 100% Local & Private — Zero Server Uploads
- **Your footage never leaves your machine.** No waiting in cloud server queues. No worrying about unpublished podcast leaks, private gameplay footage, or copyright strikes from cloud caching.
- Runs on your local GPU/CPU with **zero video length limits** and **no monthly credit caps**. Clip 5-hour livestreams or 20-minute interviews with equal ease.

### 3. 🔴 Live Studio: Real-Time Livestream AI Clipper (OBS Studio, Twitch, Kick, YouTube)
- **No paid cloud clipper supports local real-time livestream monitoring.** 
- Connect OBS directly via RTMP (`rtmp://127.0.0.1:1935/live`) or stream URLs.
- Background rolling buffer monitors gameplay climax moments and chat reactions while you play. Hit **Instant Snapshot (15s / 30s / 60s)** or enable **Auto-Clip** to generate polished vertical Shorts automatically before your stream even finishes!

### 4. 🤖 Built-in Clippy AI Assistant (Instant Co-Pilot)
- Need help clipping live streams or burning text overlays? Click the sleek, flush edge toggle arrow (`‹`) pinned on the right edge.
- **Deep-Link Auto Navigation**: Ask Clippy *"How do I clip live streams?"* and it will automatically navigate to Live Studio (`/live`) and guide you step-by-step.
- **Smart Model Routing**: Benchmarks your local Ollama models (`qwen2.5:3b`, `qwen3:4b`, `llama3.2`, `mistral`) and dynamically pairs with your fastest local engine.

### 5. 🎙️ Smart Solo & Dual Split Screen (No Half-Body Glitches)
- **True 2-Person Podcast Layout**: Automatically identifies Speaker 1 (top) and Speaker 2 (bottom) with centered headroom and natural torso margins.
- **Smart Solo Speaker Fallback**: Unlike naive competitors that blindly chop single speakers into weird face-top / wrist-bottom cuts, Clipify AI verifies spatial cluster separation (`sep >= 0.18`). If only one person is on screen, it automatically falls back to full-height 9:16 solo vertical framing!
- **Interactive Draggable Divider**: Customize the split ratio freely in Beta Lab from **Top 30% / Bottom 70%** to **Top 70% / Bottom 30%**.

### 6. ✨ Anti-Burst Lanczos Upscaler (Pristine 1080p Quality)
- **No blurry, macroblocked re-encodes.**
- **Lossless Subclip Trimming**: Cuts raw subclips using lossless x264 (`-crf 0`), completely eliminating generational degradation before framing begins.
- **4 Precision Profiles**:
  - `Ultra`: Lanczos scaling + unsharp mask + CRF 17 + 10 Mbps (Maximum crispness, anti-burst).
  - `High`: Lanczos scaling + subtle sharpening + CRF 18 + 8 Mbps (Recommended balance).
  - `Balanced`: Standard 1080p high-speed encoding + CRF 22 + 5 Mbps.
  - `Fast`: Fast bilinear preview + CRF 25.

### 7. 💬 Hormozi Kinetic Animated Captions
- Word-by-word highlighted karaoke subtitles with pop animations, customizable accent colors (Gold Yellow, Lime Green, Cyan Sky, Coral Red, Pink Lavender).
- Creator fonts pre-loaded: **Montserrat**, **The Bold Font**, **Komika Axis**, and **Anton**.
- 100% frame-accurate audio sync via WhisperX word-level alignment.

### 8. 🗣️ Faceless Narration Studio (Kokoro Neural Speech)
- Turn text prompts or Reddit stories into viral Shorts with one click.
- Synthesize natural Kokoro ONNX neural voices (Heart, Bella, Adam, Michael, Sarah, Nicole) with sub-2ms preview caching over dynamic gameplay backgrounds (Minecraft parkour, GTA racing, subway runner).

### 9. ✂️ In-App 9:16 Video Editor & Branding Suite
- Real-time video player with scrubber timeline.
- **Logo Overlays**: Draggable watermark, transparency slider (0% to 100%), scale adjustment (5% to 50%), and auto chroma-key background removal.
- **Timed Text Cards**: Drag custom text onto the 9:16 canvas and set exact in/out timestamps.

### 10. ⚡ 5-Second In-Place Live Updater
- Never redownload full installers for feature updates. Press **Update** inside the app to download and patch your setup via `update-vX.X.X.zip` in under 5 seconds!

---

# 🥊 Clipify AI vs Paid Clippers Battle

Why pay recurring monthly subscriptions for cloud waitlists and video caps? Here is how Clipify AI crushes the commercial competition:

| Feature | OpusClip | Munch | Submagic | Klap | Vizard.ai | 🏆 Clipify AI (v4.0.11) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Monthly Pricing** | $19 – $49/mo | $49 – $119/mo | $20 – $50/mo | $29 – $79/mo | $16 – $32/mo | **100% Free ($0/mo)** |
| **Annual Cost** | $228 – $588/yr | $588 – $1,428/yr | $240 – $600/yr | $348 – $948/yr | $192 – $384/yr | **$0 (Zero Forever)** |
| **Processing Location** | Cloud Server | Cloud Server | Cloud Server | Cloud Server | Cloud Server | **100% Local PC** |
| **Video Privacy** | Uploaded to cloud | Uploaded to cloud | Uploaded to cloud | Uploaded to cloud | Uploaded to cloud | **100% Private (No Uploads)** |
| **Duration Limit** | 60–150 min/mo | Credit-limited | 20–40 videos/mo | 10–30 videos/mo | 120–300 min/mo | **Unlimited Video Length** |
| **Watermarks** | Yes (Free tier) | Yes (Free tier) | Yes (Free tier) | Yes (Free tier) | Yes (Free tier) | **Zero Watermarks Ever** |
| **Live Stream Clipper** | ❌ None | ❌ None | ❌ None | ❌ None | ❌ None | **✅ Live Studio (OBS RTMP)** |
| **Built-in AI Assistant** | ❌ None | ❌ None | ❌ None | ❌ None | ❌ None | **✅ Clippy AI Co-Pilot** |
| **Solo Smart Fallback** | ❌ Chops in half | ❌ Chops in half | ❌ Chops in half | ❌ Fails | ❌ Chops in half | **✅ Auto 9:16 Full Solo** |
| **Draggable Split Resizer** | ❌ Fixed 50/50 | ❌ Fixed 50/50 | ❌ Fixed 50/50 | ❌ Fixed 50/50 | ❌ Fixed 50/50 | **✅ Draggable 30%–70%** |
| **Anti-Burst Upscaler** | ❌ Cloud bitrate | ❌ Compressed | ❌ Compressed | ❌ Compressed | ❌ Compressed | **✅ Lanczos + Unsharp** |
| **Faceless Narrator TTS** | ❌ None | ❌ None | ❌ None | ❌ None | ❌ None | **✅ Kokoro Neural TTS** |
| **In-Place Live Updater** | ❌ None | ❌ None | ❌ None | ❌ None | ❌ None | **✅ 1-Click Fast Update** |
| **Works 100% Offline** | ❌ Requires Web | ❌ Requires Web | ❌ Requires Web | ❌ Requires Web | ❌ Requires Web | **✅ Fully Offline Ready** |

---

## 📸 Desktop Studio Tour

### 🎬 Create Studio: High-CTR AI Video Clipper
<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="Clipify AI Create Studio Dashboard" width="100%">
</p>

*The main control cockpit: import YouTube URLs or local MP4 files, choose editing modes (Gaming, Viral, Funny, Dramatic, Educational, Story), pick Ollama models, and batch-render vertical shorts.*

---

### 🧪 Beta Testing Lab & Interactive Split Resizer
<p align="center">
  <img src="docs/screenshots/beta_testing.png" alt="Clipify AI Beta Testing Lab" width="100%">
</p>

*Fine-tune your compositions: interactively drag the split screen slider between 30% and 70%, customize live video padding, and add timed text overlays on the 9:16 canvas.*

---

### 🔴 Live Studio: Real-Time Stream Clipper (OBS Studio & RTMP)
<p align="center">
  <img src="docs/screenshots/live_studio.png" alt="Clipify AI Live Studio" width="100%">
</p>

*Stream live while Clipify AI monitors your audio and gameplay. Ingest directly from OBS RTMP (`rtmp://127.0.0.1:1935/live`), auto-detect stream climax highlights, and export Shorts in real-time.*

---

### 🎙️ Narrate Studio: Faceless Story Shorts Studio
<p align="center">
  <img src="docs/screenshots/narration.png" alt="Clipify AI Narrate Studio" width="100%">
</p>

*Generate viral scripts with local Qwen AI, pick from hyper-realistic Kokoro neural voices, preview audio with sub-2ms caching, and burn subtitles directly over background gameplay.*

---

### 🤖 Model Hub & Engine Manager
<p align="center">
  <img src="docs/screenshots/model_hub.png" alt="Clipify AI Model Hub" width="100%">
</p>

*Discover, benchmark, and switch between local Ollama models (`qwen2.5:3b`, `qwen3:4b`, `deepseek-r1`, `llama3.2`) with live latency and VRAM analytics.*

---

### 🎛️ 9:16 Video Editor & Project Archive
<p align="center">
  <img src="docs/screenshots/projects.png" alt="Clipify AI Projects & Editor" width="100%">
</p>

*Organize, preview, and customize rendered Shorts with draggable watermarks, opacity sliders, chroma key background removal, and direct social export.*

---

## ⚡ How Clipify AI Works (Local Architecture)

```mermaid
flowchart TD
    A["Source Video / OBS RTMP Stream"] --> B["WhisperX Audio Transcription"]
    B --> C["Word-Level Timestamps & Confidence"]
    C --> D["Local Ollama AI (Qwen / Llama)"]
    D --> E["Viral Hook & Highlight Evaluation"]
    
    A --> F["Computer Vision Spatial Face Tracker"]
    F --> G{"Detected People in Scene"}
    G -->|"2 Distinct Speakers"| H["Dual-Panel Split (Speaker 1 Top / Speaker 2 Bottom)"]
    G -->|"1 Speaker (Solo)"| I["Full-Frame Tracked 9:16 (Smart Solo Fallback)"]
    G -->|"Streamer Webcam"| J["Gaming Layout (Gameplay Top / Streamer Bottom)"]
    
    E --> K["Lossless Subclip Trim (-crf 0)"]
    H --> L["Anti-Burst Lanczos Upscaler"]
    I --> L
    J --> L
    K --> L
    
    L --> M["Burn Hormozi Kinetic ASS Captions"]
    M --> N["Apply Optional Logo / Text Watermark"]
    N --> O["Final Polished 1080x1920 Short"]
```

---

## 🚀 Quick Start Guide

### Method 1: Windows 1-Click Installer (Recommended)

1. Download **[`Clipify.AI.Setup.4.0.11.exe`](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/download/v4.0.11/Clipify.AI.Setup.4.0.11.exe)** (331.8 MB).
2. Run the installer. It will automatically:
   - Configure embedded Python 3.11 runtime.
   - Install required FFmpeg binaries, WhisperX, and PyTorch.
   - Detect or pull local Ollama models (`qwen2.5:3b`).
   - Create desktop and Start Menu shortcuts.
3. Launch **Clipify AI** from your desktop and start creating viral shorts!

---

### Method 2: Manual Developer Setup (From Source)

```powershell
# 1. Clone the repository
git clone https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE.git
cd Clipify-AI-Video-Clipper-FREE

# 2. Create and activate a Python 3.11 virtual environment
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1

# 3. Install runtime dependencies
pip install -r requirements-runtime.txt

# 4. Pull your preferred Ollama model
ollama pull qwen2.5:3b

# 5. Launch Clipify AI Studio
python app.py
```

Open `http://127.0.0.1:5000` in your web browser.

---

## 📄 License & Creator Credits

This project is licensed under the **Creative Commons Attribution-NonCommercial 4.0 International License (CC BY-NC 4.0)**.

- **Attribution**: You must give appropriate credit to the creator (`sherlock-dev-ai`) and provide a link to the [official repository](https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE).
- **Non-Commercial**: Free for personal, creator, and non-commercial community use.
- **Commercial Licensing**: For commercial licensing inquiries, contact: `betterpopcorns@gmail.com`.

Developed with ❤️ by [sherlock-dev-ai](https://github.com/sherlock-dev-ai).

**Connect & Support**:
- Instagram: [**@sherlock.fy**](https://instagram.com/sherlock.fy)
- Instagram Community: [**Join Group Chat**](https://ig.me/j/AQj1lYCWh_iV_S7J/)
- Discord: **sherlock.fy**

⭐ **Star the repository** if you love free, private, local AI tools!
