/**
 * Facts about each file (dimensions, duration), thumbnails, size estimates,
 * and the smaller same-format copy the studio can offer.
 *
 * Nothing here writes into the repo. Thumbnails, estimates and candidates go to data/.
 */
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, stat, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { promisify } from 'node:util';
import { brotliCompressSync, gzipSync, constants as zc } from 'node:zlib';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const run = promisify(execFile);
const REPO = path.resolve(import.meta.dirname, '../../..');
const req = createRequire(path.join(REPO, 'package.json'));
export const sharp = req('sharp');
let esbuild = null;
try { esbuild = req('esbuild'); } catch { /* optional */ }
sharp.cache(false);
sharp.concurrency(Math.max(1, Math.min(4, os.cpus().length - 1)));

export const RASTER = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif']);

export const kb = n => (n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1) + ' MB'
  : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');
const pct = (from, to) => Math.round((1 - to / from) * 100);
const about = n => kb(n).replace(/^(\d+) KB$/, (m, v) => (v > 40 ? Math.round(v / 10) * 10 : v) + ' KB');

async function ffprobe(file) {
  try {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { maxBuffer: 8 << 20 });
    return JSON.parse(stdout);
  } catch { return null; }
}

function icoInfo(buf) {
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    sizes.push((buf[o] || 256) + '×' + (buf[o + 1] || 256));
  }
  return { count, sizes };
}

