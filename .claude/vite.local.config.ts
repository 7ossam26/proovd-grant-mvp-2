// Local-only wrapper: port 3000 is used by another app on this machine, so the
// dev backend runs on 3100 and the Vite proxy has to follow it.
import base from '../frontend/vite.config';

const backend = 'http://localhost:3100';

// A second local name for the same dev server (2026-11-19): `admin.localhost:5173`. A browser keeps cookies per
// host, so the Admin can be signed in there while a Founder stays signed in at `localhost:5173`, in one browser.
// The dev backend only trusts requests that say they come from `localhost:5173`, so API calls made from the
// second name are passed on saying so. Local preview only: nothing here is part of the app or its build.
const SECOND_NAME = 'admin.localhost';
const api = {
  target: backend,
  configure: (proxy: { on: (event: 'proxyReq', handler: (proxyReq: { setHeader: (name: string, value: string) => void }, req: { headers: Record<string, string | string[] | undefined> }) => void) => void }) => {
    proxy.on('proxyReq', (proxyReq, req) => {
      if (String(req.headers.host ?? '').startsWith(SECOND_NAME)) proxyReq.setHeader('origin', 'http://localhost:5173');
    });
  },
};

export default {
  ...base,
  server: {
    ...(base as { server?: object }).server,
    proxy: { '/api': api, '/healthz': backend },
  },
};
