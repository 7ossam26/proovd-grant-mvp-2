/**
 * A post on X as the dashboard draws it.
 *
 * 2026-12-02, the owner: "this is not the X posts format take it from the founder dashboard ... a link with a quote
 * tweet should also get the quote tweet in it", and then: "make x posts dark mode and make them have like the X ui".
 * So a post on X is drawn as X itself draws one in dark mode: black, who posted it across the top (their picture,
 * their name with X's check mark, their handle and Follow) with X's mark at the right, its words in X's white with
 * its mentions, tags and links in X's blue, its attachments, the post it quotes in X's grey-ringed frame, when it went
 * out and how many saw it, and X's row of replies, reposts, likes and bookmarks under a rule.
 *
 * A real post is drawn from the post as X handed it over (`RealPost.xPost`); the sample's thread from its own
 * (`SAMPLE_X_THREAD`). Live Posts and the post viewer draw it as a card (`XFace`); Active posts as a wide tile (`XTile`),
 * its picture at the right where it has one. Until X has handed a real post over, its card says who posted it and
 * what its affiliate wrote.
 */
import type { ReactNode } from 'react';
import type { ShowcaseXMedia } from '@proovd/shared';
import { initialPicture } from '../../lib/initialPicture.js';
import type { RealPost, XPostAuthor, XPostQuote, XPostStats, XPostView } from './founder-home-data.js';
import './founder-home-x.css';

/** A real post as it is drawn: as X handed it over, or what is known of it until then. */
export function xPostOf(post: RealPost): XPostView {
  if (post.xPost) return post.xPost;
  return {
    author: { name: null, handle: post.handle.replace(/^@/, ''), photo: post.photo ?? null, verified: false },
    text: post.caption?.trim() || post.description?.trim() || '',
    media: [],
    postedAt: post.at ?? null,
    url: post.url,
    quote: null,
    stats: null,
  };
}

/* ── X's own marks ───────────────────────────────────────────────────────── */

function XLogo() {
  return <svg className="home-x__logo" viewBox="0 0 24 24" aria-label="X" role="img"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" /></svg>;
}

function XCheck() {
  return <svg className="home-x__check" viewBox="0 0 22 22" aria-label="Verified account" role="img"><path d="M20.4 11c0-1.3-.8-2.4-2-3 .4-1.3.2-2.7-.7-3.6s-2.3-1.2-3.6-.7c-.6-1.2-1.7-2-3-2s-2.5.8-3.1 2c-1.3-.4-2.7-.2-3.6.7s-1.2 2.3-.7 3.6c-1.2.6-2 1.7-2 3s.8 2.4 2 3c-.4 1.3-.2 2.7.7 3.6s2.3 1.2 3.6.7c.6 1.2 1.7 2 3.1 2s2.4-.8 3-2c1.3.4 2.7.2 3.6-.7s1.2-2.3.7-3.6c1.2-.6 2-1.7 2-3Zm-10.7 3.9-3.4-3.4 1.3-1.3 2.1 2.1 4.6-4.9 1.4 1.3-6 6.2Z" /></svg>;
}

/** X's row of what can be done to a post: reply, repost, like, bookmark, share; each line drawn in X's grey. */
const ACTION_ICONS = {
  reply: <path d="M8.5 4.5h7a6 6 0 0 1 0 12h-2.6L8.6 19.6v-3.2A6 6 0 0 1 8.5 4.5Z" />,
  repost: <path d="M4.5 8 7 5.5 9.5 8M7 5.5v9.2A2.3 2.3 0 0 0 9.3 17h4.2M19.5 16 17 18.5 14.5 16M17 18.5V9.3A2.3 2.3 0 0 0 14.7 7h-4.2" />,
  like: <path d="M12 19.6s-7.4-4.4-7.4-9.7a4 4 0 0 1 7.4-2.2 4 4 0 0 1 7.4 2.2c0 5.3-7.4 9.7-7.4 9.7Z" />,
  views: <path d="M5.5 19.5v-6M12 19.5v-15M18.5 19.5v-10" />,
  bookmark: <path d="M6.5 4.5h11v15.4L12 16l-5.5 3.9Z" />,
  share: <path d="M12 15V4.5M7.8 8.6 12 4.4l4.2 4.2M5 13.5v4.3A1.7 1.7 0 0 0 6.7 19.5h10.6a1.7 1.7 0 0 0 1.7-1.7v-4.3" />,
} as const;

