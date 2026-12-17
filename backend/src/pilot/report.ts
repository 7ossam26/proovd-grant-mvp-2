import { bonusAt } from "./rights.js";
import { randomUUID } from "node:crypto";
import { check, availability, DAY, months, type Context } from "./kernel.js";
import { contact, type Order } from "./checkout.js";
import { business, iso } from "./cases.js";
import { money } from "./offers.js";
import { task, choice, field, answer, agree, type Task } from "./pages.js";
import { mine } from "./partners.js";
export async function customers(ctx: Context) {
  const { db, c, actor, now } = ctx,
    a = c.data;
  check(
    (actor.role === "founder" && actor.id === c.seller) ||
      (actor.role === "admin" && actor.id === a.reviewer),
    "Unavailable.",
    404,
  );
  const hidden = !a.until || now < a.until || c.stage === "replacement";
  const list = (
    await db.query<Order>(
      "select * from pilot_orders where campaign_id=$1 and state='paid' order by paid_at desc",
      [c.id],
    )
  ).rows;
  return list.map((o) => ({
    order: o.id,
    paid: o.paid_at!.toISOString(),
    plan: o.data.plan.name,
    status: o.data.delivery,
    marketing: o.data.marketing,
    email: hidden ? undefined : contact(ctx, o).email,
  }));
}
export async function csv(ctx: Context) {
  const list = await customers(ctx);
  const encode = (x: unknown) =>
    '"' +
    String(x ?? "")
      .replace(/^(?=\s*[=+@-])/, "'")
      .replaceAll('"', '""') +
    '"';
  await ctx.db.query("insert into pilot_exports values($1,$2,$3,$4,$5)", [
    randomUUID(),
    ctx.c.id,
    ctx.actor.id,
    new Date(ctx.now),
    list.length,
  ]);
  return [
    "Order,Paid,Plan,Access,Marketing,Email",
    ...list.map((r) => Object.values(r).map(encode).join(",")),
  ].join("\r\n");
}
export async function report(ctx: Context) {
  const { db, c, actor, now } = ctx,
    a = c.data;
  if (
    (actor.role === "admin" && actor.id !== a.reviewer) ||
    !a.readyAt ||
    (actor.role === "creator" && !mine(ctx)?.accepted)
  )
    return;
  const { exclusive, cutoff } = availability(c, now);
  const dates = [
    "Ready · " + iso(a.readyAt),
    a.firstAt
      ? "First submission · " + iso(a.firstAt)
      : "First post due · " + iso(a.readyAt + 7 * DAY),
    c.stage === "replacement"
      ? "Direct sales allowed. Replacement due " + iso(a.removedAt! + 7 * DAY)
      : a.until
        ? "Public end · " + iso(a.until)
        : "",
    cutoff ? "Referral end · " + iso(cutoff) : "",
    actor.role === "creator"
      ? "Eligible first payments · 50% base + " +
        bonusAt(c, actor.id, now) +
        " bonus points. No renewal commission."
      : "",
    exclusive
      ? "Route public purchases and founder promotions through Proovd until " +
        iso(a.until!) +
        "."
      : c.stage === "replacement" || c.stage === "ready"
        ? "Direct sales are permitted until an approved post starts the launch."
        : "",
    a.disconnected
      ? "Seller disconnected. Original checkout closed. Support and prior credit continue."
      : "",
    a.platformNotice
      ? "Platform closure notice · " + iso(a.platformNotice)
      : "",
    ...(actor.role === "creator"
      ? []
      : [a.paused, ...(a.additionalPauses ?? [])].map((x) => x ?? "")),
    a.withdrawal ? "Withdrawal · " + iso(a.withdrawal.at) : "",
    a.listingRefund ? "Listing refund · " + money(a.listingRefund.amount) : "",
  ].filter(Boolean);
  const creator = actor.role === "creator";
  const clicks = (
    await db.query(
      "select clicked_at from pilot_clicks k join pilot_placements p on k.placement_id=p.id where p.campaign_id=$1 and ($2::text is null or p.creator=$2)",
      [c.id, creator ? actor.id : null],
    )
  ).rows.map((r) => r.clicked_at.getTime());
  const sales = (
    await db.query(
      `select p.id,p.occurred_at,p.subtotal,p.tax,coalesce((i.data->>'paid')::integer,p.fee) fee,p.processing,p.period,p.evidence->>'collector' as collector,p.creator is not null as referred,
 coalesce((select sum(amount) from pilot_refunds r where r.payment=p.id and r.posted is not null),0) returned,
 coalesce((select sum(credit) from pilot_adjustments v where v.payment=p.id),0) credit
 from pilot_payments p join pilot_orders o on p.order_id=o.id left join pilot_invoices i on i.reference=p.provider_id and i.campaign=o.campaign_id where o.campaign_id=$1 and p.status='paid' and ($2::text is null or p.creator=$2) order by occurred_at desc`,
      [c.id, creator ? actor.id : null],
    )
  ).rows;
  const entries = sales.map((r) => r.occurred_at.getTime());
  const posts = (a.posts ?? [])
    .filter(
      (p) => p.submitted && !p.removed && (!creator || actor.id === p.creator),
    )
    .map((p) => ({ channel: p.body.channel, url: p.url }));
  const shared = { dates, posts, clicks, entries, now };
  if (creator) {
    const items = (
      await db.query(
        "select * from pilot_commissions where campaign=$1 and creator=$2",
        [c.id, actor.id],
      )
    ).rows;
    return {
      ...shared,
      totals: {
        Earned: items.reduce((n, x) => n + x.amount - (x.data.deduct ?? 0), 0),
        Available: items.reduce(
          (n, x) =>
            n +
            (x.data.available
              ? (x.data.netSent ?? x.amount - (x.data.deduct ?? 0))
              : 0),
          0,
        ),
      },
    };
  }
  const sum = (key: string) => sales.reduce((n, x) => n + Number(x[key]), 0);
  const gross = sum("subtotal"),
    tax = sum("tax"),
    collectedByPlatform = sales.reduce(
      (value, r) =>
        value +
        (r.collector === "Proovd"
          ? r.tax -
            Math.round((r.tax * Number(r.returned)) / (r.subtotal + r.tax))
          : 0),
      0,
    ),
    fees = sum("fee"),
    costs = sum("processing"),
    refunds = sum("returned"),
    credits =
      sum("credit") + (a.findings ?? []).reduce((n, f) => n + f.credit, 0);
  const rows = await customers(ctx);
  const answers = (
    await db.query(
      "select data->>'feedback' answer from pilot_orders where campaign_id=$1 and state='paid' and data ? 'feedback'",
      [c.id],
    )
  ).rows;
  return {
    ...shared,
    avatar: actor.role === "founder" ? a.profile?.avatar : undefined,
    totals: {
      "Your share":
        gross + tax - collectedByPlatform - fees - costs - refunds + credits,
      ...(collectedByPlatform
        ? { "Proovd tax after refunds": collectedByPlatform }
        : {}),
      "Before tax": gross,
      Tax: tax,
      Fees: fees,
      Costs: costs,
      Refunds: refunds,
      Credits: credits,
    },
    rows,
    answers: answers.map((r) => r.answer.replace(/\S+@\S+/g, "[private]")),
    history: sales.map(
      (p) =>
        p.id +
        " · " +
        iso(p.occurred_at.getTime()) +
        " · " +
        (p.period ? "Renewal" : p.referred ? "Referred" : "Direct") +
        " · " +
        money(p.subtotal) +
        " + " +
        money(p.tax) +
        " tax",
    ),
  };
}
type Operation = {
  id: string;
  opened: number;
  kind: string;
  reference: string;
  owner: string;
  deadline: number;
  log: string[];
  removed?: number;
  location?: string;
  restore?: number;
  delivered?: number;
  cure?: number;
  failed?: boolean;
  exception?: string;
  response?: number;
  technical?: number;
  repeat?: number;
  notification?: number;
  reviewed?: number;
  preserve?: number;
  done?: number;
};
declare module "./kernel.js" {
  interface Answers {
    operations?: Operation[];
    preferences?: Record<string, boolean>;
  }
}
import { terms as noticeTerms } from "./revision10.js";
export const californiaSignup = "California signup notice";
export const californiaAnnual = "California annual notice";
const california = (kind: string) =>
  kind === californiaSignup || kind === californiaAnnual;
