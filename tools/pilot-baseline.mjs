// Reproduce failures against the pre-pilot sources, without switching branches.
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { resolve, join, dirname, basename } from "node:path";
import { parseEnv } from "node:util";
import { provisionIsolatedDatabase } from "../backend/src/tests/helpers.ts";
const original = "e3388819a865";
const url = parseEnv(readFileSync(".env", "utf8")).TEST_DATABASE_URL;
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw Error("Local PostgreSQL required");
const env = {
  ...process.env,
  NODE_ENV: "test",
  VITE_PITCH_DEMO: "false",
  STRIPE_MODE: "test",
};
for (const key in env)
  if (/^(CALCOM|RESEND|GOOGLE|R2|STRIPE_(?!MODE))/.test(key)) delete env[key];
const root = realpathSync(".");
const current = process.argv.includes("--current");
const failed = readFileSync(process.argv[2], "utf8")
  .split(/\r?\n/)
  .filter((x) => /^ FAIL /.test(x) && x.includes(" > "));
if (!failed.length) throw Error("Pass the previous Vitest output path");
const pattern = [
  ...new Set(
    failed.map((x) =>
      x
        .split(" > ")
        .slice(1)
        .join(" ")
        .replace(/[^a-zA-Z0-9 _…-]/g, "."),
    ),
  ),
].join("|");
const folder = current ? root : mkdtempSync(join(root, ".pilot-baseline-"));
const archive = join(folder, "sources.tar");
const files = [
  ...new Set(
    failed.map((x) => {
      const parts = x.match(
        /^ FAIL +\|(frontend|backend)\| (src\/[\w.\/-]+\.test\.tsx?) > /,
      );
      if (!parts || parts[2].includes(".."))
        throw Error("Unrecognized test name");
      return parts[1] + "/" + parts[2];
    }),
  ),
];
try {
  if (!current) {
    for (const [cmd, args] of [
      [
        "git",
        [
          "archive",
          "--format=tar",
          "-o",
          archive,
          original,
          "backend",
          "frontend",
          "shared",
          "package.json",
          "tsconfig.base.json",
          "vitest.config.ts",
        ],
      ],
      ["tar", ["-xf", archive, "-C", folder]],
    ]) {
      if (spawnSync(cmd, args, { stdio: "inherit" }).status !== 0)
        throw Error("Failed extracting baseline");
    }
    for (const name of ["frontend", "backend"]) {
      const mods = join(name, "node_modules");
      cpSync(mods, join(folder, mods), {
        recursive: true,
        filter: (path) => !basename(path).startsWith(".vite"),
      });
    }
  }
  const owner = await provisionIsolatedDatabase(
    url,
    "baseline",
    join(folder, "backend/src/db/migrations"),
  );
  try {
    const result = spawnSync(
      process.execPath,
      [
        resolve("node_modules/vitest/vitest.mjs"),
        "run",
        ...files,
        "--maxWorkers=3",
        "--testNamePattern=" + pattern,
        "--reporter=json",
        "--outputFile=" +
          join(
            tmpdir(),
            (current ? "pilot-current" : "pilot-baseline") +
              (process.argv.includes("--remaining") ? "-remaining" : "") +
              ".json",
          ),
        "--minWorkers=1",
      ],
      {
        cwd: folder,
        stdio: "inherit",
        env: {
          ...env,
          DATABASE_URL: owner.connectionString,
          TEST_DATABASE_URL: owner.connectionString,
        },
      },
    );
    process.exitCode = result.status ?? 1;
  } finally {
    await owner.drop();
  }
} finally {
  if (
    !current &&
    dirname(realpathSync(folder)) === root &&
    /^\.pilot-baseline-[a-z0-9]+$/i.test(basename(folder))
  )
    rmSync(folder, { recursive: true, maxRetries: 3, retryDelay: 500 });
}
