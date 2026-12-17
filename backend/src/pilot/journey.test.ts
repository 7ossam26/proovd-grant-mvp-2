import { it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { startHarness, type Harness } from "../tests/app-harness.js";
import {
  createSignedInUser,
  type AdminSession,
} from "../tests/admin-session.js";
import { createAuditWriter } from "../auth/audit.js";
import { sweepThresholdCrossings } from "../live/thresholds.js";
import { transaction, createCampaign } from "./kernel.js";
let h: Harness,
  owner: AdminSession,
  other: AdminSession,
  staff: AdminSession,
  id: string;
beforeAll(async () => {
  h = await startHarness({ pilotSimulation: true }, "pilot");
  await (
    await import("../settings/service.js")
  ).seedAdminReauthWindow(h.db, 900);
  owner = await createSignedInUser(h, "founder");
  other = await createSignedInUser(h, "founder");
  staff = await createSignedInUser(h, "admin");
  id = await transaction(h.pool, (db) =>
    createCampaign(db, owner.id, "Paper Kite", true),
  );
});
afterAll(async () => h?.stop());
it("resumes only the owning founder and keeps a pilot id out of legacy checkout and threshold sweeps", async () => {
  const { postComment } = await import("../campaign/comments.js");
  expect(
    await postComment(
      h.db,
      { audit: createAuditWriter(h.db) },
      { campaignId: id, backerIdentityId: randomUUID(), body: "A message" },
    ),
  ).toMatchObject({ ok: false, code: "comments_closed" });
  const path = "/api/founder/pilot/resolve/" + id;
  await request(h.app).get(path).expect(401);
  expect(
    (await request(h.app).get(path).set("Cookie", owner.cookie).expect(200))
      .body,
  ).toEqual({ id });
  expect(
    (await request(h.app).get(path).set("Cookie", other.cookie).expect(200))
      .body,
  ).toEqual({});
  for (const cookie of ["", other.cookie, owner.cookie]) {
    const r = await request(h.app)
      .post("/api/campaign/" + id + "/preorder")
      .set("Cookie", cookie)
      .send({ packageId: randomUUID() });
    expect(r.status).toBeGreaterThanOrEqual(400);
  }
  expect(
    (
      await h.pool.query("select * from reservations where campaign_id=$1", [
        id,
      ])
    ).rowCount,
  ).toBe(0);
  await h.pool.query(
    "insert into campaigns(status,type,type_locked_at) values('live','pre_build',now())",
  );
  expect(
    (await sweepThresholdCrossings(h.db, { audit: createAuditWriter(h.db) }))
      .evaluated,
  ).toBe(1);
});
let active: string, founderCookie: string, secondCookie: string;
const post = (
  path: string,
  cookie: string,
  kind: string,
  values: Record<string, unknown>,
  revision: number,
) =>
  request(h.app)
    .post(path)
    .set("Cookie", cookie)
    .send({ requestId: randomUUID(), kind, values, revision });
const inbox = async (to: string, kind: string) =>
  (
    await h.pool.query(
      "select body from pilot_outbox where recipient=$1 and kind=$2 order by created_at desc",
      [to, kind],
    )
  ).rows[0].body;
const url = (role = "founder") => "/api/" + role + "/pilot/" + active;
const read = async (path: string, cookie = "") =>
  (await request(h.app).get(path).set("Cookie", cookie).expect(200)).body;
it("walks an invitation through confirmed domains, reach, code and a single account", async () => {
  const address = randomUUID() + "@example.com";
  const invite = await post(
    "/api/admin/pilot/invite",
    staff.cookie,
    "invite",
    {
      name: "Alex",
      email: address,
      product: "Paper Kite",
      site: "example.org",
      domains: "store.example.org\nSTORE.example.org\nexample.org",
      problem: "Filing",
      solution: "Sort",
      profiles: "@bird 900\n@Bird 900",
      source: "Creator",
      asOf: "2025-02-01",
      headcount: "2",
    },
    0,
  ).expect(200);
  active = invite.body.go.split("/").pop();
  const p = "/api" + (await inbox(address, "invitation"));
  const shadow = (
    await h.pool.query(
      "select d.id,d.prospect_id,d.campaign_id from campaign_drafts d join pilot_campaigns c on c.predecessor=d.campaign_id where c.id=$1",
      [active],
    )
  ).rows[0];
  for (const key of [shadow.id, shadow.prospect_id, shadow.campaign_id]) {
    const resolve = "/api/admin/pilot/resolve/" + key;
    expect(await read(resolve, staff.cookie)).toEqual({ id: active });
    await request(h.app).get(resolve).set("cookie", other.cookie).expect(403);
    await request(h.app)
      .post("/api/admin/founders/" + key + "/send")
      .set("cookie", staff.cookie)
      .send({})
      .expect(404);
  }
  expect(await read(p + "/resume")).toEqual({ draft: true });
  await request(h.app)
    .get(p.replace(/pilot$/, "vetting"))
    .expect(401);
  expect((await read(p)).page.title).toContain("Alex");
  for (const [i, k] of ["accept", "problem", "solution"].entries())
    await post(p, "", k, { answer: k }, i).expect(200);
  expect((await read(p)).page.fields[1].value).toBe(
    "https://store.example.org",
  );
  for (const main of [
    "javascript:alert(1)",
    "http://127.0.0.1",
    "user:pw@example.com",
  ])
    await post(
      p,
      "",
      "website",
      { main, others: "", authorized: true },
      3,
    ).expect(422);
  const site = {
    main: "example.com",
    others: "store.example.com\nSTORE.example.com",
    authorized: true,
  };
  await post(p, "", "website", site, 3).expect(200);
  await post(p, "", "website", site, 3).expect(409);
  expect((await read(p)).page.title).toContain("900");
  await post(p, "", "reach", {}, 4).expect(200);
  await post(p, "", "email", { email: other.email }, 5).expect(422);
  await post(p, "", "email", { email: address }, 5).expect(200);
  const code = await inbox(address, "verification");
  await post(
    p,
    "",
    "verify",
    { code: code === "000000" ? "111111" : "000000" },
    6,
  ).expect(422);
  const verified = await post(p, "", "verify", { code }, 6).expect(200);
  const proof = (
    verified.headers["set-cookie"] as unknown as string[]
  )[0].split(";")[0];
  expect((await read(p, proof)).page.kind).toBe("claim");
  expect((await read(p)).page.kind).toBe("verify");
  await post(p, "", "claim", { password: randomUUID() }, 7).expect(422);
  await post(p, proof, "claim", { password: "a".repeat(12) }, 7).expect(422);
  const claim = await post(
    p,
    proof,
    "claim",
    { password: "Aa!" + randomUUID() },
    7,
  ).expect(200);
  founderCookie = (claim.headers["set-cookie"] as unknown as string[])
    .map((x) => x.split(";")[0])
    .join("; ");
  expect((await request(h.app).get(p)).status).toBeGreaterThanOrEqual(400);
  expect(await read(p + "/resume")).toEqual({});
  expect(await read(p + "/resume", other.cookie)).toEqual({});
  expect(await read(p + "/resume", founderCookie)).toEqual({ id: active });
  const claimed = (await read(url("admin"), staff.cookie)).revision;
  const old = "/api/founder/pilot/resolve/" + shadow.campaign_id;
  expect(await read(old, founderCookie)).toEqual({ id: active });
  expect(await read(old, other.cookie)).toEqual({});
  await request(h.app).get(old).expect(401);
  for (const key of [active, shadow.campaign_id]) {
    for (const cookie of ["", founderCookie, other.cookie, staff.cookie]) {
      for (const suffix of ["preorder", "checkout/quote"]) {
        await request(h.app)
          .post("/api/campaign/" + key + "/" + suffix)
          .set("cookie", cookie)
          .send({})
          .expect(404);
      }
      await request(h.app)
        .patch("/api/founder/campaigns/" + key + "/build")
        .set("cookie", cookie)
        .send({ orderThreshold: 5 })
        .expect(404);
      await request(h.app)
        .post("/api/founder/campaigns/" + key + "/listing/checkout")
        .set("cookie", cookie)
        .send({})
        .expect(404);
      await request(h.app)
        .post(
          "/api/founder/campaigns/" +
            key +
            "/creators/" +
            randomUUID() +
            "/fund",
        )
        .set("cookie", cookie)
        .send({})
        .expect(404);
      await request(h.app)
        .post("/api/admin/campaigns/" + key + "/schedule-live")
        .set("cookie", cookie)
        .send({})
        .expect(404);
    }
    for (const table of [
      "reservations",
      "provider_objects",
      "creator_payment_funding_attempts",
      "campaign_close_batches",
      "listing_fee_payments",
    ])
      expect(
        (
          await h.pool.query(
            "select 1 from " + table + " where campaign_id=$1",
            [key],
          )
        ).rowCount,
      ).toBe(0);
  }
  await post(
    url("admin"),
    staff.cookie,
    "resendInvitation",
    {},
    claimed,
  ).expect(422);
  expect((await read(url(), founderCookie)).page.kind).toBe("positioning");
  await request(h.app).get(url()).set("Cookie", other.cookie).expect(404);
  await post(
    url(),
    founderCookie,
    "website",
    { ...site, authorized: false },
    8,
  ).expect(422);
  await post(
    url(),
    founderCookie,
    "website",
    { ...site, main: "new.example.com" },
    8,
  ).expect(200);
  expect((await read(url(), founderCookie)).page.kind).toBe("positioning");
  await post(url(), founderCookie, "website", site, 8).expect(409);
  await post(
    url(),
    founderCookie,
    "solution",
    { answer: "Corrected solution" },
    9,
  ).expect(200);
  const resumed = (await read(url(), founderCookie)).page;
  expect(resumed.kind).toBe("positioning");
  expect(resumed.secondary[1].fields[0].value).toBe("Corrected solution");
  expect(resumed.secondary[2].fields[0].value).toBe("https://new.example.com/");
  expect(resumed.secondary[2].fields[2].value).toBeUndefined();
  await post(
    url(),
    founderCookie,
    "positioning",
    { answer: "Save time." },
    10,
  ).expect(200);
});
const screen = (admin = false) =>
  read(url(admin ? "admin" : "founder"), admin ? staff.cookie : founderCookie);
const submit = async (
  kind: string,
  values: Record<string, unknown> = {},
  admin = false,
  status = 200,
) => {
  const { revision } = await screen(admin);
  return post(
    url(admin ? "admin" : "founder"),
    admin ? staff.cookie : founderCookie,
    kind,
    values,
    revision,
  ).expect(status);
};
it("keeps the product invitation private, deletes access after testing and handles demo cancellation", async () => {
  await submit("discounts", {
    visuals: "",
    logo: "",
    palette: "",
    story: "",
    socials: "",
  });
  const common = {
    safe: true,
    limits: "Five tests",
    contact: "staff@example.com",
    cost: "No cost",
  };
  const demo = { ...common, method: "Live demo", service: "Zoom" };
  await submit("check", { ...demo, slot: "yesterday" }, false, 409);
  const slot = (await screen()).page.fields.find(
    (f: { key: string }) => f.key === "slot",
  ).choices[0];
  const revision = (await screen()).revision;
  const booking = {
    kind: "check",
    values: { ...demo, slot },
    revision,
    requestId: randomUUID(),
  };
  const reserve = () =>
    request(h.app)
      .post(url())
      .set("Cookie", founderCookie)
      .send(booking)
      .expect(200);
  await Promise.all([reserve(), reserve()]);
  const reservations = async () =>
    (
      await h.pool.query(
        "select status,service from pilot_bookings where campaign_id=$1 order by slot",
        [active],
      )
    ).rows;
  expect(await reservations()).toEqual([{ status: "booked", service: "Zoom" }]);
  const bookingPage = (await screen()).page;
  expect(
    bookingPage.links.some((link: { url: string }) =>
      link.url.endsWith("?view=demo"),
    ),
  ).toBe(true);
  const options = bookingPage.secondary.find(
    (t: { kind: string }) => t.kind === "rescheduleDemo",
  ).fields[0].choices;
  expect(options).not.toContain(slot);
  await submit(
    "rescheduleDemo",
    { slot: "unavailable", service: "Google Meet" },
    false,
    409,
  );
  expect(await reservations()).toEqual([{ status: "booked", service: "Zoom" }]);
  const change = {
    kind: "rescheduleDemo",
    values: { slot: options[0], service: "Teams" },
    revision: (await screen()).revision,
    requestId: randomUUID(),
  };
  const move = () =>
    request(h.app)
      .post(url())
      .set("Cookie", founderCookie)
      .send(change)
      .expect(200);
  await Promise.all([move(), move()]);
  expect(await reservations()).toEqual([
    { status: "rescheduled", service: "Zoom" },
    { status: "booked", service: "Teams" },
  ]);
  expect(JSON.stringify((await screen(true)).page)).toContain(options[0]);
  expect(
    (
      await h.pool.query(
        "select data->'interview' as interview from pilot_campaigns where id=$1",
        [active],
      )
    ).rows[0].interview,
  ).toBeNull();
  await submit("cancelDemo", { cancel: true });
  expect((await screen()).page.kind).toBe("check");
  await submit("check", { ...demo, slot });
  const review = {
    feature: "Export",
    version: "1",
    evidence: "Test output",
    observed: "Export produced a PDF.",
    comparison: "The saved file matched.",
    limits: "5",
    closed: true,
  };
  await submit("observe", { ...review, result: "canceled" }, true);
  const temp = {
    ...common,
    method: "Temporary account",
    link: "https://example.com/private-fixture",
    steps: "File a receipt",
  };
  await submit("check", { ...temp, expires: "2000-01-01T00:00" }, false, 422);
  await submit("check", { ...temp, expires: "2035-01-01T00:00" });
  expect(JSON.stringify(await screen())).not.toContain("private-fixture");
  expect(JSON.stringify(await screen(true))).toContain("private-fixture");
  const second = await createSignedInUser(h, "admin");
  expect(JSON.stringify(await read(url("admin"), second.cookie))).not.toContain(
    "private-fixture",
  );
  await submit("observe", { ...review, result: "complete" }, true, 422);
  await submit(
    "observe",
    { ...review, evidence: temp.link, domain: true, result: "complete" },
    true,
    422,
  );
  await submit(
    "observe",
    { ...review, domain: true, result: "complete" },
    true,
  );
  const history = await h.pool.query(
    "select evidence from pilot_events where campaign_id=$1",
    [active],
  );
  expect(JSON.stringify(history.rows)).not.toMatch(
    /private-fixture|File a receipt/,
  );
  expect(
    (await h.pool.query("select * from pilot_reviews where secret is not null"))
      .rowCount,
  ).toBe(0);
  expect(JSON.stringify(await screen(true))).not.toContain("private-fixture");
});
import { terms } from "./revision10.js";
import { acceptanceCurrent, digest } from "./policies.js";
import { readFileSync } from "node:fs";
it("retains full text and the founder correction, rejects missing protection and pins revision 10", async () => {
  const proposed = {
    url: "https://example.com",
    text: "30 days to return",
    arrangement: "Separate refund policy",
    refundUrl: "example.com/refunds",
    refundText: "30 days",
  };
  await submit("propose", proposed, true);
  const v = {
    url: "https://example.com/terms",
    text: proposed.text,
    arrangement: "No published refund policy",
    terms: true,
  };
  await submit("policies", { ...proposed, terms: true }, false, 422);
  await submit(
    "policies",
    {
      ...v,
      arrangement: "Refunds are covered in the terms",
      section: "Section 7",
    },
    false,
    422,
  );
  await submit("policies", { ...v, minimum: true }, false, 422);
  await submit("policies", { ...v, minimum: true, rules: true });
  const stored = (
    await h.pool.query(
      "select body from pilot_snapshots where campaign_id=$1 and kind='policies'",
      [active],
    )
  ).rows[0].body;
  expect(stored.policy.url).toBe(v.url);
  expect(stored.policy.text).toBe(v.text);
  expect(stored.refund).toContain("7.2 Proovd Minimum");
  await expect(
    h.pool.query("update pilot_snapshots set body='{}' where campaign_id=$1", [
      active,
    ]),
  ).rejects.toThrow("immutable");
  const file = readFileSync(
    new URL(
      "../../../docs/us-pilot-v10/sources/Proovd-Terms-of-Service-v10.md",
      import.meta.url,
    ),
    "utf8",
  );
  expect(terms).toBe(file);
  expect(stored.termsText).toBe(file);
  expect(stored.acceptance).toEqual({
    minimum: true,
    terms: true,
    sections7and8: true,
  });
  const embedded = {
    ...v,
    minimum: true,
    arrangement: "Refunds are covered in the terms",
    section: "Returns",
  };
  const separate = {
    ...proposed,
    terms: true,
    minimum: true,
    refundUrl: "https://example.com/returns",
  };
  const initial = (await screen()).revision;
  for (const values of [embedded, separate]) {
    await submit("policies", { ...values, minimum: false }, false, 422);
    await submit("policies", { ...values, terms: false }, false, 422);
    await submit("policies", { ...values, text: "   " }, false, 422);
    await submit(
      "policies",
      { ...values, url: "javascript:alert(1)" },
      false,
      422,
    );
    await submit("policies", values);
  }
  await post(url(), founderCookie, "policies", embedded, initial).expect(409);
  await submit("policies", { ...separate, refundUrl: "" }, false, 422);
  const versions = (
    await h.pool.query(
      "select body from pilot_snapshots where campaign_id=$1 and kind='policies' order by recorded_at",
      [active],
    )
  ).rows.map((r) => r.body);
  expect(versions).toHaveLength(3);
  expect(versions[0]).toEqual(stored);
  expect(versions[1].policy).toMatchObject({ section: "Returns", url: v.url });
  expect(versions[1].policy.refundUrl).toBeUndefined();
  expect(versions[2].policy.refundUrl).toBe(separate.refundUrl);
  expect(
    versions.every(
      (r) => r.actor === stored.actor && r.at && r.minimum === stored.minimum,
    ),
  ).toBe(true);
  await submit("policies", { ...v, minimum: true, rules: true });
  expect(
    (await request(h.app).get("/api/pilot/terms?download=1").expect(200)).text,
  ).toBe(file);
  expect(acceptanceCurrent("9", "10", true, 0, 30 * 86400000 - 1)).toBe(true);
  expect(acceptanceCurrent("9", "10", true, 0, 30 * 86400000)).toBe(false);
  expect(acceptanceCurrent("9", "10", false, 0, 40 * 86400000)).toBe(true);
});
it("saves custom units or unlimited with re-confirmation, never takes inventory here", async () => {
  const v = {
    scope: "Plus features",
    mode: "Set an allowance",
    amount: "500 credits for 10 videos",
    promise: true,
  };
  expect((await screen()).page.hint).toContain("2 affiliates");
  await submit("allowance", { ...v, amount: "" }, false, 422);
  await submit("allowance", { ...v, code: "invalid" }, false, 422);
  await submit("allowance", v);
  expect((await screen(true)).page.details.join()).toContain("500 credits");
  const saved = (await screen()).page.secondary.find(
    (t: { kind: string }) => t.kind === "allowance",
  );
  expect(
    saved.fields.find((f: { key: string }) => f.key === "amount").value,
  ).toBe(v.amount);
  expect(
    saved.fields.find((f: { key: string }) => f.key === "promise").value,
  ).toBeUndefined();
  expect(saved.hint).not.toContain("900");
  await submit("allowance", { ...v, promise: false }, false, 422);
  await submit("allowance", {
    mode: "My product doesn’t use credits or usage limits",
    scope: "Plus",
    promise: true,
  });
  expect((await screen(true)).page.details.join()).toContain("usage limits");
  const snapshots = await h.pool.query(
    "select body,actor from pilot_snapshots where campaign_id=$1 and kind='allowance'",
    [active],
  );
  expect(snapshots.rows).toHaveLength(2);
  for (const row of snapshots.rows)
    expect(row.body).toMatchObject({
      actor: row.actor,
      hours: 48,
      months: 1,
      starts: "first successful activation",
    });
  expect(
    snapshots.rows.find((r) => r.body.mode !== v.mode).body.amount,
  ).toBeUndefined();
  await submit("allowance", v);
});
import {
  sellerFacts,
  simulatedSeller,
  simulateAccountEvent,
} from "./seller.js";
it("checks Stripe status separately from application and rejects loss mismatch and stale retries", async () => {
  for (const status of ["pending", "unsupported", "mismatch", "disabled"])
    expect(sellerFacts(simulatedSeller("local", status)).ready).toBe(false);
  expect(
    sellerFacts({ ...simulatedSeller("local"), controller: {} }).ready,
  ).toBe(false);
  expect(
    sellerFacts({
      ...simulatedSeller("local"),
      controller: { losses: { payments: "application" } },
    }).ready,
  ).toBe(false);
  const v = {
    route: "Connect my Stripe account",
    entity: "Individual",
    location: "US NY",
    classification: "Software",
    registrations: "NY",
    exemptions: "None",
    taxOwner: "Founder",
    eligible: true,
    authority: true,
    provider: true,
  };
  for (const bad of [
    { location: "Canada" },
    { eligible: false },
    { authority: false },
    { provider: false },
    { entity: "Unknown" },
  ]) {
    await submit("connect", { ...v, ...bad }, false, 422);
  }
  await submit("connect", v);
  expect((await screen()).page.title).toBe("Finish Stripe setup");
  const rev = (await screen()).revision;
  await post(url(), other.cookie, "connect", v, rev).expect(404);
  const responses = await Promise.all(
    [1, 2].map(() => post(url(), founderCookie, "connect", v, rev)),
  );
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(
    (
      await h.pool.query("select * from pilot_accounts where campaign_id=$1", [
        active,
      ])
    ).rowCount,
  ).toBe(1);
  expect((await screen()).stage).toBe("setup");
  const revise = {
    location: v.location,
    registrations: v.registrations,
    classification: v.classification,
    exemptions: v.exemptions,
    taxOwner: "Needs review",
  };
  await submit("changeTax", revise);
  const resolve = {
    owner: "Founder",
    evidence: "reviewed registration",
    review: true,
  };
  await submit("resolveTax", resolve, false, 422);
  await submit("resolveTax", { ...resolve, review: false }, true, 422);
  await submit("resolveTax", resolve, true);
  expect(
    (
      await h.pool.query(
        "select id from pilot_snapshots where campaign_id=$1 and kind='receipt'",
        [active],
      )
    ).rowCount,
  ).toBe(0);
});
import { tested } from "./application.js";
it("gates profile, handles specific correction and limits the tested feature to the approved version", async () => {
  await submit("profile", {}, false, 422);
  for (const decision of ["Decline", "Repeat check", "pending"]) {
    const fork = await transaction(h.pool, (db) =>
      createCampaign(db, owner.id, "Review branch", true),
    );
    const adminPath = "/api/admin/pilot/" + fork,
      founderPath = "/api/founder/pilot/" + fork;
    const data = (
      await h.pool.query("select data from pilot_campaigns where id=$1", [
        active,
      ])
    ).rows[0].data;
    if (decision === "pending") {
      data.review.status = "pending";
      data.review.slot = "2027-03-04T13:00:00Z";
      delete data.observation;
    }
    await h.pool.query("update pilot_campaigns set data=$2 where id=$1", [
      fork,
      data,
    ]);
    if (decision !== "pending")
      await post(
        adminPath,
        staff.cookie,
        "decide",
        { decision, reason: "Please confirm export limits." },
        (await read(adminPath, staff.cookie)).revision,
      ).expect(200);
    const view = await read(founderPath, owner.cookie);
    if (decision === "pending") {
      expect(view.page.hint).toBe(data.review.slot);
      await post(
        adminPath,
        staff.cookie,
        "decide",
        { decision: "Approve", tax: true, reason: "Missing proof" },
        view.revision,
      ).expect(422);
    } else if (decision === "Decline") {
      expect(view.page.kind).toBe("declined");
      expect(view.page.hint).toContain("export limits");
      expect(view.page.links[0].label).toBe("Contact Support");
    } else expect(view.page.kind).toBe("check");
    await post(founderPath, owner.cookie, "profile", {}, view.revision).expect(
      422,
    );
  }
  await submit(
    "decide",
    {
      decision: "Request changes",
      field: "positioning",
      reason: "Explain who saves time.",
    },
    true,
  );
  expect((await screen()).page.kind).toBe("positioning");
  expect((await screen()).page.hint).toBe("Explain who saves time.");
  await submit("positioning", { answer: "Clerks save time." });
  await submit(
    "decide",
    { decision: "Approve", reason: "Matches export.", tax: true },
    true,
  );
  const c = (
    await h.pool.query("select data,stage from pilot_campaigns where id=$1", [
      active,
    ])
  ).rows[0];
  expect(c.stage).toBe("setup");
  expect(c.data.paidAt).toBeUndefined();
  const review = (await h.pool.query(
    "select body->'materialReview' as rights, actor from pilot_snapshots where id=$1",
    [c.data.application.id],
  )).rows[0];
  expect(review.rights).toMatchObject({
    campaign: active,
    reviewer: review.actor,
    assets: expect.any(Object),
  });
  expect(review.rights.founder).toBeTruthy();
  expect(tested(c.data, "Export", "1")).toBe(true);
  expect(tested(c.data, "Export", "2")).toBe(false);
  expect(tested(c.data, "Import", "1")).toBe(false);
  expect((await screen()).page.kind).toBe("profile");
  c.data.observation.version = "2";
  expect(tested(c.data, "Export", "2")).toBe(false);
  c.data.observation.version = "1";
  c.data.site.main = "https://elsewhere.example.org";
  expect(tested(c.data, "Export", "1")).toBe(false);
});
const plan = {
  name: "Entry",
  billing: "One-time",
  price: "18",
  entry: true,
  discount: "0",
  highlight: false,
  audience: "Clerks",
  features: "Export",
  limits: "Five files",
  devices: "Web, permanent access",
};
it("requires exactly one entry plan and locks its offer version for testing", async () => {
  await submit("profile", {
    avatar: "01",
    legal: "Alex Example",
    trading: "Example",
    address: "Example Street",
    email: "alex@example.com",
    username: "Alex",
    phone: "2125550123",
    birthday: "1990-01-01",
  });
  expect((await screen()).page.title).toContain("1 potential affiliate for");
  await submit("potential");
  await submit("split");
  const offered = (await screen()).page;
  expect(
    offered.fields.find((f: { key: string }) => f.key === "billing")?.choices,
  ).toEqual(["One-time", "Monthly"]);
  for (const view of [offered, (await screen(true)).page]) {
    expect(JSON.stringify(view)).not.toMatch(
      /brand voice|preorder|deposit|fixed proposal|funding target/i,
    );
  }
  for (const invalid of [
    { price: "17.99" },
    { discount: "0.01" },
    { billing: "Annual" },
    { billing: "Quarterly" },
    { billing: "Preorder" },
    { billing: "Deposit" },
    { automaticTrial: true },
    { futureDelivery: true },
    { commitmentMonths: 3 },
    { intro: "10" },
    { intro: "0" },
    { extraSeats: 1 },
    { automaticTopUp: true },
    { billing: "Monthly", intro: "0" },
  ])
    await submit("plan", { ...plan, ...invalid }, false, 422);
  await submit("plan", plan);
  const monthly = {
    ...plan,
    name: "Plus",
    billing: "Monthly",
    entry: false,
    highlight: true,
    price: "20",
  };
  for (const invalid of [
    { intro: "19.99" },
    { price: "19.99" },
    { discount: "0.01" },
    { entry: true },
  ])
    await submit("plan", { ...monthly, ...invalid }, false, 422);
  await submit("plan", monthly);
  expect((await screen()).page.details[0]).toContain("$20.00/month");
  await submit("preview", { ready: true });
  await submit("plan", monthly, false, 422);
});
import { credit, buyerKey, firstEligible, recordFirst } from "./referrals.js";
import { campaign, DAY, months, type Context } from "./kernel.js";
import { servicesFor } from "./pages.js";
import { TEST_AUTH_SECRET } from "../tests/app-harness.js";
const services = { ...servicesFor(true), secret: TEST_AUTH_SECRET };
it("deduplicates private prior payers across campaigns and awards only the first success", async () => {
  await submit("prior", {
    mode: "Import emails",
    authorized: true,
    addresses: "Past@example.org\npast@EXAMPLE.ORG",
  });
  const addresses = "missed@example.org\nMissed@example.org";
  await submit("addPayers", { authorized: false, addresses }, false, 422);
  await submit("addPayers", { authorized: true, addresses });
  await submit("addPayers", { authorized: true, addresses });
  const correction = async (address: string) => {
    await submit("payerCorrection", { address, authorized: true });
    const page = (await screen(true)).page;
    const action = page.secondary.find((item: { kind: string }) =>
      item.kind.startsWith("matchReview-"),
    );
    expect(JSON.stringify(page)).not.toContain(address);
    const values = { decision: "Correct", evidence: "case_1", verified: true };
    await submit(action.kind, values, false, 422);
    await submit(action.kind, { ...values, verified: false }, true, 422);
    await submit(action.kind, values, true);
    await submit(action.kind, values, true, 422);
  };
  await correction("missed@example.org");
  await correction("unlisted@example.org");
  const compete = () =>
    transaction(h.pool, async (db) => {
      const c = await campaign(db, active, true);
      const ctx: Context = {
        db,
        c,
        services,
        actor: { role: "worker", id: "worker" },
        now: Date.now(),
        ref: randomUUID(),
      };
      const key = buyerKey(ctx, "simultaneous@example.org");
      if (!(await firstEligible(ctx, key))) return false;
      return recordFirst(ctx, key, randomUUID());
    });
  expect((await Promise.all([compete(), compete()])).sort()).toEqual([
    false,
    true,
  ]);
  await correction("simultaneous@example.org");
  expect(await compete()).toBe(false);
  await transaction(h.pool, async (db) => {
    const c = await campaign(db, active, true);
    const ctx: Context = {
      c,
      actor: { role: "worker", id: "system" },
      db,
      ref: randomUUID(),
      services,
      now: Date.now(),
    };
    expect(c.data.prior?.count).toBe(1);
    expect(await firstEligible(ctx, buyerKey(ctx, "missed@example.org"))).toBe(
      true,
    );
    expect(
      await recordFirst(ctx, buyerKey(ctx, "missed@example.org"), randomUUID()),
    ).toBe(true);
    expect(await firstEligible(ctx, buyerKey(ctx, "missed@example.org"))).toBe(
      false,
    );
    const events = await db.query(
      "select evidence from pilot_events where campaign_id=$1 and kind in ('addPayers','prior','payerCorrection')",
      [active],
    );
    expect(JSON.stringify(events.rows)).not.toContain("@");
    expect(
      JSON.stringify(
        (await db.query("select * from pilot_match_reviews")).rows,
      ),
    ).not.toContain("@");
    const same = await createCampaign(db, c.seller, c.name, true, c.product_id);
    const another = await createCampaign(db, c.seller, c.name, true);
    const key = buyerKey(ctx, "past@example.org");
    expect(
      await firstEligible({ ...ctx, c: await campaign(db, same, true) }, key),
    ).toBe(false);
    expect(
      buyerKey(
        { ...ctx, c: await campaign(db, another, true) },
        "past@example.org",
      ),
    ).not.toBe(key);
    const fresh = buyerKey(ctx, "new@example.org");
    expect(await recordFirst(ctx, fresh, randomUUID())).toBe(true);
    expect(await recordFirst(ctx, fresh, randomUUID())).toBe(false);
    expect(
      JSON.stringify((await db.query("select * from pilot_payers")).rows),
    ).not.toContain("@");
    c.stage = "live";
    c.data.firstAt = Date.UTC(2026, 0, 31);
    c.data.until = c.data.firstAt + 14 * DAY;
    const first = c.data.firstAt;
    const p = {
      id: "1",
      code: "BIRD",
      creator: "bird",
      address: "bird@example.org",
      authorized: first,
      click: first + 13 * DAY,
    };
    const q = {
      ...p,
      id: "2",
      code: "BEE",
      creator: "bee",
      address: "bee@example.org",
      click: first + DAY,
    };
    const at = (d: number, code: string, buyer = "buyer") =>
      credit(c, first + d * DAY, code, [q, p], buyer)?.creator;
    expect(at(16, "bee")).toBe("bee");
    for (const code of ["", "invalid", "trial"])
      expect(at(16, code)).toBe("bird");
    expect(at(16, "BIRD", p.address)).toBe("bee");
    expect(at(43, "")).toBe("bird");
    expect(at(43 + 1 / DAY, "")).toBeUndefined();
    expect(at(-1, "bee")).toBeUndefined();
    expect(
      credit(c, first + DAY, "", [{ ...q, click: first - 1 }], "buyer"),
    ).toBeUndefined();
    expect(
      credit(
        c,
        first + 16 * DAY,
        "bee",
        [{ ...q, invalidated: first + 2 * DAY }, p],
        "buyer",
      )?.creator,
    ).toBe("bird");
    expect(credit(c, months(first, 6), "bee", [q], "buyer")).toBeUndefined();
  });
});
import { split } from "./checkout.js";
it("balances A2.1 examples including rounding and a fee-free renewal", () => {
  expect(split(2000, true, true)).toEqual({
    fee: 1160,
    founder: 840,
    commission: 1000,
    platform: 160,
  });
  expect(split(2000, true, false).founder).toBe(1840);
  expect(split(2000, true, true, 5)).toEqual({
    fee: 1260,
    founder: 740,
    commission: 1100,
    platform: 160,
  });
  expect(split(2000, false, true).fee).toBe(0);
  expect(split(2000, false, false).fee).toBe(0);
  expect(split(2001, true, true)).toEqual({
    fee: 1161,
    founder: 840,
    commission: 1001,
    platform: 160,
  });
});
import { cleared } from "./matrix.js";
it("rolls back all plan tests, reruns missing support and invalidates changes", async () => {
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  const plans = (await current()).data.plans!;
  const test = {
    access: "Pass",
    support: "Pass",
    evidence: "Local delivery and support rehearsal",
  };
  for (const p of plans)
    await submit(
      "run-" + p.id,
      { ...test, support: p.entry ? "Skipped" : "Pass" },
      true,
    );
  expect(cleared(await current())).toBe(false);
  const page = (await screen(true)).page;
  expect(
    [page, ...page.secondary].find((x) => x.review?.support === "Skipped")
      .review.payment,
  ).toBe("Pass");
  await submit("run-" + plans.find((p) => p.entry)!.id, test, true);
  const c = await current();
  expect(cleared(c), JSON.stringify(c.data.runs)).toBe(true);
  const {retestCollection}=await import("./matrix.js");
  await transaction(h.pool,db=>retestCollection({db,actor:{id:staff.id,role:"admin"},services,c,ref:randomUUID(),now:instant}));
  expect(cleared({ ...c, synthetic: false })).toBe(false);
  const previous = (await screen()).revision;
  await submit("reviseOffer", { reset: false }, false, 422);
  await submit("reviseOffer", { reset: true });
  expect(cleared(await current())).toBe(false);
  await post(url(), founderCookie, "preview", { ready: true }, previous).expect(
    409,
  );
  const change = "edit-" + plans.find((p) => p.entry)!.id;
  await submit(change, { ...plan, price: "17.99" }, false, 422);
  await submit(change, { ...plan, price: "19", discount: "1" });
  expect((await screen()).page.details[1]).toContain("$18.00");
  await submit("preview", { ready: true });
  expect((await current()).data.offer!.id).not.toBe(c.data.offer!.id);
  expect(cleared(await current())).toBe(false);
  for (const p of (await current()).data.plans!)
    await submit("run-" + p.id, test, true);
  expect(cleared(await current())).toBe(true);
  c.data.plans![0].first++;
  expect(cleared(c)).toBe(false);
  expect((await h.pool.query("select * from pilot_payments")).rowCount).toBe(0);
  expect((await h.pool.query("select * from pilot_inventory")).rowCount).toBe(
    0,
  );
});
import { listingQuote } from "./listing.js";
it("applies exactly the eligible savings across 32 combinations and signs and pays once", async () => {
  const items = ["visuals", "branding", "interview", "story", "socials"];
  for (let n = 0; n < 32; n++) {
    const list = items.filter((_, i) => n & (1 << i));
    const savings = [200, 200, 400, 100, 100].reduce(
      (sum, v, i) => sum + (n & (1 << i) ? v : 0),
      0,
    );
    expect(listingQuote([...list, ...list, "demo"], true, 0).total).toBe(
      3500 - savings,
    );
  }
  expect(listingQuote(items, false, 0).total).toBe(2900);
  await h.pool.query("update pilot_campaigns set clock_at=$2 where id=$1", [
    active,
    new Date(instant - 2 * DAY),
  ]);
  await h.pool.query(
    'update pilot_campaigns set data=data||\'{"listingFail":"Tax"}\' where id=$1',
    [active],
  );
  expect((await screen()).page.kind).toBe("taxRetry");
  await submit("quote", { bonus: true }, false, 422);
  await h.pool.query(
    "update pilot_campaigns set data=data-'listingFail' where id=$1",
    [active],
  );
  for (const change of [
    { rates: { referred: 60, creator: 45 } },
    { discountCap: 1500 },
    { entryMinimum: 1700 },
    { otherMinimum: 1900 },
    { bonus: 11 },
  ]) await submit("quote", change, false, 422);
  await submit("quote", { bonus: true });
  const signature = { name: "Alex Example", authority: "Owner", sign: true };
  await submit("sign", { ...signature, sign: false }, false, 422);
  await submit("sign", { ...signature, variations: "No refunds" }, false, 422);
  await submit("sign", signature);
  await submit("reviseOffer", { reset: true }, false, 422);
  await submit("plan", plan, false, 422);
  await submit("listing", {}, false, 422);
  await submit("countersign", { ...signature, fee: 0 }, true, 422);
  await submit("countersign", { ...signature, name: "Pilot Reviewer" }, true);
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  const document = (await current()).data.agreement!.final!;
  const copy = "/record/" + document;
  const get = (admin: boolean) =>
    request(h.app)
      .get(url(admin ? "admin" : "founder") + copy)
      .set("Cookie", admin ? staff.cookie : founderCookie)
      .expect(200);
  expect((await get(true)).text).toBe((await get(false)).text);
  expect((await get(false)).text).toContain("30 days to return");
  const signed = JSON.parse((await get(false)).text.split("\n\n")[0]).body;
  expect(signed).toMatchObject({
    B1: { scheduleA: 10, participant: { role: "Founder" } },
    B2: {
      prices: { entryMinimum: 1800, otherMinimum: 2000 },
      rates: { direct: 8, referred: 58, renewal: 0 },
      quote: { base: 3500 },
    },
    founder: { signature: "Alex Example" },
    proovd: { signature: "Pilot Reviewer" },
  });
  await request(h.app)
    .get(url() + copy)
    .set("Cookie", other.cookie)
    .expect(404);
  const beforeRevision = (await get(false)).text;
  await submit("requestRevision", { reason:"Review entry plan price", confirm:true });
  await submit("listing", {}, false, 422);
  const reopen = {decision:"Reopen plans",proof:"Price and terms require a new agreement"};
  await submit("reviewRevision",reopen,false,422);
  await submit("reviewRevision",reopen,true);
  await submit("reviewRevision",reopen,true,422);
  expect((await current()).data.agreement).toBeUndefined();
  const entry = (await current()).data.plans!.find(p=>p.entry)!;
  await submit("edit-"+entry.id,{...plan,price:"20",discount:"2"});
  await submit("preview",{ready:true});
  await submit("quote",{bonus:true},false,422);
  for(const item of (await current()).data.plans!) {
    await submit("run-"+item.id,{access:"Pass",support:"Pass",evidence:"Replacement reviewed"},true);
  }
  await submit("quote",{bonus:true});
  await submit("listing",{},false,422);
  await submit("sign",signature);
  await submit("countersign",{...signature,name:"Pilot Reviewer"},true);
  expect((await current()).data.agreement!.final).not.toBe(document);
  expect((await get(false)).text).toBe(beforeRevision);
  await h.pool.query(
    "update pilot_campaigns set data=data||'{\"listingTax\":100}' where id=$1",
    [active],
  );
  await submit("listing", {}, false, 422);
  await h.pool.query(
    "update pilot_campaigns set data=(data-'listingTax')||'{\"listingFail\":\"Unknown\"}' where id=$1",
    [active],
  );
  await submit("listing");
  const attempt = (await current()).data.attempt;
  expect((await current()).stage).toBe("setup");
  await h.pool.query(
    "update pilot_campaigns set data=data-'listingFail' where id=$1",
    [active],
  );
  await submit("listing");
  const c = await current();
  expect(c.data.attempt).toBe(attempt);
  expect(c.stage).toBe("paid");
  await submit("listing", {}, false, 422);
  expect((await current()).data.paidAt).toBe(c.data.paidAt);
  expect((await read(buyerPath())).page.kind).toBe("closed");
});
import { notice } from "./partners.js";
let partner: AdminSession, partnerId: string;
const creatorPage = () => read(url("creator"), partner.cookie);
const act = async (
  kind: string,
  values: Record<string, unknown> = {},
  status = 200,
) =>
  post(
    url("creator"),
    partner.cookie,
    kind,
    values,
    (await creatorPage()).revision,
  ).expect(status);
it("limits the offer to the assigned account, records one click and replaces a private invitation", async () => {
  partner = await createSignedInUser(h, "affiliate");
  const wrong = await createSignedInUser(h, "affiliate");
  const assign = {
    email: partner.email,
    name: "Ari",
    address: "Example Street",
    channel: "Bird",
    capacity: "Independent review",
    eligible: true,
    state: "NY",
  };
  await submit("assign", assign, true, 422);
  await h.pool.query("update pilot_campaigns set clock_at=$2 where id=$1", [
    active,
    new Date(instant),
  ]);
  const draft = {
    headline: "Paper Kite",
    description: "Export files",
    access: "Immediately",
    refunds: "Order help",
    update: "",
  };
  await submit("editPage", { ...draft, price: 0 }, false, 422);
  await submit("editPage", draft);
  await submit("community", { plan: "Skip" });
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  for (const p of (await current()).data.plans!)
    await submit("stock-" + p.id, {
      links: [1, 2, 3]
        .map((i) => "https://example.org/" + p.id + "/" + i)
        .join("\n"),
    });
  await submit("submitPage", { correct: true });
  const stale = (await screen(true)).revision;
  await submit("editPage", { ...draft, description: "Sort and export files" });
  const approve = { decision: "Approve", checked: true };
  await post(url("admin"), staff.cookie, "approvePage", approve, stale).expect(
    409,
  );
  await submit("submitPage", { correct: true });
  await submit(
    "approvePage",
    { decision: "Correct", message: "Expand the refund FAQ" },
    true,
  );
  await submit("editPage", {
    ...draft,
    refunds: "Use order help for refunds.",
  });
  await submit("submitPage", { correct: true });
  const candidate = await current();
  for (const missing of [
    "receipt",
    "agreement",
    "allowance",
    "confirmed",
    "application",
    "runs",
    "sellerCheck",
    "prior",
    "paidAt",
    "communityDone",
  ]) {
    await h.pool.query(
      "update pilot_campaigns set data=data-$2::text where id=$1",
      [active, missing],
    );
    try {
      await submit("approvePage", approve, true, 422);
    } catch (e) {
      throw new Error("Failed prerequisite " + missing, { cause: e });
    }
    await h.pool.query("update pilot_campaigns set data=$2 where id=$1", [
      active,
      candidate.data,
    ]);
  }
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{receipt,id}',to_jsonb($2::text)) where id=$1",
    [active, randomUUID()],
  );
  await submit("approvePage", approve, true, 422);
  await h.pool.query("update pilot_campaigns set data=$2 where id=$1", [
    active,
    candidate.data,
  ]);
  await submit("approvePage", approve, true);
  await submit("approvePage", approve, true, 422);
  expect((await current()).data.readyAt).toBe(instant);
  await submit("skipWelcome");
  await submit("assign", assign, true);
  const association = (await current()).data.partners![0].id;
  const setOfferTime = (time: number) =>
    h.pool.query("update pilot_campaigns set clock_at=$2 where id=$1", [
      active,
      new Date(time),
    ]);
  await setOfferTime(instant + 7 * DAY);
  expect((await creatorPage()).page.kind).toBe("partner");
  await setOfferTime(instant + 7 * DAY + 1);
  expect((await creatorPage()).page.kind).toBe("expired");
  await act("partner", {}, 422);
  await submit("choose-" + association, { action: "Accept" }, false, 422);
  await setOfferTime(instant);
  const original = (await current()).data;
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{offer,digest}',to_jsonb('outdated'::text)) where id=$1",
    [active],
  );
  expect((await creatorPage()).page.kind).toBe("expired");
  await act("partner", {}, 422);
  await submit("choose-" + association, { action: "Accept" }, false, 422);
  await h.pool.query("update pilot_campaigns set data=$2 where id=$1", [active, original]);
  const resolver = "/api/creator/pilot/resolve/" + association;
  expect(await read(resolver, partner.cookie)).toEqual({ id: active });
  expect(await read(resolver, wrong.cookie)).toEqual({});
  const offer = await creatorPage();
  expect(JSON.stringify(offer)).not.toMatch(/private-fixture|File a receipt/);
  expect(offer.page.fields).toEqual([]);
  expect(offer.page.notice).toBe(notice);
  partnerId = offer.page.links
    .find((l: { label: string }) => l.label === "Read B1 and B3")
    .url.split("/")
    .pop();
  await request(h.app)
    .get(url("creator"))
    .set("Cookie", wrong.cookie)
    .expect(404);
  await request(h.app)
    .get(url("creator") + "/record/" + partnerId)
    .set("Cookie", wrong.cookie)
    .expect(404);
  await act("partner");
  await act("partner", {}, 422);
  await act("details", { method: "Private link or code" }, 422);
  await submit("choose-" + partnerId, { action: "Accept" });
  await act("details", { method: "Private link or code" });
  await act(
    "payout",
    { confirmed: true, eligible: false, status: "Verified" },
    422,
  );
  for (const status of [
    "Identity pending",
    "Tax form required",
    "Destination unavailable",
  ]) {
    await act("payout", { confirmed: true, eligible: true, status });
    expect((await current()).data.destinations?.[partner.id]).toBeUndefined();
  }
  await act("payout", { confirmed: true, eligible: true, status: "Verified" });
  const grant = {
    method: "Invitation",
    invite: "https://example.org/private-trial",
    instructions: "Sign in",
  };
  const used =
    "https://example.org/" + (await current()).data.plans![0].id + "/1";
  await submit("grant-" + partnerId, { ...grant, invite: used }, false, 422);
  await submit("grant-" + partnerId, grant);
  expect(JSON.stringify(await creatorPage())).toContain("private-trial");
  expect(JSON.stringify(await screen(true))).not.toContain("private-trial");
  await act("broken");
  await submit("grant-" + partnerId, grant, false, 422);
  await submit("grant-" + partnerId, {
    method: "Code",
    redeem: "https://example.org/redeem",
    trial: "FREE99",
    instructions: "Enter once",
  });
  await submit("verify-" + partnerId, { working: true });
  expect(JSON.stringify(await creatorPage())).toContain("2027-02-28T10:00");
  expect(JSON.stringify(await creatorPage())).not.toContain("FREE99");
  const datesURL =
    url("creator") +
    "/record/" +
    (await current()).data.partners![0].copy +
    "?dates=1";
  const record = (
    await request(h.app).get(datesURL).set("Cookie", partner.cookie).expect(200)
  ).text;
  expect(record).not.toMatch(/FREE99|private-trial/);
  const account = JSON.parse(record).body.evaluation;
  expect(Date.parse(account.due) - Date.parse(account.details)).toBe(2 * DAY);
  expect(account.method).toBe("Code");
  expect(Date.parse(account.expires)).toBe(months(instant, 1));
  await submit(
    "stock-" + (await current()).data.plans![0].id,
    { codes: "FREE99", redeem: "https://example.org/redeem" },
    false,
    422,
  );
  const additional = await createSignedInUser(h, "affiliate");
  const fresh = async (
    kind: string,
    values: Record<string, unknown>,
    status = 200,
  ) =>
    post(
      url("creator"),
      additional.cookie,
      kind,
      values,
      (await read(url("creator"), additional.cookie)).revision,
    ).expect(status);
  await submit(
    "assign",
    { ...assign, email: additional.email, eligible: false },
    true,
    422,
  );
  await submit(
    "assign",
    { ...assign, email: additional.email, state: "CA" },
    true,
  );
  const next = (await current()).data.partners![1].id;
  await submit("choose-" + next, { action: "Accept" });
  await fresh("partner", {});
  await fresh("details", { method: "Share my email", share: false }, 422);
  await fresh("details", { method: "Share my email", share: true });
  await submit("grant-" + next, {
    method: "Manual",
    instructions: "Use your existing account",
  });
  await submit("verify-" + next, { working: true });
  expect((await current()).data.partners![1].activated).toBe(instant);
  expect((await current()).data.firstAt).toBeUndefined();
  await submit("assign", { ...assign, email: wrong.email }, true);
  await post(
    url("creator"),
    wrong.cookie,
    "decline",
    {},
    (await read(url("creator"), wrong.cookie)).revision,
  ).expect(200);
  expect((await current()).data.partners![2].declined).toBe(instant);
});
import { qualifying, startPost, removePost, launchDue } from "./launch.js";
it("launches on actual submission, keeps the original cutoff, restarts once and refunds missed windows", async () => {
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  const ready = await current();
  for (const ms of [-1, 0, 1])
    expect(qualifying(ready, instant + 7 * DAY + ms)).toBe(ms <= 0);
  const p = ready.data.partners![0];
  const proposal = {
    placement: "Article",
    method: "Paid acquisition",
    genuine: true,
    channel: p.channel,
    destination: p.code,
    claims: "Exports",
    evidence: "Trial",
    rights: "Original",
    disclosure: "Free access and commission",
  };
  await act("draft", { ...proposal, genuine: false }, 422);
  await act(
    "draft",
    { ...proposal, destination: "https://example.org/" + p.code },
    422,
  );
  await act("draft", proposal);
  const id = (await current()).data.posts![0].id;
  const body = {
    published: new Date(instant).toISOString(),
    url: "https://example.org/article",
    proof: "Public post",
    live: true,
  };
  await act("publish-" + id, body, 422);
  await submit(
    "reviewPost-" + id,
    { decision: "Approve", reason: "No permission" },
    true,
    422,
  );
  await submit(
    "reviewPost-" + id,
    {
      decision: "Approve",
      reason: "Disclosed and supported",
      permission: "Reviewed article approval",
    },
    true,
  );
  expect((await current()).stage).toBe("ready");
  const revision = (await creatorPage()).revision;
  const concurrent = await Promise.all(
    [1, 2].map(() =>
      post(url("creator"), partner.cookie, "publish-" + id, body, revision),
    ),
  );
  expect(concurrent.map((x) => x.status).sort()).toEqual([200, 409]);
  expect((await current()).data.firstAt).toBe(instant);
  await submit("extend", { days: 2, reason: "Outage", authorized: true }, true);
  expect((await current()).data.until).toBe(instant + 14 * DAY);
  await submit("extendAccept", { action: "Approve" });
  const copy = await current();
  expect(copy.data.until).toBe(instant + 16 * DAY);
  const datesURL =
    "/record/" + copy.data.agreement!.final + "?dates=1&download=1";
  const dates = await request(h.app)
    .get(url() + datesURL)
    .set("Cookie", founderCookie)
    .expect(200);
  await request(h.app)
    .get(url() + datesURL)
    .set("Cookie", other.cookie)
    .expect(404);
  const register = JSON.parse(dates.text).body;
  expect(register.extensions).toMatchObject([
    { approved: true, reason: "Outage" },
  ]);
  expect(Date.parse(register.referralCutoff)).toBe(months(instant, 6));
  expect(Date.parse(register.readyBy)).toBe(copy.data.paidAt! + 7 * DAY);
  expect(register.placements[0].url).toBe(body.url);
  expect(register.extensions[0].noticeQueued).toBe(true);
  const rights = (await h.pool.query(
    "select body->'rightsRecord' as scope, body->'body'->>'rights' as evidence from pilot_snapshots where id=$1",
    [id],
  )).rows[0];
  expect(rights.evidence).toBe(proposal.rights);
  expect(rights.scope).toMatchObject({
    author: partner.id,
    campaign: active,
    placement: proposal.placement,
    approvedPage: copy.data.publicPage!.id,
    review: copy.data.application!.id,
    agreedRecord: p.copy,
  });
  expect(rights.scope.license).toContain("reasonable wind-down");
  const published = (await h.pool.query(
    "select body from pilot_snapshots where campaign_id=$1 and kind='post event' and body->>'sourceRecord'=$2 and body ? 'submitted'",
    [active, id],
  )).rows[0].body;
  expect(published.referralCutoff).toBe(months(instant, 6));
  expect(published.permission).toBe("Reviewed article approval");
  const multi = structuredClone(copy);
  multi.data.posts!.push({
    ...multi.data.posts![0],
    id: randomUUID(),
    submitted: instant + 1,
  });
  removePost(multi, multi.data.posts![0], instant + 2);
  expect(multi.stage).toBe("live");
  removePost(copy, copy.data.posts![0], instant + 1);
  expect(copy.stage).toBe("replacement");
  const simultaneous = structuredClone(copy);
  startPost(simultaneous, instant + 1);
  expect(simultaneous.data.restartedAt).toBe(instant + 1);
  const second = { ...simultaneous.data.posts![0], id: randomUUID(), removed: undefined, submitted: instant + 1 };
  simultaneous.data.posts!.push(second);
  removePost(simultaneous, second, instant + 2);
  expect(simultaneous.stage).toBe("live");
  expect(simultaneous.data.until).toBe(instant + 1 + 14 * DAY);
  const missed = structuredClone(copy);
  startPost(copy, instant + 7 * DAY + 1);
  expect(copy.data.until).toBe(instant + 21 * DAY + 1);
  expect(copy.data.firstAt).toBe(instant);
  await transaction(h.pool, async (db) => {
    for (const fixture of [
      ready,
      missed,
      { ...structuredClone(ready), stage: "paid" as const },
    ]) {
      const ctx: Context = {
        db,
        c: fixture,
        now: instant + 9 * DAY,
        actor: { role: "worker", id: "system" },
        ref: randomUUID(),
        services,
      };
      await launchDue(ctx);
      await launchDue(ctx);
      expect(fixture.stage).toBe("closed");
      expect(fixture.data.listingRefund?.amount).toBe(
        fixture.data.receipt?.amount,
      );
    }
  });
  await act("style-" + id, {
    description: "Correct punctuation",
    unchanged: true,
  });
  await act("revise-" + id, {
    ...proposal,
    claims: "Export only approved formats",
  });
  const editId = (await current()).data.posts!.at(-1)!.id;
  await act("publish-" + editId, body, 422);
  await submit(
    "reviewPost-" + editId,
    {
      decision: "Approve",
      reason: "Confirmed limitations",
      permission: "Updated authorization",
    },
    true,
  );
  await act(
    "publish-" + editId,
    { ...body, url: "https://example.org/repost" },
    422,
  );
  await act("publish-" + editId, body);
  await act("publish-" + editId, body, 422);
  const edited = (await current()).data;
  expect(edited.firstAt).toBe(instant);
  expect(edited.posts![0].body.claims).toBe("Export only approved formats");
  expect(edited.posts!.filter((x) => x.submitted)).toHaveLength(1);
  await act("draft", proposal);
  const repost = (await current()).data.posts!.at(-1)!;
  await act(
    "publish-" + repost.id,
    { ...body, url: "https://example.org/repost" },
    422,
  );
  await submit(
    "reviewPost-" + repost.id,
    { decision: "Decline", reason: "Permission covers one article" },
    true,
  );
});
let buyerCookie: string, orderId: string;
const buyerPath = () => url("buyer");
const instant = Date.UTC(2027, 0, 31, 10);
it("checks out with independent consent, denies stale and altered writes, retries a decline and pays once", async () => {
  // Switch only the local provider outcome after the real posting flow.
  const a = (
    await h.pool.query("select data from pilot_campaigns where id=$1", [active])
  ).rows[0].data;
  for (const p of a.plans)
    await submit("stock-" + p.id, {
      links: [1, 2, 3]
        .map((i) => "https://example.org/" + p.id + "/" + i)
        .join("\\n")
        .replaceAll("\\n", "\n"),
    });
  Object.assign(a, { local: { payment: "declined" } });
  await h.pool.query(
    "update pilot_campaigns set data=$2,clock_at=$3 where id=$1",
    [active, a, new Date(instant)],
  );
  const { simulate } = await import("./worker.js");
  for (const state of [
    "disabled",
    "unsupported",
    "pending",
    "mismatch",
    "verified",
  ]) {
    await simulate(h.pool, services, active, instant, (ctx) =>
      simulateAccountEvent(ctx, state),
    );
    if (state === "verified") break;
    const blocked = await request(h.app).get(buyerPath()).expect(200);
    expect(blocked.body.page.kind).toBe("closed");
    const session = (
      blocked.headers["set-cookie"] as unknown as string[]
    )[0].split(";")[0];
    await post(
      buyerPath(),
      session,
      "quote-" + a.plans[0].id,
      { email: "customer@example.org", location: "NY", eligible: true },
      blocked.body.revision,
    ).expect(409);
  }
  const lateAt = async (time: number) =>
    h.pool.query("update pilot_campaigns set clock_at=$2 where id=$1", [
      active,
      new Date(time),
    ]);
  await lateAt(instant + 17 * DAY);
  const late = await request(h.app).get(buyerPath()).expect(200);
  const lateCookie = (
    late.headers["set-cookie"] as unknown as string[]
  )[0].split(";")[0];
  const lateOrder = (code: string) =>
    post(
      buyerPath(),
      lateCookie,
      "quote-" + a.plans[0].id,
      { code, email: "latecheck@example.org", eligible: true, location: "NY" },
      late.body.revision,
    );
  await lateOrder("not-valid").expect(409);
  await lateOrder(a.partners[0].code).expect(200);
  await lateAt(months(instant, 6));
  expect((await read(buyerPath(), lateCookie)).page.kind).toBe("closed");
  await lateAt(instant);
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{observation,version}','\"changed\"') where id=$1",
    [active],
  );
  expect(JSON.stringify((await read(buyerPath())).page)).not.toContain(
    "Proovd tested",
  );
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{observation}',$2::jsonb) where id=$1",
    [active, a.observation],
  );
  const entry = await request(h.app).get(buyerPath()).expect(200);
  buyerCookie = (entry.headers["set-cookie"] as unknown as string[])[0].split(
    ";",
  )[0];
  expect(entry.body.page.details.join(" ")).toContain(
    "Proovd tested Export. Export produced a PDF.",
  );
  expect(entry.body.page.details.join(" ")).not.toContain("Test output");
  expect(JSON.stringify(entry.body)).not.toMatch(
    /private-fixture|File a receipt|private-trial|FREE99|preorder|reservation count|funding target/i,
  );
  const rev = entry.body.revision;
  const kind = "quote-" + a.plans[0].id;
  const form = {
    email: "customer@example.org",
    location: "NY",
    eligible: true,
  };
  const send = (
    action: string,
    values: Record<string, unknown>,
    revision = rev,
  ) => post(buyerPath(), buyerCookie, action, values, revision);
  await send(kind, { ...form, eligible: false }).expect(422);
  await send(kind, { ...form, location: "GB" }).expect(422);
  await send(kind, form).expect(200);
  const view = (await read(buyerPath(), buyerCookie)).page;
  expect(view.checkout.policies.join(" ")).toContain("30 days to return");
  expect(view.checkout.policies.join(" ").match(/7\.3 Fix or refund/g)).toHaveLength(1);
  for (const line of [
    "Sold by Alex Example",
    "Product support",
    "Proovd checkout support",
  ]) expect(view.checkout.seller.join(" ")).toContain(line);
  for (const line of [
    "collected by the seller",
    "Five files",
    "USD",
    "Cancel through your receipt",
  ])
    expect(view.details.join(" ")).toContain(line);
  const confirm = { renew: true, accept: true };
  orderId = view.kind.slice(4);
  await send(view.kind, { accept: true }).expect(422);
  for (const [key, wrong, right] of [["taxOwner", "Proovd", "Founder"]]) {
    await h.pool.query(
      "update pilot_campaigns set data=jsonb_set(data,array['sellerSetup',$2],to_jsonb($3::text)) where id=$1",
      [active, key, wrong],
    );
    await send(view.kind, confirm).expect(409);
    await h.pool.query(
      "update pilot_campaigns set data=jsonb_set(data,array['sellerSetup',$2],to_jsonb($3::text)) where id=$1",
      [active, key, right],
    );
  }
  await send(view.kind, { ...confirm, amount: 1 }).expect(422);
  await h.pool.query(
    "update pilot_accounts set facts=facts||$2 where campaign_id=$1",
    [active, { payouts_enabled: false }],
  );
  await send(view.kind, confirm).expect(409);
  await h.pool.query(
    "update pilot_accounts set facts=facts||$2 where campaign_id=$1",
    [active, { payouts_enabled: true }],
  );
  await h.pool.query("update pilot_campaigns set data=data||$2 where id=$1", [
    active,
    { paused: "Protective pause." },
  ]);
  await send(view.kind, confirm).expect(409);
  await h.pool.query(
    "update pilot_campaigns set data=data-'paused' where id=$1",
    [active],
  );
  await send(view.kind, confirm, rev - 1).expect(409);
  await send(view.kind, confirm).expect(200);
  expect((await read(buyerPath(), buyerCookie)).page.hint).toContain(
    "declined",
  );
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{local,payment}',to_jsonb('succeeded'::text)) where id=$1",
    [active],
  );
  await Promise.all([1, 2].map(() => send(view.kind, confirm).expect(200)));
  const paid = (
    await h.pool.query(
      "select * from pilot_payments where order_id=$1 and status='paid'",
      [orderId],
    )
  ).rows;
  expect(paid).toHaveLength(1);
  expect(paid[0].fee).toBe(160);
  const paidPage = (await read(buyerPath(), buyerCookie)).page;
  expect(paidPage.kind).toBe("receipt");
  for (const line of [
    "Sold by Alex Example",
    "Product support",
    "Proovd checkout support",
    "collected by the seller",
    "Five files",
    "USD",
    "30 days to return",
    "until I cancel",
  ])
    expect(paidPage.details.join(" ")).toContain(line);
});
it("keeps one private grant across refresh, optional feedback and an uncertain second purchase", async () => {
  const exportURL = url() + "/customers.csv";
  const during = await request(h.app)
    .get(exportURL)
    .set("Cookie", founderCookie)
    .expect(200);
  expect(during.text).toContain(orderId);
  expect(during.text).not.toMatch(/private-fixture|File a receipt/);
  expect(during.text).not.toContain("customer@example.org");
  expect(JSON.stringify((await screen()).report)).not.toContain(
    "customer@example.org",
  );
  await request(h.app).get(exportURL).set("Cookie", other.cookie).expect(404);
  const first = await read(buyerPath(), buyerCookie);
  expect(first.page.links[0].label).toBe("Open Paper Kite");
  await post(
    buyerPath(),
    buyerCookie,
    "feedback",
    { answer: "Easy exports" },
    first.revision,
  ).expect(200);
  const second = await read(buyerPath(), buyerCookie);
  expect(second.page.links[0]).toEqual(first.page.links[0]);
  expect(
    second.page.secondary.some(
      (item: { kind: string }) => item.kind === "feedback",
    ),
  ).toBe(false);
  const changed = {
    url: "https://example.com/terms",
    text: "45 days to return",
    arrangement: "No published refund policy",
    rules: true,
    minimum: true,
    terms: true,
  };
  const before = (await screen()).revision;
  const oldOffer = (await request(h.app).get(buyerPath()).expect(200)).body
    .page;
  expect(JSON.stringify(oldOffer)).toContain("30 days to return");
  await submit("policies", { ...changed, minimum: false }, false, 422);
  await submit("policies", changed);
  const reviewState = (await screen(true)).page;
  expect(
    reviewState.secondary.some(
      (t: { kind: string }) => t.kind === "policyDecision",
    ),
  ).toBe(true);
  expect(
    JSON.stringify(
      (await request(h.app).get(buyerPath()).expect(200)).body.page,
    ),
  ).not.toContain("45 days to return");
  await submit(
    "policyDecision",
    { decision: "Approve", reason: "Test" },
    true,
    422,
  );
  await submit(
    "policyDecision",
    { decision: "Return for correction", reason: "Check publisher" },
    true,
  );
  await submit("policies", changed);
  const approval = {
    decision: "Approve",
    reason: "More generous terms",
    protected: true,
  };
  await submit("policyDecision", approval, false, 422);
  await submit("policyDecision", approval, true);
  await post(url(), founderCookie, "policies", changed, before).expect(409);
  const history = (await screen()).page.secondary.find(
    (t: { kind: string }) => t.kind === "policyHistory",
  );
  const current = history.links.find((link: { label: string }) =>
    link.label.startsWith("Save Current"),
  );
  expect(
    (
      await request(h.app)
        .get(current.url)
        .set("Cookie", founderCookie)
        .expect(200)
    ).text,
  ).toContain("45 days to return");
  await request(h.app).get(current.url).set("Cookie", other.cookie).expect(404);
  const historical = (await read(buyerPath(), buyerCookie)).page;
  expect(historical.details.join(" ")).toContain("30 days to return");
  expect(historical.details.join(" ")).not.toContain("45 days to return");
  const visit = await request(h.app).get(buyerPath()).expect(200);
  expect(JSON.stringify(visit.body.page)).toContain("45 days to return");
  const cookie = (visit.headers["set-cookie"] as unknown as string[])[0].split(
    ";",
  )[0];
  const revision = visit.body.revision;
  await post(
    buyerPath(),
    cookie,
    visit.body.page.secondary[0].kind,
    { email: "second@example.org", location: "CA", eligible: true },
    revision,
  ).expect(200);
  const pay = (await read(buyerPath(), cookie)).page.kind;
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{local}', $2) where id=$1",
    [active, { payment: "unknown" }],
  );
  await post(
    buyerPath(),
    cookie,
    pay,
    { renew: true, accept: true },
    revision,
  ).expect(200);
  expect((await read(buyerPath(), cookie)).page.kind).toBe("checking");
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{local}', $2) where id=$1",
    [active, { payment: "succeeded", deliveryFails: true }],
  );
  expect((await read(buyerPath(), cookie)).page.title).toContain("fixing");
  const waiting = await screen();
  secondCookie = cookie;
  expect(JSON.stringify(waiting.page)).not.toContain("second@example.org");
  const verification = (
    await inbox("second@example.org", "purchase link")
  ).split("#recover=")[1];
  await post(
    buyerPath(),
    cookie,
    "recover",
    { token: verification },
    revision,
  ).expect(200);
  const manual = await screen();
  expect(manual.page.title).toContain("second@example.org");
  const caseState = async () =>
    (
      await h.pool.query(
        "select data from pilot_cases k join pilot_access_cases a on k.id=a.id where a.order_id=$1",
        [pay.slice(4)],
      )
    ).rows;
  expect(await caseState()).toEqual([
    {
      data: expect.objectContaining({ status: "Fix", fix: expect.any(Number) }),
    },
  ]);
  await submit(manual.page.kind, { active: true });
  await submit(manual.page.kind, { active: true }, false, 422);
  expect(await caseState()).toEqual([
    { data: expect.objectContaining({ status: "Fixed" }) },
  ]);
  expect((await read(buyerPath(), cookie)).page.title).toBe(
    "Payment successful.",
  );
  expect(
    (
      await h.pool.query(
        "select count(*) from pilot_inventory where consumed_at is not null",
      )
    ).rows[0].count,
  ).toBe("2");
  expect(
    (
      await h.pool.query(
        "select count(*) from pilot_payments where status='paid'",
      )
    ).rows[0].count,
  ).toBe("2");
});
import { billingDue, stop } from "./billing.js";
import { currentOrder, purchasedTerms } from "./checkout.js";
import { buyerCase, supportReceipt } from "./cases.js";
import { receipt } from "./delivery.js";
async function advance(now: number) {
  await transaction(h.pool, async (db) => {
    const c = await campaign(db, active, true, true);
    const ctx: Context = {
      db,
      c,
      actor: { role: "worker", id: "system" },
      ref: randomUUID(),
      now,
      services,
    };
    await casesDue(ctx);
    await billingDue(ctx);
    await db.query(
      "update pilot_campaigns set data=$2,clock_at=$3 where id=$1",
      [active, c.data, new Date(now)],
    );
  });
}
it("recovers once, renews on anchored months and cancels immediately", async () => {
  const visit = await request(h.app).get(buyerPath()).expect(200);
  const cookie = (visit.headers["set-cookie"] as unknown as string[])[0].split(
    ";",
  )[0];
  const send = (kind: string, values: Record<string, string>) =>
    post(buyerPath(), cookie, kind, values, 0);
  const known = await send("find", { email: "customer@example.org" }).expect(
    200,
  );
  expect(
    (await send("find", { email: "nobody@example.org" }).expect(200)).body,
  ).toEqual(known.body);
  const token = (await inbox("customer@example.org", "purchase link")).split(
    "#recover=",
  )[1];
  const selected = buyerPath() + "?order=" + orderId;
  await request(h.app).get(selected).set("cookie", cookie).expect(404);
  await post(selected, cookie, "stop", {}, 0).expect(404);
  const saved = buyerPath() + "/terms?order=" + orderId + "&download=1";
  await request(h.app).get(saved).set("cookie", cookie).expect(404);
  await send("recover", { token: "wrong" }).expect(410);
  await send("recover", { token }).expect(200);
  const copy = await request(h.app)
    .get(saved)
    .set("cookie", cookie)
    .expect(200);
  expect(copy.text).toEqual(terms);
  expect(copy.headers["content-disposition"]).toContain("attachment");
  await send("recover", { token }).expect(410);
  expect((await read(selected, cookie)).page.kind).toBe("receipt");
  expect((await read(selected, cookie)).page.details.join(" ")).toContain(
    "30 days to return",
  );
  const unrelated = (
    await h.pool.query(
      "select id from pilot_orders where state='paid' and id<>$1",
      [orderId],
    )
  ).rows[0];
  await request(h.app)
    .get(buyerPath() + "?order=" + unrelated.id)
    .set("cookie", cookie)
    .expect(404);
  expect((await read(buyerPath(), cookie)).page.kind).toBe("receipt");
  await send("find", { email: "customer@example.org" }).expect(200);
  const expired = (await inbox("customer@example.org", "purchase link")).split(
    "#recover=",
  )[1];
  const change = { amount: "21", record: "variation-01", authority: true };
  for (const bill of [orderId, unrelated.id]) {
    await submit("search", { lookup: bill }, true);
    await submit("rate-" + bill, { ...change, authority: false }, true, 422);
    await submit("rate-" + bill, { ...change, commission: 40 }, true, 422);
    await submit("rate-" + bill, change, true);
  }
  const second = await read(buyerPath(), secondCookie);
  const consent = second.page.secondary.find((t: { kind: string }) =>
    t.kind.startsWith("acceptRate-"),
  );
  expect(consent.fields[0].label).toContain("$21.00 monthly");
  await post(
    buyerPath(),
    buyerCookie,
    consent.kind,
    { consent: true },
    0,
  ).expect(422);
  await post(
    buyerPath(),
    secondCookie,
    consent.kind,
    { consent: false },
    0,
  ).expect(422);
  await post(
    buyerPath(),
    secondCookie,
    consent.kind,
    { consent: true },
    0,
  ).expect(200);
  await post(
    buyerPath(),
    secondCookie,
    consent.kind,
    { consent: true },
    0,
  ).expect(422);
  const boundary = months(instant, 1) - 14 * DAY;
  await advance(boundary - 1);
  const notices = async () =>
    (
      await h.pool.query(
        "select id from pilot_outbox where kind='price reminder' and recipient='second@example.org'",
      )
    ).rowCount;
  expect(await notices()).toBe(0);
  await advance(boundary);
  await advance(boundary + 1);
  expect(await notices()).toBe(1);
  await advance(months(instant, 1) - 1);
  await send("recover", { token: expired }).expect(410);
  const payments = async () =>
    (
      await h.pool.query(
        "select period,fee from pilot_payments where order_id=$1 and status='paid' order by period",
        [orderId],
      )
    ).rows;
  expect(await payments()).toHaveLength(1);
  const outcome = async (payment: string) =>
    h.pool.query(
      "update pilot_campaigns set data=jsonb_set(data,'{local,payment}',to_jsonb($2::text)) where id=$1",
      [active, payment],
    );
  await outcome("unknown");
  await advance(months(instant, 1));
  await advance(months(instant, 1) + 1);
  const attempts = async () =>
    (
      await h.pool.query(
        "select id,status from pilot_payments where order_id=$1 and period=1",
        [orderId],
      )
    ).rows;
  const pending = await attempts();
  expect(pending).toEqual([{ id: expect.any(String), status: "unknown" }]);
  await outcome("succeeded");
  await advance(months(instant, 1) + 2);
  await advance(months(instant, 1) + 3);
  expect(await attempts()).toEqual([{ id: pending[0].id, status: "paid" }]);
  const charged = async (id: string) =>
    (
      await h.pool.query(
        "select subtotal from pilot_payments where order_id=$1 and period=1 and status='paid'",
        [id],
      )
    ).rows[0].subtotal;
  expect(await charged(orderId)).toBe(2000);
  expect(await charged(unrelated.id)).toBe(2100);
  expect(
    (await inbox("second@example.org", "statement")).includes(unrelated.id),
  ).toBe(true);
  await advance(months(instant, 2));
  expect(await payments()).toEqual([
    { period: 0, fee: 160 },
    { period: 1, fee: 0 },
    { period: 2, fee: 0 },
  ]);
  await advance(months(instant, 2) + 1);
  await post(buyerPath(), buyerCookie, "stop", {}, 0).expect(200);
  await advance(months(instant, 3));
  expect(await payments()).toHaveLength(3);
  expect(
    (await read(buyerPath(), buyerCookie)).page.details.join(" "),
  ).toContain("Renewal stopped");
});
import { casesDue, business, covered } from "./cases.js";
it("keeps statutory review open, skips holidays and merges mailbox reports across handoffs", async () => {
  expect(business(Date.UTC(2027, 0, 15, 16), 1)).toBe(
    Date.UTC(2027, 0, 19, 16),
  );
  expect(covered(instant, instant + DAY, instant + 8 * DAY)).toBe(true);
  expect(covered(instant, instant + DAY, instant + 8 * DAY + 1)).toBe(false);
  const p = (
    await h.pool.query(
      "select id from pilot_payments where order_id=$1 and period=1 and status='paid'",
      [orderId],
    )
  ).rows[0].id;
  const report = {
    issue: "Billing error",
    details: "Double billing",
    outcome: "Refund",
  };
  const r = await post(
    buyerPath(),
    buyerCookie,
    "report-" + p,
    report,
    0,
  ).expect(200);
  const key = "case-" + r.body.case;
  await submit("search", { lookup: orderId }, true);
  const received = months(instant, 3) - DAY;
  await submit(
    "mail-" + orderId,
    {
      channel: "Founder",
      received: new Date(received).toISOString(),
      type: "Issue",
      payment: p,
      ...report,
    },
    true,
  );
  await submit(
    key,
    {
      action: "Assign",
      message: "Support",
      by: new Date(months(instant, 3) + DAY).toISOString(),
    },
    true,
  );
  await submit("resend-" + orderId, {}, true);
  expect(
    (
      await h.pool.query(
        "select 1 from pilot_events where campaign_id=$1 and kind=$2",
        [active, "resend-" + orderId],
      )
    ).rowCount,
  ).toBe(1);
  await submit(key, { action: "Private note", message: "internal-only" }, true);
  const stranger = await createSignedInUser(h, "admin");
  const outside = await read(url("admin"), stranger.cookie);
  expect(JSON.stringify(outside)).not.toContain("internal-only");
  expect(outside.report).toBeUndefined();
  await post(
    url("admin"),
    stranger.cookie,
    key,
    { action: "Close", message: "Wrong account" },
    outside.revision,
  ).expect(422);
  expect(JSON.stringify(await read(buyerPath(), buyerCookie))).not.toContain(
    "internal-only",
  );
  expect(JSON.stringify(await screen())).not.toContain("internal-only");
  await submit(key, { action: "Immediate refund", message: "Duplicate" }, true);
  const d = (
    await h.pool.query("select data from pilot_cases where payment=$1", [p])
  ).rows;
  expect(d).toHaveLength(1);
  expect(d[0].data).toMatchObject({
    first: received,
    request: received,
    status: "Refund sent",
    owner: "Support",
  });
  expect(
    (await h.pool.query("select data from pilot_orders where id=$1", [orderId]))
      .rows[0].data.delivery,
  ).toBe("active");
  const latest = (
    await h.pool.query(
      "select p.* from pilot_payments p where order_id<>$1 and status='paid' order by period desc",
      [orderId],
    )
  ).rows[0];
  await submit("search", { lookup: latest.order_id }, true);
  const at = months(instant, 3);
  await submit(
    "mail-" + latest.order_id,
    {
      channel: "Proovd",
      received: new Date(at).toISOString(),
      type: "Issue",
      payment: latest.id,
      ...report,
      issue: "Missing access",
      outcome: "Fix",
    },
    true,
  );
  const caseKey =
    "case-" +
    (
      await h.pool.query("select id from pilot_cases where payment=$1", [
        latest.id,
      ])
    ).rows[0].id;
  await submit(
    caseKey,
    {
      action: "Apply stronger terms",
      promised: new Date(at).toISOString(),
      due: new Date(business(at, 3) + 1).toISOString(),
      message: "Cannot extend",
    },
    true,
    422,
  );
  await submit(
    "calendar",
    {
      timezone: "America/Los_Angeles",
      holidays: "2027-06-04",
      source: "Fictional local exception",
    },
    true,
  );
  await advance(business(at, 3) - 1);
  const refunds = async () =>
    h.pool.query("select * from pilot_refunds where payment=$1", [latest.id]);
  expect((await refunds()).rowCount).toBe(0);
  await advance(business(at, 3));
  await advance(business(at, 3) + 1);
  expect((await refunds()).rowCount).toBe(1);
  expect((await refunds()).rows[0].amount).toBe(latest.subtotal + latest.tax);
  const later = months(instant, 3) + 20 * DAY;
  const issue = await post(
    buyerPath(),
    buyerCookie,
    "report-" + p,
    { issue: "Major defect", details: "Delayed delivery", outcome: "Fix" },
    0,
  ).expect(200);
  const replacement = "case-" + issue.body.case;
  await submit(
    replacement,
    {
      action: "Apply stronger terms",
      promised: new Date(at).toISOString(),
      due: new Date(later).toISOString(),
      message: "Original longer return promise",
    },
    true,
    422,
  );
  await submit(
    replacement,
    {
      action: "Apply stronger terms",
      promised: new Date(at).toISOString(),
      due: new Date(business(at, 3) + DAY).toISOString(),
      message: "Reviewed later delivery and earlier remedy",
    },
    true,
  );
  await submit(
    replacement,
    { action: "Fixed", message: "Restored and checked" },
    true,
  );
  const resolved = (
    await h.pool.query("select data from pilot_cases where id=$1", [
      issue.body.case,
    ])
  ).rows[0].data;
  expect(resolved.status).toBe("Fixed");
  expect(resolved.calendar.timezone).toBe("America/Los_Angeles");
  expect(
    resolved.calendar.holidays.some(
      (h: { date: string }) => h.date === "2027-06-04",
    ),
  ).toBe(true);
});
import { settlementsDue, held, clears, type Balance } from "./commissions.js";
it("clears a single cent at 168 hours, isolates holds and distinguishes bank arrival", async () => {
  const t = instant + 100 * DAY;
  const a = randomUUID(),
    b = randomUUID();
  const data = { log: [], subtotal: 2, bonus: 0, status: "Pending" };
  for (const id of [a, b])
    await h.pool.query(
      "insert into pilot_commissions values($1,$2,'payee',$3,1,$4)",
      [
        id,
        active,
        t,
        id === a ? data : { ...data, reason: "Dispute", held: t },
      ],
    );
  const tick = (
    now: number,
    transfer?: "Failed" | "Sent" | "Available" | "Bank arrival",
  ) =>
    transaction(h.pool, async (db) => {
      const c = await campaign(db, active, true, true);
      if (transfer)
        c.data.destinations = {
          payee: {
            verified: t,
            destination: "acct_local",
            work: "NY",
            tax: "local_w9",
          },
        };
      c.data.transfer = transfer;
      await settlementsDue({
        db,
        c,
        now,
        services,
        ref: randomUUID(),
        actor: { id: "system", role: "worker" },
      });
    });
  const state = async (id: string): Promise<Balance> =>
    (await h.pool.query("select data from pilot_commissions where id=$1", [id]))
      .rows[0].data;
  await tick(t);
  await tick(clears(t) - 1);
  expect((await state(a)).status).toBe("Pending");
  await tick(clears(t));
  expect((await state(a)).status).toBe("Verification needed");
  await tick(clears(t) + 1, "Failed");
  expect((await state(a)).status).toBe("Failed");
  await Promise.all([1, 2].map(() => tick(clears(t) + 2, "Sent")));
  const sent = await state(a);
  expect(sent.available).toBeUndefined();
  expect(sent.log.filter((l) => l.includes("Sent"))).toHaveLength(1);
  await tick(t + 14 * DAY, "Available");
  expect((await state(a)).available).toBe(t + 14 * DAY);
  expect((await state(b)).review).toBe(t + 14 * DAY);
  await tick(t + 28 * DAY, "Bank arrival");
  expect((await state(a)).reference).toBe(sent.reference);
  expect((await state(b)).review).toBe(t + 28 * DAY);
  expect(
    held({ ...(await state(b)), continuing: "Open chargeback" }, t + 30 * DAY),
  ).toBe(true);
  await tick(t + 30 * DAY, "Sent");
  expect((await state(b)).sent).toBe(t + 30 * DAY);
});
it("does not infer missing sales and funds verified referrals without collection", async () => {
  const creator = await createSignedInUser(h, "affiliate");
  await h.pool.query(
    "insert into pilot_placements values($1,$2,$3,'VALID',$4,null)",
    [randomUUID(), active, creator.id, new Date(instant)],
  );
  const data = {
    reference: "outside-example",
    email: "outside@example.org",
    time: new Date(instant + 1).toISOString(),
    subtotal: "2000",
    code: "VALID",
    proof: "receipt evidence",
    verified: true,
  };
  await submit("bypass", { ...data, verified: false }, true, 422);
  await submit("bypass", { ...data, code: "INVALID" }, true, 422);
  await submit("bypass", data, true);
  await submit("bypass", data, true, 422);
  const bill = (await h.pool.query("select * from pilot_invoices")).rows[0];
  expect(bill.data).toMatchObject({ paid: 0, amount: 1160 });
  expect(bill.data.deadline - bill.data.issued).toBe(14 * DAY);
  expect(
    (
      await h.pool.query("select * from pilot_commissions where creator=$1", [
        creator.id,
      ])
    ).rows[0].amount,
  ).toBe(1000);
  await submit("bill-" + bill.id, { amount: 580, proof: "Review charge" });
  await submit(
    "bill-" + bill.id,
    { action: "Resolve", amount: 100, proof: "Partial correction" },
    true,
  );
  expect(
    (await h.pool.query("select * from pilot_invoices")).rows[0].data.amount,
  ).toBe(680);
  const resolved = (
    await h.pool.query("select data from pilot_invoices where id=$1", [bill.id])
  ).rows[0].data;
  expect(resolved).toMatchObject({
    waived: 480,
    deadline: bill.data.deadline,
    resolved: 100,
  });
  expect(resolved.resolvedBy).toBeGreaterThanOrEqual(resolved.issued + 7 * DAY);
  const payment = {
    action: "Record payment",
    amount: 100,
    proof: "reference-1",
  };
  await submit("bill-" + bill.id, payment, true);
  await submit("bill-" + bill.id, payment, true, 422);
  await h.pool.query(
    "update pilot_campaigns set data=jsonb_set(data,'{gifts}',$2::jsonb) where id=$1",
    [
      active,
      JSON.stringify([
        { creator: creator.id, points: 5, at: instant, end: instant + DAY },
      ]),
    ],
  );
  await submit(
    "bypass",
    { ...data, reference: "outside-bonus", email: "outside-bonus@example.org" },
    true,
  );
  expect(
    (
      await h.pool.query(
        "select i.data,c.amount from pilot_invoices i join pilot_commissions c using(id) where i.reference='outside-bonus'",
      )
    ).rows[0],
  ).toMatchObject({ data: { paid: 0, amount: 1260 }, amount: 1100 });
});
import { bonusAt, allowed } from "./rights.js";
it("authorizes only future increases and withdraws independent signed publicity", async () => {
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  const c = await current(),
    now = c.clock_at!.getTime();
  const key = "gift-" + partnerId;
  const gift = async (n: number, status = 200) => {
    const t = (await screen()).page.secondary.find(
      (item: { kind: string }) => item.kind === key,
    );
    const points =
      t.fields[0].choices.find((s: string) => s.startsWith(n + " ")) ??
      String(n);
    await submit(key, { points, confirm: true }, false, status);
  };
  await gift(2, 422);
  await gift(5);
  expect(bonusAt(await current(), partner.id, now - 1)).toBe(0);
  expect(bonusAt(await current(), partner.id, now)).toBe(5);
  await gift(3, 422);
  await gift(7);
  expect(bonusAt(await current(), partner.id, now)).toBe(7);
  expect(bonusAt(await current(), partner.id, months(instant, 6))).toBe(0);
  const form = {
    start: new Date(now).toISOString(),
    end: new Date(now + DAY).toISOString(),
    name: "Ari",
    scope: "US site only, no fee",
    authority: "Owner",
    use2: "Ari Example, Bird",
  };
  await act("publicity", form, 422);
  await act("publicity", { ...form, signed: true });
  const permission = async () => (await current()).data.permissions![0];
  expect(allowed(await permission(), now)).toBe(false);
  const item = "permission-" + (await permission()).id;
  await submit(item, { proof: "Approved identity reference" }, true);
  expect(allowed(await permission(), now)).toBe(true);
  await act(item);
  expect(allowed(await permission(), now)).toBe(false);
  expect(bonusAt(await current(), partner.id, now)).toBe(7);
  await submit("publicity", { ...form, signed: true }, false, 422);
  const shared = {
    ...form,
    use2: "",
    use5: "Agreed excerpt · exact text",
    signed: true,
  };
  await act("publicity", shared);
  await submit("publicity", { ...shared, name: "Owner" });
  const approvals = async () => (await current()).data.permissions!;
  const [, a, b] = await approvals();
  const proof = { proof: "Written approvals checked", everyone: true };
  await submit(
    "permission-" + a.id,
    { ...proof, related: (await permission()).id },
    true,
    422,
  );
  await submit("permission-" + a.id, { ...proof, related: b.id }, true);
  const checkUse = async () => {
    const all = await approvals();
    return allowed(all[1], now, all);
  };
  expect(await checkUse()).toBe(false);
  await submit("permission-" + b.id, { ...proof, related: a.id }, true);
  expect(await checkUse()).toBe(true);
  await submit("permission-" + b.id, {});
  expect(await checkUse()).toBe(false);
  expect(bonusAt(await current(), partner.id, now)).toBe(7);
});
import { availability } from "./kernel.js";
import { acknowledgement } from "./exit.js";
it("requires explicit withdrawal, preserves support and distinguishes a report from exit", async () => {
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  await act("privateReport", { reason: "Private help" });
  expect((await current()).data.partners![0].left).toBeUndefined();
  await submit("withdraw", { reason: "Finished" }, false, 422);
  await submit("withdraw", { reason: "Finished", acknowledge: true });
  const c = await current();
  expect(c.data.withdrawal?.wording).toBe(acknowledgement);
  expect(c.data.listingRefund).toBeUndefined();
  expect(qualifying(c, c.clock_at!.getTime())).toBe(false);
  expect(availability(c, instant + DAY).exclusive).toBe(true);
  expect(availability(c, instant + 16 * DAY).exclusive).toBe(false);
  expect(availability(c, instant + 16 * DAY).referral).toBe(true);
  const code = {
    id: "past",
    code: "OK",
    creator: "a",
    address: "c@example.org",
    authorized: instant,
    click: instant + DAY,
  };
  c.data.promotionStop = instant + 2 * DAY;
  expect(credit(c, instant + 16 * DAY, "OK", [code], "example")?.method).toBe(
    "click",
  );
  expect(
    credit(c, instant + 35 * DAY, "OK", [code], "example"),
  ).toBeUndefined();
  await act("leave", { posts: "Keep active" });
  await submit(
    "protect",
    { action: "Disconnect seller", reason: "No replacement" },
    true,
    422,
  );
  await submit(
    "protect",
    {
      action: "Disconnect seller",
      reason: "Route and obligations documented",
      reconciled: true,
      route: "Reviewed alternate checkout and support",
    },
    true,
  );
  expect(availability(await current(), instant + DAY).canSell).toBe(false);
  expect(availability(await current(), instant + DAY).exclusive).toBe(true);
  expect((await current()).data.handoff?.orders).toBeGreaterThan(0);
  expect((await read(buyerPath(), buyerCookie)).page.kind).toBe("receipt");
});
it("recomputes export privacy on the original URL and protects counter-notice deadlines", async () => {
  const report = (await screen()).report;
  const staffReport = (await screen(true)).report;
  expect(report.totals).toEqual(staffReport.totals);
  expect(report.rows).toHaveLength(2);
  const saved = await transaction(h.pool, (db) => campaign(db, active, true));
  const csvURL = url() + "/customers.csv";
  const download = (cookie: string) =>
    request(h.app).get(csvURL).set("Cookie", cookie);
  await download(other.cookie).expect(404);
  const reviewer = await createSignedInUser(h, "admin");
  await request(h.app)
    .get(url("admin") + "/record/" + saved.data.agreement!.final)
    .set("Cookie", reviewer.cookie)
    .expect(404);
  try {
    for (const [stage, at, end, show] of [
      ["replacement", 17, 14, false],
      ["live", 18, 24, false],
      ["live", 24, 26, false],
      ["referrals", 26, 26, true],
    ] as const) {
      await h.pool.query(
        "update pilot_campaigns set stage=$2,clock_at=$3,data=$4 where id=$1",
        [
          active,
          stage,
          new Date(instant + at * DAY),
          {
            ...saved.data,
            until: instant + end * DAY,
            removedAt: instant + 10 * DAY,
            restarted: stage !== "replacement",
          },
        ],
      );
      const result = (await screen()).report;
      expect(result.rows).toHaveLength(2);
      expect(result.rows.some((r: { email?: string }) => !!r.email)).toBe(show);
      const file = (await download(founderCookie).expect(200)).text;
      expect(file.includes("second@example.org")).toBe(show);
      expect(file.trim().split("\n")).toHaveLength(3);
    }
  } finally {
    await h.pool.query(
      "update pilot_campaigns set stage=$2,clock_at=$3,data=$4 where id=$1",
      [active, saved.stage, saved.clock_at, saved.data],
    );
  }
  expect(
    (
      await request(h.app)
        .get(url() + "/customers.csv")
        .set("Cookie", founderCookie)
        .expect(200)
    ).text,
  ).toContain("second@example.org");
  expect((await creatorPage()).report.rows).toBeUndefined();
  for (const type of ["Privacy", "Legal notice", "Copyright"]) {
    await submit(
      "ops",
      {
        type,
        reference: "restricted-" + type,
        ...(type === "Copyright"
          ? { signedNotice: true, location: "Restricted location evidence" }
          : {}),
        owner: "Review",
        verified: true,
      },
      true,
    );
    const action = (await screen(true)).page.secondary.find(
      (t: { title: string }) => t.title.startsWith(type + " · "),
    ).kind;
    const record = (a: string, status = 200) =>
      submit(action, { action: a, proof: "Evidence reference" }, true, status);
    if (type === "Copyright") {
      await record("Counter-notice", 422);
      await record("Removal and provider notice");
      await record("Counter-notice", 422);
      await submit(
        action,
        {
          action: "Counter-notice",
          proof: "Verified signature and all declarations",
          counter: true,
        },
        true,
      );
      await record("Restore", 422);
      await record("Court exception");
      await record("Restore", 422);
    } else if (type === "Legal notice") {
      await record("Delivery failed");
      await record("Retry");
      await record("Resolve", 422);
      await record("Delivery evidenced");
    }
    await record("Resolve");
  }
  expect(JSON.stringify(await screen())).not.toContain("restricted-Copyright");
});
it("keeps bank findings separate, limits corrections to the affected sale and restores overturns", async () => {
  const payment = (
    await h.pool.query(
      "select id from pilot_payments where order_id=$1 and period=0 and status='paid'",
      [orderId],
    )
  ).rows[0].id;
  const input = {
    payment,
    kind: "Bank dispute",
    amount: "1000",
    reference: "local-review",
    evidence: "restricted-dispute",
  };
  const credits = async () => (await screen()).report.totals.Credits;
  const before = await credits();
  await submit("investigate", input, false, 422);
  await submit("investigate", { ...input, payment: randomUUID() }, true, 404);
  await submit("investigate", input, true);
  await submit("investigate", input, true, 409);
  expect(await credits()).toBe(before);
  const key = (await screen(true)).page.secondary.find((t: { kind: string }) =>
    t.kind.startsWith("finding-"),
  ).kind;
  expect(JSON.stringify(await screen())).not.toContain("restricted-dispute");
  const resolve = { checked: true, evidence: "validated", result: "Confirm" };
  await submit(key, { ...resolve, checked: false }, true, 422);
  await submit(key, resolve, true);
  expect(await credits()).toBe(before + 80);
  await submit(key, { evidence: "seller objection" });
  expect(await credits()).toBe(before + 80);
  await submit(key, { ...resolve, result: "Overturn" }, true);
  expect(await credits()).toBe(before);
  await submit(key, resolve, true, 422);
});
it("uses the first mailbox cancellation, corrects the later renewal and sends confirmation without rebilling", async () => {
  const first = months(instant, 2) - 1;
  await submit("search", { lookup: orderId }, true);
  await submit("resend-" + orderId, {}, true);
  for (const [channel, received] of [
    ["Proovd", first + 2],
    ["Founder", first],
    ["Proovd", first + 3],
  ] as const)
    await submit(
      "mail-" + orderId,
      { channel, received: new Date(received).toISOString(), type: "Stop" },
      true,
    );
  const data = (
    await h.pool.query("select data from pilot_orders where id=$1", [orderId])
  ).rows[0].data;
  expect(data.cancelAt).toBe(first);
  expect(data.paidUntil).toBe(months(instant, 2));
  expect(data.next).toBeUndefined();
  expect(data.retainThrough).toBe(months(instant, 36));
  const refunds = (
    await h.pool.query(
      "select r.* from pilot_refunds r join pilot_payments p on r.payment=p.id where p.order_id=$1 and p.period=2",
      [orderId],
    )
  ).rows;
  expect(refunds).toHaveLength(1);
  expect(refunds[0].amount).toBe(2000);
  expect(await inbox("customer@example.org", "cancellation")).toContain(
    new Date(months(instant, 2)).toISOString(),
  );
});
it("separates different issues, replays a report and keeps the case identifier server-owned", async () => {
  const payment = (
    await h.pool.query(
      "select id from pilot_payments where order_id=$1 and period=0 and status='paid'",
      [orderId],
    )
  ).rows[0].id;
  const report = (issue: string, requestId: string) =>
    request(h.app)
      .post(buyerPath())
      .set("Cookie", buyerCookie)
      .send({
        kind: "report-" + payment,
        values: { issue, details: "Question", outcome: "Help" },
        requestId,
        revision: 0,
      })
      .expect(200);
  const id = randomUUID();
  const first = await report("Other", id);
  expect(first.body.case).not.toBe(id);
  expect((await report("Other", id)).body).toEqual(first.body);
  const next = await report("Billing error", first.body.case);
  expect(next.body.case).not.toBe(first.body.case);
  const list = (
    await h.pool.query("select data from pilot_cases where payment=$1", [
      payment,
    ])
  ).rows;
  expect(list).toHaveLength(2);
  for (const item of list) expect(item.data.history).toHaveLength(1);
});
it("exercises restricted notice, defense, service interruption and protected deadlines", async () => {
  const current = () => transaction(h.pool, (db) => campaign(db, active, true));
  const original = await current();
  for (const [type, actions] of [
    [
      "Third-party claim",
      [
        "Notify defense",
        "Record counsel",
        "Check responsibility",
        "Record objection",
        "Record written consent",
      ],
    ],
    [
      "Service interruption",
      ["Explain impact", "Record alternative", "Resume service"],
    ],
    ["Remediable breach", ["Delivery failed", "Retry", "Delivery evidenced"]],
    ["Material amendment", ["Delivery evidenced"]],
  ] as const) {
    await submit(
      "ops",
      {
        type,
        reference: "restricted-sensitive",
        owner: "Legal",
        verified: true,
      },
      true,
    );
    const key = "ops-" + (await current()).data.operations!.at(-1)!.id;
    const act = (action: string, status = 200) =>
      submit(key, { action, proof: "restricted review record" }, true, status);
    await act("Apply automatic offset", 422);
    for (const action of actions) await act(action);
    const record = (await current()).data.operations!.at(-1)!;
    expect(record.log).toHaveLength(actions.length);
    if (type === "Remediable breach")
      expect(record.cure).toBe(business(record.delivered!, 10));
    if (type === "Material amendment") {
      expect(record.deadline).toBe(record.delivered! + 30 * DAY);
      await act("Resolve", 422);
      await advance(record.deadline);
    }
    await act("Resolve");
    expect(JSON.stringify(await screen())).not.toContain(
      "restricted-sensitive",
    );
  }
  const after = await current();
  expect(after.data.until).toBe(original.data.until);
  expect(after.data.firstAt).toBe(original.data.firstAt);
  expect(after.data.agreement).toEqual(original.data.agreement);
});
import { pilotRouter } from "./routes.js";
import { exitAction, exitDue } from "./exit.js";
it("preserves referral records at notice expiry and checks each exceptional ending", async () => {
  await transaction(h.pool, async (db) => {
    const base = await campaign(db, active, true);
    for (const action of [
      "No-fault notice",
      "Legal termination",
      "Valid breach termination",
      "Product shutdown",
    ]) {
      const c = structuredClone(base);
      c.id = randomUUID();
      c.stage = "live";
      c.data = { firstAt: instant, until: instant + 16 * DAY };
      const ctx: Context = {
        db,
        c,
        services: { ...services, notify: async () => {} },
        ref: randomUUID(),
        actor: { role: "admin", id: staff.id },
        now: instant,
      };
      await exitAction(ctx, "protect", { action, reason: "Reviewed evidence" });
      if (action === "No-fault notice") {
        await exitDue({ ...ctx, now: instant + 14 * DAY - 1 });
        expect(c.data.closed).toBeUndefined();
        await exitDue({ ...ctx, now: instant + 14 * DAY });
        expect(c.data.closed).toBe(instant + 14 * DAY);
        expect(availability(c, instant + 15 * DAY).referral).toBe(true);
      } else {
        expect(c.stage).toBe("closed");
        expect(availability(c, instant + 1).exclusive).toBe(false);
      }
    }
  });
});
import { close as closeCampaign } from "./launch.js";
it("rejects simulated routes before initializing a production or live gateway", () => {
  for (const [nodeEnv, stripeMode, gateway] of [
    ["production", "test", "test"],
    ["development", "live", "test"],
    ["test", "test", "live"],
  ]) {
    expect(() =>
      pilotRouter(
        h.db,
        h.auth,
        {
          pilotSimulation: true,
          nodeEnv,
          liveModeEnvironment: { stripeMode },
          stripeGateway: { mode: gateway },
        } as Parameters<typeof pilotRouter>[2],
        undefined as never,
      ),
    ).toThrow("Pilot simulator disabled");
  }
});
it("keeps the two May windows independent and returns a taxed listing on every prelaunch exit", async () => {
  const paidAt = Date.UTC(2027, 4, 1, 12),
    readyAt = Date.UTC(2027, 4, 3, 12);
  await transaction(h.pool, async (db) => {
    const sample = await campaign(db, active, true);
    for (const trigger of [
      "ready",
      "post",
      "replacement",
      "withdrawal",
      "other",
    ]) {
      const c = structuredClone(sample);
      c.stage =
        trigger === "ready"
          ? "paid"
          : trigger === "replacement"
            ? "replacement"
            : "ready";
      c.data = {
        paidAt,
        readyAt: trigger === "ready" ? undefined : readyAt,
        receipt: { id: randomUUID(), amount: 2706, at: paidAt },
        ...(trigger === "replacement"
          ? { firstAt: readyAt, removedAt: readyAt + DAY }
          : {}),
      };
      const deadline = availability(c, readyAt).deadline!;
      expect(deadline).toBe(
        Date.UTC(
          2027,
          4,
          trigger === "ready" ? 8 : trigger === "replacement" ? 11 : 10,
          12,
        ),
      );
      const ctx: Context = {
        db,
        c,
        actor: { id: staff.id, role: "admin" },
        services,
        ref: randomUUID(),
        now: readyAt + 1,
      };
      if (trigger === "withdrawal") {
        await exitAction(ctx, "withdraw", {
          reason: "Owner request",
          acknowledge: true,
          verified: true,
          received: new Date(readyAt).toISOString(),
        });
        expect(c.data.withdrawal?.channel).toBe("email");
      } else if (trigger === "other")
        await closeCampaign(ctx, "Product unavailable");
      else {
        for (const n of [-1, 0, 1]) {
          ctx.now = deadline + n;
          await launchDue(ctx);
          expect(!!c.data.listingRefund).toBe(n > 0);
        }
      }
      const receipt = c.data.listingRefund!;
      expect(receipt.amount).toBe(2706);
      expect(receipt.at).toBeLessThanOrEqual(receipt.due);
      await launchDue(ctx);
      expect(c.data.listingRefund).toEqual(receipt);
      expect(qualifying(c, ctx.now)).toBe(false);
    }
  });
});

