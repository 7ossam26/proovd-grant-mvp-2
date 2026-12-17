import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  availability,
  DAY,
  check,
  type Campaign,
  type Context,
} from "./kernel.js";
import {
  task,
  agree,
  field,
  choice,
  lines,
  email,
  type Task,
} from "./pages.js";
import { termsLinks } from "./policies.js";

declare module "./kernel.js" {
  interface Answers {
    prior?: { at: number; count: number };
  }
}
export function buyerKey(ctx: Context, address: string) {
  check(ctx.services.secret, "Matching unavailable.", 503);
  return createHmac("sha256", ctx.services.secret)
    .update("payer:v10:" + ctx.c.product_id + "|" + email.parse(address))
    .digest("hex");
}
export function importPage(): Task {
  return {
    ...task(
      "prior",
      "Has anyone paid for this product?",
      "Save Customers",
      [
        choice("mode", "Paying customers", [
          "No prior payers",
          "Import emails",
        ]),
        {
          ...field("addresses", "Purchase emails, one per line", "textarea"),
          when: ["mode", "Import emails"],
        },
        agree(
          "authorized",
          "I’m authorized to provide this information for private purchase matching.",
        ),
      ],
      "Only the first paid purchase can earn a campaign fee.",
    ),
    links: [termsLinks[2]],
  };
}
export async function importPayers(ctx: Context, v: unknown) {
  const { actor, c, db, ref, now } = ctx;
  check(actor.role === "founder" && actor.id === c.seller && c.data.offer);
  const data = z
    .discriminatedUnion("mode", [
      z
        .object({
          mode: z.literal("No prior payers"),
          authorized: z.literal(true),
        })
        .strict(),
      z
        .object({
          mode: z.literal("Import emails"),
          authorized: z.literal(true),
          addresses: lines.pipe(z.array(email).min(1)),
        })
        .strict(),
    ])
    .parse(v);
  const keys = [
    ...new Set(
      ("addresses" in data ? data.addresses : []).map((s) => buyerKey(ctx, s)),
    ),
  ];
  check(!c.data.prior || keys.length > 0, "Add one or more customers.");
  check(keys.length <= 5000, "Send up to 5,000 addresses at once.");
  await db.query(
    "select pg_advisory_xact_lock(hashtextextended(k,0)) from (select distinct k from unnest($1::text[]) k order by k) ordered",
    [keys],
  );
  await db.query(
    "insert into pilot_payers(product_id,buyer_key,source,reference,paid_at) select $1,k,'import',$2,$3 from unnest($4::text[]) k on conflict(product_id,buyer_key) do update set corrected=false,reference=excluded.reference,paid_at=excluded.paid_at where pilot_payers.corrected",
    [c.product_id, ref, new Date(now), keys],
  );
  c.data.prior = { at: now, count: keys.length };
  return c.data.prior;
}
export async function firstEligible(ctx: Context, key: string) {
  await ctx.db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
    key,
  ]);
  return !(
    await ctx.db.query(
      "select 1 from pilot_payers where product_id=$1 and buyer_key=$2 and not corrected union all select 1 from pilot_orders where product_id=$1 and buyer_key=$2 and paid_at is not null limit 1",
      [ctx.c.product_id, key],
    )
  ).rowCount;
}
export async function recordFirst(ctx: Context, key: string, order: string) {
  return !!(
    await ctx.db.query(
      "insert into pilot_payers(product_id,buyer_key,source,reference,paid_at) values($1,$2,'payment',$3,$4) on conflict(product_id,buyer_key) do update set corrected=false,source=excluded.source,reference=excluded.reference,paid_at=excluded.paid_at where pilot_payers.corrected",
      [ctx.c.product_id, key, order, new Date(ctx.now)],
    )
  ).rowCount;
}
type Placement = {
  id: string;
  code: string;
  creator: string;
  address: string;
  click?: number;
  sequence?: bigint;
  authorized: number;
  invalidated?: number;
};
export function credit(
  c: Campaign,
  now: number,
  code: string,
  placements: Placement[],
  buyer: string,
) {
  if (!availability(c, now).referral) return;
  const valid = placements.filter(
    (p) =>
      p.authorized <= now &&
      p.creator !== c.seller &&
      p.address.trim().toLowerCase() !== buyer.trim().toLowerCase(),
  );
  const entered =
    !c.data.promotionStop &&
    valid.find(
      (p) =>
        (!p.invalidated || p.invalidated > now) &&
        p.code &&
        p.code === code.trim().toUpperCase(),
    );
  if (entered)
    return { creator: entered.creator, placement: entered.id, method: "code" };
  const last = valid
    .filter(
      (p) =>
        p.click !== undefined &&
        (!p.invalidated || p.click < p.invalidated) &&
        (!c.data.promotionStop || p.click < c.data.promotionStop) &&
        p.click >= p.authorized &&
        p.click >= c.data.firstAt! &&
        now >= p.click &&
        now - p.click <= 30 * DAY,
    )
    .sort(
      (a, b) =>
        b.click! - a.click! || Number((b.sequence ?? 0n) - (a.sequence ?? 0n)),
    )[0];
  return (
    last && {
      creator: last.creator,
      placement: last.id,
      method: "click",
      at: last.click,
    }
  );
}
export async function click(ctx: Context, code: string, browserKey: string) {
  const { c, db, now } = ctx;
  if (c.data.promotionStop || !availability(c, now).referral) return false;
  const result = await db.query(
    "insert into pilot_clicks(id,placement_id,browser_key,clicked_at) select $1,id,$2,$3 from pilot_placements where campaign_id=$4 and code=$5 and authorized_at<=$3 and invalidated_at is null",
    [randomUUID(), browserKey, new Date(now), c.id, code.trim().toUpperCase()],
  );
  return !!result.rowCount;
}
export async function attribution(
  ctx: Context,
  code: string,
  browserKey: string,
  address: string,
) {
  const { c, db, now } = ctx;
  const rows = (
    await db.query(
      `select p.*,u.email,k.clicked_at as clicked,k.click_sequence
     from pilot_placements p join "user" u on u.id=p.creator
     left join lateral (
       select clicked_at, click_sequence from pilot_clicks
       where placement_id=p.id and browser_key=$2 and clicked_at<=$3
       order by clicked_at desc, click_sequence desc limit 1
     ) k on true where p.campaign_id=$1`,
      [c.id, browserKey, new Date(now)],
    )
  ).rows;
  return credit(
    c,
    now,
    code,
    rows.map((p) => ({
      id: p.id,
      code: p.code,
      creator: p.creator,
      address: p.email,
      authorized: p.authorized_at.getTime(),
      invalidated: p.invalidated_at?.getTime(),
      click: p.clicked?.getTime(),
      sequence: BigInt(p.click_sequence ?? 0),
    })),
    address,
  );
}

