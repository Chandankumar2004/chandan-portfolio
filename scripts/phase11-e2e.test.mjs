import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

import { createDownloadService } from "../api/_lib/downloadService.js";
import { issueDownloadToken, verifyDownloadToken } from "../api/_lib/downloadTokens.js";
import { getPurchaseProofSecret, issuePurchaseProof, issueRecoveryProof, verifyPurchaseProof } from "../api/_lib/purchaseProof.js";
import { createPurchaseRecoveryService } from "../api/_lib/purchaseRecovery.js";
import { createPaymentVerificationService } from "../api/_lib/paymentVerification.js";
import { createStorageAdapter } from "../api/_lib/storage.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";
import { readStoredZipEntries } from "../scripts/lib/zipStore.mjs";
import { sha256Hex } from "../scripts/lib/publishing.mjs";

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "eternal-rose";
process.env.LAB_STORAGE_MODE = "local";
process.env.LAB_LOCAL_STORAGE_ROOT = "release";
process.env.DOWNLOAD_TOKEN_SECRET = "phase11-local-test-download-secret-0123456789";
process.env.PURCHASE_PROOF_SECRET = "phase11-local-test-purchase-proof-secret";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const checkoutHandler = (await import("../api/lab/checkout.js")).default;
const simulateHandler = (await import("../api/lab/simulate.js")).default;
const verifyHandler = (await import("../api/lab/verify.js")).default;
const orderStatusHandler = (await import("../api/lab/order-status.js")).default;
const downloadTokenHandler = (await import("../api/lab/download-token.js")).default;
const downloadHandler = (await import("../api/lab/download.js")).default;
const recoverHandler = (await import("../api/lab/recover.js")).default;

let ipCounter = 0;
const nextIp = () => `198.51.100.${(ipCounter += 1)}`;

// Mocked trusted gateway verification service: reports the order as paid and
// bound to the given purchase, without calling any external gateway.
const makePaidVerificationService = (website, binding) => {
  const adapter = {
    getOrder: () => ({
      orderId: binding.orderId,
      websiteId: website.id,
      productId: binding.productId,
      version: binding.version,
      amountPaise: binding.amountPaise,
      currency: binding.currency,
      purchaseOption: binding.purchaseOption,
      status: "paid",
      refunded: false,
    }),
    verifyAccessToken: () => true,
  };
  return createPaymentVerificationService({ adapter, mode: "mock", website });
};

const handlerReq = (body, { method = "POST", headers = {}, raw } = {}) => {
  const req = Readable.from([Buffer.from(raw ?? JSON.stringify(body))]);
  req.method = method;
  req.headers = { origin: "http://localhost:5173", "x-forwarded-for": nextIp(), ...headers };
  return req;
};

const handlerRes = () => {
  const chunks = [];
  const res = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.statusCode = null;
  res.headers = {};
  res.setHeader = (key, value) => {
    res.headers[key.toLowerCase()] = value;
  };
  res.getBuffer = () => Buffer.concat(chunks);
  res.getBody = () => Buffer.concat(chunks).toString("utf8");
  res.json = () => JSON.parse(res.getBody());
  return res;
};

const invoke = async (handler, req) => {
  const res = handlerRes();
  await handler(req, res);
  // Wait for the response stream to finish delivering before reading the body,
  // so large ZIP downloads are fully received before SHA-256 validation.
  await new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("response stream did not finish in time"));
      }
    }, 30000);
    const settle = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve();
      }
    };
    res.on("finish", settle);
    res.on("error", settle);
  });
  return res;
};

