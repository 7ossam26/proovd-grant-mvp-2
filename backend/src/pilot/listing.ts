import { z } from "zod";
import {
  DAY,
  months,
  transition,
  check,
  type Campaign,
  type Context,
} from "./kernel.js";
import { answer, agree, task, field, type Task } from "./pages.js";
import { iso } from "./cases.js";
import { money } from "./offers.js";
import { cleared, matrix } from "./matrix.js";
import { snapshot, digest, termsLinks, termsDigest } from "./policies.js";
import { terms } from "./revision10.js";
export const section = (start: number, end?: number) =>
  terms
    .split(/\r?\n/)
    .slice(start - 1, end)
    .join("\n");
const savings = {
  visuals: 200,
  branding: 200,
  interview: 400,
  story: 100,
  socials: 100,
};
export function listingQuote(
  items: string[],
  confirmed: boolean,
  taxBps: number,
) {
  check(
    Number.isInteger(taxBps) && taxBps >= 0 && taxBps <= 10000,
    "Tax unavailable.",
  );
  const applied = Object.entries(savings).filter(
    ([k]) => items.includes(k) && (k !== "interview" || confirmed),
  );
  const subtotal = Math.max(
    2500,
    3500 - applied.reduce((n, [, v]) => n + v, 0),
  );
  const tax = Math.round((subtotal * taxBps) / 10000);
  return {
    applied: Object.fromEntries(applied),
    subtotal,
    tax,
    total: subtotal + tax,
  };
}
type Signed = { name: string; authority: string; account: string; at: string };
type Contract = {
  id: string;
  hash: string;
  bonus: boolean;
  founder?: Signed;
  proovd?: Signed;
  final?: string;
};
declare module "./kernel.js" {
  interface Answers {
    agreement?: Contract;
    listingTax?: number;
    listingFail?: "Tax" | "Declined" | "Unknown";
    attempt?: string;
    receipt?: { id: string; amount: number; at: number };
  }
}
export const quoteFor = (c: Campaign) =>
  listingQuote(
    c.data.discounts ?? [],
    !!c.data.interview?.confirmed,
    c.data.listingTax ?? 0,
  );
