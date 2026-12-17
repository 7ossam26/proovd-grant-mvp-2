import { picture, upload } from "./media.js";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { z } from "zod";
import { DAY, check, type Context } from "./kernel.js";
import {
  field,
  choice,
  agree,
  task,
  answer,
  email,
  site,
  nextStep,
  type Task,
} from "./pages.js";

declare module "./kernel.js" {
  interface Answers {
    assets?: Record<string, string>;
    reviewer?: string;
    review?: {
      id: string;
      method: string;
      expires: number;
      status: string;
      slot?: string;
    };
    observation?: {
      result: string;
      feature: string;
      version: string;
      limits: string;
      evidence: string;
      observed: string;
      comparison: string;
      reviewer: string;
      address: string;
      reviewId: string;
      closed: true;
      at: number;
    };
  }
}
// Scope ciphertext to the record so it cannot be swapped between campaigns.
function key(ctx: Context) {
  check(ctx.services.secret, "Private access is unavailable.", 503);
  return createHash("sha256")
    .update(ctx.services.secret + "|review|" + ctx.c.id)
    .digest();
}
export function seal(ctx: Context, plain: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(ctx), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
export function open(ctx: Context, value: string) {
  const data = Buffer.from(value, "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(ctx),
    data.subarray(0, 12),
  );
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([
    decipher.update(data.subarray(28)),
    decipher.final(),
  ]).toString();
}
async function slots(ctx: Context) {
  const start = Math.floor(ctx.now / DAY) * DAY;
  const taken = new Set(
    (
      await ctx.db.query(
        "select slot from pilot_bookings where reviewer=$1 and status='booked'",
        [ctx.c.data.reviewer],
      )
    ).rows.map((r) => r.slot.getTime()),
  );
  return Array.from(
    // Offer half-hour appointments on the shared simulated calendar. Continue
    // through busy weeks without recycling a reserved slot.
    { length: 16 * (14 + Math.ceil(taken.size / 16) * 7) },
    (_, i) =>
      start +
      DAY * (Math.floor(i / 16) + 1) +
      14 * 3600000 +
      (i % 16) * 1800000,
  )
    .filter((t) => ![0, 6].includes(new Date(t).getUTCDay()) && !taken.has(t))
    .slice(0, 40)
    .map((t) => new Date(t).toISOString());
}
const privateLink = z
  .string()
  .url()
  .max(2048)
  .refine((s) => {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      site.safeParse(u.origin).success
    );
  });
