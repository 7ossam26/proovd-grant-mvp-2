/* Proovd Asset Studio — the page. Plain modules, no build step. */

const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kb = n => (n == null ? '' : n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');
const base = p => p.split('/').pop();
const api = async (url, opts = {}) => {
  const res = await fetch(url, { ...opts, headers: { 'x-asset-studio': '1', ...(opts.headers || {}) } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
};
const post = (url, data) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) });

const ORDER = ['campaign', 'founder-flow', 'dashboard', 'affiliate', 'backer', 'admin', 'emails', 'public-pages', 'shared', 'several', 'unused', 'design-docs', 'other'];
/* Pictures only. Code, PDFs and zips are never shown; video and fonts sit behind one chip. */
const IMAGE_EXT = ['svg', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'ico', 'bmp'];
const FORMAT_ORDER = ['svg', 'png', 'jpg', 'webp', 'avif', 'gif', 'ico', 'bmp'];
const isImage = a => IMAGE_EXT.includes(a.ext);
const isMedia = a => ['video', 'audio', 'font', 'animation'].includes(a.kind);
const isMd = a => a.kind === 'markdown';
const folderOf = a => (a.path.includes('/') ? a.path.slice(0, a.path.lastIndexOf('/')) : '(repo root)');
const formatOf = a => (a.ext === 'jpeg' ? 'jpg' : a.ext);
const FILTERS = [
  ['all', 'All pictures'], ['shipped', 'Shipped in the app'], ['unused', 'Unused'], ['unseen', 'No screenshot yet'], ['changed', 'Changed here'],
];
const REF_KIND = { path: 'path', template: 'built from a template', 'template-guess': 'maybe: name built in pieces', name: 'file name only', selector: 'style rule' };
const AREA_SHORT = { test: 'test', docs: 'docs', tools: 'tool', config: 'config' };

const state = { data: null, version: 0, filter: 'all', q: '', sort: 'size', open: null, openTab: null, zoom: true, staged: null, message: null, selecting: false, selected: new Set(), groupVersions: true };
const fontsLoaded = new Set();

/* ── Data ─────────────────────────────────────────────────────────────── */
async function load(refresh) {
  state.data = await api('/api/inventory' + (refresh ? '?refresh=1' : ''));
  state.version = state.data.version;
  render();
  if (state.open) renderSheet();
}

async function poll() {
  try {
    const s = await api('/api/status');
    renderCrawl(s);
    if (s.version !== state.version && !state.busy) await load();
  } catch { /* server restarting */ }
  setTimeout(poll, state.data && (state.crawling || state.estimating) ? 1500 : 3000);
}

const shotsOf = a => (state.data.shots[a.path] || []).slice().sort((x, y) =>
  (!!y.closeup - !!x.closeup) || (y.visible - x.visible) || (x.viewport === 'desktop' ? -1 : 1) - (y.viewport === 'desktop' ? -1 : 1));
const seenPages = a => new Set((state.data.shots[a.path] || []).filter(s => !s.loadedOnly).map(s => s.page)).size;
const loadedPages = a => new Set((state.data.shots[a.path] || []).map(s => s.page)).size;
const changed = a => state.data.history.some(h => (h.action === 'split' ? h.newPath : h.path) === a.path && !h.undone);

function matches(a) {
  const f = state.filter;
  if (f === 'md') { if (!isMd(a)) return false; }
  else if (f === 'media') { if (!isMedia(a)) return false; }
  else if (!isImage(a)) return false;
  if (f.startsWith('fmt:') && formatOf(a) !== f.slice(4)) return false;
  if (f === 'shipped' && !a.shipped) return false;
  if (f === 'unused' && a.used) return false;
  if (f === 'unseen' && (loadedPages(a) || !a.shipped)) return false;
  if (f === 'changed' && !changed(a)) return false;
  if (state.q) {
    const q = state.q.toLowerCase();
    if (!a.path.toLowerCase().includes(q) && !a.refs.some(r => r.file.toLowerCase().includes(q))) return false;
  }
  return true;
}

/* ── Top of the page ──────────────────────────────────────────────────── */
function renderTotals() {
  const all = state.data.assets.filter(isImage);
  const shipped = all.filter(a => a.shipped);
  const sum = xs => xs.reduce((s, a) => s + (a.bytes || 0), 0);
  const unused = shipped.filter(a => a.group === 'unused');
  const save = shipped.reduce((s, a) => s + savingOf(a), 0);
  const unseen = shipped.filter(a => a.kind !== 'code' && !loadedPages(a) && a.group !== 'unused');
  const earned = state.data.history.filter(h => !h.undone && h.action !== 'split').reduce((s, h) => s + Math.max(0, h.before - h.after), 0);
  const estimating = all.some(a => !a.estimate);
  $('#sub').textContent = `${state.data.repo} · read ${new Date(state.data.scannedAt).toLocaleTimeString()}`;
  $('#totals').innerHTML = [
    [all.length, 'pictures in the repo'],
    [kb(sum(all)), 'all of them together'],
    [kb(sum(shipped)), `shipped in the app (${shipped.length} files)`],
    [unused.length, `unused in the app (${kb(sum(unused))})`, false, 'unused'],
    [estimating ? '…' : '≈ ' + kb(save), estimating ? 'working out what could be saved' : 'could be saved by compressing'],
    [unseen.length, 'shipped and not seen on a screenshot yet'],
    ...(earned ? [[kb(earned), 'saved so far', true]] : []),
  ].map(([n, l, e, f]) => f
    ? `<button type="button" class="stat stat--link" data-filter="${f}"><div class="stat__n">${esc(n)}</div><div class="stat__l">${esc(l)} · show them</div></button>`
    : `<div class="stat${e ? ' stat--earned' : ''}"><div class="stat__n">${esc(n)}</div><div class="stat__l">${esc(l)}</div></div>`).join('');
}

function renderChips() {
  const pics = state.data.assets.filter(isImage);
  const count = { unused: pics.filter(a => !a.used).length, changed: pics.filter(changed).length };
  const formats = FORMAT_ORDER.map(f => [f, pics.filter(a => formatOf(a) === f).length]).filter(([, n]) => n);
  const media = state.data.assets.filter(isMedia).length;
  const chip = (k, l, n) => `<button class="chip" type="button" data-filter="${k}" aria-pressed="${state.filter === k}">${esc(l)}${n ? ` <span class="chip__n">${n}</span>` : ''}</button>`;
  $('#chips').innerHTML = FILTERS.map(([k, l]) => chip(k, l, count[k])).join('')
    + '<span class="chips__gap"></span>'
    + formats.map(([f, n]) => chip('fmt:' + f, f.toUpperCase(), n)).join('')
    + (media ? '<span class="chips__gap"></span>' + chip('media', 'Video and fonts', media) : '')
    + chip('md', 'MD files', state.data.assets.filter(isMd).length);
  $('#select').setAttribute('aria-pressed', String(!!state.selecting));
  $('#group-versions').setAttribute('aria-pressed', String(!!state.groupVersions));
}

function renderCrawl(s) {
  state.crawling = s.crawl.running;
  state.estimating = s.estimating;
  const bar = $('#crawlbar');
  const last = s.crawl.log[s.crawl.log.length - 1];
  if (s.crawl.running) {
    bar.hidden = false;
    bar.innerHTML = `<span>Taking screenshots: ${s.crawl.done} of ${s.crawl.total}${s.crawl.queued ? ` (${s.crawl.queued} more queued)` : ''}</span>
      <progress max="${s.crawl.total || 1}" value="${s.crawl.done}"></progress>
      <span class="muted small">${esc(s.crawl.current || last?.line || '')}</span>
      <button class="btn btn--small btn--ghost" type="button" data-act="stop">Stop</button>`;
  } else if (last && Date.now() - new Date(last.at).getTime() < 15000) {
    bar.hidden = false;
    bar.innerHTML = `<span>${esc(last.line)}</span>`;
  } else bar.hidden = true;
  $('#shoot').disabled = s.crawl.running;
  $('#shoot').textContent = s.crawl.running ? 'Taking screenshots…' : 'Take screenshots';
}

/* ── Cards ────────────────────────────────────────────────────────────── */
function art(a, big = false) {
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg'].includes(a.ext) || a.kind === 'video')
    return `<img loading="lazy" decoding="async" alt="" src="/api/thumb?path=${encodeURIComponent(a.path)}&v=${a.bytes}">`;
  if (a.ext === 'ico') return `<img loading="lazy" alt="" src="/api/file?path=${encodeURIComponent(a.path)}">`;
  if (a.kind === 'font') { loadFont(a); return `<span class="specimen" style="font-family:'${fontName(a)}'">${big ? 'Aa Bb Cc 123<br><small>Proovd backs founders</small>' : 'Aa 12'}</span>`; }
  return `<span class="type">${esc(a.ext.toUpperCase())}</span>`;
}
const fontName = a => 'studio-' + a.path.replace(/[^a-z0-9]/gi, '-');
function loadFont(a) {
  if (fontsLoaded.has(a.path) || a.ext === 'eot') return;
  fontsLoaded.add(a.path);
  new FontFace(fontName(a), `url(/api/file?path=${encodeURIComponent(a.path)})`).load().then(f => document.fonts.add(f)).catch(() => {});
}
function dims(a) {
  if (a.width && a.height && a.kind === 'video') return `${a.width}×${a.height} · ${a.duration}s`;
  if (a.kind === 'audio') return a.duration ? `${a.duration}s · ${Math.round((a.bitrate || 0) / 1000)} kbps` : '';
  if (a.width && a.height) return `${a.width}×${a.height}${a.frames > 1 ? ` · ${a.frames} frames` : ''}`;
  if (a.icoSizes) return a.icoSizes.join(', ');
  return '';
}
/**
 * From the screenshots: the widest the picture is ever drawn, and what a sharp (2×) screen needs.
 * Only counts the pages shot so far, so the sheet says so.
 */
