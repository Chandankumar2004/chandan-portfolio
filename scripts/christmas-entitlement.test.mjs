import test from "node:test";
import assert from "node:assert/strict";

import catalogue from "../src/lab/data/products.json" with { type: "json" };
import { createCreativeLabProductResolver } from "../api/_lib/creativeLabPayments.js";
import { issuePurchaseProof, verifyPurchaseProof } from "../api/_lib/purchaseProof.js";

const christmas = catalogue.products.find((product) => product.id === "christmas-magic-3d");
const secret = "local-test-secret-123456789";
const now = () => new Date("2026-12-24T00:00:00.000Z");

test("Christmas registers the approved v1.0.1 entitlement matrix but remains disabled by default", () => {
  assert.equal(christmas.version, "1.0.1");
  assert.equal(christmas.purchaseDisabled, true);
  assert.deepEqual(
    christmas.purchaseOptions.map(({ id, pricePaise }) => [id, pricePaise]),
    [["share_gift", 500], ["download_video", 1000], ["download_source", 2900]],
  );
});

test("server resolver fails closed for every disabled Christmas option", () => {
  const resolve = createCreativeLabProductResolver({
    PAYMENT_MODE: "mock",
    LAB_PAYMENTS_ENABLED: "false",
    LAB_LOCAL_TEST_PRODUCTS: "christmas-magic-3d",
  });
  for (const option of ["share_gift", "download_video", "download_source"]) {
    assert.throws(() => resolve("christmas-magic-3d", option), (error) => error.code === "PRODUCT_NOT_AVAILABLE");
  }
});

test("local Christmas mock gate enables all options only with explicit local configuration", () => {
  const env = {
    LAB_PAYMENT_MODE: "mock",
    LAB_PAYMENTS_ENABLED: "false",
    LAB_LOCAL_TEST_PRODUCTS: "christmas-magic-3d",
    LAB_LOCAL_CHRISTMAS_MOCK_ENABLED: "true",
  };
  const resolve = createCreativeLabProductResolver(env);
  assert.deepEqual(
    ["share_gift", "download_video", "download_source"].map((option) => resolve("christmas-magic-3d", option)),
    [
      { productId: "christmas-magic-3d", title: "Christmas Magic 3D", version: "1.0.1", pricePaise: 500, purchaseOption: "share_gift" },
      { productId: "christmas-magic-3d", title: "Christmas Magic 3D", version: "1.0.1", pricePaise: 1000, purchaseOption: "download_video" },
      { productId: "christmas-magic-3d", title: "Christmas Magic 3D", version: "1.0.1", pricePaise: 2900, purchaseOption: "download_source" },
    ],
  );
  assert.throws(() => createCreativeLabProductResolver({ ...env, VERCEL_ENV: "production" })("christmas-magic-3d", "share_gift"), (error) => error.code === "CONFIG");
  assert.throws(() => createCreativeLabProductResolver({ ...env, VERCEL_ENV: "preview" })("christmas-magic-3d", "share_gift"), (error) => error.code === "PRODUCT_NOT_AVAILABLE");
});

test("Christmas purchase proofs bind to product, version and purchase option", () => {
  const issued = issuePurchaseProof({
    secret,
    now,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-CHRISTMAS-1",
      productId: "christmas-magic-3d",
      version: "1.0.0",
      amountPaise: 1000,
      currency: "INR",
      purchaseOption: "download_video",
    },
  });
  const valid = verifyPurchaseProof({ secret, purchaseProof: issued.purchaseProof, websiteId: "creative-lab", orderId: "CL-CHRISTMAS-1", expectedPurchaseOption: "download_video", now });
  assert.equal(valid.productId, "christmas-magic-3d");
  assert.equal(valid.version, "1.0.0");
  assert.equal(valid.amountPaise, 1000);
  assert.throws(() => verifyPurchaseProof({ secret, purchaseProof: issued.purchaseProof, websiteId: "creative-lab", orderId: "CL-CHRISTMAS-1", expectedPurchaseOption: "download_source", now }), (error) => error.code === "FORBIDDEN");
  assert.throws(() => verifyPurchaseProof({ secret, purchaseProof: issued.purchaseProof, websiteId: "creative-lab", orderId: "CL-CHRISTMAS-1", expectedPurchaseOption: "download_video", now: () => new Date("2027-02-01T00:00:00.000Z") }), (error) => error.code === "FORBIDDEN");
});
