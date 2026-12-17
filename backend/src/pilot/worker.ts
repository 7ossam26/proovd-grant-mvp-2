import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { check, mutate, DAY, type Context, type Services } from "./kernel.js";
import { californiaAnnual, juneDeadline } from "./report.js";
import { casesDue } from "./cases.js";
import { settlementsDue } from "./commissions.js";
import { launchDue } from "./launch.js";
import { accessDue } from "./partners.js";
import { permissionDue } from "./rights.js";
import { exitDue } from "./exit.js";
import { billingDue } from "./billing.js";
import { reconcile, deliver } from "./delivery.js";
import type { Order } from "./checkout.js";

export async function due(ctx: Context) {
  const { c, db, services, now } = ctx;
  await launchDue(ctx);
  await exitDue(ctx);
  await accessDue(ctx);
  await permissionDue(ctx);
  for (const item of [...(c.data.operations ?? [])]) {
    if (item.kind !== californiaAnnual || now <= item.deadline) continue;
    const next = juneDeadline(item.deadline + 1);
    if (
      c.data.operations!.some(
        (o) =>
          o.kind === californiaAnnual &&
          o.reference === item.reference &&
          o.deadline === next,
      )
    )
      continue;
    const id = randomUUID();
    c.data.operations!.push({
      ...item,
      id,
      opened: now,
      deadline: next,
      log: [],
      done: undefined,
      failed: false,
      delivered: undefined,
    });
    await services.notify(
      db,
      item.owner,
      "annual review",
      id,
      "Review California provider notice by " + new Date(next).toISOString(),
    );
  }
  for (const r of c.data.operations ?? [])
    if (!r.done && now >= r.deadline)
      await services.notify(db, r.owner, "case overdue", r.id, r.reference);
  await db.query(
    "update pilot_reviews set secret=null,closed_at=$2 where campaign_id=$1 and closed_at is null and expires_at<=$2",
    [c.id, new Date(now)],
  );
  const review = c.data.review;
  if (review?.status === "pending" && review.expires <= now) {
    review.status = "failed";
    await db.query(
      "update pilot_bookings set status='failed' where id=$1 and status='booked'",
      [review.id],
    );
    await services.notify(
      db,
      c.seller,
      "review expired",
      review.id,
      "Testing expired. Close the previous invitation and arrange another check.",
    );
  }
  // Honor an elapsed refund deadline before retrying delivery.
  await casesDue(ctx);
  for (const o of (
    await db.query<Order>(
      "select * from pilot_orders where campaign_id=$1 and (state='unknown' or data->>'delivery'='manual') for update",
      [c.id],
    )
  ).rows) {
    if (o.state === "unknown") await reconcile(ctx, o);
    else {
      // A due refund has priority even if the delivery provider recovers.
      // Keep unrelated orders moving while a refund provider is unavailable.
      const due =
        o.data.accessCase &&
        (
          await db.query(
            "select 1 from pilot_cases where id=$1 and data->>'status' in ('Due','Refund sent')",
            [o.data.accessCase],
          )
        ).rowCount;
      if (!due && !c.data.local?.deliveryFails) await deliver(ctx, o);
    }
  }
  await settlementsDue(ctx);
  await billingDue(ctx);
}
export async function simulate(
  pool: Pool,
  services: Services,
  id: string,
  time?: number,
  change?: (ctx: Context) => void | Promise<void>,
  requestId = randomUUID(),
) {
  check(services.synthetic);
  return mutate(
    pool,
    services,
    id,
    { id: "pilot-clock", role: "worker" },
    { kind: "clock", requestId },
    "worker",
    async (ctx) => {
      const { c } = ctx;
      check(c.synthetic);
      const target = time ?? ctx.now;
      check(
        Number.isFinite(target) &&
          target >= ctx.now &&
          target < Date.UTC(2028, 11, 1),
        "Advance within the local calendar.",
      );
      const previousPayment = c.data.local?.payment;
      await change?.(ctx);
      const outcome = c.data.local?.payment;
      // A result selected at the destination time did not exist on intervening days.
      if (previousPayment === "unknown" && c.data.local)
        c.data.local.payment = previousPayment;
      // Visit intervening daily runs on a long clock jump.
      while (ctx.now + DAY < target) {
        ctx.now += DAY;
        await due(ctx);
      }
      if (c.data.local && previousPayment === "unknown")
        c.data.local.payment = outcome;
      ctx.now = target;
      c.clock_at = new Date(target);
      await due(ctx);
      return { through: target };
    },
  );
}
