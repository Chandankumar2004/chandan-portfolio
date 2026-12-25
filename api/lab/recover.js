import { createCreativeLabRecoveryService } from "../_lib/creativeLabPayments.js";
import { createCreativeLabVerificationService } from "../_lib/creativeLabPayments.js";
import { PaymentError } from "../_lib/paymentErrors.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";
import { resolvePaymentMode } from "../_lib/paymentConfig.js";

const validateRecoverBody = (body) => {
  const allowed = ["orderId", "recoveryProof"];
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new PaymentError("Request contains unsupported fields.", "VALIDATION");
  }
  const orderId = String(body.orderId || "").trim();
  const recoveryProof = body.recoveryProof ? String(body.recoveryProof) : "";
  if (!/^[A-Za-z0-9_-]{3,45}$/.test(orderId)) {
    throw new PaymentError("Order not found.", "NOT_FOUND");
  }
  if (!recoveryProof || recoveryProof.length > 4096) {
    throw new PaymentError("Purchase authorization is required.", "FORBIDDEN");
  }
  return { orderId, recoveryProof };
};

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-recover", limit: 10 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    const body = await readJsonBody(req);
    const input = validateRecoverBody(body);
    const verificationService = createCreativeLabVerificationService(process.env);
    const service = createCreativeLabRecoveryService(process.env, { verificationService });
    const recovered = await service.recover(input);
    sendJson(res, 200, {
      orderId: recovered.orderId,
      websiteId: recovered.websiteId,
      productId: recovered.productId,
      purchaseProof: recovered.purchaseProof,
      shareProof: recovered.shareProof || null,
      purchaseOption: recovered.purchaseOption || null,
      expiresAt: recovered.expiresAt,
      mode: resolvePaymentMode(process.env),
    });
  } catch (error) {
    sendError(res, error);
  }
};
