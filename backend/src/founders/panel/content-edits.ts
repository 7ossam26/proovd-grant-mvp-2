/**
 * Admin changes to a campaign's content that are bigger than one field:
 * adding and removing an FAQ, a plan, an upload (logo or product visual), a
 * product link or a social link. 2026-11-15 — "Admin should be fully able to
 * edit the campaign after the Founder is done with it."
 *
 * ── The same rules as `editSetupField` ─────────────────────────────────────
 *  · Every change may carry an internal reason (optional since 2026-11-16 —
 *    with none, History says it was a direct edit), and is recorded twice in the
 *    transaction that makes it: in `campaign_admin_field_edits` (what History
 *    shows, keyed `<kind>.<rowId>`, labelled by `contentRowLabel`) and in
 *    `audit_events`.
 *  · The draft version moves by one.
 *  · Before launch only. Once `campaign_live_at` is set, §20 gives none of
 *    these a direct live path — a new plan or a removed one is a reviewed
 *    change — so each is refused with that reason.
 *
 * ── Why these do not call the Founder's writers for plans and FAQs ─────────
 * `upsertFaq`, `deleteFaq`, `upsertRewardPackage` and `deleteRewardPackage`
 * refuse outside the Founder's own build statuses, and Admin reviews the
 * campaign after those have passed. Uploads, product links and social links
 * DO reuse the Founder's writers: none of those is status-gated, and the file
 * checks in `verifyUpload` are exactly the ones a Founder's upload passes.
 */

import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import type { ObjectStorage } from '../../storage/object-storage.js';
import { campaignBuild, campaignFaqs, campaignRewardPackages } from '../../db/schema/build.js';
import { campaignAdminFieldEdits } from '../../db/schema/admin-founder-panel.js';
import {
  campaignAssets,
  campaignSocialProfiles,
  campaignVisualLinks,
} from '../../db/schema/workspace.js';
import { recomputeBuildStatus } from '../../campaign/service.js';
import { requestUpload, verifyUpload } from '../../workspace/uploads.js';
import { addVisualLink } from '../../workspace/visual-links.js';
import { addSocialProfile } from '../../workspace/socials.js';
import {
  bumpDraftVersion,
  DIRECT_EDIT_REASON,
  insertAuditEvent,
  lockCampaign,
  looksLikeId,
  refuse,
  type PanelActor,
  type PanelRefusal,
  type Tx,
} from './service.js';
import type { SetupFieldMateriality } from './setup-fields.js';
import {
  MAX_PAGE_DESIGN_BYTES,
  describePageDesign,
  normalizeBrand,
  normalizeChecks,
  normalizeIdeas,
  normalizeInterview,
  normalizeItems,
  normalizeReviews,
  normalizeUpdates,
  pageDesignOf,
  readPageDesign,
  type PageDesign,
  type PageDesignChecks,
  type PageDesignReviews,
  type PageDesignUpdates,
} from './page-design.js';
import { normalizeCheckoutSettings, type CheckoutFormSettings } from '../../reservations/checkout-form.js';

export interface ContentEditResult {
  ok: true;
  /** The FAQ, plan, upload, link or social row that was added or removed. */
  id: string;
  draftVersion: number;
  editId: string;
}

const NOTHING_CHANGED = 'Nothing has changed.';
const MISSING_CAMPAIGN = (): PanelRefusal =>
  refuse('not_found', 'There is no campaign at that address.', 'Go back to the Founder record.');

/**
 * A reason is optional (2026-11-16). Everything here runs before launch only,
 * where Admin edits the page directly; with none typed, History records the
 * change as a direct edit.
 */
function reasonOf(raw: string): string | PanelRefusal {
  const reason = raw.trim();
  return reason ? reason.slice(0, 20000) : DIRECT_EDIT_REASON;
}

