/**
 * A photo as a small square picture (2026-11-16), made in the browser before
 * it is sent: the middle square of the image, scaled to `size` pixels, as a
 * data URL — WebP where the browser can write it, JPEG otherwise.
 *
 * It matches what the Founder's own upload makes on "Pick your profile
 * picture" (360 px, quality .86), and it stays under the size the server holds
 * every photo to (`backend/src/vetting/details.ts`, `isAvatarPhoto`: 200,000
 * characters), stepping the quality down if a busy photo would not fit.
 */

export const SQUARE_PHOTO_SIZE = 360;
/** The longest photo data URL the server keeps. */
export const PHOTO_DATA_URL_MAX = 200_000;
const QUALITIES = [0.86, 0.75, 0.6, 0.45];

/** The largest centred square of a `width` × `height` image: where it starts, and its side. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: (width - side) / 2, sy: (height - side) / 2, side };
}

/** Throws when the file cannot be read as an image, or will not fit even at the lowest quality. */
export async function squareImage(file: Blob, size = SQUARE_PHOTO_SIZE): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height);
    if (!side) throw new Error('That image has no pixels.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw the picture.');
    context.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    for (const quality of QUALITIES) {
      let url = canvas.toDataURL('image/webp', quality);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= PHOTO_DATA_URL_MAX) return url;
    }
    throw new Error('That picture is too detailed to keep small enough.');
  } finally {
    bitmap.close?.();
  }
}
