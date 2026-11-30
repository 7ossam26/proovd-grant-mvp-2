/**
 * The Creator's notifications (2026-11-29): the list behind the bell on their
 * homepage.
 *
 *  - Only the signed-in Creator reads theirs, behind the guard
 *    `/api/creator/matches` has, with the same answer when signed out.
 *  - The list is worked out from real records, each piece at the time it
 *    happened: a pitch set for them, the Founder's answer, the posts Proovd
 *    checked, the campaign going live, a partnership ending. Newest first.
 *  - Read and unread persist per account, by the ids the list gives, and an id
 *    that is not in their list changes nothing.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { FIRST_POST_CHECK_KEYS } from '../launch/logic.js';
import { campaigns } from '../db/schema/domain.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { CREATOR_NOTIFICATION_KINDS, CREATOR_NOTIFICATIONS_SHOWN } from '../creator-notifications/feed.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'creator-notifications');
  admin = await createAdmin(h, 'creator-notifications');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** A Founder who has submitted their application: a campaign of their own, and their session. */
async function founderCampaign(businessName = 'Clipline'): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `creator-notif-founder-${randomUUID()}@example.com`,
      businessName,
      location: 'WA',
      invitationSource: 'introduced by a mutual contact',
      internalOwner: 'Ada Admin',
      whatWeUnderstood: `${businessName} turns long streams into short clips.`,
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
      solution: 'It finds the best moments and cuts clips.',
      competition: 'Editing by hand.',
    })
    .expect(200);
  const submitted = await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201);
  return { campaignId: created.body.campaignId as string, founderCookie: cookiesOf(submitted) };
}

/**
 * An affiliate Admin set for a Founder's campaign, through the designed onboarding to their own session. An
 * invitation is tied to a campaign, so they are set for one first.
 */
async function affiliateOn(campaignId: string, handle: string): Promise<{ prospectId: string; associationId: string; cookie: string }> {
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
  const associationId = await setMatch(campaignId, prospectId);
  const link = await request(h.app)
    .post(`/api/admin/creators/${prospectId}/invitation-link`)
    .set('cookie', admin.cookie)
    .send({})
    .expect(201);
  const token = String(link.body.url).split('/').pop()!;
  await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  await request(h.app).post(`/api/affiliate-invitation/${token}/account`).send({ password: TEST_PASSWORD }).expect(201);
  return { prospectId, associationId, cookie: await signInPlain(h, email) };
}

/** Admin sets the affiliate for the Founder's campaign: the match the Creator's homepage shows. */
async function setMatch(campaignId: string, prospectId: string): Promise<string> {
  const set = await request(h.app)
    .post(`/api/admin/campaigns/${campaignId}/matches`)
    .set('cookie', admin.cookie)
    .send({ prospectId, percent: 35 })
    .expect(201);
  return (set.body.matches as Array<{ prospectId: string; associationId: string }>).find(
    (match) => match.prospectId === prospectId,
  )!.associationId;
}

const FEED = '/api/creator/notifications';
const feedOf = (cookie: string) => request(h.app).get(FEED).set('cookie', cookie);
const markRead = (cookie: string, body: object) => request(h.app).post(`${FEED}/read`).set('cookie', cookie).send(body);
const creatorAnswers = (associationId: string, cookie: string, decision: string) =>
  request(h.app).post(`/api/creator/matches/${associationId}/decision`).set('cookie', cookie).send({ decision }).expect(200);
const founderAnswers = (campaignId: string, associationId: string, cookie: string, decision: string) =>
  request(h.app)
    .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/decision`)
    .set('cookie', cookie)
    .send({ decision })
    .expect(200);
const handIn = async (associationId: string, cookie: string, slug: string): Promise<string> =>
  (
    await request(h.app)
      .post(`/api/creator/matches/${associationId}/posts`)
      .set('cookie', cookie)
      .send({ url: `https://www.youtube.com/watch?v=${slug}`, channel: 'youtube' })
      .expect(201)
  ).body.post.id as string;

interface Row {
  id: string;
  kind: string;
  read: boolean;
  createdAt: string;
  detail: { associationId: string | null; product: string | null; founder: string | null };
}
const kindsOf = (body: { notifications: Row[] }) => body.notifications.map((row) => row.kind);

