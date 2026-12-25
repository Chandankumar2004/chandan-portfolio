# Phase 6D.2B.3S — Deployment Protection and Payment Safety

Date: 2026-12-25

## Production payment configuration

Read-only inspection reports:

- `LAB_PAYMENTS_ENABLED=true`
- `CASHFREE_ENV=sandbox`
- `LAB_PAYMENT_MODE=cashfree`
- `LAB_STORAGE_MODE=github`

The requested safety change is to set only `LAB_PAYMENTS_ENABLED=false` in the Production scope. It has **not** been applied. The change should be made in Vercel Dashboard → Project → Settings → Environment Variables → Production, editing the existing variable rather than removing it. A new Production deployment is required for Vercel Functions to receive the changed value; the existing live deployment remains unchanged until then.

Disabling checkout creation does not disable existing recovery or downloads. Those routes must continue to require server-side purchase-proof validation, payment/refund verification, product binding, signed tokens and archive integrity checks. No payment order was created during this audit.

## Preview protection findings

The Preview deployment is protected by Vercel Authentication/SSO. Anonymous requests receive HTTP 302 to Vercel SSO; an unauthenticated webhook probe received HTTP 401. This protection runs before the application, so route-level code cannot make only `/api/lab/webhook` public.

Vercel’s current documentation states that Vercel Authentication and Deployment Protection Exceptions are available on Hobby at no additional cost, while Password Protection is not available on Hobby. A protection bypass header/secret is intended for automation that can send the header; Cashfree callbacks cannot add a Vercel bypass header. Sources: [Vercel Access Control](https://vercel.com/docs/security/access-control), [Deployment Protection](https://vercel.com/docs/deployment-protection), and [Hobby plan](https://vercel.com/docs/plans/hobby).

### Free options

1. Keep Preview protected and use authenticated browser testing only. This does not support Cashfree callbacks.
2. Configure a narrowly scoped Deployment Protection Exception/public Preview domain if the Dashboard exposes that option for this Hobby project. Verify that the exception applies only to this disposable Preview deployment. This is the only plausible free option for direct Cashfree callbacks, but it requires owner approval and hosted verification.
3. Keep the webhook on the already-public Production domain. This is not suitable for Preview sandbox isolation unless the application has a separately approved environment-routing design; it must not be used implicitly.

Do not put a bypass secret in a URL, HTML, client bundle or Cashfree return parameters. Do not weaken Cashfree signature verification. Do not disable protection for the whole project without explicit approval.

## Isolation status

- Preview and Production entries for proof/download secrets have separate Vercel entries; one-way comparisons confirm the values differ.
- Production mapping is Eternal Rose-only.
- Preview mapping contains Eternal Rose and Christmas.
- Preview uses Cashfree sandbox and the proposed HTTPS origin `https://chandan-portfolio-h2rdfzdqu-chandan32005c-gmailcoms-projects.vercel.app`.
- Existing shared non-secret settings remain shared and unchanged.
- No environment changes were made in this phase.

## Required owner decisions

1. Approve or reject changing Production `LAB_PAYMENTS_ENABLED` to `false` and redeploying Production.
2. Approve a specific free Preview protection exception/public URL, if available, after reviewing its scope.
3. Confirm whether sandbox callbacks may use a publicly reachable Preview URL; otherwise hosted payment testing remains blocked.

## Safe rollback

If the payment flag is changed later, record the current deployment ID first. Restore the previous value through the existing variable editor (never remove a shared entry), redeploy the same reviewed commit, and verify checkout and recovery separately. Do not rotate proof/download secrets or alter either product mapping during rollback.

No deployment, environment mutation, payment order, ZIP change, commit or push was performed for this phase.
