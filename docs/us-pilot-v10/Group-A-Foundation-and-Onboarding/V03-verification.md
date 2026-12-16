# V03 · Collect safe reviewer access or book a demo

Group A  /  [V02](../Group-A-Foundation-and-Onboarding/V02-website.md) → **V03** → [V04](../Group-A-Foundation-and-Onboarding/V04-policies.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S02 · Verify the product (line 20)
**Terms owner**  Contributes to the primary owners listed in the matrix.
**Read in v10**  9.2 (L147–153), 9.3 (L155), 10.1 (L171–175)

**Screen guide**  F10b (L167), F10e (L171), F14 (L135), F17 (L147), O04 (L1089), O05 (L225)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `frontend/src/surfaces/founder-flow/SocialsStep.tsx`
- `frontend/src/surfaces/founder-flow/InterviewStep.tsx`
- `backend/src/interviews/calcom.ts`
- `backend/src/interviews/webhook.ts`
- `backend/src/workspace/service.ts`

## Implementation

1. Collect restricted temporary invitation, tasks, expected results, cost, expiration, limits and support contact. Keep credentials and private links out of general records, logs, public copy and affiliate assets. Prohibit production passwords or real customer data.
2. Persist separate booked, rescheduled, canceled, failed and complete outcomes. Confirm provider acceptance once and safely handle duplicate events. A product demo never earns the interview saving. Offer a local calendar substitute through the same service contract.
3. Create a reviewer work item as soon as access or booking is available. Show the confirmed live site, staff-chosen customer tasks and visible domain check. Allow another demo or temporary access. Continue setup during review. Close reviewer access after testing and record closure without retaining secrets.

### F10b · Product check

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

After Socials use the existing step frame and two dashboard choice cards. Reveal temporary account details progressively, retaining unsaved values.

### F10e · Book Product Demo

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse InterviewStep calendar layout, duration, local zone, available slots and confirmation on a dedicated demo page. Give it its own booking type.

## Acceptance checks

- [ ] **V03-1** Try both methods, duplicate confirmations, unavailable slots and expired invitations. Check the discount calculation before and after demo-only booking.
- [ ] **V03-2** Inspect the public campaign, kit, exports and unauthorized API responses for private fields. Verify the reviewer can see the required steps until closure.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/interview-webhook.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
