#!/usr/bin/env python3
"""
Clipify AI - Model Context Protocol (MCP) Social Publishing Server.

Provides MCP standard tools for automated and direct publishing of generated Shorts
to YouTube Shorts, Instagram Reels, TikTok, and local social media packages.
Complies with MCP JSON-RPC 2.0 stdio protocol.
"""

import os
import sys
import time
import json
import shutil
import tempfile
import subprocess
import mimetypes
import urllib.request
import urllib.error
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent

YOUTUBE_SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
INSTAGRAM_SCOPES = [
    "instagram_basic",
    "instagram_content_publish",
    "pages_show_list",
    "pages_read_engagement",
]


def _get_settings_file() -> Path:
    try:
        from clippedai_runtime import USER_DATA_DIR
        return USER_DATA_DIR / "settings" / "social_credentials.json"
    except Exception:
        local = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        cand = Path(local) / "ClipifyAI" / "settings" / "social_credentials.json"
        if cand.parent.exists():
            return cand
        return ROOT_DIR / "settings" / "social_credentials.json"


SETTINGS_FILE = _get_settings_file()


def _default_credentials() -> Dict[str, Any]:
    return {
        "youtube": {
            "enabled": False,
            "client_id": os.getenv("YOUTUBE_CLIENT_ID", ""),
            "client_secret": os.getenv("YOUTUBE_CLIENT_SECRET", ""),
            "access_token": os.getenv("YOUTUBE_ACCESS_TOKEN", ""),
            "refresh_token": os.getenv("YOUTUBE_REFRESH_TOKEN", ""),
            "expires_at": 0,
            "display_name": "",
            "channel_id": "",
        },
        "instagram": {
            "enabled": False,
            "app_id": os.getenv("INSTAGRAM_APP_ID", ""),
            "app_secret": os.getenv("INSTAGRAM_APP_SECRET", ""),
            "access_token": os.getenv("INSTAGRAM_ACCESS_TOKEN", ""),
            "instagram_account_id": os.getenv("INSTAGRAM_ACCOUNT_ID", ""),
            "expires_at": 0,
            "display_name": "",
            "account_type": "",
        },
        "tiktok": {
            "enabled": False,
            "client_key": os.getenv("TIKTOK_CLIENT_KEY", ""),
            "client_secret": os.getenv("TIKTOK_CLIENT_SECRET", ""),
            "access_token": os.getenv("TIKTOK_ACCESS_TOKEN", ""),
            "refresh_token": os.getenv("TIKTOK_REFRESH_TOKEN", ""),
            "open_id": os.getenv("TIKTOK_OPEN_ID", ""),
            "expires_at": 0,
            "display_name": "",
        },
        "twitch": {
            "enabled": False,
            "client_id": os.getenv("TWITCH_CLIENT_ID", ""),
            "client_secret": os.getenv("TWITCH_CLIENT_SECRET", ""),
            "access_token": os.getenv("TWITCH_ACCESS_TOKEN", ""),
            "refresh_token": os.getenv("TWITCH_REFRESH_TOKEN", ""),
            "expires_at": 0,
            "display_name": "",
            "user_id": "",
        },
    }


def load_credentials() -> Dict[str, Any]:
    """Load social platform credentials from secure local settings (merged with defaults)."""
    base = _default_credentials()
    for s_file in (_get_settings_file(), ROOT_DIR / "settings" / "social_credentials.json"):
        if s_file.is_file():
            try:
                with open(s_file, "r", encoding="utf-8") as f:
                    loaded = json.load(f)
                if isinstance(loaded, dict):
                    for k, v in loaded.items():
                        if isinstance(v, dict):
                            base.setdefault(k, {}).update(v)
                return base
            except Exception:
                pass
    return base


def save_credentials(creds: Dict[str, Any]) -> bool:
    """Save social credentials to local settings directory."""
    target = _get_settings_file()
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        with open(target, "w", encoding="utf-8") as f:
            json.dump(creds, f, indent=2)
        return True
    except Exception as exc:
        print(f"Failed to save credentials: {exc}", file=sys.stderr)
        return False


def disconnect_account(platform: str) -> bool:
    """Disconnect a social account by clearing its stored OAuth tokens."""
    plat = platform.lower().strip()
    creds = load_credentials()
    if plat not in creds:
        return False
    if plat == "youtube":
        creds["youtube"].update({
            "enabled": False, "access_token": "", "refresh_token": "",
            "expires_at": 0, "display_name": "", "channel_id": "",
        })
    elif plat == "instagram":
        creds["instagram"].update({
            "enabled": False, "access_token": "", "instagram_account_id": "",
            "expires_at": 0, "display_name": "", "account_type": "",
        })
    elif plat == "tiktok":
        creds["tiktok"].update({
            "enabled": False, "access_token": "", "refresh_token": "",
            "open_id": "", "expires_at": 0, "display_name": "",
        })
    else:
        creds[plat].update({"enabled": False, "access_token": "", "display_name": ""})
    return save_credentials(creds)


def _find_ffmpeg() -> str:
    for cand in (
        shutil.which("ffmpeg"),
        r"Z:\CLIPPOO\ffmpeg\bin\ffmpeg.exe",
        r"C:\ffmpeg\bin\ffmpeg.exe",
    ):
        if cand and Path(cand).exists():
            return str(cand)
    return "ffmpeg"


def _find_ffprobe() -> str:
    for cand in (
        shutil.which("ffprobe"),
        r"Z:\CLIPPOO\ffmpeg\bin\ffprobe.exe",
        r"C:\ffmpeg\bin\ffprobe.exe",
    ):
        if cand and Path(cand).exists():
            return str(cand)
    return "ffprobe"


def _log_api_error(platform: str, stage: str, detail: str) -> None:
    try:
        print(f"[ClipifyPublish:{platform}] {stage}: {detail}", file=sys.stderr)
    except Exception:
        pass


def _parse_http_error(exc: urllib.error.HTTPError) -> str:
    try:
        raw = exc.read().decode("utf-8", errors="replace")
        data = json.loads(raw)
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict):
                parts = []
                if err.get("code"):
                    parts.append(f"code={err.get('code')}")
                if err.get("error_subcode"):
                    parts.append(f"subcode={err.get('error_subcode')}")
                msg = err.get("message") or data.get("error_description") or ""
                if msg:
                    parts.append(str(msg))
                if err.get("log_id") or data.get("log_id"):
                    parts.append(f"log_id={err.get('log_id') or data.get('log_id')}")
                if err.get("fbtrace_id"):
                    parts.append(f"fbtrace_id={err.get('fbtrace_id')}")
                if parts:
                    return " | ".join(parts)
                return raw[:500]
            if isinstance(err, str):
                desc = data.get("error_description", "")
                log_id = data.get("log_id", "")
                out = f"{err}: {desc}".strip(": ")
                return f"{out} (log_id={log_id})" if log_id else out
        return raw[:500]
    except Exception:
        return str(exc)


def refresh_youtube_token(force: bool = False) -> Dict[str, Any]:
    """Refresh YouTube OAuth access token using refresh_token when expired or forced."""
    creds = load_credentials()
    yt = creds.get("youtube", {})
    token = yt.get("access_token") or ""
    expires_at = float(yt.get("expires_at") or 0)
    if not force and token and (expires_at == 0 or expires_at - 60 > time.time()):
        return {"ok": True, "access_token": token}

    refresh_tok = yt.get("refresh_token") or os.getenv("YOUTUBE_REFRESH_TOKEN", "")
    client_id = yt.get("client_id") or os.getenv("YOUTUBE_CLIENT_ID", "")
    client_secret = yt.get("client_secret") or os.getenv("YOUTUBE_CLIENT_SECRET", "")
    if not (refresh_tok and client_id and client_secret):
        if token and not force:
            return {"ok": True, "access_token": token}
        return {"ok": False, "error": "YouTube OAuth token expired and refresh_token/client credentials are missing."}

    body = urllib.parse.urlencode({
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_tok,
        "grant_type": "refresh_token",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            tok_data = json.loads(resp.read().decode("utf-8"))
        new_token = tok_data.get("access_token", "")
        if not new_token:
            return {"ok": False, "error": "YouTube OAuth refresh returned no access_token."}
        yt["access_token"] = new_token
        yt["expires_at"] = int(time.time()) + int(tok_data.get("expires_in", 3600))
        yt["enabled"] = True
        creds["youtube"] = yt
        save_credentials(creds)
        return {"ok": True, "access_token": new_token}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "error": f"YouTube token refresh failed ({exc.code}): {_parse_http_error(exc)}"}
    except Exception as exc:
        return {"ok": False, "error": f"YouTube token refresh failed: {exc}"}


def build_youtube_auth_url(redirect_uri: str, state: str = "clipify_yt") -> Dict[str, Any]:
    creds = load_credentials().get("youtube", {})
    client_id = creds.get("client_id") or os.getenv("YOUTUBE_CLIENT_ID", "")
    if not client_id:
        return {"ok": False, "error": "YouTube Client ID is not configured. Add Client ID & Client Secret first."}
    params = urllib.parse.urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(YOUTUBE_SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    })
    return {"ok": True, "auth_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}"}


