import request from "supertest";
import { randomUUID } from "node:crypto";
import { simulate } from "../backend/src/pilot/worker.ts";
export async function buildExample({
  app,
  pool,
  sign,
  level,
  hash,
  services,
  earlier,
}) {
  const jar = {};
  for (const key of ["admin", "founder", "ari", "noor"])
    jar[key] = (await sign(key)).map((c) => c.split(";")[0]).join("; ");
  let id = "invite";
  const endpoint = (role) =>
    role.startsWith("/")
      ? role
      : "/api/" +
        (role === "ari" || role === "noor" ? "creator" : role) +
        "/pilot/" +
        id;
  const call = async (role, kind, values = {}, revision) => {
    const path = endpoint(role);
    const header = jar[role] ?? "";
    const state =
      revision === undefined
        ? await request(app).get(path).set("Cookie", header)
        : null;
    if (state && state.status !== 200)
      throw Object.assign(Error("Read error"), {
        step: kind ?? role,
        status: state.status,
      });
    if (!kind) return state.body.page;
    const r = await request(app)
      .post(path)
      .set("Cookie", header)
      .send({
        kind,
        values,
        revision: revision ?? state.body.revision,
        requestId: randomUUID(),
      });
    if (r.status !== 200)
      throw Object.assign(Error("Seed failed"), {
        step: kind,
        status: r.status,
      });
    if (kind === "verify") jar[role] = r.headers["set-cookie"][0].split(";")[0];
    return r.body;
  };
  const admin = (...args) => call("admin", ...args),
    founder = (...args) => call("founder", ...args);
  const address =
    level === "invite"
      ? "local-" + randomUUID().slice(0, 6) + "@example.org"
      : "founder@example.org";
  const product = earlier?.name ?? "Paper Kite " + randomUUID().slice(0, 4);
  const result = await admin(
    "invite",
    {
      name: "Alex",
      email: address,
      product,
      earlier: earlier?.id,
      site: "example.org",
      problem: "Receipts get lost between inboxes.",
      solution: "Collect receipts and export a clean expense report.",
      profiles: "@ari 900\n@Ari 900\n@noor 600",
      source: "Sample profiles",
      asOf: "2026-01-01",
      headcount: "2",
    },
    0,
  );
  id = result.go.split("/").pop();
  const policy = {
    url: "example.org/terms",
    text: "Use this plan for your own files. Email us for help with access or export. No automatic top-ups.",
    arrangement: "No published refund policy",
  };
  await admin("propose", policy);
  if (level === "invite") return id;
  const msg = async (kind) =>
    (
      await pool.query(
        "select body from pilot_outbox where recipient=$1 and kind=$2 order by created_at desc",
        [address, kind],
      )
    ).rows[0].body;
  const path = "/api" + (await msg("invitation"));
  const draft = (...args) => call(path, ...args);
  await draft("accept");
  await draft("problem", { answer: "Paper receipts disappear." });
  await draft("solution", { answer: "Export receipts in one click." });
  await draft("website", {
    main: "example.org",
    others: "shop.example.org",
    authorized: true,
  });
  await draft("reach");
  await draft("email", { email: address });
  await draft("verify", { code: await msg("verification") });
  await draft("claim", {
    password: hash("founder"),
  });
  await founder("positioning", {
    answer: "Teams can export everything in seconds.",
  });
  const interview = (await founder()).fields[0].choices[1];
  await founder("discounts", {
    visuals: "example.org/visuals",
    logo: "example.org/logo",
    palette: "green",
    story: "Built to simplify month end",
    socials: "example.org/social",
    interview,
  });
  const slot = (await founder()).fields.find((f) => f.key === "slot")
    .choices[0];
  await founder("check", {
    method: "Live demo",
    slot,
    service: "Zoom",
    safe: true,
    limits: "Five files",
    contact: address,
    cost: "No cost",
  });
  await simulate(pool, services, id, Date.parse(slot));
  await admin("observe", {
    feature: "Expense report export",
    version: "1.0",
    evidence: "Exported a local receipt",
    observed: "The export contained all five receipts.",
    comparison: "Matched the advertised limit.",
    limits: "Five files per export",
    closed: true,
    domain: true,
    result: "complete",
  });
  if (level === "policies") return id;
  await founder("policies", {
    ...policy,
    terms: true,
    rules: true,
    minimum: true,
  });
  await founder("allowance", {
    scope: "Plus with exports",
    mode: "Set an allowance",
    amount: "500 files",
    promise: true,
  });
  const connect = {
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
  await founder("connect", connect);
  await founder("connect", connect);
  await admin("decide", {
    decision: "Request changes",
    field: "positioning",
    reason: "Identify the team.",
  });
  await founder("positioning", {
    answer: "Bookkeepers save time exporting expenses.",
  });
  await admin("decide", {
    decision: "Approve",
    reason: "Matches the export.",
    tax: true,
    visuals: true,
    branding: true,
    story: true,
    socials: true,
  });
  if (level === "profile") return id;
  await founder("profile", {
    avatar: "01",
    legal: "Alex Example",
    trading: "Paper Kite",
    address: "Sample Street, NY",
    email: address,
    username: "Alex",
    phone: "2125550123",
    birthday: "1990-01-01",
  });
  await founder("potential");
  await founder("split");
  const entry = {
    name: "Entry",
    billing: "One-time",
    price: "18",
    entry: true,
    discount: "0",
    highlight: false,
    audience: "Bookkeepers",
    features: "Export expenses",
    limits: "Five files",
    devices: "Web, personal use",
  };
  await founder("plan", entry);
  await founder("plan", {
    ...entry,
    name: "Plus",
    billing: "Monthly",
    price: "20",
    entry: false,
    highlight: true,
    limits: "500 files per month",
  });
  if (level === "plans") return id;
  await founder("preview", { ready: true });
  await founder("prior", {
    mode: "Import emails",
    authorized: true,
    addresses: "past@example.org",
  });
  const state = async () =>
    (await pool.query("select data from pilot_campaigns where id=$1", [id]))
      .rows[0].data;
  const plans = (await state()).plans;
  for (const plan of plans) {
    await founder("stock-" + plan.id, {
      links: Array.from(
        { length: 20 },
        () => "https://example.org/open/" + randomUUID(),
      ).join("\n"),
    });
    const test = {
      access: "Pass",
      support: "Pass",
      evidence: "Simulated access and support checks",
    };
    if (plan.entry) await admin("run-" + plan.id, { ...test, support: "Fail" });
    if (level === "checks" && plan.entry) continue;
    await admin("run-" + plan.id, test);
  }
  if (level === "checks") return id;
  await founder("quote", { bonus: true });
  await founder("sign", {
    name: "Alex Example",
    authority: "Owner",
    sign: true,
  });
  await admin("countersign", {
    name: "Pilot reviewer",
    authority: "Local simulation",
    sign: true,
  });
  await founder("listing");
  if (level === "paid") return id;
  await founder("editPage", {
    headline: "A month of receipts, sorted.",
    description:
      "Collect receipts and export one expense report for your team.",
    access: "As soon as your payment succeeds.",
    refunds: "Stop renewal and request a refund separately through order help.",
    update: "",
  });
  await founder("community", {
    plan: "Plus",
    destination: "https://example.org/private-community",
  });
  await founder("submitPage", { correct: true });
  await admin("approvePage", { decision: "Approve", checked: true });
  await founder("skipWelcome");
  if (level === "ready") return id;
  for (const who of ["ari", "noor"]) {
    const creator = (...args) => call(who, ...args);
    await admin("assign", {
      email: who + "@example.org",
      name: who,
      address: "Fictional Street",
      channel: who,
      capacity: "Independent business in NY",
      state: "NY",
      eligible: true,
    });
    const p = (await state()).partners.at(-1);
    await founder("choose-" + p.id, { action: "Accept" });
    await creator("partner");
    await creator("payout", {
      confirmed: true,
      eligible: true,
      status: "Verified",
    });
    await creator("details", { method: "Private link or code" });
    if (level === "sole" && who === "noor") continue;
    await founder("grant-" + p.id, {
      method: "Invitation",
      invite: "https://example.org/trial/" + randomUUID(),
      instructions: "Open the invitation once.",
    });
    if (who === "ari") await founder("verify-" + p.id, { working: true });
    const code = (await state()).partners.at(-1).code;
    await creator("draft", {
      placement: "Article",
      method: "Organic",
      genuine: true,
      channel: who,
      destination: code,
      claims: "Export reports",
      evidence: "Demo",
      rights: "Original",
      disclosure: "Free access and commission.",
    });
    const post = (await state()).posts.at(-1).id;
    await admin("reviewPost-" + post, {
      decision: "Approve",
      reason: "Terms and evidence reviewed.",
    });
    await creator("publish-" + post, {
      published: slot,
      url: "https://example.org/" + who,
      proof: "Local public URL fixture",
      live: true,
    });
  }
  return id;
}
