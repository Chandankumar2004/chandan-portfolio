# Phase 6D.2B.2 - Preview Webhook and Security Readiness

Status: **local implementation complete; Preview configuration and deployment remain unapproved/not applied**.

## Webhook and return URL implementation

`buildWebhookUrl` and `buildReturnUrl` are now product-aware:

- Production keeps the existing HTTPS `SITE_ORIGIN` webhook behavior.
- Preview emits callbacks only for `christmas-magic-3d` and only when the complete validated Preview sandbox gate passes.
- Preview callbacks use the validated HTTPS `SITE_ORIGIN` and `/api/lab/webhook`.
- The Preview origin must also appear exactly in `LAB_TRUSTED_ORIGINS`, preventing arbitrary callback origins.
- Non-Christmas Preview orders do not receive the Preview sandbox webhook.
- Local/development and malformed environments return no Preview callback and fail closed for Christmas checkout.

The existing Cashfree HMAC signature verification, replay tracking, duplicate handling and no-store API headers were not weakened.

## Security verification

Added coverage verifies:

- Preview proofs fail with a Production secret.
- Preview download tokens fail with a Production secret.
- Production/local sandbox overrides are rejected.
- Production Cashfree endpoints cannot satisfy the Preview gate.
- Missing flags, credentials, secrets, HTTPS origin or trusted-origin entries fail closed.
- Arbitrary Preview callback origins are rejected.
- Preview webhook signatures validate only against the exact raw body/timestamp and fail when tampered.
- Product scope is limited to Christmas; Eternal Rose remains compatible and independently purchasable.
- Purchase-option binding remains enforced.

Preview isolation suite: **6 passed, 0 failed**. Existing webhook, proof, download-token, private archive and cross-option security tests remain part of the full regression suite.

## Authenticated Vercel inspection

Vercel CLI remains unauthenticated (`vercel whoami` reports no credentials). Consequently, these hosted facts remain blocked:

- Existing project/team identity and plan.
- Preview/Production environment values and separation.
- Deployment protection settings.
- Stable Preview alias.
- Whether the current plan supports the required Preview callback workflow.

The production URL is publicly reachable, but that does not prove Preview readiness. No Vercel environment variable or deployment was changed.

## Exact proposed Preview configuration

Configure only in the Vercel Preview scope after authentication and owner approval:

```text
VERCEL_ENV=preview                 # system-provided; never manually overridden
LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true
LAB_PAYMENT_MODE=cashfree
LAB_PAYMENTS_ENABLED=true
CASHFREE_ENV=sandbox
CASHFREE_API_VERSION=2026-01-01
CASHFREE_CLIENT_ID=<sandbox credential>
CASHFREE_CLIENT_SECRET=<sandbox credential>
CASHFREE_WEBHOOK_SECRET=<sandbox webhook/client secret>
LAB_STORAGE_MODE=github
GITHUB_OWNER=Chandankumar2004
GITHUB_REPO=creative-lab-source-code
GITHUB_REF=main
GITHUB_TOKEN=<read-only private repository token>
SITE_ORIGIN=https://<stable-preview-origin>
LAB_TRUSTED_ORIGINS=https://<stable-preview-origin>
PURCHASE_PROOF_SECRET=<Preview-scoped secret>
DOWNLOAD_TOKEN_SECRET=<Preview-scoped secret>
LAB_PRIVATE_PRODUCT_MAP=<valid additive JSON from Phase 6D.2A>
```

Required URLs:

```text
Return:  https://<stable-preview-origin>/lab/return?order_id=<order-id>
Webhook: https://<stable-preview-origin>/api/lab/webhook
```

Production must retain `LAB_PAYMENTS_ENABLED=false` until a separate production approval. The canonical Christmas catalogue flag remains `purchaseDisabled: true`.

## Regression results

- Full Creative Lab suite: **278 total, 277 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- Preview isolation/webhook suite: **6 passed, 0 failed**.
- Cache-header tests: **6 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: passed.

The build retained only the existing non-blocking Three.js chunk-size and third-party `eval` warnings.

## Changed files

- `api/_lib/previewSandbox.js`
- `api/lab/preview-config.js`
- `api/_lib/creativeLabPayments.js`
- `api/_lib/paymentWebsites.js`
- `api/_lib/paymentService.js`
- `src/pages/ProductDetails.jsx`
- `scripts/preview-isolation.test.mjs`
- This report

## Remaining blockers

1. Authenticate Vercel CLI or obtain dashboard access to confirm project, plan, Preview alias and protection settings.
2. Approve and apply the exact Preview-only variables above.
3. Deploy a Preview build and verify Cashfree can reach the public webhook.
4. Run hosted browser return, webhook, gift, video, source-download and recovery acceptance.

No environment variables, payment orders, deployments, ZIPs, commits or pushes were performed in this phase.
