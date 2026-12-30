/* The Axeon Core — Hall of Records
   Reads data/worlds.json, data/news.json and the two deep folios
   (data/erathor.json, data/alderich.json) and renders the chronicle.
   No build step, no dependencies. The Core observes; it never writes to a world. */

const content = document.getElementById('content');
const plaque = document.getElementById('seal-plaque');
const motto = document.getElementById('motto');
const tabs = Array.from(document.querySelectorAll('.tab'));
let data = null;
let news = null;
const folios = {};
let turnFilter = 'all';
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
  return esc(d.toISOString().replace('T', ' · ').slice(0, 16).replace(/-/g, '/') + ' UTC');
}

function sealBadge(id) {
  const n = news && news.worlds && news.worlds[id];
  if (!n) return '<span class="seal-unknown">Seal not yet checked</span>';
  return n.sealIntact
    ? '<span class="seal-ok">&#10022; Seal intact</span>'
    : '<span class="seal-warn">&#9888; Seal drifted</span>';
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

function cardGrid(items, render, cls) {
  if (!items || !items.length) return '';
  return `<div class="lore-grid ${cls || ''}">${items.map(render).join('')}</div>`;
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

function newsCard(w) {
  const n = news && news.worlds && news.worlds[w.id];
  if (!n) return `<article class="news-card"><h3>${esc(w.name)}</h3><p class="lede">No harvest recorded yet.</p></article>`;
  const latest = n.latestCommits && n.latestCommits[0];
  const notices = n.openNoticesList || [];
  const scroll = n.recentScrolls && n.recentScrolls[0];
  return `<article class="news-card">
    <div class="news-head">${badge(w.id)} ${sealBadge(w.id)}</div>
    <p class="news-when">Last heard from: ${fmtDate(n.pushedAt)}</p>
    ${n.scrollCount ? `<h3>The Archive</h3>
      <p class="news-meta"><strong>${esc(n.scrollCount)} scrolls</strong> across ${Object.keys(n.shelves || {}).length} shelves${n.treeTruncated ? ' (partial listing)' : ''}.</p>
      ${n.newScrolls && n.newScrolls.length ? `<p class="news-meta"><strong>New scrolls since the last harvest:</strong> ${n.newScrolls.map((f) => `<code>${esc(f)}</code>`).join(' ')}</p>` : ''}
      <p class="news-shelves">${Object.entries(n.shelves || {}).sort((a, b) => b[1] - a[1]).map(([s, c]) => `<span>${esc(s)} <b>${esc(c)}</b></span>`).join('')}</p>` : ''}
    ${latest ? `<h3>Latest turn</h3>
      <p class="news-commit"><a href="${esc(latest.url)}" target="_blank" rel="noopener">${esc(latest.title)}</a></p>
      <p class="news-meta">${esc(latest.sha)} · ${esc(latest.author || 'unknown scribe')} · ${fmtDate(latest.date)}</p>` : ''}
    ${n.changedFiles && n.changedFiles.length ? `<p class="news-meta"><strong>Scrolls touched:</strong> ${n.changedFiles.map((f) => `<code>${esc(f)}</code>`).join(' ')}</p>` : ''}
    ${notices.length ? `<h3>Notices on the board (${esc(n.openNotices)})</h3>
      <ul class="feed">${notices.slice(0, 3).map((i) => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener">#${esc(i.number)} ${esc(i.title)}</a></li>`).join('')}</ul>`
      : `<p class="news-meta">No open notices on the board.</p>`}
    ${scroll ? `<p class="news-meta"><strong>Last scroll accepted:</strong> <a href="${esc(scroll.url)}" target="_blank" rel="noopener">#${esc(scroll.number)} ${esc(scroll.title)}</a> (${esc(scroll.state)})</p>` : ''}
    <a class="gold-btn" href="${esc(w.link)}" target="_blank" rel="noopener">Visit ${esc(w.name)} &#8599;</a>
  </article>`;
}

function newsSection(onlyId) {
  if (!news || !news.worlds) return '';
  const worlds = onlyId ? data.worlds.filter((w) => w.id === onlyId) : data.worlds;
  const heading = onlyId ? `Latest News from ${esc(worlds[0].name)}` : 'Latest News from the Worlds';
  const note = news.harvestedAt ? `Harvested by the Core at ${fmtDate(news.harvestedAt)}` : '';
  return `<h2>${heading}</h2>
    <p class="lede">${note}. Read straight from each world; the Core observes and never writes there.</p>
    <div class="news-grid">${worlds.map(newsCard).join('')}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>`;
}

// A fuller news panel, with every commit and scroll the harvest brought back.
function newsPanel(w) {
  const n = news && news.worlds && news.worlds[w.id];
  if (!n) {
    return `<article class="news-panel"><div class="panel-head">${badge(w.id)} <span class="seal-unknown">No harvest yet</span></div>
      <p class="lede">The Core has not yet read this world.</p></article>`;
  }
  const commits = n.latestCommits || [];
  const scrolls = n.recentScrolls || [];
  return `<article class="news-panel">
    <div class="panel-head">${badge(w.id)} ${sealBadge(w.id)}</div>
    <p class="news-when">Last heard from: ${fmtDate(n.pushedAt)} · branch <code>${esc(n.defaultBranch || 'main')}</code></p>
    ${factsGrid([
      ['Scrolls', `<strong>${esc(n.scrollCount || 0)}</strong>`],
      ['Shelves', `<strong>${Object.keys(n.shelves || {}).length}</strong>`],
      ['New since last harvest', `<strong>${esc((n.newScrolls || []).length)}</strong>`],
      ['Open notices', `<strong>${esc(n.openNotices || 0)}</strong>`]
    ])}
    ${n.newScrolls && n.newScrolls.length ? `<h3>New scrolls since the last harvest</h3>
      <p class="scroll-chips">${n.newScrolls.map((f) => `<code>${esc(f)}</code>`).join('')}</p>` : ''}
    <h3>The latest turns</h3>
    <ul class="feed">${commits.map((c) =>
      `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>
        <span class="feed-meta">${esc(c.sha)} · ${esc(c.author || 'unknown scribe')} · ${fmtDate(c.date)}</span></li>`
    ).join('') || '<li class="feed-empty">No commits read.</li>'}</ul>
    <h3>Scrolls delivered</h3>
    <ul class="feed">${scrolls.map((s) =>
      `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">#${esc(s.number)} ${esc(s.title)}</a>
        <span class="feed-meta">${esc(s.state)} · ${fmtDate(s.date)}</span></li>`
    ).join('') || '<li class="feed-empty">No scrolls recorded.</li>'}</ul>
    ${n.openNoticesList && n.openNoticesList.length ? `<h3>Notices on the board</h3>
      <ul class="feed">${n.openNoticesList.map((i) => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener">#${esc(i.number)} ${esc(i.title)}</a></li>`).join('')}</ul>` : ''}
    <h3>Shelf inventory</h3>
    <p class="news-shelves">${Object.entries(n.shelves || {}).sort((a, b) => b[1] - a[1]).map(([s, c]) => `<span>${esc(s)} <b>${esc(c)}</b></span>`).join('')}</p>
    <a class="gold-btn" href="${esc(w.link)}" target="_blank" rel="noopener">Read ${esc(w.name)} at the source &#8599;</a>
  </article>`;
}

function latestWordFeed() {
  if (!news || !news.worlds) return '<p class="lede">No harvest recorded yet.</p>';
  const items = [];
  data.worlds.forEach((w) => {
    const n = news.worlds[w.id];
    if (!n) return;
    (n.latestCommits || []).forEach((c) => items.push({ world: w.id, ...c }));
  });
  items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  if (!items.length) return '<p class="lede">No turns have been read yet.</p>';
  return `<ul class="feed word-feed">${items.map((c) => `<li>
      ${badge(c.world)}
      <div><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>
      <span class="feed-meta">${esc(c.sha)} · ${esc(c.author || 'unknown scribe')} · ${fmtDate(c.date)}</span></div>
    </li>`).join('')}</ul>`;
}

/* ---------- dispatches ---------- */

function turnRow(t) {
  return `<li class="dispatch">
    <span class="dispatch-date">${esc(t.date)}</span>
    ${badge(t.world)}
    <div><h4>${esc(t.title)}</h4><p>${esc(t.text)}</p></div>
  </li>`;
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

  const newest = data.turns.slice(0, 4).map(turnRow).join('');

  const doors = data.worlds.map((w) => {
    const f = folioOf(w.id);
    if (!f) return '';
    const open = (f.threads || []).slice(0, 3);
    const rumours = (f.rumours || []).filter((r) => r.status !== 'Confirmed').slice(0, 2);
    const items = open.length ? open : rumours.map((r) => r.text);
    if (!items.length) return '';
    return `<article class="door-card">
      <div class="news-head">${badge(w.id)}</div>
      <ul class="threads">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <button class="filter-btn" data-view="${esc(w.id)}">All of ${esc(w.name)}'s open threads &#8594;</button>
    </article>`;
  }).join('');

  const grown = news && news.worlds ? data.worlds.map((w) => {
    const n = news.worlds[w.id];
    if (!n || !n.newScrolls || !n.newScrolls.length) return '';
    return `<div class="grown-row">${badge(w.id)}
      <span class="grown-label">New since the last harvest:</span>
      ${n.newScrolls.map((f) => `<code>${esc(f)}</code>`).join('')}</div>`;
  }).join('') : '';

  return `<h2>Hall of Records</h2>
    <p class="lede">The gathered memory of the two kingdoms, kept at the Core. Newest turns appear first.</p>
    <h2 style="font-size:20px">The Newest Word</h2>
    <ul class="dispatch-list">${newest}</ul>
    ${newsSection()}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Two Kingdoms</h2>
    <p class="lede">Each world lives its own life; here we keep its record. Open a folio for its peoples, gods, places, magic, beasts, and open threads.</p>
    <div class="folio-grid">${foliosCards}</div>
    ${grown ? `<h2>Freshly Grown</h2>
      <p class="lede">Scrolls the last harvest had not seen before.</p>
      ${grown}` : ''}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>Doors Left Ajar</h2>
    <p class="lede">Every turn must leave the next keeper somewhere to begin. These are the doors standing open in both worlds.</p>
    <div class="news-grid">${doors}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${dispatchSection(data.turns, 'Latest Dispatches', 'Every recorded turn, in the order it was set down.', true)}`;
}

/* ---------- the two folios ---------- */

function renderErathor(w, f, parts) {
  const land = sectionBlock('erathor-land', 'The Land', 'Cartography by the Wardens of the Thornwood. Errors are theirs; the Thornwood thanks you not to say so in the Thornwood.',
    table(['Region', 'Character', 'Peoples', 'Notable for'],
      (f.regions || []).map((r) => [`<strong>${esc(r.name)}</strong>`, esc(r.character), esc(r.peoples), esc(r.notable)])) +
    `<h3>Distances from Aurenhold</h3>
     <p class="news-shelves">${(f.distances || []).map((d) => `<span>${esc(d.to)} <b>${esc(d.span)}</b></span>`).join('')}</p>
     <p class="news-meta">The Lantern Road is lit every night from the capital outward, and the kingdom measures distance by it: “three lanterns from the city.”</p>`);
  parts.push({ id: 'erathor-land', label: 'The Land', html: land });

  const cap = f.capitalDetail || {};
  parts.push({
    id: 'erathor-capital',
    label: 'Aurenhold',
    html: sectionBlock('erathor-capital', 'Aurenhold, the City of Lanterns', esc(cap.text || ''),
      cardGrid(cap.districts, (d) => `<article class="lore-card"><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p></article>`) +
      `<h3>What a party can find here</h3>
       ${table(['Place', 'What it offers'], (cap.haunts || []).map((h) => [`<strong>${esc(h.name)}</strong>`, esc(h.text)]))}`)
  });

  parts.push({
    id: 'erathor-towns',
    label: 'Towns',
    html: sectionBlock('erathor-towns', 'The Towns of Erathor', 'Every town keeps the same five doors: an inn, a tavern, a smithy, a shop, and a temple or guildhall. The wise traveller checks all five, in that order, and the tavern twice.',
      cardGrid(f.towns, (t) => `<article class="lore-card town-card">
        <h3>${esc(t.name)}</h3>
        <p class="card-sub">${esc(t.epithet)} · ${esc(t.region)}</p>
        <p>${esc(t.text)}</p>
        ${field('Inn', esc(t.inn))}
        ${field('Rumour', `<em>“${esc(t.rumour)}”</em>`)}
        ${field('Temple / guild', esc(t.temple))}
        ${field('Notable', esc(t.notable))}
      </article>`, 'two-up'))
  });

  parts.push({
    id: 'erathor-ruins',
    label: 'Ruins',
    html: sectionBlock('erathor-ruins', 'Dungeons & Ruins', '“Bring torches, rope, a cleric, a thief, and a will. Leave the will with someone who likes you.” — miners\' proverb, Emberwatch',
      cardGrid(f.ruins, (r) => `<article class="lore-card">
        <h3>${esc(r.name)}</h3>
        <p class="card-sub">${esc(r.where)} · threat ${pips(r.danger)}</p>
        <p>${esc(r.text)}</p>
      </article>`, 'two-up'))
  });

  const faith = f.faith || {};
  parts.push({
    id: 'erathor-faith',
    label: 'Gods & Faith',
    html: sectionBlock('erathor-faith', 'Gods and Faiths', esc(faith.intro || ''),
      `<h3>The Gods</h3>
       ${cardGrid(faith.gods, (g) => `<article class="lore-card god-card">
        <h3>${esc(g.name)} <span class="card-sub inline">${esc(g.epithet)}</span></h3>
        ${field('Domain', esc(g.domain))}
        ${field('Symbol', esc(g.symbol))}
        <p>${esc(g.note)}</p>
      </article>`, 'two-up')}
      <p class="canon-rule">${esc(faith.courts || '')}</p>
      ${table(['Order', 'What it keeps'], (faith.orders || []).map((o) => [`<strong>${esc(o.name)}</strong>`, esc(o.text)]))}
      <h3>Holy Days</h3>
      ${table(['Day', 'God', 'Kept how'], (faith.holyDays || []).map((d) => [`<strong>${esc(d.name)}</strong>`, esc(d.god), esc(d.text)]))}`)
  });

  const magic = f.magic || {};
  parts.push({
    id: 'erathor-magic',
    label: 'Magic',
    html: sectionBlock('erathor-magic', 'Magic, and Its Price', esc(magic.intro || ''),
      `<p class="canon-rule"><strong>The Price Law.</strong> ${esc(magic.priceLaw || '')}</p>
       <h3>The Three Roads</h3>
       ${table(['Road', 'Who walks it', 'How it feels'], (magic.roads || []).map((r) => [`<strong>${esc(r.name)}</strong>`, esc(r.who), esc(r.how)]))}
       <h3>The Seven Schools</h3>
       ${table(['School', 'Domain', 'Temperament'], (magic.schools || []).map((s) => [`<strong>${esc(s.name)}</strong>`, esc(s.domain), esc(s.temperament)]))}
       <h3>Sample Workings</h3>
       ${table(['Spell', 'School', 'Lv', 'Effect', 'Price'], (magic.spells || []).map((s) => [`<strong>${esc(s.name)}</strong>`, esc(s.school), esc(s.level), esc(s.effect), esc(s.price)]), 'dense')}
       <h3>Great Artifacts</h3>
       ${cardGrid(magic.artifacts, (a) => `<article class="lore-card"><h3>${esc(a.name)}</h3><p>${esc(a.text)}</p></article>`, 'two-up')}
       <p class="canon-rule">${esc(magic.below || '')}</p>`)
  });

  parts.push({
    id: 'erathor-bestiary',
    label: 'Bestiary',
    html: sectionBlock('erathor-bestiary', 'Bestiary', 'Set down by the Wardens, corrected by anyone who lived. Threat is rated for a party of honest travellers, not heroes.',
      table(['Creature', 'Habitat', 'Threat', 'Notes'], (f.bestiary || []).map((b) => [`<strong>${esc(b.name)}</strong>`, esc(b.habitat), pips(b.threat), esc(b.note)])) +
      `<p class="canon-rule">${esc(f.bestiaryNote || '')}</p>`)
  });

  parts.push({
    id: 'erathor-powers',
    label: 'Factions',
    html: sectionBlock('erathor-powers', 'Powers & Factions', 'Erathor has no single “good side.” It has loyalties, and they overlap, and they quarrel in every tavern in the kingdom.',
      table(['Faction', 'Stands for', 'At odds with', 'Entry point'], (f.factions || []).map((x) => [`<strong>${esc(x.name)}</strong>`, esc(x.standsFor), esc(x.against), esc(x.entry)])) +
      `<h3>The Old Professions</h3>
       <p class="news-shelves">${(f.professions || []).map((p) => `<span>${esc(p.name)} <b>${esc(p.text)}</b></span>`).join('')}</p>`)
  });

  parts.push({
    id: 'erathor-figures',
    label: 'Figures',
    html: sectionBlock('erathor-figures', 'Notable Figures', 'Persons alive in 412 FY, as the Dimming deepens. A bard may borrow any of them — and must return them changed.',
      cardGrid(f.figures, (p) => `<article class="lore-card">
        <h3>${esc(p.name)}</h3>
        <p class="card-sub">${esc(p.who)}</p>
        ${field('Wants', esc(p.wants))}
        ${field('Keeps hidden', esc(p.secret))}
      </article>`, 'two-up'))
  });

  parts.push({
    id: 'erathor-crown',
    label: 'The Crown',
    html: sectionBlock('erathor-crown', 'The Royal House of Aurelith', 'Descendants of Erathor the First, sworn to the Oath of the Lantern: so long as the lights of Aurenhold burn, the Crown holds.',
      table(['Sovereign', 'Reign', 'Remembered for'], (f.royalLine || []).map((r) => [`<strong>${esc(r.sovereign)}</strong>`, esc(r.reign), esc(r.remembered)])))
  });

  parts.push({
    id: 'erathor-rumours',
    label: 'Rumours',
    html: sectionBlock('erathor-rumours', 'Rumours of the Kingdom', 'Heard in taverns, confirmed nowhere. A rumour marked Confirmed is canon; Unresolved is an invitation.',
      `<ul class="rumour-list">${(f.rumours || []).map((r) => `<li>
        <span class="rumour-n">${esc(r.n)}</span>
        <div><p>${esc(r.text)}</p>
        <p class="rumour-meta"><span class="pill ${r.status === 'Confirmed' ? 'confirmed' : 'unresolved'}">${esc(r.status)}</span> ${esc(r.source)}</p></div>
      </li>`).join('')}</ul>`)
  });

  const kinds = Array.from(new Set((f.quests || []).map((q) => q.kind)));
  parts.push({
    id: 'erathor-quests',
    label: 'Quest Board',
    html: sectionBlock('erathor-quests', 'The Tavern Quest Board', 'Pinned at the Lantern\'s Rest, Aurenhold — and at GitHub Issues. Take a notice, earn your place in the Hall of Bards.',
      kinds.map((k) => `<h3>${esc(k)}</h3>${table(['#', 'Notice', 'What it asks'],
        (f.quests || []).filter((q) => q.kind === k).map((q) => [esc(q.n), `<strong>${esc(q.title)}</strong>`, esc(q.text)]))}`).join('') +
      ((f.questsDone || []).length ? `<h3>Completed</h3>${table(['Notice', 'Done'], f.questsDone.map((q) => [`<strong>${esc(q.title)}</strong>`, esc(q.text)]))}` : ''))
  });

  parts.push({
    id: 'erathor-tales',
    label: 'Tales',
    html: sectionBlock('erathor-tales', 'The Tales, in Order', 'The stories of the kingdom, told in the order they occurred — not the order they were written.',
      `<div class="tale-list">${(f.tales || []).map((t) => `<article class="tale-card">
        <p class="tale-no">Tale ${esc(t.number)} · ${esc(t.when)} · ${esc(t.where)}</p>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.summary)}</p>
        ${field('Left open', `<em>${esc(t.thread)}</em>`)}
        <a class="gold-btn" href="${esc(w.link)}/blob/main/${esc(t.file)}" target="_blank" rel="noopener">Read the tale &#8599;</a>
      </article>`).join('')}</div>`)
  });
}

