# Design requirements

Apply this exact instruction to **every new screen**, including any new screen discovered during implementation. Reuse it verbatim in any follow-up prompt that builds one.

> Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements

## Choose the closest model before coding

Read [AGENTS.md](../../AGENTS.md) and [DESIGN.md](../../DESIGN.md) first. Compare with the actual current component and its adjacent CSS. Record which model you chose.

| Surface | Model and behavior |
|---|---|
| Single task or confirmation | Founder invitation and `FlowPage.tsx`. Mirror EmailStep, ConfirmAnswer or InterviewStep according to task. One short headline, at most one supporting line, one coherent task and a clear primary action. Use the existing Back and Help interactions. |
| Dashboard or management | Designed `FounderHome.tsx` and its sheets, relationship cards, tables, charts and states. Reuse real navigation and components, keeping role-specific data private. |
| Existing Admin workspace | Keep PanelShell, the existing stage hierarchy, admin-founders.css and the dedicated affiliate reference. Fit new content to the host. |
| Existing public page | Preserve the current campaign reference, approved product branding and mobile template. Use the same approved offer in preview, embedded checkout and the normal route. |

The August dashboard and old square shared component styling are obsolete. Production routing must reach the designed pages without toggling pitch mode. New pages use responsive layout, spacing tokens and rem sizes. Avoid copying fixed canvas dimensions or absolute positioning. Follow the existing reference exceptions in DESIGN.md.

## Required checks

- Use Satoshi, the current weight hierarchy, green and mint tokens, rounded corners, genuine Proovd assets, existing input focus states and Radix interactions.
- Use the flow entrance once. Respect motionLive, Back direction and reduced motion for every JS and CSS animation.
- Use the existing concise tone. Put optional explanations in Help. Keep amounts, schedule, required disclosures, exact legal notices and choices visible at the decision. Never shorten the B3 notice or 23.1 acknowledgment.
- Show useful loading, empty, failure, retry, disabled and completed states. Preserve typed answers after failure. Avoid example data in ordinary accounts.
- Compare against the model at 1600px and 375px. Check 600px step and 900px overview breakpoints, 44px targets, readable text, keyboard paths, focus return, long URLs, zoom and no horizontal page overflow.
- Save actual screen and reference evidence, state and viewport in the checkpoint handoff. Reuse a single browser session across adjacent changes. Group F checks the normal production build again.
