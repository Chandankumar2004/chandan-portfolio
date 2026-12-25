import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  FaArrowLeft,
  FaChevronRight,
  FaCode,
  FaDownload,
  FaExpand,
  FaPause,
  FaPlay,
  FaRotateRight,
  FaShare,
  FaShield,
  FaVideo,
  FaVolumeHigh,
  FaVolumeXmark,
  FaWandMagicSparkles,
  FaKey,
  FaLink,
  FaWhatsapp,
  FaXmark,
  FaCheck,
  FaReceipt,
} from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getPreviewIframeSrc } from "../components/lab/previews/registry";
import { formatPrice, getConfiguredPurchaseOptions, getProductBySlug, getPurchaseOptions, withCategoryLabels } from "../lab/lib/catalogue";
import {
  createPreviewSessionId,
  isPreviewCustomizationAck,
  isPreviewProgress,
  isPreviewReady,
  postPreviewCustomization,
  postPreviewTransport,
} from "../lab/lib/livePreview";
import {
  loadLocalOrderAccess,
  saveLocalOrderAccess,
  savePurchaseProof,
  saveRecoveryProof,
} from "../lab/lib/localTestProducts";
import { requestDownload } from "../lab/lib/download";
import { launchCashfreeCheckout } from "../lab/lib/cashfreeSdk";
import { copyText, downloadReceipt } from "../lab/lib/receipt";
import { LEGAL_CONFIG } from "../lab/lib/legalConfig";
import { applyProductSeo } from "../lab/lib/seo";
import catalogueData from "../lab/data/products.json";
import { styles } from "../styles";
import { useNotifications } from "../components/lab/notifications/NotificationContext.jsx";
import { mapErrorToNotification } from "../components/lab/notifications/notificationMapper.js";

const IconRenderer = ({ icon: Component, ...props }) => Component ? <Component {...props} /> : null;

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00Z`)
  );

const formatClock = (seconds) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const postJson = async (path, body) => {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: window.location.origin },
    body: JSON.stringify(body),
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { response, data };
};

const errorMessage = (data, fallback) => data?.error?.message || data?.message || fallback;
const giftSharePath = (shareProof, productId) => {
  const token = encodeURIComponent(shareProof);
  const suffix = productId === "christmas-magic-3d" ? "?product=christmas-magic-3d" : "";
  return `/lab/gift/${token}${suffix}`;
};

const SourceInstructions = ({ product }) => {
  const hasSourceOption = getPurchaseOptions(product).some((option) => option.id === "download_source");
  if (!hasSourceOption) return null;
  const instructions = product.sourceInstructions || {};
  const runSummary = instructions.summary || "Extract the ZIP and open the folder locally. Follow the product README for setup details.";
  const customize = instructions.customize || "Review the included README for product-specific configuration and customization guidance.";
  return (
    <section aria-label='How to run the source code' className='lab-panel mt-10 rounded-3xl p-6 sm:p-7'>
      <p className='text-xs font-bold uppercase tracking-[0.18em] text-[#c4b5fd]'>After download</p>
      <h3 className='mt-2 text-xl font-bold text-white'>How to run your source code</h3>
      <p className='mt-2 text-sm leading-6 text-secondary'>{runSummary}</p>
      <div className='mt-5 grid gap-3 sm:grid-cols-2'>
        <details className='lab-control rounded-2xl p-4' open>
          <summary className='cursor-pointer font-bold text-white'>Run with VS Code</summary>
          <ol className='mt-3 list-decimal space-y-1 pl-5 text-sm leading-6 text-secondary'>
            <li>Extract the ZIP and open the folder in VS Code.</li>
            <li>Install the Live Server extension.</li>
            <li>Right-click <code className='text-[#ddd6fe]'>index.html</code> and choose Open with Live Server.</li>
          </ol>
        </details>
        <details className='lab-control rounded-2xl p-4'>
          <summary className='cursor-pointer font-bold text-white'>Run with Python</summary>
          <p className='mt-3 text-sm leading-6 text-secondary'>Open a terminal in the extracted folder and run:</p>
          <code className='mt-2 block rounded-xl bg-black/30 px-3 py-2 text-sm text-[#ddd6fe]'>python -m http.server 8000</code>
          <p className='mt-2 text-sm text-secondary'>Then open <code className='text-[#ddd6fe]'>http://localhost:8000</code>.</p>
        </details>
      </div>
      <div className='mt-3 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-6 text-secondary'>
        <strong className='text-white'>Customize:</strong> {customize} Host the extracted folder on Netlify, Vercel, or GitHub Pages when ready.
      </div>
    </section>
  );
};

const PrimaryButton = ({ children, onClick, disabled, icon, className = "", loading = false, fullWidth = true }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-5 py-3 text-base font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.35)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0a26] min-h-[48px] disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""} ${className}`}
  >
    {loading ? (
      <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
    ) : <IconRenderer icon={icon} size={18} aria-hidden="true" />}
    {children}
  </button>
);

const SecondaryButton = ({ children, onClick, disabled, icon, className = "", fullWidth = true }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-bold text-white min-h-[48px] disabled:cursor-not-allowed disabled:opacity-50 ${fullWidth ? "w-full" : ""} ${className}`}
    style={{ background: "linear-gradient(135deg, rgba(145,94,255,0.2), rgba(255,0,255,0.1))", border: "1px solid rgba(145,94,255,0.3)" }}
  >
    <IconRenderer icon={icon} size={16} aria-hidden="true" />
    {children}
  </button>
);

const GhostButton = ({ children, onClick, disabled, icon, className = "", fullWidth = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-bold text-secondary transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] min-h-[44px] disabled:cursor-not-allowed disabled:opacity-50 ${fullWidth ? "w-full" : ""} ${className}`}
  >
    <IconRenderer icon={icon} size={14} aria-hidden="true" />
    {children}
  </button>
);

