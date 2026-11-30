/**
 * Serves the derived pictures (pictures.mjs) while developing, and writes them into the build,
 * at the addresses the app already uses. Same shape as the upload-compression plugin beside it.
 */
import { fileURLToPath } from 'node:url';
import { DERIVED, renderDerived, sourceStamp } from './pictures.mjs';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPE = { webp: 'image/webp', png: 'image/png' };

export function derivedPictures() {
  return {
    name: 'proovd-derived-pictures',
    configureServer(server) {
      const cache = new Map();
      server.middlewares.use(async (req, res, next) => {
        const address = decodeURIComponent((req.url || '').split('?')[0]);
        if (!DERIVED[address]) return next();
        try {
          const stamp = await sourceStamp(address, PUBLIC);
          const hit = cache.get(address);
          const body = hit && hit.stamp === stamp ? hit.body : await renderDerived(address, PUBLIC);
          cache.set(address, { stamp, body });
          res.setHeader('Content-Type', TYPE[address.split('.').pop()] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(body);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const address of Object.keys(DERIVED)) {
        this.emitFile({ type: 'asset', fileName: address.slice(1), source: await renderDerived(address, PUBLIC) });
      }
    },
  };
}
