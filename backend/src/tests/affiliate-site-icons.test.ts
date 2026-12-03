/**
 * An affiliate's link icons, kept with them (2026-12-03, migration 0124; the owner: "I want it to get pulled once when
 * the admin loads and adds this affiliate and for it to be saved with the affiliate"). Fetched once, when Admin adds
 * them or saves what they show, or the first time a Founder sees one added before; never again; and sent with the
 * Founder's matches, so the page draws them without asking any site.
 */
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, type AdminSession } from './admin-session.js';
import { siteIconsOf, smallIcon, wantsSiteIcon } from '../affiliates/site-icons-kept.js';
import type { WebGet } from '../affiliates/public-web.js';

let png: Buffer;
/** Every address the server read, through the stand-in for the sites. */
const fetched: string[] = [];
/** Each site: a page that names its icon, and the icon. */
const web: WebGet = async (url) => {
  fetched.push(url);
  const { pathname } = new URL(url);
  if (pathname.endsWith('.png') || pathname === '/favicon.ico') return { url, type: 'image/png', bytes: png };
  return { url, type: 'text/html', bytes: Buffer.from('<html><head><link rel="icon" href="/brand.png"></head><body></body></html>') };
};

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  png = await sharp({ create: { width: 180, height: 180, channels: 4, background: '#41ed98' } }).png().toBuffer();
  h = await startHarness({ siteIconWeb: web }, 'affiliate-site-icons');
  admin = await createAdmin(h, 'affiliate-site-icons');
  await seedAdminReauthWindow(h.db, 3600);
});

afterAll(async () => {
  await h.stop();
});

/** A Founder who has submitted their application: the campaign is at Application review. */
async function founderCampaign(): Promise<{ campaignId: string; founderCookie: string }> {
  const before = h.sentEmails.messages.length;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email: `icons-founder-${randomUUID()}@example.com`,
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
    .send({ selectedType: 'pre_build', problem: 'Streamers spend hours scrubbing old VODs.', solution: 'Clipline finds the best moments and cuts clips.', competition: 'Editing by hand.' })
    .expect(200);
  const submitted = await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201);
  return { campaignId: created.body.campaignId as string, founderCookie: cookiesOf(submitted) };
}

const keptOn = async (prospectId: string) => {
  const [row] = await h.db.select({ siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects).where(eq(affiliateProspects.id, prospectId));
  return siteIconsOf(row?.siteIcons);
};

/** What is kept once it has as many links as expected; the keeping runs after the answer. */
async function keptWhen(prospectId: string, links: number) {
  for (let i = 0; i < 60; i++) {
    const kept = await keptOn(prospectId);
    if (Object.keys(kept).length >= links) return kept;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The icons were not kept.');
}

describe('which links keep an icon, and in what form', () => {
  it('keeps one for a site, a course or a community, and none for a platform drawn with its own mark', () => {
    expect(wantsSiteIcon('https://learn.example.com/budgeting')).toBe(true);
    expect(wantsSiteIcon('https://discord.gg/clip')).toBe(true);
    expect(wantsSiteIcon('https://www.youtube.com/@maya')).toBe(false);
    expect(wantsSiteIcon('https://www.instagram.com/maya/')).toBe(false);
    expect(wantsSiteIcon('https://www.tiktok.com/@maya')).toBe(false);
    expect(wantsSiteIcon('learn.example.com')).toBe(false);
    expect(wantsSiteIcon(null)).toBe(false);
  });

  it('makes a picture a small WebP, keeps a small SVG as it is, and keeps nothing too big to make smaller', async () => {
    const small = await smallIcon(`data:image/png;base64,${png.toString('base64')}`);
    expect(small).toMatch(/^data:image\/webp;base64,/);
    expect((await sharp(Buffer.from(small!.split(',')[1]!, 'base64')).metadata()).width).toBe(96);
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}`;
    expect(await smallIcon(svg)).toBe(svg);
    expect(await smallIcon(`data:image/svg+xml;base64,${'A'.repeat(30_000)}`)).toBeNull();
    expect(await smallIcon('https://example.com/icon.png')).toBeNull();
    expect(await smallIcon(null)).toBeNull();
  });

  it('reads back only icons and nulls', () => {
    expect(siteIconsOf({ 'https://a.example': 'data:image/png;base64,AA', 'https://b.example': null, 'https://c.example': 'javascript:1', 'https://d.example': 4 }))
      .toEqual({ 'https://a.example': 'data:image/png;base64,AA', 'https://b.example': null });
    expect(siteIconsOf(null)).toEqual({});
    expect(siteIconsOf([1])).toEqual({});
  });
});

describe('keeping them with the affiliate', () => {
  it('fetches each link once from Admin’s saves, and gives the Founder the kept icons without fetching again', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const made = await request(h.app)
      .post('/api/admin/creators')
      .set('cookie', admin.cookie)
      .send({ legalName: 'Lee Ledger', publicHandle: 'ledger', email: `ledger-${randomUUID()}@example.com`, platform: 'newsletter', channelReference: 'https://ledger.example.com/' })
      .expect(201);
    const prospectId = made.body.prospectId as string;
    const channels = [{ url: 'https://learn.example.com/budgeting', kind: 'course' }, { url: 'https://www.youtube.com/@ledger' }];
    await request(h.app).put(`/api/admin/creators/${prospectId}/showcase`).set('cookie', admin.cookie).send({ channels }).expect(200);

    // Their newsletter's own site and their course: each kept small. YouTube draws its own mark and is never read.
    const kept = await keptWhen(prospectId, 2);
    expect(Object.keys(kept).sort()).toEqual(['https://learn.example.com/budgeting', 'https://ledger.example.com/']);
    for (const icon of Object.values(kept)) expect(icon).toMatch(/^data:image\/webp;base64,/);
    expect(fetched.some((url) => url.includes('youtube.com'))).toBe(false);

    // Saved again, nothing is read again.
    const reads = fetched.length;
    await request(h.app).put(`/api/admin/creators/${prospectId}/showcase`).set('cookie', admin.cookie).send({ channels }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fetched.length).toBe(reads);

    // The Founder's match carries them, and asking for it reads no site.
    await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).send({ prospectId, percent: 35 }).expect(201);
    const theirs = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(theirs.body.matches[0].siteIcons).toEqual(kept);
    expect(fetched.length).toBe(reads);
  });

  it('keeps the icons of an affiliate added before, the first time a Founder sees them, and only then', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const made = await request(h.app)
      .post('/api/admin/creators')
      .set('cookie', admin.cookie)
      .send({ legalName: 'Old Timer', publicHandle: 'old-timer', email: `old-${randomUUID()}@example.com`, platform: 'course', channelReference: 'https://older.example.com/course' })
      .expect(201);
    const prospectId = made.body.prospectId as string;
    await keptWhen(prospectId, 1);
    // As an affiliate added before icons were kept.
    await h.db.update(affiliateProspects).set({ siteIcons: null }).where(eq(affiliateProspects.id, prospectId));
    await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).send({ prospectId, percent: 35 }).expect(201);

    const first = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(first.body.matches[0].siteIcons).toEqual({});
    const kept = await keptWhen(prospectId, 1);
    const next = await request(h.app).get(`/api/founder/campaigns/${campaignId}/matches`).set('cookie', founderCookie).expect(200);
    expect(next.body.matches[0].siteIcons).toEqual(kept);
    expect(Object.keys(kept)).toEqual(['https://older.example.com/course']);
  });
});