function renderAlderich(w, f, parts) {
  const cap = f.capitalDetail || {};
  parts.push({
    id: 'alderich-land',
    label: 'The Land',
    html: sectionBlock('alderich-land', 'The Land', `Alderich lies in the heart of the continent of Valmoran, bounded by sea and mountain and the slow dread of the south.`,
      table(['Region', 'Character'], (f.regions || []).map((r) => [`<strong>${esc(r.name)}</strong>`, esc(r.text)])) +
      `<h3>${esc(cap.name || 'Alderhelm')}</h3>
       <p>${esc(cap.text || '')}</p>
       <p class="news-meta">${esc(cap.roads || '')}</p>
       <h3>Places of Note</h3>
       ${cardGrid(f.places, (p) => `<article class="lore-card"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p></article>`, 'two-up')}`)
  });

  parts.push({
    id: 'alderich-towns',
    label: 'Towns',
    html: sectionBlock('alderich-towns', 'Settlements of the Realm', 'The structured roll of towns, holds, quays and ruins, as the Circle keeps it.',
      cardGrid(f.towns, (t) => `<article class="lore-card town-card">
        <h3>${esc(t.name)}</h3>
        <p class="card-sub">${esc(t.type)} · ${esc(t.region)}${t.population ? ` · pop. ${esc(Number(t.population).toLocaleString('en-GB'))}` : ''}</p>
        <p>${esc(t.text)}</p>
        ${field('Notable', esc((t.notable || []).join(' · ')))}
      </article>`, 'three-up'))
  });

  parts.push({
    id: 'alderich-houses',
    label: 'Houses & Orders',
    html: sectionBlock('alderich-houses', 'Factions & Houses', 'No realm holds by the sword alone. Alderich is bound together — and pulled apart — by its great houses and orders.',
      table(['House or order', 'Leader', 'Sigil', 'Standing'], (f.factions || []).map((x) => [
        `<strong>${esc(x.name)}</strong><br><span class="card-sub">${esc(x.type)} · ${esc(x.alignment)}</span>`,
        esc(x.leader), esc(x.sigil), esc(x.text)
      ]), 'dense'))
  });

  const faith = f.faith || {};
  const courtOf = (c) => (faith.gods || []).filter((g) => g.court === c);
  const godCard = (g) => `<article class="lore-card">
      <h3>${esc(g.name)} <span class="card-sub inline">${esc(g.court)}</span></h3>
      ${field('Domain', esc(g.domain))}
      <p>${esc(g.note)}</p>
    </article>`;
  parts.push({
    id: 'alderich-faith',
    label: 'The Gods',
    html: sectionBlock('alderich-faith', 'The Pantheon', esc(faith.intro || ''),
      `<h3>The Light</h3>${cardGrid(courtOf('Light'), godCard, 'three-up')}
       <h3>The Shadow</h3>${cardGrid(courtOf('Shadow'), godCard, 'three-up')}
       <p class="canon-rule">${esc(faith.oldOnes || '')}</p>
       <h3>Rites and Their Prices</h3>
       ${table(['Rite', 'God', 'Kept how', 'What it costs'], (faith.rites || []).map((r) => [`<strong>${esc(r.name)}</strong>`, esc(r.god), esc(r.text), esc(r.price)]), 'dense')}`)
  });

  const magic = f.magic || {};
  parts.push({
    id: 'alderich-spheres',
    label: 'The Nine Spheres',
    html: sectionBlock('alderich-spheres', 'The Nine Spheres', esc(magic.intro || ''),
      table(['Sphere', 'Domain', 'Humor', 'Signature spell'], (magic.spheres || []).map((s) => [`<strong>${esc(s.name)}</strong>`, esc(s.domain), esc(s.humor), `<em>${esc(s.spell)}</em>`])) +
      `<h3>The Tithe of the Spheres</h3>
       <p class="news-meta">Mana is only the counter set down in ledgers. The true price is paid in flesh and memory, and it is not optional.</p>
       ${table(['Sphere', 'What the spell takes'], (magic.tithe || []).map((t) => [`<strong>${esc(t.sphere)}</strong>`, esc(t.price)]))}
       <h3>On Mastery</h3>
       <p class="news-shelves">${(magic.mastery || []).map((m) => `<span>${esc(m.rank)} <b>${esc(m.spheres)}</b></span>`).join('')}</p>
       <p class="canon-rule">${esc(magic.dark || '')}</p>
       <h3>Other Rites of the Nine</h3>
       ${table(['Rite', 'Sphere', 'Tier', 'What it does'], (magic.rites || []).map((r) => [`<strong>${esc(r.name)}</strong>`, esc(r.sphere), esc(r.tier), esc(r.text)]), 'dense')}`)
  });

  const cal = f.calendar || {};
  parts.push({
    id: 'alderich-calendar',
    label: 'The Year',
    html: sectionBlock('alderich-calendar', 'The Alderic Calendar', esc(cal.intro || ''),
      `<div class="moon-grid">${(cal.moons || []).map((m, i) => `<div class="moon"><span class="moon-n">${i + 1}</span><strong>${esc(m.name)}</strong><span>${esc(m.note)}</span></div>`).join('')}</div>
       <h3>Days of Note</h3>
       ${table(['Day', 'Meaning'], (cal.days || []).map((d) => [`<strong>${esc(d.name)}</strong>`, esc(d.text)]))}
       <h3>The Year 412 in the Rites</h3>
       <ul class="timeline">${(cal.year412 || []).map((e) => `<li><span class="when">${esc(e.when)}</span>${esc(e.text)}</li>`).join('')}</ul>`)
  });

  parts.push({
    id: 'alderich-heroes',
    label: 'Vocations',
    html: sectionBlock('alderich-heroes', 'Heroes of the Realm', 'Those who walk the roads of Alderich take up one of the old vocations. The Circle records nine, each with its sphere and its oath.',
      table(['Class', 'Sphere', 'Oath'], (f.heroes || []).map((h) => [`<strong>${esc(h.name)}</strong>`, esc(h.sphere), esc(h.oath)])))
  });

  parts.push({
    id: 'alderich-artifacts',
    label: 'Artifacts',
    html: sectionBlock('alderich-artifacts', 'Artifacts of Power', 'Relics of the old ages still surface in ruin and crypt. The Circle catalogs them by tier: Lesser, Greater, and Legendary — the last of which can bend the fate of kingdoms.',
      cardGrid(f.artifacts, (a) => `<article class="lore-card artifact-card">
        <h3>${esc(a.name)}</h3>
        <p class="card-sub"><span class="pill tier">${esc(a.tier)}</span></p>
        <p>${esc(a.text)}</p>
      </article>`, 'two-up'))
  });

  parts.push({
    id: 'alderich-bestiary',
    label: 'Bestiary',
    html: sectionBlock('alderich-bestiary', 'The Bestiary', 'The roads and crypts of the realm teem with things that would eat a careless traveller. The Circle maintains this roster by threat.',
      (f.bestiary || []).map((g) => `<h3>${esc(g.group)}</h3>
        <ul class="anchors">${(g.creatures || []).map((c) => `<li><strong>${esc(c.name)}</strong> — ${esc(c.text)}</li>`).join('')}</ul>`).join(''))
  });

  parts.push({
    id: 'alderich-chronicles',
    label: 'Chronicles',
    html: sectionBlock('alderich-chronicles', 'The Chronicles of the Realm', 'Decrees, legends, ledgers and quest scrolls, each with the thread it leaves hanging.',
      `<div class="tale-list">${(f.chronicles || []).map((c) => `<article class="tale-card">
        <p class="tale-no">${esc(c.kind)} · ${esc(c.when)} · ${esc(c.by)}</p>
        <h3>${esc(c.title)}</h3>
        <p>${esc(c.summary)}</p>
        ${field('Left open', `<em>${esc(c.thread)}</em>`)}
        <a class="gold-btn" href="${esc(w.link)}/blob/main/${esc(c.file)}" target="_blank" rel="noopener">Read the scroll &#8599;</a>
      </article>`).join('')}</div>`)
  });

  parts.push({
    id: 'alderich-figures',
    label: 'Figures',
    html: sectionBlock('alderich-figures', 'Figures of the Realm', 'The living and the missing, as the chronicles name them. What each wants, and what each keeps hidden.',
      cardGrid(f.figures, (p) => `<article class="lore-card">
        <h3>${esc(p.name)}</h3>
        <p class="card-sub">${esc(p.who)}</p>
        ${field('Wants', esc(p.wants))}
        ${field('Keeps hidden', esc(p.secret))}
      </article>`, 'two-up'))
  });

  if ((f.threads || []).length) {
    parts.push({
      id: 'alderich-threads',
      label: 'Open Threads',
      html: sectionBlock('alderich-threads', 'Unresolved', 'A world with no loose ends is a dead world. These are the questions Alderich has left for the next keeper.',
        `<ul class="threads numbered">${f.threads.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`)
    });
  }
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
  const turns = data.turns.filter((t) => t.world === w.id);
  const parts = [];

  if (f) {
    if (w.id === 'erathor') renderErathor(w, f, parts);
    else renderAlderich(w, f, parts);
  }

  parts.push({
    id: `${w.id}-ages`,
    label: 'Chronicle of Ages',
    html: sectionBlock(`${w.id}-ages`, 'Chronicle of Ages', `The turning-points of ${esc(w.name)}, as the world keeps them.`,
      timelineList(w.timeline || []))
  });

  if ((f && f.shelves) || w.shelves) {
    const shelves = (f && f.shelves) || [];
    const body = shelves.length
      ? table(['Shelf', 'What it holds'], shelves.map((s) => [`<code>${esc(s.path)}</code>`, esc(s.holds)]))
      : `<ul class="shelf-list">${(w.shelves || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;
    parts.push({ id: `${w.id}-shelves`, label: 'The Shelves', html: sectionBlock(`${w.id}-shelves`, 'The Shelves of the Archive', `How ${esc(w.name)} keeps its own drawers. The Core follows the world's vocabulary; it does not invent shelves.`, body) });
  }

  parts.push({
    id: `${w.id}-record`,
    label: 'The Core Record',
    html: sectionBlock(`${w.id}-record`, 'The Core Record', 'What the Core holds for this world, and how it keeps it.',
      factsGrid([
        ['Voice', esc(w.voice)],
        ['Seal status', esc(w.sealStatus)],
        ['Carry-copy', `<code>${esc(data.core.carryFile)}</code> &rarr; <code>AGENTS.md</code>`],
        ['Seal', `<code class="wrap">${esc(data.core.seal)}</code>`],
        ['Canon rule', `<em>${esc(w.canonRule)}</em>`]
      ]) +
      `<h3>Canon anchors kept at the Core</h3>${canonChips(w)}
       <p class="news-meta">${esc(f ? f.intro : '')}</p>
       <a class="gold-btn" href="${esc(w.link)}" target="_blank" rel="noopener">Visit ${esc(w.name)} &#8599;</a>`)
  });

  const body = `<div class="world-banner">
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
    ${newsSection(w.id)}
    ${parts.map((p) => p.html).join('')}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${dispatchSection(turns, 'Recorded Turns', `Turns noted for ${esc(w.name)}.`, false)}`;
  return body;
}

