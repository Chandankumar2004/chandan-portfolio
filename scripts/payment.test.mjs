import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";

import { buildCashfreeOrderPayload, createCashfreePaymentAdapter, normalizeCashfreeOrder } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabProductResolver } from "../api/_lib/creativeLabPayments.js";
import { createMockPaymentAdapter } from "../api/_lib/mockPaymentAdapter.js";
import { getCashfreeConfig, resolvePaymentConfig, resolvePaymentMode } from "../api/_lib/paymentConfig.js";
import { PaymentError } from "../api/_lib/paymentErrors.js";
import { generateOrderId, normalizePaymentStatus } from "../api/_lib/paymentOrders.js";
import { createPaymentService, createPaymentServiceForWebsite } from "../api/_lib/paymentService.js";
import { getWebsiteConfig, buildReturnUrl } from "../api/_lib/paymentWebsites.js";

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "eternal-rose";
process.env.PURCHASE_PROOF_SECRET = "payment-test-local-secret-0123456789012345";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const checkoutHandler = (await import("../api/lab/checkout.js")).default;
const orderStatusHandler = (await import("../api/lab/order-status.js")).default;
const simulateHandler = (await import("../api/lab/simulate.js")).default;

const DEV_ENV = { LAB_PAYMENT_MODE: "mock", LAB_PAYMENTS_ENABLED: "false", PURCHASE_PROOF_SECRET: "payment-test-local-secret-0123456789012345" };
const fakeResolver = (productId) => {
  if (productId === "paid-4900") return { productId, title: "Paid Item", version: "1.0.0", pricePaise: 4900 };
  if (productId === "free-item") return { productId, title: "Free Item", version: "1.0.0", pricePaise: 0 };
  throw new PaymentError("Product not found.", "NOT_FOUND");
};

const makeService = (env = DEV_ENV, deps = {}) =>
  createPaymentServiceForWebsite(env, "creative-lab", fakeResolver, {
    mockAdapter: createMockPaymentAdapter({ now: deps.now, ttlMs: deps.ttlMs }),
    fetchImpl: deps.fetchImpl,
  });

const customer = { name: "Test User", email: "test@example.com" };

const mockReq = (body, { method = "POST", headers = {}, raw } = {}) => {
  const data = raw ?? JSON.stringify(body);
  const req = Readable.from([Buffer.from(data)]);
  req.method = method;
  req.headers = headers;
  req.url = "/api/lab/checkout";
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

const rejectsWithCode = async (promise, code) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    return true;
  });
};

test("payment mode resolves explicitly and defaults fail-safe", () => {
  assert.equal(resolvePaymentMode({ LAB_PAYMENT_MODE: "mock", LAB_PAYMENTS_ENABLED: "false" }), "mock");
  assert.equal(resolvePaymentMode({ LAB_PAYMENT_MODE: "cashfree", LAB_PAYMENTS_ENABLED: "true" }), "cashfree");
  // In development, LAB_PAYMENT_MODE defaults to "mock" when not set
  assert.equal(resolvePaymentMode({ LAB_PAYMENTS_ENABLED: "false" }), "mock");
  assert.throws(() => resolvePaymentMode({ LAB_PAYMENT_MODE: "mock", LAB_PAYMENTS_ENABLED: "false", NODE_ENV: "production" }), (e) => e.code === "CONFIG");
  assert.throws(() => resolvePaymentMode({ LAB_PAYMENT_MODE: "cashfree", LAB_PAYMENTS_ENABLED: "true", NODE_ENV: "production" }), (e) => e.code === "CONFIG");
  assert.throws(() => resolvePaymentMode({ LAB_PAYMENT_MODE: "razorpay", LAB_PAYMENTS_ENABLED: "false" }), (e) => e.code === "CONFIG");
});

test("mock mode is rejected in production and Cashfree never falls back to mock", async () => {
  assert.throws(
    () => createPaymentServiceForWebsite({ LAB_PAYMENT_MODE: "mock", NODE_ENV: "production", PURCHASE_PROOF_SECRET: "test-secret-0123456789012345" }, "creative-lab", fakeResolver),
    (error) => error.code === "CONFIG"
  );
  assert.throws(
    () => createPaymentServiceForWebsite({ LAB_PAYMENT_MODE: "cashfree", NODE_ENV: "production", LAB_PAYMENTS_ENABLED: "true", CASHFREE_ENV: "production", PURCHASE_PROOF_SECRET: "test-secret-0123456789012345" }, "creative-lab", fakeResolver),
    (error) => error.code === "CONFIG" && /CASHFREE_CLIENT_ID/.test(error.message)
  );
});

