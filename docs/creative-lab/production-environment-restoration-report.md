# Production Environment Restoration Report

Date: 2026-12-25

## Incident

While preparing an isolated Preview environment, the Vercel CLI removed five entries that had been shared by Production and Preview when a Preview-scoped removal was requested. Preview deployment work was suspended immediately. No Production deployment, payment order, ZIP change, commit or push occurred.

## Restoration

The following Production entries were restored only after verifying that the unaffected Production secrets matched `.env.local` exactly by equality checks (values were never printed):

- `SITE_ORIGIN`
- `LAB_TRUSTED_ORIGINS`
- `LAB_PRIVATE_PRODUCT_MAP`
- `PURCHASE_PROOF_SECRET`
- `DOWNLOAD_TOKEN_SECRET`

The purchase/download secrets were restored from the existing local configuration; no new secrets were generated. The mapping was restored as valid JSON with only the approved Eternal Rose entry:

`eternal-rose@2.0.1 -> 3d-creations/eternal-rose-v2.0.1.zip`

The restored mapping passed path, size (`1468793` bytes) and SHA-256 checks against the approved archive metadata.

## Verification

- All five Production entries exist.
- Production mapping parses successfully and contains only `eternal-rose@2.0.1`.
- Eternal Rose path, size and checksum metadata: passed.
- Existing Production payment/storage/Cashfree/GitHub settings were not changed by the restoration.
- Production homepage: HTTP 200.
- Production privacy page: HTTP 200.
- Existing Production deployment remains Ready; no redeploy was performed.
- No payment order was created.

## Scope note

The original Vercel listing showed the five entries as shared across Production and Preview. They are now represented as separate Production and Preview entries so the restored Production values are isolated from the Preview sandbox values. This was intentional during recovery to avoid another shared-entry removal. Preview deployment work remains suspended and no Preview deployment was redeployed.

The current Production `LAB_PAYMENTS_ENABLED` value was observed but not modified during this incident. If commercial checkout must remain disabled, it should be independently confirmed in the Vercel dashboard before any future deployment.

## Root cause

The Vercel CLI interpreted `env rm NAME preview` against shared environment entries as removal of the shared variable, deleting its Production target as well. Future changes must use the Vercel API with explicit target arrays or a verified separate entry; do not use removal commands on shared entries.

## Remaining risks

1. Preview configuration exists but is not deployed with the final variables; no hosted Preview acceptance was completed.
2. Production payment enablement still requires owner confirmation if checkout-disabled behavior is required.
3. The five variables no longer use the original shared target assignment; their Production values are restored and isolated.
