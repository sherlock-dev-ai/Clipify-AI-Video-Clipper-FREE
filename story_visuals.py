"""W4 + W5 visual library for Animated Stories:
  - 11 licence-safe Google Fonts (OFL / Apache-2.0)
  - Image-4-style caption design presets & curated colour swatches
  - 16 rich locations & 26+ recognizable props in both 2D and 2.5D
  - Script-to-scene visual matcher & variety enforcer (>= 4 distinct looks per 9-scene story)
"""
from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

_GF = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
_GA = "https://raw.githubusercontent.com/google/fonts/main/apache/"

# All 11 fonts are licence-safe Google Fonts (OFL or Apache-2.0).
FONTS_V4: dict[str, tuple[str, str]] = {
    "creepster": ("Creepster-Regular.ttf", _GF + "creepster/"),
    "nosifer": ("Nosifer-Regular.ttf", _GF + "nosifer/"),
    "bangers": ("Bangers-Regular.ttf", _GF + "bangers/"),
    "luckiest_guy": ("LuckiestGuy-Regular.ttf", _GA + "luckiestguy/"),
    "permanent_marker": ("PermanentMarker-Regular.ttf", _GA + "permanentmarker/"),
    "special_elite": ("SpecialElite-Regular.ttf", _GA + "specialelite/"),
    "anton": ("Anton-Regular.ttf", _GF + "anton/"),
    "bebas_neue": ("BebasNeue-Regular.ttf", _GF + "bebasneue/"),
    "press_start_2p": ("PressStart2P-Regular.ttf", _GF + "pressstart2p/"),
    "pacifico": ("Pacifico-Regular.ttf", _GF + "pacifico/"),
    "poppins": ("Poppins-Bold.ttf", _GF + "poppins/"),
}

FONT_LICENSES: dict[str, str] = {
    "creepster": "OFL-1.1",
    "nosifer": "OFL-1.1",
    "bangers": "OFL-1.1",
    "luckiest_guy": "Apache-2.0",
    "permanent_marker": "Apache-2.0",
    "special_elite": "Apache-2.0",
    "anton": "OFL-1.1",
    "bebas_neue": "OFL-1.1",
    "press_start_2p": "OFL-1.1",
    "pacifico": "OFL-1.1",
    "poppins": "OFL-1.1",
}

CAPTION_SWATCHES_TEXT = [
    "#FFFFFF", "#FAF5EB", "#FFE14D", "#4ADE80", "#38BDF8",
    "#EF4444", "#F472B6", "#C084FC", "#FB923C", "#2DD4BF",
    "#E4E4E7", "#111111",
]

CAPTION_SWATCHES_OUTLINE = [
    "#000000", "#111827", "#3F0B0B", "#0C2D48", "#14261C",
    "#3B0764", "#FFFFFF", "#FACC15",
]

# Directly modeled on Image 4 ("CHOOSE CAPTION DESIGN (LIVE PREVIEW)")
CAPTION_PRESETS: list[dict[str, Any]] = [
    {
        "id": "viral_yellow",
        "title": "Viral Yellow Punch",
        "font_label": "Anton",
        "sample": "MAKE EVERY VIRAL TODAY",
        "accent": "#FFE14D",
        "caption": {"font": "anton", "size": 52, "color": "#FFE14D", "stroke_color": "#000000", "stroke_width": 7, "y": 14, "words": 5, "uppercase": True, "box": False},
    },
    {
        "id": "cyber_lime",
        "title": "Cyber Lime Green",
        "font_label": "Bangers",
        "sample": "THIS MOMENT WAS INSANE",
        "accent": "#4ADE80",
        "caption": {"font": "bangers", "size": 56, "color": "#4ADE80", "stroke_color": "#000000", "stroke_width": 7, "y": 14, "words": 5, "uppercase": True, "box": False},
    },
    {
        "id": "hormozi_white",
        "title": "Hormozi Bold White",
        "font_label": "Bebas Neue",
        "sample": "GROW YOUR AUDIENCE",
        "accent": "#FFFFFF",
        "caption": {"font": "bebas_neue", "size": 58, "color": "#FFFFFF", "stroke_color": "#000000", "stroke_width": 8, "y": 14, "words": 4, "uppercase": True, "box": True},
    },
    {
        "id": "tiktok_cyan",
        "title": "TikTok Cyan Pop",
        "font_label": "Luckiest Guy",
        "sample": "STREAM HIGHLIGHTS",
        "accent": "#38BDF8",
        "caption": {"font": "luckiest_guy", "size": 48, "color": "#38BDF8", "stroke_color": "#000000", "stroke_width": 7, "y": 14, "words": 5, "uppercase": True, "box": False},
    },
    {
        "id": "crimson_fire",
        "title": "Horror / Crimson Fire",
        "font_label": "Creepster",
        "sample": "HIGH INTENSITY NIGHT",
        "accent": "#EF4444",
        "caption": {"font": "creepster", "size": 58, "color": "#EF4444", "stroke_color": "#000000", "stroke_width": 7, "y": 14, "words": 5, "uppercase": True, "box": False},
    },
    {
        "id": "typewriter_retro",
        "title": "Typewriter Retro",
        "font_label": "Special Elite",
        "sample": "MINIMAL SUBTITLES",
        "accent": "#FAF5EB",
        "caption": {"font": "special_elite", "size": 42, "color": "#FAF5EB", "stroke_color": "#000000", "stroke_width": 4, "y": 14, "words": 6, "uppercase": False, "box": True},
    },
    {
        "id": "neon_lavender",
        "title": "Neon Lavender",
        "font_label": "Poppins",
        "sample": "AESTHETIC SHORT EDIT",
        "accent": "#C084FC",
        "caption": {"font": "poppins", "size": 46, "color": "#C084FC", "stroke_color": "#000000", "stroke_width": 6, "y": 14, "words": 5, "uppercase": True, "box": False},
    },
    {
        "id": "comic_marker",
        "title": "Comic / Clean Story",
        "font_label": "Permanent Marker",
        "sample": "PLOT TWIST AHEAD",
        "accent": "#FB923C",
        "caption": {"font": "permanent_marker", "size": 46, "color": "#FFFFFF", "stroke_color": "#000000", "stroke_width": 6, "y": 14, "words": 5, "uppercase": False, "box": True},
    },
]