def exchange_youtube_code(code: str, redirect_uri: str) -> Dict[str, Any]:
    creds = load_credentials()
    yt = creds.get("youtube", {})
    client_id = yt.get("client_id") or os.getenv("YOUTUBE_CLIENT_ID", "")
    client_secret = yt.get("client_secret") or os.getenv("YOUTUBE_CLIENT_SECRET", "")
    if not (client_id and client_secret):
        return {"ok": False, "error": "YouTube Client ID / Client Secret not configured."}
    body = urllib.parse.urlencode({
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            tok = json.loads(resp.read().decode("utf-8"))
        yt["access_token"] = tok.get("access_token", "")
        if tok.get("refresh_token"):
            yt["refresh_token"] = tok["refresh_token"]
        yt["expires_at"] = int(time.time()) + int(tok.get("expires_in", 3600))
        yt["enabled"] = bool(yt["access_token"])
        creds["youtube"] = yt
        save_credentials(creds)
        info = verify_youtube_account()
        return {"ok": True, "account": info}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "error": f"YouTube OAuth exchange failed ({exc.code}): {_parse_http_error(exc)}"}
    except Exception as exc:
        return {"ok": False, "error": f"YouTube OAuth exchange failed: {exc}"}


def verify_youtube_account() -> Dict[str, Any]:
    ref = refresh_youtube_token(force=False)
    if not ref.get("ok"):
        return {"ok": False, "connected": False, "error": ref.get("error")}
    token = ref["access_token"]
    req = urllib.request.Request(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet,status&mine=true",
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        items = data.get("items") or []
        if not items:
            return {"ok": False, "connected": True, "eligible": False, "error": "No YouTube channel found on this Google account."}
        ch = items[0]
        title = (ch.get("snippet") or {}).get("title") or "YouTube Channel"
        ch_id = ch.get("id") or ""
        creds = load_credentials()
        creds["youtube"]["display_name"] = title
        creds["youtube"]["channel_id"] = ch_id
        save_credentials(creds)
        return {"ok": True, "connected": True, "eligible": True, "display_name": title, "channel_id": ch_id}
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            ref2 = refresh_youtube_token(force=True)
            if ref2.get("ok"):
                return verify_youtube_account()
        return {"ok": False, "connected": False, "error": f"YouTube verification failed ({exc.code}): {_parse_http_error(exc)}"}
    except Exception as exc:
        return {"ok": False, "connected": False, "error": f"YouTube verification error: {exc}"}


def build_instagram_auth_url(redirect_uri: str, state: str = "clipify_ig") -> Dict[str, Any]:
    creds = load_credentials().get("instagram", {})
    app_id = creds.get("app_id") or os.getenv("INSTAGRAM_APP_ID", "")
    if not app_id:
        return {"ok": False, "error": "Meta / Instagram App ID is not configured. Add App ID & App Secret first."}
    params = urllib.parse.urlencode({
        "client_id": app_id,
        "redirect_uri": redirect_uri,
        "scope": ",".join(INSTAGRAM_SCOPES),
        "response_type": "code",
        "state": state,
    })
    return {"ok": True, "auth_url": f"https://www.facebook.com/v21.0/dialog/oauth?{params}"}


def exchange_instagram_code(code: str, redirect_uri: str) -> Dict[str, Any]:
    creds = load_credentials()
    ig = creds.get("instagram", {})
    app_id = ig.get("app_id") or os.getenv("INSTAGRAM_APP_ID", "")
    app_secret = ig.get("app_secret") or os.getenv("INSTAGRAM_APP_SECRET", "")
    if not (app_id and app_secret):
        return {"ok": False, "error": "Meta App ID / App Secret not configured."}
    url = "https://graph.facebook.com/v21.0/oauth/access_token?" + urllib.parse.urlencode({
        "client_id": app_id,
        "redirect_uri": redirect_uri,
        "client_secret": app_secret,
        "code": code,
    })
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:
            tok = json.loads(resp.read().decode("utf-8"))
        token = tok.get("access_token", "")
        if not token:
            return {"ok": False, "error": "Meta OAuth returned no access_token."}
        # Exchange for long-lived token (60 days)
        ll_url = "https://graph.facebook.com/v21.0/oauth/access_token?" + urllib.parse.urlencode({
            "grant_type": "fb_exchange_token",
            "client_id": app_id,
            "client_secret": app_secret,
            "fb_exchange_token": token,
        })
        try:
            with urllib.request.urlopen(ll_url, timeout=20) as r2:
                ll = json.loads(r2.read().decode("utf-8"))
                if ll.get("access_token"):
                    token = ll["access_token"]
                    ig["expires_at"] = int(time.time()) + int(ll.get("expires_in", 5184000))
        except Exception:
            pass
        ig["access_token"] = token
        # Discover linked Instagram Business/Creator account via /me/accounts
        pages_url = f"https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account&access_token={urllib.parse.quote(token)}"
        with urllib.request.urlopen(pages_url, timeout=20) as pr:
            pdata = json.loads(pr.read().decode("utf-8"))
        for pg in pdata.get("data", []):
            iba = pg.get("instagram_business_account")
            if iba and iba.get("id"):
                ig["instagram_account_id"] = iba["id"]
                break
        ig["enabled"] = bool(ig.get("access_token") and ig.get("instagram_account_id"))
        creds["instagram"] = ig
        save_credentials(creds)
        info = verify_instagram_account()
        return {"ok": True, "account": info}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "error": f"Instagram OAuth exchange failed ({exc.code}): {_parse_http_error(exc)}"}
    except Exception as exc:
        return {"ok": False, "error": f"Instagram OAuth exchange failed: {exc}"}


def verify_instagram_account() -> Dict[str, Any]:
    creds = load_credentials()
    ig = creds.get("instagram", {})
    token = ig.get("access_token") or ""
    ig_id = ig.get("instagram_account_id") or ""
    if not token or not ig_id:
        return {
            "ok": False,
            "connected": False,
            "eligible": False,
            "error": "Instagram Professional account not connected. Connect via Meta OAuth or provide an Instagram Graph Access Token & Business Account ID.",
        }
    url = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(ig_id)}?fields=id,username,name,account_type&access_token={urllib.parse.quote(token)}"
    try:
        with urllib.request.urlopen(url, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        uname = data.get("username") or data.get("name") or ig_id
        acct_type = str(data.get("account_type") or "BUSINESS").upper()
        eligible = acct_type in ("BUSINESS", "MEDIA_CREATOR", "CREATOR", "")
        ig["display_name"] = f"@{uname}" if not str(uname).startswith("@") else uname
        ig["account_type"] = acct_type
        creds["instagram"] = ig
        save_credentials(creds)
        if not eligible:
            return {
                "ok": False, "connected": True, "eligible": False, "display_name": ig["display_name"],
                "error": f"Instagram account type '{acct_type}' is not eligible for Reels API publishing. Switch to a Professional (Business or Creator) account linked to a Facebook Page.",
            }
        return {"ok": True, "connected": True, "eligible": True, "display_name": ig["display_name"], "account_type": acct_type}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "connected": False, "eligible": False, "error": f"Instagram verification failed ({exc.code}): {_parse_http_error(exc)}"}
    except Exception as exc:
        return {"ok": False, "connected": False, "eligible": False, "error": f"Instagram verification error: {exc}"}


