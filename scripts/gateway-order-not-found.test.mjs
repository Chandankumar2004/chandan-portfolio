import assert from "node:assert/strict";
import { test } from "node:test";

import { creativeLabPrivateMap } from "../api/_lib/creativeLabDownloads.js";
import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createDownloadService } from "../api/_lib/downloadService.js";
import { createMockPaymentAdapter } from "../api/_lib/mockPaymentAdapter.js";
import { createPaymentService } from "../api/_lib/paymentService.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const website = getWebsiteConfig("creative-lab");
const PURCHASE_PROOF_SECRET = "gateway-404-test-proof-secret-0123456789";
const DOWNLOAD_TOKEN_SECRET = "gateway-404-test-download-secret-0123456789";

const cashfreeConfig = {
  clientId: "TEST_ID",
  clientSecret: "test-secret-never-logged",
  environment: "sandbox",
  apiVersion: "2026-01-01",
  baseUrl: "https://sandbox.cashfree.com/pg/orders",
};

const optionPrices = { share_gift: 500, download_video: 1000, download_source: 2900 };

const paidOrderPayload = () => ({
  order_id: "CL-EXISTING-ORDER",
  order_status: "PAID",
  order_amount: 5,
  order_currency: "INR",
  order_tags: {
    website_id: "creative-lab",
    product_id: "eternal-rose",
    product_version: "2.0.1",
    amount_paise: "500",
    purchase_option: "share_gift",
  },
});

const notFoundFor = (orderId) => (url) =>
  url.includes(orderId)
    ? { ok: false, status: 404, json: async () => ({ code: "order_not_found", message: "Order Reference Id does not exist" }) }
    : { ok: true, status: 200, json: async () => paidOrderPayload() };

const serverErrorFor = (orderId) => (url) =>
  url.includes(orderId)
    ? { ok: false, status: 502, json: async () => ({}) }
    : { ok: true, status: 200, json: async () => paidOrderPayload() };

const makeCashfreeVerification = (handleOrder) => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/payments")) return { ok: true, status: 200, json: async () => [] };
    if (url.endsWith("/refunds")) return { ok: true, status: 200, json: async () => [] };
    return handleOrder(url);
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl });
  return createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: ({ productId }) => productId === "eternal-rose",
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
  });
};

const makeMockPaidOrder = async ({ purchaseOption = "download_source", productId = "eternal-rose", version = "2.0.1" } = {}) => {
  const adapter = createMockPaymentAdapter();
  const resolveProduct = (id, option) => {
    if (id !== productId) throw new Error(`unexpected product ${id}`);
    return { productId: id, title: "Eternal Rose", version, pricePaise: optionPrices[option] ?? 2900, purchaseOption: option };
  };
  const payments = createPaymentService({
    adapter,
    mode: "mock",
    website,
    resolveProduct,
    paymentsEnabled: false,
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
    env: process.env,
  });
  const order = await payments.createOrder({
    productId,
    customer: { name: "Gateway 404 Tester", email: "gateway404@example.com" },
    idempotencyKey: `gw404-${Date.now()}-${Math.floor(Math.random() * 1e9)}`,
    purchaseOption,
  });
  payments.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" });
  const mockVerification = createPaymentVerificationService({ adapter, mode: "mock", website, purchaseProofSecret: PURCHASE_PROOF_SECRET });
  return { adapter, payments, order, mockVerification };
};

const proofFor = ({ orderId, productId = "eternal-rose", version = "2.0.1", amountPaise = 500, purchaseOption = "share_gift" }) =>
  issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId,
      productId,
      version,
      amountPaise,
      currency: "INR",
      purchaseOption,
      personalizationHash: "test-hash",
    },
  }).purchaseProof;

const stubStorage = () => ({
  getMetadata: async () => {
    throw new Error("storage must not be reached when verification is unverified");
  },
  getZipStream: async () => {
    throw new Error("storage must not be reached when verification is unverified");
  },
});

const makeDownloads = (verificationService) =>
  createDownloadService({
    website,
    verificationService,
    storageAdapter: stubStorage(),
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: () => {
      throw new Error("no free product");
    },
  });

