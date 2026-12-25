# Creative Lab — Phase 08A: Secure Short Gift URL Architecture

**Repository:** `D:/chandan-portfolio`
**Branch:** `main`
**Baseline HEAD:** `9210e61` (origin/main, up to date)
**Working tree:** Modified (uncommitted — not committed, not pushed, not deployed)
**Phase date:** 2026-12-20
**Status:** Architecture investigation complete — awaiting approval

---

## 1. Objective

Reduce the excessive length of Eternal Rose gift-sharing URLs while preserving:
- Existing gift authorization
- Personalization
- Cross-device recipient access
- WhatsApp rich previews
- Purchase recovery
- Existing gift links (`/lab/gift/:token`)
- Payment verification
- Privacy and security

Desired URL structure: `/g/:shortCode`

This is an **architecture investigation only**. No source implementation, no new token format, no storage system, no environment changes, no deployment.

---

## 2. Existing Token Architecture

### 2.1 Token structure

Source: `api/_lib/purchaseProof.js`

The gift token (share-gift proof) is a JWT-like stateless signed token with two segments separated by `.`:

```
<payloadSegment>.<signature>
```

- **payloadSegment**: `base64url(JSON.stringify(payload))`
- **signature**: `base64url(HMAC-SHA256(purchaseProofSecret, payloadSegment))`

Verification recomputes the HMAC and compares with `timingSafeEqual`, then parses the JSON payload.

### 2.2 Payload fields (share-gift purpose)

| Field | Type | Notes |
|-------|------|-------|
| `v` | number | Schema version, always `1` |
| `purpose` | string | `"share-gift"` |
| `websiteId` | string | `"creative-lab"` |
| `orderId` | string | Order identifier from Cashfree/mock |
| `productId` | string | `"eternal-rose"` |
| `version` | string | Product version, e.g. `"2.0.1"` |
| `amountPaise` | number | `500` (₹5) |
| `currency` | string | `"INR"` |
| `purchaseOption` | string | `"share_gift"` |
| `personalizationHash` | string | 16-char hex SHA-256 of personalization, or `"none"` |
| `iat` | number | Issued-at Unix timestamp (seconds) |
| `exp` | number | Expiry Unix timestamp (seconds), iat + 90 days |
| `jti` | string | 24-char hex (12 random bytes, `randomBytes(12).toString('hex')`) |
| `personalizationEnc` | string | Optional, present only when personalization provided |

### 2.3 Personalization encryption (`personalizationEnc`)

When personalization is provided, it is AES-256-GCM encrypted:
- Key: `HMAC-SHA256(secret, "personalization-encryption")` (32-byte derived key)
- IV: 12 random bytes (`randomBytes(12)`)
- Ciphertext: AES-256-GCM encrypt of JSON `personalization`
- Auth tag: 16 bytes (GCM)
- Serialization: `base64(iv || ciphertext || authTag)` then `base64url`

Personalization fields (validated in `api/lab/checkout.js` `validateCheckoutBody`):
| Field | Max length |
|-------|-----------|
| `recipientName` | 40 chars |
| `senderName` | 40 chars |
| `message` | 220 chars |
| `colorPreset` | free string (default `"crimson"`) |

### 2.4 Token TTL and expiry

- `SHARE_GIFT_PROOF_TTL_MS` = 90 days
- Order ID TTL: `DEFAULT_ORDER_TTL_MS` = 30 minutes (pending order window)
- Recovery proof TTL: 365 days
- Purchase proof TTL: 30 days

### 2.5 Order ID format

Source: `api/_lib/paymentOrders.js` `generateOrderId`

Format: `{prefix}-{YYYYMMDD}-{timeBase36}-{randomHex}`

Example: `CL-20261220-1A2B3C-DE4F5A` (25 chars, max 45 enforced)
- Prefix: `CL` (configured in `paymentWebsites.js`)
- Date: UTC `YYYYMMDD`
- Time: `Date.now().toString(36).toUpperCase()`
- Random: 6 bytes hex uppercase = 12 chars

### 2.6 Verification flow (`api/lab/share/verify.js`)

