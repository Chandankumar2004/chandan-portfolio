import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  applyFilters,
  formatPrice,
  getProductBySlug,
  getPublishedProducts,
  getRelatedProducts,
  isFreeProduct,
  matchesSearch,
} from "../src/lab/lib/catalogue.js";
import { validateCatalogue } from "../src/lab/lib/validateCatalogue.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogue = JSON.parse(readFileSync(join(rootDir, "src/lab/data/products.json"), "utf8"));

const validProduct = (overrides = {}) => ({
  id: "test-product",
  slug: "test-product",
  title: "Test Product",
  descriptionShort: "Short test description.",
  descriptionFull: "Full test description.",
  category: "3d-creations",
  tags: ["test"],
  pricePaise: 1000,
  thumbnail: null,
  gallery: [],
  technologies: ["React"],
  previewUrl: null,
  version: "1.0.0",
  featured: false,
  status: "published",
  demo: false,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  license: "Test license.",
  ...overrides,
});

const withProduct = (overrides) => ({
  categories: catalogue.categories,
  products: [validProduct(overrides)],
});

test("real catalogue is valid", () => {
  const result = validateCatalogue(catalogue);
  assert.equal(result.valid, true, result.errors.join("; "));
});

test("duplicate product IDs are rejected", () => {
  const mutated = {
    categories: catalogue.categories,
    products: [validProduct(), validProduct({ slug: "another-slug" })],
  };
  assert.equal(validateCatalogue(mutated).valid, false);
});

test("duplicate slugs are rejected", () => {
  const mutated = {
    categories: catalogue.categories,
    products: [validProduct(), validProduct({ id: "another-id" })],
  };
  assert.equal(validateCatalogue(mutated).valid, false);
});

test("invalid category is rejected", () => {
  assert.equal(validateCatalogue(withProduct({ category: "nope" })).valid, false);
});

test("negative and non-integer prices are rejected", () => {
  assert.equal(validateCatalogue(withProduct({ pricePaise: -100 })).valid, false);
  assert.equal(validateCatalogue(withProduct({ pricePaise: 49.5 })).valid, false);
  assert.equal(validateCatalogue(withProduct({ pricePaise: 0 })).valid, true);
});

test("invalid dates are rejected", () => {
  assert.equal(validateCatalogue(withProduct({ createdAt: "2026-02-30" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ createdAt: "01/01/2026" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ updatedAt: "2025-12-31" })).valid, false);
});

test("unsafe thumbnail paths and preview URLs are rejected", () => {
  assert.equal(validateCatalogue(withProduct({ thumbnail: "../secret.png" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ thumbnail: "https://evil.example/x.png" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ previewUrl: "javascript:alert(1)" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ previewUrl: "/lab/test-product/preview" })).valid, true);
});

test("private keys are rejected in the public catalogue", () => {
  assert.equal(validateCatalogue(withProduct({ zipPath: "love-letters/x.zip" })).valid, false);
  assert.equal(validateCatalogue(withProduct({ githubPath: "love-letters/x.zip" })).valid, false);
});

test("draft and archived products are excluded from public results", () => {
  const products = [
    validProduct(),
    validProduct({ id: "draft-one", slug: "draft-one", status: "draft", featured: true }),
    validProduct({ id: "archived-one", slug: "archived-one", status: "archived" }),
  ];
  assert.equal(getPublishedProducts(products).length, 1);
  assert.equal(applyFilters(products, { query: "test" }).length, 1);
});

test("search is case-insensitive across title, tags and technologies", () => {
  const product = validProduct({ title: "Balloon", tags: ["fiesta"], technologies: ["GSAP"] });
  assert.equal(matchesSearch(product, "BALLOON"), true);
  assert.equal(matchesSearch(product, "FiEsTa"), true);
  assert.equal(matchesSearch(product, "gsap"), true);
  assert.equal(matchesSearch(product, "balloon gsap"), true);
  assert.equal(matchesSearch(product, "balloon missing"), false);
});

test("combined category, price and search filters work together", () => {
  const products = [
    validProduct({ id: "test-prod", slug: "test-prod", title: "Alpha Product", descriptionShort: "Alpha description" }),
    validProduct({ id: "free-one", slug: "free-one", title: "Free Item", descriptionShort: "Free description", pricePaise: 0, category: "3d-creations" }),
    validProduct({ id: "letter-one", slug: "letter-one", title: "Beta Item", descriptionShort: "Beta description", category: "3d-creations", pricePaise: 0 }),
  ];
  const result = applyFilters(products, { category: "3d-creations", price: "free", query: "free" });
  assert.deepEqual(result.map((p) => p.id), ["free-one"]);
});

