# Creative Lab — Phase 07B: Static Gift Metadata (WhatsApp Rich Preview)

**Repository:** `D:/chandan-portfolio`
**Branch:** `main`
**Baseline HEAD:** `9210e61` (origin/main, up to date)
**Working tree:** Modified (uncommitted — not committed, not pushed, not deployed)
**Phase date:** 2026-12-20
**Status:** Verification complete — awaiting approval

---

## 1. Confirmed Root Cause

Client-side React metadata (set via `useEffect` after hydration) does not satisfy crawlers that do not execute JavaScript — WhatsApp, facebookexternalhit, Twitterbot, TelegramBot, and Googlebot fetch raw HTML and cannot see React-injected Open Graph tags. The gift page (`/lab/gift/:token`) previously rendered generic or no OG metadata in the initial HTML response, producing poor or broken rich previews when gift links are shared.

---

## 2. Build-Generated HTML Architecture

No Next.js migration, no Edge Middleware, no database, no external services, no new dependencies.

A dedicated build step generates `dist/gift.html` from the actual compiled `dist/index.html` after Vite builds. The script `scripts/generate-gift-html.mjs`:

- Reads the real compiled `dist/index.html` (never hardcodes hashed filenames)
- Preserves the React root element (`<div id="root"></div>`)
- Preserves actual hashed JavaScript and CSS asset references (e.g. `/assets/index-e3e3f580.js`, `/assets/index-89b54a37.css`)
- Preserves preconnect/font references
- Replaces homepage-specific metadata with gift-specific metadata
- Removes the homepage canonical URL (private gift URLs must not be identified as one public page)
- Removes JSON-LD structured data (not applicable to a generic gift shell)
- Omits `og:url` (distinct gift tokens are not collapsed into a single page identity)
- Sets `robots: noindex, nofollow`
- Ensures asset URLs are absolute (`/assets/...`) so they resolve correctly from nested `/lab/gift/:token` routes

Wired into the build chain:

```
"build": "node scripts/generate-sitemap.mjs && vite build && node scripts/prerender-products.mjs && node scripts/generate-gift-html.mjs"
```

Does not depend on reading `dist/index.html` from the Edge runtime — generation happens at build time only.

---

## 3. Gift Metadata

All fields added directly to the generated `dist/gift.html`:

| Field | Value |
|-------|-------|
| `title` | `A Special Gift Just For You ❤️` |
| `description` | `Someone has created a beautiful personalized surprise for you. Open your Eternal Rose and discover a little magic made with love.` |
| `og:title` | `A Special Gift Just For You ❤️` |
| `og:description` | Same as description |
| `og:type` | `website` |
| `og:image` | `https://chandan-portfolio-tau.vercel.app/og-gift-preview.png` |
| `og:image:secure_url` | `https://chandan-portfolio-tau.vercel.app/og-gift-preview.png` |
| `og:image:width` | `1200` |
| `og:image:height` | `630` |
| `og:image:alt` | `Eternal Rose gift preview — glowing rose on a dark violet background` |
| `og:site_name` | `Creative Lab` |
| `twitter:card` | `summary_large_image` |
| `twitter:title` | `A Special Gift Just For You ❤️` |
| `twitter:description` | Same as description |
| `twitter:image` | `https://chandan-portfolio-tau.vercel.app/og-gift-preview.png` |
| `robots` | `noindex, nofollow` |

**Intentionally omitted:** `og:url`, `canonical`, JSON-LD structured data, recipient names, sender names, personal messages, order IDs, signed tokens. Metadata is generic and identical for every gift link.

---

## 4. Preview Image

Reused existing local artwork: `public/og-gift-preview.png`

| Property | Value |
|----------|-------|
| Dimensions | 1200 × 630 |
| Format | PNG |
| File size | 4.0 KB (well below 300 KB target) |
| MIME type | `image/png` |
| Origin | `https://chandan-portfolio-tau.vercel.app/og-gift-preview.png` |

No external image services. No private customer information. Publicly accessible at the site root.

---

## 5. Vercel Rewrite Configuration

`vercel.json` — narrowly scoped rewrite evaluated before the generic SPA catch-all:

```json
{
  "rewrites": [
    { "source": "/((?!lab-previews/|lab-thumbs/|lab-gallery/|api/|assets/|lab/gift/).*)", "destination": "/index.html" },
    { "source": "/lab/gift/:token", "destination": "/gift.html" }
  ],
  ...
}
```

The catch-all (index 0) excludes `lab/gift/` so `/lab/gift/:token` does not match it and falls through to the gift rewrite (index 1). The gift HTML is served while the original browser URL (`/lab/gift/:token`) is preserved — recipients are not redirected to `/gift.html` and the token remains in the URL for React Router to read.

