# Creative Lab — Importing Designs (incl. Lovable exports)

Exact workflow for bringing a new design into Creative Lab. This is a local,
offline process: no design is published, uploaded, or sold by these steps
alone. A product stays `draft` until the owner explicitly approves it.

## 0. Prerequisites

- Node ≥18, repo dependencies installed (`npm install`).
- System Chrome/Chromium/Edge (only for optional thumbnail capture).
- The design's own licence terms understood by the owner (you must have the
  right to sell the code; Lovable-generated code is yours to use per Lovable's
  terms — keep the export receipt/plan details with your records).

## 1. Get the source out of Lovable

Lovable projects are typically Vite + React + TypeScript apps. Two import
routes depending on what you are selling:

**Route A — standalone HTML/JS design (preferred for previews).**
If the design can be expressed as static files (HTML/CSS/JS, canvas, Three.js):

1. In Lovable, ask for a self-contained version **or** simplify the generated
   app down to plain HTML/JS in a scratch project, then download/export it.
2. Download the project ZIP (Lovable → GitHub sync or direct download, per
   your plan) and unzip it somewhere outside the repo first.
3. Remove everything the sandbox cannot use: `node_modules/`, `.git/`,
   `dist/` build output, `.env*` files, lockfiles you do not want to ship.
4. Rewrite asset references to **relative paths** (`./assets/hero.png`, not
   `/assets/hero.png` or `/src/...`). Replace any CDN `<script>` (Three.js,
   GSAP, etc.) with a **vendored local copy** imported relatively
   (`./vendor/three.module.js`) — production CSP blocks CDN scripts.
   Google Fonts (`fonts.googleapis.com`/`fonts.gstatic.com`) are allowed by
   the CSP; every other external origin will be blocked in the preview.
5. Remove Lovable/service integrations that need secrets at runtime
   (Supabase keys, analytics, taggers). The preview iframe is sandboxed with
   `allow-scripts` only: no `localStorage`, no same-origin DOM access, no
   popups. Code must not depend on them to render.
6. If the design is a React app you cannot flatten, use **Route B**.

**Route B — React component preview.**
Keep the Lovable project as the sellable source ZIP (cleaned as in step 3),
and hand-port the *preview surface* into
`src/components/lab/previews/<Name>Preview.jsx` registered in
`src/components/lab/previews/registry.js`. This is a manual step by design —
the registry preview is a small demo recreation, not the whole app. The ZIP
still ships the full original source.

## 2. Place the design in `designs-src/`

```bash
# from repo root, after cleaning the export:
cp -R /path/to/exported-project designs-src/<my-design>
```

Required contents (see `designs-src/README.md` for the full rules):

- `index.html` at the folder root, runnable with no build step.
- `README.md` — what it is, how to run and customise it.
- `LICENSE.txt` — the licence buyers receive.
- `THIRD-PARTY-NOTICES.md` — every bundled library + version (e.g. three.js
  r1xx `three.module.js`), or one line stating none.
- Optional `package.json` with the design's name/version.

Sanity-check locally before registering:

```bash
npx serve designs-src/<my-design>   # or: python3 -m http.server --directory designs-src/<my-design>
# open the printed URL, click through the whole preview, check DevTools console = clean
```

Three.js specifically: import the vendored build with a relative ES-module
import (`import * as THREE from "./three.module.js"`). Module scripts work in
the sandboxed preview because preview assets are served with
`Access-Control-Allow-Origin: *` (see `vercel.json` `/lab-previews/*` rule —
required because the sandbox origin is opaque/`null`); a module imported from
a CDN origin will still be blocked by CSP in production. **Copy transitive
imports too:** current three.js builds split into `three.module.js` +
`three.core.js` — vendoring only the entry file fails at runtime with a
failed dynamic import. When in doubt, copy the library's whole `build/`
output (or bundle to a single file) and record versions in
`THIRD-PARTY-NOTICES.md`.

## 3. Register the product (draft)

```bash
npm run add:design -- \
  --title="<Display title>" \
  --slug=<kebab-slug> \                       # optional; derived from title if omitted
  --category=<one of: love-letters animations 3d-creations ui-designs
             greeting-cards mini-games website-templates experiments> \
  --price=<INR> \                             # 0 = free; e.g. 49, 49.50, 199
  --descriptionShort="<one line for cards>" \
  --descriptionFull="<paragraph for the details page>" \
  --technologies="HTML,CSS,JavaScript,Three.js" \
  --license="<short licence summary shown on the product page>" \
  --preview-dir=designs-src/<my-design>       # multi-file preview (preferred)
  # legacy alternative: --preview-file=designs-src/<my-design>/index.html (single file only)
```

For a **real** (non-demo) product add `--demo=false` and `--id=<stable-id>`
if you want a specific immutable id (defaults to the slug). The command
creates a **draft**, publishes the preview files to
`public/lab-previews/<slug>/`, registers the preview, and refuses to
overwrite an existing different preview.

## 4. Review the preview in the real shell

```bash
npm run dev:lab
# open http://localhost:5173/lab/preview/<slug>  (port per local config)
```

Interact fully: animations run, no console errors, relative assets load,
window resizes behave. Fix issues in `designs-src/<my-design>/` and re-run
step 3's preview registration via
`npm run update:design -- --product=<slug> --preview-dir=designs-src/<my-design>`
to republish preview files (a version bump packages a new ZIP; see step 6).

## 5. Optional thumbnail

```bash
npm run capture:thumbnail -- --source=designs-src/<my-design> --slug=<slug>
npm run update:design -- --product=<slug> --thumbnail=/lab-thumbs/<slug>.png
```

Uses the system Chrome headless against a throwaway local server. Without a
thumbnail the product card falls back to the category gradient + icon.

## 6. Package the release

```bash
npm run package:design -- --source=designs-src/<my-design> --product=<slug> [--version=1.0.0]
```

This collects the cleaned source (secrets/symlinks/oversize rejected),
builds `<slug>-v<version>.zip` under `release/<category>/`, writes
`release/manifests/<productId>@<version>.json` (SHA-256 + per-file hashes),
and maps `<productId>@<version>` in the server-only private map. Releases are
immutable: packaging the same version twice fails instead of overwriting.

## 7. Validate the complete loop (mock, local only)

```bash
npm run validate:designs
npm run test:lab
npm run lint && npm run build
```

Then exercise this exact product in the browser with mock checkout
(add its id to `LAB_LOCAL_TEST_PRODUCTS`/`VITE_LAB_LOCAL_TEST_PRODUCTS` in
`.env.local` for local testing only): preview → checkout → simulate success →
verified → ZIP downloads → checksum matches the manifest → ZIP extracts and
the extracted `index.html` runs standalone.

## 8. Owner approval & publish (explicit, separate step)

Only after steps 4–7 pass and the owner approves content, price and licence:

```bash
npm run update:design -- --product=<slug> --status=published
```

Publishing is refused unless a packaged release is mapped for the current
version. Later changes: `--price=…` anytime (future orders only; past
purchases keep their price/version), `--version=x.y.z --source=…` packages a
new immutable release while historical versions stay downloadable,
`npm run archive:design -- --product=<slug>` retires a product without
breaking existing buyers.

Phase 12 (separate, approved) then uploads the release ZIPs to the private
GitHub repo and activates real Cashfree payments — nothing in this document
does that.
