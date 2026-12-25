# Phase 7B — Christmas Preview Video Framing

Date: 2026-12-25  
Scope: local-only Christmas promotional media correction.

## Correction

The previous Christmas card media was portrait (720×1280) inside a 16:9 product-card frame, which caused the important content to appear narrow and poorly framed. An existing landscape test file was inspected but rejected because it contained an unrelated red-cube scene.

The replacement uses the verified Christmas application export as its source. It preserves the complete portrait composition in the center and extends the same video into a softly blurred 16:9 background. This avoids cropping the tree, gifts or animations, avoids distortion, and removes black bars.

Updated only Christmas preview assets and catalogue metadata:

- `preview.mp4`: 1280×720, H.264, 30 FPS, 10 seconds, 1,207,162 bytes, 300 frames.
- `preview.webm`: 1280×720, VP9, 30 FPS, 10 seconds, 1,778,406 bytes, 300 frames.
- `preview-poster.jpg`: 1280×720, 50,427 bytes.
- `src/lab/data/products.json`: Christmas `previewVideo` poster now points to the new landscape poster.

Eternal Rose source, configuration, assets and ZIP files were not modified.

## Browser verification

The local production build was tested at 1440, 1024, 768, 390 and 320px widths. At every viewport, the Christmas video loaded at 1280×720 and advanced while visible. Screenshots are in `test-evidence/christmas/phase-7b/card-{width}.png`.

The 390px screenshot confirms the full tree/gift composition remains visible with blurred side fill and no stretching. The existing ProductCard continues to provide muted autoplay, looping, lazy loading and reduced-motion fallback.

The card video loaded and played in the browser at desktop and mobile widths. A dedicated isolated scroll-away pause assertion remains a follow-up because the catalogue renders Christmas in multiple sections; no shared component changes were made to alter that established behavior.

## Verification

- Catalogue tests: **17 passed**.
- Preview registry tests: **6 passed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed with existing LF/CRLF conversion warnings only.
- No payment, environment, Eternal Rose or deployment changes were made.
