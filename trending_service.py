"""
trending_service.py - Real-time discovery for Trending Videos and Live Streams across YouTube, Twitch & Kick.
No hardcoded fake videos, no invented metrics, supports category/region/language/min_views filtering & pagination.
"""
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

logger = logging.getLogger("clipify.trending")

# Short-lived in-memory cache (TTL seconds) keyed by normalized query parameters
_CACHE: Dict[str, Dict[str, Any]] = {}
CACHE_TTL = 90

CATEGORY_QUERIES = {
    "all": "",
    "gta 5": "GTA 5 gameplay",
    "gta rp": "GTA RP FiveM NoPixel",
    "gaming": "gaming highlights",
    "minecraft": "Minecraft",
    "fortnite": "Fortnite",
    "valorant": "Valorant",
    "counter-strike": "Counter-Strike 2 CS2",
    "pubg": "PUBG",
    "podcasts": "podcast full episode",
    "interviews": "interview conversation",
    "comedy": "comedy standup",
    "reaction videos": "reaction",
    "educational content": "educational documentary",
    "technology": "tech review AI",
    "news": "breaking news",
    "sports": "sports highlights",
    "entertainment": "entertainment",
    "music and creators": "music creator session",
}


def format_count(n: Any) -> Optional[str]:
    """Format a real numeric engagement count without inventing missing numbers."""
    if n is None or n == "":
        return None
    try:
        val = int(n)
        if val < 0:
            return None
        if val >= 1_000_000:
            return f"{val / 1_000_000:.1f}M"
        if val >= 1_000:
            return f"{val / 1_000:.1f}K"
        return str(val)
    except Exception:
        return None


def _iso_from_yt_entry(e: Dict[str, Any]) -> Optional[str]:
    ts = e.get("timestamp") or e.get("release_timestamp")
    if ts:
        try:
            return datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
        except Exception:
            pass
    ud = str(e.get("upload_date") or "").strip()
    if len(ud) == 8 and ud.isdigit():
        return f"{ud[:4]}-{ud[4:6]}-{ud[6:8]}"
    return None


def _build_search_terms(query: str, categories: List[str]) -> str:
    parts = []
    if query.strip():
        parts.append(query.strip())
    for cat in categories:
        c = cat.strip().lower()
        if not c or c in ("all", "all categories"):
            continue
        mapped = CATEGORY_QUERIES.get(c, cat.strip())
        if mapped and mapped.lower() not in " ".join(parts).lower():
            parts.append(mapped)
    return " ".join(parts).strip()


