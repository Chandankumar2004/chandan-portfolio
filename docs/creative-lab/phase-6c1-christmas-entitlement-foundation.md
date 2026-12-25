# Phase 6C.1 — Christmas Magic Payment Entitlement Foundation

Date: 2026-12-24  
Scope: local entitlement foundation only. Christmas checkout remains disabled;
no payment order, archive, environment, dependency, commit, push, or deployment
was performed.

## Architecture

Christmas uses the existing Creative Lab architecture rather than a second
payment system:

1. `src/lab/data/products.json` is the catalogue source for product ID,
   version, option IDs, and server-authoritative prices.
2. `api/_lib/creativeLabPayments.js` resolves the catalogue product and option
   before the shared payment service can create an order.
3. The shared payment service and Cashfree adapter remain responsible for
   currency, amount, gateway status, payment confirmation, refund checks,
   purchase proofs, recovery proofs, and download authorization.
4. `purchaseProof.js` continues to bind proofs to website, order, product,
   version, amount, currency, and purchase option.

No separate database, gateway, secret, or delivery path was introduced.

## Christmas entitlement matrix

| Product | Version | Option | Amount | Status |
| --- | --- | --- | ---: | --- |
| `christmas-magic-3d` | `1.0.0` | `share_gift` | ₹5 (500 paise) | registered, checkout disabled |
| `christmas-magic-3d` | `1.0.0` | `download_video` | ₹10 (1000 paise) | registered, checkout disabled |
| `christmas-magic-3d` | `1.0.0` | `download_source` | ₹29 (2900 paise) | registered, checkout disabled |

`purchaseDisabled: true` remains in the catalogue. The server resolver rejects
all three options with `PRODUCT_NOT_AVAILABLE`, even if a client posts a valid
option, amount, local-test ID, or payment-mode-looking value. This prevents an
accidental environment toggle from activating Christmas before its delivery
phases are approved.

Source archive delivery was not added. Gift sharing and video export were not
integrated in this phase.

## Security checks

- Server-side option and price resolution remains authoritative; client prices
  are not trusted.
- Christmas proofs bind to `christmas-magic-3d`, version `1.0.0`, INR, amount,
  and the selected option.
- A `download_video` proof cannot verify as `download_source` and vice versa.
- Expired proofs are rejected.
- Existing refund, unpaid, invalid-signature, cross-product, and
  cross-option protections remain in the shared verification/download services.
- The legacy `#card=` sharing mechanism is not used for payment authorization.
- No payment secrets or private product mappings were added to browser code.
- Sensitive API no-store headers and all existing CSP/consent protections are
  unchanged.

## Modified files

- `src/lab/data/products.json` — Christmas option matrix and prices.
- `api/_lib/creativeLabPayments.js` — server-side `purchaseDisabled` fail-closed
  guard.
- `scripts/christmas-entitlement.test.mjs` — focused entitlement and proof
  binding tests.
- `package.json` — `test:christmas-entitlements` script.
- `docs/creative-lab/phase-6c1-christmas-entitlement-foundation.md` — this report.

## Verification

- Focused Christmas entitlement tests: **3 passed, 0 failed**.
- Catalogue tests: **16 passed, 0 failed**.
- Payment verification tests: **18 passed, 0 failed**.
- Download/security tests: **20 passed, 0 failed**.
- Full Creative Lab regression: **277 passed, 0 failed, 1 skipped**.
- Notification rendering: **15 passed, 0 failed**.
- Cache-header tests: **6 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed.

The build retains only existing non-fatal warnings about the large Three.js
chunk and `three-stdlib` direct `eval`; no dependency changes were made.

## Remaining blockers

Christmas still requires separate approved phases for enabling checkout,
server-side gift entitlement delivery, video entitlement/export integration, and
source archive mapping. Until those phases are complete, `purchaseDisabled`
must remain true and no Christmas order should be created.
