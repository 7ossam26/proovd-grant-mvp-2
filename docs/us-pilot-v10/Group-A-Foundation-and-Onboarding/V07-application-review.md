# V07 · Complete the application review gate

Group A  /  [V06](../Group-A-Foundation-and-Onboarding/V06-connect.md) → **V07** → [V08](../Group-A-Foundation-and-Onboarding/V08-plans-and-resume.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S05 · Review the application (line 23)
**Terms owner**  9.3
**Read in v10**  9.3 (L155), 3.3 (L73), 9.2 (L147–153), 10.1 (L171–175)

**Screen guide**  O05 (L225), O02a (L1077), F24a (L231), F24 (L237), F25 (L243)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/campaign/application-review-gate.ts`
- `backend/src/founders/panel/service.ts`
- `frontend/src/features/admin/founders/stages/ApplicationReviewStage.tsx`
- `frontend/src/surfaces/founder-flow/ApplicationReviewStep.tsx`

## Implementation

1. Persist reviewer, version, live domain, tasks, date, observed result, evidence, comparison, limits and access closure for each claim. Scope changes invalidate dependent evidence. Claims without current proof cannot be labeled Tested.
2. When Stripe checks finish, validate confirmed domains, policies, discounts, commitment and product results. Show pending cause, scheduled time or exact field and reason to fix. Save resubmission and decline reason with support path.
3. On approval skip waiting and unlock profile server-side. Approval cannot charge the listing, mark Ready or enable public checkout. Keep final page approval independent.

### O05 · Claim evidence

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Within the existing Admin review frame use concise feature rows, evidence detail and inline decisions. Keep confidential instructions separate from what the founder sees.

## Acceptance checks

- [ ] **V07-1** Force direct profile navigation before approval. Test background review finishing early, blocked demo, specific correction and decline. Check owner can resume with earlier work intact.
- [ ] **V07-2** Invalidate one feature version and verify its prior evidence does not validate a different feature or newer claim.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/founder-admin-e2e.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
