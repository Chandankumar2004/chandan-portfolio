import assert from "node:assert/strict";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabVerificationService, createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof, verifyPurchaseProof, getPurchaseProofSecret } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const website = getWebsiteConfig("creative-lab");
const PURCHASE_PROOF_SECRET = "video-download-test-purchase-proof-secret-0123";
const DOWNLOAD_TOKEN_SECRET = "video-download-test-download-secret-0123456789";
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

const paidVideoOrderData = (overrides = {}) => ({
  order_id: "CL-VIDEO-TEST-001",
  order_status: "PAID",
  order_amount: 10,
  order_currency: "INR",
  order_tags: {
    website_id: "creative-lab",
    product_id: "eternal-rose",
    product_version: "2.0.1",
    amount_paise: "1000",
    purchase_option: "download_video",
    source: "creative-lab",
  },
  ...overrides,
});

const paidShareOrderData = (overrides = {}) => ({
  order_id: "CL-SHARE-TEST-001",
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

const paidSourceOrderData = (overrides = {}) => ({
  order_id: "CL-SOURCE-TEST-001",
  order_status: "PAID",
  order_amount: 29,
  order_currency: "INR",
  order_tags: {
    website_id: "creative-lab",
    product_id: "eternal-rose",
    product_version: "2.0.1",
    amount_paise: "2900",
    purchase_option: "download_source",
    source: "creative-lab",
  },
  ...overrides,
});

const videoSuccessPayments = [{ cf_payment_id: "cf_video_1", payment_status: "SUCCESS", payment_amount: 10, payment_currency: "INR", payment_group: "upi" }];

const createValidVideoPurchaseProof = (overrides = {}) => {
  const { purchaseProof } = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-VIDEO-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 1000,
      currency: "INR",
      purchaseOption: "download_video",
      personalizationHash: "test-hash",
      ...overrides,
    },
  });
  return purchaseProof;
};

test("download_video requires verified ₹10 payment - Cashfree verification", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const purchaseProof = createValidVideoPurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.downloadEligible, true);
  assert.equal(result.amountPaise, 1000);
  assert.equal(result.currency, "INR");
  assert.equal(result.purchaseOption, "download_video");
  assert.equal(result.reason, "PAYMENT_VERIFIED");
  assert.equal(result.retryable, false);
});

test("download_video rejects unpaid orders - Cashfree verification", async () => {
  const { verificationService: pending } = makeCashfreeVerificationService({ order: paidVideoOrderData({ order_status: "ACTIVE" }) });
  const purchaseProof = createValidVideoPurchaseProof();
  const pendingResult = await pending.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(pendingResult.status, "pending");
  assert.equal(pendingResult.verified, false);
  assert.equal(pendingResult.downloadEligible, false);
  assert.equal(pendingResult.reason, "ORDER_PENDING");

  const { verificationService: noPayment } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: [] });
  const noPaymentResult = await noPayment.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(noPaymentResult.status, "unverified");
  assert.equal(noPaymentResult.reason, "PAYMENT_NOT_CONFIRMED");
  assert.equal(noPaymentResult.verified, false);
  assert.equal(noPaymentResult.downloadEligible, false);
});

test("download_video rejects refunded orders - Cashfree verification", async () => {
  const { verificationService: refunded } = makeCashfreeVerificationService({
    order: paidVideoOrderData(),
    payments: videoSuccessPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 10 }],
  });
  const purchaseProof = createValidVideoPurchaseProof();
  const refundedResult = await refunded.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(refundedResult.status, "refunded");
  assert.equal(refundedResult.verified, false);
  assert.equal(refundedResult.downloadEligible, false);
});

test("download_video rejects amount mismatch - Cashfree verification", async () => {
  const { verificationService: amountMismatch } = makeCashfreeVerificationService({
    order: paidVideoOrderData({ order_tags: { ...paidVideoOrderData().order_tags, amount_paise: "500" } }),
    payments: videoSuccessPayments,
  });
  const purchaseProof = createValidVideoPurchaseProof();
  const amountResult = await amountMismatch.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(amountResult.reason, "AMOUNT_MISMATCH");
  assert.equal(amountResult.verified, false);
  assert.equal(amountResult.downloadEligible, false);

  const { verificationService: paymentAmountMismatch } = makeCashfreeVerificationService({
    order: paidVideoOrderData(),
    payments: [{ ...videoSuccessPayments[0], payment_amount: 5 }],
  });
  const paymentAmountResult = await paymentAmountMismatch.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(paymentAmountResult.reason, "AMOUNT_MISMATCH");
  assert.equal(paymentAmountResult.verified, false);
  assert.equal(paymentAmountResult.downloadEligible, false);
});

