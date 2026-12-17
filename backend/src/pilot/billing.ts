import { monthly, priceDue, orderLink } from "./rates.js";
import { randomBytes, randomUUID } from "node:crypto";
import {
  EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_TTL_MINUTES,
} from "../vetting/email-code-logic.js";
import { check, DAY, months, type Context } from "./kernel.js";
import { email, field, task } from "./pages.js";
import { buyerKey } from "./referrals.js";
import { digest } from "./policies.js";
import { money } from "./offers.js";
import { charge, contact, saveOrder, type Order } from "./checkout.js";

declare module "./checkout.js" {
  interface Purchase {
    retainThrough?: number;
    renewalFailedAt?: number;
    latePeriods?: number[];
    nextAttempt?: number;
  }
}
export const lookup = task("find", "Find my purchase", "Send Me My Link", [
  field("email", "Purchase email", "email"),
]);
const message = "If we found a purchase, we sent a link to that email.";
export async function find(ctx: Context, input: unknown) {
  const { db, c, services, now } = ctx;
  const address = email.parse(input),
    key = buyerKey(ctx, address);
  const recent = (
    await db.query(
      "select count(*) from pilot_recovery where campaign_id=$1 and buyer_key=$2 and requested_at>$3",
      [c.id, key, new Date(now - 3600000)],
    )
  ).rows[0];
  if (Number(recent.count) < EMAIL_CODE_MAX_ATTEMPTS) {
    const token = randomBytes(32).toString("hex");
    await db.query(
      "insert into pilot_recovery(token_hash,campaign_id,buyer_key,requested_at,expires_at) values($1,$2,$3,$4,$5)",
      [
        digest(token),
        c.id,
        key,
        new Date(now),
        new Date(now + EMAIL_CODE_TTL_MINUTES * 60000),
      ],
    );
    if (
      (
        await db.query(
          "select 1 from pilot_orders where campaign_id=$1 and buyer_key=$2 and state='paid'",
          [c.id, key],
        )
      ).rowCount
    )
      await services.notify(
        db,
        address,
        "purchase link",
        ctx.ref,
        "/pilot/buyer/" + c.id + "#recover=" + token,
      );
  }
  return { message };
}
export async function recover(ctx: Context, token: string) {
  const { db, c, actor, now } = ctx;
  const result = await db.query(
    "update pilot_recovery set browser_key=$1,used_at=$2 where token_hash=$3 and campaign_id=$4 and used_at is null and expires_at>$2",
    [actor.id, new Date(now), digest(token), c.id],
  );
  check(
    result.rowCount,
    "Link expired. Find your purchase to get a fresh link.",
    410,
  );
  return { ok: true };
}
export async function stop(
  ctx: Context,
  o: Order,
  channel = "receipt",
  at = ctx.now,
) {
  const { db, c, actor, services, now } = ctx,
    d = o.data;
  check(
    o.campaign_id === c.id &&
      o.state === "paid" &&
      d.recurring &&
      o.paid_at &&
      at >= o.paid_at.getTime() &&
      at <= now,
  );
  await db.query(
    "insert into pilot_cancellations(id,order_id,actor,channel,received_at) values($1,$2,$3,$4,$5) on conflict do nothing",
    [ctx.ref, o.id, actor.id, channel, new Date(at)],
  );
  d.cancelAt = Math.min(at, d.cancelAt ?? at);
  delete d.next;
  delete d.nextAttempt;
  d.retainThrough = Math.max(
    d.retainThrough ?? 0,
    months(d.consent!, 36),
    months(d.cancelAt, 12),
  );
  const late = (
    await db.query(
      "select period from pilot_payments where order_id=$1 and period>0 and status='paid' and occurred_at>=$2",
      [o.id, new Date(d.cancelAt)],
    )
  ).rows;
  d.latePeriods = late.map((p) => p.period);
  if (late.length)
    d.paidUntil = months(o.paid_at.getTime(), Math.min(...d.latePeriods!));
  await saveOrder(ctx, o);
  for (const to of [contact(ctx, o).email, c.seller])
    await services.notify(
      db,
      to,
      "cancellation",
      o.id + "-" + d.cancelAt,
      "Renewal stopped. Paid through " +
        new Date(d.paidUntil!).toISOString() +
        ". Order " +
        o.id,
    );
}
// A timeout is not a decline. Settle the original attempt under the campaign
// lock even if the subscription has since been cancelled or disconnected.
async function reconcileRenewal(ctx: Context, o: Order) {
  const { c, db, services, now } = ctx;
  const pending = (
    await db.query(
      "select * from pilot_payments where order_id=$1 and period>0 and status='unknown' for update",
      [o.id],
    )
  ).rows[0];
  if (!pending) return false;
  const outcome = services.synthetic
    ? c.data.local?.payment
    : await (await import("./provider.js")).inspectPayment(ctx, o, pending);
  if (!outcome || outcome === "unknown") return true;
  const d = o.data;
  check(
    o.paid_at &&
      pending.period === d.period + 1 &&
      (!services.synthetic ||
        pending.provider_id === "local_pi_" + pending.id) &&
      pending.account_ref ===
        (d.sellerAccount ?? (c.data.sellerCheck as { id: string }).id) &&
      pending.subtotal === monthly(o).amount &&
      pending.tax === monthly(o).tax &&
      pending.fee === 0 &&
      pending.commission === 0,
  );
  const paid = outcome === "succeeded";
  const settledAt = paid
    ? services.synthetic
      ? now
      : pending.succeededAt
    : pending.occurred_at.getTime();
  check(Number.isSafeInteger(settledAt));
  await db.query(
    "update pilot_payments set status=$2,occurred_at=$3,evidence=evidence||jsonb_build_object('observedAt',$4::bigint) where id=$1 and status='unknown'",
    [pending.id, paid ? "paid" : "declined", new Date(settledAt), now],
  );
  if (paid) {
    d.period = pending.period;
    delete d.renewalFailedAt;
    delete d.nextAttempt;
    const late = d.cancelAt !== undefined && settledAt >= d.cancelAt;
    if (late) {
      d.latePeriods = [...new Set([...(d.latePeriods ?? []), pending.period])];
      await services.notify(
        db,
        c.seller,
        "refund required",
        pending.id,
        "Payment after cancellation. Review order " + o.id,
      );
    } else {
      d.paidUntil = months(o.paid_at.getTime(), d.period + 1);
      if (!d.cancelAt) {
        d.next = d.paidUntil;
        await services.notify(
          db,
          contact(ctx, o).email,
          "statement",
          o.id + "-" + d.period,
          money(monthly(o).amount + monthly(o).tax) +
            " monthly. Next charge " +
            new Date(d.next).toISOString() +
            ". Stop renewal at " +
            orderLink(o),
        );
      }
    }
    await services.notify(
      db,
      contact(ctx, o).email,
      "receipt",
      pending.id,
      "Payment " +
        money(pending.subtotal + pending.tax) +
        " for order " +
        o.id +
        (late
          ? ". A correction is due."
          : ". Paid through " + new Date(d.paidUntil!).toISOString()) +
        (d.cancelAt
          ? ". Renewal stopped."
          : ". Stop renewal at " + orderLink(o)),
    );
  } else if (!d.cancelAt) {
    d.renewalFailedAt ??= now;
    d.nextAttempt = now + DAY;
    for (const to of [contact(ctx, o).email, c.seller])
      await services.notify(
        db,
        to,
        "billing issue",
        o.id + "-" + d.period,
        "Please contact the seller about your payment. " +
          c.data.profile!.email,
      );
  }
  await saveOrder(ctx, o);
  return true;
}
export async function billingDue(ctx: Context) {
  const { db, c, now, services } = ctx;
  const orders = (
    await db.query<Order>(
      "select * from pilot_orders where campaign_id=$1 and state='paid' and data ? 'recurring' for update",
      [c.id],
    )
  ).rows;
  for (const o of orders) {
    const d = o.data;
    if (await reconcileRenewal(ctx, o)) continue;
    if (
      c.data.disconnected ||
      c.data.shutdown ||
      d.cancelAt ||
      !d.next ||
      !d.consent ||
      !o.paid_at
    )
      continue;
    await priceDue(ctx, o);
    const address = contact(ctx, o).email;
    const notice =
      money(monthly(o).amount + monthly(o).tax) +
      " monthly from " +
      new Date(d.next).toISOString() +
      ". Stop renewal at " +
      orderLink(o);
    let blocked = false;
    for (const extra of d.regionalNotices ?? []) {
      if (extra.sent || extra.renewal !== d.next || extra.at > now) continue;
      if (now >= d.next) {
        blocked = true;
        await services.notify(
          db,
          "support@proovd.co",
          "notice review",
          extra.id,
          "Review missed local notice for order " +
            o.id +
            " before resuming billing.",
        );
        continue;
      }
      await services.notify(
        db,
        address,
        "regional reminder",
        extra.id,
        extra.text + " · " + notice,
      );
      extra.sent = now;
      await saveOrder(ctx, o);
    }
    const annual = Math.floor((d.period + 1) / 12);
    if (annual && now >= months(o.paid_at.getTime(), annual * 12) - 14 * DAY)
      await services.notify(
        db,
        address,
        "annual reminder",
        o.id + "-" + annual,
        notice,
      );
    if (
      d.period === 0 &&
      d.plan.first !== d.plan.regular &&
      now >= d.next - 14 * DAY
    )
      await services.notify(db, address, "price reminder", o.id, notice);
    if (
      now >= d.next &&
      (blocked ||
        c.data.taxReview ||
        (d.collector && d.collector !== c.data.sellerSetup?.taxOwner) ||
        (d.sellerAccount &&
          d.sellerAccount !==
            (c.data.sellerCheck as { id?: string } | undefined)?.id))
    ) {
      for (const recipient of [address, c.seller, "support@proovd.co"])
        await services.notify(
          db,
          recipient,
          "billing review",
          o.id + "-" + d.period,
          "The next payment is paused pending a billing review. Manage this subscription at " +
            orderLink(o),
        );
      continue;
    }
    if (
      now < d.next ||
      !c.data.sellerCheck?.ready ||
      (d.nextAttempt && d.nextAttempt > now)
    )
      continue;
    if (
      (
        await db.query(
          "select 1 from pilot_payments where order_id=$1 and period=$2 and status in ('paid','unknown')",
          [o.id, d.period + 1],
        )
      ).rowCount
    )
      continue;
    const state = await charge({ ...ctx, ref: randomUUID() }, o, d.period + 1);
    if (state === "unknown") continue;
    if (state !== "paid") {
      d.renewalFailedAt ??= now;
      d.nextAttempt = now + DAY;
      for (const to of [address, c.seller])
        await services.notify(
          db,
          to,
          "billing issue",
          o.id + "-" + d.period,
          "Please contact the seller about your payment. " +
            c.data.profile!.email,
        );
    } else {
      delete d.renewalFailedAt;
      delete d.nextAttempt;
      await services.notify(
        db,
        address,
        "statement",
        o.id + "-" + d.period,
        money(monthly(o).amount + monthly(o).tax) +
          " monthly. Next charge " +
          new Date(d.next).toISOString() +
          ". Stop renewal at " +
          orderLink(o),
      );
    }
    await saveOrder(ctx, o);
  }
}
