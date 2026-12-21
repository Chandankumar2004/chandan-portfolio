// Eternal Rose Animation Engine — shared by preview and high-quality export.
// This is the EXACT animation from the original preview, extracted for reuse.
// Do not modify the artistic appearance — only rendering resolution/quality.

import * as THREE from "three";

export const DURATION = 28;
export const PETAL_COUNT = 48;
export const DUST_COUNT = 320;
export const FALLER_COUNT = 22;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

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
      z += cup * u * u * Math.sin(Math.PI * Math.min(1, v * 1.06)) * width * 0.55;
      z -= keel * (1 - edge) * Math.sin(Math.PI * v) * length * 0.12;
      const ruffleZone = smoothstep(0.42, 1, v) * Math.pow(edge, 2.2);
      z += ruffle * Math.sin(u * 4.2 + phase + v * 2.6) * ruffleZone * width;
      z += ruffle * 0.55 * Math.sin(v * 11 + phase * 2) * smoothstep(0.6, 1, v) * width * 0.22;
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

const colorizePetal = (geometry, palette) => {
  const { along, cross, tint, phase } = geometry.userData;
  const colors = new Float32Array(along.length * 3);
  for (let i = 0; i < along.length; i += 1) {
    const v = along[i];
    const u = cross[i];
    const edge = Math.abs(u);
    tmpColor.copy(palette.base).lerp(palette.mid, smoothstep(0, 0.55, v));
    tmpColor.lerp(palette.tip, smoothstep(0.5, 1, v));
    tmpColor2.copy(palette.edge).lerp(palette.tip, 0.4);
    tmpColor.lerp(tmpColor2, Math.pow(edge, 2) * smoothstep(0.3, 1, v) * 0.5);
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

const CAMERA_KEYS = [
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

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export class EternalRoseAnimation {
  constructor(options = {}) {
    this.width = options.width || 1920;
    this.height = options.height || 1080;
    this.personalization = options.personalization || {};
    this.showWatermark = options.showWatermark !== undefined ? options.showWatermark : false;
    this.preset = options.preset || { base: "#7a0e26", tip: "#f03a5e" };

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.canvas = null;

    // Animation state
    this.simTime = 0;
    this.playing = true;
    this.lastStamp = performance.now();
    this.lastHudT = -1;

    // Export state
    this.exporting = false;

    // Scene objects
    this.roseGroup = null;
    this.petals = [];
    this.petalGeometries = [];
    this.sepals = [];
    this.core = null;
    this.calyx = null;
    this.dust = null;
    this.dustMaterial = null;
    this.fallers = [];
    this.heart = null;
    this.heartLight = null;
    this.groundGlow = null;
    this.shadowCatcher = null;
    this.keyLight = null;
    this.rimLight = null;
    this.violetFill = null;
    this.hemisphereLight = null;
    this.hudCanvas = null;
    this.hudCtx = null;
    this.hudTexture = null;
    this.hud = null;
    this.hudFont = "'Eternal Rose Display', Georgia, 'Times New Roman', serif";
    this.viewW = this.width;
    this.viewH = this.height;
    this.hudTopBlockBottom = 0.46;
    this.BLOOM_TOP_Y = 1.72;

    // Mouse parallax
    this.targetMouseX = 0;
    this.targetMouseY = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.isMouseInside = false;

    // Personalization
    this.recipientName = String(this.personalization.recipientName || "My Love").slice(0, 40);
    this.senderName = String(this.personalization.senderName || "Chandan").slice(0, 40);
    this.messageText = String(
      this.personalization.message || "A rose that blooms forever, just like us."
    ).slice(0, 220);
    this.colorPreset = this.personalization.colorPreset || "crimson";

    this.init();
  }

  init() {
    this.createRenderer();
    this.createScene();
    this.createEnvironment();
    this.createLights();
    this.createRose();
    this.createParticles();
    this.createHUD();
    this.applyPreset(this.preset);
    this.resize();
  }

  createRenderer() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    // Keep canvas in DOM but visually hidden — must be visible (not display:none/visibility:hidden/opacity:0)
    // for captureStream() to produce frames. Use z-index and pointer-events to keep it out of the way.
    this.canvas.style.display = "block";
    this.canvas.style.position = "fixed";
    this.canvas.style.left = "0";
    this.canvas.style.top = "0";
    this.canvas.style.zIndex = "-1";
    this.canvas.style.pointerEvents = "none";
    document.body.appendChild(this.canvas);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });

    this.renderer.setSize(this.width, this.height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x050816, 1);
  }

  createScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050816, 0.035);

    this.camera = new THREE.PerspectiveCamera(40, this.width / this.height, 0.1, 100);
    this.scene.add(this.camera);
  }

  createEnvironment() {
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
    spot(150, 92, 130, "rgba(255,205,150,0.95)");
    spot(400, 110, 110, "rgba(255,110,165,0.55)");
    spot(290, 60, 90, "rgba(150,110,255,0.35)");
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
  }

  createLights() {
    this.keyLight = new THREE.DirectionalLight(0xffe2bb, 2.6);
    this.keyLight.position.set(3.2, 4.6, 3.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -3;
    this.keyLight.shadow.camera.right = 3;
    this.keyLight.shadow.camera.top = 4;
    this.keyLight.shadow.camera.bottom = -3;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 16;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 6;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xff7aa8, 1.5);
    this.rimLight.position.set(-4.5, 2.6, -4);
    this.scene.add(this.rimLight);

    this.violetFill = new THREE.DirectionalLight(0x8a5cff, 0.55);
    this.violetFill.position.set(-2.5, 1, 4.5);
    this.scene.add(this.violetFill);

    this.hemisphereLight = new THREE.HemisphereLight(0x4a3266, 0x0b0614, 0.5);
    this.scene.add(this.hemisphereLight);

    this.heartLight = new THREE.PointLight(0xffb37a, 6, 0, 2);
    this.heartLight.position.set(0, 1.6, 1.6);
    this.scene.add(this.heartLight);
  }

  createRose() {
    this.roseGroup = new THREE.Group();
    this.roseGroup.position.y = 0.55;
    this.scene.add(this.roseGroup);

    this.glowTexture = makeGlowTexture();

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

    const GOLDEN_ANGLE = 2.399963229728653;

    for (let i = 0; i < PETAL_COUNT; i += 1) {
      const rFrac = Math.sqrt((i + 0.5) / PETAL_COUNT);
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
      this.petalGeometries.push(geometry);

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
      this.roseGroup.add(holder);

      this.petals.push({
        tilt,
        closedTilt: lerp(0.16, 0.62, rFrac),
        openTilt: lerp(0.48, 1.5, Math.pow(rFrac, 1.25)),
        start: lerp(0.52, 0.04, rFrac) + rand() * 0.05,
        span: 0.5,
      });
    }

    const coreMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x6d0a24,
      roughness: 0.5,
      clearcoat: 0.4,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xff8fb5),
      envMapIntensity: 0.4,
    });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 20), coreMaterial);
    this.core.scale.set(1, 1.45, 1);
    this.core.position.y = 0.1;
    this.core.castShadow = true;
    this.roseGroup.add(this.core);

    const calyxProfile = [
      new THREE.Vector2(0.02, -0.34),
      new THREE.Vector2(0.1, -0.28),
      new THREE.Vector2(0.17, -0.17),
      new THREE.Vector2(0.2, -0.05),
      new THREE.Vector2(0.17, 0.03),
    ];
    this.calyx = new THREE.Mesh(new THREE.LatheGeometry(calyxProfile, 28), leafMaterial);
    this.calyx.position.y = -0.08;
    this.calyx.castShadow = true;
    this.roseGroup.add(this.calyx);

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
      this.roseGroup.add(holder);
      this.sepals.push({ tilt, start: 0.06 + i * 0.015, span: 0.5 });
    }

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.28, 0),
      new THREE.Vector3(0.05, -1.25, 0.02),
      new THREE.Vector3(-0.05, -2.3, 0.04),
      new THREE.Vector3(0.1, -3.35, 0.1),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 48, 0.042, 10), stemMaterial);
    stem.castShadow = true;
    this.roseGroup.add(stem);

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
      this.roseGroup.add(holder);
    }

    const thornMaterial = new THREE.MeshStandardMaterial({ color: 0x74502e, roughness: 0.65 });
    for (const [t, yaw] of [[0.28, 0.6], [0.47, 2.4], [0.68, 4.4], [0.85, 1.4]]) {
      const point = stemCurve.getPoint(t);
      const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 10), thornMaterial);
      thorn.position.set(point.x + Math.sin(yaw) * 0.07, point.y, point.z + Math.cos(yaw) * 0.07);
      thorn.rotation.set(Math.cos(yaw) * 0.9, 0, -Math.sin(yaw) * 0.9);
      thorn.castShadow = true;
      this.roseGroup.add(thorn);
    }

    this.groundGlow = new THREE.Mesh(
      new THREE.CircleGeometry(2.5, 48),
      new THREE.MeshBasicMaterial({ map: this.glowTexture, color: 0xff5c86, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.groundGlow.rotation.x = -Math.PI / 2;
    this.groundGlow.position.y = -2.79;
    this.scene.add(this.groundGlow);

    this.shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.34 })
    );
    this.shadowCatcher.rotation.x = -Math.PI / 2;
    this.shadowCatcher.position.y = -2.8;
    this.shadowCatcher.receiveShadow = true;
    this.scene.add(this.shadowCatcher);
  }

  createParticles() {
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
    this.dustMaterial = new THREE.PointsMaterial({
      size: 0.05,
      map: this.glowTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(dustGeometry, this.dustMaterial);
    this.scene.add(this.dust);

    const fallingGeometry = makePetalGeometry({
      length: 0.36, width: 0.24, bend: 1.1, cup: 0.4, ruffle: 0.06, tint: 1, segU: 10, segV: 14,
    });
    const fallingMaterial = new THREE.MeshPhysicalMaterial({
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
    for (let i = 0; i < FALLER_COUNT; i += 1) {
      const mesh = new THREE.Mesh(fallingGeometry, fallingMaterial);
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.fallers.push({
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

    this.heart = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeHeartTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.heart.position.set(1.08, 1.32, -0.5);
    this.heart.scale.set(0.55, 0.55, 1);
    this.scene.add(this.heart);
  }

  createHUD() {
    this.hudCanvas = document.createElement("canvas");
    this.hudCanvas.width = 1024;
    this.hudCanvas.height = 576;
    this.hudCtx = this.hudCanvas.getContext("2d");
    this.hudTexture = new THREE.CanvasTexture(this.hudCanvas);
    this.hudTexture.colorSpace = THREE.SRGBColorSpace;
    this.hud = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.hudTexture, transparent: true, depthTest: false, depthWrite: false, fog: false })
    );
    this.hud.renderOrder = 999;
    this.hud.position.z = -3.2;
    this.camera.add(this.hud);
  }

  resizeHudTexture() {
    const aspect = this.camera.aspect || 1;
    let targetW;
    let targetH;
    if (aspect >= 1) {
      targetW = 1280;
      targetH = Math.min(1280, Math.max(360, Math.round(1280 / aspect)));
    } else {
      targetH = 1600;
      targetW = Math.min(1600, Math.max(360, Math.round(1600 * aspect)));
    }
    if (targetW <= 0 || targetH <= 0) {
      return;
    }
    if (this.hudCanvas.width !== targetW || this.hudCanvas.height !== targetH) {
      if (this.hudTexture) {
        this.hudTexture.dispose();
      }
      this.hudCanvas.width = targetW;
      this.hudCanvas.height = targetH;
      this.hudTexture = new THREE.CanvasTexture(this.hudCanvas);
      this.hudTexture.colorSpace = THREE.SRGBColorSpace;
      if (this.hud && this.hud.material) {
        this.hud.material.map = this.hudTexture;
        this.hud.material.needsUpdate = true;
      }
      this.lastHudT = -1;
    }
  }

  applyPreset(preset) {
    const palette = makePalette(preset);
    for (const geo of this.petalGeometries) colorizePetal(geo, palette);
    if (this.fallers.length > 0) {
      const fallingGeo = this.fallers[0].mesh.geometry;
      if (fallingGeo) colorizePetal(fallingGeo, palette);
    }
    if (this.core) this.core.material.color.copy(palette.base).multiplyScalar(1.15);
    if (this.groundGlow) this.groundGlow.material.color.copy(palette.tip);
    const petalMat = this.petalGeometries[0] ? this.petalGeometries[0].userData : null;
    if (petalMat) {
      // The material is shared, we need to update sheenColor
    }
  }

  wrapText(ctx, text, maxWidth) {
    const lines = [];
    let line = "";
    const flush = () => { if (line) { lines.push(line); line = ""; } };
    for (const rawWord of String(text).split(/\s+/).filter(Boolean)) {
      let word = rawWord;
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
  }

  fitFontSize(ctx, text, fontForSize, startSize, maxWidth, minSize) {
    let size = startSize;
    ctx.font = fontForSize(size);
    while (ctx.measureText(text).width > maxWidth && size > minSize) {
      size = Math.max(minSize, size * 0.92);
      ctx.font = fontForSize(size);
    }
    return size;
  }

  drawHud(t) {
    const W = this.hudCanvas.width;
    const H = this.hudCanvas.height;
    this.hudCtx.clearRect(0, 0, W, H);

    const nameAlpha = smoothstep(16, 18, t);
    const msgAlpha = smoothstep(18.2, 20.4, t);
    const senderAlpha = smoothstep(19.6, 21.4, t);
    const fadeOut = 1 - smoothstep(26.4, 28, t);
    const nameA = nameAlpha * fadeOut;
    const msgA = msgAlpha * fadeOut;
    const senderA = senderAlpha * fadeOut;
    const u = W / 1024;
    const portrait = W < H;
    const square = W === H;
    const s = W / Math.max(1, this.viewW);
    const css = (v) => v * s;
    const clampCss = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    this.hudCtx.textAlign = "center";
    this.hudTopBlockBottom = portrait ? 0.2 : square ? 0.25 : 0.3;

    const recipientCss = clampCss(this.viewW * 0.09, 28, 36);
    const nameBaseY = portrait ? css(this.viewH * 0.115) : square ? H * 0.15 : H * 0.165;
    const dividerY = portrait ? nameBaseY + css(recipientCss) * 0.58 : square ? nameBaseY + css(recipientCss) * 0.6 : H * 0.212;

    if (nameA > 0.01) {
      this.hudCtx.save();
      this.hudCtx.globalAlpha = nameA;
      try { this.hudCtx.letterSpacing = portrait ? `${Math.round(css(1))}px` : "3px"; } catch (e) { /* ignore */ }
      let nameSize;
      let grad;
      if (portrait) {
        nameSize = this.fitFontSize(this.hudCtx, `For ${this.recipientName}`, (sz) => `600 ${sz}px ${this.hudFont}`, css(recipientCss), W * 0.88, css(21));
        grad = this.hudCtx.createLinearGradient(0, nameBaseY - nameSize * 1.05, 0, nameBaseY + nameSize * 0.25);
      } else {
        nameSize = this.fitFontSize(this.hudCtx, `For ${this.recipientName}`, (sz) => `600 ${sz}px ${this.hudFont}`, 84 * u, W * 0.88, 40 * u);
        grad = this.hudCtx.createLinearGradient(0, H * 0.1, 0, H * 0.23);
      }
      grad.addColorStop(0, "#fbeecd");
      grad.addColorStop(0.55, "#f3d9a4");
      grad.addColorStop(1, "#d9a94f");
      this.hudCtx.font = `600 ${nameSize}px ${this.hudFont}`;
      this.hudCtx.shadowColor = "rgba(0,0,0,0.55)";
      this.hudCtx.shadowBlur = portrait ? css(8) : 18;
      this.hudCtx.fillStyle = grad;
      this.hudCtx.fillText(`For ${this.recipientName}`, W / 2, nameBaseY);
      this.hudCtx.restore();

      this.hudCtx.save();
      this.hudCtx.globalAlpha = nameA * 0.85;
      this.hudCtx.strokeStyle = "#f3d9a4";
      this.hudCtx.lineWidth = portrait ? Math.max(1, css(1.2)) : 2;
      const halfDiv = portrait ? css(this.viewW * 0.16) : 170 * u;
      const diamond = portrait ? css(10) : 14;
      this.hudCtx.beginPath();
      this.hudCtx.moveTo(W / 2 - halfDiv, dividerY);
      this.hudCtx.lineTo(W / 2 - diamond * 1.8, dividerY);
      this.hudCtx.moveTo(W / 2 + diamond * 1.8, dividerY);
      this.hudCtx.lineTo(W / 2 + halfDiv, dividerY);
      this.hudCtx.stroke();
      this.hudCtx.translate(W / 2, dividerY);
      this.hudCtx.rotate(Math.PI / 4);
      this.hudCtx.fillStyle = "#f3d9a4";
      this.hudCtx.fillRect(-diamond / 2, -diamond / 2, diamond, diamond);
      this.hudCtx.restore();
    }

    const layoutMessage = () => {
      if (portrait) {
        let size = css(clampCss(this.viewW * 0.046, 16, 20));
        const minSize = css(13);
        let lines = [];
        for (let attempt = 0; attempt < 10; attempt += 1) {
          this.hudCtx.font = `italic 500 ${size}px ${this.hudFont}`;
          lines = this.wrapText(this.hudCtx, this.messageText, W * 0.86);
          if (lines.length <= 5 || size <= minSize) break;
          size = Math.max(minSize, size * 0.92);
        }
        return { lines, size, lh: size * 1.45 };
      }
      let size = 43 * u;
      const minSize = 20 * u;
      let lines = [];
      for (let attempt = 0; attempt < 10; attempt += 1) {
        this.hudCtx.font = `italic 500 ${size}px ${this.hudFont}`;
        lines = this.wrapText(this.hudCtx, this.messageText, W * 0.72);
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
      const msgFirstY = portrait ? dividerY + css(clampCss(this.viewW * 0.046, 16, 20)) * 1.85 : H * 0.292;
      if (msgLines.length) lastTopBaseline = msgFirstY + (msgLines.length - 1) * msgLH;

      if (msgA > 0.01) {
        this.hudCtx.save();
        this.hudCtx.globalAlpha = msgA;
        this.hudCtx.font = `italic 500 ${layout.size}px ${this.hudFont}`;
        this.hudCtx.fillStyle = "#f9ecf3";
        this.hudCtx.shadowColor = "rgba(0,0,0,0.6)";
        this.hudCtx.shadowBlur = portrait ? css(6) : 14;
        msgLines.forEach((line, i) => {
          this.hudCtx.fillText(line, W / 2, msgFirstY + i * msgLH);
        });
        this.hudCtx.restore();
      }

      if (senderA > 0.01) {
        this.hudCtx.save();
        this.hudCtx.globalAlpha = senderA * 0.95;
        this.hudCtx.shadowColor = "rgba(0,0,0,0.6)";
        if (portrait) {
          const senderCss = clampCss(this.viewW * 0.041, 14, 18);
          const senderSize = this.fitFontSize(this.hudCtx, `— ${this.senderName}`, (sz) => `500 ${sz}px ${this.hudFont}`, css(senderCss), W * 0.82, css(11.5));
          const senderBase = css(this.viewH * 0.805);
          const miniDivY = senderBase - senderSize * 1.6;
          const miniHalf = css(this.viewW * 0.13);
          this.hudCtx.strokeStyle = "#f3d9a4";
          this.hudCtx.lineWidth = Math.max(1, css(1.2));
          this.hudCtx.shadowBlur = 0;
          this.hudCtx.beginPath();
          this.hudCtx.moveTo(W / 2 - miniHalf, miniDivY);
          this.hudCtx.lineTo(W / 2 + miniHalf, miniDivY);
          this.hudCtx.stroke();
          this.hudCtx.font = `500 ${senderSize}px ${this.hudFont}`;
          this.hudCtx.fillStyle = "#f3d9a4";
          this.hudCtx.shadowBlur = css(6);
          this.hudCtx.fillText(`— ${this.senderName}`, W / 2, senderBase);
          this.hudTopBlockBottom = lastTopBaseline / H;
        } else {
          const senderSize = this.fitFontSize(this.hudCtx, `— ${this.senderName}`, (sz) => `500 ${sz}px ${this.hudFont}`, 38 * u, W * 0.8, 20 * u);
          const senderBase = lastTopBaseline + msgLH + H * 0.016;
          this.hudCtx.font = `500 ${senderSize}px ${this.hudFont}`;
          this.hudCtx.fillStyle = "#f3d9a4";
          this.hudCtx.shadowBlur = 12;
          this.hudCtx.fillText(`— ${this.senderName}`, W / 2, senderBase);
          this.hudTopBlockBottom = senderBase / H;
        }
        this.hudCtx.restore();
      } else if (msgLines.length) {
        this.hudTopBlockBottom = lastTopBaseline / H;
      }
    }

    if (this.showWatermark) {
      this.hudCtx.save();
      this.hudCtx.globalAlpha = 0.42;
      this.hudCtx.textAlign = "right";
      if (portrait) {
        try { this.hudCtx.letterSpacing = `${Math.round(css(2))}px`; } catch (e) { /* ignore */ }
        this.hudCtx.font = `500 ${css(11)}px ${this.hudFont}`;
        this.hudCtx.fillStyle = "#f3d9a4";
        this.hudCtx.fillText("CREATIVE LAB", W - css(14), H - css(16));
      } else {
        try { this.hudCtx.letterSpacing = "5px"; } catch (e) { /* ignore */ }
        this.hudCtx.font = `500 ${24 * u}px ${this.hudFont}`;
        this.hudCtx.fillStyle = "#f3d9a4";
        this.hudCtx.fillText("CREATIVE LAB", W - 34 * u, H - 30 * u);
      }
      this.hudCtx.restore();
    }

    const black = Math.min(1, 1 - smoothstep(0, 2.5, t) + smoothstep(26.8, 28, t));
    if (black > 0.01) {
      this.hudCtx.fillStyle = `rgba(0,0,0,${black})`;
      this.hudCtx.fillRect(0, 0, W, H);
    }
    this.hudTexture.needsUpdate = true;
  }

  syncHudScale() {
    const dist = 3.2;
    const hh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.hud.scale.set(hh * (this.camera.aspect || 1), hh, 1);
  }

  resize() {
    const w = this.width;
    const h = this.height;
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.syncHudScale();
    this.resizeHudTexture();
  }

  applyTimeline(t) {
    const bloom = smoothstep(6, 17, t);
    for (const p of this.petals) {
      const local = easeInOut(clamp01((bloom - p.start) / p.span));
      p.tilt.rotation.x = lerp(p.closedTilt, p.openTilt, local);
    }
    for (const s of this.sepals) {
      const local = easeInOut(clamp01((bloom - s.start) / s.span));
      s.tilt.rotation.x = lerp(0.45, 2.35, local);
    }
    const coreScale = 1 - bloom * 0.3;
    if (this.core) this.core.scale.set(coreScale, 1.45 * coreScale, coreScale);

    this.roseGroup.rotation.z = Math.sin(t * 0.5) * 0.014;
    this.roseGroup.rotation.x = Math.cos(t * 0.42) * 0.01;
    this.roseGroup.position.y = 0.55 + Math.sin(t * 0.8) * 0.025;

    const dustFade = smoothstep(0.4, 3, t);
    if (this.dustMaterial) {
      this.dustMaterial.opacity = dustFade * 0.8 * (0.85 + 0.15 * Math.sin(t * 1.25));
    }
    if (this.dust) this.dust.rotation.y = t * 0.018;

    const rainIn = smoothstep(13.5, 16, t);
    for (const f of this.fallers) {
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

    const heartEnv = smoothstep(19, 20.5, t) * (1 - smoothstep(25, 26.6, t));
    if (this.heart) this.heart.material.opacity = heartEnv * 0.85;
    const pulse = 1 + Math.sin(t * 3.1) * 0.07;
    if (this.heart) this.heart.scale.set(0.55 * pulse, 0.55 * pulse, 1);
    if (this.heartLight) this.heartLight.intensity = 5 + heartEnv * 9 * (0.85 + 0.15 * Math.sin(t * 3.1));

    const aspect = this.camera.aspect || 1;
    const portraitScale = aspect < 1 ? Math.min(2.4, 1.55 / aspect) : 1;
    const ck = sampleCamera(t);
    const finaleBlend = smoothstep(17, 21, t);
    const portraitDolly = aspect < 1 ? lerp(1, 1.22, finaleBlend) : 1;
    const wideFinaleScale = aspect >= 1 ? (aspect >= 1.5 ? 1.32 : 1.18) : 1;
    const wideDolly = lerp(1, wideFinaleScale, finaleBlend);
    const r = ck.r * portraitScale * portraitDolly * wideDolly;
    const halfH = r * Math.tan(THREE.MathUtils.degToRad(ck.fov / 2));
    const desiredTop = aspect < 1
      ? Math.min(0.5, Math.max(0.3, this.hudTopBlockBottom + 0.085))
      : Math.min(0.7, Math.max(0.58, this.hudTopBlockBottom + 0.06));
    const finaleTargetY = this.BLOOM_TOP_Y - (0.5 - desiredTop) * 2 * halfH;
    const blendedTy = lerp(ck.ty, finaleTargetY - 0.12, finaleBlend);
    const target = new THREE.Vector3(0, 0.12 + blendedTy, 0);

    this.mouseX += (this.targetMouseX - this.mouseX) * 0.05;
    this.mouseY += (this.targetMouseY - this.mouseY) * 0.05;
    const parallaxStrength = this.isMouseInside ? 0.35 : 0;
    const mouseOffsetX = this.mouseX * parallaxStrength;
    const mouseOffsetY = -this.mouseY * parallaxStrength * 0.5;

    this.camera.position.set(
      target.x + r * Math.cos(ck.el) * Math.sin(ck.az) + mouseOffsetX,
      target.y + r * Math.sin(ck.el) + mouseOffsetY,
      target.z + r * Math.cos(ck.el) * Math.cos(ck.az)
    );
    this.camera.lookAt(target);
    if (Math.abs(this.camera.fov - ck.fov) > 0.01) {
      this.camera.fov = ck.fov;
      this.camera.updateProjectionMatrix();
      this.syncHudScale();
    }
  }

  tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (this.playing) this.simTime += dt;
    if (!Number.isFinite(this.simTime)) this.simTime = 0;
    const t = this.simTime % DURATION;
    this.applyTimeline(t);
    if (Math.abs(t - this.lastHudT) > 0.033 || this.lastHudT < 0) {
      this.drawHud(t);
      this.lastHudT = t;
    }
    this.renderer.render(this.scene, this.camera);
  }

  seek(time) {
    this.simTime = Math.max(0, Number(time) || 0);
    const t = this.simTime % DURATION;
    this.applyTimeline(t);
    this.drawHud(t);
    this.renderer.render(this.scene, this.camera);
  }

  setPlaying(playing) {
    this.playing = playing;
  }

  startExport() {
    this.exporting = true;
  }

  stopExport() {
    this.exporting = false;
  }

  isExporting() {
    return this.exporting;
  }

  getTime() {
    return this.simTime % DURATION;
  }

  isPlaying() {
    return this.playing;
  }

  customize(data) {
    if (data?.recipientName) this.recipientName = String(data.recipientName).slice(0, 40);
    if (data?.senderName) this.senderName = String(data.senderName).slice(0, 40);
    if (data?.message) this.messageText = String(data.message).slice(0, 220);
    if (data?.colorPreset) {
      this.colorPreset = data.colorPreset;
    }
    this.drawHud(this.simTime % DURATION);
  }

  dispose() {
    this.stopExport();
    if (this.hudTexture) {
      this.hudTexture.dispose();
      this.hudTexture = null;
    }
    this.renderer.dispose();
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    // Remove canvas from DOM
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}

export const detectMimeType = () => {
  const types = [
    { mime: "video/mp4;codecs=avc1.42E01E", label: "MP4 (H.264)", preferred: true },
    { mime: "video/mp4", label: "MP4 (H.264/VP9)", preferred: false },
    { mime: "video/webm;codecs=vp9", label: "WebM (VP9)", preferred: false },
    { mime: "video/webm;codecs=vp8", label: "WebM (VP8)", preferred: false },
    { mime: "video/webm", label: "WebM", preferred: false },
  ];
  for (const t of types) {
    if (MediaRecorder.isTypeSupported(t.mime)) return t;
  }
  return { mime: "video/webm", label: "WebM", preferred: false };
};

// ============================================================================
// WebCodecs Video Encoder + MP4 (ISO BMFF) Muxer
// Provides deterministic 30 FPS encoding with exact frame timestamps.
// Falls back to MediaRecorder if WebCodecs is not available.
// ============================================================================

export const WEBCODECS_TIMESCALE = 90000;

const writeUint32 = (view, offset, value) => view.setUint32(offset, value, false);
const writeUint16 = (view, offset, value) => view.setUint16(offset, value, false);

const mp4Box = (type, payload) => {
  const total = 8 + payload.byteLength;
  const buf = new Uint8Array(total);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  writeUint32(view, 0, total);
  view.setUint32(4, type.charCodeAt(0) << 24 | type.charCodeAt(1) << 16 | type.charCodeAt(2) << 8 | type.charCodeAt(3), false);
  buf.set(payload, 8);
  return buf;
};

const mp4FullBox = (type, version, flags, payload) => {
  const header = new Uint8Array([version, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff]);
  const buf = new Uint8Array(4 + payload.byteLength);
  buf.set(header, 0);
  buf.set(payload, 4);
  return mp4Box(type, buf);
};

// Convert Annex B H.264 byte stream to AVCC (4-byte length-prefixed NAL units)
// Returns array of { data: Uint8Array, nalType: number }
const annexbToAvccNals = (data) => {
  const nals = [];
  const n = data.length;
  const findStartCode = (pos) => {
    if (pos + 4 <= n && data[pos] === 0 && data[pos + 1] === 0 && data[pos + 2] === 0 && data[pos + 3] === 1) return pos + 4;
    if (pos + 3 <= n && data[pos] === 0 && data[pos + 1] === 0 && data[pos + 2] === 1) return pos + 3;
    return -1;
  };
  let start = findStartCode(0);
  while (start !== -1) {
    let next = -1;
    for (let j = start; j < n - 3; j++) {
      if (data[j] === 0 && data[j + 1] === 0 && data[j + 2] === 0 && data[j + 3] === 1) { next = j; break; }
      if (data[j] === 0 && data[j + 1] === 0 && data[j + 2] === 1) { next = j; break; }
    }
    const nalEnd = next === -1 ? n : next;
    const nalData = data.slice(start, nalEnd);
    if (nalData.byteLength > 0) {
      const nalType = nalData[0] & 0x1f;
      nals.push({ data: nalData, nalType });
    }
    start = next === -1 ? -1 : findStartCode(next);
  }
  return nals;
};

// Retained only as an audit reference for files generated by the previous
// MediaRecorder-era implementation. Production exports use the deterministic
// muxer below.
// eslint-disable-next-line no-unused-vars
class Mp4Muxer {
  constructor(width, height, timescale, fps) {
    this.width = width;
    this.height = height;
    this.timescale = timescale;
    this.fps = fps;
    this.samples = [];
    this.sps = null;
    this.pps = null;
  }

  addSample(data, timestamp, isKeyFrame) {
    if (isKeyFrame && (!this.sps || !this.pps)) {
      const nals = annexbToAvccNals(data);
      for (const nal of nals) {
        if (nal.nalType === 7 && !this.sps) this.sps = nal.data;
        else if (nal.nalType === 8 && !this.pps) this.pps = nal.data;
      }
    }

    const nals = annexbToAvccNals(data);
    let totalLen = 0;
    for (const nal of nals) totalLen += 4 + nal.data.length;
    const sampleData = new Uint8Array(totalLen);
    let offset = 0;
    for (const nal of nals) {
      const lenView = new DataView(new ArrayBuffer(4));
      lenView.setUint32(0, nal.data.length, false);
      sampleData.set(new Uint8Array(lenView.buffer), offset);
      offset += 4;
      sampleData.set(nal.data, offset);
      offset += nal.data.length;
    }

    this.samples.push({
      data: sampleData,
      duration: Math.round(this.timescale / this.fps),
      isKeyFrame,
      timestamp,
      size: sampleData.length,
    });
  }

  buildAvcC() {
    if (!this.sps || !this.pps) {
      throw new Error("No SPS/PPS found in encoded stream");
    }
    const sps = this.sps;
    const pps = this.pps;
    const payload = new Uint8Array(4 + 2 + 1 + sps.length + 2 + 1 + pps.length);
    const view = new DataView(payload.buffer);
    let o = 0;
    payload[o++] = 0x01; // configurationVersion
    payload[o++] = sps[1]; // AVCProfileIndication
    payload[o++] = sps[2]; // profileCompatibility
    payload[o++] = sps[3]; // AVCLevelIndication
    payload[o++] = 0xff; // reserved (6 bits) + lengthSizeMinusOne (2 bits) = 0xff (4-byte length)
    payload[o++] = 0xe0 | (sps.length >>> 8 & 0x03); // reserved (3 bits) + numOfSequenceParameterSets (5 bits)
    view.setUint16(o, sps.length, false); o += 2;
    payload.set(sps, o); o += sps.length;
    payload[o++] = 1; // numOfPictureParameterSets
    view.setUint16(o, pps.length, false); o += 2;
    payload.set(pps, o); o += pps.length;
    return mp4Box("avcC", payload);
  }

  buildStsd(avcCBox) {
    const avc1Data = new Uint8Array(78 + avcCBox.byteLength);
    const view = new DataView(avc1Data.buffer);
    let o = 0;
    // reserved(6)
    o += 6;
    // data_reference_index(2)
    view.setUint16(o, 1, false); o += 2;
    // pre_defined(2), reserved(2)
    view.setUint16(o, 0, false); o += 4;
    // width(2), height(2)
    view.setUint16(o, this.width, false); o += 2;
    view.setUint16(o, this.height, false); o += 2;
    // horizresolution(4), vertresolution(4) - 72 dpi fixed point
    view.setUint16(o, 0x0048, false); o += 2; view.setUint16(o, 0, false); o += 2;
    view.setUint16(o, 0x0048, false); o += 2; view.setUint16(o, 0, false); o += 2;
    // frame_count(2)
    view.setUint16(o, 1, false); o += 2;
    // compressorname(32)
    const name = "H.264";
    for (let i = 0; i < name.length; i++) avc1Data[o++] = name.charCodeAt(i);
    o += 32 - name.length;
    // depth(2)
    view.setUint16(o, 0x0018, false); o += 2;
    // pre_defined(2)
    view.setUint16(o, -1, false); o += 2;
    // avcC box
    avc1Data.set(avcCBox, o);

    // stsd payload: version(1) + flags(3) + entry_count(4) + sample entries
    const stsdPayload = new Uint8Array(4 + 8 + avc1Data.byteLength); // fullbox header + size+type + avc1
    const stsdView = new DataView(stsdPayload.buffer);
    stsdView.setUint32(0, 8 + avc1Data.byteLength, false); // size of avc1 entry
    stsdPayload.set(avc1Data, 12);

    // Fix the "avc1" type at offset 8 in stsd payload
    stsdPayload[8] = 'a'.charCodeAt(0);
    stsdPayload[9] = 'v'.charCodeAt(0);
    stsdPayload[10] = 'c'.charCodeAt(0);
    stsdPayload[11] = '1'.charCodeAt(0);

    return mp4FullBox("stsd", 0, 0, stsdPayload);
  }

  buildStts() {
    const count = this.samples.length;
    const payload = new Uint8Array(16);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, 1); // entry_count = 1
    writeUint32(view, 4, count); // sample_count
    writeUint32(view, 8, Math.round(this.timescale / this.fps)); // sample_duration
    return mp4FullBox("stts", 0, 0, payload);
  }

  buildStss() {
    const keyFrames = this.samples.map((s, i) => s.isKeyFrame ? i + 1 : 0).filter(x => x > 0);
    const payload = new Uint8Array(4 + keyFrames.length * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, keyFrames.length);
    keyFrames.forEach((idx, i) => writeUint32(view, 4 + i * 4, idx));
    return mp4FullBox("stss", 0, 0, payload);
  }

  buildStsc() {
    const payload = new Uint8Array(12);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, 1); // entry_count
    writeUint32(view, 4, 1); // first_chunk
    writeUint32(view, 8, 1); // samples_per_chunk
    return mp4FullBox("stsc", 0, 0, payload);
  }

  buildStsz() {
    const count = this.samples.length;
    const payload = new Uint8Array(8 + count * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, 0); // sample_size (0 = uniform size not used)
    writeUint32(view, 4, count); // sample_count
    for (let i = 0; i < count; i++) {
      writeUint32(view, 8 + i * 4, this.samples[i].size);
    }
    return mp4FullBox("stsz", 0, 0, payload);
  }

  buildStco() {
    const count = this.samples.length;
    const payload = new Uint8Array(8 + count * 4);
    const view = new DataView(payload.buffer);
    writeUint32(view, 0, count); // entry_count
    // We'll fill in actual offsets after mdat size is known
    for (let i = 0; i < count; i++) {
      writeUint32(view, 4 + i * 4, 0); // placeholder
    }
    return { box: mp4FullBox("stco", 0, 0, payload), placeholders: true };
  }

  buildMdia(trackDuration) {
    const mdhd = mp4FullBox("mdhd", 0, 0, (() => {
      const payload = new Uint8Array(20);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, trackDuration);
      writeUint32(view, 4, this.timescale);
      writeUint32(view, 8, 0); // language+quality
      return payload;
    })());

    const hdlr = mp4Box("hdlr", (() => {
      const payload = new Uint8Array(11 + 18);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, 0); // pre_defined
      view.setUint32(4, 'v'.charCodeAt(0) << 24 | 'i'.charCodeAt(0) << 16 | 'd'.charCodeAt(0) << 8 | 'e'.charCodeAt(0), false); // handler_type
      writeUint32(view, 8, 0); // reserved x3
      writeUint32(view, 12, 0);
      writeUint32(view, 16, 0);
      const name = "VideoHandler";
      for (let i = 0; i < name.length; i++) payload[20 + i] = name.charCodeAt(i);
      return payload;
    })());

    const vmhd = mp4Box("vmhd", (() => {
      const payload = new Uint8Array(8);
      const view = new DataView(payload.buffer);
      writeUint16(view, 0, 0); // graphicsmode
      writeUint16(view, 2, 0); // opcolor x3
      writeUint16(view, 4, 0);
      writeUint16(view, 6, 0);
      return payload;
    })());

    const dref = mp4Box("dref", (() => {
      const payload = new Uint8Array(12);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, 1); // entry_count
      writeUint32(view, 4, 12); // size
      view.setUint32(8, 'u'.charCodeAt(0) << 24 | 'r'.charCodeAt(0) << 16 | 'l'.charCodeAt(0) << 8 | ' '.charCodeAt(0), false); // type
      return payload;
    })());
    const dinf = mp4Box("dinf", dref);

    const stsd = this.buildStsd(this.buildAvcC());
    const stts = this.buildStts();
    const stss = this.buildStss();
    const stsc = this.buildStsc();
    const stsz = this.buildStsz();
    const stcoResult = this.buildStco();
    const stco = stcoResult.box;

    const stbl = mp4Box("stbl", (() => {
      const parts = [stsd, stts, stss, stsc, stsz, stco];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const minf = mp4Box("minf", (() => {
      const parts = [vmhd, dinf, stbl];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const mdia = mp4Box("mdia", (() => {
      const parts = [mdhd, hdlr, minf];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    return mdia;
  }

  buildTrak(trackDuration) {
    const tkhd = mp4FullBox("tkhd", 0, 0x000007, (() => {
      const payload = new Uint8Array(68);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, trackDuration);
      writeUint32(view, 4, 0);
      writeUint32(view, 8, 1); // track_id
      writeUint32(view, 12, 0);
      writeUint32(view, 16, trackDuration);
      writeUint32(view, 20, 0);
      writeUint32(view, 24, 0);
      writeUint32(view, 28, 0);
      writeUint32(view, 32, 0);
      writeUint32(view, 36, 0);
      writeUint32(view, 40, 0);
      writeUint32(view, 44, 0);
      writeUint32(view, 48, 0);
      writeUint32(view, 52, 0);
      writeUint32(view, 56, 0);
      writeUint16(view, 60, 0); // volume
      writeUint16(view, 62, 0); // reserved
      // matrix
      view.setUint32(64, 0x00010000, false);
      view.setUint32(68, 0, false);
      view.setUint32(72, 0, false);
      view.setUint32(76, 0, false);
      view.setUint32(80, 0x00010000, false);
      view.setUint32(84, 0, false);
      view.setUint32(88, 0, false);
      view.setUint32(92, 0, false);
      view.setUint32(96, 0x40000000, false);
      // width, height
      view.setUint16(100, this.width << 8, false);
      view.setUint16(102, this.height << 8, false);
      return payload;
    })());

    const mdia = this.buildMdia(trackDuration);
    const trak = mp4Box("trak", (() => {
      const parts = [tkhd, mdia];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    return { trak, stcoBox: this.buildStco() };
  }

  mux() {
    const sampleCount = this.samples.length;
    const trackDuration = sampleCount * Math.round(this.timescale / this.fps);

    const mvhdPayload = new Uint8Array(20);
    const mvhdView = new DataView(mvhdPayload.buffer);
    writeUint32(mvhdView, 0, trackDuration);
    writeUint32(mvhdView, 4, this.timescale);
    writeUint32(mvhdView, 8, 0x00010000); // rate 1.0
    writeUint16(mvhdView, 12, 0x0100); // volume
    writeUint16(mvhdView, 14, 0); // reserved
    writeUint32(mvhdView, 16, 0); // reserved
    writeUint32(mvhdView, 20, 0); // reserved
    // matrix
    mvhdView.setUint32(24, 0x00010000, false);
    mvhdView.setUint32(28, 0, false);
    mvhdView.setUint32(32, 0, false);
    mvhdView.setUint32(36, 0, false);
    mvhdView.setUint32(40, 0x00010000, false);
    mvhdView.setUint32(44, 0, false);
    mvhdView.setUint32(48, 0, false);
    mvhdView.setUint32(52, 0, false);
    mvhdView.setUint32(56, 0x40000000, false);
    const mvhd = mp4FullBox("mvhd", 0, 0, mvhdPayload);

    this.buildTrak(trackDuration);

    // Build mdat - concatenate all sample data
    const mdatTotal = this.samples.reduce((acc, s) => acc + s.size, 0);
    const mdatData = new Uint8Array(mdatTotal);
    let mOffset = 0;
    for (const s of this.samples) {
      mdatData.set(s.data, mOffset);
      mOffset += s.size;
    }
    const mdat = mp4Box("mdat", mdatData);

    // Fix stco chunk offsets - each sample is its own chunk, absolute file offset
    const stcoPayload = new Uint8Array(8 + sampleCount * 4);
    const stcoView = new DataView(stcoPayload.buffer);
    writeUint32(stcoView, 0, sampleCount); // entry_count
    const mdatStart = ftyp.byteLength + moov2.byteLength + 8; // ftyp + moov + mdat header
    let chunkOffset = mdatStart;
    for (let i = 0; i < sampleCount; i++) {
      writeUint32(stcoView, 4 + i * 4, chunkOffset);
      chunkOffset += this.samples[i].size;
    }
    const stco = mp4FullBox("stco", 0, 0, stcoPayload);

    // Rebuild stbl, minf, mdia, trak, moov with correct stco
    const stsd = this.buildStsd(this.buildAvcC());
    const stts = this.buildStts();
    const stss = this.buildStss();
    const stsc = this.buildStsc();
    const stsz = this.buildStsz();
    const stbl = mp4Box("stbl", (() => {
      const parts = [stsd, stts, stss, stsc, stsz, stco];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const vmhd = mp4Box("vmhd", (() => {
      const payload = new Uint8Array(8);
      const view = new DataView(payload.buffer);
      writeUint16(view, 0, 0);
      writeUint16(view, 2, 0);
      writeUint16(view, 4, 0);
      writeUint16(view, 6, 0);
      return payload;
    })());

    const dref = mp4Box("dref", (() => {
      const payload = new Uint8Array(12);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, 1);
      writeUint32(view, 4, 12);
      view.setUint32(8, 'u'.charCodeAt(0) << 24 | 'r'.charCodeAt(0) << 16 | 'l'.charCodeAt(0) << 8 | ' '.charCodeAt(0), false);
      return payload;
    })());
    const dinf = mp4Box("dinf", dref);
    const minf = mp4Box("minf", (() => {
      const parts = [vmhd, dinf, stbl];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const hdlr = mp4Box("hdlr", (() => {
      const payload = new Uint8Array(20 + 11);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, 0);
      view.setUint32(4, 'v'.charCodeAt(0) << 24 | 'i'.charCodeAt(0) << 16 | 'd'.charCodeAt(0) << 8 | 'e'.charCodeAt(0), false);
      writeUint32(view, 8, 0); writeUint32(view, 12, 0); writeUint32(view, 16, 0);
      const name = "VideoHandler";
      for (let i = 0; i < name.length; i++) payload[20 + i] = name.charCodeAt(i);
      return payload;
    })());

    const mdhd = mp4FullBox("mdhd", 0, 0, (() => {
      const payload = new Uint8Array(20);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, trackDuration);
      writeUint32(view, 4, this.timescale);
      writeUint32(view, 8, 0);
      return payload;
    })());

    const mdia = mp4Box("mdia", (() => {
      const parts = [mdhd, hdlr, minf];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const tkhd = mp4FullBox("tkhd", 0, 0x000007, (() => {
      const payload = new Uint8Array(68);
      const view = new DataView(payload.buffer);
      writeUint32(view, 0, trackDuration);
      writeUint32(view, 4, 0);
      writeUint32(view, 8, 1);
      writeUint32(view, 12, 0);
      writeUint32(view, 16, trackDuration);
      writeUint32(view, 20, 0); writeUint32(view, 24, 0); writeUint32(view, 28, 0);
      writeUint32(view, 32, 0); writeUint32(view, 36, 0); writeUint32(view, 40, 0);
      writeUint32(view, 44, 0); writeUint32(view, 48, 0); writeUint32(view, 52, 0);
      writeUint32(view, 56, 0);
      writeUint16(view, 60, 0); writeUint16(view, 62, 0);
      view.setUint32(64, 0x00010000, false); view.setUint32(68, 0, false);
      view.setUint32(72, 0, false); view.setUint32(76, 0, false);
      view.setUint32(80, 0x00010000, false); view.setUint32(84, 0, false);
      view.setUint32(88, 0, false); view.setUint32(92, 0, false);
      view.setUint32(96, 0x40000000, false);
      view.setUint16(100, this.width << 8, false);
      view.setUint16(102, this.height << 8, false);
      return payload;
    })());

    const trak2 = mp4Box("trak", (() => {
      const parts = [tkhd, mdia];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const moov2 = mp4Box("moov", (() => {
      const parts = [mvhd, trak2];
      const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const buf = new Uint8Array(total);
      let o = 0;
      for (const p of parts) { buf.set(p, o); o += p.byteLength; }
      return buf;
    })());

    const ftypPayload = new Uint8Array(16 + 0);
    const ftypView = new DataView(ftypPayload.buffer);
    ftypView.setUint32(0, 'i'.charCodeAt(0) << 24 | 's'.charCodeAt(0) << 16 | 'o'.charCodeAt(0) << 8 | 'm'.charCodeAt(0), false);
    ftypView.setUint32(4, 0, false);
    ftypView.setUint32(8, 'i'.charCodeAt(0) << 24 | 's'.charCodeAt(0) << 16 | 'o'.charCodeAt(0) << 8 | 'm'.charCodeAt(0), false);
    ftypView.setUint32(12, 'i'.charCodeAt(0) << 24 | 's'.charCodeAt(0) << 16 | 'o'.charCodeAt(0) << 8 | '2'.charCodeAt(0), false);
    const ftyp = mp4Box("ftyp", ftypPayload);

    const allBoxes = [ftyp, moov2, mdat];
    const totalSize = allBoxes.reduce((acc, b) => acc + b.byteLength, 0);
    const result = new Uint8Array(totalSize);
    let o = 0;
    for (const b of allBoxes) { result.set(b, o); o += b.byteLength; }
    return result;
  }
}

const concatBinary = (...parts) => {
  const values = parts.flat().filter(Boolean);
  const output = new Uint8Array(values.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of values) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
};

const uintBytes = (value, length = 4) => {
  const output = new Uint8Array(length);
  let remaining = BigInt(value);
  for (let index = length - 1; index >= 0; index -= 1) {
    output[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return output;
};

const textBytes = (value) => new TextEncoder().encode(value);

// The original hand-written muxer is kept above for compatibility with earlier
// audit references. This implementation is the production path: it writes
// correctly-sized ISO BMFF boxes and uses one deterministic sample per frame.
class DeterministicMp4Muxer {
  constructor(width, height, timescale, fps) {
    this.width = width;
    this.height = height;
    this.timescale = timescale;
    this.fps = fps;
    this.samples = [];
    this.sps = null;
    this.pps = null;
  }

  addSample(data, timestamp, isKeyFrame) {
    const nals = annexbToAvccNals(data);
    if (isKeyFrame && (!this.sps || !this.pps)) {
      for (const nal of nals) {
        if (nal.nalType === 7 && !this.sps) this.sps = nal.data;
        if (nal.nalType === 8 && !this.pps) this.pps = nal.data;
      }
    }
    const sampleData = concatBinary(nals.map((nal) => concatBinary(uintBytes(nal.data.length), nal.data)));
    this.samples.push({ data: sampleData, timestamp, isKeyFrame, size: sampleData.byteLength });
  }

  buildAvcC() {
    if (!this.sps || !this.pps) throw new Error("H.264 encoder did not provide SPS/PPS configuration NAL units.");
    return mp4Box("avcC", concatBinary(
      new Uint8Array([1, this.sps[1], this.sps[2], this.sps[3], 0xff, 0xe1]),
      uintBytes(this.sps.byteLength, 2),
      this.sps,
      new Uint8Array([1]),
      uintBytes(this.pps.byteLength, 2),
      this.pps
    ));
  }

  buildSampleDescription() {
    const visual = new Uint8Array(78);
    const view = new DataView(visual.buffer);
    view.setUint16(6, 1, false);
    view.setUint16(24, this.width, false);
    view.setUint16(26, this.height, false);
    view.setUint32(28, 0x00480000, false);
    view.setUint32(32, 0x00480000, false);
    view.setUint16(40, 1, false);
    const compressor = textBytes("Eternal Rose H.264").slice(0, 31);
    visual[42] = compressor.byteLength;
    visual.set(compressor, 43);
    view.setUint16(74, 0x0018, false);
    view.setUint16(76, 0xffff, false);
    const avc1 = mp4Box("avc1", concatBinary(visual, this.buildAvcC()));
    return mp4FullBox("stsd", 0, 0, concatBinary(uintBytes(1), avc1));
  }

  mux() {
    if (this.samples.length === 0) throw new Error("No encoded H.264 samples were produced.");
    const frameDuration = Math.round(this.timescale / this.fps);
    const duration = this.samples.length * frameDuration;

    const ftyp = mp4Box("ftyp", concatBinary(textBytes("isom"), uintBytes(0x200), textBytes("isomiso2avc1mp41")));
    const mdat = mp4Box("mdat", concatBinary(this.samples.map((sample) => sample.data)));
    const firstSampleOffset = ftyp.byteLength + 8;
    let runningOffset = firstSampleOffset;
    const offsets = this.samples.map((sample) => {
      const value = runningOffset;
      runningOffset += sample.size;
      return value;
    });

    const stts = mp4FullBox("stts", 0, 0, concatBinary(uintBytes(1), uintBytes(this.samples.length), uintBytes(frameDuration)));
    const stsc = mp4FullBox("stsc", 0, 0, concatBinary(uintBytes(1), uintBytes(1), uintBytes(1), uintBytes(1)));
    const stsz = mp4FullBox("stsz", 0, 0, concatBinary(uintBytes(0), uintBytes(this.samples.length), this.samples.map((sample) => uintBytes(sample.size))));
    const stco = mp4FullBox("stco", 0, 0, concatBinary(uintBytes(offsets.length), offsets.map((offset) => uintBytes(offset))));
    const keyFrames = this.samples.map((sample, index) => sample.isKeyFrame ? index + 1 : 0).filter(Boolean);
    const stss = mp4FullBox("stss", 0, 0, concatBinary(uintBytes(keyFrames.length), keyFrames.map((index) => uintBytes(index))));
    const stbl = mp4Box("stbl", concatBinary(this.buildSampleDescription(), stts, stss, stsc, stsz, stco));

    const vmhd = mp4FullBox("vmhd", 0, 1, new Uint8Array(8));
    const url = mp4FullBox("url ", 0, 1, new Uint8Array());
    const dref = mp4FullBox("dref", 0, 0, concatBinary(uintBytes(1), url));
    const minf = mp4Box("minf", concatBinary(vmhd, mp4Box("dinf", dref), stbl));

    const mdhdPayload = new Uint8Array(20);
    const mdhdView = new DataView(mdhdPayload.buffer);
    mdhdView.setUint32(8, this.timescale, false);
    mdhdView.setUint32(12, duration, false);
    mdhdView.setUint16(16, 0x55c4, false);
    const mdhd = mp4FullBox("mdhd", 0, 0, mdhdPayload);
    const hdlr = mp4FullBox("hdlr", 0, 0, concatBinary(uintBytes(0), textBytes("vide"), new Uint8Array(12), textBytes("VideoHandler\0")));
    const mdia = mp4Box("mdia", concatBinary(mdhd, hdlr, minf));

    const tkhdPayload = new Uint8Array(80);
    const tkhdView = new DataView(tkhdPayload.buffer);
    tkhdView.setUint32(8, 1, false);
    tkhdView.setUint32(16, duration, false);
    tkhdView.setUint32(36, 0x00010000, false);
    tkhdView.setUint32(52, 0x00010000, false);
    tkhdView.setUint32(68, 0x40000000, false);
    tkhdView.setUint32(72, this.width << 16, false);
    tkhdView.setUint32(76, this.height << 16, false);
    const trak = mp4Box("trak", concatBinary(mp4FullBox("tkhd", 0, 7, tkhdPayload), mdia));

    const mvhdPayload = new Uint8Array(96);
    const mvhdView = new DataView(mvhdPayload.buffer);
    mvhdView.setUint32(8, this.timescale, false);
    mvhdView.setUint32(12, duration, false);
    mvhdView.setUint32(16, 0x00010000, false);
    mvhdView.setUint16(20, 0x0100, false);
    mvhdView.setUint32(32, 0x00010000, false);
    mvhdView.setUint32(48, 0x00010000, false);
    mvhdView.setUint32(64, 0x40000000, false);
    mvhdView.setUint32(92, 2, false);
    const moov = mp4Box("moov", concatBinary(mp4FullBox("mvhd", 0, 0, mvhdPayload), trak));
    return concatBinary(ftyp, mdat, moov);
  }
}

const ebmlId = (hex) => {
  const normalized = hex.length % 2 ? `0${hex}` : hex;
  return new Uint8Array(normalized.match(/../g).map((byte) => Number.parseInt(byte, 16)));
};

const ebmlSize = (size) => {
  const value = BigInt(size);
  for (let length = 1; length <= 8; length += 1) {
    const max = (1n << BigInt(7 * length)) - 2n;
    if (value <= max) {
      const output = uintBytes(value, length);
      output[0] |= 1 << (8 - length);
      return output;
    }
  }
  throw new Error("WebM element is too large.");
};

const ebmlElement = (id, payload) => concatBinary(ebmlId(id), ebmlSize(payload.byteLength), payload);
const ebmlUnsigned = (id, value, length) => ebmlElement(id, uintBytes(value, length));
const ebmlString = (id, value) => ebmlElement(id, textBytes(value));
const ebmlFloat64 = (id, value) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value, false);
  return ebmlElement(id, bytes);
};

class DeterministicWebMMuxer {
  constructor(width, height, fps, codecId) {
    this.width = width;
    this.height = height;
    this.fps = fps;
    this.codecId = codecId;
    this.samples = [];
  }

  addSample(data, timestampUs, isKeyFrame) {
    this.samples.push({ data, timestampUs, isKeyFrame });
  }

  mux() {
    if (this.samples.length === 0) throw new Error("No encoded WebM samples were produced.");
    const durationMs = this.samples.length * (1000 / this.fps);
    const header = ebmlElement("1A45DFA3", concatBinary(
      ebmlUnsigned("4286", 1, 1), ebmlUnsigned("42F7", 1, 1), ebmlUnsigned("42F2", 4, 1),
      ebmlUnsigned("42F3", 8, 1), ebmlString("4282", "webm"), ebmlUnsigned("4287", 4, 1), ebmlUnsigned("4285", 2, 1)
    ));
    const info = ebmlElement("1549A966", concatBinary(
      ebmlUnsigned("2AD7B1", 1000000, 3), ebmlFloat64("4489", durationMs),
      ebmlString("4D80", "Creative Lab"), ebmlString("5741", "Creative Lab WebCodecs")
    ));
    const video = ebmlElement("E0", concatBinary(
      ebmlUnsigned("B0", this.width, this.width > 255 ? 2 : 1),
      ebmlUnsigned("BA", this.height, this.height > 255 ? 2 : 1)
    ));
    const track = ebmlElement("AE", concatBinary(
      ebmlUnsigned("D7", 1, 1), ebmlUnsigned("73C5", 1, 1), ebmlUnsigned("83", 1, 1),
      ebmlString("86", this.codecId), ebmlUnsigned("23E383", Math.round(1e9 / this.fps), 4), video
    ));
    const tracks = ebmlElement("1654AE6B", track);
    const blocks = this.samples.map((sample) => {
      const relativeMs = Math.round(sample.timestampUs / 1000);
      if (relativeMs > 32767) throw new Error("WebM cluster timecode exceeded the signed 16-bit range.");
      const blockHeader = new Uint8Array([0x81, (relativeMs >> 8) & 0xff, relativeMs & 0xff, sample.isKeyFrame ? 0x80 : 0]);
      return ebmlElement("A3", concatBinary(blockHeader, sample.data));
    });
    const cluster = ebmlElement("1F43B675", concatBinary(ebmlUnsigned("E7", 0, 1), blocks));
    return concatBinary(header, ebmlElement("18538067", concatBinary(info, tracks, cluster)));
  }
}

export const resolveExportBitrate = (width, height) => width * height >= 1000000 ? 15000000 : 8000000;

const flushEncoderWithTimeout = (encoder, label, timeoutMs = 60000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    const error = new Error(`${label} encoder stopped responding while draining queued frames.`);
    error.code = "ENCODER_STALLED";
    reject(error);
  }, timeoutMs);
  encoder.flush().then(
    (value) => { clearTimeout(timer); resolve(value); },
    (error) => { clearTimeout(timer); reject(error); }
  );
});

export const exportVideoWebCodecs = async (personalization, format, onProgress, width, height, options = {}) => {
  if (!window.VideoEncoder) {
    throw new Error("VideoEncoder not available");
  }

  const targetWidth = width || 1920;
  const targetHeight = height || 1080;
  const fps = 30;
  const totalFrames = DURATION * fps;
  const preset = personalization.preset || { base: "#7a0e26", tip: "#f03a5e" };

  const bitrate = resolveExportBitrate(targetWidth, targetHeight);
  let encoderConfig = null;
  try {
    const probe = await window.VideoEncoder.isConfigSupported({
      codec: "avc1.42E028",
      width: targetWidth,
      height: targetHeight,
      bitrate,
      framerate: fps,
      latencyMode: "realtime",
      hardwareAcceleration: "prefer-software",
      avc: { format: "annexb" },
    });
    if (probe?.supported) encoderConfig = probe.config;
  } catch {
    // The controlled unsupported-codec error below is shown to the customer.
  }
  if (!encoderConfig) {
    const error = new Error(`Deterministic H.264 encoding is not supported at ${targetWidth}×${targetHeight} in this browser.`);
    error.code = "UNSUPPORTED_CODEC";
    throw error;
  }
  const animation = new EternalRoseAnimation({
    width: targetWidth,
    height: targetHeight,
    personalization,
    showWatermark: false,
    preset,
  });
  animation.startExport();

  animation.seek(0);
  animation.canvas.style.display = "block";
  animation.canvas.style.position = "fixed";
  animation.canvas.style.left = "0";
  animation.canvas.style.top = "0";
  animation.canvas.style.width = `${targetWidth}px`;
  animation.canvas.style.height = `${targetHeight}px`;
  animation.canvas.style.zIndex = "-1";
  animation.canvas.style.pointerEvents = "none";
  document.body.appendChild(animation.canvas);

  // Force initial render
  animation.renderer.render(animation.scene, animation.camera);

  const muxer = new DeterministicMp4Muxer(targetWidth, targetHeight, WEBCODECS_TIMESCALE, fps);
  const encodedChunks = [];
  let frameIndex = 0;
  let encodingComplete = false;

  return new Promise((resolve, reject) => {
    let encoder;

    try {
      encoder = new window.VideoEncoder({
        output: (chunk) => {
          const copy = new Uint8Array(chunk.byteLength);
          chunk.copyTo(copy);
          encodedChunks.push({ data: copy, type: chunk.type, timestamp: chunk.timestamp });
        },
        error: (e) => {
          if (!encodingComplete) {
            encodingComplete = true;
            animation.dispose();
            reject(new Error(`VideoEncoder error: ${e.message}`));
          }
        },
      });

      encoder.configure(encoderConfig);
    } catch (e) {
      animation.dispose();
      reject(new Error(`VideoEncoder configuration failed: ${e.message}`));
      return;
    }

    const renderFrame = async () => {
      if (options.signal?.aborted) {
        encodingComplete = true;
        try { encoder.close(); } catch { /* already closed */ }
        animation.dispose();
        const error = new Error("Video export was cancelled.");
        error.code = "EXPORT_CANCELLED";
        reject(error);
        return;
      }
      if (encodingComplete || frameIndex >= totalFrames) {
        encodingComplete = true;
        try {
          await flushEncoderWithTimeout(encoder, "H.264");
        } catch (flushErr) {
          animation.dispose();
          reject(new Error(`VideoEncoder flush failed: ${flushErr.message}`));
          return;
        }
        try {
          encoder.close();
        } catch { /* ignore close errors */ }

        if (encodedChunks.length !== totalFrames) {
          animation.dispose();
          reject(new Error(`Encoder returned ${encodedChunks.length} frames; expected ${totalFrames}. Export was not saved.`));
          return;
        }
        let previousTimestamp = -1;
        for (let i = 0; i < encodedChunks.length; i++) {
          const chunk = encodedChunks[i];
          const expectedTimestamp = Math.round(i * 1000000 / fps);
          if (chunk.timestamp <= previousTimestamp || Math.abs(chunk.timestamp - expectedTimestamp) > 1) {
            animation.dispose();
            reject(new Error("H.264 encoder returned reordered or unexpected presentation timestamps. Export was not saved."));
            return;
          }
          previousTimestamp = chunk.timestamp;
          const isKeyFrame = chunk.type === "key";
          const mp4Timestamp = Math.round(chunk.timestamp * WEBCODECS_TIMESCALE / 1000000);
          muxer.addSample(chunk.data, mp4Timestamp, isKeyFrame);
        }

        try {
          const mp4Data = muxer.mux();
          const blob = new Blob([mp4Data], { type: "video/mp4;codecs=avc1.42E028" });
          animation.dispose();
          resolve({
            blob,
            mimeType: "video/mp4;codecs=avc1.42E028",
            mimeLabel: "MP4 (H.264)",
            extension: "mp4",
            width: targetWidth,
            height: targetHeight,
            frameCount: encodedChunks.length,
            fps,
            codec: "avc1.42E028",
            encodingPath: "webcodecs-h264",
            durationMs: DURATION * 1000,
            bitrate,
          });
        } catch (e) {
          animation.dispose();
          reject(new Error(`MP4 muxing failed: ${e.message}`));
        }
        return;
      }

      const simTime = frameIndex / fps;
      animation.seek(simTime);

      if (onProgress) {
        onProgress((simTime / DURATION) * 100);
      }

      // Explicitly drain queued work. Some Windows H.264 implementations do
      // not emit a dequeue event reliably while an offline canvas is feeding
      // frames, so polling encodeQueueSize can deadlock indefinitely.
      if (encoder.encodeQueueSize > 8) await flushEncoderWithTimeout(encoder, "H.264");

      // Encode the current canvas frame
      try {
        const frame = new window.VideoFrame(animation.canvas, {
          timestamp: Math.round(frameIndex * 1000000 / fps),
          duration: Math.round(1000000 / fps),
        });
        encoder.encode(frame, { keyFrame: frameIndex % (fps * 2) === 0 });
        frame.close();
      } catch (encodeErr) {
        if (!encodingComplete) {
          animation.dispose();
          reject(new Error(`VideoEncoder encode failed: ${encodeErr.message}`));
        }
        return;
      }

      frameIndex += 1;
      // Yield to the encoder/event loop without tying offline export speed to
      // display refresh. Presentation timing remains frame-index based.
      setTimeout(renderFrame, 0);
    };

    renderFrame();

    // Safety timeout
    void setTimeout(() => {
      if (!encodingComplete) {
        encodingComplete = true;
        try { encoder.flush(); } catch { /* ignore */ }
        try { encoder.close(); } catch { /* ignore close errors */ }
        animation.dispose();
        reject(new Error("WebCodecs encoding timed out"));
      }
    }, 10 * 60 * 1000);
  });
};

export const exportVideoWebCodecsWebM = async (personalization, format, onProgress, width, height, preferredCodec = null, options = {}) => {
  if (!window.VideoEncoder) {
    const error = new Error("WebCodecs VideoEncoder is not available in this browser.");
    error.code = "UNSUPPORTED_CODEC";
    throw error;
  }
  const targetWidth = width || 1920;
  const targetHeight = height || 1080;
  const fps = 30;
  const totalFrames = DURATION * fps;
  const bitrate = resolveExportBitrate(targetWidth, targetHeight);
  const candidates = [
    { key: "vp9", codec: "vp09.00.10.08", codecId: "V_VP9", mimeType: "video/webm;codecs=vp9", label: "WebM (VP9)" },
    { key: "vp8", codec: "vp8", codecId: "V_VP8", mimeType: "video/webm;codecs=vp8", label: "WebM (VP8)" },
  ].filter((candidate) => !preferredCodec || candidate.key === preferredCodec);
  let selected = null;
  for (const candidate of candidates) {
    try {
      const probe = await window.VideoEncoder.isConfigSupported({
        codec: candidate.codec,
        width: targetWidth,
        height: targetHeight,
        bitrate,
        framerate: fps,
        latencyMode: "realtime",
        hardwareAcceleration: "prefer-software",
      });
      if (probe?.supported) {
        selected = { ...candidate, config: probe.config };
        break;
      }
    } catch {
      // Try the next codec before reporting a controlled unsupported error.
    }
  }
  if (!selected) {
    const error = new Error(`Deterministic VP9/VP8 encoding is not supported at ${targetWidth}×${targetHeight} in this browser.`);
    error.code = "UNSUPPORTED_CODEC";
    throw error;
  }

  const preset = personalization.preset || { base: "#7a0e26", tip: "#f03a5e" };
  const animation = new EternalRoseAnimation({ width: targetWidth, height: targetHeight, personalization, showWatermark: false, preset });
  animation.startExport();
  animation.seek(0);
  Object.assign(animation.canvas.style, {
    display: "block", position: "fixed", left: "0", top: "0",
    width: `${targetWidth}px`, height: `${targetHeight}px`, zIndex: "-1", pointerEvents: "none",
  });
  document.body.appendChild(animation.canvas);
  animation.renderer.render(animation.scene, animation.camera);

  const muxer = new DeterministicWebMMuxer(targetWidth, targetHeight, fps, selected.codecId);
  const encodedChunks = [];
  let frameIndex = 0;
  let encodingComplete = false;

  return new Promise((resolve, reject) => {
    let encoder;
    try {
      encoder = new window.VideoEncoder({
        output: (chunk) => {
          const copy = new Uint8Array(chunk.byteLength);
          chunk.copyTo(copy);
          encodedChunks.push({ data: copy, type: chunk.type, timestamp: chunk.timestamp });
        },
        error: (error) => {
          if (encodingComplete) return;
          encodingComplete = true;
          animation.dispose();
          reject(new Error(`VideoEncoder error: ${error.message}`));
        },
      });
      encoder.configure(selected.config);
    } catch (error) {
      animation.dispose();
      reject(new Error(`VideoEncoder configuration failed: ${error.message}`));
      return;
    }

    const renderFrame = async () => {
      if (options.signal?.aborted) {
        encodingComplete = true;
        try { encoder.close(); } catch { /* already closed */ }
        animation.dispose();
        const error = new Error("Video export was cancelled.");
        error.code = "EXPORT_CANCELLED";
        reject(error);
        return;
      }
      if (encodingComplete || frameIndex >= totalFrames) {
        encodingComplete = true;
        try {
          await flushEncoderWithTimeout(encoder, selected.label);
          encoder.close();
          if (encodedChunks.length !== totalFrames) {
            throw new Error(`Encoder returned ${encodedChunks.length} frames; expected ${totalFrames}. Export was not saved.`);
          }
          let previousTimestamp = -1;
          encodedChunks.forEach((chunk, index) => {
            const expectedTimestamp = Math.round(index * 1000000 / fps);
            if (chunk.timestamp <= previousTimestamp || Math.abs(chunk.timestamp - expectedTimestamp) > 1) {
              throw new Error("WebM encoder returned reordered or unexpected presentation timestamps. Export was not saved.");
            }
            previousTimestamp = chunk.timestamp;
            muxer.addSample(chunk.data, chunk.timestamp, chunk.type === "key");
          });
          const webmData = muxer.mux();
          const blob = new Blob([webmData], { type: selected.mimeType });
          animation.dispose();
          resolve({
            blob, mimeType: selected.mimeType, mimeLabel: selected.label, extension: "webm",
            width: targetWidth, height: targetHeight, frameCount: encodedChunks.length, fps,
            codec: selected.codec, encodingPath: `webcodecs-${selected.key}`, durationMs: DURATION * 1000, bitrate,
          });
        } catch (error) {
          animation.dispose();
          reject(new Error(`WebM finalization failed: ${error.message}`));
        }
        return;
      }

      const simTime = frameIndex / fps;
      animation.seek(simTime);
      onProgress?.((frameIndex / totalFrames) * 100);
      if (encoder.encodeQueueSize > 8) await flushEncoderWithTimeout(encoder, selected.label);
      try {
        const frame = new window.VideoFrame(animation.canvas, {
          timestamp: Math.round(frameIndex * 1000000 / fps),
          duration: Math.round(1000000 / fps),
        });
        encoder.encode(frame, { keyFrame: frameIndex % (fps * 2) === 0 });
        frame.close();
      } catch (error) {
        encodingComplete = true;
        animation.dispose();
        reject(new Error(`VideoEncoder encode failed: ${error.message}`));
        return;
      }
      frameIndex += 1;
      setTimeout(renderFrame, 0);
    };

    renderFrame();
    void setTimeout(() => {
      if (encodingComplete) return;
      encodingComplete = true;
      try { encoder.close(); } catch { /* already closed */ }
      animation.dispose();
      reject(new Error("WebM encoding timed out."));
    }, 10 * 60 * 1000);
  });
};

export const EXPORT_RESOLUTIONS = {
  landscape: { width: 1920, height: 1080, label: "Full HD (1920×1080)", aspect: 16 / 9 },
  landscape_hd: { width: 1280, height: 720, label: "HD (1280×720)", aspect: 16 / 9 },
  portrait: { width: 1080, height: 1920, label: "Portrait Full HD (1080×1920)", aspect: 9 / 16 },
  portrait_hd: { width: 720, height: 1280, label: "Portrait HD (720×1280)", aspect: 9 / 16 },
  square: { width: 1080, height: 1080, label: "Square (1080×1080)", aspect: 1 },
  square_hd: { width: 720, height: 720, label: "Square HD (720×720)", aspect: 1 },
};

export const getExportResolution = (format) => EXPORT_RESOLUTIONS[format] || EXPORT_RESOLUTIONS.landscape;

export const exportVideo = async (personalization, format, onProgress, width, height, containerFormat = "mp4", options = {}) => {
  // ---- MP4 path: WebCodecs H.264 → MP4 muxer (deterministic) ----
  if (containerFormat === "mp4") {
    return exportVideoWebCodecs(personalization, format, onProgress, width, height, options);
  }

  // ---- WebM path: MediaRecorder VP9/VP8 → WebM (non-deterministic duration) ----
  if (containerFormat === "webm") {
    return exportVideoWebCodecsWebM(personalization, format, onProgress, width, height, options.preferredCodec || null, options);
  }

  throw new Error(`Unsupported container format: ${containerFormat}`);
};

// MediaRecorder encoding path (shared by MP4 fallback and WebM)
// Duration is NOT deterministic — MediaRecorder timestamps by wall-clock time.
export const exportVideoMediaRecorder = async (personalization, format, onProgress, width, height, mimeType, mimeLabel, extension) => {
  const targetWidth = width || (getExportResolution(format)?.width || 1920);
  const targetHeight = height || (getExportResolution(format)?.height || 1080);
  const preset = personalization.preset || { base: "#7a0e26", tip: "#f03a5e" };
  const fps = 30;
  const totalFrames = DURATION * fps;

  const animation = new EternalRoseAnimation({
    width: targetWidth,
    height: targetHeight,
    personalization,
    showWatermark: false,
    preset,
  });
  animation.startExport();

  animation.seek(0);
  animation.canvas.style.display = "block";
  animation.canvas.style.position = "fixed";
  animation.canvas.style.left = "0";
  animation.canvas.style.top = "0";
  animation.canvas.style.width = `${targetWidth}px`;
  animation.canvas.style.height = `${targetHeight}px`;
  animation.canvas.style.zIndex = "-1";
  animation.canvas.style.pointerEvents = "none";
  document.body.appendChild(animation.canvas);

  animation.renderer.render(animation.scene, animation.camera);

  const stream = animation.canvas.captureStream(fps);
  const videoTracks = stream.getVideoTracks();
  if (videoTracks.length === 0) {
    animation.dispose();
    throw new Error("Canvas captureStream produced no video tracks");
  }

  let mediaRecorder;
  try {
    mediaRecorder = new MediaRecorder(stream, { mimeType });
  } catch (e) {
    animation.dispose();
    throw new Error(`MediaRecorder initialization failed for ${mimeType}: ${e.message}`);
  }

  const chunks = [];
  let recordingStopped = false;
  let frameIndex = 0;

  return new Promise((resolve, reject) => {
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.onerror = (e) => {
      if (!recordingStopped) {
        recordingStopped = true;
        if (rafId.current) clearTimeout(rafId.current);
        animation.dispose();
        reject(new Error(`MediaRecorder error: ${e.error?.message || 'Unknown error'}`));
      }
    };

    mediaRecorder.onstop = () => {
      if (recordingStopped) return;
      recordingStopped = true;
      if (rafId.current) clearTimeout(rafId.current);

      const blob = new Blob(chunks, { type: mimeType });

      if (blob.size === 0) {
        animation.dispose();
        reject(new Error("Recording produced empty file (0 bytes)"));
        return;
      }

      animation.dispose();
      resolve({
        blob,
        mimeType,
        mimeLabel,
        extension,
        width: targetWidth,
        height: targetHeight,
        frameCount: frameIndex,
        fps,
        durationMs: null, // MediaRecorder duration is wall-clock based, not deterministic
      });
    };

    mediaRecorder.start();

    let rafId = { current: null };
    const frameIntervalMs = 1000 / fps;

    const renderFrame = () => {
      if (recordingStopped) {
        if (mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
        return;
      }

      if (frameIndex >= totalFrames) {
        animation.seek(DURATION);
        if (onProgress) {
          onProgress(100);
        }
        if (mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
        return;
      }

      const simTime = frameIndex / fps;
      animation.seek(simTime);

      if (onProgress) {
        onProgress((simTime / DURATION) * 100);
      }

      frameIndex += 1;
      rafId.current = setTimeout(renderFrame, frameIntervalMs);
    };

    rafId.current = setTimeout(renderFrame, 0);

    void setTimeout(() => {
      if (!recordingStopped) {
        recordingStopped = true;
        if (rafId.current) clearTimeout(rafId.current);
        if (mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
      }
    }, DURATION * 1000 + 30000);
  });
};

// Browser capability detection for export formats
export const detectExportCapabilities = async (width = 1920, height = 1080) => {
  const capabilities = {
    webcodecs: typeof window.VideoEncoder !== "undefined",
    canvasCaptureStream: typeof HTMLCanvasElement.prototype.captureStream === "function",
    mediaRecorder: typeof window.MediaRecorder !== "undefined",
    mp4: {
      webcodecsH264: false,
      mediaRecorder: false,
    },
    webm: {
      vp9: false,
      vp8: false,
      generic: false,
      mediaRecorderVp9: false,
      mediaRecorderVp8: false,
    },
  };

  // Check WebCodecs H.264 support (for deterministic MP4)
  if (capabilities.webcodecs) {
    try {
      const probe = await window.VideoEncoder.isConfigSupported({
        codec: "avc1.42E028",
        width,
        height,
        bitrate: resolveExportBitrate(width, height),
        framerate: 30,
        latencyMode: "realtime",
        hardwareAcceleration: "prefer-software",
        avc: { format: "annexb" },
      });
      capabilities.mp4.webcodecsH264 = Boolean(probe?.supported);
    } catch {
      capabilities.mp4.webcodecsH264 = false;
    }
  }

  // Check MediaRecorder MP4 support
  if (capabilities.mediaRecorder) {
    capabilities.mp4.mediaRecorder = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E") || MediaRecorder.isTypeSupported("video/mp4");
  }

  if (capabilities.webcodecs) {
    for (const candidate of [
      { key: "vp9", codec: "vp09.00.10.08" },
      { key: "vp8", codec: "vp8" },
    ]) {
      try {
        const probe = await window.VideoEncoder.isConfigSupported({
          codec: candidate.codec,
          width,
          height,
          bitrate: resolveExportBitrate(width, height),
          framerate: 30,
          latencyMode: "realtime",
          hardwareAcceleration: "prefer-software",
        });
        capabilities.webm[candidate.key] = Boolean(probe?.supported);
      } catch {
        capabilities.webm[candidate.key] = false;
      }
    }
  }

  if (capabilities.mediaRecorder) {
    capabilities.webm.mediaRecorderVp9 = MediaRecorder.isTypeSupported("video/webm;codecs=vp9");
    capabilities.webm.mediaRecorderVp8 = MediaRecorder.isTypeSupported("video/webm;codecs=vp8");
    capabilities.webm.generic = MediaRecorder.isTypeSupported("video/webm");
  }

  return capabilities;
};
