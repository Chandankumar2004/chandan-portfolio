import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distIndex = join(root, "dist/index.html");
const distGift = join(root, "dist/gift.html");
const distChristmasGift = join(root, "dist/christmas-gift.html");
const SITE_ORIGIN = "https://chandan-portfolio-tau.vercel.app";

if (!existsSync(distIndex)) {
  console.error("Gift HTML: dist/index.html not found - run `vite build` first.");
  process.exit(1);
}

const template = readFileSync(distIndex, "utf8");
const escapeXml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&apos;");

const renderGiftShell = ({ title, description, imageUrl, imageAlt }) => {
  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeXml(title)}</title>`);
  html = html.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escapeXml(description)}" />`);

  const existingOg = [
    ["og:title", title],
    ["og:description", description],
    ["og:type", "website"],
    ["og:image", imageUrl],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ];
  for (const [property, content] of existingOg) {
    html = html.replace(
      new RegExp(`<meta property="${property}"[^>]*>`),
      `<meta property="${property}" content="${escapeXml(content)}" />`,
    );
  }

  const existingTwitter = [
    ["twitter:card", "summary_large_image"],
    ["twitter:title", title],
    ["twitter:description", description],
    ["twitter:image", imageUrl],
  ];
  for (const [name, content] of existingTwitter) {
    html = html.replace(
      new RegExp(`<meta name="${name}"[^>]*>`),
      `<meta name="${name}" content="${escapeXml(content)}" />`,
    );
  }

  const extraOg = [
    ["og:image:secure_url", imageUrl],
    ["og:image:alt", imageAlt],
    ["og:site_name", "Creative Lab"],
  ];
  const extraOgHtml = extraOg
    .map(([property, content]) => `<meta property="${property}" content="${escapeXml(content)}" />`)
    .join("\n    ");
  html = html.replace(/<meta property="og:type"[^>]*>\s*/, (match) => `${match}\n    ${extraOgHtml}`);
  html = html.replace(/<meta property="og:url"[^>]*>\s*/, "");
  html = html.replace(/<link rel="canonical"[^>]*>\s*/, "");
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/, "");
  html = html.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />');
  return html;
};

const giftHtml = renderGiftShell({
  title: "A Special Gift Just For You \u2764\uFE0F",
  description: "Someone has created a beautiful personalized surprise for you. Open your Eternal Rose and discover a little magic made with love.",
  imageUrl: `${SITE_ORIGIN}/og-gift-preview.png`,
  imageAlt: "Eternal Rose gift preview \u2014 glowing rose on a dark violet background",
});
const christmasGiftHtml = renderGiftShell({
  title: "A Christmas Gift Just For You",
  description: "Someone has created a personalized Christmas Magic 3D card for you. Open it to discover a festive surprise.",
  imageUrl: `${SITE_ORIGIN}/lab-previews/christmas-magic-3d/og-image.webp`,
  imageAlt: "Christmas Magic 3D gift preview with a festive Christmas tree",
});

writeFileSync(distGift, giftHtml, "utf8");
writeFileSync(distChristmasGift, christmasGiftHtml, "utf8");
console.log(`Gift HTML: wrote ${distGift} and ${distChristmasGift}`);
