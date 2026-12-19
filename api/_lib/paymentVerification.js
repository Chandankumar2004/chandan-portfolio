import { createCashfreePaymentAdapter } from "./cashfreePaymentAdapter.js";
import { getCashfreeConfig, resolvePaymentConfig } from "./paymentConfig.js";
import { PaymentError } from "./paymentErrors.js";
import { defaultMockAdapter } from "./mockPaymentAdapter.js";
import { getWebsiteConfig } from "./paymentWebsites.js";
import { getPurchaseProofSecret, verifyPurchaseProof } from "./purchaseProof.js";

export const VERIFY_REASONS = {
  PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
  ORDER_PENDING: "ORDER_PENDING",
  ORDER_FAILED: "ORDER_FAILED",
  ORDER_CANCELLED: "ORDER_CANCELLED",
  ORDER_EXPIRED: "ORDER_EXPIRED",
  REFUNDED: "REFUNDED",
  REFUND_PENDING: "REFUND_PENDING",
  PAYMENT_NOT_CONFIRMED: "PAYMENT_NOT_CONFIRMED",
  AMOUNT_MISMATCH: "AMOUNT_MISMATCH",
  CURRENCY_MISMATCH: "CURRENCY_MISMATCH",
  BINDING_MISSING: "BINDING_MISSING",
  PRODUCT_MISMATCH: "PRODUCT_MISMATCH",
  INVALID_GATEWAY_RESPONSE: "INVALID_GATEWAY_RESPONSE",
  GATEWAY_UNAVAILABLE: "GATEWAY_UNAVAILABLE",
  GATEWAY_TIMEOUT: "GATEWAY_TIMEOUT",
  ORDER_NOT_FOUND: "ORDER_NOT_FOUND",
};

const outcome = ({ status, reason, retryable = false, summary = {} }) => {
  const isDownloadOption = summary.purchaseOption === "download_video" || summary.purchaseOption === "download_source";
  return {
    status,
    verified: status === "verified",
    downloadEligible: status === "verified" && isDownloadOption,
    reason,
    retryable,
    orderId: summary.orderId || null,
    websiteId: summary.websiteId || null,
    productId: summary.productId || null,
    version: summary.version || null,
    amountPaise: summary.amountPaise ?? null,
    currency: summary.currency || null,
    purchaseOption: summary.purchaseOption || null,
    personalization: summary.personalization || null,
  };
};

const gatewayFailureOutcome = (error, summary) => {
  if (error instanceof PaymentError && error.code === "TIMEOUT") {
    return outcome({ status: "unverified", reason: VERIFY_REASONS.GATEWAY_TIMEOUT, retryable: true, summary });
  }
  if (error instanceof PaymentError && error.code === "UPSTREAM") {
    // An HTTP 404 is an authoritative "order not found" (non-retryable). Any
    // other upstream failure (5xx, 429, network) is a transient gateway outage.
    if (error.httpStatus === 404) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.ORDER_NOT_FOUND, retryable: false, summary });
    }
    return outcome({ status: "unverified", reason: VERIFY_REASONS.GATEWAY_UNAVAILABLE, retryable: true, summary });
  }
  throw error;
};

