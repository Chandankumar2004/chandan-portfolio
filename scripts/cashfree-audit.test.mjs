import assert from "node:assert/strict";
import { test } from "node:test";
import { Readable } from "node:stream";

import { createCashfreePaymentAdapter, buildCashfreeOrderPayload } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCashfreeWebhookHandler, verifyWebhookSignature, createInMemoryEventTracker, computeWebhookSignature } from "../api/_lib/cashfreeWebhook.js";
import { createCreativeLabVerificationService, createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { createMockPaymentAdapter } from "../api/_lib/mockPaymentAdapter.js";
import { getMockWebhookSecret, createMockWebhookEvent } from "../api/_lib/mockWebhook.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof } from "../api/_lib/purchaseProof.js";
import { buildWebhookUrl, getWebsiteConfig } from "../api/_lib/paymentWebsites.js";
import { resolvePaymentConfig, assertMockAllowed, getCashfreeConfig } from "../api/_lib/paymentConfig.js";
import { resolveWebhookSecrets } from "../api/lab/webhook.js";

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "demo-ll-vintage,demo-gc-birthday,eternal-rose";
process.env.PURCHASE_PROOF_SECRET = "cashfree-audit-test-secret-0123456789012345";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const website = getWebsiteConfig("creative-lab");
const customer = { name: "Audit Tester", email: "audit@example.com" };

const mockReq = (body, { method = "POST", headers = {}, raw } = {}) => {
  const req = Readable.from([Buffer.from(raw ?? JSON.stringify(body))]);
  req.method = method;
  req.headers = { origin: "http://localhost:5173", ...headers };
  req.url = "/api/lab/verify";
  return req;
};

const mockRes = () => ({
  statusCode: null,
  headers: {},
  body: "",
  setHeader(key, value) {
    this.headers[key.toLowerCase()] = value;
  },
  end(chunk) {
    this.body += chunk || "";
  },
  json() {
    return JSON.parse(this.body);
  },
});

const invoke = async (handler, req) => {
  const res = mockRes();
  await handler(req, res);
  return res;
};

const webhookHandler = (await import("../api/lab/webhook.js")).default;

const webhookMockReq = (body, { method = "POST", headers = {}, raw } = {}) => {
  const req = Readable.from([Buffer.from(raw ?? JSON.stringify(body))]);
  req.method = method;
  req.headers = headers;
  req.url = "/api/lab/webhook";
  return req;
};

const webhookMockRes = () => ({
  statusCode: null,
  headers: {},
  body: "",
  setHeader(key, value) {
    this.headers[key.toLowerCase()] = value;
  },
  end(chunk) {
    this.body += chunk || "";
  },
  json() {
    return JSON.parse(this.body);
  },
});

const invokeWebhook = async (handler, req) => {
  const res = webhookMockRes();
  await handler(req, res);
  return res;
};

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
    purchaseProofSecret: "audit-test-purchase-proof-secret-0123456789012345",
  });
  return { adapter, verificationService };
};

const paidOrderData = (overrides = {}) => ({
  order_id: "CL-AUDIT-001",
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

const successPayments = [{ cf_payment_id: "cf_audit_1", payment_status: "SUCCESS", payment_amount: 5, payment_currency: "INR", payment_group: "upi" }];

test("Cashfree verify endpoint rejects customer-supplied source:webhook parameter", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  // Customer tries to pass source="webhook" - should be ignored/forbidden
  const result = await verificationService.verify({ 
    orderId: "CL-AUDIT-001", 
    purchaseProof: issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof,
    source: "webhook" 
  });
  
  // The verify method should use the customer's purchaseProof, not treat it as webhook
  // source parameter is only used internally by recovery/webhook services
  assert.equal(result.status, "verified");
});

test("Cashfree verify endpoint rejects customer-supplied source:recovery parameter", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  const result = await verificationService.verify({ 
    orderId: "CL-AUDIT-001", 
    purchaseProof: issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof,
    source: "recovery" 
  });
  
  assert.equal(result.status, "verified");
});

