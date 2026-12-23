"""Comprehensive v7.0.0 release verification tests covering W1–W6."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
import app as clipify_app
from auto_clipping.beta_auth import BetaAuthManager
from auto_clipping.storage import AutoClipStorage
import v7_service


@pytest.fixture()
def isolated_v7(tmp_path, monkeypatch):
    monkeypatch.setattr(v7_service, "V7_DB_PATH", tmp_path / "v7_studio.db")
    monkeypatch.setattr(v7_service, "PROMOTE_DB_PATH", tmp_path / "promote_clips.db")
    # Force deterministic offline unit tests (no live Supabase writes during pytest)
    monkeypatch.setattr(v7_service, "_sb_req", lambda *a, **kw: (False, 404, "test_isolated"))
    return tmp_path


def test_w1_beta_codes_b3ta2027_and_legacy_preserved(tmp_path):
    st = AutoClipStorage(tmp_path / "ac.db")
    auth = BetaAuthManager(st)
    assert auth.is_unlocked() is False

    bad = auth.validate_and_unlock("WRONG999")
    assert bad["ok"] is False and bad["unlocked"] is False

    ok1 = auth.validate_and_unlock("  b3ta2027  ")
    assert ok1["ok"] is True and ok1["unlocked"] is True

    auth.revoke()
    assert auth.is_unlocked() is False

    ok2 = auth.validate_and_unlock("BETACLIPPY2027")
    assert ok2["ok"] is True and ok2["unlocked"] is True

    # Reload persistence
    auth_reloaded = BetaAuthManager(AutoClipStorage(tmp_path / "ac.db"))
    assert auth_reloaded.is_unlocked() is True


def test_w2_promote_economy_vip_pin_expiry_and_15_cap(isolated_v7):
    now = 1_800_000_000
    # Normal user starts with 5.0 coins -> promotes clip (-1 coin)
    c1, r1 = v7_service.create_promoted_clip("alice_norm", "https://youtu.be/dQw4w9WgXcQ", "Normal Clip", now_ts=now)
    assert c1 == 200 and r1["coins"] == 4.0 and r1["is_vip"] is False

    # VIP user promoted AFTER normal clip -> must stay pinned FIRST for 24h
    v7_service.assign_role("sherlock.fy", "vip_creator", "vip", "windows", "Mozilla/5.0 Windows")
    c2, r2 = v7_service.create_promoted_clip("vip_creator", "https://www.instagram.com/reel/abc123/", "VIP Clip", now_ts=now - 120)
    assert c2 == 200 and r2["is_vip"] is True

    # Insert an expired clip (8 days old) directly and verify auto-expiry hides/purges it
    conn = v7_service._promote_conn()
    conn.execute(
        "INSERT INTO promoted_clips (url, platform, title, creator, username, is_vip, vip_until, created_at) VALUES (?, 'TikTok', 'Expired', 'old', 'old', 0, 0, ?)",
        ("https://www.tiktok.com/@u/video/1", now - (8 * 86400)),
    )
    conn.commit()
    conn.close()

    feed = v7_service.list_promoted_clips("claimer", now_ts=now)
    assert feed["ok"] is True
    assert len(feed["clips"]) == 2
    assert feed["clips"][0]["username"] == "vip_creator"  # VIP pinned top!
    assert feed["clips"][0]["is_vip"] is True
    assert feed["clips"][1]["username"] == "alice_norm"

    # After 24h+1s, VIP pin drops off
    later = v7_service.list_promoted_clips("claimer", now_ts=now + 86401)
    assert later["clips"][0]["username"] == "alice_norm"  # newer normal clip rises above unpinned VIP!

    # Insufficient coins check (< 1.0)
    v7_service._adjust_user_coins("broke_user", -4.5)  # leaves 0.50
    c_broke, r_broke = v7_service.create_promoted_clip("broke_user", "https://youtu.be/abc12345678", "No Coins", now_ts=now)
    assert c_broke == 402

    # 15-video active claim cap + 0.2 coin reward + duplicate protection
    clip_ids = []
    for i in range(16):
        conn = v7_service._promote_conn()
        cur = conn.execute(
            "INSERT INTO promoted_clips (url, platform, title, creator, username, is_vip, vip_until, created_at) VALUES (?, 'YouTube', ?, 'p', 'p', 0, 0, ?)",
            (f"https://youtu.be/vid{i:08d}", f"Clip {i}", now),
        )
        conn.commit()
        clip_ids.append(cur.lastrowid)
        conn.close()

    for i in range(15):
        cc, cr = v7_service.claim_external_like("bob_liker", clip_ids[i], now_ts=now)
        assert cc == 200 and cr["reward_coins"] == 0.2 and cr["active_claims"] == i + 1

    # Duplicate claim blocked
    cd, _ = v7_service.claim_external_like("bob_liker", clip_ids[0], now_ts=now)
    assert cd == 409

    # 16th active claim blocked cleanly
    c16, r16 = v7_service.claim_external_like("bob_liker", clip_ids[15], now_ts=now)
    assert c16 == 429 and r16["active_claims"] == 15


def test_w4_roles_quotas_cooldowns_and_upsell(isolated_v7):
    # Normal member: 1/hr then cooldown
    ok1, s1 = v7_service.consume_quota("norm_user", "animated_story")
    assert ok1 is True and s1["used"] == 1 and s1["limit"] == 1
    ok2, s2 = v7_service.consume_quota("norm_user", "animated_story")
    assert ok2 is False and s2["retry_after_sec"] > 0
    assert "10x" in s2["bug_hunter_message"] and "discord.gg" in s2["discord_url"]

    # Bug Hunter: 10/hr then cooldown
    v7_service.assign_role("sherlock.fy", "hunter_1", "bug_hunter", "windows", "Mozilla/5.0 Windows")
    for _ in range(10):
        ok_h, _ = v7_service.consume_quota("hunter_1", "ai_video")
        assert ok_h is True
    ok_h11, sh11 = v7_service.consume_quota("hunter_1", "ai_video")
    assert ok_h11 is False and sh11["limit"] == 10

    # VIP: unlimited
    v7_service.assign_role("sherlock.fy", "vip_u", "vip", "windows", "Mozilla/5.0 Windows")
    for _ in range(15):
        ok_v, sv = v7_service.consume_quota("vip_u", "ai_video")
        assert ok_v is True and sv["limit"] is None


def test_w5_admin_windows_only_sherlock_fy(isolated_v7):
    # Non-admin on Windows -> 403
    c1, _ = v7_service.assign_role("random_user", "bob", "vip", "windows", "Mozilla/5.0 Windows")
    assert c1 == 403
    # sherlock.fy on Android header -> 403
    c2, _ = v7_service.assign_role("sherlock.fy", "bob", "vip", "android", "Mozilla/5.0 Windows")
    assert c2 == 403
    # sherlock.fy on Android User-Agent -> 403
    c3, _ = v7_service.assign_role("sherlock.fy", "bob", "vip", "windows", "Mozilla/5.0 (Linux; Android 17; wv)")
    assert c3 == 403
    # sherlock.fy on Windows -> 200
    c4, r4 = v7_service.assign_role("sherlock.fy", "bob", "bug_hunter", "windows", "Mozilla/5.0 (Windows NT 10.0)")
    assert c4 == 200 and r4["role"] == "bug_hunter" and r4["limit_per_hour"] == 10


def test_w6_master_fix_audit_and_path_traversal(tmp_path):
    (tmp_path / "app.py").write_text("print('v7')", encoding="utf-8")
    (tmp_path / "static").mkdir()
    (tmp_path / "static" / "ok.js").write_text("console.log(1);", encoding="utf-8")
    manifest = v7_service.build_master_manifest(tmp_path)
    assert manifest["file_count"] == 2

    # Clean audit passes
    clean = v7_service.audit_master_files(manifest, tmp_path)
    assert clean["issue_count"] == 0 and clean["healthy_count"] == 2

    # Corrupt one, remove one, add traversal entry
    (tmp_path / "static" / "ok.js").write_text("TAMPERED!", encoding="utf-8")
    (tmp_path / "app.py").unlink()
    manifest["files"]["../evil.txt"] = {"sha256": "abc", "size": 10}
    dirty = v7_service.audit_master_files(manifest, tmp_path)
    statuses = {it["path"]: it["status"] for it in dirty["issues"]}
    assert statuses["app.py"] == "missing"
    assert statuses["static/ok.js"] in ("corrupted", "stale")
    assert statuses["../evil.txt"] == "invalid"


def test_sidebar_v7_badges_and_routes():
    client = clipify_app.app.test_client()
    for route in ("/", "/live", "/narrate"):
        resp = client.get(route, base_url="http://127.0.0.1:5000")
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "CREATOR STUDIO" in html
        assert "brand-v7-num" in html
        assert "nav-new-pill" in html
        assert "v7_features.js" in html
        # Promote Clips must NOT carry BETA tag next to navPromoteLink
        assert '<span>Promote Clips</span> <span class="nav-beta-tag">BETA</span>' not in html
        # Auto Clipping & AI Video MUST carry BETA tag
        assert '<span>Auto Clipping</span> <span class="nav-beta-tag"' in html
        assert '<span>AI Video</span> <span class="nav-beta-tag"' in html
