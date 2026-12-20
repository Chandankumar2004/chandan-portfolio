import { createCreativeLabPaymentService, getProductSummary } from "../_lib/creativeLabPayments.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson, validateCheckoutBody } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";
import { resolvePaymentConfig } from "../_lib/paymentConfig.js";

const sanitizePhone = (phone) => String(phone || "").replace(/[\s-]/g, "");
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-checkout", limit: 20 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateCheckoutBody(body);

    // Payments intentionally disabled in production — or any non-mock provider
    // with payments off — return a controlled response before initializing any
    // payment service or Cashfree client. Mock mode remains available for
    // local testing even when LAB_PAYMENTS_ENABLED=false.
    const paymentConfig = resolvePaymentConfig(process.env);
    if (!paymentConfig.paymentsEnabled && paymentConfig.paymentMode !== "mock") {
      sendJson(res, 503, {
        error: {
          code: "PAYMENTS_DISABLED",
          message: "Checkout is not currently available.",
        },
      });
      return;
    }

    // Cashfree requires a valid customer phone. Validate server-side before
    // contacting the payment provider so customers get a controlled 400
    // response instead of a provider error.
    if (paymentConfig.paymentMode === "cashfree") {
      const customerPhone = sanitizePhone(input.customer?.phone);
      if (!customerPhone || !PHONE_PATTERN.test(customerPhone)) {
        sendJson(res, 400, {
          error: {
            code: "VALIDATION_PHONE_MISSING",
            message: "A valid mobile number is required for checkout.",
          },
        });
        return;
      }
    }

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
