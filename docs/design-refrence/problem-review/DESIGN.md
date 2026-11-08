---
name: Problem and solution review
description: Shared answer review based on the supplied problem confirmation screenshots.
colors:
  paper: "#fafafa"
  ink: "#013f17"
  mint: "#34eb98"
  edit: "#669370"
  edit-hover: "#e9ffe1"
  selection: "#a5f6cb"
typography:
  headline:
    fontFamily: "Satoshi, sans-serif"
    fontSize: "4.6729cqw"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Satoshi, sans-serif"
    fontSize: "3.7383cqw"
    fontWeight: 400
    lineHeight: 1.33
    letterSpacing: "-0.015em"
  label:
    fontFamily: "Satoshi, sans-serif"
    fontSize: "2.8cqw"
    fontWeight: 700
    letterSpacing: "-0.02em"
  display:
    fontFamily: "Satoshi, sans-serif"
    fontSize: "4.486cqw"
    fontWeight: 900
    lineHeight: 1.2
rounded:
  frame: "2.9885cqw"
  sheet: "1.3793cqw"
  confirm: "1.84cqw"
spacing:
  frame-inset: "1.9923cqw"
  confirm-gap: "4.25cqw"
---

# Problem review

## Overview

The user's supplied screenshots and Figma measurements are the visual authority for the problem and solution reviews after invitation. Both screens share the responsive layout and editing morph. The invitation and global design rules remain outside scope. Implementation lives in `ConfirmAnswer.tsx`, adjacent `problem-review.css`, and `problemReviewIntro` in `frontend/src/components/anim.ts`.

## Colors

Proovd white (#FAFAFA) fills the page and answer sheet on both screens, verified from rendered styles. Ink carries the heading, answer, and frame. Mint fills the confirmation with paper-colored lettering. Muted edit green supplies the dashed capsule, pencil, and scrollbar. The editable textarea has no additional focus ring. Hover and selection use the corresponding pale green tokens.

## Typography

The existing Satoshi family supplies the medium heading, regular answer, bold edit label, and heavy confirmation. Container-relative desktop sizes preserve the reference proportions. The existing `/assets/sticker-problem.webp` is decorative; the accessible heading retains its complete sentence.

## Layout

The 2048x1265 reference centers a 1070px column at x489. The frame begins near y377 and is 522px tall; the confirmation begins near y945 and is 118px tall. Figma geometry is outer 2610x1272 with radius 78, inset 52, and inner 2506x1168 with radius 36.

Desktop column width is `min(52.25vw, 84.6svh, 1070px)`. Frame height is `48.7356cqw`, with padding `6.17cqw 5cqw 11.8cqw`. The stage fills at least the small viewport height.

Reflow applies at width <=900px **or** height <=600px. Column width becomes `min(100%, 640px)` with safe-area-aware padding and a 16px horizontal minimum. The frame is at least 340px tall. Headline size becomes `clamp(24px, 4.486cqw, 32px)` and answer size `clamp(18px, 3.7383cqw, 24px)`. Edit is 112x44px with 20px text; confirmation is at least 58px tall. Short viewports scroll vertically instead of shrinking text.

## Elevation & Depth

White inset shadows illuminate the dark frame asymmetrically and soften the mint confirmation. Exact shadow expressions live in the sidecar. This reproduces the supplied material treatment without creating global shadow tokens.

## Shapes

The frame follows outer dimensions 2610×1272 and inner dimensions 2506×1168: a uniform 52-unit inset, scaled with the frame width. Reflow retains this inset and uses 22px outer and 13px inner read-state corners. Edit mode morphs to 9.5px outer corners and square inner corners. The desktop column widens from 1070px to 1210px maximum; narrow screens retain readable reflow. The edit capsule starts with an SVG dashed outline and pencil, becoming a larger solid-outline Done button while editing. Confirmation is a broad rounded rectangle.

## Components

- **Answer:** retain dynamic saved text, the labeled native textarea, and scrolling for long answers. Clicking the read-only problem text enters edit mode, as does the edit button. Never substitute screenshot sample copy.
- **Edit and confirmation:** retain autosave, focus and caret placement, empty-answer refusal, save flush, and navigation including return to positioning. While editing, the forward CTA collapses and leaves keyboard navigation and the accessibility tree. Each screen saves only its own answer; Confirm Solution proceeds to reach.
- **Motion:** one GSAP sequence reveals heading, sticker, frame, answer, edit, and CTA using opacity and transforms; CSS owns geometry. Base durations are 0.65s, 0.7s, 0.75s, and 0.6s for the remaining controls, with existing runtime duration scaling. Easing is `power4.out`, except the sticker's `back.out(1.35)`. The existing edit headline motion and CTA collapse remain.
- **Fallback and cleanup:** reduced motion skips the intro and disables the CTA transition. A live preference change finishes the intro. A 2s fallback clears staged styles. Cleanup kills timelines/tweens, clears the timer, and removes the preference listener; entering edit first stops the intro.

The edit-state heading is "Tell us what we got wrong..." without the sticker; the editable answer is muted green-gray (#85928b). The frame, column width, inset corners, and Done control morph over 0.55s with cubic-bezier(.22,1,.36,1), alongside the existing GSAP heading transition. Reduced motion removes the morph transitions. Both review screens use this behavior. Solution currently uses the existing `/assets/sticker-solution.webp` lightbulb; its colors differ slightly from the newly supplied upload, whose local source is not yet available.

Solution extension verification: 16 focused tests passed, production build passed. Browser checks confirmed the solution artwork, click-to-edit, 9.5px outer and 0px inner edit corners, no textarea outline, Done restoring confirmation, and #FAFAFA backgrounds on both routes.

## Do's and Don'ts

- Do preserve screenshot composition, the existing sticker, local colors, and real saved text.
- Do preserve application behavior and allow vertical scrolling on narrow or short screens.
- Don't apply these styles or the small-screen exception to unrelated screens or global design rules.

Verification: the implementing agent measured the reference-size frame at x489/y378.09, 1070x521.47, and CTA at x489/y945.03, 1070x118.06. Mobile 390x844 had no overflow; 1024x400 used a 640px column, 23.925px answer text and 20px edit text with vertical scrolling and no horizontal overflow. The independent reviewer assessed source and numerical evidence only, without inspecting screenshots. The short-viewport finding is resolved. The implementing agent reported 14 focused checks passing, zero failures, and a successful final production build including that fix.
