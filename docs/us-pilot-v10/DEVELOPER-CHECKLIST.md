# Developer checklist • US pilot v10

[Original four pages](sources/Proovd-Developer-Checklist.md) · [Screen guide](sources/Proovd-Screen-Changes.md) · [Terms matrix](TOS-V10-COVERAGE.md) · [Progress](PROGRESS.md)

Read the original task by line, then use the corrected acceptance check here. Task IDs and screen IDs are separate namespaces. V10 decides conflicts, including the plain-English examples on the fourth page. The owner implements the task. V26 verifies it across dependent screens. Preserve the original document unchanged.

Use `Pending`, `In progress`, `Blocked` or `Verified` for local status. Give a test or evidence path per row and record any external dependency in [the release register](PRODUCTION-REMAINING.md). A local pass never certifies a provider run.

## Setup and screens

| Task | Source line | Original task | Owner | Required local proof under v10 | Local result | Evidence |
|---|---|---|---|---|---|---|
| S01 | 19 | Confirm the live website | V02 | Open or replace site, add alternate domains and authorize each change. Save and resume at reach. | Pending | — |
| S02 | 20 | Verify the product | V03 | Exercise private temporary account and separate live demo. Restrict instructions, end test access and never discount a demo. | Pending | — |
| S03 | 21 | Confirm the policies | V04 | Edit wrong terms in place, test three refund arrangements and require separate minimum protection in every path. | Pending | — |
| S04 | 22 | Save the confirmed versions | V04 | Freeze exact text, links, choice, identity, time and versions. Editing requires confirmation. Check V10, V11 and V17 read the original snapshot. | Pending | — |
| S05 | 23 | Review the application | V07 | Run tests concurrently with setup. Block profile until approval. Check field-specific corrections, decline and skipped wait. | Pending | — |
| S06 | 31 | Reorder founder setup | V08 | Walk invitation to matching with reloads through V20. Plans precede tests, quote, signatures and payment. No zero-fee route. | Pending | — |
| S07 | 32 | Explain the free month | V05 | Test estimated headcount, custom units, unlimited choice and animated three-method guidance without collecting codes. | Pending | — |
| S08 | 33 | Retire old offers | V01 | Try obsolete UI links, APIs and jobs for v10. Earlier signed obligations still run on their own rules. | Pending | — |
| S09 | 61 | Give access after both accept | V18 | Provide private working access within 48 hours of mutual acceptance and receipt of needed details. Test activation and month-end clamp. | Pending | — |
| S10 | 62 | Accept the partnership | V18 | Replace the checkbox with the exact B3 notice, links and one click. Preserve acceptance copy and separate B4. No A4.4. | Pending | — |
| S11 | 63 | Approve the draft first | V21 | Approve before publishing. Record submission and review separately. Check versions, disclosures, reposts and material changes. | Pending | — |
| S12 | 71 | Wait up to seven days | V20 | Check seven days from payment to Ready and seven more from Ready to submission. No wait for matches or access. | Pending | — |
| S13 | 72 | Start and extend the launch | V21 | Test 14 days, one replacement reset, approval of every extension and fixed six-month cutoff. Review cannot move launch. | Pending | — |
| S14 | 74 | Confirm withdrawal | V22 | Record both channels and exact wording. End new placements but preserve remaining exclusivity if selling continues, subject to exceptions. | Pending | — |
| S15 | 82 | Show what was tested | V23 | Verified claims only, disclose incentives, deny stale charges and keep help available. | Pending | — |
| S16 | 83 | Remove funding and comments | V23 | Remove funding, reservations, future charges and public comments in every path. Keep private feedback. | Pending | — |
| S17 | 84 | Optional questions above access | V11 | Leave feedback empty or reopen it. Check receipt, access, inclusion in V24 and private community eligibility. | Pending | — |
| S18 | 85 | Find my purchase | V12 | Test identical lookup messages, authorized receipts, short-lived link renewal and archived orders. | Pending | — |
| S19 | 86 | Admin handles a case | V13 | Verify lookup, private notes, a case owner, earliest receipt, resend log, escalation and deadlines. | Pending | — |
| S20 | 87 | Customers and exports | V24 | Compare all paying buyers across API, list and CSV. Hide addresses through pause, fresh launch and extensions. | Pending | — |

