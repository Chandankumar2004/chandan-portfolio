# Phase 8B — Vercel Preview Configuration Audit

Date: 2026-12-25  
Status: **READ-ONLY AUDIT COMPLETE — CONFIGURATION CHANGES NOT APPLIED**

## CLI access

The Vercel CLI connection failure was caused by the process proxy variables pointing at `127.0.0.1:9`. Clearing those variables only for the CLI process restored access. No persistent proxy or Vercel setting was changed.

- Authenticated account: `chandan32005c-9120`
- Project: `chandan-portfolio`
- Project ID: `prj_0tP0MuZy0ZMnYsfavirHLwU9WkxQ`
- Framework: Vite
- Production deployment: Ready
- Current Production deployment ID: `dpl_5nQSZwtiPX4R2VPuTAeKoyPqnVAR`
- Production alias: `https://chandan-portfolio-tau.vercel.app`
- Existing Preview deployment observed: `https://chandan-portfolio-h2rdfzdqu-chandan32005c-gmailcoms-projects.vercel.app`

## Environment scope inventory

`vercel env ls` exposed names and scopes only; encrypted values were never printed or pulled.

Production-scoped entries include:

- `LAB_PAYMENTS_ENABLED`
- `SITE_ORIGIN`
- `DOWNLOAD_TOKEN_SECRET`
- `PURCHASE_PROOF_SECRET`
- `LAB_TRUSTED_ORIGINS`
- `LAB_PRIVATE_PRODUCT_MAP`

Shared Preview/Production entries include the Cashfree mode, Cashfree credentials, API version, webhook secret and GitHub storage settings:

- `LAB_STORAGE_MODE`, `LAB_PAYMENT_MODE`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`
- `CASHFREE_ENV`, `CASHFREE_API_VERSION`, `CASHFREE_WEBHOOK_SECRET`
- `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_REF`

Preview-scoped entries include:

- `DOWNLOAD_TOKEN_SECRET`, `PURCHASE_PROOF_SECRET`, `LAB_PRIVATE_PRODUCT_MAP`
- `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED`, `LAB_TRUSTED_ORIGINS`, `SITE_ORIGIN`
- `LAB_PAYMENTS_ENABLED`

The inventory confirms the required names exist in the expected scopes. Because Vercel returns encrypted values, the CLI audit cannot prove that Preview secrets differ from Production secrets or that the encrypted mapping contains the new v1.0.2 entry. Those checks require owner dashboard confirmation.

## Effective deployment checks

- Production `/api/lab/preview-config` returned `{"christmasSandboxCheckoutEnabled":false}`.
- Preview `/api/lab/preview-config` also returned `{"christmasSandboxCheckoutEnabled":false}`.
- Anonymous Preview product and webhook requests returned HTTP 302 to Vercel Authentication.
- Anonymous Production webhook request reached the application and returned HTTP 405 for the unsupported GET method.
- This means Preview sandbox checkout is currently disabled and Cashfree cannot anonymously reach the protected Preview webhook.

Authenticated `vercel curl` access was used only to read the sanitized Preview config. Vercel generated a temporary deployment-protection bypass token for that CLI request; it was not exposed, added to the project, or used to disable protection.

## Required Preview changes (not applied)

No new variable names are required. The existing Preview entries need owner-approved values:

1. Set `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true`.
2. Set Preview-only `LAB_PAYMENTS_ENABLED=true`; keep Production unchanged and disabled.
3. Confirm `LAB_PAYMENT_MODE=cashfree`, `CASHFREE_ENV=sandbox` and the approved Cashfree API version.
4. Replace only the Preview `LAB_PRIVATE_PRODUCT_MAP` value with the additive v1.0.0/v1.0.1/v1.0.2 mapping.
5. Set Preview `SITE_ORIGIN` and `LAB_TRUSTED_ORIGINS` to the exact approved HTTPS Preview origin.
6. Verify Preview `PURCHASE_PROOF_SECRET` and `DOWNLOAD_TOKEN_SECRET` are distinct from Production values.
7. Confirm the Preview GitHub storage values point to the existing private repository and read-only token.

Production variables, Eternal Rose mappings, historical mappings and secrets must not be removed or overwritten.

## Manual dashboard checklist

Before applying configuration, the owner should:

- Open Vercel → `chandan-portfolio` → Settings → Environment Variables.
- Select Preview scope and verify the values above without copying secrets into chat or source files.
- Compare secret identifiers/fingerprints privately to confirm Preview and Production signing secrets differ.
- Validate the complete JSON map locally before pasting it into Preview; retain Eternal Rose and historical Christmas entries.
- Confirm `LAB_PAYMENTS_ENABLED` remains `false` in Production.
- Open Deployment Protection and determine whether a free, hostname-scoped exception is available on the current plan.
- If no narrow exception exists, do not disable project-wide protection; Cashfree hosted webhook acceptance is blocked until an approved public Preview route is available.
- Verify Preview indexing/advertising protections remain enabled and no bypass token is exposed in a URL or client bundle.

## Approval gate

No environment variables, deployment protection settings, payment orders, commits, pushes or deployments were changed in this audit. Approval is required before applying the Preview values, creating a Preview deployment, or beginning Cashfree sandbox acceptance.
