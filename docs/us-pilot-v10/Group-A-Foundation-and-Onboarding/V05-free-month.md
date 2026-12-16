# V05 · Explain and save the affiliate access promise

Group A  /  [V04](../Group-A-Foundation-and-Onboarding/V04-policies.md) → **V05** → [V06](../Group-A-Foundation-and-Onboarding/V06-connect.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S07 · Explain the free month (line 32)
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  9.5 (L159–163), 15.4 (L247), B2 (L544–554), B3 (L560–574)

**Screen guide**  F28a (L205), F28b (L209), F28c (L213), F28d (L217), O03 (L1083), O04 (L1089)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `frontend/src/surfaces/founder-flow/FlowPage.tsx`
- `frontend/src/features/admin/founders/stages/OnboardingStage.tsx`
- `backend/src/routes/admin-founder-panel.ts`
- `shared/src/vetting/flow.ts`

## Implementation

1. Store versioned commitment, units or no-limit declaration, plan scope, 48-hour rule and actor. Cover one-time products through equivalent temporary access. Explain that the free calendar month begins at activation.
2. Display code with redemption URL, private invite and consented-email activation instructions. Collect no inventory, codes or recipient addresses here. Keep matched invitations private in V18.
3. Expose commitment status to Admin. Block seller setup when it is absent. Edits before agreement require reconfirmation without erasing unrelated answers.

### F28a/F28b · Affiliate allowance

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a concise Founder Flow field with the initial affiliate estimate. Support founder units, features, amount and limits, plus the guide’s unlimited option.

### F28c/F28d · Delivery and promise

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Animate the field out when unlimited. Reveal the three instructional choices on either path and confirm the promise before Stripe. Show a static equivalent with reduced motion.

## Acceptance checks

- [ ] **V05-1** Try blank, typed, unlimited, toggle back and saved reload paths. Verify one clear choice and no code fields posted.
- [ ] **V05-2** Check the estimate remains distinct from follower and real match counts. Test keyboard navigation and the no-motion path.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run shared/src/vetting/flow.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
