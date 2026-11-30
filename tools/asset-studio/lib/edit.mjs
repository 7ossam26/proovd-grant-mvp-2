/**
 * Points chosen lines of code at a new file name, and puts them back.
 *
 * All-or-nothing: every line is found and checked before any file is written.
 * Line endings (the repo mixes CRLF and LF) and a leading BOM are kept as they were.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function readLines(file) {
  const buf = await readFile(file);
  let text = buf.toString('utf8');
  const bom = text.startsWith('﻿');
  if (bom) text = text.slice(1);
  const parts = text.split(/(\r\n|\n)/); // even = lines, odd = their endings
  return { bom, parts };
}
const writeLines = (file, { bom, parts }) => writeFile(file, (bom ? '﻿' : '') + parts.join(''));

function tokenRe(raw) {
  const lead = /^[\w.-]/.test(raw) ? '(?<![\\w.-])' : '';
  return new RegExp(lead + esc(raw) + '(?![\\w-])', 'g');
}

/** The nearest line to `line` (1-based) that passes `test`, looking up to 60 lines away. */
function nearest(parts, line, test) {
  const at = line - 1;
  for (let d = 0; d <= 60; d++) {
    for (const i of d ? [at - d, at + d] : [at]) {
      if (i >= 0 && i * 2 < parts.length && test(parts[i * 2])) return i;
    }
  }
  return -1;
}

/**
 * Works out every edit first. Throws, naming the line, if one cannot be made.
 * refs: [{ file, line, raw }], oldBase / newBase: file names only.
 */
export async function planPointing(root, refs, oldBase, newBase) {
  const byFile = new Map();
  for (const r of refs) {
    if (!r.raw || !r.raw.endsWith(oldBase)) throw new Error(`${r.file}:${r.line} does not name ${oldBase} outright, so it cannot be changed on its own.`);
    if (!byFile.has(r.file)) byFile.set(r.file, []);
    byFile.get(r.file).push(r);
  }
  const plan = [];
  for (const [file, rs] of byFile) {
    const full = path.join(root, file);
    const doc = await readLines(full);
    const edits = [];
    for (const r of rs) {
      const re = tokenRe(r.raw);
      const i = nearest(doc.parts, r.line, l => { re.lastIndex = 0; return re.test(l); });
      if (i === -1) throw new Error(`${file}:${r.line} has changed since the scan. Press Rescan and try again.`);
      if (edits.some(e => e.index === i)) continue;
      const before = doc.parts[i * 2];
      const newRaw = r.raw.slice(0, r.raw.length - oldBase.length) + newBase;
      const after = before.replace(tokenRe(r.raw), newRaw);
      if (after === before) throw new Error(`${file}:${r.line} could not be changed.`);
      doc.parts[i * 2] = after;
      edits.push({ index: i, line: i + 1, before, after });
    }
    plan.push({ file, doc, edits });
  }
  return plan;
}

export async function applyPlan(root, plan) {
  for (const p of plan) await writeLines(path.join(root, p.file), p.doc);
  return plan.flatMap(p => p.edits.map(e => ({ file: p.file, line: e.line, before: e.before, after: e.after })));
}

/** Puts recorded edits back. Checks every line first; writes nothing if one is missing. */
export async function revertEdits(root, edits) {
  const byFile = new Map();
  for (const e of edits) { if (!byFile.has(e.file)) byFile.set(e.file, []); byFile.get(e.file).push(e); }
  const docs = [];
  const missing = [];
  for (const [file, es] of byFile) {
    const doc = await readLines(path.join(root, file));
    for (const e of es) {
      let i = nearest(doc.parts, e.line, l => l === e.after);
      if (i === -1) { for (let j = 0; j * 2 < doc.parts.length; j++) if (doc.parts[j * 2] === e.after) { i = j; break; } }
      if (i === -1) missing.push(`${file}:${e.line}`);
      else doc.parts[i * 2] = e.before;
    }
    docs.push([file, doc]);
  }
  if (missing.length) throw new Error(`These lines were edited since, so nothing was undone: ${missing.join(', ')}. Change them back by hand, or edit them to use the old name.`);
  for (const [file, doc] of docs) await writeLines(path.join(root, file), doc);
}
