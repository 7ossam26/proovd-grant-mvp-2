/**
 * Screen 16 — Your details — the record behind it.
 *
 * Founder Flow v2. The reference's `[data-hello]` page carries a username, a
 * phone number, and a date of birth. The username starts with Admin's “Saved
 * for onboarding” value and is editable here; the following Match screen reads
 * its count and type from the same draft without inventing prototype values.
 *
 * ── Why this is not `correctFounderField` ──────────────────────────────────
 * That service is §5.2's CORRECTION path: it demands a reason, because
 * `editReasonRequired` has made one mandatory on a claimed account since
 * 2026-08-16, and a settings edit is somebody changing a fact already on file.
 * This is the opposite act — the first time the fact is given, inside the
 * onboarding sequence, where there is nothing to explain and no prior value to
 * name. Demanding a reason here would put a "why are you changing this?" box in
 * front of somebody typing their own phone number for the first time.
 *
 * What it keeps from that service, because those parts are not about
 * corrections: the row is read `FOR UPDATE` inside the transaction that changes
 * it (§33.12.4), `updated_by` is the Founder's own actor string so the 0007
 * history trigger files the edit against them rather than against whoever wrote
 * the row last, an anonymised record is refused, and one `audit_events` row is
 * written in the same transaction (§25.6).
 *
 * ── A key absent from the patch writes nothing ─────────────────────────────
 * §9's autosave rule, restated: `undefined` means "not in this request", so
 * saving a phone number cannot blank a date of birth recorded on another visit.
 *
 * A Founder must be at least 18 on the day the date is saved. The browser
 * prevents younger dates from being picked, and this service repeats the rule
 * so a direct request cannot bypass it.
 */

import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { auditEvents } from '../db/schema/integrity.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { campaignDrafts } from '../db/schema/invitations.js';
import { isAtLeastFounderAge, isCalendarDate } from './age.js';

export interface FounderDetailsView {
  /** Display fallback when no username has been prepared. */
  readonly name: string | null;
  readonly username: string | null;
  readonly phone: string | null;
  /** `YYYY-MM-DD`, or null. A date, never an age. */
  readonly dateOfBirth: string | null;
  /** `preset:NN` (one of Proovd's avatars), the Founder's own photo as a data URL, or null. */
  readonly avatar: string | null;
  /**
   * A picture Admin prepared for the Founder (2026-11-16, migration 0088), as a
   * data URL `isAvatar` accepts — the profile picture step offers it first after
   * "Upload your own", and choosing it saves it as `avatar` unchanged. Null when
   * Admin has prepared none.
   */
  readonly avatarSuggestion: string | null;
  /** Admin-prepared matching summary shown on the next onboarding screen. */
  readonly affiliateMatches: number | null;
  readonly affiliateType: string | null;
  readonly affiliateTypes: string[] | null;
}

export interface FounderDetailsPatch {
  readonly username?: string | null;
  readonly phone?: string | null;
  readonly dateOfBirth?: string | null;
  readonly avatar?: string | null;
}

/** How many illustrated avatars Proovd offers (`preset:01` to `preset:12`). */
export const AVATAR_PRESETS = 12;
/** An uploaded photo is resized in the browser first; anything bigger than this was not. */
const AVATAR_PHOTO_MAX = 200_000;

/**
 * A photo this record can hold: a small JPG, PNG or WebP as a data URL. The
 * Founder's own upload and the picture Admin prepares for them (2026-11-16)
 * both pass this rule, so the Founder can always save Admin's as their own.
 */
export function isAvatarPhoto(value: string): boolean {
  return value.length <= AVATAR_PHOTO_MAX && /^data:image\/(webp|jpeg|png);base64,[a-z0-9+/]+=*$/i.test(value);
}

/** A profile picture this record can hold: a preset Proovd ships, or a small image of the Founder's own. */
export function isAvatar(value: string): boolean {
  const preset = /^preset:(\d{2})$/.exec(value);
  if (preset) {
    const n = Number(preset[1]);
    return n >= 1 && n <= AVATAR_PRESETS;
  }
  return isAvatarPhoto(value);
}

