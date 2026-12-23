import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import app as clipify_app


def _extract_nav_items(html: str):
    m = re.search(r"<nav[^>]*>(.*?)</nav>", html, re.DOTALL)
    assert m, "No <nav> found in page HTML"
    nav_html = m.group(1)
    links = re.findall(r'<a\s+([^>]*id="(nav[^"]+)"[^>]*)>(.*?)</a>', nav_html, re.DOTALL)
    items = []
    for attrs, lid, body in links:
        label_m = re.search(r"<span>(.*?)</span>", body, re.DOTALL)
        label = re.sub(r"\s+", " ", label_m.group(1)).strip() if label_m else ""
        is_active = bool(re.search(r'class="[^"]*\bactive\b[^"]*"', attrs))
        items.append((lid, label, is_active))
    return items


def test_sidebar_identical_across_all_routes():
    c = clipify_app.app.test_client()
    routes = [
        ("/", "navCreateLink"),
        ("/live", "navLiveLink"),
        ("/narrate", "navNarrateLink"),
    ]
    baseline = None
    for url, expected_active in routes:
        r = c.get(url, base_url="http://127.0.0.1:5000")
        assert r.status_code == 200, f"{url} returned {r.status_code}"
        items = _extract_nav_items(r.get_data(as_text=True))
        ids_and_labels = [(i[0], i[1]) for i in items]
        if baseline is None:
            baseline = ids_and_labels
            assert ("navStoriesLink", "Animated Stories") in baseline
            assert ("navAiVideoLink", "AI Video") in baseline
            assert ("navProjectsLink", "Projects &amp; Editor") in baseline
        else:
            assert ids_and_labels == baseline, f"Sidebar mismatch on {url}: {ids_and_labels} != {baseline}"
        active_ids = [i[0] for i in items if i[2]]
        assert active_ids == [expected_active], f"Expected active {expected_active} on {url}, got {active_ids}"
