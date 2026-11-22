/**
 * What an affiliate has to show a Founder (2026-11-19): up to three of their
 * videos, up to three pictures, and the numbers to weigh them by. The one
 * editor both "Add affiliate" and an affiliate's own record use.
 *
 * ── The videos ─────────────────────────────────────────────────────────────
 * Admin gives the channel's address and Proovd reads its latest videos to pick
 * three from. That works for YouTube and TikTok: Instagram does not let a
 * channel's reels be read (`backend/src/affiliates/showcase.ts`), and the
 * server says so in words. So a video can always be added by its own address
 * too, which is how a Reel or anything else gets here.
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
 * since what counts for a club is the club's own. Followers are not here: they
 * are the audience size the record already holds.
 *
 * ── Only some parts, and nothing twice (2026-11-20) ────────────────────────
 * "Add affiliate" asks first where they post, and then draws only the parts
 * those places call for (`parts`): a YouTuber's videos and numbers, a writer's
 * posts. Their record draws every part, as it always did. A number headed by
 * an audience word, and a link given twice among their other platforms, say so
 * under themselves (`showcaseRepeats.ts`); the parent holds the save on them.
 *
 * It holds what is being edited and nothing else. Saving is its parent's.
 */

import { useEffect, useRef, useState } from 'react';
import {
  SHOWCASE_LIMITS,
  SOCIAL_STAT_LABELS,
  compactCount,
  readVideoAddress,
  readingMinutes,
  type AffiliateShowcase,
  type ShowcasePost,
  type ShowcaseStat,
  type ShowcaseVideo,
} from '@proovd/shared';
import { PostBody } from '../../../components/PostBody.js';
import { AdminRequestError } from '../api.js';
import { photoDataUrl, showcasePictureDataUrl } from '../photo.js';
import { lookupChannel, readPost, resolveVideo, sitePictureUrl, type ChannelLookup, type ListedPost, type ListedVideo } from './api.js';
import { ChannelsPart, MessagesPart } from './ShowcaseExtras.js';
import { audienceRepeat } from './showcaseRepeats.js';

/** The parts of what a Founder sees, in the order they are drawn. */
export type ShowcasePartName = 'videos' | 'posts' | 'messages' | 'pictures' | 'numbers' | 'channels';
export const SHOWCASE_PARTS: readonly ShowcasePartName[] = ['videos', 'posts', 'messages', 'pictures', 'numbers', 'channels'];

/** The places whose numbers start as the four a Founder asks of a social channel. */
export const SOCIAL: ReadonlySet<string> = new Set(['youtube', 'tiktok', 'instagram']);
const PLATFORM_WORDS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', spotify: 'Spotify', apple: 'Apple Podcasts', other: 'Link' };
const HEARD = new Set(['spotify', 'apple']);
/** A list longer than this can be searched by title. */
const SEARCHABLE = 15;

