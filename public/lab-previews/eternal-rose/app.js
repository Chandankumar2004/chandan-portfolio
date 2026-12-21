// Eternal Rose v2 — cinematic personalized 3D rose.
// Vanilla JavaScript + locally bundled Three.js (three.module.js / three.core.js).
//
// Design notes:
// - The rose is 48 procedural petals in a golden-angle spiral (not rings),
//   each a high-tessellation curved surface with smooth normals, velvet sheen
//   material and per-vertex colour gradients.
// - Everything is a deterministic function of timeline seconds `t` (seeded RNG,
//   no wall-clock randomness in the animation), so the same 28s sequence plays
//   identically every time — and can be seeked/recorded frame-accurately later.
// - Name/message/watermark are rendered into the WebGL scene on a
//   camera-attached canvas plane, never as HTML overlay, so they are part of
//   the canvas output itself (no overlap with the flower by composition).
// - URL params for review/testing: ?t=<seconds> start time, ?paused=1 start paused.
// - window.__ER__ exposes play/pause/seek for embedders and automated checks.

import * as THREE from "./three.module.js";

const CONFIG = window.ROSE_CONFIG || {};
const params = new URLSearchParams(location.search);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let recipientName = String(CONFIG.recipientName || CONFIG.toName || "My Love").slice(0, 40);
let senderName = String(CONFIG.senderName || CONFIG.fromName || "Chandan").slice(0, 40);
let messageText = String(
  CONFIG.message || CONFIG.headline || (CONFIG.messages && CONFIG.messages[0]) || "A rose that blooms forever, just like us."
).slice(0, 220);
let selectedColorPreset = "crimson";
const showWatermark = CONFIG.watermark !== false && params.get("watermark") !== "0";

const DURATION = 28;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// Seeded RNG (mulberry32) — deterministic petal variation and particles.
const mulberry32 = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
};
const rand = mulberry32(20261211);

// ------------------------------------------------------------------ renderer
const stage = document.getElementById("stage");
const canvas = document.getElementById("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: params.get("record") === "1" });
} catch {
  document.getElementById("gpu-fallback").hidden = false;
  throw new Error("WebGL unavailable");
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0514, 0.035);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
scene.add(camera);

// Soft studio environment from a painted equirect gradient (core-only PMREM).
const makeEnvironment = () => {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#241040");
  grad.addColorStop(0.45, "#3d1a3e");
  grad.addColorStop(0.72, "#180a24");
  grad.addColorStop(1, "#050208");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const spot = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  spot(150, 92, 130, "rgba(255,205,150,0.95)"); // warm key window
  spot(400, 110, 110, "rgba(255,110,165,0.55)"); // pink rim window
  spot(290, 60, 90, "rgba(150,110,255,0.35)");
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
};
makeEnvironment();

// --------------------------------------------------------------------- lights
const keyLight = new THREE.DirectionalLight(0xffe2bb, 2.6);
keyLight.position.set(3.2, 4.6, 3.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -3;
keyLight.shadow.camera.right = 3;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -3;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 16;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.025;
keyLight.shadow.radius = 6;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xff7aa8, 1.5);
rimLight.position.set(-4.5, 2.6, -4);
scene.add(rimLight);

const violetFill = new THREE.DirectionalLight(0x8a5cff, 0.55);
violetFill.position.set(-2.5, 1, 4.5);
scene.add(violetFill);

scene.add(new THREE.HemisphereLight(0x4a3266, 0x0b0614, 0.5));

const heartLight = new THREE.PointLight(0xffb37a, 6, 0, 2);
heartLight.position.set(0, 1.6, 1.6);
scene.add(heartLight);

// -------------------------------------------------------------- canvas textures
const makeGlowTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};
const glowTexture = makeGlowTexture();

const makeHeartTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 40, 0, 220);
  g.addColorStop(0, "#ffd9a0");
  g.addColorStop(0.5, "#ff8fb5");
  g.addColorStop(1, "#ff4d7e");
  ctx.shadowColor = "rgba(255,120,170,0.9)";
  ctx.shadowBlur = 36;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(128, 224);
  ctx.bezierCurveTo(40, 150, 24, 96, 52, 62);
  ctx.bezierCurveTo(76, 34, 116, 40, 128, 72);
  ctx.bezierCurveTo(140, 40, 180, 34, 204, 62);
  ctx.bezierCurveTo(232, 96, 216, 150, 128, 224);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

