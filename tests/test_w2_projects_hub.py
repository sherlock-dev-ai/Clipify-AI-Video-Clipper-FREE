import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import app as clipify_app


def test_projects_hub_tiles_and_editor_present():
    c = clipify_app.app.test_client()
    r = c.get("/", base_url="http://127.0.0.1:5000")
    assert r.status_code == 200
    html = r.get_data(as_text=True)
    assert 'id="projectsHubGrid"' in html
    assert 'projects_hub.css' in html
    assert 'projects_hub.js' in html
    assert 'id="editor"' in html
    # Editor must sit inside #projects section (after projectsHubGrid)
    assert html.index('id="projectsHubGrid"') < html.index('id="editor"')
    js = (Path(__file__).resolve().parent.parent / "static" / "projects_hub.js").read_text(encoding="utf-8")
    for label in [
        "Create & Instant",
        "Live Stream Clips",
        "Sludge Clips",
        "Narration",
        "Animated Stories",
        "AI Videos",
    ]:
        assert label in js, f"Missing category tile: {label}"
    css = (Path(__file__).resolve().parent.parent / "static" / "projects_hub.css").read_text(encoding="utf-8")
    assert "aspect-ratio: 9 / 16" in css
    assert "prefers-reduced-motion" in css
    assert "flex-wrap: wrap" in css
