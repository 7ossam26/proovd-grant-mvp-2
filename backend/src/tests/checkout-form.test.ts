/**
 * The campaign page's checkout form (2026-11-20).
 *
 * The owner wrote the form a backer fills in when they preorder: who they are
 * (name, email, and a phone number only if they like), four questions, and a
 * last box for the Founder. This drives it through the real routes against a
 * real database:
 *
 *  - the backend's copy of the form says exactly what `@proovd/shared`'s does;
 *  - Admin sets the three parts that are a campaign's own where the campaign
 *    page is set, and they are checked, kept, and read back;
 *  - the form a backer is shown words itself for an Idea and for a Product
 *    campaign, and still works with nothing set;
 *  - a pre-order keeps the name and the answers, refuses a form that is not
 *    filled in before any card is saved, and puts neither in the audit trail;
 *  - the Founder reads the answers in the owner's words (Need it, Nice to
 *    have, Showing support), with a backer's name only where they allowed it,
 *    and nobody else's Founder reads them at all;
 *  - the Founder reads their own campaign's form before it is live, for the
 *    preview they walk from their own page, and nobody else does.
 *
 * The gateway is the in-memory one, as in `backer-preorder.test.ts`.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';

import { startHarness, type Harness } from './app-harness.js';
import { createAdmin, seedUser, signInPlain, type AdminSession } from './admin-session.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { createMemoryStripeGateway, type MemoryStripeGateway } from '../payments/stripe-client.js';
import { campaigns, reservations } from '../db/schema/domain.js';
import { auditEvents } from '../db/schema/integrity.js';
import { founderProspects, campaignDrafts } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { stripeConnectedAccounts } from '../db/schema/payments.js';
import { campaignBuild, campaignRewardPackages } from '../db/schema/build.js';
import { campaignAdminFieldEdits } from '../db/schema/admin-founder-panel.js';
import { backerIdentities, deduplicationCases } from '../db/schema/reservations.js';
import { founderNotifications } from '../db/schema/founder-notifications.js';
import * as restated from '../reservations/checkout-form.js';
import { buildBackerAnswers, storedCheckoutAnswers } from '../reservations/backer-answers.js';
import * as shared from '@proovd/shared';
import { TEST_BACKER_NAME, TEST_CHECKOUT_FORM } from './checkout-form-fixture.js';

const gateway: MemoryStripeGateway = createMemoryStripeGateway({
  mode: 'test',
  platformWebhookSecret: 'whsec_platform_for_checkout_form_suite',
  connectWebhookSecret: 'whsec_connect_for_checkout_form_suite',
  taxEnabled: true,
});

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({ stripeGateway: gateway }, 'checkout-form');
  admin = await createAdmin(h, 'checkout-form-admin');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

interface Seeded {
  campaignId: string;
  founderCookie: string;
}

/**
 * A campaign with its Founder, their seller account, a written page and one
 * plan. Live by default; `live: false` leaves it approved and not yet public.
 */
async function seedCampaign(
  label: string,
  opts: { type: 'pre_build' | 'pre_launch'; live?: boolean; status?: 'approved' | 'vetting_submitted' },
): Promise<Seeded> {
  const live = opts.live !== false;
  const founder = await seedUser(h, 'founder', `checkout-form-${label}`);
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
      status: live ? 'live' : (opts.status ?? 'approved'),
      type: opts.type,
      typeLockedAt: new Date(),
      highEffort: false,
      highEffortCalculatedAt: new Date(),
      listingPaidAt: new Date(),
      ...(live
        ? { campaignLiveAt: new Date(Date.now() - 86_400_000), campaignCloseAt: new Date(Date.now() + 13 * 86_400_000) }
        : {}),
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
    ...(opts.type === 'pre_build' ? { orderThreshold: 50 } : {}),
    ...(opts.type === 'pre_launch'
      ? {
          refundPolicyTitle: `${label} Refund Policy`,
          refundPolicyVersion: 'v1',
          refundPolicySourceUrl: 'https://app.proovd.co/policies/refund/v1',
        }
      : {}),
    updatedBy: 'user:test',
  });

  await h.db.insert(campaignRewardPackages).values({
    campaignId,
    sku: 'TIER-1',
    title: 'Founding plan',
    priceCents: 2_500n,
    contents: 'One seat.',
    fulfillmentCommitment: 'Access opens at launch.',
    delivery: 'December 2026',
    sortOrder: 0,
  });

  return { campaignId, founderCookie: await signInPlain(h, founder.email) };
}

const SETTINGS = {
  job: 'What do you mostly use today to stay on one task?',
  alternatives: ['Pomodoro apps', 'A kitchen timer'],
  segments: ['Freelancer', 'Student'],
};

const setupPath = (campaignId: string) => `/api/admin/campaigns/${campaignId}/setup`;
const putDesign = (campaignId: string, body: Record<string, unknown>) =>
  request(h.app).put(`${setupPath(campaignId)}/page-design`).set('cookie', admin.cookie).send(body);
const getForm = (campaignId: string) => request(h.app).get(`/api/campaign/${campaignId}/checkout/form`);

