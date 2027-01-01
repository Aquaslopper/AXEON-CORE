#!/usr/bin/env python3
"""Build the Axeon Core World Hex Map from the hand-kept coordinate sheet.

A handcrafted tool, run by the keeper — never by the six-hour harvest. It reads
data/world_coordinates.md — the sheet the keeper writes by hand — validates every
L(x,y) -> W(X,Y) -> Grid(col,row) -> Axial(q,r) projection mathematically, and
outputs:
  - assets/axeon-world-hex-map.svg   (deterministic vector hex map)
  - assets/axeon-world-hex-map.png   (2x-supersampled raster map via Pillow)
  - data/world_map.json              (machine-readable hex & landmark dataset)

Never invents coordinates; data/world_coordinates.md is the sole source of truth.
When a kingdom fixes a new place, the keeper writes it into that sheet and runs
this tool again by hand.

    python3 tools/build_world_map.py
"""

import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHEET_PATH = ROOT / "data" / "world_coordinates.md"
OUT_SVG = ROOT / "assets" / "axeon-world-hex-map.svg"
OUT_PNG = ROOT / "assets" / "axeon-world-hex-map.png"
OUT_JSON = ROOT / "data" / "world_map.json"

COLS = 90
ROWS = 35
STEP = 4.0
ROW_H = 3.4641  # STEP * sqrt(3) / 2

# --------------------------------------------------------------------------- #
# Parse & verify the hand-kept coordinate sheet
# --------------------------------------------------------------------------- #

ENTRY_RE = re.compile(
    r"\[([A-Za-z0-9_]+):\s+"
    r"(?:L\((\d+),(\d+)\)\s*\|\s*)?"
    r"W\((\d+),(\d+)\)\s*\|\s*"
    r"Grid\((\d+),(\d+)\)\s*\|\s*"
    r"Axial\((-?\d+),(-?\d+)\)\s*\|\s*"
    r"([^\]]+)\]"
)


def parse_section(text, tag):
    m = re.search(rf"<{tag}>(.*?)</{tag}>", text, re.S)
    return m.group(1) if m else ""


