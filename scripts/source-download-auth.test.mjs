import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

import { createCashfreePaymentAdapter } from "../api/_lib/cashfreePaymentAdapter.js";
import { createCreativeLabVerificationService, createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { createDownloadService } from "../api/_lib/downloadService.js";
import { issueDownloadToken, verifyDownloadToken } from "../api/_lib/downloadTokens.js";
import { issuePurchaseProof } from "../api/_lib/purchaseProof.js";
import { createLocalStorageAdapter } from "../api/_lib/localStorage.js";
import { creativeLabPrivateMap } from "../api/_lib/creativeLabDownloads.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const website = getWebsiteConfig("creative-lab");
const PURCHASE_PROOF_SECRET = "source-download-test-purchase-proof-secret-0123";
const DOWNLOAD_TOKEN_SECRET = "source-download-test-download-secret-0123456789";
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

const sourceSuccessPayments = [{ cf_payment_id: "cf_source_1", payment_status: "SUCCESS", payment_amount: 29, payment_currency: "INR", payment_group: "upi" }];

const createValidSourcePurchaseProof = (overrides = {}) => {
  const { purchaseProof } = issuePurchaseProof({
    secret: PURCHASE_PROOF_SECRET,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-SOURCE-TEST-001",
      productId: "eternal-rose",
      version: "2.0.1",
      amountPaise: 2900,
      currency: "INR",
      purchaseOption: "download_source",
      personalizationHash: "test-hash",
      ...overrides,
    },
  });
  return purchaseProof;
};

const readStoredZipEntries = (buffer) => {
  const entries = [];
  let offset = 0;
  while (offset < buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature === 0x04034b50) {
      const method = buffer.readUInt16LE(offset + 8);
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const nameLength = buffer.readUInt16LE(offset + 26);
      const extraLength = buffer.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const name = buffer.subarray(nameStart, nameStart + nameLength).toString("utf8");
      const dataStart = nameStart + nameLength + extraLength;
      const content = buffer.subarray(dataStart, dataStart + compressedSize);
      entries.push({ name, method, content: content.toString("utf8") });
      offset = dataStart + compressedSize;
    } else {
      break;
    }
  }
  return entries;
};

const streamToBuffer = async (webStream) => {
  const chunks = [];
  for await (const chunk of Readable.fromWeb(webStream)) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};

test("download_source requires verified ₹29 payment - Cashfree verification", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const purchaseProof = createValidSourcePurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(result.status, "verified");
  assert.equal(result.verified, true);
  assert.equal(result.downloadEligible, true);
  assert.equal(result.amountPaise, 2900);
  assert.equal(result.currency, "INR");
  assert.equal(result.purchaseOption, "download_source");
  assert.equal(result.reason, "PAYMENT_VERIFIED");
  assert.equal(result.retryable, false);
});

test("download_source rejects unpaid orders - Cashfree verification", async () => {
  const { verificationService: pending } = makeCashfreeVerificationService({ order: paidSourceOrderData({ order_status: "ACTIVE" }) });
  const purchaseProof = createValidSourcePurchaseProof();
  const pendingResult = await pending.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(pendingResult.status, "pending");
  assert.equal(pendingResult.verified, false);
  assert.equal(pendingResult.downloadEligible, false);
  assert.equal(pendingResult.reason, "ORDER_PENDING");

  const { verificationService: noPayment } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: [] });
  const noPaymentResult = await noPayment.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(noPaymentResult.status, "unverified");
  assert.equal(noPaymentResult.reason, "PAYMENT_NOT_CONFIRMED");
  assert.equal(noPaymentResult.verified, false);
  assert.equal(noPaymentResult.downloadEligible, false);
});

test("download_source rejects refunded orders - Cashfree verification", async () => {
  const { verificationService: refunded } = makeCashfreeVerificationService({
    order: paidSourceOrderData(),
    payments: sourceSuccessPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 29 }],
  });
  const purchaseProof = createValidSourcePurchaseProof();
  const refundedResult = await refunded.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(refundedResult.status, "refunded");
  assert.equal(refundedResult.verified, false);
  assert.equal(refundedResult.downloadEligible, false);
});

