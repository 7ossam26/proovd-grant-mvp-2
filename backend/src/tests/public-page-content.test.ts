/**
 * The designed campaign page, for a backer (2026-11-20).
 *
 * A backer has no session, so these two routes are read by anyone with the
 * link — which makes what they refuse the thing to prove:
 *
 *  - `GET /api/campaign/:id/page-content` gives the page's content for the
 *    campaigns the public campaign endpoint serves, and the same 404 for every
 *    other id;
 *  - `GET /api/campaign/:id/page-files/:assetId` serves a file only when that
 *    campaign's own page content points at it: not an upload the page does not
 *    use, not a removed one, not another campaign's, and nothing at all for a
 *    campaign with no public page.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

import { startHarness, type Harness } from './app-harness.js';
import { seedUser } from './admin-session.js';
import { campaigns } from '../db/schema/domain.js';
import { founderProspects, campaignDrafts } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { campaignBuild, campaignFaqs, campaignRewardPackages } from '../db/schema/build.js';
import { campaignAssets, campaignSocialProfiles } from '../db/schema/workspace.js';
import { createMemoryStorage } from '../storage/object-storage.js';
import { readCampaignPageContent } from '../campaign/page-content.js';
import { publicPageFilePath } from '../campaign/public-page-content.js';

let h: Harness;
const storage = createMemoryStorage('public-page-files');

beforeAll(async () => {
  h = await startHarness({ objectStorage: storage }, 'publicpagecontent');
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

type Purpose = 'visual' | 'logo' | 'interview_audio' | 'workflow_shot';

interface SeededFile {
  id: string;
  bytes: Buffer;
  contentType: string;
}

interface Seeded {
  campaignId: string;
  rewardId: string;
  /** In use on the page. */
  visual: SeededFile;
  logo: SeededFile;
  recording: SeededFile;
  /** The picture Admin put in "Keep the moment" (2026-11-20). */
  momentShot: SeededFile;
  /** Uploads of the same campaign the page does not use. */
  unapprovedVisual: SeededFile;
  removedVisual: SeededFile;
  olderLogo: SeededFile;
  /** The picture Admin had there before: it came off the campaign when the next one went up. */
  replacedMomentShot: SeededFile;
  /** On the page by its record, but its bytes never reached storage. */
  missingVisual: SeededFile;
}

/** A campaign with a written page, a plan, and uploads in every state the page tells apart. */
async function seedCampaign(label: string, status: string): Promise<Seeded> {
  const founder = await seedUser(h, 'founder', `ppc-${label}`);

  const [prospect] = await h.db
    .insert(founderProspects)
    .values({
      legalName: `Founder ${label}`,
      preferredName: `F-${label}`,
      email: founder.email,
      productName: `Product ${label}`,
      createdBy: 'admin:test',
      claimedUserId: founder.id,
      claimedAt: new Date(),
    })
    .returning({ id: founderProspects.id });

  const [campaign] = await h.db
    .insert(campaigns)
    .values({
      status: status as never,
      type: 'pre_launch',
      typeLockedAt: new Date(),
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
    preferredName: `F-${label}`,
    legalName: `Founder ${label}`,
    businessName: `${label} Labs LLC`,
    soleProprietor: false,
    avatar: 'preset:4',
    claimedUserId: founder.id,
    claimedAt: new Date(),
    updatedBy: `user:${founder.id}`,
  });

  await h.db.insert(campaignBuild).values({
    campaignId,
    title: `Campaign ${label}`,
    founderDisplayName: `Founder ${label}`,
    heroHeadline: 'Plan the week in one pass.',
    heroSubheadline: 'A planner for small teams.',
    publicStory: 'We built it for our own team first.',
    orderThreshold: 40,
    updatedBy: 'user:test',
  });

  const [reward] = await h.db
    .insert(campaignRewardPackages)
    .values({
      campaignId,
      sku: `PLAN-${label}`.slice(0, 24),
      title: 'Team plan',
      priceCents: 4_900n,
      contents: 'Five seats\nEarly access',
      fulfillmentCommitment: 'Access opens at launch.',
      delivery: 'March 2027',
      sortOrder: 0,
    })
    .returning({ id: campaignRewardPackages.id });

  await h.db.insert(campaignFaqs).values({
    campaignId,
    question: 'When does it launch?',
    answer: 'In March 2027.',
    sortOrder: 0,
  });

  await h.db.insert(campaignSocialProfiles).values({
    campaignId,
    url: `https://example.com/${label}-${randomUUID()}`,
    platform: 'x',
    handle: `founder-${label}`,
    createdBy: 'founder:test',
  });

  let minute = 0;
  /** One upload record, oldest first in the order written; `stored: false` leaves storage without its bytes. */
  const upload = async (
    purpose: Purpose,
    contentType: string,
    state: { approved?: boolean; removed?: boolean; stored?: boolean } = {},
  ): Promise<SeededFile> => {
    const bytes = Buffer.from(`${label}:${purpose}:${randomUUID()}`);
    const storageKey = `campaigns/${campaignId}/${purpose}/${randomUUID()}`;
    if (state.stored !== false) storage.put(storageKey, contentType, bytes);
    minute += 1;
    const [row] = await h.db
      .insert(campaignAssets)
      .values({
        campaignId,
        purpose,
        storageKey,
        storageBucket: storage.bucket,
        contentType,
        byteSize: BigInt(bytes.byteLength),
        checksumSha256: randomUUID().replace(/-/g, '').repeat(2),
        state: 'stored',
        verifiedAt: new Date(),
        ...(state.approved === false ? {} : { approvedAt: new Date(), approvedBy: 'founder:test' }),
        ...(state.removed ? { removedAt: new Date(), removedBy: 'founder:test' } : {}),
        createdBy: 'founder:test',
        createdAt: new Date(Date.now() - 3_600_000 + minute * 60_000),
      })
      .returning({ id: campaignAssets.id });
    return { id: row!.id, bytes, contentType };
  };

  return {
    campaignId,
    rewardId: reward!.id,
    olderLogo: await upload('logo', 'image/png'),
    visual: await upload('visual', 'image/jpeg'),
    unapprovedVisual: await upload('visual', 'image/png', { approved: false }),
    removedVisual: await upload('visual', 'image/png', { removed: true }),
    missingVisual: await upload('visual', 'image/png', { stored: false }),
    logo: await upload('logo', 'image/png'),
    recording: await upload('interview_audio', 'audio/mpeg'),
    replacedMomentShot: await upload('workflow_shot', 'image/png', { removed: true }),
    momentShot: await upload('workflow_shot', 'image/webp'),
  };
}

