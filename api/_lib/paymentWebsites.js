import { PaymentError } from "./paymentErrors.js";
import { isProductionEnv } from "./localStorage.js";
import { assertChristmasPreviewSandbox } from "./previewSandbox.js";

export const WEBSITES = {
  "creative-lab": {
    id: "creative-lab",
    name: "Creative Lab",
    orderPrefix: "CL",
    returnPath: "/lab/return",
    sourceTag: "creative-lab",
  },
};

export const getWebsiteConfig = (websiteId) => {
  const website = WEBSITES[websiteId];
  if (!website) {
    throw new PaymentError("Unknown website.", "CONFIG");
  }
  return website;
};

const normalizeOrigin = (value) => {
  if (!value) return null;
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  return url.origin;
};

export const getTrustedOrigins = (env = process.env, website) => {
  void website;
  const origins = [];
  const configured = normalizeOrigin(env.SITE_ORIGIN);
  if (configured) origins.push(configured);
  const extra = String(env.LAB_TRUSTED_ORIGINS || "");
  extra.split(",").forEach((item) => {
    const origin = normalizeOrigin(item);
    if (origin) origins.push(origin);
  });
  const production = env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
  if (!production) {
    origins.push("http://localhost:5173", "http://127.0.0.1:5173");
  }
  return [...new Set(origins)];
};

export const resolveCanonicalOrigin = (env = process.env) => {
  const configured = normalizeOrigin(env.SITE_ORIGIN);
  if (configured) return configured;
  const production = env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
  if (!production) return "http://localhost:5173";
  throw new PaymentError("SITE_ORIGIN is not configured.", "CONFIG");
};

export const buildReturnUrl = (website, orderId, env = process.env, productId = null) => {
  if (!/^[A-Za-z0-9_-]{3,45}$/.test(String(orderId || ""))) {
    throw new PaymentError("Invalid order ID.", "VALIDATION");
  }
  if (String(env.VERCEL_ENV || "").toLowerCase() === "preview" && productId === "christmas-magic-3d") {
    assertChristmasPreviewSandbox(env, productId);
  }
  const origin = resolveCanonicalOrigin(env);
  return `${origin}${website.returnPath}?order_id=${encodeURIComponent(orderId)}`;
};

export const buildWebhookUrl = (env = process.env, productId = null) => {
  const preview = String(env.VERCEL_ENV || "").toLowerCase() === "preview";
  if (preview && productId === "christmas-magic-3d") {
    assertChristmasPreviewSandbox(env, productId);
  } else if (preview || !isProductionEnv(env)) {
    return null;
  }
  let origin;
  try {
    origin = resolveCanonicalOrigin(env);
  } catch {
    return null;
  }
  if (origin.startsWith("http://")) return null;
  return `${origin}/api/lab/webhook`;
};

export const assertTrustedOriginHeader = (originHeader, trustedOrigins, env = process.env) => {
  if (originHeader === undefined || originHeader === null || originHeader === "") return;
  const origin = normalizeOrigin(originHeader);
  if (!origin || !trustedOrigins.includes(origin)) {
    const production = env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
    const isLocalDevOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (production || !isLocalDevOrigin) {
      throw new PaymentError("Untrusted request origin.", "FORBIDDEN");
    }
  }
};
