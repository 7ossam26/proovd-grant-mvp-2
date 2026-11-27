import { createHash, webcrypto } from 'node:crypto';
import { EMPTY_SHOWCASE } from '@proovd/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { originalShowcasePicture } from '../photo.js';
import * as compression from '../../../lib/uploadCompression.js';
import { prepareVideoThumbnail, setAffiliateShowcase } from './api.js';

afterEach(() => vi.unstubAllGlobals());

it('uploads a local MP4 before saving its title and playback address', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const ref = '/api/affiliate-showcase/videos/id/hash';
  const request = vi.fn(async (_path: string, _init: RequestInit) => new Response('{}'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ src: ref, url: '/upload', requiredHeaders: { 'content-type': 'video/mp4' } })));
  vi.stubGlobal('fetch', request);
  const video = { platform: 'other' as const, title: 'Lesson', thumbnail: null, url: 'data:video/mp4;base64,AQID' };
  await setAffiliateShowcase('id', { ...EMPTY_SHOWCASE, videos: [video] });
  expect(request.mock.calls[0]![0]).toMatch(/\/showcase\/videos$/);
  expect(Array.from(request.mock.calls[1]![1].body as Uint8Array)).toEqual([1, 2, 3]);
  expect(JSON.parse(String(request.mock.calls[2]![1].body)).videos).toEqual([{ ...video, url: ref }]);
});

it('encodes even a small inline video still at the same settings as a manually supplied cover', async () => {
  const encoded = 'data:image/webp;base64,UklGRg==';
  const convert = vi.spyOn(compression, 'imageDataUrl').mockResolvedValue(encoded);
  try {
    const source = { platform: 'tiktok' as const, title: null, url: 'https://www.tiktok.com/@maya/video/7137423965982592302',
      thumbnail: 'data:image/jpeg;base64,/9j/2Q==' };
    expect(await prepareVideoThumbnail(source)).toBe(encoded);
    expect(convert).toHaveBeenCalledOnce();
    expect(convert).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg', size: 4 }),
      { maxEdge: 960, maxBytes: Math.floor((200_000 - 23) / 4) * 3 });
  } finally {
    convert.mockRestore();
  }
});

it('tries the alternate image if a cover expires and never saves a failed remote URL', async () => {
  const encoded = 'data:image/webp;base64,UklGRg==';
  const convert = vi.spyOn(compression, 'imageDataUrl').mockResolvedValue(encoded);
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(new Blob(['image'], { type: 'image/png' })));
  vi.stubGlobal('fetch', request);
  try {
    const source = { platform: 'instagram' as const, title: null, url: 'https://www.instagram.com/reel/Clip001/',
      thumbnail: 'https://images.example/expired.png', coverSource: 'https://images.example/alternate.png' };
    expect(await prepareVideoThumbnail(source)).toBe(encoded);
    expect(request.mock.calls.map(([path]) => new URL(path, 'https://proovd.test').searchParams.get('url')))
      .toEqual([source.thumbnail, source.coverSource]);
    expect(await prepareVideoThumbnail(source)).toBeNull();
    expect(convert).toHaveBeenCalledOnce();
  } finally {
    convert.mockRestore();
  }
});

it('sends the whole uploaded gallery image to the visually lossless encoder', async () => {
  const original = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const file = new File([Uint8Array.from(atob(original), c => c.charCodeAt(0))], 'cover.gif', { type: 'image/gif' });
  const encoded = 'data:image/webp;base64,UklGRg==';
  const convert = vi.spyOn(compression, 'imageDataUrl').mockResolvedValue(encoded);
  expect(await originalShowcasePicture(file)).toBe(encoded);
  expect(convert).toHaveBeenCalledWith(file, { maxBytes: 25 * 1024 * 1024 });
  convert.mockRestore();
});

it('uploads one large source once when used twice and sends only its reference in the showcase', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const bytes = Buffer.alloc(240_000, 63);
  const data = `data:image/png;base64,${bytes.toString('base64')}`;
  const hash = createHash('sha256').update(bytes).digest('hex');
  const ref = `/api/affiliate-showcase/images/00000000-0000-0000-0000-000000000001/${hash}`;
  const request = vi.fn(async (_path: string, _init: RequestInit) => new Response('{}'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ src: ref, url: '/upload', requiredHeaders: { 'content-type': 'image/png' } })));
  vi.stubGlobal('fetch', request);
  await setAffiliateShowcase('id', { ...EMPTY_SHOWCASE, pictures: [data], course: { title: 'Lesson', url: null, cover: data } });
  expect(request).toHaveBeenCalledTimes(3);
  expect(JSON.parse(String(request.mock.calls[0]![1].body))).toEqual({ type: 'image/png', size: bytes.length, hash });
  expect(Buffer.compare(Buffer.from(request.mock.calls[1]![1].body as Uint8Array), bytes)).toBe(0);
  expect(JSON.parse(String(request.mock.calls[2]![1].body))).toMatchObject({ pictures: [ref], course: { cover: ref, title: 'Lesson' } });
});
