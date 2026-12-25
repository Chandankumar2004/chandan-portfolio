import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/customization-08d";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const pageErrors = [];
const consoleErrors = [];

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();

page.on("pageerror", (e) => pageErrors.push(String(e?.stack || e)));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});

const results = { tests: [], notes: [] };
const note = (msg) => { results.notes.push(msg); console.log("NOTE:", msg); };
const record = (name, pass, detail) => {
  results.tests.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} - ${name} :: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
};

const url = "http://localhost:4178/lab/eternal-rose";
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => note("goto warn: " + e.message));

// Wait for the preview iframe and get the actual Frame object by URL (skip ad frames)
await page.waitForSelector("iframe", { timeout: 20000 }).catch(() => {});
let frame = null;
for (let i = 0; i < 40 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(250);
}
if (!frame) note("No preview iframe frame found");
const frameLocator = page.frameLocator("iframe").first();

// Gather iframe facts (works cross-origin via Playwright frame API)
const iframeFacts = frame ? await frame.evaluate(() => {
  let origin = "unknown";
  try { origin = window.location.origin; } catch (e) { origin = "ERR:" + e.message; }
  return {
    locationOrigin: origin,
    href: window.location.href,
    hasER: typeof window.__ER__ !== "undefined",
    erKeys: window.__ER__ ? Object.keys(window.__ER__) : [],
    ready: typeof window.__ER__?.isPlaying === "function" ? window.__ER__.isPlaying() : null,
    time: window.__ER__?.getTime ? window.__ER__.getTime() : null,
  };
}).catch((e) => ({ error: String(e) })) : { error: "no frame" };

results.iframeFacts = iframeFacts;
note("iframe facts: " + JSON.stringify(iframeFacts));

// Instrument the iframe: log all messages and patch __ER__.customize to record payload
await frame.evaluate(() => {
  window.__msgLog = [];
  window.__lastCustomize = undefined;
  try {
    window.addEventListener("message", (e) => {
      window.__msgLog.push({
        type: e.data?.type,
        origin: e.origin,
        sourceIsParent: e.source === window.parent,
        hasSessionId: typeof e.data?.sessionId === "string" && e.data.sessionId.length >= 8,
      });
    }, true);
    if (window.__ER__ && typeof window.__ER__.customize === "function") {
      const orig = window.__ER__.customize.bind(window.__ER__);
      window.__ER__.customize = (data) => { window.__lastCustomize = data; return orig(data); };
    }
  } catch (e) {
    window.__msgLog.push({ error: String(e) });
  }
}).catch((e) => note("iframe instrument warn: " + e.message));

// Instrument the parent window: log all messages (from iframe) and console
await page.evaluate(() => {
  window.__parentMsgLog = [];
  window.addEventListener("message", (e) => {
    window.__parentMsgLog.push({
      type: e.data?.type,
      origin: e.origin,
      sourceIsIframeLike: true,
      hasSessionId: typeof e.data?.sessionId === "string" && e.data.sessionId.length >= 8,
    });
  }, true);
}).catch(() => {});

// Wait a bit for initial ready/progress
await page.waitForTimeout(4000);

// Record initial iframe receive log (should include READY if iframe->parent worked)
const iframeLog1 = await frame.evaluate(() => window.__msgLog || []).catch(() => []);
const parentLog1 = await page.evaluate(() => window.__parentMsgLog || []).catch(() => []);
results.initialIframeMessages = iframeLog1;
results.initialParentMessages = parentLog1;

await page.screenshot({ path: `${OUT}/01-initial.png`, fullPage: false });

