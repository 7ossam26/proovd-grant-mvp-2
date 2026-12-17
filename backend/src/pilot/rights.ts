import { z } from "zod";
import { check, months, type Campaign, type Context } from "./kernel.js";
import { answer, field, agree, task, choice, type Task } from "./pages.js";
import { iso } from "./cases.js";
import { recordLinks, section } from "./listing.js";
import { snapshot } from "./policies.js";
import { mine } from "./partners.js";
type Gift = {
  creator: string;
  at: number;
  end: number;
  points: number;
  id: string;
  offer: string;
  signer: string;
};
type Permission = {
  id: string;
  participant: string;
  role: string;
  name: string;
  authority: string;
  uses: Record<string, string>;
  start: number;
  end: number;
  scope: string;
  at: number;
  linked?: string[];
  version?: number;
  review?: string;
  reviewer?: string;
  proof?: string;
  withdrawn?: number;
  removed?: number;
  removalEvidence?: string;
  stoppedReason?: string;
  placements?: { at: number; proof: string; reviewer: string }[];
};
declare module "./kernel.js" {
  interface Answers {
    gifts?: Gift[];
    permissions?: Permission[];
  }
}
export function bonusAt(c: Campaign, creator: string, now: number) {
  const last = c.data.gifts
    ?.filter((g) => g.creator === creator && g.at <= now)
    .at(-1);
  return last && now < last.end ? last.points : 0;
}
const within = (p: Permission, at: number) =>
  !!p.review && !p.removed && !p.withdrawn && at >= p.start && at < p.end;
