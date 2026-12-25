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

// Definitive iframe facts: opacity test + origin
const facts = await frame.evaluate(() => {
  let origin = "?";
  try { origin = window.location.origin; } catch (e) { origin = "ERR"; }
  let canAccessParent = "no";
  try { void window.parent.document; canAccessParent = "yes"; } catch (e) { canAccessParent = "no:" + e.name; }
  return { locationOrigin: origin, canAccessParentDocument: canAccessParent, parentIsWindow: window.parent === window };
}).catch((e) => ({ error: String(e) }));
console.log("IFRAME FACTS:", JSON.stringify(facts));

// Install logger that records EVERY message with a unique id per send
await frame.evaluate(() => {
  window.__dlg = [];
  window.__seq = 0;
  window.addEventListener("message", (e) => {
    window.__dlg.push({ seq: ++window.__seq, type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent });
  }, true);
});

const parentOrigin = await page.evaluate(() => window.location.origin);
console.log("PARENT ORIGIN:", parentOrigin);

// Send one message per target origin with a UNIQUE type, wait, log
async function sendAndWait(targetOrigin, type, label) {
  await page.evaluate(({ targetOrigin, type }) => {
    const f = document.querySelector("iframe");
    if (!f || !f.contentWindow) return;
    f.contentWindow.postMessage({ type, sessionId: "er-diag-unique-01", payload: { label: "x" } }, targetOrigin);
  }, { targetOrigin, type });
  await page.waitForTimeout(600);
  const dlg = await frame.evaluate(() => window.__dlg.slice()).catch(() => []);
  const got = dlg.some((m) => m.type === type);
  console.log(`${got ? "RECEIVED" : "DROPPED"}  targetOrigin=${JSON.stringify(targetOrigin)}  type=${type}`);
  return got;
}

await sendAndWait("*", "DIAG_STAR", "star");
await sendAndWait(parentOrigin, "DIAG_REAL", "real-origin");
await sendAndWait("null", "DIAG_NULL", "null");

// Now test the REAL app path: use the actual postPreviewMessage equivalent from livePreview.js logic
console.log("\n--- Testing real postPreviewMessage logic (targetOrigin = window.location.origin) ---");
await frame.evaluate(() => { window.__dlg = []; });
await page.evaluate(({ parentOrigin }) => {
  const f = document.querySelector("iframe");
  // Mimic livePreview.postPreviewMessage exactly
  const targetOrigin = window.location.origin; // parent's origin
  f.contentWindow.postMessage({ type: "ETERNAL_ROSE_CUSTOMIZE", sessionId: "er-real-test-0001", payload: { recipientName: "Test Recipient", senderName: "Test Sender", message: "hi", colorPreset: "crimson", format: "landscape" } }, targetOrigin);
}, { parentOrigin });
await page.waitForTimeout(800);
const afterReal = await frame.evaluate(() => ({ dlg: window.__dlg.slice(), lastCustomize: window.__lastCustomize || null })).catch(() => ({}));
console.log("After real-origin ETERNAL_ROSE_CUSTOMIZE:", JSON.stringify(afterReal));

// iframe -> parent direction
console.log("\n--- Testing iframe->parent direction ---");
const parentRecv = await page.evaluate(() => new Promise((res) => {
  const seen = [];
  const h = (e) => seen.push({ type: e.data?.type, origin: e.origin });
  window.addEventListener("message", h);
  const f = document.querySelector("iframe");
  // ask iframe to send to parent with real origin and with star
  f.contentWindow.postMessage({ type: "PARENT_PROBE_REAL", payload: {} }, parentOrigin);
  setTimeout(() => {
    f.contentWindow.postMessage({ type: "PARENT_PROBE_STAR", payload: {} }, "*");
    setTimeout(() => { window.removeEventListener("message", h); res(seen); }, 800);
  }, 300);
})).catch(() => []);
console.log("PARENT RECEIVED probes:", JSON.stringify(parentRecv));

fs.writeFileSync(`${OUT}/diagnostic2.json`, JSON.stringify({ facts, parentOrigin, afterReal, parentRecv, pageErrors }, null, 2));
await browser.close();