// 3D Flight Simulator — plain JavaScript + three.js.
// Units: metres, seconds, kilograms. The plane's nose points toward its local -Z.
import * as THREE from "three";

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const FT = 3.28084, KT = 1.94384;

// ---------- procedural world ----------
function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), u), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
function fbm(x, z, oct) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, z); n += a; x = x * 2.03 + 17.1; z = z * 2.03 + 9.3; a *= 0.5; }
  return s / n;
}
const AIRPORT_H = 18, RW_LEN = 1500, RW_W = 40;
function heightAt(x, z) {
  const n = fbm(x * 0.00035 + 10, z * 0.00035 + 10, 5);
  const ridge = 1 - Math.abs(fbm(x * 0.0006 + 50, z * 0.0006 + 50, 4) * 2 - 1);
  const mask = smooth(0.48, 0.66, fbm(x * 0.00018 + 90, z * 0.00018 + 90, 3));
  let h = (n - 0.46) * 520 + mask * ridge * ridge * 1500 + fbm(x * 0.012, z * 0.012, 2) * 10;
  const d = Math.hypot(Math.max(Math.abs(x) - 90, 0), Math.max(Math.abs(z) - RW_LEN / 2 - 150, 0));
  return lerp(AIRPORT_H, h, smooth(150, 1500, d));
}
const groundAt = (x, z) => Math.max(heightAt(x, z), 0);
function normalAt(x, z, out) {
  const e = 6;
  out.set(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize();
  return out;
}
const onRunway = (x, z) => Math.abs(x) < 24 && Math.abs(z) < RW_LEN / 2 + 30;

// ---------- renderer / scene ----------
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0xbfd9f2);
scene.fog = new THREE.Fog(HORIZON, 900, 5200);
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 9000);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize); resize();

const SUN = new THREE.Vector3(0.5, 0.55, -0.67).normalize();
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6a7a5a, 1.1);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.4);
sunLight.position.copy(SUN);
scene.add(sunLight);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(7000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x2a6fd6) }, hor: { value: HORIZON }, sunDir: { value: SUN }, sunAmt: { value: 1 }, flash: { value: 0 }, sunC: { value: new THREE.Color(1, 0.9, 0.7) }, glow: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `varying vec3 vP; uniform vec3 top, hor, sunDir; uniform float sunAmt, flash, glow; uniform vec3 sunC;
      void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(hor, top, pow(h, 0.55));
        float s = max(dot(normalize(vP), sunDir), 0.0); c += sunC*(pow(s,700.0)*4.0 + pow(s,10.0)*0.22)*sunAmt;
        vec2 hd = normalize(vP.xz + 1e-4); vec2 sd = normalize(sunDir.xz + 1e-4); c += sunC * pow(max(dot(hd, sd), 0.0), 3.0) * pow(1.0 - h, 3.0) * glow; c += vec3(0.75,0.8,1.0)*flash;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }),
);
sky.renderOrder = -1;
scene.add(sky);

const STAR_COUNT = 1800, starArr = new Float32Array(STAR_COUNT * 3);
for (let i = 0; i < STAR_COUNT; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u) * 6500; starArr[i * 3] = Math.cos(a) * r; starArr[i * 3 + 1] = Math.abs(u) * 6500 * 0.98 + 120; starArr[i * 3 + 2] = Math.sin(a) * r; }
const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute("position", new THREE.BufferAttribute(starArr, 3));
const starPts = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
starPts.renderOrder = -1; starPts.frustumCulled = false; scene.add(starPts);
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x1f6a99, roughness: 0.18, metalness: 0.1 }),
);
scene.add(water);

// ---------- terrain chunks ----------
const CHUNK = 1000, RES = 56, RAD = 3;
const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const townMat = new THREE.PointsMaterial({ color: 0xffd890, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
const treeGeo = new THREE.ConeGeometry(4, 15, 6).translate(0, 7.5, 0);
const treeMat = new THREE.MeshLambertMaterial({ color: 0x2c6a35 });
const chunks = new Map();
const cGrass = new THREE.Color(0x4f8a3a), cGrass2 = new THREE.Color(0x7a9a45), cSand = new THREE.Color(0xd8c78a),
  cRock = new THREE.Color(0x7a746b), cSnow = new THREE.Color(0xf2f6fa), cSea = new THREE.Color(0x6d6a50), cTmp = new THREE.Color();

function buildChunk(cx, cz) {
  const x0 = cx * CHUNK, z0 = cz * CHUNK, step = CHUNK / RES, M = RES + 3;
  const H = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) H[j * M + i] = heightAt(x0 + (i - 1) * step - CHUNK / 2, z0 + (j - 1) * step - CHUNK / 2);
  const n = RES + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[(j + 1) * M + i + 1];
    pos[k * 3] = i * step - CHUNK / 2; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * step - CHUNK / 2;
    const nx = H[(j + 1) * M + i] - H[(j + 1) * M + i + 2], nz = H[j * M + i + 1] - H[(j + 2) * M + i + 1], l = Math.hypot(nx, 2 * step, nz);
    nor[k * 3] = nx / l; nor[k * 3 + 1] = 2 * step / l; nor[k * 3 + 2] = nz / l;
    const wx = x0 + pos[k * 3], wz = z0 + pos[k * 3 + 2], slope = nor[k * 3 + 1], v = vnoise(wx * 0.01, wz * 0.01);
    if (h < 1) cTmp.copy(cSea);
    else if (h < 7) cTmp.copy(cSand);
    else { cTmp.copy(cGrass).lerp(cGrass2, v); if (h > 420) cTmp.lerp(cRock, smooth(420, 650, h)); if (h > 900) cTmp.lerp(cSnow, smooth(900, 1100, h)); }
    if (slope < 0.8) cTmp.lerp(cRock, smooth(0.8, 0.6, slope));
    // runway apron: gentle grey-green patch around the airport
    if (Math.abs(wx) < 70 && Math.abs(wz) < RW_LEN / 2 + 100) cTmp.lerp(cGrass2, 0.5);
    cTmp.multiplyScalar(0.9 + v * 0.2);
    col[k * 3] = cTmp.r; col[k * 3 + 1] = cTmp.g; col[k * 3 + 2] = cTmp.b;
  }
  const idx = new Uint32Array(RES * RES * 6);
  let p = 0;
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const grp = new THREE.Group();
  grp.position.set(x0, 0, z0);
  grp.add(new THREE.Mesh(g, terrainMat));

  // trees
  const spots = [];
  const nrm = new THREE.Vector3();
  for (let t = 0; t < 140; t++) {
    const wx = x0 + (hash(cx * 131 + t, cz * 7 + 1) - 0.5) * CHUNK, wz = z0 + (hash(cx * 17 + 3, cz * 131 + t) - 0.5) * CHUNK;
    if (fbm(wx * 0.0025 + 3, wz * 0.0025 + 3, 3) < 0.5) continue;
    if (Math.hypot(Math.max(Math.abs(wx) - 90, 0), Math.max(Math.abs(wz) - RW_LEN / 2 - 150, 0)) < 120) continue;
    const h = heightAt(wx, wz);
    if (h < 8 || h > 380 || normalAt(wx, wz, nrm).y < 0.88) continue;
    spots.push([wx - x0, h, wz - z0, 0.8 + hash(t, cx + cz) * 0.9]);
  }
  if (spots.length) {
    const im = new THREE.InstancedMesh(treeGeo, treeMat, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => { m.makeScale(s[3], s[3], s[3]).setPosition(s[0], s[1], s[2]); im.setMatrixAt(i, m); });
    im.frustumCulled = false;
    grp.add(im);
  }
  // village lights (visible after dark)
  const lp = [];
  for (let t = 0; t < 40; t++) {
    const wx = x0 + (hash(cx * 91 + t, cz * 13 + 5) - 0.5) * CHUNK, wz = z0 + (hash(cx * 29 + 7, cz * 97 + t) - 0.5) * CHUNK;
    if (fbm(wx * 0.0018 + 40, wz * 0.0018 + 40, 3) < 0.58) continue;
    const h = heightAt(wx, wz); if (h < 9 || h > 220 || normalAt(wx, wz, nrm).y < 0.93) continue;
    if (Math.hypot(Math.max(Math.abs(wx) - 90, 0), Math.max(Math.abs(wz) - RW_LEN / 2 - 150, 0)) < 150) continue;
    for (let k = 0; k < 9; k++) { const ox = (hash(t, k + cx) - 0.5) * 120, oz = (hash(k + cz, t) - 0.5) * 120; lp.push(wx - x0 + ox, heightAt(wx + ox, wz + oz) + 2, wz - z0 + oz); }
  }
  if (lp.length) { const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); const pts = new THREE.Points(lg, townMat); pts.frustumCulled = false; grp.add(pts); }
  scene.add(grp);
  chunks.set(cx + "," + cz, grp);
}
function dropChunk(key) {
  const grp = chunks.get(key);
  grp.traverse((o) => { if (o.isMesh && o.geometry !== treeGeo) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isPoints) o.geometry.dispose(); });
  scene.remove(grp); chunks.delete(key);
}
function updateChunks(px, pz, budget) {
  const ccx = Math.round(px / CHUNK), ccz = Math.round(pz / CHUNK), want = [];
  for (let dz = -RAD; dz <= RAD; dz++) for (let dx = -RAD; dx <= RAD; dx++) {
    if (dx * dx + dz * dz > (RAD + 0.5) ** 2) continue;
    if (!chunks.has(ccx + dx + "," + (ccz + dz))) want.push([dx * dx + dz * dz, ccx + dx, ccz + dz]);
  }
  want.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(budget, want.length); i++) buildChunk(want[i][1], want[i][2]);
  for (const key of [...chunks.keys()]) {
    const [cx, cz] = key.split(",").map(Number);
    if (Math.abs(cx - ccx) > RAD + 1 || Math.abs(cz - ccz) > RAD + 1) dropChunk(key);
  }
}

// ---------- airport ----------
function runwayTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 2048;
  const g = c.getContext("2d");
  g.fillStyle = "#3b3d42"; g.fillRect(0, 0, 128, 2048);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},0.03)`; g.fillRect(Math.random() * 128, Math.random() * 2048, 2 + Math.random() * 4, 2 + Math.random() * 8); }
  g.fillStyle = "#e8e8e8";
  for (let y = 190; y < 1860; y += 70) g.fillRect(60, y, 8, 40);
  for (const y of [40, 1990]) for (let k = 0; k < 6; k++) { g.fillRect(14 + k * 8, y - 20, 5, 40); g.fillRect(128 - 19 - k * 8, y - 20, 5, 40); }
  g.fillRect(4, 0, 4, 2048); g.fillRect(120, 0, 4, 2048);
  g.font = "bold 36px monospace"; g.textAlign = "center";
  g.save(); g.translate(64, 110); g.fillText("36", 0, 0); g.restore();
  g.save(); g.translate(64, 1940); g.rotate(Math.PI); g.fillText("18", 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const runway = new THREE.Mesh(new THREE.PlaneGeometry(RW_W, RW_LEN).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: runwayTexture() }));
