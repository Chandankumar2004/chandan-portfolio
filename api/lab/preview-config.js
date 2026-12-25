import { sendJson } from "../_lib/paymentHttp.js";
import { isChristmasPreviewSandboxEnabled } from "../_lib/previewSandbox.js";

export default function handler(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." } });
    return;
  }
  sendJson(res, 200, {
    christmasSandboxCheckoutEnabled: isChristmasPreviewSandboxEnabled(process.env),
  });
}
