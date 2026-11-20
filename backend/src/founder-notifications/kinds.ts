/**
 * The kinds of news a Founder is told on their homepage, and the groups they
 * are switched on or off by (2026-11-19).
 *
 * Restated from `shared/src/founder-dashboard/notifications.ts`, which the
 * page reads: the backend cannot import `@proovd/shared` at runtime. A test
 * (`tests/founder-notifications.test.ts`) holds the two together.
 */

export const FOUNDER_NOTIFICATION_GROUPS = {
  backers: ['backer_new', 'backer_canceled', 'threshold_reached', 'threshold_lost'],
  affiliates: ['affiliate_accepted', 'affiliate_passed'],
  posts: ['post_submitted', 'post_approved'],
  payouts: ['payouts_ready', 'payouts_attention', 'w9_requested', 'payment_ready', 'payment_released'],
} as const;

export type FounderNotificationGroup = keyof typeof FOUNDER_NOTIFICATION_GROUPS;
export type FounderNotificationKind = (typeof FOUNDER_NOTIFICATION_GROUPS)[FounderNotificationGroup][number];

export const FOUNDER_NOTIFICATION_GROUP_IDS = Object.keys(FOUNDER_NOTIFICATION_GROUPS) as FounderNotificationGroup[];

export const FOUNDER_NOTIFICATION_KINDS: readonly FounderNotificationKind[] = FOUNDER_NOTIFICATION_GROUP_IDS.flatMap(
  (group) => [...FOUNDER_NOTIFICATION_GROUPS[group]],
);

export function groupOfKind(kind: FounderNotificationKind): FounderNotificationGroup {
  return FOUNDER_NOTIFICATION_GROUP_IDS.find((group) =>
    (FOUNDER_NOTIFICATION_GROUPS[group] as readonly string[]).includes(kind),
  )!;
}

export type FounderNotificationPreferences = Record<FounderNotificationGroup, boolean>;

/** What a notification carries besides its kind: only what its sentence needs. */
export interface FounderNotificationDetail {
  /** A backer's email, or an affiliate's public handle. */
  who?: string | null;
  plan?: string | null;
  /** Integer cents, as a decimal string. */
  amountCents?: string | null;
  backers?: number | null;
  threshold?: number | null;
  associationId?: string | null;
  state?: string | null;
  /** ISO instant. */
  dueAt?: string | null;
}
