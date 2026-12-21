# Phase 13 Deployment Checklist

Phase 13 must not start until the release blockers are resolved and the owner gives explicit approval.

## Blocking prerequisites

- [ ] Complete and legally review every missing `LEGAL_CONFIG` owner field.
- [ ] Resolve the React Router production advisories through a tested Router 7 migration or an explicit documented risk decision.
- [ ] Upgrade the vulnerable Vite/dev toolchain and rerun all tests before exposing any dev server beyond loopback.
- [ ] Review and approve the release-file manifest; exclude evidence, exports, results, diagnostics, timestamp caches, and secrets.
- [ ] Decide whether `public/og-gift-preview.svg` should ship.
- [ ] Re-run `npm audit --omit=dev` and full `npm audit`; record results.

Phase 12B evidence is recorded in the three `phase-12b-*.md` reports. Legal owner fields, hosted acceptance, and gateway acceptance remain blocking prerequisites.

## Final local gate

- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] `npm run test:lab`
- [ ] `npm run test:notification-render`
- [ ] Customization, gift, responsive, Earth, metadata, CSP, entitlement, webhook, download, and video-probe checks.
- [ ] `git diff --check`
- [ ] Staged-file secret and large-binary scan.
- [ ] Confirm INR 5/10/29, token compatibility, expiry, ZIP checksum, private mapping, 28 seconds, 30 FPS, and 840 frames.

## Deployment safeguards

- [ ] Commit only the approved manifest; do not include `.env.local`, evidence, exports, debug scripts, or customer fixtures.
- [ ] Confirm Vercel production environment values without printing secrets.
- [ ] Keep Auto Ads disabled and add no visible ad placement.
- [ ] Keep production mock/simulation routes fail-closed.
- [ ] Deploy through the existing Vercel workflow only after explicit approval.

## Hosted acceptance after deployment

- [ ] Homepage, navigation, headings, scroll behavior, Earth, and WebGL fallback.
- [ ] All Creative Lab, product, preview, checkout, return, recovery, export, gift, legal, download, and 404 routes via direct URL and refresh.
- [ ] Effective CSP/HSTS/referrer/nosniff/frame/object/worker/form headers.
- [ ] `/ads.txt`, Privacy Policy, single AdSense script, CMP messages and denied defaults; keep Auto Ads disabled.
- [ ] Generic gift crawler HTML and WhatsApp/Open Graph preview; confirm no token/private personalization.
- [ ] Mobile/tablet/desktop accessibility and overflow.
- [ ] Console/network errors and performance/chunk behavior.

## Gateway acceptance (separate explicit approval)

- [ ] Create the minimum authorized Cashfree sandbox transactions for INR 5, INR 10, and INR 29.
- [ ] Verify checkout, return, recovery, refund denial, gift access, video export, and private source download end to end.
- [ ] Do not use live payments unless separately authorized.

## Phase 12D candidate status

- [x] Dependency, lint, build, route, customization, gift, legal and notification checks completed locally.
- [ ] Earth/WebGL helper needs an environment with observable canvas/fallback before claiming that specific check as PASS.
- [ ] Review and approve the explicit release manifest; nothing is staged.
- [ ] Hosted portfolio acceptance and commercial-payment decision remain Phase 13 work.

## Phase 13A preparation

- [x] Earth fixture verified 3/3 on the loopback Vite dev server.
- [x] Representative landscape MP4, portrait WebM and square MP4 exports verified with ffprobe.
- [x] Exact manifest proposal and rollback plan created; nothing staged.
- [ ] Owner approval of the manifest and Phase 13 deployment sequence.

## Final decision

Current status: **NOT READY — BLOCKERS REMAIN**. Hosted checks and gateway acceptance cannot be marked PASS before their approved execution.