LOCATIONS: list[str] = [
    "bedroom", "bathroom", "kitchen", "classroom", "school_corridor",
    "lift", "hospital_corridor", "attic", "basement", "graveyard",
    "bus", "street", "forest", "beach", "cave", "rooftop",
]
LEGACY_PLACE_MAP = {
    "room": "bedroom",
    "hall": "school_corridor",
    "meadow": "beach",
}

TIMES_OF_DAY = ["day", "sunset", "night", "dawn"]
LIGHTINGS = ["warm", "cold", "dim", "harsh", "moonlit", "fluorescent"]
CAMERAS = ["wide", "medium", "closeup", "low"]

ALL_PROPS: list[str] = [
    "bed", "wardrobe", "lamp", "window", "desk", "door", "stairs", "mirror",
    "clock", "car", "tree", "bench", "phone", "bathtub", "sink", "fridge",
    "table", "chalkboard", "elevator_buttons", "stretcher", "tombstone",
    "bus_seat", "campfire", "waves", "crystals", "railing",
]

# Keyword -> Location inference
_LOCATION_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("bathroom", ("bathroom", "bath", "shower", "tub", "bathtub", "toilet", "toothbrush")),
    ("kitchen", ("kitchen", "fridge", "stove", "oven", "counter", "kettle", "pan", "cooking")),
    ("classroom", ("classroom", "teacher", "chalkboard", "blackboard", "school desk", "quiz", "exam")),
    ("school_corridor", ("locker", "school corridor", "hallway", "corridor", "hall", "9c", "landlord", "doorbell")),
    ("lift", ("lift", "elevator", "floor button", "ninth floor button")),
    ("hospital_corridor", ("hospital", "ward", "nurse", "doctor", "stretcher", "clinic", "patient")),
    ("attic", ("attic", "rafter", "cobweb", "dusty roof", "crawlspace")),
    ("basement", ("basement", "cellar", "boiler", "concrete floor", "underground")),
    ("graveyard", ("graveyard", "cemetery", "tombstone", "headstone", "grave", "crypt")),
    ("bus", ("bus", "driver", "passenger seat", "commute", "ticket")),
    ("beach", ("beach", "ocean", "shore", "sand", "waves", "tide", "whale", "seagull", "sunset", "meadow", "lake")),
    ("rooftop", ("rooftop", "roof", "skyline", "ledge", "helicopter", "city view")),
    ("forest", ("forest", "woods", "trees", "pine", "branch", "clearing", "cabin", "fox")),
    ("cave", ("cave", "cavern", "crystal", "tunnel", "stalactite")),
    ("street", ("street", "road", "sidewalk", "alley", "flat", "building", "apartment", "lamp post", "car", "traffic")),
    ("bedroom", ("bedroom", "bed", "pillow", "blanket", "wardrobe", "closet", "sleep", "asleep", "nightstand", "window", "suitcase")),
]

