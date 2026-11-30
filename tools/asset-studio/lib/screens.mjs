/**
 * "Only on the screens I pick": give some screens their own copy of a picture that
 * other screens share, without touching what the others show.
 *
 * How: the code that draws the picture passes its address through `screenAsset()`
 * (frontend/src/lib/screen-assets.ts). That helper keeps a short list of swaps — this
 * address, on these screen addresses, becomes that one. Any other value (a Founder's own
 * upload, another picture) passes straight through, so real data is never changed.
 *
 * Where to wrap comes from the screenshots: React's dev build records, for every element,
 * which line of code created it and the components above it (see crawl.mjs). The lowest
 * line in that chain that hands over the address as a plain prop is the one wrapped.
 */
import { readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const HELPER = 'frontend/src/lib/screen-assets.ts';
const MARKER = '  // asset-studio:swaps (one line per swap, written by tools/asset-studio)';
const HELPER_SOURCE = `/**
 * Screen-only copies of shared pictures, written by the Asset Studio (tools/asset-studio).
 *
 * Some pictures are drawn by code that several screens share. To give a few screens
 * their own copy, that code passes the address through screenAsset(): on a listed
 * screen address, a listed picture comes back as its replacement. Every other value,
 * such as a Founder's own upload, passes straight through.
 */
type Swap = { from: string; to: string; screens: readonly string[] };

const SWAPS: readonly Swap[] = [
${MARKER}
];

const pathOf = (value: string): string => {
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? url.pathname : value;
  } catch {
    return value;
  }
};

const onScreen = (pattern: string, pathname: string): boolean => {
  const want = pattern.split('/');
  const have = pathname.replace(/\\/+$/, '').split('/');
  return want.length === have.length && want.every((part, i) => part === '*' || part === have[i]);
};

export function screenAsset<T>(value: T): T {
  if (typeof value !== 'string' || typeof window === 'undefined' || SWAPS.length === 0) return value;
  const from = pathOf(value);
  const swap = SWAPS.find(s => s.from === from && s.screens.some(screen => onScreen(screen, window.location.pathname)));
  return (swap ? swap.to : value) as T;
}
`;

/* ── Screen addresses ───────────────────────────────────────────────────── */
export async function routePatterns(root) {
  let text = '';
  try { text = await readFile(path.join(root, 'frontend/src/routes.tsx'), 'utf8'); } catch { return []; }
  const out = new Set();
  for (const m of text.matchAll(/path:\s*['"`]([^'"`]+)['"`]/g)) {
    const p = m[1].replace(/^\/+/, '');
    if (!p || p === '*' || p.endsWith('/*')) continue;
    const segs = p.split('/');
    const variants = [[]];
    for (const s of segs) {
      const opt = s.endsWith('?');
      const part = s.startsWith(':') ? '*' : s;
      const next = [];
      for (const v of variants) { next.push([...v, part]); if (opt) next.push(v); }
      variants.splice(0, variants.length, ...next);
    }
    for (const v of variants) out.add('/' + v.join('/'));
  }
  return [...out];
}

export function patternFor(pathname, patterns) {
  const have = pathname.replace(/\/+$/, '').split('/');
  let best = null, bestLit = -1;
  for (const p of patterns) {
    const want = p.split('/');
    if (want.length !== have.length) continue;
    if (!want.every((s, i) => s === '*' || s === have[i])) continue;
    const lit = want.filter(s => s !== '*').length;
    if (lit > bestLit) { best = p; bestLit = lit; }
  }
  return best || pathname.replace(/\/+$/, '') || '/';
}

/** Every screen (a shot page, either size) where the asset is drawn, with its address pattern. */
export function screensFor(assetPath, records, patterns) {
  const screens = new Map();
  for (const rec of records) {
    const hit = rec.hits?.find(h => h.asset === assetPath && !h.loadedOnly);
    if (!hit) continue;
    let pathname = '';
    try { pathname = new URL(rec.finalUrl || rec.url).pathname; } catch { continue; }
    const s = screens.get(rec.key) || { key: rec.key, label: rec.label, group: rec.groupLabel, pattern: patternFor(pathname, patterns), records: [] };
    s.records.push({ rec, hit });
    screens.set(rec.key, s);
  }
  return [...screens.values()];
}

/* ── Reading a JSX tag ──────────────────────────────────────────────────── */
function skipBalanced(src, i) {
  // src[i] is '{'. Returns the index just past the matching '}'.
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") { const q = c; for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; continue; }
    if (c === '`') {
      for (i++; i < src.length && src[i] !== '`'; i++) {
        if (src[i] === '\\') { i++; continue; }
        if (src[i] === '$' && src[i + 1] === '{') i = skipBalanced(src, i + 1) - 1;
      }
      continue;
    }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) return src.length; i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i + 1; }
  }
  return src.length;
}

