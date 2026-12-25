import { useEffect, useRef, useState, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { FaArrowLeft, FaCheck, FaChevronRight, FaDownload, FaRotateRight, FaVideo, FaFilm, FaEye, FaLock, FaSliders, FaCircleInfo, FaXmark, FaArrowUpRightFromSquare } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getPreviewIframeSrc } from "../components/lab/previews/registry";
import {
  createPreviewSessionId,
  isChristmasExportAuthorizationAck,
  isChristmasGiftReady,
  isPreviewProgress,
  postChristmasExportAuthorization,
  postChristmasGiftCustomization,
  postPreviewCustomization,
  postPreviewTransport,
} from "../lab/lib/livePreview";
import { loadLocalOrderAccess, loadPurchaseProof } from "../lab/lib/localTestProducts";
import { applyNoIndex } from "../lab/lib/seo";
import catalogueData from "../lab/data/products.json";
import { getProductBySlug } from "../lab/lib/catalogue";
import { styles } from "../styles";
import { exportVideo, getExportResolution, EXPORT_RESOLUTIONS, detectExportCapabilities } from "../lab/lib/videoExport";
import { useNotifications } from "../components/lab/notifications/NotificationContext.jsx";
import { mapErrorToNotification } from "../components/lab/notifications/notificationMapper.js";

const IconRenderer = ({ icon: Component, ...props }) => Component ? <Component {...props} /> : null;

const RECORD_DURATION_MS = 28000;

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDuration = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const estimateRemaining = (progress, elapsedMs) => {
  if (progress <= 0) return "calculating…";
  return formatDuration((elapsedMs * (100 - progress)) / progress);
};

const PrimaryButton = ({ children, onClick, disabled, icon, className = "", loading = false, fullWidth = true }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-6 py-4 text-lg font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.45)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050816] min-h-[52px] disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""} ${className}`}
  >
    {loading ? (
      <svg className="h-6 w-6 animate-spin" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
    ) : <IconRenderer icon={icon} size={22} aria-hidden="true" />}
    {children}
  </button>
);

const SecondaryButton = ({ children, onClick, disabled, icon, className = "", fullWidth = true }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-4 text-lg font-bold text-white min-h-[52px] disabled:cursor-not-allowed disabled:opacity-50 ${fullWidth ? "w-full" : ""} ${className}`}
    style={{ background: "linear-gradient(135deg, rgba(145,94,255,0.2), rgba(255,0,255,0.1))", border: "1px solid rgba(145,94,255,0.3)" }}
  >
    <IconRenderer icon={icon} size={20} aria-hidden="true" />
    {children}
  </button>
);

