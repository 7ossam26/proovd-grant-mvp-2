import { imageDataUrl, PHOTO_DATA_URL_MAX } from './uploadCompression.js';
export { PHOTO_DATA_URL_MAX };

export const SQUARE_PHOTO_SIZE = 360;

/** The largest centred square of a `width` × `height` image: where it starts, and its side. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: (width - side) / 2, sy: (height - side) / 2, side };
}

/** Apply the quality checks to the finished profile crop. */
export function squareImage(file: Blob, size = SQUARE_PHOTO_SIZE): Promise<string> {
  return imageDataUrl(file, { square: true, maxEdge: size, maxBytes: Math.floor((PHOTO_DATA_URL_MAX - 23) / 4) * 3 });
}
