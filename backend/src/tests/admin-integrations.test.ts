/**
 * The Apify token Admin can change in the panel (2026-11-30, `integrations/apify-token.ts`): the one saved there runs
 * the account imports in place of the server's, it is checked with Apify before it is kept, it is kept encrypted, and
 * nothing hands it back. Apify itself is stood in for: no request leaves the test.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { startHarness, type Harness } from './app-harness.js';
import { createAdmin, type AdminSession } from './admin-session.js';
import { auditEvents } from '../db/schema/integrity.js';
import { integrationSecrets } from '../db/schema/integrations.js';
import { apifyTokens } from '../integrations/apify-token.js';
import { seedAdminReauthWindow } from '../settings/service.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'integrations');
  admin = await createAdmin(h, 'integrations-admin');
  // Changing it needs a recent sign-in, as every sensitive Admin write does.
  await seedAdminReauthWindow(h.db, 900);
}, 180_000);
afterAll(async () => {
  await h?.stop();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await h.db.delete(integrationSecrets);
});

const GOOD = 'apify_api_GOODtoken0123456789abcdWXYZ';
const OTHER = 'apify_api_OTHERtoken0123456789abcdQRST';
/** Apify as the test has it: it knows two tokens, each its own account. */
const apify: typeof fetch = async (_input, init) => {
  const auth = new Headers(init?.headers).get('authorization');
  const accounts: Record<string, string> = { [`Bearer ${GOOD}`]: 'proovd-team', [`Bearer ${OTHER}`]: 'server-account' };
  const account = auth ? accounts[auth] : undefined;
  return account
    ? new Response(JSON.stringify({ data: { username: account } }), { status: 200, headers: { 'content-type': 'application/json' } })
    : new Response('{}', { status: 401 });
};
const SECRET = 'a-test-auth-secret-of-at-least-thirty-two-characters';

describe('the Apify token Admin can change', () => {
  it('runs on the server’s token until one is saved here, checks a new one with Apify, and keeps it encrypted', async () => {
    const tokens = apifyTokens(h.db, SECRET, apify, { APIFY_TIKTOK_FREE_TOKEN: OTHER });
    expect(await tokens.current()).toBe(OTHER);
    expect(await tokens.status()).toMatchObject({ source: 'server', last4: 'QRST', account: 'server-account', serverToken: true, unreadable: false });

    // Not a token, and one Apify refuses: nothing is kept.
    expect(await tokens.save({ token: 'not a token', actor: 'user:a', actorName: 'Ada', reauthContext: 'x' })).toMatchObject({ ok: false, code: 'invalid_value' });
    expect(await tokens.save({ token: 'apify_api_unknown0123456789abcdefgh', actor: 'user:a', actorName: 'Ada', reauthContext: 'x' })).toMatchObject({ ok: false, code: 'refused' });
    expect(await h.db.select().from(integrationSecrets)).toEqual([]);

    const saved = await tokens.save({ token: `  ${GOOD}  `, actor: 'user:a', actorName: 'Ada', reauthContext: 'session_established_at=now' });
    expect(saved).toMatchObject({ ok: true, status: { source: 'admin', last4: 'WXYZ', account: 'proovd-team', savedBy: 'Ada', serverToken: true } });
    expect(await tokens.current()).toBe(GOOD);
    expect(await tokens.adminToken()).toBe(GOOD);
    // Never kept as written, and the trail has its last four characters and nothing more.
    const [row] = await h.db.select().from(integrationSecrets);
    expect(row!.sealed).not.toContain(GOOD);
    expect(row!.sealed).not.toContain('GOODtoken');
    const trail = await h.db.select().from(auditEvents).where(eq(auditEvents.action, 'integration.apify_token_saved'));
    expect(trail).toHaveLength(1);
    expect(JSON.stringify(trail[0])).not.toContain('GOODtoken');
    expect(trail[0]!.newValue).toEqual({ last4: 'WXYZ', account: 'proovd-team' });

    // Under a different server secret it can't be opened: the server's own is used, and the panel is told.
    const elsewhere = apifyTokens(h.db, SECRET + '-changed', apify, { APIFY_TIKTOK_FREE_TOKEN: OTHER });
    expect(await elsewhere.current()).toBe(OTHER);
    expect(await elsewhere.adminToken()).toBeUndefined();
    expect(await elsewhere.status()).toMatchObject({ source: 'server', unreadable: true });

    // Cleared: back on the server's.
    expect((await tokens.clear({ actor: 'user:a', reauthContext: 'x' })).status).toMatchObject({ source: 'server', last4: 'QRST' });
    expect(await tokens.current()).toBe(OTHER);
    expect(await h.db.select().from(auditEvents).where(eq(auditEvents.action, 'integration.apify_token_cleared'))).toHaveLength(1);
  });

  it('says so when there is no token at all', async () => {
    const tokens = apifyTokens(h.db, SECRET, apify, {});
    expect(await tokens.current()).toBeUndefined();
    expect(await tokens.status()).toEqual({ source: 'none', last4: null, account: null, savedAt: null, savedBy: null, serverToken: false, unreadable: false });
  });

  it('is an Admin’s to read and change, and never hands the token back', async () => {
    await request(h.app).get('/api/admin/integrations/apify').expect(401);
    vi.stubGlobal('fetch', apify);
    const read = await request(h.app).get('/api/admin/integrations/apify').set('cookie', admin.cookie).expect(200);
    expect(read.body.apify).toHaveProperty('source');
    expect((await request(h.app).put('/api/admin/integrations/apify').set('cookie', admin.cookie).send({ token: 'nope' }).expect(400)).body.error).toBe('invalid_value');
    const saved = await request(h.app).put('/api/admin/integrations/apify').set('cookie', admin.cookie).send({ token: GOOD }).expect(200);
    expect(saved.body.apify).toMatchObject({ source: 'admin', last4: 'WXYZ', account: 'proovd-team' });
    expect(JSON.stringify(saved.body)).not.toContain('GOODtoken');
    const again = await request(h.app).get('/api/admin/integrations/apify').set('cookie', admin.cookie).expect(200);
    expect(JSON.stringify(again.body)).not.toContain('GOODtoken');
    expect((await request(h.app).delete('/api/admin/integrations/apify').set('cookie', admin.cookie).expect(200)).body.apify.source).not.toBe('admin');
  });
});
