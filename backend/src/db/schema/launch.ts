/**
 * Coordinated launch, first-post verification, and required Creator failure —
 * Spec §17, §29.6, §33.4.5–§33.4.9 (Phase 14a).
 *
 * Three tables:
 *
 * `campaign_launches`        one row per campaign, written when the idempotent
 *                            five-step activation runs. Its uniqueness on the
 *                            campaign is the backstop behind the idempotency key:
 *                            running the launch twice produces one row, one live
 *                            state, and one set of messages (§33.4.6).
 * `creator_post_submissions` §17's first-post record: a Creator's submitted post
 *                            URL and the Admin verification that follows —
 *                            passed, correction_needed, or rejected — with the
 *                            seven-check checklist, the correction and its due
 *                            time, and the preserved enforcement evidence.
 * `required_creator_failures` §29.6's record: the failure recorded once, the
 *                            replacement designation, and the three-business-day
 *                            deadline computed once and carrying its calendar
 *                            version. A trigger refuses to reset any of it.
 *
 * ── Verification moves no money, and the schema has nowhere to put any ───────
 * `creator_post_submissions` carries no amount, no percentage, no reservation
 * id, and no ledger column. §17: "Post verification … never releases
 * fixed-payment money" (§33.4.7). The outcome decides only whether traffic may
 * later finalize; it is a compliance record, not a payment one.
 *
 * ── The deadline is computed once and cannot be reset (§29.6, §33.4.9) ───────
 * `due_at` and `due_calendar_version` are written at the single recording of
 * the failure and made immutable by trigger — the same posture the listing
 * clocks take, because §29.6 forbids a retry or edit silently moving a deadline
 * already promised.
 */

import {
  pgTable,
  pgEnum,
  uuid,
  boolean,
  integer,
  smallint,
  text,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { campaigns, campaignAffiliateAssociations } from './domain.js';
import { listingFeeRefunds } from './listing.js';

/* ── Enums (migration 0020) ────────────────────────────────────────────────── */

/**
 * §17's first-post lifecycle. `submitted` is the Creator's act; the three
 * verification outcomes are the Admin's. Mirrors shared `POST_VERIFICATION_OUTCOMES`
 * plus the pre-verification `submitted`; drift-tested in `launch/logic.ts`.
 *
 * `removed` (2026-11-20, 0098) is not one of §17's outcomes: it is an accepted
 * post Admin took off afterwards (`removeAcceptedPost`). It stops counting as
 * accepted everywhere, and nothing else about the affiliate changes.
 */
export const postVerificationStatus = pgEnum('post_verification_status', [
  'submitted',
  'passed',
  'correction_needed',
  'rejected',
  'removed',
]);

/** §29.6's replacement window outcome. */
export const creatorFailureStatus = pgEnum('creator_failure_status', [
  'replacement_pending',
  'replacement_ready',
  'replacement_failed',
]);

/* ── campaign_launches (§17, §33.4.5, §33.4.6) ─────────────────────────────── */

export const campaignLaunches = pgTable(
  'campaign_launches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** One launch per campaign — the "one state" backstop behind the idempotency key. */
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id),
    /** When the activation actually ran. */
    launchedAt: timestamp('launched_at', { withTimezone: true }).notNull(),
    /** §21: the `campaign_live_at` anchor it fired at. Links activate at exactly this. */
    campaignLiveAt: timestamp('campaign_live_at', { withTimezone: true }).notNull(),
    /** How many scheduled Creator tracking links step 2 activated. */
    activatedLinkCount: integer('activated_link_count').notNull().default(0),
    actor: text('actor').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    campaignIdx: uniqueIndex('campaign_launches_campaign_idx').on(t.campaignId),
  }),
);

/* ── creator_post_submissions (§17, §33.4.7, §33.4.8) ──────────────────────── */

