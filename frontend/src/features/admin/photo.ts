import { imageDataUrl, PHOTO_DATA_URL_MAX } from '../../lib/uploadCompression.js';
import { squareImage } from '../../lib/squareImage.js';

export const PHOTO_MAX = PHOTO_DATA_URL_MAX;

/** Gallery and course images retain their original resolution and animation. */
export async function originalShowcasePicture(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type) || file.size > 25 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, WebP or GIF up to 25 MB.');
  }
  return imageDataUrl(file, { maxBytes: 25 * 1024 * 1024 });
}

export function photoDataUrl(file: File): Promise<string> {
  return squareImage(file, 320);
}

export function showcasePictureDataUrl(file: File): Promise<string> {
  return imageDataUrl(file, { maxEdge: 960, maxBytes: Math.floor((PHOTO_MAX - 23) / 4) * 3 });
}

/** YouTube can return a tiny placeholder for missing artwork, or a 4:3 fallback with baked-in bands. */
export async function youtubeCoverFile(file: File, banded: boolean): Promise<File> {
  const image = await createImageBitmap(file);
  try {
    if (image.width <= 120) throw new Error('YouTube did not supply this thumbnail.');
    if (!banded || image.width * 3 !== image.height * 4) return file;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 24;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('The thumbnail could not be opened.');
    context.drawImage(image, 0, 0, 32, 24);
    // Keep native 4:3 artwork intact. Only trim a fallback that actually has black bars.
    const dark = (y: number) => context.getImageData(0, y, 32, 2).data.every((v, i) => i % 4 === 3 || v < 24);
    if (!dark(0) || !dark(22)) return file;
    canvas.width = image.width;
    canvas.height = Math.round(image.width * 9 / 16);
    context.drawImage(image, 0, (image.height - canvas.height) / 2, image.width, canvas.height,
      0, 0, canvas.width, canvas.height);
    const picture = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('The thumbnail could not be opened.')), 'image/png'));
    return new File([picture], 'thumbnail.png', { type: picture.type });
  } finally {
    image.close();
  }
}

/**
 * A picture the server read from its own address (a platform's full-size profile picture, pasted by Admin), made
 * into a profile picture the way an uploaded file is: cropped square and shrunk.
 */
export async function photoFromDataUrl(dataUrl: string, crop = photoDataUrl): Promise<string> {
  const comma = dataUrl.indexOf(',');
  const format = /^data:(image\/(?:jpeg|png|webp));base64$/i.exec(dataUrl.slice(0, comma));
  if (!format || comma < 0) throw new Error('That picture could not be opened.');
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), char => char.charCodeAt(0));
  return crop(new File([bytes], 'picture', { type: format[1] }));
}
