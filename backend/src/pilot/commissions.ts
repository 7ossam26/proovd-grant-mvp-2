import { buyerKey } from "./referrals.js";
import { adjust } from "./settlement.js";
import { check, DAY, months, type Context } from "./kernel.js";
import { answer, agree, choice, field, task, type Task } from "./pages.js";
import { bonusAt } from "./rights.js";
import { money } from "./offers.js";
import { iso } from "./cases.js";
import { createMemoryStripeGateway } from "../payments/stripe-client.js";
import { z } from "zod";
const gateway = createMemoryStripeGateway({});
type Destination = {
  verified: number;
  destination: string;
  work: string;
  tax: string;
  record?: string;
};
declare module "./kernel.js" {
  interface Answers {
    destinations?: Record<string, Destination>;
    transfer?:
      "Failed" | "Sent" | "Irreversible" | "Available" | "Bank arrival";
  }
}
export type Balance = {
  status: string;
  safeguarded?: number;
  alternate?: { id: string; at: number; account: string };
  withholding?: { cents: number; basis: number; at: number };
  taxReceipt?: string;
  netSent?: number;
  reason?: string;
  held?: number;
  review?: number;
  continuing?: string;
  released?: number;
  sent?: number;
  irreversible?: number;
  available?: number;
  bank?: number;
  reference?: string;
  destination?: string;
  failed?: number;
  retries?: number;
  deduct?: number;
  subtotal: number;
  bonus: number;
  log: string[];
};
export type Commission = {
  id: string;
  creator: string;
  amount: number;
  earned: string;
  data: Balance;
};
export const clears = (at: number) => at + 7 * DAY;
export const held = (d: Balance, now: number) =>
  !!d.reason &&
  d.held !== undefined &&
  (now < d.held + 30 * DAY || !!d.continuing);
