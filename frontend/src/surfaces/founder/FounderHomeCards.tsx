/**
 * The card each kind of real post is drawn as (2026-12-01). The owner found that a post an affiliate handed in from
 * their dashboard came out "in new formats": a club's picture as a bare tall frame, a course's file as a plain one.
 * They asked: "make sure clubs is clubs and course is course etc". So a real post is drawn as the sample's card for
 * the kind of affiliate who made it (`formatOf`), here once, for Live Posts, Active posts, the post viewer and the
 * Admin's look at it before it is accepted.
 *
 * The marks and the play triangle the sample's cards use live here too, so both this file and Live Posts can draw
 * them without importing each other.
 */
import type { CSSProperties, ReactNode, SVGProps } from 'react';
import { directPostType, readVideoAddress } from '@proovd/shared';
import { postDate } from '../../components/PostReader.js';
import type { PostAbout } from '../../components/PostContent.js';
import { initialPicture } from '../../lib/initialPicture.js';
import { cropStyle } from '../../components/ShowcaseThumbnail.js';
import type { ThumbnailCrop } from '@proovd/shared';
import { siteOf, stillLook, type DiscEpisode, type PostFormat, type RealPost, type WrittenPost } from './founder-home-data.js';
import { WrittenTile } from './FounderHomeWritten.js';
import { DiscTile } from './FounderHomeDisc.js';
import { XTile, xPostOf } from './FounderHomeX.js';

/** The play mark on a video’s still. The Founder’s matches page draws an affiliate’s videos with the same one. */
export function PlayTriangle() {
  return <svg className="home-live__play" viewBox="0 0 70 78" aria-hidden="true"><path d="M0 9C0 2 7.5-2 13.5 1.5L65.5 31.5C71.5 35 71.5 43 65.5 46.5L13.5 76.5C7.5 80 0 76 0 69Z" /></svg>;
}

export function DiscordMark(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...props}><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" /></svg>;
}

/** The design's Discord logo is a little wider than the brand file. */
export const DISCORD_FIT = { viewBox: '0 2.85 24 18.3', preserveAspectRatio: 'none' };

/**
 * A message's mark where it did not go out on Discord (a group chat, a Slack, a file of one): a speech bubble in the
 * place and the white of Discord's logo, so a community's card says what it is without naming the wrong app.
 */
function MessageMark(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="2.5 2.2 19 18.6" aria-hidden="true" {...props}><path d="M5.7 3h12.6A2.7 2.7 0 0 1 21 5.7v8.6a2.7 2.7 0 0 1-2.7 2.7h-7.1l-4.4 3.5c-.6.5-1.5 0-1.5-.7V17h-.3A2.7 2.7 0 0 1 3 14.3V5.7A2.7 2.7 0 0 1 5.7 3Z" /></svg>;
}

/** The platform's own player for a video, started. The Founder's matches page plays an affiliate's videos with the same. */
export function playerAddress(embed: string, platform: string): string {
  if (platform === 'youtube') return `${embed}?autoplay=1&rel=0&playsinline=1`;
  if (platform === 'tiktok') return `${embed}?autoplay=1&rel=0`;
  return embed;
}

/** A post handed in as a video file: it is drawn from the file itself, as a picture is. */
export const videoFileOf = (post: Pick<RealPost, 'url'>): string | null => (directPostType(post.url)?.startsWith('video/') ? post.url : null);

/**
 * The communities a message's card knows by its address (2026-12-03, the owner: "make sure the algorithm can recognize
 * if its reddit or facebook or twitch or kick and use their logos and their colors"): each is drawn in its own logo on
 * its own colour. Any other is drawn on black with its own icon (`siteIcon`), or a speech bubble where none is kept.
 * The backend keeps icons for the same five as not needing one (`affiliates/post-icons-kept.ts`).
 */
export type CommunityKind = 'discord' | 'reddit' | 'facebook' | 'twitch' | 'kick';
const COMMUNITY_SITES: readonly (readonly [CommunityKind, RegExp])[] = [
  ['discord', /(^|\.)(discord\.(com|gg)|discordapp\.com)$/],
  ['reddit', /(^|\.)(reddit\.com|redd\.it)$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|fb\.gg)$/],
  ['twitch', /(^|\.)twitch\.tv$/],
  ['kick', /(^|\.)kick\.com$/],
];
/** How each is named under its card. */
export const COMMUNITY_NAMES: Record<CommunityKind, string> = { discord: 'Discord', reddit: 'Reddit', facebook: 'Facebook', twitch: 'Twitch', kick: 'Kick' };

