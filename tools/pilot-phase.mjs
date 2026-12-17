import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const base = "docs/us-pilot-v10/";
const read = (file) => readFileSync(base + file, "utf8").replaceAll("\r", "");
const [num, mode, summary, status = "In progress"] = process.argv.slice(2);
const id = "V" + num.padStart(2, "0");
const group = readdirSync(base).find(
  (f) =>
    f.startsWith("Group-") &&
    readdirSync(base + f).some((g) => g.startsWith(id)),
);
const source = read(
  group + "/" + readdirSync(base + group).find((g) => g.startsWith(id)),
);
const lines = source.split("\n");
const header = (k) => lines.find((l) => l.startsWith("**" + k));
const suite = source.match(/^npx vitest run (.+)$/m)?.[1];
if (mode === "suite") console.log(suite ?? (id === "V26" ? "frontend/src/pilot" : ""));
if (mode === "read") {
  console.log(
    source
      .split("## Implementation")[1]
      .split("## Handoff")[0]
      .replace(/^> Build.*$/gm, ""),
  );
  const show = (file, items) => {
    const list = read("sources/Proovd-" + file + ".md").split("\n");
    for (const [a, b] of items)
      console.log(list.slice(+a - 1, +(b || a)).join("\n"));
  };
  show(
    "Terms-of-Service-v10",
    [...header("Read").matchAll(/L(\d+)(?:–(\d+))?/g)].map((m) => m.slice(1)),
  );
  show(
    "Screen-Changes",
    [...header("Screen").matchAll(/L(\d+)/g)].map((m) => [m[1], +m[1] + 5]),
  );
  for (const l of read("DEVELOPER-CHECKLIST.md")
    .split("\n")
    .filter((l) => l.includes("| " + id + " |"))) {
    console.log(l);
    show("Developer-Checklist", [[l.split("|")[2]]]);
  }
  console.log(
    read("TOS-V10-COVERAGE.md")
      .split("\n")
      .filter((l) => l.includes("| " + id + " |"))
      .join("\n"),
  );
}
if (["start", "record"].includes(mode)) {
  for (const file of [
    "PROGRESS.md",
    "DEVELOPER-CHECKLIST.md",
    "TOS-V10-COVERAGE.md",
  ]) {
    const progress = file === "PROGRESS.md";
    let src = read(file)
      .split("\n")
      .map((l) => {
        if (progress && l.startsWith("**Next checkpoint"))
          return (
            "**Next checkpoint** — " +
            id +
            ". Baseline e3388819, 2026-12-16. See handoffs for outstanding checks."
          );
        if (
          !(progress
            ? l.startsWith("| " + id + " |")
            : l.includes("| " + id + " |"))
        )
          return l;
        const cols = l.split("|");
        if (cols.at(-3).trim() === "Verified") return l;
        cols[cols.length - 3] = " " + (progress ? status : "In progress") + " ";
        if (summary) cols[cols.length - 2] = " Handoffs / " + id + " ";
        return cols.join("|");
      })
      .join("\n");
    if (summary && progress)
      src +=
        "\n### " +
        id +
        "\n\n" +
        new Date().toISOString().slice(0, 10) +
        " UTC · working tree. " +
        summary +
        "\n";
    writeFileSync(base + file, src);
  }
}