runway.position.set(0, AIRPORT_H + 0.12, 0);
scene.add(runway);
const box = (w, h, d, color, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, AIRPORT_H + h / 2, z); scene.add(m); return m; };
box(30, 10, 40, 0xb9b2a5, -90, 0, 150); box(30, 10, 40, 0xb9b2a5, -90, 0, 210);
box(12, 6, 24, 0xd0d0d0, -70, 0, 20);
box(7, 22, 7, 0xd8d8d8, -100, 0, -60); box(11, 5, 11, 0x6fb7e0, -100, 22, -60);
const towerCab = box(11, 5, 11, 0x6fb7e0, -100, 22, -60); // (re-tinted at night below)
const airportLights = new THREE.Group(); scene.add(airportLights);
{
  const g = new THREE.SphereGeometry(0.8, 8, 6), mk = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false }), mW = mk(0xfff1c0), mG = mk(0x44ff77), mR = mk(0xff4040), mA = mk(0xffffff);
  const put = (m, x, z, y = 0.5) => { const l = new THREE.Mesh(g, m); l.position.set(x, AIRPORT_H + y, z); airportLights.add(l); };
  for (let z = -730; z <= 730; z += 50) { put(mW, -22, z); put(mW, 22, z); }
  for (let x = -20; x <= 20; x += 5) { put(mG, x, 748); put(mR, x, -748); }
  for (let z = 770; z <= 1250; z += 40) put(mA, 0, z, 0.8 + (z - 770) * 0.01);
  for (const z of [-400, 0, 400]) for (const x of [-3, 3]) put(mW, x, z, 0.3);
}
airportLights.visible = false;

// ---------- clouds ----------
function cloudTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  for (let i = 0; i < 14; i++) {
    const x = 30 + Math.random() * 68, y = 44 + Math.random() * 40, r = 18 + Math.random() * 22, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, opacity: 0.9 });
const CLOUD_R = 5000, clouds = [];
for (let i = 0; i < 110; i++) {
  const s = new THREE.Sprite(cloudMat);
  const w = 500 + Math.random() * 900; s.scale.set(w, w * 0.45, 1);
  s.position.set((Math.random() * 2 - 1) * CLOUD_R, 900 + Math.random() * 900, (Math.random() * 2 - 1) * CLOUD_R);
  scene.add(s); clouds.push(s);
}

// ---------- the planes ----------
const PLANES = {
  trainer: { name: "TRAINER", tag: "Forgiving all-rounder", sz: 1, mass: 1100, wing: 16, tmax: 4800, v0: 125, cd0: 0.03, k: 0.065, cl0: 0.3, stallA: 15,
    rate: [0.85, 1.4, 0.45], effV: 32, rotV: 31, manRotV: 24, resp: 6, maxBank: 0.6, snd: 1, burner: false,
    half: 5.3, nose: 3.6, tail: [0, 0.6, 5.2], cockpit: [0, 0.85, -0.9], chase: [2.6, 11.5], rs: 1, rt: 1, rr: 1, parV: 42, stats: [3, 3, 5] },
  stunt: { name: "STUNT BIPLANE", tag: "Tiny, twitchy, loves to roll", sz: 0.95, mass: 780, wing: 11, tmax: 5200, v0: 140, cd0: 0.035, k: 0.07, cl0: 0.15, stallA: 16,
    rate: [1.3, 3.0, 0.7], effV: 28, rotV: 29, manRotV: 22, resp: 9, maxBank: 1.0, snd: 1.35, burner: false,
    half: 4.3, nose: 3.4, tail: [0, 0.6, 4.6], cockpit: [0, 0.8, -0.4], chase: [2.4, 10], rs: 0.9, rt: 1.15, rr: 0.95, parV: 50, stats: [3, 5, 3] },
  jet: { name: "JET FIGHTER", tag: "Very fast — needs space to turn", sz: 1.5, mass: 9000, wing: 28, tmax: 62000, v0: 520, cd0: 0.022, k: 0.09, cl0: 0.2, stallA: 14,
    rate: [1.0, 3.4, 0.5], effV: 60, rotV: 66, manRotV: 55, resp: 8, maxBank: 0.95, snd: 2.4, burner: true,
    half: 4.3, nose: 5.5, tail: [0, 0.8, 4.2], cockpit: [0, 0.75, -1.4], chase: [2.6, 11], rs: 3, rt: 0.45, rr: 1.8, parV: 130, stats: [5, 4, 2] },
  airliner: { name: "TURBOPROP AIRLINER", tag: "Big, heavy and smooth", sz: 2.1, mass: 7000, wing: 40, tmax: 20000, v0: 200, cd0: 0.028, k: 0.06, cl0: 0.45, stallA: 15,
    rate: [0.55, 0.9, 0.3], effV: 40, rotV: 44, manRotV: 38, resp: 3.5, maxBank: 0.45, snd: 0.8, burner: false,
    half: 6, nose: 5.2, tail: [0, 0.9, 5.0], cockpit: [0, 0.9, -3.8], chase: [2.4, 10.5], rs: 1.6, rt: 0.6, rr: 1.6, parV: 55, stats: [2, 2, 4] },
};
let PL = PLANES.trainer, planeId = "trainer";
try { const sv = localStorage.getItem("flightsim.plane"); if (sv && PLANES[sv]) { planeId = sv; PL = PLANES[sv]; } } catch { /* ignore */ }
const plane = new THREE.Group();
scene.add(plane);
const mat3 = (color, rough = 0.45, metal = 0.2) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const mWhite = mat3(0xf4f4f0), mRed = mat3(0xd9352b, 0.5), mDark = mat3(0x222428, 0.7, 0), mYellow = mat3(0xffc21a), mGrey = mat3(0x8c95a3, 0.35, 0.5), mBlue = mat3(0x1f5fbf);
const mGlass = new THREE.MeshStandardMaterial({ color: 0x77c4ee, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.75 });
function add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
const PI2 = Math.PI / 2;
function makeProp(parent, x, y, z, len, blades = 2) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); for (let i = 0; i < blades; i++) { const b = add(g, new THREE.BoxGeometry(0.16, len, 0.05), mDark); b.rotation.z = (i * Math.PI) / blades; } return g; }
function makeGear(parent) {
  const g = new THREE.Group(); parent.add(g);
  const wheel = (x, z, r) => { add(g, new THREE.CylinderGeometry(r, r, 0.22, 14).rotateZ(PI2), mDark, x, -1.2 + r, z); add(g, new THREE.BoxGeometry(0.1, 0.9, 0.1), mDark, x, -0.75, z); };
  wheel(0, -2.1, 0.28); wheel(-1.5, 0.9, 0.34); wheel(1.5, 0.9, 0.34);
  return g;
}
function buildModel(id) {
  const body = new THREE.Group(), ref = { body, props: [], flaps: [], gear: null, burner: null };
  if (id === "trainer") {
    add(body, new THREE.CapsuleGeometry(0.75, 5.2, 6, 14).rotateX(PI2), mWhite, 0, 0, 0.2).scale.set(1, 0.95, 1);
    add(body, new THREE.CylinderGeometry(0.05, 0.62, 2.8, 12).rotateX(PI2), mWhite, 0, 0.05, 4.4);
    add(body, new THREE.SphereGeometry(0.62, 14, 10), mGlass, 0, 0.62, -0.6).scale.set(1, 0.8, 1.7);
    add(body, new THREE.BoxGeometry(10.8, 0.14, 1.7), mWhite, 0, 0.35, -0.3);
    add(body, new THREE.BoxGeometry(0.8, 0.16, 1.75), mRed, -5.0, 0.35, -0.3); add(body, new THREE.BoxGeometry(0.8, 0.16, 1.75), mRed, 5.0, 0.35, -0.3);
    add(body, new THREE.BoxGeometry(3.6, 0.1, 1.0), mWhite, 0, 0.35, 5.2); add(body, new THREE.BoxGeometry(0.1, 1.5, 1.2), mRed, 0, 1.0, 5.2);
    add(body, new THREE.CylinderGeometry(0.2, 0.7, 0.9, 12).rotateX(PI2), mRed, 0, 0, -2.75);
    ref.props.push(makeProp(body, 0, 0, -3.3, 2.6));
    ref.flaps.push(add(body, new THREE.BoxGeometry(2.4, 0.06, 0.5), mRed, -2.2, 0.32, 0.65), add(body, new THREE.BoxGeometry(2.4, 0.06, 0.5), mRed, 2.2, 0.32, 0.65));
  } else if (id === "stunt") {
    add(body, new THREE.CapsuleGeometry(0.55, 3.6, 6, 12).rotateX(PI2), mYellow, 0, 0, 0.3);
    add(body, new THREE.CylinderGeometry(0.05, 0.5, 2.2, 10).rotateX(PI2), mYellow, 0, 0.05, 3.3);
    add(body, new THREE.CylinderGeometry(0.62, 0.62, 0.9, 14).rotateX(PI2), mRed, 0, 0, -2.2);
    add(body, new THREE.BoxGeometry(0.7, 0.25, 0.9), mDark, 0, 0.6, 0.2);
    const wingU = add(body, new THREE.BoxGeometry(8.6, 0.12, 1.4), mYellow, 0, 1.25, -0.2), wingL = add(body, new THREE.BoxGeometry(8.0, 0.12, 1.3), mYellow, 0, -0.25, 0);
    for (const sx of [-1, 1]) {
      add(body, new THREE.BoxGeometry(0.9, 0.14, 1.45), mRed, sx * 4.0, 1.25, -0.2); add(body, new THREE.BoxGeometry(0.9, 0.14, 1.35), mRed, sx * 3.6, -0.25, 0);
      for (const px of [2.0, 3.4]) { const st = add(body, new THREE.BoxGeometry(0.06, 1.55, 0.06), mDark, sx * px, 0.5, -0.1); st.rotation.z = sx * 0.04; }
    }
    add(body, new THREE.BoxGeometry(3.0, 0.08, 0.9), mYellow, 0, 0.2, 4.0); add(body, new THREE.BoxGeometry(0.08, 1.3, 1.1), mRed, 0, 0.9, 4.0);
    ref.props.push(makeProp(body, 0, 0, -2.75, 2.5)); ref.flaps.push(wingL, wingL); void wingU;
  } else if (id === "jet") {
    add(body, new THREE.CylinderGeometry(0.55, 0.5, 6.5, 14).rotateX(PI2), mGrey, 0, 0, 0.5);
    add(body, new THREE.ConeGeometry(0.55, 2.8, 14).rotateX(-PI2), mGrey, 0, 0, -4.15);
    add(body, new THREE.SphereGeometry(0.45, 12, 8), mGlass, 0, 0.5, -1.6).scale.set(0.9, 0.9, 2.4);
    const sh = new THREE.Shape([new THREE.Vector2(0, 1.0), new THREE.Vector2(4.3, -3.2), new THREE.Vector2(4.3, -3.9), new THREE.Vector2(-4.3, -3.9), new THREE.Vector2(-4.3, -3.2)]);
    add(body, new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false }).rotateX(-PI2), mGrey, 0, -0.1, 0.3);
    for (const sx of [-1, 1]) {
      add(body, new THREE.BoxGeometry(0.5, 0.45, 2.2), mDark, sx * 0.75, -0.1, -0.5);
      const fin = add(body, new THREE.BoxGeometry(0.08, 1.4, 1.3), mGrey, sx * 0.7, 0.9, 3.2); fin.rotation.z = -sx * 0.25;
      add(body, new THREE.BoxGeometry(1.8, 0.08, 1.0), mGrey, sx * 1.3, 0, 3.8);
    }
    add(body, new THREE.CylinderGeometry(0.42, 0.5, 0.9, 12).rotateX(PI2), mDark, 0, 0, 4.0);
    ref.burner = add(body, new THREE.ConeGeometry(0.38, 2.4, 10).rotateX(PI2), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.85 }), 0, 0, 5.4);
    ref.flaps.push(add(body, new THREE.BoxGeometry(1.8, 0.05, 0.5), mDark, -2.0, -0.02, 3.6), add(body, new THREE.BoxGeometry(1.8, 0.05, 0.5), mDark, 2.0, -0.02, 3.6));
  } else {
    add(body, new THREE.CapsuleGeometry(0.85, 7.2, 6, 16).rotateX(PI2), mWhite, 0, 0.1, 0);
    add(body, new THREE.CylinderGeometry(0.1, 0.8, 2.2, 12).rotateX(PI2), mWhite, 0, 0.3, 5.2);
    add(body, new THREE.SphereGeometry(0.55, 12, 8), mGlass, 0, 0.45, -4.1).scale.set(1, 0.7, 1.1);
    for (const sx of [-1, 1]) add(body, new THREE.BoxGeometry(0.04, 0.2, 5.5), mDark, sx * 0.86, 0.35, -0.6);
    add(body, new THREE.BoxGeometry(1.75, 0.12, 6.5), mBlue, 0, -0.2, 0.2).scale.set(1, 1, 1);
    add(body, new THREE.BoxGeometry(12, 0.18, 2.2), mWhite, 0, -0.35, 0.5);
    for (const sx of [-1, 1]) {
      add(body, new THREE.CylinderGeometry(0.42, 0.36, 2.4, 12).rotateX(PI2), mGrey, sx * 3.2, -0.25, -0.4);
      ref.props.push(makeProp(body, sx * 3.2, -0.25, -1.7, 2.6, 4));
      ref.flaps.push(add(body, new THREE.BoxGeometry(2.6, 0.06, 0.55), mBlue, sx * 2.2, -0.3, 1.5));
    }
    add(body, new THREE.BoxGeometry(0.14, 2.6, 1.9), mBlue, 0, 1.7, 4.4); add(body, new THREE.BoxGeometry(4.6, 0.1, 1.1), mWhite, 0, 3.0, 4.6);
  }
  ref.gear = makeGear(body);
  const nav = (c, x, y, z, r = 0.14) => add(body, new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: c, fog: false }), x, y, z);
  nav(0xff2a2a, -PL.half, 0.3, -0.3); nav(0x2aff55, PL.half, 0.3, -0.3); ref.strobe = nav(0xffffff, 0, PL.tail[1] + 0.3, PL.tail[2] + 0.4, 0.2);
  ref.spot = new THREE.SpotLight(0xfff4d6, 0, 900, 0.32, 0.5, 1); ref.spot.position.set(0, -0.4, -2); const tgt = new THREE.Object3D(); tgt.position.set(0, -14, -90); body.add(ref.spot, tgt); ref.spot.target = tgt;
  const glow = (c, x, y, z, sz) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.position.set(x, y, z); sp.scale.setScalar(sz); body.add(sp); return sp; };
  ref.navG = [glow(0xff2a2a, -PL.half, 0.3, -0.3, 2.2), glow(0x2aff55, PL.half, 0.3, -0.3, 2.2)];
  ref.strobeG = glow(0xffffff, 0, PL.tail[1] + 0.3, PL.tail[2] + 0.4, 4);
  ref.beaconG = glow(0xff3030, 0, 1.0, 1.4, 1.4); ref.beaconG.visible = false;
  ref.beam = new THREE.Mesh(new THREE.ConeGeometry(11, 80, 24, 1, true).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ref.beam.rotation.x = 1.42; ref.beam.position.set(0, -0.4, -2); body.add(ref.beam);
  body.scale.setScalar(PL.sz);
  return ref;
}
let ref = null, WHEELS = [], BODY_PTS = [];
function setPlane(id) {
  planeId = id; PL = PLANES[id];
  try { localStorage.setItem("flightsim.plane", id); } catch { /* ignore */ }
  while (plane.children.length) plane.remove(plane.children[0]);
  ref = buildModel(id); plane.add(ref.body);
  const z = PL.sz, GY = -1.25 * z;
  WHEELS = [[0, GY, -2.1 * z], [-1.5 * z, GY, 0.9 * z], [1.5 * z, GY, 0.9 * z]];
  BODY_PTS = [[-PL.half * z, 0.3 * z, -0.3 * z], [PL.half * z, 0.3 * z, -0.3 * z], [0, 0, -PL.nose * z], PL.tail.map((v) => v * z), [0, -0.7 * z, 0.5 * z], [0, -0.7 * z, -2 * z]];
  shadow.scale.set(5.5 * z, 1, 5.5 * z);
}

