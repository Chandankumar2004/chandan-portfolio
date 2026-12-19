# Creative Lab — Final Local Test Report (Phase 11)

Scope: complete local audit/testing/bug-fix cycle. Local dummy data and mocked
services only; no real Cashfree/GitHub calls, payments, commits, pushes,
uploads, deployments, or external account changes.

## Results summary

| Area | Result |
| --- | --- |
| Automated tests (`npm run test:lab`) | **133/133 pass, 0 fail, 0 skipped** (121 pre-Phase-11 + 12 new Phase 11 E2E/security tests) |
| Catalogue validation (`validate:designs`) | PASS — 9 products (9 published), 9 categories, 3 previews |
| Lint (`npm run lint`) | PASS |
| Production build (`npm run build`, incl. SEO generation + prerender) | PASS |
| Live local HTTP smoke (`npm run dev:lab`, mock mode) | PASS — see below |
| Headless Chrome rendering/console (desktop/tablet/mobile) | PASS for DOM rendering + console cleanliness; visual layout inspection NOT TESTED (see checklist) |
| Dependency audit | 10 findings remain (8 dev-only, 2 production) — compatible fixes already exhausted; majors deferred pending approval |
| Lighthouse | NOT TESTED (CLI not installed; not fetched per no-new-dependencies constraint) |

## Requirement classification

### Portfolio & catalogue
- Homepage renders with all sections and navigation (headless Chrome DOM + content markers) — **PASS**
- Direct-route refresh for `/`, `/lab`, product, preview, checkout, return, legal, unknown routes (SPA shell + client 404) — **PASS** (HTTP) / render **PASS** (Chrome)
- Catalogue search/filter/sort/URL state — **PASS** (existing `catalogue.test.mjs`; URL params `q, category, price, sort`)
- Product details, breadcrumbs, related products — **PASS** (render + tests)
- Contact/footer links render — **PASS** (render); mailto/tel targets present in DOM — **PASS**

### Previews
- `animated-love-letter` (React, inline) renders in Chrome, no console errors — **PASS**
- `floating-hearts-animation` (HTML iframe) renders; iframe present; standalone document renders — **PASS**
- `aurora-burst-canvas` (HTML iframe) renders; standalone document contains a working `<canvas>` — **PASS**
- Products without a registered preview correctly show “in progress” copy — **PASS** (code path + catalogue data)
- Preview fullscreen button interaction — **NOT TESTED** (headless CLI cannot click; see manual checklist)

### Downloads & payments (mock, handler + live HTTP)
- Paid mock checkout → pending → success → verified → token → ZIP bytes with checksum match — **PASS**
- Failed / cancelled / expired outcomes: verified status correct, token issuance refused (403) — **PASS**
- Refunded: after success, refund → `refunded`, downloads refused — **PASS**
- Refund race: token issued before refund is refused at streaming re-verification — **PASS**
- Download-token renewal: repeated issuance yields distinct valid tokens — **PASS**
- Free download flow streams manifest-matching ZIP — **PASS**
- Historical versions: v1 purchase token streams v1 ZIP bytes after v2 exists — **PASS**
- ZIP extraction to disk: entries `index.html`, `LICENSE.txt`, `package.json`, `README.md`; inline JS passes `node --check`; `package.json` parses — **PASS**
- Actual browser click-to-save download — **NOT TESTED** (no click automation; byte stream + frontend save path verified by HTTP/code, see checklist)

### Purchase recovery (new in Phase 11)
- Separate-purpose recovery proof (HMAC, 1-year TTL) issued at Cashfree order creation; shown once with copy + downloadable `.txt` receipt; stored in `sessionStorage` as convenience backup — **PASS** (unit/handler tests)
- `POST /api/lab/recover`: valid code + order ID → fresh 30-day purchase proof; order ID alone → 403; bogus/tampered → 403; unknown fields → 400; code never required in URL — **PASS**
- Purpose separation: recovery proof rejected as purchase proof and vice versa — **PASS**
- Purchase-proof expiry (30 days) then recovery issues a working fresh proof — **PASS**
- Recovery expiry (after ~1 year) refused — **PASS**
- Server restart / new instance: stateless HMAC verifies with shared secret only — **PASS** (simulated with fresh service instances)
- Tab closure / new device: manual receipt-code entry path implemented in return-page UI — **PASS** (handler tests) / browser interaction **NOT TESTED**
- Cashfree-mode behaviour with mocked gateway responses only — **PASS** (no live calls made)

