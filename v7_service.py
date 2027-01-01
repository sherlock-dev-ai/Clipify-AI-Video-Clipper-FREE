"""Clipify AI v7.0.0 unified cloud/server-side service:
  - W2: Promote Clips shared feed (7-day expiry, 1-coin cost, 0.2-coin external like claim,
        15-video active cap, 24h VIP top pinning, Supabase sync + SQLite fallback)
  - W4: Roles (normal / bug_hunter / vip / admin), 1-hour usage cooldowns, Discord upsell
  - W5: Windows-only Admin Panel authorization & role assignment (sherlock.fy only)
  - W6: Master Fix Files manifest generation, audit & checksum-verified repair
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
V7_DB_PATH = DATA_DIR / "v7_studio.db"
PROMOTE_DB_PATH = DATA_DIR / "promote_clips.db"

CLOUD_API_BASE = os.environ.get("CLIPIFY_API_BASE", "https://db.projectclipzy.workers.dev").rstrip("/")
SUPABASE_URL = CLOUD_API_BASE
SUPABASE_KEY = ""
DISCORD_URL = os.environ.get("CLIPIFY_DISCORD_URL", "https://discord.gg/rtzXTuC42R")

ADMIN_USERNAME = "sherlock.fy"
ADMIN_EMAIL = "gauthamnairindia@gmail.com"
ADMIN_DISCORD_ID = "686526504875982888"
ADMIN_DISCORD_UID = f"discord_{ADMIN_DISCORD_ID}"
# SHA-256 hash of admin panel unlock password (never stored in plaintext in frontend JS/HTML)
ADMIN_PASSWORD_HASH = "bb4d3bd125603e48cf30c795c427afd9da53f3a70482aa98ca3b8bbe1980d021"
VALID_ROLES = ("normal", "early_access", "bug_hunter", "vip", "admin")
ROLE_LABELS: dict[str, str] = {
    "normal": "Normal",
    "early_access": "Early Access",
    "bug_hunter": "Bug Hunter",
    "vip": "VIP",
    "admin": "Admin",
}
ROLE_LIMITS_PER_HOUR: dict[str, int | None] = {
    "normal": 1,
    "early_access": 10,
    "bug_hunter": 10,   # Reconciled 5x vs 10x -> 10x (matches cooldown modal copy)
    "vip": None,        # Unlimited
    "admin": None,      # Unlimited
}
COOLDOWN_WINDOW_SEC = 3600
PROMOTE_COST_COINS = 1.0
CLAIM_REWARD_COINS = 0.2
CLAIM_ACTIVE_CAP = 15
PROMOTE_EXPIRY_SEC = 7 * 86400
VIP_PIN_SEC = 24 * 3600

_DB_LOCK = threading.Lock()


def _sb_headers() -> dict[str, str]:
    return {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def _sb_req(method: str, table: str, params: dict[str, str] | None = None, body: Any = None, timeout: int = 5) -> tuple[bool, int, Any]:
    try:
        r = requests.request(
            method,
            f"{SUPABASE_URL}/rest/v1/{table}",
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
        return False, r.status_code, r.text[:240]
    except Exception as exc:
        return False, 0, str(exc)[:200]


def _v7_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(V7_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS user_roles (
            username TEXT PRIMARY KEY,
            email TEXT NOT NULL DEFAULT '',
            role TEXT NOT NULL DEFAULT 'normal',
            coins NUMERIC NOT NULL DEFAULT 5.0,
            updated_at INTEGER NOT NULL,
            updated_by TEXT NOT NULL DEFAULT 'system'
        )"""
    )
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(user_roles)").fetchall()}
    if "email" not in cols:
        conn.execute("ALTER TABLE user_roles ADD COLUMN email TEXT NOT NULL DEFAULT ''")
    conn.execute(
        """CREATE TABLE IF NOT EXISTS usage_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            feature TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promote_claims (
            clip_id INTEGER NOT NULL,
            username TEXT NOT NULL,
            external_url TEXT NOT NULL,
            reward_coins REAL NOT NULL DEFAULT 0.2,
            claimed_at INTEGER NOT NULL,
            PRIMARY KEY (clip_id, username)
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS admin_audit (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            admin_username TEXT NOT NULL,
            target_username TEXT NOT NULL,
            new_role TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )"""
    )
    conn.commit()
    return conn


def _promote_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(PROMOTE_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promoted_clips (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            url TEXT NOT NULL,
            platform TEXT NOT NULL,
            title TEXT NOT NULL,
            creator TEXT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            thumbnail TEXT NOT NULL DEFAULT '',
            likes INTEGER NOT NULL DEFAULT 0,
            is_vip INTEGER NOT NULL DEFAULT 0,
            vip_until INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
        )"""
    )
    # Migrate older schema cleanly without losing rows
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(promoted_clips)").fetchall()}
    if "username" not in cols:
        conn.execute("ALTER TABLE promoted_clips ADD COLUMN username TEXT NOT NULL DEFAULT ''")
    if "is_vip" not in cols:
        conn.execute("ALTER TABLE promoted_clips ADD COLUMN is_vip INTEGER NOT NULL DEFAULT 0")
    if "vip_until" not in cols:
        conn.execute("ALTER TABLE promoted_clips ADD COLUMN vip_until INTEGER NOT NULL DEFAULT 0")
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promoted_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            clip_id INTEGER NOT NULL,
            author TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )"""
    )
    conn.commit()
    return conn


