const BASE = "http://localhost:5173";

// Step 1: Create a share_gift order via checkout
const checkoutRes = await fetch(`${BASE}/api/lab/checkout`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Origin": BASE,
  },
  body: JSON.stringify({
    productId: "eternal-rose",
    customerName: "Test Recipient",
    customerEmail: "test@example.com",
    customerPhone: "+919999999999",
    idempotencyKey: "phase09-gift-001",
    amountPaise: 500,
    purchaseOption: "share_gift",
    personalization: {
      recipientName: "Test Recipient",
      senderName: "Test Sender",
      message: "Forever yours,\nWith all my love 🌹\n— Test Sender",
      colorPreset: "violet",
    },
    legalConsent: {
      policyVersion: "1.0.0",
      acceptedAt: new Date().toISOString(),
    },
  }),
});

const checkoutData = await checkoutRes.json();
console.log("Checkout status:", checkoutRes.status);
console.log("Checkout data:", JSON.stringify(checkoutData, null, 2).slice(0, 800));

if (!checkoutData.orderId) {
  console.error("Failed to create order");
  process.exit(1);
}

// Step 2: Simulate payment success
const simulateRes = await fetch(`${BASE}/api/lab/simulate`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Origin": BASE,
  },
  body: JSON.stringify({
    orderId: checkoutData.orderId,
    accessToken: checkoutData.accessToken,
    outcome: "success",
  }),
});

const simulateData = await simulateRes.json();
console.log("\nSimulate status:", simulateRes.status);
console.log("Simulate data:", JSON.stringify(simulateData, null, 2).slice(0, 800));

// Step 3: Test the share verify API
const shareToken = simulateData.shareProof || checkoutData.shareProof;
console.log("\nShare token:", shareToken);
console.log("\nGift URL:", `${BASE}/lab/gift/${shareToken}`);

const verifyRes = await fetch(`${BASE}/api/lab/share/verify`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: shareToken }),
});

const verifyData = await verifyRes.json();
console.log("\nVerify status:", verifyRes.status);
console.log("Verify data:", JSON.stringify(verifyData, null, 2).slice(0, 1000));
