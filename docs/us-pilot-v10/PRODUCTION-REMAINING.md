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

## Engineering work before a live pilot · 17 December 2026

All nine release items above remain open. The local walkthrough uses fictional data and reversible controls. Enabling a switch cannot turn it into a production pilot.

1. The application team must implement and verify authorized invitation, application and role changes on real accounts. In backend/src/pilot/routes.ts, new invitations and draft changes still require simulation. The normal role write path allows selected seller connection and payout onboarding operations under additional conditions. Never remove the synthetic guards to make a demo available publicly.
2. Payments engineering must finish the listing charge and refund paths in listing.ts and cases.ts and the missing worker operations outside the simulator. Reconcile the seller's charge, fee credits, renewals, cancellation, transfer and tax records against the provider. Check actual signed event time, a success received late, a success after cutoff, missing or duplicate events and retries. Confirm how to handle a cutoff falling inside a provider timestamp's second. Review any historical equal-time clicks or quotes separately. Migration 0142 gives new writes a durable sequence and cannot recover the original order of old ties.
3. Operations must complete outbound delivery and inbound support routing. The test consumer in outbox.ts requires a configured HTTPS test provider, policy approval, sender, transport and an explicitly designated PROOVD_PILOT_TEST_MAIL_TO. It excludes synthetic messages and accepts only messages intended for that address or its verified user. It processes at most ten per call and excludes rows older than 23 hours or short-lived verification and recovery messages older than five minutes. Reconcile uncertain sends and expired records manually. Verify provider receipts, suppression and failure handling before enabling delivery to any wider audience.
4. Release engineering must verify the final Linux image, migration journal, backups and rollback in the target environment. The local Docker build started on Node 22.24.0 with a disposable PostgreSQL 16 database and no provider credentials. Production-mode v10 Terms requests returned 404 as intended until publication. Both demo flags default off. Account for the large main bundle and review package deprecation warnings. Include the files in [the working tree inventory](V26-PACKAGE.txt) after review. Release the frontend and API together because checkout now groups seller and policy data and affiliate pitches use the target property.
5. The authorized publisher must supply and confirm the active business phone for §27.1 and authorize the final documents. Preserve the immutable reference and prior signed versions. Update the versioned publication, evidence and acceptance checks together.

## Before any later release

Reconcile the final revision against the running configuration and re-run affected tests. Check both successful and failed operations against provider records using redacted IDs. Preserve provider-mode distinctions in the Admin gate. A live preflight that needs a separately authorized pilot remains open until that pilot.

Monitor duplicate charges, declines, unmatched provider events, job lag, failed activations, support deadlines, listing refunds, payout holds and differences between ledger and provider. Alert the responsible role with the campaign or case reference and next deadline.

## Rollback rehearsal

On disposable data, disable new purchasing, stop new campaign starts, reconcile in-flight attempts and replay events once. Preserve existing orders, cancellation, delivery, support, authorized refunds and earned-payment obligations. Route unsettled transfers to the authorized operator if the money gate blocks them. Restore the last compatible build using the rehearsed migration path. Verify old and new order histories and reconcile before reopening.

Record the build, environment, date, owner, redacted evidence and remaining blockers for each actual verification. Never store credentials or private customer documents here.

## Provider follow-up after local verification

Keep the Lab in simulation. The separate provider adapter requires an explicitly configured HTTPS test environment, eligible connected accounts, approved policy gate and reviewed state rates in `PROOVD_PILOT_TEST_TAX_RATES`. Production and mixed simulation settings are rejected. Payments engineering must verify actual account requirements, tax records, failed authentication and retry, cancellation during reconciliation, duplicate events, direct charge routing, transfer availability and bank arrival. Keep the live gate closed pending all evidence.
