import assert from "node:assert/strict";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabPaymentService, createCreativeLabVerificationService, createCreativeLabRecoveryService } from "../api/_lib/creativeLabPayments.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof, issueRecoveryProof, verifyRecoveryProof, verifyPurchaseProof, verifyShareGiftProof, getPurchaseProofSecret } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const website = getWebsiteConfig("creative-lab");
const PURCHASE_PROOF_SECRET = "recovery-test-purchase-proof-secret-0123";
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

const makeCreativeLabServices = ({ verificationService } = {}) => {
  const recoveryEnv = {
    PURCHASE_PROOF_SECRET,
    SITE_ORIGIN,
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_ENV: "sandbox",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "test-secret-never-logged",
  };
  const recoveryService = createCreativeLabRecoveryService(recoveryEnv, { verificationService });
  return { recoveryService };
};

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

const shareSuccessPayments = [{ cf_payment_id: "cf_share_1", payment_status: "SUCCESS", payment_amount: 5, payment_currency: "INR", payment_group: "upi" }];
const videoSuccessPayments = [{ cf_payment_id: "cf_video_1", payment_status: "SUCCESS", payment_amount: 10, payment_currency: "INR", payment_group: "upi" }];
const sourceSuccessPayments = [{ cf_payment_id: "cf_source_1", payment_status: "SUCCESS", payment_amount: 29, payment_currency: "INR", payment_group: "upi" }];

const createValidRecoveryProof = (orderData, personalization = {}) => {
  const result = issueRecoveryProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: orderData.order_id,
      productId: orderData.order_tags.product_id,
      version: orderData.order_tags.product_version,
      amountPaise: parseInt(orderData.order_tags.amount_paise),
      currency: orderData.order_currency,
      purchaseOption: orderData.order_tags.purchase_option,
      personalizationHash: "test-hash",
      personalization,
    },
  });
  return result.purchaseProof;
};

const createValidPurchaseProof = (orderData, personalization = {}) => {
  const { purchaseProof } = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: orderData.order_id,
      productId: orderData.order_tags.product_id,
      version: orderData.order_tags.product_version,
      amountPaise: parseInt(orderData.order_tags.amount_paise),
      currency: orderData.order_currency,
      purchaseOption: orderData.order_tags.purchase_option,
      personalizationHash: "test-hash",
      personalization,
    },
  });
  return purchaseProof;
};

test("recovery requires valid order ID, recovery code and verified original payment - Share Gift ₹5", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  assert.equal(recovered.orderId, "CL-SHARE-TEST-001");
  assert.equal(recovered.purchaseOption, "share_gift");
  assert.ok(recovered.purchaseProof);
  assert.ok(recovered.shareProof);
  
  // Verify the restored purchase proof works
  const purchaseProof = recovered.purchaseProof;
  const verifyResult = await verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.purchaseOption, "share_gift");
  assert.equal(verifyResult.amountPaise, 500);
  
  // Verify the restored share proof works
  const sharePayload = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof: recovered.shareProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-TEST-001",
  });
  assert.equal(sharePayload.recipientName, "Asha");
  assert.equal(sharePayload.senderName, "Ravi");
  assert.equal(sharePayload.colorPreset, "violet");
});

test("recovery requires valid order ID, recovery code and verified original payment - Video ₹10", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidVideoOrderData());
  const recovered = await recoveryService.recover({ orderId: "CL-VIDEO-TEST-001", recoveryProof });
  
  assert.equal(recovered.orderId, "CL-VIDEO-TEST-001");
  assert.equal(recovered.purchaseOption, "download_video");
  assert.ok(recovered.purchaseProof);
  assert.equal(recovered.shareProof, null);
  
  // Verify the restored purchase proof works
  const purchaseProof = recovered.purchaseProof;
  const verifyResult = await verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.purchaseOption, "download_video");
  assert.equal(verifyResult.amountPaise, 1000);
});

test("recovery requires valid order ID, recovery code and verified original payment - Source Code ₹29", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidSourceOrderData());
  const recovered = await recoveryService.recover({ orderId: "CL-SOURCE-TEST-001", recoveryProof });
  
  assert.equal(recovered.orderId, "CL-SOURCE-TEST-001");
  assert.equal(recovered.purchaseOption, "download_source");
  assert.ok(recovered.purchaseProof);
  assert.equal(recovered.shareProof, null);
  
  // Verify the restored purchase proof works
  const purchaseProof = recovered.purchaseProof;
  const verifyResult = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.purchaseOption, "download_source");
  assert.equal(verifyResult.amountPaise, 2900);
});

