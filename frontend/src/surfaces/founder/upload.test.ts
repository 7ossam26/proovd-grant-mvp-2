import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileChecksum, putToStorage } from './api.js';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('phone-preview uploads', () => {
  const file = (text: string) => ({arrayBuffer: async () => new TextEncoder().encode(text).buffer}) as File;
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ])('matches SHA-256 with and without the HTTPS-only browser API: %j', async (input, expected) => {
    vi.stubGlobal('crypto', webcrypto);
    expect(await fileChecksum(file(input))).toBe(expected);
    vi.stubGlobal('crypto', {});
    expect(await fileChecksum(file(input))).toBe(expected);
  });

  it.each([
    ['http://localhost:3000/api/development-storage/test-grant', '/api/development-storage/test-grant'],
    ['http://127.0.0.1:3000/api/development-storage/test-grant?part=1', '/api/development-storage/test-grant?part=1'],
    ['https://storage.example/object?signature=abc%2F123', 'https://storage.example/object?signature=abc%2F123'],
  ])('sends bytes to the usable upload address: %s', async (url, expected) => {
    const fetch = vi.fn().mockResolvedValue({ok:true});
    vi.stubGlobal('fetch', fetch);
    const body = new File(['test'], 'product.mp4', {type:'video/mp4'});
    const requiredHeaders = {'content-type':'video/mp4'};
    await putToStorage({assetId:'test',url,requiredHeaders,expiresAt:'2027-01-01'}, body);
    expect(fetch).toHaveBeenCalledWith(expected, {method:'PUT',headers:requiredHeaders,body});
  });
});