/** A title as it is searched: case and punctuation aside. */
const plain = (text: string | null | undefined): string => (text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The same post, whatever slash or tracking its address was given with. */
function samePost(a: string, b: string): boolean {
  const bare = (raw: string) => raw.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();
  return bare(a) === bare(b);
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
  return {
    videos: showcase.videos,
    posts: showcase.posts ?? [],
    messages: showcase.messages ?? [],
    pictures: showcase.pictures,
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

const sameVideo = (a: ShowcaseVideo, b: ShowcaseVideo) => a.url === b.url;

/** `2026-11-18T15:00:00+00:00` → `18 Nov`. */
function shortDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** A video's still, or its platform's name where there is none. */
export function VideoStill({ video }: { video: ShowcaseVideo }) {
  const tall = readVideoAddress(video.url)?.tall ?? false;
  return (
    <span className="showcase-still" data-tall={tall || HEARD.has(video.platform) || undefined} data-platform={video.platform}>
      {video.thumbnail ? <img src={video.thumbnail} alt="" loading="lazy" /> : <b>{PLATFORM_WORDS[video.platform] ?? 'Link'}</b>}
    </span>
  );
}

/** A channel being read from its link: where the reading stands, and what came back. */
export interface ChannelReading {
  reading: boolean;
  found: ChannelLookup | null;
  problem: string | null;
  find: () => Promise<void>;
}

/**
 * Reads a channel, a podcast or a website from its link: the one link an
 * affiliate's record reads from. "Add affiliate" has a link for each place they
 * post, so it holds its own reading and hands it in as `lookup`.
 */
export function useChannelReading(channel: string, onFound?: (found: ChannelLookup) => void): ChannelReading {
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState<ChannelLookup | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  async function find() {
    if (reading || !channel.trim()) return;
    setReading(true);
    setProblem(null);
    setFound(null);
    try {
      const next = await lookupChannel(channel.trim());
      setFound(next);
      onFound?.(next);
    } catch (caught: unknown) {
      setProblem(refusalWords(caught));
    } finally {
      setReading(false);
    }
  }
  return { reading, found, problem, find };
}

/**
 * The link and the button that reads it. Where there are several, one for each place they post, each says what its
 * own place is read for while it is empty (`emptyWords`), and waits while another is being read (`waiting`).
 */
export function ChannelFind({ lookup, channel, onChannel, label = 'Channel link', disabled = false, placeholder = 'https://youtube.com/@mayaspeaks', emptyWords, waiting = false, invalid = false }: {
  lookup: ChannelReading;
  channel: string;
  onChannel: (next: string) => void;
  label?: string;
  disabled?: boolean;
  placeholder?: string;
  emptyWords?: string;
  waiting?: boolean;
  invalid?: boolean;
}) {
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
            disabled={disabled}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => onChannel(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (!waiting) void lookup.find();
              }
            }}
          />
        </label>
        <button type="button" disabled={disabled || waiting || lookup.reading || !channel.trim()} onClick={() => void lookup.find()}>
          {lookup.reading ? 'Reading their link…' : findWords(channel, emptyWords)}
        </button>
      </div>
      {lookup.problem ? <p className="showcase-note" role="alert">{lookup.problem}</p> : null}
    </>
  );
}

/**
 * What a reading says that is not a list to choose from: why nothing could be listed, and that a site's pictures
 * were found. Drawn under the link that was read.
 */
export function ReadingNotes({ found }: { found: ChannelLookup | null }) {
  if (!found) return null;
  return (
    <>
      {!found.listed && found.note ? <p className="showcase-note" role="status">{found.note}</p> : null}
      {found.sitePictures.length > 0 ? (
        <p className="showcase-note" role="status">
          {found.profile.name ? `${found.profile.name}: pictures` : 'Pictures'} found on their site. Choose from them under Pictures below.
        </p>
      ) : null}
    </>
  );
}

interface Props {
  value: AffiliateShowcase;
  onChange: (next: AffiliateShowcase) => void;
  /** Their channel's address, as typed. */
  channel: string;
  onChannel: (next: string) => void;
  /** A channel, once read: for the parent to take its audience, handle and picture from. */
  onFound?: (found: ChannelLookup) => void;
  disabled?: boolean;
  /** Says the field's name in the affiliate's own words: `Maya’s channel link`. Absent → `Channel link`. */
  channelLabel?: string;
  /** One of their site's pictures, chosen as their profile picture: cropped and shrunk, for the parent to keep. */
  onPhoto?: (photo: string) => void;
  /**
   * The reading of their link, where the parent holds it and draws the link itself, with what the reading says
   * under it (`ReadingNotes`); absent → this draws the link and those lines too.
   */
  lookup?: ChannelReading;
  /** The parts to draw, where only some are called for. Absent → every part, as on an affiliate's record. */
  parts?: readonly ShowcasePartName[];
  /** The link a Founder already has as their main one, so it is not given again among their other platforms. */
  mainLink?: string | null;
}

