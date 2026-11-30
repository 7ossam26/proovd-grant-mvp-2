/**
 * Reads everything a Founder supplied for their campaign page, for
 * `buildCampaignPageContent` (shared) to put into the page's shape.
 *
 * One read for every surface that shows the page — the Founder's own
 * "Your campaign page" step and homepage, and Admin's Campaign setup review —
 * so the two sides cannot disagree about what the Founder said. The caller
 * supplies how an upload is addressed, because the Founder and Admin reach the
 * same file through routes behind their own sessions.
 *
 * Only stored, not-removed uploads are read, oldest first: the mapping keeps
 * the ones the Founder approved for use on their campaign, gives each visual
 * its own card (with the text Admin wrote for it), and takes the latest logo.
 * The picture Admin put in "Keep the moment" (2026-11-20) is read the same way,
 * as its own field, and is never one of the cards.
 *
 * The page copy is Proovd's to write (2026-11-15): the headline, description
 * and story come only from what Admin writes. The Founder's problem, solution
 * and setup story are not read here, so they cannot reach the page.
 */

import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaigns } from '../db/schema/domain.js';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import {
  campaignAssets,
  campaignSocialProfiles,
  campaignVisualCards,
  campaignWorkspace,
} from '../db/schema/workspace.js';
import { campaignBuild, campaignFaqs, campaignRewardPackages } from '../db/schema/build.js';
import { readPreorderCounts } from '../live/counts.js';
import { CAMPAIGN_RUN_DAYS } from './logic.js';
import { stageForStatus, workflowStageIndex } from '../founders/panel/workflow.js';
import { readPageDesign } from '../founders/panel/page-design.js';

/**
 * Whether the Founder may see their campaign page (2026-11-16): the record is
 * past Application review — approved for payment — or anything after it.
 * Proovd writes the page's copy while it approves the Founder for payment, so
 * by the time the Founder pays and reaches the page it is written; there is no
 * separate "being written" wait. Before that there is nothing to show yet.
 * An exit status (suspended, killed…) has no stage, so it is not approved.
 *
 * DELIBERATELY CHANGED: until 2026-11-16 this waited for Ready to launch, and
 * the Founder saw a "we're writing your campaign page" screen in between.
 */
export function pageApproved(status: string | null | undefined): boolean {
  const stage = stageForStatus(status);
  return stage !== null && workflowStageIndex(stage) >= workflowStageIndex('fee');
}

/**
 * Whether Admin has accepted the campaign itself (2026-11-16) — "Approve
 * campaign" on Campaign setup, which puts the record at Ready to launch or
 * beyond. The Founder's page step waits for this, then moves them on to the
 * letter that follows it; it does not wait for the launch.
 */
export function campaignAccepted(status: string | null | undefined): boolean {
  const stage = stageForStatus(status);
  return stage !== null && workflowStageIndex(stage) >= workflowStageIndex('launch');
}

/* ── Restated from @proovd/shared (campaign/page-content.ts) ──────────────────
   The backend cannot import @proovd/shared at runtime (rootDir: src, and the
   production image ships only backend/dist), so the mapping is restated here
   and page-content.test.ts drift-tests it against the shared one. */

/* ── The shape the page renders ────────────────────────────────────────────── */

export interface CampaignPageVisual {
  id: string;
  /** Where the page loads the file from. Session-bound; never a public URL. */
  src: string;
  kind: 'image' | 'video';
  width: number | null;
  height: number | null;
  alt: string;
  /** The card's heading and line, as Admin wrote them. Null until written. */
  title: string | null;
  body: string | null;
}

export interface CampaignPagePlan {
  id: string;
  title: string;
  /** Whole cents, as a decimal string (the column is a bigint). */
  priceCents: string;
  afterLaunchPriceCents: string | null;
  /** How often it is charged: `month`, `year`, the Founder's own words, or null (no period said). */
  billingPeriod: string | null;
  /** One line per "What's included" perk. */
  features: string[];
  /** Who the plan is for, when the Founder wrote it. */
  description: string | null;
}

export interface CampaignPageFaq {
  id: string;
  question: string;
  answer: string;
}

export interface CampaignPageSocial {
  url: string;
  platform: string | null;
  handle: string | null;
}

/**
 * The page's design, as Admin sets it in the page editor (2026-11-16): the
 * brand, and the editor's per-element changes — text in the page's own
 * sections, text and background colours. Never the copy, which has its own
 * fields above. The Founder's page shows it under their own browser's edits.
 * Checked when read (`backend/src/founders/panel/page-design.ts`).
 */
