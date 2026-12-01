/**
 * Campaign setup, edited in full by Admin once the Founder is done (2026-11-15).
 *
 * Drives the real routes against a real database: the register fields that
 * joined (threshold, colours, setup story, profile picture, after-launch
 * price) and the whole-row routes (FAQs, plans, uploads, product links). Every
 * change must land in History with its reason, move the draft version, and be
 * refused once the campaign is live.
 */

import { createHash, randomUUID } from 'node:crypto';
import zlib from 'node:zlib';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';

import { campaigns } from '../db/schema/domain.js';
import { campaignBuild, campaignFaqs, campaignRewardPackages } from '../db/schema/build.js';
import { campaignAdminFieldEdits } from '../db/schema/admin-founder-panel.js';
import { campaignAssets, campaignWorkspace } from '../db/schema/workspace.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { createMemoryStorage } from '../storage/object-storage.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, type AdminSession } from './admin-session.js';
import { createAuditWriter } from '../auth/audit.js';
import { scheduleCampaignLive } from '../creator-payment/readiness.js';
import { launchCampaign, sweepScheduledLaunches } from '../launch/launch.js';
import { AUTO_LAUNCH_AFTER_MS, sweepAutoLaunches } from '../launch/auto-launch.js';

let h: Harness;
let admin: AdminSession;
const storage = createMemoryStorage('admin-content-edits');

