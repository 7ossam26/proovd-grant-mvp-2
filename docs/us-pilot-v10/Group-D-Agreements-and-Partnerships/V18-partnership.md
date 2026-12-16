# V18 · Accept one partnership and deliver private access

Group D  /  [V17](../Group-D-Agreements-and-Partnerships/V17-listing.md) → **V18** → [V19](../Group-D-Agreements-and-Partnerships/V19-bonuses-and-permissions.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S09 · Give access after both accept (line 61) / S10 · Accept the partnership (line 62)
**Terms owner**  1.3, 2.4, 9.5, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, B3
**Read in v10**  1.3 (L51), 2.4 (L61), 9.5 (L159–163), 15.1 (L241), 15.2 (L243), 15.3 (L245), 15.4 (L247), 15.5 (L249–251), 15.6 (L253), B3 (L560–574), 2.1 (L55), 10.1 (L171–175), B1 (L534–542)

**Screen guide**  F41 (L423), F42 (L429), F43 (L435), F43a (L441), F54 (L445), O09 (L1105), O10 (L1111), A06 (L631), A09 (L637), A10 (L643), A14 (L655), A15 (L661), A19 (L667), A19b (L673), A16 (L687), A16a (L693), A20a (L699), A19a (L705)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/affiliates/partnership.ts`
- `backend/src/affiliates/matches.ts`
- `backend/src/routes/creator-decisions.ts`
- `frontend/src/surfaces/creator-app/CreatorPitch.tsx`
- `frontend/src/surfaces/creator-invite/PitchApplication.tsx`
- `frontend/src/surfaces/founder-flow/CreatorMatchesStep.tsx`

## Implementation

1. Require final approval before founder selection. Show real candidates, waiting, pending, pass and mutual states. Restrict offers to the assigned authenticated Creator, assess US work location and eligibility, and make evaluation and all posting voluntary. Paid deliverables follow separate terms.
2. Complete B1/B3 and record the exact offer, displayed notice and label, all versions, identity and UTC acceptance. Supply both private dated copies for six-year minimum retention. Do not require initials, an ordinary signature, B4 or renewal permission. Open payout setup and issue a distinct buyer link and code for accepted offers. Promotion requires approval.
3. Start the 48-hour working-access deadline only when both have accepted and required activation details have arrived. Request details promptly. Use a unique code and redemption URL, private invitation or consented email activation. Replace broken access privately. Escalate overdue delivery without resetting launch dates.
4. Record actual successful activation once using verified redemption or founder confirmation. End one calendar month later at the same UTC time, clamping month end. No card, auto-renewal, buyer credit, commission or required post. Keep these permissions separate from paid-buyer stock.

### A19 · Offer and acceptance

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Keep the pitch structure. Put the exact notice below immediately above Accept Partnership with conspicuous links and a separate decline action. Use one click without an agreement checkbox.

### F43a · Give access

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use the Founder Flow allowance summary and three private delivery choices for the specific mutual match. Show the actual deadline and support details.

### A16 · Try product

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use an individual activation step. Show allowance, instructions, redemption deadline, replacement help and end date once activated. Keep buyer credentials visibly separate.

**Required B3 notice**

> By clicking “Accept Partnership,” you agree to Proovd’s Terms of Service, Schedule A and your Campaign Record (B1 and B3), including the commission and payment terms.

## Acceptance checks

- [ ] **V18-1** Check decline, repeated click, outdated offer, wrong affiliate, no match, one-sided acceptance, late details and delayed delivery. Assert the exact notice remains visible before the action.
- [ ] **V18-2** Test all three private methods, Jan 31 to Feb 28, broken link replacement and voluntary non-posting. Confirm access cannot be exposed through shared links.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/creator-partnership.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
