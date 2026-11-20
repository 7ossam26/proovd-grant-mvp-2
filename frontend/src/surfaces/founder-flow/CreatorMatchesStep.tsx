/**
 * Choose your affiliates — the Founder's matches, one profile at a time.
 *
 * ── Where the profiles come from (2026-11-16) ──────────────────────────────
 * Proovd sets a Founder's affiliates while approving them for payment, each
 * with the share of every sale they would earn. This screen shows those
 * matches (`GET /api/founder/campaigns/:id/matches`) and saves the Founder's
 * Accept or Pass on each (`…/matches/:id/decision`). The affiliate answers the
 * same match from their side, and the partnership is on when both accepted.
 * An answer can be changed here until the affiliate ends the partnership.
 *
 * A Founder sees what the affiliate shows publicly — handle, channel, audience
 * and bio — and never a legal name or contact detail (§11).
 *
 * ── Their work and their numbers (2026-11-19) ──────────────────────────────
 * Admin chooses up to three of an affiliate's videos, episodes, posts and
 * pictures (pictures for one with nothing to link, like a university club),
 * and the numbers to weigh them by. They show one at a time, from the dots
 * under them (the user's pick of three sketches), each drawn as the
 * dashboard's Live Posts draw a post: the same card, the same parts, and one
 * shape for all of them, so nothing changes size (owner, 2026-11-19). Their
 * profile picture is not one of them. A video plays in its platform's own
 * player, in place. The numbers join the column beside the card.
 *
 * The sample six are the pitch demo's, at the `reference` campaign only. A real
 * campaign never shows them, and nothing chosen on the sample is sent anywhere.
 *
 * ── Nothing twice, and the profile by itself (2026-11-20) ──────────────────
 * A Founder was shown "Followers 61.9K" two times over: once from the
 * affiliate's audience, and once from a number typed under that same word. The
 * numbers are put together in one place now (`metricRows`), which says each
 * once. The profile itself (`MatchProfile`: the numbers, the card and their
 * words) is drawn apart from the screen's ways to answer, so Admin's picture of
 * what a Founder sees (`AffiliatePreview`) is this same profile, not a copy.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import { AFFILIATE_SUBTYPE_DEFINITIONS, CHANNEL_PLATFORMS, COMMUNITY_NAMES, CREATOR_CHANNEL_TILES, SHOWCASE_LIMITS, channelPlatformOf, compactAudience, hasShowcase, readVideoAddress, readingMinutes, type ChannelPlatform, type ShowcaseChannel, type ShowcaseCommunity, type ShowcaseMessage, type ShowcasePost, type ShowcaseVideo } from '@proovd/shared';
import { PostBody } from '../../components/PostBody.js';
import { motionLive } from '../../components/anim.js';
import { decideMatch, fetchMatches, requestMeeting, type FounderMatch } from '../founder/api.js';
import { OpenIcon } from '../founder/FounderHomeHead.js';
import { PlayTriangle, PodcastControls, playerAddress } from '../founder/FounderHomeLivePosts.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions, writeCreatorDecisions, type CreatorDecision, type CreatorMatch } from './creator-matches-reference.js';
// The Live Posts card's own styles, which the cards here are drawn with.
import '../founder/founder-home.css';
import './creator-matches.css';

/** How many of Admin's numbers the column holds, beside the audience and the share: as many as Admin can record. */
const MOST_STATS = SHOWCASE_LIMITS.stats;

/** What an audience is called on each channel; everything else has followers. */
const AUDIENCE_WORDS: Record<string, string> = {
  youtube: 'Subscribers',
  podcast: 'Listeners', podcast_host: 'Listeners',
  newsletter: 'Readers', newsletter_blog_operator: 'Readers',
  community: 'Members', community_owner: 'Members',
  course: 'Students', course_instructor: 'Students',
};

/** Each community's own colour, as its message card is drawn on, and the colour its mark takes there. */
const COMMUNITY_TONES: Record<ShowcaseCommunity, { ground: string; mark: string }> = {
  // Discord's is the dashboard's own message card's.
  discord: { ground: '#5966f2', mark: '#fff' },
  reddit: { ground: '#ff4500', mark: '#fff' },
  twitch: { ground: '#9742ff', mark: '#fff' },
  youtube: { ground: '#ff0015', mark: '#fff' },
  tiktok: { ground: '#000', mark: '#fff' },
  kick: { ground: '#53fc18', mark: '#000' },
  instagram: { ground: '#df2c70', mark: '#fff' },
  x: { ground: '#000', mark: '#fff' },
};

/** Another platform they are on: what it is called, and what its audience is. */
const PLATFORM_WORDS_OF: Record<ChannelPlatform, { name: string; audience: string }> = {
  youtube: { name: 'YouTube', audience: 'subscribers' },
  tiktok: { name: 'TikTok', audience: 'followers' },
  instagram: { name: 'Instagram', audience: 'followers' },
  x: { name: 'X', audience: 'followers' },
  twitch: { name: 'Twitch', audience: 'followers' },
  kick: { name: 'Kick', audience: 'followers' },
  reddit: { name: 'Reddit', audience: 'members' },
  discord: { name: 'Discord', audience: 'members' },
  podcast: { name: 'Podcast', audience: 'listeners' },
  website: { name: 'Website', audience: 'readers' },
};
/** The marks drawn from a community's own file, in its own colour. */
const BRAND_MARKS: Record<string, string> = { x: '#000', twitch: '#9742ff', kick: '#1fb80e', reddit: '#ff4500', discord: '#5966f2' };
/** As many numbers as the column beside the card holds. */
const MOST_ROWS = 6;

