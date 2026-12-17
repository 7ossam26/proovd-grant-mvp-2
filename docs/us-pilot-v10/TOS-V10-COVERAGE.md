# Terms of Service v10 coverage

[Source of record](sources/Proovd-Terms-of-Service-v10.md) · [Run order](PROGRESS.md) · [Release dependencies](PRODUCTION-REMAINING.md)

The 118 general clauses, 13 Schedule A clauses and four Schedule B forms below each have a primary owner. Follow the **whole line range**, including examples, subordinate paragraphs and exceptions. Include the provider introduction on line 43 with 1.1 and the six-year Schedule B instruction on line 532 with B1–B4. A reference to A4.3 inside 14.4 is part of 14.4.

**App** requires service tests and persisted results. **UI** also needs rendered evidence. **Record** requires an attributable version and retrieval test. **Ops** requires a named responsible role, trigger, time limit, escalation and a worked example in the operating procedure. **Text** requires the complete clause in the versioned document, verified for availability and accuracy. Where a clause combines these responsibilities, prove each applicable part. These summaries guide testing. They do not replace the supplied terms or establish legal compliance.

Use `Pending`, `In progress`, `Blocked` or `Verified` for the local result. Replace each dash with a concrete reference to a test, record, screenshot, procedure or evidence file. Keep external validation separate. Verify the original v10 text before marking coverage complete. Preserve the open phone placeholder in the source and resolve it only in an authorized publication version.

## Section 1

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 1.1 | 47 | V10 | UI | Show the actual seller and distinguish product support from platform support on checkout and receipt. | Verified | Journey 15 checked seller identity and separate product and Proovd contacts before and after payment. |
| 1.2 | 49 | V17 | Record | Founder retains the subscription relationship. Check B2 and seller-facing responsibilities. | Verified | Journey 12 · signed B2 retains the founder subscription and support obligation |
| 1.3 | 51 | V18 | Record | Name Proovd as affiliate counterparty and payer in B3 and earnings. | Verified | B3 payer and counterparty, journey 13 and commission statement checks |

## Section 2

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 2.1 | 55 | V04 | Record | Save affirmative version, actor, authority, time and downloadable copy. Exercise separate permissions, B1/B2 signature and the single B3 click. | Verified | Journeys 12, 13 and 21 · separate signature, one B3 click, private immutable dated copies and independent publicity |
| 2.2 | 57 | V04 | Text | Verify the role-specific terms and both schedules are readable and downloadable before acceptance. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 2.3 | 59 | V13 | Text | Preserve customer enforcement and mandatory rights in case handling and purchase documents. | Verified | Journey 4 complete purchase terms, journey 18 direct case submission and mandatory rights disclosure. |
| 2.4 | 61 | V18 | Ops | Record business context and route eligibility questions to a reviewer without assuming worker status. | Verified | Operations E1 · work, control, business facts and location routed to reviewer. Fixed duties declined without a status determination |

## Section 3

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 3.1 | 69 | V10 | App | Offer working software only, immediate access, monthly or one-time. No dependence on other purchases. | Verified | Journeys 8, 11, 15. Unavailable billing refused. Both one-time and monthly plans gave independent access on success. |
| 3.2 | 71 | V10 | App | Block unsupported US locations, under-18 and missing authority for new sales. Preserve old orders. | Verified | Journeys 15 and 31. US and age/authority declaration required. Unsupported new orders declined, foreign historical order serviced. |
| 3.3 | 73 | V23 | UI | Require current feature-level evidence, observed result, date, version, limits and financial disclosures beside each Tested claim. | Verified | Public offer comparison and journey 7, 15 · observation, limits, version, date and incentives |

## Section 4

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 4.1 | 77 | V10 | UI | Compare seller, contact, limits, devices, data use, price, currency, terms, tax and stronger promises across preview, order and receipt. | Verified | Journeys 8, 15–16. Compare approved plan, seller and terms through payment, historical product policy retained with the paid order. |
| 4.2 | 79 | V11 | App | Reopen after success and recover one receipt and one access grant. Check optional phone, feedback, private community and marketing. | Verified | Receipt and community drill · entitlement, skipped feedback, consent and opt-out |
| 4.3 | 81 | V08 | UI | Preserve paid duration, limits, resets, expiry and export terms. Block unauthorized extras. | Verified | Journeys 8, 11, 15 and 17. Signed plan records and order snapshots preserve duration and usage restrictions. Extra seats and automatic top-ups refused. |

