# Phase 6C.2 — Secure Christmas Personalized Gift Sharing

Date: 2026-12-24  
Scope: local implementation and mocked verification only. Christmas checkout
remains disabled; no real orders, database, archive, environment change,
commit, push, or deployment was performed.

## Gift workflow

The existing Creative Lab flow is reused:

1. A future `share_gift` Christmas order will be created only by the existing
   checkout service after server-side product/option/amount validation.
2. The existing payment verification service will re-check Cashfree status,
   payment amount, currency, product/version tags, and refunds.
3. The existing signed share proof will carry the website, order, product,
   version, amount, currency, `share_gift` option, expiry, and encrypted
   personalization.
4. `/api/lab/share/verify` now validates that proof against the catalogue
   option matrix and the independently re-verified paid order before returning
   recipient-safe gift data.
5. `GiftPage` selects the correct product preview. Eternal Rose continues to
   use its existing protocol; Christmas uses a bounded local bridge inside its
   isolated iframe.

## Christmas personalization schema

The accepted encrypted personalization fields are:

```text
recipientName: string, max 40 characters
senderName:    string, max 40 characters
message:       string, max 220 characters
theme:         string, max 40 characters
musicTrack:    string, max 40 characters
colorPreset:   string (existing compatibility field)
format:        string (existing compatibility field)
```

The Christmas bridge accepts only the bounded recipient, sender, message,
theme, and music fields. Supported themes are `classic`, `winter`, `romantic`,
`royal`, `family`, `santa`, `gingerbread`, and `celestial`. Photos are not
transferred or embedded in paid gift links. Persistent photo sharing remains a
documented limitation because it would require safe storage or a size-limited
encrypted transport beyond this phase.

## Authorization protections

- Share verification requires a valid signed `share_gift` proof.
- The proof must match `christmas-magic-3d`, version `1.0.0`, INR, and 500
  paise.
- The gateway verification result must independently match product, version,
  option, amount, and currency and must be paid and non-refunded.
- Eternal Rose, video, and source proofs fail the Christmas share checks.
- Invalid signatures, expired proofs, altered personalization, and malformed
  tokens fail closed.
- Purchase proofs, recovery proofs, access tokens, and payment credentials are
  never sent to the iframe or recipient URL.
- The outer gift URL remains the signed proof URL. The compact `#card=` hash is
  generated only inside the isolated iframe after authorization; it is not
  treated as payment proof and remains separate from legacy free sharing.
- The bridge checks `event.source === window.parent`, the exact parent origin
  derived from the referrer, protocol version, allowed keys, field lengths,
  control characters, supported themes, and a 4096-byte hash limit.

## Recipient experience

`GiftPage` now identifies Christmas gifts, uses Christmas-specific text and
sharing metadata, and sends the validated personalization to the standalone
preview bridge. The bridge converts it to the standalone app's existing local
card format and acknowledges the session. The iframe remains isolated and no
`allow-same-origin` or CSP weakening was added.

Copy link, native share, and WhatsApp share remain available. Invalid, expired,
tampered, unpaid, and refunded links continue to show the existing safe error
state.

## Modified files

- `api/_lib/paymentHttp.js` — bounded theme/music personalization fields.
- `api/_lib/purchaseProof.js` — encrypted proof decoding for theme/music.
- `api/_lib/creativeLabPayments.js` — personalization hash includes theme/music.
- `api/lab/share/verify.js` — exact product/version/option/amount verification.
- `src/lab/lib/livePreview.js` — Christmas bridge message helpers and checks.
- `src/pages/GiftPage.jsx` — product-aware recipient flow and messaging.
- `public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js` — isolated
  validated bridge.
- `public/lab-previews/christmas-magic-3d/index.html` — bridge script entry.
- `scripts/build-christmas-preview.ps1` — reproducibly restores the bridge after
  standalone rebuilds.
- `scripts/christmas-gift-sharing.test.mjs` — gift, Unicode, schema, origin,
  size, and secret-isolation tests.
- `package.json` — `test:christmas-gifts` script.

## Verification

- Christmas gift-sharing tests: **3 passed, 0 failed**.
- Christmas entitlement tests: **3 passed, 0 failed**.
- Full Creative Lab regression: **277 passed, 0 failed, 1 skipped**.
- Notification rendering: **15 passed, 0 failed**.
- Cache-header tests: **6 passed, 0 failed**.
- ESLint: passed.
- Production build: passed.
- `git diff --check`: passed.
- Browser bridge smoke test: acknowledged a Christmas customization message
  and produced a validated `#card=` hash with no page errors.

## Remaining blockers

`purchaseDisabled: true` remains mandatory. Checkout cannot create Christmas
orders until a later approved phase. Video export entitlement and source-code
delivery are intentionally not implemented. Photo persistence is unsupported
for secure paid gift links and must not be added by putting large or sensitive
photo data into URLs.
