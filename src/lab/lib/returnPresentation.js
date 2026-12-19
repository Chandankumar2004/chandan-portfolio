import { formatPrice } from "./catalogue.js";

export const PURCHASE_OPTION_META = {
  share_gift: {
    id: "share_gift",
    label: "Share Gift",
    heading: "Your gift is ready!",
    eyebrow: "Share Gift",
    primaryAction: "Open My Gift",
    copyAction: "Copy Gift Link",
    shareAction: "Share Gift",
    download: false,
    downloadEligibility: false,
    tokenExpiry: false,
    missingLink:
      "Your purchase is verified, but the gift link could not be retrieved on this device. Open your original checkout receipt and use your recovery code to restore it.",
  },
  download_video: {
    id: "download_video",
    label: "Download Video",
    heading: "Your video is ready to create!",
    eyebrow: "Download Video",
    primaryAction: "Continue to Video Export",
    copyAction: "Copy Details",
    shareAction: "Share Details",
    download: false,
    downloadEligibility: false,
    tokenExpiry: false,
    missingLink: "Your video export could not be opened. Refresh verification or try again in a moment.",
  },
  download_source: {
    id: "download_source",
    label: "Download Source Code",
    heading: "Your source code is ready!",
    eyebrow: "Download Source",
    primaryAction: "Download secure ZIP",
    copyAction: "Copy Details",
    shareAction: "Share Details",
    download: true,
    downloadEligibility: true,
    tokenExpiry: true,
    missingLink: "The secure source download could not be prepared. You can retry — a fresh token is issued each time.",
  },
};

export const PURCHASE_OPTION_FALLBACK = {
  id: "download_source",
  label: "Purchase",
  heading: "Payment verified.",
  eyebrow: "Purchase",
  primaryAction: "Continue",
  copyAction: "Copy Details",
  shareAction: "Share Details",
  download: false,
  downloadEligibility: false,
  tokenExpiry: false,
  missingLink: "Your purchase is verified. Use the action below to continue.",
};

export const purchaseOptionMeta = (purchaseOption) => PURCHASE_OPTION_META[purchaseOption] || PURCHASE_OPTION_FALLBACK;

export const friendlyOptionLabel = (purchaseOption) => purchaseOptionMeta(purchaseOption).label;

export const purchaseHeading = (purchaseOption) => purchaseOptionMeta(purchaseOption).heading;

export const purchasePrimaryAction = (purchaseOption) => purchaseOptionMeta(purchaseOption).primaryAction;

export const isDownloadOption = (purchaseOption) => purchaseOptionMeta(purchaseOption).download;

export const shouldShowDownloadEligibility = (purchaseOption) => purchaseOptionMeta(purchaseOption).downloadEligibility;

export const shouldShowTokenExpiry = (purchaseOption) => purchaseOptionMeta(purchaseOption).tokenExpiry;

export const colorPresetLabel = (preset) => {
  const labels = {
    crimson: "Crimson",
    blush: "Blush",
    violet: "Violet",
    gold: "Golden",
    ivory: "Ivory",
  };
  return labels[preset] || preset || "Crimson";
};

export const formatLabel = (format) => (format === "portrait" ? "Portrait" : "Landscape");

export const giftPreviewModel = (giftDetails) => {
  const details = giftDetails || {};
  return {
    recipient: details.recipientName || "you",
    sender: details.senderName || "Someone",
    message: details.message || "No message added.",
    colorPreset: details.colorPreset || "crimson",
    colorLabel: colorPresetLabel(details.colorPreset),
    format: formatLabel(details.format),
    animation: "Live 3D animation",
    music: "No music track",
  };
};

export const formatExpiry = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
};

export const orderDetailRows = (order, { downloadExpiresAt = "" } = {}) => {
  if (!order) return [];
  const option = order.purchaseOption || "";
  const showEligibility = shouldShowDownloadEligibility(option);
  const rows = [
    { label: "Order ID", value: order.orderId || "—" },
    { label: "Product", value: order.product ? `${order.product.title} · v${order.product.version}` : "—" },
    { label: "Amount", value: `${formatPrice(order.amountPaise)} ${order.currency || "INR"}` },
    { label: "Purchase option", value: friendlyOptionLabel(option) },
    { label: "Verification", value: order.status === "verified" ? "Verified" : String(order.status || "—") },
  ];
  if (showEligibility) rows.push({ label: "Download eligibility", value: order.downloadEligible ? "Eligible" : "Not eligible" });
  if (shouldShowTokenExpiry(option) && downloadExpiresAt) rows.push({ label: "Download token expires", value: formatExpiry(downloadExpiresAt) });
  return rows;
};

export const STATUS_COPY = {
  verifying: { title: "Verifying payment…", body: "Re-checking gateway records on the server." },
  pending: { title: "Payment is pending verification.", body: "The gateway has not reached a final state yet. This page checks again automatically; you can refresh manually." },
  failed: { title: "Payment failed.", body: "No successful payment was found for this order. You can return to checkout and try again." },
  cancelled: { title: "Payment cancelled.", body: "This order was cancelled before completion. Start a new checkout whenever you are ready." },
  expired: { title: "Order expired.", body: "This order passed its expiry window. Start a new checkout to continue." },
  refunded: { title: "Payment refunded.", body: "This payment was refunded, so download eligibility has been withdrawn. Contact support if this looks wrong." },
  unverified: { title: "We could not verify this payment yet.", body: "Verification fails closed: until the gateway records match exactly, no purchase is granted. This may be temporary — refresh the status, and your access token stays saved on this device." },
  "service-error": { title: "Verification is unavailable right now.", body: "Nothing was granted or refused — verification fails closed until the payment server answers. Your access token remains saved on this device." },
  incomplete: { title: "This return link is incomplete.", body: "Order access needs the private purchase authorization stored by this browser when the order was created — a visible order ID alone is never enough. If you saved your recovery receipt at checkout, paste its recovery code here to restore access on this device." },
};

export const statusCopy = (status) => STATUS_COPY[status] || STATUS_COPY.pending;

const COLOR_STYLES = {
  crimson: { base: "#7a0e26", tip: "#f03a5e" },
  blush: { base: "#c2456b", tip: "#ffb3c8" },
  violet: { base: "#4b1d8f", tip: "#a678ff" },
  gold: { base: "#9a5b12", tip: "#ffc95e" },
  ivory: { base: "#b3a182", tip: "#fff3da" },
};

export const colorPresetStyle = (preset) => {
  const color = COLOR_STYLES[preset] || COLOR_STYLES.crimson;
  return {
    background: `linear-gradient(135deg, ${color.base} 0%, ${color.tip} 100%)`,
  };
};
