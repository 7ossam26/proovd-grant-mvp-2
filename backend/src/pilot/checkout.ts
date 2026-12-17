import { pauseSales } from "./kernel.js";
import { isPicture } from "./media.js";
import { tested } from "./application.js";
import { monthly, decideRate, rateTask } from "./rates.js";
import { isDeepStrictEqual } from "node:util";
import { randomUUID, randomBytes } from "node:crypto";
import { Router, json, type Request, type Response } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import {
  availability,
  campaign,
  check,
  months,
  transaction,
  type Services,
  type Context,
} from "./kernel.js";
import { agree, choice, field, task, email, type Task } from "./pages.js";
import { terms } from "./revision10.js";
import {
  productLinks,
  digest,
  minimum,
  rules,
  termsLinks,
  termsDigest,
} from "./policies.js";
import { money, planLines, type Plan } from "./offers.js";
import {
  attribution,
  buyerKey,
  click,
  firstEligible,
  recordFirst,
} from "./referrals.js";
import { open, seal } from "./reviews.js";
import { createMemoryStripeGateway } from "../payments/stripe-client.js";

import {
  reserve,
  deliver,
  receipt,
  feedback,
  reconcile,
  available,
  entitled,
} from "./delivery.js";
import { find, recover, lookup, stop } from "./billing.js";
import { bonusAt } from "./rights.js";
import { invoice } from "./settlement.js";
import { accrue } from "./commissions.js";
import { buyerCase, supportReceipt } from "./cases.js";
const local = createMemoryStripeGateway({});
export function split(
  amount: number,
  first: boolean,
  referred: boolean,
  bonus = 0,
) {
  check(
    Number.isSafeInteger(amount) &&
      amount > 0 &&
      Number.isInteger(bonus) &&
      (bonus === 0 || (bonus >= 3 && bonus <= 10)),
  );
  const fee = first
    ? Math.floor((amount * (referred ? 58 + bonus : 8) + 50) / 100)
    : 0;
  const commission =
    first && referred ? Math.floor((amount * (50 + bonus) + 50) / 100) : 0;
  return { fee, commission, founder: amount - fee, platform: fee - commission };
}
declare module "./kernel.js" {
  interface Answers {
    approvedOffer?: string;
    local?: {
      taxBps?: number;
      payment?: "succeeded" | "declined" | "unknown";
      stock?: boolean;
      deliveryFails?: boolean;
    };
  }
}
export interface Purchase {
  providerBilling?: string;
  plan: Plan;
  seller?: { legal: string; trading: string; address: string; email: string };
  collector?: "Founder" | "Proovd";
  sellerAccount?: string;
  eligibilityAt?: number;
  paidUntil?: number;
  next?: number;
  cancelAt?: number;
  contact: string;
  tax: number;
  renewalTax: number;
  recurring?: string;
  policy: string;
  terms: string;
  offer: string;
  code: string;
  state: string;
  expires: number;
  consent?: number;
  marketing: boolean;
  closureRequest?: { id: string; at: number; cancel: boolean };
  marketingChanged?: number;
  period: number;
}
export interface Order {
  id: string;
  campaign_id: string;
  product_id: string;
  buyer_key: string;
  browser_key: string;
  offer_id: string;
  policy_id: string;
  state: "quoted" | "declined" | "unknown" | "paid" | "expired";
  data: Purchase;
  created_at: Date;
  paid_at: Date | null;
}
export function contact(
  ctx: Context,
  o: Order,
): { email: string; phone?: string } {
  check(ctx.c.id === o.campaign_id);
  return JSON.parse(open(ctx, o.data.contact));
}
export async function saveOrder(ctx: Context, o: Order) {
  check(ctx.c.id === o.campaign_id);
  await ctx.db.query(
    "update pilot_orders set data=$2,state=$3,paid_at=$4 where id=$1",
    [o.id, o.data, o.state, o.paid_at],
  );
}
async function savePreference(ctx: Context, o: Order, enabled: boolean) {
  o.data.marketing = enabled;
  o.data.marketingChanged = ctx.now;
  await saveOrder(ctx, o);
  if (!enabled) {
    // Another receipt for this same product must not keep a withdrawn opt-in active.
    await ctx.db.query(
      `update pilot_orders
       set data = data || jsonb_build_object('marketing', false, 'marketingChanged', $3::bigint)
       where product_id=$1 and buyer_key=$2 and data->>'marketing'='true'`,
      [ctx.c.product_id, o.buyer_key, ctx.now],
    );
  }
}
async function sellable(ctx: Context) {
  const { c, now } = ctx,
    a = c.data;
  return (
    a.offer &&
    a.approvedOffer === a.offer.id &&
    availability(c, now).canSell &&
    (await verifiedSeller(ctx))
  );
}
export async function verifiedSeller(ctx: Context) {
  const { c, now } = ctx,
    a = c.data;
  return (
    (c.synthetic
      ? ctx.services.synthetic
      : !ctx.services.synthetic &&
        ctx.services.provider?.gateway.mode === "test") &&
    a.confirmed?.terms === termsDigest &&
    a.sellerCheck?.ready &&
    !a.taxReview &&
    (a.sellerSetup?.taxOwner === "Founder" ||
      a.sellerSetup?.taxOwner === "Proovd") &&
    a.profile &&
    "id" in a.sellerCheck &&
    (
      await ctx.db.query(
        `select 1 from pilot_accounts where campaign_id=$1 and owner_id=$2 and mode=$4 and account_ref=$3 and checked_at is not null and facts->>'id'=account_ref and facts @> '{"country":"US","details_submitted":true,"charges_enabled":true,"payouts_enabled":true,"controller":{"losses":{"payments":"stripe"}}}'`,
        [c.id, c.seller, a.sellerCheck.id, c.synthetic ? "synthetic" : "test"],
      )
    ).rowCount === 1
  );
}
export function tax(ctx: Context, amount: number, state?: string) {
  const bps = ctx.c.synthetic
    ? (ctx.c.data.local?.taxBps ?? 0)
    : ctx.services.provider?.taxBps[state ?? ""];
  check(typeof bps === "number", "Tax location unavailable.");
  check(Number.isInteger(bps) && bps >= 0 && bps <= 10000);
  return Math.floor((amount * bps + 5000) / 10000);
}
const states =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  );
const details = z
  .object({
    email,
    phone: z.string().max(32).optional(),
    location: z.string().refine((s) => states.includes(s)),
    eligible: z.literal(true),
    marketing: z.boolean().optional(),
    code: z.string().max(80).optional(),
  })
  .strict();