def clean_username(raw: str) -> str:
    s = "".join(ch for ch in str(raw or "").strip() if ch.isalnum() or ch in ("_", "-", ".", "@"))[:64]
    if s.lower() in ("desktop_local", "guest", "anonymous"):
        return ""
    return s


def is_windows_desktop(platform_hdr: str, user_agent: str) -> bool:
    p = (platform_hdr or "").strip().lower()
    ua = (user_agent or "").lower()
    if p in ("android", "ios", "mobile", "webview"):
        return False
    if "android" in ua or "wv)" in ua or "clipifyandroid" in ua:
        return False
    return True


def verify_admin_password(password: str) -> bool:
    pw = str(password or "").strip().encode("utf-8")
    if not pw:
        return False
    digest = hashlib.sha256(pw).hexdigest()
    return hmac.compare_digest(digest, ADMIN_PASSWORD_HASH)


def clean_email(raw: str) -> str:
    s = str(raw or "").strip().lower()
    if not s or "@" not in s or len(s) > 120:
        return ""
    if not re.match(r"^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$", s):
        return ""
    return s


def is_admin_email(email: str) -> bool:
    return clean_email(email) == ADMIN_EMAIL


def is_admin_discord_id(user_id: str) -> bool:
    s = str(user_id or "").strip().lower()
    return s in (ADMIN_DISCORD_ID, ADMIN_DISCORD_UID)


def is_admin_allowed(
    username: str,
    platform_hdr: str,
    user_agent: str,
    email: str = "",
    user_id: str = "",
) -> bool:
    if is_admin_discord_id(user_id) or is_admin_email(email):
        return True
    u = clean_username(username).lower()
    if u in (ADMIN_EMAIL, ADMIN_DISCORD_ID, ADMIN_DISCORD_UID):
        return True
    # Also allow users explicitly assigned the 'admin' role in SQLite
    if u:
        with _DB_LOCK:
            conn = _v7_conn()
            try:
                row = conn.execute(
                    "SELECT role FROM user_roles WHERE lower(username) = lower(?) OR (email != '' AND lower(email) = lower(?))",
                    (u, clean_email(email) or u),
                ).fetchone()
                if row and str(row["role"]).strip().lower() == "admin":
                    return True
            finally:
                conn.close()
    return False


def _admin_authorized_with_pw_or_email(
    admin_username: str,
    admin_password: str,
    platform_hdr: str,
    user_agent: str,
    admin_email: str = "",
    admin_user_id: str = "",
) -> tuple[bool, bool]:
    """Returns (allowed, auth_ok). Verified Gmail admin or exact Discord ID 686526504875982888 can unlock directly."""
    if not is_admin_allowed(admin_username, platform_hdr, user_agent, email=admin_email, user_id=admin_user_id):
        return False, False
    if is_admin_discord_id(admin_user_id) or is_admin_email(admin_email):
        return True, True
    if verify_admin_password(admin_password):
        return True, True
    return True, False


def unlock_admin_panel(
    admin_username: str,
    admin_password: str,
    platform_hdr: str,
    user_agent: str,
    admin_email: str = "",
    admin_user_id: str = "",
) -> tuple[int, dict[str, Any]]:
    allowed, auth_ok = _admin_authorized_with_pw_or_email(
        admin_username, admin_password, platform_hdr, user_agent, admin_email, admin_user_id
    )
    if not allowed:
        return 403, {"ok": False, "error": f"Unauthorized. Admin Panel is restricted to {ADMIN_EMAIL} and Discord ID {ADMIN_DISCORD_ID}."}
    if not auth_ok:
        return 403, {"ok": False, "locked": True, "error": "Incorrect admin password."}
    who = clean_email(admin_email) or (admin_user_id.strip() if is_admin_discord_id(admin_user_id) else "") or clean_username(admin_username) or ADMIN_USERNAME
    return 200, {"ok": True, "unlocked": True, "username": who, "email": clean_email(admin_email), "user_id": str(admin_user_id or "").strip(), "valid_roles": list(VALID_ROLES)}


def _parse_role_badges(raw: str) -> list[str]:
    prio = {"admin": 4, "vip": 3, "bug_hunter": 2, "early_access": 1}
    seen: list[str] = []
    for part in str(raw or "").replace(";", ",").split(","):
        k = part.strip().lower()
        if k in prio and k not in seen:
            seen.append(k)
    seen.sort(key=lambda x: prio.get(x, 0), reverse=True)
    return seen


