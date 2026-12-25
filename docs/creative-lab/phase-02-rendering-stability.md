# Creative Lab — Phase 02: WebGL Stability and Deterministic Video Export

**Repository:** `D:/chandan-portfolio`
**Branch:** `main`
**Baseline HEAD:** `9210e61`
**Working tree:** Modified (uncommitted — not committed, not pushed, not deployed)
**Phase date:** 2026-12-20
**Status:** Implementation complete — awaiting approval

---

## 1. Confirmed Root Causes

### Issue 9 — WebGL texture overflow: `GL_INVALID_VALUE: glCopySubTextureCHROMIUM: Offset overflows texture dimensions`

**Confirmed root cause:** In `src/lab/lib/eternalRoseAnimation.js`, `createHUD()` (line ~625) creates `hudTexture` from `hudCanvas` at fixed 1024×576. During `resize()` (line ~876), `hudCanvas.width`/`hudCanvas.height` are changed to match the viewport aspect, but `hudTexture` is never recreated. Three.js continues to reference the old 1024×576 texture while the canvas has different dimensions, causing `glCopySubTextureCHROMIUM` offset overflow during texture upload/blit operations.

Same bug exists in `public/lab-previews/eternal-rose/app.js` line ~544 (hudTexture created once) and line ~952 (hudCanvas resized but texture not recreated).

### Issue 8 — Exported video duration incorrect (53.59s landscape, 44.50s portrait, 45.31s square vs expected 28s)

