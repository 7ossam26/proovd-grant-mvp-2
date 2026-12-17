import { pauseSales, clearPause, hasPause } from "./kernel.js";
import { rateTask } from "./rates.js";
import { adjust } from "./settlement.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  businessDayDeadline,
  US_FEDERAL_HOLIDAYS,
} from "../launch/business-calendar.js";
import { check, DAY, type Context } from "./kernel.js";
import { field, email, choice, answer, task, type Task } from "./pages.js";
import { contact, saveOrder, type Order } from "./checkout.js";
import { find, stop } from "./billing.js";
import { buyerKey } from "./referrals.js";
import { money } from "./offers.js";
export const iso = (ms: number) => new Date(ms).toISOString();
export function business(
  at: number,
  n: number,
  calendar = US_FEDERAL_HOLIDAYS,
) {
  return businessDayDeadline(new Date(at), n, calendar).dueAt.getTime();
}
declare module "./kernel.js" {
  interface Answers {
    calendar?: typeof US_FEDERAL_HOLIDAYS;
    refundFailure?: boolean;
  }
}
const issues = [
  "Missing access",
  "Major defect",
  "Billing error",
  "Duplicate",
  "Unauthorized",
  "Other",
] as const;
const outcomes = ["Fix", "Refund", "Help"] as const;
const input = z.object({
  issue: z.enum(issues),
  details: answer,
  outcome: z.enum(outcomes),
});
const form = [
  choice("issue", "What went wrong?", [...issues]),
  field("details", "Details (no passwords or card details)", "textarea"),
  choice("outcome", "What would help?", [...outcomes]),
];
type Case = {
  first: number;
  issue?: string;
  request?: number;
  due?: number;
  deadline?: number;
  fix?: number;
  amount?: number;
  owner: string;
  status: string;
  calendar: typeof US_FEDERAL_HOLIDAYS;
  assignedDeadline?: number;
  promised?: number;
  policy?: string;
  history: {
    actor: string;
    at: number;
    message: string;
    private: boolean;
    requestId?: string;
  }[];
};
type Row = { id: string; payment: string; data: Case };
type Payment = {
  id: string;
  period: number;
  subtotal: number;
  tax: number;
  occurred_at: Date;
  order_id: string;
};
export const covered = (payment: number, promise: number, report: number) =>
  report <= Math.max(payment, promise) + 7 * DAY;
async function report(ctx: Context, p: Payment, values: unknown, at = ctx.now) {
  const { db, c, now, services } = ctx;
  const v = input.parse(values);
  check(at <= now && at >= p.occurred_at.getTime());
  const placed = await order(ctx, p.order_id);
  const prior = (
    await db.query<Row>(
      "select * from pilot_cases where payment=$1 and data->'history' @> $2::jsonb",
      [p.id, JSON.stringify([{ actor: ctx.actor.id, requestId: ctx.ref }])],
    )
  ).rows[0];
  if (prior) return { case: prior.id, received: prior.data.first };
  const row = (
    await db.query<Row>(
      "select * from pilot_cases where payment=$1 and coalesce(data->>'issue', split_part(data->'history'->0->>'message',' · ',1))=$2 and data->>'status' in ('Review','Fix','Due') for update",
      [p.id, v.issue],
    )
  ).rows[0];
  const id = row?.id ?? randomUUID();
  const d: Case = row?.data ?? {
    first: at,
    issue: v.issue,
    status: "Review",
    owner: c.seller,
    promised: p.occurred_at.getTime(),
    policy: placed.policy_id,
    calendar: c.data.calendar ?? US_FEDERAL_HOLIDAYS,
    history: [],
  };
  d.first = Math.min(at, d.first);
  if (v.outcome === "Refund") d.request = Math.min(at, d.request ?? at);
  d.history.push({
    actor: ctx.actor.id,
    at,
    requestId: ctx.ref,
    message: v.issue + " · " + v.details + " · " + v.outcome,
    private: false,
  });
  if (
    (d.fix || issues.slice(0, 2).includes(v.issue)) &&
    covered(
      p.occurred_at.getTime(),
      d.promised ?? p.occurred_at.getTime(),
      d.first,
    ) &&
    !d.due
  ) {
    d.fix = business(d.first, 3, d.calendar);
    d.status = "Fix";
  }
  await db.query(
    "insert into pilot_cases(id,payment,data) values($1,$2,$3) on conflict(id) do update set data=$3",
    [id, p.id, d],
  );
  await services.notify(
    db,
    c.seller,
    "issue",
    ctx.ref,
    "Open case " + id + " · " + v.issue,
  );
  await services.notify(
    db,
    "support@proovd.co",
    "issue",
    ctx.ref,
    "Open case " + id,
  );
  const purchase = await order(ctx, p.order_id);
  await services.notify(
    db,
    contact(ctx, purchase).email,
    "issue received",
    ctx.ref,
    "Case " +
      id +
      " · reported " +
      iso(d.first) +
      (d.fix ? " · fix due " + iso(d.fix) : "") +
      ". Contact support@proovd.co to escalate. Your other remedies and legal deadlines are unaffected.",
  );
  await casesDue(ctx);
  return { case: id, received: at };
}
const payments = async (ctx: Context, o: Order) =>
  (
    await ctx.db.query<Payment>(
      "select * from pilot_payments where order_id=$1 and status='paid' order by period desc",
      [o.id],
    )
  ).rows;
