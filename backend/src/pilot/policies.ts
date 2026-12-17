import { createHash } from "node:crypto";
import { z } from "zod";
import { DAY, check, type Context } from "./kernel.js";
import {
  agree,
  choice,
  field,
  nextStep,
  site,
  task,
  type Task,
} from "./pages.js";
import { terms } from "./revision10.js";

export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const termsDigest = digest(terms);
const section = (first: number, last: number) =>
  terms
    .split(/\r?\n/)
    .slice(first - 1, last)
    .join("\n");
export const rules = section(105, 137);
export const minimum = section(111, 115);
export const termsLinks = [
  { label: "Read Terms and Schedules", url: "/api/pilot/terms" },
  { label: "Save Terms", url: "/api/pilot/terms?download=1" },
  { label: "Privacy Notice", url: "/privacy" },
  { label: "Tracking and cookies", url: "/cookies" },
];
export async function snapshot(ctx: Context, kind: string, body: object) {
  const { ref, c, actor, now, db } = ctx;
  const encoded = JSON.stringify(body);
  const hash = digest(encoded);
  await db.query(
    "insert into pilot_snapshots(id,campaign_id,kind,digest,body,actor,recorded_at) values($1,$2,$3,$4,$5,$6,$7)",
    [ref, c.id, kind, hash, encoded, actor.id, new Date(now)],
  );
  return { id: ref, digest: hash };
}
export function acceptanceCurrent(
  accepted: string | undefined,
  version: string,
  material: boolean,
  notice: number,
  now: number,
) {
  return (
    accepted === version ||
    (!!accepted && (!material || now < notice + 30 * DAY))
  );
}
const separate = "Separate refund policy",
  inside = "Refunds are covered in the terms",
  none = "No published refund policy";
const text = z
  .string()
  .max(50000)
  .refine((t) => !!t.trim());
const common = { url: site, text };
const policy = z.discriminatedUnion("arrangement", [
  z
    .object({
      ...common,
      arrangement: z.literal(separate),
      refundUrl: site,
      refundText: text,
    })
    .strict(),
  z
    .object({
      ...common,
      arrangement: z.literal(inside),
      section: z.string().max(500),
    })
    .strict(),
  z.object({ ...common, arrangement: z.literal(none) }).strict(),
]);
type Policy = z.infer<typeof policy>;
declare module "./kernel.js" {
  interface Answers {
    proposal?: Policy;
    policyReview?: {
      id: string;
      digest: string;
      policy: Policy;
      terms: string;
      at: number;
      actor: string;
      replaces: string;
    };
    confirmed?: {
      id: string;
      digest: string;
      policy: Policy;
      terms: string;
      at: number;
      actor: string;
    };
  }
}
export function policyPage(ctx: Context, edit = false): Task | undefined {
  const { c, actor } = ctx,
    a = c.data,
    admin = actor.role === "admin";
  if (
    edit &&
    (actor.role !== "founder" ||
      !a.confirmed ||
      a.policyReview ||
      ["closed", "archived"].includes(c.stage) ||
      (c.stage === "setup" &&
        !!(
          a.agreement ||
          a.attempt ||
          a.application?.decision === "Decline" ||
          a.application?.decision === "Request changes"
        )))
  )
    return;
  if (
    !edit &&
    ((admin && (a.proposal || c.stage !== "setup")) ||
      (!admin && (actor.role !== "founder" || nextStep(c) !== "policies")))
  )
    return;
  const p = edit ? a.confirmed?.policy : a.proposal;
  if (!admin && !p) return task("waiting", "We’re preparing your policies.");
  const specific = (f: ReturnType<typeof field>, value: string) => ({
    ...f,
    when: ["arrangement", value] as [string, string],
  });
  const fields = [
    field("url", "Terms link", "site", p?.url),
    field("text", "Full product terms", "textarea", p?.text),
    choice("arrangement", "Refunds", [separate, inside, none], p?.arrangement),
    specific(
      field(
        "refundUrl",
        "Refund link",
        "site",
        p?.arrangement === separate ? p.refundUrl : "",
      ),
      separate,
    ),
    specific(
      field(
        "refundText",
        "Full refund policy",
        "textarea",
        p?.arrangement === separate ? p.refundText : "",
      ),
      separate,
    ),
    specific(
      field(
        "section",
        "Refund section",
        "text",
        p?.arrangement === inside ? p.section : "",
        true,
      ),
      inside,
    ),
  ];
  if (admin)
    return task(
      "propose",
      "Prepare product policies",
      "Save Policies",
      fields,
      "Paste the reviewed text, including any stronger promises.",
    );
  return {
    ...task(
      "policies",
      edit ? "Review product policies" : "Are these your terms of service?",
      "Confirm Policies",
      [
        ...fields,
        specific(
          agree("rules", "I accept Proovd’s refund rules in sections 7 and 8."),
          none,
        ),
        agree(
          "minimum",
          "I accept Proovd Minimum Customer Protection. Stronger promises remain in place.",
        ),
        agree(
          "terms",
          "I’m authorized to confirm these policies and accept Proovd Terms revision 10.",
        ),
      ],
    ),
    details: [minimum],
    notice: rules,
    links: termsLinks,
    help: "Correct any link or text here. Billing errors are outside the seven-day limit. More generous promises apply.",
  };
}
export async function policyAction(
  ctx: Context,
  kind: string,
  input: Record<string, unknown>,
) {
  const a = ctx.c.data;
  const { terms: consent, minimum: protection, rules: refund, ...raw } = input;
  const p = policy.parse(raw);
  if (kind === "propose") {
    check(ctx.actor.role === "admin");
    a.proposal = p;
    return snapshot(ctx, "proposal", p);
  }
  check(
    ctx.actor.role === "founder" &&
      consent === true &&
      protection === true &&
      (p.arrangement !== none || refund === true),
    "Confirm the terms and minimum protection.",
  );
  const body = {
    policy: p,
    replaces: a.confirmed?.id,
    terms: termsDigest,
    termsText: terms,
    minimum,
    refund: p.arrangement === none ? rules : undefined,
    at: ctx.now,
    actor: ctx.actor.id,
    seller: ctx.c.seller,
    acceptance: {
      minimum: protection,
      terms: consent,
      sections7and8: p.arrangement === none && refund === true,
    },
  };
  const record = await snapshot(ctx, "policies", body);
  if (
    a.confirmed &&
    (a.application?.decision === "Approve" || ctx.c.stage !== "setup")
  ) {
    check(!a.policyReview && a.reviewer && a.confirmed.terms === termsDigest);
    a.policyReview = {
      ...record,
      policy: p,
      terms: termsDigest,
      actor: ctx.actor.id,
      at: ctx.now,
      replaces: a.confirmed.id,
    };
    await ctx.services.notify(
      ctx.db,
      a.reviewer,
      "policy review",
      ctx.ref,
      "Review the Founder’s confirmation at /pilot/admin/" + ctx.c.id,
    );
    return { ...record, pending: true };
  }
  a.proposal = p;
  a.confirmed = {
    ...record,
    policy: p,
    terms: termsDigest,
    at: ctx.now,
    actor: ctx.actor.id,
  };
  return record;
}

