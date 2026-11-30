/**
 * Posts waiting on Admin, and what Admin's change requests send (2026-11-29).
 *
 *  - Every handed-in post not checked yet counts against its Founder: their row
 *    in `GET /api/admin/founders` carries the number, and
 *    `GET /api/admin/post-submissions/awaiting` carries the panel's total and
 *    each campaign's share. A decision, either way, takes a post off. A post on
 *    a match Admin removed counts nowhere, as the Founder's page does not list it.
 *  - Asking an affiliate to change a post emails them what Admin wrote, also
 *    when the post is for a second Founder (their signup belongs to the first).
 *  - A change Admin requests on a Founder's application emails the Founder what
 *    Admin wrote, with the link to where they make it.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedAdminReauthWindow } from '../settings/service.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({}, 'admin-posts-awaiting');
  admin = await createAdmin(h, 'admin-posts-awaiting');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/* ── Who is in a test ─────────────────────────────────────────────────────── */

interface Founder {
  campaignId: string;
  prospectId: string;
  email: string;
  founderCookie: string;
}

/** A Founder who has submitted their application: a campaign of their own, and their session. */
async function founderCampaign(): Promise<Founder> {
  const before = h.sentEmails.messages.length;
  const email = `awaiting-founder-${randomUUID()}@example.com`;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email,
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
  return {
    campaignId: created.body.campaignId as string,
    prospectId: created.body.prospectId as string,
    email,
    founderCookie: cookiesOf(submitted),
  };
}

interface Affiliate {
  prospectId: string;
  associationId: string;
  email: string;
  cookie: string;
}

const matchesOf = (campaignId: string) => `/api/admin/campaigns/${campaignId}/matches`;
const setMatch = (campaignId: string, prospectId: string) =>
  request(h.app).post(matchesOf(campaignId)).set('cookie', admin.cookie).send({ prospectId, percent: 35 });
const associationOf = (body: { matches: Array<{ prospectId: string; associationId: string }> }, prospectId: string) =>
  body.matches.find((match) => match.prospectId === prospectId)!.associationId;

/** An affiliate Admin set for the campaign, through the designed onboarding to their own session. */
async function affiliateFor(campaignId: string, handle: string): Promise<Affiliate> {
  const email = `${handle}-${randomUUID()}@example.com`;
  const added = await request(h.app)
    .post('/api/admin/creators')
    .set('cookie', admin.cookie)
    .send({ legalName: 'Maya Speaks', publicHandle: handle, email, platform: 'youtube', audienceSize: '250K subscribers' })
    .expect(201);
  const prospectId = added.body.prospectId as string;
  const associationId = associationOf((await setMatch(campaignId, prospectId).expect(201)).body, prospectId);
  const link = await request(h.app).post(`/api/admin/creators/${prospectId}/invitation-link`).set('cookie', admin.cookie).send({}).expect(201);
  const token = String(link.body.url).split('/').pop()!;
  await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  await request(h.app).post(`/api/affiliate-invitation/${token}/account`).send({ password: TEST_PASSWORD }).expect(201);
  return { prospectId, associationId, email, cookie: await signInPlain(h, email) };
}