const NOT_FOUND = { error: 'not_found' };
const contentUrl = (campaignId: string) => `/api/campaign/${campaignId}/page-content`;

describe('GET /api/campaign/:id/page-content', () => {
  it('gives a live campaign’s saved page to anyone, with every file at its public address', async () => {
    const live = await seedCampaign('live', 'live');

    // No cookie: a backer has no session.
    const res = await request(h.app).get(contentUrl(live.campaignId));
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');

    const content = res.body.content;
    expect(content).toMatchObject({
      campaignId: live.campaignId,
      name: 'Campaign live',
      headline: 'Plan the week in one pass.',
      description: 'A planner for small teams.',
      story: 'We built it for our own team first.',
      founder: { name: 'Founder live', avatar: '/assets/avatars/avatar-04.webp' },
      orderThreshold: 40,
      backers: 0,
    });
    expect(content.faqs).toEqual([expect.objectContaining({ question: 'When does it launch?' })]);

    // It is the page every other surface shows: the one read, with the public addresses.
    const same = await readCampaignPageContent(h.db, live.campaignId, (assetId) =>
      publicPageFilePath(live.campaignId, assetId),
    );
    expect(content).toEqual(JSON.parse(JSON.stringify({ ...same, socials: [] })));

    const file = (id: string) => `/api/campaign/${live.campaignId}/page-files/${id}`;
    expect(content.logo.src).toBe(file(live.logo.id));
    expect(content.visuals.map((v: { src: string }) => v.src)).toEqual([
      file(live.visual.id),
      file(live.missingVisual.id),
    ]);
    expect(content.interview.audio).toMatchObject({ src: file(live.recording.id), contentType: 'audio/mpeg' });
    // The picture Admin put in "Keep the moment" is on the public page too, and it is not one of the cards.
    expect(content.workflowShot).toMatchObject({ id: live.momentShot.id, src: file(live.momentShot.id) });

    // The Founder's social profiles are not the page's, and are not handed out.
    expect(same!.socials).toHaveLength(1);
    expect(content.socials).toEqual([]);
  });

  it('names each plan by its reward package, as the public campaign does', async () => {
    const live = await seedCampaign('plans', 'live');
    const page = await request(h.app).get(contentUrl(live.campaignId));
    const campaign = await request(h.app).get(`/api/campaign/${live.campaignId}`);
    expect(page.body.content.plans.map((p: { id: string }) => p.id)).toEqual([live.rewardId]);
    // The checkout is opened for the reward whose id the pressed plan carries.
    expect(campaign.body.campaign.rewards).toEqual([
      expect.objectContaining({ id: live.rewardId, sku: 'PLAN-plans', title: 'Team plan' }),
    ]);
  });

  it('still gives the page of a campaign that has ended, as the public campaign does', async () => {
    const ended = await seedCampaign('ended', 'ended_no_charge');
    expect((await request(h.app).get(`/api/campaign/${ended.campaignId}`)).status).toBe(200);
    const res = await request(h.app).get(contentUrl(ended.campaignId));
    expect(res.status).toBe(200);
    expect(res.body.content.name).toBe('Campaign ended');
  });

  it('answers a campaign with no public page exactly as it answers an id that does not exist', async () => {
    const unknown = await request(h.app).get(contentUrl(randomUUID()));
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual(NOT_FOUND);

    for (const status of ['creator_prep', 'approved', 'refunded_no_creator']) {
      const hidden = await seedCampaign(`hidden-${status}`.slice(0, 20), status);
      // The public campaign endpoint does not serve it either: the two share one gate.
      expect((await request(h.app).get(`/api/campaign/${hidden.campaignId}`)).status).toBe(404);
      const res = await request(h.app).get(contentUrl(hidden.campaignId));
      expect(res.status).toBe(404);
      expect(res.body).toEqual(unknown.body);
      expect(res.headers['content-type']).toBe(unknown.headers['content-type']);
      expect(res.headers['cache-control']).toBe(unknown.headers['cache-control']);
    }

    for (const id of ['not-an-id', '------------------------------------', `${randomUUID()}x`]) {
      const res = await request(h.app).get(contentUrl(id));
      expect(res.status).toBe(404);
      expect(res.body).toEqual(unknown.body);
    }
  });
});

