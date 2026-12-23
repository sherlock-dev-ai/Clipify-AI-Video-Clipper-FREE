import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
import app as clipify_app
import stories_service


def test_clean_rejects_bad_output():
    with pytest.raises(ValueError):
        stories_service.clean({"scenes": "nope"})
    res = stories_service.clean({
        "mood": "calm",
        "cast": [{"id": "a", "name": "Ava", "kind": "ghost", "color": "#112233"}],
        "scenes": [
            {"text": "Hi", "place": "moon", "who": ["zz"], "action": "scare"},
            {"text": "Walked on", "place": "meadow", "who": ["a"], "action": "walk"},
            {"text": "Waved goodbye", "place": "meadow", "who": ["a"], "action": "ending"},
        ],
    })
    assert res["cast"][0]["kind"] == "blob"  # ghost forbidden outside horror
    assert res["scenes"][0]["place"] == "bedroom"
    assert res["scenes"][0]["who"] == ["a"]
    assert res["scenes"][0]["action"] == "zoom"  # scare downgraded outside horror


def test_stories_api_validation_and_ownership(tmp_path):
    client = clipify_app.app.test_client()
    r = client.post(
        "/api/stories",
        json={"idea": "a"},
        headers={"X-Clipify-User": "alice"},
        base_url="http://127.0.0.1:5000",
    )
    assert r.status_code == 422

    # Direct service test with persistent jobs.json + ownership check
    job_id, code, err = stories_service.submit_story_job(
        "A strange knock on the bedroom door",
        user_id="alice",
        provider="huggingface",
        hf_token="",
        root_dir=tmp_path,
    )
    assert code == 202 and err is None
    _, code_bob, _ = stories_service.get_story_job(job_id, user_id="bob", root_dir=tmp_path)
    assert code_bob == 403


def test_hf_provider_and_rate_limit(monkeypatch, tmp_path):
    class FakeResp:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "title": "The Glass Tap",
                                    "mood": "horror",
                                    "cast": [
                                        {"id": "maya", "name": "Maya", "kind": "human", "color": "#aa4455"}
                                    ],
                                    "scenes": [
                                        {"text": "Maya heard a tap on the window.", "place": "room", "who": ["maya"], "action": "knock", "beat": "setup"},
                                        {"text": "She stepped closer to the curtain.", "place": "room", "who": ["maya"], "action": "walk", "beat": "turn"},
                                        {"text": "Nothing stood on the ledge outside.", "place": "room", "who": ["maya"], "action": "zoom", "beat": "turn"},
                                        {"text": "The glass vibrated once more.", "place": "room", "who": ["maya"], "action": "knock", "beat": "turn"},
                                        {"text": "Maya locked the latch tightly.", "place": "room", "who": ["maya"], "action": "idle", "beat": "climax"},
                                        {"text": "By morning the tapping had stopped forever.", "place": "room", "who": ["maya"], "action": "idle", "beat": "ending"},
                                    ],
                                }
                            )
                        }
                    }
                ]
            }

    called = {}

    def fake_post(url, headers=None, json=None, timeout=None):
        called["url"] = url
        called["model"] = json["model"]
        return FakeResp()

    monkeypatch.setattr(stories_service.requests, "post", fake_post)
    scenes = stories_service.generate_story_scenes(
        "tapping on the window",
        provider="huggingface",
        hf_token="hf_test_token",
        hf_model="Qwen/Qwen2.5-72B-Instruct",
    )
    assert called["url"] == "https://router.huggingface.co/v1/chat/completions"
    assert called["model"] == "Qwen/Qwen2.5-72B-Instruct"
    assert len(scenes) == 6 and scenes[0]["action"] == "knock"


