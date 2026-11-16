import { sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';

export interface HardDeleteAffiliateInput {
  prospectId: string;
  /** The affiliate's email; their handle when no email is on file. */
  confirmation: string;
  reason: string;
  actor: string;
}

export interface HardDeleteAffiliateResult {
  legalName: string | null;
  email: string | null;
  /** How many campaign relationships went with them. */
  associationCount: number;
  deletedAccount: boolean;
  deletedRows: number;
}

/**
 * Calls migration 0086's narrow SECURITY DEFINER boundary, the affiliate
 * counterpart of `hardDeleteFounder`. The database owns the dependency walk
 * and transaction so a failure can never leave half an affiliate behind.
 */
export async function hardDeleteAffiliate(
  db: Database,
  input: HardDeleteAffiliateInput,
): Promise<HardDeleteAffiliateResult> {
  const result = await db.execute(sql`
    SELECT *
    FROM hard_delete_affiliate(
      ${input.prospectId}::uuid,
      ${input.confirmation},
      ${input.reason},
      ${input.actor}
    )
  `);
  const row = result.rows[0] as
    | {
        legal_name: string | null;
        email: string | null;
        association_count: number;
        deleted_account: boolean;
        deleted_rows: number | string | bigint;
      }
    | undefined;
  if (!row) throw new Error('Affiliate deletion returned no result');

  return {
    legalName: row.legal_name,
    email: row.email,
    associationCount: Number(row.association_count),
    deletedAccount: row.deleted_account,
    deletedRows: Number(row.deleted_rows),
  };
}
