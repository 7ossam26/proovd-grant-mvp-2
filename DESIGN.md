# Proovd design guide

How Proovd looks and behaves, for anyone (person or AI agent) building or changing a screen. Every value here was
read from the code on 2026-12-16. If the code and this file ever disagree, the code wins: fix this file.

## 1. The rule

**A screen that has its own current reference follows that reference. Every other screen follows the Founder
Dashboard.**

Current references, and the screens they govern:

| Reference | Governs | Built in |
|---|---|---|
| `docs/design-refrence/Proovd-Founder-Flow-v2/` | The Founder Flow (the Founder's onboarding steps after the invitation) | `frontend/src/surfaces/founder-flow/` |
| `docs/design-refrence/problem-review/design.json` | The problem and solution review screens in the Founder Flow | `frontend/src/surfaces/founder-flow/problem-review.css`, `ConfirmAnswer.tsx` |
| `docs/design-refrence/scribble-invitation/design.json` | The Founder's invitation claim screen | `frontend/src/surfaces/founder-flow/scribble-invitation.css`, `InviteClaim.tsx` |
| `docs/design-refrence/admin-affiliate-reference/` | Admin › Affiliates | `frontend/src/features/admin/affiliates/` |
| `docs/campaign-template-fable/`, `docs/Proovd-Fable-prompt.txt`, `docs/Proovd-Fable-campaign-brief.pdf`, `docs/Proovd-campaign-template-map.pdf` | The public campaign page | `frontend/public/campaign-reference/`, `frontend/src/features/public/campaign/DesignedCampaignPage.tsx` |
| `docs/podcast-cd-player/` | Podcast post cards in Live Posts and Active posts | `frontend/src/surfaces/founder/founder-home-disc.css`, `FounderHomeDisc.tsx` |

**The Founder Dashboard** is the Founder's homepage (route campaigns/:campaignId/home). Its code:

- Screens and logic: `frontend/src/surfaces/founder/FounderHome.tsx` and the FounderHome*.tsx files beside it.
- Styles: `frontend/src/surfaces/founder/founder-home.css`, plus `founder-account.css` (bell, notifications,
  settings), `founder-home-stage.css`, `founder-home-disc.css`, `founder-home-x.css`, `founder-feedback.css`,
  `founder-payouts.css`, `founder-shop.css`.

When you are unsure how something should look or behave, find the closest piece of the dashboard and copy its
look and behaviour (section 4 says where each piece is).

Older design material is **not** a source. The August 2026 references were deleted on purpose; code comments
still name some of them (for example docs/design-refrence/Proovd-Campaign-Page-v2.html): do not look for them
or recreate them. Proovd DNA.md, PROOVD-MASTER.md and the old phase documents describe the style before the
rework and are wrong where they differ from this file.

## 2. Foundations

### How to read the dashboard's numbers

The dashboard is drawn from a 2000-pixel-wide design frame that scales with the window. In its CSS, a size like
`calc(28 * var(--p))` means "28 design pixels". At a 1600-pixel-wide window one design pixel is 0.8 CSS pixels;
the "≈ px" columns below use that. **New screens never use `--p` or `--u`** (see section 3).

### Colour

The page is always the off-white `--white` (`#FAFAFA`), light only (`color-scheme: only light`; there is no dark
mode). Text is green-black, never pure grey on white for important words. Mint `--brand` is the one action colour.

Use the token when one exists. A colour with no token may only be used in the role listed for it.

| Colour | Token | Role in the dashboard |
|---|---|---|
| `#41ed98` | `--brand` | Primary buttons, checks, links, the current menu section, focus rings, selected rings, chart highlights |
| `#fafafa` | `--white` | Page background; text and icons on `--brand` and on night-green panels |
| `#fff` | `--surface` | Text on the booking button; white fills inside cards |
| `#012d10` | `--darker` | Main text and headings on the page; outlines of light sheets; the dark scroll thumb |
| `#013f17` | `--dark` | Body text; hovered menu items |
| `#001407` | none | Night green: the big dark panels (chart panel `.home__panel`, bonus card `.home-bonus-card`), the active tab, dark menus |
| `#000` | none | Side-menu section names (`.home-menu__item`); the `rgb(0 0 0 / 82%)` overlay behind sheets |
| `#a2afa8` | `--grey` | Inactive tab labels; body text on night-green panels |
| `#9ea8a3` | none | Quiet secondary text: empty-list lines, roles under names |
| `#8c8c8c` | none | Timestamps and small counts |
| `#757575` | none | Soft table text and statuses |
| `#5f6d65` | none | Secondary text in settings |
| `#43634e` | none | Helper text beside checkboxes; loading lines |
| `#a5adaa` | none | Labels on money figures that are not yet reached |
| `#e8e8e8` | none | Table rules |
| `#f2f2f2` | none | List row dividers; hover fill on light choice cards |
| `#eef0ef` | none | Blank picture placeholders |
| `#f7f7f7` | `--grey-lightest` | Input field fill |
| `#1fb873` | none | Hover colour of mint text links and the add-chart link |
| `#42ed98` | none | Active column in the feedback charts (treat as `--brand`) |
| `#e9ffe1` | `--mint` | Pale mint fills (bonus slider track, light sections) |
| `#d2fbc2` | `--leaf` | Creator card in Quick Facts |
| `#d3fcc3` | none | Creators' share in money splits |
| `#e0f9ec` | none | Proovd's share in money splits; pale heart shapes in feedback |
| `#669370` | `--moss` | Text on the `--leaf` card |
| `#f7ff9e` | `--accent-yellow` | Campaign card in Quick Facts |
| `#fee7a6` / `#ff8d28` | none | Channel card in Quick Facts (fill / text); feedback highlights |
| `#53afff` / `#defafc` | none / `--accent-blue` | Posts card in Quick Facts (fill / text) |
| `#defafc` / `#0088ff` | `--accent-blue` / none | Post card in Quick Facts; feedback window bars |
| `#dffafc` / `#61aefe` | none | Review cards (fill / text) |
| `#a2f0f8` | none | Background behind illustrated avatars |
| `#0a84ff` | none | Count badges (`.home-menu__count`) and the "new" dot |
| `#ff2d55` / `#ffebef` | none | Destructive hover only (close/remove: red icon on pale red) |
| `#c3cbc7` | none | Disabled icons |
| `#00250d`, `#022d10`, `#013e17` | none | Near-duplicates of `--darker` / `--dark` in a few places; new code uses the tokens |
| `#1d9bf0`, `#2f3336`, `#71767b`, `#e7e9ea`, `#16181c`, `#111`, `#9146ff`, `#5966f2`, `#1877f2`, `#ff4500`, `#53fc18`, `#635aff` | none | Other companies' colours (X, Twitch, Discord, Facebook, Reddit, Kick, Stripe), only inside that platform's own post card or logo |

The pastel cards (yellow, peach, blue, leaf, pale blue) are the dashboard's "bento" colours: each pairs a pale
fill with a stronger text colour of the same hue. Use these pairs only, never a new pair.

### Type

Satoshi only (self-hosted, declared in `frontend/public/proovd.css`). Weights in use: 400 (body), 500 (labels,
menus, most UI text, the default), 600 (section titles), 700 (buttons, current items, emphasis). No italics in UI.
Letter spacing is normal; very large text tightens slightly (−0.01em).

| Use | Dashboard size | ≈ px at 1600 wide | Weight |
|---|---|---|---|
| Big figure (total views, money) | `.home-stat__word`, 78 design px | 63 | 500 |
| Side-menu sections, sheet titles | `.home-menu__item`, 39 | 31 | 500 (current: 700, `--brand`) |
| Task rows | `.home-tasks__label`, 36.8 | 29 | 500 |
| Primary button label | `.home-extras__book`, 28 | 22 | 700 |
| Section title in a bar | `.home-live__title`, 27 | 22 | 600 |
| Filter pill label | `.home-live__filter`, 27 | 22 | 500 |
| Body text on a dark panel | `.home-extras__pitch`, 22 / line 32 | 18 / 26 | 400 |
| Tab label | `.home-tab__label`, 20 | 16 | 500, underlined |
| Shop name in the header | `.home__shop-name`, 18.8 | 15 | 400 |
| Timestamps | `.home-news__when`, 17 (never under 11px) | 14 | 400 |
| Form field text | `.ff-birthday__field` | 16 | 400 |

### Shape

The dashboard is soft and rounded. **The `--radius: 2px` in `proovd.css` and the square `.btn` are the old style
and do not apply to new screens.**

| Element | Radius (≈ px at 1600 wide) |
|---|---|
| Counts, notes, scroll thumbs | pill (`999px`) |
| Avatars, icon buttons | circle (`50%`) |
| Bento cards (Quick Facts) | 45–55 design px (36–44) |
| Night-green panels, light sheets (side menu, notifications, settings) | 30–32 design px (24–26) |
| Booking and choice cards | 18–22 design px (14–18) |
| Primary and secondary buttons | 18–20 design px (14–16) |
| Filter pills | 10 design px (8) |
| Form fields | 9px (`.ff-birthday__field`) |

- **Edges are inset shadows, not borders**, for thin outlines (`box-shadow: inset 0 0 0 1px …`), so they stay
  sharp and never shift content.
- **Almost no drop shadows.** The one in use is under the floating tab bar (`.home-tabbar`):
  `0 10px 26px rgb(1 45 16 / 14%)` at design size.
- Primary buttons carry a soft inner glow: `inset 0 0 9px rgb(255 255 255 / 55%)` at design size.
- Dashed edges are drawn (SVG or background), not CSS `dashed`, so the dash length is exact.

## 3. Building a new screen

- **Normal responsive layout** (flex and grid, `rem`), not the dashboard's scaled canvas. Copy the dashboard's look,
  never its absolute positions or `--p`/`--u` units.
- **Tokens from `frontend/public/proovd.css`** for colour (section 2), spacing (`--sp-4` … `--sp-160`), page
  gutters (`--gutter`), max width (`--wrap`), reading width (`--measure`) and touch size (`--touch`, 44px).
- **Menus and dialogs** use the radix-ui package the dashboard uses (its DropdownMenu, Popover and Dialog parts),
  styled to the dashboard's look.
- **The shared components in `frontend/src/components/` carry the old look** (square buttons, 2px corners). The
  dashboard does not use them. On a new screen:

| Need | Use |
|---|---|
| Button | Dashboard button style (section 4, Buttons), not `Button` as it looks today |
| Card or panel | Dashboard bento card or night-green panel (section 4) |
| Menu, filter, dropdown | radix-ui DropdownMenu, styled as the dashboard's filter menu |
| Side sheet | radix-ui Dialog, styled as the dashboard's side menu sheet |
| Tabs | Dashboard tabs and panel |
| Loading the whole page | `SurfaceLoading` (as `FounderHome.tsx:277` does) |
| Text field | The field style of `.ff-birthday__field` (`frontend/src/surfaces/founder-flow/details.css:65`) |

If a shared component's behaviour is what you need (for example `Modal` or `Drawer` for focus handling), you may
use it, but restyle it to the dashboard look.

## 4. Pattern catalogue

Each piece: how it looks, how it behaves, where to copy it from, and how to build it on a new screen. Sizes are
design pixels with ≈ CSS px at 1600 wide in brackets. **Copy the look, not the `--p` construction.**

### Header

- **Looks:** A quiet row on the page's `--white`, no bar or border. Menu icon at the left; the shop's name
  (400, `--darker`) with a mint gradient link under it; the bell and the Founder's circular picture at the
  right. A page note, when there is one, is a pale mint pill (`#e9fdf3`) with a mint ring, centred.
- **Behaves:** The menu icon, bell and picture pop on hover (`home-icon-pop`). The header stays pinned while
  the page scrolls under it.
- **Copy from:** `founder-home.css:59` (`.home__toggle`, `.home__shop`, `.home__avatar`), `.home__head-note`
  at `founder-home.css:138`, the bell in `founder-account.css:21`; `FounderHomeHead.tsx`.
- **In a new screen:** A flex row with `--gutter` sides; picture 74 design px (≈ 60) circle; no background.

### Side menu sheet

- **Looks:** A light `--white` sheet with a 1.6-design-px `--darker` inset edge and about 31 design px (≈ 25)
  corners, over a black 82% overlay with a background blur. Section names large (39 [31], 500, `#000`); the
  current one `--brand`, 700, with a soft mint halo behind its letters. Counts as blue pills beside a name.
- **Behaves:** Opens from the menu icon (its close icon sits exactly over the icon). Hovered rows darken to
  `--dark` and nudge right about 7 design px; the halo fades in under the pointer. Sections not built yet keep
  the arrow cursor.
- **Copy from:** `founder-home.css:1014` (`.home-menu__overlay`), `founder-home.css:1035` (`.home-menu`,
  `.home-menu__item`, `.home-menu__count`); `FounderHomeMenu.tsx`. Notifications and settings use the same sheet
  from the right (`founder-account.css:78`, `.home-panel`).
- **In a new screen:** radix-ui Dialog with this styling; overlay `rgb(0 0 0 / 82%)` plus blur.

### Tabs and panel

- **Looks:** Tabs sit on top of a night-green (`#001407`) panel with 32 design px (≈ 26) corners, square where
  the tabs meet it. Inactive tabs are pale grey shapes (`--grey-light`) with `--grey` underlined labels; the active
  tab is a night-green shape joined to the panel, its label `--white`. A mint "add" link follows the last tab.
- **Behaves:** The dark shape slides to the chosen tab. Right-click on a tab opens a small floating bar (pin,
  close) that grows up out of the tab: pin turns mint, close turns red on hover. A pinned tab shows a small mint
  pin that pops in.
- **Copy from:** `founder-home.css:575` (`.home-tab`, `.home-tab__label`, `.home__panel`), `.home-tabbar` at
  `founder-home.css:897`; `FounderHomeAddChart.tsx`.
- **In a new screen:** Use these shapes and colours with normal layout; `Tabs` from the shared components only for
  its keyboard behaviour, restyled.

### Pills and filter menus

- **Looks:** A pill is a small rounded box (10 design px ≈ 8 corners), 1px border, a chevron or icon at the left,
  label 500. On the page: border `#cbcecd`, grey label at rest; when set, border `#77817e` and label `--darker`.
  On a night-green panel: border `#34c27b`, label `--white`, chevron `--brand`. The open menu is a light sheet
  with large corners and a `--darker` or `--brand` ring; each row has a mint check when chosen.
- **Behaves:** The menu grows out of its pill and shrinks back into it; the pill hides while it is open. Rows get
  no box: the highlighted row's label turns `--brand` (and in some menus nudges right).
- **Copy from:** `.home-pill` at `founder-home.css:823`, `.home-live__filter` at `founder-home.css:1203`,
  `.home-filter` at `founder-home.css:864`, `.home-filter__row` at `founder-home.css:962`;
  `FounderHomeFilter.tsx`.
- **In a new screen:** radix-ui DropdownMenu or Popover with this look.

### Charts and tooltip

- **Looks:** Charts sit on the night-green panel. Bars are rounded, glassy: a `--leaf` bar with a `--brand` core
  and white inner glows. Stacked parts are drawn in each source's own colour with a dashed edge. The tooltip is a
  small pale blue (`#dffafc`) card: date (400) over the value (500).
- **Behaves:** Bars grow from the axis on entrance. Hovering one slice brings it fully forward and sets the rest
  back. GSAP places the tooltip beside the hovered bar.
- **Copy from:** `founder-home.css:658` (`.home-chart`, `.home-bar`, `.home-bar__fill`), `.home-tip` at
  `founder-home.css:760`; `FounderHome.tsx`. Line charts: `.home-raised__card` at `founder-home.css:2497`.
- **In a new screen:** Follow `frontend/src/surfaces/founder/founder-home.css` for colours and the glassy fill;
  keep chart text `--white` / `--grey` on the panel.

### Big figures

- **Looks:** One very large number (78 [63], 500) with a short label, `--white` on the panel or `--darker` on the
  page. In money figures the cents sit a hair apart from the dollars.
- **Behaves:** Counts up from 0 on entrance when motion is on; without motion it shows the final number at once.
- **Copy from:** `.home-stat` at `founder-home.css:792`.
- **In a new screen:** At most one big figure per area; everything else steps down to the section 2 sizes.

### Bento cards

- **Looks:** Large rounded cards (45–55 design px ≈ 36–44 corners), each a pale fill with a strong text colour of
  the same hue (yellow, peach and orange, blue, leaf and moss, pale blue and blue; section 2). No border, no
  shadow.
- **Behaves:** Static; links inside follow the normal hover rules.
- **Copy from:** `founder-home.css:1110` (`.home-quick__card`, `.home-quick__card--campaign` and the others);
  `FounderHomeQuickFacts.tsx`.
- **In a new screen:** A grid of these for a summary page; on a phone they stack with 12px gaps.

### Night-green card

- **Looks:** `#001407` fill, 32 design px (≈ 26) corners, `--white` headings, `--grey` body text.
- **Behaves:** Hosts a primary button at its foot.
- **Copy from:** `.home-bonus-card` at `founder-home.css:1618`.
- **In a new screen:** The one dark surface for an important action or chart. Do not use `--dark` (`#013f17`)
  for it.

### Buttons

- **Looks:**
  - *Primary:* `--brand` fill, `--white` label 700, 18–20 design px (≈ 14–16) corners, 70 design px (≈ 56)
    tall, soft white inner glow. Full width of its card.
  - *Secondary on dark:* transparent, 2-design-px border `rgb(250 250 250 / 32%)`, `--white` label 500.
  - *Done:* pale mint (`rgb(65 237 152 / 12%)`) with a mint border, mint label and a check, Undo beside it.
  - *Text link (tertiary):* bold `--darker` words, underlined; mint links darken to `#1fb873` on hover.
- **Behaves:** A primary button that appears rises into place. Secondary's border brightens on hover. A
  confirm step replaces the button in place (Cancel beside the named confirm).
- **Copy from:** `.home-extras__book` at `founder-home.css:1774`, `.home-extras__gift` at
  `founder-home.css:1640`, `.home-extras__cancel` at `founder-home.css:1668`, `.home-extras__gifted` at
  `founder-home.css:1681`, `.home-set__link` at `founder-account.css:198`; `FounderHomeRelationship.tsx`.
- **In a new screen:** Build these as described; do not use the shared `Button` look.

### Choice cards

- **Looks:** Light rounded cards (18–22 design px ≈ 14–18 corners) for picking one option (an app, a time).
- **Behaves:** Hover fills `#f2f2f2`; the chosen one (`aria-pressed`) gets a 2-design-px `--brand` inset ring
  on `#effcf5`.
- **Copy from:** `.home-extras__app` at `founder-home.css:1752`.
- **In a new screen:** Buttons with `aria-pressed`, styled this way.

### Post cards

- **Looks:** The post's own picture filling a rounded card; platform cards keep their platform's look (X, TikTok,
  Discord, podcasts) in its own colours. Writing posts show their words with the picture across the foot.
- **Behaves:** Selecting a card turns it into a coloured frame: the content insets and a label appears under it.
  Video cards play in place; the play mark swells on hover.
- **Copy from:** `.home-post` at `founder-home.css:311`, `.home-live__card` at `founder-home.css:1235`;
  `FounderHomeCards.tsx`, `FounderHomeLivePosts.tsx`; podcast cards follow their own reference (section 1).
- **In a new screen:** Reuse these components rather than drawing a new post card.

### Tables and lists

- **Looks:** On the page's white: header row in small 600 text in `#707070`, 1px `#ececec` rules between rows
  and columns, a `#e8e8e8` line under the header; numbers right-aligned; soft text `#757575`. Lists (leaderboard, notifications)
  use `#f2f2f2` dividers and circular pictures.
- **Behaves:** Rows tint `#f3f6f4` on hover; pictures in a hovered row grow slightly. The header stays put while
  rows scroll; scrollbars are drawn as a pale track with a rounded dark thumb and only show when needed.
- **Copy from:** `.home-fb-table__grid` at `founder-feedback.css:190`, `.home-board__row` at
  `founder-home.css:1425`; `FounderHomeBackersTable.tsx`, `FounderHomeLeaderboard.tsx`.
- **In a new screen:** A real table element with these rules.

### Progress

- **Looks:** Money split bars: thin rounded segments, `--brand` for the Founder's share, `#d3fcc3` / `#e0f9ec`
  for others. Tasks: a dashed ring (`#001407`) per task.
- **Behaves:** Hovering a share brings it forward and dims the others. Finishing a task: the ring closes and
  shrinks away, a mint check pops in, and a line strikes the label left to right.
- **Copy from:** `.home-money__seg` at `founder-home.css:2273`, `.home-tasks__ring` at `founder-home.css:2391`;
  `FounderHomeMoney.tsx`, `FounderHomeTasks.tsx`.
- **In a new screen:** Same colours and the same finish moment.

### Notifications

- **Looks:** Rows in the right-hand sheet: a circular picture or a Proovd sticker, the name (500; 700 when new),
  a two-line excerpt, the time in `#8c8c8c`, and a blue dot when new.
- **Behaves:** A row turns white under the pointer; the list fades out at its foot.
- **Copy from:** `founder-account.css:131` (`.home-news__row`, `.home-news__when`); `FounderHomeNotifications.tsx`.

### Settings and forms

- **Looks:** Label above the field (500, `--darker`). Fields 52px tall, 9px corners, `#d3d8d5` 1px border,
  `--grey-lightest` fill, 16px text, placeholder `#65736b`. Checkboxes with their meaning beside them in
  `#43634e`.
- **Behaves:** On focus the border turns `--brand` and the fill a very pale mint, with no outline box.
- **Copy from:** `.home-set` at `founder-account.css:193`, `.home-set__label` at `founder-account.css:211`,
  `.ff-birthday__field` at `frontend/src/surfaces/founder-flow/details.css:65`; `FounderHomeSettings.tsx`.
- **In a new screen:** This field for every text input; labels always visible, never placeholder-only.

### Page scrollbar and docked section tab

- **Looks:** The page's own scrollbar is a slim rounded `--darker` thumb at the right edge. A small light tab
  docked at the bottom names the section in view (1px `--darker` border, 7 design px corners).
- **Behaves:** The thumb darkens to `--dark` when hovered or held and hides when idle. The docked tab opens a
  menu of sections that grows out of it.
- **Copy from:** `.home__page-rail` at `founder-home.css:567`, `.home__dock-tab` at `founder-home.css:973`;
  `FounderHomePageRail.tsx`.

## 5. States

- **Loading the whole page:** `SurfaceLoading`, with the subject in the reader's words, as
  `FounderHome.tsx:277` does ("your homepage"). Never a blank page.
- **Loading part of a page:** a centred Proovd sticker with one line in `#43634e`, over the area that is loading
  (`.home-shop__loading`, `founder-shop.css:23`).
- **Empty:** say so in words, never an empty table or chart. A Proovd sticker, a first line in `--darker` 500
  saying what is missing, a second line in `#9ea8a3` saying when it will appear: "Nothing yet." / "When someone
  backs you, it shows up here." (`.home-news__none` at `founder-account.css:186`,
  `FounderHomeNotifications.tsx:110`). The dashboard does the same for a campaign with no backers yet
  (`FounderHome.tsx:691`).
