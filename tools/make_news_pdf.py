#!/usr/bin/env python3
"""Set the newsflash 'The Lantern Herald' — one A4 page, written by hand.

The words are not written here. They are written by the keeper in
`data/herald.json`: a headline, a deck, six short happenings and the one thread
to watch. This tool only sets them in type, in the manner of the old chronicles —
black and white with a royal-blue header — and renders the page preview the Hall
of Records shows.

Why by hand: a harvest can fetch a scroll, but fetching does not write a
sentence. The newsflash is the Core's own voice, so it is written by the keeper,
never drawn from a feed and never part of the six-hour run.

    python3 tools/make_news_pdf.py

Writes:
  assets/The-Lantern-Herald.pdf   (exactly one A4 page)
  assets/herald-page-1.jpg        (page preview for the Hall)

Fonts are the free ones the broadsheet always used (IM Fell English, Cinzel,
both OFL). They are downloaded once into /tmp/fonts if absent; without them the
page is still set, in DejaVu Serif.
"""

import json
import os
import sys
import urllib.request
from pathlib import Path

from reportlab.lib.colors import HexColor, black
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
COPY = ROOT / "data" / "herald.json"
OUT = ROOT / "assets" / "The-Lantern-Herald.pdf"
PREVIEW = ROOT / "assets" / "herald-page-1.jpg"
FONT_DIR = Path(os.environ.get("AXEON_FONT_DIR", "/tmp/fonts"))

# Free display/body faces, with system fallbacks so the page is always set.
FONT_SOURCES = {
    "Display.ttf": "ofl/cinzel/Cinzel%5Bwght%5D.ttf",
    "Body.ttf": "ofl/imfellenglish/IMFeENrm28P.ttf",
    "BodyItalic.ttf": "ofl/imfellenglish/IMFeENit28P.ttf",
}
SYSTEM_SERIF = Path("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf")
SYSTEM_SERIF_BOLD = Path("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf")

W, H = A4
M = 36.0
CW = W - 2 * M
GUTTER = 16.0
COL = (CW - GUTTER) / 2.0
COL_X = [M, M + COL + GUTTER]

BLUE = HexColor("#153A8C")      # royal blue — the header band only
INK = HexColor("#111111")
GREY = HexColor("#5A5A5A")
WASH = HexColor("#F1F1F1")


# --------------------------------------------------------------------------- #
# Type
# --------------------------------------------------------------------------- #

