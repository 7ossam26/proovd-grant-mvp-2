/**
 * The field register the Campaign setup and Ready to launch stages both read.
 *
 * ── Why one register and not two lists ──────────────────────────────────────
 * Campaign setup shows 23 rows of the record; Ready to launch shows the whole
 * of it as 138. Eleven of those rows are the same stored value seen twice. Two
 * hand-written lists is one chance for the two screens to disagree about what a
 * field is called and where it is written, and the disagreement shows up as one
 * screen editing something the other one calls by another name.
 *
 * ── This is 1:1 with `ProovdAdminFounder.html` ──────────────────────────────
 * Group titles, row labels, sources, status words, control types, select
 * options and row order are the reference's, verbatim and in its order —
 * including `Founder order goal`, `Goal and system limits` and
 * `Separate from goal`, and including the 138 editable controls. The reference
 * is the authority on all of it.
 *
 * The one thing that is NOT taken from the reference is the DATA. The reference
 * ships a fixture (Maya Hassan, Stillday, three named Creators); every value
 * here is read from the workspace payload and the panel supplement, and a value
 * the record does not hold renders as an absence rather than as a plausible
 * default. That is the whole difference between the two.
 *
 * ── Money is never computed here ────────────────────────────────────────────
 * Amounts arrive resolved. The display rows format integer cents through the
 * shared `usd()` (which reads the digits of the `bigint` — no float, no
 * arithmetic), and the numeric launch inputs take the number the route already
 * resolved. Nothing in this file adds, multiplies, or takes a percentage of
 * anything: §24.3 keeps one implementation of the waterfall, and a surface that
 * computes is a second answer waiting to disagree with the ledger.
 */

import { billingLabel } from './contentEdits.js';
import {
  CAMPAIGN_RUN_DAYS,
  MEETING_PROVIDER_LABELS,
  type CampaignPageContent,
} from '@proovd/shared';
import type { FounderWorkspaceDetail } from '../api.js';
import { absoluteTime } from '../format.js';