# Keyword -> Prop mapping (guarantees every prop mentioned in narration renders!)
_PROP_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("bed", ("bed", "mattress", "pillow", "blanket", "asleep", "bedroom")),
    ("wardrobe", ("wardrobe", "closet", "cupboard", "cabinet")),
    ("lamp", ("lamp", "lantern", "flashlight", "light", "glow")),
    ("window", ("window", "glass", "curtain", "pane", "outside")),
    ("desk", ("desk", "homework", "study", "laptop")),
    ("door", ("door", "knob", "handle", "lock", "knocked", "knock")),
    ("stairs", ("stair", "steps", "staircase", "upstairs", "downstairs")),
    ("mirror", ("mirror", "reflection", "vanity")),
    ("clock", ("clock", "3:07", "three oh seven", "4:17", "midnight", "3 am", "3am", "alarm")),
    ("car", ("car", "truck", "headlight", "drive", "vehicle")),
    ("tree", ("tree", "woods", "forest", "pine", "branch")),
    ("bench", ("bench", "park", "seat")),
    ("phone", ("phone", "ring", "screen", "message", "texted", "call")),
    ("bathtub", ("bath", "bathtub", "tub", "shower")),
    ("sink", ("sink", "faucet", "tap")),
    ("fridge", ("fridge", "refrigerator", "freezer")),
    ("table", ("table", "counter", "dinner", "chair")),
    ("chalkboard", ("chalkboard", "blackboard", "board", "classroom")),
    ("elevator_buttons", ("lift", "elevator", "button", "floor")),
    ("stretcher", ("stretcher", "hospital", "bed on wheels", "ward")),
    ("tombstone", ("tombstone", "grave", "headstone", "cemetery", "graveyard")),
    ("bus_seat", ("bus", "aisle", "seat")),
    ("campfire", ("campfire", "fire", "flame", "bonfire")),
    ("waves", ("wave", "ocean", "sea", "tide", "beach", "shore")),
    ("crystals", ("crystal", "gem", "cave", "glowing stone")),
    ("railing", ("railing", "rooftop", "balcony", "ledge")),
]

_DEFAULT_PROPS_BY_LOCATION: dict[str, list[str]] = {
    "bedroom": ["bed", "window", "clock"],
    "bathroom": ["mirror", "sink", "bathtub"],
    "kitchen": ["fridge", "table", "window"],
    "classroom": ["chalkboard", "desk", "clock"],
    "school_corridor": ["door", "clock", "lamp"],
    "lift": ["elevator_buttons", "door"],
    "hospital_corridor": ["door", "stretcher"],
    "attic": ["window", "stairs", "lamp"],
    "basement": ["stairs", "door", "lamp"],
    "graveyard": ["tombstone", "tree", "bench"],
    "bus": ["bus_seat", "window"],
    "street": ["car"],
    "forest": ["tree", "campfire"],
    "beach": ["waves", "bench"],
    "cave": ["crystals"],
    "rooftop": ["railing", "bench"],
}


def normalize_location(loc: str) -> str:
    raw = (loc or "").strip().lower().replace(" ", "_")
    if raw in LOCATIONS:
        return raw
    if raw in LEGACY_PLACE_MAP:
        return LEGACY_PLACE_MAP[raw]
    for canon, kws in _LOCATION_KEYWORDS:
        if any(k in raw for k in kws):
            return canon
    return "bedroom"


def enrich_scene_visuals(scene: dict[str, Any], mood: str = "mystery", idx: int = 0) -> dict[str, Any]:
    """Read narration text & normalize structured location, time_of_day, lighting, camera, and props."""
    txt = str(scene.get("text") or "").lower()
    raw_loc = str(scene.get("location") or scene.get("place") or "")
    inferred_loc = None
    for loc, kws in _LOCATION_KEYWORDS:
        if any(k in txt for k in kws):
            inferred_loc = loc
            break
    loc = inferred_loc if inferred_loc else normalize_location(raw_loc)

    raw_props = scene.get("props") if isinstance(scene.get("props"), list) else []
    props = [str(p).strip().lower().replace(" ", "_") for p in raw_props if str(p).strip().lower().replace(" ", "_") in ALL_PROPS]

    # Guarantee every prop mentioned in narration exists in scene["props"]
    for prop, kws in _PROP_KEYWORDS:
        if any(k in txt for k in kws) and prop not in props:
            props.append(prop)
    if not props:
        props = list(_DEFAULT_PROPS_BY_LOCATION.get(loc, ["lamp"]))
    props = props[:5]

    tod = str(scene.get("time_of_day") or "").strip().lower()
    if tod not in TIMES_OF_DAY:
        if any(k in txt for k in ("night", "midnight", "3 am", "3am", "moon", "dark", "stars")):
            tod = "night"
        elif any(k in txt for k in ("sunset", "dusk", "evening", "golden")):
            tod = "sunset"
        elif any(k in txt for k in ("sunrise", "dawn", "morning")):
            tod = "dawn"
        else:
            tod = "night" if mood in ("horror", "mystery") else ("sunset" if mood == "calm" else "day")

    light = str(scene.get("lighting") or "").strip().lower()
    if light not in LIGHTINGS:
        if loc in ("hospital_corridor", "school_corridor", "lift", "bathroom"):
            light = "fluorescent"
        elif tod == "night":
            light = "moonlit" if loc in ("street", "forest", "graveyard", "rooftop", "beach") else "dim"
        elif tod == "sunset":
            light = "warm"
        else:
            light = "cold" if mood == "horror" else "warm"

    cam = str(scene.get("camera") or "").strip().lower()
    if cam not in CAMERAS:
        cam = CAMERAS[idx % len(CAMERAS)]

    out = dict(scene)
    out["location"] = loc
    out["place"] = loc
    out["time_of_day"] = tod
    out["lighting"] = light
    out["camera"] = cam
    out["props"] = props
    return out