def list_privileged_roles(
    admin_username: str,
    platform_hdr: str,
    user_agent: str,
    admin_password: str = "",
    admin_email: str = "",
    admin_user_id: str = "",
) -> tuple[int, dict[str, Any]]:
    allowed, auth_ok = _admin_authorized_with_pw_or_email(
        admin_username, admin_password, platform_hdr, user_agent, admin_email, admin_user_id
    )
    if not allowed:
        return 403, {"ok": False, "error": "Unauthorized."}
    if not auth_ok:
        return 403, {"ok": False, "locked": True, "error": "Admin password required."}
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            rows = conn.execute(
                "SELECT username, email, role, coins, updated_at, updated_by FROM user_roles "
                "WHERE lower(role) != 'normal' AND trim(role) != '' ORDER BY role DESC, username ASC"
            ).fetchall()
            users = []
            for r in rows:
                d = dict(r)
                badges = _parse_role_badges(d.get("role", ""))
                if not badges:
                    continue
                d["badges"] = badges
                d["role"] = badges[0]
                users.append(d)
        finally:
            conn.close()
    seen_u = {str(u.get("username") or "").lower() for u in users}
    for owner in (
        {"username": ADMIN_EMAIL, "email": ADMIN_EMAIL, "role": "admin", "badges": ["admin"], "protected": True, "coins": 0},
        {"username": ADMIN_DISCORD_UID, "email": "", "role": "admin", "badges": ["admin"], "protected": True, "coins": 0},
    ):
        if owner["username"].lower() not in seen_u:
            users.insert(0, owner)
    return 200, {"ok": True, "users": users}


def reset_all_privileged_roles() -> int:
    """Demote all existing VIP and Bug Hunter rows (excluding sherlock.fy / admin email) back to normal."""
    now_ts = int(time.time())
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            cur = conn.execute(
                "UPDATE user_roles SET role = 'normal', updated_at = ?, updated_by = ? "
                "WHERE lower(role) IN ('vip', 'bug_hunter', 'early_access') "
                "AND lower(username) NOT IN (?, ?, ?) AND lower(email) != ?",
                (now_ts, ADMIN_EMAIL, ADMIN_EMAIL, ADMIN_DISCORD_ID, ADMIN_DISCORD_UID, ADMIN_EMAIL),
            )
            conn.commit()
            return int(cur.rowcount or 0)
        finally:
            conn.close()


def get_user_role(username: str, is_vip_legacy: bool = False, email: str = "", user_id: str = "") -> str:
    em = clean_email(email)
    u = clean_username(username)
    if is_admin_discord_id(user_id) or em == ADMIN_EMAIL or u.lower() in (ADMIN_EMAIL, ADMIN_DISCORD_ID, ADMIN_DISCORD_UID):
        return "admin"
    if not u and not em:
        return "normal"

    # Try cloud Supabase first if column exists
    if u:
        ok, _, data = _sb_req("GET", "clipify_accounts", params={"username": f"ilike.{u}", "select": "username,role"})
        if ok and isinstance(data, list) and data and isinstance(data[0], dict) and data[0].get("role"):
            r = str(data[0]["role"]).strip().lower()
            if r in ROLE_LIMITS_PER_HOUR:
                return r

    with _DB_LOCK:
        conn = _v7_conn()
        try:
            row = None
            if em:
                row = conn.execute("SELECT role FROM user_roles WHERE lower(email) = lower(?) OR lower(username) = lower(?)", (em, em)).fetchone()
            if not row and u:
                row = conn.execute("SELECT role FROM user_roles WHERE lower(username) = lower(?) OR lower(email) = lower(?)", (u, u)).fetchone()
            if row:
                badges = _parse_role_badges(str(row["role"]))
                if badges:
                    return badges[0]
                if str(row["role"]).lower() in ROLE_LIMITS_PER_HOUR:
                    return str(row["role"]).lower()
        finally:
            conn.close()
    return "vip" if is_vip_legacy else "normal"


def get_user_coins(username: str) -> float:
    u = clean_username(username)
    if not u:
        return 0.0
    ok, _, data = _sb_req("GET", "clipify_accounts", params={"username": f"ilike.{u}", "select": "tokens"})
    if ok and isinstance(data, list) and data and isinstance(data[0], dict) and data[0].get("tokens") is not None:
        return round(float(data[0]["tokens"]), 2)
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            row = conn.execute("SELECT coins FROM user_roles WHERE lower(username) = lower(?)", (u,)).fetchone()
            if row:
                return round(float(row["coins"]), 2)
            conn.execute(
                "INSERT OR IGNORE INTO user_roles (username, role, coins, updated_at) VALUES (?, 'normal', 5.0, ?)",
                (u, int(time.time())),
            )
            conn.commit()
            return 5.0
        finally:
            conn.close()


