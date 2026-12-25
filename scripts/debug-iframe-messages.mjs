import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/phase-09-gift";
fs.mkdirSync(OUT, { recursive: true });

const GIFT_TOKEN = "eyJ2IjoxLCJwdXJwb3NlIjoic2hhcmUtZ2lmdCIsIndlYnNpdGVJZCI6ImNyZWF0aXZlLWxhYiIsIm9yZGVySWQiOiJDTC0yMDI2MTIyMS1NWFg0R1RJRy03ODkwQzZCNjk3NDIiLCJwcm9kdWN0SWQiOiJldGVybmFsLXJvc2UiLCJ2ZXJzaW9uIjoiMi4wLjEiLCJhbW91bnRQYWlzZSI6NTAwLCJjdXJyZW5jeSI6IklOUiIsInB1cmNoYXNlT3B0aW9uIjoic2hhcmVfZ2lmdCIsInBlcnNvbmFsaXphdGlvbkhhc2giOiJub25lIiwiaWF0IjoxNzk3ODQ4MzE0LCJleHAiOjE4MDU2MjQzMTQsImp0aSI6IjljODBjOWYzMDQ5ZDhhMTg4MTA2YTU2MSIsInBlcnNvbmFsaXphdGlvbkVuYyI6IlNHcERhMFlyV0d4NGMxcDNMMjByU25WeWQzWnhOMk5DYTBoR2NtdEVVWEZKV0dzMFZEbEdhRkJCWWs5WlRWRk5aMVp0UW5oblJWQTBUbE14VDBGd1kyWkNOQ3RMUlROaUwxQkROM05XV1hWWVVHeHhUblYwVkhaaGJHdE9ibkZ6UkhoVGNtcGlNME5DTVVWMGEyOUtLMjVGVWtSNkwzRXJPWEV4Tm01UWNtbFBXVGxaU2pWRmFrcDJja3N3UmtoUk9XMXRVMUZCTkdrNUx6bGtZbEoxZUcxelkxaFdaRWxWUkhaRVltcG5aM0pHV2xkUVNVMUpPVkV3VTIxWmFXZDVkWEE1VW5wRVNtZzFjbTFSU2xGaFEyeHpRa0Z2T0V0YVlrZHFiREk1TTNad1FrdFFWVmRoV0Vaek1qVnBiVGc5In0.2Bx-EI1uakf9DeMfUZdQN9eQkPX-5LukeFH9zcNRG1Q";

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));

const giftUrl = `http://localhost:5173/lab/gift/${GIFT_TOKEN}`;
await page.goto(giftUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => console.log("goto:", e.message));
await page.waitForTimeout(5000);

// Find iframe
let frame = null;
for (let i = 0; i < 50 && !frame; i += 1) {
  frame = page.frames().find((f) => f.url().includes("lab-previews/eternal-rose"));
  if (!frame) await page.waitForTimeout(250);
}
console.log("frame found:", Boolean(frame));

// Log ALL messages to iframe
await frame.evaluate(() => {
  window.__allMessages = [];
  window.addEventListener("message", (e) => {
    window.__allMessages.push({ dir: "inbound", type: e.data?.type, origin: e.origin, sourceIsParent: e.source === window.parent, sessionId: e.data?.sessionId, hasPayload: !!e.data?.payload });
  }, true);
});

await page.waitForTimeout(4000);

const allMsgs = await frame.evaluate(() => window.__allMessages || []).catch(() => []);
console.log("\n=== ALL MESSAGES ===");
allMsgs.forEach((m, i) => console.log(`${i}: [${m.dir}] type=${m.type} origin=${m.origin} sourceIsParent=${m.sourceIsParent} sessionId=${m.sessionId} hasPayload=${m.hasPayload}`));

const customizeMsgs = allMsgs.filter((m) => m.type === "ETERNAL_ROSE_CUSTOMIZE");
const readyMsgs = allMsgs.filter((m) => m.type === "ETERNAL_ROSE_READY");
const progressMsgs = allMsgs.filter((m) => m.type === "ETERNAL_ROSE_PROGRESS");
console.log("\n=== SUMMARY ===");
console.log("CUSTOMIZE messages:", customizeMsgs.length);
console.log("READY messages:", readyMsgs.length);
console.log("PROGRESS messages:", progressMsgs.length);
console.log("Total messages:", allMsgs.length);

await page.screenshot({ path: `${OUT}/debug-all-messages.png`, timeout: 15000 }).catch((e) => console.log("screenshot:", e.message));

const bodyText = await page.locator("body").innerText().catch(() => "N/A");
console.log("\n=== BODY TEXT (first 1500) ===");
console.log(bodyText.slice(0, 1500));

await browser.close();
