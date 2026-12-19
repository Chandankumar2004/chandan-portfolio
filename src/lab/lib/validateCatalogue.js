const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const IMAGE_EXTENSIONS = /\.(webp|png|jpe?g|svg|avif)$/i;
const FORBIDDEN_KEY_PATTERN = /zip|github|secret|token|password|apikey|api_key/i;
const STATUSES = ["draft", "published", "archived"];

const REQUIRED_FIELDS = [
  "id",
  "slug",
  "title",
  "descriptionShort",
  "descriptionFull",
  "category",
  "tags",
  "pricePaise",
  "thumbnail",
  "gallery",
  "technologies",
  "previewUrl",
  "version",
  "featured",
  "status",
  "demo",
  "createdAt",
  "updatedAt",
  "license",
];

const isSafeLocalImagePath = (value) => {
  if (typeof value !== "string") return false;
  return (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("..") &&
    !value.includes("\\") &&
    !value.includes(":") &&
    IMAGE_EXTENSIONS.test(value)
  );
};

const isSafePreviewUrl = (value) => {
  if (value === null) return true;
  if (typeof value !== "string" || value.trim() === "") return false;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..") && !value.includes("\\") && /^\/[a-z0-9\-/]*$/i.test(value);
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
};

const parseDateStrict = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value ? date : null;
};

