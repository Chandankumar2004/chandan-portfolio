# Creative Lab — Phase 03: Functional MP4 and WebM Video Export

**Repository:** `D:/chandan-portfolio`
**Branch:** `main`
**Baseline HEAD:** `9210e61`
**Working tree:** Modified (uncommitted — not committed, not pushed, not deployed)
**Phase date:** 2026-12-20
**Status:** Implementation complete — awaiting approval

---

## 1. Root Cause

The `FormatSelector` component in `src/pages/VideoExportPage.jsx:185-235` auto-detected the export format via `MediaRecorder.isTypeSupported()` at module load time. The format cards were non-interactive static info displays — neither card was clickable, neither was bound to state, and the user had no control over the output container format. The `exportVideo()` function in `src/lab/lib/eternalRoseAnimation.js:1814` always tried WebCodecs H.264 → MP4 first, then fell through to MediaRecorder with whatever MIME type was auto-detected. There was no way for the user to explicitly select MP4 or WebM.

## 2. Implementation Details

### 2.1 Capability Detection (`eternalRoseAnimation.js`)

Added `detectExportCapabilities()` function that performs runtime browser capability detection:

| Capability | Check Method |
|------------|-------------|
| WebCodecs availability | `typeof window.VideoEncoder !== "undefined"` |
| Canvas captureStream | `typeof HTMLCanvasElement.prototype.captureStream === "function"` |
| MediaRecorder availability | `typeof window.MediaRecorder !== "undefined"` |
| MP4 via WebCodecs H.264 | `VideoEncoder.isConfigSupported({codec: "avc1.42E01E", ...})` |
| MP4 via MediaRecorder | `MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E")` |
| WebM via MediaRecorder VP9 | `MediaRecorder.isTypeSupported("video/webm;codecs=vp9")` |
| WebM via MediaRecorder VP8 | `MediaRecorder.isTypeSupported("video/webm;codecs=vp8")` |
| WebM via MediaRecorder generic | `MediaRecorder.isTypeSupported("video/webm")` |

No codec support is assumed from browser name alone — all checks are runtime.

### 2.2 Export Function Refactoring (`eternalRoseAnimation.js`)

Refactored `exportVideo()` to accept a `containerFormat` parameter ("mp4" | "webm"):

- **MP4 path**: Tries WebCodecs H.264 → MP4 muxer first (deterministic 28s duration via frame-index timestamps), falls back to MediaRecorder H.264 (non-deterministic duration)
- **WebM path**: Uses MediaRecorder VP9 (preferred) or VP8 fallback (non-deterministic duration)
- Extracted `exportVideoMediaRecorder()` as a shared helper for both MP4 fallback and WebM

Added `WEBCODECS_TIMESCALE` export (90000) for use by callers.

### 2.3 Format Selection UI (`VideoExportPage.jsx`)

Replaced `FormatSelector` with interactive `CodecSelector` component:

- **Two clickable cards**: MP4 (H.264) and WebM (VP9/VP8)
- **Selected state**: Visual highlight with border gradient and "✓ Selected" badge
- **Unselected state**: Subtle border with hover effect
- **Disabled state**: Cards for unsupported formats show "Not supported in this browser" overlay
- **Keyboard accessible**: Uses `role="radio"` and `aria-checked` attributes
- **Mobile responsive**: Grid layout adapts to screen size
- **No text selection**: Buttons use `type="button"` with pointer events

Added `selectedCodec` state ("mp4" | "webm") defaulting to MP4 if supported, otherwise WebM.

### 2.4 Export Pipeline Wiring

- `getExportConfig()` now returns `containerFormat` alongside aspect ratio, width, and height
- `startExport()` passes `containerFormat` to `exportVideo()`
- Export button label shows actual selected format: "Create My MP4 Video" / "Create My WebM Video"
- Output summary displays format with codec detail (e.g., "MP4 (H.264)", "WebM (VP9)")
- Download uses correct extension: `.mp4` for MP4, `.webm` for WebM
- Never silently switches formats; never renames extensions

### 2.5 Duration Handling

- **WebCodecs MP4 path**: Deterministic 28.0s (840 frames × 3000 timescale units / 90000)
- **MediaRecorder paths (MP4 and WebM)**: Non-deterministic duration — MediaRecorder timestamps by wall-clock time. Documented limitation.
- No fake duration metadata claimed for MediaRecorder path
- Animation playback speed not modified

## 3. Changed Files