function drawn(a) {
  if (!a.width || !a.height || !['png', 'jpg', 'jpeg', 'webp', 'avif'].includes(a.ext)) return null;
  let w = 0;
  for (const s of state.data.shots[a.path] || []) {
    if (s.loadedOnly) continue;
    for (const r of s.rects || []) if (r.visible) w = Math.max(w, r.w, r.h * a.width / a.height);
  }
  if (w < 4) return null;
  const need = Math.min(a.width, Math.ceil(w * 2 / 10) * 10);
  if (a.width < need * 1.5) return null;
  const est = Math.max(1536, Math.round(a.bytes * (need / a.width) ** 2 * 1.2));
  if (est > a.bytes * 0.7) return null;
  return { max: Math.round(w), need, est, text: `Drawn at most ${Math.round(w)} px wide on the pages shot, yet stored ${a.width} px wide → ${need} px wide (sharp on 2× screens) about ${kb(est)}` };
}
const savingOf = a => Math.max(a.estimate?.saving || 0, drawn(a) ? a.bytes - drawn(a).est : 0);

const bestTip = a => {
  const d = drawn(a);
  const e = a.estimate;
  if (!e) return d ? d.text : 'Working out the savings…';
  const o = e.options.filter(x => !x.transfer).sort((x, y) => x.size - y.size)[0];
  if (d && (!o || d.est < o.size)) return d.text;
  return o ? o.text : '';
};

function mdCard(a) {
  const picked = state.selecting && state.selected.has(a.path);
  return `<button class="card card--md${state.selecting ? ' is-selecting' : ''}${picked ? ' is-selected' : ''}" type="button" data-path="${esc(a.path)}" ${state.selecting ? `aria-pressed="${picked}"` : ''}>
    ${state.selecting ? `<span class="card__check" aria-hidden="true">${picked ? '✓' : ''}</span>` : ''}
    <div class="md-card"><strong>${esc(a.title || base(a.path))}</strong><p>${esc(a.excerpt || '')}</p></div>
    <div class="card__body">
      <div class="card__name">${esc(base(a.path))}</div>
      <div class="card__facts">MD · ${kb(a.bytes)}${a.lines ? ` · ${a.lines.toLocaleString()} lines` : ''}${a.words ? ` · ${a.words.toLocaleString()} words` : ''}</div>
      ${!a.tracked || changed(a) ? `<div class="card__tags">${!a.tracked ? '<span class="tag">not in git</span>' : ''}${changed(a) ? '<span class="tag tag--done">changed</span>' : ''}</div>` : ''}
    </div>
  </button>`;
}

function familyCard(f) {
  const lead = f.shown.find(a => a.path === f.lead) || f.shown[0];
  const others = f.shown.filter(a => a !== lead);
  const picked = state.selecting && f.shown.every(a => state.selected.has(a.path));
  const areas = [...new Set(f.shown.flatMap(a => a.areas || []))].map(x => state.data.areas[x] || x);
  return `<button class="card card--family${state.selecting ? ' is-selecting' : ''}${picked ? ' is-selected' : ''}" type="button" data-path="${esc(lead.path)}" data-family="${esc(f.id)}">
    ${state.selecting ? `<span class="card__check" aria-hidden="true">${picked ? '✓' : ''}</span>` : ''}
    <div class="card__art">${art(lead)}
      <div class="fam-strip">${others.slice(0, 4).map(a => `<img loading="lazy" alt="" src="/api/thumb?path=${encodeURIComponent(a.path)}&v=${a.bytes}">`).join('')}${others.length > 4 ? `<span>+${others.length - 4}</span>` : ''}</div>
    </div>
    <div class="card__body">
      <div class="card__name">${esc(f.label)}</div>
      <div class="card__facts">${f.shown.length} versions · ${kb(f.shown.reduce((s, a) => s + a.bytes, 0))}</div>
      <div class="card__tip">${areas.length ? 'Used in ' + esc(areas.slice(0, 3).join(', ')) + (areas.length > 3 ? '…' : '') : 'Not used by the app'}</div>
      <div class="card__tags"><span class="tag tag--seen">${f.shown.length} versions</span></div>
    </div>
  </button>`;
}

/** In an asset's sheet: every other version of the same picture, and where each is used. */
function versionsSection(a) {
  const id = state.data.familyOf?.[a.path];
  const f = id && (state.data.families || []).find(x => x.id === id);
  if (!f) return '';
  const members = f.members.map(p => state.data.assets.find(x => x.path === p)).filter(Boolean);
  return `<div class="section versions"><h3>Same picture, ${members.length} versions</h3>
    <p class="muted small">The same picture saved ${members.length} times, at different sizes, crops or backgrounds. Each version is used by different code. Keeping one would mean pointing that code at it.</p>
    <ul class="ver-list">${members.map(m => {
      const seen = seenPages(m);
      const areas = (m.areas || []).map(x => state.data.areas[x] || x);
      return `<li class="${m.path === a.path ? 'is-current' : ''}"><button type="button" class="ver" data-open="${esc(m.path)}">
        <img alt="" loading="lazy" src="/api/thumb?path=${encodeURIComponent(m.path)}&v=${m.bytes}">
        <span><strong>${esc(base(m.path))}</strong>${m.path === a.path ? ' <span class="muted small">(this one)</span>' : ''}<br>
        <span class="small muted mono">${esc(m.path.replace(/\/[^/]+$/, '/'))}</span><br>
        <span class="small">${esc(m.ext.toUpperCase())} · ${kb(m.bytes)}${m.width ? ` · ${m.width}×${m.height}` : ''} · ${m.used ? `used in ${esc(areas.join(', ') || 'the app')}${seen ? `, on ${seen} page${seen > 1 ? 's' : ''}` : ''}` : 'not used by the app'}</span></span>
      </button></li>`;
    }).join('')}</ul></div>`;
}

function card(a) {
  if (isMd(a)) return mdCard(a);
  const seen = seenPages(a);
  const loaded = loadedPages(a);
  const tags = [];
  if (a.group === 'unused') tags.push(`<span class="tag tag--warn">${esc(a.unusedWhy || 'Unused')}</span>`);
  else if (!a.used) tags.push('<span class="tag">not used by the app</span>');
  if (seen) tags.push(`<span class="tag tag--seen">on ${seen} page${seen > 1 ? 's' : ''}</span>`);
  else if (loaded) tags.push(`<span class="tag">loaded by ${loaded} page${loaded > 1 ? 's' : ''}</span>`);
  if (changed(a)) tags.push('<span class="tag tag--done">changed</span>');
  if (!a.tracked) tags.push('<span class="tag">not in git</span>');
  const picked = state.selecting && state.selected.has(a.path);
  return `<button class="card${state.selecting ? ' is-selecting' : ''}${picked ? ' is-selected' : ''}" type="button" data-path="${esc(a.path)}" ${state.selecting ? `aria-pressed="${picked}"` : ''}>
    ${state.selecting ? `<span class="card__check" aria-hidden="true">${picked ? '✓' : ''}</span>` : ''}
    <div class="card__art">${art(a)}</div>
    <div class="card__body">
      <div class="card__name">${esc(base(a.path))}</div>
      <div class="card__facts">${esc(a.ext.toUpperCase())} · ${kb(a.bytes)}${dims(a) ? ' · ' + esc(dims(a)) : ''}</div>
      <div class="card__tip">${esc(bestTip(a))}</div>
      ${tags.length ? `<div class="card__tags">${tags.join('')}</div>` : ''}
    </div>
  </button>`;
}

