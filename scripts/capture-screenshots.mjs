import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/customization-08d";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

await page.goto("http://localhost:4178/lab/eternal-rose", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(3000);

// Before: default state
await page.screenshot({ path: `${OUT}/before-default.png`, timeout: 15000 }).catch((e) => console.log("before screenshot skip:", e.message));

// Open modal
const click = async (matchText) => {
  for (let i = 0; i < 40; i += 1) {
    try {
      const ok = await page.evaluate((text) => {
        const btns = Array.from(document.querySelectorAll("button"));
        const b = btns.find((x) => !x.disabled && (x.textContent || "").trim().toLowerCase().includes(text.toLowerCase()));
        if (b) { b.click(); return true; }
        return false;
      }, matchText);
      if (ok) return;
    } catch { await page.waitForTimeout(250); }
  }
};

await click("Customize");
await page.waitForTimeout(700);

// Modal open
await page.screenshot({ path: `${OUT}/modal-open.png`, timeout: 15000 }).catch((e) => console.log("modal-open screenshot skip:", e.message));

// Fill form
await page.locator("#recipientName").fill("Test Recipient");
await page.locator("#senderName").fill("Test Sender");
await page.locator("#message").fill("Forever yours,\nTest Sender");
await page.waitForTimeout(300);

// Click Portrait (already default crimson)
await click("portrait");
await page.waitForTimeout(300);

// Modal with selections
await page.screenshot({ path: `${OUT}/modal-selected.png`, timeout: 15000 }).catch((e) => console.log("modal-selected screenshot skip:", e.message));

// Apply
await page.evaluate((text) => {
  const btns = Array.from(document.querySelectorAll("button"));
  const b = btns.find((x) => !x.disabled && (x.textContent || "").trim().toLowerCase().includes("apply & preview") && x.closest('[role="dialog"]'));
  if (b) { b.click(); return true; }
  return false;
}, "Apply & Preview");
await page.waitForTimeout(2000);

// After apply
await page.screenshot({ path: `${OUT}/after-apply.png`, timeout: 15000 }).catch((e) => console.log("after-apply screenshot skip:", e.message));

await browser.close();
console.log("Screenshots captured");