it("preserves an existing overseas buyer's price, access to support and right to cancel", async () => {
  // A separately imported fixture. The earlier reservations schema only
  // permitted US billing. Never relax that constraint or alter the paid row.
  await transaction(h.pool, async (db) => {
    const c = await campaign(db, active, true, true);
    const old = randomUUID(),
      browser = randomUUID(),
      now = months(instant, 1);
    const data = (
      await db.query("select data from pilot_orders where id=$1", [orderId])
    ).rows[0].data;
    const original = "Synthetic prior agreement for the overseas subscription.";
    const earlierPolicy = randomUUID();
    await db.query(
      `insert into pilot_snapshots(id,campaign_id,kind,digest,body,actor,recorded_at)
      select $2,campaign_id,'policies',$3,body || $4::jsonb,actor,recorded_at from pilot_snapshots
      where id=(select policy_id from pilot_orders where id=$1)`,
      [
        orderId,
        earlierPolicy,
        digest(original),
        JSON.stringify({ termsText: original, terms: digest(original) }),
      ],
    );
    const historic = {
      plan: { ...data.plan, first: 1500, regular: 1500 },
      consent: instant,
      contact: data.contact,
      next: now,
      paidUntil: now,
      recurring: "Agreed monthly price $15",
      state: "GB",
      tax: 0,
      renewalTax: 0,
      terms: digest(original),
      policy: data.policy,
      offer: data.offer,
      period: 0,
    };
    await db.query(
      `insert into pilot_orders(id,campaign_id,product_id,browser_key,buyer_key,
      offer_id,policy_id,state,data,created_at,paid_at)
      select $2,campaign_id,product_id,$3,buyer_key,offer_id,$5,'paid',$4,created_at,paid_at
      from pilot_orders where id=$1`,
      [orderId, old, browser, historic, earlierPolicy],
    );
    // The seller was connected at the renewal date in this scenario.
    delete c.data.disconnected;
    delete c.data.shutdown;
    c.data.local = { payment: "succeeded" };
    const ctx: Context = {
      c,
      db,
      services,
      now,
      actor: { role: "buyer", id: browser },
      ref: randomUUID(),
    };
    const worker: Context = {
      ...ctx,
      actor: { role: "worker", id: "billing" },
    };
    await billingDue(worker);
    await billingDue(worker);
    const payments = (
      await db.query("select * from pilot_payments where order_id=$1", [old])
    ).rows;
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      period: 1,
      subtotal: 1500,
      fee: 0,
      commission: 0,
      status: "paid",
    });
    const o = (await currentOrder(ctx, old))!;
    expect(o.data).toMatchObject({
      state: "GB",
      terms: digest(original),
      recurring: historic.recurring,
    });
    expect(await purchasedTerms(ctx, old)).toBe(original);
    await expect(
      currentOrder({ ...ctx, actor: { role: "buyer", id: randomUUID() } }, old),
    ).rejects.toMatchObject({ status: 404 });
    const page = await receipt(ctx, o);
    await supportReceipt(ctx, o, page);
    const report = "report-" + payments[0].id;
    expect(page.secondary?.some((t) => t.kind === report)).toBe(true);
    const help = await buyerCase(ctx, o, report, {
      issue: "Billing error",
      details: "Please review",
      outcome: "Refund",
    });
    expect(help.case).toBeTruthy();
    await stop({ ...ctx, ref: randomUUID(), now: now + 1 }, o);
    expect((await currentOrder(ctx, old))!.data.next).toBeUndefined();
    expect((await currentOrder(ctx, old))!.data.paidUntil).toBe(
      months(instant, 2),
    );
  });
});
it("reissues an expired invitation to its original recipient once and resumes the saved draft", async () => {
  const address = randomUUID() + "@example.org";
  const result = await post(
    "/api/admin/pilot/invite",
    staff.cookie,
    "invite",
    {
      name: "River",
      email: address,
      product: "Lantern",
      site: "example.org",
      problem: "Problem",
      solution: "Solution",
      profiles: "",
      source: "",
      asOf: "",
      headcount: "",
    },
    0,
  ).expect(200);
  const path = "/api/admin/pilot/" + result.body.go.split("/").pop();
  const prior = "/api" + (await inbox(address, "invitation"));
  await post(prior, "", "accept", {}, 0).expect(200);
  await post(prior, "", "problem", { answer: "An existing answer" }, 1).expect(
    200,
  );
  await h.pool.query(
    `update secure_tokens set expires_at=now()-interval '1 minute'
   where scope='founder_draft' and campaign_draft_id in
   (select d.id from campaign_drafts d join founder_prospects p on p.id=d.prospect_id where p.email=$1)`,
    [address],
  );
  await request(h.app).get(prior).expect(401);
  await post(path, other.cookie, "resendInvitation", {}, 2).expect(403);
  await post(
    path,
    staff.cookie,
    "resendInvitation",
    { email: other.email },
    2,
  ).expect(422);
  const cmd = {
    revision: 2,
    requestId: randomUUID(),
    kind: "resendInvitation",
    values: {},
  };
  const retry = () =>
    request(h.app).post(path).set("cookie", staff.cookie).send(cmd).expect(200);
  await Promise.all([retry(), retry()]);
  const fresh = "/api" + (await inbox(address, "invitation"));
  expect(fresh !== prior).toBe(true);
  expect((await read(fresh)).page.kind).toBe("solution");
  await request(h.app).get(prior).expect(401);
  await post(path, staff.cookie, "resendInvitation", {}, 3).expect(200);
  await request(h.app).get(fresh).expect(401);
  const restored = "/api" + (await inbox(address, "invitation"));
  await post(restored, "", "solution", { answer: "Export" }, 4).expect(200);
  await post(
    restored,
    "",
    "website",
    { main: "example.org", others: "", authorized: true },
    5,
  ).expect(200);
  const reach = (await read(restored)).page;
  expect(reach.kind).toBe("reach");
  expect(reach.title).not.toMatch(/followers|\d+ combined/);
  expect(reach.audience.followers).toBeUndefined();
  expect(
    (
      await h.pool.query(
        "select id from pilot_outbox where recipient=$1 and kind='invitation'",
        [address],
      )
    ).rowCount,
  ).toBe(3);
});
import { launchCampaign, sweepScheduledLaunches } from "../launch/launch.js";
import { sweepAutoLaunches } from "../launch/auto-launch.js";
import { sweepCampaignCloses, runCloseBatch } from "../close/close-batch.js";
import { createMemoryStripeGateway } from "../payments/stripe-client.js";
import { sweepPrechargeReminders } from "../reservations/reminder.js";
it("only launches eligible legacy rows and ignores retired direct jobs and timed batches", async () => {
  const db = h.db,
    audit = createAuditWriter(h.db),
    gateway = createMemoryStripeGateway({});
  const now = new Date();
  const { rows } = await h.pool
    .query(`insert into campaigns(status,type,type_locked_at,rules_version,campaign_live_at,campaign_close_at) values
 ('creator_prep','pre_build',now(),'legacy',now()-interval '1 hour',null),
 ('creator_prep','pre_build',now(),'superseded',now()-interval '1 hour',null),
 ('live','pre_build',now(),'review',now()-interval '15 days',now()-interval '1 hour'),
 ('live','pre_build',now(),'superseded',now()-interval '1 day',now()+interval '1 hour')
 returning id`);
  const [good, retired, review, soon] = rows;
  await h.pool.query(
    "insert into reservations(campaign_id,backer_identity_id,status) values($1,gen_random_uuid(),'reserved_active')",
    [soon.id],
  );
  expect(
    (
      await launchCampaign(
        db,
        { audit },
        { campaignId: retired.id, actor: "system:test" },
      )
    ).status,
  ).toBe("not_found");
  expect(
    (await sweepScheduledLaunches(db, { audit }, now)).result.launched,
  ).toEqual([good.id]);
  expect(
    (await sweepScheduledLaunches(db, { audit }, now)).launches,
  ).toHaveLength(0);
  expect(
    (await sweepAutoLaunches(db, { audit, mode: "test" }, now)).scheduled,
  ).toHaveLength(0);
  expect(
    (await sweepCampaignCloses({ db, gateway, audit }, now)).batches,
  ).toHaveLength(0);
  expect(
    (
      await runCloseBatch(
        { db, gateway, audit },
        { campaignId: review.id, actor: "system:test" },
      )
    ).status,
  ).toBe("not_found");
  expect((await sweepThresholdCrossings(db, { audit })).evaluated).toBe(2);
  expect(
    await sweepPrechargeReminders(
      {
        db,
        notifier: h.notifier,
        tokenService: h.tokens,
        fromAddress: "fixture@example.org",
        appBaseUrl: "http://localhost",
      },
      { now },
    ),
  ).toMatchObject({ claimed: 0, sent: 0 });
  expect(
    (
      await h.pool.query(
        "select 1 from campaign_close_batches where campaign_id=$1",
        [review.id],
      )
    ).rowCount,
  ).toBe(0);
});