## Payments and orders

| Task | Source line | Original task | Owner | Required local proof under v10 | Local result | Evidence |
|---|---|---|---|---|---|---|
| P01 | 41 | Connect Stripe | V06 | Connect or create, verify required status and tax owner. Reject seller loss mismatch. No listing charge. | Pending | — |
| P02 | 42 | Test every plan | V16 | Record each plan’s test results, including retries, attribution, refunds, cancellation, access and two monthly renewals. Real Stripe evidence remains external. | Pending | — |
| P03 | 43 | Record the agreement | V17 | Sign B1/B2 with Schedule A after quote. Verify V18 acceptance of Terms, A, B1 and B3 in one click and dated copies retained at least six years. | Pending | — |
| P04 | 44 | Show the listing total | V17 | Check all five approved discounts, $10 cap, $25 floor and tax. Remove v10 waiver. Recover the same receipt. | Pending | — |
| P05 | 45 | Refund a listing | V21 | Test withdrawal before launch, other prelaunch closure and missed Ready, posting or replacement deadlines. Full refund including tax within five business days. | Pending | — |
| P06 | 112 | Charge now | V10 | Check age, supported location, seller, policy, limits, total, optional phone and separate monthly consent before billing details. | Pending | — |
| P07 | 73 | Route each sale | V22 | Exercise direct, covered, pause, replacement, extension, referral-only and archived states. Reconcile existing orders. | Pending | — |
| P08 | 113 | Credit one affiliate | V09 | Valid product code overrides last eligible 30-day click. Invalid or removed code preserves it. Check both timestamps and abuse exclusions. | Pending | — |
| P09 | 114 | Charge one fee | V10 | Deduct one direct-charge fee on first genuine paid purchase per product. Check past buyers, failed attempts, concurrent requests and fee-free renewals. | Pending | — |
| P10 | 115 | Recover an interrupted order | V11 | Resolve unknown payment before retry. Deliver once and recover activation separately. Never recharge after success. | Pending | — |
| P11 | 123 | Gift Bonus | V19 | Authorize multiple affiliates independently, 3–10 points each. Check permission, time, cost, replacement and no stacking. | Pending | — |
| P12 | 124 | Set up payouts | V14 | Test eligibility, supported payout setup, tax records and distinct sent, available and bank statuses. | Pending | — |
| P13 | 125 | Pay the affiliate | V14 | Test 168-hour clearance, 24-hour initiation and retry, 14-day reviews and protected 30-day hold limit. | Pending | — |
| P14 | 126 | Recover a missing fee | V15 | Pause faulty checkout, retest and bill verified shortfall only. Pay full verified commission and bonus regardless of recovery. | Pending | — |
| P15 | 134 | Cancel or request a refund | V12 | Check earliest clear cancellation and confirmation, paid-through access, incorrect later renewal refund and retry prevention. | Pending | — |
| P16 | 135 | Set refund deadlines | V13 | Seven-day reporting and up to three business days to fix. A qualifying unresolved failure becomes due automatically. Initiate by next business day. | Pending | — |
| P17 | 136 | Refund before payout | V15 | Unprotected full $20 refund credits $11.60 to founder and removes $10 commission. Release if denied. | Pending | — |
| P18 | 137 | Refund after payout | V15 | Protected full refund credits $1.60. Include a prior irreversible transfer that later succeeds. Prevent double collection. | Pending | — |
| P19 | 138 | Partial refunds and disputes | V15 | Half refunds credit $5.80 or $0.80. Deduplicate adjustments. Separate disputes, fraud and errors and restore overturned corrections. | Pending | — |
