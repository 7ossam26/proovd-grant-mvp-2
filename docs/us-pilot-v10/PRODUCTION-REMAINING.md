# Production release register

**Live release is deferred.** Complete as much of the real code and local testing as possible without external provider operations. Keep the existing production gate closed. This file tracks evidence required beyond the local engineering result. Never check an item solely because a local simulation passed.

| Item | Responsible role | Required evidence | Status |
|---|---|---|---|
| Real Stripe test-mode run | Payments engineer | Actual test seller and affiliate setup, verified webhooks, listing fee, direct first payments, authentication, two fee-free renewals per monthly plan, cancellations, refunds, application-fee credits, transfer outcomes and human ledger reconciliation | Deferred |
| Seller and payment routing | Payments owner | Eligibility, correct account, loss responsibility, permissions, direct charge route, connected-account state changes, supported payout and real transfer capability | Deferred |
| Actual product checks | Reviewer and founder | Each advertised feature verified on the live product, real access inventory, support and failure recovery for each plan, private test access closed | Deferred |
| Tax and geography | Authorized business and tax owners | Supported US locations, location-specific eligibility, tax ownership, registrations, exemptions, no double collection, business-day holidays, secure tax forms and reporting | Deferred |
| Legal and policy publication | Authorized publisher | Active business phone replacing the placeholder in §27.1 in an approved publication copy, correct copyright contact, required policy set and notices, exact final versions, accepted forms and retention | Deferred |
| Service integrations | Operations | Production email, cancellation and refund inbox intake, sender authentication, calendar, secure storage, evidence retention, support coverage and creator verification | Deferred |
| Deployment configuration | Release engineer | Separate credentials and webhook endpoints, demo disabled, synthetic routes excluded, production build and migration rehearsal, backups and restore procedure | Deferred |
| Readiness controls | Release owner | Current app gate conditions, actual pilot campaign, reconciliation, test and live separation, monitoring and rollback owners and verified preflight | Deferred |
| Live pilot | Authorized operator | Separate authorization, limited deployment, payment and webhook monitoring, incident trail and rollback readiness | Deferred |

## Before any later release

Reconcile the final revision against the running configuration and re-run affected tests. Check both successful and failed operations against provider records using redacted IDs. Preserve provider-mode distinctions in the Admin gate. A live preflight that needs a separately authorized pilot remains open until that pilot.

Monitor duplicate charges, declines, unmatched provider events, job lag, failed activations, support deadlines, listing refunds, payout holds and differences between ledger and provider. Alert the responsible role with the campaign or case reference and next deadline.

## Rollback rehearsal

On disposable data, disable new purchasing, stop new campaign starts, reconcile in-flight attempts and replay events once. Preserve existing orders, cancellation, delivery, support, authorized refunds and earned-payment obligations. Route unsettled transfers to the authorized operator if the money gate blocks them. Restore the last compatible build using the rehearsed migration path. Verify old and new order histories and reconcile before reopening.

Record the build, environment, date, owner, redacted evidence and remaining blockers for each actual verification. Never store credentials or private customer documents here.
