# V14 · Pay each earned commission on schedule

Group C  /  [V13](../Group-B-Checkout-and-Access/V13-support.md) → **V14** → [V15](../Group-C-Payments-and-Refunds/V15-settlement.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P12 · Set up payouts (line 124) / P13 · Pay the affiliate (line 125)
**Terms owner**  17.2, 18.1, 18.2, 18.3, 18.4, A4.1, A4.2
**Read in v10**  17.2 (L275), 18.1 (L281), 18.2 (L283), 18.3 (L285), 18.4 (L287), A4.1 (L501), A4.2 (L503), 15.1 (L241), 17.1 (L273), 18.5 (L289), A4.3 (L509–526), B3 (L560–574)

**Screen guide**  A20a (L699), A31 (L761), A33 (L773), M04 (L779), M05 (L1015), M06 (L1021), M07 (L1027)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/routes/payouts.ts`
- `backend/src/affiliates/creator-money.ts`
- `backend/src/close/earnings.ts`
- `backend/src/payments/stripe-client.ts`
- `backend/src/jobs/scheduler.ts`
- `frontend/src/surfaces/creator-app/CreatorEarnings.tsx`

## Implementation

1. Verify eligibility, work location, tax requirements and supported payout destination. Use provider-hosted identity and bank data where supported. Keep protected references rather than raw account details. Store the agreed destination in the B3 record.
2. Create a per-payment commission obligation from V10, independently funded by Proovd. Use the original payment time plus 168 hours, including weekends, then the next daily run within 24 hours with no minimum. Recheck open requests atomically before submission. Persist provider references and distinguish pending, held, cleared, sent, available, bank arrival and failed.
3. Hold only affected funds where permitted. Notify and review at least every 14 days where allowed. Release when the reason ends or by day 30 unless ongoing lawful grounds are documented. No restart on reopening. Retry within 24 hours of resolution or earlier when required. Correct overdue amounts promptly.
4. Record denied and substantiated missing credit claims. Acknowledge within five business days, investigate privately and offer review. Document withholding, reporting, alternate route and undeliverable balance handling.

### Payout setup and statement

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse CreatorEarnings with the dashboard hierarchy. Show missing setup, itemized status, bonus, deductions, next action and the difference between sent, available and bank arrival.

### Credit review

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a short dashboard sheet for campaign, link or code, date and non-sensitive proof. Allow a second review and show status.

## Acceptance checks

- [ ] **V14-1** Test exact clearance and transfer boundaries, one small sale, simultaneous workers, payout failure, later bank arrival and an unresolved verification issue. Block duplicate transfers.
- [ ] **V14-2** Hold one of two sales, check days 14, 28 and 30, lawful continuing reason, release and reopening. Confirm the other sale pays on schedule.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/creator-earnings.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
