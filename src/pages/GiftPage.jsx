import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FaArrowLeft, FaArrowUpRightFromSquare, FaHeart, FaShare, FaShield, FaWhatsapp } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getPreviewIframeSrc } from "../components/lab/previews/registry";
import { createPreviewSessionId, postPreviewCustomization } from "../lab/lib/livePreview";
import { applyNoIndex } from "../lab/lib/seo";
import catalogueData from "../lab/data/products.json";
import { styles } from "../styles";
import { useNotifications } from "../components/lab/notifications/NotificationContext.jsx";

const GiftPage = () => {
  const { error: notifyError, success: notifySuccess } = useNotifications();
  const { token } = useParams();
  const [gift, setGift] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const previewFrameRef = useRef(null);
  const sessionRef = useRef(null);
  if (!sessionRef.current) sessionRef.current = createPreviewSessionId();
  const giftRef = useRef(null);

  useEffect(() => {
    document.title = "A Gift for You | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
    };
  }, []);

  useEffect(() => {
    const verifyGift = async () => {
      try {
        const response = await fetch("/api/lab/share/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: window.location.origin },
          body: JSON.stringify({ token }),
        });
        const data = await response.json().catch(() => null);
        if (response.ok && data?.valid) {
          giftRef.current = data;
          setGift(data);
          notifySuccess("Gift verified", "Your personalized gift has been confirmed and is ready to open.", { duration: 4000 });
        } else {
          setError(data?.error?.message || data?.error || "This gift link is invalid or has expired.");
          notifyError("Gift not found", data?.error?.message || "This gift link is invalid or has expired.", { action: "Dismiss", duration: 8000 });
        }
      } catch (err) {
        setError("Failed to verify gift. Please try again.");
        notifyError("Verification failed", "Failed to verify this gift link. Please check your connection and try again.", { action: "Retry", duration: 8000 });
      } finally {
        setLoading(false);
      }
    };
    verifyGift();
  }, [token]);

  const sendGiftCustomization = () => {
    const current = giftRef.current;
    if (!current) return;
    postPreviewCustomization(previewFrameRef.current, sessionRef.current, {
      recipientName: current.recipientName || "",
      senderName: current.senderName || "",
      message: current.message || "",
      colorPreset: current.colorPreset || "crimson",
      format: current.format || "landscape",
    });
  };

  useEffect(() => {
    if (gift) sendGiftCustomization();
  }, [gift]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      notifySuccess("Link copied", "The gift link has been copied to your clipboard.", { duration: 3000 });
    } catch {
      setCopied(false);
      notifyError("Copy failed", "Could not copy the gift link. Please try again.", { action: "Retry", duration: 6000 });
    }
  };

  const shareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `A gift for ${gift?.recipientName || "you"}`,
          text: `${gift?.senderName || "Someone"} sent you a personalized Eternal Rose!`,
          url: window.location.href,
        });
      } catch (err) {
        if (err.name !== "AbortError") console.error("Share failed:", err);
      }
    } else {
      copyLink();
    }
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(`${gift?.senderName || "Someone"} sent you a personalized Eternal Rose! Open it here: ${window.location.href}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener");
  };

  if (loading) {
    return (
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <div className="flex items-center justify-center">
            <span className="canvas-loader" />
          </div>
          <p className="mt-4 text-center text-secondary">Unwrapping your gift…</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !gift) {
    return (
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <p className={styles.sectionSubText}>Creative Lab</p>
          <h1 className={styles.sectionHeadText}>Gift not found</h1>
          <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>{typeof error === "string" ? error : "This gift link is invalid or has expired."}</p>
          <div className='mt-8'>
            <Link to='/lab' className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'>
              <FaArrowLeft size={14} /> Back to Creative Lab
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const giftProduct = catalogueData.products.find((p) => p.id === gift.productId || p.slug === gift.productId) || null;
  const iframeSrc = giftProduct ? getPreviewIframeSrc(giftProduct.slug, { chrome: "1" }) : null;

  return (
    <div className='bg-primary relative z-0 min-h-screen'>
      <Navbar />
      <main className={`mx-auto w-full max-w-7xl ${styles.padding} pt-32 pb-20`}>
        <div className='text-center'>
          <span className='neo-raised inline-flex items-center justify-center rounded-2xl p-4 text-[#f03a5e]'>
            <FaHeart size={32} />
          </span>
          <h1 className='mt-6 text-3xl font-extrabold text-white sm:text-4xl'>
            A gift for <span className='text-[#f03a5e]'>{gift.recipientName || "you"}</span>
          </h1>
          <p className='mt-3 text-lg text-secondary'>
            {gift.senderName || "Someone"} sent you a personalized Eternal Rose
          </p>
        </div>

        <div className={`mt-10 neo-surface mx-auto w-full overflow-hidden rounded-3xl bg-black-100 ${gift.format === "portrait" ? "aspect-[3/4] max-w-md" : "aspect-video max-w-5xl"}`}>
          {iframeSrc && (
            <iframe
              ref={previewFrameRef}
              title={`Eternal Rose gift for ${gift.recipientName || "you"}`}
              src={iframeSrc}
              referrerPolicy='no-referrer'
              sandbox='allow-scripts'
              scrolling='no'
              className='block h-full w-full border-0 bg-[#050816]'
              allow='fullscreen'
              loading='eager'
              onLoad={sendGiftCustomization}
            />
          )}
        </div>

        <div className='mt-8 flex flex-wrap items-center justify-center gap-4'>
          <button
            type="button"
            onClick={copyLink}
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
          >
            <FaArrowUpRightFromSquare size={14} /> {copied ? "Copied" : "Copy Link"}
          </button>
          <button
            type="button"
            onClick={shareNative}
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
          >
            <FaShare size={14} /> Share
          </button>
          <button
            type="button"
            onClick={shareWhatsApp}
            className='inline-flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/20 px-5 py-3 text-sm font-bold text-green-300'
          >
            <FaWhatsapp size={16} /> WhatsApp
          </button>
        </div>

        <div className='mt-10 neo-surface mx-auto max-w-3xl rounded-3xl p-6'>
          <h3 className='text-xl font-bold text-white'>About this gift</h3>
          <dl className='mt-4 grid grid-cols-2 gap-4 text-sm'>
            <div className='flex items-center gap-2'><FaShield size={16} className='text-[#915EFF]' /> <dt className='text-secondary'>Security</dt></div>
            <dd className='font-semibold text-white col-span-2'>Cryptographically signed — cannot be forged or modified</dd>
            <div className='flex items-center gap-2'><FaHeart size={16} className='text-[#f03a5e]' /> <dt className='text-secondary'>Personalization</dt></div>
            <dd className='font-semibold text-white col-span-2'>{gift.recipientName || "My Love"} • {gift.colorPreset || "crimson"}</dd>
            <div className='flex items-center gap-2'><FaArrowUpRightFromSquare size={16} className='text-[#c4b5fd]' /> <dt className='text-secondary'>Expires</dt></div>
            <dd className='font-semibold text-white col-span-2'>{gift.expiresAt ? new Date(gift.expiresAt).toLocaleDateString() : "No expiry (link-based)"}</dd>
            <div className='flex items-center gap-2'><FaShare size={16} className='text-[#c4b5fd]' /> <dt className='text-secondary'>Shareable</dt></div>
            <dd className='font-semibold text-white col-span-2'>Yes — copy link, native share, or WhatsApp</dd>
          </dl>
        </div>

        <div className='mt-6 text-center text-sm text-secondary max-w-2xl mx-auto'>
          <p>This gift was created with Eternal Rose v{gift.version || "2.0.0"} from Creative Lab.</p>
          <p className="mt-1">The link contains a signed payload — your message is not stored on any server.</p>
        </div>

        <Link to='/lab' className='mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
          <FaArrowLeft size={13} /> Browse Creative Lab
        </Link>
      </main>
      <Footer />
    </div>
  );
};

export default GiftPage;
