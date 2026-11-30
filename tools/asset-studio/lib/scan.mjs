/**
 * The inventory: every hardcoded asset in the repo, and every place the code names it.
 *
 * Read-only. It walks the checkout, skips build output, test output and the
 * uploads folders, and returns plain data the server caches in data/inventory.json.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Folders never walked: build output, test output, dependencies and uploads made in the app. */
const PRUNE_NAMES = new Set(['node_modules', '.git', 'dist', 'build', '.development-storage', 'coverage',
  '__pycache__', '.vite', '.turbo', 'playwright-report', 'test-results']);
const PRUNE_REL = new Set(['backend/public', '.playwright', '.claude/dev-uploads', 'tools/asset-studio']);

export const KINDS = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'ico', 'bmp'],
  video: ['mp4', 'webm', 'mov', 'm4v'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'],
  font: ['woff', 'woff2', 'ttf', 'otf', 'eot'],
  document: ['pdf'],
  archive: ['zip'],
  animation: ['lottie', 'riv'],
  markdown: ['md'],
};
const KIND_OF = Object.fromEntries(Object.entries(KINDS).flatMap(([k, exts]) => exts.map(e => [e, k])));
/** Files in frontend/public are served verbatim, so their code counts as static assets too. */
const STATIC_CODE = new Set(['css', 'js', 'html', 'json', 'webmanifest', 'txt', 'xml', 'md']);
const TEXT = new Set(['ts', 'tsx', 'js', 'mjs', 'cjs', 'jsx', 'css', 'scss', 'html', 'htm', 'json', 'md',
  'yaml', 'yml', 'ps1', 'py', 'cmd', 'svg', 'webmanifest', 'txt', 'toml']);
const TEXT_NAMES = new Set(['Dockerfile', '.dockerignore', '.gitignore', 'compose.yaml']);

const extOf = p => path.extname(p).slice(1).toLowerCase();

async function* walk(root, dir = root) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (e.isDirectory()) {
      if (PRUNE_NAMES.has(e.name) || PRUNE_REL.has(rel)) continue;
      yield* walk(root, full);
    } else if (e.isFile()) {
      yield rel;
    }
  }
}

