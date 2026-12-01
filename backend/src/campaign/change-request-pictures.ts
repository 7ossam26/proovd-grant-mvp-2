/**
 * Pictures Admin attaches to a change request (2026-12-01).
 *
 * The owner: "the request change button should send an email the email should include the change the admin requested
 * alsoo the admin can paste or upload pics to attach to that email and send when he clicks the request change button".
 *
 * They come with the request itself, as base64 in its body (a handful of screenshots, made small enough in the
 * browser first), are checked here by what their bytes are and not only by what they claim to be, and are kept in
 * object storage, so the email that goes now and any retry of it carry the same pictures. The request row records
 * where each one is (`ChangeRequestPicture`).
 */

import { randomUUID } from 'node:crypto';
import type { ChangeRequestPicture } from '../db/schema/setup-change-requests.js';
import type { ObjectStorage } from '../storage/object-storage.js';

export type { ChangeRequestPicture };

/** At most this many on one request. */
export const MAX_PICTURES = 6;
/** Each, once decoded. */
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
/** All of them together: an email stays well under the provider's limit. */
export const MAX_PICTURES_TOTAL_BYTES = 15 * 1024 * 1024;

const TYPES: Record<string, { ext: string; matches: (head: Buffer) => boolean }> = {
  'image/png': { ext: 'png', matches: (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47 },
  'image/jpeg': { ext: 'jpg', matches: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/gif': { ext: 'gif', matches: (b) => b.length > 6 && b.toString('ascii', 0, 4) === 'GIF8' },
  'image/webp': { ext: 'webp', matches: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
};

/** A picture as it arrived, checked and decoded, not yet stored. */
export interface ReceivedPicture {
  filename: string;
  contentType: string;
  body: Buffer;
}

export type PicturesParse = { ok: true; pictures: ReceivedPicture[] } | { ok: false; message: string };

/** A name safe to show and to send: letters, digits, dots, dashes and spaces; the right extension for what it is. */
function safeName(raw: unknown, index: number, ext: string): string {
  const base = typeof raw === 'string'
    ? raw.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';
  return `${base || `picture-${index + 1}`}.${ext}`;
}

/**
 * Reads `pictures` off a request body: none is fine; anything there must be a list of `{ filename, contentType, data }`
 * with base64 `data` that really is a PNG, JPEG, GIF or WebP, within the limits above.
 */
export function parsePictures(raw: unknown): PicturesParse {
  if (raw === undefined || raw === null) return { ok: true, pictures: [] };
  if (!Array.isArray(raw)) return { ok: false, message: 'The pictures could not be read.' };
  if (raw.length > MAX_PICTURES) return { ok: false, message: `Attach at most ${MAX_PICTURES} pictures.` };
  const pictures: ReceivedPicture[] = [];
  let total = 0;
  for (const [index, item] of raw.entries()) {
    if (!item || typeof item !== 'object') return { ok: false, message: 'The pictures could not be read.' };
    const { filename, contentType, data } = item as Record<string, unknown>;
    const type = typeof contentType === 'string' ? TYPES[contentType.toLowerCase()] : undefined;
    if (!type || typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      return { ok: false, message: 'Attach PNG, JPEG, GIF or WebP pictures only.' };
    }
    const body = Buffer.from(data, 'base64');
    if (body.length === 0 || !type.matches(body)) {
      return { ok: false, message: 'Attach PNG, JPEG, GIF or WebP pictures only.' };
    }
    if (body.length > MAX_PICTURE_BYTES) return { ok: false, message: 'Each picture must be 5 MB or smaller.' };
    total += body.length;
    if (total > MAX_PICTURES_TOTAL_BYTES) return { ok: false, message: 'The pictures together must be 15 MB or smaller.' };
    pictures.push({ filename: safeName(filename, index, type.ext), contentType: (contentType as string).toLowerCase(), body });
  }
  return { ok: true, pictures };
}

/**
 * Keeps the pictures in object storage, under the campaign, and says where each one is. Refuses (throws) where there
 * is no storage to keep them in: a request said to carry pictures must not quietly go without them.
 */
export async function storePictures(
  storage: ObjectStorage | undefined,
  campaignId: string,
  pictures: readonly ReceivedPicture[],
): Promise<ChangeRequestPicture[]> {
  if (pictures.length === 0) return [];
  if (!storage?.configured || !storage.putObject) {
    throw new PicturesUnstored('Pictures cannot be attached here: no file storage is set up.');
  }
  const folder = `change-requests/${campaignId}/${randomUUID()}`;
  const stored: ChangeRequestPicture[] = [];
  for (const [index, picture] of pictures.entries()) {
    const key = `${folder}/${index + 1}-${picture.filename.replace(/ /g, '-')}`;
    await storage.putObject({ key, contentType: picture.contentType, body: picture.body });
    stored.push({ key, filename: picture.filename, contentType: picture.contentType, byteSize: picture.body.length });
  }
  return stored;
}

export class PicturesUnstored extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PicturesUnstored';
  }
}

/** What an email attaches: each stored picture read back. Throws when one cannot be read. */
export async function picturesForEmail(
  storage: ObjectStorage | undefined,
  pictures: readonly ChangeRequestPicture[] | null | undefined,
): Promise<Array<{ filename: string; contentType: string; content: Buffer }>> {
  if (!pictures?.length) return [];
  if (!storage) throw new PicturesUnstored('The attached pictures cannot be read: no file storage is set up.');
  const out = [];
  for (const picture of pictures) {
    const object = await storage.getObject(picture.key);
    out.push({ filename: picture.filename, contentType: picture.contentType, content: object.body });
  }
  return out;
}

/** The email's line about them: how many, and where they are. */
export function picturesFact(count: number): { label: string; value: string } | null {
  if (count === 0) return null;
  return { label: 'Pictures', value: count === 1 ? 'One picture is attached to this email.' : `${count} pictures are attached to this email.` };
}
