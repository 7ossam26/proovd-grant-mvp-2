/**
 * What an affiliate has to show a Founder: up to three posts per platform,
 * up to three pictures, and the numbers to weigh them by. The one
 * editor both "Add affiliate" and an affiliate's own record use.
 *
 * ── The videos ─────────────────────────────────────────────────────────────
 * Admin gives the channel's address and Proovd reads its latest videos to pick
 * three from. Instagram's public profile embed includes covers for its posts.
 * A video can also be added by its own address.
 *
 * What else the channel says comes back with its videos, and is handed to the
 * parent (`onFound`): its audience, its handle and its picture.
 *
 * A podcast is its show on Spotify or Apple Podcasts (2026-11-19). With
 * Proovd's own Spotify key, a Spotify show's episodes are listed from Spotify
 * and play in Spotify's player. With none, or when Spotify turns it down,
 * Spotify gives a server the show's latest episode and no more, so its
 * episodes are listed from Apple Podcasts where the same show is there, and
 * play in Apple's player; the listing's note says which. A long list can be
 * searched by title.
 *
 * ── The posts ──────────────────────────────────────────────────────────────
 * For a writer: given their blog, its latest posts are listed from its feed,
 * and a chosen one is read whole as plain text (headings, paragraphs, quotes,
 * lists, code), with its picture shrunk here as a site's pictures are. A
 * Founder reads it on Proovd. A post can also be added by its own address.
 *
 * ── The pictures ───────────────────────────────────────────────────────────
 * For an affiliate with nothing to link, like a university club. Shrunk in the
 * browser the way a profile picture is, so they need no bucket. Given the
 * club's own website instead of a channel, the pictures on it are shown to
 * choose from (2026-11-19): drawn through Proovd's server, never from the
 * site itself, and only the ones chosen are kept.
 *
 * ── The numbers ────────────────────────────────────────────────────────────
 * Up to four, each what it counts and the figure, typed. A social channel starts with
 * the four a Founder asks about; anything else starts with one empty row,
 * since what counts for a club is the club’s own. Admin can also enter a follower count here.
 *
 * ── Only some parts, and nothing twice (2026-11-20) ────────────────────────
 * "Add affiliate" asks first where they post, and then draws only the parts
 * those places call for (`parts`): a YouTuber's videos and numbers, a writer's
 * posts. Their record draws every part. Repeated platform links are flagged beside the field.
 *
 * It holds what is being edited and nothing else. Saving is its parent's.
 */

