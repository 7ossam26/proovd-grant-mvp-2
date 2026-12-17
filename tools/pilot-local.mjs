// Standalone loopback process. Never mounted by the application entry point.
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseEnv } from "node:util";
import express from "express";
import { PgBoss } from "pg-boss";
import { createApp } from "../backend/src/app.ts";
import { createDb, createDbPool } from "../backend/src/db/client.ts";
import { runMigrations } from "../backend/src/db/migrate.ts";
import { seedAdminReauthWindow } from "../backend/src/settings/service.ts";
import { seedAccount } from "../backend/src/auth/seed.ts";
import { createAuditWriter } from "../backend/src/auth/audit.ts";
import { servicesFor } from "../backend/src/pilot/pages.ts";
import {
  simulateAccountEvent,
  simulatedStatuses,
} from "../backend/src/pilot/seller.ts";
import { simulate } from "../backend/src/pilot/worker.ts";
import {assertDatabaseMode} from "../backend/src/pilot/isolation.ts";
import { buildExample } from "./pilot-seed.mjs";
const base = "http://127.0.0.1:4310";
const folder = join(
  process.env.LOCALAPPDATA ?? process.env.HOME,
  ".proovd-pilot",
);
mkdirSync(folder, { recursive: true });
const file = join(folder, "lab-v10.json");
if (!existsSync(file))
  writeFileSync(
    file,
    JSON.stringify({
      name: "proovd_lab_" + randomBytes(8).toString("hex"),
      secret: randomBytes(32).toString("hex"),
    }),
    { flag: "wx", mode: 0o600 },
  );
const { name, secret } = JSON.parse(readFileSync(file, "utf8"));
const hash = (s) =>
  createHash("sha256")
    .update(secret + s)
    .digest("hex");
if (process.argv[2] === "stop") {
  const r = await fetch(base + "/lab/stop", {
    method: "POST",
    headers: { origin: base, "x-local-stop": hash("stop") },
  });
  if (!r.ok) throw Error("Stop refused");
  process.exit(0);
}
if (
  process.env.NODE_ENV === "production" ||
  process.env.STRIPE_MODE === "live" ||
  process.env.PROOVD_PILOT_TEST_TAX_RATES ||
  !/^proovd_lab_[a-f0-9]{16}$/.test(name)
)
  throw Error("Local test mode required");
const url = new URL(parseEnv(readFileSync(".env", "utf8")).TEST_DATABASE_URL);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.search)
  throw Error("Local maintenance database required");
const maintenance = createDbPool(url.toString());
if (
  !(
    await maintenance.query("select 1 from pg_database where datname=$1", [
      name,
    ])
  ).rowCount
)
  await maintenance.query('CREATE DATABASE "' + name + '"');
await maintenance.end();
url.pathname = "/" + name;
const pool = createDbPool(url.toString()),
  db = createDb(pool);
