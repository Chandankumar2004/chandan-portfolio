# Phase 6D.2B.1 - Preview Isolation Implementation

Status: **local implementation and regression verification complete; Vercel configuration/deployment not applied**.

## Authenticated Vercel findings

`vercel whoami` still reports no local Vercel credentials. Project identity, owner plan, Preview environment values, deployment protection and Preview alias therefore remain unconfirmed. The known production deployment is publicly reachable, but that does not establish Preview configuration or Cashfree callback readiness.

## Implementation

Added a server-side Preview gate in `api/_lib/previewSandbox.js`. Christmas checkout is enabled only when all of these conditions are true:

- `VERCEL_ENV=preview`
- `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true`
- `CASHFREE_ENV=sandbox`
- `LAB_PAYMENT_MODE=cashfree`
- `LAB_PAYMENTS_ENABLED=true`
- Cashfree API version is `2026-01-01`
- Cashfree credentials are present
- Purchase-proof and download-token secrets are present
- `SITE_ORIGIN` is a public HTTPS origin, not localhost/127.0.0.1
- Product ID is exactly `christmas-magic-3d`

Production, local development, malformed configuration, production Cashfree endpoints and missing secrets fail closed. Eternal Rose is not affected.

Added `api/lab/preview-config.js`, which exposes only a boolean capability (`christmasSandboxCheckoutEnabled`) and no credentials, tokens or private mapping. It uses the existing JSON response helper, which sets `Cache-Control: no-store`.

Updated `api/_lib/creativeLabPayments.js` to permit the disabled Christmas product only inside the validated Preview gate. The canonical catalogue still has `purchaseDisabled: true`; no catalogue data was changed.

Updated `src/pages/ProductDetails.jsx` to consume the non-sensitive capability and show Christmas purchase controls only when the server says the Preview gate is active. The UI and server therefore fail closed together.

## Security tests

Added `scripts/preview-isolation.test.mjs` covering:

- Valid Preview sandbox configuration enables Christmas only.
- Production and local environments reject the override.
- Missing/malformed flag, credentials, HTTPS origin, payment mode and sandbox environment reject it.
- Production Cashfree endpoint is rejected.
- Eternal Rose remains independently compatible.
- Unknown Christmas purchase options remain rejected.
- Christmas option pricing remains server-bound (₹5/₹10/₹29).

Result: **9 passed, 0 failed** across the isolation and Christmas entitlement/integration tests.

Existing private archive integrity, proof binding, token binding, no-store API and cross-product/cross-option tests remain in the regression suite.

## Proposed Preview configuration

The exact variable checklist and complete additive private map are documented in [phase-6d2a-hosted-sandbox-preparation.md](phase-6d2a-hosted-sandbox-preparation.md). The required callback is:

`https://<stable-preview-origin>/api/lab/webhook`

The return URL is:

`https://<stable-preview-origin>/lab/return?order_id=<order-id>`

The existing `buildWebhookUrl` currently emits callbacks only for production environments. A follow-up deployment phase must explicitly allow the approved Preview callback under the same gate; this phase did not alter webhook routing or environment variables.

## Regression verification

- Full Creative Lab suite: **278 total, 277 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- Preview isolation/Christmas tests: **9 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: passed.

The build retains only the existing non-blocking large Three.js chunk and third-party `eval` warning.

## Changed files

- `api/_lib/previewSandbox.js`
- `api/lab/preview-config.js`
- `api/_lib/creativeLabPayments.js`
- `src/pages/ProductDetails.jsx`
- `scripts/preview-isolation.test.mjs`
- This report

No ZIP, environment file, Vercel project, production configuration, payment order, commit, push or deployment was changed.

## Remaining blockers before Preview deployment

1. Authenticate Vercel CLI or obtain owner-dashboard access to identify the project, plan, Preview alias and protection settings.
2. Confirm a stable public HTTPS Preview origin and configure the Preview-only variables without applying them to Production.
3. Add the explicitly gated Preview webhook URL behavior, then deploy only after approval.
4. Run hosted webhook, browser-return, gift, video, source-download and recovery acceptance.
