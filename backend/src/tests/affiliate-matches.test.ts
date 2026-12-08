/**
 * Matches (2026-11-16): Admin sets affiliates for a Founder before the Founder
 * has paid, the affiliate comes in through the designed onboarding and gets a
 * real account, and each side answers the other.
 *
 * One walk end to end, then the edges: who may see what (§11's Founder
 * boundary, and one affiliate never reaching another's match), what a removed
 * match leaves behind, and an affiliate set for a second Founder.
 */

import { createHash, randomUUID } from 'node:crypto';
import zlib from 'node:zlib';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { campaigns, campaignAffiliateAssociations } from '../db/schema/domain.js';
import { campaignRewardPackages } from '../db/schema/build.js';
import { trackingLinks } from '../db/schema/decisions.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { auditEvents } from '../db/schema/integrity.js';
import { policyConsents } from '../db/schema/vetting.js';
import { user } from '../db/schema/auth.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { startHarness, type Harness } from './app-harness.js';
import { createDevelopmentStorage } from '../storage/object-storage.js';
import { MAX_UPLOAD_BYTES } from '../storage/media.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';
import { listMatchPagePictures, submitMatchPost } from '../affiliates/matches.js';
import { keepPostStill } from '../live/post-stills.js';
import type { WebGet } from '../affiliates/public-web.js';

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({ objectStorage: createDevelopmentStorage({ appBaseUrl: 'http://localhost:3000', maxBytes: MAX_UPLOAD_BYTES }) }, 'affiliate-matches');
  admin = await createAdmin(h, 'affiliate-matches');
  await seedAdminReauthWindow(h.db, 3600);
});

afterAll(async () => {
  await h.stop();
});

/** A Founder who has submitted their application and not paid: the campaign is at Application review. */
async function founderCampaign(): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `matches-founder-${randomUUID()}@example.com`,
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

async function addAffiliate(handle: string): Promise<{ prospectId: string; email: string }> {
  const email = `${handle}-${randomUUID()}@example.com`;
  const res = await request(h.app)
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
  return { prospectId: res.body.prospectId as string, email };
}

const matchesOf = (campaignId: string) => `/api/admin/campaigns/${campaignId}/matches`;
const setMatch = (campaignId: string, prospectId: string, percent: unknown) =>
  request(h.app).post(matchesOf(campaignId)).set('cookie', admin.cookie).send({ prospectId, percent });

/** A real square PNG, so the server's own checks pass on it (as in admin-content-edits.test.ts). */
function png(shade = 102, size = 4, compression = -1): Buffer {
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set([14, 124, shade], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: compression })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Through the designed onboarding: the invitation link, then the password step. Returns the affiliate's session. */
async function onboard(prospectId: string, email: string): Promise<{ cookie: string; userId: string; token: string; landing: Record<string, unknown> }> {
  const link = await request(h.app)
    .post(`/api/admin/creators/${prospectId}/invitation-link`)
    .set('cookie', admin.cookie)
    .send({})
    .expect(201);
  expect(link.body.url).toMatch(/^http:\/\/localhost:3000\/creator-invitation\/[A-Za-z0-9_-]+$/);
  const token = String(link.body.url).split('/').pop()!;
  const invitation = await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  const account = await request(h.app)
    .post(`/api/affiliate-invitation/${token}/account`)
    .send({ password: TEST_PASSWORD })
    .expect(201);
  expect(account.body.email).toBe(email);
  return { cookie: await signInPlain(h, email), userId: account.body.userId as string, token, landing: invitation.body.landing as Record<string, unknown> };
}