test("Cashfree config validates credentials, environment and API version", () => {
  assert.throws(() => getCashfreeConfig({ LAB_PAYMENT_MODE: "cashfree", LAB_PAYMENTS_ENABLED: "true" }), (e) => e.code === "CONFIG");
  const config = getCashfreeConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "secret-value",
    CASHFREE_ENV: "sandbox",
  });
  assert.equal(config.environment, "sandbox");
  assert.equal(config.apiVersion, "2026-01-01");
  assert.match(config.baseUrl, /^https:\/\/sandbox\.cashfree\.com\/pg\/orders$/);
  const prod = getCashfreeConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_CLIENT_ID: "ID",
    CASHFREE_CLIENT_SECRET: "secret",
    CASHFREE_ENV: "production",
  });
  assert.match(prod.baseUrl, /^https:\/\/api\.cashfree\.com\/pg\/orders$/);
});

test("order IDs are prefixed, bounded and globally unique", () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i += 1) {
    const id = generateOrderId("CL");
    assert.match(id, /^CL-[A-Za-z0-9_-]{10,40}$/);
    assert.ok(id.length >= 3 && id.length <= 45);
    seen.add(id);
  }
  assert.equal(seen.size, 1000);
  const a = generateOrderId("CL");
  const b = generateOrderId("WB");
  assert.notEqual(a, b);
  assert.throws(() => generateOrderId("toolongprefix"), (e) => e.code === "CONFIG");
});

test("normalized statuses never map unknown provider states to paid", () => {
  assert.equal(normalizePaymentStatus("PAID"), "paid");
  assert.equal(normalizePaymentStatus("ACTIVE"), "pending");
  assert.equal(normalizePaymentStatus("EXPIRED"), "expired");
  assert.equal(normalizePaymentStatus("CANCELLED"), "cancelled");
  assert.equal(normalizePaymentStatus("SOMETHING_NEW"), "failed");
  assert.equal(normalizePaymentStatus(""), "failed");
});

test("return URLs are built only from trusted server origins", () => {
  const website = getWebsiteConfig("creative-lab");
  const url = buildReturnUrl(website, "CL-20261209-ABC123", { SITE_ORIGIN: "http://localhost:5173" });
  assert.equal(url, "http://localhost:5173/lab/return?order_id=CL-20261209-ABC123");
  assert.throws(() => buildReturnUrl(website, "bad id/with/slashes", { SITE_ORIGIN: "http://localhost:5173" }), (e) => e.code === "VALIDATION");
});

test("mock service creates orders bound to website, product, version, amount and currency", async () => {
  const service = makeService();
  const order = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "key-0001-abcd" });
  assert.equal(order.websiteId, "creative-lab");
  assert.equal(order.productId, "paid-4900");
  assert.equal(order.version, "1.0.0");
  assert.equal(order.amountPaise, 4900);
  assert.equal(order.currency, "INR");
  assert.equal(order.status, "pending");
  assert.match(order.orderId, /^CL-/);
  assert.equal(typeof order.accessToken, "string");
  assert.ok(order.accessToken.length >= 32);
});

test("all simulated payment states are reachable and refuse to move on from final states", async () => {
  const outcomes = [
    ["success", "paid"],
    ["failed", "failed"],
    ["pending", "pending"],
    ["cancelled", "cancelled"],
    ["expire", "expired"],
  ];
  for (const [outcome, expected] of outcomes) {
    const service = makeService();
    const order = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: `key-${outcome}-01` });
    const simulated = await service.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome });
    assert.equal(simulated.status, expected);
    const status = await service.getStatus({ orderId: order.orderId, accessToken: order.accessToken });
    assert.equal(status.status, expected);
  }

  const service = makeService();
  const order = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "key-final-01" });
  await service.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" });
  await assert.rejects(
    service.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome: "failed" }),
    (e) => e.code === "VALIDATION"
  );
});

