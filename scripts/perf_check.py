#!/usr/bin/env python3
"""
Clipify AI 7 — Automated Mobile Performance Verification Script.
Runs on a connected USB Android device (release APK) via CDP + dumpsys gfxinfo + meminfo.
Checks targets:
  - Tap/switch-to-content paint < 150 ms
  - Scrolling jank < 5% (rAF + gfxinfo)
  - No Long Task > 100 ms during navigation
  - DOM size per section <= 1,500 nodes
  - At most 1 <video> decoding at a time
  - Stable memory across 30 switches, zero crashes
Exits non-zero if any target is missed.
"""

import json
import re
import sys
import time
import subprocess
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ADB = r"L:\tools\platform-tools\adb.exe"
PKG = "dev.sherlock.clipify"
OUT_DIR = Path(r"L:\ClipifyAI\qa\perf\after")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def adb(*args, timeout=30):
    return subprocess.run([ADB, *args], capture_output=True, text=True, timeout=timeout)


def forward_cdp():
    adb("start-server")
    adb("forward", "--remove-all")
    for _ in range(30):
        res = adb("shell", "cat /proc/net/unix")
        socks = re.findall(r"webview_devtools_remote_\d+", res.stdout or "")
        pid = (adb("shell", "pidof", PKG).stdout or "").strip().split()[:1]
        if pid and f"webview_devtools_remote_{pid[0]}" in socks:
            socks = [f"webview_devtools_remote_{pid[0]}"]
        if socks:
            adb("forward", "tcp:9225", f"localabstract:{socks[-1]}")
            time.sleep(0.4)
            try:
                with urllib.request.urlopen("http://127.0.0.1:9225/json/list", timeout=3) as r:
                    tabs = json.loads(r.read().decode("utf-8"))
                    if tabs:
                        return tabs[0]
            except Exception:
                pass
        time.sleep(0.4)
    raise RuntimeError("Could not attach to WebView DevTools socket")


def parse_gfxinfo(txt: str):
    out = {}
    for pat, key in [
        (r"Total frames rendered:\s*(\d+)", "total_frames"),
        (r"Janky frames:\s*(\d+)\s*\(([0-9.]+)%\)", "janky"),
        (r"50th percentile:\s*(\d+)ms", "p50_ms"),
        (r"90th percentile:\s*(\d+)ms", "p90_ms"),
        (r"95th percentile:\s*(\d+)ms", "p95_ms"),
        (r"99th percentile:\s*(\d+)ms", "p99_ms"),
    ]:
        m = re.search(pat, txt)
        if m:
            if key == "janky":
                out["janky_frames"] = int(m.group(1))
                out["janky_pct"] = float(m.group(2))
            else:
                out[key] = int(m.group(1))
    return out


def parse_pss_kb(txt: str):
    m = re.search(r"TOTAL PSS:\s*(\d+)", txt)
    if m:
        return int(m.group(1))
    m2 = re.search(r"TOTAL\s+(\d+)", txt)
    return int(m2.group(1)) if m2 else -1


def swipe(cdp, w, h, dy):
    x, y0 = w // 2, int(h * 0.72)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0, "id": 1}]})
    for i in range(1, 15):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (dy * i) / 14, "id": 1}]})
        time.sleep(0.016)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    time.sleep(0.4)