export async function deliveryCase(ctx: Context, o: Order) {
  const payment = (await payments(ctx, o)).find((p) => !p.period);
  check(payment);
  const opened = await report(
    { ...ctx, actor: { id: "delivery", role: "worker" }, ref: o.id },
    payment,
    {
      issue: "Missing access",
      details: "Automatic delivery failed.",
      outcome: "Fix",
    },
    payment.occurred_at.getTime(),
  );
  return opened.case;
}
export async function resolvedAccess(ctx: Context, o: Order, actor: string) {
  const row = (
    await ctx.db.query<Row>(
      "select * from pilot_cases where id=$1 for update",
      [o.data.accessCase],
    )
  ).rows[0];
  if (!row) return; // Access-only record from an older local fixture.
  const d = row.data;
  check(
    !d.due && (!d.fix || ctx.now < d.fix),
    "Remedy deadline reached. Review the refund case.",
    409,
  );
  d.status = "Fixed";
  d.history.push({
    actor,
    at: ctx.now,
    message: "Activation confirmed.",
    private: false,
  });
  await ctx.db.query("update pilot_cases set data=$2 where id=$1", [row.id, d]);
}
export async function buyerCase(
  ctx: Context,
  o: Order,
  kind: string,
  values: unknown,
) {
  const p = (await payments(ctx, o)).find((x) => "report-" + x.id === kind);
  check(p && o.state === "paid");
  return report(ctx, p, values);
}
export async function supportReceipt(ctx: Context, o: Order, page: Task) {
  for (const p of await payments(ctx, o)) {
    page.secondary!.push(
      task(
        "report-" + p.id,
        "Get help or request a refund · " +
          iso(p.occurred_at.getTime()).slice(0, 10),
        "Send Request",
        form,
        "You can enforce seller and Proovd promises. Contact support@proovd.co, your bank or a consumer agency. Mandatory rights and stronger promises still apply.",
      ),
    );
    for (const row of (
      await ctx.db.query<Row>("select * from pilot_cases where payment=$1", [
        p.id,
      ])
    ).rows) {
      const d = row.data,
        next = ["Review", "Fix", "Due"].includes(d.status)
          ? (d.deadline ?? d.fix ?? d.assignedDeadline)
          : undefined;
      page.details!.push(
        "Case " +
          row.id +
          " · " +
          d.status +
          " · " +
          (d.owner === ctx.c.seller ? "Seller" : "Proovd support") +
          " · First report " +
          iso(d.first) +
          (next ? " · Due " + iso(next) : ""),
        ...d.history.filter((x) => !x.private).map((x) => x.message),
      );
    }
  }
}
async function order(ctx: Context, id: string) {
  const o = (
    await ctx.db.query<Order>(
      "select * from pilot_orders where id=$1 and campaign_id=$2 and state='paid' for update",
      [id, ctx.c.id],
    )
  ).rows[0];
  check(o, "Order unavailable.", 404);
  return o;
}
export async function refund(
  ctx: Context,
  o: Order,
  p: Payment,
  cause: string,
  requested: number,
  amount?: number,
) {
  const { db, c, services, now } = ctx;
  check(
    c.synthetic &&
      services.synthetic &&
      p.order_id === o.id &&
      o.campaign_id === c.id,
  );
  const total = p.subtotal + p.tax;
  const prior = (
    await db.query("select * from pilot_refunds where payment=$1", [p.id])
  ).rows;
  const remaining = total - prior.reduce((sum, r) => sum + r.amount, 0);
  if (!remaining || prior.some((x) => x.cause === cause)) return true;
  const value = Math.min(remaining, amount ?? remaining);
  if (c.data.refundFailure) {
    pauseSales(c.data, "Refund needs attention.");
    await services.notify(
      db,
      "support@proovd.co",
      "escalation",
      p.id,
      "Original method failed. Review order " + o.id,
    );
    for (const recipient of [contact(ctx, o).email, c.seller])
      await services.notify(
        db,
        recipient,
        "refund delayed",
        p.id + "-" + cause,
        "The refund to the original payment method needs attention. Support is following up on order " +
          o.id +
          ". Keep your receipt. You do not need to submit another request.",
      );
    return false;
  }
  const id = randomUUID();
  await db.query(
    "insert into pilot_refunds(id,payment,cause,requested,amount,started,posted,provider) values($1,$2,$3,$4,$5,$6,$6,$7)",
    [id, p.id, cause, requested, value, now, "local_refund_" + id],
  );
  await adjust(ctx, p.id);
  if (o.data.period === p.period && value === remaining && cause !== "late") {
    if (o.data.recurring && !o.data.cancelAt)
      await stop({ ...ctx, ref: id }, o, "refund");
    o.data.delivery = "revoked";
    if (o.data.accessCase)
      await db.query(
        "update pilot_access_cases set resolved_at=$2,actor=$3 where order_id=$1 and resolved_at is null",
        [o.id, new Date(now), "refund"],
      );
    await saveOrder(ctx, o);
  }
  await services.notify(
    db,
    contact(ctx, o).email,
    "refund",
    id,
    money(value) +
      " returned to the original payment method. Bank posting times vary. Order " +
      o.id,
  );
  return true;
}
export async function casesDue(ctx: Context) {
  const { db, c, now } = ctx;
  const list = (
    await db.query<Row>(
      "select k.* from pilot_cases k join pilot_payments p on k.payment=p.id join pilot_orders o on o.id=p.order_id where o.campaign_id=$1 and k.data->>'status' in ('Review','Fix','Due') for update of k",
      [c.id],
    )
  ).rows;
  for (const { id, data: d, payment } of list) {
    if (d.fix && now >= d.fix && !d.due) {
      d.due = d.fix;
      d.deadline = business(d.fix, 1, d.calendar);
      d.status = "Due";
    }
    if (
      (d.deadline && now >= d.deadline) ||
      (d.assignedDeadline && now >= d.assignedDeadline)
    )
      for (const recipient of new Set(
        ["support@proovd.co", c.seller, c.data.reviewer].filter(
          (r): r is string => !!r,
        ),
      ))
        await ctx.services.notify(
          db,
          recipient,
          "overdue",
          id,
          "Check case " + id,
        );
    if (!d.due) continue;
    const p = (
      await db.query<Payment>("select * from pilot_payments where id=$1", [
        payment,
      ])
    ).rows[0];
    if (
      await refund(
        ctx,
        await order(ctx, p.order_id),
        p,
        id,
        d.request ?? d.due,
        d.amount,
      )
    )
      d.status = "Refund sent";
    await db.query("update pilot_cases set data=$2 where id=$1", [id, d]);
  }
  const late = (
    await db.query<Order>(
      "select * from pilot_orders where campaign_id=$1 and jsonb_array_length(data->'latePeriods')>0",
      [c.id],
    )
  ).rows;
  for (const o of late)
    for (const p of await payments(ctx, o))
      if (o.data.latePeriods!.includes(p.period))
        await refund(ctx, o, p, "late", o.data.cancelAt!);
  // Release only this automatic pause, after the due cases and late charges have reconciled.
  if (
    !c.data.refundFailure &&
    hasPause(c.data, "Refund needs attention.") &&
    !list.some((row) => row.data.status === "Due")
  )
    clearPause(c.data, "Refund needs attention.");
  if (
    hasPause(c.data, "Delivery failed.") &&
    !(
      await db.query(
        "select 1 from pilot_access_cases k join pilot_orders o on o.id=k.order_id where o.campaign_id=$1 and k.resolved_at is null",
        [c.id],
      )
    ).rowCount &&
    !c.data.local?.deliveryFails
  )
    clearPause(c.data, "Delivery failed.");
}
const actions = [
  "Assign",
  "Apply stronger terms",
  "Private note",
  "Buyer reply",
  "Fixed",
  "Immediate refund",
  "Approve refund",
  "Close",
] as const;
export async function supportTasks(ctx: Context) {
  const { c, db, actor } = ctx;
  const admin = actor.role === "admin" && actor.id === c.data.reviewer;
  const tasks: Task[] = [];
  if ((!admin && actor.role !== "founder") || !c.data.firstAt) return tasks;
  if (admin) {
    tasks.push(
      task(
        "calendar",
        "Seller business calendar",
        "Save Calendar",
        [
          field(
            "timezone",
            "US time zone",
            "text",
            c.data.calendar?.timezone ?? US_FEDERAL_HOLIDAYS.timezone,
          ),
          field(
            "holidays",
            "Additional local public holidays, YYYY-MM-DD per line",
            "textarea",
            "",
            true,
          ),
          field("source", "Reviewed calendar reference"),
        ],
        "Existing cases keep their original deadlines.",
      ),
    );
    tasks.push(
      task("search", "Find an order", "Search", [
        field("lookup", "Receipt number or verified email"),
      ]),
    );
    const list = (
      await db.query<Order>(
        "select o.* from pilot_orders o join pilot_search s on s.campaign=o.campaign_id and s.actor=$2 and s.lookup in(o.id::text,o.buyer_key) where o.campaign_id=$1 and state='paid'",
        [c.id, actor.id],
      )
    ).rows;
    for (const o of list) {
      const p = await payments(ctx, o);
      const log = task(
        "resend-" + o.id,
        "Receipt " + o.id,
        "Resend Secure Link",
      );
      log.details = [
        o.data.delivery ?? "Pending",
        o.data.cancelAt
          ? "Canceled " + iso(o.data.cancelAt)
          : (o.data.recurring ?? "One time"),
        ...p.map(
          (x) =>
            x.id +
            " · " +
            money(x.subtotal + x.tax) +
            " · " +
            x.occurred_at.toISOString(),
        ),
      ];
      const attempts = (
        await db.query(
          "select retries,resolved_at from pilot_access_cases where order_id=$1",
          [o.id],
        )
      ).rows[0];
      if (attempts) log.details.push("Access retries " + attempts.retries);
      for (const row of (
        await db.query(
          "select r.payment,r.amount,r.posted from pilot_refunds r join pilot_payments p on r.payment=p.id where p.order_id=$1",
          [o.id],
        )
      ).rows)
        log.details.push(
          "Refund " +
            row.payment +
            " · " +
            money(row.amount) +
            (row.posted ? " · " + iso(Number(row.posted)) : " · pending"),
        );
      tasks.push(
        log,
        ...rateTask(ctx, o),
        ...(o.data.recurring && o.data.next && !o.data.cancelAt
          ? [
              task(
                "regional-" + o.id,
                "Renewal notice · " + o.data.state,
                "Schedule Notice",
                [
                  field(
                    "region",
                    "Verified order jurisdiction",
                    "text",
                    o.data.state,
                  ),
                  field("authority", "Reviewed local requirement reference"),
                  field("text", "Approved reminder text", "textarea"),
                  field("at", "Send at UTC"),
                  {
                    ...field(
                      "reviewed",
                      "I checked the timing and wording for this order.",
                      "checkbox",
                    ),
                  },
                ],
                "Applies to the renewal on " + iso(o.data.next) + ".",
              ),
            ]
          : []),
        task("mail-" + o.id, "Record an email for " + o.id, "Record", [
          choice("channel", "Mailbox", ["Founder", "Proovd"]),
          field("received", "First receipt in UTC"),
          choice(
            "type",
            "Request",
            o.data.recurring ? ["Stop", "Issue"] : ["Issue"],
          ),
          ...[
            choice(
              "payment",
              "Payment",
              p.map((x) => x.id),
            ),
            ...form,
          ].map((x) => ({ ...x, when: ["type", "Issue"] as [string, string] })),
        ]),
      );
    }
  }
  const cases = (
    await db.query<Row>(
      "select k.* from pilot_cases k join pilot_payments p on k.payment=p.id join pilot_orders o on o.id=p.order_id where o.campaign_id=$1",
      [c.id],
    )
  ).rows;
  for (const { id, data: d, payment } of cases) {
    const entry = task("case-" + id, "Case " + id + " · " + d.status, "Save", [
      choice(
        "action",
        "Next action",
        actions.filter(
          (a) =>
            admin ||
            !["Assign", "Apply stronger terms", "Private note"].includes(a),
        ),
      ),
      field("message", "Reason, assignee or reply to buyer", "textarea"),
      ...(admin
        ? [
            {
              ...field("by", "Next review deadline in UTC", "text", "", true),
              when: ["action", "Assign"] as [string, string],
            },
            {
              ...field("promised", "Promised delivery in UTC"),
              when: ["action", "Apply stronger terms"] as [string, string],
            },
            {
              ...field("due", "Earlier or extended-coverage remedy due in UTC"),
              when: ["action", "Apply stronger terms"] as [string, string],
            },
          ]
        : []),
      field(
        "amount",
        "Optional partial refund in cents",
        "number",
        undefined,
        true,
      ),
    ]);
    entry.details = [
      payment,
      d.owner,
      "Reported " + iso(d.first),
      ...d.history
        .filter((x) => admin || !x.private)
        .map(
          (x) =>
            (x.private ? "Private · " : "") + iso(x.at) + " · " + x.message,
        ),
    ];
    const deadline = d.deadline ?? d.fix ?? d.assignedDeadline;
    if (deadline)
      entry.details.push(
        (ctx.now >= deadline && ["Review", "Fix", "Due"].includes(d.status)
          ? "Overdue · "
          : "Due ") + iso(deadline),
      );
    if (d.policy) {
      const saved = (
        await db.query(
          "select body from pilot_snapshots where campaign_id=$1 and id=$2",
          [c.id, d.policy],
        )
      ).rows[0]?.body;
      if (saved?.policy)
        entry.details.push(
          "Terms at payment · " + saved.policy.text,
          saved.policy.refundText ??
            saved.refund ??
            saved.policy.section ??
            "Proovd minimum",
        );
    }
    tasks.push(entry);
  }
  return tasks;
}
export async function supportAction(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { db, c, actor, now, services } = ctx;
  check(
    (actor.role === "admin" && actor.id === c.data.reviewer) ||
      (actor.role === "founder" &&
        actor.id === c.seller &&
        kind.startsWith("case-")),
  );
  if (kind === "calendar") {
    const timezone = z
      .enum([
        "America/New_York",
        "America/Chicago",
        "America/Denver",
        "America/Phoenix",
        "America/Los_Angeles",
        "America/Anchorage",
        "Pacific/Honolulu",
      ])
      .parse(v.timezone);
    const source = answer.parse(v.source);
    const dates = z
      .string()
      .max(8000)
      .parse(v.holidays ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => z.string().date().parse(s));
    c.data.calendar = {
      ...US_FEDERAL_HOLIDAYS,
      version: ctx.ref,
      timezone,
      holidays: [
        ...US_FEDERAL_HOLIDAYS.holidays,
        ...dates.map((date) => ({ date, name: "Local public holiday" })),
      ],
    };
    return { source, calendar: c.data.calendar };
  }
  if (kind === "search") {
    const key = z.string().uuid().safeParse(v.lookup);
    const lookup = key.success
      ? key.data
      : buyerKey(ctx, email.parse(v.lookup));
    await db.query(
      "insert into pilot_search values($1,$2,$3) on conflict(campaign,actor) do update set lookup=$3",
      [c.id, actor.id, lookup],
    );
    return { lookup };
  }
  if (!kind.startsWith("case-")) {
    const o = await order(ctx, kind.split("-").slice(1).join("-"));
    if (kind.startsWith("regional-")) {
      const data = z
        .object({
          region: answer,
          authority: z.string().regex(/^[a-zA-Z0-9_-]{3,100}$/),
          text: answer,
          at: z.string().datetime(),
          reviewed: z.literal(true),
        })
        .strict()
        .parse(v);
      const at = Date.parse(data.at);
      check(
        actor.role === "admin" &&
          c.data.reviewer === actor.id &&
          o.state === "paid" &&
          o.data.recurring &&
          o.data.next &&
          !o.data.cancelAt &&
          o.data.state === data.region &&
          at >= now &&
          at < o.data.next &&
          !o.data.regionalNotices?.some(
            (n) => n.authority === data.authority && n.renewal === o.data.next,
          ),
        "Check the jurisdiction, renewal date and prior notices.",
      );
      (o.data.regionalNotices ??= []).push({
        id: ctx.ref,
        region: data.region,
        authority: data.authority,
        text: data.text,
        at,
        renewal: o.data.next,
      });
      await saveOrder(ctx, o);
      return {
        order: o.id,
        region: data.region,
        at,
        authority: data.authority,
      };
    }
    if (kind.startsWith("resend-")) return find(ctx, contact(ctx, o).email);
    const at = Date.parse(z.string().datetime().parse(v.received)),
      channel = z.enum(["Founder", "Proovd"]).parse(v.channel);
    if (v.type === "Stop") {
      await stop(ctx, o, channel, at);
      await casesDue(ctx);
      return { at, channel };
    }
    const p = (await payments(ctx, o)).find((x) => x.id === v.payment);
    check(p);
    return { ...(await report(ctx, p, v, at)), channel };
  }
  await casesDue(ctx);
  const id = kind.slice(5);
  const r = (
    await db.query<Row>("select * from pilot_cases where id=$1 for update", [
      id,
    ])
  ).rows[0];
  const d = r.data,
    action = z.enum(actions).parse(v.action),
    message = answer.parse(v.message);
  check(
    actor.role === "admin" ||
      !["Assign", "Apply stronger terms", "Private note"].includes(action),
  );
  const p = (
    await db.query<Payment>("select * from pilot_payments where id=$1", [
      r.payment,
    ])
  ).rows[0];
  const o = await order(ctx, p.order_id);
  if (action === "Buyer reply")
    await services.notify(db, contact(ctx, o).email, "reply", ctx.ref, message);
  else if (action === "Assign") {
    d.owner = message;
    if (v.by) {
      const by = Date.parse(z.string().datetime().parse(v.by));
      check(
        by > now && by <= (d.deadline ?? d.fix ?? Infinity),
        "Keep the earlier remedy deadline.",
      );
      d.assignedDeadline = by;
    }
  } else if (action === "Apply stronger terms") {
    check(!d.due && ["Review", "Fix"].includes(d.status));
    const promised = Date.parse(z.string().datetime().parse(v.promised)),
      due = Date.parse(z.string().datetime().parse(v.due));
    check(
      promised >= p.occurred_at.getTime() &&
        due >= d.first &&
        due <= (d.fix ?? business(d.first, 3, d.calendar)),
      "Retain the earliest remedy date.",
    );
    d.promised = promised;
    d.fix = due;
    d.status = "Fix";
    await services.notify(
      db,
      contact(ctx, o).email,
      "remedy",
      ctx.ref,
      "Case " + id + " · Remedy due " + iso(due),
    );
  } else if (action !== "Private note") {
    check(!d.due && !["Fixed", "Close"].includes(d.status));
    if (action.includes("refund")) {
      d.due = now;
      d.deadline = business(
        now,
        action === "Immediate refund" ? 1 : 3,
        d.calendar,
      );
      d.status = "Due";
      if (v.amount && action !== "Immediate refund" && !d.fix)
        d.amount = z.coerce
          .number()
          .int()
          .positive()
          .max(p.subtotal + p.tax)
          .parse(v.amount);
    } else {
      check(!d.fix || (action === "Fixed" && o.data.delivery !== "manual"));
      d.status = action;
    }
  }
  d.history.push({
    actor: actor.id,
    at: now,
    private: action !== "Buyer reply",
    message: action + " · " + message,
  });
  await db.query("update pilot_cases set data=$2 where id=$1", [id, d]);
  await casesDue(ctx);
  return { action, id };
}
