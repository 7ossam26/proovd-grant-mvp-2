import { pauseSales, clearPause } from "./kernel.js";
import { disconnect } from "./exit.js";
import { isDeepStrictEqual } from "node:util";
import type { Pool } from "pg";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { StripeGateway } from "../payments/stripe-client.js";
import { check, mutate, type Context } from "./kernel.js";
import {
  servicesFor,
  choice,
  task,
  field,
  agree,
  answer,
  type Task,
} from "./pages.js";
import { digest, snapshot } from "./policies.js";

const connect = "Connect my Stripe account",
  create = "Create a Stripe account";
const tax = z.object({
  location: answer.refine(
    (s) =>
      /\b(?:US|USA|United States)\b/i.test(s) ||
      /^(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/.test(
        s,
      ),
  ),
  classification: answer,
  registrations: answer,
  exemptions: answer,
  taxOwner: z.enum(["Founder", "Proovd", "Needs review"]),
});
const form = tax
  .extend({
    route: z.enum([connect, create]),
    entity: z.enum(["Individual", "Business"]),
    eligible: z.literal(true),
    authority: z.literal(true),
    provider: z.literal(true),
  })
  .strict();
export function sellerFacts(raw: unknown) {
  const shape = z.object({
    id: z.string(),
    country: z.string(),
    details_submitted: z.boolean(),
    charges_enabled: z.boolean(),
    payouts_enabled: z.boolean(),
    controller: z.object({ losses: z.object({ payments: z.string() }) }),
  });
  const parsed = shape.safeParse(raw);
  if (!parsed.success) return { ready: false, reason: "Verification pending" };
  const a = parsed.data;
  const ready =
    a.country === "US" &&
    a.details_submitted &&
    a.charges_enabled &&
    a.payouts_enabled &&
    a.controller.losses.payments === "stripe";
  return {
    ...a,
    ready,
    reason: ready
      ? "Stripe ready"
      : a.country !== "US"
        ? "US accounts only"
        : a.controller.losses.payments !== "stripe"
          ? "Stripe must cover payment losses."
          : "Finish Stripe setup",
  };
}
export type SellerFacts = ReturnType<typeof sellerFacts>;
declare module "./kernel.js" {
  interface Answers {
    sellerSimulation?: string;
    taxReview?: { details: z.infer<typeof tax>; by: string; at: number };
    sellerSetup?: z.infer<typeof form>;
    sellerCheck?: SellerFacts & { at: number };
  }
}
export function sellerPage(ctx: Context) {
  const a = ctx.c.data,
    s = a.sellerSetup;
  return {
    ...task(
      "connect",
      a.sellerCheck?.reason ?? "How would you like to get paid?",
      s ? "Refresh Status" : "Continue to Stripe",
      [
        choice("route", "Stripe", [connect, create], s?.route),
        choice("entity", "Seller", ["Individual", "Business"], s?.entity),
        field("location", "US business location", "text", s?.location),
        field(
          "classification",
          "Product tax classification",
          "text",
          s?.classification,
        ),
        field(
          "registrations",
          "Tax registrations and presence",
          "text",
          s?.registrations,
        ),
        field("exemptions", "Exemptions", "text", s?.exemptions),
        choice(
          "taxOwner",
          "Tax collection",
          ["Founder", "Proovd", "Needs review"],
          s?.taxOwner,
        ),
        agree(
          "eligible",
          "I’m at least 18, based in the US, legally able to contract and have the rights to sell this product.",
        ),
        agree(
          "authority",
          "I own this account. I authorize sharing verification and payment data with Stripe and managing checkout, fees, referral reconciliation, cancellations, refunds and disputes for this campaign only.",
        ),
        agree(
          "provider",
          "I accept the Stripe Connected Account Agreement and Stripe Services Agreement.",
        ),
      ],
      "No listing payment is due here. Include US and your state in the location.",
    ),
    links: [
      {
        label: "Stripe Connected Account Agreement",
        url: "https://stripe.com/connect-account/legal",
      },
      {
        label: "Stripe Services Agreement",
        url: "https://stripe.com/legal/ssa",
      },
    ],
  };
}
export function simulatedSeller(id: string, status = "verified") {
  return {
    id,
    country: status === "unsupported" ? "CA" : "US",
    details_submitted: status !== "pending",
    charges_enabled: status === "verified",
    payouts_enabled: status === "verified",
    controller: {
      losses: { payments: status === "mismatch" ? "application" : "stripe" },
    },
  };
}
export async function refreshSeller(ctx: Context, raw: unknown) {
  const { c, db, now } = ctx;
  const account = (
    await db.query(
      "select * from pilot_accounts where campaign_id=$1 for update",
      [c.id],
    )
  ).rows[0];
  check(
    account &&
      account.owner_id === c.seller &&
      c.synthetic === (account.mode === "synthetic"),
    "Wrong account.",
    403,
  );
  const observed = z.object({ id: z.string() }).safeParse(raw);
  check(
    !observed.success || observed.data.id === account.account_ref,
    "Wrong account.",
    403,
  );
  const facts = sellerFacts(c.data.disconnected ? null : raw);
  check(
    !("id" in facts) || facts.id === account.account_ref,
    "Wrong account.",
    403,
  );
  const previous = c.data.sellerCheck;
  const updated = { ...facts, id: account.account_ref as string };
  if (
    !previous ||
    !isDeepStrictEqual(previous, { ...updated, at: previous.at })
  ) {
    c.data.sellerCheck = { ...updated, at: now };
  }
  if (!facts.ready) pauseSales(c.data, "Seller verification required.");
  else clearPause(c.data, "Seller verification required.");
  await db.query(
    "update pilot_accounts set checked_at=$2,facts=$3 where campaign_id=$1",
    [c.id, new Date(now), facts],
  );
  return facts;
}
export async function connectSeller(ctx: Context, v: unknown) {
  const { c, db, services, actor, ref, now } = ctx;
  check(
    services.synthetic &&
      actor.role === "founder" &&
      c.data.allowance &&
      c.data.confirmed,
  );
  const details = form.parse(v);
  check(
    !c.data.sellerSetup ||
      (c.data.sellerSetup.route === details.route &&
        c.data.sellerSetup.entity === details.entity),
    "Use the original account or contact support.",
  );
  check(
    c.stage === "setup" && !c.data.attempt && !c.data.agreement,
    "Use seller status to reverify.",
  );
  const account = "local_" + digest(c.id + "|" + actor.id).slice(0, 24);
  await db.query(
    "insert into pilot_accounts(campaign_id,owner_id,request_id,route,mode,account_ref,created_at) values($1,$2,$3,$4,'synthetic',$5,$6) on conflict(campaign_id) do nothing",
    [c.id, actor.id, ref, details.route, account, new Date(now)],
  );
  c.data.sellerSetup = details;
  const facts = await refreshSeller(
    ctx,
    simulatedSeller(
      account,
      c.data.sellerSimulation ?? (c.data.sellerCheck ? "verified" : "pending"),
    ),
  );
  if (details.taxOwner === "Needs review" && c.data.reviewer) {
    c.data.taxReview = { details: tax.parse(details), by: actor.id, at: now };
    await services.notify(
      db,
      c.data.reviewer,
      "tax review",
      ref,
      "Confirm tax responsibility for " + c.id,
    );
  } else delete c.data.taxReview;
  return snapshot(ctx, "seller", {
    details,
    facts,
    at: now,
    mode: "synthetic",
  });
}

// Takes the application's guarded gateway. No client-supplied account id or return URL.
export async function beginHosted(
  ctx: Context,
  gateway: StripeGateway,
  clientId: string,
  base: string,
  route: string,
) {
  const { actor, c, db, now, ref } = ctx;
  check(
    !c.synthetic &&
      actor.role === "founder" &&
      actor.id === c.seller &&
      c.data.allowance &&
      [connect, create].includes(route),
  );
  const old = (
    await db.query(
      "select * from pilot_accounts where campaign_id=$1 for update",
      [c.id],
    )
  ).rows[0];
  check(
    !old ||
      (old.owner_id === actor.id &&
        old.route === route &&
        old.mode === gateway.mode),
    "Account unavailable.",
    403,
  );
  if (old?.account_ref && route === connect) {
    await refreshSeller(ctx, await gateway.retrieveAccount(old.account_ref));
    return null;
  }
  const state = randomBytes(32).toString("hex");
  const account =
    route === create
      ? (old?.account_ref ??
        (await gateway.createConnectedAccount({
          role: "founder_seller",
          country: "US",
          pilot: { idempotencyKey: ref },
        })))
      : null;
  await db.query(
    "insert into pilot_accounts(campaign_id,owner_id,request_id,route,mode,account_ref,state_digest,created_at) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(campaign_id) do update set state_digest=excluded.state_digest,created_at=excluded.created_at,request_id=excluded.request_id",
    [
      c.id,
      actor.id,
      ref,
      route,
      gateway.mode,
      account,
      digest(state),
      new Date(now),
    ],
  );
  const callback = base + "/api/founder/pilot/" + c.id + "/return";
  if (account)
    return (
      await gateway.createAccountLink({
        accountId: account,
        returnUrl: callback + "?state=" + state,
        refreshUrl: base + "/pilot/founder/" + c.id,
      })
    ).url;
  return (
    "https://connect.stripe.com/oauth/authorize?" +
    new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      scope: "read_write",
      redirect_uri: callback,
      state,
    })
  );
}
export async function finishHosted(
  ctx: Context,
  gateway: StripeGateway,
  state: string,
  code?: string,
) {
  const { c, actor, db, now } = ctx;
  check(!c.synthetic && actor.role === "founder" && actor.id === c.seller);
  const row = (
    await db.query(
      "update pilot_accounts set state_digest=null where campaign_id=$1 and owner_id=$2 and state_digest=$3 and mode=$4 and created_at>$5 returning *",
      [c.id, actor.id, digest(state), gateway.mode, new Date(now - 30 * 60000)],
    )
  ).rows[0];
  check(row, "Expired return.", 403);
  let account = row.account_ref;
  if (!account) {
    check(code && row.route === connect);
    account = await gateway.createConnectedAccount({
      role: "founder_seller",
      country: "US",
      pilot: { idempotencyKey: row.request_id, authorizationCode: code },
    });
    await db.query("select pg_advisory_xact_lock(hashtext($1))", [account]);
    const conflict = await db.query(
      "select campaign_id from pilot_accounts where mode=$1 and account_ref=$2 and owner_id<>$3",
      [gateway.mode, account, actor.id],
    );
    check(!conflict.rowCount, "This Stripe account is already linked.", 403);
    await db.query(
      "update pilot_accounts set account_ref=$2 where campaign_id=$1",
      [c.id, account],
    );
  }
  return refreshSeller(ctx, await gateway.retrieveAccount(account));
}