/** What the audit trail records for a picture: which preset, or that a photo was uploaded (never the image). */
const avatarNote = (value: string | null) =>
  value === null ? null : value.startsWith('preset:') ? value : 'uploaded photo';

export type SaveFounderDetailsResult =
  | { ok: true; details: FounderDetailsView }
  | { ok: false; code: 'not_found' | 'refused' | 'invalid'; message: string };

function project(row: {
  legalName: string | null;
  preferredName: string | null;
  username: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  avatar: string | null;
  avatarSuggestion: string | null;
  /** The draft's copy, which only holds a picture until the claim profile exists (it moves there). */
  stagedAvatarSuggestion: string | null;
  affiliateMatches: number | null;
  affiliateType: string | null;
  affiliateTypes: string[] | null;
}): FounderDetailsView {
  return {
    // The name the reference shows is a display name, so a preferred one wins
    // where there is one. It is shown and never written here: `legal_name` is
    // what Stripe is later given, and §5.2 keeps it on the guarded settings
    // path with its own reason and its own audit row.
    name: row.preferredName?.trim() || row.legalName?.trim() || null,
    username: row.username?.trim() || null,
    phone: row.phone?.trim() || null,
    dateOfBirth: row.dateOfBirth ?? null,
    avatar: row.avatar ?? null,
    avatarSuggestion: row.avatarSuggestion ?? row.stagedAvatarSuggestion ?? null,
    affiliateMatches: row.affiliateMatches,
    affiliateType: row.affiliateType,
    affiliateTypes: row.affiliateTypes,
  };
}

export async function readFounderDetails(
  db: Database,
  input: { campaignId: string },
): Promise<FounderDetailsView | null> {
  const [row] = await db
    .select({
      legalName: founderClaimProfiles.legalName,
      preferredName: founderClaimProfiles.preferredName,
      username: founderClaimProfiles.username,
      phone: founderClaimProfiles.phone,
      dateOfBirth: founderClaimProfiles.dateOfBirth,
      avatar: founderClaimProfiles.avatar,
      avatarSuggestion: founderClaimProfiles.avatarSuggestion,
      stagedAvatarSuggestion: campaignDrafts.prefillAvatarSuggestion,
      affiliateMatches: campaignDrafts.prefillAffiliateMatches,
      affiliateType: campaignDrafts.prefillAffiliateType,
      affiliateTypes: campaignDrafts.prefillAffiliateTypes,
    })
    .from(founderClaimProfiles)
    .innerJoin(campaignDrafts, eq(campaignDrafts.id, founderClaimProfiles.draftId))
    .where(eq(founderClaimProfiles.campaignId, input.campaignId))
    .limit(1);
  return row ? project(row) : null;
}

