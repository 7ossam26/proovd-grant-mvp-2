# One final local walkthrough

Use only fictional details. The owner’s result column starts blank of engineering results. See the final report for automated checks and open items.

## Windows launcher

From the repository root in PowerShell run `.\start-pilot.cmd`. Keep its terminal open. The script uses Node, npm, a local PostgreSQL server with database creation privileges and the loopback TEST_DATABASE_URL in the root .env file. It builds the frontend with pitch demo disabled. When the local address appears open [the workspace](http://127.0.0.1:4310/lab), [health](http://127.0.0.1:4310/healthz) and [the local inbox](http://127.0.0.1:4310/lab/inbox). Stop with `.\start-pilot.cmd stop` in a second terminal. Reuse the start command after a restart. If PostgreSQL is unavailable start the local service first. A port conflict requires stopping the previous local instance. State is retained in a dedicated randomly named database. Keep the local state file in %LOCALAPPDATA%\.proovd-pilot private. Do not share this loopback server.

- **New invitation** creates a fresh fictional seller. Use the latest invitation for that seller in the local inbox, choose a disposable password and retrieve the verification code there. Use **Resume current founder** while that session is active. The account button labeled founder is for prebuilt examples. The admin button opens review for the selected campaign. The initial policy proposal is filled for seeded invitations. For a custom invitation, choose **Invite a founder** then complete the policy form as Admin.
- **Profile example** opens at picture selection for the founder. Choose an avatar and confirm, then use Change Picture to try another. **Plans example** opens the plan editor. Enter a price, switch plans, and return to check that the draft remains.
- **Paid example**, **Ready example** and **Live example** each create an independent new campaign through the local application routes. Create another example to reset a scenario without erasing earlier orders. Use one browser profile per participant. Select admin, founder, ari, noor or other on the same campaign. Other is an unrelated founder. A new buyer button starts a separate local purchase session. Use Resume buyer to return to it. The account buttons perform a fresh password sign-in for local fixture accounts.
- Test with a unique buyer at example.org in NY. Use past@example.org to exercise the prior payer exclusion. The seeded offers are Entry for $18 once and Plus for $20 monthly. Ari and Noor are eligible affiliates. Read their codes in their private pages, then use the buyer link with the ref query in a separate profile. Choose **Remember Referral** to keep a click, or **Skip** to continue without storing it. Try entering an eligible code at checkout. Go to Management for changes, gifts, cases and agreements.
- Use **Clock and provider outcomes** on that campaign. Advance by an interval or choose a boundary and Before, Exact or After. You may also enter a later ISO UTC timestamp. Apply runs due jobs. Queue worker exercises the same handlers via pg-boss. The clock never rewinds. Use another example to repeat the scenario. For a scheduled product demo advance to its booked slot before recording a completed observation. For delivery failure choose Broken, then Working and apply to retry. Use tax 825 for 8.25% and 0 for the examples. No payment or notification leaves the simulator. External product links are fictional. Do not enter real data.

### Extra local checks

The December 17 regression checks use new fictional campaigns. Run these one at a time with the local workspace running.

- Run `node tools/pilot-rehearsal.mjs order-edits` to verify the complete Terms response and download, 16 plan changes, the saved plan and price on reload, click order and code priority.
- Run `node tools/pilot-rehearsal.mjs pending-renewal` to block a duplicate purchase while two renewals and a refund proceed. Replaying the same clock must leave exactly two renewal attempts and one posted refund.
- Run `node tools/pilot-rehearsal.mjs late-payment` to verify a payment that succeeds after the cutoff uses its actual payment time and generates no commission or platform fee.


- **Single post example** starts with one live placement by Ari. Noor still needs individual access. Advance to the 48-hour deadline to check reminders. Remove the only post to enter replacement. Check that the buyer page closes and existing orders remain accessible. Try the exact replacement deadline for a new approved submission. Use a second example and advance past the deadline for the listing refund.
- For scripted checks with the Lab running, use `node tools/pilot-rehearsal.mjs` for the main path, `node tools/pilot-rehearsal.mjs operations` for support and rights cases, or `node tools/pilot-rehearsal.mjs replacement` for dated agreements and both replacement outcomes. Use `node tools/pilot-rehearsal.mjs exceptions` for invalid credit, payment corrections, alternate payouts, reminders and publicity. Use `node tools/pilot-rehearsal.mjs governance` for restricted reviews, copyright and shutdown. Run one at a time. Each creates its own fictional examples and advances their clocks.

- With an unclaimed example, select **admin**, **Resend invitation** and **Send New Link**. Use the newest invitation in the local inbox. Check that the old link fails and the new link resumes saved answers. Do this before account creation.
- Choose **Policy example** and open founder. Choose **Edit policies** to correct the terms address, try each refund arrangement and review sections 7 and 8 for the unpublished option. Editing a field clears acceptance. After confirming, choose **Review product policies** to correct the details before application review.
- Choose **Plan checks example**, then **admin** for that campaign. Open Entry and review the failed support check. Select Pass for access and support after correcting the issue, record evidence and use **Run Plan Tests**. Confirm Plus stays passed and both plans match the current offer.

- After plan tests, sign the offer. Before paying, open **Request Review** in Management and explain what changed. Check that the listing payment waits. In the assigned Admin account choose **Reopen plans**. Edit, preview and retest the plans, then obtain both signatures again. Compare the previous agreement with the new one. A payment already in progress must be reconciled separately.
- In a Live example’s **Clock and provider outcomes**, use **Live example for this product** to start again for the same seller and product. Use the first campaign’s purchase email. A paid order on that product must not attract another fee. For an independent history use the top-level **Live example**.
- Open **Management** on the Admin screen. Choose **Find an order** with the order reference, then the receipt, email intake or case action. For a disputed payment use **Review a payment** with the payment ID from Sales. Save a restricted reference. Check the affected participant can object and an Admin can overturn the finding. The original payment remains visible.
- For a protected payout advance seven days with **Sent**, advance another hour with **Irreversible**, then another hour before the refund request. Choose **Available** or **Failed** on the next advance. Use another campaign to exercise the other outcome. Use **Available** before reporting to test an already credited transfer.
- To exercise a collection failure choose a new Live example, then select **Short $1** under collection and set tax to zero. Apply and buy Entry using a new email without a referral. In Admin, find the invoice for one dollar. Choose Retest with zero cents and a note. The first attempt must fail. Choose **Full fee** in the workspace and apply. Retry the same invoice. The matrix should pass and checkout should reopen. The original dollar remains due until settled, waived or reconciled against a refund.
- For a paid example open **Management** and use **Campaign dates** next to the agreement. The dates download is separate from the original signed record. Recheck it after an approved extension. On a creator account, use the private trial section to see the same dates with individual activation history.
- In Admin, open a restricted **Promotion review** case. Use **Check email** with the order reference of a buyer who chose product updates. Record the fictional sender and opt-out checks. Unsubscribe on the receipt and repeat the review. It should refuse that order. **Check call or text** needs both separate approval and consent. **Withhold promotion** ends the review without sending anything.
- For a restricted case, sign in as the assigned Admin. Use fictional evidence references only. Record removal and provider notice before entering a counter-notice. Confirm the statements before saving it and check the restoration deadline. Never use a live address or send a notice.
- The optional engineering command `node tools/pilot-rehearsal.mjs` creates new synthetic campaigns. It advances their clocks, makes test purchases, checks the responses against local PostgreSQL and leaves the records available. It does not change the owner result column.

## Prepare once

Start the isolated v10 environment. Confirm the local indicator and health check. Use separate browser profiles or isolated sessions for Admin, Founder, Affiliate and Buyer. Open the local inbox and simulated clock. Keep a second affiliate and another unrelated account available for privacy checks.

The seed should offer a fresh journey and copies of key states so the failure scenarios never destroy the successful journey. Use fictional names and addresses. Keep a $20 monthly plan and an $18 one-time entry plan, two different eligible affiliates, a previous paying customer and a second campaign for the same product. For the reference amounts use no tax and no processing costs. Repeat one purchase with simulated tax separately.

## Main journey

| Step | Action | Expected result | Result |
|---|---|---|---|
| 01 | As Admin prepare a founder, terms, refund arrangement, live domain, distinct followers and estimated affiliate count. Open the invitation. | Correct name, product, problem and solution. Browser refresh keeps confirmed answers. | Pending |
| 02 | Correct the URL, add another domain and confirm authority. Continue through account verification using the local inbox. | Reach shows the follower estimate once. The account owns its saved work and resumes privately. | Pending |
| 03 | Submit visuals, logo and colors, interview, story and socials. Book a separate product demo. | Savings total $10 when approved. Branding counts once. Demo adds $0. | Pending |
| 04 | Correct one policy link. Confirm seller terms, minimum protection and affiliate allowance. | The right version is saved. A code is never requested at this setup step. | Pending |
| 05 | Simulate a pending seller account, then enable all checks. As Admin request a specific fix, resubmit and approve. | Profile stays locked until approval. No listing amount has been charged. | Pending |
| 06 | Review matches and fee split. Set entry price $17.99 and another plan $19.99. Correct to $18 and $20. | Invalid prices fail even after discounts. Monthly and one-time previews match saved data. | Pending |
| 07 | Import previous paying emails privately and load single-use buyer links. Fail one plan test and correct it. | Failed checks block payment. Retesting records the corrected version and two zero-fee monthly renewals. | Pending |
| 08 | Review quote, sign as founder and authorized Proovd representative, then pay the simulated listing fee. Refresh during payment. | The fee is $25 before tax. One receipt, two dated copies and a seven-day setup deadline. | Pending |
| 09 | Finish FAQs and private community. Submit, return a section, correct and approve. | Approved saved version becomes Ready. A fresh seven-day posting deadline appears even without a match. | Pending |
| 10 | Select two partners. As each affiliate read the linked records, accept once and decline optional publicity. | Correct one-click notice, no checkbox, private copies, separate payout setup and buyer credentials. | Pending |
| 11 | Deliver private evaluation access. Activate one account and leave the other unused. | The deadline starts with both acceptances and required details. Only activated access starts its free month. No required post. | Pending |
| 12 | Submit a draft, obtain written approval, publish, then submit its public URL. Delay staff verification. | Submission opens checkout and starts 14 days and six calendar months. No earlier event starts either. | Pending |
| 13 | Click one affiliate link and apply the other affiliate’s valid code. Remove it, then try an invalid code. | Valid code wins. The last valid click survives removal or invalid entry. Only one affiliate gets credit. | Pending |
| 14 | Buy the monthly plan with no phone. Try without consent, then accept and pay. Skip feedback. | Separate monthly consent is required. One $20 charge, one receipt and immediate access. No buyer is hidden for skipping. | Pending |
| 15 | Verify founder, Admin and affiliate numbers and download the customer CSV. | $8.40 founder, $10 affiliate, $1.60 Proovd. Total fee $11.60. No customer email in general list or CSV. | Pending |
| 16 | Give one affiliate five bonus points, the other three. Repeat a new first purchase for the first affiliate. | New sale splits $7.40, $11 and $1.60. First order remains unchanged. No stacking. | Pending |
| 17 | Advance 168 hours and run due jobs, then mark the payment sent and later available. | Initiation within 24 hours of clearance. Availability and bank arrival remain distinct. Duplicate workers send once. | Pending |
| 18 | Run two renewals and cancel through the receipt. Replay a prior failed renewal. | Same account, no campaign fee, no new access code, no unintended restart. Paid-through date and confirmation visible. | Pending |
| 19 | Use Find my purchase for valid and unknown emails. Expire one link, request a new one and reopen after archive. | Same response for both addresses. Only the verified buyer can see their own orders and help. | Pending |
| 20 | As another account try opening the receipt, draft, trial code and Admin case. | All private data remains inaccessible. | Pending |

## Use a fresh scenario for each exception

| Scenario | Action | Expected result |
|---|---|---|
| Setup or post expires | Advance past payment + seven days without Ready, then repeat after Ready with no post. | Each campaign closes once. Full listing fee and tax submitted to original method within five business days. Late links do nothing. |
| Sole post removed | Remove the first qualifying post before any second post goes live. Submit a valid replacement within seven days. | Immediate pause and founder direct sales allowed. Fresh 14 days on replacement, original referral end and email restrictions preserved. |
| Replacement failure | Advance past replacement deadline or separately remove one of two live posts. | Missed deadline closes and refunds. Removing one while another remains does not reset launch. |
| Extension | Propose an extension and check before and after explicit founder approval. | Only approved extra days change public end, routing and email access. Other clocks stay fixed. |
| Withdrawal | Withdraw once before launch and once during continued sales. | Prelaunch full refund. Live withdrawal preserves remaining exclusivity, existing orders, eligible credit and support. |
| Referral-only | Without extension click an approved link on day 16 and pay. Try an unrelated direct sale and a payment exactly at six months. | First referral qualifies. Unrelated direct sale carries no fee. At cutoff no new referral credit. |
| Prior payer | Buy with a previous customer email in another campaign for the same product. | No second qualifying fee or commission. Unrelated products remain independent. |
| Uncertain checkout | Drop the success response and refresh. Separately try a stale paused tab. | Original order recovered once. Paused tab cannot initiate payment. |
| Failed delivery | Fail link activation, retry, and activate manually through the verified purchase email. Exhaust the final code. | One case and one order. Founder confirms activation. New sales pause if stock unavailable. |
| Automatic remedy | Report major failure on time and leave unresolved through three business days. | Full affected payment with tax due automatically, initiation by next business day. Other approved refunds use their own deadline. |
| Support | Contact both parties, reassign, resend and write a private note. | Earliest time survives. Only the intended message reaches the buyer. |
| Hold | Hold one payment, advance through days 14, 28 and 30 and reopen the same issue. | Reviews recorded, unrelated sales paid, release unless lawful continuing reason, no new 30-day window. |
| Diverted sale | Verify a referred paid bypass with no founder recovery. | Affiliate still earns full commission and bonus. Only verified shortfall is billed. |
| Privacy | Check general list and CSV during pause, restart, extension and actual end. | Email stays hidden until actual end. Only authorized details released. Marketing still requires separate permission. |
| Policy change | Change published terms after purchase, reject a material amendment, decline publicity. | Old order keeps original terms. No implied acceptance or loss of earned payment. |

## Verify the money

Use separate $20 referred first sales with no bonus for these examples. Check the buyer refund independently of the founder fee credit.

| Scenario | Buyer refund | Proovd credits founder | Affiliate keeps | Founder net refund cost |
|---|---:|---:|---:|---:|
| Full, unprotected | $20 | $11.60 | $0 | $8.40 |
| Full, protected | $20 | $1.60 | $10 | $18.40 |
| Half, unprotected | $10 | $5.80 | $5 | $4.20 |
| Half, protected | $10 | $0.80 | $10 | $9.20 |

Also try a transfer irreversible at first request that later succeeds, then one that fails. Only the successful qualifying transfer is protected. Check a direct $20 first payment leaves the founder $18.40 before costs. The tax example must not inflate the campaign fee.

Record failed step, role, scenario, expected and actual behavior, and a redacted screenshot. Do not paste private links, addresses or account credentials into evidence. The engineering rehearsal and your own manual results must stay separate.

## Saved December 16 examples

Use Paper Kite 1278 with the Lab inbox for the invitation. Open Founder on 76f9 for profile selection, 645e for Plans or 212f for a fresh live campaign. Use 987d to inspect a reviewed price change. Its two customers paid $20 and $21. In Management compare the previous agreement, current agreement and original listing receipt. Open Preview campaign, then open the public campaign in a separate buyer session. Both should show $21 for Plus. Only the buyer may purchase.
