# V04 · Version product policies and the complete Terms

Group A  /  [V03](../Group-A-Foundation-and-Onboarding/V03-verification.md) → **V04** → [V05](../Group-A-Foundation-and-Onboarding/V05-free-month.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S03 · Confirm the policies (line 21) / S04 · Save the confirmed versions (line 22)
**Terms owner**  2.1, 2.2, 8.3, 8.4, 9.2, 20.1, 27.1, 27.4, 27.5
**Read in v10**  2.1 (L55), 2.2 (L57), 8.3 (L131), 8.4 (L133–135), 9.2 (L147–153), 20.1 (L305), 27.1 (L425), 27.4 (L431), 27.5 (L433), 4.1 (L77), 7.2 (L111), 7.3 (L113), 7.4 (L115), 8.1 (L127), 20.3 (L309), 27.2 (L427), B1 (L534–542), B2 (L544–554)

**Screen guide**  O04a (L175), F10a (L181), F10c (L185), F10f (L189), F10d (L193), B01 (L855)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/policies/policy-gate.ts`
- `shared/src/policies/documents.ts`
- `backend/src/db/schema/policies.ts`
- `frontend/src/features/admin/founders/stages/OnboardingStage.tsx`

## Implementation

1. Let Admin propose terms plus a separate refund link, embedded section or none. Let founders correct it themselves. Require exact text at confirmation. When extraction fails or needs access, offer a private reviewed text capture and founder confirmation. Do not accept an empty snapshot or store only a URL.
2. Save immutable text, source, material section, choice, owner, actor, UTC time and version digest. Repeat confirmation for changes. Use saved versions for V10 checkout, V11 delivery and V17 signing. Keep stronger promises and older orders intact.
3. Make the full supplied Terms, both schedules and required notices readable and savable. Store separate signed or accepted private records. Keep unfilled campaign forms distinct from completed records. Add consent history, 30-day amendment notice, fresh acceptance for material updates and no retroactive reductions.
4. Use the normal publication gate. Keep missing contact information in the release register. Prepare California notice and privacy-at-collection procedures without publishing draft placeholders. Document restricted access and authorized use of private prior-buyer matching.

### F10a/F10c · Confirm and correct policies

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Follow ConfirmAnswer for direct corrections. Show the selected refund arrangement, Open actions, exact text and an explicit acceptance of sections 7–8 if no policy exists.

### F10f · Minimum Customer Protection

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the confirmation step. Show the minimum, qualifying failures and deadlines near the required action. Allow opening and saving the full wording.

### Terms version review

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse the review step for material changes. Show effective date, affected version, downloadable documents, acceptance and a clear way to decline.

## Acceptance checks

- [ ] **V04-1** Exercise all three arrangements including wrong URL, no second link, unsigned minimum and stronger seller promise. Edit text at the same URL after purchase and verify the earlier version remains available.
- [ ] **V04-2** Test new-campaign refusal on unaccepted terms, prior campaign continuity, formatting-only edit and decline of optional permissions. Check empty policy store and unpublished copy do not unlock live mode.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/policy-versions.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
