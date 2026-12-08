/**
 * An affiliate's work on the Founder's matches, drawn as the dashboard draws a post (2026-12-08).
 *
 * The owner: "in the founder matches the founder is seeing the old formats for stuff like podcasts or blogs ... I want
 * the new formats like the dashboard ones". So each piece Admin chose is the dashboard's own card for its kind, from the
 * dashboard's own parts (FounderHomeCards, FounderHomeWritten, FounderHomeDisc, FounderHomeX): a blog post and a course
 * are the written cards, an episode is the CD that plays the whole episode, a post on X is X's dark post, a community's
 * message is the message card on its community's colour, and a picture is the club's picture under its words.
 *
 * And: "the tiktok doesn't wanna play in the page it gives a go to app button, I want it to play inside this page".
 * TikTok's player answers a network it has had too many requests from with its own "Watch this video on TikTok" screen
 * and a button to its app (error 2005, TOO_MANY_REQUESTS; seen from the owner's own computer, 2026-12-08). The player
 * says so to the page (`onPlayerError`), so the card puts the video's still back with a plain way to try again, and
 * the way to TikTok is the Founder's own choice, not TikTok's.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ShowcaseCommunity, ShowcaseMessage, ShowcasePost, ShowcaseVideo, ShowcaseXMedia } from '@proovd/shared';
import { COMMUNITY_NAMES as SHOWCASE_COMMUNITY_NAMES } from '@proovd/shared';
import { ClubFace, MessageFace, communityLook, communityOf, type CommunityKind } from '../founder/FounderHomeCards.js';
import { WrittenFace } from '../founder/FounderHomeWritten.js';
import { DiscCard } from '../founder/FounderHomeDisc.js';
import { XFace } from '../founder/FounderHomeX.js';
import { siteOf, type DiscEpisode, type EpisodeView, type RealPost, type XPostView } from '../founder/founder-home-data.js';
import type { StageItem } from '../founder/FounderHomeStage.js';
import type { ThumbnailCrop } from '@proovd/shared';

/** The card every piece is drawn in: the dashboard's Live Posts card, in its own unit (creator-matches.css). */
export const CARD = 'creator-matches__card home-live__media';

/** `2026-06-23T15:00:00Z` → `Jun 23, 2026`, as the dashboard's written card dates one. */
export function postDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── Writing: a blog post, a course ──────────────────────────────────────── */

/** A blog post as the dashboard's written card: where it is from, its title, its date and its own picture. */
export function PostFace({ post, by }: { post: ShowcasePost; by: string }) {
  return <WrittenFace post={{ from: post.site?.trim() || siteOf(post.url) || by, title: post.title, date: postDate(post.publishedAt), picture: post.cover }} />;
}

/** A course as the dashboard's course card: whose it is, its title, and its cover across the foot. */
export function CourseFace({ title, cover, by }: { title: string | null; cover: string; by: string }) {
  return <WrittenFace post={{ from: by, title: title || 'Course', date: null, picture: cover }} />;
}

/** A picture as the dashboard's club card: the picture filling the card, and what Admin wrote on it across its top. */
export function PictureFace({ src, caption, crop }: { src: string; caption: string; crop?: ThumbnailCrop | undefined }) {
  return <ClubFace title={caption.trim() || null} picture={src} crop={crop ?? null} />;
}

/* ── A community's message ───────────────────────────────────────────────── */

/** Where each community the dashboard's message card knows is, so the card wears its mark and its colour. */
const COMMUNITY_HOME: Record<CommunityKind, string> = {
  discord: 'https://discord.com/', reddit: 'https://www.reddit.com/', facebook: 'https://www.facebook.com/', twitch: 'https://www.twitch.tv/', kick: 'https://kick.com/',
};
/** The three a message can be from that the dashboard's card has no look for: their own colour, and their mark on it. */
const OWN_TONES: Partial<Record<ShowcaseCommunity, { ground: string; mark: string }>> = {
  youtube: { ground: '#ff0015', mark: '#fff' },
  tiktok: { ground: '#000', mark: '#fff' },
  instagram: { ground: '#df2c70', mark: '#fff' },
};
/** Each look's ground, as founder-home.css paints it, for the matches' own card, which paints its ground itself. */
const LOOK_GROUND: Record<string, string> = {
  'community-discord': '#5966f2', 'community-reddit': '#ff4500', 'community-facebook': '#1877f2', 'community-twitch': '#9146ff', 'community-kick': '#53fc18', 'community-other': '#000',
};

