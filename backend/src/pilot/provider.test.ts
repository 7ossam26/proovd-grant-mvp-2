import { expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { pilotPayment, pilotCredit } from "../payments/pilot-provider.js";
import { assertDatabaseMode } from "./isolation.js";
import { eligibleRecipient, onboardRecipient } from "./recipient.js";
import {
  flagProviderEvent,
  providerServices,
  verifiedSuccess,
} from "./provider.js";
import {
  createMemoryStripeGateway,
  type PilotCharge,
  type VerifiedStripeEvent,
} from "../payments/stripe-client.js";
import type { Context } from "./kernel.js";
import type { Pool } from "pg";

const first: PilotCharge = {
  account: "acct_Seller",
  order: "sale",
  attempt: "original",
  period: 0,
  customer: "",
  method: "",
  monthly: true,
  amount: 2100,
  fee: 1160,
  returnUrl: "https://example.org/order",
};
const meta = { attempt: "original", pilot_order: "sale", period: "0" };
const session = {
  id: "cs_test_data",
  metadata: meta,
  currency: "usd",
  livemode: false,
  mode: "payment",
  amount_total: 2100,
  status: "open",
  url: "https://checkout.stripe.com/example",
};
const intent = {
  id: "pi_first",
  livemode: false,
  currency: "usd",
  amount: 2100,
  amount_received: 2100,
  application_fee_amount: 1160,
  status: "succeeded",
  metadata: meta,
  customer: "cus_example",
  payment_method: "pm_example",
  latest_charge: {
    id: "ch_first",
    amount: 2100,
    paid: true,
    application_fee_amount: 1160,
    balance_transaction: {
      currency: "usd",
      amount: 2100,
      fee: 1250,
      net: 850,
      fee_details: [
        { type: "application_fee", amount: 1160 },
        { type: "stripe_fee", amount: 90 },
      ],
    },
  },
};
it("opens only a connected seller checkout, pins a single fee and reconciles the original payment", async () => {
  const create = vi.fn().mockResolvedValue(session);
  const retrieve = vi.fn().mockResolvedValue({
    ...session,
    status: "complete",
    payment_intent: intent,
  });
  const sdk = {
    checkout: { sessions: { create, retrieve } },
  } as unknown as Stripe;
  expect((await pilotPayment(sdk, first)).hosted).toBe(session.url);
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      mode: "payment",
      payment_intent_data: expect.objectContaining({
        application_fee_amount: 1160,
        setup_future_usage: "off_session",
      }),
    }),
    { stripeAccount: first.account, idempotencyKey: "pilot-original" },
  );
  const lookup = { ...first, lookup: session.id };
  expect(await pilotPayment(sdk, lookup)).toMatchObject({
    id: intent.id,
    fee: 1160,
    processing: 90,
    method: "pm_example",
    customer: "cus_example",
  });
  for (const change of [
    { amount_total: 1 },
    { livemode: true },
    { metadata: { ...meta, attempt: "unrelated" } },
    { payment_intent: { ...intent, application_fee_amount: 0 } },
  ]) {
    retrieve.mockResolvedValueOnce({
      ...session,
      status: "complete",
      payment_intent: intent,
      ...change,
    });
    await expect(pilotPayment(sdk, lookup)).rejects.toThrow();
  }
  expect(create).toHaveBeenCalledTimes(1);
});
it("expires stale sessions and does not save a method on a one-time sale", async () => {
  const sessions = {
    create: vi.fn().mockResolvedValue(session),
    retrieve: vi.fn().mockResolvedValue(session),
    expire: vi.fn(),
  };
  const sdk = { checkout: { sessions } } as unknown as Stripe;
  await pilotPayment(sdk, { ...first, monthly: false });
  expect(
    sessions.create.mock.calls[0][0].payment_intent_data,
  ).not.toHaveProperty("setup_future_usage");
  expect(
    (await pilotPayment(sdk, { ...first, lookup: session.id, expire: true }))
      .status,
  ).toBe("declined");
  expect(sessions.expire).toHaveBeenCalledOnce();
});
it("uses distinct off-session attempts for two renewals, refuses fees and local accounts", async () => {
  const create = vi.fn().mockImplementation(async (body) => ({
    ...intent,
    ...body,
    application_fee_amount: 0,
    latest_charge: { ...intent.latest_charge, application_fee_amount: 0 },
  }));
  const sdk = { paymentIntents: { create } } as unknown as Stripe;
  for (const period of [1, 2]) {
    const renewal = {
      ...first,
      customer: "cus_example",
      method: "pm_example",
      period,
      fee: 0,
      attempt: "renew-" + period,
    };
    expect((await pilotPayment(sdk, renewal)).fee).toBe(0);
    await expect(pilotPayment(sdk, { ...renewal, fee: 1 })).rejects.toThrow();
    expect(create.mock.calls[period - 1][0].off_session).toBe(true);
    expect(create.mock.calls[period - 1][0]).not.toHaveProperty(
      "application_fee_amount",
    );
  }
  await expect(
    pilotPayment(sdk, { ...first, account: "acct_local_test" }),
  ).rejects.toThrow();
  expect(create).toHaveBeenCalledTimes(2);
});
it("records only verified Connect wakeups scoped to account, order and attempt", async () => {
  const query = vi.fn(),
    pool = { query } as unknown as Pool,
    gateway = createMemoryStripeGateway({});
  const ev = {
    endpoint: "connect",
    id: "evt",
    account: first.account,
    type: "checkout.session.completed",
    object: { metadata: meta, livemode: false },
  } as VerifiedStripeEvent;
  await flagProviderEvent(pool, gateway, { ...ev, endpoint: "platform" });
  await flagProviderEvent(pool, gateway, {
    ...ev,
    object: { ...ev.object, livemode: true },
  });
  expect(query).not.toHaveBeenCalled();
  await flagProviderEvent(pool, gateway, ev);
  expect(query).toHaveBeenCalledWith(
    expect.stringContaining("p.status='unknown'"),
    [
      JSON.stringify({ lastEvent: "evt" }),
      "original",
      "sale",
      "acct_Seller",
      "0",
    ],
  );
});
it("dates delayed confirmation only from the matching verified successful intent", async () => {
  const query = vi.fn();
  const event = {
    endpoint: "connect",
    type: "payment_intent.succeeded",
    created: new Date(8000),
    account: first.account,
    id: "evt1",
    object: {
      id: "pi_first",
      metadata: meta,
      livemode: false,
      status: "succeeded",
    },
  } as VerifiedStripeEvent;
  await flagProviderEvent(
    { query } as unknown as Pool,
    createMemoryStripeGateway({}),
    event,
  );
  const evidence = JSON.parse(query.mock.calls[0][1][0]);
  expect(verifiedSuccess(evidence, "pi_first", 5000, 20000)).toBe(8000);
  expect(verifiedSuccess(evidence, "pi_other", 5000, 20000)).toBeUndefined();
  expect(verifiedSuccess(evidence, "pi_first", 9000, 20000)).toBeUndefined();
  expect(verifiedSuccess(evidence, "pi_first", 5000, 7000)).toBeUndefined();
  expect(verifiedSuccess({}, "pi_first", 5000, 20000)).toBeUndefined();
});
it("binds recipient onboarding to the accepted partner and verifies actual transfer availability separately", async () => {
  const gateway = createMemoryStripeGateway({});
  const services = providerServices(gateway, "https://example.org", "test", {
    NY: 0,
  });
  const p = { account: "creator", state: "NY", accepted: 1, copy: "earlier" };
  const ctx = {
    c: { id: "test", synthetic: false, data: { partners: [p] } },
    actor: { id: "creator", role: "creator" },
    db: { query: vi.fn() },
    services,
    ref: "current",
    now: 2,
  } as unknown as Context;
  const values = { confirmed: true, eligible: true };
  gateway.createConnectedAccount = vi.fn().mockResolvedValue("acct_Recipient");
  gateway.createAccountLink = vi
    .fn()
    .mockResolvedValue({ url: "https://connect.stripe.com/example" });
  await expect(
    onboardRecipient(
      { ...ctx, actor: { id: "other", role: "creator" } },
      values,
    ),
  ).rejects.toThrow();
  expect(await onboardRecipient(ctx, values)).toMatch(
    /^https:\/\/connect\.stripe\.com/,
  );
  expect(ctx.c.data.destinations).toBeUndefined();
  gateway.retrieveAccount = vi.fn().mockResolvedValue({
    id: "acct_Recipient",
    country: "US",
    details_submitted: true,
    payouts_enabled: true,
    requirements: { currently_due: [], past_due: [], pending_verification: [] },
    capabilities: { transfers: "active" },
  });
  await onboardRecipient(ctx, values);
  expect(ctx.c.data.destinations?.creator?.record).toBe("current");
  expect(gateway.createConnectedAccount).toHaveBeenCalledOnce();
  expect(await eligibleRecipient(ctx, "acct_Other")).toBe(false);
  const ready = await gateway.retrieveAccount("acct_Recipient");
  gateway.retrieveAccount = vi.fn().mockResolvedValue({
    ...ready,
    requirements: {
      currently_due: ["individual.id_number"],
      past_due: [],
      pending_verification: [],
    },
  });
  expect(await eligibleRecipient(ctx, "acct_Recipient")).toBe(false);
  const payment = {
    paid: true,
    currency: "usd",
    amount: 1000,
    livemode: false,
    balance_transaction: { amount: 1000, currency: "usd", status: "pending" },
  };
  const sdk = {
    transfers: {
      retrieve: async () => ({
        id: "tr",
        destination_payment: "py",
        destination: "acct_Recipient",
        amount: 1000,
        currency: "usd",
        metadata: { obligation: "credit" },
        livemode: false,
      }),
    },
    charges: { retrieve: async () => payment },
  } as unknown as Stripe;
  const credit = () => pilotCredit(sdk, "tr", "acct_Recipient", 1000, "credit");
  expect(await credit()).toBe(false);
  payment.balance_transaction.status = "available";
  expect(await credit()).toBe(true);
  await expect(
    pilotCredit(sdk, "tr", "acct_Other", 1000, "credit"),
  ).rejects.toThrow();
});
it("refuses the wrong database in either direction and refuses a live pilot provider", () => {
  const db = "proovd_lab_0123456789abcdef";
  expect(() => assertDatabaseMode(db, true)).not.toThrow();
  expect(() => assertDatabaseMode(db, false)).toThrow();
  expect(() => assertDatabaseMode("production", true)).toThrow();
  expect(() =>
    providerServices(
      createMemoryStripeGateway({ mode: "live" }),
      "https://example.org",
      "test",
      {},
    ),
  ).toThrow();
});
