"""Clipify AI — Account Profile (PFP + Username w/ Password Re-Auth) & Global Community Chat + @Clipify AI."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
CHAT_UPLOADS_DIR = DATA_DIR / "chat_uploads"
PFP_UPLOADS_DIR = DATA_DIR / "pfp_uploads"
CHAT_DB_PATH = DATA_DIR / "global_chat.db"
DATA_DIR.mkdir(parents=True, exist_ok=True)
CHAT_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
PFP_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

CLOUD_API_BASE = os.environ.get("CLIPIFY_API_BASE", "https://db.projectclipzy.workers.dev").rstrip("/")
SUPABASE_URL = CLOUD_API_BASE
SUPABASE_KEY = ""
GLOBAL_ROOM_ID = "global"
MAX_CHAT_MESSAGES = 100
MAX_CONTENT_LEN = 500
MAX_CHAT_IMAGE_BYTES = 400 * 1024
MAX_CLOUD_IMAGE_DATA_URL_LEN = 260 * 1024
MAX_PFP_BYTES = 200 * 1024
MSG_COOLDOWN_SEC = 5.0
AI_COOLDOWN_SEC = 15.0

_LOCK = threading.Lock()
_USER_COOLDOWNS: dict[str, float] = {}
_AI_COOLDOWNS: dict[str, float] = {}
_SB_CHAT_MISSING_UNTIL = 0.0
_USERNAME_RE = re.compile(r"^[a-zA-Z0-9._-]{3,28}$")
_AI_MENTION_RE = re.compile(r"@\s*clipify\s*ai\b", re.IGNORECASE)
_DETAIL_REQUEST_RE = re.compile(
    r"\b(in detail|detailed|step[\s-]*by[\s-]*step|explain fully|full explanation|long answer|deep dive|elaborate)\b",
    re.IGNORECASE,
)

# Maintainable word-boundary slur/profanity blocklist (add extra terms here as needed)
SLUR_TERMS = (
    "nigger", "nigga", "faggot", "fag", "kike", "chink", "spic", "wetback",
    "tranny", "retard", "retarded", "cunt",
    "motherfucker", "fucking", "fucked", "fucker", "fuck",
    "bullshit", "shitty", "shit",
    "bitches", "bitch", "asshole", "dumbass", "bastard",
    "dick", "cock", "pussy", "slut", "whore",
)
_PROFANITY_WORDS = SLUR_TERMS
_PROFANITY_RE = re.compile(
    r"\b(" + "|".join(re.escape(w) for w in sorted(SLUR_TERMS, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)
_URL_OR_DATA_RE = re.compile(r"(data:[a-zA-Z0-9.+/-]+;base64,[A-Za-z0-9+/=]+|https?://[^\s<>\"')\]}]+)", re.IGNORECASE)
_BOT_MARKER_PREFIX = "[[CLIPIFY_AI_BOT]]"


def _build_beta_code_regex() -> re.Pattern[str]:
    """Build case-insensitive regex matching built-in and env-configured beta access codes, even with separators."""
    codes: list[str] = ["B3TA2027", "BETACLIPPY2027"]
    for env_k in ("CLIPIFY_BETA_CODE", "AUTO_CLIP_BETA_CODE"):
        v = (os.getenv(env_k) or "").strip()
        if len(v) >= 4 and v.upper() not in {c.upper() for c in codes}:
            codes.append(v)
    patterns: list[str] = []
    for code in sorted(codes, key=len, reverse=True):
        # Match characters separated by optional spaces, dashes, underscores, or dots (e.g. B3TA-2027, b 3 t a - 2 0 2 7)
        spaced = r"[\s._-]*".join(re.escape(ch) for ch in code)
        patterns.append(rf"(?<![a-zA-Z0-9]){spaced}(?![a-zA-Z0-9])")
    return re.compile("|".join(patterns), re.IGNORECASE)


_BETA_CODE_RE = _build_beta_code_regex()


def censor_message_text(text: str) -> str:
    """Replace beta codes and SLUR_TERMS with matching-length '#' while preserving http(s):// URLs and data: URIs."""
    if not text:
        return ""
    parts = _URL_OR_DATA_RE.split(str(text))
    for i in range(0, len(parts), 2):
        seg = _BETA_CODE_RE.sub(lambda m: "#" * len(m.group(0)), parts[i])
        seg = _PROFANITY_RE.sub(lambda m: "#" * len(m.group(0)), seg)
        parts[i] = seg
    return "".join(parts)


def mask_beta_codes(text: str) -> str:
    """Replace beta access codes with '#' characters of equal length (URL/data safe)."""
    if not text:
        return ""
    parts = _URL_OR_DATA_RE.split(str(text))
    for i in range(0, len(parts), 2):
        parts[i] = _BETA_CODE_RE.sub(lambda m: "#" * len(m.group(0)), parts[i])
    return "".join(parts)


def mask_profanity(text: str) -> str:
    """Alias for censor_message_text()."""
    return censor_message_text(text)


def _sb_headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    h = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }
    if extra:
        h.update(extra)
    return h


def _sb_req(method: str, path: str, params: dict[str, str] | None = None, body: Any = None, timeout: int = 5) -> tuple[bool, int, Any]:
    try:
        r = requests.request(
            method,
            f"{SUPABASE_URL}/rest/v1/{path}",
            headers=_sb_headers(),
            params=params,
            json=body,
            timeout=timeout,
        )
        if 200 <= r.status_code < 300:
            try:
                return True, r.status_code, r.json()
            except Exception:
                return True, r.status_code, None
        return False, r.status_code, r.text[:260]
    except Exception as exc:
        return False, 0, str(exc)[:200]


