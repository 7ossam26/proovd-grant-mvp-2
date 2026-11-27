import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bundleCompression } from '../../frontend/compression/build.mjs';

const target = process.argv[2];
if (!target) throw Error('Supply an output HTML path.');
const [page, worker, script] = await Promise.all([
  readFile(new URL('batch.html', import.meta.url), 'utf8'),
  bundleCompression('worker'),
  build({
    entryPoints: [fileURLToPath(new URL('batch.js', import.meta.url))],
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    platform: 'browser',
  }),
]);
const codec = worker.replace(/<\/script/gi, '<\\/script');
const js = script.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile(
  target,
  page.replace('<!--BATCH_SCRIPT-->', () => `<script id="codec">${codec}</script><script>${js}</script>`),
);
