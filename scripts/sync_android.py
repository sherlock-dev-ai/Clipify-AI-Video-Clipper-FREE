#!/usr/bin/env python3
"""Single-source-of-truth sync script: Desktop templates/ & static/ -> Android assets/www/.

Usage:
  python scripts/sync_android.py          # Sync all shared static files & render Android index.html
  python scripts/sync_android.py --check  # Verify zero drift (exits 1 if any file is missing or differs)
"""
from __future__ import annotations

import argparse
import hashlib
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DESKTOP_STATIC = ROOT / "static"
DESKTOP_TEMPLATES = ROOT / "templates"
ANDROID_WWW = ROOT / "android" / "app" / "src" / "main" / "assets" / "www"
ANDROID_STATIC = ANDROID_WWW / "static"

# Files intentionally maintained separately for native Android WebView bridge/layout
PRESERVE_ANDROID_ONLY = {
    "android_bridge.js",
    "mobile.css",
    "master_manifest.json",
}

SKIP_DIR_PARTS = {"__pycache__", ".pytest_cache", "sludge_examples", "narrate_thumbs", "pets", "music"}
ASSET_VERSION = "7.0.0"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_shared_static():
    for f in sorted(DESKTOP_STATIC.rglob("*")):
        if not f.is_file():
            continue
        rel = f.relative_to(DESKTOP_STATIC)
        if any(part in SKIP_DIR_PARTS for part in rel.parts):
            continue
        if rel.as_posix() in PRESERVE_ANDROID_ONLY:
            continue
        yield rel, f


ANDROID_MODES = {
    "gaming": {"name": "Gaming", "icon": "🎮", "description": "Gameplay + facecam reactions with stable smart framing"},
    "viral": {"name": "Viral", "icon": "✦", "description": "Hooks, curiosity, surprise & payoff"},
    "funny": {"name": "Funny", "icon": "😂", "description": "Punchlines, reactions & comedic timing"},
    "dramatic": {"name": "Dramatic", "icon": "⚡", "description": "Tension, reveals & emotional moments"},
    "educational": {"name": "Educational", "icon": "◈", "description": "Facts, explanations & takeaways"},
    "story": {"name": "Story", "icon": "◉", "description": "Setup → escalation → payoff"},
    "meme": {"name": "Meme", "icon": "💀", "description": "Chaotic, absurd & reaction-heavy"},
}


def render_android_index_html() -> str:
    """Render templates/index.html via real Jinja2 for Android file:///assets WebView (zero raw tags)."""
    from jinja2 import Environment, FileSystemLoader

    env = Environment(loader=FileSystemLoader(str(DESKTOP_TEMPLATES)), autoescape=True)

    def _url_for(endpoint: str, **values) -> str:
        if endpoint == "static":
            fname = values.get("filename", "")
            return f"static/{fname}?v={ASSET_VERSION}"
        if endpoint == "live_studio_page":
            return "live.html"
        if endpoint == "narrate_page":
            return "narrate.html"
        return f"{endpoint}.html"

    env.globals["url_for"] = _url_for
    tpl = env.get_template("index.html")
    html = tpl.render(
        modes=ANDROID_MODES,
        cf_api_base="https://db.projectclipzy.workers.dev",
        active_nav="create",
        nav_prefix="",
    )

    # Rewrite root-relative /static/... paths inside HTML attrs to relative static/...
    html = html.replace('src="/static/', 'src="static/')
    html = html.replace('poster="/static/', 'poster="static/')
    html = html.replace('href="/static/', 'href="static/')
    html = html.replace('href="/live"', 'href="live.html"')
    html = html.replace('href="/narrate"', 'href="narrate.html"')

    # Guarantee zero raw Jinja tags ever ship inside Android APK
    if "{{" in html or "{%" in html or "}}" in html or "%}" in html:
        raise RuntimeError("Rendered Android index.html still contains raw Jinja2 tags!")

    # Keep Android bootstrap shim (window.isAndroidApp, AndroidBridge.callApi, mobile.css, SW purge)
    android_shim_head = f"""  <meta name="clipify-asset-version" content="{ASSET_VERSION}">
  <link rel="stylesheet" href="static/mobile.css?v={ASSET_VERSION}">
  <script>
    window.isAndroidApp = true;
    (function () {{
      // Clear any stale service workers from older APK versions (http/https only; avoid InvalidStateError on file://)
      try {{
        if ((location.protocol === 'http:' || location.protocol === 'https:') && navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {{
          navigator.serviceWorker.getRegistrations().then(function (regs) {{
            regs.forEach(function (r) {{ r.unregister(); }});
          }}).catch(function () {{}});
        }}
      }} catch (_) {{}}
      // Route /api/* calls cleanly through native AndroidBridge
      var _origFetch = window.fetch ? window.fetch.bind(window) : null;
      window.fetch = function (input, init) {{
        var url = (typeof input === 'string') ? input : (input && input.url) || '';
        if (url.indexOf('/api/') === 0 && window.AndroidBridge && window.AndroidBridge.callApi) {{
          try {{
            var opts = init || {{}};
            var method = (opts.method || 'GET').toUpperCase();
            var body = (typeof opts.body === 'string') ? opts.body : '';
            var hdrs = opts.headers ? JSON.stringify(opts.headers) : '{{}}';
            var raw = window.AndroidBridge.callApi(method, url, body, hdrs);
            var parsed = JSON.parse(raw || '{{}}');
            var status = parsed.status || 200;
            var payload = (parsed.body !== undefined) ? parsed.body : JSON.stringify(parsed);
            return Promise.resolve(new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {{
              status: status,
              headers: {{ 'Content-Type': 'application/json' }}
            }}));
          }} catch (err) {{
            return Promise.resolve(new Response(JSON.stringify({{ ok: false, error: String(err) }}), {{
              status: 500, headers: {{ 'Content-Type': 'application/json' }}
            }}));
          }}
        }}
        return _origFetch ? _origFetch(input, init) : Promise.reject(new Error('fetch unavailable'));
      }};
    }})();
  </script>
"""
    html = html.replace("</head>", android_shim_head + "</head>", 1)

    # Ensure android_bridge.js loads cleanly before closing body
    bridge_tag = f'  <script src="static/android_bridge.js?v={ASSET_VERSION}"></script>\n</body>'
    if "static/android_bridge.js" not in html:
        html = html.replace("</body>", bridge_tag, 1)

    return html


