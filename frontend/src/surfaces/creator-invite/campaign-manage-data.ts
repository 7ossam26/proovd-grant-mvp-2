/**
 * A campaign's own page under Management (`CampaignManage.tsx`): where the
 * Creator stands among its creators, what it has raised, their posts and what
 * the founder said about them, and what they post with. The figures are
 * sample ones, made to agree with the campaign's own on its Management card.
 */

import { LEADERBOARD, MONEY_RAISED, ordinal, type LeaderboardCreator, type RaisedSeries, type Range } from '../founder/founder-home-data.js';
import { endMatch } from '../creator/api.js';
import { linkText, resourcesFor } from './creator-home-data.js';
import type { Invite } from './invite.js';
import { aboutFor, matchOf, postsFor, updateMatch, type Pitch, type ScriptPitch, type SubmittedPost } from './pitches.js';

/* ── The creator leaderboard ──────────────────────────────────────────────── */

/** The Creator's own row on a leaderboard. */
export const YOU = 'you';

/** The founder dash's creators, best seller first: who a sample campaign's other creators are. */
const BY_SALES = [...LEADERBOARD].sort((a, b) => b.sold - a.sold);

/** A fixed number for a piece of text (FNV-1a), to shuffle by. */
const shuffleKey = (text: string) => [...text].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);

/**
 * A campaign's creators by sales, the Creator among them at their place on
 * its Management card. The others are the founder dash's creators, in an
 * order of the campaign's own, selling more than the Creator above them and
 * less below. Null while it's too early in the campaign to rank anyone.
 */
export function campaignBoard(invite: Invite, pitch: Pitch): readonly LeaderboardCreator[] | null {
  const run = pitch.running;
  if (!run?.rank || run.rank < 1) return null;
  // A stand-in founder wears one of these creators' pictures; they aren't on their own board.
  const others = BY_SALES.filter(creator => creator.image !== pitch.founderPhoto);
  // Each campaign shuffles who's who in its own fixed way; the figures stay in order.
  const people = [...others].sort((a, b) => shuffleKey(`${pitch.id}:${a.id}`) - shuffleKey(`${pitch.id}:${b.id}`));
  const at = Math.min(run.rank, others.length + 1) - 1;
  const above = others[at - 1]?.sold;
  const below = others[at]?.sold;
  const between = above === undefined ? below! * 1.15 : below === undefined ? above * 0.85 : (above + below) / 2;
  const scale = run.orders / between;
  const ranked = people.map((creator, index) => {
    const sold = Math.round(others[index]!.sold * scale);
    // Rounding mustn't carry anyone past the Creator.
    return { ...creator, sold: index < at ? Math.max(sold, run.orders + at - index) : Math.max(0, Math.min(sold, run.orders - 1 - (index - at))) };
  });
  const handle = (invite.profile.handle.trim() || invite.profile.firstName || 'you').replace(/^@?/, '@');
  const you: LeaderboardCreator = {
    id: YOU,
    handle,
    role: 'You',
    image: invite.profile.photo ?? '/assets/avatar.webp',
    sold: run.orders,
    ctr: 0,
    views: 0,
    clicks: run.clicks,
    recent: 0,
  };
  return [...ranked.slice(0, at), you, ...ranked.slice(at)];
}

/** Where the Creator stands, and what it takes to climb: the line under the leaderboard's title. */
export function standingLine(board: readonly LeaderboardCreator[] | null, pitch: Pitch): string {
  if (!board) return `Too early to rank anyone yet. The leaderboard fills in as ${pitch.product}’s first sales come in.`;
  const at = board.findIndex(creator => creator.id === YOU);
  const you = board[at]!;
  if (at === 0) {
    const next = board[1];
    const lead = next ? you.sold - next.sold : 0;
    return next ? `You’re 1st of ${board.length} creators, ${lead} ${lead === 1 ? 'sale' : 'sales'} ahead of ${next.handle}.` : 'You’re 1st.';
  }
  const above = board[at - 1]!;
  const need = above.sold - you.sold + 1;
  return `You’re ${ordinal(at + 1)} of ${board.length} creators. ${need} more ${need === 1 ? 'sale' : 'sales'} and you pass ${above.handle}.`;
}

