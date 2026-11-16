# Founder flow → Admin panel audit

_2026-11-15. Covers the Founder's path from the invitation link to their dashboard (`/campaigns/:id/home`), what each step collects and where it is stored, and the field or slot the Admin Founders panel needs for each._

**Status key** — **Done**: shipped in this change. **Exists**: the panel already had it and it works. **Gap**: still missing. **Broken**: the panel has the control, but it fails.

---

## 1. The flow as a Founder walks it

`shared/src/vetting/flow.ts` registers 31 pages. The code walks them in this order:

```
invite → problem → solution → reach → email → code → draft-password → positioning   [account created]
→ visuals → branding → color → interview → story → socials → profile-picture → details (/setup/review)
→ match → creator-payment → application-review → fee → threshold → voice → rewards → faqs → community
→ campaign-reveal → campaign-ready → live → creator-matches → home   (demo builds; 2026-11-16)
→ live → creator-matches → password → home                          (other builds)
```

With no affiliate set for the campaign, the letter (`campaign-ready`) goes straight to `home`, and the parade (`live`) skips `creator-matches`.

| # | Step | What the Founder supplies | Where it is stored | Admin slot it needs | Status |
|---|---|---|---|---|---|
| 1 | Invite (`/draft/:token`) | Nothing. Reads Admin's prefills | `campaign_drafts.override_*`, `founder_prospects` | Invite stage: name, business, problem, solution, views, email, username, matches, creator types, voice words | Exists |
| 2 | Problem | Confirms or rewrites the problem | `campaign_vetting.problem_text` (+ supplier, edit times) | Onboarding/Application review row. Fallback for the page description | Exists. The page description fallback is **Done** |
| 3 | Solution | Confirms or rewrites the solution | `campaign_vetting.solution_text` | Same, and the fallback for the page headline | Exists. The headline fallback is **Done** |
| 4 | Reach | Nothing (shows the views prefill) | — | — | — |
| 5–6 | Email, code | Email, 6-digit code | `founder_claim_profiles.email`, `email_code_verified_at` | Onboarding: email and verification | Exists |
| 7 | Draft password | Password | `founder_draft_credentials` → Better Auth | Onboarding: password set time | Exists |
| 8 | Positioning | Competition, then submit | `campaign_vetting.competition_text`. Status → `account_claimed` | Application review: competition | Exists. Its **Edit** is Broken (see §3) |
| 9 | Visuals | Product images/videos, product links | R2 + `campaign_assets(purpose=visual)`, `campaign_visual_links` | Thumbnails, one per card the page shows; product links | **Done** (Campaign setup → Uploads, Visuals and brand) |
| 10 | Branding | Logo file(s), logo link | `campaign_assets(purpose=logo)`, `campaign_workspace.brand_logo_url` | Logo image (the newest one is used on the page); logo link | **Done** |
| 11 | Color | Up to 4 swatches (hex or gradient) | `campaign_workspace.brand_colors` | Swatches as the page uses them | **Done** |
| 12 | Interview | Provider, date and time, time zone | `founder_interview_bookings` | Booking (time, zone, provider) | **Done** (Socials, interview and community). The chosen duration is never saved (Gap) |
| 13 | Story | Story text | `campaign_workspace.story_text` | The Founder's setup story, and the story the page shows | **Done** (setup story is read-only; "Story on the page" is editable) |
| 14 | Socials | Up to 4 links | `campaign_social_profiles` | Social links | **Done** |
| 15 | Profile picture | Preset or own photo | `founder_claim_profiles.avatar` | The photo itself (no Admin read path existed before) | **Done** |
| 16–17 | Details | Username, phone, date of birth | `founder_claim_profiles` | Onboarding rows | Exists |
| 18 | Match | Nothing (shows the matches prefill) | — | — | — |
| 19 | Creator payment | Idea: nothing. Product (legacy): openness stance | `founder_fixed_payment_openness` | The openness stance | Gap (no Admin read path) |
| 20 | Application review | Nothing (waits) | `campaign_application_reviews` | Approve / reject the application | Exists. **Request change is Broken** (see §3) |
| 21 | Fee | Billing ZIP/state, newsletter | Stripe only; `listing_fee_payments.newsletter_opt_in` | Paid amount, tax, transaction | Gap: tax, total and transaction are always blank |
| 22 | Threshold | Idea: order threshold, a number of pre-orders. Product: private internal target, in US$ | `campaign_build.order_threshold` / `internal_target_cents` | Threshold value, with **Request change** (no direct edit) | **Done**. The step now asks for a count (it used to ask in dollars) |
| 23 | Voice | Voice words + "tell us more" | `campaign_build.brand_voice` (both parts in one column) | Brand voice, editable as one value | **Done** (the old split edited the wrong column) |
| 24 | Rewards | Per plan: name, preorder price, after-launch price, perks, who it's for | `campaign_reward_packages` | Every field per plan; edit and request change | **Done** (after-launch price is read-only: not in the edit register) |
| 25 | FAQs | Question and answer per FAQ | `campaign_faqs` | Each question and answer; edit and request change | **Done** |
| 26 | Community | One community link | `campaign_build.community_url` | Community link; editable | **Done** |
| 27 | Campaign reveal ("Your campaign page") | Edits in the page editor | **Browser only** (localStorage) | The Founder's own page edits | Gap: never reach the server, so Admin cannot see them |
| 28 | Campaign ready | Nothing | — | — | — |
| 29–30 | Live / creator matches | Accept or pass on each affiliate Proovd set; call requests | `affiliate_match_decisions`, `founder_meeting_requests` | Who is set, each share, both answers | **Done** for matches (2026-11-16, §4). Meeting requests: Gap (no Admin read path) |
| 31 | Password → dashboard | Password (again); refund page and community links in the dashboard | Better Auth; the dashboard's P3/P4 values are **browser only** | Refund page link, refund policy | Gap for the dashboard's browser-only values |

