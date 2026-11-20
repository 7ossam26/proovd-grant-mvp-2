/**
 * The Founder's notifications (2026-11-19): what a Founder is told on their
 * homepage as it happens on their campaign. A new backer first of all, then an
 * affiliate's answer to their pitch, a post handed in and approved, and the
 * steps of getting paid.
 *
 * Said in the words a Founder is shown everywhere else (§3): creators, never
 * the code's own name for them, and the order threshold.
 *
 * This is the feed on the page, apart from the emails Proovd sends
 * (`notifications/registry.ts`): those are a record of what was sent to an
 * address; this is a list a Founder opens, with what is new marked until it is
 * read. Nothing here is sent anywhere.
 *
 * The kinds, their groups and their words live here so the page, the sample
 * dashboard and the backend say the same thing. The backend cannot import this
 * package at runtime, so it restates the kinds and groups
 * (`backend/src/founder-notifications/kinds.ts`) and a test holds the two
 * together.
 */

/** What a Founder can switch on or off, each a few kinds of news. */
export const FOUNDER_NOTIFICATION_GROUPS = [
  {
    id: 'backers',
    label: 'Backers',
    line: 'A new backer, a cancellation, and your order threshold.',
    kinds: ['backer_new', 'backer_canceled', 'threshold_reached', 'threshold_lost'],
  },
  {
    // The group is the affiliates' own (the name the code uses); a Founder reads of creators (§3.1).
    id: 'affiliates',
    label: 'Creators',
    line: 'A creator accepts or passes on your pitch.',
    kinds: ['affiliate_accepted', 'affiliate_passed'],
  },
  {
    id: 'posts',
    label: 'Posts',
    line: 'A post is handed in, and Proovd approves it.',
    kinds: ['post_submitted', 'post_approved'],
  },
  {
    id: 'payouts',
    label: 'Payouts',
    line: 'Your Stripe setup, your W-9 and your payments.',
    kinds: ['payouts_ready', 'payouts_attention', 'w9_requested', 'payment_ready', 'payment_released'],
  },
] as const;

export type FounderNotificationGroup = (typeof FOUNDER_NOTIFICATION_GROUPS)[number]['id'];
export type FounderNotificationKind = (typeof FOUNDER_NOTIFICATION_GROUPS)[number]['kinds'][number];

export const FOUNDER_NOTIFICATION_KINDS: readonly FounderNotificationKind[] = FOUNDER_NOTIFICATION_GROUPS.flatMap(
  (group) => [...group.kinds],
);

/** Which group a kind is switched on or off with. */
export function founderNotificationGroupOf(kind: FounderNotificationKind): FounderNotificationGroup {
  return FOUNDER_NOTIFICATION_GROUPS.find((group) => (group.kinds as readonly string[]).includes(kind))!.id;
}

/** Each group, on or off. All on until a Founder says otherwise. */
export type FounderNotificationPreferences = Record<FounderNotificationGroup, boolean>;
export const FOUNDER_NOTIFICATIONS_ALL_ON: FounderNotificationPreferences = {
  backers: true,
  affiliates: true,
  posts: true,
  payouts: true,
};

/**
 * What a notification carries besides its kind. Only what its sentence needs,
 * and only what a Founder is already shown elsewhere: a backer is their email
 * and what they chose (the operational share, §19), an affiliate is their
 * public handle.
 */
export interface FounderNotificationDetail {
  /** A backer's email, or an affiliate's public handle. */
  who?: string | null;
  /** The plan a backer chose. */
  plan?: string | null;
  /** Integer cents, as a decimal string. */
  amountCents?: string | null;
  backers?: number | null;
  threshold?: number | null;
  /** The match an affiliate's news is about; the page finds their picture by it. */
  associationId?: string | null;
  /** `more_information_required` or `restricted`, for `payouts_attention`. */
  state?: string | null;
  /** When a payment is due, as an ISO instant. */
  dueAt?: string | null;
}

export interface FounderNotificationView {
  id: string;
  kind: FounderNotificationKind;
  /** ISO instant. */
  createdAt: string;
  read: boolean;
  detail: FounderNotificationDetail;
}

