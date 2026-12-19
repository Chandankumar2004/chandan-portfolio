// Pure decision logic for the Lab return page, so the polling/recovery policy
// is unit-testable without a DOM. The page must never show "incomplete" after a
// single failed recovery while an order may still be becoming paid: for share_gift
// orders no purchaseProof is issued at creation, so verification returns FORBIDDEN
// and the page must retry recovery (bounded) until the gateway confirms payment.
export const RETURN_FLOW = {
  PROCEED_DOWNLOAD: "proceed-download",
  TERMINAL: "terminal",
  SERVICE_ERROR: "service-error",
  POLL_VERIFY: "poll-verify",
  RECOVER_OR_RETRY: "recover-or-retry",
  REVERT_VERIFY: "reverify",
  INCOMPLETE: "incomplete",
};

const TERMINAL_STATUSES = new Set(["failed", "cancelled", "expired", "refunded"]);

export const isTerminalStatus = (status) => TERMINAL_STATUSES.has(status);

// Post-payment routing. The purchaseOption passed in is the TRUSTED,
// server-verified value from the verify/recover response (never a URL param).
// A share_gift order NEVER yields a download action — it can only yield the
// gift link (and only when the share proof is available).
export const POST_PAYMENT = {
  GIFT_LINK: "gift-link",
  VIDEO_EXPORT: "video-export",
  SOURCE_DOWNLOAD: "source-download",
  NONE: "none",
};

export const resolvePostPaymentAction = ({ purchaseOption, verified, hasShareProof }) => {
  if (!verified) return POST_PAYMENT.NONE;
  if (purchaseOption === "share_gift") {
    return hasShareProof ? POST_PAYMENT.GIFT_LINK : POST_PAYMENT.NONE;
  }
  if (purchaseOption === "download_video") return POST_PAYMENT.VIDEO_EXPORT;
  if (purchaseOption === "download_source") return POST_PAYMENT.SOURCE_DOWNLOAD;
  return POST_PAYMENT.NONE;
};

export const returnFlowAction = ({
  verifyStatus,
  hasPurchaseProof,
  hasRecoveryProof,
  recoveryAttemptsUsed = 0,
  maxRecoveryAttempts = 6,
  lastRecoverySucceeded = false,
}) => {
  if (verifyStatus === "verified") return RETURN_FLOW.PROCEED_DOWNLOAD;
  if (verifyStatus === "service-error") return RETURN_FLOW.SERVICE_ERROR;
  if (TERMINAL_STATUSES.has(verifyStatus)) return RETURN_FLOW.TERMINAL;
  // Still pending, or gateway reachable but not yet confirmed: keep polling verify.
  if (verifyStatus === "pending" || verifyStatus === "unverified") return RETURN_FLOW.POLL_VERIFY;
  if (verifyStatus === "forbidden") {
    // A purchase proof exists but is still forbidden: a bounded re-verify is the
    // safe move (recovery cannot fix a binding mismatch).
    if (hasPurchaseProof) return RETURN_FLOW.POLL_VERIFY;
    // No purchase proof (share_gift at creation): recovery is the intended path.
    if (!hasRecoveryProof) return RETURN_FLOW.INCOMPLETE; // genuinely nothing to recover with
    if (recoveryAttemptsUsed >= maxRecoveryAttempts) return RETURN_FLOW.INCOMPLETE; // bounded, gave up
    if (lastRecoverySucceeded) return RETURN_FLOW.REVERT_VERIFY; // recovered, now re-verify
    return RETURN_FLOW.RECOVER_OR_RETRY; // attempt (or retry) recovery; do NOT give up on first failure
  }
  return RETURN_FLOW.INCOMPLETE;
};