def fetch_font(name, repo_path):
    """One face from google/fonts (OFL) into the font directory."""
    target = FONT_DIR / name
    if target.exists() and target.stat().st_size > 1000:
        return target
    try:
        FONT_DIR.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(
            f"https://api.github.com/repos/google/fonts/contents/{repo_path}",
            headers={"Accept": "application/vnd.github.raw",
                     "User-Agent": "Axeon-Core-Herald"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = resp.read()
        if len(data) < 1000:
            raise ValueError("short read")
        target.write_bytes(data)
        return target
    except Exception as exc:  # noqa: BLE001 — offline is allowed; fall back
        print(f"  ! could not fetch {name}: {exc}", file=sys.stderr)
        return None


def register_fonts():
    """Cinzel for display, DejaVu Serif for body (plain figures, easy reading),
    IM Fell English italic for the deck."""
    display = fetch_font("Display.ttf", FONT_SOURCES["Display.ttf"]) or SYSTEM_SERIF_BOLD
    deck = fetch_font("BodyItalic.ttf", FONT_SOURCES["BodyItalic.ttf"]) or SYSTEM_SERIF
    body = SYSTEM_SERIF if SYSTEM_SERIF.exists() else SYSTEM_SERIF_BOLD
    body = fetch_font("Body.ttf", FONT_SOURCES["Body.ttf"]) if not body.exists() else body
    bold = SYSTEM_SERIF_BOLD if SYSTEM_SERIF_BOLD.exists() else body

    pdfmetrics.registerFont(TTFont("Body", str(body)))
    pdfmetrics.registerFont(TTFont("BodyItalic", str(deck)))
    pdfmetrics.registerFont(TTFont("Display", str(display)))
    pdfmetrics.registerFont(TTFont("BodyBold", str(bold)))
    return {"display": "Display", "body": "Body", "bold": "BodyBold", "italic": "BodyItalic"}


FONTS = {}


def Y(top):
    """Distance from the top of the page -> PDF y coordinate."""
    return H - top


def width(text, font, size, tracking=0.0):
    w = pdfmetrics.stringWidth(text, font, size)
    return w + tracking * max(0, len(text) - 1)


def wrap(text, font, size, max_width, tracking=0.0):
    words = text.split()
    lines, cur = [], ""
    for word in words:
        trial = (cur + " " + word).strip()
        if width(trial, font, size, tracking) <= max_width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def draw_tracked(c, text, font, size, x, top, tracking=0.0, color=INK):
    c.setFillColor(color)
    c.setFont(font, size)
    for ch in text:
        c.drawString(x, Y(top), ch)
        x += pdfmetrics.stringWidth(ch, font, size) + tracking


def draw_centred(c, text, font, size, top, tracking=0.0, color=INK):
    total = width(text, font, size, tracking)
    draw_tracked(c, text, font, size, (W - total) / 2.0, top, tracking, color)


def rule(c, top, x0=M, x1=W - M, weight=0.8, color=INK):
    c.setStrokeColor(color)
    c.setLineWidth(weight)
    c.line(x0, Y(top), x1, Y(top))


def fit_headline(c, text, top, max_width, max_size, min_size):
    """Largest size (with a little tracking) at which the headline holds 1–3 lines."""
    size = max_size
    while size > min_size:
        lines = wrap(text, FONTS["display"], size, max_width, tracking=size * 0.03)
        if len(lines) <= 3 and all(
            width(ln, FONTS["display"], size, size * 0.03) <= max_width for ln in lines
        ):
            return size, lines
        size -= 1.0
    return min_size, wrap(text, FONTS["display"], min_size, max_width, min_size * 0.03)


# --------------------------------------------------------------------------- #
# The page
# --------------------------------------------------------------------------- #

def masthead(c, copy):
    """Royal-blue band: the paper's name, its edition, and the date line."""
    band_h = 96.0
    c.setFillColor(BLUE)
    c.rect(0, H - band_h, W, band_h, stroke=0, fill=1)
    c.setFillColor(HexColor("#D9E1F6"))
    c.setFont(FONTS["bold"], 7.4)
    c.drawCentredString(W / 2.0, H - 22, copy.get("kicker", "").upper())

    draw_centred(c, "THE LANTERN HERALD", FONTS["display"], 40, 72, tracking=5.2,
                 color=HexColor("#FFFFFF"))
    c.setFillColor(HexColor("#D9E1F6"))
    c.setFont(FONTS["bold"], 7.0)
    c.drawString(M, H - 86, copy.get("edition", "").upper())

    # The dateline sits under the band, so the two never meet.
    c.setFillColor(INK)
    c.setFont(FONTS["bold"], 6.6)
    c.drawString(M, Y(band_h + 13), copy.get("dateline", "").upper())
    rule(c, band_h + 18, weight=0.6)
    return band_h + 32.0


def set_page(c, copy):
    """Set one page. Returns nothing; raises if the copy cannot be held on it."""
    top = masthead(c, copy)

    # Headline
    size, lines = fit_headline(c, copy["headline"], top, CW, 50, 26)
    y = top + size * 0.92
    for line in lines:
        draw_tracked(c, line, FONTS["display"], size, M, y, tracking=size * 0.03)
        y += size * 1.06

    # Deck
    y += 4
    deck_size = 13.2
    for line in wrap(copy["deck"], FONTS["italic"], deck_size, CW):
        c.setFillColor(INK)
        c.setFont(FONTS["italic"], deck_size)
        c.drawString(M, Y(y), line)
        y += deck_size * 1.22

    y += 6
    rule(c, y, weight=1.6)
    rule(c, y + 3.2, weight=0.5)
    y += 18

    # Reserve the foot: the watch box, then the footline.
    foot_top = H - 52.0
    watch_lines = wrap(copy["watch"]["text"], FONTS["body"], 10.2, CW - 28)
    watch_h = 18 + 14 + len(watch_lines) * 12.4 + 10
    col_top = y
    col_bottom = foot_top - watch_h - 16
    column_height = col_bottom - col_top
    if column_height < 120:
        raise SystemExit("The headline and deck leave no room for the happenings; shorten them.")

    # The happenings, measured first so the two columns can be balanced.
    body_size = 9.8
    lead = body_size * 1.28
    title_size = 12.4
    blocks = []
    for item in copy["items"]:
        title_lines = wrap(item["title"], FONTS["display"], title_size, COL)
        text_lines = wrap(item["text"], FONTS["body"], body_size, COL)
        height = 9.0 + len(title_lines) * title_size * 1.1 + 2.0 + len(text_lines) * lead + 11.0
        blocks.append((item, title_lines, text_lines, height))

    total = sum(b[3] for b in blocks)
    if total > column_height * 2:
        raise SystemExit(
            f"The happenings need {total - column_height * 2:.0f}pt more room than one page "
            "holds. Shorten a happening in data/herald.json."
        )

    # Choose the split that balances the two columns best.
    best_split, best_gap = len(blocks), None
    running = 0.0
    for i, block in enumerate(blocks):
        running += block[3]
        if i + 1 == len(blocks):
            break
        gap = abs(running - (total - running))
        if running <= column_height and best_gap is None or gap < (best_gap or 1e9):
            if running <= column_height and (best_gap is None or gap < best_gap):
                best_split, best_gap = i + 1, gap

    columns = [blocks[:best_split], blocks[best_split:]]
    for index, column in enumerate(columns):
        x = COL_X[index]
        cursor = col_top
        for item, title_lines, text_lines, _ in column:
            draw_tracked(c, item.get("tag", ""), FONTS["bold"], 6.6, x, cursor,
                         tracking=1.1, color=GREY)
            cursor += 10.5
            for line in title_lines:
                c.setFillColor(INK)
                c.setFont(FONTS["display"], title_size)
                c.drawString(x, Y(cursor), line)
                cursor += title_size * 1.12
            cursor += 2.4
            for line in text_lines:
                c.setFillColor(INK)
                c.setFont(FONTS["body"], body_size)
                c.drawString(x, Y(cursor), line)
                cursor += lead
            cursor += 12.0

    # One rule between the columns, and the measure above them.
    c.setStrokeColor(HexColor("#C9C9C9"))
    c.setLineWidth(0.5)
    c.line(M + COL + GUTTER / 2.0, Y(col_top - 6), M + COL + GUTTER / 2.0, Y(col_bottom))

    # The one to watch
    box_top = col_bottom + 8
    c.setFillColor(WASH)
    c.rect(M, Y(box_top + watch_h), CW, watch_h, stroke=0, fill=1)
    c.setFillColor(BLUE)
    c.rect(M, Y(box_top + watch_h), 4.5, watch_h, stroke=0, fill=1)
    draw_tracked(c, copy["watch"]["title"], FONTS["bold"], 8.2, M + 14, box_top + 17,
                 tracking=1.4, color=BLUE)
    c.setFillColor(INK)
    ty = box_top + 32
    for line in watch_lines:
        c.setFont(FONTS["body"], 10.2)
        c.drawString(M + 14, Y(ty), line)
        ty += 12.4

    # Foot
    rule(c, foot_top, weight=0.8)
    c.setFillColor(INK)
    c.setFont(FONTS["italic"], 8.2)
    c.drawString(M, Y(foot_top + 11), copy.get("byline", ""))
    c.setFont(FONTS["bold"], 6.8)
    c.drawRightString(W - M, Y(foot_top + 11), "ONE PAGE · NO MORE · THE HALL OF RECORDS")
    c.setFont(FONTS["bold"], 6.2)
    c.drawString(M, Y(foot_top + 22), "THE LANTERN HERALD · SET BY HAND BY THE KEEPER OF THE CORE")
    c.drawRightString(W - M, Y(foot_top + 22), copy.get("writtenAt", ""))
    if ty > H - 26:
        raise SystemExit("The watch note runs into the footline; shorten it in data/herald.json.")


def render_preview():
    """Render page one to the JPG the Hall shows. Optional: pypdfium2 + Pillow."""
    try:
        import pypdfium2 as pdfium
        from PIL import Image
    except ImportError:
        print("  ! pypdfium2/Pillow not installed — kept the old preview", file=sys.stderr)
        return
    pdf = pdfium.PdfDocument(str(OUT))
    if len(pdf) != 1:
        raise SystemExit(f"The Herald must be one page; this file has {len(pdf)}.")
    page = pdf[0]
    image = page.render(scale=190 / 72).to_pil().convert("RGB")
    image.save(PREVIEW, "JPEG", quality=82, optimize=True, progressive=True)
    print(f"Wrote {PREVIEW.relative_to(ROOT)} ({image.width}x{image.height})")


def main():
    if not COPY.exists():
        raise SystemExit(f"No newsflash copy at {COPY.relative_to(ROOT)}")
    copy = json.loads(COPY.read_text(encoding="utf-8"))
    for key in ("headline", "deck", "items", "watch"):
        if key not in copy:
            raise SystemExit(f"{COPY.relative_to(ROOT)} is missing '{key}'")
    if len(copy["items"]) > 6:
        raise SystemExit("One page holds at most six happenings; cut the rest.")

    FONTS.update(register_fonts())

    c = canvas.Canvas(str(OUT), pagesize=A4)
    c.setTitle("The Lantern Herald — the news of two kingdoms, told short")
    c.setAuthor("The Hall of Records · AXEON CORE")
    c.setSubject("One-page newsflash, written by the keeper of the Core")
    set_page(c, copy)
    c.save()
    print(f"Wrote {OUT.relative_to(ROOT)} (one A4 page)")
    render_preview()


if __name__ == "__main__":
    main()
