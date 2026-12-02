/**
 * The affiliate showcase's readers (2026-11-19): what may be stored, how a
 * channel and a video are read from their addresses, and the numbers worked
 * out from a channel's videos. No database and no network: the platforms are a
 * stand-in that answers with what they really send.
 *
 * It also holds the backend's restatement of the shared shape to the shared
 * one, since the backend cannot import `@proovd/shared` at runtime.
 */

import { describe, expect, it } from 'vitest';
import * as shared from '@proovd/shared';
import * as restated from '../affiliates/showcase-shape.js';
import { publicAddresses, refusedTarget, type WebGet } from '../affiliates/public-web.js';
import { channelMetricsReader } from '../affiliates/channel-metrics.js';
import { siteIconReader } from '../affiliates/site-icon.js';
import {
  findAppleShow,
  lookupChannel,
  parseShowcase,
  readAppleLookup,
  readChannelAddress,
  readPicture,
  readSite,
  readSitePicture,
  readSpotifyEmbed,
  readStatedAudience,
  readTiktokEmbed,
  readKeptEpisode,
  readKeptXPost,
  readXPost,
  readYoutubeAudience,
  readYoutubeLifetimeViews,
  readYoutubeChannelId,
  readYoutubeFeed,
  readYoutubeProfile,
  resolveVideo,
  suggestStats,
  tiktokPostedAt,
  type PublicFetch,
} from '../affiliates/showcase.js';
import type { SpotifyAnswer, SpotifyApi, SpotifyShow } from '../affiliates/spotify-api.js';
import { keptXPost, xPostStill } from '../affiliates/x-post.js';
import { readPostArticle, readPostStill, tidyArticle } from '../live/post-stills.js';

/** A 2×2 PNG, small enough to write out. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkYPjPwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==';

const loomId = '0123456789abcdef0123456789abcdef';
it('plays Loom shares in the embed player and preserves signed native video addresses', () => {
  for (const read of [shared.readVideoAddress, restated.readVideoAddress]) {
    expect(read('https://www.loom.com/share/' + loomId + '?sid=123')?.embed).toBe('https://www.loom.com/embed/' + loomId);
    const url = 'https://media.example/lesson.mp4?signature=abc';
    expect(read(url)).toMatchObject({ url, native: true });
  }
});

const ADDRESSES = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
  'https://youtu.be/dQw4w9WgXcQ?si=tracking',
  'https://m.youtube.com/shorts/sHpEqeSByPI',
  'https://www.youtube.com/embed/dQw4w9WgXcQ',
  'https://www.youtube.com/@veritasium',
  'https://www.youtube.com/playlist?list=PL123',
  'https://www.tiktok.com/@maya/video/7137423965982592302?is_from_webapp=1',
  'https://vm.tiktok.com/ZMabcdef/',
  'https://www.tiktok.com/@maya',
  'https://www.instagram.com/reel/C8Qk1zJy0aB/?igsh=abc',
  'https://www.instagram.com/reels/C8Qk1zJy0aB/',
  'https://www.instagram.com/p/C8Qk1zJy0aB/',
  'https://www.instagram.com/maya/',
  'https://club.example.org/events/spring-fair',
  'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY?si=abc',
  'https://open.spotify.com/intl-fr/episode/7ywcdUyAXA3dNFKU4xjFeY',
  'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL',
  'https://open.spotify.com/track/7ywcdUyAXA3dNFKU4xjFeY',
  'https://podcasts.apple.com/us/podcast/financial-audits-marriage/id1691595080?i=1000802299699&uo=4',
  'https://podcasts.apple.com/gb/podcast/id1691595080?i=1000802299699',
  'https://podcasts.apple.com/us/podcast/financial-audit/id1691595080',
  'javascript:alert(1)',
  'not an address',
];

describe('the showcase shape, restated for the backend', () => {
  it('is the shared one: the same limits, labels, patterns, and the same reading of every address', () => {
    expect(restated.SHOWCASE_LIMITS).toEqual(shared.SHOWCASE_LIMITS);
    expect(restated.SOCIAL_STAT_LABELS).toEqual(shared.SOCIAL_STAT_LABELS);
    expect(restated.EMPTY_SHOWCASE).toEqual(shared.EMPTY_SHOWCASE);
    expect(restated.YOUTUBE_STILL.source).toBe(shared.YOUTUBE_STILL.source);
    expect(restated.APPLE_STILL.source).toBe(shared.APPLE_STILL.source);
    expect(restated.SPOTIFY_STILL.source).toBe(shared.SPOTIFY_STILL.source);
    expect(restated.POST_BLOCK_KINDS).toEqual(shared.POST_BLOCK_KINDS);
    expect(restated.readingMinutes([{ kind: 'paragraph', text: 'word '.repeat(700) }])).toBe(shared.readingMinutes([{ kind: 'paragraph', text: 'word '.repeat(700) }]));
    expect(restated.PICTURE_DATA_URL.source).toBe(shared.PICTURE_DATA_URL.source);
    expect(restated.youtubeStill('dQw4w9WgXcQ')).toBe(shared.youtubeStill('dQw4w9WgXcQ'));
    for (const address of ADDRESSES) expect(restated.readVideoAddress(address), address).toEqual(shared.readVideoAddress(address));
    for (const count of [0, 850, 1000, 1250, 12_500, 250_000, 1_249_810, 3_200_000_000]) expect(restated.compactCount(count)).toBe(shared.compactCount(count));
  });

  it('reads a video’s address into its plain form, its platform and its player', () => {
    const read = restated.readVideoAddress;
    expect(read('https://youtu.be/dQw4w9WgXcQ?si=tracking')).toEqual({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube', id: 'dQw4w9WgXcQ', tall: false, embed: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' });
    expect(read('https://m.youtube.com/shorts/sHpEqeSByPI')).toMatchObject({ url: 'https://www.youtube.com/shorts/sHpEqeSByPI', tall: true });
    expect(read('https://www.tiktok.com/@maya/video/7137423965982592302?is_from_webapp=1')).toEqual({ url: 'https://www.tiktok.com/@maya/video/7137423965982592302', platform: 'tiktok', id: '7137423965982592302', tall: true, embed: 'https://www.tiktok.com/player/v1/7137423965982592302' });
    expect(read('https://www.instagram.com/reels/C8Qk1zJy0aB/?igsh=abc')).toEqual({ url: 'https://www.instagram.com/reel/C8Qk1zJy0aB/', platform: 'instagram', id: 'C8Qk1zJy0aB', tall: true, embed: 'https://www.instagram.com/reel/C8Qk1zJy0aB/embed' });
    // A podcast episode is heard in Spotify's own player, wherever its link was copied from.
    expect(read('https://open.spotify.com/intl-fr/episode/7ywcdUyAXA3dNFKU4xjFeY?si=abc')).toEqual({ url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify', id: '7ywcdUyAXA3dNFKU4xjFeY', tall: false, embed: 'https://open.spotify.com/embed/episode/7ywcdUyAXA3dNFKU4xjFeY' });
    // An episode on Apple Podcasts is heard in Apple's own player; its show alone is a channel, not an episode.
    expect(read('https://podcasts.apple.com/us/podcast/financial-audits-marriage/id1691595080?i=1000802299699&uo=4')).toEqual({ url: 'https://podcasts.apple.com/us/podcast/id1691595080?i=1000802299699', platform: 'apple', id: '1000802299699', tall: false, embed: 'https://embed.podcasts.apple.com/us/podcast/id1691595080?i=1000802299699' });
    expect(read('https://podcasts.apple.com/us/podcast/financial-audit/id1691595080')).toBeNull();
    // A share link opens and cannot be played in place; any other site's address is the same.
    expect(read('https://vm.tiktok.com/ZMabcdef/')).toMatchObject({ platform: 'tiktok', id: null, embed: null });
    expect(read('https://club.example.org/events/spring-fair')).toMatchObject({ platform: 'other', embed: null });
    // A channel is not a video, and nothing but a web address is read at all.
    for (const address of ['https://www.youtube.com/@veritasium', 'https://www.tiktok.com/@maya', 'https://www.instagram.com/maya/', 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL', 'https://open.spotify.com/track/7ywcdUyAXA3dNFKU4xjFeY', 'javascript:alert(1)', 'not an address']) expect(read(address), address).toBeNull();
  });
});

describe('what a showcase may hold', () => {
  it('keeps the course cover independently of gallery pictures and validates its image and link', () => {
    const course = { title: 'Course from Deva', url: 'https://course.example/classes', cover: PNG };
    const parsed = parseShowcase({ course });
    expect(parsed).toMatchObject({ ok: true, showcase: { course, pictures: [] } });
    expect(parsed.ok && shared.hasShowcase(parsed.showcase)).toBe(true);
    expect(parseShowcase({ course: { cover: PNG } })).toMatchObject({ ok: true, showcase: { course: { cover: PNG, url: null, title: null } } });
    expect(parseShowcase({ course: { ...course, cover: 'bad image' } }).ok).toBe(false);
    expect(parseShowcase({ course: { ...course, url: 'javascript:bad' } }).ok).toBe(false);
    expect(parseShowcase({ course: null, pictures: [PNG] })).toMatchObject({ ok: true, showcase: { pictures: [PNG] } });
  });

  it('keeps a mixed display order and rejects missing, repeated or unknown slots', () => {
    const value = { videos: [{ url: 'https://youtu.be/11111111111' }], pictures: [PNG], course: { cover: PNG } };
    const displayOrder = ['picture', 'video', 'course'];
    expect(parseShowcase({ ...value, displayOrder })).toMatchObject({ ok: true, showcase: { displayOrder } });
    for (const invalid of [['video', 'course'], ['course', 'course', 'video'], ['video', 'picture', 'other']]) {
      expect(parseShowcase({ ...value, displayOrder: invalid }).ok).toBe(false);
    }
    expect(parseShowcase(value).ok).toBe(true);
  });

  it('counts the actual platform across videos, articles and community posts', () => {
    const videos = [1, 2, 3].map(n => ({ url: `https://youtu.be/${String(n).repeat(11)}`, platform: 'tiktok' }));
    const clips = [1, 2, 3].map(n => ({ url: `https://www.tiktok.com/@maya/video/713742396598259230${n}` }));
    const articles = ['one.example', 'www.two.example'].flatMap(host => [1, 2, 3].map(n => ({
      url: `https://${host}/posts/${n}`, title: String(n), body: [{ kind: 'paragraph', text: 'Text' }],
    })));
    const showcase = { videos: [...videos, ...clips], posts: articles };
    const result = parseShowcase(showcase);
    expect(result.ok && result.showcase.videos).toHaveLength(6);
    expect(result.ok && result.showcase.posts).toHaveLength(6);
    expect(parseShowcase({ ...showcase, messages: [{ community: 'youtube', text: 'Fourth' }] })).toMatchObject({ ok: false, code: 'out_of_range' });
    expect(parseShowcase({ ...showcase, posts: [...articles, { ...articles[0], url: 'https://two.example/fourth' }] })).toMatchObject({ ok: false, code: 'out_of_range' });
    expect(parseShowcase({ ...showcase, messages: [{ community: 'reddit', text: 'First' }] }).ok).toBe(true);
  });

  it('round-trips framing for a thumbnail and leaves TikToks and Reels in their native frame', () => {
    const crop = { fit: 'cover', x: 88, y: 19, zoom: 140 };
    for (const url of ADDRESSES) {
      const address = shared.readVideoAddress(url);
      if (!address) continue;
      const canCrop = address.platform !== 'tiktok' && !address.url.startsWith('https://www.instagram.com/reel/');
      expect(shared.canCropThumbnail(address)).toBe(canCrop);
      const result = parseShowcase({ videos: [{ url, thumbnail: PNG, crop }] });
      expect(result.ok && result.showcase.videos[0]?.crop).toEqual(canCrop ? crop : undefined);
      if (result.ok) expect(parseShowcase(result.showcase)).toEqual(result);
    }
    const send = (value: unknown) => parseShowcase({ videos: [{ url: ADDRESSES[0], thumbnail: PNG, crop: value }] });
    expect(send({ ...crop, fit: 'contain', zoom: 300 })).toMatchObject({ ok: true, showcase: { videos: [{ crop: { fit: 'contain', zoom: 300 } }] } });
    for (const value of [{ ...crop, x: -1 }, { ...crop, y: 101 }, { ...crop, zoom: 99 }, { ...crop, zoom: 301 }, { ...crop, fit: 'fill' }]) {
      expect(send(value).ok).toBe(false);
    }
  });

  it('keeps three videos, three pictures and four numbers, each read from what was sent', () => {
    const parsed = parseShowcase({
      videos: [
        { url: 'https://youtu.be/dQw4w9WgXcQ?si=x', platform: 'tiktok', title: '  A  title ', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
        { url: 'https://www.tiktok.com/@maya/video/7137423965982592302', thumbnail: PNG },
        // The same video twice is one video.
        { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      ],
      pictures: [PNG, PNG],
      stats: [{ label: ' Average views ', value: '320K' }, { label: '', value: '' }, { label: 'average views', value: '1' }, { label: 'Members', value: '240' }],
    });
    expect(parsed).toEqual({
      ok: true,
      showcase: {
        videos: [
          // The platform is the address's own, never the one sent.
          { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube', title: 'A title', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
          { url: 'https://www.tiktok.com/@maya/video/7137423965982592302', platform: 'tiktok', title: null, thumbnail: PNG },
        ],
        posts: [],
        messages: [],
        pictures: [PNG],
        // Nothing was written on it.
        captions: [''],
        stats: [{ label: 'Average views', value: '320K' }, { label: 'Members', value: '240' }],
        channels: [],
      },
    });
    expect(parseShowcase(undefined)).toEqual({ ok: true, showcase: { videos: [], posts: [], messages: [], pictures: [], captions: [], stats: [], channels: [] } });
  });

  it('keeps up to three posts as words only, each read from what was sent', () => {
    const post = {
      url: 'https://mayaspeaks.example/budgeting',
      title: '  Budgeting on   a student loan ',
      site: 'Maya Speaks',
      publishedAt: '2026-11-01T09:00:00Z',
      cover: PNG,
      body: [{ kind: 'heading', text: ' Start with rent ' }, { kind: 'paragraph', text: 'Rent first.\r\nThen food.' }, { kind: 'paragraph', text: '   ' }, { kind: 'bullet', text: '<script>alert(1)</script>' }],
      cut: false,
    };
    expect(parseShowcase({ posts: [post, { ...post, title: 'The same address again' }] })).toEqual({
      ok: true,
      showcase: {
        videos: [],
        posts: [{
          url: 'https://mayaspeaks.example/budgeting',
          title: 'Budgeting on a student loan',
          site: 'Maya Speaks',
          publishedAt: '2026-11-01T09:00:00.000Z',
          cover: PNG,
          // Empty pieces go; what looks like markup is kept as the words it is, never drawn as anything else.
          body: [{ kind: 'heading', text: 'Start with rent' }, { kind: 'paragraph', text: 'Rent first.\nThen food.' }, { kind: 'bullet', text: '<script>alert(1)</script>' }],
          cut: false,
        }],
        messages: [],
        pictures: [],
        captions: [],
        stats: [],
        channels: [],
      },
    });
    const refused = (posts: unknown) => {
      const parsed = parseShowcase({ posts });
      return parsed.ok ? 'accepted' : parsed.code;
    };
    expect(refused([{ ...post, url: 'javascript:alert(1)' }])).toBe('invalid_value');
    expect(refused([{ ...post, body: [{ kind: 'script', text: 'x' }] }])).toBe('invalid_value');
    expect(refused([{ ...post, body: [] }])).toBe('invalid_value');
    expect(refused([{ ...post, title: '' }])).toBe('invalid_value');
    expect(refused([{ ...post, cover: 'https://elsewhere.example/a.jpg' }])).toBe('invalid_value');
    expect(refused(['a', 'b', 'c', 'd'].map((path) => ({ ...post, url: `https://mayaspeaks.example/${path}` })))).toBe('out_of_range');
    // A post longer than a showcase keeps is cut, and says so.
    const long = parseShowcase({ posts: [{ ...post, body: Array.from({ length: 700 }, (_, at) => ({ kind: 'paragraph', text: `Line ${at}` })) }] });
    expect(long.ok && long.showcase.posts[0]!.body.length).toBe(600);
    expect(long.ok && long.showcase.posts[0]!.cut).toBe(true);
  });

  it('refuses what it cannot show, and says which', () => {
    const refused = (input: unknown) => {
      const parsed = parseShowcase(input);
      return parsed.ok ? 'accepted' : parsed.code;
    };
    expect(refused({ videos: [{ url: 'https://www.youtube.com/@veritasium' }] })).toBe('invalid_value');
    expect(refused({ videos: [{ url: 'javascript:alert(1)' }] })).toBe('invalid_value');
    // A cover is YouTube's own still or a small picture: never an address somewhere else.
    expect(refused({ videos: [{ url: 'https://youtu.be/dQw4w9WgXcQ', thumbnail: 'https://evil.example/x.jpg' }] })).toBe('invalid_value');
    expect(refused({ videos: ['a', 'b', 'c', 'd'].map((id) => ({ url: `https://youtu.be/${id.repeat(11)}` })) })).toBe('out_of_range');
    expect(refused({ pictures: ['https://example.com/me.png'] })).toBe('invalid_value');
    expect(refused({ pictures: [`data:image/png;base64,${Buffer.from('not a picture').toString('base64')}`] })).toBe('invalid_value');
    expect(refused({ stats: [{ label: 'Members', value: '' }] })).toBe('invalid_value');
    expect(refused({ stats: Array.from({ length: 5 }, (_, at) => ({ label: `Number ${at}`, value: '1' })) })).toBe('out_of_range');
  });
});

/* ── The platforms, standing in ───────────────────────────────────────────── */

