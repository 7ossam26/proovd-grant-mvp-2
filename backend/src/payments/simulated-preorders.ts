/**
 * Pre-orders on a local test server with nothing at Stripe behind them (2026-11-29, the owner: "make sure I can
 * simulate preorders in the env").
 *
 * A real pre-order saves the backer's card on the Founder's own Stripe account, which a local Founder never set up,
 * so the checkout stopped at "Pre-orders are not available." With `SIMULATED_PREORDERS=true` on a test-mode server
 * (never a production one: env.ts refuses it there), a Founder with no seller account gets a stand-in one, and every
 * Stripe call made on it is answered here instead: no sales tax, a Customer and a saved test card (Visa 4242), a
 * charge at close that succeeds, a refund, a card let go. Each id it makes says `_sim_`, so nothing that reaches
 * Stripe is ever one of them, and a Founder who does have a test account keeps using Stripe's own test mode.
 *
 * The reservation itself is a real row in the local database, made by the same code as any other: the campaign's
 * counts, its Backers page, the threshold and the backer's own page all see it.
 */

import { randomUUID } from 'node:crypto';
import type { StripeGateway } from './stripe-client.js';

/** The stand-in seller account a Founder without one takes, while pre-orders are simulated. */
export const SIMULATED_SELLER_ACCOUNT = 'acct_sim_preorders';

/** Whether an id is one this file made (or the stand-in account), and so never Stripe's. */
export function isSimulatedId(id: string | null | undefined): boolean {
  return Boolean(id) && (id === SIMULATED_SELLER_ACCOUNT || /^[a-z]+_sim_/.test(id!));
}

/** The gateway as pre-orders read it: with the stand-in account, while they are simulated. */
export type MaybeSimulatingGateway = StripeGateway & { readonly simulatedSellerAccountId?: string };

/** The stand-in seller account, where this gateway simulates pre-orders; else null. */
export const simulatedSellerOf = (gateway: StripeGateway): string | null =>
  (gateway as MaybeSimulatingGateway).simulatedSellerAccountId ?? null;

const simId = (prefix: string) => `${prefix}_sim_${randomUUID().replace(/-/g, '').slice(0, 20)}`;

/**
 * The gateway, answering for the stand-in account itself. Anything not on it goes to the gateway underneath
 * unchanged. Only ever in test mode: a live gateway is returned as it is.
 */
export function withSimulatedPreorders(inner: StripeGateway): StripeGateway {
  if (inner.mode !== 'test') return inner;
  const simulated = (account: string | null | undefined) => account === SIMULATED_SELLER_ACCOUNT;
  const gateway: MaybeSimulatingGateway = Object.create(inner) as MaybeSimulatingGateway;
  return Object.assign(gateway, {
    simulatedSellerAccountId: SIMULATED_SELLER_ACCOUNT,

    async createTaxCalculation(input: Parameters<StripeGateway['createTaxCalculation']>[0]) {
      if (!simulated(input.connectedAccountId)) return inner.createTaxCalculation(input);
      // No tax is made up: a simulated pre-order is untaxed, and says so with its zero.
      return { id: simId('taxcalc'), taxCents: 0n, expiresAt: new Date(Date.now() + 24 * 3_600_000), jurisdiction: null, rate: '0', taxabilityReason: 'simulated' };
    },

    async createCustomer(input: Parameters<StripeGateway['createCustomer']>[0]) {
      return simulated(input.connectedAccountId) ? simId('cus') : inner.createCustomer(input);
    },

    async confirmSetupIntent(input: Parameters<StripeGateway['confirmSetupIntent']>[0]) {
      if (!simulated(input.connectedAccountId)) return inner.confirmSetupIntent(input);
      return {
        id: simId('seti'),
        status: 'succeeded' as const,
        paymentMethodId: isSimulatedId(input.paymentMethodId) ? input.paymentMethodId : simId('pm'),
        // One per Customer, so two pre-orders from one backer look like one card (§4.1), as they would at Stripe.
        fingerprint: `sim_${input.customerId.slice(-12)}`,
        brand: 'visa',
        last4: '4242',
        clientSecret: null,
      };
    },

    async detachPaymentMethod(input: Parameters<StripeGateway['detachPaymentMethod']>[0]) {
      if (simulated(input.connectedAccountId) || isSimulatedId(input.paymentMethodId)) return;
      return inner.detachPaymentMethod(input);
    },

    async createOffSessionPaymentIntent(input: Parameters<StripeGateway['createOffSessionPaymentIntent']>[0]) {
      if (!simulated(input.connectedAccountId)) return inner.createOffSessionPaymentIntent(input);
      return { id: simId('pi'), status: 'succeeded' as const, chargeId: simId('ch'), stripeFeeCents: 0n, failureCode: null, declineCode: null, failureMessage: null, clientSecret: null };
    },

    async createRefund(input: Parameters<StripeGateway['createRefund']>[0]) {
      if (!isSimulatedId(input.paymentIntentId)) return inner.createRefund(input);
      return { id: simId('re'), status: 'succeeded' };
    },
  });
}
