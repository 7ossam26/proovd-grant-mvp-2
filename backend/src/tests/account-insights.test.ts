import { expect, it } from 'vitest';
import { accountDataset, socialAccount, tikTokInsights } from '../affiliates/account-insights.js';

it('counts original X posts, includes replies as engagement and preserves unknown views', () => {
  const account = socialAccount('https://twitter.com/Maya/?lang=en')!;
  expect(account.url).toBe('https://x.com/maya');
  const data = accountDataset(account);
  const base = { record_type: 'tweet', author: { userName: 'Maya', id: '12', statusesCount: 3 }, status: 'ok', isRetweet: false };
  data.row({ ...base, id: '11', viewCount: 1000, likeCount: 12, replyCount: 8 });
  data.row({ ...base, id: '11', viewCount: 1000, likeCount: 12, replyCount: 8 });
  data.row({ ...base, id: '12', viewCount: null, likeCount: 5, replyCount: 2 });
  data.row({ ...base, id: '13', isRetweet: true, viewCount: 900, likeCount: 80, replyCount: 3 });
  data.row({ ...base, record_type: 'target', verdict: 'COMPLETE' });
  expect(data.finish()).toEqual({ accountId: '12', posts: 2, complete: true, views: 1000, viewsPosts: 1, likes: 17,
    likesPosts: 2, engagementViews: 1000, engagementPosts: 1, interactions: 20 });
  expect(socialAccount('https://x.com/Maya/status/12')).toBeNull();
  expect(socialAccount('https://x.com.example.org/Maya')).toBeNull();
});

it('includes Instagram photo likes, excludes hidden likes and missing views from the rate', () => {
  const data = accountDataset(socialAccount('instagram.com/maya/reels/')!);
  const base = { type: 'post', ownerUsername: 'Maya', ownerId: '72', likeCount: 100, commentCount: 4 };
  data.row({ ...base, id: 'a', url: 'https://www.instagram.com/p/Ph0to/', viewCount: null });
  data.row({ ...base, id: 'b', url: 'https://www.instagram.com/reel/Reel2/', playCount: 250, likeCount: 0 });
  data.row({ ...base, id: 'c', url: 'https://www.instagram.com/reel/Reel3/', viewCount: 320, likeCountHidden: true });
  data.row({ type: 'coverage', username: 'maya', complete: true, reachedEndOfGrid: false, postsDelivered: 3, unreadable: 0 });
  expect(data.finish()).toMatchObject({ posts: 3, complete: false, likes: 100, likesPosts: 2, views: 570, viewsPosts: 2,
    interactions: 4, engagementPosts: 1, engagementViews: 250, instagramPostViews: { Ph0to: null, Reel2: 250, Reel3: 320 } });
  expect(data.finish(false)).not.toHaveProperty('instagramPostViews');
});

it('keeps channel-wide YouTube views independent of engagement on eligible videos', () => {
  const data = accountDataset(socialAccount('youtube.com/@Maya/videos')!);
  const base = { sourceUrl: 'https://www.youtube.com/@Maya', channelHandle: '@Maya', channelId: '123' };
  data.row({ ...base, dataType: 'channel', handle: '@Maya', id: '123', videoCount: 3, viewCount: 500000 });
  data.row({ ...base, dataType: 'video', id: 'v1', viewCount: 1000, likeCount: 79, commentCount: 21 });
  data.row({ ...base, dataType: 'video', id: 'v2', viewCount: 2000, likeCount: 80, commentCount: null });
  data.row({ ...base, dataType: 'video', id: 'v3', channelHandle: '@another', viewCount: 2000, likeCount: 1000, commentCount: 15 });
  expect(data.finish()).toMatchObject({ accountViews: 500000, posts: 2, complete: false, likes: 159, views: 3000,
    engagementPosts: 1, interactions: 100, engagementViews: 1000 });
});

it('counts TikTok history beyond the picker and keeps measured zero separate from missing', () => {
  const grid = { platform: 'tiktok', handle: 'maya', accountId: '72', posts: [], inventoryComplete: true,
    postInteractions: { '12345678': [4, 2], '12345679': [0, null] }, exactPostViews: { '12345678': 80, '12345679': 5 } };
  expect(tikTokInsights('other', grid)).toBeNull();
  expect(tikTokInsights('maya', grid)).toMatchObject({ complete: true, posts: 2, likesPosts: 2, likes: 4, views: 85,
    interactions: 6, engagementViews: 80, engagementPosts: 1 });
});
