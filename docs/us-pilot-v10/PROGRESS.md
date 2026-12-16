# Implementation progress

[Start or resume](START-HERE.md) · [Task ledger](DEVELOPER-CHECKLIST.md) · [Clause ledger](TOS-V10-COVERAGE.md)

**Next checkpoint** — V00. **Initial state** — phase package prepared, application work pending. Reference revision `86c85f3`. The implementing session must check the actual working tree before editing.

Update the pointer and table at each checkpoint. Set `In progress` before editing and save a concrete handoff before moving on. Allowed statuses are `Pending`, `In progress`, `Blocked` and `Verified`. A checkpoint can pass its own tests while a cross-phase task awaits integration. Keep such tasks open in the separate ledgers.

| Checkpoint | Group | Implementation | Local result | Evidence |
|---|---|---|---|---|
| V00 | A | [Freeze the baseline and isolate v10](Group-A-Foundation-and-Onboarding/V00-foundation.md) | Pending | — |
| V01 | A | [Remove retired paths from new campaigns](Group-A-Foundation-and-Onboarding/V01-retire-legacy.md) | Pending | — |
| V02 | A | [Confirm the live website and recover the invitation](Group-A-Foundation-and-Onboarding/V02-website.md) | Pending | — |
| V03 | A | [Collect safe reviewer access or book a demo](Group-A-Foundation-and-Onboarding/V03-verification.md) | Pending | — |
| V04 | A | [Version product policies and the complete Terms](Group-A-Foundation-and-Onboarding/V04-policies.md) | Pending | — |
| V05 | A | [Explain and save the affiliate access promise](Group-A-Foundation-and-Onboarding/V05-free-month.md) | Pending | — |
| V06 | A | [Connect and verify the founder’s seller account](Group-A-Foundation-and-Onboarding/V06-connect.md) | Pending | — |
| V07 | A | [Complete the application review gate](Group-A-Foundation-and-Onboarding/V07-application-review.md) | Pending | — |
| V08 | A | [Finish the founder sequence and lock plan pricing](Group-A-Foundation-and-Onboarding/V08-plans-and-resume.md) | Pending | — |
| V09 | B | [Identify first purchases and credit one referral](Group-B-Checkout-and-Access/V09-buyer-and-referral.md) | Pending | — |
| V10 | B | [Collect an immediate payment and one correct fee](Group-B-Checkout-and-Access/V10-checkout.md) | Pending | — |
| V11 | B | [Recover payments and deliver access once](Group-B-Checkout-and-Access/V11-delivery.md) | Pending | — |
| V12 | B | [Recover purchases and stop renewals](Group-B-Checkout-and-Access/V12-orders.md) | Pending | — |
| V13 | B | [Manage cases and enforce remedy deadlines](Group-B-Checkout-and-Access/V13-support.md) | Pending | — |
| V14 | C | [Pay each earned commission on schedule](Group-C-Payments-and-Refunds/V14-payouts.md) | Pending | — |
| V15 | C | [Reconcile refunds, disputes and unpaid fees](Group-C-Payments-and-Refunds/V15-settlement.md) | Pending | — |
| V16 | C | [Require an auditable test run for each plan](Group-C-Payments-and-Refunds/V16-test-plans.md) | Pending | — |
| V17 | D | [Sign the final quote and collect one listing fee](Group-D-Agreements-and-Partnerships/V17-listing.md) | Pending | — |
| V18 | D | [Accept one partnership and deliver private access](Group-D-Agreements-and-Partnerships/V18-partnership.md) | Pending | — |
| V19 | D | [Authorize Gift Bonuses and optional publicity separately](Group-D-Agreements-and-Partnerships/V19-bonuses-and-permissions.md) | Pending | — |
| V20 | E | [Approve the exact page and record Ready](Group-E-Launch-and-Dashboards/V20-ready.md) | Pending | — |
| V21 | E | [Launch from submission and handle replacement or refund](Group-E-Launch-and-Dashboards/V21-launch.md) | Pending | — |
| V22 | E | [Enforce sale routing, withdrawal and surviving rights](Group-E-Launch-and-Dashboards/V22-withdrawal.md) | Pending | — |
| V23 | E | [Publish a purchase-ready page for a working product](Group-E-Launch-and-Dashboards/V23-public.md) | Pending | — |
| V24 | E | [Connect real dashboards, privacy and operations](Group-E-Launch-and-Dashboards/V24-dashboards.md) | Pending | — |
| V25 | F | [Provide one isolated local walkthrough](Group-F-Testing-and-Readiness/V25-local-workspace.md) | Pending | — |
| V26 | F | [Prove coverage and hand over the local build](Group-F-Testing-and-Readiness/V26-final-audit.md) | Pending | — |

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