/** Which community a link is, of the five a card knows; null for any other. */
export function communityOf(url: string): CommunityKind | null {
  const site = siteOf(url).toLowerCase().replace(/^www\./, '');
  return COMMUNITY_SITES.find(([, pattern]) => pattern.test(site))?.[0] ?? null;
}
export const isDiscord = (url: string): boolean => communityOf(url) === 'discord';
/** The class a message's card wears for its community's colour: one of the five, or `other` (black). */
export const communityLook = (post: Pick<RealPost, 'url'>): string => `community-${communityOf(post.url) ?? 'other'}`;
const logoFile = (kind: CommunityKind): CSSProperties => ({ '--mark': `url(/assets/community/${kind}.svg)` }) as CSSProperties;

/** The community's mark at the top of Live Posts' card. */
function FaceMark({ post }: { post: RealPost }) {
  const kind = communityOf(post.url);
  if (kind === 'discord') return <DiscordMark className="home-live__discord-logo" {...DISCORD_FIT} />;
  if (kind) return <span className="home-live__discord-logo home-live__community-logo" style={logoFile(kind)} aria-hidden="true" />;
  if (post.siteIcon) return <img className="home-live__discord-logo home-live__community-icon" src={post.siteIcon} alt="" />;
  return <MessageMark className="home-live__discord-logo" />;
}

/** The community's mark at the right of Active posts' band. */
function BandMark({ post }: { post: RealPost }) {
  const kind = communityOf(post.url);
  if (kind === 'discord') return <DiscordMark />;
  if (kind) return <span className="home-post__community-logo" style={logoFile(kind)} aria-hidden="true" />;
  if (post.siteIcon) return <img className="home-post__community-icon" src={post.siteIcon} alt="" />;
  return <MessageMark />;
}

/**
 * How a post's picture sits in a frame that cuts it: by its framing where its affiliate or Admin set one (2026-12-01),
 * else where Admin slid it across (`stillLook`).
 */
export const pictureStyle = (picture: string, crop: ThumbnailCrop | null | undefined, x?: number | null): CSSProperties | undefined =>
  (crop ? cropStyle(crop) : stillLook(x, picture));

/** What a card calls a post with nothing else to go by: "@aiclubpenn’s course". */
const fallbackTitle = (post: RealPost) => `${post.handle}’s ${post.kind.toLowerCase()}`;

/**
 * A real post that is writing, as the owner's frames draw one (2026-12-01): where it is from, its title, when it went
 * up, and its own picture (its page's, read when Admin accepted it, or the file it was handed in as), or the
 * typewriter where there is none. A course or blog post handed in as a file takes its title from its caption.
 */
export function writtenOf(post: RealPost): WrittenPost {
  return {
    from: post.article?.site ?? post.handle,
    title: post.article?.title || post.caption?.trim() || siteOf(post.url) || fallbackTitle(post),
    date: postDate(post.article?.publishedAt) ?? postDate(post.at),
    picture: post.still,
    crop: post.stillCrop ?? null,
    tileCrop: post.stillCropTile ?? null,
  };
}

/**
 * A real podcast episode as a CD (2026-12-02, the owner: "grab them automatically from spotify and make sure has the min
 * time"): its title, its show and how long it runs as Spotify and Apple say them, its art on the disc, and its whole
 * sound for the card to play. Until it is read, what its affiliate wrote, or whose episode it is.
 */
export function episodeOf(post: RealPost): DiscEpisode {
  const episode = post.episode ?? null;
  return {
    art: post.still ?? episode?.art ?? null,
    title: episode?.title || post.caption?.trim() || post.article?.title || `${post.handle}’s episode`,
    by: episode?.show || post.handle,
    seconds: episode?.seconds ?? null,
    audio: episode?.audio ?? null,
    // The sample's ground is known already; a real episode's is read from its art.
    ...(episode?.light !== undefined && episode.tint ? { light: episode.light, tint: episode.tint } : {}),
  };
}

/** A community's message, in its own words: the caption they wrote, or their description where they wrote no caption. */
const quoteOf = (post: RealPost): string | null => post.caption?.trim() || post.description?.trim() || null;

