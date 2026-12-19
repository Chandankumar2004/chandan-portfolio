# Creative Lab — Phase 10 Hardening, SEO and Launch Readiness

Status: implemented locally. No real Cashfree/GitHub calls, credentials,
payments, commit, push, upload, or deployment were made in this phase.

## Purchase authorization (resolves the order-ID-only recovery gap)

In Cashfree mode an order ID alone no longer authorizes anything:

- At order creation the server issues a signed **purchase proof**
  (`api/_lib/purchaseProof.js`, HMAC-SHA256, 30-day TTL) bound to website,
  order ID, product ID, version, amount (paise), currency, purpose, `iat`/`exp`.
  Secret: server-only `PURCHASE_PROOF_SECRET` (≥16 chars; missing = `CONFIG`,
  fail closed). The browser stores it in `sessionStorage` (`lab-proof:<orderId>`).
- Customer verification (`POST /api/lab/verify`), the Cashfree branch of
  order-status, and paid download-token issuance all require the proof and
  additionally check proof↔gateway-tag binding equality before granting
  anything. Webhook and internal download re-verification skip the customer
  proof (they are authenticated by signature / download token respectively).
- Proofs are stateless, so they survive server restarts and work across
  serverless instances sharing the secret. They are bearer-style within their
  TTL: treat a leaked proof like a leaked order credential. Rotating
  `PURCHASE_PROOF_SECRET` invalidates all outstanding proofs.
- Mock mode is unchanged (per-order access token), so the local flow is
  unaffected; mock/simulate/local storage remain rejected in production.

## Security headers and abuse damping

- `vercel.json` now sends a Content-Security-Policy (frame-ancestors `'self'`
  so same-origin sandboxed previews keep working; Cashfree SDK/checkout hosts
  allow-listed), HSTS (`max-age=31536000; includeSubDomains` — ignored over
  plain http, so localhost dev is unaffected), `X-Frame-Options: SAMEORIGIN`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a restrictive
  `Permissions-Policy`.
- API JSON responses also set `nosniff` + `Referrer-Policy: no-referrer`
  (`sendJson`); download responses already did.
- JSON endpoints reject a present non-JSON `Content-Type` (400) — requests
  with no content-type header (tests, some clients) remain accepted.
- In-memory per-instance rate limiting (`api/_lib/rateLimit.js`, 429
  `RATE_LIMITED`): checkout 20/min/IP, download-token 20/min, verify 30/min,
  order-status 30/min, download 30/min, simulate 60/min. **Limitation:**
  serverless instances do not share this memory, so limits are per-instance
  best-effort damping, not a distributed quota.

## SEO

- `index.html`: canonical + `robots` meta for the portfolio homepage.
- `npm run seo:generate` (also chained into `npm run build`) regenerates
  `public/sitemap.xml` and `public/robots.txt` from the catalogue:
  home + `/lab` + published **non-demo** products only. Demo/draft products,
  checkout, return, preview, and legal drafts are excluded; robots disallows
  `/api/`, checkout, return, and preview paths.
- `scripts/prerender-products.mjs` (also chained into build) prerenders each
  published non-demo product to `dist/lab/<slug>/index.html` with unique
  title/description/canonical/Open Graph/Twitter + Product/Offer/
  BreadcrumbList JSON-LD (no fabricated ratings/reviews). Currently all
  catalogue items are demos, so 0 pages render — new real products are picked
  up automatically at build time.
- Runtime pages set the same metadata dynamically (`src/lab/lib/seo.js`);
  demo product pages, checkout, return, preview, and legal drafts emit
  `noindex, follow`. Known SPA limitation: non-prerendered routes rely on
  JS execution for crawlers; prerendering covers future real products.

## Legal drafts (owner review required)

`/legal/privacy`, `/legal/terms`, `/legal/refunds`, `/legal/license`,
`/legal/delivery`, `/legal/contact` — linked from the footer and from each
other. Every page carries a visible **DRAFT — owner review required** notice,
is `noindex`, excluded from the sitemap, and uses bracketed
`[Owner to complete: …]` placeholders instead of invented business, GST,
jurisdiction, or retention terms. Support email is the address already
published in the site footer.

## Dependencies

`npm audit fix` (no `--force`) applied compatible patches: 12 → 10 findings
(1 low, 7 moderate, 2 high). Remaining highs (`react-router` via
`react-router-dom@7`, `vite@8`, plus `eslint@10`, `@vitejs/plugin-react@6`)
require breaking SemVer-major upgrades and were **not** forced. Note the
app is a client-side SPA (no SSR hydration), which limits exposure to the
react-router SSR advisories; internal links are constants, not user input.

## Verification (Phase 10)

- Tests: 121/121 pass (106 pre-existing + 15 new in
  `scripts/phase10.test.mjs`, incl. proof tamper/expiry/cross-order, gateway
  binding mismatch, factory fail-closed without `PURCHASE_PROOF_SECRET`,
  production mock rejection, rate limit 429, content-type rejection, header
  presence, sitemap/robots/JSON-LD rules). Existing Cashfree verification
  tests were updated to present a valid proof, as the new authorization
  requires.
- `validate:designs` pass (9 products), `lint` pass, `build` pass.
- Bundle before → after: main chunk 704K → 704K, LabCheckout 12K → 12K,
  LabReturn 12K → 12K, plus new lazy LegalPage chunk 12K. `dist/` secret
  scan clean.
- Live local HTTP smoke (mock): checkout 201 + `nosniff`, simulate → verify
  `verified`, `text/plain` rejected 400, canonical present in served HTML.
- NOT TESTED: browser visual/interaction/responsive/keyboard checks,
  Lighthouse, hosted header behaviour on Vercel, real Cashfree sandbox.

## Still blocked before any real sale (Phase 12 territory)

Rotate the previously exposed `.env.example` credential values (never reuse);
set real `PURCHASE_PROOF_SECRET` (≥32 random chars) in hosting env; Cashfree
account/KYC/domain whitelist; private GitHub repo + read-only token; Vercel
commercial-plan eligibility; owner-approved final legal texts; first real
(non-demo) product with mapped ZIP.
