/**
 * The Admin client for affiliates and matches (2026-11-16).
 *
 * One typed call per Admin route in `backend/src/routes/matches.ts`. The fetch
 * helper is the panel's own, so a refusal arrives in the server's words.
 *
 * A match is an affiliate set for one Founder's campaign at a percentage. The
 * Founder and the affiliate each accept or pass in their own flow; Admin sets,
 * changes and removes matches and never answers for either side.
 */

import { AFFILIATE_SUBTYPE_DEFINITIONS, CREATOR_CHANNEL_TILES } from '@proovd/shared';
import { call } from '../api.js';

const enc = encodeURIComponent;

export type MatchDecision = 'accept' | 'pass';
export type MatchState = 'waiting' | 'matched' | 'passed' | 'ended';

/** A post an affiliate handed in for one Founder, and where Proovd's check of it stands (§17). */
export interface MatchPost {
  id: string;
  url: string;
  /** `tiktok`, `instagram`, `youtube` or `other`, as the affiliate said; null when they did not. */
  channel: string | null;
  submittedAt: string;
  /** `submitted`, `passed`, `correction_needed` or `rejected`. */
  status: string;
}

/** One affiliate set for a Founder's campaign. */
export interface AdminMatch {
  associationId: string;
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  /** Their share of each sale through their link: `35`, `12.5`. */
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  hasAccount: boolean;
  addedAt: string;
  /** Their profile picture, a small data URL, or null. */
  photo: string | null;
  /** What they handed in for this Founder, newest first. */
  posts: MatchPost[];
}

/** An affiliate on Proovd's list who is not set for this Founder yet. */
export interface PoolAffiliate {
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  hasAccount: boolean;
}

export interface CampaignMatches {
  matches: AdminMatch[];
  pool: PoolAffiliate[];
}

export const fetchCampaignMatches = (campaignId: string): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches`);

/** Sets an affiliate for this Founder, or changes the percentage of one already set. */
export const setCampaignMatch = (
  campaignId: string,
  prospectId: string,
  percent: number,
): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches`, {
    method: 'POST',
    body: JSON.stringify({ prospectId, percent }),
  });

export const removeCampaignMatch = (
  campaignId: string,
  associationId: string,
): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches/${enc(associationId)}`, {
    method: 'DELETE',
  });

/* ── The Affiliates tab ───────────────────────────────────────────────────── */

/** One row of the Affiliates list. */
export interface AffiliateListRow {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  hasAccount: boolean;
  /** How many Founders they are set for now. */
  founders: number;
  /** How many of those both sides have accepted. */
  partnerships: number;
  /** How many posts they handed in, for every Founder together. */
  posts: number;
  addedAt: string;
  photo: string | null;
}

export const listAffiliates = (): Promise<{ affiliates: AffiliateListRow[] }> =>
  call('/api/admin/affiliate-directory');

export interface AffiliateCampaign {
  associationId: string;
  campaignId: string;
  campaignName: string;
  founderName: string | null;
  founderProspectId: string | null;
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  addedAt: string;
  posts: MatchPost[];
}

/** One affiliate: who they are, every Founder they are set for, and who they could be. */
export interface AffiliateRecord {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  bio: string | null;
  hasAccount: boolean;
  photo: string | null;
  campaigns: AffiliateCampaign[];
  open: { campaignId: string; campaignName: string; founderName: string | null }[];
}

export const fetchAffiliate = (prospectId: string): Promise<AffiliateRecord> =>
  call(`/api/admin/creators/${enc(prospectId)}/matches`);

/** Sets their profile picture (a data URL from `photoDataUrl`), or takes it off with null. */
export const setAffiliatePhoto = (prospectId: string, photo: string | null): Promise<{ photo: string | null }> =>
  call(`/api/admin/creators/${enc(prospectId)}/photo`, { method: 'PUT', body: JSON.stringify({ photo }) });

export interface NewAffiliate {
  legalName: string;
  publicHandle: string;
  email: string;
  platform?: string;
  channelReference?: string;
  audienceSize?: string;
  audienceNiche?: string;
  bio?: string;
}

export const createAffiliate = (input: NewAffiliate): Promise<{ prospectId: string }> =>
  call('/api/admin/creators', { method: 'POST', body: JSON.stringify(input) });

export interface DeletedAffiliate {
  deleted: true;
  legalName: string | null;
  email: string | null;
  associationCount: number;
  deletedAccount: boolean;
  deletedRows: number;
}

/**
 * Permanently deletes one affiliate, with everything that hangs off them. The
 * confirmation is their email, or their handle when no email is on file.
 */
export const deleteAffiliate = (
  prospectId: string,
  confirmation: string,
  reason: string,
): Promise<DeletedAffiliate> =>
  call(`/api/admin/creators/${enc(prospectId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ confirmation, reason }),
  });

export interface InvitationLink {
  url: string;
  expiresAt: string | null;
  associationId: string;
}

/** A fresh invitation link to pass on by hand. It replaces any earlier link. */
export const issueInvitationLink = (prospectId: string): Promise<InvitationLink> =>
  call(`/api/admin/creators/${enc(prospectId)}/invitation-link`, {
    method: 'POST',
    body: JSON.stringify({}),
  });

/* ── Words ────────────────────────────────────────────────────────────────── */

/**
 * The channel an affiliate works on, in words. The stored value is either the
 * tile they confirmed (`youtube`) or the type Proovd recorded for them
 * (`social_creator`), so both registers are read.
 */
export function channelLabel(platform: string | null): string | null {
  if (!platform) return null;
  return (
    CREATOR_CHANNEL_TILES.find((tile) => tile.id === platform)?.label ??
    AFFILIATE_SUBTYPE_DEFINITIONS.find((subtype) => subtype.id === platform)?.label ??
    platform
  );
}

export const decisionLabel = (decision: MatchDecision | null): string =>
  decision === 'accept' ? 'Accepted' : decision === 'pass' ? 'Passed' : 'Not answered yet';

export const MATCH_STATE_LABELS: Record<MatchState, string> = {
  waiting: 'Waiting for answers',
  matched: 'Partnership on',
  passed: 'Passed',
  ended: 'Ended by the affiliate',
};

/**
 * Every affiliate's share of each sale they drive (2026-11-17): always 35%,
 * the "Creators 35%" a Founder is shown on the payment split. Admin no longer
 * types one; both forms that set an affiliate for a Founder send this.
 */
export const AFFILIATE_SHARE_PERCENT = 35;

/** `35` → `35%`, `12.5` → `12.5%`. */
export const percentLabel = (percent: number): string => `${Number(percent.toFixed(1))}%`;

/** A typed percentage, or null where it is not between 0.1 and 50. */
export function percentFrom(raw: string): number | null {
  const value = Number(raw.replace('%', '').trim());
  if (!raw.trim() || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  return rounded >= 0.1 && rounded <= 50 ? rounded : null;
}
