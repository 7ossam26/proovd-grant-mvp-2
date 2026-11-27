/**
 * A profile picture Admin prepares for the Founder (2026-11-16): set, replaced
 * and removed from the Admin panel, offered to the Founder through their
 * details, held to the Founder's own photo rule, and cleared with the record.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, asc, eq, inArray } from 'drizzle-orm';

import { auditEvents } from '../db/schema/integrity.js';
import { campaignDrafts } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { sweepUnclaimedDrafts } from '../invitations/retention.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, createSignedInUser, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'founder-avatar-suggestion');
  admin = await createAdmin(h, 'avatar-suggestion');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** Two tiny pictures in the shape the browser sends: square photos as data URLs. */
const PICTURE_A = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const PICTURE_B = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQg=';

/** A Founder with a sent invitation nobody has opened yet. */
async function invited(): Promise<{ draftId: string; campaignId: string; raw: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Maya Okafor',
      email: `avatar-suggestion-${randomUUID()}@example.com`,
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
  return { draftId: created.body.draftId as string, campaignId: created.body.campaignId as string, raw };
}

/** The Founder answers and submits, which claims the draft and signs them in. */
async function submitted(raw: string): Promise<string> {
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
  return cookiesOf(await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201));
}

const path = (draftId: string) => `/api/admin/founders/${draftId}/avatar-suggestion`;
const put = (draftId: string, body: Record<string, unknown>) =>
  request(h.app).put(path(draftId)).set('cookie', admin.cookie).send(body);

async function stored(draftId: string) {
  const [draft] = await h.db
    .select({ staged: campaignDrafts.prefillAvatarSuggestion })
    .from(campaignDrafts)
    .where(eq(campaignDrafts.id, draftId));
  const [claim] = await h.db
    .select({ suggestion: founderClaimProfiles.avatarSuggestion, avatar: founderClaimProfiles.avatar })
    .from(founderClaimProfiles)
    .where(eq(founderClaimProfiles.draftId, draftId));
  return { staged: draft?.staged ?? null, claim: claim ?? null };
}

