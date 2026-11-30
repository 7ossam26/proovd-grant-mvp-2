/**
 * The Founder's real backers on their homepage's Backers page (2026-11-29).
 *
 * Pre-orders are placed through the real checkout route against a real
 * database (the in-memory gateway, as in `checkout-form.test.ts`), then read
 * back through `GET /api/founder/campaigns/:id/home/backers`:
 *
 *  - only the campaign's own Founder reads them: signed out is 401, another
 *    Founder is answered as for a campaign that does not exist;
 *  - every pre-order is listed newest first, with its plan, its amount, where
 *    it stands in plain words, and the affiliate it came through by public
 *    handle and never by legal name;
 *  - a backer's name and answers sit beside their row only where they allowed
 *    it, and no phone number is ever in the answer;
 *  - a pre-order a reward change replaced is not listed twice.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

import { startHarness, type Harness } from './app-harness.js';
import { createAdmin, seedUser, signInPlain, type AdminSession } from './admin-session.js';
import { createMemoryStripeGateway, type MemoryStripeGateway } from '../payments/stripe-client.js';
import { campaignAffiliateAssociations, campaigns, reservations } from '../db/schema/domain.js';
import { founderProspects, campaignDrafts } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { stripeConnectedAccounts } from '../db/schema/payments.js';
import { campaignBuild, campaignRewardPackages } from '../db/schema/build.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { FOUNDER_BACKER_STATUSES } from '../reservations/founder-backers.js';
import { TEST_CHECKOUT_FORM } from './checkout-form-fixture.js';

const gateway: MemoryStripeGateway = createMemoryStripeGateway({
  mode: 'test',
  platformWebhookSecret: 'whsec_platform_for_founder_backers_suite',
  connectWebhookSecret: 'whsec_connect_for_founder_backers_suite',
  taxEnabled: true,
});

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({ stripeGateway: gateway }, 'founder-backers');
  admin = await createAdmin(h, 'founder-backers-admin');
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

interface Seeded {
  campaignId: string;
  founderCookie: string;
}

/** A live campaign with its Founder, their seller account, a written page and two plans. */
async function seedCampaign(label: string): Promise<Seeded> {
  const founder = await seedUser(h, 'founder', `founder-backers-${label}`);
  const [prospect] = await h.db
    .insert(founderProspects)
    .values({
      legalName: `Dana ${label} Rivera`,
      preferredName: 'Dana',
      email: founder.email,
      businessName: `${label} Labs`,
      productName: `Product ${label}`,
      createdBy: 'admin:test',
      claimedUserId: founder.id,
      claimedAt: new Date(),
    })
    .returning({ id: founderProspects.id });

  const [campaign] = await h.db
    .insert(campaigns)
    .values({
      status: 'live',
      type: 'pre_launch',
      typeLockedAt: new Date(),
      highEffort: false,
      highEffortCalculatedAt: new Date(),
      listingPaidAt: new Date(),
      campaignLiveAt: new Date(Date.now() - 86_400_000),
      campaignCloseAt: new Date(Date.now() + 13 * 86_400_000),
    })
    .returning({ id: campaigns.id });
  const campaignId = campaign!.id;

  const [draft] = await h.db
    .insert(campaignDrafts)
    .values({ campaignId, prospectId: prospect!.id, status: 'claimed', createdBy: 'admin:test' })
    .returning({ id: campaignDrafts.id });

  await h.db.insert(founderClaimProfiles).values({
    draftId: draft!.id,
    prospectId: prospect!.id,
    campaignId,
    email: founder.email,
    preferredName: 'Dana',
    legalName: `Dana ${label} Rivera`,
    businessName: `${label} Labs LLC`,
    soleProprietor: false,
    claimedUserId: founder.id,
    claimedAt: new Date(),
    updatedBy: `user:${founder.id}`,
  });

  await h.db.insert(stripeConnectedAccounts).values({
    stripeAccountId: `acct_${label}${randomUUID().slice(0, 8)}`,
    mode: 'test',
    role: 'founder_seller',
    ownerUserId: founder.id,
    state: 'complete',
    chargesEnabled: true,
    payoutsEnabled: true,
    detailsSubmitted: true,
  });

  await h.db.insert(campaignBuild).values({
    campaignId,
    title: `Timer ${label}`,
    founderCountry: 'United States',
    publicStory: 'A story.',
    closesAt: new Date(Date.now() + 13 * 86_400_000),
    refundPolicyTitle: `${label} Refund Policy`,
    refundPolicyVersion: 'v1',
    refundPolicySourceUrl: 'https://app.proovd.co/policies/refund/v1',
    updatedBy: 'user:test',
  });

  await h.db.insert(campaignRewardPackages).values([
    {
      campaignId,
      sku: 'TIER-1',
      title: 'Founding plan',
      priceCents: 2_500n,
      contents: 'One seat.',
      fulfillmentCommitment: 'Access opens at launch.',
      delivery: 'December 2026',
      sortOrder: 0,
    },
    {
      campaignId,
      sku: 'TIER-2',
      title: 'Team plan',
      priceCents: 9_000n,
      contents: 'Five seats.',
      fulfillmentCommitment: 'Access opens at launch.',
      delivery: 'December 2026',
      sortOrder: 1,
    },
  ]);

  return { campaignId, founderCookie: await signInPlain(h, founder.email) };
}

