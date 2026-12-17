import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import type { TokenService } from "../auth/token-service.js";
import { z } from "zod";
import {
  DAY,
  check,
  createCampaign,
  type Campaign,
  type Context,
  type Services,
} from "./kernel.js";
import {
  task,
  field,
  answer,
  site,
  email,
  lines,
  nextStep,
  basics,
} from "./pages.js";

export const invitation = task("invite", "Invite a Founder", "Send Invite", [
  field("name", "Founder"),
  field("email", "Email", "email"),
  field("product", "Product"),
  field(
    "earlier",
    "Earlier campaign ID for this product (optional)",
    "text",
    "",
    true,
  ),
  field("site", "Website", "site"),
  field("domains", "Other domains, one per line", "textarea", "", true),
  field("problem", "Problem", "textarea"),
  field("solution", "Solution", "textarea"),
  field(
    "profiles",
    "Affiliate profile and followers, one pair per line",
    "textarea",
    "",
    true,
  ),
  field("source", "Estimate source", "text", "", true),
  field("asOf", "Estimate date", "date", "", true),
  field("headcount", "Estimated initial affiliates", "number", "", true),
]);
export async function invite(
  db: PoolClient,
  tokens: TokenService,
  services: Services,
  admin: string,
  input: unknown,
) {
  const v = z
    .object({
      name: answer,
      product: answer,
      earlier: z.union([z.literal(""), z.string().uuid()]).optional(),
      site,
      domains: lines.pipe(z.array(site).max(30)).optional(),
      email,
      problem: answer,
      solution: answer,
      profiles: lines,
      source: z.string().max(500),
      asOf: z.union([z.literal(""), z.string().date()]),
      headcount: z.union([
        z.literal(""),
        z.coerce.number().int().positive().max(10000),
      ]),
    })
    .strict()
    .parse(input);
  const profiles = new Map<string, number>();
  for (const line of v.profiles) {
    const [profile, count, ...extra] = line.split(/[\s,]+/);
    check(
      !extra.length && /^\d{1,10}$/.test(count),
      "Enter each profile followed by its follower count.",
    );
    profiles.set(profile.toLowerCase().replace(/\/$/, ""), Number(count));
  }
  check(
    (!profiles.size && !v.headcount) ||
      (v.source.trim() && v.asOf && Date.parse(v.asOf) <= services.clock()),
    "Add the source and date for your estimate.",
  );
  const previous = v.earlier
    ? (
        await db.query(
          "select p.id,u.id owner from pilot_campaigns c join pilot_products p on p.id=c.product_id left join pilot_claims o on o.seller=p.seller join \"user\" u on u.id=coalesce(o.founder_id,p.seller) where c.id=$1 and p.name=$2 and lower(u.email)=$3 and p.synthetic=$4 and u.role='founder'",
          [v.earlier, v.product, v.email, services.synthetic],
        )
      ).rows[0]
    : undefined;
  check(
    !v.earlier || previous,
    "Earlier product unavailable. Check the product, owner and reference.",
    404,
  );
  const prospect = randomUUID(),
    pre = randomUUID(),
    draft = randomUUID();
  await db.query(
    "insert into founder_prospects(id,preferred_name,email,product_name,product_url,created_by) values($1,$2,$3,$4,$5,$6)",
    [prospect, v.name, v.email, v.product, v.site, admin],
  );
  await db.query(
    "insert into campaigns(id,rules_version,archived_at,archived_by,archived_reason) values($1,'superseded',now(),$2,'pilot_successor')",
    [pre, admin],
  );
  await db.query(
    "insert into campaign_drafts(id,prospect_id,campaign_id,status,created_by) values($1,$2,$3,'sent',$4)",
    [draft, prospect, pre, admin],
  );
  const id = await createCampaign(
    db,
    previous?.owner ?? "prospect:" + prospect,
    v.product,
    services.synthetic,
    previous?.id,
    pre,
  );
  const data = {
    reviewer: admin,
    greeting: v.name,
    introProblem: v.problem,
    introSolution: v.solution,
    suggestedSite: v.site,
    suggestedDomains: [
      ...new Map(
        (v.domains ?? [])
          .map((s) => new URL(s))
          .filter((u) => u.hostname !== new URL(v.site).hostname)
          .map((u) => [u.hostname, u.origin]),
      ).values(),
    ],
    source: v.source,
    estimateDate: v.asOf,
    headcount: v.headcount || undefined,
    candidates: profiles.size,
    followers: profiles.size
      ? [...profiles.values()].reduce((a, b) => a + b, 0)
      : undefined,
  };
  await db.query("update pilot_campaigns set data=$2 where id=$1", [id, data]);

  const token = await tokens.issue(
    { scope: "founder_draft", campaignDraftId: draft },
    { expiresAt: new Date(services.clock() + 30 * DAY), actorId: admin },
    drizzle(db),
  );
  return { id, raw: token.raw };
}
export async function pendingInvitation(ctx: Context, lock = false) {
  const { actor, c, db } = ctx;
  if (
    actor.role !== "admin" ||
    !c.synthetic ||
    c.stage !== "setup" ||
    (c.data.reviewer && c.data.reviewer !== actor.id)
  )
    return;
  const row = (
    await db.query(
      `select d.id,coalesce(d.override_recipient_email,p.email) address
     from pilot_campaigns pc join campaigns l on l.id=pc.predecessor
     join campaign_drafts d on d.campaign_id=l.id
     join founder_prospects p on p.id=d.prospect_id
     where pc.id=$1 and l.rules_version='superseded'
       and d.status in ('sent','expired') and p.claimed_user_id is null
       and d.anonymised_at is null and p.anonymised_at is null` +
        (lock ? " for update of d,p" : ""),
      [c.id],
    )
  ).rows[0];
  if (row && email.safeParse(row.address).success) return row;
}
export async function resendInvitation(
  ctx: Context,
  tokens: TokenService,
  input: unknown,
) {
  z.object({}).strict().parse(input);
  const target = await pendingInvitation(ctx, true);
  check(target, "Invitation unavailable.", 404);
  const { actor, c, db, services, ref } = ctx;
  // Serialize with claim and invalidate any code sent to the old browser.
  await db.query(
    `update secure_tokens set revoked_at=now(),revoked_reason='superseded_by_rotation'
    where campaign_draft_id=$1 and scope in ('founder_draft','founder_email_code','founder_flow_session')
    and claimed_at is null and revoked_at is null`,
    [target.id],
  );
  await db.query("update campaign_drafts set status='sent' where id=$1", [
    target.id,
  ]);
  const issued = await tokens.issue(
    { scope: "founder_draft", campaignDraftId: target.id },
    { expiresAt: new Date(services.clock() + 30 * DAY), actorId: actor.id },
    drizzle(db),
  );
  c.data.reviewer ??= actor.id;
  delete c.data.codeSentAt;
  delete c.data.verifiedBrowser;
  await services.notify(
    db,
    email.parse(target.address),
    "invitation",
    ref,
    "/draft/" + issued.raw + "/pilot",
  );
  return { draft: target.id };
}
export function draftPage(c: Campaign, address: string, verified = false) {
  const a = c.data;
  if (!a.accepted)
    return {
      invitation: { name: a.greeting ?? "Welcome", product: c.name },
      ...task(
        "accept",
        (a.greeting ?? "Welcome") + ", you got " + c.name + " off the ground.",
        "Accept Invite",
        [],
        "Now let’s help it grow.",
      ),
    };
  if (!a.reach) return basics(c, nextStep(c));
  const send = task(
    "email",
    "Verify your email to save your progress.",
    "Confirm Email",
    [field("email", "Your email address", "email", address)],
  );
  if (!a.codeSentAt) return send;
  const resend = { ...send, button: "Resend Code" };
  if (!verified)
    return {
      ...task("verify", "Enter your six-digit code.", "Verify Email", [
        field("code", "Email code"),
      ]),
      secondary: [resend],
    };
  const existing = a.verifiedBrowser!.existing;
  return {
    ...task(
      "claim",
      existing ? "Sign in to keep your progress." : "Don’t lose your progress!",
      existing ? "Sign In" : "Save Progress",
      [
        field(
          "password",
          existing ? "Your password" : "Create a password",
          "password",
        ),
      ],
      existing ? undefined : "Use at least 12 characters.",
    ),
    secondary: [resend],
  };
}
