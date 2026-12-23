"""Animated Stories service for Clipify, powered by animated-stories-kit-v3.

Idea -> complete story JSON (local Ollama or Hugging Face Cloud) -> 9:16 animated video
(720x1280, 24fps, AAC audio) with 2D / 2.5D look toggle, invented cast per story,
mood-matched palettes/voices/music, title & "The End" cards, full user caption controls,
and /restyle re-rendering without regenerating the story.
"""
from __future__ import annotations

import glob
import json
import math
import os
import random
import shutil
import subprocess
import threading
import time
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable

import numpy as np
import requests
import soundfile as sf
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import story_visuals

# ---------------------------------------------------------------------------
# Constants (9:16 enforced in code and tests)
# ---------------------------------------------------------------------------

W, H, FPS, LW, LH, FLOOR = 720, 1280, 24, 840, 1400, 1130
assert W * 16 == H * 9, "Videos must be 9:16"

PLACES = list(story_visuals.LOCATIONS) + ["room", "hall", "meadow"]
KINDS = ["human", "ghost", "animal", "robot", "blob"]
ACTIONS = ["idle", "walk", "run", "wave", "point", "knock", "zoom", "scare"]
EYES = ["round", "hollow", "glow", "dots"]
HAIR = ["short", "long", "bun", "none"]
EARS = ["none", "cat", "long", "round"]
STYLES = ["2d", "2.5d"]
BEATS = ["setup", "turn", "climax", "ending"]
FLAT = [False]

DEFAULT_OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:4b")
DEFAULT_OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")

_ROOT_DIR = Path(__file__).resolve().parent
_V3_EXAMPLES = _ROOT_DIR / "animated-stories-kit-v3" / "animated-stories-kit-v3" / "examples"
_LEGACY_ASSETS = _ROOT_DIR / "jobs" / "_stories" / "assets"
_STATIC_FONTS = _ROOT_DIR / "static" / "fonts"

KOKORO_BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FONTS: dict[str, tuple[str, str]] = dict(story_visuals.FONTS_V4)

# One entry per mood: palette, caption font, narrator voice and music chord.
MOODS: dict[str, dict[str, Any]] = {
    "horror": dict(
        sky=((34, 34, 78), (10, 8, 26)),
        wall=(40, 34, 70),
        ground=(18, 12, 18),
        light=(150, 170, 230),
        tree=(12, 22, 26),
        accent=(190, 30, 40),
        font="creepster",
        size=58,
        voice="bm_george",
        speed=0.9,
        music=(46, 49, 97),
        cel="moon",
        vig=1.9,
    ),
    "calm": dict(
        sky=((255, 206, 160), (150, 170, 225)),
        wall=(236, 210, 190),
        ground=(124, 150, 110),
        light=(255, 226, 170),
        tree=(70, 140, 100),
        accent=(240, 150, 140),
        font="poppins",
        size=46,
        voice="af_heart",
        speed=0.9,
        music=(196, 262, 330),
        cel="sun",
        vig=1.1,
    ),
    "adventure": dict(
        sky=((70, 160, 240), (250, 225, 160)),
        wall=(190, 150, 110),
        ground=(96, 140, 70),
        light=(255, 240, 190),
        tree=(40, 150, 80),
        accent=(250, 120, 40),
        font="poppins",
        size=46,
        voice="am_adam",
        speed=1.0,
        music=(110, 165, 220),
        cel="sun",
        vig=1.2,
    ),
    "comedy": dict(
        sky=((255, 220, 120), (255, 140, 170)),
        wall=(255, 230, 170),
        ground=(120, 200, 140),
        light=(255, 255, 200),
        tree=(90, 190, 100),
        accent=(255, 90, 120),
        font="poppins",
        size=46,
        voice="af_bella",
        speed=1.05,
        music=(262, 330, 392),
        cel="sun",
        vig=1.0,
    ),
    "mystery": dict(
        sky=((60, 70, 110), (20, 24, 44)),
        wall=(52, 56, 84),
        ground=(28, 28, 40),
        light=(255, 200, 120),
        tree=(24, 52, 60),
        accent=(240, 180, 80),
        font="poppins",
        size=46,
        voice="bf_emma",
        speed=0.92,
        music=(55, 82, 98),
        cel="moon",
        vig=1.6,
    ),
}

# Legacy Clipify metadata kept for app.py / VIP / Models Hub integration
STORY_VOICES = [
    {"id": "af_heart", "label": "Heart (Female · Warm)"},
    {"id": "af_bella", "label": "Bella (Female · Storyteller)"},
    {"id": "af_sarah", "label": "Sarah (Female · Crisp)"},
    {"id": "bf_emma", "label": "Emma (British Female)"},
    {"id": "am_adam", "label": "Adam (Male · Deep)"},
    {"id": "am_onyx", "label": "Onyx (Male · Dark)"},
    {"id": "am_fenrir", "label": "Fenrir (Male · Intense)"},
    {"id": "bm_george", "label": "George (British Male)"},
]

STORY_FONTS = list(FONTS.keys())

VISUAL_STYLES = [
    {"id": "auto", "label": "Auto (Match Story Idea)"},
    {"id": "horror", "label": "Horror"},
    {"id": "calm", "label": "Calm"},
    {"id": "adventure", "label": "Adventure"},
    {"id": "comedy", "label": "Comedy"},
    {"id": "mystery", "label": "Mystery"},
]

TOP_CLOUD_MODELS = [
    {"id": "Qwen/Qwen2.5-72B-Instruct", "label": "Qwen 2.5 72B Instruct"},
    {"id": "meta-llama/Llama-3.3-70B-Instruct", "label": "Llama 3.3 70B Instruct"},
    {"id": "deepseek-ai/DeepSeek-R1", "label": "DeepSeek R1"},
    {"id": "deepseek-ai/DeepSeek-V3", "label": "DeepSeek V3"},
    {"id": "Qwen/QwQ-32B", "label": "QwQ 32B Reasoning"},
    {"id": "google/gemma-2-27b-it", "label": "Gemma 2 27B IT"},
    {"id": "mistralai/Mistral-Small-24B-Instruct-2501", "label": "Mistral Small 24B"},
    {"id": "Qwen/Qwen2.5-Coder-32B-Instruct", "label": "Qwen 2.5 32B Instruct"},
    {"id": "microsoft/Phi-4", "label": "Microsoft Phi-4"},
    {"id": "NousResearch/Hermes-3-Llama-3.1-8B", "label": "Hermes 3 Llama 8B"},
]

STORY_COOLDOWN_SECONDS = 3600
MAX_WAITING = 3
MAX_PER_USER_ACTIVE = 2
RATE_LIMIT_PER_MIN = 8
MAX_FILE_AGE_SECONDS = 86400 * 7  # keep user stories for 7 days

_JOBS_LOCK = threading.Lock()
_POOL = ThreadPoolExecutor(max_workers=1)
_USER_RATE_HITS: dict[str, list[float]] = {}
_KOKORO_PIPELINE = None
_KOKORO_LOCK = threading.Lock()


# ---------------------------------------------------------------------------
# Paths, Persistence & Purge
# ---------------------------------------------------------------------------

def _stories_root(base_dir: Path | None = None) -> Path:
    env_out = os.getenv("STORY_OUTPUT", "").strip()
    if env_out:
        p = Path(env_out)
    elif base_dir is not None:
        p = Path(base_dir)
    else:
        p = _ROOT_DIR / "jobs" / "_stories"
    p.mkdir(parents=True, exist_ok=True)
    return p


def _assets_dir(root: Path | None = None) -> Path:
    env_assets = os.getenv("STORY_ASSETS", "").strip()
    if env_assets:
        p = Path(env_assets)
    elif root is not None:
        p = Path(root) / "assets"
    else:
        p = _LEGACY_ASSETS
    p.mkdir(parents=True, exist_ok=True)
    return p


def _jobs_index_path(root: Path) -> Path:
    return root / "jobs.json"


def _story_json_path(root: Path, job_id: str) -> Path:
    return root / f"{job_id}.story.json"


