# Phase 6D.2B.3T — Payment Safety and Preview Accessibility

Date: 2026-12-25

## Production payment change

Recorded before the change:

- Deployment: `dpl_89mhHgDN2q7Q9m2JEt5W2EZsUGV1`
- Source revision: `da0d3006e5a0deb497fcc13ef6a111d347aec8e1` (`main`)
- Status: Ready, Production

The existing `LAB_PAYMENTS_ENABLED` entry was shared by Production and Preview. It was not removed. Its target list was narrowed to Preview, preserving its value, and a new Production-only entry was added with `false`.

Verification:

- Production `LAB_PAYMENTS_ENABLED=false`: passed.
- Preview `LAB_PAYMENTS_ENABLED=true`: passed.
- Production `CASHFREE_ENV=sandbox`: unchanged.
- Preview `CASHFREE_ENV=sandbox`: unchanged.
- No other Production variable was changed.

The change is environment configuration only. The current live Production deployment still runs the previously deployed source revision until a separately approved redeployment. A future redeployment must use the recorded revision, not the dirty local working tree.

The checkout route returns `PAYMENTS_DISABLED` before initializing Cashfree when payments are disabled. Existing recovery, verification and downloads continue to require their existing server-side proofs, refund checks, signed tokens and archive integrity validation.

## Preview accessibility

The approved Preview hostname remains protected by Vercel Authentication/SSO. Anonymous browser access is redirected to SSO, and unsigned webhook requests are rejected at the Vercel layer before application signature validation. No protection exception was applied because a narrowly scoped exception could not be confirmed through the available CLI/API surface.

Cashfree cannot add Vercel’s protection-bypass header, so hosted sandbox callbacks remain blocked until the owner creates and verifies a free, hostname-scoped Deployment Protection Exception in the Vercel Dashboard. Project-wide protection must remain enabled.

Manual dashboard steps for the owner:

1. Open Vercel → `chandan-portfolio` → Settings → Deployment Protection.
2. Keep the current project-wide protection method enabled.
3. Review Deployment Protection Exceptions / Shareable Links.
4. Add only `chandan-portfolio-h2rdfzdqu-chandan32005c-gmailcoms-projects.vercel.app`, if the Hobby dashboard exposes a public exception for that exact hostname.
5. Confirm the exception does not include Production domains or other Preview deployments.
6. Test an anonymous homepage request and an unsigned webhook request. The homepage must be reachable; the webhook must reach the app and return its signature-validation error.
7. Remove the exception after sandbox testing.

Do not put bypass secrets in URLs, client bundles, Cashfree return parameters or logs.

## Remaining blockers

1. No Production redeployment has been performed; the `false` setting applies to the next deployment using the recorded revision.
2. Preview protection exception availability and exact scope require owner dashboard confirmation.
3. No hosted payment order or webhook acceptance was performed.

No ZIP change, commit, push, paid-plan purchase or project-wide protection change was made.
