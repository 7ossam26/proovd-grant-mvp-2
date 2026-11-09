# Founder campaign design reference

Imported from the owner's `clipzy-campaign.zip` on 8 November 2026. The campaign's imagery, content, offers, and interaction design are the supplied Clipzy demonstration. They are not generated founder content or an active campaign.

`editor.html` wraps `Main.dc.html`. `proovd-editor.css` supplies Proovd's existing Satoshi, mint, and deep-green editor chrome; the campaign retains its own brand palette. `content-overrides.js` also styles the editing controls inside the campaign's shadow root.

Content edits, brand settings, and panel width save in localStorage when browser storage is available, scoped by `?campaign=<campaignId>` through `proovd-scope.js`. They are browser-local design edits, never backend review submissions or published changes. The parent separately remembers a completed reveal in sessionStorage for each campaign. The sample purchase controls retain the supplied reference behavior and do not connect to the application's payment API.

The editor accepts Proovd control messages only from its exact same-origin parent; its separate editing protocol accepts messages only from the exact same-origin inner frame. It emits `proovd:campaign:ready` when the inner page renders, and `proovd:campaign:replay` and `proovd:campaign:continue` from the preview bar. The parent can send `proovd:campaign:ping` to repeat readiness, or `proovd:campaign:mode` with `mode: 'edit' | 'preview'`.

The parent owns the reveal, status dialog, and navigation. The founder-flow campaign reveal route shows this experience only in pitch-demo mode; otherwise it uses the existing campaign preview. For a campaign ID, the animation reads the founder's saved answers while the embedded page remains the Clipzy reference. The explicit `reference` ID uses supplied Clipzy copy for the animation too.
