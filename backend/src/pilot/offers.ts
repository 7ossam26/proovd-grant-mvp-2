import { picture, upload } from "./media.js";
import { z } from "zod";
import { check, months, type Context } from "./kernel.js";
import {
  task,
  choice,
  field,
  answer,
  agree,
  email,
  nextStep,
  type Task,
} from "./pages.js";
import { snapshot } from "./policies.js";

export const money = (n: number) => "$" + (n / 100).toFixed(2);
const amount = z
  .string()
  .regex(/^\d{1,7}(\.\d{1,2})?$/)
  .transform((s) => {
    const [whole, cents = ""] = s.split(".");
    return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
  });
const profile = z
  .object({
    legal: answer,
    trading: answer,
    address: answer,
    email,
    username: answer,
    phone: z.string().regex(/^\+?[0-9 ()-]{10,24}$/),
    birthday: z.string().date(),
    avatar: z
      .enum([
        "01",
        "02",
        "03",
        "04",
        "05",
        "06",
        "07",
        "08",
        "09",
        "10",
        "11",
        "12",
      ])
      .or(upload),
  })
  .strict();
const planInput = z
  .object({
    name: answer,
    audience: answer,
    features: answer,
    limits: answer,
    devices: answer,
    billing: z.enum(["Monthly", "One-time"]),
    price: amount,
    intro: z.union([amount, z.literal("")]).optional(),
    discount: z.union([amount, z.literal("")]),
    entry: z.boolean(),
    highlight: z.boolean(),
  })
  .strict();
