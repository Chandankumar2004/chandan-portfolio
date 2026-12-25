# Creative Lab — Final Release Checklist

Status: **LOCAL RELEASE CANDIDATE FROZEN**  
Date: 2026-12-25

This checklist is the execution order for a future approved release. It does not apply Vercel settings, enable payments, upload archives, commit, push or deploy.

## Current frozen state

- Canonical Christmas catalogue entry is prepared at `version: 1.0.2` and remains `purchaseDisabled: true`.
- Christmas v1.0.2 is prepared as the next local release candidate; Preview activation remains pending owner approval.
- Existing v1.0.0, v1.0.1 and Eternal Rose archives remain unchanged.
- Proposed additive mapping: [christmas-magic-v1.0.2-private-map.proposed.json](./christmas-magic-v1.0.2-private-map.proposed.json).
- v1.0.0 SHA-256: `84e765bb2276fee19aeeb274617b80d4ed8a06fc7520f2f86b39ab51d51e96b4`.
- v1.0.1 SHA-256: `0b136789ef57f2729bb21f02f12fc848daa948850fa1d5b2b28471930f5508ea`.
- v1.0.2 SHA-256: `5def9c027a8c5d9d6e6ac6a1c12254533843f8674f8648208dfc72e7a69f7fbb`.

Keeping `purchaseDisabled: true` while preparing v1.0.2 preserves existing purchase-proof and recovery protections while the Preview mapping is reviewed.

## Required execution order

1. Owner reviews the selective manifest and confirms the intended v1.0.1 cutover date.
2. Verify both archive hashes and sizes again immediately before storage upload.
3. Add the v1.0.1 private mapping additively; retain the v1.0.0 entry for recovery compatibility.
4. Update the catalogue version to 1.0.1 only in the same reviewed release that includes the server mapping and compatibility handling.
5. Keep `purchaseDisabled: true` until hosted entitlement, callback, recovery and download acceptance pass.
6. Run focused version-binding tests for checkout, gift, video authorization, recovery and source download with isolated fixtures for both versions.
7. Run the complete regression, notification rendering, lint, build, audit, secret scan and `git diff --check`.
8. Stage only the approved manifest and inspect the staged diff.
9. Deploy through the approved Preview/Production workflow only after environment and payment safety approval.
10. Verify rollback readiness, then perform hosted acceptance using an existing authorized purchase; create no unnecessary order.

## Version-binding acceptance matrix

| Flow | v1.0.0 legacy fixture | v1.0.1 next-version fixture | Required result |
| --- | --- | --- | --- |
| Checkout price/INR | Required | Required | Server-authoritative amount and version; disabled while `purchaseDisabled` is true |
| Gift sharing | Required | Required | Product, version and `share_gift` binding; cross-version proof rejected |
| Video authorization | Required | Required | `download_video` only; gift/source proofs rejected |
| Recovery | Required | Required | Existing v1.0.0 recovery preserved; v1.0.1 recovery bound to 1.0.1 |
| Source download | Required | Required | Matching private mapping, size and checksum; mismatches rejected |

Existing local suites cover the 1.0.0 disabled catalogue and proof/option binding. The v1.0.1 matrix remains a release-gate test to run after the additive mapping is intentionally wired into the server configuration.

## Verified export combinations

- PASS: MP4 720p/30, 13 seconds, 390 decoded frames.
- PASS: MP4 1080p/60, 13 seconds, 780 decoded frames.
- PASS: WebM 720p/30, 13 seconds, 390 decoded frames.
- UNVERIFIED: MP4 1080p/30.
- UNVERIFIED: WebM 720p/60.
- UNVERIFIED: WebM 1080p/30 and 1080p/60.
- UNVERIFIED: complete cancellation cleanup, repeated-export cleanup, and full photo/music interaction matrix.

Unverified combinations must remain explicitly listed in release notes and must not be advertised as supported until headed-browser files are inspected with `ffprobe -count_frames`.

## Selective release manifest

Include only reviewed changes for the approved cutover:

- Christmas editable-source patch and reproducible build script.
- Regenerated integrated Christmas preview assets.
- Approved v1.0.1 archive and its documentation manifest, if storage upload is separately approved.
- Additive private product mapping and version-binding tests.
- Creative Lab source/download/recovery changes directly required for the cutover.
- Required acceptance reports and this checklist.

Exclude environment files, credentials, private proofs/tokens, `node_modules`, `dist`, Vite caches, HAR files, screenshots, test exports, browser profiles, temporary harnesses, customer archives not explicitly approved, and unrelated portfolio changes.

## Rollback instructions

1. Record the currently deployed commit and deployment ID before any release.
2. If hosted acceptance fails, stop checkout activation and revert to the previous deployment through the approved Vercel rollback flow.
3. Retain the v1.0.0 mapping and archive; do not delete or overwrite it.
4. Remove only the v1.0.1 mapping if it was added and the owner approves removal; never remove shared environment entries.
5. Confirm v1.0.0 recovery/download and Eternal Rose behavior after rollback.
6. Re-run the regression and security checks before any retry.

## Final manual blockers

- Owner approval for the external v1.0.1 mapping and catalogue cutover.
- Headed-browser verification of every currently unverified export combination and cleanup behavior.
- Hosted payment/recovery/source-download acceptance with existing authorized purchases.
- Production environment and deployment approval.
