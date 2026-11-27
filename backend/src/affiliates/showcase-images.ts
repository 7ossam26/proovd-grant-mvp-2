import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { affiliateShowcases } from '../db/schema/affiliates.js';
import { ALLOWED_IMAGE_TYPES, inspectMedia, MAX_UPLOAD_BYTES } from '../storage/media.js';
import { ObjectNotStored, type ObjectStorage } from '../storage/object-storage.js';

const prospect = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const address = new RegExp(`^/api/affiliate-showcase/images/(${prospect})/([a-f0-9]{64})$`);

export function showcaseImageRef(value: unknown) {
  const match = typeof value === 'string' && address.exec(value);
  return match ? { src: match[0], prospectId: match[1]!, hash: match[2]!, key: `affiliate-showcase/${match[1]}/${match[2]}` } : null;
}

type ImageRef = NonNullable<ReturnType<typeof showcaseImageRef>>;

const videoAddress = new RegExp(`^/api/affiliate-showcase/videos/(${prospect})/([a-f0-9]{64})$`);
export function showcaseVideoRef(value: string) {
  const match = videoAddress.exec(value);
  return match ? { src: value, prospectId: match[1]!, hash: match[2]!, key: `affiliate-showcase/videos/${match[1]}/${match[2]}` } : null;
}

export async function isLinkedVideo(db: Database, ref: ImageRef) {
  const [row] = await db.select({ id: affiliateShowcases.prospectId }).from(affiliateShowcases).where(and(
    eq(affiliateShowcases.prospectId, ref.prospectId),
    sql`${affiliateShowcases.videos} @> ${JSON.stringify([{ url: ref.src }])}::jsonb`,
  )).limit(1);
  return Boolean(row);
}

export async function readShowcaseVideo(storage: ObjectStorage, ref: ImageRef) {
  try {
    const { body } = await storage.getObject(ref.key);
    return body.length <= MAX_UPLOAD_BYTES && inspectMedia(body).detectedType === 'video/mp4' &&
      createHash('sha256').update(body).digest('hex') === ref.hash ? body : null;
  } catch (error) {
    if (error instanceof ObjectNotStored) return null;
    throw error;
  }
}

export async function isLinkedOriginal(db: Database, ref: ImageRef) {
  const [row] = await db.select({ id: affiliateShowcases.prospectId }).from(affiliateShowcases).where(and(
    eq(affiliateShowcases.prospectId, ref.prospectId),
    sql`(${affiliateShowcases.pictures} @> ${JSON.stringify([ref.src])}::jsonb or ${affiliateShowcases.course}->>'cover' = ${ref.src})`,
  )).limit(1);
  return Boolean(row);
}

export function originalImageType(bytes: Buffer) {
  const { detectedType, width, height } = inspectMedia(bytes);
  if (!width || !height) return null;
  return ALLOWED_IMAGE_TYPES.find(type => type === detectedType) ?? null;
}

export async function readShowcaseOriginal(storage: ObjectStorage, ref: ImageRef) {
  try {
    const object = await storage.getObject(ref.key);
    if (object.body.length > MAX_UPLOAD_BYTES || createHash('sha256').update(object.body).digest('hex') !== ref.hash) return null;
    const type = originalImageType(object.body);
    return type ? { type, bytes: object.body } : null;
  } catch (error) {
    if (error instanceof ObjectNotStored) return null;
    throw error;
  }
}