export async function saveFounderDetails(
  db: Database,
  input: { campaignId: string; actor: string; patch: FounderDetailsPatch },
): Promise<SaveFounderDetailsResult> {
  const { patch } = input;

  const username =
    patch.username === undefined ? undefined : (patch.username ?? '').trim() || null;
  const phone =
    patch.phone === undefined ? undefined : (patch.phone ?? '').trim() || null;
  const dob =
    patch.dateOfBirth === undefined ? undefined : (patch.dateOfBirth ?? '').trim() || null;
  const avatar =
    patch.avatar === undefined ? undefined : (patch.avatar ?? '').trim() || null;

  if (avatar !== undefined && avatar !== null && !isAvatar(avatar)) {
    return {
      ok: false,
      code: 'invalid',
      message: 'That picture could not be used. Pick one of ours, or a JPG, PNG or WebP photo.',
    };
  }

  if (dob !== undefined && dob !== null && !isCalendarDate(dob)) {
    return {
      ok: false,
      code: 'invalid',
      message: 'That is not a date we can read. Pick it from the calendar and it is saved.',
    };
  }
  if (dob !== undefined && dob !== null && !isAtLeastFounderAge(dob)) {
    return {
      ok: false,
      code: 'invalid',
      message: 'Founders must be 18 or older. Choose an eligible date of birth.',
    };
  }

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(founderClaimProfiles)
      .where(eq(founderClaimProfiles.campaignId, input.campaignId))
      .for('update')
      .limit(1);

    if (!row) {
      return {
        ok: false as const,
        code: 'not_found' as const,
        message: 'There is no record to save this against.',
      };
    }
    if (row.anonymisedAt) {
      return {
        ok: false as const,
        code: 'refused' as const,
        message:
          'This record was cleared under retention rules. Contact support and a person will pick it up.',
      };
    }

    const [draft] = await tx
      .select({
        affiliateMatches: campaignDrafts.prefillAffiliateMatches,
        affiliateType: campaignDrafts.prefillAffiliateType,
        affiliateTypes: campaignDrafts.prefillAffiliateTypes,
        stagedAvatarSuggestion: campaignDrafts.prefillAvatarSuggestion,
      })
      .from(campaignDrafts)
      .where(eq(campaignDrafts.id, row.draftId))
      .limit(1);

    const next: Record<string, unknown> = {
      updatedBy: input.actor,
      updatedAt: new Date(),
    };
    const prior: Record<string, unknown> = {};
    const wrote: Record<string, unknown> = {};

    if (username !== undefined && username !== (row.username ?? null)) {
      next['username'] = username;
      next['usernameSupplier'] = 'founder';
      next['usernameEditedAt'] = new Date();
      prior['username'] = row.username ?? null;
      wrote['username'] = username;
    }
    if (phone !== undefined && phone !== (row.phone ?? null)) {
      next['phone'] = phone;
      // §9's provenance: the Founder typed it, so the Founder supplied it.
      next['phoneSupplier'] = 'founder';
      next['phoneEditedAt'] = new Date();
      prior['phone'] = row.phone ?? null;
      wrote['phone'] = phone;
    }
    if (dob !== undefined && dob !== (row.dateOfBirth ?? null)) {
      next['dateOfBirth'] = dob;
      next['dateOfBirthSupplier'] = 'founder';
      next['dateOfBirthEditedAt'] = new Date();
      prior['dateOfBirth'] = row.dateOfBirth ?? null;
      wrote['dateOfBirth'] = dob;
    }
    if (avatar !== undefined && avatar !== (row.avatar ?? null)) {
      next['avatar'] = avatar;
      prior['avatar'] = avatarNote(row.avatar ?? null);
      wrote['avatar'] = avatarNote(avatar);
    }

    if (Object.keys(wrote).length === 0) {
      return {
        ok: true as const,
        details: project({
          ...row,
          stagedAvatarSuggestion: draft?.stagedAvatarSuggestion ?? null,
          affiliateMatches: draft?.affiliateMatches ?? null,
          affiliateType: draft?.affiliateType ?? null,
          affiliateTypes: draft?.affiliateTypes ?? null,
        }),
      };
    }

    await tx.update(founderClaimProfiles).set(next).where(eq(founderClaimProfiles.id, row.id));

    await tx.insert(auditEvents).values({
      actor: input.actor,
      targetType: 'founder_claim_profile',
      targetId: row.id,
      action: 'founder.details_provided',
      internalReason: 'Founder onboarding, your details (screen 16).',
      customerExplanation: null,
      priorValue: prior,
      newValue: wrote,
    });

    const [after] = await tx
      .select({
        legalName: founderClaimProfiles.legalName,
        preferredName: founderClaimProfiles.preferredName,
        username: founderClaimProfiles.username,
        phone: founderClaimProfiles.phone,
        dateOfBirth: founderClaimProfiles.dateOfBirth,
        avatar: founderClaimProfiles.avatar,
        avatarSuggestion: founderClaimProfiles.avatarSuggestion,
        stagedAvatarSuggestion: campaignDrafts.prefillAvatarSuggestion,
        affiliateMatches: campaignDrafts.prefillAffiliateMatches,
        affiliateType: campaignDrafts.prefillAffiliateType,
        affiliateTypes: campaignDrafts.prefillAffiliateTypes,
      })
      .from(founderClaimProfiles)
      .innerJoin(campaignDrafts, eq(campaignDrafts.id, founderClaimProfiles.draftId))
      .where(eq(founderClaimProfiles.id, row.id))
      .limit(1);

    return { ok: true as const, details: project(after ?? row) };
  });
}
