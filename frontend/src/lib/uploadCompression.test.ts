import { afterEach, expect, it, vi } from 'vitest';
import { compressImage, uploadFileImage, prepareUploadFile } from '../../compression/client.js';

const renderPixels = vi.hoisted(() => vi.fn());
vi.mock('../../compression/canvas.js', () => ({ renderPixels }));
afterEach(() => { vi.unstubAllGlobals(); renderPixels.mockReset(); });

it.each(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])('uploads the original %s without starting a compressor', async (type) => {
  const worker = vi.fn(() => { throw new Error('Compression must not block receipt'); });
  vi.stubGlobal('Worker', worker);
  const file = new File(['original bytes'], 'photo', { type });
  expect(await prepareUploadFile(file)).toBe(file);
  expect(worker).not.toHaveBeenCalled();
});

it('normalizes a phone image without a MIME type without compressing it', async () => {
  const file = new File(['original'], 'PHOTO.JPG', { type: '' });
  const prepared = await prepareUploadFile(file);
  expect(prepared.type).toBe('image/jpeg');
  expect(prepared.size).toBe(file.size);
  expect(prepared.name).toBe(file.name);
});

it('runs the embedded codec on the original file when a browser blocks the local worker', async () => {
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new Error('Worker blocked');
      }
    },
  );
  const source = new File(['source'], 'test.png', { type: 'image/png' });
  const result = { blob: new Blob(['encoded'], { type: 'image/webp' }), width: 3, height: 2, frames: 1 };
  const fallback = vi.fn().mockResolvedValue(result);
  await expect(compressImage(source, { preset: 'strict' }, 'blob:local', fallback)).resolves.toBe(result);
  expect(fallback).toHaveBeenCalledWith(source, { preset: 'strict' });
});

it('recovers from asynchronous startup failure and releases the worker for the next image', async () => {
  const terminate = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate;
      onerror?: (event: Event) => void;
      postMessage() {
        queueMicrotask(() => this.onerror?.(new Event('error')));
      }
    },
  );
  const source = new Blob(['source'], { type: 'image/jpeg' });
  const result = { blob: source, width: 1, height: 1, frames: 1 };
  const fallback = vi.fn().mockResolvedValueOnce(result).mockResolvedValueOnce(result);
  await Promise.all([
    compressImage(source, {}, 'blob:local', fallback),
    compressImage(source, {}, 'blob:local', fallback),
  ]);
  expect(terminate).toHaveBeenCalledTimes(2);
  expect(fallback).toHaveBeenCalledTimes(2);
});

it('preserves the file sent by a non-image upload', async () => {
  const video = new File(['video'], 'demo.mp4', { type: 'video/mp4' });
  await expect(uploadFileImage(video)).resolves.toBe(video);
});

it('renders worker canvas requests in the page, then lets the worker finish encoding', async () => {
  const pixels = { data: new Uint8ClampedArray(16), width: 2, height: 2 };
  renderPixels.mockResolvedValue(pixels);
  const terminate = vi.fn();
  const source = new File(['photo'], 'phone.jpg', { type: 'image/jpeg' });
  const result = { blob: new Blob(['webp'], { type: 'image/webp' }), width: 2, height: 2, frames: 1 };
  vi.stubGlobal('Worker', class {
    terminate = terminate;
    onmessage?: (event: {data: unknown}) => void;
    postMessage(message: {file?: Blob; renderId?: number; pixels?: unknown}, transfer?: unknown[]) {
      if (message.file) queueMicrotask(() => this.onmessage?.({data:{renderRequest:{id:1,source:message.file}}}));
      else {
        expect(terminate).not.toHaveBeenCalled();
        expect(message).toEqual({renderId:1,pixels});
        expect(transfer).toEqual([pixels.data.buffer]);
        queueMicrotask(() => this.onmessage?.({data:result}));
      }
    }
  });
  await expect(compressImage(source)).resolves.toEqual(result);
  expect(renderPixels).toHaveBeenCalledWith(source, undefined);
  expect(terminate).toHaveBeenCalledTimes(1);
});

it('reports a page decoding failure instead of leaving the worker waiting forever', async () => {
  renderPixels.mockRejectedValue(new Error('This photo could not be opened. Try a JPG or PNG version.'));
  const terminate = vi.fn();
  vi.stubGlobal('Worker', class {
    terminate = terminate;
    onmessage?: (event: {data: unknown}) => void;
    postMessage(message: {file?: Blob; renderId?: number; error?: string}) {
      if (message.file) queueMicrotask(() => this.onmessage?.({data:{renderRequest:{id:1,source:message.file}}}));
      else {
        expect(message.renderId).toBe(1);
        queueMicrotask(() => this.onmessage?.({data:{error:message.error}}));
      }
    }
  });
  await expect(compressImage(new Blob(['unreadable']))).rejects.toThrow('Try a JPG or PNG version.');
  expect(terminate).toHaveBeenCalledTimes(1);
});