/* ── Total raised ─────────────────────────────────────────────────────────── */

/** About a sixth of the total, rounded to 1, 2, 2.5 or 5 of its power of ten: the chart's seven ticks, nought to six steps. */
function niceStep(total: number): number {
  const rough = Math.max(1, total / 6);
  const power = 10 ** Math.floor(Math.log10(rough));
  return power * [1, 2, 2.5, 5, 10].reduce((best, step) => (Math.abs(step * power - rough) < Math.abs(best * power - rough) ? step : best));
}

/**
 * What the campaign has raised, for the founder dash's money chart: its
 * creators' sales at the Creator's own price per sale, along the dash's own
 * curves. Nothing yet while it's too early to rank.
 */
export function campaignRaised(pitch: Pitch, board: readonly LeaderboardCreator[] | null): Record<Range, RaisedSeries> {
  const run = pitch.running;
  const perSale = run && run.orders > 0 ? run.sales / run.orders : 0;
  const sold = board ? board.reduce((sum, creator) => sum + creator.sold, 0) : 0;
  const scale = (sold * perSale) / MONEY_RAISED.week.total;
  const scaled = (series: RaisedSeries): RaisedSeries => {
    const total = Math.round(series.total * scale);
    // Nothing raised yet keeps a small axis rather than the dash's thousands.
    return { ...series, total, step: total > 0 ? niceStep(total) : 100, values: series.values.map(value => Math.round(value * scale)) };
  };
  return { week: scaled(MONEY_RAISED.week), today: scaled(MONEY_RAISED.today), '3day': scaled(MONEY_RAISED['3day']) } satisfies Record<Range, RaisedSeries>;
}

/* ── Posts, and what the founder said about them ─────────────────────────── */

export interface FounderNote { text: string; at: string }
export interface CampaignPost extends SubmittedPost {
  /** One the Creator handed in (an account's, or this visit's): theirs to edit or take back. The sample's figures' posts are not. */
  own?: boolean;
  /** A still from the video, as the platform shows it in a grid; null until it's been fetched. */
  thumb: string | null;
  /** How it's doing, once it's been tracked a while; null for a post just handed in. */
  views: number | null;
  clicks: number | null;
  notes: readonly FounderNote[];
}

/*
 * The posts behind the sample campaigns' figures, their clicks adding up to
 * the clicks on each Management card, and what each founder said about them.
 */
