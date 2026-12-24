"""
Clipify AI Auto Clipping Worker & Scheduler Engine.
Executes real discovery, eligibility checks, yt-dlp download, FFmpeg split-screen + branding rendering,
metadata generation, and dual YouTube Shorts / Instagram Reels publishing.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .console import AutoClipConsole
from .storage import AutoClipStorage, utc_now_iso


DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

PRESET_INTERVAL_HOURS = {
    "every_hour": 1,
    "every_3_hours": 3,
    "every_6_hours": 6,
    "every_12_hours": 12,
    "daily": 24,
    "custom": 6,
}


def _find_ffmpeg() -> str:
    for cand in (
        shutil.which("ffmpeg"),
        r"Z:\CLIPPOO\ffmpeg\bin\ffmpeg.exe",
        r"C:\ffmpeg\bin\ffmpeg.exe",
    ):
        if cand and Path(cand).exists():
            return str(cand)
    return "ffmpeg"


def _find_ffprobe() -> str:
    for cand in (
        shutil.which("ffprobe"),
        r"Z:\CLIPPOO\ffmpeg\bin\ffprobe.exe",
        r"C:\ffmpeg\bin\ffprobe.exe",
    ):
        if cand and Path(cand).exists():
            return str(cand)
    return "ffprobe"


def _escape_drawtext(text: str) -> str:
    return (
        str(text or "")
        .replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
    )


def _hex_to_ffmpeg_color(hex_str: str, opacity: float = 1.0) -> str:
    s = str(hex_str or "#FFFFFF").strip().lstrip("#")
    if len(s) != 6 or not re.fullmatch(r"[0-9A-Fa-f]{6}", s):
        s = "FFFFFF"
    op = max(0.05, min(1.0, float(opacity)))
    return f"0x{s}@{op:.2f}"


class AutoClipEngine:
    """Background worker + persistent scheduler for Auto Clipping."""

    def __init__(
        self,
        storage: AutoClipStorage,
        console: AutoClipConsole,
        output_root: Path,
        beta_unlocked_fn: Any,
    ) -> None:
        self.storage = storage
        self.console = console
        self.output_root = Path(output_root)
        self.output_root.mkdir(parents=True, exist_ok=True)
        self._is_beta_unlocked = beta_unlocked_fn

        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._pause_event = threading.Event()
        self._manual_trigger_event = threading.Event()

        self._scheduler_thread: Optional[threading.Thread] = None
        self._worker_thread: Optional[threading.Thread] = None

        self._phase: str = "IDLE"
        self._active_job_id: Optional[str] = None
        self._last_error: str = ""

    def start_scheduler_loop(self) -> None:
        """Start the lightweight background scheduler daemon."""
        if self._scheduler_thread and self._scheduler_thread.is_alive():
            return
        self._stop_event.clear()
        self._scheduler_thread = threading.Thread(
            target=self._scheduler_loop,
            name="AutoClipScheduler",
            daemon=True,
        )
        self._scheduler_thread.start()
        self._recompute_next_run()

    def _recompute_next_run(self) -> str:
        sched = self.storage.get_schedule()
        now = datetime.now()
        hours = PRESET_INTERVAL_HOURS.get(sched.get("preset", "every_6_hours"), 6)
        last_raw = sched.get("last_run_at") or ""
        if last_raw:
            try:
                last_dt = datetime.fromisoformat(last_raw.replace("Z", "+00:00")).astimezone().replace(tzinfo=None)
                candidate = last_dt + timedelta(hours=hours)
            except Exception:
                candidate = now + timedelta(minutes=1)
        else:
            candidate = now + timedelta(hours=hours)

        if candidate < now:
            candidate = now + timedelta(minutes=1)
        iso = candidate.astimezone(timezone.utc).isoformat()
        self.storage.save_schedule({"next_run_at": iso})
        return iso

    def _is_within_schedule_window(self, sched: Dict[str, Any]) -> bool:
        now = datetime.now()
        days = sched.get("days") or DAY_NAMES
        if DAY_NAMES[now.weekday()] not in days:
            return False

        start_date = (sched.get("start_date") or "").strip()
        if start_date:
            try:
                sd = datetime.strptime(start_date, "%Y-%m-%d").date()
                if now.date() < sd:
                    return False
            except ValueError:
                pass

        start_t = (sched.get("start_time") or "00:00").strip()
        end_t = (sched.get("end_time") or "23:59").strip()
        try:
            sh, sm = [int(x) for x in start_t.split(":")[:2]]
            eh, em = [int(x) for x in end_t.split(":")[:2]]
            now_m = now.hour * 60 + now.minute
            start_m = sh * 60 + sm
            end_m = eh * 60 + em
            if start_m <= end_m:
                return start_m <= now_m <= end_m
            return now_m >= start_m or now_m <= end_m
        except Exception:
            return True

    def _scheduler_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                cfg = self.storage.get_config()
                if (
                    cfg.get("enabled")
                    and self._is_beta_unlocked()
                    and not self.is_worker_running()
                ):
                    sched = self.storage.get_schedule()
                    next_raw = sched.get("next_run_at") or ""
                    due = False
                    if not next_raw:
                        due = True
                    else:
                        try:
                            next_dt = datetime.fromisoformat(next_raw.replace("Z", "+00:00"))
                            if datetime.now(timezone.utc) >= next_dt:
                                due = True
                        except Exception:
                            due = True

                    if due and self._is_within_schedule_window(sched):
                        self.console.info("SCHEDULER", "Scheduled window reached. Starting Auto Clipping run.")
                        self.start_manual_run()
            except Exception as exc:
                self.console.warn("SCHEDULER", f"Scheduler tick warning: {exc}")
            self._stop_event.wait(15.0)

    def is_worker_running(self) -> bool:
        return bool(self._worker_thread and self._worker_thread.is_alive())

    def get_state(self) -> Dict[str, Any]:
        from tools.mcp_publish import list_social_accounts

        cfg = self.storage.get_config()
        sched = self.storage.get_schedule()
        branding = self.storage.get_branding()
        accounts = list_social_accounts()

        worker_alive = self.is_worker_running()
        phase = self._phase if worker_alive else ("PAUSED" if self._pause_event.is_set() else ("MONITORING" if cfg.get("enabled") else "STOPPED"))

        direct_links = cfg.get("direct_links") if isinstance(cfg.get("direct_links"), dict) else {}
        merged_accounts: Dict[str, Dict[str, Any]] = {}
        for plat_key in ("youtube", "instagram", "twitch", "tiktok"):
            base_acc = dict(accounts.get(plat_key, {"connected": False}) or {})
            dl = direct_links.get(plat_key) if isinstance(direct_links.get(plat_key), dict) else None
            if dl and dl.get("connected") and not base_acc.get("connected"):
                base_acc["connected"] = True
                base_acc["configured"] = True
                base_acc["direct_linked"] = True
                base_acc["link_mode"] = "direct"
                base_acc["account_name"] = dl.get("account_name") or base_acc.get("account_name") or plat_key.title()
                base_acc["display_name"] = base_acc["account_name"]
                base_acc["profile_url"] = dl.get("profile_url") or ""
            merged_accounts[plat_key] = base_acc

        return {
            "ok": True,
            "running": worker_alive,
            "enabled": bool(cfg.get("enabled")),
            "phase": phase,
            "active_job_id": self._active_job_id if worker_alive else None,
            "last_error": self._last_error,
            "next_run_at": sched.get("next_run_at") or "",
            "config": cfg,
            "schedule": sched,
            "branding": branding,
            "accounts": merged_accounts,
        }

    def start_manual_run(self, categories_override: Optional[List[str]] = None) -> Dict[str, Any]:
        if not self._is_beta_unlocked():
            return {"ok": False, "error": "Beta access is locked."}
        with self._lock:
            if self.is_worker_running():
                return {"ok": False, "error": "An Auto Clipping job is already running."}
            self._pause_event.clear()
            self._stop_event.clear()
            self._last_error = ""
            self._worker_thread = threading.Thread(
                target=self._run_session,
                args=(categories_override,),
                name="AutoClipWorker",
                daemon=True,
            )
            self._worker_thread.start()
        return {"ok": True, "running": True, "phase": "DISCOVERING"}

    def pause(self) -> Dict[str, Any]:
        self._pause_event.set()
        if self.is_worker_running():
            self._phase = "PAUSED"
        self.console.warn("WORKER", "Auto Clipping paused by user.")
        return {"ok": True, "phase": self._phase}

    def resume(self) -> Dict[str, Any]:
        self._pause_event.clear()
        if self.is_worker_running():
            self._phase = "MONITORING"
            self.console.info("WORKER", "Auto Clipping resumed by user.")
            return {"ok": True, "phase": self._phase}
        return self.start_manual_run()

    def stop(self) -> Dict[str, Any]:
        self.storage.save_config({"enabled": False})
        self._stop_event.set()
        self._pause_event.clear()
        if self._active_job_id and self.is_worker_running():
            self.storage.update_job(self._active_job_id, status="stopped", phase="STOPPED", finished_at=utc_now_iso())
        self._phase = "STOPPED"
        self.console.warn("WORKER", "Auto Clipping stop requested.")
        return {"ok": True, "running": self.is_worker_running(), "phase": "STOPPED"}

    def _wait_if_paused(self) -> bool:
        while self._pause_event.is_set() and not self._stop_event.is_set():
            self._phase = "PAUSED"
            time.sleep(0.5)
        return not self._stop_event.is_set()

    # --- Pipeline Execution ---

    def _discover_candidates(self, cfg: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], str]:
        from trending_service import get_youtube_trending, get_twitch_trending

        cats = cfg.get("categories") or ["Gaming"]
        custom_q = (cfg.get("custom_search") or "").strip()
        if "All categories" in cats and not custom_q:
            query = ""
        elif custom_q:
            query = custom_q
        else:
            query = cats[0] if cats else "Gaming"

        region = (cfg.get("region") or "US").upper()
        lang = (cfg.get("language") or "en").lower()
        min_views = int(cfg.get("min_views") or 0)
        mode = cfg.get("mode", "videos")

        candidates: List[Dict[str, Any]] = []
        errs: List[str] = []

        if cfg.get("discover_youtube", True):
            data_yt = get_youtube_trending(
                query=query,
                force_refresh=True,
                categories=cats,
                region=region,
                language=lang,
                min_views=min_views,
                page=1,
            )
            if data_yt.get("error"):
                errs.append(data_yt["error"])
            if mode == "livestreams":
                candidates.extend(list(data_yt.get("live_streams") or []))
            else:
                candidates.extend(list(data_yt.get("gameplay_videos") or []))

        if mode == "livestreams" and cfg.get("discover_twitch", True):
            data_tw = get_twitch_trending(query=query, force_refresh=True, language=lang, page=1)
            if data_tw.get("error"):
                errs.append(data_tw["error"])
            for s in (data_tw.get("live_streams") or []):
                s.setdefault("platform", "twitch")
                candidates.append(s)

        return candidates, "; ".join(errs)

    def _check_source_eligibility(self, candidate: Dict[str, Any], mode: str) -> Tuple[bool, str]:
        url = (candidate.get("url") or "").strip()
        if not url or not url.startswith("http"):
            return False, "Missing or invalid source URL"
        key = candidate.get("id") or url
        if self.storage.is_source_seen(key):
            return False, "Already processed or skipped in a previous run"
        if mode == "livestreams":
            if not candidate.get("is_live"):
                return False, "Candidate is not an active livestream"
        return True, "Eligible public source via yt-dlp ingestion"

    def _download_source_video(self, url: str, dest_dir: Path, is_live: bool) -> Optional[Path]:
        import yt_dlp

        dest_dir.mkdir(parents=True, exist_ok=True)
        out_tmpl = str(dest_dir / "source.%(ext)s")
        ydl_opts: Dict[str, Any] = {
            "outtmpl": out_tmpl,
            "format": "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best",
            "merge_output_format": "mp4",
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
        }
        if is_live:
            ydl_opts["download_ranges"] = yt_dlp.utils.download_range_func(None, [(0, 45)])

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([url])
        except Exception as exc:
            self.console.warn("DOWNLOAD", f"Primary format failed ({exc}); retrying compatibility format.")
            ydl_opts["format"] = "best[ext=mp4]/best"
            try:
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    ydl.download([url])
            except Exception as exc2:
                self.console.error("DOWNLOAD", f"Download failed for {url}: {exc2}")
                return None

        for p in sorted(dest_dir.glob("source.*")):
            if p.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov") and p.stat().st_size > 10_000:
                return p
        return None

    def _probe_video(self, video_path: Path) -> Tuple[float, int, int]:
        ffprobe = _find_ffprobe()
        cmd = [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(video_path),
        ]
        try:
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
            info = json.loads(res.stdout or "{}")
            dur = float((info.get("format") or {}).get("duration") or 30.0)
            streams = info.get("streams") or [{}]
            w = int(streams[0].get("width") or 1280)
            h = int(streams[0].get("height") or 720)
            return max(5.0, dur), w, h
        except Exception:
            return 30.0, 1280, 720

    def _select_moment_windows(self, duration: float, count: int) -> List[Tuple[float, float]]:
        clip_len = min(28.0, max(8.0, duration / max(1, count)))
        if duration <= clip_len + 1.0:
            return [(0.0, min(duration, clip_len))]
        usable = max(1.0, duration - clip_len)
        windows: List[Tuple[float, float]] = []
        for idx in range(count):
            frac = (idx + 0.5) / max(1, count)
            start = max(0.0, min(usable, frac * usable))
            end = min(duration, start + clip_len)
            windows.append((round(start, 2), round(end, 2)))
        return windows

    def _render_clip(
        self,
        source_path: Path,
        out_path: Path,
        start_sec: float,
        end_sec: float,
        cfg: Dict[str, Any],
        branding: Dict[str, Any],
    ) -> bool:
        ffmpeg = _find_ffmpeg()
        dur = max(4.0, end_sec - start_sec)

        split_on = bool(cfg.get("split_screen", True))
        layout = cfg.get("split_screen_layout", "auto")

        inputs: List[str] = [ffmpeg, "-y", "-ss", f"{start_sec:.2f}", "-t", f"{dur:.2f}", "-i", str(source_path)]
        use_wm = bool(branding.get("watermark_enabled")) and bool(branding.get("watermark_path")) and Path(branding.get("watermark_path")).exists()
        if use_wm:
            inputs.extend(["-i", str(branding["watermark_path"])])

        filter_parts: List[str] = []
        if split_on and layout != "gameplay_only":
            if layout == "podcast_split":
                filter_parts.append(
                    "[0:v]split=2[left_raw][right_raw];"
                    "[left_raw]crop=iw/2:ih:0:0,scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[top_v];"
                    "[right_raw]crop=iw/2:ih:iw/2:0,scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[bot_v];"
                    "[top_v][bot_v]vstack=inputs=2[base_v]"
                )
            else:
                # Gaming facecam / auto: top facecam/reaction crop + bottom gameplay crop
                filter_parts.append(
                    "[0:v]split=2[cam_raw][game_raw];"
                    "[cam_raw]crop=iw*0.38:ih*0.42:iw*0.60:ih*0.04,scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[top_v];"
                    "[game_raw]scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[bot_v];"
                    "[top_v][bot_v]vstack=inputs=2[base_v]"
                )
        else:
            filter_parts.append(
                "[0:v]scale=-2:1920,crop=1080:1920[base_v]"
            )

        cur_label = "base_v"

        if use_wm:
            size_pct = max(5, min(40, int(branding.get("watermark_size_pct", 14))))
            wm_w = max(48, int(1080 * size_pct / 100.0))
            wm_op = max(0.05, min(1.0, float(branding.get("watermark_opacity", 0.85))))
            margin = max(0, min(120, int(branding.get("watermark_margin", 24))))
            pos = branding.get("watermark_position", "top_right")
            pos_expr = {
                "top_left": f"{margin}:{margin}",
                "top_right": f"W-w-{margin}:{margin}",
                "bottom_left": f"{margin}:H-h-{margin}",
                "bottom_right": f"W-w-{margin}:H-h-{margin}",
                "center": "(W-w)/2:(H-h)/2",
            }.get(pos, f"W-w-{margin}:{margin}")

            filter_parts.append(
                f"[1:v]format=rgba,scale={wm_w}:-1,colorchannelmixer=aa={wm_op:.2f}[wm_scaled];"
                f"[{cur_label}][wm_scaled]overlay={pos_expr}[wm_v]"
            )
            cur_label = "wm_v"

        if branding.get("text_enabled") and (branding.get("text_content") or "").strip():
            txt = _escape_drawtext(branding.get("text_content", ""))
            font_size = max(14, min(96, int(branding.get("text_size", 34))))
            txt_color = _hex_to_ffmpeg_color(branding.get("text_color", "#FFFFFF"), float(branding.get("text_opacity", 0.95)))
            outline_color = _hex_to_ffmpeg_color(branding.get("text_outline_color", "#000000"), float(branding.get("text_opacity", 0.95)))
            tpos = branding.get("text_position", "bottom_center")
            xy_map = {
                "top_center": ("(w-text_w)/2", "72"),
                "middle_center": ("(w-text_w)/2", "(h-text_h)/2"),
                "bottom_center": ("(w-text_w)/2", "h-text_h-140"),
                "top_left": ("36", "72"),
                "bottom_right": ("w-text_w-36", "h-text_h-140"),
            }
            x_expr, y_expr = xy_map.get(tpos, ("(w-text_w)/2", "h-text_h-140"))
            box_part = ""
            if branding.get("text_bg_enabled", True):
                bg_op = max(0.05, min(1.0, float(branding.get("text_bg_opacity", 0.45))))
                box_part = f":box=1:boxcolor=black@{bg_op:.2f}:boxborderw=14"
            font_part = ":font='Arial'"
            if Path(r"C:\Windows\Fonts\arial.ttf").exists():
                font_part = ":fontfile='C\\:/Windows/Fonts/arial.ttf'"

            anim = branding.get("text_animation", "fade")
            alpha_part = ""
            if anim == "fade":
                alpha_part = ":alpha='if(lt(t,0.4),t/0.4,1)'"

            filter_parts.append(
                f"[{cur_label}]drawtext=text='{txt}'{font_part}:fontsize={font_size}:fontcolor={txt_color}"
                f":borderw=2:bordercolor={outline_color}{box_part}:x={x_expr}:y={y_expr}{alpha_part}[txt_v]"
            )
            cur_label = "txt_v"

        filter_complex = ";".join(filter_parts)
        cmd = inputs + [
            "-filter_complex",
            filter_complex,
            "-map",
            f"[{cur_label}]",
            "-map",
            "0:a?",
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
            "-b:a",
            "128k",
            "-movflags",
            "+faststart",
            str(out_path),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if res.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 5000:
            self.console.error("RENDER", f"FFmpeg render failed: {(res.stderr or '')[-300:]}")
            return False
        return True

    def _generate_clip_metadata(self, source_title: str, channel: str, clip_idx: int) -> Tuple[str, str, List[str]]:
        clean_src = re.sub(r"\s+", " ", str(source_title or "Highlight")).strip()
        title = f"{clean_src[:72]} — Part {clip_idx + 1}" if clean_src else f"Highlight Clip #{clip_idx + 1}"
        tags = ["#Shorts", "#Reels", "#ClipifyAI", "#Trending"]
        if channel:
            ch_tag = re.sub(r"[^A-Za-z0-9]", "", channel)
            if ch_tag:
                tags.append(f"#{ch_tag[:20]}")
        desc = f"{title}\nCreator: {channel or 'Featured'}\n\n{' '.join(tags)}"
        return title[:95], desc, tags

    def _publish_clip(self, clip: Dict[str, Any], cfg: Dict[str, Any], target_platform: Optional[str] = None) -> Dict[str, Any]:
        from tools.mcp_publish import publish_youtube_short, publish_instagram_reel

        clip_id = clip["id"]
        video_path = clip["file_path"]
        title = clip.get("title") or "Clipify Highlight"
        desc = clip.get("description") or ""
        tags = [t.lstrip("#") for t in (clip.get("tags") or ["Shorts"])]
        privacy = cfg.get("privacy", "public")

        do_yt = (target_platform in (None, "youtube")) and bool(cfg.get("publish_youtube", True)) and clip.get("youtube_status") != "published"
        do_ig = (target_platform in (None, "instagram")) and bool(cfg.get("publish_instagram", True)) and clip.get("instagram_status") != "published"

        if do_yt:
            self.console.info("PUBLISH", f"Uploading {clip['filename']} to YouTube Shorts...")
            res_yt = publish_youtube_short(video_path=video_path, title=title, description=desc, tags=tags, privacy=privacy)
            if res_yt.get("ok") and res_yt.get("status") == "published":
                self.storage.update_clip(
                    clip_id,
                    youtube_status="published",
                    youtube_url=res_yt.get("url") or "",
                    youtube_error="",
                )
                self.console.success("PUBLISH", f"YouTube Shorts published: {res_yt.get('url')}")
            else:
                err = res_yt.get("error") or "YouTube upload failed"
                self.storage.update_clip(clip_id, youtube_status="failed", youtube_error=err)
                self.console.error("PUBLISH", f"YouTube publish failed for {clip['filename']}: {err}")

        if do_ig:
            self.console.info("PUBLISH", f"Uploading {clip['filename']} to Instagram Reels...")
            res_ig = publish_instagram_reel(video_path=video_path, caption=desc or title)
            if res_ig.get("ok") and res_ig.get("status") == "published":
                self.storage.update_clip(
                    clip_id,
                    instagram_status="published",
                    instagram_url=res_ig.get("url") or "",
                    instagram_error="",
                )
                self.console.success("PUBLISH", f"Instagram Reels published: {res_ig.get('url')}")
            else:
                err = res_ig.get("error") or "Instagram upload failed"
                self.storage.update_clip(clip_id, instagram_status="failed", instagram_error=err)
                self.console.error("PUBLISH", f"Instagram publish failed for {clip['filename']}: {err}")

        updated = self.storage.get_clip(clip_id) or clip
        if updated.get("youtube_status") == "published" or updated.get("instagram_status") == "published":
            self.storage.update_clip(clip_id, status="published")
        return self.storage.get_clip(clip_id) or updated

    def retry_clip_platform(self, clip_id: str, platform: Optional[str] = None) -> Dict[str, Any]:
        clip = self.storage.get_clip(clip_id)
        if not clip:
            return {"ok": False, "error": "Clip not found."}
        cfg = self.storage.get_config()
        updated = self._publish_clip(clip, cfg, target_platform=platform)
        return {"ok": True, "clip": updated}

    def approve_and_publish_clip(self, clip_id: str) -> Dict[str, Any]:
        clip = self.storage.get_clip(clip_id)
        if not clip:
            return {"ok": False, "error": "Clip not found."}
        cfg = self.storage.get_config()
        updated = self._publish_clip(clip, cfg, target_platform=None)
        return {"ok": True, "clip": updated}

    def _run_session(self, categories_override: Optional[List[str]] = None) -> None:
        cfg = self.storage.get_config()
        if categories_override:
            cfg["categories"] = categories_override
        branding = self.storage.get_branding()
        mode = cfg.get("mode", "videos")
        cats = cfg.get("categories") or ["Gaming"]
        clips_per_video = max(1, min(15, int(cfg.get("clips_per_video", 3))))
        max_clips_session = max(1, min(50, int(cfg.get("max_clips_per_session", 10))))
        max_videos_session = max(1, min(10, int(cfg.get("max_videos_per_session", 3))))

        job = self.storage.create_job(mode=mode, categories=cats, clips_requested=clips_per_video)
        job_id = job["id"]
        self._active_job_id = job_id

        try:
            self._phase = "DISCOVERING"
            self.console.info("DISCOVERY", f"Starting Auto Clipping job {job_id} ({mode}) for categories: {', '.join(cats)}")
            candidates, disc_err = self._discover_candidates(cfg)
            if disc_err:
                self.console.warn("DISCOVERY", f"Discovery warning: {disc_err}")
            if not candidates:
                msg = disc_err or "No live trending candidates found matching filters."
                self._phase = "FAILED"
                self._last_error = msg
                self.storage.update_job(job_id, status="failed", phase="FAILED", error=msg, finished_at=utc_now_iso())
                self.console.error("DISCOVERY", msg)
                return

            total_clips_created = 0
            videos_processed = 0

            for cand in candidates:
                if self._stop_event.is_set():
                    break
                if not self._wait_if_paused():
                    break
                if videos_processed >= max_videos_session or total_clips_created >= max_clips_session:
                    break

                eligible, reason = self._check_source_eligibility(cand, mode)
                cand_key = cand.get("id") or cand.get("url") or uuid.uuid4().hex
                cand_url = cand.get("url") or ""
                cand_title = cand.get("title") or "Untitled"

                if not eligible:
                    self.console.info("ELIGIBILITY", f"Skipped '{cand_title}': {reason}")
                    self.storage.mark_source_seen(cand_key, cand_url, cand_title, "skipped", reason)
                    continue

                videos_processed += 1
                self.storage.update_job(
                    job_id,
                    phase="CLIPPING",
                    source_url=cand_url,
                    source_title=cand_title,
                    source_channel=cand.get("channel") or "",
                    source_platform="youtube",
                )
                self._phase = "CLIPPING"
                self.console.info("DOWNLOAD", f"Ingesting eligible candidate: {cand_title} ({cand_url})")

                job_dir = self.output_root / job_id
                src_file = self._download_source_video(cand_url, job_dir / "source", is_live=(mode == "livestreams"))
                if not src_file:
                    self.storage.mark_source_seen(cand_key, cand_url, cand_title, "failed", "Download unavailable or blocked")
                    continue

                dur, _, _ = self._probe_video(src_file)
                remaining_budget = max_clips_session - total_clips_created
                target_count = min(clips_per_video, remaining_budget)
                windows = self._select_moment_windows(dur, target_count)

                out_dir = job_dir / "output"
                out_dir.mkdir(parents=True, exist_ok=True)
                self._phase = "RENDERING"
                self.storage.update_job(job_id, phase="RENDERING")

                for idx, (st, en) in enumerate(windows):
                    if self._stop_event.is_set() or not self._wait_if_paused():
                        break
                    clip_filename = f"{job_id}_v{videos_processed}_clip_{idx + 1:02d}.mp4"
                    clip_path = out_dir / clip_filename
                    self.console.info("RENDER", f"Rendering {clip_filename} ({st:.1f}s - {en:.1f}s)...")
                    ok_render = self._render_clip(src_file, clip_path, st, en, cfg, branding)
                    if not ok_render:
                        continue

                    total_clips_created += 1
                    title, desc, tags = self._generate_clip_metadata(cand_title, cand.get("channel") or "", idx)
                    sidecar = {
                        "title": title,
                        "description": desc,
                        "tags": tags,
                        "source_url": cand_url,
                        "duration": round(en - st, 2),
                    }
                    clip_path.with_suffix(".json").write_text(json.dumps(sidecar, indent=2), encoding="utf-8")

                    clip_rec = self.storage.create_clip(
                        job_id=job_id,
                        filename=clip_filename,
                        file_path=str(clip_path),
                        title=title,
                        description=desc,
                        tags=tags,
                        duration_sec=round(en - st, 2),
                        source_url=cand_url,
                        status="pending_review" if cfg.get("review_before_publish") else "ready",
                    )
                    self.storage.update_job(job_id, clips_created=total_clips_created)
                    self.console.success("RENDER", f"Exported {clip_filename} ({clip_path.stat().st_size // 1024} KB)")

                    if not cfg.get("review_before_publish"):
                        self._phase = "PUBLISHING"
                        self.storage.update_job(job_id, phase="PUBLISHING")
                        self._publish_clip(clip_rec, cfg)

                self.storage.mark_source_seen(cand_key, cand_url, cand_title, "processed", "Completed")

            self.storage.save_schedule({"last_run_at": utc_now_iso()})
            self._recompute_next_run()

            if self._stop_event.is_set():
                self._phase = "STOPPED"
                self.storage.update_job(job_id, status="stopped", phase="STOPPED", finished_at=utc_now_iso())
            else:
                self._phase = "MONITORING" if cfg.get("enabled") else "IDLE"
                self.storage.update_job(job_id, status="completed", phase="COMPLETED", finished_at=utc_now_iso())
                self.console.success("WORKER", f"Job {job_id} finished: {total_clips_created} clip(s) exported.")
        except Exception as exc:
            self._phase = "FAILED"
            self._last_error = str(exc)
            self.storage.update_job(job_id, status="failed", phase="FAILED", error=str(exc), finished_at=utc_now_iso())
            self.console.error("WORKER", f"Auto Clipping job {job_id} failed: {exc}")
        finally:
            self._active_job_id = None
