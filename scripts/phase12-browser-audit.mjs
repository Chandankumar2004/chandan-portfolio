import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.PHASE12_BASE_URL || "http://127.0.0.1:4173";
const outputDir = "test-evidence/creative-lab/phase-12";
await mkdir(outputDir, { recursive: true });

const giftToken = "phase12-authorized-ui-fixture";
const gift = {
  valid: true,
  productId: "eternal-rose",
  productTitle: "Eternal Rose",
  version: "2.0.1",
  purchaseOption: "share_gift",
  recipientName: "Phase Test Recipient",
  senderName: "Phase Test Sender",
  message: "A verified local gift fixture.",
  colorPreset: "violet",
  format: "portrait",
  expiresAt: "2027-03-21T00:00:00.000Z",
};

const routes = [
  ["/", /Hi, I|Chandan/i],
  ["/lab", /Creative Lab/i],
  ["/lab/eternal-rose", /Eternal Rose/i],
  ["/lab/preview/eternal-rose", /Eternal Rose|Preview/i],
  ["/lab/checkout", /checkout|order|product/i],
  ["/lab/return", /payment|order|return|recover/i],
  ["/lab/export-video/PHASE12-NO-ORDER", /video|order|authorization|export/i],
  [`/lab/gift/${giftToken}`, /Phase Test Recipient/i],
  ["/legal/privacy", /Privacy/i],
  ["/legal/terms", /Terms/i],
  ["/legal/refund", /Refund/i],
  ["/legal/delivery", /Delivery/i],
  ["/legal/payment-support", /Payment/i],
  ["/legal/about-us", /About/i],
  ["/legal/contact-us", /Contact/i],
  ["/route-that-does-not-exist", /not found|404/i],
];

const viewports = [320, 375, 390, 768, 1024, 1440].map((width) => ({ width, height: width < 600 ? 844 : 1000 }));
const coreResponsiveRoutes = new Set(["/", "/lab", "/lab/eternal-rose", "/lab/checkout", `/lab/gift/${giftToken}`, "/lab/export-video/PHASE12-NO-ORDER", "/legal/privacy"]);
const findings = [];
let browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });

for (const viewport of viewports) {
  const context = await browser.newContext({ viewport, reducedMotion: viewport.width === 375 ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await page.route("**/api/lab/share/verify", async (route) => {
    const data = route.request().postDataJSON();
    const valid = data?.token === giftToken;
    await route.fulfill({
      status: valid ? 200 : 400,
      contentType: "application/json",
      body: JSON.stringify(valid ? gift : { valid: false, error: "Invalid or expired share token." }),
    });
  });

  for (const [path, expected] of routes) {
    if (viewport.width !== 1440 && !coreResponsiveRoutes.has(path)) continue;
    const pageErrors = [];
    const onError = (error) => pageErrors.push(String(error));
    page.on("pageerror", onError);
    const response = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => null);
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => ({
      text: document.body.innerText.slice(0, 5000),
      bodyWidth: document.body.scrollWidth,
      viewportWidth: window.innerWidth,
      rootChildren: document.querySelector("#root")?.children.length || 0,
      activeElement: document.activeElement?.tagName || null,
    }));
    findings.push({
      viewport: viewport.width,
      path,
      status: response?.status() || null,
      expectedText: expected.test(state.text),
      noHorizontalOverflow: state.bodyWidth <= state.viewportWidth + 2,
      rootMounted: state.rootChildren > 0,
      pageErrors,
      passed: Boolean(response?.ok()) && expected.test(state.text) && state.bodyWidth <= state.viewportWidth + 2 && state.rootChildren > 0 && pageErrors.length === 0,
    });
    page.off("pageerror", onError);
  }

  await context.close();
}

// Use a fresh browser for history checks so repeated WebGL route creation in
// the responsive matrix cannot influence navigation-history verification.
await browser.close();
browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(700);
const homeSections = await page.evaluate(() => ({
  about: Boolean(document.querySelector("#about")),
  experience: Boolean(document.querySelector("#work, #experience")),
  projects: Boolean(document.querySelector("#projects, #work")),
  contact: Boolean(document.querySelector("#contact")),
  mobileMenuButton: Boolean(document.querySelector('button[aria-label*="menu" i], button[aria-expanded]')),
}));
await page.goto(`${base}/lab`, { waitUntil: "domcontentloaded" });
await page.goto(`${base}/legal/privacy`, { waitUntil: "domcontentloaded" });
await page.goBack({ waitUntil: "commit" }).catch(() => null);
await page.waitForTimeout(500);
const backWorked = page.url().endsWith("/lab");
await page.goForward({ waitUntil: "commit" }).catch(() => null);
await page.waitForTimeout(500);
const forwardWorked = page.url().includes("/legal/privacy");
await page.reload({ waitUntil: "domcontentloaded" });
const refreshWorked = (await page.getByText(/Privacy/i).count()) > 0;
await context.close();
await browser.close();

const failed = findings.filter((entry) => !entry.passed);
const result = { base, routes: findings, homeSections, backWorked, forwardWorked, refreshWorked, passed: failed.length === 0 && Object.values(homeSections).every(Boolean) && backWorked && forwardWorked && refreshWorked };
await writeFile(`${outputDir}/browser-route-audit.json`, JSON.stringify(result, null, 2));
console.log(`Phase 12 browser routes: ${findings.length - failed.length}/${findings.length} passed.`);
if (!result.passed) {
  console.log(JSON.stringify({ failed, homeSections, backWorked, forwardWorked, refreshWorked }, null, 2));
  process.exitCode = 1;
}