// ------------------------------------------------------------ petal geometry
// Parametric petal surface. v runs base->tip (0..1), u runs edge->edge (-1..1).
// Longitudinal shape follows a circular arc with signed bend: negative bend
// curls the tip inward (bud heart), positive bend flops it outward (open petal).
const makePetalGeometry = ({
  length = 1,
  width = 0.6,
  bend = 0.8,
  cup = 0.22,
  ruffle = 0.05,
  keel = 0,
  phase = 0,
  tint = 1,
  segU = 16,
  segV = 26,
}) => {
  const positions = [];
  const along = [];
  const cross = [];
  const indices = [];
  const R = bend !== 0 ? length / bend : 0;
  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    const widthProfile = Math.pow(Math.sin(Math.PI * (0.055 + 0.875 * v)), 0.62);
    const tipTaper = 1 - smoothstep(0.82, 1, v) * 0.72;
    const arcY = bend !== 0 ? R * Math.sin(v * bend) : v * length;
    const arcZ = bend !== 0 ? -R * (1 - Math.cos(v * bend)) : 0;
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = (iu / segU) * 2 - 1;
      const edge = Math.abs(u);
      let x = u * (width / 2) * widthProfile * tipTaper;
      let z = arcZ;
      // Cupping: edges curl toward the petal's front face.
      z += cup * u * u * Math.sin(Math.PI * Math.min(1, v * 1.06)) * width * 0.55;
      // Midrib keel (leaves mostly): centre ridge pushed back.
      z -= keel * (1 - edge) * Math.sin(Math.PI * v) * length * 0.12;
      // Organic ruffle near the edges toward the tip.
      const ruffleZone = smoothstep(0.42, 1, v) * Math.pow(edge, 2.2);
      z += ruffle * Math.sin(u * 4.2 + phase + v * 2.6) * ruffleZone * width;
      z += ruffle * 0.55 * Math.sin(v * 11 + phase * 2) * smoothstep(0.6, 1, v) * width * 0.22;
      // Tip edges roll slightly backward.
      z -= 0.35 * Math.pow(edge, 3) * Math.pow(v, 3) * width * 0.3;
      positions.push(x, arcY, z);
      along.push(v);
      cross.push(u);
    }
  }
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * (segU + 1) + iu;
      const b = a + segU + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.userData = { along, cross, tint, phase };
  return geometry;
};

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();
const colorizePetal = (geometry, palette) => {
  const { along, cross, tint, phase } = geometry.userData;
  const colors = new Float32Array(along.length * 3);
  for (let i = 0; i < along.length; i += 1) {
    const v = along[i];
    const u = cross[i];
    const edge = Math.abs(u);
    tmpColor.copy(palette.base).lerp(palette.mid, smoothstep(0, 0.55, v));
    tmpColor.lerp(palette.tip, smoothstep(0.5, 1, v));
    // Pale, luminous petal edges.
    tmpColor2.copy(palette.edge).lerp(palette.tip, 0.4);
    tmpColor.lerp(tmpColor2, Math.pow(edge, 2) * smoothstep(0.3, 1, v) * 0.5);
    // Deep shade at the very base, soft centre vein, seeded micro-variation.
    let shade = 0.72 + 0.28 * smoothstep(0, 0.3, v);
    shade *= 1 - Math.exp(-u * u * 30) * 0.1;
    const jitter = 0.97 + 0.05 * Math.abs(Math.sin(i * 12.9898 + phase * 78.233));
    shade *= tint * jitter;
    colors[i * 3] = tmpColor.r * shade;
    colors[i * 3 + 1] = tmpColor.g * shade;
    colors[i * 3 + 2] = tmpColor.b * shade;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
};

const makePalette = (preset) => {
  const base = new THREE.Color(preset.base);
  const tip = new THREE.Color(preset.tip);
  return {
    base,
    mid: base.clone().lerp(tip, 0.55).multiplyScalar(1.12),
    tip,
    edge: tip.clone().lerp(new THREE.Color(0xffffff), 0.38),
  };
};

const petalMaterial = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  roughness: 0.48,
  metalness: 0,
  clearcoat: 0.3,
  clearcoatRoughness: 0.55,
  sheen: 1.0,
  sheenRoughness: 0.42,
  sheenColor: new THREE.Color(0xff9fc0),
  envMapIntensity: 0.45,
  side: THREE.DoubleSide,
});
const leafMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x2f7a44,
  roughness: 0.62,
  metalness: 0,
  clearcoat: 0.18,
  sheen: 0.4,
  sheenColor: new THREE.Color(0x9fe8b0),
  envMapIntensity: 0.35,
  side: THREE.DoubleSide,
});
const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x3d6b35, roughness: 0.78, envMapIntensity: 0.25 });

// ----------------------------------------------------------------- rose build
const roseGroup = new THREE.Group();
roseGroup.position.y = 0.55;
scene.add(roseGroup);

const petals = []; // { tilt, closedTilt, openTilt, start, span }
const petalGeometries = [];
const PETAL_COUNT = 48;
const GOLDEN_ANGLE = 2.399963229728653;

for (let i = 0; i < PETAL_COUNT; i += 1) {
  const rFrac = Math.sqrt((i + 0.5) / PETAL_COUNT); // 0 = innermost
  const angle = i * GOLDEN_ANGLE;
  const length = lerp(0.52, 1.28, Math.pow(rFrac, 0.75));
  const width = length * 0.66 * lerp(0.82, 1.04, rFrac);
  const geometry = makePetalGeometry({
    length,
    width,
    bend: lerp(-0.55, 1.6, Math.pow(rFrac, 1.1)),
    cup: lerp(0.34, 0.17, rFrac),
    ruffle: lerp(0.02, 0.075, rFrac),
    phase: rand() * Math.PI * 2,
    tint: 0.94 + rand() * 0.12,
    segU: 16,
    segV: 26,
  });
  petalGeometries.push(geometry);

  const holder = new THREE.Group();
  holder.rotation.y = angle;
  const radial = rFrac * 0.15;
  holder.position.set(Math.sin(angle) * radial, lerp(0.13, -0.05, rFrac), Math.cos(angle) * radial);
  const tilt = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, petalMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  tilt.add(mesh);
  holder.add(tilt);
  roseGroup.add(holder);

  petals.push({
    tilt,
    closedTilt: lerp(0.16, 0.62, rFrac),
    openTilt: lerp(0.48, 1.5, Math.pow(rFrac, 1.25)),
    // Outer petals lead the bloom; the heart opens last.
    start: lerp(0.52, 0.04, rFrac) + rand() * 0.05,
    span: 0.5,
  });
}

// Bud heart dome (mostly hidden; gives the centre body when closed).
const coreMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x6d0a24,
  roughness: 0.5,
  clearcoat: 0.4,
  sheen: 0.8,
  sheenColor: new THREE.Color(0xff8fb5),
  envMapIntensity: 0.4,
});
const core = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 20), coreMaterial);
core.scale.set(1, 1.45, 1);
core.position.y = 0.1;
core.castShadow = true;
roseGroup.add(core);

