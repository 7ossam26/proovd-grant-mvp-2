# V23 · Publish a purchase-ready page for a working product

Group E  /  [V22](../Group-E-Launch-and-Dashboards/V22-withdrawal.md) → **V23** → [V24](../Group-E-Launch-and-Dashboards/V24-dashboards.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S15 · Show what was tested (line 82) / S16 · Remove funding and comments (line 83)
**Terms owner**  3.3
**Read in v10**  3.3 (L73), 3.1 (L69), 4.1 (L77), 9.3 (L155), 10.3 (L179)

**Screen guide**  P04 (L793), P05 (L799), P07 (L805), P08 (L811), P10 (L817), P11 (L823), P12 (L829), P13 (L835), P14 (L841), S07 (L1229)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `frontend/src/features/public/campaign/DesignedCampaignPage.tsx`
- `frontend/src/features/public/campaign/CampaignPage.tsx`
- `frontend/public/campaign-reference/Main.dc.html`
- `frontend/public/campaign-reference/campaign-page.js`
- `backend/src/campaign/public-page.ts`
- `backend/src/campaign/comments.ts`

## Implementation

1. Render the same approved offer and confirmed policies in both public implementations and the founder preview. Show one-plan or multi-plan actions, price now, renewal terms, seller and private community benefit only where eligible. Never serve the private link publicly.
2. Attach tested feature, observed result, version, date, limits, listing fee relationship, platform share and applicable affiliate commission to supported claims only. Remove stale or unsupported labels after material changes until rechecked.
3. Remove funding strips, reservation counts, preorders, countdowns, false scarcity and public comments on v10 surfaces. Reject new public comments including old tabs. Preserve private feedback and access to receipts and support.
4. Refresh stale plans and re-evaluate V22 eligibility at every purchase action. Keep preview, prelaunch, sold-out, paused and expired states actionable for existing customers. Allow valid late referral code entry even when general checkout is closed.

### Public offer states

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Keep the existing campaign template and approved brand assets. Use the familiar purchase layout for plan, terms, eligibility and immediate access. Keep Find my purchase and help visible in every state.

## Acceptance checks

- [ ] **V23-1** Open a live tab, pause sales and attempt payment. Confirm no new charge. Test late referral link and code, after expiry, sold out and an invalid code without an eligible click.
- [ ] **V23-2** Inspect public payloads for secrets, removed labels and old forms. Check a verified claim becoming stale, old comment submission rejection and support after closure.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run frontend/src/features/public/campaign/designed-campaign.test.tsx
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
