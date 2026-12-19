import { createCreativeLabPaymentService, getProductSummary } from "../_lib/creativeLabPayments.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson, validateCheckoutBody } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";
import { resolvePaymentConfig } from "../_lib/paymentConfig.js";

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-checkout", limit: 20 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateCheckoutBody(body);
    const service = createCreativeLabPaymentService(process.env);
    const order = await service.createOrder({
      productId: input.productId,
      customer: input.customer,
      idempotencyKey: input.idempotencyKey,
      clientAmountPaise: input.clientAmountPaise,
      purchaseOption: input.purchaseOption,
      personalization: input.personalization,
      legalConsent: input.legalConsent,
    });
    const summary = getProductSummary(order.productId);
    const paymentConfig = resolvePaymentConfig(process.env);
    sendJson(res, order.duplicate ? 200 : 201, {
      orderId: order.orderId,
      websiteId: order.websiteId,
      status: order.status,
      amountPaise: order.amountPaise,
      currency: order.currency,
      purchaseOption: order.purchaseOption,
      product: summary ? { id: summary.id, title: summary.title, version: summary.version } : null,
      mode: service.mode,
      // Trusted SDK mode derived from server config; the client must never choose it.
      sdkMode: service.mode === "cashfree" ? paymentConfig.cashfreeEnv : null,
      checkout: order.checkout,
      accessToken: order.accessToken,
      purchaseProof: order.purchaseProof || null,
      recoveryProof: order.recoveryProof || null,
      shareProof: order.shareProof || null,
      duplicate: order.duplicate,
    });
  } catch (error) {
    sendError(res, error);
  }
}
