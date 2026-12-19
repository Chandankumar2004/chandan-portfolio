# Creative Lab — Payments (Phase 06)

Reusable, server-only payment layer with a local mock checkout. **No real
payments are processed in Phase 06.** Cashfree verification/webhooks are
Phase 07; secure downloads are Phase 08.

## Reusable architecture (`api/_lib/`)

```
paymentErrors.js        PaymentError + safe error responses (no internals leak)
paymentConfig.js        LAB_PAYMENT_MODE resolution, Cashfree env/API-version config
paymentWebsites.js      Per-website config: order prefix, trusted origins, return URLs
paymentOrders.js        Globally unique order IDs, statuses, access tokens
paymentService.js       Common service: createOrder / getStatus / simulate + factory
mockPaymentAdapter.js   In-memory mock gateway (development only)
cashfreePaymentAdapter.js  Official Cashfree API adapter (never called in Phase 06)
paymentHttp.js          Body-size limits, JSON parsing, request validation
creativeLabPayments.js  Creative Lab binding: catalogue resolver + local-test allowlist
```

Common adapter interface: `createPayment`, `getOrder`, (mock only)
`findByIdempotencyKey`, `verifyAccessToken`, `simulate`. The service binds
every order to **website + product ID + product version + amount (paise) +
currency (INR)** and takes prices exclusively from the server-side
catalogue resolver — never from the client.

### Reusing for another website

1. Add a website entry in `paymentWebsites.js` (own `orderPrefix`, return path).
2. Provide a `resolveProduct(productId)` that returns
   `{ productId, title, version, pricePaise }` from that site's trusted
   server-side catalogue (or throws `PaymentError`).
3. Call `createPaymentServiceForWebsite(env, siteId, resolver)`.
4. Mount thin HTTP handlers using `paymentHttp.js` validators.

No catalogue/product logic lives in the generic modules.

## Modes (fail closed, no fallback)

- `LAB_PAYMENT_MODE=mock` — local simulation. Rejected when
  `NODE_ENV=production` / `VERCEL_ENV=production`.
- `LAB_PAYMENT_MODE=cashfree` — real Cashfree adapter. Missing credentials
  are a `CONFIG` error; the service **never** falls back to mock.
- Unset mode defaults to mock in development, Cashfree in production.

Cashfree adapter facts (official docs, verified Phase 00): API version
`2026-01-01` via `x-api-version`; sandbox
`https://sandbox.cashfree.com/pg/orders`, production
`https://api.cashfree.com/pg/orders`; `x-idempotency-key` supported;
payload uses `order_amount` in rupees, `order_meta.payment_methods: "upi"`,
`order_meta.return_url`, and `order_tags` carrying
`website_id/product_id/product_version/amount_paise`. Phase 06 tests mock
all provider responses — no network call is made. In production the adapter
also sets `order_meta.notify_url` to `<SITE_ORIGIN>/api/lab/webhook` when
`SITE_ORIGIN` is an HTTPS public origin, so every new order carries the
per-order webhook URL; it is omitted in development (localhost is not
publicly reachable). The dashboard endpoint remains the account-level
configuration. The existing paid order was created before this setting and
has `notify_url: null`.

## Local checkout flow

Routes: `/lab/checkout?product=<id>` and `/lab/return?order_id=<id>`.

1. Designated local-test products (`LAB_LOCAL_TEST_PRODUCTS`, mirrored to the
   browser via `VITE_LAB_LOCAL_TEST_PRODUCTS` for UI linking only) show a
   **Local Test Checkout** button. All other demo products stay disabled.
   The server re-enforces the allowlist independently.
2. `POST /api/lab/checkout` validates the body (8 KB cap, unknown fields
   rejected — including any client `returnUrl`), resolves the price from
   the catalogue, rejects mismatched client amounts, and de-duplicates by
   idempotency key.
3. The mock returns a private per-order **access token** (only its SHA-256
   hash is stored; the token lives in `sessionStorage`). Order ID alone is
   never sufficient to view an order.
4. `POST /api/lab/simulate` (mock mode only, production-rejected) applies
   `success | failed | pending | cancelled | expire`.
5. `/lab/return` reads the status only from `POST /api/lab/order-status`
   with the access token. It never trusts URL parameters and offers no
   download (Phase 08).

### Local runner

```bash
npm run dev:lab   # Vite + /api/lab/* handlers on http://localhost:5173
```

Plain `npm run dev` does not mount API handlers; checkout calls will fail
there by design.

## Limitations (carried forward)

- Mock orders are **in-memory**: restarting the dev server loses them.
- No Cashfree sandbox/production calls, verification, or webhooks (Phase 07).
- No ZIP downloads or download tokens (Phase 08).
- Browser visual/interaction checks: see Phase 06 report (NOT TESTED unless
  run in a real browser).
- `.env.example` previously contained real-looking secret values; they were
  scrubbed to placeholders in Phase 06. Treat any previously exposed values
  as compromised and rotate them before Phase 07/12 activation.

## Phase 07 — Verification and webhooks

Generic modules (`api/_lib/paymentVerification.js`, `cashfreeWebhook.js`,
`mockWebhook.js`) stay catalogue-free; Creative Lab binding lives in
`creativeLabPayments.js` (`createCreativeLabVerificationService`).

