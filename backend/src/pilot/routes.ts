import { randomBytes, createHash } from "node:crypto";
import { providerServices } from "./provider.js";
import { changeAction, changeTasks } from "./replacement.js";
import { randomUUID } from "node:crypto";
import {
  sellerTasks,
  sellerAction,
  finishHosted,
  requestHosted,
} from "./seller.js";
import { readPolicyGate } from "../policies/policy-gate.js";
import { Router, json, type ErrorRequestHandler } from "express";
import { drizzle } from "drizzle-orm/node-postgres";
import { z } from "zod";
import type { Database } from "../db/client.js";
import type { AppConfig } from "../app.js";
import type { Auth } from "../auth/auth.js";
import {
  loadSession,
  requireRole,
  requireAdmin,
  requireFreshSession,
} from "../auth/guards.js";
import { REJECTION_FLOOR_MS } from "../auth/token-rejection.js";
import { requireDraftToken } from "../auth/token-middleware.js";
import type { TokenService } from "../auth/token-service.js";
import { seedAccount } from "../auth/seed.js";
import { createAuditWriter } from "../auth/audit.js";
import { readAdminReauthWindowSeconds } from "../settings/service.js";
import {
  Denied,
  check,
  transaction,
  campaign,
  mutate,
  type Context,
  type Actor,
} from "./kernel.js";
import {
  servicesFor,
  basics,
  nextStep,
  saveBasics,
  email,
  task,
  type Task,
} from "./pages.js";
import {
  invite,
  invitation,
  draftPage,
  pendingInvitation,
  resendInvitation,
} from "./invite.js";

import { bookingOptions, reviewPage, reviewAction } from "./reviews.js";
import { amendmentTasks, amendmentAction } from "./amendments.js";
import { terms } from "./revision10.js";
import {
  policyPage,
  policyAction,
  policyHistory,
  decidePolicy,
} from "./policies.js";
import { allowancePage, setupAction, setupPage } from "./setup.js";
import { decide, applicationPage } from "./application.js";
import {
  offerPage,
  offerAction,
  revisionPage,
  reviseOffer,
  reviewRevision,
} from "./offers.js";
import {
  importPage,
  importPayers,
  matchingTasks,
  matchCorrection,
} from "./referrals.js";
import { buyerPage, checkoutRouter } from "./checkout.js";
import { inventoryPage, supply } from "./delivery.js";
const uuid = z.string().uuid();
const command = z
  .object({
    kind: z.string().min(1).max(100),
    requestId: uuid,
    revision: z.number().int().nonnegative(),
    values: z.record(z.unknown()),
  })
  .strict();