let backers = 0;
/** A pre-order body with a new backer in it, the form answered the way every campaign accepts. */
function preorderBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  backers += 1;
  return {
    rewardSku: 'TIER-1',
    contact: {
      name: TEST_BACKER_NAME,
      email: `form-backer${backers}-${randomUUID().slice(0, 6)}@example.com`,
      phone: `41555530${String(backers).padStart(2, '0')}`,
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
const preorder = (campaignId: string, body: Record<string, unknown>) =>
  request(h.app).post(`/api/campaign/${campaignId}/preorder`).send(body);

async function reservationOf(reservationId: string) {
  const [row] = await h.db.select().from(reservations).where(eq(reservations.id, reservationId));
  return row!;
}

/* ── The backend's copy says what the shared one says ───────────────────────── */

describe('the backend states the checkout form exactly as @proovd/shared does', () => {
  const facts = (over: Partial<shared.CheckoutFormFacts> = {}): shared.CheckoutFormFacts => ({
    model: 'product',
    product: 'Focus Timer',
    company: 'Rivera Labs',
    founder: 'Dana',
    settings: SETTINGS,
    ...over,
  });

  it('keeps the same limits and the same words', () => {
    for (const key of [
      'CHECKOUT_JOB_MAX',
      'CHECKOUT_ALTERNATIVES_MIN',
      'CHECKOUT_ALTERNATIVES_MAX',
      'CHECKOUT_SEGMENTS_MAX',
      'CHECKOUT_CHOICE_MAX',
      'BACKER_NAME_MAX',
      'CHECKOUT_OTHER_MAX',
      'CHECKOUT_WANT_MAX',
      'CHECKOUT_NOTE_MAX',
      'CHECKOUT_USES_WORKAROUND',
      'CHECKOUT_USES_NOTHING',
      'CHECKOUT_OTHER',
      'CHECKOUT_WANT_HINT',
      'CHECKOUT_DESCRIBES_QUESTION',
      'CHECKOUT_FEELINGS',
      'CHECKOUT_ANSWER_FIELDS',
    ] as const) {
      expect(restated[key], key).toEqual(shared[key]);
    }
  });

  it('shows the Founder question 2’s answers as Need it, Nice to have and Showing support', () => {
    expect(restated.CHECKOUT_FEELINGS.map((feeling) => [feeling.label, feeling.founderLabel])).toEqual([
      ['Very disappointed — I need this', 'Need it'],
      ['Somewhat disappointed — it’d be nice to have', 'Nice to have'],
      ['Not really — I’m mainly backing it to show support', 'Showing support'],
    ]);
    expect(restated.founderFeelingLabel('support')).toBe(shared.founderFeelingLabel('support'));
  });

  it('tidies what Admin sets the same way, and refuses the same things', () => {
    const cases: unknown[] = [
      null,
      undefined,
      'a string',
      [],
      {},
      { job: '  How do you   track invoices?? ', alternatives: [' FreshBooks ', 'freshbooks', 'QuickBooks'], segments: ['Freelancer'] },
      { job: 'To-do lists', alternatives: [], segments: [] },
      { job: 7 },
      { job: 'x'.repeat(121) },
      { alternatives: ['Only one'] },
      { alternatives: ['a', 'b', 'c', 'd', 'e'] },
      { alternatives: ['a', 'b'], segments: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] },
      { alternatives: 'FreshBooks' },
      { segments: [4] },
      { segments: ['x'.repeat(61)] },
      { job: '', alternatives: ['', '  '], segments: [] },
      SETTINGS,
    ];
    for (const raw of cases) {
      expect(restated.normalizeCheckoutSettings(raw), JSON.stringify(raw)).toEqual(shared.normalizeCheckoutSettings(raw));
    }
    expect(restated.normalizeCheckoutSettings(cases[5])).toEqual({
      job: 'How do you track invoices?',
      alternatives: ['FreshBooks', 'QuickBooks'],
      segments: ['Freelancer'],
    });
    // Admin writes question 1 whole (2026-11-30): it is kept as written, ending with its question mark.
    expect(restated.normalizeCheckoutSettings(cases[6])).toEqual({ job: 'To-do lists?', alternatives: [], segments: [] });
    expect(restated.normalizeCheckoutSettings({ alternatives: ['Only one'] })).toBe('invalid');
    expect(restated.normalizeCheckoutSettings({ job: '', alternatives: ['', '  '], segments: [] })).toBeNull();
  });

  it('makes the same form, and reads the same answers out of it', () => {
    const all = [
      facts(),
      facts({ model: 'idea' }),
      facts({ settings: null }),
      facts({ model: 'idea', settings: { job: null, alternatives: [], segments: ['Student'] } }),
    ];
    const inputs: unknown[] = [
      null,
      {},
      TEST_CHECKOUT_FORM,
      { uses: 'alternative:A kitchen timer', feeling: 'somewhat', want: '  Finish   one thing. ', describes: 'segment:Student', note: ' Will it work offline? ' },
      { uses: 'alternative:Gone since', feeling: 'support', want: 'x', describes: 'segment:Gone too' },
      { uses: 'other', feeling: 'very', want: 'x', describes: 'other' },
      { uses: 'other', usesOther: 'A wall calendar', feeling: 'very', want: 'x', describes: 'other', describesOther: 'Nurse' },
      { uses: 'already', feeling: 'very', want: 'x', describes: 'segment:Freelancer' },
      { uses: 'workaround', feeling: 'maybe', want: '', describes: '' },
      { uses: 'nothing', feeling: 'very', want: 'y'.repeat(301), describes: 'other', describesOther: 'z'.repeat(121), note: 'n'.repeat(1001) },
      { uses: 'alternative:', feeling: 'very', want: 'x', describes: 'segment:' },
    ];
    for (const each of all) {
      expect(restated.buildCheckoutForm(each)).toEqual(shared.buildCheckoutForm(each));
      for (const input of inputs) {
        expect(restated.readCheckoutAnswers(each, input), JSON.stringify(input)).toEqual(shared.readCheckoutAnswers(each, input));
        expect(restated.checkCheckoutInput(restated.buildCheckoutForm(each), input)).toEqual(
          shared.checkCheckoutInput(shared.buildCheckoutForm(each), input),
        );
      }
    }
  });

  it('reads who the backer is the same way', () => {
    for (const raw of [
      null,
      {},
      { name: ' Sam  Okafor ', email: ' sam@example.com ', phone: '' },
      { name: 'Sam', email: 'sam at example', phone: '12' },
      { name: 'Sam', email: 'sam@example.com', phone: '(415) 555-0100' },
      { name: 'n'.repeat(121), email: 'sam@example.com' },
      { name: 4, email: 5, phone: 6 },
    ]) {
      expect(restated.readBackerContact(raw), JSON.stringify(raw)).toEqual(shared.readBackerContact(raw));
    }
    expect(restated.readBackerContact({ name: ' Sam  Okafor ', email: ' sam@example.com ' })).toEqual({
      ok: true,
      value: { name: 'Sam Okafor', email: 'sam@example.com', phone: '' },
    });
  });
});

/* ── What a backer is asked, said without a database ────────────────────────── */

describe('the form’s questions, in the owner’s words', () => {
  it('words question 2 for each kind of campaign and offers “I already use it” only where the product exists', () => {
    const product = restated.buildCheckoutForm({ model: 'product', product: 'Focus Timer', company: 'Rivera Labs', founder: 'Dana', settings: SETTINGS });
    expect(product.intro).toBe('Help Dana out with building Rivera Labs the way you want it');
    expect(product.uses.question).toBe('What do you mostly use today to stay on one task?');
    expect(product.uses.choices.map((choice) => choice.label)).toEqual([
      'Pomodoro apps',
      'A kitchen timer',
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Focus Timer — I already use it',
    ]);
    expect(product.feeling.question).toBe('If you couldn’t get Focus Timer, how would you feel?');
    expect(product.want).toEqual({
      question: 'In a sentence, what do you want Focus Timer to help you do?',
      hint: 'A sentence is perfect. The more specific, the more useful.',
    });
    expect(product.describes.question).toBe('Which best describes you?');
    expect(product.describes.choices.map((choice) => choice.label)).toEqual(['Freelancer', 'Student', 'Other']);
    // Only Other asks for a line of the backer's own.
    expect([...product.uses.choices, ...product.describes.choices].filter((choice) => choice.asksText).map((choice) => choice.label)).toEqual(['Other', 'Other']);

    const idea = restated.buildCheckoutForm({ model: 'idea', product: 'Focus Timer', company: 'Rivera Labs', founder: 'Dana', settings: SETTINGS });
    expect(idea.feeling.question).toBe('If Focus Timer never gets built, how would you feel?');
    expect(idea.uses.choices.map((choice) => choice.id)).not.toContain('already');
  });

  it('with nothing set, asks about “this”, names no alternative, and offers no kind of person', () => {
    const form = restated.buildCheckoutForm({ model: 'idea', product: 'Focus Timer', company: 'Rivera Labs', founder: 'Dana', settings: null });
    expect(form.uses.question).toBe('What do you mostly use today for this?');
    expect(form.uses.choices.map((choice) => choice.label)).toEqual([
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
    ]);
    expect(form.describes.choices).toEqual([]);
  });
});

/* ── Admin sets the campaign's own parts where the page is set ──────────────── */

describe('Admin sets the checkout questions with the campaign page', () => {
  it('saves them tidied before launch, keeps the rest of the page design, and records it in History', async () => {
    const c = await seedCampaign('adm1', { type: 'pre_launch', live: false });
    await putDesign(c.campaignId, { ideas: ['I wish it could plan my week'] }).expect(200);

    const saved = await putDesign(c.campaignId, {
      checkout: { job: ' What do you mostly use   today to stay on one task ', alternatives: ['Pomodoro apps', ' A kitchen timer ', 'pomodoro apps'], segments: ['Freelancer', 'Student'] },
    }).expect(200);
    expect(saved.body.design.checkout).toEqual(SETTINGS);
    // What was not sent is kept.
    expect(saved.body.design.ideas).toEqual(['I wish it could plan my week']);

    const [build] = await h.db
      .select({ pageDesign: campaignBuild.pageDesign })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, c.campaignId));
    expect((build!.pageDesign as { checkout: unknown }).checkout).toEqual(SETTINGS);

    const history = await h.db
      .select({ newValue: campaignAdminFieldEdits.newValue, reason: campaignAdminFieldEdits.internalReason })
      .from(campaignAdminFieldEdits)
      .where(and(eq(campaignAdminFieldEdits.campaignId, c.campaignId), eq(campaignAdminFieldEdits.fieldKey, 'build.page_design')));
    expect(history.map((row) => row.newValue)).toContain(
      '0 changes on the page; 1 idea box line; checkout questions: job written, 2 alternatives, 2 segments',
    );
    expect(history.every((row) => row.reason === 'Edited directly by Admin before launch.')).toBe(true);

    // Another part of the design saved afterwards leaves the questions as they are.
    const after = await putDesign(c.campaignId, { ideas: [] }).expect(200);
    expect(after.body.design.checkout).toEqual(SETTINGS);
    // And null takes them away again.
    const cleared = await putDesign(c.campaignId, { checkout: null }).expect(200);
    expect(cleared.body.design).not.toHaveProperty('checkout');
  });

  it('refuses a list the form cannot ask, in words, and changes nothing', async () => {
    const c = await seedCampaign('adm2', { type: 'pre_build', live: false });
    await putDesign(c.campaignId, { checkout: SETTINGS }).expect(200);

    for (const checkout of [
      { alternatives: ['Only one'] },
      { alternatives: ['a', 'b', 'c', 'd', 'e'] },
      { segments: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] },
      { segments: ['x'.repeat(61)] },
      { job: 'y'.repeat(121) },
      { job: 12 },
      'the job',
    ]) {
      const refused = await putDesign(c.campaignId, { checkout }).expect(400);
      expect(refused.body.error, JSON.stringify(checkout)).toBe('invalid_value');
      expect(refused.body.whatHappened ?? refused.body.message ?? JSON.stringify(refused.body)).toContain('two to four');
    }
    const [build] = await h.db
      .select({ pageDesign: campaignBuild.pageDesign })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, c.campaignId));
    expect((build!.pageDesign as { checkout: unknown }).checkout).toEqual(SETTINGS);
  });

  it('lets them change once the campaign is live, with a reason, and nothing else beside them', async () => {
    const c = await seedCampaign('adm3', { type: 'pre_launch' });
    expect((await putDesign(c.campaignId, { checkout: SETTINGS }).expect(400)).body.error).toBe('reason_required');
    const saved = await putDesign(c.campaignId, { checkout: SETTINGS, internalReason: 'The Founder named them after launch.' }).expect(200);
    expect(saved.body.design.checkout).toEqual(SETTINGS);
    // Anything else on the page is still a before-launch change, sent beside them or alone.
    expect((await putDesign(c.campaignId, { checkout: SETTINGS, ideas: ['x'], internalReason: 'Both.' }).expect(422)).body.error).toBe('live_edit_refused');
    expect((await putDesign(c.campaignId, { ideas: ['x'], internalReason: 'Alone.' }).expect(422)).body.error).toBe('live_edit_refused');

    // A backer who opens the page reads them, on the page's content and in the form.
    const content = await request(h.app).get(`/api/campaign/${c.campaignId}/page-content`).expect(200);
    expect(content.body.content.design.checkout).toEqual(SETTINGS);
    const form = await getForm(c.campaignId).expect(200);
    expect(form.body.form.uses.question).toBe('What do you mostly use today to stay on one task?');
  });

  it('is Admin’s to set, and nobody else’s', async () => {
    const c = await seedCampaign('adm4', { type: 'pre_launch', live: false });
    await request(h.app).put(`${setupPath(c.campaignId)}/page-design`).send({ checkout: SETTINGS }).expect(401);
    const asFounder = await request(h.app).put(`${setupPath(c.campaignId)}/page-design`).set('cookie', c.founderCookie).send({ checkout: SETTINGS });
    expect([401, 403, 404]).toContain(asFounder.status);
    const [build] = await h.db
      .select({ pageDesign: campaignBuild.pageDesign })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, c.campaignId));
    expect(build!.pageDesign).toBeNull();
  });
});

