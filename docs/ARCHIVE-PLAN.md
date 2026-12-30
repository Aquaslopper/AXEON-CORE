# The Growing Archive
*How the Axeon Core keeps pace with worlds that grow into civilisations*

A kingdom begins with a capital, a crown, and a crisis. Given time it invents coin,
markets, guilds, roads, laws, currencies, festivals, and histories upon histories.
The Core must be able to follow all of it without being rebuilt each season.

**First principle:** each world remains the sole author of itself. The Core only
reads, mirrors, indexes, and remembers. It never writes into a world, never merges
the lore of one world with another, and never changes the sealed
`worldagents.md` outside the Core (each world holds it as its `AGENTS.md`).

---

## Stage I — Dispatches & Harvest *(in place)*

- `data/worlds.json` — the curated digest of each world: present age, crown,
  crisis, canon anchors, chronology, shelves, and hand-recorded turns.
- `data/news.json` — harvested every six hours by `tools/harvest.py`:
  each world's newest scrolls (title, summary, date), latest commits, scrolls
  touched, accepted scrolls (PRs), open notices, scroll count, shelf inventory,
  newly appearing files, and seal integrity. The news of the Hall reads the
  world's own scrolls — not its commits or pull requests.
- Newly written scrolls are ranked ahead of incidental edits to reference
  scrolls, so a large commit cannot bury a new tale or chronicle. Up to thirty
  scrolls per world are carried into the news.
- The Hall of Records opens with **Happenings from the Two Worlds** — one
  chronological feed of both worlds' new scrolls, filterable by kingdom — and
  flags any world whose `AGENTS.md` no longer matches the sealed
  `worldagents.md`. (This repo's own `AGENTS.md` is outside the seal.)

Every new shelf a world creates — `economy/`, `markets/`, `happenings/`, whatever
its scribes choose — is detected automatically by the harvest. The Core does not
need to be taught a world's vocabulary in advance.

### Deep folios *(in place, and generated)*

Alongside the curated digest, each world has a **mirror folio** — `data/erathor.json`
and `data/alderich.json` — rebuilt by `tools/harvest.py` on every run. It holds each
scroll's title and summary, its tables, lists and maps, its structured JSON game data,
and every thread the world marks *unresolved*, grouped by the world's **own shelves**.

Nothing in a folio is typed by hand. A world that invents a `happenings/` drawer, a
new table column or a new "Unresolved" convention appears in the Hall on the next
harvest, with no change to the Core. The digest in `data/worlds.json` remains the Core's
small curated index of turnings; the folio is the world's own shape, read straight from it.

This is Stage II's discovery principle — categories from the world's shelves, never
hard-coded — reached without waiting for the worlds to grow large.

## Stage II — The Index *(when a world grows large)*

When a world has many scrolls, generate a per-world index from its own files:

```
data/index/erathor.json      data/index/alderich.json
```

Each entry would carry a title, category, path, short summary, and the date it
was last heard from. Categories are **discovered from the world's own shelves**
rather than hard-coded, so a new `currencies/` or `chronicles/` drawer simply
appears in the Hall's index and search.

A dedicated *Index of Erathor* / *Index of Alderich* view in the Hall lets you
browse by category, search by name, and jump straight to the source scroll.
When to advance: roughly 100+ scrolls in a world, or when distinct new
categories such as trade, coinage, or a calendar of events appear.

## Stage III — The Wiki *(later, if wanted)*

A per-world wiki folio in the Hall, rendered from each world's Markdown and
JSON: articles, cross-links, maps, galleries, a full-text search index, and a
timeline of happenings. The source of truth stays in the world; the Core's wiki
is a mirror kept fresh by the harvest, never a competing canon.

---

## What never changes

- The sealed `worldagents.md` is written only here, and carried unchanged into both worlds as their `AGENTS.md`. The seal checks each world's `AGENTS.md` against `worldagents.md` only — never this repo's own `AGENTS.md`.
- The worlds know only the fairytale of the Axeon — never this repo, never each other.
- Each world is maintained inside its own world, by its own agents, in its own voice.
- Here in the Core we keep the record: simple first, deeper only as the worlds demand it.
