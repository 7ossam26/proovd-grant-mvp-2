import { expect, it, afterAll } from "vitest";
import { deliverPilotMail, mailTarget } from "./outbox.js";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  availability,
  transition,
  transaction,
  campaign,
  createCampaign,
  mutate,
  type Campaign,
} from "./kernel.js";
import { runMigrations } from "../db/migrate.js";
import { MIGRATIONS_FOLDER } from "../tests/helpers.js";
import { beforeAll } from "vitest";
let pool: Pool;
let isolated: Awaited<ReturnType<typeof provisionIsolatedDatabase>> | undefined;
let server: Awaited<ReturnType<PostgreSqlContainer["start"]>> | undefined;
beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL)
    server = await new PostgreSqlContainer("postgres:16-alpine").start();
  isolated = await provisionIsolatedDatabase(
    process.env.TEST_DATABASE_URL ?? server!.getConnectionUri(),
    "pilotkernel",
  );
  pool = new Pool({ connectionString: isolated.connectionString });
});
afterAll(async () => {
  await pool?.end();
  await isolated?.drop();
  await server?.stop();
});
it("isolates versions, products and seller, serializes replay and rolls back denials", async () => {
  await runMigrations(pool, MIGRATIONS_FOLDER);
  const services = { clock: Date.now, synthetic: true, notify: async () => {} };
  const seller = randomUUID();
  const c = await transaction(pool, async (db) => {
    const first = await campaign(
      db,
      await createCampaign(db, seller, "Product", true),
      true,
    );
    const second = await campaign(
      db,
      await createCampaign(db, seller, "Product", true, first.product_id),
      true,
    );
    const third = await campaign(
      db,
      await createCampaign(db, seller, "Product", true),
      true,
    );
    expect(second.id).not.toBe(first.id);
    expect(second.product_id).toBe(first.product_id);
    expect(third.product_id).not.toBe(first.product_id);
    return first;
  });
  const act = (id: string) =>
    mutate(
      pool,
      services,
      c.id,
      { role: "founder", id },
      { kind: "save", requestId: key },
      "founder",
      async ({ c }) => {
        c.data.problem = "Saved";
      },
    );
  const key = randomUUID();
  await expect(act("other")).rejects.toMatchObject({ status: 404 });
  await expect(
    mutate(
      pool,
      services,
      c.id,
      { role: "buyer", id: seller },
      { kind: "save", requestId: key },
      "founder",
      async () => {},
    ),
  ).rejects.toMatchObject({ status: 403 });
  expect(
    (await Promise.all([act(seller), act(seller)])).filter((v) => v.replay),
  ).toHaveLength(1);
  expect(
    (await transaction(pool, (db) => campaign(db, c.id, true))).revision,
  ).toBe(1);
  await expect(
    transaction(pool, (db) => campaign(db, c.id, false)),
  ).rejects.toMatchObject({ status: 404 });
  expect(() => transition(c, "live")).toThrow();
  expect(
    availability(
      {
        ...c,
        rules_version: 11,
        stage: "live",
        data: { firstAt: 1, until: 10 },
      },
      2,
    ).canSell,
  ).toBe(false);
  expect(
    availability({ ...c, stage: "unknown" } as unknown as Campaign, 1).canSell,
  ).toBe(false);
});
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { provisionIsolatedDatabase } from "../tests/helpers.js";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
it("upgrades a 0126 database twice without changing contracts or captures", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pilot-upgrade-"));
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, "meta/_journal.json"), "utf8"),
  );
  journal.entries = journal.entries.slice(0, 127);
  mkdirSync(join(dir, "meta"));
  writeFileSync(join(dir, "meta/_journal.json"), JSON.stringify(journal));
  for (const { tag } of journal.entries)
    copyFileSync(
      join(MIGRATIONS_FOLDER, tag + ".sql"),
      join(dir, tag + ".sql"),
    );
  const container = process.env.TEST_DATABASE_URL
    ? null
    : await new PostgreSqlContainer("postgres:16-alpine").start();
  const owned = await provisionIsolatedDatabase(
    process.env.TEST_DATABASE_URL ?? container!.getConnectionUri(),
    "upgrade",
    dir,
  );
  const legacy = new Pool({ connectionString: owned.connectionString });
  try {
    await legacy.query(`
 insert into campaigns(status) values ('invited_draft'),('account_claimed'),('listing_fee_pending'),('live'),('closed_pending_capture');
 insert into founder_prospects(product_name,created_by) values ('Synthetic','test');
 insert into campaign_drafts(campaign_id,prospect_id,created_by) select c.id,p.id,'test' from campaigns c cross join founder_prospects p;
 insert into campaign_vetting(campaign_id,draft_id,problem_text,updated_by) select campaign_id,id,'Keep this answer','test' from campaign_drafts;
 insert into campaign_affiliate_associations(campaign_id,affiliate_id,roster_membership) select id,gen_random_uuid(),'initial_roster' from campaigns where status='account_claimed';
 insert into association_compensation_agreements(association_id,campaign_id,source,base_percent,total_percent,affiliate_accepted_at,founder_accepted_at) select id,campaign_id,'standard_terms',35,35,now(),now() from campaign_affiliate_associations;
 insert into reservations(campaign_id,backer_identity_id,status,total_captured_cents) select id,gen_random_uuid(),'captured',2000 from campaigns where status='live';
 insert into reservations(campaign_id,backer_identity_id,status) select id,gen_random_uuid(),'pending_capture' from campaigns where status='closed_pending_capture'`);
    const snapshot = async () =>
      (
        await legacy.query("select * from reservations order by id")
      ).rows.concat(
        (
          await legacy.query(
            "select * from association_compensation_agreements",
          )
        ).rows,
      );
    const before = await snapshot();
    await runMigrations(legacy, MIGRATIONS_FOLDER);
    await runMigrations(legacy, MIGRATIONS_FOLDER);
    expect(await snapshot()).toEqual(before);
    expect(before).toHaveLength(3);
    expect(
      (await legacy.query("select data from pilot_campaigns")).rows,
    ).toEqual([{ data: { problem: "Keep this answer" } }]);
    expect(
      (
        await legacy.query(
          "select count(*) from campaigns where rules_version='review'",
        )
      ).rows[0].count,
    ).toBe("1");
  } finally {
    await legacy.end();
    await owned.drop();
    await container?.stop();
    rmSync(dir, { recursive: true });
  }
});