- **Error:** one sentence saying what could not be done, then the way to try again, inline where the content
  would be: "Your backers could not be read just now." with a Try again button (`FounderHomeBackersTable.tsx:283`).
- **Demo or notice:** a pale mint pill centred in the header (`.home__head-note`).

## 6. Motion

Motion is part of the style: things grow out of what opened them, settle with a slight overshoot, and nothing
moves without a reason.

- **Gate every animation** with `motionLive` from `frontend/src/components/anim.ts`: it is false when the motion
  runtime is missing or the user asked for reduced motion. The dashboard reads GSAP through it
  (`FounderHome.tsx:1511`).
- **Every CSS animation and transition has a `prefers-reduced-motion: reduce` override** that turns it off. Write
  one for each you add.

GSAP (entrances, charts, page changes), as the dashboard calls it:

| | Value |
|---|---|
| Ease | `expo.out` by default; `power3.out` / `power2.out` for smaller moves; `power3.inOut` for things that travel; `power2.in` for exits |
| Duration | 0.5–0.8s (0.3s for small exits) |
| Stagger | 0.05–0.08s between items in a list |

CSS (hover, press, open, close):

| Kind | Curve | Duration |
|---|---|---|
| Move and settle (labels nudging, things sliding) | `cubic-bezier(.22, 1, .36, 1)` | 0.3–0.5s |
| Pop with overshoot (pins, counts, checks appearing) | `cubic-bezier(.34, 1.56, .64, 1)` | 0.4–0.45s |
| Opening a floating bar | `cubic-bezier(.16, 1, .3, 1)` | 0.42s |
| Closing it | `cubic-bezier(.55, 0, 1, .45)` | 0.15s |
| Colour changes | `ease` | 0.2–0.25s |
| Icon pop on hover (menu, bell, avatar, close) | `home-icon-pop`: scale 1 → 1.14 → 1, `cubic-bezier(.45, 0, .25, 1)` | 0.55s |

