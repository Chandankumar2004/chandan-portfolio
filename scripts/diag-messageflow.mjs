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

let frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
console.log("frame found:", Boolean(frame));

// Get iframe facts + install comprehensive instrumentation
const facts = await frame.evaluate(() => {
  window.__dlg = [];
  window.addEventListener("message", (e) => {
    window.__dlg.push({ dir: "to-iframe", type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId, payloadKeys: e.data?.payload ? Object.keys(e.data.payload) : null });
  }, true);
  let origin = "?", opaque = false;
  try { origin = window.location.origin; opaque = window.location.origin === "null" || window.location.href.startsWith("about:srcdoc"); } catch (e) { origin = "ERR"; }
  return {
    locationOrigin: origin,
    opaqueOriginDetected: origin === "null" || window.location.protocol === "about:",
    hasER: typeof window.__ER__ !== "undefined",
    parentIsWindow: window.parent === window,
  };
}).catch((e) => ({ error: String(e) }));
console.log("IFRAME FACTS:", JSON.stringify(facts));

// Patch __ER__.customize to record
await frame.evaluate(() => {
  if (window.__ER__ && typeof window.__ER__.customize === "function") {
    const orig = window.__ER__.customize.bind(window.__ER__);
    window.__ER__.customize = (d) => { window.__lastCustomize = d; return orig(d); };
  }
});

// Parent sends test messages to iframe with different target origins
const parentOrigin = await page.evaluate(() => window.location.origin);
console.log("PARENT ORIGIN:", parentOrigin);

const sendTest = (targetOrigin) => page.evaluate(({ targetOrigin, sessionId }) => {
  const f = document.querySelector("iframe");
  if (!f || !f.contentWindow) return "no-iframe";
  try {
    f.contentWindow.postMessage({ type: "DIAG_TEST", sessionId, payload: { marker: "x" } }, targetOrigin);
    return "sent";
  } catch (e) { return "throw:" + e.message; }
}, { targetOrigin, sessionId: "er-diag-test-0001" });

// 1) wildcard
await sendTest("*");
await page.waitForTimeout(800);
// 2) real origin
await sendTest(parentOrigin);
await page.waitForTimeout(800);
// 3) null
await sendTest("null");
await page.waitForTimeout(800);

const dlg = await frame.evaluate(() => ({ dlg: window.__dlg, lastCustomize: window.__lastCustomize || null })).catch((e) => ({ error: String(e) }));
console.log("IFRAME RECEIVED:", JSON.stringify(dlg, null, 2));

// Now test the REAL apply flow: open modal, change recipient, apply, check if iframe gets it
const customizeBtn = page.getByRole("button", { name: /^customize$/i }).first();
await customizeBtn.click().catch(() => {});
await page.waitForTimeout(600);
await page.locator("#recipientName").fill("Test Recipient");
await page.locator("#senderName").fill("Test Sender");
await page.locator("#message").fill("Applied message for testing.");
await page.getByRole("button", { name: /apply & preview/i }).click().catch(() => {});
await page.waitForTimeout(4000);

const afterApply = await frame.evaluate(() => ({ dlg: window.__dlg, lastCustomize: window.__lastCustomize || null })).catch((e) => ({ error: String(e) }));
console.log("AFTER REAL APPLY:", JSON.stringify(afterApply, null, 2));

// Parent-side: any messages from iframe?
const parentMsgs = await page.evaluate(() => {
  return new Promise((res) => {
    const seen = [];
    const t = setTimeout(() => res(seen), 1500);
    window.addEventListener("message", (e) => { seen.push({ type: e.data?.type, origin: e.origin }); }, { once: false });
    setTimeout(() => { clearTimeout(t); res(seen); }, 1500);
  });
}).catch(() => []);
console.log("PARENT RECEIVED (last 1.5s):", JSON.stringify(parentMsgs));

fs.writeFileSync(`${OUT}/diagnostic.json`, JSON.stringify({ facts, parentOrigin, iframeReceived: dlg, afterApply, parentMsgs, pageErrors }, null, 2));
await browser.close();