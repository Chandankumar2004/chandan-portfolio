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

// Open modal via direct DOM click
const clickCustomize = async () => {
  for (let i = 0; i < 10; i += 1) {
    try {
      const clicked = await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll("button")).find((b) => /customize/i.test(b.textContent || "") && !b.disabled);
        if (btn) { btn.click(); return true; }
        return false;
      });
      if (clicked) return;
    } catch { await page.waitForTimeout(300); }
  }
  throw new Error("could not click customize");
};
await clickCustomize();
await page.waitForTimeout(800);
const modalOpen = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => false);
console.log("modalOpen:", modalOpen);

// Fill form
await page.locator("#recipientName").fill("Test Recipient");
await page.locator("#senderName").fill("Test Sender");
await page.locator("#message").fill("Flow test message.");
console.log("form filled");

// Click Apply via direct DOM
const clickApply = async () => {
  for (let i = 0; i < 10; i += 1) {
    try {
      const clicked = await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll("button")).find((b) => /apply & preview/i.test(b.textContent || "") && !b.disabled && b.closest('[role="dialog"]'));
        if (btn) { btn.click(); return true; }
        return false;
      });
      if (clicked) return;
    } catch { await page.waitForTimeout(300); }
  }
  throw new Error("could not click apply");
};
await clickApply();
await page.waitForTimeout(2000);

const modalStillOpen = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => true);
console.log("modalStillOpen after apply:", modalStillOpen, "(should be false if apply ran)");

const r = await frame.evaluate(() => ({ last: window.__lastCustomize, incoming: window.__incoming.slice() })).catch(() => ({}));
console.log("AFTER REACT APPLY:", JSON.stringify(r));

// Also verify form values were read: check the inputs still have values
const recip = await page.locator("#recipientName").inputValue().catch(() => "n/a");
console.log("recipient input after apply:", recip);

fs.writeFileSync(`${OUT}/react-apply.json`, JSON.stringify({ modalOpen, modalStillOpen, result: r }, null, 2));
await browser.close();