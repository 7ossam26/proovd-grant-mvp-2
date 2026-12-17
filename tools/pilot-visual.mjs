// Isolated visual checks for the real React surfaces. No application proxy or credentials.
import { createServer } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { amendmentTasks } from "../backend/src/pilot/amendments.ts";
import { rules, termsDigest } from "../backend/src/pilot/policies.ts";
import { offerPage, priced } from "../backend/src/pilot/offers.ts";
import { matchingTasks } from "../backend/src/pilot/referrals.ts";
import { inventoryPage } from "../backend/src/pilot/delivery.ts";
import { rateTask } from "../backend/src/pilot/rates.ts";
import { applicationPage } from "../backend/src/pilot/application.ts";
import { sellerPage } from "../backend/src/pilot/seller.ts";
import { setupPage } from "../backend/src/pilot/setup.ts";
import { reviewPage } from "../backend/src/pilot/reviews.ts";
import { basics } from "../backend/src/pilot/pages.ts";
import { draftPage } from "../backend/src/pilot/invite.ts";
const root = resolve("frontend");
const html = readFileSync(resolve(root, "index.html"), "utf8").replace(
  "/src/main.tsx",
  "/visual-entry.tsx",
);
const sample = {
  name: "Paper Kite",
  data: {
    greeting: "Alex",
    introProblem: "Receipts get lost between inboxes.",
    introSolution: "Export receipts in one click.",
    suggestedSite: "https://example.org/",
    followers: 1500,
  },
};
const email = "alex@example.org";
const check = await reviewPage({
  now: Date.UTC(2027, 0, 5),
  db: { query: async () => ({ rows: [] }) },
  actor: { role: "founder" },
  c: {
    data: {
      assets: {},
      problem: "p",
      solution: "s",
      site: { main: "https://example.org/" },
      positioning: "p",
      reach: true,
    },
  },
});
const founder = { role: "founder", id: "sample" };
const [amendment] = await amendmentTasks({
  actor: founder,
  c: {
    id: "fixture",
    data: {
      amendments: [
        {
          role: "founder",
          participant: "sample",
          previous: "earlier",
          version: termsDigest,
          material: true,
          summary: "Please review the updated Terms and both schedules.",
          at: Date.UTC(2027, 0, 1),
          effective: Date.UTC(2027, 0, 31),
          notice: "fixture",
          record: "earlier",
        },
      ],
    },
  },
});
const allowance = setupPage({
  actor: founder,
  c: {
    ...sample,
    data: {
      ...sample.data,
      problem: "p",
      solution: "s",
      site: {},
      reach: true,
      positioning: "p",
      assets: {},
      review: { status: "pending" },
      confirmed: {},
      headcount: 2,
    },
  },
});
const correction = applicationPage({
  actor: founder,
  c: {
    ...sample,
    stage: "setup",
    data: {
      positioning: "Save time on expenses.",
      sellerCheck: { ready: true },
      application: {
        decision: "Request changes",
        field: "positioning",
        reason: "Explain who saves time.",
      },
    },
  },
});
const testOffer = (preview, profile = false) =>
  offerPage({
    actor: founder,
    now: Date.UTC(2027, 1, 10),
    c: {
      ...sample,
      stage: "setup",
      data: {
        problem: "p",
        solution: "s",
        site: {},
        reach: true,
        positioning: "p",
        assets: {},
        review: { status: "complete" },
        confirmed: {},
        allowance: {},
        sellerCheck: { ready: true },
        application: { decision: "Approve" },
        profile: profile ? undefined : {},
        potential: 2,
        split: true,
        plans: preview
          ? [
              priced(
                {
                  name: "Entry",
                  audience: "For bookkeepers",
                  features: "Export receipts",
                  limits: "Five files per export",
                  devices: "Web, access during subscription",
                  billing: "Monthly",
                  price: "20",
                  intro: "18",
                  discount: "0",
                  entry: true,
                  highlight: false,
                },
                "local",
              ),
            ]
          : [],
      },
    },
  });