/** A message Admin pasted, held as the dashboard holds a community's post, so the dashboard's card draws it. */
export function messagePost(message: ShowcaseMessage, by: string): RealPost {
  const known = message.community in COMMUNITY_HOME ? message.community as CommunityKind : null;
  // Its own address where that is its community's; else the community's home, for its mark and colour.
  const url = known ? (message.url && communityOf(message.url) === known ? message.url : COMMUNITY_HOME[known]) : message.url ?? '';
  return {
    id: `${message.community}:${message.text.slice(0, 48)}`, place: null, handle: message.username?.trim() || by,
    still: null, where: SHOWCASE_COMMUNITY_NAMES[message.community], kind: 'Message', video: false, mark: null, channel: 'communities', url,
    caption: message.text, photo: message.photo,
  };
}

/** The card's look and ground for a message: the dashboard's for its community, or the community's own. */
export function messageLook(message: ShowcaseMessage): { look: string; style: CSSProperties; own: boolean } {
  const own = OWN_TONES[message.community];
  if (own) return { look: 'home-live__media--discord home-live__media--community-other', own: true, style: { '--community': own.ground, '--on-community': own.mark, '--mark': `url(/assets/community/${message.community}.svg)` } as CSSProperties };
  const look = communityLook(messagePost(message, ''));
  return { look: `home-live__media--discord home-live__media--${look}`, own: false, style: { '--community': LOOK_GROUND[look] ?? '#000' } as CSSProperties };
}

/** A message as the dashboard's message card; a community the dashboard has no look for wears its own mark on its colour. */
export function MessageCardFace({ message, by }: { message: ShowcaseMessage; by: string }) {
  const { own } = messageLook(message);
  return <>
    <MessageFace post={messagePost(message, by)} />
    {own ? <span className="creator-matches__community-mark" aria-hidden="true" /> : null}
  </>;
}

/** A message opened big in the post viewer, as the dashboard opens one. */
export function messageStage(message: ShowcaseMessage, by: string): StageItem {
  const where = SHOWCASE_COMMUNITY_NAMES[message.community];
  return {
    name: `${message.username?.trim() || by}’s message on ${where}`,
    frame: 'card', look: messageLook(message).look,
    face: <MessageCardFace message={message} by={by} />,
    where, url: message.url,
  };
}

/* ── A post on X ─────────────────────────────────────────────────────────── */

interface XRead { media?: ShowcaseXMedia[]; photo?: string | null; post?: XPostView | null }

/** What X says of a post (Proovd's server reads it), asked for once for each post shown. */
function useXRead(url: string | null): XRead | null {
  const [read, setRead] = useState<XRead | null>(null);
  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();
    fetch('/api/affiliate-channel/x-post?url=' + encodeURIComponent(url), { credentials: 'same-origin', signal: controller.signal })
      .then(response => (response.ok ? response.json() as Promise<XRead> : null))
      .then(found => { if (found && !controller.signal.aborted) setRead(found); })
      // The post as Admin saved it still shows.
      .catch(() => {});
    return () => controller.abort();
  }, [url]);
  return read;
}

/**
 * A post on X as the dashboard draws it: as X handed it over where Proovd could read it, with the words Admin kept
 * (Admin may have trimmed them), and as Admin saved it until then.
 */
export function xViewOf(message: ShowcaseMessage, by: string, read: XRead | null): XPostView {
  const handle = (message.username?.trim() || by).replace(/^@/, '');
  if (read?.post) return { ...read.post, text: message.text.trim() || read.post.text, media: message.media?.length ? message.media : read.post.media };
  return {
    author: { name: null, handle, photo: message.photo ?? read?.photo ?? null, verified: false },
    text: message.text, media: message.media ?? read?.media ?? [], postedAt: null, url: message.url ?? '', quote: null, stats: null,
  };
}

/** A post on X in the card; pressed, it opens big in the post viewer, its videos playing there. */
export function XPostButton({ message, by, onOpen }: { message: ShowcaseMessage; by: string; onOpen: (item: StageItem) => void }) {
  const x = xViewOf(message, by, useXRead(message.url));
  const name = `${x.author.name ?? `@${x.author.handle}`}’s post on X`;
  return <button type="button" className={CARD} data-kind="x" aria-label={`Open ${name}`}
    onClick={() => onOpen({ name, frame: 'card', face: <XFace x={x} playing />, where: 'X', url: message.url })}>
    <XFace x={x} />
  </button>;
}

