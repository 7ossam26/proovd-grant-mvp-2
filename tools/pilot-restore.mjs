// node --import tsx tools/pilot-restore.mjs. Only random disposable databases.
import { build } from "esbuild";
import { strict as assert } from "node:assert";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";
import request from "supertest";
import { Pool } from "pg";
import {
  provisionIsolatedDatabase,
  MIGRATIONS_FOLDER,
} from "../backend/src/tests/helpers.ts";
import { runMigrations } from "../backend/src/db/migrate.ts";
import {
  createCampaign,
  transaction,
  mutate,
  campaign,
} from "../backend/src/pilot/kernel.ts";

const base = "e3388819a8650383ca0ac99297cfe59ac8fbfd35";
const main = new URL(parseEnv(readFileSync(".env", "utf8")).TEST_DATABASE_URL);
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(main.hostname) && !main.search,
);
const temp = mkdtempSync(resolve("backend/.pilot-restore-"));
const target = "proovd_t_restore_" + randomBytes(8).toString("hex");
const maintenance = new Pool({ connectionString: main.href });
let owned,
  source,
  restored,
  created = false;
const bin =
  process.env.PG_BIN ??
  (process.platform === "win32" ? "C:/Program Files/PostgreSQL/17/bin" : "");
const run = (cmd, args, env = process.env) =>
  execFileSync(cmd, args, { env, stdio: "pipe", windowsHide: true });
