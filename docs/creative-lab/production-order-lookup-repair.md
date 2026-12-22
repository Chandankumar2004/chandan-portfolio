# Production order lookup repair

## Finding

The failure was caused by two different verification paths. `api/lab/order-status.js` used the shallow payment service `getStatus()`, which only looked up the order and could return a paid-looking response. The download-token route uses `createCreativeLabVerificationService().verify()`, which re-fetches the order, payments and refunds and validates the purchase proof and product binding. A later gateway lookup could therefore return `ORDER_NOT_FOUND` after the status page had already shown success.

The order identifier was passed unchanged through both paths; no evidence of a ZIP or checksum defect was found. Hosted Vercel/Cashfree request logs were not available in this local session, so the specific hosted gateway 404 code and environment cannot be independently confirmed.

## Repair

`api/lab/order-status.js` now uses the same full verification service as download-token issuance, with `source: "customer"`. It therefore applies the same environment, API, order, payment, refund, proof and product checks before returning success. The response mode is resolved from the shared payment configuration.

No client-side success is trusted and no second verification was removed.

## Verification

- `npm run lint`: passed.
- `npm run build`: passed (existing Vite/third-party eval and chunk-size warnings only).
- Payment/download suite with `node --experimental-test-isolation=none --test`: 93 passed, 1 assertion was updated because the full verifier correctly returns `verified` instead of the old shallow `paid` status.
- `git diff --check`: passed.
- No payment orders, deployment, commit or push performed.

## Hosted follow-up

In Vercel, inspect the Functions logs for `/api/lab/order-status` and `/api/lab/download-token` using the same redacted order prefix and correlation window. Record only route, correlation ID, `CASHFREE_ENV`, gateway HTTP status/code and verification stage. Do not expose credentials, proofs, tokens or customer contact data.
