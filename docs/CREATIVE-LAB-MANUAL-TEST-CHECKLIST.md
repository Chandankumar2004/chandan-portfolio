# Creative Lab — Manual Browser Test Checklist (Phase 11)

Items marked **[auto]** were verified via headless Chrome / HTTP in Phase 11 and need only a spot-check.
Items marked **[manual]** could not be executed with available tooling and must be run by a human
in a real browser before Phase 12 launch. Run against `npm run dev:lab` (mock mode) unless stated.

## Viewports & layout
- [ ] **[manual]** Desktop (≥1366px): homepage hero, navbar, sections and footer render without overlap; Creative Lab grid, filters and product cards align as designed. **[auto]** DOM + content verified; screenshots captured at 1366×768.
- [ ] **[manual]** Tablet (~768px): Lab filters stack/wrap cleanly; product grid 2-column; navbar collapses appropriately. **[auto]** DOM verified at 768×1024.
- [ ] **[manual]** Mobile (~390px): single-column layout, readable type, touch targets ≥40px, no horizontal scroll. **[auto]** DOM verified at 390×844.

## Navigation & routing
- [ ] **[auto]** Refresh/direct-open each of: `/`, `/lab`, `/lab/<slug>`, `/lab/preview/<slug>`, `/lab/checkout?product=<id>`, `/lab/return?order_id=<id>`, `/legal/privacy`, unknown path (404 page).
- [ ] **[manual]** Navbar links, mobile menu open/close, footer quick links and legal links all navigate correctly; active states sensible.
- [ ] **[manual]** Browser back/forward across catalogue filters and product pages behaves sanely (scroll restoration).

## Catalogue
- [ ] **[manual]** Search filters by title/tags; category tabs, price filter and sort (price/title/newest as offered) update results; result count updates.
- [ ] **[manual]** Filter state persists in URL (`?q=&category=&price=&sort=`) and survives refresh + share-link open.
- [ ] **[manual]** Empty-results state shows when filters match nothing; clearing filters restores the full list.

## Product details & previews
- [ ] **[manual]** Details page: breadcrumb, description, technologies, licence, price/free state, related products all correct per product.
- [ ] **[auto]** All 3 registered previews render without console errors (love letter React preview; floating-hearts and aurora HTML iframes + standalone documents).
- [ ] **[manual]** Each preview is interactive: envelope opens/hearts float (love letter), canvas animates without errors (aurora), hearts animate (floating hearts). No console errors while interacting.
- [ ] **[manual]** Preview viewport switcher (desktop/tablet/mobile where present) and restart button work; fullscreen button enters/exits fullscreen on the preview stage.
- [ ] **[manual]** Products without previews show the “in progress” state instead of a broken link.

## Checkout & return (local mock)
- [ ] **[manual]** Checkout form validation: empty/invalid name, email and phone show native/visible errors; valid submit creates an order.
- [ ] **[manual]** Simulate **successful** payment → redirected to return page → “Payment verified” → automatic ZIP download starts; downloaded file opens as a valid ZIP (see below).
- [ ] **[manual]** Simulate **failed / cancelled / expire** → return page shows the matching terminal state; no download button issues a file.
- [ ] **[manual]** Simulate **pending** → return page polls and shows pending; after simulating success it flips to verified.
- [ ] **[manual]** Refund flow: simulate success, then refund → status becomes refunded; retry download is refused.
- [ ] **[manual]** Download retry: “Download again (new token)” issues a fresh token and downloads successfully; wait >15 minutes and confirm the old link behaviour (renewal still works from the return page).
- [ ] **[manual]** Return page opened in a fresh tab/session without stored authorization shows the incomplete state (order ID alone is not enough), then the recovery form.

## Purchase recovery UI
- [ ] **[manual]** In Cashfree mode (Phase 12) / by inspecting the checkout page code path: after order creation the recovery panel appears with code, **Copy** and **Download receipt (.txt)** buttons; receipt file contains order reference + code and opens as plain text.
- [ ] **[manual]** Clear site session storage (or use a private window), open the return URL, paste the recovery code from the receipt, submit → access restored and verification proceeds. Confirm the code never appears in the URL bar.
- [ ] **[manual]** Paste a wrong/altered code → clear error message, no access granted.

## Downloads & files
- [ ] **[manual]** Free product download (local test) saves a ZIP that extracts cleanly; contents match the product (README/LICENSE/sources).
- [ ] **[manual]** Paid mock ZIP extracts cleanly; `index.html` from the Aurora package runs standalone in a browser.
- [ ] **[manual]** Browser download shelf/file manager shows the expected filenames (e.g. `aurora-burst-canvas-v1.0.0.zip`).

## Keyboard & accessibility
- [ ] **[manual]** Tab through navbar, catalogue filters, cards, product actions, checkout form and return page: visible focus ring on every stop, logical order, no keyboard traps.
- [ ] **[manual]** Activate primary controls with Enter/Space only (no mouse).
- [ ] **[manual]** Screen-reader spot check (optional): headings/breadcrumbs/landmarks read sensibly; icon buttons have labels (e.g. mobile menu button announces expanded state).
- [ ] **[manual]** OS reduced-motion enabled: Lab pages animate minimally/none (MotionConfig `reducedMotion='user'`). **[auto]** Render verified under Chrome forced reduced-motion with no errors.

## Console & network
- [ ] **[auto]** No console errors or failed requests on: home, `/lab`, product, all 3 previews, legal pages (headless Chrome, prod-equivalent dev build).
- [ ] **[manual]** Repeat the console/network check on checkout and return pages during each simulation outcome above; confirm no failed asset requests (404s) anywhere.
- [ ] **[manual]** After deployment (Phase 12), confirm the CSP header does not block the Cashfree SDK script or fonts (dev server does not send the Vercel CSP header, so this is **NOT TESTED** locally).

## Portfolio regression
- [ ] **[manual]** Homepage sections (hero, about, skills, experience, works, contact) and contact links (email/phone/socials/resume) work; 3D hero renders or degrades gracefully on WebGL-less browsers.
