import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { sendJson } from "../api/_lib/paymentHttp.js";
import { createPaymentService, createPaymentServiceForWebsite } from "../api/_lib/paymentService.js";
import { createPaymentVerificationService, createVerificationServiceForWebsite } from "../api/_lib/paymentVerification.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";
import {
  PURCHASE_PROOF_TTL_MS,
  getPurchaseProofSecret,
  issuePurchaseProof,
  verifyPurchaseProof,
} from "../api/_lib/purchaseProof.js";
import { assertRateLimit, __resetRateLimitsForTests } from "../api/_lib/rateLimit.js";
import {
  buildProductJsonLd,
  buildProductMeta,
  buildRobotsTxt,
  buildSitemapEntries,
  buildSitemapXml,
} from "../src/lab/lib/seo.js";

const SECRET = "phase10-test-purchase-proof-secret";
const website = getWebsiteConfig("creative-lab");
const ORDER_ID = "CL-20261210-PROOFTEST1";

const binding = {
  websiteId: "creative-lab",
  orderId: ORDER_ID,
  productId: "demo-ll-vintage",
  version: "1.0.0",
  amountPaise: 4900,
  currency: "INR",
};

test("purchase proof: issue and verify round-trip, bound to order and product", () => {
  const { purchaseProof } = issuePurchaseProof({ secret: SECRET, binding });
  const payload = verifyPurchaseProof({ secret: SECRET, purchaseProof, websiteId: "creative-lab", orderId: ORDER_ID });
  assert.equal(payload.productId, "demo-ll-vintage");
  assert.equal(payload.amountPaise, 4900);
  assert.equal(payload.exp - payload.iat, Math.floor(PURCHASE_PROOF_TTL_MS / 1000));
});

test("purchase proof: tampered, wrong-order, wrong-secret and expired proofs are refused", () => {
  const { purchaseProof } = issuePurchaseProof({ secret: SECRET, binding });
  assert.throws(
    () => verifyPurchaseProof({ secret: SECRET, purchaseProof: `${purchaseProof}x`, websiteId: "creative-lab", orderId: ORDER_ID }),
    (e) => e.code === "FORBIDDEN"
  );
  assert.throws(
    () => verifyPurchaseProof({ secret: SECRET, purchaseProof, websiteId: "creative-lab", orderId: "CL-OTHER-ORDER-1" }),
    (e) => e.code === "FORBIDDEN"
  );
  assert.throws(
    () => verifyPurchaseProof({ secret: "different-secret-value", purchaseProof, websiteId: "creative-lab", orderId: ORDER_ID }),
    (e) => e.code === "FORBIDDEN"
  );
  const future = () => new Date(Date.now() + PURCHASE_PROOF_TTL_MS + 60000);
  assert.throws(
    () => verifyPurchaseProof({ secret: SECRET, purchaseProof, websiteId: "creative-lab", orderId: ORDER_ID, now: future }),
    (e) => e.code === "FORBIDDEN"
  );
  assert.throws(() => verifyPurchaseProof({ secret: SECRET, purchaseProof: "", websiteId: "creative-lab", orderId: ORDER_ID }), (e) => e.code === "FORBIDDEN");
});

test("purchase proof secret is required server configuration", () => {
  assert.throws(() => getPurchaseProofSecret({}), (e) => e.code === "CONFIG");
  assert.throws(() => getPurchaseProofSecret({ PURCHASE_PROOF_SECRET: "short" }), (e) => e.code === "CONFIG");
  assert.equal(getPurchaseProofSecret({ PURCHASE_PROOF_SECRET: SECRET }), SECRET);
});

const cashfreeConfig = {
  clientId: "test-client-id",
  clientSecret: "test-secret-never-logged",
  environment: "sandbox",
  apiVersion: "2026-01-01",
  baseUrl: "https://sandbox.cashfree.com/pg/orders",
};

const paidOrderData = () => ({
  order_id: ORDER_ID,
  order_status: "PAID",
  order_amount: 49,
  order_currency: "INR",
  order_tags: { website_id: "creative-lab", product_id: "demo-ll-vintage", product_version: "1.0.0", amount_paise: "4900", source: "creative-lab" },
});

const successPayments = [{ cf_payment_id: "cf_1", payment_status: "SUCCESS", payment_amount: 49, payment_currency: "INR", payment_group: "upi" }];

const makeCashfreeVerification = (proofSecret = SECRET) => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/payments")) return { ok: true, status: 200, json: async () => successPayments };
    if (url.endsWith("/refunds")) return { ok: true, status: 200, json: async () => [] };
    return { ok: true, status: 200, json: async () => paidOrderData() };
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl });
  return createPaymentVerificationService({ adapter, mode: "cashfree", website, purchaseProofSecret: proofSecret });
};