describe('who may read a Creator’s notifications', () => {
  it('is the signed-in Creator, answered as their matches are', async () => {
    const signedOutMatches = await request(h.app).get('/api/creator/matches').expect(401);
    const signedOut = await request(h.app).get(FEED).expect(401);
    expect(signedOut.body).toEqual(signedOutMatches.body);
    expect((await request(h.app).post(`${FEED}/read`).send({}).expect(401)).body).toEqual(signedOutMatches.body);
    expect((await request(h.app).post(`${FEED}/read`).send({ ids: ['pitch_new:x'] }).expect(401)).body).toEqual(signedOutMatches.body);

    // Somebody who is not a Creator is refused as `/api/creator/matches` refuses them.
    await request(h.app).get('/api/creator/matches').set('cookie', admin.cookie).expect(403);
    await request(h.app).get(FEED).set('cookie', admin.cookie).expect(403);

    // A Creator with nothing set for them has an empty list: here, a pitch Admin took off again.
    const quiet = await founderCampaign('Quietly');
    const fresh = await affiliateOn(quiet.campaignId, 'quietcreator');
    await request(h.app)
      .delete(`/api/admin/campaigns/${quiet.campaignId}/matches/${fresh.associationId}`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(200);
    const empty = await feedOf(fresh.cookie).expect(200);
    expect(empty.body).toEqual({ notifications: [], unread: 0 });
    expect(empty.headers['cache-control']).toContain('no-store');
    expect((await markRead(fresh.cookie, {}).expect(200)).body).toEqual({ unread: 0 });
  });
});

describe('what happens on a Creator’s matches reaches them', () => {
  it('lists the pitch, the Founder’s answer, the campaign going live and each checked post, newest first', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await affiliateOn(campaignId, 'mayaspeaks');
    const associationId = maya.associationId;

    /* ── Admin sets them for the Founder: a new pitch ─────────────────────── */
    let feed = await feedOf(maya.cookie).expect(200);
    expect(kindsOf(feed.body)).toEqual(['pitch_new']);
    expect(feed.body.unread).toBe(1);
    const pitch = feed.body.notifications[0] as Row;
    expect(pitch.read).toBe(false);
    expect(new Date(pitch.createdAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    // The detail says what the pitch on their homepage says.
    const matches = await request(h.app).get('/api/creator/matches').set('cookie', maya.cookie).expect(200);
    const shown = (matches.body.pitches as Array<{ id: string; product: string; founder: string | null }>)[0]!;
    expect(pitch.detail).toEqual({ associationId, product: shown.product, founder: shown.founder });
    expect(pitch.detail.founder).toBe('Dana');
    expect(pitch.detail.product).toBeTruthy();

    // The same read again gives the same ids: a notification is one thing, however often it is read.
    expect((await feedOf(maya.cookie).expect(200)).body.notifications[0].id).toBe(pitch.id);

    // A percentage Admin changes before anyone accepted is the same pitch, not a second one.
    await request(h.app)
      .post(`/api/admin/campaigns/${campaignId}/matches`)
      .set('cookie', admin.cookie)
      .send({ prospectId: maya.prospectId, percent: 40 })
      .expect(201);
    feed = await feedOf(maya.cookie).expect(200);
    expect(feed.body.notifications.map((row: Row) => row.id)).toEqual([pitch.id]);

    /* ── Both accept: the Founder’s acceptance is news, the Creator’s own is not ── */
    await creatorAnswers(associationId, maya.cookie, 'accept');
    expect(kindsOf((await feedOf(maya.cookie).expect(200)).body)).toEqual(['pitch_new']);
    await founderAnswers(campaignId, associationId, founderCookie, 'accept');
    feed = await feedOf(maya.cookie).expect(200);
    expect(kindsOf(feed.body)).toEqual(['founder_accepted', 'pitch_new']);
    const accepted = feed.body.notifications[0] as Row;

    /* ── The campaign goes live ───────────────────────────────────────────── */
    await h.db
      .update(campaigns)
      .set({ campaignLiveAt: new Date(new Date(accepted.createdAt).getTime() + 1) })
      .where(eq(campaigns.id, campaignId));

    /* ── Three posts handed in, and Proovd checks each ────────────────────── */
    const first = await handIn(associationId, maya.cookie, 'clip1');
    const second = await handIn(associationId, maya.cookie, 'clip2');
    const third = await handIn(associationId, maya.cookie, 'clip3');
    // A post handed in and waiting to be checked is not news to the Creator who handed it in.
    expect(kindsOf((await feedOf(maya.cookie).expect(200)).body)).toEqual(['campaign_live', 'founder_accepted', 'pitch_new']);

    await request(h.app)
      .post(`/api/admin/post-submissions/${first}/decide`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'accept' })
      .expect(200);
    await request(h.app)
      .post(`/api/admin/post-submissions/${second}/decide`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'ask_for_change', detail: 'Say the link in the first ten seconds.' })
      .expect(200);
    await request(h.app)
      .post(`/api/admin/post-submissions/${third}/verify`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'rejected', checklist: {}, enforcementReason: 'Misleading claim about the product.' })
      .expect(200);

    feed = await feedOf(maya.cookie).expect(200);
    const rows = feed.body.notifications as Row[];
    expect(kindsOf(feed.body)).toEqual([
      'post_rejected',
      'post_correction',
      'post_passed',
      'campaign_live',
      'founder_accepted',
      'pitch_new',
    ]);
    expect(rows.map((row) => row.id)).toEqual([
      `post_rejected:${third}`,
      `post_correction:${second}`,
      `post_passed:${first}`,
      `campaign_live:${associationId}`,
      accepted.id,
      pitch.id,
    ]);
    // Newest first, each at the time it happened.
    const times = rows.map((row) => new Date(row.createdAt).getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    for (const row of rows) {
      expect(row.detail).toEqual(pitch.detail);
      expect(row.createdAt).toBe(new Date(row.createdAt).toISOString());
      expect(CREATOR_NOTIFICATION_KINDS).toContain(row.kind);
    }
    expect(feed.body.unread).toBe(6);
  });

  it('tells them when the Founder passes, and when a partnership ends', async () => {
    const one = await founderCampaign('Pinwheel');
    const two = await founderCampaign('Stackwise');
    const maya = await affiliateOn(one.campaignId, 'mayaends');
    const passedOn = maya.associationId;
    const partnered = await setMatch(two.campaignId, maya.prospectId);

    /* ── The Founder passes ──────────────────────────────────────────────── */
    await founderAnswers(one.campaignId, passedOn, one.founderCookie, 'pass');
    let feed = await feedOf(maya.cookie).expect(200);
    const passed = (feed.body.notifications as Row[]).find((row) => row.kind === 'founder_passed')!;
    expect(passed.detail.associationId).toBe(passedOn);
    expect(passed.read).toBe(false);

    /* ── They end a partnership themselves: listed, already read ─────────── */
    await creatorAnswers(partnered, maya.cookie, 'accept');
    await founderAnswers(two.campaignId, partnered, two.founderCookie, 'accept');
    feed = await feedOf(maya.cookie).expect(200);
    const unreadBefore = feed.body.unread as number;
    await request(h.app).post(`/api/creator/matches/${partnered}/end`).set('cookie', maya.cookie).send({}).expect(200);
    feed = await feedOf(maya.cookie).expect(200);
    expect(feed.body.notifications[0]).toMatchObject({ kind: 'partnership_ended', read: true, detail: { associationId: partnered } });
    expect(feed.body.unread).toBe(unreadBefore);

    /* ── Proovd takes a partnership off: news, and the pitch leaves with it ─ */
    const three = await founderCampaign('Lumen');
    const removed = await setMatch(three.campaignId, maya.prospectId);
    await creatorAnswers(removed, maya.cookie, 'accept');
    await founderAnswers(three.campaignId, removed, three.founderCookie, 'accept');
    await request(h.app)
      .delete(`/api/admin/campaigns/${three.campaignId}/matches/${removed}`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(200);
    feed = await feedOf(maya.cookie).expect(200);
    const about = (feed.body.notifications as Row[]).filter((row) => row.detail.associationId === removed);
    expect(about.map((row) => [row.kind, row.read])).toEqual([['partnership_ended', false]]);

    // A pitch taken off before it became a partnership leaves no ending behind.
    const four = await founderCampaign('Northbeam');
    const withdrawn = await setMatch(four.campaignId, maya.prospectId);
    await request(h.app)
      .delete(`/api/admin/campaigns/${four.campaignId}/matches/${withdrawn}`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(200);
    feed = await feedOf(maya.cookie).expect(200);
    expect((feed.body.notifications as Row[]).filter((row) => row.detail.associationId === withdrawn)).toEqual([]);
  });
});

describe('read and unread', () => {
  it('marks the ones named, then all of them, and keeps it per account', async () => {
    const { campaignId, founderCookie } = await founderCampaign('Tallyho');
    const other = await founderCampaign('Brightline');
    const maya = await affiliateOn(campaignId, 'mayareads');
    const theo = await affiliateOn(other.campaignId, 'theoreads');
    const associationId = maya.associationId;
    const theirs = theo.associationId;
    await creatorAnswers(associationId, maya.cookie, 'accept');
    await founderAnswers(campaignId, associationId, founderCookie, 'accept');
    const post = await handIn(associationId, maya.cookie, 'reads1');
    await request(h.app)
      .post(`/api/admin/post-submissions/${post}/decide`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'accept' })
      .expect(200);

    let feed = await feedOf(maya.cookie).expect(200);
    const rows = feed.body.notifications as Row[];
    expect(kindsOf(feed.body)).toEqual(['post_passed', 'founder_accepted', 'pitch_new']);
    expect(feed.body.unread).toBe(3);
    const theosPitch = ((await feedOf(theo.cookie).expect(200)).body.notifications as Row[])[0]!;
    expect(theosPitch.detail.associationId).toBe(theirs);

    /* ── One, by its id. Another Creator’s id, or one made up, changes nothing ── */
    const one = await markRead(maya.cookie, { ids: [rows[1]!.id, theosPitch.id, 'nonsense', `pitch_new:${randomUUID()}`] }).expect(200);
    expect(one.body).toEqual({ unread: 2 });
    feed = await feedOf(maya.cookie).expect(200);
    expect((feed.body.notifications as Row[]).map((row) => row.read)).toEqual([false, true, false]);
    // Theirs is untouched.
    const theosFeed = await feedOf(theo.cookie).expect(200);
    expect(theosFeed.body).toMatchObject({ unread: 1, notifications: [{ id: theosPitch.id, read: false }] });

    // Naming one twice, or none, leaves things as they were.
    expect((await markRead(maya.cookie, { ids: [rows[1]!.id, rows[1]!.id] }).expect(200)).body).toEqual({ unread: 2 });
    expect((await markRead(maya.cookie, { ids: [] }).expect(200)).body).toEqual({ unread: 2 });

    // A list that is not a list of ids is refused, and nothing changes.
    await markRead(maya.cookie, { ids: 'all' }).expect(400);
    await markRead(maya.cookie, { ids: [3] }).expect(400);
    expect((await feedOf(maya.cookie).expect(200)).body.unread).toBe(2);

    /* ── All of them ─────────────────────────────────────────────────────── */
    expect((await markRead(maya.cookie, {}).expect(200)).body).toEqual({ unread: 0 });
    feed = await feedOf(maya.cookie).expect(200);
    expect((feed.body.notifications as Row[]).every((row) => row.read)).toBe(true);
    expect(feed.body.unread).toBe(0);
    expect((await feedOf(theo.cookie).expect(200)).body.unread).toBe(1);

    /* ── Something new after that is unread on its own ───────────────────── */
    const next = await handIn(associationId, maya.cookie, 'reads2');
    await request(h.app)
      .post(`/api/admin/post-submissions/${next}/decide`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'ask_for_change', detail: 'Pin the link in the first comment.' })
      .expect(200);
    feed = await feedOf(maya.cookie).expect(200);
    expect(feed.body.unread).toBe(1);
    expect(feed.body.notifications[0]).toMatchObject({ id: `post_correction:${next}`, read: false });
    expect((feed.body.notifications as Row[]).slice(1).every((row) => row.read)).toBe(true);
  });

  it('shows at most fifty, newest first, and counts every unread one', async () => {
    const { campaignId, founderCookie } = await founderCampaign('Manyposts');
    const maya = await affiliateOn(campaignId, 'mayamany');
    const associationId = maya.associationId;
    await creatorAnswers(associationId, maya.cookie, 'accept');
    await founderAnswers(campaignId, associationId, founderCookie, 'accept');
    const total = CREATOR_NOTIFICATIONS_SHOWN + 3;
    // Fifty-one checked posts, plus the pitch and the Founder's answer.
    for (let index = 0; index < total - 2; index += 1) {
      const post = await handIn(associationId, maya.cookie, `many${index}`);
      await request(h.app)
        .post(`/api/admin/post-submissions/${post}/decide`)
        .set('cookie', admin.cookie)
        .send({ outcome: 'accept' })
        .expect(200);
    }
    const feed = await feedOf(maya.cookie).expect(200);
    expect(feed.body.notifications).toHaveLength(CREATOR_NOTIFICATIONS_SHOWN);
    expect(feed.body.unread).toBe(total);
    expect((feed.body.notifications as Row[]).every((row) => row.kind === 'post_passed')).toBe(true);
    // Marking all marks the ones beyond the fifty shown too.
    expect((await markRead(maya.cookie, {}).expect(200)).body).toEqual({ unread: 0 });
  }, 120_000);
});