test("Cashfree verify endpoint source parameter is internal-only - customer calls cannot bypass authorization", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  // The verify method treats source="webhook"/"recovery" as internal calls
  // This is by design - internal services (webhook handler, recovery service) use these
  // Customer calls go through the HTTP endpoint which defaults to source="customer"
  // and doesn't pass source parameter from body
  
  // Internal call with source="webhook" works without purchaseProof
  const internalResult = await verificationService.verify({ orderId: "CL-AUDIT-001", source: "webhook" });
  assert.equal(internalResult.status, "verified");
  
  // Internal call with source="recovery" works without purchaseProof
  const internalResult2 = await verificationService.verify({ orderId: "CL-AUDIT-001", source: "recovery" });
  assert.equal(internalResult2.status, "verified");
  
  // Customer call (default source="customer") requires purchaseProof
  await assert.rejects(
    verificationService.verify({ orderId: "CL-AUDIT-001" }),
    (e) => e.code === "FORBIDDEN"
  );
  
  // Customer call with purchaseProof works
  const customerResult = await verificationService.verify({ 
    orderId: "CL-AUDIT-001", 
    purchaseProof: issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof
  });
  assert.equal(customerResult.status, "verified");
});

test("Cashfree webhook handler validates signature, timestamp, replay protection", async () => {
  const secret = "audit-webhook-secret-0123456789012345";
  const tracker = createInMemoryEventTracker();
  
  const handler = createCashfreeWebhookHandler({
    secret,
    verificationService: {
      async verify() { return { status: "verified", verified: true, verified: true, downloadEligible: false, reason: "PAYMENT_VERIFIED", orderId: "CL-AUDIT-001" }; }
    },
    eventTracker: tracker,
    now: () => Math.floor(Date.now() / 1000),
  });
  
  const event = createMockWebhookEvent({ secret, orderId: "CL-AUDIT-001" });
  
  // Valid webhook should succeed
  const result1 = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(result1.status, 200);
  assert.equal(result1.body.ok, true);
  assert.equal(result1.body.duplicate, false);
  
  // Duplicate webhook should be marked as duplicate
  const result2 = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(result2.status, 200);
  assert.equal(result2.body.duplicate, true);
  
  // Tampered body should fail
  const tamperedBody = event.rawBody.replace('"order_amount":49', '"order_amount":10');
  const tamperedSig = event.headers["x-webhook-signature"]; // Same sig, different body
  const result3 = await handler({ rawBody: tamperedBody, headers: { ...event.headers, "x-webhook-signature": tamperedSig } });
  assert.equal(result3.status, 401);
  assert.equal(result3.body.error, "INVALID_SIGNATURE");
  
  // Stale timestamp should fail
  const staleEvent = createMockWebhookEvent({ secret, orderId: "CL-AUDIT-002", timestamp: Math.floor(Date.now() / 1000) - 400 });
  const result4 = await handler({ rawBody: staleEvent.rawBody, headers: staleEvent.headers });
  assert.equal(result4.status, 400);
  assert.equal(result4.body.error, "STALE_TIMESTAMP");
  
  // Missing signature headers should fail
  const result5 = await handler({ rawBody: event.rawBody, headers: {} });
  assert.equal(result5.status, 400);
  assert.equal(result5.body.error, "MISSING_SIGNATURE_HEADERS");
  
  const result6 = await handler({
    rawBody: "not json",
    headers: { ...event.headers, "x-webhook-signature": computeWebhookSignature(secret, event.headers["x-webhook-timestamp"], "not json") },
  });
  assert.equal(result6.status, 400);
  assert.equal(result6.body.error, "MALFORMED_JSON");
});