export const creatorPostSubmissions = pgTable(
  'creator_post_submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    associationId: uuid('association_id')
      .notNull()
      .references(() => campaignAffiliateAssociations.id),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id),

    /** §17 step 4: "the public post URL." */
    postUrl: text('post_url').notNull(),
    /** The channel the Creator posted on, when stated. */
    channel: text('channel'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull(),
    /** `user:<id>` — the Creator's own session. Immutable by trigger. */
    submittedBy: text('submitted_by').notNull(),

    status: postVerificationStatus('status').notNull().default('submitted'),

    /* ── The §17 verification, recorded by Admin ─────────────────────────────── */
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedBy: text('verified_by'),
    /** The seven §17 checks, each with its recorded boolean result. */
    checklist: jsonb('checklist'),

    /** correction_needed: the exact correction and when it is due (§17). */
    correctionDetail: text('correction_detail'),
    correctionDueAt: timestamp('correction_due_at', { withTimezone: true }),

    /** rejected: the enforcement review and the preserved evidence (§17). */
    enforcementReason: text('enforcement_reason'),
    /** §17: "preserve evidence." A reference/snapshot of what was reviewed. */
    evidence: jsonb('evidence'),

    /**
     * The picture the post's platform shows for it (2026-11-20, 0095): its
     * address on the platform's own picture host, or a small data URL of it.
     * Read when Admin accepts the post; a picture for the Founder's homepage
     * and no part of the §17 record (`live/post-stills.ts`).
     */
    still: text('still'),
    /** When the still was last asked for; a post with none is asked for again after a while. */
    stillCheckedAt: timestamp('still_checked_at', { withTimezone: true }),
    /**
     * How far across its still the dashboard's frame looks (2026-11-20, 0100): 0 the picture's left edge, 100 its
     * right. Null is the centre, where every post is until Admin slides it (`setPostStillPosition`).
     */
    stillX: smallint('still_x'),
    /**
     * The affiliate said which picture the post is shown with, or that it has none (2026-12-01, 0119): Proovd then
     * never reads one from the page in its place, and a post with none is drawn with the placeholder.
     */
    stillChosen: boolean('still_chosen').notNull().default(false),
    /**
     * How the post's picture is framed wherever a dashboard draws it (2026-12-01, 0119): { fit, x, y, zoom }, set by
     * the affiliate as they hand it in and by Admin after. Null is the picture's middle, filling its frame.
     */
    stillCrop: jsonb('still_crop'),
    /** How the post's picture is framed in Active posts (2026-12-02, 0120): `stillCrop` is Live Posts'. Null is its middle. */
    stillCropTile: jsonb('still_crop_tile'),
    /**
     * A post that is a page of writing (a blog post), as words to read (2026-11-20, 0097): its title, where it is
     * from, and its headings, paragraphs, quotes, list items and code. Read once when Admin accepts the post
     * (`live/post-stills.ts`); null for a post with no writing to show. No part of the §17 record.
     */
    article: jsonb('article'),
    /** When the writing was looked for: each post is looked at once. */
    articleCheckedAt: timestamp('article_checked_at', { withTimezone: true }),
    /**
     * A post on X as X hands it over (2026-12-02, 0121): who posted it, its words and attachments, when, and the post it
     * quotes. Its card on a Founder's dashboard is drawn from it (`live/post-stills.ts`). No part of the §17 record.
     */
    xPost: jsonb('x_post'),
    /** When the post on X was last asked for; one that could not be read is asked for again after a while. */
    xPostCheckedAt: timestamp('x_post_checked_at', { withTimezone: true }),
    /**
     * A podcast episode as Spotify and Apple say it (2026-12-02, 0122): its title, show, length, art, and the whole
     * episode's sound, which its card plays (`affiliates/podcast-episode.ts`). No part of the §17 record.
     */
    episode: jsonb('episode'),
    /** When the episode was last asked for; one that could not be read is asked for again after a while. */
    episodeCheckedAt: timestamp('episode_checked_at', { withTimezone: true }),
    /**
     * The video a community's post is shown by, chosen from its page as it was handed in (2026-12-02, 0123): a YouTube
     * or Vimeo video, or a file, { url, poster, platform }; its poster is the post's still. No part of the §17 record.
     */
    chosenVideo: jsonb('chosen_video'),
    /**
     * A community post's own icon (2026-12-03, 0125): on a community the dashboard has no mark of its own for, the
     * favicon of its link or the icon kept with its affiliate, as a data URL; '' where none was found; null until it
     * has been looked for (`affiliates/post-icons-kept.ts`). No part of the §17 record.
     */
    siteIcon: text('site_icon'),
    /**
     * The affiliate's own words about the post (2026-11-30, 0115): a caption, and a longer description of where and
     * how it went out. Shown with it to them and to the Founder; theirs to edit. No part of the §17 record.
     */
    caption: text('caption'),
    description: text('description'),
    /**
     * When the affiliate took the post back (2026-11-30, 0115). It is then `removed`, as one Admin removed is, and
     * left off their own list as well; handing the same link in again clears this.
     */
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    /** A repeat submission of the exact same URL is idempotent, not a second post. */
    associationUrlIdx: uniqueIndex('creator_post_submissions_association_url_idx').on(
      t.associationId,
      t.postUrl,
    ),
    associationIdx: index('creator_post_submissions_association_idx').on(
      t.associationId,
      t.submittedAt,
    ),
    campaignIdx: index('creator_post_submissions_campaign_idx').on(t.campaignId, t.status),
  }),
);

/* ── required_creator_failures (§29.6, §33.4.9, §33.12.2) ──────────────────── */

export const requiredCreatorFailures = pgTable(
  'required_creator_failures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** One per campaign: §29.6 records the failure once. */
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id),
    /** Which required launch Creator failed. */
    failedAssociationId: uuid('failed_association_id')
      .notNull()
      .references(() => campaignAffiliateAssociations.id),

    /** §29.6: "records `creator_failure_recorded_at` once." Immutable by trigger. */
    creatorFailureRecordedAt: timestamp('creator_failure_recorded_at', {
      withTimezone: true,
    }).notNull(),
    /** §29.6: "Set `creator_replacement`." The replacement designation/plan. */
    replacementDesignation: text('replacement_designation').notNull(),

    /* §29.6: "Calculate exact due timestamp using configured US business
       calendar/version; retries/edits cannot reset it." Both stored at the
       single recording and made immutable by trigger. */
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    dueCalendarVersion: text('due_calendar_version').notNull(),

    recordedBy: text('recorded_by').notNull(),

    status: creatorFailureStatus('status').notNull().default('replacement_pending'),

    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: text('resolved_by'),
    resolutionNote: text('resolution_note'),

    /** The full-listing refund the missed deadline produced (§29.6, Phase 11's path). */
    refundId: uuid('refund_id').references(() => listingFeeRefunds.id),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    campaignIdx: uniqueIndex('required_creator_failures_campaign_idx').on(t.campaignId),
  }),
);

export type CampaignLaunch = typeof campaignLaunches.$inferSelect;
export type CreatorPostSubmission = typeof creatorPostSubmissions.$inferSelect;
export type RequiredCreatorFailure = typeof requiredCreatorFailures.$inferSelect;
