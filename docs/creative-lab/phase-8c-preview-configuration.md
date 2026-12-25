# Phase 8C — Isolated Vercel Preview Sandbox Configuration

Date: 2026-12-25  
Status: **BLOCKED BEFORE CONFIGURATION — SAFE BRANCH SCOPE UNAVAILABLE**

## Scope inspection

The Preview environment currently contains the required variable names, including `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED`, payment mode/enablement, Cashfree settings, storage settings, Preview origins, signing secrets and the private product map. Values remain encrypted and were not printed or downloaded.

The Vercel CLI rejected scope-specific overrides with `git_branch_required`. The existing protected Preview deployment metadata does not expose a Git branch, so I did not guess a branch and did not apply any update. No shared or Production entry was removed or overwritten.

## Effective state

- Production `LAB_PAYMENTS_ENABLED` was not changed.
- Production `/api/lab/preview-config` remains `christmasSandboxCheckoutEnabled: false`.
- The existing Preview `/api/lab/preview-config` remains `christmasSandboxCheckoutEnabled: false` because the approved values were not applied.
- Christmas catalogue remains `version: 1.0.2` with `purchaseDisabled: true`.
- No Cashfree sandbox orders were created.
- No deployment protection exception, deployment, commit or push was performed.

## Archive and mapping

The private v1.0.2 archive remains verified at 460,218 bytes with SHA-256:

`5DEF9C027A8C5D9D6E6AC6A1C12254533843F8674F8648208DFC72E7A69F7FBB`

The local proposed map preserves Eternal Rose v2.0.1 and Christmas v1.0.0, v1.0.1 and v1.0.2 entries. It has not been applied to Vercel.

## Required manual dashboard action

In Vercel → `chandan-portfolio` → Settings → Environment Variables:

1. Select the exact Preview Git branch associated with the intended test deployment (do not use Production).
2. Set `LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED=true`.
3. Set `LAB_PAYMENT_MODE=cashfree`, `LAB_PAYMENTS_ENABLED=true`, `CASHFREE_ENV=sandbox`, and `LAB_STORAGE_MODE=github` for that Preview scope.
4. Keep the existing sandbox Cashfree and read-only GitHub credentials; do not paste them into source or chat.
5. Replace only the Preview `LAB_PRIVATE_PRODUCT_MAP` with the additive v1.0.0/v1.0.1/v1.0.2 JSON.
6. Verify Preview `SITE_ORIGIN` and `LAB_TRUSTED_ORIGINS` exactly match the intended HTTPS Preview hostname.
7. Privately confirm Preview signing secrets differ from Production signing secrets.
8. Confirm Production payment settings and all Eternal Rose mappings remain unchanged.

If the branch cannot be identified, Vercel support/dashboard access is required; do not use `vercel env rm` or overwrite a shared entry.

## Local verification

- Preview isolation, Christmas entitlement, integration, video-export and cache tests: 24 passed, 0 failed.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed (only existing CRLF conversion warnings).

Approval is required before applying the dashboard configuration, deploying Preview, or creating Cashfree sandbox orders.
