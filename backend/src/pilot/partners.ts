import { terms } from "./revision10.js";
import { accessLink, reserveAccess } from "./delivery.js";
import { randomUUID } from "node:crypto";
import { check, qualifying, months, DAY, type Context } from "./kernel.js";
import {
  answer,
  agree,
  choice,
  field,
  task,
  email,
  site,
  type Task,
} from "./pages.js";
import { iso } from "./cases.js";
import { common, recordLinks, section } from "./listing.js";
import { money } from "./offers.js";
import { open, seal } from "./reviews.js";
import { snapshot, termsLinks, digest } from "./policies.js";
export const notice =
  "By clicking “Accept Partnership,” you agree to Proovd’s Terms of Service, Schedule A and your Campaign Record (B1 and B3), including the commission and payment terms.";
export type Partner = {
  id: string;
  account: string;
  left?: number;
  name: string;
  email: string;
  address: string;
  channel: string;
  capacity: string;
  eligibility?: { reviewer: string; at: string; confirmed: boolean };
  state: string;
  by: string;
  version: string;
  offered: number;
  selected?: number;
  accepted?: number;
  declined?: number;
  copy?: string;
  bonus: boolean;
  code?: string;
  details?: number;
  payoutReview?: number;
  hostedAccount?: string;
  share?: string;
  due?: number;
  secret?: string;
  method?: string;
  sent?: number;
  limit?: number;
  activated?: number;
  expires?: number;
  broken?: number;
  fingerprints?: string[];
};
declare module "./kernel.js" {
  interface Answers {
    partners?: Partner[];
    finalApproval?: number;
  }
}
export function mine(ctx: Context) {
  return ctx.c.data.partners?.find((p) => p.account === ctx.actor.id);
}
function document(ctx: Context, p: Partner) {
  const { c } = ctx,
    a = c.data;
  return {
    participant: p.account,
    B1: {
      ...common(c),
      role: "Creator",
      name: p.name,
      address: p.address,
      email: p.email,
      readyAt: a.readyAt,
      postingDeadline: a.readyAt && iso(a.readyAt + 7 * DAY),
    },
    B3: {
      offer: p.id,
      version: p.version,
      offered: iso(p.offered),
      provider: "PROOVD LLC",
      channel: p.channel,
      control: "Controlled by Creator",
      business: p.capacity,
      eligibility: p.eligibility,
      account: p.account,
      work: p.state,
      period: "From Ready through authorized placement period under A1 and A3",
      deliverables:
        "Voluntary only. No fixed fees, required service list, separate deliverables or additional rights.",
      allowance: a.allowance,
      testLimits: a.observation?.limits,
      commission: "50% of qualifying first payment. A4.1 payment from Proovd.",
      bonus: p.bonus
        ? "3–10 extra points through original referral cutoff"
        : "Disabled",
      paymentTerms:
        "Commission only. No service list or invoice. A4.1 applies subject to earlier mandatory payment dates. No additional payment terms.",
      destination: "Provider-hosted account reference appended at setup",
      obligations: section(560, 574),
      selected: p.selected,
      accepted: p.accepted && iso(p.accepted),
      notice,
      button: "Accept Partnership",
      retention: "Minimum six years",
    },
  };
}
const assign = task("assign", "Assign an affiliate", "Offer Partnership", [
  field("email", "Affiliate account email", "email"),
  field("name", "Legal name"),
  field("address", "Mailing address"),
  field("channel", "Controlled channel"),
  field("state", "US state of work"),
  field("capacity", "Business circumstances and eligibility review"),
  agree(
    "eligible",
    "I verified US eligibility, age 18+, location, control, capacity and applicable pay requirements.",
  ),
]);
function grant(p: Partner) {
  const options = ["Invitation", "Code", ...(p.share ? ["Manual"] : [])];
  return task(
    "grant-" + p.id,
    "Give " + p.name + " access",
    "Send Access",
    [
      choice("method", "Delivery", options),
      {
        ...field("invite", "Private invitation URL"),
        when: ["method", "Invitation"],
      },
      { ...field("redeem", "Redemption URL"), when: ["method", "Code"] },
      { ...field("trial", "One-use code"), when: ["method", "Code"] },
      field("instructions", "Activation instructions"),
      field("deadline", "Redemption deadline in UTC", "text", "", true),
    ],
    "Due " + iso(p.due!) + (p.share ? " · " + p.share : ""),
  );
}
export function partnerTasks(ctx: Context) {
  const { c, actor, now } = ctx,
    a = c.data;
  const tasks: Task[] = [];
  const accepting = !!a.finalApproval && qualifying(c, now);
  if (actor.role === "admin" && accepting) tasks.push(assign);
  for (const p of a.partners ?? []) {
    if (actor.role === "creator" && p.account !== actor.id) continue;
    if (actor.role === "admin") {
      tasks.push({
        ...task(
          "status-" + p.id,
          p.name +
            " · " +
            (p.declined
              ? "Passed"
              : p.accepted && p.selected
                ? "Mutual"
                : "Pending"),
        ),
        details: [
          p.channel,
          p.state,
          p.sent ? "Delivered" : "Awaiting access",
          a.destinations?.[p.account] ? "Payout ready" : "Payout pending",
        ],
      });
      continue;
    }
    if (p.declined || p.left) {
      if (actor.role === "creator")
        tasks.push(task("passed", "You’re all set."));
      continue;
    }
    if (actor.role === "founder") {
      if (accepting && !p.selected && p.version === a.offer?.digest)
        tasks.push(
          task("choose-" + p.id, p.name + " · " + p.channel, "Save Choice", [
            choice("action", "Partnership", ["Accept", "Pass"]),
          ]),
        );
      if (
        p.due &&
        (!p.sent || p.broken || (p.limit && p.limit <= now)) &&
        !p.activated
      )
        tasks.push(grant(p));
      if (p.sent && !p.activated && !p.broken && (!p.limit || p.limit > now))
        tasks.push(
          task(
            "verify-" + p.id,
            "Confirm activation for " + p.name,
            "Confirm Activation",
            [
              agree(
                "working",
                "I verified this account was successfully activated.",
              ),
            ],
          ),
        );
      continue;
    }
    if (!p.accepted) {
      if (!accepting || p.version !== a.offer?.digest) {
        tasks.push(task("expired", "This offer is closed."));
        continue;
      }
      tasks.push(
        {
          ...task(
            "partner",
            "Share " + c.name + " if you choose.",
            "Accept Partnership",
          ),
          notice,
          details: [
            a.problem!,
            a.solution!,
            p.channel,
            p.state + " · " + p.capacity,
            a.observation?.limits ?? "See plan limits.",
            "Materials are optional. Choose whether and when to post. Decline without penalty.",
            "50% for you, 42% for the founder and 8% for Proovd. No payment for renewals. You may earn $0.",
            ...a.plans!.map(
              (x) =>
                x.name +
                " · " +
                money(x.first) +
                " " +
                x.billing +
                " · Earn " +
                money(Math.round(x.first / 2)),
            ),
            a.allowance!.scope + " · " + (a.allowance!.amount ?? "Unlimited"),
            "One free month once you both accept. No posting obligation. Disclose access and commissions. Get written approval before publication.",
            p.bonus ? "Eligible for 3–10 bonus points." : "No Gift Bonus.",
            "An ordinary refund keeps protected pay. See A4.3.",
          ],
          links: [
            ...termsLinks,
            { label: "Schedule A", url: "/api/pilot/terms?schedule=A" },
            ...recordLinks("creator", c.id, p.id, "B1 and B3"),
          ],
        },
        task("decline", "Decline partnership", "Decline Partnership"),
      );
      continue;
    }
    const verified = a.destinations?.[actor.id];
    const payout = task(
      "payout",
      verified
        ? "Payment details"
        : p.payoutReview
          ? "Finish payment verification."
          : "Set up payments.",
      "Complete Local Setup",
      [
        agree(
          "eligible",
          "I’m at least 18 and eligible to work in " + p.state + ", US.",
        ),
        choice("status", "Local verification", [
          "Verified",
          "Identity pending",
          "Tax form required",
          "Destination unavailable",
        ]),
        agree(
          "confirmed",
          "I confirm my work location and authorize verification for this payout destination.",
        ),
      ],
      "Use the secure provider for identity, tax forms and bank details. Never enter them here.",
    );
    if (!c.synthetic) {
      payout.button = p.hostedAccount
        ? "Check Payment Details"
        : "Continue to Stripe";
      payout.fields = payout.fields?.filter((f) => f.key !== "status") ?? [];
    }
    if (!verified) tasks.push(payout);
    if (p.selected && !p.details)
      tasks.push(
        task("details", "How should you receive access?", "Save Details", [
          choice("method", "Activation", [
            "Private link or code",
            "Share my email",
          ]),
          {
            ...agree(
              "share",
              "Share my account email with this Founder for activation.",
            ),
            when: ["method", "Share my email"],
          },
        ]),
      );
    const t = task("trial", "Try " + c.name);
    t.links = recordLinks("creator", c.id, p.copy!, "Accepted B1 and B3");
    t.details = [
      a.allowance!.scope + " · " + (a.allowance!.amount ?? "Unlimited"),
      a.profile!.email,
      "No card, renewal or required post.",
    ];
    if (p.expires)
      t.details.push(
        (now < p.expires ? "Active until " : "Ended ") + iso(p.expires),
      );
    else if (p.secret && !p.broken) {
      if (!p.limit || now < p.limit) t.details.push(open(ctx, p.secret));
      if (p.limit) t.details.push("Redeem by " + iso(p.limit));
      tasks.push(task("broken", "Access isn’t working", "Request Replacement"));
    } else
      t.details.push(
        p.due
          ? "Access due " + iso(p.due)
          : "Waiting for mutual acceptance and details.",
      );
    t.details.push(
      "Buyer code · " +
        p.code +
        " · /pilot/buyer/" +
        c.id +
        "?ref=" +
        p.code +
        " · Only after written approval and launch.",
    );
    tasks.push(t);
    if (verified)
      tasks.push({
        ...payout,
        links: recordLinks(
          "creator",
          c.id,
          verified.record ?? verified.destination.slice("acct_local_".length),
          "B3 payout record",
        ),
      });
  }
  return tasks;
}
export async function partnerAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { db, c, actor, now, services, ref } = ctx,
    a = c.data;
  if (k === "assign") {
    const address = email.parse(v.email);
    const user = (
      await db.query(
        'select id from "user" where lower(email)=$1 and role=$2',
        [address, "affiliate"],
      )
    ).rows[0];
    check(
      user &&
        v.eligible === true &&
        a.finalApproval &&
        a.offer &&
        a.allowance &&
        !a.partners?.some((p) => p.account === user.id),
    );
    const state = answer.parse(v.state).toUpperCase();
    check(
      "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
        .split(" ")
        .includes(state),
    );
    const p: Partner = {
      id: ref,
      account: user.id,
      email: address,
      state,
      address: answer.parse(v.address),
      name: answer.parse(v.name),
      channel: answer.parse(v.channel),
      capacity: answer.parse(v.capacity),
      eligibility: { reviewer: actor.id, at: iso(now), confirmed: true },
      by: actor.id,
      version: a.offer.digest,
      offered: now,
      bonus: !!a.agreement?.bonus,
    };
    a.partners ??= [];
    a.partners.push(p);
    await services.notify(
      db,
      p.account,
      "pitch",
      ref,
      "/pilot/creator/" + c.id,
    );
    return snapshot(ctx, "B1 B3", document(ctx, p));
  }
  const p =
    actor.role === "creator"
      ? mine(ctx)
      : a.partners?.find((x) => k.endsWith(x.id));
  check(p && !p.declined);
  if (k === "decline" || (k.startsWith("choose-") && v.action === "Pass")) {
    p.declined = now;
    return { declined: now };
  }
  if (k.startsWith("choose-")) {
    check(v.action === "Accept");
    p.selected = now;
  } else if (k === "partner") {
    check(
      !p.accepted &&
        p.version === a.offer?.digest &&
        Object.keys(v).length === 0,
    );
    p.accepted = now;
    p.copy = ref;
    p.code = randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase();
    await snapshot(ctx, "B1 B3", { ...document(ctx, p), termsText: terms });
    for (const to of [actor.id, p.by])
      await services.notify(
        db,
        to,
        "partnership",
        ref,
        recordLinks(
          to === actor.id ? "creator" : "admin",
          c.id,
          ref,
          "B1 B3",
        )[0].url,
      );
  } else if (k === "details") {
    if (v.method === "Share my email") {
      check(v.share === true);
      p.share = p.email;
    } else check(v.method === "Private link or code");
    p.details = now;
    p.due = now + 2 * DAY;
    await services.notify(
      db,
      c.seller,
      "access due",
      ref,
      p.name + " · " + iso(p.due),
    );
  } else if (k === "payout") {
    check(
      v.confirmed === true &&
        v.eligible === true &&
        c.synthetic &&
        p.accepted &&
        actor.role === "creator" &&
        actor.id === p.account,
    );
    const status = String(v.status);
    check(
      [
        "Verified",
        "Identity pending",
        "Tax form required",
        "Destination unavailable",
      ].includes(status),
    );
    if (status !== "Verified") {
      p.payoutReview = now;
      if (a.destinations) delete a.destinations[actor.id];
      await services.notify(
        db,
        actor.id,
        "payout verification",
        ref,
        status +
          " · Complete verification through Payment details. Earned pay is preserved. Contact support for another route.",
      );
      return { status, at: now };
    }
    delete p.payoutReview;
    a.destinations ??= {};
    a.destinations[actor.id] = {
      verified: now,
      destination: "acct_local_" + ref,
      work: p.state,
      tax: "local_tax_" + ref,
    };
    await services.notify(
      db,
      actor.id,
      "payout verification",
      ref,
      "Verified. Save your B3 payout record in Payment details.",
    );
    return snapshot(ctx, "destination", {
      participant: actor.id,
      agreement: p.copy,
      provider: "Local simulation",
      ...a.destinations[actor.id],
    });
  } else if (k.startsWith("grant-")) {
    check(p.due && p.selected && p.accepted);
    const method = String(v.method);
    const instructions = answer.parse(v.instructions);
    check(
      method === "Invitation" ||
        method === "Code" ||
        (method === "Manual" && p.share),
    );
    const value =
      method === "Invitation"
        ? accessLink.parse(v.invite)
        : method === "Code"
          ? answer.parse(v.trial)
          : p.share!;
    check(
      !a.partners!.some(
        (x) =>
          x.code === value.toUpperCase() ||
          (method !== "Manual" && x.fingerprints?.includes(digest(value))),
      ),
    );
    if (method !== "Manual")
      await reserveAccess(ctx, "trial", value, method === "Code");
    p.fingerprints ??= [];
    p.fingerprints.push(digest(value));
    if (v.deadline) {
      p.limit = Date.parse(String(v.deadline));
      check(p.limit > now);
    } else delete p.limit;
    p.secret = seal(
      ctx,
      [
        method,
        method === "Code" ? accessLink.parse(v.redeem) : "",
        value,
        instructions,
      ].join(" "),
    );
    p.method = method;
    p.sent = now;
    delete p.broken;
    await services.notify(
      db,
      p.account,
      "trial",
      ref,
      "Open your private page to activate.",
    );
  } else if (k === "broken") {
    p.broken = now;
    delete p.secret;
    await services.notify(
      db,
      c.seller,
      "replacement",
      ref,
      "Replace access for " + p.name,
    );
  } else if (k.startsWith("verify-")) {
    check(
      v.working === true &&
        p.sent &&
        !p.activated &&
        !p.broken &&
        (!p.limit || now < p.limit),
    );
    p.activated = now;
    p.expires = months(now, 1);
    delete p.secret;
    await services.notify(
      db,
      p.account,
      "active",
      ref,
      "Your free month ends " + iso(p.expires),
    );
  } else check(false);
  if (p.accepted && p.selected && !p.details)
    await services.notify(
      db,
      p.account,
      "activation details",
      p.id,
      "Choose your private activation method.",
    );
  return {
    partner: p.id,
    at: now,
    due: p.due,
    expires: p.expires,
    method: p.method,
  };
}
export async function accessDue(ctx: Context) {
  for (const p of ctx.c.data.partners ?? [])
    if (
      p.due &&
      p.due <= ctx.now &&
      (!p.sent || p.broken || (p.limit && p.limit <= ctx.now)) &&
      !p.activated &&
      !p.left
    )
      for (const to of ["support@proovd.co", ctx.c.seller])
        await ctx.services.notify(
          ctx.db,
          to,
          "access overdue",
          p.id,
          "Check private delivery for " + p.name,
        );
}