function svgFacts(text) {
  const facts = {};
  const root = /<svg\b[^>]*>/i.exec(text)?.[0] || '';
  const vb = /viewBox\s*=\s*["']([^"']+)["']/i.exec(root)?.[1];
  const w = /\swidth\s*=\s*["']([\d.]+)(px)?["']/i.exec(root)?.[1];
  const h = /\sheight\s*=\s*["']([\d.]+)(px)?["']/i.exec(root)?.[1];
  if (vb) { const p = vb.trim().split(/[\s,]+/).map(Number); facts.viewBox = vb; facts.width = Math.round(p[2]); facts.height = Math.round(p[3]); }
  if (w && h) { facts.width = Math.round(+w); facts.height = Math.round(+h); }
  const embedded = [...text.matchAll(/data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)/gi)];
  facts.embeddedRaster = embedded.reduce((s, m) => s + Math.floor(m[2].replace(/\s/g, '').length * 3 / 4), 0);
  facts.embeddedCount = embedded.length;
  facts.junk = [];
  if (/<metadata[\s>]/i.test(text)) facts.junk.push('metadata');
  if (/inkscape:|sodipodi:/i.test(text)) facts.junk.push('Inkscape data');
  if (/sketch:|data-name=|figma/i.test(text)) facts.junk.push('editor ids');
  if (/<!--/.test(text)) facts.junk.push('comments');
  if (/\d\.\d{4,}/.test(text)) facts.junk.push('long decimals');
  if (/^\s*<\?xml/.test(text)) facts.junk.push('XML prolog');
  return facts;
}

/** Only edits that cannot change how the SVG draws: no number rounding, no path rewriting. */
export function safeMinifySvg(text) {
  return text
    .replace(/^﻿/, '')
    .replace(/<\?xml[^>]*>\s*/i, '')
    .replace(/<!DOCTYPE[^>]*>\s*/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/<sodipodi:namedview[\s\S]*?(\/>|<\/sodipodi:namedview>)/gi, '')
    .replace(/\s(inkscape|sodipodi|sketch):[\w-]+="[^"]*"/gi, '')
    .replace(/\sxmlns:(inkscape|sodipodi|sketch|dc|cc|rdf)="[^"]*"/gi, '')
    .replace(/>\s+</g, '><')
    .replace(/[ \t]*\r?\n[ \t]*/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** Width, height, duration and the other facts the cards show. */
export async function describe(root, asset) {
  const file = path.join(root, asset.path);
  const s = await stat(file);
  const info = { bytes: s.size, mtime: s.mtimeMs };
  try {
    if (RASTER.has(asset.ext)) {
      const m = await sharp(file, { animated: true, limitInputPixels: false }).metadata();
      info.width = m.width; info.height = m.pageHeight || m.height; info.alpha = !!m.hasAlpha;
      info.frames = m.pages || 1; info.format = m.format;
    } else if (asset.ext === 'svg') {
      Object.assign(info, svgFacts(await readFile(file, 'utf8')));
    } else if (asset.kind === 'markdown') {
      const text = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/);
      info.lines = lines.length;
      info.words = (text.match(/\S+/g) || []).length;
      info.title = (lines.find(l => /^#{1,6}\s+\S/.test(l)) || '').replace(/^#+\s*/, '').trim().slice(0, 140) || null;
      const para = lines.filter(l => l.trim() && !/^(#|```|\||>|---|<!--|\s*[-*+]\s|\s*\d+\.\s)/.test(l)).slice(0, 4).join(' ');
      info.excerpt = para.replace(/[`*_>#\[\]]/g, '').replace(/\(([^)]*)\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
    } else if (asset.ext === 'ico') {
      const i = icoInfo(await readFile(file));
      if (i) info.icoSizes = i.sizes;
    } else if (asset.kind === 'video' || asset.kind === 'audio') {
      const p = await ffprobe(file);
      if (p) {
        const v = p.streams.find(x => x.codec_type === 'video');
        const a = p.streams.find(x => x.codec_type === 'audio');
        info.duration = +(+p.format.duration || 0).toFixed(2);
        info.bitrate = +p.format.bit_rate || Math.round(s.size * 8 / (info.duration || 1));
        if (v) {
          info.width = v.width; info.height = v.height; info.vcodec = v.codec_name;
          const [num, den] = (v.avg_frame_rate || '0/1').split('/').map(Number);
          info.fps = den ? Math.round(num / den) : null;
          info.alpha = /yuva|rgba|argb/.test(v.pix_fmt || '') || v.tags?.alpha_mode === '1';
        }
        if (a) { info.acodec = a.codec_name; info.abitrate = +a.bit_rate || null; info.channels = a.channels; }
        info.hasAudio = !!a;
      }
    }
  } catch (e) { info.error = String(e.message || e).slice(0, 200); }
  return info;
}

/** A guess at what the file could shrink to, and how. */
export async function estimate(root, asset) {
  const file = path.join(root, asset.path);
  const bytes = asset.bytes;
  const out = { options: [] };
  const note = (text, size, opts = {}) => out.options.push({ text, size, ...opts });
  try {
    if (RASTER.has(asset.ext) && (asset.frames || 1) === 1) {
      const buf = await readFile(file);
      const img = sharp(buf, { limitInputPixels: false });
      const meta = await img.metadata();
      const small = await sharp(buf).resize(64, 64, { fit: 'inside' }).removeAlpha().raw().toBuffer();
      const colours = new Set();
      for (let i = 0; i < small.length; i += 3) colours.add((small[i] >> 2) << 12 | (small[i + 1] >> 2) << 6 | small[i + 2] >> 2);
      const photo = colours.size > 900;
      out.photo = photo;
      const webp = await sharp(buf).webp({ quality: photo ? 78 : 85, alphaQuality: 90, effort: 4 }).toBuffer();
      const long = Math.max(meta.width, meta.height);
      let resized = null;
      if (long > 2400) resized = await sharp(buf).resize(2048, 2048, { fit: 'inside' }).webp({ quality: 78, effort: 4 }).toBuffer();
      let same = null;
      if (asset.ext === 'png') {
        same = await sharp(buf).png({ palette: true, quality: 88, effort: 8, compressionLevel: 9 }).toBuffer();
        const lossless = await sharp(buf).png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer();
        out.sameLabel = same.length < lossless.length ? 'palette PNG' : 'recompressed PNG';
        if (lossless.length < same.length) same = lossless;
      } else if (asset.ext === 'jpg' || asset.ext === 'jpeg') {
        same = await sharp(buf).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
        out.sameLabel = 'JPEG q80 (mozjpeg)';
      } else if (asset.ext === 'webp') {
        same = webp; out.sameLabel = `WebP q${photo ? 78 : 85}`;
      } else if (asset.ext === 'avif') {
        same = null;
      }
      const label = `${asset.ext.toUpperCase()} ${photo ? 'photo' : 'graphic'}${meta.hasAlpha ? ' with transparency' : ''}`;
      if (asset.ext !== 'webp' && asset.ext !== 'avif' && webp.length < bytes * 0.9)
        note(`${kb(bytes)} ${label} → WebP about ${about(webp.length)}`, webp.length, { changesFormat: true });
      if (same && same.length < bytes * 0.9)
        note(`Keep the ${asset.ext.toUpperCase()} name: ${out.sameLabel} about ${about(same.length)}`, same.length, { inPlace: true });
      if (resized && resized.length < Math.min(webp.length, same?.length ?? Infinity) * 0.85)
        note(`${meta.width}×${meta.height} is very large: at 2048 px WebP about ${about(resized.length)}`, resized.length, { changesFormat: asset.ext !== 'webp', resize: true });
      if (!out.options.length) note('Already compact. Little to gain.', bytes, { none: true });
    } else if (RASTER.has(asset.ext)) {
      note(`Animated ${asset.ext.toUpperCase()} (${asset.frames} frames): a looping MP4 or WebM is usually 5–10× smaller`, Math.round(bytes / 6), { changesFormat: true });
    } else if (asset.ext === 'svg') {
      const text = await readFile(file, 'utf8');
      const min = Buffer.byteLength(safeMinifySvg(text));
      const facts = svgFacts(text);
      if (facts.embeddedRaster > bytes * 0.3)
        note(`SVG wrapping ${facts.embeddedCount} embedded picture${facts.embeddedCount > 1 ? 's' : ''} (${kb(facts.embeddedRaster)}): export the picture as WebP instead`, Math.round(facts.embeddedRaster * 0.35), { changesFormat: true });
      if (min < bytes * 0.92)
        note(`SVG${facts.junk.length ? ' with ' + facts.junk.join(', ') : ''} → SVGO about ${about(Math.round(min * 0.85))} (safe clean-up alone: ${about(min)})`, Math.round(min * 0.85), { inPlace: true });
      else if (/long decimals/.test(facts.junk.join()) && bytes > 4000)
        note(`SVG with long decimals → SVGO with 2-digit precision about ${about(Math.round(bytes * 0.7))}`, Math.round(bytes * 0.7));
      if (!out.options.length) note('Already lean SVG.', bytes, { none: true });
      if (bytes > 1500) note(`Served without gzip today: gzip would send ${about(gzipSync(text).length)}`, gzipSync(text).length, { transfer: true });
    } else if (asset.kind === 'video') {
      const d = asset.duration || 1;
      const px = (asset.width || 1280) * (asset.height || 720);
      const mbps = px <= 640 * 480 ? 0.7 : px <= 1280 * 720 ? 1.4 : px <= 1920 * 1080 ? 2.6 : 7;
      const target = Math.round((mbps * 1e6 + (asset.hasAudio ? 96e3 : 0)) * d / 8);
      if (target < bytes * 0.85)
        note(`${kb(bytes)} ${asset.vcodec || ''} ${asset.width}×${asset.height}, ${d}s at ${(asset.bitrate / 1e6).toFixed(1)} Mbps → ${asset.ext === 'webm' ? 'VP9' : 'H.264'} CRF about ${about(target)}${asset.hasAudio ? '' : ', no sound track'}`, target, { inPlace: true });
      else note(`Already about ${(asset.bitrate / 1e6).toFixed(1)} Mbps. Little to gain without shrinking it.`, bytes, { none: true });
      if (asset.hasAudio) note('Has a sound track. If it plays muted, dropping the audio saves a little more.', bytes);
      if (asset.ext === 'mp4' && !asset.alpha) note(`AV1 or VP9 WebM alongside it would be about ${about(Math.round(target * 0.65))}`, Math.round(target * 0.65), { changesFormat: true });
    } else if (asset.kind === 'audio') {
      const d = asset.duration || 1;
      const target = Math.round(96e3 * d / 8);
      if (target < bytes * 0.85) note(`${kb(bytes)} at ${Math.round((asset.bitrate || 0) / 1000)} kbps → 96 kbps about ${about(target)}`, target, { inPlace: true });
      else note('Already a low bitrate.', bytes, { none: true });
    } else if (asset.kind === 'font') {
      if (asset.ext === 'ttf' || asset.ext === 'otf') note(`${asset.ext.toUpperCase()} → WOFF2 about ${about(Math.round(bytes * 0.42))}; subsetting to Latin takes it lower`, Math.round(bytes * 0.42), { changesFormat: true });
      else if (asset.ext === 'woff') note(`WOFF → WOFF2 about ${about(Math.round(bytes * 0.78))}`, Math.round(bytes * 0.78), { changesFormat: true });
      else if (asset.ext === 'woff2') note('Already WOFF2. Subsetting to the characters the app uses could cut it further.', Math.round(bytes * 0.7));
    } else if (asset.kind === 'code') {
      const text = await readFile(file, 'utf8');
      const minified = /\.min\.(js|css)$/.test(asset.path) || (text.length > 2000 && text.split('\n').length < text.length / 900);
      let min = null;
      if (!minified && esbuild && (asset.ext === 'js' || asset.ext === 'css')) {
        try { min = Buffer.byteLength((await esbuild.transform(text, { loader: asset.ext, minify: true })).code); } catch { /* syntax it cannot read */ }
      }
      const gz = gzipSync(text, { level: 9 }).length;
      const br = brotliCompressSync(text, { params: { [zc.BROTLI_PARAM_QUALITY]: 11 } }).length;
      if (min && min < bytes * 0.85) note(`Hand-written ${asset.ext.toUpperCase()}: a minified build copy would be about ${about(min)} (keep this file as the source)`, min);
      note(`Served without gzip today: brotli would send about ${about(br)} (gzip ${about(gz)})`, br, { transfer: true });
    } else if (asset.kind === 'document') {
      note('Not served by the app. Only kept in docs.', bytes, { none: true });
    } else if (asset.kind === 'archive') {
      note('Already compressed (ZIP).', bytes, { none: true });
    } else if (asset.kind === 'markdown') {
      note('Text. Nothing to compress.', bytes, { none: true });
    } else if (asset.kind === 'animation') {
      note('Lottie JSON: minify and serve with gzip, or convert to dotLottie', Math.round(bytes * 0.3));
    }
  } catch (e) { out.error = String(e.message || e).slice(0, 200); }
  const best = out.options.filter(o => !o.none && !o.transfer).sort((a, b) => a.size - b.size)[0];
  out.best = best ? best.size : bytes;
  out.saving = Math.max(0, bytes - out.best);
  out.canShrinkInPlace = out.options.some(o => o.inPlace);
  return out;
}

/** A small preview: thumbnails for pictures, a poster frame for videos. */
export async function thumbnail(root, asset, dataDir) {
  const key = crypto.createHash('sha1').update(asset.path + '|' + asset.bytes + '|' + asset.mtime).digest('hex').slice(0, 16);
  const out = path.join(dataDir, 'thumbs', key + '.webp');
  if (existsSync(out)) return out;
  await mkdir(path.dirname(out), { recursive: true });
  const file = path.join(root, asset.path);
  if (RASTER.has(asset.ext) || asset.ext === 'svg') {
    const input = asset.ext === 'svg' ? sharp(file, { density: 144 }) : sharp(file, { animated: false, limitInputPixels: false });
    await input.resize(480, 480, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 90 }).toFile(out);
    return out;
  }
  if (asset.kind === 'video') {
    const at = asset.duration > 2 ? '1' : '0';
    const tmp = out.replace(/\.webp$/, '.png');
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', at, '-i', file, '-frames:v', '1', '-vf', 'scale=480:-2', tmp]);
    await sharp(tmp).webp({ quality: 80 }).toFile(out);
    await rm(tmp, { force: true });
    return out;
  }
  return null;
}

/** A smaller copy in the same format, so it can replace the file without touching the code. */
export async function shrink(root, asset, outFile, { width = null } = {}) {
  const file = path.join(root, asset.path);
  const buf = await readFile(file);
  let result = null;
  let how = '';
  // Narrower first when asked: the picture keeps its shape, only fewer pixels.
  const src = () => (width && RASTER.has(asset.ext) ? sharp(buf, { animated: asset.ext === 'webp' }).resize({ width, withoutEnlargement: true }) : sharp(buf, { animated: asset.ext === 'webp' }));
  const sizeNote = width ? `${width} px wide, same shape` : 'same size in pixels';
  if (asset.ext === 'png') {
    const pal = await src().png({ palette: true, quality: 88, effort: 8, compressionLevel: 9 }).toBuffer();
    const lossless = await src().png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer();
    result = pal.length < lossless.length ? pal : lossless;
    how = pal.length < lossless.length ? `Palette PNG (quality 88), ${sizeNote}` : `Lossless PNG, recompressed, ${sizeNote}`;
  } else if (asset.ext === 'jpg' || asset.ext === 'jpeg') {
    result = await src().rotate().jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    how = `JPEG quality 80 (mozjpeg), metadata removed, ${sizeNote}`;
  } else if (asset.ext === 'webp') {
    const photo = (await estimate(root, asset)).photo;
    result = await src().webp({ quality: photo ? 78 : 85, alphaQuality: 90, effort: 6 }).toBuffer();
    how = `WebP quality ${photo ? 78 : 85}, ${sizeNote}`;
  } else if (asset.ext === 'svg') {
    result = Buffer.from(safeMinifySvg(buf.toString('utf8')));
    how = 'Comments, metadata, editor data and spacing removed. Shapes untouched.';
  } else if (asset.kind === 'video') {
    const args = ['-v', 'error', '-y', '-i', file];
    if (asset.ext === 'webm') args.push('-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', ...(asset.alpha ? ['-pix_fmt', 'yuva420p'] : []));
    else args.push('-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    if (asset.hasAudio) args.push(...(asset.ext === 'webm' ? ['-c:a', 'libopus', '-b:a', '96k'] : ['-c:a', 'aac', '-b:a', '96k']));
    else args.push('-an');
    args.push(outFile);
    await run('ffmpeg', args, { maxBuffer: 16 << 20 });
    return { how: asset.ext === 'webm' ? 'VP9 CRF 34, same size in pixels' : 'H.264 CRF 26, same size in pixels', bytes: (await stat(outFile)).size };
  } else if (asset.kind === 'audio' && asset.ext === 'mp3') {
    await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:a', 'libmp3lame', '-b:a', '96k', outFile]);
    return { how: 'MP3 96 kbps', bytes: (await stat(outFile)).size };
  } else {
    throw new Error('No same-format shrink for this kind of file. Replace it with a file you made instead.');
  }
  await writeFile(outFile, result);
  return { how, bytes: result.length };
}

const FORMAT_OF = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', avif: 'avif', gif: 'gif' };

/** Sniff what an uploaded file really is, whatever its name says. */
export function sniff(buf) {
  const h = buf.subarray(0, 16);
  if (h[0] === 0x89 && h.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (h[0] === 0xff && h[1] === 0xd8) return 'jpg';
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (h.toString('latin1', 0, 3) === 'GIF') return 'gif';
  if (h.toString('latin1', 4, 8) === 'ftyp') {
    const brand = h.toString('latin1', 8, 12);
    if (/avif|avis/.test(brand)) return 'avif';
    if (/qt {2}/.test(brand)) return 'mov';
    return 'mp4';
  }
  if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) return 'webm';
  if (h.toString('latin1', 0, 4) === 'wOF2') return 'woff2';
  if (h.toString('latin1', 0, 4) === 'wOFF') return 'woff';
  if (h.readUInt32BE(0) === 0x00010000 || h.toString('latin1', 0, 4) === 'true') return 'ttf';
  if (h.toString('latin1', 0, 4) === 'OTTO') return 'otf';
  if (h.toString('latin1', 0, 3) === 'ID3' || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return 'mp3';
  if (h.toString('latin1', 0, 4) === 'OggS') return 'ogg';
  if (h.toString('latin1', 0, 4) === '%PDF') return 'pdf';
  if (h.toString('latin1', 0, 2) === 'PK') return 'zip';
  if (h[0] === 0 && h[1] === 0 && h[2] === 1 && h[3] === 0) return 'ico';
  const text = buf.subarray(0, 2048).toString('utf8');
  if (/<svg[\s>]/i.test(text)) return 'svg';
  return null;
}

/**
 * Turn an upload into a file that can sit at the asset's path: same format as the
 * name says, converting pictures and videos when they arrive in another one.
 */
export async function prepareReplacement(asset, buf, outFile) {
  const want = asset.ext === 'jpeg' ? 'jpg' : asset.ext;
  if (want === 'md') {
    if (buf.subarray(0, 8192).includes(0)) throw new Error('That is not a text file. Drop a .md or .txt file.');
    await writeFile(outFile, buf);
    return { converted: null, warnings: [], facts: { bytes: buf.length }, from: 'md' };
  }
  const got = sniff(buf);
  const warnings = [];
  let converted = null;
  let data = buf;
  if (!got) throw new Error('That file type was not recognised.');
  const same = got === want || (got === 'mp4' && want === 'm4v');
  if (!same) {
    if (FORMAT_OF[want] && FORMAT_OF[got]) {
      const img = sharp(buf, { animated: want === 'webp' || want === 'gif' });
      const fmt = FORMAT_OF[want];
      const opts = { png: { compressionLevel: 9 }, jpeg: { quality: 90, mozjpeg: true }, webp: { quality: 90, alphaQuality: 95, effort: 5 }, avif: { quality: 70 }, gif: {} }[fmt];
      if (fmt === 'jpeg') img.flatten({ background: '#ffffff' });
      data = await img.toFormat(fmt, opts).toBuffer();
      converted = `Converted from ${got.toUpperCase()} to ${want.toUpperCase()} so the file name and the code stay the same`;
      if (fmt === 'jpeg' && (await sharp(buf).metadata()).hasAlpha) warnings.push('JPEG has no transparency: transparent parts were filled with white.');
    } else if (['mp4', 'webm', 'mov'].includes(got) && ['mp4', 'webm', 'mov', 'm4v'].includes(want)) {
      const tmp = outFile + '.in.' + got;
      await writeFile(tmp, buf);
      const args = ['-v', 'error', '-y', '-i', tmp];
      if (want === 'webm') args.push('-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-c:a', 'libopus');
      else args.push('-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac');
      args.push('-f', want === 'webm' ? 'webm' : 'mp4', outFile);
      await run('ffmpeg', args, { maxBuffer: 16 << 20 });
      await rm(tmp, { force: true });
      data = await readFile(outFile);
      converted = `Converted from ${got.toUpperCase()} to ${want.toUpperCase()} so the file name and the code stay the same`;
    } else {
      throw new Error(`This spot needs a ${want.toUpperCase()} file and that one is ${got.toUpperCase()}.`);
    }
  }
  await writeFile(outFile, data);
  const facts = { bytes: data.length };
  if (FORMAT_OF[want]) {
    const m = await sharp(data, { animated: true }).metadata();
    facts.width = m.width; facts.height = m.pageHeight || m.height; facts.alpha = !!m.hasAlpha;
  } else if (want === 'svg') {
    Object.assign(facts, svgFacts(data.toString('utf8')));
  } else if (['mp4', 'webm', 'mov', 'm4v'].includes(want)) {
    const p = await ffprobe(outFile);
    const v = p?.streams.find(s => s.codec_type === 'video');
    if (v) { facts.width = v.width; facts.height = v.height; facts.duration = +(+p.format.duration).toFixed(2); }
  }
  if (asset.width && asset.height && facts.width && facts.height) {
    const r0 = asset.width / asset.height;
    const r1 = facts.width / facts.height;
    if (Math.abs(r0 - r1) / r0 > 0.02) warnings.push(`Different shape: the old one is ${asset.width}×${asset.height}, this one is ${facts.width}×${facts.height}. The page may crop or stretch it.`);
    else if (facts.width < asset.width * 0.75) warnings.push(`Smaller in pixels (${facts.width}×${facts.height} instead of ${asset.width}×${asset.height}). It may look soft on big or sharp screens.`);
  }
  return { converted, warnings, facts, from: got };
}
