import { useState, type CSSProperties, type ReactNode } from 'react';
import { formatTick, type LeaderboardCreator } from './founder-home-data.js';

/*
 * The Posts tab: the creator's posts, three to a row, each with its figures
 * and where it went out. The design draws Charles's six TikToks; other
 * creators show as many posts as they have live, with their own picture.
 */

export interface CreatorPost {
  id: string;
  image: string;
  /** A video gets the play mark over its picture. */
  video: boolean;
  views: number;
  clicks: number;
  /** Percent, as the design writes it. */
  ctr: number;
}

const ART = '/assets/founder-home';
const DRAWN_POST_COUNT = 6;
const DRAWN_POSTS: readonly CreatorPost[] = Array.from({ length: DRAWN_POST_COUNT }, (_, index) => ({
  id: `post-${index + 1}`,
  image: `${ART}/charles-post-${index + 1}.webp`,
  video: true,
  views: 260_000,
  clicks: 21_000,
  ctr: 18,
}));

/** Charles's posts are the design's; anyone else's split their leaderboard figures evenly. */
export function creatorPosts(creator: LeaderboardCreator, postsLive: number, video: boolean): readonly CreatorPost[] {
  if (creator.id === 'charles') return DRAWN_POSTS;
  return Array.from({ length: postsLive }, (_, index) => ({
    id: `post-${index + 1}`,
    image: creator.image,
    video,
    views: Math.round(creator.views / postsLive),
    clicks: Math.round(creator.clicks / postsLive),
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

export function CreatorPosts({ creator, name, postsLive, platform, mark, video }: {
  creator: LeaderboardCreator;
  name: string;
  postsLive: number;
  /** Where the posts went out, and its logo, for creators the design doesn't draw. */
  platform: string;
  mark: ReactNode;
  video: boolean;
}) {
  const posts = creatorPosts(creator, postsLive, video);
  const drawn = creator.id === 'charles';
  const where = drawn ? 'TikTok' : platform;
  const [starred, setStarred] = useState<ReadonlySet<string>>(() => new Set());
  const toggleStar = (id: string) => setStarred(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return <ul className="home-posts home-manage__swap" aria-label={`${name}’s posts`}>
    {posts.map((post, index) => {
      const label = `${where} post ${index + 1}`;
      return <li key={post.id} className="home-posts__post" style={{ '--i': index } as CSSProperties}>
        <article aria-label={label}>
          <span className={`home-posts__thumb${creator.crop && !drawn ? ' is-art' : ''}`}>
            <img src={post.image} alt="" loading="lazy" />
            {post.video && <PlayMark />}
          </span>
          <dl className="home-posts__stats">
            <div><dt>Views</dt><dd>{formatTick(post.views)}</dd></div>
            <div><dt>Clicks</dt><dd>{formatTick(post.clicks)}</dd></div>
            <div><dt>CTR</dt><dd>{`${post.ctr}%`}</dd></div>
          </dl>
          <div className="home-posts__foot">
            <span className={`home-posts__where${drawn ? ' is-tiktok' : ''}`}>{drawn ? <TikTokMark /> : mark}{where}</span>
            <button type="button" className="home-posts__icon" aria-disabled="true" aria-label={`Copy link to ${label}`}>
              <svg viewBox="1.4 1.4 21.2 21.2" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
            </button>
            <button type="button" className="home-posts__icon home-posts__icon--star" aria-pressed={starred.has(post.id)} aria-label={`Star ${label}`} onClick={() => toggleStar(post.id)}>
              <svg viewBox="1.6 1.6 20.8 20" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95z" /></svg>
            </button>
          </div>
        </article>
      </li>;
    })}
  </ul>;
}