export async function reviewPage(ctx: Context): Promise<Task | undefined> {
  const { c, actor, db, now } = ctx,
    a = c.data,
    r = a.review;
  if (actor.role === "founder") {
    if (nextStep(c) === "discounts")
      return task(
        "discounts",
        "What would you like to share?",
        "Continue",
        [
          choice(
            "interview",
            "Founder interview · $4 once confirmed",
            ["Skip", ...(await slots(ctx))],
            "Skip",
          ),
          ...["visuals", "logo", "palette", "story", "socials"].map((k) =>
            field(
              k,
              (
                {
                  visuals: "Visuals link · $2",
                  logo: "Logo link",
                  palette: "Colour palette · $2 with logo",
                  story: "Your story · $1",
                  socials: "Social profiles · $1",
                } as Record<string, string>
              )[k],
              k === "story" ? "textarea" : "text",
              "",
              true,
            ),
          ),
        ],
        "Optional savings apply after approval.",
      );
    if (nextStep(c) !== "check") return undefined;
    const times = await slots(ctx);
    const fields = [
      field("link", "Temporary invitation", "url"),
      field("steps", "Steps and expected results", "textarea"),
      field("expires", "Expiration in UTC", "datetime-local"),
    ].map((f) => ({
      ...f,
      when: ["method", "Temporary account"] as [string, string],
    }));
    const demo = [
      choice("slot", "Available times · 30 minutes", times),
      choice("service", "Meeting service", ["Google Meet", "Zoom", "Teams"]),
    ].map((f) => ({ ...f, when: ["method", "Live demo"] as [string, string] }));
    return {
      ...task(
        "check",
        "How can we check your product?",
        "Arrange Check",
        [
          choice("method", "Choose one", ["Temporary account", "Live demo"]),
          ...fields,
          ...demo,
          field(
            "limits",
            "Features, limits, dependencies, AI and data use",
            "textarea",
          ),
          field("cost", "Prices, testing costs and allowance"),
          field("contact", "Support email", "email"),
          agree(
            "safe",
            "No production password or real customer data is included.",
          ),
        ],
        "Before your campaign goes live, our team takes your product for a test drive so affiliates can promote it accurately and confidently.",
      ),
      details:
        a.observation?.result === "failed"
          ? ["Please arrange another check. " + a.observation.observed]
          : [],
      help: "Use the confirmed public site. A demo is separate from a founder interview and earns no saving. Sign in as a customer and show tasks chosen by the reviewer.",
    };
  }
  if (
    actor.role !== "admin" ||
    !r ||
    r.status !== "pending" ||
    actor.id !== a.reviewer
  )
    return undefined;
  const record = (
    await db.query(
      "select secret from pilot_reviews where id=$1 and campaign_id=$2 and reviewer=$3 and closed_at is null and expires_at>$4",
      [r.id, c.id, actor.id, new Date(now)],
    )
  ).rows[0];
  const privateData = record ? JSON.parse(open(ctx, record.secret)) : null;
  const page = task("observe", "Check the live product", "Save Result", [
    field("feature", "Customer task and feature"),
    field("version", "Version"),
    field("limits", "Observed limits"),
    field("observed", "What happened? This appears beside Tested."),
    field("comparison", "How does that compare with the claim?"),
    field("evidence", "Private evidence reference", "textarea"),
    choice(
      "result",
      "Outcome",
      privateData ? ["complete", "failed", "canceled"] : ["failed", "canceled"],
    ),
    {
      ...agree(
        "domain",
        "I saw the confirmed live address and ran my chosen tasks as a customer.",
      ),
      when: ["result", "complete"],
    },
    agree("closed", "I closed the temporary access or ended the demo."),
  ]);
  page.details = [
    a.site!.main,
    r.method,
    r.slot ?? "",
    "Access ends " + new Date(r.expires).toISOString(),
    ...a.site!.others,
    ...(privateData
      ? [
          privateData.service,
          privateData.steps,
          privateData.limits,
          privateData.cost,
          privateData.contact,
        ].filter(Boolean)
      : ["Access expired. Request a new check."]),
  ];
  page.links = privateData?.link
    ? [{ label: "Open Temporary Invitation", url: privateData.link }]
    : [];
  page.links.push({ label: "Open confirmed live site", url: a.site!.main });
  return page;
}

