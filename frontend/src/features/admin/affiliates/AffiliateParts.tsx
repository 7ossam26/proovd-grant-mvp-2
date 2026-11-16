/**
 * Two small pieces the Affiliates tab and the Founder's affiliates block both
 * draw (2026-11-16): an affiliate's face, and the posts they handed in.
 */

import { relativeTime } from '../founders/format.js';
import type { MatchPost, MatchState } from './api.js';

/**
 * Their profile picture, or their initial on a tile when there is none. Beside
 * a name it says nothing of its own; given a `label`, it is the picture itself.
 */
export function AffiliateFace({ photo, name, size = 'small', label }: {
  photo: string | null;
  name: string;
  size?: 'small' | 'large';
  label?: string;
}) {
  const initial = (name.replace(/^@/, '').trim()[0] ?? '?').toUpperCase();
  const said = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <span className={`affiliate-face affiliate-face--${size}`} {...said}>
      {photo ? <img src={photo} alt="" /> : <b>{initial}</b>}
    </span>
  );
}

/** Where Proovd's check of a post stands (§17), in words. */
const POST_STATUS: Record<string, string> = {
  submitted: 'Not checked yet',
  passed: 'Checked',
  correction_needed: 'Needs a correction',
  rejected: 'Rejected',
};

const CHANNEL: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };

/** `TikTok post`, or the site it is on when the affiliate did not say. */
export function postName(post: Pick<MatchPost, 'url' | 'channel'>): string {
  const said = post.channel ? CHANNEL[post.channel] : undefined;
  if (said) return `${said} post`;
  try {
    const host = new URL(post.url).hostname.replace(/^www\./, '');
    const known = host.includes('tiktok') ? 'TikTok' : host.includes('instagram') ? 'Instagram' : host.includes('youtu') ? 'YouTube' : host;
    return `${known} post`;
  } catch {
    return 'Post';
  }
}

/**
 * Every post an affiliate handed in for one Founder, newest first, each opening
 * where it went up, with where Proovd's check of it stands.
 */
export function MatchPosts({ posts, who, state }: { posts: readonly MatchPost[]; who: string; state: MatchState }) {
  return (
    <div className="match-posts">
      <h4>Posts</h4>
      {posts.length === 0 ? (
        <p>
          {state === 'matched'
            ? `${who} has not handed in a post yet.`
            : `${who} hands in posts here once both sides have accepted.`}
        </p>
      ) : (
        <ul aria-label={`${who}’s posts`}>
          {posts.map((post) => (
            <li key={post.id}>
              <a href={post.url} target="_blank" rel="noreferrer">
                {postName(post)}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <small>Handed in {relativeTime(post.submittedAt)}</small>
              <small data-status={post.status}>{POST_STATUS[post.status] ?? post.status}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
