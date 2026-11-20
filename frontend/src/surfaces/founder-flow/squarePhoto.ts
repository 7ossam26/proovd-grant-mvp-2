/** Photos are cropped square and resized before they are saved. */
const PHOTO_SIZE = 360;

/**
 * The photo cropped to a centred square and resized, as a small WebP (JPEG
 * where WebP can't be written). What the profile picture step saves, and what
 * the homepage's settings save when the picture is changed there.
 */
export async function squarePhoto(chosen: File): Promise<string> {
  const bitmap = await createImageBitmap(chosen);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close?.();
  let url = canvas.toDataURL('image/webp', 0.86);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.86);
  return url;
}
