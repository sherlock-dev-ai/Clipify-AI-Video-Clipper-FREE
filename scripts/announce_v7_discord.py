"""Announce Clipify AI ELITE 7 (v7.0.0) to Discord via environment variables only.

Usage:
  python scripts/announce_v7_discord.py --dry-run
  DISCORD_BOT_TOKEN=... DISCORD_ANNOUNCE_CHANNEL_ID=... python scripts/announce_v7_discord.py
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
STATE_FILE = ROOT / "data" / "announced_versions.json"
VERSION = "v7.0.0"
RELEASE_URL = "https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases/tag/v7.0.0"
REPO_IMG_BASE = "https://raw.githubusercontent.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/main/assets/readme-v7"


def build_payload() -> dict:
    return {
        "embeds": [
            {
                "title": "Clipify AI ELITE 7 (v7.0.0) is LIVE!",
                "url": RELEASE_URL,
                "description": (
                    "The biggest free & local Creator Studio upgrade across **Windows Desktop** and **Android Mobile**.\n\n"
                    "• **Diamond-White `7` Branding** & `CREATOR STUDIO` header\n"
                    "• **Enhanced Forest Theme Installer** (`Clipify.AI.Setup.7.0.0.exe`)\n"
                    "• **Animated Stories (`NEW`)** — 11 local fonts, 8 caption presets, 16 locations, 2D default + `2.5D BETA`\n"
                    "• **AI Video (`BETA`)** — Wan 2.1/2.2, Agnes-AI & Model Manager\n"
                    "• **Promote Clips (Unlocked)** — 1-coin cost, `0.2`-coin external claims (`15/15` cap), 24h VIP glow\n"
                    "• **Auto Clipping (`BETA`)** — Direct YouTube / Instagram / TikTok linking\n"
                    "• **Master Fix Files** — 112-file SHA-256 integrity audit & full scrollable release notes\n\n"
                    f"[Download v7.0.0]({RELEASE_URL}) · [Full Changelog]({RELEASE_URL})"
                ),
                "color": 0x6366F1,
                "image": {"url": f"{REPO_IMG_BASE}/01_home_v7_brand.png"},
                "thumbnail": {"url": f"{REPO_IMG_BASE}/05_installer_fullscreen.png"},
                "footer": {"text": "Clipify AI 7 · Creator Studio"},
            }
        ]
    }


def _load_announced() -> set[str]:
    if not STATE_FILE.is_file():
        return set()
    try:
        return set(json.loads(STATE_FILE.read_text(encoding="utf-8")))
    except Exception:
        return set()


def _save_announced(items: set[str]) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(sorted(items), indent=2), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Announce a Clipify AI release to Discord.")
    parser.add_argument("--dry-run", action="store_true", help="Print embed payload without posting.")
    parser.add_argument("--version", default=VERSION, help="Version tag to announce (default: v7.0.0).")
    args = parser.parse_args()

    payload = build_payload()
    if args.dry_run:
        print(json.dumps(payload, indent=2))
        return 0

    announced = _load_announced()
    if args.version in announced:
        print(f"SKIP: {args.version} was already announced (preventing double-post).")
        return 0

    token = os.environ.get("DISCORD_BOT_TOKEN", "").strip()
    channel_id = os.environ.get("DISCORD_ANNOUNCE_CHANNEL_ID", "").strip()
    if not token or not channel_id:
        print("BLOCKED: Set DISCORD_BOT_TOKEN and DISCORD_ANNOUNCE_CHANNEL_ID environment variables.", file=sys.stderr)
        return 2

    resp = requests.post(
        f"https://discord.com/api/v10/channels/{channel_id}/messages",
        headers={"Authorization": f"Bot {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=20,
    )
    if resp.status_code not in (200, 201):
        print(f"ERROR: Discord API returned HTTP {resp.status_code}: {resp.text[:250]}", file=sys.stderr)
        return 1

    announced.add(args.version)
    _save_announced(announced)
    print(f"OK: Announced {args.version} (message_id={resp.json().get('id')})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