def list_social_accounts() -> Dict[str, Any]:
    """Return status of all social publishing accounts WITHOUT exposing tokens or secrets."""
    creds = load_credentials()
    yt = creds.get("youtube", {})
    ig = creds.get("instagram", {})
    tk = creds.get("tiktok", {})
    yt_connected = bool(yt.get("access_token") or yt.get("refresh_token"))
    ig_connected = bool(ig.get("access_token") and ig.get("instagram_account_id"))
    return {
        "youtube": {
            "configured": yt_connected,
            "connected": yt_connected,
            "oauth_ready": bool(yt.get("client_id") and yt.get("client_secret")),
            "enabled": bool(yt.get("enabled", False)),
            "display_name": yt.get("display_name") or "",
            "account_name": yt.get("display_name") or "",
            "channel_id": yt.get("channel_id") or "",
            "expires_at": yt.get("expires_at") or 0,
            "platform_name": "YouTube Shorts",
            "required_fields": ["client_id", "client_secret", "access_token", "refresh_token"],
        },
        "instagram": {
            "configured": ig_connected,
            "connected": ig_connected,
            "oauth_ready": bool(ig.get("app_id") and ig.get("app_secret")),
            "enabled": bool(ig.get("enabled", False)),
            "display_name": ig.get("display_name") or "",
            "account_name": ig.get("display_name") or "",
            "account_type": ig.get("account_type") or "",
            "instagram_account_id": ig.get("instagram_account_id") or "",
            "expires_at": ig.get("expires_at") or 0,
            "platform_name": "Instagram Reels",
            "required_fields": ["access_token", "instagram_account_id"],
        },
        "twitch": {
            "configured": bool(creds.get("twitch", {}).get("access_token")),
            "connected": bool(creds.get("twitch", {}).get("access_token")),
            "oauth_ready": bool(creds.get("twitch", {}).get("client_id") and creds.get("twitch", {}).get("client_secret")),
            "enabled": bool(creds.get("twitch", {}).get("enabled", False)),
            "display_name": creds.get("twitch", {}).get("display_name") or "",
            "account_name": creds.get("twitch", {}).get("display_name") or "",
            "user_id": creds.get("twitch", {}).get("user_id") or "",
            "expires_at": creds.get("twitch", {}).get("expires_at") or 0,
            "platform_name": "Twitch",
            "required_fields": ["client_id", "client_secret", "access_token"],
        },
        "tiktok": {
            "configured": bool(tk.get("access_token") or tk.get("client_key")),
            "connected": bool(tk.get("access_token")),
            "oauth_ready": bool(tk.get("client_key") and tk.get("client_secret")),
            "enabled": bool(tk.get("enabled", False)),
            "display_name": tk.get("display_name") or "",
            "account_name": tk.get("display_name") or "",
            "open_id": tk.get("open_id") or "",
            "expires_at": tk.get("expires_at") or 0,
            "platform_name": "TikTok",
            "required_fields": ["access_token", "client_key", "client_secret"],
        },
    }


def build_twitch_auth_url(redirect_uri: str, state: str = "clipify_tw") -> Dict[str, Any]:
    creds = load_credentials().get("twitch", {})
    client_id = creds.get("client_id") or os.getenv("TWITCH_CLIENT_ID", "")
    if not client_id:
        return {"ok": False, "error": "Twitch Client ID is not configured. Enter Client ID & Client Secret below first."}
    params = urllib.parse.urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "user:read:email clips:edit",
        "state": state,
        "force_verify": "true",
    })
    return {"ok": True, "auth_url": f"https://id.twitch.tv/oauth2/authorize?{params}"}


def exchange_twitch_code(code: str, redirect_uri: str) -> Dict[str, Any]:
    creds = load_credentials()
    tw = creds.setdefault("twitch", {})
    client_id = tw.get("client_id") or os.getenv("TWITCH_CLIENT_ID", "")
    client_secret = tw.get("client_secret") or os.getenv("TWITCH_CLIENT_SECRET", "")
    if not (client_id and client_secret):
        return {"ok": False, "error": "Twitch Client ID / Secret missing."}
    body = urllib.parse.urlencode({
        "client_id": client_id,
        "client_secret": client_secret,
        "code": code,
        "grant_type": "authorization_code",
        "redirect_uri": redirect_uri,
    }).encode("utf-8")
    req = urllib.request.Request("https://id.twitch.tv/oauth2/token", data=body, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            tok = json.loads(resp.read().decode("utf-8"))
        tw["access_token"] = tok.get("access_token", "")
        tw["refresh_token"] = tok.get("refresh_token", tw.get("refresh_token", ""))
        tw["expires_at"] = int(time.time()) + int(tok.get("expires_in", 14400))
        tw["enabled"] = bool(tw["access_token"])
        save_credentials(creds)
        ver = verify_twitch_account()
        return {"ok": True, "account_name": ver.get("account_name", "Twitch Connected")}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "error": exc.read().decode("utf-8", errors="ignore")[:260]}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def verify_twitch_account() -> Dict[str, Any]:
    creds = load_credentials()
    tw = creds.get("twitch", {})
    token = tw.get("access_token", "")
    client_id = tw.get("client_id") or os.getenv("TWITCH_CLIENT_ID", "")
    if not token:
        return {"ok": False, "connected": False, "error": "Twitch account is not connected."}
    if not client_id:
        return {"ok": False, "connected": False, "error": "Twitch Client ID is required to verify token."}
    req = urllib.request.Request(
        "https://api.twitch.tv/helix/users",
        headers={"Authorization": f"Bearer {token}", "Client-Id": client_id},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        users = data.get("data") or []
        if not users:
            return {"ok": False, "connected": False, "error": "No Twitch user found for token."}
        u = users[0]
        tw["display_name"] = u.get("display_name") or u.get("login") or "Twitch User"
        tw["user_id"] = u.get("id") or ""
        tw["enabled"] = True
        save_credentials(creds)
        return {"ok": True, "connected": True, "account_name": tw["display_name"], "user_id": tw["user_id"]}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "connected": False, "error": f"HTTP {exc.code}: {exc.read().decode('utf-8', errors='ignore')[:200]}"}
    except Exception as exc:
        return {"ok": False, "connected": False, "error": str(exc)}


def build_tiktok_auth_url(redirect_uri: str, state: str = "clipify_tt") -> Dict[str, Any]:
    creds = load_credentials().get("tiktok", {})
    client_key = (creds.get("client_key") or os.getenv("TIKTOK_CLIENT_KEY", "")).strip()
    if not client_key:
        return {"ok": False, "error": "TikTok Client Key is required first."}
    params = {
        "client_key": client_key,
        "scope": "user.info.basic,video.upload,video.publish",
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "state": state,
    }
    return {
        "ok": True,
        "auth_url": f"https://www.tiktok.com/v2/auth/authorize/?{urllib.parse.urlencode(params)}",
    }


