import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/phase-09-gift";
fs.mkdirSync(OUT, { recursive: true });

const GIFT_TOKEN = "eyJ2IjoxLCJwdXJwb3NlIjoic2hhcmUtZ2lmdCIsIndlYnNpdGVJZCI6ImNyZWF0aXZlLWxhYiIsIm9yZGVySWQiOiJDTC0yMDI2MTIyMS1NWFg0R1RJRy03ODkwQzZCNjk3NDIiLCJwcm9kdWN0SWQiOiJldGVybmFsLXJvc2UiLCJ2ZXJzaW9uIjoiMi4wLjEiLCJhbW91bnRQYWlzZSI6NTAwLCJjdXJyZW5jeSI6IklOUiIsInB1cmNoYXNlT3B0aW9uIjoic2hhcmVfZ2lmdCIsInBlcnNvbmFsaXphdGlvbkhhc2giOiJub25lIiwiaWF0IjoxNzk3ODQ4MzE0LCJleHAiOjE4MDU2MjQzMTQsImp0aSI6IjljODBjOWYzMDQ5ZDhhMTg4MTA2YTU2MSIsInBlcnNvbmFsaXphdGlvbkVuYyI6IlNHcERhMFlyV0d4NGMxcDNMMjByU25WeWQzWnhOMk5DYTBoR2NtdEVVWEZKV0dzMFZEbEdhRkJCWWs5WlRWRk5aMVp0UW5oblJWQTBUbE14VDBGd1kyWkNOQ3RMUlROaUwxQkROM05XV1hWWVVHeHhUblYwVkhaaGJHdE9ibkZ6UkhoVGNtcGlNME5DTVVWMGEyOUtLMjVGVWtSNkwzRXJPWEV4Tm01UWNtbFBXVGxaU2pWRmFrcDJja3N3UmtoUk9XMXRVMUZCTkdrNUx6bGtZbEoxZUcxelkxaFdaRWxWUkhaRVltcG5aM0pHV2xkUVNVMUpPVkV3VTIxWmFXZDVkWEE1VW5wRVNtZzFjbTFSU2xGaFEyeHpRa0Z2T0V0YVlrZHFiREk1TTNad1FrdFFWVmRoV0Vaek1qVnBiVGc5In0.2Bx-EI1uakf9DeMfUZdQN9eQkPX-5LukeFH9zcNRG1Q";

