import { detectExportCapabilities, exportVideo } from "/src/lab/lib/videoExport.js";

const params = new URLSearchParams(location.search);
const format = params.get("format") || "landscape";
const quality = params.get("quality") || "fullhd";
const container = params.get("container") || "mp4";
const preferredCodec = params.get("preferredCodec") || null;
const dimensions = {
  landscape: { fullhd: [1920, 1080], hd: [1280, 720] },
  portrait: { fullhd: [1080, 1920], hd: [720, 1280] },
  square: { fullhd: [1080, 1080], hd: [720, 720] },
};
const [width, height] = dimensions[format][quality];
const status = document.querySelector("#status");
const start = document.querySelector("#start");
const cancel = document.querySelector("#cancel");
let controller = null;

window.__exportState = { state: "idle", format, quality, container, width, height };
window.__capabilities = await detectExportCapabilities(width, height);
status.textContent = JSON.stringify(window.__capabilities, null, 2);

start.addEventListener("click", async () => {
  start.disabled = true;
  cancel.disabled = false;
  controller = new AbortController();
  const startedAt = performance.now();
  window.__exportState = { ...window.__exportState, state: "running", progress: 0 };
  try {
    const result = await exportVideo({
      recipientName: "Alexandria-Rose Evergreen",
      senderName: "A Very Grateful Friend",
      message: "Across every season, you make ordinary moments extraordinary.\nForever grateful — with love & light ✨",
      colorPreset: "crimson",
      format,
    }, format, (progress) => {
      window.__exportState.progress = progress;
      status.textContent = `rendering ${progress.toFixed(1)}%`;
    }, width, height, container, { signal: controller.signal, preferredCodec });

    const processingTimeMs = Math.round(performance.now() - startedAt);
    const metadata = { ...result, blob: undefined, processingTimeMs, blobSize: result.blob.size };
    window.__exportResult = metadata;
    window.__exportState = { ...window.__exportState, state: "ready", progress: 100, metadata };
    status.textContent = JSON.stringify(metadata, null, 2);
    const url = URL.createObjectURL(result.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `eternal-rose-${format}-${quality}-${container}${preferredCodec ? `-${preferredCodec}` : ""}.${result.extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (error) {
    window.__exportState = { ...window.__exportState, state: "error", error: error?.message, code: error?.code };
    status.textContent = `${error?.code || "ERROR"}: ${error?.message || error}`;
  } finally {
    cancel.disabled = true;
  }
});

cancel.addEventListener("click", () => controller?.abort());
