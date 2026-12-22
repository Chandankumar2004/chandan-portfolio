# Final source-download repair acceptance

## Local defect and repair

`api/lab/order-status.js` previously used the shallow payment `getStatus()` path, while `/api/lab/download-token` used full gateway verification. The status page could therefore report a paid-looking result before the later order/payment/refund/proof checks ran. The route now calls `createCreativeLabVerificationService().verify()` with the customer proof and the shared payment configuration.

This preserves the second server-side verification and fail-closed behavior. No mock fallback, refund bypass, client-side trust, ZIP replacement or payment activation was introduced.

## API compatibility

Consumers were inspected in `LabReturn.jsx`, `ProductDetails.jsx`, `VideoExportPage.jsx`, recovery/legal flows and the return-flow tests. They use the server response's `verified` flag and/or explicitly require `status === "verified"`; pending, failed, refunded and unverified states remain terminal or polling states as appropriate. Gift, video and source-download routing remains bound to the verified purchase option.

## Local workflow evidence

The existing fixtures cover:

`verified order -> full verification -> purchase proof -> download token -> private storage -> SHA-256/ZIP validation -> response`, retry/renewal, refund re-check, product/version mismatch, expired/tampered proofs, unauthorized access, missing storage and production mock rejection. The focused run completed **109 passed, 0 failed, 0 skipped** with:

```text
node --experimental-test-isolation=none --test \
  scripts/video-export-stability.test.mjs scripts/payment.test.mjs \
  scripts/payment-verification.test.mjs scripts/download.test.mjs \
  scripts/gateway-order-not-found.test.mjs scripts/return-flow.test.mjs
```

The archive checksum remains `E2630C04589EB7DFFD46395CE009DDD3AB09F8F960BC37B55305825D5AF2D1B8`.

## UX and progress

Source download failure messaging states that the payment is verified but the ZIP could not be retrieved and that retrying will not charge again. Video progress reports percentage, rendered frames out of 840, elapsed processing time and a non-negative estimate. Existing deterministic export tests remain passing. No new horizontal-artifact change was required in this acceptance pass; visual browser confirmation remains a deployment-stage check.

## Required checks

- `npm run lint`: passed.
- `npm run build`: passed; only existing Vite chunk-size and third-party `eval` warnings remain.
- `git diff --check`: passed.
- `npm run test:lab`: the default worker-isolated invocation is blocked by Windows `spawn EPERM`. The documented non-isolated fallback above passed all selected payment/download/progress/return tests. The full script must be rerun in an environment permitting Node test-worker spawning before deployment.

## Hosted diagnostics

Vercel/Cashfree authenticated logs were not available in this session. Therefore the original hosted gateway 404's exact environment, endpoint, HTTP status/code and correlation ID remain **unconfirmed**. Consistent local verification removes the known application inconsistency but does not by itself guarantee hosted download success. Production verification must compare `/api/lab/order-status`, `/api/lab/verify` and `/api/lab/download-token` for one existing redacted order without creating a new order.

## Proposed targeted release files

- `api/lab/order-status.js`
- `scripts/payment.test.mjs`
- `src/pages/LabReturn.jsx`
- `src/pages/VideoExportPage.jsx`
- `docs/creative-lab/production-order-lookup-repair.md`
- `docs/creative-lab/eternal-rose-zip-comparison.md`
- this acceptance report

Existing unrelated dirty/untracked files are not part of this proposed manifest. No commit, push or deployment was performed.