### Security
- Tampered/expired/cross-order proofs and tokens refused — **PASS**
- Malformed JSON, unknown fields, fake success fields, wrong amounts/tokens rejected — **PASS**
- Non-JSON content-type rejected; oversized bodies rejected — **PASS**
- Cross-origin (evil) checkout origin rejected; localhost dev origins allowed — **PASS** (existing test)
- Webhook signature/replay/out-of-order handling — **PASS** (existing tests)
- Production gates: mock payment, simulation endpoint, and local storage all fail closed under `NODE_ENV=production` — **PASS** (handler + factory level)
- `dist/` contains no secret values (scanned for the actual `.env.local` secret values), no ZIPs, no private-map paths — **PASS**
- Security headers present in `vercel.json` + API responses — **PASS** (static/unit); hosted enforcement — **NOT TESTED** (no deployment in this phase)

### Publishing automation
- Register (draft-by-default) → package (versioned ZIP + SHA-256 manifest) → update (historical preserved) → archive lifecycle — **PASS** (existing `publishing.test.mjs`, 12 tests, in temp sandboxes)
- Secret/symlink/oversize rejection, rollback — **PASS** (existing tests)

### Performance
- Raw/gzip bundle sizes measured (below) — **PASS**
- Lighthouse scores — **NOT TESTED** (tool unavailable locally)
- Reduced-motion: page renders under Chrome `--force-prefers-reduced-motion` with no errors; `MotionConfig reducedMotion='user'` on all Lab pages — **PASS** (render-level)
- Visual responsive layout inspection — **NOT TESTED** (screenshots captured at 1366×768, 768×1024, 390×844 but could not be visually inspected in this environment; DOM rendered correctly at all sizes)

## Bundle sizes (production build, gzip level 9)

| Asset | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| `index-*.js` (main) | 719,217 | 243,322 |
| `Preload-*.js` (Three.js chunk) | 923,348 | 248,454 |
| `Earth-*.js` | 97,244 | 29,569 |
| Lab chunks (Checkout/Return/LegalPage/CreativeLab/ProductDetails) | 9.3–11.6 KB each | 3.0–4.5 KB each |
| `index-*.css` | 65,594 | 11,989 |
| **All JS total** | **1,832,364** | **555,533** |

Main chunk essentially unchanged from the Phase 10 baseline (704K → ~702K); Phase 11 added only the lazy recovery UI inside existing chunks.

## Dependency audit (10 findings, individually classified)

Production (2):
- `react-router` **high** / `react-router-dom` moderate — fix only via `react-router-dom@7.18.7` (SemVer-major). Practical exposure is low: the app is a client-side SPA (no SSR hydration, so the `deserializeErrors()` advisory path is unused), all navigation targets are internal constants with encoded parameters (no user-controlled redirect paths), and `redirect()` helpers are not used. Risk accepted locally; migration deferred pending approval.

Development-only (8) — not shipped to users' browsers:
- `vite` high + `esbuild` moderate + `@vitejs/plugin-react` low (dev-server advisories; build tooling only) — fix requires `vite@8` major.
- `eslint`, `file-entry-cache`, `flat-cache`, `glob`, `rimraf` moderate (lint tooling chain) — fix requires `eslint@10` major.

`npm audit fix` (no `--force`) was re-run: no further compatible fixes exist. No breaking upgrade was forced.

## Bugs found and fixed in Phase 11

1. **Missing purchase recovery (requirement gap)** — implemented recovery proofs, `/api/lab/recover`, receipt download/copy UI, and return-page recovery form.
2. **Checkout UI in Cashfree mode** would have shown mock simulation buttons for a real order — now shows the recovery receipt panel + Cashfree completion guidance, and hides simulations unless mode is mock.
3. **Test-harness defects (not product bugs)**: E2E suite initially lacked `DOWNLOAD_TOKEN_SECRET` env (500s), assumed refunds apply to unpaid orders (mock adapter correctly requires a paid order), and assumed distinct token expiry timestamps within the same second (JTIs differ; expiry is second-granular). Tests corrected; product behaviour was already correct.

No other confirmed local defects were found; no working module was rebuilt.

## Browser testing method and limits

Available tooling: system Chrome driven headlessly (`--dump-dom`, `--virtual-time-budget`, screenshots, `--enable-logging=stderr`) against `npm run dev:lab`. Not installed: Playwright/Puppeteer/Lighthouse (fetching them would add dependencies/downloads, out of scope). Headless CLI cannot click, type, press Tab, or save downloads — those items are in `docs/CREATIVE-LAB-MANUAL-TEST-CHECKLIST.md` and marked NOT TESTED here rather than claimed as passed.

Observed: all tested routes rendered with expected content at desktop/tablet/mobile widths; **zero console errors and zero failed resource requests** across all Chrome runs; all three registered previews rendered (React inline, two HTML iframes + standalone documents); reduced-motion rendering clean.