test("free/paid classification and INR formatting", () => {
  assert.equal(isFreeProduct(validProduct({ pricePaise: 0 })), true);
  assert.equal(isFreeProduct(validProduct({ pricePaise: 1 })), false);
  assert.equal(formatPrice(0), "Free");
  assert.equal(formatPrice(4900), "₹49");
  assert.equal(formatPrice(14900), "₹149");
  assert.equal(formatPrice(1050), "₹10.50");
});

test("sorting: latest, oldest, price and name", () => {
  const products = [
    validProduct({ id: "b", slug: "b", title: "Beta", pricePaise: 2000, createdAt: "2026-01-02", updatedAt: "2026-01-02" }),
    validProduct({ id: "a", slug: "a", title: "Alpha", pricePaise: 500, createdAt: "2026-01-03", updatedAt: "2026-01-03" }),
    validProduct({ id: "c", slug: "c", title: "Gamma", pricePaise: 1000, createdAt: "2026-01-01", updatedAt: "2026-01-01" }),
  ];
  assert.deepEqual(applyFilters(products, { sort: "latest" }).map((p) => p.id), ["a", "b", "c"]);
  assert.deepEqual(applyFilters(products, { sort: "oldest" }).map((p) => p.id), ["c", "b", "a"]);
  assert.deepEqual(applyFilters(products, { sort: "price-asc" }).map((p) => p.id), ["a", "c", "b"]);
  assert.deepEqual(applyFilters(products, { sort: "price-desc" }).map((p) => p.id), ["b", "c", "a"]);
  assert.deepEqual(applyFilters(products, { sort: "name-asc" }).map((p) => p.id), ["a", "b", "c"]);
});

test("real catalogue: published products are valid and preview-only entries are not sale items", () => {
  const published = getPublishedProducts(catalogue.products);
  assert.equal(published.length, catalogue.products.length);
  assert.equal(published.filter((product) => !product.previewOnly && isFreeProduct(product)).length, 0);
  const eternalRose = catalogue.products.find((p) => p.slug === "eternal-rose");
  assert.equal(eternalRose.status, "published");
  assert.equal(eternalRose.demo, false);
  const christmas = catalogue.products.find((p) => p.slug === "christmas-magic-3d");
  assert.equal(christmas.previewOnly, false);
  assert.equal(christmas.purchaseDisabled, false);
  assert.equal(getProductBySlug(catalogue.products, "eternal-rose")?.id, "eternal-rose");
  const letters = applyFilters(catalogue.products, { category: "love-letters", query: "ENVELOPE" });
  assert.deepEqual(letters.map((p) => p.slug), []);
});

test("Christmas uses the reusable lazy product-card preview assets", () => {
  const christmas = catalogue.products.find((p) => p.slug === "christmas-magic-3d");
  assert.equal(christmas.previewVideo.src, "/lab-previews/christmas-magic-3d/preview/preview.mp4");
  assert.equal(christmas.previewVideo.fallbackSrc, "/lab-previews/christmas-magic-3d/preview/preview.webm");
  assert.equal(christmas.previewVideo.mimeType, "video/mp4");
  assert.equal(christmas.previewVideo.fallbackMimeType, "video/webm");
  assert.ok(readFileSync(join(rootDir, "public", christmas.previewVideo.src.slice(1))));
  assert.ok(readFileSync(join(rootDir, "public", christmas.previewVideo.fallbackSrc.slice(1))));
});

test("getProductBySlug resolves published products only", () => {
  assert.equal(getProductBySlug(catalogue.products, "eternal-rose")?.id, "eternal-rose");
  assert.equal(getProductBySlug(catalogue.products, "does-not-exist"), null);
  assert.equal(getProductBySlug(catalogue.products, ""), null);
  const mixed = [
    validProduct({ status: "draft" }),
    validProduct({ id: "arch", slug: "arch", status: "archived" }),
  ];
  assert.equal(getProductBySlug(mixed, "test-product"), null);
  assert.equal(getProductBySlug(mixed, "arch"), null);
});

test("getRelatedProducts prefers same category, excludes self and unpublished", () => {
  const products = [
    validProduct({ id: "self", slug: "self", category: "3d-creations", createdAt: "2026-01-03", updatedAt: "2026-01-03" }),
    validProduct({ id: "same-1", slug: "same-1", category: "3d-creations", createdAt: "2026-01-02", updatedAt: "2026-01-02" }),
    validProduct({ id: "same-draft", slug: "same-draft", category: "3d-creations", status: "draft", createdAt: "2026-01-04", updatedAt: "2026-01-04" }),
    validProduct({ id: "other-1", slug: "other-1", category: "3d-creations", createdAt: "2026-01-01", updatedAt: "2026-01-01" }),
  ];
  const related = getRelatedProducts(products, products[0], 3);
  assert.deepEqual(related.map((p) => p.id), ["same-1", "other-1"]);
  assert.deepEqual(getRelatedProducts(products, null), []);
});