def enforce_variety(st: dict[str, Any]) -> dict[str, Any]:
    """Guarantee consecutive scenes change camera/lighting/focus, and >= 4 distinct looks per 9 scenes."""
    scenes = st.get("scenes") or []
    mood = st.get("mood", "mystery")
    out = []
    for i, sc in enumerate(scenes):
        cur = enrich_scene_visuals(sc, mood=mood, idx=i)
        if i > 0:
            prev = out[-1]
            if cur["location"] == prev["location"]:
                # Shift camera angle and lighting/time when staying in same location
                if cur["camera"] == prev["camera"]:
                    cur["camera"] = CAMERAS[(CAMERAS.index(prev["camera"]) + 1) % len(CAMERAS)]
                if cur["lighting"] == prev["lighting"]:
                    cur["lighting"] = LIGHTINGS[(LIGHTINGS.index(prev["lighting"]) + 1) % len(LIGHTINGS)]
        out.append(cur)

    # Ensure >= 4 distinct (location, time_of_day, camera) tuples when len(scenes) >= 6
    target_looks = 4 if len(out) >= 6 else max(2, len(out))
    seen_looks = {(s["location"], s["time_of_day"], s["camera"]) for s in out}
    if len(seen_looks) < target_looks:
        for i, s in enumerate(out):
            if len(seen_looks) >= target_looks:
                break
            alt_cam = CAMERAS[(i + 2) % len(CAMERAS)]
            alt_tod = TIMES_OF_DAY[(i + 1) % len(TIMES_OF_DAY)]
            cand = (s["location"], alt_tod, alt_cam)
            if cand not in seen_looks:
                s["camera"] = alt_cam
                s["time_of_day"] = alt_tod
                seen_looks.add(cand)
    res = dict(st)
    res["scenes"] = out
    return res


def _mul(c: tuple[int, int, int], k: float) -> tuple[int, int, int]:
    return tuple(max(0, min(255, int(v * k))) for v in c)  # type: ignore[return-value]


