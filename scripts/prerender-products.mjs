import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  SITE_ORIGIN,
  buildProductJsonLd,
  buildProductMeta,
  escapeXml,
  isIndexableProduct,
} from "../src/lab/lib/seo.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distIndex = join(root, "dist/index.html");

if (!existsSync(distIndex)) {
  console.error("SEO prerender: dist/index.html not found — run `vite build` first.");
  process.exit(1);
}

const catalogue = JSON.parse(readFileSync(join(root, "src/lab/data/products.json"), "utf8"));
const template = readFileSync(distIndex, "utf8");
const origin = String(process.env.SITE_ORIGIN || SITE_ORIGIN).replace(/\/$/, "");
const categoryLabelFor = (id) => catalogue.categories.find((c) => c.id === id)?.label;

const replaceMetaContent = (html, selectorPattern, content) =>
  html.replace(selectorPattern, (match) => match.replace(/content="[^"]*"/, `content="${escapeXml(content)}"`));

let rendered = 0;
for (const product of catalogue.products) {
  if (!isIndexableProduct(product)) continue;
  const meta = buildProductMeta(product, origin);
  const jsonLd = JSON.stringify(buildProductJsonLd(product, origin, categoryLabelFor(product.category)));

  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeXml(meta.title)}</title>`);
  html = replaceMetaContent(html, /<meta name="description"[^>]*>/, meta.description);
  html = replaceMetaContent(html, /<meta property="og:title"[^>]*>/, meta.title);
  html = replaceMetaContent(html, /<meta property="og:description"[^>]*>/, meta.description);
  html = replaceMetaContent(html, /<meta property="og:url"[^>]*>/, meta.url);
  html = replaceMetaContent(html, /<meta name="twitter:title"[^>]*>/, meta.title);
  html = replaceMetaContent(html, /<meta name="twitter:description"[^>]*>/, meta.description);
  const extras = [
    `<link rel="canonical" href="${escapeXml(meta.url)}" />`,
    `<meta name="robots" content="${escapeXml(meta.robots)}" />`,
    `<script type="application/ld+json" id="product-jsonld">${jsonLd.replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");
  html = html.replace("</head>", `    ${extras}\n  </head>`);

  const outDir = join(root, "dist/lab", product.slug);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "index.html"), html, "utf8");
  rendered += 1;
}

console.log(`SEO prerender: rendered ${rendered} published non-demo product page(s)`);