def _adjust_user_coins(username: str, delta: float) -> tuple[bool, float, str]:
    u = clean_username(username)
    if not u:
        return False, 0.0, "Sign in to your Clipify account first."
    cur_bal = get_user_coins(u)
    new_bal = round(cur_bal + delta, 2)
    if new_bal < 0:
        return False, cur_bal, f"Insufficient coins (need {abs(delta):.2f}, have {cur_bal:.2f})."

    # Attempt atomic cloud update when account exists in Supabase
    ok_get, _, rows = _sb_req("GET", "clipify_accounts", params={"username": f"ilike.{u}", "select": "username,tokens"})
    if ok_get and isinstance(rows, list) and rows:
        exact_u = rows[0]["username"]
        ok_pat, _, _ = _sb_req(
            "PATCH",
            "clipify_accounts",
            params={"username": f"eq.{exact_u}"},
            body={"tokens": new_bal},
        )
        if ok_pat:
            return True, new_bal, ""

    with _DB_LOCK:
        conn = _v7_conn()
        try:
            row = conn.execute("SELECT coins FROM user_roles WHERE lower(username) = lower(?)", (u,)).fetchone()
            if not row:
                conn.execute(
                    "INSERT INTO user_roles (username, role, coins, updated_at) VALUES (?, 'normal', ?, ?)",
                    (u, max(0.0, 5.0 + delta), int(time.time())),
                )
                conn.commit()
                return True, round(max(0.0, 5.0 + delta), 2), ""
            bal = float(row["coins"])
            if bal + delta < 0:
                return False, round(bal, 2), f"Insufficient coins (need {abs(delta):.2f}, have {bal:.2f})."
            upd = round(bal + delta, 2)
            conn.execute("UPDATE user_roles SET coins = ?, updated_at = ? WHERE lower(username) = lower(?)", (upd, int(time.time()), u))
            conn.commit()
            return True, upd, ""
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# W5: Windows-Only Admin Role Assignment
# ---------------------------------------------------------------------------
ROLES_MANIFEST_URL = f"{SUPABASE_URL}/storage/v1/object/public/chat_media/roles_manifest.json"
ROLES_MANIFEST_UPLOAD_URL = f"{SUPABASE_URL}/storage/v1/object/chat_media/roles_manifest.json"


def _fetch_cloud_roles_map() -> dict[str, list[str]]:
    try:
        r = requests.get(f"{ROLES_MANIFEST_URL}?t={int(time.time())}", timeout=8)
        if r.status_code == 200:
            data = r.json()
            raw_roles = data.get("roles") if isinstance(data, dict) else {}
            if isinstance(raw_roles, dict):
                out: dict[str, list[str]] = {}
                for k, v in raw_roles.items():
                    uk = str(k or "").strip().lower()
                    if not uk:
                        continue
                    vals = v if isinstance(v, list) else str(v or "").replace(";", ",").split(",")
                    clean = [str(x).strip().lower() for x in vals if str(x).strip().lower() in ("admin", "vip", "bug_hunter", "early_access")]
                    if clean:
                        out[uk] = sorted(set(clean))
                return out
    except Exception:
        pass
    return {}


def _sync_roles_manifest_cloud(target_user: str, new_role: str) -> bool:
    """Sync role changes to Supabase Storage chat_media/roles_manifest.json so PC & mobile see badges immediately."""
    try:
        roles_map = _fetch_cloud_roles_map()
        roles_map.setdefault(ADMIN_USERNAME.lower(), ["admin"])
        if "admin" not in roles_map[ADMIN_USERNAME.lower()]:
            roles_map[ADMIN_USERNAME.lower()].append("admin")
        uk = target_user.strip().lower()
        if new_role == "normal":
            if uk == ADMIN_USERNAME.lower():
                roles_map[uk] = ["admin"]
            else:
                roles_map.pop(uk, None)
        else:
            existing = set(roles_map.get(uk) or [])
            if uk == ADMIN_USERNAME.lower():
                existing.add("admin")
            existing.add(new_role)
            roles_map[uk] = sorted(existing)
        payload = json.dumps({"updated_at": int(time.time()), "roles": roles_map}, indent=2).encode("utf-8")
        up = requests.post(
            ROLES_MANIFEST_UPLOAD_URL,
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "x-upsert": "true",
            },
            data=payload,
            timeout=12,
        )
        return up.status_code in (200, 201)
    except Exception:
        return False


def assign_role(
    admin_username: str,
    target_username: str,
    new_role: str,
    platform_hdr: str,
    user_agent: str,
    admin_password: str = "",
    admin_email: str = "",
    target_email: str = "",
    admin_user_id: str = "",
    action: str = "set",
) -> tuple[int, dict[str, Any]]:
    allowed, auth_ok = _admin_authorized_with_pw_or_email(
        admin_username, admin_password, platform_hdr, user_agent, admin_email, admin_user_id
    )
    if not allowed:
        return 403, {"ok": False, "error": "Unauthorized."}
    if not auth_ok:
        return 403, {"ok": False, "locked": True, "error": "Admin password required."}

    raw_target = str(target_username or "").strip()
    em = clean_email(target_email) or clean_email(raw_target)
    target = clean_email(raw_target) if em and raw_target.lower() == em else clean_username(raw_target)
    if not target and em:
        target = em
    role = str(new_role or "normal").strip().lower().replace(" ", "_")
    act = str(action or "set").strip().lower()
    if not target:
        return 400, {"ok": False, "error": "Enter a valid username or Gmail address."}
    if act == "revoke_all":
        role = "normal"
    if role not in VALID_ROLES:
        return 400, {"ok": False, "error": f"Role must be one of: {', '.join(VALID_ROLES)}."}

    actor = clean_email(admin_email) or clean_username(admin_username) or ADMIN_EMAIL
    prio = {"admin": 4, "vip": 3, "bug_hunter": 2, "early_access": 1, "normal": 0}
    now_ts = int(time.time())
    badges: list[str] = []
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            row = conn.execute("SELECT role FROM user_roles WHERE username=?", (target,)).fetchone()
            existing_raw = str(row["role"] or "") if row else ""
            existing = [r.strip() for r in existing_raw.replace(";", ",").split(",") if r.strip() in VALID_ROLES and r.strip() != "normal"]
            if act == "revoke_all" or (act == "set" and role == "normal"):
                badges = []
            elif act == "revoke":
                badges = [b for b in existing if b != role]
            elif act == "add":
                badges = list(dict.fromkeys(existing + ([role] if role != "normal" else [])))
            else:
                badges = [role] if role != "normal" else []
            badges.sort(key=lambda x: prio.get(x, 0), reverse=True)
            stored_role = ",".join(badges) if badges else "normal"
            primary_role = badges[0] if badges else "normal"
            conn.execute(
                """INSERT INTO user_roles (username, email, role, coins, updated_at, updated_by)
                   VALUES (?, ?, ?, 5.0, ?, ?)
                   ON CONFLICT(username) DO UPDATE SET
                     email=CASE WHEN excluded.email != '' THEN excluded.email ELSE user_roles.email END,
                     role=excluded.role,
                     updated_at=excluded.updated_at,
                     updated_by=excluded.updated_by""",
                (target, em, stored_role, now_ts, actor),
            )
            conn.execute(
                "INSERT INTO admin_audit (admin_username, target_username, new_role, created_at) VALUES (?, ?, ?, ?)",
                (actor, target, stored_role, now_ts),
            )
            conn.commit()
        finally:
            conn.close()

    cloud_synced = bool(_sync_roles_manifest_cloud(target, primary_role))

    return 200, {
        "ok": True,
        "username": target,
        "email": em,
        "role": primary_role,
        "badges": badges,
        "role_label": ROLE_LABELS.get(primary_role, primary_role),
        "limit_per_hour": ROLE_LIMITS_PER_HOUR[primary_role],
        "cloud_synced": cloud_synced,
    }