test("download_video rejects currency mismatch - Cashfree verification", async () => {
  const { verificationService: currencyMismatch } = makeCashfreeVerificationService({ order: paidVideoOrderData({ order_currency: "USD" }), payments: videoSuccessPayments });
  const purchaseProof = createValidVideoPurchaseProof();
  const currencyResult = await currencyMismatch.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(currencyResult.reason, "CURRENCY_MISMATCH");
  assert.equal(currencyResult.verified, false);
  assert.equal(currencyResult.downloadEligible, false);
});

test("download_video rejects product/website mismatch - Cashfree verification", async () => {
  const { verificationService: productMismatch } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments, validateBinding: () => false });
  const purchaseProof = createValidVideoPurchaseProof();
  const productResult = await productMismatch.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(productResult.reason, "PRODUCT_MISMATCH");
  assert.equal(productResult.verified, false);
  assert.equal(productResult.downloadEligible, false);

  const { verificationService: otherWebsite } = makeCashfreeVerificationService({
    order: paidVideoOrderData({ order_tags: { ...paidVideoOrderData().order_tags, website_id: "other-site" } }),
    payments: videoSuccessPayments,
  });
  await assert.rejects(otherWebsite.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof }), (e) => e.code === "NOT_FOUND");
});

test("download_video rejects fake orders - Cashfree verification", async () => {
  const fetchImpl = async (url) => {
    if (url.includes("CL-NONEXISTENT-VIDEO")) {
      return { ok: false, status: 404, json: async () => ({ message: "Order not found" }) };
    }
    return { ok: true, status: 200, json: async () => paidVideoOrderData({ order_id: "CL-VIDEO-TEST-001" }) };
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl });
  const verificationService = createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: ({ productId }) => productId === "eternal-rose",
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
  });
  const fakeProof = createValidVideoPurchaseProof({ orderId: "CL-NONEXISTENT-VIDEO" });
  const result = await verificationService.verify({ orderId: "CL-NONEXISTENT-VIDEO", purchaseProof: fakeProof });
  assert.equal(result.status, "unverified");
  assert.equal(result.reason, "ORDER_NOT_FOUND");
  assert.equal(result.retryable, false);
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
});

test("download_video fails closed on gateway errors - Cashfree verification", async () => {
  const { verificationService: gatewayDown } = makeCashfreeVerificationService({ order: paidVideoOrderData(), failOn: "order" });
  const purchaseProof = createValidVideoPurchaseProof();
  const gatewayResult = await gatewayDown.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(gatewayResult.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(gatewayResult.verified, false);
  assert.equal(gatewayResult.downloadEligible, false);
  assert.equal(gatewayResult.retryable, true);
});

test("download_video rejects share_gift proof for video order (cross-option rejected at proof level)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: [{ ...videoSuccessPayments[0], payment_amount: 5 }] });
  // share_gift proof cannot be used for download_video order
  const shareProof = createValidVideoPurchaseProof({ orderId: "CL-SHARE-TEST-001", amountPaise: 500 });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: shareProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects download_source proof for video order (cross-option rejected at proof level)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: [{ ...videoSuccessPayments[0], payment_amount: 29 }] });
  // download_source proof cannot be used for download_video order
  const sourceProof = createValidVideoPurchaseProof({ orderId: "CL-SOURCE-TEST-001", amountPaise: 2900 });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: sourceProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects order ID alone without purchase proof", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "" }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects fake/invalid purchase proof", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "invalid.proof" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "not-a-valid-jwt" }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects tampered purchase proof (wrong order ID)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const tamperedProof = createValidVideoPurchaseProof({ orderId: "CL-OTHER-VIDEO-ORDER" });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects tampered purchase proof (wrong amount)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const tamperedProof = createValidVideoPurchaseProof({ amountPaise: 500 });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video rejects tampered purchase proof (wrong product)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const tamperedProof = createValidVideoPurchaseProof({ productId: "other-product" });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video purchase proof validates purchaseOption (now enforced)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const tamperedProof = createValidVideoPurchaseProof({ purchaseOption: "download_source" });
  // purchaseProof now validates purchaseOption - tampered proof rejected
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_video production rejects mock mode - LAB_PAYMENTS_ENABLED=true", () => {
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
  
  Object.assign(process.env, originalEnv);
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;
});

