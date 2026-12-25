import { createHash } from "node:crypto";

import catalogue from "../../src/lab/data/products.json" with { type: "json" };

import { PaymentError } from "./paymentErrors.js";
import { createVerificationServiceForWebsite } from "./paymentVerification.js";
import { resolvePaymentConfig } from "./paymentConfig.js";
import { createPaymentServiceForWebsite } from "./paymentService.js";
import { createPurchaseRecoveryServiceForWebsite } from "./purchaseRecovery.js";
import { getPurchaseProofSecret, issuePurchaseProof, issueRecoveryProof, issueShareGiftProof } from "./purchaseProof.js";
import { isChristmasPreviewSandboxEnabled } from "./previewSandbox.js";

export const parseLocalTestProductIds = (env = process.env) => {
  const values = new Set();
  const addList = (raw) => {
    String(raw || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .forEach((item) => values.add(item));
  };
  addList(env.LAB_LOCAL_TEST_PRODUCTS);
  addList(env.LAB_LOCAL_TEST_PRODUCT_ID);
  return values;
};

const findCatalogueProduct = (productId) => catalogue.products.find((product) => product.id === productId) || null;

const getProductOptions = (product) => {
  if (product.purchaseOptions && product.purchaseOptions.length > 0) {
    return product.purchaseOptions;
  }
  // Legacy single-price product: map to download_source
  return [{
    id: "download_source",
    label: "Download Source",
    description: "Complete source code ZIP",
    pricePaise: product.pricePaise,
    features: ["Full source ZIP", "Editable config", "Local assets", "Documentation"],
  }];
};

const getOptionPrice = (product, optionId) => {
  const options = getProductOptions(product);
  const option = options.find((o) => o.id === optionId);
  return option?.pricePaise ?? product.pricePaise;
};

const getProductSummary = (productId) => {
  const product = findCatalogueProduct(productId);
  if (!product) return null;
  return { id: product.id, title: product.title, version: product.version, pricePaise: product.pricePaise };
};

const hashPersonalization = (data) => {
  if (!data) return "none";
  const str = `${data.recipientName||""}|${data.senderName||""}|${data.message||""}|${data.colorPreset||""}|${data.theme||"classic"}|${data.musicTrack||"auto"}`;
  return createHash("sha256").update(str).digest("hex").slice(0, 16);
};

export const createCreativeLabProductResolver = (env = process.env) => {
  const config = resolvePaymentConfig(env);
  const mode = config.paymentMode;
  const paymentsEnabled = config.paymentsEnabled;
  const localTestIds = parseLocalTestProductIds(env);
  return (productId, purchaseOption = "download_source") => {
    const product = findCatalogueProduct(productId);
    if (!product || product.status !== "published") {
      throw new PaymentError("Product not found.", "NOT_FOUND");
    }
    if (product.demo && !(mode === "mock" && localTestIds.has(product.id))) {
      throw new PaymentError("This product is not available for purchase.", "PRODUCT_NOT_AVAILABLE");
    }
    // Preview-only products may carry their future entitlement matrix in the
    // catalogue, but they remain unavailable until their delivery phase is
    // explicitly enabled. This is enforced server-side even if a client posts
    // a valid-looking option and amount.
    const previewChristmasEnabled = product.id === "christmas-magic-3d" && isChristmasPreviewSandboxEnabled(env, product.id);
    if (product.purchaseDisabled && !previewChristmasEnabled) {
      throw new PaymentError("This product is not available for purchase.", "PRODUCT_NOT_AVAILABLE");
    }
    // When payments are disabled (development free access), only allow local test products
    if (!paymentsEnabled) {
      if (!localTestIds.has(product.id)) {
        throw new PaymentError("Free access not authorized for this product.", "PRODUCT_NOT_AVAILABLE");
      }
    }
    const options = getProductOptions(product);
    const option = options.find((o) => o.id === purchaseOption);
    if (!option) {
      throw new PaymentError("Invalid purchase option.", "PRICE_MISMATCH");
    }
    return {
      productId: product.id,
      title: product.title,
      version: product.version,
      pricePaise: option.pricePaise,
      purchaseOption,
    };
  };
};

export const createCreativeLabPaymentService = (env = process.env, deps = {}) => {
  const resolver = (productId, purchaseOption) => createCreativeLabProductResolver(env)(productId, purchaseOption);
  const baseService = createPaymentServiceForWebsite(env, "creative-lab", resolver, deps);

  const originalCreateOrder = baseService.createOrder.bind(baseService);
  baseService.createOrder = async ({ productId, customer, idempotencyKey, clientAmountPaise, purchaseOption = "download_source", personalization, legalConsent }) => {
    const product = findCatalogueProduct(productId);
    if (!product || product.status !== "published") {
      throw new PaymentError("Product not found.", "NOT_FOUND");
    }
    const serverAmountPaise = getOptionPrice(product, purchaseOption);
    if (clientAmountPaise !== undefined && clientAmountPaise !== null) {
      if (!Number.isInteger(clientAmountPaise) || clientAmountPaise !== serverAmountPaise) {
        throw new PaymentError("Amount mismatch — server price is authoritative.", "PRICE_MISMATCH");
      }
    }
    const order = await originalCreateOrder({
      productId,
      customer,
      idempotencyKey,
      clientAmountPaise: serverAmountPaise,
      purchaseOption,
      personalization,
      legalConsent,
    });

    return {
      ...order,
      purchaseOption,
      personalization,
      personalizationHash: hashPersonalization(personalization),
    };
  };

  return baseService;
};

const validateCreativeLabBinding = ({ productId, version }) => {
  const product = findCatalogueProduct(productId);
  if (!product || product.status === "draft") return false;
  return /^\d+\.\d+\.\d+$/.test(String(version || ""));
};

export const createCreativeLabVerificationService = (env = process.env, deps = {}) =>
  createVerificationServiceForWebsite(env, "creative-lab", {
    ...deps,
    validateBinding: validateCreativeLabBinding,
  });

export const createCreativeLabRecoveryService = (env = process.env, deps = {}) => {
  const verificationService = deps.verificationService || createCreativeLabVerificationService(env, deps);
  return createPurchaseRecoveryServiceForWebsite(env, "creative-lab", { ...deps, verificationService });
};

export { getProductSummary };
