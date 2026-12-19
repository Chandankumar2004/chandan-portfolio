import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_ZIP_BYTES,
  buildContentsUrl,
  computeSha256Hex,
  fetchFileMetadata,
  fetchZipStream,
  getGithubConfig,
  getProductFile,
  isValidZipPath,
  validatePrivateMap,
} from "../api/_lib/githubStorage.js";

const SENTINEL = "sentinel-token-value";
const config = { token: SENTINEL, owner: "Chandankumar2004", repo: "creative-lab-source-code", ref: "main" };
const ZIP_PATH = "test/sample-design-v1.zip";

const recorder = (handler) => {
  const calls = [];
  const fetchImpl = (url, options = {}) => {
    calls.push({ url: String(url), headers: options.headers || {}, redirect: options.redirect });
    return handler(calls.length, url, options);
  };
  return { calls, fetchImpl };
};

const rejectsWithCode = async (promise, code) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    assert.equal(String(error.message).includes(SENTINEL), false, "error must never contain the token");
    return true;
  });
};

test("config requires all variables and validates formats without leaking values", () => {
  assert.throws(() => getGithubConfig({}), /Missing server configuration: GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_REF/);
  const parsed = getGithubConfig({ GITHUB_TOKEN: SENTINEL, GITHUB_OWNER: "Chandankumar2004", GITHUB_REPO: "creative-lab-source-code", GITHUB_REF: "main" });
  assert.equal(parsed.owner, "Chandankumar2004");
  assert.throws(() => getGithubConfig({ GITHUB_TOKEN: SENTINEL, GITHUB_OWNER: "../evil", GITHUB_REPO: "r", GITHUB_REF: "main" }), (error) => error.code === "CONFIG" && !error.message.includes(SENTINEL));
});

test("zip path validation rejects traversal, absolute, encoded and non-zip paths", () => {
  assert.equal(isValidZipPath(ZIP_PATH), true);
  assert.equal(isValidZipPath("love-letters/animated-love-letter-v1.zip"), true);
  for (const bad of ["../secret.zip", "/test/x.zip", "test/../../x.zip", "test/%2e%2e/x.zip", "test\\x.zip", "https://evil.example/x.zip", "test/x.txt", "x.zip", "unknown/x-v1.zip", "test//x.zip"]) {
    assert.equal(isValidZipPath(bad), false, bad);
  }
});

test("private map validation enforces ID@version keys and safe versioned paths", () => {
  const valid = { "__test__@1.0.0": { productId: "__test__", version: "1.0.0", zipPath: ZIP_PATH, fileName: "sample-design-v1.zip" } };
  assert.equal(validatePrivateMap(valid).valid, true);
  assert.equal(getProductFile(valid, "__test__", "1.0.0").zipPath, ZIP_PATH);
  assert.equal(getProductFile(valid, "__test__", "2.0.0"), null);
  assert.equal(validatePrivateMap({ badkey: valid["__test__@1.0.0"] }).valid, false);
  assert.equal(validatePrivateMap({ "__test__@1.0.0": { ...valid["__test__@1.0.0"], zipPath: "../x-v1.zip" } }).valid, false);
  assert.equal(validatePrivateMap({ "__test__@1.0.0": { ...valid["__test__@1.0.0"], fileName: "other-v1.zip" } }).valid, false);
  assert.equal(validatePrivateMap({ "__test__@1.0.0": { ...valid["__test__@1.0.0"], version: "9.9.9" } }).valid, false);
});

test("contents URL contains no token", () => {
  const url = buildContentsUrl(config, ZIP_PATH);
  assert.match(url, /^https:\/\/api\.github\.com\/repos\/Chandankumar2004\/creative-lab-source-code\/contents\/test\/sample-design-v1\.zip\?ref=main$/);
  assert.equal(url.includes(SENTINEL), false);
});

test("metadata returns validated file info", async () => {
  const { fetchImpl } = recorder(() =>
    Promise.resolve(new Response(JSON.stringify({ type: "file", name: "sample-design-v1.zip", size: 1539, sha: "abc123" }), { status: 200, headers: { "content-type": "application/json" } }))
  );
  const meta = await fetchFileMetadata({ config, zipPath: ZIP_PATH, fetchImpl });
  assert.deepEqual(meta, { name: "sample-design-v1.zip", size: 1539, sha: "abc123", path: ZIP_PATH });
});

