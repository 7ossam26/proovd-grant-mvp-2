import { pauseSales, hasPause, clearPause } from "./kernel.js";
import { createHmac } from "node:crypto";
import { z } from "zod";
import type { Context } from "./kernel.js";
import { deliveryCase, resolvedAccess } from "./cases.js";
import { find } from "./billing.js";
import { check, availability } from "./kernel.js";
import { attribution, firstEligible } from "./referrals.js";
import { bonusAt } from "./rights.js";
import { split } from "./checkout.js";
import { field, task, agree, lines, answer, type Task } from "./pages.js";
import { termsLinks, productLinks } from "./policies.js";
import { money, planLines } from "./offers.js";
import { open, seal } from "./reviews.js";

import { contact, saveOrder, completePayment, type Order } from "./checkout.js";

declare module "./checkout.js" {
  interface Purchase {
    delivery?: "active" | "manual" | "revoked";
    feedback?: string;
    accessCase?: string;
  }
}
declare module "./kernel.js" {
  interface Answers {
    inventory?: boolean;
    community?: string;
  }
}
// Shared unique constraint serializes stock and individual trial reservations.
export async function reserveAccess(
  ctx: Context,
  purpose: "purchase" | "trial",
  value: string,
  code: boolean,
) {
  check(ctx.services.secret);
  const hash = createHmac("sha256", ctx.services.secret)
    .update(code ? "code|" + ctx.c.product_id + "|" + value : "stock|" + value)
    .digest("hex");
  const saved = await ctx.db.query(
    "insert into pilot_access_keys values($1,$2) on conflict do nothing",
    [hash, purpose],
  );
  if (!saved.rowCount) {
    check(
      purpose === "purchase" &&
        (
          await ctx.db.query(
            "select 1 from pilot_access_keys where fingerprint=$1 and purpose='purchase'",
            [hash],
          )
        ).rowCount,
      "Provide new access for this person.",
    );
    return;
  }
  return hash;
}
export const accessLink = z
  .string()
  .url()
  .max(2048)
  .refine((s) => {
    const url = new URL(s);
    return url.protocol === "https:" && !url.username && !url.password;
  });