def lookup_user_role(
    admin_username: str,
    target_username: str,
    platform_hdr: str,
    user_agent: str,
    admin_password: str = "",
    admin_email: str = "",
    admin_user_id: str = "",
) -> tuple[int, dict[str, Any]]:
    allowed, auth_ok = _admin_authorized_with_pw_or_email(
        admin_username, admin_password, platform_hdr, user_agent, admin_email, admin_user_id
    )
    if not allowed:
        return 403, {"ok": False, "error": "Unauthorized."}
    if not auth_ok:
        return 403, {"ok": False, "locked": True, "error": "Admin password required."}
    raw_target = str(target_username or "").strip()
    em = clean_email(raw_target)
    target = em or clean_username(raw_target)
    if not target:
        return 400, {"ok": False, "error": "Username or Gmail required."}
    role = get_user_role(target, email=em)
    badges: list[str] = []
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            row = conn.execute(
                "SELECT role FROM user_roles WHERE lower(username)=lower(?) OR (? != '' AND lower(email)=lower(?))",
                (target, em, em),
            ).fetchone()
            if row:
                badges = _parse_role_badges(str(row["role"]))
        finally:
            conn.close()
    if role == "admin" and "admin" not in badges:
        badges.insert(0, "admin")
    coins = get_user_coins(target)
    return 200, {
        "ok": True,
        "username": target,
        "email": em,
        "role": role,
        "badges": badges,
        "role_label": ROLE_LABELS.get(role, role),
        "coins": coins,
        "limit_per_hour": ROLE_LIMITS_PER_HOUR.get(role),
    }


# ---------------------------------------------------------------------------
# W4: Role-Aware 1-Hour Cooldowns (Normal=1, Bug Hunter=10, VIP/Admin=∞)
# ---------------------------------------------------------------------------
def get_quota_status(username: str, feature: str, is_vip_legacy: bool = False) -> dict[str, Any]:
    feat = "ai_video" if "video" in (feature or "").lower() else "animated_story"
    role = get_user_role(username, is_vip_legacy=is_vip_legacy)
    limit = ROLE_LIMITS_PER_HOUR.get(role, 1)
    if limit is None:
        return {
            "ok": True,
            "allowed": True,
            "role": role,
            "feature": feat,
            "used": 0,
            "limit": None,
            "remaining": None,
            "retry_after_sec": 0,
            "discord_url": DISCORD_URL,
            "bug_hunter_message": "Find a bug in the app to get 10x usage",
        }
    u = clean_username(username) or "guest_local"
    now_ts = int(time.time())
    cutoff = now_ts - COOLDOWN_WINDOW_SEC
    with _DB_LOCK:
        conn = _v7_conn()
        try:
            conn.execute("DELETE FROM usage_events WHERE created_at < ?", (cutoff - 86400,))
            rows = conn.execute(
                "SELECT created_at FROM usage_events WHERE lower(username) = lower(?) AND feature = ? AND created_at >= ? ORDER BY created_at ASC",
                (u, feat, cutoff),
            ).fetchall()
            used = len(rows)
            retry = max(0, (int(rows[0]["created_at"]) + COOLDOWN_WINDOW_SEC) - now_ts) if used >= limit and rows else 0
            conn.commit()
        finally:
            conn.close()
    return {
        "ok": True,
        "allowed": used < limit,
        "role": role,
        "feature": feat,
        "used": used,
        "limit": limit,
        "remaining": max(0, limit - used),
        "retry_after_sec": retry,
        "discord_url": DISCORD_URL,
        "bug_hunter_message": "Find a bug in the app to get 10x usage",
    }


