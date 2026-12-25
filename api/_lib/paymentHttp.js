import { PaymentError } from "./paymentErrors.js";

export const MAX_JSON_BODY_BYTES = 8192;

export const readJsonBody = (req, { limitBytes = MAX_JSON_BODY_BYTES } = {}) =>
  new Promise((resolveBody, rejectBody) => {
    const contentType = req.headers?.["content-type"];
    if (contentType && !String(contentType).toLowerCase().includes("application/json")) {
      rejectBody(new PaymentError("Request body must be JSON.", "VALIDATION"));
      return;
    }
    const chunks = [];
    let received = 0;
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > limitBytes) {
        rejectBody(new PaymentError("Request body is too large.", "PAYLOAD_TOO_LARGE"));
        req.destroy?.();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) {
        rejectBody(new PaymentError("Request body must be valid JSON.", "VALIDATION"));
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          rejectBody(new PaymentError("Request body must be a JSON object.", "VALIDATION"));
          return;
        }
        resolveBody(parsed);
      } catch {
        rejectBody(new PaymentError("Request body must be valid JSON.", "VALIDATION"));
      }
    });
    req.on("error", () => rejectBody(new PaymentError("Request body could not be read.", "VALIDATION")));
  });

export const readRawBody = (req, { limitBytes = 65536 } = {}) =>
  new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let received = 0;
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > limitBytes) {
        rejectBody(new PaymentError("Request body is too large.", "PAYLOAD_TOO_LARGE"));
        req.destroy?.();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", () => rejectBody(new PaymentError("Request body could not be read.", "VALIDATION")));
  });

export const sendJson = (res, status, payload) => {
  let body;
  try {
    body = JSON.stringify(payload);
  } catch {
    body = JSON.stringify({ error: { code: "INTERNAL", message: "Something went wrong." } });
    status = 500;
  }
  res.statusCode = status;
  if (typeof res.setHeader === "function") {
    try {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
    } catch {
      // Headers may already be sent; continue to end the response.
    }
  }
  try {
    res.end(body);
  } catch {
    // Response may already be closed; nothing more to do.
  }
};

export const sendError = (res, error) => {
  try {
    if (error instanceof PaymentError) {
      sendJson(res, error.status, error.toSafeResponse());
      return;
    }
    sendJson(res, 500, { error: { code: "INTERNAL", message: "Something went wrong." } });
  } catch {
    // Last-resort fallback: try to end the response with a minimal body.
    if (typeof res.end === "function") {
      try {
        res.end('{"error":{"code":"INTERNAL","message":"Something went wrong."}}');
      } catch {
        // Nothing more we can do.
      }
    }
  }
};

export const assertMethod = (req, method) => {
  if (req.method !== method) {
    throw new PaymentError("Method not allowed.", "METHOD_NOT_ALLOWED");
  }
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9]{7,15}$/;

const sanitizePhone = (phone) => String(phone || "").replace(/[\s-]/g, "");

const rejectUnknownKeys = (body, allowedKeys) => {
  const unknown = Object.keys(body).filter((key) => !allowedKeys.includes(key));
  if (unknown.length > 0) {
    throw new PaymentError("Request contains unsupported fields.", "VALIDATION");
  }
};

