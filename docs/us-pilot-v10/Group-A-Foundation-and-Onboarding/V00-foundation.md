# V00 · Freeze the baseline and isolate v10

Group A  /  Start → **V00** → [V01](../Group-A-Foundation-and-Onboarding/V01-retire-legacy.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  Cross-cutting work. Check the linked task owners in the ledger.
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  2.1 (L55), 9.4 (L157), 10.1 (L171–175), 27.4 (L431), 27.5 (L433), A1.1 (L445–453), A2.2 (L477–479), A3.1 (L493)

**Screen guide**  R01 (L1261), R04 (L1273)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/db/schema/domain.ts`
- `backend/src/db/migrate.ts`
- `shared/src/states/campaign.ts`
- `backend/src/live-mode/logic.ts`
- `shared/src/live-mode/index.ts`
- `backend/src/jobs/scheduler.ts`

## Implementation

1. Inventory the app before edits. Trace the campaign lifecycle, role guards, existing migrations including 0126, subscriptions, charge paths, jobs and fixtures. Record a short baseline with the current commit, test counts and known limitations. Do not run the entire suite here.
2. Add a persisted rules version and durable product identity across campaigns. Keep agreements, obligations, paid orders and in-flight finance on their original version. Preserve unfinished answers and map uncommitted drafts to valid steps with fresh acceptance. Flag ambiguous commitments for review. Never infer identity solely from a changing URL.
3. Define typed, server-owned state transitions for setup, readiness, public availability, replacement, exclusivity, referral cutoff, archive and order support. Make transitions atomic and idempotent. Unknown state denies new purchases. Create versioned time, provider and notification interfaces for deterministic local use from V01 onward.
4. Prepare additive migrations and typed results for status, next action, blocked reason and deadlines. Respect the production image’s compiled backend boundaries. Protect live-mode checks, audit history and existing schema triggers. Add tables incrementally in the phase that owns the feature.

## Acceptance checks

- [ ] **V00-1** Migrate a clean disposable database and a seeded legacy database. Replay migration startup safely. Confirm old paid, signed and in-flight examples retain old values.
- [ ] **V00-2** Read the same product from two campaigns and a different product at the same seller. Confirm access and terms are scoped properly.
- [ ] **V00-3** Test unknown versions, wrong-role mutations and identical event replay. Verify no new live money path opens.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/domain-kernel.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Leave the next checkpoint a working, reproducible starting state.