const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
scene.add(shadow);
setPlane(planeId);

// ---------- explosion particles ----------
const P_N = 500, pPos = new Float32Array(P_N * 3).fill(-9999), pCol = new Float32Array(P_N * 3), pVel = new Float32Array(P_N * 3), pLife = new Float32Array(P_N);
const pKind = new Uint8Array(P_N);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
const pPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
pPts.frustumCulled = false; scene.add(pPts);
function explode(p) {
  for (let i = 0; i < P_N; i++) {
    const a = Math.random() * 6.283, b = Math.random() * 3.1416 - 1.57, s = 8 + Math.random() * 40;
    pPos.set([p.x, p.y + 1, p.z], i * 3);
    pVel.set([Math.cos(a) * Math.cos(b) * s, Math.abs(Math.sin(b)) * s + 8, Math.sin(a) * Math.cos(b) * s], i * 3);
    pLife[i] = 0.8 + Math.random() * 2.2; pKind[i] = 0;
  }
}
let pNext = 0;
function sparkle(p, n) {
  for (let k = 0; k < n; k++) {
    const i = pNext++ % P_N, a = Math.random() * 6.283, b = Math.random() * 3.1416 - 1.57, sp = 6 + Math.random() * 22;
    pPos.set([p.x, p.y, p.z], i * 3); pVel.set([Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp, Math.sin(a) * Math.cos(b) * sp], i * 3);
    pLife[i] = 0.6 + Math.random() * 0.8; pKind[i] = 1;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < P_N; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -9999; continue; }
    pLife[i] -= dt; pVel[i * 3 + 1] -= (pKind[i] ? 2 : 9) * dt;
    for (let k = 0; k < 3; k++) pPos[i * 3 + k] += pVel[i * 3 + k] * dt;
    const f = clamp(pLife[i] / 2, 0, 1);
    if (pKind[i]) { pCol[i * 3] = f * 1.4; pCol[i * 3 + 1] = f * 1.1; pCol[i * 3 + 2] = f * 0.3; }
    else { pCol[i * 3] = f * 1.4; pCol[i * 3 + 1] = f * f * 0.8; pCol[i * 3 + 2] = f * f * f * 0.3; }
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}

// ---------- weather ----------
const WEATHER = {
  clear: { name: "CLEAR", fog: [900, 5200], fogC: 0xbfd9f2, top: 0x2a6fd6, sun: 2.4, hemi: 1.1, rain: 0, wind: 3, turb: 0, cloudC: 0xffffff, cloudO: 0.9, stars: 1 },
  cloudy: { name: "CLOUDY", fog: [700, 4200], fogC: 0xb4bcc8, top: 0x6d7f99, sun: 1.0, hemi: 1.0, rain: 0, wind: 6, turb: 0.2, cloudC: 0xd2d6de, cloudO: 1, stars: 0.3 },
  rain: { name: "RAIN", fog: [350, 2400], fogC: 0x8a95a3, top: 0x4a5666, sun: 0.45, hemi: 0.9, rain: 0.6, wind: 8, turb: 0.45, cloudC: 0x9ba3af, cloudO: 1, stars: 0 },
  fog: { name: "FOG", fog: [30, 800], fogC: 0xc9cfd6, top: 0x9aa6b4, sun: 0.6, hemi: 1.0, rain: 0, wind: 2, turb: 0.1, cloudC: 0xdfe3e8, cloudO: 0.8, stars: 0.1 },
  storm: { name: "STORM", fog: [200, 1700], fogC: 0x4a525e, top: 0x20262e, sun: 0.2, hemi: 0.55, rain: 1, wind: 13, turb: 1, cloudC: 0x626a76, cloudO: 1, stars: 0, lightning: true },
};
let wxId = "clear";
try { const sv = localStorage.getItem("flightsim.weather"); if (sv && WEATHER[sv]) wxId = sv; } catch { /* ignore */ }
const W = { fogN: 900, fogF: 5200, fogC: new THREE.Color(0xbfd9f2), top: new THREE.Color(0x2a6fd6), sun: 2.4, hemi: 1.1, rain: 0, wind: 3, turb: 0, cloudC: new THREE.Color(0xffffff), cloudO: 0.9, stars: 1 };
const fogFinal = new THREE.Color(), topFinal = new THREE.Color(), WIND = new THREE.Vector3(), GUST = new THREE.Vector3(), TN = [0, 0, 0], tgtC = new THREE.Color();
let wxTime = 0, wxInstant = true;
function setWeather(id) {
  wxId = id; wxInstant = false;
  try { localStorage.setItem("flightsim.weather", id); } catch { /* ignore */ }
  if (typeof refreshWeatherMenu === "function") refreshWeatherMenu();
}
const cycleWeather = () => { const ids = Object.keys(WEATHER); setWeather(ids[(ids.indexOf(wxId) + 1) % ids.length]); };

