import { hasPause, clearPause, pauseSales } from "./kernel.js";
import { retestCollection } from "./matrix.js";
import { recalculate } from "./corrections.js";
import { z } from "zod";
import { check, DAY, type Context, availability } from "./kernel.js";
import {
  agree,
  answer,
  choice,
  field,
  email,
  task,
  type Task,
} from "./pages.js";
import { money } from "./offers.js";
import {
  buyerKey,
  firstEligible,
  recordFirst,
  attribution,
} from "./referrals.js";
import { bonusAt } from "./rights.js";
import { split } from "./checkout.js";
import { iso } from "./cases.js";
import { settlementsDue, type Balance } from "./commissions.js";
export function protectedAt(d: Partial<Balance>, at: number) {
  return (
    d.available !== undefined &&
    (d.available <= at ||
      (d.sent !== undefined &&
        d.sent < at &&
        d.irreversible !== undefined &&
        d.irreversible <= at))
  );
}
export function allocation(
  total: number,
  fee: number,
  commission: number,
  prior: number,
  amount: number,
  protectedPay: boolean,
) {
  check(total > 0 && amount > 0 && prior >= 0 && prior + amount <= total);
  const part = (n: number) =>
    Math.round((n * (prior + amount)) / total) -
    Math.round((n * prior) / total);
  const reduction = protectedPay ? 0 : part(commission);
  return { credit: part(fee - commission) + reduction, reduction };
}
export async function adjust(ctx: Context, payment: string) {
  const { db, c } = ctx;
  const p = (
    await db.query(
      "select p.* from pilot_payments p join pilot_orders o on o.id=p.order_id where o.campaign_id=$1 and p.id=$2 for update",
      [c.id, payment],
    )
  ).rows[0];
  check(p);
  const d: Balance | undefined = (
    await db.query(
      "select data from pilot_commissions where id=$1 for update",
      [payment],
    )
  ).rows[0]?.data;
  const rows = (
    await db.query(
      "select r.*,v.data->>'appliedToBalance' as applied from pilot_refunds r left join pilot_adjustments v on v.id=r.id where r.payment=$1 and r.posted is not null order by r.started,r.id",
      [payment],
    )
  ).rows;
  const bill = (
    await db.query(
      "select * from pilot_invoices where campaign=$1 and reference=$2 for update",
      [c.id, p.provider_id],
    )
  ).rows[0];
  let prior = 0,
    totalCredit = 0,
    deduct = 0;
  for (const r of rows) {
    const when = Number(r.requested),
      keep = protectedAt(d ?? {}, when);
    if (r.applied == null && d?.sent && !d.available && !d.irreversible) {
      d.log.push("Reversible transfer stopped · " + iso(ctx.now));
      d.retries = (d.retries ?? 0) + 1;
      delete d.sent;
      delete d.reference;
    }
    if (d?.irreversible && !d.available && !d.failed) {
      prior += r.amount;
      continue;
    }
    const { credit: entitlement, reduction } = allocation(
      p.subtotal + p.tax,
      p.fee,
      p.commission,
      prior,
      r.amount,
      keep,
    );
    // Paying an outstanding invoice must never turn a prior offset into another cash credit.
    const credit = Math.min(
      Math.max(0, entitlement - Number(r.applied ?? 0)),
      Math.max(0, (bill?.data.paid ?? p.fee) - totalCredit),
    );
    totalCredit += credit;
    await db.query(
      "insert into pilot_adjustments values($1,$2,$3,$4,$5,$6) on conflict(id) do update set protected=$3,credit=$4,reduction=$5,data=$6",
      [
        r.id,
        payment,
        keep,
        credit,
        reduction,
        {
          request: when,
          returned: r.amount,
          collector: p.evidence.collector,
          taxReturned:
            Math.round((p.tax * (prior + r.amount)) / (p.subtotal + p.tax)) -
            Math.round((p.tax * prior) / (p.subtotal + p.tax)),
          entitlement,
          appliedToBalance: entitlement - credit,
          sent: d?.sent,
          irreversible: d?.irreversible,
          available: d?.available,
        },
      ],
    );
    prior += r.amount;
    deduct += reduction;
  }
  if (d) d.deduct = deduct;
  const findingOffset = await recalculate(
    ctx,
    payment,
    d,
    Math.max(0, (bill?.data.paid ?? p.fee) - totalCredit),
  );
  if (bill) {
    const x = bill.data;
    const offset =
      findingOffset +
      Number(
        (
          await db.query(
            "select coalesce(sum((data->>'appliedToBalance')::integer),0) as total from pilot_adjustments where payment=$1",
            [payment],
          )
        ).rows[0].total,
      );
    x.amount = Math.max(0, x.due - x.paid - (x.waived ?? 0) - offset);
    x.applied = offset;
    if (x.resolved) x.resolved = Math.min(x.resolved, x.amount);
    if (x.disputed) x.disputed = Math.min(x.disputed, x.amount);
    await db.query("update pilot_invoices set data=$2 where id=$1", [
      bill.id,
      x,
    ]);
  }
  if (d) {
    await db.query("update pilot_commissions set data=$2 where id=$1", [
      payment,
      d,
    ]);
  }
}
export const debt = (owed: number, paid: number, recoveries = 0, fault = 0) =>
  Math.max(0, owed - paid - recoveries - fault);
