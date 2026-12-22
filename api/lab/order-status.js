import { createCreativeLabVerificationService, getProductSummary } from "../_lib/creativeLabPayments.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson, validateOrderLookupBody } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";
import { resolvePaymentConfig } from "../_lib/paymentConfig.js";

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-order-status", limit: 30 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateOrderLookupBody(body);
    // Use the same full gateway verification path as download-token issuance.
    // The previous shallow order lookup could report a paid order before the
    // gateway payment/refund checks completed, producing a misleading success
    // screen followed by "Order not found" during the download re-check.
    const service = createCreativeLabVerificationService(process.env);
    const order = await service.verify({ orderId: input.orderId, accessToken: input.accessToken, purchaseProof: input.purchaseProof, source: "customer" });
    const summary = order.productId ? getProductSummary(order.productId) : null;
    const response = {
      orderId: order.orderId,
      websiteId: order.websiteId,
      status: order.status,
      amountPaise: order.amountPaise,
      currency: order.currency,
      product: summary ? { id: summary.id, title: summary.title, version: summary.version } : null,
      createdAt: order.createdAt,
      expiresAt: order.expiresAt,
      mode: resolvePaymentConfig(process.env).paymentMode,
    };
    if (order.status === "verified" || order.status === "paid") {
      // For verified/paid orders, include the proofs if available via the service
      // Note: The service.getStatus doesn't return proofs, but we can include them
      // if the caller provided purchaseProof and the order is verified
      response.purchaseProof = input.purchaseProof || null;
      response.recoveryProof = null; // Not stored in status, requires recovery flow
      response.shareProof = null; // Not stored in status, requires share flow
    }
    sendJson(res, 200, response);
  } catch (error) {
    sendError(res, error);
  }
}
