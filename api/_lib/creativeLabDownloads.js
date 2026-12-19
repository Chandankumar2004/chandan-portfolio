import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createCreativeLabVerificationService, parseLocalTestProductIds } from "./creativeLabPayments.js";
import { createDownloadService } from "./downloadService.js";
import { getDownloadTokenSecret } from "./downloadTokens.js";
import { PaymentError } from "./paymentErrors.js";
import { resolvePaymentConfig, resolvePaymentMode } from "./paymentConfig.js";
import { createStorageAdapter } from "./storage.js";
import { getWebsiteConfig } from "./paymentWebsites.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
function findRepoRoot(startDir) {
  let current = startDir;
  for (let i = 0; i < 10; i++) {
    const marker = join(current, "src/lab/data/products.json");
    try {
      readFileSync(marker, "utf8");
      return current;
    } catch {
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  throw new Error("Could not find repo root from " + startDir);
}
const repoRoot = findRepoRoot(__dirname);
let privateMap = {};
try {
  privateMap = JSON.parse(readFileSync(join(__dirname, "./private-product-map.json"), "utf8"));
} catch {
  // private-product-map.json is gitignored and must be created on the production server.
  // Fail closed: no downloadable products available until mapping is configured.
  privateMap = {};
}
const catalogue = JSON.parse(readFileSync(join(repoRoot, "src/lab/data/products.json"), "utf8"));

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
    // Allow free download if product is free (pricePaise === 0) OR if payments are disabled and product is a local test product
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

export const createCreativeLabDownloadService = (env = process.env, deps = {}) =>
  createDownloadService({
    website: getWebsiteConfig("creative-lab"),
    verificationService: deps.verificationService || createCreativeLabVerificationService(env, deps),
    storageAdapter: deps.storageAdapter || createStorageAdapter(env),
    privateMap: deps.privateMap || privateMap,
    secret: deps.secret || getDownloadTokenSecret(env),
    resolveFreeProduct: createCreativeLabFreeProductResolver(env),
    now: deps.now,
  });

export { privateMap as creativeLabPrivateMap };