## Section 5

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 5.1 | 89 | V10 | UI | Show full renewal schedule before billing details. Test unchecked, checked and one-time cases. | Verified | Journeys 11 and 15, checkout page suite. Renewal opt-in, date, price, cancellation and omitted one-time prompt. |
| 5.2 | 91 | V12 | Record | Store dated consent until the later of three years after consent or one year after termination. Test receipts and safe retries. | Verified | Mailbox and receipt drills · dated retention, earliest cancellation preserved, correction once |
| 5.3 | 93 | V12 | App | Test agreed introductory transition, monthly statements, annual reminder and locally required notices. | Verified | Journeys 8 and 17, main and exceptions · price schedule, statements, annual reminder, order-specific regional notice, wrong region refused and replay sent once. |
| 5.4 | 95 | V12 | App | Require advance notice and a 14-day fee reminder. No unapproved increase outside the agreed schedule. | Verified | Journey 17. Advance notice, exact 14-day reminder, cross-buyer and unchecked denial, replay and silence. $20 retained without consent and $21 only after consent. |

## Section 6

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 6.1 | 99 | V12 | App | Test cancellation online and at either email address. Preserve earliest receipt through identity checks. | Verified | Mailbox and receipt drills · dated retention, earliest cancellation preserved, correction once |
| 6.2 | 101 | V12 | App | Forward, stop future billing, confirm by email and refund later erroneous renewals. Keep paid access. | Verified | Mailbox and receipt drills · dated retention, earliest cancellation preserved, correction once |

## Section 7

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 7.1 | 109 | V13 | App | Merge reports from both channels by original time and accept a request without screenshots or payment secrets. | Verified | Case drills · one merged billing report, distinct second issue, duplicate replay and private notes |
| 7.2 | 111 | V13 | App | Verify seven calendar days from later payment or promised delivery, including renewals. Separate preference cases and billing errors. | Verified | Journeys 16 and 18. Later promise boundary, missing access and major failure, billing error after day seven. V26 verified the payment timestamp on a delayed charge and one copy of the policy in the disclosure. |
| 7.3 | 113 | V13 | App | Test automatic full refund due with tax after up to three business days from first report and immediate-remedy exceptions. | Verified | Remedy drill · three-business-day boundary, original amount with tax, earlier period remains separate. V26 journey.test.ts requires §7.3 exactly once in the active checkout policy set. |
| 7.4 | 115 | V13 | App | Initiate automatic remedies by next business day and other approved refunds within three business days or earlier. Test current and past periods. | Verified | Remedy drill · three-business-day boundary, original amount with tax, earlier period remains separate |
| 7.5 | 117 | V13 | Ops | Test escalation, authorized intervention, status, suspension and prevention of duplicate reimbursement. | Verified | Operations rehearsal · failed refund paused checkout and escalated once, retry and worker replay produced one refund |
| 7.6 | 119 | V13 | Text | Preserve stronger remedies, longer rights and immediate legal deadlines in the case workflow. | Verified | Journey 18. Reviewed later delivery and stronger deadline, no deadline extension or automatic rejection of late reports. |

## Section 8

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 8.1 | 127 | V13 | Text | Keep the mandatory-rights rule in the customer terms. No automatic rejection solely on contractual limits. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 8.2 | 129 | V01 | App | Reopen an earlier non-US order after cutover with its agreed support, renewal and remedy rights. | Verified | Journey 31 · synthetic existing GB subscription, older agreement retrieved, $15 renewal once, refund request and cancellation with remaining access. New GB checkout refused in journey 15. |
| 8.3 | 131 | V04 | App | Save stronger seller promises. A narrower policy cannot displace the minimum. | Verified | Policy change journey and support handoff · stronger order version retained and earlier remedy enforced. Later or weaker deadline refused. |
| 8.4 | 133–135 | V04 | Ops | Include California complaint contact and provider disclosures. Schedule applicable signup and June 30 notices and track missing contact details. | Verified | Journey 36 and Operations · signup and annual provider cases include complaint contact and charge notices. Failed delivery, retry and rollover to next June 30 exercised. Missing phone blocks closure and publication. |
| 8.5 | 137 | V13 | Text | Keep external remedies available without publicity permission or internal review prerequisites. | Verified | Journey 4 · served download equals immutable source, including both schedules |