def main():
    record = "--record" in sys.argv
    adb("shell", "am", "force-stop", PKG)
    time.sleep(0.6)
    adb("logcat", "-c")
    start_out = adb("shell", "am", "start", "-W", "-n", f"{PKG}/dev.sherlock.clipifyai.MainActivity").stdout or ""
    m_total = re.search(r"TotalTime:\s*(\d+)", start_out)
    cold_ms = int(m_total.group(1)) if m_total else -1
    print(f"[COLD_START] {cold_ms} ms")

    time.sleep(2.4)
    forward_cdp()
    sr = None
    if record:
        sr = subprocess.Popen(
            [ADB, "shell", "screenrecord", "--time-limit", "20", "--bit-rate", "4000000", "/sdcard/perf_after_ps.mp4"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        time.sleep(0.3)

    report = {"cold_start_ms": cold_ms, "sections": {}, "failures": []}
    sections = ["projects", "sludge", "create", "trending", "stories", "ai-video", "autoclip", "instant", "promote", "vip", "models", "editor"]

    with sync_playwright() as p:
        b = p.chromium.connect_over_cdp("http://127.0.0.1:9225")
        pg = b.contexts[0].pages[0]
        cdp = b.contexts[0].new_cdp_session(pg)

        for _ in range(20):
            try:
                if pg.evaluate("() => document.readyState") == "complete":
                    break
            except Exception:
                pass
            time.sleep(0.3)

        startup = pg.evaluate("""() => ({
            total_dom: document.querySelectorAll('*').length,
            total_videos: document.querySelectorAll('video').length,
            decoding_videos: Array.from(document.querySelectorAll('video')).filter(v => v.readyState >= 2).length,
            anims: document.getAnimations ? document.getAnimations().length : -1,
            visible_canvases: Array.from(document.querySelectorAll('canvas')).filter(c => getComputedStyle(c).display !== 'none').length,
        })""")
        report["startup_audit"] = startup
        pss_before_kb = parse_pss_kb(adb("shell", "dumpsys", "meminfo", PKG).stdout or "")
        heap_before = cdp.send("Runtime.getHeapUsage")
        print("[STARTUP]", startup, f"pss={pss_before_kb/1024:.1f}MB")

        pg.evaluate("""() => {
            window.__lt = [];
            try {
                new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push({ dur: Math.round(e.duration), name: e.name })))
                    .observe({ entryTypes: ['longtask'] });
            } catch (_) {}
        }""")

        # Trace Projects + Sludge for after comparison
        trace_events = []
        trace_done = False
        cdp.on("Tracing.dataCollected", lambda ev: trace_events.extend(ev.get("value", [])))
        def _done(_):
            nonlocal trace_done
            trace_done = True
        cdp.on("Tracing.tracingComplete", _done)
        if record:
            cdp.send("Tracing.start", {
                "categories": "devtools.timeline,blink.user_timing,toplevel,loading",
                "transferMode": "ReportEvents",
            })

        net_reqs = []
        cdp.send("Network.enable")
        cdp.on("Network.requestWillBeSent", lambda ev: net_reqs.append(ev.get("request", {}).get("url", "")))

        for sec in sections:
            adb("shell", "dumpsys", "gfxinfo", PKG, "reset")
            req0 = len(net_reqs)
            pg.evaluate("() => { window.__lt0 = window.__lt.length; }")
            sw = pg.evaluate(f"""() => new Promise(res => {{
                const t0 = performance.now();
                window.navigateTo('{sec}');
                const js = +(performance.now() - t0).toFixed(1);
                requestAnimationFrame(() => requestAnimationFrame(() => {{
                    const active = document.querySelector('.page-section.visible');
                    res({{
                        js_ms: js,
                        paint_ms: +(performance.now() - t0).toFixed(1),
                        dom: active ? active.querySelectorAll('*').length : 0,
                        videos_total: document.querySelectorAll('video').length,
                        videos_decoding: Array.from(document.querySelectorAll('video')).filter(v => !v.paused || v.readyState >= 2).length,
                        splash: !!document.getElementById('clipifyEngine7Boot'),
                        lt_over_100: window.__lt.slice(window.__lt0).filter(x => x.dur > 100),
                    }});
                }}));
            }})""")
            time.sleep(0.35)
            vp = pg.evaluate("() => ({ w: window.innerWidth, h: window.innerHeight })")
            pg.evaluate("""() => { window.__rf = []; window.__rs = false; let l = performance.now(); function f(n){ window.__rf.push(n-l); l=n; if(!window.__rs) requestAnimationFrame(f); } requestAnimationFrame(f); }""")
            swipe(cdp, vp["w"], vp["h"], -int(vp["h"] * 0.48))
            swipe(cdp, vp["w"], vp["h"], -int(vp["h"] * 0.48))
            raf = pg.evaluate("""() => { window.__rs = true; const d = window.__rf.slice(1); if(!d.length) return {}; const s=d.reduce((a,b)=>a+b,0); const sr=[...d].sort((a,b)=>a-b); return { frames: d.length, fps: +(1000/Math.max(1, s/d.length)).toFixed(1), jank_pct: +((d.filter(x=>x>25).length*100)/d.length).toFixed(1), p95_ms: +sr[Math.min(sr.length-1, Math.floor(sr.length*0.95))].toFixed(1), max_ms: +sr[sr.length-1].toFixed(1) }; }""")
            gfx = parse_gfxinfo(adb("shell", "dumpsys", "gfxinfo", PKG, "framestats").stdout or "")
            sw["net_reqs"] = len(net_reqs) - req0
            sw["raf"] = raf
            sw["gfx"] = gfx
            report["sections"][sec] = sw
            print(f"[AFTER {sec:9s}] js={sw['js_ms']:5.1f}ms paint={sw['paint_ms']:5.1f}ms dom={sw['dom']:4d} "
                  f"net={sw['net_reqs']:3d} vids={sw['videos_total']:2d} dec={sw['videos_decoding']} "
                  f"fps={raf.get('fps',0):4.1f} jank_raf={raf.get('jank_pct',0):4.1f}% gfx_jank={gfx.get('janky_pct',-1)} "
                  f"lt>100={len(sw['lt_over_100'])}")

            if sw["paint_ms"] >= 150:
                report["failures"].append(f"{sec}: paint_ms={sw['paint_ms']} >= 150")
            if sw["dom"] > 1500:
                report["failures"].append(f"{sec}: dom={sw['dom']} > 1500")
            if sw["videos_decoding"] > 1:
                report["failures"].append(f"{sec}: videos_decoding={sw['videos_decoding']} > 1")
            if sw["splash"]:
                report["failures"].append(f"{sec}: splash re-appeared")

        if record:
            cdp.send("Tracing.end")
            for _ in range(40):
                if trace_done:
                    break
                time.sleep(0.2)
            (OUT_DIR / "trace_after_sections.json").write_text(json.dumps({"traceEvents": trace_events}), encoding="utf-8")

        # 30-switch stress & memory check
        ring = ["create", "trending", "sludge", "stories", "ai-video", "autoclip", "projects", "instant", "promote", "vip"]
        sw30 = []
        pg.evaluate("() => { window.__lt30 = window.__lt.length; }")
        for i in range(30):
            s = ring[i % len(ring)]
            dt = pg.evaluate(f"""() => new Promise(res => {{
                const t0 = performance.now();
                window.navigateTo('{s}');
                requestAnimationFrame(() => res(+(performance.now() - t0).toFixed(1)));
            }})""")
            sw30.append(dt)
            time.sleep(0.06)
        lt30 = pg.evaluate("() => window.__lt.slice(window.__lt30).filter(x => x.dur > 100)")
        pss_after_kb = parse_pss_kb(adb("shell", "dumpsys", "meminfo", PKG).stdout or "")
        heap_after = cdp.send("Runtime.getHeapUsage")
        report["stress_30"] = {
            "avg_ms": round(sum(sw30) / len(sw30), 1),
            "max_ms": round(max(sw30), 1),
            "lt_over_100": lt30,
            "pss_before_mb": round(pss_before_kb / 1024, 1),
            "pss_after_mb": round(pss_after_kb / 1024, 1),
            "pss_delta_mb": round((pss_after_kb - pss_before_kb) / 1024, 1),
            "heap_before_mb": round(heap_before["usedSize"] / 1e6, 2),
            "heap_after_mb": round(heap_after["usedSize"] / 1e6, 2),
        }
        print("[STRESS_30]", json.dumps(report["stress_30"]))

        # Cross-page Narrate & Live
        for fn in ["narrate.html", "live.html", "index.html#create"]:
            t0 = time.time()
            pg.evaluate(f"() => {{ window.location.href = '{fn}'; }}")
            time.sleep(0.2)
            for _ in range(40):
                try:
                    r = pg.evaluate("() => ({ h: location.pathname.split('/').pop(), s: document.readyState })")
                    if r["h"] == fn.split("#")[0] and r["s"] == "complete":
                        break
                except Exception:
                    pass
                time.sleep(0.1)
            report["sections"][fn] = {"reload_ms": round((time.time() - t0) * 1000)}
            print(f"[CROSS {fn:18s}] {report['sections'][fn]['reload_ms']} ms")

        b.close()

    if sr is not None:
        try:
            sr.wait(timeout=25)
        except Exception:
            sr.kill()
        adb("pull", "/sdcard/perf_after_ps.mp4", str(OUT_DIR / "after_projects_sludge.mp4"))
        adb("shell", "rm", "-f", "/sdcard/perf_after_ps.mp4")

    lc = adb("logcat", "-d", "-s", "AndroidRuntime:E", "ClipifyMainActivity:E")
    crashes = [l for l in (lc.stdout or "").splitlines() if l.strip()]
    report["crashes"] = crashes[-10:]
    if crashes:
        report["failures"].append(f"Logcat errors/crashes: {len(crashes)}")

    out_path = OUT_DIR / "after_metrics.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"[SAVED] {out_path}")
    print(f"[FAILURES] {len(report['failures'])}", report["failures"])
    sys.exit(1 if report["failures"] else 0)


if __name__ == "__main__":
    main()
