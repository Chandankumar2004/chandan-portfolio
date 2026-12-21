import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCashfreeWebhookHandler, computeWebhookSignature, createInMemoryEventTracker, verifyWebhookSignature } from "../api/_lib/cashfreeWebhook.js";
import { createCreativeLabVerificationService, createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { createMockPaymentAdapter } from "../api/_lib/mockPaymentAdapter.js";
import { getMockWebhookSecret, createMockWebhookEvent } from "../api/_lib/mockWebhook.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { issuePurchaseProof } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "demo-ll-vintage,demo-gc-birthday,eternal-rose";
process.env.PURCHASE_PROOF_SECRET = "verification-test-local-secret-0123456789012345";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const verifyHandler = (await import("../api/lab/verify.js")).default;
const checkoutHandler = (await import("../api/lab/checkout.js")).default;
const simulateHandler = (await import("../api/lab/simulate.js")).default;

const website = getWebsiteConfig("creative-lab");
const customer = { name: "Verify Tester", email: "verify@example.com" };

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

const setupMockOrder = async ({ outcome = "success", priceresolver } = {}) => {
  const adapter = createMockPaymentAdapter();
  const payments = createPaymentServiceForWebsiteLocal(adapter, priceresolver);
  const verification = createPaymentVerificationService({ adapter, mode: "mock", website });
  const order = await payments.createOrder({ productId: "paid-4900", customer, idempotencyKey: `verify-${Date.now()}-${Math.floor(Math.random() * 1e9)}` });
  if (outcome !== "none") {
    payments.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome });
  }
  return { adapter, payments, verification, order };
};

function createPaymentServiceForWebsiteLocal(adapter, resolver) {
  const resolveProduct =
    resolver ||
    ((productId) => {
      if (productId === "paid-4900") return { productId, title: "Paid Item", version: "1.0.0", pricePaise: 4900 };
      throw new Error("unknown product");
    });
  const { createPaymentService } = paymentServiceModule;
  return createPaymentService({ adapter, mode: "mock", website, resolveProduct, env: process.env });
}

const paymentServiceModule = await import("../api/_lib/paymentService.js");

test("mock verification succeeds only for independently simulated paid orders", async () => {
  const { verification, order } = await setupMockOrder({ outcome: "success" });
  const result = await verification.verify({ orderId: order.orderId, accessToken: order.accessToken });
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.downloadEligible, true);
  assert.equal(result.amountPaise, 4900);
  assert.equal(result.currency, "INR");
  assert.equal(result.reason, "PAYMENT_VERIFIED");
});

test("fake browser success claims never verify a pending order", async () => {
  const { verification, order } = await setupMockOrder({ outcome: "none" });
  const result = await verification.verify({ orderId: order.orderId, accessToken: order.accessToken });
  assert.equal(result.status, "pending");
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
});

test("mock verification maps failed, cancelled, expired and refunded states", async () => {
  const cases = [
    ["failed", "failed"],
    ["cancelled", "cancelled"],
    ["expire", "expired"],
    ["refund", "refunded"],
  ];
  for (const [outcomeInput, expected] of cases) {
    const { verification, order } = await setupMockOrder({ outcome: outcomeInput === "refund" ? "success" : outcomeInput });
    if (outcomeInput === "refund") {
      const adapter = verification; // simulate refund through payments service below
      void adapter;
    }
    if (outcomeInput === "refund") {
      // Re-create with direct adapter simulation for refund path.
      const fresh = await setupMockOrder({ outcome: "success" });
      fresh.payments.simulate({ orderId: fresh.order.orderId, accessToken: fresh.order.accessToken, outcome: "refund" });
      const refunded = await fresh.verification.verify({ orderId: fresh.order.orderId, accessToken: fresh.order.accessToken });
      assert.equal(refunded.status, "refunded");
      assert.equal(refunded.downloadEligible, false);
      continue;
    }
    const result = await verification.verify({ orderId: order.orderId, accessToken: order.accessToken });
    assert.equal(result.status, expected);
    assert.equal(result.verified, false);
  }
});

