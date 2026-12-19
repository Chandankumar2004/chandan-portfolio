import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { SITE_ORIGIN, buildRobotsTxt, buildSitemapEntries, buildSitemapXml } from "../src/lab/lib/seo.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogue = JSON.parse(readFileSync(join(root, "src/lab/data/products.json"), "utf8"));

const origin = String(process.env.SITE_ORIGIN || SITE_ORIGIN).replace(/\/$/, "");
const entries = buildSitemapEntries(catalogue.products, origin);

writeFileSync(join(root, "public/sitemap.xml"), buildSitemapXml(entries), "utf8");
writeFileSync(join(root, "public/robots.txt"), buildRobotsTxt(origin), "utf8");
console.log(`SEO: wrote public/sitemap.xml (${entries.length} urls) and public/robots.txt`);
