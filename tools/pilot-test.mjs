// node --import tsx tools/pilot-test.mjs 0 [other Vitest paths]
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { provisionIsolatedDatabase } from "../backend/src/tests/helpers.ts";
const url = parseEnv(readFileSync(".env", "utf8")).TEST_DATABASE_URL;
for (const key of Object.keys(process.env))
  if (/^(STRIPE|CALCOM|RESEND|GOOGLE|R2|PROOVD_PILOT)_/.test(key)) delete process.env[key];
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw Error("Local PostgreSQL required");
const [phase, ...more] = process.argv.slice(2);
const owner = await provisionIsolatedDatabase(url, "pilot");
try {
  const full = phase === "full";
  const suite = full
    ? null
    : spawnSync(process.execPath, ["tools/pilot-phase.mjs", phase, "suite"], {
        encoding: "utf8",
      }).stdout.trim();
  if (!full && !suite) throw Error("Missing suite");
  const command = full
    ? [
        process.env.npm_execpath ??
          join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
        "test",
      ]
    : [
        "node_modules/vitest/vitest.mjs",
        "run",
        suite,
        "backend/src/pilot",
        ...more,
      ];
  const result = spawnSync(process.execPath, command, {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: owner.connectionString,
      TEST_DATABASE_URL: owner.connectionString,
      VITE_PITCH_DEMO: "false",
      STRIPE_MODE: "test",
      RESEND_API_KEY: "",
    },
  });
  process.exitCode = result.status ?? 1;
} finally {
  await owner.drop();
}