test("Cashfree customer verification requires a valid purchase proof even when the gateway says paid", async () => {
  const service = makeCashfreeVerification();
  await assert.rejects(service.verify({ orderId: ORDER_ID }), (e) => e.code === "FORBIDDEN");

  const otherOrder = issuePurchaseProof({
    secret: SECRET,
    binding: { ...binding, orderId: "CL-20261210-OTHER999" },
  }).purchaseProof;
  await assert.rejects(service.verify({ orderId: ORDER_ID, purchaseProof: otherOrder }), (e) => e.code === "FORBIDDEN");

  const good = issuePurchaseProof({ secret: SECRET, binding }).purchaseProof;
  const result = await service.verify({ orderId: ORDER_ID, purchaseProof: good });
  assert.equal(result.status, "verified");
});

test("proof binding mismatch against gateway tags is refused; webhook and download sources skip customer proof", async () => {
  const service = makeCashfreeVerification();
  const wrongAmount = issuePurchaseProof({ secret: SECRET, binding: { ...binding, amountPaise: 100 } }).purchaseProof;
  await assert.rejects(service.verify({ orderId: ORDER_ID, purchaseProof: wrongAmount }), (e) => e.code === "FORBIDDEN");

  const webhookResult = await service.verify({ orderId: ORDER_ID, source: "webhook" });
  assert.equal(webhookResult.status, "verified");
  const downloadResult = await service.verify({ orderId: ORDER_ID, source: "download" });
  assert.equal(downloadResult.status, "verified");
});

test("Cashfree order creation issues a purchase proof; missing secret fails closed at the factory", async () => {
  const adapter = {
    createPayment: async ({ order }) => ({
      record: { ...order, status: "pending", createdAt: null },
      accessToken: null,
      checkout: { type: "cashfree", sessionId: "session-test" },
    }),
  };
  const service = createPaymentService({
    adapter,
    mode: "cashfree",
    website,
    resolveProduct: () => ({ productId: "demo-ll-vintage", version: "1.0.0", pricePaise: 4900, title: "Animated Love Letter" }),
    purchaseProofSecret: SECRET,
  });
  const order = await service.createOrder({
    productId: "demo-ll-vintage",
    customer: { name: "Proof Tester", email: "proof@example.com" },
    idempotencyKey: "phase10-proof-0001",
  });
  assert.ok(order.purchaseProof);
  const payload = verifyPurchaseProof({ secret: SECRET, purchaseProof: order.purchaseProof, websiteId: "creative-lab", orderId: order.orderId });
  assert.equal(payload.productId, "demo-ll-vintage");

  const baseEnv = {
    LAB_PAYMENT_MODE: "cashfree",
    CASHFREE_CLIENT_ID: "id",
    CASHFREE_CLIENT_SECRET: "secret",
    CASHFREE_ENV: "sandbox",
    SITE_ORIGIN: "http://localhost:5173",
    PURCHASE_PROOF_SECRET: SECRET,
  };
  const baseEnvMissingSecret = {
    LAB_PAYMENT_MODE: "cashfree",
    CASHFREE_CLIENT_ID: "id",
    CASHFREE_CLIENT_SECRET: "secret",
    CASHFREE_ENV: "sandbox",
    SITE_ORIGIN: "http://localhost:5173",
  };
  assert.throws(
    () => createPaymentServiceForWebsite(baseEnvMissingSecret, "creative-lab", () => ({})),
    (e) => e.code === "CONFIG"
  );
  assert.throws(
    () => createVerificationServiceForWebsite(baseEnvMissingSecret, "creative-lab"),
    (e) => e.code === "CONFIG"
  );
});

test("Cashfree order-status also requires purchase proof (order ID alone discloses nothing)", async () => {
  const adapter = {
    getOrder: async (orderId) => ({
      orderId,
      orderId,
      amountPaise: 4900,
      currency: "INR",
      status: "paid",
      tags: { website_id: "creative-lab", product_id: "demo-ll-vintage", product_version: "1.0.0", amount_paise: "4900" },
    }),
  };
  const service = createPaymentService({
    adapter,
    mode: "cashfree",
    website,
    resolveProduct: () => ({}),
    purchaseProofSecret: SECRET,
  });
  await assert.rejects(service.getStatus({ orderId: ORDER_ID }), (e) => e.code === "FORBIDDEN");
  const proof = issuePurchaseProof({ secret: SECRET, binding }).purchaseProof;
  const status = await service.getStatus({ orderId: ORDER_ID, purchaseProof: proof });
  assert.equal(status.productId, "demo-ll-vintage");
});

test("mock mode remains rejected in production (fail closed, no fallback)", () => {
  assert.throws(
    () =>
      createCreativeLabPaymentService({
        LAB_PAYMENT_MODE: "mock",
        NODE_ENV: "production",
        LAB_LOCAL_TEST_PRODUCTS: "demo-ll-vintage",
        SITE_ORIGIN: "https://example.com",
      }),
    (e) => e.code === "CONFIG" || e.code === "MOCK_DISABLED"
  );
});