export interface CampaignPageDesign {
  v: 1;
  brand: {
    /** The main colour, always `#RRGGBB` (a gradient primary's first stop). */
    color: string;
    mode: 'light' | 'dark';
    vibe: number;
    /** The palette: each `color` is `#RRGGBB` or a gradient, as in `CampaignPageContent.colors`. */
    colors: Array<{ color: string; role: string }>;
  } | null;
  items: Record<string, { text?: string[]; suppressBreaks?: boolean; color?: string; fill?: string }>;
  /**
   * The feature list's check marks (2026-11-16): box and icon colours (null
   * follows the brand) and the icon. Absent while they are the defaults.
   */
  checks?: { box: string | null; tick: string | null; icon: 'tick' | 'plus' | 'star' | 'arrow' | 'dot' };
  /** The lines the idea box types out, as Admin set them. Absent: the page's own examples. */
  ideas?: string[];
  /**
   * The reviews section (2026-11-16): shown only once Admin switches it on
   * with at least one review; its heading (null: the page's own) and reviews.
   */
  reviews?: { on: boolean; heading: string | null; items: Array<{ quote: string; name: string; label: string }> };
  /** The founder interview's transcript (2026-11-16). Its audio is `CampaignPageContent.interview`. */
  interview?: { transcript: string };
  /**
   * The update inbox as Admin writes it (2026-11-17): title, day (`YYYY-MM-DD`),
   * lead line and body, in order. Absent: the page's sample updates; empty: none.
   */
  updates?: { items: Array<{ title: string; date: string; lead: string; body: string }> };
  /**
   * What Admin set for the checkout form a backer fills in (2026-11-20): the
   * job its first question asks about, the alternatives the Founder named and
   * the kinds of people its last question offers. Not drawn on the page.
   */
  checkout?: { job: string | null; alternatives: string[]; segments: string[] };
}

export interface CampaignPageContent {
  campaignId: string;
  /** The campaign's name: the build title, else the business name. */
  name: string | null;
  /** The most recently uploaded logo the Founder approved for the page. */
  logo: { src: string; alt: string } | null;
  /**
   * Up to four swatches from the Founder's palette, in their order. Each is a
   * colour, `#RRGGBB`, or a gradient kept whole (2026-11-20):
   * `linear-gradient(<0–360>deg, #RRGGBB, #RRGGBB)`. See `pagePalette`.
   */
  colors: string[];
  headline: string | null;
  description: string | null;
  story: string | null;
  /** Every approved product visual, in upload order: one card each. */
  visuals: CampaignPageVisual[];
  /**
   * The picture Admin put in the page's "Keep the moment" section (2026-11-20):
   * the upload made for that place (`workflow_shot`), the latest one. Null while
   * Admin has set none, and the page then shows its default there — the
   * Founder's first product picture, else its own sample.
   */
  workflowShot: { id: string; src: string; alt: string; width: number | null; height: number | null } | null;
  founder: { name: string | null; avatar: string | null };
  plans: CampaignPagePlan[];
  faqs: CampaignPageFaq[];
  communityUrl: string | null;
  socials: CampaignPageSocial[];
  /**
   * The founder interview (2026-11-16): the recording Admin uploaded (the
   * latest), and its transcript. Each null until there is one; the page keeps
   * its "not added yet" player and transcript until then.
   */
  interview: { audio: { id: string; src: string; contentType: string } | null; transcript: string | null };
  orderThreshold: number | null;
  /**
   * §21's threshold measure: distinct Backers behind active pre-orders, the
   * same count the public page shows. 0 before launch; the page says "be the
   * first" rather than showing a number nobody produced (§30).
   */
  backers: number;
  /** The scheduled launch, else the open date proposed in the build. */
  opensAt: string | null;
  /**
   * When it closes: the anchored close once live (extensions included), else
   * `CAMPAIGN_RUN_DAYS` after a scheduled launch, else unknown.
   */
  closesAt: string | null;
  /** What Admin set in the page editor, or null before anything was. */
  design: CampaignPageDesign | null;
}

/* ── What the backend gathers ──────────────────────────────────────────────── */