/** The stored value is the tile the affiliate confirmed, or the type Proovd recorded for them. */
const channelOf = (platform: string | null): string =>
  CREATOR_CHANNEL_TILES.find(tile => tile.id === platform)?.label
  ?? AFFILIATE_SUBTYPE_DEFINITIONS.find(subtype => subtype.id === platform)?.label
  ?? '';

/** One of this campaign's matches, as the profile screen draws it. */
export function matchCreator(match: FounderMatch, index: number): CreatorMatch {
  return {
    id: match.associationId,
    name: match.handle || `Affiliate ${index + 1}`,
    handle: channelOf(match.platform),
    // Their profile picture, when Proovd has one; the screen draws their initial otherwise.
    avatar: match.photo ?? '', portrait: match.photo ?? '',
    // `250000` → `250K`, `184K followers` → `184K`: the channel supplies the word.
    followers: compactAudience(match.audience) || '—', reach: '—', engagement: '—',
    bio: match.bio || match.niche || 'This affiliate has not added a bio yet.',
    socials: [],
    ...(match.decision ? { decision: match.decision === 'accept' ? 'accepted' as const : 'passed' as const } : {}),
    share: match.percent,
    theirAnswer: match.affiliateDecision,
    audienceWord: AUDIENCE_WORDS[match.platform ?? ''] ?? 'Followers',
    ...(match.handle ? { profile: { platform: match.platform, handle: match.handle.startsWith('@') ? match.handle : `@${match.handle}`, url: match.profileUrl ?? null } } : {}),
    ...(match.showcase && hasShowcase(match.showcase) ? { showcase: match.showcase } : {}),
  };
}

/* ── Their numbers, each said once (2026-11-20) ───────────────────────────── */

/** One number in the column beside the card, and what it counts. */
export interface MetricRow { label: string; value: string }

/** The general words for an audience, one of each. A number under one of them says their audience again. */
const AUDIENCE_NOUNS = ['follower', 'subscriber', 'listener', 'reader', 'member', 'student'];
const SHARE_LABEL = 'Their share';

/** A label as it is compared: without the spaces around it, runs of them within it, or its capitals. */
const plain = (label: string): string => label.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Whether a number's label is a general word for an audience: `Followers`, `subscribers`, `Total members`,
 * `Follower count`. The first number a Founder reads is the affiliate's audience, under one of these words, so a
 * second number under one of them says it again. Admin asks this of a label before it saves a number.
 */
export function repeatsAudience(label: string): boolean {
  return AUDIENCE_NOUNS.includes(plain(label).replace(/^total /, '').replace(/ count$/, '').replace(/s$/, ''));
}