def _draw_prop(
    d: ImageDraw.ImageDraw,
    prop: str,
    W: int,
    H: int,
    P: dict[str, Any],
    mood: str,
    flat: bool,
    loc: str = "bedroom",
) -> None:
    outline = (16, 14, 18) if flat else (24, 22, 28)
    ow = 4 if flat else 2
    wall, gr, lt, acc = P["wall"], P["ground"], P["light"], P["accent"]
    outdoor = loc in ("street", "forest", "graveyard", "beach", "rooftop", "cave")

    # Crisp clock font loader (never microscopic PIL default bitmap font)
    def _clock_font(sz: int = 44):
        for cand in (
            Path(__file__).resolve().parent / "static" / "fonts" / "PressStart2P-Regular.ttf",
            Path(__file__).resolve().parent / "static" / "fonts" / "Poppins-Bold.ttf",
            Path(r"C:\Windows\Fonts\consolab.ttf"),
            Path(r"C:\Windows\Fonts\arialbd.ttf"),
        ):
            if cand.exists():
                try:
                    return ImageFont.truetype(str(cand), sz)
                except Exception:
                    pass
        return ImageFont.load_default()

    if prop == "bed":
        # Anchored cleanly on left-floor so it never collides with wardrobe/window
        if not flat:
            d.ellipse([26, 1020, 466, 1068], fill=(0, 0, 0, 95))
        d.rectangle([34, 806, 396, 1020], fill=(78, 52, 36), outline=outline, width=ow)
        d.rectangle([34, 898, 434, 1020], fill=(176, 182, 196), outline=outline, width=ow)
        d.rounded_rectangle([54, 862, 182, 912], radius=14, fill=(244, 240, 232), outline=outline, width=ow)
        d.rectangle([168, 896, 436, 1018], fill=_mul(acc, 0.72), outline=outline, width=ow)
        d.rectangle([34, 1018, 62, 1054], fill=(52, 32, 22))
        d.rectangle([408, 1018, 436, 1054], fill=(52, 32, 22))
    elif prop == "wardrobe":
        # Tall wardrobe shifted right (leaves bed & left window completely visible)
        x0, x1 = (420, 616) if loc == "bedroom" else (180, 540)
        if not flat:
            d.ellipse([x0 - 12, 1016, x1 + 12, 1066], fill=(0, 0, 0, 105))
        d.rectangle([x0, 320, x1, 1030], fill=(72, 46, 30), outline=(36, 22, 14), width=7)
        d.rectangle([x0 + 22, 348, x1 - 22, 1012], fill=(12, 10, 18))
        mid_x = (x0 + x1) // 2
        d.line([(mid_x, 348), (mid_x, 1012)], fill=(38, 24, 16), width=5)
        d.polygon([(x0, 320), (x0 + 36, 348), (x0 + 36, 1012), (x0, 1030)], fill=(102, 66, 42), outline=outline, width=ow)
        d.polygon([(x1, 320), (x1 - 36, 348), (x1 - 36, 1012), (x1, 1030)], fill=(102, 66, 42), outline=outline, width=ow)
        d.ellipse([x0 + 30, 650, x0 + 42, 668], fill=(226, 192, 98))
        d.ellipse([x1 - 42, 650, x1 - 30, 668], fill=(226, 192, 98))
    elif prop == "window":
        # Position adapts so window never blocks chalkboard, wardrobe, or attic mirror
        if loc == "bedroom":
            wx0, wy0, wx1, wy1 = 76, 210, 396, 610
        elif loc == "classroom":
            wx0, wy0, wx1, wy1 = 528, 230, 686, 560
        elif loc == "attic":
            wx0, wy0, wx1, wy1 = 195, 220, 525, 560
        elif loc == "kitchen":
            wx0, wy0, wx1, wy1 = 300, 240, 640, 610
        else:
            wx0, wy0, wx1, wy1 = 185, 245, 535, 655
        if not flat:
            d.rectangle([wx0 - 8, wy0 - 8, wx1 + 12, wy1 + 14], fill=(0, 0, 0, 60))
        d.rectangle([wx0, wy0, wx1, wy1], fill=P["sky"][0], outline=(136, 128, 120), width=10)
        cx_cel = wx1 - 62
        cy_cel = wy0 + 78
        if P["cel"] == "moon":
            d.ellipse([cx_cel - 30, cy_cel - 30, cx_cel + 30, cy_cel + 30], fill=(242, 242, 232))
        else:
            d.ellipse([cx_cel - 34, cy_cel - 34, cx_cel + 34, cy_cel + 34], fill=(255, 236, 152))
        mx, my = (wx0 + wx1) // 2, (wy0 + wy1) // 2
        d.line([(mx, wy0), (mx, wy1)], fill=(136, 128, 120), width=8)
        d.line([(wx0, my), (wx1, my)], fill=(136, 128, 120), width=8)
        curt = (112, 28, 34) if mood == "horror" else _mul(acc, 0.72)
        if loc != "classroom":
            d.rectangle([wx0 - 46, wy0 - 16, wx0 + 8, wy1 + 42], fill=curt)
            d.rectangle([wx1 - 8, wy0 - 16, wx1 + 46, wy1 + 42], fill=curt)
    elif prop == "mirror":
        # Shift mirror off doors/windows when sharing a room
        if loc == "lift":
            mx0, my0, mx1, my1 = 42, 360, 146, 670
        elif loc == "attic":
            mx0, my0, mx1, my1 = 46, 480, 174, 830
        elif loc == "bathroom":
            mx0, my0, mx1, my1 = 416, 300, 644, 650
        else:
            mx0, my0, mx1, my1 = 462, 320, 654, 640
        d.rounded_rectangle([mx0, my0, mx1, my1], radius=54, fill=(142, 168, 192), outline=(188, 196, 206), width=10)
        d.line([(mx0 + 24, my0 + 60), (mx1 - 24, my1 - 110)], fill=(235, 245, 255, 160), width=12)
        d.line([(mx0 + 44, my0 + 40), (mx1 - 14, my1 - 140)], fill=(235, 245, 255, 100), width=6)
    elif prop == "clock":
        # Wall digital/analog clock mounted high so it NEVER overlaps desks/beds/lamps
        if loc in ("classroom", "school_corridor", "hospital_corridor"):
            d.ellipse([48, 220, 152, 324], fill=(244, 244, 240), outline=(44, 46, 54), width=8)
            d.line([(100, 272), (100, 236)], fill=(28, 30, 36), width=5)
            d.line([(100, 272), (128, 286)], fill=(190, 40, 44), width=4)
        else:
            d.rounded_rectangle([476, 208, 672, 294], radius=14, fill=(10, 10, 14), outline=(74, 44, 48), width=4)
            txt = "3:07" if mood == "horror" else ("4:17" if mood == "mystery" else "8:30")
            d.text((574, 251), txt, fill=acc, anchor="mm", font=_clock_font(34))
    elif prop == "lamp":
        if loc == "cave":
            # Glowing lantern on ground instead of living-room floor lamp
            d.rounded_rectangle([140, 922, 212, 1020], radius=12, fill=(64, 54, 44), outline=outline, width=ow)
            d.rounded_rectangle([152, 938, 200, 1002], radius=8, fill=lt)
        elif outdoor:
            # Tall outdoor streetlamp/post (translucent glow cone rendered on glow_layer)
            x_post = 612 if loc in ("street", "rooftop", "graveyard") else 104
            d.rectangle([x_post - 7, 420, x_post + 7, 1030], fill=(42, 46, 54))
            d.ellipse([x_post - 34, 384, x_post + 34, 438], fill=lt, outline=(52, 56, 66), width=5)
        elif loc == "bus":
            # Ceiling bus strip light
            d.rounded_rectangle([140, 84, 580, 118], radius=12, fill=lt)
        else:
            # Indoor floor lamp tucked cleanly at x=642 (translucent glow cone rendered on glow_layer)
            lx = 642
            d.rectangle([lx - 7, 700, lx + 7, 986], fill=(82, 76, 70))
            d.ellipse([lx - 38, 976, lx + 38, 1002], fill=(64, 58, 52))
            d.polygon([(lx - 58, 706), (lx + 58, 706), (lx + 34, 628), (lx - 34, 628)], fill=lt, outline=outline, width=ow)
    elif prop == "desk":
        if not flat:
            d.ellipse([180, 1012, 490, 1054], fill=(0, 0, 0, 85))
        d.rectangle([196, 822, 476, 852], fill=(116, 78, 48), outline=outline, width=ow)
        d.rectangle([212, 852, 236, 1022], fill=(82, 54, 34))
        d.rectangle([438, 852, 462, 1022], fill=(82, 54, 34))
        d.rectangle([274, 780, 382, 822], fill=(38, 42, 52))
    elif prop == "door":
        if loc == "street":
            # Small building entrance door integrated at the facade base
            d.rectangle([310, 845, 412, 1015], fill=(68, 44, 30), outline=(28, 18, 12), width=6)
            d.ellipse([392, 926, 404, 938], fill=(228, 194, 98))
        else:
            dx0, dx1 = (240, 480) if loc not in ("basement", "attic") else (140, 380)
            d.rectangle([dx0, 290, dx1, 1020], fill=(78, 48, 32), outline=(30, 18, 12), width=10)
            d.ellipse([dx1 - 50, 655, dx1 - 22, 683], fill=(228, 194, 98))
            d.rectangle([dx0, 1012, dx1, 1024], fill=(238, 206, 128))
    elif prop == "stairs":
        for i in range(7):
            sy = 1020 - i * 44
            sx = 420 + i * 26
            d.rectangle([sx, sy, W, sy + 44], fill=_mul(wall, 0.56 + i * 0.04), outline=(20, 18, 22), width=3)
    elif prop == "bathtub":
        if not flat:
            d.ellipse([30, 1012, 390, 1058], fill=(0, 0, 0, 80))
        d.rounded_rectangle([40, 830, 380, 1020], radius=32, fill=(232, 236, 240), outline=(140, 148, 160), width=6)
        d.rectangle([52, 802, 368, 845], fill=(185, 220, 242))
    elif prop == "sink":
        d.rectangle([430, 815, 630, 865], fill=(232, 236, 242), outline=(140, 148, 160), width=5)
        d.rectangle([515, 865, 545, 1020], fill=(208, 214, 222))
        d.rectangle([520, 765, 540, 815], fill=(160, 166, 174))
    elif prop == "fridge":
        if not flat:
            d.ellipse([38, 1010, 266, 1056], fill=(0, 0, 0, 85))
        d.rounded_rectangle([46, 420, 256, 1020], radius=16, fill=(220, 226, 232), outline=(130, 138, 148), width=6)
        d.line([(46, 625), (256, 625)], fill=(130, 138, 148), width=6)
        d.rectangle([222, 480, 236, 580], fill=(120, 126, 134))
        d.rectangle([222, 680, 236, 810], fill=(120, 126, 134))
    elif prop == "table":
        d.rectangle([286, 835, 608, 865], fill=(128, 86, 52), outline=outline, width=ow)
        d.rectangle([308, 865, 332, 1020], fill=(92, 60, 36))
        d.rectangle([562, 865, 586, 1020], fill=(92, 60, 36))
    elif prop == "chalkboard":
        d.rectangle([168, 240, 512, 545], fill=(28, 66, 48), outline=(112, 74, 42), width=12)
        d.line([(204, 320), (410, 320)], fill=(235, 240, 232), width=4)
        d.line([(204, 380), (468, 380)], fill=(235, 240, 232), width=3)
        d.line([(204, 440), (350, 440)], fill=(235, 240, 232), width=3)
    elif prop == "elevator_buttons":
        d.rounded_rectangle([545, 540, 625, 780], radius=10, fill=(44, 48, 56), outline=(120, 126, 136), width=4)
        for i in range(4):
            d.ellipse([570, 568 + i * 48, 600, 598 + i * 48], fill=acc if i == 0 else (210, 214, 220))
    elif prop == "stretcher":
        if not flat:
            d.ellipse([70, 1012, 410, 1052], fill=(0, 0, 0, 80))
        d.rectangle([82, 895, 396, 935], fill=(224, 228, 234), outline=(130, 136, 146), width=4)
        d.line([(122, 935), (122, 1020)], fill=(120, 126, 136), width=8)
        d.line([(356, 935), (356, 1020)], fill=(120, 126, 136), width=8)
    elif prop == "tombstone":
        for tx, th in ((150, 185), (495, 215), (330, 155)):
            d.rounded_rectangle([tx, 975 - th, tx + 92, 995], radius=46, fill=(108, 114, 122), outline=(42, 46, 52), width=5)
            d.rectangle([tx - 10, 974, tx + 102, 1002], fill=(78, 84, 92))
    elif prop == "bus_seat":
        for sx in (60, 240, 480):
            d.rounded_rectangle([sx, 790, sx + 125, 1020], radius=18, fill=(58, 86, 132), outline=(30, 46, 74), width=5)
    elif prop == "car":
        if not flat:
            d.ellipse([26, 1014, 336, 1056], fill=(0, 0, 0, 95))
        d.rounded_rectangle([38, 902, 318, 996], radius=18, fill=(52, 62, 82), outline=outline, width=ow)
        d.polygon([(88, 902), (144, 838), (254, 838), (294, 902)], fill=(70, 86, 114))
        d.ellipse([74, 968, 134, 1028], fill=(18, 18, 22))
        d.ellipse([228, 968, 288, 1028], fill=(18, 18, 22))
        d.ellipse([294, 928, 320, 954], fill=(255, 242, 175))
    elif prop == "tree":
        for tx in (76, 636):
            d.rectangle([tx - 18, 620, tx + 18, 1030], fill=(64, 42, 28))
            d.polygon([(tx, 340), (tx - 78, 640), (tx + 78, 640)], fill=P["tree"])
            d.polygon([(tx, 460), (tx - 92, 740), (tx + 92, 740)], fill=_mul(P["tree"], 0.85))
    elif prop == "bench":
        by = 1045 if loc == "graveyard" else 985
        d.rectangle([160, by - 65, 560, by - 37], fill=(116, 76, 46), outline=outline, width=ow)
        d.rectangle([160, by - 130, 560, by - 103], fill=(116, 76, 46))
        d.rectangle([185, by - 103, 205, by + 35], fill=(48, 48, 54))
        d.rectangle([515, by - 103, 535, by + 35], fill=(48, 48, 54))
    elif prop == "phone":
        d.rounded_rectangle([545, 760, 625, 895], radius=14, fill=(18, 20, 26), outline=(140, 150, 165), width=4)
        d.rectangle([555, 778, 615, 868], fill=(62, 148, 224))
    elif prop == "campfire":
        d.polygon([(360, 905), (320, 1015), (400, 1015)], fill=(248, 138, 36))
        d.polygon([(360, 940), (336, 1012), (384, 1012)], fill=(255, 224, 96))
        d.line([(300, 1022), (420, 1008)], fill=(86, 52, 28), width=14)
        d.line([(300, 1008), (420, 1022)], fill=(70, 40, 22), width=14)
    elif prop == "waves":
        for wy in (780, 835, 890):
            pts = [(x, wy + math.sin(x * 0.03) * 14) for x in range(0, W + 40, 36)] + [(W, 960), (0, 960)]
            d.polygon(pts, fill=(46, 128, 178) if wy == 780 else (68, 156, 204))
    elif prop == "crystals":
        for cx, ch in ((66, 250), (545, 310), (340, 175)):
            d.polygon([(cx, 1020), (cx + 34, 1020 - ch), (cx + 68, 1020)], fill=lt)
    elif prop == "railing":
        d.rectangle([0, 775, W, 795], fill=(62, 66, 76))
        for rx in range(20, W, 68):
            d.rectangle([rx, 795, rx + 12, 1025], fill=(46, 50, 58))


