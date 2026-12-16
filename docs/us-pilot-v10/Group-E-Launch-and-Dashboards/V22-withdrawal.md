# V22 · Enforce sale routing, withdrawal and surviving rights

Group E  /  [V21](../Group-E-Launch-and-Dashboards/V21-launch.md) → **V22** → [V23](../Group-E-Launch-and-Dashboards/V23-public.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S14 · Confirm withdrawal (line 74) / P07 · Route each sale (line 73)
**Terms owner**  10.2, 10.3, 22.1, 22.2, 22.3, 22.4, 23.1, 23.2, 23.3, 23.4, A3.3
**Read in v10**  10.2 (L177), 10.3 (L179), 22.1 (L357), 22.2 (L359), 22.3 (L361), 22.4 (L363), 23.1 (L367–371), 23.2 (L373), 23.3 (L375), 23.4 (L377), A3.3 (L497), 14.3 (L225), 26.1 (L413), A1.1 (L445–453), A3.2 (L495), B1 (L534–542)

**Screen guide**  D33 (L581), D33a (L587), D33b (L593), O19 (L599), O20 (L605), A29b (L611), A30 (L617), P13 (L835), P14 (L841)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/campaign/openness.ts`
- `backend/src/attribution/service.ts`
- `backend/src/campaign/live-editing.ts`
- `backend/src/payments/connected-accounts.ts`
- `frontend/src/surfaces/founder/FounderHomeSettings.tsx`
- `frontend/src/surfaces/creator-invite/CampaignManage.tsx`

## Implementation

1. Use one server eligibility decision for offer, quote, submit, webhook reconciliation and both dashboards. Direct sales are permitted before launch and during the replacement pause. Covered public sales including founder promotions use Proovd during actual exclusivity. Close general checkout at actual end. Preserve eligible referrals through original cutoff. Deny new charges on stale or disconnected sessions.
2. Record withdrawal by account or qualifying email with reason, exact acknowledgment, version, original receipt UTC and confirmation. End enrollment and new placements on receipt. If selling continues keep remaining exclusivity unless genuine shutdown, law, valid termination for material breach or failed launch applies. Preserve handoff, paid orders and refunds.
3. Keep creator reports separate from exit. Preserve earlier eligible posts and pay. Stop new clicks and codes when promotion must stop, retain documented earlier clicks within both windows. At expiry archive without hiding receipts, statements or help.
4. Provide distinct pause, protective action, no-fault notice, closure, disconnection and account closing paths. Document seller routing, balance reconciliation, unused prepaid refunds, subscription management and review deadlines.

### D33 · Withdraw campaign

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a single founder settings page. Show remaining exclusivity where applicable, fees, placements, links, order duties and support. Require reason and the exact unchecked acknowledgment below before Confirm Withdrawal.

**Required section 23.1 acknowledgment**

> “I take responsibility for all existing and outstanding orders from withdrawal onward, including delivery, support, refunds, disputes, chargebacks and legal obligations. I release Proovd from this responsibility to the extent the law allows.”

## Acceptance checks

- [ ] **V22-1** Test direct seller and referral flow before start, live, paused, fresh launch, extension, day 16, cutoff and archive. Verify unrelated direct sale after exclusivity has no fee.
- [ ] **V22-2** Exercise both withdrawal channels, missing acknowledgment, ordinary withdrawal during continuing sales, each early-end exception, private report and explicit exit. Check no unauthorized shortening through disconnect.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/live-operations.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
