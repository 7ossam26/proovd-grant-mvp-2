# V10 · Collect an immediate payment and one correct fee

Group B  /  [V09](../Group-B-Checkout-and-Access/V09-buyer-and-referral.md) → **V10** → [V11](../Group-B-Checkout-and-Access/V11-delivery.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P06 · Charge now (line 112) / P09 · Charge one fee (line 114)
**Terms owner**  1.1, 3.1, 3.2, 4.1, 5.1, 11.3, 13.3, A2.1, A2.2, A2.3
**Read in v10**  1.1 (L47), 3.1 (L69), 3.2 (L71), 4.1 (L77), 5.1 (L89), 11.3 (L195), 13.3 (L217), A2.1 (L467–475), A2.2 (L477–479), A2.3 (L481), 4.3 (L81), 5.2 (L91), 6.2 (L101), 10.4 (L181), A3.1 (L493), A3.2 (L495)

**Screen guide**  B01 (L855), B02 (L861), B03 (L867), B03a (L873), B04 (L879), B05 (L885), B06 (L891), M02 (L999), M02a (L1005), M03 (L1011)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `shared/src/checkout/consent.ts`
- `backend/src/routes/backer-preorder.ts`
- `backend/src/payments/stripe-client.ts`
- `backend/src/payments/webhook-handlers.ts`
- `backend/src/live-mode/logic.ts`
- `frontend/src/features/public/checkout/CheckoutPage.tsx`

## Implementation

1. Extend the public API with an immediate order, payment attempt and status lookup scoped to the current buyer session. Version quotes and use server amounts. Recheck eligibility, approved plan, scope, available code stock, tax and launch status at submission. Expire stale provider sessions where supported. Reconcile any late success as an actual payment.
2. Support direct founder-account one-time payments and monthly billing. Capture the first eligible fee once using a first-invoice-only mechanism. Never leave a recurring fee percentage. Reconcile charge, invoice, tax, processing cost, application fee, platform and affiliate balances independently. Extend provider, local and unconfigured implementations and the live gate in lockstep.
3. Show seller names, support, access terms, currency, total today, descriptor, ongoing price, date, cancellation route and discount expiry. Require supported US and 18+ authority. Keep phone and separate marketing optional. Persist displayed versions and monthly consent. Avoid raw card storage.
4. Make concurrent submissions, interrupted sessions and out-of-order provider events safe. Validate provider origin, mode, account, order and event identity. Standard fee is 58% including 50% affiliate, or 8% on other covered first sales. Leave the V19 bonus input server-controlled. V22 supplies final routing.

### Buyer order and payment

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a compact step layout within checkout. Keep plan terms and seller links legible, totals beside the action, and separate unchecked consent adjacent to the exact renewal terms before card entry.

## Acceptance checks

- [ ] **V10-1** Check all five A2.1 rows, fractional-cent amounts, no double tax, self-referral and retry after decline. Replay events out of order. Assert one successful payment, one eligible fee and no fee on two renewals.
- [ ] **V10-2** Omit renewal consent, open a stale preview and alter client totals. Each must be rejected without charging. Compare subscription and one-time receipts once V11 lands.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/features/public/checkout/checkout-page.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
