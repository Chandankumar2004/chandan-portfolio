const configured = import.meta.env.VITE_LAB_LOCAL_TEST_PRODUCTS || "";

export const LOCAL_TEST_PRODUCT_IDS = new Set(
  configured
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
);

export const isLocalTestProduct = (product) => Boolean(product?.id && LOCAL_TEST_PRODUCT_IDS.has(product.id));

const STORAGE_PREFIX = "lab-order:";

export const saveLocalOrderAccess = (orderId, accessToken) => {
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${orderId}`, accessToken);
  } catch {
    // sessionStorage may be unavailable; the return page will report an incomplete link.
  }
};

export const loadLocalOrderAccess = (orderId) => {
  try {
    return sessionStorage.getItem(`${STORAGE_PREFIX}${orderId}`) || "";
  } catch {
    return "";
  }
};

const PROOF_PREFIX = "lab-proof:";

export const savePurchaseProof = (orderId, purchaseProof) => {
  try {
    if (purchaseProof) sessionStorage.setItem(`${PROOF_PREFIX}${orderId}`, purchaseProof);
  } catch {
    // sessionStorage may be unavailable; verification will report missing authorization.
  }
};

export const loadPurchaseProof = (orderId) => {
  try {
    return sessionStorage.getItem(`${PROOF_PREFIX}${orderId}`) || "";
  } catch {
    return "";
  }
};

const RECOVERY_PREFIX = "lab-recovery:";

export const saveRecoveryProof = (orderId, recoveryProof) => {
  try {
    if (recoveryProof) sessionStorage.setItem(`${RECOVERY_PREFIX}${orderId}`, recoveryProof);
  } catch {
    // sessionStorage may be unavailable; the customer-saved receipt still works.
  }
};

export const loadRecoveryProof = (orderId) => {
  try {
    return sessionStorage.getItem(`${RECOVERY_PREFIX}${orderId}`) || "";
  } catch {
    return "";
  }
};

const SHARE_PREFIX = "lab-share:";

export const saveShareProof = (orderId, shareProof) => {
  try {
    if (shareProof) sessionStorage.setItem(`${SHARE_PREFIX}${orderId}`, shareProof);
  } catch {
    // sessionStorage may be unavailable; the gift link can still be recovered via the recovery code
  }
};

export const loadShareProof = (orderId) => {
  try {
    return sessionStorage.getItem(`${SHARE_PREFIX}${orderId}`) || "";
  } catch {
    return "";
  }
};
