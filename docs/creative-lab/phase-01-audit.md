# Creative Lab — Phase 01: Targeted Root-Cause Audit

**Repository:** `D:/chandan-portfolio`
**Branch:** `main`
**HEAD:** `9210e61` (up to date with `origin/main`)
**Working tree:** Clean (no uncommitted changes)
**Audit date:** 2026-12-20
**Status:** Audit only — no files modified, no commits, no deployments

---

## Scope

Inspected files (direct dependencies only):

| File | Role |
|------|------|
| `src/pages/VideoExportPage.jsx` | Video export UI + export orchestration |
| `src/pages/GiftPage.jsx` | Recipient gift page + WhatsApp/share |
| `src/pages/LabReturn.jsx` | Post-payment return flow + gift link creation |
| `src/pages/ProductDetails.jsx` | Product page + checkout + WhatsApp gift share |
| `src/lab/lib/eternalRoseAnimation.js` | Video export engine (WebCodecs MP4 muxer + MediaRecorder fallback) |
| `src/lab/lib/videoExport.js` | Re-export of video export engine |
| `src/components/lab/previews/registry.js` | Preview iframe URL registry |
| `src/lab/lib/livePreview.js` | Preview post-message transport |
| `src/lab/lib/seo.js` | OG/SEO meta, sitemap, robots, noIndex |
| `src/lab/lib/returnPresentation.js` | Gift preview model, purchase option meta |
| `src/lab/lib/purchaseProof.js` | Signed gift/recovery/purchase proof issuance + verification |
| `api/lab/share/verify.js` | Gift token verification endpoint |
| `api/lab/webhook.js` | Cashfree webhook handler |
| `api/_lib/cashfreeWebhook.js` | Webhook signature verification + duplicate tracking |
| `api/_lib/cashfreePaymentAdapter.js` | Cashfree order/payment adapter |
| `vercel.json` | CSP headers, rewrites, cache |
| `public/lab-previews/eternal-rose/index.html` | Eternal Rose preview HTML + OG tags |
| `public/lab-previews/eternal-rose/app.js` | Preview Three.js application |
| `scripts/csp.test.mjs` | CSP regression tests |

Not scanned: `node_modules`, `dist`, ZIP archives, unrelated portfolio components, full Git history.

---

## Issue 1 — WhatsApp gift link preview image, title and description are missing

**Root cause:** Confirmed.

In `src/pages/ProductDetails.jsx:711`, the WhatsApp share link is built as:

```jsx
<a href={`https://wa.me/?text=${encodeURIComponent(`A gift for you: ${shareResult.link}`)}`} ...>
```

The `wa.me/` format requires a phone number (`wa.me/<phone>?text=...`). Without a phone number, WhatsApp does not open a targeted chat and WhatsApp's link-preview crawler does not fetch Open Graph tags from the URL embedded in the `text` parameter.

Additionally, the gift page (`/lab/gift/<token>`) is a client-side rendered React route. `GiftPage.jsx` calls `applyNoIndex()` (line 28), which sets `<meta name="robots" content="noindex, follow">`. WhatsApp's server-side crawler fetches the initial HTML (`/index.html` via the SPA rewrite in `vercel.json:3`), which contains only the generic portfolio OG tags from `index.html:7-17`, not gift-specific title/description/image.

**File:** `src/pages/ProductDetails.jsx:711`; `src/pages/GiftPage.jsx:26-33`; `vercel.json:3`

**Existing behavior:** WhatsApp share opens `wa.me/?text=<gift link>` with no phone number; no OG preview card appears in WhatsApp chats.

**Recommended correction:**
1. Change WhatsApp URL to include a phone number: `https://wa.me/<phone>?text=<encoded gift link>` (or `https://api.whatsapp.com/send?text=...`).
2. Add server-side or prerendered Open Graph metadata for gift pages (`/lab/gift/<token>`) so WhatsApp's crawler sees gift-specific `og:title`, `og:description`, `og:image`.
3. Review whether `noindex` on gift pages blocks WhatsApp's crawler; consider allowing crawler access while keeping `noindex` for search engines.

**Dependencies/security:** No secrets exposed. Phone number (if hardcoded) is not a secret. WhatsApp crawler access to gift pages reveals gift URLs to WhatsApp's servers (inherent to link preview).

**Regression tests:**
- Test that WhatsApp share URL contains `wa.me/<digits>?text=` format.
- Test that gift page HTML (server-rendered or prerendered) contains `og:title`, `og:description`, `og:image` meta tags.
- CSP test: ensure `img-src` allows WhatsApp preview image domains if external images are used.

