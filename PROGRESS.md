# Creator Studio Final Upgrade — Progress

## Safety Net & Tracking
- [x] Create `PROGRESS.md`
- [x] Kill stale background tasks
- [x] Create git branch `final-upgrade` and tag `pre-final-upgrade` (baseline commit check)
- [x] Create `DECISIONS.md`

## Phase 0: Recon (read-only)
- [x] Map repo stack, router, state, styling, backend, job queue, storage, sidebar sources
- [x] Check hardware: GPU, VRAM, RAM, free disk, CUDA, FFmpeg, Python, Node
- [x] Study all 5 reference images (attached screenshots)
- [x] Check phone setup (`adb devices` — checked, currently empty at `Z:\LDPlayer\LDPlayer14\adb.exe`)
- [ ] Capture baseline screenshots in `qa/baseline/` (desktop 1440x900, mobile 390x844)
- [x] Write `docs/RECON.md`

## Work Items
- [x] **W1.** Sidebar must never change (`templates/_sidebar_nav.html` + `tests/test_w1_sidebar.py` passed; screenshots pending final live check)
- [x] **W2.** Projects hub (6 9:16 category tiles + filtering + wrap chips + keep editor below + `tests/test_w2_projects_hub.py` passed; responsive screenshots pending final live check)
- [x] **W3.** AI Video: make it real (removed fake `local-cinematic-ffmpeg`, real LLM shot list + Wan 2.1/2.2 verified HF repos + honest hardware detection + Agnes-AI repos + Model Manager drawer with DPAPI token storage, live SSE downloads, pause/resume/cancel, delete + 3-zone UI + `tests/test_ai_video_creation.py` 8/8 passed; honest blocker: `torch 2.8.0+cpu`, missing `diffusers`/`accelerate`, 6 GB VRAM)
- [x] **W4.** Animated Stories: caption style panel matching Image 4 (curated swatches + custom picker for text & outline, 11 OFL/Apache-2.0 TTF font files cached locally in `static/fonts/` for exact preview/renderer parity, 8 presets rendered in `qa/stories/caption_presets_rendered.png`, live browser screenshot pending final live check)
- [x] **W5.** Animated Stories: script-matched backgrounds & rich 16 locations/26 props (2D & 2.5D translucent light cones/depth blur verified visually via `qa/stories/locations_sheet_2d.png` & `locations_sheet_2.5d.png`, keyword-to-prop matching, variety rule >=4 looks per 9 scenes, 29/29 pytest passed)
- [x] **W6.** Clip engine: find best part instead of blind 60s (`highlight_engine.py` unified energy/burst/rate/scene/LLM scorer + silence/sentence snapping + variable length 20–60s; wired into `sludge_service.py` w/ burned-in ASS captions + `score`/`reason` badges in `static/sludge.js`, `/api/highlights/analyze`, and upgraded `AndroidMediaProcessor.kt` `findHighlightWindowsMs` + `android_bridge.js`)
- [x] **W7.** Real test with YouTube video (`https://www.youtube.com/watch?v=eyo9Bb9HAjc`) across Create, Instant Clips, and Sludge Clips on desktop — all 6 MP4s rendered & verified (`1080×1920`, 9:16, variable lengths 33.24s–45.52s, `-14.9` to `-15.1 dB`, 0 black/freeze events, contact sheets inspected in `qa/clips/<mode>/`); defects caught & noted (`.COM` sponsor start at `307s` -> added penalty, `default_bg.mp4` not cached for Sludge bottom panel, top-right facecam edge cropped in center crop)
- [ ] **W8.** Phone install & test (`adb devices`, build/install debug APK or update existing app, test all flows + screenshots + console)

## Deployment & Final Report
- [ ] Regression guard (re-screenshot unchanged pages vs `qa/baseline/`, run tests/build)
- [ ] `.env.example`, health check, logging, queue/disk guards, cleanup
- [ ] Write `DEPLOY.md`
- [ ] Write `FINAL_REPORT.md` with honest PASS / PARTIAL / BLOCKED statuses and evidence
