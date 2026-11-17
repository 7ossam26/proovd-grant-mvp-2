import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startHarness, type Harness } from './app-harness.js';
import { createAdmin, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'invite-prefill-limits');
  admin = await createAdmin(h, 'invite-prefill-limits-admin');
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

describe('the invite’s counts (2026-11-17)', () => {
  it('refuses a count larger than its column holds, saying so, instead of failing with a server error', async () => {
    const created = await request(h.app)
      .post('/api/admin/founders')
      .set('cookie', admin.cookie)
      .send({
        legalName: 'Big Numbers',
        preferredName: 'Big',
        email: `big-${randomUUID()}@example.com`,
        productName: 'Huge Reach',
        invitationSource: 'local acceptance test',
        internalOwner: 'Test Admin',
      })
      .expect(201);
    const { draftId } = created.body as { draftId: string };

    const refused = await request(h.app)
      .put(`/api/admin/founders/${draftId}/prefills`)
      .set('cookie', admin.cookie)
      .send({ viewsCount: 2_324_567_658 });
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.status).toBeLessThan(500);
    expect(JSON.stringify(refused.body)).toContain('can be at most 2,147,483,647');

    const saved = await request(h.app)
      .put(`/api/admin/founders/${draftId}/prefills`)
      .set('cookie', admin.cookie)
      .send({ viewsCount: 2_147_483_647 })
      .expect(200);
    expect(saved.body.prefills.viewsCount).toBe(2_147_483_647);
  }, 60_000);
});
