# Creative Lab — Premium Personalized Gifts: Audit & Feasibility

Date: 2026-12-11 · Scope of this step: audit + **Phase A/B only**. Phases C–I are
assessed here but **not implemented** until the redesigned rose is visually approved.

## Current state (audit)

**Eternal Rose v1 (`designs-src/eternal-rose/`, published locally as v1.0.1)**
- 32 petals in 4 flat rings (5/7/9/11), each a 15×11 grid — low tessellation is the
  main reason petals read as angular polygons.
- Petal curve is a simple quadratic bend + sine ruffle; vertex colour gradient with
  `MeshPhysicalMaterial` (some sheen/clearcoat) but no environment map, no shadows,
  one warm key + pink rim point lights.
- UI is HTML over the canvas: hero headline, rotating message line, hint text and
  four buttons (Bloom / Love letter / Petal rain / Personalize) plus letter modal and
  personalize panel — this is what overlaps the flower and clips on mobile.
- Interactive free-orbit camera (custom pointer/pinch code), `localStorage`-free,
  no external requests — sandbox-safe by construction.

**Marketplace / payments (Phases C–I context)**
- Catalogue is `src/lab/data/products.json` with a single `pricePaise` per product;
  all 9 demo products are `published` and publicly browsable today.
- Server (`api/_lib/paymentService.js`) derives amount from the catalogue by
  productId; purchase/recovery proofs (HMAC, `api/_lib/purchaseProof.js`) bind
  website/order/product/version/amount/currency. Download service maps
  `productId@version` → private ZIP via `api/_lib/private-product-map.json`.
- Cashfree is the only gateway; mock mode exists for local dev; refund/pending/
  failed states already refuse entitlements; historical versions keep working
  (v1.0.0 + v1.0.1 both mapped).

## Phase-by-phase feasibility

### Phase A — Realistic rose · **Feasible (this step)**
Procedural high-tessellation petals (48 petals, golden-angle spiral instead of
rings), signed arc bend per layer (inner tips curl in → bud heart; outer tips flop
out), width cupping + edge ruffle, smooth computed normals, per-vertex colour
gradients (deep base → glowing tip, lightened edges, centre vein), velvet sheen via
`MeshPhysicalMaterial`, canvas-generated environment map for PBR response, soft
shadows (PCFSoft) + warm key / coloured rim lights, detailed stem/thorns/leaves/
sepals/calyx, golden dust, deterministic falling petals. Fully client-side with the
already-vendored Three.js r172 — no new assets needed.

### Phase B — Cinematic preview · **Feasible (this step)**
Deterministic 28 s timeline (seeded RNG, all motion a pure function of time `t`):
fade-in → particles → bud reveal → bloom → camera arc → name → message → falling
petals + heart glow → final hold → fade/loop. Text is rendered **into the WebGL
scene** on a camera-attached canvas-texture plane (not HTML overlay), which also
makes it capturable by `canvas.captureStream()` later and guarantees no text/flower
overlap by composition (text sits in the upper frame, rose lower-centre at the end).
Minimal controls only: play/pause, replay, fullscreen. Subtle in-canvas
"Creative Lab" watermark for the unpaid preview.

### Phase C — Customize modal · **Feasible, later phase**
Marketplace-side modal (recipient/sender/message/colour/theme) with length limits
and text-only rendering (no HTML injection). Applying to the sandboxed preview:
the parent cannot reach into the opaque iframe, but it can set the iframe `src`
query string (`?name=…&color=…`) which the preview reads from `location.search`,
or `postMessage` into it. Query params are simpler and survive reload. No account
or database needed. Not started (blocked on rose approval).

### Phase D — Three purchase options · **Feasible with catalogue+proof changes**
Needs a new catalogue shape, e.g. `purchaseOptions: [{id:"share",pricePaise:500},
{id:"video",pricePaise:1000},{id:"source",pricePaise:2900}]` per product (keeping
legacy single-price products working). **Critical constraint discovered by audit:**
the ₹5 share option cannot reuse the current download pipeline — it needs its own
entitlement type (Phase F). Server must price from the catalogue option id, never
from the client. Doable within the existing Cashfree flow; needs new proof binding
fields (option + personalization hash) and versioned proof compatibility.

