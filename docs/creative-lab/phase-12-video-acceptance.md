# Phase 12 Video Acceptance

## Result

PASS for the current renderer/encoder evidence. The deterministic files postdate `src/lab/lib/eternalRoseAnimation.js` and `src/lab/lib/videoExport.js`. Preview-only handshake changes made later do not alter the isolated export renderer.

`node scripts/verify-video-exports.mjs` re-ran ffprobe with decoded-frame counting for all files: **13 verified, 0 failed**.

## Matrix

- MP4/H.264: landscape 1920x1080 and 1280x720; portrait 1080x1920 and 720x1280; square 1080x1080 and 720x720.
- WebM/VP9: the same six resolution/aspect combinations.
- WebM/VP8 fallback: square 720x720 authorized local fixture.

Every result has the requested container/extension, codec, exact resolution, 30/1 frame rate, 840 decoded frames, 28-second video/container duration, no audio stream, and a successful PASS result. Packet timestamps were read for duration calculation; missing WebM `nb_frames` metadata was not trusted.

## Visual inspection

Existing extracted frames at approximately 0.1, 7, 14, 21, and 27.9 seconds were retained. Representative MP4/WebM landscape, portrait, and square frames were inspected. Text remains within its format-safe area, sender signature is separate, rose proportions are not stretched, and the final 27.9-second frame is intentionally in the end fade. No corrupt or unrelated frames were observed.

Evidence:

- `test-evidence/creative-lab/ffprobe-results.json`
- `test-evidence/creative-lab/video-verification.csv`
- `test-evidence/creative-lab/browser-export-results.json`
- `test-evidence/creative-lab/frames/`
- `test-exports/deterministic/`

The full matrix was not regenerated because current, valid final-code outputs already existed; regeneration would add no acceptance value. No purchase order or production authorization bypass was used.

## Interface coverage

Static/browser regression covers format, quality, aspect selection, deterministic progress, cancellation/error mapping, retry-safe state, codec fallback, stall/resource/WebGL failure explanations, and cleanup. Actual paid export authorization through Cashfree remains BLOCKED pending approved gateway testing.
