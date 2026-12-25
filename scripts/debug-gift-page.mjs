import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "test-evidence/phase-09-gift";
fs.mkdirSync(OUT, { recursive: true });

const GIFT_TOKEN = "eyJ2IjoxLCJwdXJwb3NlIjoic2hhcmUtZ2lmdCIsIndlYnNpdGVJZCI6ImNyZWF0aXZlLWxhYiIsIm9yZGVySWQiOiJDTC1QSEFTRTA5LVRFU1QtMDAxIiwicHJvZHVjdElkIjoiZXRlcm5hbC1yb3NlIiwidmVyc2lvbiI6IjIuMC4xIiwiYW1vdW50UGFpc2UiOjUwMCwiY3VycmVuY3kiOiJJTlIiLCJwdXJjaGFzZU9wdGlvbiI6InNoYXJlX2dpZnQiLCJwZXJzb25hbGl6YXRpb25IYXNoIjoicGhhc2UwOS10ZXN0IiwiaWF0IjoxNzk3ODQ2ODIwLCJleHAiOjE4MDU2MjI4MjAsImp0aSI6IjE0NjM0MjFmNzI1OTZkMDQ4NDI5NjhkMCIsInBlcnNvbmFsaXphdGlvbkVuYyI6IlRVRnVNM2ROTVhCNmVYaEJNVGRoYlhObk1qRTNiME5TVjNKQ1IwVlRiMFExYjBVdk1YY3JNSGhQTXpWd2N6VXZhV2RtYVVKMlNrUnpTelZaWWxBM0syTkZWRFozWkZaMk4ybElaSHBRZG0xT1ZYZHBiVk0zZVROMGVuRkxSRmhYZURKMmRIRkpibEFyWlZObE1tWlhRbVptVGxaclVEUkdPRGRVTVZSdlVsRlJjbFpaYjNSR2R6aGxORmgyUkZSbEsxcGpiek5WTlZseWRWTk1WREZuYjBadFNVbHBTekZFVlZNcmJVVmFhMVZWTjA5T09XMUllREppVlcxWGMydFNURXRGTURsTWVuUXdUU3RuV2pGRE4yOW1NMVZOUlRKMFdFbGlkazFVYjNaek1uRnJVMVpqV2sxdVRqRkxNWFpuYTB4c1NFOTRhbXRQZFdwamNUVmFjRGxuVkZSWWQxVlRTMmM5UFEifQ.TYAqIh9mx64iFLX6z2nKUTYzdcUHGFNBbTe6IV46kZQ";

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const pageErrors = [];
const consoleMsgs = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("console", (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`));

const giftUrl = `http://localhost:5173/lab/gift/${GIFT_TOKEN}`;
await page.goto(giftUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => console.log("goto:", e.message));
await page.waitForTimeout(5000);

console.log("=== PAGE ERRORS ===");
console.log(pageErrors.slice(0, 10));
console.log("=== CONSOLE (last 20) ===");
console.log(consoleMsgs.slice(-20));

const bodyText = await page.locator("body").innerText().catch(() => "N/A");
console.log("=== BODY TEXT ===");
console.log(bodyText.slice(0, 2000));

// Check for loading, error, or gift states
console.log("=== STATE CHECKS ===");
console.log("loading visible:", await page.getByText(/Unwrapping your gift/i).isVisible().catch(() => false));
console.log("gift not found visible:", await page.getByText(/Gift not found|invalid or has expired/i).isVisible().catch(() => false));
console.log("gift header visible:", await page.getByText(/A gift for Test Recipient/i).isVisible().catch(() => false));
console.log("iframe count:", await page.locator("iframe").count());

await page.screenshot({ path: `${OUT}/debug-gift-page.png`, timeout: 15000 }).catch((e) => console.log("screenshot:", e.message));

await browser.close();
