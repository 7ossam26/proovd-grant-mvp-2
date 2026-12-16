**Proovd** · US PILOT / 16 DEC 2026

# Screen changes

What founders, affiliates, buyers and staff see at each step.

## Find a screen

Select a topic to open its page.

| Area | Topic | Page |
|---|---|---:|
| **Founder setup** | [Invitation, website and first answers](#invitation-website-and-first-answers) | 02 |
|  | [Optional listing discounts](#optional-listing-discounts) | 03 |
|  | [Product check and policy confirmation](#product-check-and-policy-confirmation) | 04 |
|  | [Free month, Stripe and application review](#free-month-stripe-and-application-review) | 05 |
|  | [Founder profile, matches and plans](#founder-profile-matches-and-plans) | 06 |
|  | [Plan tests, agreement and listing payment](#plan-tests-agreement-and-listing-payment) | 07 |
|  | [FAQs, community and final page approval](#faqs-community-and-final-page-approval) | 08 |
|  | [Welcome, partner choices and launch](#welcome-partner-choices-and-launch) | 09 |
| **Founder dashboard** | [Partners, sales and earnings](#partners-sales-and-earnings) | 10 |
|  | [Customers and campaign settings](#customers-and-campaign-settings) | 11 |
|  | [Withdrawal and existing orders](#withdrawal-and-existing-orders) | 12 |
| **Affiliate** | [Invitation and partnership terms](#invitation-and-partnership-terms) | 13 |
|  | [Private access, payouts and live posts](#private-access-payouts-and-live-posts) | 14 |
|  | [Campaign tools and payment history](#campaign-tools-and-payment-history) | 15 |
| **Public campaign** | [What a buyer can see and buy](#what-a-buyer-can-see-and-buy) | 16 |
| **Buyers** | [Checkout and referral credit](#checkout-and-referral-credit) | 17 |
|  | [Payment result and order access](#payment-result-and-order-access) | 18 |
|  | [Subscriptions, refunds and help](#subscriptions-refunds-and-help) | 19 |
| **Payment operations** | [Fees, transfers and missing credit](#fees-transfers-and-missing-credit) | 20 |
|  | [Refunds and missing fees](#refunds-and-missing-fees) | 21 |
| **Admin** | [Founder and affiliate records](#founder-and-affiliate-records) | 22 |
|  | [Readiness, launch and extensions](#readiness-launch-and-extensions) | 23 |
|  | [Order help, records and notifications](#order-help-records-and-notifications) | 24 |
| **Retired screens** | [Old paths and saved links](#old-paths-and-saved-links) | 25 |

### Using this guide

Screen IDs appear on the left. The developer checklist has its own task IDs and points to these page numbers.  
A linked filename opens the relevant source file. Text in brackets stands for live product or customer data.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Invitation, website and first answers

Confirm the product and its live website before showing estimated reach. Save the founder’s answers as they go.

### F01 · Handwriting on the invitation

[`scribble-invitation.js`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/scribble-invitation.js)

Start with the founder and product names saved by Admin. Write “Every great company starts as an idea on…” over the napkin, notebook and whiteboard. Finish with “[Name], you got [Product] off the ground.” Add “Now let’s help it grow.” underneath. Show the ending immediately when motion is off.

### F02 · Accept the invitation

[`scribble-invitation.js`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/scribble-invitation.js)

Keep the personalized card and “Accept Invite”. Open the saved problem for this product. If the founder has already started, resume their own first unfinished step without losing earlier answers.

### F03 · Confirm the problem

[`ConfirmAnswer.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ConfirmAnswer.tsx)

Show “This is how we understood the problem” above Admin’s draft. Let the founder edit it in place. “Confirm Problem” saves their latest wording for the application and staff, then opens the solution.

### F04 · Confirm the solution

[`ConfirmAnswer.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ConfirmAnswer.tsx)

Show “This is how we understood your solution”. Allow the same edits and keep them visible if saving fails. “Confirm Solution” opens the live website check. If the founder came back to edit an answer, return to Positioning.

### F10 · Confirm this is your live website

Prefill the main URL. Let the founder open it, replace it and add any other domains they use for this product. Confirm that they own the site or are authorized to sell there. Save the domains and confirm any changes again. Continue to See Affiliate Reach.

### F05 · See Affiliate Reach

[`ReachStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ReachStep.tsx)

On the rotating phones, show “We think we can get affiliates with [count] combined followers to share [Product].” Count each relevant profile once. Audiences can overlap. Hide a missing estimate. Show no guarantee of posts, views or sales.

### F06 · Save progress by email

[`EmailStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/EmailStep.tsx)

Show the email field and “Confirm email”. Send the verification code to that address. Let the founder fix a typo and return to this same invitation.

### F07 · Verify the email

[`CodeStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CodeStep.tsx)

Ask for the six-digit code. Keep Resend and show an incorrect or expired code next to the field. Existing account holders can sign in to their own account.

### F08 · Create the account

[`DraftPasswordStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/DraftPasswordStep.tsx)

Keep “Don’t lose your progress!” and the password checks. Link the draft to the verified account once. On return, continue at the first incomplete step.

### F09 · Positioning

[`PositioningStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/PositioningStep.tsx)

Ask “What do people use today, and why would they switch?” Accept typing or a recording with an editable transcript. Let the founder revisit either earlier answer and keep all three. Flag a missing answer. Continue to Visuals.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Optional listing discounts

Offer these steps right after the founder explains why customers would switch. Skipping an item leaves its saving out of the total.

### F11 · Show the product in action

[`VisualsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/VisualsStep.tsx)

Use “Show [Product] in action.” Keep file uploads and Add by link. Let the founder preview, remove or retry each item. Use only material approved for public use on the page or in the affiliate kit. Keep private test instructions out of both.

### F12 · Upload the logo

[`BrandingStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/BrandingStep.tsx)

Let the founder upload a logo or enter its link, see the saved image and replace or remove it. Continue to the color picker. Count the logo and colors together as one branding discount.

### F13 · Choose the brand colors

[`ColorStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ColorStep.tsx)

Start with “Show us your colors!” Keep the existing solid colors, gradients and color values. Carry the saved palette into the page editor. Do not give a second discount for choosing colors.

### F14 · Book the founder interview

[`InterviewStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/InterviewStep.tsx)

Show “Book your quick interview”, the meeting service, available slots, local time, time zone and duration. Keep Skip. Save the chosen slot. Show the booking status and whether the discount is earned. Booking a product demo does not earn this saving.

### F15 · Tell the founder’s story

[`StoryStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/StoryStep.tsx)

Ask “We want to know why you built [Product]?” Let the founder type or record the answer, edit the transcript and check the story that affiliates will see. Save the submitted answer and its discount status. Continue to Socials.

### F17 · Add social profiles

[`SocialsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/SocialsStep.tsx)

Keep the Instagram, X, TikTok and website fields. Check the links the founder provides, allow blanks and keep private testing links out of the public profile. Continue to the product check.

### F16 · Show the five savings as they change

[`DiscountPill.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/DiscountPill.tsx)

Start at $35. List visuals, branding, interview, story and social profiles separately. Show each amount and what earns it. The interview saves the most. Keep pending savings separate and count each earned item once. Configure the amounts before showing a quote.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Product check and policy confirmation

After Socials, ask how the team can verify the product. Let the founder continue through policies and Stripe while staff check it.

### F10b · How can we check your product?

Explain “Before your campaign goes live, our team takes your product for a test drive so affiliates can promote it accurately and confidently.” Offer two choices. For a test account, ask for a private, temporary invitation with access to the advertised features. Collect steps, expected results, limits, expiry, any costs and a support contact. Restrict access to reviewers. Never request a production password or real customer data.

### F10e · Book Product Demo

Open a separate booking page using the interview calendar layout. Show the meeting service, time zone and available slots. Confirm the demo time and meeting link. During the call, start on the confirmed live site with its address visible, sign in as a customer would and run tasks chosen by staff. If a claim remains unverified, explain why. Allow another demo or a test account.

### O04a · Admin prepares the policies

[`OnboardingStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/OnboardingStage.tsx)

Before the founder reaches this page, enter the terms of service URL. Choose “Separate refund policy”, “Refunds are covered in the terms” or “No published refund policy”. Add a separate URL only for the first choice. For the second, use the terms link and add the section name if available. Open the saved links to check the product.

### F10a · Confirm the terms and refunds

After the test account or demo booking, show “Are these your terms of service?” Let the founder open the page. For a published policy, ask “Is this your refund policy?” Show the link or section in the same terms. A single page needs no second URL. If there is no published refund policy, show the Proovd refund rules in sections 7–8 and require the founder to accept them.

### F10c · Replace an incorrect link

Let the founder replace a wrong link directly and correct the refund section where applicable. For example, if the refund link opens the home page, they can paste the right URL and open it before confirming. Keep all other answers. Remove the request for Admin to make the change.

### F10f · Accept Minimum Customer Protection

Show the minimum to every founder, even with a published policy. Require acceptance. Stronger promises still apply. Buyers have seven days from payment or promised delivery, whichever is later, to report missing access or a major advertised failure. The protection covers renewals and continues after launch. Show the fix and refund deadlines in B18a and B18b. Billing errors have no seven-day limit.

### F10d · Save the confirmed versions

Let the founder confirm the displayed terms and refund arrangement. Save the URLs, section, exact texts, accepted minimum, founder and time. Carry the confirmed versions into the agreement, checkout and receipt. A later edit requires confirmation again. Each existing order keeps what its buyer saw.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Free month, Stripe and application review

Explain the free month here. The founder supplies access to a specific affiliate only when both have accepted.

### F28a · A free month for each affiliate

Explain this before Stripe. “Once you both accept, each affiliate gets one free month of [Product].” Show the estimated initial number of affiliates entered by Admin so the founder can plan. Keep it separate from combined followers and actual matches. Collect no codes or invitations yet.

### F28b · Describe the allowance

Use a text box. Ask what unit the product uses, how much each affiliate gets, what it covers and any limits. For example, “Each affiliate gets 500 AI credits, enough for 10 videos.” Let the founder describe any other unit. Include “My product doesn’t use credits or usage limits”.

### F28c · Explain all three ways to give access

Ticking the box slides the field away. Both paths animate into three short guides. For a code, create one use per person and copy the redemption URL. For an invite, generate a private link for one account. For manual access, use the email the affiliate agrees to share and enable the month on that account. Show any promised allowance.

### F28d · Confirm the commitment

Show the included features and limits. Require “I understand that I’ll give each affiliate one free month with the access shown here once we both accept.” Save the founder’s confirmation and allowance. For a one-time product, explain the equivalent month of temporary access.

### F29 · Connect or create a Stripe account

Offer “Connect my Stripe account” and “Create a Stripe account”. Check US eligibility, age 18+, identity, who handles tax, charges, payouts and Stripe’s responsibility for unrecoverable balances. Show outstanding steps or “Stripe ready” on return. Campaign Ready comes after final approval. No listing fee is due here.

### O05 · Check the full application

[`ApplicationReviewStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ApplicationReviewStage.tsx)

Start testing in the background once access is available. Compare the observed result with each advertised claim. Log feature, version, date, evidence, result and limits. Close test access afterward. Before approval check the live domains, policies, affiliate commitment, discounts and Stripe status.

### F24a · Waiting for review

[`ApplicationReviewStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ApplicationReviewStep.tsx)

Show this only after Stripe if review is still pending. Say whether staff are checking the account or waiting for the scheduled demo. Show the booked time where relevant. Keep saved answers. If approval is complete, skip the wait.

### F24 · Fix an application

[`ApplicationReviewStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ApplicationReviewStep.tsx)

Show “Please update [field] before we can approve your application.” Explain why and link directly to the saved item. Allow correction and resubmission. For a final decline, show the reason and support link and stop setup.

### F25 · Approved application

[`ApplicationReviewStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ApplicationReviewStep.tsx)

Open the founder profile. Application approval does not take payment, open buyer checkout or start the seven-day wait. The campaign page still needs final approval after the listing fee or waiver.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Founder profile, matches and plans

Application approval opens the profile. Show potential matches and fees before the founder enters individual plan details.

### F18 · Choose a profile picture

[`ProfilePictureStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ProfilePictureStep.tsx)

Open “Pick your profile picture”. Let the founder use a preset or upload and crop a portrait. Confirm saves the selection to the founder profile. Keep it when they return to this page.

### F19 · Complete personal details

[`DetailsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/DetailsStep.tsx)

Show the founder’s name, username, phone number and birthday. Flag any required details that are missing or invalid beside the relevant field. “Match me” opens the potential affiliate reveal.

### F20 · Potential affiliates

[`MatchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/MatchStep.tsx)

Show “[count] potential affiliates for [Product]”. Count each candidate once. At zero, show “We’re still looking for matches.” Use real profiles only. Keep this estimate separate from the founder’s later Accept or Pass choices and the affiliate’s own decision.

### F22 · Explain the first payment

[`CreatorPaymentStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CreatorPaymentStep.tsx)

Show the standard split before costs. The founder keeps 42%, the affiliate receives 50% and Proovd keeps 8% on a referred first payment. On other covered first sales the founder keeps 92% and Proovd keeps 8%. Show zero campaign fees on monthly renewals.

### F26 · Edit and preview plans

[`RewardsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/RewardsStep.tsx) · [`PlansPreview.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/PlansPreview.tsx)

After the split, let the founder add plans, name each one, explain its audience and features and highlight one to show first. Keep saved entries when switching plans. Preview “Choose your plan” and “Access after payment” with purchasing disabled. Return to the same plan after preview.

### F27 · Choose billing

[`PlansBilledMenu.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/PlansBilledMenu.tsx)

Offer only “Monthly” and “One-time”. Reject annual, multi-month, preorder and delayed billing choices, including in an old tab or saved form. A one-time plan must have no renewal date or recurring charge.

### F28 · Show the actual plan prices

[`PlansDesk.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/PlansDesk.tsx)

For an introductory month show “First month”, the starting price, “Then $[price]/month” and the next charge date. Use a single price if it stays the same. Show “One-time price” for a single payment. Compare the buyer preview with the saved plans before testing.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Plan tests, agreement and listing payment

Test every plan. Show the exact listing total and refund terms before signing. Collect the fee once, after the founder and Proovd sign.

### F29a · Staff checkout tests

[`ApplicationReviewStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ApplicationReviewStage.tsx)

Staff run each plan in Stripe test mode. Cover a failed payment and retry, direct and referred sales, fee splits, cancellation, full and partial refunds and two renewals with no campaign fee. Test real product access and support separately. Recheck failures before charging the listing fee.

### F31 · Review the listing fee

[`FeeSummary.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FeeSummary.tsx)

Start at $35. Apply each earned discount once, cap savings at $35 and apply any waiver. Use the billing location to show tax and the total due. Separate pending savings. Add or Edit returns to this same breakdown and recalculates it. Show the exact quote before signing.

### F32 · Explain the listing refund

[`FeeSummary.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FeeSummary.tsx)

Show “Cancel for a full refund before the first affiliate submits a live link to an approved post.” A timely request withdraws the campaign. If the campaign closes first or no valid link arrives before the seven-day deadline, submit the full amount paid, including tax, to the original method within five business days. Show zero if waived.

### F30 · Sign the founder agreement

Show the product, confirmed policies, access commitment, plans, rates, discounts, total, deadlines, refund cutoff and withdrawal terms. Proovd and the founder sign B1 and B2 with Schedule A and the final quote. Save the version and time, give each a dated copy and keep the records for at least six years.

### F33 · Pay the listing fee

[`FeeStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FeeStep.tsx)

Check the final total against the signed quote. Recalculate after edits and resolve any mismatch before payment. Ask the founder to confirm one charge for the amount shown. A zero balance continues without a charge. Listing payment never opens public checkout.

### F34 · Interrupted payment

[`FeeStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FeeStep.tsx)

For an incomplete connection, show “Finish Stripe setup”. If tax calculation fails, allow a retry. On return, check the original payment before proceeding. Show “Checking your payment…” for an unknown result and allow another attempt only after a confirmed failure.

### F33d · Return after payment

[`FeeStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FeeStep.tsx)

Show “Listing paid”, the payment date, itemized receipt and “Continue campaign setup”. Save an equivalent record for a waiver. Resume at the first incomplete step. After withdrawal show whether the refund is pending, complete or outside the cutoff. Never ask twice for a settled fee.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## FAQs, community and final page approval

After payment or a waiver, finish the buyer page. Approval of the exact submitted page is the final check before Ready.

### F35 · After payment or waiver

[`PaymentWelcome.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/PaymentWelcome.tsx)

A confirmed charge opens “We got your payment! Let’s finish your campaign page.” For a waiver, confirm that nothing is due. Go straight to FAQs. Remove the Brand Voice and tone step from the path.

### F38 · Access FAQ

[`FaqsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FaqsStep.tsx)

Use “When can I start using the product?” and answer “As soon as your payment succeeds.” Remove duplicates, minimum-order questions and preorder perks. Show the benefits of the actual plan.

### F39 · Cancellation and refunds FAQ

[`FaqsStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/FaqsStep.tsx)

Use “How do I cancel or request a refund?” Explain that stopping renewal and asking for money back are separate. Link to the founder-confirmed policy and order help. Omit renewal instructions on one-time plans.

### F40 · Private community

[`CommunityStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CommunityStep.tsx)

Ask “Do paying customers get access to a private community?” Allow Skip. Validate the private destination and store it apart from campaign copy. Show the invitation only on eligible paid orders with active access.

### F44 · Review the campaign page

[`CampaignRevealStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CampaignRevealStep.tsx)

After Community open “Review your campaign page”. Preview the actual page with the signed offer and confirmed policies. Allow edits to the permitted sections. Keep purchases disabled. Submit the exact saved draft to staff for final approval.

### F47 · Protected purchase details

[`editor.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/editor.html)

Let founders change marketing text and permitted media. Pull prices, billing terms, policies and disclosures from the approved records. Reject an attempt to change them through the page editor and explain which record needs an update.

### F53 · Saving and publishing

[`editor.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/editor.html)

Only show “Draft saved” once the server confirms it. Preserve unsaved edits and offer Retry after a failure. Keep the current public version until staff approve the updated one.

### F44a · Return a section for correction

[`CampaignRevealStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CampaignRevealStep.tsx)

Place the staff explanation beside the affected section. Use “Update [section] and send it back.” Allow the founder to correct and resubmit the draft without editing prices or repeating payment.

### O12 · Approve the saved campaign page

[`CampaignSetupStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/CampaignSetupStage.tsx)

Check the submitted version against the plans, access, FAQs, community, confirmed policies and tested claims. Link each requested fix to its section. Approve only the saved version submitted. Open Seif’s letter and record Ready as soon as the checks in O15 are complete.

---

*FOUNDER SETUP* · SCREEN CHANGES / 16 DEC 2026

## Welcome, partner choices and launch

Show Seif’s letter and the real matches. The one-week deadline runs from Ready even if there are no matches yet.

### F45 · Seif’s welcome letter

[`CampaignReadyStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CampaignReadyStep.tsx)

Keep the handwritten greeting, story, contact details, signature and skip option. Explain “Affiliates have seven days from Ready to submit the first live link to an approved post. That submission starts the 14-day campaign.” Show the actual deadline. Reading or skipping the letter changes no dates.

### F41 · Introduce the matches

[`AffiliatesParadeStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/AffiliatesParadeStep.tsx)

Show the affiliate introduction animation with the real candidates. “Take me to matches” opens the first undecided profile. If no profiles are available, skip the animation and go to the waiting state.

### F42 · Review each affiliate

[`CreatorMatchesStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CreatorMatchesStep.tsx)

Show the profile, channels, audience, agreed share and examples of work, such as a post, video, podcast or course. Let the founder request a call without making a selection. “Accept” or “Pass” saves the founder’s choice and opens the next profile.

### F43 · Review the choices

[`CreatorMatchesStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CreatorMatchesStep.tsx)

Group profiles under Accepted and Passed. “Change something” returns to a choice. “Finalize” saves the list once. Distinguish an affiliate who has also accepted from one who has yet to reply. Finalizing starts neither the public campaign nor a free month.

### F43a · Give this affiliate access

As soon as both sides accept, open an individual access step for that affiliate. Show their agreed allowance. Enter a unique one-use code and redemption URL, send a private invite link or activate access using an email they agree to share. Include instructions, limits, redemption deadline and support contact. Keep each invitation private to its recipient.

### F54 · Waiting for a match

[`FounderHomeWaiting.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeWaiting.tsx)

When there are no suitable partners or everyone has passed, show “We’re looking for more matches.” Show pending replies separately, offer support and open the next real profile when one becomes available. Keep the original Ready deadline visible while waiting for launch.

### D03 · Optional dashboard tour

[`FounderPreviewMoment.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderPreviewMoment.tsx) · [`FounderPreviewRecap.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderPreviewRecap.tsx)

Offer “Practice with example data” and “Return to my campaign”. Mark the tour and sample recap as practice. Keep example events out of the real campaign, its payments and its reports. Return to the actual campaign status on exit.

### D35 · Show the campaign dates

Show accepted affiliates, pending replies, drafts awaiting approval and days left. If the first valid live URL is submitted May 4 at noon UTC, the public launch normally ends May 18 at noon UTC. Referrals end November 4 at noon UTC. Use the last day if the sixth month is shorter. Update the public end for authorized extra days. Keep support and earlier payouts available.

---

*FOUNDER DASHBOARD* · SCREEN CHANGES / 16 DEC 2026

## Partners, sales and earnings

Use the selected campaign’s actual orders for totals, charts and payouts. Keep personal affiliate details private.

### D12 · Partner requests

[`FounderHomeReview.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeReview.tsx)

Show the actual request and let the founder accept, decline or reply. Save the response and notify the sender. When the request changes a published offer, route it through the same approval steps as any other edit.

### D11 · Gift Bonus

[`FounderHomeRelationship.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeRelationship.tsx) · [`FounderHomeHistory.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeHistory.tsx)

Keep Gift Bonus and Book Meeting on the relationship screen. Check the founder’s signed B2 permission and the affiliate’s accepted B3 terms. If either is missing or the amount exceeds a limit, disable the bonus and explain why. Allow 3 to 10 extra percentage points from the founder’s share for one eligible affiliate within the agreed limits. Show their name, cost, old and new shares and dates before confirmation. No target or extra post is required.

### D11a · Bonus history

[`FounderHomeRelationship.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeRelationship.tsx) · [`FounderHomeHistory.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeHistory.tsx)

On a $20 eligible first sale, five extra points raise the affiliate from $10 to $11 and reduce the founder from $8.40 to $7.40. Proovd keeps $1.60 before costs. Apply only to future eligible sales from confirmation to the agreed end, no later than the referral cutoff. An increase within the agreed range replaces the previous bonus. Never stack bonuses or lower one during its term. Log the change and notify both parties.

### D17 · Sales summary

[`FounderHomeMoney.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeMoney.tsx) · [`FounderHome.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHome.tsx)

Use “Sales”, “Your share” and “View Stripe payouts”. Separate gross sales, tax, refunds, fees, costs and founder net. Until the first order, show “Your first paid order will appear here.” Use the same order records as Admin.

### D07 · Sales compared with forecast

[`FounderHomeQuickFacts.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeQuickFacts.tsx)

Show “Paid customers” and “Visit-to-purchase rate”. Compare with Proovd’s forecast for this stage. Use “Overperforming”, “On track” or “Underperforming” in blue. Hide the rating when there is no forecast.

### D18 · Sales progress

[`FounderHomeProgress.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeProgress.tsx)

Place the amount sold at the center. Use the same forecast and rating as the summary and show the launch end when known. Remove the goal and minimum-order indicators.

### D19 · Sales chart

[`FounderHomeRaised.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeRaised.tsx)

Plot actual sales over time. Separate first purchases from renewals and show totals for referred and direct sales. Apply the same dates to totals and chart. Leave personal affiliate performance off the founder chart.

---

*FOUNDER DASHBOARD* · SCREEN CHANGES / 16 DEC 2026

## Customers and campaign settings

Keep support access available during launch. Use the same privacy rules in lists, downloads and reports.

### D21 · All customers and CSV export

[`FounderHomeBackersTable.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeBackersTable.tsx)

Include all paying buyers, even if they skipped feedback. Hide customer emails in both the list and CSV throughout the public campaign, including any extra days. After the actual end, show only authorized details. Keep receipts and order support accessible. Exclude card data and private links. Marketing requires separate consent.

### D23 · Customer feedback

[`FounderHomeFeedback.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeFeedback.tsx) · [`FounderHome.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHome.tsx)

Use “What customers asked for”. Show actual answers, counts and dates. Ask what worked and what needs improvement. At zero replies, show “Feedback will appear here when a customer answers.”

### D24 · Reasons for buying

[`FounderHomeFeedbackMore.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeFeedbackMore.tsx)

Group voluntary answers under “Reasons for buying”. Count responses to each question separately. Skip empty groups and suppress breakdowns that could identify a buyer.

### D31 · Notification settings

[`FounderHomeNotifications.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeNotifications.tsx)

Let founders choose alerts for partners, tasks, replies, first post, orders, access failures, refunds and page changes. Default to every purchase. Offer milestones such as every five purchases. Apply a saved preference to later alerts.

### D25 · Manage Shop drafts

[`FounderHomeShop.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeShop.tsx)

Add “Edit draft”, “Preview” and “Send changes for review”. Label saved, submitted and locked versions. A preview error must reopen the draft with the founder’s edits intact.

### D26 · Locked prices

[`FounderHomeShopEdits.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeShopEdits.tsx)

Show agreed prices as read-only in Manage Shop. Enforce the same restriction when a change reaches the server. Route a material price change through a fresh agreement where required and preserve existing orders.

### D27 · Published FAQs

[`FounderHomeShopEdits.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeShopEdits.tsx)

Show live FAQs separately from pending edits. Use access, cancellation and refund questions. Keep the prior answers public until the edited version is approved.

### D28 · Updates and community

[`FounderHomeShopEdits.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeShopEdits.tsx)

Keep public product updates separate from “Private customer community”. Show when an update is waiting for approval. Exclude private invitations from updates, drafts shared publicly and public page data.

### D29 · Founder payouts

[`FounderHomePayoutsBalance.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomePayoutsBalance.tsx)

Show pending, available in Stripe, in transit, paid and failed balances for this campaign. Link to the connected account history and reconcile the numbers with sales, fees and refunds.

---

*FOUNDER DASHBOARD* · SCREEN CHANGES / 16 DEC 2026

## Withdrawal and existing orders

Explain what will change before a founder withdraws. A private report and an affiliate ending one partnership are separate actions.

### D33 · Withdraw a campaign

[`FounderHomeSettings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeSettings.tsx)

Use one withdrawal page. Require a reason. Explain the listing refund, existing links and posts, partnerships, payments and who will handle current orders. Explain that withdrawal ends exclusivity, new enrollment and new placements on receipt. Keep “Confirm Withdrawal” disabled until the reason and acknowledgment are complete.

### D33a · Accept responsibility for existing orders

[`FounderHomeSettings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeSettings.tsx)

Leave this box unchecked. “I take responsibility for all existing and outstanding orders from withdrawal onward, including delivery, support, refunds, disputes, chargebacks and legal obligations. I release Proovd from this responsibility to the extent the law allows.” Preserve customer rights. Proovd remains responsible for its own actions, omissions and mandatory duties.

### D33b · Confirm and record the withdrawal

[`FounderHomeSettings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeSettings.tsx)

On “Confirm Withdrawal”, save the founder’s account, campaign, reason, exact acknowledgment, agreement version and UTC receipt time. Confirm receipt. Refund the listing under F32 if no valid live link has been submitted. Keep earned commissions, valid prior referrals, open claims and customer access intact.

### O19 · Pause, withdrawal and closure

[`LiveStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/LiveStage.tsx)

Give staff distinct actions to pause purchases, record withdrawal and close general sales. Show affected buyers, orders and links. Record the reason and effective time. Before disconnecting Stripe, arrange how to handle open orders, refunds, referrals and unpaid amounts. For withdrawal by email from the founder’s account, require the same reason and acknowledgment. Save the original receipt time. The founder still handles service and cancellation.

### O20 · Preserve eligible referrals

[`CompleteStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/CompleteStage.tsx)

At the actual public end, close general checkout. Existing approved posts may still earn until the original six-month cutoff if promotion remains lawful and the product is available. If promotion must stop, block new clicks and codes. Keep prior eligible clicks for the rest of their 30 days within that cutoff. Archive at expiry and preserve statements, orders, cases and support.

### A29b · Private report

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Create a confidential support case and attach the campaign. Show a case number and status. Keep reporting separate from ending a partnership. Only an explicit exit ends participation.

### A30 · End a partnership

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Show the effective date and outstanding credit. Let the affiliate identify which approved posts remain active. After exit, preserve previous posts, statements and support in read-only history. Keep eligible prior earnings.

---

*AFFILIATE* · SCREEN CHANGES / 16 DEC 2026

## Invitation and partnership terms

Show the assigned offer and the free month it includes. An invitation alone does not give the affiliate product access.

### A06 · First pitch

[`MatchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/MatchStep.tsx)

Show only offers assigned to the signed-in affiliate. If there is no offer, open the empty Pitches tab and say “We’ll let you know when there’s a match.” An invitation by itself cannot earn referral credit.

### A09 · Product introduction

[`PitchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchStep.tsx)

Use the approved problem, solution and a current working example. Remove promises about a future build. Keep staff test files and private customer links out of the pitch.

### A10 · Commission graphic

[`PitchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchStep.tsx)

Use percentages. At standard rates a referred first payment gives the affiliate 50%, the founder 42% and Proovd 8% before costs. Show the affiliate’s actual agreed split where different. Renewals earn 0%.

### A13 · Campaign materials

[`PitchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchStep.tsx)

Preview supplied templates, hooks, suggested copy and the edited founder interview if available. Explain when the rest of the campaign kit becomes available. Hide missing files and private access details.

### A14 · Plan comparison

[`PitchPricing.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchPricing.tsx)

Show “What customers pay” and “You earn” for each plan. Use the actual price, introductory offer and billing frequency. Calculate the commission from the eligible first payment after discounts and before buyer tax.

### A15 · Explain the free month

[`PitchStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchStep.tsx)

Show “Once you both accept, you’ll get one free month of [Product].” Include the plan, features, allowance, limits and how access will arrive. Keep the code, invitation and account activation unavailable while either side has yet to accept. If either party declines, no access is issued.

### A19 · Accept Partnership

[`CreatorPitch.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorPitch.tsx)

Put plan earnings, channels, rights, duties, disclosures, limits, any bonus range, launch and referral dates or rules, and refund effects on the same offer. Use an unchecked box labeled “I have read and agree to the campaign agreement and payment terms.” Enable “Accept Partnership” only when checked. Allow “Decline partnership”. Remove the typed name, signature pad and separate signing step.

### A19b · Save the agreement

[`CreatorPitch.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorPitch.tsx)

Record the signed-in affiliate, campaign, exact B1 and B3 terms, checked statement, decision and time. Give both parties a dated copy of the accepted version and retain it for at least six years. Keep optional publicity separate. The limited A4.4 exception needs separate advance initials from both parties where lawful. Normal acceptance alone never enables it.

---

*AFFILIATE* · SCREEN CHANGES / 16 DEC 2026

## Private access, payouts and live posts

After mutual acceptance, keep the private product invitation separate from the link and code intended for buyers.

### A16 · Activate the free month

[`PitchApplication.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchApplication.tsx)

Show “Try [Product]” once both parties accept and access is ready. Display the individual code and redemption link, private invitation or email activation instructions. Show the included allowance and support contact. Start one free calendar month only on first successful activation. Show the same UTC time next month, using its last day if shorter. January 31 to February 28, 2027 is one month. No card, charge, automatic renewal, required post or commission.

### A16a · Expired or broken access

[`PitchApplication.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/PitchApplication.tsx)

Show the redemption deadline and existing support contact. Have the founder replace unusable access privately for the same affiliate. Preserve the accepted terms. Keep the private code out of promotional materials. It cannot earn a buyer referral.

### A20a · Set up affiliate payouts

[`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

Check US eligibility and age 18+ before activation. After acceptance, open payout setup. Use Stripe for identity and bank details where supported. Collect required tax details securely. Show any outstanding checks and how to resume. Allow updates through “Payment details”. Keep full bank data out of the campaign record.

### A19a · Buyer referral link and code

[`CreatorPitch.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorPitch.tsx)

Issue an affiliate-specific link and buyer code for the accepted offer. Label both separately from private access. Require approval before using them in a placement. Count only genuine qualifying first payments within the referral period.

### A28a · Send a draft for approval

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Before publishing, submit the draft, channel, destination, claims, evidence, usage rights and disclosures of free access and commission. Show pending, approved, changes requested or declined, with the reason. Only written approval allows the affiliate to publish that placement.

### A28b · Submit the live link

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

After publishing the approved draft, submit its public URL. Save the submission time, original publication time, channel, evidence and replies on one post record. The first valid submission starts the 14-day launch and six months of referrals together. Reposts and material changes need fresh approval. Corrections and later checks keep the initial start time.

### A35 · Activity alerts

[`CreatorNotifications.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CreatorNotifications.tsx)

Tell the affiliate when a draft is approved, a live link is received and tracking starts. Give the actual dates and update the public end if staff add days. Open the matching offer, post or payment from its alert.

---

*AFFILIATE* · SCREEN CHANGES / 16 DEC 2026

## Campaign tools and payment history

Show the affiliate their own performance, approved materials, meetings and the progress of each payment.

### A23 · Campaign sales total

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Use “Total sold” for paid sales. Exclude reservations and test activity. Keep campaign sales separate from the individual’s commission balance.

### A25 · Campaign ranking

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Use verified first orders. Show the affiliate their own position, clicks, paid orders and earnings. Keep other affiliates’ earnings and all buyers’ identities private.

### A26a · Optional activities

[`creator-home-data.ts`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/creator-home-data.ts)

Group tutorials, mentions, stories and newsletter ideas under “Optional ideas for sharing [Product]”. Let the affiliate dismiss them. Dismissing a suggestion cannot delay payment.

### A29a · Book Meeting

[`CampaignManage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CampaignManage.tsx)

Show real availability for the selected founder and affiliate. Confirm the meeting only when the calendar accepts the slot. If someone else books it first, refresh availability and let the user choose again. Preserve pending requests.

### A31 · Money made

[`CreatorHome.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CreatorHome.tsx)

Show pending, held, cleared, sent, paid and failed amounts. Selecting an entry shows order value, rate, bonus, adjustment, reason and dates. A campaign filter changes the total and chart together. Keep a separate history across campaigns.

### A32 · Sharing guides

[`CreatorResources.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CreatorResources.tsx)

Use “Show the product in use” and “Explain what buyers pay today.” Show the real offer and a disclosure covering free access and potential commission. Remove delayed charge examples and keep the private trial code out of public copy.

### A33 · Payment history

[`creator-home-data.ts`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/creator-home-data.ts) · [`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

For each qualifying first sale, show the time of payment, seven-day clearance and the deadline to send cleared funds within 24 hours. List holds and failures separately. Bank arrival can occur later.

### M04 · Transfer and bank arrival

[`creator-home-data.ts`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/creator-home-data.ts) · [`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

Proovd calculates, funds and starts the transfer, while Stripe handles the supported bank payout. Track verification, payment sent, funds available at the agreed destination and bank arrival separately. A sent transfer alone cannot mark an affiliate paid. Show the next step after a failure.

---

*PUBLIC CAMPAIGN* · SCREEN CHANGES / 16 DEC 2026

## What a buyer can see and buy

The page must describe a working product. The purchase action follows the offer, launch status and buyer’s eligibility.

### P04 · First purchase action

[`Main.dc.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/Main.dc.html)

Use “See plans” when buyers must choose a plan. For one plan show “Get [plan] for $[price]”, display the billing frequency and open checkout for that plan. Check that purchases are enabled before starting checkout.

### P05 · Replace the funding strip

[`Main.dc.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/Main.dc.html)

Use “Available now. Get access after payment.” Remove reservation counts, funding targets, future charge dates, release countdowns and sample scarcity claims. A sold-out or closed plan cannot accept a new payment.

### P07 · What Proovd tested

[`CampaignPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/CampaignPage.tsx)

Only show “Proovd tested [feature]. It worked as advertised.” when current evidence supports it. Beside Tested, show the feature, result, version, date and limits. Disclose the listing fee relationship, Proovd’s share and any affiliate commission there. Hide stale claims until rechecked.

### P08 · Choose a plan

[`Main.dc.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/Main.dc.html)

Use “Subscribe for $[amount]/month” or “Buy once for $[amount]”. Show what is due now and any renewal amount, date and offer expiry. Opening a stale plan must fetch the current approved offer before taking payment.

### P10 · Community benefit

[`campaign-page.js`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/campaign-page.js)

Show the benefit only for eligible plans. Use “Subscribe to join the exclusive community” for subscriptions or “Join the exclusive community with your purchase” for a one-time plan. Never expose the private link publicly.

### P11 · FAQ and existing orders

[`Main.dc.html`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/public/campaign-reference/Main.dc.html)

Use “When do I get access?” and “Already bought this?” Show the seller, confirmed terms, applicable refund policy and minimum protection. Link to the right section if refunds are in the terms. Keep “Find my purchase” and order help available when sales stop.

### P12 · Preview and prelaunch

[`DesignedCampaignPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/DesignedCampaignPage.tsx)

Show “Preview only” to staff and “This launch hasn’t started yet” to early visitors. Block public payment until an affiliate submits the first valid live link for a previously approved draft. Earlier visits earn no credit. A later staff check cannot move the start back to publication.

### P13 · Paused sales

[`CampaignPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/CampaignPage.tsx)

Show “Purchases are paused. Existing customers can still get help.” Recheck eligibility on submission, including in old open tabs. Continue to honor existing orders, secure access and support.

### P14 · After the public campaign ends

[`CampaignPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/CampaignPage.tsx)

At the actual end, including extra days, close general checkout. Allow valid referrals until six months from launch. On a standard 14-day launch, a new buyer who first clicks an approved link and pays $20 on day 16 can still earn the affiliate $10. An unrelated direct sale carries no campaign fee. At expiry show “This offer has ended. Already purchased? Find your order.”

---

*BUYERS* · SCREEN CHANGES / 16 DEC 2026

## Checkout and referral credit

Show exactly what the buyer will pay before they give billing details. Keep the payment and any renewal consent distinct.

### B01 · Selected plan and seller

[`CheckoutPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutPage.tsx)

Show “Buy [plan] from [seller]”, access after payment, price, limits and seller support. Link to the confirmed terms and separate or embedded refund policy. Show the minimum protection in every case. If the seller has no published policy, show Proovd’s rules in sections 7–8. Save the versions shown with the order and receipt.

### B02 · Contact information

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Show “Phone number (optional)”. Let the buyer complete checkout without it. Ask separately for marketing permission. Check the supported US location and minimum age of 18 before payment.

### B03 · Have a referral code?

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Add Apply and Remove. A valid code for this product takes priority, even without a click. Otherwise use the last eligible affiliate click within 30 days. An invalid or removed code leaves a valid click intact. Reject self-referrals and free trial codes.

### B03a · Which sale earns credit

[`CheckoutPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutPage.tsx)

Only one affiliate can earn on the buyer’s first eligible paid order for this product. The click, if used, and purchase must both be within six months of launch. A click on day 13 followed by payment on day 16 can qualify. A renewal or purchase beyond the cutoff cannot.

### B04 · Move optional questions

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Go directly from purchase details to payment. After success, put optional feedback in a collapsible section above the receipt and product access. Skipping or closing it has no effect on the order, refund rights or access.

### B05 · Amount due now

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Show “$[total] due today” with seller, plan, discount, tax, statement name and billing schedule. Use “Pay $[total] and subscribe” or “Pay $[total] once”. Let the buyer fix errors. Repeated taps must refer to the same order.

### B06 · Consent to renew

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Before card entry, show an unchecked choice. Use “I agree to $[first] today, then $[renewal] monthly from [date] until I cancel.” Show frequency, cancellation deadline and method. Save consent, time and terms. Omit this step for a one-time purchase.

---

*BUYERS* · SCREEN CHANGES / 16 DEC 2026

## Payment result and order access

Activate a successful payment once. If access fails, fix delivery against the paid order without charging again.

### B08 · Payment status unknown

[`CheckoutPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutPage.tsx)

Show “Checking your payment…” while the result is pending. Check the original attempt when the buyer returns. Offer another method only after confirmed failure. If payment succeeded, recover the same receipt and access.

### B13 · Post-purchase feedback

[`CheckoutSteps.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSteps.tsx)

Above the receipt and “Open [Product]”, show a collapsible section asking “What made you buy [Product] today?” Keep Skip visible. Buyers can collapse or reopen the questions and use the product immediately without answering. Save each response once. Keep permission for product updates separate.

### B09 · Receipt and activation

[`CheckoutSaved.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSaved.tsx)

Show the receipt and “Payment successful. Open [Product].” immediately, even if the buyer ignores feedback. Activate the paid plan once. Send the seller, amount, tax, agreed policies, access instructions and help with the receipt. Include a billing link for subscriptions. Returning buyers get the same access.

### B11 · Payment succeeded but access failed

[`CheckoutSaved.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSaved.tsx)

Show “You’ve paid. We’re fixing your access.” Retry only activation, record the original report time, open a case and alert the founder. Display the case number. When access works, replace the error with the product link.

### B12 · Private invitation

[`CheckoutSaved.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/checkout/CheckoutSaved.tsx)

Show “Join [community]” only on the confirmed receipt or verified order when the plan includes it and paid access is active. Recheck eligibility before opening the private invitation.

### B14 · Find my purchase

[`MagicLinkRequest.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/MagicLinkRequest.tsx)

On the campaign page, ask for the purchase email and show “Send me my link”. Show the same confirmation whether or not a match exists. Send a short-lived sign-in link only to the matching address. Offer a fresh link when it expires.

### B15 · Your purchases

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

Restrict the list to authorized orders. Show seller, plan, paid amounts, dates, receipt, access, renewal status, refund status and help. Keep these records after the campaign is archived.

---

*BUYERS* · SCREEN CHANGES / 16 DEC 2026

## Subscriptions, refunds and help

The first clear request time follows the case even when the buyer contacts the founder and Proovd separately.

### B16 · Stop renewal

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

Offer a direct “Stop renewal” link on the order and receipt. Honor a clear request by link or email without a second confirmation. Log the original time, notify the founder, stop future billing, show the paid-through date and confirm by email. Refund any later renewal taken in error.

### B18 · Get help or request a refund

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

Use the purchase email or order reference to attach the case to the affected payment. Ask what went wrong and what the buyer wants. Show the first report time, status, owner and next deadline. A cancellation alone does not request a refund. Issue one when due. Never require a screenshot, password or full card number.

### B18a · Failed access or a major defect

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

Allow seven calendar days from payment or promised delivery, whichever is later, to report missing access or a major advertised failure. Cover the affected period, including renewals. Allow up to three business days from the first report for a suitable, lawful fix. If unresolved, refund the affected payment including tax. Give an immediate remedy when required. Honor stronger promises. Billing errors have no seven-day cutoff.

### B18b · Refund status and access

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

The founder starts an approved refund within three business days of approval or sooner when required. Confirm the amount and original payment method. Explain that bank posting times vary. A full refund for the current period normally ends access and renewal. An earlier-period refund leaves a later authorized period intact.

### B19 · Failed renewal

[`BackerPage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/BackerPage.tsx)

The founder handles payment retries and tells the buyer before suspending access. Route the buyer to the seller’s secure billing page. A retry must never turn a canceled subscription back on. Proovd handles its own checkout errors.

---

*PAYMENT OPERATIONS* · SCREEN CHANGES / 16 DEC 2026

## Fees, transfers and missing credit

Use the order record to reconcile the founder’s fee, affiliate earnings and Proovd’s retained share.

### M01 · Stripe account status

[`routes.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/routes.tsx)

After connection or refresh, show Ready, Verification pending or Finish Stripe setup from the seller’s actual account. Suspend new sales until charges, payouts and Stripe’s ultimate responsibility for unrecoverable connected-account losses are verified.

### M02 · First payment breakdown

[`FounderHomeMoney.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeMoney.tsx)

Charge on the founder’s connected account. Calculate the fee once on the first successful eligible payment after discounts and before tax. On a $20 referred purchase the $11.60 fee contains $10 for the affiliate and $1.60 for Proovd. The founder retains $8.40 before costs. Show tax, processing costs and actual founder net separately. Deduct the $11.60 once.

### M02a · Other orders

[`FounderHomeMoney.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeMoney.tsx)

A covered $20 first purchase without a valid referral has a $1.60 fee. The founder retains $18.40 before costs. Unrelated direct sales after exclusivity have no campaign fee. Exclude failed attempts, test orders, free trials, renewals, upgrades, extra seats, top-ups and reactivations.

### M03 · Recurring billing test

Run a failed attempt followed by a successful first payment, then two renewals. Confirm one first-payment fee and zero on the renewals. A refund does not turn a prior paying buyer into a new one. Flag duplicates, stop affected checkout and retest after the fix.

### M05 · Commission timeline

[`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

Show the qualifying payment and the date it clears 168 hours later, including weekends. Check open refunds and holds before sending. Proovd starts the transfer within 24 hours of clearance with no minimum balance. Record bank arrival separately.

### M06 · Hold or failed transfer

[`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

Show the affected amount, reason where permitted, owner and next action. Limit a hold to the affected amount and review it at least every 14 days. Pay everything else on time. Retry within 24 hours of resolution or earlier when required.

### M07 · Claim missing credit

[`CreatorEarnings.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-app/CreatorEarnings.tsx)

Ask for the campaign, code or link, time and non-sensitive proof. Acknowledge within five business days. Check order and referral history, explain the result and offer a second look. Use the original sale date when correcting earnings.

---

*PAYMENT OPERATIONS* · SCREEN CHANGES / 16 DEC 2026

## Refunds and missing fees

The examples use a $20 purchase. On a standard referred sale, the founder keeps $8.40 before costs. Refund examples assume the full $11.60 fee was collected and exclude tax and processing costs.

### M08 · Missing application fee

Compare what Stripe collected with what the order required. Pause the affected checkout, record evidence and retest before reopening. Invoice only a verified shortfall. Missing tracking alone does not prove a deliberately diverted sale.

### M09 · Commission despite a missing fee

Pay the affiliate on schedule. Only apply proportional recovery for proven deliberate diversion when lawful and both parties separately initialed A4.4 before work. If $5.80 of $11.60 is recovered, that exception pays $5. A merely unpaid bill cannot delay commission.

### M10 · Ordinary refund before payout

Compare the first request received by the founder or Proovd with when funds became available at the agreed destination. If there is no request, use when the refund began. A transfer still in progress needs a status check. If unpaid, hold that amount where allowed. On a confirmed full refund cancel $10 and credit the founder $11.60. Founder cost is $8.40.

### M10a · Ordinary refund after payout

If the affiliate could already use the money at the first request, they keep it, including any bonus. On this standard sale the buyer gets $20. Refund only Proovd’s $1.60 share of the fee to the founder. The founder covers $18.40. Never charge the founder the $10 a second time.

### M10b · Partial or repeated refunds

For a $10 refund, credit the founder $5.80 before payout or $0.80 after. The affiliate keeps $5 or $10 respectively. Apply the same proportion to any bonus. Match Stripe and Proovd events by order and refund. Apply each refund once. If denied, release the valid commission.

### M11 · Bank dispute, fraud or error

Record the provider deadline, evidence, consent, access and result. Check earlier refunds first. Give itemized notice and a chance to object before any permitted recovery. Restore overturned adjustments and never deduct the same amount twice.

### M12 · Billing error or product closure

Correct a duplicate or unauthorized payment without applying the seven-day product issue limit. If the product shuts down, notify customers, stop future billing and return unused prepaid amounts. Preserve valid later orders when correcting an earlier period.

---

*ADMIN* · SCREEN CHANGES / 16 DEC 2026

## Founder and affiliate records

The existing workspace should show what is missing, who can fix it and which product the change affects.

### O02a · Current stage

[`Workspace.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/Workspace.tsx)

When a founder is blocked, show the specific cause beside the current stage, such as “Waiting for the scheduled product demo” or “Finish Stripe setup”. Identify who needs to act. Clear the message when the underlying issue is resolved.

### O03 · Prepare the invitation

[`InviteStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/InviteStage.tsx)

Save the founder’s name, product, problem, solution and live site. Store “Combined followers”, source and update date. Count each relevant profile once. Keep the estimated initial number of affiliates in its own field for the free month page. Never substitute views for followers or show a missing count as zero.

### O04 · Onboarding record

[`OnboardingStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/OnboardingStage.tsx)

Show answers, live domains, private test method and limits, confirmed policy versions, five discount statuses, affiliate allowance and commitment, and Stripe status. Identify missing items and which review is pending. Restrict test instructions to authorized staff.

### O05a · Seller and offer checks

Before signing, verify the proposed prices, permissions, tax setup, access, fee-free renewals, cancellation and refunds against the test results. Before taking the listing fee, check the agreement and final quote. List failed checks and link staff to the exact failed step.

### O07 · Affiliate channels

[`AddAffiliateDialog.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/affiliates/AddAffiliateDialog.tsx)

Store each channel’s own audience measure, source and date. Allow manual entry for newsletters, communities, courses and podcasts. A failed import keeps previously verified values.

### O09 · Assign partners

[`CampaignMatches.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/affiliates/CampaignMatches.tsx)

Remove duplicate candidates. Save each invitation with the offer version and standard 50% share or agreed variation. Check the founder’s access commitment before inviting. Never require a stock of codes. Assignment alone grants no access or referral credit.

### O10 · Track replies

[`MatchingStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/MatchingStage.tsx)

Show the founder’s decision, affiliate’s acceptance and version, access delivery, payout readiness, tracking and placement status separately. As soon as both accept, open the founder’s access step for that affiliate. A declined offer creates no partnership.

### D20 · Founder task list

[`FounderHomeTasks.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder/FounderHomeTasks.tsx) · [`Workspace.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/Workspace.tsx)

Let staff add, edit, reorder and retire dashboard tasks by campaign. Preview the result. Changes to one founder’s tasks must not update another campaign.

### A29 · Affiliate templates

[`ProovdReady.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/ProovdReady.tsx) · [`Workspace.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/Workspace.tsx)

Allow staff to add, edit and publish campaign templates. Show the latest approved version in that campaign’s kit. Keep its links, terms and access details separate from other campaigns.

---

*ADMIN* · SCREEN CHANGES / 16 DEC 2026

## Readiness, launch and extensions

Keep the seven-day wait, public launch and referral period separate. Save each event in UTC and show the current dates to participants.

### O11 · Reconcile the listing

[`ListingFeeStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ListingFeeStage.tsx)

Match the $35 starting amount, five individual discounts, waiver, applicable tax and actual receipt. Show waivers separately. Only a confirmed payment can be marked paid. A returning founder resumes without a fresh charge.

### O13 · Optional questions

[`CampaignSetupStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/CampaignSetupStage.tsx)

Move checkout questions to “Optional questions after purchase”. Let staff preview the collapsible section above the receipt and access link. Show who can see answers. Remove questions about whether a future product should be built.

### O15 · Ready for the first live link

[`ReadyToLaunchStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ReadyToLaunchStage.tsx)

Record Ready once checks, the signed founder agreement, payment or waiver, free month commitment, working checkout and final page approval are complete. Notify participants. Never wait for matches or individual access. Allow direct sales. Show the UTC start and seven-day deadline. If Ready is May 1 at noon UTC, a qualifying link must arrive before May 8 at noon UTC.

### O11a · No qualifying link in seven days

[`ListingFeeStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ListingFeeStage.tsx)

Close automatically if no affiliate submits a valid live link to an approved post before the seven-day deadline. Submit the full listing refund, including applicable tax, to the original payment method within five business days. Show zero for a waiver. A late link cannot reopen the campaign or charge the founder again.

### O17 · Approve the draft and check the post

[`PostsWaiting.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/PostsWaiting.tsx)

Check the channel, destination, claims, evidence, rights and disclosures of free access and commission. Approve the draft in writing, request a specific change or decline with a reason. After publication, keep the live URL, original public time, submission time and proof together. Check the live post against the approval. Save corrections on the same record.

### O16 · Start both periods at submission

[`ReadyToLaunchStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ReadyToLaunchStage.tsx)

Save the first valid UTC submission of the live URL for a post approved in writing before publication. Open paid checkout. Start 14 days of exclusivity and six calendar months of referrals together. Route covered sales, including the founder’s own promotions, through Proovd during exclusivity. Count visits from submission even if checked later. Never backdate to publication. Edits, removals, pauses and later posts cannot reset these dates.

### O16a · Add campaign days

[`ReadyToLaunchStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/ReadyToLaunchStage.tsx)

For a campaign problem, enter a reason and days to add. Check authority and obtain any required agreement. Preview and save both public end dates, staff member, time and reason. Update both dashboards, general checkout, exclusivity and customer email access. Notify the founder and affiliates. Keep Ready, referral, refund and payout deadlines unchanged.

### O18 · Live campaign totals

[`LiveStage.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/stages/LiveStage.tsx)

Show sales before tax, refunds, net sales, referred and direct orders, access failures and the current public and referral end dates. Use the same orders and dates as both dashboards.

---

*ADMIN* · SCREEN CHANGES / 16 DEC 2026

## Order help, records and notifications

Keep order records and support available after the campaign ends. Handle marketing and private feedback separately.

### O21 · Find a customer

[`routes.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/routes.tsx)

Restrict search to authorized staff using a receipt or verified address. Open the matching charges, access attempts, billing, cancellation, refund history and related cases. Let staff resend a short-lived access link and log the action.

### O23 · Support queue

[`routes.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/routes.tsx)

Show the order and assign an owner and deadline. Keep the first report time, status and next action visible when a case changes hands. Notify staff of overdue work. Log each action, response and reason for closing a case.

### O25 · Private notes and messages

[`Workspace.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/Workspace.tsx)

Separate internal staff notes from messages to founders and buyers. Show the recipient before sending. Keep the message, author, time and reason for a manual correction in the history.

### O26 · Record removal

[`DeleteFounderDialog.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/admin/founders/dialogs/DeleteFounderDialog.tsx)

Show affected people and orders before removing or anonymizing allowed data. Keep legally required records, open claims and valid orders. Log staff actions. Identify partial failures so staff can retry only the affected records.

### S05 · Broken invitation

[`HelpDrawer.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/HelpDrawer.tsx)

Offer “Get a new invitation” for an expired or invalid invite. Return the founder to their saved setup step after help. Remove instructions for retired funding and tone steps.

### S06 · Product updates

[`FollowAction.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/campaign/FollowAction.tsx)

Use “Get product updates” and “Confirm updates”. Store separate optional consent. Unsubscribing stops marketing while receipts, account notices and necessary billing messages continue.

### S07 · Remove public comments

[`CommentThread.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/features/public/backer/CommentThread.tsx)

Remove the public thread and submission form. Reject new public comments from saved links or old tabs. Keep feedback and order help private to the buyer and authorized staff.

---

*RETIRED SCREENS* · SCREEN CHANGES / 16 DEC 2026

## Old paths and saved links

Remove retired steps from new campaigns while honoring existing agreements and valid purchases.

### F21 · Fixed-payment flow

[`CreatorPaymentStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/CreatorPaymentStep.tsx)

Remove fixed-pay proposals, deposit collection, funding checkout, fallback rates and matching staff actions. A new founder who follows an obsolete campaign-type link should reach their first incomplete valid step. Preserve earlier commitments.

### F36 · Goals and delayed charges

[`ThresholdStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/ThresholdStep.tsx)

Remove minimum-order setup, saved-card reservations, preorders and delayed charging. Stop validating old goal fields. After listing payment go to FAQs. Once the public campaign starts, buyers pay when purchasing and receive immediate product access on success.

### F37 · Brand Voice and tone

[`VoiceStep.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/founder-flow/VoiceStep.tsx)

Remove the step from setup, progress, validation and staff checks. Remove any dependence on tone answers in drafts or the affiliate kit. An old Brand Voice link resumes the next valid step, normally FAQs.

### R01 · Saved founder setup links

[`routes.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/routes.tsx)

Resolve the signed-in founder and the correct campaign first. If the requested step is gone, resume the earliest unfinished valid step. A completed payment must never reopen a charge screen.

### R02 · Old account links

[`routes.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/routes.tsx)

Send old results links to Sales, backers to Customers, roster to Management and earnings to Money made. Verify access before opening the record. Show the correct account’s empty state if no record exists.

### R04 · Live data and empty states

[`CreatorHome.tsx`](https://github.com/7ossam26/proovd-grant-mvp-2/blob/bccab726531d1ded867990a139dc90187f1a53b0/frontend/src/surfaces/creator-invite/CreatorHome.tsx)

Replace demo rows with saved records, a clear empty state or Retry. Check edits, posts, messages, calendar bookings and earnings on a second device. Keep private drafts out of public responses and other accounts.

---

PROOVD / SCREEN CHANGES / US PILOT