export async function matchingTasks(ctx: Context): Promise<Task[]> {
  const { c, actor, db } = ctx,
    a = c.data;
  if (!a.prior || !a.offer) return [];
  if (actor.role === "founder" && actor.id === c.seller) {
    const add = importPage();
    return [
      {
        ...add,
        kind: "addPayers",
        title: "Add previous customers",
        button: "Add Customers",
        hint:
          "Last submission · " +
          a.prior.count +
          " unique addresses. Additions never replace earlier payments.",
        fields: add
          .fields!.filter((f) => f.key !== "mode")
          .map((f) => ({ ...f, when: undefined })),
      },
      task(
        "payerCorrection",
        "Correct a customer import",
        "Request Review",
        [
          field("address", "Mistakenly imported purchase email", "email"),
          agree("authorized", "I’m authorized to request this correction."),
        ],
        "We’ll check the original import privately. Completed payments always count.",
      ),
    ];
  }
  if (actor.role !== "admin" || actor.id !== a.reviewer) return [];
  const rows = await db.query(
    "select id,reported_at from pilot_match_reviews where campaign_id=$1 and reviewed_at is null order by reported_at",
    [c.id],
  );
  return rows.rows.map((r) =>
    task(
      "matchReview-" + r.id,
      "Review import correction",
      "Record Decision",
      [
        choice("decision", "Original import", ["Correct", "Retain"]),
        field("evidence", "Restricted case reference"),
        agree(
          "verified",
          "I checked the original import and payment history with the seller.",
        ),
      ],
      "Request " + r.id + " · " + new Date(r.reported_at).toISOString(),
    ),
  );
}
export async function matchCorrection(ctx: Context, kind: string, v: unknown) {
  const { actor, c, now, ref, services, db } = ctx;
  const reviewer = c.data.reviewer;
  check(reviewer && c.data.prior && c.data.offer);
  if (kind === "payerCorrection") {
    check(actor.role === "founder" && actor.id === c.seller);
    const body = z
      .object({ address: email, authorized: z.literal(true) })
      .strict()
      .parse(v);
    await db.query(
      "insert into pilot_match_reviews(id,campaign_id,product_id,buyer_key,reported_by,reported_at) values($1,$2,$3,$4,$5,$6)",
      [
        ref,
        c.id,
        c.product_id,
        buyerKey(ctx, body.address),
        actor.id,
        new Date(now),
      ],
    );
    await services.notify(
      db,
      reviewer,
      "match correction",
      ref,
      "Check the original import with the seller for case " + ref,
    );
    await services.notify(
      db,
      c.seller,
      "match request",
      ref,
      "Correction request " +
        ref +
        " received. Keep your original records for review.",
    );
    return { requested: ref };
  }
  check(actor.role === "admin" && actor.id === reviewer);
  const body = z
    .object({
      decision: z.enum(["Correct", "Retain"]),
      evidence: z.string().regex(/^[a-zA-Z0-9_-]{3,100}$/),
      verified: z.literal(true),
    })
    .strict()
    .parse(v);
  const id = z.string().uuid().parse(kind.slice("matchReview-".length));
  const request = (
    await db.query(
      "select * from pilot_match_reviews where id=$1 and campaign_id=$2 and product_id=$3 and reviewed_at is null for update",
      [id, c.id, c.product_id],
    )
  ).rows[0];
  check(request && request.reported_by !== actor.id);
  const key = request.buyer_key;
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [key]);
  const approved = body.decision === "Correct";
  const old = approved
    ? (
        await db.query(
          `update pilot_payers set corrected=true where product_id=$1 and buyer_key=$2 and source='import' and not corrected and paid_at<=$3
 and not exists(select 1 from pilot_orders where product_id=$1 and buyer_key=$2 and (paid_at is not null or state='unknown')) returning reference`,
          [c.product_id, key, request.reported_at],
        )
      ).rows[0]
    : undefined;
  await db.query(
    "update pilot_match_reviews set reviewed_by=$2,reviewed_at=$3,accepted=$4,previous_reference=$5 where id=$1",
    [id, actor.id, new Date(now), approved, old?.reference ?? null],
  );
  await services.notify(
    db,
    c.seller,
    "match review",
    id,
    "Review finished for " +
      id +
      ". " +
      (approved
        ? "Requested correction authorized for eligible imports only."
        : "Records retained.") +
      " Payment history is preserved. Contact support to appeal.",
  );
  return { id, approved, evidence: body.evidence };
}