assertDatabaseMode((await pool.query("select current_database() as name")).rows[0].name,true);
await runMigrations(pool, resolve("backend/src/db/migrations"));
await seedAdminReauthWindow(db, 900);
const env = {
  stripeMode: "test",
  stripeKeysMatchMode: true,
  platformWebhookSecretPresent: false,
  connectWebhookSecretPresent: false,
  webhookSecretsDiffer: true,
  transactionalEmailConfigured: false,
};
const { app, auth } = createApp(db, {
  nodeEnv: "test",
  pilotSimulation: true,
  publicDir: resolve("frontend/dist"),
  appBaseUrl: base,
  authSecret: secret,
  trustProxyHops: 0,
  adminReauthWindowSeconds: 900,
  liveModeEnvironment: env,
  prerequisiteEnvironment: env,
  invitationContext: {
    appBaseUrl: base,
    supportEmail: "support@example.org",
    fromAddress: "lab@example.org",
  },
  emailTransport: {
    async send() {
      return { providerId: "local_" + randomUUID() };
    },
  },
});
const accounts = {
  admin: "admin",
  founder: "founder",
  ari: "affiliate",
  noor: "affiliate",
  other: "founder",
};
for (const [key, role] of Object.entries(accounts)) {
  const email = key + "@example.org";
  if (
    !(await pool.query('select id from "user" where email=$1', [email]))
      .rowCount
  )
    await seedAccount(auth, createAuditWriter(db), {
      role,
      email,
      password: hash(key),
      name: "Pilot " + key,
    });
}
const sign = async (key) => {
  if (!Object.hasOwn(accounts, key)) throw Error("Unknown local identity");
  const r = await auth.api.signInEmail({
    body: { email: key + "@example.org", password: hash(key) },
    asResponse: true,
  });
  if (!r.ok) throw Error("Could not sign in");
  return r.headers.getSetCookie();
};
const services = { ...servicesFor(true), secret };
const boss = new PgBoss({ connectionString: url.toString(), schema: "pgboss" });
boss.on("error", () => console.warn("Local worker unavailable"));
await boss.start();
await boss.createQueue("pilot-tick");
await boss.work("pilot-tick", async (jobs) => {
  for (const job of jobs)
    await simulate(pool, services, job.data.id, undefined, undefined, job.id);
});
const lab = express();
lab.use((req, res, next) => {
  if (
    req.get("host") !== "127.0.0.1:4310" ||
    (req.method === "POST" && req.get("origin") !== base) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    return res.sendStatus(403);
  res.set("Referrer-Policy", "same-origin");
  next();
});
lab.use("/lab", express.urlencoded({ extended: false }), (req, res, next) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; base-uri 'none'",
  });
  next();
});
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const layout = (body) =>
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Proovd · Local pilot</title><link rel="stylesheet" href="/proovd.css"><style>body{font:500 1.05rem/1.5 Satoshi,sans-serif;background:var(--grey-lightest);color:var(--darker);padding:var(--sp-24)}main{max-width:68rem;margin:auto}h1{font-size:clamp(2rem,4vw,3rem);font-weight:500}h2{font-size:1.45rem}article,details{padding:var(--sp-24);border-radius:1.5rem;background:var(--white);margin:1rem 0;overflow-wrap:anywhere}button,select,input,a{color:inherit;font:inherit;min-height:44px;max-width:100%;border:none;border-radius:1rem;background:var(--grey-lightest);padding:.65rem 1rem;display:inline-flex;margin:.2rem;cursor:pointer}button{background:var(--brand);font-weight:700}form{display:inline}summary{cursor:pointer;min-height:44px}p{margin:.5rem 0}.test{background:var(--dark);color:var(--white);font-weight:700}label{display:inline-grid}span{display:block}a{background:var(--white)}</style></head><body><main><a class="test" href="/lab">Proovd · Local only</a>' +
  body +
  "</main></body></html>";
const form = (action, button, fields = "") =>
  '<form method="post" action="/lab/' +
  action +
  '">' +
  fields +
  "<button>" +
  esc(button) +
  "</button></form>";
const select = (name, items) =>
  "<label>" +
  name +
  '<select name="' +
  name +
  '">' +
  items.map((x) => "<option>" + esc(x) + "</option>").join("") +
  "</select></label>";
const fixtures = async () =>
  (
    await pool.query(
      "select c.*,p.name from pilot_campaigns c join pilot_products p on p.id=c.product_id where p.synthetic order by created_at desc",
    )
  ).rows;