/* ---------- the chronicle (news desk + search) ---------- */

function buildIndex() {
  const idx = [];
  const add = (world, kind, title, text) => idx.push({ world, kind, title: String(title || ''), text: String(text || '') });
  data.worlds.forEach((w) => {
    const f = folioOf(w.id);
    add(w.id, 'World', w.name, [w.epithet, w.description, w.crisis, w.crisisDetail].filter(Boolean).join(' · '));
    if (!f) return;
    (f.peoples || []).forEach((p) => add(w.id, 'People', p.name, [p.epithet, p.text].join(' — ')));
    (f.regions || []).forEach((r) => add(w.id, 'Region', r.name, [r.character, r.peoples, r.notable, r.text].filter(Boolean).join(' · ')));
    (f.towns || []).forEach((t) => add(w.id, 'Town', t.name, [t.epithet, t.region, t.type, t.text, t.inn, t.rumour, t.temple, t.notable].filter(Boolean).join(' · ')));
    (f.places || []).forEach((p) => add(w.id, 'Place', p.name, p.text));
    (f.ruins || []).forEach((r) => add(w.id, 'Ruin', r.name, [r.where, r.text].join(' · ')));
    const faith = f.faith || {};
    (faith.gods || []).forEach((g) => add(w.id, 'Deity', g.name, [g.epithet, g.court, g.domain, g.symbol, g.note].filter(Boolean).join(' · ')));
    (faith.orders || []).forEach((o) => add(w.id, 'Order', o.name, o.text));
    (faith.rites || []).forEach((r) => add(w.id, 'Rite', r.name, [r.god, r.text, r.price].filter(Boolean).join(' · ')));
    (faith.holyDays || []).forEach((d) => add(w.id, 'Holy day', d.name, [d.god, d.text].join(' · ')));
    const magic = f.magic || {};
    (magic.schools || []).forEach((s) => add(w.id, 'School', s.name, [s.domain, s.temperament].join(' · ')));
    (magic.spheres || []).forEach((s) => add(w.id, 'Sphere', s.name, [s.domain, s.humor, s.spell].join(' · ')));
    (magic.spells || []).forEach((s) => add(w.id, 'Spell', s.name, [s.school, `level ${s.level}`, s.effect, `price: ${s.price}`].join(' · ')));
    (magic.artifacts || []).forEach((a) => add(w.id, 'Artifact', a.name, a.text));
    (f.artifacts || []).forEach((a) => add(w.id, 'Artifact', a.name, [a.tier, a.text].join(' · ')));
    (f.bestiary || []).forEach((b) => {
      if (b.creatures) b.creatures.forEach((c) => add(w.id, 'Creature', c.name, c.text));
      else add(w.id, 'Creature', b.name, [b.habitat, b.note].join(' · '));
    });
    (f.factions || []).forEach((x) => add(w.id, 'Faction', x.name, [x.type, x.leader, x.standsFor, x.against, x.text].filter(Boolean).join(' · ')));
    (f.professions || []).forEach((p) => add(w.id, 'Profession', p.name, p.text));
    (f.heroes || []).forEach((h) => add(w.id, 'Vocation', h.name, [h.sphere, h.oath].join(' · ')));
    (f.figures || []).forEach((p) => add(w.id, 'Figure', p.name, [p.who, p.wants, p.secret].filter(Boolean).join(' · ')));
    (f.rumours || []).forEach((r) => add(w.id, 'Rumour', `Rumour ${r.n}`, [r.text, r.status, r.source].filter(Boolean).join(' · ')));
    (f.quests || []).forEach((q) => add(w.id, 'Quest', q.title, [q.kind, q.text].join(' · ')));
    (f.tales || []).forEach((t) => add(w.id, 'Tale', `Tale ${t.number} — ${t.title}`, [t.when, t.where, t.summary, t.thread].filter(Boolean).join(' · ')));
    (f.chronicles || []).forEach((c) => add(w.id, 'Chronicle', c.title, [c.kind, c.when, c.by, c.summary, c.thread].filter(Boolean).join(' · ')));
    (f.threads || []).forEach((t) => add(w.id, 'Open thread', 'Unresolved thread', t));
    const cal = f.calendar || {};
    (cal.moons || []).forEach((m) => add(w.id, 'Moon', m.name, m.note));
    (f.royalLine || []).forEach((r) => add(w.id, 'Sovereign', r.sovereign, [r.reign, r.remembered].join(' · ')));
  });
  data.turns.forEach((t) => add(t.world, 'Dispatch', t.title, `${t.date} · ${t.text}`));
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
  if (!q) return `<p class="search-hint">Search every folio, rumour, spell, figure and turn kept at the Core — for example <em>lantern</em>, <em>Mournlands</em>, <em>sphere</em>, <em>Tobin</em>, <em>seal</em>.</p>`;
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
  const happenings = worlds.map((w) => {
    const f = folioOf(w.id);
    if (!f) return '';
    const rows = [];
    if (f.tales) f.tales.forEach((t) => rows.push({ when: `${t.when} · ${t.where}`, what: `Tale ${t.number} — ${t.title}` }));
    if (f.chronicles) f.chronicles.filter((c) => c.kind !== 'quest').slice(0, 6).forEach((c) => rows.push({ when: c.when, what: c.title }));
    const cal = (f.calendar && f.calendar.year412) || [];
    cal.forEach((e) => rows.push({ when: `${w.name} · ${e.when}`, what: e.text }));
    if (!rows.length) return '';
    return `<article class="happen-card">
      <div class="news-head">${badge(w.id)}</div>
      <h3>The world's own record</h3>
      <ul class="timeline">${rows.map((r) => `<li><span class="when">${esc(r.when)}</span>${esc(r.what)}</li>`).join('')}</ul>
    </article>`;
  }).join('');

  return `<h2>The Chronicle</h2>
    <p class="lede">Every word the Core has read from the two worlds — harvested news, in-world happenings, and the turns we keep by hand.</p>
    <section class="record-block" id="search">
      <h2>Search the Record</h2>
      <p class="lede">Both folios, every rumour, spell, figure and dispatch — searched in the browser.</p>
      <label class="search-box">
        <span class="search-icon" aria-hidden="true">&#9906;</span>
        <input id="record-search" type="search" placeholder="Search the record…" value="${esc(searchTerm)}" autocomplete="off" aria-label="Search the record">
      </label>
      <div id="search-results" aria-live="polite">${searchResults()}</div>
    </section>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Latest Word</h2>
    <p class="lede">Every turn read from both worlds, newest first — the fastest way to see what has just been written.</p>
    ${latestWordFeed()}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>Word from the Worlds</h2>
    <p class="lede">${news && news.harvestedAt ? `Harvested by the Core at ${fmtDate(news.harvestedAt)}` : 'Not yet harvested'}. Commits, scrolls, notices and shelves, read straight from each world.</p>
    <div class="news-grid">${worlds.map(newsPanel).join('')}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Worlds' Own Record</h2>
    <p class="lede">What each world has written of its own year — tales, chronicles, and the turnings of 412.</p>
    <div class="news-grid">${happenings}</div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    ${dispatchSection(data.turns, 'The Core\'s Dispatches', 'Every turn recorded at the Core, newest first. Filter by world or by the Core itself.', true)}`;
}