## Section 9

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 9.1 | 145 | V06 | App | Check US location, capacity, age, individual eligibility and seller verification without charging for applications. | Verified | Journey 6 declined invalid eligibility, location and authority. Individual setup without payment passed. |
| 9.2 | 147–153 | V04 | Record | Cover all four paragraphs, including live domain authority, test method, cost, policy correction and frozen confirmations. Exercise V02–V04 together. | Verified | Journeys 2–4, 16 · confirmed site and domains, tasks, costs, restrictions, private access and live demo, corrections and minimum, authority, immutable version, approval and same-URL replacement. |
| 9.3 | 155 | V07 | App | Verify each claim against evidence, restrict the label and exercise retest, fix and reasoned decline. | Verified | Journeys 7, 15. Approved observation bound to scope, version, reviewer and site. Recheck clears proof. Public result excludes private evidence. |
| 9.4 | 157 | V01 | App | Reject funding, delayed delivery, annual or bundled plans and automatic trial conversions on server and UI. | Verified | Journey 2 and 8 · payment actions denied. Only one-time and monthly offered. Rejected incompatible terms, delayed fulfillment, deposits and automatic conversion. |
| 9.5 | 159–163 | V18 | App | Verify commitment, three private methods, details received, 48 hours, replacement and UTC month clamp. Check no posting obligation. | Verified | Journeys 5 and 13 · saved allowance, all methods, broken access, calendar-month clamp and no post |

## Section 10

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 10.1 | 171–175 | V08 | App | Walk the entire order through V20. Check review, testing, final quote, signatures, payment and both deadlines. | Verified | Journeys 2–14 and 30 plus HTTP rehearsal. Ordered setup, plan tests, both signatures, payment, approval, two independent seven-day deadlines. |
| 10.2 | 177 | V22 | App | Check covered buttons, founder promotions, exceptions, direct sales during wait or replacement and remaining exclusivity. | Verified | Journeys 14, 20, 22 and replacement · archived direct sale rejected before launch, during pause and at extended end. Charged only within original, fresh and approved extension windows. B2 records channels and no special exceptions. |
| 10.3 | 179 | V22 | App | Close general checkout at actual end. Verify eligible later referrals, disconnected seller restriction and continuing order help. | Verified | Public end, day 16, disconnect and archived receipt drills |
| 10.4 | 181 | V06 | App | Disable sales when charges, payouts or Stripe loss responsibility are missing, including after a status change. | Verified | Journeys 6, 15 and 37. Mismatch, incomplete, unsupported, disabled, missing facts, deauthorization and stale payouts blocked new orders. |
| 10.5 | 183 | V08 | App | Enforce one designated entry plan at $18 and others at $20 after discounts before tax, including introductory months. Reject editor overrides. | Verified | Pricing test · entry designation, discounts and introductory price floors |

## Section 11

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 11.1 | 191 | V06 | Record | Separate Stripe terms and reverification from application approval. Preserve provider references only. | Verified | Journeys 6 and 37. Separate provider acceptance, account refresh and one-use hosted return. |
| 11.2 | 193 | V06 | Record | Restrict seller authority and data access to the relevant account and approved transactions. | Verified | Journeys 6, 15 and 37. Explicit authority, wrong owner denied, verified campaign, account and mode on purchase. |
| 11.3 | 195 | V10 | App | Reconcile direct seller charge and one application fee independently from Creator transfer and bank deposit. | Verified | Journeys 10, 15, 19, 38 and main rehearsal · original seller charge reconciled with one fee, separate commission, transfer and bank posting. Two renewals without fee. |

## Section 12

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 12.1 | 199 | V15 | App | Reconcile eligible first-sale debt, bonus, costs and fee corrections once. Exclude renewals. | Verified | Journeys 10, 20, 38 and main · first-sale debt including uncollected bonus, partial credit capped at collection, remaining debt reduced, two zero-fee renewals. |
| 12.2 | 201 | V15 | Ops | Issue evidence-backed shortfall only. Test 14 calendar days, partial disputes, at least seven days after resolution and no unauthorized debit. | Verified | Journey 20 · partial determination, 14-day original due date preserved, seven-day minimum and duplicate payment denied |
| 12.3 | 203 | V15 | Ops | Test notice and correction before suspension. Limit offsets to eligible same-founder debt, exclude protected balances and late interest. | Verified | Operations and exceptions · early suspension and Creator offset denied, statement before same-founder application of 50 cents once. Balance settled without late interest. |
| 12.4 | 205 | V15 | App | Pause only affected checkout on a short collection. Retest before reopening without delaying refunds or verified commissions. | Verified | HTTP rehearsal · short collection paused, failed then passed retest, refunded and reconciled 100 cents outstanding |

