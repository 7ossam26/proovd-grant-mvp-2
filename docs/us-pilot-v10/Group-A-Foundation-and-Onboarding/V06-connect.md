# V06 · Connect and verify the founder’s seller account

Group A  /  [V05](../Group-A-Foundation-and-Onboarding/V05-free-month.md) → **V06** → [V07](../Group-A-Foundation-and-Onboarding/V07-application-review.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P01 · Connect Stripe (line 41)
**Terms owner**  9.1, 10.4, 11.1, 11.2, 13.1, 13.2
**Read in v10**  9.1 (L145), 10.4 (L181), 11.1 (L191), 11.2 (L193), 13.1 (L213), 13.2 (L215), 10.1 (L171–175), 13.3 (L217), 19.1 (L297)

**Screen guide**  F29 (L221), M01 (L993), O04 (L1089), O05a (L1095)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/payments/onboarding.ts`
- `backend/src/payments/connected-accounts.ts`
- `backend/src/payments/tax-accountability.ts`
- `backend/src/payments/stripe-client.ts`
- `backend/src/live-mode/guard.ts`
- `frontend/src/routes.tsx`

## Implementation

1. Implement real connect-existing and create-new paths, with a deterministic local provider. Confirm seller ownership, US eligibility, age 18+, legal capacity, individual or business status and provider acceptance. Use hosted collection for identity and financial credentials.
2. Retrieve actual capability and loss-responsibility evidence on return, relevant account events and before enabling sales. Persist check time, account and mode. Fail closed if Stripe responsibility is missing or unknown. Keep account readiness separate from campaign Ready.
3. Record tax owner, location, classification, registrations, exemptions and changes. Route unresolved responsibilities to Admin. Scope access to authorized operations only. Protect callback state, duplicate links and wrong-account returns. Keep real provider checks pending outside local evidence.

### F29 · Seller setup

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse the flow’s choice cards for Connect and Create. Return to an actionable status for missing requirements, pending review or Stripe ready. No fee collection here.

## Acceptance checks

- [ ] **V06-1** Simulate incomplete, unsupported, verified and later disabled accounts. Test a wrong user callback and two simultaneous retries.
- [ ] **V06-2** Assert no listing charge exists at connection. Recover after missing checks and confirm all tests run without network credentials.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/stripe-onboarding.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
