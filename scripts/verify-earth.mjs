import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const out = "test-evidence/creative-lab/earth";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const results = [];

for (const viewport of [{ width: 390, height: 844, name: "mobile" }, { width: 1440, height: 1000, name: "desktop" }]) {
  const page = await browser.newPage({ viewport });
  const messages = [];
  page.on("console", (message) => {
    const text = message.text();
    if ((message.type() === "error" && !/^Failed to load resource:/.test(text)) || /BufferGeometry|NaN|Draco|wasm|texture dimension/i.test(text)) messages.push({ type: message.type(), text });
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && /planet|draco_decoder|\.wasm|Clouds_|Planet_/i.test(response.url())) {
      messages.push({ type: "http", text: `${response.status()} ${response.url()}` });
    }
  });
  page.on("pageerror", (error) => messages.push({ type: "pageerror", text: error.message }));
  await page.goto("http://127.0.0.1:5173/scripts/fixtures/earth-fallback.html", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(6000);
  const canvas = page.locator("#root canvas").first();
  const canvasVisible = await canvas.isVisible().catch(() => false);
  const metrics = canvasVisible ? await canvas.evaluate((element) => ({
    clientWidth: element.clientWidth,
    clientHeight: element.clientHeight,
    width: element.width,
    height: element.height,
  })) : null;
  await page.screenshot({ path: `${out}/earth-${viewport.name}.png`, fullPage: false });
  results.push({ viewport, canvasVisible, metrics, messages, passed: canvasVisible && metrics?.width > 0 && metrics?.height > 0 && messages.length === 0 });
  await page.close();
}

const fallbackPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
await fallbackPage.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    if (/webgl/i.test(String(type))) return null;
    return original.call(this, type, ...args);
  };
});
const fallbackErrors = [];
fallbackPage.on("pageerror", (error) => fallbackErrors.push(error.message));
await fallbackPage.goto("http://127.0.0.1:5173/scripts/fixtures/earth-fallback.html", { waitUntil: "domcontentloaded", timeout: 60000 });
await fallbackPage.waitForTimeout(1000);
const fallbackVisible = await fallbackPage.getByText("3D model unavailable", { exact: true }).isVisible().catch(() => false);
results.push({ test: "webgl-unavailable", fallbackVisible, pageErrors: fallbackErrors, passed: fallbackVisible });
await fallbackPage.close();

await browser.close();
await writeFile(`${out}/verification.json`, JSON.stringify(results, null, 2));
const failures = results.filter((result) => !result.passed);
console.log(JSON.stringify(results, null, 2));
console.log(`Earth checks: ${results.length - failures.length}/${results.length} passed`);
if (failures.length) process.exitCode = 1;