/** `1250` → `$12.50`, `900` → `$9`. */
function dollars(cents: string | null | undefined): string | null {
  if (!cents || !/^\d+$/.test(cents)) return null;
  const whole = cents.length > 2 ? cents.slice(0, -2) : '0';
  const part = cents.padStart(2, '0').slice(-2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return part === '00' ? `$${grouped}` : `$${grouped}.${part}`;
}

const dayOf = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' });
};

const joined = (...parts: (string | null | undefined)[]): string | null => parts.filter(Boolean).join(' · ') || null;

/**
 * A notification in words: what happened, and a line under it where there is
 * more to say. Plain sentences in the homepage's own voice.
 */
export function founderNotificationText(notification: Pick<FounderNotificationView, 'kind' | 'detail'>): {
  title: string;
  line: string | null;
} {
  const { kind, detail } = notification;
  const who = detail.who?.trim() || null;
  const affiliate = who ?? 'A creator';
  switch (kind) {
    case 'backer_new':
      return { title: 'You have a new backer', line: joined(who, detail.plan, dollars(detail.amountCents)) };
    case 'backer_canceled':
      return { title: 'A backer cancelled', line: joined(who, detail.plan) };
    case 'threshold_reached':
      return {
        title: 'You’ve reached your order threshold',
        line: detail.backers && detail.threshold ? `${detail.backers} backers, and you needed ${detail.threshold}.` : null,
      };
    case 'threshold_lost':
      return {
        title: 'You’re back under your order threshold',
        line: detail.backers != null && detail.threshold ? `${detail.backers} of the ${detail.threshold} backers you need.` : null,
      };
    case 'affiliate_accepted':
      return { title: `${affiliate} accepted your pitch`, line: 'They can start posting for you.' };
    case 'affiliate_passed':
      return { title: `${affiliate} passed on your pitch`, line: null };
    case 'post_submitted':
      return { title: `${affiliate} handed in a post`, line: 'Proovd is checking it.' };
    case 'post_approved':
      return { title: `Proovd approved ${who ? `${who}’s` : 'a'} post`, line: 'It counts on your dashboard now.' };
    case 'payouts_ready':
      return { title: 'Your payouts are set up', line: 'Stripe has everything it needs.' };
    case 'payouts_attention':
      return detail.state === 'restricted'
        ? { title: 'Stripe has restricted your payouts', line: 'Proovd will help you sort it out.' }
        : { title: 'Stripe needs more from you', line: 'Open Payouts to finish your setup.' };
    case 'w9_requested':
      return { title: 'Proovd needs your W-9', line: 'Your payment waits on it.' };
    case 'payment_ready': {
      const amount = dollars(detail.amountCents);
      const due = dayOf(detail.dueAt);
      return { title: amount ? `Your payment of ${amount} is approved` : 'Your payment is approved', line: due ? `Due ${due}.` : null };
    }
    case 'payment_released': {
      const amount = dollars(detail.amountCents);
      return { title: amount ? `Your payment of ${amount} was released` : 'Your payment was released', line: 'It’s in your Stripe account.' };
    }
  }
}

/**
 * The homepage page a notification opens: backers are listed on Backers
 * Feedback, the order threshold is counted on Money Raised, affiliates and their posts are
 * on Reach, and everything about being paid is on Payouts.
 */
export function founderNotificationPage(kind: FounderNotificationKind): 'reach' | 'money' | 'feedback' | 'payouts' {
  switch (founderNotificationGroupOf(kind)) {
    case 'backers':
      return kind === 'threshold_reached' || kind === 'threshold_lost' ? 'money' : 'feedback';
    case 'payouts':
      return 'payouts';
    default:
      return 'reach';
  }
}

/** How long ago, in the fewest words: `Just now`, `5 min ago`, `3 hr ago`, `Yesterday`, `12 Nov`. */
export function founderNotificationWhen(createdAt: string, now: Date = new Date()): string {
  const then = new Date(createdAt);
  if (Number.isNaN(then.getTime())) return '';
  const seconds = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  if (hours < 48) return 'Yesterday';
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