/**
 * What a post's affiliate wrote about it that its card does not already say, to stand beside it when it is opened
 * (2026-12-01, the owner: "add descriptions upper right next to the opened post"). A club's caption is its card's
 * title and a community's is its message, so beside those it is the description alone.
 */
export function aboutOf(post: RealPost, format: PostFormat): PostAbout | null {
  const caption = post.caption?.trim() || null;
  const description = post.description?.trim() || null;
  const captionOnCard = format === 'club' || format === 'message' || format === 'podcast'
    || ((format === 'course' || format === 'article') && !post.article?.title);
  const descriptionOnCard = format === 'message' && !caption;
  const about = { caption: captionOnCard ? null : caption, description: descriptionOnCard ? null : description };
  return about.caption || about.description ? about : null;
}

/* ── A student club's post ───────────────────────────────────────────────── */

/**
 * A club's post as Live Posts draws the sample's NYU Finance Club: its picture filling the card, the shade from the
 * top, and its title in large white type over it. A video handed in is its first frame with the play mark, and plays
 * with its own controls when it is opened (`playing`). With no picture, the title sits in ink on the plain frame.
 */
export function ClubFace({ title, picture, pictureX, crop, video, playing = false }: {
  title: string | null;
  picture: string | null;
  pictureX?: number | null | undefined;
  crop?: ThumbnailCrop | null | undefined;
  video?: string | null | undefined;
  playing?: boolean;
}) {
  const plain = !picture && !video;
  return <>
    {video
      ? <video className="home-live__crop home-live__crop--cover" src={playing ? video : `${video}#t=0.1`} muted={!playing} playsInline preload="metadata" controls={playing} autoPlay={playing} />
      : picture
        ? <img className="home-live__crop home-live__crop--cover" src={picture} alt="" style={pictureStyle(picture, crop, pictureX)} />
        : <span className="home-live__blank" />}
    {title && !plain ? <span className="home-live__shade" /> : null}
    {title ? <span className={`home-live__club-title${plain ? '' : ' home-live__on-photo'}`}>{title}</span> : null}
    {video && !playing ? <PlayTriangle /> : null}
  </>;
}

/** The same post as Active posts' wide club card: the picture across it, the shade, the title at its top left. */
export function ClubTile({ title, picture, crop, video }: { title: string | null; picture: string | null; crop?: ThumbnailCrop | null | undefined; video?: string | null | undefined }) {
  const plain = !picture && !video;
  return <>
    {video ? <video src={`${video}#t=0.1`} muted playsInline preload="metadata" /> : picture ? <img src={picture} alt="" style={crop ? cropStyle(crop) : undefined} /> : <span className="home-post__blank" />}
    {title && !plain ? <span className="home-post__shade" /> : null}
    {title ? <span className={`home-post__title home-post__title--flow${plain ? ' is-plain' : ''}`}>{title}</span> : null}
    {video ? <PlayTriangle /> : null}
  </>;
}

/* ── A community's message ───────────────────────────────────────────────── */

/**
 * A community's post as Live Posts draws the sample's Discord announcement: the app's mark on its colour, then the
 * message on a white panel beside the sender's picture. Discord, Reddit, Facebook, Twitch and Kick each in their own
 * logo and colour; any other on black with its own icon, or a speech bubble where none is kept (2026-12-03). With no
 * words, the picture they handed in fills the panel.
 */
export function MessageFace({ post }: { post: RealPost }) {
  const quote = quoteOf(post);
  const video = post.chosenVideo ?? null;
  // A picture or video chosen from a community's page (2026-12-02, the owner: "make you choose a pic or video on the
  // page and put captions on them or videos no caption"): a video's still with the play mark; a picture under its
  // caption, beside who sent it.
  if (video || (post.still && quote)) {
    return <>
      <FaceMark post={post} />
      <span className="home-live__discord-panel" />
      {video
        ? <>
            {video.poster || post.still ? <img className="home-live__message-picture" src={post.still ?? video.poster!} alt="" /> : <span className="home-live__message-picture home-live__message-dark" />}
            <PlayTriangle />
          </>
        : <>
            <span className="home-live__message-head">
              <img src={post.photo || initialPicture(post.handle)} alt="" />
              <span>{quote}</span>
            </span>
            <span className="home-live__message-under"><img src={post.still!} alt="" style={post.stillCrop ? cropStyle(post.stillCrop) : undefined} /></span>
          </>}
    </>;
  }
  return <>
    <FaceMark post={post} />
    <span className="home-live__discord-panel" />
    {quote || !post.still
      ? <>
          <img className="home-live__discord-avatar" src={post.photo || initialPicture(post.handle)} alt="" />
          <span className="home-live__message">{`“${quote ?? fallbackTitle(post)}”`}</span>
        </>
      // Framed as Admin framed it for Live Posts, zoom and all (2026-12-04: its zoom was dropped here).
      : <img className="home-live__message-picture" src={post.still} alt="" style={post.stillCrop ? cropStyle(post.stillCrop) : undefined} />}
  </>;
}