/** Locks the campaign and refuses an archived or live one. */
async function openForEdit(tx: Tx, campaignId: string, what: string): Promise<PanelRefusal | null> {
  const campaign = await lockCampaign(tx, campaignId);
  if (!campaign) return MISSING_CAMPAIGN();
  if (campaign.archivedAt !== null) {
    return refuse('archived', 'This campaign is archived, so its saved values are a historical record.', NOTHING_CHANGED);
  }
  if (campaign.campaignLiveAt !== null) {
    return refuse(
      'live_edit_refused',
      `The campaign is live. §20 gives ${what} no direct path once a campaign is live; it is a reviewed change.`,
      NOTHING_CHANGED,
    );
  }
  return null;
}

/** The same gate without holding the lock, for steps that do their own writes. */
async function checkOpen(db: Database, campaignId: string, what: string): Promise<PanelRefusal | null> {
  return db.transaction((tx) => openForEdit(tx, campaignId, what));
}

/** The two records every change leaves, and the draft version it moves. */
async function record(
  tx: Tx,
  who: PanelActor,
  input: {
    campaignId: string;
    fieldKey: string;
    prior: string | null;
    next: string | null;
    internalReason: string;
    materiality: SetupFieldMateriality;
    action: string;
    evidence: Record<string, unknown>;
  },
): Promise<{ draftVersion: number; editId: string }> {
  const draftVersion = await bumpDraftVersion(tx, input.campaignId, who.actor);
  const [edit] = await tx
    .insert(campaignAdminFieldEdits)
    .values({
      campaignId: input.campaignId,
      fieldKey: input.fieldKey,
      priorValue: input.prior,
      newValue: input.next,
      internalReason: input.internalReason,
      materiality: input.materiality,
      actor: who.actor,
    })
    .returning({ id: campaignAdminFieldEdits.id });
  await insertAuditEvent(tx, who, {
    action: input.action,
    targetType: 'campaign',
    targetId: input.campaignId,
    internalReason: input.internalReason,
    priorValue: { fieldKey: input.fieldKey, value: input.prior },
    newValue: { fieldKey: input.fieldKey, value: input.next, materiality: input.materiality, draftVersion },
    evidenceLinks: input.evidence,
  });
  return { draftVersion, editId: edit!.id };
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/* ── FAQs ──────────────────────────────────────────────────────────────────── */

export async function addCampaignFaq(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; question: unknown; answer: unknown; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;
  const question = text(input.question);
  const answer = typeof input.answer === 'string' ? input.answer.trim() : '';
  if (!question || !answer) {
    return refuse('invalid_value', 'An FAQ needs both a question and an answer.', 'Nothing you entered was lost.');
  }
  if (question.length > 500) {
    return refuse('invalid_value', 'A question is at most 500 characters.', 'Nothing you entered was lost.');
  }

  const outcome = await db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'adding an FAQ');
    if (closed) return closed;
    const [last] = await tx
      .select({ sortOrder: sql<number>`coalesce(max(${campaignFaqs.sortOrder}), -1)::int` })
      .from(campaignFaqs)
      .where(eq(campaignFaqs.campaignId, input.campaignId));
    const [row] = await tx
      .insert(campaignFaqs)
      .values({ campaignId: input.campaignId, question, answer, sortOrder: (last?.sortOrder ?? -1) + 1 })
      .returning({ id: campaignFaqs.id });
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `faq.${row!.id}`,
      prior: null,
      next: question,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_faq_added',
      evidence: { table: 'campaign_faqs', rowId: row!.id },
    });
    return { ok: true as const, id: row!.id, ...recorded };
  });
  return outcome;
}

