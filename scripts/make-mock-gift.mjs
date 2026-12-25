import { createCreativeLabPaymentService } from "../api/_lib/creativeLabPayments.js";
import { defaultMockAdapter } from "../api/_lib/mockPaymentAdapter.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";
import { resolvePaymentConfig } from "../api/_lib/paymentConfig.js";

// Override env for mock mode
process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "true";
process.env.PURCHASE_PROOF_SECRET = process.env.PURCHASE_PROOF_SECRET || "255da0a9cf4f69644c8861d235e8cc84b2c5da25f8ff52ebaf6f49e7a15cbb8d";

const website = getWebsiteConfig("creative-lab");
const config = resolvePaymentConfig(process.env);
console.log("Payment mode:", config.paymentMode, "Payments enabled:", config.paymentsEnabled);

const service = createCreativeLabPaymentService(process.env, { mockAdapter: defaultMockAdapter });

// Create a share_gift order
const order = await service.createOrder({
  productId: "eternal-rose",
  customer: { name: "Test Recipient", email: "test@example.com", phone: "+919999999999" },
  idempotencyKey: "phase09-test-001",
  clientAmountPaise: 500,
  purchaseOption: "share_gift",
  personalization: {
    recipientName: "Test Recipient",
    senderName: "Test Sender",
    message: "Forever yours,\nWith all my love 🌹\n— Test Sender",
    colorPreset: "violet",
    format: "portrait",
  },
  legalConsent: { accepted: true, version: "1.0.0", acceptedAt: new Date().toISOString() },
});

console.log("Order created:", order.orderId, "status:", order.status);
console.log("Share proof:", order.shareProof);

// Simulate payment success
const simulated = await service.simulate({ orderId: order.orderId, accessToken: order.accessToken, outcome: "success" });
console.log("After simulate:", simulated.status);

// Verify the order
const verificationService = service; // Actually need to create verification service
const { createCreativeLabVerificationService } = await import("../api/_lib/creativeLabPayments.js");
const verifyService = createCreativeLabVerificationService(process.env, { mockAdapter: defaultMockAdapter });
const verified = await verifyService.verify({ orderId: order.orderId, source: "recovery" });
console.log("Verification:", verified.status, verified.verified);

if (verified.verified && order.shareProof) {
  console.log("\n=== GIFT TOKEN ===");
  console.log(order.shareProof);
  console.log("\n=== URL ===");
  console.log("http://localhost:5173/lab/gift/" + order.shareProof);
  console.log("\n=== Personalization ===");
  console.log("Recipient: Test Recipient");
  console.log("Sender: Test Sender");
  console.log("Color: violet");
  console.log("Format: portrait");
  console.log("Message: Forever yours,\nWith all my love 🌹\n— Test Sender");
}
