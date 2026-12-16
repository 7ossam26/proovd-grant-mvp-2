# V08 · Finish the founder sequence and lock plan pricing

Group A  /  [V07](../Group-A-Foundation-and-Onboarding/V07-application-review.md) → **V08** → [V09](../Group-B-Checkout-and-Access/V09-buyer-and-referral.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S06 · Reorder founder setup (line 31)
**Terms owner**  4.3, 10.1, 10.5
**Read in v10**  4.3 (L81), 10.1 (L171–175), 10.5 (L183), 9.4 (L157), 9.5 (L159–163), A1.2 (L455), A2.2 (L477–479), B2 (L544–554)

**Screen guide**  F11 (L117), F12 (L123), F13 (L129), F14 (L135), F15 (L141), F17 (L147), F16 (L153), F18 (L257), F19 (L263), F20 (L269), F22 (L275), F26 (L281), F27 (L287), F28 (L293), F29a (L307), F31 (L313), F32 (L319), F30 (L325), F33 (L329), F35 (L355), F38 (L361), F39 (L367), F40 (L373), F44 (L379), F45 (L417), F41 (L423), F42 (L429), F43 (L435), F54 (L445), D26 (L549), R01 (L1261)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `shared/src/vetting/flow.ts`
- `shared/src/vetting/build-flow.ts`
- `frontend/src/routes.tsx`
- `backend/src/routes/founder-build.ts`
- `backend/src/db/schema/build.ts`
- `frontend/src/surfaces/founder-flow/PlansDesk.tsx`

## Implementation

1. Implement the exact sequence in MASTER-INSTRUCTIONS. Keep UI, server prerequisites, Admin stages, draft claim, Help, back navigation and resume in agreement. Preserve the five optional discounts and separate pending state. Eliminate the older fee-before-plans dependency.
2. After approval save profile, real candidate count, 42/50/8 or 92/8 split and zero renewal fee. Handle zero matches without preventing plan creation. Separate projected matches from later selections.
3. Support monthly or one-time, name, audience, limits, features, highlight, regular and introductory price, dates and disabled purchase preview. Enforce one entry plan per complete offer. After discounts require at least $18 for it and $20 for each other plan, before tax, on every paid period.
4. Version the offer and invalidate stale tests, quotes and signatures before charging. Protect signed terms in APIs and editor. Route material changes to review and required new agreement while preserving earlier orders. Keep unimplemented downstream steps closed until wired in V16–V20.

### Plan selection and price review

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Extend the existing plan editor, billing menu and buyer preview. Show entry-level designation independently of featured placement. Explain a price error beside the failing amount.

## Acceptance checks

- [ ] **V08-1** Test $17.99/$18 and $19.99/$20, first month, renewal, after-discount failures, switching plans, stale form and direct API overwrite.
- [ ] **V08-2** Resume at each available checkpoint, with no double payment or premature transition. V20 repeats through final approval.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/surfaces/founder-flow/plans-editor.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
