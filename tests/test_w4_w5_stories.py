import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
import app as clipify_app
import stories_service
import story_visuals


def test_w4_fonts_licenses_presets_and_swatches_api():
    c = clipify_app.app.test_client()
    r = c.get("/api/stories/options", base_url="http://127.0.0.1:5000")
    assert r.status_code == 200
    d = r.get_json()
    for f in [
        "creepster", "nosifer", "bangers", "luckiest_guy", "permanent_marker",
        "special_elite", "anton", "bebas_neue", "press_start_2p", "pacifico", "poppins",
    ]:
        assert f in d["fonts"], f"Missing font: {f}"
        assert d["font_licenses"][f] in ("OFL-1.1", "Apache-2.0")
    assert len(d["caption_presets"]) == 8
    assert len(d["text_swatches"]) >= 8
    assert len(d["outline_swatches"]) >= 6


def test_w5_props_match_narration_keywords():
    cases = [
        ("She hid under the bed beside the window as the clock struck 3:07.", "bedroom", {"bed", "window", "clock"}),
        ("He stared into the bathroom mirror above the sink.", "bathroom", {"mirror", "sink", "bathtub"}),
        ("Inside the kitchen, the fridge hummed next to the table.", "kitchen", {"fridge", "table"}),
        ("The teacher wrote on the chalkboard while students sat at each desk.", "classroom", {"chalkboard", "desk"}),
        ("Rain fell across the graveyard tombstone and wooden bench.", "graveyard", {"tombstone", "bench"}),
        ("She stepped onto the empty night bus and took a back seat.", "bus", {"bus_seat"}),
        ("Golden waves rolled onto the beach near the campfire.", "beach", {"waves", "campfire"}),
        ("Glowing crystals lit the cave walls around them.", "cave", {"crystals"}),
    ]
    for text, expected_loc, expected_props in cases:
        sc = story_visuals.enrich_scene_visuals({"text": text}, mood="mystery", idx=0)
        assert sc["location"] == expected_loc, f"{text!r} -> {sc['location']} != {expected_loc}"
        missing = expected_props - set(sc["props"])
        assert not missing, f"{text!r} missing props: {missing} (got {sc['props']})"


def test_w5_variety_rule_five_moods_nine_scenes():
    mood_scripts = [
        ("horror", "She woke up in bed. The wardrobe creaked open. A mirror cracked. A door slammed in the hallway. Stairs led down to the basement. A clock struck 3:07. Fog covered the graveyard. She ran down the street. She escaped safely to the rooftop."),
        ("calm", "Dawn lit the bedroom window. Tea brewed in the kitchen. She walked past the park bench. Soft waves touched the beach. A campfire warmed the night. Birds sang in the forest. Lanterns drifted over the street. Peace filled the room. She slept softly until morning."),
        ("adventure", "A map lay on the classroom desk. They boarded the morning bus. Trees lined the steep trail. Inside the cave glowing crystals hummed. They climbed stone stairs. Waves crashed against the beach. They reached the windswept rooftop. Treasure glinted on a table. They cheered as the sun set."),
        ("comedy", "The cat jumped off the bed. It raided the kitchen fridge. It knocked over the bathroom sink. Students laughed at the chalkboard. It chased a car on the street. It hid in the bus aisle. Grandma sat on a bench. The cat waved from the window. Everyone laughed all night."),
        ("mystery", "The lift stopped on floor nine. A note lay on the hospital corridor floor. A dusty attic held a trunk. A mirror showed another room. The basement door clicked shut. A phone rang on the desk. A clock froze at 4:17. Footsteps echoed on the street. The mystery was solved at dawn."),
    ]
    for mood, para in mood_scripts:
        sents = [s.strip() + "." for s in para.split(".") if s.strip()]
        assert len(sents) == 9
        raw = {
            "title": f"Test {mood}",
            "mood": mood,
            "cast": [{"id": "hero", "name": "Hero", "kind": "human", "color": "#557799"}],
            "scenes": [
                {"text": t, "beat": "ending" if i == 8 else ("setup" if i == 0 else "turn"), "who": ["hero"], "action": "idle"}
                for i, t in enumerate(sents)
            ],
        }
        cleaned = stories_service.clean(raw)
        stories_service.check_complete(cleaned)
        looks = {(s["location"], s["time_of_day"], s["camera"]) for s in cleaned["scenes"]}
        assert len(looks) >= 4, f"Mood {mood} has only {len(looks)} distinct looks"
        assert cleaned["scenes"][-1]["beat"] == "ending"


def test_w5_all_locations_render_2d_and_25d():
    P = stories_service.MOODS["mystery"]
    for loc in story_visuals.LOCATIONS:
        sc = story_visuals.enrich_scene_visuals({"location": loc, "text": f"Scene in the {loc}."}, mood="mystery")
        for flat in (True, False):
            far, mid, near = story_visuals.render_rich_backdrop(
                sc["location"], "mystery", P, W=720, H=1280, LW=840, LH=1400, flat=flat,
                props=sc["props"], time_of_day=sc["time_of_day"], lighting=sc["lighting"],
            )
            assert far.size == (840, 1400)
            assert mid.size == (840, 1400)
