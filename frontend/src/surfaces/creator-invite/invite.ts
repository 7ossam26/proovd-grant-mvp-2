/**
 * The Creator invitation flow's data, rebuilt 2026-11-10.
 *
 * Every screen reads one `Invite`, which is one of three things:
 *
 *  · the invitation behind the link (`/api/affiliate-invitation/:token`), for
 *    the screens before the account exists — the greeting, the profile on
 *    file, the email, its code and the password;
 *  · the signed-in account (2026-11-16), at `/creator-invitation/me/...`, for
 *    every screen after it — the match, the Founders' pitches, the answers and
 *    the homepage — read from `GET /api/creator/matches`. The password step
 *    makes the account and signs in, and the flow carries on here;
 *  · in pitch-demo builds, at `/creator-invitation/reference`, a sample
 *    Creator, Maya, kept for the visit in this browser;
 *  · the homepage's practice run (2026-11-16), at
 *    `/creator-invitation/practice/home`: the sample's pitches and campaigns
 *    with the Creator's own name on them, kept apart from everything else, so
 *    the homepage can be tried out without touching anything real.
 *
 * The screens never ask which; they call `save`, `sendCode` and `verifyCode`,
 * and the pitch helpers answer for each kind.
 */

import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { AdminRequestError } from '../../features/admin/api.js';
import { invalidateSession, sessionGeneration } from '../../lib/session.js';
import {
  checkClaimedInvitation,
  fetchAccountMatches,
  fetchInvitation,
  saveAccountDetails,
  saveInvitation,
  type AccountMatches,
  type CreatorInvitationState,
  type CreatorPatch,
} from '../creator/api.js';
import { PITCH_DEMO } from '../founder-flow/referenceWalkthrough.js';
import { SAMPLE_PITCHES, pitchFromAccount, type Pitch } from './pitches.js';
import { canSkipEmailForLocalTesting } from '../founder-flow/localEmailTesting.js';
import { beginPractice, clearKept, ensurePractice, practiceState } from '../tour/tour.js';
import { CREATOR_PRACTICE_TOKEN, CREATOR_TOUR } from '../tour/tours.js';

export const SAMPLE_TOKEN = 'reference';
export const isSampleToken = (token: string) => PITCH_DEMO && token === SAMPLE_TOKEN;

/** The signed-in account's own address in the flow. An invitation token is never this short. */
export const ACCOUNT_TOKEN = 'me';
export const isAccountToken = (token: string) => token === ACCOUNT_TOKEN;

/** The homepage's practice run. Unlike the sample visit, it is there in every build. */
export const PRACTICE_TOKEN = CREATOR_PRACTICE_TOKEN;
export const isPracticeToken = (token: string) => token === PRACTICE_TOKEN;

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

/** What the homepage's settings change (2026-11-20): what a Founder reads about them, and their picture. */
export type InviteDetails = Partial<Pick<InviteProfile, 'handle' | 'audience' | 'bio' | 'photo'>>;

export interface Invite {
  token: string;
  sample: boolean;
  /**
   * Set on the homepage's practice run (2026-11-16): sample data under the
   * practice address. `home` is the homepage the run was started from, where
   * skipping or finishing goes; `who` is whose homepage that is, to remember
   * that they have seen the run.
   */
  practice?: { home: string; who: string };
  profile: InviteProfile;
  /** Founder pitches waiting for an answer: the sample's three, or the account's unanswered ones. */
  pitches: number;
  /** What the invitation says about the campaign behind it. */
  campaign: { productName: string | null; founderName: string | null };
  /**
   * The signed-in account's matches (2026-11-16): every Founder pitch Proovd
   * set it for, each with where it stands. Null before the account exists and
   * for the sample. Answers update it in place, so the next screen reads them.
   */
  account: { pitches: Pitch[] } | null;
  /** True where the code screen takes 000000: the sample, and loopback development. */
  testCode: boolean;
  save: (patch: Partial<InviteProfile>) => Promise<InviteProfile>;
  /**
   * Keeps what the homepage's settings change (2026-11-20), and gives back who they now are: the account's with
   * Proovd, the sample's and a practice run's for the visit. Rejects with words to show when it could not be kept.
   */
  change: (patch: InviteDetails) => Promise<InviteProfile>;
  sendCode: () => Promise<void>;
  verifyCode: (code: string) => Promise<void>;
}