export const simulatedStatuses = [
  "verified",
  "pending",
  "unsupported",
  "mismatch",
  "disabled",
] as const;
export async function simulateAccountEvent(ctx: Context, status: string) {
  const { c, db } = ctx;
  check(c.synthetic && ctx.actor.role === "worker");
  const desired = z.enum(simulatedStatuses).parse(status);
  c.data.sellerSimulation = desired;
  const row = (
    await db.query(
      "select account_ref from pilot_accounts where campaign_id=$1 and mode='synthetic'",
      [c.id],
    )
  ).rows[0];
  if (row) await refreshSeller(ctx, simulatedSeller(row.account_ref, desired));
}
export async function sellerEvent(
  pool: Pool,
  gateway: StripeGateway,
  account: string,
  event: string,
  removed: boolean,
) {
  const rows = await pool.query(
    "select campaign_id from pilot_accounts where mode=$1 and account_ref=$2",
    [gateway.mode, account],
  );
  for (const { campaign_id: id } of rows.rows) {
    const request = digest("account|" + event + "|" + id)
      .slice(0, 32)
      .replace(
        /^(........)(....)(....)(....)(............)$/,
        "$1-$2-$3-$4-$5",
      );
    await mutate(
      pool,
      servicesFor(false),
      id,
      { role: "worker", id: "stripe" },
      { kind: removed ? "deauthorization" : "capability", requestId: request },
      "worker",
      async (ctx) => {
        const raw = removed ? null : await gateway.retrieveAccount(account);
        const result = await refreshSeller(
          ctx,
          raw?.id === account ? raw : null,
        );
        if (removed) await disconnect(ctx);
        if (!result.ready)
          await ctx.services.notify(
            ctx.db,
            ctx.c.seller,
            "account verification",
            event + "-" + id,
            "Verify your seller account. New sales are paused.",
          );
        return {
          account,
          event,
          mode: gateway.mode,
          ready: result.ready,
          at: ctx.now,
        };
      },
    );
  }
}
export function sellerTasks(ctx: Context): Task[] {
  const { c, actor } = ctx,
    a = c.data,
    s = a.sellerSetup;
  if (!s || !a.sellerCheck || !a.allowance) return [];
  if (actor.role === "admin" && actor.id === a.reviewer && a.taxReview) {
    const t = a.taxReview.details;
    return [
      {
        ...task("resolveTax", "Review tax responsibility", "Confirm review", [
          choice("owner", "Who collects?", ["Founder", "Proovd"]),
          field("evidence", "Restricted evidence reference"),
          agree(
            "review",
            "I checked collection, reporting, remittance and exemptions with the seller.",
          ),
        ]),
        details: [
          t.location,
          t.classification,
          t.registrations,
          t.exemptions,
          t.taxOwner,
        ],
      },
    ];
  }
  if (
    actor.role !== "founder" ||
    c.stage === "archived" ||
    c.stage === "closed"
  )
    return [];
  const result: Task[] = [
    {
      ...task(
        "sellerStatus",
        a.sellerCheck.reason,
        "Refresh Status",
        [],
        a.taxReview
          ? "Tax review pending."
          : "Account verification is separate from campaign approval.",
      ),
      details: [s.route, new Date(a.sellerCheck.at).toISOString(), s.taxOwner],
    },
  ];
  if (!a.taxReview && (c.stage !== "setup" || (!a.agreement && !a.attempt))) {
    result.push(
      task(
        "changeTax",
        "Update tax details",
        "Send for Review",
        sellerPage(ctx).fields!.filter((f) =>
          [
            "location",
            "classification",
            "registrations",
            "exemptions",
            "taxOwner",
          ].includes(f.key),
        ),
      ),
    );
  }
  return result;
}
export async function sellerAction(
  ctx: Context,
  kind: string,
  v: unknown,
  gateway?: StripeGateway,
) {
  const { actor, c, services, db, now, ref } = ctx,
    a = c.data;
  check(a.sellerSetup && a.reviewer);
  if (kind === "sellerStatus") {
    check(actor.role === "founder" && actor.id === c.seller);
    const row = (
      await db.query(
        "select account_ref,mode from pilot_accounts where campaign_id=$1 and owner_id=$2",
        [c.id, actor.id],
      )
    ).rows[0];
    check(row?.account_ref);
    const raw = c.synthetic
      ? simulatedSeller(row.account_ref, a.sellerSimulation ?? "verified")
      : gateway?.mode === row.mode
        ? await gateway!.retrieveAccount(row.account_ref)
        : null;
    const facts = await refreshSeller(ctx, raw);
    return snapshot(ctx, "seller check", { facts, mode: row.mode, at: now });
  }
  if (kind === "changeTax") {
    check(actor.role === "founder" && actor.id === c.seller && !a.taxReview);
    const details = tax.strict().parse(v);
    a.taxReview = { details, by: actor.id, at: now };
    await services.notify(
      db,
      a.reviewer,
      "tax review",
      ref,
      "Review changed tax facts for " + c.id,
    );
    return snapshot(ctx, "tax change", a.taxReview);
  }
  check(
    kind === "resolveTax" &&
      actor.role === "admin" &&
      actor.id === a.reviewer &&
      a.taxReview,
  );
  const review = z
    .object({
      owner: z.enum(["Founder", "Proovd"]),
      evidence: answer,
      review: z.literal(true),
    })
    .strict()
    .parse(v);
  const pending = a.taxReview;
  a.sellerSetup = {
    ...a.sellerSetup,
    ...pending.details,
    taxOwner: review.owner,
  };
  delete a.taxReview;
  await services.notify(
    db,
    c.seller,
    "tax reviewed",
    ref,
    "Collection responsibility confirmed for " + c.name + " · " + review.owner,
  );
  return snapshot(ctx, "tax review", { ...review, pending, at: now });
}
export async function requestHosted(
  ctx: Context,
  gateway: StripeGateway,
  clientId: string,
  base: string,
  values: unknown,
) {
  const details = form.parse(values),
    a = ctx.c.data;
  check(
    !ctx.c.synthetic &&
      !a.disconnected &&
      a.confirmed &&
      a.allowance &&
      ctx.c.stage === "setup" &&
      !a.attempt,
  );
  const link = await beginHosted(ctx, gateway, clientId, base, details.route);
  a.sellerSetup = details;
  if (details.taxOwner === "Needs review") {
    check(a.reviewer);
    a.taxReview = {
      details: tax.parse(details),
      by: ctx.actor.id,
      at: ctx.now,
    };
    await ctx.services.notify(
      ctx.db,
      a.reviewer,
      "tax review",
      ctx.ref,
      "Confirm tax responsibility for " + ctx.c.id,
    );
  } else delete a.taxReview;
  await snapshot(ctx, "seller authorization", {
    details,
    mode: gateway.mode,
    at: ctx.now,
  });
  return link;
}