// rain streaks
const RAIN_N = 2600, RB = 48, RH = 40;
const rPos = new Float32Array(RAIN_N * 6), rOff = new Float32Array(RAIN_N * 3);
for (let i = 0; i < RAIN_N; i++) { rOff[i * 3] = (Math.random() * 2 - 1) * RB; rOff[i * 3 + 1] = (Math.random() * 2 - 1) * RH; rOff[i * 3 + 2] = (Math.random() * 2 - 1) * RB; }
const rGeo = new THREE.BufferGeometry(); rGeo.setAttribute("position", new THREE.BufferAttribute(rPos, 3));
const rain = new THREE.LineSegments(rGeo, new THREE.LineBasicMaterial({ color: 0xc4d2e6, transparent: true, opacity: 0.32, fog: false, depthWrite: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);
// lightning bolt
const boltGeo = new THREE.BufferGeometry(), boltPos = new Float32Array(16 * 3); boltGeo.setAttribute("position", new THREE.BufferAttribute(boltPos, 3));
const bolt = new THREE.Line(boltGeo, new THREE.LineBasicMaterial({ color: 0xe6eeff, fog: false })); bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
let flashV = 0, nextStrike = 4, boltT = 0;
const camDir = new THREE.Vector3();
function strike() {
  camera.getWorldDirection(camDir);
  const a = Math.atan2(camDir.x, camDir.z) + (Math.random() - 0.5) * 1.8, d = 1200 + Math.random() * 2200, bx = camera.position.x + Math.sin(a) * d, bz = camera.position.z + Math.cos(a) * d;
  for (let i = 0; i < 16; i++) { boltPos[i * 3] = bx + (i ? (Math.random() - 0.5) * 90 : 0); boltPos[i * 3 + 1] = 1500 * (1 - i / 15); boltPos[i * 3 + 2] = bz + (i ? (Math.random() - 0.5) * 90 : 0); }
  boltGeo.attributes.position.needsUpdate = true; bolt.visible = true; boltT = 0.15; flashV = 1;
  const delay = Math.min(d / 343, 6); setTimeout(() => audio.thunder(), delay * 1000);
}

let _glowTex; function glowTex() { if (_glowTex) return _glowTex; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (_glowTex = new THREE.CanvasTexture(c)); }
let lightsMode = "auto";
function lightsOn() { return lightsMode === "on" || (lightsMode === "auto" && (D.lights > 0.15 || W.fogF < 3000)); }
function cycleLights() { lightsMode = lightsMode === "auto" ? "on" : lightsMode === "on" ? "off" : "auto"; }
function updatePlaneLights() {
  if (!ref) return;
  const on = lightsOn(), dark = clamp(Math.max(D.lights, 0.35 * (1 - W.fogF / 6000)), 0, 1), t = wxTime;
  ref.spot.intensity = on ? 6 + dark * 12 : 0;
  ref.beam.material.opacity = on ? 0.05 + dark * 0.11 : 0;
  const nb = 0.5 + 0.5 * dark; ref.navG.forEach(g => { g.visible = true; g.material.opacity = on ? 1 : 0.35; g.scale.setScalar((on ? 1.1 : 0.6) * (1 + dark * 0.4)); });
  const ph = (t * 1.1) % 1, flash = ph < 0.07 || (ph > 0.17 && ph < 0.24);
  ref.strobe.visible = on ? flash : false; ref.strobeG.visible = on && flash; ref.strobeG.scale.setScalar(2.2 + dark * 1.5);
  const bc = on && Math.floor(t * 1.8) % 2 === 0; ref.beaconG.visible = bc;
}
function updateWeather(dt) {
  const T = WEATHER[wxId], k = wxInstant ? 1 : 1 - Math.exp(-dt * 1.2);
  wxInstant = false; wxTime += dt;
  W.fogN = lerp(W.fogN, T.fog[0], k); W.fogF = lerp(W.fogF, T.fog[1], k);
  W.fogC.lerp(tgtC.set(T.fogC), k); W.top.lerp(tgtC.set(T.top), k); W.cloudC.lerp(tgtC.set(T.cloudC), k);
  W.sun = lerp(W.sun, T.sun, k); W.hemi = lerp(W.hemi, T.hemi, k); W.rain = lerp(W.rain, T.rain, k);
  W.stars = lerp(W.stars, T.stars, k); W.wind = lerp(W.wind, T.wind, k); W.turb = lerp(W.turb, T.turb, k); W.cloudO = lerp(W.cloudO, T.cloudO, k);
  updateTime(dt);
  fogFinal.copy(W.fogC).multiply(D.fogTint); topFinal.copy(W.top).multiply(D.topTint);
  scene.fog.near = W.fogN; scene.fog.far = W.fogF; scene.fog.color.copy(fogFinal); HORIZON.copy(fogFinal); sky.material.uniforms.top.value.copy(topFinal);
  SUN.copy(D.sunDir); sunLight.position.copy(SUN); sunLight.color.copy(D.sunLightC);
  sky.material.uniforms.sunC.value.copy(D.sunC); sky.material.uniforms.glow.value = D.glow * (1 - W.rain * 0.7) * (WEATHER[wxId].stars > 0.05 ? 1 : 0.35);
  hemi.color.copy(D.hemiSky); hemi.groundColor.copy(D.hemiGnd);
  starPts.position.copy(camera.position); starPts.material.opacity = D.stars * W.stars;
  townMat.opacity = clamp(D.lights * 1.1, 0, 1); airportLights.visible = D.lights > 0.05; for (const l of airportLights.children) l.scale.setScalar(1 + D.lights * 1.6);
  towerCab.material.emissive.set(0xffd88a).multiplyScalar(D.lights * 0.9);
  updatePlaneLights();
  const wl = Math.max(0, flashV);
  sunLight.intensity = (W.sun * D.sunI) + wl * 2; hemi.intensity = W.hemi * D.hemiI + wl * 3; sky.material.uniforms.sunAmt.value = clamp(W.sun / 2.4, 0, 1) * D.disc; sky.material.uniforms.flash.value = wl * 0.8;
  cloudMat.color.copy(W.cloudC).multiply(D.fogTint); cloudMat.opacity = W.cloudO;
  // wind (mostly a headwind down the runway) + gusts
  WIND.set(0.4, 0, 0.9).normalize().multiplyScalar(W.wind);
  const t = wxTime;
  TN[0] = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.3 + 1.7) * 0.3 + Math.sin(t * 5.1 + 0.4) * 0.2;
  TN[1] = Math.sin(t * 1.1 + 2.1) * 0.5 + Math.sin(t * 2.9 + 0.3) * 0.3 + Math.sin(t * 4.7 + 1.1) * 0.2;
  TN[2] = Math.sin(t * 0.7 + 4.0) * 0.5 + Math.sin(t * 2.0 + 2.2) * 0.3 + Math.sin(t * 6.1 + 0.8) * 0.2;
  GUST.set(TN[0] * W.turb * 5, TN[2] * W.turb * 7, TN[1] * W.turb * 5);
  // lightning
  if (T.lightning) { nextStrike -= dt; if (nextStrike <= 0) { nextStrike = 4 + Math.random() * 9; if (started && !paused) strike(); } }
  flashV = Math.max(0, flashV - dt * 5); if (bolt.visible) { boltT -= dt; if (boltT <= 0) bolt.visible = false; }
  // rain
  const amt = W.rain; rain.visible = amt > 0.02;
  if (rain.visible) {
    const n = Math.floor(RAIN_N * amt), cp = camera.position;
    rGeo.setDrawRange(0, n * 2); rain.material.opacity = (0.18 + amt * 0.2) * (0.35 + 0.65 * (1 - D.lights * 0.6));
    const fall = 17, wx = WIND.x * 0.6, wz = WIND.z * 0.6;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      rOff[j] += (wx - S.vel.x) * dt; rOff[j + 1] += (-fall - S.vel.y) * dt; rOff[j + 2] += (wz - S.vel.z) * dt;
      for (let a = 0; a < 3; a++) { const h = a === 1 ? RH : RB; if (rOff[j + a] > h) rOff[j + a] -= 2 * h; else if (rOff[j + a] < -h) rOff[j + a] += 2 * h; }
      const rvx = wx - S.vel.x, rvy = -fall - S.vel.y, rvz = wz - S.vel.z, len = Math.min(3.5, Math.hypot(rvx, rvy, rvz) * 0.03), l = Math.hypot(rvx, rvy, rvz) || 1;
      const x = cp.x + rOff[j], y = cp.y + rOff[j + 1], z = cp.z + rOff[j + 2], q = i * 6;
      rPos[q] = x; rPos[q + 1] = y; rPos[q + 2] = z; rPos[q + 3] = x - (rvx / l) * len; rPos[q + 4] = y - (rvy / l) * len; rPos[q + 5] = z - (rvz / l) * len;
    }
    rGeo.attributes.position.needsUpdate = true;
  }
  audio.setWeather(W.rain, W.wind);
}

