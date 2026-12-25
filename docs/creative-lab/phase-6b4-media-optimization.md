# Phase 6B.4 — Image, thumbnail and video loading optimization

Date: 2026-12-24  
Scope: local build only. No payment, recovery, AdSense, consent, security, Earth model, customer ZIP, downloadable export, dependency, commit, push or deployment changes.

## Summary

The active Earth path is `/planet-optimized/scene.gltf`; the Phase 6B.3 report contained one stale `/planet/scene.gltf` reference in its isolation section. That reference is corrected. The Earth model itself was not modified in this phase.

The main catalogue improvement is behavioral: product videos are no longer mounted or requested until their card enters the viewport. Posters remain visible immediately, videos pause and unmount when cards leave the viewport, and `prefers-reduced-motion` still disables preview playback.

## Media inventory

| Asset | Dimensions | Format | Bytes | Runtime use |
|---|---:|---|---:|---|
| `public/og-preview.png` | 1730×909 | PNG | 1,636,132 | Legacy URL retained for backwards compatibility |
| `public/og-preview.jpg` | 1730×909 | JPEG | 173,865 | New portfolio Open Graph/Twitter image |
| Christmas poster (original) | 1200×630 | JPEG | 173,477 | Standalone Christmas social metadata retained |
| Christmas poster (catalogue) | 1200×630 | WebP | 127,718 | Catalogue thumbnail/poster |
| Eternal Rose poster (original) | 960×540 | JPEG | 48,214 | Legacy/generated source retained |
| Eternal Rose poster (catalogue) | 960×540 | WebP | 26,386 | Catalogue thumbnail/video poster |
| Eternal Rose preview | 960×540 | MP4/H.264 | 678,681 | Unchanged; loaded only when visible |
| Eternal Rose fallback | 960×540 | WebM/VP9 | 944,985 | Unchanged; fallback only |
| Eternal Rose gallery desktop | 1366×768 | PNG | 728,575 | Not referenced by the application |
| Eternal Rose gallery mobile | 390×844 | PNG | 313,103 | Not referenced by the application |
| Eternal Rose thumbnail | 960×640 | PNG | 507,331 | Not referenced by the application |

The gallery and legacy thumbnail PNGs were not deleted in this phase because they are unreferenced but may be useful as authoring/source assets. They are not requested by the current application.

## Image optimization and visual checks

- Portfolio OG image: PNG → JPEG, 1,636,132 B → 173,865 B (89.4% smaller), same 1730×909 composition. The original PNG remains available so existing shared PNG URLs do not break; new metadata points to the JPEG.
- Christmas catalogue poster: JPEG → WebP, 173,477 B → 127,718 B (26.4% smaller), same 1200×630 dimensions. The standalone Christmas page continues to use its original JPEG social image.
- Eternal Rose catalogue poster: JPEG → existing WebP, 48,214 B → 26,386 B (45.3% smaller), same 960×540 dimensions. The standalone preview already preloads the WebP poster.
- Original and optimized portfolio OG images were visually inspected; composition and artwork are unchanged. Product posters retain their aspect ratios and are displayed in the existing `aspect-video` media frame, which reserves layout space.
- No customer downloadable video, archive or Earth asset was modified.

## Video loading behavior

`src/components/lab/ProductCard.jsx` now waits for the card's `IntersectionObserver` entry before mounting the `<video>`. It uses `preload="none"`, keeps the poster as the first paint, pauses/unmounts when the card leaves the viewport, and keeps reduced-motion behavior unchanged.

Before this change, a catalogue run after cards initialized requested the Eternal Rose MP4 before the card was scrolled into view (the prior run recorded duplicate MP4 requests). After the change, the initial catalogue run requested only the two WebP posters; no MP4 or WebM request occurred during the first 5 seconds. Scrolling the Eternal Rose card into view produced one MP4 request, `readyState=4`, and active playback. The fallback WebM remains available for browser fallback and is not downloaded unnecessarily.

## Fresh browser measurements

Measurements used Chromium/Playwright against the local production build. They are simulated browser measurements, not physical-device measurements.

### Catalogue cold cache, desktop 1440×900

| Metric | Result |
|---|---:|
| Initial page observation | 1,783 ms |
| Christmas poster transfer | 128,018 B |
| Eternal Rose poster transfer | 26,686 B |
| Initial video transfer | 0 B |
| Browser/page errors | none |

### Catalogue warm application reload, mobile 390×844

Two same-context reloads measured 1,423 ms and 1,297 ms. Because Vite preview does not emit long-lived cache headers, the browser still reported network transfers of 128,018 B and 26,686 B on both reloads; this is a server-header limitation, not evidence that the files were larger. A production CDN with cache headers should provide the expected warm-cache hit behavior.

### Visible-video verification

After scrolling the Eternal Rose card into view, exactly one MP4 request was observed. Both rendered card videos reached `readyState=4` and `paused=false`; no WebM fallback request occurred. This confirms that lazy loading did not break playback.

## Actual network savings

The catalogue's initial poster payload fell from the previous JPEG pair (221,691 content bytes) to the WebP pair (154,104 content bytes), saving 67,587 bytes (30.5%) before transfer framing. More importantly, the previous off-screen MP4 request was eliminated from initial catalogue loading; video bytes are now transferred only for a visible card. The OG image is not a page-load resource, so its reduction affects social-share fetches rather than first-page loading.

## Social metadata verification

`index.html`, `public/lab-previews/aurora-burst-canvas.html`, and `public/lab-previews/floating-hearts.html` now reference `https://chandan-portfolio-tau.vercel.app/og-preview.jpg` for both `og:image` and `twitter:image`. The standalone Christmas page keeps its own JPEG `og:image`; gift metadata and `og-gift-preview.png` were intentionally untouched.

## Future Creative Lab media standards

These are reusable targets, not hard rejection rules:

- Thumbnail: WebP/AVIF where supported, preferably below 100 KB.
- Product poster: WebP/AVIF where supported, preferably below 150 KB.
- OG image: broadly compatible JPEG/PNG, preferably below 300 KB.
- Short catalogue preview: preferably below 500 KB, with a poster-first `<video preload="none">` policy.
- Do not mount or request off-screen video; pause it when it leaves the viewport.
- Keep explicit aspect-ratio containers and meaningful `alt` text; use eager loading only for genuinely above-the-fold media.

## Verification

- Complete Creative Lab regression: **277 passed, 0 failed, 1 documented skip** (278 tests, non-isolated Node fallback used because isolated workers hit Windows `spawn EPERM`).
- Notification rendering: **15 passed, 0 failed**.
- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.
- Local catalogue/product browser checks: posters load without errors; off-screen video is not requested; visible video plays; Earth and product-specific isolation remain intact.

## Changed files

- `src/components/lab/ProductCard.jsx` — viewport-gated video mounting, `preload="none"`, pause/unmount behavior.
- `src/lab/data/products.json` — WebP poster/thumbnail paths for current products.
- `src/lab/...` metadata files and `index.html` — optimized portfolio OG JPEG references.
- `scripts/preview-ui.test.mjs` — poster path assertions updated.
- Added `public/og-preview.jpg` and `public/lab-previews/christmas-magic-3d/og-image.webp`.
- Added this report.

No deployment was performed. Temporary original-media copies are outside the repository under `C:\Users\chand\AppData\Local\Temp\media-original-20261224-104833`.