export async function removeCampaignFaq(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; faqId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  if (!looksLikeId(input.faqId)) return refuse('row_not_found', 'That FAQ is not on this campaign.', 'Reload the stage. Nothing has changed.');
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  return db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'removing an FAQ');
    if (closed) return closed;
    const [faq] = await tx
      .select()
      .from(campaignFaqs)
      .where(and(eq(campaignFaqs.id, input.faqId), eq(campaignFaqs.campaignId, input.campaignId)))
      .for('update');
    if (!faq) return refuse('row_not_found', 'That FAQ is not on this campaign.', 'Reload the stage. Nothing has changed.');
    await tx.delete(campaignFaqs).where(eq(campaignFaqs.id, faq.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `faq.${faq.id}`,
      prior: faq.question,
      next: null,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_faq_removed',
      evidence: { table: 'campaign_faqs', rowId: faq.id, answer: faq.answer },
    });
    return { ok: true as const, id: faq.id, ...recorded };
  });
}

/* ── Plans (reward packages) ──────────────────────────────────────────────── */

const centsOf = (value: unknown): bigint | null => {
  const raw = typeof value === 'number' ? String(value) : text(value);
  return /^\d+$/.test(raw) ? BigInt(raw) : null;
};

/** The SKU a Founder's rewards step would give this title, made unique on the campaign. */
function skuFor(title: string, taken: ReadonlySet<string>): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'plan';
  let sku = base;
  for (let n = 2; taken.has(sku); n += 1) sku = `${base}-${n}`;
  return sku;
}

export async function addCampaignReward(
  db: Database,
  who: PanelActor,
  input: {
    campaignId: string;
    title: unknown;
    priceCents: unknown;
    afterLaunchPriceCents: unknown;
    contents: unknown;
    fulfillmentCommitment: unknown;
    delivery: unknown;
    /**
     * How often it is billed, as the Founder's own plans keep it (2026-12-01): `month`, `year`, `both`, or words up to
     * 40 characters. Absent, it is every month, the Founder's own default; the page shows it beside the price.
     */
    billingPeriod?: unknown;
    internalReason: string;
  },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  const billingRaw = input.billingPeriod;
  const billing = billingRaw === undefined || billingRaw === null || billingRaw === ''
    ? 'month'
    : typeof billingRaw === 'string' ? billingRaw.trim().replace(/\s+/g, ' ') : null;
  if (billing === null || billing.length === 0 || billing.length > 40) {
    return refuse('invalid_value', 'How often a plan is billed is every month, every year, both, or a few words of at most 40 characters.', 'Nothing you entered was lost.');
  }

  const title = text(input.title);
  const contents = typeof input.contents === 'string' ? input.contents.trim() : '';
  const price = centsOf(input.priceCents);
  const afterRaw = input.afterLaunchPriceCents;
  const after = afterRaw === null || afterRaw === undefined || afterRaw === '' ? null : centsOf(afterRaw);
  const kept = 'Nothing you entered was lost.';
  if (!title || title.length > 500) return refuse('invalid_value', 'A plan needs a name of at most 500 characters.', kept);
  if (price === null || price <= 0n) return refuse('invalid_value', 'A plan needs a pre-order price above zero, in whole cents.', kept);
  if (afterRaw !== null && afterRaw !== undefined && afterRaw !== '' && after === null) {
    return refuse('invalid_value', 'The after-launch price must be in whole cents.', kept);
  }
  if (after !== null && after < price) return refuse('invalid_value', 'The after-launch price must be at least the pre-order price.', kept);
  if (!contents) return refuse('invalid_value', 'A plan needs at least one line saying what is included.', kept);
  const commitment =
    (typeof input.fulfillmentCommitment === 'string' ? input.fulfillmentCommitment.trim() : '') || contents;
  const delivery = text(input.delivery).slice(0, 500);

  const outcome = await db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'adding a plan');
    if (closed) return closed;
    const existing = await tx
      .select({ sku: campaignRewardPackages.sku, sortOrder: campaignRewardPackages.sortOrder })
      .from(campaignRewardPackages)
      .where(eq(campaignRewardPackages.campaignId, input.campaignId));
    const [row] = await tx
      .insert(campaignRewardPackages)
      .values({
        campaignId: input.campaignId,
        sku: skuFor(title, new Set(existing.map((r) => r.sku))),
        title,
        priceCents: price,
        afterLaunchPriceCents: after,
        contents,
        fulfillmentCommitment: commitment,
        delivery,
        billingPeriod: billing,
        sortOrder: existing.reduce((top, r) => Math.max(top, r.sortOrder), -1) + 1,
      })
      .returning({ id: campaignRewardPackages.id });
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `reward.${row!.id}`,
      prior: null,
      next: `${title} · ${price.toString()}`,
      internalReason: reason,
      materiality: 'material_to_creator_terms',
      action: 'campaign.admin_reward_added',
      evidence: { table: 'campaign_reward_packages', rowId: row!.id },
    });
    return { ok: true as const, id: row!.id, ...recorded };
  });
  // Whether the build has its required plan is derived; re-mirror it.
  if (outcome.ok) await recomputeBuildStatus(db, input.campaignId);
  return outcome;
}