function render() {
  if (!state.data) return;
  renderTotals();
  renderChips();
  const shown = state.data.assets.filter(matches);
  state.shown = shown;
  renderSelbar();
  const by = new Map();
  if (state.filter === 'md') {
    for (const a of shown) { const k = folderOf(a); if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
    const sorter = { size: (x, y) => y.bytes - x.bytes, saving: (x, y) => y.bytes - x.bytes, name: (x, y) => base(x.path).localeCompare(base(y.path)) }[state.sort];
    $('#groups').innerHTML = [...by.keys()].sort((x, y) => x.localeCompare(y)).map(k => {
      const list = by.get(k).sort(sorter);
      return `<section class="group"><div class="group__head"><h2 class="mono-head">${esc(k)}</h2>
        <span class="group__meta">${list.length} file${list.length > 1 ? 's' : ''} · ${kb(list.reduce((s, a) => s + a.bytes, 0))}</span></div>
        <div class="grid">${list.map(card).join('')}</div></section>`;
    }).join('') || '<p class="muted">No MD files match.</p>';
    $('#extras').innerHTML = '';
    return;
  }
  // Pictures saved several times show as one card, in their own section at the top.
  const shownSet = new Set(shown.map(a => a.path));
  const famCards = [];
  const inFamily = new Set();
  if (state.groupVersions && state.filter !== 'media') {
    for (const f of state.data.families || []) {
      const members = f.members.filter(p => shownSet.has(p));
      if (members.length < 2) continue;
      famCards.push({ ...f, shown: members.map(p => state.data.assets.find(a => a.path === p)).filter(Boolean) });
      members.forEach(p => inFamily.add(p));
    }
  }
  for (const a of shown) { if (inFamily.has(a.path)) continue; if (!by.has(a.group)) by.set(a.group, []); by.get(a.group).push(a); }
  const sorter = { size: (x, y) => y.bytes - x.bytes, saving: (x, y) => savingOf(y) - savingOf(x), name: (x, y) => base(x.path).localeCompare(base(y.path)) }[state.sort];
  const famTotal = f => f.shown.reduce((s, a) => s + a.bytes, 0);
  const famHtml = famCards.length ? `<section class="group" id="g-versions">
      <div class="group__head"><h2>Same picture, several versions</h2>
      <span class="group__meta">${famCards.length} pictures saved ${famCards.reduce((s, f) => s + f.shown.length, 0)} times · ${kb(famCards.reduce((s, f) => s + famTotal(f), 0))} · open one to see every version and where it is used</span></div>
      <div class="grid">${famCards.sort((x, y) => (state.sort === 'name' ? x.label.localeCompare(y.label) : famTotal(y) - famTotal(x))).map(familyCard).join('')}</div>
    </section>` : '';
  const html = famHtml + ORDER.filter(g => by.has(g)).map(g => {
    const list = by.get(g).sort(sorter);
    const size = list.reduce((s, a) => s + a.bytes, 0);
    const save = list.reduce((s, a) => s + savingOf(a), 0);
    const note = g === 'design-docs' ? ' · kept in docs/ and the design folder, never served' : g === 'unused' ? ' · in frontend/public but nothing in the app names them' : g === 'several' ? ' · named by code in more than one area' : '';
    return `<section class="group" id="g-${g}">
      <div class="group__head"><h2>${esc(state.data.areas[g] || g)}</h2>
      <span class="group__meta">${list.length} file${list.length > 1 ? 's' : ''} · ${kb(size)}${save > 1024 ? ` · ≈ ${kb(save)} to save` : ''}${note}</span></div>
      <div class="grid">${list.map(card).join('')}</div>
    </section>`;
  }).join('');
  $('#groups').innerHTML = html || '<p class="muted">No assets match.</p>';
  renderExtras();
}

/* ── External URLs, inline assets, removed files ──────────────────────── */
function renderExtras() {
  const d = state.data;
  const PIC = /\.(png|jpe?g|webp|avif|gif|svg|ico)(\?|#|$)/i;
  const PIC_HOST = /ytimg|scdn|spotifycdn|mzstatic|twimg|cdninstagram|tiktokcdn|images\.|img\./i;
  const pictureLinks = d.external.filter(e => PIC.test(e.url) || (PIC_HOST.test(e.host) && !/\.(js|css|woff2?)(\?|$)/i.test(e.url)));
  const app = pictureLinks.filter(e => e.area !== 'test');
  const tests = pictureLinks.length - app.length;
  const inline = d.inline.filter(i => i.type === 'inline-svg' || /^image\//.test(i.mime || '')).sort((x, y) => y.bytes - x.bytes);
  const removed = d.removed.filter(r => IMAGE_EXT.includes(r.ext));
  if (state.filter === 'media') { $('#extras').innerHTML = ''; return; }
  $('#extras').innerHTML = `<details class="extras__more">
    <summary>Also found: ${app.length} picture link${app.length === 1 ? '' : 's'} to other sites · ${inline.length} picture${inline.length === 1 ? '' : 's'} pasted into code${removed.length ? ` · ${removed.length} deleted` : ''}</summary>
    <h2>Picture links to other sites</h2>
    <p class="muted small">Hardcoded addresses of pictures on other hosts. ${tests} more sit in tests and are left out.</p>
    <table class="table"><thead><tr><th>Address</th><th>Where</th><th>Area</th></tr></thead><tbody>
    ${app.map(e => `<tr><td><code>${esc(e.url)}</code></td><td><code>${esc(e.file)}:${e.line}</code></td><td>${esc(d.areas[e.area] || e.area)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">None.</td></tr>'}
    </tbody></table>

    <h2>Pictures pasted into code</h2>
    <p class="muted small">Base64 pictures and SVGs over 2.5 KB written straight into components. They ship inside the code, so they cannot be cached on their own.</p>
    <table class="table"><thead><tr><th></th><th>What</th><th>Size</th><th>Where</th></tr></thead><tbody>
    ${inline.map(i => `<tr><td>${i.preview ? `<img class="inline-thumb" loading="lazy" alt="" src="/api/inline?i=${d.inline.indexOf(i)}">` : ''}</td>
      <td>${i.type === 'inline-svg' ? 'Inline SVG' : esc(i.mime || 'data URI')}</td><td>${kb(i.bytes)}</td>
      <td><code>${esc(i.file)}:${i.line}</code> <span class="muted small">${esc(d.areas[i.area] || i.area)}</span></td></tr>`).join('')}
    </tbody></table>

    ${removed.length ? `<h2>Deleted, not committed yet</h2>
    <p class="muted small">Gone from disk, still in git until the deletion is committed.</p>
    <table class="table"><tbody>${removed.map(r => `<tr><td><code>${esc(r.path)}</code></td><td>${esc(r.ext.toUpperCase())}</td></tr>`).join('')}</tbody></table>` : ''}
  </details>`;
}

/* ── The detail sheet ─────────────────────────────────────────────────── */
function openAsset(p, tab) {
  state.open = p;
  state.panel = null;
  state.openTab = tab ?? null;
  state.staged = null;
  state.message = null;
  state.where = null; state.picks = null; state.screenPicks = null; state.plan = null; state.newName = null;
  $('#panel').hidden = false;
  document.body.style.overflow = 'hidden';
  renderSheet();
  $('#sheet').scrollTop = 0;
}
function closeSheet() {
  if (state.staged) post('/api/discard', { id: state.staged.id }).catch(() => {});
  state.open = null; state.staged = null; state.panel = null;
  $('#panel').hidden = true;
  document.body.style.overflow = '';
}

function shotView(s) {
  const c = s.closeup;
  const img = c ? c.file : s.overview?.file;
  if (!img) return `<div class="no-shot">This page loaded the file but the screenshot failed.</div>`;
  const w = c ? c.w : s.overview.w;
  const h = c ? c.h : s.overview.h;
  const rects = c ? [c.rect] : (s.rects || []).filter(r => r.visible);
  const pad = 6;
  const boxes = rects.map(r => {
    const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad), rw = Math.max(18, r.w + pad * 2), rh = Math.max(18, r.h + pad * 2);
    return { x, y, w: rw, h: rh };
  });
  const veil = boxes.length ? `<path fill="rgba(250,250,250,.55)" fill-rule="evenodd" d="M0 0H${w}V${h}H0Z ${boxes.map(b => `M${b.x} ${b.y}h${b.w}v${b.h}h-${b.w}Z`).join(' ')}"/>` : '';
  const rings = boxes.map(b => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="none" stroke="#41ED98" stroke-width="${Math.max(3, w / 360)}" stroke-dasharray="${w / 90} ${w / 160}" vector-effect="none"/>`).join('');
  // Zoom so the asset fills about a third of the frame, never past 3×.
  let transform = '';
  if (state.zoom && c && boxes[0]) {
    const b = boxes[0];
    const scale = Math.min(3, Math.max(1, Math.min(w / (b.w * 2.6), h / (b.h * 2.6))));
    if (scale > 1.15) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const tx = Math.min(0, Math.max(w - w * scale, w / 2 - cx * scale));
      const ty = Math.min(0, Math.max(h - h * scale, h / 2 - cy * scale));
      transform = `transform: translate(${(tx / w) * 100}%, ${(ty / h) * 100}%) scale(${scale.toFixed(3)});`;
    }
  }
  return `<div class="shot${s.viewport === 'phone' ? ' is-phone' : ''}" style="aspect-ratio:${w}/${Math.min(h, c ? h : 2600)}">
    <div class="shot__frame" style="${transform}">
      <img alt="Screenshot of ${esc(s.label)}" src="/shots/${esc(img)}?t=${encodeURIComponent(s.at)}">
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${veil}${rings}</svg>
    </div>
  </div>`;
}

function whereSection(a) {
  const shots = shotsOf(a);
  if (!shots.length) {
    const why = !a.shipped ? 'This file is not served by the app, so it cannot appear on a page.'
      : a.group === 'unused' ? 'Nothing in the app names this file, so no page shows it.'
      : a.kind === 'code' ? 'A code file: pages load it rather than show it.'
      : 'The pages the studio visits did not show this file. It may sit on a screen that needs a click or a state to reach. Add that page under Pages, or look at the code below.';
    return `<div class="no-shot">${esc(why)}</div>`;
  }
  const key = s => s.page + '|' + s.viewport;
  const cur = shots.find(s => key(s) === state.openTab) || shots[0];
  const tabs = shots.map(s => `<button class="where-tab" type="button" data-tab="${esc(key(s))}" aria-pressed="${key(s) === key(cur)}">${esc(s.label)} <span class="dim">· ${esc(s.viewport)}${s.loadedOnly ? ' · loaded only' : !s.visible ? ' · hidden' : ''}</span></button>`).join('');
  const note = cur.loadedOnly
    ? (cur.via === 'font' ? 'This page uses the font for its text.' : 'The page loaded this file but was not drawing it when the screenshot was taken. It may come in after a click or an animation.')
    : !cur.visible ? 'On this page but hidden when the screenshot was taken.' : cur.count > 1 ? `Drawn ${cur.count} times on this page. The ring marks the biggest one.` : '';
  return `<div class="where-tabs">${tabs}</div>
    ${shotView(cur)}
    <div class="shot__bar">
      <span>${esc(cur.group)} · ${esc(cur.via || '')}${cur.redirected ? ` · <strong>opened ${esc(shortPath(cur.redirected))} instead</strong>` : ''}</span>
      <a href="${esc(cur.finalUrl || cur.url)}" target="_blank" rel="noopener">${esc((cur.finalUrl || cur.url || '').replace(/^https?:\/\//, ''))}</a>
      ${cur.closeup ? `<button class="btn btn--quiet btn--small" type="button" data-act="zoom">${state.zoom ? 'Show the whole screen' : 'Zoom in'}</button>` : ''}
      <button class="btn btn--quiet btn--small" type="button" data-act="reshoot" data-page="${esc(cur.page)}">Shoot this page again</button>
      <span>shot ${esc(new Date(cur.at).toLocaleString())}</span>
    </div>
    ${note ? `<p class="muted small">${esc(note)}</p>` : ''}`;
}

function refsSection(a) {
  if (!a.refs.length) return '<p class="muted">No file in the repo names it.</p>';
  return `<ul class="refs">${a.refs.slice(0, 60).map(r => {
    const why = [REF_KIND[r.kind] || r.kind, r.comment ? 'comment' : '', AREA_SHORT[r.area] || ''].filter(Boolean).join(' · ');
    return `<li><span class="loc"><code>${esc(r.file)}:${r.line}</code></span><span class="why muted">${esc(why)}</span>
      <code class="line">${esc(r.text)}</code></li>`;
  }).join('')}</ul>${a.refs.length > 60 ? `<p class="muted small">…and ${a.refs.length - 60} more.</p>` : ''}`;
}

function tipsSection(a) {
  const e = a.estimate;
  const d = drawn(a);
  if (!e && !d) return '<p class="muted">Working it out…</p>';
  const opts = [...(d ? [{ text: d.text + '. Same name, same format.', size: d.est, drawn: true }] : []), ...(e?.options || []).filter(o => !(d && o.none))];
  const best = opts.filter(o => !o.transfer && !o.none).sort((x, y) => x.size - y.size)[0];
  return `<ul class="tips">${opts.map(o => `<li class="${o === best ? 'is-best' : ''}">${esc(o.text)}${o.changesFormat ? ' <span class="muted small">(needs the file name changed in the code)</span>' : ''}</li>`).join('')}</ul>
    ${d ? `<p class="notice notice--warn small">The width comes only from the screens the studio could open. It may be drawn bigger on others (after a click, or on Founder screens behind the email code). Look at it there before you replace it, or pick a larger width.</p>` : ''}`;
}

function preview(src, a, label) {
  if (a.kind === 'video') return `<video src="${src}" controls muted loop playsinline preload="metadata"></video>`;
  if (a.kind === 'audio') return `<audio src="${src}" controls preload="metadata"></audio>`;
  if (a.kind === 'font') return `<div class="specimen">${esc(label)}</div>`;
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'ico'].includes(a.ext)) return `<img alt="" src="${src}">`;
  return `<span class="type">${esc(a.ext.toUpperCase())}</span>`;
}

