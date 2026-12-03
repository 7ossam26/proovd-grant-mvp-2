import { useState, type CSSProperties, type ReactNode } from 'react';
import { PostArticleButton, PostLink, PostPlayer, postPlay } from './FounderHomeLivePosts.js';
import { formatTick, stillLook, type LeaderboardCreator, type RealArticle } from './founder-home-data.js';

/*
 * The Posts tab: the creator's posts, three to a row, each with its figures
 * and where it went out. The design draws Charles's six TikToks; other
 * creators show as many posts as they have live, with their own picture.
 */

/** One of a real campaign's creator's accepted posts, as their Posts tab needs it. `stillX` is where Proovd slid its picture to (`stillLook`). */
export interface OwnPost { still: string | null; stillX?: number | null; url: string; article?: RealArticle | null; caption?: string | null; description?: string | null }

export interface CreatorPost {
  id: string;
  /** Its picture; null for a real post with no still to show, which has a plain frame. */
  image: string | null;
  /** How far across a real post's picture its frame looks, where Proovd set that; absent is the centre. */
  imageX?: number;
  /** A real post's own address: it plays where it is drawn, or opens where it was posted. */
  url?: string;
  /** A real post that is writing (a blog post) opens to be read instead. */
  article?: RealArticle;
  /** What its affiliate wrote about it (2026-11-30), shown above it when it is opened. */
  about?: { caption: string | null; description: string | null };
  /** A video gets the play mark over its picture. */
  video: boolean;
  views: number;
  clicks: number;
  /** Percent, as the design writes it. */
  ctr: number;
}

const ART = '/assets/founder-home';
/** The top creator's posts as the design draws them: the demo's own stills (2026-12-03, the owner: no old pictures). */
const DRAWN_STILLS = ['demo-post-wallet', 'demo-post-consulting', 'demo-post-youtube', 'demo-post-club', 'creator-elana', 'creator-financeblog'] as const;
const DRAWN_POSTS: readonly CreatorPost[] = DRAWN_STILLS.map((still, index) => ({
  id: `post-${index + 1}`,
  image: `${ART}/${still}.webp`,
  video: true,
  views: 260_000,
  clicks: 21_000,
  ctr: 18,
}));

/** Whether these are the posts the design draws: Charles's own, and not a Founder's affiliate's in his place. */
const isDrawn = (creator: LeaderboardCreator) => creator.id === 'charles' && !creator.own;

/**
 * Charles's posts are the design's; anyone else's split their leaderboard figures evenly. A real campaign's
 * creator has their own accepted posts (`own`: each one's own picture, null where it has none, and its address),
 * never their profile picture in a post's place (the owner, 2026-11-20).
 */
export function creatorPosts(creator: LeaderboardCreator, postsLive: number, video: boolean, own?: readonly OwnPost[]): readonly CreatorPost[] {
  if (isDrawn(creator)) return DRAWN_POSTS;
  const stills = own?.map(post => post.still);
  return Array.from({ length: stills?.length ?? postsLive }, (_, index) => ({
    id: `post-${index + 1}`,
    image: stills ? stills[index] ?? null : creator.image,
    ...(typeof own?.[index]?.stillX === 'number' ? { imageX: own[index]!.stillX! } : {}),
    ...(own?.[index] ? { url: own[index]!.url, ...(own[index]!.article ? { article: own[index]!.article! } : {}), about: { caption: own[index]!.caption ?? null, description: own[index]!.description ?? null } } : {}),
    video,
    views: Math.round(creator.views / (stills?.length ?? postsLive)),
    clicks: Math.round(creator.clicks / (stills?.length ?? postsLive)),
    ctr: creator.ctr,
  }));
}

function TikTokMark() {
  return <svg viewBox="1.6 0 20.9 24" aria-hidden="true"><path fill="currentColor" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" /></svg>;
}

/**
 * The design's play mark: a soft-cornered triangle of frosted glass with a
 * hairline edge. The mask cuts the blur to the triangle's shape.
 */
const PLAY_PATH = 'M0 8Q0 0 6.97 3.93L116.44 65.58Q123.41 69.51 116.44 73.44L6.97 135.09Q0 139.02 0 131.02Z';

export function PlayMark() {
  return <span className="home-posts__play" aria-hidden="true">
    <span className="home-posts__glass" />
    <svg viewBox="-1 -1 125.41 141.02"><path d={PLAY_PATH} /></svg>
  </span>;
}

export function CreatorPosts({ creator, name, postsLive, platform, mark, video, own }: {
  creator: LeaderboardCreator;
  name: string;
  postsLive: number;
  /** A real campaign's creator: their own accepted posts, in order. */
  own?: readonly OwnPost[] | undefined;
  /** Where the posts went out, and its logo, for creators the design doesn't draw. */
  platform: string;
  mark: ReactNode;
  video: boolean;
}) {
  const posts = creatorPosts(creator, postsLive, video, own);
  const drawn = isDrawn(creator);
  const where = drawn ? 'TikTok' : platform;
  const [starred, setStarred] = useState<ReadonlySet<string>>(() => new Set());
  const toggleStar = (id: string) => setStarred(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  // A real campaign's creator with nothing accepted yet has no posts to show, and the tab says so.
  if (posts.length === 0) return <p className="home-posts__empty home-manage__swap">None of {name}’s posts are up yet.</p>;

  return <ul className="home-posts home-manage__swap" aria-label={`${name}’s posts`}>
    {posts.map((post, index) => {
      const label = `${where} post ${index + 1}`;
      return <li key={post.id} className="home-posts__post" style={{ '--i': index } as CSSProperties}>
        <article aria-label={label}>
          <span className={`home-posts__thumb${creator.crop && !drawn ? ' is-art' : ''}`}>
            {/* A real post plays where it is, as it does in Live Posts; one that is writing opens to be read. Its
                picture is cut to this frame from where Proovd slid it to; the reader's own cover is shown whole. */}
            {post.url && post.article
              ? <PostArticleButton article={post.article} url={post.url} by={name} cover={post.image} label={`${name}’s ${label}`} className="home-posts__playable">
                  {post.image && <img src={post.image} alt="" loading="lazy" style={stillLook(post.imageX, post.image)} />}
                </PostArticleButton>
              : post.url
              ? <PostPlayer play={postPlay(post.url, post.about)} label={`${name}’s ${label}`} className="home-posts__playable">
                  {post.image && <img src={post.image} alt="" loading="lazy" style={stillLook(post.imageX, post.image)} />}
                  {post.video && <PlayMark />}
                </PostPlayer>
              : <>
                  {post.image && <img src={post.image} alt="" loading="lazy" />}
                  {post.video && <PlayMark />}
                </>}
          </span>
          <dl className="home-posts__stats">
            <div><dt>Views</dt><dd>{formatTick(post.views)}</dd></div>
            <div><dt>Clicks</dt><dd>{formatTick(post.clicks)}</dd></div>
            <div><dt>CTR</dt><dd>{`${post.ctr}%`}</dd></div>
          </dl>
          <div className="home-posts__foot">
            <span className={`home-posts__where${drawn ? ' is-tiktok' : ''}`}>{drawn ? <TikTokMark /> : mark}{where}</span>
            <PostLink url={post.url} label={label} className="home-posts__icon" />
            <button type="button" className="home-posts__icon home-posts__icon--star" aria-pressed={starred.has(post.id)} aria-label={`Star ${label}`} onClick={() => toggleStar(post.id)}>
              <svg viewBox="1.6 1.6 20.8 20" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95z" /></svg>
            </button>
          </div>
        </article>
      </li>;
    })}
  </ul>;
}