beforeAll(async () => {
  h = await startHarness({ objectStorage: storage }, 'admin-content-edits');
  admin = await createAdmin(h, 'admin-content-edits');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** An invited, claimed Founder: a campaign with a claim profile, before launch. */
async function claimedCampaign(): Promise<string> {
  return (await claimed()).campaignId;
}

/** The same, with the Founder's own session. */
async function claimed(): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Maya Okafor',
      email: `content-edits-${randomUUID()}@example.com`,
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

const why = (reason = 'Agreed with the Founder on the call.') => ({ internalReason: reason });
const setup = (campaignId: string) => `/api/admin/campaigns/${campaignId}/setup`;

async function trail(campaignId: string) {
  return h.db
    .select()
    .from(campaignAdminFieldEdits)
    .where(eq(campaignAdminFieldEdits.campaignId, campaignId));
}

/** A campaign with no build row yet is on the column's default, draft 1. */
async function draftVersion(campaignId: string): Promise<number> {
  const [row] = await h.db.select({ v: campaignBuild.draftVersion }).from(campaignBuild).where(eq(campaignBuild.campaignId, campaignId));
  return row?.v ?? 1;
}

/**
 * A real square PNG, so the server's own checks pass on it. `shade` makes each
 * one a different file; a product visual needs `size` of at least 320
 * (`MIN_VISUAL_EDGE_PX`), a logo does not.
 */
function png(shade = 102, size = 2): Buffer {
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
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('Admin edits the whole campaign before launch', () => {
  it('adds and removes FAQs and plans, each with its reason in History', async () => {
    const campaignId = await claimedCampaign();
    const start = await draftVersion(campaignId);

    // DELIBERATELY UPDATED (2026-11-16): a reason was required. Admin now edits
    // directly before launch; with none typed, History says it was a direct edit.
    const direct = await request(h.app)
      .post(`${setup(campaignId)}/faqs`)
      .set('cookie', admin.cookie)
      .send({ question: 'Is there an app?', answer: 'Not yet.' })
      .expect(201);
    const [directEdit] = await h.db
      .select()
      .from(campaignAdminFieldEdits)
      .where(eq(campaignAdminFieldEdits.fieldKey, `faq.${direct.body.id}`));
    expect(directEdit?.internalReason).toBe('Edited directly by Admin before launch.');

    const faq = await request(h.app)
      .post(`${setup(campaignId)}/faqs`)
      .set('cookie', admin.cookie)
      .send({ question: 'Does it work offline?', answer: 'Clips render on your device.', ...why() })
      .expect(201);
    const [stored] = await h.db.select().from(campaignFaqs).where(eq(campaignFaqs.id, faq.body.id));
    expect(stored).toMatchObject({ question: 'Does it work offline?', answer: 'Clips render on your device.' });

    const first = await request(h.app)
      .post(`${setup(campaignId)}/rewards`)
      .set('cookie', admin.cookie)
      .send({ title: 'Early bird', priceCents: '4900', afterLaunchPriceCents: '6900', contents: 'Lifetime access', ...why() })
      .expect(201);
    const second = await request(h.app)
      .post(`${setup(campaignId)}/rewards`)
      .set('cookie', admin.cookie)
      .send({ title: 'Early bird', priceCents: '5900', contents: 'Lifetime access, twice', ...why() })
      .expect(201);
    const plans = await h.db.select().from(campaignRewardPackages).where(eq(campaignRewardPackages.campaignId, campaignId));
    expect(plans.map((p) => p.sku).sort()).toEqual(['early-bird', 'early-bird-2']);
    // With no "who it's for", the plan says what it includes, as the rewards step does.
    expect(plans.find((p) => p.id === second.body.id)?.fulfillmentCommitment).toBe('Lifetime access, twice');

    const tooLow = await request(h.app)
      .patch(`${setup(campaignId)}/reward.${first.body.id}.after_launch_price_cents`)
      .set('cookie', admin.cookie)
      .send({ value: '100', ...why() })
      .expect(400);
    expect(tooLow.body.whatHappened).toMatch(/at least the pre-order price/);
    const emptied = await request(h.app)
      .patch(`${setup(campaignId)}/reward.${first.body.id}.title`)
      .set('cookie', admin.cookie)
      .send({ value: '', ...why() })
      .expect(400);
    expect(emptied.body.whatHappened).toMatch(/can’t be empty/);

    await request(h.app)
      .delete(`${setup(campaignId)}/rewards/${second.body.id}`)
      .set('cookie', admin.cookie)
      .send(why('A duplicate.'))
      .expect(200);
    await request(h.app)
      .delete(`${setup(campaignId)}/faqs/${faq.body.id}`)
      .set('cookie', admin.cookie)
      .send(why('Covered by the page copy.'))
      .expect(200);
    expect(await h.db.select().from(campaignFaqs).where(eq(campaignFaqs.id, faq.body.id))).toEqual([]);

    const rows = await trail(campaignId);
    expect(rows.map((r) => [r.fieldKey, r.priorValue === null ? 'added' : 'removed', r.internalReason])).toEqual(
      expect.arrayContaining([
        [`faq.${faq.body.id}`, 'added', 'Agreed with the Founder on the call.'],
        [`faq.${faq.body.id}`, 'removed', 'Covered by the page copy.'],
        [`reward.${second.body.id}`, 'removed', 'A duplicate.'],
      ]),
    );
    // Six moves: the direct FAQ, the FAQ and two plans added, one of each removed.
    expect(await draftVersion(campaignId)).toBe(start + 6);

    const panel = await request(h.app).get(`/api/admin/founder-panel/${(await prospectOf(campaignId))}`).set('cookie', admin.cookie).expect(200);
    const labels = (panel.body.recentFieldEdits as Array<{ fieldKey: string; fieldLabel: string | null }>)
      .filter((e) => e.fieldKey === `faq.${faq.body.id}`)
      .map((e) => e.fieldLabel);
    expect(labels).toEqual(['FAQ', 'FAQ']);
  });

  it('sets the threshold, colours, setup story and profile picture through the register', async () => {
    const campaignId = await claimedCampaign();
    const patch = (key: string, value: string) =>
      request(h.app).patch(`${setup(campaignId)}/${key}`).set('cookie', admin.cookie).send({ value, ...why() });

    expect((await patch('build.order_threshold', '0').expect(400)).body.whatHappened).toMatch(/at least 1/);
    await patch('build.order_threshold', '1200').expect(200);
    await patch('workspace.brand_colors', '#0e7c66\n#f4b942').expect(200);
    await patch('workspace.story_text', 'I streamed for three years.').expect(200);
    expect((await patch('profile.avatar', 'preset:99').expect(400)).body.error).toBe('invalid_value');
    const avatar = await patch('profile.avatar', 'preset:07').expect(200);
    expect(avatar.body).toMatchObject({ newValue: 'preset:07', materiality: 'non_material' });

    const [build] = await h.db.select().from(campaignBuild).where(eq(campaignBuild.campaignId, campaignId));
    expect(build?.orderThreshold).toBe(1200);
    const [workspace] = await h.db.select().from(campaignWorkspace).where(eq(campaignWorkspace.campaignId, campaignId));
    expect(workspace).toMatchObject({ brandColors: '#0e7c66\n#f4b942', storyText: 'I streamed for three years.' });
    const [profile] = await h.db.select({ avatar: founderClaimProfiles.avatar }).from(founderClaimProfiles).where(eq(founderClaimProfiles.campaignId, campaignId));
    expect(profile?.avatar).toBe('preset:07');
  });

  it('uploads a logo through the same checks as a Founder upload, and takes it off again', async () => {
    const campaignId = await claimedCampaign();
    const bytes = png();
    const grant = await request(h.app)
      .post(`${setup(campaignId)}/uploads`)
      .set('cookie', admin.cookie)
      .send({
        purpose: 'logo',
        contentType: 'image/png',
        byteSize: bytes.byteLength,
        checksumSha256: createHash('sha256').update(bytes).digest('hex'),
        filename: 'clipline-logo.png',
      })
      .expect(200);
    const key = String(grant.body.url).replace(`memory://${storage.bucket}/`, '');
    storage.put(key, 'image/png', bytes);

    await request(h.app)
      .post(`${setup(campaignId)}/uploads/${grant.body.assetId}/verify`)
      .set('cookie', admin.cookie)
      .send(why('The Founder emailed a cleaner logo.'))
      .expect(201);
    const [asset] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, grant.body.assetId));
    expect(asset).toMatchObject({ purpose: 'logo', state: 'stored' });
    expect(asset?.approvedAt).not.toBeNull();

    await request(h.app)
      .delete(`${setup(campaignId)}/uploads/${grant.body.assetId}`)
      .set('cookie', admin.cookie)
      .send(why('Wrong file.'))
      .expect(200);
    const [removed] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, grant.body.assetId));
    expect(removed?.removedAt).not.toBeNull();
    expect(removed?.approvedAt).toBeNull();

    const rows = (await trail(campaignId)).filter((r) => r.fieldKey === `asset.${grant.body.assetId}`);
    expect(rows.map((r) => r.newValue ?? r.priorValue)).toEqual(['Logo: clipline-logo.png', 'Logo: clipline-logo.png']);
  });

  it('adds and removes a product link', async () => {
    const campaignId = await claimedCampaign();
    const link = await request(h.app)
      .post(`${setup(campaignId)}/visual-links`)
      .set('cookie', admin.cookie)
      .send({ url: 'https://example.com/demo', ...why() })
      .expect(201);
    await request(h.app)
      .post(`${setup(campaignId)}/visual-links`)
      .set('cookie', admin.cookie)
      .send({ url: 'not a link', ...why() })
      .expect(400);
    await request(h.app)
      .delete(`${setup(campaignId)}/visual-links/${link.body.id}`)
      .set('cookie', admin.cookie)
      .send(why())
      .expect(200);
    const rows = (await trail(campaignId)).filter((r) => r.fieldKey === `visual_link.${link.body.id}`);
    expect(rows).toHaveLength(2);
  });

  it('refuses whole-row changes, and the threshold, once the campaign is live', async () => {
    const campaignId = await claimedCampaign();
    await h.db.execute(sql`UPDATE campaigns SET campaign_live_at = now() WHERE id = ${campaignId}`);

    const faq = await request(h.app)
      .post(`${setup(campaignId)}/faqs`)
      .set('cookie', admin.cookie)
      .send({ question: 'Q?', answer: 'A.', ...why() })
      .expect(422);
    expect(faq.body.error).toBe('live_edit_refused');

    const threshold = await request(h.app)
      .patch(`${setup(campaignId)}/build.order_threshold`)
      .set('cookie', admin.cookie)
      .send({ value: '900', ...why() })
      .expect(422);
    expect(threshold.body.whatHappened).toMatch(/never-direct/);

    // The page editor's design is a before-launch change too (2026-11-16).
    const design = await request(h.app)
      .put(`${setup(campaignId)}/page-design`)
      .set('cookie', admin.cookie)
      .send({ brand: { color: '#000000', mode: 'light', vibe: 50 } })
      .expect(422);
    expect(design.body.error).toBe('live_edit_refused');

    // And a field edit once live still needs its reason.
    const unreasoned = await request(h.app)
      .patch(`${setup(campaignId)}/build.brand_voice`)
      .set('cookie', admin.cookie)
      .send({ value: 'Warm' })
      .expect(400);
    expect(unreasoned.body.error).toBe('reason_required');

    const [row] = await h.db.select({ live: campaigns.campaignLiveAt }).from(campaigns).where(and(eq(campaigns.id, campaignId)));
    expect(row?.live).not.toBeNull();
  });
});

