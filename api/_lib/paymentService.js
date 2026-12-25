import { createHash } from "node:crypto";

import { createCashfreePaymentAdapter } from "./cashfreePaymentAdapter.js";
import { defaultMockAdapter } from "./mockPaymentAdapter.js";
import { getCashfreeConfig, resolvePaymentConfig } from "./paymentConfig.js";
import { PaymentError } from "./paymentErrors.js";
import { getPurchaseProofSecret, issuePurchaseProof, issueRecoveryProof, issueShareGiftProof, verifyPurchaseProof } from "./purchaseProof.js";
import { DEFAULT_ORDER_TTL_MS, generateOrderId } from "./paymentOrders.js";
import { buildReturnUrl, buildWebhookUrl, getWebsiteConfig } from "./paymentWebsites.js";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

const fingerprintFor = ({ websiteId, product, customerEmail, purchaseOption }) =>
  createHash("sha256")
    .update([websiteId, product.productId, product.version, String(product.pricePaise), String(purchaseOption || "download_source"), String(customerEmail || "").toLowerCase()].join("|"))
    .digest("hex");

const toPublicOrder = (record) => ({
  orderId: record.orderId,
  websiteId: record.websiteId,
  productId: record.productId,
  version: record.version,
  amountPaise: record.amountPaise,
  currency: record.currency,
  purchaseOption: record.purchaseOption || "download_source",
  status: record.status,
  createdAt: record.createdAt || null,
  expiresAt: record.expiresAt || null,
});

const issueProofs = async ({ record, purchaseProofSecret, now, website, mode, paymentsEnabled }) => {
  // Purchase proofs are issued as binding tokens at order creation; download
  // entitlement is still gated on verified payment at verification time.
  if (!purchaseProofSecret) {
    return { purchaseProof: null, recoveryProof: null, shareProof: null };
  }
  const proofBinding = {
    websiteId: record.websiteId,
    orderId: record.orderId,
    productId: record.productId,
    version: record.version,
    amountPaise: record.amountPaise,
    currency: record.currency || "INR",
    purchaseOption: record.purchaseOption,
    personalizationHash: record.personalizationHash || "none",
    personalization: record.personalization || undefined,
  };
  let purchaseProof = null;
  let recoveryProof = null;
  let shareProof = null;
  if (record.purchaseOption === "download_source") {
    purchaseProof = issuePurchaseProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
    recoveryProof = issueRecoveryProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
  } else if (record.purchaseOption === "share_gift") {
    // Share entitlement is issued only after payment is verified. A pending
    // order must not yield a usable share proof.
    if (record.status === "paid") {
      shareProof = issueShareGiftProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
    }
    recoveryProof = issueRecoveryProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
  } else if (record.purchaseOption === "download_video") {
    purchaseProof = issuePurchaseProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
    recoveryProof = issueRecoveryProof({ secret: purchaseProofSecret, now, binding: proofBinding }).purchaseProof;
  }
  return { purchaseProof, recoveryProof, shareProof };
};