const GhostButton = ({ children, onClick, disabled, icon, className = "", fullWidth = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-5 py-3 text-base font-bold text-[#e6e0ff] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] min-h-[48px] disabled:cursor-not-allowed disabled:opacity-50 ${fullWidth ? "w-full" : ""} ${className}`}
  >
    <IconRenderer icon={icon} size={16} aria-hidden="true" />
    {children}
  </button>
);

const Card = ({ children, className = "", padding = "p-6" }) => (
  <div className={`neo-surface rounded-3xl border border-white/10 ${padding} ${className}`}>{children}</div>
);

const Badge = ({ children, color = "violet", className = "" }) => {
  const colors = {
    violet: "bg-violet-400/10 text-violet-200 ring-violet-300/20",
    emerald: "bg-emerald-400/10 text-emerald-200 ring-emerald-300/20",
    amber: "bg-amber-400/10 text-amber-200 ring-amber-300/20",
    white: "bg-white/10 text-white ring-white/20",
    preferred: "bg-emerald-500/20 text-emerald-300 ring-emerald-400/30",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ring-1 ring-inset ${colors[color]} ${className}`}>
      {children}
    </span>
  );
};

const OptionCard = ({ selected, onClick, disabled, children, className = "" }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`relative rounded-2xl border-2 p-4 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050816] ${selected ? "border-[#915EFF] bg-gradient-to-br from-[#915EFF]/20 to-fuchsia-500/20" : "border-white/10 hover:border-white/20 bg-white/5"} disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
  >
    {children}
    {selected && <div className="absolute inset-0 rounded-2xl border border-[#915EFF]/50 pointer-events-none" />}
  </button>
);

const ResolutionSelector = ({ selectedFormat, onChange, disabled }) => {
  const formats = [
    { key: "landscape", icon: FaVideo, name: "Landscape", desc: "16:9 cinematic" },
    { key: "portrait", icon: FaArrowUpRightFromSquare, name: "Portrait", desc: "9:16 mobile" },
    { key: "square", icon: FaSliders, name: "Square", desc: "1:1 social" },
  ];

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-secondary uppercase tracking-wider">Aspect Ratio</label>
      <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Aspect ratio">
        {formats.map(({ key, icon: Icon, name, desc }) => {
          const res = EXPORT_RESOLUTIONS[key];
          const isSelected = selectedFormat === key;
          return (
            <OptionCard
              key={key}
              selected={isSelected}
              onClick={() => !disabled && onChange(key)}
              disabled={disabled}
              className="min-h-[120px] flex flex-col items-center justify-center p-4 text-center"
            >
              <div className="flex flex-col items-center justify-center gap-2 flex-1 min-h-0">
                <span className="text-3xl" aria-hidden="true"><Icon size={28} /></span>
                <span className="font-bold text-white text-sm truncate">{name}</span>
                <span className="text-xs text-secondary truncate">{res.width}×{res.height}</span>
                <span className="text-xs text-secondary/70 truncate">{desc}</span>
              </div>
            </OptionCard>
          );
        })}
      </div>
    </div>
  );
};

const QualitySelector = ({ selectedQuality, selectedFormat, onChange, disabled }) => {
  const fullHd = EXPORT_RESOLUTIONS[selectedFormat] || EXPORT_RESOLUTIONS.landscape;
  const hd = EXPORT_RESOLUTIONS[`${selectedFormat}_hd`] || EXPORT_RESOLUTIONS.landscape_hd;
  const qualities = [
    { key: "fullhd", label: "Full HD", resolution: `${fullHd.width}×${fullHd.height}`, bitrate: "~15 Mbps", recommended: true },
    { key: "hd", label: "HD", resolution: `${hd.width}×${hd.height}`, bitrate: "~8 Mbps", recommended: false },
  ];

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-secondary uppercase tracking-wider">Quality</label>
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Video quality">
        {qualities.map(({ key, label, resolution, bitrate, recommended }) => (
          <OptionCard
            key={key}
            selected={selectedQuality === key}
            onClick={() => !disabled && onChange(key)}
            disabled={disabled}
            className={`min-h-[120px] flex flex-col items-center justify-center p-4 text-center ${recommended ? "border-emerald-400/50 bg-gradient-to-r from-emerald-500/10 to-teal-500/10" : ""}`}
          >
            {recommended && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded text-xs font-bold bg-emerald-500 text-white">Recommended</span>
            )}
            <div className="flex flex-col items-center justify-center gap-2 flex-1 min-h-0">
              <span className="font-bold text-white text-lg">{label}</span>
              <span className="text-xs text-secondary">{resolution}</span>
              <span className="text-xs text-secondary/70">{bitrate}</span>
            </div>
          </OptionCard>
        ))}
      </div>
    </div>
  );
};

