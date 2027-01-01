/* The Axeon Core — Hall of Records
   Reads data/worlds.json, data/news.json, the two deep folios
   (data/erathor.json, data/alderich.json), the Stage II indexes
   (data/index/*.json), the keeper's newsflash (data/herald.json) and the
   hand-kept hex map, and renders the chronicle.
   No build step, no dependencies. The Core observes; it never writes to a world. */

const content = document.getElementById('content');
const plaque = document.getElementById('seal-plaque');
const motto = document.getElementById('motto');
const tabs = Array.from(document.querySelectorAll('.tab'));
let data = null;
let news = null;
let worldMap = null;
let herald = null;
const folios = {};
const indexes = {};
let turnFilter = 'all';
let happeningFilter = 'all';
let atlasFilter = 'all';
let indexFilter = 'all';
let indexTerm = '';
let searchTerm = '';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

// Works both at the GitHub Pages site root (/AXEON-CORE/) and locally at /site/.
const basePrefix = location.pathname.replace(/\/[^/]*$/, '').endsWith('/site') ? '../' : '';
const asset = (path) => basePrefix + path.replace(/^\.\//, '').replace(/^\.\.\//, '');

// Resolve the painted heraldry, panorama and hero portrait from the shared assets folder.
document.querySelectorAll('[data-asset]').forEach((el) => { el.src = asset(el.dataset.asset); });
document.documentElement.style.setProperty(
  '--panorama-image', `url("${asset('../assets/axeon-citadel-banner.jpg')}")`
);
document.documentElement.style.setProperty(
  '--background-image', `url("${asset('../assets/axeon-background.jpg')}")`
);

// Gilded HoMM3-style resource icons.
function resourceIcon(kind) {
  const icons = {
    scroll: '<rect x="4" y="5" width="16" height="14" rx="2" fill="#f4e4bc" stroke="#694515" stroke-width="1.5"/><path d="M7 9h10M7 12h10M7 15h6" stroke="#8a5b27" stroke-width="1.4"/><path d="M3 6v12M21 6v12" stroke="#f7dc93" stroke-width="2.4" stroke-linecap="round"/>',
    crown: '<path d="M3 17h18l-1.5-9-5 4L12 6l-2.5 6-5-4z" fill="#e8c46c" stroke="#694515" stroke-width="1.4"/><rect x="4" y="18" width="16" height="2.5" rx="1" fill="#f7dc93" stroke="#694515" stroke-width="1"/><circle cx="12" cy="14" r="1.4" fill="#8b222b"/>',
    book: '<path d="M12 7C10 5 7 5 4 5v13c3 0 6 0 8 2z" fill="#2c457d" stroke="#f7dc93" stroke-width="1.4"/><path d="M12 7c2-2 5-2 8-2v13c-3 0-6 0-8 2z" fill="#3b5792" stroke="#f7dc93" stroke-width="1.4"/><path d="M12 7v13" stroke="#f7dc93" stroke-width="1.4"/>',
    hourglass: '<path d="M6 3h12v2l-5 6 5 6v2H6v-2l5-6-5-6z" fill="#d8ae57" stroke="#694515" stroke-width="1.4"/><path d="M5 3h14M5 21h14" stroke="#f7dc93" stroke-width="2" stroke-linecap="round"/><path d="M9 19h6" fill="#f7dc93"/>',
    seal: '<circle cx="12" cy="12" r="8" fill="#a6323b" stroke="#f7dc93" stroke-width="1.6"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#f7dc93" stroke-width=".8" opacity=".7"/><path d="M12 8v8M8.5 12h7" stroke="#f7dc93" stroke-width="1.6"/>',
    quill: '<path d="M20 3c-6 1-11 5-13 11l-2 5 4-2c6-2 10-7 11-13z" fill="#f4e4bc" stroke="#694515" stroke-width="1.4"/><path d="M5 19l5-5" stroke="#694515" stroke-width="1.6" stroke-linecap="round"/>',
    tower: '<path d="M6 21V9l-2-4 3 1 1-2h8l1 2 3-1-2 4v12z" fill="#3b5792" stroke="#f7dc93" stroke-width="1.4"/><path d="M10 21v-6h4v6" fill="#f7dc93" stroke="#694515" stroke-width="1"/><circle cx="12" cy="11" r="1.3" fill="#f7dc93"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[kind] || icons.seal}</svg>`;
}

const worldById = (id) => data.worlds.find((w) => w.id === id);
const folioOf = (id) => folios[id] || null;

// Links out of the Hall open a kingdom's own webpage first — never its
// repository. The harvest records that page per scroll as siteUrl; where an
// older mirror has none, the kingdom's front door is the destination and the
// repository address (url/link) is kept only as provenance.
function kingdomHome(w) {
  return (w && w.website) || '';
}

function pageHref(worldId, item) {
  if (item && item.siteUrl) return item.siteUrl;
  const w = worldById(worldId);
  if (w && w.website) return w.website;
  return (item && item.url) || (w && w.link) || '';
}

function scrollHref(world, s, doc) {
  return pageHref(world.id, {
    siteUrl: (s && s.siteUrl) || (doc && doc.siteUrl) || '',
    url: (s && s.url) || (doc && doc.url) || '',
    path: (s && s.path) || (doc && doc.path) || ''
  });
}

function worldLabel(id) {
  if (id === 'core') return 'The Core';
  const w = worldById(id);
  return w ? w.name : id;
}

function badge(id) {
  return `<span class="badge ${esc(id)}">${esc(worldLabel(id))}</span>`;
}

function fmtDate(iso) {
  if (!iso) return 'not yet recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return esc(`${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`);
}

// What the harvest has read from a world. There is no seal to check: the Core
// keeps the record, it does not police the law inside a world.
function harvestBadge(id) {
  const n = news && news.worlds && news.worlds[id];
  if (!n) return '<span class="seal-unknown">Not yet read</span>';
  return `<span class="seal-ok">&#10022; ${esc(n.scrollCount || 0)} scrolls read</span>`;
}

const pips = (n) => {
  const k = Math.max(0, Math.min(5, Number(n) || 0));
  return `<span class="pips" aria-label="threat ${k} of 5">${'&#9760;'.repeat(k)}<span class="pips-off">${'&#183;'.repeat(5 - k)}</span></span>`;
};

/* ---------- shared building blocks ---------- */

function sectionBlock(id, title, lede, body) {
  return `<section class="record-block" id="${esc(id)}">
    <h2>${esc(title)}</h2>
    ${lede ? `<p class="lede">${lede}</p>` : ''}
    ${body}
  </section>`;
}

function contentsNav(items) {
  if (!items.length) return '';
  return `<nav class="contents" aria-label="Contents of this folio">
    <span class="contents-label">Contents</span>
    ${items.map((i) => `<button class="chip" data-scroll="${esc(i.id)}">${esc(i.label)}</button>`).join('')}
  </nav>`;
}

function table(head, rows, cls) {
  return `<div class="table-wrap"><table class="lore-table ${cls || ''}">
    <thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function factsGrid(pairs) {
  return `<div class="fact-grid">${pairs.filter(Boolean).map(([label, value]) =>
    `<div class="fact"><span class="fact-label">${esc(label)}</span><span class="fact-value">${value}</span></div>`
  ).join('')}</div>`;
}

function field(label, value) {
  if (!value) return '';
  return `<p class="card-field"><span class="card-key">${esc(label)}</span>${value}</p>`;
}

function timelineList(entries) {
  return `<ul class="timeline">${entries.map((e) =>
    `<li><span class="when">${esc(e.when)}</span>${esc(e.what)}</li>`
  ).join('')}</ul>`;
}

function canonChips(w) {
  const keys = Object.keys(w.canon || {});
  if (!keys.length) return '';
  return `<div class="canon-chips">${keys.map((k) =>
    `<div class="canon-group"><h4>${esc(k)}</h4><p>${w.canon[k].map((v) => `<span class="chip static">${esc(v)}</span>`).join(' ')}</p></div>`
  ).join('')}</div>`;
}

/* ---------- harvested news ---------- */

// Find a scroll of a world's own mirror by its path.
function folioDoc(worldId, path) {
  const f = folioOf(worldId);
  if (!f) return null;
  for (const shelf of f.shelves || []) {
    for (const doc of shelf.documents || []) {
      if (doc.path === path) return doc;
    }
  }
  return null;
}

// The first real sentence of a scroll — a line of the world's own voice.
function scrollExcerpt(doc, limit = 260) {
  if (!doc) return '';
  const blocks = doc.blocks || [];
  const summary = String(doc.summary || '').trim();
  const usable = (b) => b && b.text && b.text !== '---' && b.text.trim().length > 70 && b.text.trim() !== summary;
  const pick = blocks.find((b) => b.type === 'prose' && usable(b))
    || blocks.find((b) => b.type === 'quote' && usable(b))
    || blocks.find(usable);
  if (!pick) return '';
  const text = pick.text.replace(/\s+/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit).replace(/\s+\S*$/, '')}…` : text;
}

// One scroll of the news, read from the world's own mirror.
function scrollNews(world, s, opts) {
  const doc = folioDoc(world.id, s.path);
  const title = s.title || (doc && doc.title) || s.path;
  const summary = s.summary || (doc && doc.summary) || '';
  const shelf = s.shelf || (doc && doc.shelf) || '';
  const url = scrollHref(world, s, doc);
  const when = s.date ? fmtDate(s.date) : '';
  const excerpt = opts && opts.excerpt ? scrollExcerpt(doc, opts.excerpt) : '';
  return `<li class="scroll-news">
      <div class="news-head">${badge(world.id)}${shelf ? `<span class="shelf-tag">${esc(shelf)}</span>` : ''}${when ? `<span class="news-when inline">${when}</span>` : ''}</div>
      <h4><a href="${esc(url)}" target="_blank" rel="noopener">${esc(title)}</a></h4>
      ${summary ? `<p class="news-summary">${esc(summary)}</p>` : ''}
      ${excerpt ? `<p class="news-excerpt">${esc(excerpt)}</p>` : ''}
    </li>`;
}

// The newest scrolls of a world, newest first, as the harvest read them.
function worldScrolls(w) {
  const n = news && news.worlds && news.worlds[w.id];
  return (n && n.latestScrolls) || [];
}

// Infrastructure and upkeep files are not happenings; only the world's own scrolls.
const NEWS_HOUSEKEEPING = new Set(['readme.md', 'changelog.md', 'contributing.md', 'index.html']);
function isNewsScrollPath(path) {
  const low = String(path || '').toLowerCase();
  const name = low.split('/').pop();
  if (NEWS_HOUSEKEEPING.has(name) || name.startsWith('.')) return false;
  if (/^(\.github|tools|assets|site)\//.test(low)) return false;
  return low.endsWith('.md') || (low.startsWith('data/') && low.endsWith('.json'));
}

// The scrolls a world has added since the last harvest, as far as its mirror knows them.
function newScrollsOf(w) {
  const n = news && news.worlds && news.worlds[w.id];
  if (!n || !n.newScrolls) return [];
  return n.newScrolls.filter((p) => isNewsScrollPath(p) && folioDoc(w.id, p));
}

function newsCard(w) {
  const n = news && news.worlds && news.worlds[w.id];
  if (!n) return `<article class="news-card"><h3>${esc(w.name)}</h3><p class="lede">No harvest recorded yet.</p></article>`;
  const scrolls = worldScrolls(w);
  const grown = newScrollsOf(w);
  return `<article class="news-card">
    <div class="news-head">${badge(w.id)} ${harvestBadge(w.id)}</div>
    <p class="news-when">Last heard from: ${fmtDate(n.pushedAt)}</p>
    ${scrolls.length ? `<h3>The newest word from ${esc(w.name)}</h3>
      <ul class="feed scroll-feed">${scrolls.slice(0, 4).map((s) => scrollNews(w, s, { excerpt: 240 })).join('')}</ul>`
    : `<p class="news-meta">No scrolls have been read from this world yet.</p>`}
    ${grown.length ? `<h3>New scrolls since the last harvest (${esc(grown.length)})</h3>
      <ul class="feed">${grown.slice(0, 3).map((p) => scrollNews(w, { path: p })).join('')}</ul>
      ${grown.length > 3 ? `<p class="news-meta">And ${esc(grown.length - 3)} more in The Chronicle.</p>` : ''}` : ''}
    <h3>The Archive</h3>
    <p class="news-meta"><strong>${esc(n.scrollCount)} scrolls</strong> across ${Object.keys(n.shelves || {}).length} shelves${n.treeTruncated ? ' (partial listing)' : ''}.</p>
    <p class="news-shelves">${Object.entries(n.shelves || {}).sort((a, b) => b[1] - a[1]).map(([s, c]) => `<span>${esc(s)} <b>${esc(c)}</b></span>`).join('')}</p>
    <a class="gold-btn" href="${esc(kingdomHome(w) || w.link)}" target="_blank" rel="noopener">Visit ${esc(w.name)} &#8599;</a>
  </article>`;
}

function newsSection(onlyId) {
  if (!news || !news.worlds) return '';
  const worlds = onlyId ? data.worlds.filter((w) => w.id === onlyId) : data.worlds;
  const heading = onlyId ? `Latest News from ${esc(worlds[0].name)}` : 'Latest News from the Worlds';
  const note = news.harvestedAt ? `Harvested by the Core at ${fmtDate(news.harvestedAt)}` : '';
  return `<h2>${heading}</h2>
    <p class="lede">${note}. The newest scrolls each world has written, read straight from its own archive; the Core observes and never writes there.</p>
    <div class="news-grid">${worlds.map(newsCard).join('')}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>`;
}

// A fuller news panel: the world's newest scrolls, its new scrolls, its open doors.
function newsPanel(w) {
  const n = news && news.worlds && news.worlds[w.id];
  if (!n) {
    return `<article class="news-panel"><div class="panel-head">${badge(w.id)} <span class="seal-unknown">Not yet read</span></div>
      <p class="lede">The Core has not yet read this world.</p></article>`;
  }
  const f = folioOf(w.id);
  const scrolls = worldScrolls(w);
  const grown = newScrollsOf(w);
  const threads = (f && f.threads) || [];
  return `<article class="news-panel">
    <div class="panel-head">${badge(w.id)} ${harvestBadge(w.id)}</div>
    <p class="news-when">Last heard from: ${fmtDate(n.pushedAt)} · branch <code>${esc(n.defaultBranch || 'main')}</code></p>
    ${factsGrid([
      ['Scrolls', `<strong>${esc(n.scrollCount || 0)}</strong>`],
      ['Shelves', `<strong>${Object.keys(n.shelves || {}).length}</strong>`],
      ['New since last harvest', `<strong>${esc(grown.length)}</strong>`],
      ['Open threads', `<strong>${esc(threads.length)}</strong>`]
    ])}
    <h3>The newest word from ${esc(w.name)}</h3>
    <ul class="feed scroll-feed">${scrolls.slice(0, 6).map((s) => scrollNews(w, s, { excerpt: 280 })).join('') || '<li class="feed-empty">No scrolls read yet.</li>'}</ul>
    ${grown.length ? `<h3>New scrolls since the last harvest</h3>
      <ul class="feed">${grown.map((p) => scrollNews(w, { path: p })).join('')}</ul>` : ''}
    ${threads.length ? `<h3>Doors left ajar</h3>
      <ul class="threads">${threads.slice(0, 5).map((t) => `<li>${esc(t.text)} <span class="thread-source">— <a href="${esc(pageHref(w.id, t))}" target="_blank" rel="noopener">${esc(t.document)}</a></span></li>`).join('')}</ul>` : ''}
    <h3>Shelf inventory</h3>
    <p class="news-shelves">${Object.entries(n.shelves || {}).sort((a, b) => b[1] - a[1]).map(([s, c]) => `<span>${esc(s)} <b>${esc(c)}</b></span>`).join('')}</p>
    <a class="gold-btn" href="${esc(kingdomHome(w) || w.link)}" target="_blank" rel="noopener">Open ${esc(w.name)}&#8217;s own pages &#8599;</a>
  </article>`;
}

const NARRATIVE_SHELVES = new Set(['stories', 'chronicles', 'tavern', 'happenings', 'news']);
function happeningRank(item) {
  const added = item.status === 'added' ? 0 : 2;
  const shelf = String(item.shelf || (item.path || '').split('/')[0]).toLowerCase();
  return added + (NARRATIVE_SHELVES.has(shelf) ? 0 : 1);
}

// Every newly written scroll from both worlds, newest first, with new tales and
// chronicles ahead of incidental edits to reference shelves.
function happeningItems() {
  if (!news || !news.worlds) return [];
  const items = [];
  data.worlds.forEach((w) => {
    const seen = new Set();
    worldScrolls(w).forEach((s) => {
      if (!isNewsScrollPath(s.path) || seen.has(s.path)) return;
      seen.add(s.path);
      items.push({ world: w.id, ...s });
    });
    const n = news.worlds[w.id];
    newScrollsOf(w).forEach((p) => {
      if (seen.has(p)) return;
      seen.add(p);
      const doc = folioDoc(w.id, p);
      items.push({
        world: w.id, path: p, title: (doc && doc.title) || p,
        summary: (doc && doc.summary) || '', shelf: (doc && doc.shelf) || '',
        url: (doc && doc.url) || '', siteUrl: (doc && doc.siteUrl) || '',
        date: n && n.pushedAt, status: 'added'
      });
    });
  });
  return items.sort((a, b) =>
    happeningRank(a) - happeningRank(b) || new Date(b.date || 0) - new Date(a.date || 0)
  );
}

function happeningsSection(limit) {
  if (!news || !news.worlds) {
    return `<section class="record-block" id="happenings"><h2>Happenings from the Two Worlds</h2><p class="lede">No harvest recorded yet.</p></section>`;
  }
  const all = happeningItems();
  const shown = happeningFilter === 'all' ? all : all.filter((i) => i.world === happeningFilter);
  const filters = `<div class="filters">
    ${['all', ...data.worlds.map((w) => w.id)].map((f) =>
      `<button class="filter-btn ${happeningFilter === f ? 'active' : ''}" data-happening-filter="${f}">${f === 'all' ? 'Both worlds' : esc(worldLabel(f))}</button>`
    ).join('')}
  </div>`;
  const list = shown.slice(0, limit).map((s) => {
    const doc = folioDoc(s.world, s.path);
    const excerpt = scrollExcerpt(doc, 240);
    return `<li class="scroll-news">
      <div class="news-head">${badge(s.world)}
        ${s.status === 'added' ? '<span class="shelf-tag">new scroll</span>' : ''}
        ${s.shelf ? `<span class="shelf-tag">${esc(s.shelf)}</span>` : ''}
        ${s.date ? `<span class="news-when inline">${fmtDate(s.date)}</span>` : ''}
      </div>
      <h4><a href="${esc(scrollHref(worldById(s.world), s, doc))}" target="_blank" rel="noopener">${esc(s.title || (doc && doc.title) || s.path)}</a></h4>
      ${s.summary ? `<p class="news-summary">${esc(s.summary)}</p>` : ''}
      ${excerpt ? `<p class="news-excerpt">${esc(excerpt)}</p>` : ''}
    </li>`;
  }).join('');
  return `<section class="record-block" id="happenings">
    <div class="section-head">
      <div><h2>Happenings from the Two Worlds</h2>
      <p class="lede" style="margin-bottom:0">The newest tales, chronicles and scrolls read from both kingdoms, newest first${news.harvestedAt ? ` · harvested ${fmtDate(news.harvestedAt)}` : ''}.</p></div>
      ${filters}
    </div>
    <ul class="feed scroll-feed">${list || '<li class="feed-empty">No scrolls have been read yet.</li>'}</ul>
    ${shown.length > limit ? `<p class="news-meta">Showing ${limit} of ${shown.length} happenings — the rest are in The Chronicle.</p>` : ''}
  </section>`;
}

/* ---------- dispatches ---------- */

function turnRow(t) {
  const href = t.world === 'core' ? '' : pageHref(t.world, t);
  const title = href
    ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(t.title)}</a>`
    : esc(t.title);
  return `<li class="dispatch">
    <span class="dispatch-date">${esc(t.handDate || t.date)}</span>
    <span class="dispatch-meta">${badge(t.world)}${t.shelf ? `<span class="shelf-tag">${esc(t.shelf)}</span>` : ''}${t.status === 'added' ? '<span class="shelf-tag">new scroll</span>' : ''}</span>
    <div><h4>${title}</h4><p>${esc(t.text)}</p></div>
  </li>`;
}

const normTitle = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Dispatches read straight from the harvest: every newest scroll of both
// worlds, newest first. These take their place on their own — no hand need
// write them into the record for the Latest Dispatches to stay current.
function harvestedDispatches() {
  if (!news || !news.worlds) return [];
  const items = happeningItems().map((s) => {
    const doc = folioDoc(s.world, s.path);
    return {
      world: s.world, path: s.path,
      shelf: s.shelf || (doc && doc.shelf) || '',
      status: s.status || '', harvested: true,
      title: s.title || (doc && doc.title) || s.path,
      text: s.summary || scrollExcerpt(doc, 320) || '',
      date: s.date ? fmtDate(s.date) : '',
      rawDate: s.date || '',
      siteUrl: s.siteUrl || (doc && doc.siteUrl) || '',
      url: s.url || (doc && doc.url) || ''
    };
  });
  return items.sort((a, b) => new Date(b.rawDate || 0) - new Date(a.rawDate || 0));
}

// The dispatch list as the Hall shows it: the harvest's newest scrolls first,
// so it follows both worlds as they grow; where the Core has recorded its own
// turn for the same scroll, that turn supplies the words (and its in-world
// date). Handwritten turns with no harvested scroll of their own — the Core's
// own turns among them — are kept after, in the order they were set down.
function allDispatches() {
  const harvested = harvestedDispatches().slice(0, 30);
  const hand = (data && data.turns) || [];
  const used = new Set();
  const merged = harvested.map((h) => {
    const nh = normTitle(h.title);
    const idx = hand.findIndex((t, i) => {
      if (used.has(i) || t.world !== h.world) return false;
      if (t.path && h.path && t.path === h.path) return true;
      const nt = normTitle(t.title);
      return Boolean(nt && nh && (nt.includes(nh) || nh.includes(nt)));
    });
    if (idx < 0) return h;
    used.add(idx);
    return { ...h, title: hand[idx].title, text: hand[idx].text, handDate: hand[idx].date };
  });
  hand.forEach((t, i) => { if (!used.has(i)) merged.push({ ...t, harvested: false }); });
  return merged;
}

function dispatchSection(turns, title, lede, showFilters) {
  const filtered = showFilters && turnFilter !== 'all'
    ? turns.filter((t) => t.world === turnFilter)
    : turns;
  const filters = showFilters ? `<div class="filters">
    ${['all', 'erathor', 'alderich', 'core'].map((f) =>
      `<button class="filter-btn ${turnFilter === f ? 'active' : ''}" data-filter="${f}">${f === 'all' ? 'All turns' : esc(worldLabel(f))}</button>`
    ).join('')}
  </div>` : '';
  return `<div class="section-head"><div><h2>${esc(title)}</h2><p class="lede" style="margin-bottom:0">${esc(lede)}</p></div>${filters}</div>
    <ul class="dispatch-list">${filtered.map(turnRow).join('')}</ul>`;
}

/* ---------- the lantern herald (one-page newsflash) ---------- */

// The newsflash lives in assets/ so the Pages workflow (site/ + data/ + assets/
// copied into _site/) deploys it alongside the Hall, and asset() resolves it
// both locally at /site/ and at the deployed root. Its words are written by the
// keeper in data/herald.json — never harvested, never fetched.
const HERALD_PDF = () => asset('../assets/The-Lantern-Herald.pdf');

function heraldActions() {
  const pdf = HERALD_PDF();
  return `<div class="herald-actions">
      <a class="gold-btn" href="${esc(pdf)}" target="_blank" rel="noopener">Open the PDF &#8599;</a>
      <a class="gold-btn herald-btn-blue" href="${esc(pdf)}" download>Download PDF</a>
    </div>`;
}

function heraldTeaser() {
  const pdf = HERALD_PDF();
  const headline = (herald && herald.headline) || 'The Lantern Herald';
  const deck = (herald && herald.deck) || 'The news of two kingdoms, told short on one page.';
  return `<section class="herald-teaser" aria-label="The Lantern Herald, the newsflash">
    <p class="herald-eyebrow">Extra! Extra! &middot; The newsflash &middot; One page, plain words</p>
    <h3>${esc(headline)}</h3>
    <p>${esc(deck)}</p>
    <div class="herald-actions">
      <button type="button" class="gold-btn" data-view="herald">Read The Lantern Herald &#8594;</button>
      <a class="gold-btn herald-btn-blue" href="${esc(pdf)}" target="_blank" rel="noopener">Open the PDF &#8599;</a>
      <a class="gold-btn herald-btn-blue" href="${esc(pdf)}" download>Download PDF</a>
    </div>
  </section>`;
}

function renderHerald() {
  const pdf = HERALD_PDF();
  const page1 = asset('../assets/herald-page-1.jpg');
  const h = herald || {};
  const items = h.items || [];
  const watch = h.watch || {};
  return `<div class="herald-hero">
      <p class="herald-eyebrow">Extra! Extra! &middot; The news of two kingdoms, told short</p>
      <h2>The Lantern Herald</h2>
      <p class="herald-hero-sub">${esc(h.headline || '')}</p>
      <p class="herald-hero-meta">${esc(h.dateline || '')}</p>
    </div>
    <p class="lede">${esc(h.deck || '')}</p>
    ${heraldActions()}
    <div class="herald-pages">
      <figure>
        <a href="${esc(pdf)}" target="_blank" rel="noopener" aria-label="Open The Lantern Herald PDF">
          <img src="${esc(page1)}" alt="The Lantern Herald: ${esc(h.headline || 'the newsflash')} — one page of the news of Erathor and Alderich">
        </a>
        <figcaption><strong>One page, no more.</strong> Six happenings from both sides of the Western Sea,
        each short enough to read on the stairs, and one thread worth watching.</figcaption>
      </figure>
    </div>
    <section class="record-block" id="herald-inside">
      <h2>Today&rsquo;s Flash</h2>
      <p class="lede">Read it here in a minute — or take the page away with you.</p>
      <ul class="anchors">
        ${items.map((i) => `<li>${i.tag ? `<span class="shelf-tag">${esc(i.tag)}</span> ` : ''}<strong>${esc(i.title)}</strong> — ${esc(i.text)}</li>`).join('')}
      </ul>
      ${watch.text ? `<div class="crisis-box">
        <h3>${esc(watch.title || 'The one to watch')}</h3>
        <p>${esc(watch.text)}</p>
      </div>` : ''}
      ${factsGrid([
        ['Format', 'A4 &middot; exactly one page'],
        ['Written', esc(h.writtenAt || 'by hand, at the Core')],
        ['By', 'The keeper of the Core'],
        ['From', 'The records of both kingdoms']
      ])}
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <section class="record-block" id="herald-read">
      <h2>Read the Page</h2>
      <p class="lede">The newsflash, embedded below — one page, set in the manner of the old chronicles.</p>
      <div class="herald-viewer">
        <object data="${esc(pdf)}" type="application/pdf" aria-label="The Lantern Herald, one page">
          <iframe src="${esc(pdf)}" title="The Lantern Herald &mdash; one page" loading="lazy"></iframe>
          <p class="herald-fallback">Your browser would not show the embedded page.
          <a href="${esc(pdf)}" target="_blank" rel="noopener">Open the PDF &#8599;</a> or
          <a href="${esc(pdf)}" download>download it</a> instead.</p>
        </object>
      </div>
      ${heraldActions()}
    </section>
    <p class="conflict-source-note">The newsflash is the Core&rsquo;s own telling, written by the keeper's hand from the
    records of both worlds — no harvest and no feed writes a word of it. The folios below hold the worlds&rsquo; own
    scrolls, exactly as each kingdom wrote them.</p>
    <div class="conflict-actions">
      <button class="gold-btn" data-view="conflict">Open The Conflict dossier &#8594;</button>
      <button class="gold-btn" data-view="index">Open the World Index &#8594;</button>
      <button class="gold-btn" data-view="erathor">Open Erathor&rsquo;s folio &#8594;</button>
      <button class="gold-btn" data-view="alderich">Open Alderich&rsquo;s folio &#8594;</button>
    </div>`;
}

/* ---------- hall of records ---------- */

function renderHall() {
  const foliosCards = data.worlds.map((w) => `<article class="folio">
    <div class="banner-wrap">
      <img src="${esc(asset(w.banner))}" alt="${esc(w.name)} — ${esc(w.capital)}">
      <div class="banner-caption">
        <span class="realm">${esc(w.name)}</span>
        <span class="epithet">${esc(w.epithet)}</span>
      </div>
    </div>
    <div class="folio-body">
      <p class="age">${esc(w.age)}</p>
      <p>${esc(w.description)}</p>
      <p class="folio-meta"><strong>Capital:</strong> ${esc(w.capital)}<br>
      <strong>Standing crisis:</strong> ${esc(w.crisis)}</p>
      <button class="gold-btn" data-view="${esc(w.id)}">Open the folio &#8594;</button>
    </div>
  </article>`).join('');

  const newest = allDispatches().slice(0, 4).map(turnRow).join('');

  const grown = news && news.worlds ? data.worlds.map((w) => {
    const scrolls = newScrollsOf(w);
    if (!scrolls.length) return '';
    return `<div class="grown-row">${badge(w.id)}
      <span class="grown-label">New scrolls since the last harvest:</span>
      ${scrolls.map((p) => { const d = folioDoc(w.id, p); return `<a href="${esc(pageHref(w.id, d))}" target="_blank" rel="noopener">${esc(d.title)}</a>`; }).join('')}</div>`;
  }).join('') : '';

  return `<h2>Hall of Records</h2>
    <p class="lede">The gathered memory of the two kingdoms, kept at the Core. Newest happenings appear first.</p>
    ${heraldTeaser()}
    ${newsSection()}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Two Kingdoms</h2>
    <p class="lede">Each world lives its own life; here we keep its record. Open a folio for its peoples, gods, places, magic, beasts, and open threads.</p>
    <div class="folio-grid">${foliosCards}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${happeningsSection(5)}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2 style="font-size:20px">The Newest Word at the Core</h2>
    <ul class="dispatch-list">${newest}</ul>
    ${grown ? `<div class="ornament">&#10038; &#10022; &#10038;</div>
      <h2>Freshly Grown</h2>
      <p class="lede">Scrolls the last harvest had not seen before.</p>
      ${grown}` : ''}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${dispatchSection(allDispatches(), 'Latest Dispatches', 'The newest word from both worlds, read from the latest harvest as it arrives — with the Core&#8217;s own recorded turns kept beneath. Filter by world, or by the Core itself.', true)}`;
}

/* ---------- the world folios (mirrored from each world's own scrolls) ---------- */

function allDocuments(folio) {
  if (!folio) return [];
  return folio.shelves.flatMap((s) => s.documents.map((d) => ({ ...d, shelf: s })));
}

const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function blockHtml(b) {
  const caption = b.caption ? `<h4 class="block-caption">${esc(b.caption)}</h4>` : '';
  if (b.type === 'table') {
    return `<div class="scroll-block">${caption}<div class="table-wrap"><table class="lore-table dense">
      <thead><tr>${(b.head || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${(b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></div>`;
  }
  if (b.type === 'list') {
    return `<div class="scroll-block">${caption}<ul class="anchors">${(b.items || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`;
  }
  if (b.type === 'pre') {
    return `<div class="scroll-block">${caption}<pre class="scroll-map">${esc(b.text)}</pre></div>`;
  }
  if (b.type === 'quote') {
    return `<div class="scroll-block">${caption}<blockquote class="scroll-quote">${esc(b.text)}</blockquote></div>`;
  }
  return `<div class="scroll-block">${caption}<p>${esc(b.text)}</p></div>`;
}

function documentCard(doc, w) {
  return `<details class="scroll-card">
    <summary>
      <span class="scroll-head"><span class="scroll-title">${esc(doc.title)}</span><span class="scroll-path">${esc(doc.path)}</span></span>
      ${doc.summary ? `<span class="scroll-summary">${esc(doc.summary)}</span>` : ''}
    </summary>
    <div class="scroll-body">
      ${(doc.blocks || []).map(blockHtml).join('')}
      <a class="source-link" href="${esc(pageHref(w.id, doc))}" target="_blank" rel="noopener">Read this scroll in ${esc(w.name)}&#8217;s own pages &#8599;</a>
    </div>
  </details>`;
}

function archiveStamp(w, f) {
  if (!f) return '';
  const when = f.generatedAt ? fmtDate(f.generatedAt) : 'an unknown hour';
  const commit = f.commit && f.commit.sha ? `<code>${esc(f.commit.sha)}</code>` : 'the latest commit';
  return `<div class="archive-stamp">
    <p><strong>Mirrored from ${esc(w.name)}'s own archive</strong> at ${when}, from ${commit}${f.commit && f.commit.title ? ` — ${esc(f.commit.title)}` : ''}.</p>
    <p class="news-meta">${esc(f.stats.documents)} scrolls across ${esc(f.stats.shelves)} shelves · ${esc(f.stats.tables)} tables · ${esc(f.stats.threads)} open threads · ${esc(Number(f.stats.words).toLocaleString('en-GB'))} words.
    The harvest rebuilds this mirror every six hours; nothing here is written by hand, and nothing is written back into the world.</p>
  </div>`;
}

// Pull a short list of names out of a world's own tables or lists (best effort).
function nameList(folio, titleRe, headRe) {
  if (!folio) return [];
  const names = [];
  for (const doc of allDocuments(folio)) {
    if (!titleRe.test(doc.title) && !titleRe.test(doc.path)) continue;
    for (const b of doc.blocks) {
      if (b.type === 'table' && headRe.test(b.head[0] || '')) {
        b.rows.forEach((r) => r[0] && names.push(r[0]));
      } else if (b.type === 'list' && !/rite|price|worship|holy|festival|calendar|moon|day/i.test(b.caption || '')) {
        b.items.forEach((item) => {
          const name = item.split(/ — | —|: |\.\s/)[0].replace(/\.$/, '');
          if (name && name.length > 1 && name.length < 44) names.push(name);
        });
      }
    }
    if (names.length >= 4) break;
  }
  return Array.from(new Set(names)).slice(0, 12);
}

function renderWorld(w) {
  const f = folioOf(w.id);
  const facts = [
    ['Age', w.age],
    ['Capital', w.capital],
    ['Crown', w.ruler],
    ...(w.claimant ? [['Rival claimant', w.claimant]] : []),
    ...(w.missing ? [['Missing', w.missing]] : []),
    ...(w.powers ? [['Powers of the realm', w.powers.join(' · ')]] : [])
  ];
  const turns = allDispatches().filter((t) => t.world === w.id);
  const parts = [];

  if (f) {
    f.shelves.forEach((shelf) => {
      parts.push({
        id: `${w.id}-${slug(shelf.key)}`,
        label: shelf.title,
        html: sectionBlock(`${w.id}-${slug(shelf.key)}`, shelf.title,
          `${esc(shelf.holds)} <span class="shelf-count">${shelf.documents.length} ${shelf.documents.length === 1 ? 'scroll' : 'scrolls'}</span>`,
          shelf.documents.map((doc) => documentCard(doc, w)).join(''))
      });
    });

    if ((f.threads || []).length) {
      parts.push({
        id: `${w.id}-threads`,
        label: 'Open Threads',
        html: sectionBlock(`${w.id}-threads`, 'Doors Left Ajar',
          'Everything this world has marked unresolved, gathered from its own scrolls — the hooks its next keeper is meant to pick up.',
          `<ul class="threads numbered">${f.threads.map((t) =>
            `<li>${esc(t.text)} <span class="thread-source">— <a href="${esc(pageHref(w.id, t))}" target="_blank" rel="noopener">${esc(t.document)}</a></span></li>`
          ).join('')}</ul>`)
      });
    }
  }

  parts.push({
    id: `${w.id}-ages`,
    label: 'Ages',
    html: sectionBlock(`${w.id}-ages`, 'Chronicle of Ages', `The turning-points of ${esc(w.name)}, as the world keeps them.`,
      timelineList(w.timeline || []))
  });

  parts.push({
    id: `${w.id}-record`,
    label: 'The Core Record',
    html: sectionBlock(`${w.id}-record`, 'The Core Record', 'What the Core holds for this world, and how it keeps it.',
      factsGrid([
        ['Voice', esc(w.voice)],
        ['Last harvest', esc((news && news.worlds && news.worlds[w.id] && fmtDate(news.worlds[w.id].pushedAt)) || 'not yet read')],
        ['Scrolls indexed', esc((indexOf(w.id) || { stats: {} }).stats.entries || '—')],
        ['Law in this world', 'its own <code>AGENTS.md</code>, kept inside the world'],
        ['Canon rule', `<em>${esc(w.canonRule)}</em>`]
      ]) +
      `<h3>Canon anchors kept at the Core</h3>${canonChips(w)}
       <a class="gold-btn" href="${esc(kingdomHome(w) || w.link)}" target="_blank" rel="noopener">Visit ${esc(w.name)} &#8599;</a>`)
  });

  return `<div class="world-banner">
      <img src="${esc(asset(w.banner))}" alt="${esc(w.name)} — ${esc(w.capital)}">
      <div class="world-title"><h2>${esc(w.name)}</h2><p>${esc(w.epithet)}</p></div>
    </div>
    <p class="lede">${esc(w.description)}</p>
    <div class="stat-row">${facts.map(([label, value]) =>
      `<div class="stat"><span class="label">${esc(label)}</span><span class="value">${esc(value)}</span></div>`
    ).join('')}</div>
    <div class="crisis-box">
      <span class="wax-seal" aria-hidden="true">&#10038;</span>
      <h3>Now unfolding — ${esc(w.crisis)}</h3>
      <p>${esc(w.crisisDetail)}</p>
    </div>
    ${contentsNav(parts.map((p) => ({ id: p.id, label: p.label })))}
    ${archiveStamp(w, f)}
    ${f ? '' : `<p class="search-hint">The mirror of this world has not been built yet. Run <code>tools/harvest.py</code> to read its scrolls.</p>`}
    ${parts.map((p) => p.html).join('')}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${newsSection(w.id)}
    ${dispatchSection(turns, 'Recorded Turns', `Turns noted for ${esc(w.name)}.`, false)}`;
}

/* ---------- the chronicle (news desk + search) ---------- */

function flattenBlocks(doc) {
  return (doc.blocks || []).map((b) => {
    if (b.type === 'table') return `${b.caption || ''} ${(b.rows || []).map((r) => r.join(' ')).join(' ')}`;
    if (b.type === 'list') return `${b.caption || ''} ${(b.items || []).join(' ')}`;
    return `${b.caption || ''} ${b.text || ''}`;
  }).join(' ').replace(/\s+/g, ' ').slice(0, 1600);
}

function buildIndex() {
  const idx = [];
  const add = (world, kind, title, text) => idx.push({ world, kind, title: String(title || ''), text: String(text || '') });
  data.worlds.forEach((w) => {
    add(w.id, 'World', w.name, [w.epithet, w.description, w.crisis, w.crisisDetail].filter(Boolean).join(' · '));
    const f = folioOf(w.id);
    if (!f) return;
    (f.shelves || []).forEach((shelf) => {
      (shelf.documents || []).forEach((doc) => {
        add(w.id, shelf.title, doc.title, `${doc.summary || ''} ${flattenBlocks(doc)}`);
      });
    });
    (f.threads || []).forEach((t) => add(w.id, 'Open thread', t.document, t.text));
  });
  data.turns.forEach((t) => add(t.world, 'Dispatch', t.title, `${t.date} · ${t.text}`));
  if (data.conflict) {
    const c = data.conflict;
    add('core', 'Conflict', c.title, [c.status, c.updated, c.summary].filter(Boolean).join(' · '));
    (c.positions || []).forEach((p) => add(p.world, 'Conflict position', p.title, p.text));
    (c.facts || []).forEach((f) => add('core', 'Conflict fact', f.label, f.value));
    (c.questions || []).forEach((q) => add(q.world, 'Conflict open question', q.text, q.path));
  }
  add('core', 'Broadsheet', 'The Lantern Herald', 'EXTRA EXTRA newsflash breaking news one page PDF A4 Erathor Alderich King Therion missing Prince Rowan Elira Cassian Dimming lanterns going out name is fuel sixty-second lamp lit by flint fen oil no name Rook Hali Wren Halloway three-quarters of an hour behind Received in oil Perrin Ash old price Therion coin shadow one step lower second flight 108 steps stair Dragonspire Barrow sixty-two marks clay tree and crown Axeonwardens guild sworn to no god Axeon Roll Seal Watch Edda Voss Saren Voss Mabs Till door-book King Aldric white flame Far Lantern A name said no Rune sealed scrolls glossed unbroken wax Brotherhood of the Sealed Core Ysolde Mark First Keeper bright axe Hearth Roll of the Lost Elowen Bram Serrick Thornwood 1800 Crowns Hearthcross Drawer Watch third drawer nine names True Word Press First Broadsheet Kerrin of the Quays reply box pinned whole Gullhaven West shore reply same moon corrections same size of ink Mournlands ash-fires bone crown dead turned west Grey Gull quest Fenling Nightscale silver black and white royal blue header one page newsflash');
  if (news && news.worlds) {
    data.worlds.forEach((w) => {
      const n = news.worlds[w.id];
      if (!n) return;
      (n.latestCommits || []).forEach((c) => add(w.id, 'Commit', c.title, [c.sha, c.author].filter(Boolean).join(' · ')));
      (n.recentScrolls || []).forEach((s) => add(w.id, 'Scroll', `#${s.number} ${s.title}`, s.state));
    });
  }
  return idx;
}

let searchIndex = null;

function searchResults() {
  const q = searchTerm.trim().toLowerCase();
  if (!q) return `<p class="search-hint">Search every folio, rumour, spell, figure and turn kept at the Core — for example <em>lantern</em>, <em>Mournlands</em>, <em>sphere</em>, <em>Tobin</em>, <em>stair</em>.</p>`;
  if (!searchIndex) searchIndex = buildIndex();
  const terms = q.split(/\s+/).filter(Boolean);
  const hits = searchIndex.filter((e) => {
    const hay = `${e.title} ${e.text} ${e.kind}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  }).sort((a, b) => {
    const at = a.title.toLowerCase().includes(q) ? 0 : 1;
    const bt = b.title.toLowerCase().includes(q) ? 0 : 1;
    return at - bt || a.title.localeCompare(b.title);
  });
  if (!hits.length) return `<p class="search-hint">Nothing in the record answers to “${esc(searchTerm.trim())}”. Try a broader word.</p>`;
  return `<p class="search-count">${hits.length} ${hits.length === 1 ? 'entry' : 'entries'} in the record</p>
    <ul class="search-hits">${hits.slice(0, 80).map((h) => `<li>
      ${badge(h.world)}
      <div><p class="hit-kind">${esc(h.kind)}</p>
      <h4>${esc(h.title)}</h4>
      <p class="hit-text">${esc(h.text.length > 260 ? `${h.text.slice(0, 257)}…` : h.text)}</p></div>
    </li>`).join('')}</ul>`;
}

function renderChronicle() {
  const worlds = data.worlds;

  const shape = worlds.map((w) => {
    const f = folioOf(w.id);
    const shelves = f ? f.shelves.map((s) => `<span class="chip static">${esc(s.title)} <b>${s.documents.length}</b></span>`).join(' ') : '';
    return `<article class="happen-card">
      <div class="news-head">${badge(w.id)} ${f ? `<span class="seal-ok">&#10022; Mirrored</span>` : '<span class="seal-unknown">Not yet mirrored</span>'}</div>
      ${f ? `<p class="news-meta">${esc(f.stats.documents)} scrolls · ${esc(f.stats.tables)} tables · ${esc(f.stats.threads)} open threads · ${esc(Number(f.stats.words).toLocaleString('en-GB'))} words · mirrored ${fmtDate(f.generatedAt)}</p>
        <p class="news-shelves">${shelves}</p>` : `<p class="news-meta">Run <code>tools/harvest.py</code> to mirror this world.</p>`}
      <h3>Chronicle of ages</h3>
      <ul class="timeline">${(w.timeline || []).map((t) => `<li><span class="when">${esc(t.when)}</span>${esc(t.what)}</li>`).join('')}</ul>
    </article>`;
  }).join('');

  return `<h2>The Chronicle</h2>
    <p class="lede">Every word the Core has read from the two worlds — harvested news, mirrored archives, and the turns we keep by hand.</p>
    <section class="record-block" id="search">
      <h2>Search the Record</h2>
      <p class="lede">Every mirrored scroll, every open thread, every dispatch — searched in the browser.</p>
      <label class="search-box">
        <span class="search-icon" aria-hidden="true">&#9906;</span>
        <input id="record-search" type="search" placeholder="Search the record…" value="${esc(searchTerm)}" autocomplete="off" aria-label="Search the record">
      </label>
      <div id="search-results" aria-live="polite">${searchResults()}</div>
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${happeningsSection(60)}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>Word from the Worlds</h2>
    <p class="lede">${news && news.harvestedAt ? `Harvested by the Core at ${fmtDate(news.harvestedAt)}` : 'Not yet harvested'}. The newest scrolls, the open doors, and the shelves of each world, read straight from its own archive.</p>
    <div class="news-grid">${worlds.map(newsPanel).join('')}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Shape of Each World</h2>
    <p class="lede">What the mirror holds this hour, and the ages each world keeps its own account by.</p>
    <div class="news-grid">${shape}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${dispatchSection(allDispatches(), 'The Core\'s Dispatches', 'The newest dispatches from both worlds as the harvest reads them, and every turn the Core has recorded by hand. Filter by world, or by the Core itself.', true)}`;
}

/* ---------- the current conflict between the kingdoms ---------- */

// The Conflict view is deliberately narrower than The Chronicle: it gathers
// only the scrolls and turns that bear on the current cross-sea dispute.
function conflictTurn(item) {
  const turns = (data.turns || []).filter((t) => t.world === item.world);
  const doc = folioDoc(item.world, item.path);
  const byPath = turns.find((t) => t.path === item.path);
  if (byPath) return byPath;
  const byTitle = turns.find((t) => doc && t.title === doc.title);
  if (byTitle) return byTitle;
  if (item.turnTitle) return turns.find((t) => t.title === item.turnTitle) || null;
  const byDate = turns.filter((t) => t.date === item.when);
  return byDate.length === 1 ? byDate[0] : null;
}

function conflictTimeline(items) {
  return (items || []).map((item) => {
    const turn = conflictTurn(item);
    const doc = folioDoc(item.world, item.path);
    const title = (turn && turn.title) || (doc && doc.title) || item.path;
    const text = (turn && turn.text) || (doc && doc.summary) || '';
    const href = pageHref(item.world, doc || {});
    return `<li class="conflict-timeline-item">
      <span class="conflict-timeline-when">${esc(item.when)}</span>
      <div class="conflict-timeline-body">
        <div class="news-head">${badge(item.world)}</div>
        <h3><a href="${esc(href)}" target="_blank" rel="noopener">${esc(title)}</a></h3>
        ${text ? `<p>${esc(text)}</p>` : ''}
      </div>
    </li>`;
  }).join('');
}

function renderConflict() {
  const c = data.conflict;
  if (!c) {
    return `<h2>The Conflict</h2><p class="lede">The current conflict dossier has not been recorded yet.</p>`;
  }

  const facts = (c.facts || []).map((f) => [f.label, esc(f.value)]);
  const positions = (c.positions || []).map((p) => `<article class="conflict-position ${esc(p.world)}">
    ${badge(p.world)}
    <h3>${esc(p.title)}</h3>
    <p>${esc(p.text)}</p>
    <button class="gold-btn" data-view="${esc(p.world)}">Open ${esc(worldLabel(p.world))} folio &#8594;</button>
  </article>`).join('');

  const intel = (c.intel || []).map((item) => {
    const doc = folioDoc(item.world, item.path);
    const w = worldById(item.world);
    if (!doc) {
      return `<article class="conflict-intel-card conflict-intel-missing">
        ${badge(item.world)}
        <p class="conflict-intel-note">${esc(item.note || '')}</p>
        <h3>${esc(item.path)}</h3>
        <p>This scroll is not in the latest mirror yet. Open ${esc(worldLabel(item.world))}'s own pages to read the archive.</p>
        <a class="source-link" href="${esc(pageHref(item.world, {}))}" target="_blank" rel="noopener">Open ${esc(worldLabel(item.world))} &#8599;</a>
      </article>`;
    }
    return `<article class="conflict-intel-card">
      <p class="conflict-intel-note">${esc(item.note || '')}</p>
      ${documentCard(doc, w)}
    </article>`;
  }).join('');

  const questions = (c.questions || []).map((q) => {
    const doc = folioDoc(q.world, q.path);
    const title = (doc && doc.title) || q.path;
    return `<li>${badge(q.world)}<div>${esc(q.text)} <span class="thread-source">— <a href="${esc(pageHref(q.world, doc || {}))}" target="_blank" rel="noopener">${esc(title)}</a></span></div></li>`;
  }).join('');
  const threadList = questions
    ? `<ul class="threads numbered conflict-threads">${questions}</ul>`
    : '<p class="search-hint">No open questions have been recorded yet.</p>';

  return `<div class="conflict-hero">
      <p class="conflict-eyebrow">${esc(c.eyebrow)}</p>
      <h2>${esc(c.title)}</h2>
      <p class="conflict-status">${esc(c.status)}</p>
      <p class="conflict-updated">${esc(c.updated)}</p>
    </div>
    <section class="record-block" id="conflict-situation">
      <h2>Current situation</h2>
      <p class="lede">${esc(c.summary)}</p>
      ${factsGrid(facts)}
      <div class="conflict-positions">${positions}</div>
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <section class="record-block" id="conflict-timeline">
      <h2>The turning of the dispute</h2>
      <p class="lede">The selected turns that brought the two kingdoms to this hour — from the first cipher to the open letter and its answer.</p>
      <ol class="conflict-timeline">${conflictTimeline(c.timeline)}</ol>
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <section class="record-block" id="conflict-intelligence">
      <h2>Intelligence from both shores</h2>
      <p class="lede">Expand a scroll to read its mirrored contents. Every card links onward to the kingdom's own pages; the full archives remain in their respective folios.</p>
      <div class="conflict-intel-grid">${intel}</div>
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <section class="record-block" id="conflict-threads">
      <h2>Doors left ajar</h2>
      <p class="lede">The live questions gathered from the latest intelligence, checked against the later scrolls above. An old thread is not treated as current merely because an earlier dossier marked it unresolved.</p>
      ${threadList}
    </section>
    <div class="conflict-actions">
      <button class="gold-btn" data-view="twins">Compare the Twin Crowns &#8594;</button>
      <button class="gold-btn" data-view="erathor">Open Erathor's folio &#8594;</button>
      <button class="gold-btn" data-view="alderich">Open Alderich's folio &#8594;</button>
      <button class="gold-btn" data-view="atlas">Open the World Atlas &#8594;</button>
    </div>
    <p class="conflict-source-note">Source links open each kingdom's own webpage first. The repository address remains provenance in the harvested data.</p>`;
}

/* ---------- the twin crowns (comparison) ---------- */

function renderTwins() {
  const e = worldById('erathor');
  const a = worldById('alderich');
  const ef = folioOf('erathor');
  const af = folioOf('alderich');
  const en = news && news.worlds && news.worlds.erathor;
  const an = news && news.worlds && news.worlds.alderich;

  const names = (list) => (list && list.length ? list.join(' · ') : '—');
  const shelfNames = (f) => (f ? f.shelves.map((s) => s.title).join(' · ') : '—');
  const stats = (f, key) => (f && f.stats ? String(f.stats[key]) : '—');

  const rows = [
    ['Epithet', esc(e.epithet), esc(a.epithet)],
    ['Reckoning', esc(e.age), esc(a.age)],
    ['Capital', esc(e.capital), esc(a.capital)],
    ['Crown', esc(e.ruler) + (e.claimant ? `<br><span class="card-sub">Rival: ${esc(e.claimant)}</span>` : ''), esc(a.ruler)],
    ['Powers of the realm', esc((e.powers || ['The Crown, the Lantern Order and the Conclave']).join(' · ')), esc((a.powers || []).join(' · '))],
    ['Standing crisis', `<strong>${esc(e.crisis)}</strong><br><span class="card-sub">${esc(e.crisisDetail)}</span>`, `<strong>${esc(a.crisis)}</strong><br><span class="card-sub">${esc(a.crisisDetail)}</span>`],
    ['Gods, as the world names them', names(nameList(ef, /god|pantheon|faith|deit/i, /god|deit|name/i)), names(nameList(af, /god|pantheon|faith|deit/i, /god|deit|name/i))],
    ['Magic, as the world sorts it', names(nameList(ef, /magic|spell|sphere|school/i, /school|sphere|name/i)), names(nameList(af, /magic|spell|sphere|school/i, /school|sphere|name/i))],
    ['Shelves it keeps', esc(shelfNames(ef)), esc(shelfNames(af))],
    ['Scrolls mirrored', `${stats(ef, 'documents')} scrolls · ${stats(ef, 'tables')} tables`, `${stats(af, 'documents')} scrolls · ${stats(af, 'tables')} tables`],
    ['Open threads', `${stats(ef, 'threads')} marked unresolved`, `${stats(af, 'threads')} marked unresolved`],
    ['Words kept', esc(ef ? Number(ef.stats.words).toLocaleString('en-GB') : '—'), esc(af ? Number(af.stats.words).toLocaleString('en-GB') : '—')],
    ['The archive harvest', en ? `${esc(en.scrollCount)} files on ${Object.keys(en.shelves || {}).length} shelves` : 'not yet read', an ? `${esc(an.scrollCount)} files on ${Object.keys(an.shelves || {}).length} shelves` : 'not yet read'],
    ['Scrolls indexed', `${esc((indexOf('erathor') || { stats: {} }).stats.entries || '—')} in the index · ${esc((indexOf('erathor') || { stats: {} }).stats.categories || '—')} categories`, `${esc((indexOf('alderich') || { stats: {} }).stats.entries || '—')} in the index · ${esc((indexOf('alderich') || { stats: {} }).stats.categories || '—')} categories`],
    ['Mirrored at', ef ? fmtDate(ef.generatedAt) : '—', af ? fmtDate(af.generatedAt) : '—']
  ];

  return `<h2>The Twin Crowns</h2>
    <p class="lede">Two kingdoms kept in one record — set side by side, as the Core keeps them. Neither world knows the other exists.</p>
    <div class="twin-heads">
      <button class="twin-head" data-view="erathor">
        <img src="${esc(asset(e.banner))}" alt="${esc(e.name)} — ${esc(e.capital)}">
        <span class="realm">${esc(e.name)}</span><span class="epithet">${esc(e.epithet)}</span>
      </button>
      <button class="twin-head" data-view="alderich">
        <img src="${esc(asset(a.banner))}" alt="${esc(a.name)} — ${esc(a.capital)}">
        <span class="realm">${esc(a.name)}</span><span class="epithet">${esc(a.epithet)}</span>
      </button>
    </div>
    <div class="table-wrap"><table class="lore-table twin-table">
      <thead><tr><th>Aspect</th><th>${esc(e.name)}</th><th>${esc(a.name)}</th></tr></thead>
      <tbody>${rows.map(([aspect, l, r]) => `<tr><td class="aspect">${esc(aspect)}</td><td>${l}</td><td>${r}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>Where the Two Agree</h2>
    <p class="lede">The law both worlds keep, though neither is told of the other.</p>
    <ul class="anchors">
      <li><strong>Magic always costs.</strong> Erathor's Price Law and Alderich's tithe of the spheres are the same rule told twice.</li>
      <li><strong>Every power wants something.</strong> Kept in the gods, the guilds, and the doors left ajar.</li>
      <li><strong>Rumour is free; fact is not.</strong> Both worlds let a rumour be contradicted and forbid a fact to be erased.</li>
      <li><strong>Time moves by the chronicle.</strong> Neither world jumps ahead; each advances in small, recorded turns.</li>
    </ul>
    <div class="twin-actions">
      <button class="gold-btn" data-view="erathor">Open the folio of Erathor &#8594;</button>
      <button class="gold-btn" data-view="alderich">Open the folio of Alderich &#8594;</button>
      <button class="gold-btn" data-view="atlas">Open the World Hex Atlas &#8594;</button>
    </div>`;
}

/* ---------- world hex atlas ---------- */

function renderAtlas() {
  const mapImg = asset('../assets/axeon-world-hex-map.png');
  const mapSvg = asset('../assets/axeon-world-hex-map.svg');
  const places = (worldMap && worldMap.places) || [];
  const shown = atlasFilter === 'all' ? places : places.filter((p) => p.realm === atlasFilter);
  const filters = `<div class="filters">
    ${[
      ['all', 'All coordinates'],
      ['erathor', 'Erathor'],
      ['alderich', 'Alderich'],
      ['ocean', 'Western Sea']
    ].map(([id, lbl]) =>
      `<button class="filter-btn ${atlasFilter === id ? 'active' : ''}" data-atlas-filter="${id}">${esc(lbl)}</button>`
    ).join('')}
  </div>`;

  const rows = shown.map((p) => {
    const realmLabel = p.realm === 'ocean' ? '<span class="badge core">Western Sea</span>' : badge(p.realm);
    const local = p.local ? `<code>L(${p.local[0]},${p.local[1]})</code>` : '—';
    return [
      `<strong>${esc(p.name)}</strong>`,
      realmLabel,
      local,
      `<code>W(${p.world[0]},${p.world[1]})</code>`,
      `<code>Grid(${p.grid[0]},${p.grid[1]})</code>`,
      `<code>Axial(${p.axial[0]},${p.axial[1]})</code>`,
      esc(String(p.notes || '').replace(/_/g, ' '))
    ];
  });

  return `<h2>The World Hex Atlas</h2>
    <p class="lede">A 90&times;35 pointy-top odd-r hex projection (<code>step 4.0</code>, <code>row 3.4641</code>, wrapping longitude across the Meridian of the Grey Weed) drawn from the hand-kept coordinate sheet <code>data/world_coordinates.md</code> by <code>tools/build_world_map.py</code> — a keeper's tool, redrawn by hand, never by the harvest.</p>
    <figure class="atlas-frame">
      <img src="${esc(mapImg)}" alt="The Axeon Core World Hex Atlas — 90 by 35 hex projection of Erathor, Alderich, and the Great Western Sea">
    </figure>
    <div class="atlas-actions">
      <a class="gold-btn" href="${esc(mapImg)}" target="_blank" rel="noopener">Open Full-Resolution PNG &#8599;</a>
      <a class="gold-btn" href="${esc(mapSvg)}" target="_blank" rel="noopener">Open Vector SVG &#8599;</a>
    </div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <div class="section-head">
      <div><h2>The Coordinate Index</h2>
      <p class="lede" style="margin-bottom:0">${places.length} landmarks verified against <code>data/world_coordinates.md</code> with zero hex collisions.</p></div>
      ${filters}
    </div>
    ${places.length ? table(['Place', 'Realm', 'Local Atlas', 'World W(X,Y)', 'Hex Grid', 'Axial H(q,r)', 'Notes'], rows, 'dense') : '<p class="search-hint">Run <code>tools/build_world_map.py</code> to generate <code>data/world_map.json</code>.</p>'}`;
}

/* ---------- the world index (Stage II) ---------- */

// data/index/<world>.json — every scroll of a world, categorised by the world's
// own shelves. Generated by the harvest; this view only reads it.
function indexOf(id) {
  return indexes[id] || null;
}

function indexCategories() {
  if (indexFilter === 'all') {
    return data.worlds.flatMap((w) => {
      const idx = indexOf(w.id);
      return idx ? idx.categories.map((c) => ({ world: w, category: c })) : [];
    });
  }
  const w = worldById(indexFilter);
  const idx = w ? indexOf(w.id) : null;
  return idx ? idx.categories.map((c) => ({ world: w, category: c })) : [];
}

function indexEntries() {
  const term = indexTerm.trim().toLowerCase();
  return indexCategories().flatMap(({ world, category }) =>
    category.entries
      .filter((e) => !term || `${e.title} ${e.summary} ${e.path} ${category.title}`.toLowerCase().includes(term))
      .map((e) => ({ world, category, entry: e }))
  );
}

function renderIndex() {
  const built = data.worlds.filter((w) => indexOf(w.id));
  if (!built.length) {
    return `<h2>The World Index</h2>
      <p class="lede">The index of each world is built by the harvest, which has not yet run.
      Once it has, every scroll of both kingdoms appears here, sorted by the world's own shelves.</p>
      <p class="search-hint">Run <code>python3 tools/harvest.py</code> to write <code>data/index/</code>.</p>`;
  }

  const filters = `<div class="filters">
    ${[['all', 'Both worlds'], ...data.worlds.map((w) => [w.id, w.name])].map(([id, label]) =>
      `<button class="filter-btn ${indexFilter === id ? 'active' : ''}" data-index-filter="${esc(id)}">${esc(label)}</button>`
    ).join('')}
  </div>`;

  const entries = indexEntries();
  const stats = built.map((w) => {
    const idx = indexOf(w.id);
    return `<div class="stat"><span class="label">${esc(w.name)}</span>
      <span class="value">${esc(idx.stats.entries)} scrolls · ${esc(idx.stats.categories)} categories · ${esc(idx.stats.threads)} open threads</span></div>`;
  }).join('');

  const rows = entries.map(({ world, category, entry }) => [
    `<a href="${esc(pageHref(world.id, entry))}" target="_blank" rel="noopener"><strong>${esc(entry.title)}</strong></a>
     <span class="card-sub">${esc(entry.path)}</span>`,
    badge(world.id),
    esc(category.title),
    esc(entry.summary || ''),
    esc(entry.date ? fmtDate(entry.date) : 'not yet heard from'),
    entry.threads ? `${esc(entry.threads)} open` : '—'
  ]);

  const categories = indexCategories().map(({ world, category }) => {
    const term = indexTerm.trim().toLowerCase();
    const shown = category.entries.filter((e) => !term || `${e.title} ${e.summary} ${e.path} ${category.title}`.toLowerCase().includes(term));
    if (!shown.length) return '';
    return `<section class="record-block">
      <h2>${esc(category.title)} <span class="shelf-count">${shown.length} ${shown.length === 1 ? 'scroll' : 'scrolls'}</span></h2>
      <p class="lede">${esc(world.name)} &middot; every scroll the world keeps in <code>${esc(category.key)}</code>, newest word first.</p>
      <ul class="anchors">
        ${shown.map((e) => `<li><a href="${esc(pageHref(world.id, e))}" target="_blank" rel="noopener"><strong>${esc(e.title)}</strong></a>
          ${e.threads ? '<span class="shelf-tag">open thread</span>' : ''}<br>
          <span class="card-sub">${esc(e.summary || e.path)}</span></li>`).join('')}
      </ul>
    </section>`;
  }).join('');

  return `<h2>The World Index</h2>
    <p class="lede">Stage II of the record: every scroll of both kingdoms in one index, sorted by the
    categories each world keeps its own shelves in. Nothing here is typed by hand — the harvest reads a
    world's shelves and the index follows them, so a new <code>currencies/</code> or <code>happenings/</code>
    drawer appears of its own accord.</p>
    <div class="stat-row">${stats}</div>
    <div class="section-head">
      <div><h2>Browse the Index</h2>
      <p class="lede" style="margin-bottom:0">${entries.length} ${entries.length === 1 ? 'scroll' : 'scrolls'} match. Search by name, place or word.</p></div>
      ${filters}
    </div>
    <label class="search-box">
      <span class="search-icon" aria-hidden="true">&#9906;</span>
      <input id="index-search" type="search" placeholder="Search the index — a name, a place, a word…" value="${esc(indexTerm)}" autocomplete="off" aria-label="Search the world index">
    </label>
    ${entries.length ? table(['Scroll', 'World', 'Category', 'Summary', 'Last heard from', 'Open'], rows, 'dense') : '<p class="search-hint">Nothing in the index answers to that. Try a broader word.</p>'}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Index by Category</h2>
    <p class="lede">The world's own drawers, exactly as the harvest found them.</p>
    ${categories}`;
}

/* ---------- the rules, the tools, and how the record is kept ---------- */

function renderLaw() {
  return `<h2>The Law of the Core</h2>
    <p class="lede">What the Core keeps, and what the worlds are never told. There is no sealed law here any more:
    the old <code>worldagents.md</code> and its <code>AGENTS.sha256</code> seal are gone, and each kingdom now keeps
    its own <code>AGENTS.md</code>, tended inside that world.</p>
    <h3>The Four Rules</h3>
    <ol class="rule-list">${data.core.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    <h3>What the Hall Holds</h3>
    ${table(['File', 'What it keeps', 'Who writes it'], [
      ['<code>data/worlds.json</code>', "The curated digest: each world's age, crown, crisis, canon anchors, chronology, shelves, the Core's hand-recorded turns, and the current Conflict dossier.", 'the keeper, by hand'],
      ['<code>data/news.json</code>', "The harvest: each world's newest scrolls, new scrolls since the last harvest, shelves and notices, refreshed every six hours.", 'the harvest'],
      ['<code>data/erathor.json</code>', "The mirror of Erathor's own archive: every scroll's title, summary, tables, lists, maps and open threads, grouped by the world's own shelves.", 'the harvest'],
      ['<code>data/alderich.json</code>', "The same mirror for Alderich, including its structured game data (towns, factions, heroes, monsters, spells, artifacts) read from its JSON.", 'the harvest'],
      ['<code>data/index/erathor.json</code>', 'Stage II: every scroll of the world as one index entry — title, category from its own shelf, path, short summary and the date it was last heard from.', 'the harvest'],
      ['<code>data/index/alderich.json</code>', 'The same index for Alderich.', 'the harvest'],
      ['<code>data/herald.json</code>', 'The words of the Lantern Herald: headline, deck, six happenings and the one thread to watch.', 'the keeper, by hand'],
      ['<code>data/world_coordinates.md</code>', 'The hand-kept coordinate sheet behind the World Hex Map: every fixed place, its four coordinate systems, and the projection rule.', 'the keeper, by hand']
    ])}
    <h3>The Handcrafted Tools</h3>
    <p>Three things are made by hand and are <strong>never</strong> run by the harvest, the schedule, or the Pages
    workflow. They are the keeper's work, done when a hand is needed:</p>
    <ol class="rule-list">
      <li><strong>The Lantern Herald</strong> — <code>tools/make_news_pdf.py</code> sets the keeper's words from
      <code>data/herald.json</code> into <code>assets/The-Lantern-Herald.pdf</code>: one A4 page, a short newsflash
      in plain words. Fetching a scroll does not write a sentence of it, so no automation touches it.</li>
      <li><strong>The World Hex Map</strong> — <code>tools/build_world_map.py</code> draws the atlas from the
      hand-kept <code>data/world_coordinates.md</code>, writing <code>assets/axeon-world-hex-map.svg</code>,
      <code>…png</code> and <code>data/world_map.json</code>. A new place is written into the sheet by the keeper
      and the map is redrawn by the keeper; the harvest never finds, moves or adds a coordinate.</li>
      <li><strong>The newsflash copy and the curated record</strong> — <code>data/herald.json</code>,
      <code>data/worlds.json</code> and the lines in <code>records/</code> are written by the keeper's own hand.</li>
    </ol>
    <pre class="command">python3 tools/make_news_pdf.py
python3 tools/build_world_map.py</pre>
    <h3>How to Keep This Record</h3>
    <p>On a schedule, <code>tools/harvest.py</code> reads both worlds and writes the mirrors, the news and the
    indexes: <code>data/news.json</code>, <code>data/erathor.json</code>, <code>data/alderich.json</code> and
    <code>data/index/</code>. The Core observes; it never writes into a world, and no part of a folio or an index
    is typed by hand.</p>
    <p>Only the Core's own record is written by hand: a dated entry in <code>turns</code> for a turn the Core itself
    takes, the matching line in <code>records/</code>, the newsflash, and the coordinate sheet. Merging to
    <code>main</code> publishes it to the Hall.</p>
    <p>The Hall's <strong>Latest Dispatches</strong> follow the harvest on their own: each new scroll takes its place
    there newest-first, so the dispatches stay current between one keeper's visit and the next. Where the Core has
    recorded its own turn for the same scroll, that turn supplies the words. And every link out of the Hall opens the
    kingdom's <strong>own webpage</strong> first — its Atlas, its Codex — never the repository; the repository address
    is kept in the data as provenance only.</p>
    <h3>When to Update the Webpage</h3>
    <p>Keeping the Hall of Records current takes <strong>three</strong> steps — running the harvest alone is not enough.</p>
    <ol class="rule-list">
      <li><strong>Run the harvest</strong> — <code>tools/harvest.py</code> pulls the latest scrolls and shelves from
      both worlds into <code>data/news.json</code>, <code>data/erathor.json</code>, <code>data/alderich.json</code>
      and <code>data/index/</code>. This is automatic on a schedule (every six hours) and on every manual workflow
      run, but it only mirrors what the worlds already wrote.</li>
      <li><strong>Make the handcrafted things</strong> — set the newsflash from <code>data/herald.json</code> with
      <code>tools/make_news_pdf.py</code>, and redraw the atlas with <code>tools/build_world_map.py</code> whenever a
      place is added to <code>data/world_coordinates.md</code>. Neither runs on a schedule; both are the keeper's.</li>
      <li><strong>Update the handwritten record</strong> — the curated information in <code>data/worlds.json</code>
      (turns, crises, canon anchors, timeline entries, shelf listings) and the matching chronicle lines in
      <code>records/</code> are <em>not</em> generated by the harvest. They must be written by the Core's keeper
      whenever a meaningful turn takes place: a new dispatch, a shift in crisis, a change of canon. Without this step
      the Hall will show the world's scrolls but miss the Core's own voice.</li>
    </ol>
    <p>In short: the harvest keeps the mirrors and the index fresh; the keeper keeps the record, the newsflash and the
    map alive. Both must happen before pushing to <code>main</code> — otherwise the webpage shows yesterday's world and
    last week's Core.</p>
    <h3>The Record Grows in Stages</h3>
    <p>The plan is kept in <code>docs/ARCHIVE-PLAN.md</code>: first dispatches and harvest, then per-world indexes
    (now in place — see <strong>The Index</strong>), later a mirror wiki. The two deep folios and the two indexes are
    the Core holding a world's full shape rather than its headlines.</p>`;
}

/* ---------- routing ---------- */

const VIEWS = () => ['hall', 'chronicle', 'herald', 'index', 'twins', 'conflict', 'atlas', 'law', ...data.worlds.map((w) => w.id)];

function render(keepScroll) {
  if (!data) return;
  const view = location.hash.replace('#', '') || 'hall';
  const known = VIEWS();
  const active = known.includes(view) ? view : 'hall';
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.view === active));
  const title = active === 'hall' ? 'Hall of Records'
    : active === 'chronicle' ? 'The Chronicle'
    : active === 'herald' ? 'The Lantern Herald'
    : active === 'index' ? 'The World Index'
    : active === 'twins' ? 'The Twin Crowns'
    : active === 'conflict' ? 'The Conflict'
    : active === 'atlas' ? 'World Hex Atlas'
    : active === 'law' ? 'The Law & the Tools'
    : (worldById(active) || {}).name;
  document.title = `${title} · The Axeon Core`;
  if (active === 'hall') content.innerHTML = renderHall();
  else if (active === 'chronicle') content.innerHTML = renderChronicle();
  else if (active === 'herald') content.innerHTML = renderHerald();
  else if (active === 'index') content.innerHTML = renderIndex();
  else if (active === 'twins') content.innerHTML = renderTwins();
  else if (active === 'conflict') content.innerHTML = renderConflict();
  else if (active === 'atlas') content.innerHTML = renderAtlas();
  else if (active === 'law') content.innerHTML = renderLaw();
  else content.innerHTML = renderWorld(worldById(active));
  if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-view]');
  if (tab) {
    e.preventDefault();
    location.hash = tab.dataset.view;
    return;
  }
  const filter = e.target.closest('[data-filter]');
  if (filter) {
    turnFilter = filter.dataset.filter;
    render(true);
    return;
  }
  const happening = e.target.closest('[data-happening-filter]');
  if (happening) {
    happeningFilter = happening.dataset.happeningFilter;
    render(true);
    return;
  }
  const atlas = e.target.closest('[data-atlas-filter]');
  if (atlas) {
    atlasFilter = atlas.dataset.atlasFilter;
    render(true);
    return;
  }
  const indexFilterBtn = e.target.closest('[data-index-filter]');
  if (indexFilterBtn) {
    indexFilter = indexFilterBtn.dataset.indexFilter;
    render(true);
    return;
  }
  const jump = e.target.closest('[data-scroll]');
  if (jump) {
    const target = document.getElementById(jump.dataset.scroll);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'index-search') {
    indexTerm = e.target.value;
    render(true);
    const box = document.getElementById('index-search');
    if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    return;
  }
  if (e.target && e.target.id === 'record-search') {
    searchTerm = e.target.value;
    const box = document.getElementById('search-results');
    if (box) box.innerHTML = searchResults();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
    const box = document.getElementById('record-search');
    if (box) { e.preventDefault(); box.focus(); }
  }
});

window.addEventListener('hashchange', () => render());

function fetchJson(path) {
  // Revalidate against the deployed files, so a fresh harvest is never held
  // back by a cached copy of yesterday's record.
  return fetch(basePrefix + path, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

Promise.all([
  fetchJson('data/worlds.json'),
  fetchJson('data/news.json').catch(() => null),
  fetchJson('data/erathor.json').catch(() => null),
  fetchJson('data/alderich.json').catch(() => null),
  fetchJson('data/world_map.json').catch(() => null),
  fetchJson('data/herald.json').catch(() => null)
])
  .then(([json, newsJson, erathorJson, alderichJson, mapJson, heraldJson]) => {
    data = json;
    news = newsJson;
    worldMap = mapJson;
    herald = heraldJson;
    if (erathorJson) folios.erathor = erathorJson;
    if (alderichJson) folios.alderich = alderichJson;

    // The Stage II indexes belong to the worlds the digest names.
    return Promise.all(data.worlds.map((w) =>
      fetchJson(`data/index/${w.id}.json`).catch(() => null)
    )).then((indexJson) => {
      data.worlds.forEach((w, i) => { if (indexJson[i]) indexes[w.id] = indexJson[i]; });
    });
  })
  .then(() => {
    const harvested = news && news.harvestedAt ? fmtDate(news.harvestedAt) : '';
    plaque.innerHTML = `<strong>The Keeper&rsquo;s Record</strong>&#10038; Two Kingdoms<code>${esc(harvested ? harvested.slice(0, 10) : 'not yet harvested')}</code>`;
    motto.textContent = data.core.motto;
    document.getElementById('hero-motto').textContent = data.core.motto;

    const worldNews = news && news.worlds ? Object.values(news.worlds) : [];
    const totalScrolls = worldNews.reduce((n, w) => n + (w.scrollCount || 0), 0);
    const mirrored = Object.keys(folios).reduce((n, id) => n + ((folios[id].stats || {}).documents || 0), 0);
    const openThreads = Object.keys(folios).reduce((n, id) => n + ((folios[id].stats || {}).threads || 0), 0);
    const indexed = Object.keys(indexes).reduce((n, id) => n + ((indexes[id].stats || {}).entries || 0), 0);
    const slots = [
      ['scroll', totalScrolls, 'Scrolls'],
      ['crown', data.worlds.length, 'Kingdoms'],
      ['book', mirrored, 'Mirrored'],
      ['seal', indexed, 'Indexed'],
      ['hourglass', data.turns.length, 'Turns'],
      ['quill', openThreads, 'Open threads']
    ];
    document.getElementById('resources').innerHTML = slots.map(([icon, value, label]) =>
      `<div class="resource-slot">${resourceIcon(icon)}<span class="resource-text"><span class="resource-value">${esc(value)}</span><span class="resource-label">${esc(label)}</span></span></div>`
    ).join('');

    const condition = document.getElementById('condition');
    const read = worldNews.filter((w) => w.scrollCount).length;
    condition.classList.toggle('warn', Boolean(news) && read !== data.worlds.length);
    condition.querySelector('.condition-text').textContent = !news
      ? 'Awaiting the harvest'
      : (read === data.worlds.length ? 'Both worlds read · record kept' : 'One world unread');
    render();
  })
  .catch(() => {
    content.innerHTML = `<h2>The scrolls could not be unrolled</h2>
      <p class="lede">This chronicle reads <code>data/worlds.json</code>, so it must be served rather than opened as a bare file.</p>
      <p>From the repository root, run <code>python3 -m http.server 8000</code> and open <code>/site/</code>.</p>`;
  });
