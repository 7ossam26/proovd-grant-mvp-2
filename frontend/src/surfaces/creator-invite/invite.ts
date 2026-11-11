/**
 * The Creator invitation flow's data, rebuilt 2026-11-10.
 *
 * Every screen reads one `Invite`: the invitation behind the link
 * (`/api/affiliate-invitation/:token`), or — in pitch-demo builds, at
 * `/creator-invitation/reference` — a sample Creator, Maya, kept for the visit
 * in this browser. The screens never ask which; they call `save`, `sendCode`
 * and `verifyCode` and the invite answers for its own kind.
 */

import { useEffect, useState } from 'react';
import { fetchInvitation, saveInvitation, type CreatorInvitationState, type CreatorPatch } from '../creator/api.js';
import { PITCH_DEMO } from '../founder-flow/referenceWalkthrough.js';
import { SAMPLE_PITCHES } from './pitches.js';
import { canSkipEmailForLocalTesting } from '../founder-flow/localEmailTesting.js';

export const SAMPLE_TOKEN = 'reference';
export const isSampleToken = (token: string) => PITCH_DEMO && token === SAMPLE_TOKEN;

/** The flow's pages, in order. Each hangs below the invitation link, so the token travels in the path only. */
export const INVITE_PAGES = [
  { id: 'hello', path: '', title: 'Your invitation' },
  { id: 'you', path: '/you', title: 'How we have you on file' },
  { id: 'email', path: '/email', title: 'Your email' },
  { id: 'code', path: '/code', title: 'Confirm your email' },
  { id: 'password', path: '/password', title: 'Set your password' },
  { id: 'match', path: '/match', title: 'Your matches' },
  { id: 'pitch', path: '/pitch/:n', title: 'A founder’s pitch' },
  { id: 'application', path: '/pitch/:n/application', title: 'The founder’s application' },
  { id: 'home', path: '/home', title: 'Your homepage' },
] as const;
export type InvitePageId = (typeof INVITE_PAGES)[number]['id'];

export function invitePath(page: InvitePageId, token: string, pitch = 1): string {
  const entry = INVITE_PAGES.find(item => item.id === page)!;
  return `/creator-invitation/${encodeURIComponent(token)}${entry.path.replace(':n', String(pitch))}`;
}

/** What the Creator confirms on the profile screen. */
export interface InviteProfile {
  firstName: string;
  handle: string;
  /** A channel tile id (`youtube`, `tiktok`…), or null when nothing is on file. */
  platform: string | null;
  /** The figure alone: `250K`. The word after it comes from the platform. */
  audience: string;
  bio: string;
  email: string;
  photo: string | null;
}

export interface Invite {
  token: string;
  sample: boolean;
  profile: InviteProfile;
  /** Founder pitches waiting once the account exists: the inviting campaign, or the sample's three. */
  pitches: number;
  /** What the invitation says about the campaign behind it. */
  campaign: { productName: string | null; founderName: string | null };
  /** True where the code screen takes 000000: the sample, and loopback development. */
  testCode: boolean;
  save: (patch: Partial<InviteProfile>) => Promise<InviteProfile>;
  sendCode: () => Promise<void>;
  verifyCode: (code: string) => Promise<void>;
}

/* ── Platforms: what the badge says, and what the audience is called ──────── */

export const INVITE_PLATFORMS: readonly { id: string; label: string; audience: string }[] = [
  { id: 'youtube', label: 'Youtuber', audience: 'Subscribers' },
  { id: 'tiktok', label: 'TikToker', audience: 'Followers' },
  { id: 'instagram', label: 'Instagrammer', audience: 'Followers' },
  { id: 'podcast', label: 'Podcaster', audience: 'Listeners' },
  { id: 'newsletter', label: 'Writer', audience: 'Readers' },
  { id: 'community', label: 'Community host', audience: 'Members' },
  { id: 'course', label: 'Course creator', audience: 'Students' },
  { id: 'student', label: 'Student creator', audience: 'Followers' },
  { id: 'niche_marketer', label: 'Niche marketer', audience: 'Followers' },
];

export const platformLabel = (id: string | null) => INVITE_PLATFORMS.find(item => item.id === id)?.label ?? 'Creator';
export const audienceWord = (id: string | null) => INVITE_PLATFORMS.find(item => item.id === id)?.audience ?? 'Followers';

/** `184K followers` → `184K`, `48000` → `48K`: the stored size carries its own word, which the platform now supplies. */
export function audienceFigure(stored: string | null | undefined): string {
  const value = (stored ?? '').trim();
  const figure = value.match(/^[\d.,]+\s*[kKmMbB]?\+?/)?.[0]?.replace(/\s+/g, '');
  if (!figure) return value;
  const plain = /^\d[\d,]*$/.test(figure) ? Number(figure.replace(/,/g, '')) : NaN;
  if (plain >= 1_000_000) return `${+(plain / 1_000_000).toFixed(1)}M`;
  if (plain >= 1_000) return `${+(plain / 1_000).toFixed(plain < 10_000 ? 1 : 0)}K`;
  return figure.toUpperCase();
}

