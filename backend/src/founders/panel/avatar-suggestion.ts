/**
 * A profile picture Admin prepares for the Founder (2026-11-16).
 *
 * Admin uploads a picture of the Founder in the Admin panel; the Founder's
 * "Pick your profile picture" step offers it as the first choice after
 * "Upload your own", and choosing it saves it as their `avatar`. It is checked
 * by the very rule a Founder's own photo is (`isAvatarPhoto`, a small square
 * JPG, PNG or WebP data URL the browser made), so whatever Admin saves here the
 * Founder can always save as theirs.
 *
 * ── Where it lives ───────────────────────────────────────────────────────────
 * On the claim profile, beside `avatar` (`founder_claim_profiles.avatar_suggestion`,
 * migration 0088). A claim profile only exists once the Founder has opened the
 * invitation, and Admin often prepares the picture before that — so until then
 * it waits on the draft (`campaign_drafts.prefill_avatar_suggestion`), as the
 * other onboarding prefills do, and `ensureClaimProfile` moves it across when
 * the profile is created. Whichever holds it, this service reads and writes it,
 * and never keeps it in both.
 *
 * ── What is recorded ─────────────────────────────────────────────────────────
 * One `audit_events` row per change, saying "uploaded picture" or "removed" —
 * never the picture. Admin's session must be fresh, as for the record's other
 * writes. An anonymised record holds no pictures and takes none.
 */

import { eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { campaignDrafts } from '../../db/schema/invitations.js';
import { founderClaimProfiles } from '../../db/schema/vetting.js';
import { isAvatarPhoto } from '../../vetting/details.js';
import { insertAuditEvent, looksLikeId, refuse, type PanelActor, type PanelRefusal } from './service.js';

export type AvatarSuggestionResult = { ok: true; avatarSuggestion: string | null } | PanelRefusal;

const NOTHING_CHANGED = 'Nothing has changed.';
const NO_DRAFT = (): PanelRefusal =>
  refuse('not_found', 'There is no invitation at that address.', 'Go back to the Founder record.');
const ANONYMISED = (): PanelRefusal =>
  refuse(
    'anonymised',
    'This record was cleared under retention rules, so it holds no pictures.',
    NOTHING_CHANGED,
  );

/** The picture Admin prepared for this draft's Founder, wherever it is held. */
export async function readAvatarSuggestion(db: Database, draftId: string): Promise<AvatarSuggestionResult> {
  if (!looksLikeId(draftId)) return NO_DRAFT();
  const [draft] = await db
    .select({ staged: campaignDrafts.prefillAvatarSuggestion })
    .from(campaignDrafts)
    .where(eq(campaignDrafts.id, draftId))
    .limit(1);
  if (!draft) return NO_DRAFT();
  const [claim] = await db
    .select({ suggestion: founderClaimProfiles.avatarSuggestion })
    .from(founderClaimProfiles)
    .where(eq(founderClaimProfiles.draftId, draftId))
    .limit(1);
  return { ok: true, avatarSuggestion: claim?.suggestion ?? draft.staged ?? null };
}

/**
 * Sets, replaces (`image` a data URL) or removes (`image` null) the picture.
 * Saving the picture already there changes nothing and records nothing.
 */
export async function saveAvatarSuggestion(
  db: Database,
  who: PanelActor,
  input: { draftId: string; image: unknown },
): Promise<AvatarSuggestionResult> {
  if (!looksLikeId(input.draftId)) return NO_DRAFT();
  const image = input.image === null ? null : typeof input.image === 'string' ? input.image.trim() : undefined;
  if (image === undefined || (image !== null && !isAvatarPhoto(image))) {
    return refuse(
      'invalid_value',
      'That picture could not be used. Upload a JPG, PNG or WebP photo; it is cropped to a square and made small before it is sent.',
      NOTHING_CHANGED,
    );
  }

  return db.transaction(async (tx) => {
    const [draft] = await tx
      .select({ id: campaignDrafts.id, anonymisedAt: campaignDrafts.anonymisedAt, staged: campaignDrafts.prefillAvatarSuggestion })
      .from(campaignDrafts)
      .where(eq(campaignDrafts.id, input.draftId))
      .for('update');
    if (!draft) return NO_DRAFT();
    if (draft.anonymisedAt) return ANONYMISED();

    const [claim] = await tx
      .select({ id: founderClaimProfiles.id, anonymisedAt: founderClaimProfiles.anonymisedAt, suggestion: founderClaimProfiles.avatarSuggestion })
      .from(founderClaimProfiles)
      .where(eq(founderClaimProfiles.draftId, input.draftId))
      .for('update');
    if (claim?.anonymisedAt) return ANONYMISED();

    const prior = claim?.suggestion ?? draft.staged ?? null;
    if (prior === image) return { ok: true as const, avatarSuggestion: image };

    if (claim) {
      await tx.update(founderClaimProfiles).set({ avatarSuggestion: image }).where(eq(founderClaimProfiles.id, claim.id));
    }
    // Before the invitation is opened the draft holds it; after, never.
    const staged = claim ? null : image;
    if (staged !== draft.staged) {
      await tx
        .update(campaignDrafts)
        .set({ prefillAvatarSuggestion: staged, updatedAt: new Date() })
        .where(eq(campaignDrafts.id, draft.id));
    }

    await insertAuditEvent(tx, who, {
      action: image ? 'founder.avatar_suggestion_uploaded' : 'founder.avatar_suggestion_removed',
      targetType: 'campaign_draft',
      targetId: draft.id,
      internalReason: image
        ? prior
          ? 'Admin replaced the profile picture prepared for the Founder.'
          : 'Admin uploaded a profile picture for the Founder to choose on their profile picture step.'
        : 'Admin removed the profile picture prepared for the Founder.',
      priorValue: { avatarSuggestion: prior ? 'uploaded picture' : null },
      newValue: { avatarSuggestion: image ? 'uploaded picture' : 'removed' },
    });

    return { ok: true as const, avatarSuggestion: image };
  });
}
