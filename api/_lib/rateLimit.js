import { PaymentError } from "./paymentErrors.js";

// Per-instance in-memory rate limiting. Serverless instances do not share
// memory, so this is best-effort abuse damping only — not a distributed
// quota. Production enforcement should also rely on the platform/gateway.

const buckets = new Map();
const MAX_BUCKETS = 10000;

export const getClientIp = (req) => {
  const forwarded = req?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 128);
  }
  return String(req?.socket?.remoteAddress || req?.ip || "unknown").slice(0, 128);
};

export const assertRateLimit = (req, { key, limit, windowMs = 60000, now = () => Date.now() } = {}) => {
  const bucketKey = `${key}|${getClientIp(req)}`;
  const timestamp = now();
  const existing = buckets.get(bucketKey);
  if (!existing || timestamp - existing.windowStart >= windowMs) {
    if (buckets.size >= MAX_BUCKETS) buckets.clear();
    buckets.set(bucketKey, { windowStart: timestamp, count: 1 });
    return;
  }
  existing.count += 1;
  if (existing.count > limit) {
    throw new PaymentError("Too many requests. Please wait a moment and try again.", "RATE_LIMITED");
  }
};

export const __resetRateLimitsForTests = () => buckets.clear();
