import { memo, Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PointMaterial, Points, Preload } from "@react-three/drei";
import * as random from "maath/random/dist/maath-random.esm";

const Stars = memo((props) => {
  const ref = useRef();
  const [sphere] = useState(() => random.inSphere(new Float32Array(5000), { radius: 1.2 }));

  useFrame((state, delta) => {
    ref.current.rotation.x -= delta / 10;
    ref.current.rotation.y -= delta / 15;
  });

  return (
    <group rotation={[0, 0, Math.PI / 4]}>
      <Points ref={ref} positions={sphere} stride={3} frustumCulled {...props}>
        <PointMaterial transparent color="#f272c8" size={0.002} sizeAttenuation depthWrite={false} />
      </Points>
    </group>
  );
});

const StarsCanvas = memo(() => {
  const containerRef = useRef(null);
  const [active, setActive] = useState(true);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return undefined;
    const updateVisibility = () => setActive(!document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      setActive(entry.isIntersecting && !document.hidden);
    }, { threshold: 0.01 });
    observer.observe(node);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  return (
    <div ref={containerRef} className="absolute inset-0 h-full w-full" style={{ zIndex: 0, pointerEvents: "none" }}>
      <Canvas className="pointer-events-none" style={{ pointerEvents: "none" }} dpr={[1, 1.5]} frameloop={active ? "always" : "never"} camera={{ position: [0, 0, 1] }}>
      <Suspense fallback={null}>
        <Stars />
      </Suspense>
      <Preload all />
      </Canvas>
    </div>
  );
});

export default StarsCanvas;