// ---------- time of day ----------
const TIMES = {
  day: { name: "DAY", sunDir: [0.5, 0.55, -0.67], sunC: 0xffe6b3, sunLightC: 0xfff0d8, sunI: 1, hemiI: 1, hemiSky: 0xcfe4ff, hemiGnd: 0x6a7a5a, fogTint: 0xffffff, topTint: 0xffffff, disc: 1, glow: 0, stars: 0, lights: 0 },
  sunset: { name: "SUNSET", sunDir: [0.15, 0.07, -0.98], sunC: 0xff8a3d, sunLightC: 0xff9a55, sunI: 0.75, hemiI: 0.8, hemiSky: 0xffa57a, hemiGnd: 0x4a3c48, fogTint: 0xff8c5a, topTint: 0x8a5fb0, disc: 1.3, glow: 0.75, stars: 0.12, lights: 0.55 },
  night: { name: "NIGHT", sunDir: [-0.35, 0.5, -0.8], sunC: 0xdbe6ff, sunLightC: 0x8ea8ff, sunI: 0.17, hemiI: 0.3, hemiSky: 0x2a3c78, hemiGnd: 0x10151f, fogTint: 0x070c1c, topTint: 0x03060f, disc: 0.55, glow: 0, stars: 1, lights: 1 },
};
let timeId = "day";
try { const sv = localStorage.getItem("flightsim.time"); if (sv && TIMES[sv]) timeId = sv; } catch { /* ignore */ }
const D = { sunDir: new THREE.Vector3(0.5, 0.55, -0.67), sunC: new THREE.Color(), sunLightC: new THREE.Color(), sunI: 1, hemiI: 1, hemiSky: new THREE.Color(), hemiGnd: new THREE.Color(), fogTint: new THREE.Color(), topTint: new THREE.Color(), disc: 1, glow: 0, stars: 0, lights: 0 };
let timeInstant = true;
const tmpV = new THREE.Vector3();
function setTime(id) {
  timeId = id; timeInstant = false;
  try { localStorage.setItem("flightsim.time", id); } catch { /* ignore */ }
  if (typeof refreshTimeMenu === "function") refreshTimeMenu();
}
const cycleTime = () => { const ids = Object.keys(TIMES); setTime(ids[(ids.indexOf(timeId) + 1) % ids.length]); };
function updateTime(dt) {
  const T = TIMES[timeId], k = timeInstant ? 1 : 1 - Math.exp(-dt * 1.3);
  timeInstant = false;
  D.sunDir.lerp(tmpV.set(...T.sunDir).normalize(), k).normalize();
  D.sunC.lerp(tgtC.set(T.sunC), k); D.sunLightC.lerp(tgtC.set(T.sunLightC), k); D.hemiSky.lerp(tgtC.set(T.hemiSky), k); D.hemiGnd.lerp(tgtC.set(T.hemiGnd), k);
  D.fogTint.lerp(tgtC.set(T.fogTint), k); D.topTint.lerp(tgtC.set(T.topTint), k);
  D.sunI = lerp(D.sunI, T.sunI, k); D.hemiI = lerp(D.hemiI, T.hemiI, k); D.disc = lerp(D.disc, T.disc, k); D.glow = lerp(D.glow, T.glow, k); D.stars = lerp(D.stars, T.stars, k); D.lights = lerp(D.lights, T.lights, k);
}

// ---------- flight model ----------
const G = 9.81;
const S = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
  throttle: 0, pitch: 0, roll: 0, yaw: 0, gear: true, flaps: false, brake: false,
  air: 0, onGround: true, crashed: false, time: 0, stall: false, touchdownNote: "", assist: true, pitchHold: 0, agl: 0,
};
const camQ = new THREE.Quaternion(), camPos = new THREE.Vector3();
function reset() {
  S.pos.set(0, AIRPORT_H + 1.3 * PL.sz + 0.2, RW_LEN / 2 - 60); S.vel.set(0, 0, 0); S.q.identity(); S.w.set(0, 0, 0);
  S.throttle = 0; S.pitch = S.roll = S.yaw = 0; S.gear = true; S.flaps = false; S.brake = true;
  S.onGround = true; S.pitchHold = 0; S.crashed = false; S.time = 0; S.stall = false; S.touchdownNote = "";
  plane.visible = true; shadow.visible = true; pLife.fill(0); camQ.copy(S.q);
  $("msg").textContent = ""; $("warn").textContent = "";
  missionInit();
}
const keys = new Set();
let paused = false, inverted = false, view = "chase", started = false;
const F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3(),
  LD = new THREE.Vector3(), force = new THREE.Vector3(), qInv = new THREE.Quaternion(), dq = new THREE.Quaternion(), tmp = new THREE.Vector3(),
  nrm = new THREE.Vector3(), wp = new THREE.Vector3(), tw = new THREE.Vector3(), vr = new THREE.Vector3();
let attitude = { pitch: 0, bank: 0, heading: 0 };

function crash(why) {
  if (S.crashed) return;
  S.crashed = true; plane.visible = false; shadow.visible = false;
  explode(S.pos); audio.crash();
  $("msg").innerHTML = `CRASHED — ${why}<br><span style="font-size:14px;color:#fff">Press R to try again</span>`;
}

function liftCoef(adeg, flaps) {
  const stallA = PL.stallA - (flaps ? 2 : 0), cl0 = PL.cl0 + (flaps ? 0.35 : 0);
  let cl;
  if (adeg > stallA) cl = Math.max(0.55, (cl0 + 0.1 * stallA) - 0.1 * (adeg - stallA));
  else if (adeg < -12) cl = cl0 - 1.2 + 0.05 * (adeg + 12);
  else cl = cl0 + 0.1 * adeg;
  return cl;
}

function physics(dt) {
  F.set(0, 0, -1).applyQuaternion(S.q); U.set(0, 1, 0).applyQuaternion(S.q); R.set(1, 0, 0).applyQuaternion(S.q);
  qInv.copy(S.q).invert(); vr.copy(S.vel).sub(WIND).sub(GUST); vb.copy(vr).applyQuaternion(qInv);
  const v = vr.length(), rho = 1.225 * Math.exp(-Math.max(S.pos.y, 0) / 9000), dynQ = 0.5 * rho * v * v;
  const fwd = -vb.z, alpha = v > 3 && fwd > 0 ? Math.atan2(-vb.y, fwd) : 0, beta = v > 3 && fwd > 0 ? Math.atan2(vb.x, fwd) : 0;
  S.air = v;
  const adeg = alpha * 57.2958, CL = liftCoef(adeg, S.flaps);
  const stallAng = PL.stallA - (S.flaps ? 2 : 0);
  S.stall = !S.onGround && adeg > stallAng;
  const CD = PL.cd0 + PL.k * CL * CL + (S.gear ? 0.014 : 0) + (S.flaps ? 0.025 : 0) + Math.abs(beta) * 0.25;

  // forces
  force.set(0, 0, 0);
  if (v > 0.5) {
    vd.copy(vr).divideScalar(v);
    LD.copy(U).addScaledVector(vd, -U.dot(vd));
    if (LD.lengthSq() > 1e-6) { LD.normalize(); force.addScaledVector(LD, dynQ * PL.wing * CL); }
    force.addScaledVector(vd, -dynQ * PL.wing * CD);
    force.addScaledVector(R, -dynQ * PL.wing * 1.1 * beta);
  }
  force.addScaledVector(F, S.throttle * PL.tmax * clamp(1 - v / PL.v0, 0.08, 1) * (rho / 1.225 * 0.3 + 0.7));
  force.y -= PL.mass * G;
  S.vel.addScaledVector(force, dt / PL.mass);

  // rotation: stick commands body rates, aerodynamics add stability
  const eff = clamp(v / PL.effV, 0.05, 1) * clamp(rho / 1.225 + 0.3, 0, 1);
  const grounded = S.onGround;
  let tx = S.pitch * PL.rate[0] * eff, ty = -S.yaw * PL.rate[2] * eff, tz = -S.roll * PL.rate[1] * eff;
  if (!grounded || v > 5) {
    tx += clamp(0.06 - alpha, -0.8, 0.8) * 0.7 * eff;     // trim / restoring toward ~3.5° AoA
    ty += -beta * 1.3 * eff;                               // weathervane
    if (adeg > stallAng) tx -= (adeg - stallAng) * 0.05; // stall break
  }
  if (!grounded && W.turb > 0.01) { const ge = Math.min(1, eff * 1.5); tx += TN[0] * W.turb * 0.14 * ge; tz += TN[1] * W.turb * 0.26 * ge; ty += TN[2] * W.turb * 0.06 * ge; }
  if (grounded) {
    const sinP = clamp(F.y, -1, 1), pitchA = Math.asin(sinP), bankR = Math.atan2(-R.y, U.y);
    tz = bankR * 4;
    tx = S.pitch > 0 && v > PL.manRotV ? S.pitch * 0.7 : -pitchA * 3;
    if (pitchA > 0.2 && tx > 0) tx = 0;
    ty = -(S.yaw || S.roll) * 0.7 * clamp(v / 6, 0, 1) * clamp(1.6 - v / 60, 0.3, 1);
  }
  S.agl = S.pos.y - groundAt(S.pos.x, S.pos.z);
  if (S.assist) {
    const pA = Math.asin(clamp(F.y, -1, 1)), bR = Math.atan2(-R.y, U.y);
    if (grounded) {
      // auto-rotate at ~60 kt with the throttle up; pull back also rotates
      S.pitchHold = pA;
      if (S.throttle > 0.7 && v > PL.rotV && S.pitch <= 0) tx = clamp((0.14 - pA) * 2.5, -0.5, 0.5);
      else if (S.pitch > 0 && v > PL.manRotV) tx = S.pitch * 0.7;
      if (pA > 0.2 && tx > 0) tx = 0;
    } else {
      // roll command = bank angle; release = wings level
      tz = clamp(-(S.roll * PL.maxBank - bR) * 2.4, -PL.rate[1], PL.rate[1]) * Math.max(eff, 0.3);
      // pitch command moves a held pitch attitude
      S.pitchHold = clamp(S.pitchHold + S.pitch * 0.45 * dt, -0.4, 0.45);
      let tgt = S.pitchHold + 0.35 * (1 / Math.max(Math.cos(bR), 0.5) - 1);
      if (adeg > stallAng - 5) tgt -= (adeg - stallAng + 5) * 0.03 + 0.05;                 // stall protection
      if (S.agl < 18 && S.vel.y < -2) tgt += clamp((-S.vel.y - 2) * 0.05, 0, 0.18); // landing flare
      tx = clamp((tgt - pA) * 2.6, -0.9, 0.9) * PL.rate[0] / 0.85 * Math.max(eff, 0.3);
      ty = -bR * 0.35 * eff;                                          // coordinated turn
      if (S.agl > 40 && S.vel.y > 1) S.gear = false;                 // auto gear
      if ((S.agl < 60 && S.vel.y < -1) || (S.agl < 100 && v < PL.rotV * 1.3)) S.gear = true;
    }
  }
  const k = 1 - Math.exp(-dt * PL.resp);
  S.w.x += (tx - S.w.x) * k; S.w.y += (ty - S.w.y) * k; S.w.z += (tz - S.w.z) * k;
  const ang = S.w.length() * dt;
  if (ang > 1e-7) { tmp.copy(S.w).normalize(); dq.setFromAxisAngle(tmp, ang); S.q.multiply(dq).normalize(); }
  S.pos.addScaledVector(S.vel, dt);

  // ground interaction
  F.set(0, 0, -1).applyQuaternion(S.q); U.set(0, 1, 0).applyQuaternion(S.q); R.set(1, 0, 0).applyQuaternion(S.q);
  const pitchA = Math.asin(clamp(F.y, -1, 1)), bank = Math.atan2(-R.y, U.y);
  attitude = { pitch: pitchA, bank, heading: Math.atan2(F.x, -F.z) };
  let maxPen = 0, wet = false, touching = false;
  const pts = S.gear ? WHEELS : [];
  for (const p of pts) {
    wp.set(p[0], p[1], p[2]).applyQuaternion(S.q).add(S.pos);
    const h = heightAt(wp.x, wp.z), pen = Math.max(h, 0) - wp.y;
    if (pen > maxPen) { maxPen = pen; wet = h < 0.5; }
    if (pen > -0.06) touching = true;
  }
  for (const p of BODY_PTS.concat(S.gear ? [] : [])) {
    if (S.gear && p[1] < 0) continue;
    wp.set(p[0], p[1], p[2]).applyQuaternion(S.q).add(S.pos);
    const h = heightAt(wp.x, wp.z);
    if (Math.max(h, 0) - wp.y > 0.05) { crash(h < 0.5 ? "ditched in the water" : S.gear ? "hit the terrain" : "gear-up landing"); return; }
  }
  const wasGround = S.onGround;
  if (touching || maxPen > 0) {
    normalAt(S.pos.x, S.pos.z, nrm);
    const vn = S.vel.dot(nrm);
    const sink = -vn;
    const spd = Math.hypot(S.vel.x, S.vel.z);
    if (wet && spd > 6) { crash("ditched in the water"); return; }
    if (sink > (S.assist ? 8.5 : 6.5)) { crash(`hard impact (${sink.toFixed(1)} m/s sink)`); return; }
    if (Math.abs(bank) > (S.assist ? 0.9 : 0.7)) { crash("landed with a wing down"); return; }
    if (pitchA < -0.3 || pitchA > 0.5) { crash("bad landing attitude"); return; }
    if (nrm.y < 0.82 && spd > 12) { crash("hit sloping terrain"); return; }
    if (maxPen > 0) S.pos.y += maxPen;
    if (vn < 0) S.vel.addScaledVector(nrm, -vn);
    if (!wasGround && sink > 0.6) S.touchdownNote = `Touchdown: ${sink.toFixed(1)} m/s ${sink < 1.5 ? "— smooth!" : sink < 3.5 ? "— firm" : "— hard"}`;
    S.onGround = true;
    // friction & steering constraint
    const rw = onRunway(S.pos.x, S.pos.z);
    const decel = (S.brake ? 6 * (1 - 0.35 * W.rain) : 0.5) + (rw ? 0 : 1.6);
    const hs = Math.hypot(S.vel.x, S.vel.z);
    if (hs > 0) { const ns = Math.max(0, hs - decel * dt); S.vel.x *= ns / hs; S.vel.z *= ns / hs; }
    const lat = S.vel.dot(R); S.vel.addScaledVector(R, -lat * Math.min(1, dt * 8));
  } else S.onGround = false;
  if (S.pos.y < -50) crash("fell out of the world");
}

