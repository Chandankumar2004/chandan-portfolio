import assert from "node:assert/strict";
import { test } from "node:test";

import { createCreativeLabPaymentService, createCreativeLabVerificationService, createCreativeLabRecoveryService } from "../api/_lib/creativeLabPayments.js";
import { verifyShareGiftProof } from "../api/_lib/purchaseProof.js";

const ORDER_PREFIX = "CL";
const PURCHASE_PROOF_SECRET = "integration-purchase-proof-secret-0123";
const SITE_ORIGIN = "https://example.com";

const makeEnv = () => ({
  LAB_PAYMENT_MODE: "cashfree",
  LAB_PAYMENTS_ENABLED: "true",
  CASHFREE_ENV: "sandbox",
  CASHFREE_CLIENT_ID: "TEST_ID",
  CASHFREE_CLIENT_SECRET: "test-secret-never-logged",
  CASHFREE_API_VERSION: "2026-01-01",
  PURCHASE_PROOF_SECRET,
  SITE_ORIGIN,
});

// Stub gateway that echoes the submitted order_tags (like Cashfree does) and
// transitions ACTIVE -> PAID when `state.paid` is flipped.
const makeGateway = () => {
  const state = { paid: false, lastTags: null, lastBody: null, orderId: null, amountPaise: null };
  const json = (body) => ({ ok: true, status: 200, json: async () => body });
  const fetchImpl = async (url, options = {}) => {
    const method = (options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : null;
    if (method === "POST") {
      state.lastBody = body;
      state.lastTags = body?.order_tags || null;
      state.orderId = body?.order_id || null;
      state.amountPaise = Math.round((body?.order_amount || 0) * 100);
      return json({
        order_id: body.order_id,
        order_status: "ACTIVE",
        order_amount: body.order_amount,
        order_currency: body.order_currency || "INR",
        payment_session_id: "sess_test",
        order_tags: body.order_tags,
      });
    }
    if (url.endsWith("/refunds")) return json([]);
    if (url.endsWith("/payments")) {
      return state.paid
        ? json([{ cf_payment_id: "cf_1", payment_status: "SUCCESS", payment_amount: (state.amountPaise || 500) / 100, payment_currency: "INR" }])
        : json([]);
    }
    // GET /orders/:id — echo the created order id, amount and tags
    return json({
      order_id: state.orderId,
      order_status: state.paid ? "PAID" : "ACTIVE",
      order_amount: (state.amountPaise || 500) / 100,
      order_currency: "INR",
      order_tags: state.lastTags || {},
    });
  };
  return { state, fetchImpl };
};

const shareGiftOrder = () => ({
  productId: "eternal-rose",
  customer: { name: "Test User", email: "buyer@example.com", phone: "9999999999" },
  idempotencyKey: "cl-share-gift-integration-001",
  purchaseOption: "share_gift",
  personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet", format: "landscape" },
});

test("Cashfree sends purchase_option in gateway tags and a paid share_gift order recovers to verified", async () => {
  const env = makeEnv();
  const gateway = makeGateway();

  const paymentService = createCreativeLabPaymentService(env, { fetchImpl: gateway.fetchImpl });
  const verificationService = createCreativeLabVerificationService(env, { fetchImpl: gateway.fetchImpl });
  const recoveryService = createCreativeLabRecoveryService(env, { verificationService });

  const order = await paymentService.createOrder(shareGiftOrder());

  // The gateway must receive the purchase option so recovery can bind it.
  assert.equal(gateway.state.lastTags?.purchase_option, "share_gift");

  // A pending share_gift order yields a recovery proof but no purchase proof.
  assert.equal(order.status, "pending");
  assert.equal(order.purchaseProof, null);
  assert.ok(order.recoveryProof, "recoveryProof should be issued at creation");

  // Pre-payment: customer verification with no purchase proof is forbidden.
  await assert.rejects(
    () => verificationService.verify({ orderId: order.orderId, purchaseProof: "" }),
    (e) => e.code === "FORBIDDEN",
  );

  // Gateway now shows the payment succeeded.
  gateway.state.paid = true;

  // The return page recovers with the recovery proof and re-verifies.
  const recovered = await recoveryService.recover({ orderId: order.orderId, recoveryProof: order.recoveryProof });
  assert.equal(recovered.purchaseOption, "share_gift");
  assert.ok(recovered.purchaseProof);
  assert.ok(recovered.shareProof);

  const verified = await verificationService.verify({ orderId: order.orderId, purchaseProof: recovered.purchaseProof });
  assert.equal(verified.verified, true);
  assert.equal(verified.purchaseOption, "share_gift");
  assert.equal(verified.amountPaise, 500);
  assert.equal(verified.downloadEligible, false); // share_gift grants no download

  // The issued share proof is bound to the order and personalization.
  const share = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof: recovered.shareProof,
    websiteId: "creative-lab",
    orderId: order.orderId,
  });
  assert.equal(share.recipientName, "Asha");
  assert.equal(share.senderName, "Ravi");
});