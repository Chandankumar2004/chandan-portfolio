export const createPreviewSessionId = () => {
  if (globalThis.crypto?.randomUUID) return `er-${globalThis.crypto.randomUUID()}`;
  return `er-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
};

export const postPreviewMessage = (iframe, sessionId, type, payload) => {
  const target = iframe?.contentWindow;
  if (!target) return false;
  // The preview iframe is sandboxed `allow-scripts` only (no
  // `allow-same-origin`), so its effective postMessage origin is opaque
  // ("null"). A specific targetOrigin such as window.location.origin does
  // not match an opaque-origin target and is silently dropped by the
  // browser. Wildcard targetOrigin is therefore required for delivery.
  // Security is preserved on the receive side: the iframe authenticates the
  // sender via event.source === window.parent (isTrustedSender) before
  // applying any personalization, so only the parent page can drive the
  // renderer. This is not a blanket wildcard — target is always the
  // specific iframe contentWindow.
  target.postMessage({ type, sessionId, payload }, "*");
  return true;
};

export const postPreviewTransport = (iframe, sessionId, type, payload) =>
  postPreviewMessage(iframe, sessionId, type, payload);

export const postPreviewCustomization = (iframe, sessionId, customization) =>
  postPreviewMessage(iframe, sessionId, "ETERNAL_ROSE_CUSTOMIZE", {
    recipientName: customization?.recipientName || "",
    senderName: customization?.senderName || "",
    message: customization?.message || "",
    colorPreset: customization?.colorPreset || "crimson",
    format: customization?.format || "landscape",
  });

export const postChristmasGiftCustomization = (iframe, sessionId, customization) =>
  postPreviewMessage(iframe, sessionId, "CHRISTMAS_GIFT_CUSTOMIZE", {
    recipientName: customization?.recipientName || "",
    senderName: customization?.senderName || "",
    message: customization?.message || "",
    theme: customization?.theme || "classic",
    musicTrack: customization?.musicTrack || "auto",
  });

export const postChristmasExportAuthorization = (iframe, sessionId) =>
  postPreviewMessage(iframe, sessionId, "CHRISTMAS_EXPORT_AUTHORIZED", {
    version: 1,
    authorization: sessionId,
  });

const isExpectedPreviewOrigin = (event) => {
  if (event?.origin === "null") return true;
  return typeof window !== "undefined" && event?.origin === window.location.origin;
};

export const isTrustedPreviewEvent = (event, iframe) =>
  Boolean(iframe?.contentWindow)
  && event?.source === iframe.contentWindow
  && isExpectedPreviewOrigin(event);

export const isPreviewProgress = (event, sessionId, iframe = null) =>
  event?.data?.type === "ETERNAL_ROSE_PROGRESS"
  && Boolean(sessionId)
  && event.data.sessionId === sessionId
  && (!iframe || isTrustedPreviewEvent(event, iframe));

export const isPreviewReady = (event, iframe) =>
  event?.data?.type === "ETERNAL_ROSE_READY" && isTrustedPreviewEvent(event, iframe);

export const isPreviewCustomizationAck = (event, iframe, sessionId) =>
  event?.data?.type === "ETERNAL_ROSE_CUSTOMIZED"
  && Boolean(sessionId)
  && event.data.sessionId === sessionId
  && isTrustedPreviewEvent(event, iframe);

export const isChristmasGiftReady = (event, iframe, sessionId = null) =>
  event?.data?.type === "CHRISTMAS_GIFT_READY"
  && (!sessionId || event.data.sessionId === sessionId)
  && isTrustedPreviewEvent(event, iframe);

export const isChristmasGiftCustomizationAck = (event, iframe, sessionId) =>
  event?.data?.type === "CHRISTMAS_GIFT_CUSTOMIZED"
  && Boolean(sessionId)
  && event.data.sessionId === sessionId
  && isTrustedPreviewEvent(event, iframe);

export const isChristmasExportAuthorizationAck = (event, iframe, sessionId) =>
  event?.data?.type === "CHRISTMAS_EXPORT_AUTHORIZED"
  && Boolean(sessionId)
  && event.data.sessionId === sessionId
  && isTrustedPreviewEvent(event, iframe);