/** A link as it is compared: without `https://`, `www.`, a closing slash, what follows a `?` or a `#`, or its capitals. */
const bareLink = (raw: string | null | undefined): string =>
  (raw ?? '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();

/** The platform their own channel is on: the one on record where that names a platform, else the one their link is on. */
function ownPlatform(creator: CreatorMatch): ChannelPlatform | null {
  const recorded = creator.profile?.platform;
  if (recorded && (CHANNEL_PLATFORMS as readonly string[]).includes(recorded)) return recorded as ChannelPlatform;
  return creator.profile?.url ? channelPlatformOf(creator.profile.url) : null;
}

/**
 * The other platforms they are on, each once: never their own channel again (the same platform at the same link),
 * and no link twice. Their marks under their name and their audiences there are both drawn from these.
 */
function otherChannels(creator: CreatorMatch): ShowcaseChannel[] {
  const own = ownPlatform(creator);
  const ownLink = bareLink(creator.profile?.url);
  const seen = new Set<string>();
  return (creator.showcase?.channels ?? []).filter(channel => {
    const link = bareLink(channel.url);
    if (!link || seen.has(link) || (link === ownLink && channel.platform === own)) return false;
    seen.add(link);
    return true;
  });
}

/**
 * Whether a number's label says their audience again: the word the first number is under, a general word for an
 * audience, or one of those after the name of their own platform (`TikTok followers`, for a channel on TikTok).
 */
function namesAudience(label: string, word: string, own: ChannelPlatform | null): boolean {
  if (plain(label) === plain(word) || repeatsAudience(label)) return true;
  if (!own) return false;
  const platform = `${PLATFORM_WORDS_OF[own].name.toLowerCase()} `;
  const rest = plain(label).replace(/^total /, '');
  return rest.startsWith(platform) && repeatsAudience(rest.slice(platform.length));
}

/**
 * The numbers beside an affiliate's card, top to bottom: their audience, their audience on each other platform,
 * what Admin recorded of them, and their share. Nothing is said twice (owner, 2026-11-20): a recorded number that
 * names their audience again is left out, so is another platform that is their own channel again, and no two rows
 * have the same label, where the first to say it keeps it. A sample profile keeps the reference's own three.
 */
export function metricRows(creator: CreatorMatch): MetricRow[] {
  if (creator.share == null) return [
    { label: 'Followers', value: compactAudience(creator.followers) || creator.followers },
    { label: 'Reach', value: creator.reach },
    { label: 'Engagement', value: creator.engagement },
  ];
  const word = creator.audienceWord ?? 'Followers';
  const own = ownPlatform(creator);
  // The first and the last rows are always there, so their labels are spoken for. A row with half of it empty is none.
  const taken = new Set([plain(word), plain(SHARE_LABEL)]);
  const once = (rows: MetricRow[]): MetricRow[] => rows.filter(row => {
    const said = plain(row.label);
    if (!said || !row.value || taken.has(said)) return false;
    taken.add(said);
    return true;
  });
  // Their audience on each of the other platforms they are on, where Admin recorded it.
  const elsewhere = once(otherChannels(creator).map((channel): MetricRow => ({
    label: `${PLATFORM_WORDS_OF[channel.platform].name} ${PLATFORM_WORDS_OF[channel.platform].audience}`,
    value: compactAudience(channel.audience) || (channel.audience ?? '').trim(),
  })));
  // What Admin recorded of them: average views, engagement, how often they post, or a club's own numbers.
  const recorded = once((creator.showcase?.stats ?? [])
    .filter(stat => !namesAudience(stat.label, word, own))
    .map((stat): MetricRow => ({ label: stat.label.trim(), value: stat.value.trim() })));
  return [
    { label: word, value: compactAudience(creator.followers) || creator.followers },
    ...elsewhere,
    ...recorded.slice(0, Math.max(0, Math.min(MOST_STATS, MOST_ROWS - 2 - elsewhere.length))),
    { label: SHARE_LABEL, value: `${creator.share}%` },
  ];
}

/* ── Their work, as the dashboard's Live Posts cards ──────────────────────── */

type Slide =
  | { kind: 'video'; video: ShowcaseVideo; number: number }
  | { kind: 'post'; post: ShowcasePost; number: number }
  | { kind: 'message'; message: ShowcaseMessage; number: number }
  | { kind: 'picture'; src: string; caption: string; number: number };

/**
 * What tells one piece from another as the list of them changes: a video or a post by its address, a message or a
 * picture by its place, since their words and the picture itself can change while they stand where they did.
 */
const pieceId = (slide: Slide): string =>
  slide.kind === 'video' ? `video ${slide.video.url}` : slide.kind === 'post' ? `post ${slide.post.url}` : `${slide.kind} ${slide.number}`;

/** `2026-06-23T15:00:00Z` → `Jun 23, 2026`, as the dashboard's post card dates one. */
const postDate = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const PLATFORM_WORDS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', spotify: 'Spotify', apple: 'Apple Podcasts' };
/** A podcast's piece of work is an episode, heard, where the rest are videos, watched. */
const isHeard = (platform: string): boolean => platform === 'spotify' || platform === 'apple';
/** What one of their pieces of work is called. */
const pieceWord = (platform: string): string => (isHeard(platform) ? 'Episode' : 'Video');
/** A photo under this many pixels each way is too small to fill the card: it would only blur. */
const SMALL_PHOTO = 240;
/** How long a piece shows before the next one does, where they play by themselves: the campaign page's own six and a half seconds. */
const PIECE_MS = 6500;
/** Where the lines standing for a post's text sit on its card, as the dashboard's post card draws them. */
const POST_LINES = [385.5, 420.5, 456.5];

const YOUTUBE_OWN_STILL = /^https:\/\/i\.ytimg\.com\/vi\/([\w-]{11})\//;

/**
 * A video's still, best first. The one on record for a YouTube video is its
 * small one, which has black bands above and below; YouTube has a large one
 * without them for most videos, and a tall one for a Short. Each is tried in
 * turn, and the one on record is what is left.
 */
function stillsOf(video: ShowcaseVideo, tall: boolean): string[] {
  if (!video.thumbnail) return [];
  const id = YOUTUBE_OWN_STILL.exec(video.thumbnail)?.[1];
  if (!id) return [video.thumbnail];
  const own = (name: string) => `https://i.ytimg.com/vi/${id}/${name}.jpg`;
  return [...(tall ? [own('oardefault')] : []), own('hq720'), video.thumbnail];
}

/** A still filling its card, cropped to it as the dashboard crops a video's. */
function Still({ sources }: { sources: string[] }) {
  const [at, setAt] = useState(0);
  const last = sources.length - 1;
  const src = sources[Math.min(at, last)]!;
  const next = () => setAt(now => Math.min(now + 1, last));
  return <img
    className="creator-matches__fill"
    // YouTube's small still carries black bands above and below: it is drawn larger, so they fall outside the card.
    data-banded={/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:hq|sd)default\.jpg$/.test(src) || undefined}
    src={src}
    alt=""
    draggable="false"
    onError={next}
    // For a still it does not have, YouTube answers with a grey placeholder 120 px wide.
    onLoad={event => { if (at < last && event.currentTarget.naturalWidth <= 120) next(); }}
  />;
}

/**
 * What an affiliate has to show a Founder, one piece at a time, from the marks
 * and the arrows under it. Each is drawn as the dashboard's Live Posts draw a post, with that
 * card's own parts and in its exact shape (376 × 556.5), so nothing changes
 * size as they flip (owner, 2026-11-19): a video's still edge to edge under the
 * play mark, then its platform's player in the same card; an episode's art over
 * the player's controls, then its platform's player in their place; a post as
 * a page, which opens whole to read; a picture edge to edge.
 *
 * Their profile picture is not one of the pieces (owner, 2026-11-19). It
 * stands in the card only for an affiliate with nothing to show yet.
 */
