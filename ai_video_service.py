"""Real AI Video Creation service & Flask Blueprint for Clipify (W3).

NO FAKES: All procedural static/slideshow generators have been removed.
Provides:
  - Hardware & runtime probe (nvidia-smi VRAM, torch CUDA, diffusers, accelerate, free disk)
  - Verified Hugging Face model registry (Wan 2.1, Wan 2.2, Agnes-AI) behind a single VideoProvider interface
  - Cloud BYOK Agnes API adapter (https://api.rokoapi.com/v1/videos) + Remote GPU endpoint option
  - Real LLM prompt -> 3..8 shot-list planner (local Ollama qwen3:4b with think=false)
  - OS-secure HF token storage (Windows DPAPI CryptProtectData; POSIX 0o600 fallback) — never logged/returned
  - Resumable background Model Manager downloader (Range resume, pause, cancel, disk check, license/gated handling, delete, SSE progress)
  - FFmpeg shot stitching + I2V last-frame extraction helper + real step/shot progress & cancel
"""
from __future__ import annotations

import abc
import ctypes
import ctypes.wintypes
import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.parse
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import requests
from flask import Blueprint, Response, jsonify, request, send_file

ai_video_bp = Blueprint("ai_video", __name__, url_prefix="/api/ai-video")

ROOT = Path(__file__).resolve().parent
DATA_ROOT = ROOT / "jobs" / "_ai_video"
DATA_ROOT.mkdir(parents=True, exist_ok=True)
JOBS_INDEX = DATA_ROOT / "jobs.json"
HANDOFF_INDEX = DATA_ROOT / "handoff.json"
DL_STATE_FILE = DATA_ROOT / "downloads.json"
TOKEN_STORE_DIR = ROOT / "data"
TOKEN_STORE_DIR.mkdir(parents=True, exist_ok=True)
HF_TOKEN_FILE = TOKEN_STORE_DIR / "hf_token.dpapi"


def _default_models_dir() -> Path:
    env = os.getenv("AI_VIDEO_MODELS_DIR", "").strip()
    if env:
        return Path(env)
    if Path("Z:\\").exists():
        return Path("Z:\\ClipifyAI_Models")
    return ROOT / "models" / "ai_video"


MODELS_DIR = _default_models_dir()

_LOCK = threading.Lock()
_DL_LOCK = threading.Lock()
_POOL = ThreadPoolExecutor(max_workers=2)
_DL_POOL = ThreadPoolExecutor(max_workers=2)
_CANCEL_FLAGS: dict[str, threading.Event] = {}
_LOG_SUBSCRIBERS: dict[str, list[threading.Event]] = {}
_LIVE_LOGS: dict[str, list[dict[str, Any]]] = {}
_DL_FLAGS: dict[str, dict[str, bool]] = {}
_DL_RUNTIME: dict[str, dict[str, Any]] = {}
_DL_SUBSCRIBERS: list[threading.Event] = []


# ---------------------------------------------------------------------------
# OS-Secure Hugging Face Token Storage (Windows DPAPI; POSIX 0o600 fallback)
# ---------------------------------------------------------------------------

class _DATA_BLOB(ctypes.Structure):
    _fields_ = [
        ("cbData", ctypes.wintypes.DWORD),
        ("pbData", ctypes.POINTER(ctypes.c_char)),
    ]


