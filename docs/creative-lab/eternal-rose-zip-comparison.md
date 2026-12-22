# Eternal Rose ZIP comparison

## Inputs

- Customer archive: `release/3d-creations/eternal-rose-v2.0.1.zip`
- SHA-256: `E2630C04589EB7DFFD46395CE009DDD3AB09F8F960BC37B55305825D5AF2D1B8`
- `designs-src/eternal-rose`: not present in this checkout.
- Comparison target: `public/lab-previews/eternal-rose`.

The archive was extracted to a temporary directory only; it was not modified or replaced.

## Result

The archive contains the standalone runtime (`index.html`, `app.js`, `config.js`, `style.css`, Three.js modules, fonts, README and notices). The preview additionally contains poster assets and preview video files used by the portfolio. Shared Three.js modules, fonts, license and style sheet match byte-for-byte. `app.js`, `config.js`, `index.html`, README and notices differ because the preview is integrated into the website and iframe/preview flow; those files were not copied into the standalone archive.

The differences are primarily website integration and documentation/metadata, not evidence that the standalone animation is missing a required security or personalization fix. A new v2.0.2 archive is therefore not required based on this comparison. If a later standalone-specific fix is identified, produce a versioned archive after a separate acceptance review; do not overwrite v2.0.1.

## Scope classification

- Website-only integration: preview poster/video assets and parent/iframe-facing integration.
- Standalone runtime: archive `app.js`, `config.js`, `index.html`, `style.css` and bundled Three.js assets.
- Animation/personalization/security: no confirmed standalone defect from this comparison.

No archive was generated, uploaded, or replaced.
