import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const rules = config.headers;

const rule = (source) => rules.find((entry) => entry.source === source);
const value = (source, key = "Cache-Control") => rule(source)?.headers.find((header) => header.key === key)?.value;

test("hashed application assets are immutable", () => {
  assert.equal(value("/assets/(.*)"), "public, max-age=31536000, immutable");
  assert.equal(value("/lab-previews/(.*)/assets/(.*)"), "public, max-age=31536000, immutable");
});

test("mutable public media uses conservative revalidation", () => {
  for (const source of ["/lab-thumbs/(.*)", "/lab-gallery/(.*)", "/planet-optimized/(.*)", "/planet/(.*)"]) {
    assert.equal(value(source), "public, max-age=86400, must-revalidate");
    assert.ok(!value(source).includes("immutable"));
  }
});

test("HTML entry points revalidate after deployments", () => {
  assert.equal(value("/(index|gift).html"), "public, max-age=0, must-revalidate");
  assert.equal(value("/"), "public, max-age=0, must-revalidate");
  assert.equal(value("/lab/(.*)"), "public, max-age=0, must-revalidate");
  assert.equal(value("/gift.html"), "public, max-age=0, must-revalidate");
  assert.equal(value("/lab-previews/(.*)"), "public, max-age=0, must-revalidate");
});

test("all API responses are private and never stored", () => {
  assert.equal(value("/api/(.*)"), "private, no-store, max-age=0, must-revalidate");
  assert.equal(value("/api/(.*)", "Pragma"), "no-cache");
});

test("payment and download routes are covered by the private API rule", () => {
  const apiRule = rule("/api/(.*)");
  assert.ok(apiRule, "missing /api/* cache rule");
  for (const route of ["/api/lab/checkout", "/api/lab/verify", "/api/lab/recover", "/api/lab/download-token", "/api/lab/download", "/api/lab/share/verify"]) {
    assert.match(route, /^\/api\//);
  }
});

test("specific cache rules precede broader overlapping rules", () => {
  const position = (source) => rules.findIndex((entry) => entry.source === source);
  assert.ok(position("/assets/(.*)") < position("/(.*)"));
  assert.ok(position("/lab-previews/(.*)/assets/(.*)") < position("/lab-previews/(.*)"));
  assert.ok(position("/api/(.*)") < position("/(.*)"));
  assert.ok(position("/lab/(.*)") < position("/(.*)"));
});