const CodecSelector = ({ selectedCodec, onChange, disabled, capabilities }) => {
  const mp4Supported = capabilities?.mp4?.webcodecsH264;
  const webmSupported = capabilities?.webm?.vp9 || capabilities?.webm?.vp8;

  const mp4Label = capabilities?.mp4?.webcodecsH264 ? "MP4 (H.264)" : "MP4";
  const mp4Detail = capabilities?.mp4?.webcodecsH264
    ? "Genuine H.264 · deterministic 28s"
    : "Deterministic H.264 is not supported";
  const webmLabel = capabilities?.webm?.vp9 ? "WebM (VP9)" : capabilities?.webm?.vp8 ? "WebM (VP8)" : "WebM";
  const webmDetail = capabilities?.webm?.vp9
    ? "VP9 · deterministic WebCodecs"
    : capabilities?.webm?.vp8
    ? "VP8 · deterministic WebCodecs"
    : "Deterministic WebM is not supported";

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-secondary uppercase tracking-wider">Container Format</label>
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Container format">
        <OptionCard
          key="mp4"
          role="radio"
          aria-checked={selectedCodec === "mp4"}
          selected={selectedCodec === "mp4"}
          onClick={() => !disabled && mp4Supported && onChange("mp4")}
          disabled={disabled || !mp4Supported}
          className="min-h-[140px] flex flex-col items-center justify-center p-4 text-center"
        >
          <div className="flex flex-col items-center justify-center gap-2 flex-1 min-h-0 text-center">
            <div className="px-3 py-1.5 rounded bg-white/10 text-xs font-mono font-bold text-white">MP4</div>
            <div className="font-bold text-white text-lg">{mp4Label}</div>
            <div className="text-xs text-secondary leading-snug">{mp4Detail}</div>
          </div>
          {selectedCodec === "mp4" && mp4Supported && (
            <span className="absolute bottom-3 right-3 text-emerald-300 text-xs font-bold">✓ Selected</span>
          )}
          {!mp4Supported && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/5 pointer-events-none">
              <span className="text-xs text-secondary/60">Not supported in this browser</span>
            </div>
          )}
        </OptionCard>
        <OptionCard
          key="webm"
          role="radio"
          aria-checked={selectedCodec === "webm"}
          selected={selectedCodec === "webm"}
          onClick={() => !disabled && webmSupported && onChange("webm")}
          disabled={disabled || !webmSupported}
          className="min-h-[140px] flex flex-col items-center justify-center p-4 text-center"
        >
          <div className="flex flex-col items-center justify-center gap-2 flex-1 min-h-0 text-center">
            <div className="px-3 py-1.5 rounded bg-white/10 text-xs font-mono font-bold text-white">WEBM</div>
            <div className="font-bold text-white text-lg">{webmLabel}</div>
            <div className="text-xs text-secondary leading-snug">{webmDetail}</div>
          </div>
          {selectedCodec === "webm" && webmSupported && (
            <span className="absolute bottom-3 right-3 text-emerald-300 text-xs font-bold">✓ Selected</span>
          )}
          {!webmSupported && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/5 pointer-events-none">
              <span className="text-xs text-secondary/60">Not supported in this browser</span>
            </div>
          )}
        </OptionCard>
      </div>
      <p className="text-xs text-secondary leading-relaxed">
        {mp4Supported && webmSupported
          ? "Both formats use deterministic WebCodecs encoding. MP4 (H.264) offers the best device compatibility; WebM prefers VP9 with VP8 fallback."
          : mp4Supported
          ? "Only MP4 is supported in this browser. WebM is unavailable."
          : webmSupported
          ? "Only WebM is supported in this browser. MP4 is unavailable."
          : "No export format is supported in this browser."}
      </p>
    </div>
  );
};

