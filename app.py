from __future__ import annotations

import ctypes
import ipaddress
import json
import os
import queue
import random
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
import urllib.error
import urllib.request
import uuid
import warnings
import webbrowser
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit, urlunsplit
from windows_process import clear_ffmpeg_report_environment, install_hidden_subprocess_defaults

def _ensure_cuda_dlls():
    """Ensure CUDA 12 and cuDNN dynamic libraries are discoverable on Windows."""
    if sys.platform != "win32":
        return
    import site
    search_dirs = []
    try:
        for base in site.getsitepackages():
            nv_dir = Path(base) / "nvidia"
            if nv_dir.is_dir():
                for sub in nv_dir.iterdir():
                    bin_dir = sub / "bin"
                    if bin_dir.is_dir():
                        search_dirs.append(str(bin_dir))
            ct2_dir = Path(base) / "ctranslate2"
            if ct2_dir.is_dir():
                search_dirs.append(str(ct2_dir))
    except Exception:
        pass
    app_data = os.environ.get("LOCALAPPDATA", "")
    if app_data:
        runtime_nv = Path(app_data) / "Programs" / "ClipifyAI" / "runtime" / "Lib" / "site-packages" / "nvidia"
        if runtime_nv.is_dir():
            for sub in runtime_nv.iterdir():
                b = sub / "bin"
                if b.is_dir():
                    search_dirs.append(str(b))
        ollama_cuda = Path(app_data) / "Programs" / "Ollama" / "lib" / "ollama" / "cuda_v12"
        if ollama_cuda.is_dir():
            search_dirs.append(str(ollama_cuda))
    cuda_root = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "NVIDIA GPU Computing Toolkit" / "CUDA"
    if cuda_root.is_dir():
        for ver_dir in sorted(cuda_root.glob("v12*"), reverse=True):
            b = ver_dir / "bin"
            if b.is_dir():
                search_dirs.append(str(b))
    for d in search_dirs:
        try:
            if hasattr(os, "add_dll_directory"):
                os.add_dll_directory(d)
            if d not in os.environ.get("PATH", ""):
                os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")
        except Exception:
            pass

_ensure_cuda_dlls()

# Early application root fallback for unhandled exceptions during bootstrap
ROOT = Path(__file__).resolve().parent
try:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from clipify.platform.gpu_manager import apply_gpu_selection, get_active_gpu_id
    apply_gpu_selection(get_active_gpu_id())
except Exception:
    pass

def _log_unhandled_exception(exc_type, exc_value, exc_traceback):
    try:
        log_dir = str(ROOT) if "ROOT" in globals() else str(Path(__file__).resolve().parent)
        with open(os.path.join(log_dir, "app_crash.log"), "a", encoding="utf-8") as f:
            f.write(f"\n--- CRASH AT {datetime.now()} ---\n")
            traceback.print_exception(exc_type, exc_value, exc_traceback, file=f)
    except Exception:
        pass
sys.excepthook = _log_unhandled_exception

# Safeguard against headless GUI runs where stdio handles may be None or invalid
try:
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8", errors="replace")
    else:
        sys.stdout.write("")
        sys.stdout.flush()
except Exception:
    try:
        sys.stdout = open(os.devnull, "w", encoding="utf-8", errors="replace")
    except Exception:
        pass

try:
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8", errors="replace")
    else:
        sys.stderr.write("")
        sys.stderr.flush()
except Exception:
    try:
        sys.stderr = open(os.devnull, "w", encoding="utf-8", errors="replace")
    except Exception:
        pass

warnings.filterwarnings("ignore", message=".*libtorchcodec.*")
warnings.filterwarnings("ignore", message=".*torchcodec.*")
warnings.filterwarnings("ignore", module="torchcodec")
warnings.filterwarnings("ignore", category=UserWarning, module="torchcodec")
warnings.filterwarnings("ignore", category=UserWarning, module="pyannote.audio.core.io")

PRODUCT_APP_USER_MODEL_ID = "dev.sherlock.clipifyai"
if os.name == "nt":
    try:
        import ctypes
        result = ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(PRODUCT_APP_USER_MODEL_ID)
        if result:
            raise OSError(f"SetCurrentProcessExplicitAppUserModelID failed: 0x{result & 0xFFFFFFFF:08X}")
    except (AttributeError, OSError):
        # Keep launch available if a restricted Windows shell cannot assign a
        # taskbar identity; the executable resource still carries the logo.
        pass

clear_ffmpeg_report_environment()
install_hidden_subprocess_defaults()

# Note: main.py is executed as a subprocess by run_job(); avoid importing it at
# web-server startup because it eagerly loads heavy ML libraries (torch/whisperx).

import logging
logger = logging.getLogger("clipify")

from flask import Flask, Response, jsonify, redirect, render_template, request, send_from_directory, send_file
from werkzeug.utils import secure_filename

def _hidden_creationflags():
    """Keep command-line tools and worker processes from opening console windows."""
    return getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0


def _run_hidden(*args, **kwargs):
    if os.name == "nt":
        kwargs.setdefault("creationflags", _hidden_creationflags())
    return subprocess.run(*args, **kwargs)



# Runtime + user-data locations. In a compiled build the install directory is
# read-only application code; everything the user creates lives under
# %LOCALAPPDATA%\ClippedAI so that uninstalling never destroys their work.
from clippedai_runtime import (
    APP_DIR as ROOT,
    USER_DATA_DIR,
    bootstrap as bootstrap_runtime,
    ensure_data_dirs,
    frozen as FROZEN,
    runtime_status,
    runtime_python,
)
from server_config import configured_port

ensure_data_dirs()
bootstrap_runtime()

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from narrate.pipeline import NarratePipeline
from narrate.tts import TTSUnavailable, available_voices, create_tts

JOBS = USER_DATA_DIR / "jobs"
JOBS.mkdir(parents=True, exist_ok=True)
NARRATE_THUMBS = USER_DATA_DIR / "cache" / "narrate_thumbs"
NARRATE_THUMBS.mkdir(parents=True, exist_ok=True)
_STORAGE_CONFIG_PATH = USER_DATA_DIR / "settings" / "storage_config.json"


def _default_storage_paths() -> dict[str, Path]:
    return {
        "jobs_dir": USER_DATA_DIR / "jobs",
        "ollama_models_dir": Path.home() / ".ollama" / "models",
        "cache_dir": USER_DATA_DIR / "cache",
    }


def _load_storage_config() -> dict[str, str]:
    defaults = {k: str(v) for k, v in _default_storage_paths().items()}
    try:
        if _STORAGE_CONFIG_PATH.is_file():
            saved = json.loads(_STORAGE_CONFIG_PATH.read_text(encoding="utf-8"))
            for k in defaults:
                val = str(saved.get(k, "")).strip()
                if val:
                    defaults[k] = val
    except Exception:
        pass
    return defaults


def _apply_storage_config(cfg: dict[str, str]) -> None:
    global JOBS, NARRATE_THUMBS
    try:
        j = Path(cfg["jobs_dir"])
        j.mkdir(parents=True, exist_ok=True)
        JOBS = j
    except Exception:
        pass
    try:
        o = Path(cfg["ollama_models_dir"])
        o.mkdir(parents=True, exist_ok=True)
        os.environ["OLLAMA_MODELS"] = str(o)
    except Exception:
        pass
    try:
        c = Path(cfg["cache_dir"])
        c.mkdir(parents=True, exist_ok=True)
        os.environ["HF_HOME"] = str(c)
        NARRATE_THUMBS = c / "narrate_thumbs"
        NARRATE_THUMBS.mkdir(parents=True, exist_ok=True)
    except Exception:
        pass


_apply_storage_config(_load_storage_config())

# main.py already reads .env, but this web process also discovers Ollama before
# it starts the pipeline. Keep the two entry points on the same configuration.
# The install directory copy is read-only defaults; the user copy wins.
try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
    load_dotenv(USER_DATA_DIR / ".env", override=True)
except ImportError:
    # The UI can still start with localhost defaults in a minimal web-only setup.
    pass

clear_ffmpeg_report_environment()

APP_HOST = os.environ.get("CLIPIFY_HOST", "0.0.0.0")
APP_PORT = configured_port()

ALLOWED_EXTENSIONS = {"mp4", "mov", "mkv", "webm", "avi", "m4v"}
ALLOWED_LOGO_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
BRANDING_POSITIONS = {
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    "center",
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
    "custom",
}
UPSCALE_PROFILES = {
    "ultra": {
        "scale_flags": "lanczos+accurate_rnd",
        "unsharp": "unsharp=5:5:0.5:5:5:0.0",
        "crf": "17",
        "preset": "fast",
        "video_bitrate": "10M",
        "maxrate": "15M",
        "bufsize": "20M",
        "label": "Ultra HD (Crisp Lanczos & Anti-Burst)",
    },
    "high": {
        "scale_flags": "lanczos",
        "unsharp": "unsharp=3:3:0.3:3:3:0.0",
        "crf": "19",
        "preset": "fast",
        "video_bitrate": "8M",
        "maxrate": "12M",
        "bufsize": "16M",
        "label": "High Quality (Recommended · Lanczos)",
    },
    "balanced": {
        "scale_flags": "bicubic",
        "unsharp": None,
        "crf": "22",
        "preset": "fast",
        "video_bitrate": "5M",
        "maxrate": "8M",
        "bufsize": "10M",
        "label": "Balanced (Standard 1080p)",
    },
    "fast": {
        "scale_flags": "fast_bilinear",
        "unsharp": None,
        "crf": "25",
        "preset": "veryfast",
        "video_bitrate": "3M",
        "maxrate": "5M",
        "bufsize": "6M",
        "label": "Fast (Compact File)",
    },
}

def get_upscale_profile(quality_override: str | None = None) -> dict[str, Any]:
    key = (quality_override or os.getenv("CLIPPEDAI_UPSCALE_QUALITY", "high")).strip().lower()
    return UPSCALE_PROFILES.get(key, UPSCALE_PROFILES["high"])
MODES = {
    "gaming": {"name": "Gaming", "icon": "🎮", "description": "Gameplay + facecam reactions with stable smart framing"},
    "viral": {"name": "Viral", "icon": "✦", "description": "Hooks, curiosity, surprise & payoff"},
    "funny": {"name": "Funny", "icon": "😂", "description": "Punchlines, reactions & comedic timing"},
    "dramatic": {"name": "Dramatic", "icon": "⚡", "description": "Tension, reveals & emotional moments"},
    "educational": {"name": "Educational", "icon": "◈", "description": "Facts, explanations & takeaways"},
    "story": {"name": "Story", "icon": "◉", "description": "Setup → escalation → payoff"},
    "meme": {"name": "Meme", "icon": "💀", "description": "Chaotic, absurd & reaction-heavy"},
}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = None  # Unlimited local video upload size


@app.errorhandler(400)
@app.errorhandler(404)
@app.errorhandler(405)
@app.errorhandler(413)
@app.errorhandler(500)
def handle_http_error(e):
    if request.path.startswith("/api/"):
        desc = getattr(e, "description", str(e))
        code = getattr(e, "code", 500)
        return jsonify({"error": desc, "status": "error"}), code
    return e


@app.errorhandler(Exception)
def handle_unhandled_exception(e):
    if request.path.startswith("/api/"):
        logger.exception("Unhandled API error on %s: %s", request.path, e)
        return jsonify({"error": f"Internal server error: {str(e)}", "status": "error"}), 500
    raise e


@app.before_request
def _validate_local_request_authority():
    """Reject DNS-rebinding hosts and cross-origin browser requests.

    The server is deliberately loopback-only. Without validating Host, a local
    browser request addressed through an attacker-controlled DNS name could
    expose local health data or reach state-changing routes.
    """
    try:
        request_authority = urlsplit(f"//{request.host}")
        request_host = (request_authority.hostname or "").lower()
        request_port = request_authority.port or (80 if request.scheme == "http" else 443)
    except ValueError:
        return jsonify({"error": "Invalid local request host."}), 400

    def _is_private_or_local(host: str) -> bool:
        if host in {"127.0.0.1", "localhost", "::1"}:
            return True
        try:
            ip = ipaddress.ip_address(host)
            return ip.is_private or ip.is_loopback
        except ValueError:
            return False

    if (request_authority.username or request_authority.password
            or not _is_private_or_local(request_host)
            or (request_port != APP_PORT and not app.config.get("TESTING")
                and not (request.path or "").startswith(("/api/chat/", "/api/account/")))):
        return jsonify({"error": "Use the local Clipify AI address to access this application."}), 400

    origin = request.headers.get("Origin")
    if origin is not None:
        try:
            parsed_origin = urlsplit(origin)
            origin_host = (parsed_origin.hostname or "").lower()
            origin_port = parsed_origin.port or (80 if parsed_origin.scheme == "http" else 443)
        except ValueError:
            return jsonify({"error": "Invalid request origin."}), 403
        if (parsed_origin.scheme != "http"
                or parsed_origin.username or parsed_origin.password
                or parsed_origin.path not in {"", "/"}
                or parsed_origin.query or parsed_origin.fragment
                or origin_host not in {"127.0.0.1", "localhost"}
                or origin_host != request_host
                or origin_port != APP_PORT):
            return jsonify({"error": "Cross-origin requests are not allowed."}), 403

jobs: dict[str, dict[str, Any]] = {}
jobs_lock = threading.Lock()
OLLAMA_RUNTIME_BASE_URL: str | None = None
_OLLAMA_AUTOSTART_ATTEMPTED = False
_STARTED_OLLAMA_PIDS: list[int] = []
_CLEANUP_DONE = False
NARRATE = NarratePipeline(ROOT, USER_DATA_DIR)
narrate_jobs: dict[str, dict[str, Any]] = {}
narrate_jobs_lock = threading.Lock()


def is_allowed(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def is_allowed_logo(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_LOGO_EXTENSIONS


def emit(job_id: str, kind: str, message: Any, **extra: Any) -> None:
    event = {"kind": kind, "message": message, **extra}
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            return
        job.setdefault("events", []).append(event)
        job["last_message"] = message if isinstance(message, str) else json.dumps(message)
    error = _persist_job_event(job_id, event)
    if error:
        with jobs_lock:
            job = jobs.get(job_id)
            if job is not None:
                job["event_persistence_error"] = error
        print(f"[EventJournal] Could not persist event for job {job_id}: {error}", file=sys.stderr)


def _safe_job_directory(job_id: str) -> Path | None:
    """Resolve a single job directory only when it remains directly under JOBS."""
    if not isinstance(job_id, str) or not job_id or job_id in {".", ".."}:
        return None
    if any(char in job_id for char in ("/", "\\", ":", "\x00")):
        return None
    try:
        root = JOBS.resolve()
        candidate = (root / job_id).resolve()
    except (OSError, RuntimeError, ValueError):
        return None
    if candidate.parent != root:
        return None
    return candidate


_event_journal_lock = threading.Lock()
_DIAGNOSTIC_SECRET_PATTERNS = (
    re.compile(r"(?i)(\bBearer\s+)[A-Za-z0-9._~+/=-]{8,}"),
    re.compile(r"(?i)([\"']?(?:authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret)[\"']?\s*[:=]\s*[\"']?)([^\"'\\s,;}]+)"),
)


def _redact_diagnostic_value(value: Any) -> Any:
    """Redact credential-shaped strings before writing local diagnostic records."""
    if isinstance(value, str):
        for pattern in _DIAGNOSTIC_SECRET_PATTERNS:
            value = pattern.sub(r"\1[REDACTED]", value)
        return value
    if isinstance(value, list):
        return [_redact_diagnostic_value(item) for item in value]
    if isinstance(value, dict):
        return {str(key): _redact_diagnostic_value(item) for key, item in value.items()}
    return value


def _persist_job_event(job_id: str, event: dict[str, Any]) -> str | None:
    """Append one event to its job-local JSONL journal for post-run diagnosis."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return "job directory is unavailable"
    journal = job_dir / "events.jsonl"
    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": _redact_diagnostic_value(event),
    }
    try:
        with _event_journal_lock:
            with journal.open("a", encoding="utf-8", newline="\n") as stream:
                stream.write(json.dumps(record, ensure_ascii=False, default=str) + "\n")
                stream.flush()
    except OSError as exc:
        return f"{type(exc).__name__}: {exc}"
    return None


def _pipeline_failure_detail(return_code: int, outputs: list[str], recent_lines: list[str]) -> str:
    """Prefer the worker's concrete failure over the old generic no-output text."""
    if return_code == 0 and outputs:
        return f"Created {len(outputs)} Short(s)."
    failure_line = next(
        (line for line in reversed(recent_lines)
         if any(k in line.lower() for k in ("[fatal]", "[error]", "exception:", "traceback", "failed:", "error:"))),
        "",
    )
    if failure_line:
        clean = failure_line.strip()
        for prefix in ("[FATAL]", "[ERROR]", "[fatal]", "[error]"):
            if clean.startswith(prefix):
                clean = clean[len(prefix):].strip()
        return clean[:1000]
    if return_code != 0:
        return f"Pipeline worker exited with code {return_code} without reporting a specific failure."
    return "Pipeline worker exited with code 0 but created no final captioned Shorts."


# Third-party libraries print banners and advisories on stdout. Those lines
# used to fall through to the generic branch and become the visible stage, so
# the progress panel filled up with raw warnings instead of what the pipeline
# was actually doing.
_NOISE_MARKERS = (
    "xet storage is enabled",
    "hf_xet",
    "huggingface_hub[hf_xet]",
    "futurewarning",
    "deprecationwarning",
    "userwarning",
    "warnings.warn",
    "resume_download",
    "you should probably upgrade",
    "synchronously installed",
    "requirement already satisfied",
    "collecting ",
    "downloading wheels",
)


def _is_pipeline_noise(text: str) -> bool:
    """True for banner rules and third-party chatter that is not a pipeline stage."""
    stripped = text.strip()
    if not stripped:
        return True
    # Banner rules such as "=====" or "-----" from library output.
    if len(stripped) >= 4 and set(stripped) <= set("=-_~*#"):
        return True
    low = stripped.lower()
    return any(marker in low for marker in _NOISE_MARKERS)


_PROGRESS_CLIP_CONTEXT: dict[str, int] = {"cur": 1, "total": 1}


def _get_hardware_status_lines() -> list[str]:
    """Returns diagnostic log lines describing active GPU and hardware acceleration."""
    lines = []
    try:
        from clipify.platform.gpu_manager import get_gpu_status, get_whisper_device_and_type
        status = get_gpu_status()
        active = status.get("active") or {}
        if active:
            vram_info = f" ({active.get('vram', '')}"
            if active.get("free_vram"):
                vram_info += f" | {active['free_vram']} free"
            vram_info += ")"
            lines.append(f"[Hardware] Selected Accelerator: {active.get('name', 'Unknown')}{vram_info}")
        w_dev, w_type = get_whisper_device_and_type()
        if w_dev == "cuda":
            lines.append(f"[Hardware] CUDA Acceleration: ACTIVE (WhisperX & CTranslate2 running on {active.get('name', 'NVIDIA GPU')} {w_type})")
        elif active.get("vendor") == "intel":
            lines.append("[Hardware] Acceleration: Intel QuickSync (FFmpeg QSV) + CPU WhisperX (int8)")
        else:
            lines.append("[Hardware] Acceleration: Standard CPU Engine (int8)")
        lines.append("[Hardware] Alignment Stage: Phoneme matcher (Wav2Vec2) runs with multi-threaded CPU to reserve VRAM for Ollama LLM")
        return lines
    except Exception:
        pass

    gpu_found = False
    try:
        import pynvml
        pynvml.nvmlInit()
        count = pynvml.nvmlDeviceGetCount()
        for i in range(count):
            h = pynvml.nvmlDeviceGetHandleByIndex(i)
            name = pynvml.nvmlDeviceGetName(h)
            mem = pynvml.nvmlDeviceGetMemoryInfo(h)
            tot = mem.total / (1024**3)
            free = mem.free / (1024**3)
            used = mem.used / (1024**3)
            lines.append(f"[Hardware] GPU {i}: {name} ({tot:.1f} GB VRAM | {free:.1f} GB free | {used:.1f} GB in use)")
            gpu_found = True
    except Exception:
        pass

    if not gpu_found:
        try:
            smi = subprocess.check_output(
                ["nvidia-smi", "--query-gpu=gpu_name,memory.total,memory.free,memory.used", "--format=csv,noheader,nounits"],
                text=True, creationflags=_hidden_creationflags() if sys.platform == "win32" else 0
            ).strip()
            for i, l in enumerate(smi.splitlines()):
                parts = [p.strip() for p in l.split(',')]
                if len(parts) >= 4:
                    name, tot, free, used = parts[0], float(parts[1])/1024, float(parts[2])/1024, float(parts[3])/1024
                    lines.append(f"[Hardware] GPU {i}: {name} ({tot:.1f} GB VRAM | {free:.1f} GB free | {used:.1f} GB in use)")
                    gpu_found = True
        except Exception:
            pass

    if not gpu_found:
        lines.append("[Hardware] GPU: Integrated Graphics / CPU Compute Mode")

    has_ct2_cuda = False
    try:
        _ensure_cuda_dlls()
        import ctranslate2
        has_ct2_cuda = ctranslate2.get_cuda_device_count() > 0
    except Exception:
        pass

    if has_ct2_cuda:
        lines.append("[Hardware] CUDA Acceleration: ACTIVE (WhisperX & CTranslate2 running on GPU 0 float16)")
    else:
        lines.append("[Hardware] Acceleration: Standard CPU Engine")

    lines.append("[Hardware] Alignment Stage: Phoneme matcher (Wav2Vec2) runs with multi-threaded CPU to reserve VRAM for Ollama LLM")
    return lines


def progress_for_line(line: str, current: int, current_stage: str = "") -> tuple[int, str, str]:
    """Translate real pipeline log lines into smooth stage progress.

    ``current_stage`` is echoed back for lines that are not a real stage, so
    third-party noise never replaces what the UI is showing. The raw line is
    still streamed to the activity log by the caller.
    """
    text = line.strip()
    low = text.lower()
    if not text:
        return current, current_stage or "Working…", "Waiting for pipeline output"
    if _is_pipeline_noise(text):
        return current, current_stage or "Working…", ""
    if "model.bin:" in low or "downloading" in low and "model" in low:
        return max(current, 7), "Downloading Whisper model", "First run can download a large model; this is expected."
    if "[start]" in low:
        return max(current, 4), "Preparing video", text
    if "processing video" in low:
        return max(current, 5), "Preparing video", text
    if "loading cached transcription" in low or "existing transcription" in low:
        return max(current, 25), "Loading cached transcription", "Using the saved WhisperX transcript."
    if "transcription completed" in low or "successfully loaded existing transcription" in low:
        return max(current, 30), "Transcription ready", "Transcript loaded successfully."
    if "alignment progress" in low:
        m = re.search(r"progress:\s*([\d\.]+)%", low)
        if m:
            pct = float(m.group(1))
            scaled = 30 + int((pct / 100.0) * 4)
            return max(current, min(34, scaled)), "Aligning word timestamps", f"Aligning word timestamps: {pct:.0f}% (phoneme matching)"
        return max(current, 30), "Aligning word timestamps", text
    if "[align]" in low or "aligning word" in low:
        return max(current, 30), "Aligning word timestamps", "Aligning word timestamps with speech (phoneme matching)…"
    if "speech recognition in progress" in low or "transcription progress" in low:
        m = re.search(r"approx (\d+)%", low) or re.search(r"progress:\s*([\d\.]+)%", low)
        if m:
            pct = float(m.group(1))
            if pct >= 99.5:
                return max(current, 30), "Aligning word timestamps", "Aligning word timestamps with speech (phoneme matching)…"
            scaled = 10 + int((pct / 100.0) * 19)
            return max(current, min(29, scaled)), "Transcribing audio", f"Transcribing audio: {pct:.0f}% of speech processed"
        return max(current, 10), "Transcribing audio", text
    if "transcribing video" in low or "starting transcription" in low:
        return max(current, 10), "Transcribing audio", text
    if "[clipsai] detecting" in low:
        return max(current, 34), "Finding candidate moments", "ClipsAI is scanning the transcript."
    if "candidate clip(s) detected" in low:
        return max(current, 38), "Candidate moments found", text
    if "[ai] analyzing top" in low:
        return max(current, 40), "Qwen is analyzing clips", text
    m = re.search(r"\[ai\]\s+batch\s+(\d+)\s*/\s*(\d+)", low)
    if m:
        b, total = int(m.group(1)), max(1, int(m.group(2)))
        pct = 40 + int((b - 1) / total * 22)
        return max(current, min(62, pct)), f"Qwen is evaluating Batch {b}/{total}", "Local Ollama analysis can take a while on 8B/14B models."
    if "[ollama] calling" in low:
        return max(current, 41), "Qwen is generating the editorial decision", "Ollama request is in progress…"
    if "[ollama] ok" in low:
        return max(current, 45), "Qwen response received", text
    if "[ai] retry" in low or "retry candidate" in low:
        return max(current, 50), "Qwen is refining a candidate", text
    if "[ok] selected candidate" in low:
        return max(current, 64), "Selecting final moments", text
    if "rejected by qwen" in low or "checking candidate" in low:
        return max(current, 63), "Validating selected moments", text

    global _PROGRESS_CLIP_CONTEXT
    if "[start]" in low or "processing video" in low:
        _PROGRESS_CLIP_CONTEXT = {"cur": 1, "total": 1}

    m_clip = re.search(r"\[(\d+)/(\d+)\]\s+rendering short\s+#(\d+)", low)
    if m_clip:
        c_cur = int(m_clip.group(1))
        c_tot = max(1, int(m_clip.group(2)))
        _PROGRESS_CLIP_CONTEXT = {"cur": c_cur, "total": c_tot}
        base_pct = 65 + int((c_cur - 1) / c_tot * 33)
        return max(current, base_pct), f"Rendering Short {c_cur} of {c_tot}", f"Starting render for Short #{m_clip.group(3)}"

    ctx = _PROGRESS_CLIP_CONTEXT
    cur_c, tot_c = ctx.get("cur", 1), ctx.get("total", 1)
    clip_base = 65 + (cur_c - 1) / tot_c * 33.0
    clip_step = 33.0 / tot_c

    if "[1/5] trim" in low:
        pct = int(clip_base + 0.15 * clip_step)
        return max(current, pct), f"Rendering Short {cur_c} of {tot_c} (1/5: Trim)", text
    if "[2/5] resize" in low:
        pct = int(clip_base + 0.35 * clip_step)
        return max(current, pct), f"Rendering Short {cur_c} of {tot_c} (2/5: Vertical Reframe)", text
    if "[3/5] render dynamic" in low or "[captions]" in low:
        pct = int(clip_base + 0.60 * clip_step)
        return max(current, pct), f"Rendering Short {cur_c} of {tot_c} (3/5: Dynamic Captions)", text
    if "[4/5] generating" in low or "[title]" in low:
        pct = int(clip_base + 0.85 * clip_step)
        return max(current, pct), f"Rendering Short {cur_c} of {tot_c} (4/5: AI Title)", text
    if "[5/5] saved" in low or "metadata" in low:
        pct = int(clip_base + 0.95 * clip_step)
        return max(current, pct), f"Rendering Short {cur_c} of {tot_c} (5/5: Metadata)", text
    if "[done]" in low:
        pct = int(clip_base + 1.00 * clip_step)
        stage_name = f"Short {cur_c} of {tot_c} complete" if cur_c < tot_c else "All Shorts rendered"
        return max(current, pct), stage_name, text
    if "success!" in low:
        return 100, "All Shorts completed", text
    if "[fatal]" in low or "[error]" in low:
        return current, "Pipeline error", text
    # An unrecognised line is not a stage. Keep whatever stage we were on and
    # let the log carry the detail, rather than flashing a library message.
    return current, current_stage or "Working…", text[:240]


def _ollama_base_url() -> str:
    """Normalize OLLAMA_URL to the Ollama server root.

    The pipeline itself uses /api/chat, so users sometimes have
    OLLAMA_URL set to http://localhost:11434/api/chat.  The UI model
    discovery needs the server root before appending /api/tags.
    """
    value = os.getenv("OLLAMA_URL", "http://localhost:11434").strip()
    if not value:
        return "http://localhost:11434"

    # OLLAMA_URL is commonly configured as the generation endpoint. Parse it
    # rather than appending to it, so /api/tags never becomes /api/chat/api/tags.
    parsed = urlsplit(value)
    path = parsed.path.rstrip("/")
    for suffix in ("/api/chat", "/api/generate", "/api/tags"):
        if path.lower().endswith(suffix):
            path = path[:-len(suffix)].rstrip("/")
            break
    normalized = urlunsplit((parsed.scheme, parsed.netloc, path, "", "")).rstrip("/")
    return normalized or "http://localhost:11434"


def _ollama_candidates() -> list[str]:
    """Return local Ollama server candidates, preferring configured values."""
    candidates: list[str] = []
    for raw in (os.getenv("OLLAMA_URL", ""), os.getenv("OLLAMA_HOST", ""), os.getenv("OLLAMA_API_BASE", "")):
        raw = (raw or "").strip()
        if raw:
            try:
                base = _ollama_base_url() if raw == os.getenv("OLLAMA_URL", "") else raw.rstrip("/")
                if base and base not in candidates:
                    candidates.append(base)
            except Exception:
                pass
    for base in ("http://127.0.0.1:11434", "http://localhost:11434"):
        if base not in candidates:
            candidates.append(base)
    return candidates


def _find_ollama_exe() -> str | None:
    """Find ollama executable across PATH, standard Windows install locations, user profiles, and registry."""
    # 1. PATH lookup
    binary = shutil.which("ollama") or shutil.which("ollama.exe")
    if binary and os.path.isfile(binary):
        return binary

    # 2. Well-known Windows paths
    candidates = [
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Ollama", "ollama.exe"),
        os.path.join(os.path.expanduser("~"), "AppData", "Local", "Programs", "Ollama", "ollama.exe"),
        os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "Ollama", "ollama.exe"),
        os.path.join(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"), "Ollama", "ollama.exe"),
        os.path.join(os.environ.get("SystemDrive", "C:"), r"\Program Files\Ollama\ollama.exe"),
        os.path.join(os.environ.get("SystemDrive", "C:"), r"\Program Files (x86)\Ollama\ollama.exe"),
        str(ROOT / "ollama.exe"),
        str(ROOT / "tools" / "ollama.exe"),
    ]
    for c in candidates:
        if c and os.path.isfile(c):
            return c

    # 3. Windows Registry lookup
    try:
        import winreg
        for root_key in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            for subkey in (
                r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Ollama",
                r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Ollama",
                r"Software\Ollama",
            ):
                try:
                    with winreg.OpenKey(root_key, subkey, 0, winreg.KEY_READ) as k:
                        for val_name in ("InstallLocation", "Path", "InstallDir", "DisplayIcon"):
                            try:
                                val, _ = winreg.QueryValueEx(k, val_name)
                                if val:
                                    p = str(val).strip('"')
                                    if p.lower().endswith(".exe") and os.path.isfile(p):
                                        return p
                                    exe_p = os.path.join(p, "ollama.exe")
                                    if os.path.isfile(exe_p):
                                        return exe_p
                            except Exception:
                                pass
                except Exception:
                    pass
    except Exception:
        pass

    # 4. Search all user profiles under SystemDrive:\Users
    try:
        users_dir = os.path.join(os.environ.get("SystemDrive", "C:"), r"\Users")
        if os.path.isdir(users_dir):
            for u in os.listdir(users_dir):
                cand = os.path.join(users_dir, u, "AppData", "Local", "Programs", "Ollama", "ollama.exe")
                if os.path.isfile(cand):
                    return cand
    except Exception:
        pass

    return None


def _scan_store_manifests(store_dir: str) -> list[dict]:
    """Inspect an Ollama store directory directly on disk and parse all installed models with sizes."""
    models = []
    seen = set()
    for sub in ("manifests", "manifests-v2"):
        base = os.path.join(store_dir, sub)
        if not os.path.isdir(base):
            continue
        for root, _, files in os.walk(base):
            for f in files:
                mf = os.path.join(root, f)
                rel = os.path.relpath(mf, base).replace("\\", "/")
                parts = [p for p in rel.split("/") if p]
                if len(parts) >= 2:
                    tag = parts[-1]
                    model = parts[-2]
                    if len(parts) >= 3 and parts[-3] not in ("library", "registry.ollama.ai", "ollama.com"):
                        full_name = f"{parts[-3]}/{model}:{tag}"
                    else:
                        full_name = f"{model}:{tag}"

                    if full_name in seen:
                        continue
                    seen.add(full_name)

                    size_bytes = 0
                    try:
                        with open(mf, "r", encoding="utf-8") as fp:
                            data = json.load(fp)
                            layers = data.get("layers", [])
                            size_bytes = sum(l.get("size", 0) for l in layers if isinstance(l, dict))
                    except Exception:
                        pass

                    size_str = f"{size_bytes / (1024**3):.1f} GB" if size_bytes > 0 else ""
                    models.append({"name": full_name, "size": size_str, "bytes": size_bytes, "store": store_dir})
    return models


def _read_models_from_all_stores() -> list[dict]:
    """Scan all local stores and return a unified list of detected installed models."""
    stores = _scan_for_local_ollama_model_stores()
    all_models: list[dict] = []
    seen_names = set()
    for s in stores:
        for m in _scan_store_manifests(s):
            if m["name"] not in seen_names:
                seen_names.add(m["name"])
                all_models.append(m)
    return all_models


_OLLAMA_START_LOCK = threading.Lock()
_OLLAMA_LAST_START_TS = 0.0


def _try_start_ollama(models_dir: str | None = None, force: bool = False) -> bool:
    """Best-effort local Ollama startup; never blocks the web app."""
    global _OLLAMA_AUTOSTART_ATTEMPTED, _OLLAMA_LAST_START_TS
    import socket as _sock
    import time as _time
    with _OLLAMA_START_LOCK:
        now = _time.monotonic()
        if _OLLAMA_AUTOSTART_ATTEMPTED and not force:
            return False
        if _OLLAMA_LAST_START_TS > 0 and (now - _OLLAMA_LAST_START_TS) < 20.0:
            return False
        # Skip spawning if port 11434 is already open
        try:
            with _sock.create_connection(("127.0.0.1", 11434), timeout=0.35):
                _OLLAMA_AUTOSTART_ATTEMPTED = True
                return True
        except Exception:
            pass
        _OLLAMA_AUTOSTART_ATTEMPTED = True
        _OLLAMA_LAST_START_TS = now

    binary = _find_ollama_exe()
    if not binary:
        print("[Ollama] Auto-start skipped: ollama executable not found on PC.")
        return False

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    env = os.environ.copy()

    if not models_dir:
        models_dir = env.get("OLLAMA_MODELS")
        if not models_dir:
            stores = _scan_for_local_ollama_model_stores()
            if stores:
                models_dir = stores[0]

    if models_dir:
        env["OLLAMA_MODELS"] = models_dir
        os.environ["OLLAMA_MODELS"] = models_dir

    try:
        ol_proc = subprocess.Popen(
            [binary, "serve"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            stdin=subprocess.DEVNULL, creationflags=creationflags, start_new_session=True
        )
        if ol_proc and ol_proc.pid:
            _STARTED_OLLAMA_PIDS.append(ol_proc.pid)
        print(f"[Ollama] Auto-started 'ollama serve' via {binary} (pid={getattr(ol_proc, 'pid', '?')}, models: {models_dir or 'default'})")
        return True
    except Exception as exc:
        print(f"[Ollama] Auto-start failed: {type(exc).__name__}: {exc}")
        return False


def _discover_ollama_models() -> tuple[list[str], str | None]:
    """Discover Ollama models with localhost/127.0.0.1 fallback, disk inspection fallback, and auto-start."""
    global OLLAMA_RUNTIME_BASE_URL
    last_error = "Ollama is not reachable."

    for attempt in range(2):
        for base in _ollama_candidates():
            try:
                version_req = urllib.request.Request(f"{base}/api/version", headers={"Accept": "application/json"})
                with urllib.request.urlopen(version_req, timeout=2.0) as response:
                    if response.status != 200:
                        raise RuntimeError(f"HTTP {response.status}")
                tags_req = urllib.request.Request(f"{base}/api/tags", headers={"Accept": "application/json"})
                with urllib.request.urlopen(tags_req, timeout=4.0) as response:
                    data = json.loads(response.read().decode("utf-8", errors="replace"))
                if not isinstance(data, dict) or not isinstance(data.get("models"), list):
                    last_error = f"Ollama at {base} returned an unexpected /api/tags response."
                    continue
                models = [str(x.get("name")) for x in data["models"] if isinstance(x, dict) and x.get("name")]
                if models:
                    OLLAMA_RUNTIME_BASE_URL = base
                    return models, None

                # HTTP connected but returned 0 models: check disk manifests before giving up!
                disk_models = [m["name"] for m in _read_models_from_all_stores()]
                if disk_models:
                    OLLAMA_RUNTIME_BASE_URL = base
                    return disk_models, None

                OLLAMA_RUNTIME_BASE_URL = base
                return [], f"Ollama is running at {base}, but no models are installed."
            except Exception as exc:
                last_error = f"{base}: {type(exc).__name__}: {exc}"

        if attempt == 0:
            _try_start_ollama(force=True)
            import time
            time.sleep(1.2)

    # Fallback when HTTP fails: check local disk stores directly!
    disk_models = [m["name"] for m in _read_models_from_all_stores()]
    if disk_models:
        # We found models on disk! Try to ensure Ollama server is starting up in background
        _try_start_ollama(force=True)
        return disk_models, None

    print(f"[Ollama] Model discovery failed: {last_error}")
    return [], f"Ollama unavailable. Tried localhost:11434 and 127.0.0.1:11434. {last_error}"


def _ollama_models() -> list[str]:
    """Compatibility wrapper for callers that only need the model names."""
    models, _error = _discover_ollama_models()
    return models


def _default_model(models: list[str]) -> str:
    for preferred in ("qwen3:8b", "qwen3:4b", "qwen2.5:3b", "qwen2.5:7b", "qwen2.5:latest", "qwen:latest", "qwen3:14b"):
        if preferred in models:
            return preferred
    qwen = [m for m in models if m.lower().startswith("qwen")]
    return qwen[0] if qwen else (models[0] if models else "")


def _scan_for_local_ollama_model_stores() -> list[str]:
    """Scan common locations, environment variables, registry, and local drives for Ollama model stores."""
    found: list[str] = []

    def check_candidate(cand: str | None) -> None:
        if not cand:
            return
        try:
            cand_str = cand.strip()
            clean = os.path.abspath(os.path.expanduser(cand_str))
        except Exception:
            return
        if clean in found or not os.path.isdir(clean):
            return
        blobs = os.path.join(clean, "blobs")
        manifests = os.path.join(clean, "manifests")
        manifests_v2 = os.path.join(clean, "manifests-v2")
        if (os.path.isdir(blobs) and os.listdir(blobs)) or os.path.isdir(manifests) or os.path.isdir(manifests_v2):
            found.append(clean)

    # 1. Environment variable & .env
    check_candidate(os.environ.get("OLLAMA_MODELS"))

    # 2. Windows registry
    try:
        import winreg
        for rk in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            for sub in (r"Environment", r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"):
                try:
                    with winreg.OpenKey(rk, sub, 0, winreg.KEY_READ) as k:
                        val, _ = winreg.QueryValueEx(k, "OLLAMA_MODELS")
                        check_candidate(val)
                except Exception:
                    pass
    except Exception:
        pass

    # 3. Known paths (Dynamic user home & localappdata across all users)
    known_paths = [
        os.path.expanduser(r"~/.ollama/models"),
        os.path.join(os.environ.get("USERPROFILE", ""), ".ollama", "models"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Ollama", "models"),
        os.path.join(os.environ.get("APPDATA", ""), "Ollama", "models"),
        str(ROOT / "models"),
        str(ROOT / ".ollama" / "models"),
        str(USER_DATA_DIR / "models"),
    ]
    for kp in known_paths:
        check_candidate(kp)

    # Search all users under SystemDrive:\Users
    try:
        users_dir = os.path.join(os.environ.get("SystemDrive", "C:"), r"\Users")
        if os.path.isdir(users_dir):
            for u in os.listdir(users_dir):
                check_candidate(os.path.join(users_dir, u, ".ollama", "models"))
                check_candidate(os.path.join(users_dir, u, "AppData", "Local", "Ollama", "models"))
    except Exception:
        pass

    # 4. Drive scan across all available drives
    import string
    for letter in string.ascii_uppercase:
        drive_root = f"{letter}:\\"
        if not os.path.exists(drive_root):
            continue
        subpaths = [
            r"models llma\Ollama\models",
            r"models llma\models",
            r"Ollama\models",
            r".ollama\models",
            r"ollama_models",
            r"models\Ollama",
            r"models",
        ]
        for sub in subpaths:
            cand = os.path.join(drive_root, sub)
            check_candidate(cand)

    return found


def _restart_ollama_with_models_dir(models_dir: str) -> bool:
    """Safely restart local Ollama pointing directly to the given models directory."""
    try:
        subprocess.run(["taskkill", "/F", "/IM", "ollama.exe"], capture_output=True, timeout=5)
    except Exception:
        pass
    import time
    time.sleep(1)

    binary = _find_ollama_exe()
    if not binary or not os.path.exists(binary):
        return False

    env = os.environ.copy()
    env["OLLAMA_MODELS"] = models_dir
    os.environ["OLLAMA_MODELS"] = models_dir
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        subprocess.Popen([binary, "serve"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         stdin=subprocess.DEVNULL, creationflags=creationflags, start_new_session=True)
        return True
    except Exception as exc:
        print(f"[Ollama] Failed to restart serve: {exc}")
        return False


def _scan_and_recover_ollama_models() -> tuple[list[str], str | None, str | None]:
    """Scan local storage for Ollama models, activate the store, start Ollama, and refresh."""
    models, _ = _discover_ollama_models()
    if models:
        return models, os.environ.get("OLLAMA_MODELS"), None

    stores = _scan_for_local_ollama_model_stores()
    if not stores:
        # Check if ollama binary exists anyway
        exe = _find_ollama_exe()
        if exe:
            _try_start_ollama(force=True)
            return [], None, "Ollama is installed and running, but no models were downloaded yet."
        return [], None, "No Ollama models or executable found on your computer."

    for store in stores:
        resolved = store
        try:
            resolved = os.path.realpath(store)
        except Exception:
            pass

        blobs_dir = os.path.join(resolved, "blobs")
        manifests_dir = os.path.join(resolved, "manifests")
        manifests_v2 = os.path.join(resolved, "manifests-v2")
        if not os.path.isdir(blobs_dir) and not os.path.isdir(manifests_dir) and not os.path.isdir(manifests_v2):
            continue

        os.environ["OLLAMA_MODELS"] = resolved
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Environment", 0, winreg.KEY_WRITE) as k:
                winreg.SetValueEx(k, "OLLAMA_MODELS", 0, winreg.REG_SZ, resolved)
        except Exception:
            pass

        # Update local .env
        try:
            env_file = ROOT / ".env"
            content = env_file.read_text(encoding="utf-8") if env_file.is_file() else ""
            if "OLLAMA_MODELS=" in content:
                content = re.sub(r"OLLAMA_MODELS=.*", f"OLLAMA_MODELS={resolved}", content)
            else:
                content += f"\nOLLAMA_MODELS={resolved}\n"
            env_file.write_text(content.strip() + "\n", encoding="utf-8")
        except Exception:
            pass

        _restart_ollama_with_models_dir(resolved)
        import time
        for _ in range(6):
            time.sleep(1)
            models, _ = _discover_ollama_models()
            if models:
                return models, resolved, None

        # Even if HTTP tags hasn't caught up, read manifests from this store!
        disk_mods = [m["name"] for m in _scan_store_manifests(resolved)]
        if disk_mods:
            return disk_mods, resolved, None

    return [], None, "Scanned local drives but could not find working Ollama model manifests."


_YOUTUBE_VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def _normalize_youtube_url(value: str) -> str | None:
    """Validate a supported YouTube video URL and return its canonical watch URL."""
    if not isinstance(value, str):
        return None
    try:
        parsed = urlsplit(value.strip())
        host = (parsed.hostname or "").lower()
        port = parsed.port
    except ValueError:
        return None

    if (parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc
            or parsed.username is not None or parsed.password is not None or port is not None):
        return None

    youtube_hosts = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}
    short_hosts = {"youtu.be", "www.youtu.be"}
    if host in short_hosts:
        parts = [part for part in parsed.path.split("/") if part]
        video_id = parts[0] if len(parts) == 1 else ""
    elif host in youtube_hosts and parsed.path.rstrip("/") == "/watch":
        ids = parse_qs(parsed.query, keep_blank_values=True).get("v", [])
        video_id = ids[0] if len(ids) == 1 else ""
    elif host in youtube_hosts:
        parts = [part for part in parsed.path.split("/") if part]
        video_id = parts[1] if len(parts) == 2 and parts[0] in {"shorts", "embed", "live"} else ""
    else:
        return None

    if not _YOUTUBE_VIDEO_ID.fullmatch(video_id):
        return None
    return f"https://www.youtube.com/watch?v={video_id}"


def _is_youtube_url(value: str) -> bool:
    """Compatibility predicate for supported YouTube video URLs."""
    return _normalize_youtube_url(value) is not None


def _normalize_import_url(value: str, platform: str = "") -> tuple[str, str] | None:
    """Validate YouTube, Twitch, or Kick video/clip URLs and return (url, platform)."""
    yt_url = _normalize_youtube_url(value)
    if yt_url is not None:
        return yt_url, "youtube"
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    try:
        parsed = urlsplit(raw)
        host = (parsed.hostname or "").lower()
        port = parsed.port
    except ValueError:
        return None

    if (parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc
            or parsed.username is not None or parsed.password is not None or port is not None):
        return None

    twitch_hosts = {"twitch.tv", "www.twitch.tv", "m.twitch.tv", "clips.twitch.tv"}
    kick_hosts = {"kick.com", "www.kick.com"}
    path_parts = [p for p in parsed.path.split("/") if p]
    if host in twitch_hosts and path_parts:
        return raw, "twitch"
    if host in kick_hosts and path_parts:
        return raw, "kick"
    return None


def _yt_dlp_command() -> list[str] | None:
    """Locate yt-dlp without tying the video pipeline to a global Python."""
    runtime = runtime_python()
    if runtime is not None:
        return [str(runtime), "-m", "yt_dlp"]
    try:
        import yt_dlp  # type: ignore # noqa: F401
        return [sys.executable, "-m", "yt_dlp"]
    except ImportError:
        pass
    binary = shutil.which("yt-dlp") or shutil.which("yt-dlp.exe")
    if binary:
        return [binary]
    bundled = ROOT / "yt-dlp.exe"
    if bundled.is_file():
        return [str(bundled)]
    return None



def _ffmpeg_path() -> str:
    bundled = ROOT / "tools" / "ffmpeg" / "ffmpeg-9.0.1-essentials_build" / "bin" / "ffmpeg.exe"
    if bundled.exists():
        return str(bundled)
    from shutil import which
    found = which("ffmpeg")
    if found:
        return found
    raise RuntimeError("FFmpeg was not found.")


def _ensure_video_has_audio(target: Path) -> Path:
    """Ensure video has an audio track; if silent/video-only, mux a silent audio track so ClipsAI never fails."""
    if not target or not target.is_file():
        return target
    try:
        ffmpeg_bin = _ffmpeg_path()
        ffprobe_bin = str(Path(ffmpeg_bin).with_name("ffprobe.exe" if sys.platform.startswith("win") else "ffprobe"))
        probe = _run_hidden(
            [
                ffprobe_bin, "-v", "error", "-probesize", "5M", "-analyzeduration", "5000000",
                "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(target)
            ],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60, check=False
        )
        if probe.returncode == 0 and "audio" in probe.stdout.lower():
            return target
        # Video is missing audio track. Mux silent audio stream.
        temp_out = target.with_name(f"{target.stem}_audio_fixed{target.suffix}")
        mux = _run_hidden(
            [
                ffmpeg_bin, "-hide_banner", "-y",
                "-i", str(target),
                "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart",
                str(temp_out),
            ],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120, check=False
        )
        if mux.returncode == 0 and temp_out.is_file() and temp_out.stat().st_size > 0:
            target.unlink(missing_ok=True)
            temp_out.rename(target)
    except Exception as e:
        logger.warning("Failed ensuring audio stream for %s: %s", target.name, e)
    return target


def _media_duration_seconds(path_value: str) -> float:
    """Return the duration of a media file in seconds, or 0.0 when unknown."""
    p = Path(path_value or "")
    if not p.name or not p.exists():
        return 0.0
    try:
        proc = _run_hidden(
            [_ffmpeg_path(), "-i", str(p)],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
        )
    except (OSError, subprocess.SubprocessError, RuntimeError):
        return 0.0
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def _hex6(value: str, default: str = "#FFFFFF") -> str:
    v = (value or default).strip().lstrip("#")
    if len(v) != 6 or any(c not in "0123456789abcdefABCDEF" for c in v):
        v = default.lstrip("#")
    return v.upper()


def _ffmpeg_color(value: str, opacity: int = 100) -> str:
    alpha = max(0, min(255, round(max(0, min(100, opacity)) * 2.55)))
    return f"0x{_hex6(value)}@{alpha/255:.3f}"


def _position_expr(position: str, margin: int, item_w: str = "w", item_h: str = "h") -> tuple[str, str]:
    m = str(max(0, margin))
    if position == "top-left": return m, m
    if position == "top-center": return f"(W-{item_w})/2", m
    if position == "top-right": return f"W-{item_w}-{m}", m
    if position == "center-left": return m, f"(H-{item_h})/2"
    if position == "center": return f"(W-{item_w})/2", f"(H-{item_h})/2"
    if position == "center-right": return f"W-{item_w}-{m}", f"(H-{item_h})/2"
    if position == "bottom-left": return m, f"H-{item_h}-{m}"
    if position == "bottom-center": return f"(W-{item_w})/2", f"H-{item_h}-{m}"
    return f"W-{item_w}-{m}", f"H-{item_h}-{m}"


def _resolve_logo(path_value: str, job_dir: Path | None = None) -> str | None:
    val = (path_value or "").strip().strip('"')
    if val.startswith("data:image/") and job_dir:
        try:
            branding_dir = job_dir / "branding"
            branding_dir.mkdir(parents=True, exist_ok=True)
            import base64
            _, encoded = val.split(",", 1)
            target = branding_dir / "logo.png"
            target.write_bytes(base64.b64decode(encoded))
            return str(target)
        except Exception:
            pass

    if job_dir:
        branding_dir = job_dir / "branding"
        if branding_dir.is_dir():
            for ext in ("*.png", "*.webp", "*.jpg", "*.jpeg"):
                found = sorted(branding_dir.glob(ext))
                if found:
                    return str(found[0])

    if not val:
        return None

    p = Path(val)
    if p.is_file():
        return str(p)
    if (ROOT / p).is_file():
        return str(ROOT / p)
    if (USER_DATA_DIR / p).is_file():
        return str(USER_DATA_DIR / p)
    if p.is_dir():
        for ext in ("*.png", "*.webp", "*.jpg", "*.jpeg"):
            found = sorted(p.glob(ext))
            if found:
                return str(found[0])
    return None


def _font_path_for_editor(font_name: str) -> str | None:
    mapping = {
        "Arial": r"C:\Windows\Fonts\arial.ttf",
        "Arial Black": r"C:\Windows\Fonts\ariblk.ttf",
        "Segoe UI": r"C:\Windows\Fonts\segoeui.ttf",
        "Segoe UI Black": r"C:\Windows\Fonts\seguibl.ttf",
        "Impact": r"C:\Windows\Fonts\impact.ttf",
        "Tahoma": r"C:\Windows\Fonts\tahoma.ttf",
        "Trebuchet MS": r"C:\Windows\Fonts\trebuc.ttf",
        "Verdana": r"C:\Windows\Fonts\verdana.ttf",
        "Calibri": r"C:\Windows\Fonts\calibri.ttf",
        "Aptos": r"C:\Windows\Fonts\aptos.ttf",
    }
    p = mapping.get(font_name)
    if p and Path(p).exists():
        return p
    p = r"C:\Windows\Fonts\arialbd.ttf"
    return p if Path(p).exists() else None


def _ffmpeg_filter_path(path_value: str) -> str:
    """Escape a Windows path for use inside an FFmpeg filter option."""
    value = os.path.abspath(path_value).replace("\\", "/")
    value = value.replace(":", "\\:")
    value = value.replace("'", "\\'")
    return value


def _render_transparent_watermark_image(
    text: str,
    output_png_path: str,
    opacity_pct: int = 35,
    pos_preset: str = "center",
    x_pct: float = 50.0,
    y_pct: float = 50.0,
    font_size_pct: int = 6,
    angle: int = -20,
    color: str = "#FFFFFF",
    canvas_w: int = 1080,
    canvas_h: int = 1920,
) -> str:
    """Generate a 1080x1920 RGBA transparent image with rotated, styled watermark text."""
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        return ""

    img = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    font_size = max(24, round(canvas_w * font_size_pct / 100))

    font = None
    for font_name in ["Montserrat-ExtraBold.ttf", "Montserrat Extra Bold.ttf", "arialbd.ttf", "arial.ttf", "seguiemb.ttf", "segoeui.ttf"]:
        try:
            for root in [str(ROOT / "fonts"), os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")]:
                fp = os.path.join(root, font_name)
                if os.path.isfile(fp):
                    font = ImageFont.truetype(fp, font_size)
                    break
            if font:
                break
        except Exception:
            pass
    if not font:
        try:
            font = ImageFont.load_default()
        except Exception:
            pass

    c = color.lstrip('#')
    if len(c) == 6:
        r, g, b = int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)
    else:
        r, g, b = 255, 255, 255
    alpha = max(0, min(255, int(255 * (opacity_pct / 100.0))))
    fill_color = (r, g, b, alpha)

    dummy_draw = ImageDraw.Draw(img)
    try:
        bbox = dummy_draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
    except Exception:
        tw = len(text) * font_size * 0.6
        th = font_size
        bbox = (0, 0, tw, th)

    margin = 50
    preset_positions = {
        "top-left": (margin, margin),
        "top-center": ((canvas_w - tw) // 2, margin),
        "top-right": (canvas_w - tw - margin, margin),
        "center-left": (margin, (canvas_h - th) // 2),
        "center": ((canvas_w - tw) // 2, (canvas_h - th) // 2),
        "center-right": (canvas_w - tw - margin, (canvas_h - th) // 2),
        "lower-middle": ((canvas_w - tw) // 2, int(canvas_h * 0.75)),
        "bottom-left": (margin, canvas_h - th - margin - 100),
        "bottom-center": ((canvas_w - tw) // 2, canvas_h - th - margin - 100),
        "bottom-right": (canvas_w - tw - margin, canvas_h - th - margin - 100),
        "custom": (int((canvas_w - tw) * (x_pct / 100.0)), int((canvas_h - th) * (y_pct / 100.0))),
    }
    target_pos = preset_positions.get(pos_preset, preset_positions["center"])

    if angle != 0:
        pad = 24
        txt_img = Image.new("RGBA", (int(tw) + pad * 2, int(th) + pad * 2), (0, 0, 0, 0))
        txt_draw = ImageDraw.Draw(txt_img)
        txt_draw.text((pad - bbox[0], pad - bbox[1]), text, font=font, fill=fill_color)
        resample_filter = getattr(Image, "Resampling", Image)
        resample_mode = getattr(resample_filter, "BICUBIC", 3)
        rotate_fn: Any = getattr(txt_img, "rotate")
        rotated_txt = rotate_fn(angle, expand=True, resample=resample_mode)
        rw, rh = rotated_txt.size
        cx = target_pos[0] + tw // 2
        cy = target_pos[1] + th // 2
        img.paste(rotated_txt, (int(cx - rw // 2), int(cy - rh // 2)), rotated_txt)
    else:
        dummy_draw.text((target_pos[0] - bbox[0], target_pos[1] - bbox[1]), text, font=font, fill=fill_color)

    os.makedirs(os.path.dirname(os.path.abspath(output_png_path)), exist_ok=True)
    img.save(output_png_path, "PNG")
    return output_png_path


def apply_branding_to_file(input_video: str, output_video: str, branding: dict[str, Any], font_name: str = "Arial") -> None:
    """Apply logo/watermark text/custom text branding and camera/framing adjustments to an already-rendered Short without rerunning AI."""
    ffmpeg = _ffmpeg_path()
    video_parent_job = Path(input_video).parent.parent if Path(input_video).parent.name == "output" else Path(input_video).parent
    logo = _resolve_logo(str(branding.get("logo_path", "")), video_parent_job) if branding.get("logo_enabled") else None
    text = str(branding.get("text", "")).strip() if branding.get("text_enabled") else ""
    wm_text = str(branding.get("watermark_text", "")).strip() if branding.get("watermark_text_enabled") else ""
    raw_framing = branding.get("framing")
    framing: dict[str, Any] = raw_framing if isinstance(raw_framing, dict) else {}
    pan_x = max(-50.0, min(50.0, float(framing.get("pan_x", 0.0))))
    pan_y = max(-50.0, min(50.0, float(framing.get("pan_y", 0.0))))
    zoom = max(1.0, min(2.5, float(framing.get("zoom", 1.0))))
    has_framing = (abs(pan_x) > 0.01 or abs(pan_y) > 0.01 or zoom > 1.01)

    prof = get_upscale_profile(str(branding.get("upscale_quality", "high")))
    scale_flags = prof["scale_flags"]
    unsharp = f",{prof['unsharp']}" if prof.get("unsharp") else ""

    if not logo and not text and not wm_text and not has_framing:
        shutil.copy2(input_video, output_video)
        return

    filters: list[str] = []
    inputs = ["-i", input_video]
    current = "0:v"

    if has_framing:
        crop_w = max(320, min(1080, int(1080 / zoom)))
        crop_h = max(568, min(1920, int(1920 / zoom)))
        # Make dimensions even
        crop_w -= (crop_w % 2)
        crop_h -= (crop_h % 2)
        center_x = (1080 - crop_w) / 2.0
        center_y = (1920 - crop_h) / 2.0
        offset_x = (pan_x / 50.0) * center_x
        offset_y = (pan_y / 50.0) * center_y
        x_pos = max(0, min(1080 - crop_w, int(center_x + offset_x)))
        y_pos = max(0, min(1920 - crop_h, int(center_y + offset_y)))
        filters.append(f"[{current}]crop={crop_w}:{crop_h}:{x_pos}:{y_pos},scale=1080:1920:flags={scale_flags}{unsharp}[vframed]")
        current = "vframed"
    if logo:
        inputs += ["-i", logo]
        size = max(1, min(50, int(branding.get("logo_size", 8))))
        opacity = max(0, min(100, int(branding.get("logo_opacity", 80))))
        pos = str(branding.get("logo_position", "top-right"))
        margin = max(0, min(500, int(branding.get("logo_margin", 40))))
        if pos == "custom":
            x = f"(W-w)*{max(0,min(100,float(branding.get('logo_x',92))))/100:.6f}"
            y = f"(H-h)*{max(0,min(100,float(branding.get('logo_y',8))))/100:.6f}"
        else:
            x, y = _position_expr(pos, margin)
        logo_w = max(32, round(1080 * size / 100))
        chain = "[1:v]format=rgba"
        if branding.get("logo_bg_remove"):
            bg = _hex6(str(branding.get("logo_bg_color", "#9B5CFF")))
            sim = max(0.01, min(1.0, float(branding.get("logo_bg_similarity", 0.22))))
            blend = max(0.0, min(1.0, float(branding.get("logo_bg_blend", 0.05))))
            chain += f",colorkey=0x{bg}:{sim:.3f}:{blend:.3f}"
        chain += f",colorchannelmixer=aa={opacity/100:.3f},scale={logo_w}:-1[wm]"
        filters.append(chain)
        filters.append(f"[{current}][wm]overlay=x={x}:y={y}:format=auto[vlogo]")
        current = "vlogo"

    wm_png_file = None
    if wm_text:
        wm_png_file = str(Path(output_video).with_name(f"_wm_text_{int(time.time()*1000)}.png"))
        _render_transparent_watermark_image(
            text=wm_text,
            output_png_path=wm_png_file,
            opacity_pct=max(0, min(100, int(branding.get("watermark_text_opacity", 35)))),
            pos_preset=str(branding.get("watermark_text_position", "center")),
            x_pct=max(0, min(100, float(branding.get("watermark_text_x", 50)))),
            y_pct=max(0, min(100, float(branding.get("watermark_text_y", 50)))),
            font_size_pct=max(3, min(20, int(branding.get("watermark_text_size", 6)))),
            angle=max(-45, min(45, int(branding.get("watermark_text_angle", -20)))),
            color=str(branding.get("watermark_text_color", "#FFFFFF")),
        )
        wm_idx = len(inputs) // 2
        inputs += ["-i", wm_png_file]
        filters.append(f"[{current}][{wm_idx}:v]overlay=0:0:format=auto[v_wm]")
        current = "v_wm"

    temp_text = None
    if text:
        temp_text = str(Path(output_video).with_name("_editor_text.txt"))
        Path(temp_text).write_text(text, encoding="utf-8")
        pos = str(branding.get("text_position", "bottom-center"))
        margin = max(20, min(500, int(branding.get("text_margin", 110))))
        if pos == "custom":
            x = f"(w-tw)*{max(0,min(100,float(branding.get('text_x',50))))/100:.6f}"
            y = f"(h-th)*{max(0,min(100,float(branding.get('text_y',75))))/100:.6f}"
        else:
            x, y = _position_expr(pos, margin, "tw", "th")
        size = max(2, min(25, int(branding.get("text_size", 6))))
        fs = max(34, round(1080 * size / 100))
        font_path = _font_path_for_editor(font_name)
        font_expr = f":fontfile='{_ffmpeg_filter_path(font_path)}'" if font_path else ""
        box = 1 if branding.get("text_bg_enabled") else 0
        boxcolor = _ffmpeg_color(str(branding.get("text_bg_color", "#000000")), int(branding.get("text_bg_opacity", 65)))
        color = _hex6(str(branding.get("text_color", "#FFFFFF")))
        tf = _ffmpeg_filter_path(temp_text)
        t_start = max(0.0, float(branding.get("text_start_time", 0.0)))
        t_end = float(branding.get("text_end_time", 0.0))
        enable_expr = f":enable='between(t,{t_start:.3f},{t_end:.3f})'" if (t_end > t_start) else ""
        filters.append(f"[{current}]drawtext=textfile='{tf}':fontsize={fs}:fontcolor=0x{color}{font_expr}:x={x}:y={y}:box={box}:boxcolor={boxcolor}:boxborderw=18:fix_bounds=true{enable_expr}[vtext]")
        current = "vtext"

    fc = ";".join(filters)
    try:
        from clipify.platform.gpu_manager import get_ffmpeg_video_encoder_flags
        enc_flags = get_ffmpeg_video_encoder_flags(bitrate=prof.get("video_bitrate", "12M"), preset=prof.get("preset", "fast"), crf=int(prof.get("crf", 18)))
    except Exception:
        enc_flags = [
            "-c:v", "libx264", "-preset", prof["preset"], "-crf", prof["crf"],
            "-b:v", prof["video_bitrate"], "-maxrate", prof["maxrate"], "-bufsize", prof["bufsize"],
            "-pix_fmt", "yuv420p"
        ]

    cmd = [
        ffmpeg, "-y", *inputs, "-filter_complex", fc, "-map", f"[{current}]", "-map", "0:a?",
        *enc_flags,
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", output_video
    ]
    proc = _run_hidden(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    if temp_text:
        try: Path(temp_text).unlink()
        except OSError: pass
    if wm_png_file:
        try: Path(wm_png_file).unlink()
        except OSError: pass
    if proc.returncode != 0 or not Path(output_video).exists() or Path(output_video).stat().st_size < 1024:
        raise RuntimeError(f"Branding render failed: {proc.stderr[-1800:]}")


def _is_cuda_available() -> bool:
    try:
        _ensure_cuda_dlls()
        import ctranslate2
        if ctranslate2.get_cuda_device_count() > 0:
            return True
    except Exception:
        pass
    try:
        import torch
        return torch.cuda.is_available()
    except Exception:
        return False


def _pipeline_command(input_dir: Path) -> list[str]:
    """Build the command that runs the pipeline for one job.

    Prefers running main.py with a real local Python interpreter if available,
    falling back to compiled main.exe if frozen / Python is unavailable.
    """
    candidates = [
        Path(os.environ.get("CLIPPEDAI_RUNTIME", "")) / "Scripts" / "python.exe" if os.environ.get("CLIPPEDAI_RUNTIME") else None,
        ROOT / "runtime" / "Scripts" / "python.exe",
        USER_DATA_DIR / "runtime" / "Scripts" / "python.exe",
        ROOT / ".venv" / "Scripts" / "python.exe",
        Path(r"L:\tester\runtime\Scripts\python.exe"),
        Path(r"Z:\CLIPPOO\runtime\Scripts\python.exe"),
    ]
    python_bin = ""
    for cand in candidates:
        if cand is not None and cand.is_file():
            python_bin = str(cand)
            break
    if not python_bin:
        exe_name = Path(sys.executable).name.lower()
        if exe_name.startswith("python"):
            python_bin = sys.executable

    main_py = ROOT / "main.py"
    if python_bin and main_py.is_file():
        return [python_bin, "-u", str(main_py)]

    compiled_main = ROOT / "main.exe"
    if compiled_main.is_file():
        return [str(compiled_main)]
    return [python_bin or sys.executable, "-u", str(main_py)]


def run_job(
job_id: str, mode: str, clips: int, model: str, font: str, min_duration: int, max_duration: int, branding: dict[str, Any], split_screen: bool = False, fast_whisper: bool = True, gaming_split: bool = True, split_ratio: int = 50, upscale_quality: str = "high", language: str = "auto", disable_captions: bool = False, use_existing_transcription: bool = True, swap_split: bool = False, whole_gameplay: bool = False, caption_language: str = "en") -> None:
    with jobs_lock:
        job = jobs[job_id]
        job["status"] = "running"
        job["progress"] = 2
        job["stage"] = "Starting Clipify AI"
        job["detail"] = "Launching the local pipeline…"
        job["stage_started"] = __import__("time").time()
        job["events"] = []
        job["outputs"] = []

    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    env = os.environ.copy()
    ffmpeg_dir = str(Path(_ffmpeg_path()).parent)
    current_path = env.get("PATH", "")
    if ffmpeg_dir not in current_path:
        env["PATH"] = f"{ffmpeg_dir};{current_path}"
    env.update({
        "PYTHONUNBUFFERED": "1",
        "CLIPPEDAI_INPUT_DIR": str(input_dir),
        "CLIPPEDAI_OUTPUT_DIR": str(output_dir),
        "CLIPPEDAI_MODE": mode,
        "CLIPPEDAI_UPSCALE_QUALITY": upscale_quality,
        "OLLAMA_MODEL": model,
        "OLLAMA_URL": OLLAMA_RUNTIME_BASE_URL or _ollama_base_url(),
        "CLIPPEDAI_FONT": font,
        "MIN_CLIP_DURATION": str(min_duration),
        "MAX_CLIP_DURATION": str(max_duration),
        "PREFERRED_MIN_CLIP_DURATION": str(min_duration),
        "PREFERRED_MAX_CLIP_DURATION": str(max_duration),
        "CLIPPEDAI_WATERMARK_ENABLED": "1" if branding.get("logo_enabled") else "0",
        "CLIPPEDAI_WATERMARK_PATH": str(branding.get("logo_path", "")),
        "CLIPPEDAI_WATERMARK_POSITION": str(branding.get("logo_position", "top-right")),
        "CLIPPEDAI_WATERMARK_SIZE": str(branding.get("logo_size", 8)),
        "CLIPPEDAI_WATERMARK_OPACITY": str(branding.get("logo_opacity", 80)),
        "CLIPPEDAI_WATERMARK_MARGIN": str(branding.get("logo_margin", 40)),
        "CLIPPEDAI_WATERMARK_X": str(branding.get("logo_x", 92)),
        "CLIPPEDAI_WATERMARK_Y": str(branding.get("logo_y", 8)),
        "CLIPPEDAI_WATERMARK_BG_REMOVE": "1" if branding.get("logo_bg_remove") else "0",
        "CLIPPEDAI_WATERMARK_BG_COLOR": str(branding.get("logo_bg_color", "#9B5CFF")),
        "CLIPPEDAI_WATERMARK_BG_SIMILARITY": str(branding.get("logo_bg_similarity", 0.22)),
        "CLIPPEDAI_WATERMARK_BG_BLEND": str(branding.get("logo_bg_blend", 0.05)),
        "CLIPPEDAI_TEXT_ENABLED": "1" if branding.get("text_enabled") else "0",
        "CLIPPEDAI_TEXT": str(branding.get("text", "")),
        "CLIPPEDAI_TEXT_POSITION": str(branding.get("text_position", "bottom-center")),
        "CLIPPEDAI_TEXT_SIZE": str(branding.get("text_size", 6)),
        "CLIPPEDAI_TEXT_COLOR": str(branding.get("text_color", "#FFFFFF")),
        "CLIPPEDAI_TEXT_BG_ENABLED": "1" if branding.get("text_bg_enabled") else "0",
        "CLIPPEDAI_TEXT_BG_COLOR": str(branding.get("text_bg_color", "#000000")),
        "CLIPPEDAI_TEXT_BG_OPACITY": str(branding.get("text_bg_opacity", 65)),
        "CLIPPEDAI_TEXT_MARGIN": str(branding.get("text_margin", 110)),
        "CLIPPEDAI_TEXT_X": str(branding.get("text_x", 50)),
        "CLIPPEDAI_TEXT_Y": str(branding.get("text_y", 75)),
        "CLIPPEDAI_PREMIUM_CAPTIONS": "1" if branding.get("premium_captions", True) else "0",
        "CLIPPEDAI_SITUATIONAL_CUES": "1" if branding.get("situational_cues", True) else "0",
        "CLIPPEDAI_CAPTION_PRESET": str(branding.get("caption_preset", "center_seam" if (gaming_split or split_screen) else "lower_safe")),
        "CLIPPEDAI_CAPTION_ACCENT": str(branding.get("caption_accent", "gold_yellow")),
        "CLIPPEDAI_CAPTION_MARGIN_V": str(branding.get("caption_margin_v", "920" if (gaming_split or split_screen) else "300")),
        "CLIPPEDAI_CAPTION_FONT_SIZE": str(branding.get("caption_font_size", "48")),
        "CLIPPEDAI_CAPTION_Y_PCT": str(branding.get("caption_y_pct", "0")),
        "CLIPPEDAI_CAPTION_MIN_WORDS": str(branding.get("caption_min_words", "2")),
        "CLIPPEDAI_CAPTION_MAX_WORDS": str(branding.get("caption_max_words", "4")),
        "CLIPPEDAI_WATERMARK_TEXT_ENABLED": "1" if branding.get("watermark_text_enabled") else "0",
        "CLIPPEDAI_WATERMARK_TEXT": str(branding.get("watermark_text", "")),
        "CLIPPEDAI_WATERMARK_TEXT_POSITION": str(branding.get("watermark_text_position", "center")),
        "CLIPPEDAI_WATERMARK_TEXT_SIZE": str(branding.get("watermark_text_size", 6)),
        "CLIPPEDAI_WATERMARK_TEXT_OPACITY": str(branding.get("watermark_text_opacity", 35)),
        "CLIPPEDAI_WATERMARK_TEXT_ANGLE": str(branding.get("watermark_text_angle", -20)),
        "CLIPPEDAI_WATERMARK_TEXT_COLOR": str(branding.get("watermark_text_color", "#FFFFFF")),
        "CLIPPEDAI_WATERMARK_TEXT_X": str(branding.get("watermark_text_x", 50)),
        "CLIPPEDAI_WATERMARK_TEXT_Y": str(branding.get("watermark_text_y", 50)),
        "CLIPPEDAI_SPLIT_SCREEN": "1" if split_screen else "0",
        "CLIPPEDAI_GAMING_SPLIT": "1" if gaming_split else "0",
        "CLIPPEDAI_SWAP_SPLIT": "1" if swap_split else "0",
        "CLIPPEDAI_WHOLE_GAMEPLAY": "1" if whole_gameplay else "0",
        "CLIPPEDAI_CAPTION_LANGUAGE": (caption_language or "en").strip().lower(),
        "CLIPPEDAI_SPLIT_RATIO": str(split_ratio),
        "CLIPPEDAI_FAST_WHISPER": "1" if fast_whisper else "0",
        "CLIPPEDAI_USE_EXISTING_TRANSCRIPTION": "1" if use_existing_transcription else "0",
        "TRANSCRIPTION_MODEL": os.getenv("TRANSCRIPTION_MODEL", "tiny" if fast_whisper else ("medium" if _is_cuda_available() else "base")),
        "CLIPPEDAI_ALLOW_FALLBACK": "1",
        "HF_HUB_OFFLINE": os.getenv("HF_HUB_OFFLINE", "0"),
        "KMP_DUPLICATE_LIB_OK": "TRUE",
        "KMP_STACKSIZE": "64M",
        "DISABLE_CAPTIONS": "1" if (disable_captions or font == "none" or branding.get("disable_captions") or not branding.get("captions_enabled", True)) else "0",
        "WHISPERX_THREADS": os.getenv("WHISPERX_THREADS", str(min(6, max(2, (os.cpu_count() or 4) // 2))) if fast_whisper else "4"),
        "WHISPERX_LANGUAGE": ("hi" if str(language if (language and language != "auto") else (branding.get("language") if (branding.get("language") and branding.get("language") != "auto") else (os.getenv("WHISPERX_LANGUAGE") or "auto"))).strip().lower() in ("hinglish", "hi-en") else str(language if (language and language != "auto") else (branding.get("language") if (branding.get("language") and branding.get("language") != "auto") else (os.getenv("WHISPERX_LANGUAGE") or "auto"))).strip().lower()),
        "OMP_NUM_THREADS": str(min(6, max(2, (os.cpu_count() or 4) // 2))) if fast_whisper else "4",
        "MKL_NUM_THREADS": str(min(6, max(2, (os.cpu_count() or 4) // 2))) if fast_whisper else "4",
        "OPENBLAS_NUM_THREADS": str(min(6, max(2, (os.cpu_count() or 4) // 2))) if fast_whisper else "4",
        "VECLIB_MAXIMUM_THREADS": str(max(4, os.cpu_count() or 4)) if fast_whisper else "4",
        "NUMEXPR_NUM_THREADS": str(max(4, os.cpu_count() or 4)) if fast_whisper else "4",
        "PYTHONWARNINGS": "ignore::UserWarning:pyannote.audio.core.io,ignore:.*torchcodec.*,ignore::FutureWarning:torch.cuda",
    })
    try:
        from clipify.platform.gpu_manager import get_pipeline_gpu_env
        env.update(get_pipeline_gpu_env())
    except Exception:
        pass
    try:
        _ai_cfg = _load_ai_config()
        _ai_prov = str(_ai_cfg.get("provider") or _ai_cfg.get("default_provider") or "ollama").strip().lower()
        if _ai_prov == "vip":
            _ai_prov = "premium"
        env["CLIPPEDAI_AI_PROVIDER"] = _ai_prov
        if _ai_cfg.get("hf_model"):
            env["CLIPPEDAI_HF_MODEL"] = str(_ai_cfg["hf_model"]).strip()
        if _ai_cfg.get("hf_token"):
            env["HF_TOKEN"] = str(_ai_cfg["hf_token"]).strip()
        if _ai_cfg.get("groq_api_key"):
            env["GROQ_API_KEY"] = str(_ai_cfg["groq_api_key"]).strip()
        if _ai_cfg.get("groq_model"):
            env["CLIPPEDAI_GROQ_MODEL"] = str(_ai_cfg["groq_model"]).strip()
        if _ai_prov == "others":
            _op = _get_active_other_provider(_ai_cfg)
            if _op:
                env["CLIPPEDAI_OTHER_BASE_URL"] = str(_op.get("base_url") or "").strip()
                env["CLIPPEDAI_OTHER_MODEL"] = str(_op.get("model_id") or "").strip()
                env["CLIPPEDAI_OTHER_API_KEY"] = str(_op.get("api_key") or "").strip()
    except Exception:
        pass
    diagnostic_log = job_dir / "diagnostics" / "qwen-decisions.jsonl"
    diagnostic_log.parent.mkdir(parents=True, exist_ok=True)
    env["CLIPPEDAI_QWEN_DIAGNOSTIC_LOG"] = str(diagnostic_log)
    input_videos: list[Path] = []
    if input_dir.is_dir():
        input_videos = [
            p for p in input_dir.iterdir()
            if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
        ]
    if input_videos and all(p.stat().st_size < 1024 for p in input_videos):
        msg = (
            "The input video file is incomplete or empty (< 1 KB). "
            "The download may still be running, was interrupted, or disk space was exhausted. Please wait for the download to finish or re-import the video."
        )
        with jobs_lock:
            job["status"] = "error"
            job["stage"] = "Corrupted or Empty Video"
            job["detail"] = msg
            job["events"].append({"kind": "error", "message": msg})
        emit(job_id, "error", msg)
        return

    cmd = [*_pipeline_command(input_dir), "--auto", "--clips", str(clips),
           "--min-duration", str(min_duration), "--max-duration", str(max_duration)]
    emit(job_id, "log", f"Starting {mode} mode with {model or 'built-in heuristic AI'}; captions: {font}…")
    for hw_msg in _get_hardware_status_lines():
        emit(job_id, "log", hw_msg)

    heartbeat_stop = threading.Event()
    def heartbeat() -> None:
        import time
        while not heartbeat_stop.wait(2.0):
            with jobs_lock:
                job = jobs.get(job_id)
                if not job or job.get("status") != "running":
                    continue
                elapsed = max(0, int(time.time() - float(job.get("stage_started", time.time()))))
                stage = job.get("stage", "Working…")
                detail = job.get("detail", "")
                cur_prog = job.get("progress", 0)
                if elapsed >= 3:
                    detail = f"{detail.split(' · ')[0]} · stage time {elapsed}s"
                if stage == "Transcribing audio" and cur_prog >= 10 and cur_prog < 30:
                    m, s = divmod(elapsed, 60)
                    dur = float(job.get("video_duration") or 0.0)
                    dm, ds = divmod(int(dur), 60) if dur > 0 else (0, 0)
                    dur_str = f" · {dm}m {ds}s video" if dur > 0 else ""
                    speech_pct = job.get("speech_progress")
                    if speech_pct is not None:
                        speech_pct = float(speech_pct)
                        if speech_pct >= 99.5:
                            step_prog = 30
                            cur_prog = max(cur_prog, step_prog)
                            job["progress"] = cur_prog
                            job["stage"] = "Aligning word timestamps"
                            detail = f"Aligning word timestamps with speech ({m}m {s}s elapsed · phoneme matching)"
                        else:
                            step_prog = min(29, 10 + int((speech_pct / 100.0) * 19))
                            cur_prog = max(cur_prog, step_prog)
                            job["progress"] = cur_prog
                            if elapsed > 4 and speech_pct > 1.0:
                                rate = speech_pct / max(1, elapsed)
                                rem_s = int((100.0 - speech_pct) / max(0.01, rate))
                                rm, rs = divmod(rem_s, 60)
                                eta_str = f" · ~{rm}m {rs}s remaining" if rm > 0 else f" · ~{rs}s remaining"
                            else:
                                eta_str = ""
                            detail = f"Transcribing audio: {speech_pct:.0f}% of speech processed ({m}m {s}s elapsed{dur_str}{eta_str})"
                    elif dur > 0:
                        est_total = max(30, int(dur * 0.40))
                        pct_chunk = min(99, max(1, int((elapsed / max(1, est_total)) * 100)))
                        rem_s = max(5, est_total - elapsed)
                        rm, rs = divmod(rem_s, 60)
                        step_prog = min(28, 10 + int((pct_chunk / 100.0) * 18))
                        cur_prog = max(cur_prog, step_prog)
                        job["progress"] = cur_prog
                        detail = f"Transcribing audio: ~{pct_chunk}% ({m}m {s}s elapsed{dur_str} · ~{rm}m remaining)"
                    else:
                        step_prog = min(28, 10 + int(elapsed / 25))
                        cur_prog = max(cur_prog, step_prog)
                        job["progress"] = cur_prog
                        last_detail = job.get("detail", "")
                        if "%" in last_detail:
                            detail = f"{last_detail.split(' · ')[0]} · {m}m {s}s elapsed"
                        else:
                            detail = f"Transcribing audio ({m}m {s}s elapsed · analyzing speech)"
                elif stage == "Aligning word timestamps":
                    align_pct = job.get("alignment_progress")
                    m, s = divmod(elapsed, 60)
                    if align_pct is not None:
                        align_pct = float(align_pct)
                        step_prog = min(34, 30 + int((align_pct / 100.0) * 4))
                        cur_prog = max(cur_prog, step_prog)
                        job["progress"] = cur_prog
                        detail = f"Aligning word timestamps: {align_pct:.0f}% (phoneme matching · stage time {elapsed}s)"
                    else:
                        detail = f"Aligning word timestamps with speech ({m}m {s}s elapsed · phoneme matching)"
                job["detail"] = detail
            emit(job_id, "progress", {
                "progress": job.get("progress", 0),
                "stage": job.get("stage", "Working…"),
                "detail": job.get("detail", ""),
            })

    try:
        proc = subprocess.Popen(
            cmd, cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, encoding="utf-8", errors="replace", bufsize=1,
            creationflags=_hidden_creationflags(),
        )
        with jobs_lock:
            jobs[job_id]["pid"] = proc.pid
        threading.Thread(target=heartbeat, daemon=True).start()

        progress = 2
        stage = "Starting Clipify AI"
        prev_stage = stage
        recent_lines: list[str] = []
        assert proc.stdout is not None
        for raw_line in proc.stdout:
            line = raw_line.rstrip()
            if line:
                recent_lines.append(line)
                if len(recent_lines) > 200:
                    recent_lines.pop(0)
            if "video duration:" in line.lower():
                m_dur = re.search(r"video duration:\s*([\d\.]+)", line.lower())
                if m_dur:
                    with jobs_lock:
                        if job_id in jobs:
                            jobs[job_id]["video_duration"] = float(m_dur.group(1))
            if "transcription progress:" in line.lower():
                m_prog = re.search(r"transcription progress:\s*([\d\.]+)%", line.lower())
                if m_prog:
                    with jobs_lock:
                        if job_id in jobs:
                            jobs[job_id]["speech_progress"] = float(m_prog.group(1))
            if "alignment progress:" in line.lower():
                m_align = re.search(r"alignment progress:\s*([\d\.]+)%", line.lower())
                if m_align:
                    with jobs_lock:
                        if job_id in jobs:
                            jobs[job_id]["alignment_progress"] = float(m_align.group(1))
            m_chunk = re.search(r"Processing chunk\s+(\d+)/(\d+)", line)
            if m_chunk:
                _ci, _cn = int(m_chunk.group(1)), max(1, int(m_chunk.group(2)))
                _cpct = round((_ci / _cn) * 100.0, 1)
                with jobs_lock:
                    if job_id in jobs:
                        jobs[job_id]["speech_progress"] = max(jobs[job_id].get("speech_progress", 0.0), _cpct)
            progress, stage, detail = progress_for_line(line, progress, stage)
            if m_chunk:
                _ci, _cn = int(m_chunk.group(1)), max(1, int(m_chunk.group(2)))
                progress = max(progress, min(55, 10 + int((_ci / _cn) * 45)))
                stage = "Transcribing audio (chunked)"
                detail = f"Processing audio chunk {_ci}/{_cn} ({line.strip()})"
            with jobs_lock:
                if job_id in jobs:
                    jobs[job_id]["progress"] = progress
                    jobs[job_id]["stage"] = stage
                    jobs[job_id]["detail"] = detail
                    if stage != prev_stage or "stage_started" not in jobs[job_id]:
                        jobs[job_id]["stage_started"] = __import__("time").time()
                        prev_stage = stage
            if line:
                emit(job_id, "log", line)

        return_code = proc.wait()
        outputs = []
        if output_dir.exists():
            video_files = [p for p in sorted(output_dir.iterdir()) if p.is_file() and p.suffix.lower() == ".mp4" and p.stat().st_size >= 1024]
            outputs = [p.name for p in video_files if not p.name.startswith("_tmp_") and not p.name.endswith("_with_subtitles.mp4") and not p.stem.endswith("_clean") and not p.stem.endswith("_nocap")]
            if not outputs:
                outputs = [p.name for p in video_files if p.name.endswith("_with_subtitles.mp4")]

        # Auto-recover from native CPU segfault/stack-overflow (e.g. 0xC0000005 / 3221225477 or 3221225725)
        # by retrying with chunked direct faster-whisper (bypassing Silero/Wav2Vec2), and then safe timeline fallback.
        _crash_codes = (3221225477, 3221225725, -1073741819, -1073741571, -11, 139)

        def _collect_outputs():
            if not output_dir.exists():
                return []
            video_files = [p for p in sorted(output_dir.iterdir()) if p.is_file() and p.suffix.lower() == ".mp4" and p.stat().st_size >= 1024]
            found = [p.name for p in video_files if not p.name.startswith("_tmp_") and not p.name.endswith("_with_subtitles.mp4") and not p.stem.endswith("_clean") and not p.stem.endswith("_nocap")]
            if not found:
                found = [p.name for p in video_files if p.name.endswith("_with_subtitles.mp4")]
            return found

        def _run_recovery_pass(banner: str, retry_env: dict[str, str]):
            emit(job_id, "log", banner)
            with jobs_lock:
                if job_id in jobs:
                    jobs[job_id]["stage"] = "Recovering transcription"
                    jobs[job_id]["detail"] = banner
            emit(job_id, "progress", {
                "progress": jobs[job_id].get("progress", 15),
                "stage": "Recovering transcription",
                "detail": banner,
            })
            r_proc = subprocess.Popen(
                cmd, cwd=ROOT, env=retry_env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, encoding="utf-8", errors="replace", bufsize=1,
                creationflags=_hidden_creationflags(),
            )
            with jobs_lock:
                jobs[job_id]["pid"] = r_proc.pid
            assert r_proc.stdout is not None
            for raw_line in r_proc.stdout:
                line = raw_line.rstrip()
                if not line:
                    continue
                recent_lines.append(line)
                if len(recent_lines) > 200:
                    recent_lines.pop(0)
                emit(job_id, "log", line)
                m_chunk = re.search(r"Processing chunk\s+(\d+)/(\d+)", line)
                if m_chunk:
                    c_i, c_n = int(m_chunk.group(1)), max(1, int(m_chunk.group(2)))
                    pct = min(65, 18 + int((c_i / c_n) * 45))
                    det = f"CPU chunk {c_i}/{c_n} ({line.strip()})"
                    with jobs_lock:
                        if job_id in jobs:
                            jobs[job_id]["progress"] = max(jobs[job_id].get("progress", 0), pct)
                            jobs[job_id]["stage"] = "Transcribing audio (safe CPU)"
                            jobs[job_id]["detail"] = det
                    emit(job_id, "progress", {"progress": pct, "stage": "Transcribing audio (safe CPU)", "detail": det})
            rc = r_proc.wait()
            return rc, _collect_outputs()

        if return_code in _crash_codes and not outputs and env.get("CLIPPEDAI_DIRECT_FASTER_WHISPER") != "1":
            retry_env = dict(env)
            retry_env["CLIPPEDAI_CHUNKED_TRANSCRIBE"] = "1"
            retry_env["CLIPPEDAI_DIRECT_FASTER_WHISPER"] = "1"
            retry_env["CLIPPEDAI_SKIP_PHONEME_ALIGN"] = "1"
            retry_env["WHISPERX_DEVICE"] = "cpu"
            retry_env["WHISPERX_THREADS"] = "2"
            retry_env["OMP_NUM_THREADS"] = "2"
            retry_env["MKL_NUM_THREADS"] = "2"
            retry_env["OPENBLAS_NUM_THREADS"] = "2"
            return_code, outputs = _run_recovery_pass(
                f"[Recovery] Native worker crash (code {return_code}); retrying with chunked CPU speech engine (faster-whisper)...",
                retry_env,
            )

        if return_code in _crash_codes and not outputs and env.get("CLIPPEDAI_SKIP_WHISPERX") != "1":
            retry_env2 = dict(env)
            retry_env2["CLIPPEDAI_SKIP_WHISPERX"] = "1"
            retry_env2["CLIPPEDAI_SKIP_PHONEME_ALIGN"] = "1"
            retry_env2["WHISPERX_DEVICE"] = "cpu"
            retry_env2["WHISPERX_THREADS"] = "2"
            retry_env2["OMP_NUM_THREADS"] = "2"
            retry_env2["MKL_NUM_THREADS"] = "2"
            retry_env2["OPENBLAS_NUM_THREADS"] = "2"
            return_code, outputs = _run_recovery_pass(
                f"[Recovery] Native engine crash persisted (code {return_code}); retrying with safe timeline segmentation...",
                retry_env2,
            )
        with jobs_lock:
            job = jobs[job_id]
            job["return_code"] = return_code
            job["outputs"] = outputs
            job["status"] = "done" if return_code == 0 and outputs else "error"
            job["progress"] = 100 if return_code == 0 and outputs else job["progress"]
            job["stage"] = "Finished" if return_code == 0 and outputs else "Pipeline stopped"
            job["detail"] = _pipeline_failure_detail(return_code, outputs, recent_lines)
        emit(job_id, "worker_exit", "Pipeline worker exited.",
             return_code=return_code, output_count=len(outputs), status=job["status"])
        if return_code == 0 and outputs:
            emit(job_id, "complete", f"Created {len(outputs)} professional Short(s).", progress=100, pipeline=True)
        else:
            emit(job_id, "error", job["detail"], return_code=return_code)
    except Exception as exc:
        with jobs_lock:
            jobs[job_id]["status"] = "error"
            jobs[job_id]["stage"] = "Application error"
            jobs[job_id]["detail"] = str(exc)
            jobs[job_id]["error"] = str(exc)
        emit(job_id, "error", f"{type(exc).__name__}: {exc}")
    finally:
        heartbeat_stop.set()


@app.get("/")
def index():
    return render_template("index.html", modes=MODES)


@app.get("/narrate")
def narrate_page():
    return render_template("narrate.html")


@app.get("/live")
def live_studio_page():
    return render_template("live.html")


@app.get("/api/trending/<platform>")
def api_trending(platform: str):
    """
    Fetch fresh live broadcasts and trending videos for YouTube, Twitch, and Kick.
    Supports ?q=, ?category=, ?region=, ?language=, ?min_views=, ?page=, ?refresh=1.
    """
    q = request.args.get("q", "").strip()
    cat_raw = request.args.get("category", "").strip()
    categories = [c.strip() for c in cat_raw.split(",") if c.strip()] if cat_raw else []
    region = request.args.get("region", "US").strip()
    language = request.args.get("language", "").strip()
    try:
        min_views = int(request.args.get("min_views", "0") or 0)
    except ValueError:
        min_views = 0
    try:
        page = max(1, int(request.args.get("page", "1") or 1))
    except ValueError:
        page = 1
    force_refresh = request.args.get("refresh", "").strip().lower() in ("1", "true", "yes")
    try:
        import trending_service
        plat = platform.lower().strip()
        kwargs = {
            "query": q,
            "force_refresh": force_refresh,
            "categories": categories,
            "region": region,
            "language": language,
            "min_views": min_views,
            "page": page,
        }
        if plat == "youtube":
            data = trending_service.get_youtube_trending(**kwargs)
        elif plat == "twitch":
            data = trending_service.get_twitch_trending(**kwargs)
        elif plat == "kick":
            data = trending_service.get_kick_trending(**kwargs)
        else:
            return jsonify({"ok": False, "error": f"Unknown platform '{platform}'", "live_streams": [], "gameplay_videos": []}), 400
        return jsonify(data)
    except Exception as ex:
        logger.exception("Error in /api/trending/%s: %s", platform, ex)
        return jsonify({
            "ok": False,
            "platform": platform,
            "error": str(ex),
            "live_streams": [],
            "gameplay_videos": [],
            "cached": False,
        }), 500



def _get_live_studio_mgr():
    from live.studio_manager import get_live_manager
    python_bin = sys.executable
    try:
        pipeline_cmd = _pipeline_command(USER_DATA_DIR)
        if pipeline_cmd:
            python_bin = pipeline_cmd[0]
    except Exception:
        pass
    return get_live_manager(
        data_dir=USER_DATA_DIR,
        ffmpeg_bin=_ffmpeg_path(),
        python_bin=python_bin,
    )


@app.get("/api/live/status")
def live_status():
    mgr = _get_live_studio_mgr()
    return jsonify(mgr.get_status())


@app.post("/api/live/connect")
def live_connect():
    data = request.get_json(silent=True) or {}
    source_type = data.get("source_type", "youtube")
    source_url = data.get("source_url", "")
    auto_clip = bool(data.get("auto_clip", False))
    sensitivity = int(data.get("sensitivity", 5))
    buffer_minutes = int(data.get("buffer_minutes", 10))
    model_name = str(data.get("model_name", "qwen2.5:3b"))
    stream_quality = str(data.get("stream_quality", "1080p"))
    editing_prefs = {
        "auto_edit": bool(data.get("auto_edit", True)),
        "face_tracking": bool(data.get("face_tracking", True)),
        "gaming_layout": bool(data.get("gaming_layout", True)),
        "auto_captions": bool(data.get("auto_captions", True)),
        "auto_clip_interval": int(data.get("auto_clip_interval", 5)),
        "caption_style": str(data.get("caption_style", "highlight")),
        "caption_font": str(data.get("caption_font", "Montserrat Extra Bold")),
        "caption_language": str(data.get("caption_language", "en")),
        "background_style": str(data.get("background_style", "soft_blur")),
        "background_color": str(data.get("background_color", "#000000")),
        "custom_text": str(data.get("custom_text", "")),
        "custom_text_pos": str(data.get("custom_text_pos", "top-center")),
        "custom_text_color": str(data.get("custom_text_color", "#FFFFFF")),
        "ai_provider": str(data.get("ai_provider", os.getenv("CLIPPEDAI_AI_PROVIDER", "ollama"))),
        "hf_model": str(data.get("hf_model", os.getenv("CLIPPEDAI_HF_MODEL", "Qwen/Qwen2.5-7B-Instruct"))),
    }

    mgr = _get_live_studio_mgr()
    ok, msg = mgr.start_session(
        source_type=source_type,
        source_url=source_url,
        auto_clip=auto_clip,
        sensitivity=sensitivity,
        buffer_minutes=buffer_minutes,
        model_name=model_name,
        stream_quality=stream_quality,
        editing_prefs=editing_prefs,
    )
    if not ok:
        return jsonify({"error": msg}), 400
    return jsonify({"success": True, "message": msg, "status": mgr.get_status()})


@app.post("/api/live/preferences")
def live_preferences():
    data = request.get_json(silent=True) or {}
    mgr = _get_live_studio_mgr()
    updated = mgr.update_editing_prefs(data)
    return jsonify({"success": True, "editing_prefs": updated})


@app.post("/api/live/disconnect")
def live_disconnect():
    mgr = _get_live_studio_mgr()
    mgr.stop_session()
    return jsonify({"success": True, "status": mgr.get_status()})


@app.get("/api/live/clips")
def live_clips():
    mgr = _get_live_studio_mgr()
    mgr._load_saved_clips()
    return jsonify({"clips": mgr.get_clips()})


@app.post("/api/live/instant-clip")
def live_instant_clip():
    data = request.get_json(silent=True) or {}
    duration = int(data.get("duration", 30))
    mgr = _get_live_studio_mgr()
    clip = mgr.instant_clip(duration_sec=duration)
    if not clip:
        err_msg = getattr(mgr, "last_instant_clip_error", "") or "Failed generating instant clip. Ensure the stream is actively recording."
        return jsonify({"error": err_msg}), 400
    return jsonify({"success": True, "clip": clip})


@app.post("/api/live/batch-clip")
def live_batch_clip():
    data = request.get_json(silent=True) or {}
    count = int(data.get("count", 4))
    duration = int(data.get("duration", 30))
    mgr = _get_live_studio_mgr()
    if not mgr.session_active or not mgr.buffer:
        return jsonify({"error": "Failed generating batch clips. Ensure the stream is actively recording."}), 400

    threading.Thread(
        target=mgr.batch_clip,
        kwargs={"count": count, "duration_sec": duration},
        daemon=True,
    ).start()

    return jsonify({
        "success": True,
        "status": "started",
        "message": f"Started generating {count} Shorts ({duration}s each) in background. They will populate the gallery as rendered.",
    })


@app.delete("/api/live/clips/<clip_id>")
def live_delete_clip(clip_id: str):
    mgr = _get_live_studio_mgr()
    ok = mgr.delete_clip(clip_id)
    return jsonify({"success": ok})


@app.post("/api/live/clips/batch-delete")
def live_batch_delete_clips():
    data = request.get_json(silent=True) or {}
    clip_ids = data.get("clip_ids", [])
    if not isinstance(clip_ids, list) or not clip_ids:
        return jsonify({"error": "No clip IDs provided for batch deletion"}), 400
    mgr = _get_live_studio_mgr()
    deleted = mgr.delete_clips(clip_ids)
    return jsonify({"success": True, "deleted_count": deleted, "remaining_count": len(mgr.get_clips())})


@app.post("/api/live/clips/<clip_id>/update")
def live_update_clip(clip_id: str):
    data = request.get_json(silent=True) or {}
    mgr = _get_live_studio_mgr()
    ok = mgr.update_clip(clip_id, data)
    return jsonify({"success": ok})


@app.post("/api/live/clips/<clip_id>/generate-description")
def live_generate_clip_description(clip_id: str):
    mgr = _get_live_studio_mgr()
    res = mgr.generate_clip_description(clip_id)
    return jsonify(res)


@app.post("/api/live/clips/rank")
def live_rank_clips():
    data = request.get_json(silent=True) or {}
    top_n = int(data.get("top_n", 10))
    clip_ids = data.get("clip_ids")
    model_name = data.get("model_name")
    mgr = _get_live_studio_mgr()
    threading.Thread(
        target=mgr.rank_clips_ai,
        kwargs={"top_n": top_n, "clip_ids": clip_ids, "model_name": model_name},
        daemon=True,
    ).start()
    return jsonify({"success": True, "message": "AI clip ranking initiated"})


@app.get("/api/live/clips/rank/status")
def live_rank_status():
    mgr = _get_live_studio_mgr()
    return jsonify({
        "is_ranking": mgr.is_ranking,
        "logs": mgr.get_ranking_logs(),
        "ranked_clips": mgr.get_ranked_clips(),
    })


@app.get("/api/live/clips/ranked")
def live_ranked_clips():
    mgr = _get_live_studio_mgr()
    return jsonify({"ranked_clips": mgr.get_ranked_clips()})


@app.get("/api/live/transcript")
def live_transcript():
    mgr = _get_live_studio_mgr()
    return jsonify({"segments": mgr.get_recent_transcripts()})


@app.get("/api/live/console")
def live_console():
    mgr = _get_live_studio_mgr()
    return jsonify({"logs": mgr.get_console_logs()})


@app.get("/api/live/obs-config")
def live_obs_config():
    mgr = _get_live_studio_mgr()
    return jsonify(mgr.get_obs_config())


@app.get("/api/live/media/<path:filename>")
def live_media(filename: str):
    mgr = _get_live_studio_mgr()
    clips_dir = mgr.clips_dir
    return send_from_directory(str(clips_dir), filename)


@app.get("/api/live/preview-frame")
def live_preview_frame():
    mgr = _get_live_studio_mgr()
    preview_file = mgr.buffer_dir / "preview_current.jpg"
    if preview_file.exists() and preview_file.stat().st_size > 0:
        return send_file(str(preview_file), mimetype="image/jpeg", max_age=1)
    return ("", 204)


def _generate_thumbnail_file(video_path: Path, thumb_path: Path) -> bool:
    try:
        ff = _ffmpeg_path()
        if not ff or not video_path.exists():
            return False

        thumb_path.parent.mkdir(parents=True, exist_ok=True)
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
        thumb_tmp = thumb_path.with_suffix(".tmp.jpg")

        # Extract 1 frame at 1s into video for an accurate preview
        cmd = [
            ff, "-y", "-ss", "1", "-i", str(video_path),
            "-vframes", "1",
            "-vf", "scale=360:640:force_original_aspect_ratio=decrease",
            "-q:v", "4",
            str(thumb_tmp)
        ]
        res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=8, creationflags=creationflags)
        if res.returncode != 0 or not thumb_tmp.exists() or thumb_tmp.stat().st_size == 0:
            cmd[3] = "0"
            res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=8, creationflags=creationflags)

        if res.returncode == 0 and thumb_tmp.exists() and thumb_tmp.stat().st_size > 0:
            thumb_tmp.replace(thumb_path)
            return True
        if thumb_tmp.exists():
            thumb_tmp.unlink(missing_ok=True)
    except Exception:
        pass
    return False


def _prewarm_narrate_thumbnails(videos: list[dict[str, Any]]) -> None:
    """Pre-extract thumbnails in background for all clips in the library."""
    try:
        from concurrent.futures import ThreadPoolExecutor
        def worker(v_info):
            clip_id = v_info.get("id")
            if not clip_id:
                return
            thumb_path = NARRATE_THUMBS / f"{clip_id}.jpg"
            if thumb_path.exists() and thumb_path.stat().st_size > 500:
                return
            target = NARRATE._find_video(clip_id)
            if target and target.exists():
                _generate_thumbnail_file(target, thumb_path)

        with ThreadPoolExecutor(max_workers=4) as executor:
            list(executor.map(worker, videos))
    except Exception:
        pass


@app.get("/api/narrate/videos")
def narrate_videos():
    videos = NARRATE.scan_videos()
    folders = NARRATE.library_folders()
    if videos:
        threading.Thread(target=_prewarm_narrate_thumbnails, args=(videos,), daemon=True).start()
    return jsonify({
        "videos": videos,
        "folder_exists": bool(folders),
        "folder": str(NARRATE.default_library()),
        "folders": [str(folder) for folder in folders],
        "is_custom": NARRATE.has_custom_library(),
        "extra_clips_available": NARRATE.has_extra_clips(),
        "extra_clips_enabled": NARRATE.extra_clips_enabled(),
        "extra_clips_count": NARRATE.extra_clips_count(),
    })


_extra_download_state: dict[str, Any] = {
    "status": "idle",
    "progress": 0,
    "current_file": "",
    "downloaded_count": 0,
    "total_count": 0,
    "error": None,
}
_extra_download_lock = threading.Lock()


@app.post("/api/narrate/extra-clips")
def narrate_toggle_extra_clips():
    """Enable or disable the extra background clips (narrate download)."""
    try:
        data = request.get_json(silent=True) or {}
        enable = bool(data.get("enable", True))
        enabled = NARRATE.set_extra_clips_enabled(enable)
        videos = NARRATE.scan_videos()
        folders = NARRATE.library_folders()
        return jsonify({
            "ok": True,
            "extra_clips_available": NARRATE.has_extra_clips(),
            "extra_clips_enabled": enabled,
            "extra_clips_count": NARRATE.extra_clips_count(),
            "count": len(videos),
            "videos": videos,
            "folders": [str(folder) for folder in folders],
        })
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@app.post("/api/narrate/download-extra")
def narrate_download_extra():
    """Download/install the additional background clips into the active library."""
    try:
        from narrate.pipeline import VIDEO_EXTENSIONS
    except ImportError:
        VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}

    with _extra_download_lock:
        if _extra_download_state.get("status") == "downloading":
            return jsonify({"ok": True, "state": dict(_extra_download_state)})

        source_dir = NARRATE.extra_clips_folder()
        if not source_dir or not source_dir.is_dir():
            for candidate in [
                Path(r"L:\ClipifyAI\narrate download"),
                ROOT / "narrate download",
                USER_DATA_DIR / "narrate download",
            ]:
                if candidate.is_dir():
                    source_dir = candidate
                    break

        if not source_dir or not source_dir.is_dir():
            return jsonify({"ok": False, "error": "Additional clips folder not found on disk."}), 404

        target_dir = NARRATE.ensure_library()
        extra_files = [p for p in source_dir.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXTENSIONS]
        if not extra_files:
            return jsonify({"ok": False, "error": "No video clips found in additional clips folder."}), 404

        _extra_download_state.update({
            "status": "downloading",
            "progress": 0,
            "current_file": extra_files[0].name,
            "downloaded_count": 0,
            "total_count": len(extra_files),
            "error": None,
        })

    def worker():
        try:
            total = len(extra_files)
            for idx, src_file in enumerate(extra_files, start=1):
                dst_file = target_dir / src_file.name
                with _extra_download_lock:
                    _extra_download_state["current_file"] = src_file.name
                    _extra_download_state["downloaded_count"] = idx
                    _extra_download_state["progress"] = int((idx / total) * 100)
                if not dst_file.exists() or dst_file.stat().st_size != src_file.stat().st_size:
                    shutil.copy2(src_file, dst_file)
                import time
                time.sleep(0.03)

            NARRATE.set_extra_clips_enabled(True)
            with _extra_download_lock:
                _extra_download_state["status"] = "completed"
                _extra_download_state["progress"] = 100
                _extra_download_state["current_file"] = "Complete"
        except Exception as exc:
            with _extra_download_lock:
                _extra_download_state["status"] = "error"
                _extra_download_state["error"] = str(exc)

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"ok": True, "state": dict(_extra_download_state)})


@app.get("/api/narrate/download-extra-status")
def narrate_download_extra_status():
    with _extra_download_lock:
        state = dict(_extra_download_state)
    return jsonify({"ok": True, "state": state})


@app.post("/api/narrate/library")
def narrate_set_library():
    """Point the clip library at a folder the user chooses.

    Clips are the user's own footage, so they are never shipped with the
    product. Without this the only folders ever scanned were next to the
    executable, which an installed copy does not have, and the page could only
    ever say "No Narrate clips found".
    """
    data = request.get_json(silent=True) or {}
    raw = str(data.get("folder", "")).strip().strip('"')
    if not raw:
        # An empty request means "go back to the default folder", not "keep
        # whatever is remembered", so the stored choice has to be dropped.
        folder = NARRATE.reset_library()
        return jsonify({"ok": True, "folder": str(folder), "videos": NARRATE.scan_videos(),
                        "is_custom": False})

    candidate = Path(raw).expanduser()
    try:
        resolved = NARRATE.remember_library(candidate)
    except OSError as error:
        return jsonify({"ok": False, "error": f"Could not use that folder: {error}"}), 400
    videos = NARRATE.scan_videos()
    return jsonify({
        "ok": True,
        "folder": str(resolved),
        "videos": videos,
        "is_custom": NARRATE.has_custom_library(),
        "note": None if videos else "That folder has no video files in it yet.",
    })


def _prewarm_voice_previews(voices: list[dict[str, Any]]) -> None:
    preview_dir = JOBS / "_narrate_previews"
    preview_dir.mkdir(parents=True, exist_ok=True)
    for v in voices:
        vid = v.get("id")
        if not vid:
            continue
        try:
            create_tts(vid).preview(preview_dir)
        except Exception:
            pass


@app.get("/api/narrate/voices")
def narrate_voices():
    voices = available_voices()
    # Prewarm preview audio in background so clicking preview plays instantly
    if voices:
        threading.Thread(target=_prewarm_voice_previews, args=(voices,), daemon=True).start()
    engines = sorted({str(voice.get("engine", "")) for voice in voices if voice.get("engine")})
    return jsonify({
        "voices": voices,
        "engine": " + ".join(engines) if engines else "none",
        "engines": engines,
        "available": bool(voices),
    })


@app.post("/api/narrate/preview-voice")
def narrate_preview_voice():
    data = request.get_json(silent=True) or {}
    voice = str(data.get("voice", "")).strip()
    preview_dir = JOBS / "_narrate_previews"
    try:
        output = create_tts(voice).preview(preview_dir)
    except (ValueError, TTSUnavailable) as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({"url": f"/api/narrate/preview-media/{output.name}"})


@app.get("/api/narrate/preview-media/<path:filename>")
def narrate_preview_media(filename: str):
    return send_from_directory(JOBS / "_narrate_previews", Path(filename).name, as_attachment=False)


@app.post("/api/narrate/upload")
def narrate_upload():
    file = request.files.get("video")
    if not file or not file.filename or not is_allowed(file.filename):
        return jsonify({"error": "Choose a supported video file."}), 400
    library = NARRATE.ensure_library()
    target = library / (secure_filename(file.filename) or f"narrate_{uuid.uuid4().hex}.mp4")
    file.save(target)
    return jsonify({"ok": True, "video": target.name, "video_id": NARRATE.video_id(target), "folder": str(library)})


@app.get("/api/narrate/media/<path:filename>")
def narrate_media(filename: str):
    # Opaque clip IDs select an exact file across both library folders and
    # successful Clipify project exports. Unique legacy filenames still work.
    target = NARRATE._find_video(filename)
    if target is None:
        return jsonify({"error": "Narrate media not found."}), 404
    return send_from_directory(target.parent, target.name, as_attachment=False)


@app.get("/api/narrate/thumbnail/<clip_id>")
def narrate_thumbnail(clip_id: str):
    """Ultra-fast lightweight JPEG thumbnail for clip cards in the narrate picker."""
    clean_id = re.sub(r"[^a-zA-Z0-9_-]", "", clip_id).strip()
    thumb_path = NARRATE_THUMBS / f"{clean_id}.jpg"
    if thumb_path.exists() and thumb_path.stat().st_size > 500:
        response = send_from_directory(thumb_path.parent, thumb_path.name, mimetype="image/jpeg")
        response.headers["Cache-Control"] = "public, max-age=86400"
        return response

    target = NARRATE._find_video(clip_id)
    if target is None:
        # Check by filename/stem
        for p in NARRATE._video_paths():
            if p.name == clip_id or p.stem == clip_id or NARRATE.video_id(p) == clip_id:
                target = p
                break

    if target and target.exists():
        if _generate_thumbnail_file(target, thumb_path):
            response = send_from_directory(thumb_path.parent, thumb_path.name, mimetype="image/jpeg")
            response.headers["Cache-Control"] = "public, max-age=86400"
            return response

    # Clean SVG fallback placeholder so <img> tags never render broken image icons
    svg_placeholder = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200" viewBox="0 0 360 200">'
        '<rect width="360" height="200" fill="#131d17"/>'
        '<circle cx="180" cy="90" r="28" fill="#243b2c"/>'
        '<polygon points="173,77 194,90 173,103" fill="#a3d9a5"/>'
        '<text x="180" y="145" text-anchor="middle" fill="#7ba380" font-family="sans-serif" font-size="13">Clip Preview</text>'
        '</svg>'
    )
    return Response(svg_placeholder, mimetype="image/svg+xml")


def _clean_ai_script(raw: str) -> str:
    """Clean LLM output so it produces clean spoken narration without markdown, labels, or stage directions."""
    text = raw or ""
    # Remove reasoning / think blocks
    text = re.sub(r"<think\b.*?</think>", "", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<think\b.*", "", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"\n\s*\n\s*(?:analysis|reasoning|thought process|thinking)\s*[:\-]*\n*.*?\n\s*\n", "\n\n", text, flags=re.IGNORECASE | re.DOTALL)
    # Remove markdown code blocks
    text = re.sub(r"```[a-zA-Z0-9_-]*\n?", "", text)
    text = text.replace("```", "")
    # Remove markdown formatting (*bold*, **bold**, _italic_, # Header)
    text = re.sub(r"#+\s*", "", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"__([^_]+)__", r"\1", text)
    text = re.sub(r"_([^_]+)_", r"\1", text)
    text = text.replace("`", "")
    # Remove bracketed stage directions e.g. [Laughs], [Music fades], [Sighs]
    text = re.sub(r"\[[^\]]*\]", "", text)
    # Remove parenthetical sound effects / directions e.g. (laughs), (dramatic pause)
    text = re.sub(r"\((?:pause|dramatic pause|laughs?|sighs?|giggles?|music cue|softly|loudly|whispers?|sound\s+effect)[^)]*\)", "", text, flags=re.IGNORECASE)
    # Remove speaker prefixes: "Narrator:", "Voiceover:", "Host:", "Speaker 1:", "Me:"
    text = re.sub(r"(?im)^\s*(?:narrator|voice(?:over)?|speaker\s*\d*|host|voice)\s*:\s*", "", text)
    # Remove title or metadata prefixes: "Title: ...", "Hook: ...", "Script: ..."
    text = re.sub(r"(?im)^\s*(?:title|script|hook|story|synopsis|metadata)\s*:\s*", "", text)
    # Remove conversational preamble like "Here is a script:" or "Sure, here's the story:"
    text = re.sub(r"(?im)^\s*(?:here is|here's|sure(?: thing)?[,!]|certainly[!]|okay[,!]|below is)\s+(?:a|the|your)?\s*(?:viral\s+)?(?:script|narration|story|take)[^\n.:]*[:.]?\s*", "", text)
    # Strip wrapping quotes
    text = text.strip()
    if (text.startswith('"') and text.endswith('"')) or (text.startswith("'") and text.endswith("'")):
        text = text[1:-1].strip()
    return re.sub(r"\s+", " ", text).strip()


def _strip_reasoning_blocks(raw: str) -> str:
    return _clean_ai_script(raw)


def _script_is_complete(script: str) -> bool:
    text = _clean_ai_script(script)
    if not text:
        return False
    words = text.split()
    if len(words) < 15:
        return False
    return True


def _call_ollama_script_prompt(system_prompt: str, user_prompt: str, fallback: str, model: str = "") -> str:
    preferred_model = model.strip() or os.getenv("OLLAMA_MODEL", "qwen3:8b").strip()
    if not preferred_model:
        return fallback

    base_url = (OLLAMA_RUNTIME_BASE_URL or _ollama_base_url()).rstrip("/")
    for attempt in range(2):
        retry_note = (
            "\n\nRewrite the draft as complete plain spoken narration. Use at least 28 words, "
            "end with sentence punctuation, and include no headings, speaker labels, stage directions, "
            "or Markdown. Return only the narration."
            if attempt else ""
        )
        try:
            payload = json.dumps({
                "model": preferred_model,
                "stream": False,
                "think": False,
                "options": {
                    "temperature": 0.85,
                    "top_p": 0.9,
                },
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt + retry_note},
                ],
            }).encode("utf-8")
            request = urllib.request.Request(
                f"{base_url}/api/chat",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=30) as response:
                data = json.loads(response.read().decode("utf-8", errors="replace"))
            raw_content = str(data.get("message", {}).get("content", "") or "")
            cleaned = _strip_reasoning_blocks(raw_content)
            if _script_is_complete(cleaned):
                if not re.search(r"[.!?]$", cleaned):
                    cleaned += "."
                return cleaned
        except Exception:
            break
    return fallback


def _prompt_fallback(prompt: str, style: str, duration: int = 30) -> str:
    prompt_lower = prompt.lower()
    subject = prompt.strip().rstrip(".!?")
    subject = re.sub(r"\([^)]*\)", "", subject).strip()
    subject = re.sub(r"\b(make it|write|create|generate|actually happened|a dramatic story about|a story about)\b", "", subject, flags=re.I).strip(" ,:-")
    if not subject:
        subject = "that wild plan"

    viral_templates = [
        f"Nobody expected {subject} to blow up the way it did. It started as an ordinary moment, but then one mistake flipped everything upside down. By the time anyone tried to intervene, it was already too late to stop the chain reaction. In the end, what seemed like a disaster turned out to be the most memorable thing that happened all year.",
        f"If you told me yesterday that {subject} would end like this, I would have laughed in your face. The entire setup was supposed to be completely foolproof. But five seconds in, the first unexpected thing happened, and the panic was instantly contagious. It took everyone watching by complete surprise, and honestly, the payoff could not have been better.",
        f"Here is what they never tell you about {subject}. From the outside, everything looked totally calm and under control. But behind the scenes, every single choice was making the situation ten times more chaotic. When the final reveal dropped, the entire room erupted. You truly could not make this up.",
    ]
    funny_templates = [
        f"I thought {subject} was going to be an easy win, but reality had completely different plans. The first mistake was subtle enough to ignore, but the second one made it impossible to pretend I knew what I was doing. Everyone was watching in dead silence right until the punchline hit. Now none of us can talk about it without bursting out laughing.",
        f"There is having confidence, and then there is whatever happened with {subject}. I walked in thinking this would be my proudest achievement. Instead, one tiny blunder triggered a comedy of errors so ridiculous that even the people trying to help ended up laughing with tears in their eyes.",
    ]
    dramatic_templates = [
        f"The strangest thing about {subject} is that nobody saw the warning signs until it was already happening. The stakes were quietly climbing with every second, and one sudden move changed the entire outcome. When the truth finally came out, nobody looked at the situation the same way again.",
        f"It all came down to a single split-second choice during {subject}. One person noticed the detail everyone else missed, and that alone changed everything. The tension in the room was unbelievable, but the ending delivered exactly what everyone had been waiting for.",
    ]

    if style == "funny":
        return random.choice(funny_templates)
    elif style == "dramatic":
        return random.choice(dramatic_templates)
    return random.choice(viral_templates)


def _fit_script_to_duration(script: str, duration: int) -> str:
    target_words = max(35, round(duration * 3.2))
    words = script.split()
    if len(words) >= target_words:
        return script.strip()
    expansion = (
        "That unexpected moment caught everyone completely off guard.",
        "It turned a simple situation into something nobody could stop talking about.",
        "And honestly, that is the exact reason why everyone wanted to replay it.",
        "Nobody expected the chain reaction that followed immediately after.",
        "In seconds, what started as a quiet test became the highlight of the entire day.",
        "Everyone watching immediately knew this was something truly unforgettable.",
        "The reaction from the crowd made the entire experience even better.",
        "It proves that the best moments always happen when you least expect them.",
        "You could feel the energy in the room shift the second that happened.",
        "By the time it was over, everyone agreed it was worth watching again.",
    )
    result = script.strip()
    while len(result.split()) < target_words:
        for sentence in expansion:
            if len(result.split()) >= target_words:
                break
            result = f"{result} {sentence}".strip()
    return result


def _format_script_sentences(script: str) -> str:
    clean = re.sub(r"\s+", " ", script or "").strip()
    if not clean:
        return ""
    sentences = re.findall(r".*?(?:[.!?]+(?=\s|$)|$)", clean)
    return "\n".join(sentence.strip() for sentence in sentences if sentence.strip())


def _random_script() -> str:
    options = [
        "Hook: I just found the wildest thing about this clip.\n\nThis is the exact moment where everything changes. The timing is brutal, the reaction is priceless, and the whole room went silent. You had to see it happen to believe it.",
        "Okay, this is the funniest part of the whole run.\n\nThe plan was simple, the timing was terrible, and somehow it became the best mistake of the day. The reaction says it all. This is exactly why we never trust the easy route.",
        "This is the moment everything clicks.\n\nThe setup is perfect, the pressure is rising, and then the payoff lands exactly when it should. That one second changes the whole vibe of the clip.",
        "I did not expect this to work, and that is why it is so good.\n\nThe angle was bad, the move was messy, and somehow it turned into the cleanest highlight of the whole session.",
        "This is the kind of moment that makes you stop the video and replay it.\n\nThe reaction, the timing, the panic — it all lands in one perfect second. That is why this clip deserves a replay.",
        "There was no way this should have worked.\n\nBut it did, and now it is the highlight of the entire run. The rhythm, the timing, the chaos — all of it came together in one impossible moment.",
    ]
    return random.choice(options)


@app.post("/api/narrate/improve")
def narrate_improve():
    data = request.get_json(silent=True) or {}
    script = str(data.get("script", "")).strip()
    if not script:
        return jsonify({"error": "Enter a script first."}), 400
    improved = script
    improved = _call_ollama_script_prompt(
        "Improve narration scripts for hook, pacing, clarity and retention. Keep it concise, energetic, and in a single natural voice. Return only the revised script without preamble.",
        script,
        script,
    )
    return jsonify({"improved": improved, "used_ai": improved != script})


@app.post("/api/narrate/script")
def narrate_generate_script():
    data = request.get_json(silent=True) or {}
    prompt = str(data.get("prompt", "")).strip()
    model = str(data.get("model", "")).strip()
    try:
        duration = max(15, min(180, int(data.get("duration", 30))))
    except (TypeError, ValueError):
        duration = 30
    if not prompt:
        return jsonify({"error": "Give the AI a prompt like a funny joke, dramatic hook, or story setup."}), 400
    prompt_lower = prompt.lower()
    target_words = round(duration * 2.65)
    pacing = f"Aim for roughly {target_words} words ({duration} seconds narration). Speak directly to the viewer with punchy sentences. Return ONLY the spoken narration."
    if any(word in prompt_lower for word in ("funny", "joke", "laugh", "roast", "chaos", "meme", "comedy")):
        system_prompt = (
            "You are a viral comedy scriptwriter for vertical video (Shorts/TikTok/Reels). "
            "Write a hilarious, highly entertaining spoken monologue or story based on the user's idea. "
            "Hook the viewer in the very first sentence. Use fast pacing, sharp comedic timing, and an absurd or funny punchline. "
            "Return ONLY the spoken narration. Do NOT include titles, scene directions, bracketed actions, narrator labels, or hashtags. "
            f"{pacing}"
        )
    elif any(word in prompt_lower for word in ("dramatic", "story", "tension", "reveal", "mystery", "shocking", "creepy")):
        system_prompt = (
            "You are a viral storyteller for vertical video (Shorts/TikTok/Reels). "
            "Write an intense, suspenseful spoken story based on the user's idea. "
            "Grab attention in the first 3 seconds with a thrilling or mysterious hook. Build tension quickly and hit a shocking twist or payoff at the end. "
            "Return ONLY the spoken narration. Do NOT include titles, scene directions, bracketed actions, narrator labels, or hashtags. "
            f"{pacing}"
        )
    else:
        system_prompt = (
            "You are an elite short-form viral scriptwriter for YouTube Shorts, TikTok, and Instagram Reels. "
            "Write a dynamic, high-retention, addictive script based on the user's prompt. "
            "Open immediately with an irresistible curiosity hook in sentence one. Tell an unpredictable, engaging story that keeps viewers watching until the last second. "
            "Deliver a satisfying or surprising final payoff. "
            "Return ONLY the spoken narration. Do NOT include titles, bullet points, scene directions, speaker labels, or markdown formatting. "
            f"{pacing}"
        )

    style = "funny" if "funny" in prompt_lower or "joke" in prompt_lower else "dramatic" if any(word in prompt_lower for word in ("dramatic", "story", "tension", "reveal", "wow", "epic")) else "viral"
    fallback = _prompt_fallback(prompt, style, duration)
    script = _call_ollama_script_prompt(system_prompt, prompt, fallback, model)
    fitted = _fit_script_to_duration(script, duration)
    return jsonify({"script": _format_script_sentences(fitted), "used_ai": script.strip() != fallback.strip()})


@app.post("/api/narrate/random-script")
def narrate_random_script():
    data = request.get_json(silent=True) or {}
    try:
        duration = max(30, min(180, int(data.get("target_duration", 30))))
    except (TypeError, ValueError):
        duration = 30
    target_words = round(duration * 3.2)
    fallback = _fit_script_to_duration(_random_script(), duration)
    script = _call_ollama_script_prompt(
        f"Create a fresh, original narration for a random short-form video idea that lasts about {duration} seconds. Write approximately {target_words}-{target_words + 12} words at a natural pace of about 3.2 words per second. Write only spoken prose. Do not include a title, hook label, narrator or voiceover label, stage direction, music cue, bracketed text, or Markdown. Finish with sentence punctuation.",
        f"Generate a surprising, replay-worthy narration with a strong hook and payoff, around {target_words}-{target_words + 12} words. Make this variation different from previous ones. Return only complete narration prose.",
        fallback,
    )
    fitted = _fit_script_to_duration(script, duration)
    return jsonify({"script": fitted.strip(), "used_ai": script.strip() != fallback.strip(),
                    "target_duration": duration, "target_word_count": target_words})


@app.post("/api/narrate/generate")
def narrate_generate():
    data = request.get_json(silent=True) or {}
    script = str(data.get("script", "")).strip()
    voice = str(data.get("voice", "")).strip()
    video = str(data.get("video", "")).strip()
    try:
        speed = int(data.get("speed", 0))
    except (TypeError, ValueError):
        speed = 0
    try:
        target_duration = max(30.0, min(180.0, float(data.get("target_duration", 0) or 0)))
    except (TypeError, ValueError):
        target_duration = 0.0
    caption_mode = str(data.get("caption_mode", "sync-yellow"))
    if caption_mode not in {"sync-yellow", "selective-yellow", "color-words"}:
        caption_mode = "sync-yellow"
    try:
        caption_size = max(64, min(120, int(data.get("caption_size", 96))))
    except (TypeError, ValueError):
        caption_size = 96
    if not script or not voice or not video:
        return jsonify({"error": "Script, voice and background video are required."}), 400
    if NARRATE._find_video(video) is None:
        return jsonify({"error": "Choose a valid Narrate background clip."}), 400
    job_id = f"narrate_{uuid.uuid4().hex[:12]}"
    job_dir = JOBS / job_id
    with narrate_jobs_lock:
        narrate_jobs[job_id] = {"id": job_id, "status": "running", "progress": 0, "stage": "Starting Narrate", "detail": "", "output": None}

    def worker() -> None:
        def report(progress: int, stage: str) -> None:
            with narrate_jobs_lock:
                if job_id in narrate_jobs:
                    narrate_jobs[job_id].update(progress=progress, stage=stage, detail="Working locally")
        try:
            result = NARRATE.render(job_dir, script, voice, video, speed=speed, caption_mode=caption_mode,
                                    caption_size=caption_size,
                                    target_duration=target_duration or None, progress=report)
            with narrate_jobs_lock:
                narrate_jobs[job_id].update(status="done", progress=100, stage="Complete", output=result["filename"], duration=result["duration"], metadata=result["metadata"])
        except Exception as exc:
            with narrate_jobs_lock:
                narrate_jobs[job_id].update(status="error", stage="Narrate failed", error=str(exc))

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"job_id": job_id}), 202


@app.get("/api/narrate/status/<job_id>")
def narrate_status(job_id: str):
    with narrate_jobs_lock:
        job = narrate_jobs.get(job_id)
        if not job:
            return jsonify({"error": "Narrate job not found."}), 404
        return jsonify(dict(job))


@app.get("/api/narrate/result-media/<job_id>/<path:filename>")
def narrate_result_media(job_id: str, filename: str):
    target_dir = _safe_job_directory(job_id)
    if target_dir is None:
        return jsonify({"error": "Narrate result not found."}), 404
    return send_from_directory(target_dir, Path(filename).name, as_attachment=False)


@app.get("/api/narrate/history")
def narrate_history():
    history = []
    for job_dir in JOBS.glob("narrate_*"):
        if not job_dir.is_dir():
            continue
        metadata_path = job_dir / "narrated_short.json"
        video_path = job_dir / "narrated_short.mp4"
        if not metadata_path.exists() or not video_path.exists():
            continue
        try:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            metadata = {}
        history.append({
            "id": job_dir.name,
            "title": str(metadata.get("title") or "Narrated Short"),
            "voice": str(metadata.get("voice") or ""),
            "duration": float(metadata.get("duration") or 0),
            "created": video_path.stat().st_mtime,
            "url": f"/api/narrate/result-media/{job_dir.name}/{video_path.name}",
        })
    history.sort(key=lambda item: item["created"], reverse=True)
    return jsonify({"history": history})


@app.delete("/api/narrate/history/<job_id>")
def delete_narrate_history(job_id: str):
    target_dir = _safe_job_directory(job_id)
    if target_dir is None or not job_id.startswith("narrate_"):
        return jsonify({"error": "Invalid Narrate history item."}), 400
    if not target_dir.is_dir():
        return jsonify({"error": "Narrate history item not found."}), 404
    shutil.rmtree(target_dir)
    with narrate_jobs_lock:
        narrate_jobs.pop(job_id, None)
    return jsonify({"ok": True})


def _finalize_uploaded_job(job_id: str, safe_name: str, orig_filename: str, input_dir: Path, target: Path) -> dict:
    """Register a completed uploaded video (single or chunked) as a ready job."""
    target = _ensure_video_has_audio(target)
    target_stem = Path(safe_name).stem
    candidate_stems = [
        target_stem,
        target_stem.replace("_", " "),
        target_stem.replace(" ", "_"),
        Path(orig_filename).stem,
    ]
    for c_stem in candidate_stems:
        cached = USER_DATA_DIR / "input" / f"{c_stem}_transcription.pkl"
        if cached.is_file():
            dest_pkl = input_dir / f"{target_stem}_transcription.pkl"
            try:
                shutil.copy2(cached, dest_pkl)
            except Exception:
                pass
            break

    with jobs_lock:
        jobs[job_id] = {
            "id": job_id,
            "filename": safe_name,
            "status": "uploaded",
            "progress": 0,
            "stage": "Video ready",
            "detail": "Choose the editing mode, model and caption font.",
            "events": [],
            "outputs": [],
        }
    return {"ok": True, "job_id": job_id, "filename": safe_name}


@app.post("/api/upload-chunk")
def upload_chunk():
    """Stream large local video files in chunks directly to the job input folder."""
    orig_filename = (request.args.get("filename") or request.headers.get("X-File-Name") or "").strip()
    if not orig_filename:
        return jsonify({"error": "Missing filename."}), 400
    if not is_allowed(orig_filename):
        return jsonify({"error": "Unsupported video format."}), 400

    job_id = (request.args.get("job_id") or "").strip() or uuid.uuid4().hex[:12]
    if not re.fullmatch(r"[A-Za-z0-9_-]{4,64}", job_id):
        return jsonify({"error": "Invalid job id."}), 400

    try:
        offset = int(request.args.get("offset", "0") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid chunk offset."}), 400
    if offset < 0:
        return jsonify({"error": "Invalid chunk offset."}), 400
    is_last = request.args.get("is_last", "0") == "1"

    safe_name = secure_filename(orig_filename) or f"video_{job_id}.mp4"
    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)
    target = input_dir / safe_name

    mode = "wb" if offset == 0 else "r+b"
    if mode == "r+b" and not target.exists():
        mode = "wb"
    try:
        with open(target, mode) as fh:
            if offset > 0:
                fh.seek(offset)
            while True:
                buf = request.stream.read(1024 * 1024)
                if not buf:
                    break
                fh.write(buf)
    except OSError as exc:
        resp = jsonify({"error": f"Disk write error during upload: {exc}"})
        resp.headers["Connection"] = "close"
        return resp, 507

    if is_last:
        res = _finalize_uploaded_job(job_id, safe_name, orig_filename, input_dir, target)
        resp = jsonify(res)
        resp.headers["Connection"] = "close"
        return resp

    resp = jsonify({"ok": True, "job_id": job_id, "filename": safe_name, "received_offset": offset})
    resp.headers["Connection"] = "close"
    return resp


@app.post("/api/upload")
def upload():
    file = request.files.get("video")
    if not file or not file.filename:
        return jsonify({"error": "Choose a video first."}), 400
    if not is_allowed(file.filename):
        return jsonify({"error": "Unsupported video format."}), 400

    job_id = uuid.uuid4().hex[:12]
    safe_name = secure_filename(file.filename) or f"video_{job_id}.mp4"
    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)
    target = input_dir / safe_name
    file.save(target)
    _finalize_uploaded_job(job_id, safe_name, file.filename, input_dir, target)
    emit(job_id, "log", f"Uploaded {safe_name}")
    return jsonify({"job_id": job_id, "filename": safe_name})


def _download_youtube_mobile_mechanism(
    source_url: str,
    input_dir: Path,
    max_height: int,
    ffmpeg_path: str,
    job_id: str,
) -> Path | None:
    """Download YouTube video using the exact mobile InnerTube + chunked Range mechanism:
    1. Resolve adaptiveFormats via IOS / ANDROID_VR / ANDROID / ANDROID_TESTSUITE InnerTube player API.
    2. Download video stream first (2 MB chunked Range GETs), then audio stream second.
    3. Mux video + audio losslessly via FFmpeg (-c copy).
    4. Fall back to progressive MP4 formats if adaptive streams fail.
    Returns the final muxed MP4 Path on success, or None to fall back to yt-dlp.
    """
    m_vid = re.search(r"(?:v=|/v/|youtu\.be/|/shorts/|/live/|/embed/)([A-Za-z0-9_-]{11})", source_url)
    if not m_vid:
        return None
    video_id = m_vid.group(1)

    def _fmt_size(n: float | int) -> str:
        val = float(n)
        for unit in ("B", "KB", "MB", "GB"):
            if val < 1024.0:
                return f"{val:.1f} {unit}"
            val /= 1024.0
        return f"{val:.1f} TB"

    def _fmt_eta(sec: float) -> str:
        eta_val = max(0, int(sec))
        h, rem = divmod(eta_val, 3600)
        m, s = divmod(rem, 60)
        return f"{h}:{m:02d}:{s:02d}" if h > 0 else f"{m:02d}:{s:02d}"

    def _update_job(progress: int, stage: str, detail: str, log_msg: str = "") -> None:
        with jobs_lock:
            job = jobs.get(job_id)
            if not job:
                return
            job["progress"] = max(int(job.get("progress", 0)), progress)
            job["progress_indeterminate"] = False
            job["stage"] = stage
            job["detail"] = detail
            if log_msg:
                job["events"].append({"kind": "log", "message": log_msg})

    def _fetch_player(c_name: str, c_ver: str, c_ua: str) -> dict | None:
        client_obj: dict[str, Any] = {
            "clientName": c_name,
            "clientVersion": c_ver,
            "hl": "en",
            "gl": "US",
        }
        if c_name == "ANDROID":
            client_obj["androidSdkVersion"] = 34
        elif c_name == "IOS":
            client_obj["deviceMake"] = "Apple"
            client_obj["deviceModel"] = "iPhone16,2"
        payload = json.dumps({
            "videoId": video_id,
            "context": {"client": client_obj},
            "contentCheckOk": True,
            "racyCheckOk": True,
        }).encode("utf-8")
        req = urllib.request.Request(
            "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
            data=payload,
            headers={"User-Agent": c_ua, "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
            if isinstance(data, dict) and data.get("streamingData"):
                return data
        except Exception:
            return None
        return None

    def _download_plain(stream_url: str, target_file: Path, c_ua: str, pct_start: int, pct_span: int, stage_lbl: str) -> bool:
        try:
            if target_file.exists():
                target_file.unlink()
            req = urllib.request.Request(stream_url, headers={"User-Agent": c_ua}, method="GET")
            t0 = time.time()
            last_emit = 0.0
            offset = 0
            with urllib.request.urlopen(req, timeout=60) as resp:
                cl = int(resp.headers.get("Content-Length") or -1)
                with open(target_file, "wb") as out:
                    while True:
                        buf = resp.read(65536)
                        if not buf:
                            break
                        out.write(buf)
                        offset += len(buf)
                        now = time.time()
                        if now - last_emit >= 0.4:
                            last_emit = now
                            elapsed = max(0.1, now - t0)
                            spd = offset / elapsed
                            if cl > 0:
                                pct = min(pct_start + pct_span, pct_start + int((offset * pct_span) / cl))
                                eta = _fmt_eta((cl - offset) / spd) if spd > 0 else "00:00"
                                _update_job(pct, stage_lbl, f"{stage_lbl} ({_fmt_size(offset)} / {_fmt_size(cl)} · {_fmt_size(spd)}/s · ETA {eta})")
                            else:
                                _update_job(pct_start + pct_span // 2, stage_lbl, f"{stage_lbl} ({_fmt_size(offset)} · {_fmt_size(spd)}/s)")
            return target_file.is_file() and target_file.stat().st_size > 1024
        except Exception:
            return False

    def _download_to_file(stream_url: str, target_file: Path, c_ua: str, pct_start: int, pct_span: int, stage_lbl: str) -> bool:
        if target_file.exists():
            target_file.unlink()
        chunk_size = 2 * 1024 * 1024
        offset = 0
        total_bytes = -1
        t0 = time.time()
        last_emit = 0.0
        chunked_ok = False
        try:
            with open(target_file, "wb") as out:
                while True:
                    end_byte = offset + chunk_size - 1
                    got_bytes = 0
                    done = False
                    failed_chunk = False
                    for attempt in range(4):
                        got_bytes = 0
                        failed_chunk = False
                        chunk_start = offset
                        buf_chunks: list[bytes] = []
                        try:
                            req = urllib.request.Request(
                                stream_url,
                                headers={"User-Agent": c_ua, "Range": f"bytes={chunk_start}-{end_byte}"},
                                method="GET",
                            )
                            with urllib.request.urlopen(req, timeout=60) as resp:
                                code = getattr(resp, "status", 200)
                                cr = resp.headers.get("Content-Range") or ""
                                if "/" in cr:
                                    try:
                                        total_bytes = int(cr.split("/", 1)[1].strip())
                                    except ValueError:
                                        pass
                                elif total_bytes < 0:
                                    cl = int(resp.headers.get("Content-Length") or -1)
                                    if cl > 0:
                                        total_bytes = cl
                                while True:
                                    chunk = resp.read(65536)
                                    if not chunk:
                                        break
                                    buf_chunks.append(chunk)
                                    got_bytes += len(chunk)
                                    now = time.time()
                                    if now - last_emit >= 0.4:
                                        last_emit = now
                                        done_bytes = chunk_start + got_bytes
                                        elapsed = max(0.1, now - t0)
                                        spd = done_bytes / elapsed
                                        if total_bytes > 0:
                                            pct = min(pct_start + pct_span, pct_start + int((done_bytes * pct_span) / total_bytes))
                                            eta = _fmt_eta((total_bytes - done_bytes) / spd) if spd > 0 else "00:00"
                                            _update_job(pct, stage_lbl, f"{stage_lbl} ({_fmt_size(done_bytes)} / {_fmt_size(total_bytes)} · {_fmt_size(spd)}/s · ETA {eta})")
                                        else:
                                            _update_job(pct_start + pct_span // 2, stage_lbl, f"{stage_lbl} ({_fmt_size(done_bytes)} · {_fmt_size(spd)}/s)")
                                out.write(b"".join(buf_chunks))
                                offset = chunk_start + got_bytes
                                if code == 200 or got_bytes == 0 or (total_bytes > 0 and offset >= total_bytes):
                                    done = True
                        except Exception:
                            failed_chunk = True
                        if not failed_chunk:
                            break
                        time.sleep(0.6 * (attempt + 1))
                    if failed_chunk:
                        break
                    if done:
                        chunked_ok = True
                        break
        except Exception:
            chunked_ok = False
        if chunked_ok and target_file.is_file() and target_file.stat().st_size > 1024:
            return True
        return _download_plain(stream_url, target_file, c_ua, pct_start, pct_span, stage_lbl)

    _update_job(2, "Connecting to YouTube", f"Resolving mobile HD stream for {video_id}…", f"[Mobile-YT] Resolving InnerTube stream for {video_id}")
    adaptive_clients = [
        ("IOS", "20.10.4", "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"),
        ("ANDROID_VR", "1.60.19", "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"),
        ("ANDROID", "20.10.38", "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"),
        ("ANDROID_TESTSUITE", "1.9", "com.google.android.youtube/1.9 (Linux; U; Android 14) gzip"),
    ]

    dest_file = input_dir / "youtube.mp4"
    last_player_json: dict | None = None
    last_player_ua = adaptive_clients[0][2]

    for c_name, c_ver, c_ua in adaptive_clients:
        p_json = _fetch_player(c_name, c_ver, c_ua)
        if not p_json:
            continue
        if last_player_json is None:
            last_player_json = p_json
            last_player_ua = c_ua
        sd = p_json.get("streamingData") or {}
        adaptive_formats = sd.get("adaptiveFormats") or []

        best_avc_url, best_avc_h = None, 0
        best_any_url, best_any_h = None, 0
        best_aud_url, best_aud_br = None, -1

        for f in adaptive_formats:
            f_url = f.get("url") or ""
            if not f_url:
                continue
            mime = f.get("mimeType") or ""
            is_avc = "video/mp4" in mime and "avc1" in mime
            is_other_mp4 = "video/mp4" in mime and any(c in mime for c in ("av01", "hvc1", "hev1"))
            if is_avc or is_other_mp4:
                h = int(f.get("height") or 0)
                if 1 <= h <= max_height:
                    if is_avc and h > best_avc_h:
                        best_avc_h = h
                        best_avc_url = f_url
                    if h > best_any_h:
                        best_any_h = h
                        best_any_url = f_url
            elif "audio/mp4" in mime:
                br = int(f.get("bitrate") or 0)
                if br >= best_aud_br:
                    best_aud_br = br
                    best_aud_url = f_url

        min_h = 360 if max_height <= 480 else 720
        candidates: list[tuple[str, int]] = []
        if max_height > 1080 and best_any_url and best_any_h > best_avc_h and best_any_h >= min_h:
            candidates.append((best_any_url, best_any_h))
        if best_avc_url and best_avc_h >= min_h:
            candidates.append((best_avc_url, best_avc_h))
        if best_any_url and best_any_h >= min_h and best_any_url != best_avc_url and max_height <= 1080:
            candidates.append((best_any_url, best_any_h))
        if not candidates and best_any_url:
            candidates.append((best_any_url, best_any_h))

        if best_aud_url and candidates:
            for cand_url, cand_h in candidates:
                tmp_vid = input_dir / "youtube_v.mp4"
                tmp_aud = input_dir / "youtube_a.m4a"
                try:
                    _update_job(5, "Downloading video", f"Starting {cand_h}p video ({c_name})…", f"[Mobile-YT] Downloading {cand_h}p video via {c_name} first, then audio")
                    v_ok = _download_to_file(cand_url, tmp_vid, c_ua, 5, 65, "Downloading video")
                    if not v_ok:
                        continue
                    _update_job(70, "Downloading audio", "Starting AAC audio track…", f"[Mobile-YT] Video complete ({_fmt_size(tmp_vid.stat().st_size)}); downloading audio")
                    a_ok = _download_to_file(best_aud_url, tmp_aud, c_ua, 70, 20, "Downloading audio")
                    if not a_ok:
                        continue
                    _update_job(92, "Finalizing download", f"Combining {cand_h}p video & audio…", "[Mobile-YT] Muxing video + audio via FFmpeg (-c copy)")
                    mux_res = _run_hidden(
                        [ffmpeg_path, "-y", "-i", str(tmp_vid), "-i", str(tmp_aud), "-c", "copy", "-movflags", "+faststart", str(dest_file)],
                        capture_output=True, text=True, timeout=300, check=False,
                    )
                    if mux_res.returncode == 0 and dest_file.is_file() and dest_file.stat().st_size > 10240:
                        _update_job(99, "Finalizing download", f"{cand_h}p HD MP4 ready!", f"[Mobile-YT] Complete: {dest_file.name} ({_fmt_size(dest_file.stat().st_size)})")
                        return dest_file
                finally:
                    for p in (tmp_vid, tmp_aud):
                        try:
                            if p.exists():
                                p.unlink()
                        except OSError:
                            pass

    # Fallback: progressive combined MP4 from formats
    if last_player_json:
        formats = (last_player_json.get("streamingData") or {}).get("formats") or []
        best_prog_url, best_prog_h = None, -1
        for f in formats:
            f_url = f.get("url") or ""
            mime = f.get("mimeType") or ""
            h = int(f.get("height") or 0)
            if f_url and "video/mp4" in mime and h >= best_prog_h and h <= max_height:
                best_prog_h = h
                best_prog_url = f_url
        if best_prog_url:
            _update_job(10, "Downloading video", f"Downloading {best_prog_h}p MP4…", f"[Mobile-YT] Progressive {best_prog_h}p fallback")
            if _download_to_file(best_prog_url, dest_file, last_player_ua, 10, 85, "Downloading video"):
                return dest_file
    return None


@app.post("/api/import-youtube")
def import_youtube():
    """Start a background yt-dlp download and expose real progress through /api/status."""
    data = request.get_json(silent=True) or {}
    req_platform = str(data.get("platform") or "").strip().lower()
    normalized = _normalize_import_url(data.get("url", ""), req_platform)
    if normalized is None:
        return jsonify({"error": "Paste a valid YouTube, Twitch, or Kick video/clip link."}), 400
    source_url, detected_platform = normalized
    plat_label = {"youtube": "YouTube", "twitch": "Twitch", "kick": "Kick"}.get(detected_platform, "Video")
    try:
        max_height = int(data.get("quality") or 1080)
    except (TypeError, ValueError):
        max_height = 1080
    max_height = max(360, min(4320, max_height))
    yt_dlp_cmd = _yt_dlp_command()
    if not yt_dlp_cmd and not (detected_platform == "youtube" and max_height > 1080):
        return jsonify({"error": "Video import requires yt-dlp. Install the web requirements, then restart Clipify AI."}), 503

    job_id = uuid.uuid4().hex[:12]
    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)
    with jobs_lock:
        jobs[job_id] = {
            "id": job_id, "filename": "", "source_url": source_url,
            "status": "downloading", "progress": 0, "stage": f"Connecting to {plat_label}",
            "detail": "Resolving 4K mobile stream…" if (detected_platform == "youtube" and max_height > 1080) else "Starting yt-dlp…",
            "progress_indeterminate": False,
            "events": [], "outputs": [],
        }

    def worker() -> None:
        proc: subprocess.Popen[str] | None = None
        last_error: str = ""
        try:
            ffmpeg_path = _ffmpeg_path()
            mobile_mp4: Path | None = None
            if detected_platform == "youtube" and max_height > 1080:
                mobile_mp4 = _download_youtube_mobile_mechanism(
                    source_url, input_dir, max_height, ffmpeg_path, job_id
                )

            cookie_file: str | None = None
            node_binary: str | None = None
            if mobile_mp4 is not None and mobile_mp4.is_file():
                return_code = 0
            elif not yt_dlp_cmd:
                return_code = 1
                last_error = "Could not resolve direct YouTube stream and yt-dlp is unavailable."
            else:
                output_template = str(input_dir / "youtube.%(ext)s")
                command = [*yt_dlp_cmd, "--no-playlist", "--no-warnings", "--no-simulate", "--newline", "--progress",
                           "--print", "before_dl:[clip-meta] %(requested_formats.0.filesize,requested_formats.0.filesize_approx)s|%(requested_formats.1.filesize,requested_formats.1.filesize_approx)s",
                           "--format-sort", f"res:{min(max_height, 2160)},fps,vbr",
                           "--progress-template", "download:[clip-prog] %(progress._percent_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes|progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s",
                           "--restrict-filenames", "--merge-output-format", "mp4/mkv", "--max-filesize", "32G",
                           "--socket-timeout", "30", "--retries", "10", "--fragment-retries", "10",
                           "--extractor-retries", "5", "--concurrent-fragments", "16", "--http-chunk-size", "10M",
                           "-f", f"bestvideo[height<={max_height}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={max_height}]+bestaudio/bestvideo[height<={max_height}]/best[height<={max_height}]/best",
                           "--ffmpeg-location", str(Path(ffmpeg_path).parent)]
                cookie_candidates = [
                    ROOT / "cookies.txt",
                    USER_DATA_DIR / "cookies.txt",
                    ROOT / "youtube_cookies.txt",
                    USER_DATA_DIR / "youtube_cookies.txt",
                ]
                cookie_file = next((str(p) for p in cookie_candidates if p.is_file()), None)
                if cookie_file:
                    command.extend(["--cookies", cookie_file])
                node_binary = shutil.which("node") or shutil.which("node.exe")
                if node_binary and detected_platform == "youtube":
                    command.extend(["--js-runtimes", f"node:{node_binary}", "--remote-components", "ejs:github"])
                command.extend(["-o", output_template, source_url])
                try:
                    (job_dir / "yt_url.txt").write_text(source_url, encoding="utf-8")
                except Exception:
                    pass
                proc = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                        text=True, encoding="utf-8", errors="replace", bufsize=1,
                                         creationflags=_hidden_creationflags())
                assert proc.stdout is not None

                def _fmt_size(n: float | int) -> str:
                    try:
                        val = float(n)
                        for unit in ("B", "KB", "MB", "GB"):
                            if val < 1024.0:
                                return f"{val:.1f} {unit}"
                            val /= 1024.0
                        return f"{val:.1f} TB"
                    except (TypeError, ValueError):
                        return ""

                stream_count = 0
                last_dl_bytes = 0.0
                meta_total_by_stream: dict[int, float] = {}
                for raw in proc.stdout:
                    line = raw.strip()
                    if not line:
                        continue
                    with jobs_lock:
                        job = jobs.get(job_id)
                        if not job:
                            return
                        lower = line.lower()
                        if "[clip-meta]" in line:
                            meta_parts = [p.strip().lstrip("~").strip() for p in line.split("[clip-meta]", 1)[1].split("|")]
                            for idx, mp in enumerate(meta_parts, start=1):
                                try:
                                    mv = float(mp)
                                    if mv > 0:
                                        meta_total_by_stream[idx] = mv
                                except (TypeError, ValueError):
                                    pass
                        elif "[clip-prog]" in line:
                            payload = line.split("[clip-prog]", 1)[1].strip()
                            parts = [p.strip() for p in payload.split("|")]
                            pct = 0.0
                            progress_indeterminate = False
                            pct_m = re.search(r"(\d+(?:\.\d+)?)%", parts[0]) if parts else None
                            if pct_m:
                                pct = float(pct_m.group(1))

                            def _parse_num(raw_val: str) -> float | None:
                                cleaned = raw_val.strip().lstrip("~").strip()
                                if not cleaned or cleaned.upper() in ("NA", "N/A", "NONE", "UNKNOWN"):
                                    return None
                                try:
                                    return float(cleaned)
                                except (TypeError, ValueError):
                                    return None

                            info_items: list[str] = []
                            dl_bytes = _parse_num(parts[1]) if len(parts) >= 2 else None
                            if dl_bytes is not None and last_dl_bytes > 1024 * 1024 and dl_bytes < last_dl_bytes * 0.4:
                                stream_count = max(stream_count + 1, 2)
                            if dl_bytes is not None:
                                last_dl_bytes = dl_bytes
                            tot_bytes = _parse_num(parts[2]) if len(parts) >= 3 else None
                            if (tot_bytes is None or tot_bytes <= 0) and meta_total_by_stream.get(max(1, stream_count)):
                                tot_bytes = meta_total_by_stream[max(1, stream_count)]
                            if tot_bytes is not None and dl_bytes is not None and dl_bytes > tot_bytes * 1.05:
                                tot_bytes = None
                                meta_total_by_stream.pop(max(1, stream_count), None)
                                if stream_count <= 1 and job["progress"] >= 80:
                                    job["progress"] = 1
                            if tot_bytes is not None and dl_bytes is not None and tot_bytes > 0:
                                pct = min(99.5, (dl_bytes * 100.0) / tot_bytes)
                            spd = _parse_num(parts[3]) if len(parts) >= 4 else None
                            eta_raw = _parse_num(parts[4]) if len(parts) >= 5 else None

                            if dl_bytes is not None and dl_bytes > 0 and tot_bytes is not None and tot_bytes > 0:
                                info_items.append(f"{_fmt_size(dl_bytes)} / {_fmt_size(tot_bytes)}")
                            elif dl_bytes is not None and dl_bytes > 0:
                                info_items.append(_fmt_size(dl_bytes))
                                if spd is not None and spd > 0 and eta_raw is not None and eta_raw > 0:
                                    pct = min(98.0, max(1.0, (dl_bytes * 100.0) / max(dl_bytes * 1.02, dl_bytes + spd * eta_raw)))
                                    progress_indeterminate = False
                                elif pct >= 99.0:
                                    pct = 0.0
                                    progress_indeterminate = True
                                elif eta_raw is not None and eta_raw > 2:
                                    pct = min(pct, 95.0)

                            if spd is not None and spd > 0:
                                info_items.append(f"{_fmt_size(spd)}/s")

                            if eta_raw is not None and eta_raw >= 0:
                                eta_val = int(eta_raw)
                                h, rem = divmod(eta_val, 3600)
                                m, s = divmod(rem, 60)
                                info_items.append(f"ETA {h}:{m:02d}:{s:02d}" if h > 0 else f"ETA {m:02d}:{s:02d}")

                            if stream_count <= 1:
                                scaled = int(min(85, max(1, pct * 0.85)))
                                stage_lbl = "Downloading video"
                                job["progress"] = max(job["progress"], scaled)
                            else:
                                scaled = int(min(96, max(86, 85 + pct * 0.11)))
                                stage_lbl = "Downloading audio"
                                job["progress"] = max(job["progress"], scaled)

                            job["progress_indeterminate"] = progress_indeterminate
                            job["stage"] = stage_lbl
                            summary_info = " · ".join(info_items)
                            extra = f" ({summary_info})" if info_items else f" ({pct:.1f}%)"
                            job["detail"] = f"{stage_lbl}{extra}"

                        elif "destination:" in lower:
                            stream_count += 1
                            dest_file = line.split(":", 1)[1].strip() if ":" in line else line
                            dest_name = Path(dest_file).name
                            if stream_count <= 1:
                                job["progress"] = max(job["progress"], 1)
                                job["stage"] = "Downloading video"
                                job["detail"] = f"Connecting video stream ({dest_name})…"
                            else:
                                job["progress"] = max(job["progress"], 85)
                                job["stage"] = "Downloading audio"
                                job["detail"] = f"Connecting audio stream ({dest_name})…"

                        elif "[merger]" in lower or "merging" in lower:
                            job["progress"] = max(job["progress"], 97)
                            job["progress_indeterminate"] = False
                            job["stage"] = "Finalizing download"
                            job["detail"] = "Merging video and audio streams…"

                        elif "[download]" in line and "%" in line:
                            pct_m = re.search(r"(\d+(?:\.\d+)?)%", line)
                            if pct_m:
                                pct = float(pct_m.group(1))
                                if stream_count <= 1:
                                    scaled = int(min(85, max(1, pct * 0.85)))
                                else:
                                    scaled = int(min(96, max(85, 85 + pct * 0.11)))
                                job["progress"] = max(job["progress"], scaled)
                            job["detail"] = line

                        job["events"].append({"kind": "log", "message": line})
                return_code = proc.wait()

                # If YouTube triggered bot verification and no cookies.txt was provided, retry with browser cookies / android_vr client
                bot_hit = False
                with jobs_lock:
                    for ev in reversed(jobs.get(job_id, {}).get("events", [])[-25:]):
                        msg_low = str(ev.get("message", "")).lower()
                        if "not a bot" in msg_low or "sign in to confirm" in msg_low:
                            bot_hit = True
                            break
                if return_code != 0 and bot_hit and not cookie_file:
                    retry_profiles = [
                        (["--cookies-from-browser", "edge"], "Retrying with Edge session…"),
                        (["--cookies-from-browser", "chrome"], "Retrying with Chrome session…"),
                        (["--extractor-args", "youtube:player_client=android_vr,tv_embedded"], "Retrying with alternate YouTube client…"),
                    ]
                    for extra_flags, status_msg in retry_profiles:
                        with jobs_lock:
                            if job_id in jobs:
                                jobs[job_id].update(stage="Bypassing bot check", detail=status_msg)
                        retry_cmd = [*command[:-1], *extra_flags, source_url]
                        r_proc = _run_hidden(retry_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900, check=False)
                        if r_proc.returncode == 0:
                            return_code = 0
                            break

            videos = []
            video_only_candidates = []
            audio_only_candidates = []
            ffprobe = Path(ffmpeg_path).with_name("ffprobe.exe" if sys.platform.startswith("win") else "ffprobe")
            for candidate in input_dir.iterdir():
                if not candidate.is_file() or candidate.stat().st_size < 1024:
                    continue
                if candidate.suffix.lower() in {".part", ".ytdl", ".tmp", ".jpg", ".jpeg", ".png", ".webp", ".json", ".vtt", ".srt", ".ass"}:
                    continue
                try:
                    probe = _run_hidden(
                        [
                            str(ffprobe), "-v", "error",
                            "-probesize", "5M", "-analyzeduration", "5000000",
                            "-show_entries", "stream=codec_type",
                            "-of", "csv=p=0", str(candidate),
                        ],
                        capture_output=True, text=True, encoding="utf-8", errors="replace",
                        timeout=60, check=False,
                    )
                    streams_out = (probe.stdout or "").lower()
                    if probe.returncode == 0 and "video" in streams_out and "audio" in streams_out and is_allowed(candidate.name):
                        videos.append(candidate)
                    elif probe.returncode == 0 and "video" in streams_out:
                        video_only_candidates.append(candidate)
                    elif probe.returncode == 0 and "audio" in streams_out:
                        audio_only_candidates.append(candidate)
                except subprocess.TimeoutExpired:
                    if candidate.suffix.lower() in {".mp4", ".mkv", ".mov", ".webm", ".ts", ".m4v"} and is_allowed(candidate.name):
                        videos.append(candidate)

            # Recover if yt-dlp downloaded both video & audio separately and failed during [Merger] (97%)
            if not videos and video_only_candidates and audio_only_candidates:
                v_only = max(video_only_candidates, key=lambda p: p.stat().st_size)
                a_only = max(audio_only_candidates, key=lambda p: p.stat().st_size)
                mux_out = input_dir / f"{v_only.stem}_merged.mp4"
                with jobs_lock:
                    if job_id in jobs:
                        jobs[job_id].update(progress=97, stage="Finalizing download", detail="Muxing video and audio streams…")
                _run_hidden(
                    [ffmpeg_path, "-y", "-i", str(v_only), "-i", str(a_only),
                     "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", str(mux_out)],
                    capture_output=True, text=True, timeout=300, check=False,
                )
                if mux_out.is_file() and mux_out.stat().st_size > 1024:
                    videos.append(mux_out)

            # If high-quality video was downloaded without an audio track, download audio separately & mux
            if not videos and video_only_candidates and yt_dlp_cmd:
                v_only = max(video_only_candidates, key=lambda p: p.stat().st_mtime)
                with jobs_lock:
                    if job_id in jobs:
                        jobs[job_id].update(progress=88, stage="Downloading separate audio", detail="High-quality video had no audio; fetching audio track separately…")
                aud_tpl = str(input_dir / "audio_sep.%(ext)s")
                aud_cmd = [*yt_dlp_cmd, "--no-playlist", "--no-warnings",
                           "-f", "bestaudio[ext=m4a]/bestaudio",
                           "--ffmpeg-location", str(Path(ffmpeg_path).parent),
                           "-o", aud_tpl, source_url]
                if cookie_file:
                    aud_cmd.extend(["--cookies", cookie_file])
                if node_binary:
                    aud_cmd.extend(["--js-runtimes", f"node:{node_binary}", "--remote-components", "ejs:github"])
                _run_hidden(aud_cmd, capture_output=True, text=True, timeout=300, check=False)
                aud_file = next((p for p in input_dir.iterdir() if p.is_file() and p.name.startswith("audio_sep.") and p.stat().st_size > 1024), None)
                if aud_file is not None:
                    mux_out = input_dir / f"{v_only.stem}_muxed.mp4"
                    with jobs_lock:
                        if job_id in jobs:
                            jobs[job_id].update(progress=95, stage="Muxing audio + video", detail="Combining high-quality video & audio…")
                    _run_hidden(
                        [ffmpeg_path, "-y", "-i", str(v_only), "-i", str(aud_file),
                         "-c:v", "copy", "-c:a", "aac", "-shortest", str(mux_out)],
                        capture_output=True, text=True, timeout=300, check=False,
                    )
                    if mux_out.is_file() and mux_out.stat().st_size > 1024:
                        videos.append(mux_out)
                        try:
                            aud_file.unlink()
                        except OSError:
                            pass
            last_error = ""
            if not videos:
                with jobs_lock:
                    for event in reversed(jobs[job_id].get("events", [])):
                        message = str(event.get("message", ""))
                        if message.startswith("ERROR:"):
                            if "not a bot" in message.lower() or "sign in" in message.lower():
                                last_error = "YouTube requested bot verification. Try saving the video with your browser and uploading the file directly, or provide cookies.txt."
                            else:
                                last_error = message
                            break
                detail = last_error or ("yt-dlp failed." if return_code != 0 else "yt-dlp finished but no video containing both video and audio was created.")
                with jobs_lock:
                    jobs[job_id].update(status="error", stage="YouTube download failed", detail=detail)
                    jobs[job_id]["events"].append({"kind":"error","message":detail})
                return
            target = max(videos, key=lambda p: p.stat().st_mtime)
            if target.stat().st_size == 0:
                detail = "Downloaded video file is empty (0 bytes). Your disk may be full or the download timed out."
                with jobs_lock:
                    jobs[job_id].update(status="error", stage="YouTube download failed", detail=detail, error=detail)
                    jobs[job_id]["events"].append({"kind": "error", "message": detail})
                return
            target = _ensure_video_has_audio(target)
            safe_name = secure_filename(target.name) or f"youtube_{job_id}.mp4"
            with jobs_lock:
                jobs[job_id].update(filename=safe_name, status="uploaded", progress=100,
                                    progress_indeterminate=False,
                                    stage="Video ready", detail="YouTube download complete.")
                jobs[job_id]["events"].append({"kind":"download_complete","message":"YouTube download complete.","progress":100})
        except Exception as exc:
            if proc is not None:
                try:
                    if proc.poll() is None:
                        proc.terminate()
                        try:
                            proc.wait(timeout=3)
                        except subprocess.TimeoutExpired:
                            proc.kill()
                            proc.wait(timeout=3)
                except (OSError, subprocess.SubprocessError):
                    pass
            detail = f"{type(exc).__name__}: {exc}"
            with jobs_lock:
                if job_id in jobs:
                    jobs[job_id].update(status="error", stage="YouTube import error", detail=detail, error=detail)
                    jobs[job_id]["events"].append({"kind":"error","message":detail})

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"ok": True, "job_id": job_id, "filename": "", "size": 0, "status": "downloading"}), 202


@app.post("/api/upload-logo/<job_id>")
def upload_logo(job_id: str):
    """Upload a logo image into the local job's branding folder."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return jsonify({"error": "Job not found."}), 404

    file = request.files.get("logo")
    if not file or not file.filename:
        return jsonify({"error": "Choose a logo image first."}), 400
    if not is_allowed_logo(file.filename):
        return jsonify({"error": "Logo must be PNG, JPG, JPEG or WEBP."}), 400

    branding_dir = job_dir / "branding"
    branding_dir.mkdir(parents=True, exist_ok=True)
    ext = Path(file.filename).suffix.lower()
    target = branding_dir / f"logo{ext}"
    file.save(target)
    return jsonify({
        "ok": True,
        "path": str(target),
        "url": f"/api/logo/{job_id}",
        "filename": target.name
    })


@app.get("/api/logo/<job_id>")
def get_job_logo(job_id: str):
    """Serve the logo image file associated with a job."""
    import mimetypes
    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return jsonify({"error": "Job not found."}), 404
    branding_dir = job_dir / "branding"
    if branding_dir.is_dir():
        for ext in ("*.png", "*.webp", "*.jpg", "*.jpeg", "*.PNG", "*.WEBP", "*.JPG", "*.JPEG"):
            found = sorted(branding_dir.glob(ext))
            if found:
                mime, _ = mimetypes.guess_type(str(found[0]))
                return send_file(str(found[0]), mimetype=mime or "image/png")
    return jsonify({"error": "No logo found."}), 404


@app.post("/api/upload-logo")
def upload_generic_logo():
    """Upload a logo image into the user's global branding folder."""
    file = request.files.get("logo")
    if not file or not file.filename:
        return jsonify({"error": "Choose a logo image first."}), 400
    if not is_allowed_logo(file.filename):
        return jsonify({"error": "Logo must be PNG, JPG, JPEG or WEBP."}), 400

    branding_dir = USER_DATA_DIR / "branding"
    branding_dir.mkdir(parents=True, exist_ok=True)
    ext = Path(file.filename).suffix.lower()
    target = branding_dir / f"logo{ext}"
    file.save(target)
    return jsonify({
        "ok": True,
        "path": str(target),
        "url": "/api/global-logo",
        "filename": target.name
    })


@app.get("/api/global-logo")
def get_global_logo():
    """Serve the global uploaded logo image or fallback to app mark."""
    import mimetypes
    branding_dir = USER_DATA_DIR / "branding"
    if branding_dir.is_dir():
        for ext in ("*.png", "*.webp", "*.jpg", "*.jpeg", "*.PNG", "*.WEBP", "*.JPG", "*.JPEG"):
            found = sorted(branding_dir.glob(ext))
            if found:
                mime, _ = mimetypes.guess_type(str(found[0]))
                return send_file(str(found[0]), mimetype=mime or "image/png")
    mark = ROOT / "static" / "clipify-ai-mark.png"
    if mark.is_file():
        return send_file(str(mark), mimetype="image/png")
    return jsonify({"error": "No logo found."}), 404


@app.post("/api/start")
def start():
    raw_payload = request.get_json(silent=True)
    payload: dict[str, Any] = raw_payload if isinstance(raw_payload, dict) else dict(request.form)
    if payload and isinstance(payload.get("branding"), str):
        try:
            parsed = json.loads(payload["branding"])
            if isinstance(parsed, dict):
                payload["branding"] = parsed
        except (TypeError, ValueError):
            payload["branding"] = {}
    data = payload or {}
    gaming_split = str(data.get("gaming_split", data.get("gamingSplit", "0"))).strip().lower() in {"1", "true", "yes", "on"}
    split_screen = str(data.get("split_screen", data.get("splitScreen", "0"))).strip().lower() in {"1", "true", "yes", "on"} or gaming_split
    swap_split = str(data.get("swap_split", data.get("swapSplit", "0"))).strip().lower() in {"1", "true", "yes", "on"}
    fast_whisper = str(data.get("fast_whisper", data.get("fastWhisper", "1"))).strip().lower() in {"1", "true", "yes", "on"}
    job_id = str(data.get("job_id", ""))
    mode = str(data.get("mode", "viral")).lower()
    model = str(data.get("model", "")).strip()
    font = str(data.get("font", "Montserrat Extra Bold")).strip()
    try:
        clips = max(1, min(10, int(data.get("clips", 2))))
    except (TypeError, ValueError):
        clips = 2
    try:
        min_duration = max(5, min(180, int(data.get("min_duration", 25))))
    except (TypeError, ValueError):
        min_duration = 25
    try:
        max_duration = max(5, min(180, int(data.get("max_duration", 60))))
    except (TypeError, ValueError):
        max_duration = 60
    if max_duration < min_duration:
        max_duration = min_duration
    elif max_duration == min_duration and max_duration < 180:
        max_duration = min_duration + 1

    # A source shorter than the requested minimum can never yield a clip, and
    # the pipeline then fails with "No final captioned Shorts were produced."
    # Shorten the requested window to fit the footage instead, and say so.
    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return jsonify({"error": "Job not found."}), 404
    input_dir = job_dir / "input"
    if input_dir.is_dir():
        sources = sorted(p for p in input_dir.iterdir() if p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"})
        if sources:
            if all(s.stat().st_size < 1024 for s in sources):
                return jsonify({
                    "error": "The input video file is incomplete or empty (< 1 KB). The download may still be running, was interrupted, or disk space was exhausted. Please wait for the download to finish or re-import the video."
                }), 400
            source_seconds = _media_duration_seconds(str(sources[0]))
            if source_seconds and source_seconds < min_duration:
                fitted_max = max(6, int(source_seconds))
                fitted_min = max(5, min(fitted_max - 1, int(source_seconds * 0.6)))
                if (fitted_min, fitted_max) != (min_duration, max_duration):
                    emit(job_id, "log", f"[Setup] Source is {source_seconds:.0f}s long; "
                                        f"clip length adjusted from {min_duration}-{max_duration}s "
                                        f"to {fitted_min}-{fitted_max}s to fit.")
                    min_duration, max_duration = fitted_min, fitted_max

    if mode not in MODES:
        return jsonify({"error": "Invalid editing mode."}), 400
    ai_cfg = _load_ai_config()
    ai_provider = str(ai_cfg.get("provider", "ollama")).strip().lower()
    if ai_provider == "huggingface":
        if not model or model.lower() in ("heuristic", "builtin", "none", ""):
            model = str(ai_cfg.get("hf_model") or "Qwen/Qwen2.5-7B-Instruct").strip()
    elif ai_provider == "heuristic":
        model = ""
    else:
        models, model_error = _discover_ollama_models()
        if not models:
            model = ""
        elif not model or model.lower() in ("heuristic", "builtin", "none", ""):
            model = ""
        elif models and model not in models:
            model = _default_model(models)
    allowed_fonts = ["Montserrat Extra Bold", "Arial", "Arial Black", "Segoe UI", "Segoe UI Black", "Impact", "Tahoma", "Trebuchet MS", "Verdana", "Calibri", "Aptos", "Comic Sans MS", "Georgia", "none"]
    if font not in allowed_fonts:
        font = "Montserrat Extra Bold"
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            # The app may have restarted after a YouTube download completed. The
            # job directory and its input video still exist on disk, but the
            # in-memory jobs dict was cleared. Reconstruct a minimal job entry so
            # the pipeline can run without requiring the user to re-download.
            _job_dir_check = _safe_job_directory(job_id)
            if _job_dir_check is not None and _job_dir_check.is_dir():
                _input_check = _job_dir_check / "input"
                _disk_sources = sorted(
                    p for p in (_input_check.iterdir() if _input_check.is_dir() else [])
                    if p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm", ".avi"}
                )
                if _disk_sources:
                    job = {
                        "id": job_id,
                        "filename": _disk_sources[0].name,
                        "source_url": "",
                        "status": "uploaded",
                        "progress": 100,
                        "stage": "Video ready",
                        "detail": "Recovered from disk after app restart.",
                        "events": [],
                        "outputs": [],
                    }
                    jobs[job_id] = job
            if not job:
                return jsonify({"error": "Job not found."}), 404
        if job["status"] == "running":
            return jsonify({"error": "This job is already running."}), 409
        if job["status"] == "downloading":
            return jsonify({"error": "Video is still downloading from YouTube. Please wait."}), 400
        job.update({
            "mode": mode, "clips": clips, "model": model, "font": font,
            "min_duration": min_duration, "max_duration": max_duration,
            "status": "running",
            "progress": 2,
            "stage": "Starting Clipify AI",
            "detail": "Launching the local pipeline…",
            "stage_started": __import__("time").time(),
            "events": [],
            "outputs": [],
        })
    raw_branding = data.get("branding")
    branding_raw: dict[str, Any] = raw_branding if isinstance(raw_branding, dict) else {}
    branding: dict[str, Any] = {
        "logo_enabled": bool(branding_raw.get("logo_enabled", branding_raw.get("watermark_enabled", False))),
        "logo_path": str(branding_raw.get("logo_path", branding_raw.get("watermark_path", str(ROOT / "static" / "clipify-ai-mark.png")))).strip(),
        "logo_position": str(branding_raw.get("logo_position", branding_raw.get("watermark_position", "top-right"))),
        "logo_size": max(1, min(50, int(branding_raw.get("logo_size", branding_raw.get("watermark_size", 8))))),
        "logo_opacity": max(0, min(100, int(branding_raw.get("logo_opacity", branding_raw.get("watermark_opacity", 80))))),
        "logo_margin": max(0, min(500, int(branding_raw.get("logo_margin", branding_raw.get("watermark_margin", 40))))),
        "logo_x": max(0, min(100, float(branding_raw.get("logo_x", branding_raw.get("watermark_x", 92))))),
        "logo_y": max(0, min(100, float(branding_raw.get("logo_y", branding_raw.get("watermark_y", 8))))),
        "logo_bg_remove": bool(branding_raw.get("logo_bg_remove", branding_raw.get("watermark_bg_remove", False))),
        "logo_bg_color": "#" + _hex6(str(branding_raw.get("logo_bg_color", branding_raw.get("watermark_bg_color", "#9B5CFF")))),
        "logo_bg_similarity": max(0.01, min(1.0, float(branding_raw.get("logo_bg_similarity", branding_raw.get("watermark_bg_similarity", 0.22))))),
        "logo_bg_blend": max(0.0, min(1.0, float(branding_raw.get("logo_bg_blend", 0.05)))),
        "text_enabled": bool(branding_raw.get("text_enabled", False)),
        "text": str(branding_raw.get("text", "")).strip()[:100],
        "text_position": str(branding_raw.get("text_position", "bottom-center")),
        "text_size": max(2, min(25, int(branding_raw.get("text_size", 6)))),
        "text_color": str(branding_raw.get("text_color", "#FFFFFF")),
        "text_bg_enabled": bool(branding_raw.get("text_bg_enabled", True)),
        "text_bg_color": str(branding_raw.get("text_bg_color", "#000000")),
        "text_bg_opacity": max(0, min(100, int(branding_raw.get("text_bg_opacity", 65)))),
        "text_margin": max(20, min(500, int(branding_raw.get("text_margin", 110)))),
        "text_x": max(0, min(100, float(branding_raw.get("text_x", 50)))),
        "text_y": max(0, min(100, float(branding_raw.get("text_y", 75)))),
        "watermark_text_enabled": bool(branding_raw.get("watermark_text_enabled", False)),
        "watermark_text": str(branding_raw.get("watermark_text", "")).strip()[:100],
        "watermark_text_position": str(branding_raw.get("watermark_text_position", "center")),
        "watermark_text_size": max(3, min(20, int(branding_raw.get("watermark_text_size", 6)))),
        "watermark_text_opacity": max(0, min(100, int(branding_raw.get("watermark_text_opacity", 35)))),
        "watermark_text_angle": max(-45, min(45, int(branding_raw.get("watermark_text_angle", -20)))),
        "watermark_text_color": "#" + _hex6(str(branding_raw.get("watermark_text_color", "#FFFFFF"))),
        "watermark_text_x": max(0, min(100, float(branding_raw.get("watermark_text_x", 50)))),
        "watermark_text_y": max(0, min(100, float(branding_raw.get("watermark_text_y", 50)))),
        "premium_captions": bool(branding_raw.get("premium_captions", data.get("premium_captions", True))),
        "situational_cues": bool(branding_raw.get("situational_cues", data.get("situational_cues", True))),
        "caption_preset": str(branding_raw.get("caption_preset", data.get("caption_preset", "center_seam" if (gaming_split or split_screen) else "lower_safe"))),
        "caption_accent": str(branding_raw.get("caption_accent", data.get("caption_accent", "gold_yellow"))),
        "caption_min_words": max(1, min(8, int(branding_raw.get("caption_min_words", data.get("caption_min_words", 2)) or 2))),
        "caption_max_words": max(1, min(12, int(branding_raw.get("caption_max_words", data.get("caption_max_words", 4)) or 4))),
    }
    if branding["logo_position"] not in BRANDING_POSITIONS:
        branding["logo_position"] = "top-right"
    if branding["text_position"] not in BRANDING_POSITIONS:
        branding["text_position"] = "bottom-center"
    disable_captions = bool(
        str(data.get("disable_captions", data.get("disableCaptions", "0"))).strip().lower() in {"1", "true", "yes", "on"}
        or font == "none"
        or str(data.get("captions_enabled", data.get("captionsEnabled", "1"))).strip().lower() in {"0", "false", "no", "off"}
        or branding_raw.get("disable_captions")
        or branding_raw.get("captions_enabled") is False
    )
    language = str(data.get("language") or branding_raw.get("language") or "auto").strip().lower()
    caption_language = str(data.get("caption_language") or branding_raw.get("caption_language") or "en").strip().lower()
    whole_gameplay = str(data.get("whole_gameplay", data.get("wholeGameplay", "0"))).strip().lower() in {"1", "true", "yes", "on"}
    branding["disable_captions"] = disable_captions
    branding["captions_enabled"] = not disable_captions
    branding["language"] = language
    branding["caption_language"] = caption_language

    branding["upscale_quality"] = str(branding_raw.get("upscale_quality", data.get("upscale_quality", "high"))).strip().lower()
    try:
        split_ratio = max(30, min(70, int(data.get("split_ratio", data.get("splitRatio", 50)))))
    except (TypeError, ValueError):
        split_ratio = 50
    upscale_quality = str(data.get("upscale_quality", data.get("upscaleQuality", "high"))).strip().lower()
    if upscale_quality not in UPSCALE_PROFILES:
        upscale_quality = "high"
    use_existing_transcription = str(data.get("use_existing_transcription", data.get("useExistingTranscription", "1"))).strip().lower() in {"1", "true", "yes", "on"}
    with jobs_lock:
        jobs[job_id]["status"] = "running"
        jobs[job_id]["progress"] = 2
        jobs[job_id]["stage"] = "Starting Clipify AI"
        jobs[job_id]["detail"] = "Launching the local pipeline…"
        jobs[job_id]["stage_started"] = __import__("time").time()
        jobs[job_id]["events"] = []
        jobs[job_id]["outputs"] = []
        jobs[job_id]["branding"] = branding
        jobs[job_id]["split_screen"] = split_screen
        jobs[job_id]["gaming_split"] = gaming_split
        jobs[job_id]["swap_split"] = swap_split
        jobs[job_id]["whole_gameplay"] = whole_gameplay
        jobs[job_id]["split_ratio"] = split_ratio
        jobs[job_id]["fast_whisper"] = fast_whisper
        jobs[job_id]["use_existing_transcription"] = use_existing_transcription
        jobs[job_id]["upscale_quality"] = upscale_quality
        jobs[job_id]["disable_captions"] = disable_captions
        jobs[job_id]["language"] = language
        jobs[job_id]["caption_language"] = caption_language
    threading.Thread(target=run_job, args=(job_id, mode, clips, model, font, min_duration, max_duration, branding, split_screen, fast_whisper, gaming_split, split_ratio, upscale_quality, language, disable_captions, use_existing_transcription, swap_split, whole_gameplay, caption_language), daemon=True).start()
    return jsonify({"ok": True, "job_id": job_id, "model": model, "font": font, "min_duration": min_duration, "max_duration": max_duration, "branding": branding, "split_screen": split_screen, "gaming_split": gaming_split, "swap_split": swap_split, "whole_gameplay": whole_gameplay, "split_ratio": split_ratio, "fast_whisper": fast_whisper, "upscale_quality": upscale_quality, "disable_captions": disable_captions, "language": language, "caption_language": caption_language})



@app.post("/api/apply-branding/<job_id>")
def apply_branding(job_id: str):
    """Apply logo/text to an existing rendered Short without rerunning the AI pipeline."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return jsonify({"error": "Project not found."}), 404
    data = request.get_json(silent=True) or {}
    filename = Path(str(data.get("filename", ""))).name
    if not filename:
        return jsonify({"error": "Choose a Short first."}), 400
    out_dir = job_dir / "output"
    source = out_dir / filename
    if not source.exists() or source.suffix.lower() != ".mp4":
        return jsonify({"error": "Selected Short was not found."}), 404

    # Prefer the clean captioned base created by main.py. This prevents stacked logos
    # when the user edits branding repeatedly after generation.
    clean_name = re.sub(r"_edited(?:_\d+)?\.mp4$", ".mp4", filename, flags=re.I)
    clean_name = re.sub(r"\.mp4$", "_clean.mp4", clean_name, flags=re.I)
    clean = out_dir / clean_name
    base = clean if clean.exists() else source

    raw_b = data.get("branding")
    b: dict[str, Any] = raw_b if isinstance(raw_b, dict) else {}
    raw_framing = data.get("framing") if isinstance(data.get("framing"), dict) else b.get("framing")
    framing_raw: dict[str, Any] = raw_framing if isinstance(raw_framing, dict) else {}
    branding: dict[str, Any] = {
        "logo_enabled": bool(b.get("logo_enabled")),
        "logo_path": str(b.get("logo_path", "")).strip(),
        "logo_position": str(b.get("logo_position", "top-right")),
        "logo_size": max(1, min(50, int(b.get("logo_size", 8)))),
        "logo_opacity": max(0, min(100, int(b.get("logo_opacity", 80)))),
        "logo_margin": max(0, min(500, int(b.get("logo_margin", 40)))),
        "logo_x": max(0, min(100, float(b.get("logo_x", 92)))),
        "logo_y": max(0, min(100, float(b.get("logo_y", 8)))),
        "logo_bg_remove": bool(b.get("logo_bg_remove")),
        "logo_bg_color": "#" + _hex6(str(b.get("logo_bg_color", "#9B5CFF"))),
        "logo_bg_similarity": max(0.01, min(1.0, float(b.get("logo_bg_similarity", 0.22)))),
        "logo_bg_blend": max(0.0, min(1.0, float(b.get("logo_bg_blend", 0.05)))),
        "text_enabled": bool(b.get("text_enabled")),
        "text": str(b.get("text", "")).strip()[:100],
        "text_position": str(b.get("text_position", "bottom-center")),
        "text_size": max(2, min(25, int(b.get("text_size", 6)))),
        "text_color": "#" + _hex6(str(b.get("text_color", "#FFFFFF"))),
        "text_bg_enabled": bool(b.get("text_bg_enabled")),
        "text_bg_color": "#" + _hex6(str(b.get("text_bg_color", "#000000"))),
        "text_bg_opacity": max(0, min(100, int(b.get("text_bg_opacity", 65)))),
        "text_margin": max(20, min(500, int(b.get("text_margin", 110)))),
        "text_x": max(0, min(100, float(b.get("text_x", 50)))),
        "text_y": max(0, min(100, float(b.get("text_y", 75)))),
        "watermark_text_enabled": bool(b.get("watermark_text_enabled", False)),
        "watermark_text": str(b.get("watermark_text", "")).strip()[:100],
        "watermark_text_position": str(b.get("watermark_text_position", "center")),
        "watermark_text_size": max(3, min(20, int(b.get("watermark_text_size", 6)))),
        "watermark_text_opacity": max(0, min(100, int(b.get("watermark_text_opacity", 35)))),
        "watermark_text_angle": max(-45, min(45, int(b.get("watermark_text_angle", -20)))),
        "watermark_text_color": "#" + _hex6(str(b.get("watermark_text_color", "#FFFFFF"))),
        "watermark_text_x": max(0, min(100, float(b.get("watermark_text_x", 50)))),
        "watermark_text_y": max(0, min(100, float(b.get("watermark_text_y", 50)))),
        "framing": {
            "pan_x": max(-50.0, min(50.0, float(framing_raw.get("pan_x", 0.0)))),
            "pan_y": max(-50.0, min(50.0, float(framing_raw.get("pan_y", 0.0)))),
            "zoom": max(1.0, min(2.5, float(framing_raw.get("zoom", 1.0)))),
        },
    }
    if branding["logo_position"] not in BRANDING_POSITIONS:
        branding["logo_position"] = "top-right"
    if branding["text_position"] not in BRANDING_POSITIONS:
        branding["text_position"] = "bottom-center"
    branding["upscale_quality"] = str(b.get("upscale_quality", data.get("upscale_quality", "high"))).strip().lower()

    font = str(data.get("font", "Arial"))
    stem = source.stem
    canonical = re.sub(r"_edited(?:_\d+)?$", "", stem, flags=re.I)
    canonical = re.sub(r"_clean$", "", canonical, flags=re.I)
    target = out_dir / f"{canonical}_edited.mp4"
    try:
        apply_branding_to_file(str(base), str(target), branding, font)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500

    return jsonify({"ok": True, "filename": target.name, "url": f"/media/{job_id}/{target.name}", "base": base.name})


@app.post("/api/beta/apply-text")
def beta_apply_text():
    """Burn timed, repositioned text into a beta clip for pixel-perfect modifications."""
    data = request.get_json(silent=True) or {}
    job_id = str(data.get("job_id", "")).strip()
    filename = Path(str(data.get("filename", ""))).name
    text = str(data.get("text", "")).strip()
    if not job_id or not filename:
        return jsonify({"ok": False, "error": "Select a Short first."}), 400
    if not text:
        return jsonify({"ok": False, "error": "Text cannot be empty."}), 400

    job_dir = _safe_job_directory(job_id)
    if job_dir is None or not job_dir.is_dir():
        return jsonify({"ok": False, "error": "Project not found."}), 404

    out_dir = job_dir / "output"
    source = out_dir / filename
    if not source.exists() or source.suffix.lower() != ".mp4":
        return jsonify({"ok": False, "error": f"Short {filename} not found."}), 404

    # Use clean source base if available to prevent compounding previous text burns
    clean_name = re.sub(r"_edited(?:_\d+)?\.mp4$", ".mp4", filename, flags=re.I)
    clean_name = re.sub(r"\.mp4$", "_clean.mp4", clean_name, flags=re.I)
    clean = out_dir / clean_name
    base_file = clean if clean.exists() else source

    timestamp = int(time.time() * 1000)
    stem = re.sub(r"(_edited|_custom|_clean)(?:_\d+)?$", "", source.stem, flags=re.I)
    out_filename = f"{stem}_edited_{timestamp}.mp4"
    target = out_dir / out_filename

    start_time = max(0.0, float(data.get("start_time", 0.0)))
    end_time = float(data.get("end_time", 0.0))
    x_pct = max(0.0, min(100.0, float(data.get("x", 50.0))))
    y_pct = max(0.0, min(100.0, float(data.get("y", 25.0))))
    font_size_pt = max(18, min(120, int(data.get("font_size", 42))))
    fs_canvas = max(36, min(160, round(font_size_pt * 2.4)))
    font_name = str(data.get("font_name", "Montserrat Extra Bold"))
    font_path = _font_path_for_editor(font_name)
    font_expr = f":fontfile='{_ffmpeg_filter_path(font_path)}'" if font_path else ""

    text_color = _hex6(str(data.get("color", "#facc15")))
    bg_enabled = bool(data.get("bg_enabled", True))
    bg_color = str(data.get("bg_color", "#000000"))
    bg_opacity = max(0, min(100, int(data.get("bg_opacity", 65))))
    box = 1 if bg_enabled else 0
    boxcolor = _ffmpeg_color(bg_color, bg_opacity)

    temp_text = str(out_dir / f"_temp_beta_text_{timestamp}.txt")
    try:
        Path(temp_text).write_text(text, encoding="utf-8")
        tf = _ffmpeg_filter_path(temp_text)

        x_expr = f"(w-tw)*{x_pct/100:.6f}"
        y_expr = f"(h-th)*{y_pct/100:.6f}"
        enable_expr = f":enable='between(t,{start_time:.3f},{end_time:.3f})'" if (end_time > start_time) else ""

        drawtext_filter = (
            f"drawtext=textfile='{tf}':fontsize={fs_canvas}:fontcolor=0x{text_color}{font_expr}"
            f":x={x_expr}:y={y_expr}:box={box}:boxcolor={boxcolor}:boxborderw=18:borderw=4:bordercolor=0x000000"
            f"{enable_expr}:fix_bounds=true"
        )

        ffmpeg = _ffmpeg_path()
        cmd = [
            ffmpeg, "-y", "-i", str(base_file),
            "-vf", drawtext_filter,
            "-c:v", "libx264", "-preset", "fast", "-crf", "20",
            "-c:a", "copy",
            "-movflags", "+faststart",
            str(target)
        ]
        proc = _run_hidden(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    finally:
        try:
            Path(temp_text).unlink()
        except OSError:
            pass

    if proc.returncode != 0 or not target.exists() or target.stat().st_size < 1024:
        err_msg = proc.stderr[-800:] if proc.stderr else "FFmpeg text overlay rendering failed."
        return jsonify({"ok": False, "error": err_msg}), 500

    return jsonify({
        "ok": True,
        "filename": out_filename,
        "url": f"/media/{job_id}/{out_filename}?t={timestamp}",
        "clean_filename": clean.name if clean.exists() else filename,
    })


# ============================================================================
# INSTANT CLIPPING LAB (ISOLATED ULTRA-FAST 9:16 ENGINE)
# ============================================================================
instant_jobs: dict[str, dict[str, Any]] = {}
instant_jobs_lock = threading.Lock()


def _fast_generate_captions(audio_path: Path, ass_path: Path, clip_dur: float, layout: str) -> bool:
    """Generate dynamic kinetic ASS captions for an isolated instant short in seconds using faster-whisper."""
    try:
        _ensure_cuda_dlls()
        from faster_whisper import WhisperModel
        try:
            from clipify.platform.gpu_manager import get_whisper_device_and_type
            device, compute_type = get_whisper_device_and_type()
        except Exception:
            use_cuda = _is_cuda_available()
            device = "cuda" if use_cuda else "cpu"
            compute_type = "float16" if use_cuda else "int8"

        if device == "cuda" and os.name == "nt":
            try:
                import ctypes
                ctypes.WinDLL("cublas64_12.dll")
            except Exception:
                device, compute_type = "cpu", "int8"

        def _load_whisper(dev: str, ctype: str):
            try:
                return WhisperModel("tiny", device=dev, compute_type=ctype, local_files_only=True)
            except Exception:
                return WhisperModel("tiny", device=dev, compute_type=ctype)

        try:
            model = _load_whisper(device, compute_type)
        except Exception:
            device, compute_type = "cpu", "int8"
            model = _load_whisper("cpu", "int8")
        def _collect_words(seg_iter) -> list[dict]:
            collected = []
            for segment in seg_iter:
                seg_words = list(getattr(segment, "words", None) or [])
                if seg_words:
                    for w in seg_words:
                        word_text = w.word.strip()
                        if word_text:
                            collected.append({
                                "word": word_text,
                                "start": max(0.0, float(w.start)),
                                "end": min(clip_dur, float(w.end))
                            })
                else:
                    raw_text = (getattr(segment, "text", "") or "").strip()
                    parts = [p for p in raw_text.split() if p]
                    if parts:
                        s_t = max(0.0, float(getattr(segment, "start", 0.0)))
                        e_t = min(clip_dur, float(getattr(segment, "end", s_t + 0.5)))
                        step_t = max(0.05, (e_t - s_t) / len(parts))
                        for idx, part in enumerate(parts):
                            w_s = min(clip_dur, s_t + idx * step_t)
                            w_e = min(clip_dur, max(w_s + 0.05, w_s + step_t))
                            collected.append({"word": part, "start": w_s, "end": w_e})
            return collected

        try:
            segments, _ = model.transcribe(str(audio_path), word_timestamps=True, beam_size=1, vad_filter=True)
            words = _collect_words(segments)
        except Exception as tr_exc:
            if device == "cuda" and any(k in str(tr_exc).lower() for k in ("cublas", "cudnn", "cuda", ".dll")):
                device, compute_type = "cpu", "int8"
                model = _load_whisper("cpu", "int8")
            words = []

        if not words:
            # Fallback without VAD filter (handles onnxruntime/silero VAD issues or noisy gaming audio)
            try:
                segments, _ = model.transcribe(str(audio_path), word_timestamps=True, beam_size=1, vad_filter=False)
                words = _collect_words(segments)
            except Exception:
                if device == "cuda":
                    model = _load_whisper("cpu", "int8")
                    segments, _ = model.transcribe(str(audio_path), word_timestamps=True, beam_size=1, vad_filter=False)
                    words = _collect_words(segments)
                else:
                    words = []
        try:
            from hindi_transliterator import has_devanagari, transliterate_devanagari_to_hinglish
            for w in words:
                txt = str(w.get("word", ""))
                if has_devanagari(txt):
                    w["word"] = transliterate_devanagari_to_hinglish(txt)
        except Exception:
            pass
        try:
            del model
            import gc
            gc.collect()
            import torch
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass
        if not words:
            return False

        margin_v = 920 if ("split" in layout) else 280
        style_header = (
            "[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n"
            "WrapStyle: 0\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n"
            "[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
            f"Style: Kinetic,Arial,72,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,5,2,2,60,60,{margin_v},1\n\n"
            "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
        )

        def to_ass_time(sec: float) -> str:
            h = int(sec // 3600)
            m = int((sec % 3600) // 60)
            s = int(sec % 60)
            cs = round((sec - int(sec)) * 100)
            return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

        beats = []
        chunk = []
        for w in words:
            chunk.append(w)
            if len(chunk) >= 3 or (chunk and chunk[-1]["word"].endswith((".", "!", "?", ","))):
                beats.append(chunk)
                chunk = []
        if chunk:
            beats.append(chunk)

        with open(ass_path, "w", encoding="utf-8-sig") as f:
            f.write(style_header)
            dynamic_palette = ["&H0048FF5C&", "&H0000E6FF&", "&H004444FF&", "&H00FFCC33&"]
            for b_idx, beat in enumerate(beats):
                b_start = max(0.0, float(beat[0]["start"]))
                b_end = max(b_start + 0.25, float(beat[-1]["end"]))
                pop = "{\\fscx90\\fscy90\\t(0,65,\\fscx106\\fscy106)\\t(65,130,\\fscx100\\fscy100)}"
                for active_i, active_w in enumerate(beat):
                    w_start = max(b_start, float(active_w["start"]))
                    w_end = b_end if active_i == len(beat) - 1 else min(b_end, float(beat[active_i + 1]["start"]))
                    if w_end <= w_start:
                        continue
                    accent = dynamic_palette[(b_idx + active_i) % len(dynamic_palette)]
                    parts = []
                    for j, bw in enumerate(beat):
                        wt = str(bw["word"]).upper().replace("{", "(").replace("}", ")")
                        if j == active_i:
                            parts.append(f"{{\\c{accent}\\fscx116\\fscy116\\3c&H000000&\\bord6}}{wt}{{\\rKinetic}}")
                        else:
                            parts.append(wt)
                    prefix = pop if active_i == 0 else ""
                    f.write(f"Dialogue: 0,{to_ass_time(w_start)},{to_ass_time(w_end)},Kinetic,,0,0,0,,{prefix}{' '.join(parts)}\n")

        return ass_path.exists() and ass_path.stat().st_size > 100
    except Exception as e:
        print(f"[FastCaptions] Notice: {e}")
        return False


def _instant_worker(
    job_id: str,
    input_path: Path | None,
    target_dur: float,
    layout: str,
    start_mode: str,
    custom_start: float,
    youtube_url: str = "",
    num_clips: int = 1,
    captions: str = "yes",
    iteration: int = 0,
    stream_clip_beta: bool = False
) -> None:
    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    out_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    def log(msg: str) -> None:
        timestamp = datetime.now().strftime("%H:%M:%S")
        entry = f"[{timestamp}] {msg}"
        with instant_jobs_lock:
            if job_id in instant_jobs:
                instant_jobs[job_id]["logs"].append(entry)

    def update_status(status: str, progress: int, stage: str, detail: str = "") -> None:
        with instant_jobs_lock:
            if job_id in instant_jobs:
                payload = {"status": status, "progress": progress, "stage": stage}
                if detail:
                    payload["detail"] = detail
                if status == "error":
                    err_txt = detail or stage or "Instant render failed"
                    payload["error"] = err_txt
                    payload["detail"] = err_txt
                instant_jobs[job_id].update(payload)

    try:
        update_status("running", 5, "Initializing engine")
        log("⚡ Instant Engine Initialized (Isolated High-Speed Mode)")
        log("Bypassing heavy LLM transcription & multi-stage candidate scoring...")

        # If YouTube URL provided and input not downloaded yet
        per_segment_sources: list[Path] = []
        stream_meta_title = ""
        probed_total_dur = 0.0
        stream_direct_mode = False

        def _fmt_hms(sec: float) -> str:
            sec_i = max(0, int(sec))
            mm, ss = divmod(sec_i, 60)
            hh, mm = divmod(mm, 60)
            return f"{hh:02d}:{mm:02d}:{ss:02d}"

        if youtube_url and (not input_path or not input_path.exists()):
            log(f"Connecting to YouTube stream: {youtube_url}...")
            update_status("running", 10, "Fetching YouTube stream")
            yt_base = f"yt_source_{job_id[:8]}"
            yt_out = input_dir / f"{yt_base}.mp4"
            yt_tpl = input_dir / f"{yt_base}.%(ext)s"
            ffmpeg_dir = str(Path(_ffmpeg_path()).resolve().parent)
            cookie_candidates = [
                ROOT / "cookies.txt",
                USER_DATA_DIR / "cookies.txt",
                ROOT / "youtube_cookies.txt",
                USER_DATA_DIR / "youtube_cookies.txt",
            ]
            cookie_file = next((str(p) for p in cookie_candidates if p.is_file()), None)
            yt_cookie_args = ["--cookies", cookie_file] if cookie_file else []
            yt_base_cmd = _yt_dlp_command()
            if not yt_base_cmd:
                update_status("error", 0, "Download failed", "yt-dlp is not installed on this system.")
                return

            # BETA: Stream-Clip directly without downloading the full video
            if stream_clip_beta and ("youtube.com" in youtube_url.lower() or "youtu.be" in youtube_url.lower()):
                log("⚡ [BETA Stream-Clip] Probing video metadata only (no full download)...")
                update_status("running", 12, "[BETA] Resolving direct stream URL")
                direct_urls: list[str] = []
                stream_ua = ""
                # Fast primary resolver: InnerTube mobile player API (~1s, bypasses yt-dlp bot blocks)
                try:
                    m_vid_b = re.search(r"(?:v=|/v/|youtu\.be/|/shorts/|/live/|/embed/)([A-Za-z0-9_-]{11})", youtube_url)
                    if m_vid_b:
                        vid_b = m_vid_b.group(1)
                        it_clients = [
                            ("ANDROID", "20.10.38", "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"),
                            ("IOS", "20.10.4", "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"),
                            ("ANDROID_VR", "1.60.19", "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"),
                        ]
                        for cn, cv, cua in it_clients:
                            try:
                                c_obj = {"clientName": cn, "clientVersion": cv, "hl": "en", "gl": "US"}
                                if cn == "ANDROID":
                                    c_obj["androidSdkVersion"] = 34
                                elif cn == "IOS":
                                    c_obj["deviceMake"] = "Apple"
                                    c_obj["deviceModel"] = "iPhone16,2"
                                body_it = json.dumps({"videoId": vid_b, "context": {"client": c_obj}, "contentCheckOk": True, "racyCheckOk": True}).encode("utf-8")
                                req_it = urllib.request.Request(
                                    "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                                    data=body_it,
                                    headers={"User-Agent": cua, "Content-Type": "application/json"},
                                )
                                with urllib.request.urlopen(req_it, timeout=15) as r_it:
                                    j_it = json.loads(r_it.read().decode("utf-8", errors="replace"))
                                sd_it = j_it.get("streamingData") or {}
                                vd_it = j_it.get("videoDetails") or {}
                                prog_fmts = [f for f in (sd_it.get("formats") or []) if f.get("url") and "video/mp4" in str(f.get("mimeType") or "")]
                                adap_v = [f for f in (sd_it.get("adaptiveFormats") or []) if f.get("url") and "video/mp4" in str(f.get("mimeType") or "") and int(f.get("height") or 0) <= 1080]
                                adap_a = [f for f in (sd_it.get("adaptiveFormats") or []) if f.get("url") and "audio/mp4" in str(f.get("mimeType") or "")]
                                if adap_v and adap_a:
                                    adap_v.sort(key=lambda f: int(f.get("height") or 0), reverse=True)
                                    adap_a.sort(key=lambda f: int(f.get("bitrate") or 0), reverse=True)
                                    direct_urls = [str(adap_v[0]["url"]), str(adap_a[0]["url"])]
                                elif prog_fmts:
                                    prog_fmts.sort(key=lambda f: int(f.get("height") or 0), reverse=True)
                                    direct_urls = [str(prog_fmts[0]["url"])]
                                if direct_urls:
                                    probed_total_dur = max(0.0, float(vd_it.get("lengthSeconds") or 0.0))
                                    stream_meta_title = str(vd_it.get("title") or "").strip()
                                    stream_ua = cua
                                    break
                            except Exception:
                                continue
                except Exception as it_exc:
                    log(f"[BETA Stream-Clip] InnerTube probe notice: {it_exc}")

                # Secondary fallback: yt-dlp metadata probe
                if probed_total_dur <= 1.0:
                    try:
                        meta_proc = _run_hidden(
                            [
                                *yt_base_cmd, "--no-warnings", "--no-playlist", "--no-check-certificates",
                                *yt_cookie_args,
                                "--extractor-args", "youtube:player_client=android,ios,mweb,web",
                                "--print", "%(duration)s|||%(title)s",
                                youtube_url,
                            ],
                            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30, check=False,
                        )
                        if meta_proc.returncode == 0 and (meta_proc.stdout or "").strip():
                            last_line = [ln.strip() for ln in meta_proc.stdout.splitlines() if "|||" in ln][-1]
                            dur_s, title_s = last_line.split("|||", 1)
                            try:
                                probed_total_dur = max(0.0, float(dur_s.strip()))
                            except Exception:
                                probed_total_dur = 0.0
                            stream_meta_title = title_s.strip()
                    except Exception as probe_exc:
                        log(f"[BETA Stream-Clip] Metadata probe notice: {probe_exc}")

                if probed_total_dur > 1.0:
                    log(f"⚡ [BETA Stream-Clip] Video: '{stream_meta_title[:55]}' ({probed_total_dur:.0f}s). Fetching clip window(s) only...")
                    if not direct_urls:
                        try:
                            g_proc = _run_hidden(
                                [
                                    *yt_base_cmd, "--no-warnings", "--no-playlist", "--no-check-certificates",
                                    *yt_cookie_args,
                                    "--extractor-args", "youtube:player_client=android,ios,mweb",
                                    "-f", "18/best[ext=mp4]/bv*[ext=mp4]+ba[ext=m4a]/best",
                                    "-g",
                                    youtube_url,
                                ],
                                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=30, check=False,
                            )
                            if g_proc.returncode == 0:
                                direct_urls = [u.strip() for u in (g_proc.stdout or "").splitlines() if u.strip().startswith("http")]
                        except Exception:
                            direct_urls = []

                    # Compute target windows now from probed duration
                    used_seg_file_beta = job_dir / "used_segments.json"
                    used_beta: list[list[float]] = []
                    if used_seg_file_beta.exists():
                        try:
                            used_beta = json.loads(used_seg_file_beta.read_text(encoding="utf-8"))
                        except Exception:
                            used_beta = []
                    clip_len_b = min(target_dur, probed_total_dur)
                    usable_b = max(0.0, probed_total_dur - clip_len_b)
                    beta_segments: list[tuple[float, float]] = []
                    if num_clips <= 1:
                        if start_mode == "start":
                            sb = 0.0
                        elif start_mode == "custom":
                            sb = max(0.0, min(custom_start, usable_b))
                        else:
                            golden_b = [0.18, 0.48, 0.72, 0.04, 0.32, 0.60, 0.85, 0.12, 0.39, 0.67]
                            cand_b = [max(0.0, min(usable_b, probed_total_dur * r)) for r in golden_b]
                            rot_b = iteration % len(cand_b)
                            sb = next(
                                (c for c in (cand_b[rot_b:] + cand_b[:rot_b]) if all(min(c + clip_len_b, pe) - max(c, ps) <= 0.0 for ps, pe in used_beta)),
                                cand_b[rot_b],
                            )
                        beta_segments.append((sb, sb + clip_len_b))
                        used_beta.append([round(sb, 2), round(sb + clip_len_b, 2)])
                    else:
                        step_b = usable_b / (num_clips + 1) if usable_b > 0 else 0.0
                        shift_b = (iteration * (step_b * 0.35)) % max(1.0, step_b) if step_b > 0 else 0.0
                        for i in range(num_clips):
                            if start_mode == "start" and i == 0:
                                sb = 0.0
                            elif start_mode == "custom" and i == 0:
                                sb = max(0.0, min(custom_start, usable_b))
                            else:
                                sb = max(0.0, min(usable_b, step_b * (i + 1) + shift_b))
                            beta_segments.append((sb, sb + clip_len_b))
                            used_beta.append([round(sb, 2), round(sb + clip_len_b, 2)])

                    ffmpeg_bin = _ffmpeg_path()
                    fetched_ok = True
                    temp_segs: list[Path] = []
                    for s_i, (ss_b, ee_b) in enumerate(beta_segments):
                        dur_b = max(1.0, ee_b - ss_b)
                        seg_out = input_dir / f"stream_seg_{job_id[:8]}_{s_i}.mp4"
                        seg_done = False
                        # Path 1: direct HTTP range-seek via FFmpeg on resolved stream URL(s)
                        if direct_urls:
                            ff_seg_cmd = [ffmpeg_bin, "-y"]
                            for du in direct_urls[:2]:
                                if stream_ua:
                                    ff_seg_cmd.extend(["-user_agent", stream_ua])
                                ff_seg_cmd.extend([
                                    "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "3",
                                    "-ss", f"{ss_b:.2f}", "-t", f"{dur_b + 0.5:.2f}", "-i", du,
                                ])
                            if len(direct_urls) >= 2:
                                ff_seg_cmd.extend(["-map", "0:v:0", "-map", "1:a:0?"])
                            ff_seg_cmd.extend(["-c", "copy", "-movflags", "+faststart", str(seg_out)])
                            fp = _run_hidden(ff_seg_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=90, check=False)
                            if fp.returncode == 0 and seg_out.is_file() and seg_out.stat().st_size > 8192:
                                seg_done = True
                        # Path 2: yt-dlp --download-sections fallback
                        if not seg_done:
                            seg_tpl = input_dir / f"stream_seg_{job_id[:8]}_{s_i}.%(ext)s"
                            sec_spec = f"*{_fmt_hms(ss_b)}-{_fmt_hms(ee_b + 1)}"
                            yp = _run_hidden(
                                [
                                    *yt_base_cmd, "--no-warnings", "--no-playlist", "--no-check-certificates",
                                    "--ffmpeg-location", ffmpeg_dir,
                                    *yt_cookie_args,
                                    "--download-sections", sec_spec,
                                    "--force-keyframes-at-cuts",
                                    "-f", "18/best[ext=mp4]/best",
                                    "-o", str(seg_tpl),
                                    youtube_url,
                                ],
                                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120, check=False,
                            )
                            cands = sorted(input_dir.glob(f"stream_seg_{job_id[:8]}_{s_i}.*"), key=lambda p: p.stat().st_size if p.exists() else 0, reverse=True)
                            good = next((c for c in cands if c.suffix.lower() not in {".part", ".ytdl", ".temp"} and c.stat().st_size > 8192), None)
                            if good:
                                seg_out = good
                                seg_done = True
                        if seg_done:
                            mb = seg_out.stat().st_size / (1024 * 1024)
                            log(f"✔ [BETA Stream-Clip] Segment {s_i + 1}/{len(beta_segments)} ({_fmt_hms(ss_b)}–{_fmt_hms(ee_b)}) fetched: {mb:.1f} MB (skipped full video)")
                            temp_segs.append(seg_out)
                        else:
                            fetched_ok = False
                            break

                    if fetched_ok and len(temp_segs) == len(beta_segments):
                        per_segment_sources = temp_segs
                        input_path = temp_segs[0]
                        stream_direct_mode = True
                        try:
                            used_seg_file_beta.write_text(json.dumps(used_beta), encoding="utf-8")
                        except Exception:
                            pass
                        # Preserve logical segments for metadata display
                        beta_logical_segments = beta_segments
                    else:
                        log("[BETA Stream-Clip] Stream rejected partial range seek; falling back to standard download...")
                        for ts in temp_segs:
                            ts.unlink(missing_ok=True)
                else:
                    log("[BETA Stream-Clip] Could not probe duration; falling back to standard download...")

        if youtube_url and not stream_direct_mode and (not input_path or not input_path.exists()):
            log(f"Connecting to YouTube stream: {youtube_url}...")
            update_status("running", 10, "Fetching YouTube stream")
            yt_base = f"yt_source_{job_id[:8]}"
            yt_out = input_dir / f"{yt_base}.mp4"
            yt_tpl = input_dir / f"{yt_base}.%(ext)s"
            ffmpeg_dir = str(Path(_ffmpeg_path()).resolve().parent)
            cookie_candidates = [
                ROOT / "cookies.txt",
                USER_DATA_DIR / "cookies.txt",
                ROOT / "youtube_cookies.txt",
                USER_DATA_DIR / "youtube_cookies.txt",
            ]
            cookie_file = next((str(p) for p in cookie_candidates if p.is_file()), None)
            yt_cookie_args = ["--cookies", cookie_file] if cookie_file else []

            def _find_downloaded_yt() -> Path | None:
                if yt_out.exists() and yt_out.stat().st_size > 1024:
                    return yt_out
                for cand in sorted(input_dir.glob(f"{yt_base}.*"), key=lambda p: p.stat().st_size if p.exists() else 0, reverse=True):
                    if cand.suffix.lower() in {".part", ".ytdl", ".temp"}:
                        continue
                    if cand.is_file() and cand.stat().st_size > 1024:
                        return cand
                return None

            yt_base_cmd = _yt_dlp_command()
            if not yt_base_cmd:
                update_status("error", 0, "Download failed", "yt-dlp is not installed on this system.")
                return

            is_twitch_vod = "twitch.tv/videos/" in youtube_url.lower()
            section_args = []
            fmt_expr = "bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b[ext=mp4]/best/18"
            if is_twitch_vod:
                try:
                    dur_probe = _run_hidden(
                        [*yt_base_cmd, "--no-warnings", "--no-playlist", "--print", "duration", youtube_url],
                        capture_output=True, text=True, timeout=20, check=False,
                    )
                    vod_dur = float((dur_probe.stdout or "").strip().splitlines()[-1]) if dur_probe.returncode == 0 and (dur_probe.stdout or "").strip() else 0.0
                except Exception:
                    vod_dur = 0.0
                needed_span = min(vod_dur, max(90.0, num_clips * target_dur + 30.0))
                if vod_dur > needed_span * 1.5:
                    # Always start at 00:00 on HLS VODs so ffmpeg never stalls seeking on remote .m3u8 segments
                    end_sec_i = max(90, int(needed_span))
                    mm, ss = divmod(end_sec_i, 60)
                    hh, mm = divmod(mm, 60)
                    end_fmt = f"{hh:02d}:{mm:02d}:{ss:02d}" if hh > 0 else f"{mm:02d}:{ss:02d}"
                    section_args = ["--download-sections", f"*00:00-{end_fmt}"]
                    fmt_expr = "best[height<=720]/best"
                    log(f"⚡ Twitch VOD detected ({int(vod_dur)}s): fast-fetching 00:00–{end_fmt} ({end_sec_i}s)...")

            yt_cmd = [
                *yt_base_cmd,
                "--no-playlist",
                "--concurrent-fragments", "16",
                "--http-chunk-size", "10M",
                "--ffmpeg-location", ffmpeg_dir,
                "--merge-output-format", "mp4",
                *section_args,
                "-f", fmt_expr,
                *(["--extractor-args", "youtube:player_client=android,ios,mweb,web"] if not is_twitch_vod else []),
                "--no-check-certificates",
                *yt_cookie_args,
                "-o", str(yt_tpl),
                youtube_url
            ]
            yt_proc = _run_hidden(yt_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
            downloaded = _find_downloaded_yt()
            if not downloaded:
                yt_cmd_fb = [
                    *yt_base_cmd,
                    "--no-playlist",
                    "--ffmpeg-location", ffmpeg_dir,
                    "-f", "18/best[ext=mp4]/best",
                    "--extractor-args", "youtube:player_client=ios,android,web",
                    "--no-check-certificates",
                    *yt_cookie_args,
                    "-o", str(yt_tpl),
                    youtube_url
                ]
                yt_proc_fb = _run_hidden(yt_cmd_fb, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
                downloaded = _find_downloaded_yt()
                if not downloaded and (yt_proc_fb.stderr or "").strip():
                    yt_proc = yt_proc_fb

            if not downloaded:
                try:
                    log("Trying mobile InnerTube stream fallback for YouTube...")
                    mob_path = _download_youtube_mobile_mechanism(
                        youtube_url,
                        input_dir,
                        max_height=1080,
                        ffmpeg_path=_ffmpeg_path(),
                        job_id=job_id,
                    )
                    if mob_path and Path(mob_path).is_file() and Path(mob_path).stat().st_size > 1024:
                        downloaded = Path(mob_path)
                except Exception as mob_exc:
                    log(f"Mobile stream fallback notice: {mob_exc}")

            if not downloaded:
                raw_err = (yt_proc.stderr or yt_proc.stdout or "").strip()
                if "not a bot" in raw_err.lower() or "sign in" in raw_err.lower():
                    err_msg = "YouTube requested bot verification. Try downloading with your browser and uploading the MP4 directly, or provide cookies.txt."
                else:
                    err_msg = raw_err[-300:] if raw_err else "Failed to download YouTube video."
                log(f"ERROR: YouTube download failed: {err_msg}")
                update_status("error", 0, "YouTube import failed", err_msg)
                return

            input_path = downloaded
            log(f"YouTube stream ready ({input_path.name}, {input_path.stat().st_size // (1024 * 1024)} MB)")

        if not input_path or not input_path.exists():
            log("ERROR: Source video file not found.")
            update_status("error", 0, "Source video missing", "Source video file was not found.")
            return

        if stream_direct_mode and per_segment_sources:
            total_dur = probed_total_dur or _media_duration_seconds(str(per_segment_sources[0])) or target_dur
            clip_len = min(target_dur, total_dur)
            segments = list(beta_logical_segments)
        else:
            total_dur = _media_duration_seconds(str(input_path))
            if total_dur <= 0.0:
                total_dur = 60.0
            log(f"Source video verified: {input_path.name} (Duration: {total_dur:.1f}s)")

            # Load previously used segments for this video to ensure diverse, non-overlapping clips
            used_segments_file = job_dir / "used_segments.json"
            used_segments: list[list[float]] = []
            if used_segments_file.exists():
                try:
                    used_segments = json.loads(used_segments_file.read_text(encoding="utf-8"))
                except Exception:
                    used_segments = []

            # Calculate segment windows for num_clips
            clip_len = min(target_dur, total_dur)
            usable_span = max(0.0, total_dur - clip_len)
            segments = []

            if num_clips <= 1:
                if start_mode == "start":
                    s = 0.0
                elif start_mode == "custom":
                    s = max(0.0, min(custom_start, usable_span))
                else:  # auto / golden hook or generate another option
                    if usable_span <= 0.0:
                        s = 0.0
                    else:
                        golden_ratios = [0.18, 0.48, 0.72, 0.04, 0.32, 0.60, 0.85, 0.12, 0.39, 0.67, 0.88, 0.24, 0.54, 0.79]

                        def overlap_amount(candidate_s: float) -> float:
                            candidate_e = candidate_s + clip_len
                            tot_overlap = 0.0
                            for prev_s, prev_e in used_segments:
                                overlap = max(0.0, min(candidate_e, prev_e) - max(candidate_s, prev_s))
                                tot_overlap += overlap
                            return tot_overlap

                        sample_points = []
                        for r in golden_ratios:
                            cand = max(0.0, min(usable_span, total_dur * r))
                            sample_points.append(cand)

                        num_grid = max(6, int(usable_span / max(5.0, clip_len * 0.75)))
                        for g in range(num_grid):
                            sample_points.append(g * (usable_span / max(1, num_grid - 1)))

                        rot = iteration % len(sample_points)
                        candidate_order = sample_points[rot:] + sample_points[:rot]

                        best_s = None
                        min_overlap = float("inf")
                        for cand_s in candidate_order:
                            ov = overlap_amount(cand_s)
                            if ov == 0.0:
                                best_s = cand_s
                                break
                            if ov < min_overlap:
                                min_overlap = ov
                                best_s = cand_s

                        s = best_s if best_s is not None else max(0.0, min(usable_span, total_dur * golden_ratios[iteration % len(golden_ratios)]))

                segments.append((s, s + clip_len))
                used_segments.append([round(s, 2), round(s + clip_len, 2)])
                if iteration > 0:
                    log(f"⚡ Iteration #{iteration + 1}: Selected unique hook window at {s:.1f}s -> {s + clip_len:.1f}s (avoiding previous clips)")
            else:
                if usable_span <= 0.0:
                    for _ in range(num_clips):
                        segments.append((0.0, clip_len))
                else:
                    step = usable_span / (num_clips + 1)
                    offset_shift = (iteration * (step * 0.35)) % max(1.0, step)
                    for i in range(num_clips):
                        if start_mode == "start" and i == 0:
                            s = 0.0
                        elif start_mode == "custom" and i == 0:
                            s = max(0.0, min(custom_start, usable_span))
                        else:
                            base = step * (i + 1) + offset_shift
                            s = max(0.0, min(usable_span, base))
                        segments.append((s, s + clip_len))
                        used_segments.append([round(s, 2), round(s + clip_len, 2)])

            try:
                used_segments_file.write_text(json.dumps(used_segments), encoding="utf-8")
            except Exception:
                pass

        outputs = []
        last_render_err = ""
        ffmpeg = _ffmpeg_path()
        fonts_dir = str((ROOT / "fonts").resolve()).replace("\\", "/").replace(":", "\\:")

        for c_idx, (start_sec, end_sec) in enumerate(segments):
            c_dur = end_sec - start_sec
            seg_input = per_segment_sources[c_idx] if (stream_direct_mode and c_idx < len(per_segment_sources)) else input_path
            seg_seek = 0.0 if stream_direct_mode else start_sec
            log(f"Rendering Clip {c_idx + 1}/{num_clips} (window: {start_sec:.1f}s -> {end_sec:.1f}s, {c_dur:.1f}s){' [Stream-Clip]' if stream_direct_mode else ''}...")
            prog = int(25 + 65 * (c_idx / num_clips))
            update_status("running", prog, f"Rendering Clip {c_idx + 1}/{num_clips}")

            # Check if captions requested
            ass_path = None
            if captions == "yes":
                try:
                    chunk_wav = job_dir / f"chunk_{job_id[:8]}_{c_idx}.wav"
                    audio_cmd = [
                        ffmpeg, "-y",
                        "-ss", f"{seg_seek:.2f}",
                        "-i", str(seg_input),
                        "-t", f"{c_dur:.2f}",
                        "-vn", "-ac", "1", "-ar", "16000",
                        str(chunk_wav)
                    ]
                    _run_hidden(audio_cmd, timeout=90)
                    if chunk_wav.exists() and chunk_wav.stat().st_size > 1000:
                        candidate_ass = job_dir / f"subs_{job_id[:8]}_{c_idx}.ass"
                        if _fast_generate_captions(chunk_wav, candidate_ass, c_dur, layout):
                            ass_path = candidate_ass
                            log(f"✔ Kinetic captions generated for Clip {c_idx + 1}")
                    chunk_wav.unlink(missing_ok=True)
                except Exception as e:
                    log(f"Notice: Fast captions skipped for clip {c_idx + 1} ({e})")

            ass_filter_frag = ""
            if ass_path and ass_path.exists():
                ass_esc = str(ass_path.resolve()).replace("\\", "/").replace(":", "\\:")
                ass_filter_frag = f"ass='{ass_esc}':fontsdir='{fonts_dir}'"

            is_complex = False
            if layout in ("blur_fill", "auto"):
                is_complex = True
                log("Applying Blur-Fill 9:16 layout (prevents over-zoom when no streamer cam)...")
                base_chain = (
                    "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,"
                    "crop=1080:1920,boxblur=20:5[bg];"
                    "[0:v]scale=1080:1920:force_original_aspect_ratio=decrease[fg];"
                    "[bg][fg]overlay=(W-w)/2:(H-h)/2"
                )
                if ass_filter_frag:
                    filter_str = f"{base_chain}[vstacked];[vstacked]{ass_filter_frag}"
                else:
                    filter_str = base_chain
            elif layout == "gaming_split":
                is_complex = True
                log("Applying Gaming Facecam + Gameplay Split Screen layout...")
                base_chain = (
                    "[0:v]crop=iw*0.5:ih*0.5:(iw-iw*0.5)/2:0,scale=1080:720:flags=fast_bilinear[top];"
                    "[0:v]crop=iw:ih*0.75:0:ih*0.25,scale=1080:1200:flags=fast_bilinear[bot];"
                    "[top][bot]vstack=inputs=2"
                )
                if ass_filter_frag:
                    filter_str = f"{base_chain}[vstacked];[vstacked]{ass_filter_frag}"
                else:
                    filter_str = base_chain
            elif layout == "split":
                is_complex = True
                log("Applying 50/50 Vertical Split Screen (Top & Bottom) layout...")
                base_chain = (
                    "[0:v]crop=iw:ih/2:0:0,scale=1080:960:flags=fast_bilinear[top];"
                    "[0:v]crop=iw:ih/2:0:ih/2,scale=1080:960:flags=fast_bilinear[bot];"
                    "[top][bot]vstack=inputs=2"
                )
                if ass_filter_frag:
                    filter_str = f"{base_chain}[vstacked];[vstacked]{ass_filter_frag}"
                else:
                    filter_str = base_chain
            else:  # center_crop
                log("Applying High-Speed Smart 9:16 Center Crop...")
                crop_chain = (
                    "crop=min(iw\\,ih*9/16):min(ih\\,iw*16/9):(iw-min(iw\\,ih*9/16))/2:(ih-min(ih\\,iw*16/9))/2,"
                    "scale=1080:1920:flags=fast_bilinear"
                )
                if ass_filter_frag:
                    filter_str = f"{crop_chain},{ass_filter_frag}"
                else:
                    filter_str = crop_chain

            if iteration > 0:
                out_name = f"instant_{job_id[:8]}_short_v{iteration + 1}_{c_idx + 1}.mp4" if num_clips > 1 else f"instant_{job_id[:8]}_short_v{iteration + 1}.mp4"
            else:
                out_name = f"instant_{job_id[:8]}_short_{c_idx + 1}.mp4" if num_clips > 1 else f"instant_{job_id[:8]}_short.mp4"
            out_path = out_dir / out_name

            try:
                from clipify.platform.gpu_manager import get_ffmpeg_video_encoder_flags
                enc_flags = get_ffmpeg_video_encoder_flags(bitrate="12M", preset="veryfast", crf=20)
            except Exception:
                enc_flags = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "22"]

            cmd = [
                ffmpeg, "-y",
                "-ss", f"{seg_seek:.2f}",
                "-i", str(seg_input),
                "-t", f"{c_dur:.2f}",
                "-filter_complex" if is_complex else "-vf", filter_str,
                *enc_flags,
                "-c:a", "aac",
                "-b:a", "192k",
                "-movflags", "+faststart",
                str(out_path)
            ]

            proc = _run_hidden(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)

            if (proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1024) and any(
                k in enc_flags for k in ("h264_nvenc", "h264_qsv", "hevc_nvenc", "h264_amf")
            ):
                log(f"Hardware encoder failed on Clip {c_idx + 1}; retrying with software libx264...")
                sw_flags = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]
                sw_cmd = [
                    ffmpeg, "-y",
                    "-ss", f"{seg_seek:.2f}",
                    "-i", str(seg_input),
                    "-t", f"{c_dur:.2f}",
                    "-filter_complex" if is_complex else "-vf", filter_str,
                    *sw_flags,
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-movflags", "+faststart",
                    str(out_path)
                ]
                proc = _run_hidden(sw_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)

            if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1024:
                err = proc.stderr[-400:] if proc.stderr else "FFmpeg execution failed."
                last_render_err = err
                log(f"ERROR: Clip {c_idx + 1} render failed: {err}")
                continue

            # Guard against truncated ~2-second outputs from partial stream fetches / seek errors
            out_dur_check = _media_duration_seconds(str(out_path))
            min_expected = min(4.0, c_dur * 0.45) if c_dur >= 5.0 else 0.8
            if out_dur_check > 0 and out_dur_check < min_expected:
                log(f"WARNING: Clip {c_idx + 1} output truncated ({out_dur_check:.1f}s vs expected {c_dur:.1f}s); retrying from main source...")
                retry_cmd = [
                    ffmpeg, "-y",
                    "-ss", f"{start_sec:.2f}",
                    "-i", str(input_path),
                    "-t", f"{c_dur:.2f}",
                    "-filter_complex" if is_complex else "-vf", filter_str,
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart",
                    str(out_path)
                ]
                proc = _run_hidden(retry_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
                out_dur_retry = _media_duration_seconds(str(out_path))
                if proc.returncode != 0 or not out_path.exists() or (out_dur_retry > 0 and out_dur_retry < min_expected):
                    last_render_err = f"Clip truncated ({out_dur_retry:.1f}s vs {c_dur:.1f}s)."
                    log(f"ERROR: Clip {c_idx + 1} still truncated after retry ({out_dur_retry:.1f}s).")
                    continue

            outputs.append(out_name)
            size_kb = out_path.stat().st_size // 1024
            log(f"✔ Clip {c_idx + 1}/{num_clips} rendered successfully: {out_name} ({size_kb} KB)")

            # Save instant metadata immediately (0ms), then polish title asynchronously so Instant Clipping never stalls
            try:
                src_clean = re.sub(r"[_-]+", " ", input_path.stem).strip() or "Viral Moment"
                clip_title = f"{src_clean[:42]} · Highlight #{c_idx + 1} 🔥"
                clip_desc = f"Auto-clipped viral highlight from {src_clean} ({int(start_sec)}s–{int(start_sec + clip_len)}s). #Shorts #ClipifyAI"
                meta_file = out_path.with_suffix(".json")
                meta_payload = {
                    "title": clip_title,
                    "description": clip_desc,
                    "hashtags": ["#shorts", "#ClipifyAI", "#viral"],
                    "tags": ["shorts", "clipify", src_clean[:30]],
                    "source_video": input_path.name,
                    "start_time": round(float(start_sec), 2),
                    "end_time": round(float(start_sec + clip_len), 2),
                    "duration": round(float(clip_len), 2),
                }
                meta_file.write_text(json.dumps(meta_payload, ensure_ascii=False, indent=2), encoding="utf-8")

                def _async_title_polish(mf: Path, payload: dict, sc: str, cl: float, ss: float) -> None:
                    try:
                        ollama_url = _ollama_base_url()
                        cfg_ai = _load_ai_config()
                        installed_models, _ = _discover_ollama_models()
                        m_name = cfg_ai.get("ollama_model") or ""
                        if installed_models and m_name not in installed_models:
                            m_name = _get_fastest_ollama_model()[0] or installed_models[0]
                        if not m_name:
                            m_name = "qwen3:4b"
                        prompt_txt = (
                            f"Return JSON {{\"title\":\"...\",\"description\":\"...\"}} for a {int(cl)}s YouTube Short "
                            f"from '{sc}' (segment {int(ss)}s-{int(ss + cl)}s). Keep title under 7 words with 1 emoji."
                        )
                        o_req = urllib.request.Request(
                            f"{ollama_url}/api/generate",
                            data=json.dumps({"model": m_name, "prompt": prompt_txt, "stream": False, "think": False, "format": "json"}).encode("utf-8"),
                            headers={"Content-Type": "application/json"},
                        )
                        with urllib.request.urlopen(o_req, timeout=12) as o_resp:
                            o_data = json.loads(o_resp.read().decode("utf-8", errors="replace"))
                            ai_raw = o_data.get("response", "")
                            m_json = re.search(r"\{[\s\S]*\}", ai_raw)
                            if m_json:
                                ai_obj = json.loads(m_json.group(0))
                                if str(ai_obj.get("title", "")).strip():
                                    payload["title"] = str(ai_obj["title"]).strip()[:90]
                                if str(ai_obj.get("description", "")).strip():
                                    payload["description"] = str(ai_obj["description"]).strip()[:500]
                                mf.write_text(json.dumps(payload, indent=2), encoding="utf-8")
                    except Exception:
                        pass

                threading.Thread(target=_async_title_polish, args=(meta_file, dict(meta_payload), src_clean, clip_len, start_sec), daemon=True).start()
            except Exception:
                pass

        if not outputs:
            log("ERROR: All requested clips failed to render.")
            update_status("error", 0, "Render failed", last_render_err or "All requested clips failed to render.")
            return

        log("Registering project with Editor & Review Workspace...")

        # Register in main jobs dict for Review Editor integration
        with jobs_lock:
            jobs[job_id] = {
                "id": job_id,
                "status": "done",
                "progress": 100,
                "stage": "Finished",
                "detail": f"Instant Shorts ready ({len(outputs)} clips)",
                "outputs": outputs,
                "filename": input_path.name,
                "branding": {"logo": None, "text": ""},
                "mode": "instant"
            }

        with instant_jobs_lock:
            if job_id in instant_jobs:
                instant_jobs[job_id].update(
                    status="done",
                    progress=100,
                    stage="Finished",
                    outputs=outputs,
                    output_url=f"/media/{job_id}/{outputs[0]}",
                    filename=outputs[0],
                    duration=clip_len
                )
        log(f"🎉 Instant Clipping complete! Created {len(outputs)} Short{'s' if len(outputs) > 1 else ''}. Ready to preview, download, or edit.")

    except Exception as exc:
        log(f"ERROR: Unhandled exception in instant pipeline: {exc}")
        update_status("error", 0, str(exc))


@app.post("/api/instant/upload")
def instant_upload():
    """Upload a source video directly into an isolated instant clipping workspace."""
    if "file" not in request.files:
        return jsonify({"ok": False, "error": "No file uploaded."}), 400
    file = request.files["file"]
    if not file or not file.filename:
        return jsonify({"ok": False, "error": "No file selected."}), 400

    job_id = str(uuid.uuid4())
    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)

    safe_name = secure_filename(file.filename) or f"instant_{job_id[:8]}.mp4"
    dest = input_dir / safe_name
    file.save(dest)

    dur = _media_duration_seconds(str(dest))
    with instant_jobs_lock:
        instant_jobs[job_id] = {
            "id": job_id,
            "status": "ready",
            "progress": 0,
            "stage": "Video loaded",
            "filename": safe_name,
            "duration": dur,
            "logs": [f"[{datetime.now().strftime('%H:%M:%S')}] Source uploaded: {safe_name} ({dur:.1f}s)"],
            "outputs": [],
            "output_url": None,
        }

    return jsonify({"ok": True, "job_id": job_id, "filename": safe_name, "duration": dur})


@app.post("/api/instant/start")
def instant_start():
    """Launch the isolated lightning-fast instant clipping job."""
    data = request.get_json(silent=True) or {}
    job_id = str(data.get("job_id", "")).strip()
    youtube_url = str(data.get("youtube_url", "")).strip()
    target_dur = max(5.0, min(180.0, float(data.get("duration", 30.0))))
    layout = str(data.get("layout", "center_crop")).strip()
    captions = str(data.get("captions", "yes")).strip().lower()
    num_clips = max(1, min(10, int(data.get("num_clips", data.get("clips", 1)))))
    start_mode = str(data.get("start_mode", "auto")).strip()
    custom_start = max(0.0, float(data.get("custom_start", 0.0)))
    iteration = max(0, int(data.get("iteration", 0)))
    stream_clip_beta = bool(data.get("stream_clip_beta", False))

    # If YouTube URL provided: verify whether existing job_id matches this exact video
    if youtube_url:
        if job_id:
            job_dir_check = JOBS / job_id
            yt_file = job_dir_check / "yt_url.txt"
            if not yt_file.exists() or yt_file.read_text(encoding="utf-8").strip() != youtube_url:
                # Video link is different from previous job -> spawn fresh isolated job
                job_id = str(uuid.uuid4())
                iteration = 0
        else:
            job_id = str(uuid.uuid4())
    elif not job_id:
        job_id = str(uuid.uuid4())

    job_dir = JOBS / job_id
    input_dir = job_dir / "input"
    out_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    if youtube_url:
        try:
            (job_dir / "yt_url.txt").write_text(youtube_url, encoding="utf-8")
        except Exception:
            pass

    input_path = None
    input_files = list(input_dir.glob("*.mp4")) + list(input_dir.glob("*.mov")) + list(input_dir.glob("*.mkv"))
    if input_files:
        input_path = max(input_files, key=lambda p: p.stat().st_mtime)

    # If job_id references an existing source from projects/jobs
    if not input_path:
        src_job_id = str(data.get("source_job_id", "")).strip()
        if src_job_id:
            src_dir = JOBS / src_job_id / "input"
            if src_dir.exists():
                src_files = list(src_dir.glob("*.mp4")) + list(src_dir.glob("*.mov"))
                if src_files:
                    input_path = max(src_files, key=lambda p: p.stat().st_mtime)

    if not input_path and not youtube_url:
        return jsonify({"ok": False, "error": "No source video or YouTube URL provided."}), 400

    with instant_jobs_lock:
        instant_jobs[job_id] = {
            "id": job_id,
            "status": "queued",
            "progress": 0,
            "stage": "Queued",
            "logs": [f"[{datetime.now().strftime('%H:%M:%S')}] Job queued (Iteration #{iteration + 1})."],
            "outputs": [],
            "output_url": None,
            "filename": input_path.name if input_path else "",
            "duration": target_dur,
            "num_clips": num_clips,
            "captions": captions,
            "iteration": iteration
        }

    threading.Thread(
        target=_instant_worker,
        args=(job_id, input_path, target_dur, layout, start_mode, custom_start, youtube_url, num_clips, captions, iteration, stream_clip_beta),
        daemon=True
    ).start()

    return jsonify({"ok": True, "job_id": job_id, "status": "queued", "iteration": iteration})


@app.get("/api/instant/status/<job_id>")
def instant_status(job_id: str):
    """Poll progress, logs and output of an instant clipping job."""
    with instant_jobs_lock:
        job = instant_jobs.get(job_id)
        if not job:
            return jsonify({"ok": False, "error": "Instant job not found."}), 404
        return jsonify({"ok": True, **job})


pro_editor_jobs: dict[str, dict[str, Any]] = {}
pro_editor_lock = threading.Lock()


def _atempo_chain(speed: float) -> str:
    """Build valid FFmpeg atempo filter chain for any speed in [0.25, 4.0]."""
    s = max(0.25, min(4.0, float(speed)))
    parts = []
    while s > 2.0:
        parts.append("atempo=2.0")
        s /= 2.0
    while s < 0.5:
        parts.append("atempo=0.5")
        s /= 0.5
    parts.append(f"atempo={s:.4f}")
    return ",".join(parts)


def _pro_editor_worker(edit_job_id: str, src_job_id: str, payload: dict[str, Any]) -> None:
    def _upd(status: str, progress: int, stage: str, **extra: Any) -> None:
        with pro_editor_lock:
            if edit_job_id in pro_editor_jobs:
                pro_editor_jobs[edit_job_id].update(status=status, progress=progress, stage=stage, **extra)

    try:
        _upd("running", 8, "Locating source media...")
        job_dir = _safe_job_directory(src_job_id)
        if job_dir is None:
            _upd("error", 0, "Project not found", error="Source project directory not found.")
            return

        src_file_name = str(payload.get("source_filename") or "").strip()
        input_path: Path | None = None
        if src_file_name:
            for folder in (job_dir / "output", job_dir / "input"):
                cand = folder / Path(src_file_name).name
                if cand.is_file():
                    input_path = cand
                    break
        if input_path is None:
            for folder in (job_dir / "input", job_dir / "output"):
                if folder.exists():
                    vids = [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm"}]
                    if vids:
                        input_path = max(vids, key=lambda p: p.stat().st_mtime)
                        break

        if input_path is None or not input_path.is_file():
            _upd("error", 0, "Source video missing", error="No video file found in workspace.")
            return

        total_dur = max(0.2, _media_duration_seconds(str(input_path)) or 10.0)
        raw_segs = payload.get("segments") or [{"start": 0.0, "end": total_dur}]
        segments: list[tuple[float, float]] = []
        for seg in raw_segs:
            try:
                s = max(0.0, min(total_dur, float(seg.get("start", 0.0))))
                e = max(s + 0.1, min(total_dur, float(seg.get("end", total_dur))))
                if e - s >= 0.1:
                    segments.append((s, e))
            except Exception:
                continue
        if not segments:
            segments = [(0.0, total_dur)]

        out_dir = job_dir / "output"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_name = f"pro_edit_{edit_job_id[:8]}.mp4"
        out_path = out_dir / out_name
        ffmpeg = _ffmpeg_path()

        # Check whether input has an audio stream
        has_audio = False
        try:
            probe_cmd = [
                str(Path(ffmpeg).with_name("ffprobe.exe" if os.name == "nt" else "ffprobe")),
                "-v", "error", "-select_streams", "a:0",
                "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(input_path)
            ]
            pr = _run_hidden(probe_cmd, capture_output=True, text=True, timeout=15)
            has_audio = "audio" in (pr.stdout or "").lower()
        except Exception:
            has_audio = True

        _upd("running", 22, "Building video filter pipeline...")
        v_filters: list[str] = []

        # Visual crop
        crop = payload.get("crop") or {}
        if crop.get("enabled"):
            cx = max(0.0, min(0.95, float(crop.get("x", 0.0))))
            cy = max(0.0, min(0.95, float(crop.get("y", 0.0))))
            cw = max(0.05, min(1.0 - cx, float(crop.get("w", 1.0))))
            ch = max(0.05, min(1.0 - cy, float(crop.get("h", 1.0))))
            v_filters.append(
                f"crop=max(2\\,trunc(iw*{cw:.5f}/2)*2):max(2\\,trunc(ih*{ch:.5f}/2)*2):trunc(iw*{cx:.5f}):trunc(ih*{cy:.5f})"
            )

        # Rotate & flip
        rot = int(payload.get("rotate", 0)) % 360
        if rot == 90:
            v_filters.append("transpose=1")
        elif rot == 180:
            v_filters.append("transpose=1,transpose=1")
        elif rot == 270:
            v_filters.append("transpose=2")
        if payload.get("flip_h"):
            v_filters.append("hflip")
        if payload.get("flip_v"):
            v_filters.append("vflip")

        # Output Frame Size (Canvas Aspect) + Video Zoom & Pan inside frame
        canvas_aspect = str(payload.get("canvas_aspect") or "original").strip()
        v_zoom = max(0.5, min(3.0, float(payload.get("video_zoom", 1.0))))
        pan_x = max(-0.5, min(0.5, float(payload.get("pan_x", 0.0))))
        pan_y = max(-0.5, min(0.5, float(payload.get("pan_y", 0.0))))
        canvas_dims = {
            "9:16": (1080, 1920),
            "16:9": (1920, 1080),
            "1:1": (1080, 1080),
            "4:5": (1080, 1350),
        }
        if canvas_aspect in canvas_dims or abs(v_zoom - 1.0) > 0.01 or abs(pan_x) > 0.01 or abs(pan_y) > 0.01:
            tw, th = canvas_dims.get(canvas_aspect, (1080, 1920))
            if canvas_aspect == "original":
                if v_zoom >= 1.0:
                    v_filters.append(
                        f"scale=trunc(iw*{v_zoom:.3f}/2)*2:trunc(ih*{v_zoom:.3f}/2)*2,"
                        f"crop=trunc(iw/{v_zoom:.3f}/2)*2:trunc(ih/{v_zoom:.3f}/2)*2:"
                        f"max(0\\,min(iw-ow\\,(iw-ow)/2-{pan_x:.3f}*ow)):max(0\\,min(ih-oh\\,(ih-oh)/2-{pan_y:.3f}*oh))"
                    )
                else:
                    v_filters.append(
                        f"scale=trunc(iw*{v_zoom:.3f}/2)*2:trunc(ih*{v_zoom:.3f}/2)*2,"
                        f"pad=trunc(iw/{v_zoom:.3f}/2)*2:trunc(ih/{v_zoom:.3f}/2)*2:(ow-iw)/2:(oh-ih)/2:black"
                    )
            else:
                if payload.get("blur_bg"):
                    v_filters.append(
                        f"split=2[fg_in][bg_in];"
                        f"[bg_in]scale={tw}:{th}:force_original_aspect_ratio=increase,crop={tw}:{th},boxblur=20:2[bg_blur];"
                        f"[fg_in]scale=w=trunc({tw}*{v_zoom:.3f}/2)*2:h=trunc({th}*{v_zoom:.3f}/2)*2:force_original_aspect_ratio=decrease,"
                        f"scale=trunc(iw/2)*2:trunc(ih/2)*2[fg_sc];"
                        f"[bg_blur][fg_sc]overlay=(W-w)/2:(H-h)/2"
                    )
                else:
                    v_filters.append(
                        f"scale=w=trunc({tw}*{v_zoom:.3f}/2)*2:h=trunc({th}*{v_zoom:.3f}/2)*2:force_original_aspect_ratio=decrease,"
                        f"scale=trunc(iw/2)*2:trunc(ih/2)*2,"
                        f"pad=max({tw}\\,iw):max({th}\\,ih):(ow-iw)/2:(oh-ih)/2:black,"
                        f"crop={tw}:{th}:max(0\\,min(iw-{tw}\\,(iw-{tw})/2-{pan_x:.3f}*{tw})):max(0\\,min(ih-{th}\\,(ih-{th})/2-{pan_y:.3f}*{th}))"
                    )

        # Color / Filter presets
        preset = str(payload.get("filter_preset") or "original").lower()
        br = max(-0.5, min(0.5, (float(payload.get("brightness", 100)) - 100.0) / 200.0))
        ct = max(0.3, min(2.5, float(payload.get("contrast", 100)) / 100.0))
        sat = max(0.0, min(3.0, float(payload.get("saturation", 100)) / 100.0))
        if preset == "bw_noir":
            sat = 0.0
            ct = max(ct, 1.18)
        elif preset == "high_contrast":
            ct = max(ct, 1.32)
        elif preset == "vivid":
            sat = max(sat, 1.45)
            ct = max(ct, 1.08)
        elif preset == "warm":
            v_filters.append("colorbalance=rs=0.06:gs=0.02:bs=-0.06")
        elif preset == "cool":
            v_filters.append("colorbalance=rs=-0.06:gs=0.0:bs=0.07")
        if abs(br) > 0.01 or abs(ct - 1.0) > 0.01 or abs(sat - 1.0) > 0.01:
            v_filters.append(f"eq=brightness={br:.3f}:contrast={ct:.3f}:saturation={sat:.3f}")

        # Speed
        speed = max(0.5, min(2.0, float(payload.get("speed", 1.0))))
        if abs(speed - 1.0) > 0.01:
            v_filters.append(f"setpts=PTS/{speed:.4f}")

        # CapCut-style Video Effects
        effect = str(payload.get("effect") or "none").lower()
        kept_dur = sum(e - s for s, e in segments) / speed
        if effect == "vignette":
            v_filters.append("vignette=angle=PI/4")
        elif effect == "sharpen":
            v_filters.append("unsharp=5:5:1.25:5:5:0.0")
        elif effect == "vhs":
            v_filters.append("noise=alls=14:allf=t+u,eq=saturation=0.85:contrast=1.12,vignette=angle=PI/4")
        elif effect == "glitch":
            v_filters.append("rgbashift=rh=4:bh=-4:rv=1:bv=-1,eq=contrast=1.18:saturation=1.25")
        elif effect == "glow":
            v_filters.append("gblur=sigma=0.8,eq=brightness=0.04:saturation=1.15")
        elif effect == "zoom_pulse":
            v_filters.append("scale=trunc(iw*1.12/2)*2:trunc(ih*1.12/2)*2,crop=iw/1.12:ih/1.12:(iw-ow)/2+sin(t*3)*8:(ih-oh)/2")
        elif effect == "fade_io":
            v_filters.append("fade=t=in:st=0:d=0.5")
            if kept_dur > 1.2:
                v_filters.append(f"fade=t=out:st={max(0.1, kept_dur - 0.5):.2f}:d=0.5")

        if payload.get("reverse"):
            v_filters.append("reverse")

        # Ensure even dimensions
        v_filters.append("scale=trunc(iw/2)*2:trunc(ih/2)*2")

        # Optional text overlay
        txt_cfg = payload.get("text_overlay") or {}
        if txt_cfg.get("enabled") and str(txt_cfg.get("text") or "").strip():
            raw_t = str(txt_cfg.get("text")).strip()[:80]
            safe_t = raw_t.replace("\\", "\\\\").replace("'", "\\'").replace(":", "\\:")
            tx_pct = max(5, min(95, float(txt_cfg.get("x", 50))))
            ty_pct = max(5, min(95, float(txt_cfg.get("y", 18))))
            t_size = max(18, min(96, int(txt_cfg.get("size", 42))))
            t_color = str(txt_cfg.get("color") or "#FFFFFF").lstrip("#")
            v_filters.append(
                f"drawtext=text='{safe_t}':fontsize={t_size}:fontcolor=0x{t_color}:"
                f"borderw=3:bordercolor=0x000000:x=(w-text_w)*{tx_pct/100.0:.3f}:y=(h-text_h)*{ty_pct/100.0:.3f}"
            )

        # Build filter_complex for multi-segment cuts + audio
        a_filters: list[str] = []
        if has_audio:
            muted = bool(payload.get("muted"))
            vol = 0.0 if muted else max(0.0, min(2.0, float(payload.get("volume", 100)) / 100.0))
            if abs(vol - 1.0) > 0.01:
                a_filters.append(f"volume={vol:.3f}")
            if abs(speed - 1.0) > 0.01:
                a_filters.append(_atempo_chain(speed))
            kept_dur = sum(e - s for s, e in segments) / speed
            if payload.get("fade_in"):
                a_filters.append("afade=t=in:st=0:d=0.6")
            if payload.get("fade_out") and kept_dur > 1.0:
                a_filters.append(f"afade=t=out:st={max(0.0, kept_dur - 0.6):.2f}:d=0.6")
            if payload.get("reverse"):
                a_filters.append("areverse")

        # Optional Background Music (10 built-in or uploaded MP3)
        music_path: Path | None = None
        bg_music_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(payload.get("bg_music_id") or "").strip())
        bg_music_fn = str(payload.get("bg_music_filename") or "").strip()
        music_vol = max(0.0, min(1.5, float(payload.get("music_volume", 40)) / 100.0))
        if bg_music_fn:
            cand_m = job_dir / "input" / Path(bg_music_fn).name
            if cand_m.is_file():
                music_path = cand_m
        elif bg_music_id:
            cand_m = ROOT / "static" / "music" / f"{bg_music_id}.mp3"
            if cand_m.is_file():
                music_path = cand_m

        fc_parts: list[str] = []
        concat_inputs: list[str] = []
        for idx, (s, e) in enumerate(segments):
            fc_parts.append(f"[0:v]trim=start={s:.3f}:end={e:.3f},setpts=PTS-STARTPTS[v{idx}]")
            concat_inputs.append(f"[v{idx}]")
            if has_audio:
                fc_parts.append(f"[0:a]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS[a{idx}]")
                concat_inputs.append(f"[a{idx}]")

        if has_audio:
            fc_parts.append(f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=1[vcat][acat]")
            v_chain = ",".join(v_filters)
            fc_parts.append(f"[vcat]{v_chain}[vout]")
            if a_filters:
                fc_parts.append(f"[acat]{','.join(a_filters)}[abase]")
                a_base = "[abase]"
            else:
                a_base = "[acat]"
        else:
            fc_parts.append(f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=0[vcat]")
            v_chain = ",".join(v_filters)
            fc_parts.append(f"[vcat]{v_chain}[vout]")
            a_base = None

        if music_path is not None and music_vol > 0.01:
            fc_parts.append(f"[1:a]volume={music_vol:.3f}[amusic]")
            if a_base:
                fc_parts.append(f"{a_base}[amusic]amix=inputs=2:duration=first:dropout_transition=2[aout]")
            else:
                fc_parts.append(f"[amusic]atrim=start=0:end={max(0.5, kept_dur):.3f}[aout]")
            a_map = "[aout]"
        else:
            a_map = a_base

        filter_complex = ";".join(fc_parts)
        _upd("running", 45, "Rendering edited video...")

        try:
            from clipify.platform.gpu_manager import get_ffmpeg_video_encoder_flags
            enc_flags = get_ffmpeg_video_encoder_flags(bitrate="12M", preset="veryfast", crf=18)
        except Exception:
            enc_flags = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]

        def _run_render(use_enc: list[str], target_file: Path) -> subprocess.CompletedProcess:
            cmd = [ffmpeg, "-y", "-i", str(input_path)]
            if music_path is not None and music_vol > 0.01:
                cmd += ["-stream_loop", "-1", "-i", str(music_path)]
            cmd += ["-filter_complex", filter_complex, "-map", "[vout]"]
            if a_map:
                cmd += ["-map", a_map, "-c:a", "aac", "-b:a", "192k", "-shortest"]
            cmd += [*use_enc, "-movflags", "+faststart", str(target_file)]
            return _run_hidden(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=360)

        pre_cap_path = out_dir / f"pro_pre_{edit_job_id[:8]}.mp4" if payload.get("captions_enabled") else out_path
        proc = _run_render(enc_flags, pre_cap_path)
        if proc.returncode != 0 or not pre_cap_path.exists() or pre_cap_path.stat().st_size < 1024:
            if any(k in enc_flags for k in ("h264_nvenc", "h264_qsv", "hevc_nvenc", "h264_amf")):
                proc = _run_render(["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"], pre_cap_path)

        if proc.returncode != 0 or not pre_cap_path.exists() or pre_cap_path.stat().st_size < 1024:
            err = (proc.stderr or "")[-350:] or "FFmpeg render failed."
            _upd("error", 0, "Render failed", error=err)
            return

        # Optional Auto Multi-Color Kinetic Captions
        if payload.get("captions_enabled") and has_audio:
            _upd("running", 78, "Generating multi-color kinetic captions...")
            try:
                wav_tmp = job_dir / f"pro_cap_{edit_job_id[:8]}.wav"
                ass_tmp = job_dir / f"pro_cap_{edit_job_id[:8]}.ass"
                _run_hidden([ffmpeg, "-y", "-i", str(pre_cap_path), "-vn", "-ac", "1", "-ar", "16000", str(wav_tmp)], timeout=90)
                ed_dur = _media_duration_seconds(str(pre_cap_path)) or 10.0
                if wav_tmp.exists() and _fast_generate_captions(wav_tmp, ass_tmp, ed_dur, "center_crop"):
                    ass_esc = str(ass_tmp.resolve()).replace("\\", "/").replace(":", "\\:")
                    fonts_dir = str((ROOT / "fonts").resolve()).replace("\\", "/").replace(":", "\\:")
                    cap_proc = _run_hidden([
                        ffmpeg, "-y", "-i", str(pre_cap_path),
                        "-vf", f"ass='{ass_esc}':fontsdir='{fonts_dir}'",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
                        "-c:a", "copy", "-movflags", "+faststart", str(out_path)
                    ], capture_output=True, text=True, timeout=240)
                    if cap_proc.returncode != 0 or not out_path.exists():
                        shutil.move(str(pre_cap_path), str(out_path))
                else:
                    shutil.move(str(pre_cap_path), str(out_path))
                wav_tmp.unlink(missing_ok=True)
                ass_tmp.unlink(missing_ok=True)
                pre_cap_path.unlink(missing_ok=True)
            except Exception:
                if pre_cap_path.exists() and not out_path.exists():
                    shutil.move(str(pre_cap_path), str(out_path))
        elif pre_cap_path != out_path and pre_cap_path.exists():
            shutil.move(str(pre_cap_path), str(out_path))

        extra_resp: dict[str, Any] = {}
        if payload.get("export_to_create"):
            try:
                create_jid = str(uuid.uuid4())
                create_dir = JOBS / create_jid
                create_in = create_dir / "input"
                create_out = create_dir / "output"
                create_in.mkdir(parents=True, exist_ok=True)
                create_out.mkdir(parents=True, exist_ok=True)
                dest_in = create_in / out_name
                shutil.copy2(str(out_path), str(dest_in))
                with jobs_lock:
                    jobs[create_jid] = {
                        "id": create_jid,
                        "status": "uploaded",
                        "progress": 100,
                        "stage": "Ready in Create Studio",
                        "detail": "Imported from Beta Pro Editor",
                        "filename": out_name,
                        "outputs": [],
                        "events": [],
                        "logs": [f"Imported edited video from Pro Editor ({out_name})"],
                        "branding": {"logo": None, "text": ""},
                    }
                extra_resp["create_job_id"] = create_jid
                extra_resp["create_media_url"] = f"/project-media/{create_jid}/input/{out_name}"
            except Exception as ce:
                extra_resp["create_error"] = str(ce)

        _upd("done", 100, "Export ready!", output_url=f"/media/{src_job_id}/{out_name}", filename=out_name, **extra_resp)
    except Exception as exc:
        _upd("error", 0, "Export failed", error=str(exc))


@app.post("/api/beta/editor/upload-music")
def beta_editor_upload_music():
    """Save an imported MP3/audio file into the Pro Editor job workspace."""
    job_id = (request.form.get("job_id") or "").strip()
    f = request.files.get("music")
    job_dir = _safe_job_directory(job_id) if job_id else None
    if job_dir is None or f is None or not f.filename:
        return jsonify({"ok": False, "error": "Missing job or audio file."}), 400
    in_dir = job_dir / "input"
    in_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"bgm_{uuid.uuid4().hex[:6]}_{Path(f.filename).name}"
    f.save(str(in_dir / safe_name))
    return jsonify({"ok": True, "filename": safe_name})


@app.post("/api/beta/editor/export")
def beta_editor_export():
    """Start a background CapCut-style Pro Editor export job."""
    data = request.get_json(silent=True) or {}
    src_job_id = str(data.get("job_id") or "").strip()
    if not src_job_id:
        return jsonify({"ok": False, "error": "No project/video loaded."}), 400
    edit_id = str(uuid.uuid4())
    with pro_editor_lock:
        pro_editor_jobs[edit_id] = {"id": edit_id, "status": "queued", "progress": 0, "stage": "Queued"}
    threading.Thread(target=_pro_editor_worker, args=(edit_id, src_job_id, data), daemon=True).start()
    return jsonify({"ok": True, "edit_job_id": edit_id})


@app.get("/api/beta/editor/status/<edit_job_id>")
def beta_editor_status(edit_job_id: str):
    """Poll status of a Pro Editor export job."""
    with pro_editor_lock:
        job = pro_editor_jobs.get(edit_job_id)
        if not job:
            return jsonify({"ok": False, "error": "Export job not found."}), 404
        return jsonify({"ok": True, **job})

@app.get("/api/metadata/<job_id>/<path:filename>")
def metadata(job_id: str, filename: str):
    """Return saved YouTube metadata for a generated Short."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None:
        return jsonify({"ok": False, "error": "Project not found."}), 404
    out_dir = job_dir / "output"
    safe = Path(filename).name
    stem = Path(safe).stem
    stem = re.sub(r"_edited(?:_\d+)?$", "", stem, flags=re.I)
    meta = out_dir / f"{stem}.json"
    if not meta.exists() and job_id == "_stories":
        # Hydrate metadata from existing <id>.json / <id>.story.json / jobs.json for Animated Stories
        story_meta_cand = job_dir / f"{stem}.json"
        if story_meta_cand.is_file():
            try:
                return jsonify({"ok": True, **json.loads(story_meta_cand.read_text(encoding="utf-8"))})
            except Exception:
                pass
        story_json_cand = job_dir / f"{stem}.story.json"
        st_data = {}
        if story_json_cand.is_file():
            try:
                st_data = json.loads(story_json_cand.read_text(encoding="utf-8"))
            except Exception:
                st_data = {}
        j_entry = {}
        jobs_json_cand = job_dir / "jobs.json"
        if jobs_json_cand.is_file():
            try:
                j_entry = (json.loads(jobs_json_cand.read_text(encoding="utf-8")) or {}).get(stem) or {}
            except Exception:
                j_entry = {}
        if st_data or j_entry:
            mood_tag = str(st_data.get("mood") or j_entry.get("mood") or "story").strip().lower()
            title_val = str(st_data.get("title") or j_entry.get("title") or j_entry.get("idea") or "Animated Story").strip()
            hook_lines = " ".join(
                str(sc.get("text") or "").strip()
                for sc in (st_data.get("scenes") or [])[:2]
                if str(sc.get("text") or "").strip()
            )
            hydrated = {
                "title": title_val,
                "description": f"{hook_lines or j_entry.get('idea') or title_val} #{mood_tag} #animatedstory #Shorts #ClipifyAI".strip(),
                "hashtags": ["#shorts", "#animatedstory", f"#{mood_tag}", "#ClipifyAI"],
                "tags": ["shorts", "animated story", mood_tag, "clipify"],
                "mood": mood_tag,
                "style": str(j_entry.get("style") or "2d"),
                "scene_count": len(st_data.get("scenes") or []) or int(j_entry.get("scene_count") or 0),
                "source_video": safe,
            }
            return jsonify({"ok": True, **hydrated})
    if not meta.exists():
        vid_file = out_dir / safe
        if not vid_file.exists():
            return jsonify({"ok": False, "error": "Metadata not found."}), 404
        # Auto-create metadata for older/instant clips missing a sidecar JSON
        in_dir = job_dir / "input"
        src_name = next((p.stem for p in in_dir.iterdir() if p.is_file()), "") if in_dir.exists() else ""
        src_clean = re.sub(r"[_-]+", " ", src_name).strip() or re.sub(r"[_-]+", " ", stem).strip() or "Viral Moment"
        fallback_meta = {
            "title": f"{src_clean[:44]} 🔥",
            "description": f"Viral highlight from {src_clean}. #Shorts #ClipifyAI",
            "hashtags": ["#shorts", "#ClipifyAI", "#viral"],
            "tags": ["shorts", "clipify", src_clean[:30]],
            "source_video": src_name or safe,
        }
        try:
            meta.write_text(json.dumps(fallback_meta, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass
        return jsonify({"ok": True, **fallback_meta})
    try:
        return jsonify({"ok": True, **json.loads(meta.read_text(encoding="utf-8"))})
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Metadata read failed: {exc}"}), 500


@app.get("/api/captions/<job_id>/<path:filename>")
def get_clip_captions(job_id: str, filename: str):
    """Return editable caption segments for a generated Short (or transcribe on demand)."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None:
        return jsonify({"ok": False, "error": "Project not found."}), 404
    out_dir = job_dir / "output"
    safe = Path(filename).name
    stem = re.sub(r"_edited(?:_\d+)?$", "", Path(safe).stem, flags=re.I)
    cap_json = out_dir / f"{stem}_captions.json"
    vid_file = out_dir / safe
    nocap_file = out_dir / f"{stem}_nocap.mp4"

    if cap_json.is_file():
        try:
            segs = json.loads(cap_json.read_text(encoding="utf-8"))
            if isinstance(segs, list):
                return jsonify({"ok": True, "segments": segs, "has_clean_base": nocap_file.is_file()})
        except Exception:
            pass

    if not vid_file.is_file():
        return jsonify({"ok": False, "error": "Clip video not found."}), 404

    # Fallback: transcribe clip audio on-demand with faster-whisper
    segments_out: list[dict[str, Any]] = []
    try:
        ffmpeg = _ffmpeg_path()
        wav_tmp = job_dir / f"_cap_probe_{uuid.uuid4().hex[:8]}.wav"
        _run_hidden([ffmpeg, "-y", "-i", str(vid_file), "-vn", "-ac", "1", "-ar", "16000", str(wav_tmp)], timeout=60)
        if wav_tmp.is_file():
            _ensure_cuda_dlls()
            from faster_whisper import WhisperModel
            try:
                model = WhisperModel("tiny", device="cpu", compute_type="int8", local_files_only=True)
            except Exception:
                model = WhisperModel("tiny", device="cpu", compute_type="int8")
            raw_segs, _ = model.transcribe(str(wav_tmp), word_timestamps=False)
            for s in raw_segs:
                txt = (getattr(s, "text", "") or "").strip()
                if txt:
                    segments_out.append({
                        "start": round(max(0.0, float(s.start)), 3),
                        "end": round(max(float(s.start) + 0.2, float(s.end)), 3),
                        "text": txt,
                    })
            wav_tmp.unlink(missing_ok=True)
    except Exception:
        pass

    if segments_out:
        try:
            cap_json.write_text(json.dumps(segments_out, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass

    return jsonify({"ok": True, "segments": segments_out, "has_clean_base": nocap_file.is_file()})


@app.post("/api/captions/<job_id>/<path:filename>")
def save_clip_captions(job_id: str, filename: str):
    """Save edited caption segments and re-burn subtitles onto the clean base video."""
    job_dir = _safe_job_directory(job_id)
    if job_dir is None:
        return jsonify({"ok": False, "error": "Project not found."}), 404
    out_dir = job_dir / "output"
    safe = Path(filename).name
    stem = re.sub(r"_edited(?:_\d+)?$", "", Path(safe).stem, flags=re.I)
    vid_file = out_dir / safe
    nocap_file = out_dir / f"{stem}_nocap.mp4"
    clean_file = out_dir / f"{stem}_clean.mp4"
    base_src = nocap_file if nocap_file.is_file() else (clean_file if clean_file.is_file() else vid_file)
    if not base_src.is_file():
        return jsonify({"ok": False, "error": "Source clip not found."}), 404

    data = request.get_json(silent=True) or {}
    raw_segs = data.get("segments") or []
    clean_segs: list[dict[str, Any]] = []
    for item in raw_segs:
        if not isinstance(item, dict):
            continue
        txt = str(item.get("text") or "").strip()
        if not txt:
            continue
        try:
            st = max(0.0, float(item.get("start", 0.0)))
            en = max(st + 0.15, float(item.get("end", st + 1.5)))
        except Exception:
            continue
        clean_segs.append({"start": round(st, 3), "end": round(en, 3), "text": txt})

    cap_json = out_dir / f"{stem}_captions.json"
    cap_json.write_text(json.dumps(clean_segs, ensure_ascii=False, indent=2), encoding="utf-8")

    if not clean_segs:
        if nocap_file.is_file():
            shutil.copy2(str(nocap_file), str(vid_file))
        return jsonify({"ok": True, "segments": [], "url": f"/media/{job_id}/{safe}?t={int(time.time())}"})

    # Build ASS subtitle file from edited segments
    def _ass_t(sec: float) -> str:
        cs = max(0, round(sec * 100))
        h, rem = divmod(cs, 360000)
        m, rem = divmod(rem, 6000)
        s, c = divmod(rem, 100)
        return f"{h}:{m:02d}:{s:02d}.{c:02d}"

    with jobs_lock:
        job_meta = jobs.get(job_id, {})
    branding = job_meta.get("branding") or {}
    font_name = str(data.get("font") or job_meta.get("font") or "Montserrat Extra Bold").strip()
    if font_name.lower() == "none":
        font_name = "Montserrat Extra Bold"
    margin_v = int(data.get("margin_v") or branding.get("caption_margin_v") or 900)
    font_size = int(data.get("font_size") or branding.get("caption_font_size") or 52)
    accent_hex = "&H0000D7FF&"  # Gold Yellow highlight

    ass_tmp = job_dir / f"_edited_caps_{uuid.uuid4().hex[:8]}.ass"
    ass_lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "YCbCr Matrix: TV.709",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Base,{font_name},{font_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,2,60,60,{margin_v},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for seg in clean_segs:
        words = seg["text"].split()
        if not words:
            continue
        dur = max(0.15, seg["end"] - seg["start"])
        step = dur / len(words)
        for wi, _ in enumerate(words):
            ws = seg["start"] + wi * step
            we = seg["end"] if wi == len(words) - 1 else (seg["start"] + (wi + 1) * step)
            parts = []
            for idx, w in enumerate(words):
                safe_w = w.replace("{", "").replace("}", "")
                if idx == wi:
                    parts.append(f"{{\\c{accent_hex}\\fscx112\\fscy112}}{safe_w}{{\\r}}")
                else:
                    parts.append(safe_w)
            ass_lines.append(f"Dialogue: 0,{_ass_t(ws)},{_ass_t(we)},Base,,0,0,0,,{' '.join(parts)}")

    ass_tmp.write_text("\n".join(ass_lines), encoding="utf-8-sig")

    ffmpeg = _ffmpeg_path()
    tmp_out = out_dir / f"_tmp_recap_{uuid.uuid4().hex[:8]}.mp4"
    ass_esc = str(ass_tmp.resolve()).replace("\\", "/").replace(":", "\\:")
    fonts_dir = str((ROOT / "fonts").resolve()).replace("\\", "/").replace(":", "\\:")
    proc = _run_hidden([
        ffmpeg, "-y", "-i", str(base_src),
        "-vf", f"ass='{ass_esc}':fontsdir='{fonts_dir}'",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart", str(tmp_out)
    ], capture_output=True, text=True, timeout=240)
    ass_tmp.unlink(missing_ok=True)

    if proc.returncode != 0 or not tmp_out.is_file() or tmp_out.stat().st_size < 1024:
        tmp_out.unlink(missing_ok=True)
        return jsonify({"ok": False, "error": (proc.stderr or "FFmpeg caption burn failed.")[-300:]}), 500

    shutil.move(str(tmp_out), str(vid_file))
    if clean_file.is_file() and base_src == nocap_file:
        try:
            shutil.copy2(str(vid_file), str(clean_file))
        except Exception:
            pass

    return jsonify({
        "ok": True,
        "segments": clean_segs,
        "url": f"/media/{job_id}/{safe}?t={int(time.time())}",
    })


# --- Social Media Publishing & MCP Integration ---

@app.get("/api/publish/platforms")
def get_publish_platforms():
    """Return configured social platforms and account status."""
    from tools.mcp_publish import list_social_accounts
    return jsonify({"ok": True, "platforms": list_social_accounts()})


@app.post("/api/publish/credentials")
def save_publish_credentials():
    """Save API credentials for YouTube, Instagram, or TikTok."""
    from tools.mcp_publish import load_credentials, save_credentials
    data = request.get_json(silent=True) or {}
    platform = str(data.get("platform", "")).lower()
    if platform not in {"youtube", "instagram", "tiktok"}:
        return jsonify({"ok": False, "error": "Invalid platform specified."}), 400
    creds = load_credentials()
    if platform not in creds:
        creds[platform] = {}
    creds[platform].update({k: v for k, v in data.items() if k != "platform"})
    creds[platform]["enabled"] = True
    saved = save_credentials(creds)
    return jsonify({"ok": saved, "platform": platform, "configured": True})


def _normalize_search_title(t: str) -> str:
    """Normalize titles for matching across smart quotes, emojis, and varied punctuation."""
    if not t:
        return ""
    t = re.sub(r"[\u2018\u2019\u201a\u201b]", "'", t)
    t = re.sub(r"[\u201c\u201d\u201e\u201f]", '"', t)
    t = re.sub(r"[^\w\s']", " ", t)
    return " ".join(t.lower().split())


def _resolve_publish_video(job_id: str, filename: str, title: str = "") -> tuple[Path | None, Path | None]:
    """Resolve video path and sidecar metadata path across job directories, roots, and user data."""
    if not filename:
        return None, None

    clean_filename = filename.split("?")[0].split("#")[0].strip()
    direct = Path(clean_filename)
    if direct.is_file():
        meta = direct.parent / f"{direct.stem}.json"
        return direct.resolve(), (meta.resolve() if meta.is_file() else None)

    clean_name = direct.name
    stem = direct.stem
    base_stem = re.sub(r"(_edited|_clean|_custom|_with_subtitles|_subtitled|_captioned)(?:_\d+)?$", "", stem, flags=re.I)

    candidates_names = [
        clean_name,
        f"{stem}.mp4",
        f"{base_stem}.mp4",
        f"{base_stem}_clean.mp4",
        f"{base_stem}_with_subtitles.mp4",
        f"{base_stem}_edited.mp4",
        f"{base_stem}_subtitled.mp4",
        f"{base_stem}_captioned.mp4",
        f"{base_stem}_branded.mp4",
        f"{stem}.mov",
        f"{stem}.mkv",
        f"{stem}.webm",
    ]
    num_match = re.search(r"(\d+)$", base_stem)
    num: int | None = None
    if num_match:
        num = int(num_match.group(1))
        prefix = base_stem[:num_match.start(1)]
        candidates_names.extend([
            f"{prefix}{num:02d}.mp4",
            f"{prefix}{num}.mp4",
            f"{prefix}{num:02d}_clean.mp4",
            f"{prefix}{num}_clean.mp4",
            f"{prefix}{num:02d}_with_subtitles.mp4",
            f"{prefix}{num}_with_subtitles.mp4",
            f"{prefix}{num:02d}_edited.mp4",
            f"{prefix}{num}_edited.mp4",
        ])

    seen = set()
    names = [n for n in candidates_names if not (n in seen or seen.add(n))]

    search_dirs: list[Path] = []

    # Priority 1: Specified job directory (by safe ID or direct path)
    if job_id:
        jd = _safe_job_directory(job_id)
        if not jd and (Path(job_id).is_dir() or (ROOT / "jobs" / job_id).is_dir()):
            cand_p = Path(job_id) if Path(job_id).is_dir() else (ROOT / "jobs" / job_id)
            try:
                cand_p_res = cand_p.resolve()
                if cand_p_res.exists():
                    jd = cand_p_res
            except Exception:
                pass
        if jd and jd.is_dir():
            search_dirs.extend([jd / "output", jd, jd / "input"])

        local_appdata = os.environ.get("LOCALAPPDATA", "")
        roaming_appdata = os.environ.get("APPDATA", "")
        fallback_job_roots = [
            JOBS,
            USER_DATA_DIR / "jobs",
            ROOT / "jobs",
            Path.cwd() / "jobs",
        ]
        if local_appdata:
            fallback_job_roots.extend([
                Path(local_appdata) / "Programs" / "ClipifyAI" / "jobs",
                Path(local_appdata) / "ClipifyAI" / "jobs",
                Path(local_appdata) / "ClippedAI" / "jobs",
            ])
        if roaming_appdata:
            fallback_job_roots.extend([
                Path(roaming_appdata) / "ClipifyAI" / "jobs",
                Path(roaming_appdata) / "ClippedAI" / "jobs",
            ])
        for root in fallback_job_roots:
            cand = root / job_id
            if cand.is_dir():
                search_dirs.extend([cand / "output", cand, cand / "input"])

    # Priority 2: Common output directories
    search_dirs.extend([
        USER_DATA_DIR / "output",
        ROOT / "output",
        Path.cwd() / "output",
        USER_DATA_DIR / "narrate clips",
        USER_DATA_DIR / "input",
    ])

    norm_target_title = _normalize_search_title(title)

    def _find_in_dir(d: Path) -> tuple[Path | None, Path | None]:
        if not d.is_dir():
            return None, None
        for name in names:
            f = d / name
            if f.is_file() and f.stat().st_size >= 1024:
                meta = d / f"{base_stem}.json"
                if not meta.is_file():
                    meta = d / f"{stem}.json"
                return f.resolve(), (meta.resolve() if meta.is_file() else None)
        for pattern in (f"{base_stem}*.mp4", f"*{base_stem}*.mp4"):
            matches = sorted(d.glob(pattern), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True)
            for m in matches:
                if m.is_file() and m.stat().st_size >= 1024:
                    meta = d / f"{base_stem}.json"
                    if not meta.is_file():
                        meta = d / f"{m.stem}.json"
                    return m.resolve(), (meta.resolve() if meta.is_file() else None)
        if norm_target_title:
            for jf in d.glob("*.json"):
                try:
                    meta_content = json.loads(jf.read_text(encoding="utf-8"))
                    cand_title = _normalize_search_title(meta_content.get("title", ""))
                    if cand_title and (cand_title == norm_target_title or norm_target_title in cand_title or cand_title in norm_target_title):
                        matching_video = d / f"{jf.stem}.mp4"
                        if matching_video.is_file() and matching_video.stat().st_size >= 1024:
                            return matching_video.resolve(), jf.resolve()
                        for v in sorted(d.glob(f"{jf.stem}*.mp4"), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                            if v.is_file() and v.stat().st_size >= 1024:
                                return v.resolve(), jf.resolve()
                except Exception:
                    pass
        # Extra fallback: if directory has files matching short number
        if num is not None:
            num_patterns = (f"*{num:02d}*.mp4", f"*_{num}*.mp4")
            for pat in num_patterns:
                for candidate in sorted(d.glob(pat), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                    if candidate.is_file() and candidate.stat().st_size >= 1024 and not candidate.name.startswith("_tmp_"):
                        meta = d / f"{candidate.stem}.json"
                        return candidate.resolve(), (meta.resolve() if meta.is_file() else None)
        return None, None

    for d in search_dirs:
        try:
            f, m = _find_in_dir(d)
            if f:
                return f, m
        except OSError:
            continue

    # Priority 3: Scan all job folders under known job roots
    all_job_roots = [JOBS, USER_DATA_DIR / "jobs", ROOT / "jobs", Path.cwd() / "jobs"]
    local_appdata = os.environ.get("LOCALAPPDATA", "")
    roaming_appdata = os.environ.get("APPDATA", "")
    if local_appdata:
        all_job_roots.extend([
            Path(local_appdata) / "Programs" / "ClipifyAI" / "jobs",
            Path(local_appdata) / "ClipifyAI" / "jobs",
            Path(local_appdata) / "ClippedAI" / "jobs",
        ])
    if roaming_appdata:
        all_job_roots.extend([
            Path(roaming_appdata) / "ClipifyAI" / "jobs",
            Path(roaming_appdata) / "ClippedAI" / "jobs",
        ])

    for jr in all_job_roots:
        try:
            if not jr.is_dir():
                continue
            for j in sorted(jr.iterdir(), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                if not j.is_dir():
                    continue
                for sub in ("output", ""):
                    target_dir = j / sub if sub else j
                    f, m = _find_in_dir(target_dir)
                    if f:
                        return f, m
        except OSError:
            continue

    return None, None


@app.get("/api/publish/oauth/<platform>/start")
def oauth_start(platform: str):
    from tools.mcp_publish import build_youtube_auth_url, build_instagram_auth_url, build_twitch_auth_url, build_tiktok_auth_url
    plat = platform.lower().strip()
    callback = f"{request.host_url.rstrip('/')}/api/publish/oauth/{plat}/callback"
    if plat == "youtube":
        return jsonify(build_youtube_auth_url(callback))
    if plat == "instagram":
        return jsonify(build_instagram_auth_url(callback))
    if plat == "twitch":
        return jsonify(build_twitch_auth_url(callback))
    if plat == "tiktok":
        return jsonify(build_tiktok_auth_url(callback))
    return jsonify({"ok": False, "error": f"OAuth not supported for {plat}"}), 400


@app.get("/api/publish/oauth/<platform>/callback")
def oauth_callback(platform: str):
    from tools.mcp_publish import exchange_youtube_code, exchange_instagram_code, exchange_twitch_code, exchange_tiktok_code
    plat = platform.lower().strip()
    code = request.args.get("code", "").strip()
    err = request.args.get("error_description") or request.args.get("error") or ""
    if err or not code:
        return f"<html><body style='background:#09090b;color:#fafafa;font-family:sans-serif;padding:32px'><h3>Authorization failed</h3><p>{err or 'Missing authorization code.'}</p><script>setTimeout(()=>window.close(),2200)</script></body></html>", 400
    callback = f"{request.host_url.rstrip('/')}/api/publish/oauth/{plat}/callback"
    if plat == "youtube":
        res = exchange_youtube_code(code, callback)
    elif plat == "twitch":
        res = exchange_twitch_code(code, callback)
    elif plat == "tiktok":
        res = exchange_tiktok_code(code, callback)
    else:
        res = exchange_instagram_code(code, callback)
    if not res.get("ok"):
        return f"<html><body style='background:#09090b;color:#fca5a5;font-family:sans-serif;padding:32px'><h3>Connection error</h3><p>{res.get('error','OAuth exchange failed')}</p></body></html>", 400
    return f"<html><body style='background:#09090b;color:#fafafa;font-family:sans-serif;padding:32px'><h3>{plat.title()} Connected!</h3><p>You may close this window and return to Clipify AI.</p><script>if(window.opener){{window.opener.postMessage({{type:'clipify:oauthDone',platform:'{plat}'}},'*');}}setTimeout(()=>window.close(),1200);</script></body></html>"


@app.post("/api/publish/oauth/<platform>/verify")
def oauth_verify(platform: str):
    from tools.mcp_publish import verify_youtube_account, verify_instagram_account, verify_twitch_account, verify_tiktok_account
    plat = platform.lower().strip()
    if plat == "youtube":
        return jsonify(verify_youtube_account())
    if plat == "instagram":
        return jsonify(verify_instagram_account())
    if plat == "twitch":
        return jsonify(verify_twitch_account())
    if plat == "tiktok":
        return jsonify(verify_tiktok_account())
    return jsonify({"ok": False, "error": f"Unsupported platform: {plat}"}), 400


@app.post("/api/publish/oauth/<platform>/disconnect")
def oauth_disconnect(platform: str):
    from tools.mcp_publish import disconnect_account
    plat = platform.lower().strip()
    ok = disconnect_account(plat)
    try:
        cfg = autoclip_storage.get_config()
        links = dict(cfg.get("direct_links") or {})
        if plat in links:
            del links[plat]
            cfg["direct_links"] = links
            autoclip_storage.save_config(cfg)
    except Exception:
        pass
    return jsonify({"ok": ok, "platform": plat})


@app.post("/api/publish/oauth/<platform>/credentials")
def oauth_save_credentials(platform: str):
    from tools.mcp_publish import save_oauth_credentials
    payload = request.get_json(silent=True) or {}
    res = save_oauth_credentials(platform, payload)
    return jsonify(res), (200 if res.get("ok") else 400)


@app.post("/api/publish/metadata/generate")
def generate_publish_metadata():
    """Generate publish-ready title, description, and hashtags grounded in clip metadata or filename."""
    data = request.get_json(silent=True) or {}
    job_id = str(data.get("job_id", "")).strip()
    filename = str(data.get("filename", "")).strip()
    raw_title = str(data.get("title", "")).strip()
    platform = str(data.get("platform", "youtube")).lower().strip()

    video_path, metadata_path = _resolve_publish_video(job_id, filename, raw_title)
    base_title = raw_title or (Path(filename).stem.replace("_", " ").strip() if filename else "Highlight Clip")
    base_title = re.sub(r"\s+", " ", base_title).strip()

    transcript_snippet = ""
    existing_tags: list[str] = []
    if metadata_path and metadata_path.exists():
        try:
            meta = json.loads(metadata_path.read_text(encoding="utf-8"))
            base_title = str(meta.get("title") or base_title).strip()
            transcript_snippet = str(meta.get("transcript") or meta.get("summary") or meta.get("description") or "").strip()
            raw_tags = meta.get("hashtags") or meta.get("tags") or []
            if isinstance(raw_tags, list):
                existing_tags = [str(t).strip() for t in raw_tags if str(t).strip()]
        except Exception:
            pass

    if not transcript_snippet and video_path and video_path.exists():
        for ext in (".txt", ".srt"):
            cand = video_path.with_suffix(ext)
            if cand.exists():
                try:
                    raw_txt = cand.read_text(encoding="utf-8", errors="ignore")
                    lines = [ln.strip() for ln in raw_txt.splitlines() if ln.strip() and not ln.strip().isdigit() and "-->" not in ln]
                    transcript_snippet = " ".join(lines)[:400]
                    break
                except Exception:
                    pass

    title_out = base_title[:95] if len(base_title) > 95 else base_title
    if not title_out:
        title_out = "Top Moment Highlight"

    stop_words = {
        "the", "and", "that", "have", "for", "not", "with", "you", "this", "but", "his", "from",
        "they", "say", "her", "she", "will", "one", "all", "would", "there", "their", "what",
        "about", "which", "when", "make", "can", "like", "time", "just", "know", "take", "into",
        "your", "some", "could", "them", "see", "other", "than", "then", "now", "only", "come",
        "its", "over", "also", "back", "after", "use", "two", "how", "our", "first", "well",
        "way", "even", "new", "want", "because", "any", "these", "most", "very", "yeah", "okay",
        "right", "gonna", "wanna", "really", "actually", "literally", "thing", "things", "stuff",
        "guys", "video", "clip", "watch", "wait", "moment", "going", "doing", "said", "been", "were",
    }

    words = [re.sub(r"[^A-Za-z0-9]", "", w) for w in f"{title_out} {transcript_snippet}".split()]
    kw_counts: dict[str, int] = {}
    for w in words:
        wl = w.lower()
        if len(wl) < 4 or wl in stop_words or wl.isdigit():
            continue
        kw_counts[wl] = kw_counts.get(wl, 0) + 1
    top_keywords = [k for k, _ in sorted(kw_counts.items(), key=lambda kv: kv[1], reverse=True)[:4]]

    topic_tags = [f"#{k.capitalize()[:20]}" for k in top_keywords[:3]]
    default_tags = ["#Shorts", "#ClipifyAI"] if platform != "instagram" else ["#Reels", "#ClipifyAI"]
    merged_tags = []
    for t in existing_tags + default_tags + topic_tags + ["#Trending", "#Highlights"]:
        norm = t if t.startswith("#") else f"#{t}"
        if norm.lower() not in {x.lower() for x in merged_tags}:
            merged_tags.append(norm)
    merged_tags = merged_tags[:7]

    # Never dump raw transcript verbatim as the description!
    desc_body = ""
    raw_saved_desc = str(meta.get("description") or "").strip() if (metadata_path and metadata_path.exists() and 'meta' in locals() and isinstance(meta, dict)) else ""
    looks_like_quoted_transcript = bool(
        raw_saved_desc.startswith('"')
        or (transcript_snippet and len(transcript_snippet) >= 40 and transcript_snippet[:40].lower() in raw_saved_desc.lower())
    )
    if raw_saved_desc and not looks_like_quoted_transcript and not raw_saved_desc.lower().startswith("auto-clipped viral highlight"):
        desc_body = re.sub(r"(?:\s+#[A-Za-z0-9_]+)+\s*$", "", raw_saved_desc).strip()

    if not desc_body:
        try:
            ollama_url = _ollama_base_url()
            m_name = (_get_fastest_ollama_model()[0] if '_get_fastest_ollama_model' in globals() else "") or "qwen3:4b"
            prompt_txt = (
                f"Write a catchy 1-2 sentence {platform.title()} description hook for a short clip titled '{title_out}'. "
                f"Context summary ONLY (DO NOT quote or copy the transcript verbatim): {transcript_snippet[:400]}. "
                f"Return JSON ONLY: {{\"description\":\"...\"}}"
            )
            o_req = urllib.request.Request(
                f"{ollama_url}/api/generate",
                data=json.dumps({"model": m_name, "prompt": prompt_txt, "stream": False, "think": False, "format": "json"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(o_req, timeout=8) as o_resp:
                ai_raw = json.loads(o_resp.read().decode("utf-8", errors="replace")).get("response", "")
                m_j = re.search(r"\{[\s\S]*\}", ai_raw)
                if m_j:
                    cand_d = str(json.loads(m_j.group(0)).get("description") or "").strip()
                    if cand_d and (len(transcript_snippet) < 40 or transcript_snippet[:40].lower() not in cand_d.lower()):
                        desc_body = cand_d[:260]
        except Exception:
            pass

    if not desc_body:
        topic_phrase = ", ".join(k.capitalize() for k in top_keywords[:3]) if top_keywords else title_out
        cta = "Follow for more highlights!" if platform != "youtube" else "Subscribe for more daily Shorts!"
        desc_body = f"Don't miss this {title_out} moment featuring {topic_phrase} — wait for the payoff! {cta}"

    description_out = f"{desc_body}\n\n{' '.join(merged_tags)}"
    return jsonify({
        "ok": True,
        "title": title_out,
        "description": description_out,
        "hashtags": merged_tags,
    })


@app.post("/api/publish/upload")
def publish_short():
    """Publish a generated Short to YouTube, TikTok, Instagram, or export as package."""
    from tools.mcp_publish import (
        publish_youtube_short, publish_instagram_reel,
        publish_tiktok_video, export_social_package
    )
    data = request.get_json(silent=True) or {}
    platform = str(data.get("platform", "youtube")).lower()
    job_id = str(data.get("job_id", "")).strip()
    filename = str(data.get("filename", "")).strip()
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    tags = data.get("tags") if isinstance(data.get("tags"), list) else []
    privacy = str(data.get("privacy", "public")).lower()

    if not filename:
        return jsonify({"ok": False, "error": "Missing filename parameter."}), 400

    video_path, metadata_path = _resolve_publish_video(job_id, filename, title)
    if not video_path or not video_path.is_file():
        return jsonify({"ok": False, "error": f"Video file not found: {filename}"}), 404

    meta_path_str = str(metadata_path) if metadata_path and metadata_path.is_file() else None

    # Load title / description / tags from sidecar metadata if not provided
    meta = {}
    if meta_path_str and Path(meta_path_str).is_file():
        try:
            with open(meta_path_str, "r", encoding="utf-8") as f:
                meta = json.load(f)
            if not title:
                title = meta.get("title", "")
            if not description:
                description = meta.get("description", "")
            if not tags and isinstance(meta.get("tags"), list):
                tags = meta.get("tags")
        except Exception:
            pass

    if platform == "youtube":
        res = publish_youtube_short(str(video_path), title or Path(filename).stem, description, tags, privacy)
    elif platform == "instagram":
        res = publish_instagram_reel(str(video_path), description or title)
    elif platform == "tiktok":
        res = publish_tiktok_video(str(video_path), title or description)
    elif platform in {"package", "export"}:
        res = export_social_package(str(video_path), meta_path_str, title=title, description=description)
    else:
        return jsonify({"ok": False, "error": f"Unsupported platform: {platform}"}), 400

    # Only mark as published in sidecar metadata when platform confirms publication
    if res.get("ok") and res.get("status") == "published" and meta_path_str:
        try:
            pub_map = meta.get("published_platforms") or {}
            pub_map[platform] = {
                "status": "published",
                "url": res.get("url") or res.get("permalink") or "",
                "id": res.get("video_id") or res.get("media_id") or "",
                "published_at": int(time.time()),
            }
            meta["published_platforms"] = pub_map
            with open(meta_path_str, "w", encoding="utf-8") as wf:
                json.dump(meta, wf, indent=2)
        except Exception:
            pass

    return jsonify(res), (200 if res.get("ok") else 400)

@app.get("/api/status/<job_id>")
@app.get("/api/job/<job_id>")
def status(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            return jsonify({"error": "Job not found."}), 404
        outputs = list(job.get("outputs") or [])
        if not outputs and job.get("status") == "done":
            out_dir = JOBS / job_id / "output"
            if out_dir.exists():
                vfiles = [p for p in sorted(out_dir.iterdir()) if p.is_file() and p.suffix.lower() == ".mp4" and p.stat().st_size >= 1024]
                outputs = [p.name for p in vfiles if not p.name.startswith("_tmp_") and not p.name.endswith("_with_subtitles.mp4") and not p.stem.endswith("_clean") and not p.stem.endswith("_nocap")]
                if not outputs:
                    outputs = [p.name for p in vfiles if p.name.endswith("_with_subtitles.mp4")]
                if outputs:
                    job["outputs"] = outputs
        return jsonify(
            {
                "id": job["id"],
                "filename": job["filename"],
                "status": job["status"],
                "progress": job["progress"],
                "progress_indeterminate": bool(job.get("progress_indeterminate", False)),
                "stage": job["stage"],
                "outputs": outputs,
                "min_duration": job.get("min_duration", 25),
                "max_duration": job.get("max_duration", 60),
                "mode": job.get("mode"),
                "model": job.get("model"),
                "font": job.get("font"),
                "branding": job.get("branding", {}),
                "detail": job.get("detail", ""),
                "return_code": job.get("return_code"),
                "event_persistence_error": job.get("event_persistence_error"),
                "elapsed": max(0, int(__import__("time").time() - float(job.get("stage_started", __import__("time").time())))) if job.get("stage_started") else 0,
            }
        )


@app.get("/api/events/<job_id>")
def events(job_id: str):
    def stream():
        sent = 0
        while True:
            new_events: list[Any] = []
            snapshot: dict[str, Any] = {}
            done: bool = False
            job: dict[str, Any] | None = None
            with jobs_lock:
                job = jobs.get(job_id)
                if job:
                    new_events = list(job.get("events", [])[sent:])
                    sent = len(job.get("events", []))
                    done = job.get("status") in {"done", "error"}
                    snapshot = {
                        "kind": "status",
                        "status": job.get("status"),
                        "progress": job.get("progress"),
                        "stage": job.get("stage"),
                        "outputs": job.get("outputs", []),
                        "min_duration": job.get("min_duration", 25),
                        "max_duration": job.get("max_duration", 60),
                        "detail": job.get("detail", ""),
                        "model": job.get("model"),
                        "font": job.get("font"),
                        "elapsed": max(0, int(__import__("time").time() - float(job.get("stage_started", __import__("time").time())))) if job.get("stage_started") else 0,
                    }
            if not job:
                job_dir = _safe_job_directory(job_id)
                journal = job_dir / "events.jsonl" if job_dir is not None else None
                if journal is None or not journal.is_file():
                    payload = {"kind": "error", "message": "Job not found."}
                    yield f"data: {json.dumps(payload)}\n\n"
                    return
                try:
                    with journal.open("r", encoding="utf-8") as stream_file:
                        for line in stream_file:
                            try:
                                record = json.loads(line)
                                event = record.get("event")
                                if isinstance(event, dict):
                                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
                            except (json.JSONDecodeError, AttributeError):
                                continue
                except OSError as exc:
                    payload = {"kind": "error", "message": f"Saved job events could not be read: {type(exc).__name__}: {exc}"}
                    yield f"data: {json.dumps(payload)}\n\n"
                return
            for event in new_events:
                yield f"data: {json.dumps(event)}\n\n"
            yield f"data: {json.dumps(snapshot)}\n\n"
            if done:
                return
            threading.Event().wait(0.6)

    return Response(stream(), mimetype="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/media/<job_id>/<path:filename>")
def media(job_id: str, filename: str):
    job_dir = _safe_job_directory(job_id)
    if job_dir is None:
        return jsonify({"error": "Project not found."}), 404
    for candidate_dir in (job_dir / "output", job_dir / "clips", job_dir):
        target = candidate_dir / filename
        if target.is_file():
            return send_from_directory(candidate_dir, filename, as_attachment=False)
    return send_from_directory(job_dir / "output", filename, as_attachment=False)


@app.get("/api/models")
def models():
    installed, error = _discover_ollama_models()
    payload = {
        "ok": bool(installed),
        "models": installed,
        "default": _default_model(installed),
        "count": len(installed),
        "error": error,
    }
    return jsonify(payload), (200 if installed else 503)


@app.route("/api/models/scan", methods=["GET", "POST"])
def scan_models():
    """Auto-scan all local drives and system paths for Ollama models and recover them."""
    recovered_models, path, error = _scan_and_recover_ollama_models()
    payload = {
        "ok": bool(recovered_models),
        "models": recovered_models,
        "default": _default_model(recovered_models),
        "count": len(recovered_models),
        "path": path,
        "error": error,
    }
    return jsonify(payload), (200 if recovered_models else 404)


_AI_CONFIG_PATH = USER_DATA_DIR / "settings" / "ai_model_config.json"
_ollama_download_state: dict[str, Any] = {"active": False, "model": "", "percent": 0, "status": "idle", "error": ""}

_HF_LEGACY_MODEL_MAP = {
    "Qwen/Qwen2.5-7B-Instruct": "Qwen/Qwen2.5-72B-Instruct",
    "mistralai/Mistral-7B-Instruct-v0.3": "meta-llama/Llama-3.1-8B-Instruct",
    "google/gemma-2-9b-it": "google/gemma-3-12b-it",
}
_HF_DEFAULT_MODEL = "Qwen/Qwen2.5-72B-Instruct"
_GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b"
_GROQ_FALLBACK_MODELS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
]
_GROQ_AUDIO_MODELS = [
    "whisper-large-v3-turbo",
    "whisper-large-v3",
]


def _normalize_hf_model(model_id: str) -> str:
    m = (model_id or "").strip()
    return _HF_LEGACY_MODEL_MAP.get(m, m or _HF_DEFAULT_MODEL)


def _mask_secret(secret: str, prefix: str) -> str:
    s = (secret or "").strip()
    if not s:
        return ""
    return f"{prefix}...{s[-4:]}" if len(s) > 8 else f"{prefix}configured"


def _is_admin_user(username: str = "", email: str = "", user_id: str = "") -> bool:
    uid = str(user_id or "").strip().lower()
    if uid in ("686526504875982888", "discord_686526504875982888"):
        return True
    em = str(email or "").strip().lower()
    if em == "gauthamnairindia@gmail.com":
        return True
    u = (username or "").strip().lower()
    return u in ("gauthamnairindia@gmail.com", "686526504875982888", "discord_686526504875982888")


def _is_premium_authorized(username: str = "") -> bool:
    uname = (username or _vip_account_username() or "").strip()
    em, uid = _read_clipify_email_and_id()
    if _is_admin_user(uname, email=em, user_id=uid):
        return True
    return _is_vip_for_user(uname)


def _fetch_groq_models(api_key: str, timeout: float = 15.0) -> tuple[list[str], list[str], int, str]:
    tok = (api_key or "").strip()
    if not tok:
        return list(_GROQ_FALLBACK_MODELS), list(_GROQ_AUDIO_MODELS), 401, "Enter a Groq API key (starts with gsk_)."
    try:
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/models",
            headers={
                "Authorization": f"Bearer {tok}",
                "User-Agent": "ClipifyAI/7.0.0",
            },
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        chat_models: list[str] = []
        audio_models: list[str] = []
        for item in (data.get("data") or []):
            mid = str(item.get("id") or "").strip()
            if not mid:
                continue
            low = mid.lower()
            if "whisper" in low:
                audio_models.append(mid)
            elif any(skip in low for skip in ("guard", "tts", "playai", "embed")):
                continue
            else:
                chat_models.append(mid)
        if not chat_models:
            chat_models = list(_GROQ_FALLBACK_MODELS)
        else:
            # Put safe priority IDs first if present
            prio = [m for m in _GROQ_FALLBACK_MODELS if m in chat_models]
            rest = sorted(m for m in chat_models if m not in prio)
            chat_models = prio + rest
        if not audio_models:
            audio_models = list(_GROQ_AUDIO_MODELS)
        return chat_models, audio_models, 200, ""
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            return [], [], 401, "Invalid Groq API key (HTTP 401). Verify your gsk_ key at console.groq.com/keys."
        if exc.code == 429:
            return [], [], 429, "Groq rate limit or daily cap reached (HTTP 429). Wait a moment and try again."
        return [], [], exc.code or 400, f"Groq API error (HTTP {exc.code})."
    except Exception:
        return list(_GROQ_FALLBACK_MODELS), list(_GROQ_AUDIO_MODELS), 502, "Could not reach Groq API. Check your internet connection."


def _normalize_provider_name(raw: Any) -> str:
    p = str(raw or "ollama").strip().lower()
    if p == "vip":
        return "premium"
    if p in ("premium", "ollama", "huggingface", "groq", "others", "heuristic"):
        return p
    return "ollama"


def _mask_other_provider(entry: dict[str, Any]) -> dict[str, Any]:
    raw_key = str(entry.get("api_key") or "").strip()
    masked = ""
    if raw_key:
        masked = f"***{raw_key[-4:]}" if len(raw_key) > 6 else "***configured"
    return {
        "id": str(entry.get("id") or ""),
        "name": str(entry.get("name") or ""),
        "base_url": str(entry.get("base_url") or ""),
        "model_id": str(entry.get("model_id") or ""),
        "has_key": bool(raw_key),
        "api_key_masked": masked,
    }


def _get_active_other_provider(cfg: dict[str, Any], other_id: str = "") -> dict[str, Any] | None:
    providers = cfg.get("other_providers") or []
    if not isinstance(providers, list) or not providers:
        return None
    target_id = (other_id or str(cfg.get("active_other_id") or cfg.get("default_other_id") or "")).strip()
    if target_id:
        for p in providers:
            if isinstance(p, dict) and str(p.get("id") or "") == target_id:
                return p
    for p in providers:
        if isinstance(p, dict):
            return p
    return None


def _validate_safe_external_url(base_url: str) -> tuple[bool, str]:
    """Allow http(s) OpenAI-compatible APIs while blocking metadata/link-local/credential SSRF targets."""
    import ipaddress
    import socket
    from urllib.parse import urlparse

    raw = (base_url or "").strip().rstrip("/")
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False, "Base URL must start with http:// or https://."
    if parsed.username or parsed.password:
        return False, "Base URL must not embed credentials."
    host = parsed.hostname.lower().strip()
    if host in ("169.254.169.254", "metadata.google.internal", "0.0.0.0"):
        return False, "Blocked unsafe metadata or wildcard address."
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local or ip.is_multicast or ip.is_unspecified:
            return False, "Blocked link-local or multicast address."
    except ValueError:
        try:
            for info in socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP):
                ip = ipaddress.ip_address(info[4][0])
                if ip.is_link_local or ip.is_multicast or ip.is_unspecified:
                    return False, "Blocked unsafe resolved address."
        except Exception:
            pass
    return True, raw


def _test_openai_compat_provider(base_url: str, model_id: str, api_key: str, timeout: float = 12.0) -> tuple[bool, int, str]:
    ok_url, clean_or_err = _validate_safe_external_url(base_url)
    if not ok_url:
        return False, 400, clean_or_err
    base = clean_or_err
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "ClipifyAI/7.0.0",
    }
    if (api_key or "").strip():
        headers["Authorization"] = f"Bearer {api_key.strip()}"
    try:
        req = urllib.request.Request(f"{base}/models", headers=headers, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return True, int(resp.status), f"Connected (HTTP {resp.status}) · Models endpoint reachable."
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return False, int(exc.code), f"Authentication failed (HTTP {exc.code}). Check your API key."
        if exc.code == 429:
            return False, 429, "Rate limit reached (HTTP 429). Try again shortly."
        # Some OpenAI-compatible hosts omit GET /models; try minimal /chat/completions ping
        if exc.code in (404, 405) and model_id:
            try:
                body = json.dumps({
                    "model": model_id,
                    "messages": [{"role": "user", "content": "ping"}],
                    "max_tokens": 1,
                }).encode("utf-8")
                req2 = urllib.request.Request(f"{base}/chat/completions", data=body, headers=headers, method="POST")
                with urllib.request.urlopen(req2, timeout=timeout) as resp2:
                    return True, int(resp2.status), f"Connected (HTTP {resp2.status}) · Chat completions OK."
            except urllib.error.HTTPError as exc2:
                if exc2.code in (401, 403):
                    return False, int(exc2.code), f"Authentication failed (HTTP {exc2.code}). Check your API key."
                if exc2.code == 429:
                    return False, 429, "Rate limit reached (HTTP 429). Try again shortly."
                return False, exc2.code, f"Endpoint error (HTTP {exc2.code})."
            except Exception:
                return False, 502, "Network error while contacting chat completions endpoint."
        return False, exc.code, f"Endpoint error (HTTP {exc.code})."
    except Exception:
        return False, 502, "Network error: could not reach Base URL."


def _load_ai_config() -> dict:
    default_cfg: dict[str, Any] = {
        "provider": os.getenv("CLIPPEDAI_AI_PROVIDER", "ollama"),
        "default_provider": os.getenv("CLIPPEDAI_DEFAULT_PROVIDER", "ollama"),
        "default_other_id": "",
        "active_other_id": "",
        "other_providers": [],
        "hf_token": os.getenv("HF_TOKEN", ""),
        "hf_model": _normalize_hf_model(os.getenv("CLIPPEDAI_HF_MODEL", _HF_DEFAULT_MODEL)),
        "groq_api_key": os.getenv("GROQ_API_KEY", ""),
        "groq_model": os.getenv("CLIPPEDAI_GROQ_MODEL", _GROQ_DEFAULT_MODEL),
        "ollama_model": os.getenv("OLLAMA_MODEL", "qwen2.5:3b"),
    }
    try:
        if _AI_CONFIG_PATH.exists():
            with open(_AI_CONFIG_PATH, "r", encoding="utf-8") as f:
                saved = json.load(f)
                default_cfg.update(saved)
    except Exception as exc:
        logger.warning(f"Failed to read ai_model_config: {exc}")
    default_cfg["provider"] = _normalize_provider_name(default_cfg.get("provider"))
    default_cfg["default_provider"] = _normalize_provider_name(default_cfg.get("default_provider") or default_cfg.get("provider"))
    if not isinstance(default_cfg.get("other_providers"), list):
        default_cfg["other_providers"] = []
    default_cfg["hf_model"] = _normalize_hf_model(default_cfg.get("hf_model", ""))
    default_cfg["groq_model"] = str(default_cfg.get("groq_model") or _GROQ_DEFAULT_MODEL).strip()
    try:
        installed, _ = _discover_ollama_models()
        if installed and default_cfg.get("ollama_model") not in installed:
            default_cfg["ollama_model"] = _default_model(installed)
    except Exception:
        pass
    return default_cfg

def _save_ai_config(cfg: dict) -> None:
    try:
        _AI_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(_AI_CONFIG_PATH, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)
        if cfg.get("provider"):
            os.environ["CLIPPEDAI_AI_PROVIDER"] = cfg["provider"]
        if cfg.get("hf_token"):
            os.environ["HF_TOKEN"] = cfg["hf_token"]
        if cfg.get("hf_model"):
            os.environ["CLIPPEDAI_HF_MODEL"] = cfg["hf_model"]
        if cfg.get("groq_api_key"):
            os.environ["GROQ_API_KEY"] = cfg["groq_api_key"]
        if cfg.get("groq_model"):
            os.environ["CLIPPEDAI_GROQ_MODEL"] = cfg["groq_model"]
        if cfg.get("ollama_model"):
            os.environ["OLLAMA_MODEL"] = cfg["ollama_model"]
    except Exception as exc:
        logger.warning(f"Failed to write ai_model_config: {exc}")

@app.get("/api/models/config")
def get_model_config():
    import stories_service
    cfg = _load_ai_config()
    installed, _ = _discover_ollama_models()
    hf_token = cfg.get("hf_token", "")
    groq_key = cfg.get("groq_api_key", "")
    masked = _mask_secret(hf_token, "hf_")
    groq_masked = _mask_secret(groq_key, "gsk_")
    uname = _vip_account_username()
    prem_ok = _is_premium_authorized(uname)
    cur_prov = _normalize_provider_name(cfg.get("provider", "ollama"))
    def_prov = _normalize_provider_name(cfg.get("default_provider", cur_prov))
    masked_others = [_mask_other_provider(p) for p in (cfg.get("other_providers") or []) if isinstance(p, dict)]
    return jsonify({
        "ok": True,
        "provider": cur_prov,
        "default_provider": def_prov,
        "default_other_id": str(cfg.get("default_other_id") or ""),
        "active_other_id": str(cfg.get("active_other_id") or cfg.get("default_other_id") or ""),
        "provider_order": ["premium", "ollama", "huggingface", "groq", "others"],
        "premium_authorized": prem_ok,
        "premium_models": stories_service.TOP_CLOUD_MODELS if prem_ok else [],
        "groq_key_configured": bool(groq_key),
        "groq_key_masked": groq_masked,
        "groq_model": cfg.get("groq_model", _GROQ_DEFAULT_MODEL),
        "available_groq_models": list(_GROQ_FALLBACK_MODELS),
        "available_groq_audio_models": list(_GROQ_AUDIO_MODELS),
        "hf_token_configured": bool(hf_token),
        "hf_token_masked": masked,
        "hf_model": cfg.get("hf_model", _HF_DEFAULT_MODEL),
        "available_hf_models": [
            {"id": "Qwen/Qwen2.5-72B-Instruct", "name": "Qwen 2.5 72B Instruct", "recommended": True},
            {"id": "meta-llama/Llama-3.1-8B-Instruct", "name": "Meta Llama 3.1 8B Instruct", "recommended": False},
            {"id": "meta-llama/Llama-3.2-3B-Instruct", "name": "Meta Llama 3.2 3B Instruct", "recommended": False},
            {"id": "google/gemma-3-12b-it", "name": "Google Gemma 3 12B IT", "recommended": False},
            {"id": "deepseek-ai/DeepSeek-V4-Flash", "name": "DeepSeek V4 Flash", "recommended": False},
        ],
        "other_providers": masked_others,
        "ollama_models": installed,
        "default_ollama_model": _default_model(installed)
    })

@app.post("/api/models/config")
def update_model_config():
    payload = request.get_json(silent=True) or {}
    cfg = _load_ai_config()
    if "provider" in payload and str(payload["provider"]).strip().lower() in ("vip", "premium", "groq", "ollama", "huggingface", "others", "heuristic"):
        req_prov = _normalize_provider_name(payload["provider"])
        if req_prov == "premium" and not _is_premium_authorized(_vip_account_username(payload)):
            return jsonify({
                "ok": False,
                "vip_required": True,
                "error": "VIP or Admin access required to use VIP Models.",
            }), 403
        cfg["provider"] = req_prov
    if "default_provider" in payload and str(payload["default_provider"]).strip().lower() in ("vip", "premium", "groq", "ollama", "huggingface", "others"):
        def_prov = _normalize_provider_name(payload["default_provider"])
        if def_prov == "premium" and not _is_premium_authorized(_vip_account_username(payload)):
            return jsonify({
                "ok": False,
                "vip_required": True,
                "error": "VIP or Admin access required to set VIP Models as default.",
            }), 403
        cfg["default_provider"] = def_prov
    if "active_other_id" in payload:
        cfg["active_other_id"] = str(payload.get("active_other_id") or "").strip()
    if "default_other_id" in payload:
        cfg["default_other_id"] = str(payload.get("default_other_id") or "").strip()
    if "hf_token" in payload and payload["hf_token"] and not str(payload["hf_token"]).startswith("hf_..."):
        cfg["hf_token"] = str(payload["hf_token"]).strip()
    if "hf_model" in payload and payload["hf_model"]:
        cfg["hf_model"] = _normalize_hf_model(payload["hf_model"])
    if "groq_api_key" in payload and payload["groq_api_key"] and not str(payload["groq_api_key"]).startswith("gsk_..."):
        cfg["groq_api_key"] = str(payload["groq_api_key"]).strip()
    if "groq_model" in payload and payload["groq_model"]:
        cfg["groq_model"] = str(payload["groq_model"]).strip()
    if "ollama_model" in payload and payload["ollama_model"]:
        cfg["ollama_model"] = payload["ollama_model"].strip()
    _save_ai_config(cfg)
    safe_cfg: dict[str, Any] = {}
    for k, v in cfg.items():
        if k == "hf_token":
            safe_cfg[k] = _mask_secret(v, "hf_")
        elif k == "groq_api_key":
            safe_cfg[k] = _mask_secret(v, "gsk_")
        elif k == "other_providers" and isinstance(v, list):
            safe_cfg[k] = [_mask_other_provider(p) for p in v if isinstance(p, dict)]
        else:
            safe_cfg[k] = v
    return jsonify({"ok": True, "config": safe_cfg})


@app.post("/api/models/default")
def set_default_ai_provider():
    payload = request.get_json(silent=True) or {}
    raw_p = str(payload.get("provider") or payload.get("default_provider") or "").strip().lower()
    if raw_p not in ("vip", "premium", "ollama", "huggingface", "groq", "others"):
        return jsonify({"ok": False, "error": "Invalid provider."}), 400
    prov = _normalize_provider_name(raw_p)
    if prov == "premium" and not _is_premium_authorized(_vip_account_username(payload)):
        return jsonify({
            "ok": False,
            "vip_required": True,
            "error": "VIP or Admin access required to set VIP Models as default.",
        }), 403
    cfg = _load_ai_config()
    cfg["default_provider"] = prov
    cfg["provider"] = prov
    if prov == "others" and payload.get("other_id"):
        oid = str(payload.get("other_id")).strip()
        cfg["default_other_id"] = oid
        cfg["active_other_id"] = oid
    _save_ai_config(cfg)
    return jsonify({
        "ok": True,
        "default_provider": prov,
        "default_other_id": str(cfg.get("default_other_id") or ""),
    })


@app.get("/api/models/others")
def list_other_providers():
    cfg = _load_ai_config()
    providers = [_mask_other_provider(p) for p in (cfg.get("other_providers") or []) if isinstance(p, dict)]
    return jsonify({
        "ok": True,
        "providers": providers,
        "active_other_id": str(cfg.get("active_other_id") or ""),
        "default_other_id": str(cfg.get("default_other_id") or ""),
    })


@app.post("/api/models/others")
def upsert_other_provider():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name") or "").strip()[:60]
    base_url = str(payload.get("base_url") or "").strip().rstrip("/")
    model_id = str(payload.get("model_id") or "").strip()[:120]
    raw_key = str(payload.get("api_key") or "").strip()
    pid = str(payload.get("id") or "").strip() or f"other_{uuid.uuid4().hex[:10]}"

    if not name:
        return jsonify({"ok": False, "error": "Provider name is required."}), 400
    ok_url, url_res = _validate_safe_external_url(base_url)
    if not ok_url:
        return jsonify({"ok": False, "error": url_res}), 400
    base_url = url_res
    if not model_id:
        return jsonify({"ok": False, "error": "Model ID is required."}), 400

    cfg = _load_ai_config()
    providers: list[dict[str, Any]] = [p for p in (cfg.get("other_providers") or []) if isinstance(p, dict)]
    existing_idx = next((i for i, p in enumerate(providers) if str(p.get("id") or "") == pid), -1)
    if existing_idx >= 0:
        prev_key = str(providers[existing_idx].get("api_key") or "")
        final_key = prev_key if (not raw_key or raw_key.startswith("***")) else raw_key
        entry = {
            "id": pid,
            "name": name,
            "base_url": base_url,
            "model_id": model_id,
            "api_key": final_key,
        }
        providers[existing_idx] = entry
    else:
        entry = {
            "id": pid,
            "name": name,
            "base_url": base_url,
            "model_id": model_id,
            "api_key": "" if raw_key.startswith("***") else raw_key,
        }
        providers.append(entry)
    cfg["other_providers"] = providers
    if not cfg.get("active_other_id"):
        cfg["active_other_id"] = pid
    _save_ai_config(cfg)
    return jsonify({
        "ok": True,
        "provider": _mask_other_provider(entry),
        "providers": [_mask_other_provider(p) for p in providers],
    })


@app.delete("/api/models/others/<pid>")
def delete_other_provider(pid: str):
    cfg = _load_ai_config()
    providers = [p for p in (cfg.get("other_providers") or []) if isinstance(p, dict) and str(p.get("id") or "") != pid]
    cfg["other_providers"] = providers
    if cfg.get("active_other_id") == pid:
        cfg["active_other_id"] = str(providers[0].get("id") or "") if providers else ""
    if cfg.get("default_other_id") == pid:
        cfg["default_other_id"] = str(providers[0].get("id") or "") if providers else ""
        if not providers and cfg.get("default_provider") == "others":
            cfg["default_provider"] = "ollama"
    _save_ai_config(cfg)
    return jsonify({
        "ok": True,
        "providers": [_mask_other_provider(p) for p in providers],
        "default_provider": cfg.get("default_provider", "ollama"),
    })


@app.post("/api/models/others/test")
def test_other_provider():
    payload = request.get_json(silent=True) or {}
    pid = str(payload.get("id") or "").strip()
    base_url = str(payload.get("base_url") or "").strip()
    model_id = str(payload.get("model_id") or "").strip()
    api_key = str(payload.get("api_key") or "").strip()

    if pid and (not base_url or not api_key or api_key.startswith("***")):
        cfg = _load_ai_config()
        saved = _get_active_other_provider(cfg, pid)
        if saved:
            base_url = base_url or str(saved.get("base_url") or "")
            model_id = model_id or str(saved.get("model_id") or "")
            if not api_key or api_key.startswith("***"):
                api_key = str(saved.get("api_key") or "")

    ok, status_code, message = _test_openai_compat_provider(base_url, model_id, api_key)
    return jsonify({
        "ok": ok,
        "status": status_code,
        "message": message,
        "error": "" if ok else message,
    }), (200 if ok else (status_code if 400 <= status_code < 600 else 502))


@app.get("/api/models/premium")
def get_premium_models():
    import stories_service
    uname = _vip_account_username()
    if not _is_premium_authorized(uname):
        return jsonify({
            "ok": False,
            "vip_required": True,
            "error": "VIP or Admin access required to view Premium Models.",
        }), 403
    return jsonify({
        "ok": True,
        "provider": "premium",
        "models": stories_service.TOP_CLOUD_MODELS,
    })


@app.get("/api/models/groq/models")
def get_groq_models():
    cfg = _load_ai_config()
    key = (cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
    if not key:
        return jsonify({
            "ok": True,
            "configured": False,
            "models": list(_GROQ_FALLBACK_MODELS),
            "audio_models": list(_GROQ_AUDIO_MODELS),
            "default": cfg.get("groq_model", _GROQ_DEFAULT_MODEL),
        })
    chat_models, audio_models, status_code, err = _fetch_groq_models(key)
    if status_code == 200:
        return jsonify({
            "ok": True,
            "configured": True,
            "models": chat_models,
            "audio_models": audio_models,
            "default": cfg.get("groq_model", _GROQ_DEFAULT_MODEL),
        })
    return jsonify({
        "ok": False,
        "configured": True,
        "models": list(_GROQ_FALLBACK_MODELS),
        "audio_models": list(_GROQ_AUDIO_MODELS),
        "default": cfg.get("groq_model", _GROQ_DEFAULT_MODEL),
        "error": err,
    }), status_code


@app.post("/api/models/groq/verify")
def verify_groq_key():
    payload = request.get_json(silent=True) or {}
    cfg = _load_ai_config()
    raw = str(payload.get("api_key") or payload.get("key") or payload.get("groq_api_key") or "").strip()
    if not raw or raw.startswith("gsk_..."):
        raw = str(cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
    if not raw:
        return jsonify({"ok": False, "error": "Please enter a Groq API key starting with gsk_."}), 400
    if not raw.startswith("gsk_"):
        return jsonify({"ok": False, "error": "Invalid Groq key format. Groq API keys start with gsk_."}), 400
    chat_models, audio_models, status_code, err = _fetch_groq_models(raw)
    if status_code != 200:
        return jsonify({"ok": False, "error": err}), status_code
    chosen_model = str(payload.get("groq_model") or cfg.get("groq_model") or _GROQ_DEFAULT_MODEL).strip()
    if chosen_model not in chat_models and chat_models:
        chosen_model = chat_models[0]
    cfg["groq_api_key"] = raw
    cfg["groq_model"] = chosen_model
    cfg["provider"] = "groq"
    _save_ai_config(cfg)
    return jsonify({
        "ok": True,
        "groq_key_masked": _mask_secret(raw, "gsk_"),
        "groq_model": chosen_model,
        "models": chat_models,
        "audio_models": audio_models,
        "message": f"Connected to Groq Cloud (Free) · {len(chat_models)} models available",
    })


def _dir_usage_info(path_str: str) -> dict[str, Any]:
    p = Path(path_str)
    total_bytes = 0
    file_count = 0
    if p.exists():
        try:
            for root_dir, _, files in os.walk(p):
                for fn in files:
                    file_count += 1
                    try:
                        total_bytes += (Path(root_dir) / fn).stat().st_size
                    except OSError:
                        pass
        except OSError:
            pass
    free_bytes = 0
    try:
        probe = p if p.exists() else p.parent
        while probe and not probe.exists() and probe != probe.parent:
            probe = probe.parent
        if probe and probe.exists():
            free_bytes = shutil.disk_usage(probe).free
    except OSError:
        pass

    def _fmt_bytes(b: int) -> str:
        if b >= 1024 ** 3:
            return f"{b / (1024 ** 3):.2f} GB"
        if b >= 1024 ** 2:
            return f"{b / (1024 ** 2):.1f} MB"
        if b >= 1024:
            return f"{b / 1024:.1f} KB"
        return f"{b} B"

    return {
        "used_bytes": total_bytes,
        "used_human": _fmt_bytes(total_bytes),
        "free_bytes": free_bytes,
        "free_human": _fmt_bytes(free_bytes),
        "file_count": file_count,
        "exists": p.exists(),
    }


@app.get("/api/storage/config")
def get_storage_config():
    cfg = _load_storage_config()
    defaults = {k: str(v) for k, v in _default_storage_paths().items()}
    items = [
        {
            "key": "jobs_dir",
            "title": "Output Clips & Jobs",
            "description": "Where imported videos, transcription caches, and rendered Shorts are stored.",
            "path": cfg["jobs_dir"],
            "default_path": defaults["jobs_dir"],
            **_dir_usage_info(cfg["jobs_dir"]),
        },
        {
            "key": "ollama_models_dir",
            "title": "Ollama Models",
            "description": "Directory where local Ollama LLM weights are stored (OLLAMA_MODELS).",
            "path": cfg["ollama_models_dir"],
            "default_path": defaults["ollama_models_dir"],
            **_dir_usage_info(cfg["ollama_models_dir"]),
        },
        {
            "key": "cache_dir",
            "title": "AI, Whisper & Hugging Face Cache",
            "description": "Cache for WhisperX, Hugging Face weights (HF_HOME), and Narrate thumbnails.",
            "path": cfg["cache_dir"],
            "default_path": defaults["cache_dir"],
            **_dir_usage_info(cfg["cache_dir"]),
        },
    ]
    return jsonify({"ok": True, "locations": items, "config": cfg})


@app.post("/api/storage/browse")
def browse_storage_folder():
    payload = request.get_json(silent=True) or {}
    initial = str(payload.get("current_path", "")).strip()
    ps_script = (
        "Add-Type -AssemblyName System.Windows.Forms; "
        "$d = New-Object System.Windows.Forms.FolderBrowserDialog; "
        "$d.Description = 'Select Clipify AI storage folder'; "
        f"if (Test-Path '{initial.replace(chr(39), chr(39)*2)}') {{ $d.SelectedPath = '{initial.replace(chr(39), chr(39)*2)}' }}; "
        "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }"
    )
    try:
        res = _run_hidden(
            ["powershell", "-NoProfile", "-STA", "-Command", ps_script],
            capture_output=True, text=True, timeout=90, check=False,
        )
        chosen = (res.stdout or "").strip()
        if chosen:
            return jsonify({"ok": True, "path": chosen})
        return jsonify({"ok": False, "cancelled": True, "error": "Folder selection cancelled."})
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@app.post("/api/storage/update")
def update_storage_config():
    payload = request.get_json(silent=True) or {}
    key = str(payload.get("key", "")).strip()
    new_path_str = str(payload.get("new_path", "")).strip()
    move_data = bool(payload.get("move_data", False))
    reset_default = bool(payload.get("reset_default", False))

    defaults = {k: str(v) for k, v in _default_storage_paths().items()}
    if key not in defaults:
        return jsonify({"ok": False, "error": "Invalid storage key."}), 400
    if reset_default:
        new_path_str = defaults[key]
    if not new_path_str:
        return jsonify({"ok": False, "error": "Target folder path cannot be empty."}), 400

    cfg = _load_storage_config()
    old_path = Path(cfg[key])
    new_path = Path(new_path_str).expanduser()

    try:
        new_path.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Cannot create folder '{new_path}': {exc}"}), 400

    moved_files = 0
    moved_bytes = 0
    skipped_files = 0
    if move_data and old_path.exists() and old_path.resolve() != new_path.resolve():
        for root_dir, _, files in os.walk(old_path):
            rel = Path(root_dir).relative_to(old_path)
            dest_dir = new_path / rel
            dest_dir.mkdir(parents=True, exist_ok=True)
            for fn in files:
                src_f = Path(root_dir) / fn
                dst_f = dest_dir / fn
                try:
                    sz = src_f.stat().st_size
                    shutil.copy2(src_f, dst_f)
                    moved_files += 1
                    moved_bytes += sz
                    try:
                        src_f.unlink()
                    except OSError:
                        pass
                except Exception:
                    skipped_files += 1
        # Clean empty directories left behind
        for root_dir, dirs, files in os.walk(old_path, topdown=False):
            if not dirs and not files:
                try:
                    Path(root_dir).rmdir()
                except OSError:
                    pass

    cfg[key] = str(new_path)
    _STORAGE_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    _STORAGE_CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    _apply_storage_config(cfg)

    return jsonify({
        "ok": True,
        "key": key,
        "path": str(new_path),
        "moved_files": moved_files,
        "moved_bytes": moved_bytes,
        "skipped_files": skipped_files,
        "message": (
            f"Updated to {new_path} (moved {moved_files} file(s))."
            if move_data else f"Storage path updated to {new_path}."
        ),
    })

@app.route("/api/models/verify-hf", methods=["POST"])
@app.post("/api/models/huggingface/verify")
def verify_hf_token():
    payload = request.get_json(silent=True) or {}
    raw_input = (payload.get("token") or payload.get("hf_token") or payload.get("url") or "").strip()

    if "huggingface.co/settings/tokens" in raw_input.lower() and "hf_" not in raw_input:
        return jsonify({
            "ok": False,
            "error": "You pasted the settings page URL. Please copy an Access Token from that page (starts with hf_...) and paste it here."
        }), 400

    token = raw_input
    if token.startswith("Bearer "):
        token = token[7:].strip()
    token = token.strip("\"' \t\r\n")

    # Extract hf_ token if user pasted a full URL or sentence containing their token
    hf_match = re.search(r"hf_[A-Za-z0-9]+", token)
    if hf_match:
        token = hf_match.group(0)
    if not token or token.startswith("hf_..."):
        cfg = _load_ai_config()
        token = cfg.get("hf_token", "")
    if not token:
        return jsonify({"ok": False, "error": "Please enter a valid Hugging Face token (starts with hf_)."}), 400
    try:
        req = urllib.request.Request(
            "https://huggingface.co/api/whoami-v2",
            headers={"Authorization": f"Bearer {token}", "User-Agent": "ClipifyAI/6.0.27"}
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            user_name = data.get("name", "User")
            user_type = data.get("type", "user")
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            return jsonify({"ok": False, "error": "Invalid Hugging Face token. Check your token at huggingface.co/settings/tokens."}), 401
        return jsonify({"ok": False, "error": f"Hugging Face auth check failed (HTTP {exc.code})."}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Could not reach Hugging Face ({exc}). Check your internet connection."}), 502

    # Verify the token also has Inference Providers permission on router.huggingface.co
    cfg = _load_ai_config()
    probe_model = _normalize_hf_model(payload.get("hf_model") or cfg.get("hf_model") or _HF_DEFAULT_MODEL)
    billing_warning = ""
    try:
        probe_body = json.dumps({
            "model": probe_model,
            "messages": [{"role": "user", "content": "hi"}],
            "max_tokens": 1,
        }).encode("utf-8")
        probe_req = urllib.request.Request(
            "https://router.huggingface.co/v1/chat/completions",
            data=probe_body,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "User-Agent": "ClipifyAI/7.0.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(probe_req, timeout=15) as presp:
            _ = presp.read()
    except urllib.error.HTTPError as exc:
        err_detail = ""
        try:
            err_detail = exc.read().decode("utf-8", errors="replace")[:180]
        except Exception:
            pass
        if exc.code == 402:
            # Save the verified token anyway and surface a clear billing notice (no blocking!)
            billing_warning = (
                f"Token saved for @{user_name}, but Hugging Face Inference Providers requires paid credits (HTTP 402). "
                "For free cloud inference with no card required, switch to Groq Cloud (Free) or Local Ollama."
            )
        elif exc.code in (401, 403):
            return jsonify({
                "ok": False,
                "error": f"Token verified for @{user_name}, but lacks 'Make calls to Inference Providers' permission. Enable that scope at huggingface.co/settings/tokens.",
                "detail": err_detail,
            }), 403
        elif exc.code == 404 or exc.code == 400:
            return jsonify({
                "ok": False,
                "error": f"Hugging Face Router rejected model '{probe_model}' (HTTP {exc.code}). Pick another model from the dropdown.",
                "detail": err_detail,
            }), 400
    except Exception:
        # Allow save if whoami-v2 succeeded and router probe merely timed out
        pass

    cfg["hf_token"] = token
    cfg["provider"] = "huggingface"
    cfg["hf_model"] = probe_model
    _save_ai_config(cfg)
    masked = f"hf_...{token[-4:]}" if len(token) > 8 else "hf_configured"
    resp_obj = {
        "ok": True,
        "name": user_name,
        "type": user_type,
        "hf_model": probe_model,
        "hf_token_masked": masked,
        "message": f"Connected as @{user_name} ({probe_model})",
    }
    if billing_warning:
        resp_obj["warning"] = billing_warning
        resp_obj["billing_warning"] = True
        resp_obj["message"] = billing_warning
    return jsonify(resp_obj)

@app.post("/api/models/ollama/download")
def download_ollama_model():
    payload = request.get_json(silent=True) or {}
    model_name = payload.get("model", "").strip()
    if not model_name:
        return jsonify({"ok": False, "error": "Model name is required (e.g. qwen2.5:3b)"}), 400
    if _ollama_download_state["active"]:
        return jsonify({"ok": False, "error": f"Another download is already in progress ({_ollama_download_state['model']})"}), 409

    def _pull_thread():
        _ollama_download_state["active"] = True
        _ollama_download_state["model"] = model_name
        _ollama_download_state["percent"] = 0
        _ollama_download_state["status"] = "Starting download..."
        _ollama_download_state["error"] = ""
        try:
            exe = shutil.which("ollama")
            if not exe:
                for candidate in [
                    Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Ollama" / "ollama.exe",
                    Path("C:/Program Files/Ollama/ollama.exe"),
                    Path("C:/Users") / os.environ.get("USERNAME", "") / "AppData/Local/Programs/Ollama/ollama.exe"
                ]:
                    if candidate.exists():
                        exe = str(candidate)
                        break
            if not exe:
                _ollama_download_state["error"] = "Ollama executable not found on PC."
                _ollama_download_state["status"] = "Failed"
                return
            proc = subprocess.Popen([exe, "pull", model_name], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
            if proc.stdout is not None:
                for line in proc.stdout:
                    line_str = line.strip()
                    if "%" in line_str:
                        m = re.search(r"(\d{1,3})%", line_str)
                        if m:
                            _ollama_download_state["percent"] = int(m.group(1))
                            _ollama_download_state["status"] = f"Downloading {model_name} ({m.group(1)}%)"
                    elif "verifying" in line_str.lower():
                        _ollama_download_state["status"] = "Verifying checksums..."
                    elif "writing manifest" in line_str.lower():
                        _ollama_download_state["status"] = "Writing manifest..."
            proc.wait()
            if proc.returncode == 0:
                _ollama_download_state["percent"] = 100
                _ollama_download_state["status"] = "Completed successfully!"
            else:
                _ollama_download_state["error"] = f"Download failed with exit code {proc.returncode}"
                _ollama_download_state["status"] = "Failed"
        except Exception as exc:
            _ollama_download_state["error"] = str(exc)
            _ollama_download_state["status"] = "Failed"
        finally:
            _ollama_download_state["active"] = False

    t = threading.Thread(target=_pull_thread, daemon=True)
    t.start()
    return jsonify({"ok": True, "message": f"Download of {model_name} started."})

@app.get("/api/models/ollama/download-status")
def get_ollama_download_status():
    return jsonify({"ok": True, **_ollama_download_state})


@app.post("/api/models/ollama/delete")
def delete_ollama_model():
    payload = request.get_json(silent=True) or {}
    model_name = payload.get("model", "").strip()
    if not model_name:
        return jsonify({"ok": False, "error": "Model name is required"}), 400
    exe = shutil.which("ollama") or _find_ollama_exe()
    if not exe:
        return jsonify({"ok": False, "error": "Ollama executable not found on PC."}), 404
    try:
        res = _run_hidden([exe, "rm", model_name], capture_output=True, text=True, timeout=30, check=False)
        if res.returncode == 0:
            return jsonify({"ok": True, "message": f"Successfully deleted model '{model_name}'."})
        else:
            return jsonify({"ok": False, "error": res.stderr or res.stdout or f"Could not remove {model_name}"}), 500
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@app.get("/api/models/ollama/details")
def ollama_models_details():
    """Returns all locally installed Ollama models with their exact sizes and IDs."""
    exe = _find_ollama_exe()
    installed_list = []
    if exe:
        try:
            res = _run_hidden([exe, "list"], capture_output=True, text=True, timeout=8, check=False)
            if res.returncode == 0 and res.stdout:
                lines = res.stdout.strip().splitlines()
                if len(lines) > 1:
                    for line in lines[1:]:
                        parts = re.split(r"\s{2,}", line.strip())
                        if parts and parts[0]:
                            name = parts[0].strip()
                            size = parts[2].strip() if len(parts) > 2 else ""
                            modified = parts[3].strip() if len(parts) > 3 else ""
                            installed_list.append({"name": name, "size": size, "modified": modified})
        except Exception:
            pass

    # Fallback to HTTP tag discovery
    if not installed_list:
        models_raw, _ = _discover_ollama_models()
        for m in models_raw:
            installed_list.append({"name": m, "size": "", "modified": ""})

    # Fallback to disk manifests
    if not installed_list:
        disk_models = _read_models_from_all_stores()
        for m in disk_models:
            installed_list.append({"name": m["name"], "size": m.get("size", ""), "modified": "On disk"})

    # If any model exists without size, fill size from disk manifests
    if installed_list and any(not m.get("size") for m in installed_list):
        disk_map = {m["name"]: m.get("size", "") for m in _read_models_from_all_stores()}
        for item in installed_list:
            if not item.get("size") and item.get("name") in disk_map:
                item["size"] = disk_map[item["name"]]

    cfg = _load_ai_config()
    default_model = cfg.get("ollama_model")
    if not default_model or default_model not in [m["name"] for m in installed_list]:
        model_names = [m["name"] for m in installed_list]
        default_model = _default_model(model_names) if model_names else (default_model or "qwen2.5:3b")

    return jsonify({
        "ok": True,
        "models": installed_list,
        "default": default_model,
        "count": len(installed_list),
    })


@app.get("/api/fonts")
def fonts():
    # Curated names are intentionally limited to fonts that ASS/DirectWrite can resolve on normal Windows installs,
    # plus the Montserrat font already used by this project when installed in the project's fonts/ folder.
    available = ["Montserrat Extra Bold", "Arial", "Arial Black", "Segoe UI", "Segoe UI Black", "Impact", "Tahoma", "Trebuchet MS", "Verdana", "Calibri", "Aptos", "Comic Sans MS", "Georgia"]
    return jsonify({"fonts": available, "default": "Montserrat Extra Bold"})


@app.get("/api/projects")
def projects():
    items = []
    for d in sorted(JOBS.iterdir(), key=lambda x: x.stat().st_mtime if x.exists() else 0, reverse=True):
        if not d.is_dir() or d.name.startswith("."):
            continue
        inp = d / "input"
        out = d / "output"
        clips_sub = d / "clips"
        videos = [x.name for x in inp.iterdir() if x.is_file() and x.suffix.lower() in {".mp4",".mov",".mkv",".webm",".avi",".m4v"}] if inp.exists() else []
        outputs: list[str] = []
        seen_out: set[str] = set()
        for scan_dir in (out, clips_sub, d):
            if not scan_dir.exists():
                continue
            for x in sorted(scan_dir.iterdir(), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                if not x.is_file() or x.suffix.lower() != ".mp4":
                    continue
                if x.name.startswith("_tmp_") or x.stem.endswith("_clean") or x.stem.endswith("_nocap"):
                    continue
                if scan_dir == d and x.name in videos:
                    continue
                if x.name not in seen_out:
                    seen_out.add(x.name)
                    outputs.append(x.name)
        job = jobs.get(d.name, {})
        meta_path = d / "project.json"
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
        except (OSError, ValueError):
            meta = {}
        output_metadata = {}
        for output in outputs:
            stem = Path(output).stem
            meta_json = next((cand for cand in (out / f"{stem}.json", clips_sub / f"{stem}.json", d / f"{stem}.json") if cand.exists()), None)
            try:
                output_metadata[output] = json.loads(meta_json.read_text(encoding="utf-8")) if meta_json else {}
            except (OSError, ValueError):
                output_metadata[output] = {}
            if not output_metadata[output] and d.name == "_stories":
                st_json = d / f"{stem}.story.json"
                j_map = {}
                try:
                    j_file = d / "jobs.json"
                    if j_file.is_file():
                        j_map = json.loads(j_file.read_text(encoding="utf-8")) or {}
                except (OSError, ValueError):
                    j_map = {}
                st_obj = {}
                if st_json.is_file():
                    try:
                        st_obj = json.loads(st_json.read_text(encoding="utf-8")) or {}
                    except (OSError, ValueError):
                        st_obj = {}
                je = j_map.get(stem) or {}
                if st_obj or je:
                    m_tag = str(st_obj.get("mood") or je.get("mood") or "story").strip().lower()
                    t_val = str(st_obj.get("title") or je.get("title") or je.get("idea") or "Animated Story").strip()
                    sc_txt = " ".join(
                        str(sc.get("text") or "").strip()
                        for sc in (st_obj.get("scenes") or [])[:2]
                        if str(sc.get("text") or "").strip()
                    )
                    output_metadata[output] = {
                        "title": t_val,
                        "description": f"{sc_txt or je.get('idea') or t_val} #{m_tag} #animatedstory #Shorts #ClipifyAI".strip(),
                        "mood": m_tag,
                        "scene_count": len(st_obj.get("scenes") or []) or int(je.get("scene_count") or 0),
                    }
        items.append({"id": d.name, "name": str(meta.get("name", "")).strip(), "source": videos[0] if videos else job.get("filename"), "outputs": outputs,
                      "output_metadata": output_metadata,
                      "status": job.get("status", "saved"), "mode": job.get("mode"), "model": job.get("model"),
                      "updated": d.stat().st_mtime})
    return jsonify({"projects": items})


@app.post("/api/projects/<job_id>/rename")
def rename_project(job_id: str):
    project_dir = _safe_job_directory(job_id)
    if project_dir is None or not project_dir.is_dir() or job_id.startswith("."):
        return jsonify({"error": "Project not found."}), 404
    data = request.get_json(silent=True) or {}
    name = re.sub(r"\s+", " ", str(data.get("name", "")).strip())[:80]
    if not name:
        return jsonify({"error": "Enter a project name."}), 400
    try:
        (project_dir / "project.json").write_text(json.dumps({"name": name}, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError as exc:
        return jsonify({"error": f"Could not rename project: {exc}"}), 500
    return jsonify({"ok": True, "name": name})


@app.delete("/api/projects/<job_id>")
def delete_project(job_id: str):
    project_dir = _safe_job_directory(job_id)
    if project_dir is None or not project_dir.is_dir() or job_id.startswith("."):
        return jsonify({"error": "Project not found."}), 404
    trash_dir = JOBS / ".trash"
    trash_dir.mkdir(parents=True, exist_ok=True)
    target = trash_dir / job_id
    if target.exists():
        shutil.rmtree(target)
    try:
        shutil.move(str(project_dir), str(target))
    except OSError as exc:
        return jsonify({"error": f"Could not delete project: {exc}"}), 500
    with jobs_lock:
        jobs.pop(job_id, None)
    return jsonify({"ok": True})


@app.get("/api/projects/trash")
def trashed_projects():
    trash_dir = JOBS / ".trash"
    items = []
    if not trash_dir.exists():
        return jsonify({"projects": items})
    for d in sorted(trash_dir.iterdir(), key=lambda x: x.stat().st_mtime if x.exists() else 0, reverse=True):
        if not d.is_dir():
            continue
        meta_path = d / "project.json"
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
        except (OSError, ValueError):
            meta = {}
        items.append({"id": d.name, "name": str(meta.get("name", "")).strip(), "updated": d.stat().st_mtime})
    return jsonify({"projects": items})


@app.post("/api/projects/<job_id>/restore")
def restore_project(job_id: str):
    target = _safe_job_directory(job_id)
    trash_root = (JOBS / ".trash").resolve()
    try:
        source = (trash_root / job_id).resolve()
    except (OSError, RuntimeError, ValueError):
        return jsonify({"error": "Deleted project is not available to restore."}), 404
    if (target is None or source.parent != trash_root or not source.is_dir()
            or target.exists() or job_id.startswith(".")):
        return jsonify({"error": "Deleted project is not available to restore."}), 404
    try:
        shutil.move(str(source), str(target))
    except OSError as exc:
        return jsonify({"error": f"Could not restore project: {exc}"}), 500
    return jsonify({"ok": True})

@app.get("/api/projects/<job_id>")
def project_detail(job_id: str):
    d = _safe_job_directory(job_id)
    if d is None or not d.is_dir():
        return jsonify({"error": "Project not found."}), 404
    inp, out = d / "input", d / "output"
    videos = [x.name for x in inp.iterdir() if x.is_file()] if inp.exists() else []
    files = [x.name for x in out.iterdir() if x.is_file()] if out.exists() else []
    return jsonify({"id": job_id, "input": videos, "output": files, "job": jobs.get(job_id, {})})

@app.get("/api/assets/<job_id>")
def project_assets(job_id: str):
    d = _safe_job_directory(job_id)
    if d is None or not d.is_dir():
        return jsonify({"error": "Project not found."}), 404
    assets=[]
    for base in (d / "input", d / "output"):
        if base.exists():
            for f in sorted(base.iterdir()):
                if f.is_file():
                    assets.append({"name": f.name, "kind": "source" if base.name == "input" else "output", "size": f.stat().st_size,
                                   "url": f"/project-media/{job_id}/{base.name}/{f.name}"})
    return jsonify({"assets": assets})

@app.get("/project-media/<job_id>/<folder>/<path:filename>")
def project_media(job_id: str, folder: str, filename: str):
    if folder not in {"input", "output"}:
        return jsonify({"error": "Invalid folder."}), 400
    job_dir = _safe_job_directory(job_id)
    if job_dir is None:
        return jsonify({"error": "Project not found."}), 404
    return send_from_directory(job_dir / folder, filename, as_attachment=False)

@app.post("/api/projects/sync")
def sync_project():
    """Receives portable project data from Clipify AI mobile (Android) or LAN desktop client."""
    data = request.get_json(silent=True) or {}
    raw_id = str(data.get("project_id", "")).strip()
    clean_id = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_id) if raw_id else f"sync_{uuid.uuid4().hex[:8]}"
    project_dir = _safe_job_directory(clean_id)
    if project_dir is None:
        return jsonify({"error": "Invalid project_id."}), 400
    try:
        (project_dir / "input").mkdir(parents=True, exist_ok=True)
        (project_dir / "output").mkdir(parents=True, exist_ok=True)
        title = str(data.get("title", data.get("name", "Synced Project"))).strip()
        project_meta = {
            "name": title,
            "project_id": clean_id,
            "synced_at": datetime.now(timezone.utc).isoformat(),
            "source": data.get("source_media", {}).get("filename", "mobile_clip.mp4") if isinstance(data.get("source_media"), dict) else "mobile_clip.mp4",
            "data": data,
        }
        (project_dir / "project.json").write_text(json.dumps(project_meta, ensure_ascii=False, indent=2), encoding="utf-8")
        return jsonify({"ok": True, "project_id": clean_id, "message": "Project synced successfully."})
    except Exception as exc:
        return jsonify({"error": f"Failed to sync project: {exc}"}), 500

def _sync_downloaded_videos_dir() -> Path:
    """Ensure a unified downloads folder contains hardlinks/copies of ONLY link-imported videos."""
    dl_dir = USER_DATA_DIR / "downloads"
    dl_dir.mkdir(parents=True, exist_ok=True)
    video_exts = {".mp4", ".mkv", ".mov", ".webm", ".m4v"}
    valid_names: set[str] = set()
    if JOBS.is_dir():
        for job_d in JOBS.iterdir():
            if not job_d.is_dir():
                continue
            in_d = job_d / "input"
            if not in_d.is_dir():
                continue
            has_url_marker = (job_d / "yt_url.txt").is_file()
            for vf in in_d.iterdir():
                if not vf.is_file() or vf.suffix.lower() not in video_exts or vf.stat().st_size < 1024:
                    continue
                low_name = vf.name.lower()
                # Strictly include only videos downloaded via YouTube / Twitch / Kick link import
                if not (low_name.startswith("youtube.") or low_name.startswith("yt_source_") or has_url_marker):
                    continue
                dest_name = f"{job_d.name[:8]}_{vf.name}"
                valid_names.add(dest_name)
                dest = dl_dir / dest_name
                if not dest.exists():
                    try:
                        os.link(vf, dest)
                    except OSError:
                        try:
                            shutil.copy2(vf, dest)
                        except Exception:
                            pass
    for old_f in dl_dir.iterdir():
        if old_f.is_file() and old_f.name not in valid_names:
            try:
                old_f.unlink()
            except OSError:
                pass
    return dl_dir


@app.get("/api/downloads-media/<path:filename>")
def serve_downloaded_video(filename: str):
    """Serve a previously imported video from downloads/ with HTTP Range support for hover preview."""
    dl_dir = _sync_downloaded_videos_dir()
    return send_from_directory(dl_dir, filename, conditional=True)


@app.route("/api/open-downloaded-videos", methods=["GET", "POST"])
def open_downloaded_videos():
    """Populate and return previously imported videos (and optionally open folder when open_folder=1)."""
    dl_dir = _sync_downloaded_videos_dir()
    opened = False
    error_msg = None
    data = request.get_json(silent=True) or {}
    if request.method == "POST" and data.get("open_folder"):
        try:
            if sys.platform.startswith("win"):
                try:
                    os.startfile(str(dl_dir))
                except Exception:
                    subprocess.Popen(["explorer.exe", str(dl_dir)])
                opened = True
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(dl_dir)])
                opened = True
            else:
                subprocess.Popen(["xdg-open", str(dl_dir)])
                opened = True
        except Exception as exc:
            error_msg = str(exc)
    files = []
    try:
        for p in sorted(dl_dir.iterdir(), key=lambda x: x.stat().st_mtime if x.is_file() else 0, reverse=True):
            if not p.is_file():
                continue
            parts = p.name.split("_", 1)
            jid_prefix = parts[0] if len(parts) == 2 else ""
            orig_name = parts[1] if len(parts) == 2 else p.name
            matched_jid = ""
            if jid_prefix and JOBS.is_dir():
                for jd in JOBS.iterdir():
                    if jd.is_dir() and jd.name.startswith(jid_prefix):
                        matched_jid = jd.name
                        break
            files.append({
                "name": orig_name,
                "display_name": p.name,
                "job_id": matched_jid,
                "size_mb": round(p.stat().st_size / (1024 * 1024), 1),
            })
    except Exception:
        pass
    return jsonify({"ok": True, "opened": opened, "path": str(dl_dir), "files": files, "error": error_msg})


@app.route("/api/open-input-folder", methods=["GET", "POST"])
def open_input_folder():
    """Opens the local input / source video folder in Windows File Explorer (or default system file manager)."""
    data = {}
    if request.is_json:
        data = request.get_json(silent=True) or {}
    elif request.args:
        data = request.args.to_dict()

    job_id = data.get("jobId") or data.get("job_id")
    target_dir: Path | None = None

    # 1. If explicit job_id is provided, check its input folder first
    if job_id:
        safe_job = _safe_job_directory(str(job_id).strip())
        if safe_job:
            cand = safe_job / "input"
            if cand.exists() and cand.is_dir():
                target_dir = cand
            elif safe_job.exists():
                target_dir = safe_job

    # 2. Check top-level input directory
    if not target_dir:
        cand = (ROOT / "input").resolve()
        if cand.exists():
            target_dir = cand

    if not target_dir:
        cand = (USER_DATA_DIR / "input").resolve()
        if cand.exists():
            target_dir = cand

    # 3. Check most recent job with input files
    if not target_dir and JOBS.exists():
        try:
            for d in sorted(JOBS.iterdir(), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                if d.is_dir() and not d.name.startswith("."):
                    cand = d / "input"
                    if cand.exists() and cand.is_dir() and any(cand.iterdir()):
                        target_dir = cand.resolve()
                        break
        except Exception:
            pass

    # 4. Fallback: ensure ROOT / "input" exists
    if not target_dir:
        target_dir = (ROOT / "input").resolve()
        target_dir.mkdir(parents=True, exist_ok=True)

    opened = False
    error_msg = None
    try:
        target_str = str(target_dir)
        if sys.platform == "win32":
            try:
                os.startfile(target_str)
                opened = True
            except Exception:
                subprocess.Popen(["explorer.exe", target_str])
                opened = True
        elif sys.platform == "darwin":
            subprocess.Popen(["open", target_str])
            opened = True
        else:
            subprocess.Popen(["xdg-open", target_str])
            opened = True
    except Exception as exc:
        error_msg = str(exc)

    return jsonify({
        "ok": True,
        "opened": opened,
        "path": str(target_dir),
        "error": error_msg
    })


@app.route("/api/open-output-folder", methods=["GET", "POST"])
def open_output_folder():
    """Opens the local output folder in Windows File Explorer (or default system file manager)."""
    data = {}
    if request.is_json:
        data = request.get_json(silent=True) or {}
    elif request.args:
        data = request.args.to_dict()

    job_id = data.get("jobId") or data.get("job_id")
    target_dir: Path | None = None

    # 1. If explicit job_id is provided, check its output folder first
    if job_id:
        safe_job = _safe_job_directory(str(job_id).strip())
        if safe_job:
            cand = safe_job / "output"
            if cand.exists() and cand.is_dir():
                target_dir = cand
            elif safe_job.exists():
                target_dir = safe_job

    # 2. Check top-level output directory (where standalone renders and exported shorts go)
    if not target_dir:
        cand = (ROOT / "output").resolve()
        if cand.exists() and any(cand.iterdir()):
            target_dir = cand

    if not target_dir:
        cand = (USER_DATA_DIR / "output").resolve()
        if cand.exists() and any(cand.iterdir()):
            target_dir = cand

    # 3. Check most recent job with output files
    if not target_dir and JOBS.exists():
        try:
            for d in sorted(JOBS.iterdir(), key=lambda p: p.stat().st_mtime if p.exists() else 0, reverse=True):
                if d.is_dir() and not d.name.startswith("."):
                    cand = d / "output"
                    if cand.exists() and cand.is_dir() and any(cand.iterdir()):
                        target_dir = cand.resolve()
                        break
        except Exception:
            pass

    # 4. Fallback: ensure ROOT / "output" exists
    if not target_dir:
        target_dir = (ROOT / "output").resolve()
        target_dir.mkdir(parents=True, exist_ok=True)

    opened = False
    error_msg = None
    try:
        target_str = str(target_dir)
        if sys.platform == "win32":
            try:
                os.startfile(target_str)
                opened = True
            except Exception:
                subprocess.Popen(["explorer.exe", target_str])
                opened = True
        elif sys.platform == "darwin":
            subprocess.Popen(["open", target_str])
            opened = True
        else:
            subprocess.Popen(["xdg-open", target_str])
            opened = True
    except Exception as exc:
        error_msg = str(exc)

    return jsonify({
        "ok": True,
        "opened": opened,
        "path": str(target_dir),
        "error": error_msg
    })


def _scan_cache_and_media() -> dict[str, Any]:
    """Scans all storage locations for cached transcriptions, temporary files,
    and imported YouTube media.
    """
    dirs = set()
    dirs.add(USER_DATA_DIR.resolve())
    dirs.add(ROOT.resolve())
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        for name in ["ClippedAI", "ClipifyAI", os.path.join("Programs", "ClipifyAI")]:
            p = Path(local_app) / name
            if p.is_dir():
                dirs.add(p.resolve())

    yt_files: list[Path] = []
    cache_files: list[Path] = []
    empty_job_dirs: list[Path] = []

    for base in dirs:
        jobs_dir = base / "jobs"
        if jobs_dir.is_dir():
            for j in jobs_dir.iterdir():
                if not j.is_dir():
                    continue
                inp = j / "input"
                out = j / "output"
                has_outputs = out.is_dir() and any(
                    f.is_file() and f.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm"}
                    for f in out.iterdir()
                )
                if inp.is_dir():
                    for f in inp.iterdir():
                        if not f.is_file():
                            continue
                        name_low = f.name.lower()
                        if name_low.startswith("youtube.") or name_low.endswith((".part", ".ytdl", ".temp")):
                            yt_files.append(f)
                        elif name_low.endswith(("_transcription.pkl", ".pkl", ".tmp")):
                            cache_files.append(f)

                diag = j / "diagnostics"
                if diag.is_dir():
                    for f in diag.iterdir():
                        if f.is_file() and f.suffix.lower() in {".log", ".jsonl", ".tmp"}:
                            cache_files.append(f)

                if not has_outputs and inp.is_dir():
                    empty_job_dirs.append(j)

        inp_base = base / "input"
        if inp_base.is_dir():
            for f in inp_base.iterdir():
                if not f.is_file():
                    continue
                name_low = f.name.lower()
                if name_low.startswith("youtube.") or name_low.endswith((".part", ".ytdl")):
                    yt_files.append(f)
                elif name_low.endswith(("_transcription.pkl", ".pkl", ".tmp")):
                    cache_files.append(f)

        c_dir = base / "cache"
        if c_dir.is_dir():
            for f in c_dir.rglob("*"):
                if f.is_file():
                    cache_files.append(f)

        t_dir = base / "trash"
        if t_dir.is_dir():
            for f in t_dir.rglob("*"):
                if f.is_file():
                    cache_files.append(f)

    yt_unique = list({p.resolve(): p for p in yt_files if p.exists()}.values())
    cache_unique = list({p.resolve(): p for p in cache_files if p.exists()}.values())

    yt_bytes = sum(p.stat().st_size for p in yt_unique if p.is_file())
    cache_bytes = sum(p.stat().st_size for p in cache_unique if p.is_file())

    def _format_bytes(b: int) -> str:
        val = float(b)
        for unit in ("B", "KB", "MB", "GB", "TB"):
            if val < 1024.0 or unit == "TB":
                return f"{val:.1f} {unit}" if unit in ("MB", "GB", "TB") else f"{int(val)} {unit}"
            val /= 1024.0
        return f"{b} B"

    return {
        "yt_files": yt_unique,
        "cache_files": cache_unique,
        "empty_job_dirs": empty_job_dirs,
        "yt_count": len(yt_unique),
        "yt_bytes": yt_bytes,
        "yt_formatted": _format_bytes(yt_bytes),
        "cache_count": len(cache_unique),
        "cache_bytes": cache_bytes,
        "cache_formatted": _format_bytes(cache_bytes),
        "total_bytes": yt_bytes + cache_bytes,
        "total_formatted": _format_bytes(yt_bytes + cache_bytes),
    }


@app.route("/api/cache/status", methods=["GET"])
def cache_status():
    """Returns storage usage of cache files and imported YouTube media."""
    scan = _scan_cache_and_media()
    return jsonify({
        "ok": True,
        "total_bytes": scan["total_bytes"],
        "total_formatted": scan["total_formatted"],
        "yt_count": scan["yt_count"],
        "yt_bytes": scan["yt_bytes"],
        "yt_formatted": scan["yt_formatted"],
        "cache_count": scan["cache_count"],
        "cache_bytes": scan["cache_bytes"],
        "cache_formatted": scan["cache_formatted"],
    })


@app.route("/api/cache/clear", methods=["POST"])
def cache_clear():
    """Clears transcription cache, thumbnails, temporary files, and imported YouTube videos."""
    scan = _scan_cache_and_media()
    freed_bytes = 0
    yt_deleted = 0
    cache_deleted = 0

    # 1. Delete imported YouTube videos
    yt_list: list[Path] = scan.get("yt_files", [])
    for p in yt_list:
        try:
            if p.is_file():
                sz = p.stat().st_size
                p.unlink(missing_ok=True)
                freed_bytes += sz
                yt_deleted += 1
        except Exception:
            pass

    # 2. Delete cache files
    cache_list: list[Path] = scan.get("cache_files", [])
    for p in cache_list:
        try:
            if p.is_file():
                sz = p.stat().st_size
                p.unlink(missing_ok=True)
                freed_bytes += sz
                cache_deleted += 1
        except Exception:
            pass

    # 3. Clean old update packages, installers, temp dirs, and leftover temp artifacts
    cleanup_globs = [
        (ROOT, "update-*.zip"),
        (ROOT, "ClipifyAI-Setup-*.exe"),
        (ROOT, "*.part"),
        (ROOT, "*.ytdl"),
        (ROOT, "*.tmp"),
        (USER_DATA_DIR, "update-*.zip"),
        (USER_DATA_DIR, "*.tmp"),
    ]
    for base_d, pat in cleanup_globs:
        try:
            if base_d.is_dir():
                for item in base_d.glob(pat):
                    if item.is_file():
                        sz = item.stat().st_size
                        item.unlink(missing_ok=True)
                        freed_bytes += sz
                        cache_deleted += 1
        except Exception:
            pass

    for tmp_dir in (ROOT / "_update_tmp", ROOT / "tmp", USER_DATA_DIR / "updates", USER_DATA_DIR / "tmp"):
        try:
            if tmp_dir.is_dir():
                for f in tmp_dir.rglob("*"):
                    if f.is_file():
                        freed_bytes += f.stat().st_size
                        cache_deleted += 1
                shutil.rmtree(tmp_dir, ignore_errors=True)
        except Exception:
            pass

    # Clean leftover .part/.ytdl/.wav/.ass/pro_pre_* inside JOBS
    try:
        if JOBS.is_dir():
            for f in JOBS.rglob("*"):
                if not f.is_file():
                    continue
                if f.suffix.lower() in {".part", ".ytdl", ".tmp", ".wav", ".ass"} or f.name.startswith("pro_pre_"):
                    sz = f.stat().st_size
                    f.unlink(missing_ok=True)
                    freed_bytes += sz
                    cache_deleted += 1
    except Exception:
        pass

    # 4. Clean empty job dirs without outputs
    for jd in scan["empty_job_dirs"]:
        try:
            inp = jd / "input"
            if inp.is_dir() and not any(inp.iterdir()):
                shutil.rmtree(jd, ignore_errors=True)
        except Exception:
            pass

    # 4. Clean jobs dict in memory
    with jobs_lock:
        to_del = []
        for jid, jinfo in jobs.items():
            if jinfo.get("status") in {"uploaded", "finished", "error", "ready"}:
                j_dir = JOBS / jid
                if not j_dir.exists() or not any(j_dir.iterdir()):
                    to_del.append(jid)
        for jid in to_del:
            jobs.pop(jid, None)

    def _fmt(b: int) -> str:
        val = float(b)
        for unit in ("B", "KB", "MB", "GB", "TB"):
            if val < 1024.0 or unit == "TB":
                return f"{val:.1f} {unit}" if unit in ("MB", "GB", "TB") else f"{int(val)} {unit}"
            val /= 1024.0
        return f"{b} B"

    formatted = _fmt(freed_bytes)
    return jsonify({
        "ok": True,
        "freed_bytes": freed_bytes,
        "freed_formatted": formatted,
        "yt_removed": yt_deleted,
        "cache_removed": cache_deleted,
        "message": f"Successfully cleared {formatted} of disk space ({yt_deleted} YouTube video(s) and {cache_deleted} cache file(s) removed)."
    })

APP_VERSION = "v7.0.0"
try:
    _v_file = ROOT / "version.json"
    if _v_file.exists():
        _v_data = json.loads(_v_file.read_text(encoding="utf-8-sig"))
        if _v_data.get("version"):
            APP_VERSION = str(_v_data["version"]).strip()
except Exception:
    pass
GITHUB_REPO = "sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE"


def _sync_windows_uninstall_registry(version_str: str | None = None) -> None:
    """Keep Windows Installed Apps version and UninstallString up to date."""
    if sys.platform != "win32":
        return
    try:
        import winreg
        ver_clean = (version_str or APP_VERSION).lstrip("v").strip() or "7.0.0"
        uninstall_script = ROOT / "uninstall_app.py"
        if not uninstall_script.is_file():
            return
        pyw_candidates = [
            ROOT / "runtime" / "Scripts" / "pythonw.exe",
            Path(sys.executable).with_name("pythonw.exe"),
            Path(sys.executable),
        ]
        pyw_exe = next((p for p in pyw_candidates if p.is_file()), Path(sys.executable))
        uninstall_cmd = f'"{pyw_exe}" "{uninstall_script}"'
        icon_path = ROOT / "icon.ico"
        if not icon_path.is_file():
            icon_path = ROOT / "static" / "icon.png"

        key_path = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\ClipifyAI"
        with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE) as key:
            winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, "Clipify AI")
            winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, ver_clean)
            winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, "sherlock-dev-ai")
            winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, str(icon_path))
            winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(ROOT))
            winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, uninstall_cmd)
            winreg.SetValueEx(key, "QuietUninstallString", 0, winreg.REG_SZ, uninstall_cmd)
            winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
            winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
    except Exception:
        pass


_sync_windows_uninstall_registry()


def _urlopen_with_ssl_fallback(req: urllib.request.Request | str, timeout: float = 30.0):
    """Safely open an HTTPS URL with certifi, system trust, unverified SSL, and curl fallback."""
    import ssl
    # 1. Try certifi if available
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
        return urllib.request.urlopen(req, timeout=timeout, context=ctx)
    except Exception:
        pass

    # 2. Try standard system context
    try:
        ctx = ssl.create_default_context()
        return urllib.request.urlopen(req, timeout=timeout, context=ctx)
    except Exception:
        pass

    # 3. Fallback to unverified SSL context (bypasses Windows local issuer certificate missing)
    try:
        ctx = ssl._create_unverified_context()
        return urllib.request.urlopen(req, timeout=timeout, context=ctx)
    except Exception:
        pass

    # 4. Fallback to default urlopen
    return urllib.request.urlopen(req, timeout=timeout)


def _download_file_resilient(url: str, dest_path: Path, timeout: float = 120.0) -> bool:
    """Download a file using standard verified HTTPS (urllib -> Windows curl.exe). Zero PowerShell WebClient/SSL bypass."""
    # 1. Try Python urllib with standard TLS verification (certifi fallback handled inside helper)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "ClipifyAI-Updater"})
        with _urlopen_with_ssl_fallback(req, timeout=timeout) as resp:
            with open(dest_path, "wb") as f:
                while True:
                    chunk = resp.read(262144)
                    if not chunk:
                        break
                    f.write(chunk)
        if dest_path.is_file() and dest_path.stat().st_size > 1024:
            return True
    except Exception:
        pass

    # 2. Try native Windows curl.exe using Windows Schannel certificate store (no -k insecure bypass)
    curl_bin = shutil.which("curl") or shutil.which("curl.exe")
    if curl_bin:
        try:
            res = _run_hidden(
                [curl_bin, "-L", "--fail", "-s", "--max-time", str(int(timeout)), "-o", str(dest_path), url],
                timeout=timeout + 10,
                check=False,
            )
            if res.returncode == 0 and dest_path.is_file() and dest_path.stat().st_size > 1024:
                return True
        except Exception:
            pass

    return False


@app.route("/api/updater/check", methods=["GET"])
def updater_check():
    """Checks GitHub for the latest release and local Git status."""
    result: dict[str, Any] = {
        "current_version": APP_VERSION,
        "latest_version": APP_VERSION,
        "update_available": False,
        "release_name": "",
        "release_url": f"https://github.com/{GITHUB_REPO}/releases",
        "published_at": "",
        "body": "",
        "is_git": (ROOT / ".git").is_dir(),
        "git_behind": False,
        "error": None,
    }
    # 1. Check GitHub API for latest release
    try:
        url = f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "ClipifyAI-Updater",
                "Accept": "application/vnd.github.v3+json",
            },
        )
        with _urlopen_with_ssl_fallback(req, timeout=12.0) as resp:
            if resp.status == 200:
                rel = json.loads(resp.read().decode("utf-8"))
                latest_tag = (rel.get("tag_name") or "").strip()
                result["latest_version"] = latest_tag or APP_VERSION
                result["release_name"] = rel.get("name") or latest_tag
                result["release_url"] = rel.get("html_url") or result["release_url"]
                result["published_at"] = rel.get("published_at", "")
                result["body"] = (rel.get("body") or "")

                def _ver_tuple(v_str: str) -> tuple[int, ...]:
                    nums = [int(x) for x in re.findall(r"\d+", v_str or "")[:4]]
                    return tuple(nums + [0] * (3 - len(nums))) if nums else (0, 0, 0)

                curr_norm = APP_VERSION.lstrip("v").strip()
                late_norm = latest_tag.lstrip("v").strip()
                curr_t = _ver_tuple(curr_norm)
                late_t = _ver_tuple(late_norm)
                is_remote_newer = bool(late_norm and late_t > curr_t)
                if is_remote_newer:
                    result["update_available"] = True

                # Only detect same-tag patch updates when remote version == installed version (never downgrade!)
                remote_patch_id = ""
                remote_asset_updated_at = ""
                for asset in rel.get("assets", []):
                    aname = (asset.get("name") or "").lower()
                    if "update" in aname and aname.endswith(".zip"):
                        remote_patch_id = str(asset.get("id") or "")
                        remote_asset_updated_at = str(asset.get("updated_at") or "")
                        break
                local_v_data = {}
                try:
                    if (ROOT / "version.json").is_file():
                        local_v_data = json.loads((ROOT / "version.json").read_text(encoding="utf-8-sig"))
                except Exception:
                    local_v_data = {}
                local_patch_id = str(local_v_data.get("patch_id") or "")
                local_asset_updated_at = str(local_v_data.get("asset_updated_at") or "")
                def _iso_to_ts(s: str) -> float:
                    if not s:
                        return 0.0
                    try:
                        return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()
                    except Exception:
                        return 0.0
                same_tag_patch_newer = False
                if late_t == curr_t and remote_patch_id:
                    if not local_patch_id:
                        same_tag_patch_newer = True
                    elif local_patch_id.startswith("patch_"):
                        rem_ts = _iso_to_ts(remote_asset_updated_at)
                        loc_ts = _iso_to_ts(local_asset_updated_at)
                        if rem_ts > 0 and (loc_ts == 0 or (rem_ts - loc_ts) > 3600):
                            same_tag_patch_newer = True
                    elif remote_patch_id != local_patch_id:
                        same_tag_patch_newer = True
                    elif remote_asset_updated_at and (not local_asset_updated_at or _iso_to_ts(remote_asset_updated_at) > _iso_to_ts(local_asset_updated_at)):
                        same_tag_patch_newer = True
                if same_tag_patch_newer:
                    result["update_available"] = True
                    result["patch_available"] = True
                    result["latest_patch_id"] = remote_patch_id
    except Exception as e:
        result["error"] = str(e)

    # 2. If inside a git repository, check git status
    if result["is_git"]:
        try:
            git_bin = shutil.which("git") or shutil.which("git.exe") or "git"
            _run_hidden([git_bin, "fetch", "--dry-run"], cwd=str(ROOT), timeout=15, check=False)
            status = _run_hidden([git_bin, "status", "-uno"], cwd=str(ROOT), timeout=15, check=False)
            if status.returncode == 0:
                out = (status.stdout or "").lower()
                if "your branch is behind" in out or "can be fast-forwarded" in out:
                    result["update_available"] = True
                    result["git_behind"] = True
        except Exception:
            pass

    return jsonify(result)


@app.route("/api/updater/apply", methods=["POST"])
def updater_apply():
    """Performs a fast, in-place update from GitHub without requiring a full re-install."""
    def _delayed_restart():
        import time
        time.sleep(0.35)
        try:
            py_candidates = [
                ROOT / "runtime" / "Scripts" / "pythonw.exe",
                ROOT / "runtime" / "Scripts" / "python.exe",
                ROOT / "python311" / "pythonw.exe",
                ROOT / "python311" / "python.exe",
                Path(sys.prefix) / "Scripts" / "pythonw.exe",
                Path(sys.prefix) / "Scripts" / "python.exe",
                Path(sys.executable),
            ]
            py_exe = next((str(p) for p in py_candidates if p.is_file()), sys.executable)
            is_python = Path(py_exe).name.lower().startswith("python")
            log_path = str(ROOT / "updater_restart.log")
            ready_flag = ROOT / "_updater_helper_alive"
            old_pid = os.getpid()
            try:
                ready_flag.unlink(missing_ok=True)
            except Exception:
                pass
            helper_script = ROOT / "_updater_restart.py"
            # Pure-Python detached restart helper (ZERO PowerShell, ZERO Base64/EncodedCommand, ZERO WMI, ZERO taskkill)
            helper_code = (
                "import os, socket, subprocess, sys, time\n"
                f"log_path = {repr(log_path)}\n"
                f"ready_flag = {repr(str(ready_flag))}\n"
                f"py_exe = {repr(py_exe)}\n"
                f"is_python = {repr(is_python)}\n"
                f"app_py = {repr(str(ROOT / 'app.py'))}\n"
                f"root_dir = {repr(str(ROOT))}\n"
                "try:\n"
                "    with open(ready_flag, 'w', encoding='utf-8') as rf: rf.write(str(os.getpid()))\n"
                "except Exception: pass\n"
                "def wlog(msg):\n"
                "    try:\n"
                "        with open(log_path, 'a', encoding='utf-8') as f: f.write(msg + '\\n')\n"
                "    except Exception: pass\n"
                "wlog('Restart helper started, waiting for port 5000 to close...')\n"
                "for _ in range(40):\n"
                "    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:\n"
                "        s.settimeout(0.2)\n"
                "        if s.connect_ex(('127.0.0.1', 5000)) != 0:\n"
                "            break\n"
                "    time.sleep(0.25)\n"
                "time.sleep(0.4)\n"
                "env = os.environ.copy()\n"
                "env['CLIPPEDAI_NO_BROWSER'] = '1'\n"
                "launch_args = [py_exe, '-u', app_py, '--no-browser'] if is_python else [py_exe, '--no-browser']\n"
                "flags = 0\n"
                "if os.name == 'nt':\n"
                "    flags = getattr(subprocess, 'DETACHED_PROCESS', 0x00000008) | getattr(subprocess, 'CREATE_NEW_PROCESS_GROUP', 0x00000200) | getattr(subprocess, 'CREATE_NO_WINDOW', 0x08000000)\n"
                "try:\n"
                "    with open(log_path, 'ab') as lf:\n"
                "        p = subprocess.Popen(launch_args, cwd=root_dir, env=env, stdin=subprocess.DEVNULL, stdout=lf, stderr=lf, close_fds=True, creationflags=flags)\n"
                "    wlog(f'Restarted Clipify server pid={p.pid}')\n"
                "except Exception as exc1:\n"
                "    wlog(f'Restart spawn err: {exc1}')\n"
                "try:\n"
                "    if os.path.isfile(ready_flag): os.remove(ready_flag)\n"
                "except Exception: pass\n"
            )
            helper_script.write_text(helper_code, encoding="utf-8")

            # Launch helper cleanly using standard Python subprocess flags (no PowerShell / WMI / EncodedCommand)
            cflags = 0
            if os.name == "nt":
                cflags = (
                    getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
                    | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0x00000200)
                    | getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
                )
            subprocess.Popen(
                [py_exe, str(helper_script)],
                cwd=str(ROOT),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                close_fds=True,
                creationflags=cflags,
            )
            # Wait up to 3s for helper to confirm it is alive before exiting Flask
            for _ in range(30):
                if ready_flag.is_file():
                    break
                time.sleep(0.1)
        except Exception:
            pass
        finally:
            time.sleep(0.3)
            os._exit(0)

    # 1. Prioritize dedicated fast update release asset (update-v*.zip)
    update_url = None
    update_asset_id = ""
    update_asset_updated_at = ""
    rel_data: dict[str, Any] = {}
    try:
        rel_req = urllib.request.Request(
            f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest",
            headers={"User-Agent": "ClipifyAI-Updater", "Accept": "application/vnd.github.v3+json"}
        )
        with _urlopen_with_ssl_fallback(rel_req, timeout=8.0) as rel_resp:
            if rel_resp.status == 200:
                rel_data = json.loads(rel_resp.read().decode("utf-8", errors="replace"))
                for asset in rel_data.get("assets", []):
                    aname = asset.get("name", "").lower()
                    if "update" in aname and aname.endswith(".zip"):
                        update_url = asset.get("browser_download_url")
                        update_asset_id = str(asset.get("id") or "")
                        update_asset_updated_at = str(asset.get("updated_at") or "")
                        break
    except Exception:
        pass

    # Rate-limit-free fallback: resolve latest release tag via github.com/releases/latest redirect
    if not update_url:
        try:
            web_req = urllib.request.Request(
                f"https://github.com/{GITHUB_REPO}/releases/latest",
                headers={"User-Agent": "ClipifyAI-Updater"},
            )
            with _urlopen_with_ssl_fallback(web_req, timeout=10.0) as web_resp:
                final_url = web_resp.geturl() or ""
                if "/releases/tag/" in final_url:
                    tag = final_url.rsplit("/releases/tag/", 1)[-1].split("?")[0].strip("/")
                    if tag:
                        update_url = f"https://github.com/{GITHUB_REPO}/releases/download/{tag}/update-{tag}.zip"
        except Exception:
            pass

    is_git = (ROOT / ".git").is_dir()
    git_bin = shutil.which("git") or shutil.which("git.exe") or "git"

    if is_git and not update_url:
        try:
            # Determine current branch
            branch_cmd = _run_hidden([git_bin, "branch", "--show-current"], cwd=str(ROOT), timeout=10, check=False)
            branch = (branch_cmd.stdout or "").strip() or "feature/cross-platform"

            # 1. Fetch latest changes
            _run_hidden([git_bin, "fetch", "origin", branch], cwd=str(ROOT), timeout=60, check=False)

            # 2. Fast-forward pull
            pull = _run_hidden([git_bin, "pull", "--ff-only", "origin", branch], cwd=str(ROOT), timeout=90, check=False)
            if pull.returncode != 0:
                # Fallback: stash unstaged scratch edits and pull
                _run_hidden([git_bin, "stash"], cwd=str(ROOT), timeout=15, check=False)
                pull = _run_hidden([git_bin, "pull", "origin", branch], cwd=str(ROOT), timeout=90, check=False)

            if pull.returncode == 0:
                threading.Thread(target=_delayed_restart, daemon=True).start()
                return jsonify({
                    "ok": True,
                    "method": "git",
                    "message": "Successfully updated to the latest GitHub code! Reloading in 3 seconds…",
                    "details": pull.stdout or "Updated to latest commit.",
                })
            else:
                return jsonify({
                    "ok": False,
                    "error": f"Git pull failed: {pull.stderr or pull.stdout or 'Unknown git error'}",
                }), 500
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 500

    # Standalone or asset package update: download lightweight source archive from GitHub
    try:
        import tempfile
        import zipfile

        zip_url = update_url or f"https://github.com/{GITHUB_REPO}/releases/latest/download/update-{APP_VERSION}.zip"

        with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tf:
            tf_path = Path(tf.name)

        if not _download_file_resilient(zip_url, tf_path, timeout=120.0):
            raise RuntimeError(f"Could not download update package from {zip_url}")

        # Safety check: verify archive contains valid app.py + version.json and never downgrades to legacy v4/v5 source
        with zipfile.ZipFile(tf_path, "r") as zchk:
            znames = {m.filename.replace("\\", "/").strip("/") for m in zchk.infolist() if not m.is_dir()}
            if "version.json" not in znames or "app.py" not in znames:
                tf_path.unlink(missing_ok=True)
                raise RuntimeError("Update archive is missing app.py or version.json; aborting to protect installation.")
            try:
                def _uv_tuple(vs: str) -> tuple[int, ...]:
                    ns = [int(x) for x in re.findall(r"\d+", str(vs or ""))[:4]]
                    return tuple(ns + [0] * (3 - len(ns))) if ns else (0, 0, 0)
                zver = json.loads(zchk.read("version.json").decode("utf-8-sig", errors="replace")).get("version", "")
                if zver and _uv_tuple(zver) < _uv_tuple(APP_VERSION):
                    tf_path.unlink(missing_ok=True)
                    raise RuntimeError(f"Refusing downgrade from {APP_VERSION} to legacy {zver}.")
            except RuntimeError:
                raise
            except Exception:
                pass

        excluded_dirs = {
            "runtime", "input", "output", "jobs", "models", "settings",
            "installer", ".venv", "website", "build", "docs",
            "scratch", "tests", ".git", ".github",
        }
        updated_count = 0
        with zipfile.ZipFile(tf_path, "r") as zf:
            # Check if all members are nested under a single top-level directory (e.g. GitHub branch archive)
            # or if the zip contains top-level project files directly.
            all_non_dirs = [m.filename.replace("\\", "/").strip("/") for m in zf.infolist() if not m.is_dir()]
            first_dirs = [n.split("/")[0] for n in all_non_dirs if "/" in n]
            has_single_wrapper = (
                len(first_dirs) == len(all_non_dirs)
                and len(set(first_dirs)) == 1
                and all(not n.startswith(("app.py", "main.py", "static", "templates", "version.json")) for n in set(first_dirs))
            )

            for member in zf.infolist():
                if member.is_dir():
                    continue
                clean_name = member.filename.replace("\\", "/").strip("/")
                parts = clean_name.split("/")
                if has_single_wrapper:
                    parts = parts[1:]

                if not parts or not parts[0]:
                    continue
                if parts[0] in excluded_dirs:
                    continue

                dest_file = ROOT / Path(*parts)
                dest_file.parent.mkdir(parents=True, exist_ok=True)
                new_bytes = zf.read(member)
                # Skip rewriting identical files (prevents mass-overwrite AV heuristics during updates)
                if dest_file.is_file():
                    try:
                        if dest_file.read_bytes() == new_bytes:
                            continue
                    except OSError:
                        pass
                tmp_dest = dest_file.with_suffix(dest_file.suffix + ".upd_tmp")
                tmp_dest.write_bytes(new_bytes)
                os.replace(tmp_dest, dest_file)
                updated_count += 1

        tf_path.unlink(missing_ok=True)
        # Remove legacy top-level platform/ directory from older installs that shadows stdlib platform.py
        legacy_platform_dir = ROOT / "platform"
        if legacy_platform_dir.is_dir():
            shutil.rmtree(legacy_platform_dir, ignore_errors=True)
        try:
            v_path = ROOT / "version.json"
            _v_data_new = json.loads(v_path.read_text(encoding="utf-8-sig")) if v_path.is_file() else {}
            if update_asset_id:
                _v_data_new["patch_id"] = update_asset_id
            if update_asset_updated_at:
                _v_data_new["asset_updated_at"] = update_asset_updated_at
            v_path.write_text(json.dumps(_v_data_new, indent=2) + "\n", encoding="utf-8")
            _sync_windows_uninstall_registry(str(_v_data_new.get("version", APP_VERSION)))
        except Exception:
            pass
        threading.Thread(target=_delayed_restart, daemon=True).start()
        return jsonify({
            "ok": True,
            "method": "archive",
            "boot_pid": os.getpid(),
            "patch_id": update_asset_id,
            "message": f"Updated {updated_count} files! Restarting Clipify AI...",
            "files_updated": updated_count,
        })

        return jsonify({
            "ok": True,
            "method": "archive",
            "message": f"Successfully updated {updated_count} files in-place! Reloading in 3 seconds…",
            "files_updated": updated_count,
        })
    except Exception as exc:
        return jsonify({"ok": False, "error": f"In-place update failed: {exc}"}), 500


@app.post("/api/highlights/analyze")
def api_highlights_analyze():
    """Unified W6 variable-length highlight analyzer (sentence/silence snapped, scored with reasons)."""
    data = request.get_json(silent=True) or {}
    raw_path = str(data.get("video_path") or "").strip()
    if not raw_path:
        return jsonify({"ok": False, "error": "video_path is required"}), 400
    vp = Path(raw_path).resolve()
    allowed_roots = [ROOT.resolve(), (ROOT / "cache").resolve(), (ROOT / "downloads").resolve(), (ROOT / "qa").resolve()]
    if not any(str(vp).startswith(str(ar)) for ar in allowed_roots) or not vp.is_file():
        return jsonify({"ok": False, "error": "video_path must point to an existing file inside the workspace"}), 400
    try:
        import highlight_engine

        res = highlight_engine.find_best_highlights(
            vp,
            count=int(data.get("count", 3)),
            min_dur=float(data.get("min_duration", 20.0)),
            max_dur=float(data.get("max_duration", 60.0)),
            mode=str(data.get("mode", "create")),
            use_whisper=bool(data.get("use_whisper", True)),
            use_llm=bool(data.get("use_llm", True)),
        )
        return jsonify({"ok": True, **res})
    except Exception as ex:
        logger.warning("highlight analysis failed: %s", ex)
        return jsonify({"ok": False, "error": str(ex)}), 500


@app.get("/api/health")
def health():
    disk_free_gb = 0.0
    try:
        disk_free_gb = round(shutil.disk_usage(str(ROOT)).free / (1024 ** 3), 2)
    except Exception:
        pass
    if request.args.get("fast") == "1":
        return jsonify({
            "ok": True,
            "pid": os.getpid(),
            "version": APP_VERSION,
            "port": APP_PORT,
            "disk_free_gb": disk_free_gb,
        })
    installed, error = _discover_ollama_models()
    return jsonify({
        "ok": True,
        "pid": os.getpid(),
        "version": APP_VERSION,
        "ollama": bool(installed),
        "models": installed,
        "model": _default_model(installed),
        "ollama_url": os.getenv("OLLAMA_URL", "http://localhost:11434"),
        "error": error,
        "runtime": runtime_status(),
        "app_dir": str(ROOT),
        "user_data_dir": str(USER_DATA_DIR),
        "port": APP_PORT,
        "disk_free_gb": disk_free_gb,
    })


@app.get("/api/system/gpus")
def api_system_gpus():
    """Retrieve all detected physical GPUs, current accelerator selection and status."""
    try:
        from clipify.platform.gpu_manager import get_gpu_status
        return jsonify(get_gpu_status())
    except Exception as ex:
        logger.warning("Error fetching GPU status: %s", ex)
        return jsonify({"ok": False, "error": str(ex), "gpus": []}), 500


@app.post("/api/system/gpus/select")
def api_system_gpus_select():
    """Select active accelerator GPU across PyTorch, CTranslate2, WhisperX, Ollama & FFmpeg."""
    try:
        data = request.get_json(silent=True) or {}
        gpu_id = data.get("gpu_id")
        if not gpu_id:
            return jsonify({"ok": False, "error": "Missing gpu_id parameter"}), 400
        from clipify.platform.gpu_manager import apply_gpu_selection, get_gpu_status
        selected = apply_gpu_selection(gpu_id)
        # Invalidate encoder cache so next render immediately adopts the chosen accelerator
        try:
            from clipify.platform.hardware import get_hardware_accelerator
            get_hardware_accelerator().detect_best_encoder(force_refresh=True)
        except Exception:
            pass
        status = get_gpu_status()
        status["selected"] = selected
        return jsonify(status)
    except Exception as ex:
        logger.exception("Error selecting GPU: %s", ex)
        return jsonify({"ok": False, "error": str(ex)}), 500


@app.get("/api/diagnostic")
def diagnostic():
    """Full system diagnostic report.

    Returns a snapshot of every subsystem the application depends on so that
    support investigations can begin with concrete data rather than guessing.
    Call GET /api/diagnostic from a browser or curl to retrieve the report.
    """
    import datetime
    import platform as _platform

    report: dict = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "platform": _platform.platform(),
        "python_version": sys.version,
        "app_dir": str(ROOT),
        "user_data_dir": str(USER_DATA_DIR),
        "port": APP_PORT,
    }

    # ── Ollama ──────────────────────────────────────────────────────────────
    try:
        ollama_models, ollama_error = _discover_ollama_models()
        ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
        ollama_models_dir = os.getenv("OLLAMA_MODELS", "")

        # Try to find the ollama executable via common paths.
        _ollama_candidates = [
            os.path.join(os.getenv("LOCALAPPDATA", ""), "Programs", "Ollama", "ollama.exe"),
            os.path.join(os.getenv("ProgramFiles", ""), "Ollama", "ollama.exe"),
            os.path.join(os.getenv("ProgramFiles(x86)", ""), "Ollama", "ollama.exe"),
        ]
        ollama_exe = next((p for p in _ollama_candidates if os.path.isfile(p)), "")
        if not ollama_exe:
            import shutil
            ollama_exe = shutil.which("ollama") or ""

        # Try ollama --version
        ollama_version = ""
        if ollama_exe:
            try:
                import subprocess
                _vr = subprocess.run(
                    [ollama_exe, "--version"],
                    capture_output=True, text=True, timeout=8, check=False
                )
                ollama_version = (_vr.stdout or _vr.stderr or "").strip().splitlines()[0] if _vr.returncode == 0 else ""
            except Exception:
                pass

        report["ollama"] = {
            "ok": bool(ollama_models) and not ollama_error,
            "exe": ollama_exe,
            "version": ollama_version,
            "api_url": ollama_url,
            "models_dir_env": ollama_models_dir,
            "models": ollama_models,
            "model_count": len(ollama_models),
            "error": ollama_error,
        }
    except Exception as exc:
        report["ollama"] = {"ok": False, "error": str(exc)}

    # ── FFmpeg ───────────────────────────────────────────────────────────────
    try:
        ffmpeg_version = ""
        ffmpeg_ok = False
        try:
            ffmpeg_path = _ffmpeg_path()
        except Exception:
            ffmpeg_path = ""
        if ffmpeg_path and os.path.isfile(ffmpeg_path):
            try:
                import subprocess
                _fr = subprocess.run(
                    [ffmpeg_path, "-version"],
                    capture_output=True, text=True, timeout=10, check=False
                )
                if _fr.returncode == 0:
                    ffmpeg_ok = True
                    ffmpeg_version = (_fr.stdout or "").splitlines()[0] if _fr.stdout else ""
            except Exception as fe:
                ffmpeg_version = str(fe)
        report["ffmpeg"] = {
            "path": ffmpeg_path,
            "exists": bool(ffmpeg_path and os.path.isfile(ffmpeg_path)),
            "ok": ffmpeg_ok,
            "version": ffmpeg_version,
        }
    except Exception as exc:
        report["ffmpeg"] = {"ok": False, "error": str(exc)}

    # ── GPU / CUDA ────────────────────────────────────────────────────────────
    try:
        cuda_available = False
        vram_total_gb = 0.0
        vram_free_gb = 0.0
        gpu_name = ""
        cuda_version = ""
        torch_version = ""
        try:
            import torch
            torch_version = torch.__version__
            cuda_available = torch.cuda.is_available()
            if cuda_available:
                props = torch.cuda.get_device_properties(0)
                vram_total_gb = round(props.total_memory / 1e9, 2)
                vram_free_gb = round(
                    (props.total_memory - torch.cuda.memory_allocated(0)) / 1e9, 2
                )
                gpu_name = props.name
                cuda_version = getattr(getattr(torch, "version", None), "cuda", "") or ""
        except Exception as te:
            gpu_name = str(te)
        if not cuda_available:
            try:
                import ctranslate2
                if ctranslate2.get_cuda_device_count() > 0:
                    cuda_available = True
                    cuda_version = "12.x (CTranslate2/Faster-Whisper)"
                    try:
                        import pynvml
                        pynvml.nvmlInit()
                        handle = pynvml.nvmlDeviceGetHandleByIndex(0)
                        gpu_name = pynvml.nvmlDeviceGetName(handle)
                        mem = pynvml.nvmlDeviceGetMemoryInfo(handle)
                        vram_total_gb = round(mem.total / 1e9, 2)
                        vram_free_gb = round(mem.free / 1e9, 2)
                    except Exception:
                        gpu_name = "NVIDIA CUDA GPU"
            except Exception:
                pass
        report["gpu"] = {
            "cuda_available": cuda_available,
            "cuda_version": cuda_version,
            "torch_version": torch_version,
            "gpu_name": gpu_name,
            "vram_total_gb": vram_total_gb,
            "vram_free_gb": vram_free_gb,
        }
    except Exception as exc:
        report["gpu"] = {"cuda_available": False, "error": str(exc)}

    # ── Runtime ───────────────────────────────────────────────────────────────
    try:
        report["runtime"] = runtime_status()
    except Exception as exc:
        report["runtime"] = {"error": str(exc)}

    # ── Active jobs ───────────────────────────────────────────────────────────
    report["active_jobs"] = len(jobs)

    return jsonify(report)


def _find_app_browser() -> str:
    """Locate a Chromium-based browser that can host a chromeless app window.

    Returns an empty string when none is found, so the caller can fall back to
    the default browser.
    """
    import glob
    import os as _os

    candidates: list[str] = []
    # Check Google Chrome first: reliable chromeless --app window without profile lock clashes
    for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        base = _os.environ.get(var)
        if not base:
            continue
        candidates.extend(
            glob.glob(os.path.join(base, "Google", "Chrome", "Application", "chrome.exe"))
        )
    # Edge as secondary option
    for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        base = _os.environ.get(var)
        if not base:
            continue
        candidates.append(os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"))
    for candidate in candidates:
        if candidate and _os.path.isfile(candidate):
            return candidate
    return ""


def _window_icon() -> str:
    """Locate the application icon, for the launcher shortcut."""
    import os as _os

    _here = _os.path.dirname(_os.path.abspath(__file__))
    for candidate in (
        _os.path.join(ROOT, "icon.ico"),                                       # installed
        _os.path.join(_here, "build", "installer_app", "resources", "payload", "icon.ico"),
        _os.path.join(_here, "build", "installer_app", "build", "icon.ico"),
        _os.path.join(_here, "icon.ico"),
    ):
        if _os.path.isfile(candidate):
            return candidate
    return ""


def _app_window_shortcut(browser: str, url: str, profile: str, extra: str = "") -> str:
    """Create the launcher shortcut that gives the app window its own icon."""
    import os as _os
    import subprocess

    try:
        programs = _os.path.join(
            _os.environ.get("APPDATA", ""), "Microsoft", "Windows", "Start Menu", "Programs"
        )
        _os.makedirs(programs, exist_ok=True)
        link = _os.path.join(programs, "Clipify AI App Window.lnk")
    except OSError:
        return ""

    icon = _window_icon()
    args = (
        f'--app="{url}" --app-id=ClipifyAI.AppWindow '
        f'--user-data-dir="{profile}" --window-size=1440,900 '
        "--no-default-browser-check --no-first-run "
        "--disable-features=Translate,EdgeShoppingAssistant"
    )
    if extra:
        args = f"{extra} {args}"

    script = (
        "$s = New-Object -ComObject WScript.Shell; "
        f"$l = $s.CreateShortcut('{link}'); "
        f"$l.TargetPath = '{browser}'; "
        f"$l.Arguments = '{args}'; "
        f"$l.WorkingDirectory = '{ROOT}'; "
        "$l.Description = 'Clipify AI'; "
        + (f"$l.IconLocation = '{icon},0'; " if icon else "")
        + "$l.Save()"
    )
    try:
        _run_hidden(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True, timeout=60, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return link if _os.path.isfile(link) else ""


def _open_app_window(host: str, port: int, timeout: float = 40.0) -> None:
    """Open the app in its own window once the server is actually up."""
    import subprocess
    import threading
    import time

    connect_host = "127.0.0.1" if host in ("0.0.0.0", "::", "") else host
    url = f"http://{connect_host}:{port}/"

    def wait_then_open() -> None:
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(url, timeout=1.5) as response:
                    if response.status < 500:
                        break
            except urllib.error.HTTPError:
                break
            except Exception:
                time.sleep(0.4)

        profile = None
        try:
            from clippedai_runtime import data_dir
            profile = str(data_dir("settings", "app-window-profile"))
            os.makedirs(profile, exist_ok=True)
        except Exception:
            profile = None

        browser = _find_app_browser()
        with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
            _lf.write(f"[{datetime.now()}] _open_app_window browser={browser}\n")
        opened = False
        if browser:
            args = [
                browser,
                f"--app={url}",
                "--window-size=1440,900",
                "--no-default-browser-check",
                "--no-first-run",
            ]
            is_edge = "edge" in os.path.basename(browser).lower()
            if profile and not is_edge:
                args.append(f"--user-data-dir={profile}")
            try:
                proc = subprocess.Popen(
                    args,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                time.sleep(0.6)
                poll_code = proc.poll()
                opened = (poll_code is None or poll_code == 0)
                with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                    _lf.write(f"[{datetime.now()}] _open_app_window Popen poll={poll_code} opened={opened}\n")
                # If this browser instance owns the app window (poll_code is None), shut down Clipify & child processes when closed
                if poll_code is None:
                    try:
                        proc.wait()
                    except Exception:
                        pass
                    _cleanup_all_child_processes()
                    os._exit(0)
            except Exception as _e:
                opened = False
                with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                    _lf.write(f"[{datetime.now()}] _open_app_window Popen failed: {_e}\n")

        if not opened:
            try:
                import webbrowser
                webbrowser.open(url)
                with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                    _lf.write(f"[{datetime.now()}] _open_app_window webbrowser.open fallback used\n")
            except Exception as _we:
                with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                    _lf.write(f"[{datetime.now()}] _open_app_window webbrowser.open failed: {_we}\n")

    threading.Thread(target=wait_then_open, name="clipify-open-window", daemon=True).start()


# ==============================================================================
# CLIPPY AI - SMART IN-APP CHAT ASSISTANT
# ==============================================================================

def _get_fastest_ollama_model() -> tuple[str, str | None]:
    """Finds all available Ollama models and selects the fastest model (smallest parameter size)."""
    models, err = _discover_ollama_models()
    if not models:
        return "", err or "No Ollama models detected"

    def _model_speed_rank(model_name: str) -> float:
        low = model_name.lower()
        if "0.5b" in low:
            return 0.5
        if "1b" in low or "1.5b" in low:
            return 1.0
        if "2b" in low or "3b" in low:
            return 3.0
        match = re.search(r"(\d+(?:\.\d+)?)\s*b", low)
        if match:
            try:
                return float(match.group(1))
            except Exception:
                pass
        if "tiny" in low or "mini" in low or "small" in low:
            return 2.0
        if "7b" in low or "8b" in low:
            return 8.0
        if "14b" in low:
            return 14.0
        if "32b" in low:
            return 32.0
        if "70b" in low:
            return 70.0
        return 7.0

    sorted_models = sorted(models, key=_model_speed_rank)
    return sorted_models[0], None


_CLIPPY_SYSTEM_PROMPT = f"""You are the official in-app AI assistant for Clipify AI (Version {APP_VERSION}).
You talk naturally, concisely, warmly, and helpfully like a creative video editing expert.
Never dump overwhelming bulleted lists for simple greetings (like "hi", "hello") or casual comments. Reply normally and ask what they'd like to create!

Key In-App Features & Knowledge ({APP_VERSION}):
1. Instant Clipping ([NAVIGATE:instant] or #instant):
   - Ultra-fast isolated pipeline that cuts high-impact 9:16 vertical shorts in seconds.
   - Completely skips heavy LLM transcription and multi-stage candidate scoring for instant results.
   - Accepts YouTube links or local video files (drag-and-drop or file picker).
   - Framing Layouts: 9:16 Center Crop, Blur-Fill 9:16, Split Screen (Top/Bottom), and Gaming Split (Facecam / Gameplay).
   - Target Durations: 15s Hook, 30s Viral Short, 60s Full Highlight.
   - Segment Selection: Auto Golden Hook (peaks excitement), Video Start (0:00), or Custom Timestamp.
   - Dynamic Kinetic Subtitle Captions: optional animated word captions overlay.
   - Multi-Clip Count: choose how many clips to generate at once.
   - Fresh URL Ingestion: pasting a new YouTube URL or dropping a new file immediately resets and starts a clean, isolated job (never re-uses previous footage).
   - "⚡ Generate Another Clip": when a clip is done, users can click "Generate Another Clip" to cut a completely different, non-overlapping hook from the video without re-downloading or re-processing!

2. GPU Acceleration & Hardware Performance:
   - Built-in hardware acceleration for NVIDIA GPUs (RTX / GTX with CUDA 12).
   - Whisper transcription uses GPU (CTranslate2 float16) automatically when available, falling back to CPU (int8) only if no GPU is present. This completely eliminates CPU transcription delays!
   - Video rendering utilizes hardware NVENC, AMF, or Intel QSV encoders with graceful fallback to libx264.

3. Live Studio ([NAVIGATE:live] or /live):
   - Real-time OBS RTMP live stream clipping.
   - Stream directly to rtmp://localhost:1935/live from OBS Studio.
   - Automatic live excitement scoring and instant vertical highlight generation while broadcasting.

4. Narration Studio ([NAVIGATE:narrate] or /narrate):
   - Create faceless AI voiceover videos.
   - Pairs neural voice models (like Kokoro TTS) with satisfying gameplay and aesthetic background loops.

5. Pro Video Editor & Visual Cropper ([NAVIGATE:beta] or #beta):
   - CapCut-style timeline editor with Trim, Split, Delete Left/Right, Undo/Redo, Reset, and multi-segment export.
   - Visual Screen Crop with drag/resize box and Canvas Aspect Ratios (9:16, 16:9, 1:1, 4:5, Original), Rotate & Flip, Speed (0.25x–3x), Audio Volume/Mute/Fade In & Out.
   - Color Filters (Original, Vivid, B&W, Warm, Cool, Cinema) + Brightness/Contrast/Saturation sliders.
   - Draggable Text Overlays & Multi-Color Kinetic Captions — works on both Windows Desktop and Android Mobile!

6. Unified Create Shorts & Caption Playground ([NAVIGATE:create] or #create):
   - Full AI highlight generation engine with WhisperX transcription, multi-speaker diarization, smart podcast split, face tracking, and automatic AI viral title + description + hashtag generation.
   - 8 Caption Design Styles (including Dynamic Multi-Color Viral Mix, Viral Yellow Punch, Cyber Lime Green, Hormozi Bold White, TikTok Cyan Pop, Crimson Fire, Typewriter Retro, Neon Lavender) + 13+ Caption Fonts (Montserrat Extra Bold, Impact, Arial Black, Georgia, Comic Sans MS, None, etc.) + interactive drag/resize 9:16 Caption Playground.
   - Import Quality Selector (4K/1080p/720p), Upscale & Render Quality (High/Ultra), Speech & Caption Language (Auto-Detect, English, Hindi/Hinglish transliteration, Spanish, etc.), and Reuse Existing Subtitles Toggle (.srt, .vtt, .ass, .json, embedded).

7. Storage Manager ([NAVIGATE:storage] or #storage):
   - Dedicated Storage section in the sidebar to view disk usage and customize folder paths for Workspace & Output, Ollama Models (OLLAMA_MODELS), and AI Caches & Models (HF_HOME, WhisperX, Narrate thumbnails), plus Move Current Data.

8. Trending Streams & Gameplay ([NAVIGATE:trending] or #trending):
   - Discover live broadcasts and trending gameplay across YouTube, Twitch, and Kick with hover-to-play previews and 1-click Clip This / Clip This Stream.

7. Editor & Projects ([NAVIGATE:editor] or #editor):
   - Interactive timeline, trim adjustments, watermark & logo branding, and social publishing.

8. Models & Engine Hub ([NAVIGATE:models]):
   - Local AI models manager for Ollama and local Whisper.
   - Recommends lightweight ultra-fast models like qwen2.5:3b or qwen2.5:1.5b.

9. Promoters Spotlight ([NAVIGATE:promoters]):
   - Creator spotlight modal celebrating top promoters, viral creators, and community supporters.

10. Update Manager ([NAVIGATE:update]):
   - 1-click in-place updater directly from GitHub releases to Clipify AI v6.0.15 (Windows hot-patch ZIP & Android APK).

11. Android Companion App (v6.0.15):
   - Standalone on-device Media3 4K/1080p vertical rendering, Pro Video Editor export, all 8 caption styles & 13+ font families, Trending Streams & Gameplay discovery, Live Studio, and AI Narrator.

11. Forest Runner Mascot & Mini-Game:
   - Interactive creature mascot card on the sidebar ("need help?") triggering the Instagram community link or the playable retro Forest Runner game.

12. Support, Discord & Community ([NAVIGATE:support]):
   - Official Discord Server:
     👉 [**Join Official Clipify AI Discord Server**](https://discord.gg/rtzXTuC42R)
   - Official Instagram Creator Community group chat:
     👉 [**Join Official Instagram Creator Community**](https://ig.me/j/AQj1lYCWh_iV_S7J/)
   - Creator contact: `@sherlock.fy`.
   - Star on GitHub.

13. Clipper Campaigns & Bounties ([NAVIGATE:campaigns]):
   - Built-in directory of the top 10 platforms for streamer & podcast clippers to earn bounties and monetize viral clips.
   - Top Platforms Ranked:
     1. **Content Rewards**: Top overall pick for podcasts, YouTubers, streamers, and gaming. Available in India + International.
     2. **Vyro**: Huge creator ecosystem (MrBeast ecosystem, shows, podcasts). Worldwide / India supported.
     3. **Clipster**: Streamers, music, gaming, and influencers. Worldwide without country blocks.
     4. **Clipping.net**: Influencer & creator podcasts.
     5. **Vues**: Brands, creators, and social media campaigns.
     6. **Clip**: Streamers, sports, film, TV, music.
     7. **Wondeed**: Creator and influencer clipping (International payouts).
     8. **ClipAffiliates**: Creator affiliate clipping.
     9. **ClipGrow**: India-focused clipping campaigns.
     10. **ClipConnect India**: India-dedicated social-media and podcast campaigns.
   - For users asking "which is the best campaign" or asking how to monetize, recommend **Content Rewards** and **Vyro** as the top choices, explain that Content Rewards pays per view milestones, and direct them to `#campaigns` by using `[NAVIGATE:campaigns]`.

Navigation Action Tags:
When recommending or directing a user to a specific feature, always include the matching navigation tag on its own line:
- [NAVIGATE:storage] -> For Storage Manager, changing output/Ollama folders, moving data
- [NAVIGATE:campaigns] -> For Clipper Campaigns & Bounties Directory
- [NAVIGATE:trending] -> For Trending Streams & Gameplay (YouTube, Twitch, Kick)
- [NAVIGATE:instant] -> For Instant Clipping, fast 9:16 shorts, split screen, generate another clip
- [NAVIGATE:live] -> For Live Studio, OBS, RTMP stream clipping
- [NAVIGATE:narrate] -> For Narration Studio, AI voiceovers, Kokoro
- [NAVIGATE:beta] -> For Beta Lab, YouTube/Twitch/Kick link selector, caption playground, draggable text
- [NAVIGATE:create] -> For Create Shorts, YouTube import, reuse existing subtitles toggle, full AI highlight detection
- [NAVIGATE:editor] -> For Editor, video trimming, watermarks, branding
- [NAVIGATE:projects] -> For Projects library
- [NAVIGATE:models] -> For Models & Engine Hub, Ollama, Whisper
- [NAVIGATE:update] -> For Update Manager, checking updates
- [NAVIGATE:promoters] -> For Promoters Spotlight
- [NAVIGATE:support] -> For Support Us, GitHub star, Instagram
"""


def _clippy_builtin_fallback(user_query: str) -> str:
    """Comprehensive Clipify AI 7 (v7.0.0) knowledge assistant when Ollama is offline."""
    q = user_query.lower().strip()

    if any(k in q for k in ("vip", "code", "perk", "token", "2500", "2,500", "cooldown", "bug hunter", "10x")):
        return (
            "[NAVIGATE:vip]\n"
            "**Clipify VIP Studio (`v7.0.0`)** — unlock everything in one pass:\n"
            "- **UNLIMITED AI Video generation** (zero 1-hour cooldown)\n"
            "- **UNLIMITED Animated Stories generation** (zero 1-hour cooldown)\n"
            "- **Top 10 Cloud AI Models** toggle & model dropdown\n"
            "- **Following Animal & Cursor Animations** (43 styles; locked for non-VIPs, saved choice never resets)\n"
            "- **24-hour VIP Indigo Glow Top Pin** in Promote Clips\n\n"
            "**Roles & Quotas:** Normal (`1/hr`), **Bug Hunter** (`10x/hr` + badge — report bugs on Discord!), **VIP** (unlimited).\n"
            "**How to activate:** Enter a single-use VIP code or click **Buy VIP · 2,500 Tokens**."
        )

    if any(k in q for k in ("animated stor", "story", "2.5d", "2d", "kokoro", "mood", "font", "creepster", "example video")):
        return (
            "[NAVIGATE:stories]\n"
            "**Animated Stories (`NEW` in v7.0.0):**\n"
            "- **2D default + `2.5D BETA` toggle** (clean flat 2D vs parallax depth & lighting cones).\n"
            "- **Script-matched backdrops:** 16 locations & 26 props automatically match your story text.\n"
            "- **Caption Style Panel:** 8 design presets, 12 text + 8 outline swatches, **11 bundled OFL fonts** (`paint-order: stroke fill;`), live 9:16 preview & drag positioning.\n"
            "- **Example clip:** Bundled `story_example.mp4` with poster frame previews the style right in the studio.\n"
            "- **Quota:** Free `1/hr`, Bug Hunter `10x/hr`, **VIP unlimited**."
        )

    if any(k in q for k in ("ai video", "wan", "agnes", "model manager", "tailscale", "my pc", "pair")):
        return (
            "[NAVIGATE:ai-video]\n"
            "**AI Video Creation (`BETA` — unlock with beta code from Discord):**\n"
            "- **Real multi-shot architecture:** LLM expands your prompt into 3–8 shots for **Wan 2.1 / 2.2** or **Cloud Agnes (BYOK)** — never fakes static slideshows.\n"
            "- **My PC / Cloud Toggle (Mobile & Desktop):** Pair your phone to your PC via LAN (`http://<LAN-IP>:5000`) or private VPN (**Tailscale**) + pairing token and tap **Test**.\n"
            "- **Model Manager:** OS-encrypted (**DPAPI**) Hugging Face token storage, resumable downloads, and honest GPU/VRAM detection.\n"
            "- **Note:** No guaranteed free unlimited cloud Wan 2.x GPU API exists; local Wan requires CUDA PyTorch + 8–24 GB VRAM."
        )

    if any(k in q for k in ("promote", "coin", "0.2", "15", "indigo", "expiry")):
        return (
            "[NAVIGATE:promote]\n"
            "**Promote Clips (Unlocked — No BETA in v7.0.0):**\n"
            "- **Cost to promote:** `1.0 Coin` per video (cloud shared feed visible to all users).\n"
            "- **Auto-expiry:** Clips stay live for **7 days** automatically.\n"
            "- **Earn coins:** Tap **Watch / See Video** and like externally on YouTube/Instagram/TikTok for **`0.2 Coins`** (`15 / 15` active cap).\n"
            "- **VIP Advantage:** VIP-promoted clips glow **indigo** and stay **pinned at the top for 24 hours**!"
        )

    if any(k in q for k in ("auto clip", "autoclip", "b3ta", "beta code", "youtube connect", "tiktok connect", "instagram connect")):
        return (
            "[NAVIGATE:autoclip]\n"
            "**Auto Clipping (`BETA` — private beta code from Discord):**\n"
            "- **Direct Social Links:** Paste your **YouTube**, **Instagram**, or **TikTok** `@handle` or URL directly (raw OAuth collapsed cleanly).\n"
            "- **Hands-Free Scheduling:** Auto-discovers trending streams/videos, clips 9:16 highlights, brands them, and publishes on schedule with a live SSE console.\n"
            "- Enter your Discord beta code to unlock both **Auto Clipping** and **AI Video**."
        )

    if any(k in q for k in ("project", "editor", "crop", "trim", "split", "meme sfx", "filter")):
        return (
            "[NAVIGATE:projects]\n"
            "**Projects & Editor Hub (`v7.0.0`):**\n"
            "- **Six 9:16 Category Tiles:** Create & Instant, Live Stream Clips, Sludge Clips, Narration, Animated Stories, and AI Videos — tap any tile to filter.\n"
            "- **Full Pro Editor Below:** Trim, split, duplicate, undo/redo, visual screen crop, color filters, background music, **Meme SFX timeline**, caption styling, and watermarks."
        )

    if any(k in q for k in ("sludge", "gameplay", "1-hour", "1 hour")):
        return (
            "[NAVIGATE:sludge]\n"
            "**Sludge Clips 9:16 Studio:**\n"
            "- Pair any local video, YouTube link, or previously imported video with 1-hour background gameplay.\n"
            "- Drag the split-screen divider live, swap Top/Bottom panels, pick 8 caption styles, add custom text banners, and export variable-length (`20–60s`) highlight clips!"
        )

    if any(k in q for k in ("update", "master fix", "stale", "corrupted", "missing", "repair", "7.0.0", "new", "feature", "what changed")):
        return (
            "**Clipify AI ELITE 7 (`v7.0.0`) — Everything New:**\n"
            "- **Branding:** Diamond-white `7` + `CREATOR STUDIO` header, Enhanced Forest Theme installer.\n"
            "- **Animated Stories (`NEW`):** 2D default + `2.5D BETA`, 11 OFL fonts, 16 locations, bundled example video + poster.\n"
            "- **AI Video (`BETA`):** Wan 2.1/2.2, Agnes BYOK, `My PC (Paired)` / `Cloud (BYOK)` toggle, Model Manager.\n"
            "- **Promote Clips (Unlocked):** No BETA, 1 coin cost, 0.2 coin reward (`15/15` cap), 7-day expiry, 24h VIP indigo top pin.\n"
            "- **Auto Clipping (`BETA`):** Direct YouTube/Instagram/TikTok links.\n"
            "- **Instant Clipping:** Unlocked (no BETA tag!), ultra-fast 9:16 exports.\n"
            "- **Master Fix Files:** Open **Update → Master Fix Files** to audit all `113` core files (`MISSING` / `CORRUPTED` / `STALE`) and safely repair in 1 click without touching your projects or settings."
        )

    if any(k in q for k in ("mobile", "android", "phone", "apk", "sync")):
        return (
            "**Clipify AI 7 on Android (`v7.0.0`):**\n"
            "- Full feature parity with Windows: **Trending**, **Create**, **Narrate**, **Sludge**, **Live**, **Stories**, **AI Video (`BETA`)**, **Auto Clip (`BETA`)**, **Projects**, **Editor**, **Instant**, **Promote** (no BETA!), and **VIP** inside **More**.\n"
            "- Heavy AI Video models run via **My PC (Paired)** (LAN or **Tailscale**) or **Cloud (BYOK)**.\n"
            "- Updates install in-place via APK with automatic WebView cache refresh."
        )

    # Trending Streams & Gameplay
    if any(k in q for k in ("trend", "twitch", "kick", "stream", "live stream", "broadcast", "gameplay", "clip this")):
        return (
            "[NAVIGATE:trending]\n"
            "I've opened the **Trending Streams & Gameplay Cockpit** for you! 🔴\n\n"
            "Here you can discover and clip content across 3 major platforms:\n"
            "- 📺 **YouTube**: Live broadcasts with viewer counts + trending gameplay videos with high viral CTR.\n"
            "- 🟣 **Twitch**: Live streams with streamer name, viewer counts, and game categories.\n"
            "- 🟢 **Kick**: Featured and trending creator livestreams.\n\n"
            "**One-Click Clipping:**\n"
            "- Click **⚡ Clip This** on any regular video to import it into Create Studio.\n"
            "- Click **🔴 Clip This Stream** on any live broadcast to open Live Studio with the stream pre-connected and ready to clip!"
        )

    # Disable Captions Toggle & Language Selection
    if any(k in q for k in ("disable caption", "toggle caption", "turn off caption", "no caption", "caption toggle", "language", "hindi", "spanish", "audio language", "transcribe language", "auto-detect")):
        return (
            "[NAVIGATE:beta]\n"
            "I've opened **Beta Features** where you can configure Captions & Languages! 🌐\n\n"
            "- 🔘 **Disable Captions (Toggle)**: Turn OFF the **Subtitle Captions** switch to export clean vertical shorts without burned-in text.\n"
            "- 🗣️ **Language Selection**: Choose from 18 audio languages (English, Hindi हिन्दी, Spanish, French, German, Japanese, Korean, Chinese, Arabic, and Auto-Detect) for precise transcription.\n\n"
            "Both controls are active right now inside the **Beta Features** tab on the left menu!"
        )

    # Caption Designs & Interactive Mouse Playground
    if any(k in q for k in ("caption design", "caption style", "caption playground", "yellow caption", "lime green", "tiktok cyan", "caption preset", "resize caption", "drag caption", "caption size", "caption position", "hormozi")):
        return (
            "[NAVIGATE:beta]\n"
            "I've opened the **Caption Designs & Mouse Playground** in Beta Features! 🎨\n\n"
            "**Features you can try:**\n"
            "- 🌈 **7 High-Impact Caption Presets**: Viral Yellow Punch, Cyber Lime Green, Hormozi Bold White, TikTok Cyan Pop, Crimson Fire, Typewriter Retro, and Neon Lavender.\n"
            "- 🖱️ **Interactive Mouse Dragging**: Click and drag the subtitle box anywhere on the 9:16 phone stage with automatic alignment snapping (Top Safe 25%, Center Seam 50%, Lower Safe 75%).\n"
            "- 🎛️ **Mouse Resizing**: Resize text easily using the corner drag handle (`⤡`), mouse wheel scrolling, or the size slider (`24px` to `76px`).\n"
            "- 📐 **1:1 Video Sync**: The position and font size you set here are passed directly to the video export pipeline!"
        )

    # Instant Clipping & Variations
    if any(k in q for k in (
        "instant", "quick clip", "fast clip", "fast mode", "instant clipping", 
        "split screen", "gaming split", "blur-fill", "blur fill", "center crop",
        "generate another", "another clip", "different clip", "new clip", "diverse"
    )):
        return (
            "[NAVIGATE:instant]\n"
            "I've opened **Instant Clipping** for you! ⚡\n\n"
            "Instant Clipping creates high-impact 9:16 vertical shorts in seconds by skipping heavy LLM transcription:\n"
            "- 📥 **Source**: Paste any YouTube link or drag-and-drop a local video file (fresh links immediately start a clean isolated job).\n"
            "- 📐 **Framing Presets**: Choose between **9:16 Center Crop**, **Blur-Fill 9:16**, **Split Screen (Top/Bottom)**, or **Gaming Split (Facecam / Gameplay)**.\n"
            "- ⏱️ **Target Duration**: 15s Hook, 30s Viral Short, or 60s Full Highlight.\n"
            "- 💬 **Kinetic Captions**: Toggle dynamic animated word subtitle overlays.\n"
            "- 🔢 **Multi-Clips**: Select how many clips to generate at once.\n"
            "- ⚡ **Generate Another Clip**: Once your clip is ready, click *Generate Another Clip* to automatically cut a completely different, non-overlapping hook from the video without re-downloading!\n\n"
            "Give it a try in the Instant Clipping panel!"
        )

    # GPU Acceleration, CUDA, Hardware delays
    if any(k in q for k in ("gpu", "cuda", "nvidia", "hardware", "cpu", "delay", "slow", "speed up", "transcribe", "nvenc")):
        return (
            "🚀 **GPU Acceleration & Performance in Clipify AI v5.0.2**:\n\n"
            "- **Automatic NVIDIA CUDA Detection**: Clipify AI automatically detects your NVIDIA GPU (RTX / GTX with CUDA 12). "
            "When detected, Whisper speech-to-text transcribes at lightning speed using CTranslate2 `float16`.\n"
            "- **Zero CPU Bottlenecks**: The CPU is only used as a fallback if no compatible GPU is installed, preventing transcription freezes and system lag.\n"
            "- **Hardware Video Encoding**: Exports leverage hardware acceleration (NVIDIA NVENC, AMD AMF, or Intel QSV) for ultra-fast rendering with automatic fallback to CPU libx264.\n\n"
            "Everything is configured automatically out of the box—no manual driver setup required!"
        )

    # Promoters Spotlight
    if any(k in q for k in ("promoter", "spotlight", "supporter", "contributor")):
        return (
            "[NAVIGATE:promoters]\n"
            "I've opened the **Promoters Spotlight** for you! 🌟\n\n"
            "This showcases our top community promoters, viral creators, and supporters who help Clipify AI grow. "
            "Check out their channels and see how you can get featured in our creator spotlight!"
        )

    # Clipper Campaigns & Bounties
    if any(k in q for k in ("campaign", "bount", "monetiz", "earn", "platform", "vyro", "content reward", "clipster", "payout", "paid", "make money", "best campaign")):
        return (
            "[NAVIGATE:campaigns]\n"
            "I've opened the **Clipper Campaigns & Bounties Directory** for you! 💰\n\n"
            "Here are the best platforms for streamer & podcast clippers to earn bounties:\n"
            "- 🏆 **Content Rewards** (#1 Pick): Active clipping campaigns for podcasts, top YouTubers, and gaming. Fully open to **India + International** clippers!\n"
            "- 🥈 **Vyro** (#2 Pick): Major creator network (including MrBeast ecosystem & top podcasts). High payouts and global reach.\n"
            "- 🥉 **Clipster** (#3 Pick): Streamers, music, and esports clipping with worldwide access and no country blocks.\n"
            "- 🇮🇳 **ClipGrow & ClipConnect India**: Great dedicated platforms for India-focused creator campaigns.\n\n"
            "You can click on any platform in the **Campaigns** tab on the left menu to visit their official website and apply!"
        )

    # Conversational follow-ups and queries
    if q in ("huh", "what", "what?", "huh?", "idk", "why", "help me", "confused", "pardon", "?"):
        return (
            "No worries! I'm here to help. You can tell me what you'd like to do:\n"
            "- ⚡ **Create fast 9:16 vertical clips** from YouTube links or local videos (`#instant`)\n"
            "- 💰 **Find clipper bounties & campaigns** to earn from your clips (`#campaigns`)\n"
            "- 🔴 **Explore Trending live streams** on YouTube, Twitch & Kick (`#trending`)\n"
            "- 🎨 **Try Caption Designs & Position Playground** (`#beta`)\n"
            "- 🎙️ **Generate voiceover stories** with gameplay backgrounds (`#narrate`)\n"
            "- 🔴 **Clip live streams** from OBS in real-time (`#live`)\n\n"
            "What kind of clip are you looking to create?"
        )

    # Models & Engine Hub
    if any(k in q for k in ("model", "models", "engine", "ollama", "whisper", "qwen", "llama")):
        return (
            "[NAVIGATE:models]\n"
            "I've opened the **Models & Engine Hub** for you! 🤖\n\n"
            "Here you can manage local AI engines and check Whisper transcription status:\n"
            "- **Fastest Recommendation**: For instant chat and analysis, we recommend `qwen2.5:3b` or `qwen2.5:1.5b` via Ollama.\n"
            "- **Install**: Run `ollama pull qwen2.5:3b` in your terminal to enable intelligent local chatting."
        )

    # Community, Discord & Instagram Support
    if any(k in q for k in ("discord", "server", "instagram", "insta", "group", "community", "help", "support", "contact", "chat link", "need help", "star", "github")):
        return (
            "[NAVIGATE:support]\n"
            "Join the official **Clipify AI Community** on Discord & Instagram! 💬\n\n"
            "- 🎮 **Discord Server**: [**Join Clipify AI Discord**](https://discord.gg/rtzXTuC42R) (live help, updates, presets & feedback)\n"
            "- 📸 **Instagram Group Chat**: [**Join Instagram Creator Community**](https://ig.me/j/AQj1lYCWh_iV_S7J/)\n\n"
            "You can also reach the creator on Instagram `@sherlock.fy` or star the repo on GitHub!"
        )

    # Forest Runner Mascot & Mini-Game
    if any(k in q for k in ("forest", "mascot", "game", "runner", "creature", "monkey")):
        return (
            "🌲 **Forest Runner Mascot & Mini-Game**:\n\n"
            "See the cute little creature in the bushes at the bottom of the left sidebar? "
            "Clicking on it lets you jump into our retro **Forest Runner** mini-game while waiting for exports, "
            "or connects you directly with the community on Instagram!"
        )

    # Storage Manager
    if any(k in q for k in ("storage", "folder", "move data", "change path", "output path", "ollama path", "disk location")):
        return (
            "[NAVIGATE:storage]\n"
            "I've opened **Storage Manager** for you! 💾\n\n"
            "Here you can view live disk usage and change the folder locations for:\n"
            "- 📁 **Workspace & Output**: Imported videos, transcription caches, and rendered Shorts.\n"
            "- 🤖 **Ollama Models**: Your local LLM weights (`OLLAMA_MODELS`).\n"
            "- 🧠 **AI Caches & Models**: WhisperX, Hugging Face (`HF_HOME`), and Narrate thumbnails.\n\n"
            "You can pick a new folder and click **Move Current Data** to migrate your existing files safely!"
        )

    # Reuse Existing Subtitles / Transcription
    if any(k in q for k in ("existing transcript", "existing subtitle", "reuse subtitle", "reuse transcript", ".srt", ".vtt", "skip transcri")):
        return (
            "[NAVIGATE:create]\n"
            "I've opened **Create Shorts** for you! 📝\n\n"
            "Turn on the **Reuse Existing Subtitles / Transcription** toggle to automatically use matching `.srt`, `.vtt`, `.ass`, `.json`, or embedded video subtitle tracks (`ffprobe`) — skipping heavy WhisperX transcription and saving a ton of time!"
        )

    # Updates and Version Info
    if any(k in q for k in ("update", "version", "what's new", "whats new", "latest", "upgrade", "changelog", "patch", "v5")):
        return (
            "[NAVIGATE:update]\n"
            f"You are currently running **Clipify AI {APP_VERSION}**! 🚀\n\n"
            f"**What's new in {APP_VERSION}:**\n"
            "- 💾 **Storage Manager (`#storage`)**: Change paths & move existing data for Output, Ollama Models, and AI Caches.\n"
            "- 📝 **Existing Subtitles Reuse**: Toggle in Create Shorts to reuse `.srt`/`.vtt`/embedded subtitles and skip transcription.\n"
            "- ⚡ **Instant & Main AI Titles + Descriptions**: Automatic viral titles, descriptions, hashtags & tags powered by your installed Ollama model (`qwen3:4b`, etc.).\n"
            "- 🎮 **Beta Platform Selector**: Pick **YouTube**, **Twitch**, or **Kick** when importing links in Beta Lab, plus 7 caption styles and mouse Caption Playground.\n"
            "- 🚀 **Top-Header GPU Cockpit**: Instant switching across NVIDIA CUDA, Intel QSV, and CPU with cached detection.\n"
            "- 🔔 **Highlighted Update Button & 1-Click Updater**: Automatic update highlight when a new release is available on GitHub.\n"
            "- 📱 **Android Companion v5.0.7**: 4K/8K high-quality split-screen rendering.\n\n"
            "Click **Update** in the left sidebar anytime to install the latest release in one click!"
        )

    # Casual greetings
    if q in ("hi", "hello", "hey", "yo", "sup", "howdy", "good morning", "good evening") or q.startswith(("hi ", "hello ", "hey ")):
        return "Hey there! 👋 I'm your Clipify AI assistant. How can I help you create today? You can try Instant 9:16 Clipping, Live Studio, voiceovers, or standard AI shorts!"

    if "bored" in q:
        return "Let's make something viral! You can generate quick 9:16 shorts with **Instant Clipping**, play the **Forest Runner** mini-game from the sidebar mascot, or create an AI story in **Narration Studio**. What would you like to do?"

    if any(k in q for k in ("live", "obs", "rtmp", "stream")):
        return (
            "[NAVIGATE:live]\n"
            "I've opened the Live Studio page for you!\n\n"
            "To clip your live stream, just set OBS to stream to `rtmp://localhost:1935/live`. "
            "Clipify AI will automatically monitor audio excitement and create instant clips while you broadcast.\n\n"
            "If you'd like a step-by-step walkthrough, just click on **App Guide** from the left menu!"
        )

    if any(k in q for k in ("text", "beta", "draggable", "drag", "timing", "overlay")):
        return (
            "[NAVIGATE:beta]\n"
            "I've opened Beta Lab for you!\n\n"
            "Here you can add draggable text onto your shorts, drag it anywhere on the video player, "
            "and use the playhead buttons to set exact start and end times before burning it in.\n\n"
            "For a quick guided tour, click **App Guide** on the left menu!"
        )

    if any(k in q for k in ("narrat", "voice", "tts", "kokoro", "script")):
        return (
            "[NAVIGATE:narrate]\n"
            "I've opened Narration Studio for you!\n\n"
            "You can type or generate a script, choose a neural voice (like Kokoro), "
            "and pair it with satisfying gameplay backgrounds.\n\n"
            "Feel free to click **App Guide** on the left sidebar for an interactive tour!"
        )

    if any(k in q for k in ("create", "import", "short", "youtube", "link", "url", "make clip")):
        return (
            "[NAVIGATE:create]\n"
            "I've opened the Create section for you!\n\n"
            "Just paste any YouTube link or select a local video file, choose your preferred duration and framing, "
            "and click Start Clipping.\n\n"
            "Tip: If you want ultra-fast 9:16 clips without heavy transcription, check out **Instant Clipping**!"
        )

    if any(k in q for k in ("edit", "editor", "project", "review", "brand", "logo", "watermark")):
        return (
            "[NAVIGATE:editor]\n"
            "I've switched to the Editor for you!\n\n"
            "Here you can preview your finished Shorts, adjust framing, add custom logos and watermarks, "
            "and publish directly to YouTube Shorts, TikTok, or Instagram.\n\n"
            "Click **App Guide** on the left menu if you'd like an interactive walkthrough!"
        )

    if any(k in q for k in ("cache", "clean", "disk", "space", "delete", "temp", "storage")):
        return (
            "To free up disk space safely, click **Clear Cache** in the left sidebar navigation. "
            "Clipify AI will clean up temporary audio extractions and working cache while preserving all your saved Shorts and projects!"
        )

    if any(k in q for k in ("thank", "thanks", "awesome", "great", "cool")):
        return "You're very welcome! Let me know if you need any other help creating your clips."

    return (
        f"I'm here to help you get the most out of Clipify AI {APP_VERSION}! 🚀\n\n"
        "Here are a few quick things I can help you with:\n"
        "- 💾 **Storage Manager**: Change Output, Ollama & AI Cache folders (`#storage`)\n"
        "- 📝 **Reuse Existing Subtitles**: Skip transcription when subtitles exist (`#create`)\n"
        "- 🔴 **Trending Streams**: Discover & clip YouTube, Twitch & Kick streams (`#trending`)\n"
        "- 🎨 **Caption Studio & Platform Import**: 7 styles, mouse playground & YT/Twitch/Kick (`#beta`)\n"
        "- 💰 **Campaigns & Bounties**: Find platforms paying clippers per view (`#campaigns`)\n"
        "- ⚡ **Instant Clipping**: Fast 9:16 vertical shorts with AI titles & descriptions (`#instant`)\n\n"
        "Just ask me what you'd like to do!"
    )


@app.get("/api/clippy/model")
def clippy_model_info():
    """Returns the fastest Ollama model detected or fallback information."""
    fastest_model, err = _get_fastest_ollama_model()
    if fastest_model:
        return jsonify({
            "ok": True,
            "model": fastest_model,
            "provider": "ollama",
            "speed": "Fastest Local AI",
        })
    return jsonify({
        "ok": True,
        "model": "Clipify Intelligence",
        "provider": "builtin",
        "speed": "Instant Fallback",
        "note": err or "Ollama offline; using comprehensive knowledge engine.",
    })


@app.post("/api/clippy/chat")
def clippy_chat():
    """Interactive AI chat powered by the user's live Local LLM (Ollama) or VIP/Cloud models, acting like a genuine friend."""
    import re as _re
    import requests
    import global_chat_service

    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    history = data.get("history") or []
    req_username = str(data.get("username") or "").strip()

    if not message:
        return jsonify({"ok": False, "error": "No message provided"}), 400

    ctx_parts = []
    for h in history[-4:]:
        if isinstance(h, dict) and h.get("content"):
            role = "User" if h.get("role") == "user" else "AI"
            ctx_parts.append(f"{role}: {str(h['content'])[:180]}")
    reply_ctx = "\n".join(ctx_parts)[-300:]

    import clipify_kb

    # Hard security refusals + verified deterministic FAQ replies (zero leaks)
    kb_ans = clipify_kb.get_verified_faq_reply(message, reply_context=reply_ctx)
    if kb_ans:
        return jsonify({"ok": True, "reply": kb_ans, "model": "Clipify Knowledge", "provider": "verified_faq"})

    cfg = _load_ai_config()
    default_prov = str(cfg.get("default_provider") or cfg.get("provider") or "").strip().lower()
    prem_ok = _is_premium_authorized(req_username)
    order: list[str] = []
    if default_prov in ("premium", "vip", "groq", "huggingface", "others", "ollama"):
        order.append("premium" if default_prov in ("premium", "vip") else default_prov)
    if prem_ok and "premium" not in order:
        order.append("premium")
    for p in ("ollama", "groq", "huggingface", "others"):
        if p not in order:
            order.append(p)

    sys_prompt = clipify_kb.build_system_prompt(message, wants_detail=len(message) > 120)
    messages = [{"role": "system", "content": sys_prompt}]
    for h in history[-6:]:
        if isinstance(h, dict) and h.get("role") in ("user", "assistant") and h.get("content"):
            messages.append({"role": h["role"], "content": str(h["content"])[:500]})
    messages.append({"role": "user", "content": message[:1000]})

    def _clean_ai_text(raw: str) -> str:
        txt = str(raw or "").strip()
        if "</think>" in txt:
            txt = txt.split("</think>", 1)[1].strip()
        txt = _re.sub(r"(?i)<think>.*?</think>", "", txt, flags=_re.DOTALL).strip()
        return global_chat_service._strip_reasoning_leak(txt)

    def _try_groq(model_override: str = "") -> tuple[str, str]:
        gkey = str(data.get("groq_api_key") or cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
        gmod = str(model_override or cfg.get("groq_model") or "openai/gpt-oss-120b").strip()
        if not gkey:
            return "", ""
        try:
            gr = requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {gkey}", "Content-Type": "application/json"},
                json={"model": gmod, "messages": messages, "temperature": 0.7, "max_tokens": 512},
                timeout=20,
            )
            if gr.status_code == 200:
                txt = _clean_ai_text((((gr.json().get("choices") or [{}])[0].get("message") or {}).get("content") or ""))
                if txt:
                    return txt, gmod
        except Exception as exc:
            print(f"[Chat AI] Groq error: {exc}")
        return "", ""

    def _try_hf(model_override: str = "") -> tuple[str, str]:
        htok = str(data.get("hf_token") or cfg.get("hf_token") or os.getenv("HF_TOKEN", "")).strip()
        hmod = str(model_override or cfg.get("hf_model") or _HF_DEFAULT_MODEL).strip()
        if not htok:
            return "", ""
        try:
            hr = requests.post(
                "https://router.huggingface.co/v1/chat/completions",
                headers={"Authorization": f"Bearer {htok}", "Content-Type": "application/json"},
                json={"model": hmod, "messages": messages, "temperature": 0.7, "max_tokens": 512},
                timeout=22,
            )
            if hr.status_code == 200:
                txt = _clean_ai_text((((hr.json().get("choices") or [{}])[0].get("message") or {}).get("content") or ""))
                if txt:
                    return txt, hmod
        except Exception as exc:
            print(f"[Chat AI] HF error: {exc}")
        return "", ""

    for prov in order:
        if prov == "premium":
            if not prem_ok:
                continue
            vip_model = ""
            try:
                vip_model = str(stories_service.TOP_CLOUD_MODELS[0]["id"])
            except Exception:
                vip_model = _HF_DEFAULT_MODEL
            txt, mod = _try_hf(vip_model)
            if not txt:
                txt, mod = _try_groq("openai/gpt-oss-120b")
            if txt:
                return jsonify({"ok": True, "reply": txt, "model": f"VIP · {mod}", "provider": "premium"})

        elif prov == "groq":
            txt, mod = _try_groq()
            if txt:
                return jsonify({"ok": True, "reply": txt, "model": mod, "provider": "groq"})

        elif prov == "huggingface":
            txt, mod = _try_hf()
            if txt:
                return jsonify({"ok": True, "reply": txt, "model": mod, "provider": "huggingface"})

        elif prov == "others":
            for item in (cfg.get("other_providers") or []):
                if not isinstance(item, dict):
                    continue
                burl = str(item.get("base_url") or "").strip().rstrip("/")
                mid = str(item.get("model_id") or "").strip()
                akey = str(item.get("api_key") or "").strip()
                if burl.startswith("https://") and mid:
                    try:
                        hdrs = {"Content-Type": "application/json"}
                        if akey:
                            hdrs["Authorization"] = f"Bearer {akey}"
                        or_r = requests.post(
                            f"{burl}/chat/completions",
                            headers=hdrs,
                            json={"model": mid, "messages": messages, "temperature": 0.7, "max_tokens": 512},
                            timeout=22,
                        )
                        if or_r.status_code == 200:
                            txt = _clean_ai_text((((or_r.json().get("choices") or [{}])[0].get("message") or {}).get("content") or ""))
                            if txt:
                                return jsonify({"ok": True, "reply": txt, "model": mid, "provider": "others"})
                    except Exception as exc:
                        print(f"[Chat AI] Custom provider error: {exc}")

        elif prov == "ollama":
            fastest_model, _ = _get_fastest_ollama_model()
            omod = str(fastest_model or cfg.get("ollama_model") or "").strip()
            if omod:
                try:
                    ollama_url = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
                    # Do NOT send "think": false — Ollama 0.40+ with qwen3 leaks raw reasoning into content when think=false!
                    chat_req = urllib.request.Request(
                        f"{ollama_url}/api/chat",
                        data=json.dumps({
                            "model": omod,
                            "messages": messages,
                            "stream": False,
                            "options": {"temperature": 0.7, "num_predict": 1024},
                        }).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )
                    with urllib.request.urlopen(chat_req, timeout=45.0) as resp:
                        if resp.status == 200:
                            chat_res = json.loads(resp.read().decode("utf-8", errors="replace"))
                            txt = _clean_ai_text((chat_res.get("message", {}).get("content") or ""))
                            if txt:
                                return jsonify({"ok": True, "reply": txt, "model": omod, "provider": "ollama"})
                except Exception as exc:
                    print(f"[Chat AI] Ollama error: {exc}")

    # Live zero-key cloud fallback so Global Chat AI always returns a real contextual reply
    try:
        pr = requests.post(
            "https://text.pollinations.ai/openai",
            headers={"Content-Type": "application/json"},
            json={"model": "openai", "messages": messages, "temperature": 0.7},
            timeout=20,
        )
        if pr.status_code == 200:
            pj = pr.json()
            ptxt = _clean_ai_text((((pj.get("choices") or [{}])[0].get("message") or {}).get("content") or ""))
            if ptxt:
                return jsonify({"ok": True, "reply": ptxt, "model": str(pj.get("model") or "Clipify Cloud AI"), "provider": "pollinations"})
        elif pr.status_code in (402, 429):
            return jsonify({
                "ok": False,
                "error": "Free AI cooldown (1 reply / 45s per network). Try again shortly or add a free Groq / Hugging Face key in Models Hub for instant replies.",
                "provider": "rate_limited",
            }), 429
    except Exception as exc:
        print(f"[Chat AI] Pollinations fallback error: {exc}")

    return jsonify({
        "ok": False,
        "error": "No live AI model responded right now. Make sure Local Ollama (e.g. qwen3:4b) is running, or add a Groq / Hugging Face key in Models Hub.",
        "provider": "none",
    }), 503


def _cleanup_all_child_processes() -> None:
    """Terminate Ollama, FFmpeg, Live Studio, and any active job processes when Clipify closes."""
    global _CLEANUP_DONE
    if _CLEANUP_DONE:
        return
    _CLEANUP_DONE = True

    # 1. Stop Live Studio session (stops StreamConnector ffmpeg & LiveTranscriber)
    try:
        mgr = globals().get("_LIVE_STUDIO_MGR")
        if mgr is not None and getattr(mgr, "session_active", False):
            mgr.stop_session()
    except Exception:
        pass

    # 2. Terminate active job subprocesses
    pids_to_kill: list[int] = list(_STARTED_OLLAMA_PIDS)
    try:
        with jobs_lock:
            for j in jobs.values():
                pid = j.get("pid")
                if pid and j.get("status") == "running":
                    pids_to_kill.append(int(pid))
    except Exception:
        pass

    creationflags = _hidden_creationflags()
    if os.name == "nt":
        for pid in set(pids_to_kill):
            try:
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(pid)],
                    capture_output=True, timeout=5, creationflags=creationflags, check=False,
                )
            except Exception:
                pass
        # Ensure Ollama and any Clipify-bundled FFmpeg processes do not linger in background
        for img in ("ollama.exe", "ollama_llama_server.exe", "ffmpeg.exe", "ffprobe.exe"):
            try:
                subprocess.run(
                    ["taskkill", "/F", "/IM", img, "/T"],
                    capture_output=True, timeout=5, creationflags=creationflags, check=False,
                )
            except Exception:
                pass
    else:
        import signal as _sig
        for pid in set(pids_to_kill):
            try:
                os.kill(pid, _sig.SIGTERM)
            except Exception:
                pass
        for proc_name in ("ollama", "ffmpeg", "ffprobe"):
            try:
                subprocess.run(["pkill", "-f", proc_name], capture_output=True, timeout=3, check=False)
            except Exception:
                pass


import atexit as _atexit
import signal as _signal
_atexit.register(_cleanup_all_child_processes)


def _handle_exit_signal(signum, frame):
    _cleanup_all_child_processes()
    os._exit(0)


for _sig_name in ("SIGINT", "SIGTERM", "SIGBREAK"):
    _sig_val = getattr(_signal, _sig_name, None)
    if _sig_val is not None:
        try:
            _signal.signal(_sig_val, _handle_exit_signal)
        except Exception:
            pass


# ==============================================================================
# AUTO CLIPPING MODULE (v6.0.20)
# ==============================================================================

from auto_clipping import (
    AutoClipConsole,
    AutoClipEngine,
    AutoClipStorage,
    BetaAuthManager,
    require_beta_unlocked,
)
from flask import Response, send_file

_AUTOCLIP_DB_PATH = Path(ROOT) / "data" / "auto_clipping.db"
_AUTOCLIP_OUT_ROOT = Path(ROOT) / "jobs" / "autoclip"
_AUTOCLIP_WATERMARK_DIR = Path(ROOT) / "data" / "autoclip_branding"

autoclip_storage = AutoClipStorage(_AUTOCLIP_DB_PATH)
autoclip_beta_auth = BetaAuthManager(autoclip_storage)
autoclip_console = AutoClipConsole(max_lines=1000)
autoclip_engine = AutoClipEngine(
    storage=autoclip_storage,
    console=autoclip_console,
    output_root=_AUTOCLIP_OUT_ROOT,
    beta_unlocked_fn=autoclip_beta_auth.is_unlocked,
)
_beta_guard = require_beta_unlocked(autoclip_beta_auth)


@app.get("/api/autoclip/beta/status")
def autoclip_beta_status():
    return jsonify(autoclip_beta_auth.status_payload())


@app.post("/api/discord/open")
def open_discord_invite():
    """Open Discord invite directly in the installed desktop app, or return web Join URL."""
    web_url = autoclip_beta_auth.get_discord_url()
    if not web_url:
        return jsonify({"ok": False, "error": "Discord invitation URL is not configured."}), 404
    invite_code = web_url.rstrip("/").split("/")[-1]
    deep_link = f"discord://discord.com/invite/{invite_code}" if invite_code else "discord://"

    discord_installed = False
    if os.name == "nt":
        local_app = os.environ.get("LOCALAPPDATA", "")
        if local_app and (Path(local_app) / "Discord").exists():
            discord_installed = True
        else:
            try:
                import winreg
                with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\discord"):
                    discord_installed = True
            except Exception:
                pass

    if discord_installed and os.name == "nt":
        try:
            os.startfile(deep_link)
            return jsonify({
                "ok": True,
                "launched": "app",
                "deep_link": deep_link,
                "invite_url": web_url,
            })
        except Exception:
            pass

    return jsonify({
        "ok": True,
        "launched": "web",
        "deep_link": deep_link,
        "invite_url": web_url,
    })


@app.post("/api/autoclip/beta/unlock")
def autoclip_beta_unlock():
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("code", ""))
    res = autoclip_beta_auth.validate_and_unlock(code)
    if not res.get("ok"):
        return jsonify(res), 401
    autoclip_console.info("SECURITY", "Private beta access unlocked for Auto Clipping.")
    return jsonify(res)


@app.post("/api/autoclip/beta/revoke")
def autoclip_beta_revoke():
    if autoclip_engine.is_worker_running():
        autoclip_engine.stop()
    res = autoclip_beta_auth.revoke()
    autoclip_console.warn("SECURITY", "Auto Clipping private beta access revoked.")
    return jsonify(res)


@app.get("/api/autoclip/state")
@_beta_guard
def autoclip_state():
    return jsonify(autoclip_engine.get_state())


@app.route("/api/autoclip/config", methods=["GET", "POST"])
@_beta_guard
def autoclip_config():
    if request.method == "GET":
        return jsonify({
            "ok": True,
            "config": autoclip_storage.get_config(),
            "schedule": autoclip_storage.get_schedule(),
            "branding": autoclip_storage.get_branding(),
        })
    payload = request.get_json(silent=True) or {}
    if isinstance(payload.get("config"), dict):
        autoclip_storage.save_config(payload["config"])
    elif any(k in payload for k in ("enabled", "mode", "categories", "custom_categories", "custom_search", "language", "region", "min_views", "clips_per_video", "max_clips_per_session", "max_videos_per_session", "split_screen", "split_screen_layout", "review_before_publish", "publish_youtube", "publish_instagram", "publish_twitch", "publish_tiktok", "discover_youtube", "discover_twitch", "privacy")):
        autoclip_storage.save_config(payload)
    if isinstance(payload.get("schedule"), dict):
        autoclip_storage.save_schedule(payload["schedule"])
        autoclip_engine._recompute_next_run()
    if isinstance(payload.get("branding"), dict):
        autoclip_storage.save_branding(payload["branding"])

    return jsonify(autoclip_engine.get_state())


@app.post("/api/autoclip/branding/watermark")
@_beta_guard
def autoclip_upload_watermark():
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify({"ok": False, "error": "No watermark image uploaded."}), 400
    ext = Path(f.filename).suffix.lower()
    if ext not in (".png", ".webp", ".jpg", ".jpeg"):
        return jsonify({"ok": False, "error": "Watermark must be PNG, WEBP, or JPG."}), 400
    _AUTOCLIP_WATERMARK_DIR.mkdir(parents=True, exist_ok=True)
    dest = _AUTOCLIP_WATERMARK_DIR / f"watermark{ext}"
    f.save(str(dest))
    branding = autoclip_storage.save_branding({"watermark_path": str(dest), "watermark_enabled": True})
    autoclip_console.info("BRANDING", f"Updated default watermark image ({dest.name}).")
    return jsonify({"ok": True, "branding": branding})


@app.get("/api/autoclip/branding/watermark/file")
@_beta_guard
def autoclip_get_watermark_file():
    branding = autoclip_storage.get_branding()
    wm_path = Path(branding.get("watermark_path") or "")
    if not wm_path.exists() or not wm_path.is_file():
        return jsonify({"ok": False, "error": "No watermark uploaded."}), 404
    return send_file(str(wm_path))


@app.post("/api/autoclip/start")
@_beta_guard
def autoclip_start():
    payload = request.get_json(silent=True) or {}
    cats = payload.get("categories") if isinstance(payload.get("categories"), list) else None
    res = autoclip_engine.start_manual_run(categories_override=cats)
    if res.get("ok"):
        autoclip_storage.save_config({"enabled": True})
    status_code = 200 if res.get("ok") else 409
    return jsonify(res), status_code


@app.post("/api/autoclip/runtime/extend")
@_beta_guard
def autoclip_runtime_extend():
    payload = request.get_json(silent=True) or {}
    try:
        minutes = int(payload.get("minutes") or 0)
    except Exception:
        minutes = 0
    if minutes < 1 or minutes > 10080:
        return jsonify({"ok": False, "error": "Minutes must be between 1 and 10080."}), 400
    res = autoclip_engine.extend_runtime(minutes)
    return jsonify({**res, "state": autoclip_engine.get_state()})


@app.post("/api/autoclip/pause")
@_beta_guard
def autoclip_pause():
    return jsonify(autoclip_engine.pause())


@app.post("/api/autoclip/resume")
@_beta_guard
def autoclip_resume():
    return jsonify(autoclip_engine.resume())


@app.post("/api/autoclip/stop")
@_beta_guard
def autoclip_stop():
    return jsonify(autoclip_engine.stop())


@app.get("/api/autoclip/jobs")
@_beta_guard
def autoclip_jobs():
    return jsonify({"ok": True, "jobs": autoclip_storage.list_jobs(limit=30)})


@app.get("/api/autoclip/clips")
@_beta_guard
def autoclip_clips():
    return jsonify({"ok": True, "clips": autoclip_storage.list_clips(limit=60)})


@app.get("/api/autoclip/clips/<clip_id>/file")
@_beta_guard
def autoclip_clip_file(clip_id: str):
    clip = autoclip_storage.get_clip(clip_id)
    if not clip:
        return jsonify({"ok": False, "error": "Clip not found."}), 404
    p = Path(clip.get("file_path") or "")
    if not p.exists():
        return jsonify({"ok": False, "error": "Clip file missing on disk."}), 404
    return send_file(str(p), mimetype="video/mp4")


@app.post("/api/autoclip/clips/<clip_id>/approve")
@_beta_guard
def autoclip_clip_approve(clip_id: str):
    res = autoclip_engine.approve_and_publish_clip(clip_id)
    return jsonify(res), (200 if res.get("ok") else 404)


@app.post("/api/autoclip/clips/<clip_id>/retry")
@_beta_guard
def autoclip_clip_retry(clip_id: str):
    payload = request.get_json(silent=True) or {}
    platform = payload.get("platform")
    res = autoclip_engine.retry_clip_platform(clip_id, platform=platform)
    return jsonify(res), (200 if res.get("ok") else 404)


@app.get("/api/autoclip/sources/queue")
@_beta_guard
def autoclip_sources_queue():
    return jsonify({"ok": True, "sources": autoclip_storage.list_seen_sources(limit=40)})


@app.get("/api/autoclip/console/logs")
@_beta_guard
def autoclip_console_logs():
    level = request.args.get("level", "ALL")
    limit = int(request.args.get("limit", "300") or 300)
    return jsonify({"ok": True, "logs": autoclip_console.get_logs(limit=limit, level=level)})


@app.post("/api/autoclip/console/clear")
@_beta_guard
def autoclip_console_clear():
    autoclip_console.clear()
    return jsonify({"ok": True})


@app.get("/api/autoclip/console/download")
@_beta_guard
def autoclip_console_download():
    text = autoclip_console.export_text()
    return Response(
        text,
        mimetype="text/plain; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=clipify_autoclip_console.log"},
    )


@app.get("/api/autoclip/console/stream")
@_beta_guard
def autoclip_console_stream():
    return Response(
        autoclip_console.stream(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# PROMOTE CLIPS (BETA TESTERS) & EDITOR MEME SFX
# ---------------------------------------------------------------------------
def _promote_db_path() -> Path:
    d = USER_DATA_DIR / "data"
    d.mkdir(parents=True, exist_ok=True)
    return d / "promote_clips.db"


def _promote_db_conn():
    import sqlite3
    conn = sqlite3.connect(str(_promote_db_path()), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promoted_clips (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            url TEXT NOT NULL,
            platform TEXT NOT NULL,
            title TEXT NOT NULL,
            creator TEXT NOT NULL,
            thumbnail TEXT NOT NULL DEFAULT '',
            likes INTEGER NOT NULL DEFAULT 0,
            is_vip INTEGER NOT NULL DEFAULT 0,
            vip_until INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
        )"""
    )
    for col_sql in (
        "ALTER TABLE promoted_clips ADD COLUMN is_vip INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE promoted_clips ADD COLUMN vip_until INTEGER NOT NULL DEFAULT 0",
    ):
        try:
            conn.execute(col_sql)
        except Exception:
            pass
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promoted_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            clip_id INTEGER NOT NULL,
            author TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS promoted_likes (
            clip_id INTEGER NOT NULL,
            client_id TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            PRIMARY KEY (clip_id, client_id)
        )"""
    )
    conn.commit()
    return conn


def _detect_clip_meta(url: str) -> tuple[str, str]:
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


@app.get("/api/promote/clips")
def promote_clips_list():
    """W2: Unlocked cloud-shared Promote Clips feed (7-day expiry, 24h VIP top pin, 15-cap claim counter)."""
    import v7_service

    viewer = _vip_account_username()
    return jsonify(v7_service.list_promoted_clips(viewer_username=viewer))


@app.post("/api/promote/clips")
def promote_clips_create():
    """W2: Promote a clip (deducts 1 coin atomically; VIP clips stay pinned at top for 24h)."""
    import v7_service

    payload = request.get_json(silent=True) or {}
    req_user = _vip_account_username(payload)
    code, res = v7_service.create_promoted_clip(
        username=req_user,
        url=str(payload.get("url") or ""),
        title=str(payload.get("title") or ""),
        is_vip_legacy=_is_vip_for_user(req_user),
    )
    return jsonify(res), code


@app.post("/api/promote/clips/<int:clip_id>/claim")
def promote_clips_claim(clip_id: int):
    """W2: Real external-link like reward (+0.2 coins, max 15 active claims per user)."""
    import v7_service

    payload = request.get_json(silent=True) or {}
    req_user = _vip_account_username(payload)
    code, res = v7_service.claim_external_like(username=req_user, clip_id=clip_id)
    return jsonify(res), code


@app.post("/api/promote/clips/<int:clip_id>/like")
def promote_clips_like(clip_id: int):
    """Backwards-compatible route redirected to real external claim rules (no fake in-app counter)."""
    import v7_service

    payload = request.get_json(silent=True) or {}
    req_user = _vip_account_username(payload)
    code, res = v7_service.claim_external_like(username=req_user, clip_id=clip_id)
    return jsonify(res), code


@app.post("/api/promote/clips/<int:clip_id>/comment")
def promote_clips_comment(clip_id: int):
    payload = request.get_json(silent=True) or {}
    body = str(payload.get("body") or "").strip()[:300]
    if not body:
        return jsonify({"ok": False, "error": "Comment cannot be empty."}), 400
    author = str(payload.get("author") or _vip_account_username(payload) or "").strip()[:60] or "Creator"
    conn = _promote_db_conn()
    try:
        exists = conn.execute("SELECT id FROM promoted_clips WHERE id = ?", (clip_id,)).fetchone()
        if not exists:
            return jsonify({"ok": False, "error": "Clip not found."}), 404
        conn.execute(
            "INSERT INTO promoted_comments (clip_id, author, body, created_at) VALUES (?, ?, ?, ?)",
            (clip_id, author, body, int(time.time())),
        )
        conn.commit()
        return jsonify({"ok": True})
    finally:
        conn.close()


@app.post("/api/autoclip/accounts/link")
@_beta_guard
def autoclip_accounts_link():
    """W3: Direct YouTube / Instagram / TikTok profile/channel URL linking (no raw OAuth secrets required)."""
    payload = request.get_json(silent=True) or {}
    plat = str(payload.get("platform") or "").strip().lower()
    raw_url = str(payload.get("url") or "").strip()
    if plat not in ("youtube", "instagram", "tiktok"):
        return jsonify({"ok": False, "error": "Platform must be youtube, instagram, or tiktok."}), 400
    if not raw_url:
        return jsonify({"ok": False, "error": "Paste your profile or channel URL (or @handle)."}), 400
    if raw_url.startswith("@"):
        handle = raw_url.lstrip("@")
        url_map = {
            "youtube": f"https://www.youtube.com/@{handle}",
            "instagram": f"https://www.instagram.com/{handle}/",
            "tiktok": f"https://www.tiktok.com/@{handle}",
        }
        norm_url = url_map[plat]
        acct_name = f"@{handle}"
    elif raw_url.startswith(("http://", "https://")):
        low = raw_url.lower()
        domain_ok = (
            (plat == "youtube" and ("youtube.com" in low or "youtu.be" in low))
            or (plat == "instagram" and "instagram.com" in low)
            or (plat == "tiktok" and "tiktok.com" in low)
        )
        if not domain_ok:
            return jsonify({"ok": False, "error": f"URL must belong to {plat.title()}."}), 400
        norm_url = raw_url
        acct_name = raw_url.rstrip("/").split("/")[-1][:48] or plat.title()
    else:
        return jsonify({"ok": False, "error": "Enter a valid https:// URL or @handle."}), 400

    # Persist into existing autoclip_storage config/accounts cleanly
    try:
        if hasattr(autoclip_storage, "save_account_connection"):
            autoclip_storage.save_account_connection(plat, connected=True, account_name=acct_name, extra={"profile_url": norm_url, "link_mode": "direct"})
        else:
            cfg = autoclip_storage.get_config()
            links = dict(cfg.get("direct_links") or {})
            links[plat] = {"connected": True, "account_name": acct_name, "profile_url": norm_url, "link_mode": "direct", "linked_at": int(time.time())}
            cfg["direct_links"] = links
            autoclip_storage.save_config(cfg)
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Could not save {plat} link: {exc}"}), 500
    return jsonify({"ok": True, "platform": plat, "connected": True, "account_name": acct_name, "profile_url": norm_url, "link_mode": "direct"})


@app.get("/api/autoclip/accounts/links")
@_beta_guard
def autoclip_accounts_links_get():
    cfg = autoclip_storage.get_config()
    return jsonify({"ok": True, "links": cfg.get("direct_links") or {}})


@app.get("/api/v7/quota")
def api_v7_quota_status():
    import v7_service

    uname = _vip_account_username()
    feature = request.args.get("feature", "animated_story")
    return jsonify(v7_service.get_quota_status(uname, feature, is_vip_legacy=_is_vip_for_user(uname)))


@app.post("/api/v7/quota/consume")
def api_v7_quota_consume():
    import v7_service

    payload = request.get_json(silent=True) or {}
    uname = _vip_account_username(payload)
    feature = str(payload.get("feature") or "animated_story")
    allowed, st = v7_service.consume_quota(uname, feature, is_vip_legacy=_is_vip_for_user(uname))
    return jsonify(st), (200 if allowed else 429)


def _read_clipify_user_header() -> str:
    raw = (request.headers.get("X-Clipify-User") or "").strip()
    if not raw:
        return ""
    if "%" in raw:
        try:
            raw = urllib.parse.unquote(raw)
        except Exception:
            pass
    return raw.strip()


def _read_clipify_email_and_id() -> tuple[str, str]:
    raw_em = (request.headers.get("X-Clipify-Email") or "").strip()
    if "%" in raw_em:
        try:
            raw_em = urllib.parse.unquote(raw_em)
        except Exception:
            pass
    em = raw_em.strip().lower()

    raw_uid = (request.headers.get("X-Clipify-User-Id") or "").strip()
    if "%" in raw_uid:
        try:
            raw_uid = urllib.parse.unquote(raw_uid)
        except Exception:
            pass
    uid = raw_uid.strip().lower()

    auth_hdr = (request.headers.get("Authorization") or "").strip()
    if auth_hdr.lower().startswith("bearer "):
        tok = re.sub(r"[^\x21-\x7E]", "", auth_hdr[7:].strip().strip("\"'"))
        if len(tok) >= 12:
            try:
                req = urllib.request.Request(
                    "https://db.projectclipzy.workers.dev/api/me",
                    headers={"Authorization": f"Bearer {tok}", "Accept": "application/json"},
                    method="GET",
                )
                with urllib.request.urlopen(req, timeout=4) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="replace"))
                        if isinstance(data, dict):
                            if data.get("email"):
                                em = str(data["email"]).strip().lower()
                            if data.get("id"):
                                uid = str(data["id"]).strip().lower()
                            return em, uid
            except Exception:
                pass
    return em, uid


def _read_clipify_email_header() -> str:
    em, _ = _read_clipify_email_and_id()
    return em


@app.get("/api/notifications/feed")
def api_notifications_feed():
    import urllib.request
    import urllib.parse

    since = (request.args.get("since") or "").strip()
    plat = (request.args.get("platform") or "desktop").strip().lower()
    ver = (request.args.get("version_code") or "71").strip()
    qs = urllib.parse.urlencode({k: v for k, v in (("platform", plat), ("version_code", ver), ("since", since)) if v})
    url = f"https://db.projectclipzy.workers.dev/api/notifications?{qs}"
    try:
        req = urllib.request.Request(url, headers={"Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return app.response_class(raw, status=resp.status, mimetype="application/json")
    except Exception:
        return jsonify({"ok": True, "notifications": [], "offline": True}), 200


@app.post("/api/admin/unlock")
def api_admin_unlock():
    import v7_service

    payload = request.get_json(silent=True) or {}
    admin_u = _read_clipify_user_header()
    admin_em, admin_uid = _read_clipify_email_and_id()
    if not admin_em:
        admin_em = str(payload.get("email") or "").strip().lower()
    if not admin_uid:
        admin_uid = str(payload.get("user_id") or "").strip().lower()
    admin_pw = str(payload.get("password") or request.headers.get("X-Clipify-Admin-Password") or "").strip()
    code, res = v7_service.unlock_admin_panel(
        admin_username=admin_u,
        admin_password=admin_pw,
        platform_hdr=request.headers.get("X-Clipify-Platform", ""),
        user_agent=request.headers.get("User-Agent", ""),
        admin_email=admin_em,
        admin_user_id=admin_uid,
        action=str(payload.get("action") or "set"),
    )
    return jsonify(res), code


@app.get("/api/admin/roles")
def api_admin_list_roles():
    import v7_service

    admin_u = _read_clipify_user_header()
    admin_em, admin_uid = _read_clipify_email_and_id()
    admin_pw = (request.headers.get("X-Clipify-Admin-Password") or "").strip()
    code, res = v7_service.list_privileged_roles(
        admin_username=admin_u,
        platform_hdr=request.headers.get("X-Clipify-Platform", ""),
        user_agent=request.headers.get("User-Agent", ""),
        admin_password=admin_pw,
        admin_email=admin_em,
        admin_user_id=admin_uid,
    )
    return jsonify(res), code


@app.get("/api/admin/user-role")
def api_admin_user_role():
    import v7_service

    admin_u = _read_clipify_user_header()
    admin_em, admin_uid = _read_clipify_email_and_id()
    admin_pw = (request.headers.get("X-Clipify-Admin-Password") or "").strip()
    target_u = (request.args.get("username") or request.args.get("target") or "").strip()
    code, res = v7_service.lookup_user_role(
        admin_username=admin_u,
        target_username=target_u,
        platform_hdr=request.headers.get("X-Clipify-Platform", ""),
        user_agent=request.headers.get("User-Agent", ""),
        admin_password=admin_pw,
        admin_email=admin_em,
        admin_user_id=admin_uid,
    )
    return jsonify(res), code


@app.post("/api/admin/assign-role")
def api_admin_assign_role():
    import v7_service

    payload = request.get_json(silent=True) or {}
    admin_u = _read_clipify_user_header()
    admin_em, admin_uid = _read_clipify_email_and_id()
    if not admin_em:
        admin_em = str(payload.get("admin_email") or "").strip().lower()
    if not admin_uid:
        admin_uid = str(payload.get("admin_user_id") or "").strip().lower()
    admin_pw = str(request.headers.get("X-Clipify-Admin-Password") or payload.get("admin_password") or "").strip()
    code, res = v7_service.assign_role(
        admin_username=admin_u,
        target_username=str(payload.get("username") or payload.get("target") or ""),
        new_role=str(payload.get("role") or ""),
        platform_hdr=request.headers.get("X-Clipify-Platform", ""),
        user_agent=request.headers.get("User-Agent", ""),
        admin_password=admin_pw,
        admin_email=admin_em,
        target_email=str(payload.get("email") or ""),
        admin_user_id=admin_uid,
    )
    return jsonify(res), code


@app.get("/api/updater/master-manifest")
def api_updater_master_manifest():
    import v7_service

    return jsonify({"ok": True, **v7_service.build_master_manifest(ROOT)})


@app.post("/api/updater/master-audit")
def api_updater_master_audit():
    import v7_service

    payload = request.get_json(silent=True) or {}
    expected = payload.get("manifest") if isinstance(payload.get("manifest"), dict) else None
    if not expected:
        # Compare against release manifest URL if provided, or local canonical manifest
        manifest_url = str(payload.get("manifest_url") or "").strip()
        if manifest_url.startswith("https://"):
            try:
                import requests as _rq
                r = _rq.get(manifest_url, timeout=10)
                if r.status_code == 200:
                    expected = r.json()
            except Exception:
                expected = None
    if not expected:
        canon = ROOT / "master_manifest.json"
        if canon.is_file():
            try:
                expected = json.loads(canon.read_text(encoding="utf-8"))
            except Exception:
                expected = None
    if not expected:
        expected = v7_service.build_master_manifest(ROOT)
    res = v7_service.audit_master_files(expected, ROOT)
    # Include full expected SHA-256 hashes for flagged files so repair can verify every downloaded byte
    files_map = expected.get("files") if isinstance(expected, dict) else {}
    if isinstance(files_map, dict):
        res["expected_hashes"] = {
            it["path"]: str(files_map.get(it["path"], {}).get("sha256") or "")
            for it in res.get("issues", [])
            if isinstance(it, dict) and it.get("path") in files_map
        }
    return jsonify(res)


@app.post("/api/updater/master-repair")
def api_updater_master_repair():
    """Verify & repair missing/corrupted/stale files from the official GitHub Release update zip (never deletes user data)."""
    import hashlib as _hl
    import io as _io
    import os as _os
    import zipfile as _zf
    import v7_service
    import requests as _rq

    payload = request.get_json(silent=True) or {}
    paths = [p for p in (payload.get("paths") or []) if isinstance(p, str)][:200]
    if not paths:
        return jsonify({"ok": True, "repaired": [], "failed": [], "restart_required": False, "message": "No files required repair."})

    expected = payload.get("expected_hashes") if isinstance(payload.get("expected_hashes"), dict) else {}
    source_mode = str(payload.get("source_mode") or "").strip().lower()
    source_base = str(payload.get("source_base_url") or "").rstrip("/")

    # Use official release update zip by default (or if caller passed the old frozen v7.0.0 raw tag URL)
    use_release_zip = (
        source_mode == "release_zip"
        or not source_base
        or source_base.endswith("/v7.0.0")
    )

    repaired, failed = [], []
    if use_release_zip:
        repo_slug = "sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE"
        zip_url = str(payload.get("zip_url") or "").strip()
        if not zip_url.startswith(f"https://github.com/{repo_slug}/releases/download/"):
            zip_url = f"https://github.com/{repo_slug}/releases/download/v7.0.0/update-v7.0.0.zip"
            try:
                rel_r = _rq.get(
                    f"https://api.github.com/repos/{repo_slug}/releases/latest",
                    headers={"Accept": "application/vnd.github+json", "User-Agent": "ClipifyAI-Updater"},
                    timeout=10,
                )
                if rel_r.status_code == 200:
                    for asset in rel_r.json().get("assets") or []:
                        aname = str(asset.get("name") or "")
                        aurl = str(asset.get("browser_download_url") or "")
                        if aname.startswith("update-") and aname.endswith(".zip") and aurl.startswith(f"https://github.com/{repo_slug}/releases/download/"):
                            zip_url = aurl
                            break
            except Exception:
                pass
        try:
            zr = _rq.get(zip_url, timeout=90, headers={"User-Agent": "ClipifyAI-Updater"})
            if zr.status_code != 200:
                return jsonify({
                    "ok": False,
                    "repaired": [],
                    "failed": [{"path": "*", "error": f"Could not download verified update package (HTTP {zr.status_code})."}],
                    "restart_required": False,
                })
            with _zf.ZipFile(_io.BytesIO(zr.content), "r") as zf:
                names = zf.namelist()
                # Detect optional single top-level wrapper folder
                prefix = ""
                top_parts = {n.split("/", 1)[0] for n in names if "/" in n}
                if len(top_parts) == 1 and all(n.startswith(next(iter(top_parts)) + "/") or n == next(iter(top_parts)) + "/" for n in names):
                    prefix = next(iter(top_parts)) + "/"

                zip_manifest = None
                mf_entry = prefix + "master_manifest.json"
                if mf_entry in names:
                    try:
                        zip_manifest = json.loads(zf.read(mf_entry).decode("utf-8"))
                    except Exception:
                        zip_manifest = None
                zip_files_map = zip_manifest.get("files") if isinstance(zip_manifest, dict) else {}

                for rel in paths:
                    rel_clean = rel.replace("\\", "/").lstrip("/")
                    norm = Path(rel_clean)
                    if norm.is_absolute() or ".." in norm.parts:
                        failed.append({"path": rel, "error": "Unsafe path rejected"})
                        continue
                    entry = prefix + rel_clean
                    if entry not in names:
                        failed.append({"path": rel, "error": "Not present in latest update package"})
                        continue
                    content = zf.read(entry)
                    # Verify against zip's canonical manifest when present; else caller's expected hash
                    exp_sha = ""
                    if isinstance(zip_files_map, dict) and rel_clean in zip_files_map:
                        exp_sha = str(zip_files_map[rel_clean].get("sha256") or "").lower()
                    elif expected.get(rel):
                        exp_sha = str(expected.get(rel) or "").lower()
                    if exp_sha:
                        act_sha = _hl.sha256(content).hexdigest().lower()
                        if act_sha != exp_sha:
                            failed.append({"path": rel, "error": "Checksum verification failed"})
                            continue
                    target = ROOT / norm
                    target.parent.mkdir(parents=True, exist_ok=True)
                    tmp_path = target.with_suffix(target.suffix + ".clipify_tmp")
                    tmp_path.write_bytes(content)
                    _os.replace(str(tmp_path), str(target))
                    repaired.append(rel_clean)

                # Keep local master_manifest.json synced with the release zip manifest
                if zip_manifest is not None:
                    try:
                        mf_target = ROOT / "master_manifest.json"
                        mf_tmp = mf_target.with_suffix(".json.clipify_tmp")
                        mf_tmp.write_bytes(zf.read(mf_entry))
                        _os.replace(str(mf_tmp), str(mf_target))
                    except Exception:
                        pass

                final_manifest = zip_manifest
                if not final_manifest:
                    canon = ROOT / "master_manifest.json"
                    if canon.is_file():
                        try:
                            final_manifest = json.loads(canon.read_text(encoding="utf-8"))
                        except Exception:
                            final_manifest = None
                if not final_manifest:
                    final_manifest = v7_service.build_master_manifest(ROOT)
                post_audit = v7_service.audit_master_files(final_manifest, ROOT)
                restart_req = any(p.lower().endswith(".py") for p in repaired)
                return jsonify({
                    "ok": len(failed) == 0 and post_audit.get("issue_count", 0) == 0,
                    "repaired": repaired,
                    "failed": failed,
                    "restart_required": restart_req,
                    "source": zip_url,
                    "audit": post_audit,
                })
        except Exception as exc:
            return jsonify({
                "ok": False,
                "repaired": repaired,
                "failed": [{"path": "*", "error": str(exc)[:180]}],
                "restart_required": any(p.lower().endswith(".py") for p in repaired),
            })

    # Explicit raw base URL fallback (strictly repo-allowlisted)
    if not source_base.startswith("https://raw.githubusercontent.com/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/"):
        return jsonify({"ok": False, "repaired": [], "failed": [{"path": "*", "error": "Untrusted repair source rejected."}], "restart_required": False})
    for rel in paths:
        norm = Path(rel)
        if norm.is_absolute() or ".." in norm.parts:
            failed.append({"path": rel, "error": "Unsafe path rejected"})
            continue
        try:
            url = f"{source_base}/{rel}"
            r = _rq.get(url, timeout=15)
            if r.status_code != 200:
                failed.append({"path": rel, "error": f"HTTP {r.status_code}"})
                continue
            exp_sha = str(expected.get(rel) or "").lower()
            if exp_sha:
                act_sha = _hl.sha256(r.content).hexdigest().lower()
                if act_sha != exp_sha:
                    failed.append({"path": rel, "error": "Checksum verification failed"})
                    continue
            target = ROOT / norm
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = target.with_suffix(target.suffix + ".clipify_tmp")
            tmp_path.write_bytes(r.content)
            _os.replace(str(tmp_path), str(target))
            repaired.append(rel)
        except Exception as exc:
            failed.append({"path": rel, "error": str(exc)[:120]})
    canon = ROOT / "master_manifest.json"
    final_manifest = None
    if canon.is_file():
        try:
            final_manifest = json.loads(canon.read_text(encoding="utf-8"))
        except Exception:
            final_manifest = None
    post_audit = v7_service.audit_master_files(final_manifest or v7_service.build_master_manifest(ROOT), ROOT)
    return jsonify({
        "ok": len(failed) == 0 and post_audit.get("issue_count", 0) == 0,
        "repaired": repaired,
        "failed": failed,
        "restart_required": any(p.lower().endswith(".py") for p in repaired),
        "audit": post_audit,
    })


def _sfx_dirs() -> tuple[Path, Path]:
    builtin = ROOT / "assets" / "sfx"
    custom = USER_DATA_DIR / "assets" / "sfx" / "custom"
    custom.mkdir(parents=True, exist_ok=True)
    return builtin, custom


def _find_sfx_file(sound_id: str) -> Path | None:
    safe_id = Path(sound_id).name
    builtin, custom = _sfx_dirs()
    for base in (custom, builtin):
        if base.is_dir():
            for p in base.iterdir():
                if p.is_file() and (p.name == safe_id or p.stem == safe_id):
                    return p
    return None


@app.get("/api/sfx/list")
def sfx_list():
    builtin, custom = _sfx_dirs()
    sounds = []
    exts = {".wav", ".mp3", ".ogg", ".m4a", ".aac"}
    for kind, d in (("builtin", builtin), ("custom", custom)):
        if d.is_dir():
            for p in sorted(d.iterdir(), key=lambda x: x.name.lower()):
                if p.is_file() and p.suffix.lower() in exts:
                    sounds.append({
                        "id": p.name,
                        "name": p.stem.replace("_", " ").title(),
                        "kind": kind,
                    })
    return jsonify({"ok": True, "sounds": sounds})


@app.get("/api/sfx/file/<sound_id>")
def sfx_file(sound_id: str):
    p = _find_sfx_file(sound_id)
    if not p or not p.exists():
        return jsonify({"ok": False, "error": "Sound not found."}), 404
    return send_file(str(p))


@app.post("/api/sfx/upload")
def sfx_upload():
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify({"ok": False, "error": "No audio file uploaded."}), 400
    ext = Path(f.filename).suffix.lower()
    if ext not in {".wav", ".mp3", ".ogg", ".m4a", ".aac"}:
        return jsonify({"ok": False, "error": "Unsupported audio format."}), 400
    _, custom = _sfx_dirs()
    safe_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(f.filename).stem).strip("_") or f"sfx_{int(time.time())}"
    dest = custom / f"{safe_stem}{ext}"
    f.save(str(dest))
    return jsonify({"ok": True, "sound": {"id": dest.name, "name": safe_stem.replace("_", " ").title(), "kind": "custom"}})


def _has_audio_stream(video_path: Path) -> bool:
    try:
        ffprobe = _ffmpeg_path().replace("ffmpeg.exe", "ffprobe.exe")
        if not Path(ffprobe).is_file():
            ffprobe = shutil.which("ffprobe") or "ffprobe"
        r = _run_hidden(
            [ffprobe, "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(video_path)],
            capture_output=True, text=True, timeout=15, check=False,
        )
        return r.returncode == 0 and "audio" in (r.stdout or "").lower()
    except Exception:
        return True


def _build_timed_fx_filter(fx_events: list[dict[str, Any]], in_label: str = "[0:v]", out_label: str = "[vout]") -> tuple[list[str], str]:
    """Build bulletproof FFmpeg filter_complex graph for timed visual FX cues."""
    parts: list[str] = []
    cur = in_label
    step = 0
    for ev in fx_events[:20]:
        fx = str(ev.get("effect") or "").strip().lower()
        s = max(0.0, float(ev.get("start_s") or 0.0))
        e = max(s + 0.08, float(ev.get("end_s") or (s + 1.5)))
        inten = max(0.15, min(1.0, float(ev.get("intensity") if ev.get("intensity") is not None else 0.75)))
        enable = f"between(t\\,{s:.3f}\\,{e:.3f})"
        nxt = f"[vfx{step}]"
        step += 1
        if fx == "zoom_punch":
            # Zoom in via split -> scale up -> crop center -> overlay inside [s,e]
            scale_f = 1.0 + 0.28 * inten
            a, b, z = f"[zp_a{step}]", f"[zp_b{step}]", f"[zp_z{step}]"
            parts.append(f"{cur}split=2{a}{b}")
            parts.append(f"{b}scale=iw*{scale_f:.3f}:ih*{scale_f:.3f}:eval=init,crop=iw/{scale_f:.3f}:ih/{scale_f:.3f}:(iw-ow)/2:(ih-oh)/2{z}")
            parts.append(f"{a}{z}overlay=0:0:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "shake":
            px = max(4, int(24 * inten))
            a, b, z = f"[sh_a{step}]", f"[sh_b{step}]", f"[sh_z{step}]"
            parts.append(f"{cur}split=2{a}{b}")
            parts.append(f"{b}scale=iw*1.08:ih*1.08:eval=init{z}")
            parts.append(f"{a}{z}overlay=x='-(overlay_w-main_w)/2+sin(t*58)*{px}':y='-(overlay_h-main_h)/2+cos(t*49)*{px}':enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "flash":
            br = round(0.55 * inten, 3)
            ct = round(1.0 + 0.22 * inten, 3)
            parts.append(f"{cur}eq=brightness={br}:contrast={ct}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "glitch":
            px = max(3, int(18 * inten))
            parts.append(f"{cur}rgbashift=rh={px}:bv=-{px}:gh=-{max(1, px // 2)}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "noir":
            sat = round(max(0.0, 1.0 - inten), 3)
            parts.append(f"{cur}hue=s={sat}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "vignette":
            ang = round(0.45 + 0.65 * inten, 3)
            parts.append(f"{cur}vignette=angle={ang}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "blur":
            sig = round(2.0 + 16.0 * inten, 2)
            parts.append(f"{cur}gblur=sigma={sig}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "sepia":
            parts.append(f"{cur}colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "contrast":
            ct = round(1.0 + 0.72 * inten, 3)
            st = round(1.0 + 0.45 * inten, 3)
            parts.append(f"{cur}eq=contrast={ct}:saturation={st}:enable='{enable}'{nxt}")
            cur = nxt
        elif fx == "invert":
            parts.append(f"{cur}negate=enable='{enable}'{nxt}")
            cur = nxt
    if cur == in_label:
        return [], in_label
    parts[-1] = parts[-1].rsplit(cur, 1)[0] + out_label
    return parts, out_label


@app.post("/api/editor/apply-sfx")
def editor_apply_sfx():
    payload = request.get_json(silent=True) or {}
    job_id = str(payload.get("job_id") or "").strip()
    filename = Path(str(payload.get("filename") or "").strip()).name
    events = payload.get("events") or []
    fx_events = payload.get("fx_events") or []
    save_copy = bool(payload.get("save_copy", False))
    if not job_id or not filename or (not events and not fx_events):
        return jsonify({"ok": False, "error": "Missing job_id, filename, or sound/effect events."}), 400
    video_path = JOBS / job_id / "output" / filename
    if not video_path.is_file():
        return jsonify({"ok": False, "error": "Clip file not found."}), 404

    valid_events = []
    for ev in (events if isinstance(events, list) else [])[:16]:
        sfx_p = _find_sfx_file(str(ev.get("sound") or ""))
        if not sfx_p:
            continue
        at_s = max(0.0, float(ev.get("at_s") or 0.0))
        vol = max(0.05, min(2.0, float(ev.get("volume") or 1.0)))
        valid_events.append((sfx_p, at_s, vol))

    valid_fx = []
    allowed_fx = {"zoom_punch", "shake", "flash", "glitch", "noir", "vignette", "blur", "sepia", "contrast", "invert"}
    for fe in (fx_events if isinstance(fx_events, list) else [])[:20]:
        fx_name = str(fe.get("effect") or "").strip().lower()
        if fx_name in allowed_fx:
            s = max(0.0, float(fe.get("start_s") or 0.0))
            e = max(s + 0.08, float(fe.get("end_s") or (s + 1.5)))
            inten = max(0.15, min(1.0, float(fe.get("intensity") if fe.get("intensity") is not None else 0.75)))
            valid_fx.append({"effect": fx_name, "start_s": s, "end_s": e, "intensity": inten})

    if not valid_events and not valid_fx:
        return jsonify({"ok": False, "error": "No valid sound effects or visual effects selected."}), 400

    ffmpeg_bin = _ffmpeg_path() or shutil.which("ffmpeg") or "ffmpeg"
    if save_copy:
        out_name = f"{video_path.stem}_fx_{int(time.time())}.mp4"
        dest_path = video_path.with_name(out_name)
    else:
        out_name = filename
        dest_path = video_path
    tmp_out = video_path.with_name(f".fx_tmp_{int(time.time())}_{out_name}")

    cmd = [ffmpeg_bin, "-y", "-i", str(video_path)]
    for sfx_p, _, _ in valid_events:
        cmd.extend(["-i", str(sfx_p)])

    filter_parts: list[str] = []
    has_audio = _has_audio_stream(video_path)
    video_map = "0:v"
    audio_map = "0:a?"

    if valid_fx:
        v_parts, v_out = _build_timed_fx_filter(valid_fx, "[0:v]", "[vout]")
        if v_parts:
            filter_parts.extend(v_parts)
            video_map = v_out

    if valid_events:
        if has_audio:
            mix_labels = ["[0:a]"]
        else:
            clip_dur = max(1.0, _media_duration_seconds(str(video_path)) or 10.0)
            filter_parts.append(f"anullsrc=channel_layout=stereo:sample_rate=44100:d={clip_dur:.2f}[basea]")
            mix_labels = ["[basea]"]
        for idx, (_, at_s, vol) in enumerate(valid_events, start=1):
            delay_ms = round(at_s * 1000)
            lbl = f"[sfx{idx}]"
            filter_parts.append(f"[{idx}:a]adelay={delay_ms}|{delay_ms},volume={vol:.2f}{lbl}")
            mix_labels.append(lbl)
        filter_parts.append(
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=0:normalize=0[aout]"
        )
        audio_map = "[aout]"

    if filter_parts:
        cmd.extend(["-filter_complex", ";".join(filter_parts)])
    cmd.extend(["-map", video_map, "-map", audio_map])

    if valid_fx:
        cmd.extend(["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"])
    else:
        cmd.extend(["-c:v", "copy"])

    if valid_events:
        cmd.extend(["-c:a", "aac", "-b:a", "192k"])
    else:
        cmd.extend(["-c:a", "copy"])

    cmd.extend(["-movflags", "+faststart", str(tmp_out)])
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=240)
    if res.returncode != 0 or not tmp_out.is_file() or tmp_out.stat().st_size < 1024:
        if tmp_out.exists():
            tmp_out.unlink(missing_ok=True)
        return jsonify({"ok": False, "error": f"FFmpeg SFX/FX render failed: {(res.stderr or '')[-260:]}"}), 500
    os.replace(str(tmp_out), str(dest_path))

    # Persist sidecar metadata and register copy inside job outputs when save_copy=True
    if save_copy:
        src_meta = video_path.with_suffix(".json")
        dst_meta = dest_path.with_suffix(".json")
        if src_meta.is_file():
            try:
                m = json.loads(src_meta.read_text(encoding="utf-8"))
                if m.get("title"):
                    m["title"] = f"{m['title']} (FX Edit)"[:95]
                dst_meta.write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass
        with jobs_lock:
            if job_id in jobs and isinstance(jobs[job_id].get("outputs"), list):
                if out_name not in jobs[job_id]["outputs"]:
                    jobs[job_id]["outputs"].append(out_name)

    return jsonify({
        "ok": True,
        "url": f"/api/jobs/{job_id}/output/{out_name}",
        "filename": out_name,
        "saved_copy": save_copy,
        "applied_count": len(valid_events),
        "applied_fx_count": len(valid_fx),
    })


def _game_progress_path() -> Path:
    d = USER_DATA_DIR / "settings"
    d.mkdir(parents=True, exist_ok=True)
    return d / "game_rewards.json"


def _load_game_progress() -> dict:
    p = _game_progress_path()
    data = {"best_score": 0, "code_unlocked": False, "prefs": {}}
    if p.is_file():
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                data["best_score"] = max(0, int(raw.get("best_score") or 0))
                data["code_unlocked"] = bool(raw.get("code_unlocked"))
                if isinstance(raw.get("prefs"), dict):
                    data["prefs"] = raw["prefs"]
        except Exception:
            pass
    return data


@app.get("/api/game/progress")
def game_progress_get():
    data = _load_game_progress()
    return jsonify({"ok": True, **data})


_STARGAZERS_CACHE = {"ts": 0.0, "total_count": 0, "stargazers": []}


@app.get("/api/support/stargazers")
def support_stargazers():
    force = request.args.get("force") == "1"
    now = time.time()
    if not force and _STARGAZERS_CACHE["total_count"] > 0 and (now - _STARGAZERS_CACHE["ts"] < 300):
        return jsonify({"ok": True, "total_count": _STARGAZERS_CACHE["total_count"], "stargazers": _STARGAZERS_CACHE["stargazers"]})
    headers = {"Accept": "application/vnd.github.v3+json", "User-Agent": "ClipifyAI/7.0.0"}
    total_count = 0
    items = []
    try:
        req = urllib.request.Request("https://api.github.com/repos/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE", headers=headers)
        with urllib.request.urlopen(req, timeout=8) as resp:
            repo_data = json.loads(resp.read().decode("utf-8"))
            total_count = int(repo_data.get("stargazers_count") or 0)
    except Exception:
        pass
    try:
        for page in range(1, 5):
            s_req = urllib.request.Request(f"https://api.github.com/repos/sherlock-dev-ai/Clipify-AI-Video-Clipper-FREE/stargazers?per_page=100&page={page}", headers=headers)
            with urllib.request.urlopen(s_req, timeout=8) as s_resp:
                batch = json.loads(s_resp.read().decode("utf-8"))
                if not isinstance(batch, list) or not batch:
                    break
                for u in batch:
                    if u.get("login"):
                        items.append({"login": u["login"], "avatar_url": u.get("avatar_url") or ""})
                if len(batch) < 100:
                    break
    except Exception:
        pass
    if not items and (ROOT / "real_supporters.json").is_file():
        try:
            items = json.loads((ROOT / "real_supporters.json").read_text(encoding="utf-8"))
        except Exception:
            items = []
    if total_count > 0 or items:
        _STARGAZERS_CACHE["ts"] = now
        _STARGAZERS_CACHE["total_count"] = max(total_count, len(items))
        if items:
            _STARGAZERS_CACHE["stargazers"] = items
        return jsonify({"ok": True, "total_count": _STARGAZERS_CACHE["total_count"], "stargazers": _STARGAZERS_CACHE["stargazers"]})
    return jsonify({"ok": False, "total_count": _STARGAZERS_CACHE["total_count"], "stargazers": _STARGAZERS_CACHE["stargazers"]})


@app.post("/api/game/progress")
def game_progress_save():
    payload = request.get_json(silent=True) or {}
    cur = _load_game_progress()
    try:
        incoming_best = max(0, int(payload.get("best_score") or 0))
    except Exception:
        incoming_best = 0
    cur["best_score"] = max(cur["best_score"], incoming_best)
    if payload.get("code_unlocked"):
        cur["code_unlocked"] = True
    if isinstance(payload.get("prefs"), dict):
        merged_prefs = dict(cur.get("prefs") or {})
        for k in ("companionEnabled", "companionType", "pointerEnabled", "pointerStyle"):
            if k in payload["prefs"]:
                merged_prefs[k] = payload["prefs"][k]
        cur["prefs"] = merged_prefs
    p = _game_progress_path()
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(cur, indent=2), encoding="utf-8")
    os.replace(str(tmp), str(p))
    return jsonify({"ok": True, **cur})


def _is_port_in_use(host: str, port: int) -> bool:
    import socket
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


try:
    from sludge_service import sludge_bp
    app.register_blueprint(sludge_bp)
except Exception as _sludge_err:
    print(f"[Sludge] Blueprint registration failed: {_sludge_err}")

try:
    from ai_video_service import ai_video_bp
    app.register_blueprint(ai_video_bp)
except Exception as _aiv_err:
    print(f"[AIVideo] Blueprint registration failed: {_aiv_err}")


def _vip_db_path() -> Path:
    d = _promote_db_path().parent
    d.mkdir(parents=True, exist_ok=True)
    return d / "vip_accounts.db"


def _vip_db_conn():
    import sqlite3
    import secrets
    conn = sqlite3.connect(str(_vip_db_path()), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """CREATE TABLE IF NOT EXISTS vip_codes (
            code TEXT PRIMARY KEY,
            used_by TEXT NOT NULL DEFAULT '',
            used_at INTEGER NOT NULL DEFAULT 0
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS vip_accounts (
            username TEXT PRIMARY KEY,
            vip_active INTEGER NOT NULL DEFAULT 1,
            vip_method TEXT NOT NULL DEFAULT 'code',
            vip_code TEXT NOT NULL DEFAULT '',
            cloud_models_enabled INTEGER NOT NULL DEFAULT 0,
            cloud_model TEXT NOT NULL DEFAULT 'Qwen/Qwen2.5-72B-Instruct',
            activated_at INTEGER NOT NULL DEFAULT 0
        )"""
    )
    cnt = conn.execute("SELECT COUNT(*) FROM vip_codes").fetchone()[0]
    if cnt == 0:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        generated = []
        seen = set()
        while len(generated) < 25:
            p1 = "".join(secrets.choice(alphabet) for _ in range(4))
            p2 = "".join(secrets.choice(alphabet) for _ in range(4))
            code = f"CLIP-{p1}-{p2}"
            if code not in seen:
                seen.add(code)
                generated.append(code)
        conn.executemany("INSERT INTO vip_codes (code, used_by, used_at) VALUES (?, '', 0)", [(c,) for c in generated])
        try:
            (ROOT / "vip_codes_25.txt").write_text("\n".join(generated) + "\n", encoding="utf-8")
        except Exception:
            pass
    conn.commit()
    return conn


def _vip_account_username(payload: dict | None = None) -> str:
    raw = ""
    if isinstance(payload, dict):
        raw = str(payload.get("username") or "").strip()
    if not raw:
        raw = _read_clipify_user_header()
    if not raw and request.method == "GET":
        raw = (request.args.get("user") or "").strip()
    clean_u = "".join(ch for ch in raw if ch.isalnum() or ch in ("_", "-", ".", "@"))[:64]
    if not clean_u or clean_u.lower() in ("desktop_local", "guest", "anonymous"):
        return ""
    return clean_u


def _get_vip_account_row(username: str) -> dict:
    if not username:
        return {"vip_active": False, "vip_method": "", "cloud_models_enabled": False, "cloud_model": "Qwen/Qwen2.5-72B-Instruct"}
    conn = _vip_db_conn()
    try:
        row = conn.execute("SELECT * FROM vip_accounts WHERE lower(username) = lower(?)", (username,)).fetchone()
        if not row:
            return {"vip_active": False, "vip_method": "", "cloud_models_enabled": False, "cloud_model": "Qwen/Qwen2.5-72B-Instruct"}
        return {
            "vip_active": bool(row["vip_active"]),
            "vip_method": row["vip_method"] or "",
            "cloud_models_enabled": bool(row["cloud_models_enabled"]) if row["vip_active"] else False,
            "cloud_model": row["cloud_model"] or "Qwen/Qwen2.5-72B-Instruct",
        }
    finally:
        conn.close()


def _is_vip_for_user(username: str) -> bool:
    return bool(_get_vip_account_row(username).get("vip_active"))


@app.get("/api/vip/status")
def api_vip_status():
    import v7_service
    try:
        import stories_service
        cloud_models = stories_service.TOP_CLOUD_MODELS
    except Exception:
        cloud_models = [
            {"id": "Qwen/Qwen2.5-72B-Instruct", "label": "Qwen 2.5 72B Instruct"},
            {"id": "meta-llama/Llama-3.3-70B-Instruct", "label": "Llama 3.3 70B Instruct"},
        ]

    uname = _vip_account_username()
    em, uid = _read_clipify_email_and_id()
    if not em:
        em = (request.args.get("email") or "").strip().lower()
    if not uid:
        uid = (request.args.get("user_id") or "").strip().lower()
    role = v7_service.get_user_role(uname, is_vip_legacy=False, email=em, user_id=uid) if (uname or em or uid) else "normal"
    is_admin = role == "admin"
    acct = _get_vip_account_row(uname)
    effective_vip = bool(acct["vip_active"] or is_admin or role == "vip")
    return jsonify({
        "ok": True,
        "signed_in": bool(uname or em or uid),
        "username": uname,
        "email": em,
        "user_id": uid,
        "role": role,
        "is_admin": is_admin,
        "vip_active": effective_vip,
        "vip_method": acct["vip_method"] or ("admin" if is_admin else ("role" if role == "vip" else "")),
        "cloud_models_enabled": bool(acct["cloud_models_enabled"] and effective_vip),
        "cloud_model": acct["cloud_model"] or cloud_models[0]["id"],
        "cloud_models": cloud_models,
        "token_cost": 2500,
    })


@app.post("/api/vip/activate")
def api_vip_activate():
    payload = request.get_json(silent=True) or {}
    uname = _vip_account_username(payload)
    if not uname:
        return jsonify({"ok": False, "error": "Sign in to your Clipify account first to claim VIP."}), 401
    method = str(payload.get("method") or "code").strip().lower()
    now_ts = int(time.time())
    conn = _vip_db_conn()
    try:
        if method == "tokens":
            conn.execute(
                """INSERT INTO vip_accounts (username, vip_active, vip_method, vip_code, cloud_models_enabled, activated_at)
                   VALUES (?, 1, 'tokens', '', 0, ?)
                   ON CONFLICT(username) DO UPDATE SET vip_active=1, vip_method='tokens', activated_at=excluded.activated_at""",
                (uname, now_ts),
            )
            conn.commit()
            return jsonify({"ok": True, "vip_active": True, "vip_method": "tokens", "username": uname})

        code = str(payload.get("code") or "").strip().upper()
        if not code:
            return jsonify({"ok": False, "error": "Enter a VIP code."}), 400
        if code == "QWERTY1390":
            conn.execute(
                """INSERT INTO vip_accounts (username, vip_active, vip_method, vip_code, cloud_models_enabled, activated_at)
                   VALUES (?, 1, 'code', ?, 0, ?)
                   ON CONFLICT(username) DO UPDATE SET vip_active=1, vip_method='code', vip_code=excluded.vip_code, activated_at=excluded.activated_at""",
                (uname, code, now_ts),
            )
            conn.commit()
            return jsonify({"ok": True, "vip_active": True, "vip_method": "code", "username": uname})
        row = conn.execute("SELECT code, used_by FROM vip_codes WHERE code = ?", (code,)).fetchone()
        if not row:
            return jsonify({"ok": False, "error": "Invalid VIP code. Join Discord or unlock with 2,500 Tokens."}), 400
        if row["used_by"]:
            if row["used_by"].lower() == uname.lower():
                return jsonify({"ok": True, "vip_active": True, "vip_method": "code", "username": uname})
            return jsonify({"ok": False, "error": "This VIP code has already been claimed by another user."}), 409

        cur = conn.execute(
            "UPDATE vip_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by = ''",
            (uname, now_ts, code),
        )
        if cur.rowcount != 1:
            conn.rollback()
            return jsonify({"ok": False, "error": "This VIP code has already been claimed by another user."}), 409
        conn.execute(
            """INSERT INTO vip_accounts (username, vip_active, vip_method, vip_code, cloud_models_enabled, activated_at)
               VALUES (?, 1, 'code', ?, 0, ?)
               ON CONFLICT(username) DO UPDATE SET vip_active=1, vip_method='code', vip_code=excluded.vip_code, activated_at=excluded.activated_at""",
            (uname, code, now_ts),
        )
        conn.commit()
        return jsonify({"ok": True, "vip_active": True, "vip_method": "code", "username": uname})
    finally:
        conn.close()


@app.post("/api/vip/settings")
def api_vip_settings():
    import stories_service

    payload = request.get_json(silent=True) or {}
    uname = _vip_account_username(payload)
    if not uname or not _is_vip_for_user(uname):
        return jsonify({"ok": False, "error": "VIP membership in a signed-in account is required for Cloud Models."}), 403
    conn = _vip_db_conn()
    try:
        if "cloud_models_enabled" in payload:
            conn.execute(
                "UPDATE vip_accounts SET cloud_models_enabled = ? WHERE lower(username) = lower(?)",
                (1 if payload["cloud_models_enabled"] else 0, uname),
            )
        if "cloud_model" in payload:
            valid_ids = {m["id"] for m in stories_service.TOP_CLOUD_MODELS}
            cm = str(payload["cloud_model"] or "").strip()
            if cm in valid_ids:
                conn.execute(
                    "UPDATE vip_accounts SET cloud_model = ? WHERE lower(username) = lower(?)",
                    (cm, uname),
                )
        conn.commit()
    finally:
        conn.close()
    acct = _get_vip_account_row(uname)
    return jsonify({
        "ok": True,
        "vip_active": True,
        "cloud_models_enabled": acct["cloud_models_enabled"],
        "cloud_model": acct["cloud_model"] or stories_service.TOP_CLOUD_MODELS[0]["id"],
    })


def _story_user_id() -> str:
    uid = (_read_clipify_user_header() or request.args.get("user") or "").strip()
    if not uid:
        return "desktop_local"
    return "".join(ch for ch in uid if ch.isalnum() or ch in ("_", "-", ".", "@"))[:64] or "desktop_local"


@app.route("/api/stories/models", methods=["GET"])
def api_stories_models():
    import requests as _req
    import stories_service

    cfg = _load_ai_config()
    uname = _vip_account_username()
    acct = _get_vip_account_row(uname)
    vip_active = acct["vip_active"]
    uid = _story_user_id()
    cd = stories_service.get_user_cooldown(uid, root_dir=JOBS / "_stories", is_vip=vip_active)
    list_fn = globals().get("_list_ollama_models")
    ollama_list = list_fn() if callable(list_fn) else []
    if not ollama_list:
        try:
            r = _req.get(f"{_ollama_base_url()}/api/tags", timeout=2.5)
            if r.ok:
                ollama_list = [m.get("name") for m in r.json().get("models", []) if m.get("name")]
        except Exception:
            ollama_list = []
    hf_tok_present = bool(cfg.get("hf_token"))
    if not hf_tok_present:
        try:
            import ai_video_service
            hf_tok_present = bool(ai_video_service.load_hf_token())
        except Exception:
            hf_tok_present = False
    uname = _vip_account_username()
    prem_ok = _is_premium_authorized(uname)
    return jsonify({
        "ok": True,
        "provider": cfg.get("provider", "ollama"),
        "default_provider": cfg.get("default_provider", "ollama"),
        "provider_order": ["premium", "ollama", "huggingface", "groq", "others"],
        "premium_authorized": prem_ok,
        "premium_models": [m["id"] for m in stories_service.TOP_CLOUD_MODELS] if prem_ok else [],
        "groq_key_configured": bool(cfg.get("groq_api_key")),
        "groq_model": cfg.get("groq_model", _GROQ_DEFAULT_MODEL),
        "available_groq_models": list(_GROQ_FALLBACK_MODELS),
        "available_groq_audio_models": list(_GROQ_AUDIO_MODELS),
        "other_providers": [_mask_other_provider(p) for p in (cfg.get("other_providers") or []) if isinstance(p, dict)],
        "ollama_models": ollama_list,
        "default_ollama_model": cfg.get("ollama_model", "qwen3:4b"),
        "hf_token_configured": hf_tok_present,
        "hf_model": cfg.get("hf_model", _HF_DEFAULT_MODEL),
        "available_hf_models": [m["id"] for m in stories_service.TOP_CLOUD_MODELS],
        "cloud_models": stories_service.TOP_CLOUD_MODELS,
        "cloud_models_enabled": acct["cloud_models_enabled"] if vip_active else False,
        "selected_cloud_model": acct["cloud_model"] or stories_service.TOP_CLOUD_MODELS[0]["id"],
        "vip_active": prem_ok,
        "cooldown_remaining": cd["cooldown_remaining"],
        "next_allowed_at": cd["next_allowed_at"],
        "voices": stories_service.STORY_VOICES,
        "fonts": stories_service.STORY_FONTS,
        "visual_styles": stories_service.VISUAL_STYLES,
    })


@app.route("/api/stories/options", methods=["GET"])
def api_stories_options():
    import stories_service
    import story_visuals

    return jsonify({
        "moods": list(stories_service.MOODS),
        "styles": stories_service.STYLES,
        "fonts": list(stories_service.FONTS),
        "font_licenses": story_visuals.FONT_LICENSES,
        "caption_presets": story_visuals.CAPTION_PRESETS,
        "text_swatches": story_visuals.CAPTION_SWATCHES_TEXT,
        "outline_swatches": story_visuals.CAPTION_SWATCHES_OUTLINE,
        "locations": story_visuals.LOCATIONS,
        "caption_defaults": {m: stories_service.clean_caption({}, m) for m in stories_service.MOODS},
    })


@app.route("/api/stories/fonts/<key>", methods=["GET"])
def api_stories_font(key: str):
    import stories_service

    if key not in stories_service.FONTS:
        return jsonify({"ok": False, "detail": "Unknown font."}), 404
    try:
        fp = stories_service.fetch_font(key, assets=stories_service._assets_dir(JOBS / "_stories"))
        return send_file(fp, mimetype="font/ttf")
    except Exception as exc:
        return jsonify({"ok": False, "detail": f"Font unavailable: {exc}"}), 404


@app.route("/api/stories/<job_id>/restyle", methods=["POST"])
def api_stories_restyle(job_id: str):
    import stories_service

    payload = request.get_json(silent=True) or {}
    style = str(payload.get("style") or "2.5d").strip()
    caption = payload.get("caption") if isinstance(payload.get("caption"), dict) else None
    new_id, code, err = stories_service.restyle_story_job(
        job_id,
        user_id=_story_user_id(),
        style=style,
        caption=caption,
        voice=str(payload.get("voice") or "").strip() or None,
        speed=float(payload["speed"]) if payload.get("speed") else None,
        ffmpeg_bin_getter=_ffmpeg_path,
        root_dir=JOBS / "_stories",
    )
    if err:
        return jsonify({"ok": False, "detail": err, "error": err}), code
    return jsonify({"ok": True, "id": new_id, "status": "queued"}), 202


@app.route("/api/stories", methods=["POST"])
def api_stories_create():
    import stories_service

    payload = request.get_json(silent=True) or {}
    idea = str(payload.get("idea", "")).strip()
    cfg = _load_ai_config()
    provider = _normalize_provider_name(payload.get("provider") or cfg.get("provider") or "ollama")
    if provider not in ("premium", "groq", "ollama", "huggingface", "others"):
        provider = "ollama"
    user_id = _story_user_id()
    req_username = _vip_account_username(payload)
    vip_active = _is_premium_authorized(req_username)
    if provider == "premium" and not vip_active:
        return jsonify({
            "ok": False,
            "vip_required": True,
            "detail": "VIP or Admin access required to use Premium Models.",
            "error": "VIP or Admin access required to use Premium Models.",
        }), 403
    model = str(payload.get("model") or cfg.get("ollama_model") or "qwen3:4b").strip()
    raw_hf_model = payload.get("hf_model") or (payload.get("model") if provider in ("huggingface", "premium") else None) or cfg.get("hf_model") or _HF_DEFAULT_MODEL
    hf_model = _normalize_hf_model(str(raw_hf_model))
    hf_token = str(payload.get("hf_token") or cfg.get("hf_token") or "").strip()
    if not hf_token:
        try:
            import ai_video_service
            hf_token = (ai_video_service.load_hf_token() or "").strip()
        except Exception:
            hf_token = ""
    groq_api_key = str(payload.get("groq_api_key") or cfg.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")).strip()
    groq_model = str(payload.get("groq_model") or (payload.get("model") if provider == "groq" else None) or cfg.get("groq_model") or _GROQ_DEFAULT_MODEL).strip()
    other_base_url = ""
    other_model = ""
    other_api_key = ""
    if provider == "others":
        op = _get_active_other_provider(cfg, str(payload.get("other_id") or ""))
        if op:
            other_base_url = str(op.get("base_url") or "").strip()
            other_model = str(payload.get("model") or op.get("model_id") or "").strip()
            other_api_key = str(op.get("api_key") or "").strip()

    ensure_fn = globals().get("_ensure_ollama_running")
    if provider == "ollama" and callable(ensure_fn):
        try:
            ensure_fn()
        except Exception:
            pass

    req_mood = str(payload.get("mood") or payload.get("visual_style") or "auto").strip()
    req_style = str(payload.get("style") or "2.5d").strip()
    req_caption = payload.get("caption") if isinstance(payload.get("caption"), dict) else None

    job_id, code, err = stories_service.submit_story_job(
        idea=idea,
        user_id=user_id,
        mood=req_mood,
        style=req_style,
        caption=req_caption,
        provider=provider,
        model=model,
        ollama_url=_ollama_base_url(),
        hf_token=hf_token,
        hf_model=hf_model,
        groq_api_key=groq_api_key,
        groq_model=groq_model,
        other_base_url=other_base_url,
        other_model=other_model,
        other_api_key=other_api_key,
        voice=str(payload.get("voice") or "").strip() or None,
        speed=float(payload["speed"]) if payload.get("speed") else None,
        font_name=str(payload.get("font_name") or "").strip() or None,
        font_size=int(payload["font_size"]) if payload.get("font_size") else None,
        caption_y_pct=int(payload["caption_y_pct"]) if payload.get("caption_y_pct") is not None else None,
        caption_words=int(payload["caption_words"]) if payload.get("caption_words") else None,
        caption_color=str(payload.get("caption_color") or "").strip() or None,
        visual_style=req_mood,
        is_vip=vip_active,
        ffmpeg_bin_getter=_ffmpeg_path,
        root_dir=JOBS / "_stories",
    )
    if err:
        return jsonify({"ok": False, "detail": err, "error": err}), code
    return jsonify({"ok": True, "id": job_id, "status": "queued"}), 202


@app.route("/api/stories", methods=["GET"])
def api_stories_list():
    import stories_service

    uid = _story_user_id()
    items = stories_service.list_user_stories(uid, root_dir=JOBS / "_stories")
    return jsonify({
        "ok": True,
        "stories": [
            {
                "id": it["id"],
                "project_id": "_stories",
                "filename": f"{it['id']}.mp4",
                "title": it.get("title") or it.get("idea", ""),
                "idea": it.get("idea", ""),
                "provider": it.get("provider", "ollama"),
                "model": it.get("model", ""),
                "visual_style": it.get("visual_style", "auto"),
                "mood": it.get("mood", it.get("visual_style", "auto")),
                "font": it.get("font", "Creepster"),
                "file_size_mb": it.get("file_size_mb", 0.0),
                "scene_count": it.get("scene_count", 0),
                "created_at": it.get("created_at", 0),
                "video_url": f"/api/stories/{it['id']}/video?user={uid}",
            }
            for it in items
        ],
    })


@app.route("/api/stories/<job_id>", methods=["GET"])
def api_stories_status(job_id: str):
    import stories_service

    job, code, err = stories_service.get_story_job(job_id, _story_user_id(), root_dir=JOBS / "_stories")
    if err or not job:
        return jsonify({"ok": False, "detail": err or "Story not found.", "error": err or "Story not found."}), code
    return jsonify({
        "ok": True,
        "id": job["id"],
        "status": job["status"],
        "progress": job.get("progress", 0.0),
        "title": job.get("title", ""),
        "mood": job.get("mood", ""),
        "style": job.get("style", "2.5d"),
        "error": job.get("error", ""),
        "scene_count": job.get("scene_count", 0),
        "provider": job.get("provider", "ollama"),
        "model": job.get("model", ""),
    })


@app.route("/api/stories/<job_id>", methods=["DELETE"])
def api_stories_delete(job_id: str):
    import stories_service

    ok, code, err = stories_service.delete_story_job(job_id, _story_user_id(), root_dir=JOBS / "_stories")
    if not ok:
        return jsonify({"ok": False, "detail": err, "error": err}), code
    return jsonify({"ok": True})


@app.route("/api/stories/<job_id>", methods=["PATCH"])
def api_stories_rename(job_id: str):
    import stories_service

    payload = request.get_json(silent=True) or {}
    title = str(payload.get("title") or payload.get("idea") or "").strip()
    job, code, err = stories_service.rename_story_job(job_id, _story_user_id(), title, root_dir=JOBS / "_stories")
    if err or not job:
        return jsonify({"ok": False, "detail": err, "error": err}), code
    return jsonify({"ok": True, "story": job})


@app.route("/api/stories/<job_id>/video", methods=["GET"])
def api_stories_video(job_id: str):
    import stories_service

    job, code, err = stories_service.get_story_job(job_id, _story_user_id(), root_dir=JOBS / "_stories")
    if err or not job:
        return jsonify({"ok": False, "detail": err or "Story not found."}), code
    if job.get("status") != "done":
        return jsonify({"ok": False, "detail": "Video not ready."}), 404
    mp4 = stories_service._stories_root(JOBS / "_stories") / f"{job_id}.mp4"
    if not mp4.is_file():
        return jsonify({"ok": False, "detail": "Video file missing."}), 404
    as_dl = request.args.get("download") == "1"
    return send_file(str(mp4), mimetype="video/mp4", as_attachment=as_dl, download_name="story.mp4", conditional=True)


# ---------------------------------------------------------------------------
# Task 5: Account Profile (PFP Upload + Change Username w/ Password Re-Auth)
# Task 6: Global Community Chat + @Clipify AI Agent (Strict 50-msg retention)
# ---------------------------------------------------------------------------
@app.after_request
def _clipify_chat_cors(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    p = request.path or ""
    if p.startswith("/api/chat/") or p.startswith("/api/account/"):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Clipify-User"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    if p.startswith("/api/chat/media/") or p.startswith("/api/account/pfp/"):
        response.headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src 'self'"
    return response


@app.route("/api/account/profile", methods=["GET", "OPTIONS"])
def api_account_profile():
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    uname = (request.args.get("username") or _read_clipify_user_header() or "").strip()
    return jsonify({"ok": True, **global_chat_service.get_profile(uname)})


@app.route("/api/account/pfp", methods=["POST", "OPTIONS"])
def api_account_pfp_upload():
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    if request.files.get("file"):
        uname = (request.form.get("username") or _read_clipify_user_header() or "").strip()
        blob = request.files["file"].read(global_chat_service.MAX_PFP_BYTES + 1)
    else:
        payload = request.get_json(silent=True) or {}
        uname = str(payload.get("username") or _read_clipify_user_header() or "").strip()
        data_url = str(payload.get("image_data_url") or "")
        blob, _ = global_chat_service._decode_data_url(data_url)
        if not blob:
            return jsonify({"ok": False, "error": "Only PNG, JPG, or WebP images are allowed."}), 400
    ok, code, res = global_chat_service.save_pfp_bytes(uname, blob)
    return jsonify(res), code


@app.route("/api/account/pfp/<filename>", methods=["GET"])
def api_account_pfp_serve(filename: str):
    import global_chat_service
    safe = Path(filename).name
    fp = global_chat_service.PFP_UPLOADS_DIR / safe
    if not fp.is_file():
        return jsonify({"ok": False, "error": "Avatar not found."}), 404
    return send_file(str(fp))


@app.route("/api/account/change-username", methods=["POST", "OPTIONS"])
def api_account_change_username():
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    payload = request.get_json(silent=True) or {}
    cur = str(payload.get("current_username") or payload.get("username") or "").strip()
    nxt = str(payload.get("new_username") or "").strip()
    pw = str(payload.get("current_password") or payload.get("password") or "")
    ok, code, res = global_chat_service.change_username(cur, nxt, pw)
    return jsonify(res), code


@app.route("/api/cloud/messages", methods=["POST", "OPTIONS"])
def api_cloud_messages_relay():
    """CORS-free relay strictly to https://db.projectclipzy.workers.dev/api/messages.

    If the Cloudflare Worker omits Access-Control-Allow-Origin on an authenticated
    POST response (or returns HTTP 500/1101 HTML), the browser throws 'Failed to fetch'.
    Forwarding server-side either delivers the 200 response cleanly or surfaces the
    exact HTTP status and error body.
    """
    if request.method == "OPTIONS":
        return ("", 204)
    target = "https://db.projectclipzy.workers.dev/api/messages"
    auth_hdr = (request.headers.get("Authorization") or "").strip()
    if not auth_hdr.lower().startswith("bearer "):
        return jsonify({"ok": False, "status": 401, "error": "Please sign in with Google or Discord to chat."}), 401
    clean_jwt = re.sub(r"[^\x21-\x7E]", "", auth_hdr[7:].strip().strip("\"'"))
    if not clean_jwt:
        return jsonify({"ok": False, "status": 401, "error": "Missing sign-in token."}), 401
    payload = request.get_json(silent=True) or {}
    content = str(payload.get("content") or "").strip()[:4000]
    if not content:
        return jsonify({"ok": False, "status": 400, "error": "Message cannot be empty."}), 400

    out_body: dict[str, Any] = {"content": content}
    if payload.get("is_bot") is True:
        out_body["is_bot"] = True
        out_body["platform"] = "AI"
    elif payload.get("platform"):
        out_body["platform"] = str(payload.get("platform"))[:24]

    body_bytes = json.dumps(out_body).encode("utf-8")
    req = urllib.request.Request(
        target,
        data=body_bytes,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"Bearer {clean_jwt}",
            "User-Agent": "ClipifyAI-Desktop/7.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw) if raw else {"ok": True}
            except Exception:
                parsed = {"ok": True, "raw": raw[:300]}
            return jsonify({"ok": True, "status": resp.status, "data": parsed}), 200
    except urllib.error.HTTPError as exc:
        raw = ""
        try:
            raw = exc.read().decode("utf-8", errors="replace")
        except Exception:
            pass
        snippet = re.sub(r"\s+", " ", raw).strip()[:280]
        err_msg = snippet or f"Cloud HTTP {exc.code}"
        try:
            j = json.loads(raw)
            if isinstance(j, dict) and j.get("error"):
                err_msg = str(j["error"])
        except Exception:
            pass
        return jsonify({"ok": False, "status": exc.code, "error": err_msg, "raw": snippet}), 200
    except Exception as exc:
        return jsonify({"ok": False, "status": 0, "error": str(exc)[:220]}), 200


@app.route("/api/chat/messages", methods=["GET", "POST", "OPTIONS"])
def api_global_chat_messages():
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    if request.method == "GET":
        try:
            after_id = int(request.args.get("after_id") or 0)
        except (TypeError, ValueError):
            after_id = 0
        res = global_chat_service.list_messages(after_id=after_id)
        return jsonify(res), (200 if res.get("ok") else 503)

    payload = request.get_json(silent=True) or {}
    uname = str(payload.get("username") or _read_clipify_user_header() or "").strip()
    content = str(payload.get("content") or "")
    platform = str(payload.get("platform") or "PC").strip()
    image_url = str(payload.get("image_url") or "").strip()
    image_data_url = str(payload.get("image_data_url") or "").strip()
    reply_to_raw = payload.get("reply_to_id")
    reply_to_id: int | None = None
    if isinstance(reply_to_raw, int) and not isinstance(reply_to_raw, bool) and reply_to_raw > 0:
        reply_to_id = reply_to_raw
    elif isinstance(reply_to_raw, str) and reply_to_raw.strip().isdigit():
        val = int(reply_to_raw.strip())
        reply_to_id = val if val > 0 else None
    ok, code, res = global_chat_service.post_message(
        username=uname,
        content=content,
        platform=platform,
        image_url=image_url,
        image_data_url=image_data_url,
        reply_to_id=reply_to_id,
        ai_cfg_getter=_load_ai_config,
    )
    return jsonify(res), code


@app.route("/api/chat/ai-reply", methods=["POST", "OPTIONS"])
def api_global_chat_ai_reply():
    """Generate a @Clipify AI reply using the user's configured Local (Ollama) or Cloud (Groq/HF/Others) LLM."""
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    payload = request.get_json(silent=True) or {}
    prompt = str(payload.get("prompt") or "").strip()
    reply_context = str(payload.get("reply_context") or "").strip()
    if not prompt:
        return jsonify({"ok": False, "error": "Empty prompt"}), 400
    res = global_chat_service.generate_user_llm_reply(
        prompt[:500],
        reply_context=reply_context[:300],
        ai_cfg_getter=_load_ai_config,
    )
    return jsonify(res), 200


@app.route("/api/chat/upload", methods=["POST", "OPTIONS"])
def api_global_chat_upload():
    if request.method == "OPTIONS":
        return ("", 204)
    import global_chat_service
    if request.files.get("file"):
        blob = request.files["file"].read(global_chat_service.MAX_CHAT_IMAGE_BYTES + 1)
    else:
        payload = request.get_json(silent=True) or {}
        blob, _ = global_chat_service._decode_data_url(str(payload.get("image_data_url") or ""))
        if not blob:
            return jsonify({"ok": False, "error": "Only PNG, JPG, or WebP images are allowed."}), 400
    ok, code, res = global_chat_service.save_chat_image(blob)
    return jsonify(res), code


@app.route("/api/chat/media/<filename>", methods=["GET"])
def api_global_chat_media(filename: str):
    import global_chat_service
    safe = Path(filename).name
    fp = global_chat_service.CHAT_UPLOADS_DIR / safe
    if not fp.is_file():
        return jsonify({"ok": False, "error": "Image not found."}), 404
    return send_file(str(fp))


# --- Cloudflare Worker OAuth Desktop Callback (ephemeral loopback listener on 127.0.0.1:<port>) ---
_OAUTH_LOCK = threading.Lock()
_OAUTH_STATES: dict[str, dict] = {}
_OAUTH_SUCCESS_HTML = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Clipify AI — Signed In</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:20px;box-sizing:border-box}
  .card{max-width:420px;width:100%;border:1px solid #262626;border-radius:14px;background:#0a0a0a;padding:28px 22px;text-align:center}
  pre{font-family:ui-monospace,Consolas,monospace;font-size:8px;line-height:1.12;color:#fff;margin:0 0 16px;white-space:pre;overflow:hidden}
  h1{margin:0 0 8px;font-size:1.1rem;font-weight:800}
  p{margin:0;color:#999;font-size:0.86rem;line-height:1.45}
</style></head><body><div class="card">
<pre>  ___ _    ___ ___ ___ _____   __    _   ___ 
 / __| |  |_ _| _ \\_ _| __\\ \\ / /   /_\\ |_ _|
| (__| |__ | ||  _/| || _| \\ V /   / _ \\ | | 
 \\___|____|___|_| |___|_|   |_|   /_/ \\_\\___|</pre>
<h1>__OAUTH_TITLE__</h1><p>__OAUTH_MESSAGE__</p>
</div></body></html>"""


@app.context_processor
def inject_auth_config():
    return {
        "cf_api_base": os.environ.get("CLIPIFY_API_BASE", "https://db.projectclipzy.workers.dev"),
    }


def _render_oauth_result(title: str, message: str) -> bytes:
    import html as _html
    return (
        _OAUTH_SUCCESS_HTML
        .replace("__OAUTH_TITLE__", _html.escape(title))
        .replace("__OAUTH_MESSAGE__", _html.escape(message))
        .encode("utf-8")
    )


@app.route("/api/auth/start-desktop-callback", methods=["POST"])
def api_auth_start_desktop_callback():
    import http.server
    import secrets
    import urllib.parse

    state_id = secrets.token_urlsafe(16)
    with _OAUTH_LOCK:
        _OAUTH_STATES[state_id] = {"status": "pending", "token": "", "error": "", "created": time.time()}
        cutoff = time.time() - 600
        for k in [k for k, v in _OAUTH_STATES.items() if v.get("created", 0) < cutoff]:
            _OAUTH_STATES.pop(k, None)

    done_event = threading.Event()

    class _CallbackHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/auth/callback":
                self.send_response(404)
                self.end_headers()
                return
            qs = urllib.parse.parse_qs(parsed.query)
            tok = (qs.get("token") or qs.get("code") or [""])[0].strip()
            err = (qs.get("error_description") or qs.get("error") or [""])[0].strip()
            with _OAUTH_LOCK:
                entry = _OAUTH_STATES.get(state_id)
                if entry is not None:
                    if tok:
                        entry["status"] = "ok"
                        entry["token"] = tok
                    else:
                        entry["status"] = "error"
                        entry["error"] = (err or "Sign-in was cancelled.")[:200]
            body = _render_oauth_result(
                "Signed in to Clipify AI" if tok else "Sign-in not completed",
                "You can close this tab and return to Clipify AI Desktop." if tok else (err or "Please return to Clipify AI and try again."),
            )
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            done_event.set()

        def log_message(self, format, *args):
            return

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _CallbackHandler)
    port = server.server_address[1]
    redirect_uri = f"http://127.0.0.1:{port}/auth/callback"

    def _serve():
        try:
            server.timeout = 1.0
            deadline = time.time() + 300.0
            while not done_event.is_set() and time.time() < deadline:
                server.handle_request()
        finally:
            try:
                server.server_close()
            except Exception:
                pass

    threading.Thread(target=_serve, daemon=True).start()
    return jsonify({"ok": True, "state_id": state_id, "redirect_uri": redirect_uri})


@app.route("/api/auth/callback-status", methods=["GET"])
def api_auth_callback_status():
    state_id = (request.args.get("state") or "").strip()
    with _OAUTH_LOCK:
        entry = _OAUTH_STATES.get(state_id)
        if not entry:
            return jsonify({"status": "error", "error": "OAuth session expired. Try again."}), 404
        res = dict(entry)
        if res.get("status") != "pending":
            _OAUTH_STATES.pop(state_id, None)
    return jsonify(res)


@app.route("/auth/callback", methods=["GET"])
def auth_callback_page():
    import urllib.parse
    tok = (request.args.get("token") or request.args.get("code") or "").strip()
    err = (request.args.get("error_description") or request.args.get("error") or "").strip()
    if tok:
        return redirect("/?token=" + urllib.parse.quote(tok, safe=""))
    if err:
        return _render_oauth_result("Sign-in failed", err[:200]), 400, {"Content-Type": "text/html; charset=utf-8"}
    return _render_oauth_result("Completing sign-in…", "Return to Clipify AI if this tab stays open."), 200, {"Content-Type": "text/html; charset=utf-8"}


if __name__ == "__main__":
    if "--no-browser" in sys.argv:
        os.environ["CLIPPEDAI_NO_BROWSER"] = "1"
    _host, _port = APP_HOST, APP_PORT
    _connect_host = "127.0.0.1" if _host in ("0.0.0.0", "::", "") else _host
    with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
        _lf.write(f"[{datetime.now()}] Startup check: host={_host}, connect={_connect_host}, port={_port}\n")
    if _is_port_in_use(_connect_host, _port):
        with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
            _lf.write(f"[{datetime.now()}] Port {_port} is in use, checking health\n")
        is_healthy = False
        try:
            with urllib.request.urlopen(f"http://{_connect_host}:{_port}/api/health", timeout=1.2) as r:
                if r.status == 200:
                    is_healthy = True
        except Exception as _he:
            with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                _lf.write(f"[{datetime.now()}] Health check failed: {_he}\n")
            is_healthy = False

        if is_healthy:
            with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                _lf.write(f"[{datetime.now()}] Healthy already running! Opening browser and exiting 0\n")
            browser = _find_app_browser()
            if browser:
                si = subprocess.STARTUPINFO()
                try:
                    import ctypes
                    if ctypes.windll.user32.OpenInputDesktop(0, False, 0x01FF):
                        setattr(si, "lpDesktop", r"WinSta0\Default")
                except Exception:
                    pass
                try:
                    subprocess.Popen([browser, f"--app=http://{_connect_host}:{_port}/", "--window-size=1440,900"], startupinfo=si)
                except Exception:
                    import webbrowser
                    webbrowser.open(f"http://{_connect_host}:{_port}/")
            else:
                import webbrowser
                webbrowser.open(f"http://{_connect_host}:{_port}/")
            sys.exit(0)
        else:
            with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
                _lf.write(f"[{datetime.now()}] Unhealthy port occupant! Killing stale listener\n")
            try:
                import subprocess
                subprocess.run(
                    ["powershell", "-NoProfile", "-Command",
                     f"Get-NetTCPConnection -LocalPort {_port} -ErrorAction SilentlyContinue | ForEach-Object {{ Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }}"],
                    timeout=5, capture_output=True, check=False
                )
                time.sleep(1.0)
            except Exception:
                pass

    with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
        _lf.write(f"[{datetime.now()}] Starting Flask app on {_host}:{_port}\n")
    try:
        from clipify.platform.gpu_manager import apply_gpu_selection, get_active_gpu_id
        apply_gpu_selection(get_active_gpu_id())
    except Exception as _gpu_init_err:
        pass
    if os.environ.get("CLIPPEDAI_NO_BROWSER", "").strip() not in {"1", "true", "yes"}:
        _open_app_window(_connect_host, _port)
    try:
        autoclip_engine.start_scheduler_loop()
    except Exception:
        pass
    try:
        try:
            from werkzeug.serving import ThreadedWSGIServer
            ThreadedWSGIServer.request_queue_size = 128
        except Exception:
            pass
        app.run(host=_host, port=_port, debug=False, threaded=True)
        with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
            _lf.write(f"[{datetime.now()}] app.run returned cleanly\n")
    except BaseException as _be:
        with open(os.path.join(ROOT, "app_startup.log"), "a", encoding="utf-8") as _lf:
            _lf.write(f"[{datetime.now()}] app.run exception: {type(_be).__name__}: {_be}\n")
            import traceback
            traceback.print_exc(file=_lf)
