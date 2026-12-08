/**
 * A community post's own icon, kept with the post (2026-12-03, migration 0125; the owner: "if it is no recognized
 * community this should have the favicon from the community link or the affiliate also it should be black, make sure
 * the algorithm can recognize if its reddit or facebook or twitch or kick and use their logos and their colors").
 *
 * Discord, Reddit, Facebook, Twitch and Kick are drawn in their own logo and never read. Any other community's post
 * keeps the favicon of its link, or else the icon kept with its affiliate, once, in the background; the Founder's
 * posts carry it, and listing them asks no site.
 */
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { campaignAffiliateAssociations } from '../db/schema/domain.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD, type AdminSession } from './admin-session.js';
import { isCommunityPost, knownCommunityOf, postIconFor, postIconOf, wantsPostIcon } from '../affiliates/post-icons-kept.js';
import { siteIconsOf } from '../affiliates/site-icons-kept.js';
import type { WebGet } from '../affiliates/public-web.js';

let png: Buffer;
/** club.example.com's own icon, a colour of its own, to tell it from the one kept with the affiliate. */
let clubPng: Buffer;
/** Every address the server read, through the stand-in for the sites. */
const fetched: string[] = [];
/** Each site names its icon and serves it; quiet.example.com answers nothing. */
const web: WebGet = async (url) => {
  fetched.push(url);
  const { hostname, pathname } = new URL(url);
  if (hostname === 'quiet.example.com') throw new Error('No answer.');
  if (hostname === 'club.example.com' && (pathname.endsWith('.png') || pathname === '/favicon.ico')) return { url, type: 'image/png', bytes: clubPng };
  if (pathname.endsWith('.png') || pathname === '/favicon.ico') return { url, type: 'image/png', bytes: png };
  return { url, type: 'text/html', bytes: Buffer.from('<html><head><link rel="icon" href="/brand.png"></head><body></body></html>') };
};

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  png = await sharp({ create: { width: 180, height: 180, channels: 4, background: '#41ed98' } }).png().toBuffer();
  clubPng = await sharp({ create: { width: 180, height: 180, channels: 4, background: '#5966f2' } }).png().toBuffer();
  h = await startHarness({ siteIconWeb: web }, 'affiliate-post-icons');
  admin = await createAdmin(h, 'affiliate-post-icons');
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
      email: `post-icons-founder-${randomUUID()}@example.com`,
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

/**
 * An affiliate with a newsletter of their own (its icon kept with them), matched to the Founder, both sides
 * accepted. Returns the match, for Admin to hand posts in on.
 */
async function acceptedMatch(campaignId: string, founderCookie: string, platform = 'newsletter', channelReference = 'https://ledger.example.com/'): Promise<string> {
  const email = `post-icons-${randomUUID()}@example.com`;
  const made = await request(h.app)
    .post('/api/admin/creators')
    .set('cookie', admin.cookie)
    .send({ legalName: 'Lee Ledger', publicHandle: `ledger-${randomUUID().slice(0, 8)}`, email, platform, channelReference, audienceSize: '12K readers', audienceNiche: 'Student finance', bio: 'A weekly letter about money for students.' })
    .expect(201);
  const prospectId = made.body.prospectId as string;
  // Their newsletter's icon, kept with them in the background when Admin adds them.
  for (let i = 0; i < 80 && Object.keys(siteIconsOf((await h.db.select({ siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects).where(eq(affiliateProspects.id, prospectId)))[0]?.siteIcons)).length === 0; i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const set = await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).send({ prospectId, percent: 35 }).expect(201);
  const id = set.body.matches[0].associationId as string;
  const link = await request(h.app).post(`/api/admin/creators/${prospectId}/invitation-link`).set('cookie', admin.cookie).send({}).expect(201);
  const token = String(link.body.url).split('/').pop()!;
  await request(h.app).get(`/api/affiliate-invitation/${token}`).expect(200);
  await request(h.app).post(`/api/affiliate-invitation/${token}/account`).send({ password: TEST_PASSWORD }).expect(201);
  const affiliateCookie = await signInPlain(h, email);
  await request(h.app).post(`/api/creator/matches/${id}/decision`).set('cookie', affiliateCookie).send({ decision: 'accept' }).expect(200);
  await request(h.app).post(`/api/founder/campaigns/${campaignId}/matches/${id}/decision`).set('cookie', founderCookie).send({ decision: 'accept' }).expect(200);
  return id;
}

const keptOn = async (postId: string) =>
  (await h.db.select({ siteIcon: creatorPostSubmissions.siteIcon }).from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, postId)))[0]?.siteIcon ?? null;