test("pending mock orders expire after their TTL", async () => {
  let nowMs = Date.parse("2026-12-09T10:00:00Z");
  const service = makeService(DEV_ENV, { now: () => new Date(nowMs), ttlMs: 1000 });
  const order = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "key-ttl-0001" });
  nowMs += 5000;
  const status = await service.getStatus({ orderId: order.orderId, accessToken: order.accessToken });
  assert.equal(status.status, "expired");
});

test("duplicate submissions reuse the same order; conflicting reuse is rejected", async () => {
  const adapter = createMockPaymentAdapter();
  const service = createPaymentServiceForWebsite(DEV_ENV, "creative-lab", fakeResolver, { mockAdapter: adapter });
  const first = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "dup-key-0001" });
  const second = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "dup-key-0001" });
  assert.equal(second.orderId, first.orderId);
  assert.equal(second.duplicate, true);
  assert.equal(adapter._size(), 1);
  await rejectsWithCode(
    service.createOrder({ productId: "paid-4900", customer: { ...customer, email: "other@example.com" }, idempotencyKey: "dup-key-0001" }),
    "IDEMPOTENCY_CONFLICT"
  );
  const third = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "dup-key-0002" });
  assert.notEqual(third.orderId, first.orderId);
  assert.equal(adapter._size(), 2);
});

test("client-supplied amounts that disagree with the catalogue are rejected before creation", async () => {
  const adapter = createMockPaymentAdapter();
  const service = createPaymentServiceForWebsite(DEV_ENV, "creative-lab", fakeResolver, { mockAdapter: adapter });
  await rejectsWithCode(
    service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "tamper-0001", clientAmountPaise: 100 }),
    "PRICE_MISMATCH"
  );
  assert.equal(adapter._size(), 0);
  const okOrder = await service.createOrder({ productId: "paid-4900", customer, idempotencyKey: "tamper-0002", clientAmountPaise: 4900 });
  assert.equal(okOrder.amountPaise, 4900);
});

test("free products and unknown products cannot enter paid checkout", async () => {
  const service = makeService();
  await rejectsWithCode(service.createOrder({ productId: "free-item", customer, idempotencyKey: "free-key-01" }), "FREE_PRODUCT");
  await rejectsWithCode(service.createOrder({ productId: "missing-item", customer, idempotencyKey: "miss-key-01" }), "NOT_FOUND");
});

test("order status needs the private access token and cannot cross websites", async () => {
  const shared = createMockPaymentAdapter();
  const labService = createPaymentServiceForWebsite(DEV_ENV, "creative-lab", fakeResolver, { mockAdapter: shared });
  const order = await labService.createOrder({ productId: "paid-4900", customer, idempotencyKey: "iso-key-0001" });

  await rejectsWithCode(labService.getStatus({ orderId: order.orderId, accessToken: "wrong-token-value-000000" }), "FORBIDDEN");
  await rejectsWithCode(labService.getStatus({ orderId: order.orderId, accessToken: "" }), "FORBIDDEN");

  const otherWebsiteService = createPaymentService({
    adapter: shared,
    mode: "mock",
    website: { id: "other-site", name: "Other", orderPrefix: "OT", returnPath: "/return", sourceTag: "other" },
    resolveProduct: fakeResolver,
    env: DEV_ENV,
  });
  await rejectsWithCode(otherWebsiteService.getStatus({ orderId: order.orderId, accessToken: order.accessToken }), "NOT_FOUND");
});

test("Creative Lab resolver enforces catalogue, demo and local-test allowlist rules", () => {
  const mockResolver = createCreativeLabProductResolver({ LAB_PAYMENT_MODE: "mock", LAB_PAYMENTS_ENABLED: "false", LAB_LOCAL_TEST_PRODUCTS: "eternal-rose" });
  const allowed = mockResolver("eternal-rose", "download_source");
  assert.equal(allowed.pricePaise, 2900);
  assert.equal(allowed.purchaseOption, "download_source");
  assert.throws(() => mockResolver("eternal-rose", "invalid_option"), (e) => e.code === "PRICE_MISMATCH");
  assert.throws(() => mockResolver("demo-birthday"), (e) => e.code === "NOT_FOUND");
  assert.throws(() => mockResolver("demo-3d-cube"), (e) => e.code === "NOT_FOUND");

  const cashfreeResolver = createCreativeLabProductResolver({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    LAB_LOCAL_TEST_PRODUCTS: "eternal-rose",
  });
  // In cashfree mode, non-demo products are allowed
  const cashfreeAllowed = cashfreeResolver("eternal-rose", "download_source");
  assert.equal(cashfreeAllowed.pricePaise, 2900);
  assert.equal(cashfreeAllowed.purchaseOption, "download_source");
});

