/**
 * A profile picture as Proovd stores one: square, small, WebP, as a data URL
 * under the server's 200 KB ceiling. The Founder's picture (`founder_claim_profiles.avatar`)
 * and an affiliate's (`affiliate_prospects.photo`, 2026-11-16) are both held
 * this way, so neither needs a bucket.
 *
 * Its own module so a test can stand in for it: jsdom has no canvas to draw on.
 */

/** The server's own ceiling for a picture stored on a profile. */
export const PHOTO_MAX = 200_000;

/** Crops to the middle square and shrinks until it fits under `PHOTO_MAX`. Rejects with words to show when it cannot. */
export async function photoDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  for (const [size, quality] of [[320, 0.86], [256, 0.78], [192, 0.7]] as const) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const side = Math.min(bitmap.width, bitmap.height);
    canvas
      .getContext('2d')!
      .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    const url = canvas.toDataURL('image/webp', quality);
    if (url.startsWith('data:image/webp') && url.length <= PHOTO_MAX) return url;
  }
  throw new Error('That photo is too large even when shrunk. Try a smaller one.');
}
