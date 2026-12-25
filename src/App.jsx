import { lazy, Suspense, useEffect, useRef } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";

const HomePage = lazy(() => import("./pages/HomePage"));

const CreativeLab = lazy(() => import("./pages/CreativeLab"));
const LabCheckout = lazy(() => import("./pages/LabCheckout"));
const LabReturn = lazy(() => import("./pages/LabReturn"));
const ProductDetails = lazy(() => import("./pages/ProductDetails"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const PreviewPage = lazy(() => import("./pages/PreviewPage"));
const VideoExportPage = lazy(() => import("./pages/VideoExportPage"));
const GiftPage = lazy(() => import("./pages/GiftPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const LabLayout = lazy(() => import("./components/lab/LabLayout"));

const RouteFallback = () => (
  <div className='flex min-h-screen items-center justify-center bg-primary'>
    <span className='canvas-loader' />
  </div>
);

const ScrollManager = () => {
  const { pathname, hash } = useLocation();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      let frameId;

      const scrollToSection = () => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView();
          return true;
        }
        return false;
      };

      if (!scrollToSection()) {
        let attempts = 0;
        const retry = () => {
          attempts += 1;
          if (scrollToSection() || attempts >= 20) return;
          frameId = requestAnimationFrame(retry);
        };
        frameId = requestAnimationFrame(retry);
      }

      previousPathname.current = pathname;
      return () => cancelAnimationFrame(frameId);
    }

    if (previousPathname.current !== pathname) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    previousPathname.current = pathname;
    return undefined;
  }, [pathname, hash]);

  return null;
};

const App = () => (
  <BrowserRouter>
    <ScrollManager />
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path='/' element={<HomePage />} />
        <Route element={<LabLayout />}>
          <Route path='/lab' element={<CreativeLab />} />
          <Route path='/lab/checkout' element={<LabCheckout />} />
          <Route path='/lab/return' element={<LabReturn />} />
          <Route path='/lab/preview/:slug' element={<PreviewPage />} />
          <Route path='/lab/export-video/:orderId' element={<VideoExportPage />} />
          <Route path='/lab/gift/:token' element={<GiftPage />} />
          <Route path='/lab/:slug' element={<ProductDetails />} />
        </Route>
        <Route path='/legal/:slug' element={<LegalPage />} />
        <Route path='*' element={<NotFound />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

export default App;