## Section 13

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 13.1 | 213 | V06 | Ops | Capture the collection owner and tax configuration. Document registration, reporting and remittance responsibilities. | Verified | Operations changed tax rehearsal and journey 6. Collector resolved after evidence and acknowledgment. |
| 13.2 | 215 | V06 | Record | Keep dated locations, classifications, exemptions and review history. Recheck changed facts. | Verified | Journey 6. Dated proposed facts, reviewer denial and restricted confirmation recorded separately. |
| 13.3 | 217 | V10 | App | Exercise founder and platform collection, reversals and no double tax. Block incompatible routing until resolved. | Verified | Journeys 15 and 38 · simulated seller and platform collection, incompatible evidence rejected, 149 cents tax returned separately from 44 cents fee and 100 cents unpaid. |

## Section 14

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 14.1 | 221 | V11 | App | Check access, descriptor, notices, support, renewal and refund continuity after closure. | Verified | Journeys 16, 17, 31, 38 and operations · manual activation, saved receipt, order support, protected community and archived billing. Governance confirmed refund on the surviving receipt. |
| 14.2 | 223 | V15 | Ops | Document chargebacks, costs, recoveries and fault before billing any reimbursement. Preserve challenge rights. | Verified | Journey 24 and exceptions · separate bank finding, objection, original cost 500 less 100 fault and 50 recovered. Duplicate refused and later recovery credited once. |
| 14.3 | 225 | V15 | App | Require genuine order, scope, time and attribution evidence. A missing tracker proves nothing. | Verified | Diversion test · no proof denied, valid paid bypass credited |
| 14.4 | 227–233 | V15 | App | Compare protected and unprotected commissions with bonuses. Document exceptional losses, later credits and serious delivery failures separately. | Verified | Settlement tests and exceptions · bonus and protected timing, unproven loss refused, paid loss capped by finding, 350 net reduced to 275. Operations covers delivery escalation. |

## Section 15

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 15.1 | 241 | V18 | Record | Verify location, age, work context and exact B3 notice above the button. Test one click, dated copies and optional B4. | Verified | Journey 13 · ineligible assignment and wrong account blocked, exact notice, CA review and private download |
| 15.2 | 243 | V18 | UI | Show fixed 50% plus permitted bonus, potential zero earnings, voluntary materials and decline without penalty. | Verified | Journey 13 · voluntary offer, optional materials, limits, zero earnings and separate decline |
| 15.3 | 245 | V18 | Ops | Check control over channels and work. Route unsuitable arrangements outside the commission program. | Verified | Operations E1 and journey 13 · independent control recorded, unsuitable arrangement refused, separate review required |
| 15.4 | 247 | V18 | App | Verify private trial, 48-hour access, separate payout setup and buyer link. No post required. | Verified | Journey 13 · mutually accepted free month, separate credentials and cross-stock reuse denied |
| 15.5 | 249–251 | V18 | App | Accept and evaluate without posting. Check no mandatory tasks, exclusivity, quotas or retaliation. | Verified | Journey 13 · second account evaluates without publishing, decline and no launch |
| 15.6 | 253 | V18 | Ops | Review proposed activity and work location before activation. Record restrictions or separate arrangement. | Verified | Operations E1 · assessed proposed activity and California location, rejected ineligible assignment without affecting existing participants |

## Section 16

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 16.1 | 257 | V21 | App | Require written pre-publication review of content, placement, channel, destination, evidence, rights and disclosures. | Verified | Launch test · full placement draft, approval required before public URL submission |
| 16.2 | 259 | V21 | Ops | Review placement-specific disclosure of free access and pay for text, video, audio, streams and platform labels. | Verified | Operations rehearsal · four new drafts. Missing early, spoken, visible, repeated and platform disclosures blocked publication |
| 16.3 | 261 | V21 | Ops | Check evidence, actual experience, limits, synthetic media approval and continuing identification. | Verified | Journey 14 and operations rehearsal · test claims and limitations checked. Synthetic presenter without rights and continuous identification declined |
| 16.4 | 263 | V21 | App | Keep publication, submission and verification distinct. Test material and style-only edits, reposts and removal. | Verified | Journey 14 · submission anchors launch, same-URL amendment requires approval, formatting only preserves clocks, sole removal resets once |
| 16.5 | 265 | V24 | Ops | Document material breach, proof, apportioned direct harm and response rights before escalation. | Verified | Operations and governance · direct harm and response required, excess share refused, documented 200 of 500 cents and no automatic invoice. |