1. Client POSTs token to `/api/lab/share/verify`
2. Server extracts `orderId` from unsigned payload segment (base64url decode + JSON.parse)
3. Calls `verifyShareGiftProof(secret, token, websiteId, orderId)` — verifies HMAC signature, checks purpose/websiteId/orderId/iat/exp
4. Decrypts `personalizationEnc` if present → populates `recipientName`, `senderName`, `message`, `colorPreset`
5. Calls Cashfree verification service to confirm order is paid and not refunded (`source: "recovery"`)
6. Returns gift details including personalization

### 2.7 Gift page flow (`src/pages/GiftPage.jsx`)

- Reads `:token` from URL params via `useParams`
- POSTs token to `/api/lab/share/verify`
- On success, renders gift with personalization in the preview iframe
- Share URL built as `${window.location.origin}/lab/gift/${shareProof}` (LabReturn.jsx line 235, 860)

### 2.8 Existing gift URL in UI

- `LabReturn.jsx:235`: `giftUrl = shareProof ? ${window.location.origin}/lab/gift/${shareProof} : ""`
- `LabReturn.jsx:860`: `copyGiftLink` copies `${window.location.origin}/lab/gift/${shareProof}`
- `LabReturn.jsx:960`: `onOpen` navigates to `/lab/gift/${shareProof}`

---

## 3. Confirmed Root Cause of Long URLs

The gift URL is long because the **entire signed payload (including AES-256-GCM encrypted personalization) is embedded in the URL path segment**. The token is self-contained and stateless — no server-side lookup table exists.

Measured token sizes with order ID `CL-20261220-1A2B3C-DE4F5A` (25 chars) and origin `https://chandan-portfolio-tau.vercel.app` (41 chars):

| Personalization scenario | Payload JSON | Token | Full URL (`/lab/gift/`) | Proposed URL (`/g/`) |
|--------------------------|-------------|-------|------------------------|---------------------|
| No personalization | 301 bytes | 446 chars | 496 chars | 489 chars |
| Short names (Ravi/Priya) | 525 bytes | 744 chars | 794 chars | 787 chars |
| Average message | 549 bytes | 776 chars | 826 chars | 819 chars |
| Long message (220 chars) | 821 bytes | 1,139 chars | 1,189 chars | 1,182 chars |
| Multiline message | 537 bytes | 760 chars | 810 chars | 803 chars |
| Unicode Hindi | 645 bytes | 904 chars | 954 chars | 947 chars |

**Key insight:** Switching from `/lab/gift/` to `/g/` saves only **7 characters** (path prefix difference). The dominant size driver is the encrypted personalization payload (`personalizationEnc`), which grows with message length. The HMAC signature adds a fixed 43 chars. The `jti` adds 24 chars.

**The path-prefix change alone is insufficient** for meaningful URL shortening. Meaningful reduction requires either:
1. Removing/compressing the encrypted personalization from the token (database-backed lookup), or
2. Using short random codes that map to stored tokens (database-backed mapping).

Both require server-side storage, which conflicts with the "no database" constraint.

---

## 4. Database-Free Compression Investigation

Evaluated techniques for reducing token size without server-side storage:

### 4.1 Compact versioned binary payloads

Replacing JSON with a binary encoding (CBOR, MessagePack, or custom binary) would reduce payload segment size by removing structural overhead (quotes, colons, commas, field names).

**Estimated savings:** ~30–40% on payload JSON for no-personalization case; less for personalization-heavy tokens since the encrypted blob dominates.

**Blocker:** This changes the token format, breaking all existing gift links. Requires backward compatibility layer (dual-format support) and a format version field. **Not implementable without approval** (Phase 08A is investigation only).

### 4.2 Short field identifiers

Replacing long field names (`personalizationEnc`, `purchaseOption`, `personalizationHash`, `websiteId`, `amountPaise`) with 1–2 char codes (`pe`, `po`, `ph`, `wid`, `amt`).

**Estimated savings:** ~40–60 bytes on the unpadded JSON. Marginal relative to total token size.

### 4.3 Removal of safely derivable redundant fields

