/**
 * Admin decides a handed-in post, and the campaign's sim day (2026-11-19).
 *
 *  - Accepting a post passes it (§17's own check), starts the campaign's sim at
 *    day 1, and tells the affiliate. A later accepted post leaves the day where
 *    Admin moved it.
 *  - The day moves only when Admin moves it: forward, back, to either end, and
 *    nowhere outside 1 to 14. Each move is in the audit trail.
 *  - Asking for a change needs saying what, and starts nothing.
 *  - A post is decided once.
 *  - Every read carries the day: Admin's two match reads, the Founder's posts
 *    read, and the affiliate's own, with their place among the campaign's
 *    matches in the order the Founder's list has them.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { campaigns } from '../db/schema/domain.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { auditEvents } from '../db/schema/integrity.js';
import { CAMPAIGN_RUN_DAYS } from '../campaign/logic.js';
import { SIM_DAYS } from '../campaign/sim.js';
import { FIRST_POST_CHECK_KEYS } from '../launch/logic.js';
import { POST_CHANGE_DETAIL_MAX } from '../affiliates/matches.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import type { PublicFetch } from '../affiliates/showcase.js';
import { POST_STILL_ASK_AGAIN_MS, keepMissingStills, postStillAddress } from '../live/post-stills.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

/* ── The platforms' stand-in, for an accepted post's still (`live/post-stills.ts`) ──
   Nothing here reaches the network. TikTok answers as it was seen to on 2026-11-20: a video's own answer names no
   still, and the creator's embedded profile lists their latest videos with a cover each. `platformsUp` is whether
   they answer at all. */
const STILL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkYPjPwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
const TIKTOK_VIDEO = '7300000000000000001';
const TIKTOK_COVER = 'https://p16-common-sign.tiktokcdn.com/obj/sim-cover~tplv-tiktokx-origin.image?x-signature=abc';
let platformsUp = true;
const platformPages = (): Record<string, string | Buffer> => ({
  'https://www.tiktok.com/embed/@simstill': `<html><body><script id="__FRONTITY_CONNECT_STATE__" type="application/json">${JSON.stringify({
    source: { data: { '/embed/@simstill': { userInfo: { uniqueId: 'simstill' }, videoList: [{ id: TIKTOK_VIDEO, desc: 'A post', originCoverUrl: TIKTOK_COVER }] } } },
  })}</script></body></html>`,
  [TIKTOK_COVER]: STILL,
});
const platforms: PublicFetch = async (url) => {
  const page = platformsUp ? url.startsWith('https://www.tiktok.com/oembed?') ? JSON.stringify({ type: 'video', html: '<iframe></iframe>' }) : platformPages()[url] : undefined;
  const bytes = page === undefined ? Buffer.alloc(0) : Buffer.isBuffer(page) ? page : Buffer.from(page);
  return {
    ok: page !== undefined,
    status: page === undefined ? 404 : 200,
    text: async () => bytes.toString('utf8'),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    headers: { get: () => null },
  };
};

beforeAll(async () => {
  h = await startHarness({ postStillFetch: platforms }, 'campaign-sim');
  admin = await createAdmin(h, 'campaign-sim');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/* ── Who is in a test ─────────────────────────────────────────────────────── */

/** A Founder who has submitted their application: a campaign of their own, and their session. */
async function founderCampaign(): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `sim-founder-${randomUUID()}@example.com`,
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
  const submitted = await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201);
  return { campaignId: created.body.campaignId as string, founderCookie: cookiesOf(submitted) };
}

interface Affiliate {
  prospectId: string;
  associationId: string;
  email: string;
  cookie: string;
}

const setMatch = (campaignId: string, prospectId: string, percent = 35) =>
  request(h.app).post(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).send({ prospectId, percent });

/** An affiliate Admin set for the campaign, through the designed onboarding to their own session. */
async function affiliateFor(campaignId: string, handle: string): Promise<Affiliate> {
  const email = `${handle}-${randomUUID()}@example.com`;
  const added = await request(h.app)
    .post('/api/admin/creators')
    .set('cookie', admin.cookie)
    .send({
      legalName: 'Maya Speaks',
      publicHandle: handle,
      email,
      platform: 'youtube',
      audienceSize: '250K subscribers',
      audienceNiche: 'Student finance',
      bio: 'Finance for students, in short videos.',
    })
    .expect(201);
  const prospectId = added.body.prospectId as string;
  const set = await setMatch(campaignId, prospectId).expect(201);
  const associationId = (set.body.matches as Array<{ prospectId: string; associationId: string }>).find(
    (match) => match.prospectId === prospectId,
  )!.associationId;
  const link = await request(h.app)
    .post(`/api/admin/creators/${prospectId}/invitation-link`)
    .set('cookie', admin.cookie)
    .send({})
    .expect(201);
  const token = String(link.body.url).split('/').pop()!;
  await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  await request(h.app).post(`/api/affiliate-invitation/${token}/account`).send({ password: TEST_PASSWORD }).expect(201);
  return { prospectId, associationId, email, cookie: await signInPlain(h, email) };
}

