# Creative Lab — Private GitHub Storage (Phase 05)

Server-only service: `api/_lib/githubStorage.js`. It is not imported by
any client code and there is **no public download endpoint yet**
(Phase 08). Credentials live only in `.env.local` server variables
(`GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_REF`) — never in
the bundle, repo, logs, or error messages.

## Local adapter (Phase 05B — development default)

`api/_lib/storage.js` exposes one interface (`getMetadata`,
`getZipStream`) with two adapters:

- **local** (`localStorage.js`): streams ZIPs from the git-ignored
  `release/` folder (never a public/static directory). Validates the
  map-allowlisted path, resolves it inside the storage root, and
  re-checks the **realpath** so symlink escapes are rejected.
  Metadata includes a SHA-256 checksum. Verify anytime with
  `npm run check:local-zip` (expects `RESULT: MATCH`).
- **github** (`githubStorage.js`): the production adapter above.

Selection is explicit via `LAB_STORAGE_MODE=local|github` in
`.env.local`. Local mode throws `CONFIG` when
`NODE_ENV=production`/`VERCEL_ENV=production` (fail closed), GitHub
mode never falls back to local files, and an unset mode defaults to
GitHub in production / local in development. Deferred to Phase 12
(**not passed**): real GitHub authentication, remote ZIP retrieval,
and hosted streaming verification.

## Private product map

`api/_lib/private-product-map.json`, keyed by immutable product
`id@version`:

```json
{
  "__test__@1.0.0": {
    "productId": "__test__",
    "version": "1.0.0",
    "zipPath": "test/sample-design-v1.zip",
    "fileName": "sample-design-v1.zip"
  }
}
```

Paths are trusted server-side mappings only: one category folder +
versioned lowercase `.zip` filename. Client input can never supply a
GitHub path (Phase 08 resolves the map after payment verification).

## Limits and platform notes

- `MAX_ZIP_BYTES = 25 MB` (conservative). GitHub Contents API raw
  downloads support files up to 100 MB (1–100 MB only via raw media
  type; larger is unsupported). Vercel exempts *streamed* responses
  from the 4.5 MB response cap, but hosted streaming has **not** been
  verified yet — treat 25 MB as the Phase 05 ceiling until a hosted
  spike in Phase 06/08 proves more.
- GitHub raw downloads answer with a redirect to a signed URL. The
  service follows redirects manually, allowlists HTTPS hosts
  (`api.github.com`, `objects.githubusercontent.com`,
  `raw.githubusercontent.com`), and **strips the Authorization header
  on every redirect hop** so the token can never reach a third party.
- Requests time out (default 15 s) via `AbortController`; streamed
  bodies are byte-counted and aborted past the limit. Errors are
  safe-coded (`AUTH`, `NOT_FOUND`, `RATE_LIMITED`, `TIMEOUT`,
  `SIZE_LIMIT`, `VALIDATION`, `UPSTREAM`, `CONFIG`) with no token,
  URL, or upstream body in messages.

## Manual test-ZIP upload (owner action — no write token needed)

Local file: `release/test/sample-design-v1.zip`
(1,539 bytes, SHA-256 `16eb7993320bee48b3c59841189dab52204794d18bf8468b37db285071edd378`;
`release/` is git-ignored and outside the website bundle.)

1. Sign in to GitHub as `Chandankumar2004` and open the private repo
   `creative-lab-source-code`.
2. **Add file → Create new file**, name it `test/.gitkeep`, and commit
   (this creates the `test/` folder). Return to the repo root.
3. Open the `test/` folder → **Add file → Upload files** → drag in
   `release/test/sample-design-v1.zip` → **Commit changes**.
4. Confirm the repo path is exactly `test/sample-design-v1.zip`.
5. Create `.env.local` from `.env.example` with a fine-grained PAT
   scoped to this repo only: **Contents: Read-only** (+ Metadata:
   Read). Set `GITHUB_OWNER=Chandankumar2004`,
   `GITHUB_REPO=creative-lab-source-code`, `GITHUB_REF=main`.
6. Run `npm run check:github-zip` — it prints metadata, the retrieved
   ZIP's SHA-256, the local SHA-256, and `RESULT: MATCH`.
