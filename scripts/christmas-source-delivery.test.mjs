import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { createDownloadService } from "../api/_lib/downloadService.js";
import { createLocalStorageAdapter } from "../api/_lib/localStorage.js";
import { validatePrivateMap } from "../api/_lib/githubStorage.js";
import { verifyDownloadToken } from "../api/_lib/downloadTokens.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const archivePath = "3d-creations/christmas-magic-3d-v1.0.0.zip";
const map = {
  "eternal-rose@2.0.1": { productId: "eternal-rose", version: "2.0.1", zipPath: "3d-creations/eternal-rose-v2.0.1.zip", fileName: "eternal-rose-v2.0.1.zip" },
  "christmas-magic-3d@1.0.0": {
    productId: "christmas-magic-3d",
    version: "1.0.0",
    zipPath: archivePath,
    fileName: "christmas-magic-3d-v1.0.0.zip",
    size: 425705,
    checksumAlgorithm: "sha256",
    checksum: "84e765bb2276fee19aeeb274617b80d4ed8a06fc7520f2f86b39ab51d51e96b4",
  },
};
const secret = "phase06c4-local-download-secret-0123456789";
const website = getWebsiteConfig("creative-lab");
const archive = await readFile("release/3d-creations/christmas-magic-3d-v1.0.0.zip");
const storage = createLocalStorageAdapter({ rootDir: "release", env: {} });

const verified = (overrides = {}) => ({
  verified: true,
  downloadEligible: true,
  orderId: "CL-CHRISTMAS-LOCAL-1",
  productId: "christmas-magic-3d",
  version: "1.0.0",
  amountPaise: 2900,
  currency: "INR",
  purchaseOption: "download_source",
  ...overrides,
});

const makeService = (result = verified(), adapter = storage, privateMap = map) => createDownloadService({
  website,
  secret,
  privateMap,
  storageAdapter: adapter,
  verificationService: { verify: async () => result },
  resolveFreeProduct: () => { throw new Error("free downloads are not allowed"); },
});

const readStream = async (stream) => {
  const reader = stream.getReader();
  const chunks = [];
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    chunks.push(Buffer.from(next.value));
  }
  return Buffer.concat(chunks);
};

test("verified Christmas source order issues and streams the local archive", async () => {
  const service = makeService();
  const issued = await service.issuePaidToken({ orderId: "CL-CHRISTMAS-LOCAL-1", accessToken: "fixture", purchaseProof: "proof" });
  assert.equal(issued.fileName, "christmas-magic-3d-v1.0.0.zip");
  assert.equal(issued.size, archive.length);
  const streamed = await service.streamZip({ token: issued.token });
  const bytes = await readStream(streamed.stream);
  assert.equal(bytes.length, archive.length);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), createHash("sha256").update(archive).digest("hex"));
});

test("cross-option, cross-product and invalid proofs are rejected", async () => {
  await assert.rejects(() => makeService(verified({ purchaseOption: "download_video" })).issuePaidToken({ orderId: "x" }), /not verified/i);
  await assert.rejects(() => makeService(verified({ productId: "eternal-rose", version: "2.0.1", downloadEligible: false })).issuePaidToken({ orderId: "x" }), /not verified/i);
  await assert.rejects(() => makeService(verified({ verified: false })).issuePaidToken({ orderId: "x" }), /not verified/i);
});

test("expired and tampered tokens are rejected", async () => {
  const service = makeService();
  const issued = await service.issuePaidToken({ orderId: "x" });
  assert.throws(() => verifyDownloadToken({ secret, token: `${issued.token}tampered`, websiteId: website.id }), /invalid|signature|token/i);
  const expired = makeService(verified(), storage);
  const issuedExpired = await expired.issuePaidToken({ orderId: "x" });
  const expiredService = createDownloadService({ website, secret, privateMap: map, storageAdapter: storage, verificationService: { verify: async () => verified() }, resolveFreeProduct: () => { throw new Error("free"); }, now: () => new Date(Date.now() + 60 * 60 * 1000) });
  await assert.rejects(() => expiredService.streamZip({ token: issuedExpired.token }), /expired|token/i);
});

test("missing archive and checksum mismatch fail closed", async () => {
  const missing = makeService(verified(), storage, { "christmas-magic-3d@1.0.0": { ...map["christmas-magic-3d@1.0.0"], zipPath: "3d-creations/missing.zip" } });
  await assert.rejects(() => missing.issuePaidToken({ orderId: "x" }), /unavailable|source/i);
  const badStorage = { ...storage, getMetadata: async () => ({ name: "christmas-magic-3d-v1.0.0.zip", size: archive.length, checksumAlgorithm: "sha256", checksum: "00".repeat(32), path: archivePath }) };
  const service = makeService(verified(), badStorage);
  await assert.rejects(() => service.issuePaidToken({ orderId: "x" }), /unavailable|verification|checksum/i);
});

test("approved size/checksum metadata and safe paths are enforced", async () => {
  const wrongSize = makeService(verified(), storage, {
    ...map,
    "christmas-magic-3d@1.0.0": { ...map["christmas-magic-3d@1.0.0"], size: archive.length + 1 },
  });
  await assert.rejects(() => wrongSize.issuePaidToken({ orderId: "x" }), /unavailable|size|mapping/i);

  const wrongChecksum = makeService(verified(), storage, {
    ...map,
    "christmas-magic-3d@1.0.0": { ...map["christmas-magic-3d@1.0.0"], checksum: "00".repeat(32) },
  });
  await assert.rejects(() => wrongChecksum.issuePaidToken({ orderId: "x" }), /unavailable|checksum|mapping/i);

  const unsafe = { ...map, "christmas-magic-3d@1.0.0": { ...map["christmas-magic-3d@1.0.0"], zipPath: "3d-creations/../secret.zip" } };
  assert.equal(validatePrivateMap(unsafe).valid, false);
});
