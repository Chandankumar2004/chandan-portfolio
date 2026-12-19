import { fetchFileMetadata, fetchZipStream, getGithubConfig } from "./githubStorage.js";
import { createLocalStorageAdapter, isProductionEnv } from "./localStorage.js";
import { StorageError } from "./githubStorage.js";

export { isProductionEnv };

const createGithubStorageAdapter = (env) => {
  const config = getGithubConfig(env);
  return {
    name: "github",

    async getMetadata(zipPath) {
      const metadata = await fetchFileMetadata({ config, zipPath });
      return {
        name: metadata.name,
        size: metadata.size,
        checksumAlgorithm: "git-blob",
        checksum: metadata.sha,
        path: metadata.path,
      };
    },

    async getZipStream(zipPath) {
      return fetchZipStream({ config, zipPath });
    },
  };
};

export const createStorageAdapter = (env = process.env) => {
  const mode = String(env.LAB_STORAGE_MODE || "").trim().toLowerCase();
  const production = isProductionEnv(env);

  if (mode === "local") {
    if (production) {
      throw new StorageError("Local storage is disabled in production.", "CONFIG");
    }
    return createLocalStorageAdapter({ env });
  }

  if (mode === "github") {
    return createGithubStorageAdapter(env);
  }

  if (mode !== "") {
    throw new StorageError("Invalid LAB_STORAGE_MODE. Expected 'local' or 'github'.", "CONFIG");
  }

  return production ? createGithubStorageAdapter(env) : createLocalStorageAdapter({ env });
};
