import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { computeSha256Hex, getProductFile } from "../api/_lib/githubStorage.js";
import { createStorageAdapter } from "../api/_lib/storage.js";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(rootDir, ".env.local");

if (!existsSync(envPath)) {
  console.log("NOT TESTED: .env.local not found. Create it from .env.example, then re-run.");
  process.exitCode = 2;
} else {
  const fileEnv = {};
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
      if (match) fileEnv[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    });
  const env = { ...process.env, ...fileEnv };

  try {
    const adapter = createStorageAdapter(env);
    console.log(`Storage adapter: ${adapter.name}`);
    const map = JSON.parse(readFileSync(join(rootDir, "api/_lib/private-product-map.json"), "utf8"));
    const entry = getProductFile(map, "__test__", "1.0.0");
    if (!entry) throw new Error("Test entry missing from private product map.");

    const metadata = await adapter.getMetadata(entry.zipPath);
    console.log(`Metadata OK: ${metadata.path} size=${metadata.size} checksum=${metadata.checksumAlgorithm}:${metadata.checksum}`);

    const { stream } = await adapter.getZipStream(entry.zipPath);
    const retrievedSha = await computeSha256Hex(stream);
    console.log(`SHA256_RETRIEVED: ${retrievedSha}`);

    const localZip = join(rootDir, "release/test/sample-design-v1.zip");
    if (adapter.name === "local" && existsSync(localZip)) {
      const localSha = createHash("sha256").update(readFileSync(localZip)).digest("hex");
      console.log(`SHA256_LOCAL: ${localSha}`);
      console.log(retrievedSha === localSha ? "RESULT: MATCH" : "RESULT: MISMATCH");
      if (retrievedSha !== localSha) process.exitCode = 1;
    }
  } catch (error) {
    console.log(`FAILED (${error.code || "ERROR"}): ${error.message}`);
    process.exitCode = 1;
  }
}