/** Both sides accept one association: the partnership is on. */
async function bothAccept(campaignId: string, founderCookie: string, affiliateCookie: string, associationId: string) {
  await request(h.app).post(`/api/creator/matches/${associationId}/decision`).set('cookie', affiliateCookie).send({ decision: 'accept' }).expect(200);
  await request(h.app)
    .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/decision`)
    .set('cookie', founderCookie)
    .send({ decision: 'accept' })
    .expect(200);
}

async function partnership(handle: string): Promise<{ founder: Founder; affiliate: Affiliate }> {
  const founder = await founderCampaign();
  const affiliate = await affiliateFor(founder.campaignId, handle);
  await bothAccept(founder.campaignId, founder.founderCookie, affiliate.cookie, affiliate.associationId);
  return { founder, affiliate };
}

async function handIn(cookie: string, associationId: string, url: string): Promise<string> {
  const handed = await request(h.app)
    .post(`/api/creator/matches/${associationId}/posts`)
    .set('cookie', cookie)
    .send({ url, channel: 'youtube' })
    .expect(201);
  return handed.body.post.id as string;
}

const decide = (submissionId: string, body: object) =>
  request(h.app).post(`/api/admin/post-submissions/${submissionId}/decide`).set('cookie', admin.cookie).send(body);

const AWAITING = '/api/admin/post-submissions/awaiting';
const awaiting = async (): Promise<{ total: number; campaigns: Record<string, number> }> =>
  (await request(h.app).get(AWAITING).set('cookie', admin.cookie).expect(200)).body;

/** What the Founder's row in the directory says is waiting. */
async function rowCount(founder: Founder): Promise<unknown> {
  const listed = await request(h.app).get('/api/admin/founders').set('cookie', admin.cookie).expect(200);
  const row = (listed.body.founders as Array<{ prospectId: string; postsAwaitingReview?: unknown }>).find(
    (candidate) => candidate.prospectId === founder.prospectId,
  );
  expect(row).toBeDefined();
  return row!.postsAwaitingReview;
}

/** How many of the Founder page's posts are still to check, read from the same route the page reads. */
async function pageCount(campaignId: string): Promise<number> {
  const view = await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200);
  return (view.body.matches as Array<{ posts: Array<{ status: string }> }>)
    .flatMap((match) => match.posts)
    .filter((post) => post.status === 'submitted').length;
}

/* ── Tests ────────────────────────────────────────────────────────────────── */

describe('posts waiting on Admin', () => {
  it('counts each Founder’s posts not checked yet, in their row and the panel total, until each is decided', async () => {
    const { founder, affiliate } = await partnership('awaiting-count');
    const quiet = await founderCampaign();
    const start = await awaiting();

    expect(await rowCount(founder)).toBe(0);
    expect(await rowCount(quiet)).toBe(0);
    expect(start.campaigns[founder.campaignId]).toBeUndefined();

    const first = await handIn(affiliate.cookie, affiliate.associationId, 'https://www.youtube.com/watch?v=awaiting-1');
    const second = await handIn(affiliate.cookie, affiliate.associationId, 'https://www.youtube.com/watch?v=awaiting-2');
    // Handing in the same link again is not a third post.
    await request(h.app)
      .post(`/api/creator/matches/${affiliate.associationId}/posts`)
      .set('cookie', affiliate.cookie)
      .send({ url: 'https://www.youtube.com/watch?v=awaiting-2', channel: 'youtube' })
      .expect(200);

    const two = await awaiting();
    expect(two.campaigns[founder.campaignId]).toBe(2);
    expect(two.total).toBe(start.total + 2);
    expect(await rowCount(founder)).toBe(2);
    expect(await rowCount(quiet)).toBe(0);
    // The row says what the Founder's page lists.
    expect(await pageCount(founder.campaignId)).toBe(2);

    await decide(first, { outcome: 'accept' }).expect(200);
    expect(await rowCount(founder)).toBe(1);
    expect((await awaiting()).campaigns[founder.campaignId]).toBe(1);

    await decide(second, { outcome: 'ask_for_change', detail: 'Name the product in the first ten seconds.' }).expect(200);
    expect(await rowCount(founder)).toBe(0);
    const none = await awaiting();
    expect(none.campaigns[founder.campaignId]).toBeUndefined();
    expect(none.total).toBe(start.total);
    expect(await pageCount(founder.campaignId)).toBe(0);
  });

  it('does not count a post on a match Admin removed', async () => {
    const { founder, affiliate } = await partnership('awaiting-removed');
    await handIn(affiliate.cookie, affiliate.associationId, 'https://www.youtube.com/watch?v=awaiting-removed');
    expect(await rowCount(founder)).toBe(1);

    await request(h.app).delete(`${matchesOf(founder.campaignId)}/${affiliate.associationId}`).set('cookie', admin.cookie).send({}).expect(200);
    expect(await rowCount(founder)).toBe(0);
    expect((await awaiting()).campaigns[founder.campaignId]).toBeUndefined();
    expect(await pageCount(founder.campaignId)).toBe(0);
  });

  it('is Admin’s alone', async () => {
    const { founder, affiliate } = await partnership('awaiting-guard');
    await request(h.app).get(AWAITING).expect(401);
    await request(h.app).get(AWAITING).set('cookie', founder.founderCookie).expect(403);
    await request(h.app).get(AWAITING).set('cookie', affiliate.cookie).expect(403);
  });
});

describe('Admin asks an affiliate to change a post', () => {
  it('emails the affiliate what Admin wrote, also for a post handed in for a second Founder', async () => {
    const { affiliate } = await partnership('awaiting-two-founders');
    const second = await founderCampaign();
    const secondAssociation = associationOf((await setMatch(second.campaignId, affiliate.prospectId).expect(201)).body, affiliate.prospectId);
    await bothAccept(second.campaignId, second.founderCookie, affiliate.cookie, secondAssociation);
    const post = await handIn(affiliate.cookie, secondAssociation, 'https://www.youtube.com/watch?v=awaiting-second-founder');

    const before = h.sentEmails.messages.length;
    const written = 'Say it is a paid partnership in the first line, then hand in the new link.';
    await decide(post, { outcome: 'ask_for_change', detail: written }).expect(200);

    const told = h.sentEmails.messages.slice(before).filter((message) => message.to === affiliate.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.subject).toMatch(/^A correction is needed on your post/);
    expect(told[0]!.text).toContain(written);
    expect(told[0]!.html).toContain('Say it is a paid partnership in the first line');
    // Where they make the change: the campaign the post is for.
    expect(told[0]!.text).toContain(`/creator/campaigns/${secondAssociation}`);
  });
});

describe('Admin requests a change to a Founder’s application', () => {
  async function submittedApplication(): Promise<Founder> {
    const founder = await founderCampaign();
    await request(h.app)
      .patch(`/api/founder/campaigns/${founder.campaignId}/details`)
      .set('cookie', founder.founderCookie)
      .send({ dateOfBirth: '1990-01-31' })
      .expect(200);
    await request(h.app)
      .post(`/api/founder/campaigns/${founder.campaignId}/application-review/submit`)
      .set('cookie', founder.founderCookie)
      .send({})
      .expect(200);
    return founder;
  }

  it('emails the Founder the change Admin wrote, against the field it is for', async () => {
    const founder = await submittedApplication();
    const before = h.sentEmails.messages.length;
    const reason = 'Your phone number is missing a digit. Enter the full 10-digit number.';

    await request(h.app)
      .post(`/api/admin/campaigns/${founder.campaignId}/application-review/change-request`)
      .set('cookie', admin.cookie)
      .send({ fieldKey: 'account.phone', reason })
      .expect(201);

    const told = h.sentEmails.messages.slice(before).filter((message) => message.to === founder.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.subject).toMatch(/^Changes requested for /);
    expect(told[0]!.text).toContain(reason);
    expect(told[0]!.text).toContain('Phone');
    expect(told[0]!.text).toContain(`/campaigns/${founder.campaignId}/setup/application-review`);
  });

  it('emails the Founder what Admin wrote when the decision asks them for more', async () => {
    const founder = await submittedApplication();
    const before = h.sentEmails.messages.length;
    const explanation = 'Tell us who already pays for Clipline today, and roughly how many.';

    await request(h.app)
      .post(`/api/admin/campaigns/${founder.campaignId}/application-review/decide`)
      .set('cookie', admin.cookie)
      .send({ outcome: 'needs_information', internalReason: 'Traction is unclear.', customerExplanation: explanation })
      .expect(200);

    const told = h.sentEmails.messages.slice(before).filter((message) => message.to === founder.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.text).toContain(explanation);
    expect(told[0]!.text).not.toContain('Traction is unclear.');
  });
});