def exchange_tiktok_code(code: str, redirect_uri: str) -> Dict[str, Any]:
    creds = load_credentials()
    tt = creds.setdefault("tiktok", {})
    client_key = (tt.get("client_key") or os.getenv("TIKTOK_CLIENT_KEY", "")).strip()
    client_secret = (tt.get("client_secret") or os.getenv("TIKTOK_CLIENT_SECRET", "")).strip()
    if not client_key or not client_secret:
        return {"ok": False, "error": "TikTok Client Key and Client Secret are required."}
    body = urllib.parse.urlencode({
        "client_key": client_key,
        "client_secret": client_secret,
        "code": code,
        "grant_type": "authorization_code",
        "redirect_uri": redirect_uri,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://open.tiktokapis.com/v2/oauth/token/",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if not data.get("access_token"):
            err_msg = data.get("error_description") or data.get("error") or "No access token returned by TikTok."
            return {"ok": False, "error": err_msg}
        tt["access_token"] = data["access_token"]
        if data.get("refresh_token"):
            tt["refresh_token"] = data["refresh_token"]
        if data.get("open_id"):
            tt["open_id"] = data["open_id"]
        if data.get("expires_in"):
            tt["expires_at"] = int(time.time()) + int(data["expires_in"])
        tt["enabled"] = True
        save_credentials(creds)
        ver = verify_tiktok_account()
        return {"ok": True, "account_name": ver.get("account_name", "TikTok Connected")}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "error": _parse_http_error(exc)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def refresh_tiktok_token(force: bool = False) -> Dict[str, Any]:
    """Refresh TikTok OAuth access token using refresh_token when expired or forced."""
    creds = load_credentials()
    tt = creds.setdefault("tiktok", {})
    token = (tt.get("access_token") or "").strip()
    expires_at = float(tt.get("expires_at") or 0)
    if not force and token and (expires_at == 0 or expires_at - 120 > time.time()):
        return {"ok": True, "access_token": token}

    refresh_tok = (tt.get("refresh_token") or os.getenv("TIKTOK_REFRESH_TOKEN", "")).strip()
    client_key = (tt.get("client_key") or os.getenv("TIKTOK_CLIENT_KEY", "")).strip()
    client_secret = (tt.get("client_secret") or os.getenv("TIKTOK_CLIENT_SECRET", "")).strip()
    if not (refresh_tok and client_key and client_secret):
        if token and not force:
            return {"ok": True, "access_token": token}
        return {
            "ok": False,
            "error": "TikTok OAuth token expired or missing. Provide client_key, client_secret, and refresh_token (or reconnect TikTok).",
        }

    body = urllib.parse.urlencode({
        "client_key": client_key,
        "client_secret": client_secret,
        "grant_type": "refresh_token",
        "refresh_token": refresh_tok,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://open.tiktokapis.com/v2/oauth/token/",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            tok_data = json.loads(resp.read().decode("utf-8"))
        new_token = (tok_data.get("access_token") or "").strip()
        if not new_token:
            detail = json.dumps(tok_data)[:400]
            _log_api_error("tiktok", "token_refresh", detail)
            return {"ok": False, "error": f"TikTok token refresh returned no access_token: {detail}"}
        tt["access_token"] = new_token
        if tok_data.get("refresh_token"):
            tt["refresh_token"] = tok_data["refresh_token"]
        if tok_data.get("open_id"):
            tt["open_id"] = tok_data["open_id"]
        tt["expires_at"] = int(time.time()) + int(tok_data.get("expires_in", 86400))
        tt["enabled"] = True
        creds["tiktok"] = tt
        save_credentials(creds)
        return {"ok": True, "access_token": new_token}
    except urllib.error.HTTPError as exc:
        detail = _parse_http_error(exc)
        _log_api_error("tiktok", f"token_refresh HTTP {exc.code}", detail)
        return {"ok": False, "error": f"TikTok token refresh failed ({exc.code}): {detail}"}
    except Exception as exc:
        _log_api_error("tiktok", "token_refresh", str(exc))
        return {"ok": False, "error": f"TikTok token refresh failed: {exc}"}


def verify_tiktok_account() -> Dict[str, Any]:
    ref = refresh_tiktok_token(force=False)
    if not ref.get("ok"):
        return {"ok": False, "connected": False, "error": ref.get("error") or "TikTok account is not connected yet."}
    token = ref["access_token"]
    creds = load_credentials()
    tt = creds.get("tiktok", {})
    req = urllib.request.Request(
        "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username",
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        err_obj = data.get("error") or {}
        if err_obj.get("code") and str(err_obj.get("code")).lower() != "ok":
            detail = f"code={err_obj.get('code')} | {err_obj.get('message', '')} | log_id={err_obj.get('log_id', '')}"
            _log_api_error("tiktok", "verify_account", detail)
            return {"ok": False, "connected": False, "error": f"TikTok verify error: {detail}"}
        user = (data.get("data") or {}).get("user") or {}
        if not user:
            err = err_obj.get("message") or "No TikTok user info returned for token."
            return {"ok": False, "connected": False, "error": err}
        display = user.get("display_name") or user.get("username") or "TikTok User"
        tt["display_name"] = display
        if user.get("open_id"):
            tt["open_id"] = user["open_id"]
        tt["enabled"] = True
        save_credentials(creds)
        return {"ok": True, "connected": True, "account_name": display, "open_id": tt.get("open_id", "")}
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            ref2 = refresh_tiktok_token(force=True)
            if ref2.get("ok"):
                return verify_tiktok_account()
        detail = _parse_http_error(exc)
        _log_api_error("tiktok", f"verify_account HTTP {exc.code}", detail)
        return {"ok": False, "connected": False, "error": f"TikTok verification failed ({exc.code}): {detail}"}
    except Exception as exc:
        _log_api_error("tiktok", "verify_account", str(exc))
        return {"ok": False, "connected": False, "error": str(exc)}


def save_oauth_credentials(platform: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Save OAuth client credentials (or direct token) safely without exposing secrets in responses."""
    plat = platform.lower().strip()
    if plat not in ("youtube", "instagram", "twitch", "tiktok"):
        return {"ok": False, "error": f"Unsupported platform: {plat}"}
    creds = load_credentials()
    entry = creds.setdefault(plat, {})

    if plat == "youtube":
        cid = str(payload.get("client_id", "")).strip()
        csec = str(payload.get("client_secret", "")).strip()
        tok = str(payload.get("access_token", "")).strip()
        rtok = str(payload.get("refresh_token", "")).strip()
        if cid:
            entry["client_id"] = cid
        if csec:
            entry["client_secret"] = csec
        if tok:
            entry["access_token"] = tok
            entry["enabled"] = True
        if rtok:
            entry["refresh_token"] = rtok
        if not ((entry.get("client_id") and entry.get("client_secret")) or entry.get("access_token")):
            return {"ok": False, "error": "Provide YouTube Client ID + Client Secret (or Access Token)."}
    elif plat == "instagram":
        aid = str(payload.get("app_id", "")).strip()
        asec = str(payload.get("app_secret", "")).strip()
        tok = str(payload.get("access_token", "")).strip()
        ig_uid = str(payload.get("instagram_account_id", "")).strip()
        if aid:
            entry["app_id"] = aid
        if asec:
            entry["app_secret"] = asec
        if tok:
            entry["access_token"] = tok
            entry["enabled"] = True
        if ig_uid:
            entry["instagram_account_id"] = ig_uid
        if not ((entry.get("app_id") and entry.get("app_secret")) or (entry.get("access_token") and entry.get("instagram_account_id"))):
            return {"ok": False, "error": "Provide Meta App ID + App Secret for OAuth, or Access Token + IG User ID."}
    elif plat == "twitch":
        cid = str(payload.get("client_id", "")).strip()
        csec = str(payload.get("client_secret", "")).strip()
        tok = str(payload.get("access_token", "")).strip()
        uname = str(payload.get("display_name", "")).strip()
        if cid:
            entry["client_id"] = cid
        if csec:
            entry["client_secret"] = csec
        if tok:
            entry["access_token"] = tok
            entry["enabled"] = True
        if uname:
            entry["display_name"] = uname
        if not ((entry.get("client_id") and entry.get("client_secret")) or entry.get("access_token")):
            return {"ok": False, "error": "Provide Twitch Client ID + Client Secret (or Access Token)."}
    elif plat == "tiktok":
        ckey = str(payload.get("client_key") or payload.get("client_id") or "").strip()
        csec = str(payload.get("client_secret", "")).strip()
        tok = str(payload.get("access_token", "")).strip()
        oid = str(payload.get("open_id", "")).strip()
        rtok = str(payload.get("refresh_token", "")).strip()
        if ckey:
            entry["client_key"] = ckey
        if csec:
            entry["client_secret"] = csec
        if tok:
            entry["access_token"] = tok
            entry["enabled"] = True
        if oid:
            entry["open_id"] = oid
        if rtok:
            entry["refresh_token"] = rtok
        if not ((entry.get("client_key") and entry.get("client_secret")) or entry.get("access_token")):
            return {"ok": False, "error": "Provide TikTok Client Key + Client Secret (or Access Token)."}

    save_credentials(creds)
    if entry.get("access_token") and plat == "twitch" and entry.get("client_id"):
        verify_twitch_account()
    elif entry.get("access_token") and plat == "instagram" and entry.get("instagram_account_id"):
        verify_instagram_account()
    elif entry.get("access_token") and plat == "youtube":
        verify_youtube_account()
    elif entry.get("access_token") and plat == "tiktok":
        verify_tiktok_account()
    accounts = list_social_accounts()
    return {"ok": True, "platform": plat, "account": accounts.get(plat, {})}


def _validate_video_file(video_path: str) -> tuple[Optional[Path], Optional[str], str]:
    v_path = Path(video_path)
    if not v_path.is_file():
        return None, f"Video file not found: {video_path}", "video/mp4"
    size = v_path.stat().st_size
    if size < 1024:
        return None, f"Video file is empty or corrupted ({size} bytes): {v_path.name}", "video/mp4"
    mime, _ = mimetypes.guess_type(str(v_path))
    if not mime or not mime.startswith("video/"):
        mime = "video/mp4"
    return v_path, None, mime


def publish_youtube_short(
    video_path: str,
    title: str,
    description: str = "",
    tags: Optional[List[str]] = None,
    privacy: str = "public",
    on_progress: Optional[Any] = None,
) -> Dict[str, Any]:
    """Upload a generated vertical Short to YouTube via YouTube Data API v3 Resumable Upload."""
    v_path, err, mime = _validate_video_file(video_path)
    if err or v_path is None:
        return {"ok": False, "platform": "youtube", "error": err}

    ref = refresh_youtube_token(force=False)
    if not ref.get("ok"):
        return {
            "ok": False,
            "platform": "youtube",
            "needs_auth": True,
            "studio_url": "https://studio.youtube.com/channel/upload?d=pt",
            "error": ref.get("error") or "YouTube account not connected. Connect YouTube OAuth in Connected Accounts first.",
        }
    token = ref["access_token"]

    clean_desc = (description or "").strip()
    if "#shorts" not in clean_desc.lower():
        clean_desc = f"{clean_desc}\n\n#Shorts".strip()

    metadata = {
        "snippet": {
            "title": (title or v_path.stem)[:100],
            "description": clean_desc[:5000],
            "tags": [str(t).lstrip("#") for t in (tags or ["Shorts", "ClipifyAI"]) if t][:30],
            "categoryId": "22",
        },
        "status": {
            "privacyStatus": privacy if privacy in {"public", "unlisted", "private"} else "private",
            "selfDeclaredMadeForKids": False,
        },
    }

    file_size = v_path.stat().st_size
    for attempt in range(2):
        try:
            if on_progress:
                on_progress(15, "Initiating YouTube resumable upload...")
            init_url = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status"
            req = urllib.request.Request(
                init_url,
                data=json.dumps(metadata).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json; charset=UTF-8",
                    "X-Upload-Content-Type": mime,
                    "X-Upload-Content-Length": str(file_size),
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                upload_url = resp.headers.get("Location")

            if not upload_url:
                return {"ok": False, "platform": "youtube", "error": "YouTube API did not return a resumable upload Location."}

            if on_progress:
                on_progress(45, "Uploading video binary to YouTube...")
            with open(v_path, "rb") as f:
                data_bytes = f.read()
            upload_req = urllib.request.Request(
                upload_url,
                data=data_bytes,
                headers={"Content-Type": mime, "Content-Length": str(file_size)},
                method="PUT",
            )
            with urllib.request.urlopen(upload_req, timeout=600) as upload_resp:
                res_data = json.loads(upload_resp.read().decode("utf-8"))
            video_id = res_data.get("id", "")
            if not video_id:
                return {"ok": False, "platform": "youtube", "error": "YouTube upload succeeded without returning a video_id."}
            if on_progress:
                on_progress(100, f"Published to YouTube: {video_id}")
            return {
                "ok": True,
                "platform": "youtube",
                "video_id": video_id,
                "url": f"https://www.youtube.com/shorts/{video_id}",
                "status": "published",
            }
        except urllib.error.HTTPError as exc:
            if exc.code == 401 and attempt == 0:
                ref2 = refresh_youtube_token(force=True)
                if ref2.get("ok"):
                    token = ref2["access_token"]
                    continue
            return {"ok": False, "platform": "youtube", "error": f"YouTube API error ({exc.code}): {_parse_http_error(exc)}"}
        except Exception as exc:
            return {"ok": False, "platform": "youtube", "error": f"YouTube upload error: {exc}"}

    return {"ok": False, "platform": "youtube", "error": "YouTube upload failed after token refresh."}


def _probe_media_info(video_path: Path) -> Dict[str, Any]:
    """Probe container/video/audio properties via ffprobe for Reels/TikTok compliance checks."""
    ffprobe = _find_ffprobe()
    cmd = [
        ffprobe, "-v", "error",
        "-show_entries", "format=duration,format_name:stream=codec_type,codec_name,pix_fmt,width,height,r_frame_rate,avg_frame_rate,sample_rate,channels",
        "-of", "json", str(video_path),
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if res.returncode != 0 or not res.stdout.strip():
            return {}
        data = json.loads(res.stdout)
        fmt = data.get("format") or {}
        streams = data.get("streams") or []
        v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
        a_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
        fps = 0.0
        rate_str = str(v_stream.get("avg_frame_rate") or v_stream.get("r_frame_rate") or "0/1")
        if "/" in rate_str:
            num, den = rate_str.split("/", 1)
            if float(den or 0) > 0:
                fps = float(num or 0) / float(den)
        else:
            fps = float(rate_str or 0)
        return {
            "duration": float(fmt.get("duration") or 0.0),
            "format_name": str(fmt.get("format_name") or ""),
            "v_codec": str(v_stream.get("codec_name") or ""),
            "pix_fmt": str(v_stream.get("pix_fmt") or ""),
            "width": int(v_stream.get("width") or 0),
            "height": int(v_stream.get("height") or 0),
            "fps": fps,
            "has_audio": bool(a_stream),
            "a_codec": str(a_stream.get("codec_name") or ""),
            "sample_rate": int(a_stream.get("sample_rate") or 0),
            "channels": int(a_stream.get("channels") or 0),
        }
    except Exception:
        return {}


def is_instagram_reels_compliant(info: Dict[str, Any]) -> bool:
    if not info:
        return False
    dur = float(info.get("duration") or 0.0)
    fps = float(info.get("fps") or 0.0)
    return (
        3.0 <= dur <= 90.0
        and info.get("v_codec") == "h264"
        and info.get("pix_fmt") == "yuv420p"
        and int(info.get("width") or 0) == 1080
        and int(info.get("height") or 0) == 1920
        and 29.5 <= fps <= 30.5
        and bool(info.get("has_audio"))
        and info.get("a_codec") == "aac"
        and int(info.get("sample_rate") or 0) in (44100, 48000)
        and int(info.get("channels") or 0) == 2
        and "mp4" in str(info.get("format_name") or "")
    )


def build_instagram_reels_ffmpeg_cmd(
    src_path: Path,
    dst_path: Path,
    has_audio: bool = True,
    max_duration: float = 90.0,
) -> List[str]:
    """Build strict Instagram Reels-compliant FFmpeg command."""
    ffmpeg = _find_ffmpeg()
    cmd: List[str] = [ffmpeg, "-y", "-i", str(src_path)]
    if not has_audio:
        cmd.extend(["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"])
    if max_duration > 0:
        cmd.extend(["-t", f"{max_duration:.2f}"])
    cmd.extend([
        "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30",
        "-c:v", "libx264",
        "-profile:v", "high",
        "-level:v", "4.1",
        "-pix_fmt", "yuv420p",
        "-r", "30",
        "-vsync", "cfr",
        "-g", "60",
        "-keyint_min", "60",
        "-sc_threshold", "0",
        "-flags", "+cgop",
        "-crf", "22",
        "-maxrate", "6M",
        "-bufsize", "12M",
        "-preset", "veryfast",
    ])
    if has_audio:
        cmd.extend(["-map", "0:v:0", "-map", "0:a:0"])
    else:
        cmd.extend(["-map", "0:v:0", "-map", "1:a:0", "-shortest"])
    cmd.extend([
        "-c:a", "aac",
        "-ar", "48000",
        "-ac", "2",
        "-b:a", "128k",
        "-movflags", "+faststart",
        str(dst_path),
    ])
    return cmd


def ensure_instagram_reels_compliant(
    video_path: Path,
    on_progress: Optional[Any] = None,
) -> Tuple[Path, Optional[Path], Optional[str]]:
    """Ensure MP4 satisfies Instagram Reels specs (1080x1920 H.264 CFR 30fps yuv420p closed GOP + AAC 48kHz stereo + faststart, 3-90s)."""
    info = _probe_media_info(video_path)
    dur = float(info.get("duration") or 0.0)
    if dur > 0 and dur < 3.0:
        return video_path, None, f"Instagram Reels requires duration between 3s and 90s (got {dur:.1f}s)."
    if is_instagram_reels_compliant(info):
        return video_path, None, None

    if on_progress:
        on_progress(10, "Encoding video for Instagram Reels compliance (1080x1920 H.264/AAC)...")
    tmp_dir = Path(tempfile.mkdtemp(prefix="clipify_ig_"))
    tmp_out = tmp_dir / f"{video_path.stem}_ig_reels.mp4"
    cmd = build_instagram_reels_ffmpeg_cmd(
        video_path,
        tmp_out,
        has_audio=bool(info.get("has_audio", True)),
        max_duration=90.0,
    )
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if res.returncode != 0 or not tmp_out.is_file() or tmp_out.stat().st_size < 4096:
            shutil.rmtree(tmp_dir, ignore_errors=True)
            tail = (res.stderr or "")[-400:]
            _log_api_error("instagram", "reels_transcode", tail)
            return video_path, None, f"Failed to encode Instagram Reels-compliant MP4: {tail}"
        return tmp_out, tmp_dir, None
    except Exception as exc:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        return video_path, None, f"Instagram Reels transcode error: {exc}"


def verify_public_media_url(media_url: str, timeout: int = 12) -> Tuple[bool, str]:
    """Verify a public Instagram media URL is reachable and serves video/mp4 Content-Type."""
    url = str(media_url or "").strip()
    if not url.lower().startswith("https://"):
        return False, "Instagram media_url must be a public HTTPS URL."
    for method, extra_headers in (("HEAD", {}), ("GET", {"Range": "bytes=0-0"})):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": "ClipifyAI/7.0", **extra_headers})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                status = int(getattr(resp, "status", 200))
                ctype = str(resp.headers.get("Content-Type") or "").lower()
                if status not in (200, 206):
                    return False, f"Media URL returned HTTP {status}."
                if "video/mp4" not in ctype:
                    return False, f"Media URL Content-Type must be video/mp4 (got '{ctype or 'missing'}')."
                return True, ""
        except urllib.error.HTTPError as exc:
            if method == "HEAD" and exc.code in (403, 405):
                continue
            return False, f"Media URL check failed (HTTP {exc.code}): {exc.reason}"
        except Exception as exc:
            if method == "HEAD":
                continue
            return False, f"Media URL unreachable: {exc}"
    return False, "Media URL verification failed."


def publish_instagram_reel(
    video_path: str,
    caption: str = "",
    share_to_feed: bool = True,
    on_progress: Optional[Any] = None,
    media_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Publish a Short as an Instagram Reel using Meta Graph API v21.0 with strict Reels encoding and polling."""
    v_path, err, _ = _validate_video_file(video_path)
    if err or v_path is None:
        return {"ok": False, "platform": "instagram", "error": err}

    creds = load_credentials().get("instagram", {})
    token = (creds.get("access_token") or os.getenv("INSTAGRAM_ACCESS_TOKEN", "")).strip()
    ig_user_id = (creds.get("instagram_account_id") or os.getenv("INSTAGRAM_ACCOUNT_ID", "")).strip()

    if not token or not ig_user_id:
        return {
            "ok": False,
            "platform": "instagram",
            "needs_auth": True,
            "error": "Instagram Professional account not connected. Connect Meta OAuth or configure Instagram Access Token & Business Account ID.",
        }

    tmp_dir: Optional[Path] = None
    upload_path = v_path
    try:
        create_url = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(ig_user_id)}/media"

        if media_url:
            if on_progress:
                on_progress(12, "Verifying public Instagram media URL & Content-Type...")
            ok_url, url_err = verify_public_media_url(media_url)
            if not ok_url:
                _log_api_error("instagram", "media_url_check", url_err)
                return {"ok": False, "platform": "instagram", "error": url_err}
            if on_progress:
                on_progress(25, "Creating Instagram Reels container from public URL...")
            payload = urllib.parse.urlencode({
                "media_type": "REELS",
                "video_url": media_url.strip(),
                "caption": (caption or "")[:2200],
                "share_to_feed": "true" if share_to_feed else "false",
                "access_token": token,
            }).encode("utf-8")
            req1 = urllib.request.Request(create_url, data=payload, method="POST")
            with urllib.request.urlopen(req1, timeout=30) as r1:
                c_data = json.loads(r1.read().decode("utf-8"))
            container_id = c_data.get("id")
            if not container_id:
                _log_api_error("instagram", "create_container_url", json.dumps(c_data)[:400])
                return {"ok": False, "platform": "instagram", "error": f"Instagram failed to create container: {c_data}"}
        else:
            upload_path, tmp_dir, enc_err = ensure_instagram_reels_compliant(v_path, on_progress=on_progress)
            if enc_err:
                return {"ok": False, "platform": "instagram", "error": enc_err}
            file_size = upload_path.stat().st_size

            # Step 1: Create Resumable Reels container
            if on_progress:
                on_progress(20, "Creating Instagram Reels upload container...")
            payload = urllib.parse.urlencode({
                "media_type": "REELS",
                "upload_type": "resumable",
                "caption": (caption or "")[:2200],
                "share_to_feed": "true" if share_to_feed else "false",
                "access_token": token,
            }).encode("utf-8")
            req1 = urllib.request.Request(create_url, data=payload, method="POST")
            with urllib.request.urlopen(req1, timeout=30) as r1:
                c_data = json.loads(r1.read().decode("utf-8"))
            container_id = c_data.get("id")
            upload_uri = c_data.get("uri") or f"https://rupload.facebook.com/ig-api-upload/v21.0/{container_id}"
            if not container_id:
                _log_api_error("instagram", "create_container", json.dumps(c_data)[:400])
                return {"ok": False, "platform": "instagram", "error": f"Instagram failed to create container: {c_data}"}

            # Step 2: Upload compliant video binary to rupload
            if on_progress:
                on_progress(50, "Uploading Reels-compliant MP4 to Meta rupload...")
            with open(upload_path, "rb") as f:
                video_bytes = f.read()
            req2 = urllib.request.Request(
                upload_uri,
                data=video_bytes,
                headers={
                    "Authorization": f"OAuth {token}",
                    "offset": "0",
                    "file_size": str(file_size),
                    "Content-Type": "application/octet-stream",
                },
                method="POST",
            )
            with urllib.request.urlopen(req2, timeout=600) as r2:
                up_res = json.loads(r2.read().decode("utf-8"))
            if not up_res.get("success", True):
                _log_api_error("instagram", "rupload", json.dumps(up_res)[:400])
                return {"ok": False, "platform": "instagram", "error": f"Instagram rupload rejected file: {up_res}"}

        # Step 3: Poll container status STRICTLY until FINISHED (never publish prematurely)
        if on_progress:
            on_progress(70, "Waiting for Instagram Reel processing to finish...")
        status_url = (
            f"https://graph.facebook.com/v21.0/{urllib.parse.quote(container_id)}"
            f"?fields=status_code,status&access_token={urllib.parse.quote(token)}"
        )
        finished = False
        last_status: Dict[str, Any] = {}
        transient_errs = 0
        for attempt in range(40):
            try:
                with urllib.request.urlopen(status_url, timeout=20) as sr:
                    st = json.loads(sr.read().decode("utf-8"))
                transient_errs = 0
                last_status = st
                sc = str(st.get("status_code") or "").upper()
                if sc == "FINISHED":
                    finished = True
                    break
                if sc in ("ERROR", "EXPIRED"):
                    _log_api_error("instagram", f"container_{sc}", json.dumps(st)[:500])
                    return {
                        "ok": False,
                        "platform": "instagram",
                        "container_id": container_id,
                        "error": f"Instagram couldn't process the media file ({sc}): {st.get('status') or st}",
                    }
            except urllib.error.HTTPError as poll_exc:
                transient_errs += 1
                detail = _parse_http_error(poll_exc)
                _log_api_error("instagram", f"poll HTTP {poll_exc.code}", detail)
                if poll_exc.code in (400, 401, 403) or transient_errs >= 4:
                    return {"ok": False, "platform": "instagram", "error": f"Instagram status poll failed ({poll_exc.code}): {detail}"}
            except Exception as poll_exc:
                transient_errs += 1
                if transient_errs >= 4:
                    return {"ok": False, "platform": "instagram", "error": f"Instagram status poll failed: {poll_exc}"}
            time.sleep(min(5.0, 2.0 + attempt * 0.15))

        if not finished:
            _log_api_error("instagram", "poll_timeout", json.dumps(last_status)[:400])
            return {
                "ok": False,
                "platform": "instagram",
                "container_id": container_id,
                "error": f"Instagram container did not reach FINISHED before timeout (last status: {last_status.get('status_code') or 'UNKNOWN'}).",
            }

        # Step 4: Publish container
        if on_progress:
            on_progress(90, "Publishing Instagram Reel...")
        pub_url = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(ig_user_id)}/media_publish"
        pub_payload = urllib.parse.urlencode({
            "creation_id": container_id,
            "access_token": token,
        }).encode("utf-8")
        req4 = urllib.request.Request(pub_url, data=pub_payload, method="POST")
        with urllib.request.urlopen(req4, timeout=30) as r4:
            pub_res = json.loads(r4.read().decode("utf-8"))
        media_id = pub_res.get("id", "")
        if not media_id:
            _log_api_error("instagram", "media_publish", json.dumps(pub_res)[:400])
            return {"ok": False, "platform": "instagram", "error": f"Instagram publish failed: {pub_res}"}

        permalink = ""
        try:
            perm_url = f"https://graph.facebook.com/v21.0/{urllib.parse.quote(media_id)}?fields=permalink&access_token={urllib.parse.quote(token)}"
            with urllib.request.urlopen(perm_url, timeout=15) as pr:
                permalink = json.loads(pr.read().decode("utf-8")).get("permalink", "")
        except Exception:
            pass

        if on_progress:
            on_progress(100, f"Published Instagram Reel: {media_id}")
        return {
            "ok": True,
            "platform": "instagram",
            "media_id": media_id,
            "container_id": container_id,
            "url": permalink,
            "permalink": permalink,
            "status": "published",
        }
    except urllib.error.HTTPError as exc:
        detail = _parse_http_error(exc)
        _log_api_error("instagram", f"HTTP {exc.code}", detail)
        return {"ok": False, "platform": "instagram", "error": f"Instagram Graph API error ({exc.code}): {detail}"}
    except Exception as exc:
        _log_api_error("instagram", "exception", str(exc))
        return {"ok": False, "platform": "instagram", "error": f"Instagram Reels publish error: {exc}"}
    finally:
        if tmp_dir:
            shutil.rmtree(tmp_dir, ignore_errors=True)


def _compute_tiktok_chunks(file_size: int) -> Tuple[int, int]:
    """Return (chunk_size, total_chunk_count) complying with TikTok Content Posting API v2."""
    min_chunk = 5 * 1024 * 1024      # 5 MB
    default_chunk = 10 * 1024 * 1024 # 10 MB
    max_single = 64 * 1024 * 1024    # 64 MB
    if file_size <= max_single:
        return file_size, 1
    chunk_size = default_chunk
    total_chunks = file_size // chunk_size
    if total_chunks < 1:
        return file_size, 1
    # Last chunk absorbs remainder (up to 128 MB per TikTok API spec)
    remainder = file_size - (total_chunks * chunk_size)
    if remainder > 0 and remainder < min_chunk:
        return chunk_size, total_chunks
    return chunk_size, max(1, (file_size + chunk_size - 1) // chunk_size)


def publish_tiktok_video(
    video_path: str,
    title: str = "",
    privacy_level: str = "PUBLIC_TO_EVERYONE",
    on_progress: Optional[Any] = None,
) -> Dict[str, Any]:
    """Publish a Short to TikTok via Content Posting API v2 (token refresh, chunked upload, status polling)."""
    v_path, err, _ = _validate_video_file(video_path)
    if err or v_path is None:
        return {"ok": False, "platform": "tiktok", "status": "failed", "error": err}

    ref = refresh_tiktok_token(force=False)
    if not ref.get("ok"):
        return {
            "ok": False,
            "platform": "tiktok",
            "status": "failed",
            "needs_auth": True,
            "tiktok_upload_url": "https://www.tiktok.com/upload?lang=en",
            "error": ref.get("error") or "TikTok account not connected. Connect TikTok OAuth in Connected Accounts first.",
        }
    token = ref["access_token"]
    file_size = v_path.stat().st_size
    chunk_size, total_chunks = _compute_tiktok_chunks(file_size)

    for attempt in range(2):
        try:
            # Optional creator_info query to validate allowed privacy levels
            selected_privacy = privacy_level or "PUBLIC_TO_EVERYONE"
            try:
                ci_req = urllib.request.Request(
                    "https://open.tiktokapis.com/v2/post/publish/creator_info/query/",
                    data=b"{}",
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(ci_req, timeout=15) as cir:
                    ci_data = json.loads(cir.read().decode("utf-8"))
                options = ((ci_data.get("data") or {}).get("privacy_level_options")) or []
                if options and selected_privacy not in options:
                    selected_privacy = options[0]
            except urllib.error.HTTPError as ci_exc:
                _log_api_error("tiktok", f"creator_info HTTP {ci_exc.code}", _parse_http_error(ci_exc))
            except Exception as ci_exc:
                _log_api_error("tiktok", "creator_info", str(ci_exc))

            # Step 1: Initialize Direct Post video upload
            if on_progress:
                on_progress(15, "Initializing TikTok Content Posting API upload...")
            init_payload = {
                "post_info": {
                    "title": (title or v_path.stem)[:2200],
                    "privacy_level": selected_privacy,
                    "disable_duet": False,
                    "disable_comment": False,
                    "disable_stitch": False,
                },
                "source_info": {
                    "source": "FILE_UPLOAD",
                    "video_size": file_size,
                    "chunk_size": chunk_size,
                    "total_chunk_count": total_chunks,
                },
            }
            init_req = urllib.request.Request(
                "https://open.tiktokapis.com/v2/post/publish/video/init/",
                data=json.dumps(init_payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json; charset=UTF-8",
                },
                method="POST",
            )
            with urllib.request.urlopen(init_req, timeout=30) as ir:
                init_res = json.loads(ir.read().decode("utf-8"))

            err_obj = init_res.get("error") or {}
            if err_obj.get("code") and str(err_obj.get("code")).lower() != "ok":
                detail = f"code={err_obj.get('code')} | {err_obj.get('message', '')} | log_id={err_obj.get('log_id', '')}"
                _log_api_error("tiktok", "video_init", detail)
                return {"ok": False, "platform": "tiktok", "status": "failed", "error": f"TikTok init error: {detail}"}

            init_data = init_res.get("data") or {}
            publish_id = str(init_data.get("publish_id") or "").strip()
            upload_url = str(init_data.get("upload_url") or "").strip()
            if not publish_id or not upload_url:
                detail = json.dumps(init_res)[:500]
                _log_api_error("tiktok", "video_init_missing_fields", detail)
                return {"ok": False, "platform": "tiktok", "status": "failed", "error": f"TikTok init missing publish_id/upload_url: {detail}"}

            # Step 2: Upload video chunk(s) with Content-Range
            with open(v_path, "rb") as f:
                for idx in range(total_chunks):
                    start = idx * chunk_size
                    if idx == total_chunks - 1:
                        data = f.read()
                    else:
                        data = f.read(chunk_size)
                    end = start + len(data) - 1
                    pct = 20 + int(((idx + 1) / max(1, total_chunks)) * 45)
                    if on_progress:
                        on_progress(pct, f"Uploading TikTok chunk {idx + 1}/{total_chunks}...")
                    put_req = urllib.request.Request(
                        upload_url,
                        data=data,
                        headers={
                            "Content-Type": "video/mp4",
                            "Content-Length": str(len(data)),
                            "Content-Range": f"bytes {start}-{end}/{file_size}",
                        },
                        method="PUT",
                    )
                    with urllib.request.urlopen(put_req, timeout=300) as pr:
                        code = int(getattr(pr, "status", 200))
                        if code not in (200, 201, 204, 206):
                            body = pr.read().decode("utf-8", errors="replace")[:400]
                            _log_api_error("tiktok", f"chunk_{idx+1}_status_{code}", body)
                            return {"ok": False, "platform": "tiktok", "status": "failed", "error": f"TikTok chunk upload failed ({code}): {body}"}

            # Step 3: Poll publish status until PUBLISH_COMPLETE / SEND_TO_USER_INBOX / FAILED
            if on_progress:
                on_progress(75, "Polling TikTok publish status...")
            status_url = "https://open.tiktokapis.com/v2/post/publish/status/fetch/"
            last_status = "PROCESSING_UPLOAD"
            last_payload: Dict[str, Any] = {}
            for poll_i in range(30):
                st_req = urllib.request.Request(
                    status_url,
                    data=json.dumps({"publish_id": publish_id}).encode("utf-8"),
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json; charset=UTF-8",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(st_req, timeout=20) as sr:
                    st_res = json.loads(sr.read().decode("utf-8"))
                last_payload = st_res
                st_err = st_res.get("error") or {}
                if st_err.get("code") and str(st_err.get("code")).lower() != "ok":
                    detail = f"code={st_err.get('code')} | {st_err.get('message', '')} | log_id={st_err.get('log_id', '')}"
                    _log_api_error("tiktok", "status_fetch", detail)
                    return {"ok": False, "platform": "tiktok", "status": "failed", "publish_id": publish_id, "error": f"TikTok status error: {detail}"}
                st_data = st_res.get("data") or {}
                last_status = str(st_data.get("status") or "").upper()
                if last_status in ("PUBLISH_COMPLETE", "SEND_TO_USER_INBOX"):
                    pub_ids = st_data.get("publicaly_available_post_id") or st_data.get("publicly_available_post_id") or []
                    post_id = str(pub_ids[0]) if pub_ids else ""
                    if on_progress:
                        on_progress(100, f"TikTok publish completed ({last_status}).")
                    return {
                        "ok": True,
                        "platform": "tiktok",
                        "status": "published",
                        "publish_state": last_status,
                        "publish_id": publish_id,
                        "post_id": post_id,
                        "url": f"https://www.tiktok.com/@me/video/{post_id}" if post_id else "",
                    }
                if last_status == "FAILED":
                    reason = st_data.get("fail_reason") or json.dumps(st_data)[:400]
                    _log_api_error("tiktok", "publish_failed", str(reason))
                    return {"ok": False, "platform": "tiktok", "status": "failed", "publish_id": publish_id, "error": f"TikTok publish failed: {reason}"}
                time.sleep(min(5.0, 2.0 + poll_i * 0.15))

            _log_api_error("tiktok", "poll_timeout", json.dumps(last_payload)[:400])
            return {
                "ok": False,
                "platform": "tiktok",
                "status": "pending",
                "publish_id": publish_id,
                "error": f"TikTok processing still '{last_status}' after polling timeout (publish_id={publish_id}).",
            }
        except urllib.error.HTTPError as exc:
            if exc.code == 401 and attempt == 0:
                ref2 = refresh_tiktok_token(force=True)
                if ref2.get("ok"):
                    token = ref2["access_token"]
                    continue
            detail = _parse_http_error(exc)
            _log_api_error("tiktok", f"HTTP {exc.code}", detail)
            return {"ok": False, "platform": "tiktok", "status": "failed", "error": f"TikTok API error ({exc.code}): {detail}"}
        except Exception as exc:
            _log_api_error("tiktok", "exception", str(exc))
            return {"ok": False, "platform": "tiktok", "status": "failed", "error": f"TikTok upload error: {exc}"}

    return {"ok": False, "platform": "tiktok", "status": "failed", "error": "TikTok upload failed after token refresh."}


def export_social_package(video_path: str, metadata_path: Optional[str] = None,
                          target_dir: Optional[str] = None,
                          title: Optional[str] = None,
                          description: Optional[str] = None,
                          output_dir: Optional[str] = None) -> Dict[str, Any]:
    """Generate a clean, self-contained social media publishing bundle."""
    v_path = Path(video_path)
    if not v_path.is_file():
        return {"ok": False, "error": f"Video file not found: {video_path}"}

    out_dir_path = target_dir or output_dir
    out_folder = Path(out_dir_path) if out_dir_path else v_path.parent / "social_export"
    out_folder.mkdir(parents=True, exist_ok=True)

    dest_video = out_folder / v_path.name
    if not dest_video.exists():
        import shutil
        shutil.copy2(v_path, dest_video)

    # Read or build metadata
    meta = {}
    if metadata_path and os.path.isfile(metadata_path):
        try:
            with open(metadata_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
        except Exception:
            pass

    resolved_title = title or meta.get("title", v_path.stem.replace("_", " ").title())
    resolved_desc = description or meta.get("description", "Created with Clipify AI")
    tags = meta.get("tags", ["#Shorts", "#AI", "#Viral"])

    # Write social share summary text file
    txt_path = out_folder / f"{v_path.stem}_social_copy.txt"
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write(f"TITLE:\n{resolved_title}\n\n")
        f.write(f"DESCRIPTION:\n{resolved_desc}\n\n")
        f.write(f"HASHTAGS:\n{' '.join(t if t.startswith('#') else f'#{t}' for t in tags)}\n\n")
        f.write(f"VIDEO FILE:\n{dest_video.name}\n")

    return {
        "ok": True,
        "export_directory": str(out_folder.resolve()),
        "video_file": str(dest_video.resolve()),
        "copy_file": str(txt_path.resolve()),
        "title": resolved_title,
        "description": resolved_desc,
        "tags": tags
    }


# --- MCP Protocol Server loop (stdio) ---

MCP_TOOLS = [
    {
        "name": "list_social_accounts",
        "description": "Lists configured social accounts (YouTube Shorts, Instagram Reels, TikTok) and authentication status.",
        "inputSchema": {
            "type": "object",
            "properties": {}
        }
    },
    {
        "name": "publish_youtube_short",
        "description": "Publishes a generated Short to YouTube Shorts via YouTube Data API v3 with title, description, and tags.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "video_path": {"type": "string", "description": "Absolute path to the rendered 9:16 vertical Short."},
                "title": {"type": "string", "description": "Short title (under 100 characters)."},
                "description": {"type": "string", "description": "Description including hashtags."},
                "tags": {"type": "array", "items": {"type": "string"}, "description": "List of tags/keywords."},
                "privacy": {"type": "string", "enum": ["public", "unlisted", "private"], "default": "public"}
            },
            "required": ["video_path", "title"]
        }
    },
    {
        "name": "publish_instagram_reel",
        "description": "Publishes a vertical Short as an Instagram Reel via Instagram Graph API.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "video_path": {"type": "string", "description": "Absolute path to the MP4 video."},
                "caption": {"type": "string", "description": "Caption text with hashtags."},
                "share_to_feed": {"type": "boolean", "default": True}
            },
            "required": ["video_path"]
        }
    },
    {
        "name": "publish_tiktok_video",
        "description": "Publishes a vertical Short to TikTok via TikTok Content Posting API.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "video_path": {"type": "string", "description": "Absolute path to the video."},
                "title": {"type": "string", "description": "Video title and hashtags."},
                "privacy_level": {"type": "string", "default": "PUBLIC_TO_EVERYONE"}
            },
            "required": ["video_path"]
        }
    },
    {
        "name": "export_social_package",
        "description": "Generates a complete ready-to-upload social package including video, text copy, and metadata.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "video_path": {"type": "string", "description": "Absolute path to the video file."},
                "metadata_path": {"type": "string", "description": "Optional path to short_XX.json metadata file."},
                "target_dir": {"type": "string", "description": "Optional export folder path."}
            },
            "required": ["video_path"]
        }
    }
]


