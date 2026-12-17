import { z } from "zod";
import {
  availability,
  qualifying,
  check,
  transition,
  DAY,
  months,
  type Context,
  type Campaign,
} from "./kernel.js";
import {
  answer,
  choice,
  agree,
  field,
  task,
  site,
  type Task,
} from "./pages.js";
import { business, iso } from "./cases.js";
import { money } from "./offers.js";
import { mine } from "./partners.js";
import { snapshot } from "./policies.js";
const channels = [
  "Organic",
  "Paid acquisition",
  "Incentives",
  "Sub-affiliates",
  "Public code directory",
] as const;
const draft = z
  .object({
    placement: answer,
    method: z.enum(channels),
    genuine: z.literal(true),
    channel: answer,
    destination: answer,
    claims: answer,
    evidence: answer,
    rights: answer,
    disclosure: answer,
  })
  .strict();
type Post = {
  id: string;
  creator: string;
  version: string;
  body: z.infer<typeof draft>;
  decision?: string;
  reason?: string;
  approved?: number;
  reviewer?: string;
  permission?: string;
  published?: number;
  url?: string;
  proof?: string;
  submitted?: number;
  verified?: string;
  revises?: string;
  applied?: number;
  amendments?: string[];
  style?: { at: number; description: string }[];
  removed?: number;
};
declare module "./kernel.js" {
  interface Answers {
    posts?: Post[];
    extension?: {
      old: number;
      end: number;
      reason: string;
      by: string;
      at: number;
    };
    listingRefund?: {
      at: number;
      amount: number;
      due: number;
      method: string;
      reason: string;
    };
    closed?: number;
  }
}
export async function announce(ctx: Context, kind: string, message: string) {
  const { db, c, services } = ctx;
  for (const contact of new Set([
    c.seller,
    c.data.reviewer,
    ...(c.data.partners ?? [])
      .filter((p) => p.accepted && !p.declined)
      .map((p) => p.account),
  ]))
    if (contact) await services.notify(db, contact, kind, ctx.ref, message);
}
export async function close(ctx: Context, reason: string, at = ctx.now) {
  const { c, now } = ctx,
    a = c.data;
  if (["closed", "archived"].includes(c.stage)) return;
  if (
    a.receipt &&
    (!a.firstAt || at < a.firstAt || c.stage === "replacement") &&
    !a.listingRefund
  ) {
    a.listingRefund = {
      reason,
      amount: a.receipt.amount,
      at: now,
      due: business(at, 5),
      method: "local_refund_" + a.attempt,
    };
    await announce(
      ctx,
      "listing refund",
      money(a.receipt.amount) +
        " returned to the original method · " +
        iso(now),
    );
  }
  a.closed = at;
  transition(c, "closed");
  await announce(ctx, "closed", reason);
}
export async function launchDue(ctx: Context) {
  const { c, now } = ctx,
    a = c.data,
    { deadline, cutoff } = availability(c, now);
  if (deadline && now > deadline)
    return close(ctx, c.stage + " deadline passed", deadline);
  if (c.stage === "live" && a.until && now >= a.until) {
    transition(c, "referrals");
    await announce(ctx, "public end", "Exclusivity ended " + iso(a.until));
  }
  if (c.stage === "referrals" && cutoff && now >= cutoff)
    await close(ctx, "Referral period complete", cutoff);
}
export { qualifying } from "./kernel.js";
export function startPost(c: Campaign, now: number) {
  check(qualifying(c, now), "Posting window closed.");
  if (c.stage === "live") return;
  const a = c.data;
  if (c.stage === "replacement") {
    check(!a.restarted);
    a.restarted = true;
    a.restartedAt = now;
  }
  a.firstAt ??= now;
  a.until = now + 14 * DAY;
  transition(c, "live");
}
export function removePost(c: Campaign, p: Post, at: number) {
  const a = c.data;
  check(p.submitted && at >= p.submitted && !p.removed);
  p.removed = at;
  if (
    c.stage === "live" &&
    !a.restarted &&
    a.until &&
    at < a.until &&
    p.submitted === a.firstAt &&
    !a.posts?.some((x) => x !== p && x.submitted && x.submitted <= at)
  ) {
    a.removedAt = at;
    delete a.extension;
    transition(c, "replacement");
  }
}
export function launchTasks(ctx: Context) {
  const { c, actor, now } = ctx,
    a = c.data,
    admin = actor.role === "admin",
    p = mine(ctx);
  const list: Task[] = [];
  if (
    p?.accepted &&
    !p.left &&
    p.selected &&
    a.destinations?.[actor.id] &&
    qualifying(c, now)
  ) {
    list.push(
      task(
        "draft",
        "Share a draft for written approval.",
        "Submit Draft",
        [
          field("placement", "Placement"),
          choice("method", "How will you share it?", [...channels]),
          agree(
            "genuine",
            "No self-referral, controlled orders, hidden redirects, code leaks, purchased engagement, impersonation or deceptive bidding.",
          ),
          field("channel", "Channel", "text", p.channel),
          field("destination", "Buyer link or code", "text", p.code),
          field("claims", "Draft including claims", "textarea"),
          field("evidence", "Supporting evidence"),
          field("rights", "Rights and permissions"),
          field("disclosure", "Free access and commission disclosure"),
        ],
        "Publishing is optional. Wait for approval before posting.",
      ),
    );
  }
  for (const post of a.posts ?? []) {
    if (!admin && post.creator !== actor.id) continue;
    const { id, body: b } = post;
    const details = [
      ...Object.values(b).filter((s): s is string => typeof s === "string"),
      post.reason ?? "Awaiting review",
      post.url ?? "",
    ];
    if (admin && !post.decision && qualifying(c, now))
      list.push({
        ...task(
          "reviewPost-" + id,
          b.channel + " · Review draft",
          "Send Decision",
          [
            choice("decision", "Compliance", ["Approve", "Correct", "Decline"]),
            field("reason", "Written finding"),
            ...(b.method === "Organic" && !post.revises
              ? []
              : [
                  {
                    ...field(
                      "permission",
                      "Advance written permission reference",
                    ),
                    when: ["decision", "Approve"] as [string, string],
                  },
                ]),
          ],
        ),
        details,
      });
    if (
      !admin &&
      !p?.left &&
      post.approved &&
      !post.submitted &&
      !post.applied &&
      qualifying(c, now)
    )
      list.push({
        ...task(
          "publish-" + id,
          "Submit your live public post.",
          "Submit Live URL",
          [
            field("url", "Public URL"),
            field("published", "Published at UTC"),
            field("proof", "Evidence"),
            agree("live", "It’s public and matches the approved version."),
          ],
        ),
        details,
      });
    if (admin && post.submitted)
      list.push({
        ...task("inspect-" + id, "Check live post", "Save Review", [
          field("finding", "Verification or correction"),
        ]),
        details,
      });
    if (
      !admin &&
      !p?.left &&
      post.submitted &&
      !post.removed &&
      qualifying(c, now)
    ) {
      list.push(
        task(
          "style-" + id,
          "Style-only change · " + post.url,
          "Record Change",
          [
            field("description", "Formatting change"),
            agree(
              "unchanged",
              "The placement, claims, evidence, rights, destination and disclosures are unchanged.",
            ),
          ],
        ),
      );
      const original = list.find((t) => t.kind === "draft");
      if (
        original &&
        !a.posts?.some(
          (x) => x.revises === id && !x.applied && (!x.decision || x.approved),
        )
      ) {
        list.push({
          ...original,
          kind: "revise-" + id,
          title: "Review changes to " + post.url,
          details: [
            "Use a new draft for a repost or a different placement. Keep the approved version live until this change is approved.",
          ],
        });
      }
    }
    if (post.submitted && !post.removed)
      list.push(
        task(
          "remove-" + id,
          "Report removed post · " + post.url,
          "Record Removal",
          [field("removed", "Removal time UTC")],
        ),
      );
    if (!admin && !post.applied && (!post.approved || post.submitted))
      list.push({
        ...task(
          "post-" + id,
          post.submitted
            ? "Link submitted " + iso(post.submitted)
            : (post.decision ?? "Awaiting approval"),
        ),
        details,
      });
  }
  if (c.stage === "live" && a.until && now < a.until && !a.closed) {
    if (admin && !a.extension)
      list.push(
        task("extend", "Propose extra days", "Request Approval", [
          field("days", "Days to add", "number"),
          field("reason", "Campaign issue"),
          agree(
            "authorized",
            "I verified authority and other required agreements.",
          ),
        ]),
      );
    if (a.extension && actor.role === "founder")
      list.push({
        ...task("extendAccept", "Approve extra days?", "Save Decision", [
          choice("action", "Decision", ["Approve", "Decline"]),
        ]),
        details: [
          a.extension.reason,
          "From " + iso(a.extension.old) + " to " + iso(a.extension.end),
        ],
      });
  }
  return list;
}
export async function launchAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { db, c, actor, now, ref, services } = ctx,
    a = c.data;
  if (k === "draft" || k.startsWith("revise-")) {
    const revises = k === "draft" ? undefined : k.slice(7);
    const prior = a.posts?.find((x) => x.id === revises);
    if (revises)
      check(prior?.creator === actor.id && prior.submitted && !prior.removed);
    const p = mine(ctx)!;
    const body = draft.parse(v);
    check(
      body.channel === p.channel &&
        p.code &&
        [p.code, "/pilot/buyer/" + c.id + "?ref=" + p.code].includes(
          body.destination,
        ),
      "Use the assigned channel and buyer link or code.",
    );
    const post = {
      id: ref,
      body,
      revises,
      creator: actor.id,
      version: a.publicPage!.id,
    };
    a.posts ??= [];
    a.posts.push(post);
    await services.notify(db, a.reviewer!, "draft", ref, "Review " + ref);
    return snapshot(ctx, "post", {
      ...post,
      rightsRecord: {
        author: actor.id,
        campaign: c.id,
        review: a.application!.id,
        approvedPage: a.publicPage!.id,
        placement: body.placement,
        agreedRecord: p.copy,
        owner:
          "Creator retains original work. Founder retains or licenses Product assets.",
        license:
          "Section 21.2. Approved placement, referral period and reasonable wind-down only. Compliance and dispute archive thereafter.",
        cutoff: a.firstAt ? months(a.firstAt, 6) : undefined,
        limits:
          "Separate permission for material edits and amplification. No unrelated reuse or publicity. Honest reviews remain protected.",
      },
    });
  }
  if (k === "extend") {
    const days = z.coerce.number().int().positive().safe().parse(v.days);
    check(
      v.authorized &&
        Number.isFinite(new Date(a.until! + days * DAY).getTime()),
    );
    a.extension = {
      at: now,
      old: a.until!,
      end: a.until! + days * DAY,
      reason: answer.parse(v.reason),
      by: actor.id,
    };
    await services.notify(db, c.seller, "extension", ref, iso(a.extension.end));
    return { ...a.extension };
  }
  if (k === "extendAccept") {
    const e = a.extension!;
    check(actor.role === "founder" && e.old === a.until && now < e.old);
    if (v.action === "Approve") {
      a.until = e.end;
      await announce(
        ctx,
        "extended",
        e.reason + " · " + iso(e.old) + " → " + iso(e.end),
      );
    }
    delete a.extension;
    return { ...e, approved: v.action === "Approve" };
  }
  const post = a.posts?.find((x) => k.endsWith(x.id));
  check(post);
  if (k.startsWith("style-")) {
    check(
      post.creator === actor.id &&
        post.submitted &&
        !post.removed &&
        v.unchanged === true,
    );
    post.style ??= [];
    post.style.push({ at: now, description: answer.parse(v.description) });
  } else if (k.startsWith("reviewPost-")) {
    post.decision = z.enum(["Approve", "Correct", "Decline"]).parse(v.decision);
    post.reason = answer.parse(v.reason);
    post.reviewer = actor.id;
    if (post.decision === "Approve") {
      if (post.body.method !== "Organic" || post.revises)
        post.permission = answer.parse(v.permission);
      post.approved = now;
    }
    await services.notify(
      db,
      post.creator,
      "post decision",
      ref,
      post.decision + " · " + post.reason,
    );
  } else if (k.startsWith("publish-")) {
    const published = Date.parse(z.string().datetime().parse(v.published)),
      url = site.parse(v.url);
    const previous = post.revises
      ? a.posts!.find((x) => x.id === post.revises)
      : undefined;
    check(
      post.approved &&
        published >= post.approved &&
        published <= now &&
        post.creator === actor.id &&
        v.live === true &&
        post.version === a.publicPage?.id &&
        (post.revises
          ? previous &&
            previous.creator === actor.id &&
            previous.url === url &&
            !previous.removed
          : !a.posts!.some((x) => x.url === url)),
      "Check approval, time and public URL.",
    );
    startPost(c, now);
    if (previous) {
      previous.amendments ??= [];
      previous.amendments.push(post.id);
      previous.body = post.body;
      previous.approved = post.approved;
      previous.proof = answer.parse(v.proof);
      previous.version = post.version;
      previous.reviewer = post.reviewer;
      previous.permission = post.permission;
      previous.reason = post.reason;
      post.applied = now;
      return snapshot(ctx, "post amendment", {
        ...post,
        url,
        published,
        submitted: now,
        proof: previous.proof,
      });
    }
    post.published = published;
    post.submitted = now;
    post.url = url;
    post.proof = answer.parse(v.proof);
    await db.query(
      "insert into pilot_placements values($1,$2,$3,$4,$5,null) on conflict(campaign_id,creator) do update set invalidated_at=null",
      [ref, c.id, actor.id, mine(ctx)!.code, new Date(now)],
    );
    await announce(
      ctx,
      "submitted",
      url +
        " · " +
        iso(now) +
        " · Public end " +
        iso(a.until!) +
        " · Referrals end " +
        iso(months(a.firstAt!, 6)),
    );
  } else if (k.startsWith("remove-")) {
    const at = Date.parse(z.string().datetime().parse(v.removed));
    check(at <= now);
    removePost(c, post, at);
    if (c.stage === "replacement")
      await announce(
        ctx,
        "replacement",
        "Direct sales allowed. Replacement due " + iso(at + 7 * DAY),
      );
    await launchDue(ctx);
  } else post.verified = answer.parse(v.finding);
  return snapshot(ctx, "post event", {
    ...post,
    first: a.firstAt,
    end: a.until,
    referralCutoff: a.firstAt && months(a.firstAt, 6),
    sourceRecord: post.id,
  });
}
