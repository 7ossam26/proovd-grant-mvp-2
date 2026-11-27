import encoderFactory from '@jsquash/webp/codec/enc/webp_enc.js';
import decoderFactory from '@jsquash/webp/codec/dec/webp_dec.js';
import encoderWasm from '@jsquash/webp/codec/enc/webp_enc.wasm';
import decoderWasm from '@jsquash/webp/codec/dec/webp_dec.wasm';
import { defaultOptions } from '@jsquash/webp/meta.js';
import { meetsTarget, targets } from './quality.js';
import { readAnimation, animatedWebp, animationFrame } from './animation.js';
import { renderPixels } from './canvas.js';

const load = (factory, wasmBinary) => factory({ wasmBinary, locateFile: (name) => name });
let codecs;
let renderId = 0;
const renders = new Map();

function pagePixels(source, rect) {
  if (typeof document !== 'undefined') return renderPixels(source, rect);
  const id = ++renderId;
  return new Promise((resolve, reject) => {
    renders.set(id, { resolve, reject });
    self.postMessage({ renderRequest: { id, source, rect } });
  });
}

async function decodeStill(file) {
  if (typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined') {
    try { return await createImageBitmap(file); }
    catch { /* Some phone photo formats can only be decoded by the page. */ }
  }
  return pagePixels(file);
}

async function encodePixels(image, settings, original) {
  codecs ??= Promise.all([load(encoderFactory, encoderWasm), load(decoderFactory, decoderWasm)]);
  const [encoder, decoder] = await codecs;
  const { preset, effort, quality } = settings;
  let best = original;
  function candidate(options, verify) {
    const data = encoder.encode(image.data, image.width, image.height, {
      ...defaultOptions,
      method: effort,
      ...options,
    });
    if (!data) throw new Error('WebP encoding failed. Try a smaller image.');
    const valid = verify ? verify(decoder.decode(data)) : true;
    if (valid && (!best || data.length < best.length)) best = data.slice();
    return valid;
  }
  if (preset === 'manual') {
    candidate(
      { quality, alpha_quality: settings.alphaQuality, use_sharp_yuv: settings.sharpYuv ? 1 : 0 },
      null,
    );
    return best;
  }
  const exact = (decoded) =>
    decoded?.data.length === image.data.length && image.data.every((v, i) => v === decoded.data[i]);
  candidate({ lossless: 1, quality: 80, exact: 1 }, exact);
  const exactWinner = best;
  if (preset !== 'exact') {
    let low = 32,
      high = 100;
    while (low <= high) {
      const q = Math.floor((low + high) / 2);
      if (
        candidate(
          { quality: q },
          (decoded) => decoded && meetsTarget(image, decoded, settings.limits || targets[preset]),
        )
      )
        high = q - 1;
      else low = q + 1;
    }
  }
  if (best === exactWinner && ['strict', 'exact', 'custom'].includes(preset)) {
    const method = image.width * image.height <= 512 * 512 ? effort : Math.min(5, effort);
    candidate({ lossless: 1, quality: 100, exact: 1, method }, exact);
  }
  if (!best) throw new Error('No WebP passed the selected quality check.');
  return best;
}

function dimensions(width, height, { square, maxEdge }) {
  if (width * height > 50_000_000) throw new Error('Choose an image up to 50 megapixels.');
  const side = Math.min(width, height),
    w = square ? side : width,
    h = square ? side : height;
  const scale = maxEdge ? (square ? maxEdge / w : Math.min(1, maxEdge / Math.max(w, h))) : 1;
  const outWidth = Math.max(1, Math.round(w * scale)),
    outHeight = Math.max(1, Math.round(h * scale));
  if (Math.max(outWidth, outHeight) > 16383)
    throw new Error('WebP supports up to 16,383 pixels per side. Choose a smaller size.');
  return { x: (width - w) / 2, y: (height - h) / 2, w, h, width: outWidth, height: outHeight };
}
async function draw(source, rect) {
  if (
    source instanceof ImageData &&
    rect.width === source.width &&
    rect.height === source.height &&
    !rect.x &&
    !rect.y
  )
    return source;
  if (typeof OffscreenCanvas === 'undefined') return pagePixels(source, rect);
  if (source instanceof ImageData) {
    const scratch = new OffscreenCanvas(source.width, source.height);
    scratch.getContext('2d').putImageData(source, 0, 0);
    source = scratch;
  }
  const canvas = new OffscreenCanvas(rect.width, rect.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.width, rect.height);
  return ctx.getImageData(0, 0, rect.width, rect.height);
}