/** The same message as Active posts' card: the sender and the mark across its top, the message fading under them. */
export function MessageTile({ post }: { post: RealPost }) {
  const quote = quoteOf(post);
  const video = post.chosenVideo ?? null;
  const picture = post.still ?? video?.poster ?? null;
  // A picture or video chosen from its page (2026-12-02): the picture under the band with its caption along its foot,
  // or the video's still with the play mark.
  if (video || (picture && quote)) {
    return <>
      <span className="home-post__band">
        <img src={post.photo || initialPicture(post.handle)} alt="" />
        <BandMark post={post} />
      </span>
      {picture ? <img className="home-post__message-picture" src={picture} alt="" style={!video && post.stillCropTile ? cropStyle(post.stillCropTile) : undefined} /> : <span className="home-post__message-picture home-live__message-dark" />}
      {video ? <PlayTriangle /> : <span className="home-post__message-caption">{quote}</span>}
    </>;
  }
  return <>
    <span className="home-post__band">
      <img src={post.photo || initialPicture(post.handle)} alt="" />
      <BandMark post={post} />
    </span>
    {quote || !post.still
      ? <span className="home-post__quote">{`“${quote ?? fallbackTitle(post)}”`}</span>
      // Framed as Admin framed it for Active posts (2026-12-04: it was drawn unframed here).
      : <img className="home-post__message-picture" src={post.still} alt="" style={post.stillCropTile ? cropStyle(post.stillCropTile) : undefined} />}
  </>;
}

/* ── Active posts ────────────────────────────────────────────────────────── */

export type TileShape = 'tall' | 'wide' | 'full';

/**
 * A real post as Active posts draws it: the sample's card for its kind (`formatOf`), its shape in the list and how
 * many letters of its maker's name fit the label under it once it is selected.
 */
export function realTileParts(post: RealPost, format: PostFormat): { shape: TileShape; look: string; room: number; content: ReactNode } {
  // Active posts' own framing (2026-12-02): its frames are not Live Posts' shape, so Live Posts' framing is not used here.
  const still = post.still ? <img src={post.still} alt="" style={pictureStyle(post.still, post.stillCropTile, post.stillX)} /> : <span className="home-post__blank">{siteOf(post.url)}</span>;
  switch (format) {
    case 'club': return { shape: 'full', look: 'home-post--club', room: 14, content: <ClubTile title={post.caption?.trim() || null} picture={post.still} crop={post.stillCropTile} video={videoFileOf(post)} /> };
    case 'message': return { shape: 'full', look: `home-post--discord home-post--${communityLook(post)}`, room: 14, content: <MessageTile post={post} /> };
    case 'course': return { shape: 'full', look: 'home-post--written is-course', room: 14, content: <WrittenTile post={writtenOf(post)} course /> };
    case 'article': return { shape: 'full', look: 'home-post--written', room: 14, content: <WrittenTile post={writtenOf(post)} /> };
    case 'podcast': return { shape: 'full', look: 'home-post--disc', room: 14, content: <DiscTile episode={episodeOf(post)} /> };
    // A post on X as X draws it, dark (2026-12-02).
    case 'x': return { shape: 'full', look: 'home-post--x', room: 14, content: <XTile x={xPostOf(post)} /> };
    case 'wide-video': return { shape: 'wide', look: 'home-post--real', room: 14, content: <>{still}<PlayTriangle /></> };
    default: return { shape: 'tall', look: 'home-post--real', room: 7, content: <>{still}{post.video ? <PlayTriangle /> : null}</> };
  }
}
