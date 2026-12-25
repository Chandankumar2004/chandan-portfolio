# Phase 6C.3C - Christmas Deterministic Video Encoder

Status: **implemented and locally verified; no commit, push or deployment**.

## Scope and dependency

Recovered source: `D:\creative-lab-sources\christmas-magic-3d`.

- `mediabunny@1.66.8` is pinned exactly and licensed MPL-2.0.
- The original lockfile is preserved as `package-lock.original.json`; SHA-256 is `F4815BF426704648FA43ADFD07E24B69317338061AECE31C210FFADA1F62A1FE`.
- `npm audit --audit-level=high` reports 0 vulnerabilities.
- No other dependency, portfolio build, customer ZIP, payment configuration or remote repository was modified.

## Implementation

`src/utils/videoExport.ts` dynamically imports Mediabunny only during export. It renders exactly `round(duration × FPS)` timestamped frames, uses MP4/H.264 or WebM/VP9, and muxes a duration-trimmed AAC/Opus `AudioBuffer` from the existing Web Audio export stream. Cancellation, progress, retry and renderer/audio/object-URL cleanup remain enabled. The existing MediaRecorder path remains as a compatibility fallback.

`src/components/ui/VideoExportModal.tsx` consumes the scoped iframe authorization. Embedded export waits for a matching `CHRISTMAS_GIFT_REQUEST_READY` session and `CHRISTMAS_EXPORT_AUTHORIZED` message from the verified parent origin; missing authorization is rejected before export. Standalone export remains available.

## Real browser and ffprobe results

Fresh Chromium/SwiftShader production-preview exports were inspected with ffprobe:

| Output | Video | Audio | Result |
|---|---|---|---|
| MP4, 13 s, 30 FPS | H.264 720×1280, 390 frames, 30/1, 13.000000 s | AAC, 13.013333 s, start 0 | PASS |
| MP4, 13 s, 60 FPS | H.264 720×1280, 780 frames, 60/1, 13.000000 s | AAC, 13.013333 s, start 0 | PASS |
| WebM, 13 s, 30 FPS | VP9 720×1280, 390 frames, 30/1 | Opus, container 13.020000 s, start 0 | PASS |

The prior MediaRecorder result (approximately 9 FPS/111 frames) was the measured pre-fix failure from real-time `captureStream()` timing and was not reused.

## Verification

- `npm test -- --run`: 3 files, 18 tests passed.
- `npm run eslint`: passed.
- `npm run lint` (`tsc --noEmit`): passed.
- `npm run build`: passed.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- `git diff --check`: passed.
- Browser fixture plus ffprobe: all three acceptance rows passed.

Expected non-fatal SwiftShader warnings were Three.js's deprecated `THREE.Clock`, GPU-stall notices from `ReadPixels`, and Chromium's deprecated `ScriptProcessorNode`. No JavaScript exception, WebGL initialization failure or deterministic fallback occurred in the final runs.

## Remaining limitations

- Audio capture uses `ScriptProcessorNode`; AudioWorklet could remove that deprecation in a later change.
- This phase changes only the recovered Christmas source; the integrated portfolio preview and hosted deployment were not changed.
- 1080p and 60 FPS WebM were not part of the requested acceptance fixture.
