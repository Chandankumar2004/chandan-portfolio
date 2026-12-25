# Phase 6B.8 — Final Performance, Mobile and Scalability Verification

Date: 2026-12-24  
Scope: local production-build verification only. No dummy products were added
to the real catalogue, and no commit, push, deployment, payment order, ZIP,
environment, dependency, AdSense, or security change was made.

## Cache-rule validation

The cache test now checks both policy values and ordering. Specific rules occur
before the broad `/(.*)` security-header rule and before the broad
`/lab-previews/(.*)` rule:

- `/assets/(.*)` and `/lab-previews/(.*)/assets/(.*)` are immutable only for
  generated hashed assets.
- Models, thumbnails, and gallery media use one-day revalidation and are not
  immutable.
- `/`, `/lab/(.*)`, `index.html`, `gift.html`, and preview entry HTML use
  `max-age=0, must-revalidate`.
- `/api/(.*)` uses `private, no-store, max-age=0, must-revalidate` and
  `Pragma: no-cache`.

The local precedence/policy suite passed **6/6**. Actual Vercel matching and
edge cache hits still require hosted verification; the local harness validates
configuration only.

## Synthetic catalogue scalability

Temporary in-memory catalogues of 10, 50, 100, 500, and 1,000 published
products were generated outside the real catalogue. Each sample ran search,
category and price filters followed by sorting three times. Median JavaScript
filter/sort time was:

| Products | Median operation time | Matching results |
| ---: | ---: | ---: |
| 10 | 0.103 ms | 10 |
| 50 | 0.440 ms | 50 |
| 100 | 3.383 ms | 100 |
| 500 | 21.178 ms | 500 |
| 1,000 | 15.731 ms | 1,000 |

The 1,000-product run remained comfortably below an interaction budget for the
pure catalogue calculation. Existing `ProductCard` behavior already lazy-loads
images and only mounts/plays preview video when its media enters the viewport;
unopened interactive product runtimes are not imported by catalogue data.

No pagination or virtualization was added: the measured calculation did not
justify architectural complexity, and changing the catalogue layout would be
an unnecessary UI change. A full browser-mounted 1,000-card DOM benchmark was
not claimed because the fixture was intentionally not injected into the real
catalogue component. Future publishing should add that benchmark before the
catalogue grows materially.

## Fresh route measurements

Measurements were taken from a fresh local Vite production preview with three
samples per route and viewport. Bytes are response `Content-Length` totals from
the local server; they are not Vercel CDN transfer measurements. LCP and INP
were unavailable from this headless harness, so they are not fabricated.

### Desktop (1440×900, three cold contexts)

| Route | Median load | Median FCP | Median bytes | Requests | Errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 1,247 ms | 756 ms | 742,561 | 27 | 0 |
| `/lab` | 1,032 ms | 420 ms | 1,176,140 | 35 | 0 |
| `/lab/eternal-rose` | 5,974 ms | 496 ms | 1,829,092 | 48 | 0 |
| `/lab/preview/christmas-magic-3d` | 1,012 ms | 376 ms | 858,461 | 31 | 0 |

### Mobile viewport (390×844, fresh contexts)

| Route | Median load | Median FCP | Median bytes | Requests | Errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 1,180 ms | 552 ms | 742,446 | 27 | 0 |
| `/lab` | 1,063 ms | 428 ms | 489,727 | 31 | 0 |
| `/lab/eternal-rose` | 4,122 ms | 460 ms | 1,829,210 | 48 | 0 |
| `/lab/preview/christmas-magic-3d` | 1,010 ms | 388 ms | 850,691 | 30 | 0 |

### Throttled mobile (390×844, 150 ms latency, 1.5 Mbps download)

The homepage and catalogue were each measured three times:

| Route | Median load | Median FCP | Median bytes | Requests | Errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 6,389 ms | 4,172 ms | 655,129 | 27 | 0 |
| `/lab` | 4,079 ms | 2,144 ms | 489,679 | 31 | 0 |

The same throttle harness timed out on the heavier Eternal Rose/Christmas
sequences before producing a complete three-sample matrix, so no throttled
values are claimed for those routes. This is a measurement limitation, not a
pass/fail result.

The local Vite preview does not reproduce Vercel browser/CDN cache hits. Warm
navigation observations from the prior phase are therefore reported only in
the Phase 6B.7 report, not relabeled as fresh CDN evidence.

## Phase 6B.1–6B.8 status

| Phase | Result |
| --- | --- |
| 6B.1 baseline | Existing baseline documented; product isolation audited |
| 6B.2 JavaScript | Route-based splitting and isolated Christmas loading preserved |
| 6B.3 Earth | Optimized Earth variant and lifecycle controls preserved |
| 6B.4 media | Lazy media/poster standards preserved |
| 6B.5 Christmas | Deferred celebration effects and reproducible source patch preserved |
| 6B.6 memory/rendering | Visibility/off-screen canvas pause and cleanup added |
| 6B.7 caching | Safe immutable/mutable/HTML/API policies added |
| 6B.8 final | Cache precedence, synthetic scaling, fresh desktop/mobile checks completed |

## Regression verification

- Full Creative Lab regression: **277 passed, 0 failed, 1 skipped**.
- Notification rendering: **15 passed, 0 failed**.
- Cache-header tests: **6 passed, 0 failed**.
- Christmas integration tests: included in the full suite and passed.
- ESLint: passed.
- Production build: passed.
- `npm audit --omit=dev`: **0 vulnerabilities**.
- `git diff --check`: passed.

No synthetic catalogue files or benchmark artifacts were placed in the public
build. The local preview server was stopped after measurement.

## Remaining bottlenecks and limitations

1. Eternal Rose remains the heaviest route because its interactive runtime and
   assets initialize on the product page.
2. The Three.js chunk remains large; no further split was made without a clear
   route-level benefit.
3. LCP, INP, real GPU memory, physical-device FPS, and hosted Vercel cache hits
   require real-device/hosted tooling.
4. A browser-mounted 1,000-card catalogue benchmark remains future work before
   publishing hundreds of products.
