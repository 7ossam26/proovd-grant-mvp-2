# V26 · Prove coverage and hand over the local build

Group F  /  [V25](../Group-F-Testing-and-Readiness/V25-local-workspace.md) → **V26** → End of local work  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  Cross-cutting work. Check the linked task owners in the ledger.
**Terms owner**  24.1, 24.2, 24.3, 24.4, 24.5, 25.1, 25.2, 25.3, 25.4, 26.1, 26.2, 26.3, 27.6
**Read in v10**  24.1 (L385), 24.2 (L387–389), 24.3 (L391), 24.4 (L393), 24.5 (L395), 25.1 (L403), 25.2 (L405), 25.3 (L407), 25.4 (L409), 26.1 (L413), 26.2 (L415), 26.3 (L417), 27.6 (L435), 2.1 (L55), 7.4 (L115), 20.2 (L307), 27.1 (L425), 27.5 (L433), A1.1 (L445–453), A4.3 (L509–526), B1 (L534–542), B2 (L544–554), B3 (L560–574), B4 (L580–608)

**Screen guide**  R01 (L1261), R02 (L1267), R04 (L1273)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `package.json`
- `vitest.config.ts`
- `backend/src/live-mode/logic.ts`
- `backend/src/tests/p0-pass.test.ts`
- `shared/src/qa/system.ts`
- `frontend/vitest.global-setup.ts`
- `Dockerfile`

## Implementation

1. Inspect every row of both coverage ledgers and the full source ranges. Resolve any implementation gaps before the release review. Ensure complete Terms text and procedures for responsibility, claims, disputes, venue, notices, defenses, remedies and surviving rights. Do not automate legal conclusions or invent contact details.
2. Run npm run typecheck, npm run build and npm test at the repository root. Test migration from empty and existing snapshots, rollback rehearsal on isolated data, production frontend with demo disabled, authorization, accessibility, browser journeys and delivery failures. Correct and retest failures. Record counts, versions, failed or skipped tests and actual logs.
3. Execute FINAL-MANUAL-TEST as an engineering rehearsal using isolated local controls. Leave a fresh user walkthrough available. Verify financial totals against stored transactions and inspect both dashboards and actual downloaded CSV. Capture side-by-side evidence at 1600px and 375px including reduced motion.
4. Write FINAL-REPORT.md with the tested revision, per-case evidence, known limitations, operational owners by role and external release blocks. Verify 39 tasks, 118 main clauses, 13 Schedule A clauses, B1–B4 and each supplied paragraph. Mark local status honestly. Keep live gates closed and never deploy from this phase.

## Acceptance checks

- [ ] **V26-1** Check all four roles end to end and regression outside the changed flows. Include failed webhooks, replay, reconciliation, cross-account access, closure and retries.
- [ ] **V26-2** Review the underlying evidence. Once the engineering checks pass, record the V26 result and report path in PROGRESS.md, then run `node docs/us-pilot-v10/verify.mjs --local-complete`. If the audit fails, reopen the affected records and V26, fix the issue and rerun. Report unresolved checks as blocked.

Use the full test commands in step 2 and the [walkthrough](../FINAL-MANUAL-TEST.md).

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Report the local verdict separately from launch authorization.