export async function available(ctx: Context, plan: string) {
  return Number(
    (
      await ctx.db.query(
        "select count(*) from pilot_inventory where campaign_id=$1 and plan_id=$2 and assigned is null",
        [ctx.c.id, plan],
      )
    ).rows[0].count,
  );
}
async function verified(ctx: Context, o: Order) {
  return !!(
    await ctx.db.query(
      "select 1 from pilot_recovery where campaign_id=$1 and buyer_key=$2 and used_at>=$3 limit 1",
      [ctx.c.id, o.buyer_key, o.paid_at],
    )
  ).rowCount;
}
export async function inventoryPage(ctx: Context): Promise<Task> {
  const { c, db } = ctx;
  const pages: Task[] = [];
  const cases = await db.query(
    "select o.*,k.id as case_id from pilot_access_cases k join pilot_orders o on o.id=k.order_id where o.campaign_id=$1 and k.resolved_at is null",
    [c.id],
  );
  for (const o of cases.rows) {
    if (!(await verified(ctx, o))) {
      pages.push(
        task(
          "verification-" + o.id,
          "Waiting for the buyer to verify their purchase email.",
          undefined,
          [],
          "Case " + o.case_id + " · Automatic retries continue.",
        ),
      );
      continue;
    }
    pages.push(
      task(
        "activate-" + o.id,
        "Activate " + o.data.plan.name + " for " + contact(ctx, o).email,
        "Confirm Activation",
        [agree("active", "I activated the same paid account.")],
        "Case " + o.case_id,
      ),
    );
  }
  for (const p of c.data.plans!) {
    pages.push(
      task(
        "stock-" + p.id,
        "Add access for " + p.name,
        "Save Access",
        [
          field(
            "links",
            "Single-use HTTPS invitations, one per line",
            "textarea",
            "",
            true,
          ),
          field("redeem", "Redemption page for codes", "text", "", true),
          field(
            "codes",
            "Or single-use codes, one per line",
            "textarea",
            "",
            true,
          ),
        ],
        (await available(ctx, p.id)) + " available.",
      ),
    );
  }
  return { ...pages[0], secondary: pages.slice(1) };
}
export async function supply(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { actor, c, db, now, services } = ctx;
  check(actor.role === "founder" && actor.id === c.seller && services.secret);
  if (kind.startsWith("activate-")) {
    const o = (
      await db.query<Order>(
        "select * from pilot_orders where id=$1 and campaign_id=$2 and state='paid' for update",
        [kind.slice(9), c.id],
      )
    ).rows[0];
    check(
      v.active === true &&
        o &&
        o.data.delivery === "manual" &&
        (await verified(ctx, o)),
    );
    await resolve(ctx, o, actor.id);
    return { order: o.id };
  }
  const plan = kind.slice(6);
  check(c.data.plans?.some((p) => p.id === plan));
  const input = z
    .object({
      links: z.string().optional(),
      codes: z.string().optional(),
      redeem: z.string().optional(),
    })
    .strict()
    .parse(v);
  const codes = lines
    .pipe(
      z.array(
        z
          .string()
          .trim()
          .regex(/^[a-zA-Z0-9_-]{4,128}$/),
      ),
    )
    .parse(input.codes ?? "");
  const links = lines.pipe(z.array(accessLink)).parse(input.links ?? "");
  check(codes.length > 0 !== links.length > 0, "Choose one type of access.");
  const redeem = codes.length ? accessLink.parse(input.redeem) : undefined;
  const entries = redeem
    ? codes.map((code) => JSON.stringify({ redeem, code }))
    : links;
  let count = 0;
  for (const link of [...new Set(entries)].sort()) {
    const hash = await reserveAccess(
      ctx,
      "purchase",
      redeem ? JSON.parse(link).code : link,
      !!redeem,
    );
    if (!hash) continue;
    const inserted = await db.query(
      "insert into pilot_inventory(campaign_id,plan_id,secret,fingerprint) values($1,$2,$3,$4) on conflict do nothing",
      [c.id, plan, seal(ctx, link), hash],
    );
    count += inserted.rowCount ?? 0;
  }
  c.data.inventory = true;
  for (const p of c.data.plans!)
    if (!(await available(ctx, p.id))) c.data.inventory = false;
  if (c.data.inventory && hasPause(c.data, "Out of access links."))
    clearPause(c.data, "Out of access links.");
  return { plan, count, at: now };
}
export async function reserve(ctx: Context, o: Order) {
  const result = await ctx.db.query(
    "update pilot_inventory set assigned=$1 where id=(select id from pilot_inventory where campaign_id=$2 and plan_id=$3 and assigned is null order by id limit 1 for update skip locked)",
    [o.id, ctx.c.id, o.data.plan.id],
  );
  check(result.rowCount, "This plan is out of stock.", 409);
}
async function resolve(ctx: Context, o: Order, actor: string) {
  const { db, c, now, services } = ctx;
  await resolvedAccess(ctx, o, actor);
  await db.query(
    "update pilot_access_cases set resolved_at=$1,actor=$2 where order_id=$3 and resolved_at is null",
    [new Date(now), actor, o.id],
  );
  o.data.delivery = "active";
  await saveOrder(ctx, o);
  await services.notify(
    db,
    contact(ctx, o).email,
    "activated",
    o.id,
    "Access is ready. Open your receipt to continue.",
  );
  if (
    hasPause(c.data, "Delivery failed.") &&
    !(
      await db.query(
        "select 1 from pilot_access_cases k join pilot_orders o on o.id=k.order_id where o.campaign_id=$1 and k.resolved_at is null",
        [c.id],
      )
    ).rowCount
  )
    clearPause(c.data, "Delivery failed.");
}
export async function deliver(ctx: Context, o: Order) {
  const { c, db, now, services } = ctx,
    d = o.data;
  if (d.delivery === "active" || d.delivery === "revoked") return;
  if (
    d.accessCase &&
    (
      await db.query(
        "select 1 from pilot_cases where id=$1 and (data->>'status' in ('Due','Refund sent') or (data->>'fix')::bigint <= $2)",
        [d.accessCase, now],
      )
    ).rowCount
  )
    return;
  check(o.state === "paid" && o.campaign_id === c.id);
  await db.query(
    "update pilot_inventory set consumed_at=coalesce(consumed_at,$1) where assigned=$2",
    [new Date(now), o.id],
  );
  const buyer = contact(ctx, o).email;
  if (c.data.local?.deliveryFails) {
    if (!d.accessCase) {
      await saveOrder(ctx, o);
      d.accessCase = await deliveryCase(ctx, o);
      await find({ ...ctx, ref: o.id }, buyer);
    }
    const item = (
      await db.query(
        "insert into pilot_access_cases(order_id,opened_at,id) values($1,$2,$3) on conflict(order_id) do update set retries=pilot_access_cases.retries+1 returning id",
        [o.id, new Date(now), d.accessCase],
      )
    ).rows[0];
    d.delivery = "manual";
    d.accessCase = item.id;
    pauseSales(c.data, "Delivery failed.");
    await services.notify(
      db,
      c.seller,
      "activation",
      o.id,
      "Open the private order to activate the account. Case " + item.id,
    );
    await services.notify(
      db,
      buyer,
      "delivery",
      o.id,
      "We’re fixing access. Open your purchase link to confirm the email for activation. Case " +
        item.id,
    );
  } else if (d.delivery === "manual") await resolve(ctx, o, "worker");
  else d.delivery = "active";
  if (!(await available(ctx, d.plan.id)))
    pauseSales(c.data, "Out of access links.");
  await saveOrder(ctx, o);
}
// Only a connected-account read can settle a hosted payment.
export async function reconcile(ctx: Context, o: Order) {
  if (o.state !== "unknown") return;
  const { c, now, db, services } = ctx;
  let outcome: string | undefined = c.data.local?.payment;
  const p = (
    await db.query(
      "select * from pilot_payments where order_id=$1 and status='unknown' for update",
      [o.id],
    )
  ).rows[0];
  if (!services.synthetic && p)
    outcome = await (await import("./provider.js")).inspectPayment(ctx, o, p);
  if (!outcome || outcome === "unknown") return;
  check(
    p &&
      (!services.synthetic || p.provider_id === "local_pi_" + p.id) &&
      p.period === 0 &&
      o.campaign_id === c.id &&
      p.subtotal === o.data.plan.first &&
      p.tax === o.data.tax &&
      (!p.evidence.mode ||
        (p.evidence.mode === (services.synthetic ? "synthetic" : "test") &&
          p.evidence.order === o.id &&
          p.evidence.account === p.account_ref &&
          p.evidence.tax === p.tax &&
          p.evidence.expectedFee === p.fee)) &&
      p.account_ref ===
        (o.data.sellerAccount ?? (c.data.sellerCheck as { id: string }).id),
  );
  const state = outcome === "succeeded" ? "paid" : "declined";
  if (state === "paid") {
    const time = services.synthetic ? now : p.succeededAt;
    check(
      Number.isSafeInteger(time) &&
        time >= p.occurred_at.getTime() &&
        time <= now,
    );
    // Reconstruct the original window even if the webhook arrived after closure.
    const a = c.data;
    const inGap =
      a.removedAt !== undefined &&
      time >= a.removedAt &&
      (!a.restartedAt || time < a.restartedAt);
    const atSale: Context = {
      ...ctx,
      now: time,
      c: {
        ...c,
        stage: inGap || (a.closed && time >= a.closed) ? "closed" : "live",
        data: {
          ...a,
          excludedAt:
            a.excludedAt && a.excludedAt <= time ? a.excludedAt : undefined,
          promotionStop:
            a.promotionStop && a.promotionStop <= time
              ? a.promotionStop
              : undefined,
        },
      },
    };
    const first = !!p.evidence.first && (await firstEligible(ctx, o.buyer_key));
    const referred = first
      ? await attribution(
          atSale,
          o.data.code,
          o.browser_key,
          contact(ctx, o).email,
        )
      : undefined;
    const bonus = referred ? bonusAt(c, referred.creator, time) : 0;
    const allocation = split(
      p.subtotal,
      first && (!!referred || availability(atSale.c, time).exclusive),
      !!referred,
      bonus,
    );
    const collected = Math.min(p.evidence.collected ?? p.fee, allocation.fee);
    const excess = (p.evidence.collected ?? p.fee) - collected;
    let credit;
    if (excess > 0) {
      if (services.synthetic) credit = "local_credit_" + p.id;
      else {
        check(p.applicationFee && services.provider);
        credit = await services.provider.gateway.creditPilotFee(
          p.applicationFee,
          excess,
          p.id,
        );
      }
    }
    const correction = {
      first,
      referred: referred ?? null,
      bonus,
      attemptedAt: p.occurred_at.getTime(),
      observedAt: now,
      originalFee: p.fee,
      expectedFee: allocation.fee,
      collected,
      feeCredit: credit,
      credited: excess,
    };
    await db.query(
      `update pilot_payments set occurred_at=$2,fee=$3,commission=$4,creator=$5,
      evidence=evidence||$6::jsonb where id=$1 and status='unknown'`,
      [
        p.id,
        new Date(time),
        allocation.fee,
        allocation.commission,
        referred?.creator ?? null,
        correction,
      ],
    );
    p.occurred_at = new Date(time);
    p.fee = allocation.fee;
    Object.assign(p.evidence, correction);
  }
  await db.query("update pilot_payments set status=$1 where id=$2", [
    state,
    p.id,
  ]);
  o.state = state;
  if (state === "paid") {
    await completePayment(
      ctx,
      o,
      p.period,
      p.evidence.first,
      p.subtotal,
      p.tax,
      p.evidence.expectedFee ?? p.fee,
      { id: p.provider_id, fee: p.fee },
      p.occurred_at.getTime(),
      p.id,
    );
  } else
    await db.query(
      "update pilot_inventory set assigned=null where assigned=$1 and consumed_at is null",
      [o.id],
    );
  await saveOrder(ctx, o);
}
export function entitled(ctx: Context, o: Order) {
  return (
    o.state === "paid" &&
    o.data.delivery === "active" &&
    (!o.data.paidUntil || ctx.now < o.data.paidUntil)
  );
}
export async function receipt(ctx: Context, o: Order): Promise<Task> {
  const { db, c } = ctx,
    d = o.data;
  const policy = (
    await db.query(
      "select body from pilot_snapshots where campaign_id=$1 and id=$2",
      [c.id, o.policy_id],
    )
  ).rows[0].body;
  const page = task(
    "receipt",
    d.delivery === "manual"
      ? "You’ve paid. We’re fixing your access."
      : "Payment successful.",
  );
  page.details = [
    "Order " + o.id,
    o.paid_at!.toISOString(),
    "Sold by " +
      (d.seller ?? c.data.profile!).legal +
      " · " +
      (d.seller ?? c.data.profile!).trading,
    "Product support · " +
      (d.seller ?? c.data.profile!).email +
      " · " +
      (d.seller ?? c.data.profile!).address,
    planLines(d.plan, o.paid_at!.getTime()),
    "USD · " +
      money(d.plan.first + d.tax) +
      " paid · Tax " +
      money(d.tax) +
      (d.collector
        ? " collected by " +
          (d.collector === "Proovd" ? "Proovd" : "the seller")
        : ""),
    "Discount " + money(d.plan.discount || 0),
    "Statement name · PROOVD",
    ...(c.data.closed || c.data.disconnected || c.data.withdrawal
      ? [
          "Keep this receipt for access and support. Ending the campaign does not cancel your subscription.",
        ]
      : []),
    policy.policy.text,
    policy.policy.refundText ?? policy.refund ?? policy.policy.section,
    policy.minimum,
    "Proovd checkout support · support@proovd.co",
  ];
  const saved = "/api/buyer/pilot/" + c.id + "/terms?order=" + o.id;
  page.links = termsLinks.map((link) =>
    link.url.startsWith("/api/pilot/terms")
      ? {
          ...link,
          url: saved + (link.url.includes("download") ? "&download=1" : ""),
        }
      : link,
  );
  page.links.push(...productLinks(policy.policy));
  const returns = await db.query(
    "select r.amount,r.posted from pilot_refunds r join pilot_payments p on p.id=r.payment where p.order_id=$1 and r.posted is not null order by r.posted",
    [o.id],
  );
  for (const row of returns.rows)
    page.details.push(
      "Refund · " +
        money(row.amount) +
        " to the original payment method · " +
        new Date(Number(row.posted)).toISOString(),
    );
  if (d.delivery === "revoked") page.title = "Your payment was refunded.";
  if (d.accessCase) page.details.unshift("Case " + d.accessCase);
  if (entitled(ctx, o)) {
    const row = (
      await db.query(
        "select secret from pilot_inventory where assigned=$1 and campaign_id=$2 and consumed_at is not null",
        [o.id, c.id],
      )
    ).rows[0];
    if (row) {
      const value = open(ctx, row.secret);
      const credential = value.startsWith("{")
        ? z
            .object({ redeem: accessLink, code: answer })
            .parse(JSON.parse(value))
        : undefined;
      if (credential)
        page.details.push("Single-use access code · " + credential.code);
      page.links.unshift({
        label: "Open " + c.name,
        url: credential?.redeem ?? value,
      });
    }
    if (
      c.data.community &&
      (!c.data.communityPlan || c.data.communityPlan === d.plan.id)
    )
      page.links.push({
        label: "Join Community",
        url: "/api/buyer/pilot/" + c.id + "/community?order=" + o.id,
      });
  }
  page.secondary = d.feedback
    ? []
    : [
        task(
          "feedback",
          "What made you buy " + c.name + " today?",
          "Save Feedback",
          [field("answer", "Optional feedback for the seller", "textarea")],
        ),
      ];
  if (d.recurring) {
    for (const r of d.rates ?? [])
      page.details.push(
        (r.activated
          ? "Agreed rate"
          : r.expired || r.declined
            ? "Not applied"
            : r.consent
              ? "Accepted change"
              : "Proposed rate") +
          " · " +
          money(r.amount + r.tax) +
          " monthly from " +
          new Date(r.from).toISOString(),
      );
    page.details.unshift(
      (d.cancelAt ? "Renewal stopped. " : "") +
        "Paid through " +
        new Date(d.paidUntil!).toISOString(),
      d.recurring,
    );
    if (!d.cancelAt)
      page.secondary.push(task("stop", "Stop Renewal", "Stop Renewal"));
  }
  return page;
}
export async function feedback(ctx: Context, o: Order, v: unknown) {
  check(o.state === "paid");
  o.data.feedback ??= answer.parse(v);
  await saveOrder(ctx, o);
}