export const providerPhoneMissing = noticeTerms.includes(
  "[insert active business phone]",
);
export function juneDeadline(now: number) {
  const year = new Date(now).getUTCFullYear();
  return Date.UTC(
    year + (now >= Date.UTC(year, 6, 1) ? 1 : 0),
    5,
    30,
    23,
    59,
    59,
    999,
  );
}
const types = [
  californiaSignup,
  californiaAnnual,
  "Privacy",
  "Security incident",
  "Copyright",
  "Legal notice",
  "Abuse",
  "Account closure",
  "Pay dispute",
  "Eligibility review",
  "Publication review",
  "Promotion review",
  "Confidentiality",
  "Handoff review",
  "Third-party claim",
  "Service interruption",
  "Material amendment",
  "Remediable breach",
];
export function operations(ctx: Context) {
  const { actor, c } = ctx;
  const tasks: Task[] = [];
  if (actor.role === "admin") {
    tasks.push(
      task("ops", "Open restricted case", "Record Intake", [
        choice("type", "Type", types),
        field("reference", "Private evidence reference"),
        {
          ...field("location", "Work, disputed items and location reference"),
          when: ["type", "Copyright"],
        },
        {
          ...agree(
            "signedNotice",
            "Signed notice includes contact details, good faith, accuracy, authority and penalty-of-perjury statements.",
          ),
          when: ["type", "Copyright"],
        },
        field("owner", "Assigned owner"),
        agree(
          "verified",
          "I checked the required fields and authority against the Terms.",
        ),
      ]),
    );
    for (const record of c.data.operations ?? []) {
      tasks.push({
        ...task(
          "ops-" + record.id,
          record.kind + " · " + record.reference,
          record.done ? undefined : "Save Action",
          [
            choice("action", "Action", [
              ...(record.kind === "Copyright"
                ? [
                    "Removal and provider notice",
                    "Counter-notice",
                    "Court exception",
                    "Review repeat infringement",
                    "Record technical measures",
                    "Restore",
                  ]
                : []),
              ...([
                californiaSignup,
                californiaAnnual,
                "Legal notice",
                "Remediable breach",
                "Material amendment",
              ].includes(record.kind)
                ? ["Delivery evidenced"]
                : []),
              ...(record.kind === "Privacy"
                ? [
                    "Verify identity",
                    "Preserve required evidence",
                    "Record deletion",
                    "Review transfer",
                  ]
                : []),
              ...(record.kind === "Security incident"
                ? ["Notify affected parties", "Record containment"]
                : []),
              ...(record.kind === "Confidentiality"
                ? ["Record exception", "Restrict access"]
                : []),
              ...(record.kind === "Promotion review"
                ? ["Withhold promotion", "Check email", "Check call or text"]
                : []),
              ...(record.kind === "Publication review"
                ? ["Withhold results", "Verify anonymous aggregate"]
                : []),
              ...(record.kind === "Abuse"
                ? [
                    "Explain direct loss",
                    "Record response",
                    "Review apportioned loss",
                  ]
                : []),
              ...(record.kind === "Third-party claim"
                ? [
                    "Notify defense",
                    "Record counsel",
                    "Check responsibility",
                    "Record written consent",
                    "Record objection",
                  ]
                : []),
              ...(record.kind === "Service interruption"
                ? ["Explain impact", "Record alternative", "Resume service"]
                : []),
              "Delivery failed",
              "Retry",
              "Respond",
              "Resolve",
            ]),
            field("proof", "Evidence and decision"),
            ...(record.kind === "Promotion review"
              ? [
                  ...[
                    field("order", "Order reference"),
                    agree(
                      "sender",
                      "The sender and subject are accurate and the ad is identified.",
                    ),
                    agree(
                      "address",
                      "The postal address is valid and the unsubscribe link works.",
                    ),
                    agree(
                      "permission",
                      "I verified permission and the source of the audience.",
                    ),
                  ].map((item) => ({
                    ...item,
                    when: ["action", "Check email"] as [string, string],
                  })),
                  ...[
                    agree(
                      "approval",
                      "I verified advance written campaign approval.",
                    ),
                    agree(
                      "consent",
                      "I verified separate consent for this channel and recipient.",
                    ),
                  ].map((item) => ({
                    ...item,
                    when: ["action", "Check call or text"] as [string, string],
                  })),
                ]
              : []),
            ...(record.kind === "Publication review"
              ? [
                  {
                    ...agree(
                      "anonymous",
                      "I verified the period, scope, relationships, returns and payment status. No party, deal, order or customer can be identified.",
                    ),
                    when: ["action", "Verify anonymous aggregate"] as [
                      string,
                      string,
                    ],
                  },
                ]
              : []),
            ...(record.kind === "Abuse"
              ? [
                  {
                    ...field("direct", "Proven direct harm in cents", "number"),
                    when: ["action", "Review apportioned loss"] as [
                      string,
                      string,
                    ],
                  },
                  {
                    ...field(
                      "share",
                      "Business creator’s documented share in cents",
                      "number",
                    ),
                    when: ["action", "Review apportioned loss"] as [
                      string,
                      string,
                    ],
                  },
                  {
                    ...agree(
                      "verified",
                      "I verified material breach, business status, responsibility, response and applicable limits. No debit is authorized.",
                    ),
                    when: ["action", "Review apportioned loss"] as [
                      string,
                      string,
                    ],
                  },
                ]
              : []),
            ...(record.kind === "Copyright"
              ? [
                  {
                    ...agree(
                      "counter",
                      "I verified the signature, item, location, contacts, mistake under penalty of perjury, jurisdiction and service consent.",
                    ),
                    when: ["action", "Counter-notice"] as [string, string],
                  },
                ]
              : []),
          ],
        ),
        details: [
          record.owner,
          ...(record.kind === "Copyright"
            ? [noticeTerms.split(/\r?\n/)[426]]
            : []),
          ...(record.kind === "Confidentiality"
            ? [
                c.data.closed
                  ? "Ordinary protection through " +
                    iso(months(c.data.closed, 36))
                  : "Ordinary protection continues for three years after participation.",
                "Protect personal information, unreleased work, credentials and trade secrets as long as required. Preserve protected disclosures.",
              ]
            : []),
          ...(record.location ? [record.location] : []),
          ...(california(record.kind)
            ? [
                noticeTerms.split(/\r?\n/).slice(130, 135).join("\n"),
                "Verify name, address, telephone, provider charges and complaint information.",
                providerPhoneMissing
                  ? "Publication blocked. Obtain an active Proovd phone number."
                  : "Confirm provider contact details before delivery.",
              ]
            : []),
          "Opened " + iso(record.opened),
          "Review by " + iso(record.deadline),
          ...(record.cure ? ["Cure period ends " + iso(record.cure)] : []),
          ...record.log,
        ],
      });
    }
  } else if (c.data.receipt)
    tasks.push(
      task(
        "preferences",
        "Communication preferences",
        "Save Preferences",
        [
          {
            ...agree("marketing", "Send me product news by email."),
            optional: true,
            value: !!c.data.preferences?.[actor.id],
          },
        ],
        "Receipts and necessary notices continue.",
      ),
    );
  return tasks;
}
export async function opsAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { c, now, ref, actor, db, services } = ctx,
    a = c.data;
  if (k === "preferences") {
    a.preferences ??= {};
    a.preferences[actor.id] = v.marketing === true;
    return { marketing: v.marketing === true };
  }
  check(actor.role === "admin");
  // Before assignment, allow the initiating Admin to take ownership of
  // the required signup notices only. All further access is owner-scoped.
  if (
    !a.reviewer &&
    k === "ops" &&
    california(String(v.type)) &&
    v.owner === actor.id
  )
    a.reviewer = actor.id;
  check(actor.id === a.reviewer);
  if (k === "ops") {
    check(v.verified === true && types.includes(String(v.type)));
    if (v.type === "Copyright") check(v.signedNotice === true);
    a.operations ??= [];
    a.operations.push({
      id: ref,
      kind: String(v.type),
      location: v.type === "Copyright" ? answer.parse(v.location) : undefined,
      reference: answer.parse(v.reference),
      owner: answer.parse(v.owner),
      opened: now,
      deadline:
        v.type === californiaSignup
          ? now
          : v.type === californiaAnnual
            ? juneDeadline(now)
            : business(now, 10),
      log: [],
    });
    await services.notify(
      db,
      answer.parse(v.owner),
      "restricted intake",
      ref,
      "Review " + v.type + " · " + ref,
    );
    if (v.type === "Copyright")
      await services.notify(
        db,
        "support@proovd.co",
        "Copyright",
        ref,
        "Review signed copyright case " + ref,
      );
    return { case: ref };
  }
  const r = a.operations?.find((x) => x.id === k.slice(4));
  check(r && !r.done);
  const proof = answer.parse(v.proof),
    action = answer.parse(v.action);
  if (
    action === "Check email" ||
    action === "Check call or text" ||
    action === "Withhold promotion"
  ) {
    check(r.kind === "Promotion review");
    if (action === "Check email") {
      check(v.sender === true && v.address === true && v.permission === true);
      const order = answer.parse(v.order);
      check(
        (
          await db.query(
            "select 1 from pilot_orders where campaign_id=$1 and id::text=$2 and state='paid' and data->>'marketing'='true' and not (data ? 'closureRequest') for update",
            [c.id, order],
          )
        ).rowCount === 1,
        "No current email permission for this order.",
      );
      r.log.push(iso(now) + " · Email checks for order " + order);
    } else if (action === "Check call or text") {
      check(v.approval === true && v.consent === true);
    }
    // A review is evidence at this instant, never a reusable send authorization.
    r.reviewed = now;
  } else if (
    action === "Record technical measures" ||
    action === "Review repeat infringement"
  ) {
    check(r.kind === "Copyright" && r.removed);
    if (action === "Record technical measures") r.technical = now;
    else r.repeat = now;
  } else if (
    action === "Verify identity" ||
    action === "Record deletion" ||
    action === "Preserve required evidence" ||
    action === "Review transfer"
  ) {
    check(r.kind === "Privacy");
    if (action === "Verify identity") r.reviewed = now;
    else {
      check(r.reviewed, "Verify the request first.");
      if (action === "Preserve required evidence") r.preserve = now;
      if (action === "Record deletion")
        check(r.preserve, "Document retention exceptions first.");
    }
  } else if (
    action === "Notify affected parties" ||
    action === "Record containment"
  ) {
    check(r.kind === "Security incident");
    if (action === "Notify affected parties") r.notification = now;
  } else if (action === "Restrict access" || action === "Record exception") {
    check(r.kind === "Confidentiality");
    r.reviewed = now;
  } else if (
    action === "Withhold results" ||
    action === "Verify anonymous aggregate"
  ) {
    check(
      r.kind === "Publication review" &&
        (action === "Withhold results" || v.anonymous === true),
    );
    r.reviewed = now;
  } else if (
    action === "Explain direct loss" ||
    action === "Record response" ||
    action === "Review apportioned loss"
  ) {
    check(r.kind === "Abuse");
    if (action === "Explain direct loss") r.notification = now;
    else if (action === "Record response") {
      check(r.notification);
      r.response = now;
    } else {
      const direct = Number(v.direct),
        share = Number(v.share);
      check(
        v.verified === true &&
          r.response &&
          Number.isSafeInteger(direct) &&
          direct > 0 &&
          Number.isSafeInteger(share) &&
          share >= 0 &&
          share <= direct,
      );
      r.log.push(
        iso(now) +
          " · Direct harm " +
          money(direct) +
          " · Reviewed share " +
          money(share) +
          " · No automatic debit",
      );
    }
  } else if (action === "Removal and provider notice") {
    check(r.kind === "Copyright" && !r.removed);
    r.removed = now;
  } else if (action === "Counter-notice") {
    check(
      r.kind === "Copyright" && r.removed && !r.restore && v.counter === true,
    );
    r.restore = business(now, 10);
    r.deadline = business(now, 14);
    await services.notify(
      db,
      r.owner,
      "forward counter-notice",
      ref,
      r.reference,
    );
  } else if (action === "Court exception") {
    check(r.restore);
    r.exception = proof;
  } else if (action === "Restore") {
    check(r.restore && now >= r.restore && !r.exception);
    r.done = now;
  } else if (action === "Delivery failed") {
    check(!r.delivered);
    r.failed = true;
    await services.notify(db, r.owner, "retry notice", ref, r.reference);
  } else if (action === "Retry") {
    check(r.failed);
    await services.notify(db, r.owner, "delivery retry", ref, r.reference);
  } else if (action === "Delivery evidenced") {
    check(
      !r.delivered &&
        [
          californiaSignup,
          californiaAnnual,
          "Legal notice",
          "Remediable breach",
          "Material amendment",
        ].includes(r.kind),
    );
    if (california(r.kind))
      check(
        !providerPhoneMissing,
        "Verify the provider phone before delivery.",
      );
    r.delivered = now;
    r.failed = false;
    if (r.kind === "Remediable breach") r.deadline = r.cure = business(now, 10);
    if (r.kind === "Material amendment") r.deadline = now + 30 * DAY;
  } else if (action === "Resolve") {
    check(!r.failed, "Document successful delivery first.");
    if (r.kind === "Security incident")
      check(r.notification, "Record notice to affected parties first.");
    if (r.kind === "Promotion review")
      check(r.reviewed, "Check or withhold the promotion first.");
    if (r.kind === "Publication review")
      check(r.reviewed, "Review or withhold the figures first.");
    if (
      [
        californiaSignup,
        californiaAnnual,
        "Legal notice",
        "Remediable breach",
        "Material amendment",
      ].includes(r.kind)
    )
      check(r.delivered, "Document receipt or designated delivery.");
    if (r.kind === "Material amendment")
      check(now >= r.deadline, "The notice period is still open.");
    check(!r.restore || r.exception);
    r.done = now;
  } else if (action !== "Respond")
    check(
      (r.kind === "Third-party claim" &&
        [
          "Notify defense",
          "Record counsel",
          "Check responsibility",
          "Record written consent",
          "Record objection",
        ].includes(action)) ||
        (r.kind === "Service interruption" &&
          ["Explain impact", "Record alternative", "Resume service"].includes(
            action,
          )),
    );
  r.log.push(iso(now) + " · " + actor.id + " · " + action + " · " + proof);
  return { action, case: r.id };
}
