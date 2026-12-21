import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = process.cwd();
const evidenceRoot = path.join(root, "test-evidence", "creative-lab");
const videoRoot = path.join(root, "test-exports", "deterministic");
await mkdir(evidenceRoot, { recursive: true });
await mkdir(videoRoot, { recursive: true });

const server = await createServer({ root, server: { host: "127.0.0.1", port: 4178, strictPort: true }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(12 * 60 * 1000);

const consoleMessages = [];
page.on("console", (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
page.on("pageerror", (error) => consoleMessages.push({ type: "pageerror", text: error.message }));

const combinations = [
  ["landscape", "fullhd", "mp4"], ["landscape", "hd", "mp4"],
  ["portrait", "fullhd", "mp4"], ["portrait", "hd", "mp4"],
  ["square", "fullhd", "mp4"], ["square", "hd", "mp4"],
  ["landscape", "fullhd", "webm"], ["landscape", "hd", "webm"],
  ["portrait", "fullhd", "webm"], ["portrait", "hd", "webm"],
  ["square", "fullhd", "webm"], ["square", "hd", "webm"],
];

const results = [];
try {
  const only = process.argv.find((argument) => argument.startsWith("--only="));
  const requested = only
    ? [only.slice("--only=".length).split(",")]
    : process.argv.includes("--matrix") ? combinations : [["square", "hd", "mp4"]];
  for (const [format, quality, container] of requested) {
    const query = new URLSearchParams({ format, quality, container });
    await page.goto(`http://127.0.0.1:4178/scripts/fixtures/video-export-harness.html?${query}`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__capabilities);
    const capabilities = await page.evaluate(() => window.__capabilities);
    const supported = container === "mp4"
      ? capabilities.mp4.webcodecsH264
      : capabilities.webm.vp9 || capabilities.webm.vp8;
    if (!supported) {
      results.push({ format, quality, container, state: "unsupported", capabilities });
      continue;
    }
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#start").click();
    const progressTimer = setInterval(async () => {
      const state = await page.evaluate(() => window.__exportState).catch(() => null);
      if (state?.state === "running") process.stdout.write(`${format} ${quality} ${container}: ${Number(state.progress || 0).toFixed(1)}%\n`);
    }, 15000);
    const errorPromise = page.waitForFunction(() => window.__exportState?.state === "error")
      .then(() => page.evaluate(() => window.__exportState))
      .then((state) => { throw new Error(`${state.code || "EXPORT_ERROR"}: ${state.error}`); });
    let download;
    try {
      download = await Promise.race([downloadPromise, errorPromise]);
    } finally {
      clearInterval(progressTimer);
    }
    const target = path.join(videoRoot, download.suggestedFilename());
    await download.saveAs(target);
    const state = await page.evaluate(() => window.__exportState);
    results.push({ format, quality, container, file: target, ...state.metadata });
    process.stdout.write(`${format} ${quality} ${container}: ${state.state}, ${state.metadata?.processingTimeMs}ms\n`);
  }

  if (process.argv.includes("--vp8")) {
    const query = new URLSearchParams({ format: "square", quality: "hd", container: "webm", preferredCodec: "vp8" });
    await page.goto(`http://127.0.0.1:4178/scripts/fixtures/video-export-harness.html?${query}`, { waitUntil: "networkidle" });
    const capabilities = await page.evaluate(() => window.__capabilities);
    if (capabilities.webm.vp8) {
      const downloadPromise = page.waitForEvent("download");
      await page.locator("#start").click();
      const download = await downloadPromise;
      const target = path.join(videoRoot, download.suggestedFilename());
      await download.saveAs(target);
      const state = await page.evaluate(() => window.__exportState);
      results.push({ format: "square", quality: "hd", container: "webm", fallback: "vp8", file: target, ...state.metadata });
    } else {
      results.push({ fallback: "vp8", state: "unsupported", capabilities });
    }
  }
} finally {
  await writeFile(path.join(evidenceRoot, "browser-export-results.json"), JSON.stringify(results, null, 2));
  await writeFile(path.join(evidenceRoot, "browser-export-console.json"), JSON.stringify(consoleMessages, null, 2));
  await context.close();
  await browser.close();
  await server.close();
}

const failures = results.filter((result) => result.state === "error" || result.state === "unsupported");
process.stdout.write(`Saved ${results.length} result(s); ${failures.length} unsupported/error result(s).\n`);
if (failures.length) process.exitCode = 1;
