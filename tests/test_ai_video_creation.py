import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
import app as clipify_app
import ai_video_service


def test_no_fake_static_generator_present():
    ids = [m["id"] for m in ai_video_service.OFFLINE_MODELS]
    assert "local-cinematic-ffmpeg" not in ids
    assert not hasattr(ai_video_service, "_render_local_cinematic_clip")


def test_verified_registry_and_hardware_probe():
    c = clipify_app.app.test_client()
    r = c.get("/api/ai-video/models", base_url="http://127.0.0.1:5000")
    assert r.status_code == 200
    d = r.get_json()
    assert d["ok"] is True
    repos = {m["repo"] for m in d["models"]}
    assert "Wan-AI/Wan2.1-T2V-1.3B-Diffusers" in repos
    assert "Wan-AI/Wan2.2-TI2V-5B-Diffusers" in repos
    assert "Agnes-AI/Agnes-Video-2.0-MoE" in repos
    assert "Agnes-AI/Agnes-Video-H3-MoE" in repos
    assert "hardware" in d and "vram_gb" in d["hardware"]


def test_options_catalog_and_wan3_notice_and_9_16_warning():
    c = clipify_app.app.test_client()
    d = c.get("/api/ai-video/options", base_url="http://127.0.0.1:5000").get_json()
    assert "wan 3.0" in d["wan3_notice"].lower()
    assert "hosted/api-only" in d["wan3_notice"].lower()
    cloud_ids = [m["id"] for m in d["cloud_models"]]
    assert "agnes-video-2.5-flash" in cloud_ids
    ar916 = next(a for a in d["aspect_ratios"] if a["id"] == "9:16")
    assert "cloud" in ar916["warning"].lower() or "orientation" in ar916["warning"].lower()


def test_dpapi_hf_token_roundtrip_and_mask(tmp_path, monkeypatch):
    tok_file = tmp_path / "hf_token.dpapi"
    monkeypatch.setattr(ai_video_service, "TOKEN_STORE_DIR", tmp_path)
    monkeypatch.setattr(ai_video_service, "HF_TOKEN_FILE", tok_file)
    secret = "hf_testSecretToken12345678"
    ai_video_service.save_hf_token(secret)
    assert tok_file.is_file()
    raw = tok_file.read_bytes()
    assert secret.encode("utf-8") not in raw  # must be encrypted on Windows DPAPI
    assert ai_video_service.load_hf_token() == secret
    masked = ai_video_service.mask_token(secret)
    assert secret not in masked and "hf_t" in masked and "5678" in masked
    ai_video_service.remove_hf_token()
    assert not tok_file.is_file()


def test_offline_wan_honestly_refuses_when_no_cuda_or_missing_weights(tmp_path, monkeypatch):
    monkeypatch.setattr(
        ai_video_service,
        "detect_hardware",
        lambda: {
            "gpu_name": "NVIDIA RTX A3000 Laptop GPU",
            "vram_gb": 6.0,
            "torch_version": "2.8.0+cpu",
            "cuda_available": False,
            "diffusers_installed": False,
            "accelerate_installed": False,
        },
    )
    body, code = ai_video_service.create_job_from_payload(
        {"mode": "offline", "model_id": "wan2.1-t2v-1.3b", "prompt": "Waves crashing at dusk"},
        root=tmp_path,
        async_run=False,
    )
    assert code == 400 and body["ok"] is False
    assert "cuda" in body["error"].lower() or "cpu-only" in body["error"].lower()


def test_shot_list_planner_via_mock_ollama(monkeypatch):
    class FakeR:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "response": json.dumps({
                    "shots": [
                        {"shot": 1, "visual_prompt": "Wide rain-soaked alley at night", "camera_move": "slow dolly in", "duration_sec": 4, "chain_from_prev": False},
                        {"shot": 2, "visual_prompt": "Traveler turns toward flickering lamp", "camera_move": "pan left", "duration_sec": 4, "chain_from_prev": True},
                        {"shot": 3, "visual_prompt": "Close-up of raindrops on coat collar", "camera_move": "static closeup", "duration_sec": 3, "chain_from_prev": True},
                    ]
                })
            }

    monkeypatch.setattr(ai_video_service.requests, "post", lambda *a, **kw: FakeR())
    shots = ai_video_service.plan_shot_list("A traveler in a rainy alley", 3)
    assert len(shots) == 3
    assert shots[1]["chain_from_prev"] is True


def test_cloud_queue_full_429_and_secret_redaction(monkeypatch, tmp_path):
    class FakeResp:
        def __init__(self, status_code, body, ok):
            self.status_code = status_code
            self._body = body
            self.ok = ok
            self.headers = {"content-type": "application/json"}
            self.text = json.dumps(body)

        def json(self):
            return self._body

    def fake_post(url, headers=None, json=None, timeout=None):
        assert url.endswith("/videos")
        if "[Shot 2/2]" in json["prompt"]:
            return FakeResp(429, {"error": "video_queue_full"}, False)
        return FakeResp(200, {"id": "rem_1", "video_url": "https://cdn.example/shot1.mp4"}, True)

    monkeypatch.setattr(ai_video_service.requests, "post", fake_post)
    monkeypatch.setattr(ai_video_service.time, "sleep", lambda _s: None)
    secret_key = "sk-myprivatekey999999"
    body, code = ai_video_service.create_job_from_payload(
        {
            "mode": "cloud",
            "model_id": "agnes-video-2.5-flash",
            "prompt": "A quiet train station in heavy rain",
            "aspect_ratio": "9:16",
            "multishot": True,
            "shot_count": 2,
            "api_key": secret_key,
        },
        root=tmp_path,
        async_run=False,
    )
    assert code == 200 and body["job"]["status"] == "partial"
    assert secret_key not in (tmp_path / "jobs.json").read_text(encoding="utf-8")
    logs = "\n".join(l["msg"] for l in ai_video_service.get_job_logs(body["job"]["id"], root=tmp_path))
    assert "video_queue_full" in logs and secret_key not in logs


def test_model_manager_unknown_delete_404():
    c = clipify_app.app.test_client()
    assert c.delete("/api/ai-video/models/does-not-exist", base_url="http://127.0.0.1:5000").status_code == 404
    assert c.post("/api/ai-video/models/does-not-exist/download", base_url="http://127.0.0.1:5000").status_code == 404
