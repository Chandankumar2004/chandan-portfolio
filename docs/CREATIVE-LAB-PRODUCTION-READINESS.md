# Creative Lab — Production Readiness (Phase 11 → Phase 12 Gate)

Local readiness only. **No external service was activated in Phase 11** and
nothing is deployable as-is for real sales until the Phase 12 checklist below
is completed and explicitly approved.

## Local readiness verdict

| Gate | Status |
| --- | --- |
| Full local test suite (133 tests: catalogue, previews, storage, payments, verification, webhooks, downloads, publishing, Phase 10 hardening, Phase 11 E2E/recovery) | **PASS** |
| Catalogue validation, lint, production build | **PASS** |
| Production fail-closed gates (mock payments, simulate endpoint, local storage rejected under `NODE_ENV=production`) | **PASS** (unit + handler level) |
| `dist/` hygiene (no secret values, no ZIPs, no private map/paths) | **PASS** |
| Security headers defined (`vercel.json` CSP/HSTS/framing/nosniff/referrer/permissions) + API JSON headers | **PASS** (config); hosted enforcement **NOT TESTED** |
| Sitemap/robots generation; demo/draft/checkout/return/preview/legal excluded | **PASS** (all current products are demos → sitemap has home + `/lab` only) |
| Prerender pipeline for future real products (0 rendered today — no non-demo products) | **PASS** (pipeline runs in build; output verified empty-by-design) |
| Server-only private mapping reproducible (`api/_lib/private-product-map.json` + manifests + `validate:designs` checks) | **PASS** |
| Purchase recovery (stateless, DB-free) | **PASS** (local/mocked) |
| Real Cashfree sandbox/live behaviour | **DEFERRED → Phase 12** |
| Real GitHub private-ZIP retrieval | **DEFERRED → Phase 12** |
| Credential rotation (values once exposed in `.env.example` history) | **DEFERRED → Phase 12 (mandatory before activation)** |
| Legal texts owner-approved for real sales | **DEFERRED** (drafts published at `/legal/*`, marked owner-review-required) |
| Hosting commercial-plan eligibility (Vercel Hobby is personal/non-commercial) | **DEFERRED → owner decision** |
| Dependency majors (react-router-dom 7, vite 8, eslint 10) | **DEFERRED → owner approval required** (no compatible fixes remain) |
| Lighthouse scores | **NOT TESTED** locally |
| Visual/keyboard/fullscreen browser checks | **NOT TESTED** automatically — see manual checklist |

## Phase 12 integration checklist (execute only after explicit approval)

### Credentials & secrets (rotate first — never reuse exposed values)
- [ ] Generate fresh `CASHFREE_CLIENT_ID` / `CASHFREE_CLIENT_SECRET` from the Cashfree dashboard (sandbox first, then production keys separately).
- [ ] Generate fresh fine-grained GitHub PAT (Contents: Read-only + Metadata) for the private source repo; confirm the previously exposed token values are revoked wherever they appeared.
- [ ] Generate new ≥32-char random `DOWNLOAD_TOKEN_SECRET` and `PURCHASE_PROOF_SECRET` (separate values) in the hosting provider's env settings; `.env.local` mirrors only for local dev.
- [ ] Confirm `.env.local`, `release/`, and any secret-bearing files remain git-ignored; re-run the dist secret scan after every build.

### Cashfree (sandbox → production)
- [ ] Create/verify merchant account, KYC, MCC category, and domain whitelisting for the production domain.
- [ ] In sandbox: create order (expect 201 + `purchaseProof` + `recoveryProof`), complete a UPI test payment, verify server-side status flips to verified, download the ZIP, and exercise refund → download refusal.
- [ ] Webhook: configure the production dashboard endpoint
  (https://chandan-portfolio-tau.vercel.app/api/lab/webhook), keep
  CASHFREE_CLIENT_SECRET set (Cashfree signs with the client secret), and
  confirm the handler accepts millisecond and second timestamps. Test
  failed/dropped events (200, no entitlement), duplicate/out-of-order
  deliveries, and the 502-retry path. Actual Cashfree delivery must be
  confirmed from a real event; synthetic signed tests do not prove delivery.
- [ ] Confirm the production checkout sets `order_meta.notify_url` to the
  public `/api/lab/webhook` (derived from `SITE_ORIGIN`); existing orders
  keep whatever they were created with.
- [ ] Confirm amounts: ₹10 sale ≈ ₹0.23 total Cashfree deduction (1.95% + 18% GST on fee); verify settlement reports match order references.
- [ ] Test purchase recovery end-to-end in a real browser: the checkout shows and downloads the recovery receipt before redirecting to Cashfree, then clear site data and recover from the return page with the saved code.

### GitHub private storage
- [ ] Create the private repo (planned `Chandankumar2004/creative-lab-source-code`), upload release ZIPs manually (Phase 09 automation is local-only), and map each in `api/_lib/private-product-map.json` with matching manifests.
- [ ] Set `LAB_STORAGE_MODE=github`, `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_REF` in hosting env; run `npm run check:github-zip` against staging.
- [ ] Verify purchased historical versions still resolve after catalogue updates (immutable product id + version keys).

### Hosting & configuration validation
- [ ] Confirm the hosting plan permits commercial sales (upgrade path/cost approved by owner) or migrate to an eligible host; keep Node runtime ≥18 for the API routes.
- [ ] Set production env: `LAB_PAYMENT_MODE=cashfree`, `LAB_STORAGE_MODE=github`, `NODE_ENV=production`, `SITE_ORIGIN=https://<production-domain>` (update canonical/OG/sitemap origin if the domain differs from `chandan-portfolio-tau.vercel.app`, then rebuild).
- [ ] Smoke-test production gates on the deployed preview: mock checkout/simulate/local-storage must refuse; missing Cashfree config must fail closed (500 `CONFIG`, no fallback).
- [ ] Verify live response headers (CSP, HSTS, nosniff, framing) and that the CSP permits the Cashfree SDK/checkout hosts; run the manual browser checklist against the deployment.
- [ ] Decide dependency majors (react-router-dom 7 / vite 8 / eslint 10) — schedule as their own tested change, never bundled silently with launch.

### Legal & launch content
- [ ] Owner (with legal counsel as needed) completes every `[Owner to complete: …]` placeholder: seller legal name/address, GST details, jurisdiction, retention periods, refund window, support hours; remove DRAFT banners only on approval.
- [ ] Confirm licence text matches what each product page states; confirm taxes/GST treatment for digital goods with an accountant.
- [ ] Publish the first real (non-demo) product via `npm run add:design` → `package:design`, map its ZIP, then rebuild so sitemap/prerender include it; verify its JSON-LD and canonical in the deployed HTML.
- [ ] Run Lighthouse + the manual checklist on the production deployment; record scores before announcing.

## Known limitations carried into production
- Rate limiting is per-instance in-memory (best-effort on serverless).
- Download tokens are reusable within their 15-minute TTL and cannot be revoked mid-window; downloaded files cannot be revoked at all.
- Purchase proof TTL 30 days (renewable via the 1-year recovery proof); if a customer loses **both** proof and recovery code, recovery requires manual support verification against Cashfree records (email + order reference) — there is intentionally no order-ID-only path.
- No accounts/database: the Cashfree dashboard remains the transaction audit trail.
