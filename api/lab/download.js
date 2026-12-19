import { Readable } from "node:stream";

import { createCreativeLabDownloadService } from "../_lib/creativeLabDownloads.js";
import { toDownloadPaymentError } from "../_lib/downloadService.js";
import { PaymentError } from "../_lib/paymentErrors.js";
import { assertMethod, sendError } from "../_lib/paymentHttp.js";
import { assertRateLimit } from "../_lib/rateLimit.js";

const extractBearerToken = (req) => {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  if (!match) {
    throw new PaymentError("A download token is required.", "TOKEN_INVALID");
  }
  return match[1].trim();
};

const sanitizeFileName = (fileName) => (/^[a-z0-9][a-z0-9.-]*\.zip$/.test(fileName) ? fileName : "download.zip");

export default async function handler(req, res) {
  try {
    assertMethod(req, "GET");
    assertRateLimit(req, { key: "lab-download", limit: 30 });
    const token = extractBearerToken(req);
    const service = createCreativeLabDownloadService(process.env);
    const { stream, fileName, contentType, contentLength } = await service.streamZip({ token });

    res.statusCode = 200;
    if (typeof res.setHeader === "function") {
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${sanitizeFileName(fileName)}"`);
      if (contentLength !== null && contentLength !== undefined) {
        res.setHeader("Content-Length", String(contentLength));
      }
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
    }

    const nodeStream = Readable.fromWeb(stream);
    nodeStream.on("error", () => {
      res.destroy?.();
    });
    nodeStream.pipe(res);
  } catch (error) {
    sendError(res, toDownloadPaymentError(error));
  }
}