type SamplePost = Omit<CampaignPost, 'url'> & { path: (handle: string) => string };
/** Stand-in stills until the sample's posts have their own: vertical videos from the founder dash, and Clipzy's app. */
const STILLS = '/assets/founder-home';
const tiktok = (id: string) => (handle: string) => `https://www.tiktok.com/@${handle}/video/${id}`;
const reel = (id: string) => () => `https://www.instagram.com/reel/${id}/`;
const short = (id: string) => () => `https://youtube.com/shorts/${id}`;
const SAMPLE_POSTS: Record<string, readonly SamplePost[]> = {
  clipzy: [
    {
      path: tiktok('7434915520816409862'), platform: 'tiktok', at: '2026-11-06T18:20:00Z', thumb: `${STILLS}/creator-elana.webp`, views: 18_400, clicks: 236,
      notes: [{ text: 'The before-and-after at the start is perfect. Could you pin your link in the first comment? A few people asked where to get it.', at: '2026-11-07T09:10:00Z' }],
    },
    {
      path: reel('DBx3kQ2tVnz'), platform: 'instagram', at: '2026-11-03T16:05:00Z', thumb: null, views: 9_200, clicks: 174,
      notes: [{ text: 'Love this one! Try the 15 second script next, it’s converting best for the other creators.', at: '2026-11-04T11:30:00Z' }],
    },
  ],
  stackd: [
    {
      path: tiktok('7434620847731853590'), platform: 'tiktok', at: '2026-11-07T19:40:00Z', thumb: `${STILLS}/demo-post-wallet.webp`, views: 52_000, clicks: 610,
      notes: [{ text: 'Best round-up reveal anyone’s done. Mind if we share it on our page?', at: '2026-11-08T08:15:00Z' }],
    },
    {
      path: reel('DBp7Lw9sQ1a'), platform: 'instagram', at: '2026-11-02T17:00:00Z', thumb: `${STILLS}/demo-post-club.webp`, views: 31_000, clicks: 420,
      notes: [{ text: 'Great numbers. Saying “a dollar a week” in the first few seconds could get you even more clicks.', at: '2026-11-03T10:45:00Z' }],
    },
    { path: tiktok('7432318406557125910'), platform: 'tiktok', at: '2026-10-30T20:10:00Z', thumb: `${STILLS}/creator-financeblog.webp`, views: 14_000, clicks: 210, notes: [] },
  ],
  notely: [
    {
      path: tiktok('7434981277361015062'), platform: 'tiktok', at: '2026-11-08T15:30:00Z', thumb: `${STILLS}/demo-post-consulting.webp`, views: 26_000, clicks: 400,
      notes: [{ text: 'The exam week angle is spot on. More of these, please!', at: '2026-11-09T09:00:00Z' }],
    },
    { path: short('k3Zp9QvX2mE'), platform: 'youtube', at: '2026-11-06T13:00:00Z', thumb: `${STILLS}/demo-post-youtube.webp`, views: 11_000, clicks: 215, notes: [] },
  ],
};

/** A campaign's posts, newest first: those handed in on this visit, then (for the sample) the ones behind its figures. */
export function campaignPosts(invite: Invite, pitch: Pitch): readonly CampaignPost[] {
  const handed = [...postsFor(invite, pitch)].reverse().map(post => ({ ...post, own: true, thumb: null, views: null, clicks: null, notes: [] }));
  const handle = invite.profile.handle.replace(/^@/, '').trim() || 'you';
  const sample = invite.sample && pitch.running ? SAMPLE_POSTS[pitch.id] ?? [] : [];
  return [...handed, ...sample.map(({ path, ...post }) => ({ ...post, url: path(handle) }))];
}

export { POST_CHANNEL_NAMES as PLATFORM_NAME } from './pitches.js';

/** 6 Nov, as the founder dash writes its dates. */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/* ── Scripts ──────────────────────────────────────────────────────────────── */

export interface CampaignScript {
  seconds: 15 | 30 | 90;
  name: string;
  blurb: string;
  /** Each beat with when it starts and ends. */
  beats: readonly { at: string; line: string }[];
}

const firstSentence = (text: string) => text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
const quote = (text: string) => `“${text.replace(/[.]$/, '')}.”`.replace(/([!?])\.”$/, '$1”');

/**
 * The three lengths of video, from what the founder wrote: a hook, what's
 * wrong without it, what it does, and the way to it. A pitch that's missing a
 * part gets a direction there instead.
 */