export async function removeCampaignReward(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; packageId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const gone = refuse('row_not_found', 'That plan is not on this campaign.', 'Reload the stage. Nothing has changed.');
  if (!looksLikeId(input.packageId)) return gone;
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  const outcome = await db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'removing a plan');
    if (closed) return closed;
    const [plan] = await tx
      .select()
      .from(campaignRewardPackages)
      .where(and(eq(campaignRewardPackages.id, input.packageId), eq(campaignRewardPackages.campaignId, input.campaignId)))
      .for('update');
    if (!plan) return gone;
    await tx.delete(campaignRewardPackages).where(eq(campaignRewardPackages.id, plan.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `reward.${plan.id}`,
      prior: `${plan.title} · ${plan.priceCents.toString()}`,
      next: null,
      internalReason: reason,
      materiality: 'material_to_creator_terms',
      action: 'campaign.admin_reward_removed',
      evidence: { table: 'campaign_reward_packages', rowId: plan.id, sku: plan.sku },
    });
    return { ok: true as const, id: plan.id, ...recorded };
  });
  if (outcome.ok) await recomputeBuildStatus(db, input.campaignId);
  return outcome;
}

/* ── Uploads: the logo and the product visuals ────────────────────────────── */

export type UploadGrantResult =
  | { ok: true; assetId: string; url: string; requiredHeaders: Record<string, string>; expiresAt: string }
  | PanelRefusal;

/** What an upload is, in History. */
const uploadLabel = (purpose: string | undefined): string =>
  purpose === 'logo'
    ? 'Logo'
    : purpose === 'interview_audio'
      ? 'Interview audio'
      : purpose === 'workflow_shot'
        ? 'How it works picture'
        : 'Product visual';

/** The purposes Admin may upload under; anything else is a product visual, as it always was. */
const ADMIN_UPLOAD_PURPOSES = ['logo', 'interview_audio', 'workflow_shot'] as const;
const uploadPurpose = (raw: unknown): (typeof ADMIN_UPLOAD_PURPOSES)[number] | 'visual' =>
  (ADMIN_UPLOAD_PURPOSES as readonly unknown[]).includes(raw) ? (raw as (typeof ADMIN_UPLOAD_PURPOSES)[number]) : 'visual';

/**
 * Step one of an Admin upload: the same one-object grant a Founder's upload
 * gets. Nothing is on the campaign yet — the file is only counted once
 * `verifyCampaignUpload` has checked the bytes that arrived.
 */
