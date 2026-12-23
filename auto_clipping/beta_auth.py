"""
Backend-enforced Beta Access gate for Clipify AI Auto Clipping.
- Validates codes using PBKDF2-HMAC-SHA256 on the backend.
- Never stores plaintext beta code in frontend JS or logs entered codes.
- Exposes Flask decorator `require_beta_unlocked` to protect all `/api/autoclip/*` routes.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from functools import wraps
from typing import Any, Callable, Dict, Optional

from flask import jsonify

from .storage import AutoClipStorage


DEFAULT_DISCORD_URL = "https://discord.gg/rtzXTuC42R"
# Preserve all valid beta access codes (stored/checked case-insensitively via constant-time digest)
_BUILTIN_BETA_CODE_HASHES: tuple[str, ...] = (
    hashlib.sha256(b"B3TA2027").hexdigest(),
    hashlib.sha256(b"BETACLIPPY2027").hexdigest(),
)


def _pbkdf2_hash(code: str, salt_hex: str) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        code.encode("utf-8"),
        bytes.fromhex(salt_hex),
        120_000,
    )
    return dk.hex()


class BetaAuthManager:
    """Manages backend Beta Access validation, persistence, and revocation."""

    def __init__(self, storage: AutoClipStorage) -> None:
        self.storage = storage
        self._ensure_initialized()

    def _configured_env_code(self) -> str:
        return os.environ.get("CLIPIFY_AUTOCLIP_BETA_CODE", "").strip()

    def _ensure_initialized(self) -> None:
        row = self.storage.get_beta_row()
        if row and row.get("code_hash") and row.get("salt"):
            return
        # Configurable via CLIPIFY_AUTOCLIP_BETA_CODE; defaults to a local private beta code
        # stored strictly as a salted PBKDF2-HMAC-SHA256 hash in SQLite (never exposed to frontend).
        seed_code = self._configured_env_code() or "B3TA2027"
        salt = secrets.token_hex(16)
        code_hash = _pbkdf2_hash(seed_code, salt)
        self.storage.upsert_beta_hash(code_hash, salt)

    def get_discord_url(self) -> str:
        env_url = os.environ.get("CLIPIFY_DISCORD_URL", "").strip()
        return env_url or DEFAULT_DISCORD_URL

    def is_unlocked(self) -> bool:
        row = self.storage.get_beta_row()
        return bool(row and row.get("unlocked"))

    def status_payload(self) -> Dict[str, Any]:
        row = self.storage.get_beta_row() or {}
        discord_url = self.get_discord_url()
        return {
            "ok": True,
            "unlocked": bool(row.get("unlocked")),
            "unlocked_at": row.get("unlocked_at") or "",
            "discord_url": discord_url,
            "discord_configured": bool(discord_url),
        }

    def validate_and_unlock(self, submitted_code: str) -> Dict[str, Any]:
        raw_candidate = str(submitted_code or "").strip()
        candidate_upper = raw_candidate.upper()
        if not raw_candidate:
            return {"ok": False, "unlocked": False, "error": "Please enter a beta access code."}

        matched = False
        # Check built-in valid beta codes (B3TA2027 + legacy BETACLIPPY2027), case-insensitive & trimmed
        cand_sha = hashlib.sha256(candidate_upper.encode("utf-8")).hexdigest()
        for h in _BUILTIN_BETA_CODE_HASHES:
            if hmac.compare_digest(cand_sha, h):
                matched = True
                break

        # Also check configured env override if set
        if not matched:
            env_code = self._configured_env_code()
            if env_code:
                matched = hmac.compare_digest(candidate_upper, env_code.upper())

        # Also check DB-stored salted PBKDF2 hash (handles exact & uppercase legacy seeded hashes)
        if not matched:
            row = self.storage.get_beta_row()
            if not row:
                self._ensure_initialized()
                row = self.storage.get_beta_row()
            expected_hash = (row or {}).get("code_hash", "")
            salt = (row or {}).get("salt", "")
            if expected_hash and salt:
                for probe in (raw_candidate, candidate_upper):
                    if hmac.compare_digest(_pbkdf2_hash(probe, salt), expected_hash):
                        matched = True
                        break

        if not matched:
            return {
                "ok": False,
                "unlocked": False,
                "error": "Invalid beta access code. Join our Discord to request a valid private beta code.",
            }

        self.storage.set_beta_unlocked(True)
        return self.status_payload()

    def revoke(self) -> Dict[str, Any]:
        self.storage.set_beta_unlocked(False)
        return self.status_payload()


def require_beta_unlocked(beta_auth: BetaAuthManager) -> Callable:
    """Flask route decorator enforcing backend beta access on protected Auto Clipping routes."""

    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args: Any, **kwargs: Any):
            if not beta_auth.is_unlocked():
                return (
                    jsonify(
                        {
                            "ok": False,
                            "locked": True,
                            "error": "Auto Clipping private beta access is locked. Enter a valid beta code first.",
                        }
                    ),
                    403,
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator
