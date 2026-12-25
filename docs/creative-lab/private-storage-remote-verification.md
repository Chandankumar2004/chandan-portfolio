# Private storage remote verification

## GitHub result

A read-only check using the existing configured GitHub credentials targeted the required Eternal Rose path directly:

`3d-creations/eternal-rose-v2.0.1.zip`

The configured repository/reference resolved to `Chandankumar2004/creative-lab-source-code` on `main` (credential values were not printed). GitHub metadata returned HTTP 200, size `1,468,793` bytes, and Git blob SHA `9e911144a3ac1c657124ec920f0f698648ee500a`. Streaming through the existing adapter succeeded. The downloaded SHA-256 was:

`e2630c04589eb7dffd46395ce009ddd3ab09f8f960bc37b55305825d5af2d1b8`

This matches the expected checksum `E2630C04589EB7DFFD46395CE009DDD3AB09F8F960BC37B55305825D5AF2D1B8` case-insensitively. GitHub authentication, repository access, branch and archive existence are therefore confirmed.

## Mapping result

The local `.env.local` does not contain a parseable `LAB_PRIVATE_PRODUCT_MAP` entry for `eternal-rose@2.0.1` (the value was not printed). The example mapping and expected remote path are correct, but this local finding is consistent with the observed download-token failure if the Production environment is similarly missing or malformed. It does not prove the Vercel value.

## Vercel logs

The supplied failed request ID was queried directly with `vercel logs --request-id ... --environment production --json --no-follow`; Vercel returned `No existing credentials found`. Production mapping and the exact failing stage therefore remain unconfirmed. The owner must open Vercel Project → Settings → Environment Variables → Production and verify a valid `LAB_PRIVATE_PRODUCT_MAP` JSON entry:

`"eternal-rose@2.0.1":{"productId":"eternal-rose","version":"2.0.1","zipPath":"3d-creations/eternal-rose-v2.0.1.zip","fileName":"eternal-rose-v2.0.1.zip"}`

Then redeploy and inspect the three supplied request IDs in Functions logs. Do not paste token values, proofs or customer data.

## Safety

No remote file was modified, uploaded or replaced. No payment order, environment change, commit, push or deployment was performed. New checkout and all payment verification protections remain unchanged.
