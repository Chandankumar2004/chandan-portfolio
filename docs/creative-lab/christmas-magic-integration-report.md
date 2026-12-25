# Christmas Magic 3D integration audit (Phase 6A)

Date: 2026-12-23  
Scope: local integration only; no commit, push, deployment, payment order or environment change.

## Source audit

The approved read-only clone of `Chandankumar2004/Christmas` is a separate Vite application using React 19.0.1, React Three Fiber 9, Three.js 0.187, TypeScript and Vite 8. It contains:

- Eight validated themes: classic, winter, romantic, royal, family, santa, gingerbread and celestial.
- Hash-encoded share payloads (`#card=`) containing recipient, sender, message, theme and an optional compressed photo.
- Local draft/settings persistence through localStorage/sessionStorage and optional IndexedDB audio/photo records.
- Photo processing with bounded share data, local music tracks and a MediaRecorder export path. The source default is a 13-second export at 60 FPS; the implementation clamps exports to 4–30 seconds and chooses a browser-supported MP4/WebM codec.
- A standalone `main.tsx`/`App.tsx` root and no parent-frame postMessage contract. The existing share links remain free legacy links and are not used as paid entitlement.

The source repository had no committed `dist` output. A temporary dependency install/build succeeded with `npm install --legacy-peer-deps` and `npm run build`; the generated static app was copied into the portfolio preview directory. React 19 is therefore isolated in an iframe rather than mounted in the portfolio React 18 root.

## Local changes

- Added a published, preview-only `christmas-magic-3d` catalogue entry with the eight-theme/product capabilities and explicit `purchaseDisabled: true`.
- Added a same-origin preview registry entry at `/lab-previews/christmas-magic-3d/index.html`.
- Added the built standalone preview under `public/lab-previews/christmas-magic-3d/` (11 files, approximately 1.84 MB). It is static and uses no external runtime service.
- Added `isPreviewOnlyProduct()` and made the catalogue card show “Preview only” instead of a free/purchase price for this entry.
- Product details now recognize `previewOnly`/`purchaseDisabled`; the preview is not allowed to start a purchase. The existing checkout, verification, recovery and download flow for Eternal Rose is unchanged. The Christmas preview displays an explicit pending-verification notice.

No production `LAB_PRIVATE_PRODUCT_MAP`, payment configuration, customer archive or existing Eternal Rose ZIP was changed. No Christmas purchase option was enabled.

## Package preparation (not published)

A temporary source package was created outside the repository at:

`%TEMP%\christmas-magic-3d-v1.0.0-source.zip`

Size: 416,736 bytes  
SHA-256: `F450BE99583599C4116B2D649C5FE0608175B89A84AD9B4FE455650CCE92949B`

This is an audit artifact only. It was not copied into `release/`, uploaded to GitHub, mapped to a product, or made downloadable.

## Verification

- Christmas source build: passed (`vite v8.4.5`, 2,114 modules transformed).
- Portfolio lint: passed (`npm run lint`).
- Portfolio production build: passed, including sitemap/prerender/gift generation.
- Existing Eternal Rose archive was not touched.
- No real payment orders or external production changes were made.

## Remaining blockers before sale

1. The standalone Christmas app has no tested Creative Lab purchase proof, server-side entitlement, private archive mapping, recovery, gift-token binding or download-token integration. Its ₹5/₹10/₹29 options therefore remain disabled.
2. A product-specific customization bridge is not implemented because the source app has no postMessage protocol. Personalization currently runs inside the isolated preview as intended; outer Creative Lab controls are not used for this product.
3. Browser acceptance of the copied preview (desktop/mobile WebGL, theme switching, photo limits, audio, export cancellation and actual MP4/WebM output) still needs a Playwright run with the local build served using correct MIME types.
4. Before enabling any purchase option, create and security-review a standalone source package, verify its checksum, add an additive private-storage mapping, and add server-side product/version/purchase-option tests. Do not reuse Eternal Rose’s mapping or ZIP.

## Recommended next gate

Keep `christmas-magic-3d` preview-only until the browser and entitlement tests above pass. Then review each option separately (Share Gift, Download Video, Download Source), with the existing server-side verification and refund protections reused without any client-side bypass.
