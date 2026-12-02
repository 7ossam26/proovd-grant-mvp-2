import helmet from 'helmet';
import type { RequestHandler } from 'express';
import type { ObjectStorage } from './storage/object-storage.js';

const FINAL_FOUNDER_DASHBOARD_PATH = '/founder-dashboard-final.html';

/** Helmet's defaults, plus the exact origin used by direct browser uploads. */
export function createSecurityHeaders(storage: ObjectStorage): RequestHandler {
  const browserUploadOrigin = storage.browserUploadOrigin;
  const connectSrc = ["'self'", ...(browserUploadOrigin ? [browserUploadOrigin] : [])];
  // An affiliate's videos (2026-11-19): a Founder plays the three Admin chose in each platform's own player,
  // and a video's still is its platform's own picture (YouTube's, Apple's, Spotify's). These origins and no others;
  // the rest stays same-origin.
  const frameSrc = ["'self'", 'https://www.youtube-nocookie.com', 'https://www.tiktok.com', 'https://www.instagram.com', 'https://open.spotify.com', 'https://embed.podcasts.apple.com', 'https://www.loom.com', 'https://player.vimeo.com'];
  const imgSrc = ["'self'", 'data:', 'https://i.ytimg.com', 'https://*.mzstatic.com', 'https://i.scdn.co', 'https://pbs.twimg.com', 'https://i.vimeocdn.com', 'blob:'];

  const standardHeaders = helmet({
    contentSecurityPolicy: {
      directives: {
        // Uploads go directly from Fetch to the presigned R2 URL. Without
        // this explicit source, Helmet's default-src 'self' blocks the PUT
        // in the browser before R2's CORS policy can even evaluate it.
        connectSrc,
        frameSrc,
        imgSrc,
        mediaSrc: ["'self'", 'data:', 'https:', 'blob:'],
      },
    },
  });

  // The final dashboard supplied by the project is a standalone HTML document
  // with its CSS, GSAP bundle, and application code embedded inline. Permit
  // those inline blocks only for that exact file; every SPA and API response
  // continues to receive Helmet's stricter default policy above.
  const finalDashboardHeaders = helmet({
    contentSecurityPolicy: {
      directives: {
        connectSrc,
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  });

  return (req, res, next) => {
    if (req.path === '/image-compression/worker.js') {
      return standardHeaders(req, res, () => {
        // The worker contains its own WebP WASM and runs without network access.
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'");
        next();
      });
    }
    const headers = req.path === FINAL_FOUNDER_DASHBOARD_PATH ? finalDashboardHeaders : standardHeaders;
    headers(req, res, next);
  };
}
