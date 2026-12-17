import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runMigrations } from './db/migrate.js';

// Sentry must be initialised before any other import that might throw.
// We import it first so its auto-instrumentation wraps the Express setup.
let sentryInitialised = false;

async function main() {
  // ── Environment ────────────────────────────────────────────────────────────
  // loadEnv() exits non-zero on any schema failure or Stripe mode mismatch.
  const { loadEnv } = await import('./env.js');
  const env = loadEnv();

  // ── Sentry ─────────────────────────────────────────────────────────────────
  // §28.1: a raw token exists only in the delivered URL and never in a log or
  // an error. Sentry's default behaviour is to attach the request URL to every
  // event and every navigation breadcrumb, which would put draft and magic-link
  // tokens in a third-party system the moment anything threw on one of those
  // routes. The redaction rule lives beside the route definitions in
  // `auth/token-routes.ts` so the two cannot drift apart.
  if (env.SENTRY_DSN) {
    const Sentry = await import('@sentry/node');
    const { redactTokenUrl } = await import('./auth/token-routes.js');

    const scrub = (value: unknown): string | undefined =>
      typeof value === 'string' ? redactTokenUrl(value) : undefined;

    Sentry.init({
      dsn: env.SENTRY_DSN,
      environment: env.NODE_ENV,
      tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
      // sendDefaultPii stays off: these routes have no account behind them and
      // the Spec's privacy contract (§28.4) is narrower than Sentry's default.
      sendDefaultPii: false,
      beforeSend(event) {
        const url = scrub(event.request?.url);
        if (url && event.request) event.request.url = url;
        if (event.request?.query_string) delete event.request.query_string;
        return event;
      },
      beforeBreadcrumb(breadcrumb) {
        const url = scrub(breadcrumb.data?.['url']);
        if (url && breadcrumb.data) breadcrumb.data['url'] = url;
        return breadcrumb;
      },
    });
    sentryInitialised = true;
  }

  // ── Logger ─────────────────────────────────────────────────────────────────
  const { default: logger } = await import('./lib/logger.js');

  // ── Database ───────────────────────────────────────────────────────────────
  const { createDbPool, createDb } = await import('./db/client.js');
  const pool = createDbPool(env.DATABASE_URL);
  const db = createDb(pool);
  const { assertDatabaseMode }=await import("./pilot/isolation.js");
  assertDatabaseMode((await pool.query("select current_database() as name")).rows[0].name,false);

  // Run migrations before the server accepts requests.
  // The migrations folder is at dist/db/migrations/ in production (copied
  // by the Dockerfile) and src/db/migrations/ in development.
  //
  // NOT drizzle-orm's own `migrate()`: that wraps every pending file in one
  // transaction, and a fresh database then fails at 0009 with 55P04 because
  // 0008's enum value cannot be used in the transaction that added it.
  // `runMigrations` is drizzle-kit's per-file semantics — see db/migrate.ts.
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = path.join(__dirname, 'db', 'migrations');

  logger.info({ migrationsFolder }, 'Running database migrations');
  await runMigrations(pool, migrationsFolder);
  logger.info('Migrations complete');

  // ── First-boot settings seed (§6) ──────────────────────────────────────────
  // `requireFreshSession` reads the Admin reauthentication window from
  // `app_settings`, but an Admin cannot reach the settings surface until the
  // app is running and guarded. ADMIN_REAUTH_WINDOW_SECONDS — which env.ts
  // already refuses to boot without — provides the first value, recorded with
  // an honest actor and reason. It runs only while the setting is still unset;
  // once an Admin states a value the setting is authoritative and this is a
  // no-op.
  const { readAdminReauthWindowSeconds, seedAdminReauthWindow } = await import(
    './settings/service.js'
  );
  const seedResult = await seedAdminReauthWindow(db, env.ADMIN_REAUTH_WINDOW_SECONDS);
  const adminReauthWindowSeconds = await readAdminReauthWindowSeconds(db);
  if (adminReauthWindowSeconds === null) {
    throw new Error('Admin reauthentication window is unavailable after settings bootstrap');
  }
  logger.info(
    { adminReauthWindow: seedResult, adminReauthWindowSeconds },
    'Settings bootstrap',
  );

  // ── Express app ────────────────────────────────────────────────────────────
  const { createApp } = await import('./app.js');
  const { prerequisiteFacts } = await import('./env.js');
  const { createResendTransport, unconfiguredTransport } = await import(
    './notifications/resend-transport.js'
  );

  // §27.2 / §1.4. With no provider configured the transport refuses loudly
  // rather than silently swallowing a message — an Admin must never see an
  // invitation reported as sent when nothing left the building. The §6
  // prerequisites panel is already blocking on the same fact.
  const emailTransport = env.RESEND_API_KEY
    ? createResendTransport(env.RESEND_API_KEY)
    : unconfiguredTransport;

  // §12 uploads (tech-stack §9). Same shape, same reasoning: R2 is Track A4 and
  // an unconfigured deployment refuses uploads loudly rather than reporting a
  // file as stored when no bucket exists.
  const { createDevelopmentStorage, createR2Storage, unconfiguredStorage } = await import(
    './storage/object-storage.js'
  );
  const { MAX_UPLOAD_BYTES } = await import('./storage/media.js');
  const { objectStorageConfigured, schedulerConfigured } = await import('./env.js');
  const objectStorage = objectStorageConfigured(env)
    ? createR2Storage({
        accountId: env.R2_ACCOUNT_ID!,
        accessKeyId: env.R2_ACCESS_KEY_ID!,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
        bucket: env.R2_BUCKET!,
      })
    : // Local development, or a deployment that explicitly names a directory
      // for uploads (the pitch build, which has no R2 bucket: its uploads are
      // kept on the server's own disk, under the same one-time upload grants).
      env.NODE_ENV === 'development' || env.DEVELOPMENT_STORAGE_DIR
      ? createDevelopmentStorage({
          appBaseUrl: env.APP_BASE_URL,
          maxBytes: MAX_UPLOAD_BYTES,
          ...(env.DEVELOPMENT_STORAGE_DIR
            ? { directory: env.DEVELOPMENT_STORAGE_DIR }
            : {}),
        })
      : unconfiguredStorage;

  // §12's booking provider (tech-stack §12). Same shape again: an unconfigured
  // deployment renders no embed and accepts no webhook, rather than an empty
  // frame and anything that arrives.
  const { createCalcomScheduler, unconfiguredScheduler } = await import(
    './interviews/calcom.js'
  );
  const interviewScheduler = schedulerConfigured(env)
    ? createCalcomScheduler({
        apiKey: env.CALCOM_API_KEY!,
        webhookSecret: env.CALCOM_WEBHOOK_SECRET!,
        eventTypeLink: env.CALCOM_EVENT_TYPE_LINK!,
      })
    : unconfiguredScheduler;

  // §32.2's Stripe client, with the locked API version. `env.ts` fails closed
  // on any mode mismatch, so when the credentials are present the separation
  // §34 condition 5 asks about was already proven at boot. When they are
  // absent the refusing gateway takes their place — the same shape the email
  // transport, object storage, and the scheduler above already have, and
  // `prerequisiteFacts` reports the prerequisite unsatisfied rather than
  // recording a separation nothing demonstrated.
  const { stripeConfigured } = await import('./env.js');
  const { createStripeGateway, createUnconfiguredStripeGateway } = await import(
    './payments/stripe-client.js'
  );
  const rawStripeGateway = stripeConfigured(env)
    ? createStripeGateway({
        mode: env.STRIPE_MODE,
        apiVersion: env.STRIPE_API_VERSION!,
        secretKey: env.STRIPE_PLATFORM_SECRET_KEY!,
        platformAccountId: env.STRIPE_PLATFORM_ACCOUNT_ID!,
        platformWebhookSecret: env.STRIPE_WEBHOOK_SECRET_PLATFORM,
        connectWebhookSecret: env.STRIPE_WEBHOOK_SECRET_CONNECT,
        // §12 puts Stripe Tax on the listing Checkout; while this is false the
        // payment surface refuses loudly rather than charging an untaxed total.
        taxEnabled: env.STRIPE_TAX_ENABLED,
      })
    : createUnconfiguredStripeGateway(env.STRIPE_MODE);

  // §34's gate, as code. In test mode this returns the gateway unchanged —
  // §34's own first list permits test-mode engineering, and every condition is
  // verified by a product that runs. In live mode it refuses every money-or-
  // card operation while any of the eleven conditions is unsatisfied, and it
  // throws HERE, before the server listens, if the gateway carries an
  // operation whose disposition nobody has decided.
  const { guardLiveMoneyGateway } = await import('./live-mode/guard.js');
  const guardedGateway = guardLiveMoneyGateway(rawStripeGateway, {
    db,
    environment: prerequisiteFacts(env),
  });
  // A local test server can take pre-orders with nothing at Stripe behind them (2026-11-29): env.ts allows it only
  // in test mode on a loopback app, and the gateway answers only for its own stand-in account.
  const { withSimulatedPreorders } = await import('./payments/simulated-preorders.js');
  const stripeGateway = env.SIMULATED_PREORDERS ? withSimulatedPreorders(guardedGateway) : guardedGateway;

  // An affiliate's podcast (2026-11-19): with a Spotify developer app's keys,
  // a Spotify show's whole list of episodes is read from Spotify's Web API.
  // Unset, Admin lists it from Apple Podcasts, as before. A refusal from
  // Spotify is logged here and falls back the same way.
  const { createSpotifyApi } = await import('./affiliates/spotify-api.js');
  const spotify =
    env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET
      ? createSpotifyApi(
          { clientId: env.SPOTIFY_CLIENT_ID, clientSecret: env.SPOTIFY_CLIENT_SECRET, market: env.SPOTIFY_MARKET },
          { warn: (message) => logger.warn(message) },
        )
      : null;

  const publicDir = path.join(__dirname, '..', 'public');
  // Separate opt-in for later provider verification. Never enabled by the Lab.
  const pilotRates = process.env.PROOVD_PILOT_TEST_TAX_RATES;
  const pilotProviderRates:Record<string,number>|undefined = pilotRates ? JSON.parse(pilotRates) : undefined;
  if (pilotProviderRates && (env.NODE_ENV==="production"||env.SIMULATED_PREORDERS||env.STRIPE_MODE!=="test"||
      !stripeConfigured(env)||!env.APP_BASE_URL.startsWith("https://")||
      !Object.entries(pilotProviderRates).every(([state,bps])=>/^[A-Z]{2}$/.test(state)&& Number.isInteger(bps)&&bps>=0&&bps<=10000)))
    throw Error("Invalid isolated provider verification configuration");
  const pilotMailbox = process.env.PROOVD_PILOT_TEST_MAIL_TO;
  const mailTarget = pilotMailbox
    ? (await import("./pilot/outbox.js")).mailTarget(
        pilotMailbox, env.EMAIL_FROM, env.APP_BASE_URL,
        Boolean(pilotProviderRates && env.RESEND_API_KEY && !env.LOCAL_EMAIL_TESTING),
      )
    : undefined;
  const { app, tokens, notifier } = createApp(db, {
    ...(pilotProviderRates?{pilotProviderRates}:{}),
    appBaseUrl: env.APP_BASE_URL,
    nodeEnv: env.NODE_ENV,
    publicDir,
    authSecret: env.BETTER_AUTH_SECRET,
    // Better Auth fixes `freshAge` at construction. Read the authoritative
    // stored setting after migrations/bootstrap so its built-in sensitive
    // endpoints use the same window as Proovd's per-request Admin guards.
    adminReauthWindowSeconds,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    // Same posture, same boot refusal: a claimed invitation link keeps opening
    // for local work only, so the flow can be re-walked without a fresh invite.
    invitationLinksReusable: env.INVITATION_LINKS_REUSABLE,
    localEmailTesting: env.LOCAL_EMAIL_TESTING,
    liveModeEnvironment: prerequisiteFacts(env),
    prerequisiteEnvironment: prerequisiteFacts(env),
    emailTransport,
    objectStorage,
    interviewScheduler,
    stripeGateway,
    ...(env.STRIPE_CONNECT_CLIENT_ID ? {pilotConnectClientId:env.STRIPE_CONNECT_CLIENT_ID} : {}),
    simulatedListingPayments: env.SIMULATED_LISTING_PAYMENTS,
    ...(env.STRIPE_CONNECT_RETURN_URL && env.STRIPE_CONNECT_REFRESH_URL
      ? {
          stripeConnectUrls: {
            returnUrl: env.STRIPE_CONNECT_RETURN_URL,
            refreshUrl: env.STRIPE_CONNECT_REFRESH_URL,
          },
        }
      : {}),
    invitationContext: {
      appBaseUrl: env.APP_BASE_URL,
      // §27.8's published address, and the one the footer already renders.
      supportEmail: 'support@proovd.co',
      // Falls back to the support address so a half-configured deployment
      // still sends from somewhere real if a key is present without a From.
      fromAddress: env.EMAIL_FROM ?? 'support@proovd.co',
    },
    // §27.6. Unset → the internal notices do not send and the Admin queues are
    // where the due work is visible. Before Phase 22b this was never supplied
    // at all, so `internal_day_14_due` had a sender and no inbox.
    ...(env.INTERNAL_NOTIFICATION_EMAIL
      ? { internalRecipient: env.INTERNAL_NOTIFICATION_EMAIL }
      : {}),
    // §5.5 password reset for Founder, Affiliate, and Admin. Phase 22b gave it
    // a real sender: `createApp` sends it through the notifier, so it dedups on
    // the request, writes its audit row, and satisfies §27.2 like every other
    // message. An unconfigured transport still refuses loudly (§1.4).
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {}),
    ...(spotify ? { spotify } : {}),
  });

  // ── Scheduled work (§25.8) ─────────────────────────────────────────────────
  // Throws if it will not start. A deployment whose retention sweep never runs
  // keeps personal data past the window §25.8 sets, and should fail at boot
  // rather than serve traffic while quietly doing so.
  const { startScheduler } = await import('./jobs/scheduler.js');
  const scheduler = await startScheduler({
    ...(pilotProviderRates?{pilotSweep:async()=>{
      const {readPolicyGate}=await import("./policies/policy-gate.js");
      if((await readPolicyGate(db)).blocking)return;
      const {providerServices,providerSweep}=await import("./pilot/provider.js");
      await providerSweep(db.$client,providerServices(stripeGateway,env.APP_BASE_URL,env.BETTER_AUTH_SECRET,pilotProviderRates));
      if (mailTarget) {
        const { deliverPilotMail } = await import("./pilot/outbox.js");
        const accepted = await deliverPilotMail(db.$client, emailTransport, mailTarget);
        if (accepted.length) logger.info({ accepted }, "Pilot test messages accepted by provider");
      }
    }}:{}),
    db,
    storage: objectStorage,
    tokens,
    connectionString: env.DATABASE_URL,
    log: (message, detail) => logger.info(detail ?? {}, message),
    // §27.6's staffed inbox. Phase 21a's `internal_day_14_due` and 22b's
    // support-SLA and follow-up sweeps all read it; before this it was declared
    // on `SchedulerDeps` and never supplied, so those notices silently no-opped.
    ...(env.INTERNAL_NOTIFICATION_EMAIL
      ? { internalRecipient: env.INTERNAL_NOTIFICATION_EMAIL }
      : {}),
    // §12's interview reminder and reconciliation (Phase 09b). Both are no-ops
    // while §6's lead time is unset or the provider is unconfigured, and both
    // say so in the log rather than passing silently (§1.4).
    interviews: {
      scheduler: interviewScheduler,
      notifier,
      context: {
        supportEmail: 'support@proovd.co',
        fromAddress: env.EMAIL_FROM ?? 'support@proovd.co',
      },
    },
    // Phase 12a: the §14.6 evaluation runs inside the deadline sweep and needs
    // the gateway (for the refund) and the notifier (for the messages).
    listing: {
      gateway: stripeGateway,
      notifier,
      notificationContext: {
        appBaseUrl: env.APP_BASE_URL,
        supportEmail: 'support@proovd.co',
        fromAddress: env.EMAIL_FROM ?? 'support@proovd.co',
      },
    },
    // Phase 14a: the §17 launch sweep sends the campaign-live confirmations; the
    // §29.6 replacement sweep reuses the listing gateway above for its refund.
    launch: {
      notifier,
      context: {
        appBaseUrl: env.APP_BASE_URL,
        supportEmail: 'support@proovd.co',
        fromAddress: env.EMAIL_FROM ?? 'support@proovd.co',
      },
      // Two days into Ready to launch, a campaign launches by itself (2026-12-01), under the rules Admin's own launch
      // is held to: locally, without a ready Creator (as the readiness router allows).
      scheduleRules: { mode: stripeGateway?.mode ?? 'test', creatorlessLaunch: env.NODE_ENV === 'development' },
    },
    // Phase 15b: the §20 pre-charge reminder. Reuses the notifier and the magic
    // link's token service; an unconfigured transport refuses loudly anyway.
    backer: {
      notifier,
      fromAddress: env.EMAIL_FROM ?? 'support@proovd.co',
      appBaseUrl: env.APP_BASE_URL,
    },
  });
  logger.info('Job scheduler started');

  // ── Start ──────────────────────────────────────────────────────────────────
  // The canonical-redirect decision tech-stack §10 asks for, recorded here at
  // the deployment entrypoint rather than inside createApp: with
  // MARKETING_HOME_URL set, a request for exactly `/` 301s to the marketing
  // home (proovd.co), and every other route is untouched. A wrapper app rather
  // than a route on `app` because Express matches in registration order and
  // the SPA fallback would otherwise answer `/` first. In-app navigation to
  // `/` (the client-side router) still renders the platform home — the
  // redirect governs arrivals, which is what a canonical redirect is for.
  let listener = app;
  if (env.MARKETING_HOME_URL) {
    const { default: express } = await import('express');
    const outer = express();
    outer.get('/', (req, res) => {
      const target = new URL(env.MARKETING_HOME_URL!);
      // Preserve the query string — a marketing link's UTM parameters belong
      // to the marketing site it was aimed at.
      const search = req.originalUrl.includes('?')
        ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
        : '';
      res.redirect(301, target.origin + target.pathname + search);
    });
    outer.use(app);
    listener = outer;
  }

  const server = listener.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, stripeMode: env.STRIPE_MODE },
      'Proovd backend listening',
    );
  });

  // ── Graceful shutdown ──────────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    server.close(async () => {
      await scheduler.stop();
      await pool.end();
      logger.info('Shutdown complete');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  process.stderr.write(`[proovd] Unhandled startup error: ${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
