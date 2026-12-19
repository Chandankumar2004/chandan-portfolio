import assert from "node:assert/strict";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof, issueShareGiftProof, verifyShareGiftProof, verifyPurchaseProof, getPurchaseProofSecret } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const website = getWebsiteConfig("creative-lab");
const PURCHASE_PROOF_SECRET = "share-gift-test-purchase-proof-secret-0123";
const DOWNLOAD_TOKEN_SECRET = "share-gift-test-download-secret-0123456789";
const SITE_ORIGIN = "https://example.com";

const cashfreeConfig = {
  clientId: "TEST_ID",
  clientSecret: "test-secret-never-logged",
  environment: "sandbox",
  apiVersion: "2026-01-01",
  baseUrl: "https://sandbox.cashfree.com/pg/orders",
};

const makeCashfreeVerificationService = ({ order, payments = [], refunds = [], failOn = null, validateBinding, timeoutMs } = {}) => {
  const fetchImpl = async (url) => {
    if (failOn === "timeout") return new Promise(() => {});
    if (url.endsWith("/payments")) {
      if (failOn === "payments") throw new Error("payments down");
      return { ok: true, status: 200, json: async () => payments };
    }
    if (url.endsWith("/refunds")) {
      if (failOn === "refunds") return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => refunds };
    }
    if (failOn === "order") return { ok: false, status: 502, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => order };
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl, timeoutMs });
  const verificationService = createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: validateBinding || (({ productId }) => productId === "eternal-rose"),
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
  });
  return { adapter, verificationService };
};

const paidOrderData = (overrides = {}) => ({
  order_id: "CL-SHARE-GIFT-TEST-001",
  order_status: "PAID",
  order_amount: 5,
  order_currency: "INR",
  order_tags: {
    website_id: "creative-lab",
    product_id: "eternal-rose",
    product_version: "2.0.1",
    amount_paise: "500",
    purchase_option: "share_gift",
    source: "creative-lab",
  },
  ...overrides,
});

const successPayments = [{ cf_payment_id: "cf_share_1", payment_status: "SUCCESS", payment_amount: 5, payment_currency: "INR", payment_group: "upi" }];

const createValidPurchaseProof = (overrides = {}) => {
  const { purchaseProof } = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SHARE-GIFT-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
      ...overrides,
    },
  });
  return purchaseProof;
};

test("share_gift requires verified ₹5 payment - Cashfree verification", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  const purchaseProof = createValidPurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.downloadEligible, false);
  assert.equal(result.amountPaise, 500);
  assert.equal(result.currency, "INR");
  assert.equal(result.purchaseOption, "share_gift");
  assert.equal(result.reason, "PAYMENT_VERIFIED");
  assert.equal(result.retryable, false);
});

test("share_gift rejects unpaid orders - Cashfree verification", async () => {
  const { verificationService: pending } = makeCashfreeVerificationService({ order: paidOrderData({ order_status: "ACTIVE" }) });
  const purchaseProof = createValidPurchaseProof();
  const pendingResult = await pending.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(pendingResult.status, "pending");
  assert.equal(pendingResult.verified, false);
  assert.equal(pendingResult.reason, "ORDER_PENDING");

  const { verificationService: noPayment } = makeCashfreeVerificationService({ order: paidOrderData(), payments: [] });
  const noPaymentResult = await noPayment.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(noPaymentResult.status, "unverified");
  assert.equal(noPaymentResult.reason, "PAYMENT_NOT_CONFIRMED");
  assert.equal(noPaymentResult.verified, false);
});

test("share_gift rejects refunded orders - Cashfree verification", async () => {
  const { verificationService: refunded } = makeCashfreeVerificationService({
    order: paidOrderData(),
    payments: successPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 5 }],
  });
  const purchaseProof = createValidPurchaseProof();
  const refundedResult = await refunded.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(refundedResult.status, "refunded");
  assert.equal(refundedResult.verified, false);
  assert.equal(refundedResult.downloadEligible, false);
});

test("share_gift rejects amount mismatch - Cashfree verification", async () => {
  const { verificationService: amountMismatch } = makeCashfreeVerificationService({
    order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, amount_paise: "100" } }),
    payments: successPayments,
  });
  const purchaseProof = createValidPurchaseProof();
  const amountResult = await amountMismatch.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(amountResult.reason, "AMOUNT_MISMATCH");
  assert.equal(amountResult.verified, false);

  const { verificationService: paymentAmountMismatch } = makeCashfreeVerificationService({
    order: paidOrderData(),
    payments: [{ ...successPayments[0], payment_amount: 1 }],
  });
  const paymentAmountResult = await paymentAmountMismatch.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(paymentAmountResult.reason, "AMOUNT_MISMATCH");
  assert.equal(paymentAmountResult.verified, false);
});

