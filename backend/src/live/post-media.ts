import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { POST_FILE_LIMIT, postUploadRef } from './post-file-types.js';
import { audioMatches, inspectMedia } from '../storage/media.js';
import { ObjectNotStored, type ObjectStorage } from '../storage/object-storage.js';

type MediaRef = NonNullable<ReturnType<typeof postUploadRef>>;

export async function issuePostUpload(storage: ObjectStorage, associationId: string, body: Record<string, unknown>, res: Response) {
  const { hash, ext, size } = body;
  const src = typeof hash === 'string' && typeof ext === 'string' ? `/api/post-media/${associationId}/${hash}.${ext}` : '';
  const ref = postUploadRef(src);
  if (!ref || typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > POST_FILE_LIMIT) {
    res.status(422).json({ title: 'Unsupported upload', whatHappened: 'Choose a supported file up to 25 MB.' });
    return;
  }
  if (!storage.configured || !storage.putObject) {
    res.status(503).json({ title: 'Upload unavailable', whatHappened: 'File storage is unavailable. Try again or submit a link.' });
    return;
  }
  const upload = await storage.presignUpload({ key: 'incoming/' + ref.key, contentLength: size, contentType: ref.type });
  res.json({ src, url: storage.browserUploadReceiver ? new URL(upload.url).pathname : upload.url, requiredHeaders: upload.requiredHeaders });
}

export function matchesPostFile(bytes: Buffer, type: string) {
  if (type === 'application/pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if (type === 'text/plain') {
    try { return !bytes.includes(0) && !!new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim(); }
    catch { return false; }
  }
  const facts = inspectMedia(bytes);
  return type.startsWith('audio/') ? audioMatches(type, facts.detectedType) : type === facts.detectedType;
}

export async function readPostUpload(storage: ObjectStorage, ref: MediaRef, key = ref.key) {
  if (!storage.configured) return null;
  try {
    const { body } = await storage.getObject(key);
    return body.length > 0 && body.length <= POST_FILE_LIMIT &&
      createHash('sha256').update(body).digest('hex') === ref.hash && matchesPostFile(body, ref.type) ? body : null;
  } catch (error) {
    if (error instanceof ObjectNotStored) return null;
    throw error;
  }
}

export async function validPostUpload(storage: ObjectStorage | undefined, associationId: string, value: unknown) {
  const ref = postUploadRef(value);
  if (!storage?.putObject || !ref || ref.associationId !== associationId) return false;
  if (await readPostUpload(storage, ref)) return true;
  const body = await readPostUpload(storage, ref, 'incoming/' + ref.key);
  if (!body) return false;
  // Only verified bytes enter the published key. A later browser PUT cannot replace an approved post.
  await storage.putObject({ key: ref.key, contentType: ref.type, body });
  return true;
}