function replaceSection(a) {
  const s = state.staged;
  const m = state.message;
  const canShrink = a.estimate?.canShrinkInPlace || ['png', 'jpg', 'jpeg', 'webp', 'svg', 'mp4', 'webm', 'mov', 'mp3'].includes(a.ext);
  const msg = m ? `<div class="notice notice--${m.kind}">${m.html}</div>` : '';
  if (s) {
    const after = s.facts || {};
    const gain = a.bytes - s.bytes;
    return `${msg}<div class="compare">
      <figure><div class="preview">${preview(`/api/file?path=${encodeURIComponent(a.path)}&v=${a.bytes}`, a, 'Aa Bb Cc 123')}</div>
        <figcaption>Now · ${kb(a.bytes)}${dims(a) ? ' · ' + esc(dims(a)) : ''}</figcaption></figure>
      <figure><div class="preview">${preview(`/api/staged/${s.id}`, a, 'Aa Bb Cc 123')}</div>
        <figcaption>${esc(s.action === 'shrink' ? 'Smaller copy' : s.name || 'New file')} · ${kb(s.bytes)}${after.width ? ` · ${after.width}×${after.height}` : ''}
        ${gain > 0 ? ` · <strong>${kb(gain)} smaller</strong>` : gain < 0 ? ` · ${kb(-gain)} bigger` : ''}</figcaption></figure>
    </div>
    ${s.how ? `<div class="notice notice--info">${esc(s.how)}</div>` : ''}
    ${s.converted ? `<div class="notice notice--info">${esc(s.converted)}</div>` : ''}
    ${(s.warnings || []).map(w => `<div class="notice notice--warn">${esc(w)}</div>`).join('')}
    ${whereChoice(a)}`;
  }
  return `${msg}<label class="drop" id="drop">
      <input type="file" id="pick" hidden>
      <strong>Drop the new ${esc(a.ext.toUpperCase())} here</strong>
      <span class="muted small">or click to choose a file. You'll see it beside the old one before anything changes.${['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(a.ext) ? ' Another picture format is converted to ' + esc(a.ext.toUpperCase()) + ' so the code keeps working.' : ''}</span>
    </label>
    <div class="actions">
      ${drawn(a) ? `<span class="resize">Make a copy <input id="shrink-width" type="number" min="16" max="${a.width}" value="${drawn(a).need}" aria-label="Width in pixels"> px wide
        <button class="btn btn--ghost btn--small" type="button" data-act="shrink" data-width="field">Make it</button></span>` : ''}
      ${canShrink ? `<button class="btn btn--ghost" type="button" data-act="shrink">${drawn(a) ? 'Make a smaller copy at full size' : 'Make a smaller copy for me'}</button>` : ''}
      ${a.kind !== 'code' ? `<a class="btn btn--quiet" href="/api/file?path=${encodeURIComponent(a.path)}" download="${esc(base(a.path))}">Download the current file</a>` : ''}
    </div>`;
}

const pngable = a => ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg'].includes(a.ext) || a.kind === 'video';
function pngButtons(a) {
  if (!pngable(a)) return '';
  return `<div class="actions">
      <button class="btn btn--ghost" type="button" data-act="copy-png">Copy as PNG</button>
      <a class="btn btn--ghost" href="/api/png?path=${encodeURIComponent(a.path)}&download=1">Download as PNG</a>
      <span class="muted small" id="png-note">${a.kind === 'video' ? 'A frame one second in.' : a.ext === 'svg' ? 'Drawn at least 1024 px wide.' : 'Same size in pixels.'}</span>
    </div>`;
}

async function copyPng(a, button) {
  const note = $('#png-note');
  try {
    if (!window.ClipboardItem || !navigator.clipboard?.write) throw new Error('This browser cannot put pictures on the clipboard. Use Download as PNG.');
    const blob = fetch(`/api/png?path=${encodeURIComponent(a.path)}`).then(async r => {
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not make the PNG.');
      return r.blob();
    });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    button.textContent = 'Copied';
    if (note) note.textContent = 'On the clipboard as a PNG. Paste it anywhere.';
    setTimeout(() => { if (button.isConnected) button.textContent = 'Copy as PNG'; }, 2500);
  } catch (e) {
    const blocked = /permission|focus|NotAllowed/i.test(String(e.message || e.name));
    if (note) note.textContent = blocked ? 'This browser did not allow copying a picture here. Click the page once and try again, or use Download as PNG.' : (e.message || 'Copy failed.');
  }
}

/* Which crawled page groups belong to which part of the app, to show a spot's screenshots. */
const GROUP_AREA = { draft: 'founder-flow', setup: 'founder-flow', sample: 'founder-flow', dashboard: 'dashboard', campaign: 'campaign', affiliate: 'affiliate', admin: 'admin', public: 'public-pages' };
const refKey = r => `${r.file}:${r.line}`;
const shortPath = p => p.replace(/\/draft\/[^/]+/, '/draft/…').replace(/\/campaigns\/[0-9a-f-]{20,}/, '/campaigns/…');

function spotPages(a, r) {
  const shots = (state.data.shots[a.path] || []).filter(s => !s.loadedOnly && GROUP_AREA[s.groupId] === r.area);
  return [...new Set(shots.map(s => s.label))];
}

