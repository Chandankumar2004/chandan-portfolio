import { lazy, Suspense, useEffect, useRef, useState } from "react";

import {
  About,
  Contact,
  Experience,
  Feedbacks,
  Freelance,
  Hero,
  Navbar,
  Tech,
  Works,
} from "../components";
import Footer from "../components/Footer";

const StarsCanvas = lazy(() => import("../components/canvas/Stars"));

const HomePage = () => {
  const lowerSectionRef = useRef(null);
  const [loadStars, setLoadStars] = useState(false);

  useEffect(() => {
    const target = lowerSectionRef.current;
    if (!target || !window.IntersectionObserver) {
      setLoadStars(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setLoadStars(true);
        observer.disconnect();
      }
    }, { rootMargin: "700px 0px" });

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div className='relative z-0 bg-primary'>
      <div className='bg-hero-pattern bg-cover bg-no-repeat bg-center'>
        <Navbar />
        <Hero />
      </div>
      <About />
      <Experience />
      <Tech />
      <Works />
      <Freelance />
      <Feedbacks />
      <div ref={lowerSectionRef} className='relative z-0' style={{ isolation: "isolate" }}>
        <Contact />
        <Suspense fallback={null}>
          {loadStars && <StarsCanvas />}
        </Suspense>
        <Footer />
      </div>
    </div>
  );
};

export default HomePage;
