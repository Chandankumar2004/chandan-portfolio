import { PaymentError } from "./paymentErrors.js";
import { getPurchaseProofSecret, issuePurchaseProof, issueShareGiftProof, verifyRecoveryProof } from "./purchaseProof.js";
import { getWebsiteConfig } from "./paymentWebsites.js";

export const createPurchaseRecoveryService = ({ website, secret, now = () => new Date(), verificationService = null }) => ({
  website,
  async recover({ orderId, recoveryProof }) {
    if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{3,45}$/.test(orderId)) {
      throw new PaymentError("Order not found.", "NOT_FOUND");
    }
    if (typeof recoveryProof !== "string" || recoveryProof.length === 0 || recoveryProof.length > 4096) {
      throw new PaymentError("Purchase authorization is required.", "FORBIDDEN");
    }
    const payload = verifyRecoveryProof({ secret, recoveryProof, websiteId: website.id, orderId, now });

    // Require trusted gateway verification before issuing any recovered entitlement.
    if (!verificationService) {
      throw new PaymentError("Recovery verification service not configured.", "CONFIG");
    }
    const verification = await verificationService.verify({ orderId, purchaseProof: recoveryProof, source: "recovery" });

    if (!verification.verified) {
      throw new PaymentError("Original payment not verified. Recovery denied.", "FORBIDDEN");
    }

    // Verify the recovery proof matches the gateway-verified order.
    if (verification.purchaseOption !== payload.purchaseOption) {
      throw new PaymentError("Recovery proof purchase option does not match gateway.", "FORBIDDEN");
    }
    if (verification.amountPaise !== payload.amountPaise) {
      throw new PaymentError("Recovery proof amount does not match gateway.", "FORBIDDEN");
    }
    if (verification.productId !== payload.productId) {
      throw new PaymentError("Recovery proof product does not match gateway.", "FORBIDDEN");
    }
    if (verification.websiteId !== payload.websiteId) {
      throw new PaymentError("Recovery proof website does not match gateway.", "FORBIDDEN");
    }

    const issued = issuePurchaseProof({
      secret,
      now,
      binding: {
        websiteId: payload.websiteId,
        orderId: payload.orderId,
        productId: payload.productId,
        version: payload.version,
        amountPaise: payload.amountPaise,
        currency: payload.currency || "INR",
        purchaseOption: payload.purchaseOption || "download_source",
        personalizationHash: payload.personalizationHash || "none",
      },
    });
    let shareProof = null;
    if (payload.purchaseOption === "share_gift") {
      const personalization = payload.recipientName || payload.senderName || payload.message
        ? {
            recipientName: payload.recipientName || "",
            senderName: payload.senderName || "",
            message: payload.message || "",
            colorPreset: payload.colorPreset || "crimson",
            format: payload.format || "landscape",
          }
        : undefined;
      shareProof = issueShareGiftProof({
        secret,
        now,
        binding: {
          websiteId: payload.websiteId,
          orderId: payload.orderId,
          productId: payload.productId,
          version: payload.version,
          amountPaise: payload.amountPaise,
          currency: payload.currency || "INR",
          purchaseOption: "share_gift",
          personalizationHash: payload.personalizationHash || "none",
          personalization,
        },
      }).purchaseProof;
    }
    return {
      orderId: payload.orderId,
      websiteId: payload.websiteId,
      purchaseProof: issued.purchaseProof,
      shareProof,
      purchaseOption: payload.purchaseOption || "download_source",
      expiresAt: issued.expiresAt,
    };
  },
});

export const createPurchaseRecoveryServiceForWebsite = (env, websiteId, deps = {}) =>
  createPurchaseRecoveryService({
    website: getWebsiteConfig(websiteId),
    secret: getPurchaseProofSecret(env),
    now: deps.now,
    verificationService: deps.verificationService,
  });
