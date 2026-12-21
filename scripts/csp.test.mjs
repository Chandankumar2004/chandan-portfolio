import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const vercelJson = JSON.parse(read("vercel.json"));
const cspHeader = vercelJson.headers.find((h) => h.source === "/(.*)");
const cspValue = cspHeader.headers.find((h) => h.key === "Content-Security-Policy").value;

test("vercel.json CSP does not contain the typo googlesyndicate.com", () => {
  assert.doesNotMatch(cspValue, /googlesyndicate\.com/);
});

test("vercel.json CSP contains the correct AdSense domain googlesyndication.com", () => {
  assert.match(cspValue, /https:\/\/pagead2\.googlesyndication\.com/);
});

test("vercel.json CSP script-src contains wasm-unsafe-eval", () => {
  const scriptSrc = cspValue.match(/script-src[^;]*/)[0];
  assert.match(scriptSrc, /'wasm-unsafe-eval'/);
});

test("vercel.json CSP allows the exact Google AdSense traffic-quality script origin", () => {
  const scriptSrc = cspValue.match(/script-src[^;]*/)[0];
  const scriptSrcElem = cspValue.match(/script-src-elem[^;]*/)[0];
  assert.match(scriptSrc, /https:\/\/ep2\.adtrafficquality\.google(?:\s|$)/);
  assert.match(scriptSrcElem, /https:\/\/ep2\.adtrafficquality\.google(?:\s|$)/);
});

test("vercel.json CSP allows only the reported Google AdSense frame origins", () => {
  const frameSrc = cspValue.match(/frame-src[^;]*/)[0];
  assert.match(frameSrc, /https:\/\/ep2\.adtrafficquality\.google(?:\s|$)/);
  assert.match(frameSrc, /https:\/\/www\.google\.com(?:\s|$)/);
  assert.doesNotMatch(frameSrc, /https?:\/\/\*/);
});

test("vercel.json CSP does not contain general unsafe-eval", () => {
  assert.doesNotMatch(cspValue, /'unsafe-eval'/);
});

test("vercel.json CSP connect-src contains www.gstatic.com for Draco decoder", () => {
  const connectSrc = cspValue.match(/connect-src[^;]*/)[0];
  assert.match(connectSrc, /https:\/\/www\.gstatic\.com/);
});

test("vercel.json CSP connect-src contains data: for embedded GLTF buffers", () => {
  const connectSrc = cspValue.match(/connect-src[^;]*/)[0];
  assert.ok(connectSrc.includes("data:"));
});

test("vercel.json CSP connect-src contains blob: for embedded GLTF texture loading", () => {
  const connectSrc = cspValue.match(/connect-src[^;]*/)[0];
  assert.ok(connectSrc.includes("blob:"));
});

test("vercel.json CSP does not contain wildcard permissions (*)", () => {
  assert.doesNotMatch(cspValue, /\*[^a-z]/);
});

test("vercel.json CSP script-src does not contain wildcard domain", () => {
  const scriptSrc = cspValue.match(/script-src[^;]*/)[0];
  assert.doesNotMatch(scriptSrc, /https?:\/\/\*/);
});

test("vercel.json CSP connect-src does not contain wildcard domain", () => {
  const connectSrc = cspValue.match(/connect-src[^;]*/)[0];
  assert.doesNotMatch(connectSrc, /https?:\/\/\*/);
});

test("EarthErrorBoundary component exists for failure isolation", () => {
  const contact = read("src/components/Contact.jsx");
  assert.match(contact, /EarthErrorBoundary/);
  assert.equal(read("src/components/canvas/EarthErrorBoundary.jsx").includes("getDerivedStateFromError"), true);
  assert.equal(read("src/components/canvas/EarthErrorBoundary.jsx").includes("componentDidCatch"), true);
});

test("EarthCanvas is wrapped in EarthErrorBoundary in Contact.jsx", () => {
  const contact = read("src/components/Contact.jsx");
  assert.match(contact, /<EarthErrorBoundary>[\s\S]*<EarthCanvas \/>[\s\S]*<\/EarthErrorBoundary>/);
});

test("Payment security directives preserved in CSP", () => {
  assert.match(cspValue, /https:\/\/sdk\.cashfree\.com/);
  assert.match(cspValue, /https:\/\/checkout\.cashfree\.com/);
  assert.match(cspValue, /object-src 'none'/);
  assert.match(cspValue, /base-uri 'self'/);
});

test("SPA rewrite excludes assets/ directory", () => {
  const rewrite = vercelJson.rewrites[0];
  assert.match(rewrite.source, /assets/);
});
