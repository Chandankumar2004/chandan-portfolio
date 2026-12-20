import assert from "node:assert/strict";
import { test } from "node:test";

import { mapErrorToNotification, SUCCESS_MESSAGES } from "../src/components/lab/notifications/notificationMapper.js";
import { NOTIFICATION_TYPE } from "../src/components/lab/notifications/notificationTypes.js";

// ---- Error code mapping tests ----

test("mapErrorToNotification: VALIDATION_NAME_MISSING maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_NAME_MISSING", message: "Your name is required." });
  assert.equal(n.type, NOTIFICATION_TYPE.ERROR);
  assert.equal(n.title, "Name required");
  assert.equal(n.body, "Please enter your name before continuing.");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: VALIDATION_EMAIL_INVALID maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_EMAIL_INVALID", message: "Invalid email address." });
  assert.equal(n.title, "Invalid email");
  assert.equal(n.body, "Please enter a valid email address.");
});

test("mapErrorToNotification: VALIDATION_PHONE_MISSING maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_PHONE_MISSING", message: "A mobile number is required for checkout." });
  assert.equal(n.title, "Mobile number required");
  assert.equal(n.body, "Please enter your mobile number before continuing.");
});

test("mapErrorToNotification: VALIDATION_PHONE_INVALID maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_PHONE_INVALID", message: "Invalid mobile number format." });
  assert.equal(n.title, "Invalid mobile number");
  assert.equal(n.body, "Please enter a valid mobile number (7\u201315 digits, optional leading +).");
});

test("mapErrorToNotification: VALIDATION_PRODUCT_INVALID maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_PRODUCT_INVALID", message: "Invalid product." });
  assert.equal(n.title, "Invalid product");
  assert.equal(n.body, "The selected product could not be identified. Please choose a product from the catalogue.");
});

test("mapErrorToNotification: VALIDATION_OPTION_INVALID maps to specific message", () => {
  const n = mapErrorToNotification({ code: "VALIDATION_OPTION_INVALID", message: "Invalid purchase option." });
  assert.equal(n.title, "Invalid purchase option");
  assert.equal(n.body, "The selected purchase option is not valid for this product.");
});

test("mapErrorToNotification: PAYMENT_CANCELLED maps to specific message", () => {
  const n = mapErrorToNotification({ code: "PAYMENT_CANCELLED", message: "Payment was cancelled." });
  assert.equal(n.title, "Payment cancelled");
  assert.equal(n.body, "Your payment was cancelled. Please verify your payment status before retrying, as the transaction may still be processing.");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: PAYMENT_DECLINED maps to specific message", () => {
  const n = mapErrorToNotification({ code: "PAYMENT_DECLINED", message: "Payment was declined." });
  assert.equal(n.title, "Payment declined");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: PAYMENT_PENDING maps to specific message", () => {
  const n = mapErrorToNotification({ code: "PAYMENT_PENDING", message: "Payment is pending." });
  assert.equal(n.title, "Payment pending");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: PAYMENT_VERIFICATION_FAILED maps to specific message", () => {
  const n = mapErrorToNotification({ code: "PAYMENT_VERIFICATION_FAILED", message: "Verification failed." });
  assert.equal(n.title, "Verification failed");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: NETWORK_FAILURE maps to specific message", () => {
  const n = mapErrorToNotification({ code: "NETWORK_FAILURE", message: "Network error." });
  assert.equal(n.title, "Network failure");
  assert.equal(n.body, "Could not connect to the server. Please check your internet connection and try again.");
});

test("mapErrorToNotification: SERVICE_UNAVAILABLE maps to specific message", () => {
  const n = mapErrorToNotification({ code: "SERVICE_UNAVAILABLE", message: "Service down." });
  assert.equal(n.title, "Service unavailable");
  assert.equal(n.permanent, false);
});

test("mapErrorToNotification: unknown code falls back to generic message", () => {
  const n = mapErrorToNotification({ code: "UNKNOWN_CODE", message: "Something unexpected happened." });
  assert.equal(n.title, "Something went wrong");
  assert.equal(n.body, "Something unexpected happened.");
});

test("mapErrorToNotification: no error object returns fallback", () => {
  const n = mapErrorToNotification(null);
  assert.equal(n.title, "Something went wrong");
  assert.equal(n.permanent, false);
});

// ---- Success message tests ----

test("SUCCESS_MESSAGES: PAYMENT_VERIFIED has correct structure", () => {
  assert.equal(SUCCESS_MESSAGES.PAYMENT_VERIFIED.type, NOTIFICATION_TYPE.SUCCESS);
  assert.equal(SUCCESS_MESSAGES.PAYMENT_VERIFIED.title, "Payment verified");
  assert.equal(SUCCESS_MESSAGES.PAYMENT_VERIFIED.permanent, undefined);
});

test("SUCCESS_MESSAGES: SHARE_LINK_COPIED is non-permanent success", () => {
  assert.equal(SUCCESS_MESSAGES.SHARE_LINK_COPIED.type, NOTIFICATION_TYPE.SUCCESS);
  assert.equal(SUCCESS_MESSAGES.SHARE_LINK_COPIED.title, "Link copied");
});

test("SUCCESS_MESSAGES: DOWNLOAD_INITIATED does not claim file saved", () => {
  assert.equal(SUCCESS_MESSAGES.DOWNLOAD_INITIATED.title, "Download started");
  assert.match(SUCCESS_MESSAGES.DOWNLOAD_INITIATED.body, /begun|Check your browser downloads/);
  assert.ok(!/saved|complete|finished/.test(SUCCESS_MESSAGES.DOWNLOAD_INITIATED.body));
});
