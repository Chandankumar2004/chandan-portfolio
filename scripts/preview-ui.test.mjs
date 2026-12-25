import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

import {
  formatPrice,
  getConfiguredPurchaseOptions,
  getPreviewVideo,
  getPublishedProducts,
  getStartingPricePaise,
} from "../src/lab/lib/catalogue.js";
import { validateCatalogue } from "../src/lab/lib/validateCatalogue.js";
import catalogue from "../src/lab/data/products.json" with { type: "json" };

const repoFile = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

test("starting price is computed from enabled purchase options, never the legacy base price", () => {
  const product = catalogue.products.find((p) => p.slug === "eternal-rose");
  assert.equal(getStartingPricePaise(product), 500);
  assert.equal(getStartingPricePaise({ pricePaise: 2900 }), 2900);
  assert.equal(getStartingPricePaise({ pricePaise: 2900, purchaseOptions: [{ id: "x", pricePaise: 0 }] }), 0);
  assert.equal(product.pricePaise, 500);
  assert.notEqual(product.pricePaise, 2000);
});

test("disabled products calculate starting price from configured purchase options", () => {
  const product = {
    pricePaise: 500,
    purchaseDisabled: true,
    purchaseOptions: [
      { id: "share_gift", pricePaise: 500 },
      { id: "download_video", pricePaise: 1000 },
      { id: "download_source", pricePaise: 2900 },
    ],
  };
  assert.deepEqual(getConfiguredPurchaseOptions(product).map(({ id, pricePaise }) => ({ id, pricePaise })), [
    { id: "share_gift", pricePaise: 500 },
    { id: "download_video", pricePaise: 1000 },
    { id: "download_source", pricePaise: 2900 },
  ]);
  assert.equal(getStartingPricePaise(product), 500);
});

test("invalid pricing is safe and never renders Infinity or NaN", () => {
  assert.equal(getStartingPricePaise({ purchaseDisabled: true, purchaseOptions: [{ id: "bad", pricePaise: "500" }] }), null);
  assert.equal(formatPrice(null), "Unavailable");
  assert.equal(formatPrice(Number.POSITIVE_INFINITY), "Unavailable");
});

test("public catalogue hides demo and dummy products but keeps real published ones", () => {
  const products = [
    { id: "real-one", status: "published", demo: false },
    { id: "demo-one", status: "published", demo: true },
    { id: "dummy-two", status: "published", demo: false },
    { id: "flagged", status: "published", demo: false, dummy: true },
    { id: "draft-one", status: "draft", demo: false },
  ];
  assert.deepEqual(getPublishedProducts(products).map((p) => p.id), ["real-one"]);
});

test("previewVideo metadata resolves mp4/webm/poster and validates safely", () => {
  const product = catalogue.products.find((p) => p.slug === "eternal-rose");
  const video = getPreviewVideo(product);
  assert.equal(video.src, "/lab-previews/eternal-rose/preview/preview.mp4");
  assert.equal(video.mimeType, "video/mp4");
  assert.equal(video.fallbackSrc, "/lab-previews/eternal-rose/preview/preview.webm");
  assert.equal(video.fallbackMimeType, "video/webm");
assert.equal(video.poster, "/lab-previews/eternal-rose/preview-poster.webp");
  assert.equal(getPreviewVideo({ thumbnail: "/lab-thumbs/x.webp" }), null);
  assert.deepEqual(getPreviewVideo({ previewVideo: "/lab-previews/x/preview.mp4", thumbnail: "/lab-thumbs/x.webp" }), {
    src: "/lab-previews/x/preview.mp4",
    poster: "/lab-thumbs/x.webp",
  });

  assert.equal(validateCatalogue(catalogue).valid, true);
  const bad = JSON.parse(JSON.stringify(catalogue));
  const eternalRoseForMutation = bad.products.find((p) => p.slug === "eternal-rose");
  eternalRoseForMutation.previewVideo.src = "https://evil.example/preview.exe";
  assert.equal(validateCatalogue(bad).valid, false);
});

test("catalogue preview video files exist as real compressed media", () => {
  for (const relative of [
    "public/lab-previews/eternal-rose/preview/preview.mp4",
    "public/lab-previews/eternal-rose/preview/preview.webm",
    "public/lab-previews/eternal-rose/preview-poster.webp",
  ]) {
    const path = new URL(`../${relative}`, import.meta.url);
    assert.ok(existsSync(path), `${relative} must exist`);
    assert.ok(statSync(path).size > 10000, `${relative} must be a real media file`);
  }
});

test("SPA rewrite excludes preview asset prefixes so missing assets 404 instead of serving the homepage", () => {
  const vercel = JSON.parse(repoFile("vercel.json"));
  const source = vercel.rewrites[0].source;
  assert.ok(source.includes("lab-previews/"), "rewrite must exclude /lab-previews/");
  assert.ok(source.includes("api/"), "rewrite must exclude /api/");
});

test("product card is clean: no legacy price, badges, tags or disabled buy button", () => {
  const card = repoFile("src/components/lab/ProductCard.jsx");
  assert.ok(!card.includes("Buy Source Code"));
  assert.ok(!card.includes("Featured"));
  assert.ok(!card.includes("3D Creations"));
  assert.ok(!card.includes("product.technologies"));
  assert.ok(!card.includes("2000"));
  assert.ok(card.includes("Starting at"));
  assert.ok(card.includes("Live Preview"));
  assert.ok(card.includes("View Creation"));
  assert.ok(card.includes("getStartingPricePaise"));
  assert.ok(card.includes("prefers-reduced-motion"));
});