export function scriptsFor(pitch: ScriptPitch): readonly CampaignScript[] {
  const hooks = resourcesFor(pitch)?.hooks ?? [];
  const about = aboutFor(pitch);
  const hook = (index: number) => hooks[index] ?? hooks[0] ?? (pitch.problem ? firstSentence(pitch.problem) : about ?? `You need to see ${pitch.product}.`);
  const does = about ? `Say what it does: ${about}` : `Say what ${pitch.product} does, in one line.`;
  const problem = pitch.problem ? `The problem: ${firstSentence(pitch.problem)}` : `Say what’s annoying about life without ${pitch.product}.`;
  const show = pitch.solution ? `Show it working: ${firstSentence(pitch.solution)}` : `Show ${pitch.product} on screen while you use it.`;
  const story = pitch.story
    ? `Why it exists: ${firstSentence(pitch.story)}`
    : `Tell why ${pitch.founder ?? 'the founder'} built ${pitch.product}, in your own words.`;
  const close = `Close: ${quote('Link’s in my bio. It’s on preorder right now')}`;
  return [
    {
      seconds: 15,
      name: 'Short & punchy',
      blurb: 'The elevator pitch. Hook ’em before they blink.',
      beats: [{ at: '0–3s', line: `Hook: ${quote(hook(0))}` }, { at: '3–11s', line: does }, { at: '11–15s', line: close }],
    },
    {
      seconds: 30,
      name: 'Standard',
      blurb: 'Not too short, not too long. Goldilocks would approve.',
      beats: [{ at: '0–3s', line: `Hook: ${quote(hook(1))}` }, { at: '3–10s', line: problem }, { at: '10–24s', line: show }, { at: '24–30s', line: close }],
    },
    {
      seconds: 90,
      name: 'In-depth',
      blurb: 'The full story, with room for the good details.',
      beats: [
        { at: '0–5s', line: `Hook: ${quote(hook(2))}` },
        { at: '5–25s', line: story },
        { at: '25–45s', line: problem },
        { at: '45–75s', line: show },
        { at: '75–90s', line: close },
      ],
    },
  ];
}

/** A script as a page of text, to paste or save: the beats, then the link that's counted. */
export function scriptText(pitch: Pitch, script: CampaignScript, link: string): string {
  return [
    `${pitch.product}: ${script.seconds} second script (${script.name})`,
    '',
    ...script.beats.map(beat => `${beat.at}  ${beat.line}`),
    '',
    `Your link: ${link}`,
  ].join('\n');
}

/* ── Hooks ────────────────────────────────────────────────────────────────── */

/** The campaign's openers: the founder's hooks, or lines made from what the founder wrote. */
export function hooksFor(pitch: ScriptPitch): readonly string[] {
  const written = resourcesFor(pitch)?.hooks ?? [];
  if (written.length) return written;
  const about = aboutFor(pitch);
  return [
    ...(pitch.problem ? [firstSentence(pitch.problem)] : []),
    ...(about ? [about] : []),
    `You need to see ${pitch.product}.`,
  ];
}

/** The hooks as a page of text, to paste or save. */
export function hooksText(pitch: Pitch, link: string): string {
  return [
    `${pitch.product}: hooks`,
    '',
    ...hooksFor(pitch).map((hook, index) => `${index + 1}. ${quote(hook)}`),
    '',
    'Say one in the first three seconds, then show it.',
    '',
    `Your link: ${link}`,
    '',
  ].join('\n');
}

/* ── What the Creator downloads ───────────────────────────────────────────── */

/** A file in a download: one of the campaign's own, fetched, or text written here. */
export interface KitFile { name: string; url?: string; text?: string }

const extensionOf = (url: string) => url.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
export const slugOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'campaign';

