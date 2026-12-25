# Phase 6C.3 — Christmas Secure Video Export Integration

Status: local verification complete; no commit, push, deployment, payment order, environment change, or archive change was made.

## Entitlement architecture

Christmas Magic 3D is registered as `christmas-magic-3d`, version `1.0.0`. The `download_video` option is INR 10 (`1000` paise). `purchaseDisabled` remains `true`, so the server fails closed and no checkout can be created. The existing `/api/lab/verify` route is the gate for the integrated export page: the page requires `status=verified`, `downloadEligible=true`, and `purchaseOption=download_video`. Gift and source entitlements do not unlock this route, and Eternal Rose proofs remain product-bound.

The isolated Christmas iframe receives only a bounded session-scoped authorization handshake and personalization message. Purchase proofs, recovery receipts, access tokens, payment credentials and private storage details are not sent into the iframe. The iframe validates the parent source/origin (including the opaque sandbox case), message version, session and payload schema before applying the local card state. This is an authorization gate, not DRM; browser-delivered code cannot provide absolute DRM.

## Export implementation and actual evidence

The existing Christmas standalone `VideoExportModal` and rendering engine remain the exporter. The integrated paid route presents the isolated preview only after server verification and sends the scoped authorization handshake; users use the standalone controls for theme, music, personalization, format and export. No second encoder or dependency was introduced.

A real local Chromium export was generated with dummy personalization and no payment order. The downloaded file measured:

| Property | Observed value |
|---|---|
| Container | MP4 (`mov,mp4,m4a,3gp,3g2,mj2`) |
| Video codec | H.264 (`h264`) |
| Audio codec | AAC (`aac`), audio track present |
| Resolution | 720 × 1280 portrait |
| Duration | 13.332438 seconds (the standalone UI targets 13 seconds) |
| File size | 1,178,930 bytes |
| ffprobe frame-rate report | `113/12` (~9.42 fps) |

The last value does not match the UI's 30 FPS label. It is recorded as a real limitation rather than being presented as a passed 30-FPS acceptance. No WebM file was generated in this run, so WebM compatibility remains pending a browser that exposes the required codec in the test environment. The existing export UI disables unsupported formats and does not relabel one container as another.

## Phase 6C.2 verification corrections

- Gift bridge messages now require the parent window source and the derived parent origin, with an explicit opaque-origin-safe path for the sandbox.
- Ready and export-authorization messages carry a bounded session ID; authorization acknowledgements are ignored unless source, origin and session match.
- Personalization is restricted to recipient, sender, message, theme and music track. Photos, proof material and credentials are excluded.
- Existing Eternal Rose gift proof/hash coverage remains unchanged; the existing share-proof and post-payment routing tests continue to pass.
- Direct browser testing confirmed the standalone Christmas preview opens its export modal and exposes the MP4/WebM capability-aware controls. The generated MP4 above is the actual file evidence.

## Regression verification

- `node --test --experimental-test-isolation=none scripts/christmas-video-export.test.mjs`: **5 passed, 0 failed**.
- `node --test --experimental-test-isolation=none scripts/christmas-video-export.test.mjs scripts/christmas-gift-sharing.test.mjs scripts/christmas-entitlement.test.mjs`: **11 passed, 0 failed**.
- `npm run test:lab`: **277 passed, 0 failed, 1 documented skip** (full suite: 278 tests) and notification rendering **15 passed**.
- `npm run lint`: passed.
- `npm run build`: passed. Existing non-fatal warnings remain for the large Three.js chunk and `eval` in `three-stdlib`.
- `git diff --check`: passed (only normal Windows line-ending warnings).

## Browser and security matrix

| Check | Result |
|---|---|
| Server-verified `download_video` gate | Passed in source and regression tests |
| Cross-product / cross-option binding | Passed by entitlement and post-payment suites |
| Invalid, expired, unpaid and refunded proof protections | Passed by existing payment/security suites |
| URL/localStorage-only unlock | Rejected by focused test |
| Iframe source/origin/session validation | Passed by focused bridge tests |
| Unsupported codec handling | Existing standalone capability detection retained |
| Export cancellation/retry cleanup | Existing standalone export implementation retained; no new regression found |
| Eight-theme recipient rendering | Not fully accepted in automated Chromium because the standalone experience renders text into its WebGL canvas (not accessible DOM text); the payload/bridge contract is validated for all eight allow-listed themes, but a screenshot-by-screenshot visual sign-off remains required |

## Modified files for this phase

- `src/pages/VideoExportPage.jsx`
- `src/lab/lib/livePreview.js`
- `src/pages/GiftPage.jsx`
- `public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js`
- `scripts/christmas-video-export.test.mjs`
- `package.json`
- this report

The previously generated Christmas standalone assets and source patch remain local only. The original remote Christmas repository and customer ZIP archives were not modified.

## Remaining blockers

1. The actual Chromium MP4's ffprobe frame-rate report (`113/12`) must be investigated before claiming a strict 30-FPS export guarantee.
2. WebM output needs a browser with a supported VP8/VP9 encoder for real-file acceptance.
3. All-eight-theme recipient rendering needs visual screenshot acceptance because the text is drawn on WebGL canvas and is not exposed as DOM text in the automated harness.
4. Christmas checkout remains intentionally disabled (`purchaseDisabled: true`); no commercial payment activation was attempted.