test("Cashfree payload uses official fields, trusted tags and UPI-only meta", () => {
  const payload = buildCashfreeOrderPayload({
    orderId: "CL-TEST-1",
    amountPaise: 4900,
    currency: "INR",
    customer: { customerId: "cust_abc", name: "Test User", email: "test@example.com" },
    returnUrl: "http://localhost:5173/lab/return?order_id=CL-TEST-1",
    website: getWebsiteConfig("creative-lab"),
    product: { productId: "demo-ll-vintage", version: "1.0.0" },
    paymentMethods: "upi",
  });
  assert.equal(payload.order_amount, 49);
  assert.equal(payload.order_currency, "INR");
  assert.equal(payload.order_meta.payment_methods, "upi");
  assert.equal(payload.order_tags.website_id, "creative-lab");
  assert.equal(payload.order_tags.product_id, "demo-ll-vintage");
  assert.equal(payload.order_tags.amount_paise, "4900");
  assert.equal(normalizeCashfreeOrder({ order_id: "X", order_status: "PAID", order_amount: 49 }).status, "paid");
});

test("Cashfree payment-methods config: sandbox enables cards+UPI, production preserves UPI-only unless overridden", () => {
  const base = {
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "secret",
  };
  // Sandbox defaults to cards + UPI so test cards are available.
  assert.equal(getCashfreeConfig({ ...base, CASHFREE_ENV: "sandbox" }).paymentMethods, "cc,dc,upi");
  // Production preserves its existing UPI-only default.
  assert.equal(getCashfreeConfig({ ...base, CASHFREE_ENV: "production" }).paymentMethods, "upi");
  // Explicit env override wins for either environment (blank = allow all).
  assert.equal(getCashfreeConfig({ ...base, CASHFREE_ENV: "sandbox", CASHFREE_PAYMENT_METHODS: "upi" }).paymentMethods, "upi");
  assert.equal(getCashfreeConfig({ ...base, CASHFREE_ENV: "sandbox", CASHFREE_PAYMENT_METHODS: "" }).paymentMethods, "");
});

test("Cashfree adapter calls the sandbox endpoint with mocked fetch and safe errors", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 201,
      json: async () => ({ order_id: "CL-TEST-9", payment_session_id: "session-123", order_status: "ACTIVE" }),
    };
  };
  const config = getCashfreeConfig({
    LAB_PAYMENT_MODE: "cashfree",
    LAB_PAYMENTS_ENABLED: "true",
    CASHFREE_CLIENT_ID: "TEST_ID",
    CASHFREE_CLIENT_SECRET: "dont-leak-me",
    CASHFREE_ENV: "sandbox",
  });
  const adapter = createCashfreePaymentAdapter({ config, fetchImpl });
  const product = { productId: "demo-ll-vintage", version: "1.0.0" };
  const result = await adapter.createPayment({
    order: { orderId: "CL-TEST-9", amountPaise: 4900, currency: "INR", expiresAt: null },
    customer: { name: "Test User", email: "test@example.com", phone: undefined },
    returnUrl: "http://localhost:5173/lab/return?order_id=CL-TEST-9",
    website: getWebsiteConfig("creative-lab"),
    product,
  });
  assert.equal(result.checkout.paymentSessionId, "session-123");
  assert.equal(calls[0].url, "https://sandbox.cashfree.com/pg/orders");
  // Sandbox order must allow test cards (not UPI-only).
  assert.match(calls[0].options.body, /"payment_methods":"cc,dc,upi"/);
  assert.equal(calls[0].options.headers["x-api-version"], "2026-01-01");
  assert.equal(calls[0].options.headers["x-idempotency-key"], "CL-TEST-9");
  assert.ok(!calls[0].options.body.includes("dont-leak-me"));

  const failingAdapter = createCashfreePaymentAdapter({
    config,
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ message: "invalid dont-leak-me" }) }),
  });
  await assert.rejects(
    failingAdapter.createPayment({
      order: { orderId: "CL-TEST-9", amountPaise: 4900, currency: "INR", expiresAt: null },
      customer: { name: "Test User", email: "test@example.com" },
      returnUrl: "http://localhost:5173/lab/return?order_id=CL-TEST-9",
      website: getWebsiteConfig("creative-lab"),
      product,
    }),
    (error) => {
      assert.equal(error.code, "UPSTREAM");
      assert.ok(!error.message.includes("dont-leak-me"));
      return true;
    }
  );
});

