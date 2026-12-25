# Phase 6B.1 — Performance baseline and loading audit

Date: 2026-12-23  
Scope: local production build only. No application functionality, payment configuration, archive, dependency or deployment was changed.

## Method and limitations

The current production build was generated with `npm run build` and served at `http://127.0.0.1:4173` using Vite preview. Playwright Chromium was used with a 1440×900 desktop viewport and a 390×844 mobile viewport. Mobile runs used CDP-simulated 3G (150 ms latency, 1.6 Mbps down, 750 Kbps up) and 4× CPU throttling. Each route was sampled three times; the first navigation is treated as cold and the next two as warm within that browser context. Results below are simulated Chromium measurements, not real-device measurements.

The browser harness could not produce valid mobile paint/resource entries under the throttled configuration: navigation fell back before FCP/LCP and resource timing became available. Those values are intentionally not reported as performance results. Desktop observer values are valid local simulated samples. Lighthouse CLI is not installed in this environment, so no Lighthouse score is claimed.

## Desktop results (median of three samples)

Times are milliseconds. Transfer/JavaScript/CSS values are bytes where available; CSS is additionally reported from the production build because cached resource entries expose zero encoded bytes on warm navigations.

| Route | Total | FCP | LCP | TBT | CLS | JS transferred | CSS transferred | Total transfer | Requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 346 | 104 | 104 | 0 | 0.000 | 269,977 | cached/0 | 778,664 | 20 |
| `/lab` | 335 | 132 | 112 | 0 | 0.000 | 269,976 | cached/0 | 1,790,158 | 19 |
| `/lab/eternal-rose` | 1,798 | 128 | 128 | 49 | 0.000 | 269,975 | cached/0 | 217,486 | 23 |
| `/lab/preview/eternal-rose` | 1,599 | 296 | 296 | 52 | 0.000 | 269,977 | cached/0 | 23,157 | 16 |
| `/lab/christmas-magic-3d` | 364 | 176 | 176 | 0 | 0.000 | 269,977 | cached/0 | 23,539 | 24 |
| `/lab/preview/christmas-magic-3d` | 532 | 108 | 108 | 0 | 0.000 | 269,976 | cached/0 | 21,736 | 21 |

The timing harness is deliberately conservative: third-party requests were not used to fabricate a “first-party” score. AdSense and Google font requests were observed separately in browser smoke checks and can add variable third-party time.

## Build and bundle evidence

`npm run build` passed. The generated CSS bundle is 76.45 kB (14.14 kB gzip). The largest generated first-party assets are:

1. `dist/planet/scene.gltf` — 2,005,766 bytes.
2. `dist/planet/scene.bin` — 1,649,176 bytes.
3. `dist/og-preview.png` — 1,636,132 bytes.
4. `dist/assets/index-7uRdaj-j.js` — 1,346,718 bytes (403,360 bytes gzip).
5. `dist/lab-previews/christmas-magic-3d/assets/fireworksAndConfetti-D6278nfa.js` — 761,121 bytes.

Other large assets include the Earth textures, Eternal Rose preview WebM (944,985 bytes), and Eternal Rose Three.js runtime files. No `.zip` file exists in `dist`; the private Eternal Rose customer ZIP is not included in the public build.

## Isolation and network evidence

Actual local browser request capture showed:

- Homepage: 0 Christmas preview requests and 0 Eternal Rose preview requests.
- Creative Lab catalogue: only the Christmas poster and Eternal Rose card media were requested; no Christmas JavaScript, Three.js bundle, audio or texture files were requested.
- Christmas product details: three first-party Christmas requests (preview HTML, JS and CSS), with no Eternal Rose resources.
- Christmas direct preview: the same local HTML/JS/CSS resources, with no Eternal Rose resources.
- The Christmas preview HTML uses relative `./assets/...` module/style URLs and has no external executable stylesheet/script/image URL. React 19 stays inside the iframe build and is not imported by the main React 18 bundle.

The catalogue intentionally loads product-card poster/video media for visible cards. This is separate from loading the Christmas interactive runtime.

## Bottlenecks and smallest safe recommendations

1. **Earth model payload (scene.gltf + scene.bin + textures, about 5 MB before compression).** Keep the existing lazy loading and consider a separately reviewed lower-resolution texture/mesh variant; do not change the model during this audit.
2. **Main application chunk (1.35 MB minified).** Add route-level manual chunks or further lazy boundaries after a regression benchmark; do not upgrade dependencies as part of this phase.
3. **Christmas fireworks chunk (761 kB).** Lazy-load export/celebration-only code after the initial preview scene is visible. The isolated preview boundary already prevents it entering the portfolio bundle.
4. **Preview media (Eternal Rose WebM/MP4 and card posters).** Keep `preload="metadata"`, intersection-based playback and poster fallbacks; consider smaller poster derivatives after visual comparison.
5. **Third-party AdSense/font work.** AdSense and Google font requests were observed in browser network capture and may vary by consent/ad state. Keep consent and CSP behavior unchanged; self-hosting fonts is the smallest deterministic option if legally and visually approved.

## Acceptance status

- Production build: passed.
- Desktop cold/warm local samples: completed, three per route.
- Mobile throttled samples: attempted three per route, but valid paint/resource metrics were blocked by the simulated navigation timeout; no mobile score is invented.
- Lighthouse: unavailable because the CLI is not installed.
- Product isolation: verified with actual browser requests.
- Private customer ZIP leakage: not present in `dist`.
- No source, payment, environment, archive or deployment changes were made.

This report is a baseline only. Optimization work should be proposed and benchmarked separately, one bottleneck at a time, with Christmas purchase options remaining disabled.
