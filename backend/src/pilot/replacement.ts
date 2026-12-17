import { check, type Answers, type Context } from "./kernel.js";
import { answer, agree, choice, field, task, type Task } from "./pages.js";
import { snapshot } from "./policies.js";
import { editor, planLines, priced, type Plan } from "./offers.js";
import { cleared, matrix, run } from "./matrix.js";
import { listing, sign } from "./listing.js";
import { available } from "./delivery.js";
import { verifiedSeller } from "./checkout.js";

type Revision = {
  original: string;
  reason: string;
  approved?: string;
  plans: Plan[];
  offer?: Answers["offer"];
  runs?: Answers["runs"];
  agreement?: Answers["agreement"];
};
declare module "./kernel.js" {
  interface Answers {
    paidRevision?: Revision;
    originalListingAgreement?: string;
    replacingAgreement?: string;
  }
}
// The draft borrows the normal plan matrix and B1/B2 process, but can never run listing payment.
function draft(ctx: Context, r: Revision): Context {
  const a = ctx.c.data;
  return {
    ...ctx,
    c: {
      ...ctx.c,
      stage: "setup",
      data: {
        ...a,
        plans: r.plans,
        offer: r.offer,
        runs: r.runs,
        agreement: r.agreement,
        attempt: undefined,
        receipt: undefined,
        paidRevision: undefined,
        replacingAgreement: r.original,
      },
    },
  };
}
const wrap = (t: Task): Task => ({
  ...t,
  kind: "change-" + t.kind,
  secondary: undefined,
});
export function changeTasks(ctx: Context): Task[] {
  const { actor, c } = ctx,
    a = c.data,
    r = a.paidRevision;
  const founder = actor.role === "founder" && actor.id === c.seller;
  if (
    (!founder && !(actor.role === "admin" && actor.id === a.reviewer)) ||
    !a.receipt ||
    !a.agreement?.final ||
    !a.plans ||
    a.closed ||
    a.disconnected ||
    a.withdrawal ||
    !["paid", "ready", "live", "referrals"].includes(c.stage)
  )
    return [];
  if (!r)
    return founder
      ? [
          task(
            "change-request",
            "What needs to change?",
            "Request Review",
            [
              field("reason", "Proposed plan changes"),
              agree("confirm", "Existing purchases keep their terms."),
            ],
            "Your current offer stays in place during review.",
          ),
        ]
      : [];
  const cancel = task(
    "change-cancel",
    "Keep the existing offer",
    "Discard Changes",
    [agree("confirm", "Discard the proposed changes.")],
  );
  const tasks: Task[] = [cancel];
  if (!r.approved) {
    if (!founder)
      tasks.unshift(
        task(
          "change-review",
          "Review the proposed plan changes.",
          "Save Decision",
          [
            choice("decision", "Decision", [
              "Allow revision",
              "Keep signed offer",
            ]),
            field("proof", "Review notes"),
          ],
          r.reason,
        ),
      );
    return tasks;
  }
  const alt = draft(ctx, r);
  const details = r.plans.map((p) => planLines(p, ctx.now));
  if (!r.offer) {
    if (founder)
      tasks.unshift(...r.plans.map((p) => wrap(editor(p))), {
        ...task(
          "change-submit",
          "Review your revised plans.",
          "Submit for Testing",
          [agree("confirm", "Access and product claims remain accurate.")],
        ),
        details,
      });
  } else if (!cleared(alt.c)) {
    if (!founder) {
      const m = matrix(alt)!;
      tasks.unshift(
        ...[m, ...(m.secondary ?? [])].map((t) => ({
          ...wrap(t),
          details: [...details, ...(t.details ?? [])],
        })),
      );
    }
  } else {
    const t = listing(alt);
    if (t && ["quote", "sign", "countersign"].includes(t.kind) && t.button)
      tasks.unshift({
        ...wrap(t),
        title: t.kind === "quote" ? "Review your revised offer." : t.title,
        fields:
          t.kind === "quote"
            ? [
                agree(
                  "confirm",
                  "Prepare a replacement agreement for future purchases.",
                ),
              ]
            : t.fields,
        hint: "No additional listing payment. Existing orders keep their terms.",
        details: [...details, ...(t.details ?? [])],
      });
  }
  return tasks;
}
export async function changeAction(
  ctx: Context,
  key: string,
  v: Record<string, unknown>,
) {
  const { c, services, db, ref, actor, now } = ctx,
    a = c.data,
    r = a.paidRevision;
  check(
    changeTasks(ctx).some((t) => t.kind === key) &&
      a.reviewer &&
      a.agreement?.final,
  );
  const notify = (kind: string, body: string) =>
    services.notify(
      db,
      actor.role === "admin" ? c.seller : a.reviewer!,
      kind,
      ref,
      body,
    );
  const k = key.slice(7);
  if (k === "request") {
    check(v.confirm === true);
    a.paidRevision = {
      original: a.agreement.final,
      reason: answer.parse(v.reason),
      plans: structuredClone(a.plans!),
    };
    await notify(
      "paid revision request",
      "Review the proposed changes in Management.",
    );
    return snapshot(ctx, "paid revision request", a.paidRevision);
  }
  check(r && r.original === a.agreement.final);
  if (k === "cancel" || k === "review") {
    const approved = k === "review" && v.decision === "Allow revision";
    if (k === "cancel") check(v.confirm === true);
    else check(approved || v.decision === "Keep signed offer");
    const proof = k === "review" ? answer.parse(v.proof) : "Discarded";
    if (approved) r.approved = ref;
    else delete a.paidRevision;
    await notify(
      "paid revision decision",
      approved
        ? "Edit the proposed plans in Management."
        : "The existing offer is unchanged.",
    );
    return snapshot(ctx, "paid revision decision", {
      original: r.original,
      approved,
      proof,
    });
  }
  check(r.approved);
  if (k.startsWith("edit-")) {
    const p = r.plans.find((p) => p.id === k.slice(5));
    check(p);
    const next = priced(v, p.id);
    check(
      next.billing === p.billing &&
        !r.plans.some(
          (x) => x !== p && x.name.toLowerCase() === next.name.toLowerCase(),
        ),
      "Keep the billing type and use a distinct name.",
    );
    if (next.highlight) for (const item of r.plans) item.highlight = false;
    Object.assign(p, next);
    return { draft: p.id };
  }
  if (k === "submit") {
    check(v.confirm === true && r.plans.filter((p) => p.entry).length === 1);
    r.offer = await snapshot(ctx, "offer", {
      plans: r.plans,
      prior: r.original,
      review: r.approved,
      policy: a.confirmed!.id,
      application: a.application!.id,
      allowance: a.allowance!.id,
    });
    await notify("revision tests", "Test every proposed plan before signing.");
    return r.offer;
  }
  const alt = draft(ctx, r);
  if (k.startsWith("run-")) {
    const result = await run(alt, k, v);
    r.runs = alt.c.data.runs;
    if (cleared(alt.c))
      await notify(
        "revision tested",
        "Check the revised agreement and sign if correct.",
      );
    return result;
  }
  check(k === "sign" || k === "countersign" || k === "quote");
  if (k === "quote") check(v.confirm === true);
  const result = await sign(
    alt,
    k,
    k === "quote" ? { bonus: a.agreement.bonus } : v,
  );
  r.agreement = alt.c.data.agreement;
  if (k === "sign")
    await notify(
      "revision signed",
      "Review the updated agreement and offer before countersigning.",
    );
  if (k === "countersign") {
    check(
      r.agreement?.final &&
        r.offer &&
        cleared(alt.c) &&
        (await verifiedSeller(ctx)) &&
        !a.paused,
    );
    if (a.publicPage)
      for (const p of r.plans)
        check(await available(ctx, p.id), "Replenish access before approval.");
    a.originalListingAgreement ??= r.original;
    (a.priorAgreements ??= []).push(r.original);
    Object.assign(a, {
      plans: r.plans,
      offer: r.offer,
      runs: r.runs,
      agreement: r.agreement,
    });
    delete a.submitted;
    if (a.publicPage) {
      a.publicPage = {
        ...a.publicPage,
        offer: r.offer.id,
        at: now,
        by: actor.id,
        id: ref,
      };
      a.approvedOffer = r.offer.id;
      a.finalApproval = now;
    }
    delete a.paidRevision;
    for (const p of a.partners ?? [])
      if (p.accepted && !p.declined)
        await services.notify(
          db,
          p.account,
          "offer updated",
          ref,
          "Review the changed offer before any further promotion. Your signed terms and earned amounts are preserved.",
        );
  }
  return result;
}