const results = { tests: [], notes: [], screenshots: [] };
const note = (msg) => { results.notes.push(msg); console.log("NOTE:", msg); };
const record = (name, pass, detail) => {
  results.tests.push({ name, pass: Boolean(pass), detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} - ${name} :: ${results.tests[results.tests.length-1].detail}`);
};
const snap = async (path) => {
  try { await page.screenshot({ path, timeout: 15000 }); results.screenshots.push(path.split("/").pop()); } catch (e) { note("screenshot skip " + path + ": " + e.message.slice(0, 80)); }
};

// Direct click helper (avoids React re-render detachment)
const click = async (matchText, label) => {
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
  throw new Error("could not click: " + label);
};

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

const giftUrl = `http://localhost:5173/lab/gift/${GIFT_TOKEN}`;
await page.goto(giftUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => note("goto warn: " + e.message));
await page.waitForTimeout(5000);

// --- Test 1: Page loads and verification completes ---
const giftHeader = await page.getByText(/A gift for Test Recipient/i).isVisible().catch(() => false);
const giftNotFound = await page.getByText(/Gift not found/i).isVisible().catch(() => false);
record("Valid gift loads successfully", giftHeader === true && giftNotFound === false, { giftHeader, giftNotFound });
await snap(`${OUT}/valid-gift-loaded.png`);

// --- Test 2: Personalization displayed ---
const recipientText = await page.getByText(/Test Recipient/i).allTextContents();
const senderText = await page.getByText(/Test Sender/i).allTextContents();
const messageText = await page.getByText(/Forever yours/i).allTextContents();
record("Recipient name displayed", recipientText.some((t) => t.includes("Test Recipient")), recipientText);
record("Sender name displayed", senderText.some((t) => t.includes("Test Sender")), senderText);
record("Personalized message displayed", messageText.some((t) => t.includes("Forever yours")), messageText);

// --- Test 3: Preview iframe present and personalization applied ---
let frame = null;
for (let i = 0; i < 50 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(250);
}
record("Preview iframe present", Boolean(frame), frame ? frame.url().slice(0, 100) : null);

if (frame) {
  await frame.evaluate(async () => {
    for (let i = 0; i < 40 && typeof window.__ER__?.customize !== "function"; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    window.__lastCustomize = null;
    const orig = window.__ER__?.customize;
    if (typeof orig === "function") {
      window.__ER__.customize = (d) => { window.__lastCustomize = d; return orig(d); };
    }
  });
  await page.waitForTimeout(3000);
  const iframeCustomize = await frame.evaluate(() => window.__lastCustomize || null).catch(() => null);
  record("Iframe received gift personalization", iframeCustomize?.recipientName === "Test Recipient", iframeCustomize);
  record("Iframe received color violet", iframeCustomize?.colorPreset === "violet", iframeCustomize?.colorPreset);
  record("Iframe received format landscape", iframeCustomize?.format === "landscape", iframeCustomize?.format);
  await snap(`${OUT}/iframe-personalized.png`);
}

// --- Test 4: Technical panel removed ---
const aboutPanel = await page.getByText(/About this gift/i).isVisible().catch(() => false);
record("Technical 'About this gift' panel removed", aboutPanel === false, { aboutPanel });
const cryptoText = await page.getByText(/Cryptographically signed|cannot be forged/i).isVisible().catch(() => false);
record("No cryptographic terminology", cryptoText === false, { cryptoText });
const expiryText = await page.getByText(/Expires/i).isVisible().catch(() => false);
record("No technical expiry description", expiryText === false, { expiryText });

// --- Test 5: Animation controls ---
const replayBtn = await page.getByRole("button", { name: /replay animation/i }).isVisible().catch(() => false);
record("Replay Animation button present", replayBtn === true, {});

// Wait for Play/Pause button (appears after iframe sends PROGRESS)
await page.waitForTimeout(3000);
const playBtn = await page.getByRole("button", { name: /^play$/i }).isVisible().catch(() => false);
const pauseBtn = await page.getByRole("button", { name: /^pause$/i }).isVisible().catch(() => false);
record("Play button present", playBtn === true, {});
record("Pause button present", pauseBtn === true, {});

const fullscreenBtn = await page.getByRole("button", { name: /fullscreen/i }).isVisible().catch(() => false);
record("Fullscreen button present", fullscreenBtn === true, {});

// --- Test 6: Error states - invalid token ---
await page.goto("http://localhost:5173/lab/gift/invalid-token-12345", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(5000);
const invalidGift = await page.getByText(/Gift not found|invalid or has expired/i).isVisible().catch(() => false);
record("Invalid token rejected", invalidGift === true, {});

// --- Test 7: Error states - expired token ---
const expiredToken = "eyJ2IjoxLCJwdXJwb3NlIjoic2hhcmUtZ2lmdCIsIndlYnNpdGVJZCI6ImNyZWF0aXZlLWxhYiIsIm9yZGVySWQiOiJDTC1QSEFTRTA5LVRFU1QtMDAxIiwicHJvZHVjdElkIjoiZXRlcm5hbC1yb3NlIiwidmVyc2lvbiI6IjIuMC4xIiwiYW1vdW50UGFpc2UiOjUwMCwiY3VycmVuY3kiOiJJTlIiLCJwdXJjaGFzZU9wdGlvbiI6InNoYXJlX2dpZnQiLCJwZXJzb25hbGl6YXRpb25IYXNoIjoicGhhc2UwOS10ZXN0IiwiaWF0IjoxNzM0NzIyODIwLCJleHAiOjE3MzQ3MjI4MjAsImp0aSI6InRlc3QifQ.fakesign";
await page.goto(`http://localhost:5173/lab/gift/${expiredToken}`, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(5000);
const expiredGift = await page.getByText(/Gift not found|invalid or has expired/i).isVisible().catch(() => false);
record("Expired token rejected", expiredGift === true, {});

// --- Console errors (filter out expected 400s from invalid/expired tests) ---
const unexpectedConsoleErrors = consoleErrors.filter((e) => !e.includes("400 (Bad Request)"));
record("No unexpected console errors", unexpectedConsoleErrors.length === 0, unexpectedConsoleErrors.slice(0, 5));
record("No page errors", pageErrors.length === 0, pageErrors.slice(0, 5));

fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({
  tests: results.tests,
  notes: results.notes,
  screenshots: results.screenshots,
  consoleErrors,
  pageErrors,
}, null, 2));

const failed = results.tests.filter((t) => !t.pass);
console.log("\n==== PHASE 09 GIFT PAGE SUMMARY ====");
console.log(`Total: ${results.tests.length}, Passed: ${results.tests.length - failed.length}, Failed: ${failed.length}`);
failed.forEach((t) => console.log("  FAIL:", t.name, "::", t.detail));

await browser.close();
process.exit(failed.length === 0 ? 0 : 1);