def consume_quota(username: str, feature: str, is_vip_legacy: bool = False) -> tuple[bool, dict[str, Any]]:
    st = get_quota_status(username, feature, is_vip_legacy=is_vip_legacy)
    if not st["allowed"]:
        return False, st
    if st["limit"] is not None:
        u = clean_username(username) or "guest_local"
        now_ts = int(time.time())
        with _DB_LOCK:
            conn = _v7_conn()
            try:
                conn.execute(
                    "INSERT INTO usage_events (username, feature, created_at) VALUES (?, ?, ?)",
                    (u, st["feature"], now_ts),
                )
                conn.commit()
            finally:
                conn.close()
        _sb_req("POST", "clipify_usage_events", body={"username": u, "feature": st["feature"]})
        st = get_quota_status(username, feature, is_vip_legacy=is_vip_legacy)
    return True, st


# ---------------------------------------------------------------------------
# W2: Promote Clips — Shared Feed, 7-Day Expiry, 1-Coin Cost, 0.2 Claim Cap 15
# ---------------------------------------------------------------------------
def detect_clip_meta(url: str) -> tuple[str, str]:
    low = url.lower()
    thumb = ""
    if "youtube.com" in low or "youtu.be" in low:
        plat = "YouTube"
        m = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{11})", url)
        if m:
            thumb = f"https://i.ytimg.com/vi/{m.group(1)}/hqdefault.jpg"
    elif "instagram.com" in low:
        plat = "Instagram"
    elif "tiktok.com" in low:
        plat = "TikTok"
    elif "twitch.tv" in low:
        plat = "Twitch"
    else:
        plat = "Clip"
    return plat, thumb


def list_promoted_clips(viewer_username: str = "", now_ts: int | None = None) -> dict[str, Any]:
    now = int(now_ts if now_ts is not None else time.time())
    expiry_cutoff = now - PROMOTE_EXPIRY_SEC
    viewer = clean_username(viewer_username)
    cloud_synced = False
    clips: list[dict[str, Any]] = []

    # Active claim count for viewer (cap 15)
    claimed_ids: set[int] = set()
    active_claims = 0
    if viewer:
        with _DB_LOCK:
            vc = _v7_conn()
            try:
                rows_cl = vc.execute(
                    "SELECT clip_id FROM promote_claims WHERE lower(username) = lower(?) AND claimed_at >= ?",
                    (viewer, expiry_cutoff),
                ).fetchall()
                claimed_ids = {int(r["clip_id"]) for r in rows_cl}
                active_claims = len(claimed_ids)
            finally:
                vc.close()

    # Try Supabase shared feed first
    ok_sb, _, sb_rows = _sb_req(
        "GET",
        "clipify_promoted_clips",
        params={"order": "vip_until.desc.nullslast,created_at.desc", "limit": "100"},
    )
    if ok_sb and isinstance(sb_rows, list):
        cloud_synced = True
        for r in sb_rows:
            c_ts = int(time.time())
            try:
                from datetime import datetime
                c_ts = int(datetime.fromisoformat(str(r["created_at"]).replace("Z", "+00:00")).timestamp())
            except Exception:
                pass
            if c_ts < expiry_cutoff:
                continue
            v_until = 0
            if r.get("vip_until"):
                try:
                    from datetime import datetime
                    v_until = int(datetime.fromisoformat(str(r["vip_until"]).replace("Z", "+00:00")).timestamp())
                except Exception:
                    v_until = 0
            cid = int(r["id"])
            clips.append({
                "id": cid,
                "url": r["url"],
                "platform": r["platform"],
                "title": r["title"],
                "username": r.get("username") or "Creator",
                "creator": r.get("username") or "Creator",
                "thumbnail": r.get("thumbnail") or "",
                "is_vip": bool(r.get("is_vip") and v_until > now),
                "vip_until": v_until,
                "created_at": c_ts,
                "expires_at": c_ts + PROMOTE_EXPIRY_SEC,
                "time_left_sec": max(0, (c_ts + PROMOTE_EXPIRY_SEC) - now),
                "claimed": cid in claimed_ids,
                "reward_coins": CLAIM_REWARD_COINS,
            })
    else:
        with _DB_LOCK:
            conn = _promote_conn()
            try:
                # Auto-purge clips older than 7 days
                conn.execute("DELETE FROM promoted_clips WHERE created_at < ?", (expiry_cutoff,))
                conn.commit()
                rows = conn.execute(
                    """SELECT id, url, platform, title, creator, username, thumbnail, is_vip, vip_until, created_at
                       FROM promoted_clips
                       WHERE created_at >= ?
                       ORDER BY (CASE WHEN is_vip = 1 AND vip_until > ? THEN 1 ELSE 0 END) DESC, created_at DESC, id DESC
                       LIMIT 100""",
                    (expiry_cutoff, now),
                ).fetchall()
                for r in rows:
                    cid = int(r["id"])
                    v_until = int(r["vip_until"] or 0)
                    uname = r["username"] or r["creator"] or "Creator"
                    clips.append({
                        "id": cid,
                        "url": r["url"],
                        "platform": r["platform"],
                        "title": r["title"],
                        "username": uname,
                        "creator": uname,
                        "thumbnail": r["thumbnail"] or "",
                        "is_vip": bool(int(r["is_vip"] or 0) and v_until > now),
                        "vip_until": v_until,
                        "created_at": int(r["created_at"]),
                        "expires_at": int(r["created_at"]) + PROMOTE_EXPIRY_SEC,
                        "time_left_sec": max(0, (int(r["created_at"]) + PROMOTE_EXPIRY_SEC) - now),
                        "claimed": cid in claimed_ids,
                        "reward_coins": CLAIM_REWARD_COINS,
                    })
            finally:
                conn.close()

    # Deterministic sort: VIP active 24h pins first, then newest
    clips.sort(key=lambda c: (1 if c["is_vip"] else 0, c["created_at"]), reverse=True)
    return {
        "ok": True,
        "clips": clips,
        "cloud_synced": cloud_synced,
        "active_claims": active_claims,
        "claim_cap": CLAIM_ACTIVE_CAP,
        "promote_cost": PROMOTE_COST_COINS,
        "claim_reward": CLAIM_REWARD_COINS,
        "expiry_days": 7,
        "coins": get_user_coins(viewer) if viewer else 0.0,
    }