export interface CampaignPageSourceAsset {
  id: string;
  purpose: 'visual' | 'logo' | 'interview_audio' | 'workflow_shot';
  contentType: string;
  width: number | null;
  height: number | null;
  /** The Founder's "Approved for use on my campaign" choice. */
  approved: boolean;
  /** The text Admin wrote for a visual's card (`campaign_visual_cards`). */
  cardTitle: string | null;
  cardBody: string | null;
}

export interface CampaignPageSources {
  campaignId: string;
  /** The invitation's product name: Admin's override first, then the prospect's. */
  productName: string | null;
  businessName: string | null;
  workspace: { brandColors: string | null } | null;
  /** Stored, not-removed uploads, oldest first. */
  assets: CampaignPageSourceAsset[];
  build: {
    title: string | null;
    founderDisplayName: string | null;
    heroHeadline: string | null;
    heroSubheadline: string | null;
    publicStory: string | null;
    communityUrl: string | null;
    orderThreshold: number | null;
    opensAt: Date | string | null;
  } | null;
  rewards: Array<{
    id: string;
    title: string;
    priceCents: string;
    afterLaunchPriceCents: string | null;
    billingPeriod: string | null;
    contents: string;
    fulfillmentCommitment: string;
  }>;
  faqs: CampaignPageFaq[];
  socials: CampaignPageSocial[];
  founder: { name: string | null; avatar: string | null } | null;
  /** Distinct Backers behind active pre-orders (§21). */
  backers: number;
  /**
   * The campaign's own anchors (2026-11-16): `campaign_live_at` once a launch
   * is scheduled, and `campaign_close_at` once it has launched or been extended.
   */
  schedule: { liveAt: Date | string | null; closeAt: Date | string | null } | null;
  /** The page editor's design, already checked by the reader. */
  design: CampaignPageDesign | null;
}

