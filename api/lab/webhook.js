import { createCashfreeWebhookHandler, createInMemoryEventTracker } from "../_lib/cashfreeWebhook.js";
import { createCreativeLabVerificationService } from "../_lib/creativeLabPayments.js";
import { assertMockAllowed, resolvePaymentConfig } from "../_lib/paymentConfig.js";
import { isProductionEnv } from "../_lib/localStorage.js";
import { PaymentError } from "../_lib/paymentErrors.js";
import { assertMethod, readRawBody, sendError, sendJson } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";

const MAX_WEBHOOK_BODY_BYTES = 65536;

export const resolveWebhookSecrets = (env = process.env) => {
  const config = resolvePaymentConfig(env);

  if (config.paymentMode === "mock") {
    assertMockAllowed(env);
    const mockSecret = String(env.MOCK_WEBHOOK_SECRET || "").trim();
    if (!mockSecret) {
      throw new PaymentError("Missing server configuration: MOCK_WEBHOOK_SECRET for webhook verification.", "CONFIG");
    }
    return [mockSecret];
  }

  // Cashfree mode (sandbox or production) accepts only the configured Cashfree
  // client secret. There is deliberately no mock-secret fallback here.
  const clientSecret = String(env.CASHFREE_CLIENT_SECRET || "").trim();
  if (!clientSecret) {
    throw new PaymentError("Missing server configuration: CASHFREE_CLIENT_SECRET for webhook verification.", "CONFIG");
  }
  return [clientSecret];
};

export const resolveWebhookSecret = (env = process.env) => resolveWebhookSecrets(env)[0];

let eventTracker = null;
const getEventTracker = () => {
  if (!eventTracker) {
    eventTracker = createInMemoryEventTracker();
  }
  return eventTracker;
};

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-webhook", limit: 200 });

    const env = process.env;
    const webhookSecrets = resolveWebhookSecrets(env);
    const verificationService = createCreativeLabVerificationService(env);
    const webhookHandler = createCashfreeWebhookHandler({
      secrets: webhookSecrets,
      verificationService,
      ...(isProductionEnv(env) ? {} : { eventTracker: getEventTracker() }),
    });
    const rawBody = await readRawBody(req, MAX_WEBHOOK_BODY_BYTES);
    const result = await webhookHandler({ rawBody, headers: req.headers });
    sendJson(res, result.status, result.body);
  } catch (error) {
    sendError(res, error);
  }
}