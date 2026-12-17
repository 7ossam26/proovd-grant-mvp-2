import { z } from "zod";
import { check, type Context, type Answers } from "./kernel.js";
import {
  choice,
  field,
  task,
  agree,
  nextStep,
  answer,
  basics,
  type Task,
} from "./pages.js";
import { digest, snapshot, termsDigest } from "./policies.js";

const fields = ["positioning", "website", "solution", "problem"] as const;
declare module "./kernel.js" {
  interface Answers {
    application?: {
      decision: "Approve" | "Decline" | "Request changes";
      reason: string;
      proof?: string;
      field?: (typeof fields)[number];
      by: string;
      at: number;
      id: string;
    };
    discounts?: string[];
  }
}
function proof(a: Answers) {
  const o = a.observation;
  if (
    !o ||
    !o.observed ||
    !o.comparison ||
    !o.closed ||
    !o.address ||
    !o.reviewer ||
    o.reviewer !== a.reviewer ||
    o.address !== a.site?.main ||
    o.reviewId !== a.review?.id
  )
    return;
  return digest(
    JSON.stringify([
      o.feature,
      o.version,
      o.at,
      o.observed,
      o.limits,
      o.evidence,
      o.comparison,
      o.address,
      o.reviewId,
      o.reviewer,
      a.site.others,
      a.solution,
    ]),
  );
}
export function tested(a: Answers, feature: string, version: string) {
  const o = a.observation;
  return (
    !!o &&
    o.result === "complete" &&
    o.feature === feature &&
    o.version === version &&
    a.review?.status === "complete" &&
    a.application?.decision === "Approve" &&
    !!a.application.proof &&
    a.application.proof === proof(a)
  );
}
function eligible(a: Answers) {
  const s = a.assets;
  return [
    s?.visuals && "visuals",
    s?.logo && s.palette && "branding",
    s?.story && "story",
    s?.socials && "socials",
  ].filter(Boolean) as string[];
}
export function applicationPage(ctx: Context): Task | undefined {
  const { actor, c } = ctx,
    a = c.data,
    r = a.application;
  if (c.stage !== "setup") return;
  if (!a.sellerCheck?.ready) return;
  if (actor.role === "founder") {
    if (r?.decision === "Decline")
      return {
        ...task(
          "declined",
          "We can’t approve this application.",
          undefined,
          [],
          r.reason,
        ),
        links: [{ label: "Contact Support", url: "/support" }],
      };
    if (r?.decision === "Request changes" && r.field)
      return {
        ...basics(c, r.field),
        secondary: [],
        title:
          "Please update " +
          r.field +
          " before we can approve your application.",
        hint: r.reason,
        button: "Resubmit",
      };
    if (nextStep(c) !== "application") return;
    return task(
      "waiting",
      a.review?.slot && a.review.status === "pending"
        ? "Waiting for the scheduled product demo."
        : "We’re checking your application.",
      undefined,
      [],
      a.review?.slot && a.review.status === "pending"
        ? a.review.slot
        : "Stripe ready",
    );
  }
  if (
    actor.role !== "admin" ||
    r ||
    a.reviewer !== actor.id ||
    a.review?.status !== "complete" ||
    nextStep(c) !== "application"
  )
    return;
  const s = a.sellerSetup!,
    o = a.observation!;
  return {
    ...task("decide", "Review the application", "Save Decision", [
      choice("decision", "Application", [
        "Approve",
        "Request changes",
        "Repeat check",
        "Decline",
      ]),
      {
        ...choice("field", "Correction", [...fields]),
        when: ["decision", "Request changes"],
      },
      field("reason", "Comparison and reason", "textarea"),
      ...eligible(a).map((k) => ({
        ...agree(k, "Approve " + k),
        optional: true,
      })),
      {
        ...agree(
          "tax",
          "I verified tax collection, identity, rights, claims and policies.",
        ),
        when: ["decision", "Approve"],
      },
    ]),
    details: [
      a.problem!,
      a.solution!,
      a.positioning!,
      a.site!.main,
      ...a.site!.others,
      o.feature + " · " + o.version + " · " + new Date(o.at).toISOString(),
      o.observed,
      o.comparison,
      o.evidence,
      o.limits,
      a.confirmed!.policy.text,
      a.allowance!.scope + " · " + (a.allowance!.amount ?? "Unlimited"),
      s.location + " · " + s.taxOwner + " · " + s.classification,
      s.registrations,
      s.exemptions,
      ...Object.values(a.assets ?? {}).filter(Boolean),
    ],
  };
}
export async function decide(ctx: Context, v: Record<string, unknown>) {
  const { actor, c, now, ref, services, db } = ctx,
    a = c.data;
  check(
    actor.role === "admin" &&
      c.stage === "setup" &&
      !a.application &&
      nextStep(c) === "application" &&
      actor.id === a.reviewer &&
      a.confirmed?.terms === termsDigest &&
      a.review?.status === "complete" &&
      a.observation?.result === "complete" &&
      a.allowance &&
      a.sellerCheck?.ready &&
      a.site,
  );
  const decision = z
    .enum(["Approve", "Decline", "Request changes", "Repeat check"])
    .parse(v.decision);
  const reason = answer.parse(v.reason);
  if (decision === "Repeat check") {
    const previous = a.observation;
    delete a.review;
    delete a.observation;
    await services.notify(
      db,
      c.seller,
      "retest",
      ref,
      "Arrange a new product check. " + reason,
    );
    return snapshot(ctx, "retest", { previous, reason, at: now, by: actor.id });
  }
  const field =
    decision === "Request changes" ? z.enum(fields).parse(v.field) : undefined;
  if (decision === "Approve") {
    check(
      !!proof(a) &&
        v.tax === true &&
        !a.taxReview &&
        a.sellerSetup?.taxOwner !== "Needs review",
      "Resolve tax collection before approval.",
    );
    a.discounts = eligible(a).filter((k) => v[k] === true);
    if (a.interview?.confirmed) a.discounts.push("interview");
  }
  a.application = {
    proof: proof(a),
    decision,
    reason,
    field,
    by: actor.id,
    at: now,
    id: ref,
  };
  await services.notify(
    db,
    c.seller,
    "application",
    ref,
    [decision, field, reason].filter(Boolean).join(" · "),
  );
  return snapshot(ctx, "application", {
    ...a.application,
    materialReview:
      decision === "Approve"
        ? {
            founder: c.seller,
            reviewer: actor.id,
            checked: now,
            campaign: c.id,
            basis:
              "Founder owns or licenses product materials. No unrelated trademark or publicity rights.",
            assets: Object.fromEntries(
              Object.entries(a.assets ?? {})
                .filter(([, value]) => !!value)
                .map(([kind, value]) => [kind, digest(JSON.stringify(value))]),
            ),
          }
        : undefined,
    site: a.site,
    observation: a.observation,
    review: a.review,
    policy: a.confirmed.id,
    allowance: a.allowance.id,
    seller: a.sellerCheck,
    discounts: a.discounts,
  });
}