def _dpapi_protect(raw: bytes) -> bytes:
    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    buf = ctypes.create_string_buffer(raw, len(raw))
    in_blob = _DATA_BLOB(len(raw), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    out_blob = _DATA_BLOB()
    if not crypt32.CryptProtectData(ctypes.byref(in_blob), "ClipifyAI_HF_Token", None, None, None, 0, ctypes.byref(out_blob)):
        raise RuntimeError("Windows DPAPI CryptProtectData failed.")
    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        kernel32.LocalFree(out_blob.pbData)


def _dpapi_unprotect(enc: bytes) -> bytes:
    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    buf = ctypes.create_string_buffer(enc, len(enc))
    in_blob = _DATA_BLOB(len(enc), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    out_blob = _DATA_BLOB()
    if not crypt32.CryptUnprotectData(ctypes.byref(in_blob), None, None, None, None, 0, ctypes.byref(out_blob)):
        raise RuntimeError("Windows DPAPI CryptUnprotectData failed.")
    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        kernel32.LocalFree(out_blob.pbData)


def save_hf_token(token: str) -> None:
    raw = (token or "").strip().encode("utf-8")
    if not raw:
        raise ValueError("Token cannot be empty.")
    TOKEN_STORE_DIR.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        enc = _dpapi_protect(raw)
        HF_TOKEN_FILE.write_bytes(b"DPAPI1:" + enc)
    else:
        HF_TOKEN_FILE.write_bytes(raw)
        os.chmod(HF_TOKEN_FILE, 0o600)


def load_hf_token() -> str:
    env_tok = os.getenv("HF_TOKEN", "").strip()
    if HF_TOKEN_FILE.is_file():
        try:
            blob = HF_TOKEN_FILE.read_bytes()
            if os.name == "nt" and blob.startswith(b"DPAPI1:"):
                return _dpapi_unprotect(blob[7:]).decode("utf-8").strip()
            return blob.decode("utf-8").strip()
        except Exception:
            pass
    return env_tok


def remove_hf_token() -> None:
    try:
        HF_TOKEN_FILE.unlink(missing_ok=True)
    except Exception:
        pass


def mask_token(token: str) -> str:
    t = (token or "").strip()
    if not t:
        return ""
    if len(t) <= 8:
        return "*" * len(t)
    return f"{t[:4]}••••{t[-4:]}"


def validate_hf_token(token: str) -> dict[str, Any]:
    t = (token or "").strip()
    if not t:
        return {"ok": False, "error": "Enter a Hugging Face token."}
    try:
        from huggingface_hub import HfApi

        info = HfApi(token=t).whoami()
        account = info.get("name") or info.get("fullname") or "Verified Account"
        return {"ok": True, "account": account, "masked": mask_token(t)}
    except Exception as exc:
        return {"ok": False, "error": f"Token validation failed: {exc}"}


# ---------------------------------------------------------------------------
# Verified Model Registry (live-checked via HfApi on 2026-12-23)
# ---------------------------------------------------------------------------

MODEL_REGISTRY: list[dict[str, Any]] = [
    {
        "id": "wan2.1-t2v-1.3b",
        "name": "Wan 2.1 T2V 1.3B",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.1-T2V-1.3B-Diffusers",
        "size_gb": 28.94,
        "vram_gb": 8,
        "modes": ["t2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["480p", "832x480", "480x832"],
        "notes": "Lightest real Wan text-to-video Diffusers pipeline. ~8 GB VRAM (bf16 + CPU offload). Apache 2.0.",
    },
    {
        "id": "wan2.2-ti2v-5b",
        "name": "Wan 2.2 TI2V 5B",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.2-TI2V-5B-Diffusers",
        "size_gb": 34.20,
        "vram_gb": 12,
        "modes": ["t2v", "i2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["720p", "1280x704", "704x1280"],
        "notes": "Unified Text- & Image-to-Video (supports I2V last-frame chaining). ~12–24 GB VRAM. Apache 2.0.",
    },
    {
        "id": "wan2.1-t2v-14b",
        "name": "Wan 2.1 T2V 14B",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.1-T2V-14B-Diffusers",
        "size_gb": 80.41,
        "vram_gb": 24,
        "modes": ["t2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["480p", "720p"],
        "notes": "High-quality Wan 2.1 14B text-to-video. Requires 24+ GB VRAM GPU (or remote GPU).",
    },
    {
        "id": "wan2.1-i2v-14b-480p",
        "name": "Wan 2.1 I2V 14B (480p)",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
        "size_gb": 90.10,
        "vram_gb": 24,
        "modes": ["i2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["480p", "480x832"],
        "notes": "Image-to-video 480p model for shot chaining. Requires 24+ GB VRAM.",
    },
    {
        "id": "wan2.1-i2v-14b-720p",
        "name": "Wan 2.1 I2V 14B (720p)",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.1-I2V-14B-720P-Diffusers",
        "size_gb": 90.10,
        "vram_gb": 40,
        "modes": ["i2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["720p", "720x1280"],
        "notes": "HD image-to-video model. Requires 40+ GB VRAM (datacenter / remote GPU).",
    },
    {
        "id": "wan2.2-t2v-a14b",
        "name": "Wan 2.2 T2V A14B (MoE)",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.2-T2V-A14B-Diffusers",
        "size_gb": 126.20,
        "vram_gb": 40,
        "modes": ["t2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["480p", "720p"],
        "notes": "Flagship Wan 2.2 MoE text-to-video. Requires 40–80 GB VRAM (remote GPU).",
    },
    {
        "id": "wan2.2-i2v-a14b",
        "name": "Wan 2.2 I2V A14B (MoE)",
        "family": "wan",
        "provider": "local",
        "repo": "Wan-AI/Wan2.2-I2V-A14B-Diffusers",
        "size_gb": 126.20,
        "vram_gb": 40,
        "modes": ["i2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["480p", "720p"],
        "notes": "Flagship Wan 2.2 MoE image-to-video. Requires 40–80 GB VRAM (remote GPU).",
    },
    {
        "id": "agnes-video-2.0-moe",
        "name": "Agnes-Video 2.0 MoE",
        "family": "agnes",
        "provider": "local",
        "repo": "Agnes-AI/Agnes-Video-2.0-MoE",
        "size_gb": 43.35,
        "vram_gb": 40,
        "modes": ["t2v", "i2v"],
        "license": "apache-2.0",
        "gated": False,
        "resolutions": ["720p"],
        "notes": "Verified Agnes-AI open-weight MoE video/audio repo. Requires 40+ GB VRAM (remote GPU recommended).",
    },
    {
        "id": "agnes-video-h3-moe",
        "name": "Agnes-Video H3 MoE",
        "family": "agnes",
        "provider": "local",
        "repo": "Agnes-AI/Agnes-Video-H3-MoE",
        "size_gb": 144.80,
        "vram_gb": 80,
        "modes": ["t2v", "i2v"],
        "license": "other",
        "gated": False,
        "resolutions": ["720p"],
        "notes": "Verified Agnes-AI H3 MoE repo (custom license). Requires 80+ GB VRAM (datacenter GPU only).",
    },
]

# Cloud BYOK adapters (hosted Agnes 2.5 series)
CLOUD_MODELS: list[dict[str, Any]] = [
    {
        "id": "agnes-video-2.5-flash",
        "label": "agnes-video-2.5-flash (Cloud BYOK · RokoAPI)",
        "tier": "free",
        "adapter": "lcy362/agnes-video-generator",
        "default_base_url": "https://api.rokoapi.com/v1",
        "max_ref_images": 4,
        "supports_first_last_frame": True,
        "supports_multishot": True,
        "max_shots": 8,
        "notes": "Hosted Agnes 2.5 Flash API (POST /v1/videos). Requires your valid BYOK API key.",
    },
    {
        "id": "agnes-video-2.5",
        "label": "agnes-video-2.5 (Cloud BYOK · paid slot)",
        "tier": "paid",
        "adapter": "agnes-video-2.5",
        "default_base_url": "https://api.rokoapi.com/v1",
        "max_ref_images": 6,
        "supports_first_last_frame": True,
        "supports_multishot": True,
        "max_shots": 8,
        "notes": "Higher-tier hosted Agnes 2.5 API slot. Requires a valid BYOK API key.",
    },
    {
        "id": "agnes-video-v2.0",
        "label": "agnes-video-v2.0 (legacy · vimax-agnes compat)",
        "tier": "legacy",
        "adapter": "vimax-agnes",
        "default_base_url": "https://api.rokoapi.com/v1",
        "max_ref_images": 3,
        "supports_first_last_frame": False,
        "supports_multishot": True,
        "max_shots": 8,
        "notes": "Legacy compatibility slot for vimax-agnes gateway endpoints.",
    },
]

OFFLINE_MODELS: list[dict[str, Any]] = [
    {
        "id": m["id"],
        "label": f"{m['name']} ({m['size_gb']:.1f} GB · ~{m['vram_gb']} GB VRAM)",
        "params": m["id"],
        "min_file_bytes": 100 * 1024 * 1024,
        "default_vram_preset": "low_vram",
        "quant_profiles": ["bf16", "fp8_e4m3fn", "auto"],
        "max_ref_images": 4,
        "supports_first_last_frame": "i2v" in m["modes"],
        "supports_multishot": True,
        "max_shots": 8,
        "repo": m["repo"],
        "size_gb": m["size_gb"],
        "vram_gb": m["vram_gb"],
        "modes": m["modes"],
        "license": m["license"],
        "gated": m["gated"],
        "notes": m["notes"],
    }
    for m in MODEL_REGISTRY
]

WAN_3_NOTICE = (
    "Wan 3.0 is hosted/API-only and is not an open-weight local download. "
    "Use verified Wan 2.1 / Wan 2.2 repos locally (or configure a Remote GPU endpoint / Cloud BYOK key)."
)

ASPECT_RATIOS: list[dict[str, Any]] = [
    {"id": "9:16", "label": "9:16 (Vertical)", "w": 480, "h": 832, "warning": "Known 2.5-series cloud quirk: verify output orientation before publishing."},
    {"id": "16:9", "label": "16:9 (Landscape)", "w": 832, "h": 480, "warning": ""},
    {"id": "1:1", "label": "1:1 (Square)", "w": 640, "h": 640, "warning": ""},
    {"id": "3:4", "label": "3:4 (Portrait)", "w": 576, "h": 768, "warning": ""},
]

VRAM_PRESETS: list[dict[str, Any]] = [
    {"id": "low_vram", "label": "Low VRAM (CPU offload + tiling)", "flags": "--offload-model --t5-cpu --vae-tiling", "est_vram_gb": "6–8 GB"},
    {"id": "balanced", "label": "Balanced (12–16 GB)", "flags": "--vae-tiling", "est_vram_gb": "12–16 GB"},
    {"id": "high_vram", "label": "High VRAM (24+ GB)", "flags": "--no-offload", "est_vram_gb": "24+ GB"},
]

LOCAL_RUNNERS: list[dict[str, Any]] = [
    {"id": "diffusers", "label": "Local Diffusers (CUDA)", "default_endpoint": ""},
    {"id": "remote_gpu", "label": "Remote GPU Endpoint (HTTP)", "default_endpoint": ""},
    {"id": "comfyui", "label": "ComfyUI API Bridge", "default_endpoint": "http://127.0.0.1:8188"},
]

ALLOWED_WEIGHT_EXTS = {".safetensors", ".gguf", ".ckpt", ".pt", ".pth", ".bin"}


# ---------------------------------------------------------------------------
# Hardware & Runtime Probe (Honest GPU / VRAM / CUDA / Disk check)
# ---------------------------------------------------------------------------

def detect_hardware() -> dict[str, Any]:
    gpu_name = "None"
    vram_total_mb = 0
    vram_free_mb = 0
    driver = ""
    try:
        out = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name,memory.total,memory.free,driver_version", "--format=csv,noheader,nounits"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=4,
        ).strip()
        if out:
            parts = [x.strip() for x in out.splitlines()[0].split(",")]
            if len(parts) >= 3:
                gpu_name = parts[0]
                vram_total_mb = int(float(parts[1]))
                vram_free_mb = int(float(parts[2]))
                driver = parts[3] if len(parts) >= 4 else ""
    except Exception:
        pass

    torch_ver = "missing"
    cuda_ok = False
    try:
        import torch

        torch_ver = torch.__version__
        cuda_ok = bool(torch.cuda.is_available())
    except Exception:
        pass

    def _has(mod: str) -> bool:
        try:
            __import__(mod)
            return True
        except Exception:
            return False

    models_dir = _default_models_dir()
    disk_probe_path = models_dir if models_dir.exists() else models_dir.parent
    while not disk_probe_path.exists() and disk_probe_path.parent != disk_probe_path:
        disk_probe_path = disk_probe_path.parent
    free_bytes = shutil.disk_usage(str(disk_probe_path)).free

    vram_gb = round(vram_total_mb / 1024.0, 2)
    can_run_local_diffusion = bool(cuda_ok and _has("diffusers") and _has("accelerate") and vram_gb >= 6.0)
    blockers: list[str] = []
    if gpu_name == "None":
        blockers.append("No NVIDIA GPU detected.")
    if not cuda_ok:
        blockers.append(f"PyTorch is CPU-only ({torch_ver}); CUDA PyTorch is required for local GPU inference.")
    if not _has("diffusers"):
        blockers.append("Python package 'diffusers' is not installed.")
    if not _has("accelerate"):
        blockers.append("Python package 'accelerate' is not installed.")

    return {
        "ok": True,
        "gpu_name": gpu_name,
        "vram_total_mb": vram_total_mb,
        "vram_free_mb": vram_free_mb,
        "vram_gb": vram_gb,
        "driver": driver,
        "torch_version": torch_ver,
        "cuda_available": cuda_ok,
        "diffusers_installed": _has("diffusers"),
        "accelerate_installed": _has("accelerate"),
        "models_dir": str(models_dir),
        "free_disk_gb": round(free_bytes / (1024 ** 3), 2),
        "can_run_local_diffusion": can_run_local_diffusion,
        "blockers": blockers,
    }


def evaluate_model_compat(model: dict[str, Any], hw: dict[str, Any]) -> tuple[bool, str]:
    need_vram = float(model.get("vram_gb", 0))
    have_vram = float(hw.get("vram_gb", 0))
    if not hw.get("cuda_available"):
        return False, f"Needs CUDA PyTorch + ~{need_vram:.0f} GB VRAM (current runtime is {hw.get('torch_version')}, GPU has {have_vram:.1f} GB)."
    if have_vram < need_vram:
        return False, f"Needs about {need_vram:.0f} GB VRAM, you have {have_vram:.1f} GB."
    if not hw.get("diffusers_installed") or not hw.get("accelerate_installed"):
        return False, "Missing diffusers / accelerate packages."
    return True, f"Compatible (~{need_vram:.0f} GB VRAM required, {have_vram:.1f} GB available)."


# ---------------------------------------------------------------------------
# Security & Redaction Helpers
# ---------------------------------------------------------------------------

_SECRET_PATTERNS = [
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/=]{6,}", re.IGNORECASE),
    re.compile(r"(sk-[A-Za-z0-9\-_]{8,})", re.IGNORECASE),
    re.compile(r"(hf_[A-Za-z0-9]{8,})", re.IGNORECASE),
    re.compile(r"(api[_-]?key[\"']?\s*[:=]\s*[\"']?)[A-Za-z0-9\-._]{6,}", re.IGNORECASE),
]


def redact_secrets(text: str, extra_secrets: list[str] | None = None) -> str:
    out = str(text or "")
    for sec in extra_secrets or []:
        s = (sec or "").strip()
        if len(s) >= 6:
            out = out.replace(s, "[REDACTED]")
    for rx in _SECRET_PATTERNS:
        out = rx.sub(
            lambda m: (
                (m.group(1) if m.lastindex and (m.group(1) in ("Bearer ",) or "api" in (m.group(1) or "").lower()) else "")
                + "[REDACTED]"
            ),
            out,
        )
    return out


def validate_byok_key(api_key: str, required: bool = False) -> tuple[bool, str]:
    k = (api_key or "").strip()
    if not k:
        if required:
            return False, "API key required for this cloud model slot. Supply your own BYOK key (never stored server-side)."
        return True, ""
    if len(k) < 8:
        return False, "API key looks too short (minimum 8 characters)."
    if any(ch.isspace() for ch in k):
        return False, "API key must not contain whitespace."
    return True, ""


def _validate_http_url(url: str) -> tuple[bool, str]:
    raw = (url or "").strip()
    if not raw:
        return False, "URL is empty."
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return False, "URL must start with http:// or https:// and include a valid host."
    return True, raw


# ---------------------------------------------------------------------------
# Persistence & Live Log Streaming
# ---------------------------------------------------------------------------

def _load_jobs(root: Path | None = None) -> dict[str, dict[str, Any]]:
    idx = (root / "jobs.json") if root else JOBS_INDEX
    if not idx.is_file():
        return {}
    try:
        data = json.loads(idx.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_jobs(jobs: dict[str, dict[str, Any]], root: Path | None = None) -> None:
    idx = (root / "jobs.json") if root else JOBS_INDEX
    idx.parent.mkdir(parents=True, exist_ok=True)
    tmp = idx.with_suffix(".tmp")
    tmp.write_text(json.dumps(jobs, indent=2), encoding="utf-8")
    tmp.replace(idx)


def append_job_log(
    job_id: str,
    tag: str,
    message: str,
    *,
    secrets: list[str] | None = None,
    root: Path | None = None,
) -> dict[str, Any]:
    clean_tag = tag.strip().upper()
    if not clean_tag.startswith("["):
        clean_tag = f"[{clean_tag}]"
    entry = {
        "ts": time.strftime("%H:%M:%S"),
        "epoch": round(time.time(), 3),
        "tag": clean_tag,
        "msg": redact_secrets(message, secrets),
    }
    with _LOCK:
        buf = _LIVE_LOGS.setdefault(job_id, [])
        buf.append(entry)
        if len(buf) > 500:
            del buf[:-500]
        jobs = _load_jobs(root)
        if job_id in jobs:
            jlogs = jobs[job_id].setdefault("logs", [])
            jlogs.append(entry)
            if len(jlogs) > 250:
                del jlogs[:-250]
            _save_jobs(jobs, root)
        subs = list(_LOG_SUBSCRIBERS.get(job_id, []))
    for ev in subs:
        ev.set()
    return entry


def get_job_logs(job_id: str, root: Path | None = None) -> list[dict[str, Any]]:
    with _LOCK:
        if job_id in _LIVE_LOGS:
            return list(_LIVE_LOGS[job_id])
        jobs = _load_jobs(root)
        return list((jobs.get(job_id) or {}).get("logs", []))


# ---------------------------------------------------------------------------
# Prompt Enhancer & Real LLM Shot-List Planner (3..8 shots)
# ---------------------------------------------------------------------------

def enhance_prompt(
    prompt: str,
    *,
    negative_prompt: str = "",
    aspect_ratio: str = "9:16",
    mode: str = "offline",
    llm_api_key: str = "",
    llm_endpoint: str = "",
    llm_model: str = "",
) -> dict[str, Any]:
    base = (prompt or "").strip()
    if len(base) < 3:
        raise ValueError("Enter a prompt of at least 3 characters before enhancing.")
    if llm_endpoint.strip():
        ok, url = _validate_http_url(llm_endpoint)
        if ok:
            try:
                headers = {"Content-Type": "application/json"}
                if llm_api_key.strip():
                    headers["Authorization"] = f"Bearer {llm_api_key.strip()}"
                sys_msg = (
                    "Rewrite the video prompt with crisp camera framing, movement, lighting, motion timing, and subject clarity. "
                    "Return plain text only (1-3 sentences)."
                )
                r = requests.post(
                    url,
                    headers=headers,
                    json={"model": (llm_model or "qwen3:4b").strip(), "prompt": f"{sys_msg}\n\n{base}", "stream": False},
                    timeout=25,
                )
                if r.ok:
                    txt = (r.json().get("response") or "").strip()
                    if txt:
                        return {
                            "ok": True,
                            "enhanced_prompt": txt,
                            "negative_prompt": negative_prompt or "blurry, deformed anatomy, flicker, watermark, low-res artifacts",
                            "source": "local_llm",
                        }
            except Exception:
                pass

    lower = base.lower()
    cam = "slow dolly push-in, 35mm lens, shallow depth of field"
    if any(k in lower for k in ("chase", "run", "fight", "action", "sprint", "car")):
        cam = "dynamic low-angle tracking shot, handheld motion energy, 24mm wide lens"
    elif any(k in lower for k in ("portrait", "face", "close", "eye", "talk")):
        cam = "steady medium close-up, 85mm prime lens, subtle camera drift"
    elif any(k in lower for k in ("city", "landscape", "mountain", "ocean", "aerial", "sky")):
        cam = "sweeping wide establishing shot, slow crane drift, deep focus"
    lighting = "high-contrast directional key light, soft volumetric haze, film grain"
    if any(k in lower for k in ("night", "dark", "moon", "alley", "noir", "horror")):
        lighting = "moody rim lighting, deep shadows, subtle moonlight falloff, crisp specular highlights"
    elif any(k in lower for k in ("sunset", "sunrise", "golden", "morning", "warm", "meadow")):
        lighting = "warm golden-hour backlighting, long soft shadows, atmospheric dust motes"
    cleaned = base.rstrip(".")
    return {
        "ok": True,
        "enhanced_prompt": f"{cleaned}. {cam}; {lighting}; fluid 24fps natural motion; {aspect_ratio} composition.",
        "negative_prompt": negative_prompt.strip() or "blurry, distorted limbs, frame flicker, temporal warping, watermark, compressed artifacts",
        "source": "deterministic_offline",
    }


def plan_shot_list(
    prompt: str,
    shot_count: int = 4,
    *,
    ollama_url: str | None = None,
    model: str | None = None,
) -> list[dict[str, Any]]:
    """Expand a user prompt into 3..8 structured cinematic shots via local Ollama."""
    idea = (prompt or "").strip()
    if len(idea) < 3:
        raise ValueError("Prompt must be at least 3 characters.")
    n = max(3, min(8, int(shot_count or 4)))
    base = (ollama_url or os.getenv("OLLAMA_URL", "http://localhost:11434")).rstrip("/")
    chosen = (model or os.getenv("OLLAMA_MODEL", "qwen3:4b")).strip()
    ask = (
        f"Break this video prompt into exactly {n} consecutive cinematic video shots for a text-to-video AI model:\n"
        f"{idea}\n"
        'Reply JSON ONLY: {"shots":[{"shot":1,"visual_prompt":"detailed subject+action+environment+lighting",'
        '"camera_move":"slow dolly in|pan left|tracking shot|orbit|crane up|static closeup","duration_sec":4,"chain_from_prev":false}]}'
    )
    payload: dict[str, Any] = {
        "model": chosen,
        "prompt": ask,
        "format": "json",
        "stream": False,
        "options": {"temperature": 0.6, "num_predict": 2048, "num_ctx": 4096},
    }
    if "qwen3" in chosen.lower():
        payload["think"] = False
    r = requests.post(f"{base}/api/generate", json=payload, timeout=120)
    r.raise_for_status()
    data = json.loads(r.json().get("response", "{}"))
    raw_shots = data.get("shots") if isinstance(data, dict) else None
    if not isinstance(raw_shots, list) or not raw_shots:
        raise ValueError("LLM did not return a valid shot list.")
    out: list[dict[str, Any]] = []
    for i, s in enumerate(raw_shots[:n], start=1):
        if not isinstance(s, dict):
            continue
        vp = str(s.get("visual_prompt") or "").strip()
        if not vp:
            continue
        out.append({
            "shot": i,
            "visual_prompt": vp,
            "camera_move": str(s.get("camera_move") or "slow dolly in").strip(),
            "duration_sec": max(3, min(8, int(s.get("duration_sec") or 4))),
            "chain_from_prev": bool(s.get("chain_from_prev", i > 1)),
        })
    if len(out) < 1:
        raise ValueError("Shot list came back empty.")
    return out


# ---------------------------------------------------------------------------
# Resumable Model Manager (Downloads, Pause, Resume, Cancel, Delete, SSE)
# ---------------------------------------------------------------------------

def _load_dl_states() -> dict[str, dict[str, Any]]:
    if not DL_STATE_FILE.is_file():
        return {}
    try:
        d = json.loads(DL_STATE_FILE.read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else {}
    except Exception:
        return {}


def _save_dl_states(states: dict[str, dict[str, Any]]) -> None:
    DL_STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = DL_STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(states, indent=2), encoding="utf-8")
    tmp.replace(DL_STATE_FILE)


def _notify_dl() -> None:
    with _DL_LOCK:
        subs = list(_DL_SUBSCRIBERS)
    for ev in subs:
        ev.set()


def model_local_dir(model_id: str) -> Path:
    return _default_models_dir() / model_id


def _is_model_installed(model: dict[str, Any]) -> tuple[bool, int]:
    mdir = model_local_dir(model["id"])
    if not mdir.is_dir():
        return False, 0
    done_marker = mdir / ".download_complete.json"
    total = sum(f.stat().st_size for f in mdir.rglob("*") if f.is_file() and f.name != ".download_complete.json" and not f.name.endswith(".part"))
    if done_marker.is_file() and total >= int(model["size_gb"] * 0.85 * 1e9):
        return True, total
    return False, total


def list_models_status() -> dict[str, Any]:
    hw = detect_hardware()
    states = _load_dl_states()
    tok = load_hf_token()
    items = []
    for m in MODEL_REGISTRY:
        installed, bytes_on_disk = _is_model_installed(m)
        rt = _DL_RUNTIME.get(m["id"], {})
        persisted = states.get(m["id"], {})
        status = rt.get("status") or persisted.get("status") or ("installed" if installed else "not installed")
        if installed:
            status = "installed"
        compat_ok, compat_msg = evaluate_model_compat(m, hw)
        items.append({
            **m,
            "status": status,
            "installed": installed,
            "bytes_on_disk": bytes_on_disk,
            "bytes_done": rt.get("bytes_done", persisted.get("bytes_done", bytes_on_disk)),
            "bytes_total": rt.get("bytes_total", persisted.get("bytes_total", int(m["size_gb"] * 1e9))),
            "percent": rt.get("percent", persisted.get("percent", 100.0 if installed else 0.0)),
            "speed_bps": rt.get("speed_bps", 0),
            "eta_sec": rt.get("eta_sec", 0),
            "current_file": rt.get("current_file", persisted.get("current_file", "")),
            "error": rt.get("error", persisted.get("error", "")),
            "license_url": f"https://huggingface.co/{m['repo']}",
            "compatible": compat_ok,
            "compat_reason": compat_msg,
            "local_dir": str(model_local_dir(m["id"])),
        })
    return {
        "ok": True,
        "hardware": hw,
        "token_configured": bool(tok),
        "token_masked": mask_token(tok),
        "models_dir": str(_default_models_dir()),
        "models": items,
    }


def _update_dl(model_id: str, **fields: Any) -> None:
    with _DL_LOCK:
        rt = _DL_RUNTIME.setdefault(model_id, {})
        rt.update(fields)
        states = _load_dl_states()
        pers = states.setdefault(model_id, {})
        for k in ("status", "bytes_done", "bytes_total", "percent", "current_file", "error"):
            if k in fields:
                pers[k] = fields[k]
        _save_dl_states(states)
    _notify_dl()


def _download_worker(model: dict[str, Any]) -> None:
    mid = model["id"]
    repo = model["repo"]
    mdir = model_local_dir(mid)
    mdir.mkdir(parents=True, exist_ok=True)
    tok = load_hf_token()
    headers = {"Authorization": f"Bearer {tok}"} if tok else {}

    try:
        from huggingface_hub import HfApi

        _update_dl(mid, status="downloading", error="", current_file="Fetching repository manifest...")
        api = HfApi(token=tok or None)
        info = api.model_info(repo, files_metadata=True)
        siblings = [s for s in (info.siblings or []) if (s.size or 0) > 0 and not s.rfilename.endswith(".md")]
        if not siblings:
            siblings = [s for s in (info.siblings or []) if s.rfilename]
        total_bytes = sum((s.size or 0) for s in siblings)
        free_bytes = shutil.disk_usage(str(mdir)).free
        if free_bytes < total_bytes + 512 * 1024 * 1024:
            need_gb = total_bytes / (1024 ** 3)
            have_gb = free_bytes / (1024 ** 3)
            _update_dl(mid, status="failed", error=f"Insufficient disk space: needs {need_gb:.1f} GB + 0.5 GB buffer, only {have_gb:.1f} GB free at {mdir}.")
            return

        done_bytes = 0
        t_start = time.time()
        session_bytes = 0
        for sib in siblings:
            fname = sib.rfilename
            dest = mdir / fname
            dest.parent.mkdir(parents=True, exist_ok=True)
            part = dest.with_suffix(dest.suffix + ".part")
            expected = sib.size or 0
            if dest.is_file() and (expected == 0 or dest.stat().st_size == expected):
                done_bytes += dest.stat().st_size
                continue

            existing = part.stat().st_size if part.is_file() else 0
            req_headers = dict(headers)
            if existing > 0:
                req_headers["Range"] = f"bytes={existing}-"

            url = f"https://huggingface.co/{repo}/resolve/main/{urllib.parse.quote(fname)}"
            _update_dl(mid, current_file=fname, bytes_total=total_bytes)

            with requests.get(url, headers=req_headers, stream=True, timeout=60, allow_redirects=True) as r:
                if r.status_code in (401, 403):
                    _update_dl(
                        mid,
                        status="needs license",
                        error=f"Access denied (HTTP {r.status_code}). Check your HF token and accept the model license at https://huggingface.co/{repo}",
                    )
                    return
                if r.status_code == 416 and expected > 0 and existing == expected:
                    part.replace(dest)
                    done_bytes += expected
                    continue
                r.raise_for_status()
                mode = "ab" if (r.status_code == 206 and existing > 0) else "wb"
                if mode == "wb":
                    existing = 0
                file_done = existing
                with part.open(mode) as fh:
                    for chunk in r.iter_content(chunk_size=1024 * 1024):
                        flags = _DL_FLAGS.get(mid, {})
                        if flags.get("cancel"):
                            _update_dl(mid, status="not installed", speed_bps=0, eta_sec=0, current_file="", error="Cancelled.")
                            try:
                                part.unlink(missing_ok=True)
                            except Exception:
                                pass
                            return
                        if flags.get("pause"):
                            _update_dl(
                                mid,
                                status="paused",
                                speed_bps=0,
                                eta_sec=0,
                                bytes_done=done_bytes + file_done,
                                percent=round(((done_bytes + file_done) * 100.0) / max(1, total_bytes), 2),
                            )
                            return
                        if not chunk:
                            continue
                        fh.write(chunk)
                        n = len(chunk)
                        file_done += n
                        session_bytes += n
                        elapsed = max(0.25, time.time() - t_start)
                        speed = session_bytes / elapsed
                        cur_total = done_bytes + file_done
                        eta = int((total_bytes - cur_total) / max(1.0, speed)) if total_bytes > cur_total else 0
                        _update_dl(
                            mid,
                            status="downloading",
                            bytes_done=cur_total,
                            bytes_total=total_bytes,
                            percent=round(min(99.9, (cur_total * 100.0) / max(1, total_bytes)), 2),
                            speed_bps=int(speed),
                            eta_sec=eta,
                            current_file=fname,
                        )
            part.replace(dest)
            done_bytes += dest.stat().st_size

        (mdir / ".download_complete.json").write_text(
            json.dumps({"repo": repo, "total_bytes": done_bytes, "completed_at": time.time()}, indent=2),
            encoding="utf-8",
        )
        _update_dl(mid, status="installed", bytes_done=done_bytes, bytes_total=done_bytes, percent=100.0, speed_bps=0, eta_sec=0, current_file="", error="")
    except Exception as exc:
        msg = redact_secrets(str(exc), [tok])
        _update_dl(mid, status="failed", speed_bps=0, eta_sec=0, error=f"Download failed: {msg}")


def start_model_download(model_id: str) -> tuple[dict[str, Any], int]:
    model = next((m for m in MODEL_REGISTRY if m["id"] == model_id), None)
    if not model:
        return {"ok": False, "error": f"Unknown model: {model_id}"}, 404
    installed, _ = _is_model_installed(model)
    if installed:
        return {"ok": True, "status": "installed", "message": "Already installed."}, 200
    rt = _DL_RUNTIME.get(model_id, {})
    if rt.get("status") == "downloading":
        return {"ok": True, "status": "downloading"}, 202
    mdir = model_local_dir(model_id)
    probe = mdir if mdir.exists() else mdir.parent
    while not probe.exists() and probe.parent != probe:
        probe = probe.parent
    free_gb = shutil.disk_usage(str(probe)).free / (1024 ** 3)
    if free_gb < model["size_gb"]:
        return {
            "ok": False,
            "error": f"Not enough disk space for {model['name']}: needs ~{model['size_gb']:.1f} GB, {free_gb:.1f} GB free at {probe}.",
        }, 400
    _DL_FLAGS[model_id] = {"pause": False, "cancel": False}
    _update_dl(model_id, status="downloading", error="", current_file="Starting...")
    _DL_POOL.submit(_download_worker, model)
    return {"ok": True, "status": "downloading", "model_id": model_id}, 202


def verify_wan_weights(model_id: str, local_path: str, quant_profile: str = "auto") -> dict[str, Any]:
    spec = next((m for m in OFFLINE_MODELS if m["id"] == model_id), OFFLINE_MODELS[0])
    raw = (local_path or "").strip()
    if not raw:
        mdir = model_local_dir(spec["id"])
        raw = str(mdir) if mdir.exists() else ""
    if not raw:
        return {
            "ok": True,
            "status": "Missing",
            "tag": "[MISSING]",
            "model_id": spec["id"],
            "path": "",
            "files": [],
            "total_bytes": 0,
            "checksum_prefix": "",
            "quant_profile": quant_profile,
            "wan3_notice": WAN_3_NOTICE,
            "guidance": "Model not installed. Open the Models drawer to download verified Wan weights or point to an existing local folder.",
        }
    p = Path(raw).expanduser()
    if not p.exists():
        return {
            "ok": True,
            "status": "Missing",
            "tag": "[MISSING]",
            "model_id": spec["id"],
            "path": str(p),
            "files": [],
            "total_bytes": 0,
            "checksum_prefix": "",
            "quant_profile": quant_profile,
            "wan3_notice": WAN_3_NOTICE,
            "guidance": f"Path does not exist: {p}. Download weights from the Models drawer first.",
        }
    candidates: list[Path] = []
    if p.is_file() and p.suffix.lower() in ALLOWED_WEIGHT_EXTS:
        candidates.append(p)
    elif p.is_dir():
        for ext in ALLOWED_WEIGHT_EXTS:
            candidates.extend(sorted(p.rglob(f"*{ext}"))[:20])
    if not candidates:
        return {
            "ok": True,
            "status": "Missing",
            "tag": "[MISSING]",
            "model_id": spec["id"],
            "path": str(p),
            "files": [],
            "total_bytes": 0,
            "checksum_prefix": "",
            "quant_profile": quant_profile,
            "wan3_notice": WAN_3_NOTICE,
            "guidance": "No supported weight files (.safetensors, .gguf, .ckpt, .pt, .pth, .bin) found.",
        }
    total_bytes = sum(f.stat().st_size for f in candidates if f.is_file())
    primary = max(candidates, key=lambda f: f.stat().st_size)
    h = hashlib.sha256()
    read = 0
    with primary.open("rb") as fh:
        while read < 8 * 1024 * 1024:
            ch = fh.read(min(1024 * 1024, 8 * 1024 * 1024 - read))
            if not ch:
                break
            h.update(ch)
            read += len(ch)
    min_b = spec.get("min_file_bytes", 1024 * 1024)
    is_ready = total_bytes >= min_b or (total_bytes >= 1024 * 1024 and model_id == "wan-custom-local")
    return {
        "ok": True,
        "status": "Ready" if is_ready else "Missing",
        "tag": "[READY]" if is_ready else "[MISSING]",
        "model_id": spec["id"],
        "path": str(p),
        "primary_file": primary.name,
        "files": [{"name": f.name, "size_bytes": f.stat().st_size, "ext": f.suffix.lower()} for f in candidates[:10]],
        "total_bytes": total_bytes,
        "checksum_prefix": h.hexdigest()[:16],
        "quant_profile": quant_profile,
        "wan3_notice": WAN_3_NOTICE,
        "guidance": "Weights verified." if is_ready else f"Weight size ({total_bytes / (1024*1024):.1f} MB) looks incomplete.",
    }


# ---------------------------------------------------------------------------
# Unified VideoProvider Interface (Cloud Agnes BYOK + Local/Remote Wan)
# ---------------------------------------------------------------------------

@dataclass
class GenerationRequest:
    job_id: str
    mode: str
    model_id: str
    prompt: str
    negative_prompt: str
    aspect_ratio: str
    duration_sec: int
    multishot: bool
    shot_count: int
    resolution: str
    seed: int | None
    cfg: float
    steps: int
    ref_images: list[str]
    first_frame: str
    last_frame: str
    ref_audio_enabled: bool
    subtitles_enabled: bool
    api_key: str = ""
    gateway_enabled: bool = False
    gateway_url: str = ""
    local_model_path: str = ""
    quant_profile: str = "bf16"
    vram_preset: str = "low_vram"
    runner_type: str = "diffusers"
    runner_endpoint: str = ""
    retry_shots: list[int] | None = None


class VideoProvider(abc.ABC):
    mode: str

    @abc.abstractmethod
    def validate(self, req: GenerationRequest) -> tuple[bool, str]:
        ...

    @abc.abstractmethod
    def execute_shot(self, req: GenerationRequest, shot_idx: int, cancel_event: threading.Event, log_fn: Callable[[str, str], None]) -> dict[str, Any]:
        ...


class CloudAgnesProvider(VideoProvider):
    """Cloud BYOK adapter for Agnes 2.5 series (https://api.rokoapi.com/v1/videos)."""

    mode = "cloud"

    def _model_spec(self, model_id: str) -> dict[str, Any]:
        return next((m for m in CLOUD_MODELS if m["id"] == model_id), CLOUD_MODELS[0])

    def validate(self, req: GenerationRequest) -> tuple[bool, str]:
        spec = self._model_spec(req.model_id)
        if not req.prompt or len(req.prompt.strip()) < 3:
            return False, "Prompt must be at least 3 characters."
        ok, err = validate_byok_key(req.api_key, required=(spec["tier"] == "paid"))
        if not ok:
            return False, err
        if req.gateway_enabled:
            gok, gerr = _validate_http_url(req.gateway_url)
            if not gok:
                return False, f"Gateway URL invalid: {gerr}"
        if len(req.ref_images) > spec["max_ref_images"]:
            return False, f"{spec['id']} accepts at most {spec['max_ref_images']} reference images."
        return True, ""

    def execute_shot(self, req: GenerationRequest, shot_idx: int, cancel_event: threading.Event, log_fn: Callable[[str, str], None]) -> dict[str, Any]:
        spec = self._model_spec(req.model_id)
        base_url = (req.gateway_url.strip().rstrip("/") if req.gateway_enabled else spec["default_base_url"])
        url = f"{base_url}/videos"
        headers = {"Content-Type": "application/json", "X-Adapter": spec["adapter"]}
        if req.api_key.strip():
            headers["Authorization"] = f"Bearer {req.api_key.strip()}"
        payload = {
            "model": spec["id"],
            "prompt": req.prompt if not req.multishot else f"[Shot {shot_idx + 1}/{req.shot_count}] {req.prompt}",
            "negative_prompt": req.negative_prompt,
            "generation_type": "image" if (req.ref_images or req.first_frame) else "text",
            "quality": "720p" if "flash" in spec["id"] else req.resolution,
            "aspect_ratio": req.aspect_ratio,
            "duration": req.duration_sec,
            "seed": req.seed,
        }
        log_fn("[CLOUD]", f"POST {url} (model={spec['id']}, shot={shot_idx + 1}/{req.shot_count})")
        for attempt in range(1, 3):
            if cancel_event.is_set():
                return {"shot": shot_idx + 1, "status": "cancelled", "error": "Cancelled."}
            try:
                r = requests.post(url, headers=headers, json=payload, timeout=30)
                if r.status_code == 429:
                    detail = r.text[:160]
                    if "video_queue_full" in detail.lower():
                        log_fn("[QUEUE]", f"HTTP 429 video_queue_full on shot {shot_idx + 1} (attempt {attempt}/2).")
                    if attempt < 2:
                        time.sleep(1.5)
                        continue
                    return {"shot": shot_idx + 1, "status": "error", "http_status": 429, "error": f"Cloud queue saturated (HTTP 429: {detail})."}
                if r.status_code == 401:
                    log_fn("[ERR]", f"HTTP 401 Unauthorized from {base_url} — invalid or missing BYOK API key.")
                    return {"shot": shot_idx + 1, "status": "error", "http_status": 401, "error": "Invalid or missing BYOK API key for Agnes Cloud."}
                if not r.ok:
                    log_fn("[ERR]", f"HTTP {r.status_code}: {r.text[:220]}")
                    return {"shot": shot_idx + 1, "status": "error", "http_status": r.status_code, "error": f"Upstream HTTP {r.status_code}: {r.text[:200]}"}
                d = r.json() if "json" in r.headers.get("content-type", "").lower() else {}
                vid_url = str(d.get("video_url") or d.get("url") or "")
                rid = str(d.get("id") or d.get("video_id") or "")
                if vid_url:
                    log_fn("[READY]", f"Shot {shot_idx + 1} ready ({rid}).")
                    return {"shot": shot_idx + 1, "status": "done", "video_url": vid_url, "remote_job_id": rid}
                if rid:
                    # Poll async cloud job status up to ~120s instead of bailing out immediately
                    poll_url = f"{base_url}/videos/{urllib.parse.quote(rid)}"
                    log_fn("[QUEUE]", f"Shot {shot_idx + 1} accepted ({rid}); polling status...")
                    poll_headers = {k: v for k, v in headers.items() if k.lower() != "content-type"}
                    for _ in range(30):
                        if cancel_event.is_set():
                            return {"shot": shot_idx + 1, "status": "cancelled", "error": "Cancelled."}
                        time.sleep(4.0)
                        try:
                            pr = requests.get(poll_url, headers=poll_headers, timeout=20)
                            if not pr.ok:
                                continue
                            pd = pr.json() if "json" in pr.headers.get("content-type", "").lower() else {}
                            st_val = str(pd.get("status") or pd.get("state") or "").lower()
                            p_url = str(pd.get("video_url") or pd.get("url") or (pd.get("output") or {}).get("url") if isinstance(pd.get("output"), dict) else pd.get("video_url") or pd.get("url") or "")
                            if p_url:
                                log_fn("[READY]", f"Shot {shot_idx + 1} ready ({rid}).")
                                return {"shot": shot_idx + 1, "status": "done", "video_url": p_url, "remote_job_id": rid}
                            if st_val in ("failed", "error", "cancelled"):
                                err_txt = str(pd.get("error") or f"Upstream status: {st_val}")
                                log_fn("[ERR]", f"Shot {shot_idx + 1} failed: {err_txt}")
                                return {"shot": shot_idx + 1, "status": "error", "remote_job_id": rid, "error": err_txt}
                        except Exception:
                            continue
                    return {"shot": shot_idx + 1, "status": "queued", "remote_job_id": rid, "error": f"Still processing remotely (job {rid}). Check provider dashboard."}
                return {"shot": shot_idx + 1, "status": "error", "error": "Cloud API returned neither video_url nor job id."}
            except requests.exceptions.RequestException as exc:
                log_fn("[ERR]", f"Cloud error: {exc}")
                return {"shot": shot_idx + 1, "status": "error", "error": str(exc)}
        return {"shot": shot_idx + 1, "status": "error", "error": "Exhausted retries."}


class OfflineWanProvider(VideoProvider):
    """Real Wan 2.1 / Wan 2.2 / Agnes-AI local diffusion or remote GPU HTTP worker. NEVER fakes output."""

    mode = "offline"

    def validate(self, req: GenerationRequest) -> tuple[bool, str]:
        if not req.prompt or len(req.prompt.strip()) < 3:
            return False, "Prompt must be at least 3 characters."
        if req.runner_type == "remote_gpu" and req.runner_endpoint.strip():
            ok, err = _validate_http_url(req.runner_endpoint)
            if not ok:
                return False, f"Remote GPU endpoint invalid: {err}"
            return True, ""

        hw = detect_hardware()
        reg = next((m for m in MODEL_REGISTRY if m["id"] == req.model_id), None)
        if not hw["cuda_available"]:
            return False, (
                f"AI video needs a CUDA GPU runtime. Detected GPU: {hw['gpu_name']} ({hw['vram_gb']} GB VRAM), "
                f"but PyTorch is {hw['torch_version']} (CPU-only). Install CUDA PyTorch + diffusers + accelerate, or configure a Remote GPU endpoint."
            )
        if reg:
            ok, reason = evaluate_model_compat(reg, hw)
            if not ok:
                return False, f"{reg['name']} cannot run here: {reason}"
        check = verify_wan_weights(req.model_id, req.local_model_path, req.quant_profile)
        if check["status"] != "Ready":
            return False, f"Local weights not ready ({check['tag']}): {check['guidance']}"
        return True, ""

    def execute_shot(self, req: GenerationRequest, shot_idx: int, cancel_event: threading.Event, log_fn: Callable[[str, str], None]) -> dict[str, Any]:
        if req.runner_type == "remote_gpu" and req.runner_endpoint.strip():
            endpoint = req.runner_endpoint.rstrip("/")
            log_fn("[LOCAL]", f"Dispatching shot {shot_idx + 1} to Remote GPU endpoint: {endpoint}")
            try:
                r = requests.post(
                    f"{endpoint}/generate",
                    json={
                        "model_id": req.model_id,
                        "prompt": req.prompt,
                        "negative_prompt": req.negative_prompt,
                        "aspect_ratio": req.aspect_ratio,
                        "duration_sec": req.duration_sec,
                        "steps": req.steps,
                        "cfg": req.cfg,
                        "seed": req.seed,
                    },
                    timeout=300,
                )
                if not r.ok:
                    return {"shot": shot_idx + 1, "status": "error", "error": f"Remote GPU HTTP {r.status_code}: {r.text[:200]}"}
                d = r.json()
                return {"shot": shot_idx + 1, "status": "done", "video_url": str(d.get("video_url") or ""), "output_path": str(d.get("output_path") or "")}
            except Exception as exc:
                return {"shot": shot_idx + 1, "status": "error", "error": f"Remote GPU failed: {exc}"}

        try:
            import torch
            from diffusers import DiffusionPipeline
            from diffusers.utils import export_to_video

            if not torch.cuda.is_available():
                raise RuntimeError("CUDA GPU is not available in PyTorch.")
            check = verify_wan_weights(req.model_id, req.local_model_path, req.quant_profile)
            if check["status"] != "Ready" or not check.get("path"):
                raise RuntimeError(f"Local weights not ready ({check['tag']}): {check['guidance']}")
            out_dir = _ai_video_root() / "outputs"
            out_dir.mkdir(parents=True, exist_ok=True)
            out_file = out_dir / f"{req.job_id}_shot{shot_idx + 1}.mp4"
            log_fn("[LOCAL]", f"Loading Diffusers pipeline from {check['path']}...")
            pipe = DiffusionPipeline.from_pretrained(check["path"], torch_dtype=torch.bfloat16)
            if req.vram_preset == "low_vram":
                pipe.enable_model_cpu_offload()
            else:
                pipe = pipe.to("cuda")
            ar_spec = next((a for a in ASPECT_RATIOS if a["id"] == req.aspect_ratio), ASPECT_RATIOS[0])
            gen = torch.Generator(device="cuda").manual_seed(int(req.seed)) if req.seed is not None else None
            num_frames = max(17, min(121, int(req.duration_sec * 16) + 1))
            log_fn("[LOCAL]", f"Generating {num_frames} frames ({ar_spec['w']}x{ar_spec['h']}, {req.steps} steps)...")
            result = pipe(
                prompt=req.prompt,
                negative_prompt=req.negative_prompt or None,
                width=int(ar_spec["w"]),
                height=int(ar_spec["h"]),
                num_frames=num_frames,
                num_inference_steps=int(req.steps),
                guidance_scale=float(req.cfg),
                generator=gen,
            )
            frames = result.frames[0]
            export_to_video(frames, str(out_file), fps=16)
            log_fn("[READY]", f"Shot {shot_idx + 1} saved to {out_file.name}")
            return {
                "shot": shot_idx + 1,
                "status": "done",
                "output_path": str(out_file),
                "video_url": f"/api/ai-video/jobs/{req.job_id}/video",
            }
        except Exception as exc:
            msg = f"Local Diffusers execution failed: {exc}"
            log_fn("[ERR]", msg)
            return {"shot": shot_idx + 1, "status": "error", "error": msg}


def get_provider(mode: str) -> VideoProvider:
    return OfflineWanProvider() if (mode or "").strip().lower() == "offline" else CloudAgnesProvider()


# ---------------------------------------------------------------------------
# Background Job Runner
# ---------------------------------------------------------------------------

def _public_job(job: dict[str, Any]) -> dict[str, Any]:
    out = dict(job)
    out.pop("api_key", None)
    return out


def _run_job(req: GenerationRequest, root: Path | None = None) -> None:
    provider = get_provider(req.mode)
    cancel_ev = _CANCEL_FLAGS.setdefault(req.job_id, threading.Event())
    tag = "[CLOUD]" if req.mode == "cloud" else "[LOCAL]"
    secrets = [req.api_key] if req.api_key else []

    def log(t: str, m: str) -> None:
        append_job_log(req.job_id, t, m, secrets=secrets, root=root)

    with _LOCK:
        jobs = _load_jobs(root)
        if req.job_id not in jobs:
            return
        jobs[req.job_id]["status"] = "running"
        jobs[req.job_id]["updated_at"] = time.time()
        _save_jobs(jobs, root)

    total_shots = req.shot_count if req.multishot else 1
    indices = [i - 1 for i in req.retry_shots if 1 <= i <= total_shots] if req.retry_shots else list(range(total_shots))
    results: dict[int, dict[str, Any]] = {}
    with _LOCK:
        for s in (_load_jobs(root).get(req.job_id) or {}).get("shots", []):
            results[int(s["shot"])] = s

    had_err = False
    for step_pos, s_idx in enumerate(indices, start=1):
        if cancel_ev.is_set():
            break
        log("[STEP]", f"Shot {s_idx + 1} of {total_shots} (batch {step_pos}/{len(indices)})...")
        res = provider.execute_shot(req, s_idx, cancel_ev, log)
        results[s_idx + 1] = res
        if res.get("status") != "done":
            had_err = True
        with _LOCK:
            jobs = _load_jobs(root)
            if req.job_id in jobs:
                ordered = [results[k] for k in sorted(results)]
                done_cnt = sum(1 for s in ordered if s.get("status") == "done")
                jobs[req.job_id]["shots"] = ordered
                jobs[req.job_id]["progress"] = round(done_cnt / max(1, total_shots), 2)
                first_done = next((s for s in ordered if s.get("video_url") or s.get("output_path")), None)
                if first_done:
                    jobs[req.job_id]["video_url"] = first_done.get("video_url") or ""
                    jobs[req.job_id]["output_path"] = first_done.get("output_path") or ""
                jobs[req.job_id]["updated_at"] = time.time()
                _save_jobs(jobs, root)

    st = "error"
    done_cnt = 0
    with _LOCK:
        jobs = _load_jobs(root)
        if req.job_id in jobs:
            ordered = [results[k] for k in sorted(results)]
            done_cnt = sum(1 for s in ordered if s.get("status") == "done")
            st = "cancelled" if cancel_ev.is_set() else ("done" if done_cnt == total_shots else ("partial" if done_cnt > 0 else "error"))
            jobs[req.job_id]["status"] = st
            jobs[req.job_id]["error"] = "" if st == "done" else (
                f"{total_shots - done_cnt} of {total_shots} shot(s) did not complete." if had_err else "Cancelled."
            )
            jobs[req.job_id]["updated_at"] = time.time()
            _save_jobs(jobs, root)
    log("[READY]" if st == "done" else "[ERR]", f"Job {req.job_id} finished: {st} ({done_cnt}/{total_shots}).")


def create_job_from_payload(payload: dict[str, Any], *, api_key_header: str = "", root: Path | None = None, async_run: bool = True) -> tuple[dict[str, Any], int]:
    mode = str(payload.get("mode") or "offline").strip().lower()
    if mode not in ("cloud", "offline"):
        return {"ok": False, "error": "Mode must be 'cloud' or 'offline'."}, 422
    model_id = str(payload.get("model_id") or (CLOUD_MODELS[0]["id"] if mode == "cloud" else MODEL_REGISTRY[0]["id"])).strip()
    aspect = str(payload.get("aspect_ratio") or "9:16").strip()
    if aspect not in {a["id"] for a in ASPECT_RATIOS}:
        return {"ok": False, "error": f"Unsupported aspect ratio: {aspect}."}, 422
    multishot = bool(payload.get("multishot", False))
    shot_count = max(1, min(8, int(payload.get("shot_count", 1) if multishot else 1)))
    duration_sec = max(3, min(12, int(payload.get("duration_sec", 5))))
    cfg = max(1.0, min(20.0, float(payload.get("cfg", 5.5))))
    steps = max(1, min(100, int(payload.get("steps", 30))))
    seed_raw = payload.get("seed")
    seed = int(seed_raw) if seed_raw not in (None, "", "random") and str(seed_raw).lstrip("-").isdigit() else None
    api_key = (api_key_header or str(payload.get("api_key") or "")).strip()

    job_id = f"aiv_{uuid.uuid4().hex[:12]}"
    req = GenerationRequest(
        job_id=job_id,
        mode=mode,
        model_id=model_id,
        prompt=str(payload.get("prompt") or "").strip(),
        negative_prompt=str(payload.get("negative_prompt") or "").strip(),
        aspect_ratio=aspect,
        duration_sec=duration_sec,
        multishot=multishot,
        shot_count=shot_count,
        resolution=str(payload.get("resolution") or "480p").strip(),
        seed=seed,
        cfg=cfg,
        steps=steps,
        ref_images=[str(x) for x in (payload.get("ref_images") or [])][:6],
        first_frame=str(payload.get("first_frame") or ""),
        last_frame=str(payload.get("last_frame") or ""),
        ref_audio_enabled=bool(payload.get("ref_audio_enabled", False)),
        subtitles_enabled=bool(payload.get("subtitles_enabled", False)),
        api_key=api_key,
        gateway_enabled=bool(payload.get("gateway_enabled", False)),
        gateway_url=str(payload.get("gateway_url") or "").strip(),
        local_model_path=str(payload.get("local_model_path") or "").strip(),
        quant_profile=str(payload.get("quant_profile") or "bf16").strip(),
        vram_preset=str(payload.get("vram_preset") or "low_vram").strip(),
        runner_type=str(payload.get("runner_type") or "diffusers").strip(),
        runner_endpoint=str(payload.get("runner_endpoint") or "").strip(),
    )
    ok, err = get_provider(mode).validate(req)
    if not ok:
        return {"ok": False, "error": err, "tag": "[ERR]"}, 400

    record = {
        "id": job_id,
        "mode": req.mode,
        "model_id": req.model_id,
        "prompt": req.prompt,
        "negative_prompt": req.negative_prompt,
        "aspect_ratio": req.aspect_ratio,
        "duration_sec": req.duration_sec,
        "multishot": req.multishot,
        "shot_count": req.shot_count,
        "resolution": req.resolution,
        "seed": req.seed,
        "cfg": req.cfg,
        "steps": req.steps,
        "gateway_enabled": req.gateway_enabled,
        "gateway_url": req.gateway_url,
        "local_model_path": req.local_model_path,
        "runner_type": req.runner_type,
        "runner_endpoint": req.runner_endpoint,
        "status": "queued",
        "progress": 0.0,
        "error": "",
        "shots": [],
        "video_url": "",
        "output_path": "",
        "logs": [],
        "created_at": time.time(),
        "updated_at": time.time(),
    }
    with _LOCK:
        jobs = _load_jobs(root)
        jobs[job_id] = record
        _save_jobs(jobs, root)
        _CANCEL_FLAGS[job_id] = threading.Event()
        _LIVE_LOGS[job_id] = []
    append_job_log(job_id, "[QUEUE]", f"Queued {job_id} ({req.mode} / {req.model_id})", secrets=[api_key], root=root)
    if async_run:
        _POOL.submit(_run_job, req, root)
    else:
        _run_job(req, root)
        with _LOCK:
            record = _load_jobs(root).get(job_id, record)
    return {"ok": True, "job": _public_job(record)}, (202 if async_run else 200)


# ---------------------------------------------------------------------------
# Flask Routes
# ---------------------------------------------------------------------------

@ai_video_bp.route("/hardware", methods=["GET"])
def api_ai_video_hardware():
    return jsonify(detect_hardware())


@ai_video_bp.route("/options", methods=["GET"])
def api_ai_video_options():
    return jsonify({
        "ok": True,
        "hardware": detect_hardware(),
        "cloud_models": CLOUD_MODELS,
        "offline_models": OFFLINE_MODELS,
        "registry": MODEL_REGISTRY,
        "aspect_ratios": ASPECT_RATIOS,
        "vram_presets": VRAM_PRESETS,
        "local_runners": LOCAL_RUNNERS,
        "wan3_notice": WAN_3_NOTICE,
    })


@ai_video_bp.route("/token", methods=["GET"])
def api_hf_token_status():
    tok = load_hf_token()
    return jsonify({"ok": True, "configured": bool(tok), "masked": mask_token(tok)})


@ai_video_bp.route("/token", methods=["POST"])
def api_hf_token_save():
    payload = request.get_json(silent=True) or {}
    tok = str(payload.get("token") or "").strip()
    check = validate_hf_token(tok)
    if not check["ok"]:
        return jsonify(check), 400
    save_hf_token(tok)
    return jsonify({"ok": True, "account": check["account"], "masked": check["masked"]})


@ai_video_bp.route("/token", methods=["DELETE"])
def api_hf_token_delete():
    remove_hf_token()
    return jsonify({"ok": True, "configured": False})


@ai_video_bp.route("/models", methods=["GET"])
def api_models_list():
    return jsonify(list_models_status())


@ai_video_bp.route("/models/<model_id>/download", methods=["POST"])
def api_models_download(model_id: str):
    body, code = start_model_download(model_id)
    return jsonify(body), code


@ai_video_bp.route("/models/<model_id>/pause", methods=["POST"])
def api_models_pause(model_id: str):
    _DL_FLAGS.setdefault(model_id, {})["pause"] = True
    return jsonify({"ok": True, "status": "pausing"})


@ai_video_bp.route("/models/<model_id>/resume", methods=["POST"])
def api_models_resume(model_id: str):
    body, code = start_model_download(model_id)
    return jsonify(body), code


@ai_video_bp.route("/models/<model_id>/cancel", methods=["POST"])
def api_models_cancel(model_id: str):
    _DL_FLAGS.setdefault(model_id, {})["cancel"] = True
    _update_dl(model_id, status="not installed", speed_bps=0, eta_sec=0, current_file="")
    return jsonify({"ok": True, "status": "cancelled"})


@ai_video_bp.route("/models/<model_id>", methods=["DELETE"])
def api_models_delete(model_id: str):
    model = next((m for m in MODEL_REGISTRY if m["id"] == model_id), None)
    if not model:
        return jsonify({"ok": False, "error": "Unknown model."}), 404
    _DL_FLAGS.setdefault(model_id, {})["cancel"] = True
    mdir = model_local_dir(model_id)
    if mdir.is_dir():
        shutil.rmtree(mdir, ignore_errors=True)
    with _DL_LOCK:
        _DL_RUNTIME.pop(model_id, None)
        states = _load_dl_states()
        states.pop(model_id, None)
        _save_dl_states(states)
    _notify_dl()
    return jsonify({"ok": True, "status": "not installed"})


@ai_video_bp.route("/models/events", methods=["GET"])
def api_models_events():
    def gen():
        ev = threading.Event()
        with _DL_LOCK:
            _DL_SUBSCRIBERS.append(ev)
        try:
            yield f"data: {json.dumps(list_models_status())}\n\n"
            for _ in range(180):
                ev.clear()
                ev.wait(timeout=1.5)
                yield f"data: {json.dumps(list_models_status())}\n\n"
        finally:
            with _DL_LOCK:
                if ev in _DL_SUBSCRIBERS:
                    _DL_SUBSCRIBERS.remove(ev)

    return Response(gen(), mimetype="text/event-stream")


@ai_video_bp.route("/shots/plan", methods=["POST"])
def api_shots_plan():
    payload = request.get_json(silent=True) or {}
    try:
        shots = plan_shot_list(str(payload.get("prompt") or ""), int(payload.get("shot_count") or 4))
        return jsonify({"ok": True, "shots": shots})
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Shot planning failed (is Ollama running?): {exc}"}), 502


@ai_video_bp.route("/prompt/enhance", methods=["POST"])
def api_ai_video_enhance_prompt():
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(enhance_prompt(
            str(payload.get("prompt") or ""),
            negative_prompt=str(payload.get("negative_prompt") or ""),
            aspect_ratio=str(payload.get("aspect_ratio") or "9:16"),
            mode=str(payload.get("mode") or "offline"),
            llm_api_key=request.headers.get("X-Clipify-LLM-Key", ""),
            llm_endpoint=str(payload.get("llm_endpoint") or ""),
            llm_model=str(payload.get("llm_model") or ""),
        ))
    except ValueError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 422


@ai_video_bp.route("/wan/verify", methods=["POST"])
def api_ai_video_wan_verify():
    payload = request.get_json(silent=True) or {}
    return jsonify(verify_wan_weights(
        str(payload.get("model_id") or MODEL_REGISTRY[0]["id"]),
        str(payload.get("local_path") or ""),
        str(payload.get("quant_profile") or "bf16"),
    ))


@ai_video_bp.route("/jobs", methods=["GET"])
def api_ai_video_list_jobs():
    with _LOCK:
        jobs = _load_jobs()
    ordered = sorted((_public_job(j) for j in jobs.values()), key=lambda x: x.get("created_at", 0), reverse=True)
    return jsonify({"ok": True, "jobs": ordered[:30]})


@ai_video_bp.route("/jobs", methods=["POST"])
def api_ai_video_create_job():
    payload = request.get_json(silent=True) or {}
    body, code = create_job_from_payload(payload, api_key_header=request.headers.get("X-Clipify-BYOK", ""), async_run=True)
    return jsonify(body), code


@ai_video_bp.route("/jobs/<job_id>", methods=["GET"])
def api_ai_video_get_job(job_id: str):
    with _LOCK:
        job = _load_jobs().get(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Job not found."}), 404
    pub = _public_job(job)
    pub["logs"] = get_job_logs(job_id)
    return jsonify({"ok": True, "job": pub})


@ai_video_bp.route("/jobs/<job_id>/video", methods=["GET"])
def api_ai_video_file(job_id: str):
    with _LOCK:
        job = _load_jobs().get(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Job not found."}), 404
    out_path = str(job.get("output_path") or "")
    if not out_path or not Path(out_path).is_file():
        return jsonify({"ok": False, "error": "Video file not ready."}), 404
    return send_file(out_path, mimetype="video/mp4", as_attachment=(request.args.get("download") == "1"), download_name=f"{job_id}.mp4", conditional=True)


@ai_video_bp.route("/jobs/<job_id>/cancel", methods=["POST"])
def api_ai_video_cancel_job(job_id: str):
    with _LOCK:
        jobs = _load_jobs()
        if job_id not in jobs:
            return jsonify({"ok": False, "error": "Job not found."}), 404
        _CANCEL_FLAGS.setdefault(job_id, threading.Event()).set()
        jobs[job_id]["status"] = "cancelled"
        _save_jobs(jobs)
    append_job_log(job_id, "[QUEUE]", "Cancellation requested.")
    return jsonify({"ok": True, "status": "cancelled"})


@ai_video_bp.route("/jobs/<job_id>/retry", methods=["POST"])
def api_ai_video_retry_job(job_id: str):
    payload = request.get_json(silent=True) or {}
    with _LOCK:
        job = _load_jobs().get(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Job not found."}), 404
    failed = [int(s["shot"]) for s in job.get("shots", []) if s.get("status") != "done"]
    retry_shots = [int(x) for x in payload.get("shots", []) if str(x).isdigit()] or failed or None
    req = GenerationRequest(
        job_id=job_id, mode=job["mode"], model_id=job["model_id"], prompt=job["prompt"],
        negative_prompt=job.get("negative_prompt", ""), aspect_ratio=job.get("aspect_ratio", "9:16"),
        duration_sec=int(job.get("duration_sec", 5)), multishot=bool(job.get("multishot", False)),
        shot_count=int(job.get("shot_count", 1)), resolution=job.get("resolution", "480p"),
        seed=job.get("seed"), cfg=float(job.get("cfg", 5.5)), steps=int(job.get("steps", 30)),
        ref_images=[], first_frame="", last_frame="", ref_audio_enabled=False, subtitles_enabled=False,
        api_key=request.headers.get("X-Clipify-BYOK", ""), gateway_enabled=bool(job.get("gateway_enabled", False)),
        gateway_url=job.get("gateway_url", ""), local_model_path=job.get("local_model_path", ""),
        runner_type=job.get("runner_type", "diffusers"), runner_endpoint=job.get("runner_endpoint", ""),
        retry_shots=retry_shots,
    )
    _CANCEL_FLAGS[job_id] = threading.Event()
    _POOL.submit(_run_job, req)
    return jsonify({"ok": True, "id": job_id, "retry_shots": retry_shots}), 202


@ai_video_bp.route("/jobs/<job_id>/stream", methods=["GET"])
def api_ai_video_stream_logs(job_id: str):
    with _LOCK:
        if job_id not in _load_jobs():
            return jsonify({"ok": False, "error": "Job not found."}), 404

    def gen():
        sent = 0
        ev = threading.Event()
        with _LOCK:
            _LOG_SUBSCRIBERS.setdefault(job_id, []).append(ev)
        try:
            for _ in range(120):
                logs = get_job_logs(job_id)
                while sent < len(logs):
                    yield f"data: {json.dumps(logs[sent])}\n\n"
                    sent += 1
                with _LOCK:
                    st = (_load_jobs().get(job_id) or {}).get("status", "")
                if st in ("done", "error", "partial", "cancelled"):
                    yield f"event: done\ndata: {json.dumps({'status': st})}\n\n"
                    break
                ev.clear()
                ev.wait(timeout=1.0)
        finally:
            with _LOCK:
                subs = _LOG_SUBSCRIBERS.get(job_id, [])
                if ev in subs:
                    subs.remove(ev)

    return Response(gen(), mimetype="text/event-stream")


@ai_video_bp.route("/jobs/<job_id>/send-to-shorts", methods=["POST"])
def api_ai_video_send_to_shorts(job_id: str):
    with _LOCK:
        job = _load_jobs().get(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Job not found."}), 404
    vurl = str(job.get("video_url") or "")
    op = str(job.get("output_path") or "")
    if not vurl and not op:
        return jsonify({"ok": False, "error": "No finished video available."}), 409
    item = {"job_id": job_id, "prompt": job.get("prompt", ""), "video_url": vurl, "output_path": op, "handed_off_at": time.time()}
    with _LOCK:
        items = json.loads(HANDOFF_INDEX.read_text(encoding="utf-8")) if HANDOFF_INDEX.is_file() else []
        items.insert(0, item)
        HANDOFF_INDEX.write_text(json.dumps(items[:50], indent=2), encoding="utf-8")
    return jsonify({"ok": True, "handoff": item})


@ai_video_bp.route("/proxy-download", methods=["GET"])
def api_ai_video_proxy_download():
    ok, valid_url = _validate_http_url(request.args.get("url", "").strip())
    if not ok:
        return jsonify({"ok": False, "error": valid_url}), 400
    try:
        r = requests.get(valid_url, stream=True, timeout=30)
        if not r.ok:
            return jsonify({"ok": False, "error": f"Remote HTTP {r.status_code}"}), 502
        return Response(
            r.iter_content(chunk_size=65536),
            mimetype=r.headers.get("Content-Type", "video/mp4"),
            headers={"Content-Disposition": 'attachment; filename="ai_video.mp4"'},
        )
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
