import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import {
  check,
  availability,
  mutate,
  type Context,
  type Services,
} from "./kernel.js";
import type {
  StripeGateway,
  VerifiedStripeEvent,
} from "../payments/stripe-client.js";
import { servicesFor } from "./pages.js";
import { open, seal } from "./reviews.js";
import { verifiedSeller, type Order } from "./checkout.js";
import { reconcile } from "./delivery.js";
import { billingDue } from "./billing.js";
import { settlementsDue } from "./commissions.js";
export interface PilotProvider {
  gateway: StripeGateway;
  baseUrl: string;
  // Per-state reviewed rates. An absent rate is never treated as zero.
  taxBps: Record<string, number>;
}
export function providerServices(
  gateway: StripeGateway,
  baseUrl: string,
  secret: string,
  taxBps: Record<string, number>,
) {
  check(
    gateway.mode === "test" &&
      new URL(baseUrl).protocol === "https:" &&
      secret.length > 0,
  );
  const services = servicesFor(false);
  services.secret = secret;
  services.provider = { gateway, baseUrl: new URL(baseUrl).origin, taxBps };
  return services;
}
type Pending = {
  id: string;
  provider_id: string;
  account_ref: string;
  order_id: string;
  fee: number;
  subtotal: number;
  tax: number;
  period: number;
  occurred_at: Date;
  succeededAt?: number;
  applicationFee?: string;
  evidence: Record<string, unknown>;
};
export async function inspectPayment(ctx: Context, o: Order, p: Pending) {
  const { db, c, services, now } = ctx;
  const target = services.provider;
  const e = p.evidence;
  check(
    !services.synthetic &&
      !c.synthetic &&
      target?.gateway.mode === "test" &&
      o.campaign_id === c.id &&
      o.id === p.order_id &&
      e.mode === "test" &&
      e.account === p.account_ref &&
      e.attempt === p.id &&
      e.period === p.period &&
      e.order === o.id &&
      e.total === p.subtotal + p.tax &&
      e.tax === p.tax &&
      e.expectedFee === p.fee &&
      p.account_ref === o.data.sellerAccount &&
      (!p.period || (!p.fee && o.data.consent && o.data.providerBilling)),
  );
  const lookup = p.provider_id.startsWith("attempt_")
    ? undefined
    : p.provider_id;
  const recurring = p.period > 0;
  const credentials = recurring
    ? JSON.parse(open(ctx, o.data.providerBilling!))
    : { customer: "", method: "" };
  const stale =
    !recurring &&
    (now >= o.data.expires ||
      !availability(c, now).canSell ||
      c.data.offer?.id !== o.offer_id ||
      c.data.confirmed?.id !== o.policy_id ||
      !(await verifiedSeller(ctx)));
  // Do not silently issue a new request after the provider's idempotency window.
  const stopped = recurring && (o.data.cancelAt || c.data.disconnected);
  if (
    !lookup &&
    (now - p.occurred_at.getTime() >= 23 * 3600000 || (e.dispatched && stopped))
  ) {
    await services.notify(
      db,
      "support@proovd.co",
      "provider review",
      p.id,
      "Reconcile the original attempt before retry.",
    );
    return "unknown";
  }
  if (!lookup && !e.dispatched && (stale || stopped)) return "declined";
  if (!lookup && !e.dispatched) {
    await db.query(
      "update pilot_payments set evidence=evidence||'{\"dispatched\":true}'::jsonb where id=$1",
      [p.id],
    );
    return "unknown";
  }
  const result = await target.gateway.chargePilotOrder({
    account: p.account_ref,
    order: o.id,
    attempt: p.id,
    amount: p.subtotal + p.tax,
    fee: p.fee,
    period: p.period,
    monthly: !!o.data.recurring,
    customer: credentials.customer,
    method: credentials.method,
    returnUrl: target.baseUrl + "/pilot/buyer/" + c.id + "?order=" + o.id,
    ...(lookup ? { lookup } : {}),
    expire: stale,
  });
  check(result.fee === p.fee && !result.id.startsWith("local_"));
  if (
    result.hosted &&
    !stale &&
    ctx.actor.role === "buyer" &&
    ctx.actor.id === o.browser_key
  ) {
    check(new URL(result.hosted).origin === "https://checkout.stripe.com");
    ctx.hosted = result.hosted;
  }
  if (result.status === "succeeded") {
    // A completed Checkout or a polling timestamp cannot date a charge.
    // Match a signed success event to the actual PaymentIntent we re-read.
    const at = verifiedSuccess(
      p.evidence,
      result.id,
      p.occurred_at.getTime(),
      now,
    );
    if (at === undefined) {
      // Keep the Checkout session ID for the next lookup. A PaymentIntent ID
      // cannot be used to retrieve a Checkout session.
      if (!lookup && recurring)
        await db.query("update pilot_payments set provider_id=$2 where id=$1", [
          p.id,
          result.id,
        ]);
      await services.notify(
        db,
        "support@proovd.co",
        "payment time pending",
        p.id,
        "Verify the matching successful payment event before settling this order.",
      );
      return "unknown";
    }
    p.succeededAt = at;
    p.applicationFee = result.applicationFee;
  }
  if (result.status === "succeeded" && !recurring && o.data.recurring) {
    check(result.customer && result.method);
    o.data.providerBilling = seal(
      ctx,
      JSON.stringify({ customer: result.customer, method: result.method }),
    );
  }
  await db.query(
    "update pilot_payments set provider_id=$2,processing=$3,evidence=evidence||$4::jsonb where id=$1 and status='unknown'",
    [
      p.id,
      result.id,
      result.processing ?? 0,
      JSON.stringify({
        charge: result.charge,
        applicationFee: result.applicationFee,
        observedAt: now,
        session: !recurring ? lookup : undefined,
      }),
    ],
  );
  p.provider_id = result.id;
  return result.status;
}
export function verifiedSuccess(
  e: Record<string, unknown>,
  intent: string,
  attempt: number,
  now: number,
) {
  const time = e.successAt;
  if (
    e.successIntent !== intent ||
    typeof time !== "number" ||
    !Number.isSafeInteger(time) ||
    time < Math.floor(attempt / 1000) * 1000 ||
    time > now
  )
    return;
  // Stripe events have second resolution. Never date a receipt before its attempt.
  return Math.max(attempt, time);
}
// A verified event dates success. The account-scoped read still decides
// whether the provider actually settled the expected amount and fee.
export async function flagProviderEvent(
  pool: Pool,
  gateway: StripeGateway,
  event: VerifiedStripeEvent,
) {
  const m = event.object.metadata as Record<string, unknown> | undefined;
  if (!m?.pilot_order) return false;
  if (
    gateway.mode !== "test" ||
    event.endpoint !== "connect" ||
    !event.account ||
    event.object.livemode !== false ||
    !/^(checkout\.session\.(completed|expired|async_payment_succeeded|async_payment_failed)|payment_intent\.(succeeded|payment_failed|canceled))$/.test(
      event.type,
    )
  )
    return true;
  const success =
    event.type === "payment_intent.succeeded" &&
    event.object.status === "succeeded" &&
    typeof event.object.id === "string" &&
    /^pi_/.test(event.object.id) &&
    Number.isFinite(event.created?.getTime());
  const evidence = JSON.stringify({
    lastEvent: event.id,
    ...(success
      ? {
          successIntent: event.object.id,
          successAt: event.created.getTime(),
          successEvent: event.id,
        }
      : {}),
  });
  await pool.query(
    `update pilot_payments p set evidence=p.evidence||$1::jsonb
 from pilot_orders o join pilot_products pr on pr.id=o.product_id
 where not pr.synthetic and p.order_id=o.id and p.status='unknown' and p.id::text=$2 and o.id::text=$3
 and p.account_ref=$4 and p.period::text=$5 and p.evidence->>'mode'='test'`,
    [evidence, m.attempt, m.pilot_order, event.account, m.period],
  );
  return true;
}
export async function providerSweep(pool: Pool, services: Services) {
  check(!services.synthetic && services.provider?.gateway.mode === "test");
  const campaigns =
    await pool.query(`select distinct c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id
 join pilot_accounts a on a.campaign_id=c.id where not p.synthetic and a.mode='test' and c.rules_version=10 and c.data ? 'receipt'
 and exists(select 1 from pilot_orders o where o.campaign_id=c.id and o.state in ('paid','unknown'))`);
  const failed: unknown[] = [];
  for (const { id } of campaigns.rows) {
    try {
      await mutate(
        pool,
        services,
        id,
        { role: "worker", id: "pilot-provider" },
        { kind: "provider", requestId: randomUUID() },
        "worker",
        async (ctx) => {
          const pending = await ctx.db.query<Order>(
            "select * from pilot_orders where campaign_id=$1 and state='unknown' for update",
            [id],
          );
          for (const order of pending.rows) await reconcile(ctx, order);
          await billingDue(ctx);
          await settlementsDue(ctx);
          return { through: ctx.now };
        },
      );
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length)
    throw new AggregateError(
      failed,
      "Some campaign payments need reconciliation",
    );
}
