# V09 · Identify first purchases and credit one referral

Group B  /  [V08](../Group-A-Foundation-and-Onboarding/V08-plans-and-resume.md) → **V09** → [V10](../Group-B-Checkout-and-Access/V10-checkout.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P08 · Credit one affiliate (line 113)
**Terms owner**  17.1, 17.3, A3.1, A3.2
**Read in v10**  17.1 (L273), 17.3 (L277), A3.1 (L493), A3.2 (L495), 10.2 (L177), 14.3 (L225), 17.2 (L275), 20.2 (L307), A2.2 (L477–479)

**Screen guide**  B03 (L867), B03a (L873), A19a (L705), M02a (L1005)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/attribution/service.ts`
- `backend/src/attribution/cookies.ts`
- `backend/src/db/schema/reservations.ts`
- `backend/src/db/schema/attribution.ts`
- `frontend/src/features/public/checkout/CheckoutSteps.tsx`

## Implementation

1. Resolve a stable seller product across campaigns. Check prior successful payments and the founder’s private paying-customer matches. Normalize consistently, use product-scoped keyed matching, avoid raw file retention and ensure no membership oracle, marketing use or affiliate visibility. Keep phone optional.
2. Use one decision for quote and final settlement. A past payer can purchase but cannot generate another first fee. Coordinate concurrent attempts and track the first actual success, never a failed attempt. Do not reset history on refund, upgrade, reactivation, extra seat, top-up or plan switch.
3. Persist approved placement, product, click time and code validity with the right permissions. A valid buyer-entered code wins without a click. Invalid or removed codes preserve the last eligible click up to 30 days. Reject self, private trial and manipulated credit. Require click when used and payment at or after first launch and strictly before its six-month cutoff.
4. Include application and removal controls and a server-only review trail. A new paid conversion from prior free use can qualify. Reject false or controlled orders and preserve verified corrections.

### Previous paying customers

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a founder setup step before plan approval for a private email import or explicit no-prior-buyers confirmation. Allow authorized updates later. Show counts and corrections without revealing stored emails.

## Acceptance checks

- [ ] **V09-1** Import a duplicate email, change case, buy from a second campaign for the same product, and buy a different product. Inspect data and exports for raw lists.
- [ ] **V09-2** Test conflicting codes and clicks, removal, invalid code, self, prelaunch click, day 13 to 16, 30-day boundary, cutoff and simultaneous payments. Assert a single credited affiliate.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/attribution.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