/* ── Helpers (exported so each can be tested on its own) ───────────────────── */

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const SWATCHES = /linear-gradient\([^)]*\)|#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
/** The Color step's gradient: an angle in whole degrees and two hex stops. */
const TWO_STOP_GRADIENT =
  /^linear-gradient\(\s*(\d{1,3})deg\s*,\s*#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\s*,\s*#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\s*\)$/i;

/** `RGB`, `RRGGBB` or `RRGGBBAA` as `#RRGGBB`: short form widened, alpha dropped. */
const sixDigitHex = (digits: string): string => {
  const full = digits.length === 3 ? digits.split('').map((c) => c + c).join('') : digits;
  return `#${full.slice(0, 6).toUpperCase()}`;
};

/**
 * The Founder's palette as the page is given it: each swatch whole.
 *
 * The Color step stores one swatch per line, each either a hex colour
 * (`#RGB`, `#RRGGBB` or `#RRGGBBAA`) or a two-stop
 * `linear-gradient(<angle>deg, <hex>, <hex>)`; older values and Admin edits
 * may list several on one line. Each comes out in the one form the page's
 * theme reads (`brand-theme.js`): `#RRGGBB`, or
 * `linear-gradient(<0–360>deg, #RRGGBB, #RRGGBB)`.
 *
 * A gradient stays one entry (2026-11-20). It used to be cut down to its
 * first stop, so the page never showed the gradient the Founder set. An alpha
 * channel is dropped, a gradient between two equal stops is that colour, and a
 * gradient written any other way (more stops, a direction in words, an angle
 * past 360) still gives its first stop, as before.
 */
export function pagePalette(raw: string | null | undefined, limit = 4): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const swatch of raw.match(SWATCHES) ?? []) {
    const gradient = swatch.match(TWO_STOP_GRADIENT);
    let value: string | null = null;
    if (gradient && Number(gradient[1]) <= 360) {
      const from = sixDigitHex(gradient[2]!);
      const to = sixDigitHex(gradient[3]!);
      value = from === to ? from : `linear-gradient(${Number(gradient[1])}deg, ${from}, ${to})`;
    } else {
      const first = swatch.match(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/i);
      if (first) value = sixDigitHex(first[1]!);
    }
    if (!value) continue;
    if (!out.includes(value)) out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * The Founder's palette as plain colours, for a reader that cannot paint a
 * gradient (the affiliate's pitch, `affiliates/matches.ts`): six-digit hex
 * only, so a gradient contributes its first stop and an alpha channel is
 * dropped. The campaign page itself takes `pagePalette`.
 */
export function paletteHexes(raw: string | null | undefined, limit = 4): string[] {
  if (!raw) return [];
  const out: string[] = [];
  const swatches = raw.match(/linear-gradient\([^)]*\)|#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi) ?? [];
  for (const swatch of swatches) {
    const match = swatch.match(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/i);
    if (!match) continue;
    let hex = match[1]!;
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    hex = `#${hex.slice(0, 6).toUpperCase()}`;
    if (!out.includes(hex)) out.push(hex);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * The page's saved design, with a gradient the Founder set put back where an
 * older save lost it (2026-11-20).
 *
 * Until that day the page was given a gradient as its first stop only, so a
 * brand saved in the page editor before it holds that stop as a plain colour,
 * and the gradient is nowhere in it. Such an entry is the gradient again: a
 * colour of the brand that is exactly the first stop of a gradient in the
 * Founder's palette. A brand that already holds a gradient was saved since,
 * with every swatch whole, and is left exactly as it is. The brand's main
 * colour stays the plain one it was.
 */
export function designWithGradients(design: CampaignPageDesign | null, palette: readonly string[]): CampaignPageDesign | null {
  const brand = design?.brand;
  const isGradient = (swatch: string) => swatch.startsWith('linear-gradient(');
  if (!design || !brand || brand.colors.some((entry) => isGradient(entry.color))) return design;
  const gradients = palette.filter(isGradient);
  if (gradients.length === 0) return design;
  const firstStop = (gradient: string) => gradient.match(/#[0-9a-f]{6}/i)?.[0].toUpperCase();
  let restored = false;
  const colors = brand.colors.map((entry) => {
    const whole = gradients.find((gradient) => firstStop(gradient) === entry.color.toUpperCase());
    if (!whole) return entry;
    restored = true;
    return { ...entry, color: whole };
  });
  return restored ? { ...design, brand: { ...brand, colors } } : design;
}

/**
 * A headline-length line from a longer answer: its first sentence, cut at a
 * word boundary if that sentence is still long.
 */
export function headlineFrom(value: string | null | undefined, max = 90): string | null {
  const whole = text(value);
  if (!whole) return null;
  const sentence = whole.split(/(?<=[.!?])\s+/)[0]!.trim();
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut.slice(0, max)).replace(/[,;:\s]+$/, '')}…`;
}

/**
 * The Founder's profile picture as an image source: one of Proovd's preset
 * avatars, or their own photo (stored as a data URL by the profile step).
 */
export function avatarSource(avatar: string | null | undefined): string | null {
  const value = avatar?.trim();
  if (!value) return null;
  const preset = value.match(/^preset:(\d{1,2})$/);
  if (preset) return `/assets/avatars/avatar-${preset[1]!.padStart(2, '0')}.webp`;
  if (/^data:image\/(png|jpe?g|webp);base64,/i.test(value)) return value;
  return null;
}

/** "What's included" is stored as one perk per line. */
export function planFeatures(contents: string | null | undefined): string[] {
  return (contents ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
}

const iso = (value: Date | string | null | undefined): string | null => {
  if (!value) return null;
  const at = value instanceof Date ? value : new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
};

/**
 * The page's two dates (2026-11-16). It opens at the scheduled launch — before
 * one is scheduled, at the open written for the page — and closes
 * CAMPAIGN_RUN_DAYS later, or at the close Admin extended a live campaign to.
 */
function campaignDates(sources: CampaignPageSources): { opensAt: string | null; closesAt: string | null } {
  const opensAt = iso(sources.schedule?.liveAt) ?? iso(sources.build?.opensAt);
  const closeAt = iso(sources.schedule?.closeAt);
  return {
    opensAt,
    closesAt:
      closeAt ?? (opensAt ? new Date(Date.parse(opensAt) + CAMPAIGN_RUN_DAYS * 86_400_000).toISOString() : null),
  };
}

/* ── The mapping ───────────────────────────────────────────────────────────── */

export function buildCampaignPageContent(
  sources: CampaignPageSources,
  assetUrl: (assetId: string) => string,
): CampaignPageContent {
  const build = sources.build;
  const name = text(build?.title) ?? text(sources.productName) ?? text(sources.businessName);
  const label = name ?? 'The product';

  const usable = sources.assets.filter((asset) => asset.approved);
  const logos = usable.filter((asset) => asset.purpose === 'logo');
  const latestLogo = logos[logos.length - 1] ?? null;
  const recordings = usable.filter((asset) => asset.purpose === 'interview_audio');
  const latestRecording = recordings[recordings.length - 1] ?? null;
  // Admin's own picture for "Keep the moment" (2026-11-20): an image, the latest one.
  const workflowShots = usable.filter((asset) => asset.purpose === 'workflow_shot' && asset.contentType.startsWith('image/'));
  const latestWorkflowShot = workflowShots[workflowShots.length - 1] ?? null;

  const visuals = usable
    .filter((asset) => asset.purpose === 'visual')
    .map((asset, index, all) => ({
      id: asset.id,
      src: assetUrl(asset.id),
      kind: asset.contentType.startsWith('video/') ? ('video' as const) : ('image' as const),
      width: asset.width,
      height: asset.height,
      alt: all.length > 1 ? `${label}, product visual ${index + 1} of ${all.length}` : `${label}, product visual`,
      title: text(asset.cardTitle),
      body: text(asset.cardBody),
    }));

  const plans = sources.rewards.map((reward) => {
    const features = planFeatures(reward.contents);
    const commitment = text(reward.fulfillmentCommitment);
    return {
      id: reward.id,
      title: reward.title.trim() || 'Plan',
      priceCents: reward.priceCents,
      afterLaunchPriceCents: reward.afterLaunchPriceCents,
      billingPeriod: reward.billingPeriod,
      features,
      // The rewards step falls back to the perks when no summary is written, so
      // a description equal to the perks is not a description.
      description: commitment && commitment !== features.join('\n') ? commitment : null,
    };
  });

  const colors = pagePalette(sources.workspace?.brandColors);

  return {
    campaignId: sources.campaignId,
    name,
    logo: latestLogo ? { src: assetUrl(latestLogo.id), alt: `${label} logo` } : null,
    colors,
    headline: text(build?.heroHeadline),
    description: text(build?.heroSubheadline),
    story: text(build?.publicStory),
    visuals,
    workflowShot: latestWorkflowShot
      ? {
          id: latestWorkflowShot.id,
          src: assetUrl(latestWorkflowShot.id),
          alt: `${label}, product shot`,
          width: latestWorkflowShot.width,
          height: latestWorkflowShot.height,
        }
      : null,
    founder: {
      name: text(build?.founderDisplayName) ?? text(sources.founder?.name),
      avatar: avatarSource(sources.founder?.avatar),
    },
    plans,
    faqs: sources.faqs
      .map((faq) => ({ id: faq.id, question: faq.question.trim(), answer: faq.answer.trim() }))
      .filter((faq) => faq.question && faq.answer),
    communityUrl: text(build?.communityUrl),
    interview: {
      audio: latestRecording ? { id: latestRecording.id, src: assetUrl(latestRecording.id), contentType: latestRecording.contentType } : null,
      transcript: text(sources.design?.interview?.transcript),
    },
    socials: sources.socials.filter((social) => text(social.url)),
    orderThreshold: build?.orderThreshold ?? null,
    backers: Number.isFinite(sources.backers) && sources.backers > 0 ? Math.trunc(sources.backers) : 0,
    ...campaignDates(sources),
    design: designWithGradients(sources.design ?? null, colors),
  };
}

/* ── The read ──────────────────────────────────────────────────────────────── */

export async function readCampaignPageSources(
  db: Database,
  campaignId: string,
): Promise<CampaignPageSources | null> {
  const [campaign] = await db
    .select({ id: campaigns.id, liveAt: campaigns.campaignLiveAt, closeAt: campaigns.campaignCloseAt })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign) return null;

  const [business, workspace, assets, build, rewards, faqs, socials, founder, counts] =
    await Promise.all([
      db
        .select({
          name: founderProspects.businessName,
          product: founderProspects.productName,
          productOverride: campaignDrafts.overrideProduct,
        })
        .from(campaignDrafts)
        .innerJoin(founderProspects, eq(founderProspects.id, campaignDrafts.prospectId))
        .where(eq(campaignDrafts.campaignId, campaignId))
        .limit(1),
      db
        .select({ brandColors: campaignWorkspace.brandColors })
        .from(campaignWorkspace)
        .where(eq(campaignWorkspace.campaignId, campaignId))
        .limit(1),
      db
        .select({
          id: campaignAssets.id,
          purpose: campaignAssets.purpose,
          contentType: campaignAssets.contentType,
          width: campaignAssets.width,
          height: campaignAssets.height,
          approvedAt: campaignAssets.approvedAt,
          cardTitle: campaignVisualCards.title,
          cardBody: campaignVisualCards.body,
        })
        .from(campaignAssets)
        .leftJoin(campaignVisualCards, eq(campaignVisualCards.assetId, campaignAssets.id))
        .where(
          and(
            eq(campaignAssets.campaignId, campaignId),
            eq(campaignAssets.state, 'stored'),
            isNull(campaignAssets.removedAt),
            inArray(campaignAssets.purpose, ['visual', 'logo', 'interview_audio', 'workflow_shot']),
          ),
        )
        .orderBy(asc(campaignAssets.createdAt)),
      db
        .select({
          title: campaignBuild.title,
          founderDisplayName: campaignBuild.founderDisplayName,
          heroHeadline: campaignBuild.heroHeadline,
          heroSubheadline: campaignBuild.heroSubheadline,
          publicStory: campaignBuild.publicStory,
          communityUrl: campaignBuild.communityUrl,
          orderThreshold: campaignBuild.orderThreshold,
          opensAt: campaignBuild.opensAt,
          pageDesign: campaignBuild.pageDesign,
        })
        .from(campaignBuild)
        .where(eq(campaignBuild.campaignId, campaignId))
        .limit(1),
      db
        .select({
          id: campaignRewardPackages.id,
          title: campaignRewardPackages.title,
          priceCents: campaignRewardPackages.priceCents,
          afterLaunchPriceCents: campaignRewardPackages.afterLaunchPriceCents,
          billingPeriod: campaignRewardPackages.billingPeriod,
          contents: campaignRewardPackages.contents,
          fulfillmentCommitment: campaignRewardPackages.fulfillmentCommitment,
        })
        .from(campaignRewardPackages)
        .where(eq(campaignRewardPackages.campaignId, campaignId))
        .orderBy(asc(campaignRewardPackages.sortOrder)),
      db
        .select({ id: campaignFaqs.id, question: campaignFaqs.question, answer: campaignFaqs.answer })
        .from(campaignFaqs)
        .where(eq(campaignFaqs.campaignId, campaignId))
        .orderBy(asc(campaignFaqs.sortOrder)),
      db
        .select({
          url: campaignSocialProfiles.url,
          platform: campaignSocialProfiles.platform,
          handle: campaignSocialProfiles.handle,
        })
        .from(campaignSocialProfiles)
        .where(
          and(
            eq(campaignSocialProfiles.campaignId, campaignId),
            isNull(campaignSocialProfiles.removedAt),
          ),
        ),
      db
        .select({
          preferredName: founderClaimProfiles.preferredName,
          legalName: founderClaimProfiles.legalName,
          avatar: founderClaimProfiles.avatar,
        })
        .from(founderClaimProfiles)
        .where(eq(founderClaimProfiles.campaignId, campaignId))
        .limit(1),
      // The public page's own reader, so the two pages never count differently.
      readPreorderCounts(db, campaignId),
    ]);

  const person = founder[0];
  return {
    campaignId,
    productName: text(business[0]?.productOverride) ?? text(business[0]?.product),
    businessName: business[0]?.name ?? null,
    workspace: workspace[0] ?? null,
    assets: assets.map((asset) => ({
      id: asset.id,
      purpose: asset.purpose,
      contentType: asset.contentType,
      width: asset.width,
      height: asset.height,
      approved: asset.approvedAt !== null,
      cardTitle: asset.cardTitle,
      cardBody: asset.cardBody,
    })),
    build: build[0] ?? null,
    rewards: rewards.map((reward) => ({
      id: reward.id,
      title: reward.title,
      priceCents: reward.priceCents.toString(),
      afterLaunchPriceCents: reward.afterLaunchPriceCents?.toString() ?? null,
      billingPeriod: reward.billingPeriod ?? null,
      contents: reward.contents,
      fulfillmentCommitment: reward.fulfillmentCommitment,
    })),
    faqs,
    socials,
    founder: person
      ? {
          name: person.preferredName?.trim() || person.legalName?.trim() || null,
          avatar: person.avatar,
        }
      : null,
    backers: counts.uniqueActiveBackers,
    schedule: { liveAt: campaign.liveAt, closeAt: campaign.closeAt },
    design: readPageDesign(build[0]?.pageDesign ?? null),
  };
}

export async function readCampaignPageContent(
  db: Database,
  campaignId: string,
  assetUrl: (assetId: string) => string,
): Promise<CampaignPageContent | null> {
  const sources = await readCampaignPageSources(db, campaignId);
  return sources ? buildCampaignPageContent(sources, assetUrl) : null;
}
