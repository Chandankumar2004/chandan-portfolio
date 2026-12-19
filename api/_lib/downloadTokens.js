import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { PaymentError } from "./paymentErrors.js";

export const DOWNLOAD_TOKEN_PURPOSE = "zip-download";
export const DOWNLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;

const base64UrlEncode = (value) => Buffer.from(value, "utf8").toString("base64url");

const hmacBase64Url = (secret, data) => createHmac("sha256", String(secret)).update(data).digest("base64url");

export const getDownloadTokenSecret = (env = process.env) => {
  const secret = String(env.DOWNLOAD_TOKEN_SECRET || "").trim();
  if (secret.length < 16) {
    throw new PaymentError("Missing server configuration: DOWNLOAD_TOKEN_SECRET.", "CONFIG");
  }
  return secret;
};

export const issueDownloadToken = ({ secret, binding, now = () => new Date(), ttlMs = DOWNLOAD_TOKEN_TTL_MS }) => {
  const issuedAt = Math.floor(now().getTime() / 1000);
  const payload = {
    v: 1,
    purpose: DOWNLOAD_TOKEN_PURPOSE,
    websiteId: binding.websiteId,
    orderId: binding.orderId || null,
    productId: binding.productId,
    version: binding.version,
    amountPaise: binding.amountPaise,
    currency: binding.currency || "INR",
    iat: issuedAt,
    exp: issuedAt + Math.floor(ttlMs / 1000),
    jti: randomBytes(12).toString("hex"),
  };
  const payloadSegment = base64UrlEncode(JSON.stringify(payload));
  const signature = hmacBase64Url(secret, payloadSegment);
  return {
    token: `${payloadSegment}.${signature}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    payload,
  };
};

const decodeSegment = (segment) => {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

export const verifyDownloadToken = ({ secret, token, websiteId, now = () => new Date() }) => {
  if (typeof token !== "string") {
    throw new PaymentError("The download token is invalid.", "TOKEN_INVALID");
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new PaymentError("The download token is invalid.", "TOKEN_INVALID");
  }
  const [payloadSegment, signature] = parts;
  const expected = hmacBase64Url(secret, payloadSegment);
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(signature, "utf8");
  if (expectedBuffer.length !== actualBuffer.length || !timingSafeEqual(expectedBuffer, actualBuffer)) {
    throw new PaymentError("The download token is invalid.", "TOKEN_INVALID");
  }
  const payload = decodeSegment(payloadSegment);
  if (
    !payload ||
    payload.v !== 1 ||
    payload.purpose !== DOWNLOAD_TOKEN_PURPOSE ||
    payload.websiteId !== websiteId ||
    typeof payload.productId !== "string" ||
    typeof payload.version !== "string" ||
    !Number.isInteger(payload.amountPaise) ||
    payload.currency !== "INR" ||
    !Number.isInteger(payload.iat) ||
    !Number.isInteger(payload.exp)
  ) {
    throw new PaymentError("The download token is invalid.", "TOKEN_INVALID");
  }
  const nowSeconds = Math.floor(now().getTime() / 1000);
  if (payload.iat > nowSeconds + 60) {
    throw new PaymentError("The download token is invalid.", "TOKEN_INVALID");
  }
  if (payload.exp <= nowSeconds) {
    throw new PaymentError("The download token has expired.", "TOKEN_EXPIRED");
  }
  return payload;
};