/** Both sides accept: the partnership is on, which is the state the code calls `matched`. */
async function bothAccept(campaignId: string, founderCookie: string, affiliate: Affiliate): Promise<void> {
  await request(h.app)
    .post(`/api/creator/matches/${affiliate.associationId}/decision`)
    .set('cookie', affiliate.cookie)
    .send({ decision: 'accept' })
    .expect(200);
  await request(h.app)
    .post(`/api/founder/campaigns/${campaignId}/matches/${affiliate.associationId}/decision`)
    .set('cookie', founderCookie)
    .send({ decision: 'accept' })
    .expect(200);
}

/** A campaign with one affiliate both sides accepted. */
async function partnership(handle: string): Promise<{ campaignId: string; founderCookie: string; affiliate: Affiliate }> {
  const { campaignId, founderCookie } = await founderCampaign();
  const affiliate = await affiliateFor(campaignId, handle);
  await bothAccept(campaignId, founderCookie, affiliate);
  return { campaignId, founderCookie, affiliate };
}

/** The affiliate hands in a post; its id. */
async function handIn(affiliate: Affiliate, url: string, channel = 'youtube'): Promise<string> {
  const handed = await request(h.app)
    .post(`/api/creator/matches/${affiliate.associationId}/posts`)
    .set('cookie', affiliate.cookie)
    .send({ url, channel })
    .expect(201);
  return handed.body.post.id as string;
}

/* ── The requests under test ──────────────────────────────────────────────── */

const decidePath = (submissionId: string) => `/api/admin/post-submissions/${submissionId}/decide`;
const decide = (submissionId: string, body: unknown, cookie = admin.cookie) =>
  request(h.app).post(decidePath(submissionId)).set('cookie', cookie).send(body as object);
const simDayPath = (campaignId: string) => `/api/admin/campaigns/${campaignId}/sim-day`;
const moveTo = (campaignId: string, day: unknown, cookie = admin.cookie) =>
  request(h.app).post(simDayPath(campaignId)).set('cookie', cookie).send({ day });

const adminMatches = (campaignId: string) =>
  request(h.app).get(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie);
const adminRecord = (prospectId: string) =>
  request(h.app).get(`/api/admin/creators/${prospectId}/matches`).set('cookie', admin.cookie);
const founderPosts = (campaignId: string, cookie: string) =>
  request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', cookie);
const founderMatches = (campaignId: string, cookie: string) =>
  request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', cookie);
const affiliateMatches = (cookie: string) => request(h.app).get('/api/creator/matches').set('cookie', cookie);

async function storedSimDay(campaignId: string): Promise<number | null> {
  const [row] = await h.db.select({ simDay: campaigns.simDay }).from(campaigns).where(eq(campaigns.id, campaignId));
  return row!.simDay;
}

async function storedPost(submissionId: string) {
  const [row] = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, submissionId));
  return row!;
}

const auditOf = (targetId: string, action: string) =>
  h.db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.targetId, targetId), eq(auditEvents.action, action)))
    .orderBy(auditEvents.occurredAt);

/** A refusal says what happened and what to do next, in words. */
function expectExplained(body: Record<string, unknown>, code: string): void {
  expect(body['error']).toBe(code);
  for (const key of ['title', 'whatHappened', 'next']) {
    expect(typeof body[key]).toBe('string');
    expect((body[key] as string).trim().length).toBeGreaterThan(0);
  }
}

interface Pitch { id: string; campaignId: string; state: string; running: unknown; sim: { day: number; days: number; place: number } | null }

/* ── Tests ────────────────────────────────────────────────────────────────── */

describe('the sim has as many days as a campaign runs', () => {
  it('is 14', () => {
    expect(SIM_DAYS).toBe(14);
    expect(SIM_DAYS).toBe(CAMPAIGN_RUN_DAYS);
  });
});

