import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("pageerror", e => console.log("PAGEERR:", String(e).slice(0,200)));
page.on("console", m => { if (m.type()==="error") console.log("CONSOLEERR:", m.text().slice(0,200)); });
await page.goto("http://localhost:4178/lab/eternal-rose", { waitUntil: "networkidle", timeout: 60000 }).catch(e=>console.log("goto:",e.message));
await page.waitForTimeout(6000);
const frames = page.frames().map(f => ({ url: f.url().slice(0,120), isMain: f===page.mainFrame() }));
console.log("FRAMES:", JSON.stringify(frames, null, 2));
const iframeCount = await page.locator("iframe").count();
console.log("IFRAME COUNT:", iframeCount);
if (iframeCount) {
  const src = await page.locator("iframe").first().getAttribute("src");
  console.log("IFRAME SRC:", src);
  const sandbox = await page.locator("iframe").first().getAttribute("sandbox");
  console.log("IFRAME SANDBOX:", sandbox);
}
await browser.close();
