export const SORT_OPTIONS = ["latest", "oldest", "price-asc", "price-desc", "name-asc"];
export const PRICE_FILTERS = ["all", "free", "paid"];

export const formatPrice = (pricePaise) => {
  if (!Number.isFinite(pricePaise) || pricePaise < 0) return "Unavailable";
  if (pricePaise === 0) return "Free";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: pricePaise % 100 === 0 ? 0 : 2,
  }).format(pricePaise / 100);
};

export const isFreeProduct = (product) => product.pricePaise === 0;
export const isPreviewOnlyProduct = (product) => Boolean(product?.previewOnly);

export const isDummyProduct = (product) =>
  Boolean(product?.dummy) ||
  Boolean(product?.demo) ||
  String(product?.id || "").startsWith("demo-") ||
  String(product?.id || "").startsWith("dummy-");

const validConfiguredOptions = (product) => {
  if (Array.isArray(product?.purchaseOptions) && product.purchaseOptions.length > 0) {
    return product.purchaseOptions.filter((option) => option && Number.isInteger(option.pricePaise) && option.pricePaise >= 0);
  }
  if (Number.isInteger(product?.pricePaise) && product.pricePaise >= 0) {
    return [{ id: "download_source", label: "Download Source", pricePaise: product.pricePaise }];
  }
  return [];
};

// Pricing configuration remains readable for disabled/preview-only products so
// their displayed starting price does not depend on checkout availability.
export const getConfiguredPurchaseOptions = (product) => validConfiguredOptions(product);

export const getPurchaseOptions = (product) => {
  if (product?.purchaseDisabled || product?.previewOnly) return [];
  return validConfiguredOptions(product);
};

export const getStartingPricePaise = (product) => {
  const options = validConfiguredOptions(product);
  if (options.length === 0) return null;
  return Math.min(...options.map((option) => option.pricePaise));
};

export const getPreviewVideo = (product) => {
  const video = product?.previewVideo;
  if (typeof video === "string" && video) return { src: video, poster: product.poster || product.thumbnail || null };
  if (video && typeof video === "object" && typeof video.src === "string" && video.src) {
    return {
      src: video.src,
      poster: video.poster || product.poster || product.thumbnail || null,
      mimeType: video.mimeType || null,
      fallbackSrc: video.fallbackSrc || null,
      fallbackMimeType: video.fallbackMimeType || null,
    };
  }
  return null;
};

export const getPublishedProducts = (products) =>
  products.filter((product) => product.status === "published" && !isDummyProduct(product));

const searchableText = (product) =>
  [
    product.title,
    product.descriptionShort,
    product.descriptionFull,
    product.category,
    ...(Array.isArray(product.tags) ? product.tags : []),
    ...(Array.isArray(product.technologies) ? product.technologies : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

export const matchesSearch = (product, query) => {
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = searchableText(product);
  return tokens.every((token) => haystack.includes(token));
};

const byCreatedAt = (direction) => (a, b) => {
  const diff = new Date(a.createdAt) - new Date(b.createdAt);
  if (diff !== 0) return direction === "asc" ? diff : -diff;
  return a.slug.localeCompare(b.slug);
};

export const sortProducts = (products, sort = "latest") => {
  const sorted = [...products];
  switch (sort) {
    case "oldest":
      sorted.sort(byCreatedAt("asc"));
      break;
    case "price-asc":
      sorted.sort((a, b) => getStartingPricePaise(a) - getStartingPricePaise(b) || byCreatedAt("desc")(a, b));
      break;
    case "price-desc":
      sorted.sort((a, b) => getStartingPricePaise(b) - getStartingPricePaise(a) || byCreatedAt("desc")(a, b));
      break;
    case "name-asc":
      sorted.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case "latest":
    default:
      sorted.sort(byCreatedAt("desc"));
      break;
  }
  return sorted;
};

export const applyFilters = (products, { query = "", category = "all", price = "all", sort = "latest" } = {}) => {
  const filtered = getPublishedProducts(products).filter((product) => {
    if (category !== "all" && product.category !== category) return false;
    if (price === "free" && !isFreeProduct(product)) return false;
    if (price === "paid" && isFreeProduct(product)) return false;
    return matchesSearch(product, query);
  });
  return sortProducts(filtered, sort);
};

export const sortByLatest = (products) => sortProducts(products, "latest");

export const getProductBySlug = (products, slug) => {
  if (typeof slug !== "string" || slug.trim() === "") return null;
  return products.find((product) => product.slug === slug && product.status === "published") || null;
};

export const getRelatedProducts = (products, product, limit = 3) => {
  if (!product || limit <= 0) return [];
  const published = getPublishedProducts(products).filter((item) => item.id !== product.id);
  const sameCategory = sortByLatest(published.filter((item) => item.category === product.category));
  const others = sortByLatest(published.filter((item) => item.category !== product.category));
  return [...sameCategory, ...others].slice(0, limit);
};

export const withCategoryLabels = (products, categories) => {
  const labels = new Map(categories.map((category) => [category.id, category.label]));
  return products.map((product) => ({
    ...product,
    categoryLabel: labels.get(product.category) || product.category,
  }));
};