describe('Admin accepts a post', () => {
  it('passes it, starts the sim at day 1, tells the affiliate, and a later accept leaves the day where it was moved', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-accept');
    const first = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-accept-1');
    const second = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-accept-2');

    // Before any post is accepted there is no sim, anywhere it is read.
    expect(await storedSimDay(campaignId)).toBeNull();
    expect((await adminMatches(campaignId).expect(200)).body.matches[0].simDay).toBeNull();
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.simDay).toBeNull();
    expect((await affiliateMatches(affiliate.cookie).expect(200)).body.pitches[0].sim).toBeNull();
    // And no day to move.
    const early = await moveTo(campaignId, 3).expect(422);
    expectExplained(early.body, 'not_started');
    expect(early.body.next).toMatch(/accept/i);
    expect(await storedSimDay(campaignId)).toBeNull();

    /* ── Accept the first ──────────────────────────────────────────────────── */
    const emailsBefore = h.sentEmails.messages.length;
    const accepted = await decide(first, { outcome: 'accept' }).expect(200);
    expect(accepted.body).toEqual({
      post: {
        id: first,
        url: 'https://www.youtube.com/watch?v=sim-accept-1',
        channel: 'youtube',
        submittedAt: expect.any(String),
        status: 'passed',
      },
      simDay: 1,
    });
    expect(Number.isNaN(Date.parse(accepted.body.post.submittedAt))).toBe(false);

    // It is §17's own pass: every one of the seven checks recorded true, by this Admin.
    const row = await storedPost(first);
    expect(row.status).toBe('passed');
    expect(row.checklist).toEqual(Object.fromEntries(FIRST_POST_CHECK_KEYS.map((key) => [key, true])));
    expect(row.verifiedBy).toBe(`admin:${admin.id}`);
    expect(row.verifiedAt).not.toBeNull();
    expect(row.correctionDetail).toBeNull();
    expect(await storedSimDay(campaignId)).toBe(1);
    // The trail says the pass started the sim.
    const passes = await auditOf(affiliate.associationId, 'creator_post.passed');
    expect(passes).toHaveLength(1);
    expect(passes[0]!.actor).toBe(`user:${admin.id}`);
    expect(passes[0]!.newValue).toMatchObject({ submissionId: first, outcome: 'passed', failedChecks: [], simStarted: true, simDay: 1 });

    // The affiliate is told, with the message the launch panel's check sends.
    const told = h.sentEmails.messages.slice(emailsBefore).filter((message) => message.to === affiliate.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.subject).toMatch(/^Your post passed verification/);
    // The other post is untouched.
    expect((await storedPost(second)).status).toBe('submitted');

    /* ── Admin moves the day, then accepts the second ──────────────────────── */
    expect((await moveTo(campaignId, 5).expect(200)).body).toEqual({ simDay: 5, previous: 1 });
    const later = await decide(second, { outcome: 'accept' }).expect(200);
    expect(later.body.post).toMatchObject({ id: second, status: 'passed' });
    // Not reset to 1.
    expect(later.body.simDay).toBe(5);
    expect(await storedSimDay(campaignId)).toBe(5);
    const passesAfter = await auditOf(affiliate.associationId, 'creator_post.passed');
    expect(passesAfter).toHaveLength(2);
    expect(passesAfter[1]!.newValue).not.toHaveProperty('simStarted');
  });

  it('is §17’s check: the launch panel’s own pass starts the sim too, and only on a pass', async () => {
    const { campaignId, affiliate } = await partnership('sim-verify');
    const corrected = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-verify-1');
    const passed = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-verify-2');
    const verify = (submissionId: string, body: object) =>
      request(h.app).post(`/api/admin/post-submissions/${submissionId}/verify`).set('cookie', admin.cookie).send(body);

    await verify(corrected, { outcome: 'correction_needed', checklist: {}, correctionDetail: 'Add the disclosure.' }).expect(200);
    expect(await storedSimDay(campaignId)).toBeNull();
    await verify(passed, { outcome: 'passed', checklist: Object.fromEntries(FIRST_POST_CHECK_KEYS.map((key) => [key, true])) }).expect(200);
    expect(await storedSimDay(campaignId)).toBe(1);
  });
});