| Field | Derivable from? | Safe to remove? |
|-------|-----------------|-----------------|
| `v` | Schema implied by format version | No — needed for format migration |
| `websiteId` | Known from deployment context | Yes, but only single-website deployment |
| `currency` | Always `"INR"` for this product | Yes, minor savings |
| `amountPaise` | Derivable from `productId` + `purchaseOption` via catalogue | Yes, but requires catalogue lookup at verify time |
| `productId` | Known from gift flow context | No — needed for product gating |
| `version` | Known from catalogue | Could be inferred, but useful for product changes |

**Estimated savings:** ~30–50 bytes. Marginal.

### 4.4 Compression before encryption

Applying DEFLATE/gzip to the personalization JSON before AES-256-GCM encryption.

**Privacy risk (CRITICAL):** Compressing attacker-controlled input (personalization: names, messages) together with secret information (encryption key-derived structures) creates **side-channel vulnerabilities** (e.g., BREACH-style attacks). An attacker who can influence personalization content and observe encrypted output length could infer secret-dependent data.

**Verdict:** Do not compress attacker-controlled personalization with encryption. Rejected.

### 4.5 Compact base64url encoding

Already used. No further savings available without changing encoding alphabet (not URL-safe).

### 4.6 Authenticated encryption

Already uses AES-256-GCM (authenticated encryption with associated data implicitly bound via HMAC over the whole payload segment). No weakening permitted.

### 4.7 Truncation of auth tags/signatures

**Explicitly prohibited** by the task. HMAC-SHA256 (43 chars base64url) and GCM auth tag (16 bytes) must remain full-length.

### 4.8 Predictable nonces

**Explicitly prohibited.** IV is `randomBytes(12)` per encryption.

### 4.9 Decompression resource limits

Not applicable — no compression in current design.

### 4.10 Conclusion on database-free compression

**No meaningful size reduction is possible without either:**
- Breaking backward compatibility (new binary format), or
- Introducing server-side storage (short-code → token mapping), or
- Removing personalization from the token (privacy degradation or lookup required)

The path-prefix change (`/lab/gift/` → `/g/`) saves only 7 characters and is not worth a separate deployment without a storage-backed short-code system.

---

## 5. Genuine Short-Code Alternatives

### Option A: Existing database-free architecture (stateless signed token)

| Criterion | Assessment |
|-----------|-----------|
| Expected URL length | 496–1,189 chars (measured above) |
| Persistent storage | None — fully stateless |
| Cost | $0 additional |
| Expiration handling | Token self-expires via `exp` field (90 days) |
| Revocation | None — token valid until expiry; recovery requires gateway re-verification |
| Collision handling | N/A — no random short codes; `jti` prevents replay but not needed for lookup |
| Privacy | Personalization encrypted in token; no server storage of personal data |
| Availability | Fully independent — no external dependency |
| Migration | None required — existing links work indefinitely |
| Operational complexity | Lowest — already implemented |

**Verdict:** Current architecture is correct for a database-free system. URL length is inherent to stateless self-contained tokens.

### Option B: Persistent key-value mapping (Vercel-compatible storage)

Replace the self-contained token with a short random code (e.g., 8–12 chars) that maps server-side to the full signed token + personalization.

| Criterion | Assessment |
|-----------|-----------|
| Expected URL length | `https://origin/g/<8-12 chars>` ≈ 55–60 chars |
| Persistent storage | Required — KV store mapping shortCode → {token, personalization, expiry} |
| Cost | Vercel KV (paid tier for production) or equivalent; ~$25/month |
| Expiration handling | TTL on KV entries (90 days to match gift expiry) |
| Revocation | Possible — delete KV entry to invalidate gift link |
| Collision handling | Random code + retry on collision; or incrementing counter |
| Privacy | Personalization stored server-side — requires encryption at rest and strict access control |
| Availability | Dependent on KV service uptime; gift links fail if store unavailable |
| Migration | Existing `/lab/gift/:token` links must continue working (dual routing) |
| Operational complexity | High — new infrastructure, backup, rotation, incident response |

**Restriction check:** Task says "No database creation" and "No external service registration" for this phase. Option B is documented for comparison only, not implementable in Phase 08A.