test("download_source rejects order ID alone without purchase proof", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: "" }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects fake/invalid purchase proof", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: "invalid.proof" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: "not-a-valid-jwt" }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects tampered purchase proof (wrong order ID)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const tamperedProof = createValidSourcePurchaseProof({ orderId: "CL-OTHER-SOURCE-ORDER" });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects tampered purchase proof (wrong amount)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const tamperedProof = createValidSourcePurchaseProof({ amountPaise: 1000 });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects tampered purchase proof (wrong product)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const tamperedProof = createValidSourcePurchaseProof({ productId: "other-product" });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects tampered purchase proof (wrong purchase option)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const tamperedProof = createValidSourcePurchaseProof({ purchaseOption: "download_video" });
  await assert.rejects(verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof: tamperedProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects cross-option: video proof for source order", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidVideoOrderData(), payments: [{ ...sourceSuccessPayments[0], payment_amount: 10 }] });
  const videoProof = createValidSourcePurchaseProof({ orderId: "CL-VIDEO-TEST-001", amountPaise: 1000 });
  await assert.rejects(verificationService.verify({ orderId: "CL-VIDEO-TEST-001", purchaseProof: videoProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source rejects cross-option: share_gift proof for source order", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidShareOrderData(), payments: [{ ...sourceSuccessPayments[0], payment_amount: 5 }] });
  const shareProof = createValidSourcePurchaseProof({ orderId: "CL-SHARE-TEST-001", amountPaise: 500 });
  await assert.rejects(verificationService.verify({ orderId: "CL-SHARE-TEST-001", purchaseProof: shareProof }), (e) => e.code === "FORBIDDEN");
});

test("download_source production rejects mock mode - LAB_PAYMENTS_ENABLED=true", () => {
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

test("download_source with LAB_PAYMENTS_ENABLED=true allows Cashfree", () => {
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

test("download_source retry without another payment - same proof works again", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const purchaseProof = createValidSourcePurchaseProof();
  
  const result1 = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(result1.status, "verified");
  assert.equal(result1.verified, true);
  assert.equal(result1.downloadEligible, true);
  
  const result2 = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(result2.status, "verified");
  assert.equal(result2.verified, true);
  assert.equal(result2.downloadEligible, true);
});

test("download_source download token - 15-minute expiry and product/version binding", () => {
  const { token, expiresAt } = issueDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, binding: {
    websiteId: "creative-lab",
    orderId: "CL-SOURCE-TEST-001",
    productId: "eternal-rose",
    version: "2.0.1",
    amountPaise: 2900,
    currency: "INR",
  }});
  const payload = verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token, websiteId: "creative-lab" });
  assert.equal(payload.productId, "eternal-rose");
  assert.equal(payload.version, "2.0.1");
  assert.equal(payload.amountPaise, 2900);
  assert.equal(payload.orderId, "CL-SOURCE-TEST-001");
  assert.equal(payload.purpose, "zip-download");
  assert.ok(new Date(expiresAt).getTime() > Date.now());
  assert.ok(payload.exp - payload.iat === 900, "download token must have 15-minute (900s) expiry");
});

test("download_source tampered payloads, signatures, wrong secrets and cross-website tokens are rejected", () => {
  const { token } = issueDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, binding: {
    websiteId: "creative-lab",
    orderId: "CL-SOURCE-TEST-001",
    productId: "eternal-rose",
    version: "2.0.1",
    amountPaise: 2900,
    currency: "INR",
  }});
  const [payloadSegment, signature] = token.split(".");
  const forgedPayload = Buffer.from(JSON.stringify({ 
    websiteId: "creative-lab", 
    orderId: "CL-SOURCE-TEST-001", 
    productId: "eternal-rose", 
    version: "2.0.1", 
    amountPaise: 100, 
    currency: "INR", 
    purpose: "zip-download", 
    v: 1, 
    iat: 1, 
    exp: 9999999999, 
    jti: "x" 
  }), "utf8").toString("base64url");
  assert.throws(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token: `${forgedPayload}.${signature}`, websiteId: "creative-lab" }), (e) => e.code === "TOKEN_INVALID");
  assert.throws(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token: `${payloadSegment}.${signature.slice(0, -2)}aa`, websiteId: "creative-lab" }), (e) => e.code === "TOKEN_INVALID");
  assert.throws(() => verifyDownloadToken({ secret: "different-secret-0123456789abcdef", token, websiteId: "creative-lab" }), (e) => e.code === "TOKEN_INVALID");
  assert.throws(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token, websiteId: "other-site" }), (e) => e.code === "TOKEN_INVALID");
  assert.throws(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token: "garbage", websiteId: "creative-lab" }), (e) => e.code === "TOKEN_INVALID");
});

