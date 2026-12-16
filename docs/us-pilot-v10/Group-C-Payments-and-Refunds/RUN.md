# Group C · Payments and Refunds

Use the same order for settlement, holds and partial refunds. The Admin test matrix stops any failing plan.

## Start this group

```text
Implement Group C in docs/us-pilot-v10/Group-C-Payments-and-Refunds/RUN.md. Follow MASTER-INSTRUCTIONS.md and use PROGRESS.md to resume. Execute V14 through V16 in order. Complete all work and checks for this group, save evidence and stop after the group. Do not ask for routine confirmation.
```

[Master](../MASTER-INSTRUCTIONS.md) · [Progress](../PROGRESS.md) · [Tasks](../DEVELOPER-CHECKLIST.md) · [Terms](../TOS-V10-COVERAGE.md)

Prerequisite — [V13](../Group-B-Checkout-and-Access/V13-support.md). Confirm the earlier group’s outputs exist and use its handoff. Resolve missing prerequisites before enabling any dependent path.

## Order

1. [V14 · Pay each earned commission on schedule](V14-payouts.md)
2. [V15 · Reconcile refunds, disputes and unpaid fees](V15-settlement.md)
3. [V16 · Require an auditable test run for each plan](V16-test-plans.md)

## Exit

Run the focused checks specified in the checkpoint files. Resolve failures, recheck the group outcome and record any integrations that require a later phase. Do not ask the owner to test this group.

When the user started the full sequence, continue directly to [Group D](../Group-D-Agreements-and-Partnerships/RUN.md). The quoted single-group prompt above only applies when the user explicitly selected this group.
