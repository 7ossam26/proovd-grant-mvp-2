import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { HelpDrawer } from './HelpDrawer.js';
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
 * Admin chooses up to three posts per platform, including videos and episodes, and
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
import { flushSync } from 'react-dom';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import { CHANNEL_PLATFORMS, COMMUNITY_NAMES, SHOWCASE_LIMITS, cardStatVisible, type CardStatKey, channelPlatformOf, compactAudience, hasShowcase, readVideoAddress, readingMinutes, type ChannelPlatform, type ShowcaseChannel, type ShowcaseCommunity, type ShowcasePost } from '@proovd/shared';
import { showcaseSlides, slideKey, type ShowcaseSlide as Slide } from '../../lib/showcaseOrder.js';
import { cropStyle, ShowcaseThumbnail } from '../../components/ShowcaseThumbnail.js';
import { useChannelTotalRows } from '../../components/ChannelTotals.js';
import { ExpandImageIcon, ShowcaseImageViewer } from './ShowcaseImageViewer.js';
import { XPostCard } from './XPostCard.js';
import { ChannelLogo } from '../../components/ChannelLogo.js';
import { PostBody } from '../../components/PostBody.js';
import { motionLive } from '../../components/anim.js';
import { decideMatch, fetchMatches, requestMeeting, type FounderMatch } from '../founder/api.js';
import { OpenIcon } from '../founder/FounderHomeHead.js';
import { PlayTriangle, PodcastControls, playerAddress } from '../founder/FounderHomeLivePosts.js';
import { spotifyListenerLabel } from '../../lib/spotifyAudience.js';
import { isTotalFollowers, manualAudience, namesAudience } from '../../lib/audienceStats.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions, writeCreatorDecisions, type CreatorDecision, type CreatorMatch } from './creator-matches-reference.js';
import { AUDIENCE_WORDS, channelOf } from './matchWords.js';
// The Live Posts card's own styles, which the cards here are drawn with.
import '../founder/founder-home.css';
import './creator-matches.css';
import './creator-matches-phone.css';
import './creator-matches-summary.css';

/** How many of Admin's numbers the column holds, beside the audience and the share: as many as Admin can record. */
const MOST_STATS = SHOWCASE_LIMITS.stats;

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
  facebook: { ground: '#1877f2', mark: '#fff' },
  x: { ground: '#000', mark: '#fff' },
};

/** Another platform they are on: what it is called, and what its audience is. */
const PLATFORM_WORDS_OF: Record<ChannelPlatform, { name: string; audience: string }> = {
  youtube: { name: 'YouTube', audience: 'subscribers' },
  tiktok: { name: 'TikTok', audience: 'followers' },
  instagram: { name: 'Instagram', audience: 'followers' },
  facebook: { name: 'Facebook', audience: 'members' },
  x: { name: 'X', audience: 'followers' },
  twitch: { name: 'Twitch', audience: 'followers' },
  kick: { name: 'Kick', audience: 'followers' },
  reddit: { name: 'Reddit', audience: 'members' },
  discord: { name: 'Discord', audience: 'members' },
  podcast: { name: 'Podcast', audience: 'listeners' },
  website: { name: 'Website', audience: 'readers' },
};
/** As many numbers as the column beside the card holds. */
const MOST_ROWS = 6;

/** One of this campaign's matches, as the profile screen draws it. */
export function matchCreator(match: FounderMatch, index: number): CreatorMatch {
  return {
    id: match.associationId,
    name: match.handle || `Affiliate ${index + 1}`,
    handle: channelOf(match.platform),
    // Their profile picture, when Proovd has one; the screen draws their initial otherwise.
    avatar: match.photo ?? '', portrait: match.photo ?? '',
    // `250000` → `250K`, `184K followers` → `184K`: the channel supplies the word.
    rawAudience: match.showcase?.reach?.audience ?? match.audience,
    followers: compactAudience(match.showcase?.reach?.audience ?? match.audience) || '—', reach: '—', engagement: '—',
    bio: match.bio || match.niche || 'This affiliate has not added a bio yet.',
    ...(match.niche?.trim() ? { niche: match.niche.trim() } : {}),
    socials: [],
    ...(match.decision ? { decision: match.decision === 'accept' ? 'accepted' as const : 'passed' as const } : {}),
    share: match.percent,
    theirAnswer: match.affiliateDecision,
    audienceWord: AUDIENCE_WORDS[match.platform ?? ''] ?? 'Followers',
    ...(match.handle || match.profileUrl ? { profile: { platform: match.platform, handle: match.handle ? (match.handle.startsWith('@') ? match.handle : `@${match.handle}`) : 'Affiliate', url: match.profileUrl ?? null } } : {}),
    ...(match.showcase && hasShowcase(match.showcase) ? { showcase: match.showcase } : {}),
    ...(match.siteIcons ? { siteIcons: match.siteIcons } : {}),
  };
}

/* ── Their numbers, each said once (2026-11-20) ───────────────────────────── */

/** One number in the column beside the card, and what it counts. */
/** New statistics follow the saved ones in their usual order. Missing keys keep no space on the card. */
export function orderCardStats<T extends { key: CardStatKey }>(rows: T[], order?: readonly CardStatKey[]): T[] {
  if (!order?.length) return rows;
  const positions = new Map(order.map((key, index) => [key, index]));
  return [...rows].sort((a, b) => (positions.get(a.key) ?? order.length) - (positions.get(b.key) ?? order.length));
}

export interface MetricRow { key: CardStatKey; label: string; value: string; title?: string }

const SHARE_LABEL = 'Their share';

/** A label as it is compared: without the spaces around it, runs of them within it, or its capitals. */
const plain = (label: string): string => label.trim().replace(/\s+/g, ' ').toLowerCase();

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