export async function requestCampaignUpload(
  db: Database,
  storage: ObjectStorage,
  who: PanelActor,
  input: {
    campaignId: string;
    purpose: unknown;
    contentType: unknown;
    byteSize: unknown;
    checksumSha256: unknown;
    filename: unknown;
  },
): Promise<UploadGrantResult> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const closed = await checkOpen(db, input.campaignId, 'changing an upload');
  if (closed) return closed;
  const result = await requestUpload(db, storage, {
    campaignId: input.campaignId,
    purpose: uploadPurpose(input.purpose),
    contentType: text(input.contentType),
    byteSize: Number(input.byteSize ?? 0),
    checksumSha256: text(input.checksumSha256),
    ...(typeof input.filename === 'string' && input.filename.trim() ? { originalFilename: input.filename.trim().slice(0, 300) } : {}),
    actor: who.actor,
  });
  if (!result.ok) {
    return refuse(result.code, result.message, 'Nothing else has changed. Try a different file.');
  }
  return {
    ok: true,
    assetId: result.assetId,
    url: result.url,
    requiredHeaders: result.requiredHeaders,
    expiresAt: result.expiresAt.toISOString(),
  };
}

/**
 * Step two: checks the bytes that arrived, and puts the file on the campaign.
 *
 * The picture in "Keep the moment" (`workflow_shot`, 2026-11-20) is one slot,
 * so a new one takes the place of the one before: the earlier picture comes
 * off the campaign in the same transaction, and History shows it as what was
 * there. Taking Admin's picture off then goes back to the page's default — the
 * Founder's first product picture — and never to an older replacement.
 *
 * The logo and the interview recording are one slot each on the page too (it
 * shows the latest), so Admin's "Replace" takes the earlier one off the same
 * way (2026-12-01): before, the earlier file stayed on the campaign and came
 * back onto the page the moment the new one was removed.
 */
const ONE_SLOT: ReadonlySet<string> = new Set(['workflow_shot', 'logo', 'interview_audio']);

export async function verifyCampaignUpload(
  db: Database,
  storage: ObjectStorage,
  who: PanelActor,
  input: { campaignId: string; assetId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const missing = refuse('row_not_found', 'That upload is not on this campaign.', 'Upload the file again. Nothing has changed.');
  if (!looksLikeId(input.assetId)) return missing;
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;
  const closed = await checkOpen(db, input.campaignId, 'changing an upload');
  if (closed) return closed;

  const verified = await verifyUpload(db, storage, { assetId: input.assetId, campaignId: input.campaignId, actor: who.actor });
  if (!verified) return missing;
  if (verified.state !== 'stored') {
    return refuse(
      'file_rejected',
      `That file could not be used (${String(verified.rejection ?? 'unreadable').replace(/_/g, ' ')}).`,
      'Nothing else has changed. Try a different file.',
    );
  }

  return db.transaction(async (tx) => {
    const [asset] = await tx.select().from(campaignAssets).where(eq(campaignAssets.id, input.assetId));
    // Only a picture that is itself on the campaign takes another's place: one already taken off replaces nothing.
    const replaced =
      asset && ONE_SLOT.has(asset.purpose) && asset.removedAt === null
        ? await tx
            .update(campaignAssets)
            .set({ removedAt: new Date(), removedBy: who.actor, approvedAt: null, approvedBy: null, updatedAt: new Date() })
            .where(
              and(
                eq(campaignAssets.campaignId, input.campaignId),
                eq(campaignAssets.purpose, asset.purpose),
                eq(campaignAssets.state, 'stored'),
                isNull(campaignAssets.removedAt),
                ne(campaignAssets.id, input.assetId),
              ),
            )
            .returning({ id: campaignAssets.id, originalFilename: campaignAssets.originalFilename })
        : [];
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `asset.${input.assetId}`,
      prior: replaced.length ? `${uploadLabel(asset?.purpose)}: ${replaced.map((row) => row.originalFilename ?? 'file').join(', ')}` : null,
      next: `${uploadLabel(asset?.purpose)}: ${asset?.originalFilename ?? 'file'}`,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_upload_added',
      evidence: {
        table: 'campaign_assets',
        rowId: input.assetId,
        storageKey: asset?.storageKey ?? null,
        ...(replaced.length ? { replaced: replaced.map((row) => row.id) } : {}),
      },
    });
    return { ok: true as const, id: input.assetId, ...recorded };
  });
}

