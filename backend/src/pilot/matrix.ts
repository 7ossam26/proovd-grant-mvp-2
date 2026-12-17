import { randomUUID } from "node:crypto";
import { check, months, DAY, type Campaign, type Context } from "./kernel.js";
import { task, field, choice, type Task } from "./pages.js";
import { snapshot, digest } from "./policies.js";
import { pay, quote, currentOrder, split } from "./checkout.js";
import { supply, reconcile, entitled } from "./delivery.js";
import { refund } from "./cases.js";
import { stop, billingDue } from "./billing.js";
import type { Plan } from "./offers.js";
type Run = {
  at: number;
  by: string;
  offer: string;
  mode: "simulation";
  scope: string;
  checks: string[];
  passed: boolean;
  access: string;
  support: string;
};
declare module "./kernel.js" {
  interface Answers {
    runs?: Record<string, Run>;
  }
}
const scope = (c: Campaign) =>
  digest(
    JSON.stringify([
      c.data.offer,
      c.data.plans,
      c.data.sellerCheck,
      c.data.sellerSetup,
      c.data.confirmed?.digest,
      c.data.allowance?.id,
    ]),
  );
export function cleared(c: Campaign) {
  return (
    c.synthetic &&
    c.data.plans?.length &&
    c.data.plans.every((p) => {
      const r = c.data.runs?.[p.id];
      return r?.mode === "simulation" && r.passed && r.scope === scope(c);
    })
  );
}
export function matrix(ctx: Context): Task | undefined {
  const { actor, c } = ctx,
    a = c.data;
  if (c.stage !== "setup" || !a.offer || !a.prior || actor.role !== "admin")
    return;
  const rows = a.plans!.map((p) => {
    const r = a.runs?.[p.id];
    const options = ["Pass", "Fail", "Skipped"];
    return {
      ...task(
        "run-" + p.id,
        p.name +
          " · " +
          (!r
            ? "Untested"
            : r.scope !== scope(c)
              ? "Changed"
              : r.passed
                ? "Passed"
                : "Needs attention"),
        "Run Plan Tests",
        [
          choice("access", "Local access check", options),
          choice("support", "Local support check", options),
          field("evidence", "What you checked", "textarea"),
        ],
        "Simulation only · " + a.offer!.id,
      ),
      details: r?.checks,
      review: {
        plan: p.name,
        version: a.offer!.id,
        payment: !r
          ? "Untested"
          : r.scope !== scope(c)
            ? "Changed"
            : r.checks.includes("Partial and remaining full refund passed") &&
                !a.shortfall
              ? "Pass"
              : "Fail",
        access: r?.access ?? "Untested",
        support: r?.support ?? "Untested",
      },
    };
  });
  return { ...rows[0], secondary: rows.slice(1) };
}
async function exercise(ctx: Context, plan: Plan, checks: string[]) {
  const { db, now } = ctx,
    c = structuredClone(ctx.c),
    a = c.data;
  c.stage = "live";
  a.firstAt = now;
  a.until = now + 14 * DAY;
  a.approvedOffer = a.offer!.id;
  a.local = { taxBps: 825 };
  const code = randomUUID().toUpperCase();
  await db.query("insert into pilot_placements values($1,$2,$3,$4,$5,null)", [
    randomUUID(),
    c.id,
    ctx.actor.id,
    code,
    new Date(now),
  ]);
  const local = { ...ctx, c };
  await supply(
    { ...local, actor: { role: "founder", id: c.seller } },
    "stock-" + plan.id,
    {
      links: [1, 2, 3]
        .map(() => "https://example.org/" + randomUUID())
        .join("\n"),
    },
  );
  for (const referred of [false, true]) {
    const b: Context = {
      ...local,
      actor: { role: "buyer", id: randomUUID() },
      ref: randomUUID(),
    };
    a.sellerSetup!.taxOwner = referred ? "Proovd" : "Founder";
    await quote(b, plan.id, {
      email: randomUUID() + "@example.org",
      location: "NY",
      eligible: true,
      code: referred ? code : "",
    });
    const o = await currentOrder(b);
    check(o && o.data.tax === Math.round(plan.first * 0.0825));
    const monthly = plan.billing === "Monthly",
      values = monthly ? { accept: true, renew: true } : { accept: true };
    a.local.payment = "declined";
    check((await pay({ ...b, ref: randomUUID() }, o, values)) === "declined");
    a.local.payment = referred ? "unknown" : "succeeded";
    await pay({ ...b, ref: randomUUID() }, o, values);
    a.local.payment = "succeeded";
    await reconcile(b, o);
    check(entitled(b, o));
    a.local.payment = "declined";
    await reconcile(b, o);
    check(entitled(b, o) && o.state === "paid");
    a.local.payment = "succeeded";
    const p = (
      await db.query(
        "select * from pilot_payments where order_id=$1 and status='paid'",
        [o.id],
      )
    ).rows[0];
    const expected = split(plan.first, true, referred);
    check(p.fee === expected.fee && p.commission === expected.commission);
    check(
      p.evidence.collector === a.sellerSetup!.taxOwner &&
        p.tax === o.data.tax &&
        p.evidence.tax === p.tax &&
        p.evidence.order === o.id &&
        p.evidence.account === p.account_ref,
    );
    check(
      (await db.query("select 1 from pilot_commissions where id=$1", [p.id]))
        .rowCount === (referred ? 1 : 0),
    );
    checks.push(
      (referred ? "Referred · return recovered" : "Direct") +
        " · decline, retry, delivery, tax and fee passed",
    );
    if (monthly && referred) {
      await stop({ ...b, ref: randomUUID() }, o);
      await billingDue({ ...b, now: months(now, 1) });
      check(
        (
          await db.query(
            "select id from pilot_payments where order_id=$1 and period>0",
            [o.id],
          )
        ).rowCount === 0,
      );
      checks.push("Cancellation passed");
    } else if (monthly) {
      for (const n of [1, 2]) await billingDue({ ...b, now: months(now, n) });
      check(
        (
          await db.query(
            "select id from pilot_payments where order_id=$1 and period>0 and fee=0 and status='paid'",
            [o.id],
          )
        ).rowCount === 2,
      );
      checks.push("Two fee-free renewals passed");
    } else {
      check(!o.data.recurring && !o.data.next);
      checks.push("One-time payment passed");
    }
    const latest = await currentOrder(b);
    check(
      latest &&
        (await refund(b, latest, p, "test-partial", now, 500)) &&
        (await refund(b, latest, p, "test-full", now)),
    );
    check(
      Number(
        (
          await db.query(
            "select sum(amount) amount from pilot_refunds where payment=$1",
            [p.id],
          )
        ).rows[0].amount,
      ) ===
        p.subtotal + p.tax,
    );
    checks.push("Partial and remaining full refund passed");
  }
}
export async function retestCollection(ctx: Context) {
  const { db, c } = ctx;
  check(
    ctx.actor.role === "admin" &&
      ctx.services.synthetic &&
      c.synthetic &&
      !c.data.shortfall &&
      c.data.plans?.length,
  );
  const local = structuredClone(c);
  delete local.data.paused;
  for (const p of local.data.plans!) {
    // Each plan needs its own placement and untouched trial inventory.
    await db.query("savepoint collection_retest");
    try {
      await exercise({ ...ctx, c: local }, p, []);
    } finally {
      await db.query("rollback to savepoint collection_retest");
      await db.query("release savepoint collection_retest");
    }
  }
}
export async function run(ctx: Context, k: string, v: Record<string, unknown>) {
  const { db, c, actor, now } = ctx,
    a = c.data,
    p = a.plans?.find((x) => "run-" + x.id === k);
  check(
    actor.role === "admin" &&
      p &&
      c.synthetic &&
      ctx.services.synthetic &&
      typeof v.evidence === "string" &&
      v.evidence.trim(),
  );
  const result: Run = {
    checks: [],
    scope: scope(c),
    by: actor.id,
    at: now,
    mode: "simulation",
    offer: a.offer!.id,
    passed: false,
    access: String(v.access),
    support: String(v.support),
  };
  await db.query("savepoint matrix");
  try {
    await exercise(ctx, p, result.checks);
    result.passed = v.access === "Pass" && v.support === "Pass" && !a.shortfall;
  } catch {
    result.checks.push("Failed. Check seller, stock, delivery and settlement.");
  } finally {
    await db.query("rollback to savepoint matrix");
    await db.query("release savepoint matrix");
  }
  result.checks.push(
    "Access · " + result.access,
    "Support · " + result.support,
  );
  a.runs ??= {};
  a.runs[p.id] = result;
  return snapshot(ctx, "matrix", {
    plan: p.id,
    ...result,
    evidence: v.evidence,
  });
}