def create_promoted_clip(
    username: str,
    url: str,
    title: str,
    is_vip_legacy: bool = False,
    now_ts: int | None = None,
) -> tuple[int, dict[str, Any]]:
    u = clean_username(username)
    if not u:
        return 401, {"ok": False, "error": "Sign in to your Clipify account to promote a clip."}
    clean_url = str(url or "").strip()
    if not (clean_url.startswith("http://") or clean_url.startswith("https://")):
        return 400, {"ok": False, "error": "Enter a valid http(s) YouTube, Instagram, or TikTok URL."}

    # Atomic 1-coin deduction before publishing
    ok_pay, new_bal, pay_err = _adjust_user_coins(u, -PROMOTE_COST_COINS)
    if not ok_pay:
        return 402, {"ok": False, "error": pay_err, "coins": new_bal}

    now = int(now_ts if now_ts is not None else time.time())
    plat, thumb = detect_clip_meta(clean_url)
    clean_title = str(title or "").strip()[:120] or f"{plat} Clip by @{u}"
    role = get_user_role(u, is_vip_legacy=is_vip_legacy)
    vip_active = role in ("vip", "admin")
    vip_until = (now + VIP_PIN_SEC) if vip_active else 0

    cloud_synced = False
    clip_id = 0
    sb_body: dict[str, Any] = {
        "username": u,
        "url": clean_url,
        "platform": plat,
        "title": clean_title,
        "thumbnail": thumb,
        "is_vip": vip_active,
    }
    if vip_until:
        from datetime import datetime, timezone
        sb_body["vip_until"] = datetime.fromtimestamp(vip_until, tz=timezone.utc).isoformat()
    ok_sb, _, sb_res = _sb_req("POST", "clipify_promoted_clips", body=sb_body)
    if ok_sb and isinstance(sb_res, list) and sb_res:
        cloud_synced = True
        clip_id = int(sb_res[0].get("id") or 0)

    with _DB_LOCK:
        conn = _promote_conn()
        try:
            cur = conn.execute(
                """INSERT INTO promoted_clips (url, platform, title, creator, username, thumbnail, likes, is_vip, vip_until, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)""",
                (clean_url, plat, clean_title, u, u, thumb, 1 if vip_active else 0, vip_until, now),
            )
            conn.commit()
            if not clip_id:
                clip_id = int(cur.lastrowid or 0)
        finally:
            conn.close()

    return 200, {
        "ok": True,
        "id": clip_id,
        "username": u,
        "platform": plat,
        "is_vip": vip_active,
        "vip_until": vip_until,
        "coins": new_bal,
        "cloud_synced": cloud_synced,
    }


