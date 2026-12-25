# Phase 6B.2 — Main JavaScript bundle optimization

Date: 2026-12-23  
Scope: local production build only. No payment, AdSense, consent, archive, dependency or environment changes.

## Change made

`src/App.jsx` now lazy-loads `HomePage` instead of importing it eagerly. This keeps the portfolio-only section tree (About, Experience, Tech, Works, Freelance, Feedbacks, Contact, Earth and Stars) out of the initial Creative Lab/legal route graph. The existing route-level lazy imports remain unchanged. No manual chunk map was added, avoiding circular-dependency and extra-request risks.

## Bundle comparison

| Artifact | Phase 6B.1 | Phase 6B.2 | Change |
| --- | ---: | ---: | ---: |
| Main JavaScript minified | 1,346,718 bytes | 184,870 bytes | **86.3% smaller** |
| Main JavaScript gzip | 403,360 bytes | 61,420 bytes | **84.8% smaller** |
| CSS total | 76,450 bytes | 76,450 bytes total (69.24 kB shared + 7.21 kB HomePage) | unchanged in total |

The large portfolio-only code is now in `HomePage-CRBHsub4.js` (325,640 bytes, 119,170 bytes gzip), loaded only when `/` renders. The Earth chunk remains separate at 87,990 bytes (26,130 bytes gzip). Christmas remains an isolated static React 19 iframe and is not part of the React 18 application bundle.

## Actual route JavaScript requests

Measured from the local Vite production preview with Chromium. AdSense files are shown separately in interpretation because they are third-party and consent/ad-state dependent.

- `/`: first-party JavaScript included the 184.87 kB entry, HomePage chunk, motion, icons and Earth/Three.js dependencies. AdSense added approximately 270 kB in the observed run.
- `/lab`: first-party route JavaScript was approximately 127 kB; no HomePage or Earth chunk was requested. AdSense added approximately 270 kB in the observed run.
- `/lab/eternal-rose`: first-party route JavaScript was approximately 141 kB; checkout/recovery modules loaded only on the product route.
- `/lab/preview/eternal-rose`: first-party route JavaScript was approximately 124 kB.
- `/lab/christmas-magic-3d`: first-party route JavaScript was approximately 141 kB for the product shell; Christmas runtime remained inside its iframe.
- `/lab/preview/christmas-magic-3d`: first-party route JavaScript was approximately 124 kB for the shell; the isolated Christmas iframe then loads its own local runtime.

The browser network capture confirmed that homepage and catalogue routes do not request Christmas JavaScript, textures, audio or Three.js resources. Christmas pages do not request Eternal Rose preview resources.

## Loading measurements

Desktop medians were repeated three times per route (first cold, next two warm) under the same local Chromium setup:

| Route | Total load median | FCP median | LCP median | TBT median | CLS median |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 346 ms | 104 ms | 104 ms | 0 ms | 0.000 |
| `/lab` | 335 ms | 132 ms | 112 ms | 0 ms | 0.000 |
| `/lab/eternal-rose` | 1,798 ms | 128 ms | 128 ms | 49 ms | 0.000 |
| `/lab/preview/eternal-rose` | 1,599 ms | 296 ms | 296 ms | 52 ms | 0.000 |
| `/lab/christmas-magic-3d` | 364 ms | 176 ms | 176 ms | 0 ms | 0.000 |
| `/lab/preview/christmas-magic-3d` | 532 ms | 108 ms | 108 ms | 0 ms | 0.000 |

The corrected mobile harness used a 390×844 viewport, 150 ms latency, 1.6 Mbps downlink and 4× CPU throttling. Three samples per route completed. Median total times were: homepage 1,204 ms, catalogue 1,508 ms, Eternal Rose details 1,523 ms, Eternal Rose preview 1,639 ms, Christmas details 1,368 ms and Christmas preview 1,631 ms. Some mobile FCP observers remained zero under Chromium’s throttled synthetic timing and are not claimed as valid paint metrics; total/resource timings are reported only as simulated values, not real-device measurements.

## Verification

- Full Creative Lab regression: **277 passed, 0 failed, 1 documented skip**.
- Notification rendering: **15 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed.
- Existing payment, recovery, ZIP, AdSense and consent tests were unchanged and passed.
- Christmas purchase options remain disabled.
- No Earth model or texture was modified.

## Remaining limitations

- AdSense and Google font requests add variable third-party overhead and were not optimized.
- The homepage still needs the Earth and portfolio section chunks when those sections render; this is intentional.
- Lighthouse was not available locally, so no Lighthouse score is claimed.
- Mobile FCP/LCP remains partially unavailable under synthetic throttling; real-device testing is still recommended.

No commit, push or deployment was performed.