def handle_mcp_request(req: Dict[str, Any]) -> Dict[str, Any]:
    method = req.get("method")
    req_id = req.get("id")

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "clipify-social-publisher", "version": "1.5.0"}
            }
        }
    elif method == "tools/list":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {"tools": MCP_TOOLS}
        }
    elif method == "tools/call":
        params = req.get("params", {})
        tool_name = params.get("name")
        args = params.get("arguments", {})

        try:
            if tool_name == "list_social_accounts":
                res = list_social_accounts()
            elif tool_name == "publish_youtube_short":
                res = publish_youtube_short(**args)
            elif tool_name == "publish_instagram_reel":
                res = publish_instagram_reel(**args)
            elif tool_name == "publish_tiktok_video":
                res = publish_tiktok_video(**args)
            elif tool_name == "export_social_package":
                res = export_social_package(**args)
            else:
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "error": {"code": -32601, "message": f"Tool '{tool_name}' not found"}
                }
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"content": [{"type": "text", "text": json.dumps(res, indent=2)}]}
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32000, "message": str(exc)}
            }
    else:
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Method '{method}' not found"}
        }


def run_stdio_server():
    """Run JSON-RPC stdio server for MCP clients."""
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = handle_mcp_request(req)
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
        except Exception as exc:
            err_resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
            sys.stdout.write(json.dumps(err_resp) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--server":
        run_stdio_server()
    else:
        # CLI diagnostic output
        accounts = list_social_accounts()
        print(json.dumps({"status": "ready", "tools": [t["name"] for t in MCP_TOOLS], "accounts": accounts}, indent=2))
