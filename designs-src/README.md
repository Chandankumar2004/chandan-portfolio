# designs-src — independently developed design sources

Every Creative Lab design starts life here as a self-contained project folder,
one folder per design. Nothing in this directory is served directly and nothing
here is a catalogue product until it is registered with `npm run add:design`
(draft by default) and packaged with `npm run package:design`.

## Expected folder shape

```
designs-src/<my-design>/
  index.html          <- required entry point for HTML previews
  README.md           <- required: what it is, how to run/customise it
  LICENSE.txt         <- required: licence text shipped in the ZIP
  package.json        <- optional: name/version/scripts for buyers
  THIRD-PARTY-NOTICES.md  <- required if the design bundles third-party code
  ...css/js/assets    <- any relative-path files are packaged automatically
```

## Rules that keep a design sellable here

- **Relative paths only.** Reference sibling files as `./app.js`, `./assets/x.png`.
  Absolute paths (`/src/...`) and dev-server URLs break inside previews and ZIPs.
- **No build step required to view it.** `index.html` must run by opening it
  (or via any static server). Node projects are welcome as *source*, but the
  preview entry must still work without `npm install`.
- **Vendor browser libraries locally.** Copy e.g. `three.module.js` into the
  design folder and import `./three.module.js`. CDN scripts are blocked by the
  site CSP in production and break offline previews. Include transitive
  imports too (three's `three.core.js` alongside `three.module.js`).
- **No secrets, ever.** `.env*`, keys, tokens and `node_modules/` are excluded
  or rejected by the packaging secret scan. Use placeholders in examples.
- **WebGL/Three.js:** include the exact build you import; record its version in
  `THIRD-PARTY-NOTICES.md`. Do not import from `node_modules/` paths.
- Keep the folder free of build output (`dist/`, `build/` are excluded) —
  buyers receive editable source, not compiled bundles (unless the design
  itself is intentionally a built artifact; say so in its README).

## Adding a design (summary — see docs/CREATIVE-LAB-IMPORTING-DESIGNS.md)

```bash
# 1. Drop the project into designs-src/<name>/ (see rules above)
# 2. Register a DRAFT catalogue entry (never published directly)
npm run add:design -- --title="…" --category=animations --price=49 \
  --descriptionShort="…" --descriptionFull="…" --technologies="HTML,CSS,JavaScript" \
  --license="…" --preview-dir=designs-src/<name>
# 3. Preview-check locally, then package the release ZIP + manifest + map
npm run package:design -- --source=designs-src/<name> --product=<slug>
# 4. Optional thumbnail from the preview
npm run capture:thumbnail -- --source=designs-src/<name> --slug=<slug>
npm run update:design -- --product=<slug> --thumbnail=/lab-thumbs/<slug>.png
# 5. Owner approval only, after validation:
npm run update:design -- --product=<slug> --status=published
```

Free products use `--price=0`. Prices are exact INR → paise conversions.
Existing demo designs used for local testing remain untouched by this flow
unless explicitly re-registered.