const [rate] = rateTask(
  { actor: { role: "buyer" }, now: Date.UTC(2027, 0, 1) },
  {
    state: "paid",
    data: {
      next: Date.UTC(2027, 1, 1),
      recurring: "Monthly",
      rates: [
        { id: "sample", amount: 2100, tax: 0, from: Date.UTC(2027, 1, 1) },
      ],
    },
  },
);
const stock = await inventoryPage({
  c: { id: "test", data: { plans: [{ id: "entry", name: "Entry" }] } },
  db: {
    query: async (s) => ({
      rows: s.includes("count(*)") ? [{ count: 1 }] : [],
    }),
  },
});
const [addition, correctionRequest] = await matchingTasks({
  actor: founder,
  c: { seller: founder.id, data: { prior: { count: 3 }, offer: {} } },
});
import { listing } from "../backend/src/pilot/listing.ts";
import { digest } from "../backend/src/pilot/policies.ts";
import { partnerTasks } from "../backend/src/pilot/partners.ts";
const plans = [{ name: "Entry", id: "one", billing: "Monthly", first: 2000 }];
const fixture = {
  ...sample,
  id: "sample",
  synthetic: true,
  stage: "setup",
  data: {
    problem: sample.data.introProblem,
    solution: sample.data.introSolution,
    plans,
    discounts: ["visuals", "branding"],
    runs: {
      one: {
        mode: "simulation",
        passed: true,
        scope: digest(JSON.stringify([null, plans, null, null, null, null])),
      },
    },
  },
};
const quote = listing({ actor: founder, c: fixture });
const offerSample = {
  ...fixture,
  stage: "ready",
  data: {
    ...fixture.data,
    profile: { email },
    finalApproval: 1,
    offer: { digest: "test" },
    partners: [
      {
        account: "sample",
        id: "fixture",
        channel: "Independent reviews",
        version: "test",
        bonus: true,
        state: "NY",
      },
    ],
    allowance: { scope: "Export receipts", amount: "Five files per export" },
  },
};
const [partner] = partnerTasks({
  actor: { role: "creator", id: "sample" },
  c: offerSample,
});
// A fixture for the same checkout component used by the buyer routes.
const checkout = {
  kind: "quote-monthly",
  title: "Subscribe for $20.00/month · Plus",
  hint: "Access after payment.",
  details: [
    "Buy Plus from Paper Kite.",
    "Plus\nBookkeepers\nExport expenses\n500 files per month\nWeb, personal use\n$20.00/month · Next charge 2027-01-17",
    "Includes the private community.",
  ],
  checkout: {
    seller: [
      "Sold by Alex Example · Paper Kite",
      "Product support · founder@example.org · Sample Street, NY",
      "Proovd checkout support · support@proovd.co",
    ],
    policies: [
      "Product terms · https://example.org/terms",
      "Use this plan for your own files.",
      "No published refund policy",
      rules,
    ],
  },
  links: [
    { label: "Read Terms and Schedules", url: "/api/pilot/terms" },
    { label: "Save Terms", url: "/api/pilot/terms?download=1" },
    { label: "Open product terms", url: "https://example.org/terms" },
  ],
  fields: [
    { key: "email", type: "email", label: "Purchase email" },
    {
      key: "phone",
      type: "tel",
      label: "Phone number (optional)",
      optional: true,
    },
    { key: "location", type: "text", label: "US state or DC · two letters" },
    {
      key: "code",
      type: "text",
      label: "Have a referral code?",
      optional: true,
    },
    {
      key: "eligible",
      type: "checkbox",
      label:
        "I’m in the US, at least 18, legally able to contract and authorized to pay.",
    },
    {
      key: "marketing",
      type: "checkbox",
      label: "Send product updates",
      optional: true,
    },
  ],
  button: "Review Order",
};
const pageFor = (kind) =>
  kind === "checkout"
    ? checkout
    : kind === "profile"
      ? testOffer(false, true)
      : kind === "partner"
        ? partner
        : kind === "quote"
          ? quote
          : kind === "rate"
            ? rate
            : kind === "stock"
              ? stock
              : kind === "addition"
                ? addition
                : kind === "request"
                  ? correctionRequest
                  : ["plan", "preview"].includes(kind)
                    ? testOffer(kind === "preview")
                    : kind === "correction"
                      ? correction
                      : kind === "connect"
                        ? sellerPage({ c: sample })
                        : kind === "amendment"
                          ? amendment
                          : kind === "allowance"
                            ? allowance
                            : kind === "check"
                              ? check
                              : kind === "demo"
                                ? { ...check, kind: "rescheduleDemo" }
                                : kind === "invite"
                                  ? draftPage(sample, email)
                                  : ["email", "code", "password"].includes(kind)
                                    ? draftPage(
                                        {
                                          ...sample,
                                          data: {
                                            accepted: true,
                                            reach: true,
                                            codeSentAt:
                                              kind === "email" ? undefined : 1,
                                            verifiedBrowser: {
                                              existing: false,
                                            },
                                          },
                                        },
                                        email,
                                        kind === "password",
                                      )
                                    : basics(sample, kind);