const parser = json({ limit: "150kb" });
export function pilotRouter(
  db: Database,
  auth: Auth,
  config: AppConfig,
  tokens: TokenService,
) {
  const router = Router();
  const synthetic = config.pilotSimulation === true;
  if (
    synthetic &&
    (config.nodeEnv !== "test" ||
      !!config.pilotProviderRates ||
      !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(
        config.appBaseUrl,
      ) ||
      config.liveModeEnvironment.stripeMode !== "test" ||
      config.stripeGateway?.mode === "live")
  )
    throw Error("Pilot simulator disabled");
  const pool = db.$client,
    services =
      config.pilotProviderRates &&
      config.stripeGateway &&
      !synthetic &&
      config.nodeEnv !== "production" &&
      config.liveModeEnvironment.stripeMode === "test"
        ? providerServices(
            config.stripeGateway,
            config.appBaseUrl,
            config.authSecret,
            config.pilotProviderRates,
          )
        : servicesFor(synthetic);
  services.secret = config.authSecret;
  if (synthetic || services.provider)
    router.get("/api/pilot/terms", (req, res) => {
      if (req.query.download) res.attachment("Proovd-v10-review.txt");
      res
        .type("text/plain")
        .send(
          req.query.schedule === "A"
            ? terms.split(/\r?\n/).slice(430, 528).join("\n")
            : terms,
        );
    });
  if (synthetic) {
    router.get("/api/pilot/privacy", (_req, res) => {
      res
        .set("Cache-Control", "no-store")
        .type("text/plain")
        .send(
          [
            "Local pilot privacy and tracking notice · Fictional records only",
            "Use invented information. The local workspace stores account, product, purchase and support information on this computer. Anyone with access to the Lab can switch fictional roles or read its inbox.",
            "Proovd uses these details to check a product, provide access, track orders, resolve requests and calculate fees. Authorized reviewers handle private evidence. Sellers receive order details needed for support and fulfillment. Creators do not receive buyer identities.",
            "Sellers must give customers their own product privacy notice. Before providing prior customer addresses or another person's details, give them the appropriate notice and confirm permission. Prior payer checks use a protected product-specific match. They do not subscribe anyone to marketing.",
            "Account and security cookies maintain your session. The buyer cookie lets this browser retrieve purchases for 30 days. Choosing Remember Referral connects an eligible click to that session for up to 30 days, ending at the campaign referral cutoff. Skip it to continue without recording this click. You can still enter a buyer code manually. You may clear browser cookies and recover a receipt using the local inbox.",
            "Optional product email is a separate choice. You can unsubscribe in your receipt. Declining tracking or email updates does not change your purchase rights.",
            "Lab records persist across restarts. Required signed campaign records are retained for at least six years. Order, tax, dispute and fraud evidence may need to remain when other data is removed. The simulator sends no payment or email abroad. International transfers require separate review before live use.",
            "Use the local support workflow to request access, correction, deletion or review. A reviewer checks identity and records any preservation exception. Do not send test data externally.",
          ].join("\\n\\n"),
        );
    });
  }
  const founder = requireRole(auth, "founder");
  if (!synthetic && config.stripeGateway && config.pilotConnectClientId) {
    const gateway = config.stripeGateway;
    router.get("/api/founder/pilot/:id/return", founder, async (req, res) => {
      res.set({
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      });
      const id = uuid.parse(req.params.id);
      const state = z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .parse(req.query.state);
      const code = z.string().min(1).max(1024).optional().parse(req.query.code);
      await mutate(
        pool,
        services,
        id,
        { role: "founder", id: req.authUser!.id },
        { kind: "hostedReturn", requestId: randomUUID() },
        "founder",
        async (ctx) => {
          const verified = await finishHosted(ctx, gateway, state, code);
          return { ready: verified.ready, at: ctx.now, mode: gateway.mode };
        },
      );
      res.redirect(303, "/pilot/founder/" + id);
    });
  }
  const admin = requireAdmin(auth);
  const fresh = requireFreshSession(auth, () =>
    readAdminReauthWindowSeconds(db),
  );
  router.get("/api/founder/pilot/resolve/:id", founder, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const row = (
      await pool.query(
        "select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id left join pilot_claims o on o.seller=c.seller where (c.id=$1 or c.predecessor=$1) and coalesce(o.founder_id,c.seller)=$2 and p.synthetic=$3 and c.rules_version=10",
        [id, req.authUser!.id, synthetic],
      )
    ).rows[0];
    res.set("Cache-Control", "no-store").json(row ?? {});
  });
  router.get("/api/admin/pilot/resolve/:id", admin, async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { rows } = await pool.query(
      `select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id
       join campaign_drafts d on d.campaign_id=c.predecessor
       where p.synthetic=$2 and c.rules_version=10 and d.anonymised_at is null
       and (d.id=$1 or d.prospect_id=$1 or c.predecessor=$1 or c.id=$1)
       order by c.created_at desc limit 2`,
      [id, synthetic],
    );
    res.set("Cache-Control", "no-store").json(rows.length === 1 ? rows[0] : {});
  });
  router.get(
    "/api/creator/pilot/resolve/:id",
    requireRole(auth, "affiliate"),
    async (req, res) => {
      // An account-wide link must never choose a campaign for someone with several.
      const id =
        req.params.id === "earnings" ? null : uuid.parse(req.params.id);
      const { rows } = await pool.query(
        `select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id
       cross join lateral jsonb_array_elements(c.data->'partners') a
       where p.synthetic=$2 and c.rules_version=10 and a->>'account'=$3
       and (a->>'id'=$1::text or c.id::text=$1::text or
         ($1::text is null and a ? 'accepted' and not exists
           (select 1 from affiliate_prospects where claimed_user_id=$3)))
       limit 2`,
        [id, synthetic, req.authUser!.id],
      );
      res
        .set("Cache-Control", "no-store")
        .json(rows.length === 1 ? rows[0] : {});
    },
  );
  router.get("/api/admin/pilot/invite", admin, (_req, res) => {
    res.json({ revision: 0, page: invitation });
  });
  router.post(
    "/api/admin/pilot/invite",
    admin,
    fresh,
    parser,
    async (req, res) => {
      check(synthetic, "Invitations are closed.", 403);
      const cmd = command.parse(req.body);
      const id = await transaction(pool, async (client) => {
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [
          cmd.requestId,
        ]);
        const prior = (
          await client.query(
            "select campaign_id from pilot_events where actor=$1 and request_id=$2 and kind='invite'",
            [req.authUser!.id, cmd.requestId],
          )
        ).rows[0];
        if (prior) return prior.campaign_id;
        const result = await invite(
          client,
          tokens,
          services,
          req.authUser!.id,
          cmd.values,
        );
        await client.query(
          "insert into pilot_events(campaign_id,revision,request_id,actor,role,kind,occurred_at) values($1,0,$2,$3,'admin','invite',now())",
          [result.id, cmd.requestId, req.authUser!.id],
        );
        await services.notify(
          client,
          email.parse(cmd.values.email),
          "invitation",
          result.id,
          "/draft/" + result.raw + "/pilot",
        );
        return result.id;
      });
      res.json({ go: "/pilot/admin/" + id });
    },
  );
  const path = "/api/draft/:token/pilot";
  // A saved draft URL may identify the successor, but a used link cannot
  // authorize a session. Never put a raw invitation in the JSON response.
  router.get(path + "/resume", async (req, res) => {
    const started = Date.now();
    res.set("Cache-Control", "private, no-store");
    const raw = typeof req.params.token === "string" ? req.params.token : "";
    const ref = await tokens.resolveFounderDraftReference(raw);
    if (ref) {
      const row = (
        await pool.query(
          `select c.id, coalesce(o.founder_id,c.seller) owner, d.status, f.claimed_user_id
           from campaign_drafts d join campaigns l on l.id=d.campaign_id
           join founder_prospects f on f.id=d.prospect_id
           join pilot_campaigns c on c.predecessor=l.id
           join pilot_products p on p.id=c.product_id
           left join pilot_claims o on o.seller=c.seller
          where d.id=$1 and d.anonymised_at is null and l.rules_version='superseded'
            and c.rules_version=10 and p.synthetic=$2`,
          [ref.subject.campaignDraftId, synthetic],
        )
      ).rows[0];
      if (row?.status === "claimed" && row.claimed_user_id === row.owner) {
        const session = await loadSession(auth, req);
        if (session?.user.role === "founder" && row.owner === session.user.id) {
          res.json({ id: row.id });
          return;
        }
      } else if (
        row?.status === "sent" &&
        !row.claimed_user_id &&
        (await tokens.verify(raw, "founder_draft")).ok
      ) {
        res.json({ draft: true });
        return;
      }
    }
    const delay = REJECTION_FLOOR_MS - (Date.now() - started);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    res.json({});
  });
  router.all(path, requireDraftToken(tokens), parser, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const draft = req.draftSubject!.campaignDraftId;
    const proofName = "pilot-verified-" + draft;
    const proof = req.headers.cookie
      ?.split(/;\s*/)
      .find((v) => v.startsWith(proofName + "="))
      ?.slice(proofName.length + 1);
    const digest = (value: string) =>
      createHash("sha256").update(value).digest("hex");
    const verified = (c: Context["c"]) =>
      !!(
        proof &&
        c.data.verifiedBrowser &&
        c.data.verifiedBrowser.until > services.clock() &&
        c.data.verifiedBrowser.digest === digest(proof)
      );
    let issueProof: string | undefined;
    const row = (
      await pool.query(
        "select c.id,d.prospect_id,coalesce(d.override_recipient_email,p.email) email,c.seller,coalesce(o.founder_id,c.seller) as owner from pilot_campaigns c left join pilot_claims o on o.seller=c.seller join campaign_drafts d on c.predecessor=d.campaign_id join founder_prospects p on p.id=d.prospect_id where d.id=$1 and d.status='sent' and d.anonymised_at is null and p.claimed_user_id is null",
        [draft],
      )
    ).rows[0];
    check(row, "Request a new invitation.", 404);
    if (req.method === "GET") {
      const c = await transaction(pool, (client) =>
        campaign(client, row.id, synthetic),
      );
      res.json({
        revision: c.revision,
        page: draftPage(c, row.email, verified(c)),
      });
      return;
    }
    check(
      req.method === "POST" && synthetic,
      "This application is closed.",
      403,
    );
    const cmd = command.parse(req.body);
    let cookies: string[] = [];
    await mutate(
      pool,
      services,
      row.id,
      { role: "founder", id: row.owner },
      cmd,
      "founder",
      async (ctx) => {
        const { c, now, db: client } = ctx,
          a = c.data;
        // A resend could have completed while the request waited for the campaign.
        const valid = await client.query(
          "select id from secure_tokens where id=$1 and campaign_draft_id=$2 and scope='founder_draft' and revoked_at is null and claimed_at is null and expires_at>now()",
          [req.secureToken!.id, draft],
        );
        check(valid.rowCount, "Request a new invitation.", 401);
        const page = draftPage(c, row.email, verified(c));
        check(
          page.kind === cmd.kind ||
            page.secondary?.some((t) => t.kind === cmd.kind),
        );
        if (cmd.kind === "accept") {
          a.accepted = true;
          return;
        }
        if (cmd.kind === "email") {
          const address = email.parse(cmd.values.email);
          check(
            address === email.parse(row.email),
            "Use the invited email or request a new invitation.",
          );
          check(
            !a.codeSentAt || now - a.codeSentAt >= 30000,
            "Wait 30 seconds before resending.",
          );
          const issued = await tokens.issueFounderEmailCode(
            draft,
            address,
            drizzle(client),
          );
          await services.notify(
            client,
            address,
            "verification",
            ctx.ref,
            issued.code,
          );
          delete a.verifiedBrowser;
          a.codeSentAt = now;
          return;
        }
        if (cmd.kind === "verify") {
          const { code } = z
            .object({ code: z.string().regex(/^\d{6}$/) })
            .strict()
            .parse(cmd.values);
          const address = email.parse(row.email);
          const outcome = await tokens.verifyFounderEmailCode({
            campaignDraftId: draft,
            email: address,
            code,
          });
          check(outcome.ok, "Incorrect or expired code. Try again or resend.");
          const existing = await client.query(
            'select id from "user" where lower(email)=$1',
            [address],
          );
          issueProof = randomBytes(32).toString("hex");
          a.verifiedBrowser = {
            digest: digest(issueProof),
            until: services.clock() + 600000,
            existing: !!existing.rowCount,
          };
          return;
        }
        if (cmd.kind === "claim") {
          check(verified(c), "Verify your email again.");
          const { password } = z
            .object({ password: z.string().min(8).max(128) })
            .strict()
            .parse(cmd.values);
          const address = email.parse(row.email);
          let user = (
            await client.query(
              'select id,role from "user" where lower(email)=$1',
              [address],
            )
          ).rows[0];
          check(
            user ||
              (password.length >= 12 &&
                /[a-z]/.test(password) &&
                /[A-Z]/.test(password) &&
                /[^A-Za-z0-9\s]/.test(password)),
            "Choose 12 or more characters with uppercase, lowercase and a special character.",
          );
          if (!user)
            user = await seedAccount(auth, createAuditWriter(db), {
              name: a.greeting ?? "Founder",
              email: address,
              password,
              role: "founder",
            });
          check(user.role === "founder", "Use a Founder account.");
          const session = await auth.api
            .signInEmail({
              body: { email: address, password },
              asResponse: true,
            })
            .catch(() => null);
          check(
            session?.ok,
            "Sign-in failed. Resend the code and check your password.",
          );
          check(
            (await tokens.claimDraft(req.secureToken!.id, drizzle(client))).ok,
            "Invitation already used.",
            409,
          );
          if (row.owner !== row.seller || row.owner === user.id) {
            check(row.owner === user.id, "Campaign unavailable.", 404);
          } else
            await client.query(
              "insert into pilot_claims(seller,founder_id) values($1,$2)",
              [row.seller, user.id],
            );
          await client.query(
            "update founder_prospects set claimed_user_id=$2,claimed_at=now() where id=$1",
            [row.prospect_id, user.id],
          );
          await client.query(
            "update campaign_drafts set status='claimed' where id=$1",
            [draft],
          );
          delete a.verifiedBrowser;
          cookies = session.headers.getSetCookie();
          return { founder: user.id };
        }
        return saveBasics(ctx, cmd.kind, cmd.values);
      },
    );
    const options = {
      path: "/api/draft",
      httpOnly: true,
      secure: req.secure,
      sameSite: "strict" as const,
    };
    if (issueProof)
      res.cookie(proofName, issueProof, { ...options, maxAge: 600000 });
    else if (cookies.length || cmd.kind === "email")
      res.clearCookie(proofName, options);
    for (const cookie of cookies) res.append("Set-Cookie", cookie);
    res.json({ go: cookies.length ? "/pilot/founder/" + row.id : undefined });
  });
  for (const role of ["founder", "admin", "creator"] as const) {
    const guard =
      role === "admin"
        ? admin
        : role === "founder"
          ? founder
          : requireRole(auth, "affiliate");
    const url = "/api/" + role + "/pilot/:id";
    if (role !== "creator")
      router.get(url + "/customers.csv", guard, async (req, res) => {
        const text = await transaction(pool, async (client) => {
          const c = await campaign(
            client,
            uuid.parse(req.params.id),
            synthetic,
            true,
          );
          return csv({
            db: client,
            c,
            services,
            actor: { role, id: req.authUser!.id },
            now:
              (c.synthetic ? c.clock_at?.getTime() : undefined) ??
              services.clock(),
            ref: "",
          });
        });
        res
          .set("Cache-Control", "private, no-store")
          .attachment("customers.csv")
          .type("text/csv")
          .send(text);
      });
    router.get(url + "/record/:ref", guard, async (req, res) => {
      const id = uuid.parse(req.params.id),
        ref = uuid.parse(req.params.ref);
      const result = await transaction(pool, async (db) => {
        const c = await campaign(db, id, synthetic);
        const r = (
          await db.query(
            "select body,kind,digest,recorded_at from pilot_snapshots where id=$1 and campaign_id=$2",
            [ref, id],
          )
        ).rows[0];
        check(
          r &&
            ((role === "admin" && c.data.reviewer === req.authUser!.id) ||
              (["Terms notice", "Terms choice"].includes(r.kind) &&
                r.body.role === role &&
                r.body.participant === req.authUser!.id) ||
              (role === "founder" &&
                c.seller === req.authUser!.id &&
                [
                  "B1 B2",
                  "receipt",
                  "founder B4",
                  "policies",
                  "policy decision",
                ].includes(r.kind)) ||
              (role === "creator" &&
                r.body.participant === req.authUser!.id &&
                ["B1 B3", "creator B4", "destination"].includes(r.kind))),
          "Record unavailable.",
          404,
        );
        if (req.query.dates) {
          check(
            ["B1 B2", "B1 B3"].includes(r.kind),
            "Record unavailable.",
            404,
          );
          return {
            kind: "Campaign dates",
            body: await campaignDates(
              db,
              c,
              role === "creator" ? req.authUser!.id : undefined,
              r.kind === "B1 B3" ? r.body.participant : undefined,
            ),
          };
        }
        return r;
      });
      if (req.query.download) res.attachment("Proovd-" + ref + ".txt");
      res
        .set("Cache-Control", "no-store")
        .type("text/plain")
        .send(
          JSON.stringify(result, null, 2) +
            "\n\n" +
            (req.query.dates ? "" : (result.body.termsText ?? terms)),
        );
    });
    router.get(url, guard, async (req, res) => {
      const id = uuid.parse(req.params.id),
        actor: Actor = { role, id: req.authUser!.id };
      const result = await transaction(pool, async (client) => {
        const c = await campaign(client, id, synthetic);

        const ctx = {
          c,
          actor,
          services,
          now:
            (c.synthetic ? c.clock_at?.getTime() : undefined) ??
            services.clock(),
          db: client,
          ref: "",
        };
        const page = await rolePage(ctx);
        if (
          (role === "founder" ||
            (role === "admin" && c.data.reviewer === ctx.actor.id)) &&
          c.data.receipt &&
          c.data.offer &&
          c.data.plans?.length &&
          c.data.confirmed &&
          (c.data.draft || c.data.publicPage)
        ) {
          const preview = await buyerPage(ctx, undefined, true);
          if (preview.kind === "shop")
            (page.secondary ??= []).push({
              ...preview,
              kind: "previewShop",
              title: "Preview campaign",
              hint: preview.title,
            });
        }
        return {
          page,
          revision: c.revision,
          name: c.name,
          stage: c.stage,
          report: await report(ctx),
        };
      });
      res.set("Cache-Control", "no-store").json(result);
    });
    router.post(
      url,
      guard,
      ...(role === "admin" ? [fresh] : []),
      role === "founder" && synthetic ? json({ limit: "700kb" }) : parser,
      (req, res, next) =>
        role === "creator" && req.body?.kind === "payout"
          ? fresh(req, res, next)
          : next(),
      async (req, res) => {
        const cmd = command.parse(req.body),
          actor = { id: req.authUser!.id, role };
        let hosted: string | null = null;
        if (!synthetic)
          check(
            ((role === "founder" &&
              ["connect", "sellerStatus"].includes(cmd.kind) &&
              config.pilotConnectClientId) ||
              (role === "creator" &&
                cmd.kind === "payout" &&
                services.provider)) &&
              config.stripeGateway &&
              !(await readPolicyGate(db)).blocking,
            "Applications are closed.",
            403,
          );
        await mutate(
          pool,
          services,
          uuid.parse(req.params.id),
          actor,
          cmd,
          role,
          async (ctx) => {
            const page = await rolePage(ctx);
            check(
              (page.kind === cmd.kind && page.button) ||
                page.secondary?.some((t) => t.kind === cmd.kind && t.button),
            );
            if (!synthetic && role === "creator" && cmd.kind === "payout") {
              hosted =
                (await (
                  await import("./recipient.js")
                ).onboardRecipient(ctx, cmd.values)) ?? null;
              return { requested: true };
            }
            if (!synthetic && cmd.kind === "connect") {
              hosted = await requestHosted(
                ctx,
                config.stripeGateway!,
                config.pilotConnectClientId!,
                config.appBaseUrl.replace(/\/$/, ""),
                cmd.values,
              );
              return { requested: true };
            }
            if (["sellerStatus", "changeTax", "resolveTax"].includes(cmd.kind))
              return sellerAction(
                ctx,
                cmd.kind,
                cmd.values,
                config.stripeGateway,
              );
            if (cmd.kind === "resendInvitation")
              return resendInvitation(ctx, tokens, cmd.values);
            return roleAction(ctx, cmd.kind, cmd.values);
          },
        );
        res.set("Cache-Control", "no-store").json({ ok: true, hosted });
      },
    );
  }
  if (services.provider)
    router.use(
      ["/api/buyer/pilot", "/api/pilot/public"],
      async (_req, _res, next) => {
        check(
          !(await readPolicyGate(db)).blocking,
          "Provider verification is closed.",
          403,
        );
        next();
      },
    );
  router.use(checkoutRouter(pool, services));
  // Some older actions take a draft or prospect as their only identifier.
  // Cover those aliases too, before an old handler can mutate a shadow record.
  router.use(
    [
      "/api/founder/campaigns/:legacyId",
      "/api/admin/campaigns/:legacyId",
      "/api/admin/founders/:legacyId",
      "/api/admin/listing/campaigns/:legacyId",
      "/api/campaign/:legacyId",
    ],
    async (req, res, next) => {
      const key = req.params.legacyId;
      if (typeof key !== "string" || !uuid.safeParse(key).success)
        return next();
      const { rowCount } = await pool.query(
        `select 1 from pilot_campaigns where id=$1 or predecessor=$1
       union all select 1 from campaigns where id=$1 and rules_version<>'legacy'
       union all select 1 from campaign_drafts d join campaigns c on c.id=d.campaign_id
       where (d.id=$1 or d.prospect_id=$1) and c.rules_version<>'legacy' limit 1`,
        [key],
      );
      if (!rowCount) return next();
      res
        .status(404)
        .set("Cache-Control", "no-store")
        .json({ error: "unavailable" });
    },
  );
  const errors: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof Denied)
      res.status(err.status).json({ error: err.message });
    else if (err instanceof z.ZodError)
      res.status(422).json({
        error: "Check " + err.issues[0]?.path.join(" ") + " and try again.",
      });
    else next(err);
  };
  router.use(errors);
  return router;
}

