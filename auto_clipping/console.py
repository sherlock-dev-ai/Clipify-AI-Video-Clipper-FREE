"""
Thread-safe live console log ring buffer + SSE generator with automatic secret redaction.
"""

from __future__ import annotations

import json
import queue
import re
import threading
import time
from collections import deque
from datetime import datetime, timezone
from typing import Deque, Dict, Generator, Iterable, List, Optional


_SECRET_PATTERNS = (
    re.compile(r"(ya29\.[A-Za-z0-9\-_]+)"),
    re.compile(r"(EAA[A-Za-z0-9]{12,})"),
    re.compile(r"(Bearer\s+[A-Za-z0-9\-._~+/]+=*)", re.IGNORECASE),
    re.compile(r"(client_secret[\"'\s:=]+)[A-Za-z0-9\-_]+", re.IGNORECASE),
    re.compile(r"(refresh_token[\"'\s:=]+)[A-Za-z0-9\-_./]+", re.IGNORECASE),
    re.compile(r"(access_token[\"'\s:=]+)[A-Za-z0-9\-_./]+", re.IGNORECASE),
    re.compile(r"(CLIPIFY-BETA-[A-Za-z0-9\-]+)", re.IGNORECASE),
    re.compile(r"\b(B3TA2027)\b", re.IGNORECASE),
)


def scrub_secrets(text: str) -> str:
    """Redact OAuth tokens, secrets, and beta codes before storing or streaming logs."""
    out = str(text or "")
    for pat in _SECRET_PATTERNS:
        if pat.groups >= 1 and ("client_secret" in pat.pattern or "token" in pat.pattern):
            out = pat.sub(r"\1[REDACTED]", out)
        else:
            out = pat.sub("[REDACTED]", out)
    return out


class AutoClipConsole:
    """In-memory timestamped log buffer with SSE subscriber broadcast."""

    def __init__(self, max_lines: int = 800) -> None:
        self._lock = threading.Lock()
        self._seq = 0
        self._entries: Deque[Dict[str, str]] = deque(maxlen=max_lines)
        self._subscribers: List[queue.Queue] = []

    def log(self, level: str, phase: str, message: str) -> Dict[str, str]:
        safe_msg = scrub_secrets(message)
        lvl = str(level or "INFO").upper()
        ph = str(phase or "SYSTEM").upper()
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

        with self._lock:
            self._seq += 1
            entry = {
                "id": str(self._seq),
                "timestamp": ts,
                "level": lvl,
                "phase": ph,
                "message": safe_msg,
            }
            self._entries.append(entry)
            dead: List[queue.Queue] = []
            for q in self._subscribers:
                try:
                    q.put_nowait(entry)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                if q in self._subscribers:
                    self._subscribers.remove(q)
        return entry

    def info(self, phase: str, message: str) -> Dict[str, str]:
        return self.log("INFO", phase, message)

    def warn(self, phase: str, message: str) -> Dict[str, str]:
        return self.log("WARN", phase, message)

    def error(self, phase: str, message: str) -> Dict[str, str]:
        return self.log("ERROR", phase, message)

    def success(self, phase: str, message: str) -> Dict[str, str]:
        return self.log("SUCCESS", phase, message)

    def get_logs(self, limit: int = 300, level: Optional[str] = None) -> List[Dict[str, str]]:
        with self._lock:
            items = list(self._entries)
        if level and level.upper() != "ALL":
            lvl = level.upper()
            items = [x for x in items if x.get("level") == lvl]
        if limit > 0:
            items = items[-limit:]
        return items

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()

    def export_text(self) -> str:
        with self._lock:
            lines = [
                f"[{e['timestamp']}] [{e['level']}] [{e['phase']}] {e['message']}"
                for e in self._entries
            ]
        return "\n".join(lines)

    def stream(self, stop_event: Optional[threading.Event] = None) -> Generator[str, None, None]:
        """Yield Server-Sent Events (SSE) for real-time console updates."""
        q: queue.Queue = queue.Queue(maxsize=200)
        with self._lock:
            snapshot = list(self._entries)[-120:]
            self._subscribers.append(q)

        try:
            for item in snapshot:
                yield f"data: {json.dumps(item)}\n\n"
            while True:
                if stop_event and stop_event.is_set():
                    break
                try:
                    entry = q.get(timeout=15.0)
                    yield f"data: {json.dumps(entry)}\n\n"
                except queue.Empty:
                    yield ": heartbeat\n\n"
        finally:
            with self._lock:
                if q in self._subscribers:
                    self._subscribers.remove(q)
