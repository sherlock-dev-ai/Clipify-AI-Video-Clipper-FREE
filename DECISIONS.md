# Architectural & Scope Decisions

1. **OS-secure HF token storage without new dependencies (W3):**
   - `cryptography` and `keyring` are not installed in `L:\tester\runtime`. On Windows, we use built-in Windows DPAPI (`ctypes.windll.crypt32.CryptProtectData` / `CryptUnprotectData`) storing the encrypted blob in `data/hf_token.dpapi` (gitignored). On non-Windows POSIX systems, fallback to `0o600` file or env var `HF_TOKEN`. Never stored in plain text in the browser or logged.

2. **Remove fake `local-cinematic-ffmpeg` AI Video generator (W3):**
   - Per Rule 5 ("No fakes"), the procedural skyline/moon + text slideshow generator is removed completely. Local AI Video only executes real Wan/Agnes diffusion checkpoints (or a configurable remote-GPU endpoint / BYOK Cloud Agnes adapter). On machines without CUDA PyTorch or sufficient VRAM (`torch 2.8.0+cpu` + `6 GB RTX A3000`), the UI honestly displays hardware requirements and offers remote-GPU or Cloud BYOK instead of faking output.

3. **Real Wan 2.1 / 2.2 & Agnes-AI catalog (W3):**
   - All repo IDs, total file sizes, and licences were verified live via `huggingface_hub.HfApi.model_info()` (2026-12-23). Model downloads default to the drive with the most free space (`Z:\ClipifyAI_Models` when `Z:` exists with >100 GB free, configurable by `AI_VIDEO_MODELS_DIR`), because `L:` has only `27.45 GB` free.

4. **Single-source sidebar navigation partial (W1):**
   - Extracted the shared sidebar navigation list into `templates/_sidebar_nav.html` included by `index.html`, `live.html`, and `narrate.html` with `active_nav` parameter, eliminating drift permanently.

5. **Minimal changes to existing app architecture:**
   - Reused Flask + Jinja + vanilla CSS/JS + `ThreadPoolExecutor` + existing design tokens. No new JS framework, no bundler rewrite, no editor rewrite.

6. **Licence-safe fonts for Animated Stories (W4):**
   - All caption fonts come from Google Fonts (OFL / Apache-2.0): Creepster, Nosifer, Bangers, Luckiest Guy, Permanent Marker, Special Elite, Anton, Bebas Neue, Press Start 2P, Pacifico, Poppins. Downloaded once into `jobs/_stories/assets/` and served via `/api/stories/fonts/<key>` so the live browser preview and server-side Pillow renderer load the exact same `.ttf` file.

7. **Git safety net:**
   - Tagged current HEAD as `pre-final-upgrade` and branched `final-upgrade`. Pre-existing uncommitted edits from prior sessions were intentionally left untouched so we do not lose or mix unrelated work; each phase commits strictly the files belonging to that work item.


## v7.0.0 Decisions
- **Bug Hunter Multiplier (W4):** Reconciled `5x` vs `10x` note in favor of **`10x`** to match the user-facing cooldown modal copy ("Find a bug in the app to get 10x usage") and backend quota enforcement (`Normal`: 1/hr, `Bug Hunter`: 10/hr, `VIP`/`Admin`: unlimited).
- **Supabase Migration (W2/W4/W5):** Live probe showed `clipify_accounts` returns `200`, while `clipify_promoted_clips`, `clipify_promoted_claims`, and `clipify_usage_events` return `404`. Added `supabase/v7_schema.sql` (without touching `website data/supabase_setup.sql`). Backend enforces all rules server-side with automatic Supabase REST sync when tables exist and transparent SQLite fallback + honest status flag (`cloud_synced: true/false`) when tables are not yet deployed.
- **Beta Access Codes (W1):** Normalized case-insensitive trimmed verification supporting both `B3TA2027` and legacy `BETACLIPPY2027` (plus `CLIPIFY_AUTOCLIP_BETA_CODE` env override) via PBKDF2-SHA256 / `hmac.compare_digest` without leaking entered codes in logs.
- **Admin Panel Isolation (W5):** Gated strictly on **both** (a) Windows desktop runtime (`not isAndroidApp`, HTTP `X-Clipify-Platform: windows`, rejected on Android UA/platform header) AND (b) username `sherlock.fy` (case-insensitive) verified server-side.


## Final Master QA Decisions (2026-12-24)
- **Branch/Tag Preservation:** Existing `release-7.0.0` (`b53376fb`) and tag `pre-7.0.0` (`d68d0522`) already exist from an earlier pass. Rather than resetting or force-moving them, we tagged the current latest HEAD (`c9618718`, which includes v24 `180s` clip length + perf fixes + TikTok OAuth v2) as `pre-final-qa-7.0.0` and created branch `final-qa-7.0.0`.
- **Sidebar & Badge Precedence:** Preserved the user's explicit later customizations in `templates/_sidebar_nav.html` (prompt 49/50: `VIP`, `Trending (LIVE)`, `Create`, `Narrate`, `Sludge Clips`, `Live Studio`, `Animated Stories (NEW)`, `AI Video (BETA)`, `Auto Clipping (BETA)`, `Projects & Editor`, `Instant Clipping` without `BETA`, `Promote Clips` without `BETA`) and kept `sherlock.fy` Admin Panel gated server-side without showing "sherlock.fy" / "windows only" strings in UI copy (prompt 32).
- **Local AI Video Hardware Honesty:** This PC has `RTX A3000 Laptop GPU (6 GB VRAM)` and `torch 2.8.0+cpu` (`cuda: False`). Local Wan 2.x diffusion cannot execute on this hardware; AI Video honestly reports hardware requirements and points to remote-GPU / Cloud BYOK instead of faking static output.