def _dedupe_items(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    out = []
    for item in items:
        key = item.get("id") or item.get("url")
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(item)
    return out


def get_youtube_trending(
    query: str = "",
    force_refresh: bool = False,
    categories: Optional[List[str]] = None,
    region: str = "US",
    language: str = "",
    min_views: int = 0,
    page: int = 1,
) -> Dict[str, Any]:
    cats = categories or []
    region = (region or "US").upper().strip()
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"yt|{search_term.lower()}|{region}|{language.lower()}|{min_views}|{page}"
    now = time.time()
    if not force_refresh and cache_key in _CACHE and (now - _CACHE[cache_key]["ts"]) < CACHE_TTL:
        cached_res = dict(_CACHE[cache_key]["data"])
        cached_res["cached"] = True
        return cached_res

    live_streams: List[Dict[str, Any]] = []
    gameplay_videos: List[Dict[str, Any]] = []
    errors: List[str] = []

    try:
        import yt_dlp
        from concurrent.futures import ThreadPoolExecutor

        ydl_opts: Dict[str, Any] = {
            "quiet": True,
            "extract_flat": True,
            "skip_download": True,
            "no_warnings": True,
            "socket_timeout": 8,
            "ignoreerrors": True,
        }
        if region and region != "ALL" and len(region) == 2:
            ydl_opts["geo_bypass_country"] = region

        page_count = 12 * page
        start_idx = 12 * (page - 1)

        def _fetch_live() -> List[Dict[str, Any]]:
            items: List[Dict[str, Any]] = []
            try:
                q_str = f"{search_term} live stream" if search_term else "live stream gaming"
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    res = ydl.extract_info(f"ytsearch{page_count}:{q_str}", download=False)
                entries = (res or {}).get("entries") or []
                for e in entries[start_idx:]:
                    if not e:
                        continue
                    live_status = str(e.get("live_status") or "").lower()
                    if live_status in ("was_live", "is_upcoming", "not_live", "post_live"):
                        continue
                    if e.get("duration") is not None and live_status != "is_live":
                        continue
                    vid_id = str(e.get("id") or "").strip()
                    if not vid_id:
                        continue
                    vc = e.get("view_count")
                    if min_views and isinstance(vc, (int, float)) and vc < min_views:
                        continue
                    raw_url = str(e.get("url") or "")
                    url = raw_url if "youtube.com" in raw_url else f"https://www.youtube.com/watch?v={vid_id}"
                    thumb = str(e.get("thumbnail") or f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg")
                    items.append({
                        "id": vid_id,
                        "title": str(e.get("title") or ""),
                        "channel": str(e.get("uploader") or e.get("channel") or ""),
                        "viewers": format_count(vc),
                        "view_count": vc if isinstance(vc, (int, float)) else None,
                        "thumbnail": thumb,
                        "url": url,
                        "is_live": True,
                        "published_at": _iso_from_yt_entry(e),
                        "category": cats[0] if cats else "Live Stream",
                        "license": e.get("license"),
                        "platform": "youtube",
                    })
            except Exception as ex:
                errors.append(f"YouTube live fetch failed: {ex}")
            return _dedupe_items(items)

        def _fetch_videos() -> List[Dict[str, Any]]:
            items: List[Dict[str, Any]] = []
            try:
                q_str = search_term if search_term else "trending today"
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    res = ydl.extract_info(f"ytsearch{page_count}:{q_str}", download=False)
                entries = (res or {}).get("entries") or []
                for e in entries[start_idx:]:
                    if not e:
                        continue
                    if str(e.get("live_status") or "").lower() == "is_live":
                        continue
                    vid_id = str(e.get("id") or "").strip()
                    if not vid_id:
                        continue
                    vc = e.get("view_count")
                    if min_views and isinstance(vc, (int, float)) and vc < min_views:
                        continue
                    dur_sec = e.get("duration")
                    duration_str = f"{int(dur_sec)//60}:{int(dur_sec)%60:02d}" if isinstance(dur_sec, (int, float)) and dur_sec > 0 else None
                    raw_url = str(e.get("url") or "")
                    url = raw_url if "youtube.com" in raw_url else f"https://www.youtube.com/watch?v={vid_id}"
                    thumb = str(e.get("thumbnail") or f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg")
                    items.append({
                        "id": vid_id,
                        "title": str(e.get("title") or ""),
                        "channel": str(e.get("uploader") or e.get("channel") or ""),
                        "duration": duration_str,
                        "duration_seconds": int(dur_sec) if isinstance(dur_sec, (int, float)) else None,
                        "views": format_count(vc),
                        "view_count": vc if isinstance(vc, (int, float)) else None,
                        "thumbnail": thumb,
                        "url": url,
                        "is_live": False,
                        "published_at": _iso_from_yt_entry(e),
                        "category": cats[0] if cats else (search_term or "Trending"),
                        "license": e.get("license"),
                        "platform": "youtube",
                    })
            except Exception as ex:
                errors.append(f"YouTube video fetch failed: {ex}")
            return _dedupe_items(items)

        with ThreadPoolExecutor(max_workers=2) as executor:
            f_live = executor.submit(_fetch_live)
            f_videos = executor.submit(_fetch_videos)
            live_streams = f_live.result(timeout=12)
            gameplay_videos = f_videos.result(timeout=12)
    except Exception as ex:
        errors.append(f"YouTube discovery error: {ex}")
        logger.warning("YouTube discovery error: %s", ex)

    now_iso = datetime.now(timezone.utc).isoformat()
    result = {
        "ok": len(errors) == 0 or bool(live_streams or gameplay_videos),
        "platform": "youtube",
        "query": search_term,
        "region": region,
        "page": page,
        "next_page": page + 1 if (len(live_streams) >= 6 or len(gameplay_videos) >= 6) else None,
        "cached": False,
        "last_updated": now_iso,
        "error": "; ".join(errors) if errors else None,
        "live_streams": live_streams,
        "gameplay_videos": gameplay_videos,
    }
    if result["ok"]:
        _CACHE[cache_key] = {"data": result, "ts": now}
    return result


def get_twitch_trending(
    query: str = "",
    force_refresh: bool = False,
    categories: Optional[List[str]] = None,
    region: str = "",
    language: str = "",
    min_views: int = 0,
    page: int = 1,
) -> Dict[str, Any]:
    cats = categories or []
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"twitch|{search_term.lower()}|{language.lower()}|{min_views}|{page}"
    now = time.time()
    if not force_refresh and cache_key in _CACHE and (now - _CACHE[cache_key]["ts"]) < CACHE_TTL:
        cached_res = dict(_CACHE[cache_key]["data"])
        cached_res["cached"] = True
        return cached_res

    live_streams: List[Dict[str, Any]] = []
    err_msg: Optional[str] = None
    try:
        fetch_count = min(60, 24 * page)
        query_str = f"""
        query {{
          streams(first: {fetch_count}, options: {{sort: VIEWER_COUNT}}) {{
            edges {{
              node {{
                id
                title
                viewersCount
                createdAt
                language
                previewImageURL(width: 440, height: 248)
                broadcaster {{
                  login
                  displayName
                  profileImageURL(width: 70)
                  broadcastSettings {{
                    game {{
                      name
                    }}
                  }}
                }}
              }}
            }}
          }}
        }}
        """
        req = urllib.request.Request(
            "https://gql.twitch.tv/gql",
            data=json.dumps({"query": query_str}).encode("utf-8"),
            headers={
                "Client-ID": "kimne78kx3ncx6brgo4mv6wki5h1ko",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            res = json.loads(r.read().decode("utf-8"))
        edges = res.get("data", {}).get("streams", {}).get("edges", [])
        q_tokens = [t for t in search_term.lower().split() if t]
        lang_filter = (language or "").strip().lower()
        start_idx = 24 * (page - 1)

        for edge in edges[start_idx:]:
            node = edge.get("node") or {}
            b = node.get("broadcaster") or {}
            login = b.get("login") or ""
            disp = b.get("displayName") or login
            title = node.get("title") or ""
            game = ((b.get("broadcastSettings") or {}).get("game") or {}).get("name") or "Live"
            viewers = node.get("viewersCount")
            stream_lang = (node.get("language") or "").lower()

            if lang_filter and stream_lang and lang_filter != stream_lang:
                continue
            if min_views and isinstance(viewers, (int, float)) and viewers < min_views:
                continue
            if q_tokens:
                hay = f"{title} {disp} {game}".lower()
                if not any(tok in hay for tok in q_tokens):
                    continue

            thumb = node.get("previewImageURL") or f"https://static-cdn.jtvnw.net/previews-ttv/live_user_{login}-440x248.jpg"
            live_streams.append({
                "id": node.get("id") or login,
                "title": title,
                "channel": disp,
                "game": game,
                "category": game,
                "viewers": format_count(viewers),
                "view_count": viewers if isinstance(viewers, (int, float)) else None,
                "thumbnail": thumb,
                "avatar": b.get("profileImageURL"),
                "url": f"https://twitch.tv/{login}",
                "is_live": True,
                "published_at": node.get("createdAt"),
                "language": stream_lang or None,
                "platform": "twitch",
            })
        live_streams = _dedupe_items(live_streams)
    except Exception as ex:
        err_msg = f"Twitch live discovery failed: {ex}"
        logger.warning(err_msg)

    now_iso = datetime.now(timezone.utc).isoformat()
    result = {
        "ok": err_msg is None,
        "platform": "twitch",
        "query": search_term,
        "page": page,
        "next_page": page + 1 if len(live_streams) >= 12 and page < 3 else None,
        "cached": False,
        "last_updated": now_iso,
        "error": err_msg,
        "live_streams": live_streams,
        "gameplay_videos": [],
    }
    if result["ok"]:
        _CACHE[cache_key] = {"data": result, "ts": now}
    return result


def get_kick_trending(
    query: str = "",
    force_refresh: bool = False,
    categories: Optional[List[str]] = None,
    region: str = "",
    language: str = "",
    min_views: int = 0,
    page: int = 1,
) -> Dict[str, Any]:
    cats = categories or []
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"kick|{search_term.lower()}|{language.lower()}|{min_views}|{page}"
    now = time.time()
    if not force_refresh and cache_key in _CACHE and (now - _CACHE[cache_key]["ts"]) < CACHE_TTL:
        cached_res = dict(_CACHE[cache_key]["data"])
        cached_res["cached"] = True
        return cached_res

    live_streams: List[Dict[str, Any]] = []
    err_msg: Optional[str] = None
    try:
        lang_code = (language or "en").lower()[:2] or "en"
        url = f"https://kick.com/stream/featured-livestreams/{urllib.parse.quote(lang_code)}?page={page}"
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            data = json.loads(r.read().decode("utf-8"))
        items = data.get("data", [])
        q_tokens = [t for t in search_term.lower().split() if t]
        for item in items:
            channel = item.get("channel") or {}
            slug = channel.get("slug") or ""
            username = channel.get("username") or slug
            title = item.get("session_title") or ""
            categories_list = item.get("categories") or []
            game = categories_list[0].get("name") if categories_list else "Live"
            viewers = item.get("viewer_count") or item.get("viewers") or channel.get("viewers_count")

            if min_views and isinstance(viewers, (int, float)) and viewers < min_views:
                continue
            if q_tokens:
                hay = f"{title} {username} {game}".lower()
                if not any(tok in hay for tok in q_tokens):
                    continue

            thumb_data = item.get("thumbnail") or {}
            thumb_url = thumb_data.get("url") if isinstance(thumb_data, dict) else None
            if not thumb_url and isinstance(thumb_data, dict) and "srcset" in thumb_data:
                parts = thumb_data["srcset"].split(",")
                if parts:
                    thumb_url = parts[0].strip().split(" ")[0]
            user = channel.get("user") or {}
            live_streams.append({
                "id": str(item.get("id") or slug),
                "title": title,
                "channel": username,
                "game": game,
                "category": game,
                "viewers": format_count(viewers),
                "view_count": viewers if isinstance(viewers, (int, float)) else None,
                "thumbnail": thumb_url,
                "avatar": user.get("profile_pic"),
                "url": f"https://kick.com/{slug}",
                "is_live": True,
                "published_at": item.get("created_at"),
                "platform": "kick",
            })
        live_streams = _dedupe_items(live_streams)
    except Exception as ex:
        err_msg = f"Kick live discovery failed: {ex}"
        logger.warning(err_msg)

    now_iso = datetime.now(timezone.utc).isoformat()
    result = {
        "ok": err_msg is None,
        "platform": "kick",
        "query": search_term,
        "page": page,
        "next_page": page + 1 if len(live_streams) >= 12 else None,
        "cached": False,
        "last_updated": now_iso,
        "error": err_msg,
        "live_streams": live_streams,
        "gameplay_videos": [],
    }
    if result["ok"]:
        _CACHE[cache_key] = {"data": result, "ts": now}
    return result
