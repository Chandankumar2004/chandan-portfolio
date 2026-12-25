# Phase 6C.3A — Christmas Video Export Quality Correction

Status: investigated and locally verified; strict quality correction remains blocked by the standalone source artifact. No payment order, payment activation, ZIP change, environment change, commit, push or deployment was performed.

## Confirmed root cause

The generated Christmas `VideoExportModal` is a browser-native `MediaRecorder` pipeline, not a deterministic WebCodecs encoder:

1. It creates a compositing canvas and calls `captureStream(C)`.
2. It attaches the canvas video track and optional audio track to a `MediaStream`.
3. It constructs `new MediaRecorder(...)` with the selected MIME type and bitrate.
4. It drives scene updates with `requestAnimationFrame` and computes the displayed FPS from `framesRendered / duration`.

`captureStream()` and `MediaRecorder` do not guarantee that every requested frame is encoded at the requested rate. Under headless Chromium/SwiftShader and a heavy Three.js scene, animation frames are delayed or dropped. The output therefore has a lower effective frame rate even though the UI selection is 30 FPS. The observed `113/12` (~9.42 FPS) is a real encoder/capture result, not a metadata-only label problem. The exporter also has no `VideoEncoder`/WebCodecs path that could accept explicit per-frame timestamps.

The repository contains only the generated standalone bundle for Christmas; the upstream source repository is not present locally. Rewriting the minified generated asset would not be a reproducible or maintainable correction, so no unsafe bundle patch was made.

## Before/after evidence

No corrected output can honestly be reported because the deterministic source encoder is unavailable. The prior real local MP4 remains the baseline:

| Property | Observed baseline |
|---|---|
| Container | MP4 (`mov,mp4,m4a,3gp,3g2,mj2`) |
| Video codec | H.264 |
| Audio codec | AAC; audio track present |
| Resolution | 720 × 1280 |
| Duration | 13.332438 s |
| Size | 1,178,930 bytes |
| Reported frame rate | `113/12` (~9.42 FPS) |
| Deterministic frame count | Not established; no 30-FPS guarantee |

The requested 30-FPS 13-second target would require 390 explicitly timestamped frames; a 60-FPS target would require 780. Those acceptance values were not claimed for this MediaRecorder output. WebM was not generated in the available browser because a supported, verified Christmas WebM encoder was not available in the test run.

## Security and entitlement checks

The integrated route still requires server verification of `download_video`, product/version/option binding and `downloadEligible`. Christmas remains `purchaseDisabled: true`. The iframe receives only a bounded session/origin-scoped authorization handshake and personalization; no purchase proof, recovery receipt, access token or credential is sent to it. The existing Eternal Rose entitlement and recovery tests remain unchanged.

The current bridge acknowledges the scoped authorization. Because the standalone generated application does not expose a source-level authorization-consumption hook, full proof that its internal export button consumes that authorization (rather than merely running inside the already gated route) remains a source-integration blocker.

## Tests

- Focused quality/export/entitlement/gift tests: **14 passed, 0 failed** using `node --test --experimental-test-isolation=none`.
- Complete Creative Lab regression previously rerun: **277 passed, 0 failed, 1 documented skip**; notification rendering **15 passed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed.

The quality tests explicitly verify the current architecture (`captureStream`, `MediaRecorder`, requestAnimationFrame, frame-derived display rate) and ensure it does not falsely claim a WebCodecs deterministic path.

## Requested checks not accepted as passed

- 30-FPS MP4 with 390 decoded frames: blocked by the MediaRecorder capture path and missing source encoder.
- 60-FPS MP4 with 780 decoded frames: not established.
- Verified Christmas WebM output: not established in the available browser.
- Eight-theme visual screenshots with Unicode/emoji: canvas text is not exposed to DOM assertions; visual screenshot acceptance remains pending.
- Cancellation/retry/repeated export: existing standalone cleanup remains in place, but a full new quality acceptance matrix requires the upstream source workflow.

## Modified files

- `scripts/christmas-video-quality.test.mjs`
- `package.json`
- this report

No generated Christmas bundle was manually rewritten. No customer archive, remote Christmas repository, payment configuration, CSP, AdSense or consent behavior was changed.

## Next safe correction

Obtain the pinned Christmas source repository/commit and its build lockfile, then implement a source-level WebCodecs path using explicit `VideoFrame` timestamps (with a clearly labelled MediaRecorder fallback). Re-run ffprobe frame-count/timestamp/audio-sync checks on 30-FPS MP4, 60-FPS MP4 where supported, and WebM. Until then, the UI must be treated as browser-native best effort rather than a strict 30-FPS guarantee.
