// 3D holiday present (three.js): drop-in, idle, and unwrap animation.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const C = {
  teal: "#28C8D2",
  darkTeal: "#008F98",
  green: "#A8DB31",
  darkGreen: "#84BD00",
  navy: "#003057",
  darkNavy: "#001729",
  white: "#FFFFFF",
};

// ---------- small helpers ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const easeOutBounce = (x) => {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
const seg = (t, a, b) => clamp01((t - a) / (b - a)); // progress of t within [a,b]

// Box-projected UVs so the wrapping-paper pattern has the same scale on every face.
function boxProjectUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u * scale, v * scale);
  }
  uv.needsUpdate = true;
  return geo;
}

function drawFlake(g, x, y, r, color, lw) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, -r);
    g.moveTo(0, -r * 0.55); g.lineTo(-r * 0.25, -r * 0.78);
    g.moveTo(0, -r * 0.55); g.lineTo(r * 0.25, -r * 0.78);
    g.stroke();
  }
  g.restore();
}

function paperTexture(renderer) {
  const s = 1024, step = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  g.fillStyle = "#0098A2";
  g.fillRect(0, 0, s, s);

  // fine diagonal pinstripes
  g.save();
  g.globalAlpha = 0.07;
  g.strokeStyle = "#FFFFFF";
  g.lineWidth = 10;
  for (let i = -s; i <= s * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i - s, s); g.stroke(); }
  g.restore();

  // staggered snowflakes + green dots, tiled so the texture repeats seamlessly
  for (let row = 0, y = 0; y <= s; row++, y += step) {
    const ox = row % 2 ? step / 2 : 0;
    for (let x = -step; x <= s + step; x += step) {
      drawFlake(g, x + ox, y, 30, "rgba(255,255,255,.92)", 5);
      g.fillStyle = C.green;
      g.beginPath(); g.arc(x + ox + step / 2, y + step / 2, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(40,200,210,.9)";
      g.beginPath(); g.arc(x + ox + step / 2, y, 4, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function radialTexture(inner, outer = "rgba(0,0,0,0)") {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function verticalFadeTexture() {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 256, 0, 0); // canvas bottom = uv.y 0
  grad.addColorStop(0, "#FFFFFF");
  grad.addColorStop(0.35, "#888888");
  grad.addColorStop(1, "#000000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  return new THREE.CanvasTexture(c);
}

// A flat ribbon strip following a curve. widthAt(t) -> scalar, dirAt(t, tangent) -> width direction.
function ribbonStrip(points, widthAt, dirAt, segs = 80) {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.5);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const w = dirAt(t, tan).normalize().multiplyScalar(widthAt(t) / 2);
    pos.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z);
    uv.push(t, 0, t, 1);
    if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------- scene ----------
export function createGift(canvas, { reduceMotion = false, onLanded, onOpened } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps brand colors true
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // Lights
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(3.5, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const rim = new THREE.DirectionalLight(C.teal, 3.2);
  rim.position.set(-5, 3.5, -4);
  scene.add(rim);

  const rim2 = new THREE.DirectionalLight(C.green, 1.4);
  rim2.position.set(5, 2, -3);
  scene.add(rim2);

  scene.add(new THREE.HemisphereLight(0xcfefff, 0x001729, 0.7));

  const innerLight = new THREE.PointLight("#EFFFC8", 0, 7, 1.6);
  innerLight.position.set(0, 2.2, 0);
  scene.add(innerLight);

  // Ground: shadow catcher + soft glow pool
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ color: C.darkNavy, opacity: 0.45 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({ map: radialTexture("rgba(40,200,210,.55)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.005;
  scene.add(pool);

  // Materials
  const paperMap = paperTexture(renderer);
  const paper = new THREE.MeshPhysicalMaterial({
    map: paperMap, roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28,
  });
  const ribbon = new THREE.MeshPhysicalMaterial({
    color: C.green, roughness: 0.32, metalness: 0.1,
    sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color(C.green),
    clearcoat: 0.5, clearcoatRoughness: 0.15,
  });
  const ribbonDS = ribbon.clone();
  ribbonDS.side = THREE.DoubleSide;

  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };

  // ---- Gift ----
  const W = 2, H = 1.6, D = 2, BAND = 0.36;
  const gift = new THREE.Group();
  scene.add(gift);

  const box = mesh(boxProjectUV(new RoundedBoxGeometry(W, H, D, 5, 0.06), 0.55), paper);
  box.position.y = H / 2;
  gift.add(box);
  const bandA = mesh(new THREE.BoxGeometry(W + 0.03, H, BAND), ribbon); bandA.position.y = H / 2;
  const bandB = mesh(new THREE.BoxGeometry(BAND, H, D + 0.03), ribbon); bandB.position.y = H / 2;
  gift.add(bandA, bandB);

  // glowing interior (seen once the lid is off)
  const interior = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.08, D - 0.08),
    new THREE.MeshBasicMaterial({ color: "#F2FFD9", transparent: true, opacity: 0 })
  );
  interior.rotation.x = -Math.PI / 2;
  interior.position.y = H + 0.003;
  gift.add(interior);

  // tissue paper that pops out
  const tissueMat = new THREE.MeshStandardMaterial({
    color: "#FFFFFF", emissive: "#F2FFD9", emissiveIntensity: 0.55, roughness: 0.85,
    side: THREE.DoubleSide, transparent: true, opacity: 0.9,
  });
  const tissue = new THREE.Group();
  tissue.position.y = H;
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.0, 1, 1), tissueMat);
    s.geometry.translate(0, 0.5, 0);
    const holder = new THREE.Group();
    holder.rotation.y = i * Math.PI / 2 + Math.PI / 4;
    s.position.z = 0.55;
    s.rotation.x = 0.55;
    holder.add(s);
    tissue.add(holder);
  }
  tissue.scale.setScalar(0.001);
  tissue.visible = false;
  gift.add(tissue);

  // Lid
  const LH = 0.4, LW = W + 0.14, LD = D + 0.14;
  const lid = new THREE.Group();
  const lidBaseY = H + LH / 2 - 0.07;
  lid.position.y = lidBaseY;
  lid.add(mesh(boxProjectUV(new RoundedBoxGeometry(LW, LH, LD, 5, 0.05), 0.55), paper));
  lid.add(mesh(new THREE.BoxGeometry(LW + 0.025, LH + 0.012, BAND), ribbon));
  lid.add(mesh(new THREE.BoxGeometry(BAND, LH + 0.012, LD + 0.025), ribbon));
  gift.add(lid);

  // Bow (sits on the lid)
  const bow = new THREE.Group();
  bow.position.y = LH / 2 + 0.005;
  bow.scale.setScalar(1.15);
  lid.add(bow);

  const loopPts = [
    [0, 0, 0], [0.22, 0.26, 0], [0.56, 0.48, 0], [0.9, 0.44, 0], [1.0, 0.22, 0], [0.78, 0.04, 0], [0.3, 0.0, 0], [0, 0.02, 0],
  ].map((p) => new THREE.Vector3(...p));
  const loopGeo = ribbonStrip(
    loopPts,
    (t) => BAND * (0.45 + 0.55 * Math.sin(Math.PI * t)),
    () => new THREE.Vector3(0, 0, 1)
  );
  const loops = [
    { ang: 0, tilt: 0.35, s: 1 },
    { ang: Math.PI, tilt: 0.35, s: 1 },
    { ang: Math.PI / 2, tilt: 0.75, s: 0.82 },
    { ang: -Math.PI / 2, tilt: 0.75, s: 0.82 },
  ];
  const bowParts = []; // popped in one by one during the entrance
  loops.forEach(({ ang, tilt, s }) => {
    const holder = new THREE.Group();
    bowParts.push(holder);
    holder.rotation.y = ang;
    const m = mesh(loopGeo, ribbonDS);
    m.rotation.z = tilt;
    m.rotation.x = 0.18;
    m.scale.setScalar(s);
    holder.add(m);
    bow.add(holder);
  });

  // tails draping over the front edge
  [-1, 1].forEach((side) => {
    const ex = 0.42 * side;
    const pts = [
      [0, 0.03, 0], [ex * 0.3, 0.02, 0.4], [ex * 0.7, 0.01, 0.8], [ex * 0.9, -0.04, LD / 2 - 0.02],
      [ex * 0.95, -0.25, LD / 2 + 0.03], [ex, -0.55, LD / 2 + 0.05],
    ].map((p) => new THREE.Vector3(...p));
    const dir = new THREE.Vector3(1, 0, -ex / (LD / 2)).normalize();
    const tail = mesh(ribbonStrip(pts, () => BAND * 0.8, () => dir.clone(), 60), ribbonDS);
    tail.rotation.y = side > 0 ? -0.35 : 0.35;
    bow.add(tail);
    bowParts.unshift(tail); // tails unroll first, then the loops
  });

  const knot = mesh(new THREE.SphereGeometry(0.2, 32, 16), ribbon);
  knot.scale.set(1.05, 0.72, 1.05);
  knot.position.y = 0.09;
  bow.add(knot);
  bowParts.push(knot);

  // ---- Entrance effects: spiral of light, flash, ground shockwave ----
  const SWIRL = 320;
  const swirlSeed = Array.from({ length: SWIRL }, () => ({
    a: Math.random() * Math.PI * 2,
    r: 2.6 + Math.random() * 3.2,
    y: Math.random() * 4.2 - 0.6,
    sp: 3 + Math.random() * 3,
    d: Math.random() * 0.25, // stagger
  }));
  const swirlPos = new Float32Array(SWIRL * 3);
  const swirlGeo = new THREE.BufferGeometry();
  swirlGeo.setAttribute("position", new THREE.BufferAttribute(swirlPos, 3));
  const swirlColors = new Float32Array(SWIRL * 3);
  const swirlPalette = [C.green, C.teal, C.white].map((c) => new THREE.Color(c));
  for (let i = 0; i < SWIRL; i++) swirlPalette[i % 3].toArray(swirlColors, i * 3);
  swirlGeo.setAttribute("color", new THREE.BufferAttribute(swirlColors, 3));
  const swirl = new THREE.Points(swirlGeo, new THREE.PointsMaterial({
    size: 0.42, map: radialTexture("rgba(255,255,255,1)"), vertexColors: true,
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  swirl.frustumCulled = false;
  scene.add(swirl);

  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(240,255,215,1)"), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  flash.position.set(0, 1.1, 0);
  scene.add(flash);

  const ringTex = (() => {
    const s = 256, c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(s / 2, s / 2, s * 0.32, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(168,219,49,0)");
    grad.addColorStop(0.6, "rgba(200,240,120,1)");
    grad.addColorStop(1, "rgba(40,200,210,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const shock = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  shock.rotation.x = -Math.PI / 2;
  shock.position.y = 0.02;
  scene.add(shock);

  // Light beam out of the open box
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 0.85, 5, 48, 1, true).translate(0, 2.5, 0),
    new THREE.MeshBasicMaterial({
      color: "#E9FFC2", alphaMap: verticalFadeTexture(), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  beam.position.y = H;
  beam.scale.y = 0.001;
  gift.add(beam);

  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(240,255,210,1)"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  flare.position.y = H + 0.3;
  flare.scale.setScalar(0.1);
  gift.add(flare);

  // Twinkling sparkles around the gift
  const sparkCount = 70;
  const sparkPos = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    const a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 1.6;
    sparkPos.set([Math.cos(a) * r, 0.2 + Math.random() * 3.2, Math.sin(a) * r * 0.7], i * 3);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    size: 0.16, map: radialTexture("rgba(255,255,255,1)"), color: "#E8FFC0",
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(sparks);

  // 3D confetti
  const CONF = 240;
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.11, 0.06),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0.35, roughness: 0.4 }),
    CONF
  );
  const palette = [C.green, C.teal, C.white, C.darkGreen, "#D9E6EC"].map((c) => new THREE.Color(c));
  const cf = Array.from({ length: CONF }, (_, i) => {
    confetti.setColorAt(i, palette[i % palette.length]);
    return { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), vr: new THREE.Vector3(), alive: false };
  });
  const dummy = new THREE.Object3D();
  const hideAllConfetti = () => {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < CONF; i++) confetti.setMatrixAt(i, dummy.matrix);
    confetti.instanceMatrix.needsUpdate = true;
  };
  hideAllConfetti();
  confetti.frustumCulled = false;
  scene.add(confetti);

  function burstConfetti() {
    cf.forEach((c) => {
      c.alive = true;
      c.p.set((Math.random() - 0.5) * 1.6, H + 0.2, (Math.random() - 0.5) * 1.6);
      const a = Math.random() * Math.PI * 2, out = 1 + Math.random() * 3.2;
      c.v.set(Math.cos(a) * out, 6 + Math.random() * 6, Math.sin(a) * out);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.vr.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    });
  }
  function stepConfetti(dt) {
    let any = false;
    cf.forEach((c, i) => {
      if (!c.alive) return;
      any = true;
      c.v.y -= 9 * dt;
      c.v.multiplyScalar(1 - 1.4 * dt);
      c.p.addScaledVector(c.v, dt);
      c.r.x += c.vr.x * dt; c.r.y += c.vr.y * dt; c.r.z += c.vr.z * dt;
      if (c.p.y < -0.5) c.alive = false;
      dummy.position.copy(c.p);
      dummy.rotation.copy(c.r);
      dummy.scale.setScalar(c.alive ? 1 : 0);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    });
    if (any) confetti.instanceMatrix.needsUpdate = true;
  }

  // ---- Camera framing ----
  const camTarget = new THREE.Vector3();
  const camBase = new THREE.Vector3();
  let camPush = 0; // 0..1 dolly-in after opening

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const portrait = camera.aspect < 1;
    const giftW = 3.0, giftH = 3.1;
    const dW = giftW / ((portrait ? 0.84 : 0.5) * 2 * t * camera.aspect);
    const dH = giftH / ((portrait ? 0.46 : 0.5) * 2 * t);
    const d = Math.max(dW, dH);
    const visH = 2 * t * d;
    const yFrac = portrait ? 0.6 : 0.64; // where the gift's middle sits, from the top of the screen
    camTarget.set(0, 1.25 + (yFrac - 0.5) * visH, 0);
    camBase.set(0, camTarget.y + d * 0.3, d);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // ---- State machine ----
  const BASE_YAW = -0.5;
  let state = "hidden";
  let t0 = 0;
  let hover = false;
  let lidVel, lidSpin, bowVel, bowSpin;
  let openedFired = false;
  gift.visible = false;
  const clock = new THREE.Clock();

  // Entrance: light spirals in, flashes, and the present wraps itself.
  function reveal() {
    state = "building";
    t0 = clock.elapsedTime;
    bandA.scale.y = bandB.scale.y = 0.001;
    lid.visible = false;
    bowParts.forEach((p) => p.scale.setScalar(0.001));
    gift.scale.setScalar(0.001);
  }
  let sweep = 0; // 1 = camera at its starting orbit angle, 0 = settled in front

  // Put everything back the way it was, then run the entrance again.
  function replay() {
    gift.add(lid);
    lid.position.set(0, lidBaseY, 0);
    lid.rotation.set(0, 0, 0);
    lid.visible = true;
    lid.add(bow);
    bow.position.set(0, LH / 2 + 0.005, 0);
    bow.rotation.set(0, 0, 0);
    bow.visible = true;
    lidVel = lidSpin = bowVel = bowSpin = undefined;
    openedFired = false;
    cf.burst = false;
    cf.forEach((c) => { c.alive = false; });
    hideAllConfetti();
    interior.material.opacity = 0;
    innerLight.intensity = 0;
    beam.material.opacity = 0;
    beam.scale.y = 0.001;
    flare.material.opacity = 0;
    flare.scale.setScalar(0.1);
    tissue.scale.setScalar(0.001);
    tissue.visible = false;
    camPush = 0;
    hover = false;
    gift.position.set(0, 0, 0);
    gift.rotation.set(0, BASE_YAW, 0);
    swirl.visible = flash.visible = shock.visible = true;
    reveal();
  }

  function open() {
    if (state !== "idle") return;
    state = "opening";
    t0 = clock.elapsedTime;
    tissue.visible = true;
  }

  function launchLid() {
    scene.attach(lid);
    lidVel = new THREE.Vector3(-3.2, 10, 0.6);
    lidSpin = new THREE.Vector3(1.8, 1.4, 2.4);
  }
  function launchBow() {
    scene.attach(bow);
    bowVel = new THREE.Vector3(2.4, 12, 0.4);
    bowSpin = new THREE.Vector3(-1.5, 5, 1.2);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function hitTest(clientX, clientY) {
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(gift, true).length > 0;
  }
  function setHover(v) { hover = v; }

  function tick() {
    const dt = Math.min(clock.getDelta(), 1 / 30);
    const now = clock.elapsedTime;
    const t = now - t0;

    sparks.rotation.y += dt * 0.08;
    sparks.material.opacity = state === "hidden" ? 0 : 0.55 + Math.sin(now * 2.4) * 0.25;
    pool.material.opacity = 0.75 + Math.sin(now * 1.6) * 0.2;

    if (state === "building") {
      // reduced motion: jump straight to the finished present
      const T = reduceMotion ? 100 : t;

      // 1) sparks spiral inward to where the box will be
      const sw = seg(T, 0, 0.95);
      swirl.material.opacity = sw < 1 ? Math.min(1, sw * 5) : 0;
      if (sw < 1) {
        for (let i = 0; i < SWIRL; i++) {
          const s = swirlSeed[i];
          const p = easeInCubic(clamp01((sw - s.d) / (1 - s.d)));
          const r = s.r * (1 - p) + 0.05;
          const a = s.a + p * s.sp;
          swirlPos[i * 3] = Math.cos(a) * r;
          swirlPos[i * 3 + 1] = 1.0 + (s.y - 1.0) * (1 - p);
          swirlPos[i * 3 + 2] = Math.sin(a) * r;
        }
        swirlGeo.attributes.position.needsUpdate = true;
      }

      // 2) flash where they meet
      const fl = seg(T, 0.78, 1.25);
      flash.material.opacity = fl > 0 && fl < 1 ? Math.sin(fl * Math.PI) : 0;
      flash.scale.setScalar(0.5 + easeOutCubic(fl) * 7);

      // 3) the box spins up out of the light
      if (T >= 0.82) gift.visible = true;
      gift.scale.setScalar(Math.max(0.001, easeOutBack(seg(T, 0.82, 1.45))));
      gift.rotation.y = BASE_YAW - 3.4 * (1 - easeOutCubic(seg(T, 0.82, 2.1)));

      // 4) ribbon wraps around it
      bandA.scale.y = Math.max(0.001, easeOutCubic(seg(T, 1.05, 1.4)));
      bandB.scale.y = Math.max(0.001, easeOutCubic(seg(T, 1.15, 1.5)));

      // 5) lid drops on with a bounce, sending a shockwave across the ground
      if (T >= 1.3) lid.visible = true;
      lid.position.y = lidBaseY + 2.6 * (1 - easeOutBounce(seg(T, 1.3, 1.95)));
      const sk = seg(T, 1.53, 2.35);
      shock.material.opacity = sk > 0 && sk < 1 ? 1 - easeOutCubic(sk) : 0;
      shock.scale.setScalar(1 + easeOutCubic(sk) * 8);
      gift.position.y = sk > 0 && sk < 0.25 ? -Math.sin((sk / 0.25) * Math.PI) * 0.04 : 0;

      // 6) bow tails unroll, then the loops pop open one by one
      bowParts.forEach((part, i) => {
        part.scale.setScalar(Math.max(0.001, easeOutBack(seg(T, 1.75 + i * 0.08, 2.2 + i * 0.08))));
      });

      if (T >= 2.7) {
        state = "idle";
        t0 = now;
        swirl.visible = flash.visible = shock.visible = false;
        onLanded && onLanded();
      }
    } else if (state === "idle") {
      gift.rotation.y = BASE_YAW + Math.sin(t * 0.7) * 0.22;
      // every few seconds the lid hops, like something inside wants out
      const cyc = t % 3.2;
      const hop = cyc > 2.6 ? Math.sin(((cyc - 2.6) / 0.6) * Math.PI * 2) : 0;
      lid.position.y = lidBaseY + Math.max(0, hop) * 0.14;
      lid.rotation.z = hop * 0.04;
      gift.rotation.z = hop * 0.015;
      const s = THREE.MathUtils.lerp(gift.scale.x, hover ? 1.04 : 1, 0.15);
      gift.scale.setScalar(s);
    } else if (state === "opening" || state === "open") {
      const shakeEnd = reduceMotion ? 0 : 0.55;
      const sh = seg(t, 0, shakeEnd);
      gift.rotation.z = state === "opening" && sh < 1 ? Math.sin(t * 48) * 0.05 * sh : gift.rotation.z * 0.9;
      gift.rotation.y += (BASE_YAW + 0.15 - gift.rotation.y) * 0.04 + (state === "open" ? dt * 0.15 : 0);
      if (sh < 1) gift.scale.setScalar(1 + 0.05 * Math.sin(sh * Math.PI));
      else gift.scale.setScalar(1);

      if (t >= shakeEnd && !bowVel) launchBow();
      if (t >= shakeEnd + 0.08 && !lidVel) launchLid();
      if (bowVel) {
        bowVel.y -= 14 * dt;
        bow.position.addScaledVector(bowVel, dt);
        bow.rotation.x += bowSpin.x * dt; bow.rotation.y += bowSpin.y * dt; bow.rotation.z += bowSpin.z * dt;
        if (bow.position.y > 30 || bow.position.y < -10) bow.visible = false;
      }
      if (lidVel) {
        lidVel.y -= 12 * dt;
        lid.position.addScaledVector(lidVel, dt);
        lid.rotation.x += lidSpin.x * dt; lid.rotation.y += lidSpin.y * dt; lid.rotation.z += lidSpin.z * dt;
        if (lid.position.y < -10 || lid.position.y > 30) lid.visible = false;
      }

      // light pours out
      const lt = seg(t, shakeEnd + 0.1, shakeEnd + 0.7);
      const pulse = 0.85 + Math.sin(now * 3) * 0.15;
      interior.material.opacity = easeOutCubic(lt);
      innerLight.intensity = 30 * easeOutCubic(lt) * pulse;
      beam.material.opacity = 0.22 * easeOutCubic(lt) * pulse;
      beam.scale.y = Math.max(0.001, easeOutCubic(lt));
      beam.rotation.y += dt * 0.3;
      const fl = seg(t, shakeEnd + 0.1, shakeEnd + 0.5);
      flare.material.opacity = fl < 1 ? Math.sin(fl * Math.PI) * 1 + fl * 0.5 : 0.5 * pulse;
      flare.scale.setScalar(0.5 + (fl < 1 ? fl * 7 : 3.2 * pulse));
      tissue.scale.setScalar(Math.max(0.001, easeOutBack(seg(t, shakeEnd + 0.15, shakeEnd + 0.65))));

      if (t >= shakeEnd + 0.15 && !cf.burst) { cf.burst = true; burstConfetti(); }
      camPush = easeOutCubic(seg(t, shakeEnd + 0.2, shakeEnd + 1.8));

      if (state === "opening" && t >= shakeEnd + (reduceMotion ? 0.2 : 1.0) && !openedFired) {
        openedFired = true;
        state = "open";
        onOpened && onOpened();
      }
    }

    stepConfetti(dt);

    // camera: sweeping orbit during the entrance, gentle drift after, dolly in on open
    if (state === "hidden") sweep = 1;
    else if (state === "building") sweep = reduceMotion ? 0 : 1 - easeInOutCubic(seg(t, 0, 2.8));
    else sweep = 0;
    const ang = sweep * 1.05;
    const off = camBase.clone().sub(camTarget).multiplyScalar(1 + sweep * 0.12);
    off.y -= sweep * 2.2; // start low, rise as it settles
    off.applyAxisAngle(THREE.Object3D.DEFAULT_UP, ang);
    camera.position.set(
      camTarget.x + off.x + Math.sin(now * 0.3) * 0.25,
      camTarget.y + off.y + camPush * 1.2,
      camTarget.z + off.z - camPush * camBase.z * 0.18
    );
    camera.lookAt(camTarget.x, camTarget.y + camPush * 0.6, camTarget.z);

    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);

  // Compile every shader and upload every texture before the entrance plays, so the
  // first frames on a phone don't hitch. Runs while the loader covers the screen.
  async function warmup() {
    const hidden = [gift, tissue, swirl, flash, shock, sparks].filter((o) => !o.visible);
    const tissueWas = tissue.visible;
    gift.visible = true;
    tissue.visible = true;
    [swirl, flash, shock, sparks].forEach((o) => { o.visible = true; });
    // one confetti piece on screen so its material compiles too
    dummy.position.set(0, 1, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    confetti.setMatrixAt(0, dummy.matrix);
    confetti.instanceMatrix.needsUpdate = true;
    try {
      if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
      else renderer.compile(scene, camera);
    } catch { /* compile is only an optimisation */ }
    renderer.render(scene, camera); // shadow-map + texture upload happen on a real render
    hidden.forEach((o) => { o.visible = false; });
    tissue.visible = tissueWas;
    hideAllConfetti();
    renderer.render(scene, camera);
  }

  // debug only (?debug): freeze the clock at a time into the current animation
  const freezeAt = (sec) => { renderer.setAnimationLoop(null); t0 = clock.elapsedTime - sec; clock.getDelta(); tick(); };
  return { reveal, replay, open, warmup, freezeAt, hitTest, setHover, resize, camera, renderer, get state() { return state; } };
}