/** One of the campaign's affiliates, with a legal name the Founder must never be shown. */
async function seedAffiliate(campaignId: string, handle: string): Promise<string> {
  const [prospect] = await h.db
    .insert(affiliateProspects)
    .values({
      legalName: 'Rosalind Privatename',
      publicHandle: handle,
      email: `affiliate-${randomUUID().slice(0, 8)}@example.com`,
      createdBy: 'admin:test',
    })
    .returning({ id: affiliateProspects.id });
  const [association] = await h.db
    .insert(campaignAffiliateAssociations)
    .values({
      campaignId,
      affiliateId: prospect!.id,
      prospectId: prospect!.id,
      status: 'active' as never,
      rosterMembership: 'initial_roster' as never,
    })
    .returning({ id: campaignAffiliateAssociations.id });
  return association!.id;
}

let seq = 0;
function preorderBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  seq += 1;
  return {
    rewardSku: 'TIER-1',
    contact: {
      name: `Backer ${seq}`,
      email: `founder-backers-${seq}-${randomUUID().slice(0, 6)}@example.com`,
      phone: `41555540${String(seq).padStart(2, '0')}`,
    },
    billing: { country: 'US', postalCode: '10001', state: 'NY' },
    ageConfirmed: true,
    form: TEST_CHECKOUT_FORM,
    operationalSharingAck: true,
    founderMarketingConsent: false,
    newsletterConsent: false,
    paymentMethodId: `pm_${randomUUID().slice(0, 12)}`,
    ...over,
  };
}

async function preorder(campaignId: string, body: Record<string, unknown>, at: Date): Promise<string> {
  const res = await request(h.app).post(`/api/campaign/${campaignId}/preorder`).send(body).expect(201);
  const id = res.body.reservationId as string;
  // Placed a minute apart, so "newest first" is a fact of the data and not of the clock's resolution.
  await h.db.update(reservations).set({ createdAt: at, reservedAt: at }).where(eq(reservations.id, id));
  return id;
}

const backersOf = (campaignId: string, cookie?: string) => {
  const call = request(h.app).get(`/api/founder/campaigns/${campaignId}/home/backers`);
  return cookie ? call.set('cookie', cookie) : call;
};

