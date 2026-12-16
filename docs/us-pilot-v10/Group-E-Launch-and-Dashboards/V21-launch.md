# V21 · Launch from submission and handle replacement or refund

Group E  /  [V20](../Group-E-Launch-and-Dashboards/V20-ready.md) → **V21** → [V22](../Group-E-Launch-and-Dashboards/V22-withdrawal.md)  /  [Progress](../PROGRESS.md)  /  [Group prompt](RUN.md)

Implement this checkpoint in the existing Proovd repository. Read [master instructions](../MASTER-INSTRUCTIONS.md) and [design requirements](../DESIGN-REQUIREMENTS.md). Check the previous handoff, inspect current files and complete the connected behavior. In automatic mode continue after saving the result. In single-checkpoint mode stop here.

## Inputs

**Checklist owner**  S11 · Approve the draft first (line 63) / S13 · Start and extend the launch (line 72) / P05 · Refund a listing (line 45)
**Terms owner**  16.1, 16.2, 16.3, 16.4, 21.1, 21.2, 27.7, A1.1, A1.3
**Read in v10**  16.1 (L257), 16.2 (L259), 16.3 (L261), 16.4 (L263), 21.1 (L337), 21.2 (L339), 27.7 (L437), A1.1 (L445–453), A1.3 (L457–459), 10.2 (L177), 20.2 (L307), 22.1 (L357), A3.3 (L497), B1 (L534–542)

**Screen guide**  A28a (L711), A28b (L717), A35 (L723), O17 (L1161), O16 (L1167), O16a (L1173), O11a (L1155), D35 (L457), F32 (L319)

Read the relevant full passages in the [Terms](../sources/Proovd-Terms-of-Service-v10.md), [original checklist](../sources/Proovd-Developer-Checklist.md) and [screen guide](../sources/Proovd-Screen-Changes.md). Use the [corrected task checks](../DEVELOPER-CHECKLIST.md) and [clause evidence](../TOS-V10-COVERAGE.md). Screen IDs refer to a different document from checklist IDs.

## Where to start

- `backend/src/launch/launch.ts`
- `backend/src/launch/post-verification.ts`
- `backend/src/launch/creator-failure.ts`
- `backend/src/payments/listing-refund.ts`
- `backend/src/jobs/scheduler.ts`
- `backend/src/routes/admin-launch.ts`

## Implementation

1. Record placement, channel, destination, evidence, rights, disclosures and version. Require written approval before publication. Decline with reasons or return for specific corrections. Reapproval applies to new placements, reposts and material edits. Preserve style-only changes.
2. From Ready through the posting deadline, the first qualifying submission of an already public approved post sets actual UTC launch. Never substitute publication, staff verification or schedule time. Persist evidence, count visits from submission and guard concurrent first links. Start 14 consecutive days and an original six-calendar-month referral cutoff. Serialize expiry against timely submissions.
3. If the first and only qualifying post disappears during launch before a second went live, pause campaign and exclusivity immediately. Notify parties and allow founder direct sales. A qualifying replacement within seven calendar days of removal starts one fresh 14-day exclusive launch. Keep earlier orders, clicks, pay, email restrictions and referral cutoff. No second reset. A removal while another remains does nothing.
4. Require explicit founder approval for each extension. Preview and audit proposed and accepted dates, authority, reason and notification. Update only the public end and its dependent controls. Protect all other clocks.
5. Close and automatically refund the full listing payment with tax for timely withdrawal, other prelaunch closure or a missed Ready, posting or replacement deadline. Submit once to the original method within five business days. Verification never delays this. Late posts cannot revive a closed campaign.

### Draft and public URL

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Reuse the affiliate campaign manager. Show draft status, review reason and public submission as distinct steps. Do not promise a launch on draft approval.

### Replacement status

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Show the remaining replacement time, direct-sales permission and preserved referral date in both dashboards and Admin.

### Founder extension approval

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

Use a dashboard confirmation sheet for reason, proposed days, old and revised end. Require the founder’s explicit approval of that exact request.

## Acceptance checks

- [ ] **V21-1** Test boundary minus one tick, exact and plus one tick, concurrent posts and a delayed worker. Recheck month-end cutoff, missing approval and delayed verification.
- [ ] **V21-2** Run eligible sole removal, two-post removal, no replacement, success, second removal and an unapproved extension. Exercise all five listing refund paths and repeated events.

Extend the relevant existing suite or add a focused sibling test. Start with this existing suite and include the new tests in the same run.

```powershell
npx vitest run backend/src/tests/launch.test.ts
```

## Handoff

Record changed files, migration IDs, exact commands, results and evidence in [progress](../PROGRESS.md). Update owned checklist and Terms rows only when their full checks pass. Carry forward cross-phase checks explicitly. Attach the desktop and phone comparison for each changed screen and check motion, keyboard and failure states. Leave the next checkpoint a working, reproducible starting state.
