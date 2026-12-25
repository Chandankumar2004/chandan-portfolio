# Phase 6B.6 — Memory, Rendering and Resource Optimization

Date: 2026-12-24  
Scope: local verification only. No commit, push, deployment, payment order, ZIP change, dependency upgrade, or environment change was made.

## Source preservation and reproducible Christmas build
A
The Phase 6B.5 standalone source was preserved outside the Windows temporary
directory through:

- `docs/creative-lab/christmas-phase-6b5-source-patch.diff`
- `scripts/build-christmas-preview.ps1`

The pinned upstream source is commit
`ce861a31950d598c281d8302fee75a84426ebf4a`. The source `package-lock.json`
SHA-256 is
`F4815BF426704648FA43ADFD07E24B69317338061AECE31C210FFADA1F62A1FE`.

The reproducible workflow is:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-christmas-preview.ps1 `
  -SourceRoot <pinned-christmas-source>
```

The script installs from the pinned lockfile, runs the standalone build, clears
the destination `assets` directory, and copies only the generated `dist`
HTML/JavaScript/CSS. It does not copy `node_modules`, environment files,
credentials, or temporary files. The rebuilt destination contains only the
current generated assets (`ChristmasCanvas-8AV8VR09.js`,
`fireworksAndConfetti-BAtkueVO.js`, `index-D7MXyM_5.js`,
`index-gN4OxlzY.css`, `smallTreeGeometry-DzGu4ry9.js`, and
`VideoExportModal-COqwER7Q.js`); the old generated asset set is removed before
copying. The focused Christmas integration test passed and all referenced
entry assets exist.

## Audit findings

- Earth uses a React Three Fiber canvas and the optimized local model path
  `/planet-optimized/scene.gltf`. Its existing scene clone cleanup remains in
  place; no model, texture, lighting, camera, or export settings were changed
  in this phase.
- Stars previously rendered continuously. Earth used a demand loop but did not
  explicitly stop when its container was off-screen or the document was hidden.
- Eternal Rose catalogue videos already use viewport-aware playback and
  `preload="none"`; no duplicate loop or new video loading was found.
- Christmas already pauses its canvas for hidden/paused state and disposes its
  celebration rig during stage/theme changes. The Phase 6B.5 deferred fireworks
  import remains intact.
- Direct standalone Christmas browser execution produced one canvas, no page
  errors, and local-only script loading. The portfolio route wrapper did not
  expose a canvas in this smoke run because the preview is isolated in its
  iframe; that is expected route-wrapper behavior.

## Implemented resource controls

### `src/components/canvas/Stars.jsx`

Added an `IntersectionObserver` and `visibilitychange` listener. The canvas now
uses `frameloop="never"` while off-screen or when the tab is hidden, and returns
to `frameloop="always"` when visible. Both listeners are disconnected on
unmount.

### `src/components/canvas/Earth.jsx`

Added the same visibility/viewport lifecycle handling around the Earth canvas.
The existing WebGL fallback, model appearance, camera, rotation, and DPR range
are preserved. The observer and document listener are removed on unmount.

These changes pause work without changing customer video export quality or
interactive preview quality settings.

## Measurements and browser evidence

The following measurements were collected locally with Chromium using the
production build. Heap values are JavaScript heap values only; browser tooling
did not expose physical GPU memory, so no GPU-memory figure is claimed.

### Twenty-cycle navigation audit

Routes cycled: `/`, `/lab`, `/lab/eternal-rose`, and
`/lab/preview/christmas-magic-3d`.

| Sample | JS heap after GC | WebGL canvas count | frame samples | page errors |
| --- | ---: | ---: | ---: | ---: |
| cycle 1 | 21.7 MB | 0 | 4 | 0 |
| cycle 6 | 21.7 MB | 0 | 7 | 0 |
| cycle 11 | 21.7 MB | 0 | 7 | 0 |
| cycle 16 | 21.7 MB | 0 | 6 | 0 |

The route-level run showed no monotonic JavaScript heap growth and no page
errors. A direct standalone Christmas run likewise stabilized at about 10 MB
reported JS heap with one canvas and zero page errors. A CDP run without forced
GC fluctuated as expected (4.6 MB, 17.6 MB, 31.6 MB, then 21.8 MB), so it is
not interpreted as a leak measurement.

Direct browser smoke checks after the changes:

- Portfolio production build at 390×844: loaded with zero page errors.
- Standalone Christmas preview at 390×844: one canvas, zero page errors, and
  the generated `index-D7MXyM_5.js` entry loaded successfully.
- The existing Phase 6B.5 theme, personalization, and deferred-fireworks
  checks remain green; all eight theme controls were exercised without page
  errors.

Physical GPU memory, exact active WebGL-context count across browser processes,
and real-device FPS were not available in this environment. They are explicitly
left as limitations rather than estimated.

## Verification

- Full Creative Lab regression (documented non-isolated Windows fallback): **277 passed, 0 failed, 1 skipped** (278 tests).
- Notification rendering: **15 passed, 0 failed**.
- `npm run lint`: passed.
- `npm run build`: passed; existing non-fatal warnings remain for the large
  Three.js chunk and `three-stdlib`'s direct `eval`.
- `git diff --check`: passed (only normal LF/CRLF normalization warnings were
  reported by Git).
- Christmas integration test: passed during the Phase 6B.5 rebuild and asset
  verification.

## Remaining limitations

1. GPU memory and physical-device frame pacing require a browser/device lab;
   they were not available locally.
2. The existing iframe sandbox can produce browser storage restrictions in the
   portfolio wrapper; direct standalone preview execution is clean.
3. The repository already contains unrelated working-tree changes and test
   artifacts from earlier phases. This phase did not stage, clean, commit, or
   push them.

## Phase 6B.6 status

Local implementation and verification are complete. The changes are intentionally
uncommitted and undeployed, awaiting explicit approval for any later release
step.
