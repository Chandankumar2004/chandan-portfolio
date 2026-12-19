const SDK_CDN = "https://sdk.cashfree.com/js/v3/cashfree.js";
const SDK_ATTR = "data-cashfree-sdk";

let loadPromise = null;

const loadSdk = () => {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Secure payment requires a browser."));
  }
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[${SDK_ATTR}]`);
    const onLoad = () => resolve(window.Cashfree);
    const onError = () => reject(new Error("Could not load the secure payment SDK. Check your connection and try again."));
    if (existing) {
      existing.addEventListener("load", onLoad, { once: true });
      existing.addEventListener("error", onError, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = SDK_CDN;
    script.async = true;
    script.setAttribute(SDK_ATTR, "true");
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    document.head.appendChild(script);
  });
  return loadPromise;
};

export const createCashfreeInstance = async (mode) => {
  const CashfreeCtor = await loadSdk();
  return CashfreeCtor({ mode: mode === "production" ? "production" : "sandbox" });
};

export const launchCashfreeCheckout = async ({ paymentSessionId, mode, redirectTarget = "_self" }) => {
  if (!paymentSessionId) throw new Error("Missing payment session. Please refresh and try again.");
  const cashfree = await createCashfreeInstance(mode);
  return cashfree.checkout({ paymentSessionId, redirectTarget });
};