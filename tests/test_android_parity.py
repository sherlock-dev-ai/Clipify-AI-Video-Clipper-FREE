"""Verify Android bundled web assets stay 100% in sync with Desktop source."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_android_web_bundle_zero_drift():
    cp = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "sync_android.py"), "--check"],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    assert cp.returncode == 0, f"Android drift detected:\n{cp.stdout}\n{cp.stderr}"


def test_android_layout_and_manifest_parity():
    xml = (ROOT / "android" / "app" / "src" / "main" / "res" / "layout" / "activity_main.xml").read_text(encoding="utf-8")
    assert 'android:text="Clipify AI 7"' in xml
    assert 'android:id="@+id/nav_tab_ai_video"' in xml
    assert 'android:id="@+id/nav_tab_vip"' not in xml  # VIP lives in More section only
    assert '@drawable/ic_nav_github' in xml  # Real GitHub icon in top header
    assert '@drawable/ic_nav_promote' in xml  # Distinct Promote icon
    # First bottom nav tab must be Trending
    assert xml.index('nav_tab_trending') < xml.index('nav_tab_create') < xml.index('nav_tab_narrate') < xml.index('nav_tab_sludge')
    # Promote and Instant tabs must NOT carry a BETA pill
    prom_block = xml.split('android:id="@+id/nav_tab_promote"')[1].split("</LinearLayout>")[0]
    assert 'android:text="BETA"' not in prom_block
    inst_block = xml.split('android:id="@+id/nav_tab_instant"')[1].split("</LinearLayout>")[0]
    assert 'android:text="BETA"' not in inst_block

    idx = (ROOT / "android" / "app" / "src" / "main" / "assets" / "www" / "index.html").read_text(encoding="utf-8")
    assert 'id="ai-video"' in idx
    assert 'id="navAiVideoLink"' in idx
    assert 'id="promoteBetaOverlay"' not in idx
    assert "UNLIMITED AI Video generation" in idx
    assert "UNLIMITED Animated Stories generation" in idx
    assert "story_example_poster.jpg" in idx
    assert "2.5D" in idx and "BETA" in idx
    # Sidebar order must match Windows request
    order = ['navVipLink', 'navTrendingLink', 'navCreateLink', 'navNarrateLink', 'navSludgeLink', 'navLiveLink', 'navStoriesLink', 'navAiVideoLink', 'navAutoclipLink', 'navProjectsLink']
    positions = [idx.index(f'id="{x}"') for x in order]
    assert positions == sorted(positions), f"Sidebar order mismatch: {list(zip(order, positions))}"
    # Instant Clipping sidebar link must NOT have BETA tag
    inst_link = idx.split('id="navInstantLink"')[1].split('</a>')[0]
    assert 'nav-beta-tag' not in inst_link