---

## Issue 2 — Gift sharing URL is extremely long. A secure short URL is required

**Root cause:** Confirmed (no existing infrastructure).

Gift URLs are built as `${window.location.origin}/lab/gift/${encodeURIComponent(data.shareProof)}` (`ProductDetails.jsx:402`, `LabReturn.jsx:235`, `ProductDetails.jsx:992`). The `shareProof` is a signed JWT-like token (base64url payload + HMAC-SHA256 signature) generated in `api/_lib/purchaseProof.js:56-85` (`issueShareGiftProof`). This produces URLs of several hundred characters.

No short URL infrastructure exists anywhere in the codebase (grep for `shortUrl`, `shorten`, `tinyurl`, `bit.ly` returned no results in `src/` or `api/`).

**File:** `src/pages/ProductDetails.jsx:402`; `src/lab/lib/returnFlow` (gift link construction); `api/_lib/purchaseProof.js:56-85`

**Existing behavior:** Gift links are full signed tokens, e.g. `/lab/gift/<base64url>.<hmac-signature>`. No shortening or aliasing.

**Recommended correction:** Implement a short-link redirect using existing persistent infrastructure (no new database/external service permitted). Options:
- Store short-code → token mappings as static JSON files or append to an existing data file, served by a new API route `/api/lab/gift/<shortCode>` that redirects to the full gift URL.
- Use the existing `public/` directory for a static redirect map read by a lightweight API route.

Short links must be unguessable (use `crypto.randomBytes`) and must not expose the full token in the short URL.

**Dependencies/security:** Short-link mapping must be integrity-protected (tampering must not redirect to arbitrary URLs). No new external service. No database — use file-based or existing infrastructure.

**Regression tests:**
- Test that a short code resolves to the correct gift token.
- Test that short codes are unguessable (sufficient entropy).
- Test that invalid short codes return 404.
- Test that short-link redirect does not leak the token in the short URL itself.

---

## Issue 3 — Recipient gift page contains unnecessary technical information

**Root cause:** Confirmed.

`src/pages/GiftPage.jsx:205-217` renders an "About this gift" section with technical fields:

| Field | Value shown | Relevance to recipient |
|-------|-------------|----------------------|
| Security | "Cryptographically signed — cannot be forged or modified" | Internal implementation detail |
| Personalization | Color preset (e.g. "crimson") | Technical, not recipient-facing |
| Expires | ISO date or "No expiry (link-based)" | Internal |
| Shareable | "Yes — copy link, native share, or WhatsApp" | Internal |

These fields expose implementation details to the gift recipient, who only needs: recipient name, sender name, message, and the preview.

**File:** `src/pages/GiftPage.jsx:205-217`

**Existing behavior:** Gift page displays a definition list with Security, Personalization, Expires, and Shareable rows.

**Recommended correction:** Remove the "About this gift" technical details section (`<div className='mt-10 neo-surface ...'>` at lines 205-217). Keep only recipient-facing content: heart icon, recipient/sender names, message, preview iframe, and share buttons.

**Dependencies/security:** No security impact — removes information disclosure, does not add any.

**Regression tests:**
- Test that GiftPage renders recipient name, sender name, and preview.
- Test that GiftPage does not render "Security", "Expires", or "Shareable" technical rows.
- Snapshot test for gift page markup.

---

## Issue 4 — WebM format selection and export are not working

**Root cause:** Confirmed (multiple sub-causes).

1. **Format is not user-selectable.** `VideoExportPage.jsx:185-235` (`FormatSelector`) auto-detects format via `MediaRecorder.isTypeSupported()` at module load and renders MP4/WebM as non-interactive static info cards. Neither card is bound to state, neither is clickable, and `onChange` does not exist for format. The `mimeType`/`mimeLabel`/`extension` state (lines 246-248) is only populated *after* export completes (lines 408-410), not before.

2. **`EXPORT_RESOLUTIONS` has no WebM-specific entries.** `eternalRoseAnimation.js:1759-1765` defines resolutions for `landscape`, `landscape_hd`, `portrait`, `portrait_hd`, `square` — all container-agnostic. `getExportResolution(format)` (line 1767) falls back to landscape for any unknown format key. There is no format-driven encoder selection.