describe('Admin moves the day', () => {
  it('forward, back and to both ends, and records each move', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-move');
    const other = await partnership('sim-move-other');
    await decide(await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-move-1'), { outcome: 'accept' }).expect(200);
    expect(await storedSimDay(campaignId)).toBe(1);

    // To the last day, back to the first, forward again.
    expect((await moveTo(campaignId, 14).expect(200)).body).toEqual({ simDay: 14, previous: 1 });
    expect((await moveTo(campaignId, 1).expect(200)).body).toEqual({ simDay: 1, previous: 14 });
    expect((await moveTo(campaignId, 7).expect(200)).body).toEqual({ simDay: 7, previous: 1 });
    expect((await moveTo(campaignId, 6).expect(200)).body).toEqual({ simDay: 6, previous: 7 });
    expect(await storedSimDay(campaignId)).toBe(6);
    // The day it is already on: answered, and nothing new recorded.
    expect((await moveTo(campaignId, 6).expect(200)).body).toEqual({ simDay: 6, previous: 6 });

    const moves = await auditOf(campaignId, 'campaign.sim_day_set');
    expect(moves.map((event) => [event.priorValue, event.newValue])).toEqual([
      [{ simDay: 1 }, { simDay: 14 }],
      [{ simDay: 14 }, { simDay: 1 }],
      [{ simDay: 1 }, { simDay: 7 }],
      [{ simDay: 7 }, { simDay: 6 }],
    ]);
    for (const event of moves) {
      expect(event.actor).toBe(`user:${admin.id}`);
      expect(event.targetType).toBe('campaign');
      expect(event.internalReason.trim().length).toBeGreaterThan(0);
    }

    // Nothing but a whole number from 1 to 14.
    for (const day of [0, 15, 1.5, -1, '5', 'tomorrow', null, true, [3], { day: 3 }]) {
      const refused = await moveTo(campaignId, day).expect(400);
      expectExplained(refused.body, 'invalid_value');
    }
    // No day at all, and a body that is not an object.
    expectExplained((await request(h.app).post(simDayPath(campaignId)).set('cookie', admin.cookie).send({}).expect(400)).body, 'invalid_value');
    expectExplained((await request(h.app).post(simDayPath(campaignId)).set('cookie', admin.cookie).send([7]).expect(400)).body, 'invalid_value');
    expect(await storedSimDay(campaignId)).toBe(6);
    expect(await auditOf(campaignId, 'campaign.sim_day_set')).toHaveLength(4);
    // The database holds the same line, whoever writes.
    await expect(h.db.update(campaigns).set({ simDay: 15 }).where(eq(campaigns.id, campaignId))).rejects.toThrow();
    await expect(h.db.update(campaigns).set({ simDay: 0 }).where(eq(campaigns.id, campaignId))).rejects.toThrow();
    expect(await storedSimDay(campaignId)).toBe(6);

    // A campaign that is not there, by an id and by something that is not one.
    expectExplained((await moveTo(randomUUID(), 3).expect(404)).body, 'not_found');
    expectExplained((await moveTo('reference', 3).expect(404)).body, 'not_found');
    // A campaign with no post accepted yet has no day to move.
    expectExplained((await moveTo(other.campaignId, 3).expect(422)).body, 'not_started');
    expect(await storedSimDay(other.campaignId)).toBeNull();

    // Admin only: not signed out, not the Founder, not the affiliate.
    await request(h.app).post(simDayPath(campaignId)).send({ day: 9 }).expect(401);
    await moveTo(campaignId, 9, founderCookie).expect(403);
    await moveTo(campaignId, 9, affiliate.cookie).expect(403);
    expect(await storedSimDay(campaignId)).toBe(6);
    // And one campaign's day is its own.
    expect(await storedSimDay(other.campaignId)).toBeNull();
  });
});

