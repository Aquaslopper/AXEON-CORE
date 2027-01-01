#!/usr/bin/env python3
"""Read the two worlds and write the record.

Writes three kinds of file, all read-only toward the worlds:

  data/news.json          — the world's newest scrolls (title, summary, date), the
                            latest commits, notices and shelves.
  data/<world>.json       — a mirror of that world's own archive: every scroll's title,
                            summary, tables, lists and open threads, grouped by the
                            world's own shelves. Generated, never hand-written.
  data/index/<world>.json — the Stage II index: every scroll with a title, the
                            category discovered from the world's own shelf, its path,
                            a short summary and the date it was last heard from.

Nothing here writes into a world, and nothing here is hand-written: the Curated
record (data/worlds.json), the Herald's copy (data/herald.json), the coordinate
sheet (data/world_coordinates.md) and the map the keeper builds from it are the
keeper's own work, not the harvest's.

Uses GITHUB_TOKEN when available (higher rate limit), otherwise anonymous API calls.
"""

import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORLDS = ROOT / "data" / "worlds.json"
NEWS = ROOT / "data" / "news.json"
INDEX_DIR = ROOT / "data" / "index"
API = "https://api.github.com"
TOKEN = os.environ.get("GITHUB_TOKEN")

# A world's own governance files are not lore; site/ and assets/ are not scrolls.
EXCLUDED_FILES = {"AGENTS.md", "CONTRIBUTING.md", "LICENSE"}
EXCLUDED_SHELVES = {".github", ".git", "site", "assets", "node_modules", "tools"}

MAX_DOCUMENTS = 120
MAX_FILE_BYTES = 160_000
MAX_TABLE_ROWS = 40
MAX_LIST_ITEMS = 40
MAX_PROSE_CHARS = 900
MAX_SUMMARY_CHARS = 340
MAX_THREAD_CHARS = 340
MAX_PRE_CHARS = 1400

# The archive's own front door and change-log: kept in the folio, but the news
# reads the world's own writing, not its upkeep.
NEWS_HOUSEKEEPING = {"readme.md", "changelog.md", "contributing.md", "index.html"}
NEWS_EXCLUDED_PREFIXES = (".github/", "tools/", "assets/", "site/")
# Scrolls that tell what happened in a world, rather than its reference shelves.
NARRATIVE_PREFIXES = ("stories/", "chronicles/", "tavern/", "happenings/", "news/")
MAX_LATEST_SCROLLS = 30

def is_news_scroll(path):
    """A scroll fit for the news: the world's own writing, not infrastructure."""
    low = path.lower()
    name = low.rsplit("/", 1)[-1]
    if name in NEWS_HOUSEKEEPING or name.startswith("."):
        return False
    if low.startswith(NEWS_EXCLUDED_PREFIXES):
        return False
    return low.endswith(".md") or (low.startswith("data/") and low.endswith(".json"))

def news_rank(status, path):
    """Newly written scrolls first, then narrative scrolls, then other lore."""
    low = path.lower()
    added = 0 if status in ("added", "renamed") else 1
    narrative = 0 if low.startswith(NARRATIVE_PREFIXES) else 1
    return (added, narrative)

SHELF_TITLES = {
    "(root)": "Overview",
    "lore": "Lore & the Making",
    "codex": "The Codex",
    "geography": "Geography",
    "chronicles": "Chronicles",
    "chronicle": "Chronology",
    "history": "History",
    "people": "People & Powers",
    "crown": "Crown & Governance",
    "stories": "Stories & Tales",
    "magic": "Magic",
    "bestiary": "Bestiary",
    "tavern": "Tavern & Quest Board",
    "Rival": "The Far Shore (Dossiers)",
    "data": "Structured Data",
    "economy": "Economy",
    "maps": "Maps",
    "religion": "Faith",
}

SHELF_ORDER = [
    "(root)", "lore", "codex", "history", "geography", "chronicles", "chronicle",
    "stories", "people", "crown", "magic", "bestiary", "religion", "tavern",
    "economy", "Rival", "data", "maps",
]

