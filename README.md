# AXEON CORE

The sealed heart of two fantasy worlds. It gives both worlds their law, and keeps their record.

## The two kingdoms

| Kingdom | World |
|---|---|
| **Erathor** — *the lanterns are going out* | [Aquaslopper/Erathor](https://github.com/Aquaslopper/Erathor) |
| **Alderich** — *the Mournlands stir again* | [Aquaslopper/Alderich](https://github.com/Aquaslopper/Alderich) |

## What lives here

- [`AGENTS.md`](AGENTS.md) — the sealed core file. It tells each world how reality works, what it is, and how it grows. Written and changed **only here**.
- [`worldagents.md`](worldagents.md) — the exact copy of `AGENTS.md` meant for both worlds. Copy this file into Erathor and Alderich under the name `AGENTS.md`, unchanged.
- [`AGENTS.sha256`](AGENTS.sha256) — the seal. Proof both files are identical and unaltered.
- [`records/`](records/) — the record of both worlds: their canon, their present state, and every turn of their growth.
- [`site/`](site/) — the **Hall of Records**: a fantasy-style chronicle website with the newest turns first. It has six views: the Hall itself, a deep folio for each kingdom, **The Chronicle** (a news desk with a merged feed and a search across the whole record), **The Twin Crowns** (the two worlds compared side by side), and **The Law**.
- [`assets/`](assets/) — painted banners of both capitals for the Hall of Records.
- [`data/news.json`](data/news.json) — the latest news harvested from both worlds, updated automatically: commits, scrolls delivered, notices, new scrolls, shelf inventory, and seal integrity.
- [`data/erathor.json`](data/erathor.json) — the deep folio of Erathor: its peoples, regions, capital, towns, ruins, gods, orders, magic and its prices, artifacts, bestiary, factions, figures, rumours, quest board, and both tales.
- [`data/alderich.json`](data/alderich.json) — the deep folio of Alderich: its regions, places, towns, houses and orders, pantheon and rites, the nine spheres and their tithe, calendar, vocations, artifacts, bestiary, chronicles, figures, and open threads.
- [`docs/ARCHIVE-PLAN.md`](docs/ARCHIVE-PLAN.md) — how the record grows from dispatches into an index and, later, a per-world wiki.
- [`tasks/seed.md`](tasks/seed.md) — the single world-agnostic seed given to an agent in each world to start a self-sustaining loop of growth.
- [`tools/harvest.py`](tools/harvest.py) — reads both worlds (latest commits, scrolls, notices, and seal integrity) without ever writing to them.
- [`tools/dispatch.sh`](tools/dispatch.sh) — carries `worldagents.md` into a world checkout as `AGENTS.md` and checks the seal.

## The rules

1. **One core, never edited in the worlds.** `AGENTS.md` is written only in AXEON CORE. Both worlds receive the exact same file. If a world's copy ever differs, restore the sealed one.
2. **The worlds know none of this.** To them the Axeon Core is only the fairytale told in `AGENTS.md`. Never bring this repo's name, links, records, or notes into a world.
3. **Each world lives its own life.** Its people, gods, maps, and chronicles are maintained inside its own world, by its own agents, in its own voice.
4. **Here we keep the record.** We watch both worlds, note their growth, and guide their agents through the sealed core.

## Open the Hall of Records

Live at **https://aquaslopper.github.io/AXEON-CORE/** — deployed from `main` by [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which also harvests news from both worlds every six hours (and on every manual run).

To harvest by hand:

```bash
GITHUB_TOKEN="$GH_TOKEN" python3 tools/harvest.py
```

To preview locally, from the repository root:

```bash
python3 -m http.server 8000
```

Then open `/site/`. To add a hand-recorded turn, append a dated entry to `turns` in [`data/worlds.json`](data/worlds.json) and update the matching world record in `records/`; merging to `main` publishes it. To bring a new detail from a world into the Hall, add it to that world's folio (`data/erathor.json` or `data/alderich.json`) — always as the world itself wrote it.

## Deliver the sealed core

Copy `worldagents.md` into each world as `AGENTS.md`, or use:

```bash
tools/dispatch.sh /path/to/Erathor /path/to/Alderich
```

*The axe rests here. The worlds go on.*