/* ── The sample Creator ──────────────────────────────────────────────────── */

const SAMPLE_PROFILE: InviteProfile = {
  firstName: 'Maya',
  handle: '@Mayaspeaks',
  platform: 'youtube',
  audience: '250K',
  bio: 'Finance for students tips and tricks short form easily digestible content',
  email: 'maya@mayaspeaks.com',
  photo: '/assets/creator-invite/maya.webp',
};
const sampleKey = 'proovd:creator-invite:reference';

function readSample(): InviteProfile {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(sampleKey) ?? 'null') as Partial<InviteProfile> | null;
    return { ...SAMPLE_PROFILE, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return SAMPLE_PROFILE;
  }
}

function sampleInvite(): Invite {
  return {
    token: SAMPLE_TOKEN,
    sample: true,
    profile: readSample(),
    pitches: SAMPLE_PITCHES.length,
    campaign: { productName: null, founderName: null },
    testCode: true,
    save: async patch => {
      const next = { ...readSample(), ...patch };
      try { window.sessionStorage.setItem(sampleKey, JSON.stringify(next)); } catch { /* kept for this page only */ }
      return next;
    },
    sendCode: async () => undefined,
    verifyCode: async code => { if (code !== '000000') throw new Error('That code is not right.'); },
  };
}

/* ── A real invitation ───────────────────────────────────────────────────── */

const firstNameOf = (state: CreatorInvitationState) => {
  const legal = state.profile.fields['legalName']?.value?.trim();
  if (legal) return legal.split(/\s+/)[0]!;
  return state.landing.recipientName.replace(/^@/, '').trim();
};

function profileOf(state: CreatorInvitationState): InviteProfile {
  const field = (key: string) => state.profile.fields[key]?.value ?? null;
  const handle = field('publicHandle') ?? state.landing.publicHandle ?? '';
  return {
    firstName: firstNameOf(state),
    handle: handle && !handle.startsWith('@') ? `@${handle}` : handle,
    platform: field('channelType'),
    audience: audienceFigure(field('audienceSize')),
    bio: field('bio') ?? field('nicheDescription') ?? '',
    email: field('email') ?? '',
    photo: null,
  };
}

function patchOf(patch: Partial<InviteProfile>, platform: string | null): CreatorPatch {
  const out: CreatorPatch = {};
  if (patch.handle !== undefined) out.publicHandle = patch.handle.trim() || null;
  if (patch.platform !== undefined) out.channelType = patch.platform;
  if (patch.audience !== undefined) out.audienceSize = patch.audience.trim() ? `${patch.audience.trim()} ${audienceWord(patch.platform ?? platform).toLowerCase()}` : null;
  if (patch.bio !== undefined) out.bio = patch.bio.trim() || null;
  if (patch.email !== undefined) out.email = patch.email.trim() || null;
  return out;
}

function realInvite(token: string, state: CreatorInvitationState): Invite {
  let profile = profileOf(state);
  const local = canSkipEmailForLocalTesting({ dev: import.meta.env.DEV, mode: import.meta.env.MODE, hostname: window.location.hostname });
  return {
    token,
    sample: false,
    get profile() { return profile; },
    pitches: 1,
    campaign: { productName: state.landing.productName, founderName: state.landing.founderName },
    testCode: local,
    save: async patch => {
      const saved = await saveInvitation(token, patchOf(patch, profile.platform));
      profile = { ...profileOf({ ...state, profile: saved.profile }), photo: profile.photo };
      return profile;
    },
    sendCode: async () => {
      // Creator invitations have no email-code service yet; loopback development walks through with 000000.
      if (!local) throw new Error('Email codes for creator invitations are not switched on yet.');
    },
    verifyCode: async code => {
      if (!local) throw new Error('Email codes for creator invitations are not switched on yet.');
      if (code !== '000000') throw new Error('That code is not right.');
    },
  };
}

/** The invite behind a link; `unavailable` covers every way a token can fail, as one answer (§5.5). */
export function useInvite(token: string): { invite: Invite | null; unavailable: boolean } {
  const [invite, setInvite] = useState<Invite | null>(() => (isSampleToken(token) ? sampleInvite() : null));
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (isSampleToken(token)) { setInvite(sampleInvite()); return; }
    let cancelled = false;
    setInvite(null);
    setUnavailable(false);
    fetchInvitation(token)
      .then(state => { if (!cancelled) setInvite(realInvite(token, state)); })
      .catch(() => { if (!cancelled) setUnavailable(true); });
    return () => { cancelled = true; };
  }, [token]);
  return { invite, unavailable };
}

/*
 * The password is held in memory for the walk and written nowhere: there is no
 * account until the claim, and a credential in web storage would outlive the
 * tab. A reload loses it, and the claim asks again.
 */
let heldPassword: string | null = null;
export const holdPassword = (password: string) => { heldPassword = password; };
export const takeHeldPassword = (): string | null => { const value = heldPassword; heldPassword = null; return value; };
