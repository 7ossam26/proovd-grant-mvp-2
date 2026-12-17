import { z } from "zod";
import { check, DAY, type Context } from "./kernel.js";
import { answer, task, field, choice, agree, type Task } from "./pages.js";
import { digest, termsDigest, termsLinks, snapshot } from "./policies.js";
import { terms } from "./revision10.js";

// The candidate is always the reviewed source in the build. A browser cannot
// supply replacement language, alter a rate, or convert a prior agreement.
type Amendment = {
  summary: string;
  participant: string;
  role: "founder" | "creator";
  previous: string;
  record: string;
  version: string;
  at: number;
  effective: number;
  material: boolean;
  notice: string;
  response?: { at: number; accepted: boolean; id: string };
};
declare module "./kernel.js" {
  interface Answers {
    amendments?: Amendment[];
  }
}
async function earlier(ctx: Context) {
  const { c, db } = ctx,
    a = c.data;
  const participants = [
    ...(a.confirmed
      ? [
          {
            role: "founder" as const,
            participant: c.seller,
            record: a.confirmed.id,
          },
        ]
      : []),
    ...(a.partners ?? [])
      .filter((p) => p.accepted && p.copy)
      .map((p) => ({
        role: "creator" as const,
        participant: p.account,
        record: p.copy!,
      })),
  ];
  if (!participants.length) return [];
  const rows = await db.query(
    "select id,body from pilot_snapshots where campaign_id=$1 and id=any($2::uuid[]) and kind in ('policies','B1 B3')",
    [c.id, participants.map((p) => p.record)],
  );
  return participants.flatMap((p) => {
    const body = rows.rows.find((r) => r.id === p.record)?.body;
    const previous = body?.terms ?? body?.B1?.termsDigest;
    if (
      !previous ||
      previous === termsDigest ||
      a.amendments?.some(
        (m) => m.participant === p.participant && m.version === termsDigest,
      )
    )
      return [];
    if (!body.termsText || digest(body.termsText) !== previous) return [];
    return [
      {
        ...p,
        previous,
        formatOnly:
          body.termsText.replace(/\s+/g, " ").trim() ===
          terms.replace(/\s+/g, " ").trim(),
      },
    ];
  });
}
const copy = (ctx: Context, id: string, label: string) => ({
  label,
  url:
    "/api/" +
    ctx.actor.role +
    "/pilot/" +
    ctx.c.id +
    "/record/" +
    id +
    "?download=1",
});
export async function amendmentTasks(ctx: Context): Promise<Task[]> {
  const { c, actor } = ctx;
  if (actor.role === "admin" && c.data.reviewer === actor.id) {
    return (await earlier(ctx)).map((p) => ({
      ...task(
        "notifyTerms-" + p.record,
        "Review Terms change for " + p.role,
        "Record notice",
        [
          field("summary", "What changed?", "textarea"),
          choice(
            "classification",
            "Classification",
            p.formatOnly ? ["Formatting only"] : ["Material change"],
          ),
        ],
        "A material change needs 30 days’ notice and a new acceptance.",
      ),
      links: [copy(ctx, p.record, "Save previous version"), ...termsLinks],
    }));
  }
  return (c.data.amendments ?? [])
    .filter((m) => m.role === actor.role && m.participant === actor.id)
    .map((m) => {
      const decided = m.response;
      const decision = m.material && !decided && m.version === termsDigest;
      return {
        ...task(
          "answerTerms-" + m.notice,
          decision ? "Review the Terms update" : "Your Terms record",
          decision ? "Record choice" : undefined,
          decision
            ? [
                choice("choice", "Your decision", ["Accept", "Decline"]),
                {
                  ...agree(
                    "authority",
                    "I have authority and accept these updated Terms.",
                  ),
                  when: ["choice", "Accept"],
                },
              ]
            : [],
          decided
            ? (decided.accepted ? "Accepted" : "Declined") +
                " on " +
                new Date(decided.at).toISOString()
            : m.material
              ? "Your existing agreement continues without acceptance."
              : "Formatting only. No new acceptance required.",
        ),
        details: [
          m.summary,
          "Notice " + new Date(m.at).toISOString().slice(0,10) + " UTC",
          "Earliest effective date " + new Date(m.effective).toISOString().slice(0,10) + " UTC",
          "Version " + m.previous.slice(0,10) + " to " + m.version.slice(0,10),
        ],
        links: [
          copy(ctx, m.record, "Save previous version"),
          copy(ctx, m.notice, "Save notice and updated Terms"),
          ...(decided ? [copy(ctx, decided.id, "Save decision")] : []),
        ],
      };
    });
}
export async function amendmentAction(
  ctx: Context,
  kind: string,
  input: unknown,
) {
  const { c, actor, services, db, now, ref } = ctx;
  if (kind.startsWith("notifyTerms-")) {
    check(
      c.synthetic && actor.role === "admin" && actor.id === c.data.reviewer,
    );
    const target = (await earlier(ctx)).find(
      (p) => "notifyTerms-" + p.record === kind,
    );
    check(target);
    const v = z
      .object({
        summary: answer,
        classification: z.enum(["Formatting only", "Material change"]),
      })
      .strict()
      .parse(input);
    const material = v.classification === "Material change";
    check(material !== target.formatOnly);
    const m: Amendment = {
      ...target,
      summary: v.summary,
      material,
      at: now,
      effective: material ? now + 30 * DAY : now,
      notice: ref,
      version: termsDigest,
    };
    (c.data.amendments ??= []).push(m);
    const saved = await snapshot(ctx, "Terms notice", {
      ...m,
      summary: v.summary,
      termsText: terms,
    });
    await services.notify(
      db,
      m.participant,
      "Terms notice",
      ref,
      v.summary +
        " · " +
        new Date(m.effective).toISOString() +
        " · /pilot/" +
        m.role +
        "/" +
        c.id +
        " · /api/" +
        m.role +
        "/pilot/" +
        c.id +
        "/record/" +
        ref +
        "?download=1",
    );
    return saved;
  }
  const m = c.data.amendments?.find(
    (n) =>
      "answerTerms-" + n.notice === kind &&
      n.role === actor.role &&
      n.participant === actor.id,
  );
  check(m?.material && !m.response && m.version === termsDigest);
  const v = z
    .object({
      choice: z.enum(["Accept", "Decline"]),
      authority: z.literal(true).optional(),
    })
    .strict()
    .parse(input);
  const accepted = v.choice === "Accept";
  check(accepted === !!v.authority, "Make a separate affirmative choice.");
  m.response = { accepted, at: now, id: ref };
  return snapshot(ctx, "Terms choice", {
    ...m,
    authority: v.authority,
    appliesFrom: accepted ? Math.max(m.effective, now) : null,
    termsText: terms,
  });
}