## Section 17

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 17.1 | 273 | V09 | App | Credit only authorized first paid referrals. Show 50%, applicable bonus and original cutoff. | Verified | Journeys 9, 14, 15 and 20. Approved destination and placement, genuine payment only. Creator report includes 50% base, current bonus and original cutoff. |
| 17.2 | 275 | V14 | Ops | Review tracking failures and correct substantiated missed credit using original timestamps and private evidence. | Verified | Journey 39. Original placement, product, timestamp, self-check, evidence, independent review and one corrected commission. |
| 17.3 | 277 | V09 | App | Reject manipulated credit and flag restricted methods for approval. Avoid denying an unrelated genuine order. | Verified | Journey 14 and exceptions · refused unauthorized acquisition. One invalid referral lost credit, retained the direct fee and was restored on overturn. Independent order unaffected. |

## Section 18

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 18.1 | 281 | V14 | App | Verify supported destination, identity, tax steps, statements and platform-funded payment with no minimum. | Verified | Journeys 13 and 19 and HTTP rehearsal · synthetic provider verification, secure reference, statements and one-cent transfer |
| 18.2 | 283 | V14 | App | Test sale-specific holds, updates every 14 days, original 30-day limit, documented exceptions and prompt release. | Verified | Hold test · isolated sale, day 14 and 28 reviews, day 30 release and continuing reason |
| 18.3 | 285 | V14 | Ops | Accept a late report, acknowledge within five business days and preserve a reasoned second review. | Verified | Journey 39. Late request acknowledged immediately, reasoned denial, independent second review and duplicate refusal. |
| 18.4 | 287 | V14 | Ops | Document secure tax forms, withholding and undeliverable balances. Never condition payment on reduced compensation. | Verified | Operations, exceptions · safeguarded failed payment, tax form reference and verified 100 cents withholding. Gross commission preserved. Alternate delivery net 900 cents. |
| 18.5 | 289 | V15 | App | Verify full commission plus bonus at zero fee recovery. Reject fabricated referrals. Remove A4.4 from v10 paths. | Verified | Journey 20 · invalid code denied, 1100 cents earned at zero collection including five points |

## Section 19

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 19.1 | 297 | V24 | App | Test role isolation, secure changes to payout details, re-verification and incident reporting. | Verified | Journeys 1, 23, 37, exceptions and governance · isolated accounts, payout change invalidated until reverified, prior transfer retained and incident notice required. |
| 19.2 | 299 | V24 | Ops | Test restrictions, evidence, response and review for prohibited use under the existing enforcement flow. | Verified | Operations A1 · suspension, evidence, response, review and removal of the restriction with existing receipt preserved |
| 19.3 | 301 | V24 | App | Check promotional opt-in, sender and unsubscribe. Stop promptly, at most ten business days or earlier. Gate calls and texts. | Verified | Governance · promotion review required current opt-in, sender, subject, address and unsubscribe checks. Denied missing written approval or channel consent, suppressed two orders immediately and rejected stale permission. No external sending. |

## Section 20

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 20.1 | 305 | V04 | UI | Link appropriate privacy and tracking notices at collection. Keep marketing and cookie permission separate. | Verified | Pilot.test and replacement rehearsal · separate tracking prompt, skip, unauthorized POST denied and consent accepted. Local collection notice and marketing choice. Publication held. |
| 20.2 | 307 | V24 | App | Compare API, screen and CSV during launch, replacement, fresh launch and extension. Check support and fulfillment exceptions. | Verified | Journeys 16, 23 and delivery drill · verified individual fulfillment and CSV withholding at every phase, unrelated account denied |
| 20.3 | 309 | V24 | Ops | Test access restrictions, privacy requests and deletion exceptions. Document breach response and transfer prerequisites. | Verified | Operations P1 and governance · founder and creator denied, identity and retention decision required before deletion record, transfer review and incident notification. |
| 20.4 | 317 | V19 | Ops | Protect private results, negotiations, bonus terms and analytics for the stated three years after participation. | Verified | Operations C1 and governance · restricted register and documented exception. Private bonus and analytics withheld. Three-year duty survives termination. |
| 20.5 | 319 | V19 | Ops | Retain special restrictions for unreleased material, credentials, trade secrets and personal data. | Verified | Operations C1, journeys 3 and 34 · restricted records and sensitive material exceptions, temporary credential removal and expired review access denied. |
| 20.6 | 321–323 | V19 | Text | Keep confidentiality exceptions, protected reporting and the complete trade-secret notice intact. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 20.7 | 325 | V19 | App | Allow verified de-identified results only when safe from re-identification. Exclude identities and orders. | Verified | Governance and Operations C1 · unverified aggregate denied, small cohort withheld and review accepted only with documented no-identification finding. |
| 20.8 | 327 | V19 | Record | Check every affected party’s scoped B4 permission and exact separate approvals for private material. | Verified | Journey 21 · mismatched signer refused, identical signed excerpts and scope linked, either withdrawal stops authorization |
| 20.9 | 329 | V19 | Ops | Validate period, scope, pending versus paid, relationships and corrections. Withdrawal cannot affect pay or refunds. | Verified | Operations and exceptions · reviewed period, attribution, gross, withholding and net, refused unapproved use, removed inaccurate copy and preserved transfer. |

