import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distIndex = join(root, "dist/index.html");
const distGift = join(root, "dist/gift.html");

const SITE_ORIGIN = "https://chandan-portfolio-tau.vercel.app";

if (!existsSync(distIndex)) {
  console.error("Gift HTML: dist/index.html not found — run `vite build` first.");
  process.exit(1);
}

const template = readFileSync(distIndex, "utf8");

const escapeXml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const imageUrl = `${SITE_ORIGIN}/og-gift-preview.png`;

const giftTitle = "A Special Gift Just For You ❤️";
const giftDescription =
  "Someone has created a beautiful personalized surprise for you. Open your Eternal Rose and discover a little magic made with love.";

let html = template;

// Replace <title>
html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeXml(giftTitle)}</title>`);

// Replace existing meta description
html = html.replace(
  /<meta name="description"[^>]*>/,
  `<meta name="description" content="${escapeXml(giftDescription)}" />`,
);

// Replace Open Graph / Twitter metadata already present in the homepage shell.
// The gift shell intentionally omits og:url so different private gift URLs are
// not collapsed into a single public page identity.
const existingOg = [
  ["og:title", giftTitle],
  ["og:description", giftDescription],
  ["og:type", "website"],
  ["og:image", imageUrl],
  ["og:image:width", "1200"],
  ["og:image:height", "630"],
];
for (const [property, content] of existingOg) {
  const pattern = new RegExp(`<meta property="${property}"[^>]*>`);
  html = html.replace(pattern, `<meta property="${property}" content="${escapeXml(content)}" />`);
}

const existingTwitter = [
  ["twitter:card", "summary_large_image"],
  ["twitter:title", giftTitle],
  ["twitter:description", giftDescription],
  ["twitter:image", imageUrl],
];
for (const [name, content] of existingTwitter) {
  const pattern = new RegExp(`<meta name="${name}"[^>]*>`);
  html = html.replace(pattern, `<meta name="${name}" content="${escapeXml(content)}" />`);
}

// Add Open Graph metadata not present in the homepage shell, inserted once after og:type.
const extraOg = [
  ["og:image:secure_url", imageUrl],
  ["og:image:alt", "Eternal Rose gift preview — glowing rose on a dark violet background"],
  ["og:site_name", "Creative Lab"],
];
const extraOgHtml = extraOg
  .map(([property, content]) => `<meta property="${property}" content="${escapeXml(content)}" />`)
  .join("\n    ");
html = html.replace(
  /<meta property="og:type"[^>]*>\s*/,
  (match) => `${match}\n    ${extraOgHtml}`,
);

// Remove the shared og:url so distinct gift tokens are not identified as one page.
html = html.replace(/<meta property="og:url"[^>]*>\s*/, "");

// Remove homepage-specific canonical URL and structured data; do not add a gift canonical
// (private gift URLs must not be treated as a single public page).
html = html.replace(/<link rel="canonical"[^>]*>\s*/, "");
html = html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>\s*/, "");

// Gift pages are personal and must not be indexed or followed by search crawlers.
html = html.replace(
  /<meta name="robots"[^>]*>/,
  `<meta name="robots" content="noindex, nofollow" />`,
);

// Preserve the React root element and all hashed asset references exactly as Vite emitted them.
// Asset URLs are absolute (/assets/...) so they resolve correctly from nested /lab/gift/:token routes.
writeFileSync(distGift, html, "utf8");

console.log(`Gift HTML: wrote ${distGift} (${Buffer.byteLength(html, "utf8")} bytes)`);