/** A manual audience figure uses the existing audience row and its visibility and ordering settings. */
export function metricRows(creator: CreatorMatch): MetricRow[] {
  if (creator.share == null) return [
    { key: 'audience', label: 'Followers', value: compactAudience(creator.followers) || creator.followers },
    { key: 'stat:reach', label: 'Reach', value: creator.reach },
    { key: 'stat:engagement', label: 'Engagement', value: creator.engagement },
  ];
  const own = ownPlatform(creator);
  const word = spotifyListenerLabel(creator.profile?.url, creator.rawAudience) ?? (own === 'youtube' ? 'YouTube subscribers' : creator.audienceWord ?? 'Followers');
  const entered = manualAudience(creator.showcase?.stats, word, own);
  // The first and the last rows are always there, so their labels are spoken for. A row with half of it empty is none.
  const taken = new Set([plain(word), plain(SHARE_LABEL), 'total followers', 'total all-time views', 'total all time views']);
  if (entered) taken.add(plain(entered.label));
  const once = (rows: MetricRow[]): MetricRow[] => rows.filter(row => {
    const said = plain(row.label);
    if (!said || !row.value || taken.has(said)) return false;
    taken.add(said);
    return true;
  });
  // Their audience on each of the other platforms they are on, where Admin recorded it.
  const elsewhere = once(otherChannels(creator).map((channel): MetricRow => ({
    key: `channel:${channel.platform}`,
    label: spotifyListenerLabel(channel.url, channel.audience) ?? `${PLATFORM_WORDS_OF[channel.platform].name} ${PLATFORM_WORDS_OF[channel.platform].audience}`,
    value: compactAudience(channel.audience) || (channel.audience ?? '').trim(),
  })));
  // What Admin recorded of them: average views, engagement, how often they post, or a club's own numbers.
  const recorded = once((creator.showcase?.stats ?? [])
    .filter(stat => !isTotalFollowers(stat.label) && !namesAudience(stat.label, word, own))
    .map((stat): MetricRow => ({ key: `stat:${plain(stat.label)}`, label: stat.label.trim(), value: stat.value.trim() })));
  return [
    { key: 'audience', label: entered?.label.trim() || word, value: entered?.value.trim() || compactAudience(creator.followers) || creator.followers },
    ...elsewhere,
    ...recorded.slice(0, Math.max(0, Math.min(MOST_STATS, MOST_ROWS - 2 - elsewhere.length))),
    { key: 'share', label: SHARE_LABEL, value: `${creator.share}%` },
  ];
}

/* ── Their work, as the dashboard's Live Posts cards ──────────────────────── */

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

/** What one piece is called among theirs: `Video 2 of 7`, `Post 1`, `Course`. */
function slideLabel(item: Slide, slides: readonly Slide[]): string {
  const of = (kind: Slide['kind']) => { const count = slides.filter(each => each.kind === kind).length; return count > 1 ? ` of ${count}` : ''; };
  return item.kind === 'course' ? 'Course' : item.kind === 'video' ? `${pieceWord(item.video.platform)} ${item.number}${of('video')}`
    : item.kind === 'post' ? `Post ${item.number}${of('post')}`
      : item.kind === 'message' ? `Message ${item.number}${of('message')}`
        : `Picture ${item.number}${of('picture')}`;
}

/**
 * What one piece of their work draws as: the dashboard's Live Posts card for its kind, and the shape its frame takes.
 * The desktop's one-at-a-time frame and the phone's row of them both draw each piece with this.
 */
