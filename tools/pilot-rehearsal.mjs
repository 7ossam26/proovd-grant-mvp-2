// Exercise loopback accounts in a newly seeded campaign. Print only assertion names.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { join } from "node:path";
import pg from "pg";
const base = "http://127.0.0.1:4310";
const url = new URL(parseEnv(readFileSync(".env", "utf8")).TEST_DATABASE_URL);
assert(
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.search,
);
const { name } = JSON.parse(
  readFileSync(
    join(
      process.env.LOCALAPPDATA ?? process.env.HOME,
      ".proovd-pilot/lab-v10.json",
    ),
    "utf8",
  ),
);
assert.match(name, /^proovd_lab_[a-f0-9]{16}$/);
url.pathname = "/" + name;
const db = new pg.Pool({ connectionString: url.toString() });
const lab = async (path, fields = {}) => {
  const response = await fetch(base + "/lab/" + path, {
    method: "POST",
    headers: { origin: base },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
  assert.equal(response.status, 303, path.split("/")[0]);
  return response.headers
    .getSetCookie()
    .map((x) => x.split(";")[0])
    .join("; ");
};
const cookie = {};
const get = async (role, tail = "") => {
  const path = ["ari", "noor"].includes(role)
    ? "creator"
    : role === "admin" || role === "founder"
      ? role
      : "buyer";
  const response = await fetch(base + "/api/" + path + "/pilot/" + id + tail, {
    headers: { cookie: cookie[role] ?? "" },
  });
  assert.equal(response.status, 200, "Read " + role);
  if (response.headers.has("set-cookie"))
    cookie[role] = response.headers.getSetCookie()[0].split(";")[0];
  return tail ? response.text() : response.json();
};
const submit = async (role, kind, values = {}, status = 200) => {
  const { revision } = await get(role);
  const path = ["ari", "noor"].includes(role)
    ? "creator"
    : role === "admin" || role === "founder"
      ? role
      : "buyer";
  const response = await fetch(base + "/api/" + path + "/pilot/" + id, {
    method: "POST",
    headers: {
      origin: base,
      cookie: cookie[role],
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ kind, revision, requestId: randomUUID(), values }),
  });
  assert.equal(response.status, status, "Submit " + kind.split("-")[0]);
  return response.json();
};
const row = async (sql, params = [id]) => (await db.query(sql, params)).rows[0];
const state = async () =>
  (await row("select data from pilot_campaigns where id=$1")).data;
const regression = ["order-edits", "pending-renewal", "late-payment"].find(
  (x) => process.argv[2] === x,
);
const revisions = process.argv[2] === "revisions";
const governance = process.argv[2] === "governance";
const exceptions = process.argv[2] === "exceptions";
const operations = process.argv[2] === "operations";
const replacement = process.argv[2] === "replacement";
let id =
  regression ||
  revisions ||
  governance ||
  exceptions ||
  operations ||
  replacement
    ? undefined
    : process.argv[2];
if (!id) {
  await lab(replacement ? "seed/sole" : "seed/live");
  id = (
    await row(
      "select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id where p.synthetic and c.stage='live' order by created_at desc limit 1",
      [],
    )
  ).id;
}
const a = await state();
for (const role of ["admin", "founder", "ari", "noor"])
  cookie[role] = await lab("as/" + role + "/" + id);
const [ari, noor] = a.partners;
const tick = (advance = "Stay", options = {}) =>
  lab("tick/" + id, {
    time: "",
    advance,
    edge: "Exact",
    payment: "Keep",
    delivery: "Keep",
    transfer: "Keep",
    listing: "Keep",
    tax: "Keep",
    refund: "Keep",
    ...options,
  });
const totals = async () => (await get("founder")).report.totals;
const csv = () => get("founder", "/customers.csv");
const check = async () => {
  const t = await totals();
  assert.deepEqual(t, (await get("admin")).report.totals);
  assert.equal(t["Your share"], 840);
  assert.equal(t.Fees, 1160);
  assert.equal((await get("ari")).report.totals.Earned, 1000);
  assert.equal((await get("noor")).report.totals.Earned, 0);
  const download = await csv();
  assert(!download.includes("@") && download.includes("Plus"));
  console.log(
    "PASS four roles, $20.00 gross, $8.40 seller, $10.00 creator, $1.60 platform, CSV withheld",
  );
};
const purchase = async (
  role,
  plan,
  click,
  code,
  email = role + "@example.org",
) => {
  const { page } = await get(role);
  if (click) await submit(role, "track", { code: click, consent: true });
  const kind = page.secondary.find((x) => x.kind === "quote-" + plan.id).kind;
  await submit(role, kind, { email, location: "NY", eligible: true, code });
  const pay = (await get(role)).page.kind;
  const recurring = plan.billing === "Monthly";
  if (recurring) await submit(role, pay, { accept: true }, 422);
  await submit(
    role,
    pay,
    recurring ? { accept: true, renew: true } : { accept: true },
  );
  const receipt = (await get(role)).page;
  assert.equal(receipt.kind, "receipt");
  assert.equal(
    receipt.secondary.some((x) => x.kind === "stop"),
    recurring,
  );
  return receipt;
};
try {
  if (regression) {
    const plus = a.plans.find((x) => x.billing === "Monthly");
    const entry = a.plans.find((x) => x.entry);
    const quote = (role, plan, code = "", email = role + "@example.org") =>
      submit(role, "quote-" + plan.id, {
        email,
        location: "NY",
        eligible: true,
        code,
      });
    const lastPayment = () =>
      row(
        "select p.*,o.paid_at,c.clock_at from pilot_payments p join pilot_orders o on o.id=p.order_id join pilot_campaigns c on c.id=o.campaign_id where c.id=$1 order by o.order_sequence desc,p.period desc limit 1",
      );
    if (regression === "order-edits") {
      const initial = readFileSync(
        "docs/us-pilot-v10/sources/Proovd-Terms-of-Service-v10.md",
        "utf8",
      ).replaceAll("\r\n", "\n");
      for (const suffix of ["", "?download=1"]) {
        const terms = await fetch(base + "/api/pilot/terms" + suffix);
        assert.equal(terms.status, 200);
        assert.equal(
          terms.headers.get("content-disposition")?.startsWith("attachment;") ??
            false,
          Boolean(suffix),
        );
        assert(
          (await terms.text()).replaceAll("\r\n", "\n") === initial,
          "Terms text differs from v10",
        );
      }
      console.log(
        "PASS both display and download match every line of Terms v10 including the schedules",
      );
      for (let i = 0; i < 16; i++) {
        const role = "edit" + i;
        const [oldPlan, newPlan] = i % 2 ? [plus, entry] : [entry, plus];
        await quote(role, oldPlan);
        const old = (await get(role)).page.kind;
        assert.match(old, /^pay-/);
        await submit(role, old.replace("pay-", "correct-"));
        await quote(role, newPlan);
        const current = (await get(role)).page;
        assert.match(current.kind, /^pay-/);
        assert.notEqual(current.kind, old);
        const saved = await row(
          "select data,state from pilot_orders where id=$1 and campaign_id=$2",
          [current.kind.slice(4), id],
        );
        assert.equal(saved.state, "quoted");
        assert.equal(saved.data.plan.id, newPlan.id);
        assert.equal(saved.data.plan.first, newPlan.first);
        assert.equal((await get(role)).page.kind, current.kind);
      }
      console.log(
        "PASS both directions of 16 same-time plan changes, order identity, price and reload",
      );
      for (const [role, first, last, code, expected] of [
        ["first", ari, noor, "", noor],
        ["second", noor, ari, "", ari],
        ["invalid", noor, ari, "invalid-code", ari],
        ["override", ari, noor, ari.code, ari],
        ["distinct", noor, ari, "", ari],
      ]) {
        const track = (who) =>
          submit(role, "track", { code: who.code, consent: true });
        await track(first);
        if (role === "distinct") {
          const now = Number(
            (await row("select clock_at from pilot_campaigns where id=$1"))
              .clock_at,
          );
          await tick("Stay", { time: new Date(now + 60000).toISOString() });
        }
        await track(last);
        await purchase(role, entry, "", code);
        assert.equal((await lastPayment()).creator, expected.account);
      }
      console.log(
        "PASS tied and distinct clicks, latest creator in both directions, invalid code fallback and valid code priority",
      );
    } else if (regression === "pending-renewal") {
      const email = "monthly@example.org";
      await purchase("customer", plus, "", "", email);
      await purchase("second", plus, "", "");
      const due = Number(
        (
          await row(
            "select data->>'next' as due from pilot_orders where campaign_id=$1",
          )
        ).due,
      );
      await tick("Stay", { time: new Date(due - 60000).toISOString() });
      const receipt = await purchase("refund", entry, "", ari.code);
      const report = receipt.secondary.find((t) =>
        t.kind.startsWith("report-"),
      ).kind;
      const claim = await submit("refund", report, {
        issue: "Other",
        details: "Duplicated billing item",
        outcome: "Refund",
      });
      await tick("Stay", { payment: "unknown" });
      await quote("returning", entry, ari.code, email);
      await submit("returning", (await get("returning")).page.kind, {
        accept: true,
      });
      assert.equal((await lastPayment()).status, "unknown");
      await quote("duplicate", entry, ari.code, email);
      await submit(
        "duplicate",
        (await get("duplicate")).page.kind,
        { accept: true },
        409,
      );
      await tick("Stay", { refund: "Broken" });
      await submit("admin", "case-" + claim.case, {
        action: "Immediate refund",
        message: "Confirmed billing error",
      });
      const refunds = () =>
        row(
          "select count(*)::int as attempts, count(posted)::int as posted from pilot_refunds where payment=$1",
          [report.slice(7)],
        );
      assert.equal((await refunds()).posted, 0);
      const time = new Date(due).toISOString();
      const counts = () =>
        row(
          "select count(*) filter(where period=1)::int as renewals, count(*) filter(where period=0 and status='unknown')::int as pending from pilot_payments p join pilot_orders o on o.id=p.order_id where o.campaign_id=$1",
        );
      await tick("Stay", { time, refund: "Working" });
      assert.deepEqual(await refunds(), { attempts: 1, posted: 1 });
      assert.deepEqual(await counts(), { renewals: 2, pending: 1 });
      assert.equal(Number((await lastPayment()).clock_at), due);
      await tick("Stay", { time, payment: "declined" });
      assert.deepEqual(await counts(), { renewals: 2, pending: 0 });
      assert.deepEqual(await refunds(), { attempts: 1, posted: 1 });
      console.log(
        "PASS duplicate purchase blocked, two due renewals and a refund continue during an unknown charge, no duplicates on replay",
      );
    } else {
      await tick("Referral cutoff", { edge: "Before", payment: "unknown" });
      await quote("late", plus, ari.code);
      await submit("late", (await get("late")).page.kind, {
        accept: true,
        renew: true,
      });
      const before = await lastPayment();
      assert.equal(before.status, "unknown");
      await tick("Referral cutoff", { edge: "After" });
      assert.equal((await lastPayment()).status, "unknown");
      await tick("1 day", { payment: "succeeded" });
      const paid = await lastPayment();
      assert.equal(paid.id, before.id);
      assert.equal(paid.status, "paid");
      assert.equal(paid.paid_at.getTime(), Number(paid.clock_at));
      assert.equal(paid.occurred_at.getTime(), paid.paid_at.getTime());
      assert.equal(paid.commission, 0);
      assert.equal(paid.fee, 0);
      assert.equal(paid.creator, null);
      console.log(
        "PASS payment succeeded after cutoff, actual charge time and no referral or platform fee",
      );
    }
  } else if (revisions) {
    const old = await get("founder", "/record/" + a.agreement.final);
    const preview = async (role) =>
      (await get(role)).page.secondary.find((t) => t.kind === "previewShop");
    const p = a.plans[0];
    await purchase("before", p, ari.code, "");
    const request = {
      confirm: true,
      reason: "Change monthly price for future customers",
    };
    await submit("founder", "change-request", request);
    const decision = {
      decision: "Allow revision",
      proof: "Reviewed price and scope",
    };
    await submit("founder", "change-review", decision, 422);
    await submit("admin", "change-review", decision);
    const {
      name,
      audience,
      features,
      limits,
      devices,
      billing,
      entry,
      highlight,
    } = p;
    await submit("founder", "change-edit-" + p.id, {
      name,
      audience,
      features,
      limits,
      devices,
      billing,
      entry,
      highlight,
      price: "21",
      discount: "0",
    });
    await submit("founder", "change-submit", { confirm: true });
    for (const plan of a.plans)
      await submit("admin", "change-run-" + plan.id, {
        access: "Pass",
        support: "Pass",
        evidence: "Local access verified",
      });
    await submit("founder", "change-quote", { confirm: true });
    await submit("founder", "change-sign", {
      sign: true,
      name: "Local Founder",
      authority: "Owner",
    });
    assert.equal((await state()).offer.id, a.offer.id);
    await submit("admin", "change-countersign", {
      sign: true,
      name: "Local Reviewer",
      authority: "Reviewer",
    });
    const next = await state();
    assert.equal(next.plans[0].first, 2100);
    assert.notEqual(next.offer.id, a.offer.id);
    assert.deepEqual(next.receipt, a.receipt);
    assert.equal(next.paidAt, a.paidAt);
    assert.equal(next.firstAt, a.firstAt);
    assert.equal(await get("founder", "/record/" + a.agreement.final), old);
    const shop = (await get("after")).page;
    for (const role of ["founder", "admin"])
      assert.deepEqual((await preview(role)).details, shop.details);
    await purchase("after", next.plans[0], ari.code, "");
    assert.deepEqual(
      (
        await db.query(
          "select (data->'plan'->>'first')::integer price from pilot_orders where campaign_id=$1 order by price",
          [id],
        )
      ).rows.map((x) => x.price),
      [2000, 2100],
    );
    console.log(
      "PASS paid replacement, seller and reviewer boundaries, new tests and signatures, original receipt and dates, two prices, both previews",
    );
  } else if (governance) {
    const open = async (type, extra = {}) => {
      const reference = "local-" + randomUUID();
      await submit("admin", "ops", {
        type,
        owner: "Review",
        verified: true,
        reference,
        ...extra,
      });
      const item = (await state()).operations.at(-1);
      assert(!JSON.stringify(await get("founder")).includes(reference));
      assert(!JSON.stringify(await get("ari")).includes(reference));
      return (action, details = {}, status = 200) =>
        submit(
          "admin",
          "ops-" + item.id,
          { action, proof: "Restricted review record", ...details },
          status,
        );
    };
    const privacy = await open("Privacy");
    await privacy("Record deletion", {}, 422);
    await privacy("Verify identity");
    await privacy("Record deletion", {}, 422);
    await privacy("Preserve required evidence");
    await privacy("Record deletion");
    await privacy("Review transfer");
    await privacy("Resolve");
    const incident = await open("Security incident");
    await incident("Record containment");
    await incident("Resolve", {}, 422);
    await incident("Notify affected parties");
    await incident("Resolve");
    console.log(
      "PASS restricted privacy review requires identity and retention evidence, security response requires notice",
    );
    const loss = await open("Abuse");
    const evidence = { direct: 500, share: 200, verified: true };
    await loss("Review apportioned loss", evidence, 422);
    await loss("Explain direct loss");
    await loss("Record response");
    await loss("Review apportioned loss", { ...evidence, share: 501 }, 422);
    await loss("Review apportioned loss", evidence);
    await loss("Resolve");
    assert.equal(
      +(await row("select count(*) n from pilot_invoices where campaign=$1")).n,
      0,
    );
    console.log(
      "PASS documented breach response before direct loss allocation, excess share refused and no automatic invoice",
    );
    const publicity = await open("Publication review");
    await publicity("Verify anonymous aggregate", {}, 422);
    await publicity("Withhold results");
    await publicity("Resolve");
    const aggregate = await open("Publication review");
    await aggregate("Verify anonymous aggregate", {
      anonymous: true,
      proof:
        "Combined cohorts only. No participant, customer, private term or single order can be inferred.",
    });
    await aggregate("Resolve");
    const confidential = await open("Confidentiality");
    await confidential("Restrict access");
    await confidential("Record exception");
    await confidential("Resolve");
    console.log(
      "PASS rejected unverified aggregate, withheld results and documented confidentiality exception in restricted review",
    );
    const rights = await open("Copyright", {
      signedNotice: true,
      location: "Private reference",
    });
    await rights("Removal and provider notice");
    await rights("Review repeat infringement");
    await rights("Record technical measures");
    await rights("Counter-notice", { counter: true });
    await rights("Court exception");
    await rights("Restore", {}, 422);
    await rights("Resolve");
    const item = (await state()).operations.at(-1);
    assert(item.technical && item.repeat && item.exception);
    assert.equal(
      +(
        await row(
          "select count(*) n from pilot_outbox where reference=$1 and kind='Copyright' and recipient='support@proovd.co'",
          [item.id],
        )
      ).n,
      1,
    );
    console.log(
      "PASS copyright agent routing, repeat review, technical measures, counter-notice and court exception",
    );
    const monthly = await purchase("shutdown", a.plans[0], ari.code, "");
    const allocation = async (receipt) =>
      row("select fee,commission from pilot_payments where id=$1", [
        receipt.secondary
          .find((x) => x.kind.startsWith("report-"))
          .kind.slice(7),
      ]);
    assert(ari.activated);
    const { email } = await row('select email from "user" where id=$1', [
      ari.account,
    ]);
    const conversion = await purchase(
      "conversion",
      a.plans[1],
      "",
      ari.code,
      email,
    );
    assert.deepEqual(await allocation(conversion), { fee: 144, commission: 0 });
    const repeat = await purchase("repeat", a.plans[1], "", noor.code, email);
    assert.deepEqual(await allocation(repeat), { fee: 0, commission: 0 });
    console.log(
      "PASS activated free trial, independent paid conversion, self-code denied and repeat fee excluded",
    );
    await submit("conversion", "opt-in");
    await submit("repeat", "opt-in");
    const subscribed = async () =>
      +(
        await row(
          "select count(*) n from pilot_orders where campaign_id=$1 and data->>'marketing'='true'",
        )
      ).n;
    assert.equal(await subscribed(), 2);
    const promo = await open("Promotion review");
    const reference = conversion.secondary
      .find((x) => x.kind.startsWith("report-"))
      .kind.slice(7);
    const { order_id } = await row(
      "select order_id from pilot_payments where id=$1",
      [reference],
    );
    const emailCheck = {
      order: order_id,
      sender: true,
      address: true,
      permission: true,
      proof:
        "Sample seller, accurate ad, postal address and working opt-out reviewed",
    };
    await promo("Resolve", {}, 422);
    await promo("Check email", { ...emailCheck, sender: false }, 422);
    await promo("Check email", { ...emailCheck, address: false }, 422);
    await promo("Check email", emailCheck);
    await promo("Check call or text", { consent: true }, 422);
    await promo("Check call or text", { approval: true }, 422);
    await promo("Check call or text", {
      approval: true,
      consent: true,
      proof: "Fictional separate written approval and channel consent",
    });
    await submit("repeat", "opt-out");
    await promo("Check email", emailCheck, 422);
    await promo("Withhold promotion");
    await promo("Resolve");
    assert.equal(await subscribed(), 0);
    assert.equal((await get("conversion")).page.kind, "receipt");
    console.log(
      "PASS checked sender, subject, ad and unsubscribe, separate call and text requirements and stale email permission rejected",
    );
    console.log(
      "PASS one opt-out suppresses both product orders, communications review recorded, service receipt preserved",
    );
    await get("earlier");
    await submit("earlier", "track", { code: noor.code, consent: true });
    await tick("1 ms");
    await submit("admin", "protect", {
      action: "Stop promotion",
      reason: "Documented restriction",
    });
    const earlier = await purchase("earlier", a.plans[1], "", ari.code);
    assert.deepEqual(await allocation(earlier), { fee: 1044, commission: 900 });
    const later = await purchase("later", a.plans[1], noor.code, ari.code);
    assert.deepEqual(await allocation(later), { fee: 144, commission: 0 });
    console.log(
      "PASS mandatory promotion stop rejects new clicks and codes while preserving earlier eligible credit",
    );
    const pay = monthly.secondary
      .find((x) => x.kind.startsWith("report-"))
      .kind.slice(7);
    const start = +(
      await row("select clock_at from pilot_campaigns where id=$1")
    ).clock_at;
    await submit("admin", "protect", {
      action: "Platform closure notice",
      ends: new Date(start + 86400000).toISOString(),
      reason: "Advance notice",
    });
    await tick("1 day", { refund: "Broken" });
    await submit("admin", "protect", {
      action: "Product shutdown",
      reason: "Documented product closure",
    });
    assert(!(await state()).shutdownReturns[0].posted);
    await tick("1 hour", { refund: "Working" });
    await tick();
    const result = await row(
      "select count(*) n,sum(amount) cents from pilot_refunds where payment=$1 and posted is not null",
      [pay],
    );
    assert.equal(+result.n, 1);
    assert(+result.cents > 0 && +result.cents < 2000);
    const receipt = (await get("shutdown")).page;
    assert(!receipt.secondary.some((x) => x.kind === "stop"));
    assert(receipt.details.some((x) => x.includes("Refund ·")));
    console.log(
      "PASS advance closure notice, stopped billing and one unused-period refund after provider recovery",
    );
  } else if (exceptions) {
    const instant = async () =>
      +(await row("select clock_at from pilot_campaigns where id=$1")).clock_at;
    const start = await instant();
    const sale = async (role) => {
      const receipt = await purchase(role, a.plans[0], ari.code, "");
      return receipt.secondary
        .find((x) => x.kind.startsWith("report-"))
        .kind.slice(7);
    };
    const payment = await sale("retry");
    const other = await sale("independent");
    const balance = async (key) =>
      (await row("select data from pilot_commissions where id=$1", [key])).data;
    const order = (
      await row("select order_id from pilot_payments where id=$1", [payment])
    ).order_id;
    const notice = {
      region: "NY",
      text: "Sample order reminder",
      authority: "local-rule",
      reviewed: true,
      at: new Date(start + 3600000).toISOString(),
    };
    await submit("admin", "search", { lookup: order });
    await submit(
      "admin",
      "regional-" + order,
      { ...notice, region: "CA" },
      422,
    );
    await submit("admin", "regional-" + order, notice);
    await submit("admin", "regional-" + order, notice, 422);
    await tick("1 hour");
    await tick();
    assert.equal(
      +(
        await row(
          "select count(*) n from pilot_outbox where kind='regional reminder' and reference=(select data->'regionalNotices'->0->>'id' from pilot_orders where id=$1)",
          [order],
        )
      ).n,
      1,
    );
    await submit("independent", "closeAccount", {
      confirm: true,
      cancel: true,
    });
    await submit("retry", "closeAccount", { confirm: true, cancel: false });
    assert((await get("retry")).page.secondary.some((t) => t.kind === "stop"));
    assert(
      !(await get("independent")).page.secondary.some((t) => t.kind === "stop"),
    );
    await submit("retry", "opt-in", {}, 422);
    console.log(
      "PASS regional reminder scoped and delivered once, closure with and without cancellation",
    );
    const complaint = {
      payment: other,
      kind: "Invalid referral",
      reference: "review-local",
      amount: 2000,
      evidence: "link-case",
    };
    await submit("admin", "investigate", complaint);
    const finding = "finding-" + (await state()).findings.at(-1).id;
    assert.equal((await balance(other)).status, "Held");
    assert.equal((await balance(payment)).status, "Pending");
    const decision = {
      checked: true,
      evidence: "verified-case",
      result: "Confirm",
    };
    await submit("admin", finding, decision);
    assert.equal((await state()).findings.at(-1).credit, 1000);
    assert.equal((await balance(other)).status, "Reversed");
    await submit("admin", finding, { ...decision, result: "Overturn" });
    assert.equal((await balance(other)).deduct, 0);
    console.log(
      "PASS invalid referral affects one sale, direct fee retained and overturned commission restored",
    );
    const loss = {
      payment,
      kind: "Processor cost",
      evidence: "local-cost-" + randomUUID(),
      covered: 500,
      fault: 100,
      recovered: 50,
      verified: true,
    };
    await submit("admin", "documentLoss", loss);
    await submit("admin", "documentLoss", loss, 409);
    const bill = await row(
      "select id,data from pilot_invoices where campaign=$1 and data ? 'costEvidence'",
    );
    const key = "bill-" + bill.id;
    assert.equal(bill.data.amount, 350);
    await submit(
      "admin",
      key,
      {
        action: "Pause after notice",
        amount: 100,
        authorized: true,
        proof: "early",
      },
      422,
    );
    const offset = {
      action: "Itemize offset",
      amount: 50,
      source: "Proovd obligation to this Founder",
      authorizedOffset: true,
      proof: "source-" + randomUUID(),
    };
    await submit("admin", key, { ...offset, source: "Creator pay" }, 422);
    await submit("admin", key, offset);
    await tick("1 ms");
    await submit("admin", key, { ...offset, action: "Apply offset" });
    await submit("admin", key, { ...offset, action: "Apply offset" }, 422);
    await submit("admin", key, {
      amount: 300,
      action: "Record payment",
      proof: "receipt-ref",
    });
    const recovery = {
      action: "Record recovery",
      amount: 75,
      proof: "recovery",
    };
    await submit("admin", key, recovery);
    await submit("admin", key, recovery, 422);
    assert.equal(
      (await row("select data from pilot_invoices where id=$1", [bill.id])).data
        .credited,
      75,
    );
    console.log(
      "PASS documented net cost, rejected protected offset, same-founder statement, later credit and replay",
    );
    await tick("7 days", { transfer: "Failed" });
    assert.equal((await balance(payment)).status, "Failed");
    const review = (action, extra = {}) =>
      submit("admin", "payoutCase-" + payment, {
        verified: true,
        proof: "secure-case",
        action,
        ...extra,
      });
    await review("Safeguard balance");
    await review("Required withholding", { cents: 100 });
    await review("Tax form delivered");
    assert.equal((await balance(payment)).status, "Safeguarded");
    await review("Verified alternate route");
    const pending = await balance(payment);
    assert.equal(pending.netSent, 900);
    assert(pending.destination.startsWith("acct_local_alt_"));
    await tick("1 hour", { transfer: "Available" });
    await tick();
    assert.equal((await balance(payment)).reference, pending.reference);
    assert.equal((await balance(payment)).status, "Available");
    console.log(
      "PASS failed payout protected, secure tax evidence, withholding, verified alternate and no duplicate",
    );
    const signed = {
      name: "Example",
      authority: "Owner",
      scope: "US website, no fee, organic only",
      start: new Date(await instant()).toISOString(),
      end: new Date((await instant()) + 86400000).toISOString(),
      signed: true,
      use0: "Paper Kite",
      use1: "Direct receipts only, net of returns, launch week",
      use4: "Reviewed sample quotation",
    };
    await submit("founder", "publicity", signed);
    const perm = (await state()).permissions.at(-1).id;
    await submit("admin", "permission-" + perm, { proof: "review" });
    const use = {
      action: "Record controlled use",
      proof: "local-use",
      scope: true,
    };
    await submit("admin", "publication-" + perm, { ...use, scope: false }, 422);
    await submit("admin", "publication-" + perm, use);
    await submit("admin", "publication-" + perm, {
      action: "Stop inaccurate use",
      proof: "correct",
    });
    await submit("admin", "publication-" + perm, use, 422);
    await submit("admin", "permission-" + perm, { proof: "removed" });
    const original = (await state()).permissions.at(-1);
    assert(
      original.removed &&
        original.proof === "review" &&
        original.removalEvidence === "removed",
    );
    assert.equal((await balance(payment)).reference, pending.reference);
    console.log(
      "PASS scoped publicity, separate accuracy review, stop, controlled removal and stable payout",
    );
    const creatorScope = {
      name: "Ari",
      authority: "Participant",
      use2: "Ari · verified channel only",
      use3: "First week, 10 USD earned, 1 USD withheld and 9 USD available, attributed. Disclose the commission relationship.",
      scope: signed.scope,
      start: signed.start,
      end: signed.end,
      signed: true,
    };
    await submit("ari", "publicity", { ...creatorScope, signed: false }, 422);
    await submit("ari", "publicity", creatorScope);
    const earnings = (await state()).permissions.at(-1);
    await submit("admin", "publication-" + earnings.id, use, 422);
    await submit("admin", "permission-" + earnings.id, {
      proof: "verified-net-earnings",
    });
    const reviewed = (await state()).permissions.at(-1);
    const record = await get("ari", "/record/" + reviewed.review);
    assert(record.includes(creatorScope.use3));
    await submit("admin", "publication-" + earnings.id, use);
    await tick("1 day");
    await tick();
    await submit("admin", "publication-" + earnings.id, use, 422);
    await submit("admin", "permission-" + earnings.id, {
      proof: "expired-copy-removed",
    });
    assert.equal(
      +(
        await row(
          "select count(*) n from pilot_outbox where reference=$1 and kind='remove publicity'",
          [earnings.id],
        )
      ).n,
      1,
    );
    assert.equal((await balance(payment)).reference, pending.reference);
    console.log(
      "PASS separate creator earnings signature, dated copy, approval, expiry, single removal notice and no payout change",
    );
    const exceptional = {
      ...loss,
      kind: "Unrecoverable paid commission",
      evidence: "commission-" + randomUUID(),
    };
    await submit("admin", "documentLoss", exceptional, 422);
    await submit("admin", "investigate", {
      ...complaint,
      payment,
      kind: "Bank dispute",
      reference: "bank-" + randomUUID(),
      evidence: "failure-to-deliver",
    });
    const bank = "finding-" + (await state()).findings.at(-1).id;
    await submit("admin", bank, decision);
    await submit(
      "admin",
      "documentLoss",
      { ...exceptional, covered: 1001 },
      422,
    );
    await submit("admin", "documentLoss", exceptional);
    const liability = await row(
      "select id,data from pilot_invoices where data->>'costEvidence'=$1",
      [exceptional.evidence],
    );
    assert.equal(liability.data.amount, 350);
    await submit("admin", "bill-" + liability.id, recovery);
    assert.equal(
      (await row("select data from pilot_invoices where id=$1", [liability.id]))
        .data.amount,
      275,
    );
    assert.equal((await balance(payment)).reference, pending.reference);
    console.log(
      "PASS unrecoverable commission requires a paid transfer and confirmed finding, caps loss, applies fault and later recovery",
    );
    const payout = { eligible: true, confirmed: true, status: "Verified" };
    const dest = (await state()).destinations;
    await submit("ari", "payout", { ...payout, confirmed: false }, 422);
    await submit("ari", "payout", { ...payout, status: "Identity pending" });
    assert(!(await state()).destinations[ari.account]);
    assert.deepEqual(
      (await state()).destinations[noor.account],
      dest[noor.account],
    );
    await submit("ari", "payout", payout);
    assert.notEqual(
      (await state()).destinations[ari.account].destination,
      dest[ari.account].destination,
    );
    assert.equal((await balance(payment)).reference, pending.reference);
    console.log(
      "PASS destination change fails closed until reverified and leaves other accounts and paid transfers intact",
    );
    const handoff = {
      action: "Disconnect seller",
      reason: "Seller ending provider access",
      reconciled: true,
      route:
        "Agreed alternate checkout, preserve remaining exclusivity and customer support",
    };
    await submit("admin", "protect", handoff);
    const after = await state();
    assert.equal(after.handoff.mode, "Planned");
    assert.equal(after.handoff.route, handoff.route);
    assert.equal(after.handoff.orders, 2);
    for (const creator of [ari, noor]) {
      assert.equal(
        +(
          await row(
            "select count(*) n from pilot_outbox where recipient=$1 and kind='seller disconnected' and reference in (select request_id::text from pilot_events where campaign_id=$2)",
            [creator.account, id],
          )
        ).n,
        1,
      );
    }
    assert.equal((await get("visitor")).page.kind, "closed");
    assert.equal((await get("retry")).page.kind, "receipt");
    console.log(
      "PASS planned route, retained orders and one notice to each creator, checkout closed with receipt available",
    );
  } else if (replacement) {
    const day = 86400000;
    assert.equal(a.posts.length, 1);
    const signed = "/record/" + a.agreement.final;
    const copy = await get("founder", signed);
    const timeline = async () =>
      JSON.parse(await get("founder", signed + "?dates=1&download=1")).body;
    const cutoff = (await timeline()).referralCutoff;
    const overdue = async () =>
      +(
        await row(
          "select count(*) total from pilot_outbox where kind='access overdue' and reference=$1",
          [noor.id],
        )
      ).total;
    await purchase("original", a.plans[1], ari.code, "");
    await get("tracked");
    await submit("tracked", "track", { code: ari.code }, 422);
    await submit("tracked", "track", { code: ari.code, consent: true });
    await tick("Stay", { time: new Date(noor.due - 1).toISOString() });
    assert.equal(await overdue(), 0);
    await tick("1 ms");
    await tick();
    assert.equal(await overdue(), 2);
    await submit("founder", "grant-" + noor.id, {
      method: "Code",
      trial: "TRIAL-" + randomUUID(),
      redeem: "https://example.org/redeem",
      instructions: "Use your private access once.",
    });
    await submit("founder", "verify-" + noor.id, { working: true });
    assert.equal((await state()).partners[1].activated, noor.due);
    assert.equal((await state()).firstAt, a.firstAt);
    console.log(
      "PASS 48-hour escalation to founder and support once, delayed trial activation and fixed launch",
    );
    const remove = async (post) =>
      submit("ari", "remove-" + post.id, {
        removed: new Date(
          +(await row("select clock_at from pilot_campaigns where id=$1"))
            .clock_at,
        ).toISOString(),
      });
    await remove(a.posts[0]);
    assert.equal((await get("anonymous")).page.kind, "closed");
    assert.equal((await get("original")).page.kind, "receipt");
    assert(!(await csv()).includes("@"));
    await tick("Replacement deadline");
    const slot = (await timeline()).replacementBy;
    await submit("ari", "draft", a.posts[0].body);
    const next = (await state()).posts.at(-1);
    await submit("admin", "reviewPost-" + next.id, {
      decision: "Approve",
      reason: "Replacement scope reviewed",
    });
    await submit("ari", "publish-" + next.id, {
      published: slot,
      url: "https://example.org/replacement",
      proof: "Verified live placement",
      live: true,
    });
    await submit("ari", "revise-" + next.id, {
      ...a.posts[0].body,
      claims: "Export reports with a limit of five.",
    });
    const amendment = (await state()).posts.at(-1);
    const review = {
      decision: "Approve",
      reason: "Accurate limit and permitted scope",
    };
    await submit("admin", "reviewPost-" + amendment.id, review, 422);
    await submit("admin", "reviewPost-" + amendment.id, {
      ...review,
      permission: "Separate permission for this edit with no additional fee.",
    });
    await submit("ari", "publish-" + amendment.id, {
      published: slot,
      url: "https://example.org/replacement",
      proof: "Live authorized correction",
      live: true,
    });
    const rights = await row(
      "select body->'rightsRecord' as scope from pilot_snapshots where id=$1",
      [amendment.id],
    );
    assert.equal(rights.scope.agreedRecord, ari.copy);
    assert.equal(new Date(rights.scope.cutoff).toISOString(), cutoff);
    const dates = await timeline();
    assert.equal(dates.referralCutoff, cutoff);
    assert.equal(Date.parse(dates.freshEnd), Date.parse(slot) + 14 * day);
    assert.equal(dates.publicEnd, dates.freshEnd);
    assert(!(await csv()).includes("@"));
    await submit("admin", "extend", {
      days: 2,
      reason: "Restored availability",
      authorized: true,
    });
    assert.equal((await timeline()).publicEnd, dates.freshEnd);
    await submit("founder", "extendAccept", { action: "Approve" });
    assert.equal((await timeline()).extensions.at(-1).noticeQueued, true);
    await tick("Stay", { time: dates.freshEnd });
    assert(!(await csv()).includes("@"));
    await tick("Public end");
    assert((await csv()).includes("original@example.org"));
    await purchase("tracked", a.plans[1], "", "");
    assert.equal((await get("ari")).report.totals.Earned, 1800);
    assert.equal((await timeline()).referralCutoff, cutoff);
    assert.equal(await get("founder", signed), copy);
    await tick("Referral cutoff");
    assert((await timeline()).closed);
    assert.equal(await get("founder", signed), copy);
    assert.equal((await get("original")).page.kind, "receipt");
    console.log(
      "PASS sole removal and exact deadline replacement, original clicks and agreement, fresh end, extension and CSV release",
    );
    const outside = async (when, expected) => {
      const reference = "external-" + randomUUID();
      await submit(
        "admin",
        "bypass",
        {
          reference,
          email: reference + "@example.org",
          time: new Date(when).toISOString(),
          subtotal: 2000,
          verified: true,
          proof:
            "Reviewed founder public purchase button. No written exception or referral.",
        },
        expected,
      );
      const invoice = await row(
        "select data from pilot_invoices where reference=$1",
        [reference],
      );
      assert.equal(invoice?.data.amount, expected === 200 ? 160 : undefined);
    };
    await outside(a.firstAt - 1, 422);
    await outside(a.firstAt, 200);
    await outside(Date.parse(slot) - 1, 422);
    await outside(Date.parse(slot), 200);
    await outside(Date.parse(dates.freshEnd), 200);
    await outside(Date.parse(dates.freshEnd) + 2 * day, 422);
    assert.equal((await get("anonymous")).page.kind, "closed");
    console.log(
      "PASS archived evidence uses actual sale time, excluding prelaunch, replacement gap and unrelated direct sale at extended end",
    );
    await lab("seed/sole");
    id = (
      await row(
        "select c.id from pilot_campaigns c join pilot_products p on p.id=c.product_id where p.synthetic and c.stage='live' order by created_at desc limit 1",
        [],
      )
    ).id;
    for (const role of ["founder", "ari"])
      cookie[role] = await lab("as/" + role + "/" + id);
    const other = await state();
    const record = "/record/" + other.agreement.final;
    const original = await get("founder", record);
    await remove(other.posts[0]);
    await tick("Replacement deadline");
    assert(!(await state()).listingRefund);
    await tick("Replacement deadline", { edge: "After" });
    const failure = JSON.parse(await get("founder", record + "?dates=1")).body;
    assert.equal(failure.closed, failure.replacementBy);
    assert(failure.closed && !failure.freshEnd);
    assert.equal(failure.listingRefund.amount, other.receipt.amount);
    await tick();
    assert.deepEqual(
      JSON.parse(await get("founder", record + "?dates=1")).body.listingRefund,
      failure.listingRefund,
    );
    assert.equal(await get("founder", record), original);
    console.log(
      "PASS missed replacement, dated closure, full listing return once and unchanged signed record",
    );
  } else if (operations) {
    const receipt = await purchase("customer", a.plans[0], ari.code, "");
    const payment = receipt.secondary
      .find((t) => t.kind.startsWith("report-"))
      .kind.slice(7);
    const { order_id: order } = await row(
      "select order_id from pilot_payments where id=$1",
      [payment],
    );
    const now = async () =>
      +(await row("select clock_at from pilot_campaigns where id=$1")).clock_at;
    const start = await now();
    const details = {
      issue: "Other",
      details: "Confirm access and receipt",
      outcome: "Refund",
    };
    const issue = await submit("customer", "report-" + payment, details);
    const key = "case-" + issue.case;
    const admin = async (kind) =>
      (await get("admin")).page.secondary.find((t) => t.kind === kind);
    for (const lookup of ["customer@example.org", order]) {
      await submit("admin", "search", { lookup });
      assert(await admin("resend-" + order));
    }
    await submit("admin", "resend-" + order);
    await submit("admin", key, {
      action: "Assign",
      message: "Local support",
      by: new Date(start + 3600000).toISOString(),
    });
    await submit("admin", key, {
      action: "Private note",
      message: "private-sample",
    });
    assert(!JSON.stringify(await get("customer")).includes("private-sample"));
    assert(!JSON.stringify(await get("founder")).includes("private-sample"));
    await tick("1 hour");
    await tick();
    assert((await admin(key)).details.some((x) => x.startsWith("Overdue")));
    assert.equal(
      +(
        await row(
          "select count(*) n from pilot_outbox where kind='overdue' and recipient='support@proovd.co' and reference=$1",
          [issue.case],
        )
      ).n,
      1,
    );
    assert.equal(
      +(
        await row(
          "select count(distinct recipient) n from pilot_outbox where kind='overdue' and reference=$1",
          [issue.case],
        )
      ).n,
      3,
    );
    await submit("admin", key, {
      action: "Buyer reply",
      message: "Reviewing your request.",
    });
    await submit("admin", key, {
      action: "Close",
      message: "Question resolved",
    });
    assert.equal(
      (await row("select data from pilot_cases where id=$1", [issue.case])).data
        .first,
      start,
    );
    console.log(
      "PASS verified email and receipt lookup, secure resend, private notes, assignment and one overdue escalation",
    );
    const secondReceipt = await purchase("relief", a.plans[0], ari.code, "");
    const paid = secondReceipt.secondary
      .find((t) => t.kind.startsWith("report-"))
      .kind.slice(7);
    const relief = await submit("relief", "report-" + paid, details);
    await tick("Stay", { refund: "Broken" });
    await submit("admin", "case-" + relief.case, {
      action: "Immediate refund",
      message: "Verified billing mistake",
    });
    await tick();
    assert.equal((await state()).paused, "Refund needs attention.");
    assert.equal((await get("blocked")).page.kind, "closed");
    assert.equal(
      +(
        await row(
          "select count(*) n from pilot_outbox where kind='escalation' and reference=$1",
          [paid],
        )
      ).n,
      1,
    );
    await tick("Stay", { refund: "Working" });
    await tick();
    assert.equal(
      +(
        await row("select count(*) n from pilot_refunds where payment=$1", [
          paid,
        ])
      ).n,
      1,
    );
    assert(!(await state()).paused);
    console.log(
      "PASS failed buyer refund pauses sales, one escalation, recovery to the original method and no duplicate payment",
    );
    const restricted = async (type, reference, reply, resolution) => {
      await submit("admin", "ops", {
        type,
        reference,
        owner: "Review",
        verified: true,
      });
      const record = (await state()).operations.at(-1);
      const key = "ops-" + record.id;
      assert(!JSON.stringify(await get("founder")).includes(reference));
      assert(!JSON.stringify(await get("ari")).includes(reference));
      await submit("admin", key, { action: "Respond", proof: reply });
      await submit("admin", key, { action: "Resolve", proof: resolution });
      const saved = (await state()).operations.at(-1);
      assert(saved.done && saved.done <= saved.deadline);
      assert(saved.log[0].includes(reply) && saved.log[1].includes(resolution));
    };
    await restricted(
      "Eligibility review",
      "LOCAL-E1 · independent channel, proposes scheduled shifts in CA",
      "Reviewer requested place of work, business facts, channel control and required hours. No assignment during review.",
      "Declined commission-only arrangement due to fixed work. Route separately for review. No worker classification assumed.",
    );
    await submit(
      "admin",
      "assign",
      {
        email: ari.email,
        name: "Local example",
        state: "CA",
        channel: "assigned shifts",
        address: "Example address",
        capacity: "Required service",
        eligible: false,
      },
      422,
    );
    assert.equal((await state()).partners.length, a.partners.length);
    console.log(
      "PASS restricted location and work review, unsuitable fixed duties excluded and existing assignments preserved",
    );
    const before = (await state()).firstAt;
    for (const [placement, disclosure, reason, decision] of [
      [
        "Text",
        "Disclosure after expansion",
        "Move free access and commission before expansion, with the recommendation in its language.",
        "Correct",
      ],
      [
        "Video",
        "Caption only",
        "Add spoken and on-screen disclosure and platform label. Synthetic presenter lacks rights and continuing identification.",
        "Decline",
      ],
      [
        "Audio",
        "Description only",
        "Disclose access and referral compensation in the recording itself.",
        "Correct",
      ],
      [
        "Live stream",
        "One opening statement",
        "Repeat the disclosure during the stream and add required labels.",
        "Correct",
      ],
    ]) {
      await submit("ari", "draft", {
        placement,
        method: "Organic",
        genuine: true,
        channel: ari.channel,
        destination: ari.code,
        claims: "Export a report",
        evidence: "Tested export with limits",
        rights: "Original words only",
        disclosure,
      });
      const post = (await state()).posts.at(-1);
      await submit("admin", "reviewPost-" + post.id, { decision, reason });
      await submit(
        "ari",
        "publish-" + post.id,
        {
          live: true,
          published: new Date(await now()).toISOString(),
          url: "https://example.org/review",
          proof: "Unapproved",
        },
        422,
      );
      assert.equal((await state()).posts.at(-1).reason, reason);
    }
    assert.equal((await state()).firstAt, before);
    console.log(
      "PASS disclosure corrections for four formats, synthetic presenter refused and launch unchanged",
    );
    await submit("admin", "protect", {
      action: "Pause purchases",
      reason:
        "Credible complaint about a specific public placement. Recheck product claims.",
    });
    assert.equal((await get("restrictedBuyer")).page.kind, "closed");
    assert.equal((await get("customer")).page.kind, "receipt");
    await restricted(
      "Abuse",
      "LOCAL-A1 · possible deceptive placement, order review",
      "Provided the evidence and requested the participant’s response. Unrelated orders and pay stay available.",
      "Review found no substantiated breach. No loss assessed. Remove the temporary restriction and notify support.",
    );
    await submit("admin", "protect", {
      action: "Resume purchases",
      reason: "Reviewed response, claim not substantiated.",
    });
    assert.equal((await get("restrictedBuyer")).page.kind, "shop");
    await restricted(
      "Confidentiality",
      "LOCAL-C1 · identifiable results and custom bonus request",
      "Withhold small cohort. Signed agreement alone does not allow names, orders, private negotiations or paid promotion.",
      "No publication. Protect private results and analytics through three years after participation. Restrict unreleased assets until release, credentials while usable and protected secrets or data longer.",
    );
    await restricted(
      "Privacy",
      "LOCAL-P1 · verified buyer request while order is active",
      "Limit access to case owner. Stop optional contact. Do not remove billing evidence, disputes or acceptance records.",
      "Preserve the order and signed history. Any transfer requires prior privacy and security review.",
    );
    assert.equal((await get("customer")).page.kind, "receipt");
    console.log(
      "PASS protective pause and reply, resumption, private data restriction and retained order",
    );
    const intake = {
      type: "Copyright",
      reference: "Restricted case",
      owner: "Review",
      verified: true,
      location: "Restricted work and item reference",
    };
    await submit("admin", "ops", intake, 422);
    await submit("admin", "ops", { ...intake, signedNotice: true });
    const record = (await state()).operations.at(-1).id;
    const update = (action, status = 200) =>
      submit(
        "admin",
        "ops-" + record,
        { action, proof: "Reviewed evidence", counter: true },
        status,
      );
    await update("Removal and provider notice");
    await update("Counter-notice");
    const restore = (await state()).operations.at(-1).restore;
    await tick("Stay", { time: new Date(restore - 1).toISOString() });
    await update("Restore", 422);
    await tick("1 ms");
    await update("Restore");
    assert.equal((await state()).operations.at(-1).done, restore);
    assert(!JSON.stringify(await get("founder")).includes("Restricted case"));
    console.log(
      "PASS restricted notice, evidence, forwarded counter-notice and restoration at the first permitted instant",
    );
    await submit("admin", "protect", {
      action: "No-fault notice",
      reason: "Local rehearsal",
    });
    const ends = (await state()).noticeEnds;
    await tick("Stay", { time: new Date(ends - 1).toISOString() });
    assert(!(await state()).closed);
    await tick("1 ms");
    assert.equal((await state()).closed, ends);
    assert.equal((await get("customer")).page.kind, "receipt");
    await restricted(
      "Handoff review",
      "LOCAL-H1 · request for review after participation ended",
      "Review delivered through support. Preserve order service, taxes, payments, claims, privacy and confidentiality.",
      "Ending participation does not cancel the separate subscription. Confirm continuing service and route an explicit cancellation to order management.",
    );
    console.log(
      "PASS 14-day notice, surviving receipt and timely post-closure review",
    );
  } else if (process.argv[2]) {
    await check();
  } else {
    assert.equal(a.receipt.amount, 2500);
    const [plus, entry] = a.plans;
    const first = await purchase("first", plus, noor.code, ari.code);
    const group = first.links.find((link) => link.label === "Join Community");
    assert(group?.url.startsWith("/api/buyer/pilot/"));
    assert.equal(
      (
        await fetch(base + group.url, {
          headers: { cookie: cookie.first },
          redirect: "manual",
        })
      ).status,
      302,
    );
    assert.equal(
      (await fetch(base + group.url, { redirect: "manual" })).status,
      404,
    );
    await submit("first", "opt-in");
    await submit("first", "opt-in");
    assert.equal((await get("founder")).report.rows[0].marketing, true);
    await submit("first", "opt-out");
    assert.equal((await get("founder")).report.rows[0].marketing, false);
    console.log(
      "PASS scoped private community, repeat subscription preference and opt-out",
    );
    await check();
    for (const [p, n] of [
      [ari, 5],
      [noor, 3],
    ]) {
      const kind = "gift-" + p.id;
      const offer = (await get("founder")).page.secondary.find(
        (t) => t.kind === kind,
      );
      await submit("founder", kind, {
        points: offer.fields[0].choices.find((s) => s.startsWith(n + " ")),
        confirm: true,
      });
    }
    await purchase("second", plus, ari.code, "INVALID");
    assert.equal((await totals())["Your share"], 1580);
    assert.equal((await get("ari")).report.totals.Earned, 2100);
    console.log("PASS two independent bonuses and invalid code fallback");
    await tick("Stay", { tax: "825" });
    const oneTime = await purchase("third", entry, noor.code, "");
    assert(!oneTime.links.some((link) => link.label === "Join Community"));
    const third = await row(
      "select * from pilot_payments where order_id in (select id from pilot_orders where campaign_id=$1) order by tax desc limit 1",
    );
    assert.equal(third.fee, 1098);
    assert.equal(third.tax, 149);
    assert.equal(third.commission, 954);
    await tick("Stay", { tax: "0" });
    console.log("PASS one-time sale, 8.25% simulated tax excluded from fees");
    await tick("7 days", { transfer: "Sent" });
    const payout = async () =>
      row(
        "select data from pilot_commissions where campaign=$1 and creator=$2 limit 1",
        [id, ari.account],
      );
    assert.equal((await payout()).data.status, "Sent");
    await tick("1 hour", { transfer: "Available" });
    assert.equal((await payout()).data.status, "Available");
    await tick("1 day", { transfer: "Bank arrival" });
    assert((await payout()).data.bank);
    await tick("Public end", { edge: "Before" });
    assert(!(await csv()).includes("@"));
    await tick("Public end");
    assert((await csv()).includes("first@example.org"));
    console.log("PASS payout timeline and privacy at actual public end");
    await tick("1 day");
    await tick("1 day");
    await purchase("late", entry, ari.code, "");
    const known = await submit("recovered", "find", {
      email: "first@example.org",
    });
    const unknown = await submit("stranger", "find", {
      email: "nobody@example.org",
    });
    assert.deepEqual(known, unknown);
    const token = (
      await row(
        "select body from pilot_outbox where kind='purchase link' and recipient='first@example.org' and body like $1 order by created_at desc limit 1",
        ["%" + id + "%"],
      )
    ).body.split("#recover=")[1];
    await submit("recovered", "recover", { token });
    assert.equal(
      (await get("recovered")).page.links[0].url,
      first.links[0].url,
    );
    await tick("30 days");
    await tick("30 days");
    const key = first.details.find((x) => x.startsWith("Order ")).slice(6);
    const renewals = await row(
      "select count(*) count,sum(fee) fees from pilot_payments where period>0 and order_id=$1 and status='paid'",
      [key],
    );
    assert.equal(+renewals.count, 2);
    assert.equal(+renewals.fees, 0);
    await submit("first", "stop");
    await tick("Referral cutoff");
    assert.equal((await get("first")).page.kind, "receipt");
    assert.equal((await get("fresh")).page.kind, "closed");
    assert.equal(
      (await row("select stage from pilot_campaigns where id=$1")).stage,
      "archived",
    );
    console.log(
      "PASS late referral, recovery, two zero-fee renewals, cancellation, archive",
    );
    const original = id;
    await lab("repeat/" + original);
    id = (
      await row(
        "select id from pilot_campaigns where product_id=(select product_id from pilot_campaigns where id=$1) and id<>$1 and stage='live' order by created_at desc limit 1",
        [original],
      )
    ).id;
    const repeat = await state();
    await purchase("first", repeat.plans[0], repeat.partners[0].code, "");
    assert.equal((await totals()).Fees, 0);
    assert.equal((await get("ari")).report.totals.Earned, 0);
    console.log(
      "PASS same buyer in a second campaign for this product, no second fee or credit",
    );
    const sale = async (role) => {
      const receipt = await purchase(
        role,
        repeat.plans[0],
        repeat.partners[0].code,
        "",
      );
      return receipt.secondary
        .find((x) => x.kind.startsWith("report-"))
        .kind.slice(7);
    };
    const issue = async (role, payment, amount) => {
      const result = await submit(role, "report-" + payment, {
        issue: "Other",
        details: "Voluntary adjustment",
        outcome: "Refund",
      });
      await submit("admin", "case-" + result.case, {
        action: "Approve refund",
        message: "Verified payment",
        amount: String(amount),
      });
      const refunded = await row(
        "select sum(amount) amount from pilot_refunds where payment=$1",
        [payment],
      );
      assert.equal(+refunded.amount, amount);
    };
    const amounts = async (payment, credit, reduction) => {
      const adj = await row(
        "select count(*) entries,coalesce(sum(credit),0) credit,coalesce(sum(reduction),0) reduction from pilot_adjustments where payment=$1",
        [payment],
      );
      assert.equal(+adj.entries, 1);
      assert.equal(+adj.credit, credit);
      assert.equal(+adj.reduction, reduction);
    };
    for (const [role, amount, credit, reduction] of [
      ["full", 2000, 1160, 1000],
      ["half", 1000, 580, 500],
    ]) {
      const payment = await sale(role);
      await issue(role, payment, amount);
      await amounts(payment, credit, reduction);
    }
    const paid = await sale("paid"),
      partial = await sale("partial"),
      pending = await sale("pending");
    await tick("7 days", { transfer: "Sent" });
    await tick("1 hour", { transfer: "Irreversible" });
    await tick("1 hour");
    await issue("pending", pending, 2000);
    await tick("1 hour", { transfer: "Available" });
    await amounts(pending, 160, 0);
    await issue("paid", paid, 2000);
    await amounts(paid, 160, 0);
    await issue("partial", partial, 1000);
    await amounts(partial, 80, 0);
    const failed = await sale("failed");
    await tick("7 days", { transfer: "Sent" });
    await tick("1 hour", { transfer: "Irreversible" });
    await tick("1 hour");
    await issue("failed", failed, 2000);
    await tick("1 hour", { transfer: "Failed" });
    await tick("Stay");
    await amounts(failed, 1160, 1000);
    console.log(
      "PASS four protected and unprotected refund examples, pending credit succeeds or fails, replay",
    );
    const eligibleAtStart = (await state()).firstAt;
    await tick("Referral cutoff");
    const beforeAnniversary = new Date(eligibleAtStart);
    beforeAnniversary.setUTCFullYear(beforeAnniversary.getUTCFullYear() + 1);
    const noticeAt = beforeAnniversary.getTime() - 14 * 86400000;
    const reminders = async () =>
      Number(
        (
          await row(
            "select count(*) as count from pilot_outbox where kind='annual reminder' and reference in(select id::text||'-1' from pilot_orders where campaign_id=$1)",
            [id],
          )
        ).count,
      );
    await tick("Stay", { time: new Date(noticeAt - 1).toISOString() });
    assert.equal(await reminders(), 0);
    await tick("Stay", { time: new Date(noticeAt).toISOString() });
    assert((await reminders()) > 0);
    const notified = await reminders();
    await tick("Stay");
    assert.equal(await reminders(), notified);
    console.log(
      "PASS annual reminder at 14 days, archived subscription and replay",
    );
    await lab("seed/live");
    id = (
      await row(
        "select id from pilot_campaigns where stage='live' order by created_at desc limit 1",
        [],
      )
    ).id;
    cookie.admin = await lab("as/admin/" + id);
    cookie.founder = await lab("as/founder/" + id);
    await tick("Stay", { collection: "Short $1" });
    const one = (await state()).plans.find((p) => p.billing === "One-time");
    await purchase("shortfall", one, "", "");
    assert.equal((await state()).paused, "Collection failed.");
    const bill = await row(
      "select id,data from pilot_invoices where campaign=$1",
    );
    assert.equal(bill.data.amount, 100);
    assert.equal(bill.data.paid, 44);
    assert.equal((await totals()).Fees, 44);
    const retest = {
      action: "Retest",
      proof: "Rechecked plan collection",
      amount: 0,
    };
    await submit("admin", "bill-" + bill.id, retest, 422);
    await tick("Stay", { collection: "Full fee" });
    await submit("admin", "bill-" + bill.id, retest);
    assert(!(await state()).paused);
    assert.equal((await totals()).Fees, 44);
    console.log(
      "PASS short collection, itemized debt, blocked reopen and successful matrix retest",
    );
    const charge = await row(
      "select id from pilot_payments where provider_id=(select reference from pilot_invoices where campaign=$1)",
      [id],
    );
    const owed = async () =>
      (await row("select data from pilot_invoices where campaign=$1")).data
        .amount;
    await submit("admin", "investigate", {
      payment: charge.id,
      kind: "Duplicate",
      reference: "Local bank review",
      evidence: "Reviewed sale",
      amount: 900,
    });
    const review = "finding-" + (await state()).findings[0].id;
    const finding = {
      checked: true,
      evidence: "Itemized review",
      result: "Confirm",
    };
    await submit("admin", review, finding);
    assert.equal((await totals()).Credits, 44);
    assert.equal(await owed(), 72);
    await submit("admin", review, { ...finding, result: "Overturn" });
    assert.equal(await owed(), 100);
    assert.equal((await totals()).Credits, 0);
    console.log(
      "PASS partial correction limited to collected fee, remaining debt offset and reversal",
    );
    for (const [level, boundary] of [
      ["paid", "Ready deadline"],
      ["ready", "Posting deadline"],
    ]) {
      await lab("seed/" + level);
      id = (
        await row(
          "select id from pilot_campaigns where stage=$1 order by created_at desc limit 1",
          [level],
        )
      ).id;
      const originalReceipt = (await state()).receipt;
      await tick(boundary, { edge: "Before" });
      assert(!(await state()).listingRefund);
      await tick(boundary, { edge: "After" });
      await tick();
      assert.equal(
        (await state()).listingRefund.amount,
        originalReceipt.amount,
      );
      console.log("PASS " + boundary + " full listing return and replay");
    }
  }
} finally {
  await db.end();
}
