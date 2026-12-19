export const SITE_ORIGIN = "https://chandan-portfolio-tau.vercel.app";

export const isIndexableProduct = (product) =>
  Boolean(product && product.status === "published" && !product.demo && product.slug);

export const productPath = (product) => `/lab/${product.slug}`;
export const productUrl = (product, origin = SITE_ORIGIN) => `${origin}${productPath(product)}`;

export const buildProductMeta = (product, origin = SITE_ORIGIN) => {
  const indexable = isIndexableProduct(product);
  return {
    title: `${product.title} | Creative Lab`,
    description: product.descriptionShort || product.descriptionFull || "",
    url: productUrl(product, origin),
    robots: indexable ? "index, follow" : "noindex, follow",
    indexable,
  };
};

const formatRupees = (pricePaise) => {
  const rupees = Number(pricePaise || 0) / 100;
  return Number.isInteger(rupees) ? String(rupees) : String(rupees);
};

export const buildProductJsonLd = (product, origin = SITE_ORIGIN, categoryLabel) => {
  const url = productUrl(product, origin);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: product.title,
        description: product.descriptionShort || product.descriptionFull || "",
        url,
        category: categoryLabel || product.category,
        offers: {
          "@type": "Offer",
          url,
          priceCurrency: "INR",
          price: formatRupees(product.pricePaise),
          availability: "https://schema.org/InStock",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Creative Lab", item: `${origin}/lab` },
          ...(categoryLabel
            ? [{ "@type": "ListItem", position: 2, name: categoryLabel, item: `${origin}/lab?category=${product.category}` }]
            : []),
          { "@type": "ListItem", position: categoryLabel ? 3 : 2, name: product.title, item: url },
        ],
      },
    ],
  };
};

export const buildSitemapEntries = (products, origin = SITE_ORIGIN) => {
  const entries = [
    { loc: `${origin}/`, priority: "1.0", changefreq: "monthly" },
    { loc: `${origin}/lab`, priority: "0.9", changefreq: "weekly" },
  ];
  for (const product of products || []) {
    if (!isIndexableProduct(product)) continue;
    entries.push({
      loc: productUrl(product, origin),
      lastmod: product.updatedAt || product.createdAt || undefined,
      priority: product.pricePaise === 0 ? "0.7" : "0.8",
      changefreq: "monthly",
    });
  }
  return entries;
};

export const escapeXml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export const buildSitemapXml = (entries) => {
  const urls = entries
    .map((entry) => {
      const parts = [`    <loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) parts.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      if (entry.changefreq) parts.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
      if (entry.priority) parts.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};

export const buildRobotsTxt = (origin = SITE_ORIGIN) => `User-agent: *
Allow: /
Disallow: /api/
Disallow: /lab/checkout
Disallow: /lab/return
Disallow: /lab/preview/

Sitemap: ${origin}/sitemap.xml
`;

const upsertMeta = (attr, key, content) => {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
  return tag;
};

export const applyNoIndex = () => {
  if (typeof document === "undefined") return undefined;
  const existing = document.head.querySelector('meta[name="robots"]');
  const previous = existing?.getAttribute("content") || null;
  const tag = upsertMeta("name", "robots", "noindex, follow");
  return () => {
    if (previous) tag.setAttribute("content", previous);
    else tag.remove();
  };
};

export const applyProductSeo = (product, categoryLabel) => {
  if (typeof document === "undefined" || !product) return undefined;
  const meta = buildProductMeta(product);
  document.title = meta.title;
  upsertMeta("name", "description", meta.description);
  upsertMeta("property", "og:title", meta.title);
  upsertMeta("property", "og:description", meta.description);
  upsertMeta("property", "og:url", meta.url);
  upsertMeta("name", "robots", meta.robots);
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", meta.url);
  let script = document.getElementById("product-jsonld");
  if (meta.indexable) {
    if (!script) {
      script = document.createElement("script");
      script.id = "product-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(buildProductJsonLd(product, SITE_ORIGIN, categoryLabel));
  } else if (script) {
    script.remove();
  }
  return () => {
    document.title = "Chandan Kumar | Full-Stack Developer";
    document.getElementById("product-jsonld")?.remove();
  };
};