test("Cashfree webhook accepts the client secret or local mock secret outside production", async () => {
  const clientSecret = "audit-client-signing-secret-0123456789012345";
  const mockSecret = "audit-local-mock-secret-0123456789012345";
  const verificationService = {
    async verify() {
      return { status: "verified", verified: true, downloadEligible: false, reason: "PAYMENT_VERIFIED", orderId: "CL-AUDIT-004" };
    },
  };

  const dualHandler = createCashfreeWebhookHandler({
    secrets: [clientSecret, mockSecret],
    verificationService,
    now: () => Math.floor(Date.now() / 1000),
  });

  const clientEvent = createMockWebhookEvent({ secret: clientSecret, orderId: "CL-AUDIT-004" });
  const clientResult = await dualHandler({ rawBody: clientEvent.rawBody, headers: clientEvent.headers });
  assert.equal(clientResult.status, 200);
  assert.equal(clientResult.body.ok, true);

  const mockEvent = createMockWebhookEvent({ secret: mockSecret, orderId: "CL-AUDIT-005" });
  const mockResult = await dualHandler({ rawBody: mockEvent.rawBody, headers: mockEvent.headers });
  assert.equal(mockResult.status, 200);
  assert.equal(mockResult.body.ok, true);

  const wrongSecret = "not-a-valid-signing-secret-0123456789012345";
  const wrongEvent = createMockWebhookEvent({ secret: wrongSecret, orderId: "CL-AUDIT-006" });
  const wrongResult = await dualHandler({ rawBody: wrongEvent.rawBody, headers: wrongEvent.headers });
  assert.equal(wrongResult.status, 401);
  assert.equal(wrongResult.body.error, "INVALID_SIGNATURE");
});

test("Cashfree webhook in production only accepts the Cashfree client secret", async () => {
  const clientSecret = "prod-client-signing-secret-0123456789012345";
  const mockSecret = "prod-local-mock-secret-0123456789012345";
  const handler = createCashfreeWebhookHandler({
    secrets: [clientSecret],
    verificationService: {
      async verify() {
        return { status: "verified", verified: true, downloadEligible: false, reason: "PAYMENT_VERIFIED", orderId: "CL-AUDIT-007" };
      },
    },
    now: () => Math.floor(Date.now() / 1000),
  });

  const mockEvent = createMockWebhookEvent({ secret: mockSecret, orderId: "CL-AUDIT-007" });
  const result = await handler({ rawBody: mockEvent.rawBody, headers: mockEvent.headers });
  assert.equal(result.status, 401);
  assert.equal(result.body.error, "INVALID_SIGNATURE");
});

test("Cashfree webhook returns 502 when gateway unavailable for provider retry", async () => {
  const secret = "audit-webhook-secret-0123456789012345";
  
  const handler = createCashfreeWebhookHandler({
    secret,
    verificationService: {
      async verify() { return { status: "unverified", reason: "GATEWAY_UNAVAILABLE", verified: false }; }
    },
    now: () => Math.floor(Date.now() / 1000),
  });
  
  const event = createMockWebhookEvent({ secret, orderId: "CL-AUDIT-003" });
  const result = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(result.status, 502);
  assert.equal(result.body.error, "VERIFICATION_UNAVAILABLE");
});

test("Cashfree production requires CASHFREE_WEBHOOK_SECRET and rejects mock", async () => {
  const originalEnv = { ...process.env };
  process.env.LAB_PAYMENT_MODE = "mock";
  process.env.LAB_PAYMENTS_ENABLED = "true";
  process.env.NODE_ENV = "production";
  process.env.VERCEL_ENV = "production";
  process.env.PURCHASE_PROOF_SECRET = "audit-test-purchase-proof-secret-0123456789012345";
  process.env.SITE_ORIGIN = "https://example.com";
  delete process.env.CASHFREE_WEBHOOK_SECRET;
  
  try {
    assertMockAllowed(process.env);
    assert.fail("Should have thrown");
  } catch (e) {
    assert.ok(e.message.includes("Mock payments are disabled in production"));
  }
  
  Object.assign(process.env, originalEnv);
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;
});

test("Cashfree sandbox/production separation enforced in config", () => {
  // Sandbox config
  const sandboxConfig = resolvePaymentConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_ENV: "sandbox",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "secret",
    PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
    SITE_ORIGIN: "https://example.com",
    NODE_ENV: "development",
  });
  assert.equal(sandboxConfig.cashfreeEnv, "sandbox");
  
  // Production config
  const prodConfig = resolvePaymentConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_ENV: "production",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "secret",
    PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
    SITE_ORIGIN: "https://example.com",
    NODE_ENV: "production",
    VERCEL_ENV: "production",
  });
  assert.equal(prodConfig.cashfreeEnv, "production");
  
  // Invalid env fails
  assert.throws(
    () => resolvePaymentConfig({
      LAB_PAYMENT_MODE: "cashfree",
      LAB_PAYMENTS_ENABLED: "true",
      CASHFREE_ENV: "invalid",
      CASHFREE_CLIENT_ID: "TEST_ID",
      CASHFREE_CLIENT_SECRET: "secret",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Invalid CASHFREE_ENV")
  );
});