it("isolates mail delivery, retries the original message and never double-sends or contacts another recipient", async () => {
  await runMigrations(pool, MIGRATIONS_FOLDER);
  const address = "owned@example.org";
  const sender = "test@example.org";
  const origin = "https://pilot.example.org";
  expect(() => mailTarget(address, sender, origin, false)).toThrow();
  expect(() => mailTarget(address, sender, "http://localhost", true)).toThrow();
  expect(() => mailTarget("bad", sender, origin, true)).toThrow();
  const target = mailTarget(address, sender, origin, true);
  const ref = randomUUID();
  await pool.query(
    `insert into pilot_outbox(recipient,kind,reference,body,synthetic,created_at) values
      ($1,'receipt',$2,'Open /pilot/buyer/receipt <private>',false,now()),
      ($1,'return',$2,'Synthetic',true,now()),
      ('other@example.org','receipt',$2,'Other user',false,now()),
      ($1,'old',$2,'Expired',false,now()-interval '24 hours'),
      ($1,'purchase link',$2,'Stale link',false,now()-interval '1 hour')`,
    [address, ref],
  );
  const keys: (string | undefined)[] = [];
  const transport = {
    async send(message: import("../notifications/send.js").OutgoingEmail) {
      keys.push(message.idempotencyKey);
      expect(message.to).toBe(address);
      expect(message.text).toContain(origin + "/pilot/buyer/receipt");
      expect(message.html).toContain("&lt;private&gt;");
      if (keys.length === 1) throw Error("Simulated timeout after send");
      return { providerId: "accepted" };
    },
  };
  await expect(deliverPilotMail(pool, transport, target)).rejects.toThrow(
    "requires retry",
  );
  expect(
    (
      await pool.query(
        "select id from pilot_outbox where reference=$1 and sent_at is not null",
        [ref],
      )
    ).rowCount,
  ).toBe(0);
  const attempts = await Promise.all([
    deliverPilotMail(pool, transport, target),
    deliverPilotMail(pool, transport, target),
  ]);
  expect(attempts.flat()).toEqual(["accepted"]);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^pilot-v10\//);
  expect(keys[0]).toEqual(keys[1]);
  expect(await deliverPilotMail(pool, transport, target)).toEqual([]);
  expect(
    (
      await pool.query(
        "select kind from pilot_outbox where reference=$1 and sent_at is not null",
        [ref],
      )
    ).rows,
  ).toEqual([{ kind: "receipt" }]);
});
