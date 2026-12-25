# Phase 08D: Customization Functional Repair

## Status

PASS. Browser verification completed 27/27 checks, including iframe reload restoration.

## Root cause and repair

The parent previously sent `ETERNAL_ROSE_CUSTOMIZE` from iframe `onLoad`, which did not prove the renderer listener was installed. The first customization could be lost during reload. The renderer now initiates a bounded READY retry handshake; the parent validates the exact iframe window and expected same/opaque origin, sends the latest accepted personalization, and receives `ETERNAL_ROSE_CUSTOMIZED` after application.

The parent retains accepted data in state/ref and `sessionStorage` key `cl-customization`. Repeated messages are safe because application is idempotent. Cancel never mutates accepted data. The gift page never reads this key, so verified gift data remains authoritative.

`targetOrigin="*"` remains necessary only when sending to the `allow-scripts` sandboxed preview because its origin is opaque. Delivery targets the specific `iframe.contentWindow`; receivers validate source window, origin, type, session ID, and schema. No payment credential or recovery proof is sent.

## Verification

- `node scripts/verify-customization.mjs`: 27 passed, 0 failed.
- Covered recipient, sender, multiline message, counter, five colors, format, apply, second update, cancel, reopen, authenticated source, iframe reload, and page errors.
- Evidence: `test-evidence/customization-08d/verification.json` and screenshots.

## Files

- `src/pages/ProductDetails.jsx`
- `src/lab/lib/livePreview.js`
- `public/lab-previews/eternal-rose/app.js`
- `scripts/verify-customization.mjs`

No commit, push, or deployment was performed.
