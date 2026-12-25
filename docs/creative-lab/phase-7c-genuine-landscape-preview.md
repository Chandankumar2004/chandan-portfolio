# Phase 7C — Genuine Landscape Christmas Preview

Date: 2026-12-25  
Scope: local-only Christmas promotional preview correction.

## Implementation

The previous portrait-plus-blur asset was replaced with a native landscape render from the actual Christmas Three.js scene. A separate `?promo=landscape` source mode was added to the editable Christmas application:

- `App.tsx` starts directly in the animated greeting stage and hides creator controls for promotional capture.
- `ChristmasCanvas.tsx` passes a promotional-landscape flag to the camera rig.
- `CinematicRig.tsx` uses a dedicated 16:9 camera profile (`47°` FOV, centered landscape position/target) without changing customer export settings.

The normal interactive preview and customer video-export path are unchanged. The integrated preview was rebuilt from the editable source; no minified bundle was manually patched.

## Generated assets

The fresh browser capture was recorded at a native 1280×720 viewport from `?promo=landscape`, then encoded to:

- `preview.mp4`: H.264, 1280×720, 30 FPS, 10.000 seconds, 300 frames, 383,279 bytes.
- `preview.webm`: VP9, 1280×720, 30 FPS, 10.000 seconds, 300 frames, 498,633 bytes.
- `preview-poster.jpg`: native 1280×720 poster, 66,764 bytes.

The scene fills the full frame: the main tree is centered and large, surrounding trees, gifts, snowfall, lighting and the animated sleigh are visible across the width. There are no portrait side panels, black bars, stretching or crop-based framing.

## Browser evidence

The rebuilt promotional source rendered a real Three.js canvas with no page errors at 1280×720, 1440×900 and 390×844. Screenshots:

- [promo-1280.png](../../test-evidence/christmas/phase-7c/promo-1280.png)
- [promo-1440.png](../../test-evidence/christmas/phase-7c/promo-1440.png)
- [promo-390.png](../../test-evidence/christmas/phase-7c/promo-390.png)

The 1280px screenshot was visually inspected and confirms genuine full-width landscape composition. The 10.5-second headed browser recording is retained under `test-evidence/christmas/phase-7c/raw/` as the source capture evidence.

## Verification

- Standalone TypeScript check: passed.
- Standalone ESLint: passed.
- Standalone tests: **18 passed**.
- Catalogue tests: **17 passed**.
- Preview registry tests: **6 passed**.
- Portfolio ESLint: passed.
- Portfolio production build: passed.
- `git diff --check`: passed with existing LF/CRLF conversion warnings only.
- `git diff --name-only -- public/lab-previews/eternal-rose`: no files reported.

No Eternal Rose source, assets, ZIP, card dimensions, payment systems, environment variables, deployment, commit or push were changed.
