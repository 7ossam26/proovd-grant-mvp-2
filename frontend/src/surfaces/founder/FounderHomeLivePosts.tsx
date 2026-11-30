import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type SVGProps } from 'react';
import { PostPreviewButton, type PostAbout } from '../../components/PostContent.js';
import { directPostType, readVideoAddress } from '@proovd/shared';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { PostReader, postDate } from '../../components/PostReader.js';
import { fetchPostArticle, type PostArticle } from './api.js';
import { formatTick, livePostAt, livePostResult, postOwner, siteOf, stillLook, type Range, type RealArticle, type RealPost } from './founder-home-data.js';
import { useHomeDay, useOwnCreators, useRealPosts } from './home-kit.js';

const ASSETS = '/assets/founder-home';
const POSTS_PER_ROW = 4;
const CARD_LEFT = [60, 555, 1051, 1546];
/** Where the first row sits under the filters: lower once more rows follow it, as the design draws them. */
const FIRST_ROW_TOP = 34;
const ONLY_ROW_TOP = 25.5;
const ROW_PITCH = 812.5;
/** How far later rows slide right as they scroll into place. */
const LATER_ROW_DRIFT = 8.5;
/** The design nudges the second row's cards off the grid. */
const SLOT_NUDGE: Readonly<Record<number, { x: number; y: number }>> = {
  4: { x: 0.5, y: -2.5 },
  5: { x: 0.5, y: 0 },
  6: { x: -0.5, y: 0 },
  7: { x: -0.5, y: 0 },
};

export function DiscordMark(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...props}><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" /></svg>;
}

/** The design's Discord logo is a little wider than the brand file. */
const DISCORD_FIT = { viewBox: '0 2.85 24 18.3', preserveAspectRatio: 'none' };

/** Places a footer icon, in reference pixels from the top-left of the card. */
const iconBox = (x: number, y: number, width: number, height: number) => ({ '--mx': x, '--my': y, '--mw': width, '--mh': height }) as CSSProperties;

function TikTokMark() {
  return <svg className="home-live__mark" style={iconBox(5.5, 687.5, 19.5, 22.5)} viewBox="1.6 0 20.9 24" preserveAspectRatio="none" aria-hidden="true"><path fill="#012d10" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" /></svg>;
}

function YouTubeMark() {
  return <svg className="home-live__mark" style={iconBox(7, 690, 24.5, 18)} viewBox="0 3.5 24 17" preserveAspectRatio="none" aria-hidden="true"><path fill="#fafafa" d="M8 7h9v10H8z" /><path fill="#f00" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>;
}

function Photo({ src, width, height, x = 0, y = 0, mirrored = false }: { src: string; width: number; height?: number; x?: number; y?: number; mirrored?: boolean }) {
  return <img className={`home-live__crop${mirrored ? ' home-live__crop--mirrored' : ''}`} src={src} alt="" style={{ '--iw': width, '--ix': x, '--iy': y, height: height && `calc(${height} * var(--p))` } as CSSProperties} />;
}

/**
 * A picture of any shape filling the card's media: one the design gave no crop for (a real campaign's own post).
 * `x` is where Proovd slid it to, left or right, so the card keeps the person in a wide picture (`stillLook`).
 */
function Cover({ src, x }: { src: string; x?: number | null | undefined }) {
  return <img className="home-live__crop home-live__crop--cover" src={src} alt="" style={stillLook(x, src)} />;
}

/** The play mark on a video’s still. The Founder’s matches page draws an affiliate’s videos with the same one. */
export function PlayTriangle() {
  return <svg className="home-live__play" viewBox="0 0 70 78" aria-hidden="true"><path d="M0 9C0 2 7.5-2 13.5 1.5L65.5 31.5C71.5 35 71.5 43 65.5 46.5L13.5 76.5C7.5 80 0 76 0 69Z" /></svg>;
}

