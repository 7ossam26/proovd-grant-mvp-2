/**
 * Local-dev convenience only — NOT part of the production build.
 *
 * The local Founder counterpart to `seed-dev-admin.ts`, and limited the same
 * way: it creates an account with a password and stops. It writes no session,
 * no campaign and no claim, so the seeded person still signs in at `/signin`
 * and every `/api/founder` route still decides for itself.
 *
 * Enough to open Founder-guarded pages that read nothing from a campaign, such
 * as `/campaigns/reference/setup/campaign-reveal`.
 *
 * Usage (from backend/):
 *   npx tsx --env-file=../.env scripts/seed-dev-founder.ts
 *
 * Override the identity with SEED_FOUNDER_EMAIL / SEED_FOUNDER_PASSWORD. The
 * defaults are a `.local` address and an obviously-development password.
 */

import { eq } from 'drizzle-orm';
import { validateEnv } from '../src/env.js';
import { createDbPool, createDb } from '../src/db/client.js';
import { createAuth } from '../src/auth/auth.js';
import { createAuditWriter } from '../src/auth/audit.js';
import { seedAccount } from '../src/auth/seed.js';
import { user } from '../src/db/schema/auth.js';

const EMAIL = (process.env['SEED_FOUNDER_EMAIL'] ?? 'founder@proovd.local').toLowerCase();
const PASSWORD = process.env['SEED_FOUNDER_PASSWORD'] ?? 'DevFounder!Local1234';

async function main() {
  const env = validateEnv();

  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run: NODE_ENV is production. This script only makes a local Founder.');
    process.exitCode = 1;
    return;
  }

  const pool = createDbPool(env.DATABASE_URL);
  const db = createDb(pool);

  const auth = createAuth({
    db,
    baseUrl: env.APP_BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    adminReauthWindowSeconds: env.ADMIN_REAUTH_WINDOW_SECONDS,
    useSecureCookies: env.APP_BASE_URL.startsWith('https://'),
    sendResetPassword: async () => {
      /* Nothing to send: this script never triggers a reset. */
    },
  });

  try {
    const [existing] = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(eq(user.email, EMAIL))
      .limit(1);

    if (existing) {
      // Same rule as the Admin seed: never rewrite an existing account.
      console.log(`An account already exists for ${EMAIL} (role: ${existing.role}). Nothing was changed.`);
      return;
    }

    const seeded = await seedAccount(auth, createAuditWriter(db), {
      email: EMAIL,
      password: PASSWORD,
      name: 'Local Founder',
      role: 'founder',
      actor: 'script:seed-dev-founder',
    });

    console.log(`Seeded a local Founder account for ${seeded.email}. Sign in at /signin.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