---

## 2. Where Admin approves the Founder into the campaign page

There are two gates:

1. **Application review → Approve application.** This moves the record to the listing fee. It does not change the campaign status.
2. **Campaign setup → Approve campaign** (`POST /api/admin/campaigns/:id/review/approve`). This snapshots the build and moves the status to `approved`. The approval email lands the Founder on `/setup/campaign-ready`. This is the approval into the campaign page.

Before this change, gate 2 approved blind:
- it showed none of the page copy, logo, visuals, colours, dates or community;
- it had no preview;
- every Edit on the screen was refused.

---

## 3. Panel-wide problems found

| Problem | Effect | Status |
|---|---|---|
| Campaign setup Edit keys were labels (`brandVoice`, `faq.0.answer`), not the server's `SETUP_FIELDS` keys | **All 23 Edits refused** (`unknown_field`) | **Done**: rows now send the registered keys (`build.hero_headline`, `faq.<id>.answer`, `reward.<id>.price_cents`…) |
| "More context" edited `build.brand_perception`, but the Voice step stores everything in `build.brand_voice` | An edit would have overwritten the wrong field | **Done**: one Brand voice value, edited whole |
| Ready to launch "Save all changes" uses the same label keys | **Every save refused** | Gap |
| Application review Request change sends `problem`, `dob`, `optional.visuals`; the server expects `answers.problem`, `account.date_of_birth`, `optional.product_visuals` | **Always refused** | Gap |
| Application review Edit for competition, campaign choice, password, standing, optional items, totals | Refused (not accepted keys) | Gap |
| `readFounderPanel` never builds the `matching`, `launch`, `live`, `ended`, `delivery`, `complete`, `persistentSetup`, `onboarding`, `draft`, `invitation` sections | Those stages show "Not composed" / "Not recorded" / empty lists. Live says "Caught up" even when the list was simply never filled | Gap |
| Matching reads `matching.offers`; the server sends top-level `offers`. Candidate fields are named differently | The offer list never renders; dropdown labels are blank | Gap |
| Missing routes: `/admin/founders/:id/reminders`, `/admin/listing/campaigns/:id/checkout-link` | Send reminder and Resend payment link fail | Gap |
| Listing fee "Open Matching" and `nextLabel: 'Matching'` predate the stage reorder | The button is refused | Gap |
| Threshold is asked in dollars but stored as a count. The old panel multiplied it by 100 and showed it as cents | A "$1,000" goal showed as "$1,000.00" or as 1,000 Backers, depending on the screen | **Done**: the step asks for a number of pre-orders (no floor, no cap), as `/campaigns/:id/build` and the server do. Product campaigns keep a US$ internal target, capped at US$50,000, with no $500 floor |
| "Interview platform" on Ready to launch shows a timestamp | Mislabelled | Gap |
| Founder avatar, logo link, community link, reward after-launch price, campaign dates had no Admin view | Admin could not review them | **Done** on Campaign setup |
| The Founder's page-editor edits live only in their browser | Admin can never see them; they are lost on another device | Gap (needs a server store) |

---

## 4. The slots the Admin panel needs, by stage

### Campaign setup — the review before approval (**Done** in this change)

