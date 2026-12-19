import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  collectPreviewFiles,
  insertRegistryHtmlEntry,
  packageSource,
  planPreviewPublish,
  previewDirSrc,
  previewPlansEqual,
  replaceRegistryHtmlSrc,
  restoreDirSnapshot,
  snapshotDirFiles,
  writePreviewPlan,
} from "./lib/publishing.mjs";
import { readStoredZipEntries } from "./lib/zipStore.mjs";
import { captureThumbnail, findChrome } from "./capture-thumbnail.mjs";

const makeDesign = (t, files) => {
  const dir = mkdtempSync(join(tmpdir(), "p11b-design-"));
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, content);
  }
  return dir;
};

const multifile = {
  "index.html": '<!doctype html><link rel="stylesheet" href="./style.css"><script type="module" src="./app.js"></script>',
  "style.css": "body{background:#050816}",
  "app.js": "import * as THREE from './three.module.js'; console.log(THREE.REVISION);",
  "three.module.js": "export const REVISION='test';",
  "assets/note.txt": "relative asset",
  "README.md": "# Fixture design",
  "LICENSE.txt": "Fixture licence",
};

test("multi-file preview: collect requires index.html and preserves relative assets", (t) => {
  const dir = makeDesign(t, multifile);
  const { files, totalBytes } = collectPreviewFiles(dir);
  const rels = files.map((f) => f.relPath);
  assert.ok(rels.includes("index.html"));
  assert.ok(rels.includes("assets/note.txt"));
  assert.ok(rels.includes("three.module.js"));
  assert.ok(totalBytes > 0);

  const bare = makeDesign(t, { "app.js": "console.log(1)" });
  assert.throws(() => collectPreviewFiles(bare), (e) => e.code === "VALIDATION");
});

test("multi-file preview: secrets and symlink escapes are rejected; size cap enforced", (t) => {
  const secretDir = makeDesign(t, {
    "index.html": "<html></html>",
    "app.js": 'const apiKey = "sk_live_abcdefghijklmnop";',
  });
  assert.throws(() => collectPreviewFiles(secretDir), (e) => e.code === "SECRET_DETECTED");

  const big = makeDesign(t, { "index.html": "<html></html>", "blob.bin": Buffer.alloc(2048, 65) });
  assert.throws(() => collectPreviewFiles(big, { maxBytes: 1024 }), (e) => e.code === "SIZE_LIMIT");

  const linkDir = makeDesign(t, { "index.html": "<html></html>" });
  const outside = join(tmpdir(), `p11b-outside-${Date.now()}.txt`);
  writeFileSync(outside, "outside");
  try {
    symlinkSync(outside, join(linkDir, "escape.txt"));
    assert.throws(() => collectPreviewFiles(linkDir), (e) => e.code === "UNSAFE_PATH");
  } catch (e) {
    if (e.code !== "UNSAFE_PATH") t.skip(`symlinks unavailable here: ${e.code || e.message}`);
  }
});

test("multi-file preview: plan + write + snapshot/restore round-trips a directory", (t) => {
  const dir = makeDesign(t, multifile);
  const dest = join(mkdtempSync(join(tmpdir(), "p11b-dest-")), "my-slug");
  const plan = planPreviewPublish({ sourceDir: dir, destDir: dest });
  assert.equal(previewDirSrc("my-slug"), "/lab-previews/my-slug/index.html");
  writePreviewPlan({ destDir: dest, files: plan.files });
  assert.ok(existsSync(join(dest, "index.html")));
  assert.ok(existsSync(join(dest, "assets/note.txt")));
  assert.equal(readFileSync(join(dest, "app.js"), "utf8"), multifile["app.js"]);

  const snapshot = snapshotDirFiles(dest);
  assert.ok(previewPlansEqual(snapshot, plan.files));
  writeFileSync(join(dest, "stale.txt"), "stale");
  restoreDirSnapshot(dest, snapshot);
  assert.ok(!existsSync(join(dest, "stale.txt")));
  assert.ok(existsSync(join(dest, "index.html")));
});

