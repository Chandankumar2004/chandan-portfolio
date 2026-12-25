# Phase 6D.2A - Hosted Sandbox Acceptance Preparation

Status: **inspection and preparation only; no Vercel configuration or deployment changes made**.

## Vercel inspection

The local Vercel CLI has no authenticated credentials (`vercel whoami` reports that login is required). Therefore the Vercel project identity, team plan, Preview environment variables, deployment protection, and Preview alias cannot be confirmed from this workspace.

The known production URL is publicly reachable and returned HTTP 200 from Vercel. The public webhook route responded to `OPTIONS` with the expected application-level 405, confirming that the route is deployed and not protected by an obvious login wall; this does not prove that Cashfree POST delivery is accepted. Production headers showed `Server: Vercel`, `X-Vercel-Cache: HIT`, and the existing CSP/security headers.

The previous sandbox return-flow failure is explained by two confirmed local conditions:

1. The Cashfree order used `http://127.0.0.1` for return/notify, so Cashfree could not reach the local webhook or return page.
2. The headless Cashfree simulator showed a Cashfree-hosted CORS/Sentry warning after submission and navigated to `chromewebdata`; gateway order/payment APIs still reported `paid`.

A public HTTPS Preview origin is required to distinguish a genuine hosted return problem from the local-browser simulator limitation.

## Required Preview-only variables

Set these only in the Vercel **Preview** scope after authenticated dashboard review; values must not be copied into Production:

```text
VERCEL_ENV=preview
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
GITHUB_TOKEN=<read-only private-repository token>
SITE_ORIGIN=<stable HTTPS Preview alias>
LAB_TRUSTED_ORIGINS=<same stable HTTPS Preview alias>
PURCHASE_PROOF_SECRET=<Preview-only secret>
DOWNLOAD_TOKEN_SECRET=<Preview-only secret>
LAB_PRIVATE_PRODUCT_MAP=<valid JSON shown below>
LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true
```

The last flag is a proposed explicit code/config gate, not an existing environment variable. It must be consumed only when `VERCEL_ENV=preview`, `CASHFREE_ENV=sandbox`, and `LAB_PAYMENT_MODE=cashfree`; the resolver must reject it in Production and retain the normal catalogue's `purchaseDisabled: true`. Production credentials, production Cashfree endpoints, and Production secrets must never satisfy the gate.

`SITE_ORIGIN` must be a stable HTTPS Preview alias so Cashfree can reach `/api/lab/webhook` and `/lab/return`. A one-off deployment URL is acceptable only if it remains available for the complete acceptance window.

## Proposed complete private map

This valid JSON is additive and preserves Eternal Rose. It is not applied by this phase:

```json
{
  "eternal-rose@2.0.1": {
    "productId": "eternal-rose",
    "version": "2.0.1",
    "zipPath": "3d-creations/eternal-rose-v2.0.1.zip",
    "fileName": "eternal-rose-v2.0.1.zip",
    "checksumAlgorithm": "sha256",
    "checksum": "e2630c04589eb7dffd46395ce009ddd3ab09f8f960bc37b55305825d5af2d1b8",
    "size": 1468793
  },
  "christmas-magic-3d@1.0.0": {
    "productId": "christmas-magic-3d",
    "version": "1.0.0",
    "zipPath": "3d-creations/christmas-magic-3d-v1.0.0.zip",
    "fileName": "christmas-magic-3d-v1.0.0.zip",
    "checksumAlgorithm": "sha256",
    "checksum": "84e765bb2276fee19aeeb274617b80d4ed8a06fc7520f2f86b39ab51d51e96b4",
    "size": 425705
  }
}
```

The closing outer brace is required. The map should be parsed with the existing private-map validator before saving it in Vercel.

## Checkout and token isolation design

The next implementation/deployment phase should:

- Add a server-side Preview-only Christmas override requiring all of the gates above.
- Keep `purchaseDisabled: true` for normal catalogue responses and all Production requests.
- Reject missing/incorrect `VERCEL_ENV`, non-sandbox Cashfree environment, production endpoints, or absent Preview secrets.
- Use separate Preview purchase-proof/download-token secrets and a Preview `SITE_ORIGIN`.
- Bind every proof/token to website, product, version, amount, currency and purchase option.
- Keep API responses `private, no-store`; never cache proofs, tokens, checkout, verification, webhook or ZIP responses.
- Preserve Eternal Rose recovery and entitlements; the override must be product-scoped to `christmas-magic-3d`.

No override was implemented in this preparation phase.

## Hosted acceptance plan

After authenticated Preview configuration and explicit deployment approval, verify in order:

1. Public HTTPS callback reaches `POST /api/lab/webhook`; valid signature succeeds, duplicate delivery is idempotent, and invalid signatures fail.
2. Browser return reaches `/lab/return` after a Cashfree sandbox payment.
3. INR 5 gift: personalization, share proof, recipient page and recovery.
4. INR 10 video: server entitlement, MP4/WebM export, ffprobe metadata, cancellation/retry and recovery.
5. INR 29 source: signed token, private GitHub retrieval, exact checksum/size and repeated authorized download.
6. Failed, cancelled, pending and refunded transactions remain denied.
7. Desktop/mobile flows and existing Eternal Rose recovery remain unchanged.
8. Disable/remove the Preview override after acceptance; Production remains disabled.

## Remaining blockers and approval request

1. Authenticate the Vercel CLI or provide owner-dashboard access to inspect the actual project, plan, Preview variables and deployment protection.
2. Choose a stable HTTPS Preview alias and confirm Cashfree can reach it.
3. Approve the exact Preview-only override implementation and variable set above.
4. Only then deploy a Preview build and run hosted acceptance. No variables, checkout flags, archives, commits or deployments were changed in Phase 6D.2A.