export function productLinks(p: Policy) {
  return [
    { label: "Open product terms", url: p.url },
    ...("refundUrl" in p
      ? [{ label: "Open refund policy", url: p.refundUrl }]
      : []),
  ];
}
export function amendmentPage(ctx: Context): Task | undefined {
  const { c, actor } = ctx,
    a = c.data,
    pending = a.policyReview;
  if (!pending || actor.role !== "admin" || a.reviewer !== actor.id) return;
  const p = pending.policy;
  return {
    ...task(
      "policyDecision",
      "Review the updated product terms",
      "Save decision",
      [
        choice("decision", "Decision", ["Approve", "Return for correction"]),
        field("reason", "Reason", "textarea"),
        {
          ...agree(
            "protected",
            "Earlier orders keep their terms. This preserves the minimum and all applicable stronger promises.",
          ),
          when: ["decision", "Approve"],
        },
      ],
    ),
    details: [
      "Confirmed " + new Date(pending.at).toISOString(),
      "Replaces " + pending.replaces,
      p.text,
      p.arrangement,
      "refundText" in p ? p.refundText : "section" in p ? p.section : rules,
      minimum,
    ],
    links: productLinks(p),
  };
}
export async function decidePolicy(ctx: Context, input: unknown) {
  const { c, actor, now, db, services } = ctx,
    a = c.data,
    p = a.policyReview;
  check(
    p &&
      a.confirmed?.id === p.replaces &&
      actor.role === "admin" &&
      a.reviewer === actor.id &&
      p.terms === termsDigest,
  );
  const v = z
    .object({
      decision: z.enum(["Approve", "Return for correction"]),
      reason: z.string().trim().min(1).max(4000),
      protected: z.literal(true).optional(),
    })
    .strict()
    .parse(input);
  const approved = v.decision === "Approve";
  check(!approved || v.protected, "Confirm customer protections.");
  check(!["closed", "archived"].includes(c.stage));
  if (approved) {
    a.confirmed = p;
    a.proposal = p.policy;
  }
  const amendment = await snapshot(ctx, "policy decision", {
    ...v,
    actor: actor.id,
    at: now,
    previous: p.replaces,
    proposed: p.id,
    effective: approved ? now : null,
    agreement: a.agreement?.final,
  });
  delete a.policyReview;
  await services.notify(
    db,
    c.seller,
    "policy decision",
    ctx.ref,
    v.decision + " · " + v.reason,
  );
  return amendment;
}
export async function policyHistory(ctx: Context): Promise<Task[]> {
  const { c, db, actor } = ctx;
  if (
    !c.data.confirmed ||
    !(
      (actor.role === "founder" && actor.id === c.seller) ||
      (actor.role === "admin" && actor.id === c.data.reviewer)
    )
  )
    return [];
  const versions = await db.query(
    "select id,kind,recorded_at from pilot_snapshots where campaign_id=$1 and kind in ('policies','policy decision') order by recorded_at desc,id",
    [c.id],
  );
  const current = c.data.confirmed.id,
    pending = c.data.policyReview?.id;
  const history: Task = {
    ...task(
      "policyHistory",
      "Policy history",
      undefined,
      [],
      pending
        ? "New terms await review. Current orders retain their accepted versions."
        : "Earlier orders keep their own terms.",
    ),
    links: versions.rows.flatMap((v, i) => {
      const name =
        (v.id === current ? "Current" : v.id === pending ? "Pending" : v.kind) +
        " · " +
        v.recorded_at.toISOString() +
        " · " +
        (versions.rows.length - i);
      const url = "/api/" + actor.role + "/pilot/" + c.id + "/record/" + v.id;
      return [
        { label: "Read " + name, url },
        { label: "Save " + name, url: url + "?download=1" },
      ];
    }),
  };
  const decision = amendmentPage(ctx);
  return decision ? [decision, history] : [history];
}
