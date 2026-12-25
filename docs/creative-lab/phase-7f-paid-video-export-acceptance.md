# Phase 7F — Paid Christmas Video Export Acceptance

## Result

The missing export-control defect is fixed locally. The authorized Christmas export modal now opens and unlocks through the real parent/iframe handshake. Actual downloadable MP4/WebM acceptance remains **BLOCKED** because the browser encoder did not emit a download within the 600-second test window.

## Confirmed root cause

Two protocol/lifecycle issues combined:

1. `VideoExportModal` is lazy-mounted only after the user opens the export controls, so it could miss the one-time authorization message sent during the iframe's initial ready handshake.
2. The parent transport sends `version` and `authorization` inside `event.data.payload`, while the Christmas bridge and modal read those fields from the top level. The session ID arrived, but the authorization value was discarded.

This left the modal showing `Waiting for purchase authorization from the gift page` and disabled the Generate action even after server verification succeeded.

## Repair

- Updated the editable Christmas source at `D:\creative-lab-sources\christmas-magic-3d\src\components\ui\VideoExportModal.tsx` to:
  - recover the bridge session when the lazy modal mounts;
  - request a fresh parent acknowledgement;
  - accept the existing transport payload shape;
  - use only the scoped export authorization returned by the parent.
- Updated `public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js` to:
  - unwrap the existing payload shape;
  - require `version === 1` and the trusted parent;
  - retain the scoped session authorization for a subsequently mounted modal.
- Rebuilt the standalone source with Vite and replaced only the integrated Christmas preview assets under `public/lab-previews/christmas-magic-3d/` using the existing build workflow. Eternal Rose source, assets, ZIP, pricing and configuration were not changed.

No purchase proof, recovery code, credential or private storage token is sent to the iframe.

## Browser verification

Using the isolated local mock environment (`christmas-magic-3d`, `download_video`, INR 10):

- Checkout and simulated payment completed.
- `/api/lab/verify` returned a verified, video-eligible purchase.
- `/lab/export-video/<order>` rendered the verified Christmas export page.
- The embedded Christmas preview opened the greeting and displayed the `Download Video` control.
- The export modal opened with the real iframe authorization handshake.
- After the repair, the modal no longer displayed the waiting-for-authorization state (`waiting: false` before any synthetic probe).
- The iframe recorded the parent `CHRISTMAS_EXPORT_AUTHORIZED` message and the scoped authorization state was present.

### Media acceptance

**BLOCKED / NOT VERIFIED:** A real 13-second 720p/30 FPS WebM export was started through the unlocked modal. The frame-by-frame browser encoder remained active for the full 600-second timeout and no download event was emitted. No file was retained or presented as valid evidence. MP4 was not attempted after the WebM timeout. Therefore there is no truthful ffprobe frame-count, duration or audio result for this phase.

The remaining work is to diagnose the long-running browser encoder (or run it in a supported headed/browser environment) and then verify actual MP4 and WebM files with ffprobe. No synthetic or duplicated-frame output was substituted.

## Security and regression checks

- Christmas entitlement, gift, source and authorization tests remain passing.
- Cross-product/cross-option authorization remains protected by the existing server services.
- Existing Eternal Rose behavior and archive were not modified.
- Production checkout remains disabled; no Vercel variables or deployments were touched.
- Standalone Christmas source TypeScript check: passed.
- Standalone Christmas Vitest suite: **18 passed, 0 failed**.
- Standalone ESLint: passed (elevated execution was required by Windows parser workers).
- Standalone Vite build: passed.
- Portfolio focused/full regression: **278 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- Portfolio ESLint: passed.
- Portfolio production build: passed.
- `npm audit --omit=dev`: **0 vulnerabilities**.
- `git diff --check`: passed, with existing Windows line-ending warnings only.

## Changed files

- `D:\creative-lab-sources\christmas-magic-3d\src\components\ui\VideoExportModal.tsx` (editable source)
- `public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js`
- `public/lab-previews/christmas-magic-3d/index.html`
- regenerated hashed files under `public/lab-previews/christmas-magic-3d/assets/`
- this report

Temporary browser scripts and failed export artifacts were removed. The local dev server was stopped. No commit, push, deployment, payment order, ZIP replacement or environment change was performed.
