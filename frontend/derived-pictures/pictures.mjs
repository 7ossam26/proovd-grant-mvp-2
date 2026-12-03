/**
 * Pictures the app shows that are drawn from another picture instead of stored twice
 * (2026-11-30, merged with tools/asset-studio).
 *
 * Proovd's avatar characters are kept once, as cut-outs (public/assets/avatars/cutout-NN.webp).
 * Their round profile pictures, the affiliates parade's tiles, the affiliate home's round faces
 * and the dashboard's creator squares are the cut-out set on the avatars' cyan, at the size and
 * place each screen has always shown it. The three dashboard creators without a cut-out give the
 * parade its tile from their own square.
 *
 * Every address below is the one the code already asks for, so nothing that shows these pictures
 * changed. The numbers were measured from the files these replace: `h` is the cut-out's height
 * and `t` its top, as parts of the frame's height; `x` moves it sideways, as a part of the frame's
 * width, from centred.
 */
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';

/** The avatars' cyan, as the stored versions have it. */
const CYAN = { r: 162, g: 240, b: 248, alpha: 1 };

const round = (from, size, h, t, x) => ({ from, size: [size, size], h, t, x, shape: 'circle' });
const tile = (from, h, t, x) => ({ from, size: [320, 320], h, t, x, shape: 'rounded' });
const square = (from, size, h, t, x) => ({ from, size, h, t, x, shape: 'square' });
const shrunk = from => ({ from, size: [320, 320], shape: 'rounded' });

/** The sample podcast's art (The Blogpost, 2026-12-03), square already: its round and tile copies are cut from it whole. */
const PODCAST = 'founder-home/demo-podcast-art.webp';

export const DERIVED = {
  // The 12 avatars a Founder can pick (`preset:NN`), round.
  '/assets/avatars/avatar-01.webp': round('avatars/cutout-01.webp', 870, 0.932, 0.117, 0.017),
  '/assets/avatars/avatar-02.webp': round('avatars/cutout-02.webp', 870, 1.012, 0.071, -0.008),
  '/assets/avatars/avatar-03.webp': round('avatars/cutout-03.webp', 873, 0.97, 0.092, 0),
  '/assets/avatars/avatar-04.webp': round('avatars/cutout-04.webp', 873, 0.994, 0.117, -0.008),
  '/assets/avatars/avatar-05.webp': round('avatars/cutout-05.webp', 873, 1.094, 0.075, 0),
  '/assets/avatars/avatar-06.webp': round('avatars/cutout-06.webp', 873, 1.154, -0.117, 0),
  '/assets/avatars/avatar-07.webp': round('avatars/cutout-07.webp', 873, 1.032, 0.117, 0),
  '/assets/avatars/avatar-08.webp': round('avatars/cutout-08.webp', 873, 1.062, 0.083, 0.058),
  '/assets/avatars/avatar-09.webp': round('avatars/cutout-09.webp', 873, 1.02, 0.054, 0.017),
  '/assets/avatars/avatar-10.webp': round('avatars/cutout-10.webp', 873, 1.028, 0.063, -0.004),
  '/assets/avatars/avatar-11.webp': round('avatars/cutout-11.webp', 873, 0.97, 0.025, -0.017),
  '/assets/avatars/avatar-12.webp': round('avatars/cutout-12.webp', 873, 0.904, 0.138, -0.004),
  // The sample creators' round faces (creator-matches-reference `avatar-2` to `avatar-6`, CreatorResources).
  '/assets/creator-matches/avatar-2.png': round('avatars/cutout-02.webp', 353, 0.954, 0.087, -0.013),
  '/assets/creator-matches/avatar-3.png': { from: 'founder-home/creator-angela.webp', size: [353, 353], shape: 'circle' },
  '/assets/creator-matches/avatar-4.png': round('avatars/cutout-01.webp', 353, 0.948, 0.108, -0.004),
  // avatar-5 (the sample podcast) is with the podcast's other copy below.
  '/assets/creator-matches/avatar-6.png': round('avatars/cutout-03.webp', 353, 0.998, 0.071, -0.008),
  // The affiliates parade (AffiliatesParadeStep), closer-cropped tiles with rounded corners.
  '/assets/affiliates-parade/affiliate-1.webp': tile('avatars/cutout-02.webp', 0.948, 0.092, -0.013),
  '/assets/affiliates-parade/affiliate-3.webp': tile('avatars/cutout-01.webp', 0.958, 0.104, -0.004),
  '/assets/affiliates-parade/affiliate-5.webp': tile('avatars/cutout-03.webp', 0.998, 0.071, -0.008),
  '/assets/affiliates-parade/affiliate-2.webp': shrunk('founder-home/creator-angela.webp'),
  '/assets/affiliates-parade/affiliate-6.webp': shrunk('founder-home/creator-marc.webp'),
  // The dashboard's sample creators, square with room above the head.
  '/assets/founder-home/creator-glasses.webp': square('avatars/cutout-02.webp', [920, 920], 0.832, 0.212, -0.029),
  '/assets/founder-home/creator-bubble.webp': square('avatars/cutout-01.webp', [920, 920], 0.82, 0.242, 0),
  '/assets/founder-home/creator-locs.webp': square('avatars/cutout-03.webp', [920, 920], 0.828, 0.204, -0.008),
  '/assets/founder-home/creator-hoops.webp': square('avatars/cutout-08.webp', [1462, 1512], 0.946, 0.214, 0.008),
  // The campaign page's sample backer: one of the demo's new creators (2026-12-03), at the size the faces have always had.
  '/assets/founder-home/post-consulting-face.webp': { from: 'founder-home/creator-financeblog.webp', size: [935, 1384], shape: 'square' },

  // Sample photos kept once, at their widest (second round, 2026-11-30). Each zoomed-in copy is
  // the wide one cut to the box it always showed (measured from the file it replaces).
  // David's match portrait: the demo's consulting creator's still (2026-12-03: the old creator's post is gone).
  '/assets/creator-matches/david-portrait.webp': { from: 'founder-home/demo-post-consulting.webp', size: [1100, 1518], shape: 'rounded', radius: 0.0791 },
  // Alan's round face: one of the demo's new creators.
  '/assets/creator-matches/avatar-1.png': { from: 'founder-home/creator-marc.webp', size: [353, 353], shape: 'circle' },
  // Maya's invite photo: the new creator who stands where the old @Chen photo stood.
  '/assets/creator-invite/maya.webp': { from: 'founder-home/creator-angela.webp', size: [481, 517], shape: 'square' },
  // The sample podcast's art, round and as a tile.
  '/assets/creator-matches/avatar-5.png': { from: PODCAST, size: [353, 353], shape: 'circle' },
  '/assets/affiliates-parade/affiliate-4.webp': { from: PODCAST, size: [320, 320], shape: 'rounded' },
};