test("checkout handler creates a bound mock order without leaking internals", async () => {
  const res = await invoke(
    checkoutHandler,
    mockReq({
      productId: "eternal-rose",
      customerName: "Test User",
      customerEmail: "test@example.com",
      idempotencyKey: "handler-key-01",
      purchaseOption: "download_source",
    })
  );
  assert.equal(res.statusCode, 201);
  const data = res.json();
  assert.match(data.orderId, /^CL-/);
  assert.equal(data.amountPaise, 2900);
  assert.equal(data.currency, "INR");
  assert.equal(data.product.id, "eternal-rose");
  assert.equal(data.mode, "mock");
  assert.equal(typeof data.accessToken, "string");
  assert.ok(!JSON.stringify(data).includes("zipPath"));
  assert.ok(!JSON.stringify(data).includes("CASHFREE"));
});

test("checkout handler rejects tampered prices, unsafe fields, unavailable and missing products", async () => {
  const base = {
    productId: "eternal-rose",
    customerName: "Test User",
    customerEmail: "test@example.com",
    purchaseOption: "download_source",
  };
  const tamper = await invoke(
    checkoutHandler,
    mockReq({ ...base, idempotencyKey: "handler-tamper1", amountPaise: 100 })
  );
  assert.equal(tamper.statusCode, 400);
  assert.equal(tamper.json().error.code, "PRICE_MISMATCH");

  const unsafeUrl = await invoke(
    checkoutHandler,
    mockReq({ ...base, idempotencyKey: "handler-unsafe1", returnUrl: "https://evil.example/phish" })
  );
  assert.equal(unsafeUrl.statusCode, 400);
  assert.equal(unsafeUrl.json().error.code, "VALIDATION");

  const notAllowlisted = await invoke(
    checkoutHandler,
    mockReq({ ...base, productId: "demo-3d-cube", idempotencyKey: "handler-nope001" })
  );
  assert.equal(notAllowlisted.statusCode, 404);

  const invalidOption = await invoke(
    checkoutHandler,
    mockReq({ ...base, idempotencyKey: "handler-opt01", purchaseOption: "invalid_option" })
  );
  assert.equal(invalidOption.statusCode, 400);
  assert.equal(invalidOption.json().error.code, "VALIDATION_OPTION_INVALID");

  const missing = await invoke(
    checkoutHandler,
    mockReq({ ...base, productId: "does-not-exist", idempotencyKey: "handler-miss01" })
  );
  assert.equal(missing.statusCode, 404);
});

test("checkout handler limits body size, rejects bad JSON and wrong methods", async () => {
  const huge = await invoke(checkoutHandler, mockReq(null, { raw: JSON.stringify({ pad: "x".repeat(9000) }) }));
  assert.equal(huge.statusCode, 413);

  const badJson = await invoke(checkoutHandler, mockReq(null, { raw: "{not-json" }));
  assert.equal(badJson.statusCode, 400);
  assert.equal(badJson.json().error.code, "VALIDATION");

  const wrongMethod = await invoke(checkoutHandler, mockReq({}, { method: "GET" }));
  assert.equal(wrongMethod.statusCode, 405);
});

test("handler flow: create, simulate success, read status; wrong token is refused", async () => {
  const created = await invoke(
    checkoutHandler,
    mockReq({
      productId: "eternal-rose",
      customerName: "Flow User",
      customerEmail: "flow@example.com",
      idempotencyKey: "handler-flow01",
      purchaseOption: "download_source",
    })
  );
  assert.equal(created.statusCode, 201);
  const { orderId, accessToken } = created.json();

  const wrongToken = await invoke(orderStatusHandler, mockReq({ orderId, accessToken: "not-the-token-123456" }));
  assert.equal(wrongToken.statusCode, 403);

  const simulated = await invoke(simulateHandler, mockReq({ orderId, accessToken, outcome: "success" }));
  assert.equal(simulated.statusCode, 200);
  assert.equal(simulated.json().status, "paid");

  const status = await invoke(orderStatusHandler, mockReq({ orderId, accessToken }));
  assert.equal(status.statusCode, 200);
  assert.equal(status.json().status, "verified");
  assert.equal(status.json().amountPaise, 2900);
});

