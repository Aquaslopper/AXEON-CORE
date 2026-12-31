#!/usr/bin/env python3
"""Build the two-page A4 broadsheet 'The Lantern Herald' from AXEON CORE records.

Black and white with a royal blue header, in a classic fantasy / Heroes of Might
and Magic III illustrated-chronicle mood. Text is written fresh for readers who
know nothing about either kingdom; facts follow records/Erathor.md,
records/Alderich.md and data/worlds.json.
"""

import os
from PIL import Image, ImageEnhance
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, white, black
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_DIR = "/tmp/fonts"
# Deployed with the Hall of Records: the Pages workflow copies assets/ into _site/.
OUT = os.path.join(ROOT, "assets", "The-Lantern-Herald.pdf")
TMP = "/tmp/herald"
os.makedirs(TMP, exist_ok=True)

# Fonts (OFL: IM Fell English, Cinzel — fetched from google/fonts)
pdfmetrics.registerFont(TTFont("Body", f"{FONT_DIR}/IMFellEnglish-Regular.ttf"))
pdfmetrics.registerFont(TTFont("BodyItalic", f"{FONT_DIR}/IMFellEnglish-Italic.ttf"))
pdfmetrics.registerFont(TTFont("Display", f"{FONT_DIR}/Cinzel-Black.ttf"))
pdfmetrics.registerFont(TTFont("Caps", f"{FONT_DIR}/Cinzel-Bold.ttf"))

W, H = A4
M = 34.0
CW = W - 2 * M
GUTTER = 14.0
COL = (CW - 2 * GUTTER) / 3.0
COL_X = [M, M + COL + GUTTER, M + 2 * (COL + GUTTER)]

BLUE = HexColor("#153A8C")   # royal blue — header only
INK = HexColor("#111111")
GREY = HexColor("#F1F1F1")
MIDGREY = HexColor("#666666")

LEAD = 11.4
BODY_SIZE = 9.1


def Y(top):
    """Convert distance-from-top to PDF y coordinate."""
    return H - top


def wrap(text, font, size, width):
    """Greedy word wrap using real font metrics."""
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(trial, font, size) <= width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_centered(c, text, font, size, top, color=INK, tracking=0):
    c.setFillColor(color)
    c.setFont(font, size)
    if tracking:
        total = sum(pdfmetrics.stringWidth(ch, font, size) for ch in text) + tracking * (len(text) - 1)
        x = (W - total) / 2.0
        for ch in text:
            c.drawString(x, Y(top), ch)
            x += pdfmetrics.stringWidth(ch, font, size) + tracking
    else:
        c.drawCentredString(W / 2.0, Y(top), text)


def draw_fit_centered(c, text, font, max_size, top, max_width=CW, min_size=11, tracking=0, color=INK):
    size = max_size
    while size > min_size:
        w = sum(pdfmetrics.stringWidth(ch, font, size) for ch in text) + tracking * (len(text) - 1)
        if w <= max_width:
            break
        size -= 0.5
    draw_centered(c, text, font, size, top, color=color, tracking=tracking)
    return size


def rule(c, top, x0=M, x1=W - M, width=0.8, color=INK):
    c.setStrokeColor(color)
    c.setLineWidth(width)
    c.line(x0, Y(top), x1, Y(top))


def double_rule(c, top, x0=M, x1=W - M):
    rule(c, top, x0, x1, 1.4)
    rule(c, top + 3.2, x0, x1, 0.5)


def ornament(c, top, x0=M, x1=W - M):
    """Classic engraved diamond divider."""
    mid = (x0 + x1) / 2.0
    c.setStrokeColor(INK)
    c.setLineWidth(0.6)
    c.line(x0, Y(top), mid - 12, Y(top))
    c.line(mid + 12, Y(top), x1, Y(top))
    c.setFillColor(INK)
    p = c.beginPath()
    p.moveTo(mid, Y(top) - 3.6)
    p.lineTo(mid + 4.5, Y(top))
    p.lineTo(mid, Y(top) + 3.6)
    p.lineTo(mid - 4.5, Y(top))
    p.close()
    c.drawPath(p, fill=1, stroke=0)
    for dx in (-10, 10):
        c.circle(mid + dx, Y(top), 1.0, fill=1, stroke=0)