test("invalid purchase tokens are refused in mock mode", async () => {
  const { verification, order } = await setupMockOrder({ outcome: "success" });
  await assert.rejects(verification.verify({ orderId: order.orderId, accessToken: "wrong-token-123456789" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verification.verify({ orderId: order.orderId, accessToken: "" }), (e) => e.code === "FORBIDDEN");
});

test("verification uses immutable purchase-time pricing, not the current catalogue price", async () => {
  let currentPrice = 4900;
  const resolver = (productId) => ({ productId, title: "Paid Item", version: "2.0.0", pricePaise: currentPrice });
  const { verification, order } = await setupMockOrder({ outcome: "success", priceresolver: resolver });
  assert.equal(order.amountPaise, 4900);
  currentPrice = 9900; // catalogue price changes after purchase
  const result = await verification.verify({ orderId: order.orderId, accessToken: order.accessToken });
  assert.equal(result.status, "verified");
  assert.equal(result.amountPaise, 4900);
});

const cashfreeConfig = {
  clientId: "TEST_ID",
  clientSecret: "test-secret-never-logged",
  environment: "sandbox",
  apiVersion: "2026-01-01",
  baseUrl: "https://sandbox.cashfree.com/pg/orders",
};

const makeCashfreeService = ({ order, payments = [], refunds = [], failOn = null, validateBinding, timeoutMs } = {}) => {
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
  const purchaseProofSecret = "test-purchase-proof-secret";
  const { purchaseProof } = issuePurchaseProof({
    secret: purchaseProofSecret,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-20261209-TESTORDER1",
      productId: "demo-ll-vintage",
      version: "1.0.0",
      amountPaise: 4900,
      currency: "INR",
    },
  });
  const service = createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: validateBinding || (({ productId }) => productId === "demo-ll-vintage"),
    purchaseProofSecret,
  });
  return {
    mode: service.mode,
    website: service.website,
    verify: (args) => service.verify({ purchaseProof, ...args }),
  };
};

const paidOrderData = (overrides = {}) => ({
  order_id: "CL-20261209-TESTORDER1",
  order_status: "PAID",
  order_amount: 49,
  order_currency: "INR",
  order_tags: {
    website_id: "creative-lab",
    product_id: "demo-ll-vintage",
    product_version: "1.0.0",
    amount_paise: "4900",
    source: "creative-lab",
  },
  ...overrides,
});

const successPayments = [{ cf_payment_id: "cf_1", payment_status: "SUCCESS", payment_amount: 49, payment_currency: "INR", payment_group: "upi" }];

test("Cashfree verification re-fetches order, payment and refunds before granting eligibility", async () => {
  const service = makeCashfreeService({ order: paidOrderData(), payments: successPayments, refunds: [] });
  const result = await service.verify({ orderId: "CL-20261209-TESTORDER1" });
  assert.equal(result.status, "verified");
  assert.equal(result.downloadEligible, true);
  assert.equal(result.productId, "demo-ll-vintage");
  assert.equal(result.amountPaise, 4900);
});

test("Cashfree verification rejects amount, currency, product and website mismatches", async () => {
  const amountMismatch = makeCashfreeService({
    order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, amount_paise: "100" } }),
    payments: successPayments,
  });
  assert.equal((await amountMismatch.verify({ orderId: "CL-20261209-TESTORDER1" })).reason, "AMOUNT_MISMATCH");

  const currencyMismatch = makeCashfreeService({ order: paidOrderData({ order_currency: "USD" }), payments: successPayments });
  assert.equal((await currencyMismatch.verify({ orderId: "CL-20261209-TESTORDER1" })).reason, "CURRENCY_MISMATCH");

  const paymentAmountMismatch = makeCashfreeService({
    order: paidOrderData(),
    payments: [{ ...successPayments[0], payment_amount: 1 }],
  });
  assert.equal((await paymentAmountMismatch.verify({ orderId: "CL-20261209-TESTORDER1" })).reason, "AMOUNT_MISMATCH");

  const productMismatch = makeCashfreeService({ order: paidOrderData(), payments: successPayments, validateBinding: () => false });
  assert.equal((await productMismatch.verify({ orderId: "CL-20261209-TESTORDER1" })).reason, "PRODUCT_MISMATCH");

  const otherWebsite = makeCashfreeService({
    order: paidOrderData({ order_tags: { ...paidOrderData().order_tags, website_id: "other-site" } }),
    payments: successPayments,
  });
  await assert.rejects(otherWebsite.verify({ orderId: "CL-20261209-TESTORDER1" }), (e) => e.code === "NOT_FOUND");
});