3. **WebM only works as fallback.** `exportVideoWebCodecs` (line 1581) only supports H.264 MP4 via WebCodecs. If H.264 is unsupported, it throws and `exportVideo` (line 1769) falls through to MediaRecorder (line 1782), which natively produces WebM. But the user cannot *choose* WebM when H.264 is available.

**File:** `src/pages/VideoExportPage.jsx:185-235`; `src/lab/lib/eternalRoseAnimation.js:1581-1757`; `src/lab/lib/eternalRoseAnimation.js:1759-1767`

**Existing behavior:** Format is auto-detected; MP4 preferred when H.264 supported, WebM only as fallback. No user control.

**Recommended correction:**
1. Add a user-selectable format option (MP4/WebM) bound to `mimeType`/`extension` state in `VideoExportPage`.
2. Pass the selected format/mime to `exportVideo()` so the encoder/muxer honors it.
3. In the MediaRecorder path, pass the user-selected `mimeType` instead of relying solely on auto-detection.
4. In the WebCodecs path, if user selects WebM but H.264 is supported, fall through to MediaRecorder with WebM mime.

**Dependencies/security:** No security impact. MediaCodec availability varies by browser — WebM (VP9/VP8) has broader support than H.264 MP4 in some environments.

**Regression tests:**
- Test that selecting WebM produces a `.webm` blob with `video/webm` mime type.
- Test that selecting MP4 produces a `.mp4` blob.
- Test that `MediaRecorder.isTypeSupported()` is called for both `video/webm;codecs=vp9` and `video/mp4;codecs=avc1.42E01E`.
- Test that format state persists across re-renders before export starts.

---

## Issue 5 — Full HD and HD selection does not properly update output settings

**Root cause:** Confirmed (two sub-causes).

1. **Quality selector never shows selection state.** `VideoExportPage.jsx:152-183` (`QualitySelector`) renders all quality options with `selected={false}` hardcoded (line 165). The `selectedQuality` state (line 250) is never passed as `selected` to either option, so neither Full HD nor HD appears selected visually.

2. **HD uses manual downscale instead of dedicated resolution entries.** `getExportConfig()` (lines 346-353) computes `finalWidth = quality === "hd" ? Math.round(width * 0.667) : width`. But `EXPORT_RESOLUTIONS` already has dedicated HD entries: `landscape_hd` (1280×720) and `portrait_hd` (720×1280) (`eternalRoseAnimation.js:1761,1763`). The quality selector ignores these and applies an arbitrary 0.667 factor to whatever `format` resolution is selected.

**File:** `src/pages/VideoExportPage.jsx:152-183`; `src/pages/VideoExportPage.jsx:250`; `src/pages/VideoExportPage.jsx:346-353`; `src/lab/lib/eternalRoseAnimation.js:1759-1765`

**Existing behavior:** Quality selector shows no visual selection; HD applies `width * 0.667` / `height * 0.667` instead of 1280×720 or 720×1280.

**Recommended correction:**
1. Pass `selected={selectedQuality === key}` to each `OptionCard` in `QualitySelector`.
2. In `getExportConfig()`, use `EXPORT_RESOLUTIONS[format + '_hd']` for HD quality instead of the 0.667 downscale factor, falling back to the base resolution if the HD variant doesn't exist.
3. Ensure `selectedQuality` state updates the summary panel and export dimensions.

**Dependencies/security:** No security impact. Resolution affects output file size and encoding time.

**Regression tests:**
- Test that `QualitySelector` highlights the selected quality (Full HD or HD).
- Test that `getExportConfig()` with `quality="hd"` returns 1280×720 for landscape and 720×1280 for portrait.
- Test that `getExportConfig()` with `quality="fullhd"` returns 1920×1080 for landscape and 1080×1920 for portrait.
- Test that export dimensions match the selected quality.

---

## Issue 6 — Export settings UI has overlapping and mixed elements

**Root cause:** Confirmed (layout/sub-causes).

1. **ResolutionSelector and QualitySelector are forced into a 2-column grid** (`VideoExportPage.jsx:591-601`): `<div className="mt-5 grid gap-6 sm:grid-cols-2">`. Each `OptionCard` has `min-h-[120px]` (lines 136, 168), so on narrow screens the two cards compete for vertical space and may overlap with adjacent elements.