def blue_masthead(c, page):
    """Full-bleed royal blue header — the only colour in the document."""
    h = 98 if page == 1 else 70
    c.setFillColor(BLUE)
    c.rect(0, Y(h), W, h, fill=1, stroke=0)
    c.setStrokeColor(white)
    c.setLineWidth(0.7)

    if page == 1:
        draw_centered(c, "EXTRA! EXTRA!   ·   BREAKING NEWS FROM BOTH SIDES OF THE WESTERN SEA",
                      "Caps", 8.0, 14, color=white, tracking=1.0)
        draw_fit_centered(c, "THE LANTERN HERALD", "Display", 34, 48, max_width=CW + 20, tracking=0.8, color=white)
        c.line(M, Y(61), W - M, Y(61))
        draw_centered(c, "BLOOMMOON 412 FY · ERATHOR     •     SEEDMOON, YEAR 413 · ALDERICH     •     PRICE: ONE MEASURE OF FEN OIL",
                      "Caps", 7.4, 75, color=white, tracking=0.3)
    else:
        draw_centered(c, "THE LANTERN HERALD", "Display", 21, 23, color=white, tracking=0.8)
        c.line(M, Y(43), W - M, Y(43))
        draw_centered(c, "PAGE TWO · THE FAR SHORE · THE WAR OF WORDS · SEEDMOON, YEAR 413",
                      "Caps", 7.9, 56, color=white, tracking=0.7)


def prep_band(src_name, out_name, aspect=2.58, top_frac=0.14):
    """Grayscale + contrast crop of a generated illustration for the hero band."""
    im = Image.open(os.path.join(ROOT, "assets", src_name)).convert("L")
    w, h = im.size
    th = int(w / aspect)
    top = int((h - th) * top_frac)
    im = im.crop((0, top, w, top + th))
    im = ImageEnhance.Contrast(im).enhance(1.12)
    path = os.path.join(TMP, out_name)
    im.save(path)
    return path


def hero(c, path, top, height, caption):
    c.setFillColor(GREY)
    c.rect(M, Y(top + height), CW, height, fill=1, stroke=0)
    c.drawImage(path, M, Y(top + height), width=CW, height=height, preserveAspectRatio=True, anchor="c")
    c.setStrokeColor(INK)
    c.setLineWidth(1.0)
    c.rect(M, Y(top + height), CW, height, fill=0, stroke=1)
    c.setFillColor(INK)
    c.setFont("BodyItalic", 8.2)
    lines = wrap(caption, "BodyItalic", 8.2, CW - 14)
    for i, ln in enumerate(lines):
        c.drawString(M + 4, Y(top + height + 11 + i * 10.3), "•  " + ln if i == 0 else "   " + ln)
    return top + height + 11 + len(lines) * 10.3