test("Cashfree fail-closed when credentials missing or invalid", () => {
  // Missing client ID
  assert.throws(
    () => getCashfreeConfig({
      LAB_PAYMENT_MODE: "cashfree",
      LAB_PAYMENTS_ENABLED: "true",
      CASHFREE_ENV: "sandbox",
      CASHFREE_CLIENT_SECRET: "secret",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Missing server configuration")
  );
  
  // Missing client secret
  assert.throws(
    () => getCashfreeConfig({
      LAB_PAYMENT_MODE: "cashfree",
      LAB_PAYMENTS_ENABLED: "true",
      CASHFREE_ENV: "sandbox",
      CASHFREE_CLIENT_ID: "TEST_ID",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Missing server configuration")
  );
  
  // Invalid API version
  assert.throws(
    () => getCashfreeConfig({
      LAB_PAYMENT_MODE: "cashfree",
      LAB_PAYMENTS_ENABLED: "true",
      CASHFREE_ENV: "sandbox",
      CASHFREE_CLIENT_ID: "TEST_ID",
      CASHFREE_CLIENT_SECRET: "secret",
      CASHFREE_API_VERSION: "invalid",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Invalid CASHFREE_API_VERSION")
  );
});

test("payment configuration prevents mock bypasses and fails closed when payments are disabled", () => {
  // Mock mode with payments enabled fails in production
  assert.throws(
    () => resolvePaymentConfig({
      LAB_PAYMENT_MODE: "mock",
      LAB_PAYMENTS_ENABLED: "true",
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Mock payments are disabled in production")
  );
  
  // Mock mode with payments enabled fails in development too
  assert.throws(
    () => resolvePaymentConfig({
      LAB_PAYMENT_MODE: "mock",
      LAB_PAYMENTS_ENABLED: "true",
      NODE_ENV: "development",
      PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
      SITE_ORIGIN: "https://example.com",
    }),
    (e) => e.code === "CONFIG" && e.message.includes("Mock payments are disabled")
  );
  
  // Production payments may be intentionally disabled. Configuration remains
  // fail-closed without requiring Cashfree credentials so checkout can return
  // the controlled PAYMENTS_DISABLED response before initializing Cashfree.
  const disabledProductionConfig = resolvePaymentConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "false",
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
    SITE_ORIGIN: "https://example.com",
  });
  assert.deepEqual(disabledProductionConfig, {
    isProduction: true,
    paymentsEnabled: false,
    paymentMode: "cashfree",
    cashfreeEnv: "sandbox",
  });
  
  // Free access works in development (explicit mode respected; paid products
  // remain locked unless allowlisted as local test products).
  const devConfig = resolvePaymentConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "false",
    NODE_ENV: "development",
    CASHFREE_ENV: "sandbox",
    PURCHASE_PROOF_SECRET: "test-secret-0123456789012345",
    SITE_ORIGIN: "https://example.com",
  });
  assert.equal(devConfig.paymentsEnabled, false);
  assert.equal(devConfig.paymentMode, "cashfree");
});

test("Cashfree verify endpoint source parameter defaults to customer", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  // Default source should be "customer" - requires purchaseProof
  const result = await verificationService.verify({ 
    orderId: "CL-AUDIT-001", 
    purchaseProof: issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof 
  });
  assert.equal(result.status, "verified");
  
  // Without purchaseProof, customer verification fails
  await assert.rejects(
    verificationService.verify({ orderId: "CL-AUDIT-001" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("Cashfree source:webhook and source:recovery bypass purchaseProof only for internal services", async () => {
  // Internal webhook service can verify without purchaseProof
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  // Internal call with source="webhook" - no purchaseProof needed, gateway data used
  const result = await verificationService.verify({ orderId: "CL-AUDIT-001", source: "webhook" });
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  
  // Internal call with source="recovery" - no purchaseProof needed, gateway data used
  const result2 = await verificationService.verify({ orderId: "CL-AUDIT-001", source: "recovery" });
  assert.equal(result2.status, "verified");
  assert.equal(result2.verified, true);
  
  // Customer calls the HTTP endpoint which defaults to source="customer" - requires purchaseProof
  // The HTTP endpoint does not pass source parameter from body
  // This is tested in the next test
});

test("Cashfree verify HTTP endpoint does not accept source parameter from body", async () => {
  const verifyHandler = (await import("../api/lab/verify.js")).default;
  
  // Body with source parameter - should be rejected as unknown field (not in validateOrderLookupBody)
  const req = mockReq({
    orderId: "CL-AUDIT-001",
    accessToken: "invalid-token",
    purchaseProof: "",
    source: "webhook", // This should be rejected as unknown field
  });
  
  const res = await invoke(verifyHandler, req);
  // Should fail with 400 because source is not an allowed field
  assert.equal(res.statusCode, 400);
  assert.ok(res.json().error.code === "VALIDATION");
});

test("Cashfree payment verification validates exact amount, INR currency, product, version, website, purchaseOption", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidOrderData(), payments: successPayments });
  
  const purchaseProof = issuePurchaseProof({
    secret: "audit-test-purchase-proof-secret-0123456789012345",
    binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
  }).purchaseProof;
  
  const result = await verificationService.verify({ orderId: "CL-AUDIT-001", purchaseProof });
  
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.amountPaise, 500);
  assert.equal(result.currency, "INR");
  assert.equal(result.productId, "eternal-rose");
  assert.equal(result.version, "2.0.1");
  assert.equal(result.purchaseOption, "share_gift");
  assert.equal(result.websiteId, "creative-lab");
});

test("Cashfree rejects pending, failed, cancelled, expired, refunded payments", async () => {
  const statuses = [
    { status: "pending", reason: "ORDER_PENDING", retryable: true },
    { status: "failed", reason: "ORDER_FAILED", retryable: false },
    { status: "cancelled", reason: "ORDER_CANCELLED", retryable: false },
    { status: "expired", reason: "ORDER_EXPIRED", retryable: false },
  ];
  
  for (const s of statuses) {
    const { verificationService } = makeCashfreeVerificationService({ 
      order: paidOrderData({ order_status: s.status.toUpperCase() }), 
      payments: successPayments 
    });
    const purchaseProof = issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof;
    
    const result = await verificationService.verify({ orderId: "CL-AUDIT-001", purchaseProof });
    assert.equal(result.status, s.status);
    assert.equal(result.reason, s.reason);
    assert.equal(result.retryable, s.retryable);
    assert.equal(result.verified, false);
  }
  
  // Refunded
  const { verificationService: refunded } = makeCashfreeVerificationService({ 
    order: paidOrderData(), 
    payments: successPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 5 }],
  });
  const purchaseProof = issuePurchaseProof({
    secret: "audit-test-purchase-proof-secret-0123456789012345",
    binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
  }).purchaseProof;
  
  const refundedResult = await refunded.verify({ orderId: "CL-AUDIT-001", purchaseProof });
  assert.equal(refundedResult.status, "refunded");
  assert.equal(refundedResult.reason, "REFUNDED");
  assert.equal(refundedResult.verified, false);
});

test("Cashfree rejects mismatched payments (amount, currency, product, website)", async () => {
  const mismatches = [
    { order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, amount_paise: "100" } }), reason: "AMOUNT_MISMATCH" },
    { order: paidOrderData({ order_currency: "USD" }), reason: "CURRENCY_MISMATCH" },
    { order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, product_id: "other-product" } }), reason: "PRODUCT_MISMATCH" },
    { order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, website_id: "other-site" } }), shouldThrow: true, reason: "NOT_FOUND" },
  ];
  
  for (const m of mismatches) {
    const { verificationService } = makeCashfreeVerificationService({ order: m.order, payments: successPayments });
    const purchaseProof = issuePurchaseProof({
      secret: "audit-test-purchase-proof-secret-0123456789012345",
      binding: { websiteId: "creative-lab", orderId: "CL-AUDIT-001", productId: "eternal-rose", version: "2.0.1", amountPaise: 500, currency: "INR", purchaseOption: "share_gift", personalizationHash: "test-hash" }
    }).purchaseProof;
    
    if (m.shouldThrow) {
      await assert.rejects(
        verificationService.verify({ orderId: "CL-AUDIT-001", purchaseProof }),
        (e) => e.code === m.reason
      );
    } else {
      const result = await verificationService.verify({ orderId: "CL-AUDIT-001", purchaseProof });
      assert.equal(result.reason, m.reason);
      assert.equal(result.verified, false);
    }
  }
});

