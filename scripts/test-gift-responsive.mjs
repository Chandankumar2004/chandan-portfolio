import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/phase-09-gift";
fs.mkdirSync(OUT, { recursive: true });

const GIFT_TOKEN = "eyJ2IjoxLCJwdXJwb3NlIjoic2hhcmUtZ2lmdCIsIndlYnNpdGVJZCI6ImNyZWF0aXZlLWxhYiIsIm9yZGVySWQiOiJDTC0yMDI2MTIyMS1NWFg0R1RJRy03ODkwQzZCNjk3NDIiLCJwcm9kdWN0SWQiOiJldGVybmFsLXJvc2UiLCJ2ZXJzaW9uIjoiMi4wLjEiLCJhbW91bnRQYWlzZSI6NTAwLCJjdXJyZW5jeSI6IklOUiIsInB1cmNoYXNlT3B0aW9uIjoic2hhcmVfZ2lmdCIsInBlcnNvbmFsaXphdGlvbkhhc2giOiJub25lIiwiaWF0IjoxNzk3ODQ4MzE0LCJleHAiOjE4MDU2MjQzMTQsImp0aSI6IjljODBjOWYzMDQ5ZDhhMTg4MTA2YTU2MSIsInBlcnNvbmFsaXphdGlvbkVuYyI6IlNHcERhMFlyV0d4NGMxcDNMMjByU25WeWQzWnhOMk5DYTBoR2NtdEVVWEZKV0dzMFZEbEdhRkJCWWs5WlRWRk5aMVp0UW5oblJWQTBUbE14VDBGd1kyWkNOQ3RMUlROaUwxQkROM05XV1hWWVVHeHhUblYwVkhaaGJHdE9ibkZ6UkhoVGNtcGlNME5DTVVWMGEyOUtLMjVGVWtSNkwzRXJPWEV4Tm01UWNtbFBXVGxaU2pWRmFrcDJja3N3UmtoUk9XMXRVMUZCTkdrNUx6bGtZbEoxZUcxelkxaFdaRWxWUkhaRVltcG5aM0pHV2xkUVNVMUpPVkV3VTIxWmFXZDVkWEE1VW5wRVNtZzFjbTFSU2xGaFEyeHpRa0Z2T0V0YVlrZHFiREk1TTNad1FrdFFWVmRoV0Vaek1qVnBiVGc5In0.2Bx-EI1uakf9DeMfUZdQN9eQkPX-5LukeFH9zcNRG1Q";

const AUTHORIZED_GIFT_TOKEN = "authorized-local-gift-fixture";
const VERIFIED_GIFT = {
  valid: true,
  productId: "eternal-rose",
  productTitle: "Eternal Rose",
  version: "2.0.1",
  purchaseOption: "share_gift",
  recipientName: "Test Recipient",
  senderName: "Test Sender",
  message: "Forever yours,\nWith all my love",
  colorPreset: "violet",
  format: "portrait",
  expiresAt: "2027-03-21T00:00:00.000Z",
};

const installGiftFixture = (page) => page.route("**/api/lab/share/verify", async (route) => {
  const body = route.request().postDataJSON();
  if (body?.token === AUTHORIZED_GIFT_TOKEN) {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(VERIFIED_GIFT) });
    return;
  }
  await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ valid: false, error: "Invalid or expired share token." }) });
});