/* ── The form a backer is shown ─────────────────────────────────────────────── */

describe('GET /api/campaign/:id/checkout/form', () => {
  it('gives a Product campaign its own words: the Founder, the company, the product, and what Admin set', async () => {
    const c = await seedCampaign('frm1', { type: 'pre_launch' });
    await putDesign(c.campaignId, { checkout: SETTINGS, internalReason: 'Set after launch.' }).expect(200);

    const res = await getForm(c.campaignId).expect(200);
    expect(res.headers['cache-control']).toBe('no-cache');
    const form = res.body.form as restated.CheckoutFormView;
    expect(form.intro).toBe('Help Dana out with building frm1 Labs the way you want it');
    expect(form.uses.choices.map((choice) => choice.label)).toEqual([
      'Pomodoro apps',
      'A kitchen timer',
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Timer frm1 — I already use it',
    ]);
    expect(form.feeling.question).toBe('If you couldn’t get Timer frm1, how would you feel?');
    expect(form.want.question).toBe('In a sentence, what do you want Timer frm1 to help you do?');
    expect(form.describes.choices.map((choice) => choice.label)).toEqual(['Freelancer', 'Student', 'Other']);
    expect(form.note.question).toBe('Any questions for Dana? What would you like to see?');
  });

  it('gives an Idea campaign with nothing set a form that still asks all four, with nothing made up', async () => {
    const c = await seedCampaign('frm2', { type: 'pre_build' });
    const form = (await getForm(c.campaignId).expect(200)).body.form as restated.CheckoutFormView;
    expect(form.uses.question).toBe('What do you mostly use today for this?');
    expect(form.uses.choices.map((choice) => choice.id)).toEqual(['workaround', 'nothing', 'other']);
    expect(form.feeling.question).toBe('If Timer frm2 never gets built, how would you feel?');
    expect(form.feeling.choices).toHaveLength(3);
    expect(form.describes).toEqual({ question: 'Which best describes you?', choices: [] });
  });

  it('answers 404 for an address with no public page, whatever the reason', async () => {
    const notPublic = await seedCampaign('frm3', { type: 'pre_launch', live: false });
    for (const id of [notPublic.campaignId, randomUUID(), 'not-an-id', '------------------------------------']) {
      const res = await getForm(id);
      expect(res.status, id).toBe(404);
      expect(res.body).toEqual({ error: 'not_found' });
    }
  });
});

