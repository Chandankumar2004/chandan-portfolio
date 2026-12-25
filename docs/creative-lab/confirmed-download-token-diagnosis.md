# Confirmed download-token diagnosis

## HAR evidence

The supplied HAR shows `/api/lab/verify` returning HTTP 200 with `verified: true`, `downloadEligible: true`, `purchaseOption: download_source`, product `eternal-rose` version `2.0.1`, followed by identical-payload `/api/lab/download-token` requests returning HTTP 404 `NOT_FOUND / Order not found`. `/api/lab/download` is never reached.

## Code finding

`issuePaidToken()` performs full verification and then resolves the private product mapping and archive metadata. Both a missing product/version mapping and a storage `NOT_FOUND` were previously represented as `NOT_FOUND`. `PaymentError.toSafeResponse()` intentionally renders that code as `Order not found`, so an archive/mapping failure was indistinguishable from a gateway order failure.

The additional `kind: "paid"` field only selects the paid branch; it does not alter order ID, proof, product or gateway routing. The verify and download-token handlers construct the same Creative Lab verification service from the same environment.

This establishes a real error-classification defect. It does not, without Vercel logs, prove whether the hosted instance had a missing mapping, missing archive, or a second Cashfree 404. The supplied request IDs require authenticated Vercel access to identify that final hosted stage.

## Local repair

Archive/mapping failures now use `SOURCE_NOT_FOUND` and a safe customer message, `The requested source archive is unavailable.` Gateway `NOT_FOUND` remains `Order not found.` Authorization, second verification, refund checks, signed tokens, private storage and checksum validation are unchanged.

## Tests

Focused payment/download suite: **84 passed, 0 failed** using the non-isolated Node runner. `npm run lint` and `git diff --check` passed. The updated regression explicitly asserts that a missing archive is not reported as a gateway order failure.

## Remaining hosted requirement

Inspect Vercel request IDs `bom1::iad1::4p8kg-1797923193514-3d0055ae4cd0`, `bom1::iad1::bssj8-1797923195309-f9e4364d7e3d`, and `bom1::iad1::92jnw-1797923199619-dd306378f496` to determine whether the failed token request reached gateway verification or failed at private-map/storage resolution. No hosted credentials were available in this session. No commit, push, deployment, payment order or archive change was made.
