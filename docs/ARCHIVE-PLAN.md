# The Growing Archive
*How the Axeon Core keeps pace with worlds that grow into civilisations*

A kingdom begins with a capital, a crown, and a crisis. Given time it invents coin,
markets, guilds, roads, laws, currencies, festivals, and histories upon histories.
The Core must be able to follow all of it without being rebuilt each season.

**First principle:** each world remains the sole author of itself. The Core only
reads, mirrors, indexes, and remembers. It never writes into a world, and never
merges the lore of one world with another. Each world keeps its own `AGENTS.md`;
the Core holds no law over either one.

---

## Stage I — Dispatches & Harvest *(in place)*

- `data/worlds.json` — the curated digest of each world: present age, crown,
  crisis, canon anchors, chronology, shelves, and hand-recorded turns.
- `data/news.json` — harvested every six hours by `tools/harvest.py`:
  each world's newest scrolls (title, summary, date), latest commits, scrolls
  touched, accepted scrolls (PRs), open notices, scroll count, shelf inventory
  and newly appearing files. The news of the Hall reads the world's own
  scrolls — not its commits or pull requests.
- Newly written scrolls are ranked ahead of incidental edits to reference
  scrolls, so a large commit cannot bury a new tale or chronicle. Up to thirty
  scrolls per world are carried into the news.
- The Hall of Records opens with **Happenings from the Two Worlds** — one
  chronological feed of both worlds' new scrolls, filterable by kingdom.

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

## Stage II — The Index *(in place)*

The harvest now writes a per-world index beside each mirror:

```
data/index/erathor.json      data/index/alderich.json
```

Each entry carries a title, category, path, short summary, and the date it was
last heard from (the last commit that touched the scroll). Categories are
**discovered from the world's own shelves** rather than hard-coded, so a new
`currencies/` or `chronicles/` drawer simply appears in the index.

The Hall's **The Index** view browses both worlds by category, filters by
world, searches by name, and jumps straight to the source scroll. Everything in
it is generated; nothing is typed by hand.

## The handcrafted things *(never automated)*

Three pieces of the record are made by hand, and stay that way:

- **The Lantern Herald** — `data/herald.json` holds the keeper's own newsflash
  (headline, deck, six happenings, one thread to watch) and
  `tools/make_news_pdf.py` sets it into one A4 page. Fetching a world's scrolls
  does not write a sentence of it, so no feed, harvest or schedule may.
- **The World Hex Map** — `data/world_coordinates.md` is the hand-kept ground,
  and `tools/build_world_map.py` redraws the atlas from it. The harvest reads
  scrolls and stops at the shore; only the keeper adds a coordinate.
- **The curated record** — `data/worlds.json` and the lines in `records/`.

## Stage III — The Wiki *(later, if wanted)*

A per-world wiki folio in the Hall, rendered from each world's Markdown and
JSON: articles, cross-links, maps, galleries, a full-text search index, and a
timeline of happenings. The source of truth stays in the world; the Core's wiki
is a mirror kept fresh by the harvest, never a competing canon.

---

## What never changes

- Each world keeps its own `AGENTS.md`, tended inside the world. The Core's old sealed law (`worldagents.md`) and its `AGENTS.sha256` are retired; nothing is dispatched or checked.
- The worlds know only the fairytale of the Axeon — never this repo, never each other.
- Each world is maintained inside its own world, by its own agents, in its own voice.
- Here in the Core we keep the record: simple first, deeper only as the worlds demand it.
