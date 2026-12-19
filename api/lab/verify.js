import { createCreativeLabVerificationService, getProductSummary } from "../_lib/creativeLabPayments.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson, validateOrderLookupBody } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-verify", limit: 30 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateOrderLookupBody(body);
    const service = createCreativeLabVerificationService(process.env);
    const result = await service.verify({ orderId: input.orderId, accessToken: input.accessToken, purchaseProof: input.purchaseProof });
    const summary = result.productId ? getProductSummary(result.productId) : null;
    sendJson(res, 200, {
      orderId: result.orderId,
      websiteId: result.websiteId,
      status: result.status,
      verified: result.verified,
      downloadEligible: result.downloadEligible,
      reason: result.reason,
      retryable: result.retryable,
      amountPaise: result.amountPaise,
      currency: result.currency,
      product: summary ? { id: summary.id, title: summary.title, version: result.version || summary.version } : null,
      personalization: result.personalization || null,
      purchaseOption: result.purchaseOption || "download_source",
      mode: service.mode,
    });
  } catch (error) {
    sendError(res, error);
  }
}