const slug = t => String(t || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'alt';

function defaultName(a) {
  const stem = base(a.path).replace(/\.[^.]+$/, '');
  let tag = 'alt';
  if (state.where === 'screens' && state.screenPicks?.size) {
    const first = screenList(a).find(s => state.screenPicks.has(s.page));
    if (first) tag = slug(first.label);
  } else if (state.where === 'lines') {
    const picked = a.refs.filter(r => state.picks?.has(refKey(r)));
    if (picked[0] && picked[0].area !== 'shared') tag = picked[0].area;
  }
  const dir = a.path.slice(0, a.path.lastIndexOf('/') + 1);
  let name = `${stem}-${tag}.${a.ext}`;
  for (let n = 2; state.data.assets.some(x => x.path === dir + name); n++) name = `${stem}-${tag}-${n}.${a.ext}`;
  return name;
}

/** The screens (shot pages, both sizes together) where the asset is drawn. */
function screenList(a) {
  const by = new Map();
  for (const s of state.data.shots[a.path] || []) {
    if (s.loadedOnly) continue;
    const cur = by.get(s.page);
    if (!cur || (s.viewport === 'desktop' && cur.viewport !== 'desktop')) by.set(s.page, s);
  }
  return [...by.values()];
}

/** After a new file is chosen: everywhere, only on the screens picked, or only in the code lines picked. */
function whereChoice(a) {
  const live = a.refs.filter(r => r.live);
  const can = live.filter(r => r.splittable);
  const screens = screenList(a);
  const byScreens = !!a.url && screens.length >= 2;
  const byLines = can.length >= 1 && live.length >= 2;
  const all = `<div class="actions">
      <button class="btn" type="button" data-act="commit">Replace the file everywhere</button>
      <button class="btn btn--ghost" type="button" data-act="discard">Cancel</button>
      <span class="muted small">The old file is kept, so you can undo.</span>
    </div>`;
  if (!byScreens && !byLines) {
    const why = screens.length === 1 ? `It was only seen on one screen (${esc(screens[0].label)}), so there is nothing to choose between. If it shows on screens the studio could not open, add them under Pages and shoot them.`
      : !screens.length ? 'It was not seen on any screen yet, so there are no screens to choose from. Add the page that shows it under Pages and shoot it.'
      : '';
    return (why ? `<p class="muted small">${why}</p>` : '') + all;
  }
  const where = state.where || 'all';
  const radio = (value, title, note) => `<label class="radio"><input type="radio" name="where" value="${value}" ${where === value ? 'checked' : ''}> <span><strong>${title}</strong><br><span class="small muted">${note}</span></span></label>`;
  const head = `<div class="where">
      <h3>Where should it change?</h3>
      ${radio('all', "Everywhere it's used", 'The file itself is replaced.')}
      ${byScreens ? radio('screens', 'Only on the screens I pick', `The new one is saved next to the old one, and only the screens you tick show it. Every other screen keeps ${esc(base(a.path))}.`) : ''}
      ${byLines ? radio('lines', 'Only in the lines of code I pick', 'For when you know the code: tick the lines that should name the new file.') : ''}
    </div>`;
  const nameRow = `<div class="form-row">
      <label class="small muted" for="new-name">New file name</label>
      <input id="new-name" value="${esc(state.newName || defaultName(a))}" spellcheck="false">
    </div>`;
  if (where === 'all') return head + all;
  if (where === 'screens') return head + screensPicker(a, screens) + nameRow + screensPlan(a);
  return head + linesPicker(a, live, can) + nameRow + `
    ${state.picks?.size && state.picks.size === can.length && live.length === can.length ? `<div class="notice notice--warn">You picked every place, so ${esc(base(a.path))} would be left unused. "Everywhere" does the same with less change.</div>` : ''}
    <div class="actions">
      <button class="btn" type="button" data-act="split" ${state.picks?.size ? '' : 'disabled'}>Use the new file in ${state.picks?.size ? `${state.picks.size} place${state.picks.size > 1 ? 's' : ''}` : 'the places I pick'}</button>
      <button class="btn btn--ghost" type="button" data-act="discard">Cancel</button>
      <span class="muted small">This edits the code lines you ticked, so the app reloads. Undo puts the lines and files back.</span>
    </div>`;
}

function screensPicker(a, screens) {
  if (!state.screenPicks) state.screenPicks = new Set();
  const plan = state.plan;
  const pattern = k => plan?.screens?.find(s => s.key === k)?.pattern;
  return `<ul class="spots screens">${screens.map(s => {
    const img = s.closeup?.file || s.overview?.file;
    const pat = pattern(s.page);
    return `<li class="spot">
      <label><input type="checkbox" data-screen="${esc(s.page)}" ${state.screenPicks.has(s.page) ? 'checked' : ''}>
      ${img ? `<img class="screen-thumb" alt="" loading="lazy" src="/shots/${esc(img)}">` : ''}
      <span><strong>${esc(s.label)}</strong><br><span class="small muted">${esc(s.group)}${pat ? ` · ${esc(pat)}` : ''}</span></span></label></li>`;
  }).join('')}</ul>`;
}

function screensPlan(a) {
  const n = state.screenPicks?.size || 0;
  const plan = state.plan;
  let body = '';
  if (!n) body = '<p class="muted small">Tick the screens that should show the new file.</p>';
  else if (state.planning || !plan) body = '<p class="muted small">Working out the change…</p>';
  else if (!plan.ok) body = plan.problems.map(p => `<div class="notice notice--error">${esc(p)}</div>`).join('') +
    (plan.problems.some(p => /Shoot it again/.test(p)) ? `<div class="actions"><button class="btn btn--small btn--ghost" type="button" data-act="reshoot-asset">Shoot these screens again</button></div>` : '');
  else body = `<div class="plan">
      <p class="small"><strong>What will change</strong> (nothing is written until you press the button):</p>
      <ul class="plan__list">${plan.summary.map(c => `<li><code class="loc">${esc(c.file)}:${c.line}</code> <span class="muted small">${esc(c.component === 'import' ? 'adds the helper' : c.component === 'the swap' ? 'the swap: which screens get the new file' : 'in ' + c.component)}</span>
        ${c.before ? `<code class="was">${esc(c.before)}</code>` : ''}<code class="now">${esc(c.after)}</code></li>`).join('')}</ul>
      <p class="muted small">The picture's address now goes through <code>screenAsset()</code>: on the screens you picked it becomes the new file, and anything else (like a Founder's own upload) passes through unchanged.</p>
    </div>`;
  const warn = (plan?.warnings || []).map(w => `<div class="notice notice--warn">${esc(w)}</div>`).join('');
  return body + (n && plan?.ok ? warn : '') + `<div class="actions">
      <button class="btn" type="button" data-act="split-screens" ${n && plan?.ok && !state.planning ? '' : 'disabled'}>Use the new file on ${n ? `${n} screen${n > 1 ? 's' : ''}` : 'the screens I pick'}</button>
      <button class="btn btn--ghost" type="button" data-act="discard">Cancel</button>
      <span class="muted small">This edits the code shown above, so the app reloads. Undo puts it all back.</span>
    </div>`;
}

function linesPicker(a, live, can) {
  if (!state.picks) state.picks = new Set();
  return `<ul class="spots">${live.map(r => {
    const pages = spotPages(a, r);
    const k = refKey(r);
    return `<li class="spot${r.splittable ? '' : ' is-off'}">
      <label><input type="checkbox" data-pick="${esc(k)}" ${state.picks.has(k) ? 'checked' : ''} ${r.splittable ? '' : 'disabled'}>
      <span><strong>${esc(state.data.areas[r.area] || r.area)}</strong> · <code>${esc(k)}</code>
      ${pages.length ? `<br><span class="small muted">Seen on: ${esc(pages.slice(0, 6).join(', '))}${pages.length > 6 ? '…' : ''}</span>` : ''}
      <code class="line">${esc(r.text)}</code>
      ${r.splittable ? '' : `<span class="small muted">${esc(r.splitWhy)}</span>`}</span></label></li>`;
  }).join('')}</ul>`;
}

let planTimer = null;
function replan(a) {
  clearTimeout(planTimer);
  state.planning = true;
  planTimer = setTimeout(async () => {
    const asked = [...(state.screenPicks || [])];
    try {
      const plan = await post('/api/plan-screens', { path: a.path, screens: asked, name: state.newName || defaultName(a) });
      if (JSON.stringify(asked) === JSON.stringify([...(state.screenPicks || [])])) { state.plan = plan; state.planning = false; }
    } catch (e) { state.plan = { ok: false, problems: [e.message], warnings: [], summary: [] }; state.planning = false; }
    if (state.open === a.path) renderSheet();
  }, 250);
}

async function splitStaged(a) {
  const s = state.staged;
  const name = $('#new-name')?.value || defaultName(a);
  state.busy = true;
  try {
    const r = state.where === 'screens'
      ? await post('/api/split-screens', { id: s.id, screens: [...state.screenPicks], name })
      : await post('/api/split', { id: s.id, picks: [...state.picks], name });
    state.staged = null; state.where = null; state.picks = null; state.screenPicks = null; state.plan = null; state.newName = null;
    const edits = r.entry.edits || [];
    const files = [...new Set(edits.map(e => e.file))];
    state.message = { kind: 'done', html: r.entry.mode === 'screens'
      ? `Saved <code>${esc(r.newPath)}</code>. ${esc(r.entry.screens.join(', '))} now show${r.entry.screens.length > 1 ? '' : 's'} it; every other screen keeps ${esc(base(a.path))}. Changed ${files.map(f => `<code>${esc(f)}</code>`).join(', ')}.
        ${r.reshooting ? ' Taking new screenshots.' : ''}
        <button class="btn btn--small btn--ghost" type="button" data-act="undo" data-id="${esc(r.entry.id)}">Undo</button>`
      : `Saved <code>${esc(r.newPath)}</code> and pointed ${edits.length} line${edits.length > 1 ? 's' : ''} of code at it: ${edits.map(e => `<code>${esc(e.file)}:${e.line}</code>`).join(', ')}. Everywhere else still uses ${esc(base(a.path))}.
        ${r.reshooting ? ' Taking new screenshots.' : ''}
        <button class="btn btn--small btn--ghost" type="button" data-act="undo" data-id="${esc(r.entry.id)}">Undo</button>` };
    await load();
  } catch (e) { state.message = { kind: 'error', html: esc(e.message) }; renderSheet(); }
  finally { state.busy = false; }
}

function historyFor(a) {
  const h = state.data.history.filter(x => x.path === a.path || x.newPath === a.path);
  if (!h.length) return '';
  return `<div class="section"><h3>Changes to this file</h3><ul class="hist">${h.map(histRow).join('')}</ul></div>`;
}
function histRow(h) {
  const gain = h.before - h.after;
  if (h.action === 'delete') return `<li><span><strong>${esc(base(h.path))}</strong> · ${esc(new Date(h.at).toLocaleString())} · deleted, ${kb(h.before)}
    <br><span class="small muted mono">${esc(h.path)}</span> <span class="muted small">${esc(h.note)}</span></span></li>`;
  if (h.action === 'split') return `<li><span><strong>${esc(base(h.newPath))}</strong> · ${esc(new Date(h.at).toLocaleString())} · <span class="muted small">${esc(h.note)}</span>
    <br><span class="small muted">${(h.edits || []).map(e => `<code>${esc(e.file)}:${e.line}</code>`).join(', ')}</span></span>
    ${h.undone ? '<span class="muted small">Undone</span>' : `<button class="btn btn--small btn--ghost" type="button" data-act="undo" data-id="${esc(h.id)}">Undo</button>`}</li>`;
  return `<li><span><strong>${esc(base(h.path))}</strong> · ${esc(new Date(h.at).toLocaleString())} · ${kb(h.before)} → ${kb(h.after)}
    ${gain > 0 && !h.undone ? `<span class="gain">−${kb(gain)}</span>` : ''} ${h.note ? `<span class="muted small">${esc(h.note)}</span>` : ''}</span>
    ${h.undone ? '<span class="muted small">Undone</span>' : `<button class="btn btn--small btn--ghost" type="button" data-act="undo" data-id="${esc(h.id)}">Undo</button>`}</li>`;
}

function renderSheet() {
  const sheet = $('#sheet');
  if (state.panel === 'pages') return renderPages();
  if (state.panel === 'history') return renderHistory();
  if (state.panel === 'delete') return renderDelete();
  const a = state.data.assets.find(x => x.path === state.open);
  if (!a) { closeSheet(); return; }
  if (isMd(a)) return renderMdSheet(a);
  const facts = [
    ['Format', a.ext.toUpperCase() + (a.alpha ? ' with transparency' : '')],
    ['Size', kb(a.bytes) + ` (${a.bytes.toLocaleString()} bytes)`],
    ...(dims(a) ? [[a.kind === 'video' ? 'Picture and length' : 'Pixels', dims(a)]] : []),
    ...(a.vcodec ? [['Codec', `${a.vcodec}${a.fps ? ` · ${a.fps} fps` : ''}${a.hasAudio ? ` · sound (${a.acodec})` : ' · no sound'} · ${(a.bitrate / 1e6).toFixed(2)} Mbps`]] : []),
    ...(a.viewBox ? [['viewBox', a.viewBox]] : []),
    ...(a.embeddedRaster ? [['Inside the SVG', `${a.embeddedCount} embedded picture${a.embeddedCount > 1 ? 's' : ''}, ${kb(a.embeddedRaster)}`]] : []),
    ['Served at', a.url ? a.url : a.bundled ? 'Bundled into the app by Vite (imported from code)' : 'Not served by the app'],
    ['Area', state.data.areas[a.group] + (a.areas.length > 1 ? ` (${a.areas.map(x => state.data.areas[x] || x).join(', ')})` : '')],
    ['In git', a.tracked ? 'Yes' : 'No'],
    ...(a.group === 'unused' ? [['Why unused', a.unusedWhy]] : []),
  ];
  sheet.innerHTML = `<div class="sheet__head"><div><h2>${esc(base(a.path))}</h2><div class="sheet__path mono">${esc(a.path)}</div></div>
      <button class="btn btn--ghost sheet__close" type="button" data-close>Close</button></div>
    <div class="sheet__grid">
      <div>
        <div class="preview">${preview(`/api/file?path=${encodeURIComponent(a.path)}&v=${a.bytes}`, a, 'Aa Bb Cc 123')}</div>
        <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${pngButtons(a)}
        <div class="section"><h3>How it could be smaller</h3>${tipsSection(a)}</div>
      </div>
      <div>
        ${versionsSection(a)}
        <div class="section"${state.data.familyOf?.[a.path] ? '' : ' style="margin-top:0"'}><h3>Where it shows</h3>${whereSection(a)}</div>
        <div class="section"><h3>Replace it</h3>${a.kind === 'code' ? '<p class="muted">Code files are edited in the repo, not swapped here.</p>' : replaceSection(a)}</div>
        ${historyFor(a)}
        <div class="section"><h3>Named in the code (${a.refs.length})</h3>${refsSection(a)}</div>
        <div class="section"><h3>Delete it</h3>
          <p class="muted small">${a.used ? 'The app still uses this file, so deleting it breaks the places above.' : 'Nothing in the app uses this file.'}</p>
          <div class="actions"><button class="btn btn--danger-ghost" type="button" data-act="delete-one">Delete permanently…</button></div>
        </div>
      </div>
    </div>`;
  wireDrop(a);
}

/* A small, safe Markdown reader: everything is escaped first; only http(s) links become links. */
function mdInline(t) {
  return t
    .replace(/`([^`]+)`/g, (m, c) => `<code>${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<span class="md-link" title="$2">$1</span>');
}
function renderMarkdown(src) {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [], list = null, code = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${mdInline(esc(para.join(' ')))}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${mdInline(esc(i))}</li>`).join('')}</${list.tag}>`); list = null; } };
  for (const line of lines) {
    if (code) { if (/^\s*```/.test(line)) { out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; } else code.push(line); continue; }
    if (/^\s*```/.test(line)) { flushPara(); flushList(); code = []; continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flushPara(); flushList(); out.push(`<h${h[1].length + 1 > 6 ? 6 : h[1].length + 1}>${mdInline(esc(h[2]))}</h${h[1].length + 1 > 6 ? 6 : h[1].length + 1}>`); continue; }
    const li = /^\s*(?:([-*+])|(\d+)\.)\s+(.*)$/.exec(line);
    if (li) { flushPara(); const tag = li[2] ? 'ol' : 'ul'; if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; } list.items.push(li[3]); continue; }
    if (/^\s*\|/.test(line)) { flushPara(); flushList(); out.push(`<pre class="md-table">${esc(line)}</pre>`); continue; }
    if (/^\s*>/.test(line)) { flushPara(); flushList(); out.push(`<blockquote>${mdInline(esc(line.replace(/^\s*>\s?/, '')))}</blockquote>`); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); flushList(); out.push('<hr>'); continue; }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
    flushList();
    para.push(line.trim());
  }
  if (code) out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
  flushPara(); flushList();
  return out.join('\n');
}