export function allowed(p: Permission, at: number, all: Permission[] = []) {
  if (!within(p, at)) return false;
  const excerpt = p.uses[choices[5]];
  if (!excerpt) return true;
  return (
    !!p.linked?.length &&
    p.linked.every((id) =>
      all.some(
        (q) =>
          q.id === id &&
          q.linked?.includes(p.id) &&
          q.uses[choices[5]] === excerpt &&
          q.scope === p.scope &&
          within(q, at),
      ),
    )
  );
}
function ended(p: Permission, all: Permission[], now: number) {
  return (
    p.withdrawn ||
    now >= p.end ||
    p.linked?.some((id) =>
      all.some((q) => q.id === id && (q.withdrawn || now >= q.end)),
    )
  );
}
const choices = [
  "Founder identity and assets",
  "Named results, dates and refund treatment",
  "Creator identity and channels",
  "Creator earnings, period and attribution",
  "Testimonial and exact attribution",
  "Private excerpt and approvals from everyone affected",
];
export function rights(ctx: Context) {
  const { c, actor, now } = ctx,
    a = c.data;
  const tasks: Task[] = [];
  if (!a.receipt || (actor.role === "creator" && !mine(ctx)?.accepted))
    return tasks;
  if (
    actor.role === "founder" &&
    a.firstAt &&
    a.agreement?.bonus &&
    a.agreement.final &&
    now < months(a.firstAt, 6)
  ) {
    for (const p of a.partners ?? [])
      if (p.selected && p.accepted && p.bonus && p.copy && !p.declined) {
        const old = bonusAt(c, p.account, now);
        if (old === 10) continue;
        tasks.push({
          ...task(
            "gift-" + p.id,
            "Gift Bonus for " + p.name,
            "Confirm Bonus",
            [
              choice(
                "points",
                "Current split · " +
                  (50 + old) +
                  "% affiliate, " +
                  (42 - old) +
                  "% founder, 8% Proovd",
                Array.from({ length: 8 }, (_, i) => i + 3)
                  .filter((v) => v > old)
                  .map(
                    (n) =>
                      n +
                      " points · " +
                      (50 + n) +
                      "% affiliate, " +
                      (42 - n) +
                      "% founder · costs " +
                      (n - old) +
                      " more points",
                  ),
              ),
              agree(
                "confirm",
                "I authorize this increase from my share for future sales.",
              ),
            ],
            "From confirmation until " +
              iso(months(a.firstAt, 6)) +
              ". No extra work.",
          ),
          details: a.gifts
            ?.filter((g) => g.creator === p.account)
            .map((g) => iso(g.at) + " · " + g.points + " points"),
        });
      }
  }
  if (actor.role !== "admin")
    tasks.push({
      ...task(
        "publicity",
        "Optional publicity",
        "Sign Permission",
        [
          ...choices.flatMap((name, i) =>
            i < 4 && i < 2 !== (actor.role === "founder")
              ? []
              : [field("use" + i, name, "textarea", "", true)],
          ),
          field("scope", "Channels, territory, fee and exclusions"),
          field("start", "Start UTC"),
          field("end", "End UTC"),
          field("authority", "Authority"),
          field("name", "Signature"),
          agree("signed", "I authorize only the items I filled in."),
        ],
        "Leave any item blank to decline it.",
      ),
      details: [section(580, 608)],
    });
  for (const p of a.permissions ?? []) {
    if (actor.role !== "admin" && actor.id !== p.participant) continue;
    const admin = actor.role === "admin",
      stopped = ended(p, a.permissions!, now);
    const t = task(
      "permission-" + p.id,
      "Publicity · " +
        (stopped
          ? "Stopped"
          : allowed(p, now, a.permissions)
            ? "Approved"
            : p.review
              ? "Reviewed"
              : "Pending"),
      admin
        ? stopped
          ? !p.removed
            ? "Record Removal"
            : undefined
          : !p.review
            ? "Approve Scope"
            : undefined
        : !stopped
          ? "Withdraw Permission"
          : undefined,
      admin
        ? [
            ...(p.uses[choices[5]] && !stopped && !p.review
              ? [
                  field(
                    "related",
                    "Other signed B4 record IDs for this excerpt, separated by commas",
                  ),
                  agree(
                    "everyone",
                    "I verified all affected parties and their separate written approvals.",
                  ),
                ]
              : []),
            field(
              "proof",
              "Evidence including affected parties and exact approved scope",
            ),
          ]
        : [],
    );
    t.details = [
      p.name,
      ...(admin ? [p.id] : []),
      p.scope,
      iso(p.start) + " – " + iso(p.end),
      ...Object.entries(p.uses).map(([key, value]) => key + " · " + value),
    ];
    if (p.removed)
      t.details.push("Controlled copies removed · " + iso(p.removed));
    if (p.withdrawn) t.details.push("Stopped · " + iso(p.withdrawn));
    if (admin && p.placements)
      t.details.push(...p.placements.map((x) => iso(x.at) + " · " + x.proof));
    if (admin && allowed(p, now, a.permissions))
      tasks.push(
        task(
          "publication-" + p.id,
          "Manage approved material · " + p.name,
          "Record Action",
          [
            choice("action", "Action", [
              "Record controlled use",
              "Stop inaccurate use",
              "Record emailed withdrawal",
            ]),
            field("proof", "Restricted channel and review reference"),
            {
              ...field("received", "Received UTC"),
              when: ["action", "Record emailed withdrawal"],
            },
            {
              ...agree(
                "scope",
                "I checked the exact approved items, period, refund treatment, paid and pending amounts, attribution, audience, territory and financial relationships. No customer details, advertising or extra rights.",
              ),
              when: ["action", "Record controlled use"],
            },
          ],
          p.scope + " · " + iso(p.start) + " – " + iso(p.end),
        ),
      );
    t.links = recordLinks(actor.role, c.id, p.review ?? p.id, "B4");
    tasks.push(t);
  }
  return tasks;
}
export async function permissionDue(ctx: Context) {
  for (const p of ctx.c.data.permissions ?? [])
    if (ended(p, ctx.c.data.permissions!, ctx.now) && !p.removed) {
      await ctx.services.notify(
        ctx.db,
        p.participant,
        "publicity ended",
        p.id,
        "Optional use stopped. Compensation and order rights remain unchanged. Reference " +
          p.id,
      );
      await ctx.services.notify(
        ctx.db,
        "support@proovd.co",
        "remove publicity",
        p.id,
        "Stop new uses and remove controlled copies for " + p.id,
      );
    }
}
export async function rightsAction(
  ctx: Context,
  k: string,
  v: Record<string, unknown>,
) {
  const { c, db, services, now, ref, actor } = ctx,
    a = c.data;
  if (k.startsWith("gift-")) {
    const p = a.partners!.find((x) => x.id === k.slice(5));
    const offer = rights(ctx).find((t) => t.kind === k);
    check(
      offer?.fields?.[0].choices?.includes(String(v.points)) &&
        v.confirm === true &&
        p?.copy &&
        p.accepted &&
        p.bonus &&
        a.agreement?.final &&
        a.agreement.bonus &&
        a.firstAt,
    );
    const points = parseInt(String(v.points), 10),
      end = months(a.firstAt, 6);
    const gift = {
      creator: p.account,
      points,
      at: now,
      end,
      id: ref,
      offer: p.copy,
      signer: actor.id,
    };
    a.gifts ??= [];
    a.gifts.push(gift);
    for (const to of [p.account, c.seller])
      await services.notify(
        db,
        to,
        "gift bonus",
        ref,
        p.name +
          " · " +
          points +
          " extra points · " +
          iso(now) +
          " through " +
          iso(end),
      );
    return snapshot(ctx, "gift", { ...gift, B2: a.agreement.final });
  }
  if (k.startsWith("publication-")) {
    const p = a.permissions?.find((q) => q.id === k.slice(12));
    check(
      actor.role === "admin" &&
        actor.id === a.reviewer &&
        p &&
        allowed(p, now, a.permissions),
    );
    const proof = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{3,100}$/)
      .parse(v.proof);
    if (v.action === "Record controlled use") {
      check(v.scope === true && !p.placements?.some((x) => x.proof === proof));
      (p.placements ??= []).push({ at: now, reviewer: actor.id, proof });
    } else {
      check(
        v.action === "Stop inaccurate use" ||
          v.action === "Record emailed withdrawal",
      );
      const received =
        v.action === "Record emailed withdrawal"
          ? Date.parse(z.string().datetime().parse(v.received))
          : now;
      check(received >= p.at && received <= now);
      p.withdrawn = received;
      p.stoppedReason = proof;
      await permissionDue(ctx);
    }
    return { permission: p.id, action: v.action, proof, at: now };
  }
  if (k === "publicity") {
    const start = Date.parse(z.string().datetime().parse(v.start)),
      end = Date.parse(z.string().datetime().parse(v.end));
    check(start < end && end > now && v.signed === true);
    const uses = Object.fromEntries(
      choices.flatMap((key, i) =>
        v["use" + i] ? [[key, answer.parse(v["use" + i])]] : [],
      ),
    );
    check(
      Object.keys(uses).length && ["creator", "founder"].includes(actor.role),
    );
    for (let i = 0; i < 4; i++)
      if (uses[choices[i]])
        check(
          i < 2 === (actor.role === "founder"),
          "Only authorize your own material.",
        );
    check(
      !uses[choices[5]] || Object.keys(uses).length === 1,
      "Sign private excerpts separately so that other permissions stay independent.",
    );
    const p: Permission = {
      id: ref,
      participant: actor.id,
      version: 10,
      role: actor.role,
      at: now,
      uses,
      scope: answer.parse(v.scope),
      authority: answer.parse(v.authority),
      name: answer.parse(v.name),
      start,
      end,
    };
    a.permissions ??= [];
    a.permissions.push(p);
    return snapshot(ctx, actor.role + " B4", {
      ...p,
      campaign: c.id,
      product: c.name,
      terms: section(580, 608),
    });
  }
  const p = a.permissions?.find((x) => x.id === k.slice(11));
  check(p);
  if (actor.role === "admin") {
    const proof = answer.parse(v.proof);
    if (ended(p, a.permissions!, now)) {
      check(!p.removed);
      p.removalEvidence = proof;
      p.removed = now;
      await services.notify(
        db,
        p.participant,
        "publicity removed",
        p.id,
        "Controlled copies removed " + iso(now) + ". Keep your signed record.",
      );
      return { permission: p.id, removed: now, proof };
    }
    check(!p.review);
    p.proof = proof;
    if (p.uses[choices[5]]) {
      check(v.everyone === true);
      const ids = [
        ...new Set(
          answer
            .parse(v.related)
            .split(",")
            .map((id) => z.string().uuid().parse(id.trim())),
        ),
      ];
      const group = [p.id, ...ids].sort().join(",");
      const participants = new Set([p.participant]);
      for (const id of ids) {
        const other = a.permissions!.find((q) => q.id === id);
        check(
          other &&
            !participants.has(other.participant) &&
            !other.withdrawn &&
            other.end === p.end &&
            other.start === p.start &&
            other.scope === p.scope &&
            other.uses[choices[5]] === p.uses[choices[5]] &&
            (!other.linked ||
              [other.id, ...other.linked].sort().join(",") === group),
          "Match the signed excerpt, dates and scope for each participant.",
        );
        participants.add(other.participant);
      }
      p.linked = ids;
    }
    p.reviewer = actor.id;
    p.review = ref;
    await services.notify(
      db,
      p.participant,
      "publicity copy",
      ref,
      recordLinks(p.role, c.id, ref, "B4")[0].url,
    );
    return snapshot(ctx, p.role + " B4", {
      ...p,
      campaign: c.id,
      product: c.name,
      terms: section(580, 608),
      reviewed: iso(now),
    });
  }
  check(p.participant === actor.id);
  p.withdrawn = now;
  await permissionDue(ctx);
  return { withdrawn: p.id };
}