export async function accrue(ctx: Context) {
  const { db, c } = ctx;
  await db.query(
    `insert into pilot_commissions select p.id,o.campaign_id,p.creator,(extract(epoch from p.occurred_at)*1000)::bigint,p.commission,
 jsonb_build_object('status','Pending','log','[]'::jsonb,'subtotal',p.subtotal,'bonus',coalesce((p.evidence->>'bonus')::integer,0))
 from pilot_payments p join pilot_orders o on o.id=p.order_id where o.campaign_id=$1 and p.status='paid' and p.commission>0 and p.creator is not null on conflict do nothing`,
    [c.id],
  );
}
export async function settlementsDue(ctx: Context) {
  const { db, c, now, services } = ctx;
  check(
    services.synthetic === c.synthetic &&
      (c.synthetic || services.provider?.gateway.mode === "test"),
  );
  const provider = c.synthetic ? undefined : services.provider?.gateway;
  check(!provider || !c.data.transfer);
  await accrue(ctx);
  const records = (
    await db.query<Commission>(
      "select * from pilot_commissions where campaign=$1 for update",
      [c.id],
    )
  ).rows;
  for (const { id, creator, earned, amount, data: d } of records) {
    const original = d.status;
    // A successful send and a successful credit are different events.
    // Keep the original request time while a transfer outcome is unknown.
    const confirmed =
      provider &&
      d.sent &&
      !d.available &&
      d.reference &&
      d.destination &&
      d.netSent
        ? await provider.inspectPilotCredit(
            d.reference,
            d.destination,
            d.netSent,
            id,
          )
        : false;
    const reconcileRefunds =
      confirmed ||
      (!!d.sent &&
        !d.available &&
        ["Available", "Bank arrival", "Failed"].includes(
          c.data.transfer ?? "",
        ));
    if (
      d.sent &&
      !d.available &&
      !d.alternate &&
      c.data.transfer === "Failed"
    ) {
      d.log.push(iso(now) + " · Transfer failed before credit");
      d.failed = now;
      d.retries = (d.retries ?? 0) + 1;
      delete d.sent;
      delete d.irreversible;
      delete d.destination;
      delete d.netSent;
      delete d.reference;
    }
    const dest = c.data.destinations?.[creator];
    const issue = (
      await db.query(
        "select min((data->>'request')::bigint) first from pilot_cases where payment=$1 and data->>'status' in ('Review','Fix','Due')",
        [id],
      )
    ).rows[0].first;
    if (issue && !d.sent && !d.reason && !d.released) {
      d.reason = "Refund request";
      d.held ??= Number(issue);
    }
    if (!issue && d.reason === "Refund request") {
      delete d.reason;
      d.released = now;
    }
    if (d.reason && d.held !== undefined && !held(d, now)) {
      delete d.reason;
      d.released = now;
    }
    const payable = amount - (d.deduct ?? 0);
    const withheld = d.withholding?.cents ?? 0;
    // A changed award needs a new reviewed tax amount, never an inferred rate.
    const staleTax = d.withholding && payable !== d.withholding.basis;
    if (!payable && !d.sent) d.status = "Reversed";
    else if (held(d, now) && !d.sent) {
      d.status = "Held";
      if (!d.review || now >= d.review + 14 * DAY) {
        d.review = now;
        for (const to of [creator, "support@proovd.co"])
          await services.notify(
            db,
            to,
            "hold review",
            id + "-" + now,
            d.reason + " · Review the affected sale " + id,
          );
      }
    } else if (now >= clears(Number(earned))) {
      if (d.safeguarded && !d.sent) d.status = "Safeguarded";
      else if (staleTax && !d.sent) d.status = "Tax review";
      else if ((!dest?.tax || !dest.verified || !dest.destination) && !d.sent)
        d.status = "Verification needed";
      else if (!d.sent && !d.alternate && c.data.transfer === "Failed") {
        d.failed ??= now;
        d.status = "Failed";
      } else {
        if (!d.sent) {
          const destination = d.alternate?.account ?? dest!.destination;
          const net = payable - withheld;
          check(net > 0);
          if (provider) {
            check(
              !d.alternate &&
                dest?.record &&
                c.data.partners?.some(
                  (p) =>
                    p.account === creator && p.hostedAccount === destination,
                ),
            );
            if (
              !(await (
                await import("./recipient.js")
              ).eligibleRecipient(ctx, destination))
            ) {
              delete c.data.destinations![creator];
              await services.notify(
                db,
                creator,
                "verification required",
                id,
                "Reverify your payment details. Your balance remains protected.",
              );
              d.status = "Verification needed";
              await db.query(
                "update pilot_commissions set data=$2 where id=$1",
                [id, d],
              );
              continue;
            }
          }
          const result = await (provider ?? gateway).createTransfer({
            destinationAccountId: destination,
            idempotencyKey:
              "v10-" + id + (d.retries ? "-retry-" + d.retries : ""),
            amountCents: BigInt(net),
            metadata: { obligation: id },
          });
          d.sent = now;
          delete d.failed;
          d.reference = result.id;
          d.destination = destination;
          d.netSent = net;
          d.status = "Sent";
        }
        if (c.data.transfer === "Irreversible" && !d.available) {
          d.irreversible ??= now;
          d.status = "Irreversible";
        }
        if (
          confirmed ||
          ["Available", "Bank arrival"].includes(c.data.transfer ?? "")
        ) {
          d.irreversible ??= now;
          d.available ??= now;
          d.status = "Available";
        }
        if (c.data.transfer === "Bank arrival") {
          d.bank ??= now;
          d.status = "Bank arrival";
        }
      }
    } else d.status = "Pending";
    if (
      original !== d.status &&
      ["Verification needed", "Failed", "Tax review", "Safeguarded"].includes(
        d.status,
      )
    )
      await services.notify(
        db,
        "support@proovd.co",
        "payout exception",
        id + "-" + d.status + "-" + now,
        d.status +
          " · " +
          id +
          " · Preserve the balance and arrange an alternative. Retry within 24 hours of resolution.",
      );
    if (original !== d.status) {
      d.log.push(iso(now) + " · " + d.status);
      await services.notify(
        db,
        creator,
        "commission",
        id + "-" + d.status + "-" + now,
        money(payable) + " · " + d.status + " · " + id,
      );
    }
    await db.query("update pilot_commissions set data=$2 where id=$1", [id, d]);
    if (
      reconcileRefunds &&
      (
        await db.query(
          "select 1 from pilot_refunds where payment=$1 and posted is not null",
          [id],
        )
      ).rowCount
    )
      await adjust(ctx, id);
  }
}
export async function statement(ctx: Context) {
  const { db, c, actor } = ctx;
  const tasks: Task[] = [];
  if (!["admin", "creator"].includes(actor.role)) return tasks;
  const filter = [c.id, actor.role === "admin" ? null : actor.id];
  const list = (
    await db.query<Commission>(
      "select * from pilot_commissions where campaign=$1 and ($2::text is null or creator=$2)",
      filter,
    )
  ).rows;
  for (const { id, data: d, earned, amount } of list) {
    const entry = task(
      "hold-" + id,
      money(amount - (d.deduct ?? 0)) + " · " + d.status,
      actor.role === "admin" && !d.sent ? "Update Hold" : undefined,
      actor.role === "admin"
        ? [
            choice("action", "Action", [
              "Hold",
              "Release",
              "Continue for legal restriction",
              "Continue for open chargeback",
            ]),
            field("reason", "Reason and evidence"),
          ]
        : [],
    );
    entry.details = [
      id,
      money(d.subtotal) +
        " · " +
        (50 + d.bonus) +
        "% including " +
        d.bonus +
        " bonus points",
      "Adjustments " + money(d.deduct ?? 0),
      "Earned " + iso(+earned),
      "Clears " +
        iso(clears(+earned)) +
        " · Send by " +
        iso(clears(+earned) + DAY),
      ...d.log,
    ];
    if (d.status === "Failed" || d.status === "Verification needed")
      entry.details.push(
        "Check Payment details or contact support for another payout route. Earned pay remains due.",
      );
    if (d.reason)
      entry.details.push(
        d.reason +
          " · Proovd payments · Next review " +
          iso((d.review ?? d.held!) + 14 * DAY) +
          " · Contact support for review.",
      );
    entry.details.push(
      "Required withholding " + money(d.withholding?.cents ?? 0),
    );
    if (d.netSent !== undefined)
      entry.details.push("Net sent " + money(d.netSent));
    if (d.alternate) entry.details.push("Verified alternate destination");
    if (d.taxReceipt)
      entry.details.push("Tax form provided through secure delivery");
    if (d.safeguarded)
      entry.details.push(
        "Balance preserved. Contact support to restore payment.",
      );
    tasks.push(entry);
    if (
      actor.role === "admin" &&
      actor.id === c.data.reviewer &&
      !d.sent &&
      amount > (d.deduct ?? 0)
    )
      tasks.push(
        task(
          "payoutCase-" + id,
          "Payment review · " + money(amount - (d.deduct ?? 0)),
          "Save Review",
          [
            choice("action", "Reviewed action", [
              "Verified alternate route",
              "Required withholding",
              "Safeguard balance",
              "Restore payment",
              "Tax form delivered",
            ]),
            {
              ...field("cents", "Reviewed withholding in cents", "number"),
              when: ["action", "Required withholding"],
            },
            field("proof", "Secure case reference only"),
            agree(
              "verified",
              "I verified the authority and payee, applicable tax instructions and any alternate destination through the secure provider.",
            ),
          ],
          "Payment " + id + " · Do not enter tax IDs or bank information.",
        ),
      );
  }
  if (actor.role === "creator")
    tasks.push(
      task("credit", "Report missing credit", "Request Review", [
        field("link", "Link or code"),
        field("date", "Sale date"),
        field("proof", "Non-sensitive proof", "textarea"),
      ]),
    );
  const claims = (
    await db.query(
      "select * from pilot_credit_requests where campaign=$1 and ($2::text is null or creator=$2)",
      filter,
    )
  ).rows;
  for (const { id, data: d } of claims) {
    const staff = actor.role === "admin";
    const item = task(
      "credit-" + id,
      "Credit review · " + d.status,
      staff &&
        !d.closed &&
        d.reviewer !== actor.id &&
        (d.status === "Acknowledged" || d.status === "Second review")
        ? "Record Decision"
        : !staff && d.status === "Denied" && !d.closed
          ? "Request Second Review"
          : undefined,
      staff
        ? [
            choice("decision", "Finding", ["Denied", "Verified"]),
            field("reason", "Finding and evidence"),
            {
              ...field("payment", "Original payment ID"),
              when: ["decision", "Verified"],
            },
          ]
        : [],
    );
    item.details = [d.link, d.date, d.proof, ...d.log];
    tasks.push(item);
  }
  return tasks;
}
export async function moneyAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { db, actor, c, now, services, ref } = ctx;
  if (k.startsWith("payoutCase-")) {
    check(
      actor.role === "admin" &&
        actor.id === c.data.reviewer &&
        services.synthetic &&
        c.synthetic &&
        v.verified === true,
    );
    const id = z.string().uuid().parse(k.slice(11));
    const proof = z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_-]{2,79}$/)
      .refine((s) => !/[0-9]{9}/.test(s))
      .parse(v.proof);
    const item = (
      await db.query<Commission>(
        "select * from pilot_commissions where id=$1 and campaign=$2 for update",
        [id, c.id],
      )
    ).rows[0];
    check(item && !item.data.sent);
    const d = item.data;
    const basis = item.amount - (d.deduct ?? 0);
    check(basis > 0);
    const action = z
      .enum([
        "Verified alternate route",
        "Required withholding",
        "Safeguard balance",
        "Restore payment",
        "Tax form delivered",
      ])
      .parse(v.action);
    if (action === "Required withholding") {
      const cents = z.coerce
        .number()
        .int()
        .min(0)
        .max(basis - 1)
        .parse(v.cents);
      d.withholding = { cents, basis, at: now };
    } else if (action === "Safeguard balance") {
      check(!d.safeguarded && (d.failed || d.status === "Verification needed"));
      d.safeguarded = now;
    } else if (action === "Tax form delivered") {
      d.taxReceipt = ref;
    } else {
      check(c.data.destinations?.[item.creator]?.verified);
      if (action === "Verified alternate route") {
        check(d.failed || d.safeguarded);
        d.alternate = { at: now, id: ref, account: "acct_local_alt_" + ref };
      } else check(d.safeguarded);
      delete d.safeguarded;
    }
    d.log.push(iso(now) + " · " + action);
    await db.query("update pilot_commissions set data=$2 where id=$1", [id, d]);
    await services.notify(
      db,
      item.creator,
      "payment review",
      ref,
      action +
        " · " +
        id +
        " · Earned " +
        money(basis) +
        ". Withholding " +
        money(d.withholding?.cents ?? 0) +
        ". Contact support for review.",
    );
    await settlementsDue(ctx);
    return {
      id,
      action,
      proof,
      at: now,
      withheld: d.withholding?.cents,
      alternate: d.alternate?.id,
    };
  }
  if (k === "credit") {
    check(
      actor.role === "creator" &&
        c.data.partners?.some((p) => p.account === actor.id && p.accepted),
    );
    const data = {
      ...z
        .object({
          link: answer.max(512),
          date: z.string().date(),
          proof: answer.refine(
            (s) => !/(?:@|(?:\d[ -]?){12}|password)/i.test(s),
          ),
        })
        .strict()
        .parse(v),
      at: now,
      status: "Acknowledged",
      log: [iso(now) + " · Received"],
    };
    await db.query("insert into pilot_credit_requests values($1,$2,$3,$4)", [
      ref,
      c.id,
      actor.id,
      data,
    ]);
    for (const to of [actor.id, "support@proovd.co"])
      await services.notify(db, to, "credit review", ref, "Received " + ref);
    return { ref };
  }
  if (k.startsWith("credit-")) {
    const id = k.slice(7);
    const { creator, data: d } = (
      await db.query(
        "select * from pilot_credit_requests where campaign=$1 and id=$2 for update",
        [c.id, id],
      )
    ).rows[0];
    if (actor.role === "admin") {
      check(
        !d.closed &&
          d.reviewer !== actor.id &&
          (d.status === "Acknowledged" || d.status === "Second review"),
      );
      d.status = z.enum(["Denied", "Verified"]).parse(v.decision);
      d.reviewer = actor.id;
      d.log.push(iso(now) + " · " + answer.parse(v.reason));
      d.closed = !!d.appeal || d.status === "Verified";
      if (d.status === "Verified") {
        const p = (
          await db.query(
            "select p.*,o.buyer_key from pilot_payments p join pilot_orders o on o.id=p.order_id where o.campaign_id=$1 and p.id=$2 and p.creator is null and p.status='paid' and p.evidence->>'first'='true'",
            [c.id, z.string().uuid().parse(v.payment)],
          )
        ).rows[0];
        check(p && c.data.firstAt !== undefined);
        const sale = p.occurred_at.getTime();
        const placement = (
          await db.query(
            "select * from pilot_placements where campaign_id=$1 and creator=$2 and authorized_at<=$3",
            [c.id, creator, p.occurred_at],
          )
        ).rows[0];
        const recipient = c.data.partners?.find(
          (p) => p.account === creator && p.accepted,
        );
        check(
          recipient &&
            buyerKey(ctx, recipient.email) !== p.buyer_key &&
            placement &&
            sale >= c.data.firstAt &&
            sale < months(c.data.firstAt, 6) &&
            [
              placement.code,
              "/pilot/buyer/" + c.id + "?ref=" + placement.code,
            ].includes(d.link) &&
            !(
              await db.query("select 1 from pilot_commissions where id=$1", [
                p.id,
              ])
            ).rowCount,
          "Check the original placement, buyer and payment.",
        );
        const bonus = bonusAt(c, creator, sale);
        await db.query(
          "insert into pilot_commissions values($1,$2,$3,$4,$5,$6)",
          [
            p.id,
            c.id,
            creator,
            p.occurred_at.getTime(),
            Math.round((p.subtotal * (50 + bonus)) / 100),
            {
              log: ["Verified correction"],
              status: "Pending",
              subtotal: p.subtotal,
              bonus,
            },
          ],
        );
        await settlementsDue(ctx);
      }
      await services.notify(
        db,
        creator,
        "credit decision",
        ref,
        d.status + " · " + v.reason,
      );
    } else {
      check(creator === actor.id && d.status === "Denied" && !d.appeal);
      d.appeal = now;
      d.status = "Second review";
      d.log.push(iso(now) + " · Second review requested");
      await services.notify(
        db,
        "support@proovd.co",
        "second review",
        ref,
        "Independent review requested for " + id,
      );
    }
    await db.query("update pilot_credit_requests set data=$2 where id=$1", [
      id,
      d,
    ]);
    return { id, status: d.status };
  }
  check(actor.role === "admin");
  const id = k.slice(5);
  const d = (
    await db.query<Commission>(
      "select * from pilot_commissions where campaign=$1 and id=$2 for update",
      [c.id, id],
    )
  ).rows[0].data;
  check(!d.sent);
  const reason = answer.parse(v.reason);
  if (v.action === "Release") {
    delete d.reason;
    delete d.continuing;
    d.released = now;
  } else {
    if (v.action === "Hold") {
      check(!d.held || now < d.held + 30 * DAY);
      d.held ??= now;
    } else {
      check(
        d.held &&
          [
            "Continue for legal restriction",
            "Continue for open chargeback",
          ].includes(String(v.action)),
      );
      d.continuing = reason;
    }
    d.reason = reason;
  }
  await db.query("update pilot_commissions set data=$2 where id=$1", [id, d]);
  await settlementsDue(ctx);
  return { id, reason, action: v.action };
}
