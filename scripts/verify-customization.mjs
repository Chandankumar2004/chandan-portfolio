import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/customization-08d";
fs.mkdirSync(OUT, { recursive: true });

const results = { tests: [], notes: [], screenshots: [] };
const note = (msg) => { results.notes.push(msg); console.log("NOTE:", msg); };
const record = (name, pass, detail) => {
  results.tests.push({ name, pass: Boolean(pass), detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} - ${name} :: ${results.tests[results.tests.length-1].detail}`);
};
const snap = async (path) => {
  try { await page.screenshot({ path, timeout: 5000 }); results.screenshots.push(path.split("/").pop()); } catch (e) { note("screenshot skip " + path + ": " + e.message.slice(0, 80)); }
};
const click = async (matchText, label) => {
  const needle = matchText.toLowerCase();
  for (let i = 0; i < 40; i += 1) {
    try {
      const ok = await page.evaluate((needle) => {
        const btns = Array.from(document.querySelectorAll("button"));
        const b = btns.find((x) => {
          const tc = (x.textContent || "").trim().toLowerCase();
          return !x.disabled && tc.includes(needle);
        });
        if (!b) return false;
        b.click();
        return true;
      }, needle);
      if (ok) return;
    } catch { /* retry */ }
    await page.waitForTimeout(250);
  }
  throw new Error("could not click: " + label);
};

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));

await page.goto("http://localhost:5173/lab/eternal-rose", { waitUntil: "networkidle", timeout: 60000 }).catch((e) => note("goto warn: " + e.message));
await page.waitForTimeout(3000);

let frame = null;
for (let i = 0; i < 50 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(250);
}
record("Preview iframe present", Boolean(frame), frame ? frame.url().slice(0, 100) : null);

await frame.evaluate(() => {
  window.__lastCustomize = null;
  window.__customizeCalls = [];
  window.__incoming = [];
  const orig = window.__ER__?.customize;
  if (typeof orig === "function") {
    window.__ER__.customize = (d) => { window.__customizeCalls.push(d); window.__lastCustomize = d; return orig(d); };
  }
  window.addEventListener("message", (e) => {
    window.__incoming.push({ type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId });
  }, true);
});

const def = await frame.evaluate(() => ({ duration: window.__ER__?.duration })).catch(() => ({}));
record("Preview iframe loaded (__ER__ present, 28s)", def.duration === 28, def);

// snap(`${OUT}/before-default.png`);

await click("Customize", "Customize");
await page.waitForTimeout(700);
const modalOpen = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => false);
record("Modal opens", modalOpen, {});
// snap(`${OUT}/modal-open.png`);

const fill = async (id, value) => { await page.locator("#" + id).fill(value); await page.waitForTimeout(300); };
const val = async (id) => page.locator("#" + id).inputValue().catch(() => null);

// 1. Recipient
await fill("recipientName", "Test Recipient");
record("Recipient input accepts 'Test Recipient'", await val("recipientName") === "Test Recipient", await val("recipientName"));

// 2. Sender
await fill("senderName", "Test Sender");
record("Sender input accepts 'Test Sender'", await val("senderName") === "Test Sender", await val("senderName"));

// 3. Message multiline
const newMsg = "Forever yours,\nTest Sender";
await fill("message", newMsg);
record("Message input accepts multiline", await val("message") === newMsg, { len: (await val("message") || "").length });

// 4. Counter
const counter = await page.locator("p").filter({ hasText: /\/220/ }).first().innerText().catch(() => "");
record("Live 220-char counter", /\/220/.test(counter), counter);

// 5-9. All five colours (colour buttons expose aria-pressed)
const colorMap = { crimson: "Crimson", blush: "Blush", violet: "Violet", gold: "Golden", ivory: "Ivory" };
const colourResults = {};
for (const [key, label] of Object.entries(colorMap)) {
  await click(label, "colour " + label);
  await page.waitForTimeout(200);
  const pressed = await page.evaluate((lbl) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").trim() === lbl && x.closest('[role="dialog"]'));
    return b ? b.getAttribute("aria-pressed") : null;
  }, label);
  colourResults[key] = pressed;
}
record("All five colour buttons selectable (aria-pressed)", Object.values(colourResults).every((v) => v === "true"), colourResults);

// Leave crimson selected
await click("Crimson", "crimson");
await page.waitForTimeout(200);

// 10-11. Format portrait (OptionCard uses border class, not aria-pressed)
await click("Portrait", "portrait");
await page.waitForTimeout(200);
const portraitDebug = await page.evaluate(() => {
  const dlg = document.querySelector('[role="dialog"]');
  const btns = dlg ? Array.from(dlg.querySelectorAll("button")) : [];
  return btns.map((b) => ({ text: (b.textContent || "").trim(), className: b.className || "" }));
});
const portraitBtn = portraitDebug.find((b) => b.text.toLowerCase().includes("portrait"));
const portraitSelected = portraitBtn ? portraitBtn.className.includes("border-[#915EFF]") : false;
record("Portrait format button found in dialog", Boolean(portraitBtn), portraitDebug ? portraitDebug.map(b => b.text) : []);
record("Portrait format shows selected state", portraitSelected === true, { selected: portraitSelected });

// snap(`${OUT}/modal-selected.png`);

// 12. Apply & Preview
await click("Apply & Preview", "Apply");
await page.waitForTimeout(2000);

const modalClosed = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => true);
record("Apply closes modal", !modalClosed, {});

const applied = await frame.evaluate(() => ({ last: window.__lastCustomize, incoming: window.__incoming.slice() })).catch(() => ({}));
record("Iframe received CUSTOMIZE recipient Test Recipient", applied.last?.recipientName === "Test Recipient", applied.last);
record("Iframe received CUSTOMIZE sender Test Sender", applied.last?.senderName === "Test Sender", applied.last?.senderName);
record("Iframe received CUSTOMIZE message", applied.last?.message === newMsg, applied.last?.message);
record("Iframe received CUSTOMIZE colorPreset crimson", applied.last?.colorPreset === "crimson", applied.last?.colorPreset);
record("Iframe received CUSTOMIZE format portrait", applied.last?.format === "portrait", applied.last?.format);
record("Iframe got ETERNAL_ROSE_CUSTOMIZE message", applied.incoming.some((m) => m.type === "ETERNAL_ROSE_CUSTOMIZE"), applied.incoming);
record("Message source is parent (authenticated)", applied.incoming.some((m) => m.sourceIsParent === true), applied.incoming);

// Canvas redrew after customization (apply again with different text - verify via customize call)
await click("Customize", "Customize (reopen)");
await page.waitForTimeout(700);
await fill("recipientName", "Recipient Two");
await click("Apply & Preview", "Apply (second)");
await page.waitForTimeout(1500);
const applied2 = await frame.evaluate(() => window.__lastCustomize || null).catch(() => null);
record("Renderer received new recipient on second apply", applied2?.recipientName === "Recipient Two", applied2);
record("Renderer received new message on second apply", applied2?.message === newMsg, applied2?.message);

// Close via X
await page.evaluate(() => {
  const b = Array.from(document.querySelectorAll("button")).find((x) => x.getAttribute("aria-label") === "Close customize");
  if (b) { b.click(); return true; }
  return false;
});
await page.waitForTimeout(500);

// 13. Cancel: reopen, change, cancel, verify NOT applied
await click("Customize", "Customize (cancel test)");
await page.waitForTimeout(700);
await fill("recipientName", "Should Not Apply");
await click("Cancel", "cancel");
await page.waitForTimeout(800);
const cancelClosed = await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => true);
record("Cancel closes modal", !cancelClosed, {});
const afterCancel = await frame.evaluate(() => window.__lastCustomize || null).catch(() => null);
record("Cancel does not apply changes (recipient still Recipient Two)", afterCancel?.recipientName === "Recipient Two", afterCancel);

// 14. Reopen: confirm saved values restored in form
await click("Customize", "Customize (reopen test)");
await page.waitForTimeout(700);
const reopenRecipient = await val("recipientName");
const reopenSender = await val("senderName");
record("Reopen restores accepted recipient (Recipient Two)", reopenRecipient === "Recipient Two", reopenRecipient);
record("Reopen restores accepted sender (Test Sender)", reopenSender === "Test Sender", reopenSender);
await page.evaluate(() => {
  const b = Array.from(document.querySelectorAll("button")).find((x) => x.getAttribute("aria-label") === "Close customize");
  if (b) { b.click(); return true; }
  return false;
});

// 15. Reload: confirm accepted personalization restored via sessionStorage
await page.goto("http://localhost:5173/lab/eternal-rose", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
// Start looking for the frame immediately (no pre-wait) so we can set up the
// message listener before the iframe finishes loading and sends CUSTOMIZE.
frame = null;
for (let i = 0; i < 80 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(125);
}
record("Frame found after navigation", Boolean(frame), frame ? frame.url().slice(0, 120) : null);
if (!frame) {
  record("After reload, iframe receives restored personalization (Recipient Two)", false, { error: "frame not found" });
  await browser.close();
  process.exit(1);
}
// Wait for the iframe's execution context to be ready (__ER__ exists) before patching
await frame.waitForFunction(() => typeof window.__ER__?.customize === "function", { timeout: 15000 }).catch(() => {});
try {
  // Add message listener immediately (catches CUSTOMIZE even if it arrives before __ER__ exists),
  // then wait for __ER__ and patch customize to record __lastCustomize.
  await frame.evaluate(async () => {
    window.__lastCustomize = null;
    window.__incoming = [];
    window.addEventListener("message", (e) => {
      window.__incoming.push({ type: e.data?.type, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId });
    }, true);
    for (let i = 0; i < 60 && typeof window.__ER__?.customize !== "function"; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    const orig = window.__ER__?.customize;
    if (typeof orig === "function") {
      window.__ER__.customize = (d) => { window.__lastCustomize = d; return orig(d); };
    }
  });
  await page.waitForTimeout(2000);
  const reloadApplied = await frame.evaluate(() => window.__lastCustomize || null).catch(() => null);
  const rendererPersonalization = await frame.evaluate(() => ({
    value: window.__ER__?.getPersonalization?.() || null,
    keys: Object.keys(window.__ER__ || {}),
  })).catch((error) => ({ error: error.message }));
  const reloadIncoming = await frame.evaluate(() => window.__incoming?.slice() || []).catch(() => []);
  const gotCustomizeOnReload = rendererPersonalization?.value?.recipientName === "Recipient Two"
    && rendererPersonalization?.value?.senderName === "Test Sender"
    && rendererPersonalization?.value?.message === newMsg
    && rendererPersonalization?.value?.colorPreset === "crimson";
  record("After reload, renderer restores accepted personalization (Recipient Two)", gotCustomizeOnReload, { renderer: rendererPersonalization, last: reloadApplied, incoming: reloadIncoming });

  await click("Customize", "Customize (Escape test)");
  await page.waitForTimeout(300);
  await fill("recipientName", "Unapplied Escape Value");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const escapeClosed = !(await page.getByRole("dialog", { name: /customize your gift/i }).isVisible().catch(() => false));
  record("Escape closes customization modal", escapeClosed, {});
  await click("Customize", "Customize (after Escape)");
  await page.waitForTimeout(300);
  record("Escape discards unapplied changes", await val("recipientName") === "Recipient Two", await val("recipientName"));

  const unicodeRecipient = "अनन्या 🌹";
  const unicodeSender = "चंदन ✨";
  const unicodeMessage = "हमेशा साथ ❤️\nForever, across every season 🌙";
  await fill("recipientName", unicodeRecipient);
  await fill("senderName", unicodeSender);
  await fill("message", unicodeMessage);
  await click("Apply & Preview", "Apply Unicode");
  await page.waitForTimeout(1000);
  const unicodeState = await frame.evaluate(() => window.__ER__?.getPersonalization?.() || null);
  record("Renderer preserves Hindi, Unicode, emoji and multiline personalization", unicodeState?.recipientName === unicodeRecipient && unicodeState?.senderName === unicodeSender && unicodeState?.message === unicodeMessage, unicodeState);

  const beforeUnauthorized = await frame.evaluate(() => window.__ER__?.getPersonalization?.() || null);
  await frame.evaluate(() => window.postMessage({ type: "ETERNAL_ROSE_CUSTOMIZE", sessionId: "malicious-session", payload: { recipientName: "Unauthorized" } }, "*"));
  await page.waitForTimeout(300);
  const afterUnauthorized = await frame.evaluate(() => window.__ER__?.getPersonalization?.() || null);
  record("Renderer rejects customization not sent by parent", afterUnauthorized?.recipientName === beforeUnauthorized?.recipientName, { beforeUnauthorized, afterUnauthorized });

  await frame.evaluate(() => window.parent.postMessage({ type: "ETERNAL_ROSE_READY", payload: { duration: 28 } }, "*"));
  await frame.evaluate(() => window.parent.postMessage({ type: "ETERNAL_ROSE_READY", payload: { duration: 28 } }, "*"));
  await page.waitForTimeout(500);
  const repeatedReadyState = await frame.evaluate(() => window.__ER__?.getPersonalization?.() || null);
  record("Repeated READY retains latest accepted personalization", repeatedReadyState?.recipientName === unicodeRecipient && repeatedReadyState?.message === unicodeMessage, repeatedReadyState);
} catch (e) {
  record("After reload, iframe receives restored personalization (Recipient Two)", false, { error: e.message.slice(0, 100) });
}

// snap(`${OUT}/after-reload.png`);

record("No page errors", pageErrors.length === 0, pageErrors.slice(0, 3));

fs.writeFileSync(`${OUT}/verification.json`, JSON.stringify({
  tests: results.tests,
  notes: results.notes,
  screenshots: results.screenshots,
  pageErrors,
}, null, 2));

const failed = results.tests.filter((t) => !t.pass);
console.log("\n==== VERIFICATION SUMMARY ====");
console.log(`Total: ${results.tests.length}, Passed: ${results.tests.length - failed.length}, Failed: ${failed.length}`);
failed.forEach((t) => console.log("  FAIL:", t.name, "::", t.detail));

await browser.close();
process.exit(failed.length === 0 ? 0 : 1);