lab.get("/lab", async (req, res) => {
  const rows = await fixtures();
  const cards = rows
    .map(({ id, name, stage, data: d, clock_at }) => {
      const now = (clock_at ?? new Date()).toISOString();
      return (
        "<article><h2>" +
        esc(name) +
        " · " +
        esc(stage) +
        "</h2><p>" +
        id +
        " · " +
        now +
        "</p>" +
        ["admin", "founder", "ari", "noor", "other", "buyer"]
          .map((key) => form("as/" + key + "/" + id, key))
          .join("") +
        '<a href="/pilot/founder/' +
        id +
        '">Resume current founder</a><a href="/pilot/buyer/' +
        id +
        '">Resume buyer</a><details><summary>Clock and provider outcomes</summary>' +
        form(
          "tick/" + id,
          "Apply and run due jobs",
          '<label>Advance to UTC<input type="text" name="time" placeholder="' +
            now +
            '"></label>' +
            select("advance", [
              "Stay",
              "1 ms",
              "1 hour",
              "1 day",
              "7 days",
              "14 days",
              "30 days",
              "Ready deadline",
              "Posting deadline",
              "Replacement deadline",
              "Public end",
              "Referral cutoff",
            ]) +
            select("edge", ["Exact", "Before", "After"]) +
            select("payment", ["Keep", "succeeded", "unknown", "declined"]) +
            select("seller", ["Keep", ...simulatedStatuses]) +
            select("delivery", ["Keep", "Working", "Broken"]) +
            select("transfer", [
              "Keep",
              "Sent",
              "Irreversible",
              "Available",
              "Bank arrival",
              "Failed",
            ]) +
            select("listing", ["Keep", "Clear", "Tax", "Unknown", "Declined"]) +
            select("tax", ["Keep", "0", "825"]) +
            select("collection", ["Keep", "Full fee", "Short $1"]) +
            select("refund", ["Keep", "Working", "Broken"]),
        ) +
        form("worker/" + id, "Queue worker") +
        (d.firstAt
          ? form("repeat/" + id, "Live example for this product")
          : "") +
        "</details></article>"
      );
    })
    .join("");
  res.send(
    layout(
      "<h1>US pilot workspace</h1><p>Only fictional data. Each role button signs in for this browser. Use separate profiles to keep sessions side by side.</p><article>" +
        form("as/admin/invite", "Invite a founder") +
        form("seed/invite", "New invitation") +
        form("seed/policies", "Policy example") +
        form("seed/profile", "Profile example") +
        form("seed/plans", "Plans example") +
        form("seed/checks", "Plan checks example") +
        form("seed/paid", "Paid example") +
        form("seed/ready", "Ready example") +
        form("seed/live", "Live example") +
        form("seed/sole", "Single post example") +
        '<a href="/lab/inbox">Local inbox</a><a href="/healthz">Health</a></article>' +
        cards,
    ),
  );
});
lab.get("/lab/inbox", async (req, res) => {
  const rows = (
    await pool.query(
      "select * from pilot_outbox where synthetic order by created_at desc limit 120",
    )
  ).rows;
  res.send(
    layout(
      "<h1>Local inbox</h1>" +
        rows
          .map(
            (x) =>
              "<article><b>" +
              esc(x.recipient) +
              " · " +
              esc(x.kind) +
              "</b><p>" +
              (/^\/(draft|pilot|api)\//.test(x.body)
                ? '<a href="' + esc(x.body) + '">Open private link</a>'
                : esc(x.body)) +
              "</p></article>",
          )
          .join(""),
    ),
  );
});
lab.post("/lab/as/:key/:id", async (req, res) => {
  const { key, id } = req.params;
  if (id !== "invite" && !(await fixtures()).some((r) => r.id === id))
    return res.sendStatus(404);
  if (key === "buyer") {
    res.clearCookie("pilot_buyer", { path: "/" });
  } else for (const cookie of await sign(key)) res.append("Set-Cookie", cookie);
  res.redirect(
    303,
    "/pilot/" +
      (accounts[key] === "affiliate"
        ? "creator"
        : key === "other"
          ? "founder"
          : key) +
      "/" +
      id,
  );
});
import { months, availability } from "../backend/src/pilot/kernel.ts";
lab.post("/lab/tick/:id", async (req, res) => {
  const c = (await fixtures()).find((r) => r.id === req.params.id);
  if (!c) return res.sendStatus(404);
  const v = req.body,
    d = c.data,
    now = c.clock_at?.getTime() ?? Date.now();
  const day = 86400000;
  const dates = {
    "1 ms": now + 1,
    "1 hour": now + 3600000,
    "1 day": now + day,
    "7 days": now + 7 * day,
    "14 days": now + 14 * day,
    "30 days": now + 30 * day,
    "Ready deadline": d.paidAt + 7 * day,
    "Posting deadline": d.readyAt + 7 * day,
    "Replacement deadline": d.removedAt + 7 * day,
    "Public end": d.until,
    "Referral cutoff": d.firstAt && months(d.firstAt, 6),
  };
  const t = v.time
    ? Date.parse(v.time)
    : v.advance === "Stay"
      ? c.clock_at?.getTime()
      : dates[v.advance] +
        (v.edge === "Before" ? -1 : v.edge === "After" ? 1 : 0);
  await simulate(pool, services, c.id, t, async (ctx) => {
    if (v.seller && v.seller !== "Keep")
      await simulateAccountEvent(ctx, v.seller);
    const a = ctx.c.data;
    a.local ??= {};
    if (v.payment !== "Keep") a.local.payment = v.payment;
    if (v.transfer !== "Keep") a.transfer = v.transfer;
    if (v.listing !== "Keep")
      a.listingFail = v.listing === "Clear" ? undefined : v.listing;
    if (v.delivery !== "Keep") a.local.deliveryFails = v.delivery === "Broken";
    if (v.tax !== "Keep") a.local.taxBps = Number(v.tax);
    if (v.collection === "Short $1") a.shortfall = 100;
    if (v.collection === "Full fee") delete a.shortfall;
    if (v.refund !== "Keep") a.refundFailure = v.refund === "Broken";
  });
  res.redirect(303, "/lab");
});
lab.post("/lab/worker/:id", async (req, res) => {
  if (!(await fixtures()).some((r) => r.id === req.params.id))
    return res.sendStatus(404);
  await boss.send("pilot-tick", { id: req.params.id });
  res.redirect(303, "/lab");
});
const seed = async (level) =>
  buildExample({ app, pool, sign, level, hash, services });