test("rate limiter allows up to the limit per IP and then returns 429", () => {
  __resetRateLimitsForTests();
  const req = { headers: { "x-forwarded-for": "203.0.113.7" } };
  for (let i = 0; i < 3; i += 1) assertRateLimit(req, { key: "test", limit: 3 });
  assert.throws(() => assertRateLimit(req, { key: "test", limit: 3 }), (e) => e.code === "RATE_LIMITED" && e.status === 429);
  const otherIp = { headers: { "x-forwarded-for": "203.0.113.8" } };
  assertRateLimit(otherIp, { key: "test", limit: 3 });
  __resetRateLimitsForTests();
});

const mockRes = () => ({
  statusCode: null,
  headers: {},
  body: null,
  setHeader(key, value) {
    this.headers[key.toLowerCase()] = value;
  },
  end(body) {
    this.body = body;
  },
});

test("API JSON responses carry nosniff and no-referrer headers", () => {
  const res = mockRes();
  sendJson(res, 200, { ok: true });
  assert.equal(res.headers["x-content-type-options"], "nosniff");
  assert.equal(res.headers["referrer-policy"], "no-referrer");
  assert.equal(res.headers["cache-control"], "no-store");
});

test("checkout handler rejects a non-JSON content type", async () => {
  const checkoutHandler = (await import("../api/lab/checkout.js")).default;
  const req = Readable.from([JSON.stringify({})]);
  req.method = "POST";
  req.headers = { origin: "http://localhost:5173", "content-type": "text/plain" };
  const res = mockRes();
  process.env.LAB_PAYMENT_MODE = "mock";
  process.env.SITE_ORIGIN = "http://localhost:5173";
  delete process.env.NODE_ENV;
  await checkoutHandler(req, res);
  assert.equal(res.statusCode, 400);
});

test("vercel.json declares CSP and baseline security headers", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const rule = config.headers.find((h) => h.headers.some((entry) => entry.key === "Content-Security-Policy"));
  assert.ok(rule, "missing CSP header rule");
  const headers = Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));
  assert.match(headers["Content-Security-Policy"], /default-src 'self'/);
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'self'/);
  assert.equal(headers["X-Frame-Options"], "SAMEORIGIN");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.match(headers["Strict-Transport-Security"], /max-age=/);
});

const demoProduct = {
  id: "demo-x", slug: "demo-x", title: "Demo X", descriptionShort: "Demo desc", category: "animations",
  pricePaise: 4900, version: "1.0.0", status: "published", demo: true, updatedAt: "2026-12-01",
};
const realProduct = { ...demoProduct, id: "real-x", slug: "real-x", title: "Real X", demo: false };
const draftProduct = { ...realProduct, id: "draft-x", slug: "draft-x", status: "draft" };

test("SEO: sitemap includes home, lab and only published non-demo products", () => {
  const entries = buildSitemapEntries([demoProduct, realProduct, draftProduct]);
  const locs = entries.map((e) => e.loc);
  assert.ok(locs.includes("https://chandan-portfolio-tau.vercel.app/"));
  assert.ok(locs.includes("https://chandan-portfolio-tau.vercel.app/lab"));
  assert.ok(locs.includes("https://chandan-portfolio-tau.vercel.app/lab/real-x"));
  assert.ok(!locs.some((l) => l.includes("demo-x") || l.includes("draft-x") || l.includes("checkout")));
  const xml = buildSitemapXml(entries);
  assert.match(xml, /<urlset/);
  assert.ok(!xml.includes("demo-x"));
});

test("SEO: demo products are noindex; real products get Product/Offer/Breadcrumb JSON-LD without ratings", () => {
  assert.equal(buildProductMeta(demoProduct).robots, "noindex, follow");
  assert.equal(buildProductMeta(realProduct).robots, "index, follow");
  const jsonLd = buildProductJsonLd(realProduct, "https://example.com", "Animations");
  const serialized = JSON.stringify(jsonLd);
  assert.ok(!serialized.includes("aggregateRating"));
  assert.ok(!serialized.includes("review"));
  const product = jsonLd["@graph"].find((n) => n["@type"] === "Product");
  assert.equal(product.offers.priceCurrency, "INR");
  assert.equal(product.offers.price, "49");
  assert.equal(product.offers.availability, "https://schema.org/InStock");
});

test("SEO: robots.txt disallows api, checkout, return and preview paths", () => {
  const robots = buildRobotsTxt();
  for (const path of ["/api/", "/lab/checkout", "/lab/return", "/lab/preview/"]) {
    assert.ok(robots.includes(`Disallow: ${path}`), path);
  }
  assert.match(robots, /Sitemap: https:\/\/chandan-portfolio-tau\.vercel\.app\/sitemap\.xml/);
});