test("recovery rejects unpaid orders at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData({ order_status: "ACTIVE" }), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData({ order_status: "ACTIVE" }), { recipientName: "Asha", senderName: "Ravi" });
  // Recovery now fails at the recovery endpoint for unpaid orders
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Original payment not verified")
  );
});

test("recovery rejects refunded orders at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({
    order: paidShareOrderData(),
    payments: shareSuccessPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 5 }],
  });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  // Recovery now fails at the recovery endpoint for refunded orders
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Original payment not verified")
  );
});

test("recovery rejects expired orders at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData({ order_status: "expired" }), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData({ order_status: "expired" }), { recipientName: "Asha", senderName: "Ravi" });
  // Recovery now fails at the recovery endpoint for expired orders
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Original payment not verified")
  );
});

test("recovery rejects fake recovery credentials at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  // Fake recovery proof for non-existent order
  const fakeRecoveryProof = createValidRecoveryProof({
    order_id: "CL-FAKE-ORDER",
    order_tags: { ...paidShareOrderData().order_tags, amount_paise: "500", purchase_option: "share_gift" }
  }, { recipientName: "Asha", senderName: "Ravi" });
  
  // Recovery now fails at the recovery endpoint for fake orders
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-FAKE-ORDER", recoveryProof: fakeRecoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Original payment not verified")
  );
});

test("recovery rejects tampered recovery credentials (wrong order ID)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  // Try to recover with correct proof but wrong order ID
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-OTHER-ORDER", recoveryProof }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("recovery rejects tampered amount at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData({ order_tags: { ...paidShareOrderData().order_tags, amount_paise: "100" } }), { recipientName: "Asha", senderName: "Ravi" });
  // Recovery now fails at the recovery endpoint for tampered amount
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Recovery proof amount does not match gateway")
  );
});

test("recovery rejects tampered product at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof({
    ...paidShareOrderData(),
    order_tags: { ...paidShareOrderData().order_tags, product_id: "other-product" }
  }, { recipientName: "Asha", senderName: "Ravi" });
  
  // Recovery now fails at the recovery endpoint for tampered product
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Recovery proof product does not match gateway")
  );
});

test("recovery rejects tampered purchase option at recovery endpoint", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof({
    ...paidShareOrderData(),
    order_tags: { ...paidShareOrderData().order_tags, purchase_option: "download_source" }
  }, { recipientName: "Asha", senderName: "Ravi" });
  
  // Recovery now fails at the recovery endpoint for tampered purchase option
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Recovery proof purchase option does not match gateway")
  );
});

test("recovery restores only the original purchased option", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Recovered purchase proof is for share_gift only
  assert.equal(recovered.purchaseOption, "share_gift");
  const verifyResult = await verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof });
  assert.equal(verifyResult.purchaseOption, "share_gift");
  
  // Cross-option: share_gift proof cannot be used for download_source order
  const { verificationService: sourceVerification } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  await assert.rejects(
    sourceVerification.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: recovered.purchaseProof }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("recovery restores original product version and personalization", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const personalization = { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet", format: "landscape" };
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), personalization);
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Verify personalization in restored share proof (not purchase proof - personalization is in share proof)
  const sharePayload = verifyShareGiftProof({
    secret: PURCHASE_PROOF_SECRET,
    shareProof: recovered.shareProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-TEST-001",
  });
  assert.equal(sharePayload.recipientName, "Asha");
  assert.equal(sharePayload.senderName, "Ravi");
  assert.equal(sharePayload.message, "Forever yours");
  assert.equal(sharePayload.colorPreset, "violet");
  
  // Verify purchase proof works for payment verification
  const purchasePayload = verifyPurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    purchaseProof: recovered.purchaseProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-TEST-001",
    expectedPurchaseOption: "share_gift",
  });
  assert.equal(purchasePayload.purchaseOption, "share_gift");
  assert.equal(purchasePayload.amountPaise, 500);
});

test("recovery works without previous browser storage", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  // Recovery only needs orderId and recoveryProof - no browser storage
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  assert.ok(recovered.purchaseProof);
  assert.ok(recovered.shareProof);
  
  // Verify both work without any browser context
  const verifyResult = await verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof });
  assert.equal(verifyResult.verified, true);
});