function sellerAt(ctx: Context) {
  const { legal, trading, address, email } = ctx.c.data.profile!;
  return { legal, trading, address, email };
}
const checkoutInfo = (ctx: Context) => {
  const a = ctx.c.data,
    p = a.confirmed!.policy;
  return {
    seller: [
      "Sold by " + a.profile!.legal + " · " + a.profile!.trading,
      "Product support · " + a.profile!.email + " · " + a.profile!.address,
      "Proovd checkout support · support@proovd.co",
    ],
    policies: [
      "Product terms · " + p.url,
      p.text,
      p.arrangement,
      "refundText" in p
        ? p.refundUrl + "\n" + p.refundText
        : "section" in p
          ? p.section
          : rules,
      ...("section" in p || "refundText" in p ? [minimum] : []),
    ],
  };
};
export async function quote(ctx: Context, id: string, values: unknown) {
  const { c, actor, db, ref, now } = ctx,
    a = c.data;
  const plan = a.plans?.find((p) => p.id === id);
  check(
    plan && (await sellable(ctx)) && (await available(ctx, id)),
    "This offer is unavailable.",
    409,
  );
  const v = details.parse(values);
  if (!availability(c, now).exclusive)
    check(
      await attribution(ctx, v.code ?? "", actor.id, v.email),
      "Use an eligible referral to buy after launch.",
      409,
    );
  const monthly = plan.billing === "Monthly";
  const firstTax = tax(ctx, plan.first, v.location),
    renewalTax = tax(ctx, plan.regular, v.location);
  const next = months(now, 1);
  const data: Purchase = {
    plan,
    seller: sellerAt(ctx),
    collector: z.enum(["Founder", "Proovd"]).parse(a.sellerSetup!.taxOwner),
    sellerAccount: (a.sellerCheck as { id: string }).id,
    eligibilityAt: now,
    contact: seal(ctx, JSON.stringify({ email: v.email, phone: v.phone })),
    tax: firstTax,
    renewalTax,
    recurring: monthly
      ? "I agree to " +
        money(plan.first + firstTax) +
        " today, then " +
        money(plan.regular + renewalTax) +
        " monthly from " +
        new Date(next).toISOString().slice(0, 10) +
        " until I cancel."
      : undefined,
    offer: a.offer!.digest,
    policy: a.confirmed!.digest,
    terms: termsDigest,
    code: v.code?.trim() ?? "",
    state: v.location,
    marketing: v.marketing === true,
    expires: now + 15 * 60_000,
    period: 0,
  };
  await db.query(
    "insert into pilot_orders(id,campaign_id,product_id,browser_key,buyer_key,offer_id,policy_id,state,data,created_at) values($1,$2,$3,$4,$5,$6,$7,'quoted',$8,$9)",
    [
      ref,
      c.id,
      c.product_id,
      actor.id,
      buyerKey(ctx, v.email),
      a.offer!.id,
      a.confirmed!.id,
      data,
      new Date(now),
    ],
  );
}
export async function charge(ctx: Context, o: Order, period: number) {
  const { c, now, ref, db } = ctx,
    a = c.data,
    d = o.data;
  check(
    c.id === o.campaign_id &&
      c.synthetic === ctx.services.synthetic &&
      (c.synthetic || ctx.services.provider?.gateway.mode === "test") &&
      a.sellerCheck?.ready &&
      "id" in a.sellerCheck,
  );
  const account = a.sellerCheck.id;
  const address = contact(ctx, o).email;
  const first = !period && (await firstEligible(ctx, o.buyer_key));
  // Renewals already have their own (order, period) guard. An unrelated
  // first-payment attempt must not roll back this campaign's entire sweep.
  if (!period)
    check(
      !(
        await db.query(
          "select id from pilot_orders where product_id=$1 and buyer_key=$2 and state='unknown'",
          [c.product_id, o.buyer_key],
        )
      ).rowCount,
      "Your payment is being checked.",
      409,
    );
  const referred = first
    ? await attribution(ctx, d.code, o.browser_key, address)
    : undefined;
  const subtotal = period ? monthly(o).amount : d.plan.first,
    taxes = period ? monthly(o).tax : d.tax;
  const bonus = referred ? bonusAt(c, referred.creator, now) : 0;
  const allocation = split(subtotal, first, !!referred, bonus);
  const method = a.local?.payment ?? "succeeded";
  if (!period) await reserve(ctx, o);
  check(
    c.synthetic ||
      (account === d.sellerAccount &&
        (!period || (d.consent && d.providerBilling && !d.cancelAt))),
  );
  const payment = !c.synthetic
    ? { id: "attempt_" + ref, status: "unknown", fee: allocation.fee }
    : await local.chargePilotOrder({
        account,
        order: o.id,
        attempt: ref,
        amount: subtotal + taxes,
        fee: allocation.fee,
        customer: o.buyer_key,
        method,
        monthly: d.plan.billing === "Monthly",
        period,
      });
  const state =
    payment.status === "succeeded"
      ? "paid"
      : payment.status === "declined"
        ? "declined"
        : "unknown";
  await db.query(
    "insert into pilot_payments(id,order_id,period,account_ref,provider_id,status,subtotal,tax,fee,commission,processing,creator,evidence,occurred_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13)",
    [
      ref,
      o.id,
      period,
      account,
      payment.id,
      state,
      subtotal,
      taxes,
      payment.fee,
      allocation.commission,
      referred?.creator ?? null,
      {
        referred,
        first,
        bonus,
        terms: d.terms,
        consent: d.consent,
        collector: d.collector,
        tax: taxes,
        account,
        order: o.id,
        mode: c.synthetic ? "synthetic" : "test",
        eligibleAt: d.eligibilityAt,
        expectedFee: allocation.fee,
        collected: Math.max(
          0,
          payment.fee - (c.synthetic ? (a.shortfall ?? 0) : 0),
        ),
        total: subtotal + taxes,
        attempt: ref,
        attemptedAt: now,
        period,
      },
      new Date(now),
    ],
  );
  if (!period) o.state = state;
  if (!period && state === "declined")
    await db.query(
      "update pilot_inventory set assigned=null where assigned=$1 and consumed_at is null",
      [o.id],
    );
  if (state === "paid")
    await completePayment(
      ctx,
      o,
      period,
      first,
      subtotal,
      taxes,
      allocation.fee,
      payment,
      now,
      ref,
    );
  await saveOrder(ctx, o);
  return state;
}
export async function completePayment(
  ctx: Context,
  o: Order,
  period: number,
  first: boolean,
  subtotal: number,
  taxes: number,
  expectedFee: number,
  payment: { id: string; fee: number },
  now: number,
  ref: string,
) {
  const { db, c } = ctx,
    a = c.data,
    d = o.data,
    address = contact(ctx, o).email;
  // Reconcile the original attempt, including a short collection that
  // occurred before the worker received a definitive answer.
  const observed = (
    await db.query(
      "select evidence,account_ref,fee,provider_id from pilot_payments where id=$1 and order_id=$2 and period=$3 and status='paid'",
      [ref, o.id, period],
    )
  ).rows[0];
  check(
    observed &&
      observed.provider_id === payment.id &&
      observed.fee === expectedFee &&
      payment.fee === expectedFee &&
      (!d.sellerAccount || d.sellerAccount === observed.account_ref) &&
      (observed.evidence.total === undefined ||
        (observed.evidence.total === subtotal + taxes &&
          observed.evidence.attempt === ref &&
          observed.evidence.period === period &&
          observed.evidence.collector === d.collector &&
          observed.evidence.tax === taxes)),
    "The payment record needs review.",
    409,
  );
  const collected =
    observed.evidence.collected ??
    Math.max(0, payment.fee - (a.shortfall ?? 0));
  check(
    Number.isSafeInteger(collected) &&
      collected >= 0 &&
      collected <= expectedFee,
  );
  if (collected < expectedFee) {
    pauseSales(a, "Collection failed.");
    await invoice(
      { ...ctx, ref },
      payment.id,
      expectedFee,
      collected,
      "Payment " + ref,
    );
  }
  if (first)
    check(
      await recordFirst({ ...ctx, now }, o.buyer_key, o.id),
      "Purchase changed.",
      409,
    );
  o.paid_at ??= new Date(now);
  d.period = period;
  if (d.plan.billing === "Monthly")
    d.paidUntil = d.next = months(o.paid_at.getTime(), period + 1);
  if (!period) {
    await deliver(ctx, o);
    await accrue(ctx);
  }
  await ctx.services.notify(
    db,
    address,
    "receipt",
    ref,
    "Payment " +
      money(subtotal + taxes) +
      " for " +
      d.plan.name +
      " · Order " +
      o.id +
      " · " +
      (d.seller ?? c.data.profile!).legal +
      " · " +
      (d.seller ?? c.data.profile!).email +
      (d.recurring
        ? " · " +
          (period ? money(subtotal + taxes) + " monthly" : d.recurring) +
          " · Stop renewal at /pilot/buyer/" +
          c.id +
          "?order=" +
          o.id
        : "") +
      " · Find my purchase or request help at /pilot/buyer/" +
      c.id,
  );
}
export async function pay(ctx: Context, o: Order, values: unknown) {
  const { c, actor, now } = ctx,
    a = c.data,
    d = o.data;
  check(
    o.browser_key === actor.id && o.campaign_id === c.id,
    "Order unavailable.",
    404,
  );
  if (o.state === "paid") return;
  check(
    ["quoted", "declined"].includes(o.state) &&
      (await sellable(ctx)) &&
      o.offer_id === a.offer?.id &&
      o.policy_id === a.confirmed?.id &&
      d.offer === a.offer.digest &&
      isDeepStrictEqual(
        d.plan,
        a.plans?.find((p) => p.id === d.plan.id),
      ) &&
      states.includes(d.state) &&
      d.eligibilityAt !== undefined &&
      d.eligibilityAt <= now &&
      d.sellerAccount === (a.sellerCheck as { id: string }).id &&
      isDeepStrictEqual(d.seller, sellerAt(ctx)) &&
      d.collector === a.sellerSetup?.taxOwner &&
      d.terms === termsDigest &&
      d.policy === a.confirmed.digest &&
      now < d.expires &&
      tax(ctx, d.plan.first, d.state) === d.tax &&
      tax(ctx, d.plan.regular, d.state) === d.renewalTax,
    "Review the current offer.",
    409,
  );
  if (!availability(c, now).exclusive)
    check(
      await attribution(ctx, d.code, o.browser_key, contact(ctx, o).email),
      "This offer has ended.",
      409,
    );
  if (d.recurring) {
    z.object({ renew: z.literal(true), accept: z.literal(true) })
      .strict()
      .parse(values);
    check(
      d.recurring.includes(new Date(months(now, 1)).toISOString().slice(0, 10)),
      "Renewal date changed.",
      409,
    );
    d.consent = now;
  } else
    z.object({ accept: z.literal(true) })
      .strict()
      .parse(values);
  return charge(ctx, o, 0);
}
export function browserKey(req: Request, res: Response) {
  const raw = req.headers.cookie?.match(
    /(?:^|;\s*)pilot_buyer=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  const value = raw ?? randomBytes(32).toString("hex");
  if (!raw)
    res.cookie("pilot_buyer", value, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.secure,
      path: "/",
      maxAge: 30 * 86400000,
    });
  res.set("Cache-Control", "no-store");
  return digest(value);
}
// Use the same authorization predicate for selecting, listing, mutating and
// opening the community link. A URL never acts as evidence of ownership.
async function accessibleOrders(ctx: Context, selected?: string) {
  return (
    await ctx.db.query<Order>(
      "select o.* from pilot_orders o where campaign_id=$1 and ($4::uuid is null or o.id=$4) and (browser_key=$2 or (state='paid' and exists(select 1 from pilot_recovery r where r.campaign_id=o.campaign_id and r.buyer_key=o.buyer_key and r.browser_key=$2 and r.used_at>$3))) order by (state='expired'),created_at desc,order_sequence desc for update",
      [
        ctx.c.id,
        ctx.actor.id,
        new Date(ctx.now - 24 * 3600000),
        selected ?? null,
      ],
    )
  ).rows;
}
export async function currentOrder(ctx: Context, selected?: string) {
  const order = (await accessibleOrders(ctx, selected))[0];
  if (selected) check(order, "Order unavailable.", 404);
  return order;
}
export async function buyerPage(
  ctx: Context,
  o?: Order,
  preview = false,
): Promise<Task> {
  const { c, now } = ctx,
    a = c.data;
  if (o?.state === "paid") return receipt(ctx, o);
  if (o?.state === "unknown")
    return ctx.hosted
      ? {
          ...task("checking", "Complete your payment."),
          links: [{ label: "Continue to Stripe", url: ctx.hosted }],
        }
      : task("checking", "We’re checking your payment.");
  if (!preview && !(await sellable(ctx)))
    return task(
      "closed",
      a.paused === "Out of access links." && !a.additionalPauses?.length
        ? "Access is sold out."
        : a.taxReview || a.paused || a.disconnected || c.stage === "replacement"
          ? "Purchases are paused. Existing customers can still get help."
          : a.firstAt
            ? "This offer has ended. Already purchased? Find your order."
            : "This launch hasn’t started yet.",
      undefined,
      [],
      "Need help? Contact support@proovd.co.",
    );
  if (
    o &&
    o.data.expires > now &&
    o.state !== "expired" &&
    o.offer_id === a.offer?.id &&
    o.policy_id === a.confirmed?.id
  ) {
    const d = o.data,
      total = money(d.plan.first + d.tax);
    return {
      ...task(
        "pay-" + o.id,
        total + " due today",
        "Pay " + total + (d.recurring ? " and subscribe" : " once"),
        [
          agree("accept", "I accept the product terms and Proovd Terms."),
          ...(d.recurring ? [agree("renew", d.recurring)] : []),
        ],
        o.state === "declined"
          ? "Payment declined. Please try again."
          : "USD · Statement name PROOVD",
      ),
      details: [
        planLines(d.plan, now),
        "USD · Discount " +
          money(d.plan.discount || 0) +
          " · Tax " +
          money(d.tax) +
          " collected by " +
          (d.collector === "Proovd" ? "Proovd" : "the seller"),
        ...(d.recurring
          ? [
              "Cancel through your receipt or email support@proovd.co before " +
                new Date(months(o.created_at.getTime(), 1))
                  .toISOString()
                  .slice(0, 10) +
                ".",
            ]
          : []),
      ],
      checkout: checkoutInfo(ctx),
      links: [...termsLinks, ...productLinks(a.confirmed!.policy)],
      secondary: [
        task("correct-" + o.id, "Change order details", "Change Details"),
      ],
    };
  }
  const plans: Task[] = [];
  for (const p of a.plans!) {
    if (!preview && !(await available(ctx, p.id))) continue;
    plans.push({
      ...task(
        "quote-" + p.id,
        (p.billing === "Monthly"
          ? p.first === p.regular
            ? "Subscribe for " + money(p.first) + "/month"
            : "Start for " +
              money(p.first) +
              ", then " +
              money(p.regular) +
              "/month"
          : "Buy once for " + money(p.first)) +
          " · " +
          p.name,
        "Review Order",
        [
          field("email", "Purchase email", "email"),
          field("phone", "Phone number (optional)", "tel", "", true),
          field("location", "US state or DC · two letters"),
          field(
            "code",
            availability(c, now).exclusive
              ? "Referral code (optional)"
              : "Referral code if you didn’t use a referral link",
            "text",
            "",
            true,
          ),
          agree(
            "eligible",
            "I’m in the US, at least 18, legally able to contract and authorized to pay.",
          ),
          field("marketing", "Send product updates", "checkbox", false, true),
        ],
        "Access after payment.",
      ),
      details: [
        "Buy " + p.name + " from " + a.profile!.trading + ".",
        planLines(p, now),
        ...(a.community && (!a.communityPlan || p.id === a.communityPlan)
          ? ["Includes the private community."]
          : []),
      ],
      checkout: checkoutInfo(ctx),
      links: [...termsLinks, ...productLinks(a.confirmed!.policy)],
    });
  }
  if (!plans.length)
    return task(
      "closed",
      "Access is sold out.",
      undefined,
      [],
      "Already purchased? Find your order or contact support@proovd.co.",
    );
  const d = preview
      ? (a.submitted?.draft ?? a.draft ?? a.publicPage?.draft)
      : a.publicPage?.draft,
    observation = a.observation;
  const disclosure =
    observation &&
    tested(a, observation.feature, observation.version) &&
    a.publicPage?.offer === a.offer?.id &&
    a.review?.status === "complete" &&
    observation.at <= a.finalApproval!
      ? [
          "Proovd tested " +
            observation.feature +
            ". " +
            observation.observed +
            " · " +
            observation.version +
            " · " +
            new Date(observation.at).toISOString().slice(0, 10) +
            " · " +
            observation.limits +
            " The seller pays a listing fee. Proovd keeps 8% of eligible first payments before costs. The referring affiliate earns 50% plus any agreed bonus. This check does not certify security, reliability or suitability.",
        ]
      : [];
  return {
    ...task(
      "shop",
      d?.headline ?? c.name,
      undefined,
      [],
      preview
        ? "Preview only. Purchases are disabled."
        : availability(c, now).exclusive
          ? "Available now. Get access after payment."
          : "Public launch ended. Use an eligible referral link or code.",
    ),
    links: [...termsLinks, ...productLinks(a.confirmed!.policy)],
    logo:
      (!c.synthetic || isPicture(a.assets?.logo)) &&
      a.discounts?.includes("branding")
        ? a.assets?.logo
        : undefined,
    media: a.discounts?.includes("visuals")
      ? c.synthetic && !isPicture(a.assets?.visuals)
        ? "/assets/envelope.webp"
        : a.assets?.visuals
      : undefined,
    details: [
      d?.description ?? a.solution!,
      a.profile!.trading,
      disclosure[0] ?? "",
      d?.access ?? "",
      d?.refunds ?? "",
      d?.update ?? "",
    ],
    secondary: plans,
  };
}
export async function purchasedTerms(ctx: Context, selected: string) {
  const order = await currentOrder(ctx, selected);
  check(order?.state === "paid", "Order unavailable.", 404);
  const row = (
    await ctx.db.query(
      "select body from pilot_snapshots where id=$1 and campaign_id=$2 and kind='policies'",
      [order.policy_id, ctx.c.id],
    )
  ).rows[0]?.body;
  // Early simulation fixtures stored only the fingerprint. Never substitute
  // today's text when it differs from what the buyer accepted.
  const text = row?.termsText ?? terms;
  check(
    typeof text === "string" &&
      row?.terms === order.data.terms &&
      digest(text) === order.data.terms,
    "Contact support for your agreement.",
    409,
  );
  return text;
}
export function checkoutRouter(pool: Pool, services: Services) {
  const router = Router();
  router.get("/api/pilot/public/:id", async (req, res) => {
    check(
      services.synthetic || services.provider?.gateway.mode === "test",
      "Unavailable.",
      404,
    );
    const result = await pool.query(
      "select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id where p.synthetic=$2 and (c.id=$1 or c.predecessor=$1) and c.rules_version=10 order by (c.id=$1) desc limit 1",
      [z.string().uuid().parse(req.params.id), services.synthetic],
    );
    res.set("Cache-Control", "no-store").json(result.rows[0] ?? {});
  });
  const path = "/api/buyer/pilot/:id";
  router.get(path + "/terms", async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const actor = { role: "buyer" as const, id: browserKey(req, res) };
    const body = await transaction(pool, async (db) => {
      const c = await campaign(db, id, services.synthetic);
      res.set("Cache-Control", "private, no-store");
      return purchasedTerms(
        {
          db,
          c,
          services,
          actor,
          now:
            (c.synthetic ? c.clock_at?.getTime() : undefined) ??
            services.clock(),
          ref: "",
        },
        z.string().uuid().parse(req.query.order),
      );
    });
    if (req.query.download) res.attachment("Proovd-purchase-terms.txt");
    res.type("text/plain").send(body);
  });
  router.get(path + "/community", async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const actor = { role: "buyer" as const, id: browserKey(req, res) };
    const link = await transaction(pool, async (db) => {
      const c = await campaign(db, id, services.synthetic);
      const ctx = {
        db,
        c,
        services,
        actor,
        now:
          (c.synthetic ? c.clock_at?.getTime() : undefined) ?? services.clock(),
        ref: "",
      };
      const o = await currentOrder(
        ctx,
        z.string().uuid().optional().parse(req.query.order),
      );
      check(
        o &&
          entitled(ctx, o) &&
          c.data.community &&
          (!c.data.communityPlan || c.data.communityPlan === o.data.plan.id),
        "Community unavailable.",
        404,
      );
      return open(ctx, c.data.community);
    });
    res.redirect(link);
  });
  router.all(path, json(), async (req, res) => {
    check(
      services.synthetic || services.provider?.gateway.mode === "test",
      "Unavailable.",
      404,
    );
    const actor = { role: "buyer" as const, id: browserKey(req, res) };
    const id = z.string().uuid().parse(req.params.id);
    const result = await transaction(pool, async (db) => {
      const c = await campaign(db, id, services.synthetic, true);
      const now =
        (c.synthetic ? c.clock_at?.getTime() : undefined) ?? services.clock();
      const ctx: Context = { db, actor, c, now, services, ref: randomUUID() };
      const o = await currentOrder(
        ctx,
        z.string().uuid().optional().parse(req.query.order),
      );
      if (o?.state === "unknown") {
        await reconcile(ctx, o);
      }
      if (
        o?.state === "paid" &&
        o.data.delivery === "manual" &&
        !c.data.local?.deliveryFails
      )
        await deliver(ctx, o);
      if (c.data.paused !== undefined || o?.state === "paid")
        await db.query("update pilot_campaigns set data=$2 where id=$1", [
          c.id,
          c.data,
        ]);
      if (req.method === "GET") {
        const page = await buyerPage(ctx, o);
        if (o?.state === "paid") {
          await supportReceipt(ctx, o, page);
          page.secondary!.push(...rateTask(ctx, o));
          for (const other of await accessibleOrders(ctx)) {
            if (other.id !== o.id && other.state === "paid")
              page.links!.push({
                label:
                  "View " +
                  other.data.plan.name +
                  " · " +
                  other.paid_at!.toISOString().slice(0, 10) +
                  " · " +
                  other.id.slice(-8),
                url: "/pilot/buyer/" + c.id + "?order=" + other.id,
              });
          }
          if (!o.data.closureRequest)
            page.secondary!.push(
              task(
                "closeAccount",
                "Request account closure",
                "Send Request",
                [
                  ...(o.data.recurring && !o.data.cancelAt
                    ? [
                        field(
                          "cancel",
                          "Also stop renewal for this order",
                          "checkbox",
                          false,
                          true,
                        ),
                      ]
                    : []),
                  agree("confirm", "Send my closure request to support."),
                ],
                "Your subscription continues unless you stop renewal. Your receipt and help remain available.",
              ),
            );
          else
            page.details?.push(
              "Account closure requested · " +
                new Date(o.data.closureRequest.at).toISOString(),
            );
          if (!o.data.closureRequest)
            page.secondary!.push(
              task(
                o.data.marketing ? "opt-out" : "opt-in",
                o.data.marketing
                  ? "Unsubscribe from updates"
                  : "Get product updates",
                o.data.marketing ? "Unsubscribe" : "Confirm updates",
              ),
            );
        }
        page.secondary = [...(page.secondary ?? []), lookup];
        return {
          page,
          revision: c.revision,
          ...(ctx.hosted ? { hosted: ctx.hosted } : {}),
        };
      }
      check(req.method === "POST");
      const cmd = z
        .object({
          kind: z.string(),
          values: z.record(z.unknown()),
          revision: z.number().int(),
          requestId: z.string().uuid(),
        })
        .strict()
        .parse(req.body);
      ctx.ref = cmd.requestId;
      if (o && cmd.kind.startsWith("report-"))
        return buyerCase(ctx, o, cmd.kind, cmd.values);
      if (cmd.kind === "closeAccount" && o?.state === "paid") {
        const v = z
          .object({ cancel: z.boolean().optional(), confirm: z.literal(true) })
          .strict()
          .parse(cmd.values);
        if (v.cancel && o.data.recurring && !o.data.cancelAt)
          await stop(ctx, o, "account closure");
        if (!o.data.closureRequest) {
          o.data.closureRequest = { id: ctx.ref, at: now, cancel: !!v.cancel };
          await savePreference(ctx, o, false);
          for (const recipient of ["support@proovd.co", contact(ctx, o).email])
            await services.notify(
              db,
              recipient,
              "account closure",
              o.id,
              "Request received for order " +
                o.id +
                ". " +
                (o.data.next
                  ? "Renewal continues. Stop it from your receipt."
                  : "No renewal scheduled.") +
                " Keep your receipt for support.",
            );
        }
        return { ok: true };
      }
      if (["opt-in", "opt-out"].includes(cmd.kind) && o?.state === "paid") {
        check(!o.data.closureRequest || cmd.kind === "opt-out");
        check(c.revision === cmd.revision);
        await savePreference(ctx, o, cmd.kind === "opt-in");
        return { ok: true };
      }
      if (o && /^(acceptRate|declineRate)-/.test(cmd.kind)) {
        await decideRate(ctx, o, cmd.kind, cmd.values);
        return { ok: true };
      }
      if (cmd.kind === "find") return find(ctx, cmd.values.email);
      if (cmd.kind === "recover")
        return recover(ctx, z.string().parse(cmd.values.token));
      if (cmd.kind === "stop" && o?.state === "paid") {
        await stop(ctx, o);
        return { ok: true };
      }
      if (o?.state === "paid" && cmd.kind === "pay-" + o.id)
        return { ok: true };
      check(
        cmd.revision === c.revision,
        "Offer changed. Refresh and try again.",
        409,
      );
      if (o && cmd.kind === "feedback")
        await feedback(ctx, o, cmd.values.answer);
      else if (
        o &&
        cmd.kind === "correct-" + o.id &&
        ["quoted", "declined"].includes(o.state)
      ) {
        o.state = "expired";
        await saveOrder(ctx, o);
      } else if (cmd.kind.startsWith("quote-")) {
        check(
          !o ||
            o.state === "expired" ||
            (["quoted", "declined"].includes(o.state) &&
              (o.data.expires <= now ||
                o.offer_id !== c.data.offer?.id ||
                o.policy_id !== c.data.confirmed?.id)) ||
            o.id === ctx.ref,
          "An order is already open.",
          409,
        );
        if (o?.id !== ctx.ref) await quote(ctx, cmd.kind.slice(6), cmd.values);
      } else if (cmd.kind === "track") {
        const permission = z
          .object({
            code: z.string().trim().min(1).max(100),
            consent: z.literal(true),
          })
          .strict()
          .parse(cmd.values);
        await click(ctx, permission.code, actor.id);
      } else {
        check(o && cmd.kind === "pay-" + o.id, "Order unavailable.", 404);
        await pay(ctx, o, cmd.values);
      }
      await db.query("update pilot_campaigns set data=$2 where id=$1", [
        c.id,
        c.data,
      ]);
      return { ok: true };
    });
    res.json(result);
  });
  return router;
}
