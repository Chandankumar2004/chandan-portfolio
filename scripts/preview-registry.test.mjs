import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { getPreviewEntry, hasPreview, previewRegistry } from "../src/components/lab/previews/registry.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogue = JSON.parse(readFileSync(join(rootDir, "src/lab/data/products.json"), "utf8"));

test("preview registry contains the eternal-rose preview", () => {
  assert.equal(previewRegistry["eternal-rose"]?.type, "html");
  assert.equal(previewRegistry["eternal-rose"]?.src, "/lab-previews/eternal-rose/index.html");
});

test("every registry slug matches a catalogue product", () => {
  const slugs = new Set(catalogue.products.map((product) => product.slug));
  Object.keys(previewRegistry).forEach((slug) => assert.equal(slugs.has(slug), true, slug));
});

test("unknown slugs have no preview entry", () => {
  assert.equal(getPreviewEntry("does-not-exist"), null);
  assert.equal(hasPreview("does-not-exist"), false);
  assert.equal(hasPreview("eternal-rose"), true);
});

test("html previews are local, safe and self-contained", () => {
  Object.entries(previewRegistry)
    .filter(([, entry]) => entry.type === "html")
    .forEach(([slug, entry]) => {
      assert.match(entry.src, /^\/lab-previews\/[a-z0-9-]+(?:\.html|\/index\.html)$/, slug);
      const filePath = join(rootDir, "public", entry.src.slice(1));
      assert.equal(existsSync(filePath), true, entry.src);
      const html = readFileSync(filePath, "utf8");
      const withoutNamespaces = html.replace(/https?:\/\/www\.w3\.org\/2000\/svg/g, "");

      // Open Graph / Twitter Card metadata URLs are harmless metadata read by
      // social-media crawlers; they are not loaded by the browser as executable
      // resources. Remove <meta ... content="https://..."> values before checking.
      const withoutMeta = withoutNamespaces.replace(/<meta[^>]*content=["'][^"']*https?:\/\/[^"']*["'][^>]*>/gi, "");

      // No external executable resources: scripts, stylesheets, preloads, iframes, images.
      assert.doesNotMatch(withoutMeta, /<script[^>]+src=["']https?:\/\//gi, `${slug} must not load external scripts`);
      assert.doesNotMatch(withoutMeta, /<link[^>]+href=["']https?:\/\//gi, `${slug} must not load external stylesheets or preloads`);
      assert.doesNotMatch(withoutMeta, /<iframe[^>]+src=["']https?:\/\//gi, `${slug} must not load external iframes`);
      assert.doesNotMatch(withoutMeta, /<img[^>]+src=["']https?:\/\//gi, `${slug} must not load external images`);
      const scriptSrcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
      if (entry.src.endsWith("/index.html")) {
        scriptSrcs.forEach((src) => assert.match(src, /^\.\//, `${slug} directory preview must use relative local scripts`));
      } else {
        assert.equal(scriptSrcs.length, 0, `${slug} must be self-contained`);
      }
    });
});

test("react preview modules exist", () => {
  const registryDir = join(rootDir, "src/components/lab/previews");
  Object.entries(previewRegistry)
    .filter(([, entry]) => entry.type === "react")
    .forEach(([slug, entry]) => {
      assert.equal(existsSync(resolve(registryDir, entry.modulePath)), true, `${slug}: ${entry.modulePath}`);
    });
});

test("catalogue previewUrls point at the internal preview route", () => {
  catalogue.products.forEach((product) => {
    assert.equal(product.previewUrl, `/lab/preview/${product.slug}`);
  });
});