EMOJI_LEAD = re.compile(
    "^[\\s\u200d\ufe0f"
    "\U0001F000-\U0001FAFF"
    "\u2190-\u21FF"
    "\u2300-\u23FF"
    "\u25A0-\u27BF"
    "\u2B00-\u2BFF"
    "\u3030\u303D\u3297\u3299"
    "]+"
)

CODE_FENCE = re.compile(r"^\s*(```[\w-]*|~~~[\w-]*)\s*$")

DECOR_LEAD = re.compile(
    "^[\s\ufe0f"
    "\U0001F000-\U0001FAFF"
    "\u2600-\u27BF"
    "\u2B00-\u2BFF"
    "]+(?=[A-Za-z\u201c\u2018\"'(])"
)


# --------------------------------------------------------------------------- #
# GitHub reads
# --------------------------------------------------------------------------- #

def _request(path, accept):
    url = API + path
    headers = {"Accept": accept, "User-Agent": "Axeon-Core-Harvester"}
    if TOKEN:
        headers["Authorization"] = f"Bearer {TOKEN}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=25) as resp:
        return resp.read()


def get(path):
    try:
        return json.loads(_request(path, "application/vnd.github+json"))
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"  ! {path}: {exc}", file=sys.stderr)
        return None


def get_text(path):
    """Raw file contents from the contents API."""
    try:
        return _request(path, "application/vnd.github.raw").decode("utf-8", "replace")
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as exc:
        print(f"  ! {path}: {exc}", file=sys.stderr)
        return None


def first_line(text):
    return (text or "").strip().splitlines()[0] if (text or "").strip() else ""


# --------------------------------------------------------------------------- #
# Markdown → structured scroll
# --------------------------------------------------------------------------- #