test("untrusted browser origins are rejected while localhost dev ports are allowed", async () => {
  const payload = {
    productId: "eternal-rose",
    customerName: "Origin Tester",
    customerEmail: "origin@example.com",
    idempotencyKey: "handler-origin1",
    purchaseOption: "download_source",
  };
  const evil = await invoke(checkoutHandler, mockReq(payload, { headers: { origin: "https://evil.example" } }));
  assert.equal(evil.statusCode, 403);
  assert.equal(evil.json().error.code, "FORBIDDEN");

  const localDev = await invoke(
    checkoutHandler,
    mockReq({ ...payload, idempotencyKey: "handler-origin2" }, { headers: { origin: "http://localhost:5999" } })
  );
  assert.equal(localDev.statusCode, 201);
});

test("simulate endpoint is disabled outside mock mode", async () => {
  const previousMode = process.env.LAB_PAYMENT_MODE;
  const previousEnabled = process.env.LAB_PAYMENTS_ENABLED;
  process.env.LAB_PAYMENT_MODE = "cashfree";
  process.env.LAB_PAYMENTS_ENABLED = "true";
  try {
    const res = await invoke(
      simulateHandler,
      mockReq({ orderId: "CL-TEST-123", accessToken: "whatever-token-12345", outcome: "success" })
    );
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error.code, "MOCK_DISABLED");
  } finally {
    process.env.LAB_PAYMENT_MODE = previousMode;
    process.env.LAB_PAYMENTS_ENABLED = previousEnabled;
  }
});

test("resolvePaymentConfig: missing LAB_PAYMENTS_ENABLED fails closed", () => {
  assert.throws(() => resolvePaymentConfig({ NODE_ENV: "production" }), (e) => e.code === "CONFIG");
});

test("resolvePaymentConfig: invalid LAB_PAYMENTS_ENABLED flag fails closed", () => {
  assert.throws(() => resolvePaymentConfig({ LAB_PAYMENTS_ENABLED: "maybe", NODE_ENV: "production" }), (e) => e.code === "CONFIG");
});

test("resolvePaymentConfig: disabled payments in production returns disabled config without Cashfree credentials", () => {
  const config = resolvePaymentConfig({ LAB_PAYMENTS_ENABLED: "false", NODE_ENV: "production" });
  assert.equal(config.paymentsEnabled, false);
  assert.equal(config.isProduction, true);
  assert.equal(config.paymentMode, "cashfree");
  assert.equal(config.cashfreeEnv, "sandbox");
});

test("resolvePaymentConfig: disabled payments does not require Cashfree credentials", () => {
  // Should NOT throw even with no Cashfree credentials configured
  const config = resolvePaymentConfig({ LAB_PAYMENTS_ENABLED: "false", NODE_ENV: "production" });
  assert.equal(config.paymentsEnabled, false);
});

test("resolvePaymentConfig: enabled payments in production requires Cashfree credentials", () => {
  assert.throws(() => resolvePaymentConfig({ LAB_PAYMENTS_ENABLED: "true", NODE_ENV: "production" }), (e) => e.code === "CONFIG");
  assert.throws(() => resolvePaymentConfig({ LAB_PAYMENTS_ENABLED: "true", NODE_ENV: "production", CASHFREE_ENV: "sandbox" }), (e) => e.code === "CONFIG");
});

test("resolvePaymentConfig: enabled payments with valid config succeeds", () => {
  const config = resolvePaymentConfig({
    LAB_PAYMENTS_ENABLED: "true",
    LAB_PAYMENT_MODE: "cashfree",
    NODE_ENV: "production",
    CASHFREE_ENV: "sandbox",
    CASHFREE_CLIENT_ID: "test_id",
    CASHFREE_CLIENT_SECRET: "test_secret",
  });
  assert.equal(config.paymentsEnabled, true);
  assert.equal(config.paymentMode, "cashfree");
});

