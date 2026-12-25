import assert from "node:assert/strict";
import test from "node:test";
import { getPreviewSandboxFailure, isChristmasPreviewSandboxEnabled } from "../api/_lib/previewSandbox.js";
import { createCreativeLabProductResolver } from "../api/_lib/creativeLabPayments.js";
import { buildReturnUrl, buildWebhookUrl } from "../api/_lib/paymentWebsites.js";
import { issuePurchaseProof, verifyPurchaseProof } from "../api/_lib/purchaseProof.js";
import { issueDownloadToken, verifyDownloadToken } from "../api/_lib/downloadTokens.js";
import { computeWebhookSignature, verifyWebhookSignature } from "../api/_lib/cashfreeWebhook.js";

const valid = {
  VERCEL_ENV: "preview",
  LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED: "true",
  CASHFREE_ENV: "sandbox",
  LAB_PAYMENT_MODE: "cashfree",
  LAB_PAYMENTS_ENABLED: "true",
  CASHFREE_API_VERSION: "2026-01-01",
  CASHFREE_CLIENT_ID: "sandbox-id",
  CASHFREE_CLIENT_SECRET: "sandbox-secret",
  PURCHASE_PROOF_SECRET: "preview-proof-secret",
  DOWNLOAD_TOKEN_SECRET: "preview-download-secret",
  SITE_ORIGIN: "https://portfolio-preview.example.vercel.app",
  LAB_TRUSTED_ORIGINS: "https://portfolio-preview.example.vercel.app",
};

test("valid Preview sandbox configuration enables only Christmas", () => {
  assert.equal(isChristmasPreviewSandboxEnabled(valid, "christmas-magic-3d"), true);
  assert.equal(isChristmasPreviewSandboxEnabled(valid, "eternal-rose"), false);
  const product = createCreativeLabProductResolver(valid)("christmas-magic-3d", "share_gift");
  assert.equal(product.pricePaise, 500);
});

test("Production, local and malformed configurations fail closed", () => {
  for (const env of [
    { ...valid, VERCEL_ENV: "production" },
    { ...valid, VERCEL_ENV: "development" },
    { ...valid, CASHFREE_ENV: "production" },
    { ...valid, SITE_ORIGIN: "http://localhost:5173" },
    { ...valid, LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED: "false" },
    { ...valid, LAB_PAYMENTS_ENABLED: "false" },
    { ...valid, CASHFREE_CLIENT_SECRET: "" },
  ]) {
    assert.equal(isChristmasPreviewSandboxEnabled(env), false);
    assert.notEqual(getPreviewSandboxFailure(env), null);
  }
  assert.throws(() => createCreativeLabProductResolver({ ...valid, LAB_PAYMENTS_ENABLED: "false" })("christmas-magic-3d", "share_gift"), /not available|not authorized/i);
});

test("Preview override cannot change Eternal Rose or purchase-option binding", () => {
  const resolve = createCreativeLabProductResolver(valid);
  assert.equal(resolve("eternal-rose", "download_source").productId, "eternal-rose");
  assert.throws(() => resolve("christmas-magic-3d", "unknown"), /invalid purchase option/i);
  assert.equal(resolve("christmas-magic-3d", "download_video").pricePaise, 1000);
});

test("Preview Christmas callbacks require the validated public origin", () => {
  assert.equal(buildWebhookUrl(valid, "christmas-magic-3d"), "https://portfolio-preview.example.vercel.app/api/lab/webhook");
  assert.equal(buildReturnUrl({ returnPath: "/lab/return" }, "CL-PREVIEW-1", valid, "christmas-magic-3d"), "https://portfolio-preview.example.vercel.app/lab/return?order_id=CL-PREVIEW-1");
  assert.equal(buildWebhookUrl(valid, "eternal-rose"), null);
  assert.throws(() => buildWebhookUrl({ ...valid, SITE_ORIGIN: "https://evil.example" }, "christmas-magic-3d"), /unavailable|environment/i);
  assert.equal(buildWebhookUrl({ ...valid, VERCEL_ENV: "production", SITE_ORIGIN: "https://portfolio.example.com" }, "christmas-magic-3d"), "https://portfolio.example.com/api/lab/webhook");
});

test("Preview proofs and download tokens do not cross environments", () => {
  const binding = { websiteId: "creative-lab", orderId: "CL-PREVIEW-2", productId: "christmas-magic-3d", version: "1.0.0", amountPaise: 500, currency: "INR", purchaseOption: "share_gift" };
  const previewSecret = "preview-secret-0123456789012345";
  const productionSecret = "production-secret-0123456789012345";
  const proof = issuePurchaseProof({ secret: previewSecret, binding }).purchaseProof;
  assert.equal(verifyPurchaseProof({ secret: previewSecret, purchaseProof: proof, websiteId: binding.websiteId, orderId: binding.orderId }).productId, binding.productId);
  assert.throws(() => verifyPurchaseProof({ secret: productionSecret, purchaseProof: proof, websiteId: binding.websiteId, orderId: binding.orderId }), /invalid|forbidden|authorization/i);
  const token = issueDownloadToken({ secret: previewSecret, binding }).token;
  assert.equal(verifyDownloadToken({ secret: previewSecret, token, websiteId: binding.websiteId }).productId, binding.productId);
  assert.throws(() => verifyDownloadToken({ secret: productionSecret, token, websiteId: binding.websiteId }), /invalid/i);
});

test("Preview webhook signatures verify and duplicate handling remains delegated to the existing tracker", () => {
  const secret = "preview-webhook-secret-0123456789";
  const timestamp = String(Date.now());
  const body = JSON.stringify({ data: { order: { order_id: "CL-PREVIEW-3" } } });
  const signature = computeWebhookSignature(secret, timestamp, body);
  assert.equal(verifyWebhookSignature({ secret, timestamp, signature, rawBody: body }), true);
  assert.equal(verifyWebhookSignature({ secret, timestamp, signature, rawBody: `${body}x` }), false);
});