## Section 21

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 21.1 | 337 | V21 | Record | Retain ownership and rights evidence for founder assets and original creator work. | Verified | Journeys 7 and 14 · immutable founder material review by campaign and reviewer, creator rights evidence tied to author, accepted copy and approved page |
| 21.2 | 339 | V21 | Record | Track authorization by approved campaign, placement duration, wind-down and archival purpose. | Verified | Journey 14 and replacement rehearsal · archived approval by placement, separate edit permission, original referral cutoff, reasonable wind-down and limited archive terms |
| 21.3 | 341–343 | V19 | App | Require separate rights for amplification, unrelated use and material edits. Protect honest reviews. | Verified | Journeys 7, 14, 21, replacement and operations · additional placement rights, material edit authorization, separate permission and refusal of unapproved promotion. Reviews remain voluntary. |
| 21.4 | 345 | V24 | Ops | Test signed copyright notice intake, required fields, copyright contact and location evidence. | Verified | Journey 23 · restricted signature, location, authority and statutory statements required |
| 21.5 | 347 | V24 | Ops | Record removal, provider notice and signed counter-notice with the required statements. | Verified | Journey 23 · counter-notice denied before provider notice and without verified declarations, accepted with evidence |
| 21.6 | 349 | V24 | Ops | Test forwarding, 10–14 business-day restoration window, court exceptions, repeat infringement and technical measures. | Verified | Journey 23, operations and governance · forwarded counter-notice, restoration boundary, court stop, repeat and technical measures recorded. |

## Section 22

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 22.1 | 357 | V22 | App | Test both withdrawal channels, reason, acknowledgment, effective receipt and every exclusivity exception. | Verified | Journeys 22, 28 and 30 · both channels, missing acknowledgment, ordinary withdrawal, shutdown, legal and breach termination |
| 22.2 | 359 | V22 | App | Verify creator exit and retained posts. Private reports alone do not terminate participation. | Verified | Withdrawal test · private report separate from exit, keep-posts selection |
| 22.3 | 361 | V22 | Ops | Record proportional action, effective time, permitted reasons and opportunity to respond. | Verified | Operations A1 · recorded credible placement risk, limited new transactions, received response and resumed without changing existing receipts |
| 22.4 | 363 | V22 | App | Exercise 14-day no-fault notice, account closure, actual cancellation requests and advance platform closure notices. | Verified | Journey 28, operations, exceptions and governance · exact 14 days, closure with and without cancellation and advance closure notice with continuing receipt. |

## Section 23

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 23.1 | 367–371 | V22 | Record | Capture exact acknowledgment, seller handoff, protected claims, downtime notices and unused prepaid refunds. | Verified | Journey 22 and governance · acknowledgment required and retained, protected handoff, advance notice, stopped future billing and unused prepaid refund recovered once. |
| 23.2 | 373 | V22 | App | Preserve existing eligible posts and distinguish replacement pause from closure. | Verified | Journeys 14, 22 and notice expiry · retained post credit, placement stop and single replacement pause |
| 23.3 | 375 | V22 | Ops | Preserve continuing obligations and issue review decision or status within ten business days unless prohibited. | Verified | Operations H1 · support review on closure recorded a decision within ten business days. Buyer receipt remained available |
| 23.4 | 377 | V22 | Ops | Exercise planned and unexpected Stripe disconnect, replacement routing, open balances and Creator notice. | Verified | Journeys 22, 37 and exceptions · planned route, two retained orders, one notification per Creator. Unexpected disconnect required a separate route, duplicate refused. Checkout stayed closed. |

## Section 24

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 24.1 | 385 | V26 | Text | Verify protected liabilities and continued payment obligations. Exclude mandatory entitlements from caps. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 24.2 | 387–389 | V26 | Text | Preserve express promises and the limited US platform warranty disclaimer. Do not imply certified tracking. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 24.3 | 391 | V26 | Text | Check the customer cap wording, exclusions and mandatory remedies in the version shown to buyers. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 24.4 | 393 | V26 | Text | Check standard business cap, 12-month reference and covered sales debt treatment. No automatic cap on fees. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 24.5 | 395 | V26 | Ops | Document priority, exclusions, highest single applicable limit and mitigation for review. | Verified | Restricted claims drill and OPERATIONS.md · evidence, counsel, objections, responsibility and no automatic offset |

