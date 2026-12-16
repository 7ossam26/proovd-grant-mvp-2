# V11 · Recover payments and deliver access once

Group B  /  [V10](../Group-B-Checkout-and-Access/V10-checkout.md) → **V11** → [V12](../Group-B-Checkout-and-Access/V12-orders.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S17 · Optional questions above access (line 84) / P10 · Recover an interrupted order (line 115)
**Terms owner**  4.2, 14.1
**Read in v10**  4.2 (L79), 14.1 (L221), 4.1 (L77), 4.3 (L81), 7.1 (L109), 20.2 (L307)

**Screen guide**  B04 (L879), B08 (L905), B13 (L911), B09 (L917), B11 (L923), B12 (L929), O13 (L1143)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/fulfillment/service.ts`
- `backend/src/payments/webhook-handlers.ts`
- `backend/src/support/cases.ts`
- `frontend/src/features/public/checkout/CheckoutSaved.tsx`
- `frontend/src/features/public/checkout/CheckoutSteps.tsx`

## Implementation

1. Add secure per-plan inventory before plan testing. Reserve a single deliverable atomically before charge, release only after confirmed failure or cancellation, and consume once on success. Protect values from public responses, logs and unrelated accounts. Pause affected new purchases when inventory or automatic delivery is unavailable.
2. Recover uncertain outcomes by looking up the original attempt. Prevent a second charge on reload, duplicate event or repeated tap. Persist one receipt, policy snapshot, amount, tax, billing and support links. Make the same entitled access recoverable. Renewal maintains the existing account and does not consume another code.
3. On failure retry delivery alone, open one support case and preserve the first report. Alert the founder, provide the verified purchase email privately for manual signup and confirm activation to the buyer. Keep the refund clock active. Never request product passwords.
4. Feedback is optional, skippable, reopenable and persisted once per answer. Only an active eligible order can retrieve a private community invitation. Recheck access on every use.

### Founder delivery inventory

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the existing plan editor and dashboard list styling. Provide a private import for per-plan single-use links or codes, remaining count and replenishment without exposing secrets.

### Manual activation case

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use an order-scoped founder action, buyer-facing case number and status. Explain how to activate the account with the verified email and confirm delivery.

### Payment recovery and receipt

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use short status text, a collapsible feedback section above the receipt and a prominent Open Product action. Keep payment and access failures visually distinct.

## Acceptance checks

- [ ] **V11-1** Race two buyers for one code. Exercise a lost response, successful payment with broken delivery, manual email activation and duplicate confirmation. Expect one charge and one resolved case.
- [ ] **V11-2** Skip feedback, return from another device, verify receipt and community, then refund and test revoked access. No community secrets in public content.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/features/public/checkout/checkout.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
