# Phase 10: CSP and Rendering Repair

## Status

PASS locally. Deployed-header verification remains for Phase 12 after an approved deployment.

## CSP

The earlier audit recorded blocked AdSense frames from `https://ep2.adtrafficquality.google` and `https://www.google.com`. Both exact origins were added only to `frame-src`. Existing payment, script, worker, object, form, and frame-ancestor restrictions were preserved. No wildcard domain, general `unsafe-eval`, Auto Ads, ad slot, publisher change, or consent bypass was introduced.

The Eternal Rose preview remains an opaque-origin `allow-scripts` iframe. Parent-to-preview messages therefore require wildcard target origin, while exact source-window, incoming-origin, type, session, and schema validation form the security boundary.

## Earth

The model URL is now route-safe (`/planet/scene.gltf`). Cloned position and morph attributes are sanitized before bounding-sphere calculation, cloned geometry is disposed on unmount, unnecessary drawing-buffer preservation is disabled, and a visible fallback is shown when WebGL is unavailable.

## Verification

- CSP: 16/16 focused checks passed and passed again in the full suite.
- Earth: 3/3 browser checks passed (390x844, 1440x1000, and WebGL-unavailable fallback).
- No Earth-specific page error or model/Draco/texture failure appeared in isolated verification.
- Evidence: `test-evidence/creative-lab/earth/verification.json` and screenshots.

## Files

- `vercel.json`
- `scripts/csp.test.mjs`
- `src/components/canvas/Earth.jsx`
- `scripts/verify-earth.mjs`
- `scripts/fixtures/earth-fallback.html`
- `scripts/fixtures/earth-fallback.jsx`

No commit, push, or deployment was performed.