## Section 25

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 25.1 | 403 | V26 | Ops | Preserve founder claim scope and documented share. Escalate defense costs and settlements for review. | Verified | Restricted claims drill and OPERATIONS.md · evidence, counsel, objections, responsibility and no automatic offset |
| 25.2 | 405 | V26 | Ops | Limit business Creator claim intake to specified conduct and share. Exclude customer indemnity. | Verified | Restricted claims drill and OPERATIONS.md · evidence, counsel, objections, responsibility and no automatic offset |
| 25.3 | 407 | V26 | Ops | Capture notice, cooperation, defense control, consent and fault allocation in the private case record. | Verified | Restricted claims drill and OPERATIONS.md · evidence, counsel, objections, responsibility and no automatic offset |
| 25.4 | 409 | V26 | Ops | Confirm no automatic earnings offsets, poor-sales liability or liability for unaware use as supplied. | Verified | Restricted claims drill and OPERATIONS.md · evidence, counsel, objections, responsibility and no automatic offset |

## Section 26

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 26.1 | 413 | V26 | Ops | Test formal notice and ten-business-day cure when applicable. Preserve withdrawal and time-sensitive rights. | Verified | Restricted notice drill · failed delivery, retry, ten business days from evidence, independent buyer cancellation |
| 26.2 | 415 | V26 | Text | Verify customer forum and court rights without mandatory arbitration, class waiver or forced Delaware venue. | Verified | Journey 4 · served download equals immutable source, including both schedules |
| 26.3 | 417 | V26 | Text | Verify business venue language and local worker, regulatory and urgent exceptions. | Verified | Journey 4 · served download equals immutable source, including both schedules |

## Section 27

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| 27.1 | 425 | V04 | Ops | Preserve contact, support email, registered address and agent. Missing active public number blocks final publication. | Verified | Immutable section 27 and journey 36 · contact and agent retained. The phone placeholder blocks delivery. External completion remains in the release register. |
| 27.2 | 427 | V24 | Ops | Route copyright notices to the correct contact and publish only verified updates. | Verified | Governance · one local Copyright message routed to the designated support address. Operations verifies changes before publication. Public phone still withheld. |
| 27.3 | 429 | V24 | Ops | Retain business notice delivery evidence, retry failure and exclude consumer requests from formalities. | Verified | Restricted notice drill · failed delivery, retry, ten business days from evidence, independent buyer cancellation |
| 27.4 | 431 | V04 | App | Prevent document overrides of fixed rates, discount cap or floors. Keep stronger order promises and required consent. | Verified | Journeys 4, 8, 12, 17 and 18 · refused fee, floor, bonus, discount cap and rights overrides on quote and signature, rejected commission in signed price variation, honored stronger remedy and explicit buyer decision |
| 27.5 | 433 | V04 | Record | Test 30-day material notice and fresh acceptance. Preserve old agreements after refusal and distinguish formatting corrections. | Verified | Journey 35 · 30-day material notice, explicit acceptance or refusal, no new consent for formatting, retained prior agreement |
| 27.6 | 435 | V26 | Text | Preserve assignment, severability, general terms and limits of authority. Record any approved successor. | Verified | Immutable Terms and OPERATIONS.md · succession review and required consent |
| 27.7 | 437 | V21 | App | Record unavoidable events and notices. Prevent A1.1 extensions by force majeure, preserve unaffected deadlines and pay. | Verified | Journey 27 · interruption impact, alternative and resumption logged, original submission, end and agreement unchanged. Operations protects other deadlines |