// Calyx cup under the bloom.
const calyxProfile = [
  new THREE.Vector2(0.02, -0.34),
  new THREE.Vector2(0.1, -0.28),
  new THREE.Vector2(0.17, -0.17),
  new THREE.Vector2(0.2, -0.05),
  new THREE.Vector2(0.17, 0.03),
];
const calyx = new THREE.Mesh(new THREE.LatheGeometry(calyxProfile, 28), leafMaterial);
calyx.position.y = -0.08;
calyx.castShadow = true;
roseGroup.add(calyx);

// Sepals: narrow green petals that droop down as the bloom opens.
const sepals = [];
const sepalGeometry = makePetalGeometry({
  length: 0.58, width: 0.2, bend: 1.5, cup: 0.3, ruffle: 0.05, keel: 0.5, tint: 1, segU: 10, segV: 18,
});
for (let i = 0; i < 6; i += 1) {
  const angle = (i / 6) * Math.PI * 2 + 0.4;
  const holder = new THREE.Group();
  holder.rotation.y = angle;
  holder.position.set(Math.sin(angle) * 0.08, -0.16, Math.cos(angle) * 0.08);
  const tilt = new THREE.Group();
  const mesh = new THREE.Mesh(sepalGeometry, leafMaterial);
  mesh.castShadow = true;
  tilt.add(mesh);
  holder.add(tilt);
  roseGroup.add(holder);
  sepals.push({ tilt, start: 0.06 + i * 0.015, span: 0.5 });
}

// Stem, thorns, leaves.
const stemCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, -0.28, 0),
  new THREE.Vector3(0.05, -1.25, 0.02),
  new THREE.Vector3(-0.05, -2.3, 0.04),
  new THREE.Vector3(0.1, -3.35, 0.1),
]);
const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 48, 0.042, 10), stemMaterial);
stem.castShadow = true;
roseGroup.add(stem);

const leafGeometry = makePetalGeometry({
  length: 0.95, width: 0.4, bend: 1.15, cup: 0.38, keel: 0.85, ruffle: 0.06, tint: 1, segU: 14, segV: 22,
});
const leafSpots = [
  { t: 0.34, yaw: 0.8, droop: 1.15 },
  { t: 0.55, yaw: 2.9, droop: 1.3 },
  { t: 0.74, yaw: 5.1, droop: 1.05 },
  { t: 0.62, yaw: 4.0, droop: 1.45 },
];
for (const spot of leafSpots) {
  const point = stemCurve.getPoint(spot.t);
  const holder = new THREE.Group();
  holder.position.copy(point);
  holder.rotation.y = spot.yaw;
  const tilt = new THREE.Group();
  tilt.rotation.x = spot.droop;
  const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
  leaf.castShadow = true;
  tilt.add(leaf);
  holder.add(tilt);
  roseGroup.add(holder);
}

const thornMaterial = new THREE.MeshStandardMaterial({ color: 0x74502e, roughness: 0.65 });
for (const [t, yaw] of [[0.28, 0.6], [0.47, 2.4], [0.68, 4.4], [0.85, 1.4]]) {
  const point = stemCurve.getPoint(t);
  const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 10), thornMaterial);
  thorn.position.set(point.x + Math.sin(yaw) * 0.07, point.y, point.z + Math.cos(yaw) * 0.07);
  thorn.rotation.set(Math.cos(yaw) * 0.9, 0, -Math.sin(yaw) * 0.9);
  thorn.castShadow = true;
  roseGroup.add(thorn);
}

// Ground: soft warm pool of light + shadow catcher.
const groundGlow = new THREE.Mesh(
  new THREE.CircleGeometry(2.5, 48),
  new THREE.MeshBasicMaterial({ map: glowTexture, color: 0xff5c86, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })
);
groundGlow.rotation.x = -Math.PI / 2;
groundGlow.position.y = -2.79;
scene.add(groundGlow);

const shadowCatcher = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.ShadowMaterial({ opacity: 0.34 })
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = -2.8;
shadowCatcher.receiveShadow = true;
scene.add(shadowCatcher);

// ------------------------------------------------------------- golden dust
const DUST_COUNT = 320;
const dustPositions = new Float32Array(DUST_COUNT * 3);
const dustColors = new Float32Array(DUST_COUNT * 3);
const dustGold = new THREE.Color(0xffd98a);
const dustRose = new THREE.Color(0xff9fb8);
for (let i = 0; i < DUST_COUNT; i += 1) {
  const a = rand() * Math.PI * 2;
  const r = 1.1 + Math.pow(rand(), 0.7) * 4.4;
  dustPositions[i * 3] = Math.cos(a) * r;
  dustPositions[i * 3 + 1] = -2.4 + rand() * 5.4;
  dustPositions[i * 3 + 2] = Math.sin(a) * r;
  const c = rand() < 0.62 ? dustGold : dustRose;
  dustColors[i * 3] = c.r;
  dustColors[i * 3 + 1] = c.g;
  dustColors[i * 3 + 2] = c.b;
}
const dustGeometry = new THREE.BufferGeometry();
dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
dustGeometry.setAttribute("color", new THREE.BufferAttribute(dustColors, 3));
const dustMaterial = new THREE.PointsMaterial({
  size: 0.05,
  map: glowTexture,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  sizeAttenuation: true,
});
const dust = new THREE.Points(dustGeometry, dustMaterial);
scene.add(dust);

// ------------------------------------------------------------- falling petals
const fallingGeometry = makePetalGeometry({
  length: 0.36, width: 0.24, bend: 1.1, cup: 0.4, ruffle: 0.06, tint: 1, segU: 10, segV: 14,
});
const fallers = [];
const FALLER_COUNT = 22;
for (let i = 0; i < FALLER_COUNT; i += 1) {
  const mesh = new THREE.Mesh(fallingGeometry, petalMaterial);
  mesh.castShadow = false;
  scene.add(mesh);
  fallers.push({
    mesh,
    angle: rand() * Math.PI * 2,
    radius: 0.35 + rand() * 1.15,
    cycle: 8 + rand() * 3.5,
    offset: rand() * 12,
    swayFreq: 1.1 + rand() * 1.3,
    swayAmp: 0.22 + rand() * 0.3,
    rotSpeed: new THREE.Vector3(0.6 + rand(), 0.4 + rand() * 0.8, 0.5 + rand()),
    scale: 0.8 + rand() * 0.5,
  });
}

