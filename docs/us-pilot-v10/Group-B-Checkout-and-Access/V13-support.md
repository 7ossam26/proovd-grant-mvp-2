# V13 · Manage cases and enforce remedy deadlines

Group B  /  [V12](../Group-B-Checkout-and-Access/V12-orders.md) → **V13** → [V14](../Group-C-Payments-and-Refunds/V14-payouts.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S19 · Admin handles a case (line 86) / P16 · Set refund deadlines (line 135)
**Terms owner**  2.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.1, 8.5
**Read in v10**  2.3 (L59), 7.1 (L109), 7.2 (L111), 7.3 (L113), 7.4 (L115), 7.5 (L117), 7.6 (L119), 8.1 (L127), 8.5 (L137), 6.1 (L99), 14.1 (L221), 18.2 (L283), A4.3 (L509–526)

**Screen guide**  O21 (L1193), O23 (L1199), O25 (L1205), B18 (L961), B18a (L967), B18b (L973), F10f (L189)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/routes/admin-support.ts`
- `backend/src/support/cases.ts`
- `backend/src/support/timeline.ts`
- `backend/src/refunds/service.ts`
- `backend/src/jobs/scheduler.ts`
- `shared/src/calendar/business-days.ts`

## Implementation

1. Search by receipt or verified address. Show charges, activation attempts, cancellation, refunds and related cases. Restrict access, log secure link resends and route handoffs. Preserve first receipt by either party and separate first issue report from first refund request.
2. Measure seven calendar days from the later of affected payment or promised delivery. Cover renewals and stronger policies. Exclude billing errors, duplicates and unauthorized charges from this limit. Do not automatically deny mandatory remedies.
3. Give up to three business days from first report for a suitable lawful fix. If unresolved, the full affected payment with tax becomes due automatically. Initiate by the next business day. Use three business days after approval for other refunds, honoring earlier deadlines. Use the responsible party’s local holidays and save the computed deadline.
4. Track owner, status, next action, overdue alerts, original-method initiation and posting progress. Ensure escalation when founder fails to act. V15 adjusts internal shares independently. Keep later authorized periods intact for earlier refunds.

### Buyer support request

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use an order sheet with issue, requested outcome, case number and next deadline. Screenshots are optional. Show renewal cancellation separately.

### Admin order help

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Within the current Admin shell use an authorized order lookup, case queue, charge timeline, overdue status, internal notes and visibly separate buyer reply.

## Acceptance checks

- [ ] **V13-1** Test a weekend, public holiday, later delivery, repeated report to both recipients, immediate remedy, repair just in time, no approval, and billing error after day seven. Confirm one refund trigger.
- [ ] **V13-2** Reassign a case and try customer and unrelated staff reads. Verify original times, privacy and escalation.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/support-operations.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
