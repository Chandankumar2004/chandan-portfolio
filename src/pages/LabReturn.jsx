import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import {
  FaArrowUpRightFromSquare,
  FaCheck,
  FaChevronDown,
  FaClock,
  FaDownload,
  FaTriangleExclamation,
  FaFlask,
  FaHeart,
  FaKey,
  FaLink,
  FaRotateRight,
  FaShare,
  FaShieldHalved,
  FaSpinner,
  FaVideo,
  FaXmark,
  FaCircleInfo,
} from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { formatPrice } from "../lab/lib/catalogue";
import {
  loadLocalOrderAccess,
  loadPurchaseProof,
  loadRecoveryProof,
  loadShareProof,
  savePurchaseProof,
  saveRecoveryProof,
  saveShareProof,
} from "../lab/lib/localTestProducts";
import { POST_PAYMENT, RETURN_FLOW, isTerminalStatus, resolvePostPaymentAction, returnFlowAction } from "../lab/lib/returnFlow";
import { applyNoIndex } from "../lab/lib/seo";
import { requestDownload } from "../lab/lib/download";
import { copyText, downloadReceipt } from "../lab/lib/receipt";
import {
  friendlyOptionLabel,
  giftPreviewModel,
  colorPresetStyle,
  orderDetailRows,
  statusCopy,
} from "../lab/lib/returnPresentation";
import { styles } from "../styles";
import { useNotifications } from "../components/lab/notifications/NotificationContext.jsx";
import { mapErrorToNotification } from "../components/lab/notifications/notificationMapper.js";

const IconRenderer = ({ icon: Component, ...props }) => Component ? <Component {...props} /> : null;

const MAX_POLL_ATTEMPTS = 12;
const POLL_INTERVAL_MS = 3000;

const postVerify = async (orderId, accessToken, purchaseProof, notifyError, notifySuccess, notifyLoading, removeNotification) => {
  const loadingId = notifyLoading("Verifying payment", "Confirming your purchase on the server…");
  let response;
  let data;
  try {
    response = await fetch("/api/lab/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, accessToken, purchaseProof: purchaseProof || undefined }),
    });
    data = await response.json().catch(() => null);
  } finally {
    removeNotification(loadingId);
  }
  if (!response.ok) {
    const mapped = mapErrorToNotification({ code: data?.error?.code || "", message: data?.error?.message || "Verification failed." });
    notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
    const error = new Error(data?.error?.message || "Verification service is unavailable.");
    error.code = data?.error?.code || "";
    throw error;
  }
  notifySuccess("Payment verified", "Your payment has been confirmed. Your purchase is unlocked.", { duration: 4000 });
  return data;
};

const postRecover = async (orderId, recoveryProof, notifyError, notifySuccess, notifyLoading, removeNotification) => {
  const loadingId = notifyLoading("Recovering purchase", "Restoring your purchase access…");
  let response;
  let data;
  try {
    response = await fetch("/api/lab/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, recoveryProof }),
    });
    data = await response.json().catch(() => null);
  } finally {
    removeNotification(loadingId);
  }
  if (!response.ok) {
    const mapped = mapErrorToNotification({ code: data?.error?.code || "", message: data?.error?.message || "Recovery failed." });
    notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
    const error = new Error(data?.error?.message || "Recovery service is unavailable.");
    error.code = data?.error?.code || "";
    throw error;
  }
  notifySuccess("Purchase recovered", "Your purchase access has been restored.", { duration: 4000 });
  return data;
};

const AnimatedCheck = ({ className = "", color = "emerald" }) => {
  const colors = {
    emerald: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30",
    violet: "bg-violet-400/15 text-violet-300 ring-violet-300/30",
    amber: "bg-amber-400/15 text-amber-300 ring-amber-300/30",
  };
  return (
    <motion.div
      aria-hidden="true"
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${colors[color]} ring-1 ring-inset ${className}`}
      initial={{ scale: 0.6, rotate: -12, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.05 }}
    >
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.12 }}
      >
        <FaCheck size={22} strokeWidth={2.6} />
      </motion.span>
    </motion.div>
  );
};

const PrimaryButton = ({ children, onClick, disabled, icon, className = "", loading = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-6 py-3.5 text-base font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.35)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0a26] min-h-[48px] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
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

const SecondaryButton = ({ children, onClick, disabled, icon, className = "", fullWidth = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-bold text-[#e6e0ff] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] min-h-[48px] disabled:cursor-not-allowed disabled:opacity-50 ${fullWidth ? "w-full" : ""} ${className}`}
  >
    <IconRenderer icon={icon} size={16} aria-hidden="true" />
    {children}
  </button>
);

const GhostButton = ({ children, onClick, disabled, icon, className = "" }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-bold text-secondary transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#915EFF] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
  >
    <IconRenderer icon={icon} size={14} aria-hidden="true" />
    {children}
  </button>
);

const Card = ({ children, className = "", padding = "p-7" }) => (
  <div className={`neo-surface rounded-3xl border border-white/10 ${padding} ${className}`}>{children}</div>
);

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

