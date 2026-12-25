import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Preload, useGLTF } from "@react-three/drei";

import CanvasLoader from "../Loader";

const Earth = () => {
  const earth = useGLTF("/planet-optimized/scene.gltf");
  const scene = useMemo(() => {
    const clone = earth.scene.clone(true);
    clone.traverse((object) => {
      if (!object.geometry?.attributes?.position) return;
      object.geometry = object.geometry.clone();
      const positions = [
        object.geometry.attributes.position,
        ...(object.geometry.morphAttributes?.position || []),
      ];
      for (const position of positions) {
        for (let index = 0; index < position.count; index += 1) {
          const x = position.getX(index);
          const y = position.getY(index);
          const z = position.getZ(index);
          if (![x, y, z].every(Number.isFinite)) position.setXYZ(index, 0, 0, 0);
        }
        position.needsUpdate = true;
      }
      object.geometry.computeBoundingSphere();
    });
    return clone;
  }, [earth.scene]);

  useEffect(() => () => {
    scene.traverse((object) => object.geometry?.dispose?.());
  }, [scene]);

  return (
    <primitive object={scene} scale={2.5} position-y={0} rotation-y={0} />
  );
};

const supportsWebGL = () => {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2") || canvas.getContext("webgl");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
};

const EarthCanvas = () => {
  const containerRef = useRef(null);
  const [active, setActive] = useState(true);
  const webglAvailable = useMemo(supportsWebGL, []);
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
  if (!webglAvailable) {
    return <div className="flex h-full items-center justify-center rounded-3xl bg-[#100d25] text-sm text-secondary">3D model unavailable</div>;
  }
  return (
    <div ref={containerRef} className="h-full w-full">
    <Canvas
      className="pointer-events-none"
      style={{ pointerEvents: "none" }}
      shadows
      frameloop={active ? "always" : "never"}
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: false }}
      camera={{
        fov: 45,
        near: 0.1,
        far: 200,
        position: [-4, 3, 6],
      }}
    >
      <Suspense fallback={<CanvasLoader />}>
        <OrbitControls
          autoRotate
          enableZoom={false}
          maxPolarAngle={Math.PI / 2}
          minPolarAngle={Math.PI / 2}
        />
        <Earth />

        <Preload all />
      </Suspense>
    </Canvas>
    </div>
  );
};

export default EarthCanvas;
