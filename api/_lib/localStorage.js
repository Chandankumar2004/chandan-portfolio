import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { MAX_ZIP_BYTES, StorageError, assertSafeZipPath } from "./githubStorage.js";

export const isProductionEnv = (env = process.env) =>
  env.NODE_ENV === "production" || env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production";

const defaultRootDir = () => {
  const configured = process.env.LAB_LOCAL_STORAGE_ROOT;
  const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  if (!configured) return resolve(repoRoot, "release");
  return isAbsolute(configured) ? configured : resolve(repoRoot, configured);
};

const isInside = (root, candidate) => {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
};

export const createLocalStorageAdapter = ({ rootDir, env = process.env, maxBytes = MAX_ZIP_BYTES } = {}) => {
  if (isProductionEnv(env)) {
    throw new StorageError("Local storage is disabled in production.", "CONFIG");
  }

  const root = resolve(rootDir || defaultRootDir());

  const resolveSafeFile = async (zipPath) => {
    assertSafeZipPath(zipPath);
    const candidate = resolve(root, zipPath);
    if (!isInside(root, candidate)) {
      throw new StorageError("Invalid ZIP path.", "VALIDATION");
    }

    let fileStat;
    try {
      fileStat = await stat(candidate);
    } catch {
      throw new StorageError("Source file not found.", "NOT_FOUND");
    }
    if (!fileStat.isFile()) {
      throw new StorageError("Source path is not a file.", "VALIDATION");
    }
    if (fileStat.size > maxBytes) {
      throw new StorageError("Source ZIP exceeds the maximum allowed size.", "SIZE_LIMIT");
    }

    const [realRoot, realCandidate] = await Promise.all([realpath(root), realpath(candidate)]);
    if (!isInside(realRoot, realCandidate)) {
      throw new StorageError("Invalid ZIP path.", "VALIDATION");
    }
    return { candidate: realCandidate, size: fileStat.size, fileName: zipPath.split("/")[1] };
  };

  const createLimitedStream = (nodeStream) => {
    let received = 0;
    return Readable.toWeb(nodeStream).pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          received += chunk.length;
          if (received > maxBytes) {
            controller.error(new StorageError("Source ZIP exceeds the maximum allowed size.", "SIZE_LIMIT"));
            return;
          }
          controller.enqueue(chunk);
        },
      })
    );
  };

  return {
    name: "local",

    async getMetadata(zipPath) {
      const { candidate, size, fileName } = await resolveSafeFile(zipPath);
      const hash = createHash("sha256");
      try {
        for await (const chunk of createReadStream(candidate)) {
          hash.update(chunk);
        }
      } catch (error) {
        throw new StorageError("Failed to read source file.", "UPSTREAM");
      }
      return {
        name: fileName,
        size,
        checksumAlgorithm: "sha256",
        checksum: hash.digest("hex"),
        path: zipPath,
      };
    },

    async getZipStream(zipPath) {
      const { candidate, size, fileName } = await resolveSafeFile(zipPath);
      return {
        stream: createLimitedStream(createReadStream(candidate)),
        fileName,
        contentType: "application/zip",
        contentLength: size,
      };
    },
  };
};
