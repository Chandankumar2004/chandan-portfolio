export const PAYMENT_ERROR_STATUS = {
  VALIDATION: 400,
  VALIDATION_NAME_MISSING: 400,
  VALIDATION_NAME_TOO_LONG: 400,
  VALIDATION_EMAIL_MISSING: 400,
  VALIDATION_EMAIL_INVALID: 400,
  VALIDATION_PHONE_MISSING: 400,
  VALIDATION_PHONE_INVALID: 400,
  VALIDATION_PRODUCT_INVALID: 400,
  VALIDATION_OPTION_INVALID: 400,
  PRICE_MISMATCH: 400,
  FREE_PRODUCT: 400,
  PRODUCT_NOT_AVAILABLE: 400,
  IDEMPOTENCY_CONFLICT: 409,
  NOT_FOUND: 404,
  SOURCE_NOT_FOUND: 404,
  FORBIDDEN: 403,
  MOCK_DISABLED: 403,
  METHOD_NOT_ALLOWED: 405,
  RATE_LIMITED: 429,
  PAYLOAD_TOO_LARGE: 413,
  SIZE_LIMIT: 413,
  PAYMENT_NOT_VERIFIED: 403,
  TOKEN_INVALID: 401,
  TOKEN_EXPIRED: 401,
  CONFIG: 500,
  UPSTREAM: 502,
  NETWORK_FAILURE: 502,
  SERVICE_UNAVAILABLE: 502,
  TIMEOUT: 504,
  PAYMENT_CANCELLED: 400,
  PAYMENT_DECLINED: 400,
  PAYMENT_PENDING: 400,
  PAYMENT_VERIFICATION_FAILED: 400,
  UNSUPPORTED: 400,
};

const SAFE_MESSAGES = {
  VALIDATION: "The request is invalid.",
  VALIDATION_NAME_MISSING: "Your name is required.",
  VALIDATION_NAME_TOO_LONG: "Name is too long.",
  VALIDATION_EMAIL_MISSING: "Your email is required.",
  VALIDATION_EMAIL_INVALID: "Invalid email address.",
  VALIDATION_PHONE_MISSING: "A mobile number is required for checkout.",
  VALIDATION_PHONE_INVALID: "Invalid mobile number format.",
  VALIDATION_PRODUCT_INVALID: "Invalid product.",
  VALIDATION_OPTION_INVALID: "Invalid purchase option.",
  PRICE_MISMATCH: "The submitted amount does not match the catalogue price.",
  FREE_PRODUCT: "Free products do not use paid checkout.",
  PRODUCT_NOT_AVAILABLE: "This product is not available for purchase.",
  IDEMPOTENCY_CONFLICT: "This submission conflicts with an earlier order.",
  NOT_FOUND: "Order not found.",
  SOURCE_NOT_FOUND: "The requested source archive is unavailable.",
  FORBIDDEN: "Access to this order is not allowed.",
  MOCK_DISABLED: "Payment simulation is disabled.",
  METHOD_NOT_ALLOWED: "Method not allowed.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  PAYLOAD_TOO_LARGE: "Request body is too large.",
  SIZE_LIMIT: "The requested file exceeds the maximum allowed size.",
  PAYMENT_NOT_VERIFIED: "This purchase is not verified for download.",
  TOKEN_INVALID: "The download token is invalid.",
  TOKEN_EXPIRED: "The download token has expired. Please request a new one.",
  CONFIG: "Payment service is not configured.",
  UPSTREAM: "Payment service is unavailable.",
  TIMEOUT: "Payment provider timed out.",
  UNSUPPORTED: "This payment operation is not supported in the current mode.",
  PAYMENT_CANCELLED: "Your payment was cancelled.",
  PAYMENT_DECLINED: "Your payment was declined.",
  PAYMENT_PENDING: "Your payment is still being processed.",
  PAYMENT_VERIFICATION_FAILED: "Your payment could not be verified.",
  NETWORK_FAILURE: "Network connection failed.",
  SERVICE_UNAVAILABLE: "Service is temporarily unavailable.",
};

export class PaymentError extends Error {
  constructor(message, code = "UPSTREAM") {
    super(message || SAFE_MESSAGES[code] || SAFE_MESSAGES.UPSTREAM);
    this.name = "PaymentError";
    this.code = code;
    this.status = PAYMENT_ERROR_STATUS[code] || 500;
  }

  toSafeResponse() {
    return {
      error: {
        code: this.code,
        message: SAFE_MESSAGES[this.code] || SAFE_MESSAGES.UPSTREAM,
      },
    };
  }
}

export const paymentError = (code, detail) => new PaymentError(detail || SAFE_MESSAGES[code], code);