export const validateCatalogue = (catalogue) => {
  const errors = [];

  if (!catalogue || typeof catalogue !== "object") {
    return { valid: false, errors: ["Catalogue must be an object with categories and products."] };
  }
  if (!Array.isArray(catalogue.categories) || catalogue.categories.length === 0) {
    errors.push("catalogue.categories must be a non-empty array.");
  }
  if (!Array.isArray(catalogue.products) || catalogue.products.length === 0) {
    errors.push("catalogue.products must be a non-empty array.");
  }
  if (errors.length > 0) return { valid: false, errors };

  const categoryIds = new Set();
  catalogue.categories.forEach((category, index) => {
    const where = `categories[${index}]`;
    if (!category || typeof category !== "object") {
      errors.push(`${where} must be an object.`);
      return;
    }
    if (typeof category.id !== "string" || !SLUG_PATTERN.test(category.id)) {
      errors.push(`${where}.id must be a slug (a-z, 0-9, hyphens).`);
    } else if (categoryIds.has(category.id)) {
      errors.push(`${where}.id "${category.id}" is duplicated.`);
    }
    categoryIds.add(category.id);
    if (typeof category.label !== "string" || category.label.trim() === "") {
      errors.push(`${where}.label is required.`);
    }
  });

  const seenIds = new Set();
  const seenSlugs = new Set();

  catalogue.products.forEach((product, index) => {
    const where = `products[${index}]${product?.slug ? ` (${product.slug})` : ""}`;
    if (!product || typeof product !== "object") {
      errors.push(`${where} must be an object.`);
      return;
    }

    Object.keys(product).forEach((key) => {
      if (FORBIDDEN_KEY_PATTERN.test(key)) {
        errors.push(`${where} has forbidden public key "${key}" — private mappings/secrets must never be in the public catalogue.`);
      }
    });

    REQUIRED_FIELDS.forEach((field) => {
      if (!(field in product)) errors.push(`${where} is missing required field "${field}".`);
    });

    if (typeof product.id !== "string" || !SLUG_PATTERN.test(product.id)) {
      errors.push(`${where}.id must be a slug (a-z, 0-9, hyphens).`);
    } else if (seenIds.has(product.id.toLowerCase())) {
      errors.push(`${where}.id "${product.id}" is duplicated.`);
    }
    seenIds.add(String(product.id).toLowerCase());

    if (typeof product.slug !== "string" || !SLUG_PATTERN.test(product.slug)) {
      errors.push(`${where}.slug must be a slug (a-z, 0-9, hyphens).`);
    } else if (seenSlugs.has(product.slug.toLowerCase())) {
      errors.push(`${where}.slug "${product.slug}" is duplicated.`);
    }
    seenSlugs.add(String(product.slug).toLowerCase());

    ["title", "descriptionShort", "descriptionFull", "version", "license"].forEach((field) => {
      if (typeof product[field] !== "string" || product[field].trim() === "") {
        errors.push(`${where}.${field} must be a non-empty string.`);
      }
    });

    if (typeof product.category !== "string" || !categoryIds.has(product.category)) {
      errors.push(`${where}.category "${product.category}" is not a defined category.`);
    }

    if (!Array.isArray(product.tags) || product.tags.some((tag) => typeof tag !== "string")) {
      errors.push(`${where}.tags must be an array of strings.`);
    }

    if (!Number.isInteger(product.pricePaise) || product.pricePaise < 0) {
      errors.push(`${where}.pricePaise must be a non-negative integer (paise).`);
    }

    if (product.thumbnail !== null && !isSafeLocalImagePath(product.thumbnail)) {
      errors.push(`${where}.thumbnail must be null or a safe local image path like /lab/name.webp.`);
    }

    if (!Array.isArray(product.gallery) || product.gallery.some((image) => !isSafeLocalImagePath(image))) {
      errors.push(`${where}.gallery must be an array of safe local image paths.`);
    }

    if (!Array.isArray(product.technologies) || product.technologies.length === 0 || product.technologies.some((tech) => typeof tech !== "string" || tech.trim() === "")) {
      errors.push(`${where}.technologies must be a non-empty array of strings.`);
    }

    if ("previewUrl" in product && !isSafePreviewUrl(product.previewUrl)) {
      errors.push(`${where}.previewUrl must be null, a safe internal path, or an https URL.`);
    }

    if ("poster" in product && product.poster !== null && !isSafeLocalImagePath(product.poster)) {
      errors.push(`${where}.poster must be null or a safe local image path.`);
    }

    if ("previewVideo" in product && product.previewVideo !== null) {
      const video = product.previewVideo;
      const isSafeVideoPath = (value) =>
        typeof value === "string" &&
        value.startsWith("/") &&
        !value.startsWith("//") &&
        !value.includes("..") &&
        !value.includes("\\") &&
        !value.includes(":") &&
        /\.(mp4|webm)$/i.test(value);
      if (typeof video === "string") {
        if (!isSafeVideoPath(video)) errors.push(`${where}.previewVideo must be a safe local .mp4/.webm path.`);
      } else if (video && typeof video === "object") {
        if (!isSafeVideoPath(video.src)) errors.push(`${where}.previewVideo.src must be a safe local .mp4/.webm path.`);
        if (video.poster != null && !isSafeLocalImagePath(video.poster)) errors.push(`${where}.previewVideo.poster must be a safe local image path.`);
        if (video.fallbackSrc != null && !isSafeVideoPath(video.fallbackSrc)) errors.push(`${where}.previewVideo.fallbackSrc must be a safe local .mp4/.webm path.`);
        if (video.mimeType != null && !["video/mp4", "video/webm"].includes(video.mimeType)) errors.push(`${where}.previewVideo.mimeType must be video/mp4 or video/webm.`);
        if (video.fallbackMimeType != null && !["video/mp4", "video/webm"].includes(video.fallbackMimeType)) errors.push(`${where}.previewVideo.fallbackMimeType must be video/mp4 or video/webm.`);
      } else {
        errors.push(`${where}.previewVideo must be null, a path string, or an object with src.`);
      }
    }

    if (typeof product.featured !== "boolean") errors.push(`${where}.featured must be a boolean.`);
    if (typeof product.demo !== "boolean") errors.push(`${where}.demo must be a boolean.`);
    if (!STATUSES.includes(product.status)) {
      errors.push(`${where}.status must be one of: ${STATUSES.join(", ")}.`);
    }

    const created = parseDateStrict(product.createdAt);
    const updated = parseDateStrict(product.updatedAt);
    if (!created) errors.push(`${where}.createdAt must be a valid YYYY-MM-DD date.`);
    if (!updated) errors.push(`${where}.updatedAt must be a valid YYYY-MM-DD date.`);
    if (created && updated && updated < created) {
      errors.push(`${where}.updatedAt must not be before createdAt.`);
    }
  });

  return { valid: errors.length === 0, errors };
};
