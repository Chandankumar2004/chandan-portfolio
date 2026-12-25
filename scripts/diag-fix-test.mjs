import { chromium } from "playwright";
import fs from "node:fs";
const OUT = "test-evidence/customization-08d";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
await page.goto("http://localhost:4178/lab/eternal-rose", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(5000);

const frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
const parentOrigin = await page.evaluate(() => window.location.origin);
console.log("PARENT ORIGIN:", parentOrigin);

// Instrument iframe: record all incoming + patch __ER__.customize
await frame.evaluate(() => {
  window.__dlg = [];
  window.__lastCustomize = null;
  window.__customizeApplied = false;
  window.addEventListener("message", (e) => {
    window.__dlg.push({ seq: (window.__seq = (window.__seq || 0) + 1), type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId });
  }, true);
  const orig = window.__ER__?.customize;
  if (typeof orig === "function") {
    window.__ER__.customize = (d) => { window.__lastCustomize = d; window.__customizeApplied = true; return orig(d); };
  }
  window.__seq = 0;
});

// Test 1: parent->iframe CUSTOMIZE with wildcard targetOrigin + sessionId (mimic fixed postPreviewMessage)
await page.evaluate(({ parentOrigin }) => {
  const f = document.querySelector("iframe");
  f.contentWindow.postMessage({
    type: "ETERNAL_ROSE_CUSTOMIZE",
    sessionId: "er-test-session-12345",
    payload: { recipientName: "Test Recipient", senderName: "Test Sender", message: "Hi there", colorPreset: "crimson", format: "landscape" }
  }, "*"); // wildcard (target iframe opaque origin)
}, { parentOrigin });
await page.waitForTimeout(800);
const t1 = await frame.evaluate(() => ({ dlg: window.__dlg.slice(), lastCustomize: window.__lastCustomize, applied: window.__customizeApplied })).catch(() => ({}));
console.log("T1 wildcard parent->iframe CUSTOMIZE:", JSON.stringify(t1));

// Test 2: parent->iframe CUSTOMIZE with real origin targetOrigin (current broken Phase 08C)
await frame.evaluate(() => { window.__dlg = []; window.__lastCustomize = null; window.__customizeApplied = false; });
await page.evaluate(({ parentOrigin }) => {
  const f = document.querySelector("iframe");
  f.contentWindow.postMessage({
    type: "ETERNAL_ROSE_CUSTOMIZE",
    sessionId: "er-test-session-12345",
    payload: { recipientName: "Should Not Arrive", senderName: "X", message: "x", colorPreset: "crimson", format: "landscape" }
  }, parentOrigin); // specific origin (broken against opaque target)
}, { parentOrigin });
await page.waitForTimeout(800);
const t2 = await frame.evaluate(() => ({ dlg: window.__dlg.slice(), lastCustomize: window.__lastCustomize, applied: window.__customizeApplied })).catch(() => ({}));
console.log("T2 real-origin parent->iframe CUSTOMIZE:", JSON.stringify(t2));

// Test 3: iframe->parent progress with real origin targetOrigin (executed INSIDE iframe)
await frame.evaluate(({ parentOrigin }) => {
  window.parent.postMessage({ type: "ETERNAL_ROSE_PROGRESS", sessionId: "er-s", payload: { time: 5, duration: 28, playing: true, muted: false } }, parentOrigin);
}, { parentOrigin });
await page.waitForTimeout(800);
const t3 = await page.evaluate(() => {
  return new Promise((res) => {
    const seen = [];
    const h = (e) => seen.push({ type: e.data?.type, origin: e.origin });
    window.addEventListener("message", h);
    setTimeout(() => { window.removeEventListener("message", h); res(seen); }, 600);
  });
}).catch(() => []);
console.log("T3 iframe->parent PROGRESS (real origin):", JSON.stringify(t3));

// Test 4: iframe->parent READY with real origin (executed INSIDE iframe)
await frame.evaluate(({ parentOrigin }) => {
  window.parent.postMessage({ type: "ETERNAL_ROSE_READY", sessionId: "er-s", payload: { duration: 28 } }, parentOrigin);
}, { parentOrigin });
await page.waitForTimeout(600);
const t4 = await page.evaluate(() => {
  return new Promise((res) => {
    const seen = [];
    const h = (e) => seen.push({ type: e.data?.type, origin: e.origin });
    window.addEventListener("message", h);
    setTimeout(() => { window.removeEventListener("message", h); res(seen); }, 600);
  });
}).catch(() => []);
console.log("T4 iframe->parent READY (real origin):", JSON.stringify(t4));

fs.writeFileSync(`${OUT}/targets-fix-test.json`, JSON.stringify({ parentOrigin, t1, t2, t3, t4, pageErrors }, null, 2));
await browser.close();
process.exit((t1.applied && t1.lastCustomize?.recipientName === "Test Recipient") ? 0 : 1);