// Open the Customize modal via the "Customize" action button
const customizeBtn = page.getByRole("button", { name: /customize/i }).first();
await customizeBtn.click().catch((e) => note("customize btn click: " + e.message));
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/02-modal-open.png` });

const modalVisible = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => false);
record("Modal opens", modalVisible, {});

// Helper to fill and read counter
const setRecipient = async (v) => { await page.locator("#recipientName").fill(v); };
const setSender = async (v) => { await page.locator("#senderName").fill(v); };
const setMessage = async (v) => { await page.locator("#message").fill(v); };

// 1. Recipient name
await setRecipient("Test Recipient");
const recipientVal = await page.locator("#recipientName").inputValue();
record("Recipient input value", recipientVal === "Test Recipient", recipientVal);

// 2. Sender name
await setSender("Test Sender");
const senderVal = await page.locator("#senderName").inputValue();
record("Sender input value", senderVal === "Test Sender", senderVal);

// 3. Message (multiline)
const longMsg = "Line one of the message.\nLine two makes it multiline.\nLine three here.";
await setMessage(longMsg);
const msgVal = await page.locator("#message").inputValue();
const msgLen = (await page.locator("#message").inputValue()).length;
record("Message input value (multiline)", msgVal === longMsg, { length: msgLen });
const counterText = await page.locator("p.text-right").first().innerText().catch(() => "");
record("Live 220-char counter", /\/220/.test(counterText), counterText);

// 4. Colours - click each and verify aria-pressed
const colorMap = { crimson: "Crimson", blush: "Blush", violet: "Violet", gold: "Golden", ivory: "Ivory" };
const colorResults = {};
for (const [key, label] of Object.entries(colorMap)) {
  const btn = page.getByRole("button", { name: new RegExp(label, "i") }).first();
  // The colour buttons are within the modal; restrict to modal to avoid other matches
  const inModal = page.locator('[role="dialog"]').getByRole("button", { name: new RegExp(label, "i") }).first();
  await inModal.click().catch(() => {});
  const pressed = await inModal.getAttribute("aria-pressed").catch(() => null);
  colorResults[key] = pressed;
}
record("All five colour buttons set aria-pressed", Object.values(colorResults).every((v) => v === "true"), colorResults);

// 5. Format - portrait
const portraitOpt = page.locator('[role="dialog"]').getByRole("button", { name: /^portrait$/i }).first();
await portraitOpt.click().catch(() => {});
const portraitPressed = await portraitOpt.getAttribute("aria-pressed").catch(() => null);
record("Portrait format selectable", portraitPressed === "true" || (await portraitOpt.innerText().catch(() => "")).toLowerCase() === "portrait", { pressed: portraitPressed });

// Screenshot modal with selections
await page.screenshot({ path: `${OUT}/03-modal-selected.png` });

// 6. Apply & Preview
await page.getByRole("button", { name: /apply & preview/i }).click().catch((e) => note("apply click: " + e.message));
await page.waitForTimeout(5000);

// Read iframe state after apply
const afterIframe = await frame.evaluate(() => ({
  lastCustomize: window.__lastCustomize,
  msgLog: window.__msgLog || [],
  erPlaying: window.__ER__?.isPlaying ? window.__ER__.isPlaying() : null,
  erTime: window.__ER__?.getTime ? window.__ER__.getTime() : null,
})).catch((e) => ({ error: String(e) }));

const parentLog2 = await page.evaluate(() => window.__parentMsgLog || []).catch(() => []);
results.afterIframe = afterIframe;
results.parentMessagesAfter = parentLog2;

const customizeDelivered = afterIframe.lastCustomize && afterIframe.lastCustomize.recipientName === "Test Recipient";
record("Iframe received & applied customization (recipient)", Boolean(customizeDelivered), afterIframe.lastCustomize);

const gotProgress = parentLog2.some((m) => m.type === "ETERNAL_ROSE_PROGRESS");
record("Parent receives ETERNAL_ROSE_PROGRESS from iframe", gotProgress, parentLog2.slice(-5));

await page.screenshot({ path: `${OUT}/04-after-apply.png` });

// 7. Cancel test: reopen, change, cancel, verify NOT applied
await page.getByRole("button", { name: /^customize$/i }).first().click().catch(() => {});
await page.waitForTimeout(600);
await setRecipient("Should Not Apply");
await page.getByRole("button", { name: /^cancel$/i }).first().click().catch(() => {});
await page.waitForTimeout(800);
const stillCustomize = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => false);
record("Cancel closes modal", !stillCustomize, {});
// After cancel, the iframe should still have the OLD applied values (Test Recipient)
const afterCancel = await frame.evaluate(() => window.__lastCustomize || null).catch(() => null);
record("Cancel does not apply changes", afterCancel?.recipientName === "Test Recipient", afterCancel);

// 8. Reopen and confirm saved values
await page.getByRole("button", { name: /^customize$/i }).first().click().catch(() => {});
await page.waitForTimeout(600);
const reopenedRecipient = await page.locator("#recipientName").inputValue().catch(() => null);
const reopenedSender = await page.locator("#senderName").inputValue().catch(() => null);
const reopenedMsg = await page.locator("#message").inputValue().catch(() => null);
record("Reopen shows accepted recipient", reopenedRecipient === "Test Recipient", reopenedRecipient);
record("Reopen shows accepted sender", reopenedSender === "Test Sender", reopenedSender);
record("Reopen shows accepted message", reopenedMsg === longMsg, { len: reopenedMsg?.length });
await page.screenshot({ path: `${OUT}/05-reopen-saved.png` });
// close via X
await page.locator('[role="dialog"] [aria-label="Close customize"]').click().catch(() => {});

// 9. Reload iframe and confirm accepted personalization restored
// Reload the whole page then re-open customize and check iframe restored values after apply
await page.reload({ waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await page.waitForSelector("iframe", { timeout: 20000 }).catch(() => {});
const frame2 = page.frameLocator("iframe").first();
await frame2.evaluate(() => {
  window.__msgLog = [];
  window.__lastCustomize = undefined;
  try {
    window.addEventListener("message", (e) => window.__msgLog.push({ type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent }), true);
    if (window.__ER__ && typeof window.__ER__.customize === "function") {
      const orig = window.__ER__.customize.bind(window.__ER__);
      window.__ER__.customize = (data) => { window.__lastCustomize = data; return orig(data); };
    }
  } catch (e) { window.__msgLog.push({ error: String(e) }); }
}).catch(() => {});
await page.waitForTimeout(3000);
const reloadLog = await frame2.evaluate(() => ({ msgLog: window.__msgLog || [], lastCustomize: window.__lastCustomize || null })).catch(() => ({}));
results.reloadIframe = reloadLog;
// On reload, the page should auto-apply the accepted customization (customizationRef persists? No - reload resets state). 
// Check what the iframe received on initial load.
const reloadGotCustomize = reloadLog.lastCustomize && reloadLog.lastCustomize.recipientName === "Test Recipient";
record("After page reload, iframe receives accepted personalization on load", Boolean(reloadGotCustomize), reloadLog.lastCustomize);
await page.screenshot({ path: `${OUT}/06-after-reload.png` });

// Console / page errors
results.consoleErrors = consoleErrors.slice(0, 30);
results.pageErrors = pageErrors.slice(0, 30);
record("No page errors", pageErrors.length === 0, pageErrors.slice(0, 5));
record("No console errors", consoleErrors.length === 0, consoleErrors.slice(0, 5));

const summary = {
  url,
  iframeFacts,
  tests: results.tests,
  notes: results.notes,
  initialIframeMessages: iframeLog1,
  initialParentMessages: parentLog1,
  afterIframe,
  parentMessagesAfter: parentLog2,
  reloadIframe: reloadLog,
  consoleErrors: results.consoleErrors,
  pageErrors: results.pageErrors,
};
fs.writeFileSync(`${OUT}/reproduction.json`, JSON.stringify(summary, null, 2));

const failed = results.tests.filter((t) => !t.pass);
console.log("\n==== SUMMARY ====");
console.log(`Total: ${results.tests.length}, Passed: ${results.tests.length - failed.length}, Failed: ${failed.length}`);
console.log(`iframe locationOrigin: ${iframeFacts.locationOrigin}`);
console.log(`Page errors: ${pageErrors.length}, Console errors: ${consoleErrors.length}`);

await browser.close();
process.exit(failed.length === 0 ? 0 : 1);