it("ends a review at the expiry instant, revokes the private invitation and requests a new check only once", async () => {
  const { simulate } = await import("./worker.js");
  const campaign = await transaction(h.pool, (db) =>
    createCampaign(db, owner.id, "Review fixture", true),
  );
  const start = Date.UTC(2027, 1, 1),
    expiry = start + 3600000;
  await h.pool.query(
    "update pilot_campaigns set data=$2,clock_at=$3 where id=$1",
    [
      campaign,
      {
        reviewer: staff.id,
        problem: "p",
        solution: "s",
        positioning: "z",
        site: { main: "https://example.org/", others: [] },
        reach: true,
        assets: {},
      },
      new Date(start),
    ],
  );
  const founder = "/api/founder/pilot/" + campaign,
    admin = "/api/admin/pilot/" + campaign;
  await post(
    founder,
    owner.cookie,
    "check",
    {
      method: "Temporary account",
      link: "https://example.org/expire-me",
      steps: "Export a sample",
      expires: "2027-02-01T01:00",
      cost: "None",
      limits: "Two files",
      safe: true,
      contact: "support@example.org",
    },
    0,
  ).expect(200);
  await simulate(h.pool, services, campaign, expiry - 1);
  expect(JSON.stringify(await read(admin, staff.cookie))).toContain(
    "expire-me",
  );
  await simulate(h.pool, services, campaign, expiry);
  await simulate(h.pool, services, campaign, expiry + 1);
  expect(JSON.stringify(await read(admin, staff.cookie))).not.toContain(
    "expire-me",
  );
  expect((await read(founder, owner.cookie)).page.kind).toBe("check");
  expect(
    (
      await h.pool.query(
        "select secret,closed_at from pilot_reviews where campaign_id=$1",
        [campaign],
      )
    ).rows,
  ).toEqual([{ secret: null, closed_at: new Date(expiry) }]);
  expect(
    (
      await h.pool.query(
        "select id from pilot_outbox where recipient=$1 and kind='review expired'",
        [owner.id],
      )
    ).rowCount,
  ).toBe(1);
});