Behaviours to keep:

- A menu grows out of the pill that opened it and shrinks back into it; the pill hides while the menu is open.
- Hovering a list or menu row nudges its label about 7px to the right.
- A new item pops in from small (`scale(.3–.4)`) with overshoot; a finished task's ring closes and a check pops in.
- A primary button that appears rises 14 design px into place while fading in.

## 7. Phone

The dashboard switches to its phone layout at **900px** (`founder-home.css:2650`): the same parts, stacked in
one column.

- Page padding 16px on the sides, 72px at the bottom (room for the docked bar).
- Gaps: 12px between cards, 24px between sections, 8px between wrapped filter pills.
- Each card scales to the phone's width from its own design width, so it keeps its proportions.
- Rows of tabs scroll sideways with no visible scrollbar; long lists get a max height and scroll inside.

New screens switch layout at 900px the same way. Separately, `proovd.css` halves border widths at 600px and
`anim.ts` treats 600px as "phone" for motion; keep both as they are. Touch targets are at least 44px (`--touch`).

## 8. Interaction and accessibility

- **Focus ring:** 2px solid `--brand`, 2px offset (`.home :focus-visible`). On night-green panels: 2px
  `--white`, 3px offset.
- **Menu rows never get a box.** The highlighted row is shown by its text: `--brand` in filter menus, darker and
  nudged right in the side menu, with a soft mint halo behind the current section.
