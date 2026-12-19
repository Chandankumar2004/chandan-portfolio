import { createHash, randomBytes } from "node:crypto";

import { PaymentError } from "./paymentErrors.js";

export const ORDER_STATUSES = ["pending", "paid", "failed", "cancelled", "expired"];
export const DEFAULT_ORDER_TTL_MS = 30 * 60 * 1000;

const PREFIX_PATTERN = /^[A-Z][A-Z0-9]{1,5}$/;
const STATUS_MAP = {
  PAID: "paid",
  SUCCESS: "paid",
  SUCCEEDED: "paid",
  COMPLETED: "paid",
  FAILED: "failed",
  FAILURE: "failed",
  CANCELLED: "cancelled",
  CANCELED: "cancelled",
  EXPIRED: "expired",
  ACTIVE: "pending",
  PENDING: "pending",
  PROCESSING: "pending",
  CREATED: "pending",
};

export const normalizePaymentStatus = (rawStatus) => {
  const key = String(rawStatus || "").trim().toUpperCase();
  if (STATUS_MAP[key]) return STATUS_MAP[key];
  return "failed";
};

export const generateOrderId = (prefix, { now = () => new Date(), random = randomBytes } = {}) => {
  if (!PREFIX_PATTERN.test(String(prefix || ""))) {
    throw new PaymentError("Invalid order prefix.", "CONFIG");
  }
  const date = now();
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const timePart = date.getTime().toString(36).toUpperCase();
  const randomPart = random(6).toString("hex").toUpperCase();
  const orderId = `${prefix}-${yyyy}${mm}${dd}-${timePart}-${randomPart}`;
  if (orderId.length > 45) {
    throw new PaymentError("Generated order ID is too long.", "CONFIG");
  }
  return orderId;
};

export const isValidOrderId = (orderId, prefix) => {
  if (typeof orderId !== "string") return false;
  if (orderId.length < 3 || orderId.length > 45) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(orderId)) return false;
  if (prefix && !orderId.startsWith(`${prefix}-`)) return false;
  return true;
};

export const generateAccessToken = (random = randomBytes) => random(24).toString("hex");

export const hashAccessToken = (token) => createHash("sha256").update(String(token)).digest("hex");

export const generateAnonymousCustomerId = (random = randomBytes) => `cust_${random(10).toString("hex")}`;
