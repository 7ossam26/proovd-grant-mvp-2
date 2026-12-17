import { check, type Context } from "./kernel.js";
import { mine } from "./partners.js";
import { snapshot } from "./policies.js";

export async function eligibleRecipient(ctx: Context, id: string) {
  const gateway = ctx.services.provider?.gateway;
  check(
    gateway?.mode === "test" &&
      !ctx.c.synthetic &&
      !ctx.services.synthetic &&
      /^acct_[a-zA-Z0-9]+$/.test(id),
  );
  const account = await gateway.retrieveAccount(id);
  const capabilities = account?.capabilities as
    Record<string, unknown> | undefined;
  const requirements = account?.requirements as
    Record<string, unknown> | undefined;
  return !!(
    requirements &&
    !requirements.disabled_reason &&
    ["currently_due", "past_due", "pending_verification"].every(
      (key) =>
        Array.isArray(requirements[key]) && requirements[key].length === 0,
    ) &&
    account?.id === id &&
    account.country === "US" &&
    account.details_submitted === true &&
    account.payouts_enabled === true &&
    capabilities?.transfers === "active"
  );
}
export async function onboardRecipient(
  ctx: Context,
  v: Record<string, unknown>,
) {
  const { services, c, actor, now, ref, db } = ctx;
  const p = mine(ctx),
    provider = services.provider;
  check(
    !services.synthetic &&
      !c.synthetic &&
      provider?.gateway.mode === "test" &&
      actor.role === "creator" &&
      p?.accepted &&
      p.copy &&
      !p.declined &&
      v.confirmed === true &&
      v.eligible === true,
  );
  const recipient =
    p.hostedAccount ??
    (await provider.gateway.createConnectedAccount({
      role: "affiliate_recipient",
      country: "US",
      pilot: { idempotencyKey: "pilot-recipient-" + p.copy },
    }));
  check(/^acct_[a-zA-Z0-9]+$/.test(recipient));
  p.hostedAccount = recipient;
  const a = c.data;
  if (await eligibleRecipient(ctx, recipient)) {
    a.destinations ??= {};
    a.destinations[actor.id] = {
      destination: recipient,
      verified: now,
      work: p.state,
      tax: "test-account-requirements-" + recipient,
      record: ref,
    };
    delete p.payoutReview;
    await snapshot(ctx, "destination", {
      participant: actor.id,
      agreement: p.copy,
      provider: "Stripe test",
      ...a.destinations[actor.id],
    });
    await services.notify(
      db,
      actor.id,
      "payout verification",
      ref,
      "Payment verification complete. Keep the dated B3 copy.",
    );
    return;
  }
  if (a.destinations) delete a.destinations[actor.id];
  p.payoutReview = now;
  const back = provider.baseUrl + "/pilot/creator/" + c.id;
  const link = await provider.gateway.createAccountLink({
    accountId: recipient,
    returnUrl: back,
    refreshUrl: back,
  });
  check(new URL(link.url).origin === "https://connect.stripe.com");
  return link.url;
}
