# Creative Lab — Publishing Workflow (Phase 09)

Local-first automation for adding independently developed designs to
Creative Lab. Everything runs on your machine; nothing is uploaded.

## Commands

| Command | Purpose |
|---|---|
| `npm run add:design` | Register a product (starts as **draft**) |
| `npm run package:design` | Build a versioned ZIP + SHA-256 manifest, update the private map |
| `npm run update:design` | Change price/version/status/metadata (version changes repackage) |
| `npm run list:designs` | Show all products with status, price, mapped versions |
| `npm run archive:design` | Archive a product (history and mappings preserved) |
| `npm run validate:designs` | Validate catalogue, previews, private map, ZIPs and checksums |

All commands accept flags (`--key=value` or `--key value`). In an interactive
terminal, missing required values are prompted for. Add `--dry-run` to any
mutating command to preview without writing.

## Adding a new design (separate project)

1. **Prepare the source project.** Any folder works (plain HTML/CSS/JS,
   React build source, animation, 3D…). Include a `README` and license file.
   Keep secrets out — `.env*` files, keys and credential files are excluded
   automatically, and sources are scanned for likely secrets before zipping.
2. **Register it (draft by default):**

   ```bash
   npm run add:design -- \
     --title="My New Design" \
     --category=animations \
     --descriptionShort="One-line summary." \
     --descriptionFull="Longer description of the piece." \
     --tags="canvas,interactive" \
     --technologies="Canvas,JavaScript" \
     --price=49 \
     --version=1.0.0 \
     --license="Your license terms." \
     --preview-file=path/to/standalone-preview.html
   ```

   IDs and slugs are generated uniquely and never change afterwards. Prices
   are entered in INR and stored as integer paise. `--preview-file` copies a
   standalone HTML preview into `public/lab-previews/` and registers it.
   (React-component previews are still added manually in
   `src/components/lab/previews/registry.js`.)
3. **Package the release:**

   ```bash
   npm run package:design -- --source=path/to/project --product=<id-or-slug>
   ```

   This excludes `node_modules`, `.git`, build output, logs, `.env*` and
   credential files; rejects symlink escapes and oversized packages
   (> 25 MB); writes `release/<category>/<slug>-v<version>.zip` plus
   `release/manifests/<id>@<version>.json` (SHA-256 of the ZIP and every
   file); and adds the server-only entry to
   `api/_lib/private-product-map.json`. Existing releases are never
   overwritten.
4. **Publish:**

   ```bash
   npm run update:design -- --product=<id-or-slug> --status=published
   npm run validate:designs
   ```

   Publishing is refused until a mapped release exists and validation passes.
5. **Local mock purchase (demo products only):** add the product id to
   `LAB_LOCAL_TEST_PRODUCTS` and `VITE_LAB_LOCAL_TEST_PRODUCTS` in
   `.env.local`, then run `npm run dev:lab` and use Local Test Checkout.

## Updating and archiving

```bash
# Price-only change (historical purchases keep their original price):
npm run update:design -- --product=<id> --price=99

# New version (packages a new ZIP; old versions stay downloadable):
npm run update:design -- --product=<id> --version=1.1.0 --source=path/to/project

# Archive (catalogue status changes; mappings and old releases preserved):
npm run archive:design -- --product=<id>
```

## Guarantees

- Catalogue edits are validated before writing and written atomically with
  rollback on failure; `--dry-run` writes nothing.
- Private-map regeneration merges with existing entries — historical
  purchased versions are never dropped or repointed.
- `validate:designs` fails if a published product's ZIP is missing locally
  or its checksum differs from its manifest.
- The public catalogue never contains ZIP paths or secrets (validator
  enforced); the private map is git-ignored and server-only.

## Manual GitHub upload (future, Phase 12 — not automated here)

When production storage is activated, upload each release ZIP manually to
the private source-code repository, keeping the exact
`<category>/<slug>-v<version>.zip` paths from the private map, then verify
with `npm run check:github-zip`. Nothing in Phase 09 uploads anything.

## Worked example in this repo

`designs-src/aurora-burst/` was registered, packaged, and published with the
commands above (`aurora-burst-canvas`, ₹20, v1.0.0), including an HTML
preview copied to `public/lab-previews/aurora-burst-canvas.html`.
