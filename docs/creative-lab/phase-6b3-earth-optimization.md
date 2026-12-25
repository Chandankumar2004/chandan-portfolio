# Phase 6B.3 — Earth model and texture performance optimization

Date: 2026-12-23  
Scope: local build only; no commit, push, deployment, payment, AdSense, or ZIP changes.

## Result

The Earth glTF already contains its geometry and both textures in an embedded data URI. The external `scene.bin` and two PNG files were dead duplicate assets: the glTF JSON does not reference them and Chromium did not request them. I preserved an exact rollback copy in `C:\Users\chand\AppData\Local\Temp\earth-original-20261223-225535` and removed only those unreferenced shipped files.

The active model bytes were not changed; the single shipped variant now lives at `/planet-optimized/scene.gltf`. Geometry, materials, camera, lighting, rotation and animation remain byte-for-byte identical. This is the safest optimization available without changing the renderer or introducing a decoder/texture-format migration.

## Asset audit

| Asset | Original bytes | Shipped after optimization | Notes |
|---|---:|---:|---|
| `public/planet-optimized/scene.gltf` | 2,005,766 | 2,005,766 | Active optimized variant; embedded buffer and PNG images |
| `public/planet/scene.bin` | 1,649,176 | 0 | Unreferenced by glTF; removed |
| `textures/Clouds_baseColor.png` | 730,186 | 0 | Unreferenced duplicate; removed |
| `textures/Planet_baseColor.png` | 627,053 | 0 | Unreferenced duplicate; removed |
| `license.txt` | 674 | 674 | Retained |
| **Total public Earth payload** | **5,012,855** | **2,006,440** | **60.0% reduction** |

The glTF contains 1,495,576 embedded buffer bytes, two embedded 1024×1024 PNG images, two meshes/primitives, 33,163 vertices and 47,352 triangles. It uses `KHR_draco_mesh_compression` and `KHR_materials_unlit`. No extra Draco/Meshopt/KTX2 decoder was added: the current runtime already loads Draco successfully, and converting the embedded PNGs would require a new texture pipeline and could change appearance.

The 2,005,766-byte active glTF is approximately 5.8 KB above the 2 MB decimal target. Reaching that target would require lossy texture or model changes; that was not justified without a visual-quality tradeoff.

## Fresh Earth measurements

Measurements were captured after the production build on 2026-12-23 with Chromium/Playwright, localhost Vite preview, and the Contact section scrolled into view. These are simulated browser measurements, not real-device measurements. The earlier Phase 6B.1/6B.2 timing duplication was not reused.

### Desktop cold cache (1440×900, three fresh browser contexts)

| Run | Page-to-observation | `scene.gltf` transfer | glTF request duration | Errors |
|---:|---:|---:|---:|---|
| 1 | 4,593 ms | 2,006,066 B | 13.6 ms | none |
| 2 | 4,553 ms | 2,006,066 B | 17.4 ms | none |
| 3 | 4,476 ms | 2,006,066 B | 16.9 ms | none |
| **Median** | **4,553 ms** | **2,006,066 B** | **16.9 ms** | — |

### Warm cache (same browser context)

The first reload fetched the model (2,006,066 B); the second reload was a cache hit (300 B transfer). Page-to-observation times were 4,495 ms and 4,261 ms (median 4,378 ms). The cache-hit result confirms no duplicate model request is required after caching.

### Throttled mobile

One 390×844 run used Chromium CDP throttling (150 ms latency, 1.6 Mbps down, 750 Kbps up). The model response was HTTP 200, 2,005,766 content bytes, with no page errors and two canvases present. The total observation was approximately 11.0 s. The run is a simulated mobile network/viewport measurement; no physical-device FPS or GPU-memory measurement was available.

### Visual and runtime verification

- Desktop and mobile screenshots were captured to the temporary directory (`earth-desktop-optimized.png`, `earth-mobile-optimized.png`) and visually inspected. Because the active glTF is byte-identical to the rollback copy, the before/after model appearance is identical; no separate pre-change screenshot was needed to establish a visual delta.
- Browser network showed exactly one Earth model request: `/planet-optimized/scene.gltf`.
- No `scene.bin` or external texture request occurred before or after cleanup.
- Chromium reported no page exceptions or WebGL errors during the checks.
- The Earth rendered with its existing dark globe, city lights, ribbon geometry, rotation and lighting.
- GPU memory is not exposed by the available browser APIs; it was not fabricated. Physical-device FPS was not measured.

## Isolation checks

- Portfolio home: only `/planet-optimized/scene.gltf` is requested after the Contact section is reached.
- Creative Lab catalogue: no Earth resources are requested.
- Eternal Rose and Christmas product routes: no Earth resource is requested; each loads only its own preview assets.
- Christmas preview assets remain under `public/lab-previews/christmas-magic-3d` and were not modified.
- Eternal Rose files and the customer ZIP were not modified.

## Verification

- `node --experimental-test-isolation=none --test ...` (the complete `test:lab` file list): **277 passed, 0 failed, 1 documented skip**. The initial isolated `npm run test:lab` attempt was blocked by Windows `spawn EPERM`; the documented non-isolated fallback passed.
- `npm run test:notification-render`: **15 passed, 0 failed**.
- `npm run lint`: passed.
- `npm run build`: passed (Vite production build and prerender steps completed).
- `git diff --check`: passed.

## Changed files

- Moved the single optimized variant to `public/planet-optimized/scene.gltf` and retained its license.
- Removed dead duplicate assets: `public/planet/scene.bin`, `public/planet/textures/Clouds_baseColor.png`, `public/planet/textures/Planet_baseColor.png`, and the old `public/planet/scene.gltf` path.
- Added this report.

All other working-tree changes predated this phase and were left untouched. No production environment, UI, payment, AdSense, dependency, customer ZIP or Earth runtime code was changed.

## Remaining limitations

The active glTF remains just over 2 MB and its embedded PNG textures were not transcoded. A further reduction would require a separate visual-quality review (for example, WebP/KTX2 or lower-resolution textures) and should only be attempted with screenshot and device-GPU acceptance. No deployment was performed.
