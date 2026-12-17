import { z } from "zod";
import { check, type Context } from "./kernel.js";
import { agree, answer, choice, field, task, type Task } from "./pages.js";
import { money } from "./offers.js";
import { iso } from "./cases.js";
import { allocation, adjust } from "./settlement.js";
import { settlementsDue, type Balance } from "./commissions.js";

const causes = [
  "Bank dispute",
  "Fraud",
  "Controlled or sham order",
  "Invalid referral",
  "Duplicate",
  "Calculation error",
] as const;
type Finding = {
  id: string;
  payment: string;
  creator?: string;
  kind: string;
  reference: string;
  amount: number;
  status: "Review" | "Confirmed" | "Overturned" | "Dismissed";
  credit: number;
  appliedToBalance?: number;
  reduction: number;
  pending: number;
  history: { actor: string; time: number; action: string; evidence: string }[];
};
declare module "./kernel.js" {
  interface Answers {
    findings?: Finding[];
  }
}

export function correctionTasks(ctx: Context) {
  const { actor, c } = ctx,
    staff = actor.role === "admin";
  const tasks: Task[] = [];
  if (!c.data.firstAt) return tasks;
  if (staff)
    tasks.push(
      task("investigate", "Review a payment", "Open Review", [
        field("payment", "Payment ID"),
        choice("kind", "Issue", [...causes]),
        field("reference", "Unique case reference"),
        field("amount", "Affected amount including tax, in cents", "number"),
        field("evidence", "Restricted evidence reference"),
      ]),
    );
  for (const f of c.data.findings ?? []) {
    if (actor.role === "creator" && actor.id !== f.creator) continue;
    const open = f.status === "Review" || f.status === "Confirmed";
    const item = task(
      "finding-" + f.id,
      f.kind + " · " + f.status,
      open ? (staff ? "Record Decision" : "Object") : undefined,
      !open
        ? []
        : [
            ...(staff
              ? [
                  choice(
                    "result",
                    "Finding",
                    f.status === "Review"
                      ? ["Confirm", "Dismiss"]
                      : ["Overturn"],
                  ),
                  agree(
                    "checked",
                    "I verified the amount, evidence, mandatory protections, earlier recoveries and any overlap with refunds.",
                  ),
                ]
              : []),
            field(
              "evidence",
              staff ? "Restricted decision reference" : "Reason for objection",
              "textarea",
            ),
          ],
    );
    item.details = [
      "Payment " + f.payment + " · " + money(f.amount),
      ...(actor.role !== "creator" ? ["Fee credit " + money(f.credit)] : []),
      ...(actor.role !== "creator" && f.appliedToBalance
        ? ["Invoice reduction " + money(f.appliedToBalance)]
        : []),
      "Commission correction " + money(f.reduction),
      ...(f.pending
        ? [
            "Paid amount under review " +
              money(f.pending) +
              ". No debit or offset.",
          ]
        : []),
      ...f.history.map(
        (h) =>
          iso(h.time) + " · " + h.action + (staff ? " · " + h.evidence : ""),
      ),
    ];
    tasks.push(item);
  }
  return tasks;
}
// Refunds take precedence. Cap all corrections against what remains after
// refunds and previous findings, including if a refund posts later.
export async function recalculate(
  ctx: Context,
  payment: string,
  balance?: Balance,
  budget = Number.MAX_SAFE_INTEGER,
) {
  const findings = (ctx.c.data.findings ?? []).filter(
    (f) => f.payment === payment,
  );
  if (!findings.length) return 0;
  let offset = 0;
  const p = (
    await ctx.db.query(
      "select p.* from pilot_payments p join pilot_orders o on o.id=p.order_id where p.id=$1 and p.status='paid' and o.campaign_id=$2",
      [payment, ctx.c.id],
    )
  ).rows[0];
  check(p);
  let prior = Number(
    (
      await ctx.db.query(
        "select coalesce(sum(amount),0) as total from pilot_refunds where payment=$1 and posted is not null",
        [payment],
      )
    ).rows[0].total,
  );
  for (const f of findings) {
    const applied = f.appliedToBalance ?? 0;
    f.credit = f.reduction = f.pending = f.appliedToBalance = 0;
    const affected = Math.min(f.amount, p.subtotal + p.tax - prior);
    if (f.status !== "Confirmed" || affected <= 0) continue;
    // Genuine sale, invalid credit. Keep the ordinary direct fee on the
    // unrefunded portion. A sham purchase is a separate, full reversal.
    const invalid = f.kind === "Invalid referral";
    const part = allocation(
      p.subtotal + p.tax,
      p.fee,
      p.commission,
      prior,
      affected,
      false,
    );
    if (invalid) {
      const direct = Math.floor((p.subtotal * 8 + 50) / 100);
      part.credit -= allocation(
        p.subtotal + p.tax,
        direct,
        0,
        prior,
        affected,
        false,
      ).credit;
      part.credit = Math.max(0, part.credit);
    }
    prior += affected;
    // A paid recovery needs its own evidence and authority. Never debit on a finding.
    if (balance?.sent) f.pending = part.reduction;
    else f.reduction = part.reduction;
    f.credit = Math.min(budget, Math.max(0, part.credit - applied));
    budget -= f.credit;
    f.appliedToBalance = part.credit - f.credit;
    offset += f.appliedToBalance;
    if (balance) balance.deduct = (balance.deduct ?? 0) + f.reduction;
  }
  return offset;
}
export async function correctionAction(
  ctx: Context,
  key: string,
  v: Record<string, unknown>,
) {
  const { c, db, actor, now, ref, services } = ctx;
  const findings = (c.data.findings ??= []);
  const evidence = answer.parse(v.evidence);
  let action: string;
  let f: Finding;
  if (key === "investigate") {
    check(actor.role === "admin" && actor.id === c.data.reviewer);
    const payment = z.string().uuid().parse(v.payment),
      reference = answer.parse(v.reference);
    check(
      !findings.some((x) => x.reference === reference),
      "Case already recorded.",
      409,
    );
    const p = (
      await db.query(
        "select p.* from pilot_payments p join pilot_orders o on o.id=p.order_id where p.id=$1 and o.campaign_id=$2 and p.status='paid' for update",
        [payment, c.id],
      )
    ).rows[0];
    check(p, "Payment unavailable.", 404);
    const amount = z.coerce
      .number()
      .int()
      .positive()
      .max(p.subtotal + p.tax)
      .parse(v.amount);
    if (
      v.kind === "Invalid referral" ||
      v.kind === "Controlled or sham order"
    ) {
      check(
        amount === p.subtotal + p.tax &&
          p.period === 0 &&
          (v.kind !== "Invalid referral" || !!p.creator) &&
          !findings.some(
            (x) =>
              x.payment === payment &&
              ["Review", "Confirmed"].includes(x.status),
          ),
        "Review the whole original sale once. Keep unrelated purchases separate.",
      );
    }
    f = {
      id: ref,
      payment,
      reference,
      amount,
      kind: z.enum(causes).parse(v.kind),
      creator: p.creator ?? undefined,
      status: "Review",
      credit: 0,
      reduction: 0,
      pending: 0,
      history: [],
    };
    findings.push(f);
    action = "Review opened";
  } else {
    const record = findings.find((x) => "finding-" + x.id === key);
    check(record && ["Confirmed", "Review"].includes(record.status));
    f = record;
    if (actor.role === "admin") {
      check(v.checked === true && actor.id === c.data.reviewer);
      if (f.status === "Confirmed") {
        check(v.result === "Overturn");
        f.status = "Overturned";
      } else {
        check(v.result === "Dismiss" || v.result === "Confirm");
        f.status = v.result === "Confirm" ? "Confirmed" : "Dismissed";
      }
      action = f.status;
    } else {
      check(actor.role === "founder" || actor.id === f.creator);
      action = "Objection received";
    }
  }
  f.history.push({ action, actor: actor.id, time: now, evidence });
  if (
    ["Invalid referral", "Controlled or sham order"].includes(f.kind) &&
    f.creator
  ) {
    const balance = (
      await db.query(
        "select data from pilot_commissions where id=$1 and campaign=$2 for update",
        [f.payment, c.id],
      )
    ).rows[0]?.data as Balance | undefined;
    if (balance && !balance.sent) {
      if (f.status === "Review" && !balance.reason && !balance.released) {
        balance.reason = "Attribution review";
        balance.held = now;
      } else if (
        f.status !== "Review" &&
        balance.reason === "Attribution review"
      ) {
        delete balance.reason;
        balance.released = now;
      }
      await db.query("update pilot_commissions set data=$2 where id=$1", [
        f.payment,
        balance,
      ]);
    }
  }
  await adjust(ctx, f.payment);
  await settlementsDue(ctx);
  for (const to of [c.seller, f.creator, "support@proovd.co"])
    if (to)
      await services.notify(
        db,
        to,
        "payment review",
        ref,
        f.kind +
          " · " +
          action +
          " · " +
          f.payment +
          " · affected " +
          money(f.amount) +
          (to === c.seller ? " · fee credit " + money(f.credit) : "") +
          " · commission correction " +
          money(f.reduction) +
          " · paid amount under review " +
          money(f.pending) +
          ". No automatic debit. Object through Management or contact support@proovd.co.",
      );
}
