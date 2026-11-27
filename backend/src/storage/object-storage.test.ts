import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDevelopmentStorage,
  createMemoryStorage,
  createR2Storage,
} from './object-storage.js';

describe('browser-safe object-storage presigning', () => {
  it('keeps server-generated derivatives across a development-storage restart', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'proovd-storage-test-'));
    try {
      const input = { appBaseUrl: 'http://localhost:3000', maxBytes: 1024, directory };
      await createDevelopmentStorage(input).putObject!({ key: 'derived.webp', contentType: 'image/webp', body: Buffer.from('stored') });
      expect(await createDevelopmentStorage(input).getObject('derived.webp')).toMatchObject({ contentType: 'image/webp', body: Buffer.from('stored') });
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it('writes a signed derivative to R2 and reports storage failures', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    try {
      const storage = createR2Storage({ accountId: 'test', accessKeyId: 'test', secretAccessKey: 'test', bucket: 'test', endpointHost: 'r2.example.test' });
      await storage.putObject!({ key: 'derived.webp', contentType: 'image/webp', body: Buffer.from('image') });
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('derived.webp'), expect.objectContaining({ method: 'PUT', headers: { 'content-type': 'image/webp' } }));
      fetch.mockResolvedValue(new Response(null, { status: 503 }));
      await expect(storage.putObject!({ key: 'derived.webp', contentType: 'image/webp', body: Buffer.from('image') })).rejects.toThrow('503');
    } finally { vi.unstubAllGlobals(); }
  });

  it('signs Content-Type without requiring JavaScript to set Content-Length', async () => {
    const storage = createR2Storage({
      accountId: 'account-id',
      accessKeyId: 'access-key',
      secretAccessKey: 'secret-key',
      bucket: 'campaign-assets',
      endpointHost: 'r2.example.test',
      now: () => new Date('2026-08-23T05:00:00.000Z'),
    });

    const upload = await storage.presignUpload({
      key: 'campaigns/campaign-id/visual/file.jpg',
      contentType: 'image/jpeg',
      contentLength: 123_456,
    });

    expect(upload.requiredHeaders).toEqual({ 'content-type': 'image/jpeg' });
    expect(storage.browserUploadOrigin).toBe('https://r2.example.test');
    expect(new URL(upload.url).searchParams.get('X-Amz-SignedHeaders')).toBe(
      'content-type;host',
    );
  });

  it('keeps the in-memory port on the same browser-safe header contract', async () => {
    const upload = await createMemoryStorage().presignUpload({
      key: 'campaigns/campaign-id/logo/file.png',
      contentType: 'image/png',
      contentLength: 1_024,
    });

    expect(upload.requiredHeaders).toEqual({ 'content-type': 'image/png' });
    expect(createMemoryStorage().browserUploadOrigin).toBeNull();
  });

  it('accepts a one-use local-development browser PUT and reads it back', async () => {
    const storage = createDevelopmentStorage({
      appBaseUrl: 'http://localhost:3000',
      maxBytes: 1_024,
    });
    const upload = await storage.presignUpload({
      key: 'campaigns/campaign-id/visual/file.png',
      contentType: 'image/png',
      contentLength: 4,
    });
    const token = new URL(upload.url).pathname.split('/').pop()!;
    const receiver = storage.browserUploadReceiver!;

    await expect(
      receiver.receive({ token, contentType: 'image/png', body: Buffer.from([1, 2, 3, 4]) }),
    ).resolves.toBe('stored');
    await expect(storage.getObject(upload.key)).resolves.toMatchObject({
      key: upload.key,
      contentType: 'image/png',
      byteSize: 4,
    });
    await expect(
      receiver.receive({ token, contentType: 'image/png', body: Buffer.from([1, 2, 3, 4]) }),
    ).resolves.toBe('not_found');
  });
});
