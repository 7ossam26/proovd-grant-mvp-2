/* Clipzy content overrides.
   1) On every load, applies edits saved by editor.html (text, text color,
      section / button color, logo, product shots) from this browser's storage.
   2) When the editor frames the page, it adds direct, on-page editing:
      click text and type, click a product shot or the logo to replace it, click
      a button or empty space to recolor it. A small toolbar sits next to the
      selection, in the opposite of the page's colors (near-black on a light page,
      white on a dark one). Nothing else on the page can be changed. */
(() => {
 'use strict';
 const KEY = window.ProovdCampaignScope.key('content');
 const IMAGES = '#product img, #workflow .workflow-portrait img';
 const LOGO = '#campaign-logo';
 const SKIP = '#hero-media, .cz-edit-ui, script, style, svg, [aria-hidden="true"]';
 /* Phones (2026-11-26): what is tapped is selected, and the editor's sheet edits it (editor.js, proovd-editor.css).
    No typing straight into the page, no file picker on the first tap, and no toolbar beside the selection. */
 const phoneSheet = () => matchMedia('(max-width:680px)').matches;
 const NAMES = { hero: 'Hero', product: 'Product shots', 'feature-suggestions': 'Feature ideas', story: 'Story', love: 'Reviews', rewards: 'Pricing', maker: 'Founder interview', updates: 'Updates', workflow: 'How it works', questions: 'Questions', closing: 'Closing' };

 /* ================================================================ storage
    Admin's page editor (host=admin, 2026-11-16) edits the campaign itself: what it changes saves to the campaign,
    never to this browser, and copy that is a field of the campaign (data-field) saves to that field. Everywhere
    else, the design Admin saved (content.design) sits under this browser's own edits. */
 const ADMIN = new URLSearchParams(location.search).get('host') === 'admin';
 const read = () => { if (ADMIN) return { v: 1, items: {} }; try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.items ? v : { v: 1, items: {} }; } catch { return { v: 1, items: {} }; } };
 let data = read();
 let base = {}, designLoaded = false, designTimer = 0;
 const sendDesign = () => {
  clearTimeout(designTimer); designTimer = 0;
  if (!designLoaded) return;                                   // never save over a design that has not arrived yet
  try { window.parent.postMessage({ type: 'clipzy:edit:design', items: data.items }, location.origin); } catch {}
 };
 const write = () => {
  if (ADMIN) { clearTimeout(designTimer); designTimer = setTimeout(sendDesign, 500); return true; }
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
 };
 const designOf = content => { const items = content && content.design && content.design.items; return items && typeof items === 'object' ? items : {}; };
 const effectiveItems = () => {
  if (ADMIN || !Object.keys(base).length) return data.items;
  const out = { ...base };
  for (const [path, item] of Object.entries(data.items)) out[path] = { ...(base[path] || {}), ...item };
  return out;
 };

 /* ================================================================ paths */
 const elementChildren = el => [...el.children].filter(c => !c.classList.contains('cz-edit-ui'));
 function pathOf(el) {
  const idx = [];
  let n = el;
  while (n && n !== document.body && !n.id) {
   const p = n.parentElement; if (!p) return null;
   idx.unshift(elementChildren(p).indexOf(n)); n = p;
  }
  return (n && n.id ? n.id : 'body') + '|' + idx.join('.');
 }
 /* only the rendered page counts: the hidden <x-dc> template keeps copies of every id until React swaps it out */
 const live = () => { const p = document.getElementById('campaign-page'); return !!p && !p.closest('x-dc'); };
 function byId(id) { for (const n of document.querySelectorAll('#' + CSS.escape(id))) if (!n.closest('x-dc')) return n; return null; }
 function resolve(path) {
  if (!path) return null;
  const [id, rest] = path.split('|');
  let n = id === 'body' ? document.body : byId(id);
  if (!n) return null;
  if (rest) for (const i of rest.split('.')) { n = elementChildren(n)[+i]; if (!n) return null; }
  return n;
 }
 const textNodes = el => {
  const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) out.push(w.currentNode);
  return out;
 };

 /* ================================================================ apply */
 const originals = new WeakMap();
 const keep = (el, name, value) => { const o = originals.get(el) || {}; if (!(name in o)) { o[name] = value; originals.set(el, o); } };
 function applyTextLayout(el, suppress) {
  const breaks = [...el.querySelectorAll('br, .motion-line')];
  keep(el, 'textLayout', breaks.map(node => [node, node.style.getPropertyValue('display'), node.style.getPropertyPriority('display')]));
  const original = originals.get(el).textLayout;
  for (const [node, display, priority] of original) {
   if (suppress) node.style.setProperty('display', node.tagName === 'BR' ? 'none' : 'inline', 'important');
   else if (display) node.style.setProperty('display', display, priority);
   else node.style.removeProperty('display');
  }
 }
 let editingEl = null;                      // text someone is typing into right now: saved text never overwrites it
 function applyItem(el, item) {
  if (item.text) {
   applyTextLayout(el, item.suppressBreaks === true);
   const nodes = textNodes(el);
   if (nodes.length === item.text.length) {
    keep(el, 'text', nodes.map(n => n.data));
    nodes.forEach((n, i) => { if (n.data !== item.text[i]) n.data = item.text[i]; });
   }
  }
  if (item.color && el.style.getPropertyValue('color') !== item.color) el.style.setProperty('color', item.color, 'important');
  if (item.fill && el.style.getPropertyValue('background-color') !== item.fill) {
   el.style.setProperty('background-color', item.fill, 'important');
   el.style.setProperty('background-image', 'none', 'important');
  }
  if (item.src && el.tagName === 'IMG' && el.getAttribute('src') !== item.src) {
   keep(el, 'src', el.getAttribute('src'));
   el.removeAttribute('srcset'); el.setAttribute('src', item.src);
  }
  if (item.logo) {
   let img = el.querySelector('img.cz-logo');
   keep(el, 'logoSize', parseFloat(getComputedStyle(el).fontSize) || 32);
   if (!img) {
    img = document.createElement('img'); img.className = 'cz-logo'; img.alt = '';
    img.style.cssText = 'display:block;width:auto;max-width:200px;object-fit:contain';
    el.appendChild(img);
   }
   img.style.height = Math.round(originals.get(el).logoSize * 1.05) + 'px';
   if (img.getAttribute('src') !== item.logo) img.setAttribute('src', item.logo);
   el.style.setProperty('font-size', '0', 'important');
   el.style.setProperty('line-height', '0', 'important');
  }
 }
 function clearItem(el, item, prop) {
  const o = originals.get(el) || {};
  if ((!prop || prop === 'text') && item.text && o.text) { applyTextLayout(el, false); const nodes = textNodes(el); if (nodes.length === o.text.length) nodes.forEach((n, i) => { n.data = o.text[i]; }); }
  if (!prop || prop === 'color') el.style.removeProperty('color');
  if (!prop || prop === 'fill') { el.style.removeProperty('background-color'); el.style.removeProperty('background-image'); }
  if ((!prop || prop === 'src') && o.src) el.setAttribute('src', o.src);
  if (!prop || prop === 'logo') { el.querySelector('img.cz-logo')?.remove(); el.style.removeProperty('font-size'); el.style.removeProperty('line-height'); }
 }
 let applying = false;
 function applyAll() {
  if (!live()) return;
  applying = true;
  try {
   for (const [path, item] of Object.entries(effectiveItems())) {
    const el = resolve(path); if (!el) continue;
    try { applyItem(el, (el === editingEl || fromData(el)) && item.text ? { ...item, text: null } : item); } catch (err) { console.warn('Clipzy edit skipped', path, err); }
   }
  } finally { applying = false; }
 }
 /* lets scripts that rebuild text (like the split headline in How it works) start from the edited words */
 window.ClipzyContent = { textFor(el) { if (!live()) return null; const item = effectiveItems()[pathOf(el)]; return item && item.text ? item.text.join('').trim() : null; } };
 let queued = false;
 const schedule = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; applyAll(); edit.refresh?.(); }); };
 /* the campaign's saved design: under this browser's edits, or — in Admin's editor — the thing being edited */
 if (window.ProovdPageContent) {
  if (!ADMIN) base = designOf(window.ProovdPageContent.get());
  window.ProovdPageContent.subscribe(content => {
   if (ADMIN) {
    if (designLoaded || !content) return;
    designLoaded = true; data = { v: 1, items: JSON.parse(JSON.stringify(designOf(content))) };
   } else base = designOf(content);
   schedule();
  });
 }
 new MutationObserver(() => { if (!applying) schedule(); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
 addEventListener('storage', e => { if (e.key === KEY) { data = read(); schedule(); } });
 document.addEventListener('DOMContentLoaded', schedule);

 /* ================================================================ on-page editing (only inside the editor) */
 const edit = {};
 if (window.parent === window) return;
 const parentOk = e => e.source === window.parent && e.origin === location.origin;
 const post = msg => window.parent.postMessage(msg, location.origin);
 let enabled = false, waiting = false, enableRequested = false, host = null, ui = null;
 let hover = null, sel = null, editing = null, flash = null, pendingPick = null, popFor = null, tbKey = '', rehover = 0;
 let history = [], future = [], liveToken = null;

 /* ---------- what can be edited */
 const BUTTONISH = 'button,[role="button"],a.campaign-primary,.plan-preorder,.mailbox-discord-button';
 const hasDirectText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim());
 const shown = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden'; };
 const skipped = el => !!el.closest(SKIP) && !el.closest(LOGO);
 const hasFill = el => { const cs = getComputedStyle(el); return !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) || cs.backgroundImage !== 'none'; };
 const isSectionEl = el => /^(SECTION|HEADER|FOOTER)$/.test(el.tagName);
 const isButton = el => el.matches(BUTTONISH) || (el.tagName === 'A' && hasFill(el) && el.getBoundingClientRect().height >= 28);
 function isFillable(el) {
  if (skipped(el) || el.closest(LOGO)) return false;
  if (isSectionEl(el) || isButton(el)) return true;
  const r = el.getBoundingClientRect();
  return hasFill(el) && r.width >= 80 && r.height >= 40 && getComputedStyle(el).display !== 'inline';
 }
 const isText = el => !skipped(el) && !el.closest(LOGO) && hasDirectText(el) && shown(el);
 const isImage = el => el.tagName === 'IMG' && el.matches(IMAGES);
 /* Admin (2026-11-16): copy that is a field of the campaign, and the campaign's data with no field of its own */
 const fieldOf = el => (ADMIN && el && el.closest ? el.closest('[data-field]') : null);
 const boundOf = el => (ADMIN && el && el.closest ? el.closest('[data-bound]') : null);
 /* words that come from the campaign's data for everyone (2026-11-17: the update inbox, written in Admin's Updates editor) */
 const fromData = el => (el && el.closest ? el.closest('[data-text-source="campaign"]') : null);
 const inlineOk = el => !el.closest('button, summary, select, label, [role="button"]');
 const sectionOf = el => el.closest('#campaign-page section[id], #campaign-page > header, #campaign-page > footer');
 const sectionName = s => s ? (NAMES[s.id] || (s.tagName === 'HEADER' ? 'Header' : s.tagName === 'FOOTER' ? 'Footer' : 'Section')) : 'Page';
 const textIn = el => (isText(el) ? el : [...el.querySelectorAll('*')].find(isText)) || null;
 const buttonOf = el => { const b = el.closest(BUTTONISH); if (b && !skipped(b)) return b; const a = el.closest('a'); return a && !skipped(a) && isButton(a) ? a : null; };
 function backgroundOf(el) { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (isFillable(n) && !isButton(n)) return n; return null; }
 /* a heading or paragraph made only of words (spans, bold, links) is edited as one piece, even when it's split into lines */
 const TEXTBLOCK = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,dt,dd,summary,label,caption,th,td';
 const PHRASING = new Set(['SPAN', 'B', 'STRONG', 'EM', 'I', 'A', 'BR', 'SMALL', 'SUP', 'SUB', 'MARK', 'ABBR', 'CODE', 'TIME', 'S', 'U', 'Q', 'WBR']);
 const wholeBlock = b => !!b && !skipped(b) && !b.closest(LOGO) && !!b.textContent.trim() && shown(b)
  && [...b.querySelectorAll('*')].every(x => PHRASING.has(x.tagName) && !(x.tagName === 'A' && isButton(x)) && !x.matches(BUTTONISH));
 function textTarget(el) {
  const block = el.closest(TEXTBLOCK);
  if (wholeBlock(block)) return block;
  let text = null;
  for (let n = el, d = 0; n && d < 4 && n !== document.body; n = n.parentElement, d++) if (isText(n)) { text = n; break; }
  /* otherwise the whole line, not just the bold word inside it */
  while (text && getComputedStyle(text).display === 'inline' && text.parentElement && isText(text.parentElement)) text = text.parentElement;
  return text;
 }
 /* Set in the editor's panel rather than on the page (2026-11-16): the feature list's check marks, and — for Admin —
    the lines the idea box types out. Clicking one opens that part of the panel (page-design.js applies them).
    For Admin the picture in "Keep the moment" is found the same way (2026-11-20), though a click on it opens no
    panel: it picks the file that replaces the picture (pickShot). */
 const SHOT = '#workflow .workflow-shot img';
 const PANEL_PARTS = '#feature-suggestions .feature-check' + (ADMIN ? ', #feature-suggestions .idea-input-wrap, ' + SHOT : '');
 const panelOf = el => { const p = el.closest(PANEL_PARTS); return p ? { el: p, group: p.matches('.feature-check') ? 'checks' : p.matches(SHOT) ? 'shot' : 'ideas' } : null; };

 /* the thing under the pointer, in plain terms */
 function hit(node) {
  const el = node && node.nodeType === 1 ? node : node?.parentElement;
  if (!el || el === document.documentElement || el === document.body || el === host) return null;
  const logo = el.closest(LOGO); if (logo) return ADMIN ? null : { kind: 'logo', el: logo };   // Admin: the logo changes by upload
  if (!ADMIN && isImage(el)) return { kind: 'image', el };
  const media = el.closest('.product-bento-media, .workflow-portrait');
  if (media && !ADMIN) { const img = media.querySelector('img'); if (img && isImage(img)) return { kind: 'image', el: img }; }
  const panel = panelOf(el); if (panel) return { kind: 'panel', el: panel.el, group: panel.group };
  if (skipped(el)) return null;
  let text = textTarget(el);
  if (text && (boundOf(text) || fromData(text))) text = null;   // Admin: the campaign's data with no field of its own
  const btn = buttonOf(text || el);
  if (btn) return { kind: 'button', el: btn, text: text && btn.contains(text) ? text : (boundOf(btn) || fromData(btn) ? null : textIn(btn)) };
  if (text) return { kind: 'text', el: text };
  for (let n = el; n && n !== document.body; n = n.parentElement) if (isFillable(n)) return { kind: isSectionEl(n) ? 'section' : 'card', el: n };
  return null;
 }
 const textElOf = t => !t ? null : t.kind === 'text' ? t.el : t.kind === 'button' ? t.text : null;
 const nameOf = t => ({ text: 'Text', button: 'Button', image: 'Product shot', logo: 'Logo', card: 'Card', section: sectionName(t.el) + ' section', panel: t.group === 'checks' ? 'Check marks' : t.group === 'shot' ? 'Picture' : 'Idea box' })[t.kind];

 /* ---------- colors */
 let probe = null, cx = null;
 const hex2 = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
 function toHex(c) {
  if (!c || !probe) return null;
  probe.style.color = ''; probe.style.color = String(c);
  if (!probe.style.color) return null;
  const v = getComputedStyle(probe).color, m = v.match(/^rgba?\(([^)]+)\)$/);
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return p.length > 3 && p[3] === 0 ? null : hex2(p[0], p[1], p[2]); }
  /* color-mix(), oklab() and friends: let the browser turn them into pixels */
  if (!cx) { const cv = document.createElement('canvas'); cv.width = cv.height = 1; cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = v; cx.fillRect(0, 0, 1, 1);
  const d = cx.getImageData(0, 0, 1, 1).data;
  return d[3] === 0 ? null : hex2(d[0], d[1], d[2]);
 }
 /* the page's own brand colors, split into colors for words and colors for surfaces */
 const PALETTES = {
  color: [['ink', 'Headings'], ['body', 'Body text'], ['muted', 'Muted text'], ['solid', 'Brand'], ['on-tint', 'Deep brand']],
  fill: [['surface', 'Page'], ['section', 'Section'], ['tint', 'Soft brand'], ['track', 'Light brand'], ['solid', 'Brand'], ['ink', 'Dark']]
 };
 const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
 const near = (a, b) => {                       // "redmean" color distance: close enough to look the same in a swatch
  const [r1, g1, b1] = rgbOf(a), [r2, g2, b2] = rgbOf(b), rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) < 16;
 };
 function palette(which) {
  const cs = getComputedStyle(document.documentElement), out = [];
  const add = (v, n) => { v = toHex(v); if (v && !out.some(([o]) => near(o, v))) out.push([v, n]); };
  PALETTES[which].forEach(([k, n]) => add(cs.getPropertyValue('--brand-' + k).trim(), n));
  add('#FFFFFF', 'White'); add('#000000', 'Black');
  return out.slice(0, 12);
 }
 /* what a surface really looks like: its own color, or whatever shows through it */
 function effectiveBg(el) {
  for (let n = el; n; n = n.parentElement) { const v = toHex(getComputedStyle(n).backgroundColor); if (v) return v; }
  return '#FFFFFF';
 }
 const pageMode = () => document.documentElement.dataset.brandMode === 'dark' ? 'dark' : 'light';
 function setInk() {
  if (!host) return;
  const dark = pageMode() === 'dark';
  host.style.setProperty('--ink', '#013f17');
  host.style.setProperty('--on', '#fafafa');
  post({ type: 'clipzy:edit:mode', mode: pageMode() });
 }

 /* ---------- describe a selection for the editor's side panel */
 function describe(t) {
  if (!t || !t.el.isConnected) return null;
  const el = t.el, key = pathOf(el), item = data.items[key] || {};
  const tEl = textElOf(t), tKey = tEl ? pathOf(tEl) : null, tItem = tKey ? data.items[tKey] || {} : {};
  const bgEl = (t.kind === 'text' || t.kind === 'button') ? backgroundOf(el) : null;
  const fillable = t.kind === 'button' || t.kind === 'section' || t.kind === 'card';
  return {
   kind: t.kind, name: nameOf(t), key, section: sectionName(sectionOf(el)),
   textKey: tKey, text: tEl ? (fieldOf(tEl) ? (tEl.dataset.empty === 'true' ? '' : plainOf(tEl)) : shownText(tEl)) : '',
   inline: t.kind === 'text' && !!tEl && inlineOk(tEl),
   color: tEl ? toHex(getComputedStyle(tEl).color) : null,
   hasFill: fillable, fill: fillable ? effectiveBg(el) : null,
   fillLabel: t.kind === 'button' ? 'Button color' : 'Background',
   src: t.kind === 'image' ? item.src || el.currentSrc || el.src : null,
   logo: t.kind === 'logo' ? item.logo || null : null, logoText: t.kind === 'logo' ? el.textContent.trim() : null,
   edited: { text: !!tItem.text, color: !!tItem.color, fill: !!item.fill, src: !!item.src, logo: !!item.logo },
   bg: bgEl ? { key: pathOf(bgEl), name: (isSectionEl(bgEl) ? sectionName(bgEl) : 'Card') + ' background', fill: effectiveBg(bgEl) } : null,
   swatches: { color: palette('color'), fill: palette('fill') }
  };
 }
 const anyEdit = d => !!d && Object.values(d.edited).some(Boolean);

 /* ---------- history: whole snapshots, typing and color drags coalesce into one step */
 const snapshot = () => (ADMIN ? JSON.stringify({ items: data.items, fields: fieldState }) : JSON.stringify(data.items));
 function remember(token) {
  if (token && token === liveToken) return;
  liveToken = token || null;
  history.push(snapshot()); if (history.length > 100) history.shift(); future = [];
 }
 function restore(json) {
  const parsed = JSON.parse(json);
  const items = ADMIN ? (parsed && parsed.items) || {} : parsed;
  const before = data.items; data.items = items;
  for (const [path, item] of Object.entries(before)) { const el = resolve(path); if (el) clearItem(el, item); }
  applyAll();
  if (ADMIN && parsed && parsed.fields) {                       // a field comes back by being saved again
   for (const key of new Set([...Object.keys(parsed.fields), ...Object.keys(fieldState)])) {
    const want = key in parsed.fields ? parsed.fields[key] : fieldStart[key];
    if (want !== undefined && want !== (key in fieldState ? fieldState[key] : fieldStart[key])) sendField(key, want);
   }
  }
  changed(JSON.stringify(before) !== JSON.stringify(data.items));
 }
 function sections() {
  const counts = {};
  for (const path of Object.keys(data.items)) { const el = resolve(path); const s = el && sectionOf(el); if (s) { const k = pathOf(s); counts[k] = (counts[k] || 0) + 1; } }
  return [...document.querySelectorAll('#campaign-page > header, #campaign-page section[id], #campaign-page > footer')]
   .filter(s => !s.closest('#hero-media') && shown(s))
   .map(s => ({ key: pathOf(s), name: sectionName(s), edits: counts[pathOf(s)] || 0 }));
 }
 function changed(persist = true) {
  const ok = persist ? write() : true;
  post({ type: 'clipzy:edit:saved', ok, count: Object.keys(data.items).length, canUndo: history.length > 0, canRedo: future.length > 0, sections: sections() });
  if (sel && !sel.el.isConnected) sel = null;
  renderToolbar(); post({ type: 'clipzy:edit:select', item: describe(sel) });
 }

 /* ---------- property changes */
 /* Text is read as runs of words plus line breaks (<br>). A line break is kept as U+2028 internally, shown
    as a new line in the panel, and never added or removed: the page's structure stays exactly as it was. */
 const BR = '\u2028';
 function segsOf(el) {
  const out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: n => n.nodeType === 3 || n.tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP });
  while (w.nextNode()) { if (w.currentNode.tagName === 'BR' && w.currentNode.style.display === 'none') continue; out.push(w.currentNode.nodeType === 3 ? { t: w.currentNode.data } : { br: true }); }
  return out;
 }
 const joinSegs = segs => segs.map(s => s.br ? BR : s.t).join('');
 const tidy = s => s.replace(/[^\S\u2028]+/g, ' ').replace(/ ?\u2028 ?/g, BR).replace(/^[\s\u2028]+|[\s\u2028]+$/g, '');
 const shownText = el => tidy(joinSegs(segsOf(el))).split(BR).join('\n');
 function mapText(segs, next) {
  /* keep every original text run (so bold bits and links keep their styling) and put the change where it happened */
  const strs = segs.map(s => s.br ? BR : s.t), old = strs.join('');
  let p = 0; while (p < old.length && p < next.length && old[p] === next[p]) p++;
  let s = 0; while (s < old.length - p && s < next.length - p && old[old.length - 1 - s] === next[next.length - 1 - s]) s++;
  const cutEnd = old.length - s, ins = next.slice(p, next.length - s).split(BR).join(' ');
  let pos = 0, done = false;
  const out = [], starts = [];
  segs.forEach((seg, i) => {
   const str = strs[i], start = pos, end = pos + str.length; pos = end;
   if (seg.br) return;
   const before = str.slice(0, Math.max(0, Math.min(str.length, p - start)));
   const after = str.slice(Math.max(0, Math.min(str.length, cutEnd - start)));
   let mid = '';
   if (!done && p >= start && p <= end) { mid = ins; done = true; }
   out.push(before + mid + after); starts.push(start);
  });
  if (!done && out.length) {                       // the change starts at a line break: it belongs to the next line
   const idx = starts.findIndex(st => st >= p);
   if (idx >= 0) out[idx] = ins + out[idx]; else out[out.length - 1] += ins;
  }
  return out;
 }
 function setText(path, value, live) {
  const el = resolve(path); if (!el) return;
  const field = fieldOf(el);
  if (field) {
   let text = String(value).replace(/\r/g, '').split(BR).join('\n').replace(/\u00a0/g, ' ');
   if (!preLine(el)) text = text.replace(/\s*\n\s*/g, ' ');
   text = text.trim();
   if (!(field.dataset.field in fieldStart)) fieldStart[field.dataset.field] = fieldValue(field);
   const full = field.dataset.fieldList === 'true' ? fieldValue(field, el, text) : text;
   if (live) previewText(el, text);
   fieldChange(field, full, live);
   return;
  }
  const segs = segsOf(el), old = joinSegs(segs), runs = segs.filter(x => !x.br).map(x => x.t);
  const lead = old.match(/^[^\S\u2028]*/)[0], tail = old.match(/[^\S\u2028]*$/)[0];
  const next = lead + tidy(String(value).replace(/\r/g, '').split('\n').join(BR).replace(/\u00a0/g, runs.join('').includes('\u00a0') ? '\u00a0' : ' ')) + tail;
  if (next === old) return;
  const suppressBreaks = !/[\n\r\u2028]/.test(String(value));
  const replacesLines = suppressBreaks && el.querySelector('br, .motion-line');
  const texts = replacesLines ? runs.map((_, index) => index === 0 ? next : '') : mapText(segs, next);
  if (texts.length !== runs.length || texts.every((t, i) => t === runs[i])) return;
  keep(el, 'text', runs);
  remember(live ? path + '/text' : null);
  const item = data.items[path] || (data.items[path] = {});
  item.text = texts; item.suppressBreaks = suppressBreaks; applyItem(el, item); changed();
 }
 function setProp(path, prop, value, live) {
  if (prop === 'text') return value == null ? resetText(path) : setText(path, value, live);
  const el = resolve(path); if (!el) return;
  remember(live ? path + '/' + prop : null);
  const item = data.items[path] || (data.items[path] = {});
  if (value == null) { clearItem(el, item, prop); delete item[prop]; if (!Object.keys(item).length) delete data.items[path]; }
  else { item[prop] = value; applyItem(el, item); }
  changed();
 }
 function resetText(path) {
  const el = resolve(path), item = data.items[path];
  if (!el || !item || !item.text) return;
  remember(); clearItem(el, item, 'text'); delete item.text; delete item.suppressBreaks; if (!Object.keys(item).length) delete data.items[path]; changed();
 }
 function resetSelection() {
  if (!sel) return;
  if (editing) commitInline(true);
  remember();
  const keys = new Set([pathOf(sel.el), textElOf(sel) && pathOf(textElOf(sel))].filter(Boolean));
  keys.forEach(k => { const el = resolve(k), item = data.items[k]; if (el && item) { clearItem(el, item); delete data.items[k]; } });
  changed();
 }

 /* ---------- Admin: a field of the campaign changes (2026-11-16)
    The page shows the change at once; the host saves it to the campaign when the change is finished (Enter, or
    leaving the box), and the saved content that follows replaces what is shown either way. */
 const preLine = el => /pre/.test(getComputedStyle(el).whiteSpace);
 const plainOf = el => (preLine(el) ? el.innerText.replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim() : shownText(el).split('\n').join(' '));
 /** The whole field's value, with the edited part — a plan's perk, or the field itself — as typed. */
 function fieldValue(field, edited, typed) {
  if (field.dataset.fieldList === 'true') {
   const item = edited && edited.closest ? edited.closest('li') : null;
   return [...field.querySelectorAll('li')].map(li => (li === item && typed != null ? typed : plainOf(li)).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  }
  if (typed != null) return typed;
  return field.dataset.empty === 'true' ? '' : plainOf(field);
 }
 const fieldState = {}, fieldStart = {};
 let pendingField = null;
 function sendField(key, value) {
  fieldState[key] = value;
  try { window.ProovdPageContent?.patchField?.(key, value); } catch {}
  post({ type: 'clipzy:edit:field', key, value });
 }
 function fieldChange(field, value, live) {
  const key = field.dataset.field; if (!key) return;
  if (!(key in fieldStart)) fieldStart[key] = fieldValue(field);
  if (live) { pendingField = { field, value }; return; }
  pendingField = null;
  if (value === (key in fieldState ? fieldState[key] : fieldStart[key])) { renderToolbar(); return; }
  remember();
  sendField(key, value);
  changed(false);
 }
 function finishField() { const p = pendingField; pendingField = null; if (p) fieldChange(p.field, p.value, false); }
 function previewText(el, text) { const nodes = textNodes(el); nodes.forEach((n, i) => { n.data = i === 0 ? text : ''; }); }

 /* ---------- typing straight into the page
    (contenteditable="true", not plaintext-only: plain-text mode forces white-space:pre-wrap, which pulls
    headings that are split into lines apart. Formatting, line breaks and rich pastes are blocked instead.) */
 const snapTree = el => { const rec = []; const walk = n => { rec.push([n, [...n.childNodes]]); n.childNodes.forEach(c => { if (c.nodeType === 1) walk(c); }); }; walk(el); return rec; };
 const restoreTree = rec => rec.forEach(([n, kids]) => { if (kids.length !== n.childNodes.length || kids.some((k, i) => n.childNodes[i] !== k)) n.replaceChildren(...kids); });
 function caretAt(el, x, y) {
  let r = null;
  if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y);
  else if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); if (c) { r = document.createRange(); r.setStart(c.offsetNode, c.offset); } }
  const s = getSelection(); s.removeAllRanges();
  if (r && el.contains(r.startContainer)) { r.collapse(true); s.addRange(r); }
  else { const all = document.createRange(); all.selectNodeContents(el); all.collapse(false); s.addRange(all); }
 }
 function startInline(el, x, y) {
  const nodes = textNodes(el);
  const field = fieldOf(el);
  if (field && !(field.dataset.field in fieldStart)) fieldStart[field.dataset.field] = fieldValue(field);
  const placeholder = field && el.dataset.empty === 'true' ? plainOf(el) : null;
  editing = { el, path: pathOf(el), nodes, before: nodes.map(n => n.data), tree: snapTree(el), shown: shownText(el),
   fieldShown: field ? (placeholder !== null ? placeholder : plainOf(el)) : null };
  editingEl = el;
  el.setAttribute('contenteditable', 'true');
  el.setAttribute('spellcheck', 'true');
  el.focus({ preventScroll: true });
  caretAt(el, x, y);
  if (placeholder !== null) {                                  // a placeholder is replaced as you type, not added to
   const all = document.createRange(); all.selectNodeContents(el);
   const range = getSelection(); range.removeAllRanges(); range.addRange(all);
  }
 }
 function commitInline(cancel) {
  const ed = editing; if (!ed) return;
  editing = null; editingEl = null;
  let typed = joinSegs(segsOf(ed.el));
  if (!ed.before.join('').includes('\u00a0')) typed = typed.replace(/\u00a0/g, ' ');   // the browser keeps typed spaces visible with no-break spaces
  const field = fieldOf(ed.el);
  const fieldTyped = field && !cancel ? plainOf(ed.el) : null;     // read before the page's own text is put back
  ed.el.removeAttribute('contenteditable'); ed.el.removeAttribute('spellcheck');
  restoreTree(ed.tree);                                       // put back the exact original nodes (React keeps pointing at them)
  ed.nodes.forEach((n, i) => { n.data = ed.before[i]; });
  getSelection().removeAllRanges();
  const now = tidy(typed).split(BR).join('\n');
  if (field) {
   if (fieldTyped !== null && fieldTyped !== ed.fieldShown) fieldChange(field, field.dataset.fieldList === 'true' ? fieldValue(field, ed.el, fieldTyped) : fieldTyped, false);
   else renderToolbar();
   return;
  }
  if (!cancel && now !== ed.shown) setText(ed.path, now);
  else renderToolbar();
 }
 let liveTimer = 0;
 addEventListener('input', e => {
  if (!editing || !editing.el.contains(e.target)) return;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => editing && post({ type: 'clipzy:edit:live', key: editing.path, text: shownText(editing.el) }), 120);
 }, true);

 /* ---------- uploads (from clicks on the page) */
 async function shrink(file, max) {
  const { imageDataUrl } = await import('/image-compression/client.js');
  return imageDataUrl(file, { maxEdge: max });
 }
 let shotPick = false, pendingShot = null;
 function pick() {
  if (!sel || (sel.kind !== 'image' && sel.kind !== 'logo')) return;
  const f = $('.file');
  f.accept = sel.kind === 'logo' ? 'image/png,image/svg+xml,image/webp,image/jpeg' : 'image/png,image/jpeg,image/webp,image/avif,image/gif';
  shotPick = false; f.value = ''; f.click();
 }
 /* Admin: the picture in "Keep the moment" (2026-11-20). It changes by upload, like every file of the campaign, so
    the file picked here is not kept in this browser: it goes to the host as it is, which uploads it to the campaign,
    and the saved content that follows shows it. Only the kinds of picture an upload takes are offered. */
 function pickShot() {
  const f = $('.file');
  f.accept = 'image/png,image/jpeg,image/webp,image/gif';
  shotPick = true; f.value = ''; f.click();
 }

 /* ---------- overlay UI (shadow DOM, so the page's styles never leak in or out) */
 const CSS_UI = `
  :host{all:initial}
  *{box-sizing:border-box;font-family:Satoshi,sans-serif;-webkit-font-smoothing:antialiased}
  .box{position:fixed;left:0;top:0;display:none;pointer-events:none;border-radius:3px}
  .hints i{position:fixed;left:0;top:0;border:1px dashed color-mix(in srgb,var(--ink) 36%,transparent);border-radius:4px;pointer-events:none}
  .hov{outline:1px solid color-mix(in srgb,var(--ink) 50%,transparent)}
  .sel,.flash{outline:2px solid var(--ink)}
  .chip{position:absolute;left:-1px;bottom:calc(100% + 6px);padding:3px 7px;border-radius:5px;background:var(--ink);color:var(--on);font-size:11px;font-weight:600;line-height:14px;white-space:nowrap}
  .chip.in{bottom:auto;top:8px;left:8px}
  .scrim{position:fixed;left:0;top:0;display:none;place-items:center;pointer-events:none;background:color-mix(in srgb,var(--ink) 28%,transparent)}
  .pill{padding:9px 16px;border-radius:999px;background:var(--ink);color:var(--on);font-size:13px;font-weight:600;line-height:16px;white-space:nowrap}
  .tb{position:fixed;left:0;top:0;display:none;align-items:center;gap:2px;max-width:calc(100vw - 16px);padding:4px;border-radius:10px;background:var(--ink);color:var(--on);pointer-events:auto;white-space:nowrap}
  .tb button{display:inline-flex;align-items:center;gap:7px;height:32px;margin:0;padding:0 10px;border:0;border-radius:7px;background:transparent;color:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer}
  .tb button:hover,.tb button[aria-expanded=true]{background:color-mix(in srgb,var(--on) 16%,transparent)}
  .tb button.solid{background:var(--on);color:var(--ink)}
  .tb button.solid:hover{background:color-mix(in srgb,var(--on) 86%,var(--ink))}
  .tb :focus-visible,.pop :focus-visible{outline:2px solid var(--on);outline-offset:1px}
  .dot{width:15px;height:15px;flex:none;border-radius:50%;border:1px solid color-mix(in srgb,var(--on) 45%,transparent)}
  .glyph{display:inline-grid;justify-items:center;gap:2px;width:15px;flex:none}
  .glyph b{font-size:13px;line-height:11px;font-weight:700}
  .glyph .dot{width:15px;height:4px;border-radius:2px}
  .sep{width:1px;height:18px;flex:none;margin:0 3px;background:color-mix(in srgb,var(--on) 24%,transparent)}
  .tb input{width:220px;min-width:0;height:32px;margin:0 2px 0 0;padding:0 10px;border:0;border-radius:7px;background:color-mix(in srgb,var(--on) 14%,transparent);color:inherit;font-size:13px;outline:none}
  .tb input:focus{background:color-mix(in srgb,var(--on) 20%,transparent)}
  input::selection{background:var(--on);color:var(--ink)}
  .tb .hint{padding:0 8px 0 6px;font-size:12px;font-weight:500;opacity:.66}
  .tb.compact input{width:150px}
  .tb.compact .lbl,.tb.compact .hint{display:none}
  .tb.compact button{padding:0 8px}
  .pop{position:fixed;left:0;top:0;display:none;width:244px;padding:12px;border-radius:12px;background:var(--ink);color:var(--on);pointer-events:auto}
  .pop p{margin:0 0 10px;font-size:12px;font-weight:600}
  .grid{display:grid;grid-template-columns:repeat(6,28px);gap:10px 12px}
  .sw{width:28px;height:28px;margin:0;padding:0;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--on) 28%,transparent);cursor:pointer}
  .sw[aria-pressed=true]{outline:2px solid var(--on);outline-offset:2px}
  .custom{display:flex;align-items:center;gap:8px;margin-top:14px}
  .custom input[type=color]{width:32px;height:32px;flex:none;margin:0;padding:0;border:0;border-radius:7px;background:none;cursor:pointer}
  .custom input.hex{flex:1;min-width:0;height:32px;padding:0 10px;border:0;border-radius:7px;background:color-mix(in srgb,var(--on) 14%,transparent);color:inherit;font:600 12px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-transform:uppercase;outline:none}
  .pop .rst{width:100%;height:32px;margin:12px 0 0;border:0;border-radius:7px;background:color-mix(in srgb,var(--on) 12%,transparent);color:inherit;font-size:12px;font-weight:600;cursor:pointer}
  .pop .rst:disabled{opacity:.4;cursor:default}
  .tb,.pop{background:#fafafa;color:#013f17;border:1px solid #a4b8ab;border-radius:14px;padding:8px}
  .tb{gap:4px}
  .tb button{height:40px;border-radius:10px;font-size:14px;padding:0 12px}
  .tb button:hover,.tb button[aria-expanded=true]{background:#e8f8ee}
  .tb button.solid,.tb button.solid:hover{background:#38e995;color:#fafafa}
  .tb :focus-visible,.pop :focus-visible{outline-color:#013f17;outline-offset:2px}
  .tb input,.custom input.hex{height:40px;border:1px solid #a4b8ab;border-radius:10px;background:#fff;font:14px/1.5 Satoshi,sans-serif;color:#013f17}
  .tb input:focus{background:#fff}
  .tb .hint{opacity:1;color:#43634e}
  .pop p{font-size:14px;padding:4px}
  .dot,.sw{border-color:#91b19d}
  .sw[aria-pressed=true]{outline-color:#013f17}
  .sep{background:#d9e4dc}
  .pop .rst{height:40px;background:#e8f8ee;border-radius:10px;font-size:14px}
  input::selection{background:#bcf5d6;color:#013f17}
  .chip{background:#013f17;color:#fff;font-size:12px;padding:5px 9px;border-radius:7px}
  .pill{background:#013f17;color:#fff}
  @media(max-width:680px){.tb button{padding:0 9px;font-size:13px}.tb input{max-width:130px}.tb .hint{display:none}}
  `;
 const $ = s => ui.querySelector(s);
 function buildUI() {
  host = document.createElement('div'); host.className = 'cz-edit-ui';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647';
  ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `<style>${CSS_UI}</style>
   <div class="hints"></div><div class="box hov"><span class="chip"></span></div><div class="box sel"></div><div class="box flash"></div>
   <div class="scrim"><span class="pill"></span></div>
   <div class="tb" role="toolbar" aria-label="Edit selection"></div>
   <div class="pop" role="dialog" aria-label="Choose a color"><p></p><div class="grid"></div>
    <div class="custom"><input type="color" aria-label="Custom color"><input class="hex" aria-label="Hex code" spellcheck="false" autocomplete="off"></div>
    <button class="rst" type="button">Reset to original</button></div>
   <input type="file" class="file" hidden><span class="probe" hidden></span>`;
  probe = $('.probe');
  document.documentElement.appendChild(host);
  /* the page never sees clicks or keys aimed at the editor's own controls */
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'keydown', 'keyup', 'keypress', 'input', 'change', 'focusin', 'focusout'].forEach(t => host.addEventListener(t, e => e.stopPropagation()));
  setInk();
  new MutationObserver(setInk).observe(document.documentElement, { attributes: true, attributeFilter: ['data-brand-mode'] });
  const style = document.createElement('style'); style.className = 'cz-edit-ui';
  style.textContent = 'html.cz-editing,html.cz-editing *{cursor:default!important}html.cz-editing[data-cz-cursor=text] *{cursor:text!important}html.cz-editing[data-cz-cursor=pointer] *{cursor:pointer!important}'
   + 'html.cz-editing [contenteditable]{cursor:text!important;outline:none!important;caret-color:#0a0a0a}html.cz-editing [contenteditable] ::selection,html.cz-editing [contenteditable]::selection{background:#0a0a0a;color:#fff}'
   + 'html.cz-editing[data-brand-mode=dark] [contenteditable]{caret-color:#fafafa}html.cz-editing[data-brand-mode=dark] [contenteditable] ::selection,html.cz-editing[data-brand-mode=dark] [contenteditable]::selection{background:#fafafa;color:#0a0a0a}'
   + 'html.cz-editing{scrollbar-width:thin;scrollbar-color:#0a0a0a59 transparent}html.cz-editing[data-brand-mode=dark]{scrollbar-color:#ffffff59 transparent}';
  document.head.appendChild(style);

  const tb = $('.tb'), pop = $('.pop');
  tb.addEventListener('click', e => {
   const b = e.target.closest('button'); if (!b) return;
   if (b.dataset.pop) { popFor === b.dataset.pop ? closePop() : openPop(b.dataset.pop); return; }
   if (b.dataset.act === 'replace') pick();
   if (b.dataset.act === 'bg') { const d = describe(sel); const bg = d?.bg && resolve(d.bg.key); if (bg) { select({ kind: isSectionEl(bg) ? 'section' : 'card', el: bg }); openPop('fill'); } }
   if (b.dataset.act === 'reset') resetSelection();
   if (b.dataset.act === 'done') select(null);
  });
  tb.addEventListener('input', e => { if (e.target.matches('input') && sel) setText(pathOf(textElOf(sel)), e.target.value, true); });
  tb.addEventListener('keydown', e => {
   if (!e.target.matches('input')) { if (e.key === 'Escape') { e.preventDefault(); popFor ? closePop() : select(null); } return; }
   if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); liveToken = null; e.target.blur(); }
  });
  tb.addEventListener('focusout', () => { liveToken = null; finishField(); });
  pop.addEventListener('click', e => {
   const sw = e.target.closest('.sw'); if (sw) { applyColor(sw.dataset.v); return; }
   if (e.target.closest('.rst')) applyColor(null);
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closePop(); } });
  const picker = pop.querySelector('input[type=color]'), hexIn = pop.querySelector('.hex');
  picker.addEventListener('input', () => { hexIn.value = picker.value.toUpperCase(); applyColor(picker.value.toUpperCase(), true); });
  picker.addEventListener('change', () => { liveToken = null; });
  const commitHex = () => { let v = hexIn.value.trim(); if (!v.startsWith('#')) v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) applyColor(v.toUpperCase()); };
  hexIn.addEventListener('change', commitHex);
  hexIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commitHex(); } });
  $('.file').addEventListener('change', async e => {
   const f = e.target.files[0];
   if (shotPick) { shotPick = false; if (f) post({ type: 'clipzy:edit:shot', file: f }); return; }
   const t = sel; if (!f || !t) return;
   try { const url = await shrink(f, t.kind === 'logo' ? 600 : 1400); setProp(pathOf(t.el), t.kind === 'logo' ? 'logo' : 'src', url); }
   catch { post({ type: 'clipzy:edit:error', message: 'That file couldn’t be read as an image.' }); }
  });
  addEventListener('resize', () => renderToolbar());
 }
 function button(label, attrs = {}, dot) {
  const b = document.createElement('button'); b.type = 'button';
  Object.entries(attrs).forEach(([k, v]) => b.setAttribute(k, v));
  if (dot === 'text') { const g = document.createElement('span'); g.className = 'glyph'; g.innerHTML = '<b>A</b><span class="dot"></span>'; b.append(g); }   // text color: an A with the color under it
  else if (dot) { const d = document.createElement('span'); d.className = 'dot'; b.append(d); }                                                  // surface color: a swatch
  const l = document.createElement('span'); if (dot) l.className = 'lbl'; l.textContent = label; b.append(l);
  if (dot) b.title = label;
  return b;
 }
 const sep = () => { const s = document.createElement('span'); s.className = 'sep'; return s; };
 function renderToolbar() {
  if (!ui) return;
  const tb = $('.tb'), d = describe(sel);
  if (!d || phoneSheet()) { tb.replaceChildren(); tbKey = ''; tb.style.display = 'none'; closePop(); return; }
  const compact = innerWidth < 640;
  const key = [d.key, d.kind, d.textKey, d.inline, d.hasFill, d.bg && d.bg.key, anyEdit(d), !!editing, compact].join('|');
  if (key !== tbKey) {
   const old = tb.querySelector('input'), focused = !!old && ui.activeElement === old;
   const caret = focused ? [old.selectionStart, old.selectionEnd] : null;
   tbKey = key; tb.replaceChildren(); tb.classList.toggle('compact', compact);
   if (d.textKey && !d.inline) {
    const inp = document.createElement('input'); inp.value = d.text; inp.setAttribute('aria-label', d.kind === 'button' ? 'Button text' : 'Text');
    tb.append(inp);
   } else if (d.kind === 'text') {
    const h = document.createElement('span'); h.className = 'hint'; h.textContent = editing ? 'Enter to finish' : 'Click the text to type'; tb.append(h);
   }
   if (d.textKey) tb.append(button('Text color', { 'data-pop': 'color' }, 'text'));
   if (d.hasFill) tb.append(button(d.fillLabel, { 'data-pop': 'fill' }, 'swatch'));
   if (d.kind === 'image') tb.append(button('Replace image', { 'data-act': 'replace' }));
   if (d.kind === 'logo') tb.append(button('Replace logo', { 'data-act': 'replace' }));
   if (d.bg && !compact) tb.append(sep(), button(d.bg.name, { 'data-act': 'bg', title: 'Select what’s behind it' }));
   tb.append(sep());
   if (anyEdit(d)) tb.append(button('Reset', { 'data-act': 'reset', title: 'Undo every change to this' }));
   const done = button('Done', { 'data-act': 'done' }); done.className = 'solid'; tb.append(done);
   if (focused) { const inp = tb.querySelector('input'); if (inp) { inp.focus(); try { inp.setSelectionRange(caret[0], caret[1]); } catch {} } }
  }
  const inp = tb.querySelector('input'); if (inp && ui.activeElement !== inp) inp.value = d.text;
  const dot = (q, v) => { const x = tb.querySelector(q); if (x) x.style.background = v || 'transparent'; };
  dot('[data-pop=color] .dot', d.color); dot('[data-pop=fill] .dot', d.fill); dot('[data-act=bg] .dot', d.bg && d.bg.fill);
  tb.querySelectorAll('[data-pop]').forEach(x => x.setAttribute('aria-expanded', String(popFor === x.dataset.pop)));
  tb.style.display = 'flex';
  if (popFor) fillPop(d);
 }
 function openPop(which) { popFor = which; $('.pop').style.display = 'block'; renderToolbar(); }
 function closePop() { if (!popFor) return; popFor = null; $('.pop').style.display = 'none'; liveToken = null; renderToolbar(); }
 function fillPop(d) {
  if (!d) return closePop();
  const current = popFor === 'color' ? d.color : d.fill;
  $('.pop p').textContent = popFor === 'color' ? 'Text color' : d.fillLabel;
  const list = d.swatches[popFor] || [], grid = $('.grid'), want = list.map(s => s[0]).join();
  if (grid.dataset.v !== want) {
   grid.dataset.v = want; grid.replaceChildren();
   list.forEach(([v, n]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.dataset.v = v; b.title = n + ' · ' + v; b.setAttribute('aria-label', n);
    b.style.background = v; grid.append(b);
   });
  }
  grid.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === current)));
  const picker = $('.custom input[type=color]'), hexIn = $('.hex');
  if (ui.activeElement !== picker) picker.value = (current || '#000000').toLowerCase();
  if (ui.activeElement !== hexIn) hexIn.value = current || '';
  $('.rst').disabled = !(popFor === 'color' ? d.edited.color : d.edited.fill);
 }
 function applyColor(v, live) {
  const d = describe(sel); if (!d) return;
  if (popFor === 'color' && d.textKey) setProp(d.textKey, 'color', v, live);
  if (popFor === 'fill') setProp(d.key, 'fill', v, live);
 }

 /* ---------- positioning, every frame */
 function visibleRect(el) {
  const r = el.getBoundingClientRect();
  let l = r.left, t = r.top, rr = r.right, b = r.bottom;
  for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
   const cs = getComputedStyle(n);
   if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const p = n.getBoundingClientRect(); l = Math.max(l, p.left); t = Math.max(t, p.top); rr = Math.min(rr, p.right); b = Math.min(b, p.bottom); }
  }
  return { left: l, top: t, width: Math.max(0, rr - l), height: Math.max(0, b - t), right: rr, bottom: b };
 }
 const shapes = new WeakMap();
 function shapeOf(el) {
  if (shapes.has(el)) return shapes.get(el);
  const rad = n => { const v = getComputedStyle(n).borderTopLeftRadius; return v.endsWith('%') ? v : parseFloat(v) || 0; };
  let r = rad(el);
  if (!r && el.tagName === 'IMG') for (let n = el.parentElement, i = 0; n && i < 3; n = n.parentElement, i++) if (getComputedStyle(n).overflow !== 'visible') { r = rad(n); break; }
  shapes.set(el, r); return r;
 }
 function place(box, el, pad) {
  if (!el || !el.isConnected) { box.style.display = 'none'; return null; }
  const r = visibleRect(el);
  if (r.width < 1 || r.height < 1) { box.style.display = 'none'; return null; }
  const shape = shapeOf(el);
  Object.assign(box.style, {
   display: box.classList.contains('scrim') ? 'grid' : 'block',
   transform: `translate(${r.left - pad}px,${r.top - pad}px)`, width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px',
   borderRadius: typeof shape === 'string' ? shape : shape ? shape + pad + 'px' : '3px'
  });
  return r;
 }
 const chipText = h => h.kind === 'panel' ? (h.group === 'checks' ? 'Check marks · click to style them' : h.group === 'shot' ? 'Picture · click to replace it' : 'Idea box · click to set its lines') : h.kind === 'text' ? (inlineOk(h.el) ? 'Text · click to type' : 'Text · click to edit') : h.kind === 'button' ? 'Button · click to edit' : h.kind === 'logo' ? 'Logo · click to replace' : h.kind === 'card' ? 'Card · click to change its color' : h.kind === 'section' ? sectionName(h.el) + ' · click to change the background' : '';
 function placeToolbar(sr) {
  const tb = $('.tb'), pop = $('.pop');
  if (!sr || sr.bottom < 0 || sr.top > innerHeight) { tb.style.visibility = pop.style.visibility = 'hidden'; return; }
  tb.style.visibility = pop.style.visibility = '';
  const w = tb.offsetWidth, ht = tb.offsetHeight, gap = 10;
  let top = sr.top - ht - gap, above = true;
  if (top < 8) { top = sr.bottom + gap; above = false; }
  if (top + ht > innerHeight - 8) top = Math.max(8, Math.min(sr.top + gap, innerHeight - ht - 8));
  const left = Math.max(8, Math.min(sr.left, innerWidth - w - 8));
  tb.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  if (!popFor) return;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let pt = above ? top - ph - 8 : top + ht + 8;
  if (pt < 8 || pt + ph > innerHeight - 8) pt = above ? top + ht + 8 : top - ph - 8;
  pt = Math.max(8, Math.min(pt, innerHeight - ph - 8));
  const anchor = tb.querySelector(`[data-pop="${popFor}"]`), ax = anchor ? left + anchor.offsetLeft : left;
  pop.style.transform = `translate(${Math.round(Math.max(8, Math.min(ax, innerWidth - pw - 8)))}px,${Math.round(pt)}px)`;
 }
 function frame() {
  if (!enabled) { looping = false; return; }
  const hov = $('.box.hov'), scrim = $('.scrim');
  drawHints();
  const h = hover && (!sel || hover.el !== sel.el) && hover.kind !== 'image' ? hover : null;
  const hr = place(hov, h ? h.el : null, 1);
  if (hr) { const chip = hov.querySelector('.chip'); chip.textContent = chipText(h); chip.style.display = chip.textContent ? 'block' : 'none'; chip.classList.toggle('in', hr.top < 30 || h.kind === 'section'); }
  if (hover && hover.kind === 'image' && !editing) { place(scrim, hover.el, 0); scrim.querySelector('.pill').textContent = 'Click to replace'; } else scrim.style.display = 'none';
  place($('.box.flash'), flash && flash.until > performance.now() ? flash.el : null, 2);
  const sr = place($('.box.sel'), sel ? sel.el : null, 2);
  if (sel) {
   placeToolbar(sr);
   /* colors read while the pointer is over a button include its hover color: read them again once it leaves */
   const hv = sel.el.matches(':hover');
   if (sel.hv && !hv) { clearTimeout(rehover); rehover = setTimeout(() => { if (sel) { renderToolbar(); post({ type: 'clipzy:edit:select', item: describe(sel) }); } }, 260); }
   sel.hv = hv;
  }
  const cursor = hover ? (hover.kind === 'text' && inlineOk(hover.el) ? 'text' : 'pointer') : editing ? 'text' : 'default';
  if (document.documentElement.dataset.czCursor !== cursor) document.documentElement.dataset.czCursor = cursor;
  requestAnimationFrame(frame);
 }

 function select(t, focusPanel = false) {
  if (editing && (!t || t.el !== editing.el)) commitInline();
  if (!t || !sel || t.el !== sel.el) closePop();
  sel = t;
  renderToolbar();
  post({ type: 'clipzy:edit:select', item: describe(t), focusPanel, picked: true });   // picked: chosen now, not described again
 }
 const focusLabel = () => { const inp = $('.tb input'); if (inp) { inp.focus(); inp.select(); } };

 /* ---------- input handling: the page's own clicks and shortcuts never run while editing */
 const inUI = e => host && e.composedPath().includes(host);
 function onDown(e) {
  if (inUI(e)) return;
  if (editing && editing.el.contains(e.target)) { e.stopPropagation(); return; }   // moving the caret inside the text
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  pendingShot = null;
  if (e.button !== 0) return;
  const t = hit(e.target);
  if (t && t.kind === 'panel' && t.group === 'shot') { select(null); pendingShot = t.el; return; }   // the click that follows picks the file
  if (t && t.kind === 'panel') { select(null); post({ type: 'clipzy:edit:panel', group: t.group }); return; }
  select(t);
  const sheet = phoneSheet();
  pendingPick = !sheet && t && (t.kind === 'image' || t.kind === 'logo') ? t : null;
  if (!sheet && t && t.kind === 'text' && inlineOk(t.el)) { startInline(t.el, e.clientX, e.clientY); renderToolbar(); }
  else if (!sheet && t && textElOf(t)) setTimeout(focusLabel);
 }
 function onClick(e) {
  if (inUI(e)) return;
  if (editing && editing.el.contains(e.target)) { e.preventDefault(); e.stopPropagation(); return; }
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  if (pendingPick && sel && pendingPick.el === sel.el) pick();
  pendingPick = null;
  if (pendingShot && pendingShot.contains(e.target)) pickShot();
  pendingShot = null;
 }
 const swallow = e => { if (inUI(e)) return; if (editing && editing.el.contains(e.target) && e.type !== 'submit' && e.type !== 'dragstart') { e.stopPropagation(); return; } e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
 function onKey(e) {
  if (inUI(e)) return;
  if (editing) {
   e.stopPropagation();
   if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); commitInline(); }
   else if (e.key === 'Escape') { e.preventDefault(); commitInline(true); }
   return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && keyboardItems.has(e.target)) {
   e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
   const target = hit(e.target); if (target) select(target, true);
   return;
  }
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); e.stopPropagation(); (e.shiftKey || k === 'y') ? redo() : undo(); return; }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); popFor ? closePop() : select(null); }
 }
 function undo() { if (editing) commitInline(); if (!history.length) return; future.push(snapshot()); liveToken = null; restore(history.pop()); }
 function redo() { if (editing) commitInline(); if (!future.length) return; history.push(snapshot()); liveToken = null; restore(future.pop()); }

 /* every listener editing needs, so it can be switched on and off: while the editor shows its full-screen
    preview the page behaves exactly like the real one */
 // A finger has no hover: a drag across the page (a scroll) labels nothing ("Click to replace" and the like).
 const onMove = e => { hover = inUI(e) || e.pointerType === 'touch' ? null : (editing && editing.el.contains(e.target) ? null : hit(e.target)); };
 const onLeave = () => { hover = null; };
 const onBlur = () => { hover = null; if (editing) commitInline(); };            // clicking into the editor's panel finishes typing
 const onPaste = e => { if (!editing || !editing.el.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ')); };
 const onBeforeInput = e => {                      // words only: no bold, no new paragraphs, no dropped HTML
  if (!editing || !editing.el.contains(e.target)) return;
  if (/^format|^insertParagraph$|^insertLineBreak$|^insertFromDrop$|^insertFromYank$/.test(e.inputType) || (e.inputType === 'insertFromPaste' && e.dataTransfer && e.dataTransfer.types.includes('text/html'))) e.preventDefault();
 };
 const onDrop = e => { if (editing && editing.el.contains(e.target)) e.preventDefault(); };
 const LISTENERS = [
  [window, 'pointerdown', onDown, true], [window, 'click', onClick, true], [window, 'keydown', onKey, true], [window, 'pointermove', onMove, true],
  ...['mousedown', 'mouseup', 'pointerup', 'auxclick', 'dblclick', 'submit', 'dragstart', 'contextmenu'].map(t => [window, t, swallow, true]),
  [document, 'mouseleave', onLeave, false], [window, 'blur', onBlur, false],
  [window, 'paste', onPaste, true], [window, 'beforeinput', onBeforeInput, true], [window, 'drop', onDrop, true]
 ];
 const marquee = play => document.getAnimations().forEach(a => { if (a.effect?.target?.closest?.('.love-track')) play ? a.play() : a.pause(); });
 let prepared = false, looping = false;
 function prepare() {                                         // once: show every section in its finished state
  prepared = true; buildUI();
  const wf = document.getElementById('workflow');
  try { const m = wf?.clipzyWorkflow; if (m) { m.played = true; m.io?.disconnect(); m.tl?.progress(1); } } catch {}
  const wh = document.getElementById('workflow-heading');      // edit the split headline as one line of text
  if (wh && wh.querySelector('.wf-word')) {
   const words = wh.getAttribute('aria-label') || wh.textContent.trim();
   wh.querySelectorAll('.wf-word').forEach(x => x.remove());
   const nodes = [...wh.childNodes].filter(n => n.nodeType === 3);
   nodes.slice(1).forEach(n => n.remove());
   if (nodes[0]) nodes[0].data = words; else wh.textContent = words;
   wh.removeAttribute('aria-label');
  }
  try { document.getElementById('feature-suggestions')?.clipzySequence?.finish?.(); } catch {}
  edit.refresh = () => { if (sel && !sel.el.isConnected) select(null); };
 }
 /* everything that can be edited carries a faint dashed box, so it's clear before you hover. The boxes are drawn
    on the overlay (not on the page), clipped to any scrolling or clipped area they sit in. */
 let hintTimer = 0, hints = [];
 const keyboardItems = new Map();
 function restoreKeyboardItems() {
  for (const [el, previous] of keyboardItems) { if (previous === null) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', previous); }
  keyboardItems.clear();
 }
 function markHints() {
  const page = [...document.querySelectorAll('#campaign-page')].find(p => !p.closest('x-dc'));
  if (!page) { hints = []; return; }
  const keep = new Set(), panels = new Set();
  page.querySelectorAll('*').forEach(n => {
   if (!(n.tagName === 'IMG' || n.matches(LOGO) || hasDirectText(n) || n.matches(PANEL_PARTS))) return;
   const t = hit(n);
   if (t && (t.kind === 'text' || t.kind === 'button' || t.kind === 'image' || t.kind === 'logo' || t.kind === 'panel')) keep.add(t.el);
   if (t && t.kind === 'panel') panels.add(t.el);                // its controls are in the panel, reached by keyboard there
  });
  const unseen = el => { for (let n = el; n && n !== page; n = n.parentElement) { const cs = getComputedStyle(n); if (+cs.opacity < .05 || cs.visibility === 'hidden' || cs.display === 'none') return true; } return false; };
  hints = [...keep].filter(el => !unseen(el)).map(el => {
   let clip = null;
   for (let n = el.parentElement; n && n !== page; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { clip = n; break; } }
   return { el, clip };
  });
  if (enabled) {
   const focusable = new Set(hints.map(item => item.el).filter(el => !panels.has(el)));
   for (const [el, previous] of keyboardItems) {
    if (focusable.has(el)) continue;
    if (previous === null) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', previous);
    keyboardItems.delete(el);
   }
   for (const el of focusable) {
    if (el.matches(':disabled') || keyboardItems.has(el)) continue;
    keyboardItems.set(el, el.getAttribute('tabindex')); el.setAttribute('tabindex', '0');
   }
  }
 }
 addEventListener('resize', () => { if (enabled) { clearTimeout(markHints.t); markHints.t = setTimeout(markHints, 120); } });   // the page re-draws at a new width
 function drawHints() {
  const layer = $('.hints'), vw = innerWidth, vh = innerHeight, boxes = [];
  for (const h of hints) {                                       // read every position first, then draw
   if (!h.el.isConnected || (sel && h.el === sel.el) || (editing && h.el === editing.el)) continue;
   const r = h.el.getBoundingClientRect();
   let l = r.left - 3, t = r.top - 3, rt = r.right + 3, b = r.bottom + 3;
   if (h.clip) { const c = h.clip.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); rt = Math.min(rt, c.right); b = Math.min(b, c.bottom); }
   if (r.width < 2 || rt - l < 4 || b - t < 4 || b < 0 || t > vh || rt < 0 || l > vw) continue;
   /* only if it's really what shows (and what a click would reach) at that spot, not something hidden behind */
   const px = Math.min(vw - 1, Math.max(0, (Math.max(l, 0) + Math.min(rt, vw)) / 2)), py = Math.min(vh - 1, Math.max(0, (Math.max(t, 0) + Math.min(b, vh)) / 2));
   const top = document.elementFromPoint(px, py);
   if (top && top !== host && top !== h.el && !h.el.contains(top)) continue;
   boxes.push([l, t, rt - l, b - t]);
  }
  boxes.forEach(([l, t, w, h], i) => { const d = layer.children[i] || layer.appendChild(document.createElement('i')); d.style.cssText = `transform:translate(${l}px,${t}px);width:${w}px;height:${h}px`; });
  while (layer.children.length > boxes.length) layer.lastChild.remove();
 }
 function enable() {
  enableRequested = true;
  if (enabled || waiting) return;
  if (!live()) {                                              // wait for the page to render first
   waiting = true;
   const mo = new MutationObserver(() => { if (live()) { mo.disconnect(); waiting = false; setTimeout(() => { if (enableRequested) enable(); }, 300); } });
   mo.observe(document.documentElement, { childList: true, subtree: true });
   return;
  }
  if (!prepared) prepare();
  enabled = true;
  const docEl = document.documentElement;
  docEl.classList.add('cz-editing');
  docEl.classList.remove('cz-armed');
  host.style.display = '';
  marquee(false);
  LISTENERS.forEach(([t, type, fn, cap]) => t.addEventListener(type, fn, cap));
  if (!looping) { looping = true; requestAnimationFrame(frame); }
  markHints(); clearInterval(hintTimer); hintTimer = setInterval(markHints, 2000);
  post({ type: 'clipzy:edit:ready', count: Object.keys(data.items).length, sections: sections(), mode: pageMode(), canUndo: history.length > 0, canRedo: future.length > 0 });
 }
 function disable() {
  enableRequested = false;
  if (!enabled) return;
  if (editing) commitInline();
  select(null);
  LISTENERS.forEach(([t, type, fn, cap]) => t.removeEventListener(type, fn, cap));
  enabled = false; restoreKeyboardItems(); hover = null; pendingPick = null; pendingShot = null; clearInterval(hintTimer); $('.hints')?.replaceChildren();
  const docEl = document.documentElement;
  docEl.classList.remove('cz-editing'); delete docEl.dataset.czCursor;
  host.style.display = 'none';
  marquee(true);
  replayMotion();                                             // the page moves again, as backers see it
 }
 const replayMotion = () => dispatchEvent(new CustomEvent('clipzy:motion:replay'));

 /* while previewing: links that would leave the page open in a new tab, so the editor keeps the page */
 addEventListener('click', e => {
  if (enabled || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.target === '_blank' || !/^(https?|file):/.test(a.protocol)) return;
  const url = new URL(a.href);
  if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) return;
  e.preventDefault(); window.open(a.href, '_blank', 'noopener');
 });
 addEventListener('keydown', e => { if (!enabled && e.key === 'Escape') post({ type: 'clipzy:edit:esc' }); });
 /* tell the editor once the page has rendered, so it can drop its loading screen: after the next frame, or a moment
    later where no frame comes. iOS runs no frames in this page while it is out of sight, under the loading screens
    over it (2026-11-26: a Founder's phone waited 16 seconds, once minutes, until the screen was touched). Said once. */
 let readySaid = false;
 const pageReady = () => { if (readySaid) return; readySaid = true; post({ type: 'clipzy:edit:pageReady', count: Object.keys(data.items).length }); };
 const afterDrawn = frames => { const next = n => requestAnimationFrame(() => n > 1 ? next(n - 1) : pageReady()); next(frames); setTimeout(pageReady, 150 * frames); };
 if (live()) afterDrawn(1);
 else { const mo = new MutationObserver(() => { if (live()) { mo.disconnect(); afterDrawn(2); } }); mo.observe(document.documentElement, { childList: true, subtree: true }); }

 let revealFrame = 0;
 addEventListener('message', e => {
  if (!parentOk(e) || !e.data || typeof e.data.type !== 'string' || !e.data.type.startsWith('clipzy:edit:')) return;
  const m = e.data;
  if (m.type === 'clipzy:edit:flush') {
   if (editing) commitInline();
   finishField();
   if (ADMIN) { if (designTimer) sendDesign(); post({ type: 'clipzy:edit:flushed', requestId: m.requestId, ok: true }); return; }
   post({ type: 'clipzy:edit:flushed', requestId: m.requestId, ok: write() }); return;
  }
  if (m.type === 'clipzy:edit:enable') enable();
  if (m.type === 'clipzy:edit:disable') { disable(); return; }
  if (m.type === 'clipzy:edit:replayMotion') { if (!enabled) replayMotion(); return; }
  if (!enabled) return;
  if (m.type === 'clipzy:edit:undo') undo();
  if (m.type === 'clipzy:edit:redo') redo();
  if (m.type === 'clipzy:edit:set') { if (editing) commitInline(); setProp(m.key, m.prop, m.value, !!m.live); }
  if (m.type === 'clipzy:edit:endLive') { liveToken = null; finishField(); }
  if (m.type === 'clipzy:edit:resetSelection') resetSelection();
  if (m.type === 'clipzy:edit:resetAll') { if (editing) commitInline(true); remember(); restore('{}'); }
  if (m.type === 'clipzy:edit:deselect') select(null);
  if (m.type === 'clipzy:edit:selectBg') { const el = resolve(m.key); if (el) select({ kind: isSectionEl(el) ? 'section' : 'card', el }); }
  if (m.type === 'clipzy:edit:refresh') post({ type: 'clipzy:edit:select', item: describe(sel) });
  // Phones: the editor's sheet covers the foot of the page (and, while typing, the keyboard covers more); keep what is
  // selected in sight in what still shows, top to room in this page's own view. Taller than that, its start shows, or
  // its end while it is being typed (end).
  if (m.type === 'clipzy:edit:reveal' && typeof m.room === 'number') {
   cancelAnimationFrame(revealFrame);
   revealFrame = requestAnimationFrame(() => {                     // measured once the change it follows has been laid out
    if (!sel || !sel.el) return;
    const r = sel.el.getBoundingClientRect(), top = Math.max(0, +m.top || 0), room = Math.max(top + 80, m.room), space = room - top;
    if (r.top >= top + 12 && r.bottom <= room - 12) return;
    const want = r.height <= space - 24 ? top + (space - r.height) / 2 : m.end ? room - 12 - r.height : top + 12;
    scrollBy({ top: r.top - want, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
   });
  }
  if (m.type === 'clipzy:edit:goto') {
   const el = resolve(m.key);
   if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); flash = { el, until: performance.now() + 1400 }; }
  }
 });
 post({ type: 'clipzy:edit:hello' });
})();
