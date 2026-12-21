# Phase 13A Deployment and Rollback Plan

## Proposed sequence (not executed)

1. Review and approve the exact manifest.
2. Confirm Vercel build uses `npm run build`, output `dist`, Node 22-compatible runtime, and required non-secret environment variable names without printing values.
3. Commit the approved manifest with message: `fix: finalize Creative Lab release candidate`.
4. Push `main` through the existing workflow and wait for Vercel deployment.
5. Verify homepage, portfolio routes, Creative Lab, gift URLs, legal pages, CSP, ads.txt, metadata, and no-new-order behavior.
6. Keep commercial payment activation disabled until legal and Cashfree gateway acceptance are separately approved.

## Rollback

If hosted checks fail, stop promotion, record the deployment ID and failing route, and use the existing Vercel deployment rollback to the last known-good deployment. Do not alter customer ZIPs, checksums, gift tokens, payment records or legal gates. Re-run the hosted acceptance checklist before retrying.

## Current safety

No deployment, commit, push, staging, payment order, database change or external-service change was performed in Phase 13A.