const mdText = new Map();
function renderMdSheet(a) {
  const key = a.path + '|' + a.bytes + '|' + a.mtime;
  if (!mdText.has(key)) {
    mdText.set(key, null);
    fetch(`/api/file?path=${encodeURIComponent(a.path)}`).then(r => r.text()).then(t => { mdText.set(key, t); if (state.open === a.path) renderSheet(); });
  }
  const text = mdText.get(key);
  const msg = state.message ? `<div class="notice notice--${state.message.kind}">${state.message.html}</div>` : '';
  $('#sheet').innerHTML = `<div class="sheet__head"><div><h2>${esc(a.title || base(a.path))}</h2><div class="sheet__path mono">${esc(a.path)}</div></div>
      <button class="btn btn--ghost sheet__close" type="button" data-close>Close</button></div>
    <p class="muted small">${kb(a.bytes)} · ${(a.lines || 0).toLocaleString()} lines · ${(a.words || 0).toLocaleString()} words · ${a.tracked ? 'in git' : 'not in git'}${a.refs.filter(r => !r.comment).length ? ` · named by ${a.refs.filter(r => !r.comment).length} other file${a.refs.filter(r => !r.comment).length > 1 ? 's' : ''}` : ''}</p>
    <div class="md-body">${text == null ? '<p class="muted">Opening…</p>' : renderMarkdown(text)}</div>
    <div class="section"><h3>Replace it</h3>${state.staged ? `${msg}<div class="notice notice--info">New file ready: ${esc(state.staged.name || 'upload')} · ${kb(state.staged.bytes)} (now ${kb(a.bytes)}).</div>
      <div class="actions"><button class="btn" type="button" data-act="commit">Replace the file</button><button class="btn btn--ghost" type="button" data-act="discard">Cancel</button>
      <span class="muted small">The old file is kept, so you can undo.</span></div>`
      : `${msg}<label class="drop" id="drop"><input type="file" id="pick" accept=".md,.txt,text/markdown,text/plain" hidden>
      <strong>Drop the new MD here</strong><span class="muted small">or click to choose a .md or .txt file.</span></label>
      <div class="actions"><a class="btn btn--quiet" href="/api/file?path=${encodeURIComponent(a.path)}" download="${esc(base(a.path))}">Download it</a></div>`}</div>
    ${historyFor(a)}
    ${a.refs.length ? `<div class="section"><h3>Named by (${a.refs.length})</h3>${refsSection(a)}</div>` : ''}
    <div class="section"><h3>Delete it</h3>
      <div class="actions"><button class="btn btn--danger-ghost" type="button" data-act="delete-one">Delete permanently…</button></div></div>`;
  wireDrop(a);
}