/** The attributes of the JSX opening tag that starts at or near `at`. */
function readTag(src, at) {
  let start = -1;
  for (let d = 0; d < 60 && start < 0; d++) {
    if (src[at + d] === '<' && /[A-Za-z_$]/.test(src[at + d + 1] || '')) start = at + d;
    else if (d && src[at - d] === '<' && /[A-Za-z_$]/.test(src[at - d + 1] || '')) start = at - d;
  }
  if (start < 0) return null;
  let i = start + 1;
  const name = /^[\w.$:-]+/.exec(src.slice(i))?.[0];
  if (!name) return null;
  i += name.length;
  const attrs = [];
  while (i < src.length) {
    while (/\s/.test(src[i])) i++;
    if (src[i] === '>' || (src[i] === '/' && src[i + 1] === '>')) break;
    if (src[i] === '{') { i = skipBalanced(src, i); continue; } // {...spread}
    const an = /^[\w:$.-]+/.exec(src.slice(i))?.[0];
    if (!an) return { name, attrs };
    i += an.length;
    while (/\s/.test(src[i])) i++;
    if (src[i] !== '=') { attrs.push({ name: an }); continue; }
    i++;
    while (/\s/.test(src[i])) i++;
    const vs = i;
    if (src[i] === '"' || src[i] === "'") { const q = src[i]; i++; while (i < src.length && src[i] !== q) i++; i++; }
    else if (src[i] === '{') i = skipBalanced(src, i);
    else return { name, attrs };
    attrs.push({ name: an, start: vs, end: i, raw: src.slice(vs, i) });
  }
  return { name, attrs };
}

const offsetOf = (lines, line, col) => lines.slice(0, line - 1).reduce((s, l) => s + l.length + 1, 0) + (col - 1);
const lineAt = (src, offset) => src.slice(0, offset).split('\n').length;

/* ── The plan ───────────────────────────────────────────────────────────── */
/**
 * plan({ root, asset, records, picked, newBase }) → what would change, or why it cannot.
 * Writes nothing.
 */
