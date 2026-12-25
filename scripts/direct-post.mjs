import { chromium } from "playwright";
import fs from "node:fs";
const OUT = "test-evidence/customization-08d";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("http://localhost:4178/lab/eternal-rose", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(3000);

let frame = null;
for (let i = 0; i < 40 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(250);
}
console.log("frame:", Boolean(frame));

// Instrument iframe
await frame.evaluate(() => {
  window.__lastCustomize = null;
  window.__incoming = [];
  const orig = window.__ER__?.customize;
  if (typeof orig === "function") {
    window.__ER__.customize = (d) => { window.__lastCustomize = d; return orig(d); };
  }
  window.addEventListener("message", (e) => {
    window.__incoming.push({ type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId });
  }, true);
});

// Directly postMessage CUSTOMIZE from parent to iframe with wildcard
await page.evaluate(() => {
  const f = document.querySelector("iframe[src*='eternal-rose']");
  if (!f || !f.contentWindow) { console.log("NO contentWindow"); return; }
  f.contentWindow.postMessage({
    type: "ETERNAL_ROSE_CUSTOMIZE",
    sessionId: "er-direct-12345678",
    payload: { recipientName: "DIRECT", senderName: "DIRECT", message: "direct test", colorPreset: "crimson", format: "landscape" }
  }, "*");
  console.log("parent: posted wildcard CUSTOMIZE");
});
await page.waitForTimeout(1500);

const r1 = await frame.evaluate(() => ({ last: window.__lastCustomize, incoming: window.__incoming.slice() })).catch(() => ({}));
console.log("AFTER DIRECT WILDCARD:", JSON.stringify(r1));

// Now test specific origin (should be dropped)
await frame.evaluate(() => { window.__lastCustomize = null; window.__incoming = []; });
await page.evaluate(({ origin }) => {
  const f = document.querySelector("iframe[src*='eternal-rose']");
  f.contentWindow.postMessage({
    type: "ETERNAL_ROSE_CUSTOMIZE",
    sessionId: "er-direct-12345678",
    payload: { recipientName: "SPECIFIC", senderName: "SPECIFIC", message: "specific test", colorPreset: "blush", format: "portrait" }
  }, origin); // specific origin
}, { origin: "http://localhost:4178" });
await page.waitForTimeout(1500);
const r2 = await frame.evaluate(() => ({ last: window.__lastCustomize, incoming: window.__incoming.slice() })).catch(() => ({}));
console.log("AFTER DIRECT SPECIFIC ORIGIN:", JSON.stringify(r2));

fs.writeFileSync(`${OUT}/direct-post.json`, JSON.stringify({ r1, r2 }, null, 2));
await browser.close();