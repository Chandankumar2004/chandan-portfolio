import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { validatePrivateMap } from "../api/_lib/githubStorage.js";
import {
  PublishingError,
  buildManifest,
  buildNewProduct,
  buildPrivateMap,
  collectSourceFiles,
  inrToPaise,
  insertRegistryHtmlEntry,
  packageSource,
  sha256Hex,
  slugify,
  uniqueSlug,
  verifyZipAgainstManifest,
  withRollback,
  writeReleasePackage,
} from "./lib/publishing.mjs";
import { readStoredZipEntries } from "./lib/zipStore.mjs";

const repoRoot = join(fileURLToPath(import.meta.url), "..", "..");

const makeTempDir = (t, prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => {
    try {
      execFileSync(process.platform === "win32" ? "cmd" : "rm", process.platform === "win32" ? ["/c", "rmdir", "/s", "/q", dir] : ["-rf", dir], { stdio: "ignore" });
    } catch {}
  });
  return dir;
};

const writeSource = (root, files) => {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel);
    mkdirSync(join(abs, ".."), { recursive: true });
    writeFileSync(abs, content);
  }
};

const baseCatalogue = () => ({
  categories: [
    { id: "all", label: "All" },
    { id: "animations", label: "Animations" },
    { id: "experiments", label: "Experiments" },
  ],
  products: [],
});

const baseInput = {
  title: "Test Burst",
  category: "animations",
  descriptionShort: "Short.",
  descriptionFull: "Full description.",
  tags: "canvas,particles",
  technologies: "Canvas,JavaScript",
  priceInr: "20",
  version: "1.0.0",
  license: "Demo license.",
};

test("INR conversion is exact integer paise and rejects invalid amounts", () => {
  assert.equal(inrToPaise("49"), 4900);
  assert.equal(inrToPaise("49.5"), 4950);
  assert.equal(inrToPaise("0.10"), 10);
  assert.equal(inrToPaise(20), 2000);
  assert.equal(inrToPaise("₹1,499.00"), 149900);
  for (const bad of ["1.234", "-5", "abc", "", "1e3", NaN]) {
    assert.throws(() => inrToPaise(bad), PublishingError, String(bad));
  }
});

test("registration generates unique immutable ids/slugs and defaults to draft", () => {
  const catalogue = baseCatalogue();
  const first = buildNewProduct({ catalogue, input: baseInput });
  assert.equal(first.status, "draft");
  assert.equal(first.slug, "test-burst");
  assert.equal(first.pricePaise, 2000);
  catalogue.products.push(first);
  const second = buildNewProduct({ catalogue, input: baseInput });
  assert.notEqual(second.id, first.id);
  assert.notEqual(second.slug, first.slug);
  assert.equal(slugify("  Aurora   Burst! "), "aurora-burst");
  assert.equal(uniqueSlug("a-b", new Set(["a-b", "a-b-2"])), "a-b-3");
});

test("registration rejects unknown categories and invalid prices", () => {
  assert.throws(() => buildNewProduct({ catalogue: baseCatalogue(), input: { ...baseInput, category: "nope" } }), PublishingError);
  assert.throws(() => buildNewProduct({ catalogue: baseCatalogue(), input: { ...baseInput, priceInr: "9.999" } }), PublishingError);
  assert.throws(() => buildNewProduct({ catalogue: baseCatalogue(), input: { ...baseInput, version: "v1" } }), PublishingError);
});

test("packaging excludes node_modules, env files, logs and build artifacts", (t) => {
  const source = makeTempDir(t, "lab-publish-src-");
  writeSource(source, {
    "index.html": "<html>ok</html>",
    "README.md": "# Demo",
    "node_modules/pkg/index.js": "module.exports = 1;",
    ".env.local": "TOKEN=should-not-ship",
    "debug.log": "noise",
    "dist/bundle.js": "built",
  });
  const files = collectSourceFiles(source);
  assert.deepEqual(files.map((f) => f.relPath), ["index.html", "README.md"]);
});

