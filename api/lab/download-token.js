import { createCreativeLabDownloadService } from "../_lib/creativeLabDownloads.js";
import { getProductSummary } from "../_lib/creativeLabPayments.js";
import { PaymentError } from "../_lib/paymentErrors.js";
import { assertTrustedOriginHeader, getTrustedOrigins, getWebsiteConfig } from "../_lib/paymentWebsites.js";
import { assertMethod, readJsonBody, sendError, sendJson } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";

const validateIssueBody = (body) => {
  const allowed = ["kind", "orderId", "accessToken", "productId", "purchaseProof"];
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new PaymentError("Request contains unsupported fields.", "VALIDATION");
  }
  const kind = String(body.kind || "").trim();
  if (kind === "paid") {
    const orderId = String(body.orderId || "").trim();
    const accessToken = String(body.accessToken || "");
    if (!/^[A-Za-z0-9_-]{3,45}$/.test(orderId)) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    const purchaseProof = body.purchaseProof ? String(body.purchaseProof) : "";
    if (purchaseProof.length > 4096) {
      throw new PaymentError("Invalid purchase authorization.", "VALIDATION");
    }
    return { kind, orderId, accessToken, purchaseProof };
  }
  if (kind === "free") {
    const productId = String(body.productId || "").trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(productId)) {
      throw new PaymentError("Invalid product.", "VALIDATION");
    }
    return { kind, productId };
  }
  throw new PaymentError("Invalid download kind.", "VALIDATION");
};

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-download-token", limit: 20 });
    const website = getWebsiteConfig("creative-lab");
    assertTrustedOriginHeader(req.headers?.origin, getTrustedOrigins(process.env, website));
    if (typeof res.setHeader === "function") {
      res.setHeader("Referrer-Policy", "no-referrer");
    }
    const body = await readJsonBody(req);
    const input = validateIssueBody(body);
    const service = createCreativeLabDownloadService(process.env);
    const issued =
      input.kind === "paid" ? await service.issuePaidToken(input) : await service.issueFreeToken({ productId: input.productId });
    const summary = getProductSummary(issued.product.id);
    sendJson(res, 200, {
      token: issued.token,
      expiresAt: issued.expiresAt,
      kind: issued.kind,
      fileName: issued.fileName,
      size: issued.size,
      checksum: issued.checksum,
      product: summary
        ? { id: summary.id, title: summary.title, version: issued.product.version }
        : { id: issued.product.id, version: issued.product.version },
    });
  } catch (error) {
    sendError(res, error);
  }
}