describe('the page editor saves the page’s design to the campaign (2026-11-16)', () => {
  it('saves the editor’s changes and the brand, keeps what is not sent, drops pictures, and records it', async () => {
    const campaignId = await claimedCampaign();
    const put = (body: Record<string, unknown>) =>
      request(h.app).put(`${setup(campaignId)}/page-design`).set('cookie', admin.cookie).send(body);

    const first = await put({
      items: {
        'build-together-heading|': { text: ['Room for your ideas.'], suppressBreaks: true, color: '#0e7c66' },
        // A picture is never stored here: product shots and the logo change by upload.
        'story|0.1': { fill: '#FFFFFF', src: 'data:image/png;base64,AAAA' },
      },
    }).expect(200);
    expect(first.body.design).toEqual({
      v: 1,
      brand: null,
      items: {
        'build-together-heading|': { text: ['Room for your ideas.'], suppressBreaks: true, color: '#0E7C66' },
        'story|0.1': { fill: '#FFFFFF' },
      },
    });

    const second = await put({
      brand: { color: '#0e7c66', mode: 'dark', vibe: 72, colors: [{ color: '#0e7c66', role: 'primary' }] },
    }).expect(200);
    expect(second.body.design.items).toEqual(first.body.design.items);
    expect(second.body.design.brand).toEqual({
      color: '#0E7C66', mode: 'dark', vibe: 72, colors: [{ color: '#0E7C66', role: 'primary' }],
    });

    // A shape the editor never writes is refused, and changes nothing.
    expect((await put({ items: { 'not a path': { color: '#000000' } } }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({ brand: { color: 'red', mode: 'light', vibe: 50 } }).expect(400)).body.error).toBe('invalid_value');
    expect((await put({}).expect(400)).body.error).toBe('invalid_value');

    const [build] = await h.db
      .select({ pageDesign: campaignBuild.pageDesign })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, campaignId));
    expect(build?.pageDesign).toEqual(second.body.design);

    const rows = (await trail(campaignId))
      .filter((r) => r.fieldKey === 'build.page_design')
      .sort((a, b) => a.editedAt.getTime() - b.editedAt.getTime());
    expect(rows.map((r) => [r.newValue, r.internalReason])).toEqual([
      ['2 changes on the page', 'Edited directly by Admin before launch.'],
      ['2 changes on the page; brand #0E7C66, dark, Vibe 72', 'Edited directly by Admin before launch.'],
    ]);

    // The page content carries it, for the Founder's page and the Admin editor alike.
    const panel = await request(h.app)
      .get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`)
      .set('cookie', admin.cookie)
      .expect(200);
    expect(panel.body.setup.page.content.design).toEqual(second.body.design);
    const labels = (panel.body.recentFieldEdits as Array<{ fieldKey: string; fieldLabel: string | null }>)
      .filter((edit) => edit.fieldKey === 'build.page_design')
      .map((edit) => edit.fieldLabel);
    expect(labels).toEqual(['Page design', 'Page design']);
  });
});

/** Uploads a PNG through Admin's routes, as the logo test does, and returns its id. Only a logo may be tiny. */
async function uploadPng(campaignId: string, purpose: 'visual' | 'logo' | 'workflow_shot', filename: string, shade: number): Promise<string> {
  const bytes = png(shade, purpose === 'logo' ? 2 : 320);
  const grant = await request(h.app)
    .post(`${setup(campaignId)}/uploads`)
    .set('cookie', admin.cookie)
    .send({ purpose, contentType: 'image/png', byteSize: bytes.byteLength, checksumSha256: createHash('sha256').update(bytes).digest('hex'), filename })
    .expect(200);
  storage.put(String(grant.body.url).replace(`memory://${storage.bucket}/`, ''), 'image/png', bytes);
  await request(h.app)
    .post(`${setup(campaignId)}/uploads/${grant.body.assetId}/verify`)
    .set('cookie', admin.cookie)
    .send(why())
    .expect(201);
  return grant.body.assetId as string;
}

// DELIBERATELY UPDATED (2026-11-16): the page waited for Campaign setup's
// approval, with a "being written" screen in between. Proovd now writes the
// copy while it approves the Founder for payment, and the page opens then.
describe('Proovd writes the page while approving for payment, and the Founder sees it after (2026-11-16)', () => {
  it('holds the page back during Application review, then shows only Proovd’s copy', async () => {
    const { campaignId, founderCookie } = await claimed();
    const pageContent = () =>
      request(h.app).get(`/api/founder/campaigns/${campaignId}/page-content`).set('cookie', founderCookie).expect(200);

    // Submitted and waiting on review: nothing to show yet.
    expect((await pageContent()).body).toEqual({ approved: false, accepted: false, content: null });

    // Admin writes the copy during review — directly, with no reason typed.
    await request(h.app).patch(`${setup(campaignId)}/build.title`).set('cookie', admin.cookie).send({ value: 'Clipline' }).expect(200);
    const [titleEdit] = await h.db
      .select()
      .from(campaignAdminFieldEdits)
      .where(and(eq(campaignAdminFieldEdits.campaignId, campaignId), eq(campaignAdminFieldEdits.fieldKey, 'build.title')));
    expect(titleEdit?.internalReason).toBe('Edited directly by Admin before launch.');

    // Approved for payment: the record is at the Listing fee stage.
    await h.db.update(campaigns).set({ status: 'listing_fee_pending' }).where(eq(campaigns.id, campaignId));

    const after = await pageContent();
    expect(after.body.approved).toBe(true);
    expect(after.body.content).toMatchObject({ name: 'Clipline', headline: null, description: null, story: null });
    // The Founder's own answers are what the copy is written from, never the copy.
    const page = JSON.stringify(after.body.content);
    expect(page).not.toContain('scrubbing old VODs');
    expect(page).not.toContain('finds the best moments');
  });

  // 2026-11-16: the Founder's page step waits for Admin to accept the campaign
  // itself — "Approve campaign" — and moves on then, not at the launch.
  it('says when Admin has accepted the campaign, light enough to ask every few seconds', async () => {
    const { campaignId, founderCookie } = await claimed();
    const status = () =>
      request(h.app).get(`/api/founder/campaigns/${campaignId}/page-status`).set('cookie', founderCookie).expect(200);

    expect((await status()).body).toEqual({ approved: false, accepted: false });

    // Paid and building: the page is theirs to see, the campaign not yet accepted.
    await h.db.update(campaigns).set({ status: 'affiliate_response_and_build' }).where(eq(campaigns.id, campaignId));
    expect((await status()).body).toEqual({ approved: true, accepted: false });

    await request(h.app)
      .post(`/api/admin/campaigns/${campaignId}/review/approve`)
      .set('cookie', admin.cookie)
      .send({ reviewer: 'Admin panel' })
      .expect(200);
    expect((await status()).body).toEqual({ approved: true, accepted: true });
    const content = await request(h.app)
      .get(`/api/founder/campaigns/${campaignId}/page-content`)
      .set('cookie', founderCookie)
      .expect(200);
    expect(content.body).toMatchObject({ approved: true, accepted: true });

    // Another Founder's campaign is not theirs to ask about.
    const stranger = await claimed();
    await request(h.app).get(`/api/founder/campaigns/${campaignId}/page-status`).set('cookie', stranger.founderCookie).expect(404);
  });

  it('writes the heading and line on a product card, and never on a logo', async () => {
    const campaignId = await claimedCampaign();
    const visualId = await uploadPng(campaignId, 'visual', 'card.png', 90);
    const logoId = await uploadPng(campaignId, 'logo', 'logo.png', 91);
    const patch = (key: string, value: string) =>
      request(h.app).patch(`${setup(campaignId)}/${key}`).set('cookie', admin.cookie).send({ value, ...why() });

    await patch(`visual.${visualId}.title`, 'Pick a clip.').expect(200);
    const body = await patch(`visual.${visualId}.body`, 'Find a moment worth sharing.').expect(200);
    expect(body.body).toMatchObject({ label: 'Card text', priorValue: null, newValue: 'Find a moment worth sharing.' });
    expect((await patch(`visual.${logoId}.title`, 'Nope').expect(400)).body.whatHappened).toMatch(/not on this campaign/);

    const panel = await request(h.app)
      .get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`)
      .set('cookie', admin.cookie)
      .expect(200);
    expect(panel.body.setup.page.content.visuals).toEqual([
      expect.objectContaining({ id: visualId, title: 'Pick a clip.', body: 'Find a moment worth sharing.' }),
    ]);
  });
});

/** An approved campaign with no Creators, as a local one is. */
async function approvedCampaign(): Promise<string> {
  const campaignId = await claimedCampaign();
  await h.db.update(campaigns).set({ status: 'affiliate_response_and_build' }).where(eq(campaigns.id, campaignId));
  await request(h.app).patch(`${setup(campaignId)}/build.title`).set('cookie', admin.cookie).send({ value: 'Clipline', ...why() }).expect(200);
  await request(h.app)
    .post(`/api/admin/campaigns/${campaignId}/review/approve`)
    .set('cookie', admin.cookie)
    .send({ reviewer: 'Admin panel' })
    .expect(200);
  return campaignId;
}

async function closeOf(campaignId: string) {
  const [row] = await h.db
    .select({ status: campaigns.status, liveAt: campaigns.campaignLiveAt, closeAt: campaigns.campaignCloseAt })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId));
  return row!;
}

describe('a local launch needs no Creator (2026-11-15), and every campaign runs 14 days (2026-11-16)', () => {
  it('schedules and launches an approved campaign with no Creators, closing it 14 days after launch', async () => {
    const campaignId = await approvedCampaign();
    const audit = createAuditWriter(h.db);
    const liveAt = new Date(Date.now() + 60_000);

    // Everywhere but local development, §16 still wants a ready Creator. No
    // close date is asked for: the launch sets it.
    const strict = await scheduleCampaignLive(h.db, { audit, mode: 'test' }, { campaignId, liveAt, actor: 'admin:test' });
    expect(strict.ok ? [] : strict.blockers).toEqual(['No launch-required Creator has been marked ready for this campaign.']);

    const local = { audit, mode: 'test' as const, creatorlessLaunch: true };
    expect((await scheduleCampaignLive(h.db, local, { campaignId, liveAt, actor: 'admin:test' })).ok).toBe(true);

    const launched = await launchCampaign(h.db, { audit }, { campaignId, actor: 'admin:test', now: new Date(liveAt.getTime() + 1000) });
    expect(launched.status).toBe('launched');
    const row = await closeOf(campaignId);
    expect(row.status).toBe('live');
    expect(row.closeAt!.getTime() - row.liveAt!.getTime()).toBe(14 * 86_400_000);

    // A hand-written close date is no longer a thing to write.
    const handWritten = await request(h.app)
      .patch(`${setup(campaignId)}/build.closes_at`)
      .set('cookie', admin.cookie)
      .send({ value: new Date().toISOString(), ...why() })
      .expect(422);
    expect(handWritten.body.whatHappened).toMatch(/14 days after it goes live/);
  });

  // 2026-11-16: "Launch now" on an approved campaign with no launch time used to
  // refuse ("approved, not in Creator preparation"). It schedules this moment,
  // under the same rules as a schedule, and launches.
  it('Launch now schedules an unscheduled campaign for this moment, held to the schedule’s rules', async () => {
    const campaignId = await approvedCampaign();

    // The suite's server is not local development, so §16's Creator rule
    // applies: refused with the reason, and nothing moves.
    const refused = await request(h.app)
      .post(`/api/admin/campaigns/${campaignId}/launch`)
      .set('cookie', admin.cookie)
      .send({})
      .expect(422);
    expect(refused.body).toMatchObject({
      error: 'not_ready',
      title: 'The campaign was not launched',
      whatHappened: 'It cannot launch yet: No launch-required Creator has been marked ready for this campaign.',
      next: 'Nothing was changed.',
    });
    const untouched = await closeOf(campaignId);
    expect(untouched).toMatchObject({ status: 'approved', liveAt: null });

    // What the route does when the rules allow it (locally, no Creator): a
    // schedule for this very moment, then the launch.
    const audit = createAuditWriter(h.db);
    const now = new Date();
    const scheduled = await scheduleCampaignLive(
      h.db,
      { audit, mode: 'test', creatorlessLaunch: true },
      { campaignId, liveAt: now, actor: 'admin:test', now, immediately: true },
    );
    expect(scheduled.ok).toBe(true);
    expect((await launchCampaign(h.db, { audit }, { campaignId, actor: 'admin:test' })).status).toBe('launched');
    const row = await closeOf(campaignId);
    expect(row.status).toBe('live');
    expect(row.liveAt!.getTime()).toBe(now.getTime());

    // A schedule in the past is still refused unless it is Launch now's own.
    const another = await approvedCampaign();
    const past = await scheduleCampaignLive(
      h.db,
      { audit, mode: 'test', creatorlessLaunch: true },
      { campaignId: another, liveAt: new Date(Date.now() - 60_000), actor: 'admin:test' },
    );
    expect(past.ok ? null : past.code).toBe('in_past');
  });

  // 2026-12-01, the owner: "i want it to launch automatically after two days and I want the button to say launch earlier".
  it('launches by itself two days after approval, and Launch earlier brings a time still to come forward', async () => {
    const campaignId = await approvedCampaign();
    const audit = createAuditWriter(h.db);
    const local = { audit, mode: 'test' as const, creatorlessLaunch: true };

    // A day in: nothing yet.
    const dayIn = new Date(Date.now() + 86_400_000);
    // (Other approved campaigns in this suite's database may be swept too: only this one is looked at.)
    expect((await sweepAutoLaunches(h.db, local, dayIn)).scheduled).not.toContain(campaignId);
    expect(await closeOf(campaignId)).toMatchObject({ status: 'approved', liveAt: null });

    // Two days in: a launch time of that moment, and the launch sweep launches it on the same run.
    const twoDaysIn = new Date(Date.now() + AUTO_LAUNCH_AFTER_MS + 60_000);
    expect((await sweepAutoLaunches(h.db, local, twoDaysIn)).scheduled).toContain(campaignId);
    expect((await sweepScheduledLaunches(h.db, { audit }, twoDaysIn)).result.launched).toContain(campaignId);
    const row = await closeOf(campaignId);
    expect(row.status).toBe('live');
    expect(row.liveAt!.getTime()).toBe(twoDaysIn.getTime());

    // Held back by a check (outside local development, a ready Creator): it waits in Ready to launch, saying why.
    const strict = await approvedCampaign();
    const held = await sweepAutoLaunches(h.db, { audit, mode: 'test' }, twoDaysIn);
    expect(held.held.find((item) => item.campaignId === strict)?.reason).toMatch(/launch-required Creator/);
    expect(await closeOf(strict)).toMatchObject({ status: 'approved', liveAt: null });

    // Launch earlier: a time still to come is brought forward to now, and the campaign launches.
    const later = await approvedCampaign();
    expect((await scheduleCampaignLive(h.db, local, { campaignId: later, liveAt: new Date(Date.now() + 86_400_000), actor: 'admin:test' })).ok).toBe(true);
    const early = await request(h.app).post(`/api/admin/campaigns/${later}/launch`).set('cookie', admin.cookie).send({}).expect(200);
    expect(early.body.launch.status).toBe('launched');
    const launchedEarly = await closeOf(later);
    expect(launchedEarly.status).toBe('live');
    expect(launchedEarly.liveAt!.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('lets Admin extend a live campaign, only later, with its reason in History', async () => {
    const campaignId = await approvedCampaign();
    const audit = createAuditWriter(h.db);
    const extend = (closeAt: string, reason = 'Founder asked for one more week.') =>
      request(h.app)
        .post(`/api/admin/campaigns/${campaignId}/extend-close`)
        .set('cookie', admin.cookie)
        .send({ closeAt, internalReason: reason });

    // Nothing to extend before launch.
    expect((await extend(new Date(Date.now() + 30 * 86_400_000).toISOString()).expect(422)).body.error).toBe('not_live');

    const liveAt = new Date(Date.now() + 60_000);
    await scheduleCampaignLive(h.db, { audit, mode: 'test', creatorlessLaunch: true }, { campaignId, liveAt, actor: 'admin:test' });
    await launchCampaign(h.db, { audit }, { campaignId, actor: 'admin:test', now: new Date(liveAt.getTime() + 1000) });
    const original = (await closeOf(campaignId)).closeAt!;

    const earlier = new Date(original.getTime() - 86_400_000).toISOString();
    expect((await extend(earlier).expect(400)).body.whatHappened).toMatch(/later than the current close/);
    expect((await extend(new Date(original.getTime() + 86_400_000).toISOString(), ' ').expect(400)).body.error).toBe('reason_required');

    const later = new Date(original.getTime() + 7 * 86_400_000).toISOString();
    const extended = await extend(later).expect(200);
    expect(extended.body).toMatchObject({ previousCloseAt: original.toISOString(), campaignCloseAt: later });
    expect((await closeOf(campaignId)).closeAt!.toISOString()).toBe(later);

    const rows = (await trail(campaignId)).filter((r) => r.fieldKey === 'campaign.campaign_close_at');
    expect(rows.map((r) => [r.priorValue, r.newValue, r.internalReason])).toEqual([
      [original.toISOString(), later, 'Founder asked for one more week.'],
    ]);

    // The page counts down to the extended close.
    const panel = await request(h.app).get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`).set('cookie', admin.cookie).expect(200);
    expect(panel.body.setup.page.content.closesAt).toBe(later);
  });
});

async function prospectOf(campaignId: string): Promise<string> {
  const result = await h.db.execute(sql`SELECT prospect_id FROM campaign_drafts WHERE campaign_id = ${campaignId}`);
  return String((result.rows[0] as { prospect_id: string }).prospect_id);
}

// The owner's asks of 2026-11-16: the check marks, the idea box's lines, the
// reviews section and the founder interview, all set by Admin for the page.
describe('the page design keeps the check marks, idea lines, reviews and interview (2026-11-16)', () => {
  it('saves each part alone, keeps the rest, refuses what the page never writes, and says so in History', async () => {
    const campaignId = await claimedCampaign();
    const put = (body: Record<string, unknown>) =>
      request(h.app).put(`${setup(campaignId)}/page-design`).set('cookie', admin.cookie).send(body);

    const checks = await put({ checks: { box: '#ffd400', tick: null, icon: 'star' } }).expect(200);
    expect(checks.body.design).toEqual({ v: 1, brand: null, items: {}, checks: { box: '#FFD400', tick: null, icon: 'star' } });

    const ideas = await put({ ideas: ['  I wish Clipline   could fly ', '', 'I wish Clipline could fly', 'I wish Clipline could swim'] }).expect(200);
    expect(ideas.body.design.ideas).toEqual(['I wish Clipline could fly', 'I wish Clipline could swim']);
    expect(ideas.body.design.checks).toEqual(checks.body.design.checks);

    const reviews = await put({
      reviews: { on: true, heading: ' People love it. ', items: [{ quote: 'Great.', name: 'Ana P.', label: 'Backer' }, { quote: 'Again!' }] },
    }).expect(200);
    expect(reviews.body.design.reviews).toEqual({
      on: true,
      heading: 'People love it.',
      items: [{ quote: 'Great.', name: 'Ana P.', label: 'Backer' }, { quote: 'Again!', name: '', label: '' }],
    });

    const interview = await put({ interview: { transcript: '0:00 Hello\r\n\r\n\r\n0:18 Why   we built it' } }).expect(200);
    expect(interview.body.design.interview).toEqual({ transcript: '0:00 Hello\n\n0:18 Why we built it' });
    expect(interview.body.design.reviews).toEqual(reviews.body.design.reviews);

    // Back to the defaults, a part leaves the document.
    expect((await put({ checks: { icon: 'tick' } }).expect(200)).body.design.checks).toBeUndefined();

    for (const body of [
      { checks: { icon: 'heart' } },
      { checks: { box: 'red' } },
      { ideas: 'one line' },
      { ideas: ['x'.repeat(141)] },
      { reviews: { on: 'yes' } },
      { reviews: { items: [{ name: 'No quote' }] } },
      { interview: { transcript: 7 } },
    ]) {
      expect((await put(body).expect(400)).body.error).toBe('invalid_value');
    }

    const rows = (await trail(campaignId))
      .filter((r) => r.fieldKey === 'build.page_design')
      .sort((a, b) => a.editedAt.getTime() - b.editedAt.getTime());
    expect(rows.at(-1)!.newValue).toBe('0 changes on the page; 2 idea box lines; reviews shown (2 reviews); interview transcript, 7 words');

    const panel = await request(h.app)
      .get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`)
      .set('cookie', admin.cookie)
      .expect(200);
    expect(panel.body.setup.page.content.design.reviews.on).toBe(true);
    expect(panel.body.setup.page.content.interview).toEqual({ audio: null, transcript: '0:00 Hello\n\n0:18 Why we built it' });
  });

  it('lets the reviews alone change once the campaign is live, with a reason', async () => {
    const campaignId = await claimedCampaign();
    await h.db.execute(sql`UPDATE campaigns SET campaign_live_at = now() WHERE id = ${campaignId}`);
    const put = (body: Record<string, unknown>) =>
      request(h.app).put(`${setup(campaignId)}/page-design`).set('cookie', admin.cookie).send(body);
    const reviews = { on: true, heading: null, items: [{ quote: 'Arrived and works.', name: 'Lee', label: 'Backer' }] };

    expect((await put({ reviews }).expect(400)).body.error).toBe('reason_required');
    const saved = await put({ reviews, ...why('Enough reviews are in.') }).expect(200);
    expect(saved.body.design.reviews).toEqual(reviews);
    // Switched off again, at any time.
    expect((await put({ reviews: { ...reviews, on: false }, ...why('Pausing it.') }).expect(200)).body.design.reviews.on).toBe(false);
    // Anything else is still a before-launch change.
    expect((await put({ reviews, checks: { icon: 'plus' }, ...why() }).expect(422)).body.error).toBe('live_edit_refused');
    expect((await put({ interview: { transcript: 'Hello' }, ...why() }).expect(422)).body.error).toBe('live_edit_refused');

    const rows = (await trail(campaignId)).filter((r) => r.fieldKey === 'build.page_design');
    expect(rows.map((r) => r.internalReason).sort()).toEqual(['Enough reviews are in.', 'Pausing it.']);
  });

  it('takes the interview recording as an upload, plays it through the page, and never counts it as a product visual', async () => {
    const campaignId = await claimedCampaign();
    const wav = Buffer.alloc(44 + 800);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + 800, 4);
    wav.write('WAVE', 8);
    wav.write('fmt ', 12);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(800, 40);
    const grantFor = (bytes: Buffer, contentType: string, purpose = 'interview_audio') =>
      request(h.app)
        .post(`${setup(campaignId)}/uploads`)
        .set('cookie', admin.cookie)
        .send({ purpose, contentType, byteSize: bytes.byteLength, checksumSha256: createHash('sha256').update(bytes).digest('hex'), filename: 'interview.wav' });

    // A browser's own name for WAV is stored as the one the page plays.
    const grant = await grantFor(wav, 'audio/x-wav').expect(200);
    expect(grant.body.requiredHeaders['Content-Type'] ?? grant.body.requiredHeaders['content-type']).toBe('audio/wav');
    storage.put(String(grant.body.url).replace(`memory://${storage.bucket}/`, ''), 'audio/wav', wav);
    await request(h.app).post(`${setup(campaignId)}/uploads/${grant.body.assetId}/verify`).set('cookie', admin.cookie).send({}).expect(201);
    const [asset] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, grant.body.assetId));
    expect(asset).toMatchObject({ purpose: 'interview_audio', state: 'stored', contentType: 'audio/wav' });
    expect(asset!.storageKey).toMatch(/\/interview_audio\/[0-9a-f-]+\.wav$/);

    // Bytes that are not the recording they claim are refused; so is audio as a product visual.
    const notAudio = png(90, 2);
    const fake = await grantFor(notAudio, 'audio/mpeg').expect(200);
    storage.put(String(fake.body.url).replace(`memory://${storage.bucket}/`, ''), 'audio/mpeg', notAudio);
    expect((await request(h.app).post(`${setup(campaignId)}/uploads/${fake.body.assetId}/verify`).set('cookie', admin.cookie).send({}).expect(422)).body.error).toBe('file_rejected');
    expect((await grantFor(wav, 'audio/wav', 'visual').expect(422)).body.error).toBe('file_type_unsupported');
    expect((await grantFor(wav, 'application/pdf').expect(422)).body.error).toBe('file_type_unsupported');

    const panel = await request(h.app)
      .get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`)
      .set('cookie', admin.cookie)
      .expect(200);
    const content = panel.body.setup.page.content;
    expect(content.visuals).toEqual([]);
    expect(content.interview.audio).toEqual({ id: grant.body.assetId, src: expect.stringMatching(/\/download$/), contentType: 'audio/wav' });
    const played = await request(h.app).get(content.interview.audio.src).set('cookie', admin.cookie).expect(200);
    expect(played.headers['content-type']).toMatch(/^audio\/wav/);

    const added = (await trail(campaignId)).find((r) => r.fieldKey === `asset.${grant.body.assetId}`);
    expect(added?.newValue).toBe('Interview audio: interview.wav');
  });
});

// The owner's ask of 2026-11-20: "from admin you should be able to replace this pic" — the picture in the page's
// "Keep the moment" section, which was always the Founder's first product picture.
describe('Admin replaces the picture in “Keep the moment” (2026-11-20)', () => {
  const pageOf = async (campaignId: string) =>
    (await request(h.app).get(`/api/admin/founder-panel/${await prospectOf(campaignId)}`).set('cookie', admin.cookie).expect(200)).body.setup.page
      .content;
  const assetOf = async (id: string) => (await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, id)))[0]!;

  it('puts Admin’s picture there as its own upload, replaces it, and takes it off again to go back to the default', async () => {
    const { campaignId, founderCookie } = await claimed();
    const visualId = await uploadPng(campaignId, 'visual', 'card.png', 40);

    // With none set, the page is left to its default: the field says nothing.
    expect((await pageOf(campaignId)).workflowShot).toBeNull();

    const firstId = await uploadPng(campaignId, 'workflow_shot', 'moment.png', 41);
    const first = await assetOf(firstId);
    expect(first).toMatchObject({ purpose: 'workflow_shot', state: 'stored', contentType: 'image/png', width: 320, height: 320 });
    expect(first.approvedAt).not.toBeNull();
    expect(first.storageKey).toMatch(/\/workflow_shot\/[0-9a-f-]+\.png$/);

    // On the page as its own field, with the size the frame is drawn from, and never as a product card.
    let content = await pageOf(campaignId);
    expect(content.workflowShot).toEqual({
      id: firstId,
      src: expect.stringMatching(/\/download$/),
      alt: `${content.name}, product shot`,
      width: 320,
      height: 320,
    });
    expect(content.visuals.map((v: { id: string }) => v.id)).toEqual([visualId]);
    const shown = await request(h.app).get(content.workflowShot.src).set('cookie', admin.cookie).expect(200);
    expect(shown.headers['content-type']).toMatch(/^image\/png/);

    // The Founder sees the same picture on their own page, through their own session.
    await h.db.update(campaigns).set({ status: 'listing_fee_pending' }).where(eq(campaigns.id, campaignId));
    const founders = await request(h.app).get(`/api/founder/campaigns/${campaignId}/page-content`).set('cookie', founderCookie).expect(200);
    expect(founders.body.content.workflowShot).toMatchObject({ id: firstId, src: expect.stringMatching(new RegExp(`/uploads/${firstId}/view$`)) });
    await request(h.app).get(founders.body.content.workflowShot.src).set('cookie', founderCookie).expect(200);
    // It is Admin's upload for the page, not one of the Founder's own visuals or logos.
    const workspace = await request(h.app).get(`/api/founder/campaigns/${campaignId}/workspace`).set('cookie', founderCookie).expect(200);
    expect(JSON.stringify(workspace.body)).not.toContain(firstId);

    // A second picture takes the first one's place: the first comes off the campaign, and History says what it replaced.
    const secondId = await uploadPng(campaignId, 'workflow_shot', 'moment-2.png', 42);
    content = await pageOf(campaignId);
    expect(content.workflowShot.id).toBe(secondId);
    const replaced = await assetOf(firstId);
    expect(replaced.removedAt).not.toBeNull();
    expect(replaced.approvedAt).toBeNull();
    const rows = await trail(campaignId);
    expect(rows.find((r) => r.fieldKey === `asset.${firstId}`)).toMatchObject({ priorValue: null, newValue: 'How it works picture: moment.png' });
    expect(rows.find((r) => r.fieldKey === `asset.${secondId}`)).toMatchObject({
      priorValue: 'How it works picture: moment.png',
      newValue: 'How it works picture: moment-2.png',
    });

    // Taken off, the page goes back to its default, not to the picture that was replaced.
    const before = await draftVersion(campaignId);
    await request(h.app).delete(`${setup(campaignId)}/uploads/${secondId}`).set('cookie', admin.cookie).send({}).expect(200);
    content = await pageOf(campaignId);
    expect(content.workflowShot).toBeNull();
    expect(content.visuals.map((v: { id: string }) => v.id)).toEqual([visualId]);
    expect(await draftVersion(campaignId)).toBe(before + 1);
    const removal = (await trail(campaignId)).filter((r) => r.fieldKey === `asset.${secondId}`);
    expect(removal.map((r) => r.newValue)).toContain(null);
    // A file that has come off can go up again: it is a correction, not a duplicate.
    expect((await pageOf(campaignId)).workflowShot).toBeNull();
    const again = await uploadPng(campaignId, 'workflow_shot', 'moment.png', 41);
    expect((await pageOf(campaignId)).workflowShot.id).toBe(again);
  });

  it('takes only a real picture, and nothing once the campaign is live', async () => {
    const campaignId = await claimedCampaign();
    const grantFor = (bytes: Buffer, contentType: string) =>
      request(h.app)
        .post(`${setup(campaignId)}/uploads`)
        .set('cookie', admin.cookie)
        .send({ purpose: 'workflow_shot', contentType, byteSize: bytes.byteLength, checksumSha256: createHash('sha256').update(bytes).digest('hex'), filename: 'moment' });

    // The frame holds a picture: a video is refused before anything is uploaded.
    expect((await grantFor(png(50, 320), 'video/mp4').expect(422)).body.error).toBe('file_type_unsupported');

    // A picture too small to fill the narrowest screen is a placeholder here, as it is for a product visual.
    const tiny = png(51, 2);
    const small = await grantFor(tiny, 'image/png').expect(200);
    storage.put(String(small.body.url).replace(`memory://${storage.bucket}/`, ''), 'image/png', tiny);
    const refused = await request(h.app).post(`${setup(campaignId)}/uploads/${small.body.assetId}/verify`).set('cookie', admin.cookie).send({}).expect(422);
    expect(refused.body.error).toBe('file_rejected');
    expect((await pageOf(campaignId)).workflowShot).toBeNull();

    // A picture that failed its checks does not take the place of the one that is there.
    const keptId = await uploadPng(campaignId, 'workflow_shot', 'kept.png', 52);
    const bad = png(53, 2);
    const badGrant = await grantFor(bad, 'image/png').expect(200);
    storage.put(String(badGrant.body.url).replace(`memory://${storage.bucket}/`, ''), 'image/png', bad);
    await request(h.app).post(`${setup(campaignId)}/uploads/${badGrant.body.assetId}/verify`).set('cookie', admin.cookie).send({}).expect(422);
    expect((await pageOf(campaignId)).workflowShot.id).toBe(keptId);

    // Before launch only, like every upload: a live page keeps the picture it launched with.
    await h.db.execute(sql`UPDATE campaigns SET campaign_live_at = now() WHERE id = ${campaignId}`);
    expect((await grantFor(png(54, 320), 'image/png').expect(422)).body.error).toBe('live_edit_refused');
    expect((await request(h.app).delete(`${setup(campaignId)}/uploads/${keptId}`).set('cookie', admin.cookie).send(why()).expect(422)).body.error).toBe(
      'live_edit_refused',
    );
    expect((await pageOf(campaignId)).workflowShot.id).toBe(keptId);
  });
});