test("recovery preserves 365-day recovery proof validity", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Verify the new purchase proof has standard 30-day expiry (not 365-day)
  const purchasePayload = verifyPurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    purchaseProof: recovered.purchaseProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-TEST-001",
    expectedPurchaseOption: "share_gift",
  });
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiryDays = (purchasePayload.exp - nowSeconds) / 86400;
  assert.ok(expiryDays > 29 && expiryDays <= 31, "Purchase proof should have ~30 day expiry");
  
  // The recovery proof itself should have 365-day TTL
  const recoveryPayload = verifyRecoveryProof({
    secret: PURCHASE_PROOF_SECRET,
    recoveryProof,
    websiteId: "creative-lab",
    orderId: "CL-SHARE-TEST-001",
  });
  const recoveryExpiryDays = (recoveryPayload.exp - recoveryPayload.iat) / 86400;
  assert.ok(recoveryExpiryDays > 364 && recoveryExpiryDays <= 366, "Recovery proof should have ~365 day expiry");
});

test("recovery validates against original payment gateway on re-verification", async () => {
  const { verificationService: originalVerification } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService: originalVerification });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Re-verification with original gateway
  const verifyResult = await originalVerification.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.purchaseOption, "share_gift");
  assert.equal(verifyResult.amountPaise, 500);
});

test("recovery rejects order ID alone without recovery code", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001" }),
    (e) => e.code === "FORBIDDEN"
  );
  
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof: "" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("recovery rejects recovery code without order ID", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  await assert.rejects(
    async () => recoveryService.recover({ recoveryProof }),
    (e) => e.code === "NOT_FOUND"
  );
});

test("recovery rejects malformed order ID", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  await assert.rejects(
    async () => recoveryService.recover({ orderId: "invalid order id!", recoveryProof }),
    (e) => e.code === "NOT_FOUND"
  );
});

test("recovery with LAB_PAYMENTS_ENABLED=true allows Cashfree", () => {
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

  const service = createCreativeLabRecoveryService(process.env, {});
  assert.ok(service);
  
  Object.assign(process.env, originalEnv);
});

test("historical purchase compatibility - old recovery proofs with purchaseOption still work", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  // Old recovery proof with purchaseOption field (backward compatibility)
  const result = issueRecoveryProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SHARE-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalizationHash: "test-hash",
      personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet" },
    },
  });
  const recoveryProof = result.purchaseProof;
  
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  assert.equal(recovered.purchaseOption, "share_gift");
  assert.ok(recovered.purchaseProof);
  assert.ok(recovered.shareProof);
  
  // Verify it works
  const verifyResult = await verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.purchaseOption, "share_gift");
});

test("recovery does not weaken authorization - gateway re-verification still required", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService } = makeCreativeLabServices({ verificationService });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = await recoveryService.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Even with valid recovery, gateway verification is still required
  // The recovery only issues a new purchase proof - it doesn't grant entitlements
  const verifyResult = await verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof });
  assert.equal(verifyResult.verified, true); // Because gateway returns PAID
  
  // If gateway says unpaid, recovery now fails at the recovery endpoint
  const { verificationService: unpaidGateway } = makeCashfreeVerificationService({ order: paidShareOrderData({ order_status: "ACTIVE" }), payments: shareSuccessPayments });
  const { recoveryService: unpaidRecovery } = makeCreativeLabServices({ verificationService: unpaidGateway });
  
  await assert.rejects(
    async () => unpaidRecovery.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof }),
    (e) => e.code === "FORBIDDEN" && e.message.includes("Original payment not verified")
  );
});

test("recovery cross-option: share_gift recovery cannot be used for download_video", async () => {
  const { verificationService: shareVerification } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  const { recoveryService: shareRecovery } = makeCreativeLabServices({ verificationService: shareVerification });
  const { verificationService: videoVerification } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: videoSuccessPayments });
  
  const recoveryProof = createValidRecoveryProof(paidShareOrderData(), { recipientName: "Asha", senderName: "Ravi" });
  const recovered = shareRecovery.recover({ orderId: "CL-SHARE-TEST-001", recoveryProof });
  
  // Try to use share_gift purchase proof for video order
  await assert.rejects(
    videoVerification.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: recovered.purchaseProof }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("recovery cross-option: download_source recovery cannot be used for share_gift", async () => {
  const { verificationService: sourceVerification } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const { recoveryService: sourceRecovery } = makeCreativeLabServices({ verificationService: sourceVerification });
  const { verificationService: shareVerification } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: shareSuccessPayments });
  
  const recoveryProof = createValidRecoveryProof(paidSourceOrderData());
  const recovered = sourceRecovery.recover({ orderId: "CL-SOURCE-TEST-001", recoveryProof });
  
  // Try to use download_source purchase proof for share_gift order
  await assert.rejects(
    shareVerification.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: recovered.purchaseProof }),
    (e) => e.code === "FORBIDDEN"
  );
});