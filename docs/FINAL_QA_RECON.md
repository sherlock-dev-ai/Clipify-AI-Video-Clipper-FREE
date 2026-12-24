# Phase 0 Recon — Final Master QA (`v7.0.0`)

Date: 2026-12-24 21:45 IST  
QA Branch: `final-qa-7.0.0` (branched from `perf-mobile-instant` `c9618718`, tag `pre-final-qa-7.0.0`; prior `release-7.0.0` `b53376fb` and `pre-7.0.0` `d68d0522` left untouched).

## 1. Environment & Tooling
| Component | Status | Details |
| --- | --- | --- |
| Windows Desktop | OK | Windows 11, `15.2 GB` RAM, `L:` `24.5 GB` free, `C:` `31.6 GB` free |
| GPU / VRAM | OK (6 GB cap) | `NVIDIA RTX A3000 Laptop GPU`, `6144 MiB` total (`5989 MiB` free), driver `596.86` |
| PyTorch (`L:\tester\runtime`) | CPU-only | `torch 2.8.0+cpu`, `cuda: False` — local Wan 2.x diffusion CANNOT run natively on this PC |
| Ollama | OK | `qwen3:4b` (`2.5 GB`), `llava:7b` (`4.7 GB`) |
| FFmpeg / ffprobe | OK | `9.0.1-essentials_build` at `L:\tester\tools\ffmpeg\ffmpeg-9.0.1-essentials_build\bin\` (not on default `PATH`) |
| `yt-dlp` | PARTIAL | `L:\ClipifyAI\yt-dlp.exe` (`108,362` B) exits silently with no version output; Python module `yt_dlp 2026.10.26` works |
| Python | OK | `3.11.9` (`L:\tester\runtime\Scripts\python.exe`), `3.14.6` (Playwright) |
| Node / npm | OK | `v24.19.0` (use `npm.cmd`, `npm.ps1` blocked by ExecutionPolicy) |
| Java / Android | OK | OpenJDK `17.0.21.1`, `compileSdk 36`, `targetSdk 36`, `versionCode 24`, `versionName "7.0.0"`, `keystore.properties` present |
| USB Android Phone | OK | `MFSKAYPJCY95DI5T`, Xiaomi 15T Pro (`2506BPN68G`), Android `17` (API `37`), `1280×2772` @ `520 dpi` |
| Windows Installer Builder | OK | Electron Builder at `L:\ClipifyAI\build\installer_app` (`out\Clipify.AI.Setup.7.0.0.exe` exists) |
| Running Server | OK | `http://127.0.0.1:5000/` responding `HTTP 200` |
| Diagnostics CLI | NOTE | `pytest 9.2.0` installed; `pyright`/`pyrefly`/`ruff`/`flake8`/`eslint` CLI not installed in PATH or `runtime` |

## 2. DO NOT TOUCH Shared / Legacy Files (Baseline SHA-256)
| Path | Bytes | SHA-256 |
| --- | ---: | --- |
| `L:\ClipifyAI\website data\index.html` | `67,660` | `98D8D68979E691562FF63E6C977AE40FCAF0B1E15B7FCEA6B25FC8F777CD974F` |
| `L:\ClipifyAI\website data\supabase_setup.sql` | `2,261` | `8D6EDC8B6AD937AF9C6564781BCD7BF306B8E6F98DD80F2A64471CEC4CD50925` |
| `L:\ClipifyAI\playstore-assets\playstore-icon-512.png` | `167,021` | `D6D26BB0C80BC876B931FFCEFE2374673F322A0C3D92E1908EFE4768E8F98154` |
| `L:\ClipifyAI\Clipify 1.0.0 BETA.ipa` | `13,268,365` | `4406C70FCC69F30C08BCEAC6108AC93A7A76E67A911AC78D7E57D799A3E0AD62` |
| `L:\ClipifyAI\clipify MAC\dist\Clipify.AI.mac.beta.0.01.dmg` | `275,575,514` | `990F88C442DBDBFE1EC9C1EAADE0019D5806F90D830074F8249C7A9AB741C6EE` |

## 3. Working Tree Notice
`git status --porcelain` shows `432` pre-existing dirty/untracked entries from prior sessions (including unstaged deletions like `website/`, `upload_*.py`, and untracked `qa/`, `backups/`, `data/`). We leave all unrelated working-tree entries untouched and commit only scoped QA fixes.
