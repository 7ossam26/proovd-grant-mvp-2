/**
 * The Founder's notifications (2026-11-19): the list on their homepage.
 *
 *  - The backend's restated kinds and groups match `@proovd/shared`, which the
 *    page reads (the backend cannot import it at runtime).
 *  - Real events write to it: an affiliate's answer, a post handed in, a post
 *    Proovd approves. Each once, however often the request is repeated.
 *    (A new backer and a cancellation are checked where pre-orders are placed,
 *    in `backer-cancellation.test.ts`.)
 *  - Read and unread persist, per campaign, and only for the Founder whose
 *    campaign it is.
 *  - A group switched off is not written, and what a Founder cannot switch is
 *    refused rather than guessed.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  FOUNDER_NOTIFICATION_GROUPS as SHARED_GROUPS,
  FOUNDER_NOTIFICATION_KINDS as SHARED_KINDS,
  FOUNDER_NOTIFICATIONS_ALL_ON,
  founderNotificationGroupOf,
  founderNotificationText,
} from '@proovd/shared';
import { FIRST_POST_CHECK_KEYS } from '../launch/logic.js';
import { founderNotifications } from '../db/schema/founder-notifications.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import {
  FOUNDER_NOTIFICATION_GROUPS,
  FOUNDER_NOTIFICATION_KINDS,
  groupOfKind,
} from '../founder-notifications/kinds.js';
import {
  markFounderNotificationsRead,
  readFounderNotifications,
  tellFounder,
  tellFounderOnEveryCampaign,
} from '../founder-notifications/feed.js';
import { user } from '../db/schema/auth.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'founder-notifications');
  admin = await createAdmin(h, 'founder-notifications');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** A Founder who has submitted their application: a campaign of their own, and their session. */
async function founderCampaign(): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `notif-founder-${randomUUID()}@example.com`,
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

/** An affiliate Admin set for the campaign, through the designed onboarding to their own session. */
async function matchedAffiliate(campaignId: string, handle: string): Promise<{ associationId: string; cookie: string }> {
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
  const set = await request(h.app)
    .post(`/api/admin/campaigns/${campaignId}/matches`)
    .set('cookie', admin.cookie)
    .send({ prospectId, percent: 35 })
    .expect(201);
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
  return { associationId, cookie: await signInPlain(h, email) };
}

const feedPath = (campaignId: string) => `/api/founder/campaigns/${campaignId}/notifications`;
const feedOf = (campaignId: string, cookie: string) => request(h.app).get(feedPath(campaignId)).set('cookie', cookie);
const answer = (associationId: string, cookie: string, decision: string) =>
  request(h.app).post(`/api/creator/matches/${associationId}/decision`).set('cookie', cookie).send({ decision });

interface Row { id: string; kind: string; read: boolean; createdAt: string; detail: Record<string, unknown> }

describe('the restated kinds do not drift from @proovd/shared', () => {
  it('has the same groups, with the same kinds in the same order', () => {
    expect(Object.keys(FOUNDER_NOTIFICATION_GROUPS)).toEqual(SHARED_GROUPS.map((group) => group.id));
    for (const group of SHARED_GROUPS) {
      expect([...FOUNDER_NOTIFICATION_GROUPS[group.id]]).toEqual([...group.kinds]);
    }
    expect([...FOUNDER_NOTIFICATION_KINDS]).toEqual([...SHARED_KINDS]);
    for (const kind of SHARED_KINDS) expect(groupOfKind(kind)).toBe(founderNotificationGroupOf(kind));
  });

  it('has words for every kind', () => {
    for (const kind of FOUNDER_NOTIFICATION_KINDS) {
      const text = founderNotificationText({ kind, detail: {} });
      expect(text.title.trim().length).toBeGreaterThan(0);
      expect(text.title).not.toMatch(/undefined|null/);
    }
  });
});