// ---------- missions ----------
const MISSIONS = {
  valley: { name: "Valley Run", n: 8, space: [550, 700], turn: 28, agl: [70, 130], r: 55, seed: 11 },
  canyon: { name: "Canyon Slalom", n: 12, space: [450, 600], turn: 50, agl: [45, 100], r: 45, seed: 23 },
  sky: { name: "Sky Tour", n: 15, space: [800, 1100], turn: 38, agl: [150, 350], r: 65, seed: 37 },
};
const M = { id: null, def: null, rings: [], idx: 0, timer: 0, started: false, phase: "off", points: 0, msg: "", msgT: 0, par: 0 };
const ringGroup = new THREE.Group(); scene.add(ringGroup);
const LAND_POS = new THREE.Vector3(0, AIRPORT_H + 25, 300);
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 260, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x55ff99, transparent: true, opacity: 0.25, fog: false, side: THREE.DoubleSide, depthWrite: false }));
beacon.position.set(0, AIRPORT_H + 130, 300); beacon.visible = false; scene.add(beacon);
const bestKey = (id) => "flightsim.best." + id;
const getBest = (id) => { try { return parseFloat(localStorage.getItem(bestKey(id))) || 0; } catch { return 0; } };
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function refreshPlaneMenu() {
  const box = $("planes"); if (!box) return;
  box.innerHTML = Object.entries(PLANES).map(([id, p]) => `<div class="pcard${id === planeId ? " sel" : ""}" data-p="${id}"><b>${p.name}</b><small>${p.tag}</small>
    ${["SPEED", "AGILITY", "EASE"].map((l, i) => `<div class="stat"><span>${l}</span><i style="width:${p.stats[i] * 20}%"></i></div>`).join("")}</div>`).join("");
}
function refreshTimeMenu() {
  const box = $("timeofday"); if (!box) return;
  box.innerHTML = Object.entries(TIMES).map(([id, t]) => `<div class="wchip${id === timeId ? " sel" : ""}" data-t="${id}">${t.name}</div>`).join("");
}
function refreshWeatherMenu() {
  const box = $("weather"); if (!box) return;
  box.innerHTML = Object.entries(WEATHER).map(([id, w]) => `<div class="wchip${id === wxId ? " sel" : ""}" data-w="${id}">${w.name}</div>`).join("");
}
function refreshMenu() {
  refreshPlaneMenu(); refreshWeatherMenu(); refreshTimeMenu();
  for (const b of document.querySelectorAll("#menu button[data-m]")) {
    const best = getBest(b.dataset.m), el = b.querySelector(".best");
    if (el) el.textContent = best ? "best " + fmtT(best) : "";
  }
}
function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function missionInit() {
  for (const c of [...ringGroup.children]) { c.geometry.dispose(); c.material.dispose(); ringGroup.remove(c); }
  M.rings = []; M.r = 50; M.idx = 0; M.timer = 0; M.started = false; M.points = 0; M.msg = ""; M.msgT = 0; beacon.visible = false;
  M.def = M.id ? MISSIONS[M.id] : null; M.phase = M.def ? "rings" : "off";
  $("endbtns").style.display = "none";
  if (!M.def) return;
  const def = M.def, rnd = rng(def.seed);
  let x = 0, z = RW_LEN / 2 - 60, y = AIRPORT_H + 20, hd = 0, dist = 0;
  for (let i = 0; i < def.n; i++) {
    const sp = i === 0 ? 1100 + 300 * (PL.rs - 1) : lerp(def.space[0], def.space[1], rnd()) * PL.rs;
    let best = null;
    for (let c = 0; c < 5; c++) {
      const h2 = i === 0 ? 0 : hd + (rnd() * 2 - 1) * def.turn * PL.rt * Math.PI / 180, nx = x - Math.sin(h2) * sp, nz = z - Math.cos(h2) * sp, g = groundAt(nx, nz);
      if (!best || g < best.g) best = { h2, nx, nz, g };
    }
    hd = best.h2; dist += sp;
    let ny = best.g + lerp(def.agl[0], def.agl[1], rnd());
    ny = Math.max(clamp(ny, y - 120 * PL.rs, y + 45 * PL.rs), best.g + 35);
    x = best.nx; z = best.nz; y = ny;
    M.rings.push({ pos: new THREE.Vector3(x, y, z), n: new THREE.Vector3() });
  }
  M.par = dist / PL.parV + 70; M.r = def.r * PL.rr;
  const start = new THREE.Vector3(0, AIRPORT_H + 20, RW_LEN / 2 - 60);
  M.rings.forEach((r, i) => {
    r.n.copy(i + 1 < M.rings.length ? M.rings[i + 1].pos : r.pos).sub(i === 0 ? start : M.rings[i - 1].pos);
    if (i + 1 >= M.rings.length) r.n.copy(r.pos).sub(M.rings[i - 1] ? M.rings[i - 1].pos : start);
    r.n.normalize();
    const m = new THREE.Mesh(new THREE.TorusGeometry(M.r, M.r * 0.09, 12, 48), new THREE.MeshBasicMaterial({ color: 0x4de8ff, transparent: true, opacity: 0.5, fog: false }));
    m.position.copy(r.pos); m.lookAt(r.pos.clone().add(r.n)); ringGroup.add(m); r.mesh = m;
  });
}
function flash(text, t = 3) { M.msg = text; M.msgT = t; }
const hitV = new THREE.Vector3(), prevPos = new THREE.Vector3();
function missionUpdate(dt) {
  if (!M.def || S.crashed || M.phase === "done") return;
  if (!M.started && !S.onGround) M.started = true;
  if (M.started) M.timer += dt;
  M.msgT -= dt;
  if (M.phase === "rings") {
    const r = M.rings[M.idx], d0 = prevPos.clone().sub(r.pos).dot(r.n), d1 = S.pos.clone().sub(r.pos).dot(r.n);
    if (d0 < 0 && d1 >= 0) {
      hitV.lerpVectors(prevPos, S.pos, d0 / (d0 - d1));
      const dist = hitV.distanceTo(r.pos);
      if (dist <= M.r) {
        const pts = 100 + Math.round((1 - dist / M.r) * 50); M.points += pts;
        sparkle(r.pos, 90); audio.ding(); r.mesh.visible = false; M.idx++;
        flash(dist < M.r * 0.3 ? `PERFECT +${pts}` : `RING +${pts}`, 1.5);
        if (M.idx >= M.rings.length) { M.phase = "land"; beacon.visible = true; flash("ALL RINGS DONE — LAND ON THE RUNWAY", 6); }
      } else if (dist < M.r * 3) { flash("MISSED — turn around and try again", 2.5); audio.miss(); }
    }
  } else if (M.phase === "land" && S.onGround && onRunway(S.pos.x, S.pos.z) && S.vel.length() < 4) finishMission();
}
function finishMission() {
  M.phase = "done"; beacon.visible = false;
  const smooth = /smooth/.test(S.touchdownNote) ? 100 : 0, bonus = Math.round(Math.max(0, M.par * 1.5 - M.timer) * 3), total = M.points + 200 + smooth + bonus;
  const medal = M.timer <= M.par ? "🥇 GOLD" : M.timer <= M.par * 1.25 ? "🥈 SILVER" : M.timer <= M.par * 1.6 ? "🥉 BRONZE" : "COMPLETE";
  const prev = getBest(M.id), isBest = !prev || M.timer < prev;
  if (isBest) try { localStorage.setItem(bestKey(M.id), String(M.timer)); } catch { /* storage unavailable */ }
  audio.ding(); audio.ding(0.25);
  $("msg").innerHTML = `MISSION COMPLETE — ${medal}<br><span style="font-size:15px;color:#fff">Time ${fmtT(M.timer)} (par ${fmtT(M.par)})${isBest ? " · NEW BEST" : ""} · Score ${total}</span>`;
}
const tgtV = new THREE.Vector3(), tgtP = new THREE.Vector3();
function updateTarget() {
  const el = $("tgt");
  const tp = M.def && !S.crashed && started && !paused ? (M.phase === "rings" ? M.rings[M.idx].pos : M.phase === "land" ? LAND_POS : null) : null;
  if (!tp) { el.style.display = "none"; return; }
  camera.updateMatrixWorld();
  tgtV.copy(tp).applyMatrix4(camera.matrixWorldInverse); const behind = tgtV.z > 0;
  tgtP.copy(tp).project(camera);
  let sx = tgtP.x, sy = tgtP.y; if (behind) { sx = -sx; sy = -sy; }
  const off = behind || Math.abs(sx) > 0.88 || Math.abs(sy) > 0.8;
  if (off) { if (behind && Math.hypot(sx, sy) < 0.25) { sx = sx >= 0 ? 1 : -1; sy = 0; } const m = Math.max(Math.abs(sx) / 0.88, Math.abs(sy) / 0.8, 1e-3); sx /= m; sy /= m; }
  el.style.display = "block"; el.style.left = (sx * 0.5 + 0.5) * window.innerWidth + "px"; el.style.top = (-sy * 0.5 + 0.5) * window.innerHeight + "px";
  $("tgtarrow").style.display = off ? "block" : "none"; $("tgtdot").style.display = off ? "none" : "block";
  $("tgtarrow").style.transform = `rotate(${Math.atan2(sx, sy)}rad)`;
  $("tgtdist").textContent = Math.round(S.pos.distanceTo(tp)) + " m";
}
function updateMissionHud() {
  const el = $("mission");
  if (!M.def) { el.style.display = "none"; return; }
  el.style.display = "block";
  const status = M.phase === "rings" ? `RING <b>${M.idx + 1}/${M.rings.length}</b>` : M.phase === "land" ? "<b>LAND ON THE RUNWAY</b>" : "<b>COMPLETE</b>";
  el.innerHTML = `${M.def.name.toUpperCase()} · ${status} · TIME <b>${fmtT(M.timer)}</b> · SCORE <b>${M.points}</b>`;
}
function showMenu() { refreshMenu(); $("overlay").classList.remove("off"); document.body.classList.remove("playing"); started = false; $("tgt").style.display = "none"; }
function startMission(id) {
  M.id = id === "free" ? null : id; reset();
  $("overlay").classList.add("off"); document.body.classList.add("playing"); started = true; paused = false; audio.start(); canvas.focus();
}

