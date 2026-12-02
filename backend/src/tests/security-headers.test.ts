import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createSecurityHeaders } from '../security-headers.js';
import { unconfiguredStorage } from '../storage/object-storage.js';

function appWithSecurityHeaders() {
  const app = express();
  app.use(createSecurityHeaders(unconfiguredStorage));
  app.get('*path', (_req, res) => res.send('ok'));
  return app;
}

describe('security headers', () => {
  it('allows the self-contained upload worker to run WebAssembly in isolation', async () => {
    const app = appWithSecurityHeaders();
    const worker = await request(app).get('/image-compression/worker.js');
    expect(worker.headers['content-security-policy']).toBe("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'");
    const page = await request(app).get('/admin');
    expect(page.headers['content-security-policy']).not.toContain('wasm-unsafe-eval');
  });
  it('allows the supplied final dashboard to execute its embedded code', async () => {
    const response = await request(appWithSecurityHeaders()).get('/founder-dashboard-final.html');

    expect(response.status).toBe(200);
    expect(response.headers['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
    expect(response.headers['content-security-policy']).toContain("script-src-attr 'unsafe-inline'");
    expect(response.headers['content-security-policy']).toContain("style-src 'self' 'unsafe-inline'");
  });

  it('does not weaken the policy for the rest of the application', async () => {
    const response = await request(appWithSecurityHeaders()).get('/campaigns/example/home');

    expect(response.status).toBe(200);
    expect(response.headers['content-security-policy']).toContain("script-src 'self'");
    expect(response.headers['content-security-policy']).toContain("script-src-attr 'none'");
    expect(response.headers['content-security-policy']).not.toContain(
      "script-src 'self' 'unsafe-inline'",
    );
  });

  it('lets an affiliate’s videos play in their platforms’ own players, and nothing else be framed', async () => {
    const response = await request(appWithSecurityHeaders()).get('/campaigns/example/setup/creator-matches');
    const policy = String(response.headers['content-security-policy']);

    expect(policy).toContain("frame-src 'self' https://www.youtube-nocookie.com https://www.tiktok.com https://www.instagram.com https://open.spotify.com https://embed.podcasts.apple.com");
    expect(policy).toContain("img-src 'self' data: https://i.ytimg.com https://*.mzstatic.com https://i.scdn.co https://pbs.twimg.com");
    expect(policy).toContain("media-src 'self' data: https:");
    // A community post's video from its page can be Vimeo's (2026-12-02): its player and its stills.
    expect(policy.split(';').find(rule => rule.trim().startsWith('frame-src'))).toContain('https://player.vimeo.com');
    expect(policy.split(';').find(rule => rule.trim().startsWith('img-src'))).toContain('https://i.vimeocdn.com');
    expect(policy).toContain("default-src 'self'");
    // The supplied dashboard is a document of its own and frames nothing.
    const dashboard = await request(appWithSecurityHeaders()).get('/founder-dashboard-final.html');
    expect(String(dashboard.headers['content-security-policy'])).not.toContain('youtube');
  });
});
