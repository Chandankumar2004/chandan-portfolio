import { createCreativeLabPaymentService } from "../_lib/creativeLabPayments.js";
import { resolvePaymentConfig } from "../_lib/paymentConfig.js";
import { PaymentError } from "../_lib/paymentErrors.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson, validateOrderLookupBody } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-simulate", limit: 60 });
    const config = resolvePaymentConfig(process.env);
    if (config.isProduction) {
      throw new PaymentError("Payment simulation is disabled in production.", "MOCK_DISABLED");
    }
    if (config.paymentsEnabled) {
      throw new PaymentError("Payment simulation is not allowed when payments are enabled.", "MOCK_DISABLED");
    }
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateOrderLookupBody(body, { withOutcome: true });
    const service = createCreativeLabPaymentService(process.env);
    if (service.mode !== "mock") {
      throw new PaymentError("Payment simulation is disabled.", "MOCK_DISABLED");
    }
    const order = await service.simulate(input);
    sendJson(res, 200, {
      orderId: order.orderId,
      status: order.status,
      amountPaise: order.amountPaise,
      currency: order.currency,
      mode: service.mode,
      purchaseProof: order.purchaseProof || null,
      recoveryProof: order.recoveryProof || null,
      shareProof: order.shareProof || null,
    });
  } catch (error) {
    sendError(res, error);
  }
}
