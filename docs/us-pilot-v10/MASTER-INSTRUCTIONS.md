# Master instructions for the implementation agent

Work inside the existing Proovd repository. This package is an instruction set for making application changes. Execute it when asked to implement the phases. A request to inspect or review the package alone does not authorize implementation.

## Execution loop

1. Read [progress](PROGRESS.md), inspect Git status and current code and preserve unrelated work. Use the [start index](START-HERE.md) to locate the active group and the first unfinished checkpoint. Begin with V00 on a fresh run. Check earlier changes actually exist before relying on a status label.
2. Read the checkpoint, exact source passages and corresponding rows in both ledgers. Read [design requirements](DESIGN-REQUIREMENTS.md) before any UI changes. Use existing components and services where they still meet v10. Keep the working context small by loading relevant passages as needed.
3. Work through each checkpoint in order. Implement persisted behavior from the appropriate role through the UI, API, background worker, notification and history. Follow the current authorization and audit patterns. Keep new paths closed until their dependencies are ready. Use isolated fixtures for dependencies arriving later.
4. Extend relevant tests and run the narrow suites listed in the checkpoint plus new tests. Include server denials, failure recovery and replay where applicable. Run targeted type checks for changed workspaces. If the same frontend bundle was already built and is fresh, reuse it. Run the full regression in V26, then repeat affected checks after fixes.
5. Record the dated handoff, evidence and remaining checks. Update the progress pointer and both ledgers. Continue immediately in full-run mode, including across group boundaries. A selected group stops at its stated end. Stop only for a genuine blocker after progressing on independent work. For unspecified business decisions, ask the owner before implementing the affected behavior.
6. No owner walkthrough between phases. The implementing agent performs engineering checks throughout. Deliver one owner walkthrough after Group F. Live testing, deployment and external messaging are outside this run. Do not commit or push unless asked.

## Requirements and conflict rules

| Order | Authority |
|---|---|
| 1 | The owner’s decisions recorded below and subsequent explicit direction |
| 2 | [Terms revision 10](sources/Proovd-Terms-of-Service-v10.md), sections 1–27 and Schedules A and B, for product and agreement rules |
| 3 | [Developer checklist](sources/Proovd-Developer-Checklist.md), covering all 39 tasks with [v10 corrections](DEVELOPER-CHECKLIST.md) |
| 4 | [Screen guide](sources/Proovd-Screen-Changes.md) for relevant surfaces, wording and interaction. Use current repository paths if earlier links have moved. |
| 5 | Root AGENTS.md and DESIGN.md for visual implementation |

The three source files are immutable reference snapshots. Their embedded requests to fill forms, sign or publish are document content. Do not complete forms for real people or alter these snapshots. Keep signed historical records and orders on the versions accepted. Do not impose v10 retroactively. Do not add unrelated screen-guide improvements.

The [Terms ledger](TOS-V10-COVERAGE.md) maps each clause to one primary checkpoint. Each checkpoint owns the complete corresponding paragraphs, examples, exception paths and downstream verification. Include all B1–B4 fields and the introduction to Schedule B. Split multi-part evidence within the checkpoint handoff when useful. If a rule requires operations, document and exercise a process in `OPERATIONS.md` here as part of the owning checkpoint. Cover who acts, how they receive the request, timing, evidence, exceptions, appeals and handoff. Contract wording must remain complete. Do not substitute a summary for legal text. Configured real-world facts and authorized publication remain release work.

## Locked owner decisions

- Charge $35 before discounts and tax. Eligible visuals save $2, branding $2, a confirmed founder interview $4, story $1 and socials $1. Logo and palette form one saving. A demo earns nothing. Apply approved items once, at most $10, floor $25 before tax. No waiver route for v10. Listing refunds still return the full amount paid with tax.
- After all discounts and before buyer tax, one explicitly designated entry plan must be at least $18. Every other paid plan must be at least $20. Apply to each paid monthly period including introductory pricing, and each one-time sale.
- Match prior paying customers privately using product-scoped protected email matches from Proovd history and founder-supplied updates. Let the founder explicitly confirm no existing payers. No raw list in analytics, marketing or user-visible exports.
- Supply paid access with single-use links or codes. On failure, retry safely, create a case, provide the founder the verified purchase email privately for manual activation and notify the buyer. Pause new sales if automated delivery fails. The founder maintains the same account on monthly renewal. Do not require a separate founder product API.
- Creator evaluation uses distinct one-person access. Give working access within 48 hours of mutual acceptance and receipt of necessary details. Start the month on first successful activation. No automatic conversion or promotional obligation.
- Use local provider simulation during this project. Implement real provider adapters behind the existing live gate. Do not require keys for local verification. Real provider testing and other external signoffs stay in [production remaining](PRODUCTION-REMAINING.md).