// Glowing heart accent (finale).
const heart = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: makeHeartTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
heart.position.set(1.08, 1.32, -0.5);
heart.scale.set(0.55, 0.55, 1);
scene.add(heart);

// -------------------------------------------------------------------- colours
const presets = CONFIG.colors?.presets || {};
const defaultPreset = presets[CONFIG.colors?.default] || presets.crimson || { base: "#7a0e26", tip: "#f03a5e" };
const applyPreset = (preset) => {
  const palette = makePalette(preset);
  for (const geo of petalGeometries) colorizePetal(geo, palette);
  colorizePetal(fallingGeometry, palette);
  coreMaterial.color.copy(palette.base).multiplyScalar(1.15);
  groundGlow.material.color.copy(palette.tip);
  petalMaterial.sheenColor.copy(palette.edge);
};
applyPreset(defaultPreset);

// ------------------------------------------------------- in-scene text plane
// Name, message, signature, watermark and the black fades are drawn here, in
// the WebGL output itself — captured by canvas recording, never HTML overlay.
const hudCanvas = document.createElement("canvas");
hudCanvas.width = 1024;
hudCanvas.height = 576;
const hudCtx = hudCanvas.getContext("2d");
let hudTexture = new THREE.CanvasTexture(hudCanvas);
hudTexture.colorSpace = THREE.SRGBColorSpace;
const hud = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: hudTexture, transparent: true, depthTest: false, depthWrite: false, fog: false })
);
hud.renderOrder = 999;
hud.position.z = -3.2;
camera.add(hud);
let lastHudT = -1;

// Locally bundled display serif (see style.css @font-face + fonts/OFL.txt).
const HUD_FONT = `'Eternal Rose Display', Georgia, 'Times New Roman', serif`;
// Stage size in CSS px, maintained by resize(); portrait HUD layout is
// authored in display pixels and converted to canvas px by a uniform scale.
let viewW = 1024;
let viewH = 576;
// Fraction of frame height where the top text block ends; the finale camera
// framing (applyTimeline) keeps the bloom below this block at any aspect.
let hudTopBlockBottom = 0.46;
const BLOOM_TOP_Y = 1.72;
if (document.fonts?.load) {
  Promise.all([
    document.fonts.load(`600 32px 'Eternal Rose Display'`),
    document.fonts.load(`500 20px 'Eternal Rose Display'`),
    document.fonts.load(`italic 500 20px 'Eternal Rose Display'`),
  ])
    .then(() => { lastHudT = -1; })
    .catch(() => { /* fall back to Georgia */ });
}

const wrapText = (ctx, text, maxWidth) => {
  const lines = [];
  let line = "";
  const flush = () => {
    if (line) { lines.push(line); line = ""; }
  };
  for (const rawWord of String(text).split(/\s+/).filter(Boolean)) {
    let word = rawWord;
    // Break oversized single words (long names/messages) by character.
    while (ctx.measureText(word).width > maxWidth) {
      let cut = word.length;
      while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > maxWidth) cut -= 1;
      flush();
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  flush();
  return lines;
};

// Shrink a single-line font size until the text fits maxWidth (or minSize).
const fitFontSize = (ctx, text, fontForSize, startSize, maxWidth, minSize) => {
  let size = startSize;
  ctx.font = fontForSize(size);
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size = Math.max(minSize, size * 0.92);
    ctx.font = fontForSize(size);
  }
  return size;
};

