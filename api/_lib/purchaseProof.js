import { createHmac, randomBytes, timingSafeEqual, createCipheriv, createDecipheriv } from "node:crypto";

import { PaymentError } from "./paymentErrors.js";

export const PURCHASE_PROOF_PURPOSE = "purchase-proof";
export const PURCHASE_PROOF_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const RECOVERY_PROOF_PURPOSE = "purchase-recovery";
export const RECOVERY_PROOF_TTL_MS = 365 * 24 * 60 * 60 * 1000;
export const SHARE_GIFT_PROOF_PURPOSE = "share-gift";
export const SHARE_GIFT_PROOF_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const base64UrlEncode = (value) => Buffer.from(value, "utf8").toString("base64url");
const base64UrlDecode = (value) => Buffer.from(value, "base64url").toString("utf8");
const hmacBase64Url = (secret, data) => createHmac("sha256", String(secret)).update(data).digest("base64url");

export const getPurchaseProofSecret = (env = process.env) => {
  const secret = String(env.PURCHASE_PROOF_SECRET || "").trim();
  if (secret.length < 16) {
    throw new PaymentError("Missing server configuration: PURCHASE_PROOF_SECRET.", "CONFIG");
  }
  return secret;
};

// Derive encryption key from secret (for personalization data encryption)
const deriveEncryptionKey = (secret) => createHmac("sha256", secret).update("personalization-encryption").digest();

// Encrypt personalization data using AES-GCM
const encryptPersonalization = (secret, personalization) => {
  const key = deriveEncryptionKey(secret);
  const iv = randomBytes(12); // 96-bit IV for GCM
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(personalization), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Format: iv + ciphertext + authTag (all base64url)
  return base64UrlEncode(Buffer.concat([iv, ciphertext, authTag]).toString("base64"));
};

// Decrypt personalization data
const decryptPersonalization = (secret, encrypted) => {
  try {
    const key = deriveEncryptionKey(secret);
    const data = Buffer.from(base64UrlDecode(encrypted), "base64");
    const iv = data.subarray(0, 12);
    const authTag = data.subarray(-16);
    const ciphertext = data.subarray(12, -16);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(plaintext.toString("utf8"));
  } catch {
    return null;
  }
};

const issueSignedProof = ({ secret, binding, purpose, now, ttlMs }) => {
  const issuedAt = Math.floor(now().getTime() / 1000);
  const payload = {
    v: 1,
    purpose,
    websiteId: binding.websiteId,
    orderId: binding.orderId,
    productId: binding.productId,
    version: binding.version,
    amountPaise: binding.amountPaise,
    currency: binding.currency || "INR",
    purchaseOption: binding.purchaseOption || "download_source",
    personalizationHash: binding.personalizationHash || "none",
    iat: issuedAt,
    exp: issuedAt + Math.floor(ttlMs / 1000),
    jti: randomBytes(12).toString("hex"),
  };
  
  if (binding.personalization && (purpose === SHARE_GIFT_PROOF_PURPOSE || purpose === RECOVERY_PROOF_PURPOSE || purpose === PURCHASE_PROOF_PURPOSE)) {
    payload.personalizationEnc = encryptPersonalization(secret, binding.personalization);
  }
  
  const payloadSegment = base64UrlEncode(JSON.stringify(payload));
  const signature = hmacBase64Url(secret, payloadSegment);
  return {
    purchaseProof: `${payloadSegment}.${signature}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    payload,
  };
};

export const issuePurchaseProof = ({ secret, binding, now = () => new Date(), ttlMs = PURCHASE_PROOF_TTL_MS }) =>
  issueSignedProof({ secret, binding, purpose: PURCHASE_PROOF_PURPOSE, now, ttlMs });

export const issueRecoveryProof = ({ secret, binding, now = () => new Date(), ttlMs = RECOVERY_PROOF_TTL_MS }) =>
  issueSignedProof({ secret, binding, purpose: RECOVERY_PROOF_PURPOSE, now, ttlMs });

export const issueShareGiftProof = ({ secret, binding, now = () => new Date(), ttlMs = SHARE_GIFT_PROOF_TTL_MS }) =>
  issueSignedProof({ secret, binding, purpose: SHARE_GIFT_PROOF_PURPOSE, now, ttlMs });

const forbidden = () => new PaymentError("Purchase authorization is required.", "FORBIDDEN");

const verifySignedProof = ({ secret, token, purpose, websiteId, orderId, expectedPurchaseOption, now }) => {
  if (!secret || typeof token !== "string") throw forbidden();
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw forbidden();
  const [payloadSegment, signature] = parts;
  const expected = hmacBase64Url(secret, payloadSegment);
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(signature, "utf8");
  if (expectedBuffer.length !== actualBuffer.length || !timingSafeEqual(expectedBuffer, actualBuffer)) {
    throw forbidden();
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  } catch {
    throw forbidden();
  }
  if (
    !payload ||
    payload.v !== 1 ||
    payload.purpose !== purpose ||
    payload.websiteId !== websiteId ||
    payload.orderId !== orderId ||
    !Number.isInteger(payload.iat) ||
    !Number.isInteger(payload.exp) ||
    (expectedPurchaseOption && payload.purchaseOption !== expectedPurchaseOption)
  ) {
    throw forbidden();
  }
  const nowSeconds = Math.floor(now().getTime() / 1000);
  if (payload.iat > nowSeconds + 60 || payload.exp <= nowSeconds) throw forbidden();
  if (payload.personalizationEnc) {
    const personalization = decryptPersonalization(secret, payload.personalizationEnc);
    if (personalization) {
      payload.recipientName = personalization.recipientName;
      payload.senderName = personalization.senderName;
      payload.message = personalization.message;
      payload.colorPreset = personalization.colorPreset;
      payload.format = personalization.format;
      payload.theme = personalization.theme;
      payload.musicTrack = personalization.musicTrack;
    }
  }
  return payload;
};

export const verifyPurchaseProof = ({ secret, purchaseProof, websiteId, orderId, expectedPurchaseOption, now = () => new Date() }) =>
  verifySignedProof({ secret, token: purchaseProof, purpose: PURCHASE_PROOF_PURPOSE, websiteId, orderId, expectedPurchaseOption, now });

export const verifyRecoveryProof = ({ secret, recoveryProof, websiteId, orderId, now = () => new Date() }) =>
  verifySignedProof({ secret, token: recoveryProof, purpose: RECOVERY_PROOF_PURPOSE, websiteId, orderId, now });

export const verifyShareGiftProof = ({ secret, shareProof, websiteId, orderId, now = () => new Date() }) => {
  const payload = verifySignedProof({ secret, token: shareProof, purpose: SHARE_GIFT_PROOF_PURPOSE, websiteId, orderId, now });
  // Decrypt personalization data if present
  if (payload.personalizationEnc) {
    const personalization = decryptPersonalization(secret, payload.personalizationEnc);
    if (personalization) {
      payload.recipientName = personalization.recipientName;
      payload.senderName = personalization.senderName;
      payload.message = personalization.message;
      payload.colorPreset = personalization.colorPreset;
    }
  }
  return payload;
};
