# Proovd campaign page, final spec

Winning concept: The Slip. Grafts from Vouched, Full stop and Open book applied; every judge warning resolved below. Example data throughout: product Tidewater; founder Ines Okafor, Okafor Software LLC, Portland, Oregon; referrer Noor Haddad, The Slow Ledger, issue 112, 12 Nov 2026; goal 150; close 11 Dec 2026, 23:00 UTC; 112 reserved; reservations opened 13 Nov; status as of 27 Nov; plan Founding licence $120, $160 after launch, balance $117; expected March 2027. Three-plan variant: Founding $120 ($160 after launch), First year $60, Studio $300 (7 of 15 left). Build target: `docs/campaign-template-fable/project/`, static HTML + `campaign.css` + a small class runtime in `data.js`/`support.js`; Inter Variable at `project/fonts/InterVariable.woff2`.

Date format on the whole page: `11 Dec` (day, three-letter month). The year is appended only on the receipt card and in post credits. Time appears once, in How paying works.

---

## 1. Thesis

The reserve control is a slip: one bordered white panel holding the plan, the price, a three-row ledger ($0 today, $3 on 11 Dec if 150 have reserved, $117 when it ships) and one button, complete inside the first phone screen and parked in a sticky right rail at 1280, and that same panel becomes the card form and then the receipt in place, so the buyer never leaves the thing they are deciding about. Everything else is evidence in the order a doubtful buyer asks for it: who sent me here (the referrer's actual post in its platform's own clothes), what exists today, who is building it, what I get, how paying works. One ink, one paper, three greys, Inter set with real decisions, hairlines only where a rule does work, and motion only where it answers the buyer's hand.

---

## 2. Page anatomy

Order is fixed. A section whose content is empty does not render; nothing stands in for it.

### 2.1 Referrer line
Purpose: say why the buyer is here and who earns from it before anything else is read.
Contents: one line of UI type (14/20 at 390, 15/22 at 1280), colour #595959, the referrer's name in #000 at weight 500. No icon, no (i), no pill, no tooltip.
Copy, referral active: `Shared by Noor Haddad, The Slow Ledger. Noor may earn a share if you reserve. Same price either way.`
Copy, paused link: `Shared by Noor Haddad, The Slow Ledger. This link is not currently earning.`
Direct arrival: the line does not render.
At 1280 the same row carries, right-aligned, the 14px underlined link `Already reserved? Open your reservation.` At 390 that link lives in the footer only.
The text never changes while the buyer browses posts.
Psychology: upfront affiliate disclosure raises the referrer's credibility (Zhang, Lee and Tan; ASA; FTC). `Same price either way.` answers the only suspicion the disclosure creates.

### 2.2 Hero: name, promise, status, slip, progress fact
Purpose: the complete decision unit.
Contents, in order:
- H1: the product name alone. `Tidewater`. Founder logo mark (ratio at most 1.5:1) inline to its left at 32px (390) / 40px (1280) with a 12px gap, adding no height. A wide wordmark instead renders above the H1 at 20px tall (390) / 28px (1280) with 12px beneath. No logo: the name stands alone. Product name cap: 22 characters; names over 18 characters render at 28/31 on 390.
- Promise: one founder-written line, at most 32 characters or 7 words, weight 400. `See the thin month coming.`
- Status line: one line, #595959, dated from the newest update when one exists, else the open date. `Status 27 Nov. Not built yet. Expected March 2027.` With no ship estimate: `Status 27 Nov. Not built yet. Ship date set after funding.` Cap 50 characters.
- The slip (full component spec in 7.2). Inside, top to bottom: plan row or segmented control; price row `$120` with `$160 after launch`; ledger `Today / $0`, `On 11 Dec, if 150 have reserved / $3`, `When it ships, expected March 2027 / $117`; button `Reserve for $3`; one two-line terms sentence `Nothing is charged today. Cancel free until 11 Dec. Once charged, the $3 is not refunded.`
- Progress fact, outside and directly under the slip (spec in 7.3): a 2px bar when earned, and the sentence `112 of 150 reserved. Closes 11 Dec.`
Psychology: 57% of viewing time is above the fold (NN/g), so product, price, the $3 and its trigger, the cancel rule and the button are one unit. Upfront disclosure of every cost before any field (Baymard, NN/g). All-or-nothing as the ledger's second row, not a footnote (Cumming et al.). Cancel stated before the non-refund clause, in the same ink (the Tesla wording lesson). The slip is the only full-ink border on the page, which is Baymard's visual encapsulation of the payment zone.