const CHANNEL_ID = 'UCHnyfMqiRRG1u-2MsSQLbXA';
const CHANNEL_PAGE = `<html><head><link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL_ID}"></head>
<body><script>{"channelId":"UCsomeoneElsesChannel000","metadataParts":[{"text":{"content":"21.4M subscribers"}}]}</script></body></html>`;
const entry = (id: string, title: string, published: string, views: number, likes: number, short = false) => `<entry>
  <id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${title}</title>
  <link rel="alternate" href="https://www.youtube.com/${short ? `shorts/${id}` : `watch?v=${id}`}"/>
  <published>${published}</published>
  <media:group><media:community><media:starRating count="${likes}" average="5.00" min="1" max="5"/><media:statistics views="${views}"/></media:community></media:group>
</entry>`;
const FEED = `<?xml version="1.0"?><feed><title>The channel</title>
${entry('aaaaaaaaaaa', 'Ben &amp; Jerry&#39;s &lt;maths&gt;', '2026-11-18T15:00:00+00:00', 300_000, 9_000)}
${entry('bbbbbbbbbbb', 'A short one', '2026-11-11T15:00:00+00:00', 600_000, 12_000, true)}
${entry('ccccccccccc', 'The third', '2026-11-04T15:00:00+00:00', 300_000, 3_000)}
</feed>`;

/** A stand-in for the open web: answers the addresses it is given as pages or pictures, and says what was asked. */
function sites(pages: Record<string, { type: string | null; body: string | Buffer }>): { web: WebGet; asked: string[] } {
  const asked: string[] = [];
  const web: WebGet = async (url) => {
    asked.push(url);
    const page = pages[url];
    return page ? { url, type: page.type, bytes: Buffer.isBuffer(page.body) ? page.body : Buffer.from(page.body) } : null;
  };
  return { web, asked };
}
const nowhere = sites({}).web;

/** A stand-in for the network: answers the addresses it is given, and says what was asked. */
function platforms(pages: Record<string, string | Buffer>): { fetch: PublicFetch; asked: string[] } {
  const asked: string[] = [];
  const fetch: PublicFetch = async (url) => {
    asked.push(url);
    const body = pages[url];
    const bytes = body === undefined ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(body);
    return {
      ok: body !== undefined,
      status: body === undefined ? 404 : 200,
      text: async () => bytes.toString('utf8'),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      headers: { get: () => null },
    };
  };
  return { fetch, asked };
}

