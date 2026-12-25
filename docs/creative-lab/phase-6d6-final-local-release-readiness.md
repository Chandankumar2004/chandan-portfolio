# Phase 6D.6 — Final Local Release Readiness

Date: 2026-12-25  
Scope: local verification and release preparation only. No Vercel changes, hosted payment orders, GitHub upload, commit or push were performed.

## Status summary

| Area | Status | Evidence |
| --- | --- | --- |
| Deterministic MP4 export | PASS | Real headed-browser files: 720p/30 = 390 frames; 1080p/60 = 780 frames. |
| Deterministic WebM export | PASS | Real 720p/30 WebM: VP9/Opus, 390 frames with `ffprobe -count_frames`. |
| Audio/video timing | PASS (local files) | All verified tracks start at 0; MP4 video is 13.000 s and AAC is 13.013 s; WebM container is 13.020 s. |
| Remaining UI export combinations | NOT TESTED | The standalone headed harness could not reliably open the export control after the direct-preview flow. No unsupported result is claimed. |
| Cancellation and cleanup | BLOCKED | Cancel control responded without a page error, but final post-cancel cleanup and repeated-export memory state were not conclusively observed. |
| Photo/music full interaction matrix | NOT TESTED | Selection and controls were previously observed; replacement/removal and playback/mute/removal need a complete headed pass. |
| Eight-theme responsive matrix | NOT TESTED | Controls were selectable and screenshots exist, but every theme at every required viewport was not completed in this phase. |
| Mock entitlement/security tests | PASS | Focused Christmas entitlement, gift, video authorization and quality suites all passed. |
| Hosted purchase/recovery | BLOCKED | Explicitly prohibited in this phase; no hosted or real orders were created. |
| Production activation | PASS | Catalogue remains `purchaseDisabled: true`; no environment or mapping changes were applied. |

## Media evidence

Fresh `ffprobe -count_frames` results for real headed-browser downloads:

- `test-exports/christmas-mp4-13s-720p-30fps.mp4`: H.264, 720×1280, 30/1 FPS, 390 frames, video 13.000 s, AAC 13.013 s, both starting at 0.
- `test-exports/christmas-webm-13s-720p-30fps.webm`: VP9, 720×1280, 30/1 FPS, 390 frames, 13.020 s container, Opus audio, both starting at 0. The container has no separate audio duration in this ffprobe output, so exact audio-length equality is not claimed.
- `test-exports/christmas-mp4-13s-1080p-60fps.mp4`: H.264, 1080×1920, 60/1 FPS, 780 frames, video 13.000 s, AAC 13.013 s, both starting at 0.

These results satisfy the deterministic 13-second frame-count requirement for the combinations actually generated. Existing older `test-exports` files from earlier phases are not used as acceptance evidence because several were produced by the prior best-effort path and have non-deterministic timing.

## Purchase and recovery checks

The following fresh focused suites passed:

- Christmas entitlement: **3/3**
- Christmas gift sharing: **3/3**
- Christmas video/export authorization: **5/5**
- Christmas video quality: **3/3**
- Full Creative Lab regression: **277 passed, 0 failed, 1 documented skip** (278 total)
- Notification rendering: **15/15**

The tests cover product/version/option binding, disabled checkout, proof isolation, origin/session-scoped export authorization, invalid URL/localStorage unlock attempts, and the deterministic encoder path. They do not replace a real browser purchase/recovery flow; that remains blocked by the no-payment restriction.

## Version consistency and archive preservation

The canonical catalogue remains Christmas `version: 1.0.0` with `purchaseDisabled: true`. No v1.0.1 mapping was applied. The proposed additive mapping remains local-only:

```json
"christmas-magic-3d@1.0.1": {
  "productId": "christmas-magic-3d",
  "version": "1.0.1",
  "zipPath": "3d-creations/christmas-magic-3d-v1.0.1.zip",
  "fileName": "christmas-magic-3d-v1.0.1.zip",
  "checksumAlgorithm": "sha256",
  "checksum": "0b136789ef57f2729bb21f02f12fc848daa948850fa1d5b2b28471930f5508ea",
  "size": 458997
}
```

The approved v1.0.1 archive is 458,997 bytes with SHA-256 `0B136789EF57F2729BB21F02F12FC848DAA948850FA1D5B2B28471930F5508EA`. Its corrected `storage.ts` matches the permanent editable source by SHA-256. Existing Christmas v1.0.0 (425,705 bytes, SHA-256 `84E765BB2276FEE19AEEB274617B80D4ED8A06FC7520F2F86B39AB51D51E96B4`) and Eternal Rose archives remain unchanged.

## Fresh verification

- `npm run lint`: PASS
- `npm run build`: PASS
- `npm audit --omit=dev`: PASS, 0 vulnerabilities
- Focused Christmas suites: PASS (14/14)
- `git diff --check`: PASS, with existing LF/CRLF conversion warnings only

## Selective release manifest proposal

For a future approved release, include only the reviewed Creative Lab source, regenerated Christmas preview, required tests, the v1.0.1 documentation/archive manifest and this readiness documentation. Exclude `.env*`, credentials, `node_modules`, `dist`, screenshots, HAR files, test exports/evidence, temporary harnesses, customer archives not explicitly approved, and Vite caches. No staging was performed.

## Consolidated manual deployment checklist

1. Owner confirms the exact Production/Preview environment scopes and keeps production payments disabled.
2. Review and approve the v1.0.1 private storage mapping and upload separately; do not overwrite v1.0.0.
3. Complete the headed eight-theme/photo/music/cancellation/retry matrix.
4. Complete authorized hosted gift, video, recovery and source-download acceptance without creating additional orders.
5. Re-run the full regression, notification, lint, build, audit and secret scan on the final staged manifest.
6. Deploy only after the hosted safety gates pass, retaining the previous deployment for rollback.

No external configuration or deployment was performed in Phase 6D.6.
