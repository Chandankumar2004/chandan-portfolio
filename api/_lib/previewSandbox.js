import { PaymentError } from "./paymentErrors.js";

const CHRISTMAS_ID = "christmas-magic-3d";
const TRUE = new Set(["true", "1", "yes", "on"]);

const isTrue = (value) => TRUE.has(String(value || "").trim().toLowerCase());
const isHttpsOrigin = (value) => {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
};
const trustedOriginIncludes = (env) => {
  const origin = String(env.SITE_ORIGIN || "").trim();
  return String(env.LAB_TRUSTED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === origin);
};

const localChristmasMockEnabled = (env, productId) => {
  if (productId !== CHRISTMAS_ID) return false;
  if (String(env.VERCEL_ENV || "").trim() !== "") return false;
  if (String(env.NODE_ENV || "").trim().toLowerCase() === "production") return false;
  if (!isTrue(env.LAB_LOCAL_CHRISTMAS_MOCK_ENABLED)) return false;
  if (String(env.LAB_PAYMENT_MODE || "").trim().toLowerCase() !== "mock") return false;
  if (isTrue(env.LAB_PAYMENTS_ENABLED)) return false;
  const localProducts = String(env.LAB_LOCAL_TEST_PRODUCTS || env.LAB_LOCAL_TEST_PRODUCT_ID || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return localProducts.includes(CHRISTMAS_ID);
};

export const getPreviewSandboxFailure = (env = process.env, productId = CHRISTMAS_ID) => {
  if (productId !== CHRISTMAS_ID) return "PRODUCT_NOT_ALLOWED";
  if (localChristmasMockEnabled(env, productId)) return null;
  if (String(env.VERCEL_ENV || "").trim().toLowerCase() !== "preview") return "PREVIEW_ENV_REQUIRED";
  if (!isTrue(env.LAB_PREVIEW_CHRISTMAS_SANDBOX_ENABLED)) return "PREVIEW_FLAG_REQUIRED";
  if (String(env.CASHFREE_ENV || "").trim().toLowerCase() !== "sandbox") return "SANDBOX_REQUIRED";
  if (String(env.LAB_PAYMENT_MODE || "").trim().toLowerCase() !== "cashfree") return "CASHFREE_MODE_REQUIRED";
  if (!isTrue(env.LAB_PAYMENTS_ENABLED)) return "PAYMENTS_MUST_BE_ENABLED";
  if (String(env.CASHFREE_API_VERSION || "2026-01-01").trim() !== "2026-01-01") return "API_VERSION_INVALID";
  if (String(env.CASHFREE_CLIENT_ID || "").trim() === "" || String(env.CASHFREE_CLIENT_SECRET || "").trim() === "") return "CASHFREE_CREDENTIALS_REQUIRED";
  if (String(env.PURCHASE_PROOF_SECRET || "").trim() === "" || String(env.DOWNLOAD_TOKEN_SECRET || "").trim() === "") return "PREVIEW_SECRETS_REQUIRED";
  if (!isHttpsOrigin(env.SITE_ORIGIN)) return "HTTPS_PREVIEW_ORIGIN_REQUIRED";
  if (String(env.SITE_ORIGIN).trim().includes("localhost") || String(env.SITE_ORIGIN).trim().includes("127.0.0.1")) return "PUBLIC_PREVIEW_ORIGIN_REQUIRED";
  if (!trustedOriginIncludes(env)) return "TRUSTED_PREVIEW_ORIGIN_REQUIRED";
  return null;
};

export const isChristmasPreviewSandboxEnabled = (env = process.env, productId = CHRISTMAS_ID) =>
  getPreviewSandboxFailure(env, productId) === null;

export { localChristmasMockEnabled };

export const assertChristmasPreviewSandbox = (env = process.env, productId = CHRISTMAS_ID) => {
  const failure = getPreviewSandboxFailure(env, productId);
  if (failure) throw new PaymentError("Christmas sandbox checkout is unavailable in this environment.", "PRODUCT_NOT_AVAILABLE");
  return true;
};
