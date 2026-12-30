#!/usr/bin/env python3
"""Fetch the latest news from the two worlds and write data/news.json.

Read-only toward both worlds: the Core observes, it never writes there.
Uses GITHUB_TOKEN when available (higher rate limit), otherwise anonymous API calls.
"""

import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORLDS = ROOT / "data" / "worlds.json"
NEWS = ROOT / "data" / "news.json"
CORE_LAW = ROOT / "AGENTS.md"
API = "https://api.github.com"
TOKEN = os.environ.get("GITHUB_TOKEN")


def git_blob_sha(path):
    """Git's blob object id: sha1('blob <size>\\0' + bytes)."""
    body = path.read_bytes()
    return hashlib.sha1(f"blob {len(body)}\0".encode() + body).hexdigest()


def get(path):
    url = API + path
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "Axeon-Core-Harvester"}
    if TOKEN:
        headers["Authorization"] = f"Bearer {TOKEN}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.load(resp)
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as exc:
        print(f"  ! {path}: {exc}", file=sys.stderr)
        return None


def first_line(text):
    return (text or "").strip().splitlines()[0] if (text or "").strip() else ""


def harvest_world(world, core_sha, previous_files):
    slug = world["link"].rstrip("/").split("github.com/")[-1]
    print(f"Reading {slug} ...")
    repo = get(f"/repos/{slug}")
    if not repo:
        return None
    branch = repo.get("default_branch", "main")
    commits = get(f"/repos/{slug}/commits?sha={branch}&per_page=6") or []
    pulls = get(f"/repos/{slug}/pulls?state=all&per_page=6&sort=updated&direction=desc") or []
    issues = get(f"/repos/{slug}/issues?state=open&per_page=6&sort=updated&direction=desc") or []
    law = get(f"/repos/{slug}/contents/AGENTS.md?ref={branch}")
    law_sha = law.get("sha") if isinstance(law, dict) else None
    tree = get(f"/repos/{slug}/git/trees/{branch}?recursive=1")
    file_paths = sorted(
        e["path"] for e in (tree or {}).get("tree", [])
        if e.get("type") == "blob"
    )
    shelves = {}
    for path in file_paths:
        shelf = path.split("/")[0] if "/" in path else "(root)"
        shelves[shelf] = shelves.get(shelf, 0) + 1
    new_scrolls = [p for p in file_paths if p not in previous_files] if previous_files else []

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

    changed_files = []
    if commits:
        detail = get(f"/repos/{slug}/commits/{commits[0].get('sha')}")
        if detail:
            changed_files = [f.get("filename") for f in detail.get("files", [])[:8]]

    return {
        "pushedAt": repo.get("pushed_at"),
        "defaultBranch": branch,
        "sealIntact": law_sha == core_sha,
        "sealBlob": law_sha,
        "openNotices": repo.get("open_issues_count", 0),
        "scrollCount": len(file_paths),
        "shelves": shelves,
        "filePaths": file_paths,
        "newScrolls": new_scrolls,
        "treeTruncated": bool((tree or {}).get("truncated", False)),
        "latestCommits": latest_commits,
        "changedFiles": changed_files,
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


def main():
    config = json.loads(WORLDS.read_text(encoding="utf-8"))
    previous = {}
    if NEWS.exists():
        try:
            previous = json.loads(NEWS.read_text(encoding="utf-8")).get("worlds", {})
        except json.JSONDecodeError:
            pass

    core_sha = git_blob_sha(CORE_LAW)
    worlds = {}
    for world in config["worlds"]:
        old = previous.get(world["id"], {})
        result = harvest_world(world, core_sha, set(old.get("filePaths", [])))
        if result:
            worlds[world["id"]] = result
            status = "seal intact" if result["sealIntact"] else "SEAL DRIFTED"
            print(f"  {world['name']}: {status}, {result['scrollCount']} scrolls, {len(result['newScrolls'])} new")
        elif world["id"] in previous:
            worlds[world["id"]] = previous[world["id"]]
            print(f"  Keeping last known news for {world['id']}")

    if not worlds:
        print("No worlds could be read; leaving data/news.json untouched.", file=sys.stderr)
        return 1

    output = {
        "harvestedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "coreSeal": {"blobSha": core_sha, "intactEverywhere": all(w.get("sealIntact") for w in worlds.values())},
        "worlds": worlds,
    }
    NEWS.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {NEWS.relative_to(ROOT)} ({output['harvestedAt']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