function maskSvg(shape, [w, h], radius = 0.097) {
  if (shape === 'circle') return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><circle cx="${w / 2}" cy="${h / 2}" r="${w / 2 - 1}" fill="#fff"/></svg>`;
  if (shape === 'rounded') { const r = Math.round(w * radius); return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}" fill="#fff"/></svg>`; }
  return null;
}

/** Where a picture's source file is: under public/assets, or anywhere in public when it starts with "/". */
const sourceOf = (spec, publicDir) => (spec.from.startsWith('/') ? path.join(publicDir, spec.from) : path.join(publicDir, 'assets', spec.from));

/** Draws one derived picture. `publicDir` is frontend/public. */
export async function renderDerived(address, publicDir) {
  const spec = DERIVED[address];
  if (!spec) throw new Error(`No derived picture at ${address}`);
  const [W, H] = spec.size;
  const source = sourceOf(spec, publicDir);
  let base;
  if (spec.h) {
    const meta = await sharp(source).metadata();
    const h = Math.round(H * spec.h);
    const w = Math.round(h * meta.width / meta.height);
    const left = Math.round((W - w) / 2 + spec.x * W);
    const top = Math.round(spec.t * H);
    // Only the part of the cut-out that falls inside the frame.
    const vx = Math.max(0, -left), vy = Math.max(0, -top);
    const vw = Math.min(w - vx, W - Math.max(0, left)), vh = Math.min(h - vy, H - Math.max(0, top));
    const cut = await sharp(source).resize(w, h).extract({ left: vx, top: vy, width: vw, height: vh }).png().toBuffer();
    base = await sharp({ create: { width: W, height: H, channels: 4, background: CYAN } })
      .composite([{ input: cut, left: Math.max(0, left), top: Math.max(0, top) }]).png().toBuffer();
  } else if (spec.crop) {
    const meta = await sharp(source).metadata();
    const [cx, cy, cw, ch] = spec.crop;
    const left = Math.round(cx * meta.width), top = Math.round(cy * meta.height);
    const box = { left, top, width: Math.min(Math.round(cw * meta.width), meta.width - left), height: Math.min(Math.round(ch * meta.height), meta.height - top) };
    base = await sharp(source).extract(box).resize(W, H, { fit: 'fill' }).ensureAlpha().png().toBuffer();
  } else {
    base = await sharp(source).resize(W, H, { fit: 'cover' }).ensureAlpha().png().toBuffer();
  }
  const mask = maskSvg(spec.shape, spec.size, spec.radius);
  const shaped = mask ? sharp(base).composite([{ input: Buffer.from(mask), blend: 'dest-in' }]) : sharp(base);
  return address.endsWith('.png')
    ? shaped.png({ compressionLevel: 9 }).toBuffer()
    : shaped.webp({ quality: 88, alphaQuality: 95, effort: 5 }).toBuffer();
}

/** When the sources last changed, so a dev server redraws a picture after its cut-out is replaced. */
export async function sourceStamp(address, publicDir) {
  const spec = DERIVED[address];
  try { return (await stat(sourceOf(spec, publicDir))).mtimeMs; } catch { return 0; }
}

export { readFile };