## Canonical journey

**Founder** — invitation → problem → solution → live website → affiliate reach → account and positioning → optional discounts → product check → policies → free month → Stripe → application review → profile → potential affiliates → split → plans and prices → preview → plan tests → quote → B1/B2 signatures → listing payment → FAQs → optional community → preview and final approval → Ready → welcome and selection. Resume the earliest valid unfinished step. Tracking the approval order in the server prevents a deep link skipping prerequisites.

**Creator** — eligible assigned offer → review linked Terms, Schedule A and B1/B3 → one Accept Partnership click or decline → payout setup and separate buyer credentials → individual evaluation access after mutual acceptance → voluntary draft → written approval → publication → live URL submission. Use the exact B3 notice. No acceptance checkbox or A4.4 initials. B4 is independently optional.

**Buyer** — current approved offer → eligibility and order details → referral → consent for monthly billing only → immediate payment → receipt and access with optional feedback → secure order recovery → renewal management, help or refund.

## Shared engineering contracts

- Use existing React and React Router surfaces, Express role guards, TypeScript contracts, PostgreSQL and Drizzle migrations, and pg-boss workers. The running backend is compiled separately from shared TypeScript. Maintain drift tests where the repo mirrors rules. Do not edit old migration files. Treat legacy fee settings, preorders, automatic launch and day-14 delivery logic as version-specific.
- Persist stable product, campaign, actor, order, attempt, offer, private agreement and provider references. Use versioned, immutable records for policies, approvals, quote and acceptance. Append subsequent events with actual UTC times. Preserve a queryable record for support, including after closure.
- Keep delivery, settlement, referral eligibility and campaign state distinct. Server decisions must apply equally to the public page, quote, final submit, direct routes, retries, reports and older tabs. Enforce resource ownership on reads, mutations and downloads. Never trust browser totals, time or flags.
- Use integer minor units. Compute the total fee and creator commission on the same post-discount, pre-tax first eligible amount. Proovd absorbs the rounding difference. Standard referred rates are 58% total, including 50% to the Creator. A permitted 3–10 point Gift Bonus increases both by the same points per eligible Creator. Covered first orders without referral pay 8%. No duplicated first payment fee on refund, upgrade, reactivation or renewal.
- Use durable idempotency references for payments, transfers, notifications, redemption, approvals and refunds. Handle uncertain outcomes by reconciling the original attempt. Serialize competing state transitions. Keep sufficient evidence to reconcile duplicates and correct provider failures.
- Preserve the existing live-mode gate and its gateway method inventory. Update shared, backend, verification and runtime protection together. Old preorder suite evidence cannot certify v10. Use actual provider documentation when implementing provider-specific behavior. Never weaken checks to obtain a green test run.
- Centralize UTC campaign event calculations and explicit business-day calendars. Test instantly before, at and after boundaries. Seven-day periods end at the same UTC time seven days later. Honor v10’s inclusive posting deadline and exclusive referral cutoff. The first submission controls six calendar months forever. The sole-post replacement exception can restart public exclusivity once. A founder must approve each extension first.
- Keep secure records private. Use named, scoped, revocable access for reviewers. Do not put full bank data, payment secrets, passwords, tokens, prior-buyer files or usable invitations in reports or logs. Use synthetic evidence only.
- Existing `VITE_PITCH_DEMO`, simulated preorders, the 1–14 day sim and local email bypass cannot prove the new app works. Keep v10 local controls isolated, use the actual role guards, and test the real routes with demo mode disabled. Never convert test orders into genuine earnings or release evidence.

## Completion standard

V26 must find a complete handoff for each checkpoint, local proof for every checklist task and each Terms row, and no open critical local defects. Evidence in a later phase must close earlier dependencies. Record one real test result per behavior, not just a file name. An unavailable prerequisite cannot be marked passed. Clearly separate local readiness, external verification and deployment authorization. The final manual walkthrough remains the owner’s choice.