lab.post("/lab/repeat/:id", async (req, res) => {
  const earlier = (await fixtures()).find(
    (row) => row.id === req.params.id && row.data.firstAt,
  );
  if (!earlier) return res.sendStatus(404);
  await buildExample({
    app,
    pool,
    sign,
    hash,
    services,
    level: "live",
    earlier,
  });
  res.redirect(303, "/lab");
});
lab.post("/lab/seed/:level", async (req, res) => {
  if (
    ![
      "profile",
      "plans",
      "policies",
      "checks",
      "paid",
      "ready",
      "live",
      "sole",
      "invite",
    ].includes(req.params.level)
  )
    return res.sendStatus(404);
  await seed(req.params.level);
  res.redirect(303, "/lab");
});
lab.post("/lab/stop", async (req, res) => {
  if (req.get("x-local-stop") !== hash("stop")) return res.sendStatus(403);
  res.send("Stopped");
  await shutdown();
});
lab.use((err, req, res, next) => {
  console.error(
    "Local action failed",
    err.name,
    err.code ?? "",
    err.step ?? "",
    err.status ?? "",
  );
  res
    .status(422)
    .send(
      layout(
        "<h1>Could not complete this action</h1><p>Check the campaign stage, UTC date or current outcome. " +
          esc(err.step) +
          "</p>",
      ),
    );
});
lab.use(app);
const server = lab.listen(4310, "127.0.0.1", () =>
  console.log("Local workspace " + base + "/lab"),
);
async function shutdown() {
  server.close();
  await boss.stop();
  await pool.end();
  process.exit(0);
}
process.on("SIGINT", shutdown);
if (!(await fixtures()).length) await seed("invite");
