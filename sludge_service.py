"""Clipify AI — Sludge Clips backend service.

Handles default 1-hour gameplay video caching/downloading, custom BG uploads,
best-moment selection, 9:16 split-screen FFmpeg rendering with custom text overlay
and draggable/colored captions, and re-rendering saved sludge projects.
"""
from __future__ import annotations

import json
import os
import random
import shutil
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from flask import Blueprint, Response, jsonify, request, send_file

DEFAULT_SLUDGE_BG_URL = "https://youtu.be/74voi0vlxHE"
ROOT_DIR = Path(__file__).resolve().parent
CACHE_DIR = ROOT_DIR / "cache" / "sludge"
JOBS_DIR = ROOT_DIR / "jobs"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
JOBS_DIR.mkdir(parents=True, exist_ok=True)

sludge_bp = Blueprint("sludge", __name__)

_BG_DOWNLOAD_STATE: dict[str, Any] = {
    "status": "idle",
    "progress": 0,
    "message": "",
    "file": "",
    "duration": 0.0,
    "downloaded_mb": 0.0,
    "total_mb": 783.0,
    "speed": "",
    "eta": "",
}
_EST_BG_SIZE_MB: float = 783.0
_PROBE_STARTED: bool = False
_JOBS: dict[str, dict[str, Any]] = {}
_LOCK = threading.Lock()


def _find_tool(name: str) -> str:
    found = shutil.which(name)
    if found:
        return found
    for base in (ROOT_DIR, Path(r"Z:\Clipify Clipper")):
        for p in base.rglob(f"{name}.exe"):
            return str(p)
    return name


def _probe_duration(video_path: Path) -> float:
    ffprobe = _find_tool("ffprobe")
    try:
        out = subprocess.check_output(
            [
                ffprobe, "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(video_path),
            ],
            stderr=subprocess.DEVNULL,
            timeout=15,
        ).decode("utf-8", "ignore").strip()
        return max(0.0, float(out))
    except Exception:
        return 0.0


def _list_custom_bgs() -> list[dict[str, Any]]:
    items = []
    for p in sorted(CACHE_DIR.iterdir()):
        if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm"} and p.name != "default_bg.mp4" and not p.name.startswith("main_"):
            items.append({
                "name": p.name,
                "size_mb": round(p.stat().st_size / (1024 * 1024), 2),
                "duration": round(_probe_duration(p), 2),
                "url": f"/api/sludge/bg/media/{p.name}",
            })
    return items


def _default_bg_info() -> dict[str, Any]:
    global _PROBE_STARTED
    p = CACHE_DIR / "default_bg.mp4"
    exists = p.is_file() and p.stat().st_size > 10000
    if not exists and not _PROBE_STARTED:
        _PROBE_STARTED = True
        threading.Thread(target=_probe_default_bg_size, daemon=True).start()
    return {
        "url": DEFAULT_SLUDGE_BG_URL,
        "cached": exists,
        "name": "default_bg.mp4",
        "media_url": "/api/sludge/bg/media/default_bg.mp4" if exists else "",
        "duration": round(_probe_duration(p), 2) if exists else 3600.0,
        "size_mb": round(p.stat().st_size / (1024 * 1024), 2) if exists else round(_EST_BG_SIZE_MB, 1),
        "est_size_mb": round(_EST_BG_SIZE_MB, 1),
        "download_state": dict(_BG_DOWNLOAD_STATE),
    }


def _hex_to_ass_color(hex_color: str, alpha_hex: str = "00") -> str:
    c = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        c = "FFFFFF"
    r, g, b = c[0:2], c[2:4], c[4:6]
    return f"&H{alpha_hex}{b}{g}{r}&".upper()


