import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app as clipify_app
import highlight_engine
import sludge_service


def test_snap_window_boundaries_never_cuts_mid_sentence():
    segs = [
        {"start": 0.0, "end": 8.4, "text": "Intro hook right here."},
        {"start": 8.7, "end": 22.1, "text": "Then something crazy happened!"},
        {"start": 22.5, "end": 34.8, "text": "And everyone lost their minds."},
        {"start": 35.1, "end": 49.2, "text": "This part is wild wait for it."},
        {"start": 49.6, "end": 68.0, "text": "Finally the big payoff hits."},
    ]
    st, en, snapped = highlight_engine.snap_window_boundaries(
        10.2, 41.0, 90.0, 20.0, 60.0, [], segs
    )
    assert snapped is True
    # Must snap start close to segment start 8.7 and end close to segment end 34.8 or 49.2
    assert abs(st - 8.58) < 0.25
    assert abs(en - 34.95) < 0.25 or abs(en - 49.35) < 0.25
    assert 20.0 <= (en - st) <= 60.0


def test_snap_window_boundaries_uses_silences_without_transcript():
    silences = [(11.0, 12.0), (37.5, 38.4), (58.0, 59.0)]
    st, en, snapped = highlight_engine.snap_window_boundaries(
        10.5, 40.0, 90.0, 20.0, 60.0, silences, []
    )
    assert snapped is True
    assert 11.0 <= st <= 12.0
    assert 37.5 <= en <= 38.4


def test_find_best_highlights_variable_lengths_and_reasons(monkeypatch, tmp_path):
    dummy = tmp_path / "src.mp4"
    dummy.write_bytes(b"0")
    import numpy as np

    fake_segs = [
        {"start": float(i * 10), "end": float(i * 10 + 9.4), "text": "Wait what insane moment!" if i in (2, 7, 11) else "Just talking calmly here."}
        for i in range(16)
    ]
    monkeypatch.setattr(highlight_engine, "probe_duration", lambda p: 165.0)
    monkeypatch.setattr(highlight_engine, "find_silences", lambda p: [(19.5, 20.0), (49.5, 50.0), (79.5, 80.0)])
    monkeypatch.setattr(highlight_engine, "compute_audio_features", lambda p, d, bin_sec=1.0: (np.linspace(0.2, 1.0, 165), np.linspace(0.1, 0.9, 165)))
    monkeypatch.setattr(highlight_engine, "compute_scene_changes", lambda p, d, sample_fps=0.5: [22.0, 35.0, 74.0, 112.0])

    res = highlight_engine.find_best_highlights(
        dummy, count=3, min_dur=20.0, max_dur=60.0, mode="sludge",
        use_whisper=False, use_llm=False, segments=fake_segs,
    )
    clips = res["clips"]
    assert len(clips) == 3
    durs = [c["duration"] for c in clips]
    assert all(20.0 <= d <= 60.0 for d in durs)
    assert len({round(d) for d in durs}) >= 2  # variable lengths, not identical blind 60s
    assert all(c["score"] > 0 and c["reason"] for c in clips)
    assert all(c["snapped"] is True for c in clips)


def test_sludge_uses_highlight_engine_not_fixed_fractions(monkeypatch, tmp_path):
    called = {}
    import highlight_engine as he

    def fake_find(vpath, **kw):
        called.update(kw)
        return {
            "clips": [{"start": 12.0, "end": 41.5, "duration": 29.5, "score": 88.4, "reason": "Hook + energy", "snapped": True, "signals": {}}],
            "segments": [],
        }

    monkeypatch.setattr(he, "find_best_highlights", fake_find)
    clips, _ = sludge_service._pick_best_moments(tmp_path / "v.mp4", count=2, min_dur=20.0, max_dur=55.0)
    assert called["mode"] == "sludge"
    assert clips[0]["score"] == 88.4
    assert clips[0]["reason"] == "Hook + energy"


def test_highlights_api_and_health_disk_space():
    client = clipify_app.app.test_client()
    r = client.post(
        "/api/highlights/analyze",
        json={"video_path": "C:/Windows/System32/notepad.exe"},
        base_url="http://127.0.0.1:5000",
    )
    assert r.status_code == 400
    hr = client.get("/api/health?fast=1", base_url="http://127.0.0.1:5000")
    assert hr.status_code == 200
    hd = hr.get_json()
    assert hd["ok"] is True
    assert "disk_free_gb" in hd
