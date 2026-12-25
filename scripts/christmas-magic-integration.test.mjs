import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import catalogue from "../src/lab/data/products.json" with { type: "json" };
import { getPreviewEntry } from "../src/components/lab/previews/registry.js";
import { getPurchaseOptions, isPreviewOnlyProduct } from "../src/lab/lib/catalogue.js";

const root = process.cwd();

test("Christmas Magic 3D uses the shared purchase architecture", () => {
  const product = catalogue.products.find((item) => item.id === "christmas-magic-3d");
  assert.ok(product);
  assert.equal(product.version, "1.0.2");
  assert.equal(product.demo, false);
  assert.equal(isPreviewOnlyProduct(product), false);
  assert.equal(product.purchaseDisabled, false);
  assert.deepEqual(getPurchaseOptions(product).map(({ id }) => id), ["share_gift", "download_video", "download_source"]);
  assert.equal(product.tags.includes("christmas"), true);
  assert.equal(product.tags.includes("webgl"), true);
});

test("Christmas preview is same-origin and has no external executable resources", () => {
  const entry = getPreviewEntry("christmas-magic-3d");
  assert.equal(entry?.type, "html");
  const previewPath = join(root, "public", entry.src.slice(1));
  assert.equal(existsSync(previewPath), true);
  const html = readFileSync(previewPath, "utf8");
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:\/\//i);
  assert.match(html, /src=["']\.\/assets\//);
  assert.match(html, /href=["']\.\/assets\//);
});

test("Christmas preview build contains local runtime assets", () => {
  const rootDir = join(root, "public", "lab-previews", "christmas-magic-3d");
  const html = readFileSync(join(rootDir, "index.html"), "utf8");
  const scriptPath = html.match(/<script[^>]+src=["']([^"']+\.js)["']/i)?.[1];
  const stylesheetPath = html.match(/<link[^>]+href=["']([^"']+\.css)["']/i)?.[1];
  assert.ok(scriptPath?.startsWith("./assets/"));
  assert.ok(stylesheetPath?.startsWith("./assets/"));
  for (const relative of [scriptPath.slice(2), stylesheetPath.slice(2), "og-image.jpg"]) {
    const file = join(rootDir, relative);
    assert.equal(existsSync(file), true, relative);
    assert.ok(statSync(file).size > 100, relative);
  }
});
