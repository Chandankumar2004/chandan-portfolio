import { issueShareGiftProof } from "../api/_lib/purchaseProof.js";

const secret = process.env.PURCHASE_PROOF_SECRET || "255da0a9cf4f69644c8861d235e8cc84b2c5da25f8ff52ebaf6f49e7a15cbb8d";

const result = issueShareGiftProof({
  secret,
  binding: {
    websiteId: "creative-lab",
    orderId: "CL-PHASE09-TEST-001",
    productId: "eternal-rose",
    version: "2.0.1",
    amountPaise: 500,
    currency: "INR",
    purchaseOption: "share_gift",
    personalizationHash: "phase09-test",
    personalization: {
      recipientName: "Test Recipient",
      senderName: "Test Sender",
      message: "Forever yours,\nWith all my love 🌹\n— Test Sender",
      colorPreset: "violet",
      format: "portrait",
    },
  },
});

console.log("Gift token:", result.purchaseProof);
console.log("Expires at:", result.expiresAt);
console.log("Recipient: Test Recipient");
console.log("Sender: Test Sender");
console.log("Color: violet");
console.log("Format: portrait");
console.log("URL: http://localhost:5173/lab/gift/" + result.purchaseProof);
