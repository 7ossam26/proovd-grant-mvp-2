import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { draftCredentials } from '../db/schema/draft-credentials.js';
import { setFounderPassword } from './claim.js';
import { auditEvents } from '../db/schema/integrity.js';

export async function hasDraftPassword(db: Database, draftId: string, campaignId: string): Promise<boolean> {
  const [prepared] = await db.select({ id: draftCredentials.draftId }).from(draftCredentials)
    .where(eq(draftCredentials.draftId, draftId));
  if (prepared) return true;
  const [chosen] = await db.select({ id: auditEvents.id }).from(auditEvents).where(and(
    eq(auditEvents.targetId, campaignId), eq(auditEvents.targetType, 'campaign'),
    eq(auditEvents.action, 'founder.password_set'),
  )).limit(1);
  return Boolean(chosen);
}

/** A draft session can prepare a NEW credential, never reset an existing account. */
export async function saveDraftPassword(
  db: Database, auth: Auth,
  input: { draftId: string; password: string; founderUserId?: string },
): Promise<'saved' | 'sign_in_required' | 'invalid_password' | 'unavailable'> {
  if (input.password.length < 12 || input.password.length > 128) return 'invalid_password';
  const ctx = await auth.$context;
  const passwordHash = await ctx.password.hash(input.password);
  return db.transaction(async tx => {
    // Claim updates this same row. A concurrent password save either finishes
    // before claim or sees the claimed owner and requires account authentication.
    const [draft] = await tx.select().from(campaignDrafts)
      .where(eq(campaignDrafts.id, input.draftId)).for('update');
    if (!draft) return 'unavailable';
    const [prospect] = await tx.select().from(founderProspects)
      .where(eq(founderProspects.id, draft.prospectId));
    if (prospect?.claimedUserId) {
      if (prospect.claimedUserId !== input.founderUserId) return 'sign_in_required';
      await setFounderPassword(db, auth, {
        userId: prospect.claimedUserId, campaignId: draft.campaignId, password: input.password,
      });
      await tx.delete(draftCredentials).where(eq(draftCredentials.draftId, input.draftId));
      return 'saved';
    }
    await tx.insert(draftCredentials).values({ draftId: input.draftId, passwordHash })
      .onConflictDoUpdate({ target: draftCredentials.draftId, set: { passwordHash } });
    return 'saved';
  });
}
