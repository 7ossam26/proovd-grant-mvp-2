/**
 * The Apify token Admin's account imports run on (2026-11-30, the owner: an Apify "link changer" in Admin; asked
 * what it should change, "The token").
 *
 * The token used is the one Admin saved in the panel, else the server's own (`APIFY_TIKTOK_FREE_TOKEN`). Admin pastes
 * a new one, Apify is asked whose it is before it is kept, and from the next import on it is used everywhere the
 * server's was: the Instagram, YouTube and X account imports, and the TikTok reader's (passed to it with each read).
 * Clearing it goes back to the server's.
 *
 * It is kept encrypted (AES-256-GCM, under a key derived from the server's auth secret), with its last four
 * characters as they are so Admin can tell one token from another. Nothing here ever hands the token itself back to
 * the panel. If the auth secret changes, a saved token can no longer be opened: the server's is used, and the panel
 * says to paste it again.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { integrationSecrets } from '../db/schema/integrations.js';
import { auditEvents } from '../db/schema/integrity.js';

const NAME = 'apify';
/** Apify's tokens are `apify_api_` and a few dozen letters and digits; anything this long or with spaces is not one. */
const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;

export type ApifySource = 'admin' | 'server' | 'none';
export interface ApifyStatus {
  /** Whose token the imports run on: the one saved in Admin, the server's, or none at all. */
  source: ApifySource;
  /** The last four characters of the token in use. */
  last4: string | null;
  /** The Apify account the token belongs to, as Apify said; null when it couldn't be asked. */
  account: string | null;
  /** When the saved one was saved, and by whom. */
  savedAt: string | null;
  savedBy: string | null;
  /** The server also has a token of its own, to go back to. */
  serverToken: boolean;
  /** A token was saved here but can't be opened any more (the server's auth secret changed). */
  unreadable: boolean;
}

export type ApifyRefusal = { ok: false; code: 'invalid_value' | 'refused' | 'unreachable'; message: string; next: string };

export interface ApifyTokens {
  /** The token to run on now: Admin's, else the server's; undefined when there is none. */
  current(): Promise<string | undefined>;
  /** Only the token saved in Admin, for a service that has the server's of its own (the TikTok reader). */
  adminToken(): Promise<string | undefined>;
  status(): Promise<ApifyStatus>;
  save(input: { token: unknown; actor: string; actorName: string | null; reauthContext: string }): Promise<{ ok: true; status: ApifyStatus } | ApifyRefusal>;
  clear(input: { actor: string; reauthContext: string }): Promise<{ ok: true; status: ApifyStatus }>;
}

type Fetcher = typeof fetch;

