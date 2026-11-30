/**
 * The public pre-order endpoints — Spec §19, §33.5 (Phase 15).
 *
 * `POST /api/campaign/:id/checkout/quote` returns the exact amounts, trigger,
 * delivery, seller, descriptor, cancel path, and sharing disclosure §33.5.2
 * requires — before any card is entered.
 * `POST /api/campaign/:id/preorder` runs the full §19 flow and, only on
 * SetupIntent success, creates the reservation.
 * `GET /api/campaign/:id/checkout/form` (2026-11-20) returns the checkout
 * form as this campaign asks it: the intro line, the four questions with
 * their answers, and the last box (`reservations/checkout-form.ts`). The
 * checkout reads it as it opens, and the pre-order checks what comes back
 * against the same form.
 *
 * Both are public and session-less: a Backer has no account (§5.4). Card data
 * never reaches this server — the client tokenizes it with Stripe Elements and
 * sends only a PaymentMethod id (§28.3). Device and IP are hashed for the §4.1
 * risk record; the raw values are never stored.
 */

import { createHmac } from 'node:crypto';
import { Router, json } from 'express';
import type { Database } from '../db/client.js';
import type { StripeGateway } from '../payments/stripe-client.js';
import type { AuditWriter } from '../auth/audit.js';
import type { TokenService } from '../auth/token-service.js';
import type { Notifier } from '../notifications/send.js';
import { createPreorder, quotePreorder, type PreorderRefusalCode } from '../reservations/preorder.js';
import { buildCheckoutForm, readCheckoutFormFacts } from '../reservations/checkout-form.js';
import { hasPublicPage } from '../campaign/public-page.js';
import { evaluateAndNotifyThreshold } from '../live/thresholds.js';
import type { LaunchNotificationContext } from '../launch/notifications.js';

export interface BackerPreorderRouterDeps {
  db: Database;
  gateway: StripeGateway;
  audit: AuditWriter;
  tokenService: TokenService;
  notifier: Notifier;
  /** BETTER_AUTH_SECRET — dedup HMAC, attribution cookie, and risk hashing. */
  secret: string;
  appBaseUrl: string;
  fromAddress: string;
  /** §20's threshold notices. Absent in tests that do not assert on them. */
  notificationContext?: LaunchNotificationContext | undefined;
}

const UUID = /^[0-9a-fA-F-]{36}$/;
/** A real id, so a mistyped one answers as an unknown one and never reaches a uuid column. */
const REAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Refusals that are the caller's fault (400) vs a state/availability (409/404). */
const STATUS_FOR: Record<PreorderRefusalCode, number> = {
  // §34: live pre-orders are not open. 503 beside `tax_unavailable` for the
  // same reason — the request is well-formed and the campaign is real; the
  // capability is not available, and it may be later.
  live_mode_blocked: 503,
  not_found: 404,
  not_live: 409,
  no_build: 409,
  seller_unavailable: 409,
  reward_not_found: 404,
  reward_sold_out: 409,
  non_us_billing: 422,
  age_not_confirmed: 422,
  operational_ack_required: 422,
  contact_invalid: 422,
  form_invalid: 422,
  survey_invalid: 422,
  payment_method_required: 422,
  tax_unavailable: 503,
  cap_exceeded: 409,
  setup_failed: 402,
  idea_already_active: 409,
  provider_error: 502,
  // Checkout v2 (2026-11-29): the box not ticked is the caller's to fix; terms that moved under the page are a conflict.
  charge_later_required: 422,
  terms_changed: 409,
};