test("Cashfree verification refuses unpaid, missing-payment and refunded states; fails closed on gateway errors", async () => {
  const pending = makeCashfreeService({ order: paidOrderData({ order_status: "ACTIVE" }) });
  assert.equal((await pending.verify({ orderId: "CL-20261209-TESTORDER1" })).status, "pending");

  const noPayment = makeCashfreeService({ order: paidOrderData(), payments: [] });
  const noPaymentResult = await noPayment.verify({ orderId: "CL-20261209-TESTORDER1" });
  assert.equal(noPaymentResult.status, "unverified");
  assert.equal(noPaymentResult.reason, "PAYMENT_NOT_CONFIRMED");

  const refunded = makeCashfreeService({
    order: paidOrderData(),
    payments: successPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 49 }],
  });
  const refundedResult = await refunded.verify({ orderId: "CL-20261209-TESTORDER1" });
  assert.equal(refundedResult.status, "refunded");
  assert.equal(refundedResult.downloadEligible, false);

  const refundUnknown = makeCashfreeService({ order: paidOrderData(), payments: successPayments, failOn: "refunds" });
  const refundUnknownResult = await refundUnknown.verify({ orderId: "CL-20261209-TESTORDER1" });
  assert.equal(refundUnknownResult.status, "unverified");
  assert.equal(refundUnknownResult.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(refundUnknownResult.retryable, true);

  const gatewayDown = makeCashfreeService({ order: paidOrderData(), failOn: "order" });
  assert.equal((await gatewayDown.verify({ orderId: "CL-20261209-TESTORDER1" })).reason, "GATEWAY_UNAVAILABLE");

  const slow = makeCashfreeService({ order: paidOrderData(), failOn: "timeout", timeoutMs: 40 });
  const slowResult = await slow.verify({ orderId: "CL-20261209-TESTORDER1" });
  assert.equal(slowResult.status, "unverified");
  assert.equal(slowResult.reason, "GATEWAY_TIMEOUT");
});

test("webhook signatures verify against the exact raw body with timing-safe comparison", () => {
  const secret = "webhook-test-secret";
  const event = createMockWebhookEvent({ secret, orderId: "CL-20261209-TESTORDER1" });
  assert.equal(
    verifyWebhookSignature({ secret, timestamp: event.headers["x-webhook-timestamp"], signature: event.headers["x-webhook-signature"], rawBody: event.rawBody }),
    true
  );
  const tampered = event.rawBody.replace("4900", "100");
  assert.equal(
    verifyWebhookSignature({ secret, timestamp: event.headers["x-webhook-timestamp"], signature: event.headers["x-webhook-signature"], rawBody: tampered }),
    false
  );
});

const silentLogger = { info() {} };

const makeWebhook = ({ service, tracker } = {}) =>
  createCashfreeWebhookHandler({
    secret: "webhook-test-secret",
    verificationService: service || makeCashfreeService({ order: paidOrderData(), payments: successPayments }),
    eventTracker: tracker || null,
    logger: silentLogger,
  });

