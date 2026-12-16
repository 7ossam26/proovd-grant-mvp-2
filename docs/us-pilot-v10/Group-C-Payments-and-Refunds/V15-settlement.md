# V15 · Reconcile refunds, disputes and unpaid fees

Group C  /  [V14](../Group-C-Payments-and-Refunds/V14-payouts.md) → **V15** → [V16](../Group-C-Payments-and-Refunds/V16-test-plans.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P14 · Recover a missing fee (line 126) / P17 · Refund before payout (line 136) / P18 · Refund after payout (line 137) / P19 · Partial refunds and disputes (line 138)
**Terms owner**  12.1, 12.2, 12.3, 12.4, 14.2, 14.3, 14.4, 18.5, A4.3
**Read in v10**  12.1 (L199), 12.2 (L201), 12.3 (L203), 12.4 (L205), 14.2 (L223), 14.3 (L225), 14.4 (L227–233), 18.5 (L289), A4.3 (L509–526), 7.3 (L113), 7.4 (L115), 18.2 (L283), A2.1 (L467–475), A4.1 (L501)

**Screen guide**  M08 (L1041), M09 (L1045), M10 (L1049), M10a (L1053), M10b (L1057), M11 (L1061), M12 (L1065)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/refunds/service.ts`
- `backend/src/disputes/service.ts`
- `backend/src/close/reconciliation.ts`
- `backend/src/payments/webhook-handlers.ts`
- `backend/src/admin/money-controls.ts`

## Implementation

1. Use the earliest refund request at either party. Without a request use the earlier available automatic due time or refund initiation. Protect credit already available at that instant or a transfer initiated before the instant, irreversible by that instant and ultimately successful at the agreed destination. Attempt to stop reversible transfers. Verify uncertain outcomes without delaying buyer relief.
2. Handle ordinary full and partial refunds in eligible pre-tax units. Reduce unprotected commission and platform share proportionally. For protected payouts return only Proovd’s retained proportion. Include bonuses, cap cumulative adjustments at amounts collected or owed, refund applicable buyer tax, and reconcile fee refunds separately from seller charges. Release denied holds.
3. Deduplicate by order, provider refund and adjustment. Separate disputes, fraud, duplicates and verified errors. Record evidence, response deadline, itemized notice and objection before lawful recovery. Restore reversals. Cover founder-caused losses only after crediting recoveries and platform fault.
4. Pause affected faulty checkout, reconcile verified shortfall, retest before reopening and issue itemized invoices with dispute handling. No unapproved debit or protected offsets. Pay verified diverted commissions plus bonuses on the original schedule even with no fee recovery. Do not implement A4.4.

### Admin settlement detail

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the money workspace to show refund timing, payout protection evidence, buyer refund, founder credit, affiliate adjustment, outstanding amount and dispute history separately.

## Acceptance checks

- [ ] **V15-1** Run all four A4.3 examples, including the irreversible-but-later-successful transfer and the same transfer failing. Test no request, a pending reversible transfer, direct fee refund, bonus, renewal, repeated partial refunds and dispute reversal.
- [ ] **V15-2** Reconcile the same refund from two entry points. Confirm verified bypass with no collection still pays in full and missing tracking alone proves nothing.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/refunds.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
