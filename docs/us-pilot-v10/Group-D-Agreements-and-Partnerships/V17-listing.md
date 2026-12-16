# V17 · Sign the final quote and collect one listing fee

Group D  /  [V16](../Group-C-Payments-and-Refunds/V16-test-plans.md) → **V17** → [V18](../Group-D-Agreements-and-Partnerships/V18-partnership.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P03 · Record the agreement (line 43) / P04 · Show the listing total (line 44)
**Terms owner**  1.2, A1.2, B1, B2
**Read in v10**  1.2 (L49), A1.2 (L455), B1 (L534–542), B2 (L544–554), 2.1 (L55), 10.1 (L171–175), 27.4 (L431), A1.1 (L445–453), A1.3 (L457–459)

**Screen guide**  F16 (L153), F29a (L307), F31 (L313), F32 (L319), F30 (L325), F33 (L329), F34 (L335), F33d (L341), O11 (L1137)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `shared/src/money/listing-fee.ts`
- `backend/src/workspace/listing-fee.ts`
- `backend/src/payments/listing-checkout.ts`
- `backend/src/payments/listing-clocks.ts`
- `frontend/src/surfaces/founder-flow/FeeSummary.tsx`
- `frontend/src/surfaces/founder-flow/FeeStep.tsx`

## Implementation

1. Use integer cents and server quote authority. Apply $2 visuals, $2 combined branding, $4 confirmed founder interview, $1 story and $1 socials once each. No discount for demo. Display pending items separately. Apply maximum $10 off $35, minimum $25 before tax. Disable conflicting Admin adjustments and v10 waivers.
2. Complete all B1/B2 fields from the approved offer, policies, checks, access promise, rights, bonus permission, covered channels, rates, withdrawal, replacement and refund allocation. Preserve optional blank choices as unauthorized. Sign both records after tests and final quote. Capture both signers, authority, exact version, signature and time. Supply private dated copies and keep at least six years. Append future B1 events separately.
3. Compare signed and current quote at payment. Resolve changed price, tax or material terms before charging. Recover the original attempt after interruption. Save one itemized receipt and successful listing timestamp. Start the seven-day UTC Ready deadline immediately. Listing payment alone never opens buyer checkout. Wire V20/V21 to this fact.

### F30 · Sign founder agreement

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a concise review page with the final quote, dates, refund cutoff, replacement and exclusivity summary, then links to read and save the exact full records before intentional signature.

### Proovd countersignature

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the existing Admin listing stage. Show the same saved quote and agreement versions, authorized signer, missing fields and dated signed copy.

## Acceptance checks

- [ ] **V17-1** Test all 32 savings combinations, pending interview, double branding, changed quote, failed tax, missing signature, duplicate payment event and reload.
- [ ] **V17-2** Compare both copies, receipt and ledger. Confirm the Ready deadline starts only on successful payment and remains fixed on later edits.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/listing-checkout.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