describe('Admin sets affiliates for a Founder before payment, and both sides answer', () => {
  it('emails the affiliate invitation and copies the same working link without resending', async () => {
    const { campaignId } = await founderCampaign();
    const { prospectId, email } = await addAffiliate('directory-invite');
    const path = '/api/admin/creators/' + prospectId;
    await request(h.app).post(path + '/send-invitation').set('cookie', admin.cookie).expect(422);
    await setMatch(campaignId, prospectId, 35).expect(201);
    const before = h.sentEmails.messages.length;
    await request(h.app).post(path + '/send-invitation').set('cookie', admin.cookie).expect(200);
    const message = h.sentEmails.messages[before]!;
    expect(message.to).toBe(email);
    for (let i = 0; i < 2; i++) {
      const link = await request(h.app).post(path + '/invitation-link').set('cookie', admin.cookie).send({ reuse: true }).expect(201);
      expect(message.text).toContain(link.body.url);
      await request(h.app).get(new URL(link.body.url).pathname.replace('/creator-invitation/', '/api/affiliate-invitation/')).expect(200);
    }
    expect(h.sentEmails.messages).toHaveLength(before + 1);
  });
  it('walks the whole loop: set, invite, account, pitch, both accept, link', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const [campaign] = await h.db.select({ status: campaigns.status }).from(campaigns).where(eq(campaigns.id, campaignId));
    // Not paid, not approved: the stage Admin approves the Founder for payment at.
    expect(['vetting_submitted', 'account_claimed']).toContain(campaign!.status);

    const { prospectId, email } = await addAffiliate('mayaspeaks');

    // An invitation is tied to a campaign, so there is no link before one is set.
    const early = await request(h.app)
      .post(`/api/admin/creators/${prospectId}/invitation-link`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(422);
    expect(early.body.error).toBe('no_campaign');

    expect((await setMatch(campaignId, prospectId, 80).expect(400)).body.error).toBe('out_of_range');
    const set = await setMatch(campaignId, prospectId, 35).expect(201);
    expect(set.body.matches).toEqual([
      expect.objectContaining({
        prospectId,
        name: 'Maya Speaks',
        handle: '@mayaspeaks',
        audience: '250K subscribers',
        percent: 35,
        founderDecision: null,
        affiliateDecision: null,
        state: 'waiting',
        hasAccount: false,
      }),
    ]);
    expect((set.body.pool as Array<{ prospectId: string }>).some((row) => row.prospectId === prospectId)).toBe(false);
    const associationId = set.body.matches[0].associationId as string;

    // The percentage can still change while nobody has accepted it.
    expect((await setMatch(campaignId, prospectId, 30).expect(201)).body.matches[0].percent).toBe(30);
    await setMatch(campaignId, prospectId, 35).expect(201);

    /* ── The affiliate: invitation link → account ──────────────────────────── */
    const affiliate = await onboard(prospectId, email);
    const [account] = await h.db.select({ role: user.role }).from(user).where(eq(user.id, affiliate.userId));
    expect(account?.role).toBe('affiliate');
    // The designed onboarding shows no agreement, so none is recorded as accepted.
    expect(await h.db.select().from(policyConsents).where(eq(policyConsents.subjectId, affiliate.userId))).toEqual([]);
    // One account per invitation: the link is used up.
    const again = await request(h.app).post(`/api/affiliate-invitation/${affiliate.token}/account`).send({ password: TEST_PASSWORD });
    expect(again.status).toBeGreaterThanOrEqual(400);
    // And they no longer need one.
    const used = await request(h.app)
      .post(`/api/admin/creators/${prospectId}/invitation-link`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(422);
    expect(used.body.error).toBe('already_claimed');

    /* ── What the affiliate sees: the Founder's pitch ──────────────────────── */
    const mine = await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200);
    expect(mine.body.profile).toMatchObject({ firstName: 'Maya', handle: '@mayaspeaks', email, audience: '250K subscribers' });
    expect(mine.body.pitches).toEqual([
      expect.objectContaining({
        id: associationId,
        campaignId,
        product: 'Clipline',
        founder: 'Dana',
        problem: 'Streamers spend hours scrubbing old VODs.',
        solution: 'Clipline finds the best moments and cuts clips.',
        competition: 'Editing by hand.',
        commission: 35,
        decision: null,
        founderDecision: null,
        state: 'waiting',
        link: null,
        running: null,
      }),
    ]);

    /* ── What the Founder sees: their matches, inside §11's boundary ───────── */
    const theirs = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(theirs.body.matches).toEqual([
      {
        associationId,
        handle: '@mayaspeaks',
        photo: null,
        // The channel Admin chose when adding them, not only the broad type it belongs to.
        platform: 'youtube',
        // No channel link on their record, so the one their YouTube handle makes (2026-11-17).
        profileUrl: 'https://www.youtube.com/@mayaspeaks',
        audience: '250K subscribers',
        niche: 'Student finance',
        bio: 'Finance for students, in short videos.',
        percent: 35,
        bonus: null,
        decision: null,
        affiliateDecision: null,
        state: 'waiting',
        // Nothing to show yet: Admin has set no videos, pictures or numbers for them.
        showcase: { videos: [], posts: [], messages: [], pictures: [], captions: [], stats: [], channels: [] },
        // Their links' icons, kept with them (2026-12-03): a YouTube channel draws its own mark and keeps none.
        siteIcons: {},
        // Nothing asked, nothing happened, nothing sold yet.
        requests: [],
        history: [],
        performance: { orders: 0, salesCents: 0, clicks: 0 },
      },
    ]);
    const shown = JSON.stringify(theirs.body);
    expect(shown).not.toContain(email);
    expect(shown).not.toContain('Maya Speaks');

    /* ── Both accept: the partnership is on, and the link exists ───────────── */
    const founderSaid = await request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/decision`)
      .set('cookie', founderCookie)
      .send({ decision: 'accept' })
      .expect(200);
    expect(founderSaid.body.match).toMatchObject({ decision: 'accept', state: 'waiting' });
    // One acceptance is not a partnership.
    expect(await h.db.select().from(trackingLinks).where(eq(trackingLinks.associationId, associationId))).toEqual([]);

    expect(
      (await request(h.app).post(`/api/creator/matches/${associationId}/decision`).set('cookie', affiliate.cookie).send({ decision: 'maybe' }).expect(400)).body.error,
    ).toBe('invalid_value');
    const affiliateSaid = await request(h.app)
      .post(`/api/creator/matches/${associationId}/decision`)
      .set('cookie', affiliate.cookie)
      .send({ decision: 'accept' })
      .expect(200);
    expect(affiliateSaid.body.state).toBe('matched');

    const links = await h.db.select().from(trackingLinks).where(eq(trackingLinks.associationId, associationId));
    expect(links).toHaveLength(1);
    // Minted inactive: the launch rules decide when it starts counting.
    expect(links[0]!.active).toBe(false);

    const after = await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200);
    expect(after.body.pitches[0]).toMatchObject({
      decision: 'accept',
      founderDecision: 'accept',
      state: 'matched',
      link: { url: `http://localhost:3000/c/${links[0]!.code}`, active: false },
    });

    // What backers pay (2026-12-01): the campaign's plans come with the pitch, as its page sells them.
    await h.db.insert(campaignRewardPackages).values({
      campaignId, sku: 'early-bird', title: 'Early bird', priceCents: 4900n, afterLaunchPriceCents: 6900n, billingPeriod: 'month',
      contents: 'One seat' + String.fromCharCode(10) + 'Every update', fulfillmentCommitment: 'For one person.', delivery: 'March 2027',
    });
    const priced = await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200);
    expect(priced.body.pitches[0].plans).toEqual([expect.objectContaining({
      title: 'Early bird', priceCents: '4900', afterLaunchPriceCents: '6900', billingPeriod: 'month', features: ['One seat', 'Every update'], description: 'For one person.',
    })]);

    // A bonus the Founder gifts from their homepage (2026-11-29): extra percent on this affiliate's own sales,
    // with nothing to reach first. Both sides see it, beside the percent the affiliate accepted.
    expect(after.body.pitches[0].bonus).toBeNull();
    await request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`)
      .set('cookie', founderCookie)
      .send({ percent: 5 })
      .expect(200);
    // Raised, never lowered (2026-11-29, the owner: "when I increase the bonus for an affiliate it doesn't show"),
    // and only within the slider's range. The same percent again is the same gift.
    await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`).set('cookie', founderCookie).send({ percent: 5 }).expect(200);
    await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`).set('cookie', founderCookie).send({ percent: 8 }).expect(200);
    expect((await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`).set('cookie', founderCookie).send({ percent: 6 }).expect(409)).body.error).toBe('already_decided');
    expect((await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`).set('cookie', founderCookie).send({ percent: 40 }).expect(400)).body.error).toBe('out_of_range');
    // The affiliate's dashboard has the raise.
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.pitches[0]).toMatchObject({ commission: 35, bonus: 8 });
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches[0]).toMatchObject({ percent: 35, bonus: 8 });

    // What the affiliate asks of the Founder (2026-11-29), from the foot of their campaign's page.
    expect((await request(h.app).post(`/api/creator/matches/${associationId}/requests`).set('cookie', affiliate.cookie).send({ kind: 'tone', message: 'Wit converts.' }).expect(400)).body.error).toBe('invalid_value');
    const asked = await request(h.app)
      .post(`/api/creator/matches/${associationId}/requests`)
      .set('cookie', affiliate.cookie)
      .send({ kind: 'tone', detail: 'witty', message: 'Every time I sneak in a little wit they convert more.' })
      .expect(201);
    expect(asked.body.request).toMatchObject({ kind: 'tone', detail: 'witty', status: 'open', reply: null });
    // The Founder reads it in Review, and History has what happened: the match, the bonus, the request.
    const seen = (await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches[0];
    expect(seen.requests).toEqual([expect.objectContaining({ id: asked.body.request.id, message: 'Every time I sneak in a little wit they convert more.' })]);
    expect(seen.history.map((item: { type: string; detail: string | null }) => [item.type, item.detail])).toEqual([['match', null], ['bonus', '5'], ['bonus', '8'], ['request', 'tone:witty']]);
    const answer = (body: object) => request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/requests/${asked.body.request.id}/answer`)
      .set('cookie', founderCookie)
      .send(body);
    expect((await answer({ answer: 'reply' }).expect(400)).body.error).toBe('invalid_value');
    expect((await answer({ answer: 'reply', reply: 'Lean into it.' }).expect(200)).body.request).toMatchObject({ status: 'replied', reply: 'Lean into it.' });
    expect((await answer({ answer: 'accept' }).expect(409)).body.error).toBe('already_decided');
    // The affiliate sees the answer on their own page.
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.pitches[0].requests)
      .toEqual([expect.objectContaining({ status: 'replied', reply: 'Lean into it.' })]);

    const adminView = await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200);
    expect(adminView.body.matches[0]).toMatchObject({ state: 'matched', hasAccount: true, founderDecision: 'accept', affiliateDecision: 'accept' });

    // What they accepted is the number they saw.
    expect((await setMatch(campaignId, prospectId, 20).expect(422)).body.error).toBe('already_accepted');

    // The association itself was never moved by any of this: §14's machine is untouched.
    const [association] = await h.db
      .select({ status: campaignAffiliateAssociations.status })
      .from(campaignAffiliateAssociations)
      .where(eq(campaignAffiliateAssociations.id, associationId));
    expect(association?.status).toBe('signed_up_waiting_for_founder');
  });

  it('gifts a bonus to an affiliate who has not answered yet, and never to one who passed (2026-11-29)', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await addAffiliate('maya-gift');
    const omar = await addAffiliate('omar-gift');
    const waiting = (await setMatch(campaignId, maya.prospectId, 35).expect(201)).body.matches[0].associationId as string;
    const list = (await setMatch(campaignId, omar.prospectId, 30).expect(201)).body.matches as Array<{ associationId: string; prospectId: string }>;
    const passed = list.find((match) => match.prospectId === omar.prospectId)!.associationId;
    const gift = (associationId: string, percent: number) => request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/bonus`)
      .set('cookie', founderCookie)
      .send({ percent });
    // Nobody has answered: the bonus is part of what Maya is offered, and the Founder's own list says so.
    await gift(waiting, 5).expect(200);
    const mine = (await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches as Array<{ associationId: string; bonus: number | null }>;
    expect(mine.find((match) => match.associationId === waiting)?.bonus).toBe(5);
    // Omar is passed on: there is nobody to gift.
    await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${passed}/decision`).set('cookie', founderCookie).send({ decision: 'pass' }).expect(200);
    expect((await gift(passed, 5).expect(422)).body.error).toBe('not_matched');
  });

  it('keeps each side to its own: another Founder, another affiliate, nobody signed out', async () => {
    const one = await founderCampaign();
    const two = await founderCampaign();
    const maya = await addAffiliate('maya-one');
    const omar = await addAffiliate('omar-two');
    const first = (await setMatch(one.campaignId, maya.prospectId, 35).expect(201)).body.matches[0].associationId as string;
    await setMatch(two.campaignId, omar.prospectId, 25).expect(201);
    const mayaSession = await onboard(maya.prospectId, maya.email);
    const omarSession = await onboard(omar.prospectId, omar.email);

    // A Founder reads and answers only their own campaign's matches.
    await request(h.app).get(`/api/founder/campaigns/${one.campaignId}/matches`).set('cookie', two.founderCookie).expect(404);
    await request(h.app)
      .post(`/api/founder/campaigns/${two.campaignId}/matches/${first}/decision`)
      .set('cookie', two.founderCookie)
      .send({ decision: 'pass' })
      .expect(404);

    // An affiliate answers only their own pitch, and sees only their own.
    await request(h.app).post(`/api/creator/matches/${first}/decision`).set('cookie', omarSession.cookie).send({ decision: 'pass' }).expect(404);
    await request(h.app).post(`/api/creator/matches/${first}/end`).set('cookie', omarSession.cookie).send({}).expect(404);
    const omarSees = await request(h.app).get('/api/creator/matches').set('cookie', omarSession.cookie).expect(200);
    expect((omarSees.body.pitches as Array<{ id: string }>).map((pitch) => pitch.id)).not.toContain(first);
    await request(h.app).get(`/api/creator/matches/${first}/assets/${randomUUID()}`).set('cookie', omarSession.cookie).expect(404);

    // Neither role reaches the other's routes, and nothing answers a signed-out request.
    await request(h.app).get('/api/creator/matches').expect(401);
    await request(h.app).get('/api/creator/matches').set('cookie', one.founderCookie).expect(403);
    await request(h.app).get(matchesOf(one.campaignId)).set('cookie', mayaSession.cookie).expect(403);
    await request(h.app).post(matchesOf(one.campaignId)).set('cookie', one.founderCookie).send({ prospectId: maya.prospectId, percent: 50 }).expect(403);
  });

  it('shows an affiliate every Founder they are set for, and takes a removed one away', async () => {
    const one = await founderCampaign();
    const two = await founderCampaign();
    const maya = await addAffiliate('maya-many');
    const first = (await setMatch(one.campaignId, maya.prospectId, 35).expect(201)).body.matches[0].associationId as string;
    const session = await onboard(maya.prospectId, maya.email);

    // Set for a second Founder after the account exists: it is simply there.
    const second = (await setMatch(two.campaignId, maya.prospectId, 20).expect(201)).body.matches[0].associationId as string;
    const both = await request(h.app).get('/api/creator/matches').set('cookie', session.cookie).expect(200);
    expect((both.body.pitches as Array<{ id: string; commission: number }>).map((pitch) => [pitch.id, pitch.commission])).toEqual([
      [first, 35],
      [second, 20],
    ]);

    // A pass is an answer, and it shows on the Founder's side.
    await request(h.app).post(`/api/creator/matches/${first}/decision`).set('cookie', session.cookie).send({ decision: 'pass' }).expect(200);
    const founderSees = await request(h.app).get(`/api/founder/campaigns/${one.campaignId}/matches`).set('cookie', one.founderCookie).expect(200);
    expect(founderSees.body.matches[0]).toMatchObject({ affiliateDecision: 'pass', state: 'passed' });

    // Ending needs a partnership to end.
    expect((await request(h.app).post(`/api/creator/matches/${second}/end`).set('cookie', session.cookie).send({}).expect(422)).body.error).toBe('not_accepted');
    await request(h.app).post(`/api/creator/matches/${second}/decision`).set('cookie', session.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post(`/api/creator/matches/${second}/end`).set('cookie', session.cookie).send({}).expect(200);
    const ended = await request(h.app).get('/api/creator/matches').set('cookie', session.cookie).expect(200);
    expect((ended.body.pitches as Array<{ id: string; state: string }>).find((pitch) => pitch.id === second)?.state).toBe('ended');

    // Admin removes the first: it leaves both sides, and can be set again afresh.
    const removed = await request(h.app).delete(`${matchesOf(one.campaignId)}/${first}`).set('cookie', admin.cookie).send({}).expect(200);
    expect(removed.body.matches).toEqual([]);
    expect((removed.body.pool as Array<{ prospectId: string }>).some((row) => row.prospectId === maya.prospectId)).toBe(true);
    const afterRemoval = await request(h.app).get('/api/creator/matches').set('cookie', session.cookie).expect(200);
    expect((afterRemoval.body.pitches as Array<{ id: string }>).map((pitch) => pitch.id)).toEqual([second]);
    expect((await request(h.app).get(`/api/founder/campaigns/${one.campaignId}/matches`).set('cookie', one.founderCookie).expect(200)).body.matches).toEqual([]);

    const again = await setMatch(one.campaignId, maya.prospectId, 40).expect(201);
    expect(again.body.matches[0]).toMatchObject({ associationId: first, percent: 40, affiliateDecision: null, state: 'waiting' });
  });

  // 2026-12-01, the owner: "I want to order them from the admin by which affiliate appears first".
  it('lets Admin set the order a Founder meets their affiliates in, and refuses an order over a changed list', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const ids: string[] = [];
    for (const handle of ['order-ana', 'order-ben', 'order-cy']) {
      const { prospectId } = await addAffiliate(handle);
      const set = await setMatch(campaignId, prospectId, 35).expect(201);
      ids.push((set.body.matches as Array<{ associationId: string; prospectId: string }>).find((row) => row.prospectId === prospectId)!.associationId);
    }
    const founderOrder = async () =>
      ((await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches as Array<{ associationId: string }>).map((row) => row.associationId);
    expect(await founderOrder()).toEqual(ids);

    const wanted = [ids[2]!, ids[0]!, ids[1]!];
    const ordered = await request(h.app).put(`${matchesOf(campaignId)}/order`).set('cookie', admin.cookie).send({ order: wanted }).expect(200);
    expect((ordered.body.matches as Array<{ associationId: string }>).map((row) => row.associationId)).toEqual(wanted);
    expect(await founderOrder()).toEqual(wanted);

    // One set afterwards joins the end until Admin moves them; an order that leaves them out is refused.
    const { prospectId: late } = await addAffiliate('order-dee');
    await setMatch(campaignId, late, 35).expect(201);
    const after = await founderOrder();
    expect(after.slice(0, 3)).toEqual(wanted);
    await request(h.app).put(`${matchesOf(campaignId)}/order`).set('cookie', admin.cookie).send({ order: wanted }).expect(422);
    await request(h.app).put(`${matchesOf(campaignId)}/order`).set('cookie', admin.cookie).send({ order: [ids[0], ids[0]] }).expect(422);
    expect(await founderOrder()).toEqual(after);
  });

  it('lists everyone for the Affiliates tab, and shows one affiliate across every Founder', async () => {
    const one = await founderCampaign();
    const two = await founderCampaign();
    const maya = await addAffiliate('maya-tab');
    const idle = await addAffiliate('idle-tab');
    const first = (await setMatch(one.campaignId, maya.prospectId, 35).expect(201)).body.matches[0].associationId as string;

    type Row = { prospectId: string; founders: number; partnerships: number; hasAccount: boolean };
    const listed = async () =>
      (await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200)).body.affiliates as Row[];
    const before = await listed();
    expect(before.find((row) => row.prospectId === maya.prospectId)).toMatchObject({
      name: 'Maya Speaks',
      handle: '@maya-tab',
      email: maya.email,
      platform: 'youtube',
      audience: '250K subscribers',
      niche: 'Student finance',
      founders: 1,
      partnerships: 0,
      hasAccount: false,
    });
    // On the list, and set for nobody: counted as nothing rather than left out.
    expect(before.find((row) => row.prospectId === idle.prospectId)).toMatchObject({ founders: 0, partnerships: 0 });
    // Newest first.
    expect(before.findIndex((row) => row.prospectId === idle.prospectId)).toBeLessThan(
      before.findIndex((row) => row.prospectId === maya.prospectId),
    );

    const record = await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', admin.cookie).expect(200);
    expect(record.body).toMatchObject({
      prospectId: maya.prospectId,
      name: 'Maya Speaks',
      handle: '@maya-tab',
      email: maya.email,
      bio: 'Finance for students, in short videos.',
      hasAccount: false,
    });
    expect(record.body.campaigns).toEqual([
      expect.objectContaining({
        associationId: first,
        campaignId: one.campaignId,
        founderName: 'Dana Okafor',
        percent: 35,
        founderDecision: null,
        affiliateDecision: null,
        state: 'waiting',
      }),
    ]);
    // The campaign is named, and its Founder's own record is a click away.
    expect(String(record.body.campaigns[0].campaignName).length).toBeGreaterThan(0);
    expect(record.body.campaigns[0].founderProspectId).toMatch(/^[0-9a-f-]{36}$/);
    // Who they could still be set for: the other campaign, never the one they already have.
    const open = (record.body.open as Array<{ campaignId: string }>).map((row) => row.campaignId);
    expect(open).toContain(two.campaignId);
    expect(open).not.toContain(one.campaignId);

    // Both accept: the list counts the partnership and the account.
    const session = await onboard(maya.prospectId, maya.email);
    // The channel Admin chose is the one their own screens open on, with what else is on file.
    const mine = await request(h.app).get('/api/creator/matches').set('cookie', session.cookie).expect(200);
    expect(mine.body.profile).toMatchObject({ firstName: 'Maya', handle: '@maya-tab', platform: 'youtube', audience: '250K subscribers' });
    await request(h.app)
      .post(`/api/founder/campaigns/${one.campaignId}/matches/${first}/decision`)
      .set('cookie', one.founderCookie)
      .send({ decision: 'accept' })
      .expect(200);
    await request(h.app).post(`/api/creator/matches/${first}/decision`).set('cookie', session.cookie).send({ decision: 'accept' }).expect(200);
    expect((await listed()).find((row) => row.prospectId === maya.prospectId)).toMatchObject({ founders: 1, partnerships: 1, hasAccount: true });
    const after = await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', admin.cookie).expect(200);
    expect(after.body.campaigns[0]).toMatchObject({ state: 'matched', founderDecision: 'accept', affiliateDecision: 'accept' });

    // Admin only, and an address with nobody at it says so.
    await request(h.app).get('/api/admin/affiliate-directory').expect(401);
    await request(h.app).get('/api/admin/affiliate-directory').set('cookie', one.founderCookie).expect(403);
    await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', session.cookie).expect(403);
    await request(h.app).get(`/api/admin/creators/${randomUUID()}/matches`).set('cookie', admin.cookie).expect(404);
    await request(h.app).get('/api/admin/creators/not-an-id/matches').set('cookie', admin.cookie).expect(404);
  });

  it('takes a profile picture from Admin, and shows it wherever the affiliate is drawn', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await addAffiliate('maya-photo');
    const set = await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const associationId = set.body.matches[0].associationId as string;
    const photoOf = (prospectId: string) => `/api/admin/creators/${prospectId}/photo`;
    const put = (photo: unknown) => request(h.app).put(photoOf(maya.prospectId)).set('cookie', admin.cookie).send({ photo });

    // Only a small picture whose bytes are what it says.
    expect((await put('https://example.com/me.png').expect(400)).body.error).toBe('invalid_value');
    expect((await put(`data:image/png;base64,${Buffer.from('not a picture at all').toString('base64')}`).expect(400)).body.error).toBe('invalid_value');
    expect((await put(`data:image/jpeg;base64,${png().toString('base64')}`).expect(400)).body.error).toBe('invalid_value');
    expect((await put(`data:image/png;base64,${'A'.repeat(210_000)}`).expect(400)).body.error).toBe('invalid_value');
    expect((await put(42).expect(400)).body.error).toBe('invalid_value');

    const photo = `data:image/png;base64,${png(80).toString('base64')}`;
    expect((await put(photo).expect(200)).body).toEqual({ photo });
    // The trail says a picture was set, never what it is.
    const [trail] = await h.db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.targetId, maya.prospectId), eq(auditEvents.action, 'affiliate.photo_set')));
    expect(trail?.newValue).toEqual({ photo: 'uploaded photo' });
    expect(JSON.stringify(trail)).not.toContain(photo.slice(30, 60));

    // Admin: the list, the record and the Founder's affiliates.
    const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
    expect((directory.body.affiliates as Array<{ prospectId: string; photo: string | null }>).find((row) => row.prospectId === maya.prospectId)?.photo).toBe(photo);
    expect((await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', admin.cookie).expect(200)).body.photo).toBe(photo);
    expect((await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200)).body.matches[0].photo).toBe(photo);
    // The Founder sees it beside the handle, with still no name or email.
    const theirs = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(theirs.body.matches[0]).toMatchObject({ associationId, handle: '@maya-photo', photo });
    expect(JSON.stringify(theirs.body)).not.toContain(maya.email);
    // The affiliate: on the invitation's "on file" screen, and on their account.
    const affiliate = await onboard(maya.prospectId, maya.email);
    expect(affiliate.landing['photo']).toBe(photo);
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.profile.photo).toBe(photo);

    // Taken off again, it is gone everywhere.
    expect((await put(null).expect(200)).body).toEqual({ photo: null });
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches[0].photo).toBeNull();

    // Admin only, with a fresh session, and only someone who is on the list.
    await request(h.app).put(photoOf(maya.prospectId)).send({ photo }).expect(401);
    await request(h.app).put(photoOf(maya.prospectId)).set('cookie', founderCookie).send({ photo }).expect(403);
    await request(h.app).put(photoOf(maya.prospectId)).set('cookie', affiliate.cookie).send({ photo }).expect(403);
    await request(h.app).put(photoOf(randomUUID())).set('cookie', admin.cookie).send({ photo }).expect(404);
  });

  it('lets an affiliate change their own handle, audience, bio and picture, and shows the Founder', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await addAffiliate('maya-settings');
    await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const affiliate = await onboard(maya.prospectId, maya.email);
    const put = (body: Record<string, unknown>) => request(h.app).put('/api/creator/details').set('cookie', affiliate.cookie).send(body);
    const photo = `data:image/png;base64,${png(60).toString('base64')}`;

    const saved = await put({ handle: '@mayatalks', audience: '310K subscribers', bio: 'Money for students, said plainly.', photo }).expect(200);
    expect(saved.body.profile).toMatchObject({ firstName: 'Maya', handle: '@mayatalks', audience: '310K subscribers', bio: 'Money for students, said plainly.', photo, email: maya.email });
    // Their own screens read it back, and the Founder sees it on the match.
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.profile).toMatchObject({ handle: '@mayatalks', photo });
    const theirs = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(theirs.body.matches[0]).toMatchObject({ handle: '@mayatalks', photo });

    // Each word keeps its trail: who changed it, from what, and that it was changed here. The picture's says only that one was set.
    const trail = await h.db.select().from(auditEvents).where(eq(auditEvents.actor, affiliate.userId));
    const corrected = trail.filter((row) => row.action === 'creator.profile_corrected');
    expect(corrected).toHaveLength(3);
    expect(corrected.find((row) => 'public_handle' in (row.newValue as Record<string, unknown>))).toMatchObject({
      priorValue: { public_handle: '@maya-settings' },
      newValue: { public_handle: '@mayatalks' },
      internalReason: 'Changed by the affiliate in their homepage settings.',
    });
    const [pictured] = await h.db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.targetId, maya.prospectId), eq(auditEvents.action, 'affiliate.photo_set')));
    expect(pictured).toMatchObject({ actor: `user:${affiliate.userId}`, newValue: { photo: 'uploaded photo' } });
    expect(JSON.stringify(pictured)).not.toContain(photo.slice(30, 60));

    // The same again changes nothing and records nothing.
    await put({ handle: '@mayatalks', photo }).expect(200);
    expect((await h.db.select().from(auditEvents).where(eq(auditEvents.actor, affiliate.userId))).filter((row) => row.action === 'creator.profile_corrected')).toHaveLength(3);

    // A word cannot be emptied or run on, a picture must be a small real one, and a refusal keeps nothing of what came with it.
    expect((await put({ handle: '   ' }).expect(400)).body).toMatchObject({ error: 'invalid_value', title: 'Your details were not saved' });
    expect((await put({ bio: 'x'.repeat(601) }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ bio: 'Kept only if the picture is good.', photo: 'https://example.com/me.png' }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ photo: `data:image/jpeg;base64,${png().toString('base64')}` }).expect(400)).body.error).toBe('invalid_value');
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.profile).toMatchObject({ handle: '@mayatalks', bio: 'Money for students, said plainly.', photo });

    // They may take their picture off.
    expect((await put({ photo: null }).expect(200)).body.profile.photo).toBeNull();

    // Theirs alone: nobody signed out, and no Founder.
    await request(h.app).put('/api/creator/details').send({ handle: '@x' }).expect(401);
    await request(h.app).put('/api/creator/details').set('cookie', founderCookie).send({ handle: '@x' }).expect(403);
  });

  it('preserves a large original for the matched Founder and removes access with the picture', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const other = await founderCampaign();
    const maya = await addAffiliate('maya-original');
    await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const path = `/api/admin/creators/${maya.prospectId}/showcase`;
    const bytes = png(62, 512, 0);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const { body: grant } = await request(h.app).post(`${path}/images`).set('cookie', admin.cookie)
      .send({ hash, type: 'image/png', size: bytes.length }).expect(200);
    const save = (body: object) => request(h.app).put(path).set('cookie', admin.cookie).send(body);
    await save({ pictures: [grant.src] }).expect(400);
    await request(h.app).put(grant.url).set(grant.requiredHeaders).send(bytes).expect(201);
    await save({ pictures: [grant.src], captions: ['Lesson one'] }).expect(200);
    const matches = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(matches.body.matches[0].showcase.pictures).toEqual([grant.src]);
    const image = await request(h.app).get(grant.src).set('cookie', founderCookie).expect(200).expect('Content-Type', 'image/png');
    expect(Buffer.compare(image.body, bytes)).toBe(0);
    await request(h.app).get(grant.src).set('cookie', other.founderCookie).expect(404);
    await save({}).expect(200);
    await request(h.app).get(grant.src).set('cookie', founderCookie).expect(404);
  });

  it('saves uploaded MP4s and serves a byte range to the matched founder', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const other = await founderCampaign();
    const maya = await addAffiliate('maya-video');
    await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const path = `/api/admin/creators/${maya.prospectId}/showcase`;
    const bytes = Buffer.from('000000146674797069736f6d0000000069736f6d', 'hex');
    const hash = createHash('sha256').update(bytes).digest('hex');
    const { body: grant } = await request(h.app).post(path + '/videos').set('cookie', admin.cookie)
      .send({ hash, type: 'video/mp4', size: bytes.length }).expect(200);
    const save = (body: object) => request(h.app).put(path).set('cookie', admin.cookie).send(body);
    const showcase = { videos: [{ url: grant.src, title: 'Preview' }] };
    await save(showcase).expect(400);
    await request(h.app).put(grant.url).set(grant.requiredHeaders).send(bytes).expect(201);
    await save(showcase).expect(200);
    await request(h.app).get(grant.src).set('cookie', founderCookie).set('Range', 'bytes=2-5')
      .expect(206).expect('Content-Range', `bytes 2-5/${bytes.length}`).expect('Content-Length', '4');
    await request(h.app).get(grant.src).set('cookie', other.founderCookie).expect(404);
    await save({}).expect(200);
    await request(h.app).get(grant.src).set('cookie', founderCookie).expect(404);
  });

  it('shows the primary audience statistic for each directory channel even when total followers is set', async () => {
    const examples = [
      ['podcast', 'Listeners', '125 listeners'],
      ['newsletter', 'Readers', '125 readers'],
      ['community', 'Members', '125 members'],
      ['course', 'Students', '125 students'],
      ['student', 'Club members', '125 members'],
      ['niche_marketer', 'People', '125 people'],
    ] as const;
    for (const [platform, label, audience] of examples) {
      const made = await request(h.app).post('/api/admin/creators').set('cookie', admin.cookie)
        .send({ legalName: 'Directory example', publicHandle: '@example', email: randomUUID() + '@example.com', platform }).expect(201);
      await request(h.app).put('/api/admin/creators/' + made.body.prospectId + '/showcase').set('cookie', admin.cookie)
        .send({ stats: [{ label: 'Total followers', value: '9K' }, { label, value: '125' }] }).expect(200);
      const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
      expect(directory.body.affiliates).toContainEqual(expect.objectContaining({ prospectId: made.body.prospectId, audience }));
    }
  });

  it('saves X as the main channel and returns X and Facebook posts in the founder match', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const made = await request(h.app).post('/api/admin/creators').set('cookie', admin.cookie)
      .send({ legalName: 'Maya', publicHandle: 'mayaposts', email: `maya-${randomUUID()}@example.com`, platform: 'x' }).expect(201);
    const messages = [
      { community: 'x', text: 'First look', username: '@mayaposts', photo: null, url: 'https://x.com/mayaposts/status/123' },
      { community: 'facebook', text: 'Meet the group', username: 'Maya', photo: null, url: null },
    ];
    await request(h.app).put(`/api/admin/creators/${made.body.prospectId}/showcase`).set('cookie', admin.cookie).send({ messages, stats: [{ label: 'Total followers', value: '12.5K' }] }).expect(200);
    const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
    expect(directory.body.affiliates).toContainEqual(expect.objectContaining({ prospectId: made.body.prospectId, audience: '12.5K followers' }));
    const counts = await request(h.app).get('/api/admin/affiliate-directory/audiences').set('cookie', admin.cookie).expect(200);
    expect(counts.body.audiences).toEqual(expect.arrayContaining(['12.5K followers']));
    await setMatch(campaignId, made.body.prospectId, 35).expect(201);
    const response = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(response.body.matches[0]).toMatchObject({ platform: 'x', profileUrl: 'https://x.com/mayaposts', showcase: { messages } });
  });

  it('takes what an affiliate has to show from Admin, and gives it to the Founder with the match', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await addAffiliate('maya-shows');
    await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const showcaseOf = (prospectId: string) => `/api/admin/creators/${prospectId}/showcase`;
    const put = (showcase: unknown) => request(h.app).put(showcaseOf(maya.prospectId)).set('cookie', admin.cookie).send(showcase as object);
    const picture = `data:image/png;base64,${png(80).toString('base64')}`;

    // Only what can be shown: a video's own address, small pictures, numbers with both halves.
    expect((await put({ videos: [{ url: 'https://www.youtube.com/@mayaspeaks' }] }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ videos: [{ url: 'https://youtu.be/dQw4w9WgXcQ', thumbnail: 'https://elsewhere.example/still.jpg' }] }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ pictures: ['https://example.com/club.png'] }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ pictures: [picture, `data:image/png;base64,${png(81).toString('base64')}`, `data:image/png;base64,${png(82).toString('base64')}`, `data:image/png;base64,${png(83).toString('base64')}`] }).expect(400)).body.error).toBe('out_of_range');
    expect((await put({ stats: [{ label: 'Members', value: '' }] }).expect(400)).body.error).toBe('invalid_value');

    const showcase = {
      videos: [
        { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube', title: 'How I budget', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
        { url: 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302', platform: 'tiktok', title: null, thumbnail: null },
      ],
      posts: [{
        url: 'https://mayaspeaks.example/budgeting',
        title: 'Budgeting on a student loan',
        site: 'Maya Speaks',
        publishedAt: '2026-11-01T09:00:00.000Z',
        cover: null,
        body: [{ kind: 'heading', text: 'Start with rent' }, { kind: 'paragraph', text: 'Rent first.\nThen food.' }, { kind: 'bullet', text: 'Rent' }],
        cut: false,
      }],
      messages: [{ community: 'discord', text: 'New finance tool just released.\nYou all get a discount.', username: '@maya', photo: picture, url: null }],
      pictures: [picture],
      captions: ['Our first meeting'],
      stats: [{ label: 'Average views', value: '320K' }, { label: 'Engagement rate', value: '4.1%' }, { label: 'Posts a week', value: '3' }],
      reach: { lifetimeViews: 9_174_741, audience: '250000 subscribers' },
      channels: [
        { platform: 'tiktok', url: 'https://www.tiktok.com/@mayaspeaks', handle: null, audience: '1444 followers', lifetimeViews: 0 },
        ...Array.from({ length: 10 }, (_, i) => ({ platform: 'website', url: `https://maya${i}.example/`, handle: null, audience: null })),
      ],
    };
    // Sent with tracking on the address and the platform wrong: stored plain, and read from the address.
    const saved = await put({
      ...showcase,
      videos: [{ ...showcase.videos[0], url: 'https://youtu.be/dQw4w9WgXcQ?si=tracking', platform: 'tiktok' }, { url: 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302?lang=en' }],
    }).expect(200);
    expect(saved.body).toEqual({ showcase });

    // The trail says what was set, never a picture itself.
    const [trail] = await h.db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.targetId, maya.prospectId), eq(auditEvents.action, 'affiliate.showcase_set')));
    expect(trail?.newValue).toEqual({
      videos: showcase.videos.map((video) => video.url),
      posts: ['https://mayaspeaks.example/budgeting'],
      // A message is recorded by where it was posted, never by its words.
      messages: ['discord'],
      pictures: 1,
      hasCourse: false,
      captions: ['Our first meeting'],
      stats: ['Average views: 320K', 'Engagement rate: 4.1%', 'Posts a week: 3'],
      reach: showcase.reach,
      channels: showcase.channels.map(channel => channel.url),
    });
    expect(JSON.stringify(trail)).not.toContain('New finance tool');
    expect(JSON.stringify(trail)).not.toContain(picture.slice(30, 60));

    // Admin's record of them has it, with the channel link to read their videos from.
    const record = await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', admin.cookie).expect(200);
    expect(record.body.showcase).toEqual(showcase);
    expect(record.body.channelLink).toBeNull();
    // The Founder gets it with the match, and still no name or email.
    const theirs = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(theirs.body.matches[0].showcase).toEqual(showcase);
    expect(JSON.stringify(theirs.body)).not.toContain(maya.email);
    // An answer comes back as the list gave the match, with what they show: the Founder's screen puts the answered
    // match in the profile's place, and one sent back without it emptied the card and the numbers until a reload.
    const visibility = (metric: string, visible: boolean) => request(h.app)
      .patch(`/api/admin/creators/${maya.prospectId}/showcase/stat-visibility`).set('cookie', admin.cookie).send({ metric, visible });
    await Promise.all([visibility('showFollowers', false).expect(200), visibility('showViews', false).expect(200)]);
    const founderReach = async () => (await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`)
      .set('cookie', founderCookie).expect(200)).body.matches[0].showcase.reach;
    expect(await founderReach()).toEqual({ ...showcase.reach, showFollowers: false, showViews: false });
    await visibility('showFollowers', true).expect(200);
    expect(await founderReach()).toEqual({ ...showcase.reach, showViews: false });
    await visibility('stat:engagement rate', false).expect(200);
    await visibility('share', false).expect(200);
    expect(await founderReach()).toEqual({ ...showcase.reach, showViews: false, hiddenStats: ['stat:engagement rate', 'share'] });
    await visibility('stat:engagement rate', true).expect(200);
    expect(await founderReach()).toEqual({ ...showcase.reach, showViews: false, hiddenStats: ['share'] });
    const reorder = (order: unknown) => request(h.app).patch(`/api/admin/creators/${maya.prospectId}/showcase/stat-order`)
      .set('cookie', admin.cookie).send({ order });
    const order = ['share', 'showViews', 'channel:tiktok', 'audience'];
    await Promise.all([reorder(order).expect(200), visibility('share', true).expect(200)]);
    await reorder(['share', 'share']).expect(400);
    await reorder(['other']).expect(400);
    expect(await founderReach()).toEqual({ ...showcase.reach, showViews: false, statOrder: order });
    await visibility('showViews', true).expect(200);
    expect(await founderReach()).toEqual({ ...showcase.reach, statOrder: order });
    await reorder([]).expect(200);
    const shown = theirs.body.matches[0] as { associationId: string };
    const answered = await request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${shown.associationId}/decision`)
      .set('cookie', founderCookie)
      .send({ decision: 'accept' })
      .expect(200);
    expect(answered.body.match).toEqual({ ...theirs.body.matches[0], decision: 'accept' });
    expect(answered.body.match.showcase).toEqual(showcase);
    expect(JSON.stringify(answered.body)).not.toContain(maya.email);
    // The lists of affiliates do not carry it: it is read only where it is shown.
    const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
    expect(JSON.stringify(directory.body)).not.toContain(picture.slice(30, 60));

    // Set whole each time: sending nothing clears it.
    expect((await put({}).expect(200)).body).toEqual({ showcase: { videos: [], posts: [], messages: [], pictures: [], captions: [], stats: [], channels: [] } });
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200)).body.matches[0].showcase).toEqual({ videos: [], posts: [], messages: [], pictures: [], captions: [], stats: [], channels: [] });
    // A post that is not words only is refused whole.
    expect((await put({ posts: [{ ...showcase.posts[0], body: [{ kind: 'html', text: '<b>x</b>' }] }] }).expect(400)).body.error).toBe('invalid_value');

    // Reading one post is Admin's, and nowhere private is read.
    await request(h.app).post('/api/admin/affiliate-channel/post').send({ url: 'https://mayaspeaks.example/budgeting' }).expect(401);
    await request(h.app).post('/api/admin/affiliate-channel/post').set('cookie', founderCookie).send({ url: 'https://mayaspeaks.example/budgeting' }).expect(403);
    expect((await request(h.app).post('/api/admin/affiliate-channel/post').set('cookie', admin.cookie).send({ url: 'http://127.0.0.1:3100/healthz' }).expect(400)).body.error).toBe('invalid_value');

    // Admin only, and only someone who is on the list.
    await request(h.app).put(showcaseOf(maya.prospectId)).send(showcase).expect(401);
    await request(h.app).put(showcaseOf(maya.prospectId)).set('cookie', founderCookie).send(showcase).expect(403);
    await request(h.app).put(showcaseOf(randomUUID())).set('cookie', admin.cookie).send(showcase).expect(404);

    // Reading a channel is Admin's too. An unavailable profile still gives its handle.
    await request(h.app).post('/api/admin/affiliate-channel/videos').send({ url: 'https://www.instagram.com/mayaspeaks/' }).expect(401);
    await request(h.app).post('/api/admin/affiliate-channel/videos').set('cookie', founderCookie).send({ url: 'https://www.instagram.com/mayaspeaks/' }).expect(403);
    const unavailable = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 404 }));
    try {
      const instagram = await request(h.app).post('/api/admin/affiliate-channel/videos').set('cookie', admin.cookie).send({ url: 'https://www.instagram.com/mayaspeaks/' }).expect(200);
      expect(instagram.body).toMatchObject({ platform: 'instagram', listed: false, videos: [], profile: { handle: '@mayaspeaks', name: null, photo: null } });
    } finally {
      unavailable.mockRestore();
    }
    expect((await request(h.app).post('/api/admin/affiliate-channel/videos').set('cookie', admin.cookie).send({ url: 'https://youtu.be/dQw4w9WgXcQ' }).expect(400)).body.error).toBe('invalid_value');
    // One video by its address: a reel is taken as it is.
    const reel = await request(h.app).post('/api/admin/affiliate-channel/video').set('cookie', admin.cookie).send({ url: 'https://www.instagram.com/reels/C8Qk1zJy0aB/?igsh=x' }).expect(200);
    expect(reel.body).toEqual({ video: { url: 'https://www.instagram.com/reel/C8Qk1zJy0aB/', platform: 'instagram', title: null, thumbnail: null }, playable: true });
    expect((await request(h.app).post('/api/admin/affiliate-channel/video').set('cookie', admin.cookie).send({ url: 'https://www.instagram.com/mayaspeaks/' }).expect(400)).body.error).toBe('invalid_value');
  });

  it('lets a matched affiliate hand in their posts, and shows Admin every one', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const maya = await addAffiliate('maya-posts');
    const set = await setMatch(campaignId, maya.prospectId, 35).expect(201);
    const associationId = set.body.matches[0].associationId as string;
    const affiliate = await onboard(maya.prospectId, maya.email);
    const handIn = (url: unknown, channel?: unknown, cookie = affiliate.cookie) =>
      request(h.app).post(`/api/creator/matches/${associationId}/posts`).set('cookie', cookie).send({ url, channel });

    // Not before both sides have accepted.
    await request(h.app).post(`/api/creator/matches/${associationId}/decision`).set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    expect((await handIn('https://www.tiktok.com/@maya/video/1', 'tiktok').expect(422)).body.error).toBe('not_matched');
    await request(h.app)
      .post(`/api/founder/campaigns/${campaignId}/matches/${associationId}/decision`)
      .set('cookie', founderCookie)
      .send({ decision: 'accept' })
      .expect(200);

    // A whole web address, or nothing is handed in.
    expect((await handIn('tiktok.com/@maya').expect(400)).body.error).toBe('invalid_value');
    expect((await handIn('javascript:alert(1)').expect(400)).body.error).toBe('invalid_value');

    const first = await handIn('https://www.tiktok.com/@maya/video/1', 'tiktok').expect(201);
    expect(first.body.post).toMatchObject({ url: 'https://www.tiktok.com/@maya/video/1', channel: 'tiktok', status: 'submitted' });
    // The same link again is the same post, not a second one.
    expect((await handIn('https://www.tiktok.com/@maya/video/1', 'tiktok').expect(200)).body.post.id).toBe(first.body.post.id);
    // A channel the form does not offer is not recorded as one.
    const second = await handIn('https://www.instagram.com/reel/abc/', 'myspace').expect(201);
    expect(second.body.post.channel).toBeNull();
    // Their link has not gone live, and the posts are in anyway: a matched affiliate is seen as they post.
    const [link] = await h.db.select().from(trackingLinks).where(eq(trackingLinks.associationId, associationId));
    expect(link?.active).toBe(false);
    expect(await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.associationId, associationId))).toHaveLength(2);

    // Admin sees them on the affiliate's record, beside the Founder, newest first, and counts them on the list.
    const record = await request(h.app).get(`/api/admin/creators/${maya.prospectId}/matches`).set('cookie', admin.cookie).expect(200);
    expect((record.body.campaigns[0].posts as Array<{ url: string }>).map((post) => post.url)).toEqual([
      'https://www.instagram.com/reel/abc/',
      'https://www.tiktok.com/@maya/video/1',
    ]);
    expect(record.body.campaigns[0].posts[1]).toMatchObject({ channel: 'tiktok', status: 'submitted' });
    expect((await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200)).body.matches[0].posts).toHaveLength(2);
    const directory = await request(h.app).get('/api/admin/affiliate-directory').set('cookie', admin.cookie).expect(200);
    expect((directory.body.affiliates as Array<{ prospectId: string; posts: number }>).find((row) => row.prospectId === maya.prospectId)?.posts).toBe(2);
    // And so does the affiliate, on their own campaign.
    const mine = await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200);
    expect(mine.body.pitches[0].posts).toHaveLength(2);

    // Nobody else hands in a post for it, and nobody signed out does.
    const other = await addAffiliate('not-maya');
    const otherSet = await setMatch(campaignId, other.prospectId, 20).expect(201);
    expect(otherSet.body.matches).toHaveLength(2);
    const stranger = await onboard(other.prospectId, other.email);
    expect((await handIn('https://www.tiktok.com/@x/video/9', 'tiktok', stranger.cookie).expect(404)).body.error).toBe('not_found');
    await request(h.app).post(`/api/creator/matches/${associationId}/posts`).send({ url: 'https://www.tiktok.com/@x/video/9' }).expect(401);
    await request(h.app).post(`/api/creator/matches/${associationId}/posts`).set('cookie', founderCookie).send({ url: 'https://www.tiktok.com/@x/video/9' }).expect(403);
  });

  it('shows an uploaded post to its affiliate and reviewer, then to its founder after approval', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('posted-file');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId;
    const affiliate = await onboard(creator.prospectId, creator.email);
    const path = '/api/creator/matches/' + id;
    await request(h.app).post(path + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
    const bytes = png();
    const hash = createHash('sha256').update(bytes).digest('hex');
    const grant = await request(h.app).post(path + '/post-upload').set('cookie', affiliate.cookie).send({ hash, size: bytes.length, ext: 'png' }).expect(200);
    await request(h.app).put(grant.body.url).set(grant.body.requiredHeaders).send(bytes).expect(201);
    const submitted = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie).send({ url: grant.body.src, channel: 'community' }).expect(201);
    for (const cookie of [affiliate.cookie, admin.cookie]) {
      const seen = await request(h.app).get(grant.body.src).set('cookie', cookie).expect(200);
      expect(seen.body).toEqual(bytes);
    }
    await request(h.app).get(grant.body.src).set('cookie', founderCookie).expect(404);
    await request(h.app).post('/api/admin/post-submissions/' + submitted.body.post.id + '/decide').set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const range = await request(h.app).get(grant.body.src).set('cookie', founderCookie).set('Range', 'bytes=1-4').expect(206);
    expect(range.body).toEqual(bytes.subarray(1, 5));
    const other = await founderCampaign();
    await request(h.app).get(grant.body.src).set('cookie', other.founderCookie).expect(404);
  });

  it('lets Admin hand a post in for an affiliate and change what a post says (2026-12-02)', async () => {
    // The owner: "you should be able to edit this from the admin dash also you should also be able to post for an
    // affiliate from the admin dash".
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('admin-posts-for');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId as string;
    const affiliate = await onboard(creator.prospectId, creator.email);
    const handInFor = (body: Record<string, unknown>) => request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', admin.cookie).send(body);

    // Not before both sides have accepted, as for the affiliate themselves.
    expect((await handInFor({ url: 'https://example.com/club/flyer', channel: 'community' }).expect(422)).body.error).toBe('not_matched');
    await request(h.app).post('/api/creator/matches/' + id + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);

    // Handed in by Admin: it waits to be checked as theirs do, it is theirs in their own list, and the trail says who.
    const handed = await handInFor({ url: 'https://example.com/club/flyer', channel: 'community', caption: '  Flyer  night ', description: 'Pinned in the club chat.' }).expect(201);
    expect(handed.body.post).toMatchObject({ url: 'https://example.com/club/flyer', channel: 'community', caption: 'Flyer night', description: 'Pinned in the club chat.', status: 'submitted' });
    const postId = handed.body.post.id as string;
    const [row] = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, postId));
    expect(row?.submittedBy).toBe(`admin:${admin.id}`);
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.pitches[0].posts.map((post: { id: string }) => post.id)).toEqual([postId]);
    // Only for an affiliate set for this Founder, and only a link.
    await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/00000000-0000-4000-8000-000000000000/posts`).set('cookie', admin.cookie).send({ url: 'https://example.com/x', channel: 'other' }).expect(404);
    expect((await handInFor({ url: 'not a link', channel: 'other' }).expect(400)).body.error).toBe('invalid_value');
    // Not by an affiliate.
    await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', affiliate.cookie).send({ url: 'https://example.com/y', channel: 'other' }).expect(403);

    // Admin changes what it says, within the affiliate's own limits; the post and its check stay as they are.
    const words = (body: Record<string, unknown>) => request(h.app).patch(`/api/admin/post-submissions/${postId}/words`).set('cookie', admin.cookie).send(body);
    const edited = await words({ caption: 'Flyer night, week one', description: '' }).expect(200);
    expect(edited.body.post).toMatchObject({ id: postId, caption: 'Flyer night, week one', description: null, status: 'submitted', url: 'https://example.com/club/flyer' });
    expect((await words({ caption: 'x'.repeat(221) }).expect(400)).body.error).toBe('invalid_value');
    await request(h.app).patch(`/api/admin/post-submissions/${postId}/words`).set('cookie', affiliate.cookie).send({ caption: 'mine' }).expect(403);
    await request(h.app).patch('/api/admin/post-submissions/00000000-0000-4000-8000-000000000000/words').set('cookie', admin.cookie).send({ caption: 'x' }).expect(404);
  });

  it('lets Admin replace the picture a post is drawn by, keeping what it was handed in as (2026-12-03)', async () => {
    // The owner: "admin should be able to edit these and replace the image itself".
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('picture-swap');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId as string;
    const affiliate = await onboard(creator.prospectId, creator.email);
    const path = '/api/creator/matches/' + id;
    await request(h.app).post(path + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
    /** Admin uploads a file for a post and puts it on the post. */
    const replaceWith = async (postId: string, bytes: Buffer, ext: string, status: number) => {
      const hash = createHash('sha256').update(bytes).digest('hex');
      const grant = await request(h.app).post(`/api/admin/post-submissions/${postId}/upload`).set('cookie', admin.cookie).send({ hash, size: bytes.length, ext }).expect(200);
      expect(grant.body.src).toBe(`/api/post-media/${id}/${hash}.${ext}`);
      await request(h.app).put(grant.body.url).set(grant.body.requiredHeaders).send(bytes).expect(201);
      return request(h.app).put(`/api/admin/post-submissions/${postId}/media`).set('cookie', admin.cookie).send({ src: grant.body.src }).expect(status);
    };
    const adminPost = async (postId: string) =>
      ((await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200)).body.matches[0].posts as { id: string; url: string; still: string | null; stillCrop: unknown }[]).find((post) => post.id === postId)!;

    // A post handed in as a file: the new picture is what is drawn, the file they handed in stays theirs, and any
    // framing of the picture before goes.
    const first = png(102);
    const firstHash = createHash('sha256').update(first).digest('hex');
    const grant = await request(h.app).post(path + '/post-upload').set('cookie', affiliate.cookie).send({ hash: firstHash, size: first.length, ext: 'png' }).expect(200);
    await request(h.app).put(grant.body.url).set(grant.body.requiredHeaders).send(first).expect(201);
    const filePost = (await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie).send({ url: grant.body.src, channel: 'community', caption: 'The flyer' }).expect(201)).body.post.id as string;
    await request(h.app).put(`/api/admin/post-submissions/${filePost}/still-crop`).set('cookie', admin.cookie).send({ crop: { fit: 'cover', x: 20, y: 50, zoom: 150 } }).expect(200);
    // Shown whole on a soft blurred copy of itself (2026-12-04): Proovd makes it from the file they handed in.
    const fromFile = (await request(h.app).put(`/api/admin/post-submissions/${filePost}/still-crop`).set('cookie', admin.cookie)
      .send({ crop: { fit: 'contain', x: 50, y: 50, zoom: 100, backdrop: 'blur' }, layout: 'tile' }).expect(200)).body.stillCropTile;
    expect(fromFile).toMatchObject({ fit: 'contain', backdrop: 'blur', blur: expect.stringMatching(/^data:image\/webp;base64,/) });
    const second = png(200);
    const swapped = await replaceWith(filePost, second, 'png', 200);
    expect(swapped.body.post).toMatchObject({ id: filePost, url: grant.body.src, caption: 'The flyer', status: 'submitted', stillCrop: null });
    expect((await request(h.app).get(grant.body.src).set('cookie', admin.cookie).expect(200)).body).toEqual(first);
    const fileDrawn = await adminPost(filePost);
    expect(fileDrawn.still).toMatch(new RegExp(`^/api/admin/post-submissions/${filePost}/still\\?v=[0-9a-f]{12}$`));
    expect((await request(h.app).get(fileDrawn.still!).set('cookie', admin.cookie).expect(200)).headers['content-type']).toBe('image/webp');
    // Only a picture.
    expect((await replaceWith(filePost, Buffer.from('A note, not a picture.'), 'txt', 400)).body.error).toBe('invalid_value');

    // A post handed in as a link keeps its link, and is drawn by the new picture, held as a still is.
    const linkPost = (await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', admin.cookie)
      .send({ url: 'https://example.com/club/flyer-night', channel: 'community' }).expect(201)).body.post.id as string;
    await replaceWith(linkPost, png(30, 8), 'png', 200);
    const drawn = await adminPost(linkPost);
    expect(drawn.url).toBe('https://example.com/club/flyer-night');
    expect(drawn.still).toMatch(new RegExp(`^/api/admin/post-submissions/${linkPost}/still\\?v=[0-9a-f]{12}$`));
    const held = await request(h.app).get(drawn.still!).set('cookie', admin.cookie).expect(200);
    expect(held.headers['content-type']).toBe('image/webp');
    // Replaced again, it is at an address of its own, so a browser holding the one before asks for the new one.
    await replaceWith(linkPost, png(240, 8), 'png', 200);
    const again = await adminPost(linkPost);
    expect(again.still).not.toBe(drawn.still);
    // Only a picture for a link.
    expect((await replaceWith(linkPost, Buffer.from('A note, not a picture.'), 'txt', 400)).body.error).toBe('invalid_value');

    // Shown whole, with a colour around it or a soft blurred copy of itself that Proovd makes (2026-12-04, the owner:
    // "for show it whole I wanna decide the background color or make me be able to choose a gradient soft smooth
    // blurred version of the pic").
    const framePath = `/api/admin/post-submissions/${linkPost}/still-crop`;
    const frame = (crop: Record<string, unknown>) => request(h.app).put(framePath).set('cookie', admin.cookie).send({ crop });
    const whole = { fit: 'contain', x: 50, y: 50, zoom: 100 };
    expect((await frame({ ...whole, backdrop: '#FF7A1A' }).expect(200)).body).toEqual({ stillCrop: { ...whole, backdrop: '#ff7a1a' } });
    expect((await frame({ ...whole, backdrop: 'red' }).expect(400)).body.error).toBe('invalid_value');
    const sent = 'data:image/webp;base64,AAAA';
    const blurred = (await frame({ ...whole, backdrop: 'blur', blur: sent }).expect(200)).body.stillCrop as { blur: string };
    expect(blurred).toMatchObject({ ...whole, backdrop: 'blur', blur: expect.stringMatching(/^data:image\/webp;base64,/) });
    expect(blurred.blur).not.toBe(sent);
    expect(blurred.blur.length).toBeLessThan(16_000);
    // A copy sent with a colour is not Proovd's, and is left off; filling the frame leaves nothing around it.
    expect((await frame({ ...whole, backdrop: '#000000', blur: blurred.blur }).expect(200)).body).toEqual({ stillCrop: { ...whole, backdrop: '#000000' } });
    expect((await frame({ fit: 'cover', x: 50, y: 50, zoom: 100, backdrop: '#000000' }).expect(200)).body).toEqual({ stillCrop: { fit: 'cover', x: 50, y: 50, zoom: 100 } });
    const keptFrame = (await frame({ ...whole, backdrop: 'blur' }).expect(200)).body.stillCrop;
    expect((await adminPost(linkPost)).stillCrop).toEqual(keptFrame);

    // Accepted, the Founder's dashboard draws the new picture, framed as it was kept.
    await request(h.app).post(`/api/admin/post-submissions/${linkPost}/decide`).set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const theirs = (await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200)).body.posts
      .find((post: { submissionId: string }) => post.submissionId === linkPost) as { still: string; stillCrop: unknown };
    expect(theirs.stillCrop).toEqual(keptFrame);
    expect(theirs.still).toMatch(new RegExp(`^/api/founder/campaigns/${campaignId}/home/posts/${linkPost}/still\\?v=${again.still!.split('?v=')[1]}$`));
    expect((await request(h.app).get(theirs.still).set('cookie', founderCookie).expect(200)).headers['content-type']).toBe('image/webp');

    // A file of another partnership's is not this post's; and none of it is the affiliate's or the Founder's to do.
    const elsewhere = `/api/post-media/${randomUUID()}/${'a'.repeat(64)}.png`;
    expect((await request(h.app).put(`/api/admin/post-submissions/${linkPost}/media`).set('cookie', admin.cookie).send({ src: elsewhere }).expect(400)).body.error).toBe('invalid_value');
    await request(h.app).post(`/api/admin/post-submissions/${linkPost}/upload`).set('cookie', affiliate.cookie).send({ hash: 'a'.repeat(64), size: 10, ext: 'png' }).expect(403);
    await request(h.app).put(`/api/admin/post-submissions/${linkPost}/media`).set('cookie', founderCookie).send({ src: elsewhere }).expect(403);
    await request(h.app).post('/api/admin/post-submissions/00000000-0000-4000-8000-000000000000/upload').set('cookie', admin.cookie).send({ hash: 'a'.repeat(64), size: 10, ext: 'png' }).expect(404);
  });

  it('lets an affiliate write about a post, change what they wrote and take it back, and shows the Founder the words (2026-11-30)', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('club-poster');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId as string;
    const affiliate = await onboard(creator.prospectId, creator.email);
    const path = '/api/creator/matches/' + id;
    await request(h.app).post(path + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
    const bytes = png();
    const hash = createHash('sha256').update(bytes).digest('hex');
    const grant = await request(h.app).post(path + '/post-upload').set('cookie', affiliate.cookie).send({ hash, size: bytes.length, ext: 'png' }).expect(200);
    await request(h.app).put(grant.body.url).set(grant.body.requiredHeaders).send(bytes).expect(201);

    // The post as a file, with a caption and a description: each tidied, each within its limit.
    expect((await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie).send({ url: grant.body.src, channel: 'student', caption: 'x'.repeat(221) }).expect(400)).body.error).toBe('invalid_value');
    const submitted = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: grant.body.src, channel: 'student', caption: '  Our  club’s flyer ', description: 'Pinned in the CS club chat.\r\n300 members.' })
      .expect(201);
    const postId = submitted.body.post.id as string;
    expect(submitted.body.post).toMatchObject({ caption: 'Our club’s flyer', description: 'Pinned in the CS club chat.\n300 members.', status: 'submitted' });

    // They change what they wrote; the post itself and its check stay as they are.
    const edited = await request(h.app).patch(`${path}/posts/${postId}`).set('cookie', affiliate.cookie).send({ caption: 'The flyer, week one', description: '', channel: 'community' }).expect(200);
    expect(edited.body.post).toMatchObject({ id: postId, url: grant.body.src, caption: 'The flyer, week one', description: null, channel: 'community', status: 'submitted' });
    // Nobody else changes it or takes it back.
    const other = await addAffiliate('not-club-poster');
    await setMatch(campaignId, other.prospectId, 20).expect(201);
    const stranger = await onboard(other.prospectId, other.email);
    await request(h.app).patch(`${path}/posts/${postId}`).set('cookie', stranger.cookie).send({ caption: 'mine' }).expect(404);
    await request(h.app).delete(`${path}/posts/${postId}`).set('cookie', stranger.cookie).expect(404);

    // Accepted, the Founder sees it with what the affiliate wrote.
    await request(h.app).post('/api/admin/post-submissions/' + postId + '/decide').set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const seen = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(seen.body.posts).toEqual([expect.objectContaining({ submissionId: postId, caption: 'The flyer, week one', description: null, status: 'passed' })]);

    // Taken back: it stops counting, the Founder no longer sees it, and it is off the affiliate's own list.
    await request(h.app).delete(`${path}/posts/${postId}`).set('cookie', affiliate.cookie).expect(200);
    const [row] = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, postId));
    expect(row?.status).toBe('removed');
    expect(row?.withdrawnAt).toBeInstanceOf(Date);
    expect((await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200)).body.posts).toEqual([]);
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.pitches[0].posts).toEqual([]);
    await request(h.app).patch(`${path}/posts/${postId}`).set('cookie', affiliate.cookie).send({ caption: 'again' }).expect(404);

    // A link taken back can be handed in again: it comes back, to be checked again.
    const link = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie).send({ url: 'https://example.com/club/post-1', channel: 'community' }).expect(201);
    await request(h.app).delete(`${path}/posts/${link.body.post.id}`).set('cookie', affiliate.cookie).expect(200);
    const back = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie).send({ url: 'https://example.com/club/post-1', channel: 'community', caption: 'Back again' }).expect(201);
    expect(back.body.post).toMatchObject({ id: link.body.post.id, status: 'submitted', caption: 'Back again' });
    expect((await request(h.app).get('/api/creator/matches').set('cookie', affiliate.cookie).expect(200)).body.pitches[0].posts).toHaveLength(1);
  });

  it('keeps a post’s picture as its affiliate chose it, framed, and lets Admin frame it again (2026-12-01)', async () => {
    // The owner: a newsletter's picture chosen from "all pics on that website", or uploaded, else "the placeholder",
    // and "the pic cropping editor" on the affiliate's side and Admin's.
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('letter-writer');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId as string;
    const affiliate = await onboard(creator.prospectId, creator.email);
    const path = '/api/creator/matches/' + id;
    await request(h.app).post(path + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
    const bytes = png();
    const hash = createHash('sha256').update(bytes).digest('hex');
    const grant = await request(h.app).post(path + '/post-upload').set('cookie', affiliate.cookie).send({ hash, size: bytes.length, ext: 'png' }).expect(200);
    await request(h.app).put(grant.body.url).set(grant.body.requiredHeaders).send(bytes).expect(201);
    const crop = { fit: 'cover', x: 30, y: 60, zoom: 150 };

    // A framing that is not one, or a picture that is not one they can give, is refused, and nothing is handed in.
    expect((await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: 'https://letters.example.com/issue-1', channel: 'newsletter', picture: grant.body.src, pictureCrop: { ...crop, x: 120 } }).expect(400)).body.error).toBe('invalid_value');
    expect((await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: 'https://letters.example.com/issue-1', channel: 'newsletter', picture: 'javascript:alert(1)' }).expect(422)).body.error).toBe('unreadable');

    // A picture they uploaded, framed: kept as theirs, never read over from the page.
    const chosen = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: 'https://letters.example.com/issue-1', channel: 'newsletter', picture: grant.body.src, pictureCrop: crop }).expect(201);
    expect(chosen.body.post.stillCrop).toEqual(crop);
    // None at all: the placeholder, and still never read from the page.
    const none = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: 'https://letters.example.com/issue-2', channel: 'newsletter', picture: null }).expect(201);
    const rows = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.associationId, id));
    const byId = new Map(rows.map(row => [row.id, row]));
    expect([byId.get(chosen.body.post.id)?.still, byId.get(chosen.body.post.id)?.stillChosen]).toEqual([grant.body.src, true]);
    expect([byId.get(none.body.post.id)?.still, byId.get(none.body.post.id)?.stillChosen]).toEqual([null, true]);
    const readsPage: WebGet = vi.fn(async () => null);
    expect(await keepPostStill(h.db, none.body.post.id, undefined, readsPage)).toBeNull();
    // Its writing is still looked for; its picture is not asked of the page.
    expect(vi.mocked(readsPage).mock.calls.every(([address]) => address === 'https://letters.example.com/issue-2')).toBe(true);
    expect((await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, none.body.post.id)))[0]?.still).toBeNull();

    // Admin sees the chosen picture and its framing while checking the post, and frames it again.
    const listed = (await request(h.app).get(matchesOf(campaignId)).set('cookie', admin.cookie).expect(200)).body.matches[0].posts as Array<Record<string, unknown>>;
    expect(listed.find(post => post['id'] === chosen.body.post.id)).toMatchObject({ still: grant.body.src, stillCrop: crop });
    const whole = { fit: 'contain', x: 50, y: 50, zoom: 100 };
    expect((await request(h.app).put('/api/admin/post-submissions/' + chosen.body.post.id + '/still-crop').set('cookie', admin.cookie).send({ crop: { ...whole, zoom: 999 } }).expect(400)).body.error).toBe('invalid_value');
    expect((await request(h.app).put('/api/admin/post-submissions/' + chosen.body.post.id + '/still-crop').set('cookie', admin.cookie).send({ crop: whole }).expect(200)).body).toEqual({ stillCrop: whole });
    expect((await request(h.app).put('/api/admin/post-submissions/' + none.body.post.id + '/still-crop').set('cookie', admin.cookie).send({ crop: whole }).expect(422)).body.error).toBe('no_picture');
    await request(h.app).put('/api/admin/post-submissions/' + chosen.body.post.id + '/still-crop').set('cookie', affiliate.cookie).send({ crop: whole }).expect(403);
    const [audit] = await h.db.select().from(auditEvents).where(and(eq(auditEvents.action, 'creator_post.still_cropped'), eq(auditEvents.targetId, id)));
    expect(audit?.newValue).toEqual({ submissionId: chosen.body.post.id, stillCrop: whole });

    // Accepted, the Founder's dashboard draws it as framed.
    await request(h.app).post('/api/admin/post-submissions/' + chosen.body.post.id + '/decide').set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const seen = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(seen.body.posts.find((post: { submissionId: string }) => post.submissionId === chosen.body.post.id)).toMatchObject({ still: grant.body.src, stillCrop: whole });

    // The affiliate frames their own again from their list.
    const edited = await request(h.app).patch(`${path}/posts/${chosen.body.post.id}`).set('cookie', affiliate.cookie).send({ caption: '', description: '', pictureCrop: crop }).expect(200);
    expect(edited.body.post.stillCrop).toEqual(crop);

    // Active posts' framing is its own (2026-12-02): handed in, edited, set by Admin, and sent to the Founder apart.
    const tall = { fit: 'cover', x: 80, y: 40, zoom: 130 };
    const framedTwice = await request(h.app).post(path + '/posts').set('cookie', affiliate.cookie)
      .send({ url: 'https://letters.example.com/issue-3', channel: 'newsletter', picture: grant.body.src, pictureCrop: crop, pictureCropTile: tall }).expect(201);
    expect(framedTwice.body.post).toMatchObject({ stillCrop: crop, stillCropTile: tall });
    expect((await request(h.app).put('/api/admin/post-submissions/' + framedTwice.body.post.id + '/still-crop').set('cookie', admin.cookie).send({ crop: whole, layout: 'sideways' }).expect(400)).body.error).toBe('invalid_value');
    expect((await request(h.app).put('/api/admin/post-submissions/' + framedTwice.body.post.id + '/still-crop').set('cookie', admin.cookie).send({ crop: whole, layout: 'tile' }).expect(200)).body).toEqual({ stillCropTile: whole });
    const [twice] = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, framedTwice.body.post.id));
    expect([twice?.stillCrop, twice?.stillCropTile]).toEqual([crop, whole]);
    await request(h.app).post('/api/admin/post-submissions/' + framedTwice.body.post.id + '/decide').set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const both = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(both.body.posts.find((post: { submissionId: string }) => post.submissionId === framedTwice.body.post.id)).toMatchObject({ stillCrop: crop, stillCropTile: whole });
  });

  it('reads a newsletter page’s pictures for its affiliate, and keeps the one they choose as Proovd holds a still', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const creator = await addAffiliate('letter-reader');
    const set = await setMatch(campaignId, creator.prospectId, 35).expect(201);
    const id = set.body.matches[0].associationId as string;
    const affiliate = await onboard(creator.prospectId, creator.email);
    await request(h.app).post('/api/creator/matches/' + id + '/decision').set('cookie', affiliate.cookie).send({ decision: 'accept' }).expect(200);
    await request(h.app).post('/api/founder/campaigns/' + campaignId + '/matches/' + id + '/decision').set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
    const cover = png(40);
    const page = '<html><head><meta property="og:image" content="/img/cover.png"></head><body><img src="https://letters.example.com/img/chart.png" width="600"><img src="https://letters.example.com/cdn-cgi/image/width=1200/img/cover.png" width="600"><img src="/img/chart-300x200.png" width="300"><img src="/icon.png" width="16"></body></html>';
    const web: WebGet = async (url) => (url === 'https://letters.example.com/issue-12'
      ? { url, type: 'text/html', bytes: Buffer.from(page) }
      : url === 'https://letters.example.com/img/cover.png' ? { url, type: 'image/png', bytes: cover } : null);

    // Its pictures, the one the page chose to be shown by first, one of each however many sizes it is offered in, and no icon.
    expect(await listMatchPagePictures(h.db, { userId: affiliate.userId, associationId: id, url: 'https://letters.example.com/issue-12' }, web))
      .toEqual({ ok: true, pictures: ['https://letters.example.com/img/cover.png', 'https://letters.example.com/img/chart.png'], videos: [] });
    // Only their own partnership's.
    const stranger = await addAffiliate('not-a-letter-reader');
    await setMatch(campaignId, stranger.prospectId, 20).expect(201);
    const strangerUser = await onboard(stranger.prospectId, stranger.email);
    expect(await listMatchPagePictures(h.db, { userId: strangerUser.userId, associationId: id, url: 'https://letters.example.com/issue-12' }, web)).toMatchObject({ ok: false, code: 'not_found' });

    // Chosen, it is held as a picture Proovd keeps, as any read still is.
    const handed = await submitMatchPost(h.db, { userId: affiliate.userId, associationId: id, url: 'https://letters.example.com/issue-12', channel: 'newsletter', picture: 'https://letters.example.com/img/cover.png' }, undefined, web);
    expect(handed.ok).toBe(true);
    const [row] = await h.db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.associationId, id));
    expect(row?.still).toBe(`data:image/png;base64,${cover.toString('base64')}`);
    expect(row?.stillChosen).toBe(true);
    // One that cannot be read is refused, and nothing is handed in.
    expect(await submitMatchPost(h.db, { userId: affiliate.userId, associationId: id, url: 'https://letters.example.com/issue-13', channel: 'newsletter', picture: 'https://letters.example.com/img/chart.png' }, undefined, web))
      .toMatchObject({ ok: false, code: 'unreadable' });
  });

  it('refuses an affiliate it cannot add, and a link it cannot make', async () => {
    const maya = await addAffiliate('maya-dupe');
    const dupe = await request(h.app)
      .post('/api/admin/creators')
      .set('cookie', admin.cookie)
      .send({ legalName: 'Maya Again', publicHandle: 'again', email: maya.email.toUpperCase() })
      .expect(422);
    expect(dupe.body.error).toBe('duplicate');
    expect((await request(h.app).post('/api/admin/creators').set('cookie', admin.cookie).send({ legalName: 'No Email', publicHandle: 'x' }).expect(400)).body.error).toBe('invalid_value');
    await request(h.app).post(`/api/admin/creators/${randomUUID()}/invitation-link`).set('cookie', admin.cookie).send({}).expect(404);
    await request(h.app).get(matchesOf(randomUUID())).set('cookie', admin.cookie).expect(404);
  });
});
