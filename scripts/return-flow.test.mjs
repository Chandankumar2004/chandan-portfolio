import assert from "node:assert/strict";
import { test } from "node:test";

import { POST_PAYMENT, RETURN_FLOW, isTerminalStatus, resolvePostPaymentAction, returnFlowAction } from "../src/lab/lib/returnFlow.js";

const base = {
  verifyStatus: "forbidden",
  hasPurchaseProof: false,
  hasRecoveryProof: true,
  recoveryAttemptsUsed: 0,
  maxRecoveryAttempts: 6,
  lastRecoverySucceeded: false,
};

test("return page retries recovery after a single failure instead of showing incomplete (share_gift)", () => {
  // Regression: a share_gift order has no purchaseProof at creation, so the
  // first verify returns FORBIDDEN and recovery may fail while the gateway is
  // still reflecting a just-completed payment. The page must retry, not give up.
  const action = returnFlowAction(base);
  assert.equal(action, RETURN_FLOW.RECOVER_OR_RETRY);
  assert.notEqual(action, RETURN_FLOW.INCOMPLETE);
});

test("return page gives up to incomplete only after bounded recovery attempts", () => {
  const action = returnFlowAction({ ...base, recoveryAttemptsUsed: 6 });
  assert.equal(action, RETURN_FLOW.INCOMPLETE);
});

test("return page is incomplete when there is no recovery proof to recover with", () => {
  const action = returnFlowAction({ ...base, hasRecoveryProof: false });
  assert.equal(action, RETURN_FLOW.INCOMPLETE);
});

test("return page re-verifies after a successful recovery", () => {
  const action = returnFlowAction({ ...base, lastRecoverySucceeded: true });
  assert.equal(action, RETURN_FLOW.REVERT_VERIFY);
});

test("return page keeps polling verify when a purchase proof exists but is still forbidden", () => {
  const action = returnFlowAction({ ...base, hasPurchaseProof: true });
  assert.equal(action, RETURN_FLOW.POLL_VERIFY);
});

test("return page proceeds to download on verified", () => {
  const action = returnFlowAction({ ...base, verifyStatus: "verified" });
  assert.equal(action, RETURN_FLOW.PROCEED_DOWNLOAD);
});

test("return page polls verify while pending", () => {
  const action = returnFlowAction({ ...base, verifyStatus: "pending" });
  assert.equal(action, RETURN_FLOW.POLL_VERIFY);
});

test("return page polls verify while unverified and retryable", () => {
  const action = returnFlowAction({ ...base, verifyStatus: "unverified" });
  assert.equal(action, RETURN_FLOW.POLL_VERIFY);
});

test("return page treats terminal statuses as terminal", () => {
  for (const status of ["failed", "cancelled", "expired", "refunded"]) {
    assert.equal(returnFlowAction({ ...base, verifyStatus: status }), RETURN_FLOW.TERMINAL);
    assert.equal(isTerminalStatus(status), true);
  }
  assert.equal(isTerminalStatus("pending"), false);
  assert.equal(isTerminalStatus("verified"), false);
});

test("return page surfaces a service error instead of granting or refusing", () => {
  const action = returnFlowAction({ ...base, verifyStatus: "service-error" });
  assert.equal(action, RETURN_FLOW.SERVICE_ERROR);
});

test("return page is incomplete for an unknown verify status", () => {
  const action = returnFlowAction({ ...base, verifyStatus: "mystery" });
  assert.equal(action, RETURN_FLOW.INCOMPLETE);
});
test("post-payment routing: share_gift never yields a download action", () => {
  // A ₹5 share_gift must never be routed to a file download, with or without a share proof.
  assert.equal(resolvePostPaymentAction({ purchaseOption: "share_gift", verified: true, hasShareProof: true }), POST_PAYMENT.GIFT_LINK);
  assert.equal(resolvePostPaymentAction({ purchaseOption: "share_gift", verified: true, hasShareProof: false }), POST_PAYMENT.NONE);
  const actions = [
    resolvePostPaymentAction({ purchaseOption: "share_gift", verified: true, hasShareProof: true }),
    resolvePostPaymentAction({ purchaseOption: "share_gift", verified: true, hasShareProof: false }),
  ];
  for (const action of actions) {
    assert.notEqual(action, POST_PAYMENT.SOURCE_DOWNLOAD);
    assert.notEqual(action, POST_PAYMENT.VIDEO_EXPORT);
  }
});

test("post-payment routing: download_video unlocks export, download_source initiates ZIP", () => {
  assert.equal(resolvePostPaymentAction({ purchaseOption: "download_video", verified: true, hasShareProof: false }), POST_PAYMENT.VIDEO_EXPORT);
  assert.equal(resolvePostPaymentAction({ purchaseOption: "download_source", verified: true, hasShareProof: false }), POST_PAYMENT.SOURCE_DOWNLOAD);
});

test("post-payment routing: unverified or unknown options yield no action", () => {
  assert.equal(resolvePostPaymentAction({ purchaseOption: "share_gift", verified: false, hasShareProof: true }), POST_PAYMENT.NONE);
  assert.equal(resolvePostPaymentAction({ purchaseOption: "mystery", verified: true, hasShareProof: false }), POST_PAYMENT.NONE);
  assert.equal(resolvePostPaymentAction({ purchaseOption: undefined, verified: true, hasShareProof: false }), POST_PAYMENT.NONE);
});