export const validateCheckoutBody = (body) => {
  rejectUnknownKeys(body, ["productId", "customerName", "customerEmail", "customerPhone", "idempotencyKey", "amountPaise", "purchaseOption", "personalization", "legalConsent"]);
  const productId = String(body.productId || "").trim();
  const customerName = String(body.customerName || "").trim();
  const customerEmail = String(body.customerEmail || "").trim().toLowerCase();
  const customerPhoneRaw = body.customerPhone ? String(body.customerPhone).trim() : "";
  const customerPhone = sanitizePhone(customerPhoneRaw);
  const idempotencyKey = String(body.idempotencyKey || "").trim();
  if (!/^[a-z0-9][a-z0-9-]*$/.test(productId)) {
    throw new PaymentError("Invalid product.", "VALIDATION_PRODUCT_INVALID");
  }
  if (customerName.length < 1) {
    throw new PaymentError("Your name is required.", "VALIDATION_NAME_MISSING");
  }
  if (customerName.length > 80) {
    throw new PaymentError("Name is too long.", "VALIDATION_NAME_TOO_LONG");
  }
  if (!customerEmail) {
    throw new PaymentError("Your email is required.", "VALIDATION_EMAIL_MISSING");
  }
  if (customerEmail.length > 254 || !EMAIL_PATTERN.test(customerEmail)) {
    throw new PaymentError("Invalid email address.", "VALIDATION_EMAIL_INVALID");
  }
  if (customerPhoneRaw && !customerPhone) {
    throw new PaymentError("Invalid mobile number format.", "VALIDATION_PHONE_INVALID");
  }
  if (customerPhone && !PHONE_PATTERN.test(customerPhone)) {
    throw new PaymentError("Invalid mobile number format.", "VALIDATION_PHONE_INVALID");
  }
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
    throw new PaymentError("Invalid idempotency key.", "VALIDATION");
  }
  let amountPaise;
  if (body.amountPaise !== undefined) {
    if (!Number.isInteger(body.amountPaise) || body.amountPaise < 0) {
      throw new PaymentError("Invalid amount.", "VALIDATION");
    }
    amountPaise = body.amountPaise;
  }
  const purchaseOption = body.purchaseOption ? String(body.purchaseOption).trim() : "download_source";
  if (!["share_gift", "download_video", "download_source"].includes(purchaseOption)) {
    throw new PaymentError("Invalid purchase option.", "VALIDATION_OPTION_INVALID");
  }
    const personalization = body.personalization ? {
    recipientName: String(body.personalization.recipientName || "").slice(0, 40),
    senderName: String(body.personalization.senderName || "").slice(0, 40),
    message: String(body.personalization.message || "").slice(0, 220),
    colorPreset: String(body.personalization.colorPreset || "crimson"),
    theme: String(body.personalization.theme || "classic").slice(0, 40),
    musicTrack: String(body.personalization.musicTrack || "auto").slice(0, 40),
  } : undefined;
  let legalConsent;
  if (body.legalConsent !== undefined) {
    const consent = body.legalConsent;
    if (!consent || typeof consent !== "object" || Array.isArray(consent)) {
      throw new PaymentError("Invalid legal consent.", "VALIDATION");
    }
    rejectUnknownKeys(consent, ["policyVersion", "acceptedAt"]);
    const policyVersion = String(consent.policyVersion || "").trim();
    const acceptedAt = String(consent.acceptedAt || "").trim();
    const acceptedTime = Date.parse(acceptedAt);
    const nowMs = Date.now();
    if (!/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/.test(policyVersion)) {
      throw new PaymentError("Invalid policy version.", "VALIDATION");
    }
    if (!Number.isFinite(acceptedTime) || acceptedTime > nowMs + 5 * 60 * 1000 || acceptedTime < nowMs - 24 * 60 * 60 * 1000) {
      throw new PaymentError("Invalid consent timestamp.", "VALIDATION");
    }
    legalConsent = { policyVersion, acceptedAt: new Date(acceptedTime).toISOString() };
  }
  return {
    productId,
    customer: { name: customerName, email: customerEmail, phone: customerPhone || undefined },
    idempotencyKey,
    clientAmountPaise: amountPaise,
    purchaseOption,
    personalization,
    legalConsent,
  };
};

export const validateOrderLookupBody = (body, { withOutcome = false } = {}) => {
  rejectUnknownKeys(body, withOutcome ? ["orderId", "accessToken", "outcome", "purchaseProof"] : ["orderId", "accessToken", "purchaseProof"]);
  const orderId = String(body.orderId || "").trim();
  const accessToken = String(body.accessToken || "");
  const purchaseProof = body.purchaseProof ? String(body.purchaseProof) : "";
  if (purchaseProof.length > 4096) {
    throw new PaymentError("Invalid purchase authorization.", "VALIDATION");
  }
  if (!/^[A-Za-z0-9_-]{3,45}$/.test(orderId)) {
    throw new PaymentError("Order not found.", "NOT_FOUND");
  }
  if (withOutcome) {
    const outcome = String(body.outcome || "").trim();
    if (!["success", "failed", "pending", "cancelled", "expire", "refund"].includes(outcome)) {
      throw new PaymentError("Invalid simulation outcome.", "VALIDATION");
    }
    return { orderId, accessToken, outcome, purchaseProof };
  }
  return { orderId, accessToken, purchaseProof };
};
