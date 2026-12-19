import { Suspense, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { FaArrowLeft, FaDesktop, FaExpand, FaMobileScreen, FaRotateRight } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getPreviewEntry, getPreviewIframeSrc } from "../components/lab/previews/registry";
import { getProductBySlug } from "../lab/lib/catalogue";
import { applyNoIndex } from "../lab/lib/seo";
import catalogueData from "../lab/data/products.json";
import { styles } from "../styles";

const PreviewPage = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get("embed") === "true";
  const product = getProductBySlug(catalogueData.products, slug);
  const entry = getPreviewEntry(slug);
  const iframeSrc = getPreviewIframeSrc(slug);
  const [viewport, setViewport] = useState("desktop");
  const [restartKey, setRestartKey] = useState(0);
  const stageRef = useRef(null);

  useEffect(() => {
    document.title = product ? `Preview: ${product.title} | Creative Lab` : "Preview Not Found | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
    };
  }, [product]);

  const goFullscreen = async () => {
    try {
      if (document.fullscreenEnabled && stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      return;
    }
  };

  if (!product || !entry) {
    if (isEmbed) {
      return (
        <div className='flex min-h-[100dvh] items-center justify-center bg-[#050816] p-6 text-center'>
          <p role='alert' className='text-sm text-secondary'>
            Preview unavailable for this creation.
          </p>
        </div>
      );
    }
    return (
      <div className='bg-primary relative z-0 flex min-h-screen flex-col'>
        <Navbar />
        <main className={`mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center ${styles.padding} pt-32`}>
          <p className={styles.sectionSubText}>Creative Lab</p>
          <h1 className={styles.sectionHeadText}>Preview not found.</h1>
          <p className='mt-4 max-w-2xl text-[17px] leading-[30px] text-secondary'>
            This creation does not exist, or it is not currently published.
          </p>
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

  if (isEmbed) {
    return (
      <div className='h-[100dvh] w-full overflow-hidden bg-[#050816]'>
        {entry.type === "html" && iframeSrc ? (
          <iframe
            key={restartKey}
            title={`Live preview of ${product.title}`}
            src={iframeSrc}
            referrerPolicy='no-referrer'
            sandbox='allow-scripts'
            allow='fullscreen'
            scrolling='no'
            className='block h-full w-full border-0 bg-[#050816]'
          />
        ) : null}
      </div>
    );
  }

  const ReactPreview = entry?.type === "react" ? entry.component : null;

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 min-h-screen'>
        <Navbar />
        <main className={`mx-auto w-full max-w-7xl ${styles.padding} pb-20 pt-32`}>
          <p className={styles.sectionSubText}>Live preview</p>
          <h1 className='mt-1 text-3xl font-extrabold text-white sm:text-4xl'>
            {product.title}
            {product.demo && (
              <span className='ml-3 align-middle rounded-full border border-white/30 bg-black/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white'>
                Demo
              </span>
            )}
          </h1>

          <>
            <div className='mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between'>
              <Link
                to={`/lab/${product.slug}`}
                className='neo-raised inline-flex w-fit items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white'
              >
                <FaArrowLeft size={13} /> Back to product
              </Link>

              <div role='group' aria-label='Preview size' className='neo-inset inline-flex w-fit rounded-full p-1'>
                <button
                  type='button'
                  aria-pressed={viewport === "desktop"}
                  onClick={() => setViewport("desktop")}
                  className={
                    viewport === "desktop"
                      ? "inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-4 py-2 text-sm font-bold text-white"
                      : "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-secondary transition hover:text-white"
                  }
                >
                  <FaDesktop size={14} /> Desktop
                </button>
                <button
                  type='button'
                  aria-pressed={viewport === "mobile"}
                  onClick={() => setViewport("mobile")}
                  className={
                    viewport === "mobile"
                      ? "inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-4 py-2 text-sm font-bold text-white"
                      : "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-secondary transition hover:text-white"
                  }
                >
                  <FaMobileScreen size={14} /> Mobile
                </button>
              </div>

              <div className='flex flex-wrap gap-3'>
                <button
                  type='button'
                  onClick={() => setRestartKey((value) => value + 1)}
                  className='neo-raised inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white'
                >
                  <FaRotateRight size={13} /> Restart
                </button>
                <button
                  type='button'
                  onClick={goFullscreen}
                  className='neo-raised inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white'
                >
                  <FaExpand size={13} /> Fullscreen
                </button>
              </div>
            </div>

            <div ref={stageRef} className='neo-surface mt-6 overflow-hidden rounded-3xl bg-black-100 p-3 sm:p-4'>
              <div
                key={restartKey}
                className={
                  viewport === "mobile"
                    ? "mx-auto h-[640px] w-full max-w-[390px] overflow-hidden rounded-2xl transition-[max-width] duration-300"
                    : "h-[560px] w-full overflow-hidden rounded-2xl transition-[max-width] duration-300"
                }
              >
                {entry.type === "html" && iframeSrc ? (
                  <iframe
                    title={`Live preview of ${product.title}`}
                    src={iframeSrc}
                    referrerPolicy='no-referrer'
                    sandbox='allow-scripts'
                    scrolling='no'
                    className='block h-full w-full border-0 bg-[#150826]'
                    allow='fullscreen'
                  />
                ) : (
                  <Suspense
                    fallback={
                      <div aria-hidden='true' className='flex h-full items-center justify-center bg-[#150826]'>
                        <span className='canvas-loader' />
                      </div>
                    }
                  >
                    {ReactPreview && <ReactPreview key={restartKey} />}
                  </Suspense>
                )}
              </div>
            </div>

            <p className='mt-4 text-xs leading-5 text-secondary'>
              Preview code runs in your browser and can be inspected — it cannot be fully protected.
              The complete source-code ZIP is a separate product and is never included in this preview.
            </p>
          </>
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default PreviewPage;
