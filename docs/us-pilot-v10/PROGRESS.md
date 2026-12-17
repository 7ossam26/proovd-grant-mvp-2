# Implementation progress

[Start or resume](START-HERE.md) · [Task ledger](DEVELOPER-CHECKLIST.md) · [Clause ledger](TOS-V10-COVERAGE.md)

**Local checkpoints complete** — V26 reverified 2026-12-17. Production remains blocked. See the [release register](PRODUCTION-REMAINING.md).

Update the pointer and table at each checkpoint. Set `In progress` before editing and save a concrete handoff before moving on. Allowed statuses are `Pending`, `In progress`, `Blocked` and `Verified`. A checkpoint can pass its own tests while a cross-phase task awaits integration. Keep such tasks open in the separate ledgers.

| Checkpoint | Group | Implementation | Local result | Evidence |
|---|---|---|---|---|
| V00 | A | [Freeze the baseline and isolate v10](Group-A-Foundation-and-Onboarding/V00-foundation.md) | Verified | Handoffs / V00 |
| V01 | A | [Remove retired paths from new campaigns](Group-A-Foundation-and-Onboarding/V01-retire-legacy.md) | Verified | V01 follow-up · 115/115 |
| V02 | A | [Confirm the live website and recover the invitation](Group-A-Foundation-and-Onboarding/V02-website.md) | Verified | V02 follow-up · acceptance checks passed |
| V03 | A | [Collect safe reviewer access or book a demo](Group-A-Foundation-and-Onboarding/V03-verification.md) | Verified | V03 follow-up · acceptance checks passed |
| V04 | A | [Version product policies and the complete Terms](Group-A-Foundation-and-Onboarding/V04-policies.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V05 | A | [Explain and save the affiliate access promise](Group-A-Foundation-and-Onboarding/V05-free-month.md) | Verified | V05 follow-up · acceptance checks passed |
| V06 | A | [Connect and verify the founder’s seller account](Group-A-Foundation-and-Onboarding/V06-connect.md) | Verified | V06 follow-up · acceptance checks passed |
| V07 | A | [Complete the application review gate](Group-A-Foundation-and-Onboarding/V07-application-review.md) | Verified | V07 follow-up · acceptance checks passed |
| V08 | A | [Finish the founder sequence and lock plan pricing](Group-A-Foundation-and-Onboarding/V08-plans-and-resume.md) | Verified | V08 closeout · [report](FINAL-REPORT.md) |
| V09 | B | [Identify first purchases and credit one referral](Group-B-Checkout-and-Access/V09-buyer-and-referral.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V10 | B | [Collect an immediate payment and one correct fee](Group-B-Checkout-and-Access/V10-checkout.md) | Verified | V10 closeout · [report](FINAL-REPORT.md) |
| V11 | B | [Recover payments and deliver access once](Group-B-Checkout-and-Access/V11-delivery.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V12 | B | [Recover purchases and stop renewals](Group-B-Checkout-and-Access/V12-orders.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V13 | B | [Manage cases and enforce remedy deadlines](Group-B-Checkout-and-Access/V13-support.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V14 | C | [Pay each earned commission on schedule](Group-C-Payments-and-Refunds/V14-payouts.md) | Verified | V14 closeout · [report](FINAL-REPORT.md) |
| V15 | C | [Reconcile refunds, disputes and unpaid fees](Group-C-Payments-and-Refunds/V15-settlement.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V16 | C | [Require an auditable test run for each plan](Group-C-Payments-and-Refunds/V16-test-plans.md) | Verified | Handoffs / V16 and plan matrix drill |
| V17 | D | [Sign the final quote and collect one listing fee](Group-D-Agreements-and-Partnerships/V17-listing.md) | Verified | V17 follow-up and V26 recheck |
| V18 | D | [Accept one partnership and deliver private access](Group-D-Agreements-and-Partnerships/V18-partnership.md) | Verified | V18 follow-up and V26 recheck |
| V19 | D | [Authorize Gift Bonuses and optional publicity separately](Group-D-Agreements-and-Partnerships/V19-bonuses-and-permissions.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V20 | E | [Approve the exact page and record Ready](Group-E-Launch-and-Dashboards/V20-ready.md) | Verified | V20 follow-up · acceptance checks passed |
| V21 | E | [Launch from submission and handle replacement or refund](Group-E-Launch-and-Dashboards/V21-launch.md) | Verified | V21 follow-up and V26 recheck |
| V22 | E | [Enforce sale routing, withdrawal and surviving rights](Group-E-Launch-and-Dashboards/V22-withdrawal.md) | Verified | December 16 grouped checks · FINAL-REPORT.md |
| V23 | E | [Publish a purchase-ready page for a working product](Group-E-Launch-and-Dashboards/V23-public.md) | Verified | V23 closeout · [report](FINAL-REPORT.md) |
| V24 | E | [Connect real dashboards, privacy and operations](Group-E-Launch-and-Dashboards/V24-dashboards.md) | Verified | V24 closeout · [report](FINAL-REPORT.md) |
| V25 | F | [Provide one isolated local walkthrough](Group-F-Testing-and-Readiness/V25-local-workspace.md) | Verified | V25 closeout · [report](FINAL-REPORT.md) |
| V26 | F | [Prove coverage and hand over the local build](Group-F-Testing-and-Readiness/V26-final-audit.md) | Verified | V26 recheck · 2026-12-17 · [report](FINAL-REPORT.md) · [tests](V26-LOCAL-CHECKS.txt) |

## Handoffs

Append one dated entry per checkpoint. Use a relative evidence path or an in-file heading. Keep evidence free of private data and live identifiers.

```text
Vxx — UTC date and tested revision or working tree
Implemented behavior and role
Changed files, migrations, application routes and changed settings
Commands and observed results, including failed or skipped checks
Verified checklist tasks, v10 clauses and visual evidence
Deferred integration checks with next owner
Open blockers and precise next action
```

At V26, publish the local findings in `FINAL-REPORT.md` in this folder. Keep the outstanding external requirements in their own register.

### V00

2026-12-16 UTC · working tree. Clean e3388819a865, 269 test files and about 4,010 static test declarations. Baseline verifier passed. Legacy campaigns use 27 statuses, Better Auth role and fresh Admin guards, reservation setup and close capture, pg-boss launch, threshold, reminder and day-14 jobs. Migration 0126 sets 35/8. No dedicated subscription schema found. New 0127_pilot_rules, domain.ts and backend/src/pilot/kernel.ts separate identities, lifecycle, deadlines and immutable events. tools/pilot-test.mjs provisions a disposable local database via helpers.ts. Run node --import tsx tools/pilot-test.mjs 0 (domain-kernel plus pilot tests). Two initial fixture errors corrected for required authors. 19/19 passed including clean and twice-upgraded 0126, signed, captured and in-flight rows unchanged, draft imported, ambiguous listing flagged, two campaigns sharing one product, other seller denial, version and replay. npx tsc --noEmit -p backend/tsconfig.json passed. No gateway changes. V01 handles retired routes. V02 must recover unclaimed drafts. V21 tests launch timing.

### V01

2026-12-16 UTC · working tree. Added founder-only /api/founder/pilot/resolve/:id, redirect.ts and route loaders, legacy filters in reservations/context and reminder, live/thresholds, launch/auto-launch, launch and close/close-batch. Pilot campaigns have no legacy campaign FK target. node --import tsx tools/pilot-test.mjs 1 passed 28/28 including backer-preorder and journey.test. Backend and frontend tsc passed. Tested owner, other and guest, isolated mixed threshold sweep. S08 and 8.2/9.4 pending migrated links, non-US support, V08 pricing, browser and route integration.

2026-12-16 UTC · V26 follow-up on V01. Added account-bound saved draft resolution in pilot/routes, routes.tsx and redirect.ts. token-middleware.ts denies legacy access through a previously verified cookie. kernel.test.ts now provisions its own isolated database. The first fixture tried changing a frozen version twice and the database refused. Corrected to separate campaigns. Held one send in the test transport to reliably exercise concurrent requests and verified one refusal. 177/178 in the focused draft and invitation run. The remaining legacy page list expects retired steps. Journey 30 checks a separate synthetic GB order at the agreed $15 price. See LOCAL-TESTS.txt for commands. Earlier database billing allowed US only, so this exercises the compatibility behavior with a seeded purchase. Journey 31 later verified expiry and reissue at the original address via pilot/invite.ts and pilot/routes.ts. Concurrent duplicates issued once and another resend invalidated the previous link. The form refused a new recipient, wrong role and claimed draft. Admin sent a replacement for example 1a6a to the local inbox and a read verified the fresh unclaimed state. A complete legacy URL and job inventory test remains open.

### V02

2026-12-16 UTC · working tree. 0128_pilot_invites, pilot/invite, pages, routes, app, FlowPage, HelpDrawer, Pilot.tsx and pilot.css. Admin creation, draft/:token/pilot and /pilot/founder/:id through Better Auth, single-use verification and owner-bound claim. node --import tsx tools/pilot-test.mjs 2 initially returned 503 until the isolated harness seeded the required reauthentication setting. Rerun passed 58/58 including founder-invitation, unsafe URL refusals, duplicate profiles, later domain confirmation, stale write denial and replay. Both tsc checks clean. S01 awaits visual evidence. Model FlowPage, EmailStep and ConfirmAnswer. Outstanding hand-drawn greeting, transcript input, full navigation, recovery and browser proof.

### V03

2026-12-16 UTC · working tree. 0129_pilot_reviews, pilot/reviews.ts, routes, pages and invitation, workspace/evidence and service, token middleware. Named reviewer sees encrypted temporary details only during access. Closure wipes secrets. Local calendar rejects unavailable times. node --import tsx tools/pilot-test.mjs 3 initially failed one inherited Cal.com pending-booking assertion. Fixed provider-origin distinction and 37/37 passed, including both methods, expiry, cancellation, cross-Admin denial and purge. Backend type check passed before the legacy fix. S02 pending reschedule, UI comparison with InterviewStep, and export checks.

### V04

2026-12-16 UTC · working tree. 0130_pilot_snapshots, pilot/policies.ts and revision10.ts. Synthetic /api/pilot/terms and download compared byte-for-byte with reference. Proposal, correction, minimum acceptance, stronger text, no-policy affirmation and SQL immutability exercised. node --import tsx tools/pilot-test.mjs 4 passed 19/19, backend tsc passed. OPERATIONS.md covers publication hold, amendments, collection and California. Existing policy gate unchanged. S03/S04 and owned clauses await full amendment UI, three successful arrangements, downstream historical reads and visual proof.

2026-12-16 UTC · V26 follow-up on V04. Added confirmed Terms text, explicit acceptance evidence, review before application decision, consent reset on edits and a buyer-only saved copy at /api/buyer/pilot/:id/terms. Verified missing and invalid data in all arrangements, same-link text retention, repeated acceptance, signed B2, checkout, receipt and scope after recovery. 170/170 across ten files including policy versions and the pilot routes and UI. S03 verified. Post-approval changes and the complete amendment review remain open.

### V05

2026-12-16 UTC · working tree. Pilot setup/pages/routes and Pilot.tsx use FlowPage, choice cards and motionLive. node --import tsx tools/pilot-test.mjs 5 passed 12/12 including flow.test and the saved estimate, blank allowance and injected code refusals, limited to unlimited and back, Admin projection, and snapshot. Both tsc checks passed. S07 still needs phone and keyboard evidence. V18 owns individual activation.

### V06

2026-12-16 UTC · working tree. 0131_pilot_accounts, pilot/seller.ts and setup, Stripe gateway createConnectedAccount extension. node --import tsx tools/pilot-test.mjs 6 passed 35/35. Pending to enabled with one account, concurrent retry conflict, wrong user, missing losses and mismatched controller denied. Fixed union narrowing, backend tsc passed. Hosted account links and OAuth exchange adapter are dormant. P01 and Terms still need event refresh, complete callback wiring and UI verification. No real provider call. Tax procedure in OPERATIONS.md.

### V07

2026-12-16 UTC · working tree. pilot/application, routes and pages. Separate admin decision, corrections, owner resubmission, version-bound tested evidence and decline. First node --import tsx tools/pilot-test.mjs 7 found a missing legacy affiliate link. Restored in campaign/review-notifications, preserving the dashboard action. Rerun 12/12 including founder-admin-e2e and early profile denial, 1 correction then approval, stale claim refusal. Backend tsc passed. S05/9.3 pending additional decline and browser cases. V08 adds the actual profile.

### V08

2026-12-16 UTC · working tree. pilot/offers, pages, reviews, application, routes and Pilot.tsx. Profile and preset, zero-match state, split, one-time and monthly editing, versioned preview and separate interview booking. node --import tsx tools/pilot-test.mjs 8 passed 15/15 including plans-editor, 17.99/18, 19.99/20, duplicate entry, introductory and annual denial, stale and locked writes. Backend and frontend tsc passed. V16 must complete retesting on changes, V18 real candidates, V20 remainder of S06. Media upload/crop and visual comparison still open. V06 wrong-owner test was against the local connection action, not a live callback.

### V09

2026-12-16 UTC · working tree. 0132_pilot_attribution, pilot/referrals, routes, kernel. node --import tsx tools/pilot-test.mjs 9 initially caught the product owner mismatch after invitation claim. Fixed through pilot_claims. Rerun 23/23 including attribution, two-campaign match, deduplication, code priority, last click, self, 30-day and cutoff checks. Backend type check passed. P08 pending buyer controls and placement integration V10/V18/V21.

### V10

2026-12-16 UTC · working tree. 0133_pilot_orders, pilot/checkout, StripeGateway, shared and runtime disposition, live-mode guard and tests. Synthetic checkout behind cookie with server-owned quotes, tax, payments and monthly consent. Real adapter is disabled for live calls even if legacy verification exists. First run found absent sample evidence references and Node/jsdom AbortSignal incompatibility. Fixed references and bridged test cancellation. node --import tsx tools/pilot-test.mjs 10 backend/src/tests/live-mode.test.ts rerun 57/57, both tsc checks passed. Covered A2 examples and residual, altered input, stale submit, decline and concurrent retry. Pending stock, renewals, real event mapping and browser journey. No live charge.

### V11

2026-12-16 UTC · working tree. 0134_pilot_delivery, pilot/delivery, checkout, routes, Pilot.tsx. First payment locks one plan invitation, releases on decline, retains on unknown and consumes on payment. node --import tsx tools/pilot-test.mjs 11 passed 38/38 including a simulated unknown result, failed activation, single manual case and saved feedback. Backend type check passed. S17/P10 still require final-code race, verified email handoff, revoked community and cross-device tests.

### V12

2026-12-16 UTC · working tree. 24/24 recovery, pilot and cancellation tests passed. Both type checks clean. Known and unknown responses match, single-use expiry and wrong token denied. Jan 31 payment renewed Feb 28 and Mar 31 at zero extra fee. Receipt stop blocked April. Mail intake and refund allocation follow in V13–15. Annual reminders, multi-order and archive UI still need evidence.

### V13

2026-12-16 UTC · working tree. 52/52 focused tests passed. Earlier mailbox time survived handoff. Late billing report remained reviewable, private notes stayed restricted, automatic refund ran once at the business-day boundary. Fixed a cancellation boundary that could revoke a prior period. The local calendar covers New York federal holidays through 2028. More office calendars, stronger remedy and posting exercises remain.

### V14

2026-12-16 UTC · working tree. 42/42 tests and backend type check passed. Concurrent workers sent one cent once, verification failure and transfer retry retained the obligation, bank and credit dates differed. Second sale held across days 14 and 28, released on 30. Creator enrollment and appeal exercise still depend on V18.

### V15

2026-12-16 UTC · working tree. 41/41 passed after aligning legacy refund email punctuation with the existing no-em-dash outbound rule and checking the original receipt separately. Type check passed. All four A4.3 calculations, cumulative cap, irreversible transfer timing, outside sale and contested invoice exercised. Provider dispute reversal and fault recovery remain operational, missing full interface and proof.

### V16

2026-12-16 UTC · working tree. 56/56 including live gate and backend type check passed. Ran both plans through checkout under rolled-back savepoints. Missing support blocked clearance, rerun passed, price mutation and non-synthetic use invalidated approval. No payments or stock survived. Real Stripe and external product access remain excluded.

### V17

2026-12-16 UTC · working tree. 47/47 passed after supplying missing application approval in old listing fixtures. Backend types passed. Simulated all 32 savings combinations, missing signature, changed tax, interrupted attempt, repeat payment and identical access-controlled copies. Confirmed listing alone cannot open checkout. Future dates append in V20–22. Actual signatures and real payment excluded.

### V18

2026-12-16 UTC · working tree. 27/27 tests, both type checks passed. Non-assignee reads denied including document download, no checkbox at acceptance, second attempt denied, details blocked until mutual, broken trial replaced, Jan 31 through Feb 28 and private grant redacted. Uses isolated Ready fixture pending V20. Manual activation and decline rehearsal outstanding.

### V19

2026-12-16 UTC · working tree. 34/34 including founder bonus suite, backend types passed. Future-only grant, forbidden decrease, permitted raise, original cutoff and B4 refusal, approval and withdrawal tested. Signed identity permission did not affect earned rates. Additional recipients and controlled-use removal still need rehearsal.

### V20

2026-12-16 UTC · working tree. 57/57 and backend types passed. Removed the Ready fixture. Submitted FAQs after listing, rejected an injected price and stale staff approval, corrected a returned section, approved once before assignment and skipped welcome without changing dates. Additional exact deadline paths follow in V21.

### V21

2026-12-16 UTC · working tree. 44/44 and backend type check passed. Actual approved post submission replaced forced launch. Checked inclusive deadline ±1 ms, extension approval, two-post removal, sole removal with one restart, original clock, missed Ready, posting and replacement refunds. Remaining concurrent URL and protection checks follow.

### V22

2026-12-16 UTC · working tree. 81/81 and backend type check passed. Confirmed report independent from exit, exact acknowledgment required, disconnection blocks sales but retains receipt, withdrawal preserves qualifying prior clicks and exclusivity. Full mailbox, no-fault and shutdown drills remain.

### V23

2026-12-16 UTC · working tree. 41/41 passed including original public campaign tests. Fixed the lookup delaying legacy cover and checkout navigation by resolving only on missing campaigns. Stale paused checkout rejected, Tested evidence present and no trial secret or retired strip in response. Split layout uses the public reference proportions. Visual comparison still due.

### V24

2026-12-16 UTC · working tree. 32/32 and both type checks passed. Guarded CSV before and after launch, second founder denial, two buyers including skipped feedback, cross-role totals, privacy, failed notice retry and court-action exception. Uses FounderHome performance component. Full visual, payout history, deletion and secondary-device exercises remain.

### V25

2026-12-16 UTC · working tree. 29/29 focused tests passed. Started and restarted start-pilot.cmd at http://127.0.0.1:4310/lab, health ok. Created live example through real role handlers with local identities and captured mail. Browser found a 403 caused by form referrer policy, fixed and verified sign-in after restart. Manual fixture database is separate from disposable tests. Worker clock, end-to-end order, restart and visual checks continue in V26.

### V26

2026-12-16 UTC · working tree. Local simulation only on base e3388819a865. Root type check and demo-disabled production build passed. First full regression reported 207 failures, 5025 passes, 53 skipped and three unhandled requests. Fixed legacy claim and approved checkout fixtures, audited array routes, required fresh sessions on seven channel writes, restored light-only invitation rendering and fixed backer test cleanup. Ran 92/92 on system, channel and pilot paths. Browser checkout, real loopback requests and isolated Playwright comparisons captured. The detailed payment rehearsal passed all eleven checks including all four refund examples, two pending outcomes, prelaunch deadlines, annual notice and a second campaign. Added payment findings, mailbox correction, restricted case drills and optional preference replay. 35/35 final focused tests passed. See FINAL-REPORT.md for residual defects, suite results and evidence. Release and local-complete remain blocked.

The second full run ended with 5097 passes, 148 failures and 48 skips. Two pilot notice results failed while those files were changing. A focused rerun on the updated code passed 130/130. Remaining regression issues and unfinished product requirements are listed in [FINAL-REPORT.md](FINAL-REPORT.md). The structural package check passed. The strict completion audit failed at 2/27, 19/39 and 40/135. V26 remains blocked.

2026-12-16 UTC · V26 follow-up. The rollback rehearsal compiled e3388819a865, restored two generations of synthetic payment records, served health read-only and replayed the current version without another event. See tools/pilot-restore.mjs. Reviewed Admin and Founder policy screens at 1600 and 375. Moved the long minimum protection wording below the product terms and verified the Edit policies control and acceptance reset. Added policy and plan-check fixtures. Final npm run typecheck, npm run build with pitch demo disabled and 171/171 selected tests passed. After restart the stored $20 transaction still reconciled. LOCAL-TESTS.txt records the expanded command. The remaining full-suite failures and missing phase checks block local completion. Audit totals are 2/27, 20/39 and 41/135. See FINAL-REPORT.md.

### V01 follow-up · 2026-12-16

Backend pilot/routes and journey.test, launch/launch and auto-launch, live/thresholds, creator-payment/readiness, close/close-batch and retry. Frontend routes, pilot/redirect and redirect.test. No migration. The first run exposed skipped nested routes under role guards. Recursive registration fixed this. `node --import tsx tools/pilot-test.mjs 1 frontend/src/pilot backend/src/tests/launch.test.ts backend/src/tests/backer-cancellation.test.ts backend/src/tests/system-contract.test.ts --maxWorkers=3 --minWorkers=1` passed 115/115. `npm run typecheck` passed. Verified bookmark resolution through the actual route tree, owner and unrelated sessions through HTTP, guarded fee, reservation and payment writes, mixed legacy sweeps and direct jobs, supported historical buyer remedies and restricted plan choices. S08 and 9.4 closed. 8.2 retained. Browser navigation with an older signed-in link remains a V23/V26 integration check.

### V02 follow-up · 2026-12-16

Backend pilot/invite, pages, routes and journey.test. Frontend pilot/Pilot, Pilot.test and pilot.css, components/anim, Founder Flow ScribbleInvitation, ConfirmAnswer, ReachStep, EmailStep, CodeStep, DraftPasswordStep and PositioningStep. tools/pilot-seed and pilot-visual. No migration. `node --import tsx tools/pilot-test.mjs 2 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 98/98 including empty estimate after reissue, deduplicated alternate domains, failed-edit retention, stale confirmation, repeat save, return from Solution, separate ten-minute browser-bound verification and password checks, single claim and denials. `npm run typecheck` passed. S01 remains verified. 9.2 and 10.1 have later owners. The real invitation uses no test shortcut. Edit actions retain in-progress positioning within the mounted journey. Browser dictation depends on device support and was not tested against a live microphone.

Visual checks used `node --import tsx tools/pilot-visual.mjs` on loopback with fictional API responses. [36 paired Chrome captures](../../output/playwright/compare.html) cover nine steps at 1,600 and 375 with both motion preferences. The left reference shows old language and the original development code hint. The right uses the real pilot UI. Reduced motion immediately shows the invitation. Adjusted website heading and editable URL and kept the disclosure clear of orbiting phones. Longer reading time applies only to the pilot. Keyboard and failure coverage in Pilot.test and the service journey. Existing answer cards and the positioning recorder are reused. No owner walkthrough or live activation assumed.

### V03 follow-up · 2026-12-16

Backend pilot/reviews, routes, worker, journey.test, frontend Founder Flow InterviewStep, pilot/Pilot, Pilot.test, pilot.css, tools/pilot-seed and pilot-visual. No migration. The 0129 booking constraints and campaign lock serialize bookings. `node --import tsx tools/pilot-test.mjs 3 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 78/78 and `npm run typecheck` passed. Tested both choices, retaining unsent private inputs, replay of booking and rescheduling, rollback on unavailable slot, cancellation, expired access at the millisecond boundary, one reminder, purge, role denials, redaction, domain check before success and no demo interview credit. Chrome selected Zoom, tabbed from date to time, and Home selected the first local time and enabled confirmation. [Paired captures](../../output/playwright/compare.html) at 1,600 and 375 in both motion settings. Reused InterviewWheel and meeting icons. Local meeting opens an authenticated simulation only. No real conference, provider callback or external signoff. S02 closed. See V04 for the full 9.2 record.

### V04 follow-up · 2026-12-16

Backend pilot/amendments, policies, routes, listing, partners, delivery, checkout, report, worker, journey.test. Frontend pilot/Pilot, pilot.css and Founder Flow EmailStep. Updated Operations, tools/pilot-visual and [paired browser review](../../output/playwright/compare.html). No migration. `node --import tsx tools/pilot-test.mjs 4 frontend/src/pilot backend/src/tests/live-mode.test.ts --maxWorkers=3 --minWorkers=1` passed 96/96, including 35 journey checks. `npm run typecheck` and `npm run build` passed. A mismatched quote hash initially refused signatures when the full text was embedded. Fixed by comparing signed fields including the B1 Terms digest while archiving the full text separately with each signature.

Journeys 4, 10, 15–17 verified S04 and the combined 9.2 flow. Journey 34 exercised an isolated older founder version, whitespace correction, purpose-specific consent, refusal, previous agreement continuity, effective time at thirty days, download and access denial. Journey 35 exercised signup and annual notice intake, retry, missing-phone hold and June 30 rollover. 8.4 and 27.1 local checks closed. Retain the production hold. Outstanding for 2.1, 8.3, 20.1, 27.4 and 27.5 are all-role acceptance history including Creator notices, stronger remedy enforcement, permissions at every collection point, priority in commercial variations, notice delivery failures and distinguishing arbitrary typo corrections. The publication gate was not bypassed.

### V05 follow-up · 2026-12-16

Backend pilot/setup, routes, journey.test and frontend pilot/Pilot, Pilot.test and pilot.css. No migration. `node --import tsx tools/pilot-test.mjs 5 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 54/54. `npm run typecheck` passed. Tested blank entries, arbitrary units, missing promise, extra inventory, saved reload, switching and server-confirmed actor, start, duration and 48-hour obligation. A pre-agreement change after application approval reopens review. [Comparisons](../../output/playwright/compare.html) show allowance and three guides at both widths. On Chrome, Tab and Space chose unlimited. Returning to edit restored the 500-credit text, with fresh confirmation required. Reduced motion showed all methods immediately. S07 closed. No real code was issued.

### V06 follow-up · 2026-12-16

Backend pilot/seller, routes, setup, checkout, worker, application, listing, ready, journey.test, payments/webhook-handlers, app and index. Frontend pilot/Pilot, tools/pilot-local, pilot-visual and Operations. No migration. `node --import tsx tools/pilot-test.mjs 6 frontend/src/pilot backend/src/tests/live-mode.test.ts backend/src/tests/system-contract.test.ts --maxWorkers=3 --minWorkers=1` passed 132/132 including 36 journey checks. Typecheck passed before the final account query and is repeated in V07. Both account paths use the guarded gateway. Implementation references include [hosted onboarding](https://docs.stripe.com/connect/hosted-onboarding), [OAuth](https://docs.stripe.com/connect/oauth-standard-accounts), [controller properties](https://docs.stripe.com/connect/migrate-to-controller-properties) and [events](https://docs.stripe.com/connect/webhooks). No network credentials or actual provider test. Journey 36 used an in-memory gateway with fake callbacks. Replays, mismatched IDs, changed capabilities and deauthorization failed closed. Journey 15 additionally exercised four blocked local outcomes after launch and prevented final submission with stale payout evidence. [Connect comparisons](../../output/playwright/compare.html) at both widths and motion settings. Real hosted and tax checks remain release work.

### V07 follow-up · 2026-12-16

Work continues on local branch codex/us-pilot-v10 at e3388819a865. Uncommitted changes preserved. Backend pilot/reviews, application, checkout, setup, journey.test. Frontend pilot/Pilot and Founder Flow PositioningStep, tools/pilot-seed and pilot-visual. No migration. `node --import tsx tools/pilot-test.mjs 7 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 53/53 after restoring the saved commitment beside the Admin waiting reason. Typecheck passed and is repeated after the final UI adjustment. Tested early review, blocked demo, retest, direct profile denial, correction and decline on separate database branches. The one main feature with approved evidence can receive the public label. Different versions, claims, addresses and incomplete checks cannot. No proof is inferred for other features. [Positioning correction](../../output/playwright/compare.html) uses the existing dictation component, saved text, reason and Resubmit at both widths with both motion preferences. No access links in public proof.

### V08 follow-up · 2026-12-16

Backend pilot/invite, pages, offers, routes, journey.test, frontend pilot/Pilot, Pilot.test, pilot.css, founder-flow/PlansBilledMenu and tools/pilot-visual. No migration. `node --import tsx tools/pilot-test.mjs 8 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 56/56. Duplicate supplied profile handles produced one candidate, separate from estimated headcount and later choices. Missing profiles produce zero. A stale edit, extra charges, underpriced regular and first periods failed. Reopening an unsigned offer kept its plans and invalidated prior tests. A replacement passed fresh checks and attempts after signing were denied. The two-choice Radix menu and inline price feedback passed keyboard-capable component tests. [Plan and preview comparisons](../../output/playwright/compare.html). Open visual work includes parity with the original plan tabs, portrait upload and crop, media editing and complete navigation across optional discounts. Signed prices remain locked. Material changes after signature need the separate replacement agreement workflow.

### V09 follow-up · 2026-12-16

Migration 0140_pilot_matching, journal, backend pilot/referrals, routes, launch, report and journey.test. Updated tools/pilot-seed, pilot-visual and Operations. `node --import tsx tools/pilot-test.mjs 9 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 63/63. Typecheck passed. Journey 9 covered duplicate import, private add and correction, access denial, submitted counts independent of stored membership, payment precedence, one winner under simultaneous first-payment claims and code fallback across product-specific protected keys. Journey 14 denied an alternate destination and required written permission for paid acquisition. [Addition and correction captures](../../output/playwright/compare.html) at both widths with reduced and standard motion. P08 and A3.2 retained. A3.1 and 17.3 need broader controlled-order investigation, linkage to payment review and testing of abuse corrections with unrelated orders. No actual provider evidence.

### V10 follow-up · 2026-12-16

Backend pilot/checkout, delivery, report, matrix and journey.test. No migration. `node --import tsx tools/pilot-test.mjs 10 frontend/src/pilot backend/src/tests/live-mode.test.ts --maxWorkers=3 --minWorkers=1` passed 95/95. Typecheck passed. Orders now freeze seller, campaign account, collector and authority time. A changed collector or stale evidence blocks capture. The simulated uncertain response uses the same successful payment and receipt routine, including accrual. V16 tested decline, retry, repeated settlement and late failure after success. Local founder and Proovd collection recorded one tax amount separately from fees. 11.3 and 13.3 still require end-to-end provider event and compatible settlement-route checks including partial tax reversals and account changes. No live charge or provider test. Checkout copy uses existing fields, with the final browser run pending.

### V11 follow-up · 2026-12-16

Backend pilot/cases, delivery, ready, worker, journey.test and tools/pilot-visual. No migration. `node --import tsx tools/pilot-test.mjs 11 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 76/76, typecheck and build passed. Journey 37 raced actual HTTP payments for one code. Duplicate imports with a changed redemption URL gave one encrypted row. One success, one conflict, replay without recharge, no cross-account receipt, full refund revoked the code. Journey 16 verified the failed delivery opened one active remedy with an automatic deadline. Purchase-link verification was required before founder manual activation. Duplicate confirmation refused and the remedy closed. [Private inventory comparison](../../output/playwright/compare.html). Pending for 14.1 are complete after-closure notification, security and renewal continuity checks and overdue automatic delivery failure recovery.

### V12 follow-up · 2026-12-16

Backend pilot/rates, billing, cases, checkout, delivery, routes, journey.test, Operations and tools/pilot-visual. No migration. `node --import tsx tools/pilot-test.mjs 12 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 61/61. Typecheck passed. `node tools/pilot-rehearsal.mjs` passed all 11 flows after V11 including annual reminder and archived access. Journey 17 extended that evidence to order-scoped statement links even after delayed confirmation. A proposed increase preserved $20 on the nonresponding order, and $21 applied on the separate consenting order with no additional fee. Tested duplicates, cross-order attempts and permission checks. [Price decision](../../output/playwright/compare.html) uses existing step controls. 5.3 remains open for regional notice exceptions and external delivery. No live billing.

### V13 follow-up · 2026-12-16

Backend pilot/cases, report, routes and journey.test. No migration. `node --import tsx tools/pilot-test.mjs 13 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 88/88 after correcting a calendar reference. Typecheck passed. Journey 18 covered calendar snapshots, seller-specific time zone and extra holiday, seven-day boundary from later delivery, unrelated Admin denial, buyer/private-note isolation, assignment, secure-link log, immediate remedy, unapproved timeout, full refund once and successful repair. Admin can inspect the sold policy and evidence and shorten a deadline. Stronger remedies require an authorized review of the agreed text. Still open are full escalation and suspension scenarios, verification of notices on failed refunds and an Admin-specific browser review.

### V14 follow-up · 2026-12-16

Backend pilot/commissions, partners, routes, journey.test and tools/pilot-seed. No migration. `node --import tsx tools/pilot-test.mjs 14 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 78/78. Journeys 13, 19 and 38 checked age and identity, missing tax or destination, secure local payout references linked to the B3 copy, one-cent clearance, retries, receipt versus bank, sale-specific holds and an independent second credit review. Rejected personal email in proof and second decision from original reviewer. Original payment date preserved. Outstanding P12, 18.1, 18.4 and A4.2 include alternate route, withholding and undeliverable balance exercises and complete hosted account handling. Real provider verification remains external.

### V15 follow-up · 2026-12-16

Updated settlement, report, checkout, matrix and journey tests in backend/src/pilot. No new migration. `node --import tsx tools/pilot-test.mjs 15 frontend/src/pilot backend/src/tests/live-mode.test.ts --maxWorkers=3 --minWorkers=1` passed 109. `npm run typecheck` passed before the added bonus assertion. A partial dispute preserved the original deadline. Duplicate payment evidence and retest with a continuing fault failed. After recovery a real plan simulation rolled back its records. A full refund on a $1.44 fee collected at 44 cents returned 44 cents and cleared $1 debt. $20 verified outside sale plus five points earned $11 even at zero recovery. Open items include combined loss and fault allocation, processor fee reversal and proof across mixed recoveries.

### V16 follow-up · 2026-12-16

The preceding 109 checks include 35 live-mode checks plus plan failure, stale approval, retry, renewal, refund and matrix isolation scenarios. The same matrix now runs before reopening a simulated collection fault. No promotion of local test evidence, UI change or migration.

### V17 follow-up · 2026-12-16

Updated backend/src/pilot/listing.ts, routes.ts and journey.test.ts, plus tools/pilot-visual.*. `node --import tsx tools/pilot-test.mjs 17 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 78 checks. Fixed the initial typecheck error by using the founder contact and observed limits. Verified failed tax blocks signing, two matching downloads, original attempt after interruption, unauthorized access refused and a separate UTC dates download with original cutoff and founder-approved extension. Migration 0130 already prevents signed-record updates and deletion. See quote comparisons in output/playwright/compare.html. Check full closure and replacement history and the B3 cross-check before closing B1 and P03. Phone quote requires scrolling.

### V18 follow-up · 2026-12-16

Changed partners, delivery, listing, routes, journey tests and migration 0141 with journal. `node --import tsx tools/pilot-test.mjs 18 frontend/src/pilot backend/src/tests/listing-checkout.test.ts --maxWorkers=3 --minWorkers=1` passed 82. `npm run typecheck` passed. Checked all three methods, consent denied then granted, code and invitation cannot enter both purchase stock and individual trial allocations, Jan 31 activation ending Feb 28, declined and accepted but non-posting creators, eligibility refused and restricted records. UTC addendum omits secrets. See partner desktop and phone comparisons in output/playwright/compare.html. Check overdue escalation, location changes, business context and unsuitable separate arrangements. Earlier trial keys before 0141 cannot be reconstructed from old one-way digests.

### V19 follow-up · 2026-12-16

Updated rights.ts and journey.test.ts. `node --import tsx tools/pilot-test.mjs 19 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 63. Founder cannot grant Creator identity. Shared private excerpts require distinct matching records, reciprocal reviews and an affected-party finding. Withdrawing one stopped the other use while seven bonus points remained. No migration. Remaining checks include confidentiality exceptions in operation, de-identification review, B4 controlled removal evidence and additional visual comparisons.

### V20 follow-up · 2026-12-16

Updated backend/src/pilot/{checkout,ready,routes,journey.test}.ts. No migration or layout change. `node --import tsx tools/pilot-test.mjs 20 frontend/src/pilot --maxWorkers=3 --minWorkers=1` initially exposed a missing-record rendering failure. Guarded both the agreement links and draft preview. Rerun passed 86. Removed ten prerequisites individually and substituted an unrelated receipt ID. All refused approval. Restoring the original facts allowed one successful Ready and no duplicate. The signed amount, seller capabilities, frozen page and exact receipt are re-read in the transaction. Earlier May fixtures cover independently anchored deadlines and no matches.

### V21 follow-up · 2026-12-16

Updated launch.ts, routes.ts and journey.test.ts without a migration. `node --import tsx tools/pilot-test.mjs 21 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 72. Concurrent submissions returned one success and one conflict. Style changes preserve approval. A material change required another permission and same URL. An unapproved repost failed. The original launch and first submission survived. Open disclosure-format, rights duration, exceptional event and visual checks.

### V22 follow-up · 2026-12-16

Updated exit, seller and journey tests. `node --import tsx tools/pilot-test.mjs 22 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 109 and `npm run typecheck` passed. No migration. No-fault termination preserved prior referrals and took effect exactly at 14 days. Separate shutdown, legal and valid breach termination stopped exclusivity. Missing replacement routing blocked disconnect. Planned and unexpected disconnect collect order and fee totals, notify support and preserve obligations. Check complete account closure, cancellation handoff, review clocks and controlled replacement checkout.

### V23 follow-up · 2026-12-16

Changed checkout.ts, campaign/comments.ts and journey.test.ts. `node --import tsx tools/pilot-test.mjs 23 frontend/src/pilot backend/src/tests/comments.test.ts --maxWorkers=3 --minWorkers=1` passed 69 in six files including the direct comment refusal in journey 1. An unverified version lost the Tested label. An invalid late code failed while a qualifying one opened checkout. Cutoff and sold-out states preserved recovery. No migration. Exact visual matching, preview and both historical public render paths remain under review.

### V24 follow-up · 2026-12-16

Updated routes, report, and journey tests. `node --import tsx tools/pilot-test.mjs 24 frontend/src/pilot --maxWorkers=3 --minWorkers=1` passed 59. `npm run typecheck` passed. CSV and JSON agreed on the same two buyers through a simulated replacement, fresh launch, extension and actual public end. A different founder and an unassigned reviewer could not obtain the CSV and signed agreement respectively. The second reviewer could handle only appeals. Refused counter-notices until removal and declaration evidence. Check restoration without exception, secure settings, privacy handling, anonymization and dashboard parity. No migration.

### V25 follow-up · 2026-12-16

Updated tools/pilot-local.mjs, tools/pilot-rehearsal.mjs, FINAL-MANUAL-TEST.md and matrix.ts. `npm run build` passed with chunk warnings. First local collection rehearsal exposed a unique placement collision when retesting the second plan. Changed savepoint scope per plan. Restarted with the same dedicated database. `node tools/pilot-rehearsal.mjs` passed twelve scenarios including four roles, repeated adjustments, invoices, deadlines and renewals. `node --import tsx tools/pilot-test.mjs 25 frontend/src/pilot backend/src/tests/live-mode.test.ts backend/src/tests/refunds.test.ts --maxWorkers=3 --minWorkers=1` passed 112 including the added multi-plan regression. Owner boxes untouched. Cross-phase manual checks and operational exceptions remain.

### V17 recheck in V26 · 2026-12-16

Updated backend/src/pilot/{listing,kernel,launch}.ts and tools/pilot-rehearsal.mjs. V18 focused rerun in LOCAL-TESTS.txt passed 91/91 including listing and launch. `node tools/pilot-rehearsal.mjs replacement` passed all three scenarios. A multiline SQL quoting error was corrected before the successful restart. Checked the original signed copy and UTC addendum through sole removal, exactly timely replacement, extension notice and approval, end, closure and separate missed replacement with one full return. B1, B2 and P03 have local evidence. No migration.

### V18 recheck in V26 · 2026-12-16

Updated backend/src/pilot/{kernel,partners,journey.test}.ts. `node --import tsx tools/pilot-test.mjs 18 backend/src/tests/listing-checkout.test.ts backend/src/tests/launch.test.ts --maxWorkers=3 --minWorkers=1` passed 91/91. Journey 13 rejected outdated and overdue offers on both sides before a worker ran. The exact deadline remained valid. The replacement rehearsal checked missing access at minus one millisecond, at 48 hours and on retry, two distinct notifications, verified late activation and no change to launch. Operations E1 checked location and mandatory work escalation. No migration.

### V21 recheck in V26 · 2026-12-16

Updated application.ts, launch.ts and journey.test.ts under backend/src/pilot. `node --import tsx tools/pilot-test.mjs 21 backend/src/tests/creator-partnership.test.ts --maxWorkers=3 --minWorkers=1` passed 66/66. Latest typecheck passed. Application records now preserve reviewer and asset fingerprints. Checked the approved version, placement author, separate permission, archived original cutoff and evidence, same-instant restart and second removal without reset. Operations checked four disclosure formats. Replacement and deadline exercises covered both outcomes. No migration. Broader screen parity and optional rights under 21.3 remain in V19 and V26.

### V26 follow-up · 2026-12-16

Uncommitted local branch codex/us-pilot-v10 based on e3388819a865. No change to main, commit, push, real Stripe, external message or production deployment. See [readiness report](FINAL-REPORT.md), [sanitized results and exact test selections](LOCAL-TESTS.txt), [operations](OPERATIONS.md), [walkthrough](FINAL-MANUAL-TEST.md) and [visual evidence](../../output/playwright/compare.html). Updated backend/src/pilot, frontend/src/routes.tsx, tools/pilot-{baseline,local,rehearsal,seed} and both ledgers. No migrations beyond 0141.

`node --import tsx tools/pilot-test.mjs full` ran root npm test. 5,118 passed, 147 failed, 48 skipped. `npm run typecheck` and pitch-disabled `npm run build` passed. Focused 276/276 passed. The creator earnings loading fix resolved one of 104 QA failures. Admin affiliates passed on rerun. Stopped the slow pre-change comparison after the first file per owner direction. `node --import tsx tools/pilot-restore.mjs` passed four assertions. The base, operations and replacement modes of `node tools/pilot-rehearsal.mjs` passed 13, 7 and 3 groups. Rechecked archived purchases and a queued worker after restart. Latest `node --import tsx tools/pilot-test.mjs 17 --maxWorkers=3 --minWorkers=1` passed 68 including explicit commercial override refusals under 27.4. Backend typecheck passed. The loopback workspace, local inbox, health and Terms returned HTTP 200.

`node docs/us-pilot-v10/verify.mjs` passed. The strict `--local-complete` audit remains blocked at 12/27 checkpoints, 39/39 tasks and 104/135 Terms. Keep all remaining checks open. See the report for specific gaps, regression scope and decisions requiring actual publication or provider evidence.

### V04 implementation batch · 2026-12-16

Added local privacy-at-collection text for indirect collection, roles, retention, transfers, recovery and separate tracking choice. Removed automatic click registration. Explicit consent is required by the tracking API. The production policy catalog remains closed. Grouped verification follows implementation at the owner’s request.

### V08 implementation batch · 2026-12-16

Extended ProfilePictureStep choices and the existing dashboard PictureCrop controls to the pilot. Founder uploads are bounded, decoded and re-encoded server-side. Admin can review the pictures and only approved artwork reaches the shop. Added plan switching with in-memory drafts and kept price validation server-side. Signed offers stay locked. Grouped verification follows implementation at the owner’s request.

### V09 implementation batch · 2026-12-16

Connected controlled-order and invalid-referral investigations to the payment review. Only the affected unpaid credit is held. A genuine order with invalid attribution retains the normal direct fee. Dismissal or overturn releases the correction without deleting purchase history. Grouped verification follows implementation at the owner’s request.

### V10 implementation batch · 2026-12-16

Bound successful local charges to the original account, payment, attempt, gross amount, period, tax and fee. Delayed confirmation uses the original collection evidence. Independent checkout pauses now survive resolving an unrelated failure. Refund entries record the responsible collector and cumulative proportional tax deltas. Grouped verification follows implementation at the owner’s request.

### V11 implementation batch · 2026-12-16

Kept the original seller reference when reconciling delayed payments. A pending refund now takes priority over recovered automatic delivery without blocking unrelated jobs. Receipts show dated refunds and surviving access after closure. Grouped verification follows implementation at the owner’s request.

### V12 implementation batch · 2026-12-16

Added reviewed order-specific regional renewal notices to Admin order search. The worker sends each once with its direct order link and pauses the affected renewal on missed notices or changes to collector or account. Earlier orders preserve their approved price. Grouped verification follows implementation at the owner’s request.

### V13 implementation batch · 2026-12-16

Escalate overdue cases to support, founder and assigned reviewer. Added buyer and seller notices for a delayed original-method refund and automatic recovery without clearing other active pauses. Grouped verification follows implementation at the owner’s request.

### V14 implementation batch · 2026-12-16

Added sale-specific protected balances, controlled release and alternate destination, verified withholding and secure tax form evidence. Statements distinguish gross, required withholding and net sent. Changes to creator payout details require fresh authentication and re-verification. A failed update disables the unverified destination. Grouped verification follows implementation at the owner’s request.

### V15 implementation batch · 2026-12-16

Added itemized loss records with original payment verification, deductions for recoveries and platform fault, objections and later credits. Added staged offsets with an explicit same-founder restriction and prior statement. A separate overdue pause requires evidence of notice and an opportunity to correct. Protected funds cannot be selected. Grouped verification follows implementation at the owner’s request.

### V19 implementation batch · 2026-12-16

Completed the local controlled-use register for approved B4 records. Separate authorization review, emailed withdrawal, correction, linked cessation, expiry and removal preserve original signed evidence. Notifications go to the participant and support without changing earned pay. Grouped verification follows implementation at the owner’s request.

### V22 implementation batch · 2026-12-16

Added explicit closure requests with independent subscription cancellation, advance platform closure notices, post-disconnection route confirmation, persistent unused-service refunds and retry after failure. Backdated verified withdrawal before first submission now returns the listing fee. Grouped verification follows implementation at the owner’s request.

### V23 implementation batch · 2026-12-16

The shop now shows both introductory and ongoing prices, full plan limits, scoped community eligibility and policy links before selecting a plan. Founder and Admin previews use the same text and plan-specific benefits. Preserved the existing LiveCampaignPage pilot route resolution. Grouped verification follows implementation at the owner’s request.

### V24 implementation batch · 2026-12-16

Restricted review actions for rights requests and retention, security incident evidence, material breach and response, anonymity checks and copyright procedures. Added the existing copyright agent instructions and case routing. No external contact or publication. Grouped verification follows implementation at the owner’s request.

### V25 implementation batch · 2026-12-16

Added fresh profile and plan examples, a combined exceptions rehearsal and isolated visual fixtures. Rehearsals use the local server with fresh role sessions and invented records. Grouped verification follows implementation at the owner’s request.

### V26 grouped checks · 2026-12-16

The owner requested one grouped verification after implementation and only necessary reruns. The table above supersedes earlier counts. No change to main, commit, push, real Stripe test, external delivery or deployment. Migrations through 0141 are unchanged in this follow-up.

Updated backend/src/pilot/{checkout,settlement,report,journey.test}.ts, frontend/src/pilot/Pilot.tsx, tools/pilot-rehearsal.mjs and the linked local documentation. See the implementation entries above for the other modules. [Final report](FINAL-REPORT.md) gives the observed results and open work for every affected checkpoint. [Operations](OPERATIONS.md) records the restricted review examples. [Walkthrough](FINAL-MANUAL-TEST.md) includes the added fixtures. Earlier entries describing future grouped checks refer to this batch.

- V04, V08 and V09 used the local consent, profile, plan and first-payer checks. The Chrome profile comparison and avatar interaction passed. The subsequent V08 recheck below covers signed changes before payment.
- V10–V15 used the payment, settlement, support and renewal checks. V10 and V14 still require provider integration work. The local-only charge and transfer results cannot close those checkpoints.
- V19 and V22 passed the permissions, cessation, replacement, routing and closure checks. The first repeat correctly rejected reused synthetic loss evidence. New cases now get independent references. A database lock protects concurrent use of the same cost evidence. Archived outside sales now use the actual sale window.
- V23–V25 retain public entry, dashboard, visual and simulator isolation checks. Governance verified one withdrawal across multiple purchases, sender checks and separate channel approval. V26 retains the regression and visual backlog.

[Sanitized results and exact commands](LOCAL-TESTS.txt) include the 121/123 initial selection, the corrected 58/58 pilot checks and 58/58 repeat. Root typecheck and build passed. After the last server changes, node node_modules/typescript/bin/tsc --noEmit -p backend/tsconfig.json passed. The latest selections of node tools/pilot-rehearsal.mjs passed 13 base, 7 operations, 4 replacement, 9 exceptions and 9 governance groups. The original full regression remains recorded above. No repeat of the lengthy full suite.

The package verifier passed. The strict audit remains blocked at 20/27 checkpoints, 39/39 tasks and 135/135 local Terms rows. The owner walkthrough and external signoffs are separate. Resume at V08.
### V08 final recheck in V26 · 2026-12-16

Updated backend/src/pilot/{offers,listing,routes,journey.test}.ts and FINAL-MANUAL-TEST.md. No migration. A signed change request pauses payment. The assigned reviewer can retain the approved offer or reopen the plans. The original copy remains available. Journey 12 refused founder self-approval, repeat approval, premature quote and payment. Edited, retested and signed the new version and compared the original copy byte for byte. The original uncertain payment recovery also passed. node --import tsx tools/pilot-test.mjs 26 --maxWorkers=3 --minWorkers=1 passed 58/58 in 44.23 seconds. Backend TypeScript passed. Restarted the Lab. Post-payment changes remain locked and the new controls still need paired visual evidence. Status remains Blocked.

### V08 closeout · 2026-12-16

Paid plan changes use a separate draft, review, tests and both signatures in replacement.ts. The revisions rehearsal kept the old agreement, listing receipt, start and purchase price, then sold the updated plan for $21. Both orders remained after restart.

### V10 closeout · 2026-12-16

The connected seller adapter, payment reconciliation and renewal worker passed offline SDK checks for scoped Checkout, expiry, payment state, event metadata, separate attempts and fee-free renewals. Journey and refund checks covered the local ledger. Real provider verification stays deferred.

### V14 closeout · 2026-12-16

Hosted onboarding is limited to the accepted participant. Missing requirements and a different account rejected credit. Pending and available balances were distinguished in provider.test.ts. The journey and settlement suites covered the clock, holds, recovery and duplicate prevention.

### V23 closeout · 2026-12-16

The public loader resolves direct and predecessor links before rendering. Five routing cases passed. The shared buyer projection showed matching plans for the public and both authenticated previews. Chrome confirmed the old public URL, founder preview and disabled purchase action.

### V24 closeout · 2026-12-16

AccountHome and Overview use the dashboard menu and authenticated records. All 55 selected legacy route checks passed after adding the missing heading. Chrome covered two widths, two motion settings, keyboard focus, management, creator, Admin and error states. See output/playwright/closeout.html.

### V25 closeout · 2026-12-16

Isolation checks passed for both database directions, simulator settings and live gates. Reopening Paper Kite 987d after restart returned two purchases totaling $41 before tax. Fresh role fixtures, health, policies and local inbox returned HTTP 200.

### V26 closeout · 2026-12-16

See FINAL-REPORT.md and LOCAL-TESTS.txt. Local pilot acceptance, build and regression comparison complete. The December 16 regression failed. See the December 17 recheck below. Provider and release authorization deferred.

### V26 recheck · 2026-12-17

Reopened on the December 17 review and retested on the working tree based on e3388819a865. The local regression now passes. See [report](FINAL-REPORT.md), [per-file test evidence](V26-LOCAL-CHECKS.txt), [file inventory](V26-PACKAGE.txt) and [release holds](PRODUCTION-REMAINING.md).

- Corrected pending payment handling, stable referral and quote ordering, verified settlement timestamps, checkout focus and policy duplication. Added migration 0142 after 0127–0141. The claim, role, dashboard, bundle and checkout regressions now exercise the current contracts. Simulated listing payments default off and require a local test environment. Mail tests used a fake sender.
- Set VITE_PITCH_DEMO=false. Ran `npm run typecheck`, `npm run build`, `node --import tsx tools/pilot-test.mjs 0` (70/70) and `node --import tsx tools/pilot-test.mjs full` (root `npm test`, 269/269 files, 5,283 passed, 0 failed, 48 conditional skips, 0 unhandled errors). All 17 files affected by the 139 failures passed. An independent clean export passed type-check, build and 45 configuration, provider and bundle checks.
- Ran `node --import tsx tools/pilot-restore.mjs` and `node tools/pilot-rehearsal.mjs` without arguments and with operations, replacement, exceptions, governance, revisions, order-edits, pending-renewal and late-payment. All 48 scenario checks passed. The separate review database was dropped. The original local lab was left intact.
- Checked buyer navigation and the Founder Flow comparison at 375 and 1600 px. Compared the v10 text, including schedules, with the supplied file and both HTTP responses. Run `node docs/us-pilot-v10/verify.mjs --local-complete` for the final source and ledger audit.

Local verification covers 27 checkpoints, 39 tasks and 135 v10 records. Keep the production gate closed until the implementation and external items in the release register are complete.