### 2.3 The post (From Noor Haddad)
Purpose: third-party proof in the referrer's own voice and platform; the thing the buyer just came from.
Contents: at 1280 a heading `From Noor Haddad` (one person) or `From 5 people` with a grey `7 posts` beside it (several people). At 390 there is no heading; the frame follows the progress fact directly and the credit beneath it names the person. The 376:556.5 frame renders the post exactly as its platform would. Credit: name (16/24, 500), one meta line `The Slow Ledger, 12 Nov 2026` (14/20, #595959), one approved sentence from the post in quotation marks (16/24, #000, cap 160 characters), link `Open the issue` (per platform: `Watch on YouTube`, `Listen on Spotify`, `Open on X`). With 2 or more posts: a pager row (two 40px chevron buttons flanking `Post 1 of 7`) and the line `Noor stays credited whichever post you read.`, then a post index of up to seven rows, `All 12 posts` expanding the rest.
Psychology: connection to the rest of the web beats on-site praise (NN/g); third-party content certifies the founder when there is no track record (Courtney, Dutta and Li). Fixed attribution stated at the one control that could seem to change it.

### 2.4 The product
Purpose: what it does and what exists, in the founder's nouns, with designs labelled as designs.
Contents, in order:
- Heading: the founder's own headline. `Know which months will be thin before they arrive.`
- Description: lead type, at most 60 words; longer text clamps to three lines with a `More` text link.
- Designs, when any: the first at full column width in a 1px #E6E6E6 frame at its real ratio, caption 14px #595959 beginning `Design, not a screenshot.` (`Design, not a screenshot. The forecast window.`); a video is a drawn still with a 48px play glyph and the caption `Prototype walkthrough, 0:48`. Further designs as thumbnails (two-up at 390, three-up at 1280) that swap into the large frame.
- How it works: one short paragraph of prose, three founder-written sentences, no list, no numbers. `Export a CSV, or connect FreshBooks or Wave. Tidewater learns when each client actually pays. Every Monday it shows the next twelve weeks, the thin ones marked.`
- `Where this is, as of 27 Nov`: three labelled rows, no rules. `Built today` / `A clickable prototype and the designs above. Nothing to download yet.` `Being built` / `Tidewater 1.0 for macOS and Windows. This is what the reservations pay for.` `Ships` / `March 2027, Ines Okafor's estimate. Licence key and download link by email.` A founder with nothing built: `Built today` / `Nothing. Reservations decide whether it gets built.`
- With exactly one plan: a final block `What the Founding licence includes` (18/24, 500) with the inclusions as a plain list (at most five lines, 8px gaps, no bullets, no check marks) and the delivery line `Licence key and download link by email. Expected March 2027.`
Psychology: concise, objective copy outperforms promotional copy (Nielsen); visible work and cost transparency raise perceived value (Buell and Norton; Mohan, Buell and John); dated candour reads as preparedness (Mollick).

### 2.5 From Ines Okafor
Purpose: a named person behind the promise.
Contents: heading `From Ines Okafor`; role line (14/20, #595959) `Founder, and the only engineer on Tidewater. Portland, Oregon.`; photo as a 64px square at 4px radius only when supplied; the founder's note, three to five sentences in her own words (no template sentence of any kind), clamped to three lines at 390 with `More`; the interview row when audio or a transcript exists (spec 7.4); one text line `Tidewater on Discord` when a community link exists.
Psychology: real people and easy contact (Stanford Web Credibility); topic, presenter and length before any play (NN/g).

### 2.6 Plans (two or three plans only)
Purpose: compare without a pricing table; every selection feeds the slip.
Contents: heading `Plans`; rule-separated rows, each with a radio, name, price, `$160 after launch` when set, who-line, up to five inclusion lines, stock line when capped, and the line `$3 reserves it. Nothing charged today.` No buttons in rows. Spec 7.5.
Psychology: three options is not overload, unclear differences are (Scheibehenne et al.); the $3 never varies so a visible default cannot produce a surprise total; a sold-out tier left visible pushes buyers to the full-price equivalent (ISRE 2020).

### 2.7 How paying works
Purpose: the full money sequence, seller and processor, in body type, visible without a click.
Contents: heading `How paying works`; four two-column rows with 1px #E6E6E6 rules; two closing sentences. Exact copy in 7.6.
Psychology: a plain refund line at the decision point lifts conversion (Optimizely field note); unexpected costs and uncomputable totals are the top abandonment reasons (Baymard); one wording everywhere so the page never contradicts itself.

### 2.8 Questions (only when the founder wrote any)
Heading `Questions`; up to five open question and answer pairs; `All 9 questions` expands the rest. Money answers reuse the How paying works sentences word for word. Spec 7.7.

### 2.9 Updates (only when at least one exists)
Heading with the count, `3 updates`; rows newest first. Spec 7.8.

### 2.10 Closing sentence
One sentence generated from campaign data, section-title size, max 640px measure: `If fewer than 150 people reserve by 11 Dec, nothing is charged and Tidewater is not built.` No second reserve box.
Psychology: states the outcome mechanically for the reader who finished the page (Kuppuswamy and Bayus impact framing).

### 2.11 Footer
13/18 #595959, left-aligned, two lines of text and one row of links: `Sold by Okafor Software LLC, Portland, Oregon. Support: hello@tidewater.app.` `Payments by Stripe. Your statement will show PROOVD* TIDEWATER.` Links: `Already reserved? Open your reservation.` `Terms` `Privacy` `Report this page` `Proovd`. No columns, no logo wall, no newsletter box.

### 2.12 Sticky bar (390 only)
Appears only when the slip's button has left the viewport and the post frame is not filling 60% or more of it. Spec 7.10.

---

## 3. First viewport at 390 × 844

Gutters 16px, content 358px (x 16 to 374). Paper #FFFFFF. No nav, no entrance animation. Normal configuration: referral active, one plan, inline logo mark or no logo, 112 of 150.

| y (px) | Element | Type |
|---|---|---|
| 0 to 16 | top padding | |
| 16 to 56 | referrer line, two lines | 14/20 400 #595959, name 500 #000 |
| 56 to 76 | gap | |
| 76 to 111 | H1 `Tidewater` (32px mark inline left when a logo exists) | 32/35 600 -0.02em #000 |
| 111 to 119 | gap | |
| 119 to 145 | promise `See the thin month coming.` | 20/26 400 -0.014em #000 |
| 145 to 151 | gap | |
| 151 to 171 | status `Status 27 Nov. Not built yet. Expected March 2027.` | 14/20 400 #595959 |
| 171 to 191 | gap | |
| 191 | slip top border, 1px #000, 8px radius, padding 20 (inner x 36 to 354, 318px) | |
| 211 to 231 | plan row: `Founding licence` left; stock right only when capped | 14/20 500; stock 14/20 tnum #000 |
| 231 to 239 | gap | |
| 239 to 270 | price row: `$120` left; `$160 after launch` right, baseline-aligned | 28/31 600 tnum -0.018em; 14/20 400 #595959 tnum |
| 270 to 284 | gap | |
| 284 | rule 1px #E6E6E6 | |
| 285 to 321 | ledger row 1: `Today` / `$0` | label 14/20 #595959; value 14/20 500 tnum #000 |
| 321 to 357 | ledger row 2: `On 11 Dec, if 150 have reserved` / `$3` (1px #E6E6E6 rule at 321) | |
| 357 to 393 | ledger row 3: `When it ships, expected March 2027` / `$117` (rule at 357) | |
| 393 to 409 | gap | |
| 409 to 461 | button 318 × 52, radius 6, fill accent or #000, `Reserve for $3` | 16/16 600 -0.006em, label #FFF or #000 by contrast |
| 461 to 471 | gap | |
| 471 to 511 | terms, two lines: `Nothing is charged today. Cancel free until 11 Dec. Once charged, the $3 is not refunded.` | 14/20 400 #595959 |
| 511 to 531 | bottom padding; slip bottom border at 531 | |
| 531 to 543 | gap | |
| 543 to 545 | 2px progress track #E6E6E6, fill 74.7% in accent or #000, drawn static | |
| 545 to 553 | gap | |
| 553 to 573 | `112 of 150 reserved. Closes 11 Dec.` | 14/20 400 tnum #000 |
| 573 to 601 | gap | |
| 601 to 844 | post frame top edge; 243px of the 358 × 529.8 frame visible (masthead `The Slow Ledger`, issue line, title) | 1px #E6E6E6 border, 8px radius |

Checks the engineer must run in Safari with chrome (about 390 × 664): the button ends at y 461; the slip ends at y 531; the frame shows 63px, so the hero never ends in a border. Three plans add 20px (40px segmented control replaces the plan row): button 429 to 481, frame top 621, 43px visible at 664. A wide wordmark adds 32px: frame top 633. Both together: frame top 653, still a visible strip at 664. Under 40% of goal the bar and its 8px gap are dropped and everything from y 543 rises 10px. Direct arrival (no referrer line) moves everything from y 76 up by 60px.

Authoring caps that keep these numbers true: product name 22 characters; promise 32 characters; status 50 characters; plan name 24 characters with one plan, 12 characters with two or three; after-launch price at most four digits.

---

## 4. Desktop hero at 1280

Outer gutters 64px; content 1152px. Grid: left column 688px (x 64 to 752), gap 48, right rail 416px (x 800 to 1216). The rail's grid cell spans every section through Updates; the slip is `position: sticky; top: 24px` inside it and parks above the closing sentence, which spans the full content width with the footer. No header bar, no nav, no desktop sticky bar.

| y (px) | Left column | Right rail |
|---|---|---|
| 24 to 46 | referrer line, one line, 15/22 #595959, name 500 #000 | `Already reserved? Open your reservation.` 14/20 link right-aligned to x 1216 (y 25 to 45) |
| 78 to 137 | H1 `Tidewater` 56/59 600 -0.022em (40px mark inline left when a logo exists) | slip top at y 78 |
| 149 to 183 | promise 28/34 400 -0.018em | |
| 193 to 215 | status 15/22 #595959 | |
| 255 to 283 | heading `From Noor Haddad` 22/28 600 -0.014em | |
| 299 to 855.5 | post frame 376 × 556.5 at x 64 to 440, 1px #E6E6E6, 8px radius, no shadow; its bottom crosses the 800 fold as the scroll cue | |
| 299 onward | credit column x 472 to 752 (`minmax(200px, 1fr)`, 280 at 1280): name 16/24 500 (299 to 323); meta `The Slow Ledger, 12 Nov 2026` 14/20 #595959 (325 to 345); 12px gap; quoted sentence 16/24 #000, at most four lines (357 to 453); 8px gap; `Open the issue` 14/20 link (461 to 481). With 2 or more posts: 24px gap, pager row 40px (505 to 545), `Noor stays credited whichever post you read.` 13/18 #595959 (553 to 571) | |
| 871 onward | post index (2 or more posts), then the product section 96px below the frame row | |

Slip at 1280 (one plan): x 800 to 1216, padding 24, inner 368. Plan row 15/22 500 (y 102 to 124); 8px; price `$120` 40/44 600 tnum -0.022em with `$160 after launch` 15/22 #595959 baseline-aligned right (132 to 176); 16px; rule; three ledger rows at 40px (193 to 313), labels 15/22 #595959 left, values 15/22 500 tnum right-aligned in a fixed 72px column so $0, $3 and $117 align by digit; 20px; button full inner width 52px (333 to 385); 12px; terms two lines 15/22 #595959 (397 to 441); 24px padding; slip bottom border at 465. Progress fact outside: 2px bar (477 to 479), sentence 15/22 tnum #000 (487 to 509). With three plans the 40px segmented control replaces the plan row and everything below shifts 18px.

Within 800px a desktop visitor sees the referrer line, the name, the promise, the status, the heading, 501px of Noor's post with the credit and quote, and the entire slip with its progress fact.

Zero posts at 1280: the heading, frame, credit and index are removed; if the founder has at least one design, the first design takes the frame slot at 688px wide in a 1px #E6E6E6 frame with the caption `Design, not a screenshot.`, and the product section shows only the remaining designs; with no designs the product section rises to y 255 and the slip stands in the rail.

---

## 5. Type and spacing

### 5.1 Loading
```css
@font-face { font-family: InterVariable; src: url(fonts/InterVariable.woff2) format('woff2'); font-weight: 100 900; font-display: swap; }
:root { font-family: InterVariable, Inter, system-ui, sans-serif; font-optical-sizing: auto; font-feature-settings: 'liga', 'calt'; -webkit-text-size-adjust: 100%; }
.num { font-feature-settings: 'liga', 'calt', 'tnum', 'case'; }
```
Roman only. Never write `'opsz'` into `font-variation-settings`; `font-optical-sizing: auto` gives 32px and above the Display cut and interpolates 14 to 32. `.num` on prices, counts, dates, ledger values, the progress sentence, the sticky bar figures, the reservation number and the card; never on running text. No cv11, no ss01, no zero, no cpsp (there are no caps labels). Weights 400, 500, 600 only.

### 5.2 Colours
Ink #000000; paper #FFFFFF; ink-2 #595959 (secondary text, 7:1); ink-3 #8A8A8A (sold-out plans and disabled segments only); rule #E6E6E6; tint #F5F5F5 (segment hover and the card enclosure only); accent: the founder's one solid colour, else ink. Nothing else.

### 5.3 Scale

| Role | 390 | 1280 | Weight | Tracking 390 / 1280 | Features |
|---|---|---|---|---|---|
| Display (H1) | 32/35 | 56/59 | 600 | -0.02em / -0.022em | liga calt |
| Promise | 20/26 | 28/34 | 400 | -0.014em / -0.018em | |
| Price | 28/31 | 40/44 | 600 | -0.018em / -0.022em | tnum case |
| Reservation number | 28/31 | 32/35 | 600 | -0.018em / -0.02em | tnum case |
| Section title | 22/28 | 28/34 | 600 | -0.014em / -0.018em | |
| Post heading (1280 only), closing sentence | 22/28 | 22/28 (post), 28/34 (closing) | 600 | -0.014em / -0.018em | |
| Subtitle (plan names in Plans, `What the Founding licence includes`, interview title) | 18/24 | 18/24 | 500 | -0.011em | |
| Lead (description, how paragraph, founder note) | 17/25 | 19/28 | 400 | -0.011em / -0.012em | |
| Body (inclusions, Where this is text, answers, update bodies, quote) | 16/24 | 16/25 | 400 | -0.011em | |
| UI (referrer, status, ledger, terms, credit meta, role line, progress sentence, pager, stock) | 14/20 | 15/22 | 400; names, plan labels and ledger values 500 | -0.006em | tnum on numbers |
| Fine (credit line under pager, consent lines, footer, card meta) | 13/18 | 13/18 | 400 | 0 | |
| Button | 16/16 | 16/16 | 600 | -0.006em | |
| Sticky bar | 13/16 500 and 13/16 400 | n/a | | -0.006em | tnum |
| Card number | 40/44 | 40/44 | 600 | -0.022em | tnum case |

Measures: body and lead max 640px inside the 688 column; credit column text wraps at its column width; headline max 14 words. Sentence case everywhere. Links: 1px underline in rgba(0,0,0,.4), offset 3px, rising to #000 on hover and focus. Secondary text never lighter than #595959 except the two ink-3 cases.

### 5.4 Radii, rules, depth
8px on the slip, the post frame, design frames and the reservation card; 6px on buttons, the segmented control and the card enclosure; 4px on fields, the photo and thumbnails; radios are circles. Rules are 1px #E6E6E6 and appear only inside the slip (ledger rows), in How paying works, between Plans rows, and as the sticky bar's top edge. Every other list is separated by space. No shadows, no gradients, no blur.

### 5.5 Rhythm
4px base. Vertical: section gap 64 (390) / 96 (1280); section title to content 16 / 20; paragraph to paragraph 12; inclusion lines 8; Where this is rows 16; Q and A pairs 28; update rows 32; label above text (390) 4; frame to credit (390) 16; credit to pager 24; slip internals as tabulated in sections 3 and 4. Horizontal: gutters 16 / 64; column gap 48; frame to credit column 32; label column in two-column lists (1280) 160px.

---

## 6. Motion

Tokens: `--ease-out: cubic-bezier(.23,1,.32,1)`; `--ease-sheet: cubic-bezier(.32,.72,0,1)`; `--ease-move: cubic-bezier(.77,0,.175,1)`; colour changes use `ease`. Transitions are declared per property, never `all`. Nothing animates on page load. The runtime reads `matchMedia('(prefers-reduced-motion: reduce)')` at load and on change; every transform-based rule sits inside `@media (prefers-reduced-motion: no-preference)`.

| # | Element | Trigger | Behaviour | Duration | Easing | Reduced motion |
|---|---|---|---|---|---|---|
| 1 | Every reserve button (slip, sheet, sticky bar) | hover, :active, :focus-visible, submit | Hover darkens the fill (ink to #1A1A1A; accent mixed with 12% black), no lift, no shadow; active `scale(.97)`; focus a 2px ring in accent or ink, offset 2px; on submit the label cross-fades `Reserve for $3` to `Reserving` inside a fixed min-width and the button becomes inert | colour 180ms; press 160ms; ring 120ms; label 160ms | colour `ease`; press `--ease-out` | colour and label changes only; no scale |
| 2 | Plan change (segmented control in slip and sheet; radio rows in Plans) | tap, click, arrow keys | The 2px underline translates to the new segment; the price and the $117 value roll per digit (vertical slide inside an overflow mask, tabular so widths hold); `$160 after launch` and stock lines cross-fade; the radio dot fills; the sticky bar text cross-fades; the slip's height does not change | underline 180ms; digits 200ms; fades 180ms | underline `--ease-move`; digits and fades `--ease-out` | values swap instantly; opacity fades kept at 120ms |
| 3 | Slip states at 1280 (A offer, B form, C receipt) | `Reserve for $3`, `Back`, server confirm, `Done` | Content cross-fades inside the same bordered panel while the panel's `height` transitions from the measured old value to the measured new value; focus moves to the email field (B) or the reservation number (C); in C the number prints at once and the slip's count and bar update per row 6; the share label cross-fades to `Copied` for 1.2s when `navigator.share` is unavailable | content 240ms in, 180ms out; height 240ms; share label 160ms | `--ease-out` | opacity cross-fade 120ms, height set instantly |
| 4 | Reserve sheet at 390 | any reserve button opens; scrim tap, `Back`, `Done`, Escape close | Sheet translates from 100% to 0 while a flat #000 scrim fades to 32%; the sticky bar hides for the duration; body scroll locked; focus trapped and returned to the trigger on close; the receipt replaces the form content in place with the row 3 cross-fade | open 320ms; close 180ms; scrim 240ms | open `--ease-sheet`; close `--ease-out` | sheet and scrim fade in place, 150ms, no translation |
| 5 | Post frame | pager chevrons, index row, arrow keys on the focused frame (post to post); dots, inner chevrons, swipe (attachment to attachment) | Post to post: outgoing content translates 24px in the direction of travel and fades out while the incoming does the reverse, as interruptible CSS transitions; the credit column cross-fades; the referrer line never moves. Attachment to attachment: media cross-fades in place, the active dot and `2 of 4` update; no slide, so the two controls differ in motion as well as placement | post 240ms, credit 180ms; attachment 200ms, dots 180ms | `--ease-out`; dots `ease` | both become plain 120ms cross-fades |
| 6 | Count sentence and 2px bar (slip foot and sticky bar) | live change only: the viewer's own reservation or a server update while the page is open; never on load or first view | Digits slide one step with a mask fade, trend-aware; the bar's fill width transitions to the new proportion; values under 10 fade in without counting | digits 750ms; bar 600ms | `--ease-out` | final values print instantly |
| 7 | Sticky bar (390) | IntersectionObserver: slip button leaves the viewport and the post frame covers under 60% of it; hides when either condition fails, when any sheet is open, when `visualViewport` shrinks (keyboard), when the campaign is closed or sold out | Translates up from 100% to 0 with a 1px #E6E6E6 top rule, paper background, no shadow; leaves the same way | in 220ms; out 150ms | in `--ease-sheet`; out `--ease-out` | opacity only, 150ms |
| 8 | Design frames (the only scroll-driven motion) and inline expanders (`More`, `Full transcript`, `All 9 questions`, `All 12 posts`) | frame entering the viewport, once; link tapped | Frames: opacity 0 to 1 and `translateY(12px)` to 0 via `animation-timeline: view()`, `animation-range: entry 0% entry 40%`, `animation-fill-mode: both`; the hidden start state exists only inside `@supports (animation-timeline: view())` and the no-preference media query; an IntersectionObserver adds `.is-shown`, which pins the final state so scroll-back never replays. Expanders: `grid-template-rows` 0fr to 1fr with a fade; link text becomes `Less`; content stays in the DOM for assistive tech | frames about 300ms at reading speed; expanders 200ms | `--ease-out` | frames render visible with no animation; expanders toggle instantly |

Everything not in this table does not move. No parallax, no hover transforms on non-interactive elements, no looping motion, no staggered section entrances, no confetti, no toasts.

---

## 7. Components

### 7.1 Affiliate post frame and its controls
Frame: 376 × 556.5 at 1280, 358 × 529.8 at 390. Every dimension inside the frame is expressed in a `--p` unit equal to the frame width divided by 376, so the platform typography, chips, avatars and controls scale without breaking. 1px #E6E6E6 border, 8px radius, `overflow: hidden`, no shadow. Proovd adds nothing inside the frame: no logo, no colour, no caption.
Platform idioms (drawn, no iframes, no embeds; the product substitutes real stills later):
- Newsletter: paper, masthead in the publication's own type and colour, issue line `Issue 112, 12 Nov 2026`, title, pull sentence, author line, body clipped with a cut edge, foot control `Read the issue` that opens the reader sheet (approved text when supplied, else only the outbound link).
- X: #000 card, drawn avatar circle, name and handle, text, media as X stacks it, meta line; stays dark.
- YouTube: 16:9 still (flat #D9D9D9 field standing in for the thumbnail) with a centred 48px play glyph and a duration chip bottom-right, title and channel under it; foot control `Watch on YouTube` as an outbound link.
- Podcast: square art, show name, episode title, `Listen` with a jump chip only when a timestamp exists.
- TikTok, Instagram, Discord: the platform's own frame proportions and surface colour, caption overlay or message card as the platform draws them.
Attachment controls (inside the frame, only when a post has two or more attachments): in the media area's bottom 48px, 6px dots with 8px gaps centred, 32px chevrons at the sides, and a `2 of 4` counter in 12px tnum; ink on light media, paper on dark. They change only the attachment (motion row 5).
Post controls (outside the frame, only with two or more posts): a pager row of two 40px chevron buttons (1px #E6E6E6 border, 6px radius) flanking `Post 1 of 7` in 14/20 tnum, then `Noor stays credited whichever post you read.` in 13/18 #595959 (omitted on direct arrival). Arrow keys page posts when the frame has focus; Escape closes any sheet and returns focus. The referrer's first eligible post leads; a direct arrival sees the founder-featured post, else publication order; a withdrawn post is skipped.
Credit: name 16/24 500; one meta line of publication or platform plus date `The Slow Ledger, 12 Nov 2026` 14/20 #595959; one approved quoted sentence 16/24 #000 (cap 160 characters; posts without approved text show title and link only); outbound link 14/20. At 1280 the credit sits in the column right of the frame; at 390 it sits 16px under the frame.
Post index (two or more posts): flat rows separated by 12px, each two lines: name 16/24 500, then platform and date 14/20 #595959 (`YouTube, 15 Nov`). Tapping a row moves the frame to that post. Seven rows maximum; the eighth is the link `All 12 posts`.
Heading at 1280: `From Noor Haddad` for one person (any number of posts, with `5 posts` in 14/20 #595959 beside it when more than one); `From 5 people` with `7 posts` for several. No heading at 390.

### 7.2 The slip (reserve control)
Panel: paper, 1px #000 border (the page's only full-ink border), 8px radius, padding 20 (390) / 24 (1280). At 1280 `position: sticky; top: 24px; max-height: calc(100vh - 48px); overflow-y: auto`. Width 358 / 416.

State A, offer, one plan: plan row `Founding licence` 14/20 500 left, with stock right in tnum only when the plan is capped (`7 of 15 left` at 20 or fewer remaining, else `Limited`); price row `$120` with `$160 after launch` baseline-aligned right in #595959 (the slot is empty when no higher launch price exists); rule; ledger rows `Today / $0`, `On 11 Dec, if 150 have reserved / $3`, `When it ships, expected March 2027 / $117` (label `When it ships, date set after funding` when no month is set; the balance is price minus 3, recomputed per plan); button `Reserve for $3`, 52px, radius 6, full inner width, fill accent or ink, label never changes with the plan; terms `Nothing is charged today. Cancel free until 11 Dec. Once charged, the $3 is not refunded.` 14/20 (15/22) #595959.

State A, two or three plans: the plan row becomes a 40px segmented control: a 1px #E6E6E6 box, 6px radius, equal segments with 1px #E6E6E6 dividers, `role="radiogroup"` with arrow-key movement. Unselected segment: name 14/20 500 #595959 on paper, hover #F5F5F5. Selected: name #000 600 with a 2px underline in accent or ink running the segment's width along the box's inner bottom edge. Sold-out segment: #8A8A8A, `aria-disabled`, not selectable; the Plans row carries the `Sold out` label. The founder's chosen plan (else the first) is selected on load so a price is always visible; the control must read as an open choice, which the two unselected names in #595959 make visible. Plan names cap at 12 characters when there is more than one plan.

Accent rules: contrast against paper at or above 4.5:1 gives a white label; between 3:1 and 4.5:1 gives an ink label and the 12% black hover keeps the ink label above 4.5:1; under 3:1 the accent is not used anywhere and the page renders in ink.

State B, form (desktop in place; at 390 inside the bottom sheet, 8px top radius, max 92svh, inner scroll, 44px `Back` text button top-left): `Back` link; the same segmented control (plans can still change); price row; the three ledger rows verbatim; email field (48px, 16px type, 4px radius, 1px #E6E6E6, focus border 2px #000); the card enclosure, the page's only tinted panel: #F5F5F5, 1px #E6E6E6, 6px radius, padding 12, containing the hosted card element, small grey Visa, Mastercard and Amex marks at its top-right, and beneath the element the line `Not charged today. Charged 11 Dec only if 150 have reserved.` 14/20 #595959; the product's consent lines 13/18; button `Reserve for $3` 52px; one line under it `Cancel free until 11 Dec. Once charged, the $3 is not refunded.` 14/20 #595959. No name, phone, address, account, password or newsletter box. Errors inline in ink under the field with the field's border turned #000. Submitting: label `Reserving` at fixed width, button inert.

State C, receipt: `You are reservation 113 of 150.` 28/31 (32/35) 600 tnum; `Nothing has been charged.` 16/24; the founder's thank-you sentence when written at setup; three facts 14/20 (15/22): `Charged 11 Dec only if 150 reserve.` `Before release, Ines emails a reminder and you confirm the $117.` `Cancel free until 11 Dec from your private link, emailed to you now.`; the reservation card; a `Share` button 44px, 1px #000 outline, 6px radius, full width; `Your link keeps Noor Haddad's credit.` 13/18 #595959 (rendered only when the share URL carries the referrer code); links `Open your reservation` and `Tidewater on Discord` (when given); `Done`. `Done` returns the slip to state A with the button replaced by an inert outline `Reserved. Nothing charged today.` plus a `Manage` link, and the count updated.

Reservation card: 240 × 355 (the post frame's 376:556.5 proportion), centred in the panel, paper, 1px #E6E6E6, 8px radius, padding 20. Top: `Reservation` 13/18 #595959; `113 of 150` 40/44 600 tnum -0.022em; a 2px rule 32px wide in accent or ink. Bottom, anchored: `Tidewater` 20/26 600; `Founding licence, $120` 14/20; `Reserved 27 Nov 2026` 13/18 #595959; `$3 charged only if 150 reserve by 11 Dec.` 13/18 #595959.

Share: `navigator.share({ title: 'Tidewater', text: 'I reserved Tidewater for $3. It only gets built if 150 of us do by 11 Dec.', url })` where `url` carries the original referrer code; fallback copies `text` plus `url` and the label reads `Copied` for 1.2s. No PNG export in this build.

Runtime state: `{ planId, count, goal, closeAt, slipState: 'offer' | 'form' | 'reserved', postIndex, attachmentIndex, sheetOpen, reducedMotion }`. Handlers set state and patch the DOM by class and `textContent`; digit rolls are per-digit spans inside an overflow mask.

### 7.3 Progress indicator
Lives outside the slip, 12px beneath it, at the slip's width. Bands, by reservation count `n` and goal `g`:
- `n < 15`: no bar; `Reservations opened 13 Nov. Closes 11 Dec.`
- `15 <= n` and `n/g < 0.4`: no bar; `112 of 150 reserved. Closes 11 Dec.`
- `0.4 <= n/g < 0.8`: 2px bar (track #E6E6E6, fill accent or ink, width exactly `n/g`, drawn static at its final width) above the same sentence.
- `0.8 <= n/g < 1`: bar; `38 more and Ines builds it. 112 of 150 reserved. Closes 11 Dec.` (first name from the founder record; fallback `38 more and it goes ahead.`).
- `n >= g` while open: full bar; `Goal reached. 158 reserved. The $3 is charged after 11 Dec, not today.`
Sentence 14/20 (15/22) 400 tnum #000, up to two lines. It never animates on load (motion row 6).

### 7.4 Founder presence and interview
Heading `From Ines Okafor`; role line 14/20 #595959; photo 64px, 4px radius, only when supplied; note in lead type, founder-written, clamped to three lines at 390 with `More`.
Interview row, only when audio or a transcript exists: a 44px play control (1px #000 circle with a play glyph, the page's one play icon outside media frames) left; `Why I am building this, 6:12` 18/24 500; beneath, a drawn waveform 48px tall of 2px bars at 4px pitch in rgba(0,0,0,.2), static. While playing, bars left of the position fill #000 and a 1px #000 position line advances with the audio clock; nothing moves when paused. The static build drives the position from a timer equal to the stated duration so the behaviour is visible; the product replaces that with `currentTime`. Audio only: waveform and label, no transcript. Transcript only: no waveform.
Transcript: question and answer pairs, question 16/24 500, answer 16/24 400, speaker names 500; first two pairs visible; `Full transcript` expander (motion row 8).
Community: one text line `Tidewater on Discord`, underlined, only when a link exists.

### 7.5 Plan comparison (two or three plans)
Heading `Plans`. Rows separated by 1px #E6E6E6 rules, each a `<label>` wrapping a radio so tapping anywhere selects. Row: 20px radio left (1px #000 circle; selected fills a 10px dot in accent or ink); name 18/24 500 (`Founding`); at 1280 the price 20/26 600 tnum right-aligned on the name line with `$160 after launch` 14/20 #595959 beneath it; at 390 the price sits under the name; who-line 14/20 #595959 (`Keep it for good.`); inclusions as a plain list of up to five lines 15/22 with 6px gaps; stock line 14/20 tnum #000 only when capped (`7 of 15 left` at 20 or fewer, else `Limited`); closing line `$3 reserves it. Nothing charged today.` 13/18 #595959. Selecting a row selects the plan everywhere (slip control, price, ledger, sticky bar) per motion row 2. Sold out: text #8A8A8A, radio disabled, price slot reads `Sold out`, row kept in place. Example rows: Founding $120, $160 after launch, `Keep it for good.`; First year $60, `Twelve months, then renew or stop.`; Studio $300, `Three seats on one licence.`, `7 of 15 left`.

### 7.6 Paying terms
Heading `How paying works`. Four rows with 1px #E6E6E6 rules; at 1280 a 160px label column and 480px text, at 390 the label 4px above the text. Labels 14/20 (15/22) 500 #595959 tnum; text 16/24 (16/25) 400 #000.
- `Today` / `You reserve for $3. Nothing is charged. Stripe keeps your card on file.`
- `11 Dec, 23:00 UTC` with a second label line `3:00 pm your time` computed by the runtime with `Intl.DateTimeFormat` / `If 150 people have reserved, the $3 is charged. It is then not refunded and counts toward the $120. If fewer have, nothing is charged and the reservation ends.`
- `Until release` / `Ines writes an update at least every 30 days. If the estimate moves, you hear why. Before release she emails a reminder and you confirm the remaining $117, or you do not.`
- `March 2027, expected` / `Licence key and download link by email.` (label `Ship date set after funding` when no month is given)
Beneath, two sentences in body type: `Cancel free any time before 11 Dec from your private link.` `Sold by Okafor Software LLC, Portland, Oregon. Your statement will show PROOVD* TIDEWATER.` Values change with the selected plan.

### 7.7 Questions
Only with founder-written questions. Heading `Questions`. Pairs open, question 16/24 500, answer 16/24 400, 28px between pairs, no rules, no accordion. Five visible; `All 9 questions` expands the rest inline. Any answer about money reuses the How paying works sentences verbatim.

### 7.8 Updates
Only with at least one. Heading `3 updates`. Rows newest first, 32px apart, no rules: date 14/20 #595959 tnum (`25 Nov 2026`); title 16/24 500; body 16/24 400 clamped to three lines with `More`; optional underlined link. The newest date feeds the hero status line.

### 7.9 Closing sentence and footer
Closing sentence as 2.10, 64 (96) px above the footer. Footer as 2.11, with a 1px #E6E6E6 rule above it and 32px of space, links underlined, no columns.

### 7.10 Sticky bar (390 only)
56px plus `env(safe-area-inset-bottom)`, paper, 1px #E6E6E6 top rule, 16px gutters, no shadow, no blur. Left column (214px): plan name 13/16 500 on one line with ellipsis, then `$120, $3 to reserve` 13/16 400 #595959 tnum. Right: a 40px button `Reserve for $3` 15/16 600, padding 0 16px (about 132px). Tap opens the reserve sheet with the selected plan. Visibility per motion row 7; never shown while the campaign is closed or every plan is sold out.

---

## 8. Content scaling

Founder designs. Zero (the normal launch): the product section is heading, description, how paragraph, Where this is, and the one-plan inclusions block; no frame, no gap, no placeholder. One: a single full-width frame with its `Design, not a screenshot.` caption between the description and the how paragraph. Many, with or without a video: the first large, the rest as thumbnails that swap in (120ms cross-fade); a video is a still with a play glyph and its length in the caption, opening a player sheet whose primary action is the outbound link. Designs never enter the hero while a post exists; with zero posts the first design takes the frame slot (section 4).

Posts. One: frame, credit, no pager, no index, no credit line; heading at 1280 names the person. Several by one person: heading `From Noor Haddad` with `5 posts`, pager `Post 1 of 5`, index. Many people: `From 5 people` with `7 posts`, pager, index capped at seven rows with `All 12 posts`. Zero: referrer line absent, frame row and index removed, the product section rises; the slip is unchanged.

Plans. One: static plan row in the slip, no Plans section, inclusions as the product section's final block, the sheet opens directly. Two or three: segmented control in the slip and the sheet, the Plans section with radio rows, the founder's chosen plan selected on load, the sticky bar naming the selected plan. Capped plans show the real remaining count at 20 or fewer, else `Limited`. Sold out rows and segments stay visible in #8A8A8A.

Interview. Audio and transcript: play control, waveform, two pairs, `Full transcript`. Audio only: control and waveform. Transcript only: pairs. Neither: name, role, photo and note only; no slot is drawn.

FAQs: zero removes the section; one to five render open; more collapse behind one link. Updates: zero removes the section and the status line dates from the open date; one or more sets the heading count and the newest date in the hero. Community link: one text line in From Ines Okafor and one link on the receipt, only when given. Logo: inline mark or wordmark above, else the name alone. Photo: 64px square or nothing. Referral: active, paused or absent per 2.1. Count: bands per 7.3.

Minimum page (zero designs, one post, one plan, no interview, no FAQs, no updates, no community): referrer line, hero with slip and progress fact, Noor's post with credit, the product section with its inclusions block, From Ines Okafor, How paying works, closing sentence, footer; about 2.5 phone screens, and complete because no slot is empty. Maximum page: the same sections, each longer by real content, plus Plans, Questions and Updates; no layout rule changes.

---

## 9. States

Sold out. A sold-out plan keeps its Plans row and its segment, both in #8A8A8A with the price slot reading `Sold out`, radio disabled and segment non-selectable, no strikethrough; the slip cannot open on a sold-out plan and falls to the founder's chosen live plan, else the first live plan. When every plan is sold out, the slip's button is replaced by the inert state label `Sold out` in its place at 16/16 600 #595959, the terms line reads `Reservations are closed for every plan.`, the sticky bar never appears, the sheet cannot open, and the recovery link, posts, sections and progress fact remain.

Goal reached while open. Only the progress copy changes: the bar is full and the sentence reads `Goal reached. 158 reserved. The $3 is charged after 11 Dec, not today.`; the slip, sticky bar and sheet keep working so late buyers can still reserve, the ledger's second row keeps its wording, and the receipt's number line reads `You are reservation 159.` without `of 150`.

Closed. After the close date the slip is replaced by an outcome panel in the same 1px #000 border and radius with one heading and one sentence per outcome: met and charged, `Tidewater is being built. 158 people reserved; the $3 was charged on 11 Dec and counts toward each plan.`; missed, `The goal was not reached. 112 of 150 reserved by 11 Dec. Nothing was charged.`; stopped by the founder, `Ines stopped this campaign on 4 Dec. Nothing was charged.`; paused after a charge, `Tidewater is paused. Reservations made before 11 Dec stand; your private link has the details.` Every reserve action, the sticky bar, the progress fact and the sheet are gone; the referrer line, posts, sections, updates and the recovery link stay readable.

---

## 10. Pre-ship grep checklist

Run these over the HTML, CSS and JS before shipping; every hit must be removed or justified by name in a code comment.

CSS: `gradient(` (linear, radial, conic, repeating); `box-shadow`; `text-shadow`; `backdrop-filter`; `filter: blur`; `prefers-color-scheme`; `text-transform: uppercase`; positive `letter-spacing` values; `letter-spacing` tighter than `-0.022em`; `transition: all`; `infinite`; `translateY(-` on hover; `scale(1.0` on hover; `border-radius` above 8px; `font-weight: 700` or `bold`; `font-weight: 300` or lighter; `font-variation-settings` containing `opsz`; `font-family` naming any serif or monospace face; the colours `#F4F1EA`, `#D97757`, `#0B0B0B`, `#111`, `#1E1E1E`, any `hsl(` hue between 240 and 300; `opacity: 0` outside an `@supports (animation-timeline` block or the no-preference media query; `grid-template-columns: repeat(3`; `text-align: center` on the hero or any heading; `border-left: 3px` or thicker coloured edges.
HTML and class names: `badge`, `pill`, `eyebrow`, `chip` (outside the frame's duration chip), `card` (outside the reservation card and card enclosure), `avatar`, `testimonial`, `rating`, `star`, `lock`, `padlock`, `shield`, `sparkle`, `check`, `tick`, `marquee`, `carousel`, `countdown`, `timer`, `toast`, `confetti`; any `<svg>` other than play, chevron, close and the card-brand marks; emoji (`[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]`); `<iframe`, `<video`, `<img` without a drawn placeholder fallback.
Copy: `—`, `–`, `·`, `→`, `✓`; `seamless`, `effortless`, `unlock`, `elevate`, `empower`, `transform`, `powerful`, `all-in-one`, `built with care`, `revolutionary`, `journey`; `Get started`, `Learn more`, `Join`, `Claim`, `Pre-order`, `pledge`, `deposit`, `purchase`, `Back this`, `Notify me`; `Trusted by`, `Most popular`, `As seen`, `people viewing`, `Be the first`, `Don't miss`, `Only today`, `Hurry`, `Limited time`; `Imagine`, `not just`, `rather than`; any `?` outside a FAQ question; `01`, `02`, `03` as step markers; `coming soon`, `placeholder`, `lorem`; any count under 15 rendered as `of 150`; any `0%` or `0 of`.
Behaviour: any animation that starts on `DOMContentLoaded` or `load`; any `.num` animated before the first live change; the sticky bar rendering while the slip's button is on screen; any element with a hover transform that is not a button or link.

---

## 11. Deliberately omitted

Dark mode and any `prefers-color-scheme` rule; dark bands and tiles (the only dark surfaces are posts that are dark on their platform). Gradients, shadows, glass, glows, blobs, grain, coloured card edges. A nav bar, logo wall, badge row, pill above the H1, eyebrow labels, second hero button, centred hero. Icon grids, bento tiles, numbered 1-2-3 steps, stat rows, count-up heroes, the 150-mark tally, percentage bars, progress at or near zero, animated fills on load. Countdown timers, `hurry` copy, invented stock, `Limited` without a founder-set cap. Trust seals, padlock icons, `secure checkout` rows, testimonials, reviews, avatar stacks, star ratings, `as seen in` strips, activity toasts, `people viewing`. Strikethrough prices and invented reference prices. `Most popular` ribbons and three pricing cards. The template-written founder sentence; the founder speaks only in her own fields. A share control before the reservation, a referral reward, a share counter, a social icon row, the pre-reserve `Share this page` link. `Save card` as PNG. Fixed money FAQs duplicating How paying works. Hero entrance animations, scroll reveals on text, parallax, hover lifts, looping waveforms, view transitions. A desktop sticky bar; a phone bar that duplicates a visible button or shows while a post fills the screen. Account, phone, address, password or newsletter fields. Empty slots or `coming soon` rows for anything the founder did not supply. All-caps labels, tracked caps, middots, em dashes, arrows, rhetorical questions, triads, `not X but Y`, `deposit`, `pledge`, `pre-order`. Proovd branding anywhere except one footer link and the processor line. A heading above the post at 390. The `Already reserved?` link in the first phone viewport.

---

## 12. Ship gates

The page asserts five facts the product must make true before this copy goes live; each is a one-line removal if its gate is not met, never a softening.
1. Reserve saves the card without charging (SetupIntent) and the $3 is charged only at close when the goal is met; otherwise the ledger row 2 and `Stripe keeps your card on file` are false.
2. A reminder email precedes a buyer-confirmed balance step at ship; otherwise ledger row 3 and the `Until release` row are false.
3. The statement descriptor is configured as `PROOVD* TIDEWATER`; otherwise drop that sentence from How paying works and the footer.
4. A backer's shared URL carries the original referrer code; otherwise remove `Your link keeps Noor Haddad's credit.` entirely.
5. A public post projection exists with platform fields and an approved sentence per post; without the sentence the credit shows title and link only.
Also enforced at setup: product name 22 characters, promise 32, status 50, plan names 24 (one plan) or 12 (several), terms unchanged from the system copy, the founder's 30-day update commitment accepted before the campaign opens.