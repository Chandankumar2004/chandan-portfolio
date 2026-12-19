import { isProductionEnv } from "./localStorage.js";
import { PaymentError } from "./paymentErrors.js";

export const PAYMENT_MODES = ["mock", "cashfree"];
export const CASHFREE_API_VERSION = "2026-01-01";
export const CASHFREE_BASE_URLS = {
  sandbox: "https://sandbox.cashfree.com/pg/orders",
  production: "https://api.cashfree.com/pg/orders",
};

const normalizeBoolean = (value) => {
  const v = String(value || "").trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  throw new PaymentError("Invalid boolean value. Expected true/false/1/0/yes/no/on/off.", "CONFIG");
};

export const resolvePaymentConfig = (env = process.env) => {
  const isProd = isProductionEnv(env);

  let paymentsEnabled;
  if (env.LAB_PAYMENTS_ENABLED !== undefined && env.LAB_PAYMENTS_ENABLED !== "") {
    paymentsEnabled = normalizeBoolean(env.LAB_PAYMENTS_ENABLED);
  } else {
    throw new PaymentError("LAB_PAYMENTS_ENABLED is required. Set to 'true' to require payments or 'false' for development free access.", "CONFIG");
  }

  let paymentMode;
  if (env.LAB_PAYMENT_MODE !== undefined && env.LAB_PAYMENT_MODE !== "") {
    paymentMode = String(env.LAB_PAYMENT_MODE).trim().toLowerCase();
  } else if (isProd && paymentsEnabled) {
    throw new PaymentError("LAB_PAYMENT_MODE is required in production.", "CONFIG");
  } else {
    // Production with payments intentionally disabled defaults to cashfree so
    // the disabled early return below applies without demanding credentials.
    paymentMode = isProd ? "cashfree" : "mock";
  }

  if (!PAYMENT_MODES.includes(paymentMode)) {
    throw new PaymentError("Invalid LAB_PAYMENT_MODE. Expected 'mock' or 'cashfree'.", "CONFIG");
  }
  if (paymentMode === "mock" && isProd) {
    throw new PaymentError("Mock payments are disabled in production.", "CONFIG");
  }
  if (paymentMode === "mock" && paymentsEnabled) {
    throw new PaymentError("Mock payments are disabled when LAB_PAYMENTS_ENABLED=true.", "CONFIG");
  }

  // Production with payments intentionally disabled — fail closed for new
  // purchases but do not crash serverless functions. Cashfree credentials
  // must not be required or validated in this mode. Mock is excluded because
  // it is a non-production test mode and must remain usable when disabled.
  if (!paymentsEnabled && isProd && paymentMode !== "mock") {
    return {
      isProduction: true,
      paymentsEnabled: false,
      paymentMode: "cashfree",
      cashfreeEnv: "sandbox",
    };
  }

  const cashfreeEnvRaw = env.CASHFREE_ENV;
  let cashfreeEnv = "sandbox";
  if (cashfreeEnvRaw !== undefined && cashfreeEnvRaw !== "") {
    cashfreeEnv = normalizeCashfreeEnv(cashfreeEnvRaw);
  } else if (paymentMode === "cashfree") {
    if (isProd) {
      throw new PaymentError("CASHFREE_ENV is required when LAB_PAYMENT_MODE=cashfree in production.", "CONFIG");
    }
  }

  return {
    isProduction: isProd,
    paymentsEnabled,
    paymentMode,
    cashfreeEnv,
  };
};

const normalizeCashfreeEnv = (value) => {
  const envName = String(value || "sandbox").trim().toLowerCase();
  if (envName === "sandbox" || envName === "test") return "sandbox";
  if (envName === "production" || envName === "prod" || envName === "live") return "production";
  throw new PaymentError("Invalid CASHFREE_ENV. Expected 'sandbox' or 'production'.", "CONFIG");
};

export const getCashfreeConfig = (env = process.env) => {
  const clientId = String(env.CASHFREE_CLIENT_ID || "").trim();
  const clientSecret = String(env.CASHFREE_CLIENT_SECRET || "").trim();
  const missing = [];
  if (!clientId) missing.push("CASHFREE_CLIENT_ID");
  if (!clientSecret) missing.push("CASHFREE_CLIENT_SECRET");
  if (missing.length > 0) {
    throw new PaymentError(`Missing server configuration: ${missing.join(", ")}.`, "CONFIG");
  }
  const apiVersion = String(env.CASHFREE_API_VERSION || CASHFREE_API_VERSION).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(apiVersion)) {
    throw new PaymentError("Invalid CASHFREE_API_VERSION. Expected YYYY-MM-DD.", "CONFIG");
  }
  const config = resolvePaymentConfig(env);
  if (config.paymentMode !== "cashfree") {
    throw new PaymentError("Cashfree config requested but payment mode is not 'cashfree'.", "CONFIG");
  }
  // Payment-method restriction for the order. If CASHFREE_PAYMENT_METHODS is set it is
  // authoritative (comma-separated Cashfree modes, or empty to allow all). Otherwise:
  // sandbox defaults to cards + UPI so test cards are available; production keeps its
  // existing conservative UPI-only default unless explicitly overridden.
  const rawMethods = env.CASHFREE_PAYMENT_METHODS;
  let paymentMethods;
  if (rawMethods !== undefined && rawMethods !== null) {
    paymentMethods = String(rawMethods).trim() === "" ? "" : String(rawMethods).trim();
  } else if (config.cashfreeEnv === "sandbox") {
    paymentMethods = "cc,dc,upi";
  } else {
    paymentMethods = "upi";
  }
  return {
    clientId,
    clientSecret,
    environment: config.cashfreeEnv,
    apiVersion,
    baseUrl: CASHFREE_BASE_URLS[config.cashfreeEnv],
    paymentMethods,
  };
};

export { resolvePaymentConfig as default };

export const resolvePaymentMode = (env = process.env) => resolvePaymentConfig(env).paymentMode;

export const assertMockAllowed = (env = process.env) => {
  const config = resolvePaymentConfig(env);
  if (config.isProduction) {
    throw new PaymentError("Mock payments are disabled in production.", "CONFIG");
  }
};