test("valid signed webhook verifies independently; tampered, stale and malformed events are rejected", async () => {
  const handler = makeWebhook();
  const event = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1" });
  const ok = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.verified, true);
  assert.equal(ok.body.downloadEligible, true);

  const tamperedEvent = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1" });
  const tampered = await handler({ rawBody: tamperedEvent.rawBody.replace("49", "1"), headers: tamperedEvent.headers });
  assert.equal(tampered.status, 401);

  const staleTs = Math.floor(Date.now() / 1000) - 3600;
  const stale = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1", timestamp: staleTs });
  const staleResult = await handler({ rawBody: stale.rawBody, headers: stale.headers });
  assert.equal(staleResult.status, 400);
  assert.equal(staleResult.body.error, "STALE_TIMESTAMP");

  const { computeWebhookSignature } = webhookModule;
  const malformedBody = "{not-json";
  const malformedTs = String(Math.floor(Date.now() / 1000));
  const malformed = await handler({
    rawBody: malformedBody,
    headers: {
      "x-webhook-timestamp": malformedTs,
      "x-webhook-signature": computeWebhookSignature("webhook-test-secret", malformedTs, malformedBody),
    },
  });
  // Signature covers the (malformed) body, so it reaches JSON parsing.
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.error, "MALFORMED_JSON");
});

const webhookModule = await import("../api/_lib/cashfreeWebhook.js");

test("duplicate and replayed webhook events are tracked locally; out-of-order events cannot regress gateway truth", async () => {
  const tracker = createInMemoryEventTracker();
  const handler = makeWebhook({ tracker });
  const event = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1" });
  const first = await handler({ rawBody: event.rawBody, headers: event.headers });
  const second = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(first.body.duplicate, false);
  assert.equal(second.body.duplicate, true);
  assert.equal(second.status, 200);
  assert.equal(tracker._size(), 1);

  const failedEvent = createMockWebhookEvent({ secret: "webhook-test-secret", type: "PAYMENT_FAILED_WEBHOOK", orderId: "CL-20261209-TESTORDER1" });
  const outOfOrder = await handler({ rawBody: failedEvent.rawBody, headers: failedEvent.headers });
  assert.equal(outOfOrder.body.verified, true);
  assert.equal(outOfOrder.body.status, "verified");
});

test("concurrent signed webhook deliveries report a local duplicate without suppressing gateway truth", async () => {
  const tracker = createInMemoryEventTracker();
  let verificationCalls = 0;
  const handler = makeWebhook({
    tracker,
    service: {
      async verify() {
        verificationCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return { status: "verified", verified: true, downloadEligible: true };
      },
    },
  });
  const event = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1" });
  const [first, second] = await Promise.all([
    handler({ rawBody: event.rawBody, headers: event.headers }),
    handler({ rawBody: event.rawBody, headers: event.headers }),
  ]);
  assert.deepEqual([first.body.duplicate, second.body.duplicate], [false, true]);
  assert.equal(first.body.verified, true);
  assert.equal(second.body.verified, true);
  assert.equal(verificationCalls, 2, "duplicate delivery still performs authoritative read-only gateway verification");
});

test("webhook returns 502 when gateway verification is unavailable so the provider retries", async () => {
  const handler = makeWebhook({ service: makeCashfreeService({ order: paidOrderData(), failOn: "order" }) });
  const event = createMockWebhookEvent({ secret: "webhook-test-secret", orderId: "CL-20261209-TESTORDER1" });
  const result = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(result.status, 502);
});

test("mock verification and webhook secrets are rejected in production", () => {
  assert.throws(
    () => createCreativeLabVerificationService({ LAB_PAYMENT_MODE: "mock", NODE_ENV: "production" }),
    (e) => e.code === "CONFIG"
  );
  assert.throws(() => getMockWebhookSecret({ NODE_ENV: "production" }), (e) => e.code === "CONFIG");
  assert.throws(
    () => createCreativeLabVerificationService({ LAB_PAYMENT_MODE: "cashfree", NODE_ENV: "production" }),
    (e) => e.code === "CONFIG"
  );
});