const config = {
  name: "pilot-visual",
  enforce: "pre",
  resolveId(id) {
    if (id === "/visual-entry.tsx") return resolve(root, "visual-entry.tsx");
  },
  load(id) {
    if (id.endsWith("/visual-entry.tsx"))
      return readFileSync(resolve("tools/pilot-visual.tsx"), "utf8");
  },
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname === "/compare") {
        const kind = url.searchParams.get("case");
        const motion =
          url.searchParams.get("motion") === "reduced" ? "&motion=reduced" : "";
        if (
          !/^(invite|problem|solution|website|reach|email|code|password|positioning|check|demo|amendment|allowance|connect|correction|plan|preview|profile|addition|request|stock|rate|quote|checkout|partner)$/.test(
            kind,
          )
        ) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("Content-Type", "text/html");
        return res.end(
          '<link rel="icon" href="data:,"><style>body{margin:0;display:flex}iframe{border:0;width:50vw;height:100vh}</style><iframe src="/visual?ref=' +
            kind +
            motion +
            '"></iframe><iframe src="/visual?pilot=' +
            kind +
            motion +
            '"></iframe>',
        );
      }
      if (url.pathname === "/visual") {
        res.setHeader("Content-Type", "text/html");
        // Allow repeatable reduced-motion checks without changing OS preferences.
        const content =
          url.searchParams.get("motion") === "reduced"
            ? html.replace(
                "<head>",
                `<head><script>
              const nativeMatch = window.matchMedia.bind(window);
              window.matchMedia = query => nativeMatch(query === "(prefers-reduced-motion: reduce)" ? "all" : query);
            </script>`,
              )
            : html;
        return res.end(await server.transformIndexHtml("/visual", content));
      }
      if (!url.pathname.startsWith("/api/")) return next();
      res.setHeader("Content-Type", "application/json");
      const kind = url.pathname.split("/")[3];
      const data = url.pathname.endsWith("/pilot")
        ? { revision: 1, page: pageFor(kind) }
        : {
            requests: [],
            workspace: {
              interview: { booking: null, embed: { available: false } },
              fee: null,
              listingPaid: false,
            },
            recipientName: "Alex",
            productName: sample.name,
            problem: sample.data.introProblem,
            solution: sample.data.introSolution,
            completeness: { problem: true, solution: true },
            profile: { fields: { email: { value: email } } },
            transcription: { available: false },
          };
      res.end(JSON.stringify(data));
    });
  },
};
const server = await createServer({
  root,
  plugins: [config],
  server: { host: "127.0.0.1", port: 4321, strictPort: true },
});
await server.listen();