def parse_world_law():
    text = SHEET_PATH.read_text(encoding="utf-8")

    # Verify projection parameters match the coordinate sheet
    proj = parse_section(text, "hex_projection")
    if "WORLD_GRID:90x35_WRAP_X" not in proj or "STEP:4.0" not in proj:
        raise ValueError(f"Unexpected <hex_projection> in {SHEET_PATH.relative_to(ROOT)}: {proj}")

    groups = [
        ("erathor", parse_section(text, "erathor_coordinates")),
        ("alderich", parse_section(text, "alderich_coordinates")),
        ("ocean", parse_section(text, "ocean_and_crossing_coordinates")),
    ]

    places = []
    seen_hex = {}
    for realm, block in groups:
        for m in ENTRY_RE.finditer(block):
            raw_name, lx, ly, wx, wy, gc, gr, aq, ar, notes = m.groups()
            wx, wy = int(wx), int(wy)
            gc, gr, aq, ar = int(gc), int(gr), int(aq), int(ar)
            local = [int(lx), int(ly)] if lx is not None else None

            # Verify exact projection rule from the coordinate sheet
            r_calc = round(wy / ROW_H)
            c_calc = round((wx - (r_calc % 2) * 2.0) / STEP) % COLS
            q_calc = c_calc - ((r_calc - (r_calc % 2)) // 2)
            if (c_calc, r_calc, q_calc, r_calc) != (gc, gr, aq, ar):
                raise ValueError(
                    f"Coordinate mismatch for {raw_name}: "
                    f"declared Grid({gc},{gr}) Axial({aq},{ar}), "
                    f"computed Grid({c_calc},{r_calc}) Axial({q_calc},{r_calc})"
                )
            if local is not None:
                off_x = 220 if realm == "erathor" else 30
                off_y = 10
                if (local[0] + off_x, local[1] + off_y) != (wx, wy):
                    raise ValueError(f"W offset mismatch for {raw_name}: {local} -> ({wx},{wy})")

            if (gc, gr) in seen_hex:
                raise ValueError(f"Hex collision at ({gc},{gr}): {seen_hex[(gc, gr)]} and {raw_name}")
            seen_hex[(gc, gr)] = raw_name

            pretty = raw_name.replace("_", " ")
            if raw_name == "Barrow_Lantern_Knights":
                pretty = "Barrow of Lantern Knights"
            elif raw_name == "Ruins_of_Kharum":
                pretty = "Ruins of Kharum"
            elif raw_name == "Sunken_Temple_of_Vael":
                pretty = "Sunken Temple of Vael"
            elif raw_name == "Sea_Lords_Towers":
                pretty = "Sea-Lords' Towers"

            places.append({
                "id": raw_name.lower(),
                "key": raw_name,
                "name": pretty,
                "realm": realm,
                "local": local,
                "world": [wx, wy],
                "grid": [gc, gr],
                "axial": [aq, ar],
                "notes": notes.strip(),
                "kind": classify_place(raw_name, notes),
            })

    if len(places) != 31:
        raise ValueError(
            f"Expected 31 places from {SHEET_PATH.relative_to(ROOT)}, parsed {len(places)}"
        )
    return places


def classify_place(name, notes):
    low = (name + " " + notes).lower()
    if "capital" in low:
        return "capital"
    if "port" in low or "berth" in low or "quays" in low or "salt_pans" in low:
        return "port"
    if "☠" in notes or "ruin" in name.lower() or "barrow" in name.lower() or "temple" in name.lower() or "mines" in name.lower() or "velmora" in name.lower():
        return "ruin"
    if "meridian" in low or "breakwater" in low or "sea_beacons" in low:
        return "sea_mark"
    if "bridge" in low or "crossing" in low or "ford" in low or "gate" in low:
        return "stronghold"
    return "settlement"


# --------------------------------------------------------------------------- #
# Hex geometry & terrain assignment (90 x 35)
# --------------------------------------------------------------------------- #

def hex_center_w(col, row):
    wx = col * STEP + (STEP * 0.5 if (row & 1) else 0.0)
    wy = row * ROW_H
    return wx, wy


def hex_dist_grid(c1, r1, c2, r2):
    q1 = c1 - ((r1 - (r1 & 1)) // 2)
    q2 = c2 - ((r2 - (r2 & 1)) // 2)
    dq = q1 - q2
    dr = r1 - r2
    return (abs(dq) + abs(dq + dr) + abs(dr)) // 2


def hex_neighbors(c, r):
    if r & 1:
        deltas = [(1, 0), (-1, 0), (0, -1), (1, -1), (0, 1), (1, 1)]
    else:
        deltas = [(1, 0), (-1, 0), (-1, -1), (0, -1), (-1, 1), (0, 1)]
    out = []
    for dc, dr in deltas:
        nc = (c + dc) % COLS
        nr = r + dr
        if 0 <= nr < ROWS:
            out.append((nc, nr))
    return out


def build_terrain(places):
    """Assign deterministic, lore-faithful biome to every hex in 90x35."""
    by_hex = {(p["grid"][0], p["grid"][1]): p for p in places}

    # Pre-seed land envelopes for Valmoran (cols 12..28, rows 8..28)
    # and Aurelian Heartland / Erathor (cols 59..76, rows 5..29).
    terrain = {}

    for r in range(ROWS):
        for c in range(COLS):
            wx, wy = hex_center_w(c, r)
            # Subtle deterministic coast wobble from (c, r)
            wobble = math.sin(c * 0.73 + r * 1.19) * 0.75 + math.cos(c * 1.31 - r * 0.61) * 0.55

            # --- VALMORAN (Alderich) ---
            # Bounded W: Stormhaven/Hollow Quay (~12..14), N: Highcrag (~8),
            # E: Thornwatch/Eastern Ford (~28, unmapped beyond), S: Velmora (~28).
            in_valmoran = False
            if 12 <= c <= 29 and 7 <= r <= 29:
                # Tapered western coastline hugging Stormhaven(14,19), Hollow Quay(12,21), Saltmere(14,25)
                west_edge = 15.2 - 3.2 * math.exp(-((r - 21) / 4.2) ** 2) + 0.5 * wobble
                if r < 11:
                    west_edge += (11 - r) * 1.6
                if r > 26:
                    west_edge += (r - 26) * 0.9
                north_edge = 7.4 + max(0, 22 - c) * 0.35 + 0.4 * wobble
                south_edge = 28.6 - max(0, c - 22) * 0.55 - max(0, 16 - c) * 0.45 + 0.4 * wobble
                east_edge = 28.8 - max(0, 12 - r) * 0.4 - max(0, r - 23) * 0.55 + 0.35 * wobble
                if c >= west_edge and c <= east_edge and r >= north_edge and r <= south_edge:
                    in_valmoran = True

            # --- AURELIAN HEARTLAND (Erathor) ---
            # Bounded W: Gullhaven (~59), N: Dragonspire (~5),
            # NE: Stonebridge/Kharum (~70..73), S: Duskmere (~29), SE: Emberdeep (~76,27)
            in_erathor = False
            if 58 <= c <= 77 and 4 <= r <= 30:
                west_edge = 60.4 - 2.2 * math.exp(-((r - 17) / 3.0) ** 2) + 0.45 * wobble
                if r < 12:
                    west_edge += (12 - r) * 1.15
                if r > 22:
                    west_edge += max(0, r - 24) * 0.45
                north_edge = 4.8 + max(0, 68 - c) * 0.45 + max(0, c - 72) * 0.65 + 0.35 * wobble
                south_edge = 29.4 - max(0, 62 - c) * 0.7 + 0.35 * wobble
                east_edge = 75.8 + (1.2 if r >= 22 else 0.0) - max(0, 11 - r) * 0.55 + 0.35 * wobble
                if c >= west_edge and c <= east_edge and r >= north_edge and r <= south_edge:
                    in_erathor = True

            # Force all land places onto land
            if (c, r) in by_hex and by_hex[(c, r)]["realm"] in ("erathor", "alderich"):
                if by_hex[(c, r)]["realm"] == "alderich":
                    in_valmoran = True
                else:
                    in_erathor = True

            if in_valmoran:
                # Assign Valmoran biomes
                if (c, r) in ((23, 14), (22, 13), (22, 14), (23, 13)):
                    biome = "lake"  # Lake Mirrormere
                elif r >= 25 or (r == 24 and 16 <= c <= 22):
                    biome = "mournlands"  # The Mournlands & Barrowgate border
                elif r <= 11 and c >= 21:
                    biome = "ashen_peaks"  # Ashen Marches / Highcrag / Ironhold
                elif r <= 12 and c >= 18:
                    biome = "mountains"
                elif c >= 25 and 13 <= r <= 21:
                    biome = "forest"  # Thornwood (Alderich)
                elif c == 24 and 15 <= r <= 20:
                    biome = "forest"
                elif c in (28, 29) and 14 <= r <= 20:
                    biome = "forest"
                elif (c, r) in ((19, 16), (18, 20), (20, 23), (18, 17), (19, 18), (17, 18), (20, 15), (17, 16)):
                    biome = "farmland"
                elif c <= 14:
                    biome = "coast_plains"
                else:
                    biome = "plains"
                terrain[(c, r)] = biome
            elif in_erathor:
                # Assign Erathor biomes
                if r <= 8 and 66 <= c <= 72:
                    biome = "snow_peaks"  # Storm Peaks & Dragonspire
                elif r <= 11 and 65 <= c <= 73:
                    biome = "mountains"  # Storm Peaks / Kharum / Ironvein
                elif c >= 72 and 10 <= r <= 16:
                    biome = "mountains"  # Ironvein Mountains
                elif c >= 72 and r >= 23:
                    biome = "volcanic"  # Ashen Marches / Emberwatch / Emberdeep
                elif r >= 25 and 61 <= c <= 67:
                    biome = "marsh"  # Duskmere & Sunken Temple
                elif 60 <= c <= 64 and 19 <= r <= 24:
                    biome = "forest"  # Thornwood (Erathor)
                elif (c, r) in ((67, 15), (65, 16), (66, 15), (68, 15), (66, 16), (68, 16), (64, 16), (69, 14)):
                    biome = "farmland"
                elif c <= 60 and 15 <= r <= 19:
                    biome = "coast_plains"
                else:
                    biome = "plains"
                terrain[(c, r)] = biome
            else:
                terrain[(c, r)] = "deep_sea"

    # Coastal shoals (sea hexes adjacent to land) + Grey Weed Meridian seam
    for r in range(ROWS):
        for c in range(COLS):
            if terrain[(c, r)] == "deep_sea":
                if any(terrain[n] not in ("deep_sea", "shoal", "grey_sea", "frontier_mist") for n in hex_neighbors(c, r)):
                    terrain[(c, r)] = "shoal"
                elif c in (0, 89) or (c in (1, 88) and 12 <= r <= 22):
                    terrain[(c, r)] = "grey_sea"
                elif c in (29, 30, 77, 78) and 11 <= r <= 24:
                    terrain[(c, r)] = "frontier_mist"

    # Ensure sea_marks stay sea
    for p in places:
        if p["realm"] == "ocean":
            c, r = p["grid"]
            if p["key"] == "Grey_Weed_Meridian":
                terrain[(c, r)] = "grey_sea"
            elif terrain[(c, r)] == "deep_sea":
                terrain[(c, r)] = "shoal"

    return terrain


# --------------------------------------------------------------------------- #
# Arteries (roads, rivers, sea tracks)
# --------------------------------------------------------------------------- #

def build_arteries(places):
    loc = {p["key"]: p["grid"] for p in places}
    return {
        "erathor_roads": [
            [loc["Gullhaven"], [62, 16], loc["Barrow_Lantern_Knights"], loc["Aurenhold"], loc["Stonebridge"]],
            [loc["Stonebridge"], [74, 19], [74, 22], loc["Emberwatch"]],
            [loc["Aurenhold"], loc["Thornrest"], loc["Duskmere"]],
            [loc["Aurenhold"], [67, 11], loc["Highspire"], loc["Dragonspire_Barrow"]],
        ],
        "alderich_roads": [
            [loc["Stormhaven"], [16, 17], loc["Alderhelm"], loc["Hearthcross"], loc["Ravensbridge"], loc["Barrowgate"], loc["Velmora"]],
            [loc["The_Hollow_Quay"], loc["Stormhaven"]],
            [loc["Stormhaven"], loc["Saltmere"]],
            [loc["Alderhelm"], loc["Mirrormere"], loc["Thornwatch"], loc["Eastern_Ford"]],
            [loc["Alderhelm"], [21, 13], loc["Highcrag"], loc["Ironhold"]],
            [loc["Ravensbridge"], loc["Thornhollow"], loc["Eastern_Ford"]],
        ],
        "silverflow_river": [
            loc["Mirrormere"], [21, 16], [19, 18], loc["Ravensbridge"], loc["Silverford"], [17, 24], loc["Saltmere"]
        ],
        "grey_gull_departure": [
            loc["Gullhaven"], loc["West_Breakwater"], [50, 16], [42, 17], [34, 17]
        ],
        "grey_gull_arrival": [
            loc["Grey_Weed_Meridian"], [4, 17], [8, 17], loc["Sea_Lords_Towers"], loc["Stormhaven"], loc["The_Hollow_Quay"]
        ],
    }


# --------------------------------------------------------------------------- #
# Palette & SVG / PNG Renderers
# --------------------------------------------------------------------------- #

BIOME_COLORS = {
    "deep_sea":      ("#162c52", "#224070"),
    "shoal":         ("#22496e", "#36698e"),
    "grey_sea":      ("#2c3e55", "#4c627a"),
    "frontier_mist": ("#1e3354", "#3b5170"),
    "lake":          ("#4b7f9a", "#78adc2"),
    "coast_plains":  ("#b8bd82", "#8e884f"),
    "plains":        ("#a9b375", "#7f8248"),
    "farmland":      ("#c9be74", "#988744"),
    "forest":        ("#5c7747", "#3a4f2d"),
    "marsh":         ("#566d5a", "#384b3c"),
    "mountains":     ("#958773", "#645848"),
    "snow_peaks":    ("#c8c6c2", "#7e7b77"),
    "ashen_peaks":   ("#7a6860", "#4f423d"),
    "volcanic":      ("#674842", "#442c28"),
    "mournlands":    ("#78736c", "#4d4843"),
}


def hex_corners(cx, cy, r_px):
    pts = []
    for i in range(6):
        ang = math.radians(60 * i - 30)
        pts.append((cx + r_px * math.cos(ang), cy + r_px * math.sin(ang)))
    return pts


def write_svg(places, terrain, arteries):
    pad_x, pad_top, pad_bot = 86, 130, 125
    r_px = 16.0
    w_hex = math.sqrt(3) * r_px
    h_step = 1.5 * r_px

    map_w = COLS * w_hex + w_hex * 0.5
    map_h = (ROWS - 1) * h_step + 2 * r_px
    W = int(round(map_w + pad_x * 2))
    H = int(round(map_h + pad_top + pad_bot))

    def px(col, row):
        cx = pad_x + col * w_hex + (w_hex * 0.5 if (row & 1) else 0.0) + w_hex * 0.5
        cy = pad_top + row * h_step + r_px
        return cx, cy

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        f'<rect width="{W}" height="{H}" fill="#0d1730"/>',
        f'<rect x="18" y="18" width="{W-36}" height="{H-36}" fill="#122146" stroke="#d8ad52" stroke-width="3"/>',
        f'<rect x="26" y="26" width="{W-52}" height="{H-52}" fill="none" stroke="#8a6220" stroke-width="1.2"/>',
        f'<text x="{W/2}" y="66" text-anchor="middle" font-family="DejaVu Serif, serif" font-size="30" font-weight="bold" fill="#f7dc93" letter-spacing="4">THE AXEON CORE — HEX ATLAS OF THE TWO KINGDOMS</text>',
        f'<text x="{W/2}" y="94" text-anchor="middle" font-family="DejaVu Serif, serif" font-size="14" fill="#d8c488" font-style="italic">World Grid 90×35 (Pointy-Top Odd-R · Step 4.0 · Axial Origin H(0,0) at W(0,0)) · Hand-kept coords · data/world_coordinates.md</text>',
    ]

    # Hex tiles
    for r in range(ROWS):
        for c in range(COLS):
            cx, cy = px(c, r)
            fill, stroke = BIOME_COLORS[terrain[(c, r)]]
            pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in hex_corners(cx, cy, r_px))
            lines.append(f'<polygon points="{pts}" fill="{fill}" stroke="{stroke}" stroke-width="0.8"/>')

    # Coordinate ticks in SVG
    for c in range(0, COLS, 5):
        cx, _ = px(c, 0)
        lines.append(f'<text x="{cx:.1f}" y="{pad_top-14}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#b8a572">c{c}</text>')
        lines.append(f'<text x="{cx:.1f}" y="{pad_top+map_h+20}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#b8a572">c{c}</text>')
    for r in range(0, ROWS, 5):
        _, cy = px(0, r)
        lines.append(f'<text x="{pad_x-20}" y="{cy+4:.1f}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#b8a572">r{r}</text>')
        lines.append(f'<text x="{pad_x+map_w+20}" y="{cy+4:.1f}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#b8a572">r{r}</text>')

    # Meridian line at col 0
    x0, _ = px(0, 0)
    lines.append(f'<line x1="{x0:.1f}" y1="{pad_top}" x2="{x0:.1f}" y2="{pad_top+map_h}" stroke="#b8cde0" stroke-width="1.8" stroke-dasharray="6,5" opacity="0.8"/>')

    # River & Roads
    def poly_path(seq, stroke, width, dash=""):
        pts = " ".join(f"{px(c,r)[0]:.1f},{px(c,r)[1]:.1f}" for c, r in seq)
        d = f' stroke-dasharray="{dash}"' if dash else ""
        lines.append(f'<polyline points="{pts}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"{d}/>')

    poly_path(arteries["silverflow_river"], "#5fa8c9", 4.0)
    for road in arteries["erathor_roads"] + arteries["alderich_roads"]:
        poly_path(road, "#6e4e21", 2.4, "5,4")
    poly_path(arteries["grey_gull_departure"], "#f7dc93", 2.6, "7,5")
    poly_path(arteries["grey_gull_arrival"], "#f7dc93", 2.6, "7,5")

    # Region titles
    for col, row, txt, fill in [
        (20, 4, "ALDERICH · VALMORAN", "#f5c6aa"),
        (67, 2, "ERATHOR · AURELIAN HEARTLAND", "#f7dc93"),
        (43, 12, "THE GREAT WESTERN SEA", "#8db7db"),
    ]:
        rx, ry = px(col, row)
        lines.append(f'<text x="{rx:.1f}" y="{ry:.1f}" text-anchor="middle" font-family="DejaVu Serif, serif" font-size="16" font-weight="bold" fill="{fill}">{txt}</text>')

    # Markers + labels
    for p in places:
        c, r = p["grid"]
        cx, cy = px(c, r)
        col = "#f7dc93" if p["realm"] == "erathor" else ("#e68e73" if p["realm"] == "alderich" else "#a9d6e5")
        lines.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="5.5" fill="{col}" stroke="#141310" stroke-width="1.6"/>')
        lines.append(f'<text x="{cx:.1f}" y="{cy-11:.1f}" text-anchor="middle" font-family="DejaVu Serif, serif" font-size="10.5" font-weight="bold" fill="#fff6dc" stroke="#0d1730" stroke-width="2.6" paint-order="stroke">{p["name"]} ({c},{r})</text>')

    lines.append("</svg>")
    OUT_SVG.write_text("\n".join(lines), encoding="utf-8")


def render_png(places, terrain, arteries):
    from PIL import Image, ImageDraw, ImageFont

    # 2x supersampled canvas for crisp anti-aliased hexes, lines & labels
    SS = 2
    r_px = 18.0 * SS
    w_hex = math.sqrt(3) * r_px
    h_step = 1.5 * r_px

    pad_x = 100 * SS
    pad_top = 135 * SS
    pad_bot = 145 * SS

    map_w = COLS * w_hex + w_hex * 0.5
    map_h = (ROWS - 1) * h_step + 2 * r_px
    W = int(round(map_w + pad_x * 2))
    H = int(round(map_h + pad_top + pad_bot))

    img = Image.new("RGBA", (W, H), "#0c152b")
    draw = ImageDraw.Draw(img, "RGBA")

    font_title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 30 * SS)
    font_sub = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", 13.5 * SS)
    font_realm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 17 * SS)
    font_lbl_lg = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 12 * SS)
    font_lbl = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 10.5 * SS)
    font_coord = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 8.5 * SS)
    font_axis = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", 10.5 * SS)
    font_legend = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", 12 * SS)

    def px(col, row):
        cx = pad_x + col * w_hex + (w_hex * 0.5 if (row & 1) else 0.0) + w_hex * 0.5
        cy = pad_top + row * h_step + r_px
        return cx, cy

    # Outer ornate HoMM3-style gilded frame
    draw.rectangle([14 * SS, 14 * SS, W - 14 * SS, H - 14 * SS], fill="#122146", outline="#d8ad52", width=3 * SS)
    draw.rectangle([22 * SS, 22 * SS, W - 22 * SS, H - 22 * SS], outline="#8a6220", width=1 * SS)

    # Corner medallions
    for mx, my in [(22 * SS, 22 * SS), (W - 22 * SS, 22 * SS), (22 * SS, H - 22 * SS), (W - 22 * SS, H - 22 * SS)]:
        draw.ellipse([mx - 8 * SS, my - 8 * SS, mx + 8 * SS, my + 8 * SS], fill="#f7dc93", outline="#694515", width=2 * SS)

    # Title cartouche
    title = "THE AXEON CORE — WORLD HEX ATLAS"
    sub = "Grid 90×35 (Pointy-Top Odd-R · Step 4.0 · Row 3.4641) · Axial Origin H(0,0) at W(0,0) · Hand-kept coords · data/world_coordinates.md"
    draw.text((W / 2, 48 * SS), title, fill="#f7dc93", font=font_title, anchor="mm")
    draw.text((W / 2, 82 * SS), sub, fill="#d8c488", font=font_sub, anchor="mm")

    # Map viewport backdrop
    draw.rectangle(
        [pad_x - 8 * SS, pad_top - 8 * SS, pad_x + map_w + 8 * SS, pad_top + map_h + 8 * SS],
        fill="#0e1b38", outline="#b68a39", width=2 * SS
    )

    # Draw all 90x35 hex tiles
    for r in range(ROWS):
        for c in range(COLS):
            cx, cy = px(c, r)
            b = terrain[(c, r)]
            fill, stroke = BIOME_COLORS[b]
            pts = hex_corners(cx, cy, r_px)
            draw.polygon(pts, fill=fill, outline=stroke)

            # Subtle internal biome ornamentation
            if b == "deep_sea" and (c + r) % 7 == 0:
                draw.arc([cx - 6 * SS, cy - 2 * SS, cx + 6 * SS, cy + 4 * SS], 190, 350, fill="#2e568c", width=SS)
            elif b == "grey_sea":
                draw.arc([cx - 6 * SS, cy - 2 * SS, cx + 6 * SS, cy + 4 * SS], 190, 350, fill="#8ca2b8", width=SS)
            elif b == "forest":
                for dx, dy in [(-4, 2), (4, 2), (0, -4)]:
                    tx, ty = cx + dx * SS, cy + dy * SS
                    draw.polygon([(tx, ty - 5 * SS), (tx - 3.5 * SS, ty + 2 * SS), (tx + 3.5 * SS, ty + 2 * SS)], fill="#324824")
            elif b in ("mountains", "snow_peaks", "ashen_peaks", "volcanic"):
                peak_col = "#f0efe9" if b == "snow_peaks" else ("#b54932" if b == "volcanic" else "#4f463a")
                base_col = "#756756" if b != "volcanic" else "#4a302b"
                draw.polygon([(cx, cy - 8 * SS), (cx - 8 * SS, cy + 6 * SS), (cx + 8 * SS, cy + 6 * SS)], fill=base_col, outline="#2a221c")
                draw.polygon([(cx, cy - 8 * SS), (cx - 3.5 * SS, cy - 2 * SS), (cx + 3.5 * SS, cy - 2 * SS)], fill=peak_col)
            elif b == "marsh":
                for dx in (-4, 0, 4):
                    draw.line([(cx + dx * SS, cy + 4 * SS), (cx + dx * SS, cy - 3 * SS)], fill="#2b3d2f", width=SS)
            elif b == "mournlands":
                draw.line([(cx - 4 * SS, cy - 3 * SS), (cx + 4 * SS, cy + 3 * SS)], fill="#4a443e", width=SS)
                draw.line([(cx + 4 * SS, cy - 3 * SS), (cx - 4 * SS, cy + 3 * SS)], fill="#4a443e", width=SS)
            elif b == "farmland":
                for dy in (-3, 0, 3):
                    draw.line([(cx - 5 * SS, cy + dy * SS), (cx + 5 * SS, cy + dy * SS)], fill="#b09f56", width=SS)

    # Coordinate graticule ticks (cols every 5, rows every 5)
    for c in range(0, COLS, 5):
        cx, _ = px(c, 0)
        draw.text((cx, pad_top - 20 * SS), f"c{c}", fill="#d8c488", font=font_axis, anchor="mm")
        draw.text((cx, pad_top + map_h + 20 * SS), f"c{c}", fill="#d8c488", font=font_axis, anchor="mm")
    for r in range(0, ROWS, 5):
        _, cy = px(0, r)
        draw.text((pad_x - 28 * SS, cy), f"r{r}", fill="#d8c488", font=font_axis, anchor="mm")
        draw.text((pad_x + map_w + 28 * SS, cy), f"r{r}", fill="#d8c488", font=font_axis, anchor="mm")

    # Grey-Weed Meridian vertical seam at col 0
    x0, _ = px(0, 0)
    for y in range(int(pad_top), int(pad_top + map_h), 14 * SS):
        draw.line([(x0, y), (x0, min(y + 8 * SS, int(pad_top + map_h)))], fill="#c7dcef", width=2 * SS)

    # Dashed helper
    def draw_dashed_poly(seq, color, width, dash_len=9 * SS, gap_len=6 * SS):
        for i in range(len(seq) - 1):
            x1, y1 = px(*seq[i])
            x2, y2 = px(*seq[i + 1])
            dist = math.hypot(x2 - x1, y2 - y1)
            if dist == 0:
                continue
            ux, uy = (x2 - x1) / dist, (y2 - y1) / dist
            pos = 0.0
            while pos < dist:
                end = min(pos + dash_len, dist)
                draw.line([(x1 + ux * pos, y1 + uy * pos), (x1 + ux * end, y1 + uy * end)], fill=color, width=width)
                pos += dash_len + gap_len

    # Silverflow river
    river_pts = [px(c, r) for c, r in arteries["silverflow_river"]]
    draw.line(river_pts, fill="#4f9cc2", width=4 * SS, joint="curve")

    # Kingdom roads
    for road in arteries["erathor_roads"] + arteries["alderich_roads"]:
        draw_dashed_poly(road, "#5e3e16", 3 * SS, 7 * SS, 5 * SS)
        draw_dashed_poly(road, "#e3ca8e", 1 * SS, 7 * SS, 5 * SS)

    # Grey Gull Ocean Crossing Tracks + Sea Route Callouts
    draw_dashed_poly(arteries["grey_gull_departure"], "#f7dc93", 3 * SS, 10 * SS, 6 * SS)
    draw_dashed_poly(arteries["grey_gull_arrival"], "#f7dc93", 3 * SS, 10 * SS, 6 * SS)
    ax, ay = px(34, 17)
    draw.polygon([(ax - 10 * SS, ay), (ax + 2 * SS, ay - 6 * SS), (ax + 2 * SS, ay + 6 * SS)], fill="#f7dc93")
    draw.text((ax + 85 * SS, ay + 18 * SS), "Westbound Grey Gull (crosses Meridian 0/90)", fill="#f7dc93", font=font_sub, anchor="mm", stroke_width=2 * SS, stroke_fill="#0d1730")
    bx, by = px(8, 17)
    draw.text((bx - 22 * SS, by - 18 * SS), "Landfall from West →", fill="#f7dc93", font=font_sub, anchor="mm", stroke_width=2 * SS, stroke_fill="#0d1730")

    # Region & Ocean banners
    draw.text(px(20, 4), "ALDERICH · VALMORAN", fill="#f5c6aa", font=font_realm, anchor="mm")
    draw.text(px(67, 2), "ERATHOR · AURELIAN HEARTLAND", fill="#f7dc93", font=font_realm, anchor="mm")
    draw.text(px(43, 11), "THE GREAT WESTERN SEA", fill="#8db7db", font=font_realm, anchor="mm")
    draw.text(px(43, 13), "(Tidewater–Stormreach Crossing · Cols 29–58 & 77–10)", fill="#7ea5c7", font=font_sub, anchor="mm")
    draw.text(px(5, 7), "WRAPPED", fill="#8db7db", font=font_sub, anchor="mm")
    draw.text(px(5, 9), "WESTERN SEA", fill="#8db7db", font=font_sub, anchor="mm")
    draw.text(px(83, 7), "EASTERN HORIZON", fill="#7e94ad", font=font_sub, anchor="mm")
    draw.text(px(83, 9), "(wraps to col 0)", fill="#7e94ad", font=font_sub, anchor="mm")

    # Label placement offsets cleanly outside markers (negative dy puts text+coord well above dot)
    LABEL_OFFSETS = {
        "The_Lamp_Shore": (-14, -28),
        "Mirrormere": (32, 16),
        "Stormhaven": (-34, -22),
        "The_Hollow_Quay": (-36, 20),
        "Saltmere": (-28, 22),
        "Highcrag": (-8, -28),
        "Ironhold": (36, -18),
        "Thornwatch": (38, -16),
        "Eastern_Ford": (42, 14),
        "Thornhollow": (-26, 20),
        "Alderhelm": (0, -28),
        "Ravensbridge": (-38, 16),
        "Silverford": (34, 16),
        "Barrowgate": (38, 14),
        "Velmora": (-14, 24),
        "Highspire": (-36, 10),
        "Dragonspire_Barrow": (16, -28),
        "Ruins_of_Kharum": (48, -12),
        "Aurenhold": (14, -28),
        "Barrow_Lantern_Knights": (-48, 20),
        "Gullhaven": (-26, -26),
        "West_Breakwater": (-40, -24),
        "Sea_Lords_Towers": (-32, -24),
        "Grey_Weed_Meridian": (58, 22),
        "Stonebridge": (40, -16),
        "Thornrest": (-32, 20),
        "Duskmere": (-34, -18),
        "Sunken_Temple_of_Vael": (36, 22),
        "Emberwatch": (38, -18),
        "Emberdeep_Mines": (34, 22),
    }

    # Draw markers first, then subtle leader lines + labels on top
    for p in places:
        c, r = p["grid"]
        cx, cy = px(c, r)
        kind = p["kind"]
        if p["realm"] == "erathor":
            fill = "#f7dc93"
        elif p["realm"] == "alderich":
            fill = "#e68e73"
        else:
            fill = "#a9d6e5"

        dx, dy = LABEL_OFFSETS.get(p["key"], (0, -26))
        if abs(dx) >= 24 or abs(dy) >= 22:
            draw.line([(cx, cy), (cx + dx * 0.55 * SS, cy + dy * 0.55 * SS)], fill=(216, 196, 136, 150), width=SS)

        if kind == "capital":
            draw.ellipse([cx - 9.5 * SS, cy - 9.5 * SS, cx + 9.5 * SS, cy + 9.5 * SS], fill=fill, outline="#141310", width=2 * SS)
            draw.ellipse([cx - 4 * SS, cy - 4 * SS, cx + 4 * SS, cy + 4 * SS], fill="#8b222b")
        elif kind == "ruin":
            pts = [(cx, cy - 8.5 * SS), (cx + 8.5 * SS, cy), (cx, cy + 8.5 * SS), (cx - 8.5 * SS, cy)]
            draw.polygon(pts, fill="#382528", outline=fill)
        elif kind == "sea_mark":
            draw.ellipse([cx - 6.5 * SS, cy - 6.5 * SS, cx + 6.5 * SS, cy + 6.5 * SS], fill="#14244c", outline=fill, width=2 * SS)
        else:
            draw.ellipse([cx - 7 * SS, cy - 7 * SS, cx + 7 * SS, cy + 7 * SS], fill=fill, outline="#141310", width=2 * SS)

    # Labels with dark halo for readability
    for p in places:
        c, r = p["grid"]
        cx, cy = px(c, r)
        dx, dy = LABEL_OFFSETS.get(p["key"], (0, -26))
        lx, ly = cx + dx * SS, cy + dy * SS
        fnt = font_lbl_lg if p["kind"] == "capital" else font_lbl
        txt_col = "#fff5d6" if p["realm"] == "erathor" else ("#ffd8cc" if p["realm"] == "alderich" else "#cce8f4")
        draw.text((lx, ly), p["name"], fill=txt_col, font=fnt, anchor="mm", stroke_width=3.5 * SS, stroke_fill="#0d1730")
        coord_tag = f"({c},{r})"
        draw.text((lx, ly + 11.5 * SS), coord_tag, fill="#c7b88d", font=font_coord, anchor="mm", stroke_width=2.5 * SS, stroke_fill="#0d1730")

    # Compass rose in the open sea (col 43, row 25)
    rcx, rcy = px(43, 25)
    cr = 32 * SS
    draw.ellipse([rcx - cr, rcy - cr, rcx + cr, rcy + cr], fill=(16, 32, 66, 210), outline="#d8ad52", width=2 * SS)
    draw.polygon([(rcx, rcy - cr + 3 * SS), (rcx - 5 * SS, rcy), (rcx + 5 * SS, rcy)], fill="#f7dc93")
    draw.polygon([(rcx, rcy + cr - 3 * SS), (rcx - 5 * SS, rcy), (rcx + 5 * SS, rcy)], fill="#8a6220")
    draw.polygon([(rcx - cr + 3 * SS, rcy), (rcx, rcy - 5 * SS), (rcx, rcy + 5 * SS)], fill="#b89352")
    draw.polygon([(rcx + cr - 3 * SS, rcy), (rcx, rcy - 5 * SS), (rcx, rcy + 5 * SS)], fill="#b89352")
    draw.text((rcx, rcy - cr - 11 * SS), "N", fill="#f7dc93", font=font_lbl_lg, anchor="mm")
    draw.text((rcx, rcy + cr + 11 * SS), "S", fill="#d8c488", font=font_lbl, anchor="mm")
    draw.text((rcx - cr - 11 * SS, rcy), "W", fill="#d8c488", font=font_lbl, anchor="mm")
    draw.text((rcx + cr + 11 * SS, rcy), "E", fill="#d8c488", font=font_lbl, anchor="mm")

    # Legend bar in footer (centered evenly across the frame)
    ly = H - 68 * SS
    legend_items = [
        ("Capital", "#f7dc93", "capital"),
        ("Erathor", "#f7dc93", "settlement"),
        ("Alderich", "#e68e73", "settlement"),
        ("Ruin / Barrow", "#382528", "ruin"),
        ("Sea Meridian / Tower", "#a9d6e5", "sea_mark"),
        ("Road / Grey Gull Track", "#e3ca8e", "route"),
    ]
    spacing_1 = map_w / len(legend_items)
    for idx, (label, col, kind) in enumerate(legend_items):
        ix = pad_x + idx * spacing_1 + 16 * SS
        if kind == "capital":
            draw.ellipse([ix - 8.5 * SS, ly - 8.5 * SS, ix + 8.5 * SS, ly + 8.5 * SS], fill=col, outline="#141310", width=2 * SS)
            draw.ellipse([ix - 3.5 * SS, ly - 3.5 * SS, ix + 3.5 * SS, ly + 3.5 * SS], fill="#8b222b")
        elif kind == "ruin":
            draw.polygon([(ix, ly - 7.5 * SS), (ix + 7.5 * SS, ly), (ix, ly + 7.5 * SS), (ix - 7.5 * SS, ly)], fill=col, outline="#f7dc93")
        elif kind == "sea_mark":
            draw.ellipse([ix - 6.5 * SS, ly - 6.5 * SS, ix + 6.5 * SS, ly + 6.5 * SS], fill="#14244c", outline=col, width=2 * SS)
        elif kind == "route":
            draw.line([(ix - 10 * SS, ly), (ix + 10 * SS, ly)], fill="#f7dc93", width=3 * SS)
        else:
            draw.ellipse([ix - 6.5 * SS, ly - 6.5 * SS, ix + 6.5 * SS, ly + 6.5 * SS], fill=col, outline="#141310", width=2 * SS)
        draw.text((ix + 16 * SS, ly), label, fill="#f4e4bc", font=font_legend, anchor="lm")

    # Biome swatches on second legend row
    ly2 = H - 36 * SS
    swatches = [
        ("Crownlands", "farmland"),
        ("Plains", "plains"),
        ("Thornwood", "forest"),
        ("Storm Peaks", "snow_peaks"),
        ("Ironvein / Peaks", "mountains"),
        ("Ashen Marches", "volcanic"),
        ("Duskmere", "marsh"),
        ("Mournlands", "mournlands"),
        ("Mirrormere / River", "lake"),
        ("Western Sea", "deep_sea"),
    ]
    spacing_2 = map_w / len(swatches)
    for idx, (label, bkey) in enumerate(swatches):
        sx = pad_x + idx * spacing_2 + 16 * SS
        fill, stroke = BIOME_COLORS[bkey]
        draw.rectangle([sx - 9 * SS, ly2 - 7 * SS, sx + 9 * SS, ly2 + 7 * SS], fill=fill, outline=stroke, width=SS)
        draw.text((sx + 16 * SS, ly2), label, fill="#d8c488", font=font_legend, anchor="lm")

    # Downsample 2x -> 1x with Lanczos for crisp typography & lines
    final = img.resize((W // SS, H // SS), Image.Resampling.LANCZOS).convert("RGB")
    final.save(OUT_PNG, "PNG", optimize=True)
    print(f"Wrote {OUT_PNG.relative_to(ROOT)} ({final.width}x{final.height})")


def main():
    places = parse_world_law()
    terrain = build_terrain(places)
    arteries = build_arteries(places)

    OUT_SVG.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

    write_svg(places, terrain, arteries)
    print(f"Wrote {OUT_SVG.relative_to(ROOT)}")

    render_png(places, terrain, arteries)

    # Build compact JSON dataset for the Hall of Records web UI
    grid_rows = []
    for r in range(ROWS):
        grid_rows.append([terrain[(c, r)] for c in range(COLS)])

    payload = {
        "source": "data/world_coordinates.md",
        "projection": {
            "type": "POINTY_TOP_ODD_R",
            "cols": COLS,
            "rows": ROWS,
            "wrapX": True,
            "step": STEP,
            "rowHeight": ROW_H,
            "axialOrigin": [0, 0],
        },
        "places": places,
        "arteries": arteries,
        "biomes": {k: {"fill": v[0], "stroke": v[1]} for k, v in BIOME_COLORS.items()},
        "grid": grid_rows,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_JSON.relative_to(ROOT)} ({len(places)} places, {COLS}x{ROWS} hexes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
