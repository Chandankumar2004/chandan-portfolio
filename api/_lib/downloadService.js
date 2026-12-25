import { StorageError, MAX_ZIP_BYTES, getProductFile } from "./githubStorage.js";
import { issueDownloadToken, verifyDownloadToken } from "./downloadTokens.js";
import { PaymentError } from "./paymentErrors.js";
import { createHash } from "node:crypto";

const STORAGE_CODE_MAP = {
  NOT_FOUND: "SOURCE_NOT_FOUND",
  SIZE_LIMIT: "SIZE_LIMIT",
  VALIDATION: "VALIDATION",
  CONFIG: "CONFIG",
};

export const toDownloadPaymentError = (error) => {
  if (error instanceof PaymentError) return error;
  if (error instanceof StorageError) {
    const code = STORAGE_CODE_MAP[error.code] || "UPSTREAM";
    return new PaymentError("The requested download is unavailable.", code);
  }
  return error;
};

export const createDownloadService = ({
  website,
  verificationService,
  storageAdapter,
  privateMap,
  secret,
  resolveFreeProduct,
  now = () => new Date(),
}) => {
  const validateMetadata = (entry, metadata) => {
    if (entry.size != null && metadata.size !== entry.size) {
      throw new StorageError("Source archive size does not match the approved mapping.", "VALIDATION");
    }
    if (entry.checksumAlgorithm && entry.checksumAlgorithm !== "sha256") {
      throw new StorageError("Unsupported source archive checksum algorithm.", "VALIDATION");
    }
    if (entry.checksum && metadata.checksumAlgorithm === "sha256" && metadata.checksum &&
        metadata.checksum.toLowerCase() !== entry.checksum.toLowerCase()) {
      throw new StorageError("Source archive checksum does not match the approved mapping.", "VALIDATION");
    }
  };

  const resolveEntry = async (productId, version) => {
    const entry = getProductFile(privateMap, productId, version);
    if (!entry) {
      throw new PaymentError("Source file not available for this product version.", "SOURCE_NOT_FOUND");
    }
    let metadata;
    try {
      metadata = await storageAdapter.getMetadata(entry.zipPath);
    } catch (error) {
      throw toDownloadPaymentError(error);
    }
    try {
      validateMetadata(entry, metadata);
    } catch (error) {
      throw toDownloadPaymentError(error);
    }
    return { entry, metadata };
  };

  const packageResult = ({ tokenResult, entry, metadata, kind, summary }) => ({
    token: tokenResult.token,
    expiresAt: tokenResult.expiresAt,
    kind,
    fileName: entry.fileName,
    size: metadata.size,
    checksum: { algorithm: metadata.checksumAlgorithm, value: metadata.checksum },
    product: summary,
  });

  return {
    website,

    async issuePaidToken({ orderId, accessToken, purchaseProof = "" }) {
      const result = await verificationService.verify({ orderId, accessToken, purchaseProof });
      if (!result.verified || !result.downloadEligible || (result.purchaseOption || "download_source") !== "download_source") {
        throw new PaymentError("This purchase is not verified for download.", "PAYMENT_NOT_VERIFIED");
      }
      const { entry, metadata } = await resolveEntry(result.productId, result.version);
      const tokenResult = issueDownloadToken({
        secret,
        now,
        binding: {
          websiteId: website.id,
          orderId: result.orderId,
          productId: result.productId,
          version: result.version,
          amountPaise: result.amountPaise,
          currency: result.currency || "INR",
        },
      });
      return packageResult({
        tokenResult,
        entry,
        metadata,
        kind: "paid",
        summary: { id: result.productId, version: result.version },
      });
    },

    async issueFreeToken({ productId }) {
      const product = resolveFreeProduct(productId);
      const { entry, metadata } = await resolveEntry(product.productId, product.version);
      const tokenResult = issueDownloadToken({
        secret,
        now,
        binding: {
          websiteId: website.id,
          orderId: null,
          productId: product.productId,
          version: product.version,
          amountPaise: 0,
          currency: "INR",
        },
      });
      return packageResult({
        tokenResult,
        entry,
        metadata,
        kind: "free",
        summary: { id: product.productId, version: product.version },
      });
    },

    async streamZip({ token }) {
      const payload = verifyDownloadToken({ secret, token, websiteId: website.id, now });
      const entry = getProductFile(privateMap, payload.productId, payload.version);
      if (!entry) {
        throw new PaymentError("Source file not available for this product version.", "SOURCE_NOT_FOUND");
      }
      if (payload.orderId) {
        const result = await verificationService.verify({ orderId: payload.orderId, source: "download" });
        const bindingMatches =
          result.verified &&
          (result.purchaseOption || "download_source") === "download_source" &&
          result.productId === payload.productId &&
          result.version === payload.version &&
          result.amountPaise === payload.amountPaise &&
          (result.currency || "INR") === payload.currency;
        if (!bindingMatches) {
          throw new PaymentError("This purchase is not verified for download.", "PAYMENT_NOT_VERIFIED");
        }
      }
      let zip;
      try {
        const metadata = await storageAdapter.getMetadata(entry.zipPath);
        zip = await storageAdapter.getZipStream(entry.zipPath);

        // Buffer the streamed ZIP and verify SHA-256 integrity against metadata checksum.
        // This ensures the bytes delivered to the customer match the expected checksum,
        // not just unverified storage metadata.
        const reader = zip.stream.getReader();
        const chunks = [];
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          if (received > MAX_ZIP_BYTES) {
            throw new StorageError("Source ZIP exceeds the maximum allowed size.", "SIZE_LIMIT");
          }
        }
        const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));

        // Verify the approved mapping checksum when present, otherwise verify storage metadata.
        const expectedChecksum = entry.checksum ||
          (metadata.checksumAlgorithm === "sha256" ? metadata.checksum : null);
        if (expectedChecksum) {
          const actualHash = createHash("sha256").update(buffer).digest("hex");
          if (actualHash !== expectedChecksum.toLowerCase()) {
            throw new StorageError("ZIP checksum verification failed.", "VALIDATION");
          }
        }

        validateMetadata(entry, { ...metadata, size: buffer.length });

        return {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue(buffer);
              controller.close();
            },
          }),
          fileName: entry.fileName,
          contentType: "application/zip",
          contentLength: buffer.length,
        };
      } catch (error) {
        throw toDownloadPaymentError(error);
      }
    },
  };
};
