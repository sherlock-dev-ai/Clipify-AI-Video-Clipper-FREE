"""
SQLite persistence layer for Clipify AI Auto Clipping.
Stores beta access state, settings, schedule, branding, jobs, generated clips, and seen sources.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional


DEFAULT_CONFIG: Dict[str, Any] = {
    "enabled": False,
    "mode": "videos",  # "videos" (Mode B) | "livestreams" (Mode A)
    "categories": ["Gaming", "GTA 5", "Podcasts"],
    "custom_categories": [],
    "custom_search": "",
    "language": "en",
    "region": "US",
    "min_views": 1000,
    "clips_per_video": 3,
    "max_clips_per_session": 10,
    "max_videos_per_session": 3,
    "split_screen": True,
    "split_screen_layout": "auto",  # "auto" | "gaming_facecam" | "podcast_split" | "gameplay_only"
    "review_before_publish": False,
    "publish_youtube": True,
    "publish_instagram": True,
    "publish_twitch": False,
    "publish_tiktok": True,
    "discover_youtube": True,
    "discover_twitch": True,
    "privacy": "public",
    "direct_links": {},
}

DEFAULT_RUNTIME: Dict[str, Any] = {
    "duration_minutes": 60,
    "active_until": "",
    "cooldown_until": "",
    "last_started_at": "",
    "purchased_minutes": 0,
    "expired": False,
}

DEFAULT_SCHEDULE: Dict[str, Any] = {
    "preset": "every_6_hours",  # "every_hour" | "every_3_hours" | "every_6_hours" | "every_12_hours" | "daily" | "custom"
    "start_date": "",
    "start_time": "09:00",
    "end_time": "23:00",
    "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    "timezone": "local",
    "last_run_at": "",
    "next_run_at": "",
}

DEFAULT_BRANDING: Dict[str, Any] = {
    "watermark_enabled": False,
    "watermark_path": "",
    "watermark_position": "top_right",  # "top_left" | "top_right" | "bottom_left" | "bottom_right" | "center"
    "watermark_size_pct": 14,
    "watermark_opacity": 0.85,
    "watermark_margin": 24,
    "text_enabled": False,
    "text_content": "@ClipifyAI",
    "text_font": "Arial",
    "text_size": 34,
    "text_color": "#FFFFFF",
    "text_outline_color": "#000000",
    "text_bg_enabled": True,
    "text_bg_opacity": 0.45,
    "text_position": "bottom_center",  # "top_center" | "middle_center" | "bottom_center" | "top_left" | "bottom_right"
    "text_opacity": 0.95,
    "text_animation": "fade",  # "none" | "fade" | "slide"
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class AutoClipStorage:
    """Thread-safe SQLite store for Auto Clipping state."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._lock:
            conn = self._connect()
            try:
                cur = conn.cursor()
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS beta_access (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        code_hash TEXT NOT NULL,
                        salt TEXT NOT NULL,
                        unlocked INTEGER NOT NULL DEFAULT 0,
                        unlocked_at TEXT,
                        revoked_at TEXT
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS settings (
                        key TEXT PRIMARY KEY,
                        value_json TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS jobs (
                        id TEXT PRIMARY KEY,
                        status TEXT NOT NULL,
                        phase TEXT NOT NULL,
                        mode TEXT NOT NULL,
                        source_url TEXT,
                        source_title TEXT,
                        source_channel TEXT,
                        source_platform TEXT,
                        categories_json TEXT,
                        clips_requested INTEGER NOT NULL DEFAULT 0,
                        clips_created INTEGER NOT NULL DEFAULT 0,
                        error TEXT,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL,
                        finished_at TEXT
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS clips (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        filename TEXT NOT NULL,
                        file_path TEXT NOT NULL,
                        title TEXT,
                        description TEXT,
                        tags_json TEXT,
                        duration_sec REAL DEFAULT 0,
                        source_url TEXT,
                        status TEXT NOT NULL DEFAULT 'ready',
                        youtube_status TEXT NOT NULL DEFAULT 'pending',
                        youtube_url TEXT,
                        youtube_error TEXT,
                        instagram_status TEXT NOT NULL DEFAULT 'pending',
                        instagram_url TEXT,
                        instagram_error TEXT,
                        tiktok_status TEXT NOT NULL DEFAULT 'pending',
                        tiktok_url TEXT,
                        tiktok_error TEXT,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    )
                    """
                )
                # Idempotent migration for existing databases missing TikTok columns
                existing_cols = {r[1] for r in cur.execute("PRAGMA table_info(clips)").fetchall()}
                for col_name, col_def in (
                    ("tiktok_status", "TEXT NOT NULL DEFAULT 'pending'"),
                    ("tiktok_url", "TEXT"),
                    ("tiktok_error", "TEXT"),
                ):
                    if col_name not in existing_cols:
                        cur.execute(f"ALTER TABLE clips ADD COLUMN {col_name} {col_def}")
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS seen_sources (
                        source_key TEXT PRIMARY KEY,
                        source_url TEXT NOT NULL,
                        title TEXT,
                        status TEXT NOT NULL,
                        reason TEXT,
                        seen_at TEXT NOT NULL
                    )
                    """
                )
                conn.commit()
            finally:
                conn.close()

    # --- Settings ---

    def _get_json_setting(self, key: str, defaults: Dict[str, Any]) -> Dict[str, Any]:
        merged = dict(defaults)
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute("SELECT value_json FROM settings WHERE key = ?", (key,)).fetchone()
                if row and row["value_json"]:
                    parsed = json.loads(row["value_json"])
                    if isinstance(parsed, dict):
                        merged.update(parsed)
            except Exception:
                pass
            finally:
                conn.close()
        return merged

    def _set_json_setting(self, key: str, value: Dict[str, Any]) -> Dict[str, Any]:
        now = utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    INSERT INTO settings (key, value_json, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
                    """,
                    (key, json.dumps(value), now),
                )
                conn.commit()
            finally:
                conn.close()
        return value

    def get_config(self) -> Dict[str, Any]:
        return self._get_json_setting("config", DEFAULT_CONFIG)

    def save_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        cur = self.get_config()
        for k, v in (updates or {}).items():
            if k in DEFAULT_CONFIG:
                cur[k] = v
        return self._set_json_setting("config", cur)

    def get_schedule(self) -> Dict[str, Any]:
        return self._get_json_setting("schedule", DEFAULT_SCHEDULE)

    def save_schedule(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        cur = self.get_schedule()
        for k, v in (updates or {}).items():
            if k in DEFAULT_SCHEDULE:
                cur[k] = v
        return self._set_json_setting("schedule", cur)

    def get_branding(self) -> Dict[str, Any]:
        return self._get_json_setting("branding", DEFAULT_BRANDING)

    def save_branding(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        cur = self.get_branding()
        for k, v in (updates or {}).items():
            if k in DEFAULT_BRANDING:
                cur[k] = v
        return self._set_json_setting("branding", cur)

    def get_runtime(self) -> Dict[str, Any]:
        return self._get_json_setting("runtime", DEFAULT_RUNTIME)

    def save_runtime(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        cur = self.get_runtime()
        for k, v in (updates or {}).items():
            if k in DEFAULT_RUNTIME:
                cur[k] = v
        return self._set_json_setting("runtime", cur)

    # --- Beta Access ---

    def get_beta_row(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute("SELECT * FROM beta_access WHERE id = 1").fetchone()
                return dict(row) if row else None
            finally:
                conn.close()

    def upsert_beta_hash(self, code_hash: str, salt: str) -> None:
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    INSERT INTO beta_access (id, code_hash, salt, unlocked)
                    VALUES (1, ?, ?, 0)
                    ON CONFLICT(id) DO UPDATE SET code_hash = excluded.code_hash, salt = excluded.salt
                    """,
                    (code_hash, salt),
                )
                conn.commit()
            finally:
                conn.close()

    def set_beta_unlocked(self, unlocked: bool) -> None:
        now = utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                if unlocked:
                    conn.execute(
                        "UPDATE beta_access SET unlocked = 1, unlocked_at = ? WHERE id = 1",
                        (now,),
                    )
                else:
                    conn.execute(
                        "UPDATE beta_access SET unlocked = 0, revoked_at = ? WHERE id = 1",
                        (now,),
                    )
                conn.commit()
            finally:
                conn.close()

    # --- Seen Sources ---

    def is_source_seen(self, source_key: str) -> bool:
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute("SELECT 1 FROM seen_sources WHERE source_key = ?", (source_key,)).fetchone()
                return row is not None
            finally:
                conn.close()

    def mark_source_seen(self, source_key: str, source_url: str, title: str, status: str, reason: str = "") -> None:
        now = utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    INSERT INTO seen_sources (source_key, source_url, title, status, reason, seen_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(source_key) DO UPDATE SET status = excluded.status, reason = excluded.reason, seen_at = excluded.seen_at
                    """,
                    (source_key, source_url, title, status, reason, now),
                )
                conn.commit()
            finally:
                conn.close()

    def list_seen_sources(self, limit: int = 40) -> List[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT * FROM seen_sources ORDER BY seen_at DESC LIMIT ?", (limit,)
                ).fetchall()
                return [dict(r) for r in rows]
            finally:
                conn.close()

    # --- Jobs ---

    def create_job(
        self,
        mode: str,
        categories: List[str],
        clips_requested: int,
        source_url: str = "",
        source_title: str = "",
        source_channel: str = "",
        source_platform: str = "youtube",
    ) -> Dict[str, Any]:
        job_id = f"ac_{uuid.uuid4().hex[:10]}"
        now = utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    INSERT INTO jobs (
                        id, status, phase, mode, source_url, source_title, source_channel,
                        source_platform, categories_json, clips_requested, clips_created,
                        error, created_at, updated_at
                    ) VALUES (?, 'running', 'DISCOVERING', ?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?)
                    """,
                    (
                        job_id,
                        mode,
                        source_url,
                        source_title,
                        source_channel,
                        source_platform,
                        json.dumps(categories),
                        int(clips_requested),
                        now,
                        now,
                    ),
                )
                conn.commit()
            finally:
                conn.close()
        return self.get_job(job_id) or {}

    def update_job(self, job_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
        if not fields:
            return self.get_job(job_id)
        fields["updated_at"] = utc_now_iso()
        cols = ", ".join(f"{k} = ?" for k in fields.keys())
        vals = list(fields.values()) + [job_id]
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(f"UPDATE jobs SET {cols} WHERE id = ?", vals)
                conn.commit()
            finally:
                conn.close()
        return self.get_job(job_id)

    def get_job(self, job_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
                if not row:
                    return None
                d = dict(row)
                d["categories"] = json.loads(d.pop("categories_json") or "[]")
                return d
            finally:
                conn.close()

    def list_jobs(self, limit: int = 25) -> List[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute("SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
                out = []
                for row in rows:
                    d = dict(row)
                    d["categories"] = json.loads(d.pop("categories_json") or "[]")
                    out.append(d)
                return out
            finally:
                conn.close()

    # --- Clips ---

    def create_clip(
        self,
        job_id: str,
        filename: str,
        file_path: str,
        title: str,
        description: str,
        tags: List[str],
        duration_sec: float,
        source_url: str,
        status: str = "ready",
        youtube_status: str = "pending",
        instagram_status: str = "pending",
        tiktok_status: str = "pending",
    ) -> Dict[str, Any]:
        clip_id = f"clip_{uuid.uuid4().hex[:10]}"
        now = utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    INSERT INTO clips (
                        id, job_id, filename, file_path, title, description, tags_json,
                        duration_sec, source_url, status, youtube_status, instagram_status, tiktok_status,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        clip_id,
                        job_id,
                        filename,
                        file_path,
                        title,
                        description,
                        json.dumps(tags),
                        float(duration_sec),
                        source_url,
                        status,
                        youtube_status,
                        instagram_status,
                        tiktok_status,
                        now,
                        now,
                    ),
                )
                conn.commit()
            finally:
                conn.close()
        return self.get_clip(clip_id) or {}

    def update_clip(self, clip_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
        if not fields:
            return self.get_clip(clip_id)
        fields["updated_at"] = utc_now_iso()
        cols = ", ".join(f"{k} = ?" for k in fields.keys())
        vals = list(fields.values()) + [clip_id]
        with self._lock:
            conn = self._connect()
            try:
                conn.execute(f"UPDATE clips SET {cols} WHERE id = ?", vals)
                conn.commit()
            finally:
                conn.close()
        return self.get_clip(clip_id)

    def get_clip(self, clip_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
                if not row:
                    return None
                d = dict(row)
                d["tags"] = json.loads(d.pop("tags_json") or "[]")
                return d
            finally:
                conn.close()

    def list_clips(self, limit: int = 50) -> List[Dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute("SELECT * FROM clips ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
                out = []
                for row in rows:
                    d = dict(row)
                    d["tags"] = json.loads(d.pop("tags_json") or "[]")
                    out.append(d)
                return out
            finally:
                conn.close()