export async function bookingOptions(ctx: Context): Promise<Task[]> {
  const { c, actor, now, db } = ctx,
    a = c.data,
    r = a.review;
  if (
    !r?.slot ||
    r.status !== "pending" ||
    c.stage !== "setup" ||
    !(
      actor.role === "founder" ||
      (actor.role === "admin" && actor.id === a.reviewer)
    )
  )
    return [];
  const booking = (
    await db.query(
      "select service from pilot_bookings where id=$1 and campaign_id=$2 and kind='demo' and status='booked'",
      [r.id, c.id],
    )
  ).rows[0];
  if (!booking) return [];
  const current = booking.service + " · " + r.slot + " · 30 minutes";
  const room: Task = {
    ...task("demoRoom", "Product demo", undefined, [], current),
    details: [
      a.site!.main,
      "Local meeting simulation. Show the public address, sign in as a customer and follow the reviewer’s tasks. This demo earns no interview saving.",
    ],
    links: [{ label: "Open live site", url: a.site!.main }],
  };
  if (actor.role === "admin") return [room];
  return [
    room,
    ...(now < Date.parse(r.slot)
      ? [
          task(
            "rescheduleDemo",
            "Reschedule demo",
            "Confirm new time",
            [
              choice("slot", "Available times · 30 minutes", await slots(ctx)),
              choice(
                "service",
                "Meeting service",
                ["Google Meet", "Zoom", "Teams"],
                booking.service,
              ),
            ],
            current,
          ),
          task(
            "cancelDemo",
            "Cancel demo",
            "Cancel demo",
            [
              agree(
                "cancel",
                "Cancel this meeting and choose another product check.",
              ),
            ],
            current,
          ),
        ]
      : []),
  ];
}
async function retireBooking(ctx: Context, status: "canceled" | "rescheduled") {
  const { db, c, now } = ctx,
    r = c.data.review!;
  const result = await db.query(
    "update pilot_bookings set status=$2 where id=$1 and campaign_id=$3 and kind='demo' and status='booked' and slot>$4 returning id",
    [r.id, status, c.id, new Date(now)],
  );
  check(result.rowCount, "This meeting is no longer available.", 409);
  const old = await db.query(
    "select secret from pilot_reviews where id=$1 and campaign_id=$2 and closed_at is null for update",
    [r.id, c.id],
  );
  check(old.rows[0]?.secret, "Choose a new check.", 409);
  await db.query(
    "update pilot_reviews set secret=null,closed_at=$2 where id=$1",
    [r.id, new Date(now)],
  );
  r.status = status;
  return JSON.parse(open(ctx, old.rows[0].secret));
}
export async function reviewAction(
  ctx: Context,
  kind: string,
  v: Record<string, unknown>,
) {
  const { actor, c, db, now, ref, services } = ctx,
    a = c.data;
  if (kind === "discounts") {
    const { interview, ...input } = v;
    if (interview && interview !== "Skip") {
      const slot = z.string().parse(interview);
      check(
        ctx.services.synthetic &&
          a.reviewer &&
          (await slots(ctx)).includes(slot),
        "Choose a different interview time.",
      );
      const result = await db.query(
        "insert into pilot_bookings values($1,$2,'interview',$3,'booked',$4,'Google Meet') on conflict do nothing",
        [ref, c.id, slot, a.reviewer],
      );
      check(result.rowCount, "That time is unavailable.");
      a.interview = { id: ref, slot, confirmed: true };
      await services.notify(
        db,
        c.seller,
        "interview",
        ref,
        "Founder interview confirmed · " + slot,
      );
    }
    const fields = z
      .object({
        visuals: z.union([z.literal(""), upload, site]),
        logo: z.union([z.literal(""), upload, site]),
        palette: z.string().max(120),
        story: z.string().max(4000),
        socials: z.union([z.literal(""), site]),
      })
      .strict()
      .parse(input);
    a.assets = {
      ...fields,
      visuals: await picture(fields.visuals, true),
      logo: await picture(fields.logo),
    };
    return {
      provided: Object.keys(fields).filter(
        (k) => fields[k as keyof typeof fields],
      ),
    };
  }
  if (kind === "rescheduleDemo" || kind === "cancelDemo") {
    check(
      actor.role === "founder" &&
        a.review?.status === "pending" &&
        a.review.slot &&
        a.reviewer,
    );
    const old = a.review.id;
    if (kind === "cancelDemo") {
      z.object({ cancel: z.literal(true) })
        .strict()
        .parse(v);
      await retireBooking(ctx, "canceled");
      for (const recipient of [a.reviewer, c.seller])
        await services.notify(
          db,
          recipient,
          "demo canceled",
          old + "-" + recipient,
          "Demo canceled for " + c.name + ".",
        );
      return { booking: old, status: "canceled" };
    }
    const next = z
      .object({
        slot: z.string(),
        service: z.enum(["Google Meet", "Zoom", "Teams"]),
      })
      .strict()
      .parse(v);
    check(next.slot !== a.review.slot, "Choose a new time.", 409);
    const original = await retireBooking(ctx, "rescheduled");
    // Both operations share the campaign lock and transaction. A lost slot restores the original.
    const replacement: unknown = await reviewAction(ctx, "check", {
      ...original,
      ...next,
    });
    return { booking: old, status: "rescheduled", replacement };
  }
  if (kind === "check") {
    check(actor.role === "founder" && a.reviewer && a.site);
    const common = {
      limits: answer,
      cost: answer,
      contact: email,
      safe: z.literal(true),
    };
    const data = z
      .discriminatedUnion("method", [
        z
          .object({
            ...common,
            method: z.literal("Temporary account"),
            link: privateLink,
            steps: answer,
            expires: z.string(),
          })
          .strict(),
        z
          .object({
            ...common,
            method: z.literal("Live demo"),
            slot: z.string(),
            service: z.enum(["Google Meet", "Zoom", "Teams"]),
          })
          .strict(),
      ])
      .parse(v);
    check(
      !/password\s*[:=]/i.test(JSON.stringify(data)),
      "Remove any password.",
    );
    let expires: number, slot: string | undefined;
    if (data.method === "Temporary account")
      expires = Date.parse(data.expires + "Z");
    else {
      check(
        services.synthetic && (await slots(ctx)).includes(data.slot),
        "That time is unavailable. Refresh to see other times.",
        409,
      );
      slot = data.slot;
      expires = Date.parse(slot) + 1800000;
      const booked = await db.query(
        "insert into pilot_bookings values($1,$2,'demo',$3,'booked',$4,$5) on conflict do nothing",
        [ref, c.id, slot, a.reviewer, data.service],
      );
      check(booked.rowCount, "Choose another time.", 409);
      await services.notify(
        db,
        c.seller,
        "demo",
        ref,
        data.service +
          " · " +
          slot +
          " · 30 minutes · Local meeting /pilot/founder/" +
          c.id +
          "?view=demo",
      );
    }
    check(expires > now, "The invitation has expired.");
    await db.query(
      "insert into pilot_reviews(id,campaign_id,reviewer,method,secret,expires_at) values($1,$2,$3,$4,$5,$6)",
      [
        ref,
        c.id,
        a.reviewer,
        data.method,
        seal(ctx, JSON.stringify(data)),
        new Date(expires),
      ],
    );
    a.review = {
      id: ref,
      method: data.method,
      expires,
      status: "pending",
      slot,
    };
    delete a.observation;
    await services.notify(
      db,
      a.reviewer,
      "review",
      ref,
      "Check " + c.name + " at /pilot/admin/" + c.id,
    );
    return { method: data.method, expires, slot };
  }
  const r = a.review;
  check(
    kind === "observe" &&
      actor.role === "admin" &&
      actor.id === a.reviewer &&
      r?.status === "pending",
  );
  const data = z
    .object({
      result: z.enum(["complete", "failed", "canceled"]),
      feature: answer,
      version: answer,
      evidence: answer,
      observed: answer.max(320),
      comparison: answer,
      limits: answer,
      domain: z.literal(true).optional(),
      closed: z.literal(true),
    })
    .strict()
    .parse(v);
  check(
    !/(?:https?:\/\/|password\s*[:=])/i.test(JSON.stringify(data)),
    "Use a private evidence reference. Remove links and credentials.",
  );
  const saved = (
    await db.query(
      "select secret from pilot_reviews where id=$1 and campaign_id=$2 and reviewer=$3 and closed_at is null",
      [r.id, c.id, actor.id],
    )
  ).rows[0];
  if (saved?.secret) {
    const source = JSON.parse(open(ctx, saved.secret));
    for (const value of [source.link, source.steps, source.contact])
      if (value && value.length > 6)
        check(
          !Object.values(data).some(
            (part) => typeof part === "string" && part.includes(value),
          ),
          "Keep invitation details out of the observation.",
        );
  }
  check(
    data.result !== "complete" ||
      (data.domain &&
        saved?.secret &&
        now < r.expires &&
        (!r.slot ||
          (now >= Date.parse(r.slot) && now < Date.parse(r.slot) + 1800000))),
    "Check the product during your access window.",
  );
  await db.query(
    "update pilot_reviews set secret=null,closed_at=$2 where id=$1",
    [r.id, new Date(now)],
  );
  await db.query("update pilot_bookings set status=$2 where id=$1", [
    r.id,
    data.result,
  ]);
  r.status = data.result;
  a.observation = {
    ...data,
    reviewer: actor.id,
    address: a.site!.main,
    reviewId: r.id,
    at: now,
  };
  await services.notify(
    db,
    c.seller,
    "check-result",
    ref,
    "Product check " +
      data.result +
      ". Close any remaining temporary invitation." +
      (data.result === "failed"
        ? " Review your application for the reason and arrange another check."
        : ""),
  );
  return a.observation;
}