/* ── Platforms: what the badge says, and what the audience is called ──────── */

export const INVITE_PLATFORMS: readonly { id: string; label: string; audience: string }[] = [
  { id: 'youtube', label: 'Youtuber', audience: 'Subscribers' },
  { id: 'tiktok', label: 'TikToker', audience: 'Followers' },
  // X is one of Admin's channels too (2026-12-02, the owner: "this should say X creator"), as the Founder's dash calls it.
  { id: 'x', label: 'X creator', audience: 'Followers' },
  { id: 'instagram', label: 'Instagrammer', audience: 'Followers' },
  { id: 'podcast', label: 'Podcaster', audience: 'Listeners' },
  { id: 'newsletter', label: 'Writer', audience: 'Readers' },
  { id: 'community', label: 'Community host', audience: 'Members' },
  { id: 'course', label: 'Course creator', audience: 'Students' },
  { id: 'student', label: 'Student creator', audience: 'Members' },
  { id: 'niche_marketer', label: 'Niche marketer', audience: 'Followers' },
];

/** The kind of affiliate an older record names in Proovd's own words, as the channel it is (the Founder's dash reads them alike). */
const CHANNEL_OF_KIND: Readonly<Record<string, string>> = {
  newsletter_blog_operator: 'newsletter',
  podcast_host: 'podcast',
  community_owner: 'community',
  course_instructor: 'course',
  student_affiliate: 'student',
};
const platformOf = (id: string | null) => INVITE_PLATFORMS.find(item => item.id === (id && (CHANNEL_OF_KIND[id] ?? id)));
export const platformLabel = (id: string | null) => platformOf(id)?.label ?? 'Creator';
export const audienceWord = (id: string | null) => platformOf(id)?.audience ?? 'Followers';

/** `184K followers` → `184K`, `48000` → `48K`: the stored size carries its own word, which the platform now supplies. */
export function audienceFigure(stored: string | null | undefined): string {
  const value = (stored ?? '').trim();
  // A k, m or b is the figure's own only when no word goes on from it: "150 members" is 150, not 150M.
  const figure = value.match(/^[\d.,]+(?:\s*[kKmMbB](?![a-zA-Z]))?\+?/)?.[0]?.replace(/\s+/g, '');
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
  const keep = async (patch: Partial<InviteProfile>) => {
    const next = { ...readSample(), ...patch };
    try { window.sessionStorage.setItem(sampleKey, JSON.stringify(next)); } catch { /* kept for this page only */ }
    return next;
  };
  return {
    token: SAMPLE_TOKEN,
    sample: true,
    profile: readSample(),
    pitches: SAMPLE_PITCHES.length,
    campaign: { productName: null, founderName: null },
    account: null,
    testCode: true,
    save: keep,
    change: keep,
    sendCode: async () => undefined,
    verifyCode: async code => { if (code !== '000000') throw new Error('That code is not right.'); },
  };
}

/* ── A real invitation ───────────────────────────────────────────────────── */

/**
 * The name the invitation greets them by: the whole name as Admin wrote it ("AI @ Penn", not "AI"). Admin writes a
 * first name alone where that is what they want said (owner, 2026-11-29).
 */
