# Phase 7E — Christmas Payment Feature Parity

## Scope

This phase adds a local-only mock checkout path for Christmas Magic 3D while reusing the existing Creative Lab payment, proof, gift, recovery and download services. Production and Vercel Preview checkout remain fail-closed and unchanged.

## Implementation

- Registered Christmas Magic 3D as catalogue version `1.0.1` with the existing three server-authoritative options:
  - `share_gift`: INR 5 (500 paise)
  - `download_video`: INR 10 (1000 paise)
  - `download_source`: INR 29 (2900 paise)
- Product cards now show `Starting at ₹5` and the explicit local availability label instead of `Preview only` pricing.
- Added `api/_lib/previewSandbox.js` and `api/lab/preview-config.js` for a narrowly scoped local mock gate. The gate requires all of:
  - no `VERCEL_ENV` and a non-production local runtime;
  - `LAB_LOCAL_CHRISTMAS_MOCK_ENABLED=true`;
  - `LAB_PAYMENT_MODE=mock`;
  - `LAB_PAYMENTS_ENABLED=false`;
  - Christmas in the explicit local test-product allowlist.
- Added the preview-config route to `scripts/dev-lab.mjs` and made its synchronous handler compatible with the local middleware.
- Fixed the share-gift browser flow to consume the paid `shareProof` returned by `/api/lab/simulate`; the prior code only checked the pre-payment checkout response, where that proof is intentionally absent.
- Updated Christmas entitlement/integration/video tests to bind to v1.0.1. Eternal Rose payment code, archive, pricing and configuration were not changed by this phase.

## Security status

PASS — The canonical catalogue still has `purchaseDisabled: true`.

PASS — The local exception is product-scoped and rejects production, Vercel Preview, mock mode mismatches and missing allowlists.

PASS — Existing server-side price validation, product/version/option binding, purchase proofs, refund checks, recovery and secure download-token flow are reused.

PASS — No credentials, purchase proofs or private storage values are sent to the iframe/client bundle.

PASS — The local source download was streamed only after authorization and matched the expected v1.0.1 archive:

`458,997 bytes`, SHA-256 `0b136789ef57f2729bb21f02f12fc848daa948850fa1d5b2b28471930f5508ea`.

PASS — Existing v1.0.0 mapping/tests remain present for historical recovery compatibility; no archive was replaced.

## Browser mock acceptance

Using the isolated local mock environment and a headed browser:

| Option | Result | Evidence |
| --- | --- | --- |
| Share Gift | PASS | Checkout/simulate/verify completed; a gift link was issued and the gift page rendered the personalized Christmas card (`A gift for My Love`, `Chandan sent you...`). |
| Download Video | PARTIAL | The verified order route rendered the server-verified Christmas export panel and authorized iframe. A downloaded MP4/WebM was not generated in this run because the embedded preview flow did not expose a runnable export control after the authorized route was opened. |
| Download Source | PASS | Authorized token and local storage stream completed; exact size and SHA-256 above were verified. |

The source download test artifact was removed after verification. No temporary mock scripts or local server were left running.

## Regression results

- Focused Christmas/catalogue/preview/payment suite: **59 passed, 0 failed, 0 skipped**.
- Full Creative Lab Node suite with Windows child-process execution enabled (`node --test --experimental-test-isolation=none ...`): **278 passed, 0 failed, 1 documented skip**. The skip is the existing symlink capability check (`symlinks unavailable here: EPERM`).
- Notification rendering Playwright suite: **15 passed, 0 failed**.
- `npm run lint`: **passed**.
- `npm run build`: **passed**; Vite build, product prerender and gift HTML generation completed. Existing bundle-size/eval warnings remain informational.
- `npm audit --omit=dev`: **0 vulnerabilities**.
- `git diff --check`: **passed** (only existing Windows LF/CRLF normalization warnings).

The first un-elevated full-suite attempt was blocked by Windows `spawn EPERM`; the same suite passed with the documented non-isolated/elevated execution mode and no assertions were weakened.

## Changed files for this phase

- `api/_lib/previewSandbox.js`
- `api/lab/preview-config.js`
- `scripts/dev-lab.mjs`
- `src/components/lab/ProductCard.jsx`
- `src/pages/ProductDetails.jsx`
- `src/lab/data/products.json` (Christmas entry/version and availability label)
- `scripts/christmas-entitlement.test.mjs`
- `scripts/christmas-magic-integration.test.mjs`
- `scripts/christmas-video-export.test.mjs`
- this report

The worktree contains other pre-existing Phase 6/7 changes; they were not staged, committed or pushed by this phase.

## Remaining blocker

The local browser acceptance did not produce a real Christmas MP4/WebM from the authorized ₹10 route, so video export is **not fully accepted** in Phase 7E. The existing entitlement and authorization tests pass, but a follow-up browser/export test must exercise the actual Christmas export control and inspect the resulting media before this feature can be called complete.

No deployment, environment change, real payment order, GitHub upload, commit or push was performed.