test("checkout handler: disabled payments returns HTTP 503 PAYMENTS_DISABLED", async () => {
  const previousMode = process.env.LAB_PAYMENT_MODE;
  const previousEnabled = process.env.LAB_PAYMENTS_ENABLED;
  process.env.LAB_PAYMENT_MODE = "cashfree";
  process.env.LAB_PAYMENTS_ENABLED = "false";
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;
  try {
    // Re-import the handler module to pick up new env vars
    const { default: disabledCheckoutHandler } = await import("../api/lab/checkout.js");
    const res = await invoke(disabledCheckoutHandler, mockReq({
      productId: "eternal-rose",
      customerName: "Test User",
      customerEmail: "test@example.com",
      idempotencyKey: "handler-disabled01",
      purchaseOption: "download_source",
    }));
    assert.equal(res.statusCode, 503);
    const data = res.json();
    assert.equal(data.error.code, "PAYMENTS_DISABLED");
    assert.equal(data.error.message, "Checkout is not currently available.");
  } finally {
    process.env.LAB_PAYMENT_MODE = previousMode;
    process.env.LAB_PAYMENTS_ENABLED = previousEnabled;
  }
});

test("checkout handler: disabled payments does not initialize Cashfree or create orders", async () => {
  const previousMode = process.env.LAB_PAYMENT_MODE;
  const previousEnabled = process.env.LAB_PAYMENTS_ENABLED;
  process.env.LAB_PAYMENT_MODE = "cashfree";
  process.env.LAB_PAYMENTS_ENABLED = "false";
  delete process.env.NODE_ENV;
  delete process.env.VERCEL_ENV;
  try {
    const { default: disabledCheckoutHandler } = await import("../api/lab/checkout.js");
    const res = await invoke(disabledCheckoutHandler, mockReq({
      productId: "eternal-rose",
      customerName: "Test User",
      customerEmail: "test@example.com",
      idempotencyKey: "handler-disabled02",
      purchaseOption: "share_gift",
    }));
    assert.equal(res.statusCode, 503);
    const data = res.json();
    assert.equal(data.error.code, "PAYMENTS_DISABLED");
    // No orderId should be present
    assert.equal(data.orderId, undefined);
  } finally {
    process.env.LAB_PAYMENT_MODE = previousMode;
    process.env.LAB_PAYMENTS_ENABLED = previousEnabled;
  }
});

import { validateCheckoutBody } from "../api/_lib/paymentHttp.js";

const invokeValidator = (body) => {
  try {
    validateCheckoutBody(body);
    return { ok: true };
  } catch (e) {
    return { ok: false, code: e.code, message: e.message };
  }
};

test("validateCheckoutBody: missing customer name throws VALIDATION_NAME_MISSING", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerEmail: "test@example.com", idempotencyKey: "key1-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_NAME_MISSING");
});

test("validateCheckoutBody: missing email throws VALIDATION_EMAIL_MISSING", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", idempotencyKey: "key2-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_EMAIL_MISSING");
});

test("validateCheckoutBody: invalid email throws VALIDATION_EMAIL_INVALID", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "not-an-email", idempotencyKey: "key3-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_EMAIL_INVALID");
});

test("validateCheckoutBody: missing product throws VALIDATION_PRODUCT_INVALID", () => {
  const r = invokeValidator({ customerName: "Test User", customerEmail: "test@example.com", idempotencyKey: "key4-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_PRODUCT_INVALID");
});

test("validateCheckoutBody: invalid purchase option throws VALIDATION_OPTION_INVALID", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", idempotencyKey: "key5-valid-id", purchaseOption: "invalid_option" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_OPTION_INVALID");
});

test("validateCheckoutBody: phone with only spaces/hyphens is rejected as invalid", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", customerPhone: "  -  -  ", idempotencyKey: "key6-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_PHONE_INVALID");
});

test("validateCheckoutBody: valid phone with spaces and hyphens is accepted", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", customerPhone: "+91 98765-43210", idempotencyKey: "key7-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, true);
});

test("validateCheckoutBody: missing phone in mock mode is allowed", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", idempotencyKey: "key8-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, true);
});

test("validateCheckoutBody: phone too short is rejected", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", customerPhone: "12345", idempotencyKey: "key9-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_PHONE_INVALID");
});

test("validateCheckoutBody: phone with letters is rejected", () => {
  const r = invokeValidator({ productId: "eternal-rose", customerName: "Test User", customerEmail: "test@example.com", customerPhone: "abc1234567", idempotencyKey: "key11-valid-id", purchaseOption: "share_gift" });
  assert.equal(r.ok, false);
  assert.equal(r.code, "VALIDATION_PHONE_INVALID");
});