it("records a thirty-day notice, a separate decline or acceptance, and a formatting-only correction without changing previous agreements", async () => {
  const start = Date.UTC(2027, 0, 3);
  for (const option of ["Accept", "Decline", "Formatting only"]) {
    const previous =
      option === "Formatting only"
        ? terms + "  "
        : "Fictional prior version for local verification";
    const founder = owner.id;
    const id = await transaction(h.pool, (db) =>
      createCampaign(db, founder, "Terms rehearsal", true),
    );
    const old = randomUUID();
    const confirmed = {
      id: old,
      digest: digest(previous),
      terms: digest(previous),
      policy: {
        url: "https://example.org/",
        text: "Old promise",
        arrangement: "No published refund policy",
      },
      at: start - 1,
      actor: founder,
    };
    await h.pool.query(
      "insert into pilot_snapshots(id,campaign_id,kind,digest,body,actor,recorded_at) values($1,$2,'policies',$3,$4,$5,$6)",
      [
        old,
        id,
        confirmed.digest,
        { ...confirmed, termsText: previous },
        founder,
        new Date(start - 1),
      ],
    );
    await h.pool.query(
      "update pilot_campaigns set data=$2,clock_at=$3 where id=$1",
      [id, { confirmed, reviewer: staff.id }, new Date(start)],
    );
    const adm = "/api/admin/pilot/" + id,
      path = "/api/founder/pilot/" + id;
    const payload = {
      summary: "Check the full updated agreement",
      classification: option === "Formatting only" ? option : "Material change",
    };
    if (option === "Accept")
      await post(
        adm,
        staff.cookie,
        "notifyTerms-" + old,
        { ...payload, classification: "Formatting only" },
        0,
      ).expect(422);
    await post(adm, staff.cookie, "notifyTerms-" + old, payload, 0).expect(200);
    const row = (
      await h.pool.query(
        "select id,body from pilot_snapshots where campaign_id=$1 and kind='Terms notice'",
        [id],
      )
    ).rows[0];
    expect(row.body.termsText === terms).toBe(true);
    expect(row.body.effective).toBe(
      start + (option === "Formatting only" ? 0 : 30 * 86400000),
    );
    const task = (await read(path, owner.cookie)).page.secondary.find(
      (v: { kind: string }) => v.kind === "answerTerms-" + row.id,
    );
    const save = task.links[1].url;
    await request(h.app).get(save).set("cookie", other.cookie).expect(404);
    expect(
      (
        await request(h.app).get(save).set("cookie", owner.cookie).expect(200)
      ).text.endsWith(terms),
    ).toBe(true);
    if (option === "Formatting only") {
      expect(task.button).toBeUndefined();
      await post(
        path,
        owner.cookie,
        task.kind,
        { choice: "Accept", authority: true },
        1,
      ).expect(422);
    } else {
      await post(path, owner.cookie, task.kind, { choice: "Accept" }, 1).expect(
        422,
      );
      await post(
        path,
        owner.cookie,
        task.kind,
        option === "Accept"
          ? { choice: option, authority: true }
          : { choice: option },
        1,
      ).expect(200);
      const decision = (
        await h.pool.query(
          "select body from pilot_snapshots where campaign_id=$1 and kind='Terms choice'",
          [id],
        )
      ).rows[0].body;
      expect(decision.appliesFrom).toBe(
        option === "Accept" ? start + 30 * 86400000 : null,
      );
      await post(
        path,
        owner.cookie,
        task.kind,
        { choice: "Accept", authority: true },
        2,
      ).expect(422);
    }
    expect(
      (
        await h.pool.query(
          "select data->'confirmed' as prior from pilot_campaigns where id=$1",
          [id],
        )
      ).rows[0].prior,
    ).toEqual(confirmed);
  }
});