// ---------- input ----------
const THR_KEYS = { Digit1: 0.1, Digit2: 0.2, Digit3: 0.3, Digit4: 0.4, Digit5: 0.5, Digit6: 0.6, Digit7: 0.7, Digit8: 0.8, Digit9: 0.9, Digit0: 1.0 };
window.addEventListener("keydown", (e) => {
  if (e.code.startsWith("Arrow") || e.code === "Space" || e.code === "PageUp" || e.code === "PageDown") e.preventDefault();
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code); audio.start();
  if (e.code in THR_KEYS) S.throttle = THR_KEYS[e.code];
  else if (e.code === "KeyG" && !S.crashed && !S.onGround && !S.assist) S.gear = !S.gear;
  else if (e.code === "KeyF") S.flaps = !S.flaps;
  else if (e.code === "KeyC") view = view === "chase" ? "cockpit" : "chase";
  else if (e.code === "KeyI") inverted = !inverted;
  else if (e.code === "KeyT") { S.assist = !S.assist; S.pitchHold = attitude.pitch; }
  else if (e.code === "Enter") S.throttle = 1;
  else if (e.code === "KeyR") reset();
  else if (e.code === "KeyK") cycleWeather();
  else if (e.code === "KeyL") cycleTime();
  else if (e.code === "KeyO") cycleLights();
  else if (e.code === "KeyN") setMobile(!mobile);
  else if (e.code === "KeyH") $("help").classList.toggle("off");
  else if (e.code === "KeyM") audio.toggle();
  else if (e.code === "KeyP") paused = !paused;
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => { keys.clear(); if (started) paused = true; });
$("overlay").addEventListener("pointerdown", (e) => { const wc = e.target.closest(".wchip"); if (wc) { if (wc.dataset.t) setTime(wc.dataset.t); else setWeather(wc.dataset.w); return; } const pc = e.target.closest(".pcard"); if (pc) { setPlane(pc.dataset.p); reset(); refreshPlaneMenu(); return; } const b = e.target.closest("button[data-m]"); if (b) startMission(b.dataset.m); });
$("bRetry").addEventListener("pointerdown", () => reset());
$("bMenu").addEventListener("pointerdown", showMenu);
const down = (...c) => c.some((k) => keys.has(k));
// ---------- mobile / touch controls ----------
const touch = { active: false, x: 0, y: 0 };
let mobile = false;
function setMobile(on) { mobile = on; document.body.classList.toggle("mobile", on); resize(); }
if (window.matchMedia("(pointer: coarse)").matches || /[?&]mobile/.test(location.search)) setMobile(true);
window.addEventListener("touchstart", () => { if (!mobile) setMobile(true); }, { once: true, passive: true });
(function initTouch() {
  const zone = $("stickzone"), base = $("stickbase"), knob = $("stickknob"), RADIUS = 60;
  let id = null, ox = 0, oy = 0;
  const place = (el, x, y) => { el.style.left = x + "px"; el.style.top = y + "px"; };
  zone.addEventListener("pointerdown", (e) => {
    if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); audio.start();
    ox = e.clientX; oy = e.clientY; touch.active = true; touch.x = touch.y = 0;
    place(base, ox, oy); place(knob, ox, oy); base.style.display = knob.style.display = "block"; $("stickhint").style.display = "none";
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    let dx = (e.clientX - ox) / RADIUS, dy = (e.clientY - oy) / RADIUS; const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    touch.x = dx; touch.y = dy; place(knob, ox + dx * RADIUS, oy + dy * RADIUS);
  });
  const end = (e) => { if (e.pointerId !== id) return; id = null; touch.active = false; touch.x = touch.y = 0; base.style.display = knob.style.display = "none"; };
  zone.addEventListener("pointerup", end); zone.addEventListener("pointercancel", end);

  const wrap = $("thrwrap");
  const setThr = (e) => { const r = wrap.getBoundingClientRect(); S.throttle = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); };
  let tid = null;
  wrap.addEventListener("pointerdown", (e) => { tid = e.pointerId; wrap.setPointerCapture(tid); audio.start(); setThr(e); });
  wrap.addEventListener("pointermove", (e) => { if (e.pointerId === tid) setThr(e); });
  wrap.addEventListener("pointerup", () => { tid = null; }); wrap.addEventListener("pointercancel", () => { tid = null; });

  const tap = (id2, fn) => $(id2).addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); audio.start(); fn(); });
  tap("bTake", () => { S.throttle = 1; });
  tap("bPause", () => { paused = !paused; });
  tap("bCam", () => { view = view === "chase" ? "cockpit" : "chase"; });
  tap("bWx", () => cycleWeather());
  tap("bTime", () => cycleTime());
  tap("bLights", () => { cycleLights(); $("bLights").textContent = "LIGHTS " + lightsMode.toUpperCase(); });
  tap("bMode", () => { S.assist = !S.assist; S.pitchHold = attitude.pitch; });
  tap("bGear", () => { if (!S.crashed && !S.onGround && !S.assist) S.gear = !S.gear; });
  tap("bFlaps", () => { S.flaps = !S.flaps; });
  tap("bRestart", () => reset());
})();
function updateTouchUi() {
  if (!mobile) return;
  $("thrfill").style.height = S.throttle * 100 + "%";
  $("thrlabel").textContent = "THR " + Math.round(S.throttle * 100);
  $("bMode").textContent = S.assist ? "EASY" : "MANUAL";
  $("bGear").style.display = $("bFlaps").style.display = S.assist ? "none" : "block";
  $("bRestart").style.display = "none";
  $("bTake").style.display = S.onGround && S.throttle < 0.9 ? "block" : "none";
  $("bPause").textContent = paused ? "▶" : "❚❚";
}
function readInput(dt) {
  let up = (down("KeyS", "ArrowDown") ? 1 : 0) - (down("KeyW", "ArrowUp") ? 1 : 0);
  let tgtPitch = inverted ? -up : up, tgtRoll = (down("KeyD", "ArrowRight") ? 1 : 0) - (down("KeyA", "ArrowLeft") ? 1 : 0), tgtYaw = (down("KeyE") ? 1 : 0) - (down("KeyQ") ? 1 : 0);
  if (touch.active) {
    const dz = (v) => (Math.abs(v) < 0.08 ? 0 : v);
    tgtRoll = clamp(tgtRoll + dz(touch.x), -1, 1);
    tgtPitch = clamp(tgtPitch + (inverted ? 1 : -1) * dz(touch.y), -1, 1);
  }
  const r = (cur, tgt, rate) => cur + clamp(tgt - cur, -rate * dt, rate * dt);
  S.pitch = r(S.pitch, tgtPitch, tgtPitch ? 3 : 5); S.roll = r(S.roll, tgtRoll, tgtRoll ? 4 : 6); S.yaw = r(S.yaw, tgtYaw, tgtYaw ? 3 : 5);
  if (down("ShiftLeft", "ShiftRight", "PageUp")) S.throttle = clamp(S.throttle + 0.5 * dt, 0, 1);
  if (down("ControlLeft", "ControlRight", "PageDown")) S.throttle = clamp(S.throttle - 0.5 * dt, 0, 1);
  S.brake = down("KeyB", "Space") || (S.assist && S.onGround && S.throttle < 0.05);
}

