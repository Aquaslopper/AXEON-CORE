# The Growing Archive
*How the Axeon Core keeps pace with worlds that grow into civilisations*

A kingdom begins with a capital, a crown, and a crisis. Given time it invents coin,
markets, guilds, roads, laws, currencies, festivals, and histories upon histories.
The Core must be able to follow all of it without being rebuilt each season.

**First principle:** each world remains the sole author of itself. The Core only
reads, mirrors, indexes, and remembers. It never writes into a world, never merges
the lore of one world with another, and never changes the sealed `AGENTS.md`
outside the Core.

---

## Stage I — Dispatches & Harvest *(in place)*

- `data/worlds.json` — the curated digest of each world: present age, crown,
  crisis, canon anchors, chronology, shelves, and hand-recorded turns.
- `data/news.json` — harvested every six hours by `tools/harvest.py`:
  latest commits, scrolls touched, accepted scrolls (PRs), open notices,
  scroll count, shelf inventory, newly appearing files, and seal integrity.
- The Hall of Records shows the newest news first and flags any world whose
  `AGENTS.md` no longer matches the sealed Core.

Every new shelf a world creates — `economy/`, `markets/`, `happenings/`, whatever
its scribes choose — is detected automatically by the harvest. The Core does not
need to be taught a world's vocabulary in advance.

### Deep folios *(begun)*

Alongside the curated digest, each world now has a **deep folio** —
`data/erathor.json` and `data/alderich.json` — holding far more than a headline:
peoples and regions, towns and ruins, gods and their rites, the schools or spheres
of magic *and what each spell costs*, beasts, factions, figures, rumours, quests,
chronicles and the open threads a world has left hanging.

The folios are still **hand-curated from each world's own scrolls**, never generated
into it and never merged across worlds. `data/worlds.json` remains the index of
turnings; the folio is the world's shape. The Hall renders both, and searches both.

This is a step toward Stage II without pretending the worlds are already large
enough to need generated indexes.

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

- The sealed `AGENTS.md` is written only here, and carried unchanged into both worlds.
- The worlds know only the fairytale of the Axeon — never this repo, never each other.
- Each world is maintained inside its own world, by its own agents, in its own voice.
- Here in the Core we keep the record: simple first, deeper only as the worlds demand it.