function slideFace(slide: Slide, creator: CreatorMatch, { playing, onPlay, onRead, onPlaying }: {
  playing: boolean; onPlay: () => void; onRead: (post: ShowcasePost) => void; onPlaying: (playing: boolean) => void;
}): { inside: ReactNode; shape: string } {
  let inside: ReactNode;
  let shape: string = slide.kind;
  if (slide.kind === 'course') {
    const card = 'creator-matches__card home-live__media';
    const face = <>
      <img className="creator-matches__course-image" src={slide.cover} alt="Course cover" draggable="false" />
      <span className="creator-matches__course-caption">
        {slide.title && <small>Course</small>}
        <span className="creator-matches__course-name">{slide.url && <span className="affiliate-site-mark"><ChannelLogo platform="course" url={slide.url} icon={keptIcon(creator, slide.url)} /></span>}<strong>{slide.title || 'Course'}</strong></span>
      </span>
    </>;
    inside = slide.url && /^https?:\/\//i.test(slide.url)
      ? <a key="course" className={card} href={slide.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${slide.title || 'course'} in a new tab`}>{face}</a>
      : <div key="course" className={card}>{face}</div>;
  } else if (slide.kind === 'picture') {
    inside = <div key={slide.src.slice(-48)} className="creator-matches__card home-live__media">
      <img className="creator-matches__fill" src={slide.src} style={cropStyle(slide.crop)} alt={`${creator.name}, picture ${slide.number}`} draggable="false" />
      {/* Words written on it, as the dashboard's club card has: white, across a shade at its top. */}
      {slide.caption ? <>
        <span className="home-live__shade" />
        <span className="creator-matches__on-ground home-live__on-photo">{slide.caption}</span>
      </> : null}
    </div>;
  } else if (slide.kind === 'message' && slide.message.community === 'x') {
    inside = <XPostCard key={slideKey(slide)} message={slide.message} fallbackAuthor={creator.handle} onPlaying={onPlaying} />;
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
    inside = <button key={post.url} type="button" className="creator-matches__card home-live__media home-live__media--outlined" aria-label={`Read ${post.title}`} onClick={() => onRead(post)}>
      <span className="creator-matches__post-head">
        <span className="creator-matches__post-title">{post.title}</span>
        {date ? <span className="creator-matches__post-date">{date}</span> : null}
      </span>
      {post.cover ? <img className="creator-matches__article-cover" src={post.cover} alt="" /> : POST_LINES.map(top => <span key={top} className="home-live__line" style={{ '--ly': top } as CSSProperties} />)}
      <span className="creator-matches__post-read">{post.body.length ? `Read the post · ${readingMinutes(post.body)} min` : "View article"}</span>
    </button>;
  } else {
    const { video } = slide;
    const address = readVideoAddress(video.url);
    const name = video.title ?? `${PLATFORM_WORDS[video.platform] ?? ''} ${pieceWord(video.platform).toLowerCase()} ${slide.number}`.trim();
    const native = address?.native || video.url.startsWith('data:video/mp4;base64,');
    const player = playing && native
      ? <video className="creator-matches__player" src={video.url} controls playsInline autoPlay preload="metadata" aria-label={name} />
      : playing && address?.embed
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
          {video.thumbnail ? <ShowcaseThumbnail key={video.thumbnail} video={video} /> : <span className="creator-matches__blank"><ChannelLogo platform={video.platform} /></span>}
        </span>
        {player ?? <PodcastControls />}
      </>;
      const card = 'creator-matches__card home-live__media home-live__media--outlined';
      inside = player
        ? <div key={video.url} className={card} data-kind="episode" data-platform={video.platform} data-playing="true">{face}</div>
        : address?.embed
          ? <button key={video.url} type="button" className={card} data-kind="episode" data-platform={video.platform} aria-label={`Play ${name}`} onClick={onPlay}>{face}</button>
          : <a key={video.url} className={card} data-kind="episode" data-platform={video.platform} href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}, in a new tab`}>{face}</a>;
    } else {
      // The dashboard's video card: the still edge to edge under the play mark. Played, its platform's own player fills the card.
      const face = video.thumbnail
        ? <ShowcaseThumbnail key={video.thumbnail} video={video} />
        // One with no still of its own is named on the card's dark ground, as a photo's title is set on its shade.
        : <span className="creator-matches__on-ground home-live__on-photo">{name}</span>;
      const card = 'creator-matches__card home-live__media';
      inside = player
        ? <div key={video.url} className={card} data-kind="video" data-playing="true">{player}</div>
        : address?.embed || native
          ? <button key={video.url} type="button" className={card} data-kind="video" aria-label={`Play ${name}`} onClick={onPlay}>{face}<PlayTriangle /></button>
          : <a key={video.url} className={card} data-kind="video" href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}, in a new tab`}>
              {face}
              <span className="creator-matches__open-mark" aria-hidden="true"><OpenIcon /></span>
            </a>;
    }
  }
  return { inside, shape };
}

/** Their own picture in the card's place, for one with nothing of theirs to show yet. */
function PortraitCard({ creator }: { creator: CreatorMatch }) {
  const [small, setSmall] = useState(false);
  const photo = creator.portrait || creator.avatar;
  return <div className="creator-matches__card home-live__media" data-small={(photo && small) || undefined} data-empty={!photo || undefined}>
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
  </div>;
}

/** A post, whole, over the page: to read and scroll through without leaving it. */
function PostReader({ creator, reading, onClose }: { creator: CreatorMatch; reading: ShowcasePost | null; onClose: () => void }) {
  return <Dialog.Root open={reading !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="creator-matches-dialog__overlay" />
      <Dialog.Content className="creator-matches-reader" aria-describedby={undefined}>
        {reading ? <>
          <div className="creator-matches-reader__top">
            <p>{[reading.site, postDate(reading.publishedAt), reading.body.length ? `${readingMinutes(reading.body)} min read` : null].filter(Boolean).join(' · ')}</p>
            <Dialog.Close className="creator-matches-reader__close">Close</Dialog.Close>
          </div>
          <Dialog.Title className="creator-matches-reader__title">{reading.title}</Dialog.Title>
          <p className="creator-matches-reader__by">By {creator.name}</p>
          {reading.cover ? <img className="creator-matches-reader__cover" src={reading.cover} alt="" /> : null}
          <PostBody body={reading.body} className="creator-matches-reader__body" />
          <a className="creator-matches-reader__open" href={reading.url} target="_blank" rel="noopener noreferrer">
            {!reading.body.length ? 'Read on the publisher’s site' : reading.cut ? 'Read the rest on their blog' : 'Open it on their blog'}<OpenIcon />
          </a>
        </> : null}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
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
/*
  Accept or Pass stops whatever is playing (2026-12-01, the owner: a YouTube or TikTok video went on playing, sound and
  all, after the last answer moved the page on; "make sure all the accept or pass cuts out the audio"). The answer
  says so to every player on the page, and each takes its video down: a platform's player only stops by leaving.
*/
const HUSH = 'proovd:creator-media-hush';
const hushMedia = () => window.dispatchEvent(new Event(HUSH));
function useHush(stop: () => void) {
  useEffect(() => {
    window.addEventListener(HUSH, stop);
    return () => window.removeEventListener(HUSH, stop);
  }, [stop]);
}

function ProfileMedia({ creator, startPaused }: { creator: CreatorMatch; startPaused: boolean }) {
  const slides = useMemo(() => showcaseSlides(creator.showcase), [creator.showcase]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  useHush(useCallback(() => setPlaying(false), []));
  // A post being read, whole, over the page.
  const [reading, setReading] = useState<ShowcasePost | null>(null);
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const came = useRef(0);
  // Keep the current piece in view as the editor adds or reorders other posts.
  const pieces = useMemo(() => slides.map(slideKey), [slides]);
  const [had, setHad] = useState(pieces);
  if (had !== pieces && (had.length !== pieces.length || had.some((key, index) => key !== pieces[index]))) {
    setHad(pieces);
    const previous = had[at];
    const kept = previous === undefined ? -1 : pieces.indexOf(previous);
    setAt(kept >= 0 ? kept : Math.max(0, Math.min(at, pieces.length - 1)));
    if (kept < 0) {
      setPlaying(false);
      setReading(null);
      setExpanded(false);
    }
    came.current = 0;
  }
  const slide: Slide | undefined = slides[Math.min(at, slides.length - 1)];
  // Keep the arrows in reach as a multi-platform showcase grows.
  const visibleDots = 7;
  const firstDot = Math.max(0, Math.min(at - Math.floor(visibleDots / 2), slides.length - visibleDots));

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

  const label = (item: Slide): string => slideLabel(item, slides);

  // As the campaign page's player does, it goes through their work by itself: the piece showing fills its mark over
  // six and a half seconds, then the next one shows. It holds still while a video plays or a post is read, while the
  // pointer or the keyboard is on the card or the control, while the window is hidden, and once it is paused.
  const pill = useRef<HTMLDivElement>(null);
  const [auto, setAuto] = useState(!startPaused);
  const canPlay = slides.length > 1 && motionLive();
  const holding = useRef({ auto, playing, reading: reading !== null });
  holding.current = { auto, playing, reading: reading !== null || expanded };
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
  if (!slide) return <div className="creator-matches__portrait" data-slide="photo"><PortraitCard creator={creator} /></div>;

  const { inside, shape } = slideFace(slide, creator, { playing, onPlay: () => setPlaying(true), onRead: setReading, onPlaying: setPlaying });

  return <>
    <div className="creator-matches__portrait" ref={frame} data-slide={shape}>
      {inside}
      {(slide.kind === 'picture' || slide.kind === 'course') && <button type="button" className="creator-matches__expand" ref={expandButton}
        aria-label={slide.kind === 'course' ? 'View course cover full screen' : 'View picture full screen'} aria-haspopup="dialog"
        title="View full screen" onClick={() => setExpanded(true)}><ExpandImageIcon /></button>}
    </div>
    {expanded && (slide.kind === 'picture' || slide.kind === 'course') && <ShowcaseImageViewer
      src={slide.kind === 'picture' ? slide.src : slide.cover}
      showTitle={slide.kind === 'course' && Boolean(slide.title)}
      title={slide.kind === 'course' ? slide.title || 'Course cover' : label(slide)}
      description={slide.kind === 'picture' ? slide.caption : slide.description ?? ''}
      trigger={expandButton} origin={frame.current?.querySelector('img') ?? null} onClose={() => setExpanded(false)} />}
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
        {slides.slice(firstDot, firstDot + visibleDots).map((item, offset) => <button
          type="button"
          key={slideKey(item)}
          className="creator-matches__dot"
          aria-label={`Show ${label(item).toLowerCase()}`}
          aria-current={firstDot + offset === at ? 'true' : undefined}
          onClick={() => show(firstDot + offset)}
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
    <PostReader creator={creator} reading={reading} onClose={() => setReading(null)} />
  </>;
}

/** The numbers beside their work: the standard rows, their audience elsewhere, and Admin's, as Admin ordered and showed them. */
export function useMatchMetrics(creator: CreatorMatch) {
  const standard = metricRows(creator);
  const totals = useChannelTotalRows({ audience: creator.rawAudience ?? null, primaryUrl: creator.profile?.url,
    primaryType: creator.profile?.platform, showcase: creator.showcase && { ...creator.showcase, channels: otherChannels(creator) } });
  return creator.share == null ? standard : orderCardStats(
    [...standard.slice(0, -1).filter(item => !totals.some(total => total.key === item.key)), ...totals, standard[standard.length - 1]!], creator.showcase?.reach?.statOrder)
    .filter(row => cardStatVisible(creator.showcase?.reach, row.key));
}

/**
 * A link's icon as kept on their record (2026-12-03): the icon, null where none is kept (their platform's own mark is
 * drawn, nothing fetched), or undefined where this view has no kept icons at all (Admin's, which reads them live).
 */
const keptIcon = (creator: CreatorMatch, url: string): string | null | undefined =>
  creator.siteIcons ? creator.siteIcons[url] ?? null : undefined;

/** Where they are found: each channel's own mark and nothing more, opening their profile there (owner, 2026-11-19). */
export function ChannelMarks({ creator }: { creator: CreatorMatch }) {
  const channels: { key: string; platform: string | null; kind?: 'course' | 'community'; url: string | null; label: string }[] = creator.profile
    ? [
        { key: 'own', platform: creator.profile.platform, url: creator.profile.url, label: `${creator.profile.handle} on ${creator.handle || 'their channel'}` },
        // The other platforms Admin recorded for them, each by its own mark, and none of them twice.
        ...otherChannels(creator).map(channel => ({ key: channel.url, platform: channel.platform as string, ...(channel.kind ? { kind: channel.kind } : {}), url: channel.url as string | null, label: channel.kind ? `${creator.name}’s ${channel.kind}` : `${creator.name} on ${PLATFORM_WORDS_OF[channel.platform].name}` })),
      ]
    : [];
  return <div className="creator-matches__socials">
    {creator.socials.map(social => <a href={social.url} key={social.platform} target="_blank" rel="noreferrer" aria-label={`${creator.name} on ${social.platform === 'instagram' ? 'Instagram' : 'TikTok'}`}>
      <img src={social.platform === 'instagram' ? '/assets/social-instagram.svg' : '/assets/community/tiktok.svg'} className={social.platform === 'tiktok' ? 'creator-matches__tiktok' : undefined} alt="" />
    </a>)}
    {channels.map(channel => channel.url
      ? <a key={channel.key} href={channel.url} target="_blank" rel="noopener noreferrer" aria-label={`${channel.label}, opens in a new tab`}><ChannelLogo platform={channel.platform} url={channel.url} kind={channel.kind} icon={keptIcon(creator, channel.url)} /></a>
      : <span key={channel.key} role="img" aria-label={channel.label}><ChannelLogo platform={channel.platform} /></span>)}
  </div>;
}

/**
 * One affiliate as a Founder sees them: their numbers, their work one card at a time, and their name, where they
 * are found and their words. The screen draws it with its ways to answer and to ask for a call. Admin's picture of
 * what a Founder sees (`AffiliatePreview`) uses this same profile with local decision controls.
 */
export function MatchProfile({ creator, nameAs: Name = 'h1', startPaused = false, call, children }: {
  creator: CreatorMatch;
  /** What their name is set as: the page's heading on the screen, plain words where the profile is a picture of it. */
  nameAs?: 'h1' | 'p';
  startPaused?: boolean;
  /** The way to ask for a call, at the end of the row of their marks. */
  call?: ReactNode;
  /** What stands under their words: the two answers, and what is said under those. */
  children?: ReactNode;
}) {
  const nameId = useId();
  const metrics = useMatchMetrics(creator);

  return <div className="creator-matches__profile" data-affiliate={creator.share != null || undefined}>
    {metrics.length > 0 && <dl className="creator-matches__metrics" aria-label="Affiliate statistics" data-dense={metrics.length >= 6 || undefined} data-rows={metrics.length > 3 ? metrics.length : undefined}>
      {metrics.map(({ key, label, value, title }) => <div key={key} title={title}><dt>{label}</dt><dd style={{ '--chars': Math.max(value.length, 4) } as CSSProperties}>{value}</dd></div>)}
    </dl>}
    {/* What they have to show, one card at a time: a new affiliate opens on their first piece again. */}
    <ProfileMedia key={creator.id} creator={creator} startPaused={startPaused} />
    <article className="creator-matches__details" aria-labelledby={nameId}>
      <Name id={nameId} className="creator-matches__name">{creator.name}</Name>
      {/* A sample profile keeps its handle under its name; a real one's name is its handle already. */}
      {creator.profile ? null : <p className="creator-matches__handle">{creator.handle}</p>}
      <div className="creator-matches__links">
        {(creator.socials.length > 0 || creator.profile || call) && <span className="creator-matches__links-label">Creator links:</span>}
        <ChannelMarks creator={creator} />
        {call}
      </div>
      <p className="creator-matches__bio">{creator.bio}</p>
      {children}
    </article>
  </div>;
}

export function MatchDecisionButtons({ decision, disabled = false, onDecide, preview = false }: {
  decision?: CreatorDecision; disabled?: boolean; onDecide: (next: CreatorDecision) => void; preview?: boolean;
}) {
  return <div className="creator-matches__actions" role="group" aria-label={preview ? 'Preview founder decision' : 'Founder decision'}>
    <button type="button" className="creator-matches__pass" disabled={disabled} aria-pressed={decision === 'passed'} onClick={() => onDecide('passed')}>
      {preview ? (decision === 'passed' ? 'Declined' : 'Decline') : (decision === 'passed' ? 'Passed' : 'Pass')}
    </button>
    <button type="button" className="creator-matches__accept" disabled={disabled} aria-pressed={decision === 'accepted'} onClick={() => onDecide('accepted')}>
      {decision === 'accepted' ? 'Accepted' : 'Accept'}
    </button>
  </div>;
}

/* ── On a phone (2026-11-27) ──────────────────────────────────────────────────
   The owner's pick of three sketches, each modelled on a real affiliate (@albertolgaard): one affiliate a screen, as
   an App Store page sets out an app. Who they are at the head; their numbers in a strip; their work in a row you
   swipe through, the next piece peeking in, each the dashboard's Live Posts card in its own shape; their words; the
   two answers under the thumb. No row of the others' faces and no Finalize (owner): an answer goes on to the next,
   the last one closes the matches, and the bar's Back goes to the one before. */

/** Their work on a phone: every piece in a row, each playing, opening or growing in its own card as on the desktop. */
function PhoneShelf({ creator }: { creator: CreatorMatch }) {
  const slides = useMemo(() => showcaseSlides(creator.showcase), [creator.showcase]);
  const [playing, setPlaying] = useState<number | null>(null);
  useHush(useCallback(() => setPlaying(null), []));
  const [reading, setReading] = useState<ShowcasePost | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const expandButton = useRef<HTMLButtonElement | null>(null);
  const slots = useRef<(HTMLLIElement | null)[]>([]);
  const open = expanded === null ? undefined : slides[expanded];
  return <>
    <ul className="cmp__shelf" aria-label={`${creator.name}’s work`}>
      {slides.length ? slides.map((slide, k) => {
        // One plays at a time: starting one stops the one before.
        const { inside, shape } = slideFace(slide, creator, {
          playing: playing === k,
          onPlay: () => setPlaying(k),
          onRead: setReading,
          onPlaying: on => setPlaying(now => (on ? k : now === k ? null : now)),
        });
        return <li key={slideKey(slide)} className="cmp__slot" data-slide={shape} aria-label={slideLabel(slide, slides)} ref={node => { slots.current[k] = node; }}>
          {inside}
          {(slide.kind === 'picture' || slide.kind === 'course') && <button type="button" className="creator-matches__expand"
            aria-label={slide.kind === 'course' ? 'View course cover full screen' : 'View picture full screen'} aria-haspopup="dialog"
            title="View full screen" onClick={event => { expandButton.current = event.currentTarget; setExpanded(k); }}><ExpandImageIcon /></button>}
        </li>;
      }) : <li className="cmp__slot" data-slide="photo"><PortraitCard creator={creator} /></li>}
    </ul>
    {open && expanded !== null && (open.kind === 'picture' || open.kind === 'course') && <ShowcaseImageViewer
      src={open.kind === 'picture' ? open.src : open.cover}
      showTitle={open.kind === 'course' && Boolean(open.title)}
      title={open.kind === 'course' ? open.title || 'Course cover' : slideLabel(open, slides)}
      description={open.kind === 'picture' ? open.caption : open.description ?? ''}
      trigger={expandButton} origin={slots.current[expanded]?.querySelector('img') ?? null} onClose={() => setExpanded(null)} />}
    <PostReader creator={creator} reading={reading} onClose={() => setReading(null)} />
  </>;
}

/** An affiliate's face, or their initials where Proovd has no picture of them. */
function MatchFace({ creator }: { creator: CreatorMatch }) {
  return creator.avatar ? <img src={creator.avatar} alt="" draggable="false" /> : <span aria-hidden="true">{creator.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>;
}

/**
 * One affiliate on a phone (2026-11-27, the owner's notes on the sketch): their face, name and what they make, small
 * enough that a long name is not cut, with their channels on the right; their numbers on one line without dividers;
 * their work; their words, with "more", which also holds Schedule a call. An answer tints their face as the desktop's
 * row does.
 */
function PhoneProfile({ creator, decision, onAbout }: { creator: CreatorMatch; decision?: CreatorDecision; onAbout: () => void }) {
  const metrics = useMatchMetrics(creator);
  const compact = metrics.length === 1;
  const stats = metrics.length > 0 && <dl className="cmp__nums" data-compact={compact || undefined} data-pair={metrics.length === 2 || undefined} aria-label="Affiliate statistics">
    {metrics.map(({ key, label, value, title }) => <div key={key} title={title}><dt>{label}</dt><dd style={{ '--chars': Math.max(value.length, 4) } as CSSProperties}>{value}</dd></div>)}
  </dl>;
  // Under their name, what they make where Admin recorded it; a sample keeps its handle there (a real one's name is its handle).
  const subtitle = creator.niche && creator.niche !== creator.bio ? creator.niche : creator.profile ? null : creator.handle || null;
  return <>
    <header className="cmp__head" data-compact={compact || undefined}>
      <span className="cmp__face" data-decision={decision}><MatchFace creator={creator} /></span>
      <div className="cmp__who">
        <h1 className="cmp__name">{creator.name}</h1>
        {subtitle ? <p className="cmp__niche">{subtitle}</p> : null}
      </div>
      <div className="cmp__channels">
        <ChannelMarks creator={creator} />
        {compact && stats}
      </div>
    </header>
    {!compact && stats}
    <PhoneShelf creator={creator} />
    <div className="cmp__words">
      <p className="cmp__bio">{creator.bio}</p>
      <button type="button" className="cmp__more" onClick={onAbout} aria-label={`More about ${creator.name}, and Schedule a call`}>more</button>
    </div>
  </>;
}

/**
 * The bar on this page, on a phone (2026-11-27, the owner): Proovd's mark where Back was; in the middle of the page,
 * which of them this is and three faces, this one in colour in Proovd's green ring and the others grey as the desktop's
 * row draws them, tinted by your answer; it opens all of them. Help stays where it is.
 */
function MatchesBar({ creators, index, decisions, campaignId, away = false, onOpen }: {
  creators: CreatorMatch[]; index: number; decisions: Record<string, CreatorDecision>; campaignId: string;
  /** While the summary shows: its faces have come out of here, so it stands back. */
  away?: boolean; onOpen: () => void;
}) {
  const first = Math.min(index - index % 3, Math.max(0, creators.length - 3));
  return <FlowPageHeader>
    <img className="cmp-bar__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
    <div className="cmp-bar" data-away={away || undefined} inert={away || undefined}>
      <button type="button" className="cmp-bar__all" aria-haspopup="dialog" aria-label={`Your matches: ${index + 1} of ${creators.length}`} onClick={onOpen}>
        <span className="cmp-bar__count">{index + 1}/{creators.length}</span>
        <span className="cmp-bar__faces">
          {creators.slice(first, first + 3).map((item, offset) => <span key={item.id} data-id={item.id} data-current={first + offset === index || undefined} data-decision={decisions[item.id]}><MatchFace creator={item} /></span>)}
        </span>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
      </button>
    </div>
    <HelpDrawer pageId="creator-matches" param={campaignId} trigger={<button type="button">Help</button>} />
  </FlowPageHeader>;
}

/* ── After the last answer (2026-11-27, the owner) ────────────────────────────
   The answer that leaves none of them waiting, wherever that one is in the list, brings every face out to sort itself
   into who you accepted and who you passed on: on a phone out of the bar's pill, on a computer up out of the row of
   faces. Finalize goes on; Change something sends the faces back where they came from, with every answer kept. */

/** Where each face starts from, measured off the screen under the summary, by affiliate. */
type FaceOrigins = () => Map<string, DOMRect>;

const SORT_SPRING = 'cubic-bezier(.2, .9, .3, 1.15)';
/** How tightly the faces sit, from roomy to tight: the summary takes the first that fits one screen. */
const SUMMARY_TIERS = 3;

function summaryLines(yes: number, no: number, total: number, phone: boolean) {
  const affiliates = (count: number) => (count === 1 ? 'affiliate' : 'affiliates');
  // The title around its count, which runs up as the faces land.
  if (!phone) {
    const after = ` of your ${total} ${affiliates(total)}`;
    return { after, title: `You accepted ${yes}${after}`, sub: `${no ? `You passed on ${no}. ` : ''}Each can still be changed before you go on.` };
  }
  const sub = !no ? (total === 1 ? 'Your one affiliate.' : `All ${total} of your affiliates.`)
    : no === total ? (total === 1 ? 'You passed on your one affiliate.' : `You passed on all ${total} of your affiliates.`)
    : `and passed on ${no} of your ${total} ${affiliates(total)}.`;
  return { after: '', title: `You accepted ${yes}`, sub };
}

function MatchesSummary({ creators, decisions, phone, origins, onFinalize, onChange }: {
  creators: CreatorMatch[]; decisions: Record<string, CreatorDecision>; phone: boolean;
  origins: FaceOrigins; onFinalize: () => void; onChange: () => void;
}) {
  const yes = creators.filter(item => decisions[item.id] === 'accepted');
  const no = creators.filter(item => decisions[item.id] === 'passed');
  const lines = summaryLines(yes.length, no.length, creators.length, phone);
  // Without motion it is all there at once.
  const live = useRef(motionLive() && typeof Element.prototype.animate === 'function').current;
  const [stage, setStage] = useState<'set' | 'sorting' | 'sorted' | 'going'>(live ? 'set' : 'sorted');
  const [tier, setTier] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const frame = useRef(0);
  const later = (run: () => void, ms: number) => { timers.current.push(setTimeout(run, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); cancelAnimationFrame(frame.current); }, []);

  const faces = () => [...(root.current?.querySelectorAll<HTMLElement>('[data-face]') ?? [])];
  /** How far a face, at rest in its group, is from where it came from: a move and a scale from its top left corner. */
  const away = (cell: HTMLElement, from: Map<string, DOMRect>) => {
    const start = from.get(cell.dataset.face!), circle = cell.querySelector('.cms__face')?.getBoundingClientRect();
    if (!start || !circle || !start.width || !circle.width) return null;
    return `translate(${start.left - circle.left}px, ${start.top - circle.top}px) scale(${start.width / circle.width})`;
  };

  // The roomiest arrangement that fits one screen; then, laid out, the faces fly out to it.
  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    // Laid out, not as drawn (offsets leave out the rise the buttons start from): do the buttons end inside the screen?
    const actions = box.querySelector<HTMLElement>('.cms__actions');
    const floor = box.clientHeight - parseFloat(getComputedStyle(box).paddingBottom || '0');
    if (tier < SUMMARY_TIERS - 1 && actions && actions.offsetHeight > 0 && actions.offsetTop + actions.offsetHeight > floor + 1) { setTier(tier + 1); return; }
    heading.current?.focus({ preventScroll: true });
    if (!live) { if (count.current) count.current.textContent = String(yes.length); return; }
    if (count.current) count.current.textContent = '0';
    // Measured at rest: anything a run before this one started (React runs this twice in development) is undone first.
    const cells = faces();
    cells.forEach(cell => cell.getAnimations().forEach(animation => animation.cancel()));
    const from = origins();
    const flights = cells.flatMap((cell, k) => {
      const delay = 60 + k * 70, start = away(cell, from);
      return [
        start && cell.animate([{ transform: start }, { transform: 'none' }], { duration: phone ? 850 : 950, delay, easing: SORT_SPRING, fill: 'backwards' }),
        (phone || !start) && cell.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay, easing: 'ease', fill: 'backwards' }),
      ].filter(Boolean) as Animation[];
    });
    setStage('sorting');
    const waits: ReturnType<typeof setTimeout>[] = [];
    waits.push(setTimeout(() => {
      setStage('sorted');
      const node = count.current, target = yes.length, began = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - began) / 700);
        if (node) node.textContent = String(Math.round(target * (1 - (1 - progress) ** 3)));
        if (progress < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
      // Frames can be held back (a hidden tab); the count still ends on the right number.
      waits.push(setTimeout(() => { if (node) node.textContent = String(target); }, 780));
    }, 320));
    return () => { waits.forEach(clearTimeout); cancelAnimationFrame(frame.current); flights.forEach(flight => flight.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier]);

  function change() {
    if (done) return;
    setDone(true);
    if (!live) { onChange(); return; }
    setStage('going');
    // Back where they came from, each as it landed, then the screen under them returns.
    const cells = faces();
    cells.forEach(cell => cell.getAnimations().forEach(animation => animation.cancel()));
    const to = origins();
    cells.forEach((cell, k) => {
      const end = away(cell, to), delay = k * 30;
      if (end) cell.animate([{ transform: 'none' }, { transform: end }], { duration: 600, delay, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
      if (phone || !end) cell.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: delay + (end ? 400 : 0), easing: 'ease', fill: 'forwards' });
    });
    later(() => setLeaving(true), 560 + Math.min(cells.length, 12) * 15);
    later(onChange, 900 + Math.min(cells.length, 12) * 15);
  }
  function finalize() {
    if (done) return;
    setDone(true);
    onFinalize();
  }

  const group = (name: string, answer: CreatorDecision, these: CreatorMatch[], delay: number) => these.length ? <section className="cms__group" aria-label={name}>
    <p className="cms__kicker cms__rise" style={{ '--d': `${delay}s` } as CSSProperties}>{name}</p>
    <ul className="cms__grid" data-answer={answer}>
      {these.map(item => <li key={item.id} className="cms__cell" data-face={item.id} data-answer={answer}>
        <span className="cms__face"><MatchFace creator={item} /></span>
        <b>{item.name}</b>
      </li>)}
    </ul>
  </section> : null;

  return <div ref={root} className={`cms ${phone ? 'cms--phone' : 'cms--desk'}${leaving ? ' is-leaving' : ''}`} data-stage={stage} data-tier={tier} role="region" aria-label="Your matches, sorted">
    <span className="cms__ground" aria-hidden="true" />
    <div className="cms__words">
      <h1 ref={heading} className="cms__title cms__rise" tabIndex={-1} style={{ '--d': '.1s' } as CSSProperties}>
        <span aria-hidden="true">You accepted <span ref={count} className="cms__count" />{lines.after}</span>
        <span className="cms__sr">{lines.title}</span>
      </h1>
      <p className="cms__sub cms__rise" style={{ '--d': '.2s' } as CSSProperties}>{lines.sub}</p>
    </div>
    <div className="cms__groups">
      {group('Accepted', 'accepted', yes, 0.25)}
      {group('Passed', 'passed', no, 0.3)}
    </div>
    <div className="cms__actions cms__rise" style={{ '--d': '.55s' } as CSSProperties}>
      {phone ? <>
        <button type="button" className="cms__go" onClick={finalize} disabled={done}>Finalize</button>
        <button type="button" className="cms__change" onClick={change} disabled={done}>Change something</button>
      </> : <>
        <button type="button" className="cms__change" onClick={change} disabled={done}>Change something</button>
        <button type="button" className="cms__go" onClick={finalize} disabled={done}>Finalize</button>
      </>}
    </div>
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
  // An answer shows for a beat before the next affiliate, or the summary, comes; nothing else is answered meanwhile.
  const moveSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const moving = useRef(false);
  const [summary, setSummary] = useState(false);
  // "Back on your matches", for a moment, after Change something.
  const [backNote, setBackNote] = useState(false);
  const noteSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => { clearTimeout(moveSoon.current); clearTimeout(noteSoon.current); }, []);
  const phone = usePhoneLayout();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'call' | 'about' | 'list' | null>(null);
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
  /** On a phone, to another affiliate as iOS pushes a page: on comes in from the right, back from the left. */
  function go(next: number, way: 'on' | 'back') {
    const to = Math.max(0, Math.min(creators.length - 1, next));
    const apply = () => { setIndex(to); setError(''); setNotice(''); setDialog(null); };
    const page = document as Document & { startViewTransition?: (update: () => void) => unknown };
    if (typeof page.startViewTransition !== 'function' || !motionLive()) { apply(); return; }
    document.documentElement.dataset.matchesWay = way;
    page.startViewTransition(() => flushSync(apply));
  }
  /** After an answer on a phone, with some still waiting: the next affiliate, in order; after the last, the first still waiting. */
  function moveOn(answers: Record<string, CreatorDecision>) {
    moving.current = false;
    if (index < creators.length - 1) { go(index + 1, 'on'); return; }
    const waiting = creators.findIndex(item => !answers[item.id]);
    if (waiting < 0) openSummary(); else go(waiting, 'back');
  }
  /** Who you accepted and who you passed on, with Finalize, once none of them is waiting (owner, 2026-11-27). */
  function openSummary() {
    hushMedia();
    moving.current = false;
    clearTimeout(noteSoon.current);
    setDialog(null); setError(''); setNotice(''); setBackNote(false);
    setSummary(true);
  }
  /** Change something: back on the affiliate showing before, every answer kept; the next answer brings the summary back. */
  function closeSummary() {
    setSummary(false);
    setBackNote(true);
    clearTimeout(noteSoon.current);
    noteSoon.current = setTimeout(() => setBackNote(false), 2400);
  }
  /** Where the summary's faces come from: the bar's three on a phone, the row along the foot on a computer. */
  function faceOrigins() {
    const found = new Map<string, DOMRect>();
    if (phone) {
      const slots = [...document.querySelectorAll<HTMLElement>('.cmp-bar__faces > span')];
      creators.forEach((item, k) => {
        const slot = slots.find(face => face.dataset.id === item.id) ?? slots[Math.min(k, slots.length - 1)];
        if (slot) found.set(item.id, slot.getBoundingClientRect());
      });
    } else {
      document.querySelectorAll<HTMLElement>('.creator-matches__avatar[data-id]').forEach(avatar => {
        found.set(avatar.dataset.id!, (avatar.firstElementChild ?? avatar).getBoundingClientRect());
      });
    }
    return found;
  }
  async function decide(next: CreatorDecision) {
    if (!canDecide || saving.current || moving.current || summary) return;
    hushMedia();
    // The answer already given, tapped again, keeps it: with every one answered that brings the summary up (the way on
    // for a Founder who comes back to this page with all of them answered, or after Change something); otherwise on a
    // phone it goes on.
    if (decisions[creator.id] === next) {
      if (creators.every(item => decisions[item.id])) openSummary();
      else if (phone) moveOn(decisions);
      else setDialog(null);
      return;
    }
    saving.current = true; setBusy(true); setError('');
    try {
      if (!demo) await onDecide!(creator, next);
      const updated = { ...decisions, [creator.id]: next };
      if (demo) writeCreatorDecisions(campaignId, updated);
      setDecisions(updated); setDialog(null);
      // The answer that leaves none of them waiting, wherever it is in the list, brings the summary up by itself (owner,
      // 2026-11-27), a beat after the answer shows; so does changing one once all are in.
      const allIn = creators.every(item => updated[item.id]);
      moving.current = true;
      if (phone) {
        moveSoon.current = setTimeout(() => (allIn ? openSummary() : moveOn(updated)), 420);
        return;
      }
      setNotice(next === 'accepted' ? `You accepted ${creator.name}.` : `You passed on ${creator.name}.`);
      if (allIn) moveSoon.current = setTimeout(openSummary, 700);
      else {
        moving.current = false;
        if (index < creators.length - 1) setIndex(index + 1);
      }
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

  const callDialog = <Dialog.Root open={dialog === 'call'} onOpenChange={open => { if (!open && !busy) { setDialog(null); setError(''); } }}>
    <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className={phone ? 'creator-matches-dialog creator-matches-dialog--sheet' : 'creator-matches-dialog'}>
      <Dialog.Title>Schedule a call</Dialog.Title>
      {dialog === 'call' && <Dialog.Description>{demo ? 'This reference profile has no booking link. Call requests become available when a creator is connected to your campaign.' : `Send a call request for ${creator.name}. Proovd will follow up to arrange a time.`}</Dialog.Description>}
      {dialog === 'call' && !demo && <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={1000} placeholder="What would you like to discuss?" /></label>}
      {error && <p role="alert">{error}</p>}
      <div className="creator-matches-dialog__actions">
        <Dialog.Close disabled={busy}>Close</Dialog.Close>
        {dialog === 'call' && !demo && <button disabled={busy || !message.trim()} onClick={() => void sendMeeting()}>{busy ? 'Sending…' : 'Request a call'}</button>}
      </div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
  // On a phone: their words in full, from "more", and the way to ask for a call.
  const aboutDialog = <Dialog.Root open={dialog === 'about'} onOpenChange={open => { if (!open) setDialog(null); }}>
    <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className="creator-matches-dialog creator-matches-dialog--sheet" aria-describedby={undefined}>
      <p className="creator-matches-dialog__kicker">About</p>
      <Dialog.Title>{creator.name}</Dialog.Title>
      <p className="creator-matches-dialog__words">{creator.bio}</p>
      <button type="button" className="creator-matches-dialog__ask" onClick={() => { setDialog('call'); setError(''); }} disabled={busy}>Schedule a call</button>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
  // On a phone, from the bar: every one of them, by your answer, each opening their profile.
  const groups: [string, CreatorDecision | undefined][] = [['Accepted', 'accepted'], ['Passed', 'passed'], ['Still to answer', undefined]];
  const listDialog = <Dialog.Root open={dialog === 'list'} onOpenChange={open => { if (!open) setDialog(null); }}>
    <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className="creator-matches-dialog creator-matches-dialog--sheet creator-matches-dialog--list" aria-describedby={undefined}>
      <p className="creator-matches-dialog__kicker">Your matches</p>
      <Dialog.Title>{creators.length === 1 ? '1 affiliate' : `${creators.length} affiliates`}</Dialog.Title>
      {/* The counts side by side, spaced apart with no dots between them (owner, 2026-11-27). */}
      <p className="creator-matches-dialog__tally">{groups.map(([name, answer]) => <span key={name}>{`${creators.filter(item => decisions[item.id] === answer).length} ${answer ? name.toLowerCase() : 'left'}`}</span>)}</p>
      {groups.map(([name, answer]) => {
        const these = creators.map((item, number) => ({ item, number })).filter(({ item }) => decisions[item.id] === answer);
        return these.length ? <section key={name} aria-label={name}>
          <p className="creator-matches-dialog__group">{name}</p>
          {these.map(({ item, number }) => <button key={item.id} type="button" className="creator-matches-dialog__who" aria-current={number === index || undefined}
            onClick={() => { if (number !== index) go(number, number > index ? 'on' : 'back'); else setDialog(null); }}>
            <span className="creator-matches-dialog__face" data-decision={answer}><MatchFace creator={item} /></span>
            <span><b>{item.name}</b>{item.niche ? <small>{item.niche}</small> : null}</span>
            {number === index ? <em>Showing</em> : null}
          </button>)}
        </section> : null;
      })}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;

  const summaryLayer = summary && <MatchesSummary creators={creators} decisions={decisions} phone={phone} origins={faceOrigins} onFinalize={onFinalize} onChange={closeSummary} />;
  const backNoteLine = backNote && <p className="creator-matches__back-note" role="status">Back on your matches, every answer kept</p>;

  if (phone) return <section className="creator-matches creator-matches--phone" data-page-stage aria-label="Choose your creators">
    <MatchesBar creators={creators} index={index} decisions={decisions} campaignId={campaignId} away={summary} onOpen={() => setDialog('list')} />
    <div className="cmp__screen" inert={summary || undefined}>
      <div className="cmp" key={creator.id}>
        <PhoneProfile creator={creator} decision={decision} onAbout={() => setDialog('about')} />
      </div>
      <div className="cmp__notices">
        {creator.share != null && theirAnswerLine(creator) && <p className="creator-matches__notice">{theirAnswerLine(creator)}</p>}
        {error && !dialog && <p className="creator-matches__notice" role="alert">{error}</p>}
        {notice && <p className="creator-matches__notice" role="status">{notice}</p>}
      </div>
      <MatchDecisionButtons decision={decision} disabled={busy || !canDecide} onDecide={next => void decide(next)} />
    </div>
    {/* No Back on this page's bar (owner): the faces in its middle are the way to any of them. Kept, hidden, so the flow
        still draws its phone bar, whose middle this page fills. */}
    {onBack && <FlowBackButton type="button" className="creator-matches__back" hidden aria-label="Back to affiliate parade" onClick={onBack}><Arrow direction="left" />Back</FlowBackButton>}
    {summaryLayer}
    {backNoteLine}
    {callDialog}
    {aboutDialog}
    {listDialog}
  </section>;

  return <section className="creator-matches" data-page-stage aria-label="Choose your creators">
    <div className="creator-matches__canvas" inert={summary || undefined}>
      <header className="creator-matches__finish">
        <p aria-live="polite">{accepted} / {creators.length} Creators Accepted</p>
      </header>

      <MatchProfile
        creator={creator}
        call={<button type="button" className="creator-matches__call" onClick={() => { setDialog('call'); setError(''); }} disabled={busy}>Schedule a call</button>}
      >
        <MatchDecisionButtons decision={decision} disabled={busy || !canDecide} onDecide={next => void decide(next)} />
        <div className="creator-matches__notices">
          {creator.share != null && theirAnswerLine(creator) && <p className="creator-matches__notice">{theirAnswerLine(creator)}</p>}
          {error && !dialog && <p className="creator-matches__notice" role="alert">{error}</p>}
          {notice && <p className="creator-matches__notice" role="status">{notice}</p>}
        </div>
      </MatchProfile>
      {/* The profiles to go through sit under the one showing; the count above it (owner, 2026-11-19), and no Finalize
          (2026-11-27): the last answer goes on by itself. */}
      <nav className="creator-matches__nav" aria-label="Creator profiles">
        <button className="creator-matches__previous" type="button" disabled={index === 0 || busy} onClick={() => select(index - 1)}><Arrow direction="left" />Previous</button>
        <div className="creator-matches__avatars">
          {creators.map((item, number) => <button type="button" key={item.id} className="creator-matches__avatar" data-id={item.id} data-decision={decisions[item.id]} aria-description={decisions[item.id] === 'accepted' ? 'Accepted' : decisions[item.id] === 'passed' ? 'Passed' : undefined} aria-label={`View ${item.name}`} aria-current={number === index ? 'true' : undefined} disabled={busy} onClick={() => select(number)}>
            {item.avatar ? <img src={item.avatar} alt="" draggable="false" /> : <span className="creator-matches__initials" aria-hidden="true">{item.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
          </button>)}
        </div>
        <button className="creator-matches__next" type="button" disabled={index === creators.length - 1 || busy} onClick={() => select(index + 1)}>Next<Arrow direction="right" /></button>
      </nav>
    </div>
    {/* No Back here on a computer (2026-11-27, the owner): Previous, the faces and Next are the ways about. */}
    {summaryLayer}
    {backNoteLine}
    {callDialog}
  </section>;
}
