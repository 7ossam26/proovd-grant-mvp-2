import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

async function codecNotices() {
  const require = createRequire(import.meta.url);
  const files = [
    '@jsquash/webp/LICENSE',
    '@jsquash/webp/codec/LICENSE.codec.md',
    'upng-js/LICENSE',
    'pako/LICENSE',
    'omggif/omggif.js',
  ];
  const notices = await Promise.all(
    files.map(async (file) => {
      const contents = await readFile(require.resolve(file), 'utf8');
      return file.endsWith('.js') ? contents.match(/^(?:\/\/[^\n]*\n)+/)[0] : contents;
    }),
  );
  return '/*!\n' + notices.join('\n\n').replaceAll('*/', '* /') + '\n*/';
}

export async function bundleCompression(entry) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('./' + entry + '.js', import.meta.url))],
    bundle: true,
    write: false,
    platform: 'browser',
    format: entry === 'worker' ? 'iife' : 'esm',
    target: 'es2020',
    define: entry === 'worker' ? { 'import.meta.url': 'self.location.href' } : {},
    footer: entry === 'worker' ? { js: await codecNotices() } : {},
    minify: true,
    loader: { '.wasm': 'binary' },
  });
  return result.outputFiles[0].text;
}

export function compressionAssets() {
  const names = ['worker', 'client'];
  const path = (name) => 'image-compression/' + name + '.js';
  return {
    name: 'proovd-upload-compression',
    configureServer(server) {
      const cache = new Map();
      server.watcher.add(fileURLToPath(new URL('.', import.meta.url)));
      server.watcher.on('change', (file) => {
        if (file.startsWith(fileURLToPath(new URL('.', import.meta.url)))) cache.clear();
      });
      server.middlewares.use(async (req, res, next) => {
        const name = names.find((key) => req.url?.split('?')[0] === '/' + path(key));
        if (!name) return next();
        try {
          if (!cache.has(name)) cache.set(name, bundleCompression(name));
          const source = await cache.get(name);
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
          res.end(source);
        } catch (error) {
          cache.delete(name);
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const name of names) {
        this.emitFile({ type: 'asset', fileName: path(name), source: await bundleCompression(name) });
      }
    },
  };
}
