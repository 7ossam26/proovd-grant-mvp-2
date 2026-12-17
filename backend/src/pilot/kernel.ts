import type { PoolClient, Pool } from "pg";
import { randomUUID } from "node:crypto";

export const DAY = 86_400_000;
export function months(time: number, count: number) {
  const d = new Date(time),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(d);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(day, last.getUTCDate()));
  return d.getTime();
}
export type Role = "founder" | "admin" | "creator" | "buyer" | "worker";
export type Actor = { role: Role; id: string };
export type Stage =
  | "setup"
  | "paid"
  | "ready"
  | "live"
  | "replacement"
  | "referrals"
  | "closed"
  | "archived";
const transitions: Record<Stage, Stage[]> = {
  setup: ["paid", "closed"],
  paid: ["ready", "closed"],
  ready: ["live", "closed"],
  live: ["replacement", "referrals", "closed"],
  replacement: ["live", "closed"],
  referrals: ["closed"],
  closed: ["archived"],
  archived: [],
};
export interface Answers {
  problem?: string;
  solution?: string;
  suggestedSite?: string;
  paidAt?: number;
  readyAt?: number;
  firstAt?: number;
  until?: number;
  removedAt?: number;
  paused?: string;
  additionalPauses?: string[];
  restarted?: boolean;
  restartedAt?: number;
}
export interface Campaign {
  id: string;
  product_id: string;
  name: string;
  seller: string;
  synthetic: boolean;
  stage: Stage;
  rules_version: number;
  revision: number;
  clock_at: Date | null;
  data: Answers;
}
export interface Services {
  provider?: import("./provider.js").PilotProvider;
  secret?: string;
  clock: () => number;
  synthetic: boolean;
  notify: (
    db: PoolClient,
    to: string,
    kind: string,
    ref: string,
    body: string,
  ) => Promise<void>;
}
export class Denied extends Error {
  constructor(
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}
export function check(
  ok: unknown,
  msg = "This step is unavailable.",
  status = 422,
): asserts ok {
  if (!ok) throw new Denied(msg, status);
}
export function transition(c: Campaign, to: Stage) {
  check(c.rules_version === 10 && transitions[c.stage]?.includes(to));
  c.stage = to;
}
// Keep the original primary reason readable by older Lab snapshots.
export function hasPause(a: Answers, reason: string) {
  return a.paused === reason || !!a.additionalPauses?.includes(reason);
}
export function pauseSales(a: Answers, reason: string) {
  if (!a.paused) a.paused = reason;
  else if (!hasPause(a, reason)) (a.additionalPauses ??= []).push(reason);
}
export function clearPause(a: Answers, reason: string) {
  if (a.paused === reason) a.paused = a.additionalPauses?.shift();
  else if (a.additionalPauses)
    a.additionalPauses = a.additionalPauses.filter((x) => x !== reason);
  if (!a.additionalPauses?.length) delete a.additionalPauses;
  if (!a.paused) delete a.paused;
}
export function availability(c: Campaign, now: number) {
  const a = c.data;
  const valid = c.rules_version === 10 && Object.hasOwn(transitions, c.stage);
  const deadline =
    c.stage === "paid"
      ? a.paidAt
      : c.stage === "ready"
        ? a.readyAt
        : c.stage === "replacement"
          ? a.removedAt
          : undefined;
  const cutoff = a.firstAt === undefined ? undefined : months(a.firstAt, 6);
  const exclusive =
    valid &&
    !a.excludedAt &&
    c.stage === "live" &&
    a.firstAt !== undefined &&
    now >= a.firstAt &&
    !!a.until &&
    now < a.until;
  const referral =
    valid &&
    ["live", "referrals"].includes(c.stage) &&
    cutoff !== undefined &&
    now >= a.firstAt! &&
    now < cutoff;
  return {
    exclusive,
    referral,
    support: valid,
    cutoff,
    deadline: deadline === undefined ? undefined : deadline + 7 * DAY,
    canSell:
      !a.paused && !a.shutdown && !a.disconnected && (exclusive || referral),
    blocked:
      a.paused || (!exclusive && !referral ? "Sales are closed." : undefined),
  };
}
export function qualifying(c: Campaign, now: number) {
  const { deadline } = availability(c, now);
  return (
    !!c.data.readyAt &&
    now >= c.data.readyAt &&
    !c.data.closed &&
    !c.data.withdrawal &&
    !c.data.promotionStop &&
    ((["ready", "replacement"].includes(c.stage) &&
      !!deadline &&
      now <= deadline) ||
      (c.stage === "live" && !!c.data.until && now < c.data.until))
  );
}
export async function transaction<T>(
  pool: Pool,
  fn: (db: PoolClient) => Promise<T>,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
export async function campaign(
  db: PoolClient,
  id: string,
  synthetic: boolean,
  lock = false,
): Promise<Campaign> {
  const c = (
    await db.query<Campaign>(
      "select c.*,p.name,p.synthetic,coalesce(o.founder_id,c.seller) as seller from pilot_campaigns c join pilot_products p on p.id=c.product_id left join pilot_claims o on o.seller=c.seller where c.id=$1 and p.synthetic=$2" +
        (lock ? " for update of c" : ""),
      [id, synthetic],
    )
  ).rows[0];
  check(
    c && c.rules_version === 10 && Object.hasOwn(transitions, c.stage),
    "Campaign unavailable.",
    404,
  );
  if(!synthetic)check(!c.clock_at&&!c.data.local&&!c.data.sellerSimulation&&!c.data.transfer&&
     !Object.values(c.data.destinations??{}).some(v=>v.destination.startsWith("acct_local_")),
     "Simulation evidence is unavailable.",404);
  return c;
}
export type Context = {
  hosted?:string;
  db: PoolClient;
  c: Campaign;
  actor: Actor;
  now: number;
  services: Services;
  ref: string;
};
export type Command = { kind: string; requestId: string; revision?: number };
export type Action = (ctx: Context) => Promise<Record<string, unknown> | void>;
export async function mutate(
  pool: Pool,
  services: Services,
  id: string,
  actor: Actor,
  cmd: Command,
  role: Role,
  action: Action,
) {
  check(actor.role === role, "Access denied.", 403);
  return transaction(pool, async (db) => {
    const c = await campaign(db, id, services.synthetic, true);
    check(
      role !== "founder" || c.seller === actor.id,
      "Campaign unavailable.",
      404,
    );
    const old = (
      await db.query(
        "select actor,role,kind from pilot_events where campaign_id=$1 and request_id=$2",
        [id, cmd.requestId],
      )
    ).rows[0];
    if (old) {
      check(
        old.actor === actor.id && old.role === role && old.kind === cmd.kind,
        "Request conflict.",
        409,
      );
      return { replay: true };
    }
    check(
      cmd.revision === undefined || c.revision === cmd.revision,
      "This page changed. Refresh to continue.",
      409,
    );
    const now =
      (c.synthetic ? c.clock_at?.getTime() : undefined) ?? services.clock();
    const evidence = await action({
      c,
      db,
      actor,
      services,
      now,
      ref: cmd.requestId,
    });
    await db.query(
      "update pilot_campaigns set stage=$2,data=$3,clock_at=$4,revision=revision+1 where id=$1",
      [id, c.stage, c.data, c.clock_at],
    );
    await db.query(
      "insert into pilot_events(campaign_id,revision,request_id,actor,role,kind,occurred_at,evidence) values($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        id,
        c.revision + 1,
        cmd.requestId,
        actor.id,
        role,
        cmd.kind,
        new Date(now),
        evidence ?? {},
      ],
    );
    return { replay: false };
  });
}
export async function createCampaign(
  db: PoolClient,
  seller: string,
  name: string,
  synthetic: boolean,
  existing?: string,
  predecessor?: string,
) {
  const product = existing ?? randomUUID();
  if (!existing)
    await db.query(
      "insert into pilot_products(id,seller,name,synthetic) values($1,$2,$3,$4)",
      [product, seller, name, synthetic],
    );
  const row = (
    await db.query(
      "insert into pilot_campaigns(product_id,seller,predecessor) select p.id,p.seller,$4 from pilot_products p left join pilot_claims o on o.seller=p.seller where p.id=$1 and coalesce(o.founder_id,p.seller)=$2 and p.synthetic=$3 returning id",
      [product, seller, synthetic, predecessor ?? null],
    )
  ).rows[0];
  check(row, "Product unavailable.", 404);
  return row.id as string;
}
