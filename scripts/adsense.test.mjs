import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const scriptUrl = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9396544328184746";

for (const htmlFile of ["index.html", "public/legal/privacy/index.html"]) {
  test(`${htmlFile} contains one consent-safe AdSense script`, () => {
    const html = read(htmlFile);
    assert.equal(html.split(scriptUrl).length - 1, 1);
    assert.match(html, /async[\s\S]*adsbygoogle\.js\?client=ca-pub-9396544328184746/);
    assert.match(html, /crossorigin="anonymous"/);
    assert.match(html, /ad_storage:\s*'denied'/);
    assert.match(html, /ad_personalization:\s*'denied'/);
  });
}

test("ads.txt contains the authorized Google seller entry", () => {
  assert.equal(read("public/ads.txt").trim(), "google.com, pub-9396544328184746, DIRECT, f08c47fec0942fa0");
});

test("privacy policy discloses AdSense and consent requirements", () => {
  const policy = read("public/legal/privacy/index.html");
  assert.match(policy, /Google AdSense and advertising/);
  assert.match(policy, /Google-certified consent management platform/);
  assert.match(policy, /Auto Ads and visible ad placements are not enabled/);
});

test("no visible AdSense placement is enabled", () => {
  for (const sourceFile of ["src/App.jsx", "src/components/Footer.jsx"]) {
    assert.doesNotMatch(read(sourceFile), /adsbygoogle|<ins[^>]+adsbygoogle/i);
  }
});
