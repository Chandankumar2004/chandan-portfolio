# Phase 7A — Christmas Animated Card Preview

Date: 2026-12-25  
Scope: local-only implementation and verification.

## Implementation

Christmas now uses the existing `ProductCard` `previewVideo` contract. No shared card component or Eternal Rose source was changed in this phase.

Added catalogue metadata in `src/lab/data/products.json`:

- MP4: `/lab-previews/christmas-magic-3d/preview/preview.mp4`
- WebM fallback: `/lab-previews/christmas-magic-3d/preview/preview.webm`
- Existing Christmas poster remains the fallback image.

The assets are 10-second derivatives of the verified real Christmas application export, resized to 640×1138 for catalogue use:

- MP4/H.264: 1,281,564 bytes, 30 FPS, 10.000 seconds.
- WebM/VP9: 2,164,263 bytes, 30 FPS, 10.000 seconds.

The existing card behavior remains responsible for muted autoplay, looping, inline mobile playback, lazy visibility activation, pause-on-intersection exit, and reduced-motion poster fallback. No full Three.js application is loaded inside a card.

## Verification

- Catalogue validation: **17 passed**.
- Preview registry tests: **6 passed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed with existing LF/CRLF warnings only.
- Local production browser: Christmas card video loaded the configured MP4, reached `readyState: 4`, and advanced to approximately 4 seconds while visible.
- The card’s pause-on-exit and reduced-motion branches are present in the existing component; a multi-section scroll test could not isolate one Christmas card from the duplicate Featured/Latest instances conclusively, so those are not marked as fully browser-verified here.

## Eternal Rose protection

No file under `public/lab-previews/eternal-rose/` appears in the diff from this phase. Eternal Rose catalogue metadata, preview assets, ZIPs and functionality were not rebuilt or modified.

## Remaining limitation

The local autoplay path is confirmed. A dedicated browser pass should still verify pause/resume on a single isolated Christmas card and the reduced-motion poster-only state before deployment. No deployment, commit or push was performed.
