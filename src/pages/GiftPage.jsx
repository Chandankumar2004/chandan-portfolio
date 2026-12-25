import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FaArrowLeft, FaArrowUpRightFromSquare, FaHeart, FaPause, FaPlay, FaRotate, FaShare, FaWhatsapp } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getPreviewIframeSrc } from "../components/lab/previews/registry";
import { createPreviewSessionId, isChristmasGiftCustomizationAck, isChristmasGiftReady, isPreviewCustomizationAck, isPreviewProgress, isPreviewReady, postChristmasGiftCustomization, postPreviewCustomization, postPreviewMessage } from "../lab/lib/livePreview";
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
  const [playing, setPlaying] = useState(null);
  const previewFrameRef = useRef(null);
  const sessionRef = useRef(null);
  if (!sessionRef.current) sessionRef.current = createPreviewSessionId();
  const giftRef = useRef(null);
  const iframeReadyRef = useRef(false);
  const pendingCustomizationRef = useRef(null);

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

  // Listen for messages from the sandboxed preview iframe (READY / PROGRESS)
  useEffect(() => {
    const onMessage = (event) => {
      if (!event.data || typeof event.data !== "object") return;
      if (isPreviewReady(event, previewFrameRef.current)) {
        iframeReadyRef.current = true;
        const current = pendingCustomizationRef.current || giftRef.current;
        if (current && previewFrameRef.current) {
          postPreviewCustomization(previewFrameRef.current, sessionRef.current, {
            recipientName: current.recipientName || "",
            senderName: current.senderName || "",
            message: current.message || "",
            colorPreset: current.colorPreset || "crimson",
            format: current.format || "landscape",
          });
          pendingCustomizationRef.current = null;
        }
      }
      if (isChristmasGiftReady(event, previewFrameRef.current, sessionRef.current)) {
        iframeReadyRef.current = true;
        const current = pendingCustomizationRef.current || giftRef.current;
        if (current && previewFrameRef.current) {
          postChristmasGiftCustomization(previewFrameRef.current, sessionRef.current, current);
          pendingCustomizationRef.current = null;
        }
      }
      if (isPreviewCustomizationAck(event, previewFrameRef.current, sessionRef.current)) {
        iframeReadyRef.current = true;
      }
      if (isChristmasGiftCustomizationAck(event, previewFrameRef.current, sessionRef.current)) iframeReadyRef.current = true;
      if (isPreviewProgress(event, sessionRef.current, previewFrameRef.current)) {
        setPlaying(!!event.data.payload?.playing);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const sendGiftCustomization = useCallback(() => {
    const current = giftRef.current;
    if (!current) return;
    const payload = {
      recipientName: current.recipientName || "",
      senderName: current.senderName || "",
      message: current.message || "",
      colorPreset: current.colorPreset || "crimson",
      format: current.format || "landscape",
      theme: current.theme || "classic",
      musicTrack: current.musicTrack || "auto",
    };
    // Only send when the iframe has signalled readiness. Otherwise stash for
    // delivery on the READY handshake. This prevents messages from being
    // dropped when the iframe script has not yet executed.
    if (iframeReadyRef.current && previewFrameRef.current) {
      if (giftRef.current?.productId === "christmas-magic-3d") postChristmasGiftCustomization(previewFrameRef.current, sessionRef.current, payload);
      else postPreviewCustomization(previewFrameRef.current, sessionRef.current, payload);
      pendingCustomizationRef.current = null;
    } else {
      pendingCustomizationRef.current = payload;
    }
  }, []);

  useEffect(() => {
    if (gift) sendGiftCustomization();
  }, [gift, sendGiftCustomization]);

  // Animation control messages sent to the sandboxed iframe
  const postToPreview = useCallback((type, payload) => {
    if (!previewFrameRef.current) return false;
    return postPreviewMessage(previewFrameRef.current, sessionRef.current, type, payload);
  }, []);

  const handlePlay = useCallback(() => {
    postToPreview("ETERNAL_ROSE_PLAY", {});
    setPlaying(true);
  }, [postToPreview]);

  const handlePause = useCallback(() => {
    postToPreview("ETERNAL_ROSE_PAUSE", {});
    setPlaying(false);
  }, [postToPreview]);

  const handleReplay = useCallback(() => {
    postToPreview("ETERNAL_ROSE_REPLAY", {});
    setPlaying(true);
  }, [postToPreview]);

  const handleFullscreen = useCallback(() => {
    const iframe = previewFrameRef.current;
    if (!iframe) return;
    if (iframe.requestFullscreen) {
      iframe.requestFullscreen().catch(() => {});
    } else if (iframe.webkitRequestFullscreen) {
      iframe.webkitRequestFullscreen();
    }
  }, []);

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
          text: `${gift?.senderName || "Someone"} sent you a personalized ${gift?.productId === "christmas-magic-3d" ? "Christmas Magic 3D card" : "Eternal Rose"}!`,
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
    const text = encodeURIComponent(`${gift?.senderName || "Someone"} sent you a personalized ${gift?.productId === "christmas-magic-3d" ? "Christmas Magic 3D card" : "Eternal Rose"}! Open it here: ${window.location.href}`);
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
          <div className='text-center'>
            <span className='neo-raised inline-flex items-center justify-center rounded-2xl p-4 text-[#f03a5e]'>
              <FaHeart size={32} />
            </span>
            <h1 className='mt-6 text-3xl font-extrabold text-white sm:text-4xl'>Gift not found</h1>
            <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>{typeof error === "string" ? error : "This gift link is invalid or has expired."}</p>
          </div>
          <div className='mt-8 flex justify-center'>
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
  const isChristmasGift = gift.productId === "christmas-magic-3d";
  const iframeSrc = giftProduct ? getPreviewIframeSrc(giftProduct.slug, { chrome: "1" }) : null;

  const isPortrait = gift.format === "portrait";
  const isSquare = gift.format === "square";

  return (
    <div className='bg-primary relative z-0 min-h-screen'>
      <Navbar />
      <main className={`mx-auto w-full max-w-4xl ${styles.padding} pt-20 pb-24`}>
        <div className='text-center mb-10'>
          <span className='neo-raised inline-flex items-center justify-center rounded-2xl p-4 text-[#f03a5e] shadow-[0_0_20px_rgba(240,58,94,0.4)]'>
            <FaHeart size={32} />
          </span>
          <h1 className='mt-6 text-3xl font-extrabold text-white sm:text-4xl tracking-tight'>
            A gift for <span className='text-[#f03a5e]'>{gift.recipientName || "you"}</span>
          </h1>
          <p className='mt-3 text-lg text-secondary'>
            {gift.senderName || "Someone"} sent you a personalized {isChristmasGift ? "Christmas Magic 3D card" : "Eternal Rose"}
          </p>
        </div>

        <div className={`mt-8 neo-surface mx-auto w-full overflow-hidden rounded-[2rem] bg-black-100 shadow-[0_0_40px_rgba(0,0,0,0.6)] ${isPortrait ? "aspect-[9/16] max-w-sm" : isSquare ? "aspect-square max-w-xl" : "aspect-video max-w-3xl"}`}>
          {iframeSrc && (
            <iframe
              ref={previewFrameRef}
              title={`${isChristmasGift ? "Christmas Magic 3D" : "Eternal Rose"} gift for ${gift.recipientName || "you"}`}
              src={iframeSrc}
              referrerPolicy='no-referrer'
              sandbox='allow-scripts'
              scrolling='no'
              className='block h-full w-full border-0 bg-[#050816]'
              allow='fullscreen'
              loading='eager'
              onLoad={() => {
                iframeReadyRef.current = false;
                pendingCustomizationRef.current = giftRef.current;
        postPreviewMessage(previewFrameRef.current, sessionRef.current, isChristmasGift ? "CHRISTMAS_GIFT_REQUEST_READY" : "ETERNAL_ROSE_REQUEST_READY", { version: 1, sessionId: sessionRef.current });
              }}
            />
          )}
        </div>

        <div className='mt-6 text-center'>
          <p className='text-xl font-semibold text-white'>{gift.message || ""}</p>
          <p className='mt-2 text-base text-secondary italic'>— {gift.senderName || "Someone"}</p>
        </div>

        <div className='mt-10 flex flex-wrap items-center justify-center gap-3'>
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay animation"
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
          >
            <FaRotate size={14} /> Replay Animation
          </button>
          {playing !== null ? (
            <button
              type="button"
              onClick={playing ? handlePause : handlePlay}
              aria-label={playing ? "Pause animation" : "Play animation"}
              className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
            >
              {playing ? <FaPause size={14} /> : <FaPlay size={14} />}
              <span className='ml-1'>{playing ? "Pause" : "Play"}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleFullscreen}
            aria-label="Enter fullscreen"
            className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
          >
            <FaShare size={14} /> Fullscreen
          </button>
        </div>

        <div className='mt-10 flex flex-wrap items-center justify-center gap-3'>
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

        <Link to='/lab' className='mt-10 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
          <FaArrowLeft size={13} /> Browse Creative Lab
        </Link>
      </main>
      <Footer />
    </div>
  );
};

export default GiftPage;