test("packaging scans for secrets and excludes credential files", (t) => {
  const source = makeTempDir(t, "lab-publish-secret-");
  writeSource(source, {
    "index.html": "<html>ok</html>",
    "config.js": 'const apiKey = "sk_live_1234567890abcdef";',
  });
  const releaseDir = makeTempDir(t, "lab-publish-rel-");
  assert.throws(
    () => packageSource({ sourceDir: source, slug: "test-burst", version: "1.0.0", category: "animations", releaseDir }),
    (e) => e.code === "SECRET_DETECTED"
  );
  assert.equal(existsSync(join(releaseDir, "animations/test-burst-v1.0.0.zip")), false);

  const cleanSource = makeTempDir(t, "lab-publish-clean-");
  writeSource(cleanSource, {
    "index.html": "<html>ok</html>",
    "config.js": 'const apiKey = process.env.MY_KEY || "your-api-key-here";',
  });
  const packaged = packageSource({ sourceDir: cleanSource, slug: "test-burst", version: "1.0.0", category: "animations", releaseDir });
  const entries = readStoredZipEntries(packaged.zipBuffer);
  assert.deepEqual(entries.map((e) => e.name), ["config.js", "index.html"]);
});

test("symlink escapes outside the source directory are rejected", (t) => {
  const source = makeTempDir(t, "lab-publish-link-src-");
  const outside = makeTempDir(t, "lab-publish-outside-");
  writeSource(source, { "index.html": "<html>ok</html>" });
  writeSource(outside, { "evil.txt": "escape" });
  let linked = false;
  try {
    symlinkSync(join(outside, "evil.txt"), join(source, "evil-link.txt"));
    linked = true;
  } catch {
    try {
      symlinkSync(outside, join(source, "linked-dir"), "junction");
      linked = true;
    } catch {}
  }
  if (!linked) {
    t.skip("Symlinks/junctions not permitted on this platform.");
    return;
  }
  assert.throws(() => collectSourceFiles(source), (e) => e.code === "UNSAFE_PATH");
});

test("package writes versioned ZIP + SHA-256 manifest and never overwrites a release", (t) => {
  const source = makeTempDir(t, "lab-publish-src2-");
  const releaseDir = makeTempDir(t, "lab-publish-rel2-");
  writeSource(source, { "index.html": "<html>v1</html>", "README.md": "# v1" });
  const packaged = packageSource({ sourceDir: source, slug: "test-burst", version: "1.0.0", category: "animations", releaseDir });
  assert.equal(packaged.zipPath, "animations/test-burst-v1.0.0.zip");
  const manifest = buildManifest({
    productId: "test-burst",
    slug: "test-burst",
    version: "1.0.0",
    category: "animations",
    zipPath: packaged.zipPath,
    fileName: packaged.fileName,
    zipBuffer: packaged.zipBuffer,
    fileEntries: packaged.fileEntries,
  });
  assert.equal(manifest.sha256, sha256Hex(packaged.zipBuffer));
  assert.equal(manifest.files.length, 2);

  const dry = writeReleasePackage({ releaseDir, packaged, manifest, dryRun: true });
  assert.equal(existsSync(join(releaseDir, packaged.zipPath)), false);
  void dry;

  writeReleasePackage({ releaseDir, packaged, manifest });
  const onDisk = readFileSync(join(releaseDir, packaged.zipPath));
  assert.equal(sha256Hex(onDisk), manifest.sha256);
  assert.equal(verifyZipAgainstManifest(join(releaseDir, packaged.zipPath), manifest), null);
  writeFileSync(join(releaseDir, packaged.zipPath), Buffer.from("tampered"));
  assert.match(verifyZipAgainstManifest(join(releaseDir, packaged.zipPath), manifest), /Checksum mismatch/);

  assert.throws(() => writeReleasePackage({ releaseDir, packaged, manifest }), (e) => e.code === "RELEASE_EXISTS");
});

test("oversized packages are rejected before writing", (t) => {
  const source = makeTempDir(t, "lab-publish-big-");
  const releaseDir = makeTempDir(t, "lab-publish-rel3-");
  writeSource(source, { "big.txt": "x".repeat(5000) });
  assert.throws(
    () => packageSource({ sourceDir: source, slug: "big", version: "1.0.0", category: "animations", releaseDir, maxBytes: 100 }),
    (e) => e.code === "SIZE_LIMIT"
  );
});