test("share_gift rejects currency mismatch - Cashfree verification", async () => {
  const { verificationService: currencyMismatch } = makeCashfreeVerificationService({ order: paidOrderData({ order_currency: "USD" }), payments: successPayments });
  const purchaseProof = createValidPurchaseProof();
  const currencyResult = await currencyMismatch.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(currencyResult.reason, "CURRENCY_MISMATCH");
  assert.equal(currencyResult.verified, false);
});

test("share_gift rejects product/website mismatch - Cashfree verification", async () => {
  const { verificationService: productMismatch } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments, validateBinding: () => false });
  const purchaseProof = createValidPurchaseProof();
  const productResult = await productMismatch.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(productResult.reason, "PRODUCT_MISMATCH");
  assert.equal(productResult.verified, false);

  const { verificationService: otherWebsite } = makeCashfreeVerificationService({
    order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, website_id: "other-site" } }),
    payments: successPayments,
  });
  await assert.rejects(otherWebsite.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof }), (e) => e.code === "NOT_FOUND");
});

test("share_gift rejects fake orders - Cashfree verification", async () => {
  // Create a service that returns NOT_FOUND for non-existent orders
  const fetchImpl = async (url) => {
    if (url.includes("CL-NONEXISTENT-ORDER")) {
      return { ok: false, status: 404, json: async () => ({ message: "Order not found" }) };
    }
    return { ok: true, status: 200, json: async () => paidOrderData({ order_id: "CL-EXISTING-ORDER" }) };
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl });
  const verificationService = createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: ({ productId }) => productId === "eternal-rose",
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
  });
  // Create a proof for the non-existent order ID (to pass purchaseProof validation)
  const fakeProof = createValidPurchaseProof({ orderId: "CL-NONEXISTENT-ORDER" });
  // Try to verify a non-existent order ID - gateway returns 404, which becomes
  // the authoritative, non-retryable ORDER_NOT_FOUND (never verified).
  const result = await verificationService.verify({ orderId: "CL-NONEXISTENT-ORDER", purchaseProof: fakeProof });
  assert.equal(result.status, "unverified");
  assert.equal(result.reason, "ORDER_NOT_FOUND");
  assert.equal(result.retryable, false);
  assert.equal(result.verified, false);
});

test("share_gift fails closed on gateway errors - Cashfree verification", async () => {
  const { verificationService: gatewayDown } = makeCashfreeVerificationService({ order: paidOrderData(), failOn: "order" });
  const purchaseProof = createValidPurchaseProof();
  const gatewayResult = await gatewayDown.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(gatewayResult.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(gatewayResult.verified, false);
  assert.equal(gatewayResult.retryable, true);
});

test("share_gift proof generation and verification with 90-day expiry", () => {
  const result = issueShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SHARE-GIFT-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
    },
  });
  const shareProof = result.purchaseProof;

  const payload = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-GIFT-TEST-001",
  });
  assert.equal(payload.recipientName, undefined);
  assert.equal(payload.senderName, undefined);
  assert.equal(payload.colorPreset, undefined);
  assert.ok(payload.exp - payload.iat === 90 * 24 * 60 * 60, "share proof must have 90-day expiry");
});

test("share_gift proof includes personalization when provided", () => {
  const result = issueShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SHARE-GIFT-TEST-002",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
      personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet" },
    },
  });
  const shareProof = result.purchaseProof;

  const payload = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-GIFT-TEST-002",
  });
  assert.equal(payload.recipientName, "Asha");
  assert.equal(payload.senderName, "Ravi");
  assert.equal(payload.colorPreset, "violet");
});

test("share_gift proof cannot be used as purchase proof for download_source (cross-option)", () => {
  const result = issueShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SHARE-GIFT-TEST-003",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
    },
  });
  const shareProof = result.purchaseProof;

  // shareProof is for share_gift purpose, cannot be used as purchase proof
  assert.throws(() => verifyPurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    purchaseProof: shareProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-GIFT-TEST-003",
  }), (e) => e.code === "FORBIDDEN");
});