/* ── The pre-order keeps who the backer is and what they answered ───────────── */

describe('a pre-order keeps the backer’s name and answers', () => {
  it('stores them with the reservation, with the words of the questions as asked, and no number where none was given', async () => {
    const c = await seedCampaign('pre1', { type: 'pre_launch' });
    await putDesign(c.campaignId, { checkout: SETTINGS, internalReason: 'Set after launch.' }).expect(200);
    const body = preorderBody({
      contact: { name: '  Sam   Okafor ', email: `sam-${randomUUID().slice(0, 6)}@example.com` },
      form: {
        uses: 'alternative:A kitchen timer',
        feeling: 'somewhat',
        want: ' Finish one thing before I start the next. ',
        describes: 'segment:Student',
        note: 'Will it work offline?',
      },
    });
    const res = await preorder(c.campaignId, body).expect(201);

    const row = await reservationOf(res.body.reservationId as string);
    expect(row.backerName).toBe('Sam Okafor');
    expect(row.backerPhone).toBeNull();
    expect(row.checkoutAnswers).toEqual({
      v: 1,
      asked: { model: 'product', product: 'Timer pre1', job: 'What do you mostly use today to stay on one task?' },
      uses: { kind: 'alternative', text: 'A kitchen timer' },
      feeling: 'somewhat',
      want: 'Finish one thing before I start the next.',
      describes: { kind: 'segment', text: 'Student' },
      note: 'Will it work offline?',
    });
    // The two older questions were not asked, so nothing is recorded for them.
    expect(row.surveyWhy).toBeNull();
    expect(row.surveyRecommend).toBeNull();
    // The backer exists without a number; the empty one is never treated as a number.
    const [identity] = await h.db.select().from(backerIdentities).where(eq(backerIdentities.id, row.backerIdentityId));
    expect(identity!.phone).toBe('');

    // Neither the name nor a word of the answers is in the audit trail or the Founder's notification.
    const audit = await h.db.select().from(auditEvents).where(eq(auditEvents.targetId, row.id));
    expect(audit.length).toBeGreaterThan(0);
    const notices = await h.db.select().from(founderNotifications).where(eq(founderNotifications.campaignId, c.campaignId));
    for (const record of [...audit, ...notices]) {
      const text = JSON.stringify(record, (_key, value: unknown) => (typeof value === 'bigint' ? value.toString() : value));
      for (const personal of ['Sam Okafor', 'Finish one thing', 'Will it work offline', 'A kitchen timer']) {
        expect(text).not.toContain(personal);
      }
    }
  });

  it('keeps a name Admin has since taken off the list as the backer’s own words', async () => {
    const c = await seedCampaign('pre2', { type: 'pre_launch' });
    await putDesign(c.campaignId, { checkout: SETTINGS, internalReason: 'Set after launch.' }).expect(200);
    const res = await preorder(
      c.campaignId,
      preorderBody({ form: { uses: 'alternative:An egg timer', feeling: 'very', want: 'Stay on it.', describes: 'segment:Barista' } }),
    ).expect(201);
    const row = await reservationOf(res.body.reservationId as string);
    expect((row.checkoutAnswers as restated.CheckoutAnswers).uses).toEqual({ kind: 'other', text: 'An egg timer' });
    expect((row.checkoutAnswers as restated.CheckoutAnswers).describes).toEqual({ kind: 'other', text: 'Barista' });
  });

  it('refuses a form that is not filled in before any card is saved, saying what is missing and where', async () => {
    const c = await seedCampaign('pre3', { type: 'pre_build' });
    const cases: Array<{ over: Record<string, unknown>; code: string; field: string; message: string }> = [
      { over: { contact: { email: 'someone@example.com' } }, code: 'contact_invalid', field: 'contact.name', message: 'Enter your name.' },
      { over: { contact: { name: 'Sam' } }, code: 'contact_invalid', field: 'contact.email', message: 'Enter your email address.' },
      { over: { contact: { name: 'Sam', email: 'sam at example' } }, code: 'contact_invalid', field: 'contact.email', message: 'Enter an email address like name@example.com.' },
      { over: { contact: { name: 'Sam', email: 'sam@example.com', phone: '12' } }, code: 'contact_invalid', field: 'contact.phone', message: 'Enter a phone number with its area code, or leave this empty.' },
      { over: { form: undefined }, code: 'form_invalid', field: 'form.uses', message: 'Choose what you mostly use today.' },
      { over: { form: { ...TEST_CHECKOUT_FORM, uses: 'other' } }, code: 'form_invalid', field: 'form.usesOther', message: 'Say what you use today.' },
      // An Idea campaign's product does not exist yet, so nobody can already use it.
      { over: { form: { ...TEST_CHECKOUT_FORM, uses: 'already' } }, code: 'form_invalid', field: 'form.uses', message: 'Choose what you mostly use today.' },
      { over: { form: { ...TEST_CHECKOUT_FORM, feeling: '' } }, code: 'form_invalid', field: 'form.feeling', message: 'Choose how you would feel.' },
      { over: { form: { ...TEST_CHECKOUT_FORM, want: '   ' } }, code: 'form_invalid', field: 'form.want', message: 'Write a sentence about what you want it to help you do.' },
      { over: { form: { ...TEST_CHECKOUT_FORM, describesOther: '' } }, code: 'form_invalid', field: 'form.describesOther', message: 'Say what best describes you.' },
      { over: { form: { ...TEST_CHECKOUT_FORM, note: 'n'.repeat(1001) } }, code: 'form_invalid', field: 'form.note', message: 'Keep this under 1000 characters.' },
    ];
    const intentsBefore = gateway.setupIntents.length;
    const customersBefore = gateway.customers.length;
    for (const each of cases) {
      const res = await preorder(c.campaignId, preorderBody(each.over));
      expect(res.status, each.field).toBe(422);
      expect(res.body.error).toMatchObject({ code: each.code, field: each.field, message: each.message });
    }
    expect(gateway.setupIntents.length).toBe(intentsBefore);
    expect(gateway.customers.length).toBe(customersBefore);
    const placed = await h.db.select({ id: reservations.id }).from(reservations).where(eq(reservations.campaignId, c.campaignId));
    expect(placed).toEqual([]);
    expect(await h.db.select({ id: backerIdentities.id }).from(backerIdentities).where(eq(backerIdentities.campaignId, c.campaignId))).toEqual([]);

    // The same campaign takes the same backer once the form is filled in.
    await preorder(c.campaignId, preorderBody()).expect(201);
  });

  it('does not take two backers who gave no number for one person', async () => {
    const c = await seedCampaign('pre4', { type: 'pre_launch' });
    const first = await preorder(c.campaignId, preorderBody({ contact: { name: 'Ada', email: `ada-${randomUUID().slice(0, 6)}@example.com` } })).expect(201);
    const second = await preorder(c.campaignId, preorderBody({ contact: { name: 'Ben', email: `ben-${randomUUID().slice(0, 6)}@example.com` } })).expect(201);
    expect(first.body.suspectedDuplicate).toBe(false);
    expect(second.body.suspectedDuplicate).toBe(false);
    expect(await h.db.select({ id: deduplicationCases.id }).from(deduplicationCases).where(eq(deduplicationCases.campaignId, c.campaignId))).toEqual([]);
    const identities = await h.db.select({ id: backerIdentities.id }).from(backerIdentities).where(eq(backerIdentities.campaignId, c.campaignId));
    expect(identities).toHaveLength(2);
  });

  it('shows Admin the questions the backer was really asked, in the backer’s own words', async () => {
    const c = await seedCampaign('pre6', { type: 'pre_build' });
    await preorder(
      c.campaignId,
      preorderBody({ form: { uses: 'other', usesOther: 'A wall calendar', feeling: 'support', want: 'Plan the morning.', describes: 'other', describesOther: 'Nurse' } }),
    ).expect(201);
    const res = await request(h.app).get(`/api/admin/backers?campaignId=${c.campaignId}`).set('cookie', admin.cookie).expect(200);
    // Not "Not answered" to two questions nobody asked them.
    expect(res.body.backers.rows[0].answers).toEqual([
      { question: 'What do you mostly use today for this?', answer: 'Other: A wall calendar', answered: true },
      { question: 'If Timer pre6 never gets built, how would you feel?', answer: 'Not really — I’m mainly backing it to show support', answered: true },
      { question: 'In a sentence, what do you want Timer pre6 to help you do?', answer: 'Plan the morning.', answered: true },
      { question: 'Which best describes you?', answer: 'Other: Nurse', answered: true },
      { question: 'Questions for the Founder, and what they would like to see', answer: 'Not answered', answered: false },
    ]);
  });

  it('still keeps the two older questions for a caller that sends them', async () => {
    const c = await seedCampaign('pre5', { type: 'pre_launch' });
    const res = await preorder(c.campaignId, preorderBody({ survey: { why: 'I want it.', recommend: 9 } })).expect(201);
    const row = await reservationOf(res.body.reservationId as string);
    expect([row.surveyWhy, row.surveyRecommend]).toEqual(['I want it.', 9]);
    expect(row.checkoutAnswers).not.toBeNull();
    // Sent and wrong is still refused, as it always was.
    const refused = await preorder(c.campaignId, preorderBody({ survey: { why: 'I want it.', recommend: 99 } })).expect(422);
    expect(refused.body.error.code).toBe('survey_invalid');
  });
});