test("download_source expired tokens are rejected distinctly", () => {
  const past = new Date(Date.now() - 20 * 60 * 1000);
  const { token } = issueDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, binding: {
    websiteId: "creative-lab",
    orderId: "CL-SOURCE-TEST-001",
    productId: "eternal-rose",
    version: "2.0.1",
    amountPaise: 2900,
    currency: "INR",
  }, now: () => past });
  assert.throws(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token, websiteId: "creative-lab" }), (e) => e.code === "TOKEN_EXPIRED");
});

test("download_source complete flow: paid token issuance and ZIP streaming with checksum", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const purchaseProof = createValidSourcePurchaseProof();
  const verifyResult = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(verifyResult.verified, true);
  assert.equal(verifyResult.downloadEligible, true);
  
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const downloads = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  
  const issued = await downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "unused", purchaseProof });
  assert.equal(issued.kind, "paid");
  assert.equal(issued.fileName, "eternal-rose-v2.0.1.zip");
  assert.equal(issued.checksum.algorithm, "sha256");
  
  const streamed = await downloads.streamZip({ token: issued.token });
  assert.equal(streamed.fileName, "eternal-rose-v2.0.1.zip");
  assert.equal(streamed.contentType, "application/zip");
  const bytes = await streamToBuffer(streamed.stream);
  const sha = createHash("sha256").update(bytes).digest("hex");
  assert.equal(sha, issued.checksum.value);
  
  // Compare with local file
  const localFile = readFileSync(new URL("../release/3d-creations/eternal-rose-v2.0.1.zip", import.meta.url));
  assert.equal(sha, createHash("sha256").update(localFile).digest("hex"));
  
  const entries = readStoredZipEntries(bytes);
  assert.ok(entries.some((e) => e.name === "README.md"));
  assert.ok(entries.some((e) => e.name === "index.html"));
  assert.ok(entries.some((e) => e.name === "app.js"));
  assert.ok(entries.some((e) => e.name === "style.css"));
  assert.ok(entries.some((e) => e.name === "config.js"));
  assert.ok(entries.every((e) => e.method === 0)); // Stored (uncompressed) entries
});

test("download_source unpaid orders cannot obtain paid tokens; order ID alone is not recovery", async () => {
  const fetchImpl = async (url) => {
    return { ok: true, status: 200, json: async () => paidSourceOrderData({ order_status: "ACTIVE" }) };
  };
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl });
  const verificationService = createPaymentVerificationService({
    adapter,
    mode: "cashfree",
    website,
    validateBinding: ({ productId }) => productId === "eternal-rose",
    purchaseProofSecret: PURCHASE_PROOF_SECRET,
  });
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const downloads = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  
  await assert.rejects(downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "unused", purchaseProof: createValidSourcePurchaseProof() }), (e) => e.code === "PAYMENT_NOT_VERIFIED");
  await assert.rejects(
    downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "", purchaseProof: "" }),
    (e) => e.code === "FORBIDDEN"
  );
  await assert.rejects(
    downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "wrong-token-123456789", purchaseProof: "bad" }),
    (e) => e.code === "FORBIDDEN"
  );
});

test("download_source refund after token issuance blocks delivery on re-verification", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const downloads = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  
  const purchaseProof = createValidSourcePurchaseProof();
  const issued = await downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "unused", purchaseProof });
  
  // Simulate refund
  const { verificationService: refundedVerification } = makeCashfreeVerificationService({
    order: paidSourceOrderData(),
    payments: sourceSuccessPayments,
    refunds: [{ cf_refund_id: "r1", refund_status: "SUCCESS", refund_amount: 29 }],
  });
  const refundedDownloads = createDownloadService({
    website,
    verificationService: refundedVerification,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  
  await assert.rejects(refundedDownloads.streamZip({ token: issued.token }), (e) => e.code === "PAYMENT_NOT_VERIFIED");
});

