/**
 * A zip of files, built in the browser, for the campaign page's downloads.
 * The files go in as they are (stored, not compressed): they're images that
 * are compressed already, and a little text.
 */

import type { KitFile } from './campaign-manage-data.js';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let bit = 0; bit < 8; bit += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The zip format's own way of writing when a file was made. */
function dosTime(when: Date): { time: number; date: number } {
  return {
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1),
    date: ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  };
}

/** The bytes of a zip holding these files, each under its name (folders and all). */
export function zipBytes(files: readonly { name: string; data: Uint8Array }[], when = new Date()): Uint8Array {
  const encoder = new TextEncoder();
  const { time, date } = dosTime(when);
  const entries = files.map(file => ({ name: encoder.encode(file.name), data: file.data, crc: crc32(file.data) }));
  const localSize = entries.reduce((sum, entry) => sum + 30 + entry.name.length + entry.data.length, 0);
  const centralSize = entries.reduce((sum, entry) => sum + 46 + entry.name.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => { view.setUint16(at, value, true); at += 2; };
  const u32 = (value: number) => { view.setUint32(at, value, true); at += 4; };
  const bytes = (value: Uint8Array) => { out.set(value, at); at += value.length; };
  // Names are UTF-8 (flag bit 11); nothing is compressed (method 0).
  const head = (entry: (typeof entries)[number]) => { u16(20); u16(0x0800); u16(0); u16(time); u16(date); u32(entry.crc); u32(entry.data.length); u32(entry.data.length); u16(entry.name.length); u16(0); };

  const offsets: number[] = [];
  for (const entry of entries) {
    offsets.push(at);
    u32(0x04034b50);
    head(entry);
    bytes(entry.name);
    bytes(entry.data);
  }
  const central = at;
  entries.forEach((entry, index) => {
    u32(0x02014b50);
    u16(20);
    head(entry);
    u16(0); u16(0); u16(0); u32(0);
    u32(offsets[index]!);
    bytes(entry.name);
  });
  // The end record: one disk, every entry on it, and where the directory sits.
  u32(0x06054b50);
  u16(0); u16(0);
  u16(entries.length); u16(entries.length);
  u32(centralSize);
  u32(central);
  u16(0);
  return out;
}

/** The zip, ready to hand the browser. */
export function zipBlob(files: readonly { name: string; data: Uint8Array }[]): Blob {
  return new Blob([zipBytes(files).buffer as ArrayBuffer], { type: 'application/zip' });
}

// Protected campaign asset URLs end in an ID. Name those files using the served media type.
const mediaExtensions: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
};

function downloadName(name: string, response: Response): string {
  const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const extension = type && mediaExtensions[type];
  return extension && !/\.[a-z0-9]+$/i.test(name) ? `${name}.${extension}` : name;
}

/** The files' own bytes: fetched from the site, or the text written for them. */
export async function kitBytes(files: readonly KitFile[]): Promise<{ name: string; data: Uint8Array }[]> {
  const encoder = new TextEncoder();
  return Promise.all(files.map(async file => {
    if (!file.url) return { name: file.name, data: encoder.encode(file.text ?? '') };
    const response = await fetch(file.url);
    if (!response.ok) throw new Error('Could not download ' + file.name);
    return { name: downloadName(file.name, response), data: new Uint8Array(await response.arrayBuffer()) };
  }));
}

/** How big a zip of these files will be, from the sizes the site gives for them; null when it doesn't say. */
export async function kitSize(files: readonly KitFile[]): Promise<number | null> {
  const encoder = new TextEncoder();
  try {
    const sizes = await Promise.all(files.map(async file => {
      if (!file.url) return encoder.encode(file.text ?? '').length + 2 * encoder.encode(file.name).length;
      const response = await fetch(file.url, { method: 'HEAD' });
      const length = response.headers.get('content-length');
      if (!response.ok || length === null) throw new Error('no size');
      return Number(length) + 2 * encoder.encode(downloadName(file.name, response)).length;
    }));
    return sizes.reduce((sum, size) => sum + size, 0) + files.length * 76 + 22;
  } catch {
    return null;
  }
}

/** Hands the browser a file to save. */
export function saveFile(name: string, data: Blob) {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