test("metadata rejects non-files and oversize files", async () => {
  const dirFetch = recorder(() => Promise.resolve(new Response(JSON.stringify({ type: "dir", name: "sample-design-v1.zip", size: 1 }), { status: 200 }))).fetchImpl;
  await rejectsWithCode(fetchFileMetadata({ config, zipPath: ZIP_PATH, fetchImpl: dirFetch }), "VALIDATION");
  const bigFetch = recorder(() =>
    Promise.resolve(new Response(JSON.stringify({ type: "file", name: "sample-design-v1.zip", size: MAX_ZIP_BYTES + 1, sha: "x" }), { status: 200 }))
  ).fetchImpl;
  await rejectsWithCode(fetchFileMetadata({ config, zipPath: ZIP_PATH, fetchImpl: bigFetch }), "SIZE_LIMIT");
});

test("direct raw download streams bytes with auth only on the API request", async () => {
  const { calls, fetchImpl } = recorder(() =>
    Promise.resolve(new Response("PK-sample-bytes", { status: 200, headers: { "content-type": "application/zip", "content-length": "16" } }))
  );
  const result = await fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl });
  const text = await new Response(result.stream).text();
  assert.equal(text, "PK-sample-bytes");
  assert.equal(result.fileName, "sample-design-v1.zip");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.Authorization, `Bearer ${SENTINEL}`);
});

test("redirected download never forwards the token to the redirect host", async () => {
  const { calls, fetchImpl } = recorder((callNumber) => {
    if (callNumber === 1) {
      return Promise.resolve(new Response(null, { status: 302, headers: { location: "https://objects.githubusercontent.com/signed/sample.zip" } }));
    }
    return Promise.resolve(new Response("PK-sample-bytes", { status: 200, headers: { "content-type": "application/zip" } }));
  });
  const result = await fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl });
  assert.equal(await new Response(result.stream).text(), "PK-sample-bytes");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.Authorization, `Bearer ${SENTINEL}`);
  assert.equal(calls[1].headers.Authorization, undefined);
});

test("redirects to untrusted hosts are rejected", async () => {
  const { calls, fetchImpl } = recorder(() =>
    Promise.resolve(new Response(null, { status: 302, headers: { location: "https://evil.example/x.zip" } }))
  );
  await rejectsWithCode(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl }), "UNSAFE_REDIRECT");
  assert.equal(calls.length, 1);
});

test("auth, not-found and rate-limit statuses map to safe errors", async () => {
  const notFound = recorder(() => Promise.resolve(new Response("{}", { status: 404 }))).fetchImpl;
  await rejectsWithCode(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: notFound }), "NOT_FOUND");

  const unauth = recorder(() => Promise.resolve(new Response("{}", { status: 401 }))).fetchImpl;
  await rejectsWithCode(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: unauth }), "AUTH");

  const reset = Math.floor(Date.now() / 1000) + 120;
  const limited = recorder(() =>
    Promise.resolve(new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } }))
  ).fetchImpl;
  await assert.rejects(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: limited }), (error) => {
    assert.equal(error.code, "RATE_LIMITED");
    assert.ok(error.retryAfterSeconds >= 0 && error.retryAfterSeconds <= 120);
    return true;
  });
});

test("timeouts abort with a safe TIMEOUT error", async () => {
  const hanging = recorder((callNumber, url, options) =>
    new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        const error = new Error("The operation was aborted.");
        error.name = "AbortError";
        reject(error);
      });
    })
  ).fetchImpl;
  await rejectsWithCode(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: hanging, timeoutMs: 20 }), "TIMEOUT");
});

test("oversize content-length and oversize streams are rejected", async () => {
  const headerFetch = recorder(() =>
    Promise.resolve(new Response("PK", { status: 200, headers: { "content-length": "999999" } }))
  ).fetchImpl;
  await rejectsWithCode(fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: headerFetch, maxBytes: 1024 }), "SIZE_LIMIT");

  const streamFetch = recorder(() => Promise.resolve(new Response("0123456789", { status: 200 }))).fetchImpl;
  const result = await fetchZipStream({ config, zipPath: ZIP_PATH, fetchImpl: streamFetch, maxBytes: 4 });
  await rejectsWithCode(new Response(result.stream).arrayBuffer(), "SIZE_LIMIT");
});

test("sha256 helper hashes a stream", async () => {
  const hash = await computeSha256Hex(new Response("abc").body);
  assert.equal(hash, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
