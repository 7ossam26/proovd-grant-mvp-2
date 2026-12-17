import { rules } from "./policies.js";
import { verifiedSeller } from "./checkout.js";
import { z } from "zod";
import { check, DAY, transition, type Context } from "./kernel.js";
import { agree, answer, choice, field, task, type Task } from "./pages.js";
import { snapshot, termsDigest } from "./policies.js";
import { cleared } from "./matrix.js";
import { iso } from "./cases.js";
import { available, inventoryPage } from "./delivery.js";
import { seal } from "./reviews.js";
import { planLines } from "./offers.js";
type Draft = {
  headline: string;
  description: string;
  access: string;
  refunds: string;
  update: string;
};
type Published = {
  id: string;
  draft: Draft;
  by: string;
  at: number;
  offer: string;
};
declare module "./kernel.js" {
  interface Answers {
    draft?: Draft;
    communityDone?: boolean;
    communityPlan?: string;
    submitted?: Published;
    publicPage?: Published;
    correction?: string;
    welcome?: boolean;
  }
}
const edit = (ctx: Context) => {
  const a = ctx.c.data,
    d = a.draft;
  return task(
    "editPage",
    a.correction ??
      (d
        ? "Edit your page."
        : "We got your payment! Let’s finish your campaign page."),
    "Save Draft",
    [
      field("headline", "Headline", "text", d?.headline ?? ctx.c.name),
      field(
        "description",
        "About the product",
        "textarea",
        d?.description ?? a.solution,
      ),
      field(
        "access",
        "When can I start using the product?",
        "textarea",
        d?.access ?? "As soon as your payment succeeds.",
      ),
      field(
        "refunds",
        "How do I cancel or request a refund?",
        "textarea",
        d?.refunds ??
          (a.plans!.some((p) => p.billing === "Monthly")
            ? "Stop renewal from your receipt. "
            : "") + "Request a refund separately through order help.",
      ),
      field("update", "Product update", "textarea", d?.update, true),
    ],
  );
};
export async function readyPage(ctx: Context): Promise<Task | undefined> {
  const { actor, c, now } = ctx,
    a = c.data;
  if (
    !a.receipt ||
    !a.confirmed ||
    !a.agreement?.final ||
    !a.plans?.length ||
    !["paid", "ready", "live", "replacement", "referrals"].includes(c.stage) ||
    actor.role === "creator"
  )
    return;
  const founder = actor.role === "founder";
  const draft = a.draft;
  const details = draft
    ? [
        draft.headline,
        draft.description,
        draft.access,
        draft.refunds,
        draft.update,
        ...a.plans!.map(
          (p) =>
            planLines(p, now) +
            (a.community && (!a.communityPlan || a.communityPlan === p.id)
              ? "\nIncludes the private community."
              : ""),
        ),
        a.confirmed!.policy.url,
        a.confirmed!.policy.text,
        "refundText" in a.confirmed!.policy
          ? a.confirmed!.policy.refundText
          : "section" in a.confirmed!.policy
            ? a.confirmed!.policy.section
            : rules,
      ]
    : [];
  if (!founder) {
    if (!a.submitted) return;
    return {
      ...task("approvePage", "Review submitted page", "Record Decision", [
        choice("decision", "Review", ["Approve", "Correct"]),
        {
          ...field("message", "Section and correction"),
          when: ["decision", "Correct"],
        },
        {
          ...agree(
            "checked",
            "I verified delivery, pricing, policies, FAQs, community and claims.",
          ),
          when: ["decision", "Approve"],
        },
      ]),
      details: [a.submitted.id, ...details],
    };
  }
  if (!draft || a.correction) return edit(ctx);
  if (!a.communityDone)
    return task(
      "community",
      "Do paying customers get access to a private community?",
      "Next",
      [
        choice(
          "plan",
          "Eligible plan",
          ["Skip", "All plans", ...a.plans!.map((p) => p.name)],
          "Skip",
        ),
        field("destination", "Private HTTPS link", "text", "", true),
      ],
    );
  const inv = await inventoryPage(ctx);
  const stock = [{ ...inv, secondary: undefined }, ...(inv.secondary ?? [])];
  if (
    inv.kind.startsWith("activate-") ||
    inv.kind.startsWith("verification-") ||
    !a.inventory
  )
    return inv;
  if (
    !a.submitted &&
    a.publicPage?.draft &&
    JSON.stringify(a.publicPage.draft) === JSON.stringify(draft)
  ) {
    const t = !a.welcome
      ? task(
          "welcome",
          "Welcome, " + a.greeting + ".",
          "See Affiliates",
          [],
          "Affiliates have seven days from Ready to submit the first live link to an approved post. That submission starts the 14-day campaign.",
        )
      : task(
          "ready",
          a.firstAt ? "Your campaign" : "Waiting for the first live link",
        );
    t.details = [
      "Ready · " + iso(a.readyAt!),
      "First link due · " + iso(a.readyAt! + 7 * DAY),
      ...(!a.firstAt ? ["You can sell directly until launch."] : []),
      ...(!a.partners?.length
        ? ["We’ll let you know when there’s a match."]
        : []),
    ];
    if (!a.welcome) t.details.push("Seif · support@proovd.co");
    t.secondary = [
      ...(!a.welcome ? [task("skipWelcome", "Skip", "Skip")] : []),
      edit(ctx),
      ...stock,
    ];
    return t;
  }
  return {
    ...(a.submitted
      ? task("inReview", "Your page is in review.")
      : task("submitPage", "Preview your campaign page.", "Send for Review", [
          agree("correct", "The plans, claims and disclosures are accurate."),
        ])),
    details,
    secondary: [edit(ctx), ...stock],
  };
}
export async function readyAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { c, db, services, actor, now, ref } = ctx,
    a = c.data;
  if (k === "editPage") {
    a.draft = z
      .object({
        headline: answer,
        description: answer,
        access: answer,
        refunds: answer,
        update: z.string().max(4000),
      })
      .strict()
      .parse(v);
    delete a.submitted;
    delete a.correction;
  } else if (k === "community") {
    if (v.plan !== "Skip") {
      const link = z.string().url().parse(v.destination);
      const url = new URL(link);
      check(url.protocol === "https:" && !url.username && !url.password);
      a.community = seal(ctx, link);
      if (v.plan !== "All plans") {
        const p = a.plans!.find((x) => x.name === v.plan);
        check(p);
        a.communityPlan = p.id;
      }
    }
    a.communityDone = true;
  } else if (k === "submitPage") {
    check(v.correct === true && a.draft && a.offer && a.communityDone);
    a.submitted = {
      id: ref,
      draft: a.draft,
      by: actor.id,
      at: now,
      offer: a.offer.id,
    };
    return snapshot(ctx, "submitted", a.submitted);
  } else if (k === "approvePage") {
    check(
      actor.role === "admin" &&
        a.submitted &&
        a.submitted.offer === a.offer?.id &&
        JSON.stringify(a.submitted.draft) === JSON.stringify(a.draft),
    );
    if (v.decision === "Correct") {
      a.correction = answer.parse(v.message);
      delete a.submitted;
      await services.notify(db, c.seller, "correction", ref, a.correction);
      return { section: a.correction };
    }
    check(
      v.decision === "Approve" &&
        v.checked === true &&
        cleared(c) &&
        a.confirmed?.terms === termsDigest &&
        a.allowance &&
        a.agreement?.final &&
        a.receipt &&
        a.paidAt &&
        a.application?.decision === "Approve" &&
        !a.taxReview &&
        a.sellerCheck?.ready &&
        !a.paused,
      "Complete the checks before approval.",
    );
    check(
      !a.policyReview &&
        !a.disconnected &&
        !a.shortfall &&
        a.communityDone &&
        a.prior &&
        (await verifiedSeller(ctx)),
      "Recheck the seller and page before approval.",
    );
    // Re-read immutable records under the campaign lock. A copied readiness flag is insufficient.
    const proof = await db.query(
      `select 1 from pilot_snapshots r
      join pilot_snapshots s on s.campaign_id=r.campaign_id and s.id=$3 and s.kind='B1 B2'
      join pilot_snapshots d on d.campaign_id=r.campaign_id and d.id=$4 and d.kind='submitted'
      where r.campaign_id=$1 and r.id=$2 and r.kind='receipt' and r.body->>'signed'=$10 and (s.id::text=$10 or s.body->'B2'->>'replaces'=any($11::text[]))
      and r.body->'total'=s.body->'B2'->'quote'->'total' and r.body->>'total'=$5
      and r.body->>'at'=$6 and s.body->'founder'->>'account'=$7
      and s.body->'proovd'->>'account'=s.actor and s.body->'B2'->'offer'->>'id'=$8
      and d.body=$9::jsonb`,
      [
        c.id,
        a.receipt.id,
        a.agreement.final,
        a.submitted.id,
        String(a.receipt.amount),
        iso(a.paidAt),
        c.seller,
        a.offer.id,
        JSON.stringify(a.submitted),
        a.originalListingAgreement ?? a.agreement.final,
        a.priorAgreements ?? [],
      ],
    );
    check(
      proof.rowCount === 1,
      "Check the signed offer, receipt and submission.",
    );
    for (const p of a.plans!)
      check(await available(ctx, p.id), "Add access for " + p.name);
    a.publicPage = a.submitted;
    a.approvedOffer = a.offer.id;
    delete a.submitted;
    a.finalApproval = now;
    if (!a.readyAt) {
      check(
        now >= a.paidAt && now <= a.paidAt + 7 * DAY,
        "The Ready deadline passed.",
      );
      transition(c, "ready");
      a.readyAt = now;
      for (const to of [c.seller, actor.id])
        await services.notify(
          db,
          to,
          "ready",
          ref,
          "Ready " + iso(now) + " · First link due " + iso(now + 7 * DAY),
        );
    }
    return snapshot(ctx, "approved page", {
      version: a.publicPage.id,
      ready: a.readyAt,
      deadline: a.readyAt + 7 * DAY,
    });
  } else a.welcome = true;
  return { step: k };
}