export const createPaymentService = ({ adapter, mode, website, resolveProduct, paymentsEnabled = false, env = process.env, now = () => new Date(), ttlMs = DEFAULT_ORDER_TTL_MS, purchaseProofSecret = null }) => {
  return {
    mode,
    website,

    async createOrder({ productId, customer, idempotencyKey, clientAmountPaise, returnUrl, purchaseOption = "download_source", personalization, legalConsent }) {
      if (typeof idempotencyKey !== "string" || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
        throw new PaymentError("Invalid idempotency key.", "VALIDATION");
      }
      const product = resolveProduct(productId, purchaseOption);
      if (!product || product.pricePaise === 0) {
        throw new PaymentError("This product cannot be purchased through checkout.", "FREE_PRODUCT");
      }
      if (!Number.isInteger(product.pricePaise) || product.pricePaise < 100) {
        throw new PaymentError("Invalid product price.", "CONFIG");
      }
      if (clientAmountPaise !== undefined && clientAmountPaise !== null) {
        if (!Number.isInteger(clientAmountPaise) || clientAmountPaise !== product.pricePaise) {
          throw new PaymentError("Submitted amount does not match the catalogue price.", "PRICE_MISMATCH");
        }
      }

      const fingerprint = fingerprintFor({ websiteId: website.id, product, customerEmail: customer?.email, purchaseOption });
      if (adapter.findByIdempotencyKey) {
        const existing = adapter.findByIdempotencyKey(website.id, idempotencyKey);
        if (existing) {
          if (existing.idempotencyFingerprint !== fingerprint) {
            throw new PaymentError("This submission conflicts with an earlier order.", "IDEMPOTENCY_CONFLICT");
          }
          const { purchaseProof, recoveryProof, shareProof } = await issueProofs({ record: existing, purchaseProofSecret, now, website, mode, paymentsEnabled });
          return { ...toPublicOrder(existing), duplicate: true, accessToken: null, purchaseProof, recoveryProof, shareProof, checkout: { type: mode } };
        }
      }

      const createdAt = now();
      const orderId = generateOrderId(website.orderPrefix, { now });
      const order = {
        orderId,
        websiteId: website.id,
        productId: product.productId,
        version: product.version,
        amountPaise: product.pricePaise,
        currency: "INR",
        purchaseOption,
        personalization,
        legalConsent: legalConsent || null,
        personalizationHash: product.personalizationHash || "none",
        expiresAt: new Date(createdAt.getTime() + ttlMs).toISOString(),
      };
      const trustedReturnUrl = returnUrl || buildReturnUrl(website, orderId, env, product.productId);
      const result = await adapter.createPayment({
        order,
        customer: {
          name: customer.name,
          email: customer.email,
          phone: customer.phone || undefined,
        },
        returnUrl: trustedReturnUrl,
        notifyUrl: buildWebhookUrl(env, product.productId),
        website,
        product,
        idempotencyKey,
        fingerprint,
      });
      const { purchaseProof, recoveryProof, shareProof } = await issueProofs({ record: result.record, purchaseProofSecret, now, website, mode, paymentsEnabled });
      return {
        ...toPublicOrder(result.record),
        duplicate: false,
        accessToken: result.accessToken || null,
        purchaseProof,
        recoveryProof,
        shareProof,
        checkout: result.checkout,
      };
    },

    async getStatus({ orderId, accessToken, purchaseProof = "" }) {
      if (typeof orderId !== "string" || orderId.length < 3 || orderId.length > 45) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
      if (mode === "cashfree") {
        if (!purchaseProofSecret || !purchaseProof) {
          throw new PaymentError("Purchase authorization is required.", "FORBIDDEN");
        }
        verifyPurchaseProof({ secret: purchaseProofSecret, purchaseProof, websiteId: website.id, orderId, now });
      }
      const record = await adapter.getOrder(orderId);
      if (!record) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
      if (mode === "mock") {
        if (record.websiteId !== website.id) {
          throw new PaymentError("Order not found.", "NOT_FOUND");
        }
        if (!adapter.verifyAccessToken(record, accessToken)) {
          throw new PaymentError("Access to this order is not allowed.", "FORBIDDEN");
        }
        return toPublicOrder(record);
      }
      if (record.tags && record.tags.website_id && record.tags.website_id !== website.id) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
      return {
        orderId: record.orderId,
        websiteId: website.id,
        productId: record.tags?.product_id || null,
        version: record.tags?.product_version || null,
        amountPaise: record.amountPaise,
        currency: record.currency,
        purchaseOption: record.purchaseOption || "download_source",
        status: record.status,
        createdAt: null,
        expiresAt: null,
      };
    },

    async simulate({ orderId, accessToken, outcome }) {
      if (mode !== "mock") {
        throw new PaymentError("Payment simulation is disabled.", "MOCK_DISABLED");
      }
      if (paymentsEnabled) {
        throw new PaymentError("Payment simulation is not allowed when payments are enabled.", "MOCK_DISABLED");
      }
      const record = adapter.getOrder(orderId);
      if (!record || record.websiteId !== website.id) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
      if (!adapter.verifyAccessToken(record, accessToken)) {
        throw new PaymentError("Access to this order is not allowed.", "FORBIDDEN");
      }
      const simulatedRecord = adapter.simulate(record, outcome);
      const { purchaseProof, recoveryProof, shareProof } = await issueProofs({ record: simulatedRecord, purchaseProofSecret, now, website, mode, paymentsEnabled });
      return {
        ...toPublicOrder(simulatedRecord),
        purchaseProof,
        recoveryProof,
        shareProof,
      };
    },
  };
};

export const createPaymentServiceForWebsite = (env, websiteId, resolveProduct, deps = {}) => {
  const website = getWebsiteConfig(websiteId);
  const paymentConfig = resolvePaymentConfig(env);
  const mode = paymentConfig.paymentMode;
  const purchaseProofSecret = getPurchaseProofSecret(env);
  if (mode === "mock") {
    if (paymentConfig.isProduction) {
      throw new PaymentError("Mock payments are disabled in production.", "CONFIG");
    }
    return createPaymentService({
      adapter: deps.mockAdapter || defaultMockAdapter,
      mode,
      website,
      resolveProduct,
      env,
      now: deps.now,
      ttlMs: deps.ttlMs,
      paymentsEnabled: paymentConfig.paymentsEnabled,
      purchaseProofSecret,
    });
  }
  const config = getCashfreeConfig(env);
  const adapter = createCashfreePaymentAdapter({ config, fetchImpl: deps.fetchImpl });
  return createPaymentService({
    adapter,
    mode,
    website,
    resolveProduct,
    env,
    now: deps.now,
    ttlMs: deps.ttlMs,
    paymentsEnabled: paymentConfig.paymentsEnabled,
    purchaseProofSecret,
  });
};
