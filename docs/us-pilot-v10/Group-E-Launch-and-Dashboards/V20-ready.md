# V20 · Approve the exact page and record Ready

Group E  /  [V19](../Group-D-Agreements-and-Partnerships/V19-bonuses-and-permissions.md) → **V20** → [V21](../Group-E-Launch-and-Dashboards/V21-launch.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S12 · Wait up to seven days (line 71)
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  10.1 (L171–175), A1.1 (L445–453), A1.3 (L457–459), B1 (L534–542)

**Screen guide**  F35 (L355), F38 (L361), F39 (L367), F40 (L373), F44 (L379), F47 (L385), F53 (L391), F44a (L397), O12 (L403), O15 (L1149), F45 (L417), F41 (L423), F54 (L445), D25 (L543), D26 (L549), D27 (L555), D28 (L561)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/campaign/review.ts`
- `backend/src/campaign/readiness.ts`
- `backend/src/campaign/live-editing.ts`
- `frontend/src/surfaces/founder-flow/CampaignRevealStep.tsx`
- `frontend/src/features/admin/founders/stages/CampaignSetupStage.tsx`
- `frontend/public/campaign-reference/editor.html`

## Implementation

1. After verified payment open FAQs, optional plan-specific private community, preview and submission. Keep purchases disabled. Only editable marketing and media may change in the page editor. Protect signed pricing, disclosures, published claims and policy references server-side. Keep private destinations outside public data.
2. Save and approve exact submitted versions. Preserve unsaved edits on failure, show section-specific corrections and retain prior approved public content until changes pass. Verify real checks, signatures, listing payment, free month, working checkout and final page approval together.
3. Record Ready atomically as soon as all requirements hold within seven calendar days from payment. Notify participants, append B1 and start the independent seven-day posting deadline. No match, individual access or welcome-letter action can move either deadline. Allow founder direct sales while waiting. Route missed deadline to V21.
4. Connect real matches, individual decisions and pending replies to V18. Complete and replay the whole V08 setup path including reloads and old links.

### Final review and Ready status

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the existing reveal and approval components. Show the exact saved page, in-place feedback and a clear Waiting for the first live link state with the UTC deadline.

## Acceptance checks

- [ ] **V20-1** Change a submitted draft after staff opens it. Reject stale approval and protected field edits. Recheck a failed save and a resubmission without charging again.
- [ ] **V20-2** Record payment May 1 noon UTC and Ready May 3 noon. Verify setup deadline May 8 and post deadline May 10, including zero matches. Exercise each missing prerequisite and duplicate approvals.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/features/admin/founders/stages/CampaignSetupStage.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