it("keeps California contacts on hold through failed delivery, retry and annual rollover", async () => {
  const { simulate } = await import("./worker.js");
  const id = await transaction(h.pool, (db) =>
    createCampaign(db, owner.id, "Notice rehearsal", true),
  );
  const path = "/api/admin/pilot/" + id;
  const deadline = Date.UTC(2027, 5, 30, 23, 59, 59, 999);
  await h.pool.query("update pilot_campaigns set clock_at=$2 where id=$1", [
    id,
    new Date(deadline - 1000),
  ]);
  const send = async (
    k: string,
    values: Record<string, unknown>,
    status = 200,
  ) =>
    post(
      path,
      staff.cookie,
      k,
      values,
      (await read(path, staff.cookie)).revision,
    ).expect(status);
  for (const type of ["California signup notice", "California annual notice"]) {
    await send("ops", {
      type,
      owner: staff.id,
      reference: "sample-provider",
      verified: true,
    });
    const task = (await read(path, staff.cookie)).page.secondary.find(
      (p: { title: string }) => p.title.startsWith(type),
    );
    expect(task.details.join(" ")).toContain("Publication blocked");
    expect(task.details.join(" ")).toContain("952-5210");
    if (type.includes("annual"))
      expect(task.details.join(" ")).toContain("2027-06-30");
    for (const action of [
      "Delivery failed",
      "Retry",
      "Delivery evidenced",
      "Resolve",
    ])
      await send(
        task.kind,
        { action, proof: "local simulation" },
        ["Resolve", "Delivery evidenced"].includes(action) ? 422 : 200,
      );
  }
  await simulate(h.pool, services, id, deadline);
  await simulate(h.pool, services, id, deadline + 1);
  await simulate(h.pool, services, id, deadline + 2);
  const tasks = (await read(path, staff.cookie)).page.secondary.filter(
    (p: { title: string }) => p.title.startsWith("California annual"),
  );
  expect(tasks).toHaveLength(2);
  expect(tasks[1].details.join(" ")).toContain("2028-06-30");
});

