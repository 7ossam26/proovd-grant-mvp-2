# US pilot v10 local readiness

**Local regression passed. Hold production.** All 17 files affected by the 139 failures passed on 17 December. The final full run had 5,283 passes, zero failures and 48 conditional skips in 269 files. There were no unhandled errors. See [sanitized test output](V26-LOCAL-CHECKS.txt) and the [file inventory](V26-PACKAGE.txt).

The [task ledger](DEVELOPER-CHECKLIST.md) covers all 20 setup tasks and 19 payment tasks. The [v10 ledger](TOS-V10-COVERAGE.md) covers 118 main clauses, 13 Schedule A clauses and B1–B4. Of these 135 records, 62 cover application behavior, 7 UI, 18 records, 35 operations and 13 text. The ledger covers local evidence, including procedures and unchanged legal text. It does not certify that all obligations have been performed in production.

Nine [release checks](PRODUCTION-REMAINING.md) remain open. New invitations, applications, most role changes, listing charges and refunds still require the simulator. The provider sweep and mail consumer are limited to controlled testing. Real service operation and publication need separate evidence, including the missing business phone in §27.1. No real payments, deliveries, publication, owner signature, deployment, commit or push occurred.

## December 17 V26 recheck

| Review finding | Change and result |
|---|---|
| Blocked scheduled work | The duplicate guard applies to conflicting first charges. With a purchase still uncertain, two renewals and a refund completed once. Replaying the clock caused no duplicate. |
| Wrong affiliate | Migration 0142 adds click and order sequences for ties. The last eligible click won in both directions. Different times, invalid codes and a valid override were exercised. Existing ties cannot be reconstructed from UUIDs alone. |
| Delayed payment | Attempt, successful payment and discovery times are distinct. A matching [provider event](https://docs.stripe.com/api/events/object) and account-scoped payment read date a successful payment. Missing or mismatched evidence leaves it pending. A synthetic payment after cutoff earned no fee or commission. The [fee credit](https://docs.stripe.com/api/application_fees/refund) path still needs a provider reconciliation. |
| Changing plans | All 16 same-time changes selected the new order, plan and price after reload. |
| Checkout length and focus | The minimum protection is visible, with full policy text in a disclosure. The test requires one §7.3. Back and both purchase choices kept the heading at the top. At 375 px the first field appeared at about 401 or 447 px, depending on plan. At 1600 px Plus began near 550 px. The reduced-motion fixture was compared alongside Founder Flow at both widths. |
| Legacy regressions | Corrected consent, offer and approval fixtures, updated assertions for FounderHome and the current page sequence, restored accessible labels and controls, corrected assets and removed retired customer wording. The title test now waits for the page effect. Database teardown waits for closed pools instead of killing their connections. The 48 conditional skips belong to three upload checks on sixteen non-upload screens. |
| Mail and deployment defaults | A fake sender exercised retry, recipient isolation and deduplication using an [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). The image defaults to demo off. The app refuses simulated listing payments in production, on a hosted origin or in live mode. |
| Linux image | The Docker build with Node 22.24.0 started in production configuration with Stripe in test mode on a private network. PostgreSQL 16 applied migration 0142. Health and home returned 200, an anonymous invitation attempt returned 401 and the unpublished v10 endpoints returned 404. Packaged terms matched the input digest. No ports were published. |
| Packaging | Compared 1,821 build inputs to a fresh export and installed its dependencies offline from the lockfile. Type-check, build and 45 selected checks passed there. The full suite ran in the working tree with fresh databases. The release must include new files, migrations 0127–0142, the matching API and frontend, the renamed asset and the launcher. |

For a fresh walkthrough use the [Windows launcher](FINAL-MANUAL-TEST.md). An existing session on port 4310 must restart to load changed server code and migration 0142. The recheck used a separate instance and left existing examples intact.

## Reproduce

Uncommitted local branch `codex/us-pilot-v10` based on `e3388819a865`, rechecked 2026-12-17. Windows, Node 26.13.1, npm 11.1.0, Vitest 3.2.7, Vite 6.4.3, local PostgreSQL. Use the [owner walkthrough](FINAL-MANUAL-TEST.md) for startup, stop, inbox, simulated outcomes, fresh campaigns and role switching. Open **Paper Kite 212f** for a fresh Live campaign or **Paper Kite 1278** for a fresh invitation. Retrieve the invitation in the Lab inbox. Open founder on **Paper Kite 76f9** for profile selection or **Paper Kite 645e** for plans. **Paper Kite 5d69** is the closed governance rehearsal. **Paper Kite 8038** is an archived campaign with a successful replacement and two purchases. **Paper Kite aa97** illustrates a missed replacement deadline. Use the scenario buttons to create new examples. Earlier examples may use older fixture data.

| Check | Observed result |
|---|---|
| `node docs/us-pilot-v10/verify.mjs` | Package structure and three reference hashes checked. The original checklist, Terms and screen snapshots remain unedited. |
| `npm run typecheck` and `npm run build` | Passed with pitch demo disabled. Vite warns about large chunks and mixed imports. No real Stripe credentials were required. |
| `node --import tsx tools/pilot-test.mjs full` | Root `npm test` on disposable databases. All 269 files passed in 541.02 seconds. See the [full file results](V26-LOCAL-CHECKS.txt). |
| `node --import tsx tools/pilot-test.mjs 0` | 70/70 in five files, including 39 purchase and account journeys. |
| `node tools/pilot-rehearsal.mjs` | All nine walkthroughs passed, covering 48 checks. Run without an argument and then with operations, replacement, exceptions, governance, revisions, order-edits, pending-renewal and late-payment. The [walkthrough](FINAL-MANUAL-TEST.md) lists the controls. |
| Earlier browser evidence | Checked a successful monthly purchase in Chrome, inspected receipts and founder performance and reopened persisted results after restart. [Side-by-side captures](../../output/playwright/compare.html) show the public offer and founder overview at 1,600 and 375 pixels with both motion settings. The founder reference uses the designed FounderHomeScreen. Admin switched between Plus with three passes and Entry with failed support. The comparison includes the existing Admin shell and the founder policy form beside ConfirmAnswer. Additional comparisons include onboarding, product review, plans, quote, access inventory, corrections and partnership. The profile picker now reuses the reference screen. Chrome showed the same picker at both widths. Selecting an avatar and confirming opened the profile form. Some use local fixture states. These comparisons do not establish pixel parity. |
| Migration and recovery | Disposable empty database and an upgrade from 0126 with repeat migration. Captured and pending transactions and signed records were unchanged. An eligible draft retained its answer. An ambiguous listing was held for review. A refused transition rolled back. [Restore drill](../../tools/pilot-restore.mjs) passed against an isolated backup. Production rollback remains unproved. |

## Evidence by walkthrough step

The numbered journey references in the ledgers follow test declaration order in [journey.test.ts](../../backend/src/pilot/journey.test.ts). The [HTTP rehearsal](../../tools/pilot-rehearsal.mjs) and [settlement assertions](../../backend/src/pilot/settlement.test.ts) complement these checks. The owner’s result column remains untouched. Earlier dated handoffs use the test order at that time. The new termination case at position 28 shifted later numbers by one.

| Steps | Engineering observation |
|---|---|
| 01–02 | A named invitation preserved answers and corrected domains. Duplicate profile handles counted once. The verification code produced one account. Unrelated founder and guest reads failed. A saved link resolved after claim only for the authenticated owner. Old cookies could no longer edit a retired draft. Journey 32 verified reissue to the original address only, stale link rejection, replay and resumption at Solution. Admin reissued a local invitation in Chrome. The replacement remained unclaimed. |
| 03–05 | Separate demo and interview. Canceled demo and temporary access exercised. Unassigned reviewer could not read the secret. Observation removed it. All three policy choices required minimum protection. Edits reset consent. Invalid URLs, empty text and stale versions failed. A corrected policy was immutable. Missing agreement and premature profile were refused. A mismatch in seller loss responsibility blocked readiness. |
| 06–07 | Rejected $17.99 entry, $19.99 other and invalid monthly introductory prices. Prior emails matched across case variants. A skipped check prevented approval. Corrected rerun passed and changed pricing invalidated it. The savepoint removed test charges and access allocations. |
| 08–09 | Tested 32 savings combinations with duplicate inputs and no demo credit. $35 became $25. Missing signature, stale tax, duplicate payment and stale page approval failed. Both parties retrieved the same record. The original listing attempt survived an uncertain result. Correction and resubmission reached Ready. |
| 10–12 | One acceptance with separate publicity. Wrong-account read and second acceptance denied. Replaced broken private access. Submission before approval failed. The actual approved URL started the launch independently of later checks. |
| 13–15 | Code priority and fallback, self-referral exclusion, exact 30-day boundary and six-month cutoff checked. Required separate renewal consent, denied a paused purchase and retried a decline once. Founder and Admin totals agreed. The affiliate saw only its credit. CSV omitted email during launch and included the authorized address at public end. |
| 16–17 | Independent five- and three-point gifts, replacement without stacking and no retroactive change. At 168 hours a payment could be sent. Available and bank arrival remained separate. Duplicate workers sent once. The affected hold was reviewed at days 14 and 28 and released at 30. |
| 18–20 | Two renewals carried zero campaign fee. An uncertain renewal settled once. Receipt and both mailboxes preserved the first cancellation time, refunded a later charge once and retained paid access. A 14-day annual reminder did not repeat. Expired, reused and wrong-owner recovery failed. Paid receipts survived archive. Community access required an entitled buyer. |

## Financial and exception checks

| Synthetic transaction | Founder share before costs | Creator | Proovd |
|---|---:|---:|---:|
| $20 direct eligible | $18.40 | $0 | $1.60 |
| $20 standard referred | $8.40 | $10 | $1.60 |
| $20 with five bonus points | $7.40 | $11 | $1.60 |
| $20 renewal | $20 | $0 | $0 |

The $18 one-time purchase with three bonus points incurred $1.49 simulated tax, a $10.98 fee and $9.54 commission. A second campaign for the same product charged the returning buyer no second campaign fee. Simulated full and half refunds before protected credit returned $11.60 and $5.80 to the founder. After protection they returned $1.60 and $0.80. Irreversible transfers with pending outcomes were tested through both later success and failure. A bank finding required evidence, rejected duplication, allowed objection and restored the credit on overturn. No automatic debit was attempted.

Separate May 1 payment and May 3 Ready fixtures gave May 8 and May 10 noon UTC deadlines. With a taxed listing of $27.06 all five closure triggers returned the paid amount in isolated service tests. The HTTP clock repeated the two missed setup and posting deadlines. Sole removal paused the launch, two posts prevented the reset, replacement kept the original referral cutoff, and an extension changed the end only after approval. A delivery failure created a manual case without a second payment. Two intake channels preserved a single first report. Private notes stayed private. A covered unresolved issue produced one full remedy at the third business-day boundary.

## Additional recovery evidence

`node --import tsx tools/pilot-restore.mjs` compiled the earlier backend and shared code from Git revision e3388819a865. PostgreSQL 17 restored a synthetic backup into a second empty database. The earlier app served health in read-only mode without workers. The current version then resumed the paused campaign. Identical histories included two legacy reservations, two snapshot records, the order, a paid and an uncertain payment, and the original event. Repeating the pause produced no second event. This drill does not establish a safe writable downgrade or provider recovery.

Journey 31 used a synthetic historical GB subscription because the earlier reservations schema constrained billing to US addresses. Its saved agreement opened for the buyer. The $15 renewal ran once without a campaign fee, a refund request reached support and cancellation retained the paid period. The new-purchase path rejected GB. This was a service fixture and did not import an external order.

## Follow-up evidence

- Journeys 7 and 14 bind the signed placement, author, founder asset review and evidence to the campaign. Two concurrent publication attempts resulted in one success. The reviewer had to approve a material change separately. A style correction kept the original approval. The limited archive and the original referral cutoff remained recorded.
- Journey 13 refused a stale offer and a request one millisecond after expiry for both parties before the worker ran. One-sided acceptance did not start the access clock. At 48 hours, support and the founder each received a single local reminder. An individual code resolved the delay.
- The replacement rehearsal submitted a new placement at the inclusive boundary. A two-day extension took effect only after founder approval. The dated copy recorded the notice. The export withheld email through the original end and released it at the approved end. A tracked purchase retained the original attribution. A separate failure returned the whole listing payment once and left the signed document unchanged.
- Journeys 16–18 and 38 exercised one remaining code under simultaneous purchases, verified activation and failed delivery, customer-specific price acceptance, holiday-aware deadlines and stronger seller promises. An order without consent retained its original monthly price. A second order accepted an increase without a second commission. Operations tested a failed refund and one recovery.
- Journey 39 recorded a late claim, a reasoned denial, review by a different person and one commission correction. The settlement rehearsal distinguished collection shortfalls, fee corrections and the creator’s earned amount.

## December 16 grouped checks

The [Terms ledger](TOS-V10-COVERAGE.md) links local behavior to the immutable source. The [operations record](OPERATIONS.md) covers the manual decisions and simulated notices. Real-world approvals, deliverability and legal compliance require separate review.

| Checkpoints | Observed in the grouped checks |
|---|---|
| V04, V08 | Refused tracking without an explicit choice and accepted the opted-in click. Kept marketing separate. Switching plan drafts preserved edits. Image checks rejected non-images and removed metadata during cropping. Journey 12 requested changes after both signatures. Listing payment stopped, the Founder could not self-approve, Admin reopened plans once, a premature quote failed and fresh tests and signatures produced a new record. The original copy remained identical. The first run exposed a signup notice assignment error and a misleading sold-out message during a second pause. Both were corrected. |
| V09–V11 | An activated trial converted through an independent paid purchase. The self-code earned nothing and the next purchase incurred no fee. A separate manipulated referral retained only the direct fee until the decision was overturned. The other purchase stayed independent. A tax return of 149 cents reconciled with 44 cents collected fee and 100 cents unpaid. |
| V12–V13 | Rejected the wrong regional reminder and delivered the correct one once. Closure with and without cancellation had different outcomes. Failed refunds paused sales, notified support and recovered once. |
| V14–V15 | A failed transfer went to a safeguarded balance. From 1,000 cents, 100 was withheld and 900 became available at a verified alternative destination. A destination change required verification. Duplicate cost evidence and protected offsets were denied. A separate unrecoverable commission had to match a paid transfer and confirmed finding. Fault and recoveries reduced 500 cents to 350 and then 275. |
| V19 | Shared private excerpts required reciprocal approvals. A creator retrieved the dated earnings copy. Inaccurate use stopped immediately and expiry triggered one removal request. Neither changed the payout. |
| V22–V23 | Archived outside-sale review initially depended on the current campaign stage. The fix checks the actual sale time. The launch, restart and extension qualified. Prelaunch, the replacement gap and the extended end did not. A promotion stop preserved the earlier eligible click. Disconnect retained two orders and notified both creators. Shutdown retried one unused-period refund. |
| V24–V25 | Restricted reviews refused premature deletion, incident closure before notification, excess loss allocation and improper copyright restoration. A single unsubscribe suppressed both product orders. Approval required current permission and sender checks. Call and text review required separate evidence. The worker replay kept two purchases visible. |

## December 16 closeout

| Checkpoint | Local result |
|---|---|
| V08 | Paid plan changes use a separate draft, review, tests and both signatures in replacement.ts. The revisions rehearsal kept the old agreement, listing receipt, start and purchase price, then sold the updated plan for $21. Both orders remained after restart. |
| V10 | The connected seller adapter, payment reconciliation and renewal worker passed offline SDK checks for scoped Checkout, expiry, payment state, event metadata, separate attempts and fee-free renewals. Journey and refund checks covered the local ledger. Real provider verification stays deferred. |
| V14 | Hosted onboarding is limited to the accepted participant. Missing requirements and a different account rejected credit. Pending and available balances were distinguished in provider.test.ts. The journey and settlement suites covered the clock, holds, recovery and duplicate prevention. |
| V23 | The public loader resolves direct and predecessor links before rendering. Five routing cases passed. The shared buyer projection showed matching plans for the public and both authenticated previews. Chrome confirmed the old public URL, founder preview and disabled purchase action. |
| V24 | AccountHome and Overview use the dashboard menu and authenticated records. All 55 selected legacy route checks passed after adding the missing heading. Chrome covered two widths, two motion settings, keyboard focus, management, creator, Admin and error states. See output/playwright/closeout.html. |
| V25 | Isolation checks passed for both database directions, simulator settings and live gates. Reopening Paper Kite 987d after restart returned two purchases totaling $41 before tax. Fresh role fixtures, health, policies and local inbox returned HTTP 200. |

The [paired captures](../../output/playwright/closeout.html) show the dashboard, menu, creator, management, Admin, recovery, preview and storefront at 375 and 1600 pixels with standard and reduced motion. Enter opened the founder menu, Escape restored focus and the management view opened at the top. The references have sample thumbnails, product branding and preorder content. The local campaign uses approved links, placeholder artwork, current prices and sales. The review covered layout and behavior. Pixel-for-pixel parity across every state has not been established.

Run `node tools/pilot-rehearsal.mjs revisions` with the workspace running to reproduce the paid amendment. Paper Kite 987d retains the original $20 and revised $21 orders, the previous signed record and one listing payment. The price change took effect at countersignature. The test used the same public offer projection for the buyer, founder and reviewer.

Payments engineering owns the offline adapter and real-provider follow-up. The adapter uses [connected-account direct charges](https://docs.stripe.com/connect/direct-charges), [saved payment methods](https://docs.stripe.com/payments/save-and-reuse?platform=web&ui=elements), [webhooks](https://docs.stripe.com/webhooks) and [transfer records](https://docs.stripe.com/api/transfers/object). All provider assertions used local doubles. External tax verification, actual delivery of funds and live credentials are outside this result. See the [release register](PRODUCTION-REMAINING.md) for owners, publication, live testing and deployment conditions.

## December 16 regression history · superseded by the December 17 recheck

The December 16 root `npm test` ran through `node --import tsx tools/pilot-test.mjs full` on a disposable loopback database with pitch demo disabled. **5,118 passed, 147 failed and 48 skipped** across 268 files in 580.41 seconds. The final batch was limited to affected cases as requested. The December 17 results above supersede this comparison.

- Compared all 147 failing titles against Git archive `e3388819a865` on separate local databases, with the same dependency installation. **145 failed on both versions.** Creator earnings and the Admin affiliate picture check passed on both reruns. No previously failing title failed solely on this branch in the paired run.
- The 145 covered 103 QA routes, 15 Founder Flow UI checks, 8 other frontend cases and 19 backend cases. The first error differed in 17 cases. Four founder chapter routes needed an accessible dashboard heading. After that fix all 55 selected dashboard checks passed. The remaining differences include older seller setup, consent, fee assumptions, creator management and campaign editor assertions. Shared failure names alone cannot establish identical causes. Engineering should resolve those legacy failures before release. The comparison cannot detect regressions in cases outside the selection.
- The [test record](LOCAL-TESTS.txt) shows the type check, build and 126 focused cases including one passing rerun after timeout. A further 18 overlapping provider and UI checks passed. No assertion or gate was relaxed to produce the comparison.

The local verdict covers the version 10 journeys and isolated workspace. No critical local pilot defect was identified in the selected checks. The strict record audit checks source hashes, links, handoffs and counts for 27 checkpoints, 39 checklist tasks and 135 Terms rows. It cannot establish full-suite success, external compliance or production readiness.
**Strict audit passed.** `node docs/us-pilot-v10/verify.mjs --local-complete` returned exit 0 with 27/27 checkpoints, 39/39 tasks and 135/135 Terms records. All three reference hashes matched. The paired review has no missing images.
