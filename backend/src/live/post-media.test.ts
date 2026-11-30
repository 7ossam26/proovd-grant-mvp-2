import * as shared from '@proovd/shared';
import { createHash, randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createDevelopmentStorage } from '../storage/object-storage.js';
import { POST_FILE_LIMIT, POST_FILE_TYPES, postUploadRef } from './post-file-types.js';
import { issuePostUpload, readPostUpload, validPostUpload } from './post-media.js';

describe('post uploads', () => {
  it('accepts the same upload references and formats in the browser and server', () => {
    expect(POST_FILE_LIMIT).toBe(shared.POST_FILE_LIMIT);
    expect(POST_FILE_TYPES).toEqual(shared.POST_FILE_TYPES);
    for (const extension of Object.keys(POST_FILE_TYPES)) {
      const ref = '/api/post-media/' + randomUUID() + '/' + 'a'.repeat(64) + '.' + extension;
      expect(postUploadRef(ref)).toEqual(shared.postUploadRef(ref));
    }
  });
  it('publishes only verified files for the submitting match and keeps approved bytes stable on retry', async () => {
    const storage = createDevelopmentStorage({ appBaseUrl: 'http://localhost:3000', maxBytes: POST_FILE_LIMIT });
    const match = randomUUID();
    const bytes = Buffer.from('This is the announcement our community received.');
    const hash = createHash('sha256').update(bytes).digest('hex');
    const app = express().use(express.json()).post('/sign', (req, res) => issuePostUpload(storage, match, req.body, res));
    const sign = (ext: string) => request(app).post('/sign').send({ hash, ext, size: bytes.length });
    await sign('html').expect(422);
    const grant = (await sign('txt').expect(200)).body;
    const ref = postUploadRef(grant.src)!;
    const put = (url: string, contentType: string, body: Buffer) => storage.browserUploadReceiver!.receive({
      token: url.split('/').at(-1)!, contentType, body,
    });
    expect(await validPostUpload(storage, match, grant.src)).toBe(false);
    expect(await put(grant.url, ref.type, bytes)).toBe('stored');
    expect(await validPostUpload(storage, randomUUID(), grant.src)).toBe(false);
    expect(await validPostUpload(storage, match, grant.src)).toBe(true);
    expect(await readPostUpload(storage, ref)).toEqual(bytes);
    const retried = (await sign('txt').expect(200)).body;
    await put(retried.url, ref.type, Buffer.alloc(bytes.length));
    expect(await validPostUpload(storage, match, retried.src)).toBe(true);
    expect(await readPostUpload(storage, ref)).toEqual(bytes);
    const wrongType = (await sign('mp4').expect(200)).body;
    await put(wrongType.url, 'video/mp4', bytes);
    expect(await validPostUpload(storage, match, wrongType.src)).toBe(false);
  });
});