export const createPaymentVerificationService = ({ adapter, mode, website, validateBinding, purchaseProofSecret = null, now }) => {
  const verifyMock = ({ orderId, accessToken, purchaseProof = "", source }) => {
    const record = adapter.getOrder(orderId);
    if (!record || record.websiteId !== website.id) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    if (source !== "webhook" && source !== "download" && source !== "recovery" && !adapter.verifyAccessToken(record, accessToken)) {
      let proofOk = false;
      if (purchaseProofSecret && purchaseProof && record.status === "paid") {
        try {
          const proofPayload = verifyPurchaseProof({ secret: purchaseProofSecret, purchaseProof, websiteId: website.id, orderId, now });
          proofOk =
            proofPayload.productId === record.productId &&
            proofPayload.version === record.version &&
            proofPayload.amountPaise === record.amountPaise;
        } catch {
          proofOk = false;
        }
      }
      if (!proofOk) {
        throw new PaymentError("Access to this order is not allowed.", "FORBIDDEN");
      }
    }
    const summary = {
      orderId: record.orderId,
      websiteId: record.websiteId,
      productId: record.productId,
      version: record.version,
      amountPaise: record.amountPaise,
      currency: record.currency,
      purchaseOption: record.purchaseOption || "download_source",
      personalization: record.personalization || null,
    };
    if (record.refunded) {
      return outcome({ status: "refunded", reason: VERIFY_REASONS.REFUNDED, summary });
    }
    switch (record.status) {
      case "paid":
        return outcome({ status: "verified", reason: VERIFY_REASONS.PAYMENT_VERIFIED, summary });
      case "pending":
        return outcome({ status: "pending", reason: VERIFY_REASONS.ORDER_PENDING, retryable: true, summary });
      case "failed":
        return outcome({ status: "failed", reason: VERIFY_REASONS.ORDER_FAILED, summary });
      case "cancelled":
        return outcome({ status: "cancelled", reason: VERIFY_REASONS.ORDER_CANCELLED, summary });
      case "expired":
        return outcome({ status: "expired", reason: VERIFY_REASONS.ORDER_EXPIRED, summary });
      default:
        return outcome({ status: "unverified", reason: VERIFY_REASONS.INVALID_GATEWAY_RESPONSE, summary });
    }
  };

  const verifyCashfree = async ({ orderId, purchaseProof = "", source = "customer" }) => {
    let proofPayload = null;
    if (source !== "webhook" && source !== "download" && source !== "recovery") {
      if (!purchaseProofSecret || !purchaseProof) {
        throw new PaymentError("Purchase authorization is required.", "FORBIDDEN");
      }
      // Get order first to know expected purchaseOption
      let order;
      try {
        order = await adapter.getOrder(orderId);
      } catch (error) {
        return gatewayFailureOutcome(error, { orderId, websiteId: website.id });
      }
      if (!order || order.orderId !== orderId) {
        return outcome({
          status: "unverified",
          reason: VERIFY_REASONS.INVALID_GATEWAY_RESPONSE,
          summary: { orderId, websiteId: website.id },
        });
      }
      const tags = order.tags || {};
      if (tags.website_id && tags.website_id !== website.id) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
      const expectedPurchaseOption = tags.purchase_option || "download_source";
      proofPayload = verifyPurchaseProof({ secret: purchaseProofSecret, purchaseProof, websiteId: website.id, orderId, expectedPurchaseOption, now });
    } else if (source === "recovery") {
      // For recovery, verify the order exists and get its details from gateway
      // No purchaseProof required - we're recovering it
      let order;
      try {
        order = await adapter.getOrder(orderId);
      } catch (error) {
        return gatewayFailureOutcome(error, { orderId, websiteId: website.id });
      }
      if (!order || order.orderId !== orderId) {
        return outcome({
          status: "unverified",
          reason: VERIFY_REASONS.INVALID_GATEWAY_RESPONSE,
          summary: { orderId, websiteId: website.id },
        });
      }
      const tags = order.tags || {};
      if (tags.website_id && tags.website_id !== website.id) {
        throw new PaymentError("Order not found.", "NOT_FOUND");
      }
    }
    let order;
    try {
      order = await adapter.getOrder(orderId);
    } catch (error) {
      return gatewayFailureOutcome(error, { orderId, websiteId: website.id });
    }
    if (!order || order.orderId !== orderId) {
      return outcome({
        status: "unverified",
        reason: VERIFY_REASONS.INVALID_GATEWAY_RESPONSE,
        summary: { orderId, websiteId: website.id },
      });
    }
    const tags = order.tags || {};
    if (tags.website_id && tags.website_id !== website.id) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    const summary = {
      orderId: order.orderId,
      websiteId: website.id,
      productId: tags.product_id || null,
      version: tags.product_version || null,
      amountPaise: order.amountPaise,
      currency: order.currency,
      purchaseOption: tags.purchase_option || "download_source",
    };
    if (order.status === "pending") {
      return outcome({ status: "pending", reason: VERIFY_REASONS.ORDER_PENDING, retryable: true, summary });
    }
    if (order.status === "failed") {
      return outcome({ status: "failed", reason: VERIFY_REASONS.ORDER_FAILED, summary });
    }
    if (order.status === "cancelled") {
      return outcome({ status: "cancelled", reason: VERIFY_REASONS.ORDER_CANCELLED, summary });
    }
    if (order.status === "expired") {
      return outcome({ status: "expired", reason: VERIFY_REASONS.ORDER_EXPIRED, summary });
    }
    if (order.status !== "paid") {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.INVALID_GATEWAY_RESPONSE, summary });
    }

    if (order.currency !== "INR") {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.CURRENCY_MISMATCH, summary });
    }
    if (!Number.isInteger(order.amountPaise) || order.amountPaise <= 0) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.AMOUNT_MISMATCH, summary });
    }
    if (!tags.product_id || !tags.product_version || !tags.amount_paise) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.BINDING_MISSING, summary });
    }
    const tagAmount = Number.parseInt(String(tags.amount_paise), 10);
    if (!Number.isInteger(tagAmount) || tagAmount !== order.amountPaise) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.AMOUNT_MISMATCH, summary });
    }
    if (validateBinding && !validateBinding({ productId: tags.product_id, version: tags.product_version })) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.PRODUCT_MISMATCH, summary });
    }

    let payments;
    try {
      payments = await adapter.getPayments(orderId);
    } catch (error) {
      return gatewayFailureOutcome(error, summary);
    }
    const successful = (payments || []).filter((payment) => payment.status === "paid");
    if (successful.length === 0) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.PAYMENT_NOT_CONFIRMED, retryable: true, summary });
    }
    const confirmed = successful.find((payment) => payment.amountPaise === order.amountPaise);
    if (!confirmed) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.AMOUNT_MISMATCH, summary });
    }
    if (confirmed.currency && confirmed.currency !== "INR") {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.CURRENCY_MISMATCH, summary });
    }

    let refunds;
    try {
      refunds = await adapter.getRefunds(orderId);
    } catch (error) {
      return gatewayFailureOutcome(error, summary);
    }
    if ((refunds || []).some((refund) => refund.status === "paid")) {
      return outcome({ status: "refunded", reason: VERIFY_REASONS.REFUNDED, summary });
    }
    if ((refunds || []).some((refund) => refund.status === "pending")) {
      return outcome({ status: "unverified", reason: VERIFY_REASONS.REFUND_PENDING, summary });
    }

    if (proofPayload) {
      const bindingMatches =
        proofPayload.productId === summary.productId &&
        proofPayload.version === summary.version &&
        proofPayload.amountPaise === summary.amountPaise &&
        (proofPayload.currency || "INR") === (summary.currency || "INR");
      if (!bindingMatches) {
        throw new PaymentError("Purchase authorization is required.", "FORBIDDEN");
      }
      // Include server-verified personalization from the proof in the response
      const personalization = {};
      if (proofPayload.recipientName) personalization.recipientName = proofPayload.recipientName;
      if (proofPayload.senderName) personalization.senderName = proofPayload.senderName;
      if (proofPayload.message) personalization.message = proofPayload.message;
      if (proofPayload.colorPreset) personalization.colorPreset = proofPayload.colorPreset;
      if (proofPayload.format) personalization.format = proofPayload.format;
      summary.personalization = personalization;
    }
    return outcome({ status: "verified", reason: VERIFY_REASONS.PAYMENT_VERIFIED, summary });
  };

  const verify = async ({ orderId, accessToken = "", purchaseProof = "", source = "customer" }) => {
    if (typeof orderId !== "string" || orderId.length < 3 || orderId.length > 45 || !/^[A-Za-z0-9_-]+$/.test(orderId)) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    if (!orderId.startsWith(`${website.orderPrefix}-`)) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    if (mode === "mock") {
      return verifyMock({ orderId, accessToken, purchaseProof, source });
    }
    return verifyCashfree({ orderId, purchaseProof, source });
  };

  return { mode, website, verify };
};

export const createVerificationServiceForWebsite = (env, websiteId, deps = {}) => {
  const website = getWebsiteConfig(websiteId);
  const config = resolvePaymentConfig(env);
  const mode = config.paymentMode;
  if (mode === "mock") {
    if (config.isProduction) {
      throw new PaymentError("Mock payments are disabled in production.", "CONFIG");
    }
    let mockProofSecret = null;
    try {
      mockProofSecret = getPurchaseProofSecret(env);
    } catch {
      mockProofSecret = null;
    }
    return createPaymentVerificationService({
      adapter: deps.mockAdapter || defaultMockAdapter,
      mode,
      website,
      validateBinding: deps.validateBinding,
      purchaseProofSecret: mockProofSecret,
      now: deps.now,
    });
  }
  const cashfreeConfig = getCashfreeConfig(env);
  const purchaseProofSecret = getPurchaseProofSecret(env);
  const adapter = createCashfreePaymentAdapter({ config: cashfreeConfig, fetchImpl: deps.fetchImpl, timeoutMs: deps.timeoutMs });
  return createPaymentVerificationService({
    adapter,
    mode,
    website,
    validateBinding: deps.validateBinding,
    purchaseProofSecret,
    now: deps.now,
  });
};