const results = { tests: [], notes: [], screenshots: [] };
const record = (name, pass, detail) => {
  results.tests.push({ name, pass: Boolean(pass), detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} - ${name} :: ${results.tests[results.tests.length-1].detail}`);
};
const snap = async (path) => {
  try { await page.screenshot({ path, timeout: 10000, fullPage: true }); results.screenshots.push(path.split("/").pop()); } catch (e) { results.notes.push("screenshot skip: " + e.message.slice(0, 60)); }
};

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });

const viewports = [
  { width: 320, height: 568, label: "320px" },
  { width: 375, height: 667, label: "375px" },
  { width: 390, height: 844, label: "390px" },
  { width: 768, height: 1024, label: "768px" },
  { width: 1024, height: 768, label: "1024px" },
  { width: 1440, height: 900, label: "1440px" },
];

for (const vp of viewports) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  await installGiftFixture(page);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(`http://localhost:5173/lab/gift/${AUTHORIZED_GIFT_TOKEN}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(4000);

  const giftHeader = await page.getByText(/A gift for Test Recipient/i).isVisible().catch(() => false);
  record(`[${vp.label}] Gift loads`, giftHeader === true, {});

  // Check for horizontal overflow
  const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
  const viewportWidth = vp.width;
  const hasOverflow = bodyWidth > viewportWidth + 20; // allow small tolerance
  record(`[${vp.label}] No horizontal overflow`, !hasOverflow, { bodyWidth, viewportWidth });

  // Check personalization visible
  const recipientVisible = await page.getByText(/Test Recipient/i).isVisible().catch(() => false);
  record(`[${vp.label}] Recipient visible`, recipientVisible === true, {});

  // Check iframe present
  const iframePresent = await page.locator("iframe").count() > 0;
  record(`[${vp.label}] Preview iframe present`, iframePresent === true, {});

  // Check buttons present
  const replayVisible = await page.getByRole("button", { name: /replay animation/i }).isVisible().catch(() => false);
  record(`[${vp.label}] Replay button visible`, replayVisible === true, {});

  await snap(`${OUT}/responsive-${vp.label}.png`);

  const unexpectedErrors = pageErrors.filter((e) => !e.includes("400 (Bad Request)"));
  record(`[${vp.label}] No page errors`, unexpectedErrors.length === 0, unexpectedErrors.slice(0, 3));

  await page.close();
}

// --- Test replay functionality ---
console.log("\n--- Replay Test ---");
const replayPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await installGiftFixture(replayPage);
await replayPage.goto(`http://localhost:5173/lab/gift/${AUTHORIZED_GIFT_TOKEN}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
await replayPage.waitForTimeout(4000);

// Click replay
await replayPage.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("button"));
  const b = btns.find((x) => (x.textContent || "").toLowerCase().includes("replay animation"));
  if (b) { b.click(); return true; }
  return false;
});
await replayPage.waitForTimeout(2000);
const pauseAfterReplay = (await replayPage.locator("button").filter({ hasText: /^Pause$/ }).count()) > 0;
record("Replay button works (Pause shown after click)", pauseAfterReplay === true, {});
await replayPage.close();

// --- Test reload behavior ---
console.log("\n--- Reload Test ---");
const reloadPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await installGiftFixture(reloadPage);
await reloadPage.goto(`http://localhost:5173/lab/gift/${AUTHORIZED_GIFT_TOKEN}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
await reloadPage.waitForTimeout(4000);
const giftBeforeReload = await reloadPage.getByText(/A gift for Test Recipient/i).isVisible().catch(() => false);

await reloadPage.reload({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
await reloadPage.waitForTimeout(4000);
const giftAfterReload = await reloadPage.getByText(/A gift for Test Recipient/i).isVisible().catch(() => false);
record("Gift loads after reload", giftAfterReload === true, { before: giftBeforeReload, after: giftAfterReload });
await reloadPage.close();

fs.writeFileSync(`${OUT}/responsive-results.json`, JSON.stringify({
  tests: results.tests,
  notes: results.notes,
  screenshots: results.screenshots,
}, null, 2));

const failed = results.tests.filter((t) => !t.pass);
console.log("\n==== RESPONSIVE TEST SUMMARY ====");
console.log(`Total: ${results.tests.length}, Passed: ${results.tests.length - failed.length}, Failed: ${failed.length}`);
failed.forEach((t) => console.log("  FAIL:", t.name, "::", t.detail));

await browser.close();
process.exit(failed.length === 0 ? 0 : 1);