function databaseTool(tool, db, args) {
  const u = new URL(db);
  assert(u.host === main.host && /^\/proovd_t_[a-z0-9_]+$/.test(u.pathname));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^PG/i.test(k)),
  );
  Object.assign(env, {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
  });
  run(
    join(bin, tool),
    ["--no-password", "--dbname", u.pathname.slice(1), ...args],
    env,
  );
}
async function history(pool) {
  const rows = [];
  for (const table of [
    "reservations",
    "pilot_campaigns",
    "pilot_events",
    "pilot_payments",
    "pilot_orders",
    "pilot_snapshots",
  ])
    rows.push(
      (await pool.query("select * from " + table + " order by 1,2")).rows,
    );
  return rows;
}
try {
  const zip = join(temp, "prior.tar");
  run("git", [
    "archive",
    "--format=tar",
    "-o",
    zip,
    base,
    "backend/src",
    "shared/src",
    "tsconfig.base.json",
    "backend/tsconfig.json",
  ]);
  run("tar", ["-xf", zip, "-C", temp]);
  const outfile = join(temp, "prior.mjs");
  await build({
    stdin: {
      contents:
        "export {createApp} from './backend/src/app.ts';export {createDb} from './backend/src/db/client.ts';",
      resolveDir: temp,
    },
    alias: { "@proovd/shared": join(temp, "shared/src/index.ts") },
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "external",
    outfile,
  });
  const prior = await import(pathToFileURL(outfile).href);
  console.log(
    "PASS compiled previous backend and shared rules",
    base.slice(0, 12),
  );
  owned = await provisionIsolatedDatabase(
    main.href,
    "drill",
    join(temp, "backend/src/db/migrations"),
  );
  source = new Pool({ connectionString: owned.connectionString });
  await source.query(`insert into campaigns(status) values('live'),('closed_pending_capture');
    insert into reservations(campaign_id,backer_identity_id,status,total_captured_cents)
       select id,gen_random_uuid(),'captured',2000 from campaigns where status='live';
    insert into reservations(campaign_id,backer_identity_id,status)
       select id,gen_random_uuid(),'pending_capture' from campaigns where status='closed_pending_capture'`);
  await runMigrations(source, MIGRATIONS_FOLDER);
  const seller = randomUUID(),
    id = await transaction(source, (db) =>
      createCampaign(db, seller, "Recovery fixture", true),
    );
  const service = { clock: Date.now, synthetic: true },
    actor = { role: "founder", id: seller };
  const command = { requestId: randomUUID(), kind: "pause" };
  const pause = () =>
    mutate(source, service, id, actor, command, "founder", async ({ c }) => {
      c.data.paused = "Recovery";
    });
  await pause();
  assert.equal((await pause()).replay, true);
  await source.query(
    `insert into pilot_snapshots(id,campaign_id,kind,digest,body,actor,recorded_at)
    values(gen_random_uuid(),$1,'offer','synthetic','{}','operator',now()),(gen_random_uuid(),$1,'policy','synthetic','{}','operator',now())`,
    [id],
  );
  await source.query(`insert into pilot_orders(id,campaign_id,product_id,browser_key,buyer_key,offer_id,policy_id,state,data,created_at,paid_at)
      select gen_random_uuid(),c.id,c.product_id,'synthetic','synthetic',o.id,p.id,'paid','{}',now(),now()
      from pilot_campaigns c join pilot_snapshots o on o.campaign_id=c.id and o.kind='offer'
      join pilot_snapshots p on p.campaign_id=c.id and p.kind='policy';
    insert into pilot_payments(id,order_id,period,account_ref,provider_id,status,subtotal,tax,fee,commission,processing,evidence,occurred_at)
      select gen_random_uuid(),id,0,'local','captured','paid',2000,0,1160,1000,0,'{}',now() from pilot_orders;
    insert into pilot_payments(id,order_id,period,account_ref,provider_id,status,subtotal,tax,fee,commission,processing,evidence,occurred_at)
      select gen_random_uuid(),id,1,'local','pending','unknown',2000,0,0,0,0,'{}',now() from pilot_orders`);
  const before = await history(source);
  assert.deepEqual(
    before.map((v) => v.length),
    [2, 1, 1, 2, 1, 2],
  );
  const dump = join(temp, "test.dump");
  databaseTool("pg_dump", owned.connectionString, ["-Fc", "-f", dump]);
  await maintenance.query('CREATE DATABASE "' + target + '"');
  created = true;
  const next = new URL(main);
  next.pathname = "/" + target;
  databaseTool("pg_restore", next.href, [
    "--exit-on-error",
    "--no-owner",
    "--single-transaction",
    dump,
  ]);
  restored = new Pool({
    connectionString: next.href,
    options: "-c default_transaction_read_only=on",
  });
  assert.deepEqual(await history(restored), before);
  console.log(
    "PASS disposable backup restored with prior and pilot financial history",
  );
  const flags = {
    stripeMode: "test",
    stripeKeysMatchMode: true,
    platformWebhookSecretPresent: false,
    connectWebhookSecretPresent: false,
    webhookSecretsDiffer: true,
    transactionalEmailConfigured: false,
  };
  const { app } = prior.createApp(prior.createDb(restored), {
    nodeEnv: "test",
    appBaseUrl: "http://localhost:3000",
    authSecret: randomBytes(32).toString("hex"),
    publicDir: temp,
    trustProxyHops: 0,
    adminReauthWindowSeconds: 900,
    liveModeEnvironment: flags,
    prerequisiteEnvironment: flags,
    invitationContext: {
      appBaseUrl: "http://localhost:3000",
      supportEmail: "help@example.org",
      fromAddress: "test@example.org",
    },
  });
  await request(app).get("/healthz").expect(200);
  assert.equal(
    (await restored.query("show default_transaction_read_only")).rows[0]
      .default_transaction_read_only,
    "on",
  );
  assert.deepEqual(await history(restored), before);
  console.log(
    "PASS prior application health in read-only mode with no schedulers",
  );
  await restored.end();
  restored = new Pool({ connectionString: next.href });
  await runMigrations(restored, MIGRATIONS_FOLDER);
  assert.equal(
    (await transaction(restored, (db) => campaign(db, id, true))).data.paused,
    "Recovery",
  );
  const result = await mutate(
    restored,
    service,
    id,
    actor,
    command,
    "founder",
    async () => assert.fail("replayed"),
  );
  assert.equal(result.replay, true);
  assert.deepEqual(await history(restored), before);
  console.log(
    "PASS current version resumed paused with identical histories and no repeated event",
  );
} finally {
  await restored?.end();
  await source?.end();
  if (created) await maintenance.query('DROP DATABASE "' + target + '"');
  await maintenance.end();
  await owned?.drop();
  if (
    dirname(temp) === resolve("backend") &&
    temp.startsWith(resolve("backend/.pilot-restore-"))
  )
    rmSync(temp, { recursive: true, force: true });
}
