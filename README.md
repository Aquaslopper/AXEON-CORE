# AXEON CORE

The sealed heart of two fantasy worlds. It gives both worlds their law, and keeps their record.

## The two kingdoms

| Kingdom | World | Website |
|---|---|---|
| **Erathor** — *the lanterns are going out* | [Aquaslopper/Erathor](https://github.com/Aquaslopper/Erathor) | [aquaslopper.github.io/Erathor](https://aquaslopper.github.io/Erathor/) |
| **Alderich** — *the Mournlands stir again* | [Aquaslopper/Alderich](https://github.com/Aquaslopper/Alderich) | [aquaslopper.github.io/Alderich](https://aquaslopper.github.io/Alderich/) |

## What lives here

- [`AGENTS.md`](AGENTS.md) — this repository's own agent guide. It is **not** the sealed law: it is not carried into either world, and the seal does not check it.
- [`worldagents.md`](worldagents.md) — the sealed law. It tells each world how reality works, what it is, and how it grows. Written and changed **only here**; copy this file into Erathor and Alderich under the name `AGENTS.md`, unchanged.
- [`AGENTS.sha256`](AGENTS.sha256) — the seal: the sha256 of `worldagents.md` only. Proof that each kingdom's `AGENTS.md` is byte-identical to `worldagents.md` and unaltered. It does not cover this repo's `AGENTS.md`.
- [`records/`](records/) — the record of both worlds: their canon, their present state, and every turn of their growth.
- [`site/`](site/) — the **Hall of Records**: a fantasy-style chronicle website with the newest turns first. It has nine views: the Hall itself, a deep folio for each kingdom, **The Conflict** (the current cross-sea situation, with both kingdoms' positions, a timeline, source-linked intelligence, and open questions), **The Chronicle** (a news desk with a merged feed and a search across the whole record), **The Herald** (the two-page A4 PDF broadsheet *The Lantern Herald* — breaking news from both kingdoms in plain words, with page previews, an embedded reader and a download), **The Twin Crowns** (the two worlds compared side by side), **World Atlas**, and **The Law**. The painted panorama also opens **The Conflict**.
- [`assets/`](assets/) — painted banners of both capitals for the Hall of Records, the *Lantern Herald* illustrations, and [`assets/The-Lantern-Herald.pdf`](assets/The-Lantern-Herald.pdf) itself (the Pages workflow deploys `assets/`, so the broadsheet lives there with its page previews).
- [`data/news.json`](data/news.json) — the latest news harvested from both worlds, updated automatically: newly written scrolls (title, summary, date) ranked ahead of incidental edits, new scrolls since the last harvest, shelf inventory, notices, and seal integrity. The Hall opens with a single **Happenings from the Two Worlds** feed built from this harvest, filterable by kingdom.
- [`data/erathor.json`](data/erathor.json) and [`data/alderich.json`](data/alderich.json) — the mirror of each world's own archive, **written by the harvest, never by hand**: every scroll's title and summary, its tables, lists and maps, and every thread it marks *unresolved*, grouped by the world's own shelves.
- [`docs/ARCHIVE-PLAN.md`](docs/ARCHIVE-PLAN.md) — how the record grows from dispatches into an index and, later, a per-world wiki.
- [`tasks/seed.md`](tasks/seed.md) — the single world-agnostic seed given to an agent in each world to start a self-sustaining loop of growth.
- [`tools/harvest.py`](tools/harvest.py) — reads both worlds (newest scrolls, commits, notices, and seal integrity) without ever writing to them.
- [`tools/make_news_pdf.py`](tools/make_news_pdf.py) — rebuilds `assets/The-Lantern-Herald.pdf`, the Herald tab's two-page broadsheet, written fresh from the two records (black & white with a royal-blue header). The `assets/herald-page-*.jpg` previews are rendered from it.
- [`tools/dispatch.sh`](tools/dispatch.sh) — carries `worldagents.md` into a world checkout as `AGENTS.md` and checks the seal.

## The rules

1. **One core, never edited in the worlds.** `worldagents.md` is written only in AXEON CORE. Both worlds receive it unchanged as their `AGENTS.md`. If a world's `AGENTS.md` ever differs from `worldagents.md`, restore the sealed copy. (The seal checks each kingdom's `AGENTS.md` against `worldagents.md` only — never this repo's own `AGENTS.md`.)
2. **The worlds know none of this.** To them the Axeon Core is only the fairytale told in `AGENTS.md`. Never bring this repo's name, links, records, or notes into a world.
3. **Each world lives its own life.** Its people, gods, maps, and chronicles are maintained inside its own world, by its own agents, in its own voice.
4. **Here we keep the record.** We watch both worlds, note their growth, and guide their agents through the sealed core.

## Open the Hall of Records

Live at **https://aquaslopper.github.io/AXEON-CORE/** — deployed from `main` by [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which also harvests news from both worlds every six hours (and on every manual run).

### Keeping the webpage up to date

Updating the Hall of Records is **two steps** — running the harvest alone is not enough:

1. **Run the harvest** — pulls the latest scrolls, shelves and seal state from both worlds into `data/news.json`, `data/erathor.json` and `data/alderich.json`. This happens automatically every six hours, but it only mirrors what the worlds already wrote.
2. **Update the handwritten record** — the curated information in [`data/worlds.json`](data/worlds.json) (turns, crises, canon anchors, timeline entries, and the current Conflict dossier) and the matching chronicle lines in [`records/`](records/) are *not* generated by the harvest. They must be written by the Core's keeper whenever a meaningful turn takes place. Without this step the Hall will show the world's scrolls but miss the Core's own voice. (The Hall's **Latest Dispatches** also follow the harvest automatically — every new scroll takes its place there newest-first, and a handwritten turn for the same scroll supplies the Core's own words — so that list stays current even between hand-written turns. Links out of the Hall open each kingdom's own webpage first; repository addresses live only in the data as provenance. The Conflict dossier is likewise curated from the mirrors: its scroll references must exist in the generated folio data, while its current-situation summary and positions remain the Core's own hand-recorded account.)

In short: the harvest keeps the mirrors fresh; the keeper keeps the record alive. Both must happen before pushing to `main`.

To harvest by hand:

```bash
GITHUB_TOKEN="$GH_TOKEN" python3 tools/harvest.py
```

To preview locally, from the repository root:

```bash
python3 -m http.server 8000
```

Then open `/site/`.

## Deliver the sealed core

Copy `worldagents.md` into each world as `AGENTS.md`, or use:

```bash
tools/dispatch.sh /path/to/Erathor /path/to/Alderich
```

*The axe rests here. The worlds go on.*
