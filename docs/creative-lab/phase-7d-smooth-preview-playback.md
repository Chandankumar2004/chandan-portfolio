# Phase 7D — Christmas Preview Smooth Playback

Date: 2026-12-25

## Result

The Christmas catalogue preview now uses deterministic frame-by-frame promotional renders. Eternal Rose, the shared `ProductCard` component, customer video exports, payment code and environment configuration were not changed.

## Confirmed root cause

The previous promo files were made from a real-time Playwright screen recording. The source recording (`test-evidence/christmas/phase-7c/raw/page@5e269292471e67dc86c531cf8542ac7c.webm`) was 800×450 at 25 FPS with 390 frames. `ffmpeg` `freezedetect` reported repeated freeze intervals, including 1.0–3.56 seconds and many short freezes through the remainder of the recording. This confirms capture-time frame pacing/drops, rather than a blank scene or a Three.js asset failure, as the source of the stutter.

## Corrected generation

The existing Christmas source exporter (`src/utils/videoExport.ts`) was invoked through a temporary, query-gated local harness and then removed. It used the existing Mediabunny deterministic path with explicit timestamps and the actual Christmas scene:

- 1280×720 native landscape canvas
- 10 seconds
- 30 FPS
- 300 rendered frames
- MP4: H.264
- WebM: VP9
- Music disabled for the muted catalogue preview

The permanent catalogue paths remain unchanged:

- `/lab-previews/christmas-magic-3d/preview/preview.mp4`
- `/lab-previews/christmas-magic-3d/preview/preview.webm`
- `/lab-previews/christmas-magic-3d/preview/preview-poster.jpg`

## Media verification

| Asset | Codec | Dimensions | Frame rate | Duration | Decoded frames | Size |
| --- | --- | --- | --- | --- | --- | ---: |
| `preview.mp4` | H.264 | 1280×720 | 30/1 | 10.000 s | 300 | 4,962,527 bytes |
| `preview.webm` | VP9 | 1280×720 | 30/1 | 10.000 s | 300 | 3,780,338 bytes |

`ffprobe` timestamps are monotonic at 0.033333-second intervals for MP4 (0.033/0.034-second container rounding for WebM), ending at 9.966/9.967 seconds. `blackdetect` reported no black intervals for either corrected asset. Adjacent-frame MD5 comparison found 0 duplicates in all 300 frames of each asset. `freezedetect` reported no interval for either corrected asset.

The first deterministic frame was also exported as the poster. The poster and mid-sequence screenshots show the full-width tree, gifts, surrounding forest, snowfall and lighting without bars or stretched content.

## Browser playback acceptance

Local production build was served from Vite and exercised with Chromium:

- Desktop 1440×900: two Christmas card instances were discovered in Featured/Latest; video `readyState=4`, muted autoplay, loop enabled, current time advanced, 5 complete loop wraps observed, no page errors.
- Mobile 390×844: the Christmas card mounted after scrolling into view; current time advanced, 5 complete loop wraps observed, no page errors.
- Scroll-away behavior: with 1440×600 and 390×400 viewports, the card was scrolled outside the observer root margin and the video was unmounted (`before=1`, `after=0`), leaving the poster fallback.
- Reduced motion: with `prefers-reduced-motion: reduce`, no Christmas video mounted and the poster remained visible.
- HTTP delivery: MP4 returned `200 Content-Type: video/mp4`; WebM returned `200 Content-Type: video/webm`; both supported byte ranges.
- Visual evidence: `test-evidence/christmas/phase-7d-desktop.png`, `phase-7d-mobile.png`, `phase-7d/poster.jpg` and `phase-7d/mid.jpg`.

## Verification commands

- `npm run build` — passed.
- `npm run lint` — passed.
- `node --test --experimental-test-isolation=none scripts/catalogue.test.mjs` — 17 passed, 0 failed.
- `node --test --experimental-test-isolation=none scripts/preview-registry.test.mjs` — 6 passed, 0 failed.
- Recovered Christmas source: `npm run lint` (TypeScript) passed, `npm run eslint` passed, `npm test` — 18 passed, and `npm run build` passed.
- `git diff --check` — passed; existing LF/CRLF normalization warnings remain.

The first unprivileged Node test attempt hit the known Windows `spawn EPERM` worker restriction; the two focused tests were rerun with test isolation disabled and passed. No test or security assertion was weakened.

## Remaining limitations

The five-loop browser run used Chromium automation rather than physical mobile hardware. The corrected promo is intentionally silent and muted because catalogue cards autoplay without user interaction. Customer-facing 13/30/60 FPS exports remain on their existing exporter settings and were not changed in this phase.

No commit, push or deployment was performed.
