# V24 · Connect real dashboards, privacy and operations

Group E  /  [V23](../Group-E-Launch-and-Dashboards/V23-public.md) → **V24** → [V25](../Group-F-Testing-and-Readiness/V25-local-workspace.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S20 · Customers and exports (line 87)
**Terms owner**  16.5, 19.1, 19.2, 19.3, 20.2, 20.3, 21.4, 21.5, 21.6, 27.2, 27.3
**Read in v10**  16.5 (L265), 19.1 (L297), 19.2 (L299), 19.3 (L301), 20.2 (L307), 20.3 (L309), 21.4 (L345), 21.5 (L347), 21.6 (L349), 27.2 (L427), 27.3 (L429), 20.4 (L317), 21.3 (L341–343), 23.3 (L375), 27.1 (L425)

**Screen guide**  D03 (L451), D17 (L487), D18 (L499), D19 (L505), D21 (L519), D23 (L525), D24 (L531), D29 (L567), D35 (L457), A31 (L761), A33 (L773), O18 (L1179), O23 (L1199), O25 (L1205), O26 (L1211), S06 (L1223), R02 (L1267), R04 (L1273)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `frontend/src/surfaces/founder/FounderHome.tsx`
- `frontend/src/surfaces/founder/FounderHomeBackersTable.tsx`
- `backend/src/routes/founder-backers.ts`
- `backend/src/founder-dashboard/service.ts`
- `backend/src/routes/admin-operations.ts`
- `backend/src/support/cases.ts`
- `frontend/src/surfaces/creator-app/CreatorEarnings.tsx`

## Implementation

1. Serve real FounderHome in normal builds, including old authorized chapter and entry links. Replace checklist-related fixture data with server-backed records. Keep practice isolated. Reconcile founder, affiliate and Admin views with one order history and actual dates. Separate first orders, renewals, gross, tax, fees, adjustments, refunds and net. Do not expose unrelated affiliate earnings.
2. Include all paying customers regardless of feedback. Enforce field filtering before API serialization and CSV generation, including downloads issued earlier. Hide emails through the replacement pause, fresh launch and approved extensions. Release only authorized details afterward. Keep necessary individual fulfillment and support access throughout, with audit. Separate marketing consent.
3. Implement secure settings changes, communication preferences and authorized notices. Use existing enforcement and support for privacy requests, abuse, incident escalation, copyright notice, counter-notice, restoration, business notice delivery and responses. Cover every owned Ops row with a tested process and dated case example.
4. Ensure removal and anonymization respect open claims, signed records and valid purchases. Preserve statement access and notifications after archive. Keep adjacent unrelated design enhancements out of scope.

### Customer list, export and ledger

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the designed FounderHome models for the table, status, money views and payout details. Keep the same privacy behavior in rows, search, expanded sheets and downloads.

### Operations and notices

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse authenticated Admin cases for restricted records, notice intake, deadlines, next action and a private audit timeline. Never expose internal notes in outward communications.

## Acceptance checks

- [ ] **V24-1** Use a second account and device to compare role views, CSV, filters, endpoints and prior download links before, during and after an extended fresh launch. Include a buyer who skipped questions.
- [ ] **V24-2** Run a privacy request, marketing opt-out, failed notice, infringement and counter-notice scenario with restoration and exception. Verify no permission leak, lost case time or unauthorized deletion.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/founder-backers.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