it("binds hosted account returns to their owner and mode, consumes state once and rechecks signed account events", async () => {
  const { requestHosted, finishHosted, sellerEvent } =
    await import("./seller.js");
  const { createMemoryStripeGateway } =
    await import("../payments/stripe-client.js");
  const { mutate } = await import("./kernel.js");
  const gateway = createMemoryStripeGateway({ mode: "test" });
  const service = servicesFor(false);
  const values = {
    route: "Create a Stripe account",
    entity: "Individual",
    location: "US NY",
    classification: "Software",
    registrations: "NY",
    exemptions: "None",
    taxOwner: "Founder",
    eligible: true,
    authority: true,
    provider: true,
  };
  for (const route of [values.route, "Connect my Stripe account"]) {
    const id = await transaction(h.pool, (db) =>
      createCampaign(db, owner.id, "Offline hosted fixture", false),
    );
    await h.pool.query("update pilot_campaigns set data=$2 where id=$1", [
      id,
      { allowance: { scope: "Test" }, confirmed: {} },
    ]);
    const ownerAction = (
      actor: string,
      kind: string,
      fn: Parameters<typeof mutate>[6],
    ) =>
      mutate(
        h.pool,
        service,
        id,
        { role: "founder", id: actor },
        { kind, requestId: randomUUID() },
        "founder",
        fn,
      );
    let link = "";
    await ownerAction(owner.id, "connect", async (ctx) => {
      link = (await requestHosted(
        ctx,
        gateway,
        "ca_fixture",
        "https://example.org",
        { ...values, route },
      ))!;
    });
    const creation = route === values.route;
    const raw = new URL(
      creation ? gateway.links.at(-1)!.returnUrl : link,
    ).searchParams.get("state")!;
    expect(raw.length).toBe(64);
    const finish = (user: string, state: string) =>
      ownerAction(user, "hostedReturn", async (ctx) => {
        await finishHosted(
          ctx,
          gateway,
          state,
          creation ? undefined : "synthetic",
        );
      });
    await expect(finish(other.id, raw)).rejects.toThrow("Campaign unavailable");
    await expect(finish(owner.id, "0".repeat(64))).rejects.toThrow(
      "Expired return",
    );
    const returns = await Promise.allSettled([
      finish(owner.id, raw),
      finish(owner.id, raw),
    ]);
    expect(returns.filter((v) => v.status === "fulfilled")).toHaveLength(1);
    const row = (
      await h.pool.query("select * from pilot_accounts where campaign_id=$1", [
        id,
      ])
    ).rows[0];
    expect(
      row.state_digest === null && row.mode === "test" && !row.facts.ready,
    ).toBe(true);
    const account = row.account_ref;
    const status = async () =>
      (
        await h.pool.query(
          "select data,revision from pilot_campaigns where id=$1",
          [id],
        )
      ).rows[0];
    gateway.setAccount(account, simulatedSeller(account));
    const event = randomUUID();
    await Promise.all([
      sellerEvent(h.pool, gateway, account, event, false),
      sellerEvent(h.pool, gateway, account, event, false),
    ]);
    expect((await status()).revision).toBe(3);
    expect((await status()).data.sellerCheck.ready).toBe(true);
    gateway.setAccount(account, simulatedSeller("other"));
    await sellerEvent(h.pool, gateway, account, randomUUID(), false);
    expect((await status()).data.sellerCheck.ready).toBe(false);
    gateway.setAccount(account, simulatedSeller(account));
    await sellerEvent(h.pool, gateway, account, randomUUID(), false);
    expect((await status()).data.sellerCheck.ready).toBe(true);
    gateway.setAccount(account, simulatedSeller(account, "disabled"));
    await sellerEvent(h.pool, gateway, account, randomUUID(), false);
    expect((await status()).data.sellerCheck.ready).toBe(false);
    await sellerEvent(h.pool, gateway, account, randomUUID(), true);
    expect((await status()).data.disconnected).toBeTruthy();
    expect((await status()).data.handoff.mode).toBe("Unexpected");
    const replacement = "Verified alternate checkout and existing obligations";
    const reconcile = () => mutate(h.pool, service, id,
      {role:"admin",id:staff.id}, {kind:"protect",requestId:randomUUID()}, "admin",
      ctx => exitAction(ctx, "protect", {action:"Confirm replacement route", reason:"Verified balances", replacement}),
    );
    await reconcile();
    expect((await status()).data.handoff.route).toBe(replacement);
    await expect(reconcile()).rejects.toThrow();
    gateway.setAccount(account, simulatedSeller(account));
    await sellerEvent(h.pool, gateway, account, randomUUID(), false);
    expect((await status()).data.sellerCheck.ready).toBe(false);
    expect(
      (
        await h.pool.query("select id from pilot_orders where campaign_id=$1", [
          id,
        ])
      ).rowCount,
    ).toBe(0);
  }
});