describe('Admin asks for a change', () => {
  it('needs saying what, tells the affiliate, and leaves the sim unstarted', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-change');
    const post = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-change-1');
    const longOne = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-change-2');

    // What needs to change is required, as words, and no longer than 600 characters.
    for (const body of [
      { outcome: 'ask_for_change' },
      { outcome: 'ask_for_change', detail: '' },
      { outcome: 'ask_for_change', detail: '   \n ' },
      { outcome: 'ask_for_change', detail: 42 },
      { outcome: 'ask_for_change', detail: 'x'.repeat(POST_CHANGE_DETAIL_MAX + 1) },
      // And the decision is one of the two.
      { outcome: 'reject', detail: 'No.' },
      { outcome: 'passed' },
      { detail: 'Add the disclosure.' },
      {},
    ]) {
      const refused = await decide(post, body).expect(400);
      expectExplained(refused.body, 'invalid_value');
    }
    expect(POST_CHANGE_DETAIL_MAX).toBe(600);
    expect((await storedPost(post)).status).toBe('submitted');

    const emailsBefore = h.sentEmails.messages.length;
    const asked = await decide(post, { outcome: 'ask_for_change', detail: '  Add the #ad disclosure in the first line.  ' }).expect(200);
    expect(asked.body).toEqual({
      post: {
        id: post,
        url: 'https://www.youtube.com/watch?v=sim-change-1',
        channel: 'youtube',
        submittedAt: expect.any(String),
        status: 'correction_needed',
      },
      simDay: null,
    });
    const row = await storedPost(post);
    expect(row.status).toBe('correction_needed');
    // Kept as written, without the spaces around it.
    expect(row.correctionDetail).toBe('Add the #ad disclosure in the first line.');
    expect(row.verifiedBy).toBe(`admin:${admin.id}`);
    // Nothing started.
    expect(await storedSimDay(campaignId)).toBeNull();
    expectExplained((await moveTo(campaignId, 2).expect(422)).body, 'not_started');
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.simDay).toBeNull();
    // The affiliate is sent what Admin wrote.
    const told = h.sentEmails.messages.slice(emailsBefore).filter((message) => message.to === affiliate.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.subject).toMatch(/^A correction is needed on your post/);
    expect(told[0]!.text).toContain('Add the #ad disclosure in the first line.');

    // Exactly 600 characters is allowed.
    const full = 'y'.repeat(POST_CHANGE_DETAIL_MAX);
    await decide(longOne, { outcome: 'ask_for_change', detail: full }).expect(200);
    expect((await storedPost(longOne)).correctionDetail).toBe(full);
    expect(await storedSimDay(campaignId)).toBeNull();
  });
});

describe('a post is decided once', () => {
  it('refuses a second decision, either way, and changes nothing', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-twice');
    const accepted = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-twice-1');
    const sentBack = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-twice-2');

    await decide(sentBack, { outcome: 'ask_for_change', detail: 'Show the product in the first ten seconds.' }).expect(200);
    await decide(accepted, { outcome: 'accept' }).expect(200);
    await moveTo(campaignId, 4).expect(200);
    const emailsBefore = h.sentEmails.messages.length;

    // The accepted one again, and turned the other way.
    const again = await decide(accepted, { outcome: 'accept' }).expect(409);
    expectExplained(again.body, 'already_decided');
    expect(again.body.whatHappened).toContain('accepted');
    expectExplained((await decide(accepted, { outcome: 'ask_for_change', detail: 'Changed my mind.' }).expect(409)).body, 'already_decided');
    // The one sent back cannot be accepted after the fact.
    const late = await decide(sentBack, { outcome: 'accept' }).expect(409);
    expectExplained(late.body, 'already_decided');
    expect(late.body.whatHappened).toContain('sent back for a change');

    expect((await storedPost(accepted)).status).toBe('passed');
    expect((await storedPost(sentBack)).status).toBe('correction_needed');
    expect((await storedPost(sentBack)).correctionDetail).toBe('Show the product in the first ten seconds.');
    expect(await storedSimDay(campaignId)).toBe(4);
    expect(await auditOf(affiliate.associationId, 'creator_post.passed')).toHaveLength(1);
    expect(await auditOf(affiliate.associationId, 'creator_post.correction_needed')).toHaveLength(1);
    // And nobody is told a second time.
    expect(h.sentEmails.messages.slice(emailsBefore).filter((message) => message.to === affiliate.email)).toEqual([]);

    // A post that is not there, by an id and by something that is not one.
    expectExplained((await decide(randomUUID(), { outcome: 'accept' }).expect(404)).body, 'not_found');
    expectExplained((await decide('reference', { outcome: 'accept' }).expect(404)).body, 'not_found');

    // Admin only: not signed out, not the Founder, not the affiliate whose post it is.
    const open = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-twice-3');
    await request(h.app).post(decidePath(open)).send({ outcome: 'accept' }).expect(401);
    await decide(open, { outcome: 'accept' }, founderCookie).expect(403);
    await decide(open, { outcome: 'accept' }, affiliate.cookie).expect(403);
    expect((await storedPost(open)).status).toBe('submitted');
  });
});