export function priced(v: unknown, id: string) {
  const p = planInput.parse(v);
  check(
    p.billing === "Monthly" || typeof p.intro !== "number",
    "A one-time plan cannot renew.",
  );
  const discount = p.discount || 0,
    regular = p.price - discount,
    first = (typeof p.intro === "number" ? p.intro : p.price) - discount;
  const floor = p.entry ? 1800 : 2000;
  check(
    first >= floor && regular >= floor,
    "Each payment must be at least " + money(floor) + " after discounts.",
  );
  return { ...p, id, regular, first };
}
export type Plan = ReturnType<typeof priced>;
declare module "./kernel.js" {
  interface Answers {
    profile?: z.infer<typeof profile>;
    potential?: number;
    split?: boolean;
    plans?: Plan[];
    offer?: { id: string; digest: string };
    interview?: { id: string; slot: string; confirmed: boolean };
  }
}
export function planLines(p: Plan, now: number) {
  return [
    p.name + (p.entry ? " · Entry plan" : ""),
    p.audience,
    p.features,
    p.limits,
    p.devices,
    p.billing === "Monthly"
      ? p.first === p.regular
        ? money(p.regular) +
          "/month · Next charge " +
          new Date(months(now, 1)).toISOString().slice(0, 10)
        : "First month " +
          money(p.first) +
          ", then " +
          money(p.regular) +
          "/month from " +
          new Date(months(now, 1)).toISOString().slice(0, 10)
      : "One-time price " + money(p.first),
  ].join("\n");
}
export function editor(p?: Plan): Task {
  return task(
    p ? "edit-" + p.id : "plan",
    p ? "Edit " + p.name : "Add a plan",
    "Save Plan",
    [
      field("name", "Plan name", "text", p?.name),
      field("audience", "Who it’s for", "text", p?.audience),
      field("features", "Features", "textarea", p?.features),
      field(
        "limits",
        "Usage, resets, expiry and export limits",
        "textarea",
        p?.limits,
      ),
      field(
        "devices",
        "Devices, access period and data use",
        "text",
        p?.devices,
      ),
      choice("billing", "Billing", ["One-time", "Monthly"], p?.billing),
      field(
        "price",
        "Regular price in USD",
        "text",
        p && String(p.price / 100),
      ),
      {
        ...field(
          "intro",
          "First month in USD, if different",
          "text",
          p?.intro ? String(p.intro / 100) : "",
          true,
        ),
        when: ["billing", "Monthly"],
      },
      field(
        "discount",
        "Discount on each payment in USD",
        "text",
        String((p?.discount || 0) / 100),
      ),
      field(
        "entry",
        "Entry plan · $18 minimum",
        "checkbox",
        p?.entry ?? false,
        true,
      ),
      field(
        "highlight",
        "Show this plan first",
        "checkbox",
        p?.highlight ?? false,
        true,
      ),
    ],
    "Other paid plans start at $20 after discounts.",
  );
}
export function offerPage(ctx: Context): Task | undefined {
  const { actor, c, now } = ctx,
    a = c.data,
    plans = a.plans ?? [];
  if (
    actor.role !== "founder" ||
    c.stage !== "setup" ||
    a.application?.decision !== "Approve"
  )
    return;
  switch (nextStep(c)) {
    case "profile":
      return task("profile", "Complete your profile.", "Match Me", [
        choice(
          "avatar",
          "Pick your profile picture",
          Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")),
        ),
        field("legal", "Legal name", "text", a.greeting),
        field("trading", "Trading name"),
        field("address", "Business or mailing address"),
        field("email", "Notice email", "email"),
        field("username", "Username"),
        field("phone", "Phone", "tel"),
        field("birthday", "Birthday", "date"),
      ]);
    case "potential":
      return task(
        "potential",
        a.candidates
          ? a.candidates +
              (a.candidates === 1
                ? " potential affiliate for "
                : " potential affiliates for ") +
              c.name
          : "We’re still looking for matches.",
        "Next",
        [],
        a.candidates
          ? "Based on profiles reviewed " +
              a.estimateDate +
              ". No posts or sales are guaranteed."
          : undefined,
      );
    case "split":
      return {
        ...task("split", "How the first payment is shared.", "Set Plans"),
        details: [
          "Referred · 42% for you, 50% for the affiliate and 8% for Proovd.",
          "Other covered sales · 92% for you and 8% for Proovd.",
          "Before costs. Monthly renewals have no campaign fee.",
        ],
      };
    case "plans":
      if (!plans.length) return editor();
      return {
        ...task(
          "preview",
          "Choose your plan",
          "Submit for Testing",
          [
            agree(
              "ready",
              "My product works today. Access starts after payment.",
            ),
          ],
          "Access after payment. Preview only.",
        ),
        details: plans.map((p) => planLines(p, now)),
        secondary: [editor(), ...plans.map(editor)],
      };
  }
}
declare module "./kernel.js" {
  interface Answers {
    revisionRequest?: { id: string; reason: string; signed: string };
    priorAgreements?: string[];
  }
}
export function revisionPage(ctx: Context): Task[] {
  const { c, actor } = ctx,
    a = c.data;
  if (
    a.agreement?.founder &&
    a.offer &&
    c.stage === "setup" &&
    !a.attempt &&
    !a.paidAt
  ) {
    if (a.revisionRequest) {
      if (actor.role !== "admin" || actor.id !== a.reviewer) return [];
      return [
        task(
          "reviewRevision",
          "Review the requested changes.",
          "Save Decision",
          [
            choice("decision", "Decision", [
              "Reopen plans",
              "Keep signed offer",
            ]),
            field("proof", "Review notes"),
          ],
          a.revisionRequest.reason,
        ),
      ];
    }
    if (actor.role === "founder")
      return [
        task(
          "requestRevision",
          "What needs to change?",
          "Request Review",
          [
            field("reason", "Changes to the signed offer"),
            agree(
              "confirm",
              "If approved, we’ll retest the plans and sign a new agreement.",
            ),
          ],
          "Listing payment waits for review.",
        ),
      ];
  }
  if (
    actor.role !== "founder" ||
    !a.offer ||
    c.stage !== "setup" ||
    a.agreement?.founder ||
    a.attempt ||
    a.paidAt
  )
    return [];
  return [
    task(
      "reviseOffer",
      "Review plans",
      "Reopen Plans",
      [
        agree(
          "reset",
          "I understand every plan must pass testing again and the previous quote will expire.",
        ),
      ],
      "Saved plans stay available for editing.",
    ),
  ];
}
export async function reviewRevision(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { c, actor, now, ref, services, db } = ctx,
    a = c.data;
  check(
    revisionPage(ctx).some((t) => t.kind === kind) &&
      a.agreement?.founder &&
      a.reviewer,
  );
  const signed = a.agreement.final ?? a.agreement.id;
  if (kind === "requestRevision") {
    check(
      actor.role === "founder" &&
        actor.id === c.seller &&
        v.confirm === true &&
        !a.revisionRequest,
    );
    a.revisionRequest = { id: ref, reason: answer.parse(v.reason), signed };
    await services.notify(
      db,
      a.reviewer,
      "revision requested",
      ref,
      "Review the proposed changes before listing payment.",
    );
    return snapshot(ctx, "offer change request", {
      ...a.revisionRequest,
      at: now,
    });
  }
  const request = a.revisionRequest;
  check(
    actor.role === "admin" &&
      actor.id === a.reviewer &&
      request?.signed === signed,
  );
  const decision = z
    .enum(["Reopen plans", "Keep signed offer"])
    .parse(v.decision);
  const proof = answer.parse(v.proof);
  delete a.revisionRequest;
  if (decision === "Reopen plans") {
    (a.priorAgreements ??= []).push(signed);
    delete a.agreement;
    delete a.offer;
    delete a.runs;
    delete a.inventory;
  }
  await services.notify(
    db,
    c.seller,
    "revision reviewed",
    ref,
    decision + " · " + proof,
  );
  return snapshot(ctx, "offer change decision", {
    request,
    decision,
    proof,
    at: now,
  });
}
export async function reviseOffer(ctx: Context, v: Record<string, unknown>) {
  const a = ctx.c.data;
  check(
    revisionPage(ctx).some((t) => t.kind === "reviseOffer") &&
      a.offer &&
      v.reset === true,
  );
  const previous = a.offer;
  delete a.agreement;
  delete a.offer;
  delete a.runs;
  delete a.inventory;
  return snapshot(ctx, "offer revision", {
    previous,
    at: ctx.now,
    actor: ctx.actor.id,
  });
}
export async function offerAction(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { actor, c, now, ref } = ctx,
    a = c.data;
  check(
    actor.role === "founder" &&
      a.application?.decision === "Approve" &&
      c.stage === "setup" &&
      !a.offer &&
      !a.attempt &&
      !a.agreement &&
      !a.paidAt,
  );
  if (kind === "profile") {
    const data = profile.parse(v);
    check(
      months(Date.parse(data.birthday), 216) <= now,
      "You must be at least 18.",
    );
    a.profile = { ...data, avatar: await picture(data.avatar) };
  } else if (kind === "potential") a.potential = a.candidates ?? 0;
  else if (kind === "split") a.split = true;
  else if (kind === "preview") {
    check(
      v.ready === true &&
        a.plans?.length &&
        a.plans.filter((p) => p.entry).length === 1,
      "Choose one entry plan.",
    );
    delete a.runs;
    a.offer = await snapshot(ctx, "offer", {
      plans: a.plans,
      application: a.application.id,
      policy: a.confirmed!.id,
      allowance: a.allowance!.id,
    });
    return a.offer;
  } else {
    const plans = a.plans ?? [];
    const old = plans.find((p) => "edit-" + p.id === kind);
    check(kind === "plan" || old);
    const plan = priced(v, ref);
    const rest = plans.filter((p) => p !== old);
    check(
      !rest.some((p) => p.name.toLowerCase() === plan.name.toLowerCase()),
      "Choose distinct plan names.",
    );
    check(
      !plan.entry || !rest.some((p) => p.entry),
      "You can only designate one entry plan.",
    );
    if (plan.highlight) for (const p of rest) p.highlight = false;
    a.plans = [...rest, plan].sort(
      (l, r) => Number(r.highlight) - Number(l.highlight),
    );
    return { plan: plan.id, regular: plan.regular, first: plan.first };
  }
  return { step: kind };
}
