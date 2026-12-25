# Phase 6C.3D - Deterministic Encoder Integration and Final Acceptance

Status: **local integration complete; no commit, push or deployment**.

## Source preservation and build

- Recovered source: `D:\creative-lab-sources\christmas-magic-3d`.
- Pinned dependency: `mediabunny@1.66.8` (MPL-2.0).
- Original lockfile: `package-lock.original.json`.
- Original lockfile SHA-256: `F4815BF426704648FA43ADFD07E24B69317338061AECE31C210FFADA1F62A1FE`.
- Updated lockfile SHA-256: `7215796D3E4D9AABB9D8ED29E99C21015B48226106675693BFB1FDA95529B1B0`.
- `npm ci --legacy-peer-deps`, standalone build, and `npm audit --audit-level=high` completed successfully with 0 vulnerabilities.
- `scripts/build-christmas-preview.ps1` now uses the pinned lockfile, builds into a temporary staging directory, then replaces only generated preview assets while preserving the gift bridge.
- No customer ZIP, environment variable, payment setting, or original Christmas remote repository was changed.

## Portfolio integration

The recovered source was rebuilt and copied through the updated script into `public/lab-previews/christmas-magic-3d/`. No generated bundle was manually edited. The existing `christmas-gift-bridge.js`, iframe route, sandbox, CSP, scoped authorization messages, and preview-only `purchaseDisabled` catalogue entry remain present.

## Fresh integrated browser and ffprobe acceptance

Exports were generated from the integrated portfolio preview assets using Chromium/SwiftShader. All runs completed without page errors.

| Fixture | Video metadata | Audio metadata | Result |
|---|---|---|---|
| MP4 30 FPS, 720p | H.264 720×1280, 390 frames, 30/1, 13.000 s | AAC 13.013 s, start 0 | PASS |
| MP4 60 FPS, 720p | H.264 720×1280, 780 frames, 60/1, 13.000 s | AAC 13.013 s, start 0 | PASS |
| WebM 30 FPS, 720p | VP9 720×1280, 390 frames, 30/1 | Opus, 13.020 s container duration | PASS |
| WebM 60 FPS, 720p | VP9 720×1280, 780 frames, 60/1 | Opus, 13.020 s container duration | PASS |
| WebM 30 FPS, 1080p | VP9 1080×1920, 390 frames, 30/1 | Opus, 13.020 s container duration | PASS |

The requested 13-second frame counts are exact. Audio starts at zero and remains within normal AAC/Opus container padding tolerance. Temporary downloaded files were removed after ffprobe inspection.

## Lazy loading and resource isolation

The integrated preview's initial request set contained only its entry HTML, entry JavaScript, CSS, gift bridge, and the existing AdSense request. The Mediabunny-containing lazy chunk was not requested before opening video export. Portfolio homepage, Creative Lab catalogue, and Eternal Rose routes did not request Christmas preview assets during the local Chromium isolation check.

Measured generated preview assets:

- `VideoExportModal`: 69,990 bytes (23.58 KB gzip).
- Mediabunny/runtime lazy chunk (`src-*`): 274,022 bytes (70.35 KB gzip).
- Initial entry JavaScript: 464,768 bytes.
- `ChristmasCanvas`: 295,826 bytes.
- `smallTreeGeometry`: 753,487 bytes.

The Mediabunny chunk is therefore export-only rather than part of the initial entry request.

## Security and entitlement checks

- Embedded export authorization remains origin-, source- and session-scoped.
- The iframe receives compact customization/authorization messages only; payment proofs, recovery codes, private tokens and credentials remain outside the iframe.
- Missing or mismatched embedded authorization is rejected before export.
- Standalone top-level preview behavior remains separate from paid entitlement flow.
- Christmas purchase options remain disabled (`purchaseDisabled: true`); no payment order was created.
- Existing Christmas entitlement, gift, recovery, source-download and export authorization tests passed.

## Regression verification

- `npm run lint`: passed.
- `npm run build`: passed.
- `npm run test:lab`: **277 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- Christmas video quality: 3 passed.
- Christmas integration: 3 passed.
- Christmas video export: 5 passed.
- Christmas entitlement: 3 passed.
- Christmas gift sharing: 3 passed.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: passed.

The only non-failing skip is the existing documented regression skip. Browser runs emitted only known non-fatal Three.js/SwiftShader and ScriptProcessorNode deprecation warnings; no JavaScript or WebGL exception was observed.

## Remaining limitations

- Full visual screenshots for all eight themes and a real paid hosted entitlement were not performed in this local-only phase. They require the approved browser fixture/hosted acceptance workflow.
- The audio collector still uses deprecated `ScriptProcessorNode`; output synchronization is correct, but an AudioWorklet migration would remove that browser warning.
- 1080p MP4 and 60 FPS 1080p were not required by the local acceptance matrix and remain unverified.
- Client-side iframe authorization is an integration boundary, not DRM; server-side entitlement verification remains authoritative.