**Not interfered with:**
- `/api/lab/*` — excluded from catch-all, handled by API routes
- `/lab/eternal-rose` — matches catch-all → `index.html` (SPA)
- `/lab/return` — matches catch-all → `index.html`
- `/lab/export-video/*` — matches catch-all → `index.html`
- `/lab/preview/*` — excluded from catch-all
- Static assets (`/assets/*`) — excluded from catch-all
- Portfolio homepage — matches catch-all → `index.html`
- Existing SEO prerendered pages (`/lab/eternal-rose`) — unaffected

Gift HTML headers (`/gift.html`):
- `Cache-Control: public, max-age=0, must-revalidate`
- `Referrer-Policy: no-referrer` (minimizes token leakage in Referer headers)

---

## 6. Security and Privacy

### Client-side GiftPage metadata (section 6 review)

The client-side GiftPage Open Graph metadata that was added in a prior step **was removed** because it injected private personalization (recipient name, sender name, personal message, page URL with token) into the DOM after hydration. `GiftPage.jsx` now contains no OG/Twitter meta tag injection. Public metadata is generic and consistent with the generated `gift.html` shell.

### Authorization unchanged

- Gift authorization remains server-side via `/api/lab/share/verify` (signed token + verified payment)
- Invalid tokens cannot unlock gift content
- Expired tokens cannot unlock gift content
- Gift metadata grants no authorization
- No recovery or purchase proofs in metadata
- No token logging
- No private personalization in HTML
- No private gift URLs in sitemap (`sitemap.xml` contains only home, `/lab`, and published product pages)
- `robots: noindex, nofollow` on gift.html
- Restrictive `Referrer-Policy: no-referrer` on gift.html

### robots.txt policy

`Disallow: /lab/gift/` was **removed** from `public/robots.txt` (the build-regenerated file no longer includes it). Rationale: `Disallow` prevents compliant crawlers from reading page-level `noindex` and can interfere with social preview crawlers. Instead, gift pages are crawlable so social crawlers can fetch OG tags, while `noindex, nofollow` in the HTML meta discourages search indexing. `robots.txt` alone is not relied upon to prevent indexing.

---

## 7. Local HTTP Verification

A local HTTP server mimicking the `vercel.json` rewrite rules served `dist/` and was queried with browser and crawler user agents. All checks passed:

| Check | Result |
|-------|--------|
| Gift shell HTTP 200 (browser) | ✅ 200 |
| Original URL preserved in `X-Rewritten-From` | ✅ `/lab/gift/test-token-abc123` |
| Rewritten to `/gift.html` | ✅ `/gift.html` |
| Generic gift title in raw HTML | ✅ |
| `og:title`, `og:description`, `og:image`, `og:image:secure_url` | ✅ |
| `og:image:width` 1200, `og:image:height` 630 | ✅ |
| `og:image:alt`, `og:type`, `og:site_name` | ✅ |
| `twitter:card: summary_large_image` | ✅ |
| `robots: noindex, nofollow` | ✅ |
| No duplicate OG tags (each appears once) | ✅ |
| No `og:url`, no `canonical`, no JSON-LD | ✅ |
| No `recipientName`, `senderName`, `orderId`, `token` in HTML | ✅ |
| React root element `<div id="root"></div>` | ✅ |
| Hashed JS/CSS asset references | ✅ |
| WhatsApp UA: HTTP 200 + og:title in raw HTML | ✅ |
| facebookexternalhit UA: HTTP 200 + og:title | ✅ |
| Twitterbot UA: HTTP 200 + og:title | ✅ |
| TelegramBot UA: HTTP 200 + og:title | ✅ |
| Googlebot UA: HTTP 200 + og:title | ✅ |
| Preview image HTTP 200 | ✅ |
| Preview image MIME `image/png` | ✅ |
| Preview image 1200 × 630 | ✅ |
| Preview image 4.0 KB (< 300 KB) | ✅ |
| Compiled JS asset loads (HTTP 200) | ✅ |
| Compiled CSS asset loads (HTTP 200) | ✅ |
| Homepage metadata unchanged (title, og:url) | ✅ |

**Note:** Actual WhatsApp preview rendering remains pending until an explicitly approved deployment and real-device verification. Local HTTP verification confirms raw HTML metadata is correct but does not constitute WhatsApp production verification.

---

## 8. Regression Results

| Check | Command | Result |
|-------|---------|--------|
| Lint | `npm run lint` | 0 errors, 0 warnings ✅ |
| Build | `npm run build` | ✅ Built successfully |
| Test suite | `npm run test:lab` | 272 pass, 0 fail, 1 skip ✅ |
| Notification render | `npm run test:notification-render` | 15/15 pass ✅ |
| Design validation | `npm run validate:designs` | ✅ Catalogue valid |

The 1 pre-existing skip is the thumbnail capture test (skipped without Chrome), unchanged from before.

