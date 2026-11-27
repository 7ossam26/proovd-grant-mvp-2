import sharp from 'sharp';
import { and, eq, lte } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { imageOptimizations } from '../db/schema/image-optimization.js';
import { campaignAssets } from '../db/schema/workspace.js';
import type { ObjectStorage } from './object-storage.js';

/** Keep dimensions, transparency and every animation frame. Only use smaller output. */
export async function compressStoredImage(body: Buffer): Promise<Buffer | null> {
  const result = await sharp(body, { animated: true, limitInputPixels: 80_000_000 })
    .rotate().webp({ quality: 86, alphaQuality: 100, effort: 4 }).timeout({ seconds: 45 }).toBuffer();
  return result.byteLength < body.byteLength ? result : null;
}

/** Row locks prevent competing workers; an interrupted transaction is retryable. */
export async function optimizePendingImages(db: Database, storage: ObjectStorage, limit = 5) {
  if (!storage.configured || !storage.putObject) return { completed: 0, retried: 0 };
  let completed = 0, retried = 0;
  for (let i = 0; i < limit; i++) {
    const found = await db.transaction(async tx => {
      const [job] = await tx.select().from(imageOptimizations)
        .where(and(eq(imageOptimizations.state, 'pending'), lte(imageOptimizations.nextAttemptAt, new Date())))
        .orderBy(imageOptimizations.nextAttemptAt).limit(1).for('update', { skipLocked: true });
      if (!job) return false;
      const [asset] = await tx.select().from(campaignAssets).where(eq(campaignAssets.id, job.assetId)).limit(1);
      if (!asset || asset.removedAt || asset.state !== 'stored') {
        await tx.update(imageOptimizations).set({ state: 'skipped', completedAt: new Date() }).where(eq(imageOptimizations.assetId, job.assetId));
        return true;
      }
      try {
        const original = await storage.getObject(asset.storageKey);
        const output = await compressStoredImage(original.body);
        // The source key and checksum remain immutable and usable throughout.
        const key = output ? `${asset.storageKey}.optimized-v1.webp` : null;
        if (output && key) await storage.putObject!({ key, contentType: 'image/webp', body: output });
        await tx.update(imageOptimizations).set({ state: 'complete', storageKey: key,
          byteSize: output?.byteLength ?? original.byteSize, attempts: job.attempts + 1, completedAt: new Date() })
          .where(eq(imageOptimizations.assetId, job.assetId));
        completed++;
      } catch {
        const attempts = job.attempts + 1;
        await tx.update(imageOptimizations).set({ attempts, state: attempts >= 3 ? 'failed' : 'pending',
          nextAttemptAt: new Date(Date.now() + 60_000 * 2 ** attempts) }).where(eq(imageOptimizations.assetId, job.assetId));
        retried++;
      }
      return true;
    });
    if (!found) break;
  }
  return { completed, retried };
}

/** Call only after the caller has authorized access to the original asset. */
export async function readOptimizedAsset(db: Database, storage: ObjectStorage, assetId: string, originalKey: string) {
  const [image] = await db.select().from(imageOptimizations)
    .where(and(eq(imageOptimizations.assetId, assetId), eq(imageOptimizations.state, 'complete'))).limit(1);
  if (image?.storageKey) {
    try { return await storage.getObject(image.storageKey); }
    catch { /* A missing derivative must never hide a successfully received file. */ }
  }
  return storage.getObject(originalKey);
}