function wireDrop(a) {
  const drop = $('#drop');
  if (!drop) return;
  const pick = $('#pick');
  pick.addEventListener('change', () => pick.files[0] && stageFile(a, pick.files[0]));
  for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); });
  for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) stageFile(a, f); });
}

async function stageFile(a, file) {
  state.message = { kind: 'info', html: `Reading ${esc(file.name)}…` };
  state.staged = null;
  renderSheet();
  try {
    const res = await fetch(`/api/stage?path=${encodeURIComponent(a.path)}`, { method: 'POST', headers: { 'x-asset-studio': '1', 'x-filename': encodeURIComponent(file.name) }, body: file });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    state.staged = json;
    state.message = null;
  } catch (e) {
    state.message = { kind: 'error', html: esc(e.message) };
  }
  renderSheet();
}

async function shrinkAsset(a, width) {
  state.message = { kind: 'info', html: a.kind === 'video' ? 'Making a smaller copy. Videos take a little while…' : 'Making a smaller copy…' };
  renderSheet();
  try {
    state.staged = await post(`/api/shrink?path=${encodeURIComponent(a.path)}${width ? '&width=' + width : ''}`);
    state.message = null;
  } catch (e) { state.message = { kind: 'error', html: esc(e.message) }; }
  renderSheet();
}

async function commitStaged(a) {
  const s = state.staged;
  state.busy = true;
  try {
    const r = await post('/api/commit', { id: s.id });
    state.staged = null;
    const gain = r.entry.before - r.entry.after;
    state.message = { kind: 'done', html: `Replaced. ${kb(r.entry.before)} → ${kb(r.entry.after)}${gain > 0 ? ` (<strong>${kb(gain)} smaller</strong>)` : ''}.
      ${r.reshooting ? `Taking new screenshots of the ${r.reshooting} page${r.reshooting > 1 ? 's' : ''} it shows on.` : ''}
      <button class="btn btn--small btn--ghost" type="button" data-act="undo" data-id="${esc(r.entry.id)}">Undo</button>` };
    await load();
  } catch (e) { state.message = { kind: 'error', html: esc(e.message) }; renderSheet(); }
  finally { state.busy = false; }
}

async function undoEntry(id) {
  try {
    await post('/api/undo', { id });
    state.message = { kind: 'info', html: 'Undone. The files and code are as they were.' };
    await load();
  } catch (e) { state.message = { kind: 'error', html: esc(e.message) }; renderSheet(); }
}

/* ── Pages and history panels ─────────────────────────────────────────── */
function openDelete(paths) {
  state.deleting = paths;
  state.deleteError = null;
  openPanel('delete');
}

function renderDelete() {
  const list = state.deleting.map(p => state.data.assets.find(a => a.path === p)).filter(Boolean);
  const total = list.reduce((s, a) => s + a.bytes, 0);
  const inUse = list.filter(a => a.used || a.refs.some(r => r.live || (r.area === 'config' && !r.comment)));
  const notGit = list.filter(a => !a.tracked).length;
  const docsNamed = list.filter(a => !inUse.includes(a) && a.refs.some(r => !r.comment && (r.area === 'docs')));
  const n = list.length;
  $('#sheet').innerHTML = `<div class="sheet__head"><div><h2>Delete ${n === 1 ? esc(base(list[0].path)) : `${n} files`} permanently?</h2>
      <p class="muted">${kb(total)} in all. This removes ${n === 1 ? 'the file' : 'them'} from the repo on disk, with no copy kept and no undo in the studio.
      ${n - notGit ? `Files that are in git can still be brought back with git until you commit the deletion.` : ''}
      ${notGit ? `${notGit === n ? (n === 1 ? 'It is' : 'They are') : `${notGit} of them are`} not in git, so ${notGit === 1 ? 'it is' : 'they are'} gone for good.` : ''}</p></div>
      <button class="btn btn--ghost sheet__close" type="button" data-close>Cancel</button></div>
    ${inUse.length ? `<div class="notice notice--error"><strong>${inUse.length === n && n === 1 ? 'The app still uses this file.' : `${inUse.length} of these are still used by the app.`}</strong> Where ${inUse.length === 1 ? 'it is' : 'they are'} named, the app will show a broken picture or fail to load it${inUse.some(a => a.refs.some(r => r.area === 'config')) ? ', and a Dockerfile line that copies one will break the build' : ''}:
      <ul class="del-uses">${inUse.map(a => `<li><strong>${esc(base(a.path))}</strong>: ${a.refs.filter(r => r.live || r.area === 'config').slice(0, 6).map(r => `<code>${esc(r.file)}:${r.line}</code>`).join(', ')}${a.refs.filter(r => r.live).length > 6 ? '…' : ''}</li>`).join('')}</ul></div>` : ''}
    ${docsNamed.length ? `<div class="notice notice--warn">${docsNamed.length} ${docsNamed.length === 1 ? 'is' : 'are'} named by design references or notes in docs/, which will show a broken picture. The app itself is not affected.</div>` : ''}
    ${state.deleteError ? `<div class="notice notice--error">${esc(state.deleteError)}</div>` : ''}
    <ul class="del-list">${list.map(a => `<li><span class="mono small">${esc(a.path)}</span><span class="muted small">${kb(a.bytes)}${a.tracked ? '' : ' · not in git'}</span></li>`).join('')}</ul>
    <div class="actions">
      <button class="btn btn--danger" type="button" data-act="delete-confirm">${inUse.length ? 'Delete anyway' : 'Delete permanently'}${n > 1 ? ` (${n} files)` : ''}</button>
      <button class="btn btn--ghost" type="button" data-close>Cancel</button>
    </div>`;
}

async function confirmDelete() {
  const paths = state.deleting || [];
  state.busy = true;
  try {
    const r = await post('/api/delete', { paths, force: true });
    const bytes = r.deleted.reduce((s, d) => s + d.before, 0);
    for (const p of paths) state.selected.delete(p);
    closeSheet();
    toast(`Deleted ${r.deleted.length === 1 ? base(r.deleted[0].path) : `${r.deleted.length} files`} (${kb(bytes)}).`);
    await load();
  } catch (e) { state.deleteError = e.message; renderSheet(); }
  finally { state.busy = false; }
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 5000);
}

/* Select mode: pick many files, then act on them together. */
function renderSelbar() {
  const bar = $('#selbar');
  if (!state.selecting) { bar.hidden = true; return; }
  const picked = state.data.assets.filter(a => state.selected.has(a.path));
  const shown = state.shown || [];
  bar.hidden = false;
  bar.innerHTML = `<span><strong>${picked.length}</strong> selected${picked.length ? ` · ${kb(picked.reduce((s, a) => s + a.bytes, 0))}` : ''}</span>
    <button class="btn btn--small btn--ghost" type="button" data-act="select-shown">Select all ${shown.length} shown</button>
    ${picked.length ? `<button class="btn btn--small btn--ghost" type="button" data-act="select-clear">Clear</button>
      <button class="btn btn--small btn--danger" type="button" data-act="delete-selected">Delete permanently…</button>` : ''}
    <button class="btn btn--small" type="button" data-act="select-done">Done</button>`;
}

function openPanel(which) {
  state.panel = which; state.open = '__panel';
  $('#panel').hidden = false; document.body.style.overflow = 'hidden';
  renderSheet();
}

