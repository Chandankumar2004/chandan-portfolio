# Creative Lab — Live Preview Publishing (Phase 04)

Previews are registered in `src/components/lab/previews/registry.js`,
keyed by the catalogue product `slug`. The catalogue `previewUrl` must be
`/lab/preview/<slug>`. Product `id`s stay immutable; previews never
contain ZIP files, private mappings, or credentials.

## Current entries

| Slug | Type | Implementation |
|---|---|---|
| `animated-love-letter` | React (lazy) | `AnimatedLoveLetterPreview.jsx` — Framer Motion, local state |
| `floating-hearts-animation` | HTML (iframe) | `public/lab-previews/floating-hearts.html` — self-contained Canvas |

Products without a registry entry show an honest “preview not available
yet” state on `/lab/preview/:slug`.

## Register a new React preview

1. Add the product to `src/lab/data/products.json`
   (`previewUrl: "/lab/preview/<slug>"`).
2. Create `src/components/lab/previews/<Name>Preview.jsx` as a default
   export. It renders inside the preview stage at full width/height.
   Clean up every timer/listener/animation in effect returns
   (the page remounts the component on Restart). The page already wraps
   previews in `MotionConfig reducedMotion="user"` — still honour
   `prefers-reduced-motion` for CSS/canvas.
3. Add a registry entry:
   `{ type: "react", modulePath: "../previews/<Name>Preview.jsx", component: lazy(() => import("./<Name>Preview.jsx")) }`
4. Run `npm run validate:designs`, `npm run test:lab`, `npm run lint`, `npm run build`.

## Register a new HTML preview

1. Create a single self-contained file `public/lab-previews/<slug>.html`
   (inline CSS/JS only; no external requests, no secrets, no ZIP data).
2. Add a registry entry: `{ type: "html", src: "/lab-previews/<slug>.html" }`.
3. It renders in an iframe with `sandbox="allow-scripts"` only — no
   `allow-same-origin`, top-navigation, popups, modals, forms, or downloads.

## Security notes

- React previews run in the app origin: only ship owner-authored code you
  trust as much as the portfolio itself.
- HTML previews run at an opaque origin under the sandbox above and
  cannot access portfolio state, navigate the top page, or open windows.
- Browser-delivered preview code **can be inspected/copied** — previews
  are marketing demos, not protection. The sellable source ZIP stays in
  the private repository and is delivered server-side in later phases.
- Never render a catalogue `previewUrl` directly into `href`/`src`;
  routes are derived from the validated `slug` and the registry.

## Phase 09 preparation

Phase 09 packaging automation will validate catalogue + preview registry
+ server-only ZIP mapping together. Keep `npm run validate:designs`
green whenever catalogue or registry entries change.
