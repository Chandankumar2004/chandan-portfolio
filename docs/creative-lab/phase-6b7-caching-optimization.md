# Phase 6B.7 — CDN and Browser Caching Optimization

Date: 2026-12-24  
Scope: local configuration and regression verification only. No deployment,
commit, push, payment activation, environment change, or customer archive
change was performed.

## Audit summary

Before this phase, Vercel had `max-age=0, must-revalidate` for
`/lab-previews/*`, but no explicit long-lived policy for Vite `/assets/*`,
Earth assets, thumbnails, or gallery media. API handlers already set
`private, no-store` for downloads, and the new route-wide API rule makes that
protection explicit at the hosting layer as well.

The existing CSP, rewrites, redirects, AdSense behavior, iframe isolation, and
payment authorization were preserved.

## Policies added

| Resource | Policy | Reason |
| --- | --- | --- |
| `/assets/*` | `public, max-age=31536000, immutable` | Vite content-hashed application assets |
| `/lab-previews/*/assets/*` | `public, max-age=31536000, immutable` | Hashed standalone preview bundles |
| `/lab-thumbs/*`, `/lab-gallery/*` | `public, max-age=86400, must-revalidate` | Public media may be replaced at the same URL |
| `/planet/*`, `/planet-optimized/*` | `public, max-age=86400, must-revalidate` | Public model/textures with conservative refresh |
| `/`, `/lab/*`, `index.html`, `gift.html`, `/lab-previews/*` | `public, max-age=0, must-revalidate` | HTML and entry documents must refresh after deploys |
| `/api/*` | `private, no-store, max-age=0, must-revalidate` plus `Pragma: no-cache` | Checkout, verification, recovery, gifts, tokens, and downloads must never be cached |

The `/api/*` rule covers `/api/lab/checkout`, `/verify`, `/recover`,
`/order-status`, `/download-token`, `/download`, `/share/verify`, and webhook
routes. It prevents public or cross-customer cache reuse; it does not replace
the server-side purchase-proof, gateway, refund, checksum, or token checks.

## Local verification

Added `scripts/cache-headers.test.mjs` and the `test:cache-headers` npm script.
The five tests verify immutable hashed assets, conservative mutable media,
HTML freshness, private API responses, and payment/download route coverage.

Results:

- Cache-header policy tests: **5 passed, 0 failed**.
- Full Creative Lab regression: **277 passed, 0 failed, 1 skipped** (278 total).
- Notification rendering: **15 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed.

The build still reports the existing non-fatal large Three.js chunk and
`three-stdlib` direct-`eval` warning; neither is related to caching.

## Network and cache evidence

The initial production build payload is unchanged by response headers. The
current representative output includes `dist/index.html` at 2.59 kB, the main
application chunk at 184.87 kB, the Earth chunk at 88.44 kB, and the Three.js
chunk at 680.00 kB before compression. Long-lived caching affects repeat
requests, not the first response bytes.

The automated local harness validates the exact header policy but does not
implement a browser/CDN cache. Therefore it cannot honestly claim cache hits,
transferred-byte savings, or Vercel edge behavior. A hosted verification must
compare two requests in a deployed browser/network panel and record `Age`,
`x-vercel-cache`, `ETag`/304 behavior, transferred bytes, and request counts.

## Security and freshness checks

- Payment, verification, recovery, gift verification, download-token, and ZIP
  download responses are covered by private no-store policy.
- Mutable media is not marked immutable.
- HTML is revalidated, preventing stale HTML from referencing removed hashed
  assets.
- No service worker, wildcard cache permission, CSP weakening, or new CDN was
  introduced.
- The existing iframe sandbox storage limitation remains documented and was
  not bypassed.

## Modified files

- `vercel.json` — safe cache headers only.
- `scripts/cache-headers.test.mjs` — five local policy/security tests.
- `package.json` — `test:cache-headers` script.
- `docs/creative-lab/phase-6b7-caching-optimization.md` — this report.

## Production verification checklist

After an approved deployment, verify with a real Vercel URL:

1. Request `/`, `/lab`, and a standalone preview HTML twice; confirm HTML is
   revalidated and does not serve stale asset references.
2. Request a hashed `/assets/*.js` and preview `/assets/*.js` twice; confirm
   immutable caching and an edge/browser cache hit on the second request.
3. Request model, thumbnail, poster, and video assets; confirm conservative
   revalidation and correct MIME/range behavior.
4. Request checkout, verification, recovery, gift verification,
   download-token, and download endpoints; confirm `private, no-store` and no
   cross-customer cache reuse.
5. Confirm CSP, iframe sandbox behavior, AdSense, payment authorization, and
   existing product isolation remain unchanged.

## Remaining limitations

Vercel CDN cache hits were not measured because this phase was local-only. The
policies are ready for hosted verification, but production cache status must be
confirmed after deployment rather than inferred from the local test harness.

Phase 6B.7 is complete locally and remains uncommitted and undeployed.
