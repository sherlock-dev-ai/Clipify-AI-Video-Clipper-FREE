# Clipify AI Creator Studio — v7.0.0 Ultimate Release Progress

## Guardrails & Safety Net
- [x] `git status`, `git diff --stat`, and untracked files checked
- [x] Created branch `release-7.0.0` and tag `pre-7.0.0` (commit `d68d0522`)
- [x] Shared / legacy folders cataloged under "DO NOT TOUCH" in `docs/RECON.md`

## Phase 0: Recon & Baseline (Read-Only)
- [x] Map repo layout, backend/cloud/auth, shared folders, and `v6.0.50` release assets (`.ipa` + `.dmg` SHA256 verified)
- [x] Verify `adb devices` -> `MFSKAYPJCY95DI5T` (`2506BPN68G` Xiaomi 15T Pro, Android 17, SDK 37)
- [x] Write updated `docs/RECON.md` (v7.0.0 section + DO NOT TOUCH checksums)
- [x] Capture baseline/live screenshots in `qa/v7/` & `qa/release-7.0.0/`

## Work Items (W1–W9)
- [x] **W1.** Beta Access Code Fix (`B3TA2027`, trimmed + case-insensitive, legacy `BETACLIPPY2027` preserved, tested on backend + live UI + Android bridge)
- [x] **W2.** Promote Clips — BETA lock removed, cloud-first feed (`supabase/v7_schema.sql` + SQLite fallback), 7-day auto-expiry, promoter `username`, 1-coin atomic cost (`402` enforced), real external Watch/See Video + "Like the video for 0.2 coins", 15-video cap (`X / 15`), 24h VIP indigo glow pinning, mobile stacking grid fix
- [x] **W3.** Auto Clipping — direct YouTube/Instagram/TikTok link bars (raw OAuth collapsed inside `<details>`), BETA tag & `B3TA2027` lock preserved, eager 403 console error fixed
- [x] **W4.** Roles, Quotas, 1-Hour Cooldowns & Discord Upsell (`Normal`: 1/hr, `Bug Hunter`: 10x/hr + badge, `VIP`/`Admin`: unlimited; cooldown modal w/ timer + Upgrade to VIP + "Find a bug in the app to get 10x usage" + Join Discord; `NEW` badges on AI Videos & Animated Stories across desktop & mobile; 10x reconciled in `DECISIONS.md`)
- [x] **W5.** Windows-Only Admin Panel (`sherlock.fy` only, hidden on Android even for `sherlock.fy`, HTTP `403` for non-admins & Android UA/header; fixed caller-header bug reading `X-Clipify-User` instead of target `payload.username`; modal `×` glyph centered)
- [x] **W6.** Sidebar Branding (`Clipify AI 7` w/ highlighted indigo `7` + `CREATOR STUDIO`) & Update Modal **Master Fix Files** (`112/112` core files healthy, fixed semver check so `v7.0.0` does not offer downgrade to `v6.0.50`)
- [x] **W7.** Installer UI Overhaul (clean dark studio layout, `Clipify AI 7` highlighted `7` + `CREATOR STUDIO`, zero forest clutter, CSP fixed) & rebuilt `Clipify.AI.Setup.7.0.0.exe` (`347,462,648` B)
- [ ] **W8.** Mobile Parity & Real USB Device Testing — code ported & `Clipify.AI.v7.0.0.apk` (`96,079,598` B) + `.aab` (`64,807,554` B) built; `adb install -r` blocked by phone showing `device unauthorized` (tap Allow on USB debugging prompt)
- [x] **W9.** Release `7.0.0`, Artifact Bundle (`.exe`, `.apk`, `.aab`, `update-v7.0.0.zip`, carried-over `6.0.50` `.ipa` & `.dmg` w/ SHA256), screenshot showcase in `qa/release-7.0.0/`

## Final Verification
- [x] Leak & isolation audit (`DO NOT TOUCH` SHA-256 unchanged byte-for-byte, zero secrets staged)
- [x] Write `FINAL_REPORT_7.0.0.md` with honest PASS / PARTIAL / BLOCKED table & artifact checksums
