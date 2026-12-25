# Phase 6D.2B.3R — Configuration Safety Audit

Date: 2026-12-25

## Production

- All five restored variables exist in the Production scope.
- `SITE_ORIGIN` and `LAB_TRUSTED_ORIGINS` point to the Production domain.
- `LAB_PRIVATE_PRODUCT_MAP` parses and contains only `eternal-rose@2.0.1`.
- Eternal Rose path, archive size and SHA-256 metadata match the approved archive.
- `PURCHASE_PROOF_SECRET` and `DOWNLOAD_TOKEN_SECRET` are present; values were never printed.
- Existing non-secret payment/storage/Cashfree/GitHub settings match `.env.local` by equality checks.
- Current Production `LAB_PAYMENTS_ENABLED` is **true**.
- Current Production `CASHFREE_ENV` is **sandbox**.

The payment setting and sandbox environment were observed only; they were not changed. This is a remaining commercial-safety blocker if Production checkout is expected to be disabled.

## Preview

- Preview has separate entries for origin, trusted origins, purchase/download secrets, product mapping and the sandbox gate.
- Preview proof and download secrets differ from Production (one-way comparison: passed).
- `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true`.
- `CASHFREE_ENV=sandbox`, `LAB_PAYMENT_MODE=cashfree`, `LAB_STORAGE_MODE=github`.
- Preview mapping contains both `eternal-rose@2.0.1` and `christmas-magic-3d@1.0.0`.
- Proposed stable HTTPS origin: `https://chandan-portfolio-h2rdfzdqu-chandan32005c-gmailcoms-projects.vercel.app`.

## Deployment and webhook checks

- Existing project: `chandan-portfolio`; plan reported by Vercel metadata: Hobby.
- Preview deployment `chandan-portfolio-h2rdfzdqu-chandan32005c-gmailcoms-projects.vercel.app` is Ready, but deployment protection redirects the homepage to Vercel SSO (HTTP 302).
- An unauthenticated webhook probe returns HTTP 401. Cashfree cannot complete hosted callback acceptance until the Preview deployment is publicly reachable or an approved protected-webhook strategy is configured. No configuration was changed in this audit.
- Production homepage remains reachable (HTTP 200).

## `.vercelignore` review

The local file excludes `.env*`, `.git`, `.vercel`, test evidence/results/exports, documentation, release archives, design sources and logs. It does not use broad image/video patterns that would remove public application assets. This file is local deployment tooling only and was not committed or pushed.

## Incident prevention

Do not use `vercel env rm` on shared entries. Future changes must use explicit Vercel API target arrays and verify scope assignments before and after writes. A rollback consists of restoring the five Production entries from the verified local backup and validating the Eternal Rose-only mapping; it must not rotate secrets or modify Production payment settings.

## Remaining blockers

1. Production payments are currently enabled and sandbox-configured; owner confirmation or correction is required before any commercial testing.
2. Preview deployment protection blocks public browser/webhook acceptance.
3. No Preview redeployment or payment testing is authorized or performed in this audit.
