/**
 * The campaign page's hero cards as two plain files the page can load (2026-12-03):
 * `/campaign-reference/hero-cards.js` and `/campaign-reference/hero-cards.css`.
 *
 * The page (`public/campaign-reference/Main.dc.html`) is copied to the build as it is and never goes through Vite, so
 * the cards (src/surfaces/campaign-page/heroCards.tsx, drawn with the Founder dashboard's own parts) are bundled here
 * with esbuild, React and all, the way the upload compression's files are (compression/build.mjs): served on the fly
 * while developing, written into the build when it is made.
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const ENTRY = fileURLToPath(new URL('../src/surfaces/campaign-page/heroCards.tsx', import.meta.url));
const SHARED = fileURLToPath(new URL('../../shared/src/index.ts', import.meta.url));
const FILES = { js: 'campaign-reference/hero-cards.js', css: 'campaign-reference/hero-cards.css' };

/** The cards' script and stylesheet, as text. */
export async function bundleHeroCards() {
  const result = await build({
    entryPoints: [ENTRY],
    bundle: true,
    write: false,
    outdir: 'hero-cards',
    entryNames: 'hero-cards',
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    jsx: 'automatic',
    minify: true,
    alias: { '@proovd/shared': SHARED },
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"production"' },
    // The cards' pictures are the app's own files, which the page's host already serves.
    external: ['/assets/*', '/fonts/*'],
    logLevel: 'silent',
  });
  const out = { js: '', css: '' };
  for (const file of result.outputFiles) {
    if (file.path.endsWith('.js')) out.js = file.text;
    else if (file.path.endsWith('.css')) out.css = file.text;
  }
  return out;
}

export function campaignHeroCards() {
  return {
    name: 'proovd-campaign-hero-cards',
    configureServer(server) {
      let pending = null;
      // Any change to the app's code may change a card: build again on the next request.
      server.watcher.on('change', () => { pending = null; });
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0];
        const kind = path === '/' + FILES.js ? 'js' : path === '/' + FILES.css ? 'css' : null;
        if (!kind) return next();
        try {
          pending ??= bundleHeroCards();
          const files = await pending;
          res.setHeader('Content-Type', kind === 'js' ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(files[kind]);
        } catch (error) {
          pending = null;
          next(error);
        }
      });
    },
    async generateBundle() {
      const files = await bundleHeroCards();
      this.emitFile({ type: 'asset', fileName: FILES.js, source: files.js });
      this.emitFile({ type: 'asset', fileName: FILES.css, source: files.css });
    },
  };
}
