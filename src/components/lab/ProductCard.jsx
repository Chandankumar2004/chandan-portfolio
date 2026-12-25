import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { FaArrowRight, FaDownload, FaEye } from "react-icons/fa6";

import { formatPrice, getPreviewVideo, getStartingPricePaise, isPreviewOnlyProduct } from "../../lab/lib/catalogue";
import { isLocalTestProduct } from "../../lab/lib/localTestProducts";
import { requestDownload } from "../../lab/lib/download";
import { getCategoryGradient, getCategoryIcon } from "./categoryVisuals";

export const ProductCardSkeleton = () => (
  <div aria-hidden='true' className='rounded-3xl bg-gradient-to-br from-violet-500/30 via-white/10 to-fuchsia-500/25 p-px'>
    <div className='neo-surface animate-pulse rounded-[23px] p-5'>
      <div className='bg-white/10 aspect-video w-full rounded-2xl' />
      <div className='bg-white/10 mt-5 h-5 w-2/3 rounded-full' />
      <div className='bg-white/10 mt-3 h-4 w-full rounded-full' />
      <div className='bg-white/10 mt-2 h-4 w-5/6 rounded-full' />
      <div className='bg-white/10 mt-6 h-10 rounded-xl' />
    </div>
  </div>
);

const ProductCard = ({ product, index = 0 }) => {
  const [imageError, setImageError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [freeDownloadState, setFreeDownloadState] = useState("idle");
  const [reducedMotion] = useState(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const videoRef = useRef(null);
  const mediaRef = useRef(null);
  const Icon = getCategoryIcon(product.category);
  const gradient = getCategoryGradient(product.category);
  const detailsPath = `/lab/${product.slug}`;
  const previewPath = product.previewUrl || `/lab/preview/${product.slug}`;
  const previewVideo = getPreviewVideo(product);
  const startingPricePaise = getStartingPricePaise(product);
  const isFree = startingPricePaise === 0;
  const previewOnly = isPreviewOnlyProduct(product);
  const fallbackImage = previewVideo?.poster || product.poster || product.thumbnail || null;
  const showVideo = Boolean(previewVideo) && !videoError && videoVisible;

  useEffect(() => {
    const node = mediaRef.current;
    if (!node || !previewVideo || reducedMotion) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVideoVisible(entry.isIntersecting);
        const video = videoRef.current;
        if (!video) return;
        if (entry.isIntersecting) {
          video.muted = true;
          video.play().catch(() => setVideoPlaying(false));
        } else {
          video.pause();
          setVideoPlaying(false);
        }
      },
      { rootMargin: "120px", threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [previewVideo, reducedMotion]);

  const handleFreeDownload = async () => {
    setFreeDownloadState("busy");
    try {
      await requestDownload({ kind: "free", productId: product.id });
      setFreeDownloadState("initiated");
      setTimeout(() => setFreeDownloadState("idle"), 4000);
    } catch {
      setFreeDownloadState("error");
      setTimeout(() => setFreeDownloadState("idle"), 4000);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, delay: (index % 3) * 0.08, ease: "easeOut" }}
      className='h-full rounded-3xl transition-shadow duration-300 hover:shadow-[0_0_45px_rgba(145,94,255,0.24)]'
    >
      <article className='neo-surface group flex h-full flex-col overflow-hidden rounded-[23px]'>
        <div ref={mediaRef} className={`bg-gradient-to-br ${gradient} relative aspect-video w-full overflow-hidden bg-[#050816]`}>
          {fallbackImage && !imageError && (
            <img
              src={fallbackImage}
              alt=''
              loading='lazy'
              decoding='async'
              onError={() => setImageError(true)}
              className='absolute inset-0 h-full w-full object-cover'
            />
          )}
          {showVideo && (
            <video
              ref={videoRef}
              poster={previewVideo.poster || undefined}
              autoPlay={!reducedMotion}
              muted
              loop
              playsInline
              preload='none'
              onError={() => setVideoError(true)}
              onPlaying={() => setVideoPlaying(true)}
              onPause={() => setVideoPlaying(false)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${videoPlaying ? "opacity-100" : "opacity-0"}`}
              aria-hidden='true'
            >
              <source src={previewVideo.src} type={previewVideo.mimeType || (previewVideo.src.endsWith(".webm") ? "video/webm" : "video/mp4")} />
              {previewVideo.fallbackSrc && (
                <source src={previewVideo.fallbackSrc} type={previewVideo.fallbackMimeType || undefined} />
              )}
            </video>
          )}
          {!showVideo && !fallbackImage && (
            <span className='absolute inset-0 flex items-center justify-center'>
              <span className='neo-raised flex h-16 w-16 items-center justify-center rounded-2xl text-white'>
                <Icon size={30} />
              </span>
            </span>
          )}
        </div>

        <div className='flex flex-1 flex-col p-5'>
          <p className='text-[11px] font-bold uppercase tracking-wider text-[#c4b5fd]'>{product.categoryLabel}</p>
          <h3 className='mt-2 text-lg font-bold leading-snug text-white'>
            <Link to={detailsPath} className='transition hover:text-[#c4b5fd]'>
              {product.title}
            </Link>
          </h3>
          <p className='mt-2 line-clamp-2 text-sm leading-6 text-secondary'>{product.descriptionShort}</p>

          <div className='mt-auto flex items-end justify-between pt-5'>
            <p>
              {!isFree && <span className='mr-1 text-xs text-secondary'>Starting at</span>}
              <span className={`text-xl font-extrabold ${isFree ? "text-emerald-300" : "text-white"}`}>
                {formatPrice(startingPricePaise)}
              </span>
            </p>
            <span className='text-xs text-secondary'>v{product.version}</span>
          </div>

          <div className='mt-4 grid grid-cols-2 gap-3'>
            <Link
              to={previewPath}
              className='lab-button-secondary inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm text-white hover:text-[#e6e0ff]'
            >
              <FaEye size={14} /> Live Preview
            </Link>
            {isFree && isLocalTestProduct(product) && !previewOnly ? (
              <button
                type='button'
                disabled={freeDownloadState === "busy"}
                onClick={handleFreeDownload}
                title='Local test free download'
                className='lab-button-primary flex items-center justify-center gap-2 px-3 py-2.5 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60'
              >
                <FaDownload size={14} />
                {freeDownloadState === "busy" ? "Preparing…" : freeDownloadState === "initiated" ? "Download initiated" : freeDownloadState === "error" ? "Retry download" : "Free Download"}
              </button>
            ) : (
              <Link
                to={detailsPath}
                className='lab-button-primary flex items-center justify-center gap-2 px-3 py-2.5 text-sm text-white'
              >
                View Creation <FaArrowRight size={13} />
              </Link>
            )}
          </div>

          {previewOnly && product.availabilityLabel && (
            <p className='mt-3 text-[11px] leading-4 text-secondary' aria-label='Purchase availability'>
              {product.availabilityLabel}
            </p>
          )}
        </div>
      </article>
    </motion.div>
  );
};

export default ProductCard;