test("registry helpers: insert, replace src, duplicate rejection", () => {
  const base = 'export const previewRegistry = {\n  "existing": {\n    type: "html",\n    src: "/lab-previews/existing.html",\n  },\n};\n';
  const inserted = insertRegistryHtmlEntry(base, "new-design", previewDirSrc("new-design"));
  assert.ok(inserted.includes('"/lab-previews/new-design/index.html"'));
  assert.throws(() => insertRegistryHtmlEntry(inserted, "new-design", "/x"), (e) => e.code === "DUPLICATE");
  const replaced = replaceRegistryHtmlSrc(base, "existing", "/lab-previews/existing/index.html");
  assert.ok(replaced.includes('src: "/lab-previews/existing/index.html"'));
  assert.throws(() => replaceRegistryHtmlSrc(base, "missing", "/x"), (e) => e.code === "VALIDATION");
});

test("packaging a multi-file Three.js-style design ships transitive imports and assets", (t) => {
  const dir = makeDesign(t, {
    ...multifile,
    "three.core.js": "export const CORE = true;",
  });
  const releaseDir = mkdtempSync(join(tmpdir(), "p11b-release-"));
  const packaged = packageSource({
    sourceDir: dir,
    slug: "fixture-three",
    version: "1.0.0",
    category: "3d-creations",
    releaseDir,
  });
  assert.equal(packaged.fileName, "fixture-three-v1.0.0.zip");
  const entries = readStoredZipEntries(packaged.zipBuffer);
  const names = entries.map((e) => e.name);
  for (const expected of ["index.html", "style.css", "app.js", "three.module.js", "three.core.js", "assets/note.txt", "LICENSE.txt"]) {
    assert.ok(names.includes(expected), `missing ${expected} in ${names.join(",")}`);
  }
});

test("thumbnail capture renders a real PNG from a served design (skipped without Chrome)", async (t) => {
  if (!findChrome()) {
    t.skip("No Chrome/Chromium/Edge binary available");
    return;
  }
  const dir = makeDesign(t, {
    "index.html": "<!doctype html><body style='margin:0;background:#050816'><canvas id=c width=320 height=200></canvas><script>const x=document.getElementById('c').getContext('2d');x.fillStyle='#915eff';x.fillRect(40,60,240,80);</script></body>",
  });
  const out = join(mkdtempSync(join(tmpdir(), "p11b-thumb-")), "thumb.png");
  const result = await captureThumbnail({ sourceDir: dir, outputPath: out, width: 320, height: 200, virtualTimeMs: 3000 });
  const bytes = readFileSync(out);
  assert.equal(bytes[0], 0x89);
  assert.equal(bytes[1], 0x50);
  assert.equal(bytes.readUInt32BE(16), 320);
  assert.equal(bytes.readUInt32BE(20), 200);
  assert.ok(result.bytes > 100, `expected a non-trivial PNG, got ${result.bytes} bytes`);
});

test("preview assets are served with CORS * (vercel.json) for opaque-origin module imports", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const rule = config.headers.find((h) => h.source === "/lab-previews/(.*)");
  assert.ok(rule, "missing /lab-previews/(.*) header rule");
  const acao = rule.headers.find((h) => h.key === "Access-Control-Allow-Origin");
  assert.equal(acao?.value, "*");
});

test("publish CLI dry-run registers a multi-file preview without writing", () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
  const out = execFileSync(
    process.execPath,
    [
      join(repoRoot, "scripts/publish-design.mjs"),
      "add",
      "--dry-run",
      "--title=Phase11B Dry Run Fixture",
      "--category=3d-creations",
      "--price=49",
      "--descriptionShort=Fixture short",
      "--descriptionFull=Fixture full description",
      "--technologies=HTML,JavaScript",
      "--license=Fixture licence",
      "--demo=false",
      "--preview-dir=designs-src/aurora-burst",
    ],
    { cwd: repoRoot, encoding: "utf8" }
  );
  assert.match(out, /Would publish \d+ preview file\(s\)/);
  assert.match(out, /Real product draft/);
});
