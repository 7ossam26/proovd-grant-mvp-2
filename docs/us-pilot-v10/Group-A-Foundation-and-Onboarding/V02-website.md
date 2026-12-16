# V02 · Confirm the live website and recover the invitation

Group A  /  [V01](../Group-A-Foundation-and-Onboarding/V01-retire-legacy.md) → **V02** → [V03](../Group-A-Foundation-and-Onboarding/V03-verification.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S01 · Confirm the live website (line 19)
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  9.2 (L147–153), 10.1 (L171–175), 10.5 (L183)

**Screen guide**  F01 (L51), F02 (L57), F03 (L63), F04 (L69), F10 (L75), F05 (L79), F06 (L85), F07 (L91), F08 (L97), F09 (L103), O03 (L1083), S05 (L1217)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `shared/src/vetting/flow.ts`
- `frontend/src/routes.tsx`
- `backend/src/routes/draft.ts`
- `backend/src/vetting/service.ts`
- `frontend/src/surfaces/founder-flow/ConfirmAnswer.tsx`
- `frontend/src/features/admin/founders/stages/InviteStage.tsx`

## Implementation

1. Save founder, product, problem, solution, site and alternate domains on the invitation. Store estimated initial affiliate count separately from combined followers, source and date. Deduplicate profiles. Hide unknown estimates and explain audience overlap.
2. Add a draft-token step using the existing token guard and page registry. Normalize and validate public web addresses, keep the user's correction on failure and save the precise set confirmed. Do not pass draft tokens to external sites.
3. Preserve personalized greeting and reduced motion. Claim the verified draft exactly once, support sign-in and resumable progress, keep editable positioning and return-to-edit behavior. Respect the token-to-account boundary.

### F10 · Live website

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Place between Solution and Reach. Model the editable URL on EmailStep and the confirmation on ConfirmAnswer. Offer Open, replace, add domains and a separate authority check. Reset confirmation after edits.

## Acceptance checks

- [ ] **V02-1** Exercise the complete sequence, invalid URL correction, missing estimate, repeated confirmation, reload and crossing account claim. Confirm one owner and no cross-invite data.
- [ ] **V02-2** Change a confirmed domain, prove stale confirmation no longer authorizes review and return to positioning after editing an earlier answer.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/founder-invitation.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
