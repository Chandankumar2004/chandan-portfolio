# Phase 6C.5B - Actual Cashfree Sandbox Payment Acceptance

Status: **sandbox gateway acceptance partially complete; hosted customer-return and webhook acceptance blocked**.

## Environment safety

The local-only probe resolved the configured Cashfree environment to `sandbox` and endpoint `https://sandbox.cashfree.com/pg/orders`. No credential values were printed. A temporary process override set `LAB_PAYMENT_MODE=cashfree` only inside isolated probe scripts; `.env.local`, the catalogue, and production configuration were not modified. Christmas remains `purchaseDisabled: true` in the normal catalogue.

## Actual Cashfree sandbox transactions

Three real Cashfree sandbox orders were created and completed using Cashfree's test-card simulator. Cashfree order and payment API reads returned `paid` for each order, and the existing server-side verification service returned verified results with the exact bindings below. Order identifiers are intentionally redacted here.

| Option | Amount | Gateway order/payment | Server verification |
| --- | ---: | --- | --- |
| `share_gift` | INR 5 / 500 paise | `paid` / `paid` | `verified: true`, `downloadEligible: false` |
| `download_video` | INR 10 / 1000 paise | `paid` / `paid` | `verified: true`, `downloadEligible: true` |
| `download_source` | INR 29 / 2900 paise | `paid` / `paid` | `verified: true`, `downloadEligible: true` |

The verifier confirmed `productId=christmas-magic-3d`, `version=1.0.0`, currency `INR`, and the corresponding purchase option for every order. This used the real Cashfree adapter and gateway APIs, not mocked payment responses.

## Source entitlement acceptance

For the paid `download_source` order, the existing verifier was followed by signed download-token issuance and local private-storage streaming. The response matched:

- File: `christmas-magic-3d-v1.0.0.zip`
- Size: 425,705 bytes
- SHA-256: `84E765BB2276FEE19AEEB274617B80D4ED8A06FC7520F2F86B39AB51D51E96B4`
- Repeated authorized token issuance: passed

This confirms the paid source entitlement, second server-side verification, token binding and checksum-protected local delivery path. No ZIP was uploaded to GitHub and the Eternal Rose archive was not changed.

## Video and gift acceptance

The paid video order was server-verified with the correct `download_video` entitlement. Actual clean-archive MP4/WebM generation and ffprobe acceptance were completed in the preceding local acceptance phase (390 frames at 30 FPS, synchronized audio). The paid-order browser export was not completed because Cashfree’s simulator could not return to the local application.

The paid gift order was server-verified with the correct `share_gift` entitlement. A hosted recipient-link/browser acceptance could not be completed for the same return-flow limitation; the existing mocked gift and recovery suites remain the evidence for proof generation and recipient rendering.

## Gateway and webhook observations

Cashfree checkout opened and accepted the documented sandbox test-card flow. After submission, the headless browser navigated to `chromewebdata`; the simulator console reported a Cashfree-hosted Sentry DSN warning and a CORS failure to `payments-test.cashfree.com`. Despite that browser-side return failure, Cashfree's order and payment APIs reported `paid` and server verification succeeded.

The temporary notify URL was `http://127.0.0.1:4173/api/lab/webhook`, which is not publicly reachable by Cashfree. Therefore webhook delivery was not claimed or simulated. Existing local webhook signature, duplicate, replay and idempotency tests remain passing. Hosted webhook acceptance requires a public sandbox callback URL or an approved tunnel/staging endpoint.

## Security and regression verification

The existing security suites cover incorrect amount/currency/product/version/option, unpaid/failed/pending/cancelled/refunded states, invalid and expired proofs, cross-product/option reuse, duplicate verification, idempotency, path traversal, checksum mismatch and corrupted archive rejection.

Fresh final checks:

- Complete Creative Lab regression: **278 total, 277 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- Cache-header tests: **6 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: passed.

All temporary sandbox scripts, session files and checkout overrides were removed. No production environment, catalogue purchase flag, pricing, ZIP, database, commit, push or deployment was changed.

## Remaining blockers

1. Cashfree cannot post a webhook to the local `127.0.0.1` callback; hosted webhook evidence requires a reachable sandbox callback.
2. The headless simulator's post-payment CORS/return issue prevents full integrated browser return, gift-recipient and paid-video export acceptance in this environment.
3. Christmas private GitHub archive upload and production `LAB_PRIVATE_PRODUCT_MAP` update remain intentionally deferred.
4. Christmas checkout must remain disabled until the private-storage and hosted acceptance phases are separately approved.