/** Where a referencing file sits in the product. First match wins. */
const AREAS = [
  ['test', /(\.test\.|\.spec\.|\/tests?\/|__fixtures__|\/fixtures?\.|vitest\.)/],
  ['docs', /^(docs\/|Proovd Founder Flow v2\/|PROOVD-MASTER\.md|README|.*\.md$)/],
  ['tools', /^tools\//],
  ['config', /^(Dockerfile|\.dockerignore|\.gitignore|compose\.yaml|\.claude\/)/],
  ['campaign', /^(frontend\/public\/campaign-reference\/|frontend\/src\/surfaces\/campaign-page\/|backend\/src\/campaign\/|shared\/src\/campaign\/|frontend\/src\/surfaces\/founder\/FounderCampaignPage)/],
  ['emails', /^backend\/src\/notifications\//],
  ['admin', /^(frontend\/src\/features\/admin\/|frontend\/public\/admin-|backend\/src\/routes\/admin)/],
  ['founder-flow', /^(frontend\/src\/surfaces\/(founder-flow|draft)\/)/],
  ['dashboard', /^(frontend\/src\/surfaces\/(founder|tour|payouts)\/|shared\/src\/founder-dashboard\/|frontend\/public\/founder-dashboard)/],
  ['affiliate', /^(frontend\/src\/surfaces\/(creator|creator-app|creator-invite)\/|backend\/src\/affiliates\/|backend\/src\/creator)/],
  ['backer', /^(frontend\/src\/surfaces\/backer\/|frontend\/src\/features\/public\/checkout\/|backend\/src\/reservations\/)/],
  ['public-pages', /^(frontend\/src\/features\/public\/|frontend\/src\/surfaces\/(auth|notifications)\/|frontend\/src\/surfaces\/LinkUnavailable)/],
  ['shared', /^(frontend\/src\/|frontend\/index\.html|frontend\/public\/|backend\/src\/|shared\/src\/)/],
];
export const AREA_LABELS = {
  campaign: 'Campaign page',
  'founder-flow': 'Founder flow',
  dashboard: 'Founder dashboard',
  affiliate: 'Affiliate invite and home',
  backer: 'Backer checkout',
  admin: 'Admin',
  emails: 'Emails',
  'public-pages': 'Public pages and sign-in',
  shared: 'Shared across the app',
  several: 'Used in several areas',
  'design-docs': 'Design references (not shipped)',
  other: 'Other files in the repo',
  unused: 'Unused',
};
export const areaOf = file => (AREAS.find(([, re]) => re.test(file)) || ['other'])[0];

/** A line that is only a comment does not make an asset used. */
const COMMENT_LINE = /^\s*(\*|\/\/|\/\*|<!--|#(?!\w*\{)|\{\/\*)/;

const EXT_ALT = [...new Set([...Object.values(KINDS).flat(), 'css', 'js', 'html', 'json'])]
  .sort((a, b) => b.length - a.length).join('|');
const TOKEN_RE = /(?:\$\{[^}\n]{0,80}\}|[^\s'"`()<>,;\\{}[\]|*])+/g;
const TAIL_RE = new RegExp(`\\.(?:${EXT_ALT})$`, 'i');
const URL_RE = /https?:\/\/[^\s'"`()<>\\]+/gi;
const CONST_RE = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*string\s*)?=\s*['"`]([^'"`$\n]*)['"`]/g;
const SUB_RE = /\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g;
const ASSET_URL_RE = /\.(png|jpe?g|webp|avif|gif|svg|ico|mp4|webm|mov|woff2?|ttf|otf|mp3|wav|ogg)(\?|#|$)/i;
const DATA_URI_RE = /data:([a-z]+\/[a-z0-9.+-]+)?(;[a-z0-9=-]+)*;base64,[A-Za-z0-9+/=]{200,}/gi;

async function gitTracked(root) {
  try {
    const { stdout } = await run('git', ['-C', root, 'ls-files', '-z'], { maxBuffer: 64 * 1024 * 1024 });
    return new Set(stdout.split('\0').filter(Boolean));
  } catch { return new Set(); }
}

async function gitDeleted(root) {
  try {
    const { stdout } = await run('git', ['-C', root, 'ls-files', '--deleted', '-z'], { maxBuffer: 16 * 1024 * 1024 });
    return stdout.split('\0').filter(Boolean).filter(p => KIND_OF[extOf(p)]);
  } catch { return []; }
}

function isLottie(text) {
  const head = text.slice(0, 4000);
  return head.includes('"layers"') && (head.includes('"fr"') || head.includes('"ip"')) && head.includes('"v"');
}

export async function scan(root) {
  const assets = [];
  const texts = [];
  for await (const rel of walk(root)) {
    const ext = extOf(rel);
    const base = path.basename(rel);
    let kind = KIND_OF[ext];
    if (!kind && ext === 'json' && rel.startsWith('frontend/public/')) kind = 'code';
    if (!kind && rel.startsWith('frontend/public/') && STATIC_CODE.has(ext)) kind = 'code';
    if (kind) assets.push({ path: rel, ext, kind });
    if (TEXT.has(ext) || TEXT_NAMES.has(base)) texts.push(rel);
  }

  const assetByPath = new Map(assets.map(a => [a.path, a]));
  const served = new Map();
  for (const a of assets) {
    a.url = a.path.startsWith('frontend/public/') ? '/' + a.path.slice('frontend/public/'.length) : null;
    if (a.url) served.set(a.url, a.path);
    a.refs = [];
  }
  const byBase = new Map();
  for (const a of assets) {
    const b = path.basename(a.path).toLowerCase();
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(a);
  }

  // Read every text file once.
  const contents = new Map();
  await Promise.all(texts.map(async f => {
    try {
      const s = await stat(path.join(root, f));
      if (s.size > 8_000_000) return;
      contents.set(f, await readFile(path.join(root, f), 'utf8'));
    } catch { /* unreadable */ }
  }));

  // Lottie files are JSON whose shape gives them away.
  for (const [f, text] of contents) {
    if (extOf(f) === 'json' && !assetByPath.has(f) && isLottie(text)) {
      const a = { path: f, ext: 'json', kind: 'animation', url: null, refs: [] };
      if (f.startsWith('frontend/public/')) { a.url = '/' + f.slice(16); served.set(a.url, f); }
      assets.push(a); assetByPath.set(f, a);
    }
  }

  // Module constants such as `const DASH = '/assets/founder-home'`, so `${DASH}/x.webp` resolves.
  const fileConsts = new Map();
  const globalConsts = new Map();
  for (const [f, text] of contents) {
    if (!/\.(ts|tsx|js|mjs|jsx)$/.test(f)) continue;
    const fc = new Map();
    for (const m of text.matchAll(CONST_RE)) {
      if (m[2].startsWith('/') || m[2].includes('assets')) {
        fc.set(m[1], m[2]);
        if (!globalConsts.has(m[1])) globalConsts.set(m[1], new Set());
        globalConsts.get(m[1]).add(m[2]);
      }
    }
    fileConsts.set(f, fc);
  }
  const subst = (tok, f) => tok.replace(SUB_RE, (whole, name) => {
    const fc = fileConsts.get(f);
    if (fc?.has(name)) return fc.get(name);
    const g = globalConsts.get(name);
    return g && g.size === 1 ? [...g][0] : whole;
  });

  const dynamic = [];
  const external = [];
  const inline = [];
  const unresolved = [];
  const add = (assetPath, ref) => {
    if (ref.file === assetPath) return;
    const a = assetByPath.get(assetPath);
    if (a.refs.some(r => r.file === ref.file && r.line === ref.line)) return;
    a.refs.push(ref);
  };

  for (const [f, text] of contents) {
    const dir = path.posix.dirname(f);
    const lines = text.split(/\r?\n/);
    const isCode = !/\.(md|txt)$/.test(f);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const n = i + 1;
      const long = line.length > 600;
      const show = s => (long ? s : line.trim()).slice(0, 240);
      const comment = COMMENT_LINE.test(line);

      // Large inline assets: base64 data URIs.
      if (line.length > 280 && line.includes('base64,')) {
        for (const m of line.matchAll(DATA_URI_RE)) {
          inline.push({ type: 'data-uri', mime: m[1] || 'unknown', chars: m[0].length,
            bytes: Math.floor((m[0].length - m[0].indexOf(',') - 1) * 3 / 4), file: f, line: n, src: m[0].slice(0, 60000) });
        }
      }

      const segs = [];
      for (let s = 0; s < Math.min(line.length, 600_000); s += 6000) segs.push(line.slice(s, s + 6000));
      for (const seg of segs) {
        for (const m of seg.matchAll(URL_RE)) {
          const url = m[0].replace(/[.,;:]+$/, '');
          external.push({ url, file: f, line: n, text: show(url), comment });
        }
        for (const m of seg.matchAll(TOKEN_RE)) {
          let tok = m[0].split('#')[0].split('?')[0];
          if (!TAIL_RE.test(tok)) continue;
          if (/^(https?:|\/\/|data:|ftp:|s3:)/i.test(tok)) continue;
          tok = tok.replace(/^[=:!]+/, '');
          if (tok.includes('${')) tok = subst(tok, f);
          if (tok.startsWith('${')) {
            const close = tok.indexOf('}');
            if (close !== -1 && tok[close + 1] === '/') tok = tok.slice(close + 1);
          }
          const ref = { file: f, line: n, text: show(tok), comment, area: areaOf(f), raw: m[0].split('#')[0].split('?')[0] };
          // `img[src$='logo.svg']` styles whatever ends in that name; it does not load the file.
          if (/[$^*~|]=\s*['"]?$/.test(seg.slice(Math.max(0, m.index - 4), m.index))) ref.selector = true;
          if (tok.includes('${') || /\$\d/.test(tok)) {
            dynamic.push({ ...ref, pattern: tok });
            continue;
          }
          let hit = null;
          if (tok.startsWith('/')) {
            hit = served.get(tok) || served.get(decodeURI(tok));
          } else {
            const cand = path.posix.normalize(path.posix.join(dir, tok));
            if (assetByPath.has(cand)) hit = cand;
            if (!hit) hit = served.get('/' + tok.replace(/^\.?\//, ''));
          }
          if (hit) add(hit, { ...ref, kind: ref.selector ? 'selector' : 'path' });
          else unresolved.push({ ...ref, token: tok, prose: !isCode });
        }
      }
    }
  }

  // Template paths such as `/assets/avatars/avatar-${n}.webp` or `cutout-$1.webp`.
  const literalIn = new Map();
  const hasLiteral = (f, value) => {
    if (!literalIn.has(f)) literalIn.set(f, contents.get(f) || '');
    const t = literalIn.get(f);
    return t.includes(`'${value}'`) || t.includes(`"${value}"`) || t.includes('`' + value + '`');
  };
  const appTexts = [...contents.keys()].filter(f => !['test', 'docs', 'tools', 'config'].includes(areaOf(f)));
  for (const d of dynamic) {
    const parts = d.pattern.split(/(\$\{[^}]*\}|\$\d)/);
    const re = new RegExp('^' + parts.map((p, i) => (i % 2 ? '([^/]+?)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$');
    const wholeName = /\/(\$\{[^}]*\}|\$\d)\.[a-z0-9]+$/i.test(d.pattern);
    const rootRel = d.pattern.startsWith('/');
    for (const a of assets) {
      const target = rootRel ? a.url : a.path;
      if (!target) continue;
      const m = re.exec(target);
      if (!m) continue;
      if (wholeName) {
        const stem = m[m.length - 1];
        if (!hasLiteral(d.file, stem) && !appTexts.some(f => hasLiteral(f, stem))) continue;
      }
      add(a.path, { file: d.file, line: d.line, text: d.text, comment: d.comment, area: d.area, kind: 'template', pattern: d.pattern });
    }
  }

  // A bare file name mentioned in code (`art: 'payout-cake-founder.webp'`).
  for (const u of unresolved) {
    const b = path.posix.basename(u.token).toLowerCase();
    const same = byBase.get(b);
    if (!same) continue;
    const dirPart = path.posix.dirname(u.token).replace(/^\.?\/?/, '');
    let matches = same.filter(a => !dirPart || dirPart === '.' || a.path.includes(dirPart.replace(/^\.\.\//g, '')));
    // App code means the shipped copy when the same name also sits in docs.
    if (!['docs', 'tools', 'config', 'test'].includes(u.area) && matches.some(a => a.url)) matches = matches.filter(a => a.url);
    for (const a of matches) add(a.path, { file: u.file, line: u.line, text: u.text, comment: u.comment, area: u.area, kind: u.selector ? 'selector' : 'name', raw: u.raw });
  }

  // Used = reached from app code, or from a served static file that is itself used.
  const ENTRY = f => /^(frontend\/src\/|frontend\/index\.html|backend\/src\/|shared\/src\/)/.test(f);
  const counts = r => !r.comment && !['test', 'docs', 'tools', 'config'].includes(r.area);
  const used = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of assets) {
      if (used.has(a.path)) continue;
      if (a.refs.some(r => counts(r) && (ENTRY(r.file) || used.has(r.file)))) { used.add(a.path); grew = true; }
    }
  }

  // Names built in pieces, where a helper adds the folder and extension elsewhere
  // (`asset(\`avatar-${number}\`)` → /assets/creator-matches/avatar-3.png). The scan cannot
  // resolve those, so a picture whose name fits such a pattern is "maybe used", never Unused.
  const PIECES = /([A-Za-z][\w-]{2,})\$\{[^}]{1,60}\}/g;
  const pieces = [];
  for (const [f, text] of contents) {
    if (!ENTRY(f) || ['test', 'docs', 'tools', 'config'].includes(areaOf(f))) continue;
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (COMMENT_LINE.test(line)) return;
      for (const m of line.matchAll(PIECES)) pieces.push({ prefix: m[1], file: f, line: i + 1, text: line.trim().slice(0, 240) });
    });
  }
  for (const a of assets) {
    if (used.has(a.path) || !a.path.startsWith('frontend/public/')) continue;
    const stem = path.posix.basename(a.path).replace(/\.[^.]+$/, '');
    const hit = pieces.find(p => stem.startsWith(p.prefix) && /^[\w-]{1,6}$/.test(stem.slice(p.prefix.length)));
    if (!hit) continue;
    used.add(a.path);
    a.refs.push({ file: hit.file, line: hit.line, text: hit.text, comment: false, area: areaOf(hit.file), kind: 'template-guess' });
  }

  const tracked = await gitTracked(root);
  for (const a of assets) {
    a.tracked = tracked.has(a.path);
    a.used = used.has(a.path);
    const live = a.refs.filter(r => counts(r) && (ENTRY(r.file) || used.has(r.file)));
    // Served from frontend/public, or imported by frontend code and bundled by Vite from wherever it sits.
    a.bundled = !a.path.startsWith('frontend/public/') && live.some(r => /^(frontend\/src\/|shared\/src\/)/.test(r.file) && r.kind === 'path');
    a.shipped = a.path.startsWith('frontend/public/') || a.bundled;
    a.areas = [...new Set(live.map(r => r.area))];
    if (!a.shipped) a.group = a.path.startsWith('docs/') || a.path.startsWith('Proovd Founder Flow v2/') ? 'design-docs' : 'other';
    else if (!a.used) a.group = 'unused';
    else if (a.areas.length === 1) a.group = a.areas[0];
    else if (a.areas.includes('shared') && a.areas.length <= 2) a.group = 'shared';
    else a.group = 'several';
    a.unusedWhy = a.used ? null
      : !a.shipped ? (a.refs.some(r => !r.comment) ? 'Only named by design references or docs' : 'Not named anywhere')
      : a.refs.some(r => r.area === 'test' && !r.comment) ? 'Only named in tests'
      : a.refs.some(r => !r.comment) ? 'Only named by files that are themselves unused, or in docs'
      : a.refs.length ? 'Only named in code comments' : 'Not named anywhere in the code';
    a.refs.sort((x, y) => (counts(y) - counts(x)) || x.file.localeCompare(y.file) || x.line - y.line);
    // A line of app code that names the file outright can be pointed at a new file on its own.
    for (const r of a.refs) {
      r.live = counts(r) && (ENTRY(r.file) || used.has(r.file));
      r.splittable = r.live && a.shipped && (r.kind === 'path' || r.kind === 'name') && !!r.raw;
      r.splitWhy = r.splittable ? null
        : r.comment ? 'A comment'
        : r.area === 'test' ? 'A test'
        : ['docs', 'tools', 'config'].includes(r.area) ? 'Not app code'
        : r.kind === 'template' ? 'Builds the name from a pattern, so it always follows this file'
        : r.kind === 'selector' ? 'A style rule that matches the file name; it changes nothing on its own'
        : !a.shipped ? 'This copy is not served by the app'
        : !r.live ? 'In a file the app does not use'
        : 'Cannot be changed on its own';
    }
  }

  // External asset URLs (CDN images, font links) in app code and design references.
  const ext = [];
  const seen = new Set();
  for (const e of external) {
    let host = '';
    try { host = new URL(e.url).host; } catch { continue; }
    if (/^(localhost|127\.0\.0\.1|\[::1\])/.test(host) || /\.(example|test|localhost)$/.test(host) || host.endsWith('example.com')) continue;
    const fontish = /fonts\.(googleapis|gstatic)|use\.typekit|fontshare|fonts\.bunny/.test(host);
    const cdn = /jsdelivr|unpkg|cdnjs|esm\.sh|skypack/.test(host);
    if (!ASSET_URL_RE.test(e.url) && !fontish && !(cdn && /\.(js|css)(\?|$)/.test(e.url)) && !/images\.|img\.|cdn\.|media\.|static\./.test(host)) continue;
    if (e.comment) continue;
    const key = e.url + '|' + e.file;
    if (seen.has(key)) continue;
    seen.add(key);
    ext.push({ ...e, host, area: areaOf(e.file) });
  }

  // Big inline SVGs pasted into components.
  for (const [f, text] of contents) {
    if (!/\.(tsx|jsx|html|ts|js)$/.test(f) || areaOf(f) === 'test') continue;
    const re = /<svg[\s>][\s\S]*?<\/svg>/g;
    for (const m of text.matchAll(re)) {
      if (m[0].length < 2500) continue;
      const line = text.slice(0, m.index).split('\n').length;
      inline.push({ type: 'inline-svg', chars: m[0].length, bytes: Buffer.byteLength(m[0]), file: f, line, src: m[0].slice(0, 60000) });
    }
  }
  for (const i of inline) i.area = areaOf(i.file);

  const removed = (await gitDeleted(root)).map(p => ({ path: p, ext: extOf(p), kind: KIND_OF[extOf(p)] }));
  return { root, scannedAt: new Date().toISOString(), assets, external: ext, inline, removed };
}
