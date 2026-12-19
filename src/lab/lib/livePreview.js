export const createPreviewSessionId = () => {
  if (globalThis.crypto?.randomUUID) return `er-${globalThis.crypto.randomUUID()}`;
  return `er-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
};

export const postPreviewMessage = (iframe, sessionId, type, payload) => {
  const target = iframe?.contentWindow;
  if (!target) return false;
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

export const isPreviewProgress = (event, sessionId) =>
  event?.data?.type === "ETERNAL_ROSE_PROGRESS" && Boolean(sessionId) && event.data.sessionId === sessionId;

export const isPreviewReady = (event) => event?.data?.type === "ETERNAL_ROSE_READY";
