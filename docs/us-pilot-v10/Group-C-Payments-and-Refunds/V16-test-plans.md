# V16 · Require an auditable test run for each plan

Group C  /  [V15](../Group-C-Payments-and-Refunds/V15-settlement.md) → **V16** → [V17](../Group-D-Agreements-and-Partnerships/V17-listing.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P02 · Test every plan (line 42)
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  10.1 (L171–175), 10.4 (L181), 10.5 (L183), A2.1 (L467–475), A4.3 (L509–526)

**Screen guide**  F29a (L307), O05a (L1095), M03 (L1011)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `frontend/src/features/admin/founders/stages/ApplicationReviewStage.tsx`
- `backend/src/routes/admin-review.ts`
- `backend/src/tests/p0-pass.test.ts`
- `shared/src/qa/system.ts`
- `backend/src/live-mode/logic.ts`

## Implementation

1. Use the same checkout, attribution, cancellation, refund, fee and delivery services as actual orders with isolated test data. Make test records non-earning and exclude them from stock, prior-buyer history, customer lists, dashboards and production invoices.
2. Run each plan direct and referred, failed then successful retry, interrupted return, tax and fee calculation, full and partial refund. For monthly plans include both two fee-free renewals and a separate cancellation scenario. Prove one-time plans have no renewal. Separately record actual seller-product access and support checks when available.
3. Bind evidence to offer version, seller configuration, test mode, actor, result and timestamp. Changes invalidate relevant approval. Local simulations may unlock isolated local campaigns only. Require actual provider evidence and review for non-simulated release. Extend the live gate without carrying forward a legacy preorder test pass.

### Admin plan checks

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Add a compact test matrix in the existing review stage. Name the plan and version, separate payment checks from access and support, and show failures with a direct way to rerun.

## Acceptance checks

- [ ] **V16-1** Fail one of two plans, skip support and mutate a previously approved price. Each blocks quoting or listing collection as appropriate. Rerun and verify the blocked reason clears.
- [ ] **V16-2** Attempt to promote a local result to production approval. Ensure it fails and unrelated legacy evidence remains readable.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/live-mode.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