2. **FormatSelector is rendered after the grid** (line 602) but is a full-width component. Its two option cards use `grid grid-cols-2 gap-3` (line 211) with selection styling driven by inline `isMp4`/`!isMp4` conditions (lines 212, 222) that are computed once at module load, not reactively. The selected state does not update when the user would change format (but format isn't user-selectable — see Issue 4).

3. **The `Export Settings` card and the settings grid share the same visual hierarchy** without clear separation, making the UI feel "mixed" — resolution, quality, and format are not visually grouped as related controls.

**File:** `src/pages/VideoExportPage.jsx:591-604`; `src/pages/VideoExportPage.jsx:116-150`; `src/pages/VideoExportPage.jsx:152-183`; `src/pages/VideoExportPage.jsx:185-235`

**Existing behavior:** Settings are crammed into a 2-column grid with fixed-height cards; format selector is non-interactive and visually disconnected.

**Recommended correction:**
1. Stack the three settings (Resolution, Quality, Format) vertically in a single column, or use a responsive grid that adapts to screen width.
2. Make FormatSelector interactive (bound to state) so the selected format is visually highlighted.
3. Group settings under a single "Export Settings" card with clear visual separation between aspect ratio, quality, and format.

**Dependencies/security:** No security impact. UI/UX only.

**Regression tests:**
- Test that settings render without overlapping on mobile viewport widths (snapshot/DOM test).
- Test that FormatSelector selected state updates when format changes.
- Test that ResolutionSelector, QualitySelector, and FormatSelector are all within the same settings card.

---

## Issue 7 — Portrait video stretches text and affects rose proportions

**Root cause:** Hypothesis (partially confirmed).

1. **HUD text scaling in portrait.** `eternalRoseAnimation.js:drawHud()` (line 691) handles portrait layout (`const portrait = W < H` at line 704). The `fitFontSize` and `wrapText` functions attempt to fit text within `W * 0.86` (portrait) or `W * 0.72` (landscape). For very narrow portrait canvases (e.g. 1080×1920), `W * 0.86` = 928px, which may still be insufficient for long names/messages at readable sizes. The `css()` scaling function (line 707) uses `this.viewW` which is set in `resize()` (line 879), but `hudCanvas` dimensions are changed in `resize()` (lines 895-899) without recreating the `hudTexture` (created once at line 630 with fixed 1024×576).

2. **Rose proportions in portrait.** `applyTimeline()` (line 902) adjusts camera for portrait: `portraitScale = aspect < 1 ? Math.min(2.4, 1.55 / aspect) : 1` (line 948) and `portraitDolly` (line 951). However, the 3D rose geometry itself is not rescaled — the same scene is rendered to a taller canvas. The camera `r` (radius) is scaled, but the rose's world-space size is unchanged, which can make the rose appear stretched or too small relative to the frame.

3. **Preview iframe doesn't adapt to format.** `VideoExportPage.jsx:492-494` sets `aspectRatioClass` based on `selectedFormat`, but the iframe loads the same `eternal-rose/index.html` regardless of format parameter. The preview HTML (`public/lab-previews/eternal-rose/index.html`) does not adjust its canvas size based on URL `format` param.

**File:** `src/lab/lib/eternalRoseAnimation.js:691-868`; `src/lab/lib/eternalRoseAnimation.js:876-900`; `src/lab/lib/eternalRoseAnimation.js:947-951`; `src/pages/VideoExportPage.jsx:492-494`; `public/lab-previews/eternal-rose/index.html`

**Existing behavior:** Portrait mode reuses landscape 3D scene with camera adjustments; HUD text may overflow or be too small in narrow portrait; preview iframe uses fixed aspect.

**Recommended correction:**
1. Recreate `hudTexture` when `hudCanvas` dimensions change in `resize()` (currently texture is created once at line 630).
2. Review `fitFontSize` min sizes and wrap width for portrait to prevent text overflow.
3. Scale the rose group or adjust camera target for portrait aspect to maintain proportions.
4. Pass `format` parameter to preview iframe and adjust preview canvas size accordingly.

**Dependencies/security:** No security impact. Visual quality only.

**Regression tests:**
- Test that HUD text fits within canvas bounds for portrait aspect (1080×1920).
- Test that rose proportions are maintained (camera distance scales with aspect ratio).
- Test that preview iframe respects `format` URL parameter for portrait/square.

---

## Issue 8 — Expected 28-second duration, but generated MP4 files are significantly longer

**Root cause:** Hypothesis (code appears correct; browser timing may cause variance).

**Duration depends on wall-clock rendering time — partially.**

In the MediaRecorder path (`eternalRoseAnimation.js:1852-1947`), `requestAnimationFrame` drives the loop:

```js
const elapsedMs = now - recordingStartTime;
const expectedElapsedMs = (frameIndex / fps) * 1000;
if (elapsedMs >= expectedElapsedMs) {
  const simTime = frameIndex / fps;
  animation.seek(simTime);
  frameIndex += 1;
}
```

This is **wall-clock throttled**: `frameIndex` only increments when enough real time has elapsed. On a slow machine or backgrounded tab, `requestAnimationFrame` fires less often, but `frameIndex` still caps at `totalFrames = 840` (28s × 30fps). The encoded video should still be 28 seconds because exactly 840 frames are captured, each representing 1/30 second of simulation time.

However, there is a race: `requestAnimationFrame` on a 144Hz display fires ~every 7ms. The condition `elapsedMs >= expectedElapsedMs` may allow multiple frames to render in quick succession if the tab was backgrounded, potentially capturing frames faster than real-time. But since `simTime = frameIndex / fps` (not wall-clock), each frame still represents a fixed simulation timestamp, so the output duration should remain 28 seconds.

In the WebCodecs path (`exportVideoWebCodecs`, line 1581), `totalFrames = DURATION * fps = 840`, and `simTime = frameIndex / fps` (line 1715). The MP4 muxer assigns each sample `duration: Math.round(timescale / fps)` = 3000 timescale units (line 1145), so total duration = 840 × 3000 / 90000 = 28 seconds exactly.

**The likely root cause of "significantly longer" durations:** If `animation.seek(simTime)` is called with `simTime` values that don't align with frame boundaries, or if `requestAnimationFrame` fires and `frameIndex` increments but `simTime` exceeds `DURATION` (wrapping via `simTime % DURATION` at line 982), the animation could loop and capture duplicate frames, extending duration. The safety timeout is `DURATION * 1000 + 30000` (58 seconds), which could allow a stalled encode to run long but would reject, not extend.

**File:** `src/lab/lib/eternalRoseAnimation.js:1581-1757` (WebCodecs); `src/lab/lib/eternalRoseAnimation.js:1852-1947` (MediaRecorder); `src/lab/lib/eternalRoseAnimation.js:7` (`DURATION = 28`)

**Existing behavior:** Export targets exactly `DURATION * fps = 840` frames at 30fps = 28 seconds. Wall-clock time may exceed 28s on slow machines but encoded duration should be 28s.

**Recommended correction:**
1. Add explicit duration validation: after muxing, probe the output blob duration (e.g., via `MediaRecorder` or `ffprobe`-equivalent) and reject if outside 28s ± 0.5s.
2. Ensure `simTime` never exceeds `DURATION` during export (clamp at `DURATION`).
3. Use `performance.now()`-based frame scheduling rather than `requestAnimationFrame` alone for deterministic timing.

**Dependencies/security:** No security impact. `ffprobe` path referenced in environment notes (`C:\...\ffprobe.exe`) is a local tool, not part of the application.

**Regression tests:**
- Test that `exportVideoWebCodecs` produces exactly `DURATION * fps` frames.
- Test that MP4 muxer track duration = `sampleCount * (timescale / fps)` = 28 seconds at timescale 90000.
- Test that `simTime` is clamped to `[0, DURATION]` during export.
- Test that `onProgress` reaches 100% at exactly 28 seconds of simulation time.

---

## Issue 9 — GL_INVALID_VALUE: glCopySubTextureCHROMIUM: Offset overflows texture dimensions

**Root cause:** Hypothesis (high confidence).

`glCopySubTextureCHROMIUM` is a Chromium WebGL extension for copying between textures. The error "Offset overflows texture dimensions" occurs when a copy region exceeds source or destination texture bounds. The application does not call this directly — it is triggered by Three.js internal operations or the browser during canvas operations.

Most likely sources in `eternalRoseAnimation.js`:

1. **HUD texture not recreated on resize.** `createHUD()` (line 625) creates `hudCanvas` at fixed 1024×576 and `hudTexture = new THREE.CanvasTexture(this.hudCanvas)` (line 630). `resize()` (lines 876-900) changes `hudCanvas.width`/`hudCanvas.height` to different values (targetW/targetH based on aspect), but `hudTexture` is never recreated — only `needsUpdate = true` is set in `drawHud()` (line 867). A CanvasTexture with mismatched canvas/texture dimensions can trigger copy overflow errors.

2. **PMREM environment map dimension mismatch.** `createEnvironment()` (line 312) creates a 512×256 canvas, generates a `CanvasTexture`, and runs it through `PMREMGenerator.fromEquirectangular()` (line 338). If the renderer size changes (via `resize()` at line 881), the PMREM-generated environment map cubemap faces may not match, causing `glCopySubTextureCHROMIUM` overflow during environment map filtering.

3. **Canvas texture size vs renderer size.** Multiple `CanvasTexture` instances (glow texture 64×64, heart texture 256×256) are created at fixed sizes. If the renderer renders at a different size, texture copy operations may overflow.

**File:** `src/lab/lib/eternalRoseAnimation.js:312-341` (environment); `src/lab/lib/eternalRoseAnimation.js:625-639` (HUD texture); `src/lab/lib/eternalRoseAnimation.js:876-900` (resize)

**Existing behavior:** WebGL `GL_INVALID_VALUE` errors during render, potentially causing dropped frames or failed export on Chromium-based browsers.

**Recommended correction:**
1. Recreate `hudTexture` when `hudCanvas` dimensions change in `resize()` (dispose old texture, create new `CanvasTexture`).
2. Regenerate PMREM environment map or ensure cubemap face sizes match renderer dimensions after resize.
3. Wrap `renderer.render()` in `try/catch` to isolate WebGL errors without crashing the export loop.
4. Log WebGL errors via `gl.getError()` after each render during development.

**Dependencies/security:** No security impact. WebGL error isolation prevents export failures.

**Regression tests:**
- Test that `resize()` recreates `hudTexture` when canvas dimensions change.
- Test that renderer.render does not throw on aspect ratio changes (landscape ↔ portrait).
- Test that WebGL errors are caught and logged without crashing the animation loop.

---

## Issue 10 — AdSense CSP frame-src blocks ep2.adtrafficquality.google and www.google.com

**Root cause:** Confirmed.

`vercel.json:16` CSP header. The `frame-src` directive includes:
```
frame-src 'self' https://checkout.cashfree.com https://payments.cashfree.com https://googleads.g.doubleclick.net https://sdk.cashfree.com https://sandbox.cashfree.com;
```

It does **NOT** include:
- `https://ep2.adtrafficquality.google` (AdSense traffic quality frame)
- `https://www.google.com` (AdSense frame)

Note that `script-src` and `script-src-elem` *do* include `https://ep2.adtrafficquality.google`, and `connect-src` includes `https://ep1.adtrafficquality.google` (ep1, not ep2). But `frame-src` is missing both ep2 and www.google.com.

**File:** `vercel.json:16`

**Existing behavior:** AdSense frame requests to `ep2.adtrafficquality.google` and `www.google.com` are blocked by CSP, causing AdSense ads to fail to render or report errors.

**Recommended correction:** Add both origins to `frame-src` in `vercel.json`:
```
frame-src 'self' https://checkout.cashfree.com https://payments.cashfree.com https://googleads.g.doubleclick.net https://sdk.cashfree.com https://sandbox.cashfree.com https://ep2.adtrafficquality.google https://www.google.com;
```

**Dependencies/security:** Adding AdSense frame origins is necessary for ad rendering. No security weakening — these are Google-owned domains already trusted in `script-src` and `connect-src`.

**Regression tests:**
- CSP test: assert `frame-src` contains `https://ep2.adtrafficquality.google`.
- CSP test: assert `frame-src` contains `https://www.google.com`.
- Existing `scripts/csp.test.mjs` should be extended with these assertions.

---

## Issue 11 — Same-origin iframe uses both allow-scripts and allow-same-origin

**Root cause:** Confirmed.

`src/pages/VideoExportPage.jsx:530`:
```jsx
sandbox='allow-scripts allow-same-origin'
```

On a same-origin iframe, `allow-same-origin` removes the origin isolation that sandboxing provides. Combined with `allow-scripts`, the iframe can access the parent's DOM, cookies, and localStorage — effectively escaping the sandbox.

`GiftPage.jsx:171` and `ProductDetails.jsx:547` correctly use only `sandbox='allow-scripts'` (no `allow-same-origin`).

**File:** `src/pages/VideoExportPage.jsx:530`

**Existing behavior:** Video export preview iframe has both `allow-scripts` and `allow-same-origin`, reducing sandbox security on same-origin iframe.

**Recommended correction:** Remove `allow-same-origin` from `VideoExportPage.jsx:530`, keeping only `sandbox='allow-scripts'` to match `GiftPage` and `ProductDetails`.

**Dependencies/security:** Security improvement — removes same-origin escape hatch from sandboxed iframe. No functional impact expected (the preview iframe only needs scripts to run Three.js animation).

**Regression tests:**
- Test that VideoExportPage iframe sandbox attribute is exactly `allow-scripts` (no `allow-same-origin`).
- DOM snapshot test for iframe sandbox attribute.

---

## Issue 12 — Cashfree PAYMENT_SUCCESS_WEBHOOK appears three times for same order with duplicate:false

**Root cause:** Confirmed (production missing duplicate detection).

In `api/lab/webhook.js:53`:
```js
...(isProductionEnv(env) ? {} : { eventTracker: getEventTracker() }),
```

The `eventTracker` (in-memory duplicate detection via `Set`) is **only created in non-production**. In production, `eventTracker` is `null`.

In `api/_lib/cashfreeWebhook.js:111-116`:
```js
let duplicate = false;
if (eventTracker) {
  const fingerprint = eventTracker.fingerprint(raw);
  duplicate = eventTracker.has(fingerprint);
  eventTracker.add(fingerprint);
}
```

When `eventTracker` is null (production), `duplicate` is always `false`, even for Cashfree webhook retries. Cashfree retries webhooks up to 3 times if the server response is slow or non-2xx, causing the same `PAYMENT_SUCCESS_WEBHOOK` to arrive multiple times, each with `duplicate: false`.

Additionally, serverless functions (Vercel) are stateless — even in non-production, the in-memory `Set` is lost between invocations, so duplicate detection only works within a single function invocation, not across retries.

**File:** `api/lab/webhook.js:53`; `api/_lib/cashfreeWebhook.js:111-116,164`

**Existing behavior:** Production webhook handler has no duplicate detection. Cashfree retries are processed as new events with `duplicate: false`. The webhook handler calls `verificationService.verify()` (read-only) and returns `ok: true` — actual side effects (granting download access) happen in the verify endpoint, not the webhook, so duplicate webhooks do not directly cause duplicate side effects *unless* the verification service has side effects on repeated calls.

**Recommended correction:**
1. Remove the `isProductionEnv` conditional so `eventTracker` is always created (helps within a single invocation).
2. For cross-invocation duplicate detection in serverless, use idempotency: track processed webhook fingerprints in the existing purchase proof / verification infrastructure (e.g., record processed `jti` from the webhook payload, or use Cashfree's `x-webhook-timestamp` + order ID as an idempotency key).
3. Ensure the webhook handler is fully idempotent — `verificationService.verify()` must be read-only and safe to call multiple times for the same order.
4. Return `duplicate: true` in the response body when a retry is detected, so clients can ignore retries.

**Dependencies/security:** No new database/external service permitted. Use existing infrastructure (purchase proof tokens, verification service) for idempotency. No secrets exposed. Webhook signature verification already prevents spoofing.

**Regression tests:**
- Test that webhook handler returns `duplicate: true` for repeated identical payloads (non-production, same invocation).
- Test that webhook handler is idempotent — calling `verify()` twice for the same order does not change the outcome.
- Test that `duplicate` flag is `false` for first delivery, `true` for retries.
- Test that invalid signatures return 401 regardless of delivery count.

---

## Specific Determinations

| Question | Determination | Evidence |
|----------|--------------|----------|
| Does export duration depend on wall-clock rendering time? | **Partially yes.** MediaRecorder path is wall-clock throttled via `requestAnimationFrame` + `elapsedMs >= expectedElapsedMs`. Frame count is capped at 840 (28s × 30fps), so encoded duration should be 28s regardless of wall-clock slowness. But on high-refresh displays or backgrounded tabs, timing variance can cause frame duplication/drops. | `eternalRoseAnimation.js:1852-1947`, `1715-1720` |
| Do MP4 and WebM selections actually control the encoder and muxer? | **No.** Format is auto-detected via `MediaRecorder.isTypeSupported()`; UI cards are non-interactive; no user-selectable format state. WebM only works as H.264 fallback. | `VideoExportPage.jsx:185-235`, `eternalRoseAnimation.js:1581-1757` |
| Do resolution changes update camera, canvas, render targets and encoder together? | **Partially.** Canvas size, camera aspect, and HUD canvas are updated in `resize()`, but `hudTexture` is not recreated when HUD canvas dimensions change. `QualitySelector` doesn't bind to `selectedQuality` state. HD uses manual 0.667 downscale instead of dedicated HD resolution entries. | `eternalRoseAnimation.js:876-900`, `625-639`; `VideoExportPage.jsx:152-183,346-353` |
| Do WebGL errors originate from mismatched texture dimensions? | **Likely.** `hudTexture` created once at 1024×576 but `resize()` changes `hudCanvas` dimensions without recreating the texture. PMREM environment map from 512×256 canvas may mismatch after renderer resize. | `eternalRoseAnimation.js:312-341`, `625-639`, `876-900` |
| Is Open Graph metadata available in initial server-rendered HTML? | **No.** OG tags are added client-side via `applyProductSeo()` (React useEffect). Initial HTML is the generic SPA shell (`index.html`). Gift pages have no OG tags at all. | `seo.js:128-160`; `GiftPage.jsx:26-33` |
| Are secure short links possible using existing persistent infrastructure? | **No — no short URL infrastructure exists.** Gift URLs contain signed JWT-like tokens. No `shortUrl`, `shorten`, or redirect mapping found in `src/` or `api/`. | grep across `src/` and `api/` |
| Do duplicate webhook deliveries cause actual side effects? | **No direct side effects.** Webhook handler calls read-only `verificationService.verify()` and returns `ok: true`. Side effects (granting access) occur in the verify endpoint. But `duplicate: false` in production means clients cannot distinguish retries, and repeated `verify()` calls could have side effects if the verification service is not idempotent. | `api/_lib/cashfreeWebhook.js:123-133`, `api/lab/webhook.js:42-60` |

---

## Prioritized Implementation Plan

### Phase 02 — Critical Fixes (WebGL, Duration, WhatsApp, CSP)

1. **Fix WebGL texture dimension mismatch** — Recreate `hudTexture` in `resize()` when HUD canvas dimensions change; regenerate PMREM environment map on renderer resize; wrap `renderer.render()` in try/catch.
2. **Fix export duration validation** — Add frame-count validation and `simTime` clamping to guarantee exactly 28-second output.
3. **Fix WhatsApp link preview** — Add phone number to `wa.me/` URL; add server-side/prerendered OG tags for gift pages; review `noindex` impact on crawlers.
4. **Fix CSP frame-src** — Add `ep2.adtrafficquality.google` and `www.google.com` to `frame-src` in `vercel.json`.
5. **Fix iframe sandbox** — Remove `allow-same-origin` from `VideoExportPage.jsx:530`.

### Phase 03 — Export Settings & Format (WebM, HD, UI)

1. **Add user-selectable format** — MP4/WebM bound to state, passed to `exportVideo()`.
2. **Fix quality selector** — Bind `selected` to `selectedQuality` state; use dedicated HD resolution entries (`landscape_hd`, `portrait_hd`) instead of manual 0.667 downscale.
3. **Fix settings UI layout** — Stack settings vertically or use responsive grid; make FormatSelector interactive.
4. **Fix portrait video** — Recreate HUD texture on resize; adjust HUD text fitting for narrow portrait; scale rose/camera for portrait proportions; pass `format` param to preview iframe.

### Phase 04 — Gift Links & Webhook

1. **Implement short gift URLs** — Short-code redirect using existing infrastructure (no new database/external service).
2. **Fix webhook duplicate detection** — Enable `eventTracker` in production; add cross-invocation idempotency using existing purchase proof infrastructure; return `duplicate` flag in response.
3. **Clean up gift page** — Remove "About this gift" technical details section.

### Phase 05 — Regression Testing & Verification

1. Add tests for all fixes listed above.
2. Run full test suite (`npm run test:lab`), lint (`npm run lint`), and build (`npm run build`).
3. Verify production deployment headers (CSP, cache) and preview asset loading.

---

## Restrictions Observed

- No application files were modified during this audit.
- No dependencies were installed.
- No database or external service was introduced.
- No pricing was changed (₹5 Share Gift, ₹10 Download Video, ₹29 Download Source Code preserved).
- No payment credentials or environment variables were changed.
- No live payments were enabled.
- No new payment orders were created.
- Customer ZIP and checksum preserved.
- Existing gift links and recovery proofs preserved.
- Earth animation and portfolio design preserved.
- No private tokens or credentials exposed.
- No commits, pushes, or deployments performed.

---

**Report saved to:** `docs/creative-lab/phase-01-audit.md`
**Next action:** Await approval before proceeding to Phase 02 implementation.