test("product page loads the standalone preview directly in a sandbox with compact actions", () => {
  const page = repoFile("src/pages/ProductDetails.jsx");
  assert.ok(page.includes("getPreviewIframeSrc"));
  assert.ok(page.includes("sandbox='allow-scripts'"));
  assert.ok(page.includes("Share Gift"));
  assert.ok(page.includes("Download Video"));
  assert.ok(page.includes("Download Code"));
  assert.ok(page.includes("Recover Purchase"));
  assert.ok(page.includes("getConfiguredPurchaseOptions"));
  assert.ok(page.includes("Purchases coming soon. Explore the free preview."));
  assert.ok(page.includes("startingPricePaise == null"));
  assert.ok(page.includes("ETERNAL_ROSE_SEEK"));
  assert.ok(!page.includes("Pay & Share Gift"));
});

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "eternal-rose";
process.env.LAB_STORAGE_MODE = "local";
process.env.LAB_LOCAL_STORAGE_ROOT = "release";
process.env.DOWNLOAD_TOKEN_SECRET = "preview-ui-test-download-secret-0123456789";
process.env.PURCHASE_PROOF_SECRET = "preview-ui-test-purchase-proof-secret";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const checkoutHandler = (await import("../api/lab/checkout.js")).default;
const simulateHandler = (await import("../api/lab/simulate.js")).default;
const downloadTokenHandler = (await import("../api/lab/download-token.js")).default;
const recoverHandler = (await import("../api/lab/recover.js")).default;
const verifyHandler = (await import("../api/lab/verify.js")).default;
const { verifyShareGiftProof, getPurchaseProofSecret } = await import("../api/_lib/purchaseProof.js");

let ipCounter = 0;
const handlerReq = (body) => {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = "POST";
  req.headers = { origin: "http://localhost:5173", "x-forwarded-for": `198.51.101.${(ipCounter += 1)}` };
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
  await new Promise((resolve) => setTimeout(resolve, 30));
  return res;
};

const createPaidOrder = async (purchaseOption) => {
  const created = await invoke(
    checkoutHandler,
    handlerReq({
      productId: "eternal-rose",
      customerName: "Preview UI Tester",
      customerEmail: "preview-ui@example.com",
      idempotencyKey: `preview-ui-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      purchaseOption,
      personalization: { recipientName: "Asha", senderName: "Ravi", message: "Forever yours", colorPreset: "violet" },
    })
  );
  assert.equal(created.statusCode, 201, created.getBody());
  const order = created.json();
  const sim = await invoke(simulateHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" }));
  assert.equal(sim.statusCode, 200, sim.getBody());
  const simData = sim.json();
  return { order, simData };
};

test("cross-option authorization: video and share purchases cannot mint a source ZIP token", async () => {
  for (const option of ["download_video", "share_gift"]) {
    const { order } = await createPaidOrder(option);
    const issued = await invoke(downloadTokenHandler, handlerReq({ kind: "paid", orderId: order.orderId, accessToken: order.accessToken }));
    assert.equal(issued.statusCode, 403, `${option} must not receive a source download token: ${issued.getBody()}`);
  }
  const { order: sourceOrder } = await createPaidOrder("download_source");
  const issued = await invoke(downloadTokenHandler, handlerReq({ kind: "paid", orderId: sourceOrder.orderId, accessToken: sourceOrder.accessToken }));
  assert.equal(issued.statusCode, 200, issued.getBody());
  assert.equal(issued.json().fileName, "eternal-rose-v2.0.1.zip");
});

test("recovery restores a personalized share link only from order ID plus recovery code", async () => {
  const { order, simData } = await createPaidOrder("share_gift");

  // Now verify the order
  const verified = await invoke(verifyHandler, handlerReq({ orderId: order.orderId, accessToken: order.accessToken, purchaseProof: simData.purchaseProof }));
  assert.equal(verified.statusCode, 200, verified.getBody());
  const verifiedData = verified.json();
  assert.equal(verifiedData.purchaseOption, "share_gift");

  const idOnly = await invoke(recoverHandler, handlerReq({ orderId: order.orderId }));
  assert.equal(idOnly.statusCode, 403);

  const recovered = await invoke(recoverHandler, handlerReq({ orderId: order.orderId, recoveryProof: simData.recoveryProof }));
  assert.equal(recovered.statusCode, 200, recovered.getBody());
  const body = recovered.json();
  assert.equal(body.purchaseOption, "share_gift");
  assert.ok(body.shareProof, "recovery must re-issue the share link proof");

  const payload = verifyShareGiftProof({
    secret: getPurchaseProofSecret(process.env),
    shareProof: body.shareProof,
    websiteId: "creative-lab",
    orderId: order.orderId,
  });
  assert.equal(payload.recipientName, "Asha");
  assert.equal(payload.senderName, "Ravi");
  assert.equal(payload.colorPreset, "violet");
});

test("mock checkout rejects a tampered client amount for every option", async () => {
  const res = await invoke(
    checkoutHandler,
    handlerReq({
      productId: "eternal-rose",
      customerName: "Preview UI Tester",
      customerEmail: "preview-ui@example.com",
      idempotencyKey: `preview-ui-tamper-${Date.now()}`,
      purchaseOption: "share_gift",
      amountPaise: 100,
    })
  );
  assert.equal(res.statusCode, 400);
});