describe('reading a channel from its address', () => {
  it('reads which platform an address is on and the name in it, and nothing that is not a channel', () => {
    expect(readChannelAddress('https://www.youtube.com/@veritasium/videos')).toEqual({ platform: 'youtube', handle: '@veritasium', youtubePath: '/@veritasium', youtubeId: null });
    expect(readChannelAddress('youtube.com/channel/UCHnyfMqiRRG1u-2MsSQLbXA')).toEqual({ platform: 'youtube', handle: null, youtubePath: `/channel/${CHANNEL_ID}`, youtubeId: CHANNEL_ID });
    expect(readChannelAddress('https://www.tiktok.com/@maya.speaks?lang=en')).toMatchObject({ platform: 'tiktok', handle: '@maya.speaks' });
    expect(readChannelAddress('https://www.instagram.com/maya/')).toMatchObject({ platform: 'instagram', handle: '@maya' });
    // Instagram's own pages are nobody's channel.
    expect(readChannelAddress('https://www.instagram.com/explore/')).toMatchObject({ platform: 'instagram', handle: null });
    expect(readChannelAddress('https://club.example.org')).toMatchObject({ platform: 'other', handle: null, site: 'https://club.example.org/' });
    // A podcast is its show on Spotify; an episode there is a video's address, not a channel's.
    expect(readChannelAddress('https://open.spotify.com/intl-de/show/2MAi0BvDc6GTFvKFPXnkCL?si=x')).toMatchObject({ platform: 'spotify', spotifyShow: '2MAi0BvDc6GTFvKFPXnkCL' });
    expect(readChannelAddress('https://open.spotify.com/artist/2MAi0BvDc6GTFvKFPXnkCL')).toBeNull();
    expect(readChannelAddress('https://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(readChannelAddress('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(readChannelAddress('javascript:alert(1)')).toBeNull();
  });

  it('takes the channel’s own id from its page, never one the page links to', () => {
    expect(readYoutubeChannelId(CHANNEL_PAGE)).toBe(CHANNEL_ID);
    expect(readYoutubeChannelId('<html>"channelId":"UCsomeoneElsesChannel000"</html>')).toBeNull();
    expect(readYoutubeAudience(CHANNEL_PAGE)).toBe('21.4M subscribers');
  });

  it('lists a YouTube channel’s videos, and works out the numbers they add up to', async () => {
    const { fetch, asked } = platforms({
      'https://www.youtube.com/@veritasium': CHANNEL_PAGE,
      [`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`]: FEED,
    });
    const found = await lookupChannel('https://www.youtube.com/@veritasium/videos?view=0', fetch);
    expect(found).toEqual({
      platform: 'youtube',
      listed: true,
      videos: [
        { url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', platform: 'youtube', title: 'Ben & Jerry\'s <maths>', thumbnail: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', views: 300_000, likes: 9_000, publishedAt: '2026-11-18T15:00:00+00:00' },
        { url: 'https://www.youtube.com/shorts/bbbbbbbbbbb', platform: 'youtube', title: 'A short one', thumbnail: 'https://i.ytimg.com/vi/bbbbbbbbbbb/hqdefault.jpg', views: 600_000, likes: 12_000, publishedAt: '2026-11-11T15:00:00+00:00' },
        { url: 'https://www.youtube.com/watch?v=ccccccccccc', platform: 'youtube', title: 'The third', thumbnail: 'https://i.ytimg.com/vi/ccccccccccc/hqdefault.jpg', views: 300_000, likes: 3_000, publishedAt: '2026-11-04T15:00:00+00:00' },
      ],
      // 1.2M views and 24K likes over three videos, two weeks apart end to end.
      suggested: [
        { label: 'Average views', value: '400K' },
        { label: 'Average likes', value: '8K' },
        { label: 'Posts a week', value: '1' },
      ],
      audience: '21.4M subscribers',
      // This page names no handle or picture of its own, so the name in the address is all there is.
      profile: { handle: '@veritasium', name: null, photo: null },
      sitePictures: [],
      posts: [],
      feed: null,
      note: null,
    });
    // Only addresses the server built itself, on YouTube: never the one that was typed.
    expect(asked).toEqual(['https://www.youtube.com/@veritasium', `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`, `https://www.youtube.com/playlist?list=UU${CHANNEL_ID.slice(2)}&hl=en`, `https://www.youtube.com/channel/${CHANNEL_ID}/about?hl=en`]);
  });

  it('backfills an existing YouTube channel once and ignores video-level views', async () => {
    const channel = 'https://www.youtube.com/channel/' + CHANNEL_ID;
    const url = channel + '/about?hl=en';
    const about = '<script>var ytInitialData = ' + JSON.stringify({ data: [
      { aboutChannelViewModel: { channelId: CHANNEL_ID, viewCountText: '9,174,741 views' } },
      { videoRenderer: { viewCountText: '12 views' } },
    ] }) + ';</script>';
    const api = platforms({ [url]: about });
    const read = channelMetricsReader(api.fetch);
    const [first, second] = await Promise.all([read(channel), read(channel)]);
    expect(first.lifetimeViews).toBe(9174741);
    expect(second).toEqual(first);
    expect((await read('https://example.org/course')).lifetimeViews).toBeNull();
    expect(api.asked).toEqual([url]);
  });

  it('reads lifetime views from the matching About record, including zero', () => {
    const page = (model: unknown) => '<script>var ytInitialData = ' + JSON.stringify({
      data: [{ aboutChannelViewModel: model }, { videoRenderer: { viewCountText: '654 views' } }]
    }) + ';</script>';
    expect(readYoutubeLifetimeViews(page({ channelId: CHANNEL_ID, viewCountText: '9,174,741 views' }), CHANNEL_ID)).toBe(9174741);
    expect(readYoutubeLifetimeViews(page({ channelId: CHANNEL_ID, viewCountText: '0 views' }), CHANNEL_ID)).toBe(0);
    expect(readYoutubeLifetimeViews(page({ channelId: 'other', viewCountText: '999 views' }), CHANNEL_ID)).toBeNull();
    expect(readYoutubeLifetimeViews(page({ channelId: CHANNEL_ID }), CHANNEL_ID)).toBeNull();
    expect(parseShowcase({ reach: { lifetimeViews: -1 } }).ok).toBe(false);
    expect(parseShowcase({ channels: [{ lifetimeViews: 123 }] }).ok).toBe(false);
  });

  it('says so, and asks nobody, where a platform does not let a channel be read', async () => {
    const { fetch, asked } = platforms({});
    for (const [address, platform, handle] of [['https://www.instagram.com/maya/', 'instagram', '@maya'], ['https://club.example.org', 'other', null]] as const) {
      // A website that does not answer is the same: nothing of it is read.
      const found = await lookupChannel(address, fetch, nowhere);
      // The name in the address is still theirs to keep.
      expect(found).toMatchObject({ platform, listed: false, videos: [], suggested: [], profile: { handle, name: null, photo: null } });
      expect('note' in found && found.note).toMatch(/could not read this Instagram profile|could not open that page/i);
    }
    expect(asked).toEqual(['https://www.instagram.com/maya/embed/', 'https://www.instagram.com/maya/']);
    // YouTube or TikTok not answering is the same to Admin: paste the videos instead.
    expect(await lookupChannel('https://www.youtube.com/@nobody', fetch)).toMatchObject({ platform: 'youtube', listed: false, videos: [] });
    const quiet = await lookupChannel('https://www.tiktok.com/@maya', fetch);
    expect(quiet).toMatchObject({ platform: 'tiktok', listed: false, videos: [], profile: { handle: '@maya' } });
    expect('note' in quiet && quiet.note).toMatch(/could not read a TikTok channel.*paste the addresses of/i);
    expect(asked).toEqual(['https://www.instagram.com/maya/embed/', 'https://www.instagram.com/maya/', 'https://www.youtube.com/@nobody', 'https://www.tiktok.com/embed/@maya']);
    // A video's address is not a channel's, and is told apart from nonsense.
    expect(await lookupChannel('https://youtu.be/dQw4w9WgXcQ', fetch)).toMatchObject({ ok: false, code: 'invalid_value', message: 'That is the address of one video.' });
    expect(await lookupChannel('javascript:alert(1)', fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
    expect(await lookupChannel(42, fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
  });

  it('reads who a YouTube channel says it is, and keeps its picture as one of its own', async () => {
    const page = `<html><head><link rel="canonical" href="https://www.youtube.com/channel/${CHANNEL_ID}">
<meta property="og:title" content="Ben &amp; Friends"><meta property="og:image" content="https://yt3.googleusercontent.com/abc123=s900-c-k-c0x00ffffff-no-rj"></head>
<body><script>{"canonicalBaseUrl":"/@benandfriends"}</script></body></html>`;
    expect(readYoutubeProfile(page)).toEqual({ handle: '@benandfriends', name: 'Ben & Friends', picture: 'https://yt3.googleusercontent.com/abc123=s512-c-k-c0x00ffffff-no-rj' });
    expect(readYoutubeProfile('<html></html>')).toEqual({ handle: null, name: null, picture: null });

    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const { fetch, asked } = platforms({
      [`https://www.youtube.com/channel/${CHANNEL_ID}`]: page,
      [`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`]: FEED,
      'https://yt3.googleusercontent.com/abc123=s512-c-k-c0x00ffffff-no-rj': picture,
    });
    const found = await lookupChannel(`https://www.youtube.com/channel/${CHANNEL_ID}`, fetch);
    expect(found).toMatchObject({ listed: true, profile: { handle: '@benandfriends', name: 'Ben & Friends', photo: `data:image/png;base64,${picture.toString('base64')}` } });
    expect(asked).toContain('https://yt3.googleusercontent.com/abc123=s512-c-k-c0x00ffffff-no-rj');

    // A picture said to be anywhere but YouTube's own picture host is never fetched.
    const elsewhere = platforms({
      [`https://www.youtube.com/channel/${CHANNEL_ID}`]: page.replace('https://yt3.googleusercontent.com/abc123', 'https://internal.example/abc123'),
      [`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`]: FEED,
    });
    expect(await lookupChannel(`https://www.youtube.com/channel/${CHANNEL_ID}`, elsewhere.fetch)).toMatchObject({ listed: true, profile: { handle: '@benandfriends', photo: null } });
    expect(elsewhere.asked.some((url) => url.includes('internal.example'))).toBe(false);
  });

  it('lists a TikTok channel from TikTok’s own embed of it: its videos, when each was posted, and who it is', async () => {
    // A video's id starts with the second it was posted: these three are a week apart.
    const id = (iso: string) => String((BigInt(Date.parse(iso) / 1000) << 32n) + 12345n);
    const [first, second, third] = [id('2026-11-15T12:00:00Z'), id('2026-11-08T12:00:00Z'), id('2026-11-01T12:00:00Z')];
    expect(tiktokPostedAt(first)).toBe('2026-11-15T12:00:00.000Z');
    expect(tiktokPostedAt('123')).toBeNull();
    expect(tiktokPostedAt('not an id')).toBeNull();

    const cover = 'https://p16-common-sign.tiktokcdn.com/obj/cover';
    const state = (videos: unknown[], user: Record<string, unknown> = {}) => `<html><body><script id="__FRONTITY_CONNECT_STATE__" type="application/json">${JSON.stringify({
      source: { data: { '/embed/@maya.speaks': {
        userInfo: { uniqueId: 'maya.speaks', nickname: 'Maya Speaks', followerCount: 184_200, heartCount: -5, avatarThumbUrl: 'https://p16-common-sign.tiktokcdn.com/obj/avatar~tplv-tiktokx-cropcenter:100:100.jpeg?x-signature=abc', ...user },
        videoList: videos,
      } } },
    })}</script></body></html>`;
    const videos = [
      { id: first, desc: '  Budgeting on a student loan #money  ', playCount: 30_000, coverUrl: `${cover}-large-1`, originCoverUrl: `${cover}-1` },
      { id: second, desc: '', playCount: 60_000, coverUrl: `${cover}-2` },
      { id: third, desc: 'Rent or buy?', playCount: 30_000, coverUrl: 'https://elsewhere.example/cover-3' },
      // Not theirs to show: private, or no real id.
      { id: id('2026-10-25T12:00:00Z'), desc: 'Private', playCount: 5, privateItem: true },
      { id: 'abc', desc: 'No id' },
    ];
    expect(readTiktokEmbed(state(videos))).toEqual({
      handle: '@maya.speaks',
      name: 'Maya Speaks',
      followers: 184_200,
      // TikTok's own page wrote a nonsense figure for their likes: it is left out, not shown.
      likes: null,
      picture: 'https://p16-common-sign.tiktokcdn.com/obj/avatar~tplv-tiktokx-cropcenter:100:100.jpeg?x-signature=abc',
      videos: [
        // The plain cover before the larger one of the same picture.
        { id: first, text: 'Budgeting on a student loan #money', views: 30_000, cover: `${cover}-1` },
        { id: second, text: null, views: 60_000, cover: `${cover}-2` },
        { id: third, text: 'Rent or buy?', views: 30_000, cover: 'https://elsewhere.example/cover-3' },
      ],
    });
    expect(readTiktokEmbed('<html>a challenge, not the page</html>')).toBeNull();

    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const kept = `data:image/png;base64,${picture.toString('base64')}`;
    const { fetch, asked } = platforms({
      'https://www.tiktok.com/embed/@maya.speaks': state(videos),
      'https://p16-common-sign.tiktokcdn.com/obj/avatar~tplv-tiktokx-cropcenter:100:100.jpeg?x-signature=abc': picture,
      [`${cover}-1`]: picture,
      [`${cover}-2`]: picture,
      'https://elsewhere.example/cover-3': picture,
    });
    expect(await lookupChannel('https://www.tiktok.com/@maya.speaks?lang=en', fetch)).toEqual({
      platform: 'tiktok',
      listed: true,
      videos: [
        { url: `https://www.tiktok.com/@maya.speaks/video/${first}`, platform: 'tiktok', title: 'Budgeting on a student loan #money', thumbnail: null, coverSource: `${cover}-1`, views: 30_000, likes: null, publishedAt: '2026-11-15T12:00:00.000Z' },
        { url: `https://www.tiktok.com/@maya.speaks/video/${second}`, platform: 'tiktok', title: null, thumbnail: null, coverSource: `${cover}-2`, views: 60_000, likes: null, publishedAt: '2026-11-08T12:00:00.000Z' },
        // A cover said to be somewhere else is never fetched: the video is listed without one.
        { url: `https://www.tiktok.com/@maya.speaks/video/${third}`, platform: 'tiktok', title: 'Rent or buy?', thumbnail: null, views: 30_000, likes: null, publishedAt: '2026-11-01T12:00:00.000Z' },
      ],
      // TikTok's embed gives views and dates, and no likes: so no likes or engagement are made up.
      suggested: [{ label: 'Average views', value: '40K' }, { label: 'Posts a week', value: '1' }],
      audience: '184K followers',
      audienceCount: 184_200,
      postViews: { [first]: 30_000, [second]: 60_000, [third]: 30_000 },
      profile: { handle: '@maya.speaks', name: 'Maya Speaks', photo: kept },
      sitePictures: [],
      posts: [],
      feed: null,
      note: 'The public feed supplied 3 posts.',
    });
    // TikTok's embed and its own picture hosts, and nowhere else.
    expect(asked.some((url) => url.includes('elsewhere.example'))).toBe(false);
    expect(asked.some((url) => url.startsWith(cover))).toBe(false);
    expect(asked[0]).toBe('https://www.tiktok.com/embed/@maya.speaks');

    // Their likes in all, where TikTok states them, are offered as a number: it gives none for one video.
    const liked = platforms({ 'https://www.tiktok.com/embed/@maya.speaks': state(videos, { heartCount: 2_460_000, avatarThumbUrl: null }) });
    expect(await lookupChannel('https://www.tiktok.com/@maya.speaks', liked.fetch)).toMatchObject({
      suggested: [{ label: 'Average views', value: '40K' }, { label: 'Total likes', value: '2.4M' }, { label: 'Posts a week', value: '1' }],
    });

    // A channel with nothing public to show still says who it is.
    const empty = platforms({ 'https://www.tiktok.com/embed/@maya.speaks': state([], { avatarThumbUrl: null }) });
    const found = await lookupChannel('https://www.tiktok.com/@maya.speaks', empty.fetch);
    expect(found).toMatchObject({ platform: 'tiktok', listed: false, videos: [], audience: '184K followers', profile: { handle: '@maya.speaks', name: 'Maya Speaks', photo: null } });
    expect('note' in found && found.note).toMatch(/shows no public videos/);
  });

  it('merges TikTok’s embed and signed-out grid, picks the newest 30 and counts posts beyond the picker once', async () => {
    const ids = Array.from({ length: 65 }, (_, n) => String(7100000000000000000n + BigInt(n)));
    const handle = 'sample.tiktok';
    const profile = 'https://www.tiktok.com/@' + handle;
    const embed = '<script id="__FRONTITY_CONNECT_STATE__">' + JSON.stringify({ source: { data: { profile: {
      userInfo: { uniqueId: handle }, videoList: [{ id: ids[0], playCount: 25 }, { id: ids[64], playCount: 105 }],
    } } } }) + '</script>';
    const fixture = platforms({ ['https://www.tiktok.com/embed/@' + handle]: embed });
    const rendered = { platform: 'tiktok', handle, posts: ids.map(id => ({ id, url: profile + '/video/' + id, views: 100 })),
      postViews: Object.fromEntries(ids.map(id => [id, 100])), totalPosts: 65 };
    const result = await lookupChannel(profile + '?is_from_webapp=1', fixture.fetch, undefined, null, Date.now, undefined, async () => rendered);
    if (!('videos' in result)) throw new Error('Expected a channel');
    expect(result.videos.map(item => item.url)).toEqual(ids.slice(-30).reverse().map(id => profile + '/video/' + id));
    expect(Object.keys(result.postViews!)).toHaveLength(65);
    expect(Object.values(result.postViews!).reduce((a, b) => a + b, 0)).toBe(6430);
    const exactPostViews = { ...rendered.postViews, [ids[0]!]: 97 };
    const complete = await lookupChannel(profile, fixture.fetch, undefined, null, Date.now, undefined,
      async () => ({ ...rendered, exactPostViews, lifetimeViews: 6497 }));
    expect(complete).toMatchObject({ publicPostViewsTotal: 6497, totalPosts: 65, postViews: exactPostViews });
    expect(complete).not.toHaveProperty('lifetimeViews');
    for (const incomplete of [{ totalPosts: 66 }, { lifetimeViews: 6500 }, { exactPostViews: {} }]) {
      const partial = await lookupChannel(profile, fixture.fetch, undefined, null, Date.now, undefined,
        async () => ({ ...rendered, exactPostViews, lifetimeViews: 6497, ...incomplete }));
      expect(partial).not.toHaveProperty('lifetimeViews');
      expect(partial).not.toHaveProperty('publicPostViewsTotal');
    }
    const blocked = await lookupChannel(profile, fixture.fetch, undefined, null, Date.now, undefined,
      async () => ({ platform: 'tiktok', handle, verificationRequired: true, totalPosts: 426, posts: [] }));
    expect(blocked).toMatchObject({ note: expect.stringContaining('2 of 426'), postViews: { [ids[0]!]: 25, [ids[64]!]: 105 } });
    expect(blocked).not.toHaveProperty('lifetimeViews');
    const other = await lookupChannel(profile, fixture.fetch, undefined, null, Date.now, undefined, async () => ({ ...rendered, handle: 'someone.else' }));
    expect(other).toMatchObject({ videos: [{ views: 105 }, { views: 25 }] });
  });

  it('reads a podcast from Spotify’s own embed of it: the show, its art and its latest episode', async () => {
    const SHOW = '2MAi0BvDc6GTFvKFPXnkCL';
    const EPISODE = '7ywcdUyAXA3dNFKU4xjFeY';
    const art = (name: string) => [
      { url: `https://image-cdn-fa.spotifycdn.com/image/${name}-640`, maxWidth: 640, maxHeight: 640 },
      { url: `https://image-cdn-fa.spotifycdn.com/image/${name}-64`, maxWidth: 64, maxHeight: 64 },
      { url: `https://image-cdn-fa.spotifycdn.com/image/${name}-300`, maxWidth: 300, maxHeight: 300 },
    ];
    const page = (entity: unknown) => `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } })}</script></body></html>`;
    const latest = { type: 'episode', id: EPISODE, name: '  #12 Budgeting on a student loan ', subtitle: 'Money Talks', releaseDate: { isoString: '2026-11-11T00:06:00Z' }, relatedEntityCoverArt: art('show'), visualIdentity: { image: art('episode') } };
    expect(readSpotifyEmbed(page(latest))).toEqual({
      show: 'Money Talks',
      episode: { id: EPISODE, title: '#12 Budgeting on a student loan', releasedAt: '2026-11-11T00:06:00.000Z' },
      // Smallest first, with the thumbnail-sized one passed over.
      showArt: ['https://image-cdn-fa.spotifycdn.com/image/show-300', 'https://image-cdn-fa.spotifycdn.com/image/show-640'],
      episodeArt: ['https://image-cdn-fa.spotifycdn.com/image/episode-300', 'https://image-cdn-fa.spotifycdn.com/image/episode-640'],
    });
    expect(readSpotifyEmbed('<html>not the embed</html>')).toBeNull();

    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const kept = `data:image/png;base64,${picture.toString('base64')}`;
    const { fetch, asked } = platforms({
      [`https://open.spotify.com/embed/show/${SHOW}`]: page(latest),
      'https://image-cdn-fa.spotifycdn.com/image/show-640': picture,
      'https://image-cdn-fa.spotifycdn.com/image/episode-300': picture,
    });
    expect(await lookupChannel(`https://open.spotify.com/show/${SHOW}?si=abc`, fetch, nowhere)).toEqual({
      platform: 'spotify',
      listed: true,
      videos: [{ url: `https://open.spotify.com/episode/${EPISODE}`, platform: 'spotify', title: '#12 Budgeting on a student loan', thumbnail: kept, views: null, likes: null, publishedAt: '2026-11-11T00:06:00.000Z' }],
      // Spotify says nothing of how many listen, so no numbers and no audience are made up.
      suggested: [],
      audience: null,
      // The show's name is its own, never taken for a handle; its art is their picture, the largest it names.
      profile: { handle: null, name: 'Money Talks', photo: kept },
      sitePictures: [],
      posts: [],
      feed: null,
      // Apple's directory had no such show to list its episodes from.
      note: 'Spotify only gives a show’s latest episode this way, and Proovd could not find the same show on Apple Podcasts. For more, paste each episode’s own address below.',
    });
    expect(asked).toEqual([
      `https://open.spotify.com/embed/show/${SHOW}`,
      `https://open.spotify.com/show/${SHOW}`,
      'https://image-cdn-fa.spotifycdn.com/image/show-640',
      'https://image-cdn-fa.spotifycdn.com/image/episode-300',
      'https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=Money%20Talks',
    ]);

    // A show Spotify does not answer for says so; an episode's own address is told apart from a show's.
    const quiet = await lookupChannel(`https://open.spotify.com/show/${SHOW}`, platforms({}).fetch, nowhere);
    expect(quiet).toMatchObject({ platform: 'spotify', listed: false, videos: [] });
    expect('note' in quiet && quiet.note).toMatch(/could not read a Spotify show/);
    expect(await lookupChannel(`https://open.spotify.com/episode/${EPISODE}`, fetch, nowhere)).toMatchObject({ ok: false, message: 'That is the address of one episode.' });

    // One episode by its own address: its title and art, from Spotify's own words about it.
    const one = platforms({
      [`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/episode/${EPISODE}`)}`]: JSON.stringify({ title: '#12 Budgeting on a student loan', thumbnail_url: 'https://image-cdn-ak.spotifycdn.com/image/episode-300' }),
      'https://image-cdn-ak.spotifycdn.com/image/episode-300': picture,
    });
    expect(await resolveVideo(`https://open.spotify.com/intl-fr/episode/${EPISODE}?si=x`, one.fetch)).toEqual({
      ok: true,
      playable: true,
      video: { url: `https://open.spotify.com/episode/${EPISODE}`, platform: 'spotify', title: '#12 Budgeting on a student loan', thumbnail: kept },
    });
  });

  it('distinguishes a verification page, denied access and an unreachable website from a readable empty page', async () => {
    const url = 'https://course.example/promotion/';
    const { fetch } = platforms({});
    for (const [reason, note] of [
      ['browser_verification', /requires browser verification/], ['access_denied', /denied Proovd access/],
    ] as const) {
      const found = await lookupChannel(url, fetch, async (_url, options) => {
        options.onAccessDenied?.(reason);
        return null;
      });
      expect(found).toMatchObject({ pageReadFailed: true, sitePictures: [], note: expect.stringMatching(note) });
    }
    expect(await lookupChannel(url, fetch, nowhere)).toMatchObject({ pageReadFailed: true, note: expect.stringContaining('could not open') });
    const empty = sites({ [url]: { type: 'text/html', body: '<title>Free course</title>' } });
    const read = await lookupChannel(url, fetch, empty.web);
    expect(read).not.toHaveProperty('pageReadFailed');
    expect(read).toMatchObject({ profile: { name: 'Free course' }, sitePictures: [] });
  });

  it('reads a website’s own pictures for Admin to choose from', async () => {
    const html = `<!doctype html><html><head>
<title>Finance Society &amp; Friends | Home</title>
<meta property="og:site_name" content="Finance Society">
<meta content="/media/banner.jpg?v=2&amp;w=1200" property="og:image">
</head><body>
<img src="/img/logo.svg" alt="logo">
<img src='/img/pixel.gif' width="1" height="1">
<img class="hero" data-src="https://cdn.financesoc.example/photos/fair.jpg" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<picture><source srcset="/photos/meetup-400.webp 400w, /photos/meetup-1600.webp 1600w, /photos/meetup-800.webp 800w"><img src="/photos/meetup-400.jpg"></picture>
<img src="../photos/team.png"><img src="/photos/team.png">
<img src="http://169.254.169.254/latest/meta-data/photo.jpg"><img src="http://localhost/admin.png"><img src="javascript:alert(1)">
</body></html>`;
    expect(readSite(html, 'https://financesoc.example/about/')).toEqual({
      name: 'Finance Society',
      pictures: [
        // The picture the site chose to be shown by comes first; each once, as a whole address.
        'https://financesoc.example/media/banner.jpg?v=2&w=1200',
        'https://cdn.financesoc.example/photos/fair.jpg',
        // The largest a set names, then the one it falls back to.
        'https://financesoc.example/photos/meetup-1600.webp',
        'https://financesoc.example/photos/meetup-400.jpg',
        'https://financesoc.example/photos/team.png',
      ],
    });
    // With no name of its own, its title is its name.
    expect(readSite('<title>  Chess   Club </title>', 'https://chess.example/')).toEqual({ name: 'Chess Club', pictures: [] });

    const { web, asked } = sites({ 'https://financesoc.example/about': { type: 'text/html', body: html } });
    const { fetch } = platforms({});
    const found = await lookupChannel('financesoc.example/about', fetch, web);
    expect(found).toMatchObject({ platform: 'other', listed: false, videos: [], profile: { handle: null, name: 'Finance Society', photo: null }, note: null });
    expect('sitePictures' in found && found.sitePictures).toHaveLength(5);
    expect(asked).toEqual(['https://financesoc.example/about']);

    // Something that is not a page, or a page with no pictures, says so.
    const file = sites({ 'https://financesoc.example/report.pdf': { type: 'application/pdf', body: '%PDF' } });
    expect(await lookupChannel('https://financesoc.example/report.pdf', fetch, file.web)).toMatchObject({ platform: 'other', sitePictures: [] });
    const bare = sites({ 'https://financesoc.example/': { type: 'text/html', body: '<title>Finance Society</title><p>Hello</p>' } });
    const none = await lookupChannel('https://financesoc.example/', fetch, bare.web);
    expect(none).toMatchObject({ platform: 'other', sitePictures: [], profile: { name: 'Finance Society' } });
    expect('note' in none && none.note).toMatch(/no posts or pictures Proovd can read/);
  });

  it('lists a blog’s posts from its feed, with how often it posts, beside the pictures on its page', async () => {
    const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>Maya Speaks</title>
      ${['2026-11-15', '2026-11-08', '2026-11-01'].map((day, at) => `<item><title>Post ${at + 1}</title><link>https://mayaspeaks.example/post-${at + 1}</link><pubDate>${new Date(`${day}T09:00:00Z`).toUTCString()}</pubDate><description>Opening ${at + 1}.</description></item>`).join('')}
      </channel></rss>`;
    const page = `<html><head><title>Maya Speaks — a blog about money</title><link rel="alternate" type="application/rss+xml" href="/feed/"><meta property="og:image" content="/banner.jpg"></head><body><p>Hello</p></body></html>`;
    const { web, asked } = sites({ 'https://mayaspeaks.example/': { type: 'text/html', body: page }, 'https://mayaspeaks.example/feed/': { type: 'application/rss+xml', body: feed } });
    const found = await lookupChannel('mayaspeaks.example', platforms({}).fetch, web, null, () => Date.parse('2026-11-19T12:00:00Z'));
    expect(found).toMatchObject({
      platform: 'other',
      listed: false,
      // Its own name for itself, from its feed, over its page's title.
      profile: { handle: null, name: 'Maya Speaks', photo: null },
      feed: 'https://mayaspeaks.example/feed/',
      posts: [
        { url: 'https://mayaspeaks.example/post-1', title: 'Post 1', publishedAt: '2026-11-15T09:00:00.000Z', excerpt: 'Opening 1.', cover: null },
        { url: 'https://mayaspeaks.example/post-2', title: 'Post 2' },
        { url: 'https://mayaspeaks.example/post-3', title: 'Post 3' },
      ],
      sitePictures: ['https://mayaspeaks.example/banner.jpg'],
      // How many came out in the seven days before now, then how often they do.
      suggested: [{ label: 'Posts last week', value: '1' }, { label: 'Posts a week', value: '1' }],
      // No page but Substack's and Medium's says how many read it, so none is made up.
      audience: null,
      note: null,
    });
    expect(asked).toEqual(['https://mayaspeaks.example/', 'https://mayaspeaks.example/feed/']);
  });

  it('passes on one of a site’s pictures only when its bytes are a picture’s', async () => {
    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const { web, asked } = sites({
      'https://financesoc.example/photos/team.png': { type: 'application/octet-stream', body: picture },
      'https://financesoc.example/photos/page.png': { type: 'image/png', body: '<html><script>alert(1)</script></html>' },
      'https://financesoc.example/photos/drawing.svg': { type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
    });
    // What it is, is read from its bytes: never from what the site called it.
    expect(await readSitePicture(' https://financesoc.example/photos/team.png ', web)).toEqual({ ok: true, type: 'image/png', bytes: picture });
    // A page or a drawing sent as a picture is not passed on, so nothing a site sends can run here.
    expect(await readSitePicture('https://financesoc.example/photos/page.png', web)).toMatchObject({ ok: false, code: 'unreadable' });
    expect(await readSitePicture('https://financesoc.example/photos/drawing.svg', web)).toMatchObject({ ok: false, code: 'unreadable' });
    expect(await readSitePicture('https://financesoc.example/gone.png', web)).toMatchObject({ ok: false, code: 'unreadable' });
    // An address the server may not go to is refused before anything is asked for.
    const before = asked.length;
    for (const address of ['http://localhost/a.png', 'http://127.0.0.1/a.png', 'http://[::1]/a.png', 'http://169.254.169.254/a.png', 'http://10.1.2.3/a.png', 'http://192.168.1.10/a.png', 'http://2130706433/a.png', 'https://user:pw@financesoc.example/a.png', 'https://financesoc.example:8443/a.png', 'ftp://financesoc.example/a.png', 'file:///etc/passwd', 'not an address', null]) {
      expect(await readSitePicture(address, web), String(address)).toMatchObject({ ok: false, code: 'invalid_value' });
    }
    expect(asked.length).toBe(before);
  });

  it('only ever connects to public addresses', () => {
    for (const address of ['https://financesoc.example/', 'http://financesoc.example/a?b=c', 'https://93.184.216.34/']) expect(refusedTarget(address), address).toBeNull();
    for (const address of ['http://localhost/', 'http://printer.local/', 'http://db.internal/', 'http://0.0.0.0/', 'http://[fe80::1]/', 'http://[fd00::1]/', 'http://[::ffff:127.0.0.1]/', 'http://100.64.0.1/', 'http://172.16.0.1/']) {
      expect(refusedTarget(address), address).not.toBeNull();
    }
    // A name is connected to only when every address it answers with is public: one private answer refuses it whole.
    const open = [{ address: '93.184.216.34', family: 4 }, { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 }];
    expect(publicAddresses(open)).toEqual(open);
    expect(publicAddresses([...open, { address: '127.0.0.1', family: 4 }])).toEqual([]);
    expect(publicAddresses([{ address: '10.0.0.5', family: 4 }])).toEqual([]);
    expect(publicAddresses([])).toEqual([]);
  });

  it('works out only the numbers the videos support', () => {
    expect(suggestStats([])).toEqual([]);
    expect(suggestStats(readYoutubeFeed(FEED).map((video) => ({ ...video, likes: null, publishedAt: null })))).toEqual([{ label: 'Average views', value: '400K' }]);
  });
});

describe('reading a picture from its own address', () => {
  it('reads one from a platform’s picture host, whole, and from nowhere else', async () => {
    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const large = 'https://p16-common-sign.tiktokcdn.com/tos-maliva-avt-0068/abc~tplv-tiktokx-cropcenter:1080:1080.jpeg?x-expires=1795219200&x-signature=abc';
    const { fetch, asked } = platforms({ [large]: picture, 'https://scontent-lhr8-1.cdninstagram.com/v/t51/abc.jpg?stp=x': picture, 'https://internal.example/picture.png': picture, [large.replace('https:', 'http:')]: picture });
    const kept = `data:image/png;base64,${picture.toString('base64')}`;
    expect(await readPicture(`  ${large}  `, fetch)).toEqual({ ok: true, picture: kept });
    expect(await readPicture('https://scontent-lhr8-1.cdninstagram.com/v/t51/abc.jpg?stp=x', fetch)).toEqual({ ok: true, picture: kept });
    // Anywhere else, or not over https, is refused before anything is asked for.
    for (const elsewhere of ['https://internal.example/picture.png', large.replace('https:', 'http:'), 'https://tiktokcdn.com.internal.example/a.jpg', 'file:///etc/passwd', 'not an address', 42]) {
      expect(await readPicture(elsewhere, fetch), String(elsewhere)).toMatchObject({ ok: false, code: 'invalid_value' });
    }
    expect(asked).toEqual([large, 'https://scontent-lhr8-1.cdninstagram.com/v/t51/abc.jpg?stp=x']);
    // An address that has run out, or is not a picture, says so.
    expect(await readPicture('https://p16-common-sign.tiktokcdn.com/gone.jpeg', fetch)).toMatchObject({ ok: false, code: 'unreadable' });
    const page = platforms({ 'https://yt3.googleusercontent.com/abc=s900': '<html>not a picture</html>' });
    expect(await readPicture('https://yt3.googleusercontent.com/abc=s900', page.fetch)).toMatchObject({ ok: false, code: 'unreadable' });
  });
});

describe('reading one video from its address', () => {
  it('gives a YouTube video its title and YouTube’s own still', async () => {
    const { fetch } = platforms({
      [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=dQw4w9WgXcQ')}`]: JSON.stringify({ title: 'The title' }),
    });
    expect(await resolveVideo('https://youtu.be/dQw4w9WgXcQ?si=x', fetch)).toEqual({
      ok: true,
      playable: true,
      video: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube', title: 'The title', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
    });
  });

  it('keeps a TikTok still as a picture of its own, and only from TikTok’s picture hosts', async () => {
    const address = 'https://www.tiktok.com/@maya/video/7137423965982592302';
    const oembed = `https://www.tiktok.com/oembed?url=${encodeURIComponent(address)}`;
    const still = Buffer.from(PNG.split(',')[1]!, 'base64');
    const kept = `data:image/png;base64,${still.toString('base64')}`;
    const good = platforms({ [oembed]: JSON.stringify({ title: 'A dance', thumbnail_url: 'https://p16-sign.tiktokcdn-us.com/obj/still.jpeg' }), 'https://p16-sign.tiktokcdn-us.com/obj/still.jpeg': still });
    expect(await resolveVideo(`${address}?lang=en`, good.fetch)).toEqual({ ok: true, playable: true, video: { url: address, platform: 'tiktok', title: 'A dance', thumbnail: kept } });

    // A still said to be somewhere else is never fetched.
    const elsewhere = platforms({ [oembed]: JSON.stringify({ title: 'A dance', thumbnail_url: 'https://internal.example/still.jpeg' }), 'https://internal.example/still.jpeg': still });
    expect(await resolveVideo(address, elsewhere.fetch)).toMatchObject({ ok: true, video: { title: 'A dance', thumbnail: null } });
    // With no still from that answer, the creator's embedded profile is asked (below), then tikwm; the picture elsewhere never is.
    expect(elsewhere.asked).toEqual([oembed, 'https://www.tiktok.com/embed/@maya', `https://www.tikwm.com/api/?url=${encodeURIComponent(address)}`]);
  });

  it('takes a TikTok still from the creator’s embedded profile when the video’s own answer names none', async () => {
    // Seen 2026-11-20: TikTok's answer for a video is only the player to embed, with no still and no title.
    const id = '7137423965982592302';
    const address = `https://www.tiktok.com/@maya.speaks/video/${id}`;
    const oembed = `https://www.tiktok.com/oembed?url=${encodeURIComponent(address)}`;
    const profile = 'https://www.tiktok.com/embed/@maya.speaks';
    const cover = 'https://p16-common-sign.tiktokcdn.com/obj/cover~tplv-tiktokx-origin.image?x-signature=abc';
    const still = Buffer.from(PNG.split(',')[1]!, 'base64');
    const kept = `data:image/png;base64,${still.toString('base64')}`;
    const page = (videos: unknown[]) => `<html><body><script id="__FRONTITY_CONNECT_STATE__" type="application/json">${JSON.stringify({
      source: { data: { '/embed/@maya.speaks': { userInfo: { uniqueId: 'maya.speaks' }, videoList: videos } } },
    })}</script></body></html>`;
    const bare = JSON.stringify({ version: '1.0', type: 'video', html: '<iframe></iframe>' });

    const listed = platforms({ [oembed]: bare, [profile]: page([{ id: '7000000000000000001', desc: 'Another', originCoverUrl: 'https://p16-common-sign.tiktokcdn.com/obj/other' }, { id, desc: 'A dance', originCoverUrl: cover }]), [cover]: still });
    expect(await resolveVideo(`${address}?is_from_webapp=1`, listed.fetch)).toEqual({ ok: true, playable: true, video: { url: address, platform: 'tiktok', title: 'A dance', thumbnail: kept } });
    // Its own cover, and nobody else's.
    expect(listed.asked).toEqual([oembed, profile, cover]);

    // Not among their latest videos, or a profile that does not answer, and tikwm doesn't either: no still, and nothing made up.
    const tikwm = `https://www.tikwm.com/api/?url=${encodeURIComponent(address)}`;
    const older = platforms({ [oembed]: bare, [profile]: page([{ id: '7000000000000000001', desc: 'Another', originCoverUrl: cover }]), [cover]: still });
    expect(await resolveVideo(address, older.fetch)).toMatchObject({ ok: true, video: { title: null, thumbnail: null } });
    expect(older.asked).toEqual([oembed, profile, tikwm]);

    // Seen 2026-11-29: a Creator's handed-in post further back than that list. tikwm names its cover, kept only from TikTok's own hosts.
    const further = platforms({ [oembed]: bare, [profile]: page([]), [tikwm]: JSON.stringify({ code: 0, data: { title: 'A dance', cover, origin_cover: 'https://internal.example/big.jpeg' } }), [cover]: still });
    expect(await resolveVideo(address, further.fetch)).toEqual({ ok: true, playable: true, video: { url: address, platform: 'tiktok', title: 'A dance', thumbnail: kept } });
    expect(further.asked).toEqual([oembed, profile, tikwm, cover]);
    const offHost = platforms({ [oembed]: bare, [tikwm]: JSON.stringify({ code: 0, data: { cover: 'https://internal.example/c.jpeg', origin_cover: 'https://internal.example/o.jpeg' } }) });
    expect(await resolveVideo(address, offHost.fetch)).toMatchObject({ ok: true, video: { thumbnail: null } });
    expect(offHost.asked).not.toContain('https://internal.example/c.jpeg');
    expect(await resolveVideo(address, platforms({ [oembed]: bare }).fetch)).toMatchObject({ ok: true, video: { thumbnail: null } });

    // A still held somewhere roomier may be larger than a showcase's own (an accepted post's, `live/post-stills.ts`).
    const large = Buffer.concat([still, Buffer.alloc(restated.SHOWCASE_LIMITS.picture)]);
    const roomy = platforms({ [oembed]: bare, [profile]: page([{ id, desc: 'A dance', originCoverUrl: cover }]), [cover]: large });
    expect(await resolveVideo(address, roomy.fetch)).toMatchObject({ ok: true, video: { thumbnail: null } });
    const held = await resolveVideo(address, roomy.fetch, 1_000_000);
    expect(held).toMatchObject({ ok: true });
    expect(held.ok && held.video.thumbnail?.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('reads a profile when its embed is unavailable and explains an age restriction even with posts in its metadata', async () => {
    const url = 'https://www.instagram.com/therossharkness/';
    const head = '<meta property="og:url" content="' + url + '"><meta property="og:type" content="profile">' +
      '<meta property="og:title" content="Ross Harkness (&#064;therossharkness)">' +
      '<meta property="og:description" content="450K Followers, 607 Following, 1,567 Posts">';
    const gate = { title: 'Restricted profile', description: 'You must be 24 years old or over to see this profile' };
    const body = '<main><a href="/OtherUser/reel/TheirClip/"><img src="https://scontent.cdninstagram.com/other.jpg"></a>' +
      '<a href="/therossharkness/reel/OwnedClip/"><img alt="One post" src="https://scontent.cdninstagram.com/owned.jpg"></a></main>';
    const fixture = platforms({ [url + 'embed/']: '<p>Profile may have been removed</p>', [url]: head + body +
      '<script type="application/json">' + JSON.stringify({ route: { props: { gating: gate } } }) + '</script>' });
    const found = await lookupChannel(url, fixture.fetch);
    expect(found).toMatchObject({ profile: { handle: '@therossharkness', name: 'Ross Harkness' }, audience: '450K followers',
      profileRestricted: true, videos: [], listed: false, note: expect.stringContaining('aged 24 and over') });
    expect(found).not.toHaveProperty('audienceCount');
    expect(fixture.asked).toEqual([url + 'embed/', url]);
    expect(await channelMetricsReader(fixture.fetch)(url)).toEqual({ lifetimeViews: null, audience: '450K followers' });
    const open = await lookupChannel(url, platforms({ [url]: head + body }).fetch);
    expect(open).toMatchObject({ listed: true, videos: [{ url: 'https://www.instagram.com/reel/OwnedClip/', coverSource: 'https://scontent.cdninstagram.com/owned.jpg' }] });
    expect(await lookupChannel(url, platforms({ [url]: head.replace(url, 'https://www.instagram.com/other/') + body }).fetch))
      .toMatchObject({ listed: false, audience: null, videos: [] });
  });

  it('combines the public profile tiles and embed, and gives a current restriction precedence', async () => {
    const url = 'https://www.instagram.com/maya/';
    const cover = 'https://media.cdninstagram.com/cover.jpg';
    const embed = JSON.stringify({ contextJSON: JSON.stringify({ context: { username: 'maya', graphql_media: [
      { shortcode_media: { shortcode: 'Embed01', is_video: true, display_url: cover, play_count: 1234 } },
    ] } }) });
    const page = '<meta property="og:url" content="' + url + '"><meta property="og:type" content="profile">' +
      '<main><a href="/maya/p/Embed01/"><img></a><a href="/maya/reel/Extra01/"><img src="' + cover + '"></a></main>';
    const publicResult = await lookupChannel(url, platforms({ [url]: page, [url + 'embed/']: embed }).fetch);
    expect(publicResult).toMatchObject({ listed: true, videos: [
      { url: url.replace('maya/', 'reel/Extra01/'), coverSource: cover },
      { url: url.replace('maya/', 'reel/Embed01/'), coverSource: cover, views: 1234 },
    ] });
    const gate = '<script type="application/json">{"props":{"gating":{"title":"Restricted profile","description":"You must be 24 years old or over to see this profile."}}}</script>';
    expect(await lookupChannel(url, platforms({ [url]: page + gate, [url + 'embed/']: embed }).fetch))
      .toMatchObject({ profileRestricted: true, listed: false, videos: [] });
  });

  it('reads the signed-out Reels tab past a small embed and keeps unique recent reels and their counters', async () => {
    const root = 'https://www.instagram.com/maya/';
    const ids = Array.from({ length: 34 }, (_, n) => 'Clip' + String(n).padStart(4, '0'));
    const cover = 'https://media.cdninstagram.com/r.jpg';
    const gridOrder = [ids[1]!, ids[0]!, ...ids.slice(6).reverse()];
    const grid = { handle: 'maya', platform: 'instagram', gridOrder, posts: ids.map((id, views) => ({
      id, url: root + 'reel/' + id + '/', cover, views,
    })) };
    const embed = JSON.stringify({ contextJSON: JSON.stringify({ context: { username: 'maya', graphql_media:
      ids.slice(0, 6).map(shortcode => ({ shortcode_media: { shortcode, is_video: true, play_count: 200 } })) } }) });
    const got = await lookupChannel(root + 'reels/', platforms({ [root + 'embed/']: embed }).fetch, undefined, null, Date.now, async () => grid);
    if (!('videos' in got)) throw new Error('lookup failed');
    expect(got.videos).toHaveLength(30);
    expect(got.gridOrder).toEqual(gridOrder);
    expect(got.videos.map(post => post.url)).toEqual(gridOrder.map(id => 'https://www.instagram.com/reel/' + id + '/'));
    expect(got.videos[2]).toMatchObject({ url: 'https://www.instagram.com/reel/Clip0033/', coverSource: cover, views: 33 });
    expect(got.postViews?.Clip0001).toBe(200);
    expect(new Set(got.videos.map(post => post.url)).size).toBe(30);
  });

  it('reads the public Instagram embed with photo posts, reels and their matching covers', async () => {
    const cover = 'https://example.cdninstagram.com/thumb.jpg';
    const media = [true, false, true].map((is_video, at) => ({ shortcode_media: {
      shortcode: ['TestClip1', 'TestPhoto2', 'TestClip1'][at], is_video, display_url: 'https://unrelated.example/pic.jpg',
      display_resources: [{ config_width: 480, src: cover }], edge_media_to_caption: { edges: [{ node: { text: 'The caption' } }] },
    } }));
    const embed = JSON.stringify({ contextJSON: JSON.stringify({ context: { username: 'maya', full_name: 'Maya', followers_count: 6400, graphql_media: media } }) });
    const { fetch } = platforms({ 'https://www.instagram.com/maya/embed/': embed });
    const result = await lookupChannel('https://www.instagram.com/maya/', fetch);
    expect(result).toMatchObject({ listed: true, profile: { handle: '@maya' }, audience: '6.4K followers', videos: [
      { url: 'https://www.instagram.com/reel/TestClip1/', coverSource: cover, title: 'The caption' },
      { url: 'https://www.instagram.com/p/TestPhoto2/', coverSource: cover },
    ] });
  });

  it('reads the latest 30 uploads, enriches them from the feed, and excludes recommendations', async () => {
    const videos = Array.from({ length: 34 }, (_, i) => ({ lockupViewModel: {
      contentId: i === 0 ? 'bbbbbbbbbbb' : String(i).padStart(11, '0'),
      metadata: { lockupMetadataViewModel: { title: { content: 'Clip ' + i }, metadata: { contentMetadataViewModel: {
        metadataRows: [{ metadataParts: [{ accessibilityLabel: '1.2K views' }] }],
      } } } },
    } }));
    const playlist = { contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: {
      sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: videos } }] },
    } } }] } }, sidebar: videos[33] };
    const { fetch } = platforms({
      ['https://www.youtube.com/channel/' + CHANNEL_ID]: CHANNEL_PAGE,
      ['https://www.youtube.com/feeds/videos.xml?channel_id=' + CHANNEL_ID]: FEED,
      ['https://www.youtube.com/playlist?list=UU' + CHANNEL_ID.slice(2) + '&hl=en']: '<script>var ytInitialData = ' + JSON.stringify(playlist) + ';</script>',
    });
    const found = await lookupChannel('https://www.youtube.com/channel/' + CHANNEL_ID, fetch);
    if (!('videos' in found)) throw Error('Expected a channel');
    expect(found.videos).toHaveLength(30);
    expect(found.videos[0]).toMatchObject({ url: 'https://www.youtube.com/shorts/bbbbbbbbbbb', views: 600_000 });
    expect(found.videos[29]).toMatchObject({ title: 'Clip 29', views: 1200 });
  });

  it('tries only the hostname with the icon directory when the public course blocks both requests', async () => {
    const called: string[] = [];
    const read = siteIconReader(async (url, options) => {
      called.push(url);
      if (!url.startsWith('https://www.google.com/')) { options.onAccessDenied?.('browser_verification'); return null; }
      return { url, type: 'image/png', bytes: Buffer.from(PNG.split(',')[1]!, 'base64') };
    });
    expect(await read('https://course.example/promotion/?ref=sample')).toBe(PNG);
    expect(called.at(-1)).toBe('https://www.google.com/s2/favicons?domain=course.example&sz=128');
  });

  it('tries a declared website icon, falls back to the root favicon, and caches the answer', async () => {
    const host = 'https://campus.example';
    const called: string[] = [];
    const icon = siteIconReader(async url => {
      called.push(url);
      const page = url === host + '/course';
      if (!page && !url.endsWith('/favicon.ico')) return null;
      return { url, type: page ? 'text/html' : 'image/png', bytes: page ? Buffer.from('<link rel="icon" href="missing.png">') : Buffer.from(PNG.split(',')[1]!, 'base64') };
    });
    expect(await Promise.all([icon(host + '/course'), icon(host + '/course')])).toEqual([PNG, PNG]);
    expect(called).toEqual([host + '/course', host + '/missing.png', host + '/favicon.ico']);
    expect(await siteIconReader(async () => null, async () => false)(host)).toBeNull();
    const offline = siteIconReader(async url => url.startsWith('https://www.google.com/s2/')
      ? { url, type: 'image/png', bytes: Buffer.from(PNG.split(',')[1]!, 'base64') } : null, async () => true);
    expect(await offline(host)).toBe(PNG);
  });

  it('uses the exact public post page when its embed has no usable cover', async () => {
    const url = 'https://www.instagram.com/reel/Post001/';
    const still = Buffer.from(PNG.split(',')[1]!, 'base64');
    const page = (canonical: string) => '<meta property="og:url" content="' + canonical + '"><meta name="twitter:image" content="https://scontent.cdninstagram.com/post.jpg?a=1&amp;b=2"><meta property="og:title" content="A studio tour">';
    const cover = 'https://scontent.cdninstagram.com/post.jpg?a=1&b=2';
    const { fetch, asked } = platforms({ [url + 'embed/']: '<img class="Avatar" src="https://scontent.cdninstagram.com/avatar.jpg">', [url]: page('https://www.instagram.com/artist/p/Post001/'), [cover]: still });
    expect(await resolveVideo(url, fetch)).toMatchObject({ video: { title: 'A studio tour', thumbnail: PNG } });
    expect(asked).toEqual([url + 'embed/', url, cover]);
    for (const canonical of ['https://www.instagram.com/artist/', 'https://www.instagram.com/p/Another/']) {
      const fallback = platforms({ [url]: page(canonical), [cover]: still });
      expect(await resolveVideo(url, fallback.fetch)).toMatchObject({ video: { thumbnail: null } });
      expect(fallback.asked).not.toContain(cover);
    }
  });

  it('preserves per-post view counts for both main and secondary channels independently of lifetime totals', () => {
    const counts = { Reel007: 15_000, Reel008: 0 };
    const main = { postViews: counts };
    const channel = { url: 'https://www.instagram.com/test/', postViews: counts, lifetimeViews: 40000 };
    expect(parseShowcase({ reach: main, channels: [channel] })).toMatchObject({ ok: true, showcase: { reach: main, channels: [channel] } });
    const tiktok = { postViews: { '7100000000000000000': 105 }, lifetimeViews: 105, lifetimeViewsFromPosts: true };
    expect(parseShowcase({ reach: tiktok, channels: [{ url: 'https://www.tiktok.com/@maya', ...tiktok }] })).toMatchObject({
      ok: true, showcase: { reach: tiktok, channels: [tiktok] },
    });
    expect(parseShowcase({ reach: { postViews: { Reel007: -1 } } }).ok).toBe(false);
  });

  it('reports the minimum age from the media error without taking an unrelated image', async () => {
    const url = 'https://www.instagram.com/reel/Df98wPDtnA5/';
    const props = { page_type: 'MEDIA', failure_reason: 'MA', restricted_age: 24 };
    const payload = { require: [['route', [{ rootView: { resource: { __dr: 'PolarisErrorRoot.react' }, props } }]]] };
    const { fetch, asked } = platforms({ [url]: '<script type="application/json">' + JSON.stringify(payload) + '</script><meta property="og:url" content="' + url + '"><meta property="og:image" content="https://scontent.cdninstagram.com/logo.jpg">' });
    expect(await resolveVideo(url, fetch)).toMatchObject({ minimumAge: 24, video: { thumbnail: null } });
    expect(asked).toEqual([url + 'embed/', url]);
  });

  it('takes an embed cover immediately and falls back to the post when that image expires', async () => {
    const url = 'https://www.instagram.com/p/Post002/';
    const cdn = 'https://photos.cdninstagram.com/';
    const embed = '<img class="EmbeddedMediaImage" src="' + cdn + 'embed.jpg" alt="On stage">';
    const still = Buffer.from(PNG.split(',')[1]!, 'base64');
    const usable = platforms({ [url + 'embed/']: embed, [cdn + 'embed.jpg']: still });
    expect(await resolveVideo(url, usable.fetch)).toMatchObject({ video: { thumbnail: PNG } });
    expect(usable.asked).not.toContain(url);
    const expired = platforms({ [url + 'embed/']: embed, [url]: '<meta property="og:url" content="' + url + '"><meta property="og:image" content="' + cdn + 'fresh.jpg">', [cdn + 'fresh.jpg']: still });
    expect(await resolveVideo(url, expired.fetch)).toMatchObject({ video: { thumbnail: PNG, title: 'On stage' } });
  });

  it('takes a reel or any other link as it is, and refuses what is not a video', async () => {
    const { fetch, asked } = platforms({});
    expect(await resolveVideo('https://www.instagram.com/reel/C8Qk1zJy0aB/?igsh=x', fetch)).toEqual({ ok: true, playable: true, video: { url: 'https://www.instagram.com/reel/C8Qk1zJy0aB/', platform: 'instagram', title: null, thumbnail: null } });
    expect(await resolveVideo('https://club.example.org/events/spring-fair', fetch)).toMatchObject({ ok: true, playable: false, video: { platform: 'other' } });
    expect(asked).toEqual(['https://www.instagram.com/reel/C8Qk1zJy0aB/embed/', 'https://www.instagram.com/reel/C8Qk1zJy0aB/']);
    expect(await resolveVideo('https://www.tiktok.com/@maya', fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
    expect(await resolveVideo(null, fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
  });
});

describe('a podcast’s episodes, from Apple’s public directory', () => {
  const ART = (name: string) => `https://is1-ssl.mzstatic.com/image/thumb/Podcasts1/v4/aa/bb/${name}.jpg/600x600bb.jpg`;
  const lookup = (collectionId: number, name: string, episodes: { id: number; title: string; day: string }[]) => JSON.stringify({
    resultCount: episodes.length + 1,
    results: [
      { wrapperType: 'track', kind: 'podcast', collectionId, collectionName: name, trackCount: 120, artworkUrl600: ART('show') },
      ...episodes.map((episode) => ({
        wrapperType: 'podcastEpisode', kind: 'podcast-episode', collectionId, trackId: episode.id, trackName: episode.title,
        releaseDate: `${episode.day}T09:00:00Z`, trackViewUrl: `https://podcasts.apple.com/us/podcast/a-slug/id${collectionId}?i=${episode.id}&uo=4`, artworkUrl600: ART(`episode-${episode.id}`),
      })),
      { wrapperType: 'podcastEpisode', trackName: 'No address', releaseDate: '2026-01-01T00:00:00Z' },
    ],
  });
  const WEEKLY = [{ id: 1001, title: 'Rent or buy?', day: '2026-11-15' }, { id: 1002, title: 'Budgeting 101', day: '2026-11-08' }, { id: 1003, title: 'Saving', day: '2026-11-01' }];
  const search = (...shows: [number, string][]) => JSON.stringify({ resultCount: shows.length, results: shows.map(([collectionId, collectionName]) => ({ collectionId, collectionName })) });
  const searchFor = (name: string) => `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=${encodeURIComponent(name)}`;
  const lookupFor = (id: number) => `https://itunes.apple.com/lookup?id=${id}&media=podcast&entity=podcastEpisode&limit=200`;

  it('reads a show and its episodes, newest first, each with Apple’s own address and art', () => {
    const show = readAppleLookup(JSON.parse(lookup(555, 'Money Talks', [WEEKLY[2]!, WEEKLY[0]!, WEEKLY[1]!])));
    expect(show).toEqual({
      id: '555',
      name: 'Money Talks',
      art: ART('show'),
      count: 120,
      episodes: [1001, 1002, 1003].map((id, at) => ({
        url: `https://podcasts.apple.com/us/podcast/id555?i=${id}`,
        platform: 'apple',
        title: WEEKLY[at]!.title,
        thumbnail: ART(`episode-${id}`),
        views: null,
        likes: null,
        publishedAt: `${WEEKLY[at]!.day}T09:00:00.000Z`,
      })),
    });
    expect(readAppleLookup({ results: [] })).toBeNull();
    expect(readAppleLookup('nonsense')).toBeNull();
  });

  it('lists a Spotify show’s episodes from Apple, where the same show is surely there', async () => {
    const SHOW = '2MAi0BvDc6GTFvKFPXnkCL';
    const embed = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity: { type: 'episode', id: '7ywcdUyAXA3dNFKU4xjFeY', name: 'Rent or buy?', subtitle: 'Money Talks', releaseDate: { isoString: '2026-11-15T09:00:00Z' } } } } } } })}</script>`;
    // Two shows share the name: the one whose newest episodes include Spotify's latest is the same show.
    const { fetch, asked } = platforms({
      [`https://open.spotify.com/embed/show/${SHOW}`]: embed,
      [searchFor('Money Talks')]: search([111, 'Money Talks'], [555, 'Money talks!'], [999, 'Money Talks Daily']),
      [lookupFor(111)]: lookup(111, 'Money Talks', [{ id: 9, title: 'Something else entirely', day: '2026-11-14' }]),
      [lookupFor(555)]: lookup(555, 'Money Talks', WEEKLY),
    });
    const found = await lookupChannel(`https://open.spotify.com/show/${SHOW}`, fetch, sites({}).web);
    expect(found).toMatchObject({
      platform: 'spotify',
      listed: true,
      suggested: [{ label: 'Episodes', value: '120' }, { label: 'Episodes a week', value: '1' }],
      note: 'Spotify only shows Proovd a show’s latest episode, so these are from Apple Podcasts, where the same show is listed. A Founder hears them in Apple’s player.',
    });
    expect('videos' in found && found.videos.map((video) => [video.platform, video.title])).toEqual([['apple', 'Rent or buy?'], ['apple', 'Budgeting 101'], ['apple', 'Saving']]);
    // Apple's directory, and nowhere else; the show with a different name is never looked up.
    expect(asked.filter((url) => url.includes('itunes.apple.com'))).toEqual([searchFor('Money Talks'), lookupFor(111), lookupFor(555)]);
  });

  it('does not take a show for another because they share a name', async () => {
    const { fetch } = platforms({
      [searchFor('Money Talks')]: search([111, 'Money Talks'], [222, 'Money Talks']),
      [lookupFor(111)]: lookup(111, 'Money Talks', [{ id: 9, title: 'Another show’s episode', day: '2026-11-14' }]),
      [lookupFor(222)]: lookup(222, 'Money Talks', [{ id: 8, title: 'Yet another', day: '2026-11-13' }]),
    });
    expect(await findAppleShow('Money Talks', 'Rent or buy?', fetch)).toBeNull();
    // With no latest episode to tell them by, one show of that name is it; two are not.
    expect(await findAppleShow('Money Talks', null, fetch)).toBeNull();
    const one = platforms({ [searchFor('Money Talks')]: search([111, 'Money Talks']), [lookupFor(111)]: lookup(111, 'Money Talks', WEEKLY) });
    expect((await findAppleShow('Money Talks', null, one.fetch))?.id).toBe('111');
  });

  it('lists an Apple Podcasts show from its own link, and reads one episode from its link', async () => {
    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const { fetch } = platforms({ [lookupFor(555)]: lookup(555, 'Money Talks', WEEKLY), [ART('show')]: picture });
    const found = await lookupChannel('https://podcasts.apple.com/us/podcast/money-talks/id555', fetch, sites({}).web);
    expect(found).toMatchObject({ platform: 'apple', listed: true, profile: { handle: null, name: 'Money Talks', photo: `data:image/png;base64,${picture.toString('base64')}` }, note: null });
    expect('videos' in found && found.videos).toHaveLength(3);
    // An episode's own link is told apart from its show's.
    expect(await lookupChannel('https://podcasts.apple.com/us/podcast/a-slug/id555?i=1002', fetch, sites({}).web)).toMatchObject({ ok: false, message: 'That is the address of one episode.' });
    expect(await resolveVideo('https://podcasts.apple.com/gb/podcast/a-slug/id555?i=1002&uo=4', fetch)).toEqual({
      ok: true,
      playable: true,
      video: { url: 'https://podcasts.apple.com/gb/podcast/id555?i=1002', platform: 'apple', title: null, thumbnail: null },
    });
    expect(await resolveVideo('https://podcasts.apple.com/us/podcast/a-slug/id555?i=1002', fetch)).toEqual({
      ok: true,
      playable: true,
      video: { url: 'https://podcasts.apple.com/us/podcast/id555?i=1002', platform: 'apple', title: 'Budgeting 101', thumbnail: ART('episode-1002') },
    });
  });
});