function renderPages() {
  const d = state.data;
  const status = new Map(d.crawled.map(c => [c.key + '|' + c.viewport, c]));
  const vps = Object.keys(d.viewports);
  $('#sheet').innerHTML = `<div class="sheet__head"><div><h2>Pages the studio shoots</h2>
      <p class="muted">It opens each page at ${vps.map(v => `${d.viewports[v].label} ${d.viewports[v].width}×${d.viewports[v].height}`).join(' and ')} in a hidden browser, finds every file the page draws, and keeps a screenshot. The app on ${esc('localhost:5173')} has to be running.</p></div>
      <button class="btn btn--ghost sheet__close" type="button" data-close>Close</button></div>
    <div class="notice notice--info">Founder pages need a signed-in Founder. The studio makes two local test Founders once, with the same dev-only <code>/draft/reference</code> link used to walk the flow, and reuses them. Admin pages use your own sign-in in the studio's browser.</div>
    <div class="actions">
      <button class="btn" type="button" data-act="shoot-all">Shoot every page</button>
      <button class="btn btn--ghost" type="button" data-act="shoot-missing">Shoot pages not shot yet</button>
      <button class="btn btn--ghost" type="button" data-act="signin">Sign in for Admin pages</button>
      <button class="btn btn--quiet" type="button" data-act="fresh">Make new test Founders and shoot again</button>
    </div>
    <div class="section"><h3>Add a page</h3>
      <p class="muted small">Paste an address from the local app. It is shot right away and kept in the list.</p>
      <form class="form-row" id="add-page">
        <input name="address" placeholder="http://localhost:5173/…" required>
        <select name="session"><option value="">No sign-in</option><option value="campaign">As the test Founder</option><option value="profile">With my Admin sign-in</option></select>
        <button class="btn btn--small" type="submit">Add and shoot</button>
      </form>
    </div>
    <div class="section pages-list">${d.pages.map(g => `<details ${g.mine ? 'open' : ''}><summary>${esc(g.label)} <span class="muted small">· ${g.pages.length} page${g.pages.length > 1 ? 's' : ''}</span></summary>
      <ul>${g.pages.map(p => {
        const st = vps.map(v => status.get(p.key + '|' + v)).filter(Boolean);
        const moved = st.find(s => s.redirected);
        const err = st.find(s => s.error)?.error || (moved ? `Opened ${shortPath(moved.redirected)} instead: this page needs earlier steps the test Founder has not done.` : null);
        const hits = Math.max(0, ...st.map(s => s.hits));
        return `<li><span><strong>${esc(p.label)}</strong> <span class="muted small mono">${esc(p.path)}</span><br>
          <span class="small ${err ? '' : 'muted'}">${err ? esc(err) : st.length ? `${hits} files · shot ${esc(new Date(st[0].at).toLocaleString())}` : 'Not shot yet'}</span></span>
          <button class="btn btn--small btn--ghost" type="button" data-act="reshoot" data-page="${esc(p.key)}">Shoot</button></li>`;
      }).join('')}</ul></details>`).join('')}</div>`;
  $('#add-page').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    try { await post('/api/pages', { address: f.get('address'), session: f.get('session') }); e.target.reset(); await load(); }
    catch (err) { alert(err.message); }
  });
}

function renderHistory() {
  const h = state.data.history;
  const earned = h.filter(x => !x.undone && x.action !== 'split').reduce((s, x) => s + Math.max(0, x.before - x.after), 0);
  $('#sheet').innerHTML = `<div class="sheet__head"><div><h2>Changes</h2>
      <p class="muted">Every file replaced here. The old file is kept in <code>tools/asset-studio/data/backups</code> until you delete that folder.${earned ? ` Saved so far: <strong>${kb(earned)}</strong>.` : ''}</p></div>
      <button class="btn btn--ghost sheet__close" type="button" data-close>Close</button></div>
    ${h.length ? `<ul class="hist">${h.map(histRow).join('')}</ul>` : '<p class="muted">Nothing replaced yet.</p>'}`;
}

/* ── Events ───────────────────────────────────────────────────────────── */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-close],[data-filter],[data-path],[data-tab],[data-act],#shoot,#open-pages,#open-history,#rescan,#select,#group-versions,[data-open]');
  if (!t) return;
  if (t.matches('[data-close]')) return closeSheet();
  if (t.id === 'rescan') { t.disabled = true; t.textContent = 'Reading…'; try { await load(true); } finally { t.disabled = false; t.textContent = 'Rescan'; } return; }
  if (t.id === 'shoot') { await post('/api/crawl', { reason: '' }); return; }
  if (t.dataset.open) return openAsset(t.dataset.open);
  if (t.id === 'group-versions') { state.groupVersions = !state.groupVersions; return render(); }
  if (t.id === 'select') { state.selecting = !state.selecting; if (!state.selecting) state.selected.clear(); return render(); }
  if (t.id === 'open-pages') return openPanel('pages');
  if (t.id === 'open-history') return openPanel('history');
  if (t.dataset.filter) { state.filter = t.dataset.filter; return render(); }
  if (t.dataset.path && t.classList.contains('card')) {
    if (state.selecting && t.dataset.family) {
      const f = (state.data.families || []).find(x => x.id === t.dataset.family);
      const members = f ? f.members.filter(p => (state.shown || []).some(a => a.path === p)) : [];
      const all = members.every(p => state.selected.has(p));
      for (const p of members) all ? state.selected.delete(p) : state.selected.add(p);
      return render();
    }
    if (!state.selecting) return openAsset(t.dataset.path);
    if (state.selected.has(t.dataset.path)) state.selected.delete(t.dataset.path); else state.selected.add(t.dataset.path);
    return render();
  }
  if (t.dataset.tab) { state.openTab = t.dataset.tab; return renderSheet(); }
  const a = state.data?.assets.find(x => x.path === state.open);
  switch (t.dataset.act) {
    case 'zoom': state.zoom = !state.zoom; return renderSheet();
    case 'shrink': return shrinkAsset(a, t.dataset.width === 'field' ? +($('#shrink-width')?.value || 0) || null : null);
    case 'commit': return commitStaged(a);
    case 'split': return splitStaged(a);
    case 'split-screens': return splitStaged(a);
    case 'reshoot-asset': {
      const pages = [...new Set((state.data.shots[a.path] || []).map(s => s.page))];
      await post('/api/crawl', { only: pages, reason: 'screens of ' + base(a.path) });
      state.plan = null;
      return renderSheet();
    }
    case 'discard': await post('/api/discard', { id: state.staged?.id }).catch(() => {}); state.staged = null; state.where = null; state.picks = null; state.screenPicks = null; state.plan = null; state.newName = null; return renderSheet();
    case 'undo': return undoEntry(t.dataset.id);
    case 'reshoot': await post('/api/crawl', { only: [t.dataset.page], reason: 'one page' }); return;
    case 'shoot-all': await post('/api/crawl', {}); return;
    case 'shoot-missing': await post('/api/crawl', { missing: true }); return;
    case 'fresh': await post('/api/crawl', { fresh: true, reason: 'with new test Founders' }); return;
    case 'stop': await post('/api/crawl/stop'); return;
    case 'copy-png': return copyPng(a, t);
    case 'delete-one': return openDelete([a.path]);
    case 'delete-confirm': return confirmDelete();
    case 'delete-selected': return openDelete([...state.selected]);
    case 'select-shown': for (const x of state.shown || []) state.selected.add(x.path); return render();
    case 'select-clear': state.selected.clear(); return render();
    case 'select-done': state.selecting = false; state.selected.clear(); return render();
    case 'signin':
      try { await post('/api/signin-window'); alert('A browser window opened. Sign in to Admin there, then close the window and press "Shoot every page".'); }
      catch (err) { alert(err.message); }
      return;
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'where') {
    state.where = t.value; state.newName = null;
    const a = state.data.assets.find(x => x.path === state.open);
    if (t.value === 'screens' && a && state.screenPicks?.size) replan(a);
    return renderSheet();
  }
  if (t.dataset.screen) {
    if (!state.screenPicks) state.screenPicks = new Set();
    if (t.checked) state.screenPicks.add(t.dataset.screen); else state.screenPicks.delete(t.dataset.screen);
    const a = state.data.assets.find(x => x.path === state.open);
    state.plan = null;
    if (a && state.screenPicks.size) replan(a);
    return renderSheet();
  }
  if (t.dataset.pick) {
    if (!state.picks) state.picks = new Set();
    if (t.checked) state.picks.add(t.dataset.pick); else state.picks.delete(t.dataset.pick);
    return renderSheet();
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'new-name') return;
  state.newName = e.target.value;
  const a = state.data.assets.find(x => x.path === state.open);
  if (a && state.where === 'screens' && state.screenPicks?.size) { clearTimeout(planTimer); planTimer = setTimeout(() => replan(a), 400); }
});

document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#panel').hidden) closeSheet(); });
$('#q').addEventListener('input', e => { state.q = e.target.value.trim(); render(); });
$('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });

// Drop a file straight onto a card to start replacing it.
document.addEventListener('dragover', e => {
  const c = e.target.closest?.('.card');
  document.querySelectorAll('.card.is-drop').forEach(x => x !== c && x.classList.remove('is-drop'));
  if (c) { e.preventDefault(); c.classList.add('is-drop'); }
});
document.addEventListener('drop', e => {
  const c = e.target.closest?.('.card');
  document.querySelectorAll('.card.is-drop').forEach(x => x.classList.remove('is-drop'));
  if (!c) return;
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  const a = state.data.assets.find(x => x.path === c.dataset.path);
  if (f && a) { openAsset(a.path); stageFile(a, f); }
});

load().then(poll).catch(e => { $('#sub').textContent = 'Could not read the repo: ' + e.message; });
