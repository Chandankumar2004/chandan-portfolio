import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertMethod, readJsonBody, sendError, sendJson } from "../../_lib/paymentHttp.js";
import { assertRateLimit } from "../../_lib/rateLimit.js";
import { getWebsiteConfig } from "../../_lib/paymentWebsites.js";
import { verifyShareGiftProof, getPurchaseProofSecret } from "../../_lib/purchaseProof.js";
import { createCreativeLabVerificationService } from "../../_lib/creativeLabPayments.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
function findRepoRoot(startDir) {
  let current = startDir;
  for (let i = 0; i < 10; i++) {
    const marker = join(current, "src/lab/data/products.json");
    try {
      readFileSync(marker, "utf8");
      return current;
    } catch {
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  throw new Error("Could not find repo root from " + startDir);
}
const repoRoot = findRepoRoot(__dirname);
const catalogue = JSON.parse(readFileSync(join(repoRoot, "src/lab/data/products.json"), "utf8"));

export default async function handler(req, res) {
  try {
    assertMethod(req, "POST");
    assertRateLimit(req, { key: "lab-share-verify", limit: 30 });
    const website = getWebsiteConfig("creative-lab");
    const body = await readJsonBody(req);
    const token = String(body.token || "").trim();
    if (!token) {
      return sendJson(res, 400, { valid: false, error: "Token is required." });
    }
    let proof;
    try {
      const secret = getPurchaseProofSecret(process.env);
      // Extract orderId from token payload for verification
      const [payloadSegment] = token.split(".");
      const payloadJson = Buffer.from(payloadSegment, "base64url").toString("utf8");
      const payloadPreview = JSON.parse(payloadJson);
      const orderId = payloadPreview.orderId || "";
      proof = verifyShareGiftProof({ secret, shareProof: token, websiteId: "creative-lab", orderId, now: () => new Date() });
    } catch {
      return sendJson(res, 400, { valid: false, error: "Invalid or expired share token." });
    }
    if (proof.purpose !== "share-gift") {
      return sendJson(res, 400, { valid: false, error: "Token is not a share gift entitlement." });
    }
    // Require trusted gateway payment verification before opening the gift page.
    // A share proof is only usable once the order is paid and not refunded.
    const verificationService = createCreativeLabVerificationService(process.env);
    const verification = await verificationService.verify({ orderId: proof.orderId, source: "recovery" });
    if (!verification.verified || verification.status !== "verified") {
      return sendJson(res, 400, { valid: false, error: "Gift entitlement is not backed by a verified payment." });
    }
    const product = catalogue.products.find((p) => p.id === proof.productId);
    if (!product || product.status !== "published") {
      return sendJson(res, 404, { valid: false, error: "Product not found." });
    }
    sendJson(res, 200, {
      valid: true,
      productId: product.id,
      productTitle: product.title,
      version: proof.version,
      purchaseOption: proof.purchaseOption,
      recipientName: proof.recipientName,
      senderName: proof.senderName,
      message: proof.message,
      colorPreset: proof.colorPreset,
      format: proof.format || "landscape",
      expiresAt: proof.exp ? new Date(proof.exp * 1000).toISOString() : null,
    });
  } catch (error) {
    sendError(res, error);
  }
}