const drawHud = (t) => {
  const W = hudCanvas.width;
  const H = hudCanvas.height;
  hudCtx.clearRect(0, 0, W, H);

  const nameAlpha = smoothstep(16, 18, t);
  const msgAlpha = smoothstep(18.2, 20.4, t);
  const senderAlpha = smoothstep(19.6, 21.4, t);
  const fadeOut = 1 - smoothstep(26.4, 28, t);
  const nameA = nameAlpha * fadeOut;
  const msgA = msgAlpha * fadeOut;
  const senderA = senderAlpha * fadeOut;
  const u = W / 1024; // layout unit for landscape (existing desktop proportions)
  const portrait = W < H;
  // Portrait layout is authored in display (CSS) pixels and converted to
  // canvas pixels with one uniform scale, so glyphs keep natural proportions
  // and line spacing stays tied to font size instead of frame height.
  const s = W / Math.max(1, viewW);
  const css = (v) => v * s;
  const clampCss = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  hudCtx.textAlign = "center";
  hudTopBlockBottom = portrait ? 0.2 : 0.3;

  // Shared layout anchors (canvas px).
  const recipientCss = clampCss(viewW * 0.09, 28, 36);
  const nameBaseY = portrait ? css(viewH * 0.115) : H * 0.165;
  const dividerY = portrait ? nameBaseY + css(recipientCss) * 0.58 : H * 0.212;

  if (nameA > 0.01) {
    hudCtx.save();
    hudCtx.globalAlpha = nameA;
    try { hudCtx.letterSpacing = portrait ? `${Math.round(css(1))}px` : "3px"; } catch { /* older canvas */ }
    let nameSize;
    let grad;
    if (portrait) {
      nameSize = fitFontSize(hudCtx, `For ${recipientName}`, (sz) => `600 ${sz}px ${HUD_FONT}`, css(recipientCss), W * 0.88, css(21));
      grad = hudCtx.createLinearGradient(0, nameBaseY - nameSize * 1.05, 0, nameBaseY + nameSize * 0.25);
    } else {
      nameSize = fitFontSize(hudCtx, `For ${recipientName}`, (sz) => `600 ${sz}px ${HUD_FONT}`, 84 * u, W * 0.88, 40 * u);
      grad = hudCtx.createLinearGradient(0, H * 0.1, 0, H * 0.23);
    }
    grad.addColorStop(0, "#fbeecd");
    grad.addColorStop(0.55, "#f3d9a4");
    grad.addColorStop(1, "#d9a94f");
    hudCtx.font = `600 ${nameSize}px ${HUD_FONT}`;
    hudCtx.shadowColor = "rgba(0,0,0,0.55)";
    hudCtx.shadowBlur = portrait ? css(8) : 18;
    hudCtx.fillStyle = grad;
    hudCtx.fillText(`For ${recipientName}`, W / 2, nameBaseY);
    hudCtx.restore();

    // Ornamental divider under the name.
    hudCtx.save();
    hudCtx.globalAlpha = nameA * 0.85;
    hudCtx.strokeStyle = "#f3d9a4";
    hudCtx.lineWidth = portrait ? Math.max(1, css(1.2)) : 2;
    const halfDiv = portrait ? css(viewW * 0.16) : 170 * u;
    const diamond = portrait ? css(10) : 14;
    hudCtx.beginPath();
    hudCtx.moveTo(W / 2 - halfDiv, dividerY);
    hudCtx.lineTo(W / 2 - diamond * 1.8, dividerY);
    hudCtx.moveTo(W / 2 + diamond * 1.8, dividerY);
    hudCtx.lineTo(W / 2 + halfDiv, dividerY);
    hudCtx.stroke();
    hudCtx.translate(W / 2, dividerY);
    hudCtx.rotate(Math.PI / 4);
    hudCtx.fillStyle = "#f3d9a4";
    hudCtx.fillRect(-diamond / 2, -diamond / 2, diamond, diamond);
    hudCtx.restore();
  }

  // Message layout: wrap first, then shrink until the line budget fits.
  const layoutMessage = () => {
    if (portrait) {
      let size = css(clampCss(viewW * 0.046, 16, 20));
      const minSize = css(13);
      let lines = [];
      for (let attempt = 0; attempt < 10; attempt += 1) {
        hudCtx.font = `italic 500 ${size}px ${HUD_FONT}`;
        lines = wrapText(hudCtx, messageText, W * 0.86);
        if (lines.length <= 5 || size <= minSize) break;
        size = Math.max(minSize, size * 0.92);
      }
      return { lines, size, lh: size * 1.45 };
    }
    let size = 43 * u;
    const minSize = 20 * u;
    let lines = [];
    for (let attempt = 0; attempt < 10; attempt += 1) {
      hudCtx.font = `italic 500 ${size}px ${HUD_FONT}`;
      lines = wrapText(hudCtx, messageText, W * 0.72);
      if (lines.length <= 4 || size <= minSize) break;
      size = Math.max(minSize, size * 0.9);
    }
    return { lines, size, lh: H * 0.072 };
  };

  let msgLines = [];
  let msgLH = 0;
  let lastTopBaseline = dividerY;
  if (msgA > 0.01 || senderA > 0.01) {
    const layout = layoutMessage();
    msgLines = layout.lines;
    msgLH = layout.lh;
    const msgFirstY = portrait ? dividerY + css(clampCss(viewW * 0.046, 16, 20)) * 1.85 : H * 0.292;
    if (msgLines.length) lastTopBaseline = msgFirstY + (msgLines.length - 1) * msgLH;

    if (msgA > 0.01) {
      hudCtx.save();
      hudCtx.globalAlpha = msgA;
      hudCtx.font = `italic 500 ${layout.size}px ${HUD_FONT}`;
      hudCtx.fillStyle = "#f9ecf3";
      hudCtx.shadowColor = "rgba(0,0,0,0.6)";
      hudCtx.shadowBlur = portrait ? css(6) : 14;
      msgLines.forEach((line, i) => {
        hudCtx.fillText(line, W / 2, msgFirstY + i * msgLH);
      });
      hudCtx.restore();
    }

    if (senderA > 0.01) {
      hudCtx.save();
      hudCtx.globalAlpha = senderA * 0.95;
      hudCtx.shadowColor = "rgba(0,0,0,0.6)";
      if (portrait) {
        // Mobile composition: signature sits below the rose in its own safe
        // area, clear of the bloom and of the bottom control pill.
        const senderCss = clampCss(viewW * 0.041, 14, 18);
        const senderSize = fitFontSize(hudCtx, `— ${senderName}`, (sz) => `500 ${sz}px ${HUD_FONT}`, css(senderCss), W * 0.82, css(11.5));
        const senderBase = css(viewH * 0.805);
        const miniDivY = senderBase - senderSize * 1.6;
        const miniHalf = css(viewW * 0.13);
        hudCtx.strokeStyle = "#f3d9a4";
        hudCtx.lineWidth = Math.max(1, css(1.2));
        hudCtx.shadowBlur = 0;
        hudCtx.beginPath();
        hudCtx.moveTo(W / 2 - miniHalf, miniDivY);
        hudCtx.lineTo(W / 2 + miniHalf, miniDivY);
        hudCtx.stroke();
        hudCtx.font = `500 ${senderSize}px ${HUD_FONT}`;
        hudCtx.fillStyle = "#f3d9a4";
        hudCtx.shadowBlur = css(6);
        hudCtx.fillText(`— ${senderName}`, W / 2, senderBase);
        hudTopBlockBottom = lastTopBaseline / H;
      } else {
        const senderSize = fitFontSize(hudCtx, `— ${senderName}`, (sz) => `500 ${sz}px ${HUD_FONT}`, 38 * u, W * 0.8, 20 * u);
        const senderBase = lastTopBaseline + msgLH + H * 0.016;
        hudCtx.font = `500 ${senderSize}px ${HUD_FONT}`;
        hudCtx.fillStyle = "#f3d9a4";
        hudCtx.shadowBlur = 12;
        hudCtx.fillText(`— ${senderName}`, W / 2, senderBase);
        hudTopBlockBottom = senderBase / H;
      }
      hudCtx.restore();
    } else if (msgLines.length) {
      hudTopBlockBottom = lastTopBaseline / H;
    }
  }

  if (showWatermark) {
    hudCtx.save();
    hudCtx.globalAlpha = 0.42;
    hudCtx.textAlign = "right";
    if (portrait) {
      try { hudCtx.letterSpacing = `${Math.round(css(2))}px`; } catch { /* older canvas */ }
      hudCtx.font = `500 ${css(11)}px ${HUD_FONT}`;
      hudCtx.fillStyle = "#f3d9a4";
      hudCtx.fillText("CREATIVE LAB", W - css(14), H - css(16));
    } else {
      try { hudCtx.letterSpacing = "5px"; } catch { /* older canvas */ }
      hudCtx.font = `500 ${24 * u}px ${HUD_FONT}`;
      hudCtx.fillStyle = "#f3d9a4";
      hudCtx.fillText("CREATIVE LAB", W - 34 * u, H - 30 * u);
    }
    hudCtx.restore();
  }

  // Black fades (open + loop seam), drawn over everything including text.
  const black = Math.min(1, 1 - smoothstep(0, 2.5, t) + smoothstep(26.8, 28, t));
  if (black > 0.01) {
    hudCtx.fillStyle = `rgba(0,0,0,${black})`;
    hudCtx.fillRect(0, 0, W, H);
  }
  hudTexture.needsUpdate = true;
};