def _load_jobs(root: Path) -> dict[str, dict[str, Any]]:
    idx = _jobs_index_path(root)
    if not idx.is_file():
        return {}
    try:
        data = json.loads(idx.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_jobs(root: Path, jobs: dict[str, dict[str, Any]]) -> None:
    idx = _jobs_index_path(root)
    idx.parent.mkdir(parents=True, exist_ok=True)
    tmp = idx.with_suffix(".tmp")
    tmp.write_text(json.dumps(jobs, indent=2), encoding="utf-8")
    tmp.replace(idx)


def purge_old_files(root: Path, max_age: int = MAX_FILE_AGE_SECONDS) -> int:
    removed = 0
    now = time.time()
    for p in list(root.iterdir()):
        if not p.is_file():
            continue
        if p.name == "jobs.json":
            continue
        if p.suffix in (".mp4", ".wav") or p.name.endswith(".story.json"):
            try:
                if now - p.stat().st_mtime > max_age:
                    p.unlink(missing_ok=True)
                    removed += 1
            except Exception:
                pass
    return removed


def _check_rate_limit(user_id: str) -> bool:
    now = time.time()
    hits = [t for t in _USER_RATE_HITS.get(user_id, []) if now - t < 60.0]
    if len(hits) >= RATE_LIMIT_PER_MIN:
        _USER_RATE_HITS[user_id] = hits
        return False
    hits.append(now)
    _USER_RATE_HITS[user_id] = hits
    return True


def _resolve_ffmpeg(ffmpeg_bin: str | None = None) -> str:
    if ffmpeg_bin and Path(ffmpeg_bin).is_file():
        return ffmpeg_bin
    bundled = _ROOT_DIR / "tools" / "ffmpeg" / "ffmpeg-9.0.1-essentials_build" / "bin" / "ffmpeg.exe"
    if bundled.is_file():
        return str(bundled)
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        pass
    found = shutil.which("ffmpeg")
    if found:
        return found
    return ffmpeg_bin or "ffmpeg"


# ---------------------------------------------------------------------------
# Mood Resolution, Validation, Completeness Guard & Captions (exact v3)
# ---------------------------------------------------------------------------

def resolve_mood(requested: str, idea: str = "") -> str:
    req = (requested or "auto").strip().lower()
    if req in MOODS:
        return req
    # Friendly aliases from older UI presets
    alias = {
        "sci_fi": "adventure",
        "scifi": "adventure",
        "fantasy": "adventure",
        "noir": "mystery",
        "blood_moon": "horror",
        "vhs_cold": "horror",
        "thriller": "mystery",
        "peaceful": "calm",
        "fun": "comedy",
    }
    if req in alias:
        return alias[req]

    text = (idea or "").lower()
    if any(k in text for k in ("ghost", "haunt", "3 am", "3am", "knock", "blood", "scream", "demon", "wardrobe", "nightmare", "monster", "zombie", "horror", "creepy", "shadow", "dark forest")):
        return "horror"
    if any(k in text for k in ("funny", "laugh", "cow", "sock", "pizza", "dog", "cat", "prank", "silly", "comedy", "hilarious", "goofy", "banana", "flying")):
        return "comedy"
    if any(k in text for k in ("clue", "detective", "sherlock", "murder", "mystery", "secret", "missing", "stopped", "clock", "disappear", "case", "investigat", "puzzle")):
        return "mystery"
    if any(k in text for k in ("treasure", "map", "dragon", "quest", "robot", "mars", "space", "explore", "island", "cave", "bridge", "adventure", "castle", "starship", "journey")):
        return "adventure"
    if any(k in text for k in ("sleep", "quiet", "peace", "sunrise", "sunset", "morning", "lake", "ocean", "whale", "lantern", "calm", "gentle", "meadow", "cozy", "breeze")):
        return "calm"
    return "mystery"


def resolve_atmosphere(requested: str, idea: str = "") -> str:
    """Backwards-compatible alias used by older Clipify tests/callers."""
    return resolve_mood(requested, idea)


def hex_ok(v: Any, d: str) -> str:
    if isinstance(v, str) and len(v) == 7 and v[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in v[1:]):
        return v
    return d


def clean_caption(c: Any, mood: str = "calm") -> dict[str, Any]:
    c = c if isinstance(c, dict) else {}
    P = MOODS.get(mood, MOODS["calm"])

    def num(k: str, lo: float, hi: float, d: float) -> float:
        v = c.get(k)
        return min(hi, max(lo, float(v))) if isinstance(v, (int, float)) and not isinstance(v, bool) else d

    raw_font = str(c.get("font") or "").strip().lower().replace(" ", "_")
    font = raw_font if raw_font in FONTS else P["font"]
    return dict(
        font=font,
        size=int(num("size", 28, 96, P["size"])),
        color=hex_ok(c.get("color"), "#faf5eb"),
        stroke_color=hex_ok(c.get("stroke_color"), "#000000"),
        stroke_width=int(num("stroke_width", 0, 12, 6)),
        y=num("y", 8, 80, 12),
        uppercase=bool(c.get("uppercase", False)),
        box=bool(c.get("box", False)),
        words=int(num("words", 3, 10, 7)),
    )


def clean(data: Any) -> dict[str, Any]:
    """Validate and sanitize model output (never trusted). Enforces ghost & scare horror-only."""
    if not isinstance(data, dict):
        raise ValueError("Story must be a JSON object.")
    mood = data.get("mood") if data.get("mood") in MOODS else "mystery"
    cast: list[dict[str, Any]] = []
    seen: set[str] = set()
    for c in (data.get("cast") if isinstance(data.get("cast"), list) else [])[:4]:
        if not isinstance(c, dict):
            continue
        cid = str(c.get("id", "")).strip()
        if not cid or cid in seen:
            continue
        col = c.get("color") if isinstance(c.get("color"), str) and len(c["color"]) == 7 and c["color"][0] == "#" else "#8899aa"
        try:
            int(col[1:], 16)
        except ValueError:
            col = "#8899aa"
        kind = c.get("kind") if c.get("kind") in KINDS else KINDS[0]
        if kind == "ghost" and mood != "horror":
            kind = "blob"
        pick = lambda k, ok: c.get(k) if c.get(k) in ok else ok[0]
        try:
            size = min(1.5, max(0.6, float(c.get("size", 1))))
        except (TypeError, ValueError):
            size = 1.0
        seen.add(cid)
        cast.append(
            dict(
                id=cid,
                name=str(c.get("name", cid))[:30],
                kind=kind,
                color=col,
                hair=pick("hair", HAIR),
                ears=pick("ears", EARS),
                eyes=pick("eyes", EYES) if c.get("eyes") else ("hollow" if kind == "ghost" else "round"),
                size=size,
                grin=bool(c.get("grin")),
            )
        )
    if not cast:
        raise ValueError("The story has no characters.")
    scenes: list[dict[str, Any]] = []
    for s in (data.get("scenes") if isinstance(data.get("scenes"), list) else []):
        if not isinstance(s, dict) or not isinstance(s.get("text"), str) or not s["text"].strip():
            continue
        raw_who = s.get("who") if isinstance(s.get("who"), list) else [s.get("who")]
        who = [w for w in raw_who if w in seen] or [cast[0]["id"]]
        act = s.get("action") if s.get("action") in ACTIONS else "idle"
        if act == "scare" and mood != "horror":
            act = "zoom"
        text = s["text"].strip()[:170]
        text += "" if text[-1] in ".!?…\"'”" else "."
        sc_raw = dict(
            text=text,
            beat=s.get("beat") if s.get("beat") in BEATS else "turn",
            place=s.get("location") or s.get("place") or "bedroom",
            location=s.get("location") or s.get("place") or "bedroom",
            time_of_day=s.get("time_of_day"),
            lighting=s.get("lighting"),
            camera=s.get("camera"),
            props=s.get("props") if isinstance(s.get("props"), list) else [],
            who=who[:4],
            action=act,
        )
        scenes.append(story_visuals.enrich_scene_visuals(sc_raw, mood=mood, idx=len(scenes)))
    if len(scenes) < 3:
        raise ValueError("The story needs at least 3 scenes.")
    return story_visuals.enforce_variety(dict(title=str(data.get("title", "Untitled"))[:40], mood=mood, cast=cast, scenes=scenes[:14]))


def check_complete(st: dict[str, Any]) -> None:
    """A story must finish: enough scenes, a closing 'ending' scene, and no cut-off sentences."""
    sc = st["scenes"]
    if len(sc) < 6:
        raise ValueError("The story is too short (need at least 6 scenes).")
    if sc[-1]["beat"] != "ending":
        raise ValueError("The last scene must be an ending that resolves the story.")
    if len(sc[-1]["text"].split()) < 3:
        raise ValueError("The ending is too short.")


def examples() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    if _V3_EXAMPLES.is_dir():
        for f in sorted(glob.glob(str(_V3_EXAMPLES / "*.json"))):
            try:
                with open(f, encoding="utf-8") as fh:
                    s = clean(json.load(fh))
                    out[s["mood"]] = s
            except Exception:
                pass
    return out


# ---------------------------------------------------------------------------
# Story Generation (Ollama + Hugging Face Cloud, with retry & ending repair)
# ---------------------------------------------------------------------------

def _extract_json_object(raw: str) -> dict[str, Any]:
    s = (raw or "").strip()
    if s.startswith("```"):
        lines = [ln for ln in s.splitlines() if not ln.strip().startswith("```")]
        s = "\n".join(lines).strip()
    try:
        return json.loads(s)
    except json.JSONDecodeError:
        a = s.find("{")
        b = s.rfind("}")
        if a != -1 and b > a:
            return json.loads(s[a : b + 1])
        raise


def _llm_call(
    prompt: str,
    attempt: int,
    *,
    provider: str = "ollama",
    model: str | None = None,
    ollama_url: str | None = None,
    hf_token: str = "",
    hf_model: str = "Qwen/Qwen2.5-72B-Instruct",
) -> dict[str, Any]:
    if provider == "huggingface":
        tok = (hf_token or os.getenv("HF_TOKEN", "")).strip()
        if not tok:
            raise RuntimeError("Hugging Face API token is not configured. Add it in Models Hub or switch to Local Ollama.")
        resp = requests.post(
            "https://router.huggingface.co/v1/chat/completions",
            headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
            json={
                "model": hf_model,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.7 + 0.1 * attempt,
                "max_tokens": 2400,
                "response_format": {"type": "json_object"},
            },
            timeout=120,
        )
        resp.raise_for_status()
        content = (((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content")) or ""
        return _extract_json_object(content)

    base = (ollama_url or DEFAULT_OLLAMA_URL).rstrip("/")
    chosen = (model or DEFAULT_OLLAMA_MODEL).strip()
    gen_payload: dict[str, Any] = {
        "model": chosen,
        "prompt": prompt,
        "format": "json",
        "stream": False,
        "options": {"temperature": 0.8 + 0.1 * attempt, "num_predict": 4096, "num_ctx": 8192},
    }
    if "qwen3" in chosen.lower():
        gen_payload["think"] = False
    r = requests.post(
        base + "/api/generate",
        timeout=600,
        json=gen_payload,
    )
    r.raise_for_status()
    j = r.json()
    if j.get("done_reason") == "length":
        raise ValueError("The model ran out of space before finishing the story.")
    return _extract_json_object(j.get("response", ""))


def story(
    idea: str,
    mood: str = "auto",
    tries: int = 3,
    *,
    provider: str = "ollama",
    model: str | None = None,
    ollama_url: str | None = None,
    hf_token: str = "",
    hf_model: str = "Qwen/Qwen2.5-72B-Instruct",
) -> dict[str, Any]:
    target_mood = mood if mood in MOODS else (resolve_mood(mood, idea) if mood != "auto" else "auto")
    ex_map = examples()
    ref_mood = target_mood if target_mood in ex_map else resolve_mood("auto", idea)
    ref = ex_map.get(ref_mood) or next(iter(ex_map.values()), None)
    shape = json.dumps(
        {
            "title": "...",
            "mood": "|".join(MOODS),
            "cast": [
                {
                    "id": "x",
                    "name": "...",
                    "kind": "|".join(KINDS),
                    "color": "#rrggbb",
                    "hair": "|".join(HAIR),
                    "ears": "|".join(EARS),
                    "eyes": "|".join(EYES),
                    "size": 1.0,
                    "grin": False,
                }
            ],
            "scenes": [
                {
                    "text": "one or two short sentences",
                    "beat": "|".join(BEATS),
                    "location": "|".join(story_visuals.LOCATIONS),
                    "time_of_day": "|".join(story_visuals.TIMES_OF_DAY),
                    "lighting": "|".join(story_visuals.LIGHTINGS),
                    "camera": "|".join(story_visuals.CAMERAS),
                    "props": ["bed", "window", "clock"],
                    "who": ["id"],
                    "action": "|".join(ACTIONS),
                }
            ],
        }
    )
    mood_line = target_mood if target_mood != "auto" else f"choose the best mood from {', '.join(MOODS)} for this idea"
    ask = (
        f"Write an original short animated story about: {idea}\nMood: {mood_line}.\n"
        "First mentally outline title, cast, setup, turn, climax, and ending, then output the finished JSON.\n"
        "Rules: 8 to 12 scenes. Every scene has a beat (setup, turn, climax or ending). "
        "The LAST scene must have beat 'ending': a closing line that resolves the story. Never stop mid-story. "
        "Give EVERY scene a matching location, time_of_day, lighting, camera, and props (ONLY from allowed lists — if text mentions bed/wardrobe/window/mirror/door/etc., include that prop!). "
        "Vary locations, camera angles, and lighting so at least 4 distinct visual looks appear in a 9-scene story. "
        "Invent 2 or 3 NEW characters for this story; NEVER reuse names or plot of the example. "
        "A ghost belongs ONLY in horror. 'scare' belongs ONLY in horror. Reply with JSON only in this shape:\n"
        f"{shape}\nExample of the quality and JSON shape wanted (do not copy it):\n{json.dumps(ref)[:2400]}"
    )

    last: dict[str, Any] | None = None
    err: Exception | None = None
    for k in range(tries):
        try:
            prompt = ask + (f"\nYour previous answer was rejected: {err}. Fix that." if err else "")
            data = _llm_call(
                prompt,
                k,
                provider=provider,
                model=model,
                ollama_url=ollama_url,
                hf_token=hf_token,
                hf_model=hf_model,
            )
            if target_mood in MOODS:
                data["mood"] = target_mood
            elif data.get("mood") not in MOODS:
                data["mood"] = resolve_mood("auto", idea)
            last = clean(data)
            check_complete(last)
            return last
        except (ValueError, KeyError, json.JSONDecodeError) as e:
            err = e

    # Nearly done: ask only for the missing ending scene
    if last and len(last["scenes"]) >= 5 and last["scenes"][-1]["beat"] != "ending":
        try:
            fin_prompt = (
                "This story is unfinished:\n"
                + " ".join(s["text"] for s in last["scenes"])
                + "\nWrite ONE final scene that resolves it with a clear ending. Reply JSON only: "
                + json.dumps({"text": "...", "place": "|".join(PLACES), "who": [last["cast"][0]["id"]], "action": "idle"})
            )
            fin = _llm_call(
                fin_prompt,
                0,
                provider=provider,
                model=model,
                ollama_url=ollama_url,
                hf_token=hf_token,
                hf_model=hf_model,
            )
            fin["beat"] = "ending"
            last = clean(dict(last, scenes=last["scenes"] + [fin]))
            check_complete(last)
            return last
        except (ValueError, KeyError, json.JSONDecodeError, AttributeError) as e:
            err = e

    raise ValueError(f"The model didn't return a finished story: {err}")


def generate_story_scenes(
    idea: str,
    *,
    provider: str = "ollama",
    model: str | None = None,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    hf_token: str = "",
    hf_model: str = "Qwen/Qwen2.5-72B-Instruct",
    mood: str = "auto",
) -> list[dict[str, Any]]:
    """Convenience helper returning the sanitized scene list."""
    st = story(
        idea,
        mood=mood,
        provider=provider,
        model=model,
        ollama_url=ollama_url,
        hf_token=hf_token,
        hf_model=hf_model,
    )
    return st["scenes"]


# ---------------------------------------------------------------------------
# Fonts & Assets
# ---------------------------------------------------------------------------

def font_path(key: str, assets: Path | None = None) -> str:
    norm = key if key in FONTS else "poppins"
    fname, url_base = FONTS[norm]
    target_dir = assets or _assets_dir()
    local = target_dir / fname
    if local.is_file():
        return str(local)
    # Reuse already-cached Clipify fonts if available
    for alt_dir in (_LEGACY_ASSETS, _STATIC_FONTS):
        cand = alt_dir / fname
        if cand.is_file():
            try:
                shutil.copy2(cand, local)
                return str(local)
            except Exception:
                return str(cand)
    return str(local)


def fetch_font(key: str, assets: Path | None = None) -> str:
    if key not in FONTS:
        raise KeyError(f"Unknown font: {key}")
    target_dir = assets or _assets_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    fname, url_base = FONTS[key]
    p = Path(font_path(key, target_dir))
    if not p.is_file():
        part = str(p) + ".part"
        urllib.request.urlretrieve(url_base + fname, part)
        os.replace(part, p)
    return str(p)


def fetch_assets(assets: Path | None = None) -> None:
    target_dir = assets or _assets_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    for key in FONTS:
        try:
            fetch_font(key, target_dir)
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Drawing Engine: 2D (flat, static) vs 2.5D (shaded, parallax, depth blur)
# ---------------------------------------------------------------------------

def mul(c: tuple[int, int, int], k: float) -> tuple[int, int, int]:
    return tuple(max(0, min(255, int(v * k))) for v in c)  # type: ignore[return-value]


def E(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


def L(a: float, b: float, u: float) -> float:
    return a + (b - a) * u


def rgb(h: str) -> tuple[int, int, int]:
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))


@lru_cache(None)
def _ball(rx: int, ry: int, col: tuple[int, int, int], flat: bool) -> Image.Image:
    rx = max(2, int(rx))
    ry = max(2, int(ry))
    if flat:
        # 2D look: one flat colour with a darker outline, no shading
        im = Image.new("RGBA", (4 * rx, 4 * ry))
        d = ImageDraw.Draw(im)
        d.ellipse([0, 0, 4 * rx - 1, 4 * ry - 1], fill=mul(col, 0.45) + (255,))
        d.ellipse([10, 10, 4 * rx - 11, 4 * ry - 11], fill=tuple(col) + (255,))
        return im.resize((2 * rx, 2 * ry), Image.LANCZOS)
    y, x = np.mgrid[-ry:ry, -rx:rx].astype(float)
    r = (x / rx) ** 2 + (y / ry) ** 2
    lit = np.clip(1.08 - np.hypot(x / rx + 0.35, y / ry + 0.4) * 0.28, 0.72, 1.12)
    a = np.zeros((2 * ry, 2 * rx, 4), np.uint8)
    a[..., :3] = np.clip(np.array(col) * lit[..., None], 0, 255)
    a[..., 3] = np.clip((1 - r) * min(rx, ry) * 1.2 * 255 / 24, 0, 255)
    return Image.fromarray(a)


def ball(rx: int, ry: int, col: tuple[int, int, int]) -> Image.Image:
    return _ball(max(2, int(rx)), max(2, int(ry)), tuple(col), FLAT[0])


def put(l: Image.Image, s: Image.Image, x: float, y: float) -> None:
    l.alpha_composite(s, (int(x - s.width / 2), int(y - s.height / 2)))


@lru_cache(None)
def _backdrop(place: str, mood: str, flat: bool, variant: str = "default") -> tuple[Image.Image, Image.Image, Image.Image]:
    """Rich storybook vector backdrops matching the illustrated quality of story_example.mp4."""
    P = MOODS[mood]
    rnd = random.Random(f"{place}:{mood}:{variant}")
    far = Image.new("RGBA", (LW, LH))
    g = np.linspace(0, 1, LH)[:, None, None]
    sky = np.array(P["sky"][0]) * (1 - g) + np.array(P["sky"][1]) * g
    far.alpha_composite(Image.fromarray(np.repeat(sky, LW, 1).astype(np.uint8)).convert("RGBA"))
    fd = ImageDraw.Draw(far)
    if P["cel"] == "moon":
        for _ in range(55):
            sx, sy = rnd.randrange(LW), rnd.randrange(700)
            sr = 2 if rnd.random() < 0.8 else 3
            fd.ellipse([sx, sy, sx + sr, sy + sr], fill=(210, 220, 248, 220))
        if place not in ("room", "hall", "cave"):
            put(far, _ball(48, 48, (242, 242, 225), flat), 560, 290)
    elif place not in ("room", "hall", "cave"):
        put(far, _ball(72, 72, (255, 236, 165), flat), 540, 310)
    far = far if flat else far.filter(ImageFilter.GaussianBlur(1.5))

    m = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(m)
    wall, gr, lt = P["wall"], P["ground"], P["light"]

    if place in ("room", "hall"):
        # Textured interior wall + wood plank floorboards
        wcol = mul(wall, 0.72) if mood in ("horror", "mystery") else wall
        fcol = (18, 16, 20) if mood in ("horror", "mystery") else mul(gr, 0.88)
        d.rectangle([0, 0, W, 1020], fill=wcol)
        d.rectangle([0, 1014, W, 1026], fill=mul(wcol, 0.55))  # baseboard
        d.rectangle([0, 1020, W, H], fill=fcol)
        for fy in range(1060, H, 42):
            d.line([(0, fy), (W, fy)], fill=mul(fcol, 0.78), width=2)

    if place == "room":
        if variant == "wardrobe":
            # Open dark wooden wardrobe (like story_example.mp4 frame 5)
            d.rectangle([135, 295, 585, 1055], fill=(66, 42, 28), outline=(36, 22, 14), width=10)
            d.rectangle([175, 330, 545, 1035], fill=(5, 4, 8))  # deep shadow interior
            # Slightly ajar left & right wardrobe doors with brass handles
            d.polygon([(135, 295), (195, 330), (195, 1035), (135, 1055)], fill=(96, 62, 40), outline=(42, 26, 16), width=4)
            d.polygon([(585, 295), (525, 330), (525, 1035), (585, 1055)], fill=(96, 62, 40), outline=(42, 26, 16), width=4)
            d.rectangle([180, 620, 190, 700], fill=(212, 178, 92))
            d.rectangle([530, 620, 540, 700], fill=(212, 178, 92))
            d.rectangle([332, 950, 388, 998], fill=(32, 30, 38))  # small box inside
        elif variant == "door":
            # Closed bedroom door with warm under-door light crack & shadow feet
            d.rectangle([205, 280, 515, 1020], fill=(68, 42, 28), outline=(28, 16, 10), width=10)
            d.ellipse([448, 665, 480, 697], fill=(224, 192, 104))
            d.rectangle([205, 1012, 515, 1026], fill=(238, 206, 128))  # light leaking under door
            if mood == "horror":
                d.ellipse([268, 1009, 332, 1029], fill=(8, 6, 10))
                d.ellipse([388, 1009, 452, 1029], fill=(8, 6, 10))
            # Digital red clock on wall
            d.rounded_rectangle([60, 440, 200, 516], radius=12, fill=(10, 8, 12), outline=(40, 22, 26), width=3)
            fp_clk = font_path("creepster" if mood == "horror" else "poppins")
            clk_f = ImageFont.truetype(fp_clk, 42) if Path(fp_clk).is_file() else ImageFont.load_default()
            d.text((130, 478), "3:07" if mood == "horror" else "8:15", font=clk_f, fill=P["accent"] if mood == "horror" else lt, anchor="mm")
        else:
            # 4-pane window with rich curtains, moon/sun & wall clock (like story_example.mp4 frame 4)
            wx0, wy0, wx1, wy1 = 170, 240, 550, 740
            sky_pane = (28, 52, 92) if mood in ("horror", "mystery") else P["sky"][0]
            d.rectangle([wx0, wy0, wx1, wy1], fill=sky_pane, outline=(128, 118, 108), width=14)
            if P["cel"] == "moon":
                d.ellipse([408, 300, 488, 380], fill=(242, 242, 232))
            else:
                d.ellipse([400, 295, 492, 387], fill=(255, 236, 152))
            # Window panes crossbars
            d.line([(360, wy0), (360, wy1)], fill=(128, 118, 108), width=12)
            d.line([(wx0, 490), (wx1, 490)], fill=(128, 118, 108), width=12)
            # Draped side curtains
            curt = (108, 26, 30) if mood == "horror" else mul(P["accent"], 0.72)
            d.rectangle([wx0 - 82, wy0 - 34, wx0 + 8, wy1 + 70], fill=curt)
            d.rectangle([wx1 - 8, wy0 - 34, wx1 + 82, wy1 + 70], fill=curt)
            # Digital clock or cozy lamp
            if mood in ("horror", "mystery"):
                d.rounded_rectangle([460, 810, 650, 900], radius=14, fill=(8, 8, 12), outline=(36, 20, 24), width=3)
                fp_clk = font_path("creepster" if mood == "horror" else "poppins")
                clk_f = ImageFont.truetype(fp_clk, 46) if Path(fp_clk).is_file() else ImageFont.load_default()
                d.text((555, 855), "3:07" if mood == "horror" else "4:17", font=clk_f, fill=P["accent"], anchor="mm")
            else:
                d.rectangle([572, 740, 588, 920], fill=(92, 72, 54))
                d.polygon([(525, 740), (635, 740), (610, 665), (550, 665)], fill=lt)
                d.ellipse([130, 1090, 590, 1180], fill=mul(P["accent"], 0.55))

    elif place == "hall":
        # Center apartment door with room number badge & brass knob (like story_example.mp4 frame 3)
        door_col = (76, 46, 32) if mood in ("horror", "mystery") else mul(wall, 0.62)
        d.rectangle([235, 290, 485, 1020], fill=door_col, outline=(30, 18, 12), width=10)
        d.ellipse([432, 655, 464, 687], fill=(226, 194, 98))
        badge = "9C" if mood == "horror" else ("4B" if mood == "mystery" else "12")
        fp_b = font_path("creepster" if mood == "horror" else "poppins")
        bf = ImageFont.truetype(fp_b, 54) if Path(fp_b).is_file() else ImageFont.load_default()
        d.text((360, 415), badge, font=bf, fill=(238, 206, 116), anchor="mm")
        if variant == "door" or mood == "horror":
            d.rectangle([235, 1012, 485, 1024], fill=(235, 202, 122))
        if variant == "suspense" and mood == "horror":
            d.ellipse([288, 1010, 342, 1028], fill=(8, 6, 10))
            d.ellipse([378, 1010, 432, 1028], fill=(8, 6, 10))
        # Soft ceiling hall lamp glow
        d.ellipse([288, 118, 432, 146], fill=mul(lt, 0.85))

    elif place == "street":
        # Tall apartment building with window grid & glowing upper window (like story_example.mp4 frame 2)
        d.rectangle([0, 1030, W, H], fill=gr)
        d.rectangle([0, 1024, W, 1034], fill=mul(gr, 1.45))  # curb edge
        bx0, by0, bx1, by1 = 128, 200, 592, 1030
        bcol = (24, 28, 44) if mood in ("horror", "mystery") else mul(wall, 0.72)
        d.rectangle([bx0, by0, bx1, by1], fill=bcol, outline=mul(bcol, 0.65), width=4)
        win_lit = (248, 186, 86) if mood in ("horror", "mystery", "calm") else lt
        win_off = (38, 48, 72) if mood in ("horror", "mystery") else mul(bcol, 0.68)
        for row in range(7):
            for col_i in range(5):
                wx = bx0 + 30 + col_i * 84
                wy = by0 + 32 + row * 94
                is_lit = (row == 0 and col_i == 3) or (mood in ("calm", "comedy", "adventure") and (row + col_i) % 3 == 0)
                d.rectangle([wx, wy, wx + 54, wy + 62], fill=win_lit if is_lit else win_off)
        # Entrance lobby door
        d.rectangle([318, 920, 402, 1030], fill=(8, 8, 14))
        # Flanking streetlamp
        d.rectangle([62, 540, 74, 1030], fill=(42, 46, 56))
        d.ellipse([48, 520, 88, 558], fill=win_lit)

    elif place == "forest":
        d.rectangle([0, 1000, W, H], fill=gr)
        # Distant misty tree trunks
        for x0 in range(0, W + 40, 82):
            tw = 18 + (x0 % 14)
            d.rectangle([x0, 260, x0 + tw, 1015], fill=mul(P["tree"], 0.65))
        # Layered pine silhouettes
        for x0 in range(-20, W + 60, 115):
            top_y = rnd.randint(360, 560)
            tcol = mul(P["tree"], rnd.uniform(0.85, 1.15))
            d.rectangle([x0 + 36, top_y + 140, x0 + 62, 1030], fill=mul(tcol, 0.45))
            for k in range(3):
                wy = top_y + k * 90
                half = 48 + k * 24
                d.polygon([(x0 + 49, wy), (x0 + 49 - half, wy + 135), (x0 + 49 + half, wy + 135)], fill=tcol)
        # Winding dirt path
        d.polygon([(300, 1000), (420, 1000), (520, H), (200, H)], fill=mul(gr, 1.35))

    elif place == "meadow":
        d.ellipse([-260, 760, 620, 1500], fill=mul(gr, 1.18))
        d.ellipse([200, 840, 1020, 1500], fill=gr)
        d.rectangle([0, 1040, W, H], fill=mul(gr, 0.92))
        # Soft clouds
        if P["cel"] == "sun":
            for cx, cy in ((140, 260), (460, 220)):
                d.ellipse([cx - 60, cy - 26, cx + 60, cy + 26], fill=(255, 255, 255, 185))
                d.ellipse([cx - 32, cy - 46, cx + 38, cy + 10], fill=(255, 255, 255, 185))
        for _ in range(38):
            x0, y0 = rnd.randrange(W), rnd.randrange(1055, 1265)
            d.ellipse([x0, y0, x0 + 11, y0 + 11], fill=P["accent"])
            d.ellipse([x0 + 3, y0 + 3, x0 + 8, y0 + 8], fill=(255, 250, 220))

    else:  # cave
        d.rectangle([0, 0, W, H], fill=mul(wall, 0.50))
        d.polygon([(0, 0), (W, 0), (W, 250), (580, 390), (430, 210), (300, 350), (160, 200), (0, 310)], fill=mul(wall, 0.25))
        d.rectangle([0, 1020, W, H], fill=gr)
        for x0, hh in ((65, 250), (555, 320), (330, 180)):
            d.polygon([(x0, 1020), (x0 + 34, 1020 - hh), (x0 + 68, 1020)], fill=lt)
            d.polygon([(x0 + 16, 1020), (x0 + 34, 1020 - hh + 24), (x0 + 48, 1020)], fill=(255, 255, 255, 120))

    mid = Image.new("RGBA", (LW, LH))
    mid.alpha_composite(m, (60, 60))
    near = Image.new("RGBA", (LW, LH))
    if not flat:
        put(near, _ball(170, 150, mul(gr, 1.3), flat), 20, 1400)
        put(near, _ball(130, 120, mul(gr, 1.1), flat), 800, 1410)
        near = near.filter(ImageFilter.GaussianBlur(9))
    return far, mid, near


def backdrop(place: str, mood: str, variant: str = "default") -> tuple[Image.Image, Image.Image, Image.Image]:
    return _backdrop(place, mood, FLAT[0], variant)


KIND = {
    "human": (58, 88, 60, 64, 1),
    "ghost": (66, 125, 58, 70, 0),
    "animal": (72, 78, 66, 60, 1),
    "robot": (62, 84, 56, 50, 1),
    "blob": (92, 92, 0, 0, 0),
}


def figure(
    l: Image.Image,
    c: dict[str, Any],
    x: float,
    fy: float,
    t: float,
    pose: str,
    fear: bool,
    prop: str = "",
) -> None:
    """Expressive storybook vector character matching story_example.mp4."""
    o = 60
    x += o
    fy += o
    s = c["size"]
    kind = c["kind"]
    col = rgb(c["color"])
    skin = (224, 174, 140) if kind == "human" else (col if kind != "ghost" else (218, 224, 220))
    brx, bry, hrx, hry, legs = KIND[kind]
    brx, bry, hrx, hry = [int(v * s) for v in (brx, bry, hrx, hry)]
    bob = abs(math.sin(t * (8 if pose == "run" else 5))) * 10 if pose in ("walk", "run") else math.sin(t * 2.3) * 3.5
    ll = int(96 * s) if legs else 0
    bcy = fy - ll - bry - bob
    hcy = bcy - bry - hry * 0.58

    if not FLAT[0]:
        sh = ball(int(brx * 1.15), 14, (0, 0, 0)).copy()
        sh.putalpha(sh.getchannel("A").point(lambda v: int(v * 0.5)))
        put(l, sh, x, fy)

    d = ImageDraw.Draw(l)
    sw = math.sin(t * (9 if pose == "run" else 6)) * 22 * s if pose in ("walk", "run") else 0

    # --- Specialized detailed Horror Ghost (matching story_example.mp4 frame 1) ---
    if kind == "ghost":
        bcy = fy - bry - 18 + math.sin(t * 2) * 8
        hcy = bcy - bry - hry * 0.55
        # Flowing dark hair behind head/shoulders
        for sg in (-1, 1):
            d.polygon([
                (x, hcy - hry * 1.08),
                (x + sg * hrx * 1.35, hcy + hry * 0.3),
                (x + sg * brx * 1.55 + math.sin(t * 2 + sg) * 10, fy - 40),
                (x + sg * brx * 0.85, fy - 20),
                (x + sg * brx * 0.55, bcy - bry * 0.4),
            ], fill=(10, 8, 14))
        # Pale flowing gown / body
        d.polygon([
            (x - brx * 0.62, bcy - bry * 0.88),
            (x + brx * 0.62, bcy - bry * 0.88),
            (x + brx * 1.12, fy - 4),
            (x - brx * 1.12, fy - 4),
        ], fill=mul(skin, 0.82))
        # Skeletal bent arms with splayed fingers
        for sg in (-1, 1):
            ex = x + sg * (brx + 48 * s)
            ey = bcy - bry * 0.08 + math.sin(t * 3 + sg) * 8
            hx_f = ex + sg * 16 * s
            hy_f = ey + 74 * s
            d.line([(x + sg * brx * 0.58, bcy - bry * 0.68), (ex, ey), (hx_f, hy_f)], fill=skin, width=max(8, int(13 * s)))
            for f_ang in (-0.55, -0.25, 0.05, 0.35, 0.65):
                fx = hx_f + math.sin(f_ang) * sg * 28 * s
                fy_pt = hy_f + math.cos(f_ang) * 32 * s
                d.line([(hx_f, hy_f), (fx, fy_pt)], fill=skin, width=max(3, int(5 * s)))
        # Pale rounded ghost head
        d.ellipse([x - hrx, hcy - hry, x + hrx, hcy + hry], fill=skin)
        # Hair part framing face
        d.polygon([(x - hrx * 1.05, hcy - hry * 0.2), (x, hcy - hry * 1.02), (x + hrx * 1.05, hcy - hry * 0.2), (x + hrx * 0.9, hcy - hry * 0.85), (x, hcy - hry * 1.2), (x - hrx * 0.9, hcy - hry * 0.85)], fill=(10, 8, 14))
        # Deep hollow dark eye sockets + pinpoint white pupils
        for sg in (-1, 1):
            ex = x + sg * hrx * 0.42
            ey = hcy - hry * 0.06
            d.ellipse([ex - 20 * s, ey - 24 * s, ex + 20 * s, ey + 24 * s], fill=(14, 6, 10))
            d.ellipse([ex - 3.5 * s, ey - 3.5 * s, ex + 3.5 * s, ey + 3.5 * s], fill=(255, 255, 255))
        # Wide jagged teeth grin
        my = hcy + hry * 0.46
        mw = hrx * 0.68
        d.ellipse([x - mw, my - 22 * s, x + mw, my + 24 * s], fill=(22, 6, 10))
        for k in range(-3, 4):
            tx = x + k * mw * 0.24
            d.polygon([(tx - 6 * s, my - 18 * s), (tx + 6 * s, my - 18 * s), (tx, my - 2 * s)], fill=(238, 232, 218))
            d.polygon([(tx - 6 * s, my + 18 * s), (tx + 6 * s, my + 18 * s), (tx, my + 2 * s)], fill=(238, 232, 218))
        return

    # --- Trousers / Legs (clean rounded boots) ---
    if legs:
        leg_col = (34, 42, 64) if kind == "human" else mul(col, 0.55)
        lw = max(14, int(28 * s))
        for sg in (-1, 1):
            lx = x + sg * brx * 0.34
            lx_end = lx + sg * sw * 0.6
            d.line([(lx, bcy + bry * 0.65), (lx_end, fy - 12)], fill=leg_col, width=lw)
            d.ellipse([lx_end - lw * 0.55, fy - 24, lx_end + lw * 0.55, fy - 2], fill=leg_col)

    # --- Torso (clean trapezoid shirt/coat like story_example.mp4, or blob/robot) ---
    if kind == "human":
        d.polygon([
            (x - brx * 0.72, bcy - bry * 0.72),
            (x + brx * 0.72, bcy - bry * 0.72),
            (x + brx * 1.05, bcy + bry * 0.90),
            (x - brx * 1.05, bcy + bry * 0.90),
        ], fill=col)
    elif kind == "robot":
        d.rounded_rectangle([x - brx * 0.9, bcy - bry * 0.78, x + brx * 0.9, bcy + bry * 0.85], radius=16, fill=col, outline=mul(col, 0.5), width=4)
        d.rounded_rectangle([x - brx * 0.48, bcy - bry * 0.3, x + brx * 0.48, bcy + bry * 0.2], radius=8, fill=(20, 26, 36))
    else:
        put(l, ball(brx, bry, col), x, bcy)

    # --- Arms + contextual props ---
    for sg in (-1, 1):
        sx, sy = x + sg * brx * 0.68, bcy - bry * 0.55
        ex, ey = x + sg * (brx + 36 * s), bcy + bry * 0.52 + (sg * sw * 0.4 if sw else 0)
        if fear:
            ex, ey = x + sg * (brx + 28 * s), bcy - bry * 1.05
        if sg == 1 and pose == "wave":
            ex, ey = x + brx + 42 * s, bcy - bry * 1.25 + math.sin(t * 10) * 18
        elif sg == 1 and pose == "point":
            ex, ey = x + brx + 150 * s, bcy - bry * 0.05
        elif sg == 1 and pose == "knock":
            ex, ey = x + brx + 40 * s, bcy - bry * 1.45 + math.sin(t * 14) * 12
        d.line([(sx, sy), (ex, ey)], fill=col if kind == "human" else skin, width=max(12, int(24 * s)))
        d.ellipse([ex - 16 * s, ey - 16 * s, ex + 16 * s, ey + 16 * s], fill=skin)

        # Story props matching story_example.mp4
        if sg == 1 and prop == "briefcase":
            d.rounded_rectangle([ex - 8 * s, ey + 10 * s, ex + 74 * s, ey + 66 * s], radius=8, fill=(92, 62, 38), outline=(52, 34, 20), width=3)
            d.arc([ex + 18 * s, ey - 4 * s, ex + 48 * s, ey + 20 * s], 180, 360, fill=(52, 34, 20), width=5)
        elif sg == 1 and prop == "key":
            d.ellipse([ex + 4 * s, ey - 14 * s, ex + 28 * s, ey + 10 * s], outline=(242, 202, 74), width=5)
            d.line([(ex + 26 * s, ey - 2 * s), (ex + 56 * s, ey - 2 * s)], fill=(242, 202, 74), width=5)
            d.line([(ex + 48 * s, ey - 2 * s), (ex + 48 * s, ey + 10 * s)], fill=(242, 202, 74), width=4)

    # --- Head ---
    hx, hy = (x, bcy - bry * 0.25) if kind == "blob" else (x, hcy)
    if kind != "blob":
        if kind == "animal" and c["ears"] != "none":
            for sg in (-1, 1):
                ex = x + sg * hrx * 0.58
                if c["ears"] == "cat":
                    d.polygon([(ex - 22 * s, hcy - hry * 0.6), (ex + 22 * s, hcy - hry * 0.6), (ex + sg * 6, hcy - hry * 1.48)], fill=mul(skin, 0.8))
                elif c["ears"] == "long":
                    d.ellipse([ex - 16 * s, hcy - hry * 2.0, ex + 16 * s, hcy - hry * 0.5], fill=mul(skin, 0.85))
                else:
                    d.ellipse([ex - 24 * s, hcy - hry * 1.15, ex + 24 * s, hcy - hry * 0.5], fill=mul(skin, 0.85))
        if kind == "robot":
            d.line([(x, hcy - hry), (x, hcy - hry - 34 * s)], fill=mul(col, 0.65), width=6)
            put(l, ball(int(10 * s), int(10 * s), (255, 96, 72)), x, hcy - hry - 40 * s)
        if kind == "human":
            # Soft hair dome behind/top of head
            d.ellipse([x - hrx * 1.04, hcy - hry * 1.08, x + hrx * 1.04, hcy + hry * 0.92], fill=(66, 42, 30))
        put(l, ball(hrx, hry, skin), x, hcy)
        if kind == "human" and c["hair"] in ("short", "bun", "long"):
            hair_col = (66, 42, 30) if c["hair"] != "none" else (150, 150, 154)
            d.chord([x - hrx * 1.04, hcy - hry * 1.10, x + hrx * 1.04, hcy + hry * 0.12], 180, 360, fill=hair_col)
            if c["hair"] == "bun":
                put(l, ball(int(22 * s), int(22 * s), hair_col), x, hcy - hry * 1.12)
        elif kind == "human" and c["hair"] == "none":
            d.chord([x - hrx * 1.0, hcy - hry * 1.06, x + hrx * 1.0, hcy - hry * 0.18], 180, 360, fill=(146, 148, 152))

    # --- Expressive Eyes ---
    for sg in (-1, 1):
        ex = hx + sg * max(hrx, brx * 0.55) * 0.42
        ey = hy - (hry if hry else bry * 0.3) * 0.08
        r = max(9, int(0.28 * (hrx or brx * 0.6)))
        if c["eyes"] == "hollow":
            d.ellipse([ex - r, ey - r * 1.15, ex + r, ey + r * 1.15], fill=(8, 4, 10))
            d.ellipse([ex - 3, ey - 3, ex + 3, ey + 3], fill=(255, 255, 255))
        elif c["eyes"] == "glow":
            d.ellipse([ex - r, ey - r * 0.8, ex + r, ey + r * 0.8], fill=(255, 235, 110))
        elif c["eyes"] == "dots":
            d.ellipse([ex - 6, ey - 6, ex + 6, ey + 6], fill=(18, 12, 16))
        else:
            pr = r * (0.30 if fear else 0.48)
            d.ellipse([ex - r, ey - r, ex + r, ey + r], fill=(255, 255, 255))
            d.ellipse([ex - pr, ey - pr, ex + pr, ey + pr], fill=(20, 14, 14))

    # --- Mouth (shocked O-mouth on fear, warm smile otherwise) ---
    my = hy + (hry if hry else bry * 0.3) * 0.48
    mw = max(hrx, brx * 0.6) * 0.36
    if fear:
        d.ellipse([hx - 14 * s, my - 10 * s, hx + 14 * s, my + 24 * s], fill=(64, 18, 22))
    elif c["grin"]:
        d.arc([hx - mw * 1.25, my - 14, hx + mw * 1.25, my + 32], 10, 170, fill=(22, 8, 12), width=6)
    else:
        d.arc([hx - mw, my - 14, hx + mw, my + 16], 20, 160, fill=(98, 44, 42), width=5)


def wrap(d: ImageDraw.ImageDraw, text: str, f: ImageFont.ImageFont) -> str:
    out = [""]
    for w in text.split():
        q = (out[-1] + " " + w).strip()
        if d.textlength(q, font=f) > 620 and out[-1]:
            out.append(w)
        else:
            out[-1] = q
    return "\n".join(out)


def chunks(text: str, n: int = 7) -> list[str]:
    out: list[list[str]] = [[]]
    for w in text.split():
        out[-1].append(w)
        if len(out[-1]) >= n or (w[-1] in ".?!" and len(out[-1]) >= 3):
            out.append([])
    return [" ".join(c) for c in out if c]


def slots(n: int) -> list[int]:
    return {1: [360], 2: [210, 510], 3: [130, 360, 590], 4: [95, 250, 470, 625]}[max(1, min(4, n))]


def draw_caption(im: Image.Image, text: str, cap: dict[str, Any], font: ImageFont.ImageFont) -> None:
    d = ImageDraw.Draw(im, "RGBA")
    txt = wrap(d, text.upper() if cap["uppercase"] else text, font)
    sw = cap["stroke_width"]
    bb = d.multiline_textbbox((360, 0), txt, font=font, anchor="ma", align="center", stroke_width=sw, spacing=8)
    h = bb[3] - bb[1]
    y = int(min(max(H * cap["y"] / 100 - h / 2, 40), H - 220 - h))
    if cap["box"]:
        d.rounded_rectangle([bb[0] - 24, y - 14, bb[2] + 24, y + h + 14], 20, fill=(0, 0, 0, 170))
    d.multiline_text(
        (360, y),
        txt,
        font=font,
        fill=rgb(cap["color"]),
        anchor="ma",
        align="center",
        stroke_width=sw,
        stroke_fill=rgb(cap["stroke_color"]),
        spacing=8,
    )


def frame(st: dict[str, Any], seg: tuple, t: float, u: float, g: float, vig: np.ndarray, font: ImageFont.ImageFont, cap: dict[str, Any], assets: Path | None = None) -> Image.Image:
    P = MOODS[st["mood"]]
    kind = seg[0]
    if kind != "scene":
        if kind == "title" and st["mood"] == "horror":
            im = Image.new("RGB", (W, H), (6, 6, 8)).convert("RGBA")
        else:
            a = np.linspace(0, 1, H)[:, None, None]
            im = Image.fromarray(np.repeat((np.array(P["sky"][0]) * (1 - a) + np.array(P["sky"][1]) * a), W, 1).astype(np.uint8)).convert("RGBA")
        d = ImageDraw.Draw(im)
        fp = font_path(P["font"], assets)
        big = ImageFont.truetype(fp, 92 if kind == "title" else 120) if Path(fp).is_file() else ImageFont.load_default()
        alpha = E(min(u * 4, 1))
        if kind == "title":
            # Two-tone title + featured character looming underneath (exact story_example.mp4 layout!)
            words = st["title"].split()
            top_line = words[0].upper() if len(words) >= 2 else ""
            bot_line = " ".join(words[1:]) if len(words) >= 2 else st["title"]
            if top_line:
                d.text((360, 290), top_line, font=big, fill=mul((250, 246, 240), alpha), anchor="mm", stroke_width=6, stroke_fill=(0, 0, 0))
            d.multiline_text(
                (360, 440 if top_line else 380),
                wrap(d, bot_line.upper() if st["mood"] == "horror" else bot_line, big),
                font=big,
                fill=mul(P["accent"] if st["mood"] == "horror" else (255, 255, 255), alpha),
                anchor="mm",
                align="center",
                stroke_width=6,
                stroke_fill=(0, 0, 0),
            )
            cast_list = st.get("cast") or []
            featured = next((c for c in cast_list if c["kind"] == "ghost"), cast_list[0] if cast_list else None)
            if featured:
                ch = Image.new("RGBA", (LW, LH))
                feat_scaled = dict(featured, size=min(1.45, max(1.05, featured["size"] * 1.15)))
                figure(ch, feat_scaled, 360, FLOOR + 60, t, "idle", False)
                im.alpha_composite(ch.crop((60, 60, 60 + W, 60 + H)))
        else:
            d.multiline_text(
                (360, 560),
                "The End",
                font=big,
                fill=mul(P["accent"] if st["mood"] == "horror" else (255, 255, 255), alpha),
                anchor="mm",
                align="center",
                stroke_width=6,
                stroke_fill=(0, 0, 0),
            )
        return Image.fromarray((np.asarray(im.convert("RGB"), np.float32) * vig).astype(np.uint8))

    sc = seg[2]
    act = sc["action"]
    sc_enriched = story_visuals.enrich_scene_visuals(sc, mood=st["mood"])
    cast = {c["id"]: c for c in st["cast"]}
    who = [cast[w] for w in sc["who"] if w in cast]
    far, mid, near = story_visuals.render_rich_backdrop(
        sc_enriched["location"],
        st["mood"],
        P,
        W=W,
        H=H,
        LW=LW,
        LH=LH,
        flat=FLAT[0],
        props=sc_enriched["props"],
        time_of_day=sc_enriched["time_of_day"],
        lighting=sc_enriched["lighting"],
    )
    txt_low = sc["text"].lower()
    cam = 0 if FLAT[0] else math.sin(g * 0.5) * 34
    im = Image.new("RGBA", (W, H))
    crop = lambda l, k: l.crop((int(60 + cam * k), 60, int(60 + cam * k) + W, 60 + H))
    im.alpha_composite(crop(far, 0.2))
    im.alpha_composite(crop(mid, 0.5))

    ch = Image.new("RGBA", (LW, LH))
    xs = slots(len(who))
    pos: dict[int, float] = {}
    for i, c in enumerate(who):
        x = xs[i]
        if act in ("walk", "run") and i == 0:
            x = L(-120, x, E(u * 1.5))
        prop = ""
        if sc["place"] == "street" and i == 0 and c["kind"] == "human":
            prop = "briefcase"
        elif sc["place"] == "hall" and len(who) >= 2 and i == len(who) - 1 and any(k in txt_low for k in ("key", "landlord")):
            prop = "key"
        pose = act if i == 0 and act in ("walk", "run", "wave", "point", "knock") else "idle"
        has_ghost = any(o["kind"] == "ghost" for o in who)
        fear = st["mood"] == "horror" and c["kind"] != "ghost" and (
            has_ghost or (act in ("scare", "knock") and (i == 0 or act == "scare"))
        )
        figure(ch, c, x, FLOOR, t, pose, fear, prop=prop)
        pos[i] = x
    im.alpha_composite(crop(ch, 1.0))

    if not FLAT[0]:
        im.alpha_composite(crop(near, 1.9))
        pa = Image.new("RGBA", (W, H))
        pd = ImageDraw.Draw(pa)
        for k in range(22):
            px = (k * 97 + t * 14 * (1 + k % 3)) % W
            py = (k * 211 - t * 18 * (1 + k % 2)) % H
            pd.ellipse([px, py, px + 5, py + 5], fill=P["light"] + (70 if st["mood"] == "horror" else 130,))
        im.alpha_composite(pa)

    z, sh, tx = (1.0, 0, 360) if FLAT[0] else (1 + 0.07 * u, 0, 360)
    if act == "zoom" and not FLAT[0]:
        z = 1 + 0.5 * E(u)
        tx = pos.get(0, 360)
    if act == "scare" and st["mood"] == "horror":
        tx = pos.get(len(who) - 1, 360)
        if u > 0.55:
            z, sh = (1.3 if FLAT[0] else 2.3), (0 if FLAT[0] else 30)
    cw, chh = W / z, H / z
    cx = min(max(tx - cw / 2 + random.uniform(-sh, sh), 0), W - cw)
    cy = min(max((780 if z > 1.2 else 640) - chh / 2 + random.uniform(-sh, sh), 0), H - chh)
    im = im.convert("RGB").resize((W, H), Image.BICUBIC, box=(cx, cy, cx + cw, cy + chh))
    arr = np.asarray(im, np.float32) * vig
    if act == "scare" and st["mood"] == "horror" and u > 0.55 and int((u - 0.55) * 40) % 3 == 0:
        arr = arr * 0.5 + np.array((70, 0, 0))
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    lead, sp = seg[3], max(0.01, seg[4])
    cs = chunks(sc["text"], cap["words"])
    tot = sum(map(len, cs)) or 1
    acc = 0
    p = (t - lead) / sp
    for c in cs:
        acc += len(c)
        if p < acc / tot or c == cs[-1]:
            if t >= lead - 0.1:
                draw_caption(im, c, cap, font)
            break
    return im


# ---------------------------------------------------------------------------
# Audio: Kokoro (ONNX or Torch fallback) + Mood Music + SFX
# ---------------------------------------------------------------------------

def music(mood: str, N: int, sr: int) -> np.ndarray:
    t = np.arange(N) / sr
    P = MOODS[mood]
    rng = np.random.default_rng(3)
    a = sum(np.sin(2 * np.pi * f * t) for f in P["music"]) * 0.03 * (0.75 + 0.25 * np.sin(t * 0.8))
    env = np.minimum(1, np.minimum(t, t[-1] - t) / 1.5)

    def hit(at: float, f: float, d: float, g: float) -> None:
        i = int(at * sr)
        q = np.arange(int(d * sr)) / sr
        x = np.sin(2 * np.pi * f * q) * np.exp(-q * 5 / d) * g
        x = x[: max(0, N - i)]
        a[i : i + len(x)] += x

    if mood == "horror":
        for at in np.arange(1, t[-1], 0.95):
            hit(at, 55, 0.25, 0.22)
            hit(at + 0.22, 55, 0.2, 0.12)
    elif mood == "calm":
        for at in np.arange(1, t[-1], 1.3):
            hit(at, float(rng.choice([523, 587, 659, 784, 880])), 1.2, 0.045)
    elif mood == "adventure":
        for at in np.arange(0.5, t[-1], 0.5):
            hit(at, 70, 0.18, 0.2)
    elif mood == "comedy":
        for k, at in enumerate(np.arange(0.5, t[-1], 0.34)):
            hit(at, float((392, 523)[k % 2]), 0.12, 0.05)
    else:
        for at in np.arange(1.2, t[-1], 1.7):
            hit(at, 1800, 0.03, 0.04)
    return a * env


def sfx(a: np.ndarray, at: float, kind: str, sr: int) -> None:
    i = int(at * sr)
    q = np.arange(int(1.3 * sr)) / sr
    rng = np.random.default_rng(7)
    if kind == "knock":
        for k in (0, 0.5, 1.0):
            j = int((at + k) * sr)
            qq = q[: int(0.3 * sr)]
            x = np.sin(2 * np.pi * 95 * qq) * np.exp(-qq * 18) * 0.7
            x = x[: max(0, len(a) - j)]
            a[j : j + len(x)] += x
    else:
        x = (sum(((f * q * (1 + 0.05 * q)) % 1 - 0.5) for f in (587, 622, 880, 932)) * 0.2 + rng.standard_normal(len(q)) * 0.2) * np.exp(-q * 2.5)
        x = x[: max(0, len(a) - i)]
        a[i : i + len(x)] += x


def _get_kokoro_tts(assets: Path) -> tuple[str, Any]:
    global _KOKORO_PIPELINE
    with _KOKORO_LOCK:
        if _KOKORO_PIPELINE is not None:
            return _KOKORO_PIPELINE
        try:
            from kokoro_onnx import Kokoro  # type: ignore

            onnx_p = assets / "kokoro-v1.0.onnx"
            voices_p = assets / "voices-v1.0.bin"
            for name, p in (("kokoro-v1.0.onnx", onnx_p), ("voices-v1.0.bin", voices_p)):
                if not p.is_file():
                    urllib.request.urlretrieve(KOKORO_BASE + name, str(p) + ".part")
                    os.replace(str(p) + ".part", str(p))
            _KOKORO_PIPELINE = ("onnx", Kokoro(str(onnx_p), str(voices_p)))
            return _KOKORO_PIPELINE
        except Exception:
            pass
        from kokoro import KPipeline  # type: ignore

        _KOKORO_PIPELINE = ("torch", KPipeline(lang_code="a"))
        return _KOKORO_PIPELINE


def _synth_scene_audio(tts_kind: str, tts_obj: Any, text: str, voice: str, speed: float) -> np.ndarray:
    if tts_kind == "onnx":
        a, _ = tts_obj.create(text, voice=voice, speed=speed)
        return np.asarray(a, dtype=np.float32)
    # torch kokoro KPipeline
    parts: list[np.ndarray] = []
    for _gs, _ps, audio in tts_obj(text, voice=voice, speed=speed):
        arr = audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio)
        parts.append(np.asarray(arr, dtype=np.float32))
    return np.concatenate(parts) if parts else np.zeros(24000, dtype=np.float32)


def render(
    st: dict[str, Any],
    out: str,
    progress: Callable[[float], None] | None = None,
    style: str = "2.5d",
    caption: dict[str, Any] | None = None,
    *,
    voice: str | None = None,
    speed: float | None = None,
    ffmpeg_bin: str | None = None,
    assets_dir: Path | None = None,
) -> str:
    if style not in STYLES:
        raise ValueError("Style must be 2d or 2.5d.")
    st = clean(st)
    check_complete(st)
    FLAT[0] = style == "2d"
    cap = clean_caption(caption, st["mood"])
    assets = assets_dir or _assets_dir()
    fetch_assets(assets)
    P = MOODS[st["mood"]]
    chosen_voice = voice if voice else P["voice"]
    chosen_speed = float(speed) if speed else float(P["speed"])
    random.seed(1)

    tts_kind, tts_obj = _get_kokoro_tts(assets)
    sr = 24000
    segs: list[tuple] = [("title", int(2.4 * FPS))]
    parts: list[np.ndarray] = [np.zeros(int(2.4 * sr), dtype=np.float32)]

    for k, sc in enumerate(st["scenes"]):
        a = _synth_scene_audio(tts_kind, tts_obj, sc["text"], chosen_voice, chosen_speed)
        lead = 0.35
        tail = 1.6 if k == len(st["scenes"]) - 1 else 0.6
        a = np.concatenate([np.zeros(int(lead * sr), dtype=np.float32), a, np.zeros(int(tail * sr), dtype=np.float32)])
        n = int(np.ceil(len(a) / sr * FPS))
        pad_len = max(0, n * sr // FPS - len(a))
        a = np.pad(a, (0, pad_len))
        segs.append(("scene", n, sc, lead, max(0.05, (len(a) / sr) - lead - tail)))
        parts.append(a)

    segs.append(("end", int(2.4 * FPS)))
    parts.append(np.zeros(int(2.4 * sr), dtype=np.float32))
    audio_all = np.concatenate(parts)
    starts = np.cumsum([0] + [s[1] for s in segs]) / FPS
    audio_all = audio_all + music(st["mood"], len(audio_all), sr)
    for s, t0 in zip(segs, starts):
        if s[0] == "scene" and s[2]["action"] == "knock":
            sfx(audio_all, float(t0 + s[3]), "knock", sr)
        if s[0] == "scene" and s[2]["action"] == "scare" and st["mood"] == "horror":
            sfx(audio_all, float(t0 + s[1] / FPS * 0.55), "scare", sr)

    wav = out + ".wav"
    sf.write(wav, np.tanh(audio_all), sr)

    yy, xx = np.mgrid[0:H, 0:W]
    vig_k = P["vig"] * (0.5 if FLAT[0] else 1.0)
    vig = np.clip(1.2 - (((xx - W / 2) / W) ** 2 + ((yy - H / 2) / H) ** 2) * vig_k, 0, 1)[..., None].astype(np.float32)

    fp = font_path(cap["font"], assets)
    font = ImageFont.truetype(fp, cap["size"]) if Path(fp).is_file() else ImageFont.load_default()
    total = sum(s[1] for s in segs)
    done = 0

    ff = _resolve_ffmpeg(ffmpeg_bin)
    pr = subprocess.Popen(
        [
            ff,
            "-v",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{W}x{H}",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-i",
            wav,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            out,
        ],
        stdin=subprocess.PIPE,
    )
    try:
        assert pr.stdin is not None
        for s, t0 in zip(segs, starts):
            for f in range(s[1]):
                fade = min(1.0, (f + 1) / 6.0, (s[1] - f) / 6.0)
                im = frame(st, s, f / FPS, f / s[1], float(t0 + f / FPS), vig, font, cap, assets)
                pr.stdin.write((np.asarray(im, np.float32) * fade).astype(np.uint8).tobytes())
                done += 1
                if progress and done % 24 == 0:
                    progress(round(done / total, 3))
    finally:
        if pr.stdin:
            pr.stdin.close()
    rc = pr.wait()
    try:
        os.remove(wav)
    except Exception:
        pass
    if rc:
        raise RuntimeError("FFmpeg failed to write the video.")
    return out


# ---------------------------------------------------------------------------
# Async Job Queue, Ownership, Cooldown, Restyle, Rename, Delete
# ---------------------------------------------------------------------------

def get_user_cooldown(user_id: str, *, root_dir: Path | None = None, is_vip: bool = False) -> dict[str, Any]:
    if is_vip:
        return {"cooldown_remaining": 0, "next_allowed_at": 0, "vip_active": True}
    root = _stories_root(root_dir)
    jobs = _load_jobs(root)
    now = time.time()
    latest = 0.0
    for j in jobs.values():
        if j.get("user_id") == user_id and j.get("status") == "done":
            ts = float(j.get("created_at") or 0)
            if ts > latest:
                latest = ts
    rem = max(0, int((latest + STORY_COOLDOWN_SECONDS) - now)) if latest else 0
    return {"cooldown_remaining": rem, "next_allowed_at": int(latest + STORY_COOLDOWN_SECONDS) if rem else 0, "vip_active": False}


def _run_story_worker(
    job_id: str,
    idea: str,
    mood: str,
    style: str,
    caption: dict[str, Any] | None,
    *,
    provider: str,
    model: str,
    ollama_url: str,
    hf_token: str,
    hf_model: str,
    voice: str | None,
    speed: float | None,
    ffmpeg_bin_getter: Callable[[], str] | None,
    root: Path,
    preset_story: dict[str, Any] | None = None,
) -> None:
    try:
        if preset_story is None:
            with _JOBS_LOCK:
                jobs = _load_jobs(root)
                if job_id in jobs:
                    jobs[job_id]["status"] = "writing"
                    jobs[job_id]["progress"] = 0.05
                    _save_jobs(root, jobs)
            st = story(
                idea,
                mood=mood,
                provider=provider,
                model=model,
                ollama_url=ollama_url,
                hf_token=hf_token,
                hf_model=hf_model,
            )
            _story_json_path(root, job_id).write_text(json.dumps(st, indent=2), encoding="utf-8")
        else:
            st = clean(preset_story)
            check_complete(st)
            _story_json_path(root, job_id).write_text(json.dumps(st, indent=2), encoding="utf-8")

        with _JOBS_LOCK:
            jobs = _load_jobs(root)
            if job_id in jobs:
                jobs[job_id]["status"] = "rendering"
                jobs[job_id]["title"] = st["title"]
                jobs[job_id]["mood"] = st["mood"]
                jobs[job_id]["visual_style"] = st["mood"]
                jobs[job_id]["scene_count"] = len(st["scenes"])
                jobs[job_id]["progress"] = 0.1
                _save_jobs(root, jobs)

        out_mp4 = root / f"{job_id}.mp4"
        ff = ffmpeg_bin_getter() if ffmpeg_bin_getter else None

        def _prog(p: float) -> None:
            with _JOBS_LOCK:
                jobs = _load_jobs(root)
                if job_id in jobs:
                    jobs[job_id]["progress"] = round(min(0.99, 0.1 + p * 0.89), 2)
                    _save_jobs(root, jobs)

        render(
            st,
            str(out_mp4),
            progress=_prog,
            style=style,
            caption=caption,
            voice=voice,
            speed=speed,
            ffmpeg_bin=ff,
            assets_dir=_assets_dir(root),
        )
        size_mb = round(out_mp4.stat().st_size / (1024 * 1024), 2) if out_mp4.is_file() else 0.0
        with _JOBS_LOCK:
            jobs = _load_jobs(root)
            if job_id in jobs:
                jobs[job_id]["status"] = "done"
                jobs[job_id]["progress"] = 1.0
                jobs[job_id]["file_size_mb"] = size_mb
                jobs[job_id]["error"] = ""
                _save_jobs(root, jobs)
    except Exception as exc:
        print(f"[Stories v3] Job {job_id} failed: {exc!r}")
        msg = str(exc) if isinstance(exc, (ValueError, RuntimeError)) else "Couldn't make this video. Check Ollama is running (or select Hugging Face Cloud), then try again."
        with _JOBS_LOCK:
            jobs = _load_jobs(root)
            if job_id in jobs:
                jobs[job_id]["status"] = "error"
                jobs[job_id]["error"] = msg
                _save_jobs(root, jobs)


def submit_story_job(
    idea: str,
    *,
    user_id: str = "desktop_local",
    mood: str = "auto",
    style: str = "2.5d",
    caption: dict[str, Any] | None = None,
    provider: str = "ollama",
    model: str = DEFAULT_OLLAMA_MODEL,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    hf_token: str = "",
    hf_model: str = "Qwen/Qwen2.5-72B-Instruct",
    voice: str | None = None,
    speed: float | None = None,
    font_name: str | None = None,
    font_size: int | None = None,
    caption_y_pct: int | None = None,
    caption_words: int | None = None,
    caption_color: str | None = None,
    visual_style: str | None = None,
    is_vip: bool = False,
    ffmpeg_bin_getter: Callable[[], str] | None = None,
    root_dir: Path | None = None,
    **_ignored: Any,
) -> tuple[str | None, int, str | None]:
    clean_idea = (idea or "").strip()
    if len(clean_idea) < 3 or len(clean_idea) > 300:
        return None, 422, "Story idea must be between 3 and 300 characters."
    if style not in STYLES:
        return None, 422, "Style must be 2d or 2.5d."
    req_mood = (visual_style or mood or "auto").strip().lower()
    if req_mood != "auto" and req_mood not in MOODS:
        req_mood = resolve_mood(req_mood, clean_idea)

    cap = dict(caption or {})
    if font_name and "font" not in cap:
        cap["font"] = font_name
    if font_size and "size" not in cap:
        cap["size"] = font_size
    if caption_y_pct is not None and "y" not in cap:
        cap["y"] = caption_y_pct
    if caption_words and "words" not in cap:
        cap["words"] = caption_words
    if caption_color and "color" not in cap:
        cap["color"] = caption_color

    root = _stories_root(root_dir)
    if not _check_rate_limit(user_id):
        return None, 429, "Rate limit reached. Please wait a minute and try again."

    cd = get_user_cooldown(user_id, root_dir=root, is_vip=is_vip)
    if cd["cooldown_remaining"] > 0:
        mins = max(1, cd["cooldown_remaining"] // 60)
        return None, 429, f"Free tier allows 1 Animated Story per hour ({mins}m remaining). Unlock unlimited stories with VIP."

    with _JOBS_LOCK:
        purge_old_files(root)
        jobs = _load_jobs(root)
        waiting = sum(1 for j in jobs.values() if j.get("status") not in ("done", "error"))
        if waiting >= MAX_WAITING:
            return None, 429, "Story queue is busy right now. Try again in a few minutes."
        job_id = uuid.uuid4().hex
        jobs[job_id] = {
            "id": job_id,
            "user_id": user_id,
            "idea": clean_idea,
            "title": clean_idea[:40],
            "mood": req_mood,
            "visual_style": req_mood,
            "style": style,
            "caption": clean_caption(cap, req_mood if req_mood in MOODS else "calm"),
            "provider": provider,
            "model": hf_model if provider == "huggingface" else model,
            "font": clean_caption(cap, req_mood if req_mood in MOODS else "calm")["font"],
            "voice": voice or "",
            "status": "queued",
            "progress": 0.0,
            "created_at": time.time(),
            "error": "",
            "scene_count": 0,
        }
        _save_jobs(root, jobs)

    _POOL.submit(
        _run_story_worker,
        job_id,
        clean_idea,
        req_mood,
        style,
        cap,
        provider=provider,
        model=model,
        ollama_url=ollama_url,
        hf_token=hf_token,
        hf_model=hf_model,
        voice=voice,
        speed=speed,
        ffmpeg_bin_getter=ffmpeg_bin_getter,
        root=root,
    )
    return job_id, 202, None


def restyle_story_job(
    source_job_id: str,
    *,
    user_id: str = "desktop_local",
    style: str = "2.5d",
    caption: dict[str, Any] | None = None,
    voice: str | None = None,
    speed: float | None = None,
    ffmpeg_bin_getter: Callable[[], str] | None = None,
    root_dir: Path | None = None,
) -> tuple[str | None, int, str | None]:
    if style not in STYLES:
        return None, 422, "Style must be 2d or 2.5d."
    root = _stories_root(root_dir)
    src_job, code, err = get_story_job(source_job_id, user_id, root_dir=root)
    if err or not src_job:
        return None, code, err or "Story not found."
    st_path = _story_json_path(root, source_job_id)
    if not st_path.is_file():
        return None, 404, "Story script not saved for restyling. Generate a new story first."
    preset_story = json.loads(st_path.read_text(encoding="utf-8"))

    with _JOBS_LOCK:
        jobs = _load_jobs(root)
        waiting = sum(1 for j in jobs.values() if j.get("status") not in ("done", "error"))
        if waiting >= MAX_WAITING:
            return None, 429, "Story queue is busy right now. Try again in a few minutes."
        new_id = uuid.uuid4().hex
        norm_cap = clean_caption(caption, preset_story.get("mood", "calm"))
        jobs[new_id] = {
            "id": new_id,
            "user_id": user_id,
            "idea": src_job.get("idea", preset_story.get("title", "")),
            "title": preset_story.get("title", ""),
            "mood": preset_story.get("mood", "calm"),
            "visual_style": preset_story.get("mood", "calm"),
            "style": style,
            "caption": norm_cap,
            "provider": src_job.get("provider", "ollama"),
            "model": src_job.get("model", ""),
            "font": norm_cap["font"],
            "voice": voice or src_job.get("voice") or "",
            "status": "queued",
            "progress": 0.0,
            "created_at": time.time(),
            "error": "",
            "scene_count": len(preset_story.get("scenes", [])),
        }
        _save_jobs(root, jobs)

    _POOL.submit(
        _run_story_worker,
        new_id,
        "",
        preset_story.get("mood", "calm"),
        style,
        caption,
        provider=src_job.get("provider", "ollama"),
        model=src_job.get("model", DEFAULT_OLLAMA_MODEL),
        ollama_url=DEFAULT_OLLAMA_URL,
        hf_token="",
        hf_model="",
        voice=voice or src_job.get("voice") or None,
        speed=speed,
        ffmpeg_bin_getter=ffmpeg_bin_getter,
        root=root,
        preset_story=preset_story,
    )
    return new_id, 202, None


def get_story_job(job_id: str, user_id: str, *, root_dir: Path | None = None) -> tuple[dict[str, Any] | None, int, str | None]:
    root = _stories_root(root_dir)
    with _JOBS_LOCK:
        jobs = _load_jobs(root)
        job = jobs.get(job_id)
    if not job:
        return None, 404, "Story not found."
    if job.get("user_id") != user_id:
        return None, 403, "Forbidden: you do not own this story."
    return job, 200, None


def list_user_stories(user_id: str, *, root_dir: Path | None = None) -> list[dict[str, Any]]:
    root = _stories_root(root_dir)
    with _JOBS_LOCK:
        jobs = _load_jobs(root)
    mine = [j for j in jobs.values() if j.get("user_id") == user_id and j.get("status") == "done"]
    mine.sort(key=lambda x: x.get("created_at", 0), reverse=True)
    return mine[:40]


def rename_story_job(job_id: str, user_id: str, new_title: str, *, root_dir: Path | None = None) -> tuple[dict[str, Any] | None, int, str | None]:
    t = (new_title or "").strip()[:120]
    if not t:
        return None, 422, "Title cannot be empty."
    root = _stories_root(root_dir)
    with _JOBS_LOCK:
        jobs = _load_jobs(root)
        job = jobs.get(job_id)
        if not job:
            return None, 404, "Story not found."
        if job.get("user_id") != user_id:
            return None, 403, "Forbidden."
        job["idea"] = t
        job["title"] = t[:40]
        _save_jobs(root, jobs)
    return job, 200, None


def delete_story_job(job_id: str, user_id: str, *, root_dir: Path | None = None) -> tuple[bool, int, str | None]:
    root = _stories_root(root_dir)
    with _JOBS_LOCK:
        jobs = _load_jobs(root)
        job = jobs.get(job_id)
        if not job:
            return False, 404, "Story not found."
        if job.get("user_id") != user_id:
            return False, 403, "Forbidden."
        jobs.pop(job_id, None)
        _save_jobs(root, jobs)
    for p in (root / f"{job_id}.mp4", root / f"{job_id}.mp4.wav", _story_json_path(root, job_id)):
        try:
            p.unlink(missing_ok=True)
        except Exception:
            pass
    return True, 200, None
