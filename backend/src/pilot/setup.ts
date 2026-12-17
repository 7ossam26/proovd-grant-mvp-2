import { z } from "zod";
import { check, type Context } from "./kernel.js";
import {
  task,
  agree,
  field,
  choice,
  answer,
  nextStep,
  type Task,
} from "./pages.js";
import { snapshot } from "./policies.js";
import { connectSeller, sellerPage } from "./seller.js";
const unlimited = "My product doesn’t use credits or usage limits";
const limited = "Set an allowance";
const promise =
  "I understand that I’ll give each affiliate one free month with the access shown here once we both accept.";
declare module "./kernel.js" {
  interface Answers {
    allowance?: {
      mode: string;
      scope: string;
      amount?: string;
      at: number;
      id: string;
    };
  }
}
export function allowancePage(ctx: Context) {
  const { name, data: a } = ctx.c;
  const page = task(
    "allowance",
    "Once you both accept, each affiliate gets one free month of " + name + ".",
    "Confirm Access",
    [
      field("scope", "Plan and included features", "text", a.allowance?.scope),
      choice(
        "mode",
        "Usage",
        [limited, unlimited],
        a.allowance?.mode ?? limited,
      ),
      {
        ...field(
          "amount",
          "Amount, units, coverage and limits",
          "textarea",
          a.allowance?.amount,
        ),
        when: ["mode", limited],
      },
      agree("promise", promise),
    ],
    a.headcount
      ? "Plan for about " + a.headcount + " affiliates initially."
      : undefined,
  );
  page.help =
    "For a one-time product, give equivalent temporary access. Each month starts on first successful activation and ends at the same UTC time the next month, clamped to its last day. No card, automatic billing or posting obligation.";
  return page;
}
export function setupPage(ctx: Context): Task | undefined {
  const { actor, c } = ctx,
    a = c.data;
  const step = nextStep(c);
  if (actor.role === "admin" && a.confirmed)
    return {
      ...task("waiting", a.allowance && !a.sellerCheck?.ready ? "Waiting for the founder to finish Stripe setup." : "Application in progress.",undefined,[],a.sellerCheck?.reason),
      details: [
        a.allowance
          ? a.allowance.scope + " · " + (a.allowance.amount ?? unlimited)
          : "Waiting for the free month commitment.",
      ],
    };
  if (actor.role !== "founder") return;
  if (step === "allowance") return allowancePage(ctx);
  if (step === "connect")
    return { ...sellerPage(ctx), secondary: [allowancePage(ctx)] };
}
export async function setupAction(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { c, actor, now, ref } = ctx,
    a = c.data;
  check(actor.role === "founder" && c.stage === "setup");
  if (kind === "connect") return connectSeller(ctx, v);
  if (kind === "allowance") {
    const value = z
      .discriminatedUnion("mode", [
        z
          .object({
            mode: z.literal(limited),
            scope: answer,
            amount: answer,
            promise: z.literal(true),
          })
          .strict(),
        z
          .object({
            mode: z.literal(unlimited),
            scope: answer,
            promise: z.literal(true),
          })
          .strict(),
      ])
      .parse(v);
    check(
      !a.agreement &&
        !a.attempt &&
        !a.receipt &&
        (!a.application || a.application.decision === "Approve"),
      "Wait for the current review before changing the commitment.",
    );
    if (a.application) {
      delete a.application;
      await ctx.services.notify(
        ctx.db,
        a.reviewer!,
        "review allowance",
        ref,
        "Review the changed commitment before continuing. /pilot/admin/" + c.id,
      );
    }
    a.allowance = { ...value, id: ref, at: now };
    return snapshot(ctx, "allowance", {
      ...a.allowance,
      promise,
      actor: actor.id,
      dueFrom: "Mutual acceptance and receipt of required activation details",
      methods: [
        "Single-use code with URL",
        "Private invitation",
        "Consented email activation",
      ],
      oneTime: "Equivalent temporary access",
      hours: 48,
      starts: "first successful activation",
      months: 1,
    });
  }
  check(false);
}