- **Campaign page preview.** The real page (`/campaign-reference/Main.dc.html`), rendered from the Founder's content through the same projection the Founder's own page uses.
- **Before approving.** What the page still needs: product visuals, logo, name, headline, description, story, order threshold, plans, FAQs, close date. Advisory only; Approve stays Admin's call.
- **Uploads.** One tile per product visual (each one card on the page), with a download link; the newest logo; the colour swatches; the profile picture.
- **Page copy, filled in by Admin** (falls back to the Founder's words until written):
  - Campaign name (`build.title`)
  - Headline (`build.hero_headline`)
  - Description (`build.hero_subheadline`)
  - Story on the page (`build.public_story`)
  - Founder name (`build.founder_display_name`)
  - Opens (`build.opens_at`)
  - Closes: not editable. The launch sets it, 14 days after the campaign goes live (see "Every campaign runs 14 days" below).
- **Visuals and brand; story and voice; socials, interview and community; threshold; plans; FAQs; publishing checks.** Each row shows the Founder step it came from. Each is editable or requestable through the keys the server registers.

### Full Admin editing once the Founder is done (**Done**, 2026-11-15)

Everything the Founder supplied can be changed on Campaign setup until launch:

- **Through the field edit** (`PATCH …/setup/:fieldKey`): all page copy and the open date, the order threshold (or a Product's internal target), each plan's name, prices (including the after-launch price, which can be cleared) and contents, each FAQ, the brand voice, brand colours, the setup story, the profile picture, and the community and refunds links.
- **Through new whole-row routes** (`founders/panel/content-edits.ts`): add and remove plans and FAQs; upload, replace and remove the logo and product visuals (the same checks as a Founder's upload); add and remove product links and social links.
- **Every change** needs a reason, lands in History (`campaign_admin_field_edits` + `audit_events`), and moves the draft version.
- **Once live**, whole-row changes are refused and §20 decides each field. The threshold stays never-direct, because Backers agreed to a charge rule that names it.
- **The threshold before launch** used to be refused outright. Admin may now set it, and the row warns that Creators who already accepted were recruited against the old number.

### Proovd writes the page; the Founder sees it once approved (**Done**, 2026-11-15)

- **The Founder's answers stay off the page.** Their problem, solution and story are what Proovd writes from. The headline, description and story come only from Admin's copy (`build.hero_headline`, `build.hero_subheadline`, `build.public_story`). Until Admin writes it, the preview shows "not written yet", and the row shows the Founder's answer as a reference "never on the page".
- **Product card text.** Each product card carries a heading and a line that Admin writes (`visual.<assetId>.title|body`, table `campaign_visual_cards`, migration 0082). This matches the sample cards' captions. (Superseded on 2026-11-16: every card shows a heading and a description, and the copy sits in Page copy. See below.)
- **The approval gate.** `GET /api/founder/campaigns/:id/page-content` returned `{ approved: false, content: null }` until Ready to launch, and the Founder saw a "being written" screen meanwhile. (Superseded on 2026-11-16: the page opens at approval for payment, and that screen is gone. See below.)
- **Default colour.** With no colour chosen, the page and the editor use black at the middle of the Vibe slider (50), not the reference's purple.

### The page is written during Application review, and edited in place (**Done**, 2026-11-16)

- **No "being written" wait.**
  - Proovd writes the page's copy while it approves the Founder for payment.
  - `pageApproved` now opens the page from the Listing fee stage on. That is the stage after Application review approves the Founder for payment.
  - A Founder who has paid finds the page written at the reveal step and on the dashboard's Shop tab.
  - The "We're writing your campaign page" screen is gone. A Founder who reaches the reveal step before approval is sent back to Application review, the one waiting screen.
  - On that screen, an approval moves the Founder on by itself (`ApplicationReviewStep.tsx`).
    - It looks every 4 seconds, and at once when the tab comes back into view.
    - It then shows "approved · Taking you to the next step…" and opens the listing fee 2.5 seconds later.
    - A Founder who lands there already approved keeps the Jump In button, so Back from the fee step is not bounced forward.
    - Checked live: the Founder's tab moved to the fee page about 5.5 seconds after Admin approved.
  - The page step waits for the campaign to be accepted, not for the launch (`CampaignRevealStep.tsx`, `useCampaignAcceptance`).
    - It asks `GET /api/founder/campaigns/:id/page-status` every 4 seconds, and at once when the tab comes back into view. The answer is `approved` (the page is the Founder's to see) and `accepted` (Admin pressed "Approve campaign": Ready to launch or later).
    - When the acceptance arrives, the page says "Your campaign is approved. Taking you to the next step…" and moves on to the letter 2.5 seconds later. The editor's "Application status" says approved too.
    - A Founder who arrives after the acceptance sees the same note with a Continue button, so Back from the letter still works.
    - Checked live on test campaign "Waitline": the Founder's tab moved from the page to the letter about 4 seconds after "Approve campaign".
  - The Campaign setup approval email links to the dashboard again, as before 2026-11-15.
- **Writing the copy on Application review.** First built as a table of Page copy rows, it is now the full page editor (see "Application review uses the Founder's page editor" below). It sits right after the Founder's answers (`stages/pageCopy.tsx`).
  - When Application review is switched off for a campaign, the editor shows on the "skipped" screen instead.
- **Editing in place.** Before launch, Admin clicks a value (or Edit), types, and presses Enter or clicks away to save.
  - Prose saves with Ctrl+Enter. Escape puts the old value back. A refusal shows in the row, and what was typed is kept.
  - There is no dialog and no reason box. The server stores "Edited directly by Admin before launch." in History (`DIRECT_EDIT_REASON`).
  - The pickers (brand colours, profile picture), uploads, links, new plans and FAQs, and removals keep their dialogs, without the reason box. Removal is a single confirmation.
  - Once the campaign is live, a change still needs a reason, so Campaign setup goes back to its reason dialogs.
- **Product shot copy.** Each product shot gets a heading and a description in Page copy, in page order. One shot means one pair to write, two shots mean two pairs, and so on.
  - "Before approving" lists "Product shot copy" until every pair is written.
  - On the page, every card shows a heading and description under its image, as the original's cards do. Until the copy is written, the card shows "Heading not written yet" and "Description not written yet."
- **Checked live (local).**
  - "Reviewline" was left waiting on Application review. Its stage showed 13 Page copy rows: 3 product shots, two rows each. Writing the headline and shot 1's copy inline saved them with the direct-edit reason in History. The preview then showed "Pick a clip you like. / Find a moment worth sharing." under shot 1, and placeholders under shots 2 and 3.
  - "Revealline" was approved and moved past the fee. Its page-content read `approved: true` (it was `false` before this change). Its Campaign setup had 38 values editable in place and no reason boxes. Setting the threshold to "1,500" saved 1500.
- **Gap.** With Application review switched off, nothing stops a Founder reaching the page before the copy is written. They then see the placeholders.

### Application review uses the Founder's page editor (**Done**, 2026-11-16)

Admin writes the page in the same editor the Founder uses (`campaign-reference/editor.html`), not in form boxes. Application review embeds it with `host=admin` (`AdminPageEditor` in `stages/pageCopy.tsx`), opens it straight into editing, and saves every change to the campaign, not to the browser.

- **Copy saves to its own field.** Each piece of copy on the page carries its register key (`data-field` in `Main.dc.html`).
  - These are the headline, description and story, each product shot's heading and description, and the Founder's name.
  - They also include each plan's name, its perks (one per line) and its line, and each FAQ question and answer.
  - Typing on the page, or in the editor's side panel, saves that field (`PATCH …/setup/:fieldKey`, no reason). The panel then reloads, so every surface agrees.
  - A placeholder ("Headline not written yet") is selected when you click it, so typing replaces it. Line breaks in the story and FAQ answers are kept.
- **The rest saves as the page's design** (`campaign_build.page_design`, migration 0083, `PUT …/setup/page-design`, `founders/panel/page-design.ts`). That covers:
  - text in the page's own sections, text colours and background colours;
  - the brand (colour, light or dark, Vibe, palette).
  - It is checked on the server: only the properties the editor writes, never pictures, at most 200 kB. It is recorded in History as "Page design".
  - The Founder's page shows it under any edits the Founder makes in their own browser, and starts from its brand.
- **Not editable here.**
  - Campaign data with no field of its own (prices, the funding bar, the community button) is locked (`data-bound`), so nothing looks saved that isn't.
  - Product shots and the logo change by upload, not in the editor.
  - The campaign name and dates are not on the page, so they stay as a small "Page details" group under the editor.
- **Undo and redo** cover copy as well: undoing a copy change saves the earlier value again. "Reset all" resets only the design.
- **Admin's editor keeps nothing in the browser.** Its local storage is scoped apart (`proovd-scope.js`), so it never reads or writes the Founder's own edits, even on a shared machine.
- **Checked live (local)** on test campaign "Editorline", with the browser pane hidden. Clicks and typing were simulated, because the hidden pane runs no animation frames.
  - Headline, product shot heading, story (two lines), plan name, plan perk and FAQ answer each saved to their own field, with "Edited directly by Admin before launch." in History.
  - A sample-section heading, its colour and the Vibe saved as the page design.
  - The Founder's editor (not Admin mode) then showed all of it: the new copy, the green heading and Vibe 28.

### Launching locally (**Done**, 2026-11-16)

- **Why local launches were stuck.** Scheduling a launch needs at least one included, launch-required Creator who is `ready` (§16). A Creator is ready only after Stripe payout onboarding and a W-9, which a local machine cannot complete. "Launch now" then refused because only a schedule moves the campaign into Creator preparation.
- **The fix.** With `NODE_ENV=development`, the server lets a campaign schedule without a ready Creator (`creatorlessLaunch`), and the audit note says so. Every other environment keeps §16 unchanged.
- **The panel follows the record (2026-11-16).** When an action moves the record to a later stage, the Founder's Admin record now shows that stage (`Workspace.tsx`). Examples: "Approve campaign" to Ready to launch, "Launch now" to Live.
  - Before, a stage picked from the stage menu stayed on screen, so an approval looked like it had done nothing.
  - Checked live on test campaign "Setupline": Campaign setup was picked from the menu. "Approve campaign" then opened Ready to launch, and "Launch now" opened Live.
- **"Launch now" launches (2026-11-16).** An approved campaign with no launch time is scheduled for this very moment, then launched (`routes/admin-launch.ts`, `scheduleCampaignLive` with `immediately`).
  - It is held to every rule a schedule is: the approved version, and every launch-required Creator ready outside local development. A refusal names the blocker and changes nothing.
  - Before, it refused with "approved, not in Creator preparation", because only Schedule launch could move the campaign on.
  - Checked live (local): test campaign "Launchline" was approved, then "Launch now" was pressed with no schedule. It went live at once, closing 14 days later.
- **No close date to fill.** The launch sets the close itself (below), so scheduling no longer checks for one.

### Every campaign runs 14 days; Admin can extend a live one (**Done**, 2026-11-16)

- **The rule.** A campaign closes exactly 14 days after it goes live (`CAMPAIGN_RUN_DAYS` in `backend/src/campaign/logic.ts`, restated in `shared/src/campaign/page-content.ts`). The launch stamps `campaign_close_at` = `campaign_live_at` + 14 days. A close date in the build is no longer read.
- **Nothing to set before launch.**
  - `build.closes_at` is refused in the register.
  - `closesAt` is no longer a required build field.
  - Campaign setup shows "Campaign closes" as an automatic row. It reads "14 days after launch" until a launch is scheduled, then shows the date.
  - The page counts down to the scheduled launch + 14 days, or to the extended close.
- **Where every surface gets its dates.** All of them use the same rule.
  - A campaign opens at its scheduled launch. Before a launch is scheduled, it opens at the open written for the page.
  - It closes 14 days after it opens. Once live, the close is `campaign_close_at`, an extension included.
  - This covers the public page and the Founder preview (both through `campaign/preview.ts`), the Creator pitch (whose length now reads "14 days"), the Admin operations view, and the page content.
  - The Founder's build screen (`/campaigns/:id/build`) no longer asks for the build's close. The build API still stores it if sent.
  - Three live-dashboard readers still fall back to the build's close: `live/glance.ts`, `live/home.ts` and `affiliates/mid-campaign.ts`. They use it only for a campaign with no `campaign_close_at`, and every launched campaign has one.
- **Creator readiness (§16) — fixed with the rule.** The "Campaign dates" item needed both build dates. With no close left to write, no Creator could become ready, so no campaign could be scheduled outside local development. The item is now complete once the open is known: the planned open, or the scheduled launch.
- **Extending.** The Live stage has an **Extend** control. It calls `POST /api/admin/campaigns/:id/extend-close`, handled in `founders/panel/campaign-window.ts`.
  - It works only on a live campaign, and only moves the close later. Anything earlier is refused: "a campaign is never shortened here".
  - It is hidden while the campaign is paused (suspended) or closing. To give a paused campaign more time, resume it, then extend.
  - It needs a reason.
  - It records the change in History (`campaign_admin_field_edits`, key `campaign.campaign_close_at`) and in `audit_events` (`campaign.close_extended`).
- **What follows the new close.** Everything that reads `campaign_close_at` when it runs: the close sweep, the countdowns on the page and the dashboards, and reminders.
- **What does not (Gap).**
  - **Attribution cookies.** A Creator-link attribution cookie already in a Backer's browser expires at the close it was issued with (§18). A Backer who clicked before the extension and orders after the original close is not attributed unless they click a Creator link again. Fixing this means falling back to the click ledger (`pv_vid`) when the cookie is gone.
  - **Mid-campaign Creator additions** keep the hours they were offered.
  - **Notifications.** Nobody is told: no email goes to the Founder, Creators or Backers.
- **Checked live (local).** Test campaign "Clipline":
  - It was approved, scheduled and launched through the Admin routes with no close date supplied. It went live at 22:18 UTC on Nov 15 and closes at 22:18 UTC on Nov 29: exactly 14 days.
  - In the Live stage, Extend refused an earlier close and changed nothing.
  - A later close (Dec 7, 00:18 Cairo time) was stored as 22:18 UTC on Dec 6. The rail showed it straight away, with a History row and an audit event.

### Affiliates: set at Application review, answered by both sides (**Done**, 2026-11-16)

**What a match is.** An affiliate set for one Founder's campaign at a percentage: the share of each sale through their link. It lives in records that already existed, plus one new table.
- The campaign↔affiliate relationship (`campaign_affiliate_associations`) with a live Admin offer (`association_admin_offers`). Removing a match withdraws the offer.
- Both answers live in `affiliate_match_decisions` (migration 0084). The partnership is on when both accepted; a tracking link is then made, switched off.
- It is not §14's formal decision. Nothing here writes a proposal or a compensation agreement, or moves a relationship's status.
- Code: `backend/src/affiliates/matches.ts`, routes in `backend/src/routes/matches.ts`.

**Admin.**
- **Before the invite (2026-11-16).** Affiliates are assigned to a Founder before the invitation goes out. The **Invite** stage has the same block, under its fields.
  - The invite no longer asks for "Number of affiliate matches" or a creator type for each. Those were typed guesses, and they are gone from the Invite stage, its send check, Application review's rows, Campaign setup's "Invite and discovery" list, and Matching's summary.
  - The Founder's "It's a match" screen now counts the affiliates actually set, leaving out an ended partnership, and names their creator types from each one's channel (`summarizeAssignedCreatorTypes` in `@proovd/shared`). With none set yet it says matches are pending.
  - Matching's summary card shows the same count and types.
  - The server still stores the old prefill columns and accepts them; nothing in Admin writes them any more.
  - **An invitation needs an affiliate.** The server refuses to send an invitation, send it again, or create its link until at least one affiliate is set for the Founder's campaign. An ended partnership doesn't count (`hasAssignedAffiliate`, checked in `routes/admin-founders.ts`). On the Invite stage, Send and Create link stay disabled until then, and the status line says "Assign at least one affiliate before sending". The one-step create-and-invite route is not checked, because Admin doesn't use it and nobody can be assigned before the Founder exists.
- **Application review** has a block, "Affiliates for {Founder}", above the Approve button: pick an affiliate, type their share (0.1–50%), set. No dialog and no reason box.
  - Each affiliate set shows their channel, audience, share, both answers and where it stands.
  - The share is edited in its own cell. Once either side has accepted it, the server refuses a change and says to remove and set again.
  - Remove asks twice. "Copy invitation link" makes a link to pass on by hand, and shows it. No email is sent, and a new link switches the old one off.
  - "Add someone new to the list" adds an affiliate without leaving the Founder.
- **Matching** shows the same block (`affiliates/CampaignMatches.tsx`). It used to draw its own form from a part of the payload the server never sent, so it was always empty.
- **Affiliates tab.** The panel's top bar now has Founders | Affiliates (`PanelShell.tsx`). Affiliates is `/admin/creators`:
  - the list: everyone on Proovd's list, how many Founders each is set for, partnerships on, and whether they have an account; "Add affiliate";
  - one affiliate: their profile picture, what is on file, every Founder they are set for with the posts they handed in, "Set for a Founder", and their invitation link.
- Routes: `GET|POST /api/admin/campaigns/:id/matches`, `DELETE …/matches/:associationId`, `GET /api/admin/affiliate-directory`, `GET /api/admin/creators/:id/matches`, `POST /api/admin/creators`, `POST /api/admin/creators/:id/invitation-link`, `PUT /api/admin/creators/:id/photo`. Every write needs a fresh Admin session.

**The profile picture (2026-11-16).** Admin uploads it on the affiliate's record ("Upload a picture"). The browser crops it square and shrinks it to a WebP under 200 KB (`features/admin/photo.ts`, the same resize the Founder's picture uses), and it is stored on `affiliate_prospects.photo` (migration 0085) as a data URL, so no bucket is needed.
- The server takes only PNG, JPEG or WebP whose bytes match what they claim (`isAffiliatePhoto`). The trail records "uploaded photo", never the image.
- "Take the picture off" removes it.
- It shows wherever the affiliate is drawn: the Affiliates list and record, the Founder's affiliates block, the Founder's parade and "Choose your affiliates" (beside the handle, never with a name or contact detail), the invitation's "how we have you on file" screen, and the affiliate's own homepage.

**Posts (2026-11-16).** Once both sides have accepted, the affiliate hands in each post from their Management card or the campaign's own page (`POST /api/creator/matches/:associationId/posts`).
- Posts go in `creator_post_submissions`, the record the launched Creator's posts already use. Admin checks them with the existing §17 verification, and Admin is notified as for a first post (§27.6).
- Unlike the launched Creator's route, it does not wait for the link to count clicks: a matched affiliate's link waits on the launch rules (below), and their posts should be seen as they go up. The same link handed in twice is one post.
- Admin sees every post, with its channel, when it came in and whether it has been checked: on the affiliate's record beside each Founder, and in the Founder's affiliates block. The Affiliates list counts them.
- The affiliate sees each post on the campaign's page, with where Proovd's check stands.
- The channel Admin picks (YouTube…) is kept as §5.3's `platform` evidence, so the affiliate's own screens open on it.

**The Founder.** The letter's "Begin Tour" goes to the parade, then "Choose your affiliates", then the homepage's practice run (below).
- The parade counts the campaign's real matches ("your 3 affiliates!"), with one picture each.
- Each profile shows only what the affiliate shows publicly: handle, channel, audience, bio, their share, and whether they have answered. Never a legal name or contact detail (§11).
- Accept confirms the share first. An answer can be changed.
- Routes: `GET /api/founder/campaigns/:id/matches`, `POST …/matches/:associationId/decision`.
- The sample six appear only on the demo's `reference` campaign.

**The affiliate.**
- **Onboarding.** The password step makes the account (`POST /api/affiliate-invitation/:token/account`) and signs in. The screens after it run on the account, at `/creator-invitation/me/…`.
  - A used invitation opened by its own signed-in account carries on there. A screen after the password, opened with no account yet, goes to the password step.
- **Pitches.** Every Founder they are set for, with what the Founder wrote for their application, the product shots, logo and colours, and their own share. Accept or Pass is saved (`POST /api/creator/matches/:id/decision`).
- **Homepage.** Pitches are the ones still waiting. Management is the ones they accepted:
  - "Waiting for {Founder}" until the Founder accepts, then their real link;
  - clicks, sales and earnings from the server once the campaign is live;
  - "End partnership" is saved (`…/end`).
- **Payouts** opens their own Stripe setup (`/api/creator/payouts`). It never says "all set" unless Stripe does.
- Signing in lands an affiliate on this homepage (`roleHome.affiliate`). The older `/creator/campaigns` pages still open directly.

**Not done (Gap).**
- **The link stays off at launch.** Launch switches on links only for affiliates who passed the existing readiness checks (§16: payout setup, agreement). A match never reaches that state, so a matched affiliate's link is made but does not count clicks. This needs a decision: what a matched affiliate must have done before their link goes live.
- **No terms are accepted.** The designed onboarding shows no Terms, Acceptable Use Policy, age or US-residence confirmation, so an account made there has accepted none. The older signup still asks for all of them.
- **Email codes** for affiliate invitations are still off outside local development (the code screen takes `000000` on localhost only).
- **Posts before launch.** A matched affiliate can hand posts in before their link counts clicks (Posts, above). A post that went up before launch carries a link that is not counting yet.
- **For a real account the page leaves out** the leaderboard, the performance and money charts, and the meeting booker. Nothing ranks a real campaign's affiliates or records their days yet, and a call is asked of Proovd by email.
- **The content calendar** is kept for the visit only.
- **The Founder's homepage** (Management, leaderboard, posts) still shows sample affiliates. It has no link back to "Choose your affiliates", so an affiliate set after the Founder finished is reached only by address (`/campaigns/:id/setup/creator-matches`).
- **No sign-out** on the designed homepages (the Founder's or the affiliate's).
- **Other builds** (not the demo) still go from Community straight to the parade, skipping the campaign page and the letter.

**Checked live (local, 2026-11-16).** Test Founder "Matchline", waiting on Application review:
- Admin added an affiliate from the block (YouTube, 120K subscribers), set them at 30%, made their invitation link, and changed the share to 25% from the affiliate's own record.
- The affiliate's "on file" screen showed what Admin entered. The password step made the account and signed in; the application showed the Founder's answers and uploads and "Earn 25% Per Sale". Accepting put Matchline in Management as "Waiting for Maya".
- The Founder's letter led to the parade ("You're about to meet your affiliate!") and the match, with "Their share 25%". Accepting read "1 / 1 Creators Accepted".
- The affiliate then signed in the ordinary way, landed on their homepage, and had their link, marked as not counting clicks yet. Admin showed both answers and "Partnership on".

### The dashboards' practice run (**Done**, 2026-11-16)

**What it is.** The onboarding tour. It is optional, and it has a person do one useful thing on their dashboard with one hint on screen at a time. It is not a walk past every part of the interface. Only the two dashboards have it: forms and the invite flows are not toured.
- It runs on sample data. Nothing pressed in it reaches a real campaign or account.
- Skip is in the bar at every point. Skipping or finishing goes to the person's own dashboard.
- A hint moves on when the person does the thing on the page itself, not on a Next button. A step that is already true is never asked for, and the steps can be done in another order.
- The hint never takes a click: the person presses the real control under it.
- Code: `frontend/src/surfaces/tour/`. `tour.ts` is the run (its steps, and what the dashboard has said is true), `tours.ts` the two tasks, `TourLayer.tsx` the cards, bar, hint and offer, `tour.css` their look.

**How it looks.** Every piece reuses a part the product already has, and none has a drop shadow:
- **The hint** is the chart's own tooltip (`.home-tip`): pale blue, dark green words, near-square corners.
- **The pointer** is the dashed blue arrow from the empty Management page, and the thing to press gets the mint ring the pitch cards put round a founder.
- **The bar, the offer and the "Practice run" corner link** are dock tabs, like the section picker ("Views and Clicks"): #fafafa with a hairline dark green edge, rising from the foot of the window.
- **The opening and closing cards** are the founders' letter: a card in a mint ring with the mint button under it. They sit over the page dimmed as the plan guide dims it, and rise from the dock instead of fading in.
- **Sizes** use the dashboards' own unit, so the run scales with the page under it.

**The Founder.** Task: "Find which creator is selling the most". Three hints: switch the chart to Sales, choose Creators, pick a creator.
- `/campaigns/:id/home/practice` is the designed homepage on its sample campaign (`reference`), so everything the pages keep is the sample's, never the Founder's own.
- The letter's "Begin Tour" ends in it: after "Choose your affiliates", or straight from the letter when no affiliate is set.
- The Founder's own homepage offers it once ("New here?"), then keeps a "Practice run" dock tab in the corner.
- **Pitch build only.** The designed homepage is not in a production build. There the practice address and the letter both go to the working dashboard.

**The affiliate.** Task: "Share your link and hand in your first post". Two hints: copy a campaign's link, hand in a post (a sample link is offered, so nothing has to be typed).
- `/creator-invitation/practice/home` is the homepage on the sample's campaigns, with the affiliate's own name and handle on them. It opens on Management.
- Accepting a pitch is not part of it. An affiliate has already done that in the invite flow on the way in, and the invite flow is not toured.
- What is pressed is kept in the tab under the practice address (`proovd:creator-invite:practice:…`), apart from the account and from the demo's sample visit. A new run starts with nothing left over.
- Their own homepage offers it once, then keeps the corner link.
- Opened cold, the address practises as whoever is signed in. Signed out, it goes to sign in and back. The pitch build walks it as the sample Creator instead, with no account.
- It is in every build, since the affiliate's homepage is.

**How the dashboards take part.**
- They say what happened as it happens: `tourNote('metric', 'sales')`, `tourNote('copied', true)`. That does nothing while no run is under way, and the affiliate's real homepage never calls it.
- A step points at the dashboard's own markup by selector: `data-filter` and `data-value` on the chart's menus, the campaign card's own classes, `data-ready` on the post form once its link can be handed in.
- A run is kept in `sessionStorage['proovd:practice']`, so a reload of the tab carries on. Opening their own dashboard ends a run left open.
- "Seen" is kept in `localStorage`: per campaign for a Founder, per device for an affiliate.
- On a phone the hint sits by the thing itself, above or below it, and the bar stops short of Help.
- A target further down the page is scrolled into view, and once more, straight there, if a smooth scroll stops short. Anything behind the bar counts as off screen.
- A screen reader hears each hint from the bar. The opening and closing cards keep the keyboard inside them.

**Not done (Gap).**
- **The Founder's own homepage still shows sample analytics.** For a Founder the practice run and their "real" page show the same kind of numbers. Only the affiliate's real homepage is real data today.
- **The affiliate's run teaches handing in a post.** A real account can do that once both sides have accepted (Posts, under Affiliates above). Before that, its campaign page says posts come in once the Founder accepts too.
- **A production Founder has no practice run.** The working dashboard has no task defined for it.
- **The wording lives in code** (`tours.ts`). Admin cannot change a task or a hint.

**Checked live (local, 2026-11-16).** As the test Founder "Matchline" and its test affiliate:
- Both runs from the offer to the closing card, on desktop and at 375pt.
- Skip from the bar, a reload mid-run, and the address opened cold.
- Each run returned to the real dashboard it started from, with the real campaign showing and the corner link in place of the offer.
- The affiliate's posts were kept under the practice address only. Nothing was sent to the account.

### Still needed elsewhere (Gap)

- **Application review:** fix the Request change and Edit keys, using `GET /api/admin/founder-panel/registers` (already served, never read).
- **Ready to launch:** move to register keys. Build `launch` from `setup` (FAQs and rewards are already there). Format dates as ISO.
- **Live / Ended / Delivery / Complete:** build their sections in `readFounderPanel`.
- **Listing fee:** tax, total and transaction from `listing_fee_payments`; point the "next" button at Campaign setup.
- **Creator payment openness** and **Founder meeting requests:** add Admin read paths.
- **The Founder's page-editor edits:** store them on the server so Admin sees the same page the Founder edited.

---

## 5. The campaign page and its data (what changed)

- `shared/src/campaign/page-content.ts` defines `CampaignPageContent` and `buildCampaignPageContent`. `backend/src/campaign/page-content.ts` restates it (the backend cannot import `@proovd/shared` at runtime); `backend/src/tests/campaign-page-content.test.ts` checks the two stay identical.
- `GET /api/founder/campaigns/:id/page-content` serves the Founder their own content. Uploads are addressed through `…/uploads/:assetId/view`.
- `readFounderPanel().setup.page` gives Admin the same content (uploads through the Admin download route), plus the editable values under their register keys.
- The page (`frontend/public/campaign-reference/`) renders it:
  - `founder-content.js` receives the content.
  - `Main.dc.html` binds the logo, name, headline, description, story, visuals, founder name and photo, plans, FAQs, community link and footer.
  - `editor.html` passes the content through and uses the setup palette while no colour is chosen locally.
  - With no content, the reference renders exactly as before.
- **Product-visual cards:** one card per approved visual — 1 → one wide card, 2 or 4 → pairs, 3 or 5+ → rows of three, 0 → the section is left out.
- **Campaign name:** the title written for the page, then the invitation's product name (Admin's override first), then the business name. This is the order the rest of the Admin panel already uses.
- **Funding numbers:** the hero and the plans section show the Founder's order threshold and the real backer count. The count comes from `readPreorderCounts`, the public page's own reader (§21: distinct Backers).
  - Zero reads "Be the first of 1,000 to preorder", never a sample number (§30).
  - The deadline shows once a launch is scheduled ("14 days left"), or "Opens Dec 1" before the open date.
  - The editor's 20 funding layouts render the same facts.
  - With no content, the reference's sample (412 of 500) is unchanged.
- **Colours:** every swatch is read, whether one per line (the Color step) or several on one line.

### Checked live (local, 2026-11-15)

A test Founder ("Clipline") was walked through the real API to Campaign setup:
- 3 visuals → 3 cards (photo, phone, photo), with the logo, 3 colours, the story, 3 plans and 3 FAQs on both the Admin preview and the Founder's own reveal page.
- An Admin edit of "Campaign closes" saved under `build.closes_at`, turned "Close date" to Ready, and updated the preview without a reload. (Superseded on 2026-11-16: the close is no longer edited; the launch sets it.)

Local uploads live in the dev server's memory, so a backend restart loses the files while their rows stay ("the stored file is missing"). Set `DEVELOPMENT_STORAGE_DIR` to keep them across restarts.

## 6. Open questions

- **The help book's cover art** (`/assets/order-threshold-guide.png`) still reads "How to set your goal" over a dollar-bill target. Its title and file now say order threshold; the drawing needs redoing.
- **"goal" elsewhere in the bundle.** §3.2 bans the word everywhere (`UNIVERSALLY_BANNED_TERMS`), and the bundle scan still finds 23: the Founder and Creator dashboards ("$3900 Made from $5000 goal", "Goal met"), the dashboard's sample FAQ, and two Admin labels. The dashboards also show the threshold as money, which is its own design question.
- **The page's sample sections.** Hero media, reviews, updates and "How it works" are still the reference's sample content. There is no Founder data behind them yet.