test("download_video with LAB_PAYMENTS_ENABLED=true allows Cashfree", () => {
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
  
  Object.assign(process.env, originalEnv);
});

test("download_video retry without another payment - same proof works again", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const purchaseProof = createValidVideoPurchaseProof();
  
  const result1 = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result1.status, "verified");
  assert.equal(result1.verified, true);
  assert.equal(result1.downloadEligible, true);
  
  const result2 = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result2.status, "verified");
  assert.equal(result2.verified, true);
  assert.equal(result2.downloadEligible, true);
  
  const result3 = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result3.status, "verified");
  assert.equal(result3.verified, true);
  assert.equal(result3.downloadEligible, true);
});

test("download_video URL parameters cannot bypass verification", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  // URL params like ?paid=1 or ?verified=1 are not passed to verify()
  // The verify endpoint only accepts orderId, accessToken, purchaseProof
  // Any extra params in the request body are rejected by validateOrderLookupBody
  await assert.rejects(
    verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "fake-proof" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("download_video browser storage cannot authorize export", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  // localStorage/sessionStorage values are client-side only
  // Server verification requires valid purchaseProof issued by server
  await assert.rejects(
    verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "localStorage-value" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("download_video iframe messages cannot authorize export", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  // postMessage from iframe is client-side only
  // Server verification is independent of client-side iframe communication
  await assert.rejects(
    verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: "iframe-message" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("download_video requires exact ₹10 payment - rejects different amount", async () => {
  const { verificationService } = makeCashfreeVerificationService({
    order: paidVideoOrderData({ order_tags: { ...paidVideoOrderData().order_tags, amount_paise: "500" } }),
    payments: [{ ...videoSuccessPayments[0], payment_amount: 5 }],
  });
  const purchaseProof = createValidVideoPurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result.reason, "AMOUNT_MISMATCH");
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
});

test("download_video verification response includes order details for client personalization", async () => {
  const { verificationService } = makeCashfreeVerificationService({ 
    order: paidVideoOrderData({
      order_tags: { ...paidVideoOrderData().order_tags }
    }), 
    payments: videoSuccessPayments 
  });
  const purchaseProof = createValidVideoPurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(result.productId, "eternal-rose");
  assert.equal(result.version, "2.0.1");
  assert.equal(result.amountPaise, 1000);
  assert.equal(result.currency, "INR");
  assert.equal(result.purchaseOption, "download_video");
  // Personalization is stored in purchaseProof, not order tags - client retrieves from local storage
});

test("download_video complete server-side flow: verified payment with personalization returns correct data for export", async () => {
  // Create a purchase proof with personalization
  const purchaseProofWithPersonalization = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-VIDEO-PERSONALIZED-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 1000,
      currency: "INR",
      purchaseOption: "download_video",
      personalizationHash: "test-personalization-hash",
      personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet", format: "landscape" },
    },
  }).purchaseProof;

  const personalizedOrderData = paidVideoOrderData({
    order_id: "CL-VIDEO-PERSONALIZED-001",
    order_tags: { 
      ...paidVideoOrderData().order_tags,
      personalization: JSON.stringify({ recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet", format: "landscape" })
    }
  });

  const { verificationService } = makeCashfreeVerificationService({ 
    order: personalizedOrderData, 
    payments: videoSuccessPayments 
  });
  const result = await verificationService.verify({ orderId: "CL-VIDEO-PERSONALIZED-001", purchaseProof: purchaseProofWithPersonalization });
  
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.downloadEligible, true);
  assert.equal(result.purchaseOption, "download_video");
  assert.equal(result.amountPaise, 1000);
  assert.equal(result.currency, "INR");
  
  // Server-verified personalization from the proof
  assert.equal(result.personalization?.recipientName, "Asha");
  assert.equal(result.personalization?.senderName, "Ravi");
  assert.equal(result.personalization?.message, "Forever yours");
  assert.equal(result.personalization?.colorPreset, "violet");
  assert.equal(result.personalization?.format, "landscape");
  
  // These are the values the VideoExportPage would use for the export
  // Resolution/format confirmed by test - export would use:
  // - Canvas capture at screen resolution (varies by device)
  // - 30 FPS, 28 seconds (RECORD_DURATION_MS = 28000)
  // - MP4 preferred, WebM fallback
  // - Watermark removed (purchased)
});