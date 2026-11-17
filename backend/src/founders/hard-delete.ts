import { sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';

export interface HardDeleteFounderInput {
  prospectId: string;
  confirmationEmail: string;
  reason: string;
  actor: string;
}

export interface HardDeleteFounderResult {
  legalName: string | null;
  email: string;
  campaignCount: number;
  deletedAccount: boolean;
  deletedRows: number;
}

const sameEmail = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The email the database confirms a Founder by is the one on their record.
 * Once they have an account, Admin's list shows the email they signed in with,
 * which can differ (they used another address at sign-up), so that one
 * confirms them too (2026-11-17): it is passed on as their record's email,
 * and the database still checks that under its row lock.
 */
async function confirmationFor(db: Database, prospectId: string, typed: string): Promise<string> {
  const result = await db.execute(sql`
    SELECT fp.email AS record_email, u.email AS account_email
    FROM founder_prospects fp
    LEFT JOIN "user" u ON u.id = fp.claimed_user_id
    WHERE fp.id = ${prospectId}::uuid
  `);
  const row = result.rows[0] as { record_email: string | null; account_email: string | null } | undefined;
  if (row?.record_email && !sameEmail(row.record_email, typed) && sameEmail(row.account_email, typed)) return row.record_email;
  return typed;
}

/**
 * Calls migration 0068's narrow SECURITY DEFINER boundary. The database owns
 * the dependency walk and transaction so a failure can never leave half a
 * Founder behind.
 */
export async function hardDeleteFounder(
  db: Database,
  input: HardDeleteFounderInput,
): Promise<HardDeleteFounderResult> {
  const confirmation = await confirmationFor(db, input.prospectId, input.confirmationEmail);
  const result = await db.execute(sql`
    SELECT *
    FROM hard_delete_founder(
      ${input.prospectId}::uuid,
      ${confirmation},
      ${input.reason},
      ${input.actor}
    )
  `);
  const row = result.rows[0] as
    | {
        legal_name: string | null;
        email: string;
        campaign_count: number;
        deleted_account: boolean;
        deleted_rows: number | string | bigint;
      }
    | undefined;
  if (!row) throw new Error('Founder deletion returned no result');

  return {
    legalName: row.legal_name,
    email: row.email,
    campaignCount: Number(row.campaign_count),
    deletedAccount: row.deleted_account,
    deletedRows: Number(row.deleted_rows),
  };
}

export function postgresErrorCode(error: unknown): string | null {
  let cursor: unknown = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!cursor || typeof cursor !== 'object') return null;
    const record = cursor as { code?: unknown; cause?: unknown };
    if (typeof record.code === 'string') return record.code;
    cursor = record.cause;
  }
  return null;
}

/**
 * The database's own words for a refusal (its RAISE), never the driver's
 * "Failed query: SELECT … params: …" wrapper, which shows SQL and the values
 * passed to it rather than why it said no (2026-11-17).
 */
export function postgresErrorMessage(error: unknown): string | null {
  let cursor: unknown = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!cursor || typeof cursor !== 'object') return null;
    const record = cursor as { code?: unknown; message?: unknown; cause?: unknown };
    if (typeof record.code === 'string') return typeof record.message === 'string' && record.message.trim() ? record.message : null;
    cursor = record.cause;
  }
  return null;
}

