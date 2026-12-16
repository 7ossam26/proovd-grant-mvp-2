# V25 · Provide one isolated local walkthrough

Group F  /  [V24](../Group-E-Launch-and-Dashboards/V24-dashboards.md) → **V25** → [V26](../Group-F-Testing-and-Readiness/V26-final-audit.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  Cross-cutting work. Check the linked task owners in the ledger.
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  A1.1 (L445–453), A4.1 (L501), A4.3 (L509–526)

**Screen guide**  R04 (L1273), O18 (L1179)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `compose.yaml`
- `start-testing.cmd`
- `backend/src/env.ts`
- `backend/src/routes/dev-test-invites.ts`
- `backend/src/founders/test-journey.ts`
- `backend/src/payments/simulated-preorders.ts`
- `backend/src/campaign/sim.ts`
- `frontend/src/features/admin/founders/dialogs/TestJourneyDialog.tsx`

## Implementation

1. Provide one documented Windows entry point using the existing local stack. Repair or bypass the obsolete image-lab dependency only for this path. Verify app and API health. Seed isolated, identifiable test campaigns and disposable role sessions. Do not reset the owner’s existing database. Keep the manual-test dataset separate from automated suites.
2. Wire local adapters to normal authentication, confirmation, checkout, calendar, notification and event handling. Local email testing currently suppresses code routes. Provide a local inbox which exercises code, receipt and magic-link delivery. Support outcomes with no keys, no external messages, no real card and no network provider required.
3. Build a campaign-scoped controllable clock shared by requests and workers. Advance to just before, at or after any deadline, including beyond 14 days. Apply due jobs through ordinary handlers. Reset only selected synthetic fixtures. Do not rewrite completed financial history or rely on the old simulated day counter.
4. Cover every scenario in FINAL-MANUAL-TEST. Add exact startup, stop and recovery commands, role entry links, sample data and next-click instructions there. Separate normal application behavior from demonstration bypasses. Prevent production bundles, live accounts and ordinary tenants from reaching test routes or using simulated evidence.

### Local test workspace

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Extend the existing local Admin journey tools for v10. Use compact scenario actions, local time and outcome controls, an inbox and a clear local-only indicator. Never insert testing controls into customer-facing production pages.

## Acceptance checks

- [ ] **V25-1** Start from a clean local fixture and replay after restart. Verify a real persisted order, code assignment and recovery across sessions, plus reproducible deadline advances.
- [ ] **V25-2** Prove production and live-mode builds reject simulator options, seeded identities, simulator routes and synthetic IDs. Verify no real outbound provider or email call during the walkthrough.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/dev-test-invites.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