describe('every Admin replace keeps the field in its own format (2026-12-01)', () => {
  const planBilling = async (id: string) =>
    (await h.db.select({ billing: campaignRewardPackages.billingPeriod }).from(campaignRewardPackages).where(eq(campaignRewardPackages.id, id)))[0]?.billing;

  it('gives a plan Admin adds how it is billed, every month unless chosen, and lets Admin change it', async () => {
    const campaignId = await claimedCampaign();
    const add = (body: Record<string, unknown>) =>
      request(h.app).post(`${setup(campaignId)}/rewards`).set('cookie', admin.cookie).send({ contents: 'Access', ...body, ...why() });
    const monthly = await add({ title: 'Monthly', priceCents: '1900' }).expect(201);
    const yearly = await add({ title: 'Yearly', priceCents: '19000', billingPeriod: 'year' }).expect(201);
    await add({ title: 'Odd', priceCents: '100', billingPeriod: 'x'.repeat(41) }).expect(400);
    expect(await planBilling(monthly.body.id)).toBe('month');
    expect(await planBilling(yearly.body.id)).toBe('year');

    await request(h.app)
      .patch(`${setup(campaignId)}/reward.${monthly.body.id}.billing_period`)
      .set('cookie', admin.cookie)
      .send({ value: 'both', ...why() })
      .expect(200);
    expect(await planBilling(monthly.body.id)).toBe('both');
  });

  it('replaces the logo: the one before comes off, so taking the new one off brings no old one back', async () => {
    const campaignId = await claimedCampaign();
    const firstId = await uploadPng(campaignId, 'logo', 'logo-1.png', 60);
    const secondId = await uploadPng(campaignId, 'logo', 'logo-2.png', 61);
    const [first] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, firstId));
    const [second] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, secondId));
    expect(first?.removedAt).not.toBeNull();
    expect(first?.approvedAt).toBeNull();
    expect(second?.removedAt).toBeNull();
    const rows = await trail(campaignId);
    expect(rows.find((r) => r.fieldKey === `asset.${secondId}`)).toMatchObject({ priorValue: 'Logo: logo-1.png', newValue: 'Logo: logo-2.png' });
  });

  it('takes a profile photo as large as the Founder’s own may be, past the panel’s usual 128 kB', async () => {
    const campaignId = await claimedCampaign();
    // A data URL just under the record's 200,000 characters: what a prepared photo can come to.
    const photo = `data:image/webp;base64,${'A'.repeat(199_000)}`;
    await request(h.app)
      .patch(`${setup(campaignId)}/profile.avatar`)
      .set('cookie', admin.cookie)
      .send({ value: photo, ...why() })
      .expect(200);
    const [profile] = await h.db.select({ avatar: founderClaimProfiles.avatar }).from(founderClaimProfiles).where(eq(founderClaimProfiles.campaignId, campaignId));
    expect(profile?.avatar).toBe(photo);
  });
});