test("version updates preserve historical releases and map entries", (t) => {
  const source = makeTempDir(t, "lab-publish-ver-");
  const releaseDir = makeTempDir(t, "lab-publish-rel4-");
  writeSource(source, { "index.html": "<html>v1</html>" });
  const pkg = (version) =>
    packageSource({ sourceDir: source, slug: "test-burst", version, category: "animations", releaseDir });
  const p1 = pkg("1.0.0");
  const m1 = buildManifest({ productId: "test-burst", slug: "test-burst", version: "1.0.0", category: "animations", zipPath: p1.zipPath, fileName: p1.fileName, zipBuffer: p1.zipBuffer, fileEntries: p1.fileEntries });
  writeReleasePackage({ releaseDir, packaged: p1, manifest: m1 });

  writeSource(source, { "index.html": "<html>v1.1</html>" });
  const p2 = pkg("1.1.0");
  const m2 = buildManifest({ productId: "test-burst", slug: "test-burst", version: "1.1.0", category: "animations", zipPath: p2.zipPath, fileName: p2.fileName, zipBuffer: p2.zipBuffer, fileEntries: p2.fileEntries });
  writeReleasePackage({ releaseDir, packaged: p2, manifest: m2 });

  assert.ok(existsSync(join(releaseDir, "animations/test-burst-v1.0.0.zip")));
  assert.ok(existsSync(join(releaseDir, "animations/test-burst-v1.1.0.zip")));

  const map = buildPrivateMap({}, [
    { productId: "test-burst", version: "1.0.0", zipPath: p1.zipPath, fileName: p1.fileName },
    { productId: "test-burst", version: "1.1.0", zipPath: p2.zipPath, fileName: p2.fileName },
  ]);
  assert.equal(Object.keys(map).length, 2);
  assert.equal(validatePrivateMap(map).valid, true);
  const rebuilt = buildPrivateMap(map, [{ productId: "test-burst", version: "1.0.0", zipPath: p1.zipPath, fileName: p1.fileName }]);
  assert.deepEqual(rebuilt, map);
  assert.throws(
    () => buildPrivateMap(map, [{ productId: "test-burst", version: "1.0.0", zipPath: "animations/other-v1.zip", fileName: "other-v1.zip" }]),
    (e) => e.code === "MAP_COLLISION"
  );
});

test("rollback restores overwritten files on failure", async (t) => {
  const dir = makeTempDir(t, "lab-publish-rb-");
  const a = join(dir, "a.json");
  const b = join(dir, "b.json");
  writeFileSync(a, "original-a");
  writeFileSync(b, "original-b");
  await assert.rejects(
    withRollback([a, b], async () => {
      writeFileSync(a, "changed-a");
      writeFileSync(b, "changed-b");
      throw new PublishingError("simulated failure");
    })
  );
  assert.equal(readFileSync(a, "utf8"), "original-a");
  assert.equal(readFileSync(b, "utf8"), "original-b");
});

test("preview registry insertion preserves existing entries and rejects duplicates", () => {
  const registryText = `export const previewRegistry = {\n  "existing-one": {\n    type: "html",\n    src: "/lab-previews/existing-one.html",\n  },\n};\n`;
  const updated = insertRegistryHtmlEntry(registryText, "new-design", "/lab-previews/new-design.html");
  assert.ok(updated.includes('"existing-one"'));
  assert.ok(updated.includes('"new-design"'));
  assert.throws(() => insertRegistryHtmlEntry(updated, "new-design", "/lab-previews/new-design.html"), (e) => e.code === "DUPLICATE");
});

test("list:designs CLI runs and shows the published demo design", () => {
  const output = execFileSync(process.execPath, [join(repoRoot, "scripts/publish-design.mjs"), "list"], { cwd: repoRoot, encoding: "utf8" });
  assert.ok(output.includes("eternal-rose"));
  assert.ok(output.includes("1 product(s)"));
});
