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


REGION_META: Dict[str, Dict[str, str]] = {
    "US": {"gl": "US", "hl": "en", "geo": "US", "label": "USA", "lang": "en", "live_q": "live stream USA gaming", "vid_q": "trending today USA"},
    "GB": {"gl": "GB", "hl": "en", "geo": "GB", "label": "UK", "lang": "en", "live_q": "UK live stream BBC Sky gaming", "vid_q": "trending UK today"},
    "IN": {"gl": "IN", "hl": "en", "geo": "IN", "label": "India", "lang": "en", "live_q": "India live stream gaming", "vid_q": "trending India today"},
    "CA": {"gl": "CA", "hl": "en", "geo": "CA", "label": "Canada", "lang": "en", "live_q": "Canada live stream gaming", "vid_q": "trending Canada today"},
    "DE": {"gl": "DE", "hl": "de", "geo": "DE", "label": "Germany", "lang": "de", "live_q": "Deutschland livestream tagesschau", "vid_q": "Deutschland trends heute"},
    "JP": {"gl": "JP", "hl": "ja", "geo": "JP", "label": "Japan", "lang": "ja", "live_q": "日本 ライブ配信 ゲーム", "vid_q": "日本 トレンド 今日"},
    "BR": {"gl": "BR", "hl": "pt", "geo": "BR", "label": "Brazil", "lang": "pt", "live_q": "Brasil ao vivo noticias", "vid_q": "em alta Brasil hoje"},
    "ALL": {"gl": "US", "hl": "en", "geo": "", "label": "Global", "lang": "en", "live_q": "worldwide live stream gaming", "vid_q": "top viral videos 2026"},
}

_TRENDS_RSS_CACHE: Dict[str, Dict[str, Any]] = {}
_TRENDS_RSS_TTL = 600


def _normalize_region(region: str) -> str:
    r = (region or "US").upper().strip()
    if r == "UK":
        return "GB"
    if r in REGION_META:
        return r
    return r if len(r) == 2 and r.isalpha() else "US"


def _fetch_google_trends_topics(geo: str, limit: int = 6) -> List[str]:
    """Fetch real-time country-specific trending topics from Google Trends RSS."""
    if not geo or len(geo) != 2:
        return []
    now = time.time()
    cached = _TRENDS_RSS_CACHE.get(geo)
    if cached and (now - cached["ts"]) < _TRENDS_RSS_TTL:
        return list(cached["topics"][:limit])
    topics: List[str] = []
    try:
        import xml.etree.ElementTree as ET
        req = urllib.request.Request(
            f"https://trends.google.com/trending/rss?geo={urllib.parse.quote(geo)}",
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
        )
        with urllib.request.urlopen(req, timeout=6) as resp:
            xml_txt = resp.read().decode("utf-8", errors="replace")
        root = ET.fromstring(xml_txt)
        for item in root.findall(".//item"):
            t = (item.findtext("title") or "").strip()
            if t and t not in topics:
                topics.append(t)
            if len(topics) >= 12:
                break
        if topics:
            _TRENDS_RSS_CACHE[geo] = {"topics": topics, "ts": now}
    except Exception as ex:
        logger.debug("Google Trends RSS unavailable for %s: %s", geo, ex)
    return topics[:limit]


def _parse_view_count_text(txt: str) -> Optional[int]:
    if not txt:
        return None
    import re
    clean = txt.lower().replace(",", "").replace(" ", "").replace("\u00a0", "")
    m = re.search(r"(\d+(?:\.\d+)?)(k|m|b|万|億)?", clean)
    if not m:
        return None
    val = float(m.group(1))
    suf = m.group(2) or ""
    if suf == "k":
        val *= 1_000
    elif suf == "m":
        val *= 1_000_000
    elif suf == "b":
        val *= 1_000_000_000
    elif suf == "万":
        val *= 10_000
    elif suf == "億":
        val *= 100_000_000
    return int(val)


def _parse_duration_seconds(dur: str) -> Optional[int]:
    if not dur or ":" not in dur:
        return None
    parts = [p for p in dur.strip().split(":") if p.isdigit()]
    if not parts:
        return None
    total = 0
    for p in parts:
        total = total * 60 + int(p)
    return total


