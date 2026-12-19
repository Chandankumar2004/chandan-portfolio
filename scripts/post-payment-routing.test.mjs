import assert from "node:assert/strict";
import { test } from "node:test";

import { createCreativeLabPaymentService, createCreativeLabVerificationService, createCreativeLabRecoveryService } from "../api/_lib/creativeLabPayments.js";
import { createCreativeLabDownloadService } from "../api/_lib/creativeLabDownloads.js";
import { verifyShareGiftProof } from "../api/_lib/purchaseProof.js";

const PURCHASE_PROOF_SECRET = "routing-purchase-proof-secret-0123";
const DOWNLOAD_TOKEN_SECRET = "routing-download-token-secret-0123";
const SITE_ORIGIN = "https://example.com";

const makeEnv = () => ({
  LAB_PAYMENT_MODE: "cashfree",
  LAB_PAYMENTS_ENABLED: "true",
  CASHFREE_ENV: "sandbox",
  CASHFREE_CLIENT_ID: "TEST_ID",
  CASHFREE_CLIENT_SECRET: "test-secret-never-logged",
  CASHFREE_API_VERSION: "2026-01-01",
  PURCHASE_PROOF_SECRET,
  DOWNLOAD_TOKEN_SECRET,
  SITE_ORIGIN,
});

// Stub gateway that echoes submitted order_tags and tracks per-order paid state.
const makeGateway = () => {
  const orders = new Map();
  const json = (body) => ({ ok: true, status: 200, json: async () => body });
  const fetchImpl = async (url, options = {}) => {
    const method = (options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === "POST") {
      const orderId = body.order_id;
      const tags = body.order_tags || {};
      const amountPaise = Math.round((body.order_amount || 0) * 100);
      orders.set(orderId, { tags, amountPaise, paid: false });
      return json({ order_id: orderId, order_status: "ACTIVE", order_amount: body.order_amount, order_currency: "INR", payment_session_id: `sess_${orderId}`, order_tags: tags });
    }
    if (url.endsWith("/refunds")) return json([]);
    if (url.endsWith("/payments")) {
      const orderId = url.split("/").slice(-2)[0];
      const order = orders.get(orderId);
      if (order?.paid) {
        return json([{ cf_payment_id: `cf_${orderId}`, payment_status: "SUCCESS", payment_amount: order.amountPaise / 100, payment_currency: "INR" }]);
      }
      return json([]);
    }
    const orderId = url.split("/").pop();
    const order = orders.get(orderId);
    if (!order) return json({ order_id: orderId, order_status: "NOT_FOUND" });
    return json({
      order_id: orderId,
      order_status: order.paid ? "PAID" : "ACTIVE",
      order_amount: order.amountPaise / 100,
      order_currency: "INR",
      order_tags: order.tags,
    });
  };
  const markPaid = (orderId) => { const order = orders.get(orderId); if (order) order.paid = true; };
  return { fetchImpl, markPaid };
};

const buildServices = (env, fetchImpl) => {
  const paymentService = createCreativeLabPaymentService(env, { fetchImpl });
  const verificationService = createCreativeLabVerificationService(env, { fetchImpl });
  const recoveryService = createCreativeLabRecoveryService(env, { verificationService });
  const downloadService = createCreativeLabDownloadService(env, { verificationService });
  return { paymentService, verificationService, recoveryService, downloadService };
};

const buy = (overrides = {}) => ({
  productId: "eternal-rose",
  customer: { name: "Test User", email: "buyer@example.com", phone: "9999999999" },
  idempotencyKey: `cl-routing-${Math.random().toString(36).slice(2)}-${Date.now()}`,
  personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet", format: "landscape" },
  ...overrides,
});