def test_atmosphere_auto_pick_and_cooldown(tmp_path):
    assert stories_service.resolve_atmosphere("auto", "a flying cow in the city") == "comedy"
    assert stories_service.resolve_atmosphere("auto", "a lonely robot on mars") == "adventure"
    assert stories_service.resolve_atmosphere("auto", "a quiet sunrise over the lake") == "calm"
    assert stories_service.resolve_atmosphere("auto", "a ghost knocked at 3am") == "horror"
    assert stories_service.resolve_atmosphere("auto", "sherlock solving a mystery clue") == "mystery"

    import time as _t
    jid1 = "existing_done_job"
    (tmp_path / "jobs.json").write_text(json.dumps({
        jid1: {
            "id": jid1,
            "user_id": "cooldown_user",
            "idea": "A peaceful morning walk",
            "status": "done",
            "created_at": _t.time(),
        }
    }), encoding="utf-8")

    _, c2, e2 = stories_service.submit_story_job(
        "Another morning walk",
        user_id="cooldown_user",
        provider="huggingface",
        hf_token="",
        is_vip=False,
        root_dir=tmp_path,
    )
    assert c2 == 429 and "VIP" in (e2 or "")
    jid3, c3, e3 = stories_service.submit_story_job(
        "VIP morning walk",
        user_id="cooldown_user",
        provider="huggingface",
        hf_token="",
        is_vip=True,
        root_dir=tmp_path,
    )
    assert c3 == 202 and e3 is None

    renamed, rc, _ = stories_service.rename_story_job(jid1, "cooldown_user", "Morning Walk Renamed", root_dir=tmp_path)
    assert rc == 200 and renamed["idea"] == "Morning Walk Renamed"
    ok_del, dc, _ = stories_service.delete_story_job(jid3, "cooldown_user", root_dir=tmp_path)
    assert ok_del and dc == 200


def test_vip_endpoints_and_top_cloud_models(tmp_path):
    client = clipify_app.app.test_client()
    r = client.get("/api/vip/status", base_url="http://127.0.0.1:5000")
    assert r.status_code == 200
    d = r.get_json()
    assert d["ok"] is True
    assert d["vip_active"] is False
    assert d["signed_in"] is False
    assert len(d["cloud_models"]) == 10
    assert "freelocalllm" not in json.dumps(d).lower()

    unauth = client.post("/api/vip/activate", json={"method": "code", "code": "ANYCODE"}, base_url="http://127.0.0.1:5000")
    assert unauth.status_code == 401

    bad = client.post(
        "/api/vip/activate",
        json={"method": "code", "code": "WRONGCODE", "username": "test_user_vip"},
        base_url="http://127.0.0.1:5000",
    )
    assert bad.status_code == 400

    # Verify 25 random codes generated and single-use per user
    conn = clipify_app._vip_db_conn()
    try:
        rows = conn.execute("SELECT code FROM vip_codes WHERE used_by = '' LIMIT 25").fetchall()
        all_cnt = conn.execute("SELECT COUNT(*) FROM vip_codes").fetchone()[0]
        assert all_cnt == 25
        sample_code = rows[0]["code"]
    finally:
        conn.close()

    ok1 = client.post(
        "/api/vip/activate",
        json={"method": "code", "code": sample_code, "username": "alice_vip_test"},
        base_url="http://127.0.0.1:5000",
    )
    assert ok1.status_code == 200 and ok1.get_json()["vip_active"] is True

    dup = client.post(
        "/api/vip/activate",
        json={"method": "code", "code": sample_code, "username": "bob_vip_test"},
        base_url="http://127.0.0.1:5000",
    )
    assert dup.status_code == 409

    bob_st = client.get("/api/vip/status?user=bob_vip_test", base_url="http://127.0.0.1:5000").get_json()
    assert bob_st["vip_active"] is False

    # Clean up test claim so the 25 codes remain fresh for the user
    conn = clipify_app._vip_db_conn()
    try:
        conn.execute("UPDATE vip_codes SET used_by = '', used_at = 0 WHERE code = ?", (sample_code,))
        conn.execute("DELETE FROM vip_accounts WHERE username IN ('alice_vip_test', 'bob_vip_test')")
        conn.commit()
    finally:
        conn.close()