/* ---------- the twin crowns (comparison) ---------- */

function renderTwins() {
  const e = worldById('erathor');
  const a = worldById('alderich');
  const ef = folioOf('erathor') || {};
  const af = folioOf('alderich') || {};
  const en = news && news.worlds && news.worlds.erathor;
  const an = news && news.worlds && news.worlds.alderich;

  const names = (arr, key) => (arr || []).map((x) => x[key] || x).join(' · ');
  const rows = [
    ['Epithet', esc(e.epithet), esc(a.epithet)],
    ['Reckoning', esc(e.age), esc(a.age)],
    ['Capital', esc(e.capital), esc(a.capital)],
    ['Crown', esc(e.ruler) + (e.claimant ? `<br><span class="card-sub">Rival: ${esc(e.claimant)}</span>` : ''), esc(a.ruler)],
    ['Powers of the realm', esc((e.powers || ['The Crown, the Lantern Order and the Conclave']).join(' · ')), esc((a.powers || []).join(' · '))],
    ['Standing crisis', `<strong>${esc(e.crisis)}</strong><br><span class="card-sub">${esc(e.crisisDetail)}</span>`, `<strong>${esc(a.crisis)}</strong><br><span class="card-sub">${esc(a.crisisDetail)}</span>`],
    ['The land', names(ef.regions, 'name'), names(af.regions, 'name')],
    ['Peoples', names(ef.peoples, 'name'), 'No roll of peoples is kept: Alderich names its folk by house, order and border — and its bestiary by threat.'],
    ['Gods', names((ef.faith && ef.faith.gods) || [], 'name'), names((af.faith && af.faith.gods) || [], 'name')],
    ['Magic', names(ef.magic && ef.magic.schools, 'name') + '<br><span class="card-sub">seven schools, five levels, taught by guildhall</span>', names(af.magic && af.magic.spheres, 'name') + '<br><span class="card-sub">nine spheres, ranked Apprentice to Archon</span>'],
    ['What magic costs', 'Every spell states its price — exhaustion, memory, years, appetite, luck.', 'The tithe of the spheres: breath, warmth, ache, a kind day, a name, a year, pain, gratitude, or a lock of hair burned before dawn.'],
    ['Places of peril', names(ef.ruins, 'name'), names(af.places, 'name')],
    ['The year', 'Years after the Founding — 412 FY', 'Twelve moons of thirty days — 412 of the Fourth Age'],
    ['Figures kept', String((ef.figures || []).length), String((af.figures || []).length)],
    ['Open threads', String((ef.rumours || []).filter((r) => r.status !== 'Confirmed').length) + ' rumours unresolved', String((af.threads || []).length) + ' questions left open'],
    ['Tales & chronicles', String((ef.tales || []).length) + ' tales', String((af.chronicles || []).length) + ' chronicles'],
    ['The archive', en ? `${esc(en.scrollCount)} scrolls on ${Object.keys(en.shelves || {}).length} shelves` : 'not yet read', an ? `${esc(an.scrollCount)} scrolls on ${Object.keys(an.shelves || {}).length} shelves` : 'not yet read'],
    ['The seal', en && en.sealIntact ? 'Sealed law held, verified by the Core' : 'Seal unverified', an && an.sealIntact ? 'Sealed law held, verified by the Core' : 'Seal unverified']
  ];

  return `<h2>The Twin Crowns</h2>
    <p class="lede">Two kingdoms under one sealed law — set side by side, as the Core keeps them. Neither world knows the other exists.</p>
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
    </div>`;
}