def clean_inline(text):
    """Flatten markdown to plain prose (the Hall escapes and styles it)."""
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = text.replace("**", "").replace("__", "")
    text = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"\1", text)
    text = re.sub(r"(?<![\w_])_([^_\n]+)_(?![\w_])", r"\1", text)
    text = text.replace("`", "").replace("*", "").replace("\\", "")
    text = text.replace("\u2019", "'")
    text = DECOR_LEAD.sub("", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_heading(text):
    text = clean_inline(text)
    text = EMOJI_LEAD.sub("", text)
    return text.strip(" -–—:")


def tidy_sentence(text, limit):
    text = text.strip()
    if len(text) > limit:
        cut = text[:limit].rsplit(" ", 1)[0]
        text = cut.rstrip(",;:") + "…"
    return text


def split_row(line):
    cells = line.strip().strip("|").split("|")
    return [clean_inline(c) for c in cells]


def is_separator(cells):
    return bool(cells) and all(re.fullmatch(r":?-{2,}:?", c.replace(" ", "")) or c == "" for c in cells)


META_STARTS = (
    "add a ", "add your ", "see ", "note:", "your ", "new figures", "new here",
    "completed quests", "borrowed artifacts", "unmapped places", "how to ",
)
# Sentences that merely talk about the convention, not a real open door.
META_THREAD = re.compile(r"(marked|mark it|is an invitation|status matters|future bards)", re.I)
SIGNATURE = re.compile(r"^[\u2014\u2013\-*_(]")
DOOR_AJAR = re.compile(r"^(next in the chronicle|to be continued|what happens next)", re.I)


def collect_threads(blocks):
    """Sentences and notices a scroll leaves open, marked *Unresolved*."""
    found = []
    for b in blocks:
        if b["type"] == "list":
            open_section = b["caption"].lower().startswith("unresolved")
            for item in b.get("items", []):
                if open_section or "unresolved" in item.lower():
                    found.append(item)
        elif b["type"] in ("prose", "quote"):
            text = b.get("text", "")
            if not text:
                continue
            if b["caption"].lower().startswith("unresolved"):
                if len(text) >= 80 and not SIGNATURE.match(text):
                    found.append(text)
                continue
            sentences = re.split(r"(?<=[.!?])\s+", text)
            for i, sentence in enumerate(sentences):
                low = sentence.lower()
                if "unresolved" not in low and not DOOR_AJAR.match(sentence):
                    continue
                if META_THREAD.search(sentence):
                    continue
                if len(sentence) < 70 and i:
                    sentence = f"{sentences[i - 1]} {sentence}"
                found.append(sentence)

    cleaned, seen = [], set()
    for t in found:
        t = tidy_sentence(clean_inline(t), MAX_THREAD_CHARS).strip(' "“”')
        low = t.lower()
        if len(t) < 30 or low.startswith(META_STARTS) or SIGNATURE.match(t):
            continue
        if low in seen:
            continue
        if any(low in other or other in low for other in seen):
            continue
        seen.add(low)
        cleaned.append(t)
    return cleaned[:40]


def parse_markdown(text):
    """Return {title, intro, blocks, threads} from a scroll."""
    lines = text.splitlines()
    title = None
    section = ""
    blocks = []
    threads = []
    para = []
    quote = False
    items = []
    table = []
    code = None
    code_lang = ""

    def flush_para():
        nonlocal para, quote
        if para:
            body = clean_inline(" ".join(para))
            if body and not body.lower().startswith("see also"):
                blocks.append({"type": "quote" if quote else "prose", "caption": section,
                               "text": tidy_sentence(body, MAX_PROSE_CHARS)})
        para, quote = [], False

    def flush_items():
        nonlocal items
        if items:
            blocks.append({"type": "list", "caption": section,
                           "items": [tidy_sentence(i, 300) for i in items[:MAX_LIST_ITEMS]]})
        items = []

    def flush_table():
        nonlocal table
        if len(table) >= 2:
            head, rows = table[0], [r for r in table[1:] if not is_separator(r)]
            width = max(len(head), max((len(r) for r in rows), default=0))
            head = (head + [""] * width)[:width]
            rows = [(r + [""] * width)[:width] for r in rows[:MAX_TABLE_ROWS]]
            blocks.append({"type": "table", "caption": section,
                           "head": [h for h in head], "rows": rows})
        table = []

    for raw_line in lines:
        line = raw_line.rstrip()
        fence = CODE_FENCE.match(line)
        if fence:
            if code is None:
                flush_para(); flush_items(); flush_table()
                code = []
                code_lang = line.strip().strip("`~").strip()
            else:
                body = "\n".join(code).rstrip()
                if body.strip():
                    blocks.append({"type": "pre", "caption": section, "lang": code_lang,
                                   "text": body[:MAX_PRE_CHARS]})
                code = None
                code_lang = ""
            continue
        if code is not None:
            code.append(line)
            continue

        heading = re.match(r"^(#{1,6})\s+(.*)$", line)
        if heading:
            flush_para(); flush_items(); flush_table()
            level = len(heading.group(1))
            name = clean_heading(heading.group(2))
            if level == 1 and title is None:
                title = name
            else:
                section = name
            continue

        if not line.strip():
            flush_para()
            continue

        if re.match(r"^\s*\|", line):
            flush_para(); flush_items()
            table.append(split_row(line))
            continue
        if table:
            flush_table()

        bullet = re.match(r"^\s*(?:[-*+]|\d+[.)])\s+(.*)$", line)
        if bullet:
            flush_para()
            item = clean_inline(bullet.group(1))
            if item:
                items.append(item)
            continue
        if items and line.startswith((" ", "\t")):
            # a wrapped line belonging to the item above it
            items[-1] = clean_inline(items[-1] + " " + line)
            continue
        if items:
            flush_items()

        quoted = re.match(r"^\s*>\s?(.*)$", line)
        if quoted:
            if not para:
                quote = True
            para.append(quoted.group(1))
            continue
        if para and quote:
            flush_para()
        para.append(line)

    flush_para(); flush_items(); flush_table()

    threads = collect_threads(blocks)

    intro = None
    prose = [b for b in blocks if b["type"] in ("prose", "quote") and b.get("text")]
    lead = [b for b in prose if not b.get("caption")] or prose
    if lead:
        intro = tidy_sentence(lead[0]["text"], MAX_SUMMARY_CHARS)

    blocks = [b for b in blocks if (b.get("text") or b.get("items") or b.get("rows"))]
    return {"title": title, "intro": intro, "blocks": blocks, "threads": threads}


# --------------------------------------------------------------------------- #
# Structured game data (e.g. Alderich's data/*.json)
# --------------------------------------------------------------------------- #

FIELD_PREFERENCE = [
    "name", "title", "class", "sphere", "tier", "type", "category", "region", "role",
    "hd", "ac", "leader", "alignment", "population", "power", "effect", "oath",
    "sigil", "loot", "resistances", "notable", "description", "text",
]

FIELD_LABELS = {"hd": "HD", "ac": "AC", "oath": "Oath", "sigil": "Sigil"}


def json_to_document(payload):
    """Flatten a JSON game-data file into caption/tables blocks."""
    blocks = []
    counts = []
    groups = payload.items() if isinstance(payload, dict) else [("entries", payload)]
    for key, value in groups:
        if not isinstance(value, list) or not value:
            continue
        rows = [v for v in value if isinstance(v, dict)]
        if not rows:
            continue
        fields = []
        for pref in FIELD_PREFERENCE:
            if any(pref in r and isinstance(r.get(pref), (str, int, float)) for r in rows):
                fields.append(pref)
        if not fields:
            for r in rows:
                for k, v in r.items():
                    if k not in fields and isinstance(v, (str, int, float, list)):
                        fields.append(k)
        if not fields:
            continue
        fields = fields[:5]
        head = [FIELD_LABELS.get(f, f.replace("_", " ").title()) for f in fields]
        body = []
        for r in rows[:MAX_TABLE_ROWS]:
            cells = []
            for f in fields:
                v = r.get(f, "")
                if isinstance(v, list):
                    v = " · ".join(str(x) for x in v)
                elif isinstance(v, dict):
                    v = ""
                cells.append(tidy_sentence(str(v), 220))
            body.append(cells)
        blocks.append({"type": "table", "caption": key.replace("_", " ").title(),
                       "head": head, "rows": body})
        counts.append(f"{len(rows)} {key.replace('_', ' ')}")
    return blocks, counts


# --------------------------------------------------------------------------- #
# The mirror of a world's archive
# --------------------------------------------------------------------------- #

def shelf_of(path):
    return path.split("/")[0] if "/" in path else "(root)"


def shelf_title(key):
    if key in SHELF_TITLES:
        return SHELF_TITLES[key]
    pretty = key.replace("_", " ").replace("-", " ").strip()
    return pretty[:1].upper() + pretty[1:] if pretty else key


def prettify_stem(path):
    stem = path.rsplit("/", 1)[-1].rsplit(".", 1)[0]
    stem = re.sub(r"^(index|readme)$", "Overview", stem, flags=re.I)
    words = re.split(r"[-_]", stem)
    return " ".join(w[:1].upper() + w[1:] for w in words if w)


def shelf_holds(readme_text, key):
    """Find a one-line description of a shelf in the world's own README."""
    if not readme_text:
        return ""
    pattern = re.compile(r"([^\n|]*\b" + re.escape(key) + r"/?[^\n|]*)(?:\||—|–|-)\s*([^|\n]+)")
    for line in readme_text.splitlines():
        if f"{key}/" not in line and f"`{key}`" not in line:
            continue
        match = pattern.search(line)
        if match:
            desc = clean_inline(match.group(2))
            desc = re.sub(r"^[\s:`*-]+", "", desc)
            if 12 < len(desc) < 200:
                return desc
    return ""


def kingdom_site_url(world, path):
    """The world's own webpage for a scroll — never its repository page.

    Every link out of the Hall leads to the kingdom's self-made site first.
    A world whose Pages build publishes its whole archive from the site root
    (``websiteServesRepo`` in data/worlds.json) can be deep-linked by path,
    and its tales, chronicle, quest board and atlas open on named sections of
    its front page. Any other world is opened at its front door: its site
    publishes only its own pages, so a scroll path would not resolve there.
    """
    website = (world.get("website") or "").rstrip("/")
    if not website:
        return world.get("link") or ""
    if not world.get("websiteServesRepo"):
        return website + "/"
    if path.lower() == "readme.md":
        return website + "/"
    if re.match(r"stories/tale-\d+", path, re.I):
        return website + "/#tale"
    anchors = {
        "stories/chronicle.md": "#chronicle",
        "tavern/quest-board.md": "#quests",
        "geography/atlas.md": "#map",
        "geography/towns.md": "#towns",
        "geography/aurenhold.md": "#towns",
    }
    anchor = anchors.get(path.lower())
    if anchor:
        return website + "/" + anchor
    return f"{website}/{path}"


def gather_world_documents(world, slug, branch, tree_paths, sizes):
    """Fetch and parse every readable scroll in a world."""
    candidates = []
    for path in tree_paths:
        if path in EXCLUDED_FILES:
            continue
        shelf = shelf_of(path)
        if shelf in EXCLUDED_SHELVES:
            continue
        name = path.rsplit("/", 1)[-1]
        if name.startswith("."):
            continue
        if path.lower().endswith(".md"):
            kind = "markdown"
        elif path.lower().endswith(".json") and shelf == "data":
            kind = "json"
        else:
            continue
        if sizes.get(path, 0) > MAX_FILE_BYTES:
            continue
        candidates.append((path, kind))

    def priority(item):
        path, kind = item
        shelf_rank = SHELF_ORDER.index(shelf_of(path)) if shelf_of(path) in SHELF_ORDER else 90
        name_rank = 0 if re.match(r"^(readme|index|canon|history|chronicle)\.", path.rsplit("/", 1)[-1], re.I) else 1
        return (shelf_rank, name_rank, path)

    candidates.sort(key=priority)
    chosen = candidates[:MAX_DOCUMENTS]

    documents = []
    for path, kind in chosen:
        raw = get_text(f"/repos/{slug}/contents/{path}?ref={branch}")
        if not raw:
            continue
        url = f"https://github.com/{slug}/blob/{branch}/{path}"
        doc = {"path": path, "url": url, "siteUrl": kingdom_site_url(world, path),
               "shelf": shelf_of(path)}
        if kind == "markdown":
            parsed = parse_markdown(raw)
            doc["title"] = parsed["title"] or prettify_stem(path)
            doc["summary"] = parsed["intro"] or ""
            doc["blocks"] = parsed["blocks"]
            doc["threads"] = parsed["threads"]
            doc["words"] = len(raw.split())
        else:
            try:
                payload = json.loads(raw)
            except json.JSONDecodeError:
                continue
            blocks, counts = json_to_document(payload)
            if not blocks:
                continue
            doc["title"] = prettify_stem(path)
            doc["summary"] = "Structured game data: " + ", ".join(counts) + "."
            doc["blocks"] = blocks
            doc["threads"] = []
            doc["words"] = len(raw.split())
        documents.append(doc)
    return documents


def build_mirror(world, repo, branch, commits, tree_paths, sizes):
    slug = world["link"].rstrip("/").split("github.com/")[-1]
    print(f"Mirroring {slug} ...")
    documents = gather_world_documents(world, slug, branch, tree_paths, sizes)
    if not documents:
        return None

    readme = next((d for d in documents if d["path"].lower() in ("readme.md", "codex/index.md")), {})
    readme_text = None
    if readme.get("path"):
        readme_text = get_text(f"/repos/{slug}/contents/{readme['path']}?ref={branch}")

    # Group by the world's own shelves.
    grouped = {}
    for doc in documents:
        grouped.setdefault(doc["shelf"], []).append(doc)

    order = sorted(grouped, key=lambda k: (SHELF_ORDER.index(k) if k in SHELF_ORDER else 90, k))
    shelves = []
    for key in order:
        docs = sorted(grouped[key], key=lambda d: d["path"])
        shelves.append({
            "key": key,
            "title": shelf_title(key),
            "holds": shelf_holds(readme_text, key) or f"Scrolls kept in {key if key != '(root)' else 'the world root'}.",
            "documents": docs,
        })

    threads = []
    seen = set()
    for doc in documents:
        for text in doc.get("threads", []):
            key = text.lower()
            if key in seen:
                continue
            seen.add(key)
            threads.append({"text": text, "document": doc["title"], "path": doc["path"],
                            "url": doc["url"], "siteUrl": doc.get("siteUrl") or kingdom_site_url(world, doc["path"])})

    tables = sum(1 for d in documents for b in d["blocks"] if b["type"] == "table")
    latest = commits[0] if commits else {}
    intro = ""
    for shelf in shelves:
        for doc in shelf["documents"]:
            if doc["path"].lower() in ("readme.md", "codex/index.md") and doc.get("summary"):
                intro = doc["summary"]
                break
        if intro:
            break

    mirror = {
        "id": world["id"],
        "name": world["name"],
        "epithet": world.get("epithet", ""),
        "repository": slug,
        "source": world["link"],
        "branch": branch,
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "commit": {"sha": latest.get("sha", ""), "title": latest.get("title", ""), "date": latest.get("date")},
        "intro": intro,
        "stats": {
            "documents": len(documents),
            "shelves": len(shelves),
            "tables": tables,
            "threads": len(threads),
            "words": sum(d.get("words", 0) for d in documents),
        },
        "shelves": shelves,
        "threads": threads[:60],
    }
    print(f"  {world['name']}: {len(documents)} scrolls, {len(shelves)} shelves, "
          f"{tables} tables, {len(threads)} open threads")
    return mirror


# --------------------------------------------------------------------------- #
# The news harvest
# --------------------------------------------------------------------------- #

def harvest_world(world, previous_files):
    slug = world["link"].rstrip("/").split("github.com/")[-1]
    print(f"Reading {slug} ...")
    repo = get(f"/repos/{slug}")
    if not repo:
        return None, None
    branch = repo.get("default_branch", "main")
    commits = get(f"/repos/{slug}/commits?sha={branch}&per_page=10") or []
    pulls = get(f"/repos/{slug}/pulls?state=all&per_page=6&sort=updated&direction=desc") or []
    issues = get(f"/repos/{slug}/issues?state=open&per_page=6&sort=updated&direction=desc") or []
    tree = get(f"/repos/{slug}/git/trees/{branch}?recursive=1")
    blobs = [e for e in (tree or {}).get("tree", []) if e.get("type") == "blob"]
    file_paths = sorted(e["path"] for e in blobs)
    sizes = {e["path"]: e.get("size", 0) for e in blobs}
    shelves = {}
    for path in file_paths:
        shelf = path.split("/")[0] if "/" in path else "(root)"
        shelves[shelf] = shelves.get(shelf, 0) + 1
    new_scrolls = [p for p in file_paths if p not in previous_files and is_news_scroll(p)] if previous_files else []

    latest_commits = []
    for c in commits:
        commit = c.get("commit", {})
        latest_commits.append({
            "sha": c.get("sha", "")[:7],
            "date": commit.get("committer", {}).get("date"),
            "title": first_line(commit.get("message")),
            "author": commit.get("author", {}).get("name"),
            "url": c.get("html_url"),
        })

    news = {
        "pushedAt": repo.get("pushed_at"),
        "defaultBranch": branch,
        "openNotices": repo.get("open_issues_count", 0),
        "scrollCount": len(file_paths),
        "shelves": shelves,
        "filePaths": file_paths,
        "newScrolls": new_scrolls,
        "treeTruncated": bool((tree or {}).get("truncated", False)),
        "latestCommits": latest_commits,
        "changedFiles": [],
        "recentScrolls": [
            {
                "number": p.get("number"),
                "title": p.get("title"),
                "state": "merged" if p.get("merged_at") else p.get("state"),
                "date": p.get("merged_at") or p.get("updated_at"),
                "url": p.get("html_url"),
            }
            for p in pulls if isinstance(p, dict)
        ],
        "openNoticesList": [
            {
                "number": i.get("number"),
                "title": i.get("title"),
                "date": i.get("updated_at"),
                "url": i.get("html_url"),
                "labels": [l.get("name") for l in i.get("labels", [])],
            }
            for i in issues if isinstance(i, dict) and "pull_request" not in i
        ],
    }
    mirror = build_mirror(world, repo, branch, latest_commits, file_paths, sizes)

    # Which scrolls did the world most recently write? Read the changed files of
    # its latest commits and keep those that are scrolls of the mirror, so the
    # news names the world's own newest words rather than its commits. A large
    # commit can touch many reference scrolls at once; newly added tales and
    # chronicles must not be buried underneath that incidental upkeep.
    scrolls_by_path = {}
    for shelf in (mirror or {}).get("shelves", []):
        for doc in shelf.get("documents", []):
            scrolls_by_path[doc["path"]] = doc

    candidates = []
    heard_from = {}
    for c in commits:
        sha = c.get("sha")
        if not sha:
            continue
        detail = get(f"/repos/{slug}/commits/{sha}")
        if not detail:
            continue
        if commits and sha == commits[0].get("sha") and not news["changedFiles"]:
            news["changedFiles"] = [f.get("filename") for f in detail.get("files", [])[:8]]
        date = ((detail.get("commit") or {}).get("committer") or {}).get("date") or ""
        for f in detail.get("files", []):
            path = f.get("filename", "")
            if not path:
                continue
            # The index dates every scroll by the last commit that touched it.
            heard_from.setdefault(path, date)
            if not is_news_scroll(path) or path not in scrolls_by_path:
                continue
            status = f.get("status", "")
            candidates.append({
                "path": path,
                "date": date,
                "sha": sha[:7],
                "commitUrl": c.get("html_url"),
                "status": status,
                "rank": news_rank(status, path),
            })

    # Stable sorts: rank ascending (newly written, narrative first), then newest
    # date first, then path. Three passes keep each key in its own direction.
    candidates.sort(key=lambda item: item["path"])
    candidates.sort(key=lambda item: item["date"], reverse=True)
    candidates.sort(key=lambda item: item["rank"])
    latest_scrolls = []
    seen_scrolls = set()
    for item in candidates:
        path = item["path"]
        if path in seen_scrolls:
            continue
        seen_scrolls.add(path)
        doc = scrolls_by_path[path]
        latest_scrolls.append({
            "path": path,
            "title": doc.get("title") or path,
            "summary": doc.get("summary") or "",
            "shelf": doc.get("shelf") or "",
            "url": doc.get("url") or f"https://github.com/{slug}/blob/{branch}/{path}",
            "siteUrl": doc.get("siteUrl") or kingdom_site_url(world, path),
            "date": item["date"],
            "sha": item["sha"],
            "status": item["status"],
            "commitUrl": item["commitUrl"],
        })
        if len(latest_scrolls) >= MAX_LATEST_SCROLLS:
            break
    news["latestScrolls"] = latest_scrolls
    index = build_index(world, mirror, heard_from)
    return news, mirror, index


# --------------------------------------------------------------------------- #
# Stage II — the index
# --------------------------------------------------------------------------- #

MAX_INDEX_SUMMARY = 220


def build_index(world, mirror, heard_from):
    """Every scroll of a world as one index entry, in the world's own categories.

    Categories are discovered from the world's shelves — never hard-coded — so a
    new `currencies/` or `happenings/` drawer simply appears in the index. The
    date is the last commit that touched the scroll, so a keeper can see what a
    world last said and when.
    """
    if not mirror:
        return None
    fallback_date = (mirror.get("commit") or {}).get("date") or ""
    categories = []
    total_words = 0
    total_threads = 0
    for shelf in mirror.get("shelves", []):
        entries = []
        for doc in shelf.get("documents", []):
            path = doc["path"]
            threads = len(doc.get("threads") or [])
            words = doc.get("words", 0) or 0
            entry = {
                "title": doc.get("title") or prettify_stem(path),
                "category": shelf["key"],
                "categoryTitle": shelf["title"],
                "path": path,
                "summary": tidy_sentence(doc.get("summary") or "", MAX_INDEX_SUMMARY),
                "date": heard_from.get(path) or fallback_date,
                "url": doc.get("url") or "",
                "siteUrl": doc.get("siteUrl") or kingdom_site_url(world, path),
                "words": words,
                "threads": threads,
            }
            entries.append(entry)
            total_words += words
            total_threads += threads
        if not entries:
            continue
        entries.sort(key=lambda e: (e["title"].lower(), e["path"]))
        categories.append({
            "key": shelf["key"],
            "title": shelf["title"],
            "count": len(entries),
            "entries": entries,
        })

    if not categories:
        return None
    return {
        "id": world["id"],
        "name": world["name"],
        "epithet": world.get("epithet", ""),
        "source": world["link"],
        "generatedAt": mirror.get("generatedAt"),
        "stats": {
            "entries": sum(c["count"] for c in categories),
            "categories": len(categories),
            "threads": total_threads,
            "words": total_words,
        },
        "categories": categories,
    }


def previous_document_count(path):
    try:
        return int(json.loads(path.read_text(encoding="utf-8"))["stats"]["documents"])
    except (OSError, ValueError, KeyError, TypeError):
        return 0


def shrunk(path, mirror):
    """Refuse to replace a good mirror with a much smaller one (rate limits, outages)."""
    before = previous_document_count(path)
    if not before:
        return False
    return mirror["stats"]["documents"] < max(3, int(before * 0.6))


def main():
    config = json.loads(WORLDS.read_text(encoding="utf-8"))
    previous = {}
    if NEWS.exists():
        try:
            previous = json.loads(NEWS.read_text(encoding="utf-8")).get("worlds", {})
        except json.JSONDecodeError:
            pass

    worlds = {}
    for world in config["worlds"]:
        old = previous.get(world["id"], {})
        result, mirror, index = harvest_world(world, set(old.get("filePaths", [])))
        if result:
            worlds[world["id"]] = result
            print(f"  {world['name']}: {result['scrollCount']} scrolls, {len(result['newScrolls'])} new")
        elif world["id"] in previous:
            worlds[world["id"]] = previous[world["id"]]
            print(f"  Keeping last known news for {world['id']}")

        folio = ROOT / "data" / f"{world['id']}.json"
        if mirror and shrunk(folio, mirror):
            print(f"  Kept the previous mirror in {folio.relative_to(ROOT)}: the new read was "
                  f"{mirror['stats']['documents']} scrolls against {previous_document_count(folio)} before",
                  file=sys.stderr)
        elif mirror:
            folio.write_text(json.dumps(mirror, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"  Wrote {folio.relative_to(ROOT)}")
            if index:
                INDEX_DIR.mkdir(parents=True, exist_ok=True)
                index_path = INDEX_DIR / f"{world['id']}.json"
                index_path.write_text(json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                print(f"  Wrote {index_path.relative_to(ROOT)} "
                      f"({index['stats']['entries']} entries on {index['stats']['categories']} shelves)")
        elif folio.exists():
            print(f"  Keeping the last mirror in {folio.relative_to(ROOT)}")
        else:
            print(f"  No mirror could be built for {world['id']}", file=sys.stderr)

    if not worlds:
        print("No worlds could be read; leaving data/ untouched.", file=sys.stderr)
        return 1

    output = {
        "harvestedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "worlds": worlds,
    }
    NEWS.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {NEWS.relative_to(ROOT)} ({output['harvestedAt']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
