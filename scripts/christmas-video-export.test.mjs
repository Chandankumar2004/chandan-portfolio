import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const products = JSON.parse(fs.readFileSync("src/lab/data/products.json", "utf8"));
const videoPage = fs.readFileSync("src/pages/VideoExportPage.jsx", "utf8");
const previewBridge = fs.readFileSync("public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js", "utf8");
const livePreview = fs.readFileSync("src/lab/lib/livePreview.js", "utf8");

test("Christmas video entitlement is registered but checkout remains disabled", () => {
  const product = products.products.find((item) => item.id === "christmas-magic-3d");
  assert.ok(product);
  assert.equal(product.version, "1.0.1");
  assert.equal(product.purchaseDisabled, true);
  const videoOption = product.purchaseOptions.find((option) => option.id === "download_video");
  assert.equal(videoOption?.pricePaise, 1000);
  assert.equal(videoOption?.label, "Download Video");
});

test("integrated export requires server-verified video entitlement", () => {
  assert.match(videoPage, /data\?\.status === "verified"/);
  assert.match(videoPage, /data\.downloadEligible/);
  assert.match(videoPage, /data\.purchaseOption === "download_video"/);
  assert.match(videoPage, /christmas-magic-3d/);
  assert.match(videoPage, /postChristmasExportAuthorization/);
  assert.match(videoPage, /sandbox=\{isChristmasProduct \? 'allow-scripts allow-downloads'/);
});

test("export authorization bridge is origin, source and session scoped", () => {
  assert.match(previewBridge, /event\.source === window\.parent/);
  assert.match(previewBridge, /event\.origin === parentOrigin/);
  assert.match(previewBridge, /CHRISTMAS_EXPORT_AUTHORIZED/);
  assert.match(previewBridge, /clean\(event\.data\.sessionId, 128\)/);
  assert.match(previewBridge, /clean\(authorizationPayload\.authorization, 256\)/);
  assert.doesNotMatch(previewBridge, /purchaseProof|recoveryProof|accessToken|privateToken/);
});

test("authorization helpers keep proof material out of the iframe", () => {
  assert.match(livePreview, /postChristmasExportAuthorization/);
  assert.match(livePreview, /isChristmasExportAuthorizationAck/);
  const exportMessage = livePreview.match(/postChristmasExportAuthorization[\s\S]{0,900}/)?.[0] || "";
  assert.doesNotMatch(exportMessage, /purchaseProof|recoveryProof|accessToken/);
});

test("Christmas export is not unlocked by URL or localStorage alone", () => {
  assert.match(videoPage, /fetch\("\/api\/lab\/verify"/);
  assert.match(videoPage, /loadPurchaseProof\(orderId\)/);
  assert.match(videoPage, /data\?\.status === "verified"/);
});