const firstNameOf = (state: CreatorInvitationState) => {
  const legal = state.profile.fields['legalName']?.value?.trim();
  if (legal) return legal.replace(/\s+/g, ' ');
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
    // The picture Admin set for them (2026-11-16), shown on "how we have you on file".
    photo: state.landing.photo ?? null,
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
  const local = state.localEmailTesting === true || canSkipEmailForLocalTesting({ dev: import.meta.env.DEV, mode: import.meta.env.MODE, hostname: window.location.hostname });
  return {
    token,
    sample: false,
    get profile() { return profile; },
    // Founders' pitches are read once the account exists; the invitation names the first one.
    pitches: 1,
    campaign: { productName: state.landing.productName, founderName: state.landing.founderName },
    account: null,
    testCode: local,
    save: async patch => {
      const saved = await saveInvitation(token, patchOf(patch, profile.platform));
      profile = { ...profileOf({ ...state, profile: saved.profile }), photo: profile.photo };
      return profile;
    },
    // The homepage, and its settings, come after the account: nothing here reaches them.
    change: async () => { throw new Error('Make your account first. Your settings open from your homepage.'); },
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

/* ── The signed-in account (2026-11-16) ──────────────────────────────────── */

const ACCOUNT_IS_MADE = 'Your account is made. Change these details from your homepage.';

/** Who the account is, as the screens draw them: the handle with its @, the audience as its figure alone. */
function accountProfile(profile: AccountMatches['profile']): InviteProfile {
  const handle = profile.handle.trim();
  return {
    firstName: profile.firstName,
    handle: handle && !handle.startsWith('@') ? `@${handle}` : handle,
    platform: profile.platform,
    audience: audienceFigure(profile.audience),
    bio: profile.bio,
    email: profile.email,
    photo: profile.photo ?? null,
  };
}

export function accountInvite(view: AccountMatches): Invite {
  const pitches = view.pitches.map(pitchFromAccount);
  const first = pitches[0];
  const waiting = pitches.filter(pitch => pitch.match?.decision === null && pitch.match.state !== 'ended' && pitch.match.founderDecision !== 'pass').length;
  return {
    token: ACCOUNT_TOKEN,
    sample: false,
    profile: accountProfile(view.profile),
    pitches: waiting,
    campaign: { productName: first?.product ?? null, founderName: first?.founder ?? null },
    account: { pitches },
    testCode: false,
    save: async () => { throw new Error(ACCOUNT_IS_MADE); },
    // Their homepage's settings (2026-11-20): kept by Proovd, on the record a Founder reads.
    change: async patch => {
      const figure = patch.audience?.trim();
      let saved: AccountMatches['profile'];
      try {
        ({ profile: saved } = await saveAccountDetails({
          ...(patch.handle !== undefined ? { handle: patch.handle.trim() } : {}),
          // Kept as the invitation keeps it: the figure, then what the platform calls them.
          ...(figure !== undefined ? { audience: figure ? `${figure} ${audienceWord(view.profile.platform).toLowerCase()}` : '' } : {}),
          ...(patch.bio !== undefined ? { bio: patch.bio.trim() } : {}),
          ...(patch.photo !== undefined ? { photo: patch.photo } : {}),
        }));
      } catch (caught: unknown) {
        const detail = caught instanceof AdminRequestError ? caught.detail : null;
        throw new Error([detail?.whatHappened ?? detail?.title, detail?.next].filter(Boolean).join(' ') || 'That could not be saved. Nothing has changed.');
      }
      const next = accountProfile(saved);
      // The screens that open next start from who they now are, not from who they were when this one was read.
      const held = keptAccount();
      if (held) keepAccount({ ...held, profile: next });
      return next;
    },
    sendCode: async () => { throw new Error(ACCOUNT_IS_MADE); },
    verifyCode: async () => { throw new Error(ACCOUNT_IS_MADE); },
  };
}

/* ── The homepage's practice run (2026-11-16) ────────────────────────────── */

/*
 * Who is practising, and the homepage they came from. The homepage that offers
 * the run says so; a practice address opened cold works it out from whoever is
 * signed in. Held for one signed-in identity, like the account's own matches,
 * and never written anywhere: a practice run keeps only what was pressed on it.
 */
interface PracticeVisit { profile: InviteProfile; home: string; who: string; session: number }
let practiceVisit: PracticeVisit | null = null;

const visitFrom = (from: Invite): PracticeVisit => ({
  profile: { ...from.profile },
  home: invitePath('home', from.token),
  who: from.token,
  session: sessionGeneration(),
});

function knownPractice(): PracticeVisit | null {
  if (practiceVisit && practiceVisit.session === sessionGeneration()) return practiceVisit;
  const account = keptAccount();
  practiceVisit = account ? visitFrom(account) : null;
  return practiceVisit;
}

/** The sample's pitches and campaigns, under the practice address, as this Creator's own. */
function practiceInvite(visit: PracticeVisit): Invite {
  return {
    token: PRACTICE_TOKEN,
    sample: true,
    practice: { home: visit.home, who: visit.who },
    profile: visit.profile,
    pitches: SAMPLE_PITCHES.length,
    campaign: { productName: null, founderName: null },
    account: null,
    testCode: false,
    // Nothing on a practice run is saved anywhere but this tab.
    save: async () => visit.profile,
    change: async patch => {
      visit.profile = { ...visit.profile, ...patch };
      return visit.profile;
    },
    sendCode: async () => undefined,
    verifyCode: async () => undefined,
  };
}

/** What a practice run keeps in its tab: the sample's answers, posts and plan, and the homepage's own pages. */
const PRACTICE_KEPT = [`proovd:creator-invite:${PRACTICE_TOKEN}:`, `proovd:founder-home:creator-${PRACTICE_TOKEN}:`];

/**
 * Starts the homepage's practice run from its first screen, with nothing left
 * over from an earlier one. `from` is the homepage offering it: the run wears
 * that Creator's name and handle, and skipping or finishing goes back there.
 */
export function beginCreatorPractice(from?: Invite): void {
  if (from) practiceVisit = visitFrom(from);
  PRACTICE_KEPT.forEach(clearKept);
  beginPractice(CREATOR_TOUR);
}

/** On a screen of the practice run: carries on the run under way, or starts one where the address was opened cold. */
export function ensureCreatorPractice(): void {
  if (practiceState().plan === CREATOR_TOUR.id) ensurePractice(CREATOR_TOUR);
  else beginCreatorPractice();
}

/*
 * The account's matches, kept between screens so moving from the match to a
 * pitch to the homepage never flashes a loading page. Every screen still reads
 * them again as it opens, so an answer the Founder gave meanwhile shows up.
 *
 * They are kept for ONE signed-in identity: stamped with the session they were
 * read under, and dropped the moment anybody signs in or out, so a second
 * account in the same tab never sees the first one's pitches, even for a frame.
 */
let kept: { invite: Invite; session: number } | null = null;
function keptAccount(): Invite | null {
  return kept && kept.session === sessionGeneration() ? kept.invite : null;
}
const keepAccount = (invite: Invite): Invite => {
  kept = { invite, session: sessionGeneration() };
  return invite;
};
export const forgetAccount = () => { kept = null; };

/** The same screen, for the account rather than for the invitation link. */
const asAccountPath = (pathname: string) => pathname.replace(/^\/creator-invitation\/[^/]+/, `/creator-invitation/${ACCOUNT_TOKEN}`);

const signInPath = (pathname: string) => `/signin?next=${encodeURIComponent(pathname)}`;

const statusOf = (caught: unknown) => (caught instanceof AdminRequestError ? caught.detail.status : 0);

/** Why a signed-in account's screens could not open, in the server's own words where it gave any. */
export interface InviteProblem { title: string; description: string }

function problemOf(caught: unknown): InviteProblem {
  const detail = caught instanceof AdminRequestError ? caught.detail : null;
  return {
    title: detail?.title ?? 'Your homepage couldn’t open',
    description: [detail?.whatHappened, detail?.next].filter(Boolean).join(' ') || 'Nothing was changed. Try again, or ask Proovd for help.',
  };
}

export interface InviteGateState {
  invite: Invite | null;
  /** Every way an invitation link can fail, as one answer (§5.5). */
  unavailable: boolean;
  /**
   * Where this screen should send them instead: an invitation already used by
   * the account that is signed in goes to the account's own screens, and the
   * account's screens send a signed-out visitor to sign in.
   */
  redirect: string | null;
  /** A signed-in account whose read was refused: said plainly, never a loop back through sign-in. */
  problem: InviteProblem | null;
}

/** The invite behind a link, or behind the signed-in account, and where the screen stands with it. */
export function useInvite(token: string): InviteGateState {
  const { pathname } = useLocation();
  const [invite, setInvite] = useState<Invite | null>(() => {
    if (isSampleToken(token)) return sampleInvite();
    if (isPracticeToken(token)) {
      const visit = knownPractice();
      return visit ? practiceInvite(visit) : null;
    }
    return isAccountToken(token) ? keptAccount() : null;
  });
  const [unavailable, setUnavailable] = useState(false);
  const [redirect, setRedirect] = useState<string | null>(null);
  const [problem, setProblem] = useState<InviteProblem | null>(null);

  useEffect(() => {
    if (isSampleToken(token)) { setInvite(sampleInvite()); return; }
    let cancelled = false;
    setUnavailable(false);
    setRedirect(null);
    setProblem(null);

    if (isPracticeToken(token)) {
      const visit = knownPractice();
      if (visit) {
        setInvite(current => (current?.practice ? current : practiceInvite(visit)));
        return;
      }
      // Opened cold: whoever is signed in practises under their own name.
      setInvite(null);
      fetchAccountMatches()
        .then(view => {
          if (cancelled) return;
          practiceVisit = visitFrom(keepAccount(accountInvite(view)));
          setInvite(practiceInvite(practiceVisit));
        })
        .catch((caught: unknown) => {
          if (cancelled) return;
          if (PITCH_DEMO) {
            // A pitch build walks the homepage with no account at all, as the sample Creator.
            practiceVisit = visitFrom(sampleInvite());
            setInvite(practiceInvite(practiceVisit));
          } else if (statusOf(caught) === 401) {
            invalidateSession();
            setRedirect(signInPath(pathname));
          } else {
            setProblem(problemOf(caught));
          }
        });
      return () => { cancelled = true; };
    }

    if (isAccountToken(token)) {
      setInvite(keptAccount());
      /*
       * Back on the dashboard (from another tab, another app), it asks again, so what changed meanwhile shows without
       * a reload: a bonus the Founder gifted or raised, say (2026-11-29, the owner: "when I increase the bonus for an
       * affiliate it doesn't show in the affiliate dashboard"). Only an answer that differs is drawn.
       */
      let seen = '';
      let asking = false;
      const askAgain = () => {
        if (cancelled || asking || document.visibilityState !== 'visible' || !seen) return;
        asking = true;
        fetchAccountMatches()
          .then(view => {
            const mark = JSON.stringify(view);
            if (cancelled || mark === seen) return;
            seen = mark;
            setInvite(keepAccount(accountInvite(view)));
          }, () => { /* asked again the next time they come back */ })
          .finally(() => { asking = false; });
      };
      window.addEventListener('focus', askAgain);
      document.addEventListener('visibilitychange', askAgain);
      fetchAccountMatches()
        .then(view => {
          if (cancelled) return;
          seen = JSON.stringify(view);
          setInvite(keepAccount(accountInvite(view)));
        })
        .catch((caught: unknown) => {
          if (cancelled) return;
          forgetAccount();
          setInvite(null);
          if (statusOf(caught) === 401) {
            // Nobody is signed in. The sign-in page reads that afresh rather than from the cache.
            invalidateSession();
            setRedirect(signInPath(pathname));
          } else {
            // Signed in, and refused: sending them to sign in would only send them straight back.
            setProblem(problemOf(caught));
          }
        });
      return () => {
        cancelled = true;
        window.removeEventListener('focus', askAgain);
        document.removeEventListener('visibilitychange', askAgain);
      };
    }

    setInvite(null);
    fetchInvitation(token)
      .then(state => { if (!cancelled) setInvite(realInvite(token, state)); })
      .catch(async () => {
        // A used invitation, opened by the account it made, carries on there.
        try {
          await checkClaimedInvitation(token);
          const view = await fetchAccountMatches();
          if (cancelled) return;
          keepAccount(accountInvite(view));
          setRedirect(asAccountPath(pathname));
        } catch {
          if (!cancelled) setUnavailable(true);
        }
      });
    return () => { cancelled = true; };
    // The path only says where to come back to; a new path under the same token is a new screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return { invite, unavailable, redirect, problem };
}
