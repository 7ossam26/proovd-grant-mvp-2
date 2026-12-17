import { clearPause, pauseSales, hasPause } from "./kernel.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  check,
  DAY,
  months,
  transition,
  availability,
  type Context,
} from "./kernel.js";
import { task, answer, agree, choice, field, type Task } from "./pages.js";
import { announce, close } from "./launch.js";
import { mine } from "./partners.js";
import { contact, type Order } from "./checkout.js";
import { stop } from "./billing.js";
import { iso, refund } from "./cases.js";
export const acknowledgement =
  "I take responsibility for all existing and outstanding orders from withdrawal onward, including delivery, support, refunds, disputes, chargebacks and legal obligations. I release Proovd from this responsibility to the extent the law allows.";
declare module "./kernel.js" {
  interface Answers {
    withdrawal?: {
      at: number;
      account: string;
      reason: string;
      channel: string;
      wording: string;
      version: number;
    };
    promotionStop?: number;
    disconnected?: number;
    handoff?: {
      at: number;
      mode: "Planned" | "Unexpected";
      route?: string;
      orders: number;
      clicks: number;
      refunds: number;
      fees: number;
      codes: number;
    };
    noticeEnds?: number;
    platformNotice?: number;
    shutdownReturns?: {
      order: string;
      payment: string;
      amount: number;
      due: number;
      posted?: number;
    }[];
    excludedAt?: number;
    shutdown?: number;
  }
}
declare module "./partners.js" {}
const actions = [
  "Pause purchases",
  "Resume purchases",
  "Stop promotion",
  "No-fault notice",
  "Platform closure notice",
  "Confirm replacement route",
  "Disconnect seller",
  "Product shutdown",
  "Legal termination",
  "Valid breach termination",
  "Close before launch",
] as const;
export function exitTasks(ctx: Context) {
  const { c, actor, now } = ctx,
    a = c.data,
    admin = actor.role === "admin";
  const list: Task[] = [];
  if (!a.agreement?.final) return list;
  if (actor.role === "creator") {
    const p = mine(ctx);
    if (p?.accepted) {
      list.push(
        task(
          "privateReport",
          "Report a problem privately",
          "Send Report",
          [field("reason", "Report", "textarea")],
          "A report does not end your partnership.",
        ),
      );
      if (!p.left)
        list.push(
          task(
            "leave",
            "Leave partnership",
            "Leave Partnership",
            [
              choice("posts", "Approved posts", [
                "Keep active",
                "Stop promotions",
              ]),
            ],
            "Existing pay and statements stay available.",
          ),
        );
    }
    return list;
  }
  if (!a.withdrawal && !["closed", "archived"].includes(c.stage)) {
    const t = task(
      "withdraw",
      admin ? "Record emailed withdrawal" : "Withdraw campaign",
      "Confirm Withdrawal",
      [
        ...(admin
          ? [
              field("received", "Received UTC"),
              agree(
                "verified",
                "I verified the founder account email and exact acknowledgment.",
              ),
            ]
          : []),
        field("reason", "Reason", "textarea"),
        agree("acknowledge", acknowledgement),
      ],
    );
    t.details = [
      a.firstAt
        ? "Listing earned. Active orders, prior referrals, payments and any remaining exclusivity survive."
        : "The full listing payment will be returned before launch.",
      availability(c, now).exclusive
        ? "Route covered sales through Proovd until " + iso(a.until!)
        : "No current exclusivity.",
      "New placements and enrollment stop. Keep supporting orders. Customer rights and Proovd’s own obligations continue.",
    ];
    list.push(t);
  }
  if (admin)
    list.push(
      task("protect", "Manage sales and handoff", "Record Action", [
        choice("action", "Action", [...actions]),
        {
          ...field("route", "Agreed replacement route and coverage"),
          when: ["action", "Disconnect seller"],
        },
        {
          ...agree(
            "reconciled",
            "I checked orders, clicks, code uses, refunds and unpaid fees.",
          ),
          when: ["action", "Disconnect seller"],
        },
        {
          ...field(
            "replacement",
            "Agreed route and verified reconciliation reference",
          ),
          when: ["action", "Confirm replacement route"],
        },
        {
          ...field("ends", "Platform closing time in UTC"),
          when: ["action", "Platform closure notice"],
        },
        field(
          "reason",
          "Reason, authority, orders and handoff evidence",
          "textarea",
        ),
      ]),
    );
  return list;
}
export async function disconnect(ctx: Context, route?: string) {
  const { db, c, services, now, ref } = ctx;
  if (c.data.disconnected) return;
  const {
    rows: [totals],
  } = await db.query(
    `select
 (select count(*) from pilot_orders where campaign_id=$1 and state='paid')::int orders,
 (select count(*) from pilot_clicks x join pilot_placements p on p.id=x.placement_id where p.campaign_id=$1)::int clicks,
 (select count(*) from pilot_orders o join pilot_payments p on p.order_id=o.id where o.campaign_id=$1 and p.evidence->'referred'->>'method'='code' and p.status='paid')::int codes,
 (select count(*) from pilot_refunds r join pilot_payments p on p.id=r.payment join pilot_orders o on p.order_id=o.id where o.campaign_id=$1)::int refunds,
 (select coalesce(sum((data->>'amount')::integer),0) from pilot_invoices where campaign=$1)::int fees`,
    [c.id],
  );
  c.data.handoff = {
    at: now,
    mode: route ? "Planned" : "Unexpected",
    route,
    ...totals,
  };
  c.data.disconnected = now;
  await services.notify(
    db,
    "support@proovd.co",
    "seller handoff",
    ref,
    "Reconcile " + c.id + " · " + JSON.stringify(totals),
  );
  await announce(
    ctx,
    "seller disconnected",
    "New purchases paused. Prior credit, support, refunds and remaining routing obligations continue.",
  );
}
export async function exitDue(ctx: Context) {
  const { c, now } = ctx,
    a = c.data;
  for (const item of a.shutdownReturns ?? []) {
    if (item.posted) continue;
    const o = (
      await ctx.db.query<Order>(
        "select * from pilot_orders where id=$1 and campaign_id=$2 for update",
        [item.order, c.id],
      )
    ).rows[0];
    const p = (
      await ctx.db.query(
        "select * from pilot_payments where id=$1 and order_id=$2 and status='paid'",
        [item.payment, item.order],
      )
    ).rows[0];
    check(o && p);
    if (await refund(ctx, o, p, "shutdown", item.due, item.amount))
      item.posted = now;
  }
  if (a.noticeEnds && now >= a.noticeEnds && !a.closed) {
    if (!a.firstAt || c.stage === "replacement")
      await close(ctx, "Notice elapsed", a.noticeEnds);
    else {
      a.closed = a.noticeEnds;
      a.excludedAt = a.closed;
      await announce(
        ctx,
        "participation ended",
        "No new placements. Existing compliant referrals remain eligible through " +
          iso(months(a.firstAt, 6)),
      );
    }
  }
  if (c.stage === "closed" && (!a.firstAt || now >= months(a.firstAt, 6)))
    transition(c, "archived");
}
export async function exitAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { db, c, actor, services, now, ref } = ctx,
    a = c.data;
  if (k === "privateReport") {
    await services.notify(
      db,
      "support@proovd.co",
      "private report",
      ref,
      answer.parse(v.reason),
    );
    await services.notify(
      db,
      actor.id,
      "report receipt",
      ref,
      "Open case " + ref,
    );
    return { case: ref, status: "Open" };
  }
  if (k === "leave") {
    const p = mine(ctx)!;
    p.left = now;
    if (v.posts === "Stop promotions")
      await db.query(
        "update pilot_placements set invalidated_at=$3 where campaign_id=$1 and creator=$2",
        [c.id, actor.id, new Date(now)],
      );
    await services.notify(db, c.seller, "exit", ref, p.name + " · " + iso(now));
    return { posts: v.posts, left: now };
  }
  const reason = answer.parse(v.reason);
  if (k === "withdraw") {
    const mail = actor.role === "admin";
    const at = mail ? Date.parse(z.string().datetime().parse(v.received)) : now;
    check(
      v.acknowledge === true &&
        (!mail || v.verified === true) &&
        at <= now &&
        at >= (a.paidAt ?? 0) &&
        !a.withdrawal,
    );
    a.withdrawal = {
      at,
      account: c.seller,
      channel: mail ? "email" : "account",
      reason,
      wording: acknowledgement,
      version: 10,
    };
    if (!a.firstAt || at < a.firstAt || c.stage === "replacement")
      await close(ctx, "Withdrawal", at);
    await announce(
      ctx,
      "withdrawal",
      "Withdrawal received " + iso(at) + " · Existing rights continue.",
    );
    return { ...a.withdrawal };
  }
  check(actor.role === "admin");
  const action = z.enum(actions).parse(v.action);
  switch (action) {
    case "Pause purchases":
      check(!hasPause(a, "Protective pause."));
      pauseSales(a, "Protective pause.");
      break;
    case "Resume purchases":
      check(hasPause(a, "Protective pause."));
      clearPause(a, "Protective pause.");
      break;
    case "Stop promotion":
      a.promotionStop ??= now;
      break;
    case "No-fault notice":
      check(!a.closed && !a.noticeEnds);
      a.noticeEnds = now + 14 * DAY;
      await announce(
        ctx,
        "termination notice",
        "Future participation ends " +
          iso(a.noticeEnds) +
          ". Existing orders and earned payments are preserved.",
      );
      break;
    case "Confirm replacement route":
      check(a.disconnected && a.handoff && !a.handoff.route);
      a.handoff.route = answer.parse(v.replacement);
      await announce(
        ctx,
        "routing handoff",
        "Replacement route agreed. Existing credit and support continue. Original checkout remains closed.",
      );
      break;
    case "Platform closure notice": {
      const ends = Date.parse(z.string().datetime().parse(v.ends));
      check(ends > now && !a.platformNotice);
      a.platformNotice = ends;
      for (const o of (
        await db.query<Order>(
          "select * from pilot_orders where campaign_id=$1 and state='paid'",
          [c.id],
        )
      ).rows) {
        await services.notify(
          db,
          contact(ctx, o).email,
          "platform closing",
          o.id,
          "Platform closure planned for " +
            iso(ends) +
            ". Save your receipt. Contact " +
            (o.data.seller ?? a.profile!).email +
            " for service. Separate subscriptions continue unless canceled. Manage yours at /pilot/buyer/" +
            c.id +
            "?order=" +
            o.id,
        );
      }
      break;
    }
    case "Disconnect seller":
      check(v.reconciled === true);
      await disconnect(ctx, answer.parse(v.route));
      break;
    case "Close before launch":
      check(!a.firstAt);
      await close(ctx, reason);
      break;
    default: {
      a.excludedAt = now;
      a.promotionStop = now;
      if (action === "Product shutdown") {
        check(!a.shutdown);
        a.shutdown = now;
        const orders = (
          await db.query<Order>(
            "select * from pilot_orders where campaign_id=$1 and state='paid' for update",
            [c.id],
          )
        ).rows;
        for (const o of orders) {
          const d = o.data;
          if (d.recurring && !d.cancelAt)
            await stop({ ...ctx, ref: randomUUID() }, o, "shutdown");
          await services.notify(
            db,
            contact(ctx, o).email,
            "shutdown",
            o.id,
            "Service ended. Review unused access and any refund with support.",
          );
          if (d.paidUntil && now < d.paidUntil) {
            const p = (
              await db.query(
                "select * from pilot_payments where order_id=$1 and period=$2 and status='paid'",
                [o.id, d.period],
              )
            ).rows[0];
            const amount = Math.ceil(
              ((p.subtotal + p.tax) * (d.paidUntil - now)) /
                (d.paidUntil - p.occurred_at.getTime()),
            );
            if (amount > 0) {
              const sent = await refund(ctx, o, p, "shutdown", now, amount);
              (a.shutdownReturns ??= []).push({
                order: o.id,
                payment: p.id,
                amount,
                due: now,
                posted: sent ? now : undefined,
              });
            }
          } else if (!d.recurring)
            await services.notify(
              db,
              "support@proovd.co",
              "prepaid review",
              o.id,
              "Review unused one-time service on " + o.id,
            );
        }
      }
      await close(ctx, action);
    }
  }
  await announce(
    ctx,
    "protect",
    action + " · " + iso(now) + " · Request review through support.",
  );
  return {
    action,
    reason,
    at: now,
    handoff: action === "Disconnect seller" ? a.handoff : undefined,
  };
}