/* ── A podcast episode ───────────────────────────────────────────────────── */

/** An episode as Apple and Spotify say it (Proovd's server reads it); null where it could not be read. */
function useEpisode(url: string): EpisodeView | null | undefined {
  const [found, setFound] = useState<EpisodeView | null | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    setFound(undefined);
    fetch('/api/affiliate-channel/episode?url=' + encodeURIComponent(url), { credentials: 'same-origin', signal: controller.signal })
      .then(response => (response.ok ? response.json() as Promise<{ episode: EpisodeView }> : null))
      .then(body => { if (!controller.signal.aborted) setFound(body?.episode ?? null); })
      .catch(() => { if (!controller.signal.aborted) setFound(null); });
    return () => controller.abort();
  }, [url]);
  return found;
}

/**
 * An episode as the dashboard's CD: its art on the disc, its title, its show and its length, and its whole sound,
 * played from the card. One whose sound could not be found opens where it was posted, as the dashboard's does.
 */
export function EpisodeCard({ video, name, by, onPlaying }: { video: ShowcaseVideo; name: string; by: string; onPlaying: (playing: boolean) => void }) {
  const found = useEpisode(video.url);
  const episode: DiscEpisode = {
    art: video.thumbnail ?? found?.art ?? null,
    title: found?.title || video.title || name,
    by: found?.show || by,
    seconds: found?.seconds ?? null,
    audio: found?.audio ?? null,
  };
  return <div className={CARD} data-kind="episode" data-platform={video.platform}>
    {/* A new card once its sound is known, so nothing that played before it was can carry on. */}
    <DiscCard key={episode.audio ?? 'none'} episode={episode} label={episode.title} href={found === undefined || episode.audio ? null : video.url} onPlaying={onPlaying} />
  </div>;
}

/* ── A TikTok, playing ───────────────────────────────────────────────────── */

/** TikTok's player for a post, by its number: a video, or a post of pictures, which it shows one after another. */
export const tikTokPlayer = (id: string): string => `https://www.tiktok.com/player/v1/${id}`;

/** What TikTok's player says to the page, where it says it (`{ type, value, 'x-tiktok-player': true }`). */
function playerSaid(data: unknown): { type: string; value: unknown } | null {
  let said = data;
  if (typeof said === 'string') {
    try { said = JSON.parse(said); } catch { return null; }
  }
  if (!said || typeof said !== 'object' || (said as Record<string, unknown>)['x-tiktok-player'] !== true) return null;
  const { type, value } = said as { type?: unknown; value?: unknown };
  return typeof type === 'string' ? { type, value } : null;
}

/** TikTok's reasons a player does not play: a video it cannot find is gone; the rest may pass. */
const GONE = 1001;
/** A video that would not start by itself: TikTok's own play button is there for it, so the player stays. */
const NO_AUTOPLAY = 3002;

/**
 * TikTok's own player, filling the card. Where TikTok refuses to play the video here, its "Watch now" screen and its
 * way to the app are taken down: the video's still comes back, with a way to try again and a plain way to TikTok.
 */
export function TikTokPlayer({ src, title, url, still }: { src: string; title: string; url: string; still: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [refused, setRefused] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const heard = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const said = playerSaid(event.data);
      if (said?.type !== 'onPlayerError') return;
      const code = Number((said.value as { errorCode?: unknown } | null)?.errorCode);
      if (code !== NO_AUTOPLAY) setRefused(Number.isFinite(code) ? code : 0);
    };
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, []);
  if (refused !== null) {
    const gone = refused === GONE;
    return <div className="creator-matches__refused" role="group" aria-label={title}>
      {still}
      <span className="creator-matches__refused-shade" />
      <span className="creator-matches__refused-note">
        <strong>{gone ? 'This video is no longer on TikTok.' : 'TikTok won’t play this video here right now.'}</strong>
        <span className="creator-matches__refused-ways">
          {gone ? null : <button type="button" onClick={() => { setRefused(null); setAttempt(now => now + 1); }}>Try again</button>}
          <a href={url} target="_blank" rel="noopener noreferrer">Open on TikTok</a>
        </span>
      </span>
    </div>;
  }
  return <iframe
    key={attempt}
    ref={frame}
    className="creator-matches__player"
    data-platform="tiktok"
    src={src}
    title={title}
    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
    allowFullScreen
    referrerPolicy="strict-origin-when-cross-origin"
  />;
}