/** Takes a file off the campaign. The row stays, as the Founder's own removal leaves it. */
export async function removeCampaignUpload(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; assetId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const missing = refuse('row_not_found', 'That upload is not on this campaign.', 'Reload the stage. Nothing has changed.');
  if (!looksLikeId(input.assetId)) return missing;
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  return db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'removing an upload');
    if (closed) return closed;
    const [asset] = await tx
      .select()
      .from(campaignAssets)
      .where(and(eq(campaignAssets.id, input.assetId), eq(campaignAssets.campaignId, input.campaignId), isNull(campaignAssets.removedAt)))
      .for('update');
    if (!asset) return missing;
    const now = new Date();
    await tx
      .update(campaignAssets)
      .set({ removedAt: now, removedBy: who.actor, approvedAt: null, approvedBy: null, updatedAt: now })
      .where(eq(campaignAssets.id, asset.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `asset.${asset.id}`,
      prior: `${uploadLabel(asset.purpose)}: ${asset.originalFilename ?? 'file'}`,
      next: null,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_upload_removed',
      evidence: { table: 'campaign_assets', rowId: asset.id, storageKey: asset.storageKey },
    });
    return { ok: true as const, id: asset.id, ...recorded };
  });
}

/* ── Product links and social links ───────────────────────────────────────── */

export async function addCampaignVisualLink(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; url: unknown; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;
  const closed = await checkOpen(db, input.campaignId, 'adding a product link');
  if (closed) return closed;

  const added = await addVisualLink(db, { campaignId: input.campaignId, url: text(input.url), actor: who.actor });
  if (!added.ok) return refuse('invalid_value', added.message, 'Nothing you entered was lost.');
  return db.transaction(async (tx) => {
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `visual_link.${added.id}`,
      prior: null,
      next: added.url,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_product_link_added',
      evidence: { table: 'campaign_visual_links', rowId: added.id },
    });
    return { ok: true as const, id: added.id, ...recorded };
  });
}

export async function removeCampaignVisualLink(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; linkId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const missing = refuse('row_not_found', 'That product link is not on this campaign.', 'Reload the stage. Nothing has changed.');
  if (!looksLikeId(input.linkId)) return missing;
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  return db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'removing a product link');
    if (closed) return closed;
    const [link] = await tx
      .select()
      .from(campaignVisualLinks)
      .where(and(eq(campaignVisualLinks.id, input.linkId), eq(campaignVisualLinks.campaignId, input.campaignId), isNull(campaignVisualLinks.removedAt)))
      .for('update');
    if (!link) return missing;
    const now = new Date();
    await tx
      .update(campaignVisualLinks)
      .set({ removedAt: now, removedBy: who.actor, updatedAt: now })
      .where(eq(campaignVisualLinks.id, link.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `visual_link.${link.id}`,
      prior: link.url,
      next: null,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_product_link_removed',
      evidence: { table: 'campaign_visual_links', rowId: link.id },
    });
    return { ok: true as const, id: link.id, ...recorded };
  });
}

/**
 * Adds a social link on the Founder's behalf. It is checked the way the
 * Founder's own link is, and it carries no "I control this account" statement:
 * that is the Founder's to make (§1.4), so Admin's link is recorded without it.
 */
export async function addCampaignSocial(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; url: unknown; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;
  const closed = await checkOpen(db, input.campaignId, 'adding a social link');
  if (closed) return closed;

  const added = await addSocialProfile(db, {
    campaignId: input.campaignId,
    url: text(input.url),
    controlsConfirmed: false,
    actor: who.actor,
  });
  if (!added.ok) return refuse('invalid_value', added.message, 'Nothing you entered was lost.');
  return db.transaction(async (tx) => {
    const [social] = await tx.select({ url: campaignSocialProfiles.url }).from(campaignSocialProfiles).where(eq(campaignSocialProfiles.id, added.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `social.${added.id}`,
      prior: null,
      next: social?.url ?? text(input.url),
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_social_added',
      evidence: { table: 'campaign_social_profiles', rowId: added.id, accessible: added.check.accessible },
    });
    return { ok: true as const, id: added.id, ...recorded };
  });
}

