/* The Axeon Core — Hall of Records
   Reads data/worlds.json and renders the chronicle. No build step, no dependencies. */

const content = document.getElementById('content');
const plaque = document.getElementById('seal-plaque');
const motto = document.getElementById('motto');
const tabs = Array.from(document.querySelectorAll('.tab'));
let data = null;
let turnFilter = 'all';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

// Works both at the GitHub Pages site root (/AXEON-CORE/) and locally at /site/.
const basePrefix = location.pathname.replace(/\/[^/]*$/, '').endsWith('/site') ? '../' : '';
const asset = (path) => basePrefix + path.replace(/^\.\.\//, '');

const worldById = (id) => data.worlds.find((w) => w.id === id);

function worldLabel(id) {
  if (id === 'core') return 'The Core';
  const w = worldById(id);
  return w ? w.name : id;
}

function badge(id) {
  return `<span class="badge ${esc(id)}">${esc(worldLabel(id))}</span>`;
}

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

function renderHall() {
  const folios = data.worlds.map((w) => `<article class="folio">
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

  return `<h2>Hall of Records</h2>
    <p class="lede">The gathered memory of the two kingdoms, kept at the Core. Newest turns appear first.</p>
    ${dispatchSection(data.turns, 'Latest Dispatches', 'Every recorded turn, in the order it was set down.', true)}
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <h2>The Two Kingdoms</h2>
    <p class="lede">Each world lives its own life; here we keep its record.</p>
    <div class="folio-grid">${folios}</div>`;
}

function anchorsList(items) {
  return `<ul class="anchors">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
}

function renderWorld(w) {
  const facts = [
    ['Age', w.age],
    ['Capital', w.capital],
    ['Crown', w.ruler],
    ...(w.claimant ? [['Rival claimant', w.claimant]] : []),
    ...(w.missing ? [['Missing', w.missing]] : []),
    ...(w.powers ? [['Powers of the realm', w.powers.join(' · ')]] : [])
  ];
  const canonKeys = Object.keys(w.canon);
  const half = Math.ceil(canonKeys.length / 2);
  const canonColumn = (keys) => keys.map((k) =>
    `<h3>${esc(k)}</h3>${anchorsList(w.canon[k])}`
  ).join('');
  const turns = data.turns.filter((t) => t.world === w.id);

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
      <h3>Now unfolding &mdash; ${esc(w.crisis)}</h3>
      <p>${esc(w.crisisDetail)}</p>
    </div>
    <div class="columns">
      <div>
        <h2 style="font-size:20px">Canon Anchors</h2>
        ${canonColumn(canonKeys.slice(0, half))}
        <p class="canon-rule">${esc(w.canonRule)}</p>
      </div>
      <div>
        <h2 style="font-size:20px">&nbsp;</h2>
        ${canonColumn(canonKeys.slice(half))}
        <h3>The Shelves</h3>
        <ul class="shelf-list">${w.shelves.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      </div>
    </div>
    <div class="ornament">&#10038; &#10022; &#10038;</div>
    <div class="columns">
      <div><h2 style="font-size:20px">Chronicle of Ages</h2>
        <ul class="timeline">${w.timeline.map((e) =>
          `<li><span class="when">${esc(e.when)}</span>${esc(e.what)}</li>`
        ).join('')}</ul>
      </div>
      <div>
        <h2 style="font-size:20px">Core Record</h2>
        <p><strong>Voice:</strong> ${esc(w.voice)}</p>
        <p><strong>Seal status:</strong> ${esc(w.sealStatus)}</p>
        <p><strong>Carry-copy:</strong> <code>${esc(data.core.carryFile)}</code> &rarr; <code>AGENTS.md</code></p>
        <p><strong>Seal:</strong> <code>${esc(data.core.seal)}</code></p>
        <a class="gold-btn" href="${esc(w.link)}" target="_blank" rel="noopener">Visit ${esc(w.name)} &#8599;</a>
        ${dispatchSection(turns, 'Recorded Turns', `Turns noted for ${esc(w.name)}.`, false)}
      </div>
    </div>`;
}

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
    <h3>How to Deliver the Law</h3>
    <p>Copy <code>${esc(data.core.carryFile)}</code> into each world as <code>AGENTS.md</code>, unchanged — or, with local world checkouts:</p>
    <pre class="command">tools/dispatch.sh /path/to/Erathor /path/to/Alderich</pre>
    <h3>How to Keep This Record</h3>
    <p>When a world grows, add a dated entry to <code>turns</code> in <code>data/worlds.json</code>,
    update the world's state in its record, and keep the seal intact. The newest turns rise to the top of the Hall automatically.</p>`;
}

function render() {
  const view = location.hash.replace('#', '') || 'hall';
  const known = ['hall', 'law', ...data.worlds.map((w) => w.id)];
  const active = known.includes(view) ? view : 'hall';
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.view === active));
  document.title = `${active === 'hall' ? 'Hall of Records' : worldById(active)?.name || 'The Law'} · The Axeon Core`;
  if (active === 'hall') content.innerHTML = renderHall();
  else if (active === 'law') content.innerHTML = renderLaw();
  else content.innerHTML = renderWorld(worldById(active));
  window.scrollTo({ top: 0, behavior: 'smooth' });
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
    content.innerHTML = renderHall();
  }
});

window.addEventListener('hashchange', render);

fetch(basePrefix + 'data/worlds.json')
  .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .then((json) => {
    data = json;
    plaque.innerHTML = `<strong>Seal Intact</strong>&#10038; Two Kingdoms<code>${esc(data.core.seal.slice(0, 16))}&hellip;${esc(data.core.seal.slice(-6))}</code>`;
    motto.textContent = data.core.motto;
    render();
  })
  .catch(() => {
    content.innerHTML = `<h2>The scrolls could not be unrolled</h2>
      <p class="lede">This chronicle reads <code>data/worlds.json</code>, so it must be served rather than opened as a bare file.</p>
      <p>From the repository root, run <code>python3 -m http.server 8000</code> and open <code>/site/</code>.</p>`;
  });