const Card = forwardRef(({ children, className = "", padding = "p-6" }, ref) => (
  <div ref={ref} className={`neo-surface rounded-3xl border border-white/10 ${padding} ${className}`}>{children}</div>
));

const Badge = ({ children, color = "violet", className = "" }) => {
  const colors = {
    violet: "bg-violet-400/10 text-violet-200 ring-violet-300/20",
    emerald: "bg-emerald-400/10 text-emerald-200 ring-emerald-300/20",
    amber: "bg-amber-400/10 text-amber-200 ring-amber-300/20",
    white: "bg-white/10 text-white ring-white/20",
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

const DEFAULT_CUSTOMIZATION = {
  recipientName: "My Love",
  senderName: "Aarav",
  message: "A rose that blooms forever, just like us.",
  colorPreset: "crimson",
  format: "landscape",
};

const loadCustomization = () => {
  try {
    const saved = sessionStorage.getItem("cl-customization");
    if (saved) {
      const parsed = JSON.parse(saved);
      return { ...DEFAULT_CUSTOMIZATION, ...parsed };
    }
  } catch {
    // ignore malformed storage
  }
  return { ...DEFAULT_CUSTOMIZATION };
};

const saveCustomization = (data) => {
  try {
    sessionStorage.setItem("cl-customization", JSON.stringify(data));
  } catch {
    // ignore storage failures
  }
};

const ProductDetails = () => {
  const { error: notifyError, success: notifySuccess, loading: notifyLoading, info: notifyInfo, remove: removeNotification } = useNotifications();
  const { slug } = useParams();
  const navigate = useNavigate();
  const product = getProductBySlug(catalogueData.products, slug);
  const sessionRef = useRef(null);
  if (!sessionRef.current) sessionRef.current = createPreviewSessionId();
  const previewFrameRef = useRef(null);
  const iframeReadyRef = useRef(false);
  const previewBoxRef = useRef(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [progress, setProgress] = useState({ time: 0, duration: 28, playing: true });
  const [muted, setMuted] = useState(false);
  const [customization, setCustomization] = useState(loadCustomization);
  const customizationRef = useRef(customization);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showRecover, setShowRecover] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [busyOption, setBusyOption] = useState(null);
  const [notice, setNotice] = useState(null);
  const [shareResult, setShareResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [prePaymentReceipt, setPrePaymentReceipt] = useState(null);
  const [receiptLaunching, setReceiptLaunching] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [contactError, setContactError] = useState("");
  const [previewChristmasCheckout, setPreviewChristmasCheckout] = useState(false);
  const consentBoxRef = useRef(null);

  useEffect(() => {
    if (product?.id !== "christmas-magic-3d") {
      setPreviewChristmasCheckout(false);
      return undefined;
    }
    let active = true;
    fetch("/api/lab/preview-config", { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (active) setPreviewChristmasCheckout(data?.christmasSandboxCheckoutEnabled === true);
      })
      .catch(() => {
        if (active) setPreviewChristmasCheckout(false);
      });
    return () => { active = false; };
  }, [product?.id]);

  useEffect(() => {
    if (!product) {
      document.title = "Product Not Found | Creative Lab";
      return undefined;
    }
    const label = catalogueData.categories.find((c) => c.id === product.category)?.label;
    return applyProductSeo(product, label);
  }, [product]);

  const sendLatestCustomization = useCallback(() => {
    if (!iframeReadyRef.current) return false;
    return postPreviewCustomization(previewFrameRef.current, sessionRef.current, customizationRef.current);
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (isPreviewReady(event, previewFrameRef.current)) {
        iframeReadyRef.current = true;
        sendLatestCustomization();
        postPreviewTransport(previewFrameRef.current, sessionRef.current, "ETERNAL_ROSE_PLAY");
        return;
      }
      if (isPreviewCustomizationAck(event, previewFrameRef.current, sessionRef.current)) {
        iframeReadyRef.current = true;
        return;
      }
      if (isPreviewProgress(event, sessionRef.current, previewFrameRef.current)) {
        const { time, duration, playing } = event.data.payload || {};
        setProgress({
          time: Number(time) || 0,
          duration: Number(duration) || 28,
          playing: Boolean(playing),
        });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendLatestCustomization]);

  // Keep the ref in sync with state so iframe onLoad (and postPreviewCustomization)
  // always sends the latest accepted personalization, including after a page
  // reload restores state from sessionStorage.
  useEffect(() => {
    customizationRef.current = customization;
  }, [customization]);

  if (!product) {
    return (
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <p className={styles.sectionSubText}>Creative Lab</p>
          <h1 className={styles.sectionHeadText}>Product not found.</h1>
          <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>
            This creation does not exist, or it is not currently published.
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

  const [labelledProduct] = withCategoryLabels([product], catalogueData.categories);
  const previewOnly = Boolean(product.previewOnly) && !previewChristmasCheckout;
  const options = getConfiguredPurchaseOptions(product);
  const optionById = (id) => options.find((option) => option.id === id);
  const startingPricePaise = options.length > 0 ? Math.min(...options.map((option) => option.pricePaise)) : null;
  const iframeSrc = getPreviewIframeSrc(product.slug) || `/lab/preview/${product.slug}?embed=true`;
  const purchaseDisabled = Boolean(product.demo || (product.purchaseDisabled && !previewChristmasCheckout) || previewOnly);
  const busy = busyOption !== null;

  const sendTransport = (type, payload) => postPreviewTransport(previewFrameRef.current, sessionRef.current, type, payload);

  const applyCustomization = (data) => {
    customizationRef.current = data;
    setCustomization(data);
    saveCustomization(data);
    if (iframeReadyRef.current) {
      postPreviewCustomization(previewFrameRef.current, sessionRef.current, data);
    }
  };

  const togglePlay = () => sendTransport(progress.playing ? "ETERNAL_ROSE_PAUSE" : "ETERNAL_ROSE_PLAY");
  const replay = () => {
    sendTransport("ETERNAL_ROSE_REPLAY");
    setProgress((prev) => ({ ...prev, time: 0, playing: true }));
  };
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    sendTransport("ETERNAL_ROSE_MUTE", { muted: next });
  };
  const seekFromBar = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const time = fraction * (progress.duration || 28);
    sendTransport("ETERNAL_ROSE_SEEK", { time });
    setProgress((prev) => ({ ...prev, time }));
  };
  const goFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await previewBoxRef.current?.requestFullscreen?.();
    } catch {
      notifyError("Fullscreen unavailable", "Fullscreen is not available in this browser frame.", { action: "Dismiss", duration: 6000 });
    }
  };

  const handleCustomizeSubmit = (data) => {
    applyCustomization(data);
    setShowCustomize(false);
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      runPurchase(action, data);
    }
  };

  const launchCashfree = async (paymentSessionId, sdkMode) => {
    const result = await launchCashfreeCheckout({
      paymentSessionId,
      mode: sdkMode || "sandbox",
      redirectTarget: "_self",
    });
    if (result?.error) throw new Error(result.error.message || "The secure payment window could not be opened.");
    return result;
  };

  const runPurchase = async (optionId, customOverride) => {
    const option = optionById(optionId);
    if (!option || purchaseDisabled || busy) return;
    const email = buyerEmail.trim();
    const phone = buyerPhone.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setContactError("Please enter a valid email for the receipt and recovery.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setContactError("Please enter a valid 10-digit Indian mobile number (required for payment).");
      return;
    }
    setContactError("");
    const custom = customOverride || customizationRef.current;
    setBusyOption(optionId);
    const loadingId = notifyLoading("Preparing checkout", "Your order is being created…");
    try {
      const { response, data } = await postJson("/api/lab/checkout", {
        productId: product.id,
        customerName: custom.senderName || "Test User",
        customerEmail: email,
        customerPhone: phone,
        idempotencyKey: `cl-${product.id}-${optionId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        purchaseOption: optionId,
        amountPaise: option.pricePaise,
        legalConsent: { policyVersion: LEGAL_CONFIG.policyVersion, acceptedAt: new Date().toISOString() },
        personalization: {
          recipientName: custom.recipientName || "",
          senderName: custom.senderName || "",
          message: custom.message || "",
          colorPreset: custom.colorPreset || "crimson",
          format: custom.format || "landscape",
        },
      });
      if (!response.ok || !data?.orderId) {
        throw new Error(errorMessage(data, "Checkout is not currently available."));
      }
      if (data.accessToken) saveLocalOrderAccess(data.orderId, data.accessToken);
      if (data.purchaseProof) savePurchaseProof(data.orderId, data.purchaseProof);
      if (data.recoveryProof) saveRecoveryProof(data.orderId, data.recoveryProof);
      try {
        sessionStorage.setItem(`lab-personalization-${data.orderId}`, JSON.stringify(custom));
      } catch {
        // personalization copy is best-effort; server verification still applies
      }

      if (data.checkout?.type === "cashfree" || data.mode === "cashfree") {
        if (data.recoveryProof) {
          setPrePaymentReceipt({
            orderId: data.orderId,
            recoveryProof: data.recoveryProof,
            paymentSessionId: data.checkout?.paymentSessionId,
            sdkMode: data.sdkMode || "sandbox",
          });
          removeNotification(loadingId);
          notifySuccess("Order created", `Order ${data.orderId} created. Save your recovery receipt, then continue to secure payment.`, { duration: 5000 });
          return;
        }
        removeNotification(loadingId);
        const paymentLoadingId = notifyLoading("Opening payment", "Connecting to secure Cashfree checkout…");
        try {
          const result = await launchCashfree(data.checkout?.paymentSessionId, data.sdkMode);
          if (!result?.redirect) {
            notifyError("Payment window did not redirect", "The payment window opened but did not redirect. You can close it and return to this page to check status.", { action: "Dismiss", duration: 8000 });
          }
        } catch (launchError) {
          notifyError("Payment window failed", launchError?.message || "Could not open the secure payment window. Please try again.", { action: "Retry", duration: 8000 });
        } finally {
          removeNotification(paymentLoadingId);
        }
        return;
      }

      const sim = await postJson("/api/lab/simulate", {
        orderId: data.orderId,
        accessToken: data.accessToken,
        outcome: "success",
      });
      if (!sim.response.ok) throw new Error(errorMessage(sim.data, "Payment simulation failed."));

      const verification = await postJson("/api/lab/verify", {
        orderId: data.orderId,
        accessToken: data.accessToken,
        purchaseProof: data.purchaseProof || "",
      });
      const verified = verification.data;
      if (!verification.response.ok || verified?.status !== "verified") {
        throw new Error(errorMessage(verified, `Payment status: ${verified?.status || "pending"}. Access was not unlocked.`));
      }
      if ((verified.purchaseOption || optionId) !== optionId) {
        throw new Error("This purchase does not include the selected option.");
      }

      if (optionId === "share_gift") {
        const shareProof = data.shareProof || sim.data?.shareProof;
        if (!shareProof) throw new Error("Share link could not be issued for this purchase.");
        setShareResult({
          orderId: data.orderId,
          link: `${window.location.origin}${giftSharePath(shareProof, product.id)}`,
          recoveryProof: data.recoveryProof || "",
        });
        notifySuccess("Share Gift link created", "Your personalized gift link is ready to share.", { duration: 4000 });
      } else if (optionId === "download_video") {
        notifySuccess("Payment verified", "Your purchase is confirmed. Opening your personalized video export…", { duration: 4000 });
        navigate(`/lab/export-video/${data.orderId}`);
      } else if (optionId === "download_source") {
        await requestDownload({ kind: "paid", orderId: data.orderId, accessToken: data.accessToken, purchaseProof: data.purchaseProof || "" });
        notifySuccess("Download started", "Your source ZIP download has begun. Check your browser downloads.", { duration: 4000 });
      }
    } catch (error) {
      removeNotification(loadingId);
      const mapped = mapErrorToNotification(error);
      notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
    } finally {
      removeNotification(loadingId);
      setBusyOption(null);
    }
  };

  const handleCopyReceiptCode = async () => {
    if (!prePaymentReceipt) return;
    const copied = await copyText(prePaymentReceipt.recoveryProof);
    setReceiptCopied(copied);
    if (copied) {
      notifySuccess("Copied to clipboard", "The recovery code has been copied.", { duration: 3000 });
    } else {
      setReceiptError("Could not copy the code. Select it manually instead.");
      notifyError("Copy failed", "Could not copy the recovery code. Please select it manually instead.", { action: "Retry", duration: 6000 });
    }
  };

  const handleContinueToPayment = async () => {
    if (!prePaymentReceipt || receiptLaunching) return;
    setReceiptLaunching(true);
    setReceiptError("");
    try {
      const result = await launchCashfree(prePaymentReceipt.paymentSessionId, prePaymentReceipt.sdkMode);
      if (!result?.redirect) {
        setReceiptError("The payment window opened but did not redirect. You can close it and return to this page to check status.");
      }
    } catch (error) {
      setReceiptError(error?.message || "Could not open the secure payment window. Please try again.");
    } finally {
      setReceiptLaunching(false);
    }
  };

  const startPurchase = (optionId) => {
    setSelectedOptionId(optionId);
    if (!consentChecked) {
      setConsentError(true);
      notifyError("Consent required", "Please review the policies and tick the consent box below before payment.", { action: "Dismiss", duration: 6000 });
      consentBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setConsentError(false);
    if (optionId === "share_gift" && !customizationRef.current.recipientName.trim()) {
      setPendingAction("share_gift");
      notifyInfo("Recipient name needed", "Add the recipient's name in Customize, then your gift link will be created.", { duration: 6000 });
      setShowCustomize(true);
      return;
    }
    runPurchase(optionId);
  };

  const copyShareLink = async () => {
    if (!shareResult) return;
    try {
      await navigator.clipboard.writeText(shareResult.link);
      setCopied(true);
      notifySuccess("Link copied", "The gift link has been copied to your clipboard.", { duration: 3000 });
    } catch {
      setCopied(false);
      notifyError("Copy failed", "Could not copy the gift link. Please try again.", { action: "Retry", duration: 6000 });
    }
  };

  const nativeShare = async () => {
    if (!shareResult || !navigator.share) return;
    try {
      await navigator.share({ title: product.title, text: "A gift for you", url: shareResult.link });
    } catch {
      return;
    }
  };

  const progressPercent = progress.duration > 0 ? Math.min(100, (progress.time / progress.duration) * 100) : 0;

  const ActionButton = ({ icon: Icon, label, price, onClick, disabled, busy: isBusy }) => (
    <button type="button" onClick={onClick} disabled={disabled} className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.02] px-4 py-3.5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#915EFF]/60 hover:shadow-[0_12px_32px_rgba(145,94,255,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#915EFF] to-fuchsia-500 text-white shadow-[0_6px_18px_rgba(145,94,255,0.45)] transition-transform duration-200 group-hover:scale-105">
        {isBusy ? (
          <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
        ) : (
          <Icon size={17} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-white">{label}</span>
      </span>
      {price != null && <span className="shrink-0 text-sm font-extrabold text-[#dcd4ff]">{formatPrice(price)}</span>}
    </button>
  );

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 min-h-screen'>
        <Navbar />
        <main className={`mx-auto w-full max-w-7xl ${styles.padding} pt-32 pb-20`}>
          <nav aria-label='Breadcrumb'>
            <ol className='flex flex-wrap items-center gap-1.5 text-sm text-secondary'>
              <li>
                <Link to='/lab' className='transition hover:text-white'>Creative Lab</Link>
              </li>
              <li aria-hidden='true'><FaChevronRight size={10} /></li>
              <li>
                <Link to={`/lab?category=${product.category}`} className='transition hover:text-white'>
                  {labelledProduct.categoryLabel}
                </Link>
              </li>
              <li aria-hidden='true'><FaChevronRight size={10} /></li>
              <li aria-current='page' className='font-semibold text-white'>{product.title}</li>
            </ol>
          </nav>

          <div className='mt-8'>
            <p className='text-[11px] font-bold uppercase tracking-wider text-[#c4b5fd]'>{labelledProduct.categoryLabel}</p>
            <h1 className='mt-2 text-3xl font-extrabold leading-tight text-white sm:text-4xl'>{product.title}</h1>
            <p className='mt-3 max-w-3xl text-[16px] leading-7 text-secondary'>{product.descriptionShort}</p>
          </div>

          <section aria-label='Cinematic preview' className='mt-8'>
            <div
              ref={previewBoxRef}
              className={`relative mx-auto w-full overflow-hidden rounded-3xl bg-[#050816] shadow-[0_20px_60px_rgba(0,0,0,0.45)] ${
                customization.format === "portrait" ? "aspect-[3/4] max-w-md" : "aspect-video max-w-6xl"
              }`}
            >
              <iframe
                ref={previewFrameRef}
                title={`Cinematic preview of ${product.title}`}
                src={iframeSrc}
                referrerPolicy='no-referrer'
                sandbox='allow-scripts'
                scrolling='no'
                allow='fullscreen'
                loading='eager'
                className='absolute inset-0 block h-full w-full border-0 bg-[#050816]'
                onLoad={() => {
                  setPreviewLoaded(true);
                  iframeReadyRef.current = false;
                  if (!previewOnly) {
                    postPreviewTransport(previewFrameRef.current, sessionRef.current, "ETERNAL_ROSE_REQUEST_READY");
                  }
                }}
              />
              {!previewLoaded && (
                <div className='absolute inset-0 z-10 flex items-center justify-center bg-[#050816]'>
                  <div className='text-center'>
                    <div className='canvas-loader mx-auto' />
                    <p className='mt-4 text-sm text-secondary'>Loading cinematic preview…</p>
                  </div>
                </div>
              )}
            </div>

            <div className='mx-auto mt-4 flex max-w-6xl items-center gap-3 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 backdrop-blur-sm'>
              <button type='button' onClick={togglePlay} aria-label={progress.playing ? "Pause preview" : "Play preview"} className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-[#915EFF]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]'>
                {progress.playing ? <FaPause size={15} /> : <FaPlay size={15} />}
              </button>
              <button type='button' onClick={replay} aria-label='Replay preview' className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-[#915EFF]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]'>
                <FaRotateRight size={15} />
              </button>
              <button
                type='button'
                onClick={seekFromBar}
                aria-label='Seek preview'
                className='group relative h-6 min-w-0 flex-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] rounded-full'
              >
                <span className='absolute inset-x-0 top-1/2 block h-1.5 -translate-y-1/2 rounded-full bg-white/10' />
                <span className='absolute left-0 top-1/2 block h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 transition-[width] duration-200' style={{ width: `${progressPercent}%` }} />
              </button>
              <span className='shrink-0 text-xs font-semibold tabular-nums text-secondary'>
                {formatClock(progress.time)} / {formatClock(progress.duration)}
              </span>
              <button type='button' onClick={toggleMute} aria-label={muted ? "Unmute preview" : "Mute preview"} aria-pressed={muted} className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-[#915EFF]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]'>
                {muted ? <FaVolumeXmark size={15} /> : <FaVolumeHigh size={15} />}
              </button>
              <button type='button' onClick={goFullscreen} aria-label='Fullscreen preview' className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-[#915EFF]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]'>
                <FaExpand size={15} />
              </button>
            </div>
            <p className='mx-auto mt-3 inline-flex max-w-6xl items-center gap-2 text-xs text-secondary'>
              <FaShield size={12} className='shrink-0' /> Preview shows watermark — removed after purchase.
            </p>
          </section>

          <section aria-label='Actions' className='mx-auto mt-8 max-w-6xl'>
            {previewOnly && (
              <Card className='mb-5 border-amber-300/20 bg-amber-400/5'>
                <p className='text-sm font-bold uppercase tracking-wider text-amber-200'>Preview available</p>
                <p className='mt-2 text-sm leading-6 text-secondary'>Purchases coming soon. Explore the free preview.</p>
              </Card>
            )}
            {!previewOnly && <Card ref={consentBoxRef} className="mb-5" aria-label='Checkout summary and consent'>
              <h2 className='text-sm font-bold uppercase tracking-wider text-[#c4b5fd]'>Before you pay</h2>
              <dl className='mt-4 grid gap-x-8 gap-y-2.5 text-sm sm:grid-cols-2'>
                <div className='flex items-center justify-between gap-4'>
                  <dt className='text-secondary'>Product</dt>
                  <dd className='font-semibold text-white'>{product.title} · v{product.version}</dd>
                </div>
                <div className='flex items-center justify-between gap-4'>
                  <dt className='text-secondary'>Selected option</dt>
                  <dd className='font-semibold text-white'>
                    {selectedOptionId ? `${optionById(selectedOptionId)?.label || selectedOptionId} — ${formatPrice(optionById(selectedOptionId)?.pricePaise ?? 0)}` : "Choose an option below"}
                  </dd>
                </div>
                <div className='flex items-center justify-between gap-4'>
                  <dt className='text-secondary'>Amount payable</dt>
                  <dd className='font-semibold text-white'>{selectedOptionId ? formatPrice(optionById(selectedOptionId)?.pricePaise ?? 0) : "—"}</dd>
                </div>
                <div className='flex items-center justify-between gap-4'>
                  <dt className='text-secondary'>Taxes</dt>
                  <dd className='font-semibold text-white'>No additional taxes added at checkout</dd>
                </div>
              </dl>
              <p className='mt-3 text-xs leading-5 text-secondary'>
                Instant digital delivery after server-side payment verification — no shipping. Payments are processed securely by Cashfree.
                {selectedOptionId === "share_gift" && ` Share Gift links remain valid for ${LEGAL_CONFIG.shareLinkValidityDays} days.`}
                {selectedOptionId === "download_video" && " Video file format (MP4 or WebM) depends on your browser's encoder support."}
                {selectedOptionId === "download_source" && " You will receive the versioned source ZIP under the Digital Product License."}
              </p>
              <div className='mt-4 grid gap-3 sm:grid-cols-2'>
                <div>
                  <label htmlFor='buyer-email' className='mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary'>Email for receipt &amp; recovery</label>
                  <input
                    id='buyer-email'
                    type='email'
                    autoComplete='email'
                    value={buyerEmail}
                    onChange={(event) => { setBuyerEmail(event.target.value); if (contactError) setContactError(""); }}
                    placeholder='you@example.com'
                    className='w-full rounded-xl border border-white/10 bg-[#0d0a26] px-4 py-3 text-sm text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none'
                  />
                </div>
                <div>
                  <label htmlFor='buyer-phone' className='mb-1 block text-xs font-semibold uppercase tracking-wider text-secondary'>Mobile (required for payment)</label>
                  <input
                    id='buyer-phone'
                    type='tel'
                    inputMode='numeric'
                    autoComplete='tel'
                    value={buyerPhone}
                    onChange={(event) => { setBuyerPhone(event.target.value.replace(/\D/g, "").slice(0, 10)); if (contactError) setContactError(""); }}
                    placeholder='10-digit mobile number'
                    className='w-full rounded-xl border border-white/10 bg-[#0d0a26] px-4 py-3 text-sm text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none'
                  />
                </div>
              </div>
              <label htmlFor='legal-consent' className='mt-4 flex cursor-pointer items-start gap-3 text-sm leading-6 text-white'>
                <input
                  id='legal-consent'
                  type='checkbox'
                  checked={consentChecked}
                  onChange={(event) => {
                    setConsentChecked(event.target.checked);
                    if (event.target.checked) setConsentError(false);
                  }}
                  className='mt-1 h-4 w-4 shrink-0 accent-[#915EFF]'
                />
                <span>
                  I have reviewed and agree to the{" "}
                  <Link to='/legal/terms' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Terms &amp; Conditions</Link>,{" "}
                  <Link to='/legal/privacy' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Privacy Policy</Link>,{" "}
                  <Link to='/legal/refunds' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Refund Policy</Link>{" "}
                  and{" "}
                  <Link to='/legal/delivery' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Delivery Policy</Link>.
                </span>
              </label>
              {consentError && (
                <p role='alert' className='mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100'>
                  Please tick the consent box above to confirm you have reviewed the policies before payment.
                </p>
              )}
              {contactError && (
                <p role='alert' className='mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100'>
                  {contactError}
                </p>
              )}
            </Card>}
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
              <ActionButton icon={FaShare} label='Share Gift' price={optionById("share_gift")?.pricePaise} onClick={() => startPurchase("share_gift")} disabled={purchaseDisabled || busy} busy={busyOption === "share_gift"} />
              <ActionButton icon={FaVideo} label='Download Video' price={optionById("download_video")?.pricePaise} onClick={() => startPurchase("download_video")} disabled={purchaseDisabled || busy} busy={busyOption === "download_video"} />
              <ActionButton icon={FaCode} label='Download Code' price={optionById("download_source")?.pricePaise} onClick={() => startPurchase("download_source")} disabled={purchaseDisabled || busy} busy={busyOption === "download_source"} />
              <ActionButton icon={FaRotateRight} label='Replay' onClick={replay} disabled={busy} />
              <ActionButton icon={FaWandMagicSparkles} label='Customize' onClick={() => setShowCustomize(true)} disabled={busy} />
              <ActionButton icon={FaKey} label='Recover Purchase' onClick={() => setShowRecover(true)} disabled={busy} />
            </div>

            {notice && (
              <div role='status' className={`mt-5 rounded-2xl border px-5 py-4 text-sm leading-6 ${notice.kind === "error" ? "border-red-400/40 bg-red-500/10 text-red-100" : notice.kind === "success" ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100" : "border-white/10 bg-white/5 text-secondary"}`}>
                {notice.text}
              </div>
            )}

            {shareResult && (
              <Card className="mt-5" aria-label='Your gift link'>
                <p className='flex items-center gap-2 text-sm font-bold text-white'><FaCheck className='text-emerald-300' size={14} /> Your gift is ready — order {shareResult.orderId}</p>
                <div className='mt-4 flex flex-col gap-3 sm:flex-row'>
                  <input type='text' readOnly value={shareResult.link} aria-label='Gift link' className='min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-[#dcd4ff] focus:outline-none' onFocus={(e) => e.target.select()} />
                  <PrimaryButton onClick={copyShareLink} icon={FaLink} fullWidth={false} className="min-w-[140px]">
                    <FaLink size={14} /> {copied ? "Copied" : "Copy Link"}
                  </PrimaryButton>
                </div>
                <div className='mt-4 flex flex-wrap gap-3'>
                  <a href={`https://wa.me/?text=${encodeURIComponent(`A gift for you: ${shareResult.link}`)}`} target='_blank' rel='noreferrer' className='inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(145,94,255,0.45)] transition hover:brightness-110'>
                    <FaWhatsapp size={15} /> WhatsApp
                  </a>
                  {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                    <SecondaryButton onClick={nativeShare} icon={FaShare} fullWidth={false}>
                      Share
                    </SecondaryButton>
                  )}
                  {shareResult.recoveryProof && (
                    <GhostButton onClick={() => downloadReceipt(shareResult.orderId, shareResult.recoveryProof)} icon={FaReceipt} fullWidth={false}>
                      Download Receipt
                    </GhostButton>
                  )}
                </div>
                <p className='mt-3 text-xs leading-5 text-secondary'>Save your receipt — it contains the recovery code for restoring this gift on another device.</p>
              </Card>
            )}
          </section>

          <div className='mx-auto mt-12 grid max-w-6xl gap-10 lg:grid-cols-[1.5fr_1fr]'>
            <div>
              <section aria-label='About this creation'>
                <p className={styles.sectionSubText}>About</p>
                <h2 className='mt-1 text-2xl font-bold text-white sm:text-3xl'>Description.</h2>
                <p className='mt-4 text-[16px] leading-8 text-secondary'>{product.descriptionFull}</p>
              </section>

              <section aria-label='Technologies' className='mt-10'>
                <h3 className='text-xl font-bold text-white'>Built with</h3>
                <ul className='mt-4 flex flex-wrap gap-2'>
                  {product.technologies.map((tech) => (
                    <li key={tech} className='neo-inset rounded-full px-3.5 py-1.5 text-sm font-medium text-[#dcd4ff]'>
                      {tech}
                    </li>
                  ))}
                </ul>
              </section>

              <SourceInstructions product={product} />

              <section aria-label='License' className='neo-surface mt-10 rounded-3xl p-6'>
                <h3 className='text-xl font-bold text-white'>License</h3>
                <p className='mt-3 text-sm leading-7 text-secondary'>{product.license}</p>
              </section>
            </div>

            <aside aria-label='Product summary'>
              <dl className='neo-surface space-y-3 rounded-3xl p-6 text-sm'>
                <div className='flex items-center justify-between'>
                  <dt className='text-secondary'>Version</dt>
                  <dd className='font-semibold text-white'>v{product.version}</dd>
                </div>
                <div className='flex items-center justify-between'>
                  <dt className='text-secondary'>Published</dt>
                  <dd className='font-semibold text-white'>{formatDate(product.createdAt)}</dd>
                </div>
                <div className='flex items-center justify-between'>
                  <dt className='text-secondary'>Updated</dt>
                  <dd className='font-semibold text-white'>{formatDate(product.updatedAt)}</dd>
                </div>
                <div className='flex items-center justify-between'>
                  <dt className='text-secondary'>Starting at</dt>
                  <dd className='font-semibold text-white'>{startingPricePaise == null ? "Unavailable" : formatPrice(startingPricePaise)}</dd>
                </div>
              </dl>
              <Link to='/lab' className='mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
                <FaArrowLeft size={13} /> Back to Creative Lab
              </Link>
            </aside>
          </div>
        </main>
        <Footer />

        {showCustomize && (
          <CustomizeModal
            product={product}
            initialData={customization}
            requiresRecipient={pendingAction === "share_gift"}
            onClose={() => { setShowCustomize(false); setPendingAction(null); }}
            onSubmit={handleCustomizeSubmit}
          />
        )}
        {showRecover && (
          <RecoverModal
            onClose={() => setShowRecover(false)}
            onNotice={(value) => { setNotice(value); }}
            onShareResult={(value) => { setShareResult(value); setCopied(false); }}
          />
        )}
        {prePaymentReceipt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="prepayment-receipt-title">
            <div className="neo-surface w-full max-w-md rounded-3xl p-6 bg-black-100 border border-white/10 animate-fade-in" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-violet-200/80 mb-2">
                    <Badge color="violet">Order created</Badge>
                    <span className="font-mono text-xs text-white/80">{prePaymentReceipt.orderId}</span>
                  </div>
                  <h2 id="prepayment-receipt-title" className="text-xl font-bold text-white">Save your recovery receipt</h2>
                </div>
                <FaReceipt className="text-[#c4b5fd] shrink-0" size={24} />
              </div>
              <p className="mt-3 text-sm leading-6 text-secondary">
                This code restores your purchase on any device if this browser's session is lost. Save it before continuing to payment —
                it is never sent by email or placed in a URL.
              </p>
              <label htmlFor="pre-payment-recovery-code" className="mt-4 block text-xs font-semibold uppercase tracking-wider text-secondary">
                Recovery code
              </label>
              <div className="relative mt-1.5">
                <textarea
                  id="pre-payment-recovery-code"
                  readOnly
                  rows={3}
                  value={prePaymentReceipt.recoveryProof}
                  onFocus={(event) => event.currentTarget.select()}
                  className="w-full break-all rounded-xl border border-white/10 bg-[#0d0a26] px-3 py-2 pr-12 font-mono text-[11px] leading-5 text-white"
                />
                <GhostButton onClick={handleCopyReceiptCode} icon={FaLink} className="absolute right-2 top-2" fullWidth={false}>
                  {receiptCopied ? "Copied" : "Copy"}
                </GhostButton>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <GhostButton onClick={() => downloadReceipt(prePaymentReceipt.orderId, prePaymentReceipt.recoveryProof)} icon={FaDownload} fullWidth={false}>
                  Download receipt (.txt)
                </GhostButton>
              </div>
              {receiptError && <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{receiptError}</p>}
              <div className="mt-5 flex">
                <PrimaryButton onClick={handleContinueToPayment} disabled={receiptLaunching} loading={receiptLaunching} icon={FaShield} fullWidth={true} className="min-h-[52px]">
                  {receiptLaunching ? "Opening secure payment…" : "Continue to secure payment"}
                </PrimaryButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};

const CustomizeModal = ({ product, initialData, requiresRecipient, onClose, onSubmit }) => {
  const [formData, setFormData] = useState(initialData);
  const [error, setError] = useState("");
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  const colorPresets = product.colors?.presets || {
    crimson: { base: "#7a0e26", tip: "#f03a5e", label: "Crimson" },
    blush: { base: "#c2456b", tip: "#ffb3c8", label: "Blush" },
    violet: { base: "#4b1d8f", tip: "#a678ff", label: "Violet" },
    gold: { base: "#9a5b12", tip: "#ffc95e", label: "Golden" },
    ivory: { base: "#b3a182", tip: "#fff3da", label: "Ivory" },
  };

  const handleChange = (field, value) => setFormData((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = (event) => {
    event.preventDefault();
    if (requiresRecipient && !formData.recipientName.trim()) {
      setError("Please add the recipient's name so the gift can be personalized.");
      return;
    }
    if (formData.message.length > 220) {
      setError("Message must be 220 characters or fewer.");
      return;
    }
    onSubmit({ ...formData, format: formData.format || "landscape" });
  };

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none focus:ring-2 focus:ring-[#915EFF]/30";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="customize-title">
      <div className="neo-surface w-full max-w-md rounded-3xl p-6 bg-black-100 border border-white/10 my-auto animate-fade-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-violet-200/80 mb-2">
              <Badge color="violet">Customize</Badge>
            </div>
            <h2 id="customize-title" className="text-xl font-bold text-white">Customize Your Gift</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]" aria-label="Close customize">
            <FaXmark size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="recipientName" className="block text-sm font-medium text-secondary mb-1">Recipient Name</label>
            <input id="recipientName" type="text" required={Boolean(requiresRecipient)} value={formData.recipientName} onChange={(e) => handleChange("recipientName", e.target.value)} maxLength={40} className={inputClass} placeholder="My Love" />
          </div>
          <div>
            <label htmlFor="senderName" className="block text-sm font-medium text-secondary mb-1">Sender Name</label>
            <input id="senderName" type="text" value={formData.senderName} onChange={(e) => handleChange("senderName", e.target.value)} maxLength={40} className={inputClass} placeholder="Aarav" />
          </div>
          <div>
            <label htmlFor="message" className="block text-sm font-medium text-secondary mb-1">Personalized Message</label>
            <textarea id="message" value={formData.message} onChange={(e) => handleChange("message", e.target.value)} maxLength={220} rows={3} className={`${inputClass} resize-none`} placeholder="A rose that blooms forever, just like us." />
            <p className="mt-1 text-xs text-right text-secondary">{formData.message.length}/220</p>
          </div>
          <div>
            <span className="block text-sm font-medium text-secondary mb-2">Rose Colour</span>
            <div className="grid grid-cols-5 gap-2">
              {Object.entries(colorPresets).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleChange("colorPreset", key)}
                  className={`relative aspect-square overflow-hidden rounded-xl transition ${formData.colorPreset === key ? "ring-2 ring-[#915EFF] shadow-[0_0_20px_rgba(145,94,255,0.5)]" : "ring-1 ring-white/10 hover:ring-white/25"}`}
                  aria-pressed={formData.colorPreset === key}
                >
                  <span className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${preset.base}, ${preset.tip})` }} />
                  <span className="relative z-10 flex h-full items-end justify-center pb-2 text-xs font-bold text-white drop-shadow-lg">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-sm font-medium text-secondary mb-2">Format</span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Preview format">
              {["landscape", "portrait"].map((format) => (
                <OptionCard
                  key={format}
                  selected={(formData.format || "landscape") === format}
                  onClick={() => handleChange("format", format)}
                  disabled={false}
                  className="rounded-xl px-4 py-3 text-sm font-bold capitalize transition min-h-[48px]"
                >
                  {format}
                </OptionCard>
              ))}
            </div>
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">{error}</p>}
          <div className="pt-1 flex gap-3">
            <GhostButton onClick={onClose} fullWidth={true}>Cancel</GhostButton>
            <PrimaryButton onClick={handleSubmit} icon={FaCheck} fullWidth={true}>Apply &amp; Preview</PrimaryButton>
          </div>
        </form>
        <p className="mt-5 text-center text-xs text-secondary">Changes apply instantly to the cinematic preview above.</p>
      </div>
    </div>
  );
};

const RecoverModal = ({ onClose, onNotice, onShareResult }) => {
  const navigate = useNavigate();
  const [orderId, setOrderId] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const trimmedOrderId = orderId.trim();
    const trimmedCode = recoveryCode.trim();
    if (!trimmedOrderId || !trimmedCode) {
      setError("Enter both your order ID and recovery code.");
      return;
    }
    setBusy(true);
    try {
      const recovered = await postJson("/api/lab/recover", { orderId: trimmedOrderId, recoveryProof: trimmedCode });
      if (!recovered.response.ok || !recovered.data?.purchaseProof) {
        throw new Error(errorMessage(recovered.data, "Recovery failed. Check your order ID and code."));
      }
      const data = recovered.data;
      savePurchaseProof(data.orderId, data.purchaseProof);

      const verification = await postJson("/api/lab/verify", {
        orderId: data.orderId,
        accessToken: loadLocalOrderAccess(data.orderId),
        purchaseProof: data.purchaseProof,
      });
      const verified = verification.data;
      if (!verification.response.ok || verified?.status !== "verified") {
        throw new Error(errorMessage(verified, "Purchase could not be verified after recovery."));
      }
      const restoredOption = verified.purchaseOption || data.purchaseOption;
      if (restoredOption === "share_gift") {
        if (!data.shareProof) throw new Error("Your gift link could not be restored. Please contact support with your order ID.");
        onShareResult({
          orderId: data.orderId,
          link: `${window.location.origin}${giftSharePath(data.shareProof, data.productId)}`,
          recoveryProof: trimmedCode,
        });
        onNotice({ kind: "success", text: "Purchase recovered. Your personalized gift link has been restored below." });
      } else if (restoredOption === "download_video") {
        onNotice({ kind: "success", text: "Purchase recovered. Opening your video export…" });
        navigate(`/lab/export-video/${data.orderId}`);
        return;
      } else if (restoredOption === "download_source") {
        await requestDownload({ kind: "paid", orderId: data.orderId, accessToken: loadLocalOrderAccess(data.orderId), purchaseProof: data.purchaseProof });
        onNotice({ kind: "success", text: "Purchase recovered. Your source ZIP download has started — no new charge." });
      } else {
        onNotice({ kind: "info", text: "Purchase recovered for this order." });
      }
      onClose();
    } catch (err) {
      setError(err?.message || "Recovery failed. Check your order ID and code.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none focus:ring-2 focus:ring-[#915EFF]/30";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="recover-title">
      <div className="neo-surface w-full max-w-md rounded-3xl p-6 bg-black-100 border border-white/10 animate-fade-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-violet-200/80 mb-2">
              <Badge color="violet">Recovery</Badge>
            </div>
            <h2 id="recover-title" className="text-xl font-bold text-white">Recover Purchase</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF]" aria-label="Close recovery">
            <FaXmark size={18} />
          </button>
        </div>
        <p className="mt-3 text-sm leading-6 text-secondary">Enter the order ID and recovery code from your receipt. Recovery restores only the option you originally purchased.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="recover-order-id" className="block text-sm font-medium text-secondary mb-1">Order ID</label>
            <input id="recover-order-id" type="text" value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="CL-20261212-XXXXXX" autoComplete="off" className={inputClass} />
          </div>
          <div>
            <label htmlFor="recover-code" className="block text-sm font-medium text-secondary mb-1">Recovery Code</label>
            <input id="recover-code" type="text" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="Paste the code from your receipt" autoComplete="off" className={inputClass} />
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">{error}</p>}
          <div className="pt-1 flex gap-3">
            <GhostButton onClick={onClose} fullWidth={true}>Cancel</GhostButton>
            <PrimaryButton type="submit" disabled={busy} loading={busy} icon={FaDownload} fullWidth={true}>
              {busy ? "Recovering…" : "Recover"}
            </PrimaryButton>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProductDetails;
