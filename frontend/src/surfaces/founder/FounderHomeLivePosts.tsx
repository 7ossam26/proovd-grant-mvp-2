import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { PostFace, type PostAbout } from '../../components/PostContent.js';
import { directPostType, postUploadRef, readVideoAddress } from '@proovd/shared';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { PostReader } from '../../components/PostReader.js';
import { fetchPostArticle, type PostArticle } from './api.js';
import { SAMPLE_EPISODE, SAMPLE_WRITTEN, formatOf, formatTick, livePostAt, livePostResult, postOwner, siteOf, stillLook, type PostFormat, type Range, type RealArticle, type RealPost } from './founder-home-data.js';
import { WrittenFace } from './FounderHomeWritten.js';
import { DiscCard } from './FounderHomeDisc.js';
import { XFace, xPostOf } from './FounderHomeX.js';
import { PostStage, type StageItem } from './FounderHomeStage.js';
import { ClubFace, DISCORD_FIT, DiscordMark, MessageFace, PlayTriangle, aboutOf, episodeOf, pictureStyle, playerAddress, videoFileOf, writtenOf } from './FounderHomeCards.js';
import type { ThumbnailCrop } from '@proovd/shared';

// Drawn here first, and still imported from here by the matches screen and the homepage.
export { DiscordMark, PlayTriangle, playerAddress } from './FounderHomeCards.js';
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
function Cover({ src, x, crop }: { src: string; x?: number | null | undefined; crop?: ThumbnailCrop | null | undefined }) {
  return <img className="home-live__crop home-live__crop--cover" src={src} alt="" style={pictureStyle(src, crop, x)} />;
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
  /** A real post with nothing to play or read in place opens big, as its card, with what was written about it. */
  stage?: () => StageItem;
  /** Where a real post went out, for the link under its card, whatever pressing the card does. */
  href?: string;
  /** The card frame's own look where the sample's ids do not say it: a real community's message. */
  look?: string;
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
  const [open, setOpen] = useState(false);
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
    // Opened, it stands big over the page in Proovd's post viewer (2026-12-01), not in a sheet of its own.
    return <>
      <button type="button" className={className} aria-label={`View ${label}`} onClick={() => setOpen(true)}>
        {video ? <video muted playsInline preload="metadata" className="submitted-post-cover" src={play.url} /> : children}
        <span className="submitted-post-action">{video || type?.startsWith('audio/') ? 'Play post' : 'View post'}</span>
      </button>
      <PostStage item={open ? { name: label, frame: 'card', face: <PostFace url={play.url} label={label} />, url: play.url, about: play.about ?? null } : null} onClose={() => setOpen(false)} />
    </>;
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

/**
 * A real post as its card draws it in Live Posts, before anything is pressed: the sample's card for its kind
 * (2026-12-01, `formatOf`), and the frame's look for it. A video keeps its own still, or a plain frame while there is
 * none, with its caption across the top as the club card's words are (2026-11-30).
 */
export function realFace(post: RealPost, format: PostFormat = formatOf(post)): { media: ReactNode; look: string } {
  const label = `${post.handle}’s ${post.kind}`;
  switch (format) {
    case 'club': return { look: '', media: <ClubFace title={post.caption?.trim() || null} picture={post.still} pictureX={post.stillX} crop={post.stillCrop} video={videoFileOf(post)} /> };
    case 'message': return { look: 'home-live__media--discord', media: <MessageFace post={post} /> };
    case 'course':
    case 'article': return { look: 'home-live__media--outlined', media: <WrittenFace post={writtenOf(post)} /> };
    // Its own play button plays the episode itself (2026-12-02, the owner: "make sure this isn't the player that plays").
    case 'podcast': return { look: '', media: <DiscCard episode={episodeOf(post)} label={label} href={post.url || null} /> };
    // A post on X as X draws it in dark mode, with its attachments and the post it quotes (2026-12-02).
    case 'x': return { look: '', media: <XFace x={xPostOf(post)} /> };
    default: return {
      look: '',
      media: <>
        {post.still ? <Cover src={post.still} x={post.stillX} crop={post.stillCrop} /> : <span className="home-live__blank">{post.caption ? '' : siteOf(post.url) || post.where}</span>}
        {post.caption && (post.still
          ? <><span className="home-live__shade" /><span className="home-live__caption home-live__on-photo">{post.caption}</span></>
          : <span className="home-live__caption">{post.caption}</span>)}
        {post.url && post.video && <PlayTriangle />}
      </>,
    };
  }
}

/**
 * A real post opened big over the page (the post viewer, 2026-12-01): its card for its kind, and beside it what its
 * affiliate wrote that the card does not already say (`aboutOf`). A video plays in its platform's own player; a
 * club's video file plays in its card; writing can be read where it is.
 */
const NAMED_PLACES = new Set(['TikTok', 'YouTube', 'Instagram', 'X']);

export function realStageItem(post: RealPost, format: PostFormat = formatOf(post)): StageItem {
  const name = `${post.handle}’s ${post.kind}`;
  const upload = postUploadRef(post.url) !== null;
  const base = {
    name,
    by: post.handle,
    // "Open on TikTok", where it is a place to name; a club's or a newsletter's own page is where it was posted.
    where: !upload && NAMED_PLACES.has(post.where) ? post.where : null,
    ...(upload ? { link: 'Open the file they handed in' } : {}),
    url: post.url || null,
    about: aboutOf(post, format),
  };
  const face = realFace(post, format);
  if ((format === 'course' || format === 'article') && post.article?.from) {
    return { ...base, frame: 'card', look: face.look, face: face.media, action: <PostArticleButton article={post.article} url={post.url} by={post.handle} cover={post.still} label={name} className="home-stage__action">Read it here</PostArticleButton> };
  }
  if (format === 'club') {
    return { ...base, frame: 'card', face: <ClubFace title={post.caption?.trim() || null} picture={post.still} pictureX={post.stillX} crop={post.stillCrop} video={videoFileOf(post)} playing /> };
  }
  // A community's post shown by a video from its page plays it, as its platform's player or the file itself (2026-12-02).
  if (format === 'message' && post.chosenVideo) {
    const video = post.chosenVideo;
    const hosted = readVideoAddress(video.url);
    // Vimeo's player, which the shared reader does not know.
    const vimeo = video.platform === 'vimeo' ? /vimeo\.com\/(\d+)/.exec(video.url)?.[1] : undefined;
    const player = hosted?.embed ? playerAddress(hosted.embed, hosted.platform) : vimeo ? `https://player.vimeo.com/video/${vimeo}?autoplay=1` : null;
    return player
      ? { ...base, frame: 'video', face: <iframe src={player} title={name} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> }
      : { ...base, frame: 'video', face: <video src={video.url} poster={video.poster ?? undefined} controls autoPlay playsInline /> };
  }
  if (format === 'course' || format === 'article' || format === 'message' || format === 'podcast') {
    return { ...base, frame: 'card', look: face.look, face: face.media };
  }
  // Opened big, a post on X is its card, its videos playing there.
  if (format === 'x') return { ...base, frame: 'card', look: face.look, face: <XFace x={xPostOf(post)} playing /> };
  const address = readVideoAddress(post.url);
  if (address?.embed) {
    // YouTube's own videos are wide and play wide; a TikTok, a Short or a Reel stands as its card does.
    const wide = address.platform === 'youtube' && !/\/shorts\//.test(post.url);
    return { ...base, frame: wide ? 'video' : 'card', face: <iframe src={playerAddress(address.embed, address.platform)} title={name} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> };
  }
  return { ...base, frame: 'card', face: post.still ? <img className="home-live__crop home-live__crop--cover" src={post.still} alt="" style={pictureStyle(post.still, post.stillCrop, post.stillX)} /> : <PostFace url={post.url} label={name} /> };
}

/** A card pressed to open it big (`realStageItem`): what it is drawn with is the button. */
export function StageOpener({ item, label, className, children }: { item: () => StageItem; label: string; className: string; children: ReactNode }) {
  const [open, setOpen] = useState<StageItem | null>(null);
  return <>
    <button type="button" className={className} aria-label={`View ${label}`} onClick={() => setOpen(item())}>{children}</button>
    <PostStage item={open} onClose={() => setOpen(null)} />
  </>;
}

/**
 * A real campaign's accepted post in Live Posts (2026-11-20), as the sample's card for its kind (2026-12-01), with
 * the figures of the design's post in its place. Pressed, a video plays where it is, writing opens to be read, an
 * episode plays on its disc, and anything else (a club's picture, a community's message) opens big.
 */
function realLivePost(post: RealPost, place: number): LivePost {
  const marks: Partial<Record<string, { mark: ReactNode; x: number }>> = { TikTok: { mark: <TikTokMark />, x: 32 }, YouTube: { mark: <YouTubeMark />, x: 36 } };
  const marked = marks[post.where];
  const format = formatOf(post);
  const face = realFace(post, format);
  const written = format === 'course' || format === 'article';
  return {
    id: post.id,
    label: `${post.handle}’s ${post.kind}`,
    platform: post.where,
    platformX: marked?.x ?? 3,
    creator: post.handle,
    ...(marked ? { mark: marked.mark } : {}),
    media: face.media,
    ...(face.look ? { look: face.look } : {}),
    ...(written && post.article?.from ? { read: { article: post.article, url: post.url, by: post.handle, cover: post.still } }
      : format === 'podcast' ? {}
      : written || format === 'club' || format === 'message' || format === 'x' ? { stage: () => realStageItem(post, format) }
      : post.url ? { play: postPlay(post.url, { caption: post.caption ?? null, description: post.description ?? null }) } : {}),
    ...(post.url ? { href: post.url } : {}),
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
    media: <WrittenFace post={SAMPLE_WRITTEN.course} />,
  },
  {
    id: 'podcast',
    label: 'Financial Audit podcast',
    platform: 'Podcast',
    platformX: 3,
    creator: 'Financial Audit',
    // The episode as a CD that plays (2026-12-01, the owner's mockup rounds).
    media: <DiscCard episode={SAMPLE_EPISODE} label={SAMPLE_EPISODE.title} />,
  },
  {
    id: 'blogpost',
    label: 'What You Need to Know About the Fed article',
    platform: 'Blogpost',
    platformX: 3,
    creator: '@Ksenia',
    outlined: true,
    media: <WrittenFace post={SAMPLE_WRITTEN.article} />,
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

/** Which of Live Posts' sample cards each of Active posts' sample posts is. */
const LIVE_CARD_OF: Partial<Record<string, string>> = { wallet: 'wallet', consulting: 'consulting', discord: 'discord', club: 'club', blog: 'youtube', course: 'course', article: 'blogpost', podcast: 'podcast' };
const lookOf = (post: Pick<LivePost, 'id' | 'outlined' | 'look'>) => post.look ?? `${post.outlined ? 'home-live__media--outlined' : ''}${post.id === 'discord' ? ' home-live__media--discord' : ''}`.trim();

/** One of the sample's posts as its Live Posts card draws it, to show it big (the post viewer, 2026-12-01). */
export function sampleFace(id: string): { face: ReactNode; look: string } | null {
  const card = LIVE_POSTS.find(post => post.id === LIVE_CARD_OF[id]);
  return card ? { face: card.media, look: lookOf(card) } : null;
}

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

/** A post's card in Live Posts without its figures: what it is drawn with, and what pressing it does. */
function LiveMedia({ post }: { post: LivePost }) {
  return <div className={`home-live__media${lookOf(post) ? ` ${lookOf(post)}` : ''}`}>
    {post.read
      ? <PostArticleButton {...post.read} label={post.label} className="home-live__playable">{post.media}</PostArticleButton>
      : post.stage ? <StageOpener item={post.stage} label={post.label} className="home-live__playable">{post.media}</StageOpener>
      : post.play ? <PostPlayer play={post.play} label={post.label} className="home-live__playable">{post.media}</PostPlayer> : post.media}
  </div>;
}

/** A real post's card as Live Posts draws it, and as it answers being pressed, for a look at it off the page (Admin's). */
export function RealLiveMedia({ post }: { post: RealPost }) {
  return <LiveMedia post={realLivePost(post, 0)} />;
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
    <LiveMedia post={post} />
    {statColumns(range, figuresOf(post), day).map(stat => <div key={stat.word} className="home-live__stat" style={{ '--c': stat.center } as CSSProperties}>
      <Copy base={606.5} size={24.6} center className="home-live__value">{stat.value}</Copy>
      <Copy base={636.5} size={21.9} weight={500} center className="home-live__word">{stat.word}</Copy>
    </div>)}
    <div className="home-live__foot">
      {post.mark}
      <Copy x={post.platformX} base={708.5} size={22.1}>{post.platform}</Copy>
      <PostLink url={post.href ?? post.play?.url ?? post.read?.url} label={post.label} className="home-live__icon" style={iconBox(298, 684.2, 30.5, 30.5)} />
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
