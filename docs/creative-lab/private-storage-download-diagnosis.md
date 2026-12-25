# Private storage and source archive diagnosis

## Storage configuration

Production selects the GitHub storage adapter (`createStorageAdapter` defaults to GitHub when `isProductionEnv` is true). It requires `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO` and `GITHUB_REF`. The adapter uses GitHub Contents API metadata and raw/signed retrieval, validates safe two-segment ZIP paths, limits size, rejects unsafe redirects and computes the returned Git blob metadata/checksum.

The private product map is read from `LAB_PRIVATE_PRODUCT_MAP`; the local JSON fallback is intentionally not deployed in production. The expected example mapping is `eternal-rose@2.0.1` → `3d-creations/eternal-rose-v2.0.1.zip`, filename `eternal-rose-v2.0.1.zip`. Product version is taken from the verified gateway tags and used as the map key.

## Local archive

`release/3d-creations/eternal-rose-v2.0.1.zip` exists locally and has SHA-256 `E2630C04589EB7DFFD46395CE009DDD3AB09F8F960BC37B55305825D5AF2D1B8`. The local path is not proof that the same path exists in the private GitHub repository.

## Confirmed code issue

Missing product mapping and GitHub/storage 404s were previously normalized to payment `NOT_FOUND`, whose safe customer message is `Order not found.` They now use `SOURCE_NOT_FOUND`, preserving the gateway `NOT_FOUND` classification while making archive failures distinguishable. Authorization, refund checks, purchase proofs, token signing and checksum validation remain unchanged.

## Remote verification

No remote GitHub read was performed in this phase because external-service access was not authorized for this local-only investigation. The exact manual check is: in the configured private repository and referenced branch, confirm the case-sensitive path `3d-creations/eternal-rose-v2.0.1.zip`, then compare GitHub Contents metadata and a read-only download hash with the local SHA above. Confirm that Vercel Production contains a valid `LAB_PRIVATE_PRODUCT_MAP` entry with that exact product/version/path and that the GitHub token has repository Contents read permission. Never paste token values into logs or support messages.

## Tests

- Focused storage/download/payment suite: passed (84 tests in the combined run).
- GitHub storage tests cover path validation, metadata, 401/403/404, redirects, limits and streaming.
- Download tests cover valid archive issuance, missing mapping/archive, checksum, recovery, refunds and unauthorized access.
- `npm run lint`: passed.
- `npm run build`: passed.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: passed.

No commit, push, deployment, payment order, archive replacement or credential exposure occurred.
