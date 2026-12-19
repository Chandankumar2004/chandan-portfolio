import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { PaymentError } from "./paymentErrors.js";

export const MAX_WEBHOOK_BODY_BYTES = 65536;
export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;

export const WEBHOOK_EVENT_TYPES = [
  "PAYMENT_SUCCESS_WEBHOOK",
  "PAYMENT_FAILED_WEBHOOK",
  "PAYMENT_USER_CANCELLED_WEBHOOK",
  "REFUND_SUCCESS_WEBHOOK",
  "REFUND_FAILED_WEBHOOK",
  "REFUND_PENDING_WEBHOOK",
];

export const computeWebhookSignature = (secret, timestamp, rawBody) =>
  createHmac("sha256", String(secret)).update(`${timestamp}${rawBody}`).digest("base64");

export const verifyWebhookSignature = ({ secret, timestamp, signature, rawBody }) => {
  if (!secret || !timestamp || !signature || typeof rawBody !== "string") return false;
  const expected = computeWebhookSignature(secret, timestamp, rawBody);
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(String(signature), "utf8");
  if (expectedBuffer.length !== actualBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export const timestampToSeconds = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return numeric > 1e11 ? Math.floor(numeric / 1000) : Math.floor(numeric);
};

const isTimestampFresh = (timestamp, nowSeconds, toleranceSeconds) => {
  const seconds = timestampToSeconds(timestamp);
  if (seconds === null) return false;
  return Math.abs(nowSeconds - seconds) <= toleranceSeconds;
};

export const createInMemoryEventTracker = () => {
  const seen = new Set();
  return {
    fingerprint(rawBody) {
      return createHash("sha256").update(rawBody).digest("hex");
    },
    has(fingerprint) {
      return seen.has(fingerprint);
    },
    add(fingerprint) {
      seen.add(fingerprint);
    },
    _size() {
      return seen.size;
    },
  };
};

const extractOrderId = (payload) => {
  const orderId = payload?.data?.order?.order_id || payload?.data?.order_id || payload?.order_id || null;
  return typeof orderId === "string" && /^[A-Za-z0-9_-]{3,45}$/.test(orderId) ? orderId : null;
};

export const createCashfreeWebhookHandler = ({
  secret,
  secrets = [],
  verificationService,
  toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  eventTracker = null,
  now = () => Math.floor(Date.now() / 1000),
  logger = console,
}) => {
  const log = (entry) => {
    try {
      logger.info?.(JSON.stringify({ event: "payment_webhook", ...entry }));
    } catch {
      // Logging must never break webhook acknowledgement.
    }
  };
  const candidates = secrets.length ? secrets : secret ? [secret] : [];

  return async ({ rawBody, headers = {} }) => {
    const raw = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody || "");
    if (Buffer.byteLength(raw, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
      return { status: 413, body: { ok: false, error: "PAYLOAD_TOO_LARGE" } };
    }
    const timestamp = headers["x-webhook-timestamp"];
    const signature = headers["x-webhook-signature"];
    if (!timestamp || !signature) {
      return { status: 400, body: { ok: false, error: "MISSING_SIGNATURE_HEADERS" } };
    }
    if (!isTimestampFresh(timestamp, now(), toleranceSeconds)) {
      log({ outcome: "stale_timestamp" });
      return { status: 400, body: { ok: false, error: "STALE_TIMESTAMP" } };
    }
    if (!candidates.some((candidate) => verifyWebhookSignature({ secret: candidate, timestamp, signature, rawBody: raw }))) {
      log({ outcome: "invalid_signature" });
      return { status: 401, body: { ok: false, error: "INVALID_SIGNATURE" } };
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return { status: 400, body: { ok: false, error: "MALFORMED_JSON" } };
    }

    const eventType = typeof payload?.type === "string" ? payload.type : "";
    const orderId = extractOrderId(payload);

    let duplicate = false;
    if (eventTracker) {
      const fingerprint = eventTracker.fingerprint(raw);
      duplicate = eventTracker.has(fingerprint);
      eventTracker.add(fingerprint);
    }

    if (!WEBHOOK_EVENT_TYPES.includes(eventType) || !orderId) {
      log({ outcome: "ignored", type: eventType || null, orderId, duplicate });
      return { status: 200, body: { ok: true, ignored: true, duplicate } };
    }

    let result;
    try {
      result = await verificationService.verify({ orderId, source: "webhook" });
    } catch (error) {
      if (error instanceof PaymentError && error.code === "NOT_FOUND") {
        log({ outcome: "unknown_order", type: eventType, orderId, duplicate });
        return { status: 200, body: { ok: true, ignored: true, duplicate } };
      }
      log({ outcome: "verification_error", type: eventType, orderId, duplicate });
      return { status: 502, body: { ok: false, error: "VERIFICATION_UNAVAILABLE" } };
    }

    const gatewayUnavailable =
      result.status === "unverified" &&
      (result.reason === "GATEWAY_UNAVAILABLE" || result.reason === "GATEWAY_TIMEOUT");
    log({
      outcome: result.status,
      type: eventType,
      orderId,
      verified: result.verified,
      reason: result.reason,
      duplicate,
    });
    if (gatewayUnavailable) {
      return { status: 502, body: { ok: false, error: "VERIFICATION_UNAVAILABLE" } };
    }
    return {
      status: 200,
      body: {
        ok: true,
        duplicate,
        orderId,
        verified: result.verified,
        status: result.status,
        downloadEligible: result.downloadEligible,
      },
    };
  };
};