test("verify endpoint runs the local checkout-to-verification flow and rejects fake success fields", async () => {
  const created = await invoke(
    checkoutHandler,
    mockReq({
      productId: "eternal-rose",
      customerName: "Flow User",
      customerEmail: "flow7@example.com",
      idempotencyKey: "verify-flow-0001",
      purchaseOption: "download_source",
    })
  );
  assert.equal(created.statusCode, 201);
  const { orderId, accessToken } = created.json();

  const fakeSuccess = await invoke(verifyHandler, mockReq({ orderId, accessToken, status: "paid", amountPaise: 100 }));
  assert.equal(fakeSuccess.statusCode, 400);
  assert.equal(fakeSuccess.json().error.code, "VALIDATION");

  const simulated = await invoke(simulateHandler, mockReq({ orderId, accessToken, outcome: "success" }));
  assert.equal(simulated.statusCode, 200);

  const verified = await invoke(verifyHandler, mockReq({ orderId, accessToken }));
  assert.equal(verified.statusCode, 200);
  assert.equal(verified.json().status, "verified");
  assert.equal(verified.json().downloadEligible, true);
  assert.equal(verified.json().mode, "mock");
  assert.equal(verified.json().product.id, "eternal-rose");

  const wrongToken = await invoke(verifyHandler, mockReq({ orderId, accessToken: "wrong-token-123456789" }));
  assert.equal(wrongToken.statusCode, 403);
});

test("mock webhook signing uses the dedicated temporary secret and fails closed in production", async () => {
  const secret = getMockWebhookSecret(process.env);
  assert.ok(secret.length > 0);
  const service = makeCashfreeService({ order: paidOrderData(), payments: successPayments });
  const handler = createCashfreeWebhookHandler({ secret, verificationService: service, logger: silentLogger });
  const event = createMockWebhookEvent({ secret, orderId: "CL-20261209-TESTORDER1" });
  const result = await handler({ rawBody: event.rawBody, headers: event.headers });
  assert.equal(result.status, 200);
  assert.equal(result.body.verified, true);

  void createCreativeLabPaymentService;
});

test("Cashfree webhooks accept millisecond timestamps and reject stale millisecond timestamps", async () => {
  const secret = "webhook-test-secret";
  const handler = makeWebhook();
  const base = createMockWebhookEvent({ secret, orderId: "CL-20261209-TESTORDER1" });
  const withTimestamp = (timestamp) => ({
    rawBody: base.rawBody,
    headers: {
      ...base.headers,
      "x-webhook-timestamp": timestamp,
      "x-webhook-signature": computeWebhookSignature(secret, timestamp, base.rawBody),
    },
  });

  const freshHeaders = withTimestamp(String(Date.now()));
  const fresh = await handler({ rawBody: freshHeaders.rawBody, headers: freshHeaders.headers });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.body.verified, true);

  const staleHeaders = withTimestamp(String(Date.now() - 10 * 60 * 1000));
  const stale = await handler({ rawBody: staleHeaders.rawBody, headers: staleHeaders.headers });
  assert.equal(stale.status, 400);
  assert.equal(stale.body.error, "STALE_TIMESTAMP");
});

test("Failed and dropped-payment webhooks are acknowledged but never grant entitlement", async () => {
  const secret = "webhook-test-secret";
  const handler = createCashfreeWebhookHandler({
    secret,
    verificationService: {
      async verify() {
        return { status: "unverified", verified: false, downloadEligible: false, reason: "PAYMENT_NOT_CONFIRMED", retryable: false };
      },
    },
    logger: silentLogger,
  });

  for (const type of ["PAYMENT_FAILED_WEBHOOK", "PAYMENT_USER_CANCELLED_WEBHOOK"]) {
    const event = createMockWebhookEvent({ secret, type, orderId: "CL-20261209-TESTORDER1" });
    const result = await handler({ rawBody: event.rawBody, headers: event.headers });
    assert.equal(result.status, 200);
    assert.equal(result.body.verified, false);
    assert.equal(result.body.downloadEligible, false);
  }
});
