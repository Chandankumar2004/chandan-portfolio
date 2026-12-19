# Creative Lab — Finalized Architecture

Status: Phase 01 (routing foundation) implemented. Marketplace, payments,
and downloads are **not** implemented yet. Production selling is blocked
until commercial hosting eligibility is resolved (see below).

## Finalized decisions

- **Payments:** Cashfree Payments only, UPI, automatic server-side verification.
  No manual payment approval, no UTR/screenshot verification, no Razorpay.
- **Source-code storage:** separate **private** GitHub repository
  (`creative-lab-source-code`). Customers never receive repository access;
  ZIPs are streamed server-side after verification.
- **Catalogue:** static JSON in the portfolio repo (public product data only).
  Private product-to-ZIP mappings stay server-side.
- **No database, no customer login/registration.** Cashfree's persistent
  order records are the payment source of truth.
- **Prices:** integer paise server-side (`pricePaise` in catalogue);
  server independently resolves product price — client never sends price.
- **Production blockers:** Vercel Hobby terms are personal/non-commercial,
  so commercial selling requires a plan that permits it (confirm in Phase 12).
  Cashfree production also requires completed KYC, domain whitelisting,
  and legal pages (terms/privacy/refund).

## Purchase recovery principle

Recovery must **not rely solely on a visible order ID**. An order ID is a
lookup key, not a credential. Final design (Phases 07–08) must combine:
server-side re-verification against Cashfree (paid status, amount, currency,
product binding via order tags) **plus** proof of purchase possession —
e.g. the signed checkout receipt held by the paying browser and/or the
Cashfree payment reference — before issuing a download token. Download
tokens are HMAC-signed, product/order-bound, and short-lived. Known
database-free limitation: tokens cannot be made single-use/revocable
within their expiry window.

## Routing (Phase 01)

- `/` — existing single-page portfolio (`src/pages/HomePage.jsx`), unchanged UI.
- `/lab` — lazy Creative Lab foundation page (`src/pages/CreativeLab.jsx`).
- `*` — lazy 404 page (`src/pages/NotFound.jsx`).
- Navbar/footer section links use `/#section` + a scroll manager in
  `src/App.jsx`, so they work from any route; direct loads, refresh, and
  back/forward are handled by React Router + Vercel SPA rewrites
  (`vercel.json`; `/api/*` functions take precedence over the catch-all rewrite).
- GSAP `ScrollTrigger` tweens in About/Works/Feedbacks now kill both the
  tween and its ScrollTrigger on unmount; Hero typing intervals are cleared
  on unmount. No visual changes.

## Environment

See `.env.example` (placeholder names only). Real `.env*` files are
git-ignored. Secrets are server-only (no `VITE_` prefix) and must never be
bundled into the frontend.

## Catalogue (Phase 03)

- Public catalogue: `src/lab/data/products.json` — categories + products
  (`id` immutable across version/price changes, unique `slug`,
  `pricePaise` integer with `0` = free, `status` draft/published/archived).
  Only `published` products reach public results.
- Pure logic: `src/lab/lib/catalogue.js` (search/filter/sort/formatPrice).
  State lives in URL query params (`q`, `category`, `price`, `sort`) on `/lab`.
- Validation: `npm run validate:designs` (CLI) and
  `src/lab/lib/validateCatalogue.js` (reusable core; rejects duplicate
  ids/slugs, invalid categories/dates/prices, unsafe image/preview paths,
  and any private-looking keys). Tests: `npm run test:catalogue`.

## Server-only product mapping contract (future Phases 05–08)

The public catalogue must never contain ZIP paths, GitHub references, or
secrets (the validator rejects such keys). Paid/free fulfilment will use a
separate server-only mapping, keyed by the immutable public product `id`:

```json
{
  "demo-ll-vintage": {
    "zipPath": "love-letters/animated-love-letter-v1.zip",
    "fileName": "animated-love-letter.zip",
    "version": "1.0.0"
  }
}
```

Contract: this file lives outside `src/` (e.g. `api/_lib/`), is imported
only by Vercel serverless functions, is never bundled into the frontend,
and is looked up server-side after payment verification. The download
endpoint resolves paths exclusively from this map (allowlist), never from
client-supplied input.

## Local-first development strategy (Phase 05B)

- All remaining phases are developed and verified locally first with
  dummy products, local ZIP files, and mocked external services.
  No real credentials are required until Phase 12.
- Storage sits behind a common interface (`api/_lib/storage.js`):
  a **local adapter** (`localStorage.js`, reads the git-ignored
  `release/` folder, rejects traversal/symlink escapes) for
  development and the **GitHub adapter** (`githubStorage.js`) for
  production. `LAB_STORAGE_MODE=local|github` selects explicitly;
  local mode **fails closed** when `NODE_ENV=production`, and there is
  never an automatic production→local fallback.
- Deferred to Phase 12 (not passed): real GitHub authentication,
  remote ZIP retrieval, Cashfree sandbox/live payments, and hosted
  Vercel streaming verification.
- Roadmap: Phase 06 Cashfree (sandbox-mocked locally first),
  Phase 07 verification, Phase 08 secure downloads (local adapter in
  dev), Phase 09 publishing + validation, Phase 10 hardening,
  Phase 11 E2E (mocked/local), Phase 12 production activation with
  real credentials and hosted streaming proof — only after explicit
  owner approval.

## Payments (Phase 06)

- Reusable server-only payment layer in `api/_lib/` (errors, config,
  websites, orders, service/factory, mock + Cashfree adapters, HTTP
  validation). See `docs/CREATIVE-LAB-PAYMENTS.md`.
- `LAB_PAYMENT_MODE=mock|cashfree`; mock fails closed in production,
  Cashfree never falls back to mock. Prices always come from the
  server catalogue resolver (`creativeLabPayments.js`).
- Local flow: `/lab/checkout` + `/lab/return`, `POST /api/lab/checkout`,
  `POST /api/lab/order-status`, `POST /api/lab/simulate` (mock only).
  Run locally with `npm run dev:lab`. Mock orders are in-memory and are
  lost on restart. No real Cashfree calls in Phase 06; verification and
  webhooks are Phase 07, downloads Phase 08.