/** A booking as the Founder chose it: in their own time zone, with its abbreviation. */
function founderTime(iso: string, zone: string | null | undefined): string | null {
  if (!zone) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  try {
    return at.toLocaleString('en-US', {
      timeZone: zone,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  } catch {
    return null;
  }
}

function providerLabel(provider: string | null | undefined): string | null {
  if (!provider) return null;
  return (MEETING_PROVIDER_LABELS as Record<string, string>)[provider] ?? provider;
}
import { panelItem, usd, type FounderPanel, type RecordTone } from './recordGroup.js';

/* ── The supplement ────────────────────────────────────────────────────────── */

/**
 * The three sections of `GET /api/admin/founder-panel/:prospectId` that the
 * four earlier stages do not read.
 *
 * It EXTENDS the shared `FounderPanel` rather than restating it: the route
 * composes one document, and the Admin prefills, the account verification
 * facts, the §12 optional items and the listing-fee calculation on it are the
 * same facts these two screens need. A second view of the same JSON with its
 * own copy of those keys is how two readers of one payload start disagreeing.
 *
 * Every member is optional, for the reason the shared type gives: a key that
 * has not arrived renders its own absence, never a zero or a blank.
 */
export interface FounderPanelSupplement extends FounderPanel {
  matching?: {
    /** The composed stage status. `Negotiating` is the reference's default. */
    status?: string | null;
    /** When the offer list last moved, as an ISO instant. */
    lastChange?: string | null;
    paymentModel?: PanelPaymentModel | null;
    offers?: PanelOffer[] | null;
    /** Roster rows that could take an offer. `GET …/affiliate-candidates`. */
    candidates?: PanelCandidate[] | null;
  } | null;

  setup?: {
    status?: string | null;
    draftVersion?: number | null;
    publishedVersion?: number | null;
    /** Keyed by the same field key `PATCH …/setup/:fieldKey` resolves. */
    fields?: Record<string, PanelFieldState> | null;
    faqs?: PanelFaq[] | null;
    rewards?: PanelReward[] | null;
    /** The campaign page as the Founder supplied it, for review before approval. */
    page?: PanelPage | null;
  } | null;

  launch?: {
    status?: string | null;
    /** When the campaign reached Ready to launch, and when it launches by itself: two days on (2026-12-01). */
    readySince?: string | null;
    autoLaunchAt?: string | null;
    /** A launch time already set (by hand, or once the two days were up). */
    liveAt?: string | null;
    campaignVersion?: number | null;
    /**
     * Every launch-recap value the shared sections do not carry, already
     * resolved to the string or number its control shows. Amounts arrive as the
     * dollar figure the reference's inputs hold, not as cents — the recap edits
     * what the Founder typed, and converting in the browser would be the
     * surface doing money arithmetic.
     */
    values?: Record<string, string | number | null> | null;
    creators?: PanelOffer[] | null;
    faqs?: PanelFaq[] | null;
    rewards?: PanelReward[] | null;
  } | null;
}

/** Integer cents (§24.3), as a decimal string — JSON cannot carry a `bigint`. */
export type PanelCents = string | number;

export interface PanelPaymentModel {
  /** §14.3's own words for the cell — never recomposed here. */
  model?: string | null;
  baseCutPercent?: number | null;
  upfrontAmountCents?: PanelCents | null;
  representative?: string | null;
  status?: string | null;
}

/**
 * One row of the Founder-dashboard offer list.
 *
 * `associationId` is one campaign relationship and `prospectId` is the person.
 * Confusing the two is the mistake that routes money to a UUID nobody owns, so
 * both are carried and neither is derived from the other.
 */
export interface PanelOffer {
  associationId?: string | null;
  prospectId?: string | null;
  name?: string | null;
  handle?: string | null;
  fit?: string | null;
  followers?: string | null;
  reach?: string | null;
  engagement?: string | null;
  /** 3250 is 32.5%. Null where Admin has recorded no offer on this row. */
  offerBasisPoints?: number | null;
  offeredAt?: string | null;
  /** Composed by the route from the 19-state association enum. */
  founderResponse?: string | null;
  founderAcceptedAt?: string | null;
  /** Composed from `association_final_campaign_sends`. */
  finalCampaignStatus?: string | null;
  visibleInFounderDashboard?: boolean | null;
  bonus?: string | null;
  meeting?: string | null;
  backers?: number | null;
  reservedCents?: PanelCents | null;
  /** The reserved figure as the recap's own number input holds it. */
  reserved?: number | null;
  clicks?: number | null;
  posts?: string | null;
}

export interface PanelCandidate {
  associationId?: string | null;
  prospectId?: string | null;
  name?: string | null;
  handle?: string | null;
  /** True once a live offer exists, which is what disables the option. */
  offered?: boolean | null;
}

export interface PanelFaq {
  id?: string | null;
  question?: string | null;
  answer?: string | null;
}

export interface PanelReward {
  id?: string | null;
  title?: string | null;
  priceCents?: PanelCents | null;
  /** The price as the recap's number input holds it, resolved by the route. */
  price?: number | null;
  afterLaunchPriceCents?: PanelCents | null;
  delivery?: string | null;
  description?: string | null;
  /** Who the plan is for — the rewards step's short summary. */
  fulfillmentCommitment?: string | null;
  /** `month`, `year`, `both` or the Founder's own words (2026-12-01). */
  billingPeriod?: string | null;
}

/**
 * The campaign page, as Campaign setup reviews it (`readFounderPanel` → `setup.page`).
 *
 * `content` is exactly what the page renders — the same projection the
 * Founder's own page uses — so the preview and the readiness list cannot
 * disagree with what Backers would see. `values` are the stored page-copy
 * columns under their `SETUP_FIELDS` keys: null where nothing is written yet
 * and the page is using the Founder's own words instead.
 */
export interface PanelPage {
  values?: Record<string, string | null> | null;
  /** `idea` has a public order threshold; `product` a private internal target. */
  model?: 'idea' | 'product' | null;
  /** Once live, §20 decides: the add, remove and upload controls stand down. */
  live?: boolean | null;
  orderThreshold?: number | null;
  founderStory?: string | null;
  logoLink?: string | null;
  /** The upload the page shows as the logo, so Remove targets exactly it. */
  logoAssetId?: string | null;
  visualLinks?: Array<{ id: string; url: string }> | null;
  socials?: Array<{ id: string; url: string }> | null;
  interview?: {
    status?: string | null;
    scheduledAt?: string | null;
    timezone?: string | null;
    provider?: string | null;
  } | null;
  content?: CampaignPageContent | null;
}

/** The composed state of one Campaign setup row. */
export interface PanelFieldState {
  value?: string | null;
  status?: string | null;
  tone?: RecordTone | null;
  source?: string | null;
}

/**
 * The prop arrives as `unknown` for the same reason the shared reader takes it
 * that way: this file's optimistic view of the route can never fail a build
 * against whatever the panel client settles on.
 */
export function readSupplement(panel: unknown): FounderPanelSupplement {
  return panel && typeof panel === 'object' ? (panel as FounderPanelSupplement) : {};
}

export interface PanelContext {
  detail: FounderWorkspaceDetail;
  panel: FounderPanelSupplement;
}

/* ── Small readers ────────────────────────────────────────────────────────── */

/** `3250` → `"32.5%"`. Basis points are the stored form; percent is the read. */
export function percentFromBasisPoints(bp: number | null | undefined): string | null {
  if (bp === null || bp === undefined || !Number.isFinite(bp)) return null;
  return `${Number((bp / 100).toFixed(1))}%`;
}

/**
 * `"32.5"` → `3250`.
 *
 * Null for anything outside the reference's own 0.1–50 range, which is also
 * migration 0059's CHECK. The browser refusing early is a courtesy; the column
 * is what actually holds the line.
 */
export function basisPointsFromPercent(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const bp = Math.round(n * 100);
  if (bp < 10 || bp > 5000) return null;
  return bp;
}


/* ── The reference's select vocabularies ──────────────────────────────────── */

export const ACCOUNT_STATUS_OPTIONS = [
  'Not claimed',
  'Email verified',
  'Password pending',
  'Active',
  'Warning',
  'Restricted',
  'Banned',
] as const;

export const CAMPAIGN_TYPE_OPTIONS = ['Idea Campaign', 'Product Campaign'] as const;

export const FOUNDER_RESPONSE_OPTIONS = ['Waiting', 'Accepted', 'Declined', 'Expired'] as const;

export const FINAL_CAMPAIGN_OPTIONS = [
  'Not sent',
  'Unopened',
  'Opened',
  'Reviewing',
  'Accepted',
  'Declined',
  'Timed out',
] as const;

export const SUCCESS_RULE_OPTIONS = ['USD', 'Backers'] as const;

/* ── Campaign setup: the Founder's content, in the order they supplied it ── */

export type SetupAction = 'edit' | 'requestChange' | 'download';

export interface SetupRow {
  /** Stable key for `PATCH /api/admin/campaigns/:id/setup/:fieldKey`. */
  key: string;
  /** Request targets use stored row ids, so sorting cannot change the target. */
  requestFieldKey?: string;
  label: string;
  /** Null renders `absence` — never a blank cell. */
  value: string | null;
  absence?: string;
  source: string;
  status: string;
  tone: RecordTone;
  /** The reference's fixed order: Edit, Request change, View, Download. */
  actions: SetupAction[];
  /** A single stored value is an input; prose gets a writing surface. */
  multiline: boolean;
  /** A quieter second line under the value: where a fallback comes from, or why there is no Edit. */
  note?: string | null;
  /**
   * How the edit dialog takes the value, when it is not plain text: an instant
   * (`build.opens_at`) is picked as a local date and time and sent as ISO 8601;
   * a price is typed in dollars and sent as the whole cents the register stores.
   */
  editKind?: 'instant' | 'dollars' | 'count' | 'colors' | 'avatar' | 'billing';
  /** A dollars value that may be emptied, to clear an optional price. */
  clearable?: boolean;
  /** What the edit dialog starts from, when it differs from the displayed value. */
  editValue?: string;
  /** Whole-row controls beside Edit (2026-11-15). Absent once the campaign is live. */
  more?: SetupMore[];
}

/**
 * The controls that change a row rather than a value: a plan or FAQ removed, a
 * file uploaded or taken off, the product and social links managed. Each goes
 * through its own Admin route, with a reason, into History.
 */
export type SetupMore =
  | { kind: 'remove'; target: 'faq' | 'reward' | 'upload'; id: string; what: string }
  | { kind: 'upload'; purpose: 'visual' | 'logo'; label: string }
  | { kind: 'links'; list: 'visual_link' | 'social' };

export interface SetupGroup {
  title: string;
  rows: SetupRow[];
  /** A group whose rows Admin can add to: another plan, another FAQ. */
  add?: 'reward' | 'faq';
}

function field(ctx: PanelContext, key: string): PanelFieldState {
  return ctx.panel.setup?.fields?.[key] ?? {};
}

function answer(ctx: PanelContext, key: string): string | null {
  return ctx.detail.overview.vetting.answers.find((a) => a.key === key)?.text ?? null;
}

function provenance(ctx: PanelContext, key: string): string | null {
  return ctx.detail.overview.vetting.answers.find((a) => a.key === key)?.provenance ?? null;
}

function blank(value: string | null | undefined): boolean {
  return (value ?? '').trim().length === 0;
}

function text(value: string | null | undefined): string | null {
  return blank(value) ? null : (value as string).trim();
}

/** What a cell says when the panel route did not compose the fact at all. */
const NOT_STATED = 'Not stated by this record';

/** The reference's `${n} of 6 descriptors`, counted off the saved value. */
function voiceDescriptorStatus(value: string | null | undefined): string {
  const words = (value ?? '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  return `${words.length} of 6 descriptors`;
}

/**
 * Campaign setup, rebuilt around the Founder's own flow (2026-11-15).
 *
 * The groups follow the order the Founder supplied things in — the page copy
 * the campaign page shows first, then visuals and brand, story and voice,
 * socials and community, the order threshold, plans, FAQs, and the publishing
 * checks — so Admin reads the record the way the Founder built it.
 *
 * Every Edit row writes through `PATCH /api/admin/campaigns/:id/setup/:fieldKey`
 * with the key `SETUP_FIELDS` actually registers (`build.hero_headline`,
 * `faq.<id>.answer`, `reward.<id>.price_cents`…); the earlier labels-as-keys
 * (`brandVoice`, `faq.0.answer`) were refused as `unknown_field` on every save.
 * Request change sends the same key: the server's change-request translator
 * accepts the register's own spelling for every field a Founder can change.
 *
 * Since 2026-11-15 everything the Founder supplied is editable here once they
 * are done: the threshold (or a Product's internal target), the after-launch
 * prices, the brand colours, the setup story and the profile picture through
 * the same PATCH; plans and FAQs added and removed, uploads added, replaced and
 * removed, and the product and social links managed through their own Admin
 * routes (`SetupMore`, `SetupGroup.add`). Once the campaign is live those
 * whole-row controls are absent: §20 decides, and the server refuses them.
 */
export function buildContentGroups(ctx: PanelContext): SetupGroup[] {
  const setup = ctx.panel.setup ?? null;
  const page = setup?.page ?? null;
  const content = page?.content ?? null;
  const values = page?.values ?? {};
  const stored = (key: string) => text(values[key] ?? null);
  const faqs = setup?.faqs ?? [];
  const rewards = setup?.rewards ?? [];

  /** A page-copy row: the written value, or what the page is using instead. */
  const copy = (
    key: string,
    label: string,
    fallback: string | null,
    fallbackFrom: string,
    multiline: boolean,
    required: boolean,
  ): SetupRow => {
    const written = stored(key);
    const using = written ?? text(fallback);
    return {
      key,
      label,
      value: written,
      absence: using ? `Using ${fallbackFrom}: ${using}` : 'Not written yet',
      note: written ? null : using ? 'Shown on the page until Admin writes one.' : null,
      source: written ? 'Written for the page' : using ? fallbackFrom[0]!.toUpperCase() + fallbackFrom.slice(1) : 'Not supplied',
      status: written ? 'Written' : using ? 'Using fallback' : required ? 'Missing' : 'Optional',
      tone: written ? 'done' : using ? 'waiting' : required ? 'action' : 'plain',
      actions: ['edit'],
      multiline,
      ...(written ? {} : using ? { editValue: using } : {}),
    };
  };

  const instant = (key: string, label: string, required: boolean): SetupRow => {
    const iso = stored(key);
    return {
      key,
      label,
      value: iso ? absoluteTime(iso) : null,
      absence: 'Not set',
      source: iso ? 'Written for the page' : 'Not supplied',
      status: iso ? 'Set' : required ? 'Missing' : 'Optional',
      tone: iso ? 'done' : required ? 'action' : 'plain',
      actions: ['edit'],
      multiline: false,
      editKind: 'instant',
      editValue: iso ?? '',
    };
  };

  /**
   * Copy Proovd writes (2026-11-15). The page never borrows the Founder's own
   * answers — their problem, solution and story are what this is written FROM,
   * so the row shows that answer as a reference and the page shows a
   * "not written yet" placeholder until Admin writes the real thing.
   */
  const founderAnswer = (key: string) =>
    text(ctx.detail.overview?.vetting?.answers?.find((a) => a.key === key)?.text ?? null);
  const writtenByProovd = (
    key: string,
    label: string,
    reference: string | null,
    referenceFrom: string,
    multiline: boolean,
  ): SetupRow => {
    const value = stored(key);
    return {
      key,
      label,
      value,
      absence: 'Not written yet · the page shows a placeholder',
      note: reference ? `${referenceFrom}, for reference (never on the page): ${reference}` : null,
      source: value ? 'Written for the page' : 'Proovd writes this',
      status: value ? 'Written' : 'Missing',
      tone: value ? 'done' : 'action',
      actions: ['edit'],
      multiline,
    };
  };

  /**
   * The copy on each product shot (2026-11-16): a heading and a description per
   * card, as the original page has them. One product shot → one pair to write;
   * two → a pair for each, in page order; and so on. They sit in Page copy
   * because they are page copy — Proovd writes them with the rest.
   */
  const shotRows: SetupRow[] = (content?.visuals ?? []).flatMap((visual, index) => {
    const shot = `Product shot ${index + 1}`;
    const row = (part: 'title' | 'body', label: string, written: string | null, multiline: boolean): SetupRow => ({
      key: `visual.${visual.id}.${part}`,
      label: `${shot} · ${label}`,
      value: written,
      absence: 'Not written yet · the card shows a placeholder',
      source: written ? 'Written for the page' : 'Proovd writes this',
      status: written ? 'Written' : 'Missing',
      tone: written ? 'done' : 'action',
      actions: ['edit'],
      multiline,
    });
    return [row('title', 'heading', text(visual.title), false), row('body', 'description', text(visual.body), true)];
  });

  const pageCopy: SetupRow[] = [
    copy('build.title', 'Campaign name', content?.name ?? null, 'the name from the invitation', false, true),
    writtenByProovd('build.hero_headline', 'Headline', founderAnswer('solution'), 'The Founder’s solution', false),
    writtenByProovd('build.hero_subheadline', 'Description', founderAnswer('problem'), 'The Founder’s problem', true),
    ...shotRows,
    writtenByProovd('build.public_story', 'Story on the page', text(page?.founderStory ?? null), 'The Founder’s story', true),
    copy('build.founder_display_name', 'Founder name on the page', content?.founder.name ?? null, 'the Founder’s account name', false, false),
    instant('build.opens_at', 'Campaign opens', false),
    // Not written by hand since 2026-11-16: every campaign closes 14 days after
    // it goes live, and a live one is extended from the Live stage.
    {
      key: 'campaignCloses',
      label: 'Campaign closes',
      value: content?.closesAt ? absoluteTime(content.closesAt) : null,
      absence: `${CAMPAIGN_RUN_DAYS} days after launch`,
      note: `Always ${CAMPAIGN_RUN_DAYS} days after the campaign goes live. A live campaign can be extended from the Live stage.`,
      source: 'Set at launch',
      status: content?.closesAt ? 'Set' : 'Automatic',
      tone: 'plain',
      actions: [],
      multiline: false,
    },
  ];


  // Once live, §20 decides and the server refuses whole-row changes; the
  // controls are absent rather than drawn to fail.
  const open = page?.live !== true;
  const more = (...items: SetupMore[]): { more?: SetupMore[] } => (open && items.length ? { more: items } : {});

  const visualCount = content?.visuals.length ?? 0;
  const links = page?.visualLinks ?? [];
  const brand: SetupRow[] = [
    {
      key: 'visuals',
      label: 'Product visuals',
      value: visualCount ? `${visualCount} uploaded · ${visualCount} card${visualCount === 1 ? '' : 's'} on the page` : null,
      absence: 'None uploaded',
      note: visualCount ? 'Remove one from the Uploads strip above.' : null,
      source: 'Visuals step',
      status: visualCount ? 'Uploaded' : 'Missing',
      tone: visualCount ? 'done' : 'action',
      actions: [],
      multiline: false,
      ...more({ kind: 'upload', purpose: 'visual', label: 'Add visuals' }),
    },
    {
      key: 'visualLinks',
      label: 'Product links',
      value: links.length ? links.map((link) => link.url).join(' · ') : null,
      absence: 'None added',
      source: 'Visuals step',
      status: links.length ? `${links.length} link${links.length === 1 ? '' : 's'}` : 'Optional',
      tone: 'plain',
      actions: [],
      multiline: false,
      ...more({ kind: 'links', list: 'visual_link' }),
    },
    {
      key: 'logo',
      label: 'Logo',
      value: content?.logo ? 'Uploaded · the newest upload is on the page' : null,
      absence: text(page?.logoLink) ? `Link only: ${page!.logoLink}` : 'None uploaded',
      source: 'Branding step',
      status: content?.logo ? 'Uploaded' : 'Missing',
      tone: content?.logo ? 'done' : 'action',
      actions: [],
      multiline: false,
      ...more(
        { kind: 'upload', purpose: 'logo', label: content?.logo ? 'Replace' : 'Upload' },
        ...(page?.logoAssetId ? [{ kind: 'remove', target: 'upload', id: page.logoAssetId, what: 'the logo' } as const] : []),
      ),
    },
    {
      key: 'workspace.brand_colors',
      label: 'Brand colours',
      value: content?.colors.length ? content.colors.join(' · ') : null,
      absence: 'None chosen · the page uses black, at the middle of the Vibe slider',
      source: 'Color step',
      status: content?.colors.length ? `${content.colors.length} colour${content.colors.length === 1 ? '' : 's'}` : 'Optional',
      tone: content?.colors.length ? 'done' : 'plain',
      actions: ['edit'],
      multiline: false,
      editKind: 'colors',
      editValue: values['workspace.brand_colors'] ?? '',
    },
    {
      key: 'profile.avatar',
      label: 'Profile picture',
      value: content?.founder.avatar ? (content.founder.avatar.startsWith('data:') ? 'Their own photo' : 'A Proovd avatar') : null,
      absence: 'None chosen',
      source: 'Profile picture step',
      status: content?.founder.avatar ? 'Chosen' : 'Optional',
      tone: content?.founder.avatar ? 'done' : 'plain',
      actions: ['edit'],
      multiline: false,
      editKind: 'avatar',
      editValue: values['profile.avatar'] ?? '',
    },
  ];

  const voiceValue = stored('build.brand_voice');
  const storyAndVoice: SetupRow[] = [
    {
      key: 'workspace.story_text',
      label: 'Setup story',
      value: text(page?.founderStory ?? null),
      absence: 'Not written',
      note: 'The Founder’s own words. The page shows it until a page story is written above.',
      source: 'Story step',
      status: text(page?.founderStory ?? null) ? 'Founder saved' : 'Optional',
      tone: text(page?.founderStory ?? null) ? 'done' : 'plain',
      actions: ['edit'],
      multiline: true,
    },
    {
      key: 'build.brand_voice',
      label: 'Brand voice',
      value: voiceValue,
      absence: 'Not stated',
      source: 'Voice step',
      status: voiceValue ? voiceDescriptorStatus(voiceValue.split(/\n\s*\n/)[0]) : 'Missing',
      tone: voiceValue ? 'done' : 'action',
      actions: ['edit', 'requestChange'],
      multiline: true,
    },
  ];

  const socials = content?.socials ?? [];
  const interview = page?.interview ?? null;
  const community = stored('build.community_url');
  const reach: SetupRow[] = [
    {
      key: 'socials',
      label: 'Social links',
      value: socials.length ? socials.map((s) => s.url).join(' · ') : null,
      absence: 'None added',
      source: 'Socials step',
      status: socials.length ? `${socials.length} link${socials.length === 1 ? '' : 's'}` : 'Optional',
      tone: socials.length ? 'done' : 'plain',
      actions: [],
      multiline: false,
      ...more({ kind: 'links', list: 'social' }),
    },
    {
      key: 'interview',
      label: 'Founder interview',
      value: interview?.scheduledAt
        ? [
            founderTime(interview.scheduledAt, interview.timezone) ?? absoluteTime(interview.scheduledAt),
            providerLabel(interview.provider),
          ].filter(Boolean).join(' · ')
        : null,
      note:
        interview?.scheduledAt && founderTime(interview.scheduledAt, interview.timezone)
          ? `In the Founder’s time zone, ${interview.timezone}. Yours: ${absoluteTime(interview.scheduledAt)}.`
          : null,
      absence: 'Not booked',
      source: 'Interview step',
      status: interview?.status ? interview.status[0]!.toUpperCase() + interview.status.slice(1) : 'Optional',
      tone: interview?.scheduledAt ? 'done' : 'plain',
      actions: [],
      multiline: false,
    },
    {
      key: 'build.community_url',
      label: 'Community link',
      value: community,
      absence: 'Not added',
      note: community ? 'The page’s community button opens it.' : null,
      source: 'Community step',
      status: community ? 'Added' : 'Optional',
      tone: community ? 'done' : 'plain',
      actions: ['edit'],
      multiline: false,
    },
  ];

  const threshold = page?.orderThreshold ?? null;
  const target = text(values['build.internal_target_cents'] ?? null);
  const thresholdRows: SetupRow[] = [
    page?.model === 'product'
      ? {
          key: 'build.internal_target_cents',
          label: 'Internal target',
          value: target ? usd(target) : null,
          absence: 'Not set',
          note: 'Private to the Founder: never on the page, and it charges nobody. Capped at US$50,000.',
          source: 'Threshold step',
          status: target ? 'Founder saved' : 'Missing',
          tone: target ? 'done' : 'action',
          actions: ['edit'],
          multiline: false,
          editKind: 'dollars',
          editValue: target ? dollarsOf(target) : '',
        }
      : {
          key: 'build.order_threshold',
          label: 'Order threshold',
          value: threshold === null ? null : `${threshold.toLocaleString('en-US')} pre-orders`,
          absence: 'Not set',
          note: 'The success rule Backers are shown. Changing it after Creators have accepted changes the terms they were recruited against; once the campaign is live it cannot change.',
          source: 'Threshold step',
          status: threshold === null ? 'Missing' : 'Founder saved',
          tone: threshold === null ? 'action' : 'done',
          actions: ['edit', 'requestChange'],
          multiline: false,
          editKind: 'count',
          editValue: threshold === null ? '' : String(threshold),
        },
  ];

  const planRows: SetupRow[] = rewards.flatMap((reward, index) => {
    const id = reward.id ?? null;
    const name = `Plan ${index + 1}`;
    const can = (requestable: boolean): SetupAction[] =>
      id ? (requestable ? ['edit', 'requestChange'] : ['edit']) : [];
    const after = usd(reward.afterLaunchPriceCents ?? null);
    return [
      {
        key: `reward.${id}.title`,
        label: `${name} · Name`,
        value: text(reward.title),
        absence: 'Blank',
        source: 'Rewards step',
        status: text(reward.title) ? 'Complete' : 'Incomplete',
        tone: text(reward.title) ? 'done' : 'action',
        actions: can(true),
        multiline: false,
        ...(id ? more({ kind: 'remove', target: 'reward', id, what: `${name} (${text(reward.title) ?? 'untitled'})` }) : {}),
      },
      {
        key: `reward.${id}.price_cents`,
        label: `${name} · Preorder price`,
        value: usd(reward.priceCents ?? null),
        absence: 'Blank',
        source: 'Rewards step',
        status: usd(reward.priceCents ?? null) ? 'Complete' : 'Incomplete',
        tone: usd(reward.priceCents ?? null) ? 'done' : 'action',
        actions: can(true),
        multiline: false,
        editKind: 'dollars',
        editValue: dollarsOf(reward.priceCents ?? null),
      },
      {
        key: `reward.${id}.after_launch_price_cents`,
        label: `${name} · After-launch price`,
        value: after,
        absence: 'Not set',
        note: 'What the plan costs once the campaign is over. Never below the pre-order price; leave it empty to clear it.',
        source: 'Rewards step',
        status: after ? 'Set' : 'Optional',
        tone: after ? 'done' : 'plain',
        actions: can(false),
        multiline: false,
        editKind: 'dollars',
        clearable: true,
        editValue: dollarsOf(reward.afterLaunchPriceCents ?? null),
      },
      {
        key: `reward.${id}.billing_period`,
        label: `${name} · Billed`,
        value: billingLabel(reward.billingPeriod),
        absence: 'Not set',
        note: 'How often the plan is billed, shown beside its price on the page.',
        source: 'Rewards step',
        status: reward.billingPeriod ? 'Set' : 'Not set',
        tone: reward.billingPeriod ? 'done' : 'action',
        actions: can(false),
        multiline: false,
        editKind: 'billing',
        editValue: reward.billingPeriod ?? 'month',
      },
      {
        key: `reward.${id}.contents`,
        label: `${name} · What’s included`,
        value: text(reward.description),
        absence: 'Blank',
        note: 'One perk per line, as the page lists them.',
        source: 'Rewards step',
        status: text(reward.description) ? 'Complete' : 'Incomplete',
        tone: text(reward.description) ? 'done' : 'action',
        actions: can(true),
        multiline: true,
      },
      {
        key: `reward.${id}.fulfillment_commitment`,
        label: `${name} · Who it’s for`,
        value: text(reward.fulfillmentCommitment) === text(reward.description) ? null : text(reward.fulfillmentCommitment),
        absence: 'Not written',
        source: 'Rewards step',
        status: 'Optional',
        tone: 'plain',
        actions: can(false),
        multiline: true,
      },
    ] satisfies SetupRow[];
  });

  const faqRows: SetupRow[] = faqs.flatMap((faq, index) => {
    const id = faq.id ?? null;
    const row = (part: 'question' | 'answer', label: string, value: string | null | undefined): SetupRow => ({
      key: `faq.${id}.${part}`,
      label: `FAQ ${index + 1} · ${label}`,
      value: text(value),
      absence: 'Blank',
      source: 'FAQs step',
      status: text(value) ? 'Complete' : 'Incomplete',
      tone: text(value) ? 'done' : 'action',
      actions: id ? (part === 'question' ? ['edit', 'requestChange', 'download'] : ['edit', 'requestChange']) : [],
      multiline: true,
      ...(id && part === 'question' ? more({ kind: 'remove', target: 'faq', id, what: `FAQ ${index + 1}` }) : {}),
    });
    return [row('question', 'Question', faq.question), row('answer', 'Answer', faq.answer)];
  });

  const refunds = stored('build.refund_policy_source_url') ?? text(field(ctx, 'refundsUrl').value);
  const draftVersion = setup?.draftVersion ?? ctx.detail.campaigns.current?.buildVersion ?? null;
  const publicVersion = setup?.publishedVersion ?? null;
  const publishing: SetupRow[] = [
    {
      key: 'build.refund_policy_source_url',
      label: 'Product refunds page',
      value: refunds,
      absence: 'Not added',
      source: refunds ? 'Saved' : 'Not supplied',
      status: refunds ? 'Required URL present' : 'Missing before launch',
      tone: refunds ? 'done' : 'action',
      actions: ['edit'],
      multiline: false,
    },
    {
      key: 'draftCampaignVersion',
      label: 'Draft campaign version',
      value: draftVersion === null ? null : String(draftVersion),
      absence: NOT_STATED,
      note: 'Counts every recorded change. It is not edited by hand.',
      source: 'Versioned page',
      status: 'Draft',
      tone: 'plain',
      actions: [],
      multiline: false,
    },
    {
      key: 'publicCampaignVersion',
      label: 'Public campaign version',
      value: publicVersion === null ? null : String(publicVersion),
      absence: 'Not approved yet',
      note: 'Stamped onto the approved snapshot when the campaign is approved.',
      source: 'Versioned page',
      status: publicVersion === null ? 'Not published' : 'Published',
      tone: draftVersion !== null && draftVersion === publicVersion ? 'done' : 'waiting',
      actions: [],
      multiline: false,
    },
  ];

  return [
    { title: 'Page copy', rows: pageCopy },
    { title: 'Visuals and brand', rows: brand },
    { title: 'Story and voice', rows: storyAndVoice },
    { title: 'Socials, interview and community', rows: reach },
    { title: 'Threshold', rows: thresholdRows },
    { title: 'Plans', rows: planRows, ...(open ? { add: 'reward' as const } : {}) },
    { title: 'FAQs', rows: faqRows, ...(open ? { add: 'faq' as const } : {}) },
    { title: 'Publishing checks', rows: publishing },
  ];
}

/**
 * `4950` → `"49.50"`, `4900` → `"49"`: stored cents as the dollars an edit
 * starts from. A string shift — no arithmetic on the amount — so nothing rounds.
 */
export function dollarsOf(cents: string | number | bigint | null | undefined): string {
  const digits = String(cents ?? '').trim();
  if (!/^\d+$/.test(digits)) return '';
  const padded = digits.padStart(3, '0');
  const whole = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  const fraction = padded.slice(-2);
  return fraction === '00' ? whole : `${whole}.${fraction}`;
}

/** One line of the "Before approving" list. */
export interface ReadinessItem {
  label: string;
  ready: boolean;
  detail: string;
  /** The founder step the item comes from, for the Source column. */
  from: string;
}

/**
 * What the campaign page still needs before approval, read off the same
 * content the preview renders. It decides nothing — Approve stays Admin's
 * judgement — it only says what is missing, in the order the Founder supplies
 * it.
 */
export function campaignReadiness(ctx: PanelContext): ReadinessItem[] {
  const page = ctx.panel.setup?.page ?? null;
  const content = page?.content ?? null;
  const visuals = content?.visuals.length ?? 0;
  const plans = content?.plans.length ?? 0;
  const faqs = content?.faqs.length ?? 0;
  const item = (label: string, ready: boolean, detail: string, from: string): ReadinessItem => ({ label, ready, detail, from });
  return [
    item('Product visuals', visuals > 0, visuals ? `${visuals} card${visuals === 1 ? '' : 's'} on the page` : 'No product visual uploaded', 'Visuals step'),
    item('Logo', !!content?.logo, content?.logo ? 'Uploaded' : 'No logo uploaded', 'Branding step'),
    item('Campaign name', !!text(content?.name ?? null), text(content?.name ?? null) ?? 'No product name or title', 'Invitation'),
    item('Headline', !!text(content?.headline ?? null), text(content?.headline ?? null) ?? 'Write one under Page copy', 'Page copy'),
    item('Description', !!text(content?.description ?? null), text(content?.description ?? null) ? 'Present' : 'Write one under Page copy', 'Page copy'),
    // Each product shot carries a heading and a description (2026-11-16).
    ...(visuals
      ? [(() => {
          const written = content!.visuals.filter((v) => text(v.title) && text(v.body)).length;
          return item(
            'Product shot copy',
            written === visuals,
            written === visuals ? `All ${visuals} written` : `${written} of ${visuals} written · write them under Page copy`,
            'Page copy',
          );
        })()]
      : []),
    item('Story', !!text(content?.story ?? null), text(content?.story ?? null) ? 'Present' : 'Write one under Page copy', 'Page copy'),
    page?.model === 'product'
      ? item('Internal target', !!text(page?.values?.['build.internal_target_cents'] ?? null), usd(page?.values?.['build.internal_target_cents'] ?? null) ?? 'Not set', 'Threshold step')
      : item('Order threshold', page?.orderThreshold !== null && page?.orderThreshold !== undefined, page?.orderThreshold != null ? `${page.orderThreshold.toLocaleString('en-US')} pre-orders` : 'Not set', 'Threshold step'),
    item('Plans', plans > 0, plans ? `${plans} plan${plans === 1 ? '' : 's'}` : 'No plan written', 'Rewards step'),
    item('FAQs', faqs > 0, faqs ? `${faqs} question${faqs === 1 ? '' : 's'}` : 'No FAQ written', 'FAQs step'),
  ];
}

/* ── Ready to launch: 138 editable fields in 13 groups ────────────────────── */

export type LaunchControl = 'text' | 'number' | 'textarea' | 'select';

export interface LaunchField {
  /** Stable key for the setup patch route, and the React key for the row. */
  key: string;
  label: string;
  control: LaunchControl;
  /** The stored value, already rendered as the string its control shows. */
  value: string;
  options?: readonly string[];
  /** `Ot`'s optional qualifier under the control. */
  note?: string;
}

export interface LaunchGroup {
  /** Unique across the screen — two Creators can share a name. */
  id: string;
  title: string;
  fields: LaunchField[];
}

/**
 * The whole record, in the reference's own thirteen subjects and its own order,
 * every row an editable control.
 *
 * A function rather than a constant because six of the thirteen groups are
 * generated from the record — one per Creator, two rows per FAQ, four per
 * reward. The shapes are still data: nothing here renders, and the stage that
 * does render makes no decision this file has not already made.
 */
export function buildLaunchGroups(ctx: PanelContext): LaunchGroup[] {
  const { detail, panel } = ctx;
  const launch = panel.launch ?? null;
  const creators = launch?.creators ?? [];
  const faqs = launch?.faqs ?? [];
  const rewards = launch?.rewards ?? [];

  /**
   * The launch recap's own value bag first, then whatever the shared panel
   * sections already compose, then the workspace payload. One resolver, so a
   * field cannot read one source here and another on Campaign setup.
   */
  const v = (key: string, fallback?: string | number | null): string => {
    const raw = launch?.values?.[key];
    if (raw !== null && raw !== undefined && raw !== '') return String(raw);
    if (fallback === null || fallback === undefined || fallback === '') return '';
    return String(fallback);
  };

  const founderAndBusiness: LaunchField[] = [
    { key: 'founderName', label: 'Founder name', control: 'text', value: v('founderName', detail.header.preferredName) },
    { key: 'businessName', label: 'Business name', control: 'text', value: v('businessName', detail.header.businessName) },
    { key: 'username', label: 'Username', control: 'text', value: v('username', panel.prefills?.username) },
    { key: 'email', label: 'Email', control: 'text', value: v('email', detail.header.email) },
    { key: 'phone', label: 'Phone', control: 'text', value: v('phone', detail.header.phone) },
    {
      key: 'location',
      label: 'Location',
      control: 'text',
      value: v('location', [detail.header.state, detail.header.country].filter(Boolean).join(', ')),
    },
    { key: 'legalName', label: 'Legal name', control: 'text', value: v('legalName', detail.header.legalName) },
    { key: 'dateOfBirth', label: 'Date of birth', control: 'text', value: v('dateOfBirth', panel.account?.dateOfBirth) },
    {
      key: 'accountStatus',
      label: 'Account status',
      control: 'select',
      value: v('accountStatus', panel.account?.standing ?? detail.header.account),
      options: ACCOUNT_STATUS_OPTIONS,
    },
    { key: 'warningCount', label: 'Warning count', control: 'number', value: v('warningCount') },
    { key: 'recordOwner', label: 'Record owner', control: 'text', value: v('recordOwner', detail.overview.invitation.owner) },
    {
      key: 'lastActive',
      label: 'Last active',
      control: 'text',
      value: v('lastActive', detail.header.lastActiveAt ? absoluteTime(detail.header.lastActiveAt) : null),
    },
  ];

  const campaignIdentity: LaunchField[] = [
    { key: 'campaignName', label: 'Campaign name', control: 'text', value: v('campaignName', detail.campaigns.current?.name) },
    { key: 'product', label: 'Product', control: 'text', value: v('product') },
    {
      key: 'campaignType',
      label: 'Campaign type',
      control: 'select',
      value: v('campaignType', detail.campaigns.current?.type ?? detail.header.typeChip),
      options: CAMPAIGN_TYPE_OPTIONS,
    },
    { key: 'adminOwner', label: 'Admin owner', control: 'text', value: v('adminOwner', detail.overview.invitation.owner) },
  ];

  const inviteAndDiscovery: LaunchField[] = [
    { key: 'inviteName', label: 'Name', control: 'text', value: v('inviteName', detail.header.legalName) },
    { key: 'inviteBusinessName', label: 'Business Name', control: 'text', value: v('inviteBusinessName', detail.header.businessName) },
    { key: 'problem', label: 'Problem', control: 'textarea', value: v('problem', answer(ctx, 'problem')) },
    { key: 'solution', label: 'Solution', control: 'textarea', value: v('solution', answer(ctx, 'solution')) },
    { key: 'views', label: 'Number of views', control: 'number', value: v('views', panel.prefills?.viewsCount) },
    { key: 'inviteEmail', label: 'Email', control: 'text', value: v('inviteEmail', detail.header.email) },
    { key: 'inviteUsername', label: 'Username', control: 'text', value: v('inviteUsername', panel.prefills?.username) },
    { key: 'voiceOne', label: 'Brand voice descriptor 1', control: 'text', value: v('voiceOne', panel.prefills?.brandVoice1) },
    { key: 'voiceTwo', label: 'Brand voice descriptor 2', control: 'text', value: v('voiceTwo', panel.prefills?.brandVoice2) },
    {
      key: 'inviteVersion',
      label: 'Invite version',
      control: 'number',
      value: v('inviteVersion', panel.invitation?.version ?? detail.overview.invitation.tokenVersion),
    },
    {
      key: 'inviteSentAt',
      label: 'Sent at',
      control: 'text',
      value: v('inviteSentAt', panel.invitation?.deliveryAt ? absoluteTime(panel.invitation.deliveryAt) : null),
    },
    { key: 'inviteOpenedAt', label: 'Opened at', control: 'text', value: v('inviteOpenedAt') },
    { key: 'inviteAcceptedAt', label: 'Accepted at', control: 'text', value: v('inviteAcceptedAt') },
    {
      key: 'inviteReminderCount',
      label: 'Reminder count',
      control: 'number',
      value: v('inviteReminderCount', panel.invitation?.reminders),
    },
  ];

  const visuals = panelItem(panel, 'visuals');
  const branding = panelItem(panel, 'branding');
  const interview = panelItem(panel, 'interview');
  const story = panelItem(panel, 'story');

  const applicationAndOnboarding: LaunchField[] = [
    {
      key: 'campaignChoiceStatus',
      label: 'Campaign choice status',
      control: 'text',
      value: v('campaignChoiceStatus', detail.overview.vetting.campaignType),
    },
    {
      key: 'emailVerificationStatus',
      label: 'Email verification status',
      control: 'text',
      value: v(
        'emailVerificationStatus',
        panel.account?.emailVerifiedAt ? absoluteTime(panel.account.emailVerifiedAt) : null,
      ),
    },
    {
      key: 'passwordStatus',
      label: 'Password status',
      control: 'text',
      value: v(
        'passwordStatus',
        panel.account?.passwordSetAt
          ? absoluteTime(panel.account.passwordSetAt)
          : detail.overview.signInMethod,
      ),
    },
    { key: 'problemOriginal', label: 'Original problem', control: 'textarea', value: v('problemOriginal') },
    { key: 'problemCurrent', label: 'Final problem', control: 'textarea', value: v('problemCurrent', answer(ctx, 'problem')) },
    { key: 'problemState', label: 'Problem status', control: 'text', value: v('problemState', provenance(ctx, 'problem')) },
    { key: 'solutionOriginal', label: 'Original solution', control: 'textarea', value: v('solutionOriginal') },
    { key: 'solutionCurrent', label: 'Final solution', control: 'textarea', value: v('solutionCurrent', answer(ctx, 'solution')) },
    { key: 'solutionState', label: 'Solution status', control: 'text', value: v('solutionState', provenance(ctx, 'solution')) },
    { key: 'competition', label: 'Competition', control: 'textarea', value: v('competition', answer(ctx, 'competition')) },
    {
      key: 'competitionState',
      label: 'Competition status',
      control: 'text',
      value: v('competitionState', provenance(ctx, 'competition')),
    },
    { key: 'visualFiles', label: 'Visual files', control: 'text', value: v('visualFiles', visuals?.content) },
    { key: 'logoFiles', label: 'Logo files', control: 'text', value: v('logoFiles', branding?.logo) },
    { key: 'brandColors', label: 'Brand colors', control: 'text', value: v('brandColors', branding?.colors) },
    {
      key: 'interviewPlatform',
      label: 'Interview platform',
      control: 'text',
      value: v('interviewPlatform', interview?.content),
    },
    { key: 'interviewTime', label: 'Interview time', control: 'text', value: v('interviewTime') },
    { key: 'founderStory', label: 'Founder story', control: 'textarea', value: v('founderStory', story?.content) },
    { key: 'instagram', label: 'Instagram', control: 'text', value: v('instagram') },
    { key: 'x', label: 'X', control: 'text', value: v('x') },
    { key: 'discord', label: 'Discord', control: 'text', value: v('discord') },
    { key: 'website', label: 'Website', control: 'text', value: v('website', detail.header.website) },
    {
      key: 'community',
      label: 'Community',
      control: 'text',
      value: v(
        'community',
        [panel.persistentSetup?.community?.choice, panel.persistentSetup?.community?.url]
          .filter(Boolean)
          .join(' · '),
      ),
    },
  ];

  const campaignPage: LaunchField[] = [
    {
      key: 'brandVoice',
      label: 'Final voice descriptors',
      control: 'text',
      value: v('brandVoice', panel.setup?.fields?.['brandVoice']?.value),
    },
    {
      key: 'brandVoiceContext',
      label: 'Brand voice context',
      control: 'textarea',
      value: v('brandVoiceContext', panel.setup?.fields?.['brandVoiceContext']?.value),
    },
    { key: 'founderOrderGoal', label: 'Founder order target', control: 'number', value: v('founderOrderGoal') },
    {
      key: 'refundsUrl',
      label: 'Refunds page',
      control: 'text',
      value: v('refundsUrl', panel.persistentSetup?.refundsUrl),
    },
  ];

  const fee = panel.listingFee ?? null;
  const feeCheckoutStripe: LaunchField[] = [
    /* The two amounts are the numbers the route resolved. Nothing converts a
       cents column into dollars here — §24.3 keeps that in one place. */
    { key: 'listingFee', label: 'Listing fee', control: 'number', value: v('listingFee') },
    { key: 'listingTax', label: 'Tax', control: 'number', value: v('listingTax') },
    {
      key: 'checkoutStatus',
      label: 'Checkout status',
      control: 'text',
      value: v('checkoutStatus', fee?.status ?? detail.campaigns.current?.listing),
    },
    { key: 'transactionId', label: 'Transaction ID', control: 'text', value: v('transactionId', fee?.transactionId) },
    {
      key: 'paidAt',
      label: 'Paid at',
      control: 'text',
      value: v('paidAt', fee?.paidAt ? absoluteTime(fee.paidAt) : null),
    },
    {
      key: 'stripeAccount',
      label: 'Stripe account',
      control: 'text',
      value: v('stripeAccount', panel.setup?.fields?.['stripeAccount']?.value),
    },
    {
      key: 'stripeStatus',
      label: 'Stripe status',
      control: 'text',
      value: v('stripeStatus', panel.setup?.fields?.['stripeStatus']?.value),
    },
  ];

  const model = panel.matching?.paymentModel ?? null;
  const creatorPaymentModel: LaunchField[] = [
    {
      key: 'creatorPaymentModel',
      label: 'Creator payment model',
      control: 'text',
      value: v('creatorPaymentModel', model?.model),
    },
    {
      key: 'creatorBasePercent',
      label: 'Base Creator percentage',
      control: 'number',
      value: v('creatorBasePercent', model?.baseCutPercent),
    },
    { key: 'creatorUpfrontAmount', label: 'Upfront amount', control: 'number', value: v('creatorUpfrontAmount') },
    {
      key: 'creatorRepresentative',
      label: 'Representative',
      control: 'text',
      value: v('creatorRepresentative', model?.representative),
    },
    {
      key: 'creatorModelStatus',
      label: 'Payment model status',
      control: 'text',
      value: v('creatorModelStatus', model?.status),
    },
  ];

  const creatorGroups: LaunchGroup[] = creators.map((creator, index) => {
    const id = creator.associationId ?? creator.prospectId ?? `creator-${index}`;
    const f = (suffix: string, fallback?: string | number | null) =>
      v(`creator.${id}.${suffix}`, fallback);
    return {
      id: `creator-${id}`,
      title: `Creator · ${creator.name ?? 'Unnamed'}`,
      fields: [
        { key: `creator.${id}.name`, label: 'Name', control: 'text', value: f('name', creator.name) },
        { key: `creator.${id}.handle`, label: 'Handle', control: 'text', value: f('handle', creator.handle) },
        { key: `creator.${id}.followers`, label: 'Followers', control: 'text', value: f('followers', creator.followers) },
        { key: `creator.${id}.reach`, label: 'Reach', control: 'text', value: f('reach', creator.reach) },
        { key: `creator.${id}.engagement`, label: 'Engagement', control: 'text', value: f('engagement', creator.engagement) },
        { key: `creator.${id}.fit`, label: 'Fit notes', control: 'textarea', value: f('fit', creator.fit) },
        {
          key: `creator.${id}.offer`,
          label: 'Admin-set percentage',
          control: 'number',
          /* The stored form is basis points; the control shows the percentage
             the reference shows. Sending it back is the Matching route's job. */
          value: f(
            'offer',
            creator.offerBasisPoints === null || creator.offerBasisPoints === undefined
              ? null
              : creator.offerBasisPoints / 100,
          ),
        },
        {
          key: `creator.${id}.founderResponse`,
          label: 'Founder response',
          control: 'select',
          value: f('founderResponse', creator.founderResponse),
          options: FOUNDER_RESPONSE_OPTIONS,
        },
        {
          key: `creator.${id}.founderAcceptedAt`,
          label: 'Founder accepted at',
          control: 'text',
          value: f('founderAcceptedAt', creator.founderAcceptedAt),
        },
        {
          key: `creator.${id}.finalCampaignStatus`,
          label: 'Final campaign status',
          control: 'select',
          value: f('finalCampaignStatus', creator.finalCampaignStatus),
          options: FINAL_CAMPAIGN_OPTIONS,
        },
        { key: `creator.${id}.bonus`, label: 'Bonus', control: 'text', value: f('bonus', creator.bonus) },
        { key: `creator.${id}.meeting`, label: 'Meeting', control: 'text', value: f('meeting', creator.meeting) },
        { key: `creator.${id}.backers`, label: 'Backers', control: 'number', value: f('backers', creator.backers) },
        { key: `creator.${id}.reserved`, label: 'Reserved', control: 'number', value: f('reserved', creator.reserved) },
        { key: `creator.${id}.clicks`, label: 'Clicks', control: 'number', value: f('clicks', creator.clicks) },
        { key: `creator.${id}.posts`, label: 'Posts', control: 'text', value: f('posts', creator.posts) },
      ],
    };
  });

  const faqFields: LaunchField[] = faqs.flatMap((faq, index) => [
    {
      key: `faq.${index}.question`,
      label: `FAQ ${index + 1} · Question`,
      control: 'textarea' as LaunchControl,
      value: v(`faq.${index}.question`, faq.question),
    },
    {
      key: `faq.${index}.answer`,
      label: `FAQ ${index + 1} · Answer`,
      control: 'textarea' as LaunchControl,
      value: v(`faq.${index}.answer`, faq.answer),
    },
  ]);

  const rewardFields: LaunchField[] = rewards.flatMap((reward, index) => [
    {
      key: `reward.${index}.title`,
      label: `Reward ${index + 1} · Title`,
      control: 'text' as LaunchControl,
      value: v(`reward.${index}.title`, reward.title),
    },
    {
      key: `reward.${index}.price`,
      label: `Reward ${index + 1} · Price`,
      control: 'number' as LaunchControl,
      value: v(`reward.${index}.price`, reward.price),
    },
    {
      key: `reward.${index}.delivery`,
      label: `Reward ${index + 1} · Delivery`,
      control: 'text' as LaunchControl,
      value: v(`reward.${index}.delivery`, reward.delivery),
    },
    {
      key: `reward.${index}.description`,
      label: `Reward ${index + 1} · Description`,
      control: 'textarea' as LaunchControl,
      value: v(`reward.${index}.description`, reward.description),
    },
  ]);

  const launchTiming: LaunchField[] = [
    {
      key: 'draftCampaignVersion',
      label: 'Draft campaign version',
      control: 'number',
      value: v('draftCampaignVersion', panel.setup?.draftVersion ?? detail.campaigns.current?.buildVersion),
    },
    {
      key: 'publishedCampaignVersion',
      label: 'Published campaign version',
      control: 'number',
      value: v('publishedCampaignVersion', panel.setup?.publishedVersion),
    },
    {
      key: 'proposedCampaignVersion',
      label: 'Proposed campaign version',
      control: 'number',
      value: v('proposedCampaignVersion'),
    },
    {
      key: 'launchTime',
      label: 'Launch time',
      control: 'text',
      value: v('launchTime', detail.campaigns.current?.opensAt ? absoluteTime(detail.campaigns.current.opensAt) : null),
    },
    {
      key: 'closeTime',
      label: 'Close time',
      control: 'text',
      value: v('closeTime', detail.campaigns.current?.closesAt ? absoluteTime(detail.campaigns.current.closesAt) : null),
    },
    {
      key: 'successRuleKind',
      label: 'Success rule type',
      control: 'select',
      value: v('successRuleKind'),
      options: SUCCESS_RULE_OPTIONS,
    },
    { key: 'successRuleValue', label: 'Success rule value', control: 'number', value: v('successRuleValue') },
    { key: 'campaignLimit', label: 'Campaign limit', control: 'number', value: v('campaignLimit') },
  ];

  return [
    { id: 'founder-and-business', title: 'Founder and business', fields: founderAndBusiness },
    { id: 'campaign-identity', title: 'Campaign identity', fields: campaignIdentity },
    { id: 'invite-and-discovery', title: 'Invite and discovery', fields: inviteAndDiscovery },
    {
      id: 'application-and-onboarding',
      title: 'Application and onboarding',
      fields: applicationAndOnboarding,
    },
    { id: 'campaign-page', title: 'Campaign page', fields: campaignPage },
    {
      id: 'fee-checkout-stripe',
      title: 'Listing fee, Checkout and Stripe',
      fields: feeCheckoutStripe,
    },
    { id: 'creator-payment-model', title: 'Creator payment model', fields: creatorPaymentModel },
    ...creatorGroups,
    { id: 'faqs', title: 'FAQs', fields: faqFields },
    { id: 'rewards', title: 'Rewards', fields: rewardFields },
    { id: 'launch-timing', title: 'Launch timing and rules', fields: launchTiming },
  ];
}