/* ── What the Founder reads ─────────────────────────────────────────────────── */

describe('the Founder reads what their backers answered', () => {
  const answersOf = (campaignId: string, cookie: string) =>
    request(h.app).get(`/api/founder/campaigns/${campaignId}/backer-answers`).set('cookie', cookie);

  it('counts every backer in the owner’s three words, and names only the ones who allowed it', async () => {
    const c = await seedCampaign('fnd1', { type: 'pre_launch' });
    await putDesign(c.campaignId, { checkout: SETTINGS, internalReason: 'Set after launch.' }).expect(200);

    const allowed = preorderBody({
      contact: { name: 'Ada Lovelace', email: `ada-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557001' },
      founderMarketingConsent: true,
      form: { uses: 'alternative:Pomodoro apps', feeling: 'very', want: 'Stop switching tabs.', describes: 'segment:Freelancer', note: 'Is there a Mac app?' },
    });
    const withheld = preorderBody({
      contact: { name: 'Grace Hopper', email: `grace-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557002' },
      form: { uses: 'other', usesOther: 'A wall calendar', feeling: 'somewhat', want: 'Plan the morning.', describes: 'other', describesOther: 'Night-shift nurse' },
    });
    const supporter = preorderBody({
      contact: { name: 'Linus T', email: `linus-${randomUUID().slice(0, 6)}@example.com` },
      form: { uses: 'alternative:Pomodoro apps', feeling: 'support', want: 'Nothing much, good luck.', describes: 'segment:Student' },
    });
    const leaver = preorderBody({
      contact: { name: 'Gone Away', email: `gone-${randomUUID().slice(0, 6)}@example.com` },
      form: { uses: 'nothing', feeling: 'very', want: 'I left.', describes: 'segment:Student' },
    });
    for (const body of [allowed, withheld, supporter]) await preorder(c.campaignId, body).expect(201);
    const left = await preorder(c.campaignId, leaver).expect(201);
    // A backer who canceled is no longer backing it.
    await h.db.update(reservations).set({ status: 'reserved_canceled' }).where(eq(reservations.id, left.body.reservationId as string));

    const res = await answersOf(c.campaignId, c.founderCookie).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const view = res.body.answers;
    expect(view.backers).toBe(3);
    expect(view.answered).toBe(3);
    expect(view.feeling).toEqual([
      { id: 'very', label: 'Need it', count: 1 },
      { id: 'somewhat', label: 'Nice to have', count: 1 },
      { id: 'support', label: 'Showing support', count: 1 },
    ]);
    expect(view.uses).toEqual([
      { label: 'Pomodoro apps', count: 2 },
      { label: 'Other', count: 1 },
    ]);
    expect(view.describes).toEqual([
      { label: 'Freelancer', count: 1 },
      { label: 'Other', count: 1 },
      { label: 'Student', count: 1 },
    ]);

    // The one who allowed it comes first, by name; the others are answers with nobody attached.
    expect(view.answers).toHaveLength(3);
    expect(view.answers[0]).toEqual({
      backer: { name: 'Ada Lovelace', email: (allowed['contact'] as { email: string }).email },
      feeling: 'Need it',
      uses: 'Pomodoro apps',
      want: 'Stop switching tabs.',
      describes: 'Freelancer',
      note: 'Is there a Mac app?',
    });
    const unnamed = view.answers.slice(1) as Array<Record<string, unknown>>;
    expect(unnamed.every((row) => row['backer'] === null)).toBe(true);
    expect(unnamed.map((row) => row['feeling']).sort()).toEqual(['Nice to have', 'Showing support']);
    expect(unnamed.find((row) => row['feeling'] === 'Nice to have')).toEqual({
      backer: null,
      feeling: 'Nice to have',
      uses: 'Other: A wall calendar',
      want: 'Plan the morning.',
      describes: 'Other: Night-shift nurse',
      note: null,
    });

    // Nothing in the answer says who the others are, when they backed, or anybody's number; the leaver is not in it.
    const text = JSON.stringify(res.body);
    for (const kept of [
      'Grace Hopper',
      (withheld['contact'] as { email: string }).email,
      'Linus T',
      (supporter['contact'] as { email: string }).email,
      'Gone Away',
      'I left.',
      '4155557001',
      '4155557002',
      'reservationId',
      'createdAt',
    ]) {
      expect(text).not.toContain(kept);
    }
  });

  it('counts a backer with two pre-orders once, by their latest answers, and one from before the form as not having answered', async () => {
    const c = await seedCampaign('fnd2', { type: 'pre_launch' });
    const twice = { name: 'Twice Over', email: `twice-${randomUUID().slice(0, 6)}@example.com`, phone: '4155557003' };
    await preorder(c.campaignId, preorderBody({ contact: twice, form: { ...TEST_CHECKOUT_FORM, feeling: 'support' } })).expect(201);
    await preorder(c.campaignId, preorderBody({ contact: twice, form: { ...TEST_CHECKOUT_FORM, feeling: 'very' } })).expect(201);
    const before = await preorder(c.campaignId, preorderBody()).expect(201);
    // A pre-order from before the form existed holds no answers.
    await h.db.execute(sql`UPDATE reservations SET checkout_answers = NULL, backer_name = NULL WHERE id = ${before.body.reservationId as string}`);

    const view = (await answersOf(c.campaignId, c.founderCookie).expect(200)).body.answers;
    expect(view.backers).toBe(2);
    expect(view.answered).toBe(1);
    expect(view.feeling.map((entry: { count: number }) => entry.count)).toEqual([1, 0, 0]);
    expect(view.answers).toHaveLength(1);
  });

  it('is for the campaign’s own Founder only', async () => {
    const mine = await seedCampaign('fnd3', { type: 'pre_launch' });
    const theirs = await seedCampaign('fnd4', { type: 'pre_launch' });
    await preorder(mine.campaignId, preorderBody({ founderMarketingConsent: true })).expect(201);

    await request(h.app).get(`/api/founder/campaigns/${mine.campaignId}/backer-answers`).expect(401);
    const other = await answersOf(mine.campaignId, theirs.founderCookie).expect(404);
    expect(JSON.stringify(other.body)).not.toContain(TEST_BACKER_NAME);
    const asAdmin = await answersOf(mine.campaignId, admin.cookie);
    expect([401, 403, 404]).toContain(asAdmin.status);
    // Their own campaign has no backers yet, and says so with numbers rather than an error.
    expect((await answersOf(theirs.campaignId, theirs.founderCookie).expect(200)).body.answers).toMatchObject({ backers: 0, answered: 0, answers: [] });
  });

  it('reads a stored answer tolerantly, and builds the view the same way without a database', () => {
    expect(storedCheckoutAnswers(null)).toBeNull();
    expect(storedCheckoutAnswers({ v: 2 })).toBeNull();
    expect(storedCheckoutAnswers({ v: 1, asked: { model: 'idea', product: 'P', job: null }, uses: { kind: 'made-up', text: 'x' }, feeling: 'very', want: 'w', describes: { kind: 'other', text: 'd' } })).toBeNull();
    const answers = storedCheckoutAnswers({
      v: 1,
      asked: { model: 'idea', product: 'P', job: null },
      uses: { kind: 'nothing', text: 'Nothing — I just live with it' },
      feeling: 'very',
      want: 'w',
      describes: { kind: 'other', text: 'd' },
      note: '',
    })!;
    expect(answers.note).toBeNull();

    // Consent with no email on record names nobody: there is no one to name.
    const view = buildBackerAnswers(1, [{ reservationId: 'r1', name: 'N', email: null, consented: true, answers }]);
    expect(view.answers[0]!.backer).toBeNull();
    expect(view.feeling.map((entry) => entry.label)).toEqual(['Need it', 'Nice to have', 'Showing support']);
  });
});

/* ── The Founder's own preview, before the campaign is live ─────────────────── */

describe('the Founder reads their own campaign’s form before it is live', () => {
  const founderForm = (campaignId: string, cookie: string) =>
    request(h.app).get(`/api/founder/campaigns/${campaignId}/checkout-form`).set('cookie', cookie);

  it('gives the form a backer will get, for a campaign with no public page yet, and the same one once it is live', async () => {
    const c = await seedCampaign('prv1', { type: 'pre_launch', live: false });
    await putDesign(c.campaignId, { checkout: SETTINGS }).expect(200);
    // Not live: the public address has no form to give.
    await getForm(c.campaignId).expect(404);

    const res = await founderForm(c.campaignId, c.founderCookie).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const form = res.body.form as restated.CheckoutFormView;
    expect(form.intro).toBe('Help Dana out with building prv1 Labs the way you want it');
    expect(form.uses.question).toBe('What do you mostly use today to stay on one task?');
    expect(form.uses.choices.map((choice) => choice.label)).toEqual([
      'Pomodoro apps',
      'A kitchen timer',
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Timer prv1 — I already use it',
    ]);
    expect(form.feeling.question).toBe('If you couldn’t get Timer prv1, how would you feel?');
    expect(form.describes.choices.map((choice) => choice.label)).toEqual(['Freelancer', 'Student', 'Other']);

    // Reading it placed nothing and saved nothing.
    expect(await h.db.select({ id: reservations.id }).from(reservations).where(eq(reservations.campaignId, c.campaignId))).toEqual([]);

    // Once the campaign is live, a backer is given exactly what the Founder previewed.
    await h.db.execute(
      sql`UPDATE campaigns SET status = 'live', campaign_live_at = now(), campaign_close_at = now() + interval '14 days' WHERE id = ${c.campaignId}`,
    );
    expect((await getForm(c.campaignId).expect(200)).body.form).toEqual(form);
  });

  it('with nothing set, previews the form as it will be asked: nothing made up', async () => {
    const c = await seedCampaign('prv2', { type: 'pre_build', live: false });
    const form = (await founderForm(c.campaignId, c.founderCookie).expect(200)).body.form as restated.CheckoutFormView;
    expect(form.uses.question).toBe('What do you mostly use today for this?');
    expect(form.uses.choices.map((choice) => choice.id)).toEqual(['workaround', 'nothing', 'other']);
    expect(form.feeling.question).toBe('If Timer prv2 never gets built, how would you feel?');
    expect(form.describes.choices).toEqual([]);
  });

  it('is for the campaign’s own Founder, and only once their page is theirs to see', async () => {
    const mine = await seedCampaign('prv3', { type: 'pre_launch', live: false });
    const theirs = await seedCampaign('prv4', { type: 'pre_launch', live: false });
    await request(h.app).get(`/api/founder/campaigns/${mine.campaignId}/checkout-form`).expect(401);
    const other = await founderForm(mine.campaignId, theirs.founderCookie).expect(404);
    expect(other.body).not.toHaveProperty('form');
    const asAdmin = await founderForm(mine.campaignId, admin.cookie);
    expect([401, 403, 404]).toContain(asAdmin.status);

    // Before Proovd has approved them, the page the form belongs to is not theirs to see, and neither is this.
    const early = await seedCampaign('prv5', { type: 'pre_launch', live: false, status: 'vetting_submitted' });
    const refused = await founderForm(early.campaignId, early.founderCookie).expect(404);
    expect(refused.body).not.toHaveProperty('form');
  });
});