/** Everything the founder handed over, and the three scripts: the campaign assets zip. */
export function assetFiles(invite: Invite, pitch: Pitch): KitFile[] {
  const link = linkText(invite, pitch);
  return [
    ...(pitch.interview ? [{ name: `founder-interview/interview${extensionOf(pitch.interview)}`, url: pitch.interview }] : []),
    ...(pitch.media?.audio ? [{ name: 'founder-interview/recording.' + ({ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg' }[pitch.media.audio.contentType.split(';')[0]!] ?? 'audio'), url: pitch.media.audio.src }] : []),
    ...(pitch.media?.transcript ? [{ name: 'founder-interview/transcript.txt', text: pitch.media.transcript }] : []),
    ...(pitch.media?.visuals.filter(item => item.kind === 'video').map((item, i) => ({ name: 'product-videos/video-' + (i + 1) + extensionOf(item.src), url: item.src })) ?? []),
    ...(pitch.media ? pitch.media.visuals.filter(item => item.kind === 'image').map(item => item.src) : pitch.shots).map((shot, index) => ({ name: `product-shots/shot-${index + 1}${extensionOf(shot)}`, url: shot })),
    ...(pitch.logo ? [{ name: `brand/logo${extensionOf(pitch.logo)}`, url: pitch.logo }] : []),
    ...(pitch.colors.length ? [{ name: 'brand/colours.txt', text: `${pitch.product} brand colours\n\n${pitch.colors.map(color => color.toUpperCase()).join('\n')}\n` }] : []),
    ...scriptsFor(pitch).map(script => ({ name: `scripts/${script.seconds}s-script.txt`, text: `${scriptText(pitch, script, link)}\n` })),
  ];
}

/** What the assets zip holds, in the card's words. */
export function assetContents(pitch: Pitch): string[] {
  return [
    ...(pitch.media?.audio || pitch.media?.transcript || pitch.interview ? ['The founder interview'] : []),
    ...(pitch.media?.visuals.some(item => item.kind === 'video') ? ['Product videos'] : []),
    ...(pitch.shots.length ? ['All product shots'] : []),
    ...(pitch.logo || pitch.colors.length ? ['All logo and brand related files'] : []),
    'Scripts for 15, 30 and 90 second videos',
  ];
}

/** Captions for each platform, with the link and the #ad a paid post needs, and the visuals to post them with. */
export function socialKitFiles(invite: Invite, pitch: Pitch): KitFile[] {
  const link = linkText(invite, pitch);
  const hooks = resourcesFor(pitch)?.hooks ?? [];
  const about = aboutFor(pitch) ?? `${pitch.product} is on preorder now.`;
  const tag = `#${slugOf(pitch.product).replace(/-/g, '')}`;
  const caption = (index: number) => [hooks[index] ?? hooks[0], about].filter(Boolean).join(' ');
  const captions = [
    `${pitch.product} social media kit`,
    '',
    'TikTok',
    `${caption(0)} Link in bio. ${tag} #preorder #ad`,
    '',
    'Instagram',
    `${caption(1)}\n\nPreorder through the link in my bio. ${tag} #preorder #ad`,
    '',
    'YouTube Shorts',
    `${caption(2)} Preorder: ${link} ${tag} #ad`,
    '',
    `Your link: ${link}`,
    '',
  ].join('\n');
  return [
    { name: 'captions.txt', text: captions },
    ...pitch.shots.map((shot, index) => ({ name: `visuals/shot-${index + 1}${extensionOf(shot)}`, url: shot })),
    ...(pitch.logo ? [{ name: `visuals/logo${extensionOf(pitch.logo)}`, url: pitch.logo }] : []),
  ];
}

/** 254KB, 1.2MB: how the zip card writes a size. */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${+(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

/* ── Ending a partnership ─────────────────────────────────────────────────── */

/*
 * An account's partnership ends on the server (2026-11-16): its link stops
 * and the Founder sees it ended. Like the decisions, the sample keeps one it
 * ended for the visit.
 */
const endedKey = (invite: Invite) => `proovd:creator-invite:${invite.token}:ended`;
const heldEnded = new Set<string>();

export function hasEnded(invite: Invite, pitch: Pitch): boolean {
  if (invite.account) return matchOf(invite, pitch)?.state === 'ended';
  if (!invite.sample) return heldEnded.has(pitch.id);
  try {
    return (JSON.parse(window.sessionStorage.getItem(endedKey(invite)) ?? '[]') as string[]).includes(pitch.id);
  } catch {
    return !invite.practice && heldEnded.has(pitch.id);
  }
}

export async function endPartnership(invite: Invite, pitch: Pitch): Promise<void> {
  if (invite.account) {
    await endMatch(pitch.id);
    updateMatch(invite, pitch.id, { state: 'ended' });
    return;
  }
  // A practice run's is kept in its tab's storage alone, apart from the sample visit's.
  if (!invite.practice) heldEnded.add(pitch.id);
  if (!invite.sample) return;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(endedKey(invite)) ?? '[]') as string[];
    window.sessionStorage.setItem(endedKey(invite), JSON.stringify([...new Set([...saved, pitch.id])]));
  } catch { /* kept for this page only */ }
}

export const takeHeldEnded = (): string[] => {
  const out = [...heldEnded];
  heldEnded.clear();
  return out;
};