describe('the Founder’s Backers page reads the campaign’s real pre-orders', () => {
  it('is for the campaign’s own Founder only', async () => {
    const mine = await seedCampaign('own1');
    const theirs = await seedCampaign('own2');
    const at = new Date(Date.now() - 3_600_000);
    await preorder(mine.campaignId, preorderBody({ founderMarketingConsent: true }), at);

    await backersOf(mine.campaignId).expect(401);
    const other = await backersOf(mine.campaignId, theirs.founderCookie).expect(404);
    expect(JSON.stringify(other.body)).not.toContain('@example.com');
    const asAdmin = await backersOf(mine.campaignId, admin.cookie);
    expect([401, 403, 404]).toContain(asAdmin.status);
    // An id that is not one is a campaign that does not exist, not a database error.
    await backersOf('not-a-campaign', mine.founderCookie).expect(404);

    // Their own campaign has nobody yet, and says so with an empty list rather than an error.
    const empty = await backersOf(theirs.campaignId, theirs.founderCookie).expect(200);
    expect(empty.body.backers).toMatchObject({ rows: [], backing: 0, summary: { backers: 0, answered: 0 } });
  });

  it('answers a backer’s question into the FAQ, and to the backers as an update when asked (2026-11-29)', async () => {
    const c = await seedCampaign('faq1');
    const mine = await seedCampaign('faq2');
    const answer = (campaignId: string, cookie: string, body: Record<string, unknown>) =>
      request(h.app).post(`/api/founder/campaigns/${campaignId}/home/backers/answers`).set('cookie', cookie).send(body);
    // Another Founder's campaign is one that does not exist.
    await answer(c.campaignId, mine.founderCookie, { question: 'Is there a Mac app?', answer: 'Yes.' }).expect(404);
    // Into the FAQ, in the backer's own words (the card's quote marks left off), and posted to the backers.
    const first = await answer(c.campaignId, c.founderCookie, { question: '“Is there a Mac app?”', answer: 'Yes, from the day it opens.', update: true }).expect(200);
    expect(first.body).toMatchObject({ faq: { question: 'Is there a Mac app?', answer: 'Yes, from the day it opens.' }, update: 'posted' });
    // Answered again, the same FAQ changes: a backer's question is one FAQ.
    await answer(c.campaignId, c.founderCookie, { question: 'is there a mac app?', answer: 'Yes, and Windows too.' }).expect(200);
    const view = (await backersOf(c.campaignId, c.founderCookie).expect(200)).body.backers;
    expect(view.faqs).toEqual([expect.objectContaining({ question: 'Is there a Mac app?', answer: 'Yes, and Windows too.' })]);
    // An answer that names a date, a price or a refund is a promise made elsewhere: it is not put in from here.
    const held = await answer(c.campaignId, c.founderCookie, { question: 'When does it open?', answer: 'In March 2027.' }).expect(422);
    expect(held.body.error).toBe('needs_review');
    await answer(c.campaignId, c.founderCookie, { question: 'Anything?', answer: '   ' }).expect(422);
  });

  it('lists every pre-order newest first, with plan, amount, status and the affiliate it came through', async () => {
    const c = await seedCampaign('list1');
    const via = await seedAffiliate(c.campaignId, '@rosa.builds');
    const base = Date.now() - 10 * 3_600_000;
    const minute = (n: number) => new Date(base + n * 60_000);

    const allowed = preorderBody({
      rewardSku: 'TIER-2',
      contact: { name: 'Ada Lovelace', email: `ada-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557101' },
      founderMarketingConsent: true,
      form: { uses: 'nothing', feeling: 'very', want: 'Stop switching tabs.', describes: 'other', describesOther: 'Night-shift nurse', note: 'Is there a Mac app?' },
    });
    const private_ = preorderBody({
      contact: { name: 'Grace Hopper', email: `grace-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557102' },
      form: { ...TEST_CHECKOUT_FORM, feeling: 'somewhat', want: 'Plan the morning.' },
    });
    const leaver = preorderBody({
      contact: { name: 'Gone Away', email: `gone-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557103' },
    });

    const first = await preorder(c.campaignId, allowed, minute(1));
    const second = await preorder(c.campaignId, private_, minute(2));
    const third = await preorder(c.campaignId, leaver, minute(3));
    // The second came through the affiliate's link; the third canceled; the first was charged.
    await h.db.update(reservations).set({ attributionSource: 'creator', attributionAssociationId: via }).where(eq(reservations.id, second));
    await h.db.update(reservations).set({ status: 'reserved_canceled', canceledAt: minute(4) }).where(eq(reservations.id, third));
    await h.db.update(reservations).set({ status: 'captured', capturedAt: minute(5) }).where(eq(reservations.id, first));

    const res = await backersOf(c.campaignId, c.founderCookie).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const view = res.body.backers;

    expect(view.rows.map((row: { reference: string }) => row.reference)).toEqual([third, second, first]);
    expect(view.rows[0]).toEqual({
      reference: third,
      email: (leaver['contact'] as { email: string }).email,
      name: null,
      plan: 'Founding plan',
      amountCents: '2500',
      currency: 'USD',
      reservedAt: minute(3).toISOString(),
      status: 'canceled',
      statusLabel: 'Canceled',
      backing: false,
      via: null,
      answers: null,
    });
    expect(view.rows[1]).toMatchObject({
      reference: second,
      email: (private_['contact'] as { email: string }).email,
      // Did not allow it: no name and no answers beside their row.
      name: null,
      answers: null,
      plan: 'Founding plan',
      amountCents: '2500',
      status: 'reserved',
      statusLabel: 'Reserved',
      backing: true,
      via: '@rosa.builds',
    });
    expect(view.rows[2]).toMatchObject({
      reference: first,
      email: (allowed['contact'] as { email: string }).email,
      name: 'Ada Lovelace',
      plan: 'Team plan',
      amountCents: '9000',
      status: 'charged',
      statusLabel: 'Charged',
      backing: true,
      via: null,
      answers: {
        feeling: { id: 'very', label: 'Need it' },
        uses: 'Nothing — I just live with it',
        want: 'Stop switching tabs.',
        describes: 'Other: Night-shift nurse',
        note: 'Is there a Mac app?',
      },
    });

    // Everyone still backing is counted, and their answers read, with nobody attached who did not allow it.
    expect(view.backing).toBe(2);
    expect(view.summary.backers).toBe(2);
    expect(view.summary.answered).toBe(2);
    expect(view.summary.feeling.map((entry: { count: number }) => entry.count)).toEqual([1, 1, 0]);

    // Never a phone number, the affiliate's legal name, or the private backer's name.
    const text = JSON.stringify(res.body);
    for (const kept of ['4155557101', '4155557102', '4155557103', 'Rosalind Privatename', 'Grace Hopper', 'Gone Away']) {
      expect(text).not.toContain(kept);
    }
  });

  it('lists a pre-order a reward change replaced only once, by the one that stands', async () => {
    const c = await seedCampaign('swap1');
    const old = await preorder(c.campaignId, preorderBody(), new Date(Date.now() - 7_200_000));
    const current = await preorder(c.campaignId, preorderBody({ rewardSku: 'TIER-2' }), new Date(Date.now() - 3_600_000));
    await h.db.update(reservations).set({ status: 'reserved_canceled', replacedByReservationId: current }).where(eq(reservations.id, old));

    const view = (await backersOf(c.campaignId, c.founderCookie).expect(200)).body.backers;
    expect(view.rows.map((row: { reference: string }) => row.reference)).toEqual([current]);
    expect(view.rows[0]).toMatchObject({ plan: 'Team plan', statusLabel: 'Reserved' });
  });

  it('says every reservation status in a word, and counts as backing only what still stands', () => {
    expect(Object.keys(FOUNDER_BACKER_STATUSES).sort()).toEqual([
      'capture_failed_dropped', 'capture_failed_retrying', 'captured', 'disputed', 'killed_no_charge', 'pending_capture',
      'refunded', 'reserved_active', 'reserved_canceled', 'reversed', 'threshold_not_met_no_charge',
    ]);
    const backing = Object.entries(FOUNDER_BACKER_STATUSES).filter(([, said]) => said.backing).map(([status]) => status).sort();
    // The same set `reservations/backer-answers.ts` counts as a backer.
    expect(backing).toEqual(['capture_failed_retrying', 'captured', 'disputed', 'pending_capture', 'reserved_active']);
  });
});