describe('both writes are fresh-session writes', () => {
  it('refuses an Admin whose sign-in is older than the reauthentication window, and changes nothing', async () => {
    const { campaignId, affiliate } = await partnership('sim-stale');
    await decide(await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-stale-1'), { outcome: 'accept' }).expect(200);
    const open = await handIn(affiliate, 'https://www.youtube.com/watch?v=sim-stale-2');

    // The same ageing `system-contract.test.ts` sweeps every Admin write with.
    const stale = await createAdmin(h, 'campaign-sim-stale');
    await h.pool.query(`UPDATE session SET created_at = now() - interval '2 days' WHERE user_id = $1`, [stale.id]);

    expect((await moveTo(campaignId, 8, stale.cookie).expect(403)).body.error).toBe('reauthentication_required');
    expect((await decide(open, { outcome: 'accept' }, stale.cookie).expect(403)).body.error).toBe('reauthentication_required');
    expect(await storedSimDay(campaignId)).toBe(1);
    expect((await storedPost(open)).status).toBe('submitted');
    // Reading is not a write: the same Admin still sees the day.
    expect((await request(h.app).get(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', stale.cookie).expect(200)).body.matches[0].simDay).toBe(1);
  });
});

describe('every read carries the day', () => {
  it('on Admin’s two match reads, the Founder’s posts, and the affiliate’s own with their place', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const elsewhere = await founderCampaign();

    // Three affiliates on one campaign, set in this order. The middle one never answers.
    const maya = await affiliateFor(campaignId, 'sim-maya');
    const zed = await affiliateFor(campaignId, 'sim-zed');
    const noor = await affiliateFor(campaignId, 'sim-noor');
    await bothAccept(campaignId, founderCookie, maya);
    await bothAccept(campaignId, founderCookie, noor);
    // Maya is set for a second Founder too, and has not answered there.
    await setMatch(elsewhere.campaignId, maya.prospectId, 20).expect(201);

    await decide(await handIn(maya, 'https://www.youtube.com/watch?v=sim-read-1'), { outcome: 'accept' }).expect(200);
    await moveTo(campaignId, 9).expect(200);

    /* ── Admin: the campaign's matches ─────────────────────────────────────── */
    const forCampaign = await adminMatches(campaignId).expect(200);
    const rows = forCampaign.body.matches as Array<Record<string, unknown>>;
    expect(rows.map((row) => row['associationId'])).toEqual([maya.associationId, zed.associationId, noor.associationId]);
    // Every row, whether or not that affiliate has posted or answered.
    expect(rows.map((row) => row['simDay'])).toEqual([9, 9, 9]);
    // And what was there before still is.
    expect(rows[0]).toMatchObject({ prospectId: maya.prospectId, percent: 35, state: 'matched', hasAccount: true });
    expect(rows[0]!['posts']).toHaveLength(1);
    expect(forCampaign.body.pool).toBeInstanceOf(Array);
    // The other campaign has no sim.
    const forElsewhere = await adminMatches(elsewhere.campaignId).expect(200);
    expect((forElsewhere.body.matches as Array<Record<string, unknown>>).map((row) => row['simDay'])).toEqual([null]);
    // Setting and removing a match answer with the same rows.
    expect(((await setMatch(campaignId, zed.prospectId, 35).expect(201)).body.matches as Array<Record<string, unknown>>).every((row) => row['simDay'] === 9)).toBe(true);

    /* ── Admin: one affiliate across every Founder ─────────────────────────── */
    const record = await adminRecord(maya.prospectId).expect(200);
    const theirCampaigns = record.body.campaigns as Array<Record<string, unknown>>;
    expect(theirCampaigns.map((row) => [row['campaignId'], row['simDay']])).toEqual([
      [campaignId, 9],
      [elsewhere.campaignId, null],
    ]);
    expect(theirCampaigns[0]).toMatchObject({ associationId: maya.associationId, state: 'matched', percent: 35 });
    expect(theirCampaigns[0]!['posts']).toHaveLength(1);

    /* ── The Founder: beside their posts ───────────────────────────────────── */
    const posts = await founderPosts(campaignId, founderCookie).expect(200);
    expect(posts.body.simDay).toBe(9);
    expect(posts.body.posts).toHaveLength(1);
    expect(posts.body.posts[0]).toMatchObject({ postUrl: 'https://www.youtube.com/watch?v=sim-read-1', status: 'passed' });
    expect(Object.keys(posts.body).sort()).toEqual(['posts', 'simDay']);
    // Another Founder's campaign has its own, and this one is not theirs to read.
    expect((await founderPosts(elsewhere.campaignId, elsewhere.founderCookie).expect(200)).body).toEqual({ posts: [], simDay: null });
    await founderPosts(campaignId, elsewhere.founderCookie).expect(404);

    /* ── The affiliate: the day, its 14, and their place ───────────────────── */
    // The order the Founder's own list has them in, leaving out any that ended.
    const founderOrder = async () =>
      ((await founderMatches(campaignId, founderCookie).expect(200)).body.matches as Array<{ associationId: string; state: string }>)
        .filter((match) => match.state !== 'ended')
        .map((match) => match.associationId);
    expect(await founderOrder()).toEqual([maya.associationId, zed.associationId, noor.associationId]);

    const mayaPitches = (await affiliateMatches(maya.cookie).expect(200)).body.pitches as Pitch[];
    const here = mayaPitches.find((pitch) => pitch.campaignId === campaignId)!;
    const there = mayaPitches.find((pitch) => pitch.campaignId === elsewhere.campaignId)!;
    expect(here.sim).toEqual({ day: 9, days: 14, place: 0 });
    // The campaign is not live, so `running` is as it was: absent.
    expect(here.running).toBeNull();
    // Her other campaign has no sim, and she has not answered it.
    expect(there.state).toBe('waiting');
    expect(there.sim).toBeNull();

    // Noor is third in the Founder's list: the one who has not answered still counts.
    const noorPitch = ((await affiliateMatches(noor.cookie).expect(200)).body.pitches as Pitch[])[0]!;
    expect(noorPitch.sim).toEqual({ day: 9, days: 14, place: 2 });
    expect((await founderOrder()).indexOf(noor.associationId)).toBe(2);
    // Zed has not accepted, so there is no dashboard to draw, whatever day the campaign is on.
    const zedPitch = ((await affiliateMatches(zed.cookie).expect(200)).body.pitches as Pitch[])[0]!;
    expect(zedPitch.state).toBe('waiting');
    expect(zedPitch.sim).toBeNull();

    // Admin moves the day: both dashboards follow it.
    await moveTo(campaignId, 3).expect(200);
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.simDay).toBe(3);
    expect(((await affiliateMatches(noor.cookie).expect(200)).body.pitches as Pitch[])[0]!.sim).toEqual({ day: 3, days: 14, place: 2 });
    expect(((await affiliateMatches(maya.cookie).expect(200)).body.pitches as Pitch[]).find((pitch) => pitch.campaignId === campaignId)!.sim).toEqual({ day: 3, days: 14, place: 0 });

    // Maya ends her partnership: she has no sim, and the places close up behind her.
    await request(h.app).post(`/api/creator/matches/${maya.associationId}/end`).set('cookie', maya.cookie).send({}).expect(200);
    expect(await founderOrder()).toEqual([zed.associationId, noor.associationId]);
    const ended = ((await affiliateMatches(maya.cookie).expect(200)).body.pitches as Pitch[]).find((pitch) => pitch.campaignId === campaignId)!;
    expect(ended.state).toBe('ended');
    expect(ended.sim).toBeNull();
    expect(((await affiliateMatches(noor.cookie).expect(200)).body.pitches as Pitch[])[0]!.sim).toEqual({ day: 3, days: 14, place: 1 });
    // The campaign's day is the campaign's: it stays, and Admin's rows still carry it.
    expect(await storedSimDay(campaignId)).toBe(3);
    expect(((await adminMatches(campaignId).expect(200)).body.matches as Array<Record<string, unknown>>).map((row) => row['simDay'])).toEqual([3, 3, 3]);
  });
});

/** Waits for something read apart from the request that set it off. */
async function eventually<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  for (let tries = 0; tries < 60; tries += 1) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return read();
}
const stillRoute = (campaignId: string, submissionId: string) => `/api/founder/campaigns/${campaignId}/home/posts/${submissionId}/still`;

describe('an accepted post keeps its still', () => {
  it('reads it from the platform when Admin accepts, and tells the Founder where it loads from', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-still');
    const post = await handIn(affiliate, `https://www.tiktok.com/@simstill/video/${TIKTOK_VIDEO}?is_from_webapp=1&sender_device=pc`, 'tiktok');

    // Handed in and not yet accepted: no still, and none asked for by listing it.
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.posts[0].still).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await storedPost(post)).toMatchObject({ still: null, stillCheckedAt: null });

    await decide(post, { outcome: 'accept' }).expect(200);
    // Read apart from the decision's own answer, and kept as the picture itself: TikTok's address stops working.
    const row = await eventually(() => storedPost(post), (stored) => stored.still !== null);
    expect(row.still).toBe(`data:image/png;base64,${STILL.toString('base64')}`);
    expect(row.stillCheckedAt).not.toBeNull();
    // The submission's own facts are as they were.
    expect(row).toMatchObject({ status: 'passed', postUrl: `https://www.tiktok.com/@simstill/video/${TIKTOK_VIDEO}?is_from_webapp=1&sender_device=pc` });

    // The Founder's list says where it loads from, never the picture itself.
    const listed = (await founderPosts(campaignId, founderCookie).expect(200)).body.posts[0];
    expect(listed.still).toBe(stillRoute(campaignId, post));
    const picture = await request(h.app).get(listed.still).set('cookie', founderCookie).expect(200);
    expect(picture.headers['content-type']).toBe('image/png');
    expect(picture.headers['x-content-type-options']).toBe('nosniff');
    expect(picture.headers['cache-control']).toBe('private, max-age=86400');
    expect(Buffer.compare(picture.body as Buffer, STILL)).toBe(0);

    // Only for the Founder whose campaign it is.
    const elsewhere = await founderCampaign();
    await request(h.app).get(listed.still).set('cookie', elsewhere.founderCookie).expect(404);
    await request(h.app).get(stillRoute(elsewhere.campaignId, post)).set('cookie', elsewhere.founderCookie).expect(404);
    await request(h.app).get(stillRoute(campaignId, 'not-a-post')).set('cookie', founderCookie).expect(404);
    await request(h.app).get(stillRoute(campaignId, randomUUID())).set('cookie', founderCookie).expect(404);
    expect((await request(h.app).get(listed.still)).status).toBe(401);
  });

  it('reads one that could not be read the next time its campaign’s posts are listed, once it has waited', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-still-late');
    const post = await handIn(affiliate, `https://www.tiktok.com/@simstill/video/${TIKTOK_VIDEO}`, 'tiktok');
    platformsUp = false;
    try {
      await decide(post, { outcome: 'accept' }).expect(200);
      // Asked for, and nothing came back: the decision stands all the same, with no still.
      const asked = await eventually(() => storedPost(post), (stored) => stored.stillCheckedAt !== null);
      expect(asked).toMatchObject({ status: 'passed', still: null });
    } finally {
      platformsUp = true;
    }
    // Asked a moment ago: a listing does not ask again yet.
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.posts[0].still).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect((await storedPost(post)).still).toBeNull();
    expect(await keepMissingStills(h.db, campaignId, platforms)).toBe(0);

    // Long enough ago, the next listing reads it; the page asks again every few seconds and then has it.
    await h.db.update(creatorPostSubmissions).set({ stillCheckedAt: new Date(Date.now() - POST_STILL_ASK_AGAIN_MS - 1000) }).where(eq(creatorPostSubmissions.id, post));
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.posts[0].still).toBeNull();
    await eventually(() => storedPost(post), (stored) => stored.still !== null);
    expect((await founderPosts(campaignId, founderCookie).expect(200)).body.posts[0].still).toBe(stillRoute(campaignId, post));
  });

  it('gives a YouTube still as its own address, and a post asked to change gets none', async () => {
    const { campaignId, founderCookie, affiliate } = await partnership('sim-still-yt');
    const video = await handIn(affiliate, 'https://youtu.be/dQw4w9WgXcQ?si=abc');
    const changed = await handIn(affiliate, `https://www.tiktok.com/@simstill/video/${TIKTOK_VIDEO}`, 'tiktok');
    await decide(video, { outcome: 'accept' }).expect(200);
    await decide(changed, { outcome: 'ask_for_change', detail: 'Say what the product is.' }).expect(200);
    const row = await eventually(() => storedPost(video), (stored) => stored.still !== null);
    expect(row.still).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await storedPost(changed)).toMatchObject({ still: null, stillCheckedAt: null });
    const posts = (await founderPosts(campaignId, founderCookie).expect(200)).body.posts as Array<{ submissionId: string; still: string | null }>;
    expect(posts.find((listed) => listed.submissionId === video)!.still).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(posts.find((listed) => listed.submissionId === changed)!.still).toBeNull();
    // YouTube's is not one Proovd holds, so there is nothing to serve for it.
    await request(h.app).get(stillRoute(campaignId, video)).set('cookie', founderCookie).expect(404);
  });

  it('says where a still loads from', () => {
    expect(postStillAddress('c-1', 'p-1', null)).toBeNull();
    expect(postStillAddress('c-1', 'p-1', '')).toBeNull();
    expect(postStillAddress('c-1', 'p-1', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(postStillAddress('c 1', 'p/1', 'data:image/jpeg;base64,AAAA')).toBe('/api/founder/campaigns/c%201/home/posts/p%2F1/still');
  });
});