/* ---------- the law ---------- */

function renderLaw() {
  return `<h2>The Law of the Core</h2>
    <p class="lede">What the Core keeps, and what the worlds are never told.</p>
    <h3>The Four Rules</h3>
    <ol class="rule-list">${data.core.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    <div class="seal-box">
      <h3>The Seal</h3>
      <p>The sealed <code>${esc(data.core.coreFile)}</code> is the one law carried into both worlds.
      <code>${esc(data.core.carryFile)}</code> is its exact copy for hand-delivery under the name <code>AGENTS.md</code>.
      Neither may ever be altered within a world.</p>
      <code>${esc(data.core.seal)}</code>
    </div>
    <h3>What the Hall Holds</h3>
    ${table(['File', 'What it keeps'], [
      ['<code>data/worlds.json</code>', 'The curated digest: each world\'s age, crown, crisis, canon anchors, chronology, shelves, and the Core\'s hand-recorded turns.'],
      ['<code>data/erathor.json</code>', 'The deep folio of Erathor: peoples, regions, towns, ruins, gods, magic, bestiary, factions, figures, rumours, quests and tales.'],
      ['<code>data/alderich.json</code>', 'The deep folio of Alderich: regions, towns, houses, pantheon, nine spheres, calendar, heroes, artifacts, bestiary, chronicles and open threads.'],
      ['<code>data/news.json</code>', 'The harvest: commits, scrolls, notices, shelves, new scrolls and seal integrity, refreshed every six hours.']
    ])}
    <h3>How to Deliver the Law</h3>
    <p>Copy <code>${esc(data.core.carryFile)}</code> into each world as <code>AGENTS.md</code>, unchanged — or, with local world checkouts:</p>
    <pre class="command">tools/dispatch.sh /path/to/Erathor /path/to/Alderich</pre>
    <h3>How to Keep This Record</h3>
    <p>On a schedule, <code>tools/harvest.py</code> reads both worlds — their latest commits, scrolls, notices, and whether their copy of the law still matches the seal — and writes <code>data/news.json</code>. The Core observes; it never writes into a world.</p>
    <p>For a hand-recorded turn, add a dated entry to <code>turns</code> in <code>data/worlds.json</code> and update the matching world record in <code>records/</code>. For a new detail from a world, set it down in that world's folio. Merging to <code>main</code> publishes it to the Hall.</p>
    <h3>The Record Grows in Stages</h3>
    <p>The plan is kept in <code>docs/ARCHIVE-PLAN.md</code>: first dispatches and harvest, then per-world indexes, later a mirror wiki. The two deep folios are the Core beginning to hold a world's full shape rather than its headlines.</p>`;
}