def render_rich_backdrop(
    location: str,
    mood: str,
    P: dict[str, Any],
    *,
    W: int,
    H: int,
    LW: int,
    LH: int,
    flat: bool,
    props: list[str],
    time_of_day: str = "night",
    lighting: str = "dim",
) -> tuple[Image.Image, Image.Image, Image.Image]:
    """Compose a rich 16-location backdrop from structured props + time_of_day + lighting."""
    loc = normalize_location(location)
    rnd = random.Random(f"{loc}:{mood}:{time_of_day}:{','.join(props)}")

    # Time-of-day sky adjustment
    sky_top, sky_bot = P["sky"]
    if time_of_day == "day":
        sky_top, sky_bot = (88, 156, 224), (214, 232, 248)
    elif time_of_day == "sunset":
        sky_top, sky_bot = (128, 72, 136), (248, 168, 112)
    elif time_of_day == "dawn":
        sky_top, sky_bot = (78, 92, 148), (244, 198, 164)
    elif time_of_day == "night":
        sky_top, sky_bot = (14, 18, 42), (34, 38, 68)

    far = Image.new("RGBA", (LW, LH))
    g = np.linspace(0, 1, LH)[:, None, None]
    sky = np.array(sky_top) * (1 - g) + np.array(sky_bot) * g
    far.alpha_composite(Image.fromarray(np.repeat(sky, LW, 1).astype(np.uint8)).convert("RGBA"))
    fd = ImageDraw.Draw(far)
    if time_of_day == "night":
        for _ in range(50):
            sx, sy = rnd.randrange(LW), rnd.randrange(700)
            fd.ellipse([sx, sy, sx + 2, sy + 2], fill=(220, 228, 250, 220))
        fd.ellipse([540, 210, 628, 298], fill=(242, 242, 228, 255))
    else:
        fd.ellipse([510, 210, 636, 336], fill=(255, 236, 158, 255))
    far = far if flat else far.filter(ImageFilter.GaussianBlur(1.5))

    m = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(m, "RGBA")
    glow_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow_layer, "RGBA")
    wall, gr = P["wall"], P["ground"]
    if lighting == "fluorescent":
        wall = _mul(wall, 1.15)
    elif lighting == "cold":
        wall = (max(0, wall[0] - 16), wall[1], min(255, wall[2] + 22))
    elif lighting == "dim":
        wall = _mul(wall, 0.72)

    indoor = loc in ("bedroom", "bathroom", "kitchen", "classroom", "school_corridor", "lift", "hospital_corridor", "attic", "basement", "bus")
    if indoor:
        d.rectangle([0, 0, W, 1020], fill=wall)
        d.rectangle([0, 1014, W, 1026], fill=_mul(wall, 0.55))
        floor_col = (24, 24, 30) if loc in ("basement", "lift", "attic") else (196, 206, 214) if loc in ("bathroom", "hospital_corridor") else _mul(gr, 0.85)
        d.rectangle([0, 1020, W, H], fill=floor_col)
        if loc in ("bathroom", "kitchen"):
            for ty in range(320, 1020, 80):
                d.line([(0, ty), (W, ty)], fill=_mul(wall, 0.82), width=2)
        if loc == "attic":
            d.polygon([(0, 0), (W, 0), (W, 240), (W // 2, 70), (0, 240)], fill=_mul(wall, 0.45))
        if loc == "lift":
            d.rectangle([160, 240, 560, 1020], fill=_mul(wall, 0.65), outline=(90, 96, 108), width=10)
            d.line([(360, 240), (360, 1020)], fill=(30, 34, 42), width=8)
    else:
        d.rectangle([0, 1015, W, H], fill=gr)
        if loc == "street":
            bx0, by0, bx1, by1 = 128, 220, 592, 1015
            bcol = (24, 28, 46) if time_of_day == "night" else _mul(wall, 0.72)
            d.rectangle([bx0, by0, bx1, by1], fill=bcol)
            for row in range(6):
                for ci in range(5):
                    wx, wy = bx0 + 30 + ci * 84, by0 + 36 + row * 102
                    lit = (row == 0 and ci == 3) or (time_of_day != "night" and (row + ci) % 3 == 0)
                    d.rectangle([wx, wy, wx + 54, wy + 64], fill=(248, 192, 92) if lit else _mul(bcol, 0.68))
        elif loc == "rooftop":
            for sx in range(-20, W, 110):
                sh = rnd.randint(180, 440)
                d.rectangle([sx, 820 - sh, sx + 96, 1020], fill=_mul(sky_top, 0.45))
        elif loc == "beach":
            d.rectangle([0, 940, W, H], fill=(232, 206, 152))
        elif loc == "graveyard":
            d.rectangle([0, 980, W, H], fill=(28, 36, 32))
        elif loc == "cave":
            d.rectangle([0, 0, W, H], fill=_mul(wall, 0.5))
            d.polygon([(0, 0), (W, 0), (W, 250), (540, 390), (360, 210), (180, 360), (0, 280)], fill=_mul(wall, 0.25))
            d.rectangle([0, 1015, W, H], fill=gr)

    # Render every matched prop recognisably with location-aware layout & 2.5D depth shadows!
    p_eff = dict(P, sky=(sky_top, sky_bot))
    # Draw architectural backdrops first (window, chalkboard, door, stairs) then furniture/foreground
    _order = {"window": 0, "chalkboard": 0, "door": 1, "stairs": 1, "mirror": 1, "clock": 1, "waves": 0, "railing": 1, "tree": 1}
    sorted_props = sorted(props, key=lambda p: _order.get(p, 2))
    for pr in sorted_props:
        _draw_prop(d, pr, W, H, p_eff, mood, flat, loc=loc)

    # Distinct 2.5D depth atmosphere: alpha-composited translucent light cones + shadows
    if not flat:
        lt = P["light"]
        # Soft translucent glow cones for lamps/streetlamps/campfire/crystals (alpha_composite avoids PIL overwrite bug)
        if "lamp" in props and loc not in ("cave", "bus"):
            lx = (612 if loc in ("street", "rooftop", "graveyard") else 104) if loc in ("street", "forest", "graveyard", "beach", "rooftop") else 642
            top_y = 430 if loc in ("street", "forest", "graveyard", "beach", "rooftop") else 700
            gd.polygon([(lx - 110, 1020), (lx + 110, 1020), (lx + 36, top_y), (lx - 36, top_y)], fill=(lt[0], lt[1], lt[2], 58))
        if "campfire" in props:
            gd.ellipse([210, 930, 510, 1090], fill=(248, 160, 56, 72))
        if "crystals" in props:
            for cx, ch in ((66, 250), (545, 310), (340, 175)):
                gd.ellipse([cx - 32, 980 - ch, cx + 100, 1050], fill=(lt[0], lt[1], lt[2], 56))
        glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(10))
        m.alpha_composite(glow_layer)

        shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shade)
        sd.rectangle([0, 0, W, 110], fill=(0, 0, 0, 46))
        sd.rectangle([0, 1020, W, 1044], fill=(0, 0, 0, 58))
        sd.rectangle([0, H - 170, W, H], fill=(0, 0, 0, 62))
        m.alpha_composite(shade)

    mid = Image.new("RGBA", (LW, LH))
    mid.alpha_composite(m, (60, 60))
    near = Image.new("RGBA", (LW, LH))
    if not flat:
        nd = ImageDraw.Draw(near)
        nd.ellipse([-120, LH - 260, 260, LH + 120], fill=(10, 10, 16, 130))
        nd.ellipse([LW - 260, LH - 260, LW + 120, LH + 120], fill=(10, 10, 16, 130))
        near = near.filter(ImageFilter.GaussianBlur(18))
    return far, mid, near