import { csv, report, operations, opsAction } from "./report.js";
import { exitTasks, exitAction } from "./exit.js";
import { launchTasks, launchAction } from "./launch.js";
import { readyPage, readyAction } from "./ready.js";
import { rights, rightsAction } from "./rights.js";
import { partnerTasks, partnerAction, mine } from "./partners.js";
import { listing, sign, recordLinks, campaignDates } from "./listing.js";
import { matrix, run } from "./matrix.js";
import { correctionTasks, correctionAction } from "./corrections.js";
import { settlementTasks, settleAction } from "./settlement.js";
import { statement, moneyAction } from "./commissions.js";
import { proposeRate } from "./rates.js";
import { supportTasks, supportAction } from "./cases.js";
async function rolePage(ctx: Context): Promise<Task> {
  const { actor, c } = ctx;
  check(
    actor.role === "admin" ||
      (actor.role === "founder" && c.seller === actor.id) ||
      (actor.role === "creator" && mine(ctx)),
    "Campaign unavailable.",
    404,
  );
  if (
    actor.role === "admin" &&
    c.data.reviewer &&
    actor.id !== c.data.reviewer
  ) {
    const appeals = (await statement(ctx)).filter(
      (t) =>
        t.kind.startsWith("credit-") &&
        t.title === "Credit review · Second review" &&
        t.button,
    );
    return {
      ...task("restricted", "Assigned review required."),
      secondary: appeals,
    };
  }
  const tasks = partnerTasks(ctx);
  const page =
    actor.role === "creator"
      ? (tasks.shift() ??
        task("waiting", "We’ll let you know when there’s a match."))
      : await basePage(ctx);
  page.secondary = [
    ...(page.secondary ?? []),
    ...tasks,
    ...rights(ctx),
    ...launchTasks(ctx),
    ...exitTasks(ctx),
    ...operations(ctx),
    ...sellerTasks(ctx),
    ...revisionPage(ctx),
    ...changeTasks(ctx),
    ...(await matchingTasks(ctx)),
  ];
  if (actor.role !== "creator" && c.data.priorAgreements?.length) {
    page.links ??= [];
    for (const [i, id] of c.data.priorAgreements.entries())
      page.links.push({
        label: "Previous agreement " + (i + 1),
        url: "/api/" + actor.role + "/pilot/" + c.id + "/record/" + id,
      });
  }
  const bookings = await bookingOptions(ctx);
  if (bookings.length) {
    page.secondary.push(...bookings);
    page.links = [
      ...(page.links ?? []),
      {
        label: "Open local meeting",
        url: "/pilot/" + actor.role + "/" + c.id + "?view=demo",
      },
    ];
    page.details = [
      ...(page.details ?? []),
      "Demo confirmed · " + bookings[0].hint,
    ];
  }
  if (await pendingInvitation(ctx))
    page.secondary.push(
      task(
        "resendInvitation",
        "Resend invitation",
        "Send New Link",
        [],
        "Only the invited email can receive it. The previous link and verification code will stop working.",
      ),
    );
  page.secondary.push(
    ...(await policyHistory(ctx)),
    ...(await amendmentTasks(ctx)),
  );
  if (
    actor.role === "founder" &&
    c.stage === "setup" &&
    c.data.allowance &&
    (!c.data.application || c.data.application.decision === "Approve") &&
    !c.data.agreement &&
    !page.secondary.some((t) => t.kind === "allowance")
  )
    page.secondary.push({
      ...allowancePage(ctx),
      title: "Review affiliate access",
    });
  const editPolicies = policyPage(ctx, true);
  if (editPolicies) page.secondary.push(editPolicies);
  if (actor.role !== "creator" && c.data.receipt && c.data.agreement?.final) {
    page.links = [
      ...(page.links ?? []),
      ...recordLinks(
        actor.role,
        c.id,
        c.data.agreement!.final!,
        "Signed Agreement",
      ),
      ...recordLinks(actor.role, c.id, c.data.receipt.id, "Listing Receipt"),
    ];
  }
  page.secondary = [
    ...(page.secondary ?? []),
    ...(await supportTasks(ctx)),
    ...(await statement(ctx)),
    ...(await settlementTasks(ctx)),
    ...correctionTasks(ctx),
  ];
  return page;
}
async function basePage(ctx: Context): Promise<Task> {
  const { c, actor } = ctx;
  if (
    c.stage === "setup" &&
    c.data.sellerCheck?.ready &&
    c.data.allowance &&
    !c.data.application &&
    c.data.review?.status === "complete"
  ) {
    const pending = applicationPage(ctx);
    if (pending) return pending;
  }
  const ready = await readyPage(ctx);
  if (ready) return ready;
  const fee = listing(ctx);
  if (fee) return fee;
  const tests = matrix(ctx);
  if (tests) return tests;
  const review = await reviewPage(ctx);
  if (review) {
    const policies = policyPage(ctx);
    if (policies) review.secondary = [policies];
    return review;
  }
  const policies = policyPage(ctx);
  if (policies) return policies;
  const application = applicationPage(ctx);
  if (application) return application;
  const offer = offerPage(ctx);
  if (offer) return offer;
  if (actor.role === "founder" && c.data.offer && !c.data.prior)
    return importPage();
  if (actor.role === "founder" && c.data.prior) return inventoryPage(ctx);
  const setup = setupPage(ctx);
  if (setup) return setup;
  if (actor.role === "founder") return basics(c, nextStep(c));
  return task("waiting", "Waiting for the Founder.");
}
async function roleAction(
  ctx: Context,
  kind: string,
  values: Record<string, unknown>,
) {
  if (kind === "preferences" || kind.startsWith("ops"))
    return opsAction(ctx, kind, values);
  if (["withdraw", "protect", "privateReport", "leave"].includes(kind))
    return exitAction(ctx, kind, values);
  if (
    /^(draft$|revise-|style-|reviewPost-|publish-|inspect-|remove-|extend)/.test(
      kind,
    )
  )
    return launchAction(ctx, kind, values);
  if (
    [
      "editPage",
      "community",
      "submitPage",
      "approvePage",
      "welcome",
      "skipWelcome",
    ].includes(kind)
  )
    return readyAction(ctx, kind, values);
  if (/^(gift-|permission-|publication-|publicity$)/.test(kind))
    return rightsAction(ctx, kind, values);
  if (
    /^(assign$|partner$|decline$|payout$|details$|broken$|grant-|verify-|choose-)/.test(
      kind,
    )
  )
    return partnerAction(ctx, kind, values);
  if (["quote", "sign", "countersign", "listing", "taxRetry"].includes(kind))
    return sign(ctx, kind, values);
  if (kind.startsWith("run-")) return run(ctx, kind, values);
  if (kind === "investigate" || kind.startsWith("finding-"))
    return correctionAction(ctx, kind, values);
  if (/^(bill-|bypass$|documentLoss$)/.test(kind))
    return settleAction(ctx, kind, values);
  if (/^(credit|hold-|payoutCase-)/.test(kind))
    return moneyAction(ctx, kind, values);
  if (kind.startsWith("regional-")) return supportAction(ctx, kind, values);
  if (kind.startsWith("rate-")) return proposeRate(ctx, kind, values);
  if (/^(calendar$|search$|case-|mail-|resend-)/.test(kind))
    return supportAction(ctx, kind, values);
  if (
    ["profile", "potential", "split", "plan", "preview"].includes(kind) ||
    kind.startsWith("edit-")
  )
    return offerAction(ctx, kind, values);
  if (kind.startsWith("stock-") || kind.startsWith("activate-"))
    return supply(ctx, kind, values);
  if (kind === "addPayers")
    return importPayers(ctx, { ...values, mode: "Import emails" });
  if (kind === "prior") return importPayers(ctx, values);
  if (kind === "payerCorrection" || kind.startsWith("matchReview-"))
    return matchCorrection(ctx, kind, values);
  if (kind.startsWith("change-")) return changeAction(ctx, kind, values);
  if (kind === "requestRevision" || kind === "reviewRevision")
    return reviewRevision(ctx, kind, values);
  if (kind === "reviseOffer") return reviseOffer(ctx, values);
  if (kind === "decide") return decide(ctx, values);
  if (["allowance", "connect"].includes(kind))
    return setupAction(ctx, kind, values);
  if (/^(notifyTerms|answerTerms)-/.test(kind))
    return amendmentAction(ctx, kind, values);
  if (kind === "policyDecision") return decidePolicy(ctx, values);
  if (["policies", "propose"].includes(kind))
    return policyAction(ctx, kind, values);
  if (
    ["discounts", "check", "observe", "rescheduleDemo", "cancelDemo"].includes(
      kind,
    )
  )
    return reviewAction(ctx, kind, values);
  check(ctx.actor.role === "founder");
  return saveBasics(ctx, kind, values);
}