// ---------- audio ----------
const audio = {
  ctx: null, muted: false, nodes: null,
  start() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; const ctx = this.ctx = new C();
      const master = ctx.createGain(); master.gain.value = this.muted ? 0 : 0.6; master.connect(ctx.destination);
      const o1 = ctx.createOscillator(); o1.type = "sawtooth"; const o2 = ctx.createOscillator(); o2.type = "square";
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500;
      const eg = ctx.createGain(); eg.gain.value = 0.05; o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master); o1.start(); o2.start();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.4;
      const wg = ctx.createGain(); wg.gain.value = 0; ns.connect(bp); bp.connect(wg); wg.connect(master); ns.start();
      const rs2 = ctx.createBufferSource(); rs2.buffer = buf; rs2.loop = true; const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2500; const rg = ctx.createGain(); rg.gain.value = 0; rs2.connect(hp); hp.connect(rg); rg.connect(master); rs2.start(1.0);
      const horn = ctx.createOscillator(); horn.type = "square"; horn.frequency.value = 420; const hg = ctx.createGain(); hg.gain.value = 0; horn.connect(hg); hg.connect(master); horn.start();
      this.nodes = { master, o1, o2, lp, eg, wg, hg, bp, buf, rg, wscale: 1 };
    } catch { this.ctx = null; }
  },
  beep(freq, dur, off = 0) {
    if (!this.nodes || this.muted) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + off;
    o.frequency.value = freq; o.type = "triangle"; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.nodes.master); o.start(t); o.stop(t + dur);
  },
  ding(off = 0) { this.beep(880, 0.15, off); this.beep(1320, 0.3, off + 0.1); },
  miss() { this.beep(180, 0.35); },
  setWeather(rain, wind) {
    if (!this.nodes) return; const n = this.nodes, t = this.ctx.currentTime;
    n.rg.gain.setTargetAtTime(this.muted ? 0 : rain * 0.22, t, 0.3); n.wscale = 1 + wind / 25;
  },
  thunder() {
    if (!this.nodes || this.muted) return; const c = this.ctx, src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    src.buffer = this.nodes.buf; lp.type = "lowpass"; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(60, t + 3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.0, t + 0.1); g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
    src.connect(lp); lp.connect(g); g.connect(this.nodes.master); src.start(t); src.stop(t + 3.6);
  },
  toggle() { this.muted = !this.muted; if (this.nodes) this.nodes.master.gain.value = this.muted ? 0 : 0.6; },
  update(throttle, speed, stall, crashed, mul = 1) {
    if (!this.nodes) return; const n = this.nodes, t = this.ctx.currentTime;
    const f = (48 + throttle * 62 + speed * 0.12) * mul;
    n.o1.frequency.setTargetAtTime(f, t, 0.1); n.o2.frequency.setTargetAtTime(f * 0.5, t, 0.1);
    n.lp.frequency.setTargetAtTime((350 + throttle * 900) * Math.min(mul, 1.6), t, 0.1);
    n.eg.gain.setTargetAtTime(crashed ? 0 : 0.035 + throttle * 0.07, t, 0.1);
    n.wg.gain.setTargetAtTime(crashed ? 0 : clamp(speed / 260 * (n.wscale || 1), 0, 0.5), t, 0.2); n.bp.frequency.setTargetAtTime(400 + speed * 8, t, 0.2);
    n.hg.gain.setTargetAtTime(stall && !crashed && Math.floor(t * 6) % 2 === 0 ? 0.05 : 0, t, 0.01);
  },
  crash() {
    if (!this.nodes) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.nodes.buf; g.gain.setValueAtTime(0.9, c.currentTime); g.gain.exponentialRampToValueAtTime(0.01, c.currentTime + 2);
    s.connect(g); g.connect(this.nodes.master); s.start();
  },
};

// ---------- HUD ----------
const hz = $("horizon"), hg = hz.getContext("2d");
function drawHorizon() {
  const W = 300, c = W / 2, ppd = 3.2;
  hg.clearRect(0, 0, W, W); hg.save(); hg.beginPath(); hg.arc(c, c, c - 3, 0, 7); hg.clip();
  hg.translate(c, c); hg.rotate(attitude.bank); hg.translate(0, attitude.pitch * 57.2958 * ppd);
  hg.fillStyle = "#3d82c8"; hg.fillRect(-300, -600, 600, 600); hg.fillStyle = "#7a5a37"; hg.fillRect(-300, 0, 600, 600);
  hg.strokeStyle = "#fff"; hg.fillStyle = "#fff"; hg.lineWidth = 2; hg.font = "13px monospace"; hg.textAlign = "center";
  for (let d = -30; d <= 30; d += 10) { const y = -d * ppd, w = d === 0 ? 150 : 44; hg.beginPath(); hg.moveTo(-w, y); hg.lineTo(w, y); hg.stroke(); if (d) hg.fillText(Math.abs(d), w + 14, y + 4); }
  hg.restore();
  hg.strokeStyle = "#ffcf5c"; hg.lineWidth = 4; hg.beginPath(); hg.moveTo(c - 60, c); hg.lineTo(c - 20, c); hg.lineTo(c - 20, c + 8); hg.moveTo(c + 60, c); hg.lineTo(c + 20, c); hg.lineTo(c + 20, c + 8); hg.stroke();
  hg.fillStyle = "#ffcf5c"; hg.fillRect(c - 3, c - 3, 6, 6);
}
let hudT = 0;
function updateHud(dt) {
  hudT += dt; if (hudT < 0.05) return; hudT = 0;
  const spd = S.air || 0;
  const agl = S.pos.y - groundAt(S.pos.x, S.pos.z);
  $("spd").textContent = Math.round(spd * KT); $("alt").textContent = Math.round(S.pos.y * FT); $("agl").textContent = Math.max(0, Math.round((agl - 1.25 * PL.sz) * FT));
  $("vs").textContent = Math.round(S.vel.y * FT * 60); $("wnd").textContent = Math.round(W.wind * KT) + " kt"; $("hdg").textContent = String(Math.round(((attitude.heading * 57.2958) + 360) % 360)).padStart(3, "0");
  $("thr").textContent = Math.round(S.throttle * 100); $("thrbar").style.width = S.throttle * 100 + "%";
  $("status").textContent = `${S.assist ? (mobile ? "EASY" : "EASY MODE") : "MANUAL"} · ${WEATHER[wxId].name} · ${TIMES[timeId].name} · LIGHTS ${lightsOn() ? "ON" : "OFF"}${lightsMode === "auto" ? " (AUTO)" : ""} · GEAR ${S.gear ? "DOWN" : "UP"} · FLAPS ${S.flaps ? "ON" : "OFF"}${S.brake ? " · BRAKES" : ""}${paused ? " · PAUSED" : ""}`;
  let warn = "";
  if (!S.crashed) {
    if (S.onGround && S.time < 8 && S.throttle < 0.5) warn = mobile ? "TAP TAKE OFF" : "PRESS ENTER TO TAKE OFF";
    else if (S.stall) warn = "STALL";
    else if (!S.onGround && agl < 160 && S.vel.y < -7 && spd > 20) warn = "PULL UP";
    else if (!S.onGround && !S.gear && agl < 90 && spd < 60 && S.throttle < 0.6) warn = "GEAR!";
  }
  $("warn").textContent = warn;
  if (!S.crashed && M.phase !== "done") $("msg").textContent = M.msgT > 0 ? M.msg : S.onGround && S.time < 1 ? "" : S.touchdownNote && S.onGround ? S.touchdownNote : "";
  $("endbtns").style.display = S.crashed || M.phase === "done" ? "flex" : "none";
}

// ---------- main loop ----------
reset(); refreshMenu(); updateChunks(S.pos.x, S.pos.z, 99);
const clock = new THREE.Clock();
let acc = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!paused && started) {
    readInput(dt);
    if (!S.crashed) {
      prevPos.copy(S.pos); acc += dt; const h = 1 / 120;
      while (acc >= h) { physics(h); acc -= h; if (S.crashed) break; }
      S.time += dt; missionUpdate(dt);
    } else if (S.crashed) { S.vel.set(0, 0, 0); }
    updateParticles(dt);
  }
  // visuals
  plane.position.copy(S.pos); plane.quaternion.copy(S.q);
  for (const p of ref.props) p.rotation.z += dt * (8 + S.throttle * 90);
  ref.gear.visible = S.gear;
  for (const f of ref.flaps) f.rotation.x = S.flaps ? 0.5 : 0;
  if (ref.burner) { ref.burner.visible = S.throttle > 0.08 && !S.crashed; ref.burner.scale.set(1, 1, 0.3 + S.throttle * 1.4 + Math.random() * 0.15); }
  const gh = groundAt(S.pos.x, S.pos.z); shadow.position.set(S.pos.x, gh + 0.2, S.pos.z);
  shadow.material.opacity = 0.35 * clamp(1 - (S.pos.y - gh) / 300, 0, 1);

  camQ.slerp(S.q, 1 - Math.exp(-dt * (view === "chase" ? 4 : 30)));
  if (view === "chase") {
    camera.fov = 62; tmp.set(0, PL.chase[0] * PL.sz, PL.chase[1] * PL.sz).applyQuaternion(camQ); camera.position.copy(S.pos).add(tmp);
    camera.quaternion.copy(camQ); camera.rotateX(-0.06);
  } else {
    camera.fov = 75; tmp.set(PL.cockpit[0], PL.cockpit[1] * PL.sz, PL.cockpit[2] * PL.sz).applyQuaternion(S.q); camera.position.copy(S.pos).add(tmp); camera.quaternion.copy(S.q);
  }
  camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 2);
  camera.updateProjectionMatrix();
  ref.body.visible = view === "chase";

  for (let i = M.idx; i < M.rings.length; i++) {
    const r = M.rings[i]; if (!r.mesh.visible) continue;
    const k = i - M.idx, mat = r.mesh.material;
    if (k === 0) { mat.color.set(0xffd54a); mat.opacity = 1; r.mesh.scale.setScalar(1 + 0.04 * Math.sin(performance.now() / 180)); }
    else { mat.color.set(0x4de8ff); mat.opacity = k === 1 ? 0.55 : k === 2 ? 0.3 : 0.15; r.mesh.scale.setScalar(1); }
  }
  beacon.material.opacity = 0.2 + 0.1 * Math.sin(performance.now() / 250);
  sky.position.copy(camera.position); water.position.set(camera.position.x, 0, camera.position.z);
  for (const c of clouds) {
    if (c.position.x - S.pos.x > CLOUD_R) c.position.x -= 2 * CLOUD_R; if (c.position.x - S.pos.x < -CLOUD_R) c.position.x += 2 * CLOUD_R;
    if (c.position.z - S.pos.z > CLOUD_R) c.position.z -= 2 * CLOUD_R; if (c.position.z - S.pos.z < -CLOUD_R) c.position.z += 2 * CLOUD_R;
  }
  updateChunks(S.pos.x, S.pos.z, 2);
  audio.update(S.throttle, S.vel.length(), S.stall, S.crashed, PL.snd);
  updateWeather(dt); drawHorizon(); updateHud(dt); updateTouchUi(); updateMissionHud(); updateTarget();
  renderer.render(scene, camera);
}
frame();
window.__sim = { TIMES, setTime, D, WEATHER, W, setWeather, get wxId() { return wxId; }, PLANES, setPlane, get PL() { return PL; }, M, startMission, showMenu, S, get paused() { return paused; }, get started() { return started; }, reset, physics, get attitude() { return attitude; }, heightAt, setView(v) { view = v; }, start() { $("overlay").click(); } };