### Option C: Cashfree order metadata

Storing a short-code → order mapping in Cashfree order metadata/tags.

| Criterion | Assessment |
|-----------|-----------|
| Expected URL length | `https://origin/g/<8-12 chars>` ≈ 55–60 chars |
| Persistent storage | Cashfree order records (existing) |
| Cost | $0 additional (uses existing Cashfree integration) |
| Expiration handling | Tied to order lifecycle; gift expiry separate |
| Revocation | Via Cashfree order cancellation/refund |
| Collision handling | Cashfree order ID is unique; short code derived or stored in tags |
| Privacy | **CRITICAL:** Task prohibits storing private personalization or purchase credentials in Cashfree metadata without explicit approval. Order tags are visible in payment logs/webhooks. |
| Availability | Dependent on Cashfree API availability at gift-open time |
| Migration | Existing gift links unaffected; new short codes require Cashfree API calls |
| Operational complexity | Medium — couples gift system to payment provider lifecycle |

**Restriction check:** Explicitly prohibited: "Do not store private personalization or purchase credentials in Cashfree metadata without explicit approval." Documented for comparison only.

### Option D: External URL shorteners (comparison only)

| Criterion | Assessment |
|-----------|-----------|
| Expected URL length | `https://short.domain/<6-8 chars>` ≈ 35–45 chars |
| Persistent storage | Third-party service |
| Cost | Free tiers available; paid for custom domains |
| Expiration handling | Third-party policy; may not align with 90-day gift expiry |
| Revocation | Dependent on third-party API |
| Collision handling | Third-party managed |
| Privacy | **High risk** — third party sees full gift URL including token; token leakage via shortener logs |
| Availability | Third-party dependency; service changes can break all gift links |
| Migration | Existing links unaffected; new links use shortener |
| Operational complexity | Low to implement, high operational risk |

**Restriction check:** Explicitly prohibited: "No external URL shortening service." Documented for comparison only.

---

## 6. Security and Privacy Analysis

### 6.1 Minimum secure entropy for random short codes

If a short-code mapping system (Option B) were adopted:

| Code length | Entropy (base62) | Collision probability (1M codes) | Guessing resistance |
|-------------|-----------------|---------------------------------|---------------------|
| 6 chars | ~35.7 bits | ~0.03% | Weak — brute-forceable |
| 8 chars | ~47.6 bits | ~0.0005% | Moderate |
| 10 chars | ~59.5 bits | negligible | Strong |
| 12 chars | ~71.4 bits | negligible | Very strong |

**Recommendation:** Minimum 10–12 chars for gift short codes if database-backed. Collision resistance (preventing accidental duplicates) and guessing resistance (preventing unauthorized enumeration) are distinct properties — 12 chars provides both.

### 6.2 Security requirements for short gift links

A short gift link must NOT:
- ✅ Authorize access using only an order ID (current design requires signed token + gateway verification)
- ✅ Expose customer names or messages (current design encrypts personalization)
- ✅ Expose recovery proofs (separate token, never in gift URL)
- ✅ Expose purchase proofs (share proof is purpose-bound, cannot unlock downloads)
- ✅ Permit predictable enumeration (random `jti` and encrypted payload)
- ✅ Unlock video downloads (share_gift purpose ≠ download_video)
- ✅ Unlock source-code downloads (share_gift purpose ≠ download_source)
- ✅ Bypass payment verification (gateway re-verification required at `/api/lab/share/verify`)
- ✅ Extend existing gift expiry without authorization (token `exp` is signed; recovery re-verifies with gateway)

### 6.3 Limitations of fixed-length stateless tokens

- Token size grows linearly with personalization length (encrypted blob)
- No revocation — compromised gift link valid until expiry
- No server-side audit of gift link access (other than verify endpoint logs)
- URL length visible in browser history, referrer headers (mitigated by `Referrer-Policy: no-referrer` on gift.html)

---

## 7. Backward Compatibility Plan

Any `/g/:shortCode` architecture must preserve:

| Requirement | How preserved |
|-------------|---------------|
| Existing `/lab/gift/:token` URLs | Keep vercel.json rewrite for `/lab/gift/:token` → `/gift.html`; add `/g/:code` rewrite → `/gift.html` (or resolve short code to token then serve) |
| Previously purchased gifts | Existing share-gift proofs remain valid; no token re-issuance needed |
| Existing recovery receipts | Recovery proof format unchanged |
| Existing token expiration (90 days) | Token `exp` field unchanged |
| Existing recipient verification | `/api/lab/share/verify` unchanged |
| Existing WhatsApp metadata HTML shell | `gift.html` unchanged; serves generic OG metadata |

### `/g/:token` vs current `/gift.html` rewrite

The current vercel.json has:
```json
{ "source": "/lab/gift/:token", "destination": "/gift.html" }
```

Adding `/g/:token`:
```json
{ "source": "/g/:token", "destination": "/gift.html" }
```

The React Router reads `:token` from `useParams()`. If the URL is `/g/:token`, React Router would need to recognize this route. Currently `GiftPage` is presumably mounted at `/lab/gift/:token`. A `/g/:token` route would require either:
1. Adding a new route in the React app for `/g/:token`, or
2. Server-side rewriting `/g/:token` to `/lab/gift/:token` before client-side routing (but vercel rewrites change the destination, not the URL the browser sees — the browser still shows `/g/:token`).

**Critical issue:** If vercel rewrites `/g/:token` → `/gift.html`, the browser URL stays `/g/:token`, but the React app needs a route matching `/g/:token` to mount `GiftPage`. The current app only mounts `GiftPage` at `/lab/gift/:token`. This requires frontend routing changes.

Alternative: Rewrite `/g/:token` → `/lab/gift/:token` (server-side URL rewrite, browser sees `/g/:token`, server internally maps to lab route). But Vercel rewrites serve the destination file; they don't internally redirect for client-side React Router. The browser URL remains `/g/:token`, and React Router won't match it unless configured.

**Conclusion:** `/g/:token` support requires React Router route addition OR accepting that `/g/:token` serves `gift.html` but the React app must handle the `/g/` path. This is an implementation detail for Phase 08B.

---

## 8. Phase 07B Follow-up: og-gift-preview.png Inspection

**Technical verification (no visual inspection possible — no image input support):**

| Property | Value | Assessment |
|----------|-------|------------|
| File | `public/og-gift-preview.png` | Exists |
| Dimensions | 1200 × 630 | ✅ Meets preferred size |
| Format | PNG, 8-bit, RGB (color type 2) | ✅ Broad social preview compatibility |
| File size | 4,115 bytes (4.0 KB) | ✅ Well below 300 KB target |
| PNG signature | Valid (`89 50 4E 47`) | ✅ Valid PNG |
| Metadata chunks | None (no tEXt/zTXt/iTXt) | ✅ No private data embedded |
| MIME type | `image/png` | ✅ Correct |

**Visual quality concerns (cannot confirm — no image rendering capability):**
- Cannot verify "glowing rose", "dark violet background", "elegant lighting and particles" claims
- Cannot verify "no stretching" or "premium romantic appearance"
- Cannot confirm the image is actually an Eternal Rose render vs. placeholder

**Recommendation:** The file should be visually inspected by a human or via automated image analysis before production use. Do not redesign in Phase 08A (out of scope). Record this as a pending quality gate.

---

## 9. Cost Comparison

| Option | Setup cost | Monthly cost | Storage | External dependency |
|--------|-----------|--------------|---------|-------------------|
| A: Existing (stateless) | $0 | $0 | None | None |
| B: Vercel KV short-code | Development time | ~$25+ | KV entries | Vercel KV |
| C: Cashfree metadata | Development time | $0 (existing) | Cashfree tags | Cashfree API |
| D: External shortener | Low | Free–paid | Third-party | Shortener service |

**Recommended:** Option A for Phase 08A (no cost, no new dependencies, preserves all existing functionality). Options B–D require explicit approval and are out of scope for this phase.

---

## 10. Recommended Approach

**Do not implement short URLs in Phase 08A.** The investigation concludes:

1. **Path-prefix-only shortening** (`/lab/gift/` → `/g/`) saves only 7 characters and requires frontend routing changes for `/g/:token` to work with React Router.

2. **Meaningful shortening** requires either:
   - Database-backed short-code → token mapping (Option B), or
   - Removing personalization from the token and looking it up server-side (privacy/storage trade-off),
   both of which are prohibited in Phase 08A ("No database creation", "Architecture investigation only").

3. **Database-free compression** offers marginal savings (30–60 bytes) but breaks backward compatibility and requires a new token format.

**Recommended path forward (for a future Phase 08B, if approved):**
1. Add `/g/:shortCode` route to React Router (mount GiftPage)
2. Implement Vercel KV or equivalent short-code → token mapping
3. Keep `/lab/gift/:token` working indefinitely for backward compatibility
4. Short codes: 12+ chars base62, random, with collision retry
5. Store only the signed token (not personalization) in KV; personalization remains encrypted in the token

---

## 11. Implementation File Plan (for future Phase 08B, not implemented now)

If approved, the following files would be touched:

| File | Change |
|------|--------|
| `vercel.json` | Add `{ "source": "/g/:code", "destination": "/gift.html" }` rewrite before catch-all |
| `src/App.jsx` or route config | Add `/g/:code` route mounting `GiftPage` |
| `api/_lib/purchaseProof.js` | Possibly add short-code issuance/lookup helpers |
| `api/lab/share/verify.js` | Accept short code, resolve to token, then verify |
| `src/pages/LabReturn.jsx` | Optionally generate `/g/:code` short URL alongside `/lab/gift/:token` |
| `scripts/generate-gift-html.mjs` | No change needed (gift.html is route-agnostic) |
| `scripts/gift-html.test.mjs` | No change needed |

No new dependencies, no database, no environment changes.

---

## 12. Required Approval Decisions

| Decision | Options | Required for |
|----------|---------|-------------|
| Proceed to Phase 08B (short-code implementation) | Yes / No | Any URL shortening beyond path-prefix |
| Database-backed short-code store (Vercel KV or equivalent) | Yes / No | Option B |
| Cashfree metadata for short-code mapping | Yes / No | Option C (prohibited without approval) |
| External URL shortener | Yes / No | Option D (prohibited without approval) |
| New token format (binary/compact) | Yes / No | Breaks backward compatibility |
| Visual review of og-gift-preview.png | Human review needed | Production use of preview image |

---

## 13. Git Status

```
Branch: main
HEAD: 9210e61 (origin/main, up to date)

Modified files (uncommitted):
  M package.json
  M public/lab-previews/eternal-rose/app.js
  M scripts/preview-registry.test.mjs
  M src/components/lab/notifications/notificationMapper.js
  M src/lab/lib/eternalRoseAnimation.js
  M src/lab/lib/seo.js
  M src/lab/lib/videoExport.js
  M src/pages/VideoExportPage.jsx
  M vercel.json

New files (untracked):
  ?? docs/creative-lab/
  ?? scripts/fixtures/
  ?? scripts/generate-gift-html.mjs
  ?? scripts/gift-html.test.mjs
  ?? scripts/verify-gift-http.mjs
  ?? scripts/verify-video-exports.mjs
  ?? scripts/video-export-browser.mjs
  ?? scripts/video-export-stability.test.mjs
  ?? test-evidence/
  ?? test-exports/
  ?? test-results/
  ?? vite.config.js.timestamp-*.mjs

Public assets (untracked, from Phase 07B):
  ?? public/og-gift-preview.png
  ?? public/og-gift-preview.svg
```

**Not committed, not pushed, not deployed.** All existing uncommitted work preserved. No new files created during this investigation phase (only this report).

---

## 14. Remaining Limitations

- WhatsApp rich preview rendering not verified on real devices (pending approved deployment)
- og-gift-preview.png visual quality not confirmed (no image rendering capability)
- `/g/:token` React Router route not tested (frontend change required)
- No database-free compression technique achieves meaningful size reduction without breaking backward compatibility

**Stopping after architecture report. Awaiting approval before Phase 08B.**