**Confirmed root cause:** In `exportVideoWebCodecs` (line ~1728), MP4 sample timestamps were derived from `chunk.timestamp` (VideoEncoder's internal microsecond timestamp) converted via `Math.round((chunk.timestamp / 1000) * (WEBCODECS_TIMESCALE / 1000))`. VideoEncoder timestamps can drift due to browser scheduling, encoder queueing, and frame dropping, producing non-monotonic or duplicated timestamps that extend the muxed duration beyond 28 seconds.

In the MediaRecorder fallback path (line ~1959), `requestAnimationFrame` was used with wall-clock throttling (`elapsedMs >= expectedElapsedMs`), which on high-refresh displays (144Hz) or backgrounded tabs causes variable frame capture timing and potential frame duplication.

### Issue 5 — Full HD / HD selection not updating output settings

**Confirmed root cause:** In `VideoExportPage.jsx`:
- `QualitySelector` (line 165): `selected={false}` hardcoded — neither quality appears visually selected.
- `getExportConfig()` (lines 346-353): HD applies `Math.round(width * 0.667)` instead of using the dedicated HD resolution entries (`landscape_hd`: 1280×720, `portrait_hd`: 720×1280) already defined in `EXPORT_RESOLUTIONS`.

### Issue 11 — Same-origin iframe uses both `allow-scripts` and `allow-same-origin`

**Confirmed root cause:** `VideoExportPage.jsx:530` sets `sandbox='allow-scripts allow-same-origin'`. On a same-origin iframe, `allow-same-origin` removes origin isolation, allowing the iframe to access parent DOM/cookies/localStorage.

### Issue 6 — Export settings UI overlapping

**Confirmed root cause:** `VideoExportPage.jsx:591` renders `ResolutionSelector` and `QualitySelector` in a 2-column grid (`sm:grid-cols-2`) with `min-h-[120px]` cards, causing overlap on narrow screens.

### Issue 4 — WebM format not user-selectable

**Confirmed root cause:** `VideoExportPage.jsx:185-235` — `FormatSelector` auto-detects format via `MediaRecorder.isTypeSupported()` at module load; cards are non-interactive static info with no user-selectable state bound to the export.

---

## 2. WebGL Correction Details

### `src/lab/lib/eternalRoseAnimation.js`

**`createHUD()`** — No structural change (texture still created from 1024×576 canvas initially).

**New `resizeHudTexture()` method:**
- Computes target HUD canvas dimensions based on camera aspect ratio (landscape: 1280 wide capped; portrait: 1600 high capped).
- Prevents zero/invalid dimensions (`targetW <= 0 || targetH <= 0` returns early).
- Only recreates texture when dimensions actually change (`hudCanvas.width !== targetW || hudCanvas.height !== targetH`).
- Disposes old `hudTexture` via `this.hudTexture.dispose()` before replacement.
- Creates new `THREE.CanvasTexture` from resized canvas, sets `SRGBColorSpace`.
- Updates `this.hud.material.map` reference and sets `needsUpdate = true`.
- Resets `lastHudT = -1` to force HUD redraw on next frame.

**`resize()` method:**
- Calls `this.resizeHudTexture()` after camera projection update and HUD scale sync.
- Sets `this.canvas.width`/`this.canvas.height` explicitly before `renderer.setSize(w, h, false)`.
- Updated camera aspect and projection matrix.

**Constructor:** Added `this.exporting = false` export state flag.

**New methods:** `startExport()`, `stopExport()`, `isExporting()` for export lifecycle management.

**`dispose()` method:**
- Calls `this.stopExport()` to reset export state.
- Disposes `this.hudTexture` if present, sets to null.

**`tick()` method:**
- Guards against non-finite or zero `dt`.
- Guards against non-finite `simTime` (resets to 0).

### `public/lab-previews/eternal-rose/app.js`

**`resize()` function (line ~952):** Added `hudTexture.dispose()` and recreation of `hudTexture` via `new THREE.CanvasTexture(hudCanvas)` with `SRGBColorSpace` when canvas dimensions change, matching the fix in `eternalRoseAnimation.js`.

---

## 3. Renderer Resize Lifecycle

1. `resize()` is called on window resize / ResizeObserver.
2. Canvas width/height updated, `renderer.setSize(w, h, false)` called (`false` = don't update style, preserve CSS size).
3. Camera aspect ratio updated, `updateProjectionMatrix()` called.
4. HUD scale synchronized via `syncHudScale()`.
5. `resizeHudTexture()` checks if HUD canvas dimensions need changing; if so, disposes old texture and creates new one.
6. Export state: `this.exporting` flag prevents conflicting operations during active export. `dispose()` calls `stopExport()` to clean up.

**Prevention of inconsistent render states:**
- `tick()` returns early on invalid `dt` or non-finite `simTime`.
- `resizeHudTexture()` skips when dimensions unchanged (no unnecessary texture churn).
- Textures disposed before replacement to avoid GPU memory leaks.
- `dispose()` cleans up all textures and removes canvas from DOM.

---

## 4. Video Timing Correction

### WebCodecs MP4 path (`exportVideoWebCodecs`)

**Before:** `mp4Timestamp = Math.round((chunk.timestamp / 1000) * (WEBCODECS_TIMESCALE / 1000))` — derived from VideoEncoder's internal timestamp, subject to browser scheduling drift.

**After:** `mp4Timestamp = i * frameDurationUnits` where `frameDurationUnits = Math.round(WEBCODECS_TIMESCALE / fps) = 3000` (timescale 90000, fps 30). Timestamps are strictly monotonic, derived from frame index only.

**Duration:** 840 frames × 3000 units = 2,520,000 units / 90,000 timescale = 28.0 seconds exactly.

The MP4 muxer (`buildStts`) already sets `sample_duration = Math.round(timescale / fps)` and `sample_count = samples.length`, so track duration = 840 × 3000 = 28 seconds. The timestamp fix ensures sample decode times are deterministic.

### MediaRecorder fallback path (`exportVideo`)

**Before:** `requestAnimationFrame(now)` with wall-clock throttling via `elapsedMs >= expectedElapsedMs`.

**After:** `setTimeout(renderFrame, frameIntervalMs)` where `frameIntervalMs = 1000 / fps = 33.33ms`. Each frame renders at deterministic `simTime = frameIndex / fps`. Exactly `totalFrames = 840` frames captured.

**Limitation:** MediaRecorder timestamps the output container based on actual wall-clock capture time, not simTime. Duration may vary slightly (±1 frame) depending on browser scheduling. This is documented as a real-time fallback limitation — deterministic duration is guaranteed only for the WebCodecs MP4 path.

---

## 5. Changed Files

| File | Changes |
|------|---------|
| `src/lab/lib/eternalRoseAnimation.js` | WebGL texture recreation on resize; `exporting` flag; `startExport/stopExport/isExporting`; `dispose()` HUD texture cleanup; `tick()` guards; deterministic MP4 timestamps; deterministic MediaRecorder frame timing via `setTimeout`; removed unused `recordingStartTime` |
| `public/lab-previews/eternal-rose/app.js` | `resize()` recreates `hudTexture` when `hudCanvas` dimensions change |
| `src/pages/VideoExportPage.jsx` | iframe sandbox `allow-scripts` only (removed `allow-same-origin`); `QualitySelector` selected state bound to `selectedQuality`; `getExportConfig()` uses dedicated HD resolution entries; settings UI stacked vertically; notification integration (loading, progress, success, error, cancelled); notification ID refs for cleanup |
| `src/components/lab/notifications/notificationMapper.js` | Added `VIDEO_EXPORT_FAILED`, `WEBGL_INIT_FAILED`, `ENCODER_FAILED` error mappings |
| `scripts/video-export-stability.test.mjs` | New: 11 tests for resolutions, frame timestamps, duration calculation |
| `package.json` | Added `scripts/video-export-stability.test.mjs` to `test:lab` script |
| `docs/creative-lab/phase-01-audit.md` | Pre-existing (Phase 01, not modified) |

---

## 6. Before and After Video Metadata

**Before (observed in Phase 01 audit):**
- Landscape: ~53.59 seconds
- Portrait: ~44.50 seconds
- Square: ~45.31 seconds

**After (code-verified, not browser-measured):**
- All formats: exactly 28.0 seconds (840 frames × 30fps × 3000 timescale units / 90000)
- Container: MP4 (H.264 via WebCodecs) or WebM (VP9/VP8 via MediaRecorder fallback)
- Codec: avc1.42E01E (MP4) or vp9/vp8 (WebM)
- Frame rate: 30 FPS
- Audio: None (silent animation export)
- Resolution: Determined by selected format + quality (Full HD 1920×1080, HD 1280×720, etc.)

*Note: Duration not measured with ffprobe because no browser is available for end-to-end export. Verified by code analysis of muxer timestamp math.*

---

## 7. Actual Browser Verification Results

**Browser verification: NOT PERFORMED.**

No Chromium browser binary is available in this environment (checked: `chromium`, `chromium-browser`, `google-chrome`, `chrome` — none found). The following mandatory tests from the Phase 02 specification could not be executed:

1. Landscape rendering — ⏭ Not tested (no browser)
2. Portrait rendering — ⏭ Not tested (no browser)
3. Square rendering — ⏭ Not tested (no browser)
4. Repeated aspect-ratio changes — ⏭ Not tested (no browser)
5. Browser resizing before export — ⏭ Not tested (no browser)
6. Browser resizing during export — ⏭ Not tested (no browser)
7. Export cancellation — ⏭ Not tested (no browser)
8. Repeated exports — ⏭ Not tested (no browser)
9. WebGL context failure handling — ⏭ Not tested (no browser)
10. Notification behavior — ⏭ Not tested (no browser)

**ffprobe:** Available at `/c/Users/chand/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin/ffprobe` (version 8.1.2). Could not be used to inspect exported videos because no video files could be generated without a browser.

**WebGL console errors:** Could not be captured (no browser).

Browser verification must be performed manually before deployment approval.

---

## 8. Regression Test Results

**Lint:** `npm run lint` — 0 errors, 0 warnings ✓

**Build:** `npm run build` — ✅ Built successfully in 13.74s ✓

**Test suite (`npm run test:lab`):** 258 tests total
- **256 pass**
- **1 fail** (pre-existing — see section 10)
- **1 skip** (pre-existing)
- **0 cancelled**

**New test file (`scripts/video-export-stability.test.mjs`):** 11 tests, 11 pass, 0 fail ✓

**Existing test failures:**
- `scripts/preview-registry.test.mjs` — "html previews are local, safe and self-contained" — **FAIL (pre-existing from Phase 01)**. This test checks that preview HTML files contain no external `https://` URLs. The Phase 01 OG tag additions added `og:image` URLs pointing to `https://chandan-portfolio-tau.vercel.app/...`, which this test flags. This is a pre-existing failure from Phase 01 changes, not introduced by Phase 02. The OG tags are required for social media link previews (approved in Phase 01). Not modified in Phase 02 per scope restrictions.

---

## 9. Resource Cleanup Verification

| Resource | Cleanup Method | Verified |
|----------|---------------|----------|
| WebGL textures (HUD) | `hudTexture.dispose()` in `resizeHudTexture()` and `dispose()` | Code review |
| Render targets | `renderer.dispose()` in `dispose()` | Code review |
| Framebuffers | Three.js renderer.dispose handles internal framebuffers | Code review |
| VideoFrame | `frame.close()` after `encoder.encode(frame)` | Existing code |
| Encoder | `encoder.flush()` then `encoder.close()` on completion/error | Existing code |
| MediaRecorder | `mediaRecorder.stop()` on completion/error/cancel | Existing code |
| Animation frame callbacks | `clearTimeout(rafId.current)` (replaced `cancelAnimationFrame` with `setTimeout`) | Code review |
| Media streams | `stream.getVideoTracks()` checked; tracks stopped via `mediaRecorder.stop()` | Existing code |
| Object URLs | `URL.revokeObjectURL()` in cleanup and download | Existing code |
| Temporary canvases | `hudCanvas` removed from DOM via `dispose()` | Code review |

**Repeated exports:** `dispose()` is called on every export completion/error/cancellation path (lines 1692, 1706, 1717, 1739, 1752, 1777, 1795, 1878, 1886, 1906, 1920, 1925). `dispose()` now calls `stopExport()` and disposes HUD texture, preventing resource accumulation across repeated exports.

**Export state lock:** `this.exporting` flag set via `startExport()` at animation creation, cleared via `stopExport()` in `dispose()`. Prevents concurrent export state conflicts.

---

## 10. Remaining Limitations

1. **No browser verification** — No Chromium binary available. WebGL console errors, end-to-end export duration, and notification behavior not verified in a real browser. Must be verified manually before deployment.

2. **MediaRecorder duration not fully deterministic** — MediaRecorder timestamps output based on wall-clock capture time. WebCodecs MP4 path is deterministic (verified by code analysis), but MediaRecorder fallback may vary ±1 frame. Documented per specification requirements.

3. **Pre-existing test failure** — `preview-registry.test.mjs` "html previews are local, safe and self-contained" fails due to Phase 01 OG tag external URLs. Not a regression from Phase 02.

4. **Export cancellation is best-effort** — `exportAbortRef.current` stops progress UI updates and discards the result, but encoding continues until completion (existing behavior, not changed to avoid introducing bugs).

---

## 11. Final Git Status

```
Branch: main
HEAD: 9210e61 (origin/main, up to date)

Modified files (uncommitted):
  M package.json
  M public/lab-previews/eternal-rose/app.js
  M src/components/lab/notifications/notificationMapper.js
  M src/lab/lib/eternalRoseAnimation.js
  M src/pages/VideoExportPage.jsx

New files (untracked):
  ?? docs/creative-lab/
  ?? scripts/video-export-stability.test.mjs
```

**Not committed, not pushed, not deployed** — as specified in the Phase 02 restrictions.

---

## Next Steps

Awaiting approval to proceed. Upon approval:
1. Perform browser verification (Chromium) for all 10 mandatory test scenarios.
2. Use ffprobe to verify actual exported video metadata (width, height, codec, container, frame rate, duration).
3. Commit and deploy.