const VideoExportPage = () => {
  const { error: notifyError, success: notifySuccess, loading: notifyLoading, progress: notifyProgress, info: notifyInfo, remove: removeNotification } = useNotifications();
  const { orderId } = useParams();
  const [stage, setStage] = useState("idle");
  const [progress, setProgress] = useState(0);
  const [videoBlob, setVideoBlob] = useState(null);
  const [error, setError] = useState(null);
  const [product, setProduct] = useState(null);
  const [personalization, setPersonalization] = useState({});
  const [selectedFormat, setSelectedFormat] = useState("landscape");
  const [selectedQuality, setSelectedQuality] = useState("fullhd");
  const [selectedCodec, setSelectedCodec] = useState("mp4");
  const [supportedCodecs, setSupportedCodecs] = useState(null);
  const [exportResult, setExportResult] = useState(null);
  const [previewError, setPreviewError] = useState(false);

  const previewFrameRef = useRef(null);
  const sessionRef = useRef(null);
  const progressRef = useRef(0);
  const recordingRef = useRef(false);
  const videoUrlRef = useRef(null);
  const exportAbortRef = useRef(false);
  const exportControllerRef = useRef(null);
  const recordingStartRef = useRef(null);
  const loadingNotificationRef = useRef(null);
  const progressNotificationRef = useRef(null);

  if (!sessionRef.current) sessionRef.current = createPreviewSessionId();

  useEffect(() => {
    document.title = "Export Video | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
        videoUrlRef.current = null;
      }
      exportControllerRef.current?.abort();
      exportControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (isChristmasGiftReady(event, previewFrameRef.current, sessionRef.current) && product?.id === "christmas-magic-3d") {
        postChristmasGiftCustomization(previewFrameRef.current, sessionRef.current, personalization);
        postChristmasExportAuthorization(previewFrameRef.current, sessionRef.current);
      }
      if (isChristmasExportAuthorizationAck(event, previewFrameRef.current, sessionRef.current)) return;
      if (isPreviewProgress(event, sessionRef.current)) {
        const { time, duration } = event.data.payload || {};
        if (Number(duration) > 0) {
          const pct = Math.min(100, (Number(time) / Number(duration)) * 100);
          progressRef.current = pct;
          if (recordingRef.current) setProgress(pct);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [product, personalization]);

  useEffect(() => {
    const fetchOrder = async () => {
      const loadingId = notifyLoading("Verifying order", "Confirming your purchase for video export…");
      try {
        const accessToken = loadLocalOrderAccess(orderId) || sessionStorage.getItem(`lab-access-${orderId}`) || "";
        const purchaseProof = loadPurchaseProof(orderId);
        const response = await fetch("/api/lab/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: window.location.origin },
          body: JSON.stringify({ orderId, accessToken, purchaseProof }),
        });
        const data = await response.json().catch(() => null);
        removeNotification(loadingId);
        if (data?.status === "verified" && data.downloadEligible && data.purchaseOption === "download_video") {
          const prod = getProductBySlug(catalogueData.products, data.productId || data.product?.id);
          if (!prod) {
            notifyError("Product not found", "The product for this order was not found in the catalogue.", { action: "Dismiss", duration: 8000 });
            setError("Product for this order was not found.");
            return;
          }
          setProduct(prod);
          const serverPersonalization = data.personalization || {};
          setPersonalization({
            recipientName: serverPersonalization.recipientName || "",
            senderName: serverPersonalization.senderName || "",
            message: serverPersonalization.message || "",
            colorPreset: serverPersonalization.colorPreset || "crimson",
            format: serverPersonalization.format || "landscape",
          });
          setSelectedFormat(serverPersonalization.format || "landscape");
          notifySuccess("Order verified", "Your purchase is confirmed. You can now export your video.", { duration: 4000 });
        } else {
          notifyError("Order not verified", "This page requires a verified Download Video purchase.", { action: "Dismiss", duration: 8000 });
          setError("Order not verified for video export. This page requires a verified Download Video purchase.");
        }
      } catch (err) {
        removeNotification(loadingId);
        notifyError("Verification failed", "Failed to verify your order. Please check your connection and try again.", { action: "Retry", duration: 8000 });
        setError("Failed to verify order.");
      }
    };
    fetchOrder();
  }, [orderId]);

  useEffect(() => {
    let active = true;
    const checkCapabilities = async () => {
      const base = getExportResolution(selectedFormat);
      const selected = selectedQuality === "hd" ? EXPORT_RESOLUTIONS[`${selectedFormat}_hd`] || base : base;
      const { width, height } = selected;
      const caps = await detectExportCapabilities(width, height);
      if (!active) return;
      setSupportedCodecs(caps);
      if (caps.mp4?.webcodecsH264) setSelectedCodec("mp4");
      else if (caps.webm?.vp9 || caps.webm?.vp8) setSelectedCodec("webm");
    };
    checkCapabilities().catch(() => {
      if (active) setSupportedCodecs(null);
    });
    return () => { active = false; };
  }, [selectedFormat, selectedQuality]);

  const sendToPreview = useCallback((type, payload) => postPreviewTransport(previewFrameRef.current, sessionRef.current, type, payload), []);

  const waitForPreviewReady = async () => {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const win = previewFrameRef.current?.contentWindow;
      if (win?.__ER__) return true;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return false;
  };

  const getExportConfig = () => {
    const aspectRatio = selectedFormat;
    const quality = selectedQuality;
    const { width, height } = getExportResolution(aspectRatio);
    const hdKey = quality === "hd" ? `${aspectRatio}_hd` : null;
    const hdRes = hdKey ? EXPORT_RESOLUTIONS[hdKey] : null;
    return {
      aspectRatio,
      width: hdRes ? hdRes.width : width,
      height: hdRes ? hdRes.height : height,
      containerFormat: selectedCodec,
    };
  };

  const startExport = async () => {
    if (!product || recordingRef.current) return;
    setStage("recording");
    setProgress(0);
    progressRef.current = 0;
    setError(null);
    setPreviewError(false);
    exportAbortRef.current = false;
    exportControllerRef.current = new AbortController();
    recordingStartRef.current = Date.now();

    const loadingId = notifyLoading("Preparing animation", "Getting the preview ready for export…");
    let progressId = null;
    loadingNotificationRef.current = loadingId;

    try {
      if (!(await waitForPreviewReady())) throw new Error("Preview did not finish loading. Please reload and try again.");

      removeNotification(loadingId);
      loadingNotificationRef.current = null;
      progressId = notifyProgress("Rendering video", "Your personalized cinematic video is being rendered locally…");
      progressNotificationRef.current = progressId;

      postPreviewCustomization(previewFrameRef.current, sessionRef.current, {
        recipientName: personalization.recipientName || "",
        senderName: personalization.senderName || "",
        message: personalization.message || "",
        colorPreset: personalization.colorPreset || "crimson",
        format: selectedFormat,
      });
      sendToPreview("ETERNAL_ROSE_SEEK", { time: 0 });
      await new Promise((resolve) => setTimeout(resolve, 250));

      const { width, height, containerFormat } = getExportConfig();

      const result = await exportVideo(
        { ...personalization, format: selectedFormat },
        selectedFormat,
        (pct) => {
          if (!exportAbortRef.current) {
            progressRef.current = pct;
            setProgress(pct);
          }
        },
        width,
        height,
        containerFormat,
        { signal: exportControllerRef.current.signal }
      );

      if (exportAbortRef.current) {
        removeNotification(progressId);
        progressNotificationRef.current = null;
        return;
      }

      removeNotification(progressId);
      progressNotificationRef.current = null;
      recordingRef.current = false;
      sendToPreview("ETERNAL_ROSE_PAUSE");
      setVideoBlob(result.blob);
      setExportResult(result);
      const url = URL.createObjectURL(result.blob);
      videoUrlRef.current = url;
      setProgress(100);
      setStage("complete");
      notifySuccess("Video export completed", "Your personalized video is ready to download.", { duration: 4000 });
    } catch (err) {
      removeNotification(loadingId);
      loadingNotificationRef.current = null;
      if (progressId) {
        removeNotification(progressId);
        progressNotificationRef.current = null;
      }
      recordingRef.current = false;
      if (err?.code === "EXPORT_CANCELLED" || exportAbortRef.current) return;
      const mapped = mapErrorToNotification(err);
      notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
      setError(err?.message || "Failed to export video");
      setStage("error");
    } finally {
      exportControllerRef.current = null;
      removeNotification(loadingId);
      loadingNotificationRef.current = null;
      if (progressId) {
        removeNotification(progressId);
        progressNotificationRef.current = null;
      }
    }
  };

  const cancelExport = () => {
    exportAbortRef.current = true;
    exportControllerRef.current?.abort();
    recordingRef.current = false;
    sendToPreview("ETERNAL_ROSE_PAUSE");
    setStage("idle");
    setProgress(0);
    progressRef.current = 0;
    recordingStartRef.current = null;
    if (loadingNotificationRef.current) {
      removeNotification(loadingNotificationRef.current);
      loadingNotificationRef.current = null;
    }
    if (progressNotificationRef.current) {
      removeNotification(progressNotificationRef.current);
      progressNotificationRef.current = null;
    }
    notifyInfo("Export cancelled", "Video export was cancelled by you.", { duration: 4000 });
  };

  const downloadVideo = () => {
    if (!videoBlob || !videoUrlRef.current) return;
    const anchor = document.createElement("a");
    anchor.href = videoUrlRef.current;
    const ext = selectedCodec === "mp4" ? "mp4" : "webm";
    const safeRecipient = String(personalization.recipientName || "gift").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gift";
    anchor.download = `eternal-rose-${safeRecipient}.${ext}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    notifySuccess("Download started", "Your video download has begun. Check your browser downloads.", { duration: 4000 });
    setTimeout(() => URL.revokeObjectURL(videoUrlRef.current), 1000);
  };

  const openPreview = () => {
    if (!videoUrlRef.current) return;
    window.open(videoUrlRef.current, "_blank", "noopener,noreferrer");
  };

  const retryExport = () => {
    setStage("idle");
    setVideoBlob(null);
    setExportResult(null);
    setProgress(0);
    setError(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
  };

  if (!product) {
    return (
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <p className={styles.sectionSubText}>Creative Lab</p>
          <h1 className={styles.sectionHeadText}>Video Export</h1>
          <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>
            {error || "Verifying your order…"}
          </p>
          <div className='mt-8'>
            <Link to='/lab' className='inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-5 py-3 text-sm font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.35)] transition hover:brightness-110'>
              <FaArrowLeft size={14} /> Back to Creative Lab
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const iframeSrc = getPreviewIframeSrc(product.slug, { record: "1", watermark: "0" });
  const isChristmasProduct = product.id === "christmas-magic-3d";
  const { width, height } = getExportConfig();
  const aspectRatioClass = selectedFormat === "portrait" ? "aspect-[9/16]" : selectedFormat === "square" ? "aspect-square" : "aspect-video";
  const isMp4 = selectedCodec === "mp4";
  const formatLabel = isMp4 ? "MP4" : "WebM";
  const formatIcon = isMp4 ? "MP4" : "WEBM";
  const selectedCodecSupported = isMp4
    ? Boolean(supportedCodecs?.mp4?.webcodecsH264)
    : Boolean(supportedCodecs?.webm?.vp9 || supportedCodecs?.webm?.vp8);
  const selectedCodecLabel = isMp4
    ? "H.264"
    : supportedCodecs?.webm?.vp9 ? "VP9" : supportedCodecs?.webm?.vp8 ? "VP8" : "Unavailable";
  const actualCodecLabel = exportResult?.codec?.startsWith("avc1")
    ? "H.264"
    : exportResult?.codec?.startsWith("vp09") ? "VP9" : exportResult?.codec?.toUpperCase?.() || selectedCodecLabel;
  const elapsed = recordingStartRef.current ? Date.now() - recordingStartRef.current : 0;
  const estimatedRemaining = stage === "recording" ? estimateRemaining(progress, elapsed) : null;

  return (
    <div className='bg-primary relative z-0 min-h-screen'>
      <Navbar />
      <main className={`mx-auto w-full max-w-7xl ${styles.padding} pt-32 pb-20`}>
        <nav aria-label='Breadcrumb' className='flex items-center gap-1.5 text-sm text-secondary'>
          <Link to='/lab' className='transition hover:text-white'>Creative Lab</Link>
          <FaChevronRight size={10} aria-hidden='true' />
          <Link to={`/lab/${product.slug}`} className='transition hover:text-white'>{product.title}</Link>
          <FaChevronRight size={10} aria-hidden='true' />
          <span aria-current='page' className='font-semibold text-white'>Export Video</span>
        </nav>

        <div className='mt-8'>
          <p className={styles.sectionSubText}>Video Export</p>
          <h1 className='mt-1 text-3xl font-extrabold text-white sm:text-4xl'>{product.title}</h1>
          <p className='mt-3 text-secondary'>Generate your personalized cinematic video. Rendering runs locally in your browser — please keep this tab visible.</p>
        </div>

        <div className='mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]'>
          <div>
            <Card className="p-0">
              <div className={`relative ${aspectRatioClass} w-full overflow-hidden rounded-3xl bg-[#050816]`}>
                {iframeSrc && (
                  <iframe
                    ref={previewFrameRef}
                    title={`Video export preview of ${product.title}`}
                    src={iframeSrc}
                    referrerPolicy='no-referrer'
                    sandbox={isChristmasProduct ? 'allow-scripts allow-downloads' : 'allow-scripts allow-same-origin'}
                    scrolling='no'
                    className='absolute inset-0 block h-full w-full border-0 bg-[#050816]'
                    allow='fullscreen'
                    loading='eager'
                    onLoad={() => {
                      if (isChristmasProduct) {
                        postPreviewTransport(previewFrameRef.current, sessionRef.current, "CHRISTMAS_GIFT_REQUEST_READY", { version: 1, sessionId: sessionRef.current });
                      }
                    }}
                    onError={() => setPreviewError(true)}
                  />
                )}
                {previewError && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80">
                    <div className="text-center p-6">
                      <FaVideo className="mx-auto h-12 w-12 text-[#915EFF]/50" />
                      <p className="mt-3 text-sm text-secondary">Preview unavailable in this context</p>
                    </div>
                  </div>
                )}
                {stage === "recording" && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80">
                    <div className="text-center p-6">
                      <div className="relative mx-auto mb-4">
                        <svg className="h-24 w-24 text-[#915EFF]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-20" />
                          <path
                            d="M12 2a10 10 0 0 1 10 10"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            className="animate-spin transform origin-center"
                          />
                        </svg>
                        <span className="absolute bottom-0 right-0 h-6 w-6 rounded-full bg-red-500 flex items-center justify-center">
                          <span className="h-3 w-3 rounded-full bg-red-500 animate-pulse" />
                        </span>
                      </div>
                      <p className="text-xl font-bold text-white">Rendering your video…</p>
                      <p className="mt-2 text-sm text-secondary">{width}×{height} · {formatLabel} · 30 FPS</p>
                      <div className="mt-6 w-full max-w-xs mx-auto">
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 transition-all duration-300 ease-out"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <p className="mt-2 text-sm text-secondary text-center">{Math.round(progress)}% · {Math.round((progress / 100) * 840)} / 840 frames</p>
                        <p className="mt-1 text-xs text-secondary/80 text-center">Elapsed processing: {formatDuration(elapsed)}</p>
                        {estimatedRemaining && <p className="mt-1 text-xs text-secondary/70 text-center">Estimated remaining: {estimatedRemaining}</p>}
                      </div>
                      <GhostButton onClick={cancelExport} icon={FaXmark} className="mt-6">
                        Cancel
                      </GhostButton>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {isChristmasProduct ? (
              <Card className="mt-5 border-emerald-300/20 bg-emerald-500/5">
                <h3 className="text-lg font-bold text-white">Verified Christmas video export</h3>
                <p className="mt-2 text-sm leading-6 text-secondary">
                  This export is unlocked by the server-verified purchase above. Use the Christmas preview controls to choose the theme, music, personalization, format, and export settings. Rendering stays local in your browser.
                </p>
                <p className="mt-3 text-xs leading-5 text-secondary/80">The preview remains an isolated client application; browser-delivered code cannot provide absolute DRM.</p>
              </Card>
            ) : stage === "idle" && (
              <Card className="mt-5 animate-fade-in">
                <h3 className='text-lg font-bold text-white flex items-center gap-2'>
                  <FaSliders size={18} className="text-[#915EFF]" aria-hidden="true" />
                  Export Settings
                </h3>
                <div className="mt-5 animate-fade-in space-y-6">
                  <ResolutionSelector
                    selectedFormat={selectedFormat}
                    onChange={setSelectedFormat}
                    disabled={stage !== "idle"}
                  />
                  <QualitySelector
                    selectedQuality={selectedQuality}
                    selectedFormat={selectedFormat}
                    onChange={setSelectedQuality}
                    disabled={stage !== "idle"}
                  />
                </div>
                <CodecSelector
                  selectedCodec={selectedCodec}
                  onChange={setSelectedCodec}
                  disabled={stage !== "idle"}
                  capabilities={supportedCodecs}
                />
              </Card>
            )}

            {!isChristmasProduct && <div className={`mt-5 animate-fade-in ${stage === "idle" ? "" : "hidden"}`}>
              <PrimaryButton onClick={startExport} disabled={!selectedCodecSupported} icon={FaVideo} aria-label="Start video export">
                <FaVideo size={22} aria-hidden="true" />
                <span>Create My {isMp4 ? "MP4" : "WebM"} Video</span>
                <span className="hidden sm:inline">({width}×{height} · {formatDuration(RECORD_DURATION_MS)})</span>
              </PrimaryButton>
            </div>}

            {stage === "complete" && videoBlob && videoUrlRef.current && (
              <div className='mt-5 space-y-4 animate-fade-in'>
                <Card className="border-emerald-300/30 bg-emerald-500/10">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                      <FaCheck size={24} strokeWidth={2.5} />
                    </div>
                    <div>
                      <p className="font-bold text-white text-lg">Your video is ready</p>
                      <p className="text-sm text-secondary">
                        <Badge color="white">{formatLabel}</Badge>
                        <span className="text-white/50 mx-1">·</span>
                        <span className="text-white/80">{width}×{height}</span>
                        <span className="text-white/50 mx-1">·</span>
                        <span className="text-white/80">{formatDuration(RECORD_DURATION_MS)}</span>
                        <span className="text-white/50 mx-1">·</span>
                        <span className="text-white/80">{formatBytes(videoBlob.size)}</span>
                        <span className="text-white/50 mx-1">·</span>
                        <span className="text-white/80">30 FPS</span>
                        {exportResult?.encodingPath && (
                          <>
                            <span className="text-white/50 mx-1">·</span>
                            <Badge color="preferred">{actualCodecLabel} · deterministic</Badge>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </Card>

                <video
                  src={videoUrlRef.current}
                  controls
                  className="w-full rounded-2xl bg-black"
                  poster=""
                  playsInline
                />

                <div className="flex flex-col sm:flex-row gap-3">
                  <PrimaryButton onClick={downloadVideo} icon={FaDownload} aria-label="Download video" fullWidth={false} className="flex-1">
                    <FaDownload size={20} aria-hidden="true" />
                    <span>Download Video</span>
                  </PrimaryButton>

                  <SecondaryButton onClick={openPreview} icon={FaEye} aria-label="Preview video in new tab" fullWidth={false} className="flex-1">
                    <FaEye size={20} aria-hidden="true" />
                    <span>Open Preview</span>
                  </SecondaryButton>
                </div>

                <GhostButton onClick={retryExport} icon={FaRotateRight} className="mt-3 w-full">
                  <FaRotateRight size={16} aria-hidden="true" />
                  <span>Export Another</span>
                </GhostButton>
              </div>
            )}

            {stage === "error" && (
              <Card className="mt-5 border-red-300/30 bg-red-500/10 animate-fade-in">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-400/15 text-red-300">
                    <FaVideo size={20} />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-red-300">Export failed</p>
                    <p className="mt-1 text-sm text-secondary">{error}</p>
                    <PrimaryButton onClick={retryExport} icon={FaRotateRight} className="mt-4" fullWidth={false}>
                      <FaRotateRight size={14} aria-hidden="true" />
                      Try Again
                    </PrimaryButton>
                  </div>
                </div>
              </Card>
            )}
          </div>

          <aside className='lg:sticky lg:top-28 lg:self-start'>
            <Card>
              <h3 className='text-xl font-bold text-white flex items-center gap-2'>
                <FaFilm size={20} className="text-[#915EFF]" aria-hidden="true" />
                Export Summary
              </h3>

              <dl className='mt-4 space-y-3 text-sm'>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Resolution</dt>
                  <dd className='font-semibold text-white'>{width}×{height}</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Aspect Ratio</dt>
                  <dd className='font-semibold text-white capitalize'>{selectedFormat}</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Quality</dt>
                  <dd className='font-semibold text-white'>{selectedQuality === "fullhd" ? "Full HD" : "HD"}</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Duration</dt>
                  <dd className='font-semibold text-white'>{formatDuration(RECORD_DURATION_MS)}</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Format</dt>
                  <dd className='font-semibold text-white flex items-center gap-2'>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-white/5 text-white/80">
                      {formatIcon}
                    </span>
                    <span>{formatLabel} ({selectedCodecLabel})</span>
                    {selectedCodecSupported && <Badge color="preferred">Deterministic</Badge>}
                  </dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Framerate</dt>
                  <dd className='font-semibold text-white'>30 FPS</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Target bitrate</dt>
                  <dd className='font-semibold text-white'>{selectedQuality === "fullhd" ? "15 Mbps" : "8 Mbps"}</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Audio</dt>
                  <dd className='font-semibold text-white'>Not included</dd>
                </div>
                <div className='flex items-center justify-between py-2 border-b border-white/5'>
                  <dt className='text-secondary'>Watermark</dt>
                  <dd className='font-semibold text-white flex items-center gap-2'>
                    <FaLock size={12} className="text-emerald-300" aria-hidden="true" />
                    Removed (purchased)
                  </dd>
                </div>
                <div className='flex items-center justify-between py-2'>
                  <dt className='text-secondary'>Personalization</dt>
                  <dd className='font-semibold text-white'>{personalization.recipientName || "My Love"}</dd>
                </div>
              </dl>

              <div className='mt-5 rounded-xl border border-white/10 bg-gradient-to-br from-[#915EFF]/10 to-fuchsia-500/10 p-4'>
                <h4 className='font-bold text-white flex items-center gap-2'>
                  <FaCircleInfo size={16} className="text-[#915EFF]" aria-hidden="true" />
                  What you get
                </h4>
                <ul className='mt-3 space-y-2 text-sm text-secondary'>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> Your personalized cinematic rose video</li>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> Rich original colors — no fading</li>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> Full 28-second animation, start to finish</li>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> Your names and message included</li>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> No watermark on purchased exports</li>
                  <li className='flex items-start gap-2'><FaCheck size={14} className='shrink-0 text-emerald-300' /> Deterministic {formatLabel} ({selectedCodecLabel}) export</li>
                </ul>
              </div>

              <Link to={`/lab/${product.slug}`} className='mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
                <FaArrowLeft size={13} /> Back to product
              </Link>
            </Card>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default VideoExportPage;