async function convert(file, settings) {
  if (!file.size || file.size > 32 * 1024 * 1024) throw new Error('Choose an image up to 32 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isWebp =
    bytes[0] === 82 &&
    bytes[1] === 73 &&
    bytes[8] === 87 &&
    bytes[9] === 69 &&
    bytes[10] === 66 &&
    bytes[11] === 80;
  const animation = readAnimation(bytes);
  const still = animation ? null : await decodeStill(file);
  try {
    let edge = settings.maxEdge;
    for (;;) {
      const source = animation || still;
      const rect = dimensions(source.width, source.height, { ...settings, maxEdge: edge });
      const { width, height } = rect,
        frames = animation?.count ?? 1;
      const keepSource =
        isWebp &&
        width === source.width &&
        height === source.height &&
        !settings.square &&
        settings.preset !== 'manual';
      let blob;
      if (keepSource && frames > 1) {
        blob = new Blob([bytes], { type: 'image/webp' });
      } else if (animation) {
        const chunks = [];
        for await (const frame of animation.frames()) {
          const data = await encodePixels(await draw(frame.image, rect), settings, null);
          if (frames === 1) blob = new Blob([data], { type: 'image/webp' });
          else chunks.push(animationFrame(data, width, height, Math.round(frame.duration)));
        }
        if (frames > 1) blob = animatedWebp(width, height, animation.loops, chunks);
      } else {
        const encoded = await encodePixels(await draw(still, rect), settings, keepSource ? bytes : null);
        blob = new Blob([encoded], { type: 'image/webp' });
      }
      if (!blob) throw new Error('This image has no readable frames.');
      if (!settings.maxBytes || blob.size <= settings.maxBytes) return { blob, width, height, frames };
      if (!edge || Math.max(width, height) <= 64)
        throw new Error('The compressed image exceeds the upload size limit.');
      edge = Math.max(64, Math.floor(Math.max(width, height) * 0.8));
    }
  } finally {
    still?.close?.();
  }
}
async function compress(file, options) {
  const settings = { preset: 'strict', effort: 6, quality: 85, alphaQuality: 100, ...options };
  if (
    !['strict', 'exact', 'compact', 'manual', 'custom'].includes(settings.preset) ||
    !Number.isInteger(settings.effort) ||
    settings.effort < 0 ||
    settings.effort > 6 ||
    !Number.isFinite(settings.quality) ||
    settings.quality < 0 ||
    settings.quality > 100 ||
    !Number.isInteger(settings.alphaQuality) ||
    settings.alphaQuality < 0 ||
    settings.alphaQuality > 100 ||
    (settings.maxEdge != null &&
      (!Number.isInteger(settings.maxEdge) || settings.maxEdge < 0 || settings.maxEdge > 16383))
  ) {
    throw new Error('Check the compression settings.');
  }
  if (settings.preset === 'custom') {
    const bounds = [
      [0, 1],
      [0, 1],
      [0, 99],
      [0, 255],
    ];
    if (
      settings.limits?.length !== 4 ||
      !settings.limits.every((v, i) => Number.isFinite(v) && v >= bounds[i][0] && v <= bounds[i][1])
    ) {
      throw new Error('Check the four custom quality limits.');
    }
  } else delete settings.limits;
  return convert(file, settings);
}

// The portable page embeds this same codec once. If local-file workers are
// blocked there, it can run in the page without fetching or evaluating code.
if (typeof document !== 'undefined') {
  globalThis.proovdCompressLocally = compress;
} else
  self.onmessage = async ({ data }) => {
    if (data.renderId) {
      const pending = renders.get(data.renderId);
      renders.delete(data.renderId);
      if (data.error) pending?.reject(new Error(data.error));
      else pending?.resolve(data.pixels);
      return;
    }
    const { file, options } = data;
    try {
      self.postMessage(await compress(file, options));
    } catch (error) {
      self.postMessage({ error: error.message || 'This image could not be compressed.' });
    }
  };