def run_sync(check_only: bool) -> int:
    drift: list[str] = []
    copied = 0

    for rel, src in iter_shared_static():
        dst = ANDROID_STATIC / rel
        if not dst.is_file() or sha256(src) != sha256(dst):
            if check_only:
                drift.append(f"static/{rel.as_posix()}")
            else:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
                copied += 1

    rendered = render_android_index_html()
    idx_dst = ANDROID_WWW / "index.html"
    if not idx_dst.is_file() or idx_dst.read_text(encoding="utf-8", errors="replace") != rendered:
        if check_only:
            drift.append("index.html")
        else:
            idx_dst.parent.mkdir(parents=True, exist_ok=True)
            idx_dst.write_text(rendered, encoding="utf-8")
            copied += 1

    # Also keep live.html AI provider dropdown in sync on Android
    live_src = DESKTOP_TEMPLATES / "live.html"
    live_dst = ANDROID_WWW / "live.html"
    if live_src.is_file() and live_dst.is_file():
        src_txt = live_src.read_text(encoding="utf-8", errors="replace")
        dst_txt = live_dst.read_text(encoding="utf-8", errors="replace")
        m_src = re.search(r'(<select id="liveAiProviderSelect">.*?</select>)', src_txt, flags=re.S)
        m_dst = re.search(r'(<select id="liveAiProviderSelect">.*?</select>)', dst_txt, flags=re.S)
        if m_src and m_dst and m_src.group(1) != m_dst.group(1):
            if check_only:
                drift.append("live.html")
            else:
                updated_live = dst_txt[:m_dst.start(1)] + m_src.group(1) + dst_txt[m_dst.end(1):]
                live_dst.write_text(updated_live, encoding="utf-8")
                copied += 1
        # Also ensure liveGroqConfigRow is present in Android live.html
        if 'id="liveGroqConfigRow"' in src_txt and 'id="liveGroqConfigRow"' not in live_dst.read_text(encoding="utf-8", errors="replace"):
            m_gsrc = re.search(r'(<div class="pref-grid-two" id="liveGroqConfigRow".*?</div>\s*</div>\s*)', src_txt, flags=re.S)
            cur_live = live_dst.read_text(encoding="utf-8", errors="replace")
            anchor = '<div class="pref-grid-two" id="liveHfConfigRow"'
            if m_gsrc and anchor in cur_live:
                if check_only:
                    if "live.html" not in drift:
                        drift.append("live.html")
                else:
                    live_dst.write_text(cur_live.replace(anchor, m_gsrc.group(1) + "\n            " + anchor, 1), encoding="utf-8")
                    copied += 1

    if check_only:
        if drift:
            print(f"ANDROID_SYNC_DRIFT ({len(drift)} files out of sync):", ", ".join(drift[:20]), file=sys.stderr)
            print("Run: python scripts/sync_android.py", file=sys.stderr)
            return 1
        print("ANDROID_SYNC_CHECK=OK (zero drift)")
        return 0

    print(f"ANDROID_SYNC_DONE: updated {copied} files (version={ASSET_VERSION})")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Sync Clipify desktop web bundle into Android assets.")
    ap.add_argument("--check", action="store_true", help="Fail if Android assets differ from desktop source.")
    args = ap.parse_args()
    return run_sync(check_only=args.check)


if __name__ == "__main__":
    raise SystemExit(main())
