/**
 * Permanent affiliate deletion (2026-11-16): the Affiliates tab's bulk delete
 * calls `DELETE /api/admin/creators/:prospectId` once per affiliate.
 *
 * The affiliate here is real: set for a Founder, invited, and given an account
 * through the designed onboarding, so the graph being deleted is the one a
 * real affiliate leaves. The Founder and their campaign must survive it.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedAdminReauthWindow } from '../settings/service.js';
import { setDigestPreference } from '../notifications/preferences.js';
import { startHarness, type Harness } from './app-harness.js';
import { createAdmin, TEST_PASSWORD, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'affiliate-hard-delete');
  admin = await createAdmin(h, 'affiliate-hard-delete-admin');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** A Founder who has submitted their application: the campaign an affiliate is set for. */
async function founderCampaign(): Promise<string> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `hard-delete-founder-${randomUUID()}@example.com`,
      businessName: 'Clipline',
      location: 'WA',
      invitationSource: 'introduced by a mutual contact',
      internalOwner: 'Ada Admin',
      whatWeUnderstood: 'Clipline turns long streams into short clips.',
      whyInvited: 'Streamers already share its clips.',
      expectedSetupTime: 'About two hours.',
      campaignType: 'pre_build',
    })
    .expect(201);
  const raw = /http:\/\/localhost:3000\/draft\/([A-Za-z0-9_-]+)/.exec(h.sentEmails.messages[before]!.text)![1]!;
  await request(h.app).get(`/api/draft/${raw}`).expect(200);
  await request(h.app)
    .patch(`/api/draft/${raw}/vetting`)
    .send({
      selectedType: 'pre_build',
      problem: 'Streamers spend hours scrubbing old VODs.',
      solution: 'Clipline finds the best moments and cuts clips.',
      competition: 'Editing by hand.',
    })
    .expect(200);
  await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201);
  return created.body.campaignId as string;
}

/** An affiliate set for that campaign, invited, and with an account of their own. */
async function onboardedAffiliate(campaignId: string, handle: string) {
  const email = `${handle}-${randomUUID()}@example.com`;
  const added = await request(h.app)
    .post('/api/admin/creators')
    .set('cookie', admin.cookie)
    .send({ legalName: 'Maya Speaks', publicHandle: handle, email, platform: 'youtube' })
    .expect(201);
  const prospectId = added.body.prospectId as string;
  await request(h.app)
    .post(`/api/admin/campaigns/${campaignId}/matches`)
    .set('cookie', admin.cookie)
    .send({ prospectId, percent: 30 })
    .expect(201);
  const link = await request(h.app)
    .post(`/api/admin/creators/${prospectId}/invitation-link`)
    .set('cookie', admin.cookie)
    .send({})
    .expect(201);
  const token = String(link.body.url).split('/').pop()!;
  await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  const account = await request(h.app)
    .post(`/api/affiliate-invitation/${token}/account`)
    .send({ password: TEST_PASSWORD })
    .expect(201);
  return { prospectId, email, userId: account.body.userId as string, associationId: link.body.associationId as string };
}

const remove = (prospectId: string, confirmation: string, reason = 'Disposable test affiliate.') =>
  request(h.app).delete(`/api/admin/creators/${prospectId}`).set('cookie', admin.cookie).send({ confirmation, reason });

async function countsFor(prospectId: string, associationId: string, userId: string, campaignId: string) {
  const counts = await h.pool.query<Record<string, number>>(
    `SELECT
       (SELECT count(*)::int FROM affiliate_prospects WHERE id = $1) AS prospects,
       (SELECT count(*)::int FROM campaign_affiliate_associations WHERE id = $2 OR prospect_id = $1) AS associations,
       (SELECT count(*)::int FROM affiliate_signup_profiles WHERE prospect_id = $1) AS profiles,
       (SELECT count(*)::int FROM affiliate_match_decisions WHERE association_id = $2) AS decisions,
       (SELECT count(*)::int FROM secure_tokens WHERE association_id = $2) AS tokens,
       (SELECT count(*)::int FROM audit_events WHERE target_id IN ($1::text, $2::text)) AS audits,
       (SELECT count(*)::int FROM "user" WHERE id = $3) AS users,
       (SELECT count(*)::int FROM "session" WHERE user_id = $3) AS sessions,
       (SELECT count(*)::int FROM campaigns WHERE id = $4) AS campaigns`,
    [prospectId, associationId, userId, campaignId],
  );
  return counts.rows[0]!;
}