const createMockOrder = async (purchaseOption = "download_source") => {
  const res = await invoke(
    checkoutHandler,
    handlerReq({
      productId: "eternal-rose",
      customerName: "Phase11 Tester",
      customerEmail: "phase11@example.com",
      idempotencyKey: `phase11-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      purchaseOption,
    })
  );
  assert.equal(res.statusCode, 201, res.getBody());
  return res.json();
};

const verifyOrder = (order) =>
  invoke(verifyHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken }));

const issuePaid = (order) =>
  invoke(downloadTokenHandler, handlerReq({ kind: "paid", orderId: order.orderId, accessToken: order.accessToken }));

const streamDownload = (token) =>
  invoke(downloadHandler, handlerReq(null, { method: "GET", headers: { authorization: `Bearer ${token}` } }));

test("E2E paid mock: pending → success verifies, auto-token downloads a usable ZIP", async () => {
  const order = await createMockOrder("download_source");

  const pending = (await verifyOrder(order)).json();
  assert.equal(pending.status, "pending");
  assert.equal(pending.downloadEligible, false);
  assert.equal((await issuePaid(order)).statusCode, 403);

  const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  assert.equal(sim.statusCode, 200);

  const verified = (await verifyOrder(order)).json();
  assert.equal(verified.status, "verified");
  assert.equal(verified.downloadEligible, true);

  const issuedRes = await issuePaid(order);
  assert.equal(issuedRes.statusCode, 200);
  const issued = issuedRes.json();
  assert.equal(issued.fileName, "eternal-rose-v2.0.1.zip");

  const streamed = await streamDownload(issued.token);
  assert.equal(streamed.statusCode, 200);
  assert.equal(streamed.headers["content-type"], "application/zip");
  const buffer = streamed.getBuffer();
  assert.equal(sha256Hex(buffer), issued.checksum.value);

  const entries = readStoredZipEntries(buffer);
  const names = entries.map((e) => e.name);
  assert.ok(names.includes("index.html"), names.join(","));
  assert.ok(names.includes("LICENSE.txt"));
  assert.ok(names.includes("README.md"));
  const index = entries.find((e) => e.name === "index.html").content.toString("utf8");
  assert.match(index, /<canvas|createElement\("canvas"\)|getContext/);
  const readme = entries.find((e) => e.name === "README.md").content.toString("utf8");
  assert.match(readme, /Eternal Rose/);
});

test("E2E paid mock: failed, cancelled, expired and refunded outcomes never grant downloads", async () => {
  const expectations = [
    ["failed", "failed"],
    ["cancelled", "cancelled"],
    ["expire", "expired"],
    ["refund", "refunded"],
  ];
  for (const [outcome, expectedStatus] of expectations) {
    const order = await createMockOrder();
    if (outcome === "refund") {
      // A refund presupposes a paid order (realistic gateway semantics).
      const paid = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
      assert.equal(paid.statusCode, 200, outcome);
    }
    const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome }));
    assert.equal(sim.statusCode, 200, outcome);
    const verified = (await verifyOrder(order)).json();
    assert.equal(verified.status, expectedStatus, outcome);
    assert.equal(verified.downloadEligible, false, outcome);
    const issued = await issuePaid(order);
    assert.equal(issued.statusCode, 403, outcome);
  }
});

test("E2E refund race: a token issued before a refund is refused at streaming time", async () => {
  const order = await createMockOrder();
  await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  const issued = (await issuePaid(order)).json();
  assert.ok(issued.token);

  await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "refund" }));
  const streamed = await streamDownload(issued.token);
  assert.equal(streamed.statusCode, 403);
  assert.equal(streamed.json().error.code, "PAYMENT_NOT_VERIFIED");
});

test("E2E token renewal: repeat issuance after purchase yields fresh valid tokens", async () => {
  const order = await createMockOrder();
  await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  const first = (await issuePaid(order)).json();
  const second = (await issuePaid(order)).json();
  assert.ok(first.token && second.token);
  assert.notEqual(first.token, second.token);
  assert.equal((await streamDownload(second.token)).statusCode, 200);
});

test("E2E share gift flow: no share entitlement before payment, valid after payment, invalid after refund", async () => {
  const order = await createMockOrder("share_gift");

  // Before payment: order is pending and no usable share proof is issued.
  assert.equal(order.status, "pending");
  assert.equal(order.shareProof, null, "shareProof must not be issued before payment");
  const pending = (await verifyOrder(order)).json();
  assert.equal(pending.status, "pending");
  assert.equal(pending.downloadEligible, false);
  const beforePayment = await invoke(
    (await import("../api/lab/share/verify.js")).default,
    handlerReq({ token: order.recoveryProof })
  );
  assert.equal(beforePayment.statusCode, 400);
  assert.equal(beforePayment.json().valid, false);

  // After successful payment: share proof issued and gift token verifies.
  const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  assert.equal(sim.statusCode, 200);
  const simData = sim.json();
  assert.ok(simData.shareProof, "shareProof should be issued for share_gift after simulation");
  const verified = (await verifyOrder(order)).json();
  assert.equal(verified.status, "verified");
  assert.equal(verified.downloadEligible, false); // share_gift doesn't grant download

  // Verify the share token
  const shareVerifyRes = await invoke(
    (await import("../api/lab/share/verify.js")).default,
    handlerReq({ token: simData.shareProof })
  );
  assert.equal(shareVerifyRes.statusCode, 200);
  const shareData = shareVerifyRes.json();
  assert.equal(shareData.valid, true);
  assert.equal(shareData.productId, "eternal-rose");
  assert.equal(shareData.purchaseOption, "share_gift");

  // After refund: gift token must no longer open the gift page.
  const refund = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "refund" }));
  assert.equal(refund.statusCode, 200);
  const refunded = (await verifyOrder(order)).json();
  assert.equal(refunded.status, "refunded");
  const afterRefund = await invoke(
    (await import("../api/lab/share/verify.js")).default,
    handlerReq({ token: simData.shareProof })
  );
  assert.equal(afterRefund.statusCode, 400);
  assert.equal(afterRefund.json().valid, false);
});

test("E2E video export flow: download_video purchase option grants downloadEligible", async () => {
  const order = await createMockOrder("download_video");

  const pending = (await verifyOrder(order)).json();
  assert.equal(pending.status, "pending");
  assert.equal(pending.downloadEligible, false);

  const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  assert.equal(sim.statusCode, 200);

  const verified = (await verifyOrder(order)).json();
  assert.equal(verified.status, "verified");
  assert.equal(verified.downloadEligible, true); // download_video grants download
  assert.equal(verified.purchaseOption, "download_video");
  assert.equal(verified.amountPaise, 1000);
});

test("E2E source download flow: download_source purchase option grants downloadEligible", async () => {
  const order = await createMockOrder("download_source");

  const pending = (await verifyOrder(order)).json();
  assert.equal(pending.status, "pending");
  assert.equal(pending.downloadEligible, false);

  const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  assert.equal(sim.statusCode, 200);

  const verified = (await verifyOrder(order)).json();
  assert.equal(verified.status, "verified");
  assert.equal(verified.downloadEligible, true); // download_source grants download
  assert.equal(verified.purchaseOption, "download_source");
  assert.equal(verified.amountPaise, 2900);
});

test("E2E purchase option binding: ₹5 share_gift cannot unlock ₹10 or ₹29 features", async () => {
  const order = await createMockOrder("share_gift");
  await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));

  const verified = (await verifyOrder(order)).json();
  assert.equal(verified.status, "verified");
  assert.equal(verified.downloadEligible, false);
  assert.equal(verified.amountPaise, 500);
  assert.equal(verified.purchaseOption, "share_gift");

  // Try to issue download token for share_gift order - should fail
  const downloadTokenRes = await invoke(downloadTokenHandler, handlerReq({ kind: "paid", orderId: order.orderId, accessToken: order.accessToken }));
  assert.equal(downloadTokenRes.statusCode, 403);
});

test("E2E malformed and tampered requests are rejected", async () => {
  const order = await createMockOrder();
  await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));

  const fakeSuccess = await invoke(
    verifyHandler,
    handlerReq({ orderId: order.orderId, accessToken: order.accessToken, status: "paid", verified: true })
  );
  assert.equal(fakeSuccess.statusCode, 400);

  const badJson = await invoke(verifyHandler, handlerReq(null, { raw: "{not-json" }));
  assert.equal(badJson.statusCode, 400);

  const wrongToken = await invoke(verifyHandler, handlerReq({ orderId: order.orderId, accessToken: "not-the-access-token" }));
  assert.equal(wrongToken.statusCode, 403);

  const tamperedIssuance = await invoke(
    downloadTokenHandler,
    handlerReq({ kind: "paid", orderId: order.orderId, accessToken: order.accessToken, amountPaise: 1 })
  );
  assert.equal(tamperedIssuance.statusCode, 400);
});

test("recovery: separate-purpose proof exchanges for a fresh purchase proof; purposes are not interchangeable", async () => {
  const secret = "phase11-recovery-test-secret";
  const website = getWebsiteConfig("creative-lab");
  const binding = {
    websiteId: "creative-lab",
    orderId: "CL-20261210-RECOVERY01",
    productId: "eternal-rose",
    version: "2.0.0",
    amountPaise: 2900,
    currency: "INR",
  };
  const { purchaseProof } = issuePurchaseProof({ secret, binding });
  const { purchaseProof: recoveryProof } = issueRecoveryProof({ secret, binding });

  assert.throws(
    () => verifyPurchaseProof({ secret, purchaseProof: recoveryProof, websiteId: "creative-lab", orderId: binding.orderId }),
    (e) => e.code === "FORBIDDEN"
  );

  const recovery = createPurchaseRecoveryService({
    website,
    secret,
    verificationService: makePaidVerificationService(website, binding),
  });
  await assert.rejects(recovery.recover({ orderId: binding.orderId, recoveryProof: purchaseProof }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(recovery.recover({ orderId: binding.orderId, recoveryProof: "" }), (e) => e.code === "FORBIDDEN");
  await assert.rejects(
    () => recovery.recover({ orderId: "CL-20261210-OTHER9999", recoveryProof }),
    (e) => e.code === "FORBIDDEN"
  );
  await assert.rejects(
    () => recovery.recover({ orderId: binding.orderId, recoveryProof: `${recoveryProof}x` }),
    (e) => e.code === "FORBIDDEN"
  );

  const recovered = await recovery.recover({ orderId: binding.orderId, recoveryProof });
  const payload = verifyPurchaseProof({ secret, purchaseProof: recovered.purchaseProof, websiteId: "creative-lab", orderId: binding.orderId });
  assert.equal(payload.productId, "eternal-rose");
});

test("recovery: expired purchase proof + expired recovery ceilings; fresh instance (restart) still verifies", async () => {
  const secret = "phase11-recovery-restart-secret";
  const website = getWebsiteConfig("creative-lab");
  const binding = {
    websiteId: "creative-lab",
    orderId: "CL-20261210-RESTART01",
    productId: "eternal-rose",
    version: "2.0.0",
    amountPaise: 2900,
    currency: "INR",
  };
  const issuedAt = new Date("2026-01-01T00:00:00Z");
  const { purchaseProof } = issuePurchaseProof({ secret, binding, now: () => issuedAt });
  const { purchaseProof: recoveryProof } = issueRecoveryProof({ secret, binding, now: () => issuedAt });

  const after31Days = () => new Date("2026-02-15T00:00:00Z");
  assert.throws(
    () => verifyPurchaseProof({ secret, purchaseProof, websiteId: "creative-lab", orderId: binding.orderId, now: after31Days }),
    (e) => e.code === "FORBIDDEN"
  );

  // A brand-new service instance (simulated restart / other serverless
  // instance) with only the shared secret recovers a fresh proof.
  const restarted = createPurchaseRecoveryService({
    website,
    secret,
    now: after31Days,
    verificationService: makePaidVerificationService(website, binding),
  });
  const recovered = await restarted.recover({ orderId: binding.orderId, recoveryProof });
  const payload = verifyPurchaseProof({
    secret,
    purchaseProof: recovered.purchaseProof,
    websiteId: "creative-lab",
    orderId: binding.orderId,
    now: after31Days,
  });
  assert.equal(payload.amountPaise, 2900);

  const after366Days = () => new Date("2027-01-05T00:00:00Z");
  const tooLate = createPurchaseRecoveryService({ website, secret, now: after366Days });
  await assert.rejects(tooLate.recover({ orderId: binding.orderId, recoveryProof }), (e) => e.code === "FORBIDDEN");
});

test("recovery endpoint (Cashfree-shaped env, mocked): valid code exchanges, order ID alone refused, unknown fields refused", async () => {
  const saved = { ...process.env };
  const secret = "phase11-recover-handler-secret";
  try {
    process.env.LAB_PAYMENT_MODE = "cashfree";
    process.env.CASHFREE_CLIENT_ID = "test-id";
    process.env.CASHFREE_CLIENT_SECRET = "test-secret";
    process.env.CASHFREE_ENV = "sandbox";
    process.env.PURCHASE_PROOF_SECRET = secret;
    process.env.SITE_ORIGIN = "http://localhost:5173";

    const binding = {
      websiteId: "creative-lab",
      orderId: "CL-20261210-HANDLER01",
      productId: "eternal-rose",
      version: "2.0.0",
      amountPaise: 2900,
      currency: "INR",
    };
    const { purchaseProof: recoveryProof } = issueRecoveryProof({ secret, binding });

    // Valid code exchange via the recovery service, gated on a mocked trusted
    // gateway verification service that reports the order as paid.
    const website = getWebsiteConfig("creative-lab");
    const verificationService = makePaidVerificationService(website, binding);
    const service = createPurchaseRecoveryService({ website, secret, verificationService });
    const recovered = await service.recover({ orderId: binding.orderId, recoveryProof });
    const payload = verifyPurchaseProof({ secret, purchaseProof: recovered.purchaseProof, websiteId: "creative-lab", orderId: binding.orderId });
    assert.equal(payload.productId, "eternal-rose");

    const idOnly = await invoke(recoverHandler, handlerReq({ orderId: binding.orderId }));
    assert.equal(idOnly.statusCode, 403);

    const unknownField = await invoke(
      recoverHandler,
      handlerReq({ orderId: binding.orderId, recoveryProof, email: "x@example.com" })
    );
    assert.equal(unknownField.statusCode, 400);
    assert.ok(!unknownField.getBody().includes(recoveryProof));
  } finally {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

test("production gates: simulate endpoint and local storage fail closed under NODE_ENV=production", async () => {
  const saved = { ...process.env };
  try {
    process.env.NODE_ENV = "production";
    const order = { orderId: "CL-20261210-PROD0001", accessToken: "whatever-token" };
    const res = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
    assert.ok(res.statusCode >= 403, `expected refusal, got ${res.statusCode}`);
    assert.throws(
      () => createStorageAdapter({ NODE_ENV: "production", LAB_STORAGE_MODE: "local", LAB_LOCAL_STORAGE_ROOT: "release" }),
      (e) => e.code === "CONFIG"
    );
  } finally {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, saved);
    delete process.env.NODE_ENV;
  }
});

test("historical versions: a v1 purchase token keeps streaming the v1 ZIP", async () => {
  const secret = "phase11-historical-secret";
  const website = getWebsiteConfig("creative-lab");
  const zipV1 = Buffer.from("PK-v1-historical-bytes");
  const zipV2 = Buffer.from("PK-v2-current-bytes");
  const files = new Map([
    ["products/historical-v1.0.0.zip", zipV1],
    ["products/historical-v2.0.0.zip", zipV2],
  ]);
  const storageAdapter = {
    async getMetadata(zipPath) {
      const buf = files.get(zipPath);
      return { size: buf.length, checksum: sha256Hex(buf), checksumAlgorithm: "sha256" };
    },
    async getZipStream(zipPath) {
      const buf = files.get(zipPath);
      return { stream: new Blob([buf]).stream(), contentLength: buf.length };
    },
  };
  const verificationService = {
    async verify() {
      return {
        verified: true,
        downloadEligible: true,
        orderId: "CL-20261210-HIST00001",
        productId: "historical",
        version: "1.0.0",
        amountPaise: 1000,
        currency: "INR",
      };
    },
  };
  const service = createDownloadService({
    website,
    verificationService,
    storageAdapter,
    secret,
    privateMap: {
      "historical@1.0.0": { zipPath: "products/historical-v1.0.0.zip", fileName: "historical-v1.0.0.zip" },
      "historical@2.0.0": { zipPath: "products/historical-v2.0.0.zip", fileName: "historical-v2.0.0.zip" },
    },
    resolveFreeProduct: () => {
      throw new Error("unused");
    },
  });
  const issued = await service.issuePaidToken({ orderId: "CL-20261210-HIST00001", accessToken: "x" });
  assert.equal(issued.fileName, "historical-v1.0.0.zip");
  const payload = verifyDownloadToken({ secret, token: issued.token, websiteId: "creative-lab" });
  assert.equal(payload.version, "1.0.0");

  const streamed = await service.streamZip({ token: issued.token });
  const bytes = Buffer.from(await new Response(streamed.stream).arrayBuffer());
  assert.equal(bytes.toString("utf8"), "PK-v1-historical-bytes");
});

test("dist output (when built): canonical present, sitemap clean, no secrets or private paths", (t) => {
  const distIndex = new URL("../dist/index.html", import.meta.url);
  if (!existsSync(distIndex)) {
    t.skip("dist/ not built — run npm run build first");
    return;
  }
  const html = readFileSync(distIndex, "utf8");
  assert.match(html, /<link rel="canonical" href="https:\/\/chandan-portfolio-tau\.vercel\.app\/" \/>/);

  const sitemap = readFileSync(new URL("../dist/sitemap.xml", import.meta.url), "utf8");
  assert.ok(sitemap.includes("https://chandan-portfolio-tau.vercel.app/lab"));
  assert.ok(!sitemap.includes("demo-"), "demo products must not be in sitemap");
  assert.ok(!sitemap.includes("checkout"), "checkout must not be in sitemap");

  const forbidden = ["CASHFREE_CLIENT_SECRET", "cfsk_", "github_pat_", "DOWNLOAD_TOKEN_SECRET", "PURCHASE_PROOF_SECRET", "private-product-map", "zipPath"];
  const assetFiles = readdirSync(new URL("../dist/assets", import.meta.url)).filter((f) => f.endsWith(".js"));
  for (const file of assetFiles) {
    const content = readFileSync(new URL(`../dist/assets/${file}`, import.meta.url), "utf8");
    for (const needle of forbidden) {
      assert.ok(!content.includes(needle), `${file} must not contain ${needle}`);
    }
  }
  assert.equal(getPurchaseProofSecret({ PURCHASE_PROOF_SECRET: "x".repeat(32) }).length, 32);
  assert.ok(createHash);
});
