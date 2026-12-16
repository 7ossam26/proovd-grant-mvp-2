# Working on Proovd's screens

This file is about design only: how screens look and behave. It applies to every UI or UX change, however
small.

## Before any UI or UX work

1. Read `DESIGN.md` at the repo root. It is the design guide, written from the code as it is now.
2. Find which reference governs the screen you are touching (`DESIGN.md`, section 1):
   - **A screen with its own current reference follows that reference.**
   - **Every other screen follows the Founder Dashboard** (`frontend/src/surfaces/founder/FounderHome.tsx`,
     `frontend/src/surfaces/founder/founder-home.css`).
3. Find the closest existing piece in the dashboard (`DESIGN.md`, section 4) and copy its look and behaviour.

## Rules

- Colours only from `DESIGN.md` section 2, each in its listed role. Use the `frontend/public/proovd.css` token
  when one exists (`--brand`, `--white`, `--darker`, `--dark`, …). No new colours.
- Satoshi only. No new fonts.
- The dashboard's rounded shapes. The square `.btn` and `--radius` (2px) corners are the old style: do not use them
  on new screens, and do not use the shared `Button` look as it is today.
- New screens use normal responsive layout. Never copy the dashboard's `--p` / `--u` units or absolute positions.
- Menus and dialogs: the radix-ui package, styled as the dashboard's.
- Gate every animation with `motionLive` (`frontend/src/components/anim.ts`) and give every CSS animation a
  `prefers-reduced-motion: reduce` override.
- Phone layout under 900px; touch targets at least 44px (`--touch`).
- Light only. No dark mode.
- Loading, empty and error states as in `DESIGN.md` section 5. Never an empty table.

## What not to follow

- The August 2026 design references were removed on purpose. Code comments still name some of them (files like
  docs/design-refrence/Proovd-Founder-Admin.html). Do not look for them and do not recreate them.
- Proovd DNA.md, PROOVD-MASTER.md and the old phase documents (kept outside this repo) describe the style before
  the rework. Do not follow them where they differ from `DESIGN.md`.
- Comments in `frontend/public/proovd.css` about radius, buttons or other style rules describe the old style
  where they differ from `DESIGN.md`.

## Before you call it done

Put the screen next to the Founder Dashboard (or its own reference) at 1600px and 375px wide and go through
`DESIGN.md` section 11.