describe('who may read a campaign’s notifications', () => {
  it('is the Founder whose campaign it is, and nobody else', async () => {
    const mine = await founderCampaign();
    const theirs = await founderCampaign();

    await request(h.app).get(feedPath(mine.campaignId)).expect(401);
    await request(h.app).post(`${feedPath(mine.campaignId)}/read`).send({}).expect(401);
    await request(h.app).put(`${feedPath(mine.campaignId)}/preferences`).send({ backers: false }).expect(401);
    await request(h.app).get(feedPath(mine.campaignId)).set('cookie', admin.cookie).expect(403);

    // Somebody else's campaign answers what one that does not exist does.
    expect((await feedOf(theirs.campaignId, mine.founderCookie).expect(404)).body.error).toBe('not_found');
    expect((await feedOf(randomUUID(), mine.founderCookie).expect(404)).body.error).toBe('not_found');
    // An id that is not one is a 404 too, never an error from the database.
    expect((await feedOf('reference', mine.founderCookie).expect(404)).body.error).toBe('not_found');
    await request(h.app).post(`${feedPath(theirs.campaignId)}/read`).set('cookie', mine.founderCookie).send({}).expect(404);
    await request(h.app).put(`${feedPath(theirs.campaignId)}/preferences`).set('cookie', mine.founderCookie).send({ backers: false }).expect(404);

    const empty = await feedOf(mine.campaignId, mine.founderCookie).expect(200);
    expect(empty.body).toEqual({ notifications: [], unread: 0, preferences: FOUNDER_NOTIFICATIONS_ALL_ON });
  });
});