export function createBackerPreorderRouter(deps: BackerPreorderRouterDeps): Router {
  const router = Router();
  router.use(json());

  const hash = (value: string | undefined): string | null =>
    value ? createHmac('sha256', deps.secret).update(value).digest('hex') : null;

  router.post('/api/campaign/:campaignId/checkout/quote', async (req, res) => {
    const campaignId = req.params.campaignId;
    if (!UUID.test(campaignId)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const body = req.body as {
      rewardSku?: unknown;
      billing?: { country?: unknown; postalCode?: unknown; state?: unknown; city?: unknown; line1?: unknown };
      timeZone?: unknown;
    };
    if (typeof body.rewardSku !== 'string' || !body.billing || typeof body.billing.postalCode !== 'string') {
      res.status(422).json({ error: 'invalid_request' });
      return;
    }

    const result = await quotePreorder(
      { db: deps.db, gateway: deps.gateway },
      {
        campaignId,
        rewardSku: body.rewardSku,
        ...(str(body.timeZone) ? { timeZone: str(body.timeZone) } : {}),
        billing: {
          country: str(body.billing.country) ?? 'US',
          postalCode: body.billing.postalCode,
          ...(str(body.billing.state) ? { state: str(body.billing.state) } : {}),
          ...(str(body.billing.city) ? { city: str(body.billing.city) } : {}),
          ...(str(body.billing.line1) ? { line1: str(body.billing.line1) } : {}),
        },
      },
    );

    if (!result.ok) {
      res.status(STATUS_FOR[result.refusal.code] ?? 400).json({ error: result.refusal });
      return;
    }
    res.json(result.quote);
  });

  /**
   * The checkout form, for the campaigns that have a public page and no
   * others: every refusal is the same 404, as on the public campaign routes.
   * It carries the Founder's name, the company and the product as the page
   * already shows them, and what Admin set for the questions. Nothing of any
   * backer's is in it.
   */
  router.get('/api/campaign/:campaignId/checkout/form', async (req, res) => {
    const campaignId = req.params.campaignId;
    const facts =
      REAL_UUID.test(campaignId) && (await hasPublicPage(deps.db, campaignId))
        ? await readCheckoutFormFacts(deps.db, campaignId)
        : null;
    if (!facts) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    // Checked with the server each time, so a change Admin saves shows the next time the checkout opens.
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ form: buildCheckoutForm(facts) });
  });

  router.post('/api/campaign/:campaignId/preorder', async (req, res) => {
    const campaignId = req.params.campaignId;
    if (!UUID.test(campaignId)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const b = req.body as Record<string, unknown>;
    const contact = (b['contact'] ?? {}) as Record<string, unknown>;
    const billing = (b['billing'] ?? {}) as Record<string, unknown>;
    const survey = (b['survey'] ?? {}) as Record<string, unknown>;

    // Who the backer is and what they answered are checked by the pre-order
    // itself, which says in words what is missing and beside which field.
    if (
      typeof b['rewardSku'] !== 'string' ||
      typeof billing['country'] !== 'string' ||
      typeof billing['postalCode'] !== 'string' ||
      typeof b['paymentMethodId'] !== 'string'
    ) {
      res.status(422).json({ error: { code: 'invalid_request', message: 'Missing required fields.' } });
      return;
    }

    const result = await createPreorder(
      {
        db: deps.db,
        gateway: deps.gateway,
        audit: deps.audit,
        tokenService: deps.tokenService,
        notifier: deps.notifier,
        secret: deps.secret,
        appBaseUrl: deps.appBaseUrl,
        emailFrom: deps.fromAddress,
      },
      {
        campaignId,
        rewardSku: b['rewardSku'],
        contact: {
          name: contact['name'],
          email: typeof contact['email'] === 'string' ? contact['email'] : '',
          ...(typeof contact['phone'] === 'string' ? { phone: contact['phone'] } : {}),
        },
        billing: {
          country: billing['country'] as string,
          postalCode: billing['postalCode'] as string,
          ...(str(billing['state']) ? { state: str(billing['state']) } : {}),
          ...(str(billing['city']) ? { city: str(billing['city']) } : {}),
          ...(str(billing['line1']) ? { line1: str(billing['line1']) } : {}),
        },
        ageConfirmed: b['ageConfirmed'] === true,
        form: b['form'],
        survey: { why: survey['why'], recommend: survey['recommend'] },
        operationalSharingAck: b['operationalSharingAck'] === true,
        chargeLaterAck: b['chargeLaterAck'] === true,
        ...(str(b['termsVersion']) ? { termsVersion: str(b['termsVersion']) } : {}),
        ...(str(b['termsHash']) ? { termsHash: str(b['termsHash']) } : {}),
        ...(str(b['timeZone']) ? { timeZone: str(b['timeZone']) } : {}),
        founderMarketingConsent: b['founderMarketingConsent'] === true,
        newsletterConsent: b['newsletterConsent'] === true,
        paymentMethodId: b['paymentMethodId'] as string,
        ...(str(b['requestId']) ? { requestId: str(b['requestId']) } : {}),
        ...(req.headers.cookie ? { attributionCookieHeader: req.headers.cookie } : {}),
        ipHash: hash(req.ip),
        deviceHash: hash(req.headers['user-agent']),
      },
    );

    if (!result.ok) {
      res.status(STATUS_FOR[result.refusal.code] ?? 400).json({ error: result.refusal });
      return;
    }

    // §20: the count changed, so the Idea threshold may have been crossed. The
    // evaluation is deduplicated by state transition, so calling it on every
    // pre-order costs one read when nothing moved and is the only way each
    // crossing notifies — a sweep alone would miss a cross-and-recross between
    // two runs. It runs after the response is decided and never fails it: a
    // pre-order that succeeded must not be reported as failed because a notice
    // could not be sent.
    try {
      await evaluateAndNotifyThreshold(
        deps.db,
        {
          audit: deps.audit,
          notifier: deps.notifier,
          ...(deps.notificationContext ? { context: deps.notificationContext } : {}),
        },
        { campaignId, actor: 'system:preorder' },
      );
    } catch (error) {
      await deps.audit({
        action: 'live.threshold_evaluation_failed',
        targetType: 'campaign',
        targetId: campaignId,
        internalReason: `§20 threshold evaluation failed after a pre-order: ${
          error instanceof Error ? error.message : String(error)
        }. The reconciliation sweep will retry it.`,
      });
    }

    res.status(201).json(result.success);
  });

  return router;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}
