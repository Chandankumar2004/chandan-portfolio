import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--use-gl=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("http://localhost:4178/lab/eternal-rose", { waitUntil: "networkidle", timeout: 60000 }).catch(()=>{});
await page.waitForTimeout(4000);
const info = await page.evaluate(() => {
  return Array.from(document.querySelectorAll("button")).map(b => ({
    text: (b.textContent||"").trim(),
    disabled: b.disabled,
    hasCustomize: /customize/i.test(b.textContent||""),
  })).filter(b => b.hasCustomize || b.text==="Customize");
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
