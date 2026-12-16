# V01 · Remove retired paths from new campaigns

Group A  /  [V00](../Group-A-Foundation-and-Onboarding/V00-foundation.md) → **V01** → [V02](../Group-A-Foundation-and-Onboarding/V02-website.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S08 · Retire old offers (line 33)
**Terms owner**  8.2, 9.4
**Read in v10**  8.2 (L129), 9.4 (L157), 10.1 (L171–175), 10.5 (L183), 27.5 (L433)

**Screen guide**  F21 (L1243), F36 (L1249), F37 (L1255), R01 (L1261), R02 (L1267), S05 (L1217)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `shared/src/vetting/flow.ts`
- `frontend/src/routes.tsx`
- `backend/src/routes/backer-preorder.ts`
- `backend/src/creator-payment/readiness.ts`
- `backend/src/jobs/scheduler.ts`
- `backend/src/close/capture.ts`

## Implementation

1. Trace links from invites, emails, Admin, Help, task templates, saved paths, application guards and old tabs. Version the page register and all server gates. Make obsolete setup links resolve to the earliest incomplete authorized step. Preserve useful draft data and never reopen settled payment.
2. Exclude fixed proposals, deposits, fixed-pay bidding, high-effort negotiation, goals, reservations, card saving for later, automatic trial conversion and Brand Voice. Remove dependencies from templates, approval and Admin actions. Stop legacy scheduled launch, threshold, close capture and reminder jobs from selecting v10 data.
3. Reject incompatible API requests even when an older client submits them. Continue serving contractual legacy orders, support, refunds and scheduled obligations. Only invoke old handlers after explicit legacy classification.

## Acceptance checks

- [ ] **V01-1** Hit old URLs and API writes as owner, another user and unauthenticated visitor. Assert no new reservation, stored payment method or scheduled capture on v10.
- [ ] **V01-2** Run a mixed campaign job batch and verify only the eligible legacy obligation executes. Exercise legacy order support from a formerly supported location.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/backer-preorder.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Leave the next checkpoint a working, reproducible starting state.