### Phase E — Video export engine · **Feasible with honest codec limits**
`canvas.captureStream()` + `MediaRecorder` records the actual WebGL canvas,
including the in-scene text plane — a genuine animated video, no screenshot
tricks and no external service. Codec reality: Chrome/Edge/Firefox record WebM
(`video/webm;codecs=vp9/vp8`); Safari records MP4 on recent versions. True MP4 via
WebCodecs would require writing/buying an MP4 muxer — a muxer library is not
vendored and hand-writing one is out of proportion; so: detect with
`MediaRecorder.isTypeSupported`, prefer MP4 where supported, otherwise label the
output WebM clearly. 1080p target = render at 1920×1080 during export (with a
memory-aware fallback). Deterministic timeline from Phase B makes frame-accurate
export practical (drive `t` by export clock, not wall clock).

### Phase F — Secure shareable gifts · **Feasible statelessly, with stated limits**
After verified SHARE_GIFT payment, the server issues an HMAC-signed entitlement
(reusing the purchase-proof infrastructure, new purpose) binding product, version,
option and a hash of the personalization. The share link carries a compact signed
payload (base64url JSON + signature); the recipient page sends it to a verify
endpoint that checks the HMAC statelessly — **no database required**.
Limits to document (not hide): links are long (~500–900 chars for a short
message); the payload is integrity-signed, not encrypted, so anyone with the link
can read the message (treat links like private messages); no revocation list is
possible statelessly (short expiry is the mitigation); no view analytics.
Alternative if confidentiality matters later: server-side AES-GCM encryption with
the link carrying only ciphertext + signature, decrypted by the verify endpoint —
still stateless, recommended design when Phase F is implemented.

### Phase G — Payment binding · **Feasible, security-critical**
Extend the existing proof binding with `optionId` and `personalizationHash`;
server resolves price from catalogue options and rejects unknown options. Verified
₹5 → share entitlement only, ₹10 → video entitlement only, ₹29 → source ZIP only;
cross-option tokens must fail (distinct proof purposes / option checked at every
use site, mirroring today's download-token checks). Pending/failed/cancelled/
expired/refunded already issue nothing — preserved. Legacy single-price products
keep working via a default `source` option mapping.

### Phase H — Marketplace UI · **Feasible**
Hide `demo:true` products from public browsing (data stays for tests), add a
Coming Soon section, product page = large preview + one Customize button + three
option cards + Cashfree note. Straightforward React work on the existing
components; depends on C/D/G shapes being decided.

### Phase I — Testing/versioning · **Feasible**
v1.0.0/v1.0.1 stay published-history; the redesign is prepared as v2.0.0 only
after visual approval (this step builds it in `designs-src/eternal-rose-v2/`
without registering or packaging). Test list maps to existing suites plus new
option/entitlement/video tests; video tests must assert real playable output
(duration, MIME, resolution) in a real browser, not mocks.

## Risks / honest limits
- "Recognizably a real rose" from pure procedural geometry is achievable to a
  *premium stylised-realistic* standard, not photographic — approval gate exists
  precisely for this judgment. Iteration on screenshots is planned.
- MP4 export is browser-dependent (see Phase E); WebM fallback will be labelled.
- Share links cannot be revoked or kept secret from link holders (see Phase F).
- Mobile GPUs: high-tessellation petals are fine (~25k verts), but export at
  1080p needs the memory fallback in Phase E.

## Decision needed before C–I
Visual approval of the Phase A/B rose (desktop + mobile screenshots and the
working preview). Until then: no catalogue, payment, proof, or UI changes.

## Implementation status — Phase A/B (2026-12-11, awaiting approval)
Built in `designs-src/eternal-rose-v2/` (separate source; **not** registered,
packaged or published — Eternal Rose v1.0.1 in the catalogue is untouched):
- 48-petal golden-angle spiral, high-tessellation curved petals with signed
  arc bend, velvet sheen + environment lighting, soft shadows, stem/thorns/
  leaves/sepals/calyx, golden dust, deterministic falling petals.
- 28 s deterministic cinematic timeline (fade-in → bud → bloom → camera arc →
  in-scene name/message → heart glow finale → loop), text rendered into the
  WebGL canvas (capture-ready for Phase E), subtle Creative Lab watermark,
  minimal play/pause/replay/fullscreen pill controls.
- Finale framing guarantees the text block (upper ~44% of frame) never
  overlaps the bloom at any aspect ratio; HUD canvas aspect-matches viewport.
- Approval screenshots: `docs/rose-v2-preview/` (desktop t=4/12/21, mobile t=21).
- Verified: real-time playback, pause freeze, replay, seek API, zero JS
  exceptions in Chrome. Fullscreen API returns false in headless Chrome
  (expected there; handler fails safe). Phases C–I not started.