/* ---------- routing ---------- */

const VIEWS = () => ['hall', 'chronicle', 'twins', 'law', ...data.worlds.map((w) => w.id)];

function render(keepScroll) {
  const view = location.hash.replace('#', '') || 'hall';
  const known = VIEWS();
  const active = known.includes(view) ? view : 'hall';
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.view === active));
  const title = active === 'hall' ? 'Hall of Records'
    : active === 'chronicle' ? 'The Chronicle'
    : active === 'twins' ? 'The Twin Crowns'
    : active === 'law' ? 'The Law'
    : (worldById(active) || {}).name;
  document.title = `${title} · The Axeon Core`;
  if (active === 'hall') content.innerHTML = renderHall();
  else if (active === 'chronicle') content.innerHTML = renderChronicle();
  else if (active === 'twins') content.innerHTML = renderTwins();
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
  const jump = e.target.closest('[data-scroll]');
  if (jump) {
    const target = document.getElementById(jump.dataset.scroll);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

document.addEventListener('input', (e) => {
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
  return fetch(basePrefix + path).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
}

Promise.all([
  fetchJson('data/worlds.json'),
  fetchJson('data/news.json').catch(() => null),
  fetchJson('data/erathor.json').catch(() => null),
  fetchJson('data/alderich.json').catch(() => null)
])
  .then(([json, newsJson, erathorJson, alderichJson]) => {
    data = json;
    news = newsJson;
    if (erathorJson) folios.erathor = erathorJson;
    if (alderichJson) folios.alderich = alderichJson;

    const live = news && news.coreSeal && news.coreSeal.intactEverywhere;
    plaque.innerHTML = `<strong>${live ? 'Seal Intact' : 'The Sealed Archive'}</strong>${live ? '&#10022; Both worlds' : '&#10038; Two Kingdoms'}<code>${esc(data.core.seal.slice(0, 16))}&hellip;${esc(data.core.seal.slice(-6))}</code>`;
    motto.textContent = data.core.motto;
    document.getElementById('hero-motto').textContent = data.core.motto;

    const worldNews = news && news.worlds ? Object.values(news.worlds) : [];
    const totalScrolls = worldNews.reduce((n, w) => n + (w.scrollCount || 0), 0);
    const totalShelves = worldNews.reduce((n, w) => n + Object.keys(w.shelves || {}).length, 0);
    const intact = worldNews.filter((w) => w.sealIntact).length;
    const totalTales = Object.keys(folios).reduce((n, id) => {
      const f = folios[id];
      return n + ((f.tales || []).length + (f.chronicles || []).length);
    }, 0);
    const slots = [
      ['scroll', totalScrolls, 'Scrolls'],
      ['crown', data.worlds.length, 'Kingdoms'],
      ['book', totalShelves, 'Shelves'],
      ['quill', totalTales, 'Tales'],
      ['hourglass', data.turns.length, 'Turns'],
      ['seal', `${intact}/${data.worlds.length}`, 'Seals']
    ];
    document.getElementById('resources').innerHTML = slots.map(([icon, value, label]) =>
      `<div class="resource-slot">${resourceIcon(icon)}<span class="resource-text"><span class="resource-value">${esc(value)}</span><span class="resource-label">${esc(label)}</span></span></div>`
    ).join('');

    const condition = document.getElementById('condition');
    const allIntact = live && intact === data.worlds.length;
    condition.classList.toggle('warn', Boolean(news) && !allIntact);
    condition.querySelector('.condition-text').textContent = !news
      ? 'Seal unchecked'
      : (allIntact ? 'Seal intact · both worlds' : 'Seal drifted');
    render();
  })
  .catch(() => {
    content.innerHTML = `<h2>The scrolls could not be unrolled</h2>
      <p class="lede">This chronicle reads <code>data/worlds.json</code>, so it must be served rather than opened as a bare file.</p>
      <p>From the repository root, run <code>python3 -m http.server 8000</code> and open <code>/site/</code>.</p>`;
  });
