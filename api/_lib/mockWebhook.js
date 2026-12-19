import { assertMockAllowed } from "./paymentConfig.js";
import { computeWebhookSignature } from "./cashfreeWebhook.js";

export const MOCK_WEBHOOK_TEST_SECRET = "phase07-local-test-webhook-secret";

export const getMockWebhookSecret = (env = process.env) => {
  assertMockAllowed(env);
  return String(env.MOCK_WEBHOOK_SECRET || MOCK_WEBHOOK_TEST_SECRET).trim();
};

export const createMockWebhookEvent = ({
  secret,
  type = "PAYMENT_SUCCESS_WEBHOOK",
  orderId,
  timestamp = Math.floor(Date.now() / 1000),
  orderOverrides = {},
  paymentOverrides = {},
  refundOverrides = null,
}) => {
  const payload = {
    event_time: new Date(timestamp * 1000).toISOString(),
    type,
    data: {
      order: {
        order_id: orderId,
        order_amount: 49,
        order_currency: "INR",
        order_status: type.includes("FAILED") || type.includes("CANCELLED") ? "FAILED" : "PAID",
        order_tags: {
          website_id: "creative-lab",
          product_id: "demo-ll-vintage",
          product_version: "1.0.0",
          amount_paise: "4900",
          source: "creative-lab",
        },
        ...orderOverrides,
      },
      payment: {
        cf_payment_id: "cf_test_payment_1",
        payment_status: type.includes("FAILED") ? "FAILED" : "SUCCESS",
        payment_amount: 49,
        payment_currency: "INR",
        payment_group: "upi",
        payment_time: new Date(timestamp * 1000).toISOString(),
        ...paymentOverrides,
      },
      ...(refundOverrides ? { refund: { cf_refund_id: "cf_test_refund_1", refund_status: "SUCCESS", refund_amount: 49, ...refundOverrides } } : {}),
    },
  };
  const rawBody = JSON.stringify(payload);
  const signature = computeWebhookSignature(secret, String(timestamp), rawBody);
  return {
    payload,
    rawBody,
    headers: {
      "x-webhook-timestamp": String(timestamp),
      "x-webhook-signature": signature,
    },
  };
};