function ActionIcon({ name }: { name: keyof typeof ACTION_ICONS }) {
  return <svg className="home-x__action-icon" viewBox="0 0 24 24" aria-hidden="true">{ACTION_ICONS[name]}</svg>;
}

/* ── Words and numbers as X writes them ──────────────────────────────────── */

/** `1,840`, `40.6K`, `146K`, `1.2M`: a count as X shows it under a post, cut down rather than rounded up. */
export function xCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const cut = (n: number) => String(Math.floor(n * 10) / 10);
  if (value < 10_000) return value.toLocaleString('en-US');
  if (value < 100_000) return `${cut(value / 1000)}K`;
  if (value < 1_000_000) return `${Math.floor(value / 1000)}K`;
  if (value < 100_000_000) return `${cut(value / 1_000_000)}M`;
  return `${Math.floor(value / 1_000_000)}M`;
}

/** `6:17 PM · Dec 1, 2026`, as X dates a post opened on its own. */
function postedLine(at: string | null): string | null {
  if (!at) return null;
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return null;
  return `${when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · ${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

/** `Dec 1`, as X dates a post inside another. */
const shortDate = (at: string | null): string | null => {
  const when = at ? new Date(at) : null;
  return when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null;
};

/** A link as X shows it: without its scheme, cut short past 25 letters. */
const shortLink = (link: string): string => {
  const bare = link.replace(/^https?:\/\/(www\.)?/, '');
  return bare.length > 26 ? `${bare.slice(0, 25)}…` : bare;
};

/** Its words, with its mentions, tags and links in X's blue. */
function linked(text: string): ReactNode[] {
  return text.split(/(@\w{1,15}|#[\p{L}\p{N}_]+|https?:\/\/\S+)/u).map((part, index) =>
    index % 2 === 0 ? part : <span className="home-x__link" key={index}>{/^https?:\/\//.test(part) ? shortLink(part) : part}</span>);
}

/* ── Its parts ───────────────────────────────────────────────────────────── */

/**
 * Who posted it: their picture, their name with the check mark, their handle, and Follow beside the post's own. Inside
 * another post (`date` given, null where it is not known), their handle is followed by when it went out instead.
 */
function XHead({ author, date }: { author: XPostAuthor; date?: string | null }) {
  const handle = `@${author.handle}`;
  const quoted = date !== undefined;
  return <span className={`home-x__head${quoted ? ' is-quoted' : ''}`}>
    <img className="home-x__face" src={author.photo || initialPicture(handle)} alt="" draggable={false} />
    <span className="home-x__who">
      <span className="home-x__name"><span className="home-x__name-text">{author.name ?? handle}</span>{author.verified ? <XCheck /> : null}</span>
      <span className="home-x__handle">{handle}{quoted ? (date ? ` · ${date}` : null) : <span aria-hidden="true"> · <b>Follow</b></span>}</span>
    </span>
  </span>;
}

/** X's round play mark on a video's still. */
function XPlay() {
  return <span className="home-x__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4c-.7-.5-1.6 0-1.6.8Z" /></svg></span>;
}

/** One attachment: a photo, or a video's still with the play mark; playing, the video itself with its controls. */
function XMedia({ item, playing }: { item: ShowcaseXMedia; playing: boolean }) {
  if (item.type === 'photo') return <img src={item.url} alt={item.alt ?? ''} draggable={false} />;
  if (playing) return <video src={item.url} poster={item.poster} controls={item.type === 'video'} autoPlay={item.type === 'gif'} loop={item.type === 'gif'} muted={item.type === 'gif'} playsInline aria-label={item.alt || 'Video'} />;
  return <>{item.poster ? <img src={item.poster} alt={item.alt ?? ''} draggable={false} /> : <span className="home-x__no-still" />}<XPlay /></>;
}

/** Its attachments, as X lays them: one fills the frame; two side by side; three or four in a grid. */
function XMediaGrid({ media, playing }: { media: readonly ShowcaseXMedia[]; playing: boolean }) {
  if (!media.length) return null;
  return <span className="home-x__media" data-count={Math.min(media.length, 4)}>
    {media.slice(0, 4).map((item, index) => <span className="home-x__media-item" key={`${item.url}-${index}`}><XMedia item={item} playing={playing} /></span>)}
  </span>;
}

/** The post it quotes, in X's grey-ringed frame: who and when, their words, their attachments. */
function XQuote({ quote, playing, compact = false }: { quote: XPostQuote; playing: boolean; compact?: boolean }) {
  return <span className="home-x__quote">
    <XHead author={quote.author} date={shortDate(quote.postedAt)} />
    {quote.text ? <span className="home-x__text">{linked(quote.text)}</span> : null}
    {compact ? null : <XMediaGrid media={quote.media} playing={playing} />}
  </span>;
}

/**
 * X's row under a post: replies, reposts, likes and bookmarks with their counts, and share. A small tile shows views
 * where the card shows bookmarks and share. A count X gave none for is the icon alone, as X draws a nought.
 */
function XActions({ stats, views = false }: { stats: XPostStats | null | undefined; views?: boolean }) {
  const item = (name: keyof typeof ACTION_ICONS, count: number | null | undefined, label: string) =>
    <span className="home-x__action" key={name}>
      <ActionIcon name={name} />
      {count ? <span className="home-x__count"><span className="sr-only">{label} </span>{xCount(count)}</span> : null}
    </span>;
  return <span className="home-x__actions">
    {item('reply', stats?.replies, 'Replies')}
    {item('repost', stats?.reposts, 'Reposts')}
    {item('like', stats?.likes, 'Likes')}
    {views ? item('views', stats?.views, 'Views') : item('bookmark', stats?.bookmarks, 'Bookmarks')}
    {views ? null : item('share', null, 'Share')}
  </span>;
}

/* ── The post ────────────────────────────────────────────────────────────── */

/** A post on X as Live Posts' card, and opened big in the post viewer (`playing`: its videos play there). */
export function XFace({ x, playing = false }: { x: XPostView; playing?: boolean }) {
  const posted = postedLine(x.postedAt);
  const views = x.stats?.views ?? null;
  return <span className="home-x" data-open={playing || undefined} data-has-media={x.media.length > 0 || undefined} data-has-quote={x.quote ? '' : undefined}>
    <span className="home-x__top"><XHead author={x.author} /><XLogo /></span>
    {x.text ? <span className="home-x__text">{linked(x.text)}</span> : null}
    <XMediaGrid media={x.media} playing={playing} />
    {x.quote ? <XQuote quote={x.quote} playing={playing} /> : null}
    {posted || views !== null
      ? <span className="home-x__time">{posted}{posted && views !== null ? ' · ' : ''}{views !== null ? <><b>{xCount(views)}</b> Views</> : null}</span>
      : null}
    <XActions stats={x.stats} />
  </span>;
}

/** The picture a post on X is shown by in a small card: its first attachment's, or the post it quotes'. */
function stillOf(x: XPostView): { src: string; video: boolean } | null {
  const first = (media: readonly ShowcaseXMedia[]) => {
    const item = media[0];
    if (!item) return null;
    const src = item.type === 'photo' ? item.url : item.poster;
    return src ? { src, video: item.type !== 'photo' } : null;
  };
  return first(x.media) ?? (x.quote ? first(x.quote.media) : null);
}

/**
 * The same post as Active posts' wide tile: who posted it with X's mark, its words, the post it quotes as a line in
 * its frame, its counts along the foot, and its picture (or its quote's) at the right.
 */
export function XTile({ x }: { x: XPostView }) {
  const still = stillOf(x);
  // In the frame Active posts' text cards share, which shrinks it whole when the tile is selected.
  return <span className="home-post__fit"><span className="home-x home-x--tile" data-has-quote={x.quote ? '' : undefined} data-has-still={still ? '' : undefined}>
    <span className="home-x__column">
      <span className="home-x__top"><XHead author={x.author} />{still ? null : <XLogo />}</span>
      {x.text ? <span className="home-x__text">{linked(x.text)}</span> : null}
      {x.quote ? <XQuote quote={x.quote} playing={false} compact /> : null}
      <XActions stats={x.stats} views />
    </span>
    {still ? <span className="home-x__side"><img src={still.src} alt="" draggable={false} />{still.video ? <XPlay /> : null}<XLogo /></span> : null}
  </span></span>;
}
