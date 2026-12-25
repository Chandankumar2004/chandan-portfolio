# Phase 13B Production Deployment

## Deployment

- Previous HEAD: `9210e611351e0ac65b1cfa1a9581099f80f44725`.
- Commit: `ee18804` (`fix: finalize Creative Lab release candidate`).
- Pushed to `origin/main` successfully.
- Production URL: https://chandan-portfolio-tau.vercel.app
- Hosted response confirms Vercel delivery (`Server: Vercel`, `X-Vercel-Cache: HIT`, `X-Vercel-Id: bom1::bgmw8-1797867423662-e9d969106aa3`).

## Hosted evidence

- Homepage: HTTP 200.
- `/ads.txt`: HTTP 200 with the approved Google publisher entry.
- `/legal/privacy`: HTTP 200.
- Production CSP includes the required AdSense, Cashfree, HSTS, referrer, frame and object protections.
- Raw homepage contains one AdSense script reference.
- Gift HTML contains generic Open Graph/Twitter metadata, the 1200x630 preview image, and `noindex, nofollow`; no token-specific `og:url` is present.
- Legal HTML contains `Chandan Kumar` and `chandan32005c@gmail.com`.

The full hosted Playwright route audit was started but stopped after hosted gift/API routes did not complete within the local harness window. Those routes are therefore not claimed as fully browser-verified here. WhatsApp application rendering and AdSense/CMP approval were not independently verified.

## Payment safety

No payment orders were created and no Cashfree or mock activation was performed. Local server-side tests continue to enforce payment authorization and fail-closed behavior. The production Vercel environment variable values were not exposed; confirmation that `LAB_PAYMENTS_ENABLED=false` is a remaining hosted-configuration check before commercial activation.

## Rollback

Rollback target is the previous known-good deployment associated with HEAD `9210e611351e0ac65b1cfa1a9581099f80f44725`. No rollback was required.