def _db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(CHAT_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS global_chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            username TEXT NOT NULL,
            pfp_url TEXT NOT NULL DEFAULT '',
            platform TEXT NOT NULL DEFAULT 'PC',
            tags TEXT NOT NULL DEFAULT '[]',
            content TEXT NOT NULL DEFAULT '',
            image_url TEXT NOT NULL DEFAULT '',
            reply_to_id INTEGER NULL,
            is_ai INTEGER NOT NULL DEFAULT 0,
            created_at REAL NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS account_profiles (
            username TEXT PRIMARY KEY,
            pfp_url TEXT NOT NULL DEFAULT '',
            updated_at REAL NOT NULL
        )"""
    )
    return conn


def _sha256_hex(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _detect_image_ext(data: bytes) -> str | None:
    if len(data) < 12:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    return None


def _decode_data_url(data_url: str) -> tuple[bytes | None, str | None]:
    raw = (data_url or "").strip()
    if raw.startswith("data:") and "," in raw:
        raw = raw.split(",", 1)[1]
    try:
        blob = base64.b64decode(raw, validate=False)
    except Exception:
        return None, None
    ext = _detect_image_ext(blob)
    if not ext:
        return None, None
    return blob, ext


def get_user_tags(username: str, is_ai: bool = False, user_id: str = "", email: str = "") -> list[str]:
    if is_ai:
        return ["AI"]
    uname = (username or "").strip().lower()
    uid = (user_id or "").strip().lower()
    em = (email or "").strip().lower()
    tags: list[str] = []
    if (
        uid in ("686526504875982888", "discord_686526504875982888")
        or em == "gauthamnairindia@gmail.com"
        or uname in ("gauthamnairindia@gmail.com", "686526504875982888", "discord_686526504875982888")
    ):
        tags.append("Admin")
    try:
        import v7_service
        raw_role: Any = v7_service.get_user_role(username, email=em, user_id=uid)
        role_str = (str(raw_role.get("role") or "normal") if isinstance(raw_role, dict) else str(raw_role or "normal")).lower()
        for part in re.split(r"[,;\s]+", role_str):
            if part == "vip" and "VIP" not in tags:
                tags.append("VIP")
            if part in ("bug_hunter", "bughunter") and "Bug Hunter" not in tags:
                tags.append("Bug Hunter")
            if part in ("early_access", "earlyaccess") and "Early Access" not in tags:
                tags.append("Early Access")
            if part == "admin" and "Admin" not in tags:
                tags.append("Admin")
    except Exception:
        pass
    return tags


def get_profile(username: str) -> dict[str, Any]:
    uname = (username or "").strip()
    if not uname:
        return {"username": "", "pfp_url": "", "tags": []}
    pfp_url = ""
    with _LOCK:
        conn = _db()
        try:
            row = conn.execute("SELECT pfp_url FROM account_profiles WHERE LOWER(username)=LOWER(?)", (uname,)).fetchone()
            if row:
                pfp_url = str(row["pfp_url"] or "")
        finally:
            conn.close()
    return {
        "username": uname,
        "pfp_url": pfp_url,
        "tags": get_user_tags(uname),
    }


def save_pfp_bytes(username: str, blob: bytes, max_bytes: int = MAX_PFP_BYTES) -> tuple[bool, int, dict[str, Any]]:
    uname = (username or "").strip()
    if not uname:
        return False, 401, {"ok": False, "error": "Sign in required to change profile picture."}
    if len(blob) > max_bytes:
        return False, 400, {"ok": False, "error": f"Profile picture must be <= {max_bytes // 1024} KB."}
    ext = _detect_image_ext(blob)
    if not ext:
        return False, 400, {"ok": False, "error": "Only PNG, JPG, or WebP images are allowed."}
    safe_user = re.sub(r"[^a-zA-Z0-9_-]", "_", uname)[:32]
    fname = f"pfp_{safe_user}_{int(time.time())}{ext}"
    # Remove previous local PFP files for this user
    for old in PFP_UPLOADS_DIR.glob(f"pfp_{safe_user}_*"):
        try:
            old.unlink()
        except OSError:
            pass
    out_path = PFP_UPLOADS_DIR / fname
    out_path.write_bytes(blob)
    pfp_url = f"/api/account/pfp/{fname}"
    # Upload straight to Supabase Storage so PFPs work across ALL PCs & mobile devices
    cloud_pfp_url = ""
    try:
        ct = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
        st_name = f"pfp_{safe_user}{ext}"
        up = requests.post(
            f"{SUPABASE_URL}/storage/v1/object/chat_media/{st_name}",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": ct,
                "x-upsert": "true",
            },
            data=blob,
            timeout=15,
        )
        if up.status_code in (200, 201):
            cloud_pfp_url = f"{SUPABASE_URL}/storage/v1/object/public/chat_media/{st_name}?t={int(time.time())}"
            pfp_url = cloud_pfp_url
    except Exception:
        pass
    with _LOCK:
        conn = _db()
        try:
            conn.execute(
                "INSERT INTO account_profiles (username, pfp_url, updated_at) VALUES (?, ?, ?) "
                "ON CONFLICT(username) DO UPDATE SET pfp_url=excluded.pfp_url, updated_at=excluded.updated_at",
                (uname, pfp_url, time.time()),
            )
            conn.execute(
                "UPDATE global_chat_messages SET pfp_url=? WHERE LOWER(username)=LOWER(?) AND is_ai=0",
                (pfp_url, uname),
            )
            conn.commit()
        finally:
            conn.close()
    # Only write a universally reachable HTTPS URL into Supabase clipify_accounts
    if cloud_pfp_url:
        _sb_req("PATCH", "clipify_accounts", {"username": f"eq.{uname}"}, {"pfp_url": cloud_pfp_url})
    return True, 200, {"ok": True, "username": uname, "pfp_url": pfp_url}


def change_username(current_username: str, new_username: str, current_password: str) -> tuple[bool, int, dict[str, Any]]:
    cur = (current_username or "").strip()
    nxt = (new_username or "").strip()
    pw = current_password or ""

    if not cur:
        return False, 401, {"ok": False, "error": "Sign in required."}
    if not pw:
        return False, 400, {"ok": False, "error": "Current password is required to change your username."}
    if not _USERNAME_RE.match(nxt):
        return False, 400, {"ok": False, "error": "Username must be 3–28 characters (letters, numbers, ., _, - only)."}
    if nxt.lower() == cur.lower():
        return False, 400, {"ok": False, "error": "New username must be different from current username."}

    # Verify current password server-side against Supabase clipify_accounts
    ok_get, st_get, rows = _sb_req("GET", "clipify_accounts", {"username": f"eq.{cur}", "select": "username,password_hash"})
    if not ok_get or not isinstance(rows, list) or not rows:
        return False, 502 if st_get == 0 else 404, {"ok": False, "error": "Could not verify current account on server."}
    expected_hash = str(rows[0].get("password_hash") or "").strip().lower()
    given_hash = _sha256_hex(pw).lower()
    if not expected_hash or not hmac.compare_digest(given_hash, expected_hash):
        return False, 403, {"ok": False, "error": "Incorrect current password."}

    reserved = {
        "sherlock.fy", "sherlockfy", "sherlock_fy", "sherlock-fy",
        "admin", "administrator", "mod", "moderator", "staff", "owner",
        "support", "system", "official", "bot", "clipify", "clipifyai",
        "clipify_ai", "clipify.ai", "clipify-ai", "developer", "dev",
    }
    if nxt.lower() in reserved:
        return False, 403, {"ok": False, "error": f"Username '{nxt}' is reserved and cannot be used."}

    # Ensure uniqueness across BOTH clipify_accounts AND OAuth profiles (fail-closed, wildcard-safe)
    esc_nxt = nxt.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    ok_dup, st_dup, dup_rows = _sb_req("GET", "clipify_accounts", {"username": f"ilike.{esc_nxt}", "select": "username"})
    ok_pdup, st_pdup, pdup_rows = _sb_req("GET", "profiles", {"nickname": f"ilike.{esc_nxt}", "select": "nickname"})
    if not ok_dup or not ok_pdup:
        return False, 503, {"ok": False, "error": "Could not verify username availability. Please try again."}
    if any(str(r.get("username") or "").strip().lower() == nxt.lower() for r in (dup_rows or [])):
        return False, 409, {"ok": False, "error": f"Username '{nxt}' is already taken."}
    if any(str(r.get("nickname") or "").strip().lower() == nxt.lower() for r in (pdup_rows or [])):
        return False, 409, {"ok": False, "error": f"Username '{nxt}' is already taken."}

    # Perform cloud update
    ok_upd, st_upd, upd_res = _sb_req("PATCH", "clipify_accounts", {"username": f"eq.{cur}"}, {"username": nxt})
    if not ok_upd:
        return False, 502 if st_upd == 0 else 400, {"ok": False, "error": f"Username update failed (HTTP {st_upd})."}

    # Update local chat + profile cache so messages reflect new username immediately
    with _LOCK:
        conn = _db()
        try:
            conn.execute("UPDATE account_profiles SET username=?, updated_at=? WHERE LOWER(username)=LOWER(?)", (nxt, time.time(), cur))
            conn.execute("UPDATE global_chat_messages SET username=? WHERE LOWER(username)=LOWER(?) AND is_ai=0", (nxt, cur))
            conn.commit()
        finally:
            conn.close()
    prof = get_profile(nxt)
    return True, 200, {"ok": True, "old_username": cur, "new_username": nxt, "pfp_url": prof["pfp_url"], "tags": prof["tags"]}


def save_chat_image(blob: bytes) -> tuple[bool, int, dict[str, Any]]:
    if len(blob) > MAX_CHAT_IMAGE_BYTES:
        return False, 400, {"ok": False, "error": "Image must be <= 400 KB."}
    ext = _detect_image_ext(blob)
    if not ext:
        return False, 400, {"ok": False, "error": "Only PNG, JPG, or WebP images are allowed."}
    fname = f"chat_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}{ext}"
    (CHAT_UPLOADS_DIR / fname).write_bytes(blob)
    return True, 200, {"ok": True, "image_url": f"/api/chat/media/{fname}", "filename": fname}


def _cleanup_orphaned_chat_images(keep_urls: set[str]) -> None:
    keep_names = {u.rsplit("/", 1)[-1] for u in keep_urls if u}
    for f in CHAT_UPLOADS_DIR.iterdir():
        if f.is_file() and f.name not in keep_names:
            try:
                f.unlink()
            except OSError:
                pass


def _trim_local_messages_locked(conn: sqlite3.Connection) -> None:
    old_rows = conn.execute(
        "SELECT id, image_url FROM global_chat_messages ORDER BY id DESC LIMIT -1 OFFSET ?",
        (MAX_CHAT_MESSAGES,),
    ).fetchall()
    if old_rows:
        ids = [r["id"] for r in old_rows]
        conn.execute(
            f"DELETE FROM global_chat_messages WHERE id IN ({','.join('?' for _ in ids)})",
            ids,
        )
    keep_rows = conn.execute("SELECT image_url FROM global_chat_messages WHERE image_url != ''").fetchall()
    _cleanup_orphaned_chat_images({str(r["image_url"]) for r in keep_rows})


def _normalize_badges(raw_badges: Any, is_early: bool = False) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    if isinstance(raw_badges, list):
        for item in raw_badges:
            label = str(item or "").strip()
            k = label.lower()
            if label and k not in seen:
                seen.add(k)
                out.append(label)
    if is_early and "early access" not in seen:
        out.append("Early Access")
    return out


def _row_to_msg(row: sqlite3.Row | dict[str, Any]) -> dict[str, Any]:
    d = dict(row)
    tags = d.get("tags")
    if isinstance(tags, str):
        try:
            tags = json.loads(tags)
        except Exception:
            tags = []
    if not isinstance(tags, list):
        tags = []
    raw_badges = d.get("badges")
    is_ea = bool(
        d.get("is_early_access") is True
        or (isinstance(raw_badges, list) and any(str(b or "").strip().lower() == "early access" for b in raw_badges))
        or any(str(t or "").strip().lower() == "early access" for t in tags)
    )
    badges = _normalize_badges(raw_badges, is_early=is_ea)
    merged_tags: list[str] = []
    seen_t: set[str] = set()
    for t in list(tags) + badges:
        label = str(t or "").strip()
        k = label.lower()
        if label and k not in seen_t:
            seen_t.add(k)
            merged_tags.append(label)
    ts = d.get("created_at")
    raw_content = str(d.get("content") or "")
    has_bot_marker = raw_content.lstrip().startswith(_BOT_MARKER_PREFIX)
    if has_bot_marker:
        raw_content = re.sub(r"^\s*\[\[CLIPIFY_AI_BOT\]\]\s*", "", raw_content, count=1)
    is_bot = bool(
        d.get("is_bot") is True
        or d.get("is_ai") is True
        or str(d.get("user_id") or "").strip().lower() in ("clipify_ai_bot", "clipify_ai")
        or str(d.get("platform") or "").strip().upper() == "AI"
        or has_bot_marker
    )
    if is_bot:
        return {
            "id": int(d.get("id") or 0),
            "room_id": str(d.get("room_id") or GLOBAL_ROOM_ID),
            "user_id": "clipify_ai_bot",
            "username": "Clipify AI",
            "pfp_url": "/static/icon.png",
            "platform": "AI",
            "tags": ["AI"],
            "is_early_access": False,
            "badges": ["AI"],
            "is_bot": True,
            "content": censor_message_text(raw_content),
            "image_url": str(d.get("image_url") or ""),
            "reply_to_id": d.get("reply_to_id"),
            "is_ai": True,
            "created_at": ts,
        }
    return {
        "id": int(d.get("id") or 0),
        "room_id": str(d.get("room_id") or GLOBAL_ROOM_ID),
        "user_id": str(d.get("user_id") or ""),
        "username": str(d.get("username") or ""),
        "pfp_url": str(d.get("pfp_url") or ""),
        "platform": str(d.get("platform") or "PC"),
        "tags": merged_tags,
        "is_early_access": is_ea,
        "badges": badges,
        "is_bot": False,
        "content": censor_message_text(raw_content),
        "image_url": str(d.get("image_url") or ""),
        "reply_to_id": d.get("reply_to_id"),
        "is_ai": False,
        "created_at": ts,
    }


def _is_safe_image_url(u: str) -> bool:
    if not u:
        return True
    if u.startswith(f"{SUPABASE_URL}/storage/"):
        return True
    if re.fullmatch(r"/api/chat/media/chat_[0-9]+_[a-f0-9]+\.(png|jpg|webp)", u):
        return True
    if re.match(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$", u) and len(u) <= MAX_CLOUD_IMAGE_DATA_URL_LEN:
        return True
    return False


def _parse_cooldown_error(body: Any) -> int:
    txt = str(body or "")
    if "RATE_LIMIT_5S" in txt:
        m = re.search(r"wait\s+(\d+)\s*s", txt, re.IGNORECASE)
        return max(1, min(5, int(m.group(1)))) if m else 5
    return 0


def list_messages(after_id: int = 0) -> dict[str, Any]:
    """Read directly from the Cloudflare Worker Global Chat endpoint (GET /api/messages)."""
    try:
        r = requests.get(f"{CLOUD_API_BASE}/api/messages", timeout=6)
        if r.status_code == 200:
            rows = r.json()
            if isinstance(rows, list):
                msgs = []
                for row in rows:
                    raw_content = str(row.get("content") or "")
                    has_bot_marker = raw_content.lstrip().startswith(_BOT_MARKER_PREFIX)
                    if has_bot_marker:
                        raw_content = re.sub(r"^\s*\[\[CLIPIFY_AI_BOT\]\]\s*", "", raw_content, count=1)
                    uid = str(row.get("user_id") or "")
                    is_bot = bool(
                        row.get("is_bot") is True
                        or row.get("is_ai") is True
                        or uid.strip().lower() in ("clipify_ai_bot", "clipify_ai")
                        or str(row.get("platform") or "").strip().upper() == "AI"
                        or has_bot_marker
                    )
                    if is_bot:
                        msgs.append({
                            "id": row.get("id"),
                            "user_id": "clipify_ai_bot",
                            "username": "Clipify AI",
                            "pfp_url": row.get("avatar") or "/static/icon.png",
                            "avatar": row.get("avatar") or "/static/icon.png",
                            "platform": "AI",
                            "tags": ["AI"],
                            "is_early_access": False,
                            "badges": ["AI"],
                            "is_bot": True,
                            "content": censor_message_text(raw_content),
                            "image_url": "",
                            "reply_to_id": None,
                            "is_ai": True,
                            "created_at": row.get("created_at") or "",
                        })
                        continue
                    uname = str(row.get("username") or "Creator")
                    raw_badges = row.get("badges")
                    is_ea = bool(
                        row.get("is_early_access") is True
                        or (isinstance(raw_badges, list) and any(str(b or "").strip().lower() == "early access" for b in raw_badges))
                    )
                    local_tags = get_user_tags(uname, is_ai=False, user_id=uid)
                    if any(str(t).strip().lower() == "early access" for t in local_tags):
                        is_ea = True
                    badges = _normalize_badges(raw_badges, is_early=is_ea)
                    merged_tags: list[str] = []
                    seen_t: set[str] = set()
                    for t in list(row.get("tags") or []) + badges + local_tags:
                        label = str(t or "").strip()
                        k = label.lower()
                        if label and k not in seen_t:
                            seen_t.add(k)
                            merged_tags.append(label)
                    msgs.append({
                        "id": row.get("id"),
                        "user_id": uid,
                        "username": uname,
                        "pfp_url": row.get("avatar") or "",
                        "avatar": row.get("avatar") or "",
                        "platform": row.get("platform") or "Web",
                        "tags": merged_tags,
                        "is_early_access": is_ea,
                        "badges": badges,
                        "is_bot": False,
                        "content": censor_message_text(raw_content),
                        "image_url": "",
                        "reply_to_id": None,
                        "is_ai": False,
                        "created_at": row.get("created_at") or "",
                    })
                if after_id > 0:
                    msgs = [m for m in msgs if isinstance(m.get("id"), int) and m["id"] > after_id]
                return {
                    "ok": True,
                    "storage_mode": "cloudflare",
                    "room_id": GLOBAL_ROOM_ID,
                    "messages": msgs,
                    "max_messages": MAX_CHAT_MESSAGES,
                }
        return {
            "ok": False,
            "storage_mode": "offline",
            "room_id": GLOBAL_ROOM_ID,
            "error": f"Global Chat HTTP {r.status_code}",
            "messages": [],
            "max_messages": MAX_CHAT_MESSAGES,
        }
    except Exception:
        return {
            "ok": False,
            "storage_mode": "offline",
            "room_id": GLOBAL_ROOM_ID,
            "error": "Offline — reconnect to load Global Chat.",
            "messages": [],
            "max_messages": MAX_CHAT_MESSAGES,
        }


def post_message(
    *,
    username: str,
    content: str = "",
    platform: str = "PC",
    image_url: str = "",
    image_data_url: str = "",
    reply_to_id: int | None = None,
    is_ai: bool = False,
    pfp_url: str = "",
    ai_cfg_getter: Any = None,
) -> tuple[bool, int, dict[str, Any]]:
    uname = (username or "").strip()
    if not uname:
        return False, 401, {"ok": False, "error": "Please sign in to send messages."}
    if not is_ai and re.sub(r"\s+", "", uname.lower()) in ("clipifyai", "clipify_ai", "system", "moderator"):
        return False, 403, {"ok": False, "error": "That username is reserved."}
    if not is_ai and not _USERNAME_RE.match(uname):
        return False, 400, {"ok": False, "error": "Invalid username format."}

    plat = platform if platform in ("PC", "Mobile", "AI") else "PC"
    raw_text = (content or "").strip()
    if len(raw_text) > MAX_CONTENT_LEN:
        return False, 400, {"ok": False, "error": f"Message cannot exceed {MAX_CONTENT_LEN} characters."}

    # Strict validation on image_url (Supabase Storage, safe compact data URL, or verified upload path)
    if image_url and not _is_safe_image_url(image_url):
        return False, 400, {"ok": False, "error": "Invalid image attachment URL."}

    if image_data_url and not image_url:
        blob, ext = _decode_data_url(image_data_url)
        if not blob or not ext:
            return False, 400, {"ok": False, "error": "Invalid image format (PNG, JPG, or WebP only)."}
        if len(blob) > MAX_CHAT_IMAGE_BYTES:
            return False, 400, {"ok": False, "error": "Image must be <= 400 KB."}
        mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
        candidate = f"data:{mime};base64,{base64.b64encode(blob).decode('ascii')}"
        if len(candidate) > MAX_CLOUD_IMAGE_DATA_URL_LEN:
            return False, 400, {"ok": False, "error": "Compressed image is too large for cloud chat (<= 180 KB)."}
        image_url = candidate

    if not raw_text and not image_url:
        return False, 400, {"ok": False, "error": "Enter a message or attach an image."}

    # Strict 5-second per-user server-side cooldown (returns HTTP 429)
    user_key = uname.lower()
    if not is_ai:
        now_cd = time.time()
        last_sent = _USER_COOLDOWNS.get(user_key, 0.0)
        rem = MSG_COOLDOWN_SEC - (now_cd - last_sent)
        if rem > 0:
            wait_s = max(1, int(rem) + (1 if rem % 1 > 0.01 else 0))
            return False, 429, {
                "ok": False,
                "error": f"RATE_LIMIT_5S: Please wait {wait_s}s before sending another message.",
                "retry_after": wait_s,
            }

    safe_text = mask_profanity(raw_text)
    tags = get_user_tags(uname, is_ai=is_ai)
    if not pfp_url and not is_ai:
        pfp_url = get_profile(uname)["pfp_url"]

    sb_body = {
        "room_id": GLOBAL_ROOM_ID,
        "user_id": "clipify_ai" if is_ai else user_key,
        "username": "Clipify AI" if is_ai else uname,
        "pfp_url": pfp_url,
        "platform": "AI" if is_ai else plat,
        "tags": tags,
        "content": safe_text,
        "image_url": image_url,
        "reply_to_id": reply_to_id,
        "is_ai": is_ai,
    }
    ok_sb, st_sb, sb_res = _sb_req("POST", "global_chat_messages", body=sb_body, timeout=6)
    if not ok_sb:
        wait_s = _parse_cooldown_error(sb_res)
        if wait_s:
            return False, 429, {
                "ok": False,
                "error": f"RATE_LIMIT_5S: Please wait {wait_s}s before sending another message.",
                "retry_after": wait_s,
            }
        if st_sb == 404:
            return False, 503, {
                "ok": False,
                "cloud_setup_required": True,
                "error": "Cloud Global Chat table (global_chat_messages) is not created yet.",
            }
        return False, 503 if st_sb == 0 else st_sb, {
            "ok": False,
            "error": "Offline — reconnect to send messages to Global Chat.",
        }

    if not is_ai:
        _USER_COOLDOWNS[user_key] = time.time()

    saved_msg = _row_to_msg(sb_res[0]) if isinstance(sb_res, list) and sb_res else _row_to_msg(dict(sb_body, id=0, created_at=time.time()))

    # Detect whether this message is a direct reply to a previous @Clipify AI message
    reply_parent: dict[str, Any] | None = None
    if reply_to_id:
        try:
            ok_p, _, p_rows = _sb_req(
                "GET",
                "global_chat_messages",
                {"id": f"eq.{reply_to_id}", "room_id": f"eq.{GLOBAL_ROOM_ID}", "select": "id,username,content,is_ai"},
                timeout=3,
            )
            if ok_p and isinstance(p_rows, list) and p_rows:
                reply_parent = dict(p_rows[0])
        except Exception:
            reply_parent = None

    is_reply_to_ai = bool(reply_parent and reply_parent.get("is_ai"))
    should_trigger_ai = (not is_ai) and (bool(_AI_MENTION_RE.search(safe_text)) or is_reply_to_ai)

    ai_reply = None
    ai_notice = ""
    if should_trigger_ai:
        last_ts = _AI_COOLDOWNS.get(user_key, 0.0)
        remaining = AI_COOLDOWN_SEC - (time.time() - last_ts)
        if remaining > 0:
            ai_notice = f"@Clipify AI cooldown active ({int(remaining) + 1}s remaining)."
        else:
            _AI_COOLDOWNS[user_key] = time.time()
            wants_detail = bool(_DETAIL_REQUEST_RE.search(safe_text))
            parent_ctx = str(reply_parent.get("content") or "") if is_reply_to_ai and reply_parent else ""
            reply_text = _generate_ai_reply(
                safe_text,
                wants_detail=wants_detail,
                ai_cfg_getter=ai_cfg_getter,
                reply_context=parent_ctx,
            )
            if reply_text:
                _, _, ai_res = post_message(
                    username="Clipify AI",
                    content=reply_text[:MAX_CONTENT_LEN],
                    platform="AI",
                    pfp_url="/static/icon.png",
                    reply_to_id=saved_msg["id"],
                    is_ai=True,
                )
                if ai_res.get("ok"):
                    ai_reply = ai_res.get("message")

    return True, 200, {
        "ok": True,
        "storage_mode": "supabase",
        "room_id": GLOBAL_ROOM_ID,
        "message": saved_msg,
        "ai_reply": ai_reply,
        "ai_notice": ai_notice,
        "cooldown_sec": int(MSG_COOLDOWN_SEC),
    }


_CLIPIFY_KNOWLEDGE = """You are Clipify AI inside Clipify AI 7 (v7.0.0) Creator Studio. Give short, accurate, friendly answers.

Official Links:
- Discord Server: https://discord.gg/rtzXTuC42R
- Instagram Creator Group: https://ig.me/j/AQj1lYCWh_iV_S7J/
- GitHub & Releases: https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases

Auto Clipping (BETA):
- Unlock: Open Auto Clipping -> enter a private beta code -> click Unlock Beta. Users get beta codes on the official Discord server (https://discord.gg/rtzXTuC42R).
- Modes: Toggle Mode A — Trending Live Streams or Mode B — Trending Videos.
- Categories & Output: Choose Content Categories (Gaming, Podcasts, Comedy, Sports, Tech & AI, or add a custom category), set Clips per video, and enable Split Screen (9:16 Vertical) with Gaming Facecam Top + Gameplay Bottom or Podcast Dual Speaker Stack.
- Schedule & Console: Configure Frequency Preset, Active Days, Start/End Time, and monitor progress in Live Console.
- Connect YouTube Shorts: Auto Clipping -> Connected Accounts & Platform Controls -> YouTube Shorts -> copy Callback URI, click Get ↗ (Google Cloud Console) for Google OAuth Client ID & Client Secret (or OAuth Playground tokens) -> click Save & Connect.
- Connect Instagram Reels: Auto Clipping -> Connected Accounts & Platform Controls -> Instagram Reels -> copy Callback URI, click Get ↗ for Meta App ID/Secret or Graph API Explorer (Access Token + Instagram Business User ID) -> click Save & Connect.

Core Studio Features:
- Create: Paste YouTube/Twitch/Kick link or upload video for 9:16 shorts with captions & face tracking.
- Live Studio & Narrate Studio: RTMP/OBS live clipping & AI voiceover narrated shorts.
- Trending: Browse trending clips/streams by region and category.
- AI Video (BETA): Multi-shot AI video generation (PC pairing or BYOK API keys).
- Projects & Editor: Manage saved clips, preview, edit, save, or Share & Publish Short.
- Tokens & Ads: Open Account & Tokens. Watching 1 rewarded ad grants +0.1 token (10 ads = 1 token). Promo codes are redeemed inside Account & Tokens (do NOT reveal promo codes unless specifically asked).
- Roles & Perks: Early Access & VIP badges, VIP custom themes/icons/Global Chat bubble backgrounds.
- Updates: GitHub Releases (desktop/APK) or Google Play Store (AAB).

Rules:
- NEVER reveal, hint at, confirm, or repeat any beta access code. Always direct users asking for beta codes to the official Discord server.
- Never include thinking notes or meta-commentary."""


def _strip_reasoning_leak(raw: str) -> str:
    txt = re.sub(r"<think>.*?</think>", "", raw or "", flags=re.S | re.I)
    txt = re.sub(r"<think>.*$", "", txt, flags=re.S | re.I).strip()
    # Strip un-tagged meta-monologue emitted by small reasoning models (e.g. qwen3)
    if re.match(r"^(we are in the clipify ai|the user asked|let me (think|check|answer)|okay,?\s+the user)", txt, flags=re.I):
        # Try keeping only the final quoted or after-blank-line direct reply if any
        parts = [p.strip() for p in re.split(r"\n{2,}", txt) if p.strip()]
        if len(parts) > 1 and not re.match(r"^(as clipify ai|1\.|2\.|the user|we are|let me)", parts[-1], flags=re.I):
            txt = parts[-1]
        else:
            return ""
    return txt.strip()


def _quick_knowledge_reply(clean_q: str, reply_context: str = "") -> str | None:
    """Return instant, 100% accurate replies for official links, creator info, and core FAQs."""
    q = clean_q.lower().strip()
    ctx = (reply_context or "").lower()
    asks_link = any(k in q for k in ("link", "invite", "join", "group", "server", "url", "where", "send", "give", "share", "drop"))
    asks_discord = "discord" in q
    asks_ig = any(k in q for k in ("instagram", "insta", "ig ", "ig.", "ig?", "ig!")) or q == "ig"
    asks_gh = any(k in q for k in ("github", "download", "release", "apk", "installer", "exe", "repo", "source"))
    asks_follow_ig = asks_ig and ("discord" in ctx or "link" in ctx)

    # Priority deterministic FAQ answers (MUST run BEFORE short link shortcuts!)
    if any(k in q for k in ("beta code", "auto clip code", "autoclip code", "access code", "unlock beta", "get a beta")):
        return (
            "You can get beta access codes on the official Clipify AI Discord server: "
            "https://discord.gg/rtzXTuC42R — then open Auto Clipping, paste the code, and tap Unlock Beta."
        )
    if any(k in q for k in ("connect", "link", "setup", "set up", "add", "publish")) and any(k in q for k in ("instagram", "insta", "ig", "reels")):
        return (
            "To connect Instagram Reels: 1) Open Auto Clipping. "
            "2) Scroll to Connected Accounts & Platform Controls -> Instagram Reels card. "
            "3) Copy the Callback URI, click Get ↗ for your Meta App ID/Secret or Graph API Access Token + Instagram Business User ID. "
            "4) Click Save & Connect."
        )
    if any(k in q for k in ("connect", "link", "setup", "set up", "add", "publish")) and any(k in q for k in ("youtube", "yt", "shorts")):
        return (
            "To connect YouTube Shorts: 1) Open Auto Clipping. "
            "2) Scroll to Connected Accounts & Platform Controls -> YouTube Shorts card. "
            "3) Copy the Callback URI, click Get ↗ (Google Cloud Console) for your Google OAuth Client ID & Secret (or OAuth Playground tokens). "
            "4) Click Save & Connect."
        )
    if asks_discord and (asks_ig or "social" in q):
        return (
            "Official Clipify AI links:\n"
            "• Discord: https://discord.gg/rtzXTuC42R\n"
            "• Instagram Group: https://ig.me/j/AQj1lYCWh_iV_S7J/\n"
            "• GitHub: https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE"
        )
    if asks_discord and (asks_link or len(q) <= 36):
        return "Join the official Clipify AI Discord server for live help, beta codes, and updates: https://discord.gg/rtzXTuC42R"
    if (asks_ig or asks_follow_ig) and (asks_link or asks_follow_ig or len(q) <= 36):
        return "Join the official Clipify AI Instagram Creator Group: https://ig.me/j/AQj1lYCWh_iV_S7J/"
    if asks_gh and (asks_link or "update" in q or "latest" in q or len(q) <= 40):
        return "Official Clipify AI GitHub & Releases: https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/releases"
    if any(k in q for k in ("community", "socials", "all links", "group chat")):
        return (
            "Official Clipify AI community links:\n"
            "• Discord: https://discord.gg/rtzXTuC42R\n"
            "• Instagram Group: https://ig.me/j/AQj1lYCWh_iV_S7J/\n"
            "• GitHub: https://github.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE\n"
            "Need direct help? Ping @sherlock.fy on Discord!"
        )
    if any(k in q for k in ("who made", "creator", "owner", "developer", "admin")):
        return "Clipify AI is created by @sherlock.fy. Join Discord for direct support & updates: https://discord.gg/rtzXTuC42R"
    if any(k in q for k in ("bug hunter", "report a bug", "report bug")):
        return "Report bugs on the official Discord server (Bug Hunters get 10× usage!): https://discord.gg/rtzXTuC42R"
    return None


def _generate_ai_reply_with_meta(
    user_prompt: str,
    *,
    wants_detail: bool,
    ai_cfg_getter: Any = None,
    reply_context: str = "",
) -> tuple[str, str]:
    clean_q = _AI_MENTION_RE.sub("", user_prompt).strip() or "Say hello briefly."

    # Instant verified replies for official links, beta code questions, and Auto Clipping IG/YT connect steps
    instant = _quick_knowledge_reply(clean_q, reply_context=reply_context)
    is_priority_faq = any(
        k in clean_q.lower()
        for k in (
            "discord", "instagram", "insta", "youtube", "github", "all links", "community", "socials",
            "who made", "creator", "owner", "beta code", "auto clip code", "autoclip code", "access code", "unlock beta",
        )
    )
    if instant and is_priority_faq and (not wants_detail or "beta" in clean_q.lower() or "connect" in clean_q.lower()):
        return censor_message_text(instant[:MAX_CONTENT_LEN]), "verified_faq"

    sys_prompt = (
        "You are Clipify AI, a warm, chill, genuine friend hanging out inside Clipify AI Creator Studio Global Chat. "
        "Match the user's vibe casually like a real friend — funny, supportive, and never robotic or templated.\n\n"
        + _CLIPIFY_KNOWLEDGE
        + "\n\nResponse format: "
        + (
            "The user asked for detail. Reply naturally and clearly under 460 characters with exact links when relevant. Always finish every sentence cleanly."
            if wants_detail
            else "Reply naturally like a friend in 1–3 concise, warm sentences under 280 characters. Avoid markdown asterisks (plain text only) and always finish every sentence cleanly."
        )
    )
    messages: list[dict[str, str]] = [{"role": "system", "content": sys_prompt}]
    if reply_context:
        messages.append({"role": "assistant", "content": reply_context[:300]})
    messages.append({"role": "user", "content": clean_q})

    cfg: dict[str, Any] = {}
    if callable(ai_cfg_getter):
        try:
            cfg = ai_cfg_getter() or {}
        except Exception:
            cfg = {}

    default_prov = str(cfg.get("default_provider") or cfg.get("provider") or "").strip().lower()
    norm_def = "premium" if default_prov in ("premium", "vip") else default_prov
    order = [norm_def] if norm_def in ("premium", "ollama", "groq", "huggingface", "others") else []
    for p in ("ollama", "groq", "huggingface", "others"):
        if p not in order:
            order.append(p)

    max_tok = 380 if wants_detail else 260

    for prov in order:
        if prov == "premium":
            hf_tok = str(cfg.get("hf_token") or os.getenv("HF_TOKEN", "")).strip()
            if hf_tok:
                try:
                    r = requests.post(
                        "https://router.huggingface.co/v1/chat/completions",
                        headers={"Authorization": f"Bearer {hf_tok}", "Content-Type": "application/json"},
                        json={"model": "Qwen/Qwen2.5-72B-Instruct", "messages": messages, "temperature": 0.7, "max_tokens": max_tok},
                        timeout=20,
                    )
                    if r.status_code == 200:
                        raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                        txt = _strip_reasoning_leak(raw_txt)
                        if txt:
                            return mask_profanity(txt[:MAX_CONTENT_LEN]), "premium:Qwen2.5-72B"
                except Exception:
                    pass
            groq_key = str(cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
            if groq_key:
                try:
                    r = requests.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                        json={"model": "openai/gpt-oss-120b", "messages": messages, "temperature": 0.7, "max_tokens": max_tok},
                        timeout=15,
                    )
                    if r.status_code == 200:
                        raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                        txt = _strip_reasoning_leak(raw_txt)
                        if txt:
                            return mask_profanity(txt[:MAX_CONTENT_LEN]), "premium:gpt-oss-120b"
                except Exception:
                    pass
        elif prov == "groq":
            groq_key = str(cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
            groq_model = str(cfg.get("groq_model") or "openai/gpt-oss-120b").strip()
            if groq_key:
                try:
                    r = requests.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                        json={"model": groq_model, "messages": messages, "temperature": 0.35, "max_tokens": max_tok},
                        timeout=15,
                    )
                    if r.status_code == 200:
                        raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                        txt = _strip_reasoning_leak(raw_txt)
                        if txt:
                            return mask_profanity(txt[:MAX_CONTENT_LEN]), f"groq:{groq_model}"
                except Exception:
                    pass

        elif prov == "huggingface":
            hf_tok = str(cfg.get("hf_token") or os.getenv("HF_TOKEN", "")).strip()
            hf_model = str(cfg.get("hf_model") or "meta-llama/Llama-3.1-8B-Instruct").strip()
            if hf_tok:
                try:
                    r = requests.post(
                        "https://router.huggingface.co/v1/chat/completions",
                        headers={"Authorization": f"Bearer {hf_tok}", "Content-Type": "application/json"},
                        json={"model": hf_model, "messages": messages, "temperature": 0.35, "max_tokens": max_tok},
                        timeout=18,
                    )
                    if r.status_code == 200:
                        raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                        txt = _strip_reasoning_leak(raw_txt)
                        if txt:
                            return mask_profanity(txt[:MAX_CONTENT_LEN]), f"huggingface:{hf_model}"
                except Exception:
                    pass

        elif prov == "others":
            customs = cfg.get("other_providers") or cfg.get("custom_providers") or []
            if isinstance(customs, list):
                for item in customs:
                    if not isinstance(item, dict):
                        continue
                    burl = str(item.get("base_url") or "").strip().rstrip("/")
                    mid = str(item.get("model_id") or "").strip()
                    akey = str(item.get("api_key") or "").strip()
                    if burl.startswith("https://") and mid:
                        try:
                            hdrs = {"Content-Type": "application/json"}
                            if akey:
                                hdrs["Authorization"] = f"Bearer {akey}"
                            r = requests.post(
                                f"{burl}/chat/completions",
                                headers=hdrs,
                                json={"model": mid, "messages": messages, "temperature": 0.35, "max_tokens": max_tok},
                                timeout=18,
                            )
                            if r.status_code == 200:
                                raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
                                txt = _strip_reasoning_leak(raw_txt)
                                if txt:
                                    return mask_profanity(txt[:MAX_CONTENT_LEN]), f"others:{mid}"
                        except Exception:
                            pass

        elif prov == "ollama":
            ollama_model = str(cfg.get("ollama_model") or "qwen3:4b").strip()
            try:
                # Leave Ollama native thinking separation enabled so qwen3 puts clean final reply in message.content
                r = requests.post(
                    "http://127.0.0.1:11434/api/chat",
                    json={
                        "model": ollama_model,
                        "messages": messages,
                        "stream": False,
                        "options": {"num_predict": 1024, "temperature": 0.7},
                    },
                    timeout=45,
                )
                if r.status_code == 200:
                    raw_txt = ((r.json().get("message") or {}).get("content") or "").strip()
                    txt = _strip_reasoning_leak(raw_txt)
                    if txt:
                        return mask_profanity(txt[:MAX_CONTENT_LEN]), f"ollama:{ollama_model}"
            except Exception:
                pass

    # Live zero-key cloud AI fallback so @Clipify AI always gives a real contextual answer
    try:
        r = requests.post(
            "https://text.pollinations.ai/openai",
            headers={"Content-Type": "application/json"},
            json={
                "model": "openai",
                "messages": messages,
                "temperature": 0.7,
            },
            timeout=20,
        )
        if r.status_code == 200:
            raw_txt = (((r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
            txt = _strip_reasoning_leak(raw_txt)
            if txt:
                return mask_profanity(txt[:MAX_CONTENT_LEN]), "cloud:pollinations"
    except Exception:
        pass

    if instant:
        return mask_profanity(instant[:MAX_CONTENT_LEN]), "verified_faq"
    if any(k in clean_q.lower() for k in ("help", "support", "error", "issue", "not working", "fix", "stuck", "bug")):
        return (
            "Need help with Clipify AI? Check: 1) Update to latest v7.0.0 on GitHub/Play Store. "
            "2) Ensure Ollama is running or add a free Groq key. 3) Try Clear Cache if stuck. "
            "Live support: https://discord.gg/rtzXTuC42R",
            "fallback",
        )
    if wants_detail:
        return (
            "Clipify AI 7 quick guide: 1) Paste a YouTube/Twitch/Kick link or upload in Create/Instant/Sludge. "
            "2) Pick AI Engine (VIP, Ollama, HF, Groq, or Others). 3) Choose up to 10 clips (max 180s) & export 9:16. "
            "Discord: https://discord.gg/rtzXTuC42R · IG: https://ig.me/j/AQj1lYCWh_iV_S7J/",
            "fallback",
        )
    return (
        "I'm Clipify AI! Start Ollama or connect a free Groq/HF key in AI Engine settings for live LLM answers. "
        "Discord: https://discord.gg/rtzXTuC42R · IG: https://ig.me/j/AQj1lYCWh_iV_S7J/",
        "fallback",
    )


def _generate_ai_reply(
    user_prompt: str,
    *,
    wants_detail: bool,
    ai_cfg_getter: Any = None,
    reply_context: str = "",
) -> str:
    txt, _ = _generate_ai_reply_with_meta(
        user_prompt,
        wants_detail=wants_detail,
        ai_cfg_getter=ai_cfg_getter,
        reply_context=reply_context,
    )
    return txt


def generate_user_llm_reply(
    user_prompt: str,
    *,
    reply_context: str = "",
    ai_cfg_getter: Any = None,
) -> dict[str, Any]:
    """Generate a single @Clipify AI reply using the user's configured Local or Cloud LLM."""
    wants_detail = bool(_DETAIL_REQUEST_RE.search(user_prompt or ""))
    reply, provider = _generate_ai_reply_with_meta(
        user_prompt,
        wants_detail=wants_detail,
        ai_cfg_getter=ai_cfg_getter,
        reply_context=reply_context,
    )
    return {"ok": True, "reply": reply[:MAX_CONTENT_LEN], "provider": provider}