export function apifyTokens(db: Database, secret: string, fetcher: Fetcher = (input, init) => fetch(input, init), env: NodeJS.ProcessEnv = process.env): ApifyTokens {
  const key = createHash('sha256').update('proovd:integration-secret:v1:' + secret).digest();
  const seal = (plain: string): string => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
  };
  const open = (sealed: string): string | null => {
    try {
      const [version, iv, tag, body] = sealed.split('.');
      if (version !== 'v1' || !iv || !tag || !body) return null;
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  };
  const serverToken = () => env['APIFY_TIKTOK_FREE_TOKEN']?.trim() || undefined;

  // Every import step asks for the token, and a run is polled every few seconds: the saved one is read once, and
  // read again after a change here or a minute on.
  let cached: { row: typeof integrationSecrets.$inferSelect | null; at: number } | null = null;
  async function saved() {
    if (cached && Date.now() - cached.at < 60_000) return cached.row;
    const [row] = await db.select().from(integrationSecrets).where(eq(integrationSecrets.name, NAME)).limit(1);
    cached = { row: row ?? null, at: Date.now() };
    return cached.row;
  }

  /** Whose account a token is, as Apify says: its username, or why it couldn't be told. */
  const accounts = new Map<string, { account: string | null; at: number }>();
  async function whose(token: string): Promise<{ ok: true; account: string | null } | { ok: false; refused: boolean }> {
    try {
      const response = await fetcher('https://api.apify.com/v2/users/me', {
        headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 401 || response.status === 403) return { ok: false, refused: true };
      if (!response.ok) return { ok: false, refused: false };
      const body = (await response.json()) as { data?: { username?: unknown } };
      return { ok: true, account: typeof body.data?.username === 'string' ? body.data.username.slice(0, 120) : null };
    } catch {
      return { ok: false, refused: false };
    }
  }
  /** The server's own token's account, asked at most every ten minutes. */
  async function serverAccount(token: string): Promise<string | null> {
    const known = accounts.get(token);
    if (known && Date.now() - known.at < 600_000) return known.account;
    const found = await whose(token);
    const account = found.ok ? found.account : null;
    accounts.set(token, { account, at: Date.now() });
    return account;
  }

  async function status(): Promise<ApifyStatus> {
    const row = await saved();
    const own = row ? open(row.sealed) : null;
    const server = serverToken();
    if (row && own) {
      return {
        source: 'admin', last4: row.last4, account: row.account, savedAt: row.updatedAt.toISOString(), savedBy: row.updatedByName,
        serverToken: Boolean(server), unreadable: false,
      };
    }
    const base = { savedAt: row?.updatedAt.toISOString() ?? null, savedBy: row?.updatedByName ?? null, serverToken: Boolean(server), unreadable: Boolean(row) };
    if (server) return { ...base, source: 'server', last4: server.slice(-4), account: await serverAccount(server) };
    return { ...base, source: 'none', last4: null, account: null };
  }

  return {
    async current() {
      const row = await saved();
      return (row && open(row.sealed)) || serverToken();
    },
    async adminToken() {
      const row = await saved();
      return (row && open(row.sealed)) || undefined;
    },
    status,
    async save({ token, actor, actorName, reauthContext }) {
      const written = typeof token === 'string' ? token.trim() : '';
      if (!TOKEN.test(written)) {
        return { ok: false, code: 'invalid_value', message: 'That isn’t an Apify token. Copy it from Apify Console, Settings, API & Integrations.', next: 'Nothing has changed.' };
      }
      const found = await whose(written);
      if (!found.ok) {
        return found.refused
          ? { ok: false, code: 'refused', message: 'Apify didn’t accept that token.', next: 'Nothing has changed. Check it in Apify Console and paste it again.' }
          : { ok: false, code: 'unreachable', message: 'Apify couldn’t be reached to check the token.', next: 'Nothing has changed. Try again in a minute.' };
      }
      const prior = await saved();
      const values = { sealed: seal(written), last4: written.slice(-4), account: found.account, updatedBy: actor, updatedByName: actorName, updatedAt: new Date() };
      await db.transaction(async (tx) => {
        await tx.insert(integrationSecrets).values({ name: NAME, ...values }).onConflictDoUpdate({ target: integrationSecrets.name, set: values });
        await tx.insert(auditEvents).values({
          actor,
          mfaContext: 'password_session_admin_role_verified',
          reauthContext,
          targetType: 'integration',
          targetId: NAME,
          action: 'integration.apify_token_saved',
          internalReason: 'Admin saved an Apify token in the panel. Account imports run on it in place of the server’s from now on. Only its last four characters are recorded.',
          priorValue: prior ? { last4: prior.last4, account: prior.account } : { source: serverToken() ? 'server' : 'none' },
          newValue: { last4: values.last4, account: values.account },
        });
      });
      cached = null;
      return { ok: true, status: await status() };
    },
    async clear({ actor, reauthContext }) {
      const prior = await saved();
      if (prior) {
        await db.transaction(async (tx) => {
          await tx.delete(integrationSecrets).where(eq(integrationSecrets.name, NAME));
          await tx.insert(auditEvents).values({
            actor,
            mfaContext: 'password_session_admin_role_verified',
            reauthContext,
            targetType: 'integration',
            targetId: NAME,
            action: 'integration.apify_token_cleared',
            internalReason: 'Admin cleared the Apify token saved in the panel. Account imports run on the server’s token again, if it has one.',
            priorValue: { last4: prior.last4, account: prior.account },
            newValue: { source: serverToken() ? 'server' : 'none' },
          });
        });
      }
      cached = null;
      return { ok: true, status: await status() };
    },
  };
}