export async function planScreens({ root, asset, records, picked, newBase }) {
  const problems = [];
  const warnings = [];
  if (!asset.url) return { ok: false, problems: ['Only files in frontend/public can be swapped per screen.'] };
  const patterns = await routePatterns(root);
  const screens = screensFor(asset.path, records, patterns);
  const chosen = screens.filter(s => picked.includes(s.key));
  const others = screens.filter(s => !picked.includes(s.key));
  if (!chosen.length) return { ok: false, problems: ['Pick at least one screen.'], screens: screens.map(publicScreen) };
  if (!others.length) warnings.push('Every screen it was seen on is picked, so this is the same as replacing it everywhere — except screens the studio could not open, which keep the old one.');

  const chosenPatterns = [...new Set(chosen.map(s => s.pattern))];
  for (const o of others) {
    if (chosenPatterns.includes(o.pattern)) warnings.push(`“${o.label}” has the same address (${o.pattern}) as a screen you picked, so it changes too.`);
  }

  // The line to wrap for every element drawn on a picked screen.
  const sites = new Map();
  for (const s of chosen) {
    for (const { hit } of s.records) {
      if (!hit.elements) { problems.push(`“${s.label}” was shot before the studio recorded where things are drawn. Shoot it again first.`); break; }
      for (const el of hit.elements) {
        const level = el.chain.find(c => Object.keys(c.props || {}).length && c.line);
        if (!level) {
          problems.push(`On “${s.label}” it comes from ${el.via?.startsWith('css') ? 'a stylesheet' : 'code that does not hand over the address on its own'}, so that spot cannot be told apart from other screens.`);
          continue;
        }
        if (!level.file.startsWith('frontend/src/')) { problems.push(`On “${s.label}” it is drawn by ${level.file}, outside the app's own code.`); continue; }
        const prop = Object.keys(level.props)[0];
        sites.set(`${level.file}:${level.line}:${level.col}:${prop}`, { ...level, prop });
      }
    }
  }
  const uniqueProblems = [...new Set(problems)];
  if (uniqueProblems.length) return { ok: false, problems: uniqueProblems, warnings, screens: screens.map(publicScreen) };

  // Work out every edit, file by file, in memory.
  const files = new Map();
  const load = async f => {
    if (!files.has(f)) {
      const full = path.join(root, f);
      const exists = existsSync(full);
      const text = exists ? (await readFile(full, 'utf8')) : null;
      files.set(f, { exists, original: text, text: text?.replace(/^﻿/, '') ?? null, bom: !!text?.startsWith('﻿') });
    }
    return files.get(f);
  };
  const changes = [];
  const summary = [];
  const wrapped = new Set();
  for (const site of sites.values()) {
    const doc = await load(site.file);
    if (!doc.exists) { uniqueProblems.push(`${site.file} is gone.`); continue; }
    const crlf = doc.text.includes('\r\n');
    const src = doc.text.replace(/\r\n/g, '\n');
    const lines = src.split('\n');
    const tag = readTag(src, offsetOf(lines, site.line, site.col));
    const attr = tag?.attrs.find(a => a.name === site.prop && a.raw);
    if (!attr) { uniqueProblems.push(`Could not find ${site.prop}= on ${site.file}:${site.line}. Rescan, shoot again, and retry.`); continue; }
    const l1 = lineAt(src, attr.start), l2 = lineAt(src, attr.end);
    if (l1 !== l2) { uniqueProblems.push(`${site.file}:${l1} spreads ${site.prop}= over several lines; change it by hand.`); continue; }
    const inner = attr.raw.startsWith('{') ? attr.raw.slice(1, -1).trim() : attr.raw;
    if (/^screenAsset\(/.test(inner)) { wrapped.add(site.file); continue; }
    const before = lines[l1 - 1];
    const lineStart = offsetOf(lines, l1, 1);
    const after = before.slice(0, attr.start - lineStart) + `{screenAsset(${inner})}` + before.slice(attr.end - lineStart);
    changes.push({ type: 'replace', file: site.file, line: l1, before, after });
    summary.push({ file: site.file, line: l1, before: before.trim(), after: after.trim(), component: site.fn || site.type });
    wrapped.add(site.file);
    void crlf;
  }
  if (uniqueProblems.length) return { ok: false, problems: uniqueProblems, warnings, screens: screens.map(publicScreen) };

  // The import in each file that now calls screenAsset.
  for (const f of wrapped) {
    const doc = await load(f);
    const src = doc.text.replace(/\r\n/g, '\n');
    if (/import\s*\{[^}]*\bscreenAsset\b[^}]*\}\s*from/.test(src)) continue;
    const lines = src.split('\n');
    let last = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^import\s.+from\s+['"][^'"]+['"];?\s*$/.test(lines[i]) || /^\}\s*from\s+['"][^'"]+['"];?\s*$/.test(lines[i]) || /^import\s+['"][^'"]+['"];?\s*$/.test(lines[i])) last = i;
      else if (last >= 0 && lines[i].trim() && !/^(import\b|\s|\}|\/\/|\/\*|\*)/.test(lines[i])) break;
    }
    let rel = path.posix.relative(path.posix.dirname(f), 'frontend/src/lib/screen-assets.js');
    if (!rel.startsWith('.')) rel = './' + rel;
    const text = `import { screenAsset } from '${rel}';`;
    changes.push({ type: 'insert', file: f, line: last + 1, anchor: last >= 0 ? lines[last] : null, text });
    summary.push({ file: f, line: last + 2, before: '', after: text, component: 'import' });
  }

  // The swap itself.
  const helper = await load(HELPER);
  if (!helper.exists) changes.push({ type: 'create', file: HELPER, content: HELPER_SOURCE });
  const helperText = helper.exists ? helper.text.replace(/\r\n/g, '\n') : HELPER_SOURCE;
  const helperLines = helperText.split('\n');
  const markerAt = helperLines.indexOf(MARKER);
  if (markerAt < 0) return { ok: false, problems: [`${HELPER} was edited by hand and its swap list marker is gone.`], warnings, screens: screens.map(publicScreen) };
  const dirUrl = asset.url.slice(0, asset.url.lastIndexOf('/') + 1);
  const entry = `  { from: ${JSON.stringify(asset.url)}, to: ${JSON.stringify(dirUrl + newBase)}, screens: ${JSON.stringify(chosenPatterns)} },`.replace(/"/g, "'");
  changes.push({ type: 'insert', file: HELPER, line: markerAt + 1, anchor: MARKER, text: entry });
  summary.push({ file: HELPER, line: markerAt + 2, before: '', after: entry.trim(), component: 'the swap' });

  return { ok: true, problems: [], warnings, changes, summary, screens: screens.map(publicScreen), chosenPatterns };
}