describe('what happens on a campaign reaches its Founder', () => {
  it('tells them when an affiliate answers, hands in a post, and Proovd approves it: each once', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await matchedAffiliate(campaignId, 'mayaspeaks');

    /* ── The affiliate accepts the pitch ───────────────────────────────────── */
    await answer(maya.associationId, maya.cookie, 'accept').expect(200);
    // The same answer again is not news.
    await answer(maya.associationId, maya.cookie, 'accept').expect(200);
    let feed = await feedOf(campaignId, founderCookie).expect(200);
    expect(feed.body.unread).toBe(1);
    expect(feed.body.notifications).toHaveLength(1);
    const accepted = feed.body.notifications[0] as Row;
    expect(accepted).toMatchObject({
      kind: 'affiliate_accepted',
      read: false,
      detail: { who: '@mayaspeaks', associationId: maya.associationId },
    });
    expect(new Date(accepted.createdAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    // Said with their public handle, never the name a Founder is not shown.
    expect(JSON.stringify(feed.body)).not.toContain('Maya Speaks');
    expect(founderNotificationText(accepted as never)).toEqual({
      title: '@mayaspeaks accepted your pitch',
      line: 'They can start posting for you.',
    });

    /* ── A post is handed in, once both have accepted ──────────────────────── */
    await request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${maya.associationId}/decision`)
      .set('cookie', founderCookie)
      .send({ decision: 'accept' })
      .expect(200);
    const handIn = () =>
      request(h.app)
        .post(`/api/creator/matches/${maya.associationId}/posts`)
        .set('cookie', maya.cookie)
        .send({ url: 'https://www.youtube.com/watch?v=clipline1', channel: 'youtube' });
    const handed = await handIn().expect(201);
    // The same link again changes nothing, and says nothing.
    await handIn();
    feed = await feedOf(campaignId, founderCookie).expect(200);
    expect((feed.body.notifications as Row[]).map((row) => row.kind)).toEqual(['post_submitted', 'affiliate_accepted']);
    expect(feed.body.notifications[0].detail).toEqual({ who: '@mayaspeaks', associationId: maya.associationId });
    expect(feed.body.unread).toBe(2);

    /* ── Proovd approves it ────────────────────────────────────────────────── */
    await request(h.app)
      .post(`/api/admin/post-submissions/${handed.body.post.id as string}/verify`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'passed', checklist: Object.fromEntries(FIRST_POST_CHECK_KEYS.map((key) => [key, true])) })
      .expect(200);
    feed = await feedOf(campaignId, founderCookie).expect(200);
    expect((feed.body.notifications as Row[]).map((row) => row.kind)).toEqual([
      'post_approved',
      'post_submitted',
      'affiliate_accepted',
    ]);
    expect(founderNotificationText(feed.body.notifications[0] as never).title).toBe('Proovd approved @mayaspeaks’s post');
    expect(feed.body.unread).toBe(3);

    /* ── They change their mind: that is news again ────────────────────────── */
    await answer(maya.associationId, maya.cookie, 'pass').expect(200);
    feed = await feedOf(campaignId, founderCookie).expect(200);
    expect(feed.body.notifications[0]).toMatchObject({ kind: 'affiliate_passed', detail: { who: '@mayaspeaks' } });
    expect(feed.body.notifications).toHaveLength(4);
  });
});

describe('read and unread', () => {
  it('marks the ones named, then all of them, and keeps it', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const other = await founderCampaign();
    const base = Date.now() - 10 * 60_000;
    for (let index = 0; index < 3; index += 1) {
      expect(
        await tellFounder(h.db, {
          campaignId,
          kind: 'backer_new',
          dedupeKey: `backer_new:r${index}`,
          detail: { who: `backer${index}@example.com`, plan: 'Creator', amountCents: '900' },
          now: new Date(base + index * 60_000),
        }),
      ).toBe(true);
    }
    // Telling the same thing again writes nothing.
    expect(await tellFounder(h.db, { campaignId, kind: 'backer_new', dedupeKey: 'backer_new:r0' })).toBe(false);
    await tellFounder(h.db, { campaignId: other.campaignId, kind: 'backer_new', dedupeKey: 'backer_new:theirs' });

    const feed = await feedOf(campaignId, founderCookie).expect(200);
    const rows = feed.body.notifications as Row[];
    // Newest first, and only what was given is kept.
    expect(rows.map((row) => row.detail['who'])).toEqual(['backer2@example.com', 'backer1@example.com', 'backer0@example.com']);
    expect(rows[0]!.detail).toEqual({ who: 'backer2@example.com', plan: 'Creator', amountCents: '900' });
    expect(feed.body.unread).toBe(3);
    expect(founderNotificationText(rows[0] as never)).toEqual({
      title: 'You have a new backer',
      line: 'backer2@example.com · Creator · $9',
    });

    // One, by its id. Another campaign's id, or something that is not an id, changes nothing.
    const [theirs] = await h.db.select({ id: founderNotifications.id }).from(founderNotifications).where(eq(founderNotifications.campaignId, other.campaignId));
    const one = await request(h.app)
      .post(`${feedPath(campaignId)}/read`)
      .set('cookie', founderCookie)
      .send({ ids: [rows[1]!.id, theirs!.id, 'nonsense'] })
      .expect(200);
    expect(one.body).toEqual({ unread: 2 });
    expect((await feedOf(other.campaignId, other.founderCookie).expect(200)).body.unread).toBe(1);
    const afterOne = await feedOf(campaignId, founderCookie).expect(200);
    expect((afterOne.body.notifications as Row[]).map((row) => row.read)).toEqual([false, true, false]);

    // A list that is not a list of ids is refused.
    await request(h.app).post(`${feedPath(campaignId)}/read`).set('cookie', founderCookie).send({ ids: 'all' }).expect(400);
    await request(h.app).post(`${feedPath(campaignId)}/read`).set('cookie', founderCookie).send({ ids: [3] }).expect(400);
    // And naming none of this campaign's leaves them as they were.
    expect((await request(h.app).post(`${feedPath(campaignId)}/read`).set('cookie', founderCookie).send({ ids: [] }).expect(200)).body).toEqual({ unread: 2 });

    // All of them.
    expect((await request(h.app).post(`${feedPath(campaignId)}/read`).set('cookie', founderCookie).send({}).expect(200)).body).toEqual({ unread: 0 });
    const afterAll = await feedOf(campaignId, founderCookie).expect(200);
    expect((afterAll.body.notifications as Row[]).every((row) => row.read)).toBe(true);
    expect(afterAll.body.unread).toBe(0);
    // Something new after that is unread on its own.
    await tellFounder(h.db, { campaignId, kind: 'threshold_reached', dedupeKey: 'threshold:x', detail: { backers: 100, threshold: 100 } });
    expect(await readFounderNotifications(h.db, { campaignId })).toMatchObject({ unread: 1 });
    expect((await markFounderNotificationsRead(h.db, { campaignId })).unread).toBe(0);
  });
});

describe('what a Founder wants to be told', () => {
  it('saves each group on or off, and a group that is off is not written', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const prefs = (body: unknown) => request(h.app).put(`${feedPath(campaignId)}/preferences`).set('cookie', founderCookie).send(body as object);

    const saved = await prefs({ affiliates: false }).expect(200);
    expect(saved.body.preferences).toEqual({ ...FOUNDER_NOTIFICATIONS_ALL_ON, affiliates: false });
    // Only what was named changed, and it is there on the next read.
    expect((await prefs({ payouts: false }).expect(200)).body.preferences).toEqual({ backers: true, affiliates: false, posts: true, payouts: false });
    expect((await feedOf(campaignId, founderCookie).expect(200)).body.preferences).toEqual({ backers: true, affiliates: false, posts: true, payouts: false });

    // Refused rather than guessed.
    expect((await prefs({ everything: false }).expect(400)).body.whatHappened).toContain('everything');
    await prefs({ backers: 'no' }).expect(400);
    await prefs({}).expect(400);
    await prefs([true]).expect(400);
    expect((await feedOf(campaignId, founderCookie).expect(200)).body.preferences.backers).toBe(true);

    // Off: an affiliate's answer is not written. On again: the next one is.
    const maya = await matchedAffiliate(campaignId, 'quietmaya');
    await answer(maya.associationId, maya.cookie, 'accept').expect(200);
    expect((await feedOf(campaignId, founderCookie).expect(200)).body.notifications).toEqual([]);
    expect(await tellFounder(h.db, { campaignId, kind: 'payouts_ready', dedupeKey: 'payouts:complete:evt_1' })).toBe(false);
    expect(await tellFounder(h.db, { campaignId, kind: 'backer_new', dedupeKey: 'backer_new:on' })).toBe(true);

    await prefs({ affiliates: true }).expect(200);
    await answer(maya.associationId, maya.cookie, 'pass').expect(200);
    const feed = await feedOf(campaignId, founderCookie).expect(200);
    expect((feed.body.notifications as Row[]).map((row) => row.kind)).toEqual(['affiliate_passed', 'backer_new']);
  });
});

describe('news about a Founder rather than one campaign', () => {
  it('is told on each of their campaigns, and never throws for one that is not there', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const [claim] = await h.db
      .select({ userId: founderClaimProfiles.claimedUserId })
      .from(founderClaimProfiles)
      .where(eq(founderClaimProfiles.campaignId, campaignId));
    const [account] = await h.db.select({ id: user.id }).from(user).where(eq(user.id, claim!.userId!));

    expect(await tellFounderOnEveryCampaign(h.db, { founderUserId: account!.id, kind: 'payouts_ready', dedupeKey: 'payouts:complete:evt_9' })).toBe(1);
    // A webhook delivered twice tells them once.
    expect(await tellFounderOnEveryCampaign(h.db, { founderUserId: account!.id, kind: 'payouts_ready', dedupeKey: 'payouts:complete:evt_9' })).toBe(0);
    const feed = await feedOf(campaignId, founderCookie).expect(200);
    expect((feed.body.notifications as Row[]).map((row) => row.kind)).toEqual(['payouts_ready']);

    // Nobody's account, and a campaign that does not exist: nothing written, nothing thrown.
    expect(await tellFounderOnEveryCampaign(h.db, { founderUserId: 'nobody', kind: 'payouts_ready', dedupeKey: 'x' })).toBe(0);
    expect(await tellFounder(h.db, { campaignId: randomUUID(), kind: 'backer_new', dedupeKey: 'x' })).toBe(false);
    expect(await tellFounder(h.db, { campaignId: 'reference', kind: 'backer_new', dedupeKey: 'x' })).toBe(false);
  });
});
