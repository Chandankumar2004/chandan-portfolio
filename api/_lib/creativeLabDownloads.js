import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import catalogue from "../../src/lab/data/products.json" with { type: "json" };

import { createCreativeLabVerificationService, parseLocalTestProductIds } from "./creativeLabPayments.js";
import { createDownloadService } from "./downloadService.js";
import { getDownloadTokenSecret } from "./downloadTokens.js";
import { PaymentError } from "./paymentErrors.js";
import { resolvePaymentConfig, resolvePaymentMode } from "./paymentConfig.js";
import { createStorageAdapter } from "./storage.js";
import { getWebsiteConfig } from "./paymentWebsites.js";
import { validatePrivateMap } from "./githubStorage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const readPrivateMapFromEnv = (env = process.env) => {
  const raw = String(env.LAB_PRIVATE_PRODUCT_MAP || "").trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const result = validatePrivateMap(parsed);
      if (result.valid) {
        return parsed;
      }
    } catch {
      // Invalid JSON in env var; fall through to file fallback
    }
  }
  // Local development fallback: read gitignored private-product-map.json if present.
  // Production must set LAB_PRIVATE_PRODUCT_MAP (file is not deployed).
  try {
    const filePath = join(__dirname, "./private-product-map.json");
    const parsed = JSON.parse(readFileSync(filePath, "utf8"));
    const result = validatePrivateMap(parsed);
    if (result.valid) {
      return parsed;
    }
  } catch {
    // File absent or invalid — fail closed with empty map.
  }
  return {};
};

const privateMap = readPrivateMapFromEnv();

export const createCreativeLabFreeProductResolver = (env = process.env) => {
  const config = resolvePaymentConfig(env);
  const mode = config.paymentMode;
  const paymentsEnabled = config.paymentsEnabled;
  const localTestIds = parseLocalTestProductIds(env);
  return (productId) => {
    const product = catalogue.products.find((item) => item.id === productId) || null;
    if (!product || product.status !== "published") {
      throw new PaymentError("This product is not available for free download.", "PRODUCT_NOT_AVAILABLE");
    }
    const isFreeProduct = product.pricePaise === 0;
    const isLocalTestProduct = localTestIds.has(product.id);
    if (!isFreeProduct && !(paymentsEnabled === false && mode === "mock" && isLocalTestProduct)) {
      throw new PaymentError("This product is not available for free download.", "PRODUCT_NOT_AVAILABLE");
    }
    if (product.demo && !(mode === "mock" && isLocalTestProduct)) {
      throw new PaymentError("This product is not available for free download.", "PRODUCT_NOT_AVAILABLE");
    }
    return { productId: product.id, version: product.version, pricePaise: 0 };
  };
};

const resolveStorageAdapter = (env = process.env) => {
  try {
    return createStorageAdapter(env);
  } catch (error) {
    if (error.name === "StorageError") {
      throw new PaymentError("Server storage is not configured.", "CONFIG");
    }
    throw error;
  }
};

export const createCreativeLabDownloadService = (env = process.env, deps = {}) => {
  const resolvedPrivateMap = deps.privateMap !== undefined ? deps.privateMap : readPrivateMapFromEnv(env);
  return createDownloadService({
    website: getWebsiteConfig("creative-lab"),
    verificationService: deps.verificationService || createCreativeLabVerificationService(env, deps),
    storageAdapter: deps.storageAdapter || resolveStorageAdapter(env),
    privateMap: resolvedPrivateMap,
    secret: deps.secret || getDownloadTokenSecret(env),
    resolveFreeProduct: createCreativeLabFreeProductResolver(env),
    now: deps.now,
  });
};

export { privateMap as creativeLabPrivateMap };