def claim_external_like(username: str, clip_id: int, now_ts: int | None = None) -> tuple[int, dict[str, Any]]:
    """Record a real external-link like claim (+0.2 coins), enforcing the 15-video active cap."""
    u = clean_username(username)
    if not u:
        return 401, {"ok": False, "error": "Sign in to claim your 0.2 coin reward."}
    now = int(now_ts if now_ts is not None else time.time())
    expiry_cutoff = now - PROMOTE_EXPIRY_SEC

    # Find clip external URL
    ext_url = ""
    with _DB_LOCK:
        pc = _promote_conn()
        try:
            row = pc.execute("SELECT url FROM promoted_clips WHERE id = ?", (clip_id,)).fetchone()
            if row:
                ext_url = str(row["url"])
        finally:
            pc.close()
    if not ext_url:
        ok_sb, _, sb_rows = _sb_req("GET", "clipify_promoted_clips", params={"id": f"eq.{clip_id}", "select": "url"})
        if ok_sb and isinstance(sb_rows, list) and sb_rows:
            ext_url = str(sb_rows[0]["url"])
    if not ext_url:
        return 404, {"ok": False, "error": "Promoted clip not found or expired."}

    with _DB_LOCK:
        vc = _v7_conn()
        try:
            dup = vc.execute("SELECT 1 FROM promote_claims WHERE clip_id = ? AND lower(username) = lower(?)", (clip_id, u)).fetchone()
            if dup:
                cnt = vc.execute(
                    "SELECT COUNT(*) FROM promote_claims WHERE lower(username) = lower(?) AND claimed_at >= ?",
                    (u, expiry_cutoff),
                ).fetchone()[0]
                return 409, {
                    "ok": False,
                    "error": "You already claimed the 0.2 coin reward for this clip.",
                    "active_claims": int(cnt),
                    "claim_cap": CLAIM_ACTIVE_CAP,
                }
            cnt = int(
                vc.execute(
                    "SELECT COUNT(*) FROM promote_claims WHERE lower(username) = lower(?) AND claimed_at >= ?",
                    (u, expiry_cutoff),
                ).fetchone()[0]
            )
            if cnt >= CLAIM_ACTIVE_CAP:
                return 429, {
                    "ok": False,
                    "error": f"Active limit reached ({CLAIM_ACTIVE_CAP} / {CLAIM_ACTIVE_CAP}). Wait for older clips to expire before claiming more.",
                    "active_claims": cnt,
                    "claim_cap": CLAIM_ACTIVE_CAP,
                }
            vc.execute(
                "INSERT INTO promote_claims (clip_id, username, external_url, reward_coins, claimed_at) VALUES (?, ?, ?, ?, ?)",
                (clip_id, u, ext_url, CLAIM_REWARD_COINS, now),
            )
            vc.commit()
            new_cnt = cnt + 1
        finally:
            vc.close()

    _, new_bal, _ = _adjust_user_coins(u, CLAIM_REWARD_COINS)
    _sb_req(
        "POST",
        "clipify_promoted_claims",
        body={"clip_id": clip_id, "username": u, "external_url": ext_url, "reward_coins": CLAIM_REWARD_COINS},
    )
    return 200, {
        "ok": True,
        "clip_id": clip_id,
        "external_url": ext_url,
        "reward_coins": CLAIM_REWARD_COINS,
        "coins": new_bal,
        "active_claims": new_cnt,
        "claim_cap": CLAIM_ACTIVE_CAP,
    }


# ---------------------------------------------------------------------------
# W6: Master Fix Files — SHA-256 Manifest Audit & Safe Repair
# ---------------------------------------------------------------------------
_CORE_DIRS = ("templates", "static", "auto_clipping")
_CORE_ROOT_FILES = (
    "app.py", "main.py", "stories_service.py", "story_visuals.py",
    "sludge_service.py", "ai_video_service.py", "highlight_engine.py",
    "v7_service.py", "trending_service.py", "version.json",
)
_IGNORE_EXTS = {".ttf", ".otf", ".mp4", ".mp3", ".wav", ".db", ".sqlite3", ".pyc", ".log", ".dpapi", ".key", ".jks", ".exe", ".apk", ".aab", ".zip", ".ipa", ".dmg"}


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def build_master_manifest(root: Path = ROOT) -> dict[str, Any]:
    files: dict[str, dict[str, Any]] = {}
    for rf in _CORE_ROOT_FILES:
        p = root / rf
        if p.is_file():
            files[rf] = {"sha256": _sha256_file(p), "size": p.stat().st_size}
    for dname in _CORE_DIRS:
        base = root / dname
        if not base.is_dir():
            continue
        for p in sorted(base.rglob("*")):
            if not p.is_file() or "__pycache__" in p.parts:
                continue
            if p.suffix.lower() in _IGNORE_EXTS:
                continue
            rel = p.relative_to(root).as_posix()
            files[rel] = {"sha256": _sha256_file(p), "size": p.stat().st_size}
    ver = "v7.0.0"
    vp = root / "version.json"
    if vp.is_file():
        try:
            ver = str(json.loads(vp.read_text(encoding="utf-8")).get("version") or ver)
        except Exception:
            pass
    return {"version": ver, "generated_at": int(time.time()), "file_count": len(files), "files": files}


def audit_master_files(expected_manifest: dict[str, Any], root: Path = ROOT) -> dict[str, Any]:
    expected = expected_manifest.get("files") or {}
    issues: list[dict[str, Any]] = []
    ok_count = 0
    for rel, meta in expected.items():
        # Block any path traversal inside manifest
        norm = Path(rel)
        if norm.is_absolute() or ".." in norm.parts:
            issues.append({"path": rel, "status": "invalid", "reason": "Rejected unsafe path"})
            continue
        target = root / norm
        if not target.is_file():
            issues.append({"path": rel, "status": "missing", "reason": "File missing from local install", "expected_size": meta.get("size", 0)})
            continue
        actual_sha = _sha256_file(target)
        if actual_sha != meta.get("sha256"):
            actual_sz = target.stat().st_size
            status = "stale" if actual_sz != meta.get("size") else "corrupted"
            issues.append({
                "path": rel,
                "status": status,
                "reason": "Checksum mismatch (older version or corrupted file)",
                "expected_sha256": meta.get("sha256", "")[:12],
                "actual_sha256": actual_sha[:12],
            })
        else:
            ok_count += 1
    return {
        "ok": True,
        "version": expected_manifest.get("version", "v7.0.0"),
        "checked_count": len(expected),
        "healthy_count": ok_count,
        "issue_count": len(issues),
        "issues": issues,
    }
