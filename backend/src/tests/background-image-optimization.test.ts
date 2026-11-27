import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { startHarness, type Harness } from './app-harness.js';
import { campaigns } from '../db/schema/domain.js';
import { campaignAssets } from '../db/schema/workspace.js';
import { imageOptimizations } from '../db/schema/image-optimization.js';
import { createMemoryStorage } from '../storage/object-storage.js';
import { compressStoredImage, optimizePendingImages, readOptimizedAsset } from '../storage/image-optimization.js';
import { requestUpload, verifyUpload, removeAsset } from '../workspace/uploads.js';

let h: Harness;
const storage = createMemoryStorage();
beforeAll(async () => { h = await startHarness({ objectStorage: storage }, 'image-optimization'); });
afterAll(async () => { await h?.stop(); });

async function receive() {
  const [campaign] = await h.db.insert(campaigns).values({}).returning();
  const body = await sharp({ create: { width: 640, height: 480, channels: 4, background: { r: 20, g: 200, b: 80, alpha: .6 } } })
    .png({ compressionLevel: 0 }).toBuffer();
  const input = { campaignId: campaign!.id, purpose: 'visual' as const, contentType: 'image/png', byteSize: body.length,
    checksumSha256: createHash('sha256').update(body).digest('hex'), originalFilename: 'photo.png', actor: 'test' };
  const requested = await requestUpload(h.db, storage, input);
  if (!requested.ok) throw new Error(requested.code);
  const [asset] = await h.db.select().from(campaignAssets).where(eq(campaignAssets.id, requested.assetId));
  storage.put(asset!.storageKey, 'image/png', body);
  const result = await verifyUpload(h.db, storage, { assetId: asset!.id, campaignId: campaign!.id, actor: 'test' });
  return { asset: asset!, body, result, input };
}

describe('received images are optimized after storage', () => {
  it('retains animation frames and timing', async () => {
    const pixels = Buffer.alloc(32 * 64 * 3);
    pixels.fill(120, 0, 32 * 32 * 3);
    pixels.fill(230, 32 * 32 * 3);
    const gif = await sharp(pixels, { raw: { width: 32, height: 64, channels: 3, pageHeight: 32 } }).gif({ delay: [120, 200], loop: 0 }).toBuffer();
    const optimized = await compressStoredImage(Buffer.concat([gif, Buffer.alloc(10000)]));
    expect(optimized).not.toBeNull();
    expect(await sharp(optimized!, { animated: true }).metadata()).toMatchObject({ pages: 2, pageHeight: 32, delay: [120, 200], loop: 0 });
  });

  it('returns stored before compression, then uses a smaller derivative without changing the original', async () => {
    const { asset, body, result, input } = await receive();
    expect(result?.state).toBe('stored');
    const [queued] = await h.db.select().from(imageOptimizations).where(eq(imageOptimizations.assetId, asset.id));
    expect(queued).toMatchObject({ state: 'pending', storageKey: null, attempts: 0 });
    expect((await readOptimizedAsset(h.db, storage, asset.id, asset.storageKey)).body.equals(body)).toBe(true);
    await optimizePendingImages(h.db, storage);
    const [done] = await h.db.select().from(imageOptimizations).where(eq(imageOptimizations.assetId, asset.id));
    expect(done?.state).toBe('complete');
    const optimized = await readOptimizedAsset(h.db, storage, asset.id, asset.storageKey);
    expect(optimized.contentType).toBe('image/webp');
    expect(optimized.byteSize).toBeLessThan(body.length);
    expect(await sharp(optimized.body).metadata()).toMatchObject({ width: 640, height: 480, hasAlpha: true });
    expect((await storage.getObject(asset.storageKey)).body.equals(body)).toBe(true);
    expect(await requestUpload(h.db, storage, input)).toMatchObject({ ok: false, code: 'file_duplicate' });
    expect((await verifyUpload(h.db, storage, { assetId: asset.id, campaignId: asset.campaignId, actor: 'test' }))?.state).toBe('stored');
    expect(await optimizePendingImages(h.db, storage)).toEqual({ completed: 0, retried: 0 });
    const get = storage.getObject.bind(storage);
    const missingDerivative = { ...storage, getObject: (key: string) => key === done?.storageKey ? Promise.reject(new Error('unavailable')) : get(key) };
    expect((await readOptimizedAsset(h.db, missingDerivative, asset.id, asset.storageKey)).body.equals(body)).toBe(true);
  });

  it('keeps a received image usable after a background failure and retries durably', async () => {
    const { asset, body } = await receive();
    const fail = { ...storage, putObject: vi.fn(async () => { throw new Error('storage temporarily unavailable'); }) };
    expect(await optimizePendingImages(h.db, fail)).toEqual({ completed: 0, retried: 1 });
    const [job] = await h.db.select().from(imageOptimizations).where(eq(imageOptimizations.assetId, asset.id));
    expect(job).toMatchObject({ state: 'pending', attempts: 1, storageKey: null });
    expect((await readOptimizedAsset(h.db, storage, asset.id, asset.storageKey)).body.equals(body)).toBe(true);
    await h.db.update(imageOptimizations).set({ nextAttemptAt: new Date(0) }).where(eq(imageOptimizations.assetId, asset.id));
    expect(await optimizePendingImages(h.db, storage)).toEqual({ completed: 1, retried: 0 });
  });

  it('does not resurrect removed uploads or let concurrent workers process one file twice', async () => {
    const first = await receive();
    await removeAsset(h.db, { campaignId: first.asset.campaignId, assetId: first.asset.id, actor: 'test' });
    const second = await receive();
    const put = vi.spyOn(storage, 'putObject');
    await Promise.all([optimizePendingImages(h.db, storage), optimizePendingImages(h.db, storage)]);
    const [removed] = await h.db.select().from(imageOptimizations).where(eq(imageOptimizations.assetId, first.asset.id));
    expect(removed?.state).toBe('skipped');
    const [done] = await h.db.select().from(imageOptimizations).where(eq(imageOptimizations.assetId, second.asset.id));
    expect(done?.attempts).toBe(1);
    expect(put).toHaveBeenCalledOnce();
    put.mockRestore();
  });
});
