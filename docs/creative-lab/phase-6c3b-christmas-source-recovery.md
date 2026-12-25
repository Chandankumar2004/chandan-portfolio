# Phase 6C.3B — Christmas Source Recovery and Reproducible Build

Status: source recovered and built locally. No remote repository was modified, and the integrated portfolio preview, customer ZIPs, environment variables and production deployment were not changed.

## Source identity

- Repository: `https://github.com/Chandankumar2004/Christmas`
- Permanent local source: `D:\creative-lab-sources\christmas-magic-3d`
- Pinned commit: `ce861a31950d598c281d8302fee75a84426ebf4a`
- `gh auth status`: authenticated as `Chandankumar2004` (active account); no credentials were printed.
- The previous temporary clone was found at `C:\Users\chand\AppData\Local\Temp\christmas-audit-5f0947fe-94ca-45ec-99ff-603ef9dcc214` and copied to the permanent location.
- Recovered `package-lock.json` SHA-256: `F4815BF426704648FA43ADFD07E24B69317338061AECE31C210FFADA1F62A1FE` (matches the owner-provided value).

The source clone has the previously approved Phase 6B.5 working changes: lazy loading/disposal of celebration effects in `src/components/three/CelebrationEffects3D.tsx` and `base: './'` in `vite.config.ts`. Their working-tree diff matches `docs/creative-lab/christmas-phase-6b5-source-patch.diff`. The lockfile is untracked in the upstream repository but matches the required checksum exactly; it was not committed or pushed.

## Reproducible build

Executed in the separate source directory:

```text
npm ci --legacy-peer-deps
npm run build
```

Result: install completed with **0 vulnerabilities** and Vite build completed successfully. The generated standalone assets were copied only to the separate staging directory:

`D:\creative-lab-sources\christmas-magic-3d-staging`

The existing portfolio bridge was copied into staging and injected into staging `index.html`; the integrated preview was not overwritten. The generated asset hashes match the currently integrated preview for all six assets (`ChristmasCanvas`, `fireworksAndConfetti`, both index chunks, CSS and `VideoExportModal`).

## Source file map

| Responsibility | Source file |
|---|---|
| Export modal, format/quality/FPS controls, cancellation, retry and download | `src/components/ui/VideoExportModal.tsx` |
| Capability detection and export orchestration | `src/utils/videoExport.ts` (`exportGreetingCardVideo`) |
| Canvas stream and recorder | `src/utils/videoExport.ts` (`captureStream`, `MediaRecorder`) |
| Animation timing and frame progress | `src/utils/videoExport.ts` (`requestAnimationFrame`, `stepFrame`) |
| Audio mixing and MediaStream destination | `src/audio/christmasAudio.ts` (`createExportAudioStream`) |
| Theme celebration effects | `src/components/three/CelebrationEffects3D.tsx`, `src/components/three/fireworksAndConfetti.ts` |
| Export route entry/lazy loading | `src/App.tsx` and `src/components/ui/VideoExportModal.tsx` |
| Portfolio iframe authorization bridge | `public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js` (portfolio source) |

The upstream Christmas source does not contain the portfolio entitlement bridge; the existing portfolio build script injects that bridge after the standalone build. This keeps payment proofs and access tokens outside the iframe.

## Deterministic encoder proposal (not implemented in this phase)

The current source confirms the Phase 6C.3A diagnosis: it uses `canvas.captureStream(fps)` plus `MediaRecorder`, so browser scheduling can drop frames. A safe future correction should:

1. Keep the current MediaRecorder path as an explicitly best-effort fallback.
2. Add a source-level WebCodecs path where `VideoEncoder` and a compatible H.264/VP9 codec are available.
3. Render exactly `duration × fps` frames into the compositor canvas, create `VideoFrame` objects with explicit microsecond timestamps and durations, and await encoder backpressure.
4. Mux encoded video chunks with the existing Web Audio output using a maintained browser-compatible muxer; preserve audio timestamps and close/flush resources on cancel.
5. Disable the deterministic option when the browser lacks the required codec/muxer, rather than labelling MediaRecorder output as guaranteed 30/60 FPS.
6. Verify 390 frames for 13 seconds at 30 FPS, 780 frames at 60 FPS, duration, timestamps, resolution, codec, audio sync and playback with ffprobe.

This proposal requires source-level implementation and browser compatibility testing; no minified bundle patch was made.

## Verification and blockers

- Pinned commit and lockfile checksum: **verified**.
- Phase 6B.5 patch presence: **verified** by source diff.
- Pinned dependency install and standalone build: **passed**.
- Staging build contains the existing gift bridge: **verified**.
- Public staging scan found no obvious credential/secret markers.
- Integrated preview assets were compared read-only and matched the recovered build.

Remaining blocker: the deterministic video encoder requested in Phase 6C.3A is not implemented here, as this phase is source recovery only. The source is now available at the permanent path for that next phase. Christmas remains `purchaseDisabled: true`; no payment order or activation was performed.
