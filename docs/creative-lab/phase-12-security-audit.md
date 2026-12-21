# Phase 12 Security Audit

## Severity findings

### High — release blocker

- Production dependency audit reports React Router advisories including a high-severity route-matching ReDoS and moderate open-redirect findings. Current `react-router-dom` is 6.8.x; npm offers 7.18.8 as a semver-major fix. No forced migration was attempted. Required action: plan, implement, and regression-test the Router 7 migration before release, or obtain an explicit risk decision with compensating controls and bounded route inputs.

### Critical, development-only — operational blocker for exposed dev servers

- Full `npm audit` reports the installed Vite line vulnerable to a critical network-exposed development-server issue. Vite is a build/dev dependency and is not shipped as the Vercel runtime bundle, but developers must bind it to loopback only until a tested upgrade is completed. The available npm fix is a semver-major Vite upgrade.

### Medium/low

- Full audit also reports development-chain findings in esbuild, ESLint cache dependencies, glob/rimraf, semver, and the Vite/plugin chain. These do not justify `npm audit fix --force`; upgrade work needs a dedicated compatibility pass.
- Rate limiting and webhook duplicate reporting are per-instance memory only. Platform/gateway controls remain required for distributed enforcement.
- CSP retains existing `'unsafe-inline'` for scripts/styles. No general `'unsafe-eval'` or wildcard domain was added. The `three-stdlib` Lottie warning occurs while parsing a dependency; no `eval(` survived in built JavaScript, and source code does not invoke Lottie directly.

## Controls verified PASS

- Server-authoritative INR 5/10/29 pricing and option binding.
- Pending, failed, fake, refunded, mismatched, cross-product, and cross-option denial.
- No order-ID-only authorization or production mock bypass.
- Raw-body webhook HMAC, freshness, timing-safe comparison, malformed/tampered/stale rejection, retry behavior, and warm-instance duplicate tracking.
- Webhook path has no financial, proof, gift, recovery, or entitlement mutation.
- HMAC purpose separation, expiry, future-issued-at rejection, random token IDs, timing-safe signatures, and AES-256-GCM personalization using random 96-bit IVs and a derived key.
- Private storage mapping, path containment, trusted redirects, timeouts, size limits, signed download tokens, content disposition/type, refund re-verification, and ZIP/checksum integrity.
- Preview iframe first-party paths, opaque sandbox, exact source-window validation, origin/session/type checks, cleanup, and rejection of self-originated malicious customization.
- CSP, HSTS, nosniff, frame ancestors, object none, worker/form restrictions, referrer policy, and exact AdSense/Cashfree origins.
- AdSense script occurs exactly once; `ads.txt` entry is correct; Privacy content is built; Auto Ads/visible placements were not enabled.
- Built artifact scan found no private keys, GitHub tokens, Cashfree secrets, proof secrets, test evidence, test exports, fixtures, ZIP archives, or customer data. Matches for site origin, trusted origins, payment mode, and GitHub owner are non-secret public configuration.

## Symlink test

One combined publishing test remains intentionally skipped because Windows denied creation of its fixture (`EPERM`). A separate publishing test successfully created and rejected symlink escapes in the same final suite, and the storage adapter verifies both lexical containment and `realpath` containment. The skip is documented, not counted as PASS.

## Accepted limitations and pending checks

- Cross-instance webhook duplicate reporting is not durable and is not claimed as exactly-once processing.
- Hosted CSP/CMP/AdSense acceptance: NOT TESTED.
- Cashfree live/sandbox gateway checkout: BLOCKED by no-order restriction.
- Dependency major upgrades: BLOCKED pending dedicated migration approval.
