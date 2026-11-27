import { renderPixels } from './canvas.js';

/** Compression for inline images. Campaign uploads are optimized after receipt. */
let queue = Promise.resolve();

function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The image could not be read.'));
    reader.readAsDataURL(blob);
  });
}

async function rasterizeSvg(file, maxEdge) {
  const image = new Image();
  image.src = await readDataUrl(file);
  await image.decode();
  const width = image.naturalWidth || 1024,
    height = image.naturalHeight || 1024;
  const scale = Math.min(1, (maxEdge || 4096) / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The SVG could not be rendered.'))),
      'image/png',
    ),
  );
}

export function compressImage(file, options = {}, workerUrl = '/image-compression/worker.js', localFallback) {
  const run = async () => {
    const source = file.type === 'image/svg+xml' ? await rasterizeSvg(file, options.maxEdge) : file;
    return new Promise((resolve, reject) => {
      let worker;
      const recover = (error) => {
        worker?.terminate();
        if (localFallback) resolve(localFallback(source, options));
        else reject(error);
      };
      try {
        worker = new Worker(workerUrl);
      } catch (error) {
        recover(error);
        return;
      }
      worker.onmessage = async ({ data }) => {
        if (data.renderRequest) {
          const { id, source, rect } = data.renderRequest;
          try {
            const pixels = await renderPixels(source, rect);
            worker.postMessage({ renderId: id, pixels }, [pixels.data.buffer]);
          } catch (error) {
            worker.postMessage({ renderId: id, error: error.message });
          }
          return;
        }
        worker.terminate();
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.onerror = (event) => {
        event.preventDefault();
        recover(
          new Error(event.message || 'The image compressor could not start. Try opening the page again.'),
        );
      };
      try {
        worker.postMessage({ file: source, options });
      } catch (error) {
        recover(error);
      }
    });
  };
  const task = queue.then(run);
  queue = task.catch(() => {});
  return task;
}

export async function uploadFileImage(file) {
  const generic = !file.type || file.type === 'application/octet-stream';
  if (!file.type.startsWith('image/') && !(generic && /\.(png|jpe?g|gif|webp|avif|hei[cf]|svg)$/i.test(file.name)))
    return file;
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose an image up to 25 MB.');
  if (generic && /\.svg$/i.test(file.name))
    file = new File([file], file.name, { type: 'image/svg+xml', lastModified: file.lastModified });
  const { blob } = await compressImage(file, { maxBytes: 25 * 1024 * 1024 });
  const name = (file.name.replace(/\.[^.]+$/, '') || 'image') + '.webp';
  return new File([blob], name, { type: 'image/webp', lastModified: file.lastModified });
}

/** Common uploads go straight to storage. Only convert formats the receiver cannot safely serve. */
export async function prepareUploadFile(file) {
  const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif' };
  if (!file.type || file.type === 'application/octet-stream') {
    const type = types[file.name.split('.').pop().toLowerCase()];
    if (type) file = new File([file], file.name, { type, lastModified: file.lastModified });
  }
  if (!file.type.startsWith('image/')) return file;
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose an image up to 25 MB.');
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) return file;
  // SVG cannot be served as an uploaded script document. Render a safe PNG;
  // this is format conversion only, with no WebP compression or worker wait.
  try {
    const blob = await rasterizeSvg(file, 4096);
    if (blob.size > 25 * 1024 * 1024) throw new Error('Choose an image up to 25 MB.');
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png', lastModified: file.lastModified });
  } catch (error) {
    throw new Error(error?.message === 'Choose an image up to 25 MB.' ? error.message : 'This image could not be opened. Try a JPG or PNG version.');
  }
}

export async function imageDataUrl(file, options = {}) {
  const { blob } = await compressImage(file, options);
  return readDataUrl(blob);
}
