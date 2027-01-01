# AXEON CORE

The heart of two fantasy worlds. It keeps their record, mirrors their scrolls, and indexes them.

## The two kingdoms

| Kingdom | World | Website |
|---|---|---|
| **Erathor** — *the lanterns are going out* | [Aquaslopper/Erathor](https://github.com/Aquaslopper/Erathor) | [aquaslopper.github.io/Erathor](https://aquaslopper.github.io/Erathor/) |
| **Alderich** — *the Mournlands stir again* | [Aquaslopper/Alderich](https://github.com/Aquaslopper/Alderich) | [aquaslopper.github.io/Alderich](https://aquaslopper.github.io/Alderich/) |

## What lives here

**Kept by the harvest** — automatic, every six hours, never hand-written:

- [`tools/harvest.py`](tools/harvest.py) — reads both worlds (newest scrolls, commits, notices, shelves) without ever writing to them.
- [`data/news.json`](data/news.json) — the latest news read from both worlds: newly written scrolls (title, summary, date) ranked ahead of incidental edits, new scrolls since the last harvest, shelf inventory, and notices. The Hall opens with a single **Happenings from the Two Worlds** feed built from this.
- [`data/erathor.json`](data/erathor.json) and [`data/alderich.json`](data/alderich.json) — the mirror of each world's own archive: every scroll's title and summary, its tables, lists and maps, and every thread it marks *unresolved*, grouped by the world's own shelves.
- [`data/index/erathor.json`](data/index/erathor.json) and [`data/index/alderich.json`](data/index/alderich.json) — **Stage II, the index**: every scroll as one entry (title, category from the world's own shelf, path, short summary, the date it was last heard from). Categories are discovered from the shelves, never hard-coded. The Hall's **The Index** view reads them.

**Made by hand** — the keeper's own work, never run by the harvest, the schedule, or the Pages workflow:

- [`data/herald.json`](data/herald.json) — the words of **The Lantern Herald**: a headline, a deck, six short happenings and the one thread to watch. Written by the keeper, because fetching a scroll does not write a sentence.
- [`tools/make_news_pdf.py`](tools/make_news_pdf.py) — sets that copy into `assets/The-Lantern-Herald.pdf`: **one A4 page**, a short newsflash in plain words, black & white with a royal-blue header. Also renders `assets/herald-page-1.jpg`, the preview the Hall shows.
- [`data/world_coordinates.md`](data/world_coordinates.md) — the hand-kept coordinate sheet: every fixed place of both kingdoms, its four coordinate systems, and the projection rule.
- [`tools/build_world_map.py`](tools/build_world_map.py) — draws the World Hex Map from that sheet (`assets/axeon-world-hex-map.svg`, `…png`, `data/world_map.json`). A new place is written into the sheet by the keeper and the map is redrawn by the keeper.
- [`data/worlds.json`](data/worlds.json) — the curated digest: each world's age, crown, crisis, canon anchors, chronology, shelves, the Core's own hand-recorded turns, and the current Conflict dossier.
- [`records/`](records/) — the record of both worlds: their canon, their present state, and every turn of their growth.

**The rest:**

- [`AGENTS.md`](AGENTS.md) — this repository's own agent guide: the tale, and how a keeper works. Not a law over either world; each kingdom keeps its own `AGENTS.md`.
- [`docs/ARCHIVE-PLAN.md`](docs/ARCHIVE-PLAN.md) — how the record grows from dispatches into an index and, later, a per-world wiki.
- [`tasks/seed.md`](tasks/seed.md) — the single world-agnostic seed given to an agent in each world to start a self-sustaining loop of growth.
- [`site/`](site/) — the **Hall of Records**: a fantasy-style chronicle website with the newest turns first. Its ten views: the Hall itself, a deep folio for each kingdom, **The Conflict** (the current cross-sea situation, with both kingdoms' positions, a timeline, source-linked intelligence, and open questions), **The Chronicle** (a news desk with a merged feed and a search across the whole record), **The Herald** (the one-page newsflash, with its preview, an embedded reader and a download), **The Index** (every scroll of both worlds, browsable by its own category), **The Twin Crowns** (the two worlds compared side by side), **World Atlas**, and **The Law** (the rules, the files, and the handcrafted tools). The painted panorama also opens **The Conflict**.
- [`assets/`](assets/) — painted banners of both capitals for the Hall of Records, the *Lantern Herald* page preview, the hex atlas, and [`assets/The-Lantern-Herald.pdf`](assets/The-Lantern-Herald.pdf) itself (the Pages workflow deploys `assets/`, so the newsflash lives there with its preview).

## The rules

1. **One record, never written into a world.** The Core reads both kingdoms, mirrors their scrolls, keeps their index, and never changes a word inside either world. Each kingdom keeps its own `AGENTS.md`; there is no sealed law and no hash to check.
2. **The worlds know none of this.** To them the Axeon Core is only the fairytale told in their own `AGENTS.md`. Never bring this repo's name, links, records, or notes into a world.
3. **Each world lives its own life.** Its people, gods, maps, and chronicles are maintained inside its own world, by its own agents, in its own voice.
4. **Here we keep the record.** The harvest keeps the mirrors and the index fresh; the keeper writes by hand what no harvest can: the newsflash, the map, and the Core's own turns.

## Open the Hall of Records

Live at **https://aquaslopper.github.io/AXEON-CORE/** — deployed from `main` by [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which also harvests news from both worlds every six hours (and on every manual run).

### Keeping the webpage up to date

Three steps — running the harvest alone is not enough:

1. **Run the harvest** — pulls the latest scrolls, shelves and notices from both worlds into `data/news.json`, `data/erathor.json`, `data/alderich.json` and `data/index/`. This happens automatically every six hours, but it only mirrors what the worlds already wrote.
2. **Make the handcrafted things** — write the newsflash in `data/herald.json` and set it with `tools/make_news_pdf.py`; add any new place to `data/world_coordinates.md` and redraw the atlas with `tools/build_world_map.py`. Neither is automated: fetching a scrolls's words does not write a newsflash, and no harvest finds a coordinate.
3. **Update the handwritten record** — the curated information in [`data/worlds.json`](data/worlds.json) (turns, crises, canon anchors, timeline entries, and the current Conflict dossier) and the matching chronicle lines in [`records/`](records/) are *not* generated by the harvest. They must be written by the Core's keeper whenever a meaningful turn takes place.

In short: the harvest keeps the mirrors and the index fresh; the keeper keeps the record, the newsflash and the map alive. Both must happen before pushing to `main`.

To harvest by hand:

```bash
GITHUB_TOKEN="$GH_TOKEN" python3 tools/harvest.py
```

To set the newsflash and redraw the map by hand:

```bash
python3 tools/make_news_pdf.py      # data/herald.json -> assets/The-Lantern-Herald.pdf (one page)
python3 tools/build_world_map.py    # data/world_coordinates.md -> the hex atlas
```

To preview locally, from the repository root:

```bash
python3 -m http.server 8000
```

Then open `/site/`.

*The axe rests here. The worlds go on.*