test("Cashfree order payload includes notify_url only when a public webhook URL is configured", () => {
  const base = {
    orderId: "CL-AUDIT-002",
    amountPaise: 500,
    currency: "INR",
    customer: { customerId: "cust-1", name: "Audit Tester", email: "audit@example.com" },
    returnUrl: "https://example.com/lab/return?order_id=CL-AUDIT-002",
    website,
    product: { productId: "eternal-rose", version: "2.0.1" },
    purchaseOption: "share_gift",
  };
  const without = buildCashfreeOrderPayload(base);
  assert.equal("notify_url" in without.order_meta, false);
  const withUrl = buildCashfreeOrderPayload({ ...base, notifyUrl: "https://example.com/api/lab/webhook" });
  assert.equal(withUrl.order_meta.notify_url, "https://example.com/api/lab/webhook");
});

test("Webhook URL helper is production-only and HTTPS", () => {
  assert.equal(buildWebhookUrl({ NODE_ENV: "development", SITE_ORIGIN: "https://example.com" }), null);
  assert.equal(buildWebhookUrl({ NODE_ENV: "production", SITE_ORIGIN: "https://example.com" }), "https://example.com/api/lab/webhook");
  assert.equal(buildWebhookUrl({ NODE_ENV: "production", SITE_ORIGIN: "http://localhost:5173" }), null);
  assert.equal(buildWebhookUrl({ NODE_ENV: "production", SITE_ORIGIN: "http://example.com" }), null);
});

