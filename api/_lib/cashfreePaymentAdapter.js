import { PaymentError } from "./paymentErrors.js";
import { generateAnonymousCustomerId, normalizePaymentStatus } from "./paymentOrders.js";

const paiseToRupees = (amountPaise) => Number((amountPaise / 100).toFixed(2));

export const buildCashfreeOrderPayload = ({ orderId, amountPaise, currency, customer, returnUrl, website, product, orderExpiryTime, policyVersion, paymentMethods, purchaseOption, notifyUrl }) => ({
  order_id: orderId,
  order_amount: paiseToRupees(amountPaise),
  order_currency: currency,
  customer_details: {
    customer_id: customer.customerId,
    customer_name: customer.name,
    customer_email: customer.email,
    ...(customer.phone ? { customer_phone: customer.phone } : {}),
  },
  order_meta: {
    return_url: returnUrl,
    ...(notifyUrl ? { notify_url: notifyUrl } : {}),
    // Comma-separated Cashfree payment modes (cc/dc/ccc/ppc/nb/upi/...). An empty
    // value leaves the order unrestricted so the sandbox shows all available methods
    // (including test cards). Production keeps its explicit, conservative default.
    ...(paymentMethods ? { payment_methods: paymentMethods } : {}),
  },
  order_tags: {
    website_id: website.id,
    product_id: product.productId,
    product_version: product.version,
    amount_paise: String(amountPaise),
    purchase_option: purchaseOption || "download_source",
    source: website.sourceTag,
    ...(policyVersion ? { policy_version: String(policyVersion).slice(0, 32) } : {}),
  },
  ...(orderExpiryTime ? { order_expiry_time: orderExpiryTime } : {}),
});

export const normalizeCashfreeOrder = (data) => ({
  orderId: data?.order_id || null,
  status: normalizePaymentStatus(data?.order_status),
  amountPaise: typeof data?.order_amount === "number" ? Math.round(data.order_amount * 100) : null,
  currency: data?.order_currency || null,
  paymentSessionId: data?.payment_session_id || null,
  tags: data?.order_tags || {},
});

const toPaise = (rupees) => (typeof rupees === "number" ? Math.round(rupees * 100) : null);

export const normalizeCashfreePayments = (data) => {
  const list = Array.isArray(data) ? data : data?.payments || data?.data || [];
  if (!Array.isArray(list)) return [];
  return list.map((payment) => ({
    cfPaymentId: payment?.cf_payment_id || null,
    status: normalizePaymentStatus(payment?.payment_status),
    amountPaise: toPaise(payment?.payment_amount),
    currency: payment?.payment_currency || null,
    paymentGroup: payment?.payment_group || null,
    paymentTime: payment?.payment_time || null,
  }));
};

export const normalizeCashfreeRefunds = (data) => {
  const list = Array.isArray(data) ? data : data?.refunds || data?.data || [];
  if (!Array.isArray(list)) return [];
  return list.map((refund) => ({
    refundId: refund?.cf_refund_id || refund?.refund_id || null,
    status: normalizePaymentStatus(refund?.refund_status),
    amountPaise: toPaise(refund?.refund_amount),
  }));
};

const requestJson = async ({ fetchImpl, url, options, timeoutMs = 10000 }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    const abortRejection = new Promise((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        const error = new Error("Payment provider request timed out.");
        error.name = "AbortError";
        reject(error);
      });
    });
    response = await Promise.race([fetchImpl(url, { ...options, signal: controller.signal }), abortRejection]);
  } catch (error) {
    clearTimeout(timer);
    if (error?.name === "AbortError") {
      throw new PaymentError("Payment provider timed out.", "TIMEOUT");
    }
    throw new PaymentError("Payment provider request failed.", "UPSTREAM");
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new PaymentError("Payment provider rejected the request.", "UPSTREAM");
    error.httpStatus = response.status;
    error.providerCode = data && typeof data === "object" ? data.code || null : null;
    // Minimal sanitized diagnostics: HTTP status and provider error code only.
    // No secrets, customer data, or response body are logged.
    console.error("[cashfree] upstream error", { status: response.status, code: error.providerCode });
    throw error;
  }
  if (!data || typeof data !== "object") {
    const error = new PaymentError("Invalid payment provider response.", "UPSTREAM");
    error.httpStatus = response.status;
    error.providerCode = null;
    throw error;
  }
  return data;
};

export const createCashfreePaymentAdapter = ({ config, fetchImpl = fetch, timeoutMs = 10000 }) => ({
  name: "cashfree",

  async createPayment({ order, customer, returnUrl, website, product, notifyUrl }) {
    const payload = buildCashfreeOrderPayload({
      orderId: order.orderId,
      amountPaise: order.amountPaise,
      currency: order.currency,
      customer: {
        customerId: generateAnonymousCustomerId(),
        name: customer.name,
        email: customer.email,
        phone: customer.phone || undefined,
      },
      returnUrl,
      website,
      product,
      orderExpiryTime: order.expiresAt || undefined,
      policyVersion: order.legalConsent?.policyVersion || undefined,
      paymentMethods: config.paymentMethods,
      purchaseOption: order.purchaseOption,
      notifyUrl,
    });
    const data = await requestJson({
      fetchImpl,
      url: config.baseUrl,
      options: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
          "x-idempotency-key": order.orderId,
        },
        body: JSON.stringify(payload),
      },
      timeoutMs,
    });
    const normalized = normalizeCashfreeOrder(data);
    if (normalized.orderId !== order.orderId || !normalized.paymentSessionId) {
      throw new PaymentError("Invalid payment provider response.", "UPSTREAM");
    }
    return {
      record: {
        ...order,
        status: normalized.status,
        createdAt: new Date().toISOString(),
        expiresAt: order.expiresAt || null,
      },
      accessToken: null,
      checkout: { type: "cashfree", paymentSessionId: normalized.paymentSessionId },
    };
  },

  async getOrder(orderId) {
    const data = await requestJson({
      fetchImpl,
      url: `${config.baseUrl}/${encodeURIComponent(orderId)}`,
      options: {
        method: "GET",
        headers: {
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
        },
      },
      timeoutMs,
    });
    const normalized = normalizeCashfreeOrder(data);
    return {
      orderId: normalized.orderId,
      status: normalized.status,
      amountPaise: normalized.amountPaise,
      currency: normalized.currency,
      tags: normalized.tags,
    };
  },

  async getPayments(orderId) {
    const data = await requestJson({
      fetchImpl,
      url: `${config.baseUrl}/${encodeURIComponent(orderId)}/payments`,
      options: {
        method: "GET",
        headers: {
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
        },
      },
      timeoutMs,
    });
    return normalizeCashfreePayments(data);
  },

  async getRefunds(orderId) {
    const data = await requestJson({
      fetchImpl,
      url: `${config.baseUrl}/${encodeURIComponent(orderId)}/refunds`,
      options: {
        method: "GET",
        headers: {
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
        },
      },
      timeoutMs,
    });
    return normalizeCashfreeRefunds(data);
  },

  verifyAccessToken() {
    return true;
  },
});