/** What is kept once it has been looked for; the keeping runs after the answer. */
async function keptWhen(postId: string): Promise<string> {
  for (let i = 0; i < 80; i++) {
    const kept = await keptOn(postId);
    if (kept !== null) return kept;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('The post’s icon was not looked for.');
}

describe('which community posts keep an icon', () => {
  it('knows Discord, Reddit, Facebook, Twitch and Kick by their address, and no other', () => {
    expect(knownCommunityOf('https://discord.gg/clip')).toBe('discord');
    expect(knownCommunityOf('https://discord.com/channels/1/2')).toBe('discord');
    expect(knownCommunityOf('https://www.reddit.com/r/povertyfinance/comments/abc')).toBe('reddit');
    expect(knownCommunityOf('https://old.reddit.com/r/x')).toBe('reddit');
    expect(knownCommunityOf('https://redd.it/abc')).toBe('reddit');
    expect(knownCommunityOf('https://www.facebook.com/groups/clipline')).toBe('facebook');
    expect(knownCommunityOf('https://m.facebook.com/groups/clipline')).toBe('facebook');
    expect(knownCommunityOf('https://fb.me/clipline')).toBe('facebook');
    expect(knownCommunityOf('https://www.twitch.tv/maya')).toBe('twitch');
    expect(knownCommunityOf('https://kick.com/maya')).toBe('kick');
    expect(knownCommunityOf('reddit.com/r/x')).toBe('reddit');
    expect(knownCommunityOf('https://club.example.com/posts/1')).toBeNull();
    expect(knownCommunityOf('https://notreddit.com/r/x')).toBeNull();
    expect(knownCommunityOf('https://kick.com.example.net/maya')).toBeNull();
    expect(knownCommunityOf('not a link')).toBeNull();
  });

  it('wants one only for a community’s post on a community no card knows', () => {
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: 'community' })).toBe(true);
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: 'community_owner' })).toBe(true);
    expect(wantsPostIcon({ url: 'https://www.reddit.com/r/x/comments/1', channel: 'community' })).toBe(false);
    expect(wantsPostIcon({ url: 'https://kick.com/maya', channel: 'community' })).toBe(false);
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: 'tiktok' })).toBe(false);
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: null })).toBe(false);
    // Where it did not say, a community host's post is a community's message, as the dashboard draws it.
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: null }, 'community_owner')).toBe(true);
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: 'other' }, 'community_owner')).toBe(true);
    expect(wantsPostIcon({ url: 'https://club.example.com/posts/1', channel: 'tiktok' }, 'community_owner')).toBe(false);
    // A file handed in has no site of its own to ask.
    expect(wantsPostIcon({ url: `/api/post-media/${randomUUID()}/${'a'.repeat(64)}.png`, channel: 'community' })).toBe(false);
    expect(isCommunityPost({ channel: null }, 'community_owner')).toBe(true);
    expect(isCommunityPost({ channel: null }, 'newsletter_blog_operator')).toBe(false);
  });

  it('draws a post by its own favicon, else the one kept with its affiliate that stands for its community', () => {
    const own = 'data:image/webp;base64,OWN';
    const site = 'data:image/webp;base64,SITE';
    const main = 'data:image/webp;base64,MAIN';
    const theirs = { kind: 'community_owner', link: 'https://firstmovers.ai/labs/', siteIcons: { 'https://learn.example.com/course': site, 'https://firstmovers.ai/labs/': main, 'https://club.example.com/': 'data:image/webp;base64,CLUB' } };
    const file = `/api/post-media/${randomUUID()}/${'a'.repeat(64)}.png`;
    // Its own, where its link gave one.
    expect(postIconFor({ url: 'https://club.example.com/posts/1', channel: 'community', siteIcon: own }, theirs)).toBe(own);
    // None of its own: theirs for the same site, else their main link's.
    expect(postIconFor({ url: 'https://club.example.com/posts/1', channel: 'community', siteIcon: '' }, theirs)).toBe('data:image/webp;base64,CLUB');
    expect(postIconFor({ url: file, channel: null, siteIcon: '' }, theirs)).toBe(main);
    expect(postIconFor({ url: file, channel: 'community', siteIcon: null }, theirs)).toBe(main);
    // Not looked for yet, theirs stands in meanwhile.
    expect(postIconFor({ url: 'https://elsewhere.example.com/', channel: 'community', siteIcon: null }, theirs)).toBe(main);
    // Their main link with no icon kept: a site of their own's.
    expect(postIconFor({ url: file, channel: 'community', siteIcon: '' }, { ...theirs, siteIcons: { 'https://www.youtube.com/@x': null, 'https://learn.example.com/course': site } })).toBe(site);
    // Nothing kept: none, and the card draws its speech bubble.
    expect(postIconFor({ url: file, channel: 'community', siteIcon: '' }, { ...theirs, siteIcons: null })).toBeNull();
    // A community a card knows draws its own logo; a post that is not a community's message has no icon.
    expect(postIconFor({ url: 'https://www.reddit.com/r/x/comments/1', channel: 'community', siteIcon: null }, theirs)).toBeNull();
    expect(postIconFor({ url: file, channel: 'tiktok', siteIcon: null }, theirs)).toBeNull();
    expect(postIconFor({ url: file, channel: null, siteIcon: null }, { ...theirs, kind: 'newsletter_blog_operator' })).toBeNull();
  });

  it('reads back only a picture', () => {
    expect(postIconOf('data:image/webp;base64,AA')).toBe('data:image/webp;base64,AA');
    expect(postIconOf('')).toBeNull();
    expect(postIconOf('javascript:1')).toBeNull();
    expect(postIconOf(null)).toBeNull();
  });
});