export function common(c: Campaign) {
  const a = c.data,
    p = a.profile!;
  return {
    campaign: c.id,
    product: c.name,
    plans: a.plans,
    url: "/pilot/buyer/" + c.id,
    seller: p.legal,
    trading: p.trading,
    support: p.email,
    locations: "US states and DC",
    channels: "Public online checkout and approved placements under 10.2",
    click: "30 consecutive days under A3",
    currency:
      "USD orders and payouts. No conversion or additional payout costs.",
    variations: "None",
    version: 10,
    termsDigest,
    dates: "UTC event register appended as events occur",
    company:
      "PROOVD LLC, 262 Chapman Rd, Ste 240, Newark, DE 19702, United States",
    scheduleA: 10,
    supportDetails: {
      contact: p.email,
      scope: a.allowance?.scope,
      limits: a.observation?.limits,
    },
    retention: section(532, 532),
  };
}
function contract(c: Campaign, bonus: boolean) {
  const a = c.data,
    p = a.profile!;
  return {
    B1: {
      ...common(c),
      participant: {
        role: "Founder",
        name: p.legal,
        account: c.seller,
        email: p.email,
        address: p.address,
      },
    },
    B2: {
      ...(a.replacingAgreement
        ? {
            replaces: a.replacingAgreement,
            listingPaid: a.paidAt,
            existingOrders: "Unchanged",
            additionalCharge: 0,
          }
        : {}),
      application: a.application?.id,
      offer: a.offer,
      scope: a.solution,
      prices: {
        currency: "USD",
        entryMinimum: 1800,
        otherMinimum: 2000,
        unit: "cents after discounts, before tax, including introductory periods",
      },
      plans: a.plans,
      claims: {
        approved: a.observation?.feature,
        limits: a.observation?.limits,
      },
      rates: { direct: 8, referred: 58, creator: 50, renewal: 0 },
      route: "/pilot/buyer/" + c.id,
      sites: a.site,
      checks: a.observation,
      method: a.review?.method,
      customerRules: a.confirmed,
      access: a.allowance,
      checkout:
        "Proovd only subject to section 10.2. No special exceptions. Founder retains subscriptions and support through handoff.",
      tax: a.sellerSetup,
      seller: a.sellerCheck,
      planTests: a.runs,
      quote: { base: 3500, ...quoteFor(c) },
      bonus: bonus
        ? "Enabled · Founder signer may confirm 3–10 points per Creator. Maximum fee 68%. Ends at original referral cutoff."
        : "Disabled",
      obligations: section(544, 554),
    },
    minimumRetention: "Six years or longer if required",
  };
}
export const recordLinks = (
  role: string,
  id: string,
  ref: string,
  label: string,
) => {
  const url = "/api/" + role + "/pilot/" + id + "/record/" + ref;
  return [
    { label: "Read " + label, url },
    { label: "Save " + label, url: url + "?download=1" },
    ...(/B1|Signed Agreement/.test(label)
      ? [{ label: "Campaign dates", url: url + "?dates=1&download=1" }]
      : []),
  ];
};
const signature = [
  field("name", "Full name"),
  field("authority", "Signing authority"),
  agree(
    "sign",
    "I intend to sign B1 and B2 and accept the quote, Terms and Schedule A.",
  ),
];
function valid(c: Campaign) {
  const r = c.data.agreement;
  return r && r.hash === digest(JSON.stringify(contract(c, r.bonus)));
}
export function listing(ctx: Context): Task | undefined {
  const { actor, c } = ctx,
    a = c.data,
    r = a.agreement;
  if (c.stage !== "setup" || !cleared(c)) return;
  if (a.revisionRequest)
    return {
      ...task("revisionWaiting", "Your changes are under review."),
      links: recordLinks(
        actor.role,
        c.id,
        a.revisionRequest.signed,
        "B1 and B2",
      ),
    };
  const admin = actor.role === "admin";
  if (a.listingFail === "Tax")
    return task("taxRetry", "We couldn’t calculate tax.", "Try Again");
  const q = quoteFor(c);
  const details = [
    "Listing · $35.00",
    ...Object.entries(q.applied).map(([k, v]) => k + " · −" + money(v)),
    ...Object.keys(savings)
      .filter((k) => !q.applied[k] && a.assets?.[k])
      .map((k) => "Pending · " + k),
    "Before tax · " + money(q.subtotal),
    "Tax · " + money(q.tax),
    "Total · " + money(q.total),
    "Reach Ready within seven days of payment. The first qualifying submission starts 14 days of exclusivity. A sole-post replacement can restart it once. Withdraw before submission for a full refund.",
  ];
  const links = [...termsLinks];
  let page: Task;
  if (!valid(c) || !r) {
    if (admin) return matrix(ctx);
    page = task("quote", "Review your listing fee.", "Prepare Agreement", [
      {
        ...agree(
          "bonus",
          "Allow optional Gift Bonuses of 3 to 10 points through the original cutoff.",
        ),
        optional: true,
      },
    ]);
  } else {
    links.push(...recordLinks(actor.role, c.id, r.final ?? r.id, "B1 and B2"));
    if (!r.founder && !admin)
      page = task(
        "sign",
        "Sign your founder agreement.",
        "Sign B1 and B2",
        signature,
      );
    else if (r.founder && !r.proovd && admin)
      page = task(
        "countersign",
        "Countersign B1 and B2",
        "Countersign",
        signature,
      );
    else if (r.final && !admin)
      page = task(
        "listing",
        a.attempt
          ? "Checking your payment…"
          : "Your listing fee is " + money(q.total) + ".",
        a.attempt ? "Check Payment" : "Pay " + money(q.total),
      );
    else
      page = task(
        "waiting",
        admin ? "Waiting for the Founder." : "Waiting for Proovd’s signature.",
      );
  }
  return { ...page, details, links };
}
export async function sign(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { c, actor, now, db, services, ref } = ctx,
    a = c.data,
    r = a.agreement;
  check(
    !a.taxReview &&
      !a.policyReview &&
      !a.revisionRequest &&
      cleared(c) &&
      a.sellerCheck?.ready &&
      a.confirmed?.terms === termsDigest &&
      a.application?.decision === "Approve" &&
      !a.receipt,
  );
  // Neither a signed variation reference nor a client-supplied total can
  // change the fixed commercial terms. Only the named authorization is optional.
  if (k === "quote") {
    z.object({ bonus: z.boolean().optional() }).strict().parse(v);
  } else if (k === "sign" || k === "countersign") {
    z.object({ name: answer, authority: answer, sign: z.literal(true) })
      .strict()
      .parse(v);
  } else {
    z.object({}).strict().parse(v);
  }
  if (k === "taxRetry") {
    check(a.listingFail !== "Tax", "Tax unavailable. Try again later.");
    return;
  }
  if (k === "quote") {
    check(
      !a.attempt && a.listingFail !== "Tax",
      "Check the original payment before signing.",
    );
    const body = contract(c, v.bonus === true);
    const saved = await snapshot(ctx, "B1 B2", { ...body, termsText: terms });
    // Compare the same signed fields on replay, including the Terms digest in B1.
    // The stored copy additionally embeds the exact text for later downloads.
    a.agreement = {
      id: ref,
      hash: digest(JSON.stringify(body)),
      bonus: v.bonus === true,
    };
    return saved;
  }
  check(
    (r && valid(c) && !a.attempt) || (k === "listing" && r && valid(c)),
    "Review your updated quote.",
  );
  check(r);
  if (k === "sign" || k === "countersign") {
    check(v.sign === true && a.listingFail !== "Tax");
    const signer = {
      name: answer.parse(v.name),
      account: actor.id,
      authority: answer.parse(v.authority),
      at: iso(now),
      signature: answer.parse(v.name),
    };
    if (k === "sign") {
      r.founder = signer;
      r.id = ref;
    } else {
      check(r.founder);
      r.proovd = signer;
      r.final = ref;
    }
    const saved = await snapshot(ctx, "B1 B2", {
      ...contract(c, r.bonus),
      termsText: terms,
      founder: r.founder,
      proovd: r.proovd,
    });
    if (r.final)
      for (const to of [c.seller, actor.id])
        await services.notify(
          db,
          to,
          "signed agreement",
          ref,
          recordLinks(
            to === c.seller ? "founder" : "admin",
            c.id,
            ref,
            "B1 B2",
          )[0].url,
        );
    return saved;
  }
  check(
    r.final &&
      r.proovd &&
      r.founder &&
      actor.id === c.seller &&
      c.synthetic &&
      services.synthetic &&
      a.listingFail !== "Tax",
  );
  a.attempt ??= ref;
  if (a.listingFail === "Unknown")
    return { attempt: a.attempt, status: "checking" };
  if (a.listingFail === "Declined") {
    const id = a.attempt;
    delete a.attempt;
    await services.notify(
      db,
      c.seller,
      "listing declined",
      id,
      "Payment declined. Try again.",
    );
    return { attempt: id, status: "declined" };
  }
  const q = quoteFor(c);
  a.receipt = { id: ref, amount: q.total, at: now };
  a.paidAt = now;
  transition(c, "paid");
  const body = {
    ...q,
    base: 3500,
    reference: "local_listing_" + a.attempt,
    signed: r.final,
    at: iso(now),
    readyBy: iso(now + 7 * DAY),
  };
  await services.notify(
    db,
    c.seller,
    "listing receipt",
    ref,
    money(q.total) + " · " + body.at + " · Ready by " + body.readyBy,
  );
  return snapshot(ctx, "receipt", body);
}