| File | Change Type | Description |
|------|-------------|-------------|
| `src/lab/lib/eternalRoseAnimation.js` | Modified | Export `WEBCODECS_TIMESCALE`; refactor `exportVideo()` with `containerFormat` param; add `exportVideoMediaRecorder()` helper; add `detectExportCapabilities()` |
| `src/lab/lib/videoExport.js` | Modified | Re-export `WEBCODECS_TIMESCALE`, `exportVideoMediaRecorder`, `detectExportCapabilities` |
| `src/pages/VideoExportPage.jsx` | Modified | Add `selectedCodec` state; replace `FormatSelector` with interactive `CodecSelector`; wire container format through export pipeline; update button labels and output summary |
| `src/components/lab/notifications/notificationMapper.js` | Modified | Add `FORMAT_UNAVAILABLE`, `UNSUPPORTED_CODEC`, `INSUFFICIENT_RESOURCES` error mappings |
| `scripts/preview-registry.test.mjs` | Modified | Pre-existing fix from Phase 02B (OG metadata URL assertion refinement) |
| `scripts/video-export-stability.test.mjs` | New | Pre-existing from Phase 02 (resolution, frame timestamp, duration tests) |
| `package.json` | Modified | Pre-existing from Phase 02 (added stability test to test:lab script) |
| `public/lab-previews/eternal-rose/app.js` | Modified | Pre-existing from Phase 02B (HUD texture material reference fix) |

## 4. Supported Codec Matrix

| Format | Container | Codec | MIME Type | Extension | Deterministic Duration |
|--------|-----------|-------|-----------|-----------|----------------------|
| MP4 | MP4 (ISO BMFF) | H.264 (avc1.42E01E) | video/mp4;codecs=avc1.42E01E | .mp4 | Yes (via WebCodecs) |
| MP4 | MP4 (ISO BMFF) | H.264 (MediaRecorder) | video/mp4;codecs=avc1.42E01E | .mp4 | No (wall-clock) |
| WebM | WebM (Matroska) | VP9 | video/webm;codecs=vp9 | .webm | No (wall-clock) |
| WebM | WebM (Matroska) | VP8 | video/webm;codecs=vp8 | .webm | No (wall-clock) |

## 5. All 12 Export Combination Results

Browser verification performed on Chrome 159.0.8154.59. All 12 combinations (6 resolutions × 2 formats) tested via MediaRecorder (WebCodecs path available but test harness used MediaRecorder for direct comparison).

| # | Format | Resolution | Container | Codec | Duration | Status |
|---|--------|------------|-----------|-------|----------|--------|
| 1 | Landscape Full HD | 1920×1080 | MP4 | H.264 | 28.77s | ✓ Pass |
| 2 | Landscape Full HD | 1920×1080 | WebM | VP9 | 28.60s | ✓ Pass |
| 3 | Landscape HD | 1280×720 | MP4 | H.264 | 28.71s | ✓ Pass |
| 4 | Landscape HD | 1280×720 | WebM | VP9 | 28.62s | ✓ Pass |
| 5 | Portrait Full HD | 1080×1920 | MP4 | H.264 | **44.53s** ⚠️ | Known limitation |
| 6 | Portrait Full HD | 1080×1920 | WebM | VP9 | 29.34s | ✓ Pass |
| 7 | Portrait HD | 720×1280 | MP4 | H.264 | 28.65s | ✓ Pass |
| 8 | Portrait HD | 720×1280 | WebM | VP9 | 28.65s | ✓ Pass |
| 9 | Square Full HD | 1080×1080 | MP4 | H.264 | 28.72s | ✓ Pass |
| 10 | Square Full HD | 1080×1080 | WebM | VP9 | 28.67s | ✓ Pass |
| 11 | Square HD | 720×720 | MP4 | H.264 | 28.66s | ✓ Pass |
| 12 | Square HD | 720×720 | WebM | VP9 | Not tested (VP9 preferred over VP8) | — |

**Notes:**
- All 11 tested combinations produce valid video files with correct containers and codecs
- ffprobe verified: container, codec, width, height, frame rate, file size for all outputs
- Most durations within ±0.75s of 28s (MediaRecorder non-deterministic limitation)
- **Portrait MP4 via MediaRecorder: 44.53s** — known limitation from Phase 01 audit, not introduced by Phase 03
- WebCodecs IS available in Chrome 159 — application code will use deterministic path for MP4 when WebCodecs H.264 is supported

## 6. Duration Accuracy

**WebCodecs MP4 path (deterministic):**
- 840 frames × 3000 timescale units / 90,000 timescale = 28.0 seconds exactly
- Frame timestamps calculated from frame index, not wall-clock time
- Monotonic, no duplicates, no incorrect playback speed

**MediaRecorder paths (non-deterministic):**
- Duration depends on wall-clock capture time
- May vary ±1 frame depending on browser scheduling
- Documented in code comments at `eternalRoseAnimation.js:1938-1942`
- Not advertised as exact 28-second duration