test("gateway ORDER_NOT_FOUND (HTTP 404) is authoritative, non-retryable, and never verifies", async () => {
  const orderId = "CL-GATEWAY-404-001";
  const verification = makeCashfreeVerification(notFoundFor(orderId));
  // A well-formed, correctly signed proof for an order the gateway does not know.
  const proof = proofFor({ orderId, amountPaise: 500, purchaseOption: "share_gift" });
  const result = await verification.verify({ orderId, purchaseProof: proof });
  assert.equal(result.status, "unverified");
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
  assert.equal(result.reason, "ORDER_NOT_FOUND");
  assert.equal(result.retryable, false);
});

test("cashfree never falls back to a mock paid record when the gateway says ORDER_NOT_FOUND", async () => {
  const { order, mockVerification } = await makeMockPaidOrder({ purchaseOption: "download_source" });
  const cashfreeVerification = makeCashfreeVerification(notFoundFor(order.orderId));

  // The very same order + proof that the mock ledger records as paid/downloadable...
  const mockResult = await mockVerification.verify({ orderId: order.orderId, purchaseProof: order.purchaseProof });
  assert.equal(mockResult.verified, true);
  assert.equal(mockResult.downloadEligible, true);

  // ...must still be rejected by Cashfree when the gateway does not have the order.
  const cashfreeResult = await cashfreeVerification.verify({ orderId: order.orderId, purchaseProof: order.purchaseProof });
  assert.equal(cashfreeResult.verified, false);
  assert.equal(cashfreeResult.downloadEligible, false);
  assert.equal(cashfreeResult.status, "unverified");
  assert.equal(cashfreeResult.reason, "ORDER_NOT_FOUND");
});

test("download entitlement is denied for gateway ORDER_NOT_FOUND before any storage access", async () => {
  const { order } = await makeMockPaidOrder({ purchaseOption: "download_source" });
  const cashfreeVerification = makeCashfreeVerification(notFoundFor(order.orderId));
  await assert.rejects(
    makeDownloads(cashfreeVerification).issuePaidToken({
      orderId: order.orderId,
      accessToken: order.accessToken,
      purchaseProof: order.purchaseProof,
    }),
    (error) => error.code === "PAYMENT_NOT_VERIFIED"
  );
});

test("gateway 5xx transient failure is retryable GATEWAY_UNAVAILABLE and still fails closed", async () => {
  const { order } = await makeMockPaidOrder({ purchaseOption: "download_source" });
  const cashfreeVerification = makeCashfreeVerification(serverErrorFor(order.orderId));
  const result = await cashfreeVerification.verify({ orderId: order.orderId, purchaseProof: order.purchaseProof });
  assert.equal(result.status, "unverified");
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
  assert.equal(result.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(result.retryable, true);

  await assert.rejects(
    makeDownloads(cashfreeVerification).issuePaidToken({
      orderId: order.orderId,
      accessToken: order.accessToken,
      purchaseProof: order.purchaseProof,
    }),
    (error) => error.code === "PAYMENT_NOT_VERIFIED"
  );
});

test("distinguishes authoritative ORDER_NOT_FOUND (404, non-retryable) from transient GATEWAY_UNAVAILABLE (5xx, retryable)", async () => {
  const { order } = await makeMockPaidOrder({ purchaseOption: "download_source" });
  const orderId = order.orderId;
  const proof = order.purchaseProof;

  const notFound = await makeCashfreeVerification(notFoundFor(orderId)).verify({ orderId, purchaseProof: proof });
  const unavailable = await makeCashfreeVerification(serverErrorFor(orderId)).verify({ orderId, purchaseProof: proof });

  assert.equal(notFound.reason, "ORDER_NOT_FOUND");
  assert.equal(notFound.retryable, false);
  assert.equal(unavailable.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(unavailable.retryable, true);
  for (const r of [notFound, unavailable]) {
    assert.equal(r.verified, false);
    assert.equal(r.downloadEligible, false);
  }
});