function ProfileMedia({ creator }: { creator: CreatorMatch }) {
  const slides = useMemo<Slide[]>(() => [
    ...(creator.showcase?.videos ?? []).map((video, at): Slide => ({ kind: 'video', video, number: at + 1 })),
    ...(creator.showcase?.posts ?? []).map((post, at): Slide => ({ kind: 'post', post, number: at + 1 })),
    ...(creator.showcase?.messages ?? []).map((message, at): Slide => ({ kind: 'message', message, number: at + 1 })),
    ...(creator.showcase?.pictures ?? []).map((src, at): Slide => ({ kind: 'picture', src, caption: creator.showcase?.captions?.[at] ?? '', number: at + 1 })),
  ], [creator.showcase]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  // A post being read, whole, over the page.
  const [reading, setReading] = useState<ShowcasePost | null>(null);
  const [small, setSmall] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const came = useRef(0);
  // The pieces themselves changed under it, as they do where Admin is setting them: it starts again from the first.
  // A change within one (a message's words, what is written on a picture, anything else on the profile) leaves the
  // piece that was showing where it is, playing or not.
  const pieces = slides.map(pieceId).join('\n');
  const [had, setHad] = useState(pieces);
  if (had !== pieces) {
    setHad(pieces);
    setAt(0);
    setPlaying(false);
    setReading(null);
    came.current = 0;
  }
  const slide: Slide | undefined = slides[Math.min(at, slides.length - 1)];
  const many = (kind: Slide['kind']) => slides.filter(item => item.kind === kind).length;
  const videos = many('video');
  const postCount = many('post');
  const pictures = many('picture');
  const messageCount = many('message');

  const show = (next: number) => {
    const to = (next + slides.length) % slides.length;
    if (to === at) return;
    came.current = to > at ? 1 : -1;
    setPlaying(false);
    setAt(to);
  };

  // Each one slides in a little from the side it came from (GSAP); with nothing moving it is simply there.
  useLayoutEffect(() => {
    const node = frame.current?.firstElementChild;
    const gsap = motionLive() ? (window as unknown as { gsap?: { fromTo: (target: Element, from: object, to: object) => unknown } }).gsap : undefined;
    if (!came.current || !node || !gsap) return;
    gsap.fromTo(node, { autoAlpha: 0, xPercent: 5 * came.current }, { autoAlpha: 1, xPercent: 0, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
  }, [at]);

  const label = (item: Slide): string =>
    item.kind === 'video' ? `${pieceWord(item.video.platform)} ${item.number}${videos > 1 ? ` of ${videos}` : ''}`
      : item.kind === 'post' ? `Post ${item.number}${postCount > 1 ? ` of ${postCount}` : ''}`
        : item.kind === 'message' ? `Message ${item.number}${messageCount > 1 ? ` of ${messageCount}` : ''}`
          : `Picture ${item.number}${pictures > 1 ? ` of ${pictures}` : ''}`;

  // As the campaign page's player does, it goes through their work by itself: the piece showing fills its mark over
  // six and a half seconds, then the next one shows. It holds still while a video plays or a post is read, while the
  // pointer or the keyboard is on the card or the control, while the window is hidden, and once it is paused.
  const pill = useRef<HTMLDivElement>(null);
  const [auto, setAuto] = useState(true);
  const canPlay = slides.length > 1 && motionLive();
  const holding = useRef({ auto, playing, reading: reading !== null });
  holding.current = { auto, playing, reading: reading !== null };
  useEffect(() => {
    const target = pill.current?.querySelector<HTMLElement>('[aria-current="true"] .creator-matches__dot-fill');
    if (!canPlay || !target || typeof target.animate !== 'function') return;
    const fill = target.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: PIECE_MS, easing: 'linear', fill: 'forwards' });
    fill.pause();
    let over = false;
    const timer = window.setInterval(() => {
      if (over) return;
      const now = holding.current;
      const held = !now.auto || now.playing || now.reading || document.hidden
        || !!frame.current?.matches(':hover') || !!pill.current?.matches(':hover')
        || !!frame.current?.contains(document.activeElement) || !!pill.current?.contains(document.activeElement);
      if (held) {
        if (fill.playState === 'running') fill.pause();
      } else if (fill.playState === 'finished') {
        over = true;
        show(at + 1);
      } else if (fill.playState !== 'running') fill.play();
    }, 200);
    return () => {
      over = true;
      window.clearInterval(timer);
      fill.cancel();
    };
    // A new piece starts its own fill, and so does a new list of them; `show` is this render's, for this piece.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, canPlay, pieces]);

  // Nothing of theirs to show yet: their own picture stands in the card, in the same shape.
  if (!slide) {
    const photo = creator.portrait || creator.avatar;
    return <div className="creator-matches__portrait" data-slide="photo">
      <div className="creator-matches__card home-live__media" data-small={(photo && small) || undefined} data-empty={!photo || undefined}>
        {photo
          ? <img
              className="creator-matches__fill"
              src={photo}
              alt={creator.name}
              draggable="false"
              // A small picture (TikTok gives a profile picture 100 px across) is drawn as a round one, not stretched.
              onLoad={event => setSmall(event.currentTarget.naturalWidth < SMALL_PHOTO && event.currentTarget.naturalHeight < SMALL_PHOTO)}
            />
          : <span className="creator-matches__portrait-initials" aria-label={`No photo available for ${creator.name}`}>{creator.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
      </div>
    </div>;
  }

  let inside;
  let shape: string = slide.kind;
  if (slide.kind === 'picture') {
    inside = <div key={slide.src.slice(-48)} className="creator-matches__card home-live__media">
      <img className="creator-matches__fill" src={slide.src} alt={`${creator.name}, picture ${slide.number}`} draggable="false" />
      {/* Words written on it, as the dashboard's club card has: white, across a shade at its top. */}
      {slide.caption ? <>
        <span className="home-live__shade" />
        <span className="creator-matches__on-ground home-live__on-photo">{slide.caption}</span>
      </> : null}
    </div>;
  } else if (slide.kind === 'message') {
    // The dashboard's message card: the community's mark on its own colour, then, on the page under it, their
    // picture there, the name it was posted under and its words. One with an address of its own opens there.
    const { message } = slide;
    const where = COMMUNITY_NAMES[message.community];
    const tone = COMMUNITY_TONES[message.community];
    const face = <>
      <span className="creator-matches__community-mark" style={{ '--mark': `url(/assets/community/${message.community}.svg)` } as CSSProperties} aria-hidden="true" />
      <span className="home-live__discord-panel" />
      {message.photo ? <img className="home-live__discord-avatar" src={message.photo} alt="" draggable="false" /> : null}
      {message.username ? <span className="creator-matches__message-name" data-alone={!message.photo || undefined}>{message.username}</span> : null}
      <span className="creator-matches__message-text" data-long={message.text.length > 150 || undefined} data-first={(!message.photo && !message.username) || undefined}>“{message.text}”</span>
    </>;
    const card = 'creator-matches__card home-live__media home-live__media--discord';
    const look = { '--community': tone.ground, '--on-community': tone.mark } as CSSProperties;
    inside = message.url
      ? <a key={`${message.community}:${message.text.slice(0, 48)}`} className={card} data-kind="message" style={look} href={message.url} target="_blank" rel="noopener noreferrer" aria-label={`${message.username ?? 'Their'} post on ${where}, opens in a new tab`}>{face}</a>
      : <div key={`${message.community}:${message.text.slice(0, 48)}`} className={card} data-kind="message" style={look} role="group" aria-label={`Message on ${where}`}>{face}</div>;
  } else if (slide.kind === 'post') {
    // The dashboard's post card: its title large, its date, and lines standing for its text. Pressed, it opens whole to read.
    const { post } = slide;
    const date = postDate(post.publishedAt);
    inside = <button key={post.url} type="button" className="creator-matches__card home-live__media home-live__media--outlined" aria-label={`Read ${post.title}`} onClick={() => setReading(post)}>
      <span className="creator-matches__post-head">
        <span className="creator-matches__post-title">{post.title}</span>
        {date ? <span className="creator-matches__post-date">{date}</span> : null}
      </span>
      {POST_LINES.map(top => <span key={top} className="home-live__line" style={{ '--ly': top } as CSSProperties} />)}
      <span className="creator-matches__post-read">Read the post · {readingMinutes(post.body)} min</span>
    </button>;
  } else {
    const { video } = slide;
    const address = readVideoAddress(video.url);
    const name = video.title ?? `${PLATFORM_WORDS[video.platform] ?? ''} ${pieceWord(video.platform).toLowerCase()} ${slide.number}`.trim();
    const sources = stillsOf(video, address?.tall ?? false);
    const player = playing && address?.embed
      ? <iframe
          className="creator-matches__player"
          data-platform={video.platform}
          src={playerAddress(address.embed, video.platform)}
          title={name}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      : null;
    if (isHeard(video.platform)) {
      // The dashboard's podcast card: the episode's art over the player's controls. Played, its platform's own player stands in their place.
      shape = 'episode';
      const face = <>
        <span className="home-live__cover">
          {sources.length > 0 ? <Still key={video.url} sources={sources} /> : <span className="creator-matches__blank"><ChannelLogo platform={video.platform} /></span>}
        </span>
        {player ?? <PodcastControls />}
      </>;
      const card = 'creator-matches__card home-live__media home-live__media--outlined';
      inside = player
        ? <div key={video.url} className={card} data-kind="episode" data-platform={video.platform} data-playing="true">{face}</div>
        : address?.embed
          ? <button key={video.url} type="button" className={card} data-kind="episode" data-platform={video.platform} aria-label={`Play ${name}`} onClick={() => setPlaying(true)}>{face}</button>
          : <a key={video.url} className={card} data-kind="episode" data-platform={video.platform} href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}, in a new tab`}>{face}</a>;
    } else {
      // The dashboard's video card: the still edge to edge under the play mark. Played, its platform's own player fills the card.
      const face = sources.length > 0
        ? <Still key={video.url} sources={sources} />
        // One with no still of its own is named on the card's dark ground, as a photo's title is set on its shade.
        : <span className="creator-matches__on-ground home-live__on-photo">{name}</span>;
      const card = 'creator-matches__card home-live__media';
      inside = player
        ? <div key={video.url} className={card} data-kind="video" data-playing="true">{player}</div>
        : address?.embed
          ? <button key={video.url} type="button" className={card} data-kind="video" aria-label={`Play ${name}`} onClick={() => setPlaying(true)}>{face}<PlayTriangle /></button>
          : <a key={video.url} className={card} data-kind="video" href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}, in a new tab`}>
              {face}
              <span className="creator-matches__open-mark" aria-hidden="true"><OpenIcon /></span>
            </a>;
    }
  }

  return <>
    <div className="creator-matches__portrait" ref={frame} data-slide={shape}>
      {inside}
    </div>
    {slides.length > 1 && <div
      className="creator-matches__dots"
      role="group"
      aria-label={`${creator.name}’s work`}
      onKeyDown={event => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        show(at + (event.key === 'ArrowRight' ? 1 : -1));
      }}
    >
      {/* The campaign page's own control for its media (Main.dc.html, `.cp-controls`): a pale pill of small dots, the
          one showing drawn as a bar that fills while it plays, and a way to pause. A way back and a way on stand at
          its ends (owner, 2026-11-19), drawn as its own buttons are. */}
      <div className="creator-matches__pill" ref={pill}>
        <button type="button" className="creator-matches__pill-step" aria-label="Show the one before" onClick={() => show(at - 1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14.5 5-7 7 7 7" /></svg>
        </button>
        {slides.map((item, number) => <button
          type="button"
          key={number}
          className="creator-matches__dot"
          aria-label={`Show ${label(item).toLowerCase()}`}
          aria-current={number === at ? 'true' : undefined}
          onClick={() => show(number)}
        ><span className="creator-matches__dot-fill" aria-hidden="true" /></button>)}
        <button type="button" className="creator-matches__pill-step" aria-label="Show the next one" onClick={() => show(at + 1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9.5 5 7 7-7 7" /></svg>
        </button>
        {canPlay ? <button type="button" className="creator-matches__pill-step" aria-label={auto ? 'Pause the slideshow' : 'Play the slideshow'} onClick={() => setAuto(now => !now)}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={auto ? 'M6 4h4v16H6zm8 0h4v16h-4z' : 'M7 4v16l13-8z'} /></svg>
        </button> : null}
      </div>
      {/* Which piece is showing, for a screen reader alone: nothing is written under the dots (owner, 2026-11-20), and
          a title is on its card already. Said aloud only while it stands still: a piece every few seconds is not read out. */}
      <p className="sr-only" aria-live={canPlay && auto ? 'off' : 'polite'}>{label(slide)}</p>
    </div>}
    {/* A post, whole, to read and scroll through without leaving the page. */}
    <Dialog.Root open={reading !== null} onOpenChange={open => { if (!open) setReading(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="creator-matches-dialog__overlay" />
        <Dialog.Content className="creator-matches-reader" aria-describedby={undefined}>
          {reading ? <>
            <div className="creator-matches-reader__top">
              <p>{[reading.site, postDate(reading.publishedAt), `${readingMinutes(reading.body)} min read`].filter(Boolean).join(' · ')}</p>
              <Dialog.Close className="creator-matches-reader__close">Close</Dialog.Close>
            </div>
            <Dialog.Title className="creator-matches-reader__title">{reading.title}</Dialog.Title>
            <p className="creator-matches-reader__by">By {creator.name}</p>
            {reading.cover ? <img className="creator-matches-reader__cover" src={reading.cover} alt="" /> : null}
            <PostBody body={reading.body} className="creator-matches-reader__body" />
            <a className="creator-matches-reader__open" href={reading.url} target="_blank" rel="noopener noreferrer">
              {reading.cut ? 'Read the rest on their blog' : 'Open it on their blog'}<OpenIcon />
            </a>
          </> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}

/** Each channel's own mark, where it has one; a web link's globe for the rest (2026-11-17). */
function ChannelLogo({ platform }: { platform: string | null }) {
  if (platform === 'instagram') return <img src="/assets/social-instagram.svg" alt="" />;
  if (platform === 'tiktok') return <img src="/assets/community/tiktok.svg" className="creator-matches__tiktok" alt="" />;
  if (platform === 'youtube') return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0000" /><path d="m10 9 5.5 3-5.5 3z" fill="#fff" /></svg>;
  // A community's own mark, from its own file, in its own colour.
  const brand = platform ? BRAND_MARKS[platform] : undefined;
  if (brand) return <span className="creator-matches__brand-mark" style={{ '--mark': `url(/assets/community/${platform}.svg)`, '--brand': brand } as CSSProperties} />;
  if (platform === 'podcast' || platform === 'podcast_host' || platform === 'spotify' || platform === 'apple') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#8a4dff" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
  return <img src="/assets/social-website.svg" alt="" />;
}

/**
 * One affiliate as a Founder sees them: their numbers, their work one card at a time, and their name, where they
 * are found and their words. The screen draws it with its ways to answer and to ask for a call. Admin's picture of
 * what a Founder sees (`AffiliatePreview`) draws this same profile with neither, so what the screen shows and what
 * Admin is shown of it cannot come apart.
 */
export function MatchProfile({ creator, nameAs: Name = 'h1', call, children }: {
  creator: CreatorMatch;
  /** What their name is set as: the page's heading on the screen, plain words where the profile is a picture of it. */
  nameAs?: 'h1' | 'p';
  /** The way to ask for a call, at the end of the row of their marks. */
  call?: ReactNode;
  /** What stands under their words: the two answers, and what is said under those. */
  children?: ReactNode;
}) {
  const nameId = useId();
  const metrics = metricRows(creator);
  // Where they are found, as marks under their name.
  const channels: { key: string; platform: string | null; url: string | null; label: string }[] = creator.profile
    ? [
        { key: 'own', platform: creator.profile.platform, url: creator.profile.url, label: `${creator.profile.handle} on ${creator.handle || 'their channel'}` },
        // The other platforms Admin recorded for them, each by its own mark, and none of them twice.
        ...otherChannels(creator).map(channel => ({ key: channel.url, platform: channel.platform as string, url: channel.url as string | null, label: `${creator.name} on ${PLATFORM_WORDS_OF[channel.platform].name}` })),
      ]
    : [];

  return <div className="creator-matches__profile">
    <dl className="creator-matches__metrics" data-rows={metrics.length > 3 ? metrics.length : undefined}>
      {metrics.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd style={{ '--chars': Math.max(value.length, 4) } as CSSProperties}>{value}</dd></div>)}
    </dl>
    {/* What they have to show, one card at a time: a new affiliate opens on their first piece again. */}
    <ProfileMedia key={creator.id} creator={creator} />
    <article className="creator-matches__details" aria-labelledby={nameId}>
      <Name id={nameId} className="creator-matches__name">{creator.name}</Name>
      {/* A sample profile keeps its handle under its name; a real one's name is its handle already. */}
      {creator.profile ? null : <p className="creator-matches__handle">{creator.handle}</p>}
      <div className="creator-matches__links">
        <div className="creator-matches__socials">
          {creator.socials.map(social => <a href={social.url} key={social.platform} target="_blank" rel="noreferrer" aria-label={`${creator.name} on ${social.platform === 'instagram' ? 'Instagram' : 'TikTok'}`}>
            <img src={social.platform === 'instagram' ? '/assets/social-instagram.svg' : '/assets/community/tiktok.svg'} className={social.platform === 'tiktok' ? 'creator-matches__tiktok' : undefined} alt="" />
          </a>)}
          {/* Where they are found: each channel's own mark and nothing more, opening their profile there (owner, 2026-11-19). */}
          {channels.map(channel => channel.url
            ? <a key={channel.key} href={channel.url} target="_blank" rel="noopener noreferrer" aria-label={`${channel.label}, opens in a new tab`}><ChannelLogo platform={channel.platform} /></a>
            : <span key={channel.key} role="img" aria-label={channel.label}><ChannelLogo platform={channel.platform} /></span>)}
        </div>
        {call}
      </div>
      <p className="creator-matches__bio">{creator.bio}</p>
      {children}
    </article>
  </div>;
}

export function CreatorMatchesStep() {
  const { campaignId = '' } = useParams();
  return <FlowPage pageId="creator-matches" param={campaignId}><MatchesLoader key={campaignId} campaignId={campaignId} /></FlowPage>;
}

function MatchesLoader({ campaignId }: { campaignId: string }) {
  const { leave, leaveToPage } = useFlowNav();
  const sample = PITCH_DEMO && campaignId === 'reference';
  const [creators, setCreators] = useState<CreatorMatch[] | null>(sample ? REFERENCE_CREATOR_MATCHES : null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (sample) return;
    let active = true;
    setError('');
    // A partnership the affiliate ended is over, so it is not offered again here.
    fetchMatches(campaignId).then(({ matches }) => {
      if (active) setCreators(matches.filter(match => match.state !== 'ended').map(matchCreator));
    }).catch(() => { if (active) setError('We couldn’t load your matches. Please try again.'); });
    return () => { active = false; };
  }, [campaignId, attempt, sample]);

  const save = useCallback(async (creator: CreatorMatch, next: CreatorDecision) => {
    const { match } = await decideMatch(campaignId, creator.id, next === 'accepted' ? 'accept' : 'pass');
    // The answer comes back with the affiliate's own, in case they answered meanwhile.
    setCreators(list => list?.map((item, index) => (item.id === creator.id ? matchCreator(match, index) : item)) ?? list);
  }, [campaignId]);

  // The matches close the setup flow. The pitch build goes on to the homepage's practice run, where the
  // letter's "Begin Tour" was heading; a production build to the dashboard's own first run, which the
  // `password` address hands over to.
  const finish = () => (PITCH_DEMO ? leave(founderPracticePath(campaignId), 1) : leaveToPage('password'));

  if (!creators?.length) return <section className="creator-matches creator-matches--status" data-page-stage>
    <h1>{error ? 'Your matches couldn’t load' : creators ? 'Your creator matches are on their way.' : 'Loading your creator matches…'}</h1>
    {error && <p role="alert">{error}</p>}
    {error ? <button onClick={() => setAttempt(value => value + 1)}>Try again</button> : creators && <button onClick={finish}>Continue to dashboard</button>}
    <button onClick={() => leaveToPage('live', -1)}>Back</button>
  </section>;

  return <CreatorMatchesScreen campaignId={campaignId} creators={creators} demo={sample} {...(sample ? {} : { onDecide: save })} onFinalize={finish} onBack={() => leaveToPage('live', -1)} />;
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={direction === 'left' ? 'M24 14H4m9-9-9 9 9 9' : 'M4 14h20m-9-9 9 9-9 9'} /></svg>;
}

/**
 * What the affiliate has said that the Founder needs told, in a line under the Founder's own buttons: that they
 * passed. One who has not answered yet says nothing (owner, 2026-11-19), and neither does one who accepted (owner,
 * 2026-11-20).
 */
function theirAnswerLine(creator: CreatorMatch): string | null {
  return creator.theirAnswer === 'pass' ? `${creator.name} passed on this campaign.` : null;
}

export function CreatorMatchesScreen({ campaignId, creators, demo, onDecide, onFinalize, onBack }: {
  campaignId: string; creators: CreatorMatch[]; demo: boolean;
  /** Saves a real answer. Without it — and outside the demo — the profiles are read-only. */
  onDecide?: (creator: CreatorMatch, next: CreatorDecision) => Promise<void>;
  onFinalize: () => void; onBack?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, CreatorDecision>>(() => ({
    ...Object.fromEntries(creators.filter(creator => creator.decision).map(creator => [creator.id, creator.decision!])),
    ...(demo ? readCreatorDecisions(campaignId) : {}),
  }));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const finishSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(finishSoon.current), []);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'call' | null>(null);
  const [message, setMessage] = useState('');
  const creator = creators[index]!;
  const decision = decisions[creator.id];
  const accepted = creators.filter(item => decisions[item.id] === 'accepted').length;
  const canDecide = demo || !!onDecide;

  function select(next: number) {
    if (saving.current) return;
    setIndex(Math.max(0, Math.min(creators.length - 1, next)));
    setError(''); setNotice('');
  }
  async function decide(next: CreatorDecision) {
    if (!canDecide || saving.current) return;
    if (decisions[creator.id] === next) { setDialog(null); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      if (!demo) await onDecide!(creator, next);
      const updated = { ...decisions, [creator.id]: next };
      if (demo) writeCreatorDecisions(campaignId, updated);
      setDecisions(updated); setDialog(null);
      setNotice(next === 'accepted' ? `You accepted ${creator.name}.` : `You passed on ${creator.name}.`);
      // The answer that leaves none of them waiting, an accept or a pass, goes on by itself (owner, 2026-11-17 and
      // 2026-11-19): a beat after the confirmation shows, rather than leaving the Founder to find Finalize. Changing
      // an answer once all are in does not: that is a correction, not the last of them.
      if (creators.some(item => !decisions[item.id]) && creators.every(item => updated[item.id])) finishSoon.current = setTimeout(onFinalize, 900);
      else if (index < creators.length - 1) setIndex(index + 1);
    } catch { setError('We couldn’t save your choice. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  async function sendMeeting() {
    if (demo || saving.current || !message.trim()) return;
    saving.current = true; setBusy(true); setError('');
    try {
      await requestMeeting(campaignId, creator.id, message.trim());
      setDialog(null); setMessage(''); setNotice('Your call request has been sent.');
    } catch { setError('We couldn’t send your request. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  }

  return <section className="creator-matches" data-page-stage aria-label="Choose your creators">
    <div className="creator-matches__canvas">
      <header className="creator-matches__finish">
        <p aria-live="polite">{accepted} / {creators.length} Creators Accepted</p>
        <button type="button" disabled={busy} onClick={onFinalize}>Finalize</button>
      </header>

      <MatchProfile
        creator={creator}
        call={<button type="button" className="creator-matches__call" onClick={() => { setDialog('call'); setError(''); }} disabled={busy}>Schedule a call</button>}
      >
        <div className="creator-matches__actions">
          <button type="button" className="creator-matches__pass" disabled={busy || !canDecide} aria-pressed={decision === 'passed'} onClick={() => void decide('passed')}>{decision === 'passed' ? 'Passed' : 'Pass'}</button>
          <button type="button" className="creator-matches__accept" disabled={busy || !canDecide} aria-pressed={decision === 'accepted'} onClick={() => void decide('accepted')}>{decision === 'accepted' ? 'Accepted' : 'Accept'}</button>
        </div>
        <div className="creator-matches__notices">
          {creator.share != null && theirAnswerLine(creator) && <p className="creator-matches__notice">{theirAnswerLine(creator)}</p>}
          {error && !dialog && <p className="creator-matches__notice" role="alert">{error}</p>}
          {notice && <p className="creator-matches__notice" role="status">{notice}</p>}
        </div>
      </MatchProfile>
      {/* The profiles to go through sit under the one showing; the count and Finalize above it (owner, 2026-11-19). */}
      <nav className="creator-matches__nav" aria-label="Creator profiles">
        <button className="creator-matches__previous" type="button" disabled={index === 0 || busy} onClick={() => select(index - 1)}><Arrow direction="left" />Previous</button>
        <div className="creator-matches__avatars">
          {creators.map((item, number) => <button type="button" key={item.id} className="creator-matches__avatar" data-decision={decisions[item.id]} aria-description={decisions[item.id] === 'accepted' ? 'Accepted' : decisions[item.id] === 'passed' ? 'Passed' : undefined} aria-label={`View ${item.name}`} aria-current={number === index ? 'true' : undefined} disabled={busy} onClick={() => select(number)}>
            {item.avatar ? <img src={item.avatar} alt="" draggable="false" /> : <span className="creator-matches__initials" aria-hidden="true">{item.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
          </button>)}
        </div>
        <button className="creator-matches__next" type="button" disabled={index === creators.length - 1 || busy} onClick={() => select(index + 1)}>Next<Arrow direction="right" /></button>
      </nav>
    </div>
    {onBack && <button type="button" className="creator-matches__back" aria-label="Back to affiliate parade" disabled={busy} onClick={onBack}><Arrow direction="left" />Back</button>}
    <Dialog.Root open={dialog !== null} onOpenChange={open => { if (!open && !busy) { setDialog(null); setError(''); } }}>
      <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className="creator-matches-dialog">
        <Dialog.Title>Schedule a call</Dialog.Title>
        {dialog === 'call' && <Dialog.Description>{demo ? 'This reference profile has no booking link. Call requests become available when a creator is connected to your campaign.' : `Send a call request for ${creator.name}. Proovd will follow up to arrange a time.`}</Dialog.Description>}
        {dialog === 'call' && !demo && <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={1000} placeholder="What would you like to discuss?" /></label>}
        {error && <p role="alert">{error}</p>}
        <div className="creator-matches-dialog__actions">
          <Dialog.Close disabled={busy}>Close</Dialog.Close>
          {dialog === 'call' && !demo && <button disabled={busy || !message.trim()} onClick={() => void sendMeeting()}>{busy ? 'Sending…' : 'Request a call'}</button>}
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </section>;
}
