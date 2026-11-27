/**
 * Reading a page or a picture from an address Admin typed (2026-11-19): a
 * club's own website, whose pictures Admin picks from for the affiliate's
 * showcase.
 *
 * ── This is the dangerous kind of fetch ────────────────────────────────────
 * `workspace/socials.ts` says why: a server that fetches whatever address it
 * is given will fetch `http://169.254.169.254/` or something on the private
 * network. That module only asks whether an address answers and never reads
 * the answer. This one reads it, so it is stricter:
 *
 *  · http(s) only, no credentials in the address, no `localhost` or `.local`;
 *  · the name is resolved AS THE CONNECTION IS MADE, and the connection goes
 *    only to an address that is public (`isPrivateAddress`, socials' own
 *    rule). Checking first and connecting after would let a name answer
 *    "public" to the check and "private" to the connection;
 *  · a redirect is not followed by the runtime: each hop is a new address and
 *    is held to all of the above, three hops at most;
 *  · it gives up after a few seconds and stops reading at a size limit;
 *  · what comes back is only ever used as text to look for picture addresses
 *    in, or as a picture whose bytes say they are one (`showcase.ts`). A page
 *    is never passed on to a browser.
 *
 * Admin only, behind `requireAdmin`. The limits are for what an Admin's
 * session could be made to do, not for Admin.
 */

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { isPrivateAddress } from '../workspace/socials.js';

const WAIT_MS = 8_000;
const MAX_REDIRECTS = 3;
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export interface Fetched {
  /** Where it was read from in the end, after any redirect. */
  url: string;
  /** The `content-type` it was sent with, lower-cased and without its parameters; null when it sent none. */
  type: string | null;
  /** The encoding its `content-type` names, lower-cased; null or absent when it names none. */
  charset?: string | null;
  bytes: Buffer;
}

interface WebReadOptions {
  maxBytes: number;
  onAccessDenied?: (reason: 'browser_verification' | 'access_denied') => void;
}

/** Reads one public web address, or gives null: refused, unreachable, not a 200, or too large. Never throws. */
export type WebGet = (url: string, options: WebReadOptions) => Promise<Fetched | null>;

/**
 * Why an address may not be fetched, from the address alone; null when it may
 * be tried. A name still has to resolve to a public address as the connection
 * is made.
 */
export function refusedTarget(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'not an address';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'not a web address';
  if (url.username || url.password) return 'credentials in the address';
  if (url.port && url.port !== '80' && url.port !== '443') return 'an unusual port';
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return 'a private name';
  if (net.isIP(host) && isPrivateAddress(host)) return 'a private address';
  return null;
}

/** Of the addresses a name resolved to, the ones a connection may go to: all of them or none, so a name that also answers privately is refused whole. */
export function publicAddresses<T extends { address: string }>(found: readonly T[]): T[] {
  return found.length > 0 && found.every((entry) => !isPrivateAddress(entry.address)) ? [...found] : [];
}

/** `dns.lookup`, answering only with public addresses: handed to the connection, so what is checked is what is connected to. */
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }, (error, found) => {
    const allowed = error ? [] : publicAddresses(found);
    if (allowed.length === 0) {
      callback(error ?? Object.assign(new Error(`${hostname} is not a public address`), { code: 'ENOTFOUND' }), '', 4);
      return;
    }
    if (typeof options === 'object' && options.all) (callback as unknown as (err: null, addresses: dns.LookupAddress[]) => void)(null, allowed);
    else callback(null, allowed[0]!.address, allowed[0]!.family);
  });
};

/** One hop: the answer's status, headers and body up to the limit; null when it could not be had. */
function hop(target: URL, { maxBytes, onAccessDenied }: WebReadOptions): Promise<{ status: number; location: string | null; type: string | null; charset?: string | null; bytes: Buffer } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: { status: number; location: string | null; type: string | null; charset?: string | null; bytes: Buffer } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const request = (target.protocol === 'https:' ? https : http).request(
      target,
      { method: 'GET', lookup: publicLookup, headers: { 'user-agent': BROWSER, accept: 'text/html,image/*;q=0.9,*/*;q=0.5', 'accept-language': 'en' } },
      (response) => {
        const status = response.statusCode ?? 0;
        const header = (name: string) => {
          const value = response.headers[name];
          return typeof value === 'string' ? value : null;
        };
        const verification = header('cf-mitigated') === 'challenge';
        if (verification || status === 401 || status === 403) {
          onAccessDenied?.(verification ? 'browser_verification' : 'access_denied');
          response.destroy();
          done(null);
          return;
        }
        if (status !== 200) {
          response.resume();
          done({ status, location: header('location'), type: null, bytes: Buffer.alloc(0) });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            request.destroy();
            done(null);
            return;
          }
          chunks.push(chunk);
        });
        const contentType = header('content-type') ?? '';
        const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1]?.toLowerCase() ?? null;
        response.on('end', () => done({ status, location: null, type: contentType.split(';')[0]?.trim().toLowerCase() || null, charset, bytes: Buffer.concat(chunks) }));
        response.on('error', () => done(null));
      },
    );
    const timer = setTimeout(() => {
      request.destroy();
      done(null);
    }, WAIT_MS);
    request.on('error', () => done(null));
    request.end();
  });
}

export const webGet: WebGet = async (raw, options) => {
  let target = raw;
  for (let at = 0; at <= MAX_REDIRECTS; at += 1) {
    if (refusedTarget(target)) return null;
    const url = new URL(target);
    const answer = await hop(url, options);
    if (!answer) return null;
    if (answer.status >= 300 && answer.status < 400 && answer.location) {
      // The next address is as untrusted as the one that was typed: round again, from the top.
      try {
        target = new URL(answer.location, url).toString();
      } catch {
        return null;
      }
      continue;
    }
    return answer.status === 200 ? { url: url.toString(), type: answer.type, charset: answer.charset ?? null, bytes: answer.bytes } : null;
  }
  return null;
};