No tests deleted or weakened. 15 new gift HTML metadata assertions added via `scripts/gift-html.test.mjs`.

---

## 9. Changed Files

### Modified

| File | Change |
|------|--------|
| `package.json` | Added `generate-gift-html.mjs` to build chain; added `gift-html.test.mjs` to `test:lab` |
| `vercel.json` | Added `/lab/gift/:token` → `/gift.html` rewrite; excluded `lab/gift/` from catch-all; added `/gift.html` headers (cache + referrer policy) |
| `public/robots.txt` | Regenerated by build (no `Disallow: /lab/gift/` — gift pages crawlable for social previews, noindex via meta) |
| `src/lab/lib/seo.js` | Reverted `upsertMeta` export (not needed; build script uses string replacement) |
| `src/pages/GiftPage.jsx` | Removed client-side OG/Twitter meta injection that leaked personalization |
| `public/lab-previews/eternal-rose/app.js` | (Pre-existing Phase 02 change — HUD texture fix) |
| `src/components/lab/notifications/notificationMapper.js` | (Pre-existing Phase 02 change — export error mappings) |
| `src/lab/lib/eternalRoseAnimation.js` | (Pre-existing Phase 02 change — WebCodecs export, deterministic timestamps) |
| `src/lab/lib/videoExport.js` | (Pre-existing Phase 02 change — re-export new functions) |
| `src/pages/VideoExportPage.jsx` | (Pre-existing Phase 02 change — codec selector UI) |
| `scripts/preview-registry.test.mjs` | (Pre-existing Phase 02 change — OG URL assertion refinement) |

### New (untracked)

| File | Purpose |
|------|---------|
| `scripts/generate-gift-html.mjs` | Build step: generates `dist/gift.html` from `dist/index.html` |
| `scripts/gift-html.test.mjs` | 15 tests: gift HTML metadata, asset references, no personalization leak |
| `scripts/verify-gift-http.mjs` | Local HTTP verification script (crawler UAs, image, assets, homepage) |
| `public/og-gift-preview.png` | 1200×630 gift preview image (4 KB) |
| `public/og-gift-preview.svg` | SVG source for gift preview image |
| `docs/creative-lab/phase-07b-static-gift-metadata.md` | This report |

---

## 10. Remaining Limitations

| Limitation | Details |
|------------|---------|
| WhatsApp production verification | Local HTTP verification confirms raw HTML metadata is correct, but actual WhatsApp rich preview rendering requires an approved deployment and real-device verification. Not claimed as verified. |
| Vercel dev CLI | Could not run `vercel dev` locally (no credentials). Rewrite behavior verified via a local HTTP server mimicking `vercel.json` rules instead. |
| Social crawler caching | WhatsApp/Facebook/Twitter cache preview data per URL; changing metadata after a link has been shared may not update existing previews until cache expires. |
| `og:url` omission | Gift pages have no canonical URL, which is correct for privacy but means each gift token is treated as a separate page by social crawlers (no consolidated share count). |

---

## 11. Final Git Status

```
Branch: main
HEAD: 9210e61 (origin/main, up to date)

Modified files (uncommitted):
  M package.json
  M public/lab-previews/eternal-rose/app.js
  M scripts/preview-registry.test.mjs
  M src/components/lab/notifications/notificationMapper.js
  M src/lab/lib/eternalRoseAnimation.js
  M src/lab/lib/livePreview.js          (Phase 08C: specific target origin)
  M src/lab/lib/seo.js
  M src/lab/lib/videoExport.js
  M src/pages/VideoExportPage.jsx
  M src/pages/GiftPage.jsx              (Phase 07B: removed client-side OG injection)
  M src/pages/ProductDetails.jsx        (Phase 08C: customization sender)
  M vercel.json

New files (untracked):
  ?? docs/creative-lab/
  ?? public/og-gift-preview.png
  ?? public/og-gift-preview.svg
  ?? scripts/fixtures/
  ?? scripts/generate-gift-html.mjs
  ?? scripts/gift-html.test.mjs
  ?? scripts/verify-gift-http.mjs
  ?? scripts/verify-video-exports.mjs
  ?? scripts/video-export-browser.mjs
  ?? scripts/video-export-stability.test.mjs
  ?? test-evidence/
  ?? test-exports/
  ?? test-results/
  ?? vite.config.js.timestamp-*.mjs
```

**Note:** The Phase 08C postMessage security fix (specific target origin instead of `"*"` in `src/lab/lib/livePreview.js` and `public/lab-previews/eternal-rose/app.js`) landed after the Phase 07B report's initial snapshot and is included above. See `docs/creative-lab/phase-03-final-verification.md` section 0 for the full amendment record.

**Not committed, not pushed, not deployed** — as specified in the Phase 07B restrictions.

Stopping and awaiting approval.