def _yt_innertube_search(
    query: str,
    gl: str,
    hl: str,
    live_only: bool = False,
    limit: int = 12,
    min_views: int = 0,
    category_label: str = "Trending",
) -> List[Dict[str, Any]]:
    """Query YouTube Innertube search API with explicit regional gl/hl context (no IP lock!)."""
    body: Dict[str, Any] = {
        "context": {
            "client": {
                "clientName": "WEB",
                "clientVersion": "2.20250101.00.00",
                "gl": gl or "US",
                "hl": hl or "en",
            }
        },
        "query": query,
    }
    if live_only:
        # YouTube filter param: live streams only
        body["params"] = "EgJAAQ%3D%3D"
    req = urllib.request.Request(
        "https://www.youtube.com/youtubei/v1/search?prettyPrint=false",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept-Language": f"{hl}-{gl},{hl};q=0.9,en;q=0.5",
        },
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="replace"))

    items: List[Dict[str, Any]] = []

    def _read_txt(node: Any) -> str:
        if not isinstance(node, dict):
            return ""
        if node.get("simpleText"):
            return str(node["simpleText"])
        runs = node.get("runs")
        if isinstance(runs, list):
            return "".join(str(r.get("text", "")) for r in runs if isinstance(r, dict))
        return ""

    def _walk(obj: Any) -> None:
        if len(items) >= limit:
            return
        if isinstance(obj, dict):
            vr = obj.get("videoRenderer")
            if isinstance(vr, dict) and vr.get("videoId"):
                vid_id = str(vr["videoId"]).strip()
                title = _read_txt(vr.get("title")).strip()
                channel = _read_txt(vr.get("ownerText") or vr.get("longBylineText")).strip()
                dur_txt = _read_txt(vr.get("lengthText")).strip()
                vc_txt = _read_txt(vr.get("shortViewCountText") or vr.get("viewCountText")).strip()
                badges_raw = json.dumps(vr.get("badges") or [])
                is_live = ("LIVE" in badges_raw.upper() and "BADGE_STYLE_TYPE_LIVE_NOW" in badges_raw.upper()) or (not dur_txt and "watching" in vc_txt.lower())
                if live_only and not is_live:
                    return
                if not live_only and is_live:
                    return
                vc = _parse_view_count_text(vc_txt)
                if min_views and isinstance(vc, int) and vc < min_views:
                    return
                thumbs = (vr.get("thumbnail") or {}).get("thumbnails") or []
                thumb = str(thumbs[-1].get("url")) if thumbs and isinstance(thumbs[-1], dict) and thumbs[-1].get("url") else f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg"
                pub = _read_txt(vr.get("publishedTimeText")).strip() or None
                entry: Dict[str, Any] = {
                    "id": vid_id,
                    "title": title,
                    "channel": channel,
                    "view_count": vc,
                    "thumbnail": thumb,
                    "url": f"https://www.youtube.com/watch?v={vid_id}",
                    "is_live": is_live,
                    "published_at": pub,
                    "category": category_label,
                    "license": None,
                    "platform": "youtube",
                }
                if is_live:
                    entry["viewers"] = format_count(vc)
                else:
                    entry["duration"] = dur_txt or None
                    entry["duration_seconds"] = _parse_duration_seconds(dur_txt)
                    entry["views"] = format_count(vc)
                items.append(entry)
                return
            for v in obj.values():
                _walk(v)
        elif isinstance(obj, list):
            for v in obj:
                _walk(v)

    _walk(data)
    return _dedupe_items(items)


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
    region = _normalize_region(region)
    meta = REGION_META.get(region, REGION_META["US"])
    gl = meta["gl"]
    hl = (language or meta["hl"] or "en").strip().lower()[:2]
    geo = meta["geo"]
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"yt|{search_term.lower()}|{region}|{hl}|{min_views}|{page}"
    now = time.time()
    if not force_refresh and cache_key in _CACHE and (now - _CACHE[cache_key]["ts"]) < CACHE_TTL:
        cached_res = dict(_CACHE[cache_key]["data"])
        cached_res["cached"] = True
        return cached_res

    live_streams: List[Dict[str, Any]] = []
    gameplay_videos: List[Dict[str, Any]] = []
    trending_topics: List[str] = []
    errors: List[str] = []

    try:
        from concurrent.futures import ThreadPoolExecutor

        # When no manual search query is entered, drive regional videos directly from
        # that country's live Google Trends RSS so UK/US/DE/JP/BR/CA NEVER fall back to user's IP region!
        if not search_term and geo:
            trending_topics = _fetch_google_trends_topics(geo, limit=6)

        def _fetch_videos() -> List[Dict[str, Any]]:
            collected: List[Dict[str, Any]] = []
            try:
                if search_term:
                    q_use = search_term
                    collected = _yt_innertube_search(
                        q_use, gl=gl, hl=hl, live_only=False, limit=12 * page,
                        min_views=min_views, category_label=cats[0] if cats else search_term,
                    )[12 * (page - 1):]
                elif trending_topics:
                    offset = (page - 1) * 3
                    topics_slice = trending_topics[offset:offset + 4] or trending_topics[:4]
                    for topic in topics_slice:
                        try:
                            found = _yt_innertube_search(
                                topic, gl=gl, hl=hl, live_only=False, limit=4,
                                min_views=min_views, category_label=f"Trending {meta['label']}",
                            )
                            collected.extend(found)
                        except Exception:
                            continue
                    collected = _dedupe_items(collected)[:12]
                if not collected:
                    collected = _yt_innertube_search(
                        meta["vid_q"], gl=gl, hl=hl, live_only=False, limit=12 * page,
                        min_views=min_views, category_label=f"Trending {meta['label']}",
                    )[12 * (page - 1):]
                if not collected:
                    # Secondary safe fallback query if regional phrase yielded zero videoRenderers
                    collected = _yt_innertube_search(
                        f"{meta['label']} highlights", gl=gl, hl=hl, live_only=False, limit=12 * page,
                        min_views=min_views, category_label=f"Trending {meta['label']}",
                    )[12 * (page - 1):]
            except Exception as ex:
                errors.append(f"YouTube video fetch failed: {ex}")
            return _dedupe_items(collected)

        def _fetch_live() -> List[Dict[str, Any]]:
            try:
                q_live = search_term if search_term else meta["live_q"]
                return _yt_innertube_search(
                    q_live, gl=gl, hl=hl, live_only=True, limit=12 * page,
                    min_views=min_views, category_label=cats[0] if cats else f"Live {meta['label']}",
                )[12 * (page - 1):]
            except Exception as ex:
                errors.append(f"YouTube live fetch failed: {ex}")
                return []

        with ThreadPoolExecutor(max_workers=2) as executor:
            f_live = executor.submit(_fetch_live)
            f_videos = executor.submit(_fetch_videos)
            live_streams = f_live.result(timeout=14)
            gameplay_videos = f_videos.result(timeout=14)
    except Exception as ex:
        errors.append(f"YouTube discovery error: {ex}")
        logger.warning("YouTube discovery error: %s", ex)

    now_iso = datetime.now(timezone.utc).isoformat()
    result = {
        "ok": len(errors) == 0 or bool(live_streams or gameplay_videos),
        "platform": "youtube",
        "query": search_term,
        "region": region,
        "region_label": meta["label"],
        "trending_topics": trending_topics,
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
    reg_norm = _normalize_region(region)
    if not language and reg_norm in REGION_META:
        language = REGION_META[reg_norm]["lang"] if reg_norm != "ALL" else ""
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"twitch|{search_term.lower()}|{reg_norm}|{language.lower()}|{min_views}|{page}"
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
    reg_norm = _normalize_region(region)
    if not language and reg_norm in REGION_META:
        language = REGION_META[reg_norm]["lang"] if reg_norm != "ALL" else "en"
    page = max(1, int(page or 1))
    min_views = max(0, int(min_views or 0))
    search_term = _build_search_terms(query, cats)

    cache_key = f"kick|{search_term.lower()}|{reg_norm}|{language.lower()}|{min_views}|{page}"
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
