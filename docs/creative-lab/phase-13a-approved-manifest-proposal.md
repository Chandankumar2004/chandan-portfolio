# Phase 13A Approved Manifest Proposal

Nothing is staged. The following is the explicit proposed release set, subject to owner review.

## Include — modified tracked files

- `api/lab/webhook.js` — webhook security/payment behavior.
- `package.json` — dependency versions and test/build scripts.
- `package-lock.json` — npm lockfile for Router 7/Vite 8.
- `public/lab-previews/eternal-rose/app.js` — preview repair.
- `scripts/csp.test.mjs` — CSP regression coverage.
- `scripts/legal-pages.test.mjs` — approved legal configuration coverage.
- `scripts/notification-render.spec.mjs` — Vite 8 React harness compatibility.
- `scripts/payment-verification.test.mjs`, `scripts/preview-registry.test.mjs` — existing regression updates.
- `src/components/canvas/Earth.jsx` — Earth rendering/performance repair.
- `src/components/lab/notifications/notificationMapper.js` — notification safety.
- `src/lab/lib/eternalRoseAnimation.js`, `livePreview.js`, `videoExport.js` — Creative Lab repairs.
- `src/lab/lib/legalConfig.js` — approved Chandan Kumar/email only.
- `src/pages/GiftPage.jsx`, `ProductDetails.jsx`, `VideoExportPage.jsx`, `LegalPage.jsx` — UI/legal/access repairs.
- `vercel.json` — existing CSP/security configuration.

## Include — intentional new production/build files

- `public/og-gift-preview.png` — approved 1200x630 preview image.
- `public/og-gift-preview.svg` — editable source, proposed **exclude from public production** because it is not referenced.
- `scripts/generate-gift-html.mjs`, `scripts/gift-html.test.mjs` — gift metadata generation/tests.
- `scripts/fixtures/earth-fallback.html`, `earth-fallback.jsx`, `video-export-harness.html`, `video-export-harness.js` — required local verification fixtures only; do not publish as routes.
- `scripts/phase12-browser-audit.mjs`, `verify-customization.mjs`, `verify-earth.mjs`, `verify-video-exports.mjs`, `video-export-browser.mjs`, `test-gift-responsive.mjs`, `test-gift-final.mjs` — selected regression tooling.
- `docs/creative-lab/*.md` — reviewed phase reports and deployment checklist.

## Exclude and preserve locally

`.env.local`, `dist/`, `node_modules/`, `vite.config.js.timestamp-*`, `test-evidence/`, `test-exports/`, `test-results/`, browser profiles, `debug-*`, `diag-*`, `direct-post.mjs`, `react-apply.mjs`, `repro-customization.mjs`, mock/token/order helpers, recordings, customer archives and all other unapproved untracked files. These are not deleted or staged.