export async function removeCampaignSocial(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; socialId: string; internalReason: string },
): Promise<ContentEditResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const missing = refuse('row_not_found', 'That social link is not on this campaign.', 'Reload the stage. Nothing has changed.');
  if (!looksLikeId(input.socialId)) return missing;
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;

  return db.transaction(async (tx) => {
    const closed = await openForEdit(tx, input.campaignId, 'removing a social link');
    if (closed) return closed;
    const [social] = await tx
      .select()
      .from(campaignSocialProfiles)
      .where(and(eq(campaignSocialProfiles.id, input.socialId), eq(campaignSocialProfiles.campaignId, input.campaignId), isNull(campaignSocialProfiles.removedAt)))
      .for('update');
    if (!social) return missing;
    const now = new Date();
    await tx
      .update(campaignSocialProfiles)
      .set({ removedAt: now, removedBy: who.actor, updatedAt: now })
      .where(eq(campaignSocialProfiles.id, social.id));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: `social.${social.id}`,
      prior: social.url,
      next: null,
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.admin_social_removed',
      evidence: { table: 'campaign_social_profiles', rowId: social.id },
    });
    return { ok: true as const, id: social.id, ...recorded };
  });
}

/* ── The page's design, from the page editor (2026-11-16) ─────────────────── */

/**
 * Saves what Admin set for the page that is design rather than copy: the
 * brand, the editor's per-element changes, the check marks, the idea box's
 * lines, the reviews section and the interview transcript (`page-design.ts`).
 * Any may be sent alone; what is not sent is kept. Recorded in History as
 * "Page design".
 *
 * Before launch only, like every change here — except the reviews (2026-11-16):
 * Admin switches the section on "when there are enough reviews", which is
 * after launch as often as not. A change to the reviews alone goes through on
 * a live campaign, and there, like any live change, it needs its reason.
 *
 * The checkout form's questions (2026-11-20) are the other exception, for the
 * same kind of reason: they are not on the page a backer was shown, and a
 * campaign that went live before anybody wrote them would otherwise keep a
 * form with nothing of its Founder's in it for its whole run.
 */
