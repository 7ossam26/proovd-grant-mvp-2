/**
 * A post on X on a Founder's dashboard (2026-12-02, the owner: "this is not the X posts format take it from the founder
 * dashboard make sure it works also a link with a quote tweet should also get the quote tweet in it", then "make x
 * posts dark mode and make them have like the X ui").
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { SAMPLE_X_THREAD, formatOf, type RealPost, type XPostView } from './founder-home-data.js';
import { XFace, XTile, xCount, xPostOf } from './FounderHomeX.js';

afterEach(cleanup);

const QUOTED: XPostView = {
  author: { name: 'Riley Brown', handle: 'rileybrown', photo: 'https://pbs.twimg.com/profile_images/riley.jpg', verified: true },
  text: 'Mo sent me this video last night to watch... via @zulali https://example.com/a-very-long-address/that-runs-on',
  media: [],
  postedAt: '2026-12-01T18:17:42.000Z',
  url: 'https://x.com/rileybrown/status/900',
  quote: {
    author: { name: 'Muhammad', handle: 'zulali', photo: 'https://pbs.twimg.com/profile_images/muhammad.jpg', verified: true },
    text: 'Claude took over my 1994 Jeep.',
    media: [{ type: 'video', url: 'https://video.twimg.com/jeep.mp4', poster: 'https://pbs.twimg.com/amplify_video_thumb/jeep.jpg' }],
    postedAt: '2026-12-01T18:13:36.000Z',
    url: 'https://x.com/zulali/status/899',
  },
  stats: { replies: 14, reposts: 12, likes: 421, bookmarks: 337, views: 40676 },
};

const post = (over: Partial<RealPost> = {}): RealPost => ({
  id: 'p-1', place: 0, handle: '@rileybrown', still: null, where: 'X', kind: 'Post', video: false, mark: null, channel: 'social',
  url: 'https://x.com/rileybrown/status/900?s=20', photo: 'https://example.com/riley-on-file.jpg', ...over,
});

describe('a post on X on the dashboard', () => {
  it('is drawn as an X post, never as writing, even where its page was once read as an article', () => {
    expect(formatOf(post())).toBe('x');
    expect(formatOf(post({ url: 'https://twitter.com/rileybrown/status/900', article: { title: 'Riley Brown (@rileybrown) on X', site: 'X (formerly Twitter)', publishedAt: null, minutes: 1, from: '' } }))).toBe('x');
    expect(formatOf(post({ url: 'https://example.com/blog', where: 'Newsletter', channel: 'blogs' }))).toBe('article');
  });

  it('is X’s own post: who with X’s mark, its words with links in blue, the quoted post in its frame, and X’s row', () => {
    const { container } = render(<XFace x={QUOTED} />);
    const top = container.querySelector('.home-x__top') as HTMLElement;
    expect(top.querySelector('.home-x__head')?.textContent).toBe('Riley Brown@rileybrown · Follow');
    expect(within(top).getByRole('img', { name: 'Verified account' })).toBeTruthy();
    expect(within(top).getByRole('img', { name: 'X' })).toBeTruthy();
    // Mentions and links in X's blue, a link shortened as X shortens one.
    expect(Array.from(container.querySelectorAll('.home-x > .home-x__text .home-x__link'), link => link.textContent)).toEqual(['@zulali', 'example.com/a-very-long-a…']);
    const quote = container.querySelector('.home-x__quote') as HTMLElement;
    expect(quote.querySelector('.home-x__head')?.textContent).toMatch(/^Muhammad@zulali · Dec 1$/);
    expect(within(quote).getByText('Claude took over my 1994 Jeep.')).toBeTruthy();
    // On the card, its video is its still with the play mark; opened big, it plays.
    expect(quote.querySelector('img[src="https://pbs.twimg.com/amplify_video_thumb/jeep.jpg"]')).toBeTruthy();
    expect(quote.querySelector('video')).toBeNull();
    // When it went out and how many saw it, then its replies, reposts, likes and bookmarks.
    expect(container.querySelector('.home-x__time')?.textContent).toMatch(/· Dec 1, 2026 · 40\.6K Views$/);
    expect(Array.from(container.querySelectorAll('.home-x__action'), action => action.textContent)).toEqual(['Replies 14', 'Reposts 12', 'Likes 421', 'Bookmarks 337', '']);
    cleanup();
    const opened = render(<XFace x={QUOTED} playing />);
    expect(opened.container.querySelector('.home-x__quote video')?.getAttribute('src')).toBe('https://video.twimg.com/jeep.mp4');
  });

  it('puts the quoted post under its words in Active posts, with its counts and the quote’s picture at the right', () => {
    const { container } = render(<XTile x={QUOTED} />);
    expect(container.querySelector('.home-x__column .home-x__quote')?.textContent).toContain('Claude took over my 1994 Jeep.');
    expect(Array.from(container.querySelectorAll('.home-x__action'), action => action.textContent)).toEqual(['Replies 14', 'Reposts 12', 'Likes 421', 'Views 40.6K']);
    expect(container.querySelector('.home-x__side img')?.getAttribute('src')).toBe('https://pbs.twimg.com/amplify_video_thumb/jeep.jpg');
  });

  it('until X has handed the post over, says who posted it with their picture on file', () => {
    const { container } = render(<XFace x={xPostOf(post({ caption: 'Watch this' }))} />);
    expect(container.querySelector('.home-x__head')?.textContent).toBe('@rileybrown@rileybrown · Follow');
    expect(container.querySelector('.home-x__face')?.getAttribute('src')).toBe('https://example.com/riley-on-file.jpg');
    expect(screen.getByText('Watch this')).toBeTruthy();
    // No counts yet: X's row is its icons alone.
    expect(Array.from(container.querySelectorAll('.home-x__count'))).toEqual([]);
  });

  it('draws the sample’s thread the same way, and counts as X does', () => {
    const { container } = render(<XTile x={SAMPLE_X_THREAD} />);
    expect(container.querySelector('.home-x__head')?.textContent).toBe('Ksenia Moskalenko@kseniam0s · Follow');
    expect(screen.getByText('One tool helped me stick to my budget this month, so I deleted all other finance apps')).toBeTruthy();
    expect([421, 1000, 1840, 40676, 146109, 1_250_000, 12_400_000].map(xCount)).toEqual(['421', '1,000', '1,840', '40.6K', '146K', '1.2M', '12.4M']);
  });
});