- **Selected choices** (an app, a time) get a 2-design-px `--brand` inset ring on a very pale mint fill.
- **Hover** answers with movement or colour, not with shadows: labels nudge, icons pop, mint links darken to
  `#1fb873`.
- **Destructive actions** are neutral at rest and only turn red (`#ff2d55` on `#ffebef`) on hover or focus.
- **Ask once, in place.** An action that gives something away or ends something asks in the button's own place
  (Cancel beside the confirm button, which names exactly what happens), then shows that it is done with Undo
  beside it. No separate confirmation pop-up.
- **Disabled** controls turn pale (`#c3cbc7`) and stop moving on hover.
- **Counts** are white numbers in a `#0a84ff` pill; they pop in after their row.
- Pictures of people are circles; Proovd's stickers are drawn whole, never cropped to a circle.
- Every icon-only button has an accessible name.

## 9. UI wording

- **Buttons, tabs, section and menu names: Title Case, two or three words, a verb for actions.** From the
  dashboard: "Export CSV", "Terminate Relationship", "Withdraw", "Live Posts", "Sentiment Overview", "Talk to your
  Creator", "Send for approval" (short phrases with a small word may keep it lower case).
- **Messages are plain sentences with a full stop**, in the second person, saying what is true now: "Nothing
  yet.", "Nothing withdrawn yet.", "When someone backs you, it shows up here.", "US bank accounts only, for now.",
  "Straight to your own Stripe account."
