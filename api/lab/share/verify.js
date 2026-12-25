import { createHmac, timingSafeEqual } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import catalogue from "../../../src/lab/data/products.json" with { type: "json" };

import { assertMethod, readJsonBody, sendError, sendJson } from "../../_lib/paymentHttp.js";
import { assertRateLimit } from "../../_lib/rateLimit.js";
import { getWebsiteConfig } from "../../_lib/paymentWebsites.js";
import { verifyShareGiftProof, getPurchaseProofSecret } from "../../_lib/purchaseProof.js";
import { createCreativeLabVerificationService } from "../../_lib/creativeLabPayments.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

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
    const product = catalogue.products.find((p) => p.id === proof.productId);
    if (!product || product.status !== "published") {
      return sendJson(res, 404, { valid: false, error: "Product not found." });
    }
    const shareOption = Array.isArray(product.purchaseOptions) ? product.purchaseOptions.find((option) => option.id === "share_gift") : null;
    if (
      proof.version !== product.version ||
      proof.purchaseOption !== "share_gift" ||
      proof.currency !== "INR" ||
      !shareOption ||
      proof.amountPaise !== shareOption.pricePaise
    ) {
      return sendJson(res, 400, { valid: false, error: "Gift entitlement does not match this product." });
    }
    const verificationService = createCreativeLabVerificationService(process.env);
    const verification = await verificationService.verify({ orderId: proof.orderId, source: "recovery" });
    if (
      !verification.verified ||
      verification.status !== "verified" ||
      verification.productId !== proof.productId ||
      verification.version !== proof.version ||
      verification.purchaseOption !== "share_gift" ||
      verification.amountPaise !== shareOption.pricePaise ||
      verification.currency !== "INR"
    ) {
      return sendJson(res, 400, { valid: false, error: "Gift entitlement is not backed by a verified payment." });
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
      theme: proof.theme || "classic",
      musicTrack: proof.musicTrack || "auto",
      format: proof.format || "landscape",
      expiresAt: proof.exp ? new Date(proof.exp * 1000).toISOString() : null,
    });
  } catch (error) {
    sendError(res, error);
  }
}