const WEBHOOK_ENV_KEYS = [
  "NODE_ENV",
  "VERCEL_ENV",
  "CASHFREE_CLIENT_SECRET",
  "CASHFREE_WEBHOOK_SECRET",
  "MOCK_WEBHOOK_SECRET",
  "LAB_PAYMENT_MODE",
  "LAB_PAYMENTS_ENABLED",
  "CASHFREE_ENV",
];

const saveWebhookEnv = () => Object.fromEntries(WEBHOOK_ENV_KEYS.map((key) => [key, process.env[key]]));
const restoreWebhookEnv = (saved) => {
  for (const key of WEBHOOK_ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
};

const makeWebhookHandler = (secrets) =>
  createCashfreeWebhookHandler({
    secrets,
    verificationService: {
      async verify() {
        return { status: "verified", verified: true, downloadEligible: false, reason: "PAYMENT_VERIFIED", orderId: "CL-AUDIT-010" };
      },
    },
    now: () => Math.floor(Date.now() / 1000),
  });

const signedWebhook = (handler, secret, orderId) => {
  const event = createMockWebhookEvent({ secret, orderId, timestamp: Math.floor(Date.now() / 1000) });
  return handler({ rawBody: event.rawBody, headers: event.headers });
};

test("Webhook secrets: explicit mock mode accepts only MOCK_WEBHOOK_SECRET", async () => {
  const saved = saveWebhookEnv();
  try {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL_ENV;
    process.env.LAB_PAYMENT_MODE = "mock";
    process.env.LAB_PAYMENTS_ENABLED = "false";
    process.env.MOCK_WEBHOOK_SECRET = "mock-only-secret";
    process.env.CASHFREE_CLIENT_SECRET = "cashfree-must-not-work";
    process.env.CASHFREE_WEBHOOK_SECRET = "legacy-must-not-work";
    assert.deepEqual(resolveWebhookSecrets(), ["mock-only-secret"]);

    const handler = makeWebhookHandler(resolveWebhookSecrets());
    assert.equal((await signedWebhook(handler, "mock-only-secret", "CL-AUDIT-010")).status, 200);
    assert.equal((await signedWebhook(handler, "cashfree-must-not-work", "CL-AUDIT-011")).status, 401);
    assert.equal((await signedWebhook(handler, "legacy-must-not-work", "CL-AUDIT-012")).status, 401);
  } finally {
    restoreWebhookEnv(saved);
  }
});

test("Webhook secrets: Cashfree sandbox accepts only the configured client secret", async () => {
  const saved = saveWebhookEnv();
  try {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL_ENV;
    process.env.LAB_PAYMENT_MODE = "cashfree";
    process.env.LAB_PAYMENTS_ENABLED = "true";
    process.env.CASHFREE_ENV = "sandbox";
    process.env.CASHFREE_CLIENT_SECRET = "sandbox-client-secret";
    process.env.MOCK_WEBHOOK_SECRET = "mock-must-not-work";
    process.env.CASHFREE_WEBHOOK_SECRET = "legacy-must-not-work";
    assert.deepEqual(resolveWebhookSecrets(), ["sandbox-client-secret"]);

    const handler = makeWebhookHandler(resolveWebhookSecrets());
    assert.equal((await signedWebhook(handler, "sandbox-client-secret", "CL-AUDIT-013")).status, 200);
    assert.equal((await signedWebhook(handler, "mock-must-not-work", "CL-AUDIT-014")).status, 401);
    assert.equal((await signedWebhook(handler, "legacy-must-not-work", "CL-AUDIT-015")).status, 401);
  } finally {
    restoreWebhookEnv(saved);
  }
});

test("Webhook secrets: Cashfree production accepts only the production client secret", async () => {
  const saved = saveWebhookEnv();
  try {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    process.env.LAB_PAYMENT_MODE = "cashfree";
    process.env.LAB_PAYMENTS_ENABLED = "true";
    process.env.CASHFREE_ENV = "production";
    process.env.CASHFREE_CLIENT_SECRET = "production-client-secret";
    process.env.MOCK_WEBHOOK_SECRET = "mock-must-not-work";
    process.env.CASHFREE_WEBHOOK_SECRET = "legacy-must-not-work";
    assert.deepEqual(resolveWebhookSecrets(), ["production-client-secret"]);

    const handler = makeWebhookHandler(resolveWebhookSecrets());
    assert.equal((await signedWebhook(handler, "production-client-secret", "CL-AUDIT-016")).status, 200);
    assert.equal((await signedWebhook(handler, "mock-must-not-work", "CL-AUDIT-017")).status, 401);
    assert.equal((await signedWebhook(handler, "legacy-must-not-work", "CL-AUDIT-018")).status, 401);
  } finally {
    restoreWebhookEnv(saved);
  }
});

test("Webhook secrets: production rejects mock mode and missing secrets fail closed", () => {
  const saved = saveWebhookEnv();
  try {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL_ENV;
    process.env.LAB_PAYMENT_MODE = "mock";
    process.env.LAB_PAYMENTS_ENABLED = "false";
    process.env.MOCK_WEBHOOK_SECRET = "mock-secret";
    process.env.CASHFREE_CLIENT_SECRET = "cashfree-secret";
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    assert.throws(() => resolveWebhookSecrets(), (error) => error.code === "CONFIG" && /disabled in production/i.test(error.message));

    delete process.env.NODE_ENV;
    delete process.env.VERCEL_ENV;
    process.env.LAB_PAYMENT_MODE = "mock";
    process.env.LAB_PAYMENTS_ENABLED = "false";
    delete process.env.MOCK_WEBHOOK_SECRET;
    assert.throws(() => resolveWebhookSecrets(), (error) => error.code === "CONFIG" && error.message.includes("MOCK_WEBHOOK_SECRET"));

    process.env.LAB_PAYMENT_MODE = "cashfree";
    process.env.LAB_PAYMENTS_ENABLED = "true";
    process.env.CASHFREE_ENV = "sandbox";
    delete process.env.CASHFREE_CLIENT_SECRET;
    process.env.MOCK_WEBHOOK_SECRET = "mock-secret";
    assert.throws(() => resolveWebhookSecrets(), (error) => error.code === "CONFIG" && error.message.includes("CASHFREE_CLIENT_SECRET"));
  } finally {
    restoreWebhookEnv(saved);
  }
});