def _escape_drawtext(text: str) -> str:
    return (
        (text or "")
        .replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def _format_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int((sec - int(sec)) * 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _write_ass_captions(
    ass_path: Path,
    words: list[dict[str, Any]],
    clip_start: float,
    clip_end: float,
    color_hex: str,
    outline_hex: str,
    font_size: int,
    y_pct: float,
    design_id: str = "viral_mix",
) -> bool:
    clip_words = [
        w for w in words
        if float(w.get("end", 0)) > clip_start and float(w.get("start", 0)) < clip_end
    ]
    if not clip_words:
        return False

    pos_y = int(max(80, min(1840, (y_pct / 100.0) * 1920)))
    primary = _hex_to_ass_color(color_hex)
    outline = _hex_to_ass_color(outline_hex)
    fs = max(36, min(140, int(font_size or 76)))

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sludge,Arial Black,{fs},{primary},&H00FFFFFF&,{outline},&H64000000&,-1,0,0,0,100,100,0,0,1,6,2,5,60,60,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    viral_palette = ["#4ADE80", "#FAFAFA", "#FDE047", "#F87171"]
    chunk_size = 3
    for i in range(0, len(clip_words), chunk_size):
        chunk = clip_words[i:i + chunk_size]
        st = max(0.0, float(chunk[0].get("start", clip_start)) - clip_start)
        en = max(st + 0.15, float(chunk[-1].get("end", st + 0.5)) - clip_start)
        raw_words = [str(w.get("word", "")).strip().upper() for w in chunk if str(w.get("word", "")).strip()]
        if not raw_words:
            continue
        if design_id == "viral_mix":
            colored = []
            for wi, rw in enumerate(raw_words):
                col = _hex_to_ass_color(viral_palette[(i + wi) % len(viral_palette)])
                colored.append(f"{{\\c{col}}}{rw}")
            txt = " ".join(colored)
        else:
            txt = " ".join(raw_words)
        lines.append(f"Dialogue: 0,{_format_ass_time(st)},{_format_ass_time(en)},Sludge,,0,0,0,,{{\\pos(540,{pos_y})}}{txt}\n")
    ass_path.write_text("".join(lines), encoding="utf-8")
    return True


def _pick_best_moments(
    main_path: Path,
    count: int,
    min_dur: float,
    max_dur: float,
    *,
    use_whisper: bool = True,
    use_llm: bool = True,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Use unified highlight_engine for variable-length, sentence/silence-snapped highlights."""
    import highlight_engine

    res = highlight_engine.find_best_highlights(
        main_path,
        count=count,
        min_dur=min_dur,
        max_dur=max_dur,
        mode="sludge",
        use_whisper=use_whisper,
        use_llm=use_llm,
    )
    clips = res.get("clips") or []
    segs = res.get("segments") or []
    if not clips:
        dur = _probe_duration(main_path)
        end = min(dur if dur > 1.0 else max_dur, max(5.0, min_dur))
        clips = [{
            "start": 0.0,
            "end": round(end, 2),
            "duration": round(end, 2),
            "score": 50.0,
            "reason": "[Sludge] Fallback initial window (source too short or unreadable)",
            "snapped": False,
            "signals": {},
        }]
    return clips, segs


def _render_sludge_clip(
    ffmpeg: str,
    main_path: Path,
    bg_path: Path | None,
    out_path: Path,
    clip_start: float,
    clip_end: float,
    bg_start: float,
    split_ratio: int,
    swap_panels: bool,
    overlay_text: str,
    overlay_color: str,
    overlay_bg: str,
    overlay_size: int,
    overlay_y_pct: float,
    ass_path: Path | None,
) -> tuple[bool, str]:
    clip_dur = max(1.0, clip_end - clip_start)
    ratio = max(25, min(75, int(split_ratio or 50)))
    main_h = int((1920 * ratio / 100.0) // 2 * 2)
    bg_h = 1920 - main_h
    if main_h < 200:
        main_h, bg_h = 200, 1720
    if bg_h < 200:
        main_h, bg_h = 1720, 200

    use_bg = bg_path is not None and bg_path.is_file() and bg_path.stat().st_size > 10000
    cmd = [ffmpeg, "-y", "-ss", f"{clip_start:.2f}", "-t", f"{clip_dur:.2f}", "-i", str(main_path)]
    if use_bg:
        cmd += ["-stream_loop", "-1", "-ss", f"{max(0.0, bg_start):.2f}", "-t", f"{clip_dur:.2f}", "-i", str(bg_path)]

    v_parts = [
        f"[0:v]scale=1080:{main_h}:force_original_aspect_ratio=increase,crop=1080:{main_h},setsar=1[mainv]",
    ]
    if use_bg:
        v_parts.append(f"[1:v]scale=1080:{bg_h}:force_original_aspect_ratio=increase,crop=1080:{bg_h},setsar=1[bgv]")
    else:
        v_parts.append(f"color=c=#121215:s=1080x{bg_h}:d={clip_dur:.2f},setsar=1[bgv]")

    if swap_panels:
        v_parts.append("[bgv][mainv]vstack=inputs=2[stacked]")
    else:
        v_parts.append("[mainv][bgv]vstack=inputs=2[stacked]")

    cur = "[stacked]"
    if ass_path is not None and ass_path.is_file():
        esc_ass = str(ass_path).replace("\\", "/").replace(":", "\\:")
        v_parts.append(f"{cur}ass='{esc_ass}'[subv]")
        cur = "[subv]"

    if overlay_text and overlay_text.strip():
        esc_txt = _escape_drawtext(overlay_text.strip())
        ov_y = int(max(40, min(1840, (float(overlay_y_pct or 50) / 100.0) * 1920)))
        ov_fs = max(24, min(96, int(overlay_size or 44)))
        fc = overlay_color if overlay_color else "#09090b"
        box_cfg = ""
        if overlay_bg and overlay_bg.lower() not in {"none", "transparent"}:
            box_cfg = f":box=1:boxcolor={overlay_bg}@0.95:boxborderw=18"
        v_parts.append(
            f"{cur}drawtext=text='{esc_txt}':fontcolor={fc}:fontsize={ov_fs}:x=(w-text_w)/2:y={ov_y}{box_cfg}[outv]"
        )
        cur = "[outv]"

    filter_complex = ";".join(v_parts)
    cmd += [
        "-filter_complex", filter_complex,
        "-map", cur,
        "-map", "0:a?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
        "-c:a", "aac", "-b:a", "128k",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        "-shortest",
        str(out_path),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0 or not out_path.is_file():
        return False, proc.stderr[-800:] if proc.stderr else "FFmpeg render failed"
    return True, ""


def _log(job_id: str, msg: str, pct: int | None = None, stage: str | None = None) -> None:
    with _LOCK:
        job = _JOBS.get(job_id)
        if not job:
            return
        job["logs"].append(f"[{time.strftime('%H:%M:%S')}] {msg}")
        if pct is not None:
            job["progress"] = pct
        if stage is not None:
            job["stage"] = stage


def _yt_dlp_base_cmd() -> list[str]:
    try:
        import yt_dlp  # noqa: F401
        base = [sys.executable, "-m", "yt_dlp"]
    except Exception:
        base = [_find_tool("yt-dlp")]
    ffmpeg = _find_tool("ffmpeg")
    if ffmpeg and Path(ffmpeg).is_file():
        base.extend(["--ffmpeg-location", str(Path(ffmpeg).parent)])
    return base


def _probe_default_bg_size() -> None:
    global _EST_BG_SIZE_MB
    try:
        cmd = _yt_dlp_base_cmd() + [
            "--no-playlist",
            "-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/18",
            "--print", "%(filesize,filesize_approx)s",
            DEFAULT_SLUDGE_BG_URL,
        ]
        out = subprocess.check_output(cmd, stderr=subprocess.DEVNULL, text=True, timeout=25).strip()
        total_b = 0
        for line in out.splitlines():
            line = line.strip()
            if line.isdigit():
                total_b += int(line)
        if total_b > 0:
            _EST_BG_SIZE_MB = round(total_b / (1024 * 1024), 1)
    except Exception:
        pass


def _download_default_bg_worker(url: str) -> None:
    global _BG_DOWNLOAD_STATE
    out_file = CACHE_DIR / "default_bg.mp4"
    tmp_file = CACHE_DIR / "default_bg_tmp.mp4"
    for stale in CACHE_DIR.glob("default_bg_tmp*"):
        try:
            stale.unlink()
        except Exception:
            pass

    _BG_DOWNLOAD_STATE = {
        "status": "downloading",
        "progress": 2,
        "message": "Connecting to YouTube & resolving streams…",
        "file": "",
        "duration": 0.0,
        "downloaded_mb": 0.0,
        "total_mb": round(_EST_BG_SIZE_MB, 1),
        "speed": "",
        "eta": "",
    }
    try:
        cmd = _yt_dlp_base_cmd() + [
            "-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/18",
            "--merge-output-format", "mp4",
            "--no-playlist",
            "--newline",
            "--progress",
            "--progress-template",
            "download:SLUDGE_DL|%(progress._percent_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress._speed_str)s|%(progress._eta_str)s",
            "-o", str(tmp_file),
            url,
        ]
        kw: dict[str, Any] = {
            "stdout": subprocess.PIPE,
            "stderr": subprocess.STDOUT,
            "text": True,
            "bufsize": 1,
        }
        if os.name == "nt":
            kw["creationflags"] = subprocess.CREATE_NO_WINDOW
        proc = subprocess.Popen(cmd, **kw)
        tail_lines: list[str] = []
        assert proc.stdout is not None
        for raw in proc.stdout:
            line = raw.strip()
            if not line:
                continue
            if line.startswith("SLUDGE_DL|"):
                parts = line.split("|")
                pct_str = (parts[1] if len(parts) > 1 else "").replace("%", "").strip()
                dl_b = parts[2] if len(parts) > 2 else "0"
                tot_b = parts[3] if len(parts) > 3 else "0"
                est_b = parts[4] if len(parts) > 4 else "0"
                spd = (parts[5] if len(parts) > 5 else "").strip()
                eta = (parts[6] if len(parts) > 6 else "").strip()
                try:
                    pct = max(2, min(97, int(float(pct_str))))
                except Exception:
                    pct = _BG_DOWNLOAD_STATE.get("progress", 5)
                try:
                    dl_mb = round(int(float(dl_b)) / (1024 * 1024), 1)
                except Exception:
                    dl_mb = _BG_DOWNLOAD_STATE.get("downloaded_mb", 0.0)
                try:
                    t_raw = int(float(tot_b)) if tot_b not in ("", "NA", "None") else int(float(est_b))
                    tot_mb = round(t_raw / (1024 * 1024), 1)
                except Exception:
                    tot_mb = round(_EST_BG_SIZE_MB, 1)
                spd_clean = "" if spd in ("", "NA", "None", "Unknown B/s") else spd
                eta_clean = "" if eta in ("", "NA", "None", "Unknown") else eta
                msg = f"Downloading 1-Hour Gameplay… {pct}% ({dl_mb} MB / {tot_mb} MB)"
                if spd_clean:
                    msg += f" · {spd_clean}"
                if eta_clean:
                    msg += f" · ETA {eta_clean}"
                _BG_DOWNLOAD_STATE = {
                    "status": "downloading",
                    "progress": pct,
                    "message": msg,
                    "file": "",
                    "duration": 0.0,
                    "downloaded_mb": dl_mb,
                    "total_mb": tot_mb,
                    "speed": spd_clean,
                    "eta": eta_clean,
                }
            else:
                tail_lines.append(line)
                if len(tail_lines) > 20:
                    tail_lines.pop(0)
                if "[Merger]" in line or "Merging formats" in line:
                    _BG_DOWNLOAD_STATE["progress"] = 98
                    _BG_DOWNLOAD_STATE["message"] = "Merging video & audio streams (98%)…"

        rc = proc.wait(timeout=1800)
        if rc != 0 or not tmp_file.is_file():
            err_msg = " | ".join(tail_lines[-4:]) if tail_lines else "yt-dlp failed"
            raise RuntimeError(err_msg[-350:])
        if out_file.exists():
            out_file.unlink()
        tmp_file.rename(out_file)
        dur = _probe_duration(out_file)
        size_mb = round(out_file.stat().st_size / (1024 * 1024), 1)
        _BG_DOWNLOAD_STATE = {
            "status": "done",
            "progress": 100,
            "message": f"Background video ready ({size_mb} MB)",
            "file": out_file.name,
            "duration": round(dur, 2),
            "downloaded_mb": size_mb,
            "total_mb": size_mb,
            "speed": "",
            "eta": "",
        }
    except Exception as e:
        _BG_DOWNLOAD_STATE = {
            "status": "error",
            "progress": 0,
            "message": f"Download failed: {e}",
            "file": "",
            "duration": 0.0,
            "downloaded_mb": 0.0,
            "total_mb": round(_EST_BG_SIZE_MB, 1),
            "speed": "",
            "eta": "",
        }


def _sludge_job_worker(job_id: str, cfg: dict[str, Any], main_path: Path) -> None:
    job_dir = JOBS_DIR / job_id
    out_dir = job_dir / "outputs"
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg = _find_tool("ffmpeg")

    try:
        _log(job_id, "Analyzing main video (Whisper + energy + silence + scene cuts)…", 15, "Analyzing")
        clips, segs = _pick_best_moments(
            main_path,
            count=cfg["clip_count"],
            min_dur=cfg["min_duration"],
            max_dur=cfg["max_duration"],
            use_whisper=bool(cfg.get("caption_enabled", True) or True),
            use_llm=True,
        )
        all_words: list[dict[str, Any]] = []
        for s in segs:
            for w in (s.get("words") or []):
                if isinstance(w, dict) and w.get("word"):
                    all_words.append(w)
        _log(job_id, f"Selected {len(clips)} variable-length highlight(s) with {len(all_words)} word timestamps.", 25, "Selecting BG")

        bg_path: Path | None = None
        if cfg["bg_name"]:
            cand = CACHE_DIR / cfg["bg_name"]
            if cand.is_file():
                bg_path = cand
        if bg_path is None:
            default_cand = CACHE_DIR / "default_bg.mp4"
            if default_cand.is_file() and default_cand.stat().st_size > 10000:
                bg_path = default_cand

        bg_dur = _probe_duration(bg_path) if bg_path else 0.0
        outputs = []
        for idx, clip_meta in enumerate(clips, 1):
            st = float(clip_meta["start"])
            en = float(clip_meta["end"])
            clip_dur = max(1.0, en - st)
            if cfg["bg_timing_mode"] == "manual":
                bg_start = max(0.0, float(cfg.get("bg_start_sec", 0.0)))
                if bg_dur > clip_dur:
                    bg_start = min(bg_start, bg_dur - clip_dur)
            else:
                bg_start = round(random.uniform(0.0, max(0.0, bg_dur - clip_dur)), 2) if bg_dur > clip_dur else 0.0

            pct = 25 + int((idx - 1) / max(1, len(clips)) * 65)
            _log(
                job_id,
                f"Rendering sludge clip {idx}/{len(clips)} ({st:.1f}s–{en:.1f}s, {clip_dur:.1f}s, score={clip_meta.get('score', 0)}, {clip_meta.get('reason', '')})…",
                pct,
                f"Rendering {idx}/{len(clips)}",
            )
            out_name = f"sludge_{idx:02d}.mp4"
            out_path = out_dir / out_name
            ass_path: Path | None = None
            if cfg.get("caption_enabled", True) and all_words:
                cand_ass = job_dir / f"sludge_{idx:02d}.ass"
                if _write_ass_captions(
                    cand_ass,
                    all_words,
                    st,
                    en,
                    cfg.get("caption_color", "#FFFFFF"),
                    cfg.get("caption_outline", "#000000"),
                    int(cfg.get("caption_size", 76) or 76),
                    float(cfg.get("caption_y_pct", 50.0) or 50.0),
                    str(cfg.get("caption_design_id", "viral_mix") or "viral_mix"),
                ):
                    ass_path = cand_ass
            ok, err = _render_sludge_clip(
                ffmpeg=ffmpeg,
                main_path=main_path,
                bg_path=bg_path,
                out_path=out_path,
                clip_start=st,
                clip_end=en,
                bg_start=bg_start,
                split_ratio=cfg["split_ratio"],
                swap_panels=cfg["swap_panels"],
                overlay_text=cfg["overlay_text"],
                overlay_color=cfg["overlay_color"],
                overlay_bg=cfg["overlay_bg"],
                overlay_size=cfg["overlay_size"],
                overlay_y_pct=cfg["overlay_y_pct"],
                ass_path=ass_path,
            )
            if not ok:
                _log(job_id, f"Clip {idx} failed: {err}")
                continue
            outputs.append({
                "file": out_name,
                "url": f"/api/sludge/media/{job_id}/{out_name}",
                "start": st,
                "end": en,
                "duration": round(clip_dur, 2),
                "bg_start": bg_start,
                "score": clip_meta.get("score", 0),
                "reason": clip_meta.get("reason", ""),
                "snapped": bool(clip_meta.get("snapped", False)),
                "signals": clip_meta.get("signals", {}),
            })

        meta = {
            "id": job_id,
            "is_sludge": True,
            "created_at": int(time.time()),
            "title": cfg.get("title") or main_path.stem,
            "main_video": main_path.name,
            "config": cfg,
            "outputs": outputs,
        }
        (job_dir / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

        with _LOCK:
            job = _JOBS.get(job_id)
            if job:
                job["status"] = "done" if outputs else "error"
                job["progress"] = 100 if outputs else 0
                job["stage"] = "Complete" if outputs else "Failed"
                job["outputs"] = outputs
        _log(job_id, f"Finished! Generated {len(outputs)} sludge clip(s).")
    except Exception as e:
        with _LOCK:
            job = _JOBS.get(job_id)
            if job:
                job["status"] = "error"
                job["stage"] = "Failed"
                job["error"] = str(e)
        _log(job_id, f"Error: {e}")


@sludge_bp.route("/api/sludge/state", methods=["GET"])
def sludge_state():
    return jsonify({
        "ok": True,
        "default_bg": _default_bg_info(),
        "custom_bgs": _list_custom_bgs(),
    })


@sludge_bp.route("/api/sludge/bg/download", methods=["POST"])
def sludge_bg_download():
    data = request.get_json(silent=True) or {}
    url = str(data.get("url") or DEFAULT_SLUDGE_BG_URL).strip()
    if _BG_DOWNLOAD_STATE.get("status") == "downloading":
        return jsonify({"ok": True, "state": dict(_BG_DOWNLOAD_STATE)})
    threading.Thread(target=_download_default_bg_worker, args=(url,), daemon=True).start()
    return jsonify({"ok": True, "state": dict(_BG_DOWNLOAD_STATE)})


def _download_url_to_cache(url: str, prefix: str, max_height: int = 1080) -> dict[str, Any]:
    safe = f"{prefix}_{int(time.time())}_{uuid.uuid4().hex[:6]}.mp4"
    dest = CACHE_DIR / safe
    cmd = _yt_dlp_base_cmd() + [
        "-f", f"bestvideo[height<={max_height}][ext=mp4]+bestaudio[ext=m4a]/best[height<={max_height}][ext=mp4]/18",
        "--merge-output-format", "mp4",
        "--no-playlist",
        "-o", str(dest),
        url,
    ]
    kw: dict[str, Any] = {"stdout": subprocess.PIPE, "stderr": subprocess.PIPE, "text": True}
    if os.name == "nt":
        kw["creationflags"] = subprocess.CREATE_NO_WINDOW
    proc = subprocess.run(cmd, timeout=900, **kw)
    if proc.returncode != 0 or not dest.is_file():
        err = (proc.stderr or proc.stdout or "yt-dlp failed")[-300:]
        raise RuntimeError(err)
    dur = _probe_duration(dest)
    return {
        "name": safe,
        "duration": round(dur, 2),
        "size_mb": round(dest.stat().st_size / (1024 * 1024), 2),
        "url": f"/api/sludge/bg/media/{safe}",
    }


@sludge_bp.route("/api/sludge/imported-videos", methods=["GET"])
def sludge_imported_videos():
    items: list[dict[str, Any]] = []
    exts = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
    dl_dir = ROOT_DIR / "downloads"
    if dl_dir.is_dir():
        for p in sorted(dl_dir.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
            if p.is_file() and p.suffix.lower() in exts and p.stat().st_size > 1024:
                items.append({
                    "name": p.name,
                    "source": "downloads",
                    "size_mb": round(p.stat().st_size / (1024 * 1024), 1),
                    "url": f"/api/downloads-media/{p.name}",
                })
    if CACHE_DIR.is_dir():
        for p in sorted(CACHE_DIR.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
            if p.is_file() and p.name.startswith("main_") and p.suffix.lower() in exts and p.stat().st_size > 1024:
                items.append({
                    "name": p.name,
                    "source": "sludge_cache",
                    "size_mb": round(p.stat().st_size / (1024 * 1024), 1),
                    "url": f"/api/sludge/bg/media/{p.name}",
                })
    return jsonify({"ok": True, "videos": items})


@sludge_bp.route("/api/sludge/main/import-url", methods=["POST"])
def sludge_main_import_url():
    data = request.get_json(silent=True) or {}
    url = str(data.get("url") or "").strip()
    if not url:
        return jsonify({"ok": False, "error": "Please paste a YouTube or video URL."}), 400
    try:
        info = _download_url_to_cache(url, prefix="main", max_height=1080)
        return jsonify({"ok": True, "main": info})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@sludge_bp.route("/api/sludge/bg/import-url", methods=["POST"])
def sludge_bg_import_url():
    data = request.get_json(silent=True) or {}
    url = str(data.get("url") or "").strip()
    if not url:
        return jsonify({"ok": False, "error": "Please paste a YouTube or gameplay video URL."}), 400
    try:
        info = _download_url_to_cache(url, prefix="bg", max_height=720)
        return jsonify({"ok": True, "bg": info})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


@sludge_bp.route("/api/sludge/bg/upload", methods=["POST"])
def sludge_bg_upload():
    f = request.files.get("video")
    if not f or not f.filename:
        return jsonify({"ok": False, "error": "No video file provided."}), 400
    ext = Path(f.filename).suffix.lower() or ".mp4"
    safe = f"bg_{int(time.time())}_{uuid.uuid4().hex[:6]}{ext}"
    dest = CACHE_DIR / safe
    f.save(str(dest))
    dur = _probe_duration(dest)
    return jsonify({
        "ok": True,
        "bg": {
            "name": safe,
            "duration": round(dur, 2),
            "size_mb": round(dest.stat().st_size / (1024 * 1024), 2),
            "url": f"/api/sludge/bg/media/{safe}",
        },
    })


@sludge_bp.route("/api/sludge/bg/media/<path:filename>", methods=["GET"])
def sludge_bg_media(filename: str):
    safe_name = Path(filename).name
    p = CACHE_DIR / safe_name
    if not p.is_file():
        return jsonify({"ok": False, "error": "Background video not found"}), 404
    return send_file(str(p), conditional=True)


@sludge_bp.route("/api/sludge/generate", methods=["POST"])
def sludge_generate():
    main_file = request.files.get("video")
    main_cached = Path(str(request.form.get("main_cached_name", "") or "")).name
    main_source = str(request.form.get("main_source", "") or "")
    main_url = str(request.form.get("main_url", "") or "").strip()

    cached_src: Path | None = None
    if main_cached:
        if main_source == "downloads" and (ROOT_DIR / "downloads" / main_cached).is_file():
            cached_src = ROOT_DIR / "downloads" / main_cached
        elif (CACHE_DIR / main_cached).is_file():
            cached_src = CACHE_DIR / main_cached
        elif (ROOT_DIR / "downloads" / main_cached).is_file():
            cached_src = ROOT_DIR / "downloads" / main_cached

    if cached_src is None and main_url:
        # Support Pro Editor exported files under jobs/ or /api/beta/editor/file/...
        fname = Path(main_url.split("?", 1)[0]).name
        for cand in (
            ROOT_DIR / "downloads" / fname,
            CACHE_DIR / fname,
        ):
            if cand.is_file():
                cached_src = cand
                break
        if cached_src is None and JOBS_DIR.is_dir():
            for hit in JOBS_DIR.rglob(fname):
                if hit.is_file():
                    cached_src = hit
                    break

    if (not main_file or not main_file.filename) and not (cached_src and cached_src.is_file()):
        return jsonify({"ok": False, "error": "Please upload a main video, pick a previously imported video, or import a YouTube video first."}), 400

    job_id = f"sludge_{uuid.uuid4().hex[:10]}"
    job_dir = JOBS_DIR / job_id
    in_dir = job_dir / "input"
    in_dir.mkdir(parents=True, exist_ok=True)
    if main_file and main_file.filename:
        ext = Path(main_file.filename).suffix.lower() or ".mp4"
        main_path = in_dir / f"main{ext}"
        main_file.save(str(main_path))
        title_stem = Path(main_file.filename).stem
    else:
        assert cached_src is not None
        main_path = in_dir / f"main{cached_src.suffix or '.mp4'}"
        shutil.copy2(cached_src, main_path)
        title_stem = cached_src.stem

    f = request.form
    s_min_dur = max(5, min(180, int(f.get("min_duration", 20) or 20)))
    s_max_dur = max(s_min_dur, min(180, int(f.get("max_duration", 45) or 45)))
    cfg = {
        "title": title_stem,
        "clip_count": max(1, min(10, int(f.get("clip_count", 3) or 3))),
        "min_duration": s_min_dur,
        "max_duration": s_max_dur,
        "split_ratio": max(25, min(75, int(f.get("split_ratio", 50) or 50))),
        "swap_panels": str(f.get("swap_panels", "false")).lower() == "true",
        "bg_name": Path(str(f.get("bg_name", "") or "")).name if f.get("bg_name") else "",
        "bg_timing_mode": "manual" if f.get("bg_timing_mode") == "manual" else "random",
        "bg_start_sec": float(f.get("bg_start_sec", 0) or 0),
        "bg_end_sec": float(f.get("bg_end_sec", 30) or 30),
        "caption_enabled": str(f.get("caption_enabled", "true")).lower() == "true",
        "caption_design_id": str(f.get("caption_design_id", "viral_mix") or "viral_mix"),
        "caption_color": str(f.get("caption_color", "#fde047") or "#fde047"),
        "caption_outline": str(f.get("caption_outline", "#000000") or "#000000"),
        "caption_size": max(36, min(140, int(f.get("caption_size", 76) or 76))),
        "caption_y_pct": max(5.0, min(95.0, float(f.get("caption_y_pct", 50) or 50))),
        "overlay_text": str(f.get("overlay_text", "") or ""),
        "overlay_color": str(f.get("overlay_color", "#09090b") or "#09090b"),
        "overlay_bg": str(f.get("overlay_bg", "#ffffff") or "#ffffff"),
        "overlay_size": max(20, min(96, int(f.get("overlay_size", 42) or 42))),
        "overlay_y_pct": max(5.0, min(95.0, float(f.get("overlay_y_pct", 46) or 46))),
    }

    with _LOCK:
        _JOBS[job_id] = {
            "id": job_id,
            "status": "running",
            "progress": 5,
            "stage": "Starting",
            "logs": [f"[{time.strftime('%H:%M:%S')}] Sludge job {job_id} queued."],
            "outputs": [],
            "error": "",
        }
    threading.Thread(target=_sludge_job_worker, args=(job_id, cfg, main_path), daemon=True).start()
    return jsonify({"ok": True, "job_id": job_id})


@sludge_bp.route("/api/sludge/status/<job_id>", methods=["GET"])
def sludge_status(job_id: str):
    with _LOCK:
        job = _JOBS.get(job_id)
        if not job:
            return jsonify({"ok": False, "error": "Job not found"}), 404
        return jsonify({"ok": True, **job})


@sludge_bp.route("/api/sludge/media/<job_id>/<path:filename>", methods=["GET"])
def sludge_media(job_id: str, filename: str):
    safe_job = Path(job_id).name
    safe_file = Path(filename).name
    p = JOBS_DIR / safe_job / "outputs" / safe_file
    if not p.is_file():
        return jsonify({"ok": False, "error": "Clip not found"}), 404
    return send_file(str(p), conditional=True)


@sludge_bp.route("/api/sludge/projects", methods=["GET"])
def sludge_projects():
    projects = []
    for d in sorted(JOBS_DIR.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
        if not d.is_dir() or not d.name.startswith("sludge_"):
            continue
        meta_path = d / "metadata.json"
        if not meta_path.is_file():
            continue
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            projects.append(meta)
        except Exception:
            continue
    return jsonify({"ok": True, "projects": projects})


@sludge_bp.route("/api/sludge/projects/<job_id>/rerender", methods=["POST"])
def sludge_rerender(job_id: str):
    safe_job = Path(job_id).name
    job_dir = JOBS_DIR / safe_job
    meta_path = job_dir / "metadata.json"
    if not meta_path.is_file():
        return jsonify({"ok": False, "error": "Sludge project not found"}), 404
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    main_path = job_dir / "input" / meta.get("main_video", "main.mp4")
    if not main_path.is_file():
        return jsonify({"ok": False, "error": "Original main video missing"}), 404

    data = request.get_json(silent=True) or {}
    cfg = dict(meta.get("config", {}))
    for k in (
        "bg_name", "bg_timing_mode", "bg_start_sec", "split_ratio", "swap_panels",
        "caption_color", "caption_outline", "caption_size", "caption_y_pct",
        "overlay_text", "overlay_color", "overlay_bg", "overlay_size", "overlay_y_pct",
    ):
        if k in data:
            cfg[k] = data[k]

    bg_path = CACHE_DIR / Path(str(cfg.get("bg_name") or "default_bg.mp4")).name
    if not bg_path.is_file():
        bg_path = None
    ffmpeg = _find_tool("ffmpeg")
    out_dir = job_dir / "outputs"
    out_dir.mkdir(parents=True, exist_ok=True)
    new_outputs = []
    for o in meta.get("outputs", []):
        out_path = out_dir / o["file"]
        bg_st = float(cfg.get("bg_start_sec", o.get("bg_start", 0.0)))
        if cfg.get("bg_timing_mode") == "random" and bg_path:
            bd = _probe_duration(bg_path)
            cd = max(1.0, float(o["end"]) - float(o["start"]))
            bg_st = round(random.uniform(0.0, max(0.0, bd - cd)), 2) if bd > cd else 0.0
        ok, err = _render_sludge_clip(
            ffmpeg=ffmpeg,
            main_path=main_path,
            bg_path=bg_path,
            out_path=out_path,
            clip_start=float(o["start"]),
            clip_end=float(o["end"]),
            bg_start=bg_st,
            split_ratio=int(cfg.get("split_ratio", 50)),
            swap_panels=bool(cfg.get("swap_panels", False)),
            overlay_text=str(cfg.get("overlay_text", "")),
            overlay_color=str(cfg.get("overlay_color", "#09090b")),
            overlay_bg=str(cfg.get("overlay_bg", "#ffffff")),
            overlay_size=int(cfg.get("overlay_size", 42)),
            overlay_y_pct=float(cfg.get("overlay_y_pct", 46)),
            ass_path=None,
        )
        if not ok:
            return jsonify({"ok": False, "error": err}), 500
        o["bg_start"] = bg_st
        o["url"] = f"/api/sludge/media/{safe_job}/{o['file']}?t={int(time.time())}"
        new_outputs.append(o)

    meta["config"] = cfg
    meta["outputs"] = new_outputs
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return jsonify({"ok": True, "project": meta})