test("post-payment routing: paid share_gift recovers, yields a buyer-auth-free gift link, and cannot unlock downloads", async () => {
  const env = makeEnv();
  const gateway = makeGateway();
  const { paymentService, verificationService, recoveryService, downloadService } = buildServices(env, gateway.fetchImpl);

  // ₹5 Share Gift
  const giftOrder = await paymentService.createOrder(buy({ purchaseOption: "share_gift" }));
  assert.equal(giftOrder.status, "pending");
  assert.equal(giftOrder.purchaseProof, null);
  assert.ok(giftOrder.recoveryProof);
  gateway.markPaid(giftOrder.orderId);

  // Recover the existing successful sandbox purchase (no new payment) -> share proof.
  const recovered = await recoveryService.recover({ orderId: giftOrder.orderId, recoveryProof: giftOrder.recoveryProof });
  assert.equal(recovered.purchaseOption, "share_gift");
  assert.ok(recovered.purchaseProof);
  assert.ok(recovered.shareProof);

  // Server-verified purchase option and eligibility (₹5 is not a download).
  const verified = await verificationService.verify({ orderId: giftOrder.orderId, purchaseProof: recovered.purchaseProof });
  assert.equal(verified.verified, true);
  assert.equal(verified.purchaseOption, "share_gift");
  assert.equal(verified.amountPaise, 500);
  assert.equal(verified.downloadEligible, false);

  // The gift personalization is preserved in the share proof.
  const payload = verifyShareGiftProof({ secret: PURCHASE_PROOF_SECRET, shareProof: recovered.shareProof, websiteId: "creative-lab", orderId: giftOrder.orderId });
  assert.equal(payload.recipientName, "Asha");
  assert.equal(payload.senderName, "Ravi");
  assert.equal(payload.message, "Forever yours");

  // Recipient link works with ONLY the share proof — no buyer access token/purchase proof.
  const recipientCheck = await verificationService.verify({ orderId: giftOrder.orderId, source: "recovery" });
  assert.equal(recipientCheck.verified, true);

  // ₹5 cannot unlock the source-code download (same order) — denied (either the
  // gating error or a binding/proof mismatch; both mean "not verified for download").
  const denied = (e) => e.code === "PAYMENT_NOT_VERIFIED" || e.code === "FORBIDDEN";
  await assert.rejects(
    () => downloadService.issuePaidToken({ orderId: giftOrder.orderId, purchaseProof: recovered.purchaseProof }),
    denied,
  );

  // A share_gift proof cannot be used on a different (source) order either.
  const sourceOrder = await paymentService.createOrder(buy({ purchaseOption: "download_source" }));
  gateway.markPaid(sourceOrder.orderId);
  await assert.rejects(
    () => downloadService.issuePaidToken({ orderId: sourceOrder.orderId, purchaseProof: recovered.purchaseProof }),
    denied,
  );
});

test("post-payment routing: a verified download_source order can still issue its source token (gating is specific)", async () => {
  const env = makeEnv();
  const gateway = makeGateway();
  const { paymentService, verificationService, downloadService } = buildServices(env, gateway.fetchImpl);

  const sourceOrder = await paymentService.createOrder(buy({ purchaseOption: "download_source" }));
  assert.ok(sourceOrder.purchaseProof, "download_source gets a purchase proof at creation");
  gateway.markPaid(sourceOrder.orderId);

  const verified = await verificationService.verify({ orderId: sourceOrder.orderId, purchaseProof: sourceOrder.purchaseProof });
  assert.equal(verified.verified, true);
  assert.equal(verified.purchaseOption, "download_source");
  assert.equal(verified.downloadEligible, true);

  const token = await downloadService.issuePaidToken({ orderId: sourceOrder.orderId, purchaseProof: sourceOrder.purchaseProof });
  assert.ok(token.token);
  assert.equal(token.kind, "paid");
});

test("post-payment routing: a download_source proof cannot be used on a share_gift order", async () => {
  const env = makeEnv();
  const gateway = makeGateway();
  const { paymentService, verificationService, recoveryService, downloadService } = buildServices(env, gateway.fetchImpl);

  const sourceOrder = await paymentService.createOrder(buy({ purchaseOption: "download_source" }));
  gateway.markPaid(sourceOrder.orderId);
  const verifiedSource = await verificationService.verify({ orderId: sourceOrder.orderId, purchaseProof: sourceOrder.purchaseProof });
  assert.equal(verifiedSource.verified, true);

  const giftOrder = await paymentService.createOrder(buy({ purchaseOption: "share_gift" }));
  gateway.markPaid(giftOrder.orderId);
  const recoveredGift = await recoveryService.recover({ orderId: giftOrder.orderId, recoveryProof: giftOrder.recoveryProof });

  // Source proof cannot unlock the ₹5 gift order (not a download at all).
  await assert.rejects(
    () => downloadService.issuePaidToken({ orderId: giftOrder.orderId, purchaseProof: sourceOrder.purchaseProof }),
    (e) => e.code === "PAYMENT_NOT_VERIFIED" || e.code === "FORBIDDEN",
  );
  // And the gift order remains non-downloadable.
  const giftVerified = await verificationService.verify({ orderId: giftOrder.orderId, purchaseProof: recoveredGift.purchaseProof });
  assert.equal(giftVerified.downloadEligible, false);
  assert.equal(giftVerified.purchaseOption, "share_gift");
});