const publicScreen = s => ({ key: s.key, label: s.label, group: s.group, pattern: s.pattern, shot: !!s.records[0]?.hit.elements });

/* ── Applying and undoing ───────────────────────────────────────────────── */
// Each line keeps its own ending: files in this repo mix CRLF and LF, sometimes within one file.
function nearestLine(lines, line, test) {
  const at = Math.max(0, line - 1);
  for (let d = 0; d <= 80; d++) for (const i of d ? [at - d, at + d] : [at]) if (i >= 0 && i < lines.length && test(lines[i].text)) return i;
  return -1;
}

const splitLines = text => {
  const parts = text.split(/(\r\n|\n)/);
  const lines = [];
  for (let i = 0; i < parts.length; i += 2) lines.push({ text: parts[i], eol: parts[i + 1] || '' });
  return lines;
};

async function readDoc(root, file) {
  const full = path.join(root, file);
  if (!existsSync(full)) return { exists: false, bom: false, lines: null };
  let text = await readFile(full, 'utf8');
  const bom = text.startsWith('\uFEFF');
  if (bom) text = text.slice(1);
  const lines = splitLines(text);
  const eol = lines.find(l => l.eol)?.eol || '\n';
  return { exists: true, bom, eol, lines };
}
const writeDoc = (root, file, d) => writeFile(path.join(root, file), (d.bom ? '\uFEFF' : '') + d.lines.map(l => l.text + l.eol).join(''));

function insertAfter(d, i, text) {
  const anchor = d.lines[i];
  if (anchor && !anchor.eol) { anchor.eol = d.eol; d.lines.splice(i + 1, 0, { text, eol: '' }); return; }
  d.lines.splice(i + 1, 0, { text, eol: anchor ? anchor.eol : d.eol });
}

/** All or nothing: every change is checked in memory before any file is written. */
export async function applyChanges(root, changes) {
  const docs = new Map();
  const get = async f => { if (!docs.has(f)) docs.set(f, await readDoc(root, f)); return docs.get(f); };
  const applied = [];
  for (const c of changes) {
    const d = await get(c.file);
    if (c.type === 'create') {
      if (d.exists) throw new Error(`${c.file} already exists.`);
      Object.assign(d, { exists: true, created: true, eol: '\n', lines: splitLines(c.content) });
      applied.push(c);
    } else if (c.type === 'replace') {
      const i = nearestLine(d.lines, c.line, l => l === c.before);
      if (i < 0) throw new Error(`${c.file}:${c.line} changed since the plan. Try again.`);
      d.lines[i].text = c.after;
      applied.push({ ...c, line: i + 1 });
    } else if (c.type === 'insert') {
      const i = c.anchor == null ? -1 : nearestLine(d.lines, c.line, l => l === c.anchor);
      if (c.anchor != null && i < 0) throw new Error(`${c.file} changed since the plan. Try again.`);
      insertAfter(d, i, c.text);
      applied.push({ ...c, line: i + 2 });
    }
  }
  for (const [f, d] of docs) if (d.exists) await writeDoc(root, f, d);
  return applied;
}

export async function revertChanges(root, changes) {
  const docs = new Map();
  const get = async f => { if (!docs.has(f)) docs.set(f, await readDoc(root, f)); return docs.get(f); };
  const missing = [];
  for (const c of [...changes].reverse()) {
    const d = await get(c.file);
    if (!d.exists) { if (c.type !== 'create') missing.push(c.file); continue; }
    if (c.type === 'replace') {
      const i = nearestLine(d.lines, c.line, l => l === c.after);
      if (i < 0) missing.push(`${c.file}:${c.line}`); else d.lines[i].text = c.before;
    } else if (c.type === 'insert') {
      const i = nearestLine(d.lines, c.line, l => l === c.text);
      if (i < 0) missing.push(`${c.file}:${c.line}`);
      else {
        const gone = d.lines.splice(i, 1)[0];
        if (!gone.eol && i > 0) d.lines[i - 1].eol = '';
      }
    } else if (c.type === 'create') {
      d.remove = d.lines.map(l => l.text + l.eol).join('') === c.content;
    }
  }
  if (missing.length) throw new Error(`These lines were edited since, so nothing was undone: ${missing.join(', ')}. Change them back by hand.`);
  for (const [f, d] of docs) {
    if (!d.exists) continue;
    if (d.remove) await rm(path.join(root, f), { force: true });
    else await writeDoc(root, f, d);
  }
}