- **Verification** independently re-fetches gateway state: order → payments
  → refunds (Cashfree adapter, authenticated GETs with timeouts). Every
  check must pass before eligibility: order `PAID`, a `SUCCESS` payment,
  amounts equal across order/payment/purchase-tag, currency `INR`, website
  tag isolation, product/version binding. Prices use **purchase-time**
  values (mock record / gateway tags), never the current catalogue price.
  Gateway or refund-status failures return `unverified` + `retryable`
  (fail closed). Mock mode verifies the stored record and requires the
  per-order access token (webhook source skips the token only after a
  valid signature). Client-supplied amounts/statuses are dropped by strict
  body validation and never consulted.
- **Webhooks** (`POST /api/lab/webhook`): HMAC-SHA256 signature
  over `timestamp + rawBody`, base64, `timingSafeEqual`; freshness window
  ±300 s; 64 KB cap; malformed JSON → 400, bad signature → 401, stale →
  400. Cashfree sends the 2026-01-01 webhook timestamp in milliseconds;
  the handler accepts seconds and milliseconds while signing the exact
  header value. Production verifies with `CASHFREE_CLIENT_SECRET` (Cashfree's
  webhook signing secret) and fails closed when it is missing. Secret
  selection is mode-based: `LAB_PAYMENT_MODE=mock` accepts only
  `MOCK_WEBHOOK_SECRET`, while `LAB_PAYMENT_MODE=cashfree` accepts only
  the configured `CASHFREE_CLIENT_SECRET` in both sandbox and production.
  There is no mock-secret fallback in Cashfree mode, production rejects
  mock mode, and missing secrets return a configuration error. The legacy
  `CASHFREE_WEBHOOK_SECRET` is unused.
  After signature validation the handler **re-verifies with the
  gateway** (payload data is never trusted), logs a structured event
  (no secrets/PII), and returns 200. Gateway-unavailable → 502 so the
  provider retries. `PAYMENT_FAILED_WEBHOOK` and
  `PAYMENT_USER_CANCELLED_WEBHOOK` are acknowledged but never grant
  entitlement: the gateway re-check fails closed. Production processing is
  **stateless**: no persistent deduplication is claimed; re-verification is
  idempotent, and duplicate/out-of-order events cannot regress gateway
  truth. An in-memory event tracker exists only for local mock tests.
- **Return page** (`/lab/return`) calls `POST /api/lab/verify`, polls with
  bounds while pending, and renders verifying / verified / pending /
  failed / cancelled / expired / refunded / unverified states. Verified
  purchases show `downloadEligible: true` with an explicit Phase 08 note —
  no download exists yet. Access tokens persist in `sessionStorage`
  across refreshes. Checkout writes the recovery proof to `sessionStorage`
  and shows a downloadable recovery receipt before redirecting to Cashfree;
  the return page can display/download the same receipt from storage, and a
  missing proof shows the manual recovery form.
- **Credential status:** rotation of the values previously exposed in
  `.env.example` is still **pending** before any real integration. The
  configured Cashfree API version (`2026-01-01`) must be re-confirmed
  against official Cashfree documentation at activation (Phase 12) and
  is not claimed as verified here. No real Cashfree calls were made.

## Phase 08 — Secure ZIP downloads

Generic modules: `api/_lib/downloadTokens.js` (HMAC tokens) and
`api/_lib/downloadService.js` (issue/stream authorization). Creative Lab
binding: `api/_lib/creativeLabDownloads.js` (private map + free-product
resolver + storage/verification wiring). Endpoints:
`POST /api/lab/download-token`, `GET /api/lab/download`
(`Authorization: Bearer <token>` — tokens never travel in URLs).

- **Tokens:** HMAC-SHA256, 15-minute expiry, timing-safe verification.
  Binding: website, order ID (null for free), product ID, purchased
  version, amount, currency, purpose, `iat/exp/jti`. Secret is the new
  server-only `DOWNLOAD_TOKEN_SECRET` (freshly generated for local dev;
  previously exposed credentials are never reused). Tokens are
  **stateless and reusable until expiry** — no single-use or persistent
  revocation is claimed without storage, and already-downloaded files
  can never be revoked.
- **Authorization:** paid issuance re-verifies payment via the Phase 07
  service (purchase access token required in mock mode — order ID alone
  is never enough). Streaming **re-verifies again before delivery**,
  including refund checks, and re-checks the full binding. ZIP paths
  resolve only through `api/_lib/private-product-map.json` (product@version),
  preserving purchased versions after catalogue updates. Free downloads
  require a server-validated free product.
- **Delivery:** existing storage interface (local dev / GitHub prod, no
  fallback), size-capped, `application/zip`,
  `Content-Disposition: attachment`, `Cache-Control: private, no-store`,
  `nosniff`, `no-referrer`. GitHub tokens, private paths, and upstream
  URLs are never exposed.
- **UX:** `/lab/return` auto-initiates the download after verification
  with preparing/initiated/error states and a manual retry that renews
  the token from existing purchase authorization. The UI never claims
  the browser saved the file. Flow stays login-free.
- **Tracked for production:** gateway-backed purchase recovery for
  Cashfree mode (stateless; verify endpoint relies on unguessable order
  IDs + download-token binding), fresh production download secret, and
  hosted/GitHub streaming proof (Phase 12).