test("download_source wrong product/version bindings are rejected when streaming", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const rogueVerification = {
    async verify() {
      return {
        status: "verified",
        verified: true,
        downloadEligible: true,
        orderId: "CL-SOURCE-TEST-001",
        websiteId: "creative-lab",
        productId: "eternal-rose",
        version: "1.0.0", // Wrong version
        amountPaise: 2900,
        currency: "INR",
      };
    },
  };
  const rogue = createDownloadService({
    website,
    verificationService: rogueVerification,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: () => { throw new Error("no"); },
  });
  const { token } = issueDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, binding: {
    websiteId: "creative-lab",
    orderId: "CL-SOURCE-TEST-001",
    productId: "eternal-rose",
    version: "2.0.1",
    amountPaise: 2900,
    currency: "INR",
  }});
  await assert.rejects(rogue.streamZip({ token }), (e) => e.code === "PAYMENT_NOT_VERIFIED");
});

test("download_source token renewal issues a fresh valid token from existing purchase authorization", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const downloads = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  const purchaseProof = createValidSourcePurchaseProof();
  
  const first = await downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "unused", purchaseProof });
  const second = await downloads.issuePaidToken({ orderId: "CL-SOURCE-TEST-001", accessToken: "unused", purchaseProof });
  assert.notEqual(first.token, second.token);
  assert.doesNotThrow(() => verifyDownloadToken({ secret: DOWNLOAD_TOKEN_SECRET, token: second.token, websiteId: "creative-lab" }));
});

test("download_source prevents direct public ZIP access and unauthorized file-path access", async () => {
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  
  // Attempt to access a path outside the allowed private map
  await assert.rejects(storageAdapter.getZipStream("3d-creations/../secret.txt"), (e) => e.code === "VALIDATION");
  
  // Attempt to access a non-existent file
  await assert.rejects(storageAdapter.getZipStream("3d-creations/does-not-exist.zip"), (e) => e.code === "NOT_FOUND");
  
  // Attempt directory traversal
  await assert.rejects(storageAdapter.getZipStream("3d-creations/../../etc/passwd"), (e) => e.code === "VALIDATION");
  
  // Valid path works
  const validZip = await storageAdapter.getZipStream("3d-creations/eternal-rose-v2.0.1.zip");
  assert.ok(validZip.stream);
  assert.equal(validZip.contentType, "application/zip");
});

test("download_source requires exact ₹29 payment - rejects different amount", async () => {
  const { verificationService } = makeCashfreeVerificationService({
    order: paidSourceOrderData({ order_tags: { ...paidSourceOrderData().order_tags, amount_paise: "500" } }),
    payments: [{ ...sourceSuccessPayments[0], payment_amount: 5 }],
  });
  const purchaseProof = createValidSourcePurchaseProof();
  const result = await verificationService.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(result.reason, "AMOUNT_MISMATCH");
  assert.equal(result.verified, false);
  assert.equal(result.downloadEligible, false);
});

test("download_source fails closed on gateway errors", async () => {
  const { verificationService: gatewayDown } = makeCashfreeVerificationService({ order: paidSourceOrderData(), failOn: "order" });
  const purchaseProof = createValidSourcePurchaseProof();
  const gatewayResult = await gatewayDown.verify({ orderId: "CL-SOURCE-TEST-001", purchaseProof });
  assert.equal(gatewayResult.reason, "GATEWAY_UNAVAILABLE");
  assert.equal(gatewayResult.verified, false);
  assert.equal(gatewayResult.downloadEligible, false);
  assert.equal(gatewayResult.retryable, true);
});

test("download_source free downloads work only for server-validated free products (not for paid products)", async () => {
  const { verificationService } = makeCashfreeVerificationService({ order: paidSourceOrderData(), payments: sourceSuccessPayments });
  const storageAdapter = createLocalStorageAdapter({ env: {} });
  const downloads = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    privateMap: creativeLabPrivateMap,
    secret: DOWNLOAD_TOKEN_SECRET,
    resolveFreeProduct: (productId) => { throw new Error("not free"); },
  });
  
  // Paid product should not be downloadable as free
  await assert.rejects(downloads.issueFreeToken({ productId: "eternal-rose" }), (e) => e.message === "not free");
});