// ------------------------------------------------------------- camera timeline
const CAMERA_KEYS = [
  // t, azimuth°, elevation°, radius, targetY, fov
  { t: 0, az: -38, el: 20, r: 8.4, ty: 0.0, fov: 40 },
  { t: 2.5, az: -16, el: 16, r: 6.3, ty: 0.15, fov: 40 },
  { t: 6, az: 8, el: 30, r: 5.0, ty: 0.42, fov: 41 },
  { t: 10, az: 30, el: 28, r: 4.4, ty: 0.45, fov: 41 },
  { t: 14, az: 52, el: 24, r: 4.0, ty: 0.4, fov: 42 },
  { t: 18, az: 36, el: 26, r: 4.4, ty: 0.35, fov: 42 },
  { t: 22, az: 13, el: 23, r: 6.4, ty: 1.1, fov: 41 },
  { t: 26, az: 19, el: 25, r: 6.8, ty: 1.15, fov: 41 },
  { t: 28, az: 19, el: 25, r: 6.8, ty: 1.15, fov: 41 },
];
const sampleCamera = (t) => {
  let a = CAMERA_KEYS[0];
  let b = CAMERA_KEYS[CAMERA_KEYS.length - 1];
  for (let i = 0; i < CAMERA_KEYS.length - 1; i += 1) {
    if (t >= CAMERA_KEYS[i].t && t <= CAMERA_KEYS[i + 1].t) {
      a = CAMERA_KEYS[i];
      b = CAMERA_KEYS[i + 1];
      break;
    }
  }
  const k = smoothstep(a.t, b.t, t);
  return {
    az: THREE.MathUtils.degToRad(lerp(a.az, b.az, k)),
    el: THREE.MathUtils.degToRad(lerp(a.el, b.el, k)),
    r: lerp(a.r, b.r, k),
    ty: lerp(a.ty, b.ty, k),
    fov: lerp(a.fov, b.fov, k),
  };
};