describe('GET /api/campaign/:id/page-files/:assetId', () => {
  let live: Seeded;
  let other: Seeded;
  let hidden: Seeded;
  const fileUrl = (campaignId: string, assetId: string) => `/api/campaign/${campaignId}/page-files/${assetId}`;

  beforeAll(async () => {
    live = await seedCampaign('files', 'live');
    other = await seedCampaign('files-other', 'live');
    hidden = await seedCampaign('files-hidden', 'creator_prep');
  });

  it('serves each file the page uses, with its stored type and nothing able to run', async () => {
    for (const used of [live.visual, live.logo, live.recording, live.momentShot]) {
      const res = await request(h.app).get(fileUrl(live.campaignId, used.id)).buffer(true).parse((response, done) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });
      expect(res.status).toBe(200);
      expect(Buffer.compare(res.body as Buffer, used.bytes)).toBe(0);
      expect(res.headers['content-type']).toContain(used.contentType);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
      expect(res.headers['cache-control']).toBe('public, max-age=3600');
      expect(res.headers['etag']).toMatch(/^"[0-9a-f]{64}"$/);
    }
  });

  it('tells a browser that already holds a file so, instead of sending it again', async () => {
    const first = await request(h.app).get(fileUrl(live.campaignId, live.logo.id));
    const again = await request(h.app)
      .get(fileUrl(live.campaignId, live.logo.id))
      .set('if-none-match', first.headers['etag'] as string);
    expect(again.status).toBe(304);
    expect(again.text ?? '').toBe('');
  });

  it('refuses every file the page does not use, as it refuses one that does not exist', async () => {
    const unknown = await request(h.app).get(fileUrl(live.campaignId, randomUUID()));
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual(NOT_FOUND);

    const refused: Array<[string, string]> = [
      ['an upload the Founder did not approve for the page', fileUrl(live.campaignId, live.unapprovedVisual.id)],
      ['a file removed from the campaign', fileUrl(live.campaignId, live.removedVisual.id)],
      ['a logo since replaced', fileUrl(live.campaignId, live.olderLogo.id)],
      ['a “Keep the moment” picture Admin has since replaced', fileUrl(live.campaignId, live.replacedMomentShot.id)],
      ['another campaign’s file, asked for through this one', fileUrl(live.campaignId, other.visual.id)],
      ['this campaign’s file, asked for through another', fileUrl(other.campaignId, live.visual.id)],
      ['a file whose bytes never reached storage', fileUrl(live.campaignId, live.missingVisual.id)],
      ['an id that is not one', fileUrl(live.campaignId, 'not-an-id')],
      ['a campaign id that is not one', fileUrl('not-an-id', live.visual.id)],
    ];
    for (const [what, url] of refused) {
      const res = await request(h.app).get(url);
      expect(res.status, what).toBe(404);
      expect(res.body, what).toEqual(unknown.body);
      expect(res.headers['cache-control'], what).toBe(unknown.headers['cache-control']);
      expect(res.headers['etag'], what).toBe(unknown.headers['etag']);
    }
  });

  it('serves nothing of a campaign with no public page, not even what its page would use', async () => {
    for (const file of [hidden.visual, hidden.logo, hidden.recording, hidden.momentShot, hidden.unapprovedVisual]) {
      const res = await request(h.app).get(fileUrl(hidden.campaignId, file.id));
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
    }
    // Nor through a campaign that is public.
    expect((await request(h.app).get(fileUrl(live.campaignId, hidden.visual.id))).status).toBe(404);
  });

  it('stops serving a file once it is removed from the campaign', async () => {
    const campaign = await seedCampaign('files-removed', 'live');
    expect((await request(h.app).get(fileUrl(campaign.campaignId, campaign.visual.id))).status).toBe(200);
    await h.pool.query(`UPDATE campaign_assets SET removed_at = now(), removed_by = 'admin:test' WHERE id = $1`, [
      campaign.visual.id,
    ]);
    expect((await request(h.app).get(fileUrl(campaign.campaignId, campaign.visual.id))).status).toBe(404);
  });
});
