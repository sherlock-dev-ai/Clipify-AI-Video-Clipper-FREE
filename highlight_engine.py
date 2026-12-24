"""Unified variable-length highlight detection engine for Clipify AI (W6).

Used by Sludge Clips, exposed via /api/highlights/analyze, and mirrored in AndroidMediaProcessor.kt
so desktop & mobile never emit blind fixed-60s cuts.

Signals combined:
  1. Audio RMS energy & peak variance (FFmpeg 16 kHz mono PCM stream)
  2. Laughter / applause / excitement burst proxy (high-energy spectral/crest spikes)
  3. Speech rate (words per second) & hook/payoff punctuation from transcript
  4. Scene changes (OpenCV frame-diff histogram jumps, downsampled for speed)
  5. Optional Ollama LLM hook & payoff judgement (passes think=False for qwen3 models)

Boundaries:
  - Always snaps start & end to sentence boundaries and/or FFmpeg silencedetect gaps.
  - Variable clip length (default min_dur=20s, max_dur=60s, user-adjustable).
  - Never returns a fixed blind 60.0s window unless total video length <= max_dur.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import numpy as np
import requests


_EXCITEMENT_WORDS = {
    "insane", "crazy", "wait", "what", "no", "way", "bro", "omg", "lol",
    "haha", "laugh", "stop", "look", "secret", "finally", "best", "worst",
    "never", "always", "unbelievable", "actually", "literally", "shocking",
    "watch", "truth", "hack", "mistake", "wow", "damn", "holy", "win",
}
_SPONSOR_PENALTY_WORDS = {
    ".com", "sponsor", "promo", "discount", "code", "merch", "subscribe", "patreon", "link below",
}


def find_tool(name: str) -> str:
    root = Path(__file__).resolve().parent
    found = shutil.which(name)
    if found:
        return found
    for cand in (
        root / "tools" / "ffmpeg" / "ffmpeg-9.0.1-essentials_build" / "bin" / f"{name}.exe",
    ):
        if cand.is_file():
            return str(cand)
    for hit in root.rglob(f"{name}.exe"):
        return str(hit)
    return name


def probe_duration(video_path: Path) -> float:
    ffprobe = find_tool("ffprobe")
    try:
        out = subprocess.check_output(
            [
                ffprobe, "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(video_path),
            ],
            stderr=subprocess.DEVNULL,
            timeout=20,
        ).decode("utf-8", "ignore").strip()
        return max(0.0, float(out))
    except Exception:
        return 0.0


def find_silences(video_path: Path, noise_db: str = "-32dB", min_silence: float = 0.32) -> list[tuple[float, float]]:
    """Detect silence intervals using FFmpeg silencedetect."""
    ffmpeg = find_tool("ffmpeg")
    cmd = [
        ffmpeg, "-v", "info", "-i", str(video_path),
        "-af", f"silencedetect=noise={noise_db}:d={min_silence:.2f}",
        "-vn", "-f", "null", "-",
    ]
    kw: dict[str, Any] = {"stdout": subprocess.DEVNULL, "stderr": subprocess.PIPE, "text": True, "timeout": 120}
    if os.name == "nt":
        kw["creationflags"] = subprocess.CREATE_NO_WINDOW
    try:
        proc = subprocess.run(cmd, **kw)
        log = proc.stderr or ""
    except Exception:
        return []
    starts: list[float] = []
    intervals: list[tuple[float, float]] = []
    for line in log.splitlines():
        m_s = re.search(r"silence_start:\s*([0-9.]+)", line)
        if m_s:
            starts.append(float(m_s.group(1)))
            continue
        m_e = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m_e and starts:
            st = starts.pop(0)
            en = float(m_e.group(1))
            if en > st:
                intervals.append((round(st, 3), round(en, 3)))
    return intervals


def compute_audio_features(video_path: Path, duration: float, bin_sec: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    """Return (rms_per_bin, burst_per_bin) arrays sampled from 16kHz mono PCM via FFmpeg."""
    n_bins = max(1, int(math.ceil(max(1.0, duration) / bin_sec)))
    ffmpeg = find_tool("ffmpeg")
    sr = 8000
    cmd = [
        ffmpeg, "-v", "error", "-i", str(video_path),
        "-vn", "-ac", "1", "-ar", str(sr),
        "-f", "s16le", "-",
    ]
    kw: dict[str, Any] = {"stdout": subprocess.PIPE, "stderr": subprocess.DEVNULL, "timeout": 120}
    if os.name == "nt":
        kw["creationflags"] = subprocess.CREATE_NO_WINDOW
    try:
        proc = subprocess.run(cmd, **kw)
        raw = proc.stdout or b""
    except Exception:
        return np.zeros(n_bins, dtype=np.float32), np.zeros(n_bins, dtype=np.float32)

    if len(raw) < 2:
        return np.zeros(n_bins, dtype=np.float32), np.zeros(n_bins, dtype=np.float32)

    samples = np.frombuffer(raw[: len(raw) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768.0
    per_bin = max(1, int(sr * bin_sec))
    rms = np.zeros(n_bins, dtype=np.float32)
    burst = np.zeros(n_bins, dtype=np.float32)
    for i in range(n_bins):
        seg = samples[i * per_bin : (i + 1) * per_bin]
        if seg.size == 0:
            continue
        r = float(np.sqrt(np.mean(seg * seg)))
        rms[i] = r
        # Laughter/applause/reaction proxy: high peak-to-mean amplitude density + sudden jumps
        peak = float(np.max(np.abs(seg)))
        env = np.abs(seg[::160]) if seg.size > 160 else np.abs(seg)
        env_var = float(np.std(env))
        burst[i] = env_var * 2.5 + (peak - r) * 0.4
    return rms, burst


def compute_scene_changes(video_path: Path, duration: float, sample_fps: float = 0.5) -> list[float]:
    """Detect visual scene transitions rapidly via FFmpeg keyframe-only scene filter (bounded timeout)."""
    ffmpeg = find_tool("ffmpeg")
    scan_dur = min(max(30.0, duration), 300.0)
    cmd = [
        ffmpeg, "-v", "info", "-threads", "2", "-skip_frame", "nokey", "-t", f"{scan_dur:.0f}",
        "-i", str(video_path),
        "-vf", "scale=64:36,select='gt(scene,0.28)',showinfo",
        "-an", "-f", "null", "-",
    ]
    kw: dict[str, Any] = {"stdout": subprocess.DEVNULL, "stderr": subprocess.PIPE, "text": True, "timeout": 18}
    if os.name == "nt":
        kw["creationflags"] = subprocess.CREATE_NO_WINDOW
    try:
        proc = subprocess.run(cmd, **kw)
        log = proc.stderr or ""
        cuts = [round(float(m.group(1)), 2) for m in re.finditer(r"pts_time:([0-9.]+)", log)]
        return cuts
    except Exception:
        return []


def transcribe_segments(video_path: Path, model_size: str = "tiny") -> list[dict[str, Any]]:
    """Transcribe word & segment timestamps via faster_whisper using a fast 16kHz mono WAV."""
    try:
        from faster_whisper import WhisperModel
    except Exception:
        return []
    import tempfile

    ffmpeg = find_tool("ffmpeg")
    wav_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            wav_path = Path(tf.name)
        cmd = [
            ffmpeg, "-y", "-v", "error", "-i", str(video_path),
            "-vn", "-ac", "1", "-ar", "16000", "-f", "wav", str(wav_path),
        ]
        kw: dict[str, Any] = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "timeout": 90}
        if os.name == "nt":
            kw["creationflags"] = subprocess.CREATE_NO_WINDOW
        subprocess.run(cmd, **kw)
        src = str(wav_path) if wav_path.is_file() and wav_path.stat().st_size > 1000 else str(video_path)

        try:
            model = WhisperModel(model_size, device="cpu", compute_type="int8", local_files_only=True)
        except Exception:
            model = WhisperModel(model_size, device="cpu", compute_type="int8")

        segs_iter, _ = model.transcribe(
            src,
            word_timestamps=True,
            vad_filter=True,
            beam_size=1,
            condition_on_previous_text=False,
        )
        out: list[dict[str, Any]] = []
        for s in segs_iter:
            txt = (s.text or "").strip()
            if not txt:
                continue
            words = [
                {"word": (w.word or "").strip(), "start": float(w.start), "end": float(w.end)}
                for w in (s.words or [])
                if (w.word or "").strip()
            ]
            out.append({
                "start": round(float(s.start), 3),
                "end": round(float(s.end), 3),
                "text": txt,
                "words": words,
            })
        return out
    except Exception:
        return []
    finally:
        if wav_path and wav_path.is_file():
            try:
                wav_path.unlink()
            except Exception:
                pass


def _nearest_silence_cut(t: float, silences: list[tuple[float, float]], lo: float, hi: float, prefer: str = "mid") -> float | None:
    best = None
    best_dist = 1e9
    for st, en in silences:
        pt = st + 0.08 if prefer == "end" else en - 0.08 if prefer == "start" else (st + en) / 2.0
        pt = max(st, min(en, pt))
        if lo <= pt <= hi:
            dist = abs(pt - t)
            if dist < best_dist:
                best_dist = dist
                best = pt
    return best


def snap_window_boundaries(
    raw_start: float,
    raw_end: float,
    duration: float,
    min_dur: float,
    max_dur: float,
    silences: list[tuple[float, float]],
    segments: list[dict[str, Any]],
) -> tuple[float, float, bool]:
    """Snap start & end strictly to sentence ends or silence gaps so we never cut mid-word."""
    snapped = False
    st = max(0.0, raw_start)
    en = min(duration, raw_end)

    if segments:
        # Pick sentence start closest to raw_start
        cand_starts = [float(s["start"]) for s in segments if abs(float(s["start"]) - raw_start) <= 7.0]
        if cand_starts:
            st = max(0.0, min(cand_starts, key=lambda x: abs(x - raw_start)) - 0.12)
            snapped = True
        # Pick sentence end producing variable clip duration inside [min_dur, max_dur]
        cand_ends = [
            float(s["end"])
            for s in segments
            if (st + min_dur) <= float(s["end"]) <= min(duration, st + max_dur)
        ]
        if cand_ends:
            en = min(duration, min(cand_ends, key=lambda x: abs(x - raw_end)) + 0.15)
            snapped = True
        else:
            # Fallback: nearest sentence end after min_dur
            later = [float(s["end"]) for s in segments if float(s["end"]) >= st + min_dur * 0.7]
            if later:
                en = min(duration, later[0] + 0.15)
                snapped = True
    else:
        s_cut = _nearest_silence_cut(raw_start, silences, max(0.0, raw_start - 5.0), raw_start + 5.0, prefer="start")
        if s_cut is not None:
            st = max(0.0, s_cut)
            snapped = True
        e_lo = max(st + min_dur, raw_end - 8.0)
        e_hi = min(duration, st + max_dur)
        e_cut = _nearest_silence_cut(raw_end, silences, e_lo, e_hi, prefer="end")
        if e_cut is not None:
            en = min(duration, e_cut)
            snapped = True

    # Safety: keep valid duration bounds
    if en - st > max_dur:
        en = st + max_dur
    if en - st < min(min_dur, duration) and duration >= min_dur:
        if st + min_dur <= duration:
            en = st + min_dur
        else:
            st = max(0.0, duration - min_dur)
            en = duration
    return round(st, 2), round(en, 2), snapped


def _llm_judge_candidates(
    candidates: list[dict[str, Any]],
    ollama_url: str = "http://127.0.0.1:11434",
    model: str = "qwen3:4b",
) -> None:
    """Optionally boost scores & attach one-line hook/payoff reasons via local Ollama."""
    with_text = [c for c in candidates[:6] if c.get("transcript")]
    if not with_text:
        return
    digest = "\n".join(
        f"[{i}] ({c['start']:.1f}s-{c['end']:.1f}s): {c['transcript'][:240]}"
        for i, c in enumerate(with_text)
    )
    prompt = (
        "Score each short-video clip candidate for viral hook and payoff (0 to 10) "
        "and give a crisp <=12-word reason. Return ONLY a JSON array like "
        '[{"i":0,"score":8.5,"reason":"Strong hook question with surprising payoff"}].\n'
        + digest
    )
    try:
        resp = requests.post(
            f"{ollama_url.rstrip('/')}/api/chat",
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "think": False,
                "stream": False,
                "options": {"temperature": 0.2, "num_predict": 320},
            },
            timeout=25,
        )
        if resp.status_code != 200:
            return
        content = ((resp.json().get("message") or {}).get("content") or "").strip()
        m = re.search(r"\[.*\]", content, re.S)
        if not m:
            return
        items = json.loads(m.group(0))
        if not isinstance(items, list):
            return
        for item in items:
            idx = item.get("i")
            if isinstance(idx, int) and 0 <= idx < len(with_text):
                llm_s = max(0.0, min(10.0, float(item.get("score", 5.0))))
                reason = str(item.get("reason") or "").strip()[:96]
                c = with_text[idx]
                c["signals"]["llm_hook"] = round(llm_s, 2)
                c["score"] = round(c["score"] * 0.65 + llm_s * 3.5, 2)
                if reason:
                    c["reason"] = reason
    except Exception:
        return


def _format_default_reason(signals: dict[str, float], mode: str, snapped: bool) -> str:
    reasons: list[str] = []
    if signals.get("energy", 0) >= 0.7:
        reasons.append("High speech energy")
    if signals.get("burst", 0) >= 0.65:
        reasons.append("strong reaction/laughter burst")
    if signals.get("speech_rate", 0) >= 2.6:
        reasons.append(f"fast pace ({signals['speech_rate']:.1f} w/s)")
    if signals.get("scene_rate", 0) >= 0.15:
        reasons.append("dynamic scene cuts")
    if signals.get("excite_hits", 0) >= 2:
        reasons.append("hook keywords")
    if not reasons:
        reasons.append("Strongest balanced vocal & visual segment")
    tail = " (clean sentence/silence cut)" if snapped else ""
    prefix = f"[{mode.title()}] " if mode else ""
    txt = prefix + ", ".join(reasons[:2]) + tail
    return txt[:120]


def find_best_highlights(
    video_path: Path | str,
    *,
    count: int = 3,
    min_dur: float = 20.0,
    max_dur: float = 60.0,
    mode: str = "create",
    use_whisper: bool = True,
    use_llm: bool = True,
    whisper_model: str = "tiny",
    ollama_model: str = "qwen3:4b",
    segments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Find variable-length highlight clips with scores, reasons, and clean cut boundaries."""
    vpath = Path(video_path)
    duration = probe_duration(vpath)
    min_d = max(5.0, min(180.0, float(min_dur)))
    raw_max_d = max(min_d, min(180.0, float(max_dur)))
    if duration > min_d + 2.0 and raw_max_d <= min_d:
        max_d = min(180.0, min_d + 2.0)
    else:
        max_d = raw_max_d
    count = max(1, min(10, int(count)))

    if duration <= 1.0:
        return {"duration": duration, "segments": [], "silences": [], "clips": []}

    if duration <= max_d and count == 1:
        silences = find_silences(vpath)
        segs = segments if segments is not None else (transcribe_segments(vpath, whisper_model) if use_whisper else [])
        return {
            "duration": round(duration, 2),
            "segments": segs,
            "silences": silences,
            "clips": [{
                "start": 0.0,
                "end": round(duration, 2),
                "duration": round(duration, 2),
                "score": 8.0,
                "reason": "Full source fits within target short length",
                "mode": mode,
                "snapped": True,
                "signals": {"energy": 1.0, "burst": 0.5, "speech_rate": 0.0, "scene_rate": 0.0, "excite_hits": 0},
                "transcript": " ".join(s.get("text", "") for s in segs).strip(),
            }],
        }

    silences = find_silences(vpath)
    rms, burst = compute_audio_features(vpath, duration, bin_sec=1.0)
    scenes = compute_scene_changes(vpath, duration, sample_fps=0.5)
    segs = segments if segments is not None else (transcribe_segments(vpath, whisper_model) if use_whisper else [])

    rms_norm = rms / max(1e-5, float(np.percentile(rms, 95))) if rms.size else rms
    burst_norm = burst / max(1e-5, float(np.percentile(burst, 95))) if burst.size else burst

    # Generate diverse variable-length windows anchored on energy peaks & sentence starts
    anchors: list[float] = []
    if segs:
        for i, s in enumerate(segs):
            if i == 0 or float(s["start"]) - anchors[-1] >= 8.0:
                anchors.append(float(s["start"]))
    else:
        step = max(8.0, min(18.0, duration / 24.0))
        t = 0.0
        while t < max(1.0, duration - min_d):
            anchors.append(t)
            t += step

    # Build variable target durations (spread across [min_d, max_d], mode-biased)
    mode_ratios = {
        "sludge": (0.35, 0.58, 0.78),
        "instant": (0.40, 0.65, 0.90),
        "create": (0.30, 0.55, 0.85),
    }.get(mode.lower(), (0.35, 0.60, 0.85))

    candidates: list[dict[str, Any]] = []
    for idx, anchor in enumerate(anchors):
        ratio = mode_ratios[idx % len(mode_ratios)]
        ideal_len = min_d + (max_d - min_d) * ratio
        st, en, snapped = snap_window_boundaries(
            anchor,
            min(duration, anchor + ideal_len),
            duration,
            min_d,
            max_d,
            silences,
            segs,
        )
        cdur = max(1.0, en - st)
        b0, b1 = int(st), max(int(st) + 1, min(len(rms_norm), int(math.ceil(en))))
        e_score = float(np.mean(rms_norm[b0:b1])) if b1 > b0 else 0.0
        b_score = float(np.percentile(burst_norm[b0:b1], 85)) if b1 > b0 else 0.0
        s_cuts = sum(1 for sc in scenes if st <= sc <= en)
        s_rate = s_cuts / cdur

        win_segs = [s for s in segs if float(s["end"]) > st and float(s["start"]) < en]
        text = " ".join(s.get("text", "") for s in win_segs).strip()
        words = re.findall(r"[a-zA-Z']+", text.lower())
        wps = len(words) / cdur
        excite_hits = sum(1 for w in words if w in _EXCITEMENT_WORDS) + text.count("!") + text.count("?")
        lower_txt = text.lower()
        sponsor_hits = sum(1 for kw in _SPONSOR_PENALTY_WORDS if kw in lower_txt)

        # Weighted composite score (0..100 scale clamped for readability)
        comp = (
            min(1.3, e_score) * 28.0
            + min(1.3, b_score) * 20.0
            + min(4.0, wps) * 6.5
            + min(0.5, s_rate) * 32.0
            + min(8, excite_hits) * 2.4
            + (4.0 if snapped else 0.0)
            - min(2, sponsor_hits) * 14.0
        )
        # Mode nuance: sludge favors punchy faster reaction clips; instant favors clean hook pacing
        if mode.lower() == "sludge" and cdur <= 48.0:
            comp += 4.5
        if mode.lower() == "instant" and wps >= 1.8:
            comp += 3.0

        signals = {
            "energy": round(e_score, 3),
            "burst": round(b_score, 3),
            "speech_rate": round(wps, 2),
            "scene_rate": round(s_rate, 3),
            "excite_hits": int(excite_hits),
        }
        candidates.append({
            "start": st,
            "end": en,
            "duration": round(cdur, 2),
            "score": round(min(99.0, comp), 2),
            "reason": _format_default_reason(signals, mode, snapped),
            "mode": mode,
            "snapped": snapped,
            "signals": signals,
            "transcript": text,
        })

    candidates.sort(key=lambda c: c["score"], reverse=True)
    if use_llm and segs and candidates:
        _llm_judge_candidates(candidates, model=ollama_model)
        candidates.sort(key=lambda c: c["score"], reverse=True)

    # Greedy non-overlapping selection (keeps clip start times diverse!)
    chosen: list[dict[str, Any]] = []
    for cand in candidates:
        if len(chosen) >= count:
            break
        overlaps = any(
            not (cand["end"] <= prev["start"] + 1.5 or cand["start"] >= prev["end"] - 1.5)
            for prev in chosen
        )
        if not overlaps:
            chosen.append(cand)

    # Fallback if video is short and non-overlapping couldn't fill count
    if not chosen and candidates:
        chosen = candidates[:1]

    return {
        "duration": round(duration, 2),
        "segments": segs,
        "silences": silences,
        "clips": chosen,
    }