const OrderDetailsCard = ({ order, downloadExpiresAt, storedRecoveryProof, receiptNote, onDownloadReceipt }) => {
  const rows = orderDetailRows(order, { downloadExpiresAt });
  return (
    <details className='neo-surface group rounded-3xl p-6'>
      <summary className='flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-white'>
        <span>Order Details</span>
        <span className='flex items-center gap-2 text-xs font-normal text-secondary'>
          <FaShieldHalved size={12} /> Server-verified
          <FaChevronDown className='transition-transform group-open:rotate-180' size={12} />
        </span>
      </summary>
      <dl className='mt-4 grid gap-3 sm:grid-cols-2'>
        {rows.map((row) => (
          <div key={row.label} className='rounded-xl bg-white/5 px-3 py-2'>
            <dt className='text-xs uppercase tracking-wider text-secondary'>{row.label}</dt>
            <dd className='mt-1 break-words font-mono text-xs font-semibold text-white sm:text-sm'>{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className='mt-4 flex flex-wrap items-center gap-3'>
        {storedRecoveryProof && (
          <GhostButton onClick={onDownloadReceipt} icon={FaDownload}>
            Download Recovery Receipt
          </GhostButton>
        )}
        {receiptNote && <span role='status' className='text-xs text-secondary'>{receiptNote}</span>}
      </div>
    </details>
  );
};

const GiftSuccess = ({
  order,
  giftDetails,
  giftLoading,
  giftError,
  shareProof,
  copied,
  copyFeedback,
  receiptNote,
  onCopy,
  onShare,
  onOpen,
  onDownloadReceipt,
  storedRecoveryProof,
}) => {
  const preview = giftPreviewModel(giftDetails);
  const giftUrl = shareProof ? `${window.location.origin}/lab/gift/${shareProof}` : "";
  return (
    <div className='space-y-5'>
      <Card className="relative overflow-hidden border-emerald-300/20 bg-gradient-to-br from-emerald-500/10 via-[#0d0a26] to-violet-500/10">
        <div className='absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-500/10 blur-2xl' aria-hidden='true' />
        <div className='relative flex flex-col gap-5 sm:flex-row sm:items-start'>
          <AnimatedCheck color="emerald" />
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-200/80'>
              <Badge color="emerald">Payment verified</Badge>
              <span>{friendlyOptionLabel(order.purchaseOption)} · {formatPrice(order.amountPaise)} {order.currency}</span>
            </div>
            <h2 className='mt-2 text-2xl font-extrabold text-white sm:text-3xl'>Your gift is ready!</h2>
            <p className='mt-1 text-sm leading-6 text-secondary'>
              Cashfree confirmed this payment. Your personalized Eternal Rose is unlocked and ready to open.
            </p>
          </div>
        </div>

        <div className='mt-6 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]'>
          <div className='relative overflow-hidden rounded-2xl border border-white/10 p-5' style={colorPresetStyle(preview.colorPreset)}>
            <div className='absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl' aria-hidden='true' />
            <div className='relative'>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <Badge color="white"><FaHeart size={12} className="text-emerald-300" /> For {preview.recipient}</Badge>
                <Badge color="white">{preview.format}</Badge>
              </div>
              <p className='mt-6 text-2xl font-extrabold text-white sm:text-3xl'>{preview.sender}</p>
              <p className='mt-1 text-sm text-white/80'>sent you a personalized Eternal Rose</p>
              <blockquote className='mt-4 border-l-2 border-white/40 pl-4 text-base italic text-white/90'>"{preview.message}"</blockquote>
              <div className='mt-5 flex flex-wrap gap-2 text-xs font-semibold text-white/90'>
                <Badge color="white">{preview.colorLabel}</Badge>
                <Badge color="white">{preview.animation}</Badge>
                <Badge color="white">{preview.music}</Badge>
              </div>
            </div>
          </div>

          <div className='flex flex-col gap-3'>
            <PrimaryButton onClick={onOpen} icon={FaHeart} className="w-full lg:w-auto">
              Open My Gift
            </PrimaryButton>
            <SecondaryButton onClick={onCopy} icon={FaLink} className="w-full lg:w-auto">
              {copied ? "Copied!" : "Copy Gift Link"}
            </SecondaryButton>
            <SecondaryButton onClick={onShare} icon={FaShare} className="w-full lg:w-auto">
              Share Gift
            </SecondaryButton>
            <GhostButton onClick={onDownloadReceipt} disabled={!storedRecoveryProof} icon={FaDownload} className="w-full lg:w-auto">
              Download Recovery Receipt
            </GhostButton>
            {giftLoading && <p className='text-xs text-secondary'>Loading gift details…</p>}
            {giftError && <p role='alert' className='text-xs text-amber-200'>{giftError}</p>}
            {copyFeedback && <p role='status' className='text-xs text-emerald-200'>{copyFeedback}</p>}
            {receiptNote && <p role='status' className='text-xs text-secondary'>{receiptNote}</p>}
          </div>
        </div>

        <details className='mt-5 rounded-xl border border-white/10 bg-black/20 p-4'>
          <summary className='cursor-pointer text-sm font-bold text-white'>Gift link details</summary>
          <p className='mt-2 text-xs leading-5 text-secondary'>The raw link is hidden by default. Expand it to copy or open it directly.</p>
          <div className='mt-2 break-all rounded-lg bg-[#0d0a26] p-3 font-mono text-xs text-white'>{giftUrl}</div>
          <div className='mt-2 flex flex-wrap gap-2'>
            <GhostButton onClick={onCopy} icon={FaLink} size="sm">
              {copied ? "Copied!" : "Copy Gift Link"}
            </GhostButton>
            <GhostButton onClick={onOpen} icon={FaArrowUpRightFromSquare} size="sm">
              Open My Gift
            </GhostButton>
          </div>
        </details>
      </Card>
      <OrderDetailsCard order={order} storedRecoveryProof={storedRecoveryProof} receiptNote={receiptNote} onDownloadReceipt={onDownloadReceipt} />
    </div>
  );
};

const VideoSuccess = ({ order, onContinue, onDownloadReceipt, receiptNote, storedRecoveryProof }) => (
  <div className='space-y-4'>
    <Card padding="p-6 sm:p-7" className="relative overflow-hidden border-violet-300/20 bg-gradient-to-br from-violet-500/10 via-[#0d0a26] to-fuchsia-500/10">
      <div className='absolute -right-8 -top-8 h-32 w-32 rounded-full bg-violet-500/10 blur-2xl' aria-hidden='true' />
      <div className='relative flex flex-col gap-4 sm:flex-row sm:items-start'>
        <AnimatedCheck color="violet" />
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-200/80'>
            <Badge color="violet">Payment verified</Badge>
            <span>{friendlyOptionLabel(order.purchaseOption)} · {formatPrice(order.amountPaise)} {order.currency}</span>
          </div>
          <h2 className='mt-2 text-2xl font-extrabold text-white sm:text-3xl'>Your video awaits.</h2>
          <p className='mt-1 text-sm leading-6 text-secondary'>
            Create your personalized cinematic video in Full HD — rendered locally in your browser.
          </p>
        </div>
      </div>

      <div className='mt-5 grid items-start gap-4 lg:grid-cols-[1.05fr_0.95fr]'>
        <div className='relative overflow-hidden rounded-2xl border border-white/10 p-5 bg-gradient-to-br from-[#050816] to-[#0a0f2a]'>
          <div className='absolute -right-6 -top-6 h-24 w-24 rounded-full bg-violet-500/10 blur-2xl' aria-hidden='true' />
          <div className='relative'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <Badge color="white"><FaVideo size={10} className="text-violet-300" /> Video Export</Badge>
              <Badge color="white">Full HD</Badge>
            </div>
            <div className='mt-4 grid gap-3 sm:grid-cols-2'>
              <div className='rounded-xl bg-white/5 p-3'>
                <p className='text-xs uppercase tracking-wider text-secondary'>Resolution</p>
                <p className='mt-1 font-bold text-white'>1920×1080</p>
              </div>
              <div className='rounded-xl bg-white/5 p-3'>
                <p className='text-xs uppercase tracking-wider text-secondary'>Duration</p>
                <p className='mt-1 font-bold text-white'>28 seconds</p>
              </div>
              <div className='rounded-xl bg-white/5 p-3'>
                <p className='text-xs uppercase tracking-wider text-secondary'>Framerate</p>
                <p className='mt-1 font-bold text-white'>30 FPS</p>
              </div>
              <div className='rounded-xl bg-white/5 p-3'>
                <p className='text-xs uppercase tracking-wider text-secondary'>Format</p>
                <p className='mt-1 font-bold text-white'>MP4 / WebM</p>
              </div>
            </div>
            <div className='mt-3 flex flex-wrap gap-2 text-xs font-semibold text-white/90'>
              <Badge color="white">Cinematic lighting</Badge>
              <Badge color="white">H.264 preferred</Badge>
              <Badge color="white">No watermark</Badge>
            </div>
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <PrimaryButton onClick={onContinue} icon={FaVideo} className="w-full lg:w-auto min-h-[48px]">
            Create My Video
          </PrimaryButton>
          <SecondaryButton onClick={onDownloadReceipt} disabled={!storedRecoveryProof} icon={FaDownload} className="w-full lg:w-auto min-h-[48px]">
            Download Recovery Receipt
          </SecondaryButton>
          {receiptNote && <p role='status' className='text-xs text-secondary'>{receiptNote}</p>}
        </div>
      </div>

      <details className='mt-4 rounded-xl border border-white/10 bg-black/20 p-3'>
        <summary className='cursor-pointer text-sm font-bold text-white flex items-center gap-2'>
          <FaCircleInfo size={12} className="text-violet-300" />
          What you get with this export
        </summary>
        <ul className='mt-2 space-y-1.5 text-sm text-secondary'>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Dedicated offscreen renderer at 1920×1080 (Full HD)</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> sRGB color space, ACES filmic tone mapping — no faded colors</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Cinematic lighting: key, fill, rim, spot, and point lights</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Personalized name, message &amp; rose colour included</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Browser MediaRecorder API — no external services, no uploads</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Watermark automatically removed for purchased exports</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Genuine H.264 MP4 where supported, honest WebM VP9 fallback</li>
          <li className='flex items-start gap-2'><FaCheck size={12} className='shrink-0 text-emerald-300' /> Resolution selector: Landscape, Portrait, Square</li>
        </ul>
      </details>
    </Card>
    <OrderDetailsCard order={order} storedRecoveryProof={storedRecoveryProof} receiptNote={receiptNote} onDownloadReceipt={onDownloadReceipt} />
  </div>
);

const SourceSuccess = ({ order, downloadState, downloadError, onDownload, onDownloadReceipt, receiptNote, storedRecoveryProof }) => {
  const isPreparing = downloadState === "preparing";
  const isInitiated = downloadState === "initiated";
  const isError = downloadState === "error";
  return (
    <div className='space-y-5'>
      <Card padding="p-6 sm:p-7" className="relative overflow-hidden border-amber-300/20 bg-gradient-to-br from-amber-500/10 via-[#0d0a26] to-orange-500/10">
        <div className='absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-500/10 blur-2xl' aria-hidden='true' />
        <div className='relative flex flex-col gap-5 sm:flex-row sm:items-start'>
          <AnimatedCheck color="amber" />
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-200/80'>
              <Badge color="amber">Payment verified</Badge>
              <span>{friendlyOptionLabel(order.purchaseOption)} · {formatPrice(order.amountPaise)} {order.currency}</span>
            </div>
            <h2 className='mt-2 text-2xl font-extrabold text-white sm:text-3xl'>{isError ? "Your download needs another try." : "Your source code is ready!"}</h2>
            <p className='mt-1 text-sm leading-6 text-secondary'>
              {isError ? "Your payment is verified, but the secure ZIP could not be retrieved yet. Retry below; you will not be charged again." : "Cashfree confirmed this payment. Your editable Eternal Rose source ZIP is ready for a secure download."}
            </p>
          </div>
        </div>
        <div className='mt-5 rounded-2xl border border-white/10 bg-black/20 p-5 sm:p-6'>
          <h3 className='text-lg font-bold text-white'>Secure ZIP download</h3>
          <p className='mt-2 text-sm leading-6 text-secondary'>
            {isPreparing && "Preparing your secure ZIP…"}
            {isInitiated && "Download started — check your browser downloads to confirm the file was saved."}
            {isError && "The download did not complete. You can retry — a fresh secure token is issued each time."}
            {!isPreparing && !isInitiated && !isError && "Starting the download issues a short-lived token. Keep this page open if the browser needs to fetch the file."}
          </p>
          {downloadError && (
            <p role='alert' className='mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200'>
              {downloadError}
            </p>
          )}
          <PrimaryButton onClick={onDownload} disabled={isPreparing} icon={isPreparing ? FaSpinner : FaDownload} loading={isPreparing} className="mt-4">
            {isInitiated ? "Download again (new token)" : isError ? "Retry download" : "Download secure ZIP"}
          </PrimaryButton>
          {receiptNote && <p role='status' className='mt-3 text-xs text-secondary'>{receiptNote}</p>}
        </div>
      </Card>
      <OrderDetailsCard order={order} storedRecoveryProof={storedRecoveryProof} receiptNote={receiptNote} onDownloadReceipt={onDownloadReceipt} />
    </div>
  );
};

const STATUS_META = {
  pending: { icon: FaClock, className: 'bg-amber-500/15 text-amber-300' },
  failed: { icon: FaXmark, className: 'bg-red-500/15 text-red-300' },
  cancelled: { icon: FaXmark, className: 'bg-white/10 text-secondary' },
  expired: { icon: FaClock, className: 'bg-white/10 text-secondary' },
  refunded: { icon: FaRotateRight, className: 'bg-white/10 text-secondary' },
  unverified: { icon: FaShieldHalved, className: 'bg-amber-500/15 text-amber-300' },
  "service-error": { icon: FaTriangleExclamation, className: 'bg-amber-500/15 text-amber-300' },
};

const StatusPanel = ({ order, status, polling, onRefresh, checkoutProductId, onDownloadReceipt, storedRecoveryProof, receiptNote }) => {
  const meta = STATUS_META[status] || { icon: FaShieldHalved, className: 'bg-white/10 text-secondary' };
  const Icon = meta.icon;
  const copy = statusCopy(status);
  const terminal = ["failed", "cancelled", "expired", "refunded"].includes(status);
  return (
    <div className='space-y-5'>
      <Card role='status' aria-live='polite'>
        <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${meta.className}`}>
            <Icon size={20} />
          </span>
          <div className='min-w-0 flex-1'>
            <h2 className='text-xl font-bold text-white'>{copy.title}</h2>
            <p className='mt-2 text-sm leading-6 text-secondary'>{copy.body}</p>
            {order && (
              <p className='mt-3 text-xs text-secondary'>
                {friendlyOptionLabel(order.purchaseOption)} · {formatPrice(order.amountPaise)} {order.currency} · Order {order.orderId}
              </p>
            )}
          </div>
        </div>
        <div className='mt-5 flex flex-wrap gap-3'>
          {!terminal && (
            <GhostButton onClick={onRefresh} disabled={polling} icon={FaRotateRight}>
              {polling ? "Checking automatically…" : "Refresh verification"}
            </GhostButton>
          )}
          {terminal && checkoutProductId && (
            <Link to={`/lab/checkout?product=${encodeURIComponent(checkoutProductId)}`} className='inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-[#915EFF] to-fuchsia-500 shadow-[0_10px_35px_rgba(145,94,255,0.35)] transition hover:brightness-110'>
              Try checkout again
            </Link>
          )}
          {storedRecoveryProof && (
            <GhostButton onClick={onDownloadReceipt} icon={FaDownload}>
              Download Recovery Receipt
            </GhostButton>
          )}
          {receiptNote && <span role='status' className='text-xs text-secondary'>{receiptNote}</span>}
        </div>
      </Card>
      {order && <OrderDetailsCard order={order} storedRecoveryProof={storedRecoveryProof} receiptNote={receiptNote} onDownloadReceipt={onDownloadReceipt} />}
    </div>
  );
};

const IncompletePanel = ({
  order,
  storedRecoveryProof,
  receiptNote,
  recoveryCode,
  setRecoveryCode,
  recoveryError,
  recovering,
  onRecoverSubmit,
  onDownloadReceipt,
  onCopyCode,
}) => {
  const copy = statusCopy("incomplete");
  return (
    <div className='space-y-5'>
      <Card className="border-amber-300/20" role='alert'>
        <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
          <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300'>
            <FaTriangleExclamation size={20} />
          </span>
          <div className='min-w-0 flex-1'>
            <h2 className='text-xl font-bold text-white'>{copy.title}</h2>
            <p className='mt-2 text-sm leading-6 text-secondary'>{copy.body}</p>
            {order && (
              <p className='mt-3 text-xs text-secondary'>
                {friendlyOptionLabel(order.purchaseOption)} · {formatPrice(order.amountPaise)} {order.currency} · Order {order.orderId}
              </p>
            )}
          </div>
        </div>

        {storedRecoveryProof && (
          <div className='mt-5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-4 text-sm leading-6 text-[#d8ccff]'>
            <p className='font-bold text-white'>Recovery code saved on this device</p>
            <p className='mt-1'>Download or copy it, then use it below to restore access. The code is never sent in the page URL.</p>
            <textarea
              readOnly
              rows={2}
              value={storedRecoveryProof}
              onFocus={(event) => event.currentTarget.select()}
              className='mt-2 w-full break-all rounded-xl border border-white/10 bg-[#0d0a26] px-3 py-2 font-mono text-[11px] leading-5 text-white'
            />
            <div className='mt-3 flex flex-wrap gap-2'>
              <GhostButton onClick={onDownloadReceipt} icon={FaDownload} size="sm">
                Download receipt
              </GhostButton>
              <GhostButton onClick={onCopyCode} icon={FaLink} size="sm">
                Copy code
              </GhostButton>
            </div>
            {receiptNote && <p className='mt-2 text-xs text-secondary'>{receiptNote}</p>}
          </div>
        )}

        <form onSubmit={onRecoverSubmit} className='mt-5'>
          <label htmlFor='recovery-code-input' className='text-sm font-semibold text-white'>
            Recovery code
          </label>
          <textarea
            id='recovery-code-input'
            value={recoveryCode}
            onChange={(event) => setRecoveryCode(event.target.value)}
            rows={3}
            autoComplete='off'
            spellCheck={false}
            placeholder='Paste the recovery code from your saved receipt'
            className='mt-1.5 w-full break-all rounded-xl border border-white/10 bg-[#0d0a26] px-4 py-3 font-mono text-xs leading-5 text-white placeholder:font-sans placeholder:text-secondary focus:border-[#915EFF] focus:outline-none focus:ring-2 focus:ring-[#915EFF]/30'
          />
          {recoveryError && (
            <p role='alert' className='mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200'>
              {recoveryError}
            </p>
          )}
          <PrimaryButton type="submit" disabled={recovering || (!recoveryCode.trim() && !storedRecoveryProof)} loading={recovering} icon={FaKey} className="mt-4">
            {recovering ? "Recovering…" : "Recover purchase access"}
          </PrimaryButton>
        </form>
      </Card>
      {order && <OrderDetailsCard order={order} storedRecoveryProof={storedRecoveryProof} receiptNote={receiptNote} onDownloadReceipt={onDownloadReceipt} />}
    </div>
  );
};

const LabReturn = () => {
  const { error: notifyError, success: notifySuccess, loading: notifyLoading, remove: removeNotification } = useNotifications();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const orderId = searchParams.get("order_id") || "";
  const [order, setOrder] = useState(null);
  const [phase, setPhase] = useState(orderId ? "verifying" : "incomplete");
  const [polling, setPolling] = useState(false);
  const [downloadState, setDownloadState] = useState("idle");
  const [downloadError, setDownloadError] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [receiptNote, setReceiptNote] = useState("");
  const [recovering, setRecovering] = useState(false);
  const recoveryAttemptsRef = useRef(0);
  const recoverySucceededRef = useRef(false);
  const autoDownloadStartedRef = useRef(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const maxRecoveryAttempts = 6;
  const [storedRecoveryProof, setStoredRecoveryProof] = useState(() => orderId ? loadRecoveryProof(orderId) : "");

  const [shareProof, setShareProof] = useState(() => loadShareProof(orderId));
  const shareProofRef = useRef(shareProof);
  const [giftDetails, setGiftDetails] = useState(null);
  const [giftError, setGiftError] = useState("");
  const [giftLoading, setGiftLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const giftFetchedRef = useRef(false);

  const updateShareProof = useCallback((value) => {
    const next = value || "";
    shareProofRef.current = next;
    setShareProof(next);
  }, []);

  const verifyOnce = useCallback(async () => {
    const accessToken = loadLocalOrderAccess(orderId);
    const result = await postVerify(orderId, accessToken, loadPurchaseProof(orderId), notifyError, notifySuccess, notifyLoading, removeNotification);
    setOrder(result);
    setPhase(result.status);
    return result;
  }, [orderId, notifyError, notifySuccess, removeNotification]);

  const recoverOnce = useCallback(async () => {
    const stored = loadRecoveryProof(orderId);
    if (!stored) return null;
    try {
      const recovered = await postRecover(orderId, stored, notifyError, notifySuccess, notifyLoading, removeNotification);
      savePurchaseProof(orderId, recovered.purchaseProof);
      if (recovered.shareProof) {
        saveShareProof(orderId, recovered.shareProof);
        updateShareProof(recovered.shareProof);
      }
      recoverySucceededRef.current = true;
      return recovered;
    } catch {
      recoverySucceededRef.current = false;
      return null;
    }
  }, [orderId, notifyError, notifySuccess, removeNotification, updateShareProof]);

  const step = useCallback(async () => {
    try {
      return { kind: "result", result: await verifyOnce() };
    } catch (error) {
      if (error.code !== "FORBIDDEN") {
        setPhase("service-error");
        return { kind: "service-error" };
      }
      const action = returnFlowAction({
        verifyStatus: "forbidden",
        hasPurchaseProof: !!loadPurchaseProof(orderId),
        hasRecoveryProof: !!loadRecoveryProof(orderId),
        recoveryAttemptsUsed: recoveryAttemptsRef.current,
        maxRecoveryAttempts,
        lastRecoverySucceeded: recoverySucceededRef.current,
      });
      if (action === RETURN_FLOW.INCOMPLETE) {
        setPhase("incomplete");
        return { kind: "stop" };
      }
      if (action === RETURN_FLOW.SERVICE_ERROR) {
        setPhase("service-error");
        return { kind: "service-error" };
      }
      if (action === RETURN_FLOW.REVERT_VERIFY) {
        if (loadPurchaseProof(orderId)) return step();
        recoverySucceededRef.current = false;
        return { kind: "retry" };
      }
      if (action === RETURN_FLOW.RECOVER_OR_RETRY) {
        if (recoveryAttemptsRef.current >= maxRecoveryAttempts || !loadRecoveryProof(orderId)) {
          setPhase("incomplete");
          return { kind: "stop" };
        }
        recoveryAttemptsRef.current += 1;
        const recovered = await recoverOnce();
        if (recovered) return step();
        return { kind: "retry" };
      }
      if (action === RETURN_FLOW.PROCEED_DOWNLOAD) return { kind: "result", result: { status: "verified" } };
      return { kind: "retry" };
    }
  }, [orderId, recoverOnce, verifyOnce, maxRecoveryAttempts]);

  const handleRecoverSubmit = async (event) => {
    event.preventDefault();
    const code = recoveryCode.trim() || loadRecoveryProof(orderId);
    if (!code || recovering) return;
    setRecovering(true);
    setRecoveryError("");
    const loadingId = notifyLoading("Recovering purchase", "Verifying your recovery code…");
    try {
      const recovered = await postRecover(orderId, code, notifyError, notifySuccess, notifyLoading, removeNotification);
      savePurchaseProof(orderId, recovered.purchaseProof);
      saveRecoveryProof(orderId, code);
      setStoredRecoveryProof(code);
      if (recovered.shareProof) {
        saveShareProof(orderId, recovered.shareProof);
        updateShareProof(recovered.shareProof);
      }
      setRecoveryCode("");
      recoveryAttemptsRef.current = 0;
      recoverySucceededRef.current = true;
      autoDownloadStartedRef.current = false;
      setRefreshKey((value) => value + 1);
    } catch (recoverError) {
      removeNotification(loadingId);
      setRecoveryError(recoverError.message || "Recovery code was not accepted.");
    } finally {
      removeNotification(loadingId);
      setRecovering(false);
    }
  };

  useEffect(() => {
    document.title = "Order status | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    if (!orderId) {
      return () => {
        document.title = "Chandan Kumar | Full-Stack Developer";
        cleanupNoIndex?.();
      };
    }
    let cancelled = false;
    let timer;
    let pollCount = 0;

    const tick = async () => {
      if (cancelled) return;
      const outcome = await step();
      if (cancelled) return;
      if (outcome.kind === "stop" || outcome.kind === "service-error") {
        setPolling(false);
        return;
      }
      if (outcome.kind === "result") {
        const status = outcome.result.status;
        if (status === "verified") {
          setPolling(false);
          return;
        }
        if (isTerminalStatus(status)) {
          setPolling(false);
          return;
        }
        if ((status === "pending" || (status === "unverified" && outcome.result.retryable)) && pollCount < MAX_POLL_ATTEMPTS) {
          pollCount += 1;
          setPolling(true);
          timer = setTimeout(tick, POLL_INTERVAL_MS);
          return;
        }
        setPolling(false);
        return;
      }
      if (pollCount >= MAX_POLL_ATTEMPTS) {
        setPolling(false);
        setPhase("incomplete");
        return;
      }
      pollCount += 1;
      setPolling(true);
      timer = setTimeout(tick, POLL_INTERVAL_MS);
    };

    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
    };
  }, [orderId, step, refreshKey]);

  const isOrderVerified = Boolean(order && order.verified);

  useEffect(() => {
    const needsShareProof =
      isOrderVerified && order && order.purchaseOption === "share_gift" && !shareProofRef.current && !!loadRecoveryProof(orderId);
    if (!needsShareProof) return;
    let cancelled = false;
    (async () => {
      const recovered = await recoverOnce();
      if (cancelled) return;
      if (recovered && recovered.shareProof) updateShareProof(recovered.shareProof);
    })();
    return () => {
      cancelled = true;
    };
  }, [isOrderVerified, order, shareProof, orderId, recoverOnce, updateShareProof]);

  useEffect(() => {
    const isGift = order?.verified && order?.purchaseOption === "share_gift" && !!shareProof;
    if (!isGift) {
      giftFetchedRef.current = false;
      return;
    }
    if (giftFetchedRef.current) return;
    giftFetchedRef.current = true;
    let cancelled = false;
    setGiftLoading(true);
    (async () => {
      try {
        const response = await fetch("/api/lab/share/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: window.location.origin },
          body: JSON.stringify({ token: shareProof }),
        });
        const data = await response.json().catch(() => null);
        if (cancelled) return;
        if (response.ok && data?.valid) setGiftDetails(data);
        else {
          const msg = data?.error?.message || "This gift link could not be verified.";
          setGiftError(msg);
          notifyError("Gift link invalid", msg, { action: "Dismiss", duration: 8000 });
        }
      } catch {
        if (!cancelled) setGiftError("Failed to verify this gift link.");
      } finally {
        if (!cancelled) setGiftLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOrderVerified, order, shareProof, orderId, recoverOnce, updateShareProof]);

  const runDownload = useCallback(async () => {
    const loadingId = notifyLoading("Preparing download", "Issuing a secure download token…");
    setDownloadState("preparing");
    setDownloadError("");
    try {
      await requestDownload({ kind: "paid", orderId, accessToken: loadLocalOrderAccess(orderId), purchaseProof: loadPurchaseProof(orderId) || undefined });
      removeNotification(loadingId);
      setDownloadState("initiated");
      notifySuccess("Download started", "Your file download has begun. Check your browser downloads.", { duration: 4000 });
    } catch (error) {
      removeNotification(loadingId);
      const mapped = mapErrorToNotification(error);
      notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
      setDownloadError(error.message);
      setDownloadState("error");
    }
  }, [orderId, notifyError, notifySuccess, removeNotification]);

  useEffect(() => {
    if (order?.verified && order?.purchaseOption === "download_source" && !autoDownloadStartedRef.current) {
      autoDownloadStartedRef.current = true;
      runDownload();
    }
  }, [order?.verified, order?.purchaseOption, runDownload]);

  const handleManualRefresh = () => {
    recoveryAttemptsRef.current = 0;
    recoverySucceededRef.current = false;
    setPolling(false);
    setRefreshKey((value) => value + 1);
  };

  const copyGiftLink = async () => {
    const url = shareProof ? `${window.location.origin}/lab/gift/${shareProof}` : "";
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      notifySuccess("Link copied", "The gift link has been copied to your clipboard.", { duration: 3000 });
    } catch {
      setCopied(false);
      notifyError("Copy failed", "Could not copy the gift link. Please try again.", { action: "Retry", duration: 6000 });
    }
  };

  const shareGift = async () => {
    const url = shareProof ? `${window.location.origin}/lab/gift/${shareProof}` : "";
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `A gift for ${giftDetails?.recipientName || "you"}`,
          text: `${giftDetails?.senderName || "Someone"} sent you a personalized Eternal Rose!`,
          url,
        });
        return;
      } catch (err) {
        if (err?.name !== "AbortError") await copyGiftLink();
        return;
      }
    }
    await copyGiftLink();
  };

  const postPaymentAction = order?.verified
    ? resolvePostPaymentAction({ purchaseOption: order.purchaseOption, verified: true, hasShareProof: !!shareProofRef.current })
    : POST_PAYMENT.NONE;

  const checkoutProductId = order?.product?.id || "";

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <p className={styles.sectionSubText}>Creative Lab · Order status</p>
          <h1 className={styles.sectionHeadText}>Payment result.</h1>
          <p className='mt-3 flex items-center gap-2 text-sm text-secondary'>
            <FaFlask className='text-fuchsia-300' size={14} />
            {order?.mode === "mock" ? "Local test transaction. " : ""}
            Status always comes from server-side verification — this page never trusts URL parameters.
          </p>

          {phase === "verifying" && !order && (
            <Card className="mt-10 flex items-center justify-center p-10" aria-live='polite'>
              <span className='canvas-loader' />
              <span className='ml-4 text-sm text-secondary'>Verifying payment with the payment server…</span>
            </Card>
          )}

          {phase === "incomplete" && (
            <IncompletePanel
              order={order}
              storedRecoveryProof={storedRecoveryProof}
              receiptNote={receiptNote}
              recoveryCode={recoveryCode}
              setRecoveryCode={setRecoveryCode}
              recoveryError={recoveryError}
              recovering={recovering}
              onRecoverSubmit={handleRecoverSubmit}
              onDownloadReceipt={() => downloadReceipt(orderId, storedRecoveryProof)}
              onCopyCode={async () => setReceiptNote(await copyText(storedRecoveryProof) ? "Copied." : "Copy failed.")}
            />
          )}

          {phase === "service-error" && (
            <StatusPanel
              order={order}
              status='service-error'
              polling={false}
              onRefresh={handleManualRefresh}
              checkoutProductId={checkoutProductId}
              onDownloadReceipt={() => storedRecoveryProof && downloadReceipt(orderId, storedRecoveryProof)}
              storedRecoveryProof={storedRecoveryProof}
              receiptNote={receiptNote}
            />
          )}

          {order && phase !== "incomplete" && phase !== "service-error" && (
            <>
              {order.verified && postPaymentAction === POST_PAYMENT.GIFT_LINK && (
                <GiftSuccess
                  order={order}
                  giftDetails={giftDetails}
                  giftLoading={giftLoading}
                  giftError={giftError}
                  shareProof={shareProof}
                  copied={copied}
                  copyFeedback={copied ? "Copied!" : ""}
                  receiptNote={receiptNote}
                  onCopy={copyGiftLink}
                  onShare={shareGift}
                  onOpen={() => navigate(`/lab/gift/${shareProof}`)}
                  onDownloadReceipt={() => downloadReceipt(orderId, storedRecoveryProof)}
                  storedRecoveryProof={storedRecoveryProof}
                />
              )}

              {order.verified && postPaymentAction === POST_PAYMENT.VIDEO_EXPORT && (
                <VideoSuccess
                  order={order}
                  onContinue={() => navigate(`/lab/export-video/${order.orderId}`)}
                  onDownloadReceipt={() => downloadReceipt(orderId, storedRecoveryProof)}
                  receiptNote={receiptNote}
                  storedRecoveryProof={storedRecoveryProof}
                />
              )}

              {order.verified && postPaymentAction === POST_PAYMENT.SOURCE_DOWNLOAD && (
                <SourceSuccess
                  order={order}
                  downloadState={downloadState}
                  downloadError={downloadError}
                  onDownload={runDownload}
                  onDownloadReceipt={() => downloadReceipt(orderId, storedRecoveryProof)}
                  receiptNote={receiptNote}
                  storedRecoveryProof={storedRecoveryProof}
                />
              )}

              {order.verified && order.purchaseOption === "share_gift" && postPaymentAction === POST_PAYMENT.NONE && (
                <Card className="mt-8 border-amber-300/20 bg-amber-500/10">
                  <p className='flex items-start gap-2 text-sm leading-6 text-amber-200'>
                    <FaKey className='mt-1 shrink-0' size={14} />
                    <span>
                      Your purchase is verified, but the gift link could not be retrieved on this device. Open your
                      original checkout receipt and use your recovery code to restore the gift link.
                    </span>
                  </p>
                  <OrderDetailsCard
                    order={order}
                    storedRecoveryProof={storedRecoveryProof}
                    receiptNote={receiptNote}
                    onDownloadReceipt={() => downloadReceipt(orderId, storedRecoveryProof)}
                  />
                </Card>
              )}

              {!order.verified && (
                <StatusPanel
                  order={order}
                  status={order.status || phase}
                  polling={polling}
                  onRefresh={handleManualRefresh}
                  checkoutProductId={checkoutProductId}
                  onDownloadReceipt={() => storedRecoveryProof && downloadReceipt(orderId, storedRecoveryProof)}
                  storedRecoveryProof={storedRecoveryProof}
                  receiptNote={receiptNote}
                />
              )}
            </>
          )}
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default LabReturn;