export async function invoice(
  ctx: Context,
  reference: string,
  due: number,
  paid: number,
  proof: string,
  at = ctx.now,
) {
  const { c, ref, now, db, services } = ctx;
  const amount = debt(due, paid);
  if (!amount) return;
  const data = {
    due,
    paid,
    proof,
    at,
    amount,
    issued: now,
    deadline: now + 14 * DAY,
    log: [],
  };
  const insert = await db.query(
    "insert into pilot_invoices values($1,$2,$3,$4) on conflict do nothing",
    [ref, c.id, reference, data],
  );
  if (insert.rowCount)
    await services.notify(
      db,
      c.seller,
      "invoice",
      ref,
      reference +
        " · " +
        money(amount) +
        " by " +
        iso(data.deadline) +
        " · " +
        proof,
    );
}
export async function settlementTasks(ctx: Context) {
  const { c, db, actor } = ctx,
    admin = actor.role === "admin";
  const tasks: Task[] = [];
  if (!c.data.firstAt || (!admin && actor.role !== "founder")) return tasks;
  if (admin)
    tasks.push(
      task("bypass", "Verify an outside sale", "Record Sale", [
        field("reference", "Payment reference"),
        field("email", "Verified purchase email", "email"),
        field("time", "Payment time in UTC"),
        field("subtotal", "Subtotal in cents", "number"),
        field("code", "Verified code", "text", "", true),
        field("proof", "Payment, coverage and attribution evidence"),
        agree(
          "verified",
          "I verified the purchase, coverage and referral records.",
        ),
      ]),
    );
  if (admin && actor.id === c.data.reviewer)
    tasks.push(
      task(
        "documentLoss",
        "Review a covered loss",
        "Record Loss",
        [
          field("payment", "Original payment ID"),
          choice("kind", "Documented cost", [
            "Chargeback",
            "Processor cost",
            "Connected account deficit",
            "Unrecoverable paid commission",
          ]),
          field("evidence", "Restricted cost reference"),
          field("covered", "Actually paid by Proovd in cents", "number"),
          field("recovered", "Prior recoveries in cents", "number", "0"),
          field("fault", "Proovd’s share in cents", "number", "0"),
          agree(
            "verified",
            "I verified the Founder’s responsibility, our costs, recovery efforts and the absence of duplicate billing.",
          ),
        ],
        "Exclude ordinary protected commissions and amounts already returned.",
      ),
    );
  const corrections = (
    await db.query(
      "select a.* from pilot_adjustments a join pilot_payments p on p.id=a.payment join pilot_orders o on o.id=p.order_id where o.campaign_id=$1",
      [c.id],
    )
  ).rows;
  for (const a of corrections)
    tasks.push({
      ...task(
        "adjustment-" + a.id,
        "Refund " + money(a.data.returned) + " · Credit " + money(a.credit),
      ),
      details: [
        a.payment,
        "Requested " + iso(a.data.request),
        ...(a.data.taxReturned
          ? [
              "Tax returned " +
                money(a.data.taxReturned) +
                " · " +
                a.data.collector,
            ]
          : []),
        ...(a.data.appliedToBalance
          ? ["Unpaid balance reduced by " + money(a.data.appliedToBalance)]
          : []),
        a.protected
          ? "Protected commission"
          : "Commission reduced by " + money(a.reduction),
      ],
    });
  const bills = (
    await db.query("select * from pilot_invoices where campaign=$1", [c.id])
  ).rows;
  for (const { id, reference, data: d } of bills) {
    const item = task(
      "bill-" + id,
      "Invoice " + reference + " · " + money(d.amount),
      admin ? "Record Finding" : "Dispute",
      [
        ...(admin
          ? [
              choice("action", "Action", [
                "Resolve",
                "Record payment",
                "Notice",
                "Retest",
                "Pause after notice",
                "Record recovery",
                "Itemize offset",
                "Apply offset",
              ]),
              {
                ...field(
                  "authorized",
                  "I verified an opportunity to correct the overdue amount.",
                  "checkbox",
                ),
                when: ["action", "Pause after notice"] as [string, string],
              },
              {
                ...choice("source", "Balance source", [
                  "Proovd obligation to this Founder",
                ]),
                when: ["action", "Itemize offset"] as [string, string],
              },
              {
                ...field(
                  "authorizedOffset",
                  "I verified payee ownership and lawful offset. No buyer funds, refunds, taxes, commissions or protected balances.",
                  "checkbox",
                ),
                when: ["action", "Itemize offset"] as [string, string],
              },
            ]
          : []),
        field("amount", "Cents", "number"),
        field("proof", "Evidence"),
      ],
    );
    item.details = [
      d.proof,
      "Original " +
        money(d.due) +
        " · Paid " +
        money(d.paid) +
        " · Disputed " +
        money(d.disputed ?? 0),
      "Undisputed " +
        money(d.amount - (d.disputed ?? 0) - (d.resolved ?? 0)) +
        " due " +
        iso(d.deadline),
      ...(d.resolved
        ? ["Determined " + money(d.resolved) + " due " + iso(d.resolvedBy)]
        : []),
      ...d.log,
    ];
    tasks.push(item);
  }
  return tasks;
}
export async function settleAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { db, c, now, ref, actor } = ctx;
  if (k === "documentLoss") {
    check(
      actor.role === "admin" &&
        actor.id === c.data.reviewer &&
        v.verified === true,
    );
    const payment = z.string().uuid().parse(v.payment);
    const p = (
      await db.query(
        "select p.*,b.data as balance from pilot_payments p join pilot_orders o on o.id=p.order_id left join pilot_commissions b on b.id=p.id where p.id=$1 and o.campaign_id=$2 and p.status='paid' for update of p",
        [payment, c.id],
      )
    ).rows[0];
    check(p && p.account_ref && p.evidence.mode === "synthetic");
    const kind = z
      .enum([
        "Chargeback",
        "Processor cost",
        "Connected account deficit",
        "Unrecoverable paid commission",
      ])
      .parse(v.kind);
    const cents = z.coerce.number().int().nonnegative().max(999999999);
    const recovered = cents.parse(v.recovered),
      fault = cents.parse(v.fault),
      covered = cents.parse(v.covered);
    const finding = c.data.findings?.find(
      (f) =>
        f.payment === payment &&
        f.status === "Confirmed" &&
        f.kind === "Bank dispute",
    );
    if (kind === "Chargeback") check(finding && covered <= finding.amount);
    if (kind === "Unrecoverable paid commission")
      check(
        p.balance?.available &&
          finding &&
          covered <= finding.pending &&
          covered <= p.commission,
      );
    const amount = debt(covered, 0, recovered, fault);
    check(amount > 0);
    const evidence = z
      .string()
      .regex(/^[A-Za-z0-9_-]{3,80}$/)
      .parse(v.evidence);
    // Evidence may be presented against different campaigns concurrently.
    await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
      "cost:" + evidence,
    ]);
    const reference = "loss-" + payment + "-" + kind;
    check(
      !(
        await db.query(
          "select 1 from pilot_invoices where reference=$1 or data->>'costEvidence'=$2",
          [reference, evidence],
        )
      ).rowCount,
      "Cost already recorded.",
      409,
    );
    await invoice(
      ctx,
      reference,
      amount,
      0,
      kind +
        " · " +
        payment +
        " · Covered " +
        money(covered) +
        " · Recovered " +
        money(recovered) +
        " · Proovd share " +
        money(fault),
    );
    const saved = await db.query(
      "update pilot_invoices set data=data || $2::jsonb where id=$1 returning id",
      [
        ref,
        JSON.stringify({
          costEvidence: evidence,
          kind,
          payment,
          covered,
          recovered,
          fault,
        }),
      ],
    );
    check(saved.rowCount);
    return { payment, kind, covered, recovered, fault, amount, evidence };
  }
  if (k === "bypass") {
    check(actor.role === "admin" && v.verified === true);
    const address = email.parse(v.email),
      key = buyerKey(ctx, address);
    const time = Date.parse(z.string().datetime().parse(v.time));
    check(
      time <= now && time >= c.data.firstAt! && (await firstEligible(ctx, key)),
    );
    const code = String(v.code ?? "");
    // Reconstruct the original window for late evidence without reopening checkout.
    const a = c.data;
    const paused =
      a.removedAt !== undefined &&
      time >= a.removedAt &&
      (a.restartedAt === undefined || time < a.restartedAt);
    check(!paused, "Sales during replacement are outside the launch.");
    const atSale: Context["c"] = {
      ...c,
      stage: "live",
      data: {
        ...a,
        excludedAt:
          a.excludedAt !== undefined && a.excludedAt <= time
            ? a.excludedAt
            : undefined,
        promotionStop:
          a.promotionStop !== undefined && a.promotionStop <= time
            ? a.promotionStop
            : undefined,
      },
    };
    const referral = await attribution(
      { ...ctx, c: atSale, now: time },
      code,
      "",
      address,
    );
    check(
      (!code || referral) && (referral || availability(atSale, time).exclusive),
      "Verify coverage and referral.",
    );
    const subtotal = z.coerce
      .number()
      .int()
      .positive()
      .max(999999999)
      .parse(v.subtotal);
    const bonus = referral ? bonusAt(c, referral.creator, time) : 0;
    const { fee, commission } = split(subtotal, true, !!referral, bonus);
    const reference = answer.parse(v.reference);
    check(
      !reference.startsWith("local_pi_"),
      "Use an outside payment reference.",
    );
    check(
      !(
        await db.query("select 1 from pilot_invoices where reference=$1", [
          reference,
        ])
      ).rowCount,
    );
    check(await recordFirst({ ...ctx, now: time }, key, ref));
    await invoice(ctx, reference, fee, 0, answer.parse(v.proof), time);
    if (referral) {
      await db.query(
        "insert into pilot_commissions values($1,$2,$3,$4,$5,$6)",
        [
          ref,
          c.id,
          referral.creator,
          time,
          commission,
          {
            status: "Pending",
            subtotal,
            bonus,
            log: ["Verified outside order"],
          },
        ],
      );
      await settlementsDue(ctx);
    }
    return { reference, fee, commission, time };
  }
  const id = k.slice(5);
  const bill = (
    await db.query(
      "select data,reference from pilot_invoices where id=$1 and campaign=$2 for update",
      [id, c.id],
    )
  ).rows[0];
  check(bill);
  const d = bill.data;
  const amount = z.coerce
    .number()
    .int()
    .min(0)
    .max(
      actor.role === "admin" && v.action === "Record recovery" && d.costEvidence
        ? Math.max(0, d.due - (d.laterRecovery ?? 0))
        : d.amount,
    )
    .parse(v.amount);
  const proof = answer.parse(v.proof);
  if (actor.role === "founder") {
    check(
      amount > 0 && !d.disputed && !d.resolvedBy,
      "This amount is already under review or determined.",
    );
    d.disputed = amount;
  } else if (v.action === "Resolve") {
    check(d.disputed && amount <= d.disputed);
    d.waived = d.disputed - amount;
    d.amount -= d.waived;
    d.disputed = 0;
    d.resolved = amount;
    d.resolvedBy = Math.max(d.deadline, now + 7 * DAY);
  } else if (v.action === "Record payment") {
    check(amount > 0 && amount <= d.amount - (d.disputed ?? 0));
    d.payments ??= [];
    check(!d.payments.includes(proof), "Payment already recorded.");
    d.payments.push(proof);
    d.amount -= amount;
    d.paid += amount;
    d.resolved = Math.min(d.resolved ?? 0, d.amount);
  } else if (v.action === "Record recovery") {
    check(
      d.costEvidence && amount > 0 && !(d.recoveryProofs ?? []).includes(proof),
    );
    (d.recoveryProofs ??= []).push(proof);
    d.laterRecovery = (d.laterRecovery ?? 0) + amount;
    const credit = Math.min(
      d.paid - (d.credited ?? 0),
      Math.max(0, amount - d.amount),
    );
    d.amount = Math.max(0, d.amount - amount);
    if (d.disputed) d.disputed = Math.min(d.disputed, d.amount);
    if (d.resolved) d.resolved = Math.min(d.resolved, d.amount);
    if (credit > 0) {
      d.credited = (d.credited ?? 0) + credit;
      d.log.push(iso(now) + " · Credit owed to Founder " + money(credit));
      await ctx.services.notify(
        db,
        "support@proovd.co",
        "return recovery",
        ref,
        "Return " + money(credit) + " for invoice " + id,
      );
    }
  } else if (v.action === "Itemize offset") {
    check(
      v.source === "Proovd obligation to this Founder" &&
        v.authorizedOffset === true &&
        amount > 0 &&
        amount <= d.amount - (d.disputed ?? 0) &&
        !d.offsetProposal,
    );
    const source = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{3,80}$/)
      .parse(proof);
    await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
      "offset:" + source,
    ]);
    check(
      !(
        await db.query(
          "select 1 from pilot_invoices where data->'offsetProposal'->>'source'=$1 or (data->'offsets') ? $1",
          [source],
        )
      ).rowCount,
    );
    d.offsetProposal = { source, amount, seller: c.seller, at: now };
  } else if (v.action === "Apply offset") {
    const proposal = d.offsetProposal;
    check(
      proposal &&
        proposal.seller === c.seller &&
        amount === proposal.amount &&
        proof === proposal.source &&
        now > proposal.at &&
        amount > 0 &&
        amount <= d.amount - (d.disputed ?? 0),
    );
    (d.offsets ??= []).push(proof);
    d.amount -= amount;
    d.paid += amount;
    d.resolved = Math.min(d.resolved ?? 0, d.amount);
    delete d.offsetProposal;
  } else if (v.action === "Pause after notice") {
    check(
      d.notice &&
        now > d.notice &&
        v.authorized === true &&
        amount > 0 &&
        amount <= d.amount - (d.disputed ?? 0) &&
        now > d.deadline &&
        amount <=
          d.amount -
            (d.disputed ?? 0) -
            (now <= d.resolvedBy ? (d.resolved ?? 0) : 0),
    );
    pauseSales(c.data, "Overdue invoice " + id);
  } else if (v.action === "Retest") {
    check(
      bill.reference.startsWith("local_pi_") &&
        hasPause(c.data, "Collection failed.") &&
        !c.data.shortfall,
    );
    await retestCollection(ctx);
    clearPause(c.data, "Collection failed.");
  } else {
    check(
      v.action === "Notice" &&
        ((now > d.deadline &&
          d.amount > (d.disputed ?? 0) + (d.resolved ?? 0)) ||
          (d.resolved && now > d.resolvedBy)),
    );
    d.notice = now;
  }
  if (d.amount <= (d.disputed ?? 0))
    clearPause(c.data, "Overdue invoice " + id);
  d.log.push(
    iso(now) +
      " · " +
      actor.role +
      " · " +
      (actor.role === "founder" ? "Dispute" : v.action) +
      " · " +
      proof +
      " · " +
      money(amount),
  );
  await db.query("update pilot_invoices set data=$2 where id=$1", [id, d]);
  await ctx.services.notify(
    db,
    actor.role === "admin" ? c.seller : "support@proovd.co",
    "invoice change",
    ref,
    d.log.at(-1),
  );
  return { id, amount };
}
declare module "./kernel.js" {
  interface Answers {
    shortfall?: number;
  }
}