test("share_gift production rejects mock mode - LAB_PAYMENTS_ENABLED=true", () => {
  const originalEnv = { ...process.env };
  process.env.LAB_PAYMENT_MODE = "mock";
  process.env.LAB_PAYMENTS_ENABLED = "true";
  process.env.PURCHASE_PROOF_SECRET = PURCHASE_PROOF_SECRET;
  process.env.SITE_ORIGIN = SITE_ORIGIN;
  process.env.NODE_ENV = "production";
  process.env.VERCEL_ENV = "production";
  
  assert.throws(
    () => createCreativeLabPaymentService(process.env),
    (e) => e.code === "CONFIG" && e.message.includes("Mock payments are disabled")
  );
  
  // Restore
  Object.assign(process.env, originalEnv);
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;
});

test("share_gift with LAB_PAYMENTS_ENABLED=true allows Cashfree", () => {
  const originalEnv = { ...process.env };
  process.env.LAB_PAYMENT_MODE = "cashfree";
  process.env.LAB_PAYMENTS_ENABLED = "true";
  process.env.CASHFREE_ENV = "sandbox";
  process.env.CASHFREE_CLIENT_ID = "TEST_ID";
  process.env.CASHFREE_CLIENT_SECRET = "test-secret-never-logged";
  process.env.PURCHASE_PROOF_SECRET = PURCHASE_PROOF_SECRET;
  process.env.SITE_ORIGIN = SITE_ORIGIN;
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;

  const service = createCreativeLabPaymentService(process.env);
  assert.equal(service.mode, "cashfree");
  
  // Restore
  Object.assign(process.env, originalEnv);
});

test("share_gift proof is independent - no sender browser storage required", () => {
  const result = issueShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-INDEPENDENT-TEST",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
      personalization: { recipientName: "Asha", senderName: "Ravi", colorPreset: "violet" },
    },
  });
  const shareProof = result.purchaseProof;

  const payload = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof,
    websiteId: "creative-lab",
    orderId: "CL-INDEPENDENT-TEST",
  });
  assert.equal(payload.recipientName, "Asha");
  assert.equal(payload.senderName, "Ravi");
  assert.equal(payload.colorPreset, "violet");
  assert.ok(payload.exp > payload.iat);
  assert.ok(payload.exp - payload.iat === 90 * 24 * 60 * 60);
});

test("share_gift cross-option: download_source order verified with its own proof", async () => {
  const downloadOrderData = paidOrderData({
    order_id: "CL-DOWNLOAD-TEST-001",
    order_amount: 29,
    order_tags: { ...paidOrderData().order_tags, amount_paise: "2900", purchase_option: "download_source" },
  });
  const { verificationService } = makeCashfreeVerificationService({ order: downloadOrderData, payments: [{ ...successPayments[0], payment_amount: 29 }] });
  const downloadPurchaseProof = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-DOWNLOAD-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 2900,
      currency: "INR",
      purchaseOption: "download_source",
      personalizationHash: "test-hash",
    },
  }).purchaseProof;
  const result = await verificationService.verify({ orderId: "CL-DOWNLOAD-TEST-001", purchaseProof: downloadPurchaseProof });
  assert.equal(result.purchaseOption, "download_source");
  assert.equal(result.downloadEligible, true);
});

test("share_gift requires exact ₹5 payment - rejects different amount", async () => {
  const { verificationService } = makeCashfreeVerificationService({
    order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, amount_paise: "100" } }),
    payments: [{ ...successPayments[0], payment_amount: 1 }],
  });
  const purchaseProof = createValidPurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof });
  assert.equal(result.reason, "AMOUNT_MISMATCH");
  assert.equal(result.verified, false);
});

test("share_gift rejects invalid purchase proof", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: "invalid.proof" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: "" }), (e) => e.code === "FORBIDDEN");
});

test("share_gift rejects tampered purchase proof (wrong order ID)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  const tamperedProof = createValidPurchaseProof({ orderId: "CL-OTHER-ORDER" });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("share_gift rejects tampered purchase proof (wrong amount)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  const tamperedProof = createValidPurchaseProof({ amountPaise: 1000 });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("share_gift rejects tampered purchase proof (wrong product)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  const tamperedProof = createValidPurchaseProof({ productId: "other-product" });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("share_gift requires purchase proof for customer verification - not webhook", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-GIFT-TEST-001", purchaseProof: "" }), (e) => e.code === "FORBIDDEN");
});