// --------------------------------------------------------------- timeline core
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const applyTimeline = (t) => {
  // Bloom: outer petals first, heart last.
  const bloom = smoothstep(6, 17, t);
  for (const p of petals) {
    const local = easeInOut(clamp01((bloom - p.start) / p.span));
    p.tilt.rotation.x = lerp(p.closedTilt, p.openTilt, local);
  }
  for (const s of sepals) {
    const local = easeInOut(clamp01((bloom - s.start) / s.span));
    s.tilt.rotation.x = lerp(0.45, 2.35, local);
  }
  const coreScale = 1 - bloom * 0.3;
  core.scale.set(coreScale, 1.45 * coreScale, coreScale);

  // Gentle living sway (deterministic in t).
  roseGroup.rotation.z = Math.sin(t * 0.5) * 0.014;
  roseGroup.rotation.x = Math.cos(t * 0.42) * 0.01;
  roseGroup.position.y = 0.55 + Math.sin(t * 0.8) * 0.025;

  // Golden dust: fade in early, slow rotation, soft twinkle.
  const dustFade = smoothstep(0.4, 3, t);
  dustMaterial.opacity = dustFade * 0.8 * (0.85 + 0.15 * Math.sin(t * 1.25));
  dust.rotation.y = t * 0.018;

  // Falling petals join from mid-bloom onward.
  const rainIn = smoothstep(13.5, 16, t);
  for (const f of fallers) {
    const age = (t + f.offset) % f.cycle;
    const life = age / f.cycle;
    const env = rainIn * smoothstep(0, 0.12, life) * (1 - smoothstep(0.88, 1, life));
    const s = f.scale * Math.max(0.0001, env);
    f.mesh.scale.set(s, s, s);
    f.mesh.position.set(
      Math.cos(f.angle) * f.radius + Math.sin(age * f.swayFreq) * f.swayAmp,
      1.7 - life * 4.5,
      Math.sin(f.angle) * f.radius + Math.cos(age * f.swayFreq * 0.83) * f.swayAmp * 0.7
    );
    f.mesh.rotation.set(age * f.rotSpeed.x, age * f.rotSpeed.y, age * f.rotSpeed.z);
    f.mesh.visible = env > 0.02;
  }

  // Heart glow finale.
  const heartEnv = smoothstep(19, 20.5, t) * (1 - smoothstep(25, 26.6, t));
  heart.material.opacity = heartEnv * 0.85;
  const pulse = 1 + Math.sin(t * 3.1) * 0.07;
  heart.scale.set(0.55 * pulse, 0.55 * pulse, 1);
  heartLight.intensity = 5 + heartEnv * 9 * (0.85 + 0.15 * Math.sin(t * 3.1));

  // Camera path (+ portrait dolly-out so the composition fits phones).
  const aspect = camera.aspect || 1;
  const portraitScale = aspect < 1 ? Math.min(2.4, 1.55 / aspect) : 1;
  const ck = sampleCamera(t);
  // Finale framing: settle so the top of the bloom sits just below the
  // top text block (measured by drawHud) at any aspect — the name/message
  // block therefore never overlaps the rose, on desktop or mobile.
  const finaleBlend = smoothstep(17, 21, t);
  const portraitDolly = aspect < 1 ? lerp(1, 1.22, finaleBlend) : 1;
  const wideFinaleScale = aspect >= 1 ? (aspect >= 1.5 ? 1.32 : 1.18) : 1;
  const wideDolly = lerp(1, wideFinaleScale, finaleBlend);
  const r = ck.r * portraitScale * portraitDolly * wideDolly;
  const halfH = r * Math.tan(THREE.MathUtils.degToRad(ck.fov / 2));
  const desiredTop = aspect < 1
    ? Math.min(0.5, Math.max(0.3, hudTopBlockBottom + 0.085))
    : Math.min(0.7, Math.max(0.58, hudTopBlockBottom + 0.06));
  const finaleTargetY = BLOOM_TOP_Y - (0.5 - desiredTop) * 2 * halfH;
  const blendedTy = lerp(ck.ty, finaleTargetY - 0.12, finaleBlend);
  const target = new THREE.Vector3(0, 0.12 + blendedTy, 0);

  // Smooth mouse tracking for subtle parallax
  mouseX += (targetMouseX - mouseX) * 0.05;
  mouseY += (targetMouseY - mouseY) * 0.05;
  const parallaxStrength = isMouseInside ? 0.35 : 0;
  const mouseOffsetX = mouseX * parallaxStrength;
  const mouseOffsetY = -mouseY * parallaxStrength * 0.5;

  camera.position.set(
    target.x + r * Math.cos(ck.el) * Math.sin(ck.az) + mouseOffsetX,
    target.y + r * Math.sin(ck.el) + mouseOffsetY,
    target.z + r * Math.cos(ck.el) * Math.cos(ck.az)
  );
  camera.lookAt(target);
  if (Math.abs(camera.fov - ck.fov) > 0.01) {
    camera.fov = ck.fov;
    camera.updateProjectionMatrix();
    syncHudScale();
  }
};

// ---------------------------------------------------------------------- resize
const syncHudScale = () => {
  // Size the camera-attached HUD plane to the frustum at its depth.
  const dist = 3.2;
  const hh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  hud.scale.set(hh * (camera.aspect || 1), hh, 1);
};
const resize = () => {
  const w = stage.clientWidth || window.innerWidth;
  const h = stage.clientHeight || window.innerHeight;
  viewW = w;
  viewH = h;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  syncHudScale();
  // Match the HUD canvas aspect to the viewport so text never distorts.
  const aspect = camera.aspect || 1;
  let targetW;
  let targetH;
  if (aspect >= 1) {
    targetW = 1280;
    targetH = Math.min(1280, Math.max(360, Math.round(1280 / aspect)));
  } else {
    // Portrait canvas runs at a higher resolution so text stays sharp on
    // retina phone displays; layout converts from CSS px, so sizes hold.
    targetH = 1600;
    targetW = Math.min(1600, Math.max(360, Math.round(1600 * aspect)));
  }
  if (hudCanvas.width !== targetW || hudCanvas.height !== targetH) {
    hudCanvas.width = targetW;
    hudCanvas.height = targetH;
    hudTexture.dispose();
    hudTexture = new THREE.CanvasTexture(hudCanvas);
    hudTexture.colorSpace = THREE.SRGBColorSpace;
    hud.material.map = hudTexture;
    hud.material.needsUpdate = true;
    lastHudT = -1;
  }
};
new ResizeObserver(resize).observe(stage);
window.addEventListener("resize", resize);
resize();

  // ------------------------------------------------------------------- transport
let simTime = Number(params.get("t") || 0);
let playing = params.get("paused") !== "1";
// Disable reduced-motion auto-pause for embed/preview context
// The parent page controls playback explicitly via postMessage
if (reducedMotion && !params.has("t") && window.self === window.top) {
  // Reduced motion: open paused on the final bloomed scene (only for direct visits)
  simTime = 25;
  playing = false;
}

// Mouse parallax state (updated via postMessage from parent)
let targetMouseX = 0;
let targetMouseY = 0;
let mouseX = 0;
let mouseY = 0;
let isMouseInside = false;

if (params.get("chrome") === "0") {
  document.querySelector(".controls")?.remove();
}
const playBtn = document.getElementById("btn-playpause");
const iconPlay = document.getElementById("icon-play");
const iconPause = document.getElementById("icon-pause");
const syncTransportIcon = () => {
  if (!playBtn || !iconPlay || !iconPause) return;
  iconPlay.hidden = playing;
  iconPause.hidden = !playing;
  playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
};
const setPlaying = (next) => {
  playing = next;
  syncTransportIcon();
};
playBtn?.addEventListener("click", () => setPlaying(!playing));
document.getElementById("btn-replay")?.addEventListener("click", () => {
  simTime = 0;
  setPlaying(true);
});
document.getElementById("btn-fullscreen")?.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch { /* fullscreen unavailable (e.g. sandboxed embed) */ }
});
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    setPlaying(!playing);
  }
});
syncTransportIcon();

