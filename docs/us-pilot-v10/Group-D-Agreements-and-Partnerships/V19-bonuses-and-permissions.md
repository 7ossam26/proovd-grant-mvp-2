# V19 · Authorize Gift Bonuses and optional publicity separately

Group D  /  [V18](../Group-D-Agreements-and-Partnerships/V18-partnership.md) → **V19** → [V20](../Group-E-Launch-and-Dashboards/V20-ready.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  P11 · Gift Bonus (line 123)
**Terms owner**  20.4, 20.5, 20.6, 20.7, 20.8, 20.9, 21.3, A2.4, B4
**Read in v10**  20.4 (L317), 20.5 (L319), 20.6 (L321–323), 20.7 (L325), 20.8 (L327), 20.9 (L329), 21.3 (L341–343), A2.4 (L483–485), B4 (L580–608), 15.2 (L243), A2.2 (L477–479), B2 (L544–554), B3 (L560–574)

**Screen guide**  D11 (L475), D11a (L481), A19b (L673)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/affiliates/matches.ts`
- `backend/src/affiliates/creator-money.ts`
- `frontend/src/surfaces/founder/FounderHomeRelationship.tsx`
- `frontend/src/surfaces/founder/FounderHomeHistory.tsx`
- `backend/src/db/schema/decisions.ts`

## Implementation

1. Check signed B2 and accepted matching B3 permission per recipient. Allow multiple creators independently. Apply 3–10 extra points to future eligible sales from confirmation until stated end within the original referral cutoff and agreed limits. Only increases can replace active grants. No stacking, reductions, retroactive edits or extra work.
2. Compute founder cost once, preserve buyer price and Proovd’s 8%, persist dated evidence and notify both sides. Read the applicable bonus at the original sale in V10, V14 and V15 including corrections.
3. Implement complete B4 scope, parties, signature, approval references and private copy. Separate authorized de-identified results from named use. Track every affected party’s permission, exact excerpts and signed scope. Stop new use on expiry or withdrawal and queue removal of controlled uses. Protect private terms, claims, rights and confidentiality exceptions.

### Gift Bonus confirmation

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Keep the relationship card and in-place confirmation. Name the recipient, cost, old and new split and end date. Show history in the existing dashboard.

### B4 · Optional publicity

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a separate settings sheet for each party with six independent permissions, scope and signature. Include expiry and withdrawal. Keep decline as easy as closing the sheet.

## Acceptance checks

- [ ] **V19-1** Exercise two affiliates with different grants, a raise, forbidden decrease, missing B3, past sale and expired grant. At $20 plus five points verify $7.40 founder, $11 affiliate and $1.60 Proovd.
- [ ] **V19-2** Decline all publicity, then sign one item and revoke it. Confirm no effect on participation or earnings and no use of unsigned content.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/surfaces/founder/founder-bonus.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