import { GalleryPicture } from '../../../components/ShowcaseThumbnail.js';
import { Fragment, useEffect, useRef, useState, type ClipboardEvent, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import {
  SHOWCASE_LIMITS,
  SOCIAL_STAT_LABELS,
  canCropThumbnail,
  channelPlatformOf,
  compactCount,
  readVideoAddress,
  showcasePlatform,
  showcasePlatformCounts,
  readingMinutes,
  type AffiliateShowcase,
  type ShowcasePost,
  type ShowcaseStat,
  type ShowcaseVideo,
} from '@proovd/shared';
import { PostBody } from '../../../components/PostBody.js';
import { AdminRequestError } from '../api.js';
import { picturesIn } from '../pastedPictures.js';
import { originalShowcasePicture, photoDataUrl, showcasePictureDataUrl } from '../photo.js';
import { lookupChannel, prepareVideoThumbnail, readPost, resolveVideo, sitePicture, sitePictureUrl, type ChannelLookup, type ListedPost, type ListedVideo } from './api.js';
import { copiedGrid, hasProfileReader, keepProfilePosts, profileTarget, watchTikTokResult, type Capture } from './profileReader.js';
import { SpotifyListenerField } from './SpotifyListenerField.js';
import { isSpotifyShow } from '../../../lib/spotifyAudience.js';
import { LifetimeViewsField } from '../../../components/ChannelTotals.js';
import { ChannelsPart, MessagesPart } from './ShowcaseExtras.js';
import { ThumbnailCropEditor } from './ThumbnailCropEditor.js';
import { CoverImageInput, useCoverInput, VideoCoverInput } from './CoverImageInput.js';
import { repeatsAudience } from '../../../lib/audienceStats.js';
import { keepSlideOrder } from '../../../lib/showcaseOrder.js';
import { PostOrder } from './PostOrder.js';

/** The parts of what a Founder sees, in the order they are drawn. */
export type ShowcasePartName = 'videos' | 'posts' | 'x' | 'messages' | 'course' | 'pictures' | 'numbers' | 'channels';
export const SHOWCASE_PARTS: readonly ShowcasePartName[] = ['videos', 'posts', 'x', 'messages', 'course', 'pictures', 'numbers', 'channels'];

/** The places whose numbers start as the four a Founder asks of a social channel. */
export const SOCIAL: ReadonlySet<string> = new Set(['youtube', 'tiktok', 'instagram']);
const PLATFORM_WORDS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', spotify: 'Spotify', apple: 'Apple Podcasts', other: 'Link' };
const HEARD = new Set(['spotify', 'apple']);
/** A list longer than this can be searched by title. */
const RESULT_BATCH = 6;

function ResultList<T>({ items, label, className = '', expandAll = false, children }: {
  items: readonly T[]; label: string; className?: string; expandAll?: boolean; children: (item: T, at: number) => ReactNode;
}) {
  const [chosenLimit, setLimit] = useState<number | null>(null);
  const limit = chosenLimit ?? (expandAll ? items.length : RESULT_BATCH);
  return <>
    <ul className={`showcase-grid ${className}`} aria-label={label}>{items.slice(0, limit).map(children)}</ul>
    {items.length > RESULT_BATCH && <div className="showcase-results-actions">
      {limit < items.length && <button type="button" onClick={() => setLimit(limit + RESULT_BATCH)}>Show {Math.min(RESULT_BATCH, items.length - limit)} more</button>}
      {limit + RESULT_BATCH < items.length && <button type="button" onClick={() => setLimit(items.length)}>Show all {items.length}</button>}
      {limit > RESULT_BATCH && <button type="button" onClick={() => setLimit(RESULT_BATCH)}>Show fewer</button>}
      <small>{Math.min(limit, items.length)} of {items.length} shown</small>
    </div>}
  </>;
}

/** A title as it is searched: case and punctuation aside. */
const plain = (text: string | null | undefined): string => (text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function SelectedDetails({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const [expanded, setOpen] = useState(count === 1);
  return <div className="showcase-selection-details">
    <button type="button" aria-expanded={expanded} onClick={() => setOpen(!expanded)}>{label} ({count})</button>
    <div hidden={!expanded}>{children}</div>
  </div>;
}

/** The same post, whatever slash or tracking its address was given with. */
function samePost(a: string, b: string): boolean {
  return channelSourceKey(a) === channelSourceKey(b);
}
/** A picture on a site smaller than this each way is an icon or a spacer, not a picture of anything. */
const SMALL_SITE_PICTURE = 200;

/**
 * What the button beside the link will look for, from the link itself: a podcast's episodes, a site's pictures, or
 * videos. With no link typed yet it says `empty`, which is what the place the link is for would be read for.
 */
function findWords(link: string, empty = 'Find their videos'): string {
  const typed = link.trim().toLowerCase();
  if (!typed) return empty;
  if (/(^|[/.])(spotify\.com|podcasts\.apple\.com)\//.test(typed)) return 'Find their episodes';
  if (/(^|[/.])(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)([/?#]|$)/.test(typed)) return 'Find their videos';
  return 'Read their site';
}

/** The rows the numbers start as, for the channel Admin chose: the four social ones, or one of the affiliate's own. */
export function starterStats(platform: string): ShowcaseStat[] {
  return SOCIAL.has(platform) ? SOCIAL_STAT_LABELS.map((label) => ({ label, value: '' })) : [{ label: '', value: '' }];
}

/** What is worth sending: rows with nothing in them are rows left empty. */
export function trimmedShowcase(showcase: AffiliateShowcase): AffiliateShowcase {
  const courseUrl = showcase.course?.url?.trim();
  return {
    ...(showcase.course ? { course: { ...showcase.course, title: showcase.course.title?.trim() || null,
      url: courseUrl && !/^[a-z][\w+.-]*:/i.test(courseUrl) ? `https://${courseUrl}` : courseUrl || null } } : {}),
    ...(showcase.reach && (showcase.reach.postViews || showcase.reach.lifetimeViews != null || showcase.reach.audience?.trim() || showcase.reach.showFollowers === false || showcase.reach.showViews === false || showcase.reach.hiddenStats?.length || showcase.reach.statOrder?.length) ? { reach: showcase.reach } : {}),
    videos: showcase.videos,
    ...(showcase.displayOrder ? { displayOrder: showcase.displayOrder } : {}),
    posts: showcase.posts ?? [],
    messages: showcase.messages ?? [],
    pictures: showcase.pictures,
    ...(showcase.pictureCrops?.some(Boolean) && { pictureCrops: showcase.pictureCrops }),
    // What is written on a picture goes with it; with nothing written on any, nothing is sent.
    ...((showcase.captions ?? []).some((caption) => caption.trim()) ? { captions: showcase.pictures.map((_, at) => (showcase.captions?.[at] ?? '').trim()) } : {}),
    stats: showcase.stats
      .map((stat) => ({ label: stat.label.trim(), value: stat.value.trim() }))
      .filter((stat) => stat.label && stat.value),
    // A platform's row with no link in it is a row left empty.
    channels: (showcase.channels ?? [])
      .map((channel) => ({ ...channel, url: channel.url.trim(), audience: channel.audience?.trim() || null }))
      .filter((channel) => channel.url),
  };
}

/** A row with a figure and no word for it, or the other way round: the one thing the server would refuse. */
export const halfFilledStat = (showcase: AffiliateShowcase): boolean =>
  showcase.stats.some((stat) => Boolean(stat.label.trim()) !== Boolean(stat.value.trim()) && Boolean(stat.value.trim()));

export const refusalWords = (caught: unknown): string => {
  if (!(caught instanceof AdminRequestError)) return 'That could not be read. Check your connection and try again.';
  const { whatHappened, title, next } = caught.detail;
  return [whatHappened ?? title, next].filter(Boolean).join(' ');
};

const sameVideo = (a: Pick<ShowcaseVideo, 'url' | 'platform'>, b: Pick<ShowcaseVideo, 'url' | 'platform'>) => a.url === b.url ||
  (a.platform === 'instagram' && b.platform === 'instagram' && Boolean(readVideoAddress(a.url)?.id) && readVideoAddress(a.url)?.id === readVideoAddress(b.url)?.id);

function platformFullMessage(item: { url: string; platform?: ShowcaseVideo['platform'] }): string {
  const platform = showcasePlatform(item);
  return `Three posts from ${PLATFORM_WORDS[platform] ?? platform} are already chosen. Take one off to choose another.`;
}

/** `2026-11-18T15:00:00+00:00` → `18 Nov`. */
function shortDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function missingCover(platform: ShowcaseVideo['platform'], minimumAge?: number) {
  if (platform !== 'instagram') return 'The cover could not be prepared. Try again, paste an image, or upload one.';
  return minimumAge
    ? "Instagram limits this post to viewers aged " + minimumAge + " and over. You can add a cover shared by the creator."
    : "Instagram did not share a cover for this post. You can paste or upload one.";
}

/** A video's still, or its platform's name where there is none. */
export function VideoStill({ video }: { video: ShowcaseVideo & { coverSource?: string | null } }) {
  const tall = readVideoAddress(video.url)?.tall ?? false;
  const image = video.thumbnail ?? (video.coverSource ? sitePictureUrl(video.coverSource) : null);
  return (
    <span className="showcase-still" data-tall={tall || HEARD.has(video.platform) || undefined} data-platform={video.platform}>
      {image ? <img src={image} alt="" loading="lazy" /> : <b>{PLATFORM_WORDS[video.platform] ?? 'Link'}</b>}
    </span>
  );
}

/** A channel being read from its link: where the reading stands, and what came back. */
export interface ChannelReading {
  reading: boolean;
  problem: string | null;
  find: (url?: string, pasted?: Capture, interactive?: boolean) => Promise<void>;
}

interface ChannelSource {
  link: string;
  found: ChannelLookup;
  type?: string;
}

/** Paths and query parameters can identify different channels or feeds on the same host. */
export function channelSourceKey(link: string): string {
  const target = profileTarget(link);
  if (target?.platform === 'tiktok') return 'tiktok.com/@' + target.handle.toLowerCase();
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    for (const name of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|si$)/i.test(name)) url.searchParams.delete(name);
    }
    return url.host.toLowerCase().replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search;
  } catch {
    return link.trim();
  }
}

export function useChannelSources(onProgress?: (source: ChannelSource) => void) {
  const [sources, setSources] = useState<ChannelSource[]>([]);
  const listeners = useRef(new Map<string, () => void>());
  const notify = useRef(onProgress);
  notify.current = onProgress;
  useEffect(() => {
    const active = listeners.current;
    return () => { for (const stop of active.values()) stop(); active.clear(); };
  }, []);
  function storeSource(source: ChannelSource) {
    setSources(previous => {
      const key = channelSourceKey(source.link);
      const at = previous.findIndex(item => item.type === source.type && channelSourceKey(item.link) === key);
      return at < 0 ? [...previous, source] : previous.map((item, index) => index === at
        ? { ...source, found: keepProfilePosts(source.found, item.found) } : item);
    });
  }
  function remember(source: ChannelSource) {
    storeSource(source);
    const key = [source.type ?? '', channelSourceKey(source.link)].join('|');
    listeners.current.get(key)?.();
    listeners.current.delete(key);
    const stop = watchTikTokResult(source.link, source.found, found => {
      const updated = { ...source, found };
      storeSource(updated);
      notify.current?.(updated);
    });
    if (stop) listeners.current.set(key, stop);
  }
  return { sources, remember };
}

/**
 * Reads a channel, a podcast or a website from its link: the one link an
 * affiliate's record reads from. "Add affiliate" has a link for each place they
 * post, so it holds its own reading and hands it in as `lookup`.
 */
function useChannelReading(channel: string, onFound?: (found: ChannelLookup, link: string) => void) {
  const [reading, setReading] = useState(false);
  const { sources, remember } = useChannelSources(source => onFound?.(source.found, source.link));
  const [problem, setProblem] = useState<string | null>(null);
  async function find(url = channel.trim(), pasted?: Capture, interactive = false) {
    if (reading || !url) return;
    setReading(true);
    setProblem(null);
    try {
      const next = await lookupChannel(url, pasted, interactive);
      remember({ link: url, found: next });
      onFound?.(next, url);
    } catch (caught: unknown) {
      setProblem(refusalWords(caught));
    } finally {
      setReading(false);
    }
  }
  return { reading, sources, problem, find, remember };
}

/**
 * The link and the button that reads it. Where there are several, one for each place they post, each says what its
 * own place is read for while it is empty (`emptyWords`), and waits while another is being read (`waiting`).
 */
export function ChannelFind({ profileOnly = false, tikTok = false, lookup, channel, onChannel, label = 'Channel link', disabled = false, placeholder = 'https://youtube.com/@mayaspeaks', emptyWords, waiting = false, invalid = false }: {
  lookup: ChannelReading;
  profileOnly?: boolean;
  tikTok?: boolean;
  channel: string;
  onChannel: (next: string) => void;
  label?: string;
  disabled?: boolean;
  placeholder?: string;
  emptyWords?: string;
  waiting?: boolean;
  invalid?: boolean;
}) {
  const target = profileOnly ? null : profileTarget(channel);
  const [pasteError, setPasteError] = useState('');
  const [pasteNotice, setPasteNotice] = useState('');
  function accountLink(raw: string) {
    const link = raw.trim();
    return tikTok && /^@[\w.]{1,32}$/.test(link) ? 'https://www.tiktok.com/' + link : link;
  }
  function find() {
    const link = accountLink(channel);
    if (link !== channel) onChannel(link);
    void lookup.find(link);
  }
  return (
    <>
      <div className="showcase-find">
        <label>
          <span>{label}</span>
          <input
            placeholder={placeholder}
            name="channel"
            autoComplete="off"
            // A link: a phone shows its link keyboard and leaves the letters as they are typed.
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            value={channel}
            disabled={disabled || lookup.reading}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => onChannel(event.target.value)}
            onPaste={event => {
              const pasted = accountLink(event.clipboardData.getData('text/plain'));
              const field = event.currentTarget;
              if (profileOnly || waiting || lookup.reading || (field.value && (field.selectionStart !== 0 || field.selectionEnd !== field.value.length))) return;
              const publicProfile = profileTarget(pasted) || isSpotifyShow(pasted) || /^(?:https?:\/\/)?(?:www\.)?youtube\.com\/(?:@[\w.-]+|(?:channel|c|user)\/[\w.-]+)\/?(?:[?#]\S*)?$/i.test(pasted);
              if (!publicProfile) return;
              event.preventDefault();
              onChannel(pasted);
              void lookup.find(pasted);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (!profileOnly && !waiting) find();
              }
            }}
          />
        </label>
        {!profileOnly && <button type="button" disabled={disabled || waiting || lookup.reading || !channel.trim()} onClick={find}>
          {lookup.reading ? 'Reading their link…' : findWords(accountLink(channel), emptyWords)}
        </button>}
      </div>
      {target && <details className="showcase-reader-help"><summary>Import up to 30 posts from this profile</summary>
        {target.platform === 'instagram' ? <p>Paste the profile or Reels link to import the first 30 public reels in Instagram’s order, including pinned reels.</p>
          : hasProfileReader() ? <><p>Find their videos runs in the background. You can also open the profile reader manually.</p>
            <button type="button" disabled={disabled || waiting || lookup.reading} onClick={() => void lookup.find(channel, undefined, true)}>Open TikTok reader</button></>
          : <p>Proovd reads the latest 30 public posts from the creator's profile. To read the grid in this browser, you can use the <a href="/tools/proovd-profile-reader.zip" download>Proovd Profile Reader</a>. Unzip the download.
            In Chrome or Edge, open Manage extensions, turn on Developer mode, choose Load unpacked and select the extracted folder.
            Reload this admin page in that browser.</p>}
        <p>You can also <a href={target.url} target="_blank" rel="noreferrer">open the profile</a> in any browser, scroll until the posts are visible, then select and copy the grid. Include the view counts to import a subtotal for those posts.</p>
        <label>Paste the profile grid<input value="" onChange={() => {}} placeholder="Paste copied posts or post links" disabled={disabled || waiting || lookup.reading}
          onPaste={event => {
            event.preventDefault();
            const grid = copiedGrid(target, event.clipboardData.getData('text/html'), event.clipboardData.getData('text/plain'));
            setPasteNotice('');
            if (!grid.posts?.length) { setPasteError('This selection has no post links from this profile. Copy the post grid or a list of post links.'); return; }
            setPasteError('');
            if (!grid.posts.some(post => post.views !== null)) setPasteNotice('The pasted posts contained no view counts. Copy the tiles with their view counts to include them in the total.');
            void lookup.find(channel, grid);
          }} /></label>
        {pasteError && <p role="alert">{pasteError}</p>}
        {pasteNotice && <p role="status">{pasteNotice}</p>}
      </details>}
      {lookup.problem ? <p className="showcase-note" role="alert">{lookup.problem}</p> : null}
    </>
  );
}

/**
 * What a reading says that is not a list to choose from: why nothing could be listed, and that a site's pictures
 * were found. Drawn under the link that was read.
 */
type PublicChannelAction = (url: string, result: ChannelLookup) => void;

function PublicYoutubeOption({ handle, onUse, disabled }: { handle: string; onUse: PublicChannelAction; disabled?: boolean }) {
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<ChannelLookup | null>(null);
  const [error, setError] = useState('');
  const url = 'https://www.youtube.com/' + handle;
  async function find() {
    setReading(true);
    setError('');
    try {
      const found = await lookupChannel(url);
      if (found.platform === 'youtube' && found.videos.length) setResult(found);
      else setError('No public YouTube videos were found at ' + handle + '.');
    } catch (cause) { setError(refusalWords(cause)); }
    finally { setReading(false); }
  }
  if (!result) return <>
    <button type="button" disabled={reading || disabled} onClick={() => void find()}>{reading ? 'Checking YouTube…' : 'Find ' + handle + ' on YouTube'}</button>
    {error && <p role="status" className="showcase-note">{error}</p>}
  </>;
  return <div className="inline-actions">
    <a href={url} target="_blank" rel="noreferrer">{result.profile.name || handle} on YouTube</a>
    <button type="button" disabled={disabled} onClick={() => onUse(url, result)}>Use YouTube channel ({result.videos.length} {result.videos.length === 1 ? 'video' : 'videos'})</button>
  </div>;
}

export function ReadingNotes({ found, forCourse = false, onContinue, onUseYoutube, disabled }: {
  found: ChannelLookup | null; forCourse?: boolean; onContinue?: () => void; onUseYoutube?: PublicChannelAction; disabled?: boolean;
}) {
  if (!found) return null;
  const instagramProfileOnly = found.platform === 'instagram' && !found.listed &&
    Boolean(found.profileRestricted || found.profile.name || found.profile.photo || found.audience);
  const counted = Object.keys(found.postViews ?? {}).length;
  const coverage = counted.toLocaleString() + (found.totalPosts == null ? '' : ' of ' + found.totalPosts.toLocaleString());
  if (forCourse && found.sitePictures.length === 0) {
    return <p className="showcase-note" role="status">
      {found.pageReadFailed ? found.note : 'No course pictures were found.'}{' '}
      <a href="#showcase-course-paste">Paste or upload a course cover</a>.
    </p>;
  }
  return (
    <>
      {found.platform === 'tiktok' && found.listed && found.counting &&
        <p className="showcase-note" role="status">Counting views across this account. Checked {coverage} public posts.</p>}
      {found.platform === 'tiktok' && found.listed && found.counting === false && found.publicPostViewsTotal === undefined &&
        <p className="showcase-note" role="status">View counts available for {coverage} public posts. The full public total is unconfirmed.</p>}
      {!found.listed && found.note && <p className="showcase-note" role="status">{found.note}{instagramProfileOnly && ' You can use the public profile details without signing in.'}</p>}
      {instagramProfileOnly && <div className="inline-actions">
        {onContinue && <button type="button" disabled={disabled} onClick={onContinue}>Continue with profile</button>}
        {onUseYoutube && found.profile.handle && /^@[\w.]{1,30}$/.test(found.profile.handle) &&
          <PublicYoutubeOption key={found.profile.handle} handle={found.profile.handle} onUse={onUseYoutube} disabled={disabled} />}
      </div>}
      {!forCourse && found.posts?.length ? (
        <p className="showcase-note" role="status">{found.posts.length} articles found. Choose the ones to show under Their posts.</p>
      ) : found.sitePictures.length > 0 ? (
        <p className="showcase-note" role="status">
          {found.profile.name ? `${found.profile.name}: pictures` : 'Pictures'} found on their site. Choose from them under Pictures below.
        </p>
      ) : null}
    </>
  );
}

interface Props {
  value: AffiliateShowcase;
  setPendingCovers: Dispatch<SetStateAction<number>>;
  onChange: (next: AffiliateShowcase) => void;
  /** Their channel's address, as typed. */
  channel: string;
  onChannel: (next: string) => void;
  /** A channel, once read: for the parent to take its audience, handle and picture from. */
  onFound?: (found: ChannelLookup) => void;
  disabled?: boolean;
  /** Says the field's name in the affiliate's own words: `Maya’s channel link`. Absent → `Channel link`. */
  channelLabel?: string;
  mainAudience?: string | null;
  /** One of their site's pictures, chosen as their profile picture: cropped and shrunk, for the parent to keep. */
  onPhoto?: (photo: string) => void;
  /**
   * The reading of their link, where the parent holds it and draws the link itself, with what the reading says
   * under it (`ReadingNotes`); absent → this draws the link and those lines too.
   */
  sources?: readonly ChannelSource[];
  courseLink?: string;
  /** The parts to draw, where only some are called for. Absent → every part, as on an affiliate's record. */
  parts?: readonly ShowcasePartName[];
  /** The link a Founder already has as their main one, so it is not given again among their other platforms. */
  mainLink?: string | null;
}

export function ShowcaseEditor({ value, onChange: emit, setPendingCovers, channel, onChannel, onFound, onPhoto, sources: suppliedSources, parts, courseLink, mainLink = null, mainAudience, disabled = false, channelLabel = 'Channel link' }: Props) {
  const lookup = useChannelReading(channel, (found, link) => {
    if (channelSourceKey(channel) === channelSourceKey(link)) onFound?.(found);
    const now = latest.current;
    const key = channelSourceKey(link);
    const metrics = (current: { audience?: string | null; lifetimeViews?: number; lifetimeViewsFromPosts?: boolean; postViews?: Record<string, number> }) => {
      const audience = found.audienceCount === undefined ? found.audience : found.audienceCount.toLocaleString('en-US') + ' followers';
      const measured = found.publicPostViewsTotal !== undefined;
      const views = found.publicPostViewsTotal ?? found.lifetimeViews;
      return { ...(found.postViews && (measured || !current.lifetimeViewsFromPosts)
        ? { postViews: measured ? found.postViews : { ...current.postViews, ...found.postViews } } : {}),
        ...(!current.audience?.trim() && audience ? { audience } : {}),
        ...((current.lifetimeViews === undefined || current.lifetimeViewsFromPosts) && views !== undefined
          ? { lifetimeViews: views, lifetimeViewsFromPosts: measured || undefined } : {}) };
    };
    if (mainLink && channelSourceKey(mainLink) === key) {
      const additions = metrics({ ...now.reach, audience: now.reach?.audience || mainAudience });
      if (Object.keys(additions).length) onChange({ ...now, reach: { ...now.reach, ...additions } });
    } else if (now.channels?.some(account => channelSourceKey(account.url) === key)) {
      onChange({ ...now, channels: now.channels.map(account => channelSourceKey(account.url) === key ? { ...account, ...metrics(account) } : account) });
    }
  });
  const sources = [...new Map((suppliedSources ?? lookup.sources).map(source => [channelSourceKey(source.link), source])).values()];
  const multiple = sources.length > 1;
  const sitePictures = [...new Set(sources.flatMap(({ found }) => found.sitePictures))];
  const shows = (part: ShowcasePartName): boolean => !parts || parts.includes(part);
  const [link, setLink] = useState('');
  const [adding, setAdding] = useState(false);
  const linkQueue = useRef(Promise.resolve());
  const queuedLinks = useRef(new Set<string>());
  const [readingCover, setReadingCover] = useState<string | null>(null);
  const [coverNotices, setCoverNotices] = useState<Record<string, string>>({});
  const initialMissing = useRef(value.videos.filter(video => video.platform === 'instagram' && !video.thumbnail));
  const [importsPending, setImportsPending] = useState(0);
  const [importNote, setImportNote] = useState('');
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  // Their site's pictures: which were chosen (by address, with the picture kept for each), which turned out to be
  // an icon or would not load, and which one is being fetched now.
  const [fromSite, setFromSite] = useState<Record<string, string>>({});
  const [unfit, setUnfit] = useState<ReadonlySet<string>>(new Set());
  const [fetching, setFetching] = useState<string | null>(null);
  // A long list of episodes, searched by title.
  const [searches, setSearches] = useState<Record<string, string>>({});
  const [viewFilters, setViewFilters] = useState<Record<string, { minimum: string; sort: string }>>({});
  // Their posts: which one is being read now, the link of one, and what went wrong.
  const [readingPost, setReadingPost] = useState<string | null>(null);
  const [postLink, setPostLink] = useState('');
  const [postProblem, setPostProblem] = useState<string | null>(null);
  // What is being edited as it is now, for what finishes after a wait: a change made meanwhile is not lost.
  const latest = useRef(value);
  latest.current = value;
  /** Every change goes through here, so what is written on a picture stays with it: added, taken off or moved. */
  const onChange = (next: AffiliateShowcase) => {
    const before = latest.current;
    if (next.pictures !== before.pictures) {
      const written = new Map(before.pictures.map((picture, at) => [picture, before.captions?.[at] ?? '']));
      const crops = new Map(before.pictures.map((picture, at) => [picture, before.pictureCrops?.[at] ?? null]));
      next = { ...next, pictureCrops: next.pictures.map(picture => crops.get(picture) ?? null), captions: next.pictures.map((picture) => written.get(picture) ?? '') };
    }
    next = keepSlideOrder(before, next);
    latest.current = next;
    emit(next);
  };
  const setCaption = (at: number, text: string) =>
    emit({ ...value, captions: value.pictures.map((_, index) => (index === at ? text : value.captions?.[index] ?? '')) });
  const courseInput = useCoverInput({
    original: true,
    active: shows('course'), disabled, setPendingCovers,
    onCover: (cover, from) => {
      const now = latest.current;
      const source = sources.find(item => typeof from === 'string' && item.found.sitePictures.includes(from));
      if (source && typeof from === 'string') setFromSite(current => ({ ...current, [from]: cover }));
      const url = now.course ? now.course.url : courseLink || source?.link;
      onChange({ ...now, course: { ...now.course, cover, url: url?.trim() || null, title: now.course?.title ?? source?.found.profile.name ?? null } });
    },
  });
  const posts = value.posts ?? [];
  const counts = showcasePlatformCounts(value);
  const countFor = (platform: string) => counts.get(platform) ?? 0;
  const fullFor = (item: { url: string; platform?: ShowcaseVideo['platform'] }) => countFor(showcasePlatform(item)) >= SHOWCASE_LIMITS.perPlatform;
  const chosen = (video: ShowcaseVideo) => value.videos.some((item) => sameVideo(item, video));
  const setVideos = (videos: ShowcaseVideo[]) => onChange({ ...value, videos });

  async function linkedVideo(url: string): Promise<{ video: ShowcaseVideo; minimumAge?: number }> {
    const address = readVideoAddress(url);
    const listed = address && sources.flatMap(source => source.found.videos).find(item => sameVideo(item, address));
    if (listed) {
      const thumbnail = await prepareVideoThumbnail(listed);
      if (thumbnail) return { video: { url: address.url, platform: listed.platform, title: listed.title, thumbnail } };
    }
    const { video, minimumAge } = await resolveVideo(url);
    return { video: { ...video, title: video.title ?? listed?.title ?? null }, minimumAge };
  }

  async function fillMissingCover(url: string, active: () => boolean) {
    try {
      const { video, minimumAge } = await linkedVideo(url);
      const now = latest.current;
      if (!active() || !now.videos.some(item => item.url === url && !item.thumbnail)) return;
      if (video.thumbnail) {
        onChange({ ...now, videos: now.videos.map(item => item.url === url
          ? { ...item, thumbnail: video.thumbnail, title: item.title ?? video.title } : item) });
      } else {
        setCoverNotices(current => ({ ...current, [url]: missingCover(video.platform, minimumAge) }));
      }
    } catch (cause) {
      if (active()) setCoverNotices(current => ({ ...current, [url]: refusalWords(cause) }));
    }
  }

  // Only backfill what was missing when this editor opened. Later edits and uploads take precedence.
  useEffect(() => {
    const missing = initialMissing.current;
    if (!missing.length) return;
    let active = true;
    const timer = setTimeout(() => {
      setPendingCovers(count => count + 1);
      void Promise.all(missing.map(({ url }) => fillMissingCover(url, () => active)))
        .finally(() => setPendingCovers(count => count - 1));
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, []);

  async function findCover(url: string) {
    if (readingCover) return;
    setReadingCover(url);
    setPendingCovers(count => count + 1);
    try { await fillMissingCover(url, () => true); }
    finally {
      setReadingCover(null);
      setPendingCovers(count => count - 1);
    }
  }

  async function importCoveredVideos(picks: ListedVideo[]) {
    if (!picks.length) return;
    const before = latest.current;
    const room = SHOWCASE_LIMITS.perPlatform - (showcasePlatformCounts(before).get(showcasePlatform(picks[0]!)) ?? 0);
    const items = picks.filter(item => !before.videos.some(existing => sameVideo(item, existing))).slice(0, Math.max(0, room));
    if (!items.length) return;
    // Reserve the slots in click order while the encoder runs. Admin can keep picking and reordering.
    const drafts: ShowcaseVideo[] = items.map(({ url, platform, title }) => ({ url, platform, title, thumbnail: null }));
    onChange({ ...before, videos: [...before.videos, ...drafts] });
    setImportsPending(count => count + 1);
    setImportNote('');
    setPendingCovers(count => count + 1);
    try {
      const prepared = await Promise.all(items.map(async (item, at) => {
        const draft = drafts[at]!;
        const thumbnail = await prepareVideoThumbnail(item);
        let selected = { ...draft, thumbnail };
        let minimumAge: number | undefined;
        // The single-post endpoint can also read a larger still than the channel listing returned.
        if (!thumbnail && (item.platform === 'instagram' || (!item.thumbnail && !item.coverSource && item.platform !== 'other'))) {
          try {
            const result = await resolveVideo(item.url);
            selected = { ...draft, thumbnail: result.video.thumbnail, title: result.video.title ?? item.title };
            minimumAge = result.minimumAge;
          } catch { /* Keep the chosen post if its public page is unavailable. */ }
        }
        const now = latest.current;
        // A removal, re-selection, or manually supplied cover supersedes this particular import.
        if (!now.videos.includes(draft)) return null;
        if (!selected.thumbnail) setCoverNotices(current => ({ ...current, [item.url]: missingCover(item.platform, minimumAge) }));
        onChange({ ...now, videos: now.videos.map(video => video === draft ? selected : video) });
        return selected;
      }));
      const added = prepared.filter(item => item !== null);
      if (!added.length) return;
      const missing = added.filter(item => !item.thumbnail).length;
      setImportNote(`${added.length} ${PLATFORM_WORDS[picks[0]!.platform]} ${added.length === 1 ? 'post' : 'posts'} selected.` +
        (missing ? ` ${missing} ${missing === 1 ? 'cover was' : 'covers were'} unavailable. You can add a cover under Edit video covers and crops.` : ''));
    } finally {
      setImportsPending(count => count - 1);
      setPendingCovers(count => count - 1);
    }
  }

  function toggle(video: ListedVideo) {
    if (chosen(video)) setVideos(value.videos.filter((item) => !sameVideo(item, video)));
    else if (!fullFor(video)) void importCoveredVideos([video]);
  }

  function addByLink(typed = link.trim()) {
    if (!typed || queuedLinks.current.has(typed)) return;
    queuedLinks.current.add(typed);
    setAdding(true);
    setPendingCovers(count => count + 1);
    linkQueue.current = linkQueue.current.then(() => importLink(typed)).finally(() => {
      queuedLinks.current.delete(typed);
      setAdding(queuedLinks.current.size > 0);
      setPendingCovers(count => count - 1);
    });
  }

  async function addVideoFile(file: File) {
    setLinkProblem(null);
    if ((!/\.mp4$/i.test(file.name) && file.type !== 'video/mp4') || !file.size || file.size > 25 * 1024 * 1024) {
      setLinkProblem('Choose an MP4 video up to 25 MB.');
      return;
    }
    setPendingCovers(count => count + 1);
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('The video file could not be opened.'));
        reader.readAsDataURL(file.slice(0, file.size, 'video/mp4'));
      });
      const now = latest.current;
      const video: ShowcaseVideo = { url, platform: 'other', thumbnail: null, title: file.name.replace(/\.mp4$/i, '').slice(0, SHOWCASE_LIMITS.title) };
      if (now.videos.some(item => item.url === url)) setLinkProblem('That video is already selected.');
      else if ((showcasePlatformCounts(now).get(showcasePlatform(video)) ?? 0) >= SHOWCASE_LIMITS.perPlatform) setLinkProblem(platformFullMessage(video));
      else onChange({ ...now, videos: [...now.videos, video] });
    } catch {
      setLinkProblem('The video file could not be opened.');
    } finally {
      setPendingCovers(count => count - 1);
    }
  }

  async function importLink(typed: string) {
    setLinkProblem(null);
    try {
      const { video, minimumAge } = await linkedVideo(typed);
      const now = latest.current;
      if (now.videos.some(item => sameVideo(item, video))) setLinkProblem('That one is chosen already.');
      else if ((showcasePlatformCounts(now).get(showcasePlatform(video)) ?? 0) >= SHOWCASE_LIMITS.perPlatform) setLinkProblem(platformFullMessage(video));
      else {
        onChange({ ...now, videos: [...now.videos, video] });
        if (!video.thumbnail) {
          setCoverNotices(current => ({ ...current, [video.url]: missingCover(video.platform, minimumAge) }));
        }
        setLink(current => current.trim() === typed ? '' : current);
      }
    } catch (caught: unknown) {
      setLinkProblem(refusalWords(caught));
    }
  }

  async function addPictures(files: readonly File[]) {
    if (disabled || !files.length) return;
    const room = SHOWCASE_LIMITS.pictures - latest.current.pictures.length;
    if (room <= 0) {
      setPictureProblem('Three are chosen already. Take one off first.');
      return;
    }
    setPendingCovers(count => count + 1);
    setPictureProblem(null);
    try {
      const added: string[] = [];
      for (const file of files.slice(0, room)) added.push(await originalShowcasePicture(file));
      const now = latest.current;
      const unique = [...new Set([...now.pictures, ...added])];
      const pictures = unique.slice(0, SHOWCASE_LIMITS.pictures);
      if (pictures.length > now.pictures.length) onChange({ ...now, pictures });
      if (files.length > room || unique.length > pictures.length) setPictureProblem('You can add up to three pictures.');
      else if (pictures.length === now.pictures.length) setPictureProblem('That picture is already in the gallery.');
    } catch (caught: unknown) {
      setPictureProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Try another.');
    } finally {
      setPendingCovers(count => count - 1);
    }
  }

  function pastePictures(event: ClipboardEvent<HTMLElement>) {
    if (event.target instanceof HTMLTextAreaElement && event.clipboardData.getData('text/plain')) return;
    const files = picturesIn(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    void addPictures(files);
  }

  /** Chooses one of their site's pictures, or takes it back off. */
  async function toggleSitePicture(address: string) {
    if (fetching) return;
    setPictureProblem(null);
    const kept = fromSite[address];
    if (kept && value.pictures.includes(kept)) {
      onChange({ ...value, pictures: value.pictures.filter((picture) => picture !== kept) });
      return;
    }
    if (value.pictures.length >= SHOWCASE_LIMITS.pictures) {
      setPictureProblem('Three are chosen already. Take one off first.');
      return;
    }
    setFetching(address);
    setPendingCovers(count => count + 1);
    try {
      const picture = await originalShowcasePicture(await sitePicture(address));
      setFromSite((current) => ({ ...current, [address]: picture }));
      const now = latest.current;
      if (!now.pictures.includes(picture)) {
        if (now.pictures.length < SHOWCASE_LIMITS.pictures) onChange({ ...now, pictures: [...now.pictures, picture] });
        else setPictureProblem('Three are chosen already. Take one off first.');
      }
    } catch (caught: unknown) {
      setPictureProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Choose another.');
    } finally {
      setFetching(null);
      setPendingCovers(count => count - 1);
    }
  }

  /** One of their site's pictures as their profile picture: cropped square and shrunk, as an uploaded one is. */
  async function sitePhoto(address: string) {
    if (fetching) return;
    setPictureProblem(null);
    setFetching(address);
    try {
      onPhoto?.(await photoDataUrl(await sitePicture(address)));
    } catch (caught: unknown) {
      setPictureProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Choose another.');
    } finally {
      setFetching(null);
    }
  }

  /** One post, read whole, with its picture shrunk here: ready to keep. */
  async function takePost(url: string, feed: string | null, listed: ListedPost | null): Promise<ShowcasePost> {
    const { post } = await readPost(url, feed).catch((error: unknown) => {
      if (!listed || !(error instanceof AdminRequestError) || error.detail.error !== 'unreadable') throw error;
      const site = sources.find(s => s.found.posts?.some(p => p.url === url))?.found.profile.name;
      return { post: { ...listed, site: site ?? new URL(url).hostname, body: [], cut: true } };
    });
    let cover: string | null = null;
    const address = post.cover ?? listed?.cover;
    if (address) {
      try {
        cover = await showcasePictureDataUrl(await sitePicture(address));
      } catch {
        // A post whose picture will not come is kept without one.
        cover = null;
      }
    }
    return { url: post.url, title: post.title, site: post.site, publishedAt: post.publishedAt ?? listed?.publishedAt ?? null, cover, body: post.body, cut: post.cut };
  }

  async function addPost(url: string, feed: string | null, listed: ListedPost | null) {
    if (readingPost) return;
    setPostProblem(null);
    if (fullFor({ url })) {
      setPostProblem(platformFullMessage({ url }));
      return;
    }
    setReadingPost(url);
    try {
      const post = await takePost(url, feed, listed);
      const now = latest.current;
      if ((now.posts ?? []).some((kept) => samePost(kept.url, post.url))) setPostProblem('That one is chosen already.');
      else if ((showcasePlatformCounts(now).get(showcasePlatform(post)) ?? 0) >= SHOWCASE_LIMITS.perPlatform) setPostProblem(platformFullMessage(post));
      else {
        onChange({ ...now, posts: [...(now.posts ?? []), post] });
        setPostLink(current => current.trim() === url ? '' : current);
      }
    } catch (caught: unknown) {
      setPostProblem(refusalWords(caught));
    } finally {
      setReadingPost(null);
    }
  }

  function togglePost(listed: ListedPost, feed: string | null) {
    const kept = posts.find(post => samePost(post.url, listed.url));
    if (kept) onChange({ ...value, posts: posts.filter(post => post !== kept) });
    else void addPost(listed.url, feed, listed);
  }

  function addPostByLink() {
    if (postLink.trim()) void addPost(postLink.trim(), null, null);
  }

  const setStat = (at: number, part: Partial<ShowcaseStat>) =>
    onChange({ ...value, stats: value.stats.map((stat, index) => (index === at ? { ...stat, ...part } : stat)) });

  /**
   * The numbers the channel's videos add up to, written over the rows that count the same thing. Never their
   * audience: that is the audience size, and a number that says it again is one a Founder would see twice.
   */
  function fillSuggested(suggested: ShowcaseStat[]) {
    const next = value.stats.map((stat) => ({ ...stat }));
    const offered = new Set(suggested.map((stat) => stat.label.toLowerCase()));
    for (const one of suggested) {
      const at = next.findIndex((stat) => stat.label.trim().toLowerCase() === one.label.toLowerCase());
      if (at >= 0) {
        next[at]!.value = one.value;
        continue;
      }
      // No row counts this yet (TikTok's likes in all, where a row asks for average likes): it takes the first
      // row left empty that the channel has nothing for, else a row of its own while there is room.
      const free = next.findIndex((stat) => !stat.value.trim() && !offered.has(stat.label.trim().toLowerCase()));
      if (free >= 0) next[free] = { ...one };
      else if (next.length < SHOWCASE_LIMITS.stats) next.push({ ...one });
    }
    onChange({ ...value, stats: next });
  }

  const order = <PostOrder value={value} disabled={disabled} onChange={next => { latest.current = next; emit(next); }} />;
  return (
    <div className="showcase-editor">
      {!suppliedSources && order}
      {shows('videos') ? (
      <section className="showcase-part" aria-labelledby="showcase-videos-title">
        <div className="showcase-part__head">
          <h3 id="showcase-videos-title">Their videos or episodes</h3>
          <p>Choose up to three posts per platform. A Founder can watch the videos or listen to the episodes here.</p>
        </div>

        {suppliedSources ? null : (
          <>
            <ChannelFind lookup={lookup} channel={channel} onChannel={onChannel} tikTok={channelPlatformOf(mainLink ?? '') === 'tiktok'} label={channelLabel} disabled={disabled} />
            <ReadingNotes forCourse={courseLink !== undefined} found={sources.find(source => channelSourceKey(source.link) === channelSourceKey(channel))?.found ?? null}
              disabled={disabled || lookup.reading}
              onUseYoutube={channelPlatformOf(mainLink ?? '') !== 'youtube' && !value.channels?.some(account => account.platform === 'youtube')
                ? (url, found) => {
                  lookup.remember({ link: url, found });
                  const now = latest.current;
                  onChange({ ...now, channels: [...(now.channels ?? []), { platform: 'youtube', url, handle: found.profile.handle,
                    audience: found.audience, lifetimeViews: found.lifetimeViews }] });
                } : undefined} />
          </>
        )}

        {sources.filter(source => source.found.listed).map(({ link: sourceLink, found }) => {
          // Where the list is from: an episode list from Apple, for a show linked on Spotify.
          const from = found.videos[0]?.platform ?? found.platform;
          const platform = found.videos[0] ? showcasePlatform(found.videos[0]) : from;
          const sourceName = `${PLATFORM_WORDS[from] ?? platform} · ${found.profile.handle ?? found.profile.name ?? sourceLink}`;
          const search = searches[sourceLink] ?? '';
          const heard = HEARD.has(from);
          const instagram = from === 'instagram';
          const filter = viewFilters[sourceLink] ?? { minimum: '', sort: 'recent' };
          const updateFilter = (change: Partial<typeof filter>) => setViewFilters(now => ({ ...now, [sourceLink]: { ...filter, ...change } }));
          const minimum = filter.minimum === '' ? null : Math.max(0, Number(filter.minimum));
          const shown = found.videos.filter(video =>
            plain(video.title).includes(plain(search)) && (minimum === null || (video.views !== null && video.views >= minimum)));
          if (filter.sort === 'views') shown.sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
          const bulk = instagram ? shown.filter(video => !chosen(video)).slice(0, Math.max(0, SHOWCASE_LIMITS.perPlatform - countFor('instagram'))) : [];
          const what = found.videos.length === 1 ? `Their latest ${heard ? 'episode' : 'video'}` : `Their latest ${found.videos.length} ${heard ? 'episodes' : 'videos'}`;
          return <Fragment key={sourceLink}>
            {multiple && <h4 className="showcase-source-title">{sourceName}</h4>}
            <p className="showcase-note" role="status" data-result-source={sourceLink}>
              {instagram && found.gridOrder?.length ? `First ${found.videos.length} reels from ${found.profile.handle ?? 'Instagram'} in tab order` :
                instagram ? `${found.videos.length} posts from ${found.profile.handle ?? 'Instagram'}` : `${what} on ${PLATFORM_WORDS[from] ?? 'their channel'}`}. {countFor(platform)} of {SHOWCASE_LIMITS.perPlatform} chosen.
            </p>
            {/* Where the list is from, or what is missing from it. */}
            {found.note ? <p className="showcase-note">{found.note}</p> : null}
            {instagram && bulk.length > 0 && <div className="inline-actions"><button type="button" disabled={disabled}
              onClick={() => void importCoveredVideos(bulk)}>{`Use first ${bulk.length} ${bulk.length === 1 ? 'post' : 'posts'} with covers`}</button></div>}
            {found.videos.length > RESULT_BATCH ? (
              <div className="showcase-search">
                <input type="search" aria-label={multiple ? `Find a title from ${sourceName}` : 'Find one by its title'} placeholder="Find one by its title" autoComplete="off" value={search} disabled={disabled} onChange={(event) => setSearches({ ...searches, [sourceLink]: event.target.value })} />
              </div>
            ) : null}
            {!heard && found.videos.length > 0 && found.videos.every(video => video.views === null) && <small>This platform did not share view counts for these posts.</small>}
            {!heard && found.videos.some(video => video.views !== null) && <div className="showcase-view-filters" role="group" aria-label={`Video filters for ${sourceName}`}>
              <label>Minimum views<input type="number" min="0" step="1" inputMode="numeric" placeholder="Any" value={filter.minimum} onChange={event => updateFilter({ minimum: event.target.value })} /></label>
              <label>Sort videos<select value={filter.sort} onChange={event => updateFilter({ sort: event.target.value })}>
                <option value="recent">{found.gridOrder?.length ? "Reels tab order" : "Newest first"}</option><option value="views">Most views</option>
              </select></label>
            </div>}
            {(search.trim() || minimum !== null) && <small role="status">{shown.length ? `${shown.length} of ${found.videos.length}` : minimum !== null ? 'No videos match these filters.' : 'None has that in its title.'}</small>}
            <ResultList items={shown} expandAll={Boolean(found.gridOrder?.length)} label={multiple ? `Videos from ${sourceName}` : 'Videos on their channel'}>
              {video => {
                const on = chosen(video);
                const facts = [video.views === null ? null : `${compactCount(video.views)} views`, shortDate(video.publishedAt)].filter(Boolean).join(' · ');
                return (
                  <li key={video.url}>
                    <button type="button" className="showcase-pick" title={instagram ? video.url : undefined} aria-pressed={on} disabled={disabled || (!on && fullFor(video))} onClick={() => toggle(video)}>
                      <VideoStill video={video} />
                      <span className="showcase-pick__title">{video.title ?? (instagram ? 'Reel · ' + readVideoAddress(video.url)?.id : video.url)}</span>
                      {facts ? <small>{facts}</small> : null}
                    </button>
                  </li>
                );
              }}
            </ResultList>
          </Fragment>;
        })}

        {(importsPending > 0 || importNote) && <p className="showcase-note" role="status">{importsPending > 0 ? 'Preparing video covers…' : importNote}</p>}
        <div className="showcase-find showcase-find--link">
          <label>
            <span>Or add one video by its link</span>
            <input
              placeholder="Paste a video or Loom link"
              autoComplete="off"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={link}
              disabled={disabled}
              onPaste={event => {
                const field = event.currentTarget;
                const pasted = event.clipboardData.getData('text/plain').trim();
                const address = readVideoAddress(pasted);
                if (!address || address.platform === 'other' || /\s/.test(pasted)) return;
                if (field.value && (field.selectionStart !== 0 || field.selectionEnd !== field.value.length)) return;
                event.preventDefault();
                setLink('');
                addByLink(pasted);
              }}
              onChange={(event) => {
                setLink(event.target.value);
                setLinkProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void addByLink();
                }
              }}
            />
          </label>
          <button type="button" disabled={disabled || adding || !link.trim()} onClick={() => void addByLink()}>
            {adding ? 'Adding…' : 'Add video'}
          </button>
        </div>
        <label className="showcase-upload">Upload a video (MP4, up to 25 MB)
          <input type="file" accept="video/mp4,.mp4" disabled={disabled} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void addVideoFile(file);
          }} />
        </label>
        {linkProblem ? <p className="showcase-note" role="alert">{linkProblem}</p> : null}

        {value.videos.length > 0 ? (
          <SelectedDetails label="Edit video covers and crops" count={value.videos.length}>
          <ol className="showcase-chosen" aria-label="Chosen videos">
            {value.videos.map((video, at) => (
              <li key={video.url}>
                <VideoStill video={video} />
                <div>
                  <strong>{video.title ?? `${PLATFORM_WORDS[video.platform] ?? 'Link'} ${HEARD.has(video.platform) ? 'episode' : 'video'}`}</strong>
                  {video.platform === 'other' && <label>Video title
                    <input value={video.title ?? ''} maxLength={SHOWCASE_LIMITS.title} disabled={disabled}
                      onChange={event => setVideos(value.videos.map(item => item === video ? { ...item, title: event.target.value } : item))} />
                  </label>}
                  {video.url.startsWith('data:video/') || video.url.startsWith('/api/affiliate-showcase/videos/')
                    ? <video src={video.url} controls playsInline preload="metadata" style={{ width: '100%', maxHeight: 220 }} />
                    : <a href={video.url} target="_blank" rel="noopener noreferrer">{video.url}</a>}
                  {!video.thumbnail && coverNotices[video.url] && <p className="showcase-note" role="status">{coverNotices[video.url]}</p>}
                  <div className="inline-actions">
                    {!video.thumbnail && coverNotices[video.url] &&
                      <button type="button" disabled={disabled || readingCover !== null} onClick={() => void findCover(video.url)}>
                        {readingCover === video.url ? 'Finding cover…' : 'Find cover'}
                      </button>}
                    <VideoCoverInput number={at + 1} hasCover={Boolean(video.thumbnail)} disabled={disabled}
                      setPendingCovers={setPendingCovers} onCover={cover => {
                        const now = latest.current;
                        onChange({ ...now, videos: now.videos.map(item => item.url === video.url ? { ...item, thumbnail: cover, crop: undefined } : item) });
                      }} />
                    <button type="button" disabled={disabled} aria-label={`Take video ${at + 1} off`} onClick={() => setVideos(value.videos.filter((_, index) => index !== at))}>
                      Take off
                    </button>
                  </div>
                </div>
                {video.thumbnail && canCropThumbnail(video) && <ThumbnailCropEditor video={video} disabled={disabled}
                  onChange={crop => setVideos(value.videos.map(item => item.url === video.url ? { ...item, crop } : item))} />}
              </li>
            ))}
          </ol>
          </SelectedDetails>
        ) : null}
      </section>
      ) : null}

      {shows('posts') ? (
      <section className="showcase-part" aria-labelledby="showcase-posts-title">
        <div className="showcase-part__head">
          <h3 id="showcase-posts-title">Their posts</h3>
          <p>Choose up to three posts from each site. A Founder can read them on Proovd.</p>
        </div>
        {sources.filter(source => source.found.posts?.length).map(({ link: sourceLink, found }) => (
          <Fragment key={sourceLink}>
            <p className="showcase-note" role="status" data-result-source={sourceLink}>
              Their latest {found.posts!.length === 1 ? 'post' : `${found.posts!.length} posts`} on {found.profile.name ?? sourceLink}. {countFor(showcasePlatform(found.posts![0]!))} of {SHOWCASE_LIMITS.perPlatform} chosen.
            </p>
            <ResultList className="showcase-grid--posts" items={found.posts!} label={multiple ? `Posts from ${found.profile.name ?? sourceLink}` : 'Posts on their blog'}>
              {listed => {
                const on = posts.some((post) => samePost(post.url, listed.url));
                return (
                  <li key={listed.url}>
                    <button
                      type="button"
                      className="showcase-pick showcase-post-pick"
                      aria-pressed={on}
                      disabled={disabled || readingPost !== null || (!on && fullFor(listed))}
                      onClick={() => togglePost(listed, found.feed ?? null)}
                    >
                      {listed.cover ? (
                        <span className="showcase-still">
                          <img src={sitePictureUrl(listed.cover)} alt="" loading="lazy" onError={(event) => { event.currentTarget.parentElement?.remove(); }} />
                        </span>
                      ) : null}
                      <span className="showcase-pick__title">{listed.title}</span>
                      {listed.excerpt ? <span className="showcase-post-pick__excerpt">{listed.excerpt}</span> : null}
                      <small>{readingPost === listed.url ? 'Reading it…' : [shortDate(listed.publishedAt), on ? 'Chosen' : null].filter(Boolean).join(' · ') || 'Choose'}</small>
                    </button>
                  </li>
                );
              }}
            </ResultList>
          </Fragment>
        ))}

        <div className="showcase-find showcase-find--link">
          <label>
            <span>Or add one post by its link</span>
            <input
              placeholder="https://theirblog.com/one-of-their-posts"
              autoComplete="off"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={postLink}
              disabled={disabled}
              onChange={(event) => {
                setPostLink(event.target.value);
                setPostProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void addPostByLink();
                }
              }}
            />
          </label>
          <button type="button" disabled={disabled || readingPost !== null || !postLink.trim()} onClick={() => void addPostByLink()}>
            {readingPost !== null && readingPost === postLink.trim() ? 'Reading it…' : 'Add post'}
          </button>
        </div>
        {postProblem ? <p className="showcase-note" role="alert">{postProblem}</p> : null}

        {posts.length > 0 ? (
          <SelectedDetails label="Read selected articles" count={posts.length}>
          <ol className="showcase-chosen showcase-chosen--posts" aria-label="Chosen posts">
            {posts.map((post, at) => (
              <li key={post.url}>
                <span className="showcase-still">{post.cover ? <img src={post.cover} alt="" /> : <b>Post</b>}</span>
                <div>
                  <strong>{post.title}</strong>
                  <span className="showcase-chosen__facts">{[post.site, shortDate(post.publishedAt), post.body.length ? `${readingMinutes(post.body)} min read` : "Read on publisher’s site"].filter(Boolean).join(' · ')}</span>
                  <a href={post.url} target="_blank" rel="noopener noreferrer">{post.url}</a>
                  <details className="showcase-post-preview">
                    <summary>Read what a Founder reads</summary>
                    <PostBody body={post.body} />
                    {post.cut ? <p className="showcase-note">{post.body.length ? "The rest is on their blog." : "The full article is available on the publisher’s site."}</p> : null}
                  </details>
                  <div className="inline-actions">
                    <button type="button" disabled={disabled} aria-label={`Take post ${at + 1} off`} onClick={() => onChange({ ...value, posts: posts.filter((_, index) => index !== at) })}>
                      Take off
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          </SelectedDetails>
        ) : null}
      </section>
      ) : null}

      {shows('x') && <MessagesPart xOnly value={value} onChange={onChange} disabled={disabled} />}
      {shows('messages') ? <MessagesPart value={value} onChange={onChange} disabled={disabled} /> : null}

      {shows('course') && (
        <section className="showcase-part" aria-labelledby="showcase-course-title">
          <div className="showcase-part__head">
            <h3 id="showcase-course-title">Course cover</h3>
            <p>Paste or upload the image a Founder will see for this course.{shows('pictures') && sitePictures.length > 0 && ' You can also choose “Use as course cover” under a website image.'}</p>
          </div>
          {value.course && <div className="showcase-course">
            <img src={value.course.cover} alt="Selected course cover" />
            <label>Course name (optional)
              <input value={value.course.title ?? ''} maxLength={SHOWCASE_LIMITS.title} disabled={disabled}
                onChange={event => onChange({ ...value, course: { ...value.course!, title: event.target.value || null } })} />
            </label>
            {(!suppliedSources || courseLink === undefined) && <label>Course link (optional)
              <input type="url" value={value.course.url ?? ''} maxLength={SHOWCASE_LIMITS.url} disabled={disabled}
                onChange={event => onChange({ ...value, course: { ...value.course!, url: event.target.value || null } })} />
            </label>}
            <label>Description (optional)
              <textarea value={value.course.description ?? ''} maxLength={SHOWCASE_LIMITS.caption} disabled={disabled}
                onChange={event => onChange({ ...value, course: { ...value.course!, description: event.target.value } })} />
            </label>
          </div>}
          <div className="inline-actions">
            <CoverImageInput input={courseInput} target="the course" pasteId="showcase-course-paste" hasCover={Boolean(value.course)} />
            {value.course && <button type="button" disabled={disabled || courseInput.working}
              onClick={() => onChange({ ...value, course: undefined })}>Remove course cover</button>}
          </div>
        </section>
      )}

      {shows('pictures') ? (
      <section className="showcase-part" aria-labelledby="showcase-pictures-title" onPaste={pastePictures}>
        <div className="showcase-part__head">
          <h3 id="showcase-pictures-title">Pictures</h3>
          <p>Upload, paste, or choose up to three pictures from their website. Each picture can have a caption.</p>
        </div>
        {sitePictures.some((address) => !unfit.has(address)) ? (
          <>
            <p className="showcase-note" role="status">
              On their site. {value.pictures.length} of {SHOWCASE_LIMITS.pictures} chosen.
            </p>
            <ResultList className="showcase-grid--site" items={sitePictures.filter(address => !unfit.has(address))} label="Pictures on their site">
              {(address, at) => {
                const kept = fromSite[address];
                const on = !!kept && value.pictures.includes(kept);
                const isCourseCover = !!kept && value.course?.cover === kept;
                const drop = () => setUnfit((current) => new Set(current).add(address));
                return (
                  <li key={address}>
                    <button
                      type="button"
                      className="showcase-pick"
                      aria-pressed={on}
                      aria-label={`Picture ${at + 1} on their site`}
                      disabled={disabled || fetching !== null || (!on && value.pictures.length >= SHOWCASE_LIMITS.pictures)}
                      onClick={() => void toggleSitePicture(address)}
                    >
                      <span className="showcase-still">
                        <img
                          src={sitePictureUrl(address)}
                          alt=""
                          loading="lazy"
                          // An icon or a spacer is not a picture of anything; one that will not load is not offered.
                          onLoad={(event) => {
                            if (event.currentTarget.naturalWidth < SMALL_SITE_PICTURE || event.currentTarget.naturalHeight < SMALL_SITE_PICTURE) drop();
                          }}
                          onError={drop}
                        />
                      </span>
                      <small>{fetching === address ? 'Fetching…' : on ? 'Chosen' : 'Choose'}</small>
                    </button>
                    {shows('course') && <button type="button" className="showcase-as-photo" disabled={disabled || courseInput.working}
                      aria-label={`Use picture ${at + 1} as course cover`} aria-pressed={isCourseCover} onClick={() => void courseInput.useCover(address)}>
                      {isCourseCover ? 'Course cover selected' : 'Use as course cover'}
                    </button>}
                    {onPhoto ? (
                      <button type="button" className="showcase-as-photo" disabled={disabled || fetching !== null} aria-label={`Use picture ${at + 1} as their profile picture`} onClick={() => void sitePhoto(address)}>
                        Use as profile picture
                      </button>
                    ) : null}
                  </li>
                );
              }}
            </ResultList>
          </>
        ) : null}
        {value.pictures.length > 0 ? (
          <ul className="showcase-pictures" aria-label="Pictures">
            {value.pictures.map((picture, at) => (
              <li key={picture.slice(-48)}>
                <GalleryPicture src={picture} crop={value.pictureCrops?.[at]} alt={`Picture ${at + 1}`} />
                <ThumbnailCropEditor picture={picture} pictureCrop={value.pictureCrops?.[at]} disabled={disabled}
                  onChange={crop => onChange({ ...value, pictureCrops: value.pictures.map((_, i) => i === at ? crop ?? null : value.pictureCrops?.[i] ?? null) })} />
                {/* Words written on it, as on a club's photo: a Founder sees them across its top. */}
                <label>
                  <span className="sr-only">Caption for picture {at + 1}</span>
                  <textarea placeholder="Add a description" rows={2} maxLength={SHOWCASE_LIMITS.caption} value={value.captions?.[at] ?? ''} disabled={disabled} onChange={(event) => setCaption(at, event.target.value)} />
                </label>
                <button type="button" disabled={disabled} aria-label={`Take picture ${at + 1} off`} onClick={() => onChange({ ...value, pictures: value.pictures.filter((_, index) => index !== at) })}>
                  Take off
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {value.pictures.length < SHOWCASE_LIMITS.pictures ? (
          <div className="inline-actions">
            <label className="file-button" aria-disabled={disabled || undefined}>
              <span>{value.pictures.length === 0 ? 'Upload pictures' : 'Upload another'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                disabled={disabled}
                aria-label="Upload pictures"
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = '';
                  void addPictures(files);
                }}
              />
            </label>
            <input className="gallery-picture-paste" type="text" aria-label="Paste a picture here" placeholder="Paste a picture here"
              autoComplete="off" spellCheck={false} disabled={disabled} value=""
              onChange={() => setPictureProblem('Copy an image, then paste it here.')}
              onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
          </div>
        ) : null}
        {pictureProblem ? <p className="showcase-note" role="alert">{pictureProblem}</p> : null}
      </section>
      ) : null}

      {suppliedSources && order}
      {shows('numbers') ? (
      <section className="showcase-part" aria-labelledby="showcase-numbers-title">
        <div className="showcase-part__head">
          <h3 id="showcase-numbers-title">Their numbers</h3>
          <p>Enter the figures you want the founder to see.</p>
        </div>
        {mainAudience !== undefined && <div className="affiliate-reach-fields">
          {isSpotifyShow(mainLink) ? <SpotifyListenerField value={value.reach?.audience ?? mainAudience} disabled={disabled}
            onChange={audience => onChange({ ...value, reach: { ...value.reach, audience } })} /> :
          <label>Main channel audience<input value={value.reach?.audience ?? mainAudience ?? ''} disabled={disabled} placeholder="Followers or subscribers"
            onChange={event => onChange({ ...value, reach: { ...value.reach, audience: event.target.value } })} /></label>}
          <LifetimeViewsField label="Main channel lifetime views" channelUrl={mainLink} value={value.reach?.lifetimeViews} postViews={value.reach?.postViews} fromPosts={value.reach?.lifetimeViewsFromPosts} disabled={disabled}
            onPostViews={postViews => onChange({ ...value, reach: { ...value.reach, postViews } })}
            onAutomatic={(lifetimeViews, counts) => onChange({ ...value, reach: { ...value.reach, lifetimeViews, lifetimeViewsFromPosts: counts ? true : undefined, ...(counts && { postViews: counts }) } })}
            onChange={lifetimeViews => onChange({ ...value, reach: { ...value.reach, lifetimeViews, lifetimeViewsFromPosts: undefined } })} />
        </div>}
        {sources.map(({ link: sourceLink, found }) => {
          const suggested = found.suggested.filter(stat => !repeatsAudience(stat.label));
          if (!suggested.length) return null;
          return <div key={sourceLink} className="showcase-suggested">
            {/* What the channel itself says, with its followers first: they go in the audience size, the rest here. */}
            <p>
              Read from {multiple ? sourceLink : 'their channel'}: {[found.audience, ...suggested.map((stat) => `${stat.label.toLowerCase()} ${stat.value}`)].filter(Boolean).join(', ')}.
            </p>
            <button type="button" disabled={disabled} onClick={() => fillSuggested(suggested)}>Use these numbers</button>
          </div>;
        })}
        <ul className="showcase-stats">
          {value.stats.map((stat, at) => {
            // The only row is cleared rather than taken away, so there is always a row to type in.
            const only = value.stats.length === 1;
            return (
              <li key={at}>
                <label>
                  <span className="sr-only">What number {at + 1} counts</span>
                  <input placeholder="Events a year" maxLength={SHOWCASE_LIMITS.label} autoComplete="off" value={stat.label} disabled={disabled} onChange={(event) => setStat(at, { label: event.target.value })} />
                </label>
                <label>
                  <span className="sr-only">{stat.label.trim() || `Number ${at + 1}`}</span>
                  <input placeholder="12" maxLength={SHOWCASE_LIMITS.value} autoComplete="off" value={stat.value} disabled={disabled} onChange={(event) => setStat(at, { value: event.target.value })} />
                </label>
                <button
                  type="button"
                  disabled={disabled || (only && !stat.label && !stat.value)}
                  aria-label={`Remove number ${at + 1}`}
                  onClick={() => onChange({ ...value, stats: only ? [{ label: '', value: '' }] : value.stats.filter((_, index) => index !== at) })}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
        {value.stats.length < SHOWCASE_LIMITS.stats ? (
          <div className="inline-actions">
            <button type="button" disabled={disabled} onClick={() => onChange({ ...value, stats: [...value.stats, { label: '', value: '' }] })}>
              Add a number
            </button>
          </div>
        ) : null}
      </section>
      ) : null}

      {shows('channels') ? <ChannelsPart value={value} onChange={onChange} disabled={disabled} mainLink={mainLink} readChannel={suppliedSources ? undefined : lookup.find} reading={lookup.reading} /> : null}
    </div>
  );
}
