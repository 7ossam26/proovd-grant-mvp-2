---
name: Scribble invitation landing
description: Surface-only record of the supplied invitation design and its React integration.
colors:
  paper: "#fafafa"
  ink: "#002d0f"
  mint: "#41ed98"
  mint-fill: "#eaffe1"
  muted: "#9b9b9b"
  muted-phone: "#b8b8b8"
typography:
  display:
    fontFamily: "Scribble Satoshi, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(40px, min(6.4vw + 10px, 11vw), 132px)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Scribble Satoshi, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(22px, 2.4vw + 8px, 56px)"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Scribble Satoshi, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(12px, 0.3vw + 9px, 15px)"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "Scribble Satoshi, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.06em"
---

# Scribble invitation landing

## Overview

The visual authority is `C:/Users/seifs/Downloads/once-a-scribble.html`. This record applies only to the invitation landing at `/draft/:token`; it does not replace the project's global design system or redesign later onboarding.

The supplied intro morphs everyday idea scraps, scatters them around a personalized invitation, and reveals a large mint lettered Accept Invite control. It is integrated as a native React component in `frontend/src/surfaces/founder-flow/scribble-invitation.js`, with adjacent scoped CSS and a TypeScript declaration; `InviteClaim.tsx` supplies application data and actions.

## Colors

Paper is the page background; ink carries headings; mint highlights the product name, CTA outline and HELP. Mint-fill supplies the CTA's pale letter interiors. Muted tones carry the legal text, with a lighter phone variant. These are surface-local values.

## Typography

The supplied variable Satoshi font is locally registered as **Scribble Satoshi** (normal, weights 300–900). The CTA uses display typography, the personalized sentence uses title typography, and terms and HELP use body and label typography. The intro uses weight 500 at `clamp(24px, 2.4vw + 12px, 44px)`.

Recipient and product names come from the validated draft. The accessible heading retains the complete sentence ending in “off the ground.” while the visible final word cycles through the scraps. Long names wrap within the available title width.

## Layout

The surface fills the viewport. Desktop cutouts occupy scattered positions around the centered title, CTA and terms; layout measurements keep pictures away from that content. Below 640px, six pictures use measured bands above and below the invitation. The CSS phone override ends at 639.98px. Safe-area-aware horizontal padding has a 16px minimum.

On phones, the title uses `clamp(26px, 7.5vw, 33px)`, CTA `clamp(34px, 12vw, 52px)`, terms 9px and HELP 11px. Title width is capped at `min(22em, 100%)`; the first phrase can wrap while “off the …” stays together. This landing opts into small screens; the later onboarding desktop gate remains.

## Elevation & Depth

Depth comes from the supplied transparent cutouts, their tilt, morphing and spring motion, plus the CTA's outlined letters and sheen. The integration preserves the source imagery and animation rather than adding a card or shadow system.

## Components

- **Assets:** `napkin.webp`, `notebook.webp`, `email.webp`, `whiteboard.webp`, `phone.webp`, `sticky.webp` and `satoshi.woff2` live under `frontend/public/assets/scribble-invite/`. SHA-256 comparisons verified every file is byte-identical to its embedded source asset.
- **Intro and scatter:** preserve the source's WebGL morph, two passes, spring parameters, timing schedule and scatter placement. The sidecar records representative timings; the component remains the executable source of truth.
- **Invitation:** fetch and validate the draft before mounting the design. Unavailable links retain the existing failure surface. The route wrapper keys the subtree by token, preventing a previous invitation from surviving a token change.
- **Accept Invite:** navigates through the existing flow transition to the Problem step for the current token. HELP opens the existing invitation help drawer; legal links target `/terms` and `/privacy`.
- **Motion fallback:** reduced motion or unavailable WebGL lands directly on the static invitation. Failed image/engine setup also uses that fallback. Reduced-motion startup does not enable replay. Normal-motion replay is scoped to the invitation and excludes buttons and links. Effects clean up frame loops, timers and listeners.

## Do's and Don'ts

- Do preserve the supplied images, typography, animation and composition as this surface's authority.
- Do keep recipient and product names dynamic, including long-name wrapping.
- Do preserve valid-token-first rendering and the existing next-step/help destinations.
- Don't apply these tokens or the small-screen exception to unrelated surfaces.
- Don't infer new backend, claim or consent behavior from the reference's CTA or legal copy. None of those behaviors changed.

Verification evidence: the implementing agent checked desktop 1280×720 and mobile 390×844, including the corrected mobile title overflow. The independent review covered source and behavior only, without browser inspection or screenshots. This document makes no test-suite success claim.
