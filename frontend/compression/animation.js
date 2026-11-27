import { GifReader } from 'omggif';
import UPNG from 'upng-js';

const ascii = new TextDecoder('ascii');
const word = (b, at) => b[at] + 256 * b[at + 1] + 65536 * b[at + 2];
function write24(bytes, at, value) {
  bytes[at] = value;
  bytes[at + 1] = value >>> 8;
  bytes[at + 2] = value >>> 16;
}
function chunk(tag, data) {
  const header = new Uint8Array(8);
  header.set(new TextEncoder().encode(tag));
  new DataView(header.buffer).setUint32(4, data.size, true);
  return new Blob([header, data, new Uint8Array(data.size % 2)]);
}
function riff(chunks) {
  const body = new Blob(['WEBP', ...chunks]);
  return new Blob([chunk('RIFF', body)], { type: 'image/webp' });
}
function extended(width, height, flags) {
  const head = new Uint8Array(10);
  head[0] = flags;
  write24(head, 4, width - 1);
  write24(head, 7, height - 1);
  return chunk('VP8X', new Blob([head]));
}
function* chunks(bytes, start = 12, end = bytes.length) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = start; i + 8 <= end;) {
    const length = view.getUint32(i + 4, true),
      next = i + 8 + length;
    if (next > end) throw new Error('Incomplete WebP frame.');
    yield {
      tag: ascii.decode(bytes.subarray(i, i + 4)),
      body: bytes.subarray(i + 8, next),
      raw: bytes.subarray(i, next + (length % 2)),
    };
    i = next + (length % 2);
  }
}
export function animatedWebp(width, height, loops, frames) {
  const config = new Uint8Array(6);
  new DataView(config.buffer).setUint16(4, loops, true);
  return riff([extended(width, height, 0x12), chunk('ANIM', new Blob([config])), ...frames]);
}
export function animationFrame(bytes, width, height, duration) {
  const head = new Uint8Array(16);
  write24(head, 6, width - 1);
  write24(head, 9, height - 1);
  write24(head, 12, duration);
  head[15] = 2; // Each frame replaces the whole canvas, including transparent pixels.
  const payload = [...chunks(bytes)].filter((c) => ['ALPH', 'VP8 ', 'VP8L'].includes(c.tag));
  return chunk('ANMF', new Blob([head, ...payload.map((c) => c.raw)]));
}
function frameBudget(width, height, count) {
  if (width * height > 50_000_000 || (count > 1 && width * height * count > 100_000_000)) {
    throw new Error('This image exceeds the 50 megapixel still or 100 megapixel animation limit.');
  }
}
function gifFrames(bytes) {
  const gif = new GifReader(bytes),
    { width, height } = gif,
    count = gif.numFrames();
  frameBudget(width, height, count);
  const repeats = gif.loopCount();
  return {
    width,
    height,
    count,
    loops: repeats === null ? 1 : repeats === 0 ? 0 : Math.min(65535, repeats + 1),
    async *frames() {
      const pixels = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < count; i++) {
        const f = gif.frameInfo(i);
        const saved = f.disposal === 3 ? pixels.slice() : null;
        gif.decodeAndBlitFrameRGBA(i, pixels);
        yield { image: new ImageData(pixels, width, height), duration: f.delay * 10 };
        if (saved) pixels.set(saved);
        if (f.disposal === 2)
          for (let y = f.y; y < f.y + f.height; y++) {
            const at = (y * width + f.x) * 4;
            pixels.fill(0, at, at + f.width * 4);
          }
      }
    },
  };
}
function webpFrames(bytes) {
  const items = [...chunks(bytes)];
  const animation = items.find((c) => c.tag === 'ANIM');
  if (!animation) return null;
  const head = items.find((c) => c.tag === 'VP8X').body;
  const width = word(head, 4) + 1,
    height = word(head, 7) + 1;
  const all = items.filter((c) => c.tag === 'ANMF');
  frameBudget(width, height, all.length);
  return {
    width,
    height,
    count: all.length,
    loops: animation.body[4] + 256 * animation.body[5],
    async *frames() {
      const canvas = new OffscreenCanvas(width, height),
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      for (const { body } of all) {
        const x = word(body, 0) * 2,
          y = word(body, 3) * 2,
          w = word(body, 6) + 1,
          h = word(body, 9) + 1;
        const parts = [...chunks(body, 16)];
        const flags = parts.some((c) => c.tag === 'ALPH') ? [extended(w, h, 0x10)] : [];
        const tile = await createImageBitmap(riff([...flags, ...parts.map((c) => c.raw)]));
        if (body[15] & 2) ctx.clearRect(x, y, w, h);
        ctx.drawImage(tile, x, y);
        tile.close();
        yield { image: ctx.getImageData(0, 0, width, height), duration: word(body, 12) };
        if (body[15] & 1) ctx.clearRect(x, y, w, h);
      }
    },
  };
}
export function readAnimation(bytes) {
  const signature = ascii.decode(bytes.subarray(0, 4));
  if (signature.startsWith('GIF')) return gifFrames(bytes);
  if (signature === 'RIFF' && ascii.decode(bytes.subarray(8, 12)) === 'WEBP') return webpFrames(bytes);
  if (bytes[0] !== 137 || ascii.decode(bytes.subarray(1, 4)) !== 'PNG') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let standardColor = true;
  for (let i = 8; i + 12 <= bytes.length; i += 12 + view.getUint32(i)) {
    const tag = ascii.decode(bytes.subarray(i + 4, i + 8));
    if (tag === 'IDAT') break;
    if (['iCCP', 'cHRM', 'gAMA', 'eXIf', 'cICP'].includes(tag)) standardColor = false;
    if (tag === 'acTL') {
      const width = view.getUint32(16),
        height = view.getUint32(20),
        count = view.getUint32(i + 8);
      const loops = view.getUint32(i + 12);
      frameBudget(width, height, count);
      if (loops > 65535) throw new Error('This animation’s repeat count exceeds the WebP limit.');
      const decoded = UPNG.decode(bytes.buffer),
        frames = UPNG.toRGBA8(decoded);
      return {
        width,
        height,
        count,
        loops,
        async *frames() {
          for (const [index, frame] of frames.entries())
            yield {
              image: new ImageData(new Uint8ClampedArray(frame), width, height),
              duration: decoded.frames[index].delay,
            };
        },
      };
    }
  }
  // Direct RGBA avoids a canvas premultiply/unpremultiply round trip on
  // translucent edges. Color-managed and oriented stills use the browser.
  if (standardColor && bytes[24] <= 8 && [3, 4, 6].includes(bytes[25])) {
    const width = view.getUint32(16),
      height = view.getUint32(20);
    frameBudget(width, height, 1);
    return {
      width,
      height,
      count: 1,
      loops: 1,
      async *frames() {
        const [pixels] = UPNG.toRGBA8(UPNG.decode(bytes.buffer));
        yield { image: new ImageData(new Uint8ClampedArray(pixels), width, height), duration: 0 };
      },
    };
  }
  return null;
}
