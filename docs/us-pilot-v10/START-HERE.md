# Proovd v10 • Start here

**One prompt starts all six groups.** The 27 checkpoints keep progress recoverable. Use the existing app repository in Codex with editing enabled. My suggested setting is **GPT-6.3 Astra, High**. The prompts are usable with other coding models.

## Run everything

Paste this in a Codex chat opened at the repository root.

```text
Implement docs/us-pilot-v10/START-HERE.md in full. Read MASTER-INSTRUCTIONS.md and PROGRESS.md in that folder. Start at the first unfinished checkpoint and work through Groups A–F in order. Implement the app, run focused checks, fix failures and record evidence as you go. Continue across group boundaries without routine approval. Ask only for a missing business rule that changes behavior. Use local simulations, leave real Stripe testing and deployment for later, and finish with the local walkthrough and honest readiness report.
```

## Resume an interrupted run

```text
Resume docs/us-pilot-v10/START-HERE.md in full. Verify the last handoff in PROGRESS.md against the current code and continue from the first unfinished checkpoint through V26. Preserve user changes and completed work.
```

A prompt directs an active coding session. It does not start a background worker or guarantee uninterrupted execution. A new session can continue from saved evidence. Do not run overlapping groups against the same workspace.

## Run a single group instead

Open the relevant group and copy its prompt. Start with A unless prerequisites already pass.

| Group | Checkpoints | Main result |
|---|---|---|
| [A · Foundation and Onboarding](Group-A-Foundation-and-Onboarding/RUN.md) | V00–V08 | An invited founder can save, resume, pass review and prepare a priced offer. Legacy signed campaigns retain their own behavior. |
| [B · Checkout and Access](Group-B-Checkout-and-Access/RUN.md) | V09–V13 | A buyer can pay once, recover an interrupted order, access the product, cancel and request help in an isolated campaign. |
| [C · Payments and Refunds](Group-C-Payments-and-Refunds/RUN.md) | V14–V16 | Use the same order for settlement, holds and partial refunds. The Admin test matrix stops any failing plan. |
| [D · Agreements and Partnerships](Group-D-Agreements-and-Partnerships/RUN.md) | V17–V19 | Both parties receive dated copies. A simulated listing payment starts the setup deadline. Eligible matched creators receive individual access. |
| [E · Launch and Dashboards](Group-E-Launch-and-Dashboards/RUN.md) | V20–V24 | An approved campaign can launch, pause, restart once, expire and keep supporting orders. Every role sees the correct totals and permissions. |
| [F · Testing and Readiness](Group-F-Testing-and-Readiness/RUN.md) | V25–V26 | Finish the isolated walkthrough, run the full regression once, repair failures, audit coverage and issue a truthful handoff. Keep live charges disabled. |

## Follow the work

- [Execution rules and decisions](MASTER-INSTRUCTIONS.md) · [Design requirements](DESIGN-REQUIREMENTS.md)
- [Checkpoint status](PROGRESS.md) · [39 developer tasks](DEVELOPER-CHECKLIST.md) · [Full Terms coverage](TOS-V10-COVERAGE.md)
- [One final manual walkthrough](FINAL-MANUAL-TEST.md) · [Remaining release work](PRODUCTION-REMAINING.md)

## Check the package

Run these commands from the repository root. The checker reads the package and never changes application data.

| Command | When to use it |
|---|---|
| `node docs/us-pilot-v10/verify.mjs --baseline` | Before V00. Also checks that original code entry points and named test files exist. |
| `node docs/us-pilot-v10/verify.mjs` | During the work. Checks source versions, cross-references, owners, design prompts and progress counts. |
| `node docs/us-pilot-v10/verify.mjs --local-complete` | End of V26 only. Rejects unfinished records and missing evidence fields. |

Application tests run during implementation. A passing package check alone cannot establish that the application works or is ready for live payments.