describe('permanent affiliate deletion', () => {
  it('requires the typed confirmation and a reason, then removes the whole affiliate and keeps the Founder', async () => {
    const campaignId = await founderCampaign();
    const { prospectId, email, userId, associationId } = await onboardedAffiliate(campaignId, 'deleteme');

    const before = await countsFor(prospectId, associationId, userId, campaignId);
    expect(before).toMatchObject({ prospects: 1, associations: 1, profiles: 1, users: 1, campaigns: 1 });
    expect(before['tokens']).toBeGreaterThan(0);

    expect((await remove(prospectId, 'wrong@example.com').expect(400)).body.error).toBe('invalid_request');
    await remove(prospectId, email, '   ').expect(400);
    await request(h.app).get(`/api/admin/creators/${prospectId}/matches`).set('cookie', admin.cookie).expect(200);

    const deleted = await remove(prospectId, `  ${email.toUpperCase()} `).expect(200);
    expect(deleted.body).toMatchObject({ deleted: true, email, associationCount: 1, deletedAccount: true });
    expect(deleted.body.deletedRows).toBeGreaterThan(5);

    expect(await countsFor(prospectId, associationId, userId, campaignId)).toEqual({
      prospects: 0,
      associations: 0,
      profiles: 0,
      decisions: 0,
      tokens: 0,
      audits: 0,
      users: 0,
      sessions: 0,
      campaigns: 1,
    });

    // Proof the control was used, without the person in it.
    const trail = await h.pool.query<{ actor: string; internal_reason: string; new_value: unknown }>(
      `SELECT actor, internal_reason, new_value FROM audit_events WHERE action = 'affiliate.hard_deleted'`,
    );
    expect(trail.rows).toEqual([
      { actor: `user:${admin.id}`, internal_reason: 'Disposable test affiliate.', new_value: { deleted_rows: deleted.body.deletedRows } },
    ]);

    await remove(prospectId, email).expect(404);
    await request(h.app).get(`/api/admin/creators/${prospectId}/matches`).set('cookie', admin.cookie).expect(404);
    const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
    expect((directory.body.affiliates as { prospectId: string }[]).map((row) => row.prospectId)).not.toContain(prospectId);
    await request(h.app).get(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).expect(200);
  }, 60_000);

  it('confirms by handle when no email is on file', async () => {
    const added = await request(h.app)
      .post('/api/admin/creators')
      .set('cookie', admin.cookie)
      .send({ legalName: 'No Email', publicHandle: 'noemail', email: `noemail-${randomUUID()}@example.com` })
      .expect(201);
    const prospectId = added.body.prospectId as string;
    await h.pool.query('UPDATE affiliate_prospects SET email = NULL WHERE id = $1', [prospectId]);

    await remove(prospectId, 'somebody-else').expect(400);
    const deleted = await remove(prospectId, 'NoEmail').expect(200);
    expect(deleted.body).toMatchObject({ deleted: true, email: null, associationCount: 0, deletedAccount: false });
  });

  it('refuses, and deletes nothing, when protected history hangs off the affiliate', async () => {
    const campaignId = await founderCampaign();
    const { prospectId, email, userId, associationId } = await onboardedAffiliate(campaignId, 'protected');
    // A digest choice keeps an insert-only history that refuses DELETE.
    await setDigestPreference(h.db, { audience: 'affiliate', userId }, 'weekly');

    const refused = await remove(prospectId, email).expect(409);
    expect(refused.body).toMatchObject({ error: 'deletion_blocked', title: 'That affiliate was not deleted' });
    expect(await countsFor(prospectId, associationId, userId, campaignId)).toMatchObject({
      prospects: 1,
      associations: 1,
      profiles: 1,
      users: 1,
      campaigns: 1,
    });
  }, 60_000);

  it('answers an unknown or malformed address with a 404', async () => {
    await remove(randomUUID(), 'anyone@example.com').expect(404);
    await remove('not-an-id', 'anyone@example.com').expect(404);
  });
});
