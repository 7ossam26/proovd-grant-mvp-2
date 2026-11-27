/** WebKit can draw photos in the page even when worker canvases are unavailable. */
export async function renderPixels(source, rect) {
  let scratch;
  if (source instanceof Blob) {
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.readAsDataURL(source);
    });
    const image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch { throw new Error('This photo could not be opened. Try a JPG or PNG version.'); }
    source = image;
  } else if (source instanceof ImageData) {
    scratch = document.createElement('canvas');
    scratch.width = source.width;
    scratch.height = source.height;
    scratch.getContext('2d').putImageData(source, 0, 0);
    source = scratch;
  }
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (width * height > 50_000_000) throw new Error('Choose an image up to 50 megapixels.');
  rect ??= { x: 0, y: 0, w: width, h: height, width, height };
  const canvas = document.createElement('canvas');
  canvas.width = rect.width;
  canvas.height = rect.height;
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This photo could not be opened. Try a smaller image.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.width, rect.height);
    return ctx.getImageData(0, 0, rect.width, rect.height);
  } finally {
    canvas.width = canvas.height = 0;
    if (scratch) scratch.width = scratch.height = 0;
  }
}
