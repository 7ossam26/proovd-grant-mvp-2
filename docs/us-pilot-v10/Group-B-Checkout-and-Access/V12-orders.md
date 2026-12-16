# V12 · Recover purchases and stop renewals

Group B  /  [V11](../Group-B-Checkout-and-Access/V11-delivery.md) → **V12** → [V13](../Group-B-Checkout-and-Access/V13-support.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S18 · Find my purchase (line 85) / P15 · Cancel or request a refund (line 134)
**Terms owner**  5.2, 5.3, 5.4, 6.1, 6.2
**Read in v10**  5.2 (L91), 5.3 (L93), 5.4 (L95), 6.1 (L99), 6.2 (L101), 3.2 (L71), 4.2 (L79), 5.1 (L89), 7.4 (L115), 22.4 (L363)

**Screen guide**  B14 (L935), B15 (L941), B16 (L955), B18 (L961), B19 (L979), P11 (L823)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/routes/backer.ts`
- `backend/src/auth/token-service.ts`
- `backend/src/backers/workspace/read.ts`
- `frontend/src/features/public/campaign/MagicLinkRequest.tsx`
- `frontend/src/features/public/backer/BackerPage.tsx`
- `backend/src/jobs/scheduler.ts`

## Implementation

1. Expose Find my purchase during all sale states. Always return the same confirmation. Send a short-lived, scoped sign-in only to matching buyers. Use existing token expiry and request limits. Restrict receipt, order and product access to the authenticated buyer and maintain after archive.
2. Accept a clear stop request through receipt or account link and either email channel. Log submission or earliest mailbox receipt before checks. Provide audited staff entry for email requests. Forward promptly, disable future billing, notify seller and buyer, show paid-through date and refund any renewal taken after timely cancellation.
3. Keep the founder responsible for failed renewal recovery. Notify before suspension. An old retry cannot restart billing. Maintain the same account through paid months. Save consent evidence for the longer of three years from consent or one year after termination.
4. Schedule statements, renewal disclosures and cancellation links, annual reminders and required advance notices. Test introductory transitions. Require fresh consent for an increase outside the agreed schedule, otherwise preserve agreed terms or honor an authorized prospective end.

### Your purchases and billing

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Follow the dashboard purchase list and sheet patterns. Surface paid-through date, receipt, access, billing status, Stop renewal and a distinct refund action. Use an expired-link state with a single recovery action.

## Acceptance checks

- [ ] **V12-1** Compare known and unknown email responses. Exercise expired and fresh links, another buyer’s order, archived access and one-time purchase without billing controls.
- [ ] **V12-2** Cancel by each route during a failed renewal retry and on a duplicate delivery. Verify one confirmation, correct end date and no unintended current-period refund. Exercise annual and fee-change reminders.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/backer-cancellation.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
