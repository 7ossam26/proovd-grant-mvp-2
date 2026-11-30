# Asset Studio

A local page for every hardcoded asset in this repo: what it is, where the app
shows it (as a screenshot with the spot ringed), and a way to replace it.

## Start it

From the repo root, with the app's dev servers running (Vite on 5173, backend on 3100):

```
node tools/asset-studio/server.mjs
```

Open http://localhost:5190. The first time only, run `npm install` inside
`tools/asset-studio` (it adds `playwright-core`, nothing in the app changes).

## What it does

- **Inventory.** Every picture, video, font, audio file and served static file in
  `frontend/public`, `docs/`, the design folder and the repo root, grouped by the
  part of the app whose code names it, biggest first. Build output, `node_modules`,
  `.development-storage/`, `.claude/dev-uploads` and `.playwright/` are skipped.
  Below the grid: asset links to other sites, large inline assets (base64 and big
  inline SVGs), and files deleted in the working tree.
- **Where it shows.** *Take screenshots* opens each page in `pages.json` at desktop
  (1440×900) and phone (390×844) size in a hidden Chromium, records every file the
  page draws and where, and keeps a screenshot. Each asset then shows a close-up
  with a dashed mint ring round it. Add any other page under *Pages*.
- **Replace.** Drop a file on a card, or in the asset's sheet. You see old and new
  side by side before anything changes. A different picture format is converted
  to the original one so the code keeps working.
- **Only on some screens.** For a picture seen on more than one screen, choose
  *Only on the screens I pick* and tick them. The new file is saved next to the
  old one. The studio finds, from React's dev build, the line that hands the
  picture's address to the element on those screens, wraps it in
  `screenAsset(...)`, and adds one swap line to `frontend/src/lib/screen-assets.ts`
  (created the first time) naming the picked screens' addresses. On those screens
  the old address becomes the new file; everything else, including a Founder's
  own uploads, passes through untouched. You see the exact edit before anything
  is written. Screens that share one address (the dashboard's sections) change
  together, and the studio says so.
- **Only in some lines of code.** *Only in the lines of code I pick* points the
  ticked lines at the new file instead. Lines that build the name from a
  pattern (`avatar-${n}.webp`) cannot be split this way and are greyed out.
- **Smaller copies.** *Make a smaller copy* re-encodes in the same format and name
  (palette PNG, mozjpeg, WebP q78–85, H.264/VP9, 96 kbps MP3). When the screenshots
  show a picture drawn far smaller than it is stored, *Make a copy N px wide* also
  shrinks it to 2× its widest drawn size.
- **Versions.** Files that are one picture saved again are shown together: an exact
  copy, the same picture at another size, or one that is another zoomed in (cut
  tighter, mirrored, masked round or with rounded corners, even a small part of a
  bigger picture). Keep the widest and draw the rest by code (below).
- **Unused.** The *Unused* filter shows every file the app does not use: unused
  files in `frontend/public` plus design references and other repo files.
- **Delete.** *Delete permanently…* in an asset's sheet, or *Select* to pick many
  (*Select all shown* works with any filter) and delete them together. The
  confirmation lists the files, says which are not in git (gone for good), and
  names the code lines that still use any of them. No copy is kept and the studio
  cannot undo it; git can restore tracked files until the deletion is committed.
- **Copy as PNG / Download as PNG.** Any picture, SVG (drawn at least 1024 px
  wide) or video frame, converted to PNG. Copying needs a normal browser tab on
  localhost; the desktop app's built-in browser blocks the clipboard.
- **Undo.** Every replace keeps the old file in `data/backups/`. Undo puts files
  and edited code lines back; it refuses, and says which line, if a line was
  edited by hand since.

## Pictures drawn by code

Some addresses the app uses have no file of their own: `frontend/derived-pictures/`
draws them from another picture, in dev (a Vite middleware) and into the build. The
avatar characters are stored once, as `assets/avatars/cutout-NN.webp`; their round
profile pictures, the parade tiles, the sample creators' round faces and the dashboard
squares are drawn from the cut-out with numbers measured from the files they replaced
(`pictures.mjs`). To change a character, replace its cut-out here; every version follows.
Sample photos work the same way: each is kept once, at its widest, and its tighter copies
are boxes cut from it (David's portrait from the first dashboard post, the Financial Audit
square, podcast cover and round faces from the campaign page's podcast still, and so on).
A source starting with `/` is anywhere in `frontend/public`; otherwise it is under `assets/`.
The studio does not list those drawn addresses as files.

A name built in pieces (`asset(\`avatar-${number}\`)`, where a helper adds the folder and
extension) cannot be resolved by the scan, so a picture that fits such a pattern is shown
as "maybe used" and is never put under Unused.

## Sign-ins

Founder pages need a signed-in Founder. The studio makes two local test Founders
once through the development-only `/draft/reference` route (one left at the draft
stage, one with a campaign) and reuses them from `data/sessions.json`. *Make new
test Founders* in *Pages* starts over; each one adds a test Founder to the local
database, as walking the flow by hand does.

Admin pages use the studio's own browser profile in `data/profile`. Press *Sign in
for Admin pages*, sign in in the window that opens, close it, then shoot again.

## Files

- `server.mjs` — the local server (loopback only, refuses other hosts and
  cross-site posts; only serves files that are in the inventory).
- `lib/scan.mjs` — finds assets and every code reference, including paths built
  from constants (`${DASH}/x.webp`) and patterns (`avatar-${n}.webp`).
- `lib/families.mjs` — groups versions of one picture; `lib/crops.mjs` finds the zoomed-in ones.
- `lib/media.mjs` — dimensions, thumbnails, video posters, size estimates, smaller copies.
- `lib/crawl.mjs` — the screenshot crawler.
- `lib/edit.mjs` — points chosen code lines at a new file name and back.
- `pages.json` — the pages it shoots. `data/` — everything it makes (git-ignored).

Settings: `ASSET_STUDIO_PORT`, `CHROME_PATH` (else the newest Playwright Chromium
under `%LOCALAPPDATA%\ms-playwright` is used).
