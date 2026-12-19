import test from "node:test";
import assert from "node:assert/strict";
import {
  PURCHASE_OPTION_META,
  friendlyOptionLabel,
  formatExpiry,
  colorPresetStyle,
  giftPreviewModel,
  orderDetailRows,
  purchaseHeading,
  purchasePrimaryAction,
  shouldShowDownloadEligibility,
  shouldShowTokenExpiry,
} from "../src/lab/lib/returnPresentation.js";

test("Share Gift uses the gift heading, gift actions, and no download controls", () => {
  assert.equal(purchaseHeading("share_gift"), "Your gift is ready!");
  assert.equal(purchasePrimaryAction("share_gift"), "Open My Gift");
  assert.equal(friendlyOptionLabel("share_gift"), "Share Gift");
  assert.equal(PURCHASE_OPTION_META.share_gift.download, false);
  assert.equal(shouldShowDownloadEligibility("share_gift"), false);
  assert.equal(shouldShowTokenExpiry("share_gift"), false);
});

test("Download Video uses the video heading and export action without source/gift entitlements", () => {
  assert.equal(purchaseHeading("download_video"), "Your video is ready to create!");
  assert.equal(purchasePrimaryAction("download_video"), "Continue to Video Export");
  assert.equal(friendlyOptionLabel("download_video"), "Download Video");
  assert.equal(shouldShowDownloadEligibility("download_video"), false);
  assert.equal(shouldShowTokenExpiry("download_video"), false);
});

test("Download Source uses the source heading, ZIP action, eligibility and token expiry", () => {
  assert.equal(purchaseHeading("download_source"), "Your source code is ready!");
  assert.equal(purchasePrimaryAction("download_source"), "Download secure ZIP");
  assert.equal(friendlyOptionLabel("download_source"), "Download Source Code");
  assert.equal(shouldShowDownloadEligibility("download_source"), true);
  assert.equal(shouldShowTokenExpiry("download_source"), true);
});

test("Unknown options fall back safely without inventing entitlements", () => {
  assert.equal(friendlyOptionLabel("mystery"), "Purchase");
  assert.equal(purchaseHeading("mystery"), "Payment verified.");
  assert.equal(shouldShowDownloadEligibility("mystery"), false);
  assert.equal(shouldShowTokenExpiry("mystery"), false);
});

test("Gift preview normalizes names, message, colour, format and experience", () => {
  const model = giftPreviewModel({
    recipientName: "My Love",
    senderName: "Chandan",
    message: "A rose that blooms forever.",
    colorPreset: "gold",
    format: "portrait",
  });
  assert.equal(model.recipient, "My Love");
  assert.equal(model.sender, "Chandan");
  assert.equal(model.message, "A rose that blooms forever.");
  assert.equal(model.colorLabel, "Golden");
  assert.equal(model.format, "Portrait");
  assert.equal(model.animation, "Live 3D animation");
  assert.equal(model.music, "No music track");
});

test("Gift preview falls back for empty personalization", () => {
  const model = giftPreviewModel({});
  assert.equal(model.recipient, "you");
  assert.equal(model.sender, "Someone");
  assert.equal(model.message, "No message added.");
  assert.equal(model.colorLabel, "Crimson");
  assert.equal(model.format, "Landscape");
});

test("Gift preview tolerates null/undefined personalization while the share proof loads", () => {
  for (const value of [null, undefined]) {
    const model = giftPreviewModel(value);
    assert.equal(model.recipient, "you");
    assert.equal(model.sender, "Someone");
    assert.equal(model.message, "No message added.");
    assert.equal(model.colorLabel, "Crimson");
    assert.equal(model.format, "Landscape");
  }
});

test("Order detail rows expose friendly labels and only relevant download information", () => {
  const rows = orderDetailRows(
    {
      orderId: "CL-TEST-1",
      product: { title: "Eternal Rose", version: "2.0.1" },
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      status: "verified",
      downloadEligible: true,
    },
    { downloadExpiresAt: "2026-12-17T21:59:09+05:30" },
  );
  const values = rows.map((row) => `${row.label}: ${row.value}`);
  assert.ok(values.some((row) => row.includes("Order ID: CL-TEST-1")));
  assert.ok(values.some((row) => row.includes("Amount: ₹5 INR")));
  assert.ok(values.some((row) => row.includes("Purchase option: Share Gift")));
  assert.ok(!values.some((row) => row.toLowerCase().includes("download eligibility")));
  assert.ok(!values.some((row) => row.toLowerCase().includes("download token expires")));
});

test("Order detail rows show source download eligibility and token expiry only for source downloads", () => {
  const rows = orderDetailRows(
    {
      orderId: "CL-TEST-2",
      product: { title: "Eternal Rose", version: "2.0.1" },
      amountPaise: 2900,
      currency: "INR",
      purchaseOption: "download_source",
      status: "verified",
      downloadEligible: true,
    },
    { downloadExpiresAt: "2026-12-17T21:59:09+05:30" },
  );
  const values = rows.map((row) => `${row.label}: ${row.value}`);
  assert.ok(values.some((row) => row.includes("Purchase option: Download Source Code")));
  assert.ok(values.some((row) => row.includes("Download eligibility: Eligible")));
  assert.ok(values.some((row) => row.includes("Download token expires: ")));
});

test("Formatting handles invalid and missing expiry values", () => {
  assert.equal(formatExpiry(""), "—");
  assert.equal(formatExpiry("not-a-date"), "—");
  assert.match(formatExpiry("2026-12-17T21:59:09+05:30"), /\d{4}/);
});

test("Color presets map to premium gradient styles with a safe default", () => {
  assert.match(colorPresetStyle("gold").background, /linear-gradient\(135deg/);
  assert.match(colorPresetStyle("unknown").background, /#7a0e26/);
});