export function ShowcaseEditor({ value, onChange: emit, channel, onChannel, onFound, onPhoto, lookup: held, parts, mainLink = null, disabled = false, channelLabel = 'Channel link' }: Props) {
  const own = useChannelReading(channel, onFound);
  const lookup = held ?? own;
  const { found } = lookup;
  const shows = (part: ShowcasePartName): boolean => !parts || parts.includes(part);
  // What the channel's videos add up to, less anything that only says their audience again.
  const suggested = (found?.suggested ?? []).filter((stat) => !audienceRepeat(stat.label));
  const [link, setLink] = useState('');
  const [adding, setAdding] = useState(false);
  const [linkProblem, setLinkProblem] = useState<string | null>(null);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  // Their site's pictures: which were chosen (by address, with the picture kept for each), which turned out to be
  // an icon or would not load, and which one is being fetched now.
  const [fromSite, setFromSite] = useState<Record<string, string>>({});
  const [unfit, setUnfit] = useState<ReadonlySet<string>>(new Set());
  const [fetching, setFetching] = useState<string | null>(null);
  // A long list of episodes, searched by title.
  const [search, setSearch] = useState('');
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
    if (next.pictures === before.pictures) {
      emit(next);
      return;
    }
    const written = new Map(before.pictures.map((picture, at) => [picture, before.captions?.[at] ?? '']));
    emit({ ...next, captions: next.pictures.map((picture) => written.get(picture) ?? '') });
  };
  const setCaption = (at: number, text: string) =>
    emit({ ...value, captions: value.pictures.map((_, index) => (index === at ? text : value.captions?.[index] ?? '')) });
  const posts = value.posts ?? [];
  const postsFull = posts.length >= SHOWCASE_LIMITS.posts;

  const full = value.videos.length >= SHOWCASE_LIMITS.videos;
  const chosen = (video: ShowcaseVideo) => value.videos.some((item) => sameVideo(item, video));
  const setVideos = (videos: ShowcaseVideo[]) => onChange({ ...value, videos });

  // Another reading starts its site's pictures afresh: which are icons is learnt as they load.
  useEffect(() => {
    setUnfit(new Set());
    setSearch('');
  }, [found]);

  function toggle(video: ListedVideo) {
    const plain: ShowcaseVideo = { url: video.url, platform: video.platform, title: video.title, thumbnail: video.thumbnail };
    if (chosen(plain)) setVideos(value.videos.filter((item) => !sameVideo(item, plain)));
    else if (!full) setVideos([...value.videos, plain]);
  }

  async function addByLink() {
    const typed = link.trim();
    if (adding || !typed) return;
    if (full) {
      setLinkProblem('Three are chosen already. Take one off first.');
      return;
    }
    setAdding(true);
    setLinkProblem(null);
    try {
      const { video } = await resolveVideo(typed);
      if (chosen(video)) setLinkProblem('That one is chosen already.');
      else {
        onChange({ ...latest.current, videos: [...latest.current.videos, video] });
        setLink('');
      }
    } catch (caught: unknown) {
      setLinkProblem(refusalWords(caught));
    } finally {
      setAdding(false);
    }
  }

  async function addPictures(files: FileList | null, into: 'pictures' | number) {
    if (!files?.length) return;
    setPictureProblem(null);
    try {
      if (typeof into === 'number') {
        const cover = await showcasePictureDataUrl(files[0]!);
        onChange({ ...latest.current, videos: latest.current.videos.map((video, at) => (at === into ? { ...video, thumbnail: cover } : video)) });
        return;
      }
      const room = SHOWCASE_LIMITS.pictures - value.pictures.length;
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, room)) added.push(await showcasePictureDataUrl(file));
      const now = latest.current;
      onChange({ ...now, pictures: [...now.pictures, ...added.filter((picture) => !now.pictures.includes(picture))].slice(0, SHOWCASE_LIMITS.pictures) });
      if (files.length > room) setPictureProblem(`Only ${room === 1 ? 'one more fits' : `${room} more fit`}: up to three pictures.`);
    } catch (caught: unknown) {
      setPictureProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Try another.');
    }
  }

  /** One of their site's pictures, fetched through Proovd's server as a file the browser can shrink. */
  async function sitePicture(address: string): Promise<File> {
    const response = await fetch(sitePictureUrl(address), { credentials: 'same-origin' });
    if (!response.ok) throw new Error('That picture could not be read. Choose another.');
    const blob = await response.blob();
    return new File([blob], 'picture.png', { type: blob.type || 'image/png' });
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
    try {
      const picture = await showcasePictureDataUrl(await sitePicture(address));
      setFromSite((current) => ({ ...current, [address]: picture }));
      const now = latest.current;
      if (!now.pictures.includes(picture)) onChange({ ...now, pictures: [...now.pictures, picture] });
    } catch (caught: unknown) {
      setPictureProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Choose another.');
    } finally {
      setFetching(null);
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
  async function takePost(url: string, feed: string | null, listedCover: string | null): Promise<ShowcasePost> {
    const { post } = await readPost(url, feed);
    let cover: string | null = null;
    const address = post.cover ?? listedCover;
    if (address) {
      try {
        cover = await showcasePictureDataUrl(await sitePicture(address));
      } catch {
        // A post whose picture will not come is kept without one.
        cover = null;
      }
    }
    return { url: post.url, title: post.title, site: post.site, publishedAt: post.publishedAt, cover, body: post.body, cut: post.cut };
  }

  /** Chooses one of their blog's posts, or takes it back off. */
  async function togglePost(listed: ListedPost) {
    if (readingPost) return;
    setPostProblem(null);
    const at = posts.findIndex((post) => samePost(post.url, listed.url));
    if (at >= 0) {
      onChange({ ...value, posts: posts.filter((_, index) => index !== at) });
      return;
    }
    if (postsFull) {
      setPostProblem('Three are chosen already. Take one off first.');
      return;
    }
    setReadingPost(listed.url);
    try {
      const post = await takePost(listed.url, found?.feed ?? null, listed.cover);
      const now = latest.current;
      if (!(now.posts ?? []).some((kept) => samePost(kept.url, post.url))) onChange({ ...now, posts: [...(now.posts ?? []), post] });
    } catch (caught: unknown) {
      setPostProblem(refusalWords(caught));
    } finally {
      setReadingPost(null);
    }
  }

  /** One post by its own address. */
  async function addPostByLink() {
    const typed = postLink.trim();
    if (readingPost || !typed) return;
    if (postsFull) {
      setPostProblem('Three are chosen already. Take one off first.');
      return;
    }
    setPostProblem(null);
    setReadingPost(typed);
    try {
      const post = await takePost(typed, null, null);
      const now = latest.current;
      if ((now.posts ?? []).some((kept) => samePost(kept.url, post.url))) setPostProblem('That one is chosen already.');
      else {
        onChange({ ...now, posts: [...(now.posts ?? []), post] });
        setPostLink('');
      }
    } catch (caught: unknown) {
      setPostProblem(refusalWords(caught));
    } finally {
      setReadingPost(null);
    }
  }

  const setStat = (at: number, part: Partial<ShowcaseStat>) =>
    onChange({ ...value, stats: value.stats.map((stat, index) => (index === at ? { ...stat, ...part } : stat)) });

  /**
   * The numbers the channel's videos add up to, written over the rows that count the same thing. Never their
   * audience: that is the audience size, and a number that says it again is one a Founder would see twice.
   */
  function fillSuggested() {
    if (!found) return;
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

  return (
    <div className="showcase-editor">
      {shows('videos') ? (
      <section className="showcase-part" aria-labelledby="showcase-videos-title">
        <div className="showcase-part__head">
          <h3 id="showcase-videos-title">Their videos or episodes</h3>
          <p>Choose up to three. A Founder watches or hears them while accepting or passing.</p>
        </div>

        {held ? null : (
          <>
            <ChannelFind lookup={lookup} channel={channel} onChannel={onChannel} label={channelLabel} disabled={disabled} />
            <ReadingNotes found={found} />
          </>
        )}

        {found?.listed ? (() => {
          // Where the list is from: an episode list from Apple, for a show linked on Spotify.
          const from = found.videos[0]?.platform ?? found.platform;
          const heard = HEARD.has(from);
          const what = found.videos.length === 1 ? `Their latest ${heard ? 'episode' : 'video'}` : `Their latest ${found.videos.length} ${heard ? 'episodes' : 'videos'}`;
          const shown = search.trim() ? found.videos.filter((video) => plain(video.title).includes(plain(search))) : found.videos;
          return <>
            <p className="showcase-note" role="status">
              {what} on {PLATFORM_WORDS[from] ?? 'their channel'}. {value.videos.length} of {SHOWCASE_LIMITS.videos} chosen.
            </p>
            {/* Where the list is from, or what is missing from it. */}
            {found.note ? <p className="showcase-note">{found.note}</p> : null}
            {found.videos.length > SEARCHABLE ? (
              <div className="showcase-search">
                <input type="search" aria-label="Find one by its title" placeholder="Find one by its title" autoComplete="off" value={search} disabled={disabled} onChange={(event) => setSearch(event.target.value)} />
                {search.trim() ? <small role="status">{shown.length === 0 ? 'None has that in its title.' : `${shown.length} of ${found.videos.length}`}</small> : null}
              </div>
            ) : null}
            <ul className="showcase-grid" aria-label="Videos on their channel">
              {shown.map((video) => {
                const on = chosen(video);
                const facts = [video.views === null ? null : `${compactCount(video.views)} views`, shortDate(video.publishedAt)].filter(Boolean).join(' · ');
                return (
                  <li key={video.url}>
                    <button type="button" className="showcase-pick" aria-pressed={on} disabled={disabled || (full && !on)} onClick={() => toggle(video)}>
                      <VideoStill video={video} />
                      <span className="showcase-pick__title">{video.title ?? video.url}</span>
                      {facts ? <small>{facts}</small> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>;
        })() : null}

        <div className="showcase-find showcase-find--link">
          <label>
            <span>Or add one video by its link</span>
            <input
              placeholder="https://www.tiktok.com/@mayaspeaks/video/…"
              autoComplete="off"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={link}
              disabled={disabled}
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
        {linkProblem ? <p className="showcase-note" role="alert">{linkProblem}</p> : null}

        {value.videos.length > 0 ? (
          <ol className="showcase-chosen" aria-label="Chosen videos">
            {value.videos.map((video, at) => (
              <li key={video.url}>
                <VideoStill video={video} />
                <div>
                  <strong>{video.title ?? `${PLATFORM_WORDS[video.platform] ?? 'Link'} ${HEARD.has(video.platform) ? 'episode' : 'video'}`}</strong>
                  <a href={video.url} target="_blank" rel="noopener noreferrer">{video.url}</a>
                  <div className="inline-actions">
                    {video.platform === 'youtube' ? null : (
                      <label className="file-button" aria-disabled={disabled || undefined}>
                        <span>{video.thumbnail ? 'Change its cover' : 'Add a cover picture'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={disabled}
                          aria-label={`Cover picture for video ${at + 1}`}
                          onChange={(event) => {
                            const files = event.target.files;
                            void addPictures(files, at).then(() => { event.target.value = ''; });
                          }}
                        />
                      </label>
                    )}
                    <button type="button" disabled={disabled} aria-label={`Take video ${at + 1} off`} onClick={() => setVideos(value.videos.filter((_, index) => index !== at))}>
                      Take off
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : null}
      </section>
      ) : null}

      {shows('posts') ? (
      <section className="showcase-part" aria-labelledby="showcase-posts-title">
        <div className="showcase-part__head">
          <h3 id="showcase-posts-title">Their posts</h3>
          <p>For a writer: up to three of their blog posts, which a Founder reads on Proovd. Put their blog in the link above to choose from its latest.</p>
        </div>
        {found && (found.posts ?? []).length > 0 ? (
          <>
            <p className="showcase-note" role="status">
              Their latest {found.posts!.length === 1 ? 'post' : `${found.posts!.length} posts`}{found.profile.name ? ` on ${found.profile.name}` : ''}. {posts.length} of {SHOWCASE_LIMITS.posts} chosen.
            </p>
            <ul className="showcase-grid showcase-grid--posts" aria-label="Posts on their blog">
              {found.posts!.map((listed) => {
                const on = posts.some((post) => samePost(post.url, listed.url));
                return (
                  <li key={listed.url}>
                    <button
                      type="button"
                      className="showcase-pick showcase-post-pick"
                      aria-pressed={on}
                      disabled={disabled || readingPost !== null || (!on && postsFull)}
                      onClick={() => void togglePost(listed)}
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
              })}
            </ul>
          </>
        ) : null}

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
          <ol className="showcase-chosen showcase-chosen--posts" aria-label="Chosen posts">
            {posts.map((post, at) => (
              <li key={post.url}>
                <span className="showcase-still">{post.cover ? <img src={post.cover} alt="" /> : <b>Post</b>}</span>
                <div>
                  <strong>{post.title}</strong>
                  <span className="showcase-chosen__facts">{[post.site, shortDate(post.publishedAt), `${readingMinutes(post.body)} min read`].filter(Boolean).join(' · ')}</span>
                  <a href={post.url} target="_blank" rel="noopener noreferrer">{post.url}</a>
                  <details className="showcase-post-preview">
                    <summary>Read what a Founder reads</summary>
                    <PostBody body={post.body} />
                    {post.cut ? <p className="showcase-note">The rest is on their blog.</p> : null}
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
        ) : null}
      </section>
      ) : null}

      {shows('messages') ? <MessagesPart value={value} onChange={onChange} disabled={disabled} /> : null}

      {shows('pictures') ? (
      <section className="showcase-part" aria-labelledby="showcase-pictures-title">
        <div className="showcase-part__head">
          <h3 id="showcase-pictures-title">Pictures</h3>
          <p>For an affiliate with nothing to link, like a university club. Up to three, each with words written on it if you like, as “The club’s 1st meeting”. Put their website in the link above to choose from the pictures on it.</p>
        </div>
        {found && found.sitePictures.some((address) => !unfit.has(address)) ? (
          <>
            <p className="showcase-note" role="status">
              On their site. {value.pictures.length} of {SHOWCASE_LIMITS.pictures} chosen.
            </p>
            <ul className="showcase-grid showcase-grid--site" aria-label="Pictures on their site">
              {found.sitePictures.filter((address) => !unfit.has(address)).map((address, at) => {
                const kept = fromSite[address];
                const on = !!kept && value.pictures.includes(kept);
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
                    {onPhoto ? (
                      <button type="button" className="showcase-as-photo" disabled={disabled || fetching !== null} aria-label={`Use picture ${at + 1} as their profile picture`} onClick={() => void sitePhoto(address)}>
                        Use as profile picture
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        {value.pictures.length > 0 ? (
          <ul className="showcase-pictures" aria-label="Pictures">
            {value.pictures.map((picture, at) => (
              <li key={picture.slice(-48)}>
                <img src={picture} alt={`Picture ${at + 1}`} />
                {/* Words written on it, as on a club's photo: a Founder sees them across its top. */}
                <label>
                  <span className="sr-only">Caption for picture {at + 1}</span>
                  <input placeholder="Write on it" maxLength={SHOWCASE_LIMITS.caption} autoComplete="off" value={value.captions?.[at] ?? ''} disabled={disabled} onChange={(event) => setCaption(at, event.target.value)} />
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
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={disabled}
                aria-label="Upload pictures"
                onChange={(event) => {
                  const files = event.target.files;
                  void addPictures(files, 'pictures').then(() => { event.target.value = ''; });
                }}
              />
            </label>
          </div>
        ) : null}
        {pictureProblem ? <p className="showcase-note" role="alert">{pictureProblem}</p> : null}
      </section>
      ) : null}

      {shows('numbers') ? (
      <section className="showcase-part" aria-labelledby="showcase-numbers-title">
        <div className="showcase-part__head">
          <h3 id="showcase-numbers-title">Their numbers</h3>
          <p>Up to four, shown to a Founder beside their audience size, so not their followers or subscribers again. Leave a row empty to leave it out.</p>
        </div>
        {found && suggested.length > 0 ? (
          <div className="showcase-suggested">
            {/* What the channel itself says, with its followers first: they go in the audience size, the rest here. */}
            <p>
              Read from their channel: {[found.audience, ...suggested.map((stat) => `${stat.label.toLowerCase()} ${stat.value}`)].filter(Boolean).join(', ')}.
            </p>
            <button type="button" disabled={disabled} onClick={fillSuggested}>Use these numbers</button>
          </div>
        ) : null}
        <ul className="showcase-stats">
          {value.stats.map((stat, at) => {
            const repeat = audienceRepeat(stat.label);
            // The only row is cleared rather than taken away, so there is always a row to type in.
            const only = value.stats.length === 1;
            return (
              <li key={at}>
                <label>
                  <span className="sr-only">What number {at + 1} counts</span>
                  <input placeholder="Events a year" maxLength={SHOWCASE_LIMITS.label} autoComplete="off" value={stat.label} disabled={disabled} aria-invalid={repeat ? true : undefined} onChange={(event) => setStat(at, { label: event.target.value })} />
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
                {/* Their audience again: a Founder would see it twice, so it is refused here, where it is typed. */}
                {repeat ? <p className="showcase-note showcase-repeat" role="alert">{repeat}</p> : null}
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

      {shows('channels') ? <ChannelsPart value={value} onChange={onChange} disabled={disabled} mainLink={mainLink} /> : null}
    </div>
  );
}