/** A podcast’s controls, under its art: the line it has played, shuffle, play and add. Shared as the play mark is. */
export function PodcastControls() {
  return <svg className="home-live__player" viewBox="0 0 376 556.5" aria-hidden="true">
    <rect x="18" y="425.25" width="336" height="7.5" rx="3.75" fill="#dcdcdc" />
    <rect x="18" y="425.25" width="68" height="7.5" rx="3.75" />
    <circle cx="88.5" cy="428.5" r="10.2" fill="#fff" stroke="#000" strokeWidth="2.6" />
    <path transform="translate(21.7 473.8) scale(.855)" d="M2.17 7.92H10.08C15.5 7.92 19.5 12.08 19.92 17.5C20.33 23.33 24.67 27.25 30.5 27.25H37.17M2.17 27.25H9.67C12.17 27.25 14.25 26.5 15.67 25.42M23.17 9.83C25.08 8.5 27.17 7.92 29.67 7.92H37.17M31.08 2.08 37.17 7.92 31.08 13.75M31.08 21.67 37.17 27.25 31.08 33.33" fill="none" stroke="#000" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" />
    <path transform="translate(-48.7 418) scale(.855)" d="M265 56.5v46l40-23z" stroke="#000" strokeWidth="9" strokeLinejoin="round" />
    <circle cx="338.5" cy="490" r="14.5" />
    <path transform="translate(338.5 490) scale(.855)" d="M-8.75 0H10M.65-9.25V9.25" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
  </svg>;
}

function Video(props: { src: string; width: number; height?: number; x?: number; y?: number }) {
  return <>
    <Photo {...props} />
    <PlayTriangle />
  </>;
}

const DISCORD_QUOTE = ['“@all new finance tool', 'just released and ya’ll', 'have an exclusive', 'discount”'];
const BLOG_TITLE = ['What You', 'Need to Know', 'About the Fed'];
const BLOG_LINES = [385.5, 420.5, 456.5, 491.5];

interface LivePost {
  id: string;
  label: string;
  platform: string;
  platformX: number;
  creator: string;
  mark?: ReactNode;
  outlined?: boolean;
  media: ReactNode;
  /** Which of the design's posts its figures are, where it is not one of them (a real campaign's own post). */
  figures?: string;
  /** A real post can be played where it is, or opened where it was posted (`PostPlayer`); the sample's cannot. */
  play?: PostPlay;
  /** A real post that is writing is opened and read where it is (`PostArticleButton`). */
  read?: { article: RealArticle; url: string; by: string; cover: string | null };
}

/** The platform's own player for a video, started. The Founder's matches page plays an affiliate's videos with the same. */
export function playerAddress(embed: string, platform: string): string {
  if (platform === 'youtube') return `${embed}?autoplay=1&rel=0&playsinline=1`;
  if (platform === 'tiktok') return `${embed}?autoplay=1&rel=0`;
  return embed;
}

/**
 * What it takes to play a post in place: its platform's player where it has one, and always its own address. With
 * `about`, what its affiliate wrote about it (2026-11-30), shown above the post in its sheet.
 */
export interface PostPlay { url: string; embed: string | null; platform: string; about?: PostAbout }
export function postPlay(url: string, about?: PostAbout): PostPlay {
  const address = readVideoAddress(url);
  return { url, embed: address?.embed ?? null, platform: address?.platform ?? 'other', ...(about?.caption || about?.description ? { about } : {}) };
}

/**
 * A real post, played where it is drawn (2026-11-20, the owner: "posts should be playable here as well", as an
 * affiliate's videos are on the Founder's matches page). Pressed, its platform's own player fills the frame and
 * starts; a post whose platform gives no player to put in a page opens in the post sheet. `children` is how the
 * post is drawn until then: its still, and the play mark. Where it was posted is the link under the card
 * (`PostLink`), not an arrow in its corner (2026-11-29, the owner: "there is already a link button at the bottom").
 */
export function PostPlayer({ play, label, className, children }: { play: PostPlay; label: string; className: string; children: ReactNode }) {
  const [playing, setPlaying] = useState(false);
  if (playing && play.embed) {
    return <iframe
      className={`${className} is-playing`}
      src={playerAddress(play.embed, play.platform)}
      title={label}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />;
  }
  if (!play.embed) {
    const type = directPostType(play.url);
    const video = type?.startsWith('video/') || readVideoAddress(play.url)?.native;
    return <PostPreviewButton className={className} url={play.url} label={`View ${label}`} about={play.about}>
      {video ? <video muted playsInline preload="metadata" className="submitted-post-cover" src={play.url} /> : children}
      <span className="submitted-post-action">{video || type?.startsWith('audio/') ? 'Play post' : 'View post'}</span>
    </PostPreviewButton>;
  }
  return <button type="button" className={className} aria-label={`Play ${label}`} onClick={() => setPlaying(true)}>{children}</button>;
}

