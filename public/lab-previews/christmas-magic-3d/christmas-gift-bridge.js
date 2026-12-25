/* Local Creative Lab bridge for paid Christmas gifts.
 * It accepts only a parent-window command with a bounded, validated payload.
 * No payment proof, recovery code, token, photo, or credential crosses into
 * the isolated preview. The preview receives the same compact card hash that
 * its standalone sharing UI already understands.
 */
(() => {
  const themes = new Set(["classic", "winter", "romantic", "royal", "family", "santa", "gingerbread", "celestial"]);
  const musicTracks = new Set(["auto", "jingle", "silent", "wish", "joy", "tree", "deck", "carol"]);
  const maxBytes = 4096;
  const parentOrigin = (() => {
    try { return new URL(document.referrer).origin; } catch { return ""; }
  })();

  const encode = (value) => {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    let binary = "";
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const clean = (value, max, allowControl = false) => {
    if (typeof value !== "string") return "";
    const normalized = value.normalize("NFC").trim();
    if (normalized.length > max) return "";
    if (!allowControl && [...normalized].some((char) => {
      const code = char.charCodeAt(0);
      return (code >= 0 && code <= 31) || code === 127;
    })) return "";
    return normalized;
  };
  const isTrustedParent = (event) => event.source === window.parent && (!parentOrigin || event.origin === parentOrigin);

  window.addEventListener("message", (event) => {
    if (!isTrustedParent(event) || !event.data || typeof event.data !== "object") return;
    if (event.data.type === "CHRISTMAS_GIFT_REQUEST_READY") {
      const sessionId = clean(event.data.sessionId, 128);
      window.__CHRISTMAS_GIFT_SESSION_ID__ = sessionId;
      event.source.postMessage({ type: "CHRISTMAS_GIFT_READY", version: 1, sessionId }, event.origin || "*");
      return;
    }
    if (event.data.type === "CHRISTMAS_EXPORT_AUTHORIZED") {
      const authorizationPayload = event.data.payload && typeof event.data.payload === "object"
        ? event.data.payload
        : event.data;
      if (authorizationPayload.version !== 1) return;
      const sessionId = clean(event.data.sessionId, 128);
      const authorization = clean(authorizationPayload.authorization, 256);
      if (!sessionId || !authorization) return;
      window.__CHRISTMAS_EXPORT_AUTHORIZATION__ = { sessionId, authorization };
      event.source.postMessage({ type: "CHRISTMAS_EXPORT_AUTHORIZED", version: 1, sessionId }, event.origin || "*");
      return;
    }
    if (event.data.type !== "CHRISTMAS_GIFT_CUSTOMIZE" || event.data.version !== 1) return;
    const payload = event.data.payload;
    if (!payload || typeof payload !== "object" || Object.keys(payload).some((key) => !["recipientName", "senderName", "message", "theme", "musicTrack"].includes(key))) return;
    const recipientName = clean(payload.recipientName, 40);
    const senderName = clean(payload.senderName, 40);
    const message = clean(payload.message, 280, true);
    const theme = themes.has(payload.theme) ? payload.theme : "classic";
    const musicTrack = musicTracks.has(payload.musicTrack) ? payload.musicTrack : "auto";
    if (!recipientName || !senderName || !message) return;
    const card = { v: 2, r: recipientName, s: senderName, m: message, t: theme };
    const hash = `#card=${encode(card)}`;
    if (hash.length > maxBytes) return;
    history.replaceState(null, "", `${location.pathname}${location.search}${hash}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    event.source.postMessage({ type: "CHRISTMAS_GIFT_CUSTOMIZED", version: 1, sessionId: event.data.sessionId }, event.origin || "*");
  });
})();
