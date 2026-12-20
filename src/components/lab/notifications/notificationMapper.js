import { NOTIFICATION_TYPE } from "./notificationTypes.js";

export const mapErrorToNotification = (error) => {
  const code = error?.code || "";
  const message = error?.message || "Something went wrong.";

  const fallback = {
    type: NOTIFICATION_TYPE.ERROR,
    title: "Something went wrong",
    body: message || "Please try again later.",
    action: "Retry",
    duration: NOTIFICATION_TYPE.ERROR.DURATION,
    permanent: false,
  };

  const specificValidationMessages = {
    VALIDATION_NAME_MISSING: {
      title: "Name required",
      body: "Please enter your name before continuing.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_NAME_TOO_LONG: {
      title: "Name too long",
      body: "Please shorten your name to 80 characters or fewer.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_EMAIL_MISSING: {
      title: "Email required",
      body: "Please enter your email address before continuing.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_EMAIL_INVALID: {
      title: "Invalid email",
      body: "Please enter a valid email address.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_PHONE_MISSING: {
      title: "Mobile number required",
      body: "Please enter your mobile number before continuing.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_PHONE_INVALID: {
      title: "Invalid mobile number",
      body: "Please enter a valid mobile number (7\u201315 digits, optional leading +).",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_PRODUCT_INVALID: {
      title: "Invalid product",
      body: "The selected product could not be identified. Please choose a product from the catalogue.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    VALIDATION_OPTION_INVALID: {
      title: "Invalid purchase option",
      body: "The selected purchase option is not valid for this product.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
  };

  const mappings = {
    ...specificValidationMessages,
    VALIDATION: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Invalid request",
      body: message || "The submitted details are missing or incorrect. Please check and try again.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PRICE_MISMATCH: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Amount mismatch",
      body: "The amount does not match the catalogue price. Please refresh and try again.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PRODUCT_NOT_AVAILABLE: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Product unavailable",
      body: "This product is not available for purchase right now.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENTS_DISABLED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Checkout unavailable",
      body: "Checkout is not currently available. Please try again later.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENT_NOT_VERIFIED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment not verified",
      body: "This purchase has not been verified. Please complete checkout first.",
      action: "Checkout",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENT_CANCELLED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment cancelled",
      body: "Your payment was cancelled. Please verify your payment status before retrying, as the transaction may still be processing.",
      action: "Checkout",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENT_DECLINED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment declined",
      body: "Your payment was declined by the provider. Please try a different payment method or contact your bank.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENT_PENDING: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment pending",
      body: "Your payment is still being processed. Please check back shortly or contact support.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    PAYMENT_VERIFICATION_FAILED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Verification failed",
      body: "Your payment could not be verified. Please try again or contact support.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    TOKEN_INVALID: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Invalid download token",
      body: "The download token is invalid or has expired. Request a new download.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    TOKEN_EXPIRED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Download token expired",
      body: "The download token has expired. Request a fresh one to retry.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    CONFIG: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment service not configured",
      body: "The payment service is not configured. Contact support if this continues.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    UPSTREAM: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Payment provider unavailable",
      body: "The payment service is temporarily unavailable. Please try again later.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    TIMEOUT: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Request timed out",
      body: "The request took too long. Please check your connection and try again.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    NETWORK_FAILURE: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Network failure",
      body: "Could not connect to the server. Please check your internet connection and try again.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    SERVICE_UNAVAILABLE: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Service unavailable",
      body: "The requested service is temporarily unavailable. Please try again later.",
      action: "Retry",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    RATE_LIMITED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Too many requests",
      body: "Please wait a moment and try again.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    METHOD_NOT_ALLOWED: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Method not allowed",
      body: "This request type is not supported. Please refresh the page.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    FORBIDDEN: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Access not allowed",
      body: "You do not have access to this order or product.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
    NOT_FOUND: {
      type: NOTIFICATION_TYPE.ERROR,
      title: "Not found",
      body: "The requested item could not be found.",
      action: "Dismiss",
      duration: NOTIFICATION_TYPE.ERROR.DURATION,
      permanent: false,
    },
  };

  const mapping = mappings[code];
  if (!mapping) return fallback;

  return {
    type: NOTIFICATION_TYPE.ERROR,
    title: mapping.title,
    body: mapping.body,
    action: mapping.action,
    duration: mapping.duration,
    permanent: mapping.permanent,
  };
};

export const SUCCESS_MESSAGES = {
  PAYMENT_VERIFIED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Payment verified",
    body: "Your payment has been confirmed. Your purchase is unlocked.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  PRODUCT_UNLOCKED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Product unlocked",
    body: "Your purchase is ready. Open your gift or download your files.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  SHARE_GIFT_CREATED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Share Gift link created",
    body: "Your personalized gift link is ready to share.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  SHARE_LINK_COPIED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Link copied",
    body: "The gift link has been copied to your clipboard.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  VIDEO_EXPORT_COMPLETED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Video export completed",
    body: "Your personalized video is ready to download.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  DOWNLOAD_INITIATED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Download started",
    body: "Your file download has begun. Check your browser downloads.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  PURCHASE_RECOVERED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Purchase recovered",
    body: "Your purchase access has been restored.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  PERSONALIZATION_SAVED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Personalization saved",
    body: "Your gift details have been saved.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  SETTINGS_RESET: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Settings reset",
    body: "Your settings have been reset to defaults.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
  CLIPBOARD_COMPLETED: {
    type: NOTIFICATION_TYPE.SUCCESS,
    title: "Copied to clipboard",
    body: "The content has been copied successfully.",
    duration: NOTIFICATION_TYPE.SUCCESS.DURATION,
  },
};