- **Errors say what failed and give the next step**: "Your backers could not be read just now." with "Try again".
- **Confirm buttons name exactly what will happen** ("Gift Charles 5%", not "Confirm").
- An exclamation mark only for a real finish moment; the dashboard has one ("You’re all set to get paid!").
  Otherwise none, and no jargon.

## 10. Never

- A colour that is not in section 2, or a section-2 colour in a different role.
- Any font other than Satoshi.
- The old square style: `--radius` (2px) corners or the square `.btn` look on a new screen.
- Dark mode, or a page background other than `--white`.
- `--p` / `--u` units or absolute positioning copied from the dashboard into a new screen.
- Drop shadows for depth (the dashboard uses colour and inset edges instead).
- A border on a highlighted menu row.
- An empty table or blank area where there is no data yet (say so in words, section 5).
- Animation without a reduced-motion override, or GSAP called without `motionLive`.
- Following Proovd DNA.md, PROOVD-MASTER.md, old phase documents, or reference files named in code comments
  that no longer exist.

## 11. Checking your work

Before calling a screen done, open it next to the Founder Dashboard (or next to its own reference, section 1) at
1600px wide and again at 375px wide, and compare:

1. Colours: every colour is in section 2 and in its listed role.
2. Type: Satoshi, the weights and relative sizes in section 2.
3. Shape: rounded as in section 2; no square buttons; no drop shadows.
4. Spacing rhythm: as airy as the dashboard; nothing crammed against an edge.
5. States: loading, empty and error each look like section 5.
6. Motion: things grow from where they came from; reduced motion turns it all off.
7. Phone: one column under 900px, 16px sides, nothing cut off, every target at least 44px.