## Schedule A

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| A1.1 | 445–453 | V21 | App | Test both seven-day windows, one replacement, fresh launch and founder-approved extensions. Keep the original cutoff. | Verified | May windows and launch test · original cutoff, extension approval, reset and five closure cases |
| A1.2 | 455 | V17 | App | Exercise all 32 discount combinations, pending status, tax and price floor. Keep application and Creator joining free. | Verified | Journey 12 · all combinations, pending interview, failed and changed tax, authenticated copy and one payment |
| A1.3 | 457–459 | V21 | App | Test all five refund triggers, original method, full tax, five-business-day initiation, no late revival or recharge. | Verified | May windows and launch test · original cutoff, extension approval, reset and five closure cases |
| A2.1 | 467–475 | V10 | App | Use integer currency units and separate rounding of total fee and commission. Reconcile every example and residual. | Verified | Allocation and HTTP rehearsal · direct, referred, bonus, excluded sales and cent residuals |
| A2.2 | 477–479 | V10 | App | Verify 58% referred plus bonus or 8% covered direct, never both. Confirm unrelated sales have no fee. | Verified | Allocation and HTTP rehearsal · direct, referred, bonus, excluded sales and cent residuals. V26 late-payment checked zero campaign fee and commission after the cutoff. Provider fee credits still require real verification. |
| A2.3 | 481 | V10 | App | Check $20 examples against order, founder balance, total fee, affiliate liability and retained share. | Verified | Allocation and HTTP rehearsal · direct, referred, bonus, excluded sales and cent residuals |
| A2.4 | 483–485 | V19 | App | Exercise multiple creators, 3–10 points, authorized increases only, non-stacking and no retroactive effect. | Verified | Signed bonus test and rehearsal · independent awards, replacement and cutoff |
| A3.1 | 493 | V09 | App | Exclude existing payers, invalid purchases and repeats. A genuine separately paid free conversion can qualify once. | Verified | Journeys 9, 15, 20, 24 and governance · first paid conversion of activated trial, self-code excluded, repeat with another code fee-free, simultaneous claims, prior payer and reversals. V26 pending-renewal retained the duplicate purchase guard while independent renewals continued. |
| A3.2 | 495 | V09 | App | Test code priority, last valid 30-day click, both timestamps inside the original referral window and one recipient. | Verified | Attribution test · day 13 to 16, 30 days, self, code override and exact six-month denial. V26 order-edits verified stable same-time attribution with both click orders. The late-payment scenario excluded a charge settled after cutoff. |
| A3.3 | 497 | V22 | App | Test prior credit, replacement placement, valid existing posts, mandatory promotion stop and expiry. | Verified | Journeys 9, 14, 28, replacement and governance · existing credit preserved, prior click valid during stop, new codes and clicks excluded, original cutoff enforced. |
| A4.1 | 501 | V14 | App | Clear at 168 hours, initiate within 24 hours, and correct overdue or diverted sales from original date. | Verified | Clearance and bypass drills · 168 hours, duplicate runs and original earnings date. V26 verified the stored settlement time used by clearance. Real event timing still needs comparison with provider records. |
| A4.2 | 503 | V14 | App | Resolve failures, retry within 24 hours, record notice and arrange required alternate delivery. | Verified | Journey 19 and exceptions · isolated failed route, alternate initiated on clearance, available an hour later, same transfer on replay. See Operations. |
| A4.3 | 509–526 | V15 | App | Test earliest request or fallback time, irreversibility, later success, partial refunds, disputes and reversals. | Verified | Journeys 18, 24, 25, settlement tests and main · earliest report and automatic remedy, four allocations, reversible and irreversible outcomes, cumulative credits and overturn. |

## Schedule B

| Clause | Source lines | Owner | Evidence type | Acceptance check | Local result | Evidence |
|---|---|---|---|---|---|---|
| B1 | 534–542 | V17 | Record | Save every B1 field, append UTC events through closure, preserve signed version, dated copies and six-year minimum. | Verified | Journeys 12–14 and replacement rehearsal · private retained copies, B3 counterpart, UTC placement and approval records, queued extension notice, both replacement outcomes, closure with full listing refund and unchanged agreement |
| B2 | 544–554 | V17 | Record | Require founder and Proovd signatures, quote, scope, eligibility, approved minimums, refund allocation and optional permissions. | Verified | Journeys 11–12 · approved scope, plan minimums and terms, quote, rates, optional bonus and two authenticated signers |
| B3 | 560–574 | V18 | Record | Cover every B3 field, assignment, 48-hour trigger, work context, destination, rate, notice, versions and dated acceptance copy. | Verified | Journey 13 · signed-in account, exact notice and versions, independent destination and private evaluation chronology |
| B4 | 580–608 | V19 | Record | Implement all six choices, exact excerpts, scope, separate signature, evidence, copies, non-retaliation, withdrawal and expiry. | Verified | Journey 21 and exceptions · six separate uses across parties, linked exact excerpt, unsigned rejected, scoped signed record retrieved, expiry and withdrawal stopped use, removal once, payment unchanged. |

## December 16 follow-up

The [local evidence](FINAL-REPORT.md) includes an amendment with two signatures, retention of the original customer price and signed copy, unchanged listing payment and deadlines, and independent tests of transfer availability. The test-mode account status is local engineering evidence only. The external policy, tax, payment and release checks remain open in [the register](PRODUCTION-REMAINING.md).