// Dated addendum to the immutable signed copy. Never serialize private draft materials.
export async function campaignDates(
  db: Context["db"],
  c: Campaign,
  viewer?: string,
  participant?: string,
) {
  const a = c.data;
  const date = (at?: number, days = 0) =>
    at === undefined ? undefined : iso(at + days * DAY);
  const p = participant
    ? a.partners?.find((person) => person.account === participant)
    : undefined;
  const evaluation = p?.accepted
    ? {
        offer: p.id,
        selected: date(p.selected),
        accepted: date(p.accepted),
        details: date(p.details),
        due: date(p.due),
        method: p.method,
        delivered: date(p.sent),
        activated: date(p.activated),
        expires: date(p.expires),
        referralIssued: date(p.accepted),
        destination: a.destinations?.[p.account]?.destination,
        changes: (
          await db.query(
            "select kind,occurred_at,evidence->>'method' as method from pilot_events where campaign_id=$1 and evidence->>'partner'=$2 order by revision",
            [c.id, p.id],
          )
        ).rows,
      }
    : undefined;
  const changes = (
    await db.query(
      `select occurred_at,revision,evidence,
                    exists(select 1 from pilot_outbox where kind='extended' and reference=e.request_id::text and recipient=$2) as notified
             from pilot_events e where campaign_id=$1 and kind='extendAccept' order by revision`,
      [c.id, viewer ?? c.seller],
    )
  ).rows;
  return {
    campaign: c.id,
    revision: c.revision,
    evaluation,
    timezone: "UTC",
    paid: date(a.paidAt),
    readyBy: date(a.paidAt, 7),
    ready: date(a.readyAt),
    postBy: date(a.readyAt, 7),
    first: date(a.firstAt),
    initialEnd: date(a.firstAt, 14),
    referralCutoff: a.firstAt && date(months(a.firstAt, 6)),
    placements: (a.posts ?? [])
      .filter((p) => p.submitted)
      .map((p) => ({
        id: p.id,
        approved: date(p.approved),
        published: date(p.published),
        url: p.url,
        submitted: date(p.submitted),
        removed: date(p.removed),
        evidence: !viewer || p.creator === viewer ? p.proof : undefined,
      })),
    paused: date(a.removedAt),
    replacementBy: date(a.removedAt, 7),
    restarted: a.restarted,
    freshEnd: a.restarted
      ? date(
          a.restartedAt ??
            a.posts?.find(
              (p) =>
                a.removedAt &&
                p.submitted &&
                p.submitted >= a.removedAt &&
                p.submitted !== a.firstAt,
            )?.submitted,
          14,
        )
      : undefined,
    extensions: changes.map(
      ({ occurred_at, revision, evidence: e, notified }) => ({
        noticeQueued: notified,
        revision,
        decision: occurred_at,
        approved: e.approved,
        reason: e.reason,
        from: date(e.old),
        to: date(e.end),
        proposed: date(e.at),
      }),
    ),
    publicEnd: date(a.until),
    withdrawn: date(a.withdrawal?.at),
    acknowledgment: a.withdrawal?.wording,
    remainingExclusivityThrough:
      a.withdrawal && a.until && a.until > a.withdrawal.at && !a.excludedAt
        ? date(a.until)
        : undefined,
    closed: date(a.closed),
    listingRefund: a.listingRefund && {
      at: date(a.listingRefund.at),
      due: date(a.listingRefund.due),
      amount: viewer ? undefined : a.listingRefund.amount,
    },
  };
}
