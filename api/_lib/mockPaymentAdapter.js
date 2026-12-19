import { PaymentError } from "./paymentErrors.js";
import { DEFAULT_ORDER_TTL_MS, ORDER_STATUSES, generateAccessToken, hashAccessToken } from "./paymentOrders.js";

export const SIMULATION_OUTCOMES = ["success", "failed", "pending", "cancelled", "expire", "refund"];

const OUTCOME_TO_STATUS = {
  success: "paid",
  failed: "failed",
  pending: "pending",
  cancelled: "cancelled",
  expire: "expired",
};

export const createMockPaymentAdapter = ({ now = () => new Date(), ttlMs = DEFAULT_ORDER_TTL_MS } = {}) => {
  const orders = new Map();
  const idempotencyIndex = new Map();

  const applyLazyExpiry = (record) => {
    if (record.status === "pending" && now().getTime() > record.expiresAtMs) {
      record.status = "expired";
    }
    return record;
  };

  return {
    name: "mock",

    createPayment({ order, idempotencyKey, fingerprint }) {
      const accessToken = generateAccessToken();
      const createdAt = now();
      const record = {
        ...order,
        tags: {
          website_id: order.websiteId,
          product_id: order.productId,
          product_version: order.version,
          amount_paise: String(order.amountPaise),
          purchase_option: order.purchaseOption || "download_source",
          source: order.sourceTag || "creative-lab",
        },
        status: "pending",
        createdAt: createdAt.toISOString(),
        expiresAt: new Date(createdAt.getTime() + ttlMs).toISOString(),
        expiresAtMs: createdAt.getTime() + ttlMs,
        accessTokenHash: hashAccessToken(accessToken),
        idempotencyFingerprint: fingerprint,
      };
      orders.set(record.orderId, record);
      idempotencyIndex.set(`${record.websiteId}:${idempotencyKey}`, record.orderId);
      return { record, accessToken, checkout: { type: "mock" } };
    },

    findByIdempotencyKey(websiteId, idempotencyKey) {
      const orderId = idempotencyIndex.get(`${websiteId}:${idempotencyKey}`);
      if (!orderId) return null;
      const record = orders.get(orderId);
      return record ? applyLazyExpiry(record) : null;
    },

    getOrder(orderId) {
      const record = orders.get(orderId);
      return record ? applyLazyExpiry(record) : null;
    },

    verifyAccessToken(record, accessToken) {
      if (!record || typeof accessToken !== "string" || accessToken.length < 16) return false;
      return hashAccessToken(accessToken) === record.accessTokenHash;
    },

    simulate(record, outcome) {
      if (outcome === "refund") {
        if (record.status !== "paid") {
          throw new PaymentError("Only a paid order can be refunded.", "VALIDATION");
        }
        record.refunded = true;
        return record;
      }
      const status = OUTCOME_TO_STATUS[outcome];
      if (!status || !ORDER_STATUSES.includes(status)) {
        throw new PaymentError("Invalid simulation outcome.", "VALIDATION");
      }
      if (record.status !== "pending" && outcome !== "pending") {
        throw new PaymentError("Order has already reached a final state.", "VALIDATION");
      }
      record.status = status;
      return record;
    },

    _size() {
      return orders.size;
    },

    _clear() {
      orders.clear();
      idempotencyIndex.clear();
    },

    getPayments(orderId) {
      const record = orders.get(orderId);
      if (!record) return [];
      if (record.status === "paid") {
        return [{
          cfPaymentId: `mock_${orderId}`,
          status: "paid",
          amountPaise: record.amountPaise,
          currency: record.currency || "INR",
          paymentGroup: "upi",
        }];
      }
      return [];
    },

    getRefunds(orderId) {
      const record = orders.get(orderId);
      if (!record || !record.refunded) return [];
      return [{
        refundId: `mock_refund_${orderId}`,
        status: "paid",
        amountPaise: record.amountPaise,
      }];
    },
  };
};

export const defaultMockAdapter = createMockPaymentAdapter();