def wrap_with_dropcap(para, size, width, dc_width, n_indent=3):
    """Wrap first n lines at reduced width to make room for a drop cap, rest at full width."""
    words = para.split()
    lines, cur = [], ""
    for w in words:
        limit = width - dc_width if len(lines) < n_indent else width
        trial = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(trial, "Body", size) <= limit or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def flow_columns(c, paragraphs, x_positions, top, bottom, drop_cap=None,
                 size=BODY_SIZE, leading=LEAD, gap=4.2):
    """Flow lines evenly across columns with a drop cap in the first column."""
    dc_w = pdfmetrics.stringWidth(drop_cap, "Display", 30) + 5 if drop_cap else 0
    lines = []  # (text, is_indented, gap_after)
    for idx, para in enumerate(paragraphs):
        body = para[1:] if (idx == 0 and drop_cap and para[0] == drop_cap) else para
        wrapped = (wrap_with_dropcap(body, size, COL, dc_w, 3)
                   if idx == 0 and drop_cap else wrap(body, "Body", size, COL))
        for j, ln in enumerate(wrapped):
            indent = idx == 0 and drop_cap and j < 3
            lines.append((ln, indent, gap if j == len(wrapped) - 1 else 0.0))

    n = len(x_positions)
    content_h = sum(leading + after for _, _, after in lines)
    # Even split by content height, not by the physical height of a column.
    target = content_h / n

    def draw_line(idx, col_idx, y):
        ln, indent, _after = lines[idx]
        x = x_positions[col_idx]
        if col_idx == 0 and indent and drop_cap and y == top:
            c.setFillColor(INK)
            c.setFont("Display", 32)
            c.drawString(x, Y(y + 24.0), drop_cap)
        c.setFillColor(INK)
        c.setFont("Body", size)
        c.drawString(x + (dc_w if indent else 0), Y(y), ln)
        return y + leading + _after

    def is_good_break(j):
        t = lines[j][0].rstrip()
        return lines[j][2] > 0 or t.endswith((".", "!", "?", '."', '?"', ".'"))

    col_idx = 0
    y = top
    i = 0
    while i < len(lines):
        ln, indent, after = lines[i]
        step = leading + after
        if y + size > bottom:
            if col_idx < n - 1:
                col_idx += 1
                y = top
                continue
            raise RuntimeError(f"Text overflow on page at y={y:.1f} (bottom {bottom})")
        need_break = (y - top + step > target and col_idx < n - 1)
        if need_break:
            # Prefer breaking at a sentence end or paragraph gap within 5 lines.
            # Lines up to that break are drawn in this column first (never skipped).
            break_at = i
            for j in range(i, min(i + 5, len(lines))):
                if is_good_break(j):
                    if j > i:
                        needed = sum(leading + lines[k][2] for k in range(i, j + 1))
                        if y - top + needed <= (bottom - top):
                            break_at = j + 1
                    break
            if break_at == i:
                col_idx += 1
                y = top
                continue
            while i < break_at:
                y = draw_line(i, col_idx, y)
                i += 1
            col_idx += 1
            y = top
            continue
        y = draw_line(i, col_idx, y)
        i += 1
    print(f"  flowed {len(lines)} lines into {n} cols; last col ends at y={y:.1f} (bottom {bottom})")


