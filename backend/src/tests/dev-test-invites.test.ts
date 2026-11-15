/**
 * The development-only test-invite route: mounted in development, absent
 * everywhere else, and what it returns is a real, working invitation.
 */
import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { startHarness, type Harness } from './app-harness.js';
import { DEV_TEST_INVITE_PATH, devApproveReviewPath } from '../routes/dev-test-invites.js';
import { addFounder } from '../founders/mutations.js';
import { createAuditWriter } from '../auth/audit.js';
import { eq } from 'drizzle-orm';
import { founderProspects } from '../db/schema/invitations.js';

let h: Harness | null = null;

afterEach(async () => {
  await h?.stop();
  h = null;
});

describe('POST /api/dev/founder-test-invite', () => {
  it('creates a fresh, working Founder invite in development', async () => {
    h = await startHarness({ nodeEnv: 'development' }, 'dev-test-invites');

    const first = await request(h.app)
      .post(DEV_TEST_INVITE_PATH)
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(first.status).toBe(201);
    expect(first.body.path).toBe(`/draft/${encodeURIComponent(first.body.token)}`);

    // The link is a real one: the invite landing reads it.
    const landing = await request(h.app).get(`/api/draft/${encodeURIComponent(first.body.token)}`);
    expect(landing.status).toBe(200);
    expect(landing.body.productName).toBe('Maya Labs');
    expect(landing.body.viewsCount).toBe(24_800);

    // Every call is a new Founder with its own link.
    const second = await request(h.app)
      .post(DEV_TEST_INVITE_PATH)
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(second.status).toBe(201);
    expect(second.body.prospectId).not.toBe(first.body.prospectId);
    expect(second.body.token).not.toBe(first.body.token);

    // A name can be asked for; the address stays a fake one.
    const named = await request(h.app)
      .post(DEV_TEST_INVITE_PATH)
      .set('Origin', 'http://localhost:3000')
      .send({ name: '  Mohab ' });
    expect(named.status).toBe(201);
    const [prospect] = await h.db
      .select({ legalName: founderProspects.legalName, email: founderProspects.email })
      .from(founderProspects)
      .where(eq(founderProspects.id, named.body.prospectId));
    expect(prospect?.legalName).toBe('Mohab');
    expect(prospect?.email).toMatch(/^mohab\.test\..+@example\.com$/);

    // The local approval shortcut stands in for the Admin's decision on a test Founder…
    const approve = await request(h.app)
      .post(devApproveReviewPath(first.body.campaignId))
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(approve.status).toBe(200);
    expect(approve.body.review.outcome).toBe('approved');
    expect(approve.body.alreadyApproved).toBe(false);

    // …and a second press changes nothing.
    const again = await request(h.app)
      .post(devApproveReviewPath(first.body.campaignId))
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(again.status).toBe(200);
    expect(again.body.alreadyApproved).toBe(true);

    // A Founder that did not come from a test invite is refused.
    const real = await addFounder(
      { db: h.db, audit: createAuditWriter(h.db) },
      { legalName: 'Real Founder', email: `real.${Date.now()}@example.com`, invitationSource: 'Event' },
      { actor: 'user:test', mfaContext: 'test', reauthContext: 'test' },
    );
    const refused = await request(h.app)
      .post(devApproveReviewPath(real.campaignId))
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(refused.status).toBe(403);
  }, 180_000);

  it('does not exist outside development', async () => {
    h = await startHarness({}, 'dev-test-invites-off');
    const res = await request(h.app)
      .post(DEV_TEST_INVITE_PATH)
      .set('Origin', 'http://localhost:3000')
      .send({});
    expect(res.status).toBe(404);
  }, 180_000);
});
