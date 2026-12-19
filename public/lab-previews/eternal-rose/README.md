# Eternal Rose v2 — Cinematic Personalized Rose

A premium cinematic 3D rose experience built with plain HTML, CSS, vanilla
JavaScript and a locally bundled Three.js (r172). No React, no TypeScript, no
backend, no accounts, no external APIs, fonts or assets — everything,
including Three.js itself (`three.module.js` + `three.core.js`), is in this
folder with relative paths.

The rose is fully procedural: 48 high-resolution petals arranged in a dense
golden-angle spiral, each a smooth curved surface with velvet sheen material,
natural crimson gradients, a detailed stem with thorns and leaves, sepals and
a calyx — lit with cinematic shadows, rim light and golden particles.

## Run it

A local static HTTP server is **required** — do not open `index.html`
directly from disk. The app loads Three.js as an ES module
(`<script type="module">`), and browsers block ES-module imports from
`file://` pages, so from disk the rose would never appear. There is no
build step; any static server works:

**Option A — Node.js** (from this folder):

```bash
npx serve .
# or, without downloading anything new:
npx --yes http-server .
# then open the printed URL (usually http://localhost:3000)
```

**Option B — Windows with Python** (from this folder, in Command Prompt
or PowerShell):

```bat
py -m http.server 8000
:: then open http://localhost:8000
```

**Option C — VS Code Live Server:**

1. Open this folder in VS Code.
2. Install the free **Live Server** extension (by Ritwick Dey) if needed.
3. Right-click `index.html` → **Open with Live Server**.
4. The page opens in your browser over `http://127.0.0.1:5500` (or similar).

### A note on JavaScript MIME types

Static servers must serve `.js` files with a JavaScript MIME type
(`text/javascript` or `application/javascript`). Browsers refuse to run
ES modules served with the wrong type (for example `text/plain`), even
though the files themselves are fine. All mainstream static hosts and
the servers above do this correctly — if the page loads but stays dark
with a blank canvas, a wrong `.js` MIME type is the usual cause.

## The cinematic preview

The experience plays automatically as a deterministic 28-second sequence
that loops seamlessly:

1. Fade from black as golden particles appear.
2. The camera reveals the closed rosebud.
3. The rose blooms petal by petal (outer petals first, the heart last).
4. The camera arcs smoothly around the flower.
5. "For \<recipient\>" fades in, followed by the personalized message.
6. Petals fall and a glowing heart pulses beside the bloom.
7. A final held romantic scene, then a soft fade back to the start.

The name, message and watermark are rendered **inside** the 3D canvas
(not as page overlays), so the composition — and any future canvas
recording — always contains them as part of the scene.

Controls are intentionally minimal: play/pause, replay and fullscreen
(bottom-centre pill; space bar toggles play). `prefers-reduced-motion`
opens paused on the final scene.

## Make it yours — `config.js`

Personalization lives in [`config.js`](./config.js) (`window.ROSE_CONFIG`):

| Key | What it controls |
| --- | --- |
| `recipientName` | The name in the finale ("For …") |
| `senderName` | The signature under the message |
| `message` | The romantic message line(s) |
| `watermark` | Show the subtle Creative Lab watermark (preview builds) |
| `colors.presets` / `colors.default` | Rose colour presets (base + tip gradients) |

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell + minimal controls |
| `style.css` | Dark luxury stage + control pill |
| `config.js` | Editable personalization (names, message, colours, watermark) |
| `app.js` | Procedural rose, cinematic timeline, in-scene text, particles |
| `three.module.js`, `three.core.js` | Vendored Three.js r172 (see THIRD-PARTY-NOTICES.md) |

## Licence

MIT — see [LICENSE.txt](./LICENSE.txt). Third-party components are listed in
[THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
