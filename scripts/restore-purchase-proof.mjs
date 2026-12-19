import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// Block execution in production environments to prevent accidental
// administrative proof issuance outside local development.
import { isProductionEnv } from "../api/_lib/localStorage.js";
if (isProductionEnv(process.env)) {
  console.error(JSON.stringify({ error: "Administrative script disabled in production." }));
  process.exit(1);
}

// Load .env.local manually (same approach as dev-lab.mjs)
const repoRoot = resolve(".");
const envPath = resolve(repoRoot, ".env.local");
if (existsSync(envPath)) {
  readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const separator = trimmed.indexOf("=");
      if (separator === -1) return;
      const key = trimmed.slice(0, separator).trim();
      const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    });
}

import { createCreativeLabVerificationService } from "../api/_lib/creativeLabPayments.js";
import { getPurchaseProofSecret, issuePurchaseProof } from "../api/_lib/purchaseProof.js";
import { getWebsiteConfig } from "../api/_lib/paymentWebsites.js";

const ORDER_ID = "CL-20261218-MXSK80HP-D70D7BAC9828";
const secret = getPurchaseProofSecret(process.env);
const website = getWebsiteConfig("creative-lab");
const verificationService = createCreativeLabVerificationService(process.env);

async function main() {
  // Step 1: Verify the order through the gateway (source: "recovery" skips purchase proof requirement)
  const verification = await verificationService.verify({
    orderId: ORDER_ID,
    purchaseProof: "",
    source: "recovery",
  });

  if (!verification.verified) {
    console.error(JSON.stringify({ error: "Order not verified", reason: verification.reason, status: verification.status }));
    process.exit(1);
  }

  // Step 2: Issue a new valid purchase proof from verified gateway data
  const issued = issuePurchaseProof({
    secret,
    binding: {
      websiteId: verification.websiteId,
      orderId: verification.orderId,
      productId: verification.productId,
      version: verification.version,
      amountPaise: verification.amountPaise,
      currency: verification.currency || "INR",
      purchaseOption: verification.purchaseOption || "download_video",
      personalizationHash: "none",
    },
  });

  // Output only the purchase proof and expiry - never the secret
  console.log(JSON.stringify({
    orderId: issued.payload.orderId,
    productId: issued.payload.productId,
    version: issued.payload.version,
    amountPaise: issued.payload.amountPaise,
    currency: issued.payload.currency,
    purchaseOption: issued.payload.purchaseOption,
    purchaseProof: issued.purchaseProof,
    expiresAt: issued.expiresAt,
  }, null, 2));
}

main().catch(err => {
  console.error(JSON.stringify({ error: err.message, code: err.code }));
  process.exit(1);
});
