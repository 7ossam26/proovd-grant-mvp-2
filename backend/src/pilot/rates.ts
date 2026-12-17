import { z } from "zod";
import { check, DAY, months, type Context } from "./kernel.js";
import { task, field, agree, type Task } from "./pages.js";
import { money } from "./offers.js";
import { contact, saveOrder, tax, type Order } from "./checkout.js";

type Rate = {
  id: string;
  at: number;
  by: string;
  record: string;
  amount: number;
  tax: number;
  from: number;
  reminded?: number;
  consent?: number;
  declined?: number;
  expired?: number;
  activated?: number;
};
declare module "./checkout.js" {
  interface Purchase {
    rates?: Rate[];
    regionalNotices?: {
      id: string;
      region: string;
      authority: string;
      text: string;
      at: number;
      renewal: number;
      sent?: number;
    }[];
  }
}
export const orderLink = (o: Order) =>
  "/pilot/buyer/" + o.campaign_id + "?order=" + o.id;
export const monthly = (o: Order) => {
  const rate = o.data.rates?.filter((r) => r.activated).at(-1);
  return rate ?? { amount: o.data.plan.regular, tax: o.data.renewalTax };
};
function textOf(r: Rate) {
  return (
    money(r.amount + r.tax) +
    " monthly including " +
    money(r.tax) +
    " tax from " +
    new Date(r.from).toISOString() +
    " until canceled."
  );
}
function latest(o: Order) {
  const item = o.data.rates?.at(-1);
  return item && !item.activated && !item.declined && !item.expired
    ? item
    : undefined;
}
export function rateTask(ctx: Context, o: Order): Task[] {
  const d = o.data;
  if (
    !d.recurring ||
    !d.next ||
    d.cancelAt ||
    o.state !== "paid" ||
    d.delivery === "revoked"
  )
    return [];
  const pending = latest(o);
  if (
    ctx.actor.role === "admin" &&
    ctx.actor.id === ctx.c.data.reviewer &&
    !pending &&
    d.next > ctx.now + 14 * DAY &&
    d.collector === ctx.c.data.sellerSetup?.taxOwner
  )
    return [
      task(
        "rate-" + o.id,
        "Propose a monthly price change",
        "Send Notice",
        [
          field("amount", "New monthly USD price before tax"),
          field("record", "Signed variation reference"),
          agree(
            "authority",
            "I checked the signed seller variation, required notice periods and additional local notices.",
          ),
        ],
        "Order " +
          o.id +
          " · Applies only after the buyer agrees. The signed public offer stays unchanged.",
      ),
    ];
  if (
    ctx.actor.role !== "buyer" ||
    !pending ||
    pending.consent ||
    ctx.now >= pending.from
  )
    return [];
  return [
    task(
      "acceptRate-" + pending.id,
      "Review your monthly price",
      "Agree to New Price",
      [agree("consent", "I agree to " + textOf(pending))],
      "Keep your current price by declining or doing nothing. Stop renewal before the next charge in your receipt.",
    ),
    task(
      "declineRate-" + pending.id,
      "Keep my current price",
      "Keep Current Price",
    ),
  ];
}
export async function proposeRate(ctx: Context, kind: string, values: unknown) {
  const { db, c, actor, now, ref, services } = ctx;
  const o = (
    await db.query<Order>(
      "select o.* from pilot_orders o join pilot_search s on s.campaign=o.campaign_id and s.actor=$1 and s.lookup in(o.id::text,o.buyer_key) where o.campaign_id=$2 and o.id=$3 for update of o",
      [actor.id, c.id, kind.slice(5)],
    )
  ).rows[0];
  check(
    o && rateTask(ctx, o).some((t) => t.kind === kind) && !c.data.taxReview,
  );
  const v = z
    .object({
      amount: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/),
      record: z.string().regex(/^[a-zA-Z0-9_-]{3,100}$/),
      authority: z.literal(true),
    })
    .strict()
    .parse(values);
  const amount = Math.round(Number(v.amount) * 100);
  check(amount > monthly(o).amount, "Enter a higher monthly amount.");
  const rate: Rate = {
    id: ref,
    at: now,
    by: actor.id,
    record: v.record,
    amount,
    tax: tax(ctx, amount),
    from: o.data.next!,
  };
  (o.data.rates ??= []).push(rate);
  await saveOrder(ctx, o);
  await services.notify(
    db,
    contact(ctx, o).email,
    "price proposal",
    ref,
    "Proposed change · " +
      textOf(rate) +
      " Your price stays the same unless you agree. Review or stop renewal at " +
      orderLink(o),
  );
  return { order: o.id, rate };
}
export async function decideRate(
  ctx: Context,
  o: Order,
  kind: string,
  values: unknown,
) {
  check(
    ctx.actor.role === "buyer" && rateTask(ctx, o).some((t) => t.kind === kind),
  );
  const r = latest(o)!;
  if (kind.startsWith("acceptRate-")) {
    z.object({ consent: z.literal(true) })
      .strict()
      .parse(values);
    r.consent = ctx.now;
    o.data.retainThrough = Math.max(
      o.data.retainThrough ?? 0,
      months(ctx.now, 36),
    );
  } else r.declined = ctx.now;
  await saveOrder(ctx, o);
  await ctx.services.notify(
    ctx.db,
    contact(ctx, o).email,
    "price decision",
    r.id,
    (r.consent ? "Accepted · " + textOf(r) : "Current price retained.") +
      " Stop renewal at " +
      orderLink(o),
  );
}
export async function priceDue(ctx: Context, o: Order) {
  const r = latest(o),
    { now, c, services, db } = ctx;
  if (!r || now < r.from - 14 * DAY) return;
  if (!r.reminded && now < r.from) {
    await services.notify(
      db,
      contact(ctx, o).email,
      "price reminder",
      r.id,
      "Proposed change · " +
        textOf(r) +
        " Only with your consent. Review or stop renewal at " +
        orderLink(o),
    );
    r.reminded = now;
  }
  if (now >= r.from) {
    if (
      r.consent &&
      r.reminded &&
      r.reminded <= r.from - 14 * DAY &&
      o.data.next === r.from &&
      !c.data.taxReview &&
      o.data.collector === c.data.sellerSetup?.taxOwner &&
      r.tax === tax(ctx, r.amount)
    )
      r.activated = now;
    else {
      r.expired = now;
      await services.notify(
        db,
        contact(ctx, o).email,
        "rate retained",
        r.id,
        "Your previous price remains in effect. Stop renewal at " +
          orderLink(o),
      );
    }
  }
  await saveOrder(ctx, o);
}