export async function savePageDesign(
  db: Database,
  who: PanelActor,
  input: {
    campaignId: string;
    items?: unknown;
    brand?: unknown;
    checks?: unknown;
    ideas?: unknown;
    reviews?: unknown;
    interview?: unknown;
    updates?: unknown;
    checkout?: unknown;
    internalReason: string;
  },
): Promise<{ ok: true; design: PageDesign; draftVersion: number; editId: string } | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) return MISSING_CAMPAIGN();
  const sent = (['items', 'brand', 'checks', 'ideas', 'reviews', 'interview', 'updates', 'checkout'] as const).filter((key) => input[key] !== undefined);
  if (!sent.length) {
    return refuse('invalid_value', 'Send something the page editor changed: the page, its brand, its check marks, idea lines, reviews, interview, updates or checkout questions.', NOTHING_CHANGED);
  }
  const items = input.items === undefined ? undefined : normalizeItems(input.items);
  const brand = input.brand === undefined ? undefined : normalizeBrand(input.brand);
  const checks = input.checks === undefined ? undefined : normalizeChecks(input.checks);
  const ideas = input.ideas === undefined ? undefined : normalizeIdeas(input.ideas);
  const reviews = input.reviews === undefined ? undefined : normalizeReviews(input.reviews);
  const interview = input.interview === undefined ? undefined : normalizeInterview(input.interview);
  const updates = input.updates === undefined ? undefined : normalizeUpdates(input.updates);
  const checkout = input.checkout === undefined ? undefined : normalizeCheckoutSettings(input.checkout);
  if (checkout === 'invalid') {
    return refuse(
      'invalid_value',
      'The checkout questions take a job of at most 120 characters, no alternatives or two to four of them, and at most eight segments, each name at most 60 characters.',
      NOTHING_CHANGED,
    );
  }
  if ([items, brand, checks, ideas, reviews, interview, updates].includes('invalid')) {
    return refuse('invalid_value', 'That is not a design the page editor writes.', NOTHING_CHANGED);
  }
  const reason = reasonOf(input.internalReason);
  if (typeof reason !== 'string') return reason;
  // The reviews and the checkout questions may change on a live campaign; nothing sent beside them may.
  const liveAllowed = sent.every((key) => key === 'reviews' || key === 'checkout');
  const liveChange = sent.map((key) => (key === 'reviews' ? 'reviews' : 'checkout questions')).join(' and ');

  return db.transaction(async (tx) => {
    if (liveAllowed) {
      const campaign = await lockCampaign(tx, input.campaignId);
      if (!campaign) return MISSING_CAMPAIGN();
      if (campaign.archivedAt !== null) {
        return refuse('archived', 'This campaign is archived, so its saved values are a historical record.', NOTHING_CHANGED);
      }
      if (campaign.campaignLiveAt !== null && !input.internalReason.trim()) {
        return refuse('reason_required', `The campaign is live, so a change to its ${liveChange} carries a reason.`, 'Say why it changes now. Nothing has changed.');
      }
    } else {
      const closed = await openForEdit(tx, input.campaignId, 'the page design');
      if (closed) return closed;
    }
    // The build row may not exist yet; creating it invents nothing (every column stays null).
    await tx.insert(campaignBuild).values({ campaignId: input.campaignId, updatedBy: who.actor }).onConflictDoNothing();
    const [row] = await tx
      .select({ pageDesign: campaignBuild.pageDesign })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, input.campaignId))
      .for('update');
    const prior = readPageDesign(row?.pageDesign ?? null);
    const next: PageDesign = pageDesignOf({
      brand: brand === undefined ? (prior?.brand ?? null) : (brand as PageDesign['brand']),
      items: items === undefined ? (prior?.items ?? {}) : (items as PageDesign['items']),
      checks: checks === undefined ? (prior?.checks ?? null) : (checks as PageDesignChecks | null),
      ideas: ideas === undefined ? (prior?.ideas ?? []) : (ideas as string[]),
      reviews: reviews === undefined ? (prior?.reviews ?? null) : (reviews as PageDesignReviews | null),
      interview: interview === undefined ? (prior?.interview ?? null) : (interview as { transcript: string } | null),
      updates: updates === undefined ? (prior?.updates ?? null) : (updates as PageDesignUpdates | null),
      checkout: checkout === undefined ? (prior?.checkout ?? null) : (checkout as CheckoutFormSettings | null),
    });
    if (JSON.stringify(next).length > MAX_PAGE_DESIGN_BYTES) {
      return refuse('too_large', 'That is more change than one page holds.', NOTHING_CHANGED);
    }
    await tx
      .update(campaignBuild)
      .set({ pageDesign: next, updatedAt: new Date(), updatedBy: who.actor })
      .where(eq(campaignBuild.campaignId, input.campaignId));
    const recorded = await record(tx, who, {
      campaignId: input.campaignId,
      fieldKey: 'build.page_design',
      prior: describePageDesign(prior),
      next: describePageDesign(next),
      internalReason: reason,
      materiality: 'non_material',
      action: 'campaign.page_design_saved',
      evidence: { table: 'campaign_build', column: 'page_design' },
    });
    return { ok: true as const, design: next, ...recorded };
  });
}