describe('a profile picture Admin prepares for the Founder (2026-11-16)', () => {
  it('waits on the draft until the invitation is opened, moves to the claim profile, and is offered to the Founder', async () => {
    const { draftId, campaignId, raw } = await invited();

    expect((await request(h.app).get(path(draftId)).set('cookie', admin.cookie).expect(200)).body).toEqual({ avatarSuggestion: null });
    expect((await put(draftId, { image: PICTURE_A }).expect(200)).body).toEqual({ avatarSuggestion: PICTURE_A });
    expect(await stored(draftId)).toEqual({ staged: PICTURE_A, claim: null });
    const directoryAvatar = async () => {
      const directory = await request(h.app).get('/api/admin/founders').set('cookie', admin.cookie).expect(200);
      return directory.body.founders.find((row: { draftId: string }) => row.draftId === draftId)?.avatar;
    };
    expect(await directoryAvatar()).toBe(PICTURE_A);
    expect((await request(h.app).get(path(draftId)).set('cookie', admin.cookie).expect(200)).body.avatarSuggestion).toBe(PICTURE_A);

    // Opening the invitation and submitting creates the claim profile; the picture moves with the prefill.
    const founder = await submitted(raw);
    expect(await stored(draftId)).toMatchObject({ staged: null, claim: { suggestion: PICTURE_A } });
    const details = (await request(h.app).get(`/api/founder/campaigns/${campaignId}/details`).set('cookie', founder).expect(200)).body.details;
    expect(details.avatarSuggestion).toBe(PICTURE_A);

    // Choosing it saves it as the Founder's own picture, through the path they already use.
    await request(h.app).patch(`/api/founder/campaigns/${campaignId}/details`).set('cookie', founder).send({ avatar: PICTURE_A }).expect(200);
    expect((await stored(draftId)).claim).toEqual({ suggestion: PICTURE_A, avatar: PICTURE_A });

    // Replaced, then removed — on the claim profile now, never back on the draft.
    expect((await put(draftId, { image: PICTURE_B }).expect(200)).body.avatarSuggestion).toBe(PICTURE_B);
    expect(await directoryAvatar()).toBe(PICTURE_A);
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/details`).set('cookie', founder).expect(200)).body.details.avatarSuggestion).toBe(PICTURE_B);
    expect((await request(h.app).delete(path(draftId)).set('cookie', admin.cookie).expect(200)).body).toEqual({ avatarSuggestion: null });
    expect(await stored(draftId)).toEqual({ staged: null, claim: { suggestion: null, avatar: PICTURE_A } });
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/details`).set('cookie', founder).expect(200)).body.details.avatarSuggestion).toBeNull();

    // Saving what is already there, or removing what is gone, records nothing more.
    await request(h.app).delete(path(draftId)).set('cookie', admin.cookie).expect(200);

    const trail = await h.db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.targetId, draftId), inArray(auditEvents.action, ['founder.avatar_suggestion_uploaded', 'founder.avatar_suggestion_removed'])))
      .orderBy(asc(auditEvents.createdAt));
    expect(trail.map((row) => [row.action, row.priorValue, row.newValue])).toEqual([
      ['founder.avatar_suggestion_uploaded', { avatarSuggestion: null }, { avatarSuggestion: 'uploaded picture' }],
      ['founder.avatar_suggestion_uploaded', { avatarSuggestion: 'uploaded picture' }, { avatarSuggestion: 'uploaded picture' }],
      ['founder.avatar_suggestion_removed', { avatarSuggestion: 'uploaded picture' }, { avatarSuggestion: 'removed' }],
    ]);
    expect(trail.map((row) => row.internalReason)).toEqual([
      'Admin uploaded a profile picture for the Founder to choose on their profile picture step.',
      'Admin replaced the profile picture prepared for the Founder.',
      'Admin removed the profile picture prepared for the Founder.',
    ]);
    expect(trail.every((row) => row.actor === `user:${admin.id}`)).toBe(true);
    // The picture itself is never in the trail.
    expect(JSON.stringify(trail)).not.toContain('data:image');
  });

  it('refuses what a Founder photo could not be, an unknown invitation, anyone but an Admin, and a stale session', async () => {
    const { draftId } = await invited();
    for (const body of [
      { image: 'preset:07' },
      { image: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
      { image: `data:image/png;base64,${'A'.repeat(200_000)}` },
      { image: 'https://example.com/me.png' },
      { image: 42 },
      {},
    ]) {
      expect((await put(draftId, body).expect(400)).body.error).toBe('invalid_value');
    }
    expect(await stored(draftId)).toEqual({ staged: null, claim: null });

    await put(randomUUID(), { image: PICTURE_A }).expect(404);
    await put('not-an-id', { image: PICTURE_A }).expect(404);
    await request(h.app).get(path(randomUUID())).set('cookie', admin.cookie).expect(404);

    await request(h.app).put(path(draftId)).send({ image: PICTURE_A }).expect(401);
    const founder = await createSignedInUser(h, 'founder', 'avatar-suggestion-founder');
    await request(h.app).put(path(draftId)).set('cookie', founder.cookie).send({ image: PICTURE_A }).expect(403);
    await request(h.app).get(path(draftId)).set('cookie', founder.cookie).expect(403);

    // A write needs a recent sign-in, as the record's other writes do; a read does not.
    const stale = await createAdmin(h, 'avatar-suggestion-stale');
    await h.pool.query(`UPDATE "session" SET created_at = now() - interval '2 hours' WHERE user_id = $1`, [stale.id]);
    expect((await request(h.app).put(path(draftId)).set('cookie', stale.cookie).send({ image: PICTURE_A }).expect(403)).body.error).toBe('reauthentication_required');
    expect((await request(h.app).delete(path(draftId)).set('cookie', stale.cookie).expect(403)).body.error).toBe('reauthentication_required');
    await request(h.app).get(path(draftId)).set('cookie', stale.cookie).expect(200);
    expect(await stored(draftId)).toEqual({ staged: null, claim: null });
  });

  it('is cleared when the record is anonymised, wherever it is held, and takes no picture after', async () => {
    // One never opened (the draft holds it), one opened but never claimed (the claim profile holds it).
    const unopened = await invited();
    await put(unopened.draftId, { image: PICTURE_A }).expect(200);
    const opened = await invited();
    await put(opened.draftId, { image: PICTURE_B }).expect(200);
    await request(h.app).get(`/api/draft/${opened.raw}/claim`).expect(200);
    expect(await stored(opened.draftId)).toMatchObject({ staged: null, claim: { suggestion: PICTURE_B } });

    const swept = await sweepUnclaimedDrafts(h.db, h.tokens, new Date(Date.now() + 60 * 86_400_000));
    expect(swept.draftIds).toEqual(expect.arrayContaining([unopened.draftId, opened.draftId]));
    expect(await stored(unopened.draftId)).toEqual({ staged: null, claim: null });
    expect(await stored(opened.draftId)).toEqual({ staged: null, claim: { suggestion: null, avatar: null } });

    for (const { draftId } of [unopened, opened]) {
      expect((await put(draftId, { image: PICTURE_A }).expect(422)).body.error).toBe('anonymised');
      expect((await request(h.app).get(path(draftId)).set('cookie', admin.cookie).expect(200)).body.avatarSuggestion).toBeNull();
    }
  });
});