describe('a podcast’s episodes, from Spotify’s Web API with Proovd’s own key', () => {
  const SHOW = '2MAi0BvDc6GTFvKFPXnkCL';
  /** Spotify's own picture of a show or episode: 40 hex digits on i.scdn.co. */
  const still = (tail: string) => `https://i.scdn.co/image/ab67656300005f1f${tail.padStart(24, '0')}`;
  const LARGE = `https://i.scdn.co/image/ab6765630000ba8a${'9'.repeat(24)}`;
  const SHOWN: SpotifyShow = {
    id: SHOW,
    name: 'Money Talks',
    art: [LARGE, still('999')],
    still: still('999'),
    count: 441,
    episodes: [
      { id: '7ywcdUyAXA3dNFKU4xjFeY', title: 'Rent or buy?', releasedAt: '2026-11-15T00:00:00.000Z', art: still('1') },
      { id: '1Ii04MZEAoxLdHnjRtd5cG', title: 'Budgeting 101', releasedAt: '2026-11-08T00:00:00.000Z', art: null },
      { id: '4rOoJ6Egrf8K2IrywzwOMk', title: 'Saving', releasedAt: '2026-11-01T00:00:00.000Z', art: still('3') },
    ],
  };
  /** A stand-in for Spotify's Web API: answers every show with what it is told to, and says which were asked for. */
  const api = (answer: SpotifyAnswer): { spotify: SpotifyApi; shows: string[] } => {
    const shows: string[] = [];
    return {
      shows,
      spotify: {
        show: async (id) => {
          shows.push(id);
          return answer;
        },
      },
    };
  };
  const EMBED = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity: { type: 'episode', id: '7ywcdUyAXA3dNFKU4xjFeY', name: 'Rent or buy?', subtitle: 'Money Talks', releaseDate: { isoString: '2026-11-15T09:00:00Z' } } } } } } })}</script>`;
  const ART = (name: string) => `https://is1-ssl.mzstatic.com/image/thumb/Podcasts1/v4/aa/bb/${name}.jpg/600x600bb.jpg`;
  const searchFor = (name: string) => `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=${encodeURIComponent(name)}`;
  const lookupFor = (id: number) => `https://itunes.apple.com/lookup?id=${id}&media=podcast&entity=podcastEpisode&limit=200`;
  const APPLE = JSON.stringify({
    results: [
      { wrapperType: 'track', kind: 'podcast', collectionId: 555, collectionName: 'Money Talks', trackCount: 120, artworkUrl600: ART('show') },
      { wrapperType: 'podcastEpisode', trackName: 'Rent or buy?', releaseDate: '2026-11-15T09:00:00Z', trackViewUrl: 'https://podcasts.apple.com/us/podcast/a-slug/id555?i=1001', artworkUrl600: ART('episode-1001') },
    ],
  });

  it('reads only a Spotify-specific listener figure disclosed by the publisher, even when episodes come from Apple', async () => {
    const url = 'https://open.spotify.com/show/' + SHOW;
    const description = 'Our podcast reaches over 12,500 monthly listeners on Spotify.';
    const { spotify } = api({ ok: true, show: { ...SHOWN, description } });
    expect(await lookupChannel(url, platforms({}).fetch, nowhere, spotify)).toMatchObject({ audience: '12,500+ monthly listeners' });
    const page = '<meta property="og:url" content="' + url + '"><meta property="og:description" content="' + description + '">';
    const embed = 'https://open.spotify.com/embed/show/' + SHOW;
    const entries = { [embed]: EMBED, [searchFor('Money Talks')]: APPLE, [lookupFor(555)]: APPLE };
    expect(await lookupChannel(url, platforms({ ...entries, [url]: page }).fetch)).toMatchObject({ audience: '12,500+ monthly listeners', videos: [{ platform: 'apple' }] });
    for (const other of ['We have 12,500 monthly listeners across platforms.', 'Our podcast has 12,500 monthly plays on Spotify.',
      'Our guest has 12,500 monthly listeners on Spotify.', 'Our podcast has 12,500 monthly listeners on Spotify and Apple.']) {
      expect(await lookupChannel(url, platforms({ ...entries, [url]: page.replace(description, other) }).fetch)).toMatchObject({ audience: null });
    }
    expect(await lookupChannel(url, platforms({ [url]: page.replace(SHOW, '7ywcdUyAXA3dNFKU4xjFeY') }).fetch)).toMatchObject({ audience: null });
  });

  it('lists a show’s episodes from Spotify itself, to play in Spotify’s player, and asks nobody else', async () => {
    const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
    const { fetch, asked } = platforms({ [LARGE]: picture });
    const { spotify, shows } = api({ ok: true, show: SHOWN });
    const found = await lookupChannel(`https://open.spotify.com/show/${SHOW}?si=c1c3fc3eed32446c`, fetch, nowhere, spotify);
    const episode = (id: string, title: string, thumbnail: string, publishedAt: string) => ({ url: `https://open.spotify.com/episode/${id}`, platform: 'spotify', title, thumbnail, views: null, likes: null, publishedAt });
    expect(found).toEqual({
      platform: 'spotify',
      listed: true,
      videos: [
        episode('7ywcdUyAXA3dNFKU4xjFeY', 'Rent or buy?', still('1'), '2026-11-15T00:00:00.000Z'),
        // An episode with no art of its own has the show's.
        episode('1Ii04MZEAoxLdHnjRtd5cG', 'Budgeting 101', still('999'), '2026-11-08T00:00:00.000Z'),
        episode('4rOoJ6Egrf8K2IrywzwOMk', 'Saving', still('3'), '2026-11-01T00:00:00.000Z'),
      ],
      suggested: [{ label: 'Episodes', value: '441' }, { label: 'Episodes a week', value: '1' }],
      audience: null,
      // Their picture is the show's art, the largest Spotify names, held as a picture of its own.
      profile: { handle: null, name: 'Money Talks', photo: `data:image/png;base64,${picture.toString('base64')}` },
      sitePictures: [],
      posts: [],
      feed: null,
      note: null,
    });
    expect(shows).toEqual([SHOW]);
    // Only the show's art is fetched: not Spotify's embed, and not Apple's directory.
    expect(asked).toEqual([LARGE]);

    // What Admin chooses from that list is kept with Spotify's own still, and only Spotify's.
    const kept = parseShowcase({ videos: ['videos' in found ? found.videos[0] : null] });
    expect(kept).toMatchObject({ ok: true, showcase: { videos: [{ url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify', thumbnail: still('1') }] } });
    expect(parseShowcase({ videos: [{ url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', thumbnail: `https://i.scdn.co.example.org/image/${'a'.repeat(40)}` }] })).toMatchObject({ ok: false, code: 'invalid_value' });
  });

  it('lists them from Apple as before, and says why, when Spotify turns Proovd’s key down', async () => {
    const { spotify } = api({ ok: false, why: 'Spotify turned Proovd’s key down (“Active premium subscription required for the owner of the app”)' });
    const { fetch } = platforms({ [`https://open.spotify.com/embed/show/${SHOW}`]: EMBED, [searchFor('Money Talks')]: JSON.stringify({ results: [{ collectionId: 555, collectionName: 'Money Talks' }] }), [lookupFor(555)]: APPLE });
    const found = await lookupChannel(`https://open.spotify.com/show/${SHOW}`, fetch, nowhere, spotify);
    expect(found).toMatchObject({
      platform: 'spotify',
      listed: true,
      videos: [{ url: 'https://podcasts.apple.com/us/podcast/id555?i=1001', platform: 'apple', title: 'Rent or buy?' }],
      note: 'These are from Apple Podcasts, where the same show is listed, because Spotify turned Proovd’s key down (“Active premium subscription required for the owner of the app”). A Founder hears them in Apple’s player.',
    });

    // Where Apple has no such show either, the latest episode alone is listed, and why is said.
    const alone = await lookupChannel(`https://open.spotify.com/show/${SHOW}`, platforms({ [`https://open.spotify.com/embed/show/${SHOW}`]: EMBED }).fetch, nowhere, api({ ok: false, why: 'Spotify did not answer' }).spotify);
    expect(alone).toMatchObject({
      platform: 'spotify',
      listed: true,
      videos: [{ url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify', title: 'Rent or buy?' }],
      note: 'Only the show’s latest episode could be read, because Spotify did not answer, and Proovd could not find the same show on Apple Podcasts. For more, paste each episode’s own address below.',
    });
  });
});

describe('what is written on a picture', () => {
  it('keeps each picture’s words with its picture, whatever was sent beside them', () => {
    const other = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDK+mmHwAAAABJRU5ErkJggg==';
    const parsed = parseShowcase({
      // The same picture twice is one picture, and the words sent with the second go with it, not with the next.
      pictures: [PNG, PNG, other],
      pictureCrops: [null, { fit: 'cover', x: 95, y: 50, zoom: 150 }, { fit: 'cover', x: 10, y: 35, zoom: 130 }],
      captions: ['  The club’s   1st meeting ', 'lost with its picture', `${'word '.repeat(160)}`, 'for no picture'],
    });
    if (!parsed.ok) throw new Error(parsed.message);
    // The first picture keeps the words sent with it, tidied; the copy of it, and its words, are gone.
    expect(parsed.showcase.pictures[0]).toBe(PNG);
    expect(parsed.showcase.pictureCrops).toEqual([null, { fit: 'cover', x: 10, y: 35, zoom: 130 }]);
    expect(parseShowcase({ pictures: [PNG], pictureCrops: [{ fit: 'cover', x: 501, y: 50, zoom: 130 }] })).toMatchObject({ ok: false });
    expect(parsed.showcase.captions?.[0]).toBe('The club’s 1st meeting');
    expect(parsed.showcase.captions).toHaveLength(parsed.showcase.pictures.length);
    expect(parsed.showcase.captions?.[1]).toHaveLength(shared.SHOWCASE_LIMITS.caption);
    expect(parsed.showcase.captions).not.toContain('lost with its picture');
    // No words sent: every picture has none.
    expect(parseShowcase({ pictures: [PNG] })).toMatchObject({ ok: true, showcase: { pictures: [PNG], captions: [''] } });
  });
});

describe('community messages and other platforms', () => {
  it('keeps up to three messages, each with where it was posted and its words, and refuses what it cannot show', () => {
    const parsed = parseShowcase({
      messages: [
        { community: 'discord', text: '  @all new finance tool  just released \r\n\r\n\r\n\r\nand you all get a discount  ', username: '  @maya ', photo: PNG, url: '' },
        // The same message twice is one message.
        { community: 'discord', text: '@all new finance tool just released\n\nand you all get a discount' },
        { community: 'x', text: 'just setting up my twttr', username: '@jack', url: 'https://x.com/jack/status/20' },
      ],
    });
    expect(parsed).toMatchObject({
      ok: true,
      showcase: {
        messages: [
          // Its words keep their line breaks, without the space around them; a picture is kept as one.
          { community: 'discord', text: '@all new finance tool just released\n\nand you all get a discount', username: '@maya', photo: PNG, url: null },
          { community: 'x', text: 'just setting up my twttr', username: '@jack', photo: null, url: 'https://x.com/jack/status/20' },
        ],
      },
    });
    const refused = (messages: unknown) => {
      const read = parseShowcase({ messages });
      return read.ok ? 'accepted' : read.code;
    };
    expect(refused([{ community: 'myspace', text: 'Hello' }])).toBe('invalid_value');
    expect(refused([{ community: 'discord', text: '   ' }])).toBe('invalid_value');
    expect(refused([{ community: 'discord', text: 'Hello', photo: 'https://elsewhere.example/me.jpg' }])).toBe('invalid_value');
    expect(refused([{ community: 'x', text: 'Hello', url: 'javascript:alert(1)' }])).toBe('invalid_value');
    expect(refused(['a', 'b', 'c', 'd'].map((text) => ({ community: 'reddit', text })))).toBe('out_of_range');
    // A long one is kept as far as the record holds.
    const long = parseShowcase({ messages: [{ community: 'reddit', text: 'word '.repeat(400) }] });
    expect(long.ok && long.showcase.messages[0]!.text.length).toBe(600);
  });

  it('keeps every channel type, each read from its own link', () => {
    const parsed = parseShowcase({
      channels: [
        { platform: 'youtube', url: ' tiktok.com/@maya ', audience: ' 1.2M  followers ' },
        { url: 'https://x.com/maya', handle: '@maya' },
        { url: 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL' },
        // The same link twice is one platform, and a row left empty is no platform.
        { url: 'https://x.com/maya' },
        { url: '', audience: '' },
      ],
    });
    expect(parsed).toMatchObject({
      ok: true,
      showcase: {
        channels: [
          // The platform is the link's own, never the one sent.
          { platform: 'tiktok', url: 'https://tiktok.com/@maya', handle: null, audience: '1.2M followers' },
          { platform: 'x', url: 'https://x.com/maya', handle: '@maya', audience: null },
          { platform: 'podcast', url: 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL', handle: null, audience: null },
        ],
      },
    });
    const refused = (channels: unknown) => {
      const read = parseShowcase({ channels });
      return read.ok ? 'accepted' : read.code;
    };
    expect(refused([{ url: 'not an address', audience: '5K' }])).toBe('invalid_value');
    expect(refused([{ audience: '5K followers' }])).toBe('invalid_value');
    const accounts = Array.from({ length: 24 }, (_, i) => ({ url: `https://www.youtube.com/@account${i}` }));
    const saved = parseShowcase({ channels: accounts });
    expect(saved.ok && saved.showcase.channels.map(channel => channel.url)).toEqual(accounts.map(channel => channel.url));
    for (const [address, platform] of [['https://www.youtube.com/@maya', 'youtube'], ['twitch.tv/maya', 'twitch'], ['https://kick.com/maya', 'kick'], ['https://www.reddit.com/r/money', 'reddit'], ['https://discord.gg/abc', 'discord'], ['https://podcasts.apple.com/us/podcast/id555', 'podcast'], ['https://mayaspeaks.example', 'website']] as const) {
      expect(shared.channelPlatformOf(address), address).toBe(platform);
      expect(restated.channelPlatformOf(address), address).toBe(platform);
    }
    expect(shared.channelPlatformOf('javascript:alert(1)')).toBeNull();
    expect(restated.SHOWCASE_COMMUNITIES).toEqual(shared.SHOWCASE_COMMUNITIES);
    expect(restated.COMMUNITY_NAMES).toEqual(shared.COMMUNITY_NAMES);
    expect(restated.CHANNEL_PLATFORMS).toEqual(shared.CHANNEL_PLATFORMS);
  });

  it('reads a post on X from its link: its words and who posted it, from what X hands over', async () => {
    const oembed = (url: string) => `https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(url)}`;
    const { fetch, asked } = platforms({
      [oembed('https://x.com/jack/status/20')]: JSON.stringify({
        author_name: 'jack',
        author_url: 'https://x.com/jack',
        html: '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">just setting up my twttr &amp; more<br>second line <a href="https://t.co/x">pic.x.com/abc</a></p>&mdash; jack (@jack) <a href="https://x.com/jack/status/20">March 21, 2006</a></blockquote>',
      }),
    });
    // Whatever tracking or older address it was pasted with, only its plain one is handed to X.
    expect(await readXPost('https://twitter.com/jack/status/20?s=20&t=abc', fetch)).toEqual({
      ok: true,
      message: { community: 'x', text: 'just setting up my twttr & more\nsecond line pic.x.com/abc', username: '@jack', photo: null, url: 'https://x.com/jack/status/20' },
    });
    expect(asked).toEqual(['https://api.fxtwitter.com/2/status/20', oembed('https://x.com/jack/status/20')]);
    // A post X does not hand over says so; anything that is not a post is asked of nobody.
    expect(await readXPost('https://x.com/jack/status/21', fetch)).toMatchObject({ ok: false, code: 'unreadable' });
    const before = asked.length;
    expect(await readXPost('https://x.com/jack', fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
    expect(await readXPost('https://evil.example/jack/status/20', fetch)).toMatchObject({ ok: false, code: 'invalid_value' });
    expect(asked).toHaveLength(before);
  });

  it('imports the avatar and ordered attachments of a media-only X post and keeps them when saved', async () => {
    const photo = 'https://pbs.twimg.com/media/camera.jpg';
    const poster = 'https://pbs.twimg.com/media/still.jpg';
    const video = 'https://video.twimg.com/clip.mp4';
    const gif = 'https://video.twimg.com/loop.mp4';
    const avatar = 'https://pbs.twimg.com/profile_images/maya.jpg';
    const { fetch, asked } = platforms({ 'https://api.fxtwitter.com/2/status/321': JSON.stringify({ status: {
      id: '321', author: { screen_name: 'maya', avatar_url: avatar }, text: '', media: { all: [
        { type: 'photo', url: photo, altText: 'A camera' },
        { type: 'video', url: 'https://video.twimg.com/clip.m3u8', thumbnail_url: poster, formats: [{ container: 'mp4', url: video }] },
        { type: 'gif', url: gif }, { type: 'photo', url: 'https://example.org/untrusted.jpg' },
      ] },
    } }) });
    const imported = await readXPost('https://x.com/i/web/status/321', fetch);
    const message = { community: 'x', text: '', url: 'https://x.com/maya/status/321', photo: avatar, username: '@maya', media: [
      { type: 'photo', url: photo, alt: 'A camera' }, { type: 'video', url: video, poster }, { type: 'gif', url: gif },
    ] };
    expect(imported).toEqual({ ok: true, message });
    expect(asked).toHaveLength(1);
    expect(parseShowcase({ messages: [message] })).toMatchObject({ ok: true, showcase: { messages: [message] } });
    expect(parseShowcase({ messages: [{ ...message, media: [{ type: 'video', url: 'https://example.org/movie.mp4' }] }] })).toMatchObject({ ok: false });
  });

  it('keeps an affiliate’s post on X whole for its card, with the post it quotes (2026-12-02)', async () => {
    // The owner: "this is not the X posts format ... a link with a quote tweet should also get the quote tweet in it".
    const riley = 'https://pbs.twimg.com/profile_images/riley_200x200.jpg';
    const muhammad = 'https://pbs.twimg.com/profile_images/muhammad_200x200.jpg';
    const poster = 'https://pbs.twimg.com/amplify_video_thumb/1/img/jeep.jpg';
    const video = 'https://video.twimg.com/amplify_video/1/vid/avc1/1920x1080/jeep.mp4';
    const { fetch, asked } = platforms({ 'https://api.fxtwitter.com/2/status/900': JSON.stringify({ status: {
      id: '900', text: 'Mo sent me this video last night to watch...', created_timestamp: 1796149062,
      replies: 14, reposts: 12, likes: 421, bookmarks: 337, views: 40676,
      author: { name: 'Riley Brown', screen_name: 'rileybrown', avatar_url: riley, verification: { verified: true } },
      media: [],
      quote: {
        id: '899', text: 'Claude took over my 1994 Jeep.', created_at: 'Tue Dec 01 18:13:36 +0000 2026',
        author: { name: 'Muhammad', screen_name: 'zulali', avatar_url: muhammad, verification: { verified: true } },
        media: { all: [{ type: 'video', url: video, thumbnail_url: poster }] },
      },
    } }) });
    const kept = await readKeptXPost('https://x.com/rileybrown/status/900?s=20', fetch);
    expect(kept).toEqual({
      author: { name: 'Riley Brown', handle: 'rileybrown', photo: riley, verified: true },
      text: 'Mo sent me this video last night to watch...',
      media: [],
      postedAt: '2026-12-01T18:17:42.000Z',
      url: 'https://x.com/rileybrown/status/900',
      quote: {
        author: { name: 'Muhammad', handle: 'zulali', photo: muhammad, verified: true },
        text: 'Claude took over my 1994 Jeep.',
        media: [{ type: 'video', url: video, poster }],
        postedAt: '2026-12-01T18:13:36.000Z',
        url: 'https://x.com/zulali/status/899',
      },
      // Its counts, as X showed them when it was read: drawn under it as X draws its own.
      stats: { replies: 14, reposts: 12, likes: 421, bookmarks: 337, views: 40676 },
    });
    expect(asked).toEqual(['https://api.fxtwitter.com/2/status/900']);
    // Its picture where one is wanted is its own attachment's, or here its quote's: never its author's.
    expect(xPostStill(kept)).toBe(poster);
    // As kept and read back, it is the same; anything else held there is not one.
    expect(keptXPost(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    expect(keptXPost({ title: 'Riley Brown (@rileybrown) on X' })).toBeNull();
    // A post X will not hand over, and an address that is not a post's, keep nothing.
    expect(await readKeptXPost('https://x.com/rileybrown/status/901', fetch)).toBeNull();
    expect(await readKeptXPost('https://x.com/rileybrown', fetch)).toBeNull();
    // Its page is never read as writing: its title is only who posted it.
    let read = 0;
    const web: WebGet = async () => { read += 1; return { ok: false, status: 404, url: '', text: async () => '', bytes: async () => Buffer.alloc(0), headers: { get: () => null } } as never; };
    expect(await readPostArticle('https://x.com/rileybrown/status/900', web)).toBeNull();
    expect(read).toBe(0);
  });

  it('reads a podcast episode for its card: title, show and length from Spotify, its whole sound from Apple (2026-12-02)', async () => {
    // The owner: "remove the title and caption and grab them automatically from spotify and make sure has the min time",
    // and "I just need the outside thing to have a play button and that plays or stops the pod".
    const embed = (entity: Record<string, unknown>) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } })}</script></html>`;
    const title = 'Why Leibniz Couldn’t Find the Mind Inside the Mill (Joscha Bach)';
    const lookup = (id: number) => JSON.stringify({ results: [
      { wrapperType: 'track', kind: 'podcast', collectionId: id, collectionName: 'Machine Learning Street Talk (MLST)', artworkUrl600: 'https://is1-ssl.mzstatic.com/show.jpg' },
      { wrapperType: 'podcastEpisode', trackId: 1000799321705, trackName: 'An older one', episodeUrl: 'https://traffic.megaphone.fm/OLD.mp3', trackTimeMillis: 60_000 },
      { wrapperType: 'podcastEpisode', trackId: 1000799321706, trackName: 'Why Leibniz Couldn\'t Find the Mind Inside the Mill (Joscha Bach)', episodeUrl: 'https://traffic.megaphone.fm/APO2351435168.mp3', trackTimeMillis: 5_827_000, collectionName: 'Machine Learning Street Talk (MLST)', releaseDate: '2026-11-02T04:43:00Z', artworkUrl600: 'https://is1-ssl.mzstatic.com/episode.jpg' },
    ] });
    const { fetch, asked } = platforms({
      'https://open.spotify.com/embed/episode/10ouih7wN75AzKoRoefOWD': embed({
        type: 'episode', name: title, subtitle: 'Machine Learning Street Talk (MLST)', duration: 5_827_447, releaseDate: { isoString: '2026-11-02T04:43:00Z' },
        visualIdentity: { image: [{ url: 'https://image-cdn-ak.spotifycdn.com/small', maxWidth: 64 }, { url: 'https://image-cdn-ak.spotifycdn.com/large', maxWidth: 640 }] },
        audioPreview: { url: 'https://p.scdn.co/mp3-preview/half-a-minute.mp3' },
      }),
      ['https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=' + encodeURIComponent('Machine Learning Street Talk (MLST)')]: JSON.stringify({ results: [
        { collectionId: 99, collectionName: 'Machine Learning Street Talk Clips' },
        { collectionId: 1510472996, collectionName: 'Machine Learning Street Talk (MLST)' },
      ] }),
      'https://itunes.apple.com/lookup?id=1510472996&media=podcast&entity=podcastEpisode&limit=200': lookup(1510472996),
    });
    // Its words and length are Spotify's; its whole sound is the show's own, never Spotify's half-minute preview.
    expect(await readKeptEpisode('https://open.spotify.com/episode/10ouih7wN75AzKoRoefOWD?si=kb0d0xo', fetch)).toEqual({
      title, show: 'Machine Learning Street Talk (MLST)', seconds: 5827, art: 'https://image-cdn-ak.spotifycdn.com/large',
      releasedAt: '2026-11-02T04:43:00.000Z', audio: 'https://traffic.megaphone.fm/APO2351435168.mp3',
    });
    // Only the show of exactly its name is looked up.
    expect(asked.filter(url => url.includes('/lookup?'))).toEqual(['https://itunes.apple.com/lookup?id=1510472996&media=podcast&entity=podcastEpisode&limit=200']);
    // An Apple link is read from Apple alone, by the episode it names.
    const apple = platforms({ 'https://itunes.apple.com/lookup?id=1510472996&media=podcast&entity=podcastEpisode&limit=200': lookup(1510472996) });
    expect(await readKeptEpisode('https://podcasts.apple.com/us/podcast/mlst/id1510472996?i=1000799321705', apple.fetch)).toMatchObject({ title: 'An older one', seconds: 60, audio: 'https://traffic.megaphone.fm/OLD.mp3' });
    // A show's link, or anything else, is not an episode: nobody is asked.
    const none = platforms({});
    expect(await readKeptEpisode('https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL', none.fetch)).toBeNull();
    expect(none.asked).toEqual([]);
  });

  it('reads how many read a blog only where its own page says so', () => {
    expect(readStatedAudience('<script src="https://substackcdn.com/x.js"></script><div class="publication-meta">Over 1,200,000 subscribers</div>', 'https://www.lennysnewsletter.com/')).toBe('1.2M subscribers');
    expect(readStatedAudience('<link href="https://substackcdn.com/x.css"> · <!-- -->Over 466,000 subscribers</div>', 'https://www.noahpinion.blog/')).toBe('466K subscribers');
    expect(readStatedAudience('<a href="/followers">62K followers</a>', 'https://medium.com/@karpathy')).toBe('62K followers');
    // A writer who hid the number, and any other site that happens to use the word, say nothing.
    expect(readStatedAudience('<script src="https://substackcdn.com/x.js"></script><a>See subscribers</a>', 'https://www.astralcodexten.com/')).toBeNull();
    expect(readStatedAudience('<p>Over 9,000 subscribers</p>', 'https://mayaspeaks.example/')).toBeNull();
  });
});

/* A post handed in is not always one video's address (2026-11-20, `live/post-stills.ts`): the owner's campaign had a
   YouTube channel's address and a blog's page, and both drew as empty frames on the Founder's homepage. */
describe('a post’s still, where the post is not one video', () => {
  const picture = Buffer.from(PNG.split(',')[1]!, 'base64');
  const animation = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  const offline = platforms({}).fetch;

  it('gives a channel’s own address its newest video’s picture, and none where the channel cannot be read', async () => {
    const { fetch } = platforms({
      'https://www.youtube.com/@veritasium': CHANNEL_PAGE,
      [`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`]: FEED,
    });
    expect(await readPostStill('https://www.youtube.com/@veritasium', fetch, nowhere)).toBe('https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg');
    expect(await readPostStill('https://www.youtube.com/@nobody', offline, nowhere)).toBeNull();
  });

  it('gives a page on the web the picture it chose to be shown by, held as the picture itself', async () => {
    const { web, asked } = sites({
      'https://club.example.org/week-zero.html': {
        type: 'text/html',
        body: '<html><head><title>Week Zero</title><meta property="og:image" content="https://club.example.org/uploads/week-zero.png"></head><body><article><p>We raised money for a week.</p><img src="/uploads/second.png"></article></body></html>',
      },
      'https://club.example.org/uploads/week-zero.png': { type: 'image/png', body: picture },
    });
    expect(await readPostStill('https://club.example.org/week-zero.html', offline, web)).toBe(PNG);
    // The page, then the one picture: nothing else on it is fetched once one is held.
    expect(asked).toEqual(['https://club.example.org/week-zero.html', 'https://club.example.org/uploads/week-zero.png']);
  });

  it('passes over a picture it cannot hold for the next on the page, and keeps none where there is nothing to show', async () => {
    const { web } = sites({
      'https://club.example.org/moving.html': { type: 'text/html', body: '<html><body><img src="/uploads/spinner.gif"><img src="/uploads/gone.png"><img src="/uploads/photo.png"></body></html>' },
      'https://club.example.org/uploads/spinner.gif': { type: 'image/gif', body: animation },
      'https://club.example.org/uploads/photo.png': { type: 'image/png', body: picture },
      'https://club.example.org/words.html': { type: 'text/html', body: '<html><body><article><p>Only words here.</p></article></body></html>' },
      'https://club.example.org/file.pdf': { type: 'application/pdf', body: '%PDF-1.4' },
    });
    // An animation is not a still, and a picture that does not answer is not one either: the third is.
    expect(await readPostStill('https://club.example.org/moving.html', offline, web)).toBe(PNG);
    expect(await readPostStill('https://club.example.org/words.html', offline, web)).toBeNull();
    expect(await readPostStill('https://club.example.org/file.pdf', offline, web)).toBeNull();
    expect(await readPostStill('https://club.example.org/not-there.html', offline, web)).toBeNull();
  });
});

/* A post that is a page of writing is kept as words to read (2026-11-20, `live/post-stills.ts`): the owner asked for
   a blog post to be shown as a readable article. A page that names no place for its writing is read whole, menus
   and all, as their own campaign's was. */
describe('a post that is writing, kept as words to read', () => {
  const said = 'The title honors one of the goals of the fund: to bring the number of children who die of causes that can be prevented down to zero, one week at a time, with everyone on campus taking a part in it.';
  const menu = ['Who We Are', 'Executive Board', 'Fundraising and Advocacy', 'Upcoming Events', 'Contact Us'].map((text) => ({ kind: 'bullet' as const, text }));

  it('drops a page’s menus and its repeated title, and keeps what there is to read', () => {
    const kept = tidyArticle({
      title: 'Week Zero',
      site: 'Believe in Zero',
      publishedAt: null,
      cut: false,
      body: [...menu, { kind: 'heading', text: 'week zero' }, { kind: 'heading', text: 'Week Zero' }, { kind: 'paragraph', text: said }, ...menu],
    });
    expect(kept).toEqual({ title: 'Week Zero', site: 'Believe in Zero', publishedAt: null, cut: false, body: [{ kind: 'paragraph', text: said }] });
  });

  it('takes a menu said once from the page’s head and foot, and leaves a list that is part of the writing', () => {
    const list = [
      { kind: 'bullet' as const, text: 'Bring a friend along on Monday, and tell them why it matters to you.' },
      { kind: 'bullet' as const, text: 'Short one' },
    ];
    const kept = tidyArticle({
      title: 'Week Zero',
      site: null,
      publishedAt: '2026-11-01T00:00:00.000Z',
      cut: true,
      body: [...menu.slice(0, 3), { kind: 'paragraph', text: said }, ...list, { kind: 'paragraph', text: 'See you there.' }, ...menu.slice(2)],
    });
    expect(kept?.body).toEqual([{ kind: 'paragraph', text: said }, ...list, { kind: 'paragraph', text: 'See you there.' }]);
    expect(kept).toMatchObject({ publishedAt: '2026-11-01T00:00:00.000Z', cut: true });
  });

  it('keeps nothing where there is nothing to read', () => {
    expect(tidyArticle({ title: 'Home', site: null, publishedAt: null, cut: false, body: [...menu, { kind: 'paragraph', text: 'Welcome.' }] })).toBeNull();
    expect(tidyArticle({ title: 'Home', site: null, publishedAt: null, cut: false, body: menu })).toBeNull();
    expect(tidyArticle({ title: 'Home', site: null, publishedAt: null, cut: false, body: [] })).toBeNull();
  });

  it('reads the writing only of a page on the web, never of a video or a channel', async () => {
    const { web, asked } = sites({
      'https://club.example.org/week-zero.html': {
        type: 'text/html',
        body: `<html><head><title>Week Zero</title></head><body><article><h1>Week Zero</h1><p>${said}</p><p>${said}</p></article></body></html>`,
      },
    });
    const read = await readPostArticle('https://club.example.org/week-zero.html', web);
    expect(read).toMatchObject({ title: 'Week Zero', cut: false, body: [{ kind: 'paragraph', text: said }, { kind: 'paragraph', text: said }] });
    expect(await readPostArticle('https://youtu.be/dQw4w9WgXcQ', web)).toBeNull();
    expect(await readPostArticle('https://www.youtube.com/@veritasium', web)).toBeNull();
    expect(await readPostArticle('https://www.tiktok.com/@maya/video/7137423965982592302', web)).toBeNull();
    // A page that does not answer has none; only pages were ever asked for.
    expect(await readPostArticle('https://club.example.org/gone.html', web)).toBeNull();
    expect(asked).toEqual(['https://club.example.org/week-zero.html', 'https://club.example.org/gone.html']);
  });
});

it('keeps a feedless newsletter edition with its cover and date if the article is unavailable', async () => {
  const home = 'https://publisher.example/';
  const date = '2026-11-20T10:00:00Z';
  const record = 'a:' + JSON.stringify({ articles: [{ slug: 'issue-one', title: 'Issue One', publishDate: date }] }) + '\n';
  const html = '<header><a href="/" aria-label="Homepage"><svg viewBox="0 0 20 20"><circle r="8"/></svg></a></header>' +
    '<a href="/articles/issue-one"><img src="/cover.jpg"><h3>Issue One</h3><span>5 minutes</span></a>' +
    '<script>self.__next_f.push(' + JSON.stringify([1, record]) + ')</script>';
  const { web } = sites({ [home]: { type: 'text/html', body: html } });
  const found = await lookupChannel(home, platforms({}).fetch, web);
  expect(found).toMatchObject({ publicationLogo: expect.stringMatching(/^data:image\/svg\+xml;base64,/),
    posts: [{ url: home + 'articles/issue-one', title: 'Issue One', publishedAt: new Date(date).toISOString(), cover: home + 'cover.jpg' }] });
  const saved = parseShowcase({posts:[{url: home + 'articles/issue-one', title:'Issue One', publishedAt: date, body:[], cut:true}]});
  expect(saved.ok && saved.showcase.posts[0]).toMatchObject({title:'Issue One', body:[], publishedAt: new Date(date).toISOString()});
});