describe('keeping it with the post', () => {
  it('keeps the link’s own favicon once, carries it to the Founder, and never reads a known community', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const id = await acceptedMatch(campaignId, founderCookie);
    const handIn = (body: Record<string, unknown>) =>
      request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', admin.cookie).send(body).expect(201);

    // A club of its own: its favicon, made small.
    const club = (await handIn({ url: 'https://club.example.com/posts/1', channel: 'community' })).body.post.id as string;
    const kept = await keptWhen(club);
    expect(kept).toMatch(/^data:image\/webp;base64,/);
    expect(fetched.some((url) => url.startsWith('https://club.example.com/'))).toBe(true);

    // Reddit's own logo draws it: nothing is read and nothing kept.
    const reddit = (await handIn({ url: 'https://www.reddit.com/r/clipline/comments/abc', channel: 'community' })).body.post.id as string;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await keptOn(reddit)).toBeNull();
    expect(fetched.some((url) => url.includes('reddit.com'))).toBe(false);

    // Accepted, the Founder's posts carry the club's icon and not Reddit's; listing them reads no site.
    for (const postId of [club, reddit]) {
      await request(h.app).post(`/api/admin/post-submissions/${postId}/decide`).set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    }
    const reads = fetched.length;
    const seen = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    const bySubmission = new Map((seen.body.posts as { submissionId: string; siteIcon?: string }[]).map((post) => [post.submissionId, post]));
    expect(bySubmission.get(club)?.siteIcon).toBe(kept);
    expect(bySubmission.get(reddit)).not.toHaveProperty('siteIcon');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fetched.length).toBe(reads);
  });

  it('draws one whose site gives none by the icon kept with the affiliate, read each time it is listed (2026-12-04)', async () => {
    // The owner: "it still shows the chat bubble not the affiliates' website favicon".
    const { campaignId, founderCookie } = await founderCampaign();
    const id = await acceptedMatch(campaignId, founderCookie, 'community', 'https://hall.example.com/labs/');
    const theirIcon = async () => {
      const [row] = await h.db.select({ siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects)
        .innerJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.prospectId, affiliateProspects.id))
        .where(eq(campaignAffiliateAssociations.id, id));
      return siteIconsOf(row?.siteIcons)['https://hall.example.com/labs/'];
    };
    // Where it went up said nothing (a community host's post is still a community's message), and its site answers nothing.
    const quiet = (await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', admin.cookie)
      .send({ url: 'https://quiet.example.com/board/7', channel: 'other' }).expect(201)).body.post.id as string;
    // Looked for: nothing of its own is kept, and nothing of theirs is copied onto it.
    expect(await keptWhen(quiet)).toBe('');
    const icon = await theirIcon();
    expect(icon).toMatch(/^data:image\/webp;base64,/);
    const listed = await request(h.app).get(`/api/admin/campaigns/${campaignId}/matches`).set('cookie', admin.cookie).expect(200);
    expect(listed.body.matches[0].posts[0]).toMatchObject({ id: quiet, siteIcon: icon });
    await request(h.app).post(`/api/admin/post-submissions/${quiet}/decide`).set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    const seen = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(seen.body.posts[0]).toMatchObject({ submissionId: quiet, siteIcon: icon });
  });

  it('looks for one handed in before icons were kept the first time it is listed', async () => {
    const { campaignId, founderCookie } = await founderCampaign();
    const id = await acceptedMatch(campaignId, founderCookie);
    const club = (await request(h.app).post(`/api/admin/campaigns/${campaignId}/matches/${id}/posts`).set('cookie', admin.cookie)
      .send({ url: 'https://club.example.com/posts/2', channel: 'community' }).expect(201)).body.post.id as string;
    await keptWhen(club);
    // As a post handed in before this.
    await h.db.update(creatorPostSubmissions).set({ siteIcon: null }).where(eq(creatorPostSubmissions.id, club));
    await request(h.app).post(`/api/admin/post-submissions/${club}/decide`).set('cookie', admin.cookie).send({ outcome: 'accept' }).expect(200);
    // Until its own is kept, the one kept with its affiliate stands in.
    const [affiliate] = await h.db.select({ siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects)
      .innerJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.prospectId, affiliateProspects.id))
      .where(eq(campaignAffiliateAssociations.id, id));
    const theirs = siteIconsOf(affiliate?.siteIcons)['https://ledger.example.com/'];
    const first = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(first.body.posts[0].siteIcon).toBe(theirs);
    const kept = await keptWhen(club);
    expect(kept).not.toBe(theirs);
    const next = await request(h.app).get(`/api/founder/campaigns/${campaignId}/home/posts`).set('cookie', founderCookie).expect(200);
    expect(next.body.posts[0].siteIcon).toBe(kept);
  });
});