it("serializes buyers competing for one code, keeps the receipt private and revokes after full refund", async () => {
  const { supply } = await import("./delivery.js"),
    { refund } = await import("./cases.js");
  const { snapshot } = await import("./policies.js");
  const code = randomUUID();
  const fixture = await transaction(h.pool, async (db) => {
    const original = await campaign(db, active, true);
    const id = await createCampaign(db, owner.id, "Delivery fixture", true);
    const c = await campaign(db, id, true, true);
    const ctx: Context = {
      c,
      db,
      actor: { id: owner.id, role: "founder" },
      now: instant,
      ref: randomUUID(),
      services,
    };
    const source = original.data;
    const chosen = source.plans!.find((p) => p.entry)!;
    const offer = await snapshot(ctx, "offer", { plans: [chosen] });
    const previous = (
      await db.query("select body from pilot_snapshots where id=$1", [
        source.confirmed!.id,
      ])
    ).rows[0];
    const policy = await snapshot(
      { ...ctx, ref: randomUUID() },
      "policy",
      previous.body,
    );
    const account = "local_" + randomUUID();
    const facts = simulatedSeller(account);
    Object.assign(c.data, {
      shortfall: 100,
      reviewer: staff.id,
      sellerCheck: { ...facts, ready: true, at: instant },
      sellerSetup: { ...source.sellerSetup, taxOwner: "Proovd" },
      profile: source.profile,
      offer,
      approvedOffer: offer.id,
      plans: [chosen],
      confirmed: { ...source.confirmed, ...policy },
      firstAt: instant,
      until: instant + 14 * DAY,
      local: { payment: "succeeded", taxBps: 825 },
    });
    await db.query(
      "insert into pilot_accounts(campaign_id,owner_id,request_id,route,mode,account_ref,created_at,checked_at,facts) values($1,$2,$3,'Create','synthetic',$4,now(),now(),$5)",
      [id, owner.id, randomUUID(), account, facts],
    );
    const stock = {
      codes: code + "\n" + code,
      redeem: "https://example.org/redeem",
    };
    await supply(ctx, "stock-" + chosen.id, stock);
    await supply(ctx, "stock-" + chosen.id, {
      ...stock,
      redeem: "https://example.org/other",
    });
    await db.query(
      "update pilot_campaigns set data=$2,stage='live',clock_at=$3 where id=$1",
      [id, c.data, new Date(instant)],
    );
    return { id, plan: chosen.id };
  });
  const path = "/api/buyer/pilot/" + fixture.id;
  const prepare = async () => {
    const visit = await request(h.app).get(path).expect(200);
    expect(JSON.stringify(visit.body)).not.toContain(code);
    const cookie = (
      visit.headers["set-cookie"] as unknown as string[]
    )[0].split(";")[0];
    await post(
      path,
      cookie,
      "quote-" + fixture.plan,
      { email: randomUUID() + "@example.org", location: "NY", eligible: true },
      0,
    ).expect(200);
    const page = (await read(path, cookie)).page;
    expect(page.fields.some((f: { key: string }) => f.key === "renew")).toBe(
      false,
    );
    return { cookie, kind: page.kind };
  };
  const buyers = await Promise.all([prepare(), prepare()]);
  const results = await Promise.all(
    buyers.map((b) => post(path, b.cookie, b.kind, { accept: true }, 0)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const winner = buyers[results.findIndex((r) => r.status === 200)],
    loser = buyers.find((b) => b !== winner)!;
  const selected = path + "?order=" + winner.kind.slice(4);
  await request(h.app).get(selected).set("Cookie", loser.cookie).expect(404);
  const receipt = await read(selected, winner.cookie);
  expect(JSON.stringify(receipt.page).includes(code)).toBe(true);
  expect(receipt.page.details.join(" ")).toContain(
    "Tax $1.49 collected by Proovd",
  );
  await post(path, winner.cookie, winner.kind, { accept: true }, 0).expect(200);
  const bill = (
    await h.pool.query("select * from pilot_invoices where campaign=$1", [
      fixture.id,
    ])
  ).rows[0];
  expect(bill.data).toMatchObject({ paid: 44, due: 144, amount: 100 });
  const adminPath = "/api/admin/pilot/" + fixture.id;
  const retest = async (status: number) =>
    post(
      adminPath,
      staff.cookie,
      "bill-" + bill.id,
      { action: "Retest", amount: 0, proof: "Collection test" },
      (await read(adminPath, staff.cookie)).revision,
    ).expect(status);
  await retest(422);
  await h.pool.query(
    "update pilot_campaigns set data=data-'shortfall' where id=$1",
    [fixture.id],
  );
  await retest(200);
  const sold = (await read(path)).page;
  expect(sold.title).toContain("sold out");
  expect(sold.secondary.some((t: { kind: string }) => t.kind === "find")).toBe(
    true,
  );
  await transaction(h.pool, async (db) => {
    const c = await campaign(db, fixture.id, true, true);
    const ctx: Context = {
      db,
      c,
      actor: { role: "worker", id: "system" },
      ref: randomUUID(),
      now: instant,
      services,
    };
    const stock = await db.query(
      "select * from pilot_inventory where campaign_id=$1",
      [fixture.id],
    );
    expect(stock.rowCount).toBe(1);
    expect(stock.rows[0].secret.includes(code)).toBe(false);
    const order = (
      await db.query("select * from pilot_orders where id=$1", [
        winner.kind.slice(4),
      ])
    ).rows[0];
    const charges = await db.query(
      "select * from pilot_payments where order_id=$1",
      [order.id],
    );
    expect(charges.rowCount).toBe(1);
    await refund(ctx, order, charges.rows[0], "stock-test", instant);
    expect(
      (
        await db.query("select * from pilot_adjustments where payment=$1", [
          charges.rows[0].id,
        ])
      ).rows[0],
    ).toMatchObject({ credit: 44, data: { appliedToBalance: 100, taxReturned:149, collector:"Proovd" } });
    expect(
      (await db.query("select data from pilot_invoices where id=$1", [bill.id]))
        .rows[0].data.amount,
    ).toBe(0);
  });
  expect(
    JSON.stringify((await read(selected, winner.cookie)).page).includes(code),
  ).toBe(false);
});

it("acknowledges a late credit report and requires a different reviewer after a denial", async () => {
  const copy = await transaction(h.pool, (db) => campaign(db, active, true));
  const creator = copy.data.partners!.find((p) => p.account === partner.id)!;
  const payment = (
    await h.pool.query(
      "select id,occurred_at from pilot_payments where order_id=$1 and period=0 and status='paid'",
      [orderId],
    )
  ).rows[0];
  const report = {
    date: payment.occurred_at.toISOString().slice(0, 10),
    link: creator.code,
    proof: "Approved public post",
  };
  await act("credit", { ...report, proof: "customer@example.org" }, 422);
  await act("credit", report);
  const id = (
    await h.pool.query(
      "select id from pilot_credit_requests where creator=$1 and campaign=$2",
      [partner.id, active],
    )
  ).rows[0].id;
  const action = "credit-" + id;
  const status = async () =>
    (
      await h.pool.query("select data from pilot_credit_requests where id=$1", [
        id,
      ])
    ).rows[0].data;
  expect((await status()).status).toBe("Acknowledged");
  await submit(
    action,
    { decision: "Denied", reason: "No click recorded." },
    true,
  );
  await act(action, {});
  await submit(
    action,
    { decision: "Verified", reason: "Corrected", payment: payment.id },
    true,
    422,
  );
  const different = await createSignedInUser(h, "admin");
  const decide = async () =>
    post(
      url("admin"),
      different.cookie,
      action,
      {
        decision: "Verified",
        reason: "Verified original placement and date",
        payment: payment.id,
      },
      (await screen(true)).revision,
    );
  expect((await decide()).status).toBe(200);
  expect((await decide()).status).toBe(422);
  const rows = (
    await h.pool.query("select * from pilot_commissions where id=$1", [
      payment.id,
    ])
  ).rows;
  expect(rows).toHaveLength(1);
  expect(Number(rows[0].earned)).toBe(payment.occurred_at.getTime());
  expect(rows[0].creator).toBe(partner.id);
  expect((await status()).closed).toBe(true);
});