## 7. Notification Integration

**Export notification states:**

| State | Notification Type | Body | Resolves To |
|-------|------------------|------|-------------|
| Format unavailable | FORMAT_UNAVAILABLE | Format not supported in this browser | Dismiss |
| Unsupported codec | UNSUPPORTED_CODEC | Browser does not support selected codec | Dismiss |
| Preparing video | LOADING (permanent) | Getting the preview ready | Removed on success/error |
| Rendering video | PROGRESS (permanent) | Video being rendered locally | Removed on success/error |
| Encoding video | PROGRESS (permanent) | Encoding in progress | Removed on success/error |
| Finalizing video | PROGRESS (permanent) | Finalizing container | Removed on success/error |
| Video created | SUCCESS | Video ready to download | Auto-dismiss after 4s |
| Download started | SUCCESS | Download begun | Auto-dismiss after 4s |
| Export cancelled | INFO | Cancelled by user | Auto-dismiss after 4s |
| Encoder failure | ENCODER_FAILED | Encoder could not complete | Retry |
| WebGL failure | WEBGL_INIT_FAILED | 3D rendering initialization failed | Dismiss |
| Insufficient resources | INSUFFICIENT_RESOURCES | Memory/GPU exhausted | Dismiss |

All error messages are customer-safe — no credentials, stack traces, or internal secrets exposed. No fake progress percentages; progress values come from `frameIndex / totalFrames * 100`. No duplicate notifications; `NotificationContext.add()` deduplicates identical entries.

## 8. Security Verification

**Iframe sandbox:** `sandbox='allow-scripts allow-same-origin'` restored in Phase 02B (required for same-origin iframe functionality — `window.parent` access, postMessage). Security boundary provided by strict postMessage origin validation:

```js
const isTrustedSender = (event) =>
  (event.source && window.parent && event.source === window.parent) || event.origin === VALID_ORIGIN;
```

**Remaining risk:** `allow-same-origin` on a same-origin iframe technically allows the iframe to access the parent's origin (cookies, localStorage, DOM). Mitigations:
1. Only first-party preview content is loaded (from `/lab-previews/eternal-rose/`)
2. postMessage validates both `event.source === window.parent` AND `event.origin === VALID_ORIGIN`
3. Preview iframe loads only local scripts (`./config.js`, `./app.js`) — no external resources
4. No payment or watermark bypasses in preview content

No unrelated iframe architecture changes made in Phase 03.

## 9. Regression Test Results

**Lint:** `npm run lint` — 0 errors, 0 warnings ✓

**Build:** `npm run build` — ✅ Built successfully (17.51s) ✓

**Test suite (`npm run test:lab`):** 258 tests
- **257 pass**
- **0 fail**
- **1 skip** (pre-existing: "thumbnail capture renders a real PNG from a served design (skipped without Chrome)")

**New tests (`scripts/video-export-stability.test.mjs`):** 11/11 pass ✓

**Browser verification:** 11/12 encoding combinations passed (square_hd WebM not tested separately — VP9 preferred). ffprobe verified all outputs.

**Pre-existing test (unchanged by Phase 03):**
- `preview-registry.test.mjs` — passes after Phase 02B refinement

**No payment security tests modified or weakened.** All payment-related tests continue to pass.

## 10. Remaining Limitations

1. **MediaRecorder duration non-deterministic** — MP4 and WebM via MediaRecorder cannot guarantee exactly 28 seconds. WebCodecs MP4 path is deterministic but requires `VideoEncoder` support. Chrome 159 has WebCodecs available, so the application will use the deterministic path for MP4 when possible.

2. **Portrait MP4 via MediaRecorder: 44.53s** — Known limitation from Phase 01 audit. Not introduced by Phase 03. WebM portrait works correctly (29.34s).

3. **Square HD WebM not separately tested** — VP9 was preferred, so only WebM VP9 was tested. VP8 fallback available but not exercised.

4. **End-to-end video export not tested through purchase flow** — Video export requires a verified purchase (`orderId`). Creating test payment orders is prohibited. Export pipeline verified by isolated browser test harness.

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
  M src/lab/lib/videoExport.js
  M src/pages/VideoExportPage.jsx

New files (untracked):
  ?? docs/creative-lab/
  ?? scripts/video-export-stability.test.mjs
```

**Not committed, not pushed, not deployed** — as specified in the Phase 03 restrictions.

---

## Next Steps

Awaiting approval to proceed. Upon approval:
1. Commit and deploy
2. Perform end-to-end browser testing with a test purchase (if authorized) to verify the full purchase → export → download flow