/**
 * The link under a post's card: a real post opens where it was posted, in a tab of its own; the sample's has nowhere
 * to go. Live Posts and a creator's Posts tab draw it with their own class.
 */
export function PostLink({ url, label, className, style }: { url?: string | null | undefined; label: string; className: string; style?: CSSProperties }) {
  const icon = <svg viewBox="1.4 1.4 21.2 21.2" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>;
  return url
    ? <a className={className} style={style} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} where it was posted, in a new tab`}>{icon}</a>
    : <button type="button" className={className} style={style} aria-disabled="true" aria-label={`Copy link to ${label}`}>{icon}</button>;
}

/**
 * A real post that is writing: a blog post (2026-11-20, the owner: "the blog should show a readable scrollable blog
 * format like we discussed"). Pressed, it opens whole to read and scroll through without leaving the page, in the
 * sheet the matches screen reads an affiliate's post in (`PostReader`). Its words are asked for the first time it
 * is opened; its title and where it is from are known already, so the sheet is never empty. `children` is how the
 * post is drawn until then.
 */
export function PostArticleButton({ article, url, by, cover, label, className, children }: {
  article: RealArticle;
  url: string;
  /** Who wrote it, as the homepage names them. */
  by: string;
  cover?: string | null;
  label: string;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState<PostArticle | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const asked = useRef(false);
  const read = () => {
    setOpen(true);
    if (asked.current) return;
    asked.current = true;
    setProblem(null);
    fetchPostArticle(article.from).then(
      ({ article: found }) => setWords(found),
      // Asked again the next time it is opened.
      () => { asked.current = false; setProblem('The post could not be opened here. It is still at its own address, below.'); },
    );
  };
  return <>
    <button type="button" className={className} aria-label={`Read ${label}`} onClick={read}>{children}</button>
    <PostReader
      post={open ? {
        url,
        title: words?.title ?? article.title,
        site: words?.site ?? article.site,
        publishedAt: words?.publishedAt ?? article.publishedAt,
        minutes: article.minutes,
        cover: cover ?? null,
        body: words?.body ?? null,
        cut: words?.cut ?? false,
      } : null}
      by={by}
      problem={problem}
      onClose={() => setOpen(false)}
    />
  </>;
}

/** Where the lines standing for an article's text go under its title, as on the matches screen's post card. */
const ARTICLE_LINES = [385.5, 420.5, 456.5];

/** An article's card: its title large, when it was written (else where), lines standing for its text, and the way in. */
function articleFace(article: RealArticle): ReactNode {
  const under = postDate(article.publishedAt) ?? article.site;
  return <>
    <span className="home-live__post-head">
      <span className="home-live__post-title">{article.title}</span>
      {under ? <span className="home-live__post-date">{under}</span> : null}
    </span>
    {ARTICLE_LINES.map(top => <span key={top} className="home-live__line" style={{ '--ly': top } as CSSProperties} />)}
    <span className="home-live__post-read">Read the post · {article.minutes} min</span>
  </>;
}

/**
 * A real campaign's accepted post in the same card (2026-11-20): drawn with its own still, or a plain frame
 * while there is none, with the play mark where it is a video, and it has the figures of the design's post in
 * its place. One that is writing is the design's own article card, which opens to be read.
 */
function realLivePost(post: RealPost, place: number): LivePost {
  const marks: Partial<Record<string, { mark: ReactNode; x: number }>> = { TikTok: { mark: <TikTokMark />, x: 32 }, YouTube: { mark: <YouTubeMark />, x: 36 } };
  const marked = marks[post.where];
  return {
    id: post.id,
    label: `${post.handle}’s ${post.kind}`,
    platform: post.where,
    platformX: marked?.x ?? 3,
    creator: post.handle,
    ...(marked ? { mark: marked.mark } : {}),
    ...(post.article
      ? { outlined: true, media: articleFace(post.article), read: { article: post.article, url: post.url, by: post.handle, cover: post.still } }
      : {
          // Its caption across its top, as the club card's words are (2026-11-30): white on a shade over its picture,
          // and in the frame's own ink where it has none.
          media: <>
            {post.still ? <Cover src={post.still} x={post.stillX} /> : <span className="home-live__blank">{post.caption ? '' : siteOf(post.url) || post.where}</span>}
            {post.caption && (post.still
              ? <><span className="home-live__shade" /><span className="home-live__caption home-live__on-photo">{post.caption}</span></>
              : <span className="home-live__caption">{post.caption}</span>)}
            {post.url && post.video && <PlayTriangle />}
          </>,
          ...(post.url ? { play: postPlay(post.url, { caption: post.caption ?? null, description: post.description ?? null }) } : {}),
        }),
    figures: livePostAt(place),
  };
}

const LIVE_POSTS: readonly LivePost[] = [
  {
    id: 'consulting',
    label: 'Consulting checklist video',
    platform: 'TikTok',
    platformX: 32,
    creator: '@Markovitch',
    mark: <TikTokMark />,
    media: <Video src={`${ASSETS}/post-consulting.webp`} width={376} y={-59} />,
  },
  {
    id: 'wallet',
    label: 'Wallet video',
    platform: 'TikTok',
    platformX: 32,
    creator: '@Alans',
    mark: <TikTokMark />,
    media: <Video src={`${ASSETS}/post-wallet.webp`} width={376} y={-59} />,
  },
  {
    id: 'youtube',
    label: 'Finance explainer video',
    platform: 'Youtube',
    platformX: 36,
    creator: '@Chen',
    mark: <YouTubeMark />,
    media: <Video src={`${ASSETS}/post-blog.webp`} width={996} height={558.5} x={-310} y={-2} />,
  },
  {
    id: 'discord',
    label: 'Discord announcement',
    platform: 'Discord',
    platformX: 34,
    creator: '@Theanine',
    mark: <DiscordMark className="home-live__mark home-live__mark--discord" style={iconBox(4, 691, 26, 17)} {...DISCORD_FIT} />,
    media: <>
      <DiscordMark className="home-live__discord-logo" {...DISCORD_FIT} />
      <span className="home-live__discord-panel" />
      <img className="home-live__discord-avatar" src={`${ASSETS}/discord-avatar.webp`} alt="" />
      {DISCORD_QUOTE.map((line, index) => <Copy key={line} x={34} base={311 + index * 41.35} size={30.3} weight={400}>{line}</Copy>)}
    </>,
  },
  {
    id: 'course',
    label: 'Intermediate Financial Accounting course',
    platform: 'Course',
    platformX: 3,
    creator: 'NYIM Training',
    outlined: true,
    media: <>
      <Copy x={17} base={59} size={34.4}>Course: Intermediate</Copy>
      <Copy x={17} base={106} size={34.4}>Financial Accounting</Copy>
      <Copy x={18} base={165.5} size={24.5} weight={500}>NYIM Training</Copy>
      <Photo src={`${ASSETS}/post-course-sticker.webp`} width={377} x={75} y={250} />
    </>,
  },
  {
    id: 'podcast',
    label: 'Financial Audit podcast',
    platform: 'Podcast',
    platformX: 3,
    creator: 'Financial Audit',
    outlined: true,
    media: <>
      {/* The art stops just short of the cover's left edge in the design's crop, so its mirror image fills the sliver. */}
      <span className="home-live__cover">
        <Photo src={`${ASSETS}/creator-audit.webp`} width={377} x={4 - 377} mirrored />
        <Photo src={`${ASSETS}/creator-audit.webp`} width={377} x={4} />
      </span>
      <PodcastControls />
    </>,
  },
  {
    id: 'blogpost',
    label: 'What You Need to Know About the Fed article',
    platform: 'Blogpost',
    platformX: 3,
    creator: '@Ksenia',
    outlined: true,
    media: <>
      {BLOG_TITLE.map((line, index) => <Copy key={line} x={24} base={75.5 + index * 60} size={44} weight={500}>{line}</Copy>)}
      <Copy x={24} base={288} size={24.4} weight={500}>Jun 23, 2026</Copy>
      {BLOG_LINES.map(top => <span key={top} className="home-live__line" style={{ '--ly': top } as CSSProperties} />)}
    </>,
  },
  {
    id: 'club',
    label: 'NYU Finance Club first meeting',
    platform: 'Student Club',
    platformX: 3,
    creator: 'NYU Finance Club',
    media: <>
      <Photo src={`${ASSETS}/post-club.webp`} width={473.5} x={-49.25} />
      <span className="home-live__shade" />
      <Copy x={20} base={60.5} size={44.5} className="home-live__on-photo">The NYU</Copy>
      <Copy x={20} base={119.5} size={44.5} className="home-live__on-photo">Fincance Club’s</Copy>
      <Copy x={19} base={178.5} size={44.5} className="home-live__on-photo">1st meeting</Copy>
    </>,
  },
];

const figuresOf = (post: LivePost) => post.figures ?? post.id;

const statColumns = (range: Range, id: string, day: number | undefined) => {
  const { views, clicks, ctr } = livePostResult(id, range, day);
  return [
    { center: 32, value: formatTick(views), word: 'Views' },
    { center: 186, value: formatTick(clicks), word: 'Clicks' },
    { center: 346, value: `${ctr}%`, word: 'CTR' },
  ];
};

/** Where a card goes for its place in the list. */
function slotStyle(slot: number, hasMoreRows: boolean) {
  const row = Math.floor(slot / POSTS_PER_ROW);
  const nudge = SLOT_NUDGE[slot];
  return {
    '--cx': (CARD_LEFT[slot % POSTS_PER_ROW] ?? 0) + (nudge?.x ?? 0),
    '--cy': (hasMoreRows ? FIRST_ROW_TOP : ONLY_ROW_TOP) + row * ROW_PITCH + (nudge?.y ?? 0),
    '--drift': row > 0 ? LATER_ROW_DRIFT : 0,
  } as CSSProperties;
}

function LiveCard({ post, range, slot, hasMoreRows }: { post: LivePost; range: Range; slot: number; hasMoreRows: boolean }) {
  // Each post's figures are for the day the campaign's sim is on, where it has one (founder-home-data).
  const day = useHomeDay();
  return <article
    className="home-live__card"
    aria-label={post.label}
    data-post={post.id}
    hidden={slot < 0}
    style={slotStyle(Math.max(slot, 0), hasMoreRows)}
  >
    <div className={`home-live__media${post.outlined ? ' home-live__media--outlined' : ''}${post.id === 'discord' ? ' home-live__media--discord' : ''}`}>
      {post.read
        ? <PostArticleButton {...post.read} label={post.label} className="home-live__playable">{post.media}</PostArticleButton>
        : post.play ? <PostPlayer play={post.play} label={post.label} className="home-live__playable">{post.media}</PostPlayer> : post.media}
    </div>
    {statColumns(range, figuresOf(post), day).map(stat => <div key={stat.word} className="home-live__stat" style={{ '--c': stat.center } as CSSProperties}>
      <Copy base={606.5} size={24.6} center className="home-live__value">{stat.value}</Copy>
      <Copy base={636.5} size={21.9} weight={500} center className="home-live__word">{stat.word}</Copy>
    </div>)}
    <div className="home-live__foot">
      {post.mark}
      <Copy x={post.platformX} base={708.5} size={22.1}>{post.platform}</Copy>
      <PostLink url={post.play?.url ?? post.read?.url} label={post.label} className="home-live__icon" style={iconBox(298, 684.2, 30.5, 30.5)} />
      <button type="button" className="home-live__icon home-live__icon--star" style={iconBox(349, 685.2, 27.5, 26.5)} aria-disabled="true" aria-label={`Star ${post.label}`}>
        <svg viewBox="1.6 1.6 20.8 20" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95z" /></svg>
      </button>
    </div>
  </article>;
}

const ANY = 'any';
const LIVE_RANGE_ROWS: readonly FilterRow<Range>[] = [
  { value: 'today', label: 'Today’s', baseline: 145.5 },
  { value: '3day', label: 'Past 3 Days’', baseline: 317.9 },
  { value: 'week', label: 'This Week’s', baseline: 490.2 },
];
const MENU_FIRST_BASELINE = 96;
const MENU_ROW_PITCH = 130;

function menuRows(allLabel: string, pill: string, options: readonly string[]): FilterRow<string>[] {
  return [{ value: ANY, label: allLabel, pill }, ...options.map(option => ({ value: option, label: option }))]
    .map((row, index) => ({ ...row, baseline: MENU_FIRST_BASELINE + index * MENU_ROW_PITCH }));
}

const unique = (values: readonly string[]) => [...new Set(values)];

/** Best performer first, and the design's own order when every post has the same figures. */
function postsFor(posts: readonly LivePost[], range: Range, platform: string, creator: string, lowestFirst: boolean): readonly LivePost[] {
  const best = posts
    .filter(post => (platform === ANY || post.platform === platform) && (creator === ANY || post.creator === creator))
    .sort((a, b) => livePostResult(figuresOf(b), range).views - livePostResult(figuresOf(a), range).views);
  return lowestFirst ? best.reverse() : best;
}

const pillState = (value: string) => (value === ANY ? '' : ' is-current');

export function LivePosts({ sectionRef, listRef, onRows }: {
  sectionRef: RefObject<HTMLElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  /** How many rows are showing, which sets how far the page runs through Live Posts. */
  onRows: (rows: number) => void;
}) {
  const [range, setRange] = useState<Range>('today');
  const [lowestFirst, setLowestFirst] = useState(false);
  const [platform, setPlatform] = useState(ANY);
  const [creator, setCreator] = useState(ANY);
  // In a Founder's preview the posts that are one person's are their own affiliates' (founder-home-data,
  // `postOwner`): the name is theirs, the artwork stays the sample's.
  const own = useOwnCreators();
  // A real campaign's own homepage shows its accepted posts and none of the sample's (home-kit, `real`).
  const real = useRealPosts();
  const posts = useMemo(() => (real ? real.map(realLivePost) : own.length === 0 ? LIVE_POSTS : LIVE_POSTS.map(post => {
    const who = postOwner(own, post.id);
    return who ? { ...post, creator: who.handle } : post;
  })), [own, real]);
  const wanted = useMemo(() => postsFor(posts, range, platform, creator, lowestFirst), [posts, range, platform, creator, lowestFirst]);
  const [shown, setShown] = useState(wanted);

  // Each menu offers only what still has posts given the other, so the list can't come up empty.
  const platformRows = useMemo(() => menuRows('All platforms', 'Platform', unique(posts.filter(post => creator === ANY || post.creator === creator).map(post => post.platform))), [posts, creator]);
  const creatorRows = useMemo(() => {
    const names = unique(posts.filter(post => platform === ANY || post.platform === platform).map(post => post.creator));
    // Their own first, in their own order, then the sample's as they come.
    const theirs = own.map(person => person.handle).filter(handle => names.includes(handle));
    return menuRows('All creators', 'Creator', unique([...theirs, ...names]));
  }, [posts, own, platform]);

  const visibleCards = () => Array.from(listRef.current?.querySelectorAll<HTMLElement>('.home-live__card:not([hidden])') ?? []);

  // Cards that are going fade first, then the rest close the gaps from where they were.
  const placedFrom = useRef<Map<string, DOMRect> | null>(null);
  const fadeOut = useRef<{ kill: () => void } | null>(null);
  useEffect(() => {
    if (wanted === shown) return;
    const place = () => {
      placedFrom.current = new Map(visibleCards().map(card => [card.dataset.post ?? '', card.getBoundingClientRect()]));
      setShown(wanted);
    };
    const leaving = visibleCards().filter(card => !wanted.some(post => post.id === card.dataset.post));
    const gsap = liveGsap();
    fadeOut.current?.kill();
    if (gsap && leaving.length) fadeOut.current = gsap.to(leaving, { autoAlpha: 0, scale: 0.92, duration: 0.24, ease: 'power2.in', onComplete: place });
    else place();
    // Only a change in what should show starts this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  useLayoutEffect(() => {
    const from = placedFrom.current;
    const list = listRef.current;
    if (!from || !list) return;
    placedFrom.current = null;
    // A new set of rows starts from the first, so a page already further down comes back to the top of Live Posts.
    const page = list.closest<HTMLElement>('.home');
    const section = sectionRef.current;
    if (page && section && page.scrollTop > section.offsetTop + 2) page.scrollTo?.({ top: section.offsetTop, behavior: 'smooth' });
    // The dock and the rows' drift follow the page through Live Posts.
    list.dispatchEvent(new Event('scroll'));
    const gsap = liveGsap();
    if (!gsap) return;
    visibleCards().forEach((card, index) => {
      const was = from.get(card.dataset.post ?? '');
      gsap.killTweensOf(card);
      gsap.set(card, { x: 0, y: 0, scale: 1, autoAlpha: 1 });
      if (!was) {
        gsap.fromTo(card, { autoAlpha: 0, y: 56, scale: 0.92 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.75, delay: index * 0.04, ease: 'expo.out' });
        return;
      }
      const now = card.getBoundingClientRect();
      if (was.left !== now.left || was.top !== now.top) {
        gsap.fromTo(card, { x: was.left - now.left, y: was.top - now.top }, { x: 0, y: 0, duration: 0.85, delay: index * 0.025, ease: 'power3.inOut' });
      }
    });
    // Only a new list to place starts this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // The figures reissue themselves when they change for a new time range.
  const figuresFor = useRef(range);
  useLayoutEffect(() => {
    if (figuresFor.current === range) return;
    figuresFor.current = range;
    liveGsap()?.fromTo(visibleCards().flatMap(card => Array.from(card.querySelectorAll('.home-live__stat'))), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.012, ease: 'power3.out' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  // A pill growing to fit its new label pushes what follows it along smoothly:
  // the title and the filters after the time range, the creator pill after platform.
  const neighbourLefts = useRef(new Map<HTMLElement, number>());
  useLayoutEffect(() => {
    sectionRef.current?.querySelectorAll<HTMLElement>('.home-live__title, .home-live__filters, .home-live__filter--creator').forEach(node => {
      const was = neighbourLefts.current.get(node);
      if (was !== undefined && was !== node.offsetLeft) liveGsap()?.fromTo(node, { x: was - node.offsetLeft }, { x: 0, duration: 0.5, ease: 'expo.out' });
      neighbourLefts.current.set(node, node.offsetLeft);
    });
  }, [range, platform, sectionRef]);

  const hasMoreRows = shown.length > POSTS_PER_ROW;
  const rowCount = Math.ceil(shown.length / POSTS_PER_ROW);
  useLayoutEffect(() => onRows(rowCount), [rowCount, onRows]);
  // By id: a list kept in state across a hot reload holds the posts from before it.
  const notShown = posts.filter(post => !shown.some(item => item.id === post.id));
  return <section className="home-live" ref={sectionRef} aria-label="Live posts">
    {/* The time range and title, then the filters beside them on the same line. */}
    <div className="home-live__bar">
      <div className="home-live__head">
        <FounderHomeFilter kind="live-range" pillClass="home-live__today" label="Live posts time range" value={range} rows={LIVE_RANGE_ROWS} onPick={setRange} />
        <h2 className="home-live__title">Live Posts</h2>
      </div>

      <div className="home-live__filters">
        <button
          type="button"
          className="home-live__filter home-live__filter--sort is-current"
          data-order={lowestFirst ? 'lowest' : 'highest'}
          aria-label={`Performance, ${lowestFirst ? 'lowest' : 'highest'} first`}
          onClick={() => setLowestFirst(current => !current)}
        >
          <svg className="home-live__sort" viewBox="0 0 24 19" aria-hidden="true"><path d="M3.5 1v17M.9 15.2 3.5 18l2.6-2.8M12.5 2.5h11M12.5 7.5H20M12.5 12.5H16" /></svg>
          <span>Performance</span>
        </button>
        <FounderHomeFilter kind="live-platform" pillClass={`home-live__filter home-live__filter--platform${pillState(platform)}`} label="Filter by platform" value={platform} rows={platformRows} onPick={setPlatform} />
        <FounderHomeFilter kind="live-creator" pillClass={`home-live__filter home-live__filter--creator${pillState(creator)}`} label="Filter by creator" value={creator} rows={creatorRows} onPick={setCreator} />
      </div>
    </div>

    <div className="home-live__rows" ref={listRef}>
      <div className={`home-live__grid${hasMoreRows ? '' : ' is-one-row'}`} style={{ '--rows': rowCount } as CSSProperties}>
        {[...shown, ...notShown].map(post => <LiveCard key={post.id} post={post} range={range} slot={shown.findIndex(item => item.id === post.id)} hasMoreRows={hasMoreRows} />)}
      </div>
    </div>
  </section>;
}

/** One paused timeline, played the first time the screen is reached. */
export function buildLiveReveal(section: HTMLElement): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement>(selector));
  return gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-live__today, .home-live__title'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.85, stagger: 0.08 }, 0)
    .fromTo(all('.home-live__filter'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.14)
    .fromTo(all('.home-live__media'), { autoAlpha: 0, y: 84, scale: 0.92 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.05, stagger: 0.08 }, 0.2)
    .fromTo(all('.home-live__play'), { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.6, stagger: 0.08, ease: 'back.out(2.2)' }, 0.72)
    .fromTo(all('.home-live__stat'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.022 }, 0.55)
    .fromTo(all('.home-live__foot > *'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.012 }, 0.7);
}
