import { createHash } from "node:crypto";

export const MAX_ZIP_BYTES = 25 * 1024 * 1024;
export const GITHUB_API_VERSION = "2022-11-28";

export const ALLOWED_ZIP_CATEGORIES = [
  "test",
  "love-letters",
  "animations",
  "3d-creations",
  "ui-designs",
  "greeting-cards",
  "mini-games",
  "website-templates",
  "experiments",
];

const REDIRECT_HOSTS = new Set(["api.github.com", "objects.githubusercontent.com", "raw.githubusercontent.com"]);
const OWNER_PATTERN = /^[a-zA-Z0-9-]+$/;
const REPO_PATTERN = /^[a-zA-Z0-9._-]+$/;
const REF_PATTERN = /^[a-zA-Z0-9._/-]+$/;
const VERSIONED_ZIP_PATTERN = /^[a-z0-9][a-z0-9-]*-v\d+(?:\.\d+){0,2}\.zip$/;

export class StorageError extends Error {
  constructor(message, code = "UPSTREAM", status, retryAfterSeconds) {
    super(message);
    this.name = "StorageError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const getGithubConfig = (env = process.env) => {
  const required = ["GITHUB_TOKEN", "GITHUB_OWNER", "GITHUB_REPO", "GITHUB_REF"];
  const values = Object.fromEntries(required.map((name) => [name, String(env?.[name] || "").trim()]));
  const missing = required.filter((name) => !values[name]);
  if (missing.length > 0) {
    throw new StorageError(`Missing server configuration: ${missing.join(", ")}.`, "CONFIG");
  }
  if (!OWNER_PATTERN.test(values.GITHUB_OWNER)) {
    throw new StorageError("Invalid server configuration: GITHUB_OWNER.", "CONFIG");
  }
  if (!REPO_PATTERN.test(values.GITHUB_REPO) || values.GITHUB_REPO.includes("..")) {
    throw new StorageError("Invalid server configuration: GITHUB_REPO.", "CONFIG");
  }
  if (!REF_PATTERN.test(values.GITHUB_REF) || values.GITHUB_REF.includes("..")) {
    throw new StorageError("Invalid server configuration: GITHUB_REF.", "CONFIG");
  }
  return {
    token: values.GITHUB_TOKEN,
    owner: values.GITHUB_OWNER,
    repo: values.GITHUB_REPO,
    ref: values.GITHUB_REF,
  };
};

export const isValidZipPath = (zipPath) => {
  if (typeof zipPath !== "string") return false;
  if (zipPath.includes("\\") || zipPath.includes("%") || zipPath.includes("..")) return false;
  const segments = zipPath.split("/");
  if (segments.length !== 2) return false;
  const [category, fileName] = segments;
  if (!ALLOWED_ZIP_CATEGORIES.includes(category)) return false;
  return /^[a-z0-9][a-z0-9-]*(-v\d+(?:\.\d+){0,2})?\.zip$/.test(fileName);
};

export const assertSafeZipPath = (zipPath) => {
  if (!isValidZipPath(zipPath)) {
    throw new StorageError("Invalid ZIP path.", "VALIDATION");
  }
  return zipPath;
};

export const validatePrivateMap = (map) => {
  const errors = [];
  if (!map || typeof map !== "object" || Array.isArray(map)) {
    return { valid: false, errors: ["Private product map must be an object."] };
  }
  const seenZipPaths = new Set();
  Object.entries(map).forEach(([key, entry]) => {
    const match = /^([a-z0-9][a-z0-9-]*|__test__)@(\d+\.\d+\.\d+)$/.exec(key);
    if (!match) {
      errors.push(`Map key "${key}" must be "<productId>@<x.y.z>".`);
      return;
    }
    const [, productId, version] = match;
    if (!entry || typeof entry !== "object") {
      errors.push(`Map entry "${key}" must be an object.`);
      return;
    }
    if (entry.productId !== productId) errors.push(`Map entry "${key}" productId does not match its key.`);
    if (entry.version !== version) errors.push(`Map entry "${key}" version does not match its key.`);
    if (!isValidZipPath(entry.zipPath)) {
      errors.push(`Map entry "${key}" zipPath is not a safe allowed ZIP path.`);
    } else {
      if (seenZipPaths.has(entry.zipPath)) errors.push(`Map entry "${key}" duplicates zipPath "${entry.zipPath}".`);
      seenZipPaths.add(entry.zipPath);
      const baseName = entry.zipPath.split("/")[1];
      if (entry.fileName !== baseName) errors.push(`Map entry "${key}" fileName must equal the ZIP basename.`);
      const major = version.split(".")[0];
      if (!new RegExp(`-v${major}(?:\\.\\d+){0,2}\\.zip$`).test(baseName) || !VERSIONED_ZIP_PATTERN.test(baseName)) {
        errors.push(`Map entry "${key}" fileName must be versioned for v${major} (e.g. name-v${major}.zip).`);
      }
    }
  });
  return { valid: errors.length === 0, errors };
};

export const getProductFile = (map, productId, version) => {
  if (!map || typeof productId !== "string" || typeof version !== "string") return null;
  return map[`${productId}@${version}`] || null;
};

export const buildContentsUrl = (config, zipPath) => {
  assertSafeZipPath(zipPath);
  const encodedPath = zipPath.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${encodedPath}?ref=${encodeURIComponent(config.ref)}`;
};

const authHeaders = (config, accept) => ({
  Accept: accept,
  Authorization: `Bearer ${config.token}`,
  "X-GitHub-Api-Version": GITHUB_API_VERSION,
  "User-Agent": "creative-lab-storage",
});

const fetchWithTimeout = async (fetchImpl, url, options, timeoutMs) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new StorageError("GitHub request timed out.", "TIMEOUT");
    }
    throw new StorageError("GitHub request failed.", "UPSTREAM");
  } finally {
    clearTimeout(timer);
  }
};

const throwForStatus = (response) => {
  const status = response.status;
  if (status === 401) {
    throw new StorageError("GitHub authentication failed.", "AUTH", status);
  }
  if (status === 403) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      const retryAfterSeconds = Number.isFinite(reset) ? Math.max(0, reset - Math.floor(Date.now() / 1000)) : undefined;
      throw new StorageError("GitHub rate limit exceeded.", "RATE_LIMITED", status, retryAfterSeconds);
    }
    throw new StorageError("GitHub access forbidden. Check token permissions.", "AUTH", status);
  }
  if (status === 404) {
    throw new StorageError("Source file not found.", "NOT_FOUND", status);
  }
  if (status === 422) {
    throw new StorageError("Invalid GitHub storage request.", "VALIDATION", status);
  }
  throw new StorageError("GitHub upstream error.", "UPSTREAM", status);
};

export const fetchFileMetadata = async ({ config, zipPath, fetchImpl = fetch, timeoutMs = 15000, maxBytes = MAX_ZIP_BYTES }) => {
  assertSafeZipPath(zipPath);
  const response = await fetchWithTimeout(
    fetchImpl,
    buildContentsUrl(config, zipPath),
    { headers: authHeaders(config, "application/vnd.github+json"), redirect: "manual" },
    timeoutMs
  );
  if (response.status < 200 || response.status >= 300) throwForStatus(response);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new StorageError("Invalid GitHub metadata response.", "UPSTREAM");
  }
  if (!data || data.type !== "file") {
    throw new StorageError("GitHub path is not a file.", "VALIDATION");
  }
  const fileName = zipPath.split("/")[1];
  if (data.name !== fileName) {
    throw new StorageError("GitHub metadata name does not match the requested file.", "UPSTREAM");
  }
  if (!Number.isInteger(data.size) || data.size <= 0) {
    throw new StorageError("GitHub metadata has an invalid size.", "UPSTREAM");
  }
  if (data.size > maxBytes) {
    throw new StorageError("Source ZIP exceeds the maximum allowed size.", "SIZE_LIMIT");
  }
  return { name: data.name, size: data.size, sha: data.sha, path: zipPath };
};

const assertSafeRedirect = (location) => {
  let url;
  try {
    url = new URL(location);
  } catch {
    throw new StorageError("Unsafe GitHub redirect.", "UNSAFE_REDIRECT");
  }
  if (url.protocol !== "https:" || !REDIRECT_HOSTS.has(url.hostname)) {
    throw new StorageError("Unsafe GitHub redirect.", "UNSAFE_REDIRECT");
  }
  return url.toString();
};

export const fetchZipStream = async ({ config, zipPath, fetchImpl = fetch, timeoutMs = 15000, maxBytes = MAX_ZIP_BYTES }) => {
  assertSafeZipPath(zipPath);
  let url = buildContentsUrl(config, zipPath);
  let headers = authHeaders(config, "application/vnd.github.raw+json");
  let response = null;

  for (let hop = 0; hop <= 3; hop += 1) {
    response = await fetchWithTimeout(fetchImpl, url, { headers, redirect: "manual" }, timeoutMs);
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    if (hop === 3) throw new StorageError("Too many GitHub redirects.", "UPSTREAM");
    url = assertSafeRedirect(response.headers.get("location"));
    headers = {
      Accept: "application/vnd.github.raw+json",
      "User-Agent": "creative-lab-storage",
    };
  }

  if (!response || response.status !== 200) {
    if (response) throwForStatus(response);
    throw new StorageError("GitHub upstream error.", "UPSTREAM");
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/html") || contentType.includes("application/json")) {
    throw new StorageError("Invalid ZIP response from GitHub.", "UPSTREAM");
  }

  const contentLengthRaw = response.headers.get("content-length");
  const contentLength = contentLengthRaw === null ? null : Number(contentLengthRaw);
  if (contentLength !== null && Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new StorageError("Source ZIP exceeds the maximum allowed size.", "SIZE_LIMIT");
  }
  if (!response.body) {
    throw new StorageError("Empty ZIP response from GitHub.", "UPSTREAM");
  }

  let received = 0;
  const limitedBody = response.body.pipeThrough(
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

  return {
    stream: limitedBody,
    fileName: zipPath.split("/")[1],
    contentType: contentType || "application/zip",
    contentLength: Number.isFinite(contentLength) ? contentLength : null,
  };
};

export const computeSha256Hex = async (stream) => {
  const hash = createHash("sha256");
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    hash.update(value);
  }
  return hash.digest("hex");
};