// Small embedder/test API.
window.__ER__ = {
  duration: DURATION,
  play: () => setPlaying(true),
  pause: () => setPlaying(false),
  seek: (t) => { simTime = Math.max(0, Number(t) || 0); },
  getTime: () => simTime % DURATION,
  isPlaying: () => playing,
  getPersonalization: () => ({ recipientName, senderName, message: messageText, colorPreset: selectedColorPreset }),
  customize: (data) => {
    if (data?.recipientName) recipientName = String(data.recipientName).slice(0, 40);
    if (data?.senderName) senderName = String(data.senderName).slice(0, 40);
    if (data?.message) messageText = String(data.message).slice(0, 220);
    if (data?.colorPreset && CONFIG.colors?.presets?.[data.colorPreset]) {
      selectedColorPreset = data.colorPreset;
      applyPreset(CONFIG.colors.presets[data.colorPreset]);
    }
    drawHud(simTime % DURATION);
  },
};

// Message handler for parent page customization
const VALID_ORIGIN = window.location.origin;
let previewSessionId = null;
let previewMuted = false;
const isTrustedSender = (event) =>
  event.source === window.parent && event.origin === VALID_ORIGIN;

window.addEventListener("message", (event) => {
  if (!event.data || typeof event.data !== "object") return;
  if (!event.data.type || typeof event.data.type !== "string") return;
  if (!isTrustedSender(event)) return;

  if (event.data.type === "ETERNAL_ROSE_REQUEST_READY") {
    startReadyHandshake();
    return;
  }

  if (event.data.type === "ETERNAL_ROSE_PLAY") {
    setPlaying(true);
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_PAUSE") {
    setPlaying(false);
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_REPLAY") {
    simTime = 0;
    setPlaying(true);
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_SEEK") {
    if (event.data.sessionId) {
      if (previewSessionId && event.data.sessionId !== previewSessionId) return;
      previewSessionId = event.data.sessionId;
    }
    const t = Number(event.data.payload?.time);
    if (Number.isFinite(t)) simTime = Math.min(Math.max(0, t), DURATION);
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_MUTE") {
    previewMuted = event.data.payload?.muted !== false;
    return;
  }

  if (event.data.type === "ETERNAL_ROSE_MOUSE_MOVE") {
    if (event.data.payload && typeof event.data.payload.x === "number" && typeof event.data.payload.y === "number") {
      targetMouseX = Math.max(-1, Math.min(1, event.data.payload.x));
      targetMouseY = Math.max(-1, Math.min(1, event.data.payload.y));
      isMouseInside = true;
    }
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_MOUSE_LEAVE") {
    isMouseInside = false;
    return;
  }
  if (event.data.type === "ETERNAL_ROSE_MOUSE_ENTER") {
    isMouseInside = true;
    return;
  }

  if (event.data.type === "ETERNAL_ROSE_CUSTOMIZE") {
    if (!event.data.payload || typeof event.data.payload !== "object") return;
    if (!event.data.sessionId || typeof event.data.sessionId !== "string" || event.data.sessionId.length < 8) return;
    previewSessionId = event.data.sessionId;
    window.__ER__.customize(event.data.payload);
    stopReadyHandshake();
    window.parent.postMessage({
      type: "ETERNAL_ROSE_CUSTOMIZED",
      sessionId: previewSessionId,
      payload: { applied: true },
    }, "*");
  }
});

// ------------------------------------------------------------------- main loop
let lastStamp = performance.now();
let lastProgressPost = 0;
const postProgress = (now) => {
  if (!previewSessionId || now - lastProgressPost < 250) return;
  lastProgressPost = now;
    window.parent.postMessage(
      {
        type: "ETERNAL_ROSE_PROGRESS",
        sessionId: previewSessionId,
        payload: { time: simTime % DURATION, duration: DURATION, playing, muted: previewMuted },
      },
      "*"
    );
};
const tick = () => {
  requestAnimationFrame(tick);
  const now = performance.now();
  const dt = Math.min((now - lastStamp) / 1000, 0.1);
  lastStamp = now;
  if (playing && !document.hidden) simTime += dt;
  const t = simTime % DURATION;
  applyTimeline(t);
  if (Math.abs(t - lastHudT) > 0.033 || lastHudT < 0) {
    drawHud(t);
    lastHudT = t;
  }
  renderer.render(scene, camera);
  postProgress(now);
};
applyTimeline(simTime % DURATION);
drawHud(simTime % DURATION);
try {
  tick();
  const posterOverlay = document.getElementById("poster-overlay");
  if (posterOverlay) posterOverlay.classList.add("hidden");
} catch {
  const posterOverlay = document.getElementById("poster-overlay");
  if (posterOverlay) posterOverlay.classList.add("hidden");
}
let readyHandshakeTimer = null;
let readyHandshakeDeadline = null;
const stopReadyHandshake = () => {
  if (readyHandshakeTimer) clearInterval(readyHandshakeTimer);
  if (readyHandshakeDeadline) clearTimeout(readyHandshakeDeadline);
  readyHandshakeTimer = null;
  readyHandshakeDeadline = null;
};
const postReady = () => {
  if (!window.parent || window.parent === window) return;
  window.parent.postMessage({ type: "ETERNAL_ROSE_READY", payload: { duration: DURATION } }, "*");
};
const startReadyHandshake = () => {
  stopReadyHandshake();
  if (!window.parent || window.parent === window) return;
  postReady();
  readyHandshakeTimer = setInterval(postReady, 250);
  readyHandshakeDeadline = setTimeout(stopReadyHandshake, 10000);
};
startReadyHandshake();
