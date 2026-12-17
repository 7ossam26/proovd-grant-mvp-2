import { z } from "zod";
import { check, type Campaign, type Context, type Services } from "./kernel.js";

export type Field = {
  key: string;
  label: string;
  type: string;
  value?: string | boolean | number;
  choices?: string[];
  optional?: boolean;
  when?: [string, string];
  href?: string;
};
export type Task = {
  invitation?: { name: string; product: string };
  audience?: { product: string; followers?: number };
  media?: string;
  logo?: string;
  notice?: string;
  kind: string;
  title: string;
  hint?: string;
  button?: string;
  fields?: Field[];
  details?: string[];
  checkout?: { seller: string[]; policies: string[] };
  help?: string;
  links?: { label: string; url: string }[];
  secondary?: Task[];
};
export const field = (
  key: string,
  label: string,
  type = "text",
  value?: Field["value"],
  optional = false,
): Field => ({ key, label, type, value, optional });
export const choice = (
  key: string,
  label: string,
  choices: string[],
  value?: string,
): Field => ({ key, label, choices, type: "choice", value });
export const agree = (key: string, label: string): Field =>
  field(key, label, "checkbox");
export const task = (
  kind: string,
  title: string,
  button?: string,
  fields: Field[] = [],
  hint?: string,
): Task => ({ kind, title, button, fields, hint });
export const answer = z.string().trim().min(1).max(4000);
export const email = z.string().trim().email().max(254).toLowerCase();
export const site = z
  .string()
  .trim()
  .max(2048)
  .transform((s, ctx) => {
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
      if (
        !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
        u.username ||
        u.password ||
        u.port ||
        u.hash ||
        u.search ||
        /\s|\\|@/.test(s) ||
        /\.(local|internal|localhost|test|invalid|lan|onion)$/.test(
          u.hostname,
        ) ||
        u.hostname
          .split(".")
          .some((x) => !x || x.length > 63 || /^-|-$/.test(x))
      )
        throw Error();
      return u.href;
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a public website." });
      return z.NEVER;
    }
  });
export const lines = z
  .string()
  .max(30000)
  .transform((s) =>
    s
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean),
  );
export function servicesFor(synthetic: boolean): Services {
  return {
    synthetic,
    clock: Date.now,
    async notify(db, to, kind, ref, body) {
      await db.query(
        "insert into pilot_outbox(recipient,kind,reference,body,synthetic) values($1,$2,$3,$4,$5) on conflict do nothing",
        [to, kind, ref, body, synthetic],
      );
    },
  };
}
export function nextStep(c: Campaign): string {
  const a = c.data;
  if (!a.problem) return "problem";
  if (!a.solution) return "solution";
  if (!a.site) return "website";
  if (!a.reach) return "reach";
  if (!a.positioning) return "positioning";
  if (!a.assets) return "discounts";
  if (!a.review || ["failed", "canceled"].includes(a.review.status))
    return "check";
  if (!a.confirmed) return "policies";
  if (!a.allowance) return "allowance";
  if (!a.sellerCheck?.ready) return "connect";
  if (a.application?.decision === "Request changes")
    return a.application.field!;
  if (a.application?.decision !== "Approve") return "application";
  if (!a.profile) return "profile";
  if (a.potential === undefined) return "potential";
  if (!a.split) return "split";
  if (!a.offer) return "plans";
  return "tests";
}
export function basics(c: Campaign, step: string): Task {
  const a = c.data;
  switch (step) {
    case "problem":
    case "solution": {
      const problem = step === "problem";
      return task(
        step,
        problem
          ? "This is how we understood the problem"
          : "This is how we understood your solution",
        problem ? "Confirm Problem" : "Confirm Solution",
        [
          field(
            "answer",
            problem ? "The problem" : "Your solution",
            "textarea",
            a[step] ?? (problem ? a.introProblem : a.introSolution),
          ),
        ],
      );
    }
    case "website":
      return {
        ...task(step, "Confirm this is your live website", "Confirm Website", [
          field(
            "main",
            "Live website",
            "site",
            a.site?.main ?? a.suggestedSite,
          ),
          field(
            "others",
            "Other domains, one per line",
            "textarea",
            (a.site?.others ?? a.suggestedDomains)?.join("\n"),
            true,
          ),
          agree(
            "authorized",
            "I own these sites or can offer this product there.",
          ),
        ]),
        help: "Open the site and check that it works. Include each domain you use to sell this product. Confirm again after any change.",
      };
    case "reach":
      return {
        audience: { product: c.name, followers: a.followers },
        ...task(
          step,
          a.followers
            ? "We think we can get affiliates with " +
                a.followers.toLocaleString("en-US") +
                " combined followers to share " +
                c.name +
                "."
            : "See how affiliates could share " + c.name + ".",
          "Next",
          [],
          "Audiences can overlap. We can’t guarantee posts, views or sales.",
        ),
      };
    case "positioning":
      return {
        ...task(
          step,
          "What do people use today, and why would they switch?",
          "Next",
          [field("answer", "Your positioning", "textarea", a.positioning)],
        ),
        secondary: ["problem", "solution", "website"].map((k) => basics(c, k)),
      };
    default:
      return task("waiting", "Your answers are saved.");
  }
}
export async function saveBasics(ctx: Context, kind: string, values: unknown) {
  const { c, actor, now } = ctx,
    a = c.data;
  const step = nextStep(c);
  check(
    c.stage === "setup" &&
      (step === kind ||
        (["problem", "solution", "website"].includes(kind) &&
          step === "positioning")),
  );
  if (a.application?.decision === "Request changes") {
    check(a.application.field === kind);
    delete a.application;
    if (kind === "website" || kind === "solution") {
      delete a.review;
      delete a.observation;
    }
  }
  if (kind === "problem" || kind === "solution" || kind === "positioning") {
    a[kind] = z.object({ answer }).strict().parse(values).answer;
  } else if (kind === "website") {
    const v = z
      .object({
        main: site,
        others: lines.pipe(z.array(site).max(30)),
        authorized: z.literal(true),
      })
      .strict()
      .parse(values);
    const domains = new Set([new URL(v.main).hostname]);
    const others: string[] = [];
    for (const u of v.others) {
      const host = new URL(u).hostname;
      if (!domains.has(host)) {
        domains.add(host);
        others.push(new URL(u).origin);
      }
    }
    // Confirmation belongs to exactly one set of sites.
    if (
      a.site &&
      (a.site.main !== v.main ||
        JSON.stringify(a.site.others) !== JSON.stringify(others))
    ) {
      delete a.review;
      delete a.observation;
    }
    a.site = { main: v.main, others, at: now, by: actor.id };
    return a.site;
  } else if (kind === "reach") a.reach = true;
  else check(false);
  return { step: kind };
}
declare module "./kernel.js" {
  interface Answers {
    greeting?: string;
    introProblem?: string;
    introSolution?: string;
    accepted?: boolean;
    headcount?: number;
    candidates?: number;
    followers?: number;
    source?: string;
    estimateDate?: string;
    site?: { main: string; others: string[]; by: string; at: number };
    reach?: boolean;
    positioning?: string;
    suggestedDomains?: string[];
    verifiedBrowser?: { digest: string; until: number; existing: boolean };
    codeSentAt?: number;
  }
}
