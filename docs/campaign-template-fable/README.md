# Paid-preorder campaign template (design, 27 November 2026)

The design answer to `docs/Proovd-Fable-prompt.txt` and `docs/Proovd-Fable-campaign-brief.pdf`: the public campaign page a buyer opens from an affiliate's link, as a Design canvas of artboards. The build follows `SPEC.md` (the winning concept, "The Slip"), which came out of `RESEARCH.md` (six research digests on buyer psychology, conversion and AI design tells) and `CONCEPTS.md` (four concepts scored by three judges). Everything on the boards is illustrative: the product Tidewater, its founder, every affiliate, post, number and date.

## What is in `project/`

Each `.dc.html` file is one artboard in the same Design Component format as `frontend/public/campaign-reference/Main.dc.html`:

| File | Board |
| --- | --- |
| `Main.dc.html` | The template itself: desktop, no founder designs, one affiliate post, one plan, referred arrival. Takes a `variant` prop. |
| `ThreePlans.dc.html`, `WithShots.dc.html` | The same campaign with three plans (a segmented control in the slip) and with the founder's four designs. |
| `Phone.dc.html`, `PhoneFirst.dc.html` | The same campaign at 390px, full length and the first 844px viewport. |
| `Full.dc.html` | Four designs, seven posts by five people, three plans (one capped, one sold out), goal reached, every optional section. |
| `Branded.dc.html` | Founder logo mark with one solid accent. |
| `Coverage.dc.html` | The nine founder-design × affiliate-post combinations, rendered from the template. |
| `Formats.dc.html` | 25 affiliate post formats in the 376:556.5 frame. |
| `States.dc.html` | Sold out, closed (goal met and missed), stopped, paused after the charge, preview, loading, retry, unavailable. |
| `Handoff.dc.html` | The eight rules the template follows, on one screen. |
| `PostCard.dc.html` | The post frame component (one branch per format). |
| `data.js`, `campaign.css` | The illustrative data and variants, and the stylesheet. Inter is loaded from Google Fonts in each board's helmet. |

`HANDOFF.md` holds the proposed-versus-existing table and the coverage table against the brief and the repository. Its rules section still describes the previous round; `SPEC.md` is the current authority until it is rewritten.

## Previewing locally

`.claude/launch.json` has a `design` server (a static server on port 5180 over this folder). Open `http://localhost:5180/project/Main.dc.html`, or any other board. `project/support.js` is a local copy of the canvas runtime so the boards render outside claude.ai; it is not part of the published canvas.

The canvas: https://claude.ai/artifact/4bnU7FtM5K7H2hrLkz7xYW (private until shared).
