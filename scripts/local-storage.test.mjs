import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { computeSha256Hex, getProductFile } from "../api/_lib/githubStorage.js";
import { createLocalStorageAdapter } from "../api/_lib/localStorage.js";
import { createStorageAdapter } from "../api/_lib/storage.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const localZipPath = join(rootDir, "release/test/sample-design-v1.zip");
const localZipSha256 = createHash("sha256").update(await readFile(localZipPath)).digest("hex");

const setupLocalRoot = async (t) => {
  const root = await mkdtemp(join(tmpdir(), "creative-lab-storage-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(join(root, "test"), { recursive: true });
  await copyFile(localZipPath, join(root, "test/sample-design-v1.zip"));
  return root;
};

const rejectsWithCode = async (promise, code) => {
  await assert.rejects(promise, (error) => error.code === code);
};

test("local adapter retrieves the real generated ZIP with matching SHA-256", async (t) => {
  const root = await setupLocalRoot(t);
  const adapter = createLocalStorageAdapter({ rootDir: root, env: {} });

  const metadata = await adapter.getMetadata("test/sample-design-v1.zip");
  assert.equal(metadata.name, "sample-design-v1.zip");
  assert.equal(metadata.size, (await readFile(localZipPath)).length);
  assert.equal(metadata.checksumAlgorithm, "sha256");
  assert.equal(metadata.checksum, localZipSha256);

  const { stream, fileName, contentType } = await adapter.getZipStream("test/sample-design-v1.zip");
  assert.equal(fileName, "sample-design-v1.zip");
  assert.equal(contentType, "application/zip");
  assert.equal(await computeSha256Hex(stream), localZipSha256);
});

test("private map entry resolves through the local adapter end to end", async (t) => {
  const root = await setupLocalRoot(t);
  const map = JSON.parse(await readFile(join(rootDir, "api/_lib/private-product-map.json"), "utf8"));
  const entry = getProductFile(map, "__test__", "1.0.0");
  assert.ok(entry);
  const adapter = createLocalStorageAdapter({ rootDir: root, env: {} });
  const { stream } = await adapter.getZipStream(entry.zipPath);
  assert.equal(await computeSha256Hex(stream), localZipSha256);
  assert.equal(getProductFile(map, "__test__", "9.9.9"), null);
});

test("missing files report NOT_FOUND", async (t) => {
  const root = await setupLocalRoot(t);
  const adapter = createLocalStorageAdapter({ rootDir: root, env: {} });
  await rejectsWithCode(adapter.getMetadata("test/missing-v1.zip"), "NOT_FOUND");
  await rejectsWithCode(adapter.getZipStream("test/missing-v1.zip"), "NOT_FOUND");
});

test("traversal and invalid paths are rejected before touching the filesystem", async (t) => {
  const root = await setupLocalRoot(t);
  const adapter = createLocalStorageAdapter({ rootDir: root, env: {} });
  for (const bad of ["../outside-v1.zip", "test/../../outside-v1.zip", "/etc/passwd", "test/%2e%2e/x.zip", "unknown/x-v1.zip", "test/x.txt"]) {
    await rejectsWithCode(adapter.getMetadata(bad), "VALIDATION");
  }
});

test("symlink escapes outside the storage root are rejected", async (t) => {
  const root = await setupLocalRoot(t);
  const outsidePath = join(dirname(root), `creative-lab-outside-${Date.now()}.zip`);
  await writeFile(outsidePath, "outside-secret-bytes");
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await rm(outsidePath, { force: true });
  });

  let linked = false;
  try {
    await symlink(outsidePath, join(root, "test/escape-v1.zip"));
    linked = true;
  } catch {
    linked = false;
  }

  if (linked) {
    const adapter = createLocalStorageAdapter({ rootDir: root, env: {} });
    await rejectsWithCode(adapter.getMetadata("test/escape-v1.zip"), "VALIDATION");
    return;
  }

  // Windows without symlink privilege: a directory junction named as an
  // allowed category folder exercises the same realpath escape check.
  const junctionRoot = await mkdtemp(join(tmpdir(), "creative-lab-junction-root-"));
  const outsideDir = await mkdtemp(join(tmpdir(), "creative-lab-junction-outside-"));
  t.after(async () => {
    const { rm } = await import("node:fs/promises");
    await rm(junctionRoot, { recursive: true, force: true });
    await rm(outsideDir, { recursive: true, force: true });
  });
  await writeFile(join(outsideDir, "sample-design-v1.zip"), "outside-secret-bytes");
  try {
    await symlink(outsideDir, join(junctionRoot, "test"), "junction");
  } catch {
    t.skip("Symlinks/junctions are not permitted on this platform/user.");
    return;
  }
  const junctionAdapter = createLocalStorageAdapter({ rootDir: junctionRoot, env: {} });
  await rejectsWithCode(junctionAdapter.getMetadata("test/sample-design-v1.zip"), "VALIDATION");
});

test("oversized files are rejected by metadata and stream", async (t) => {
  const root = await setupLocalRoot(t);
  const adapter = createLocalStorageAdapter({ rootDir: root, env: {}, maxBytes: 16 });
  await rejectsWithCode(adapter.getMetadata("test/sample-design-v1.zip"), "SIZE_LIMIT");
  await rejectsWithCode(adapter.getZipStream("test/sample-design-v1.zip"), "SIZE_LIMIT");
});

test("production mode rejects local storage (fail closed)", async (t) => {
  const root = await setupLocalRoot(t);
  assert.throws(
    () => createLocalStorageAdapter({ rootDir: root, env: { NODE_ENV: "production" } }),
    (error) => error.code === "CONFIG"
  );
  assert.throws(
    () => createStorageAdapter({ NODE_ENV: "production", LAB_STORAGE_MODE: "local" }),
    (error) => error.code === "CONFIG"
  );
  const githubAdapter = createStorageAdapter({
    NODE_ENV: "production",
    LAB_STORAGE_MODE: "github",
    GITHUB_TOKEN: "dummy-token",
    GITHUB_OWNER: "Chandankumar2004",
    GITHUB_REPO: "creative-lab-source-code",
    GITHUB_REF: "main",
  });
  assert.equal(githubAdapter.name, "github");
});

test("github mode never falls back to local storage", () => {
  assert.throws(
    () => createStorageAdapter({ NODE_ENV: "development", LAB_STORAGE_MODE: "github" }),
    (error) => error.code === "CONFIG" && /GITHUB_TOKEN/.test(error.message)
  );
});

test("explicit local mode selects the local adapter in development", () => {
  assert.equal(createStorageAdapter({ NODE_ENV: "development", LAB_STORAGE_MODE: "local" }).name, "local");
  assert.throws(() => createStorageAdapter({ LAB_STORAGE_MODE: "bogus" }), (error) => error.code === "CONFIG");
});