def fact_box(c, x, top, width, height, title, body_lines, dark=False):
    """Boxed fact card with a black title bar, sized for short punchy lines."""
    c.setFillColor(INK if dark else GREY)
    c.rect(x, Y(top + height), width, height, fill=1, stroke=0)
    bar_h = 17
    c.setFillColor(INK)
    c.rect(x, Y(top + bar_h), width, bar_h, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Caps", 7.4)
    c.drawCentredString(x + width / 2.0, Y(top + 5.8), title)
    c.setStrokeColor(INK)
    c.setLineWidth(1.0)
    c.rect(x, Y(top + height), width, height, fill=0, stroke=1)

    fg = white if dark else INK
    c.setFillColor(fg)
    y = top + bar_h + 5
    fs, lh = 7.7, 8.8
    for item in body_lines:
        if isinstance(item, tuple):
            label, rest = item
            ls = wrap(label + rest, "Body", fs, width - 13)
            for j, ln in enumerate(ls):
                if y + fs > top + height - 2:
                    raise RuntimeError(f"Fact box '{title}' overflow at {y:.1f}")
                c.setFont("Caps" if j == 0 and ln.startswith(label) else "Body", fs)
                c.drawString(x + 6.5, Y(y), ln)
                y += lh
        else:
            ls = wrap(item, "Body", fs, width - 18)
            for j, ln in enumerate(ls):
                if y + fs > top + height - 2:
                    raise RuntimeError(f"Fact box '{title}' overflow at {y:.1f}")
                c.setFont("Body", fs)
                c.drawString(x + 6.5, Y(y), ("– " if j == 0 else "  ") + ln)
                y += lh
        y += 0.9


def folio(c, page):
    rule(c, 824, M, W - M, 0.5)
    c.setFillColor(INK)
    c.setFont("Caps", 7.2)
    c.drawString(M, Y(830), "THE LANTERN HERALD  ·  SPECIAL EDITION FROM THE HALL OF RECORDS")
    c.drawRightString(W - M, Y(830), f"— {page} —")


# ---------------------------------------------------------------------------
# COPY — written for readers who know nothing; facts from the Core records.
# ---------------------------------------------------------------------------

P1_HEAD = "THE KING'S NAME IS BURNING OUT!"
P1_SUB = "61 LANTERNS. ONE MISSING KING. A 62ND MARK NO ONE WILL CLAIM."
P1_DECK = ("For three years the holy lamps of Aurenhold have burned on the name of a king who rode away "
           "and never came back. Now that royal name is nearly spent — and a secret stair under "
           "Dragonspire Barrow has given the court a shock it cannot explain.")
P1_BYLINE_L = "SPECIAL DISPATCH FROM AURENHOLD"
P1_BYLINE_R = "BLOOMMOON, 412 FY · HIGH ASSIZE SUMMER TERM"
P1_CAPTION = ("THE ROAD BELOW: 108 steps down to the first landing. Sixty-one cut marks stand on the wall, "
              "and a sixty-second has been begun. The shadow on the stone did not move when the lamp moved.")

P1_STORY = [
    "For three years the great lanterns of Aurenhold have been going out. The people call it the Dimming. "
    "It began in 409 FY, the year King Therion II rode to Dragonspire Barrow and never came home.",

    "Today his throne is still empty. His son, Prince Rowan, is only nine. Queen-Regent Elira rules in his name. "
    "Across the border, Duke Cassian of the Ashen Marches has built a new garrison wall and asks a question that "
    "shakes the court: a throne three years empty is empty.",

    "The High Assize answered this Bloommoon with a locked door. The judges refused to name a new king. They sealed "
    "the succession papers under their seal, kept the Regency, protected the boy, and left the search for "
    "Therion open until the stair below the Barrow is walked lower. Their word for the missing king is delayed. "
    "Not dead. Not king. Delayed.",

    "Now the frightening secret. In Erathor, a name is fuel. The temple's book keeps the mountain road lit by "
    "speaking the King's name into lamp after lamp. But a name spent is spent, not borrowed. The sixty-first "
    "lamp's entry has begun to run an hour behind its lighter. The royal name is nearly gone. And the book has "
    "already written a sixty-second page.",

    "So the Assize ordered a new lamp filled with common fen oil, with no royal name spoken to its wick. It stands "
    "in the Lantern Quarter tonight, burning on oil alone. The judges also opened the Roll of Unclaimed Hands — "
    "a book for strange lines that appear in the ledgers and no one will claim.",

    "Because strange lines keep appearing. A second hand writes ahead of the road-lighters in the temple book, "
    "and takes a small, precious memory as its price. Wren Halloway paid with the sound of the harbour bells. Another "
    "reading cost the sound of thaw-water under ice. The handwriting looks like that of Brenna Marlow, an "
    "explorer who rode to Dragonspire Barrow and was never seen again.",

    "Then three walkers — Wren Halloway, Perrin Ash and Saren Voss — went down in daylight with an oil lamp and "
    "no name at all. They counted 108 steps to the first landing. The air changed at step 61. Sixty-one cut marks "
    "stood on the wall, and a sixty-second had been begun. From the water they lifted a small clay tree and crown. "
    "And a dark shadow stood on the stone that did not move when the lamp moved.",

    "No one has claimed that sixty-second mark. No one has walked below the first landing. Across the Western Sea, "
    "however, another kingdom has already hired a crew to try.",
]

P1_BOXES = [
    ("THE 108-STEP STAIR", [
        "108 steps counted to the first landing.",
        "The air changes at the sixty-first step.",
        "61 cut marks complete; a 62nd begun.",
        "A clay tree-and-crown pulled from the water.",
        "A shadow that stays still when the lamp moves.",
    ]),
    ("WHO'S WHO, PLAIN WORDS", [
        "ERATHOR: lights going out; Aurenhold.",
        "ALDERICH: dead armies stir; Alderhelm.",
        "NAME: magic fuel in Erathor.",
        "RUNE: binding law in Alderich.",
    ]),
    ("DON'T MISS PAGE TWO", [
        "A magic lantern asked for one word: 'A name.'",
        "King Aldric IV said no.",
        "Three sealed scrolls came back with secret words inside.",
        "Full story on page two.",
    ]),
]

P2_HEAD = 'THE WHITE FLAME ASKED FOR "A NAME"!'
P2_SUB = "KING ALDRIC IV SAID NO — AND STARTED A WAR OF WORDS ACROSS THE SEA"
P2_DECK = ("At the Hollow Quay, a strange lantern leaned south, then west, then burned white. The answer was one "
           "word. What followed: hidden writing inside unbroken wax seals, an empty coin chest, an army of dead "
           "turning west, and a quest to walk the most dangerous stair in two kingdoms.")
P2_BYLINE_L = "SPECIAL DISPATCH FROM ALDERHELM & THE HOLLOW QUAY"
P2_BYLINE_R = "SEEDMOON, YEAR 413 OF THE FOURTH AGE"
P2_CAPTION = ("THE FAR LANTERN AT THE HOLLOW QUAY: its flame leaned south, then west, then burned white. "
              "Behind it came the Grey Gull — a ship with no crew aboard.")

P2_STORY = [
    "King Aldric IV stood at the Hollow Quay in Stormhaven and asked a strange lantern one plain question: "
    "What do you want? The flame leaned south. Then west. Then it turned white. Beside it, a boy with a black "
    "scale spoke one word: A name.",

    "Alderich's king said no. In his realm, names are not fuel. They are bound by the Rune of Aldur, the sacred "
    "law that forbids spending a name or calling one in, and holds every name bound until its debt is paid. "
    "Aldric gave no royal name, asked no second question, and left 5,300 Crowns of debt uncalled. He put the "
    "lantern in joint custody — with Avran of Aurenhold, a keeper from the kingdom across the sea.",

    "This is not an army. It is a sentence, declared the Hall of the Sun. The open letter was nailed to the gates "
    "of Alderhelm and sent west aboard the Grey Gull, a ship that came back with no crew. Alderich's judges "
    "barred foreign words, prices, oaths and spell-names from its binding books. Western scrolls must now be read "
    "aloud before witnesses. No one from across the sea will write Alderich's law.",

    "Then the seals failed. Three official copies came home with their wax unbroken and new words written inside: "
    "the Westward Lamps charge, the harbour reeve's coastal roll, and the watch roll from the Last Gate. Every "
    "added line ended the same way — entered, not spent. Someone is writing inside sealed scrolls, and no one "
    "can yet say who.",

    "This Seedmoon the Hall struck back. Every count from across the sea is now weighed twice and entered once: "
    "agreed, unweighed, or refused. Figures may travel; foreign sentences must be labelled and kept out of the "
    "Rune. Walking copies are numbered, sealed at both ends and witnessed. And the secret handwriting? The judges "
    "did not erase it. They entered it.",

    "They also opened the Hollow Quay Register, a weekly bell rung for the last message answered from the west. "
    "Erathor had answered one moon late. Alderich will not be left waiting again. Both kingdoms' books now carry "
    "the same debt: 1,800 Crowns bound in the Rune for three lost lives, disputed and unpaid.",

    "The danger at home is closer than any spy. In the Mournlands, ash-fires stand in ranks at Barrowgate. "
    "Grey-cloth hobgoblins carry a bone crown below the Anvil Gate. On the night the Grey Gull came in, the dead "
    "turned west. The royal coin chest stands at zero, and the Iron Crown is still lost.",

    "So Alderich posted a quest: take the first cog west, walk the Lantern Road to Dragonspire Barrow, and count "
    "the stair that goes down and west. Carry a lamp lit at a hearth-fire and a bound name to keep, not to finish. "
    "Answer four questions with numbers only. Bring back a Fenling clay tree-and-crown whole. Pay: food and oil, "
    "or 400 Crowns of Nightscale silver if taken openly. No royal name for fuel. No second question to the lantern.",
]

P2_BOXES = [
    ("SEALED, THEN GLOSSED", [
        "3 wax-sealed scrolls came back altered.",
        "New words inside all three.",
        "Each ended: 'entered, not spent.'",
        "Judges entered them, not erased.",
        "Far counts now weighed twice.",
    ]),
    ("THE MOURNLANDS", [
        "Ash-fires stand in ranks at Barrowgate.",
        "Grey-cloth hobgoblins bear a bone crown.",
        "On the night the Grey Gull came in, the dead turned west.",
        "Royal coin chest: zero. Iron Crown: lost.",
    ]),
    ("WHAT HAPPENS NEXT?", [
        "Who is writing inside unbroken wax seals?",
        "What waits below the first landing?",
        "Whose name does the Far Lantern want?",
        "Both watches are ringing. The record stays open.",
    ]),
]


def build_page1(c):
    blue_masthead(c, 1)
    double_rule(c, 102)
    draw_centered(c, "VOL. I · NO. 1   —   SPECIAL TWO-PAGE EDITION   —   THE TWO CROWNS, THE ROAD BELOW & THE WAR OF WORDS",
                  "Caps", 7.4, 116, tracking=0.2)

    draw_fit_centered(c, P1_HEAD, "Display", 25.0, 145, tracking=0.4)
    draw_fit_centered(c, P1_SUB, "Caps", 10.8, 168, tracking=0.5)

    c.setFillColor(INK)
    c.setFont("BodyItalic", 10.4)
    y = 186
    for ln in wrap(P1_DECK, "BodyItalic", 10.4, CW - 30):
        c.drawCentredString(W / 2.0, Y(y), ln)
        y += 13.0

    ornament(c, 214)
    c.setFillColor(INK)
    c.setFont("Caps", 7.5)
    c.drawString(M, Y(226), P1_BYLINE_L)
    c.drawRightString(W - M, Y(226), P1_BYLINE_R)
    rule(c, 233, width=0.6)

    band = prep_band("news-stair-below.png", "stair-band.png", aspect=CW / 180.0, top_frac=0.28)
    after = hero(c, band, 240, 180, P1_CAPTION)

    top = after + 6
    bottom = 738
    print("P1 body", top, "->", bottom)
    flow_columns(c, P1_STORY, COL_X, top, bottom, drop_cap="F", size=9.4, leading=11.7)

    for i, (title, lines) in enumerate(P1_BOXES):
        fact_box(c, COL_X[i], 746, COL, 72, title, lines)

    folio(c, 1)


def build_page2(c):
    blue_masthead(c, 2)
    double_rule(c, 74)
    draw_centered(c, "VOL. I · NO. 1   —   THE FAR SHORE ANSWERS   —   A SENTENCE, NOT AN ARMY",
                  "Caps", 7.4, 88, tracking=0.2)

    draw_fit_centered(c, P2_HEAD, "Display", 24.0, 116, tracking=0.35)
    draw_fit_centered(c, P2_SUB, "Caps", 10.3, 142, tracking=0.4)

    c.setFillColor(INK)
    c.setFont("BodyItalic", 10.3)
    y = 159
    for ln in wrap(P2_DECK, "BodyItalic", 10.3, CW - 24):
        c.drawCentredString(W / 2.0, Y(y), ln)
        y += 12.8

    ornament(c, 201)
    c.setFillColor(INK)
    c.setFont("Caps", 7.5)
    c.drawString(M, Y(213), P2_BYLINE_L)
    c.drawRightString(W - M, Y(213), P2_BYLINE_R)
    rule(c, 220, width=0.6)

    band = prep_band("news-far-lantern.png", "lantern-band.png", aspect=CW / 180.0, top_frac=0.02)
    after = hero(c, band, 227, 180, P2_CAPTION)

    top = after + 6
    bottom = 738
    print("P2 body", top, "->", bottom)
    flow_columns(c, P2_STORY, COL_X, top, bottom, drop_cap="K", size=9.4, leading=11.7)

    for i, (title, lines) in enumerate(P2_BOXES):
        fact_box(c, COL_X[i], 746, COL, 72, title, lines, dark=(i == 2))

    folio(c, 2)


def main():
    global c
    c = canvas.Canvas(OUT, pagesize=A4)
    c.setTitle("The Lantern Herald — Breaking News from Erathor and Alderich")
    c.setAuthor("The Hall of Records · AXEON CORE")
    c.setSubject("Two-page A4 broadsheet from the two fantasy kingdoms")
    build_page1(c)
    c.showPage()
    build_page2(c)
    c.showPage()
    c.save()
    print("Wrote", OUT)


if __name__ == "__main__":
    main()
