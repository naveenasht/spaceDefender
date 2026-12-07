import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type Kind = 'car' | 'bike' | 'plane';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9cc7ee, 250, 2300);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.6, 4000);

const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a6b3a, 1);
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.4;
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 1400 });
scene.add(hemi, sun, sun.target);

// procedural sky dome (gradient + sun disc), stars at night
const skyU = {
  top: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(3000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;
      void main(){
        float h = clamp(vP.y, 0.0, 1.0);
        vec3 c = mix(hor, top, pow(h, 0.55));
        float s = max(dot(normalize(vP), sunDir), 0.0);
        c += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),
);
sky.renderOrder = -10;
sky.frustumCulled = false;
scene.add(sky);
const starPos: number[] = [];
for (let i = 0; i < 900; i++) {
  const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
  starPos.push(Math.abs(r * Math.cos(a)) * 2800 * (Math.random() < 0.5 ? 1 : -1), Math.abs(u) * 2800, r * Math.sin(a) * 2800);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false }));
stars.frustumCulled = false;
scene.add(stars);

// shared emissive materials that switch on at night
const lampMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe3a0, emissiveIntensity: 0 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 0.4 });
const winMats: THREE.MeshStandardMaterial[] = [];
let nightF = 0;
const headlight = new THREE.SpotLight(0xfff0d0, 0, 160, 0.55, 0.6, 1.2);
scene.add(headlight, headlight.target);

let hour = 17.3;
const C = (h: number) => new THREE.Color(h);
const tmpC = new THREE.Color();
let sunDirV = new THREE.Vector3(0, 1, 0);
function applyTime() {
  const ang = ((hour - 6) / 12) * Math.PI;
  sunDirV = new THREE.Vector3(Math.cos(ang) * 0.85, Math.sin(ang), 0.5).normalize();
  const elev = sunDirV.y;
  const day = THREE.MathUtils.smoothstep(elev, -0.08, 0.3);
  const glow = THREE.MathUtils.clamp(1 - Math.abs(elev) / 0.32, 0, 1) * (elev > -0.2 ? 1 : 0);
  nightF = 1 - THREE.MathUtils.smoothstep(elev, -0.15, 0.1);
  skyU.top.value.copy(C(0x02050f)).lerp(C(0x3a7bd5), day);
  skyU.hor.value.copy(C(0x0a1124)).lerp(C(0x9cc7ee), day).lerp(tmpC.set(0xff8a50), glow * 0.75);
  skyU.sunCol.value.set(0xffd9a0).multiplyScalar(elev > -0.05 ? 1 : 0);
  skyU.sunDir.value.copy(sunDirV);
  (scene.fog as THREE.Fog).color.copy(skyU.hor.value);
  hemi.intensity = 0.12 + 0.95 * day;
  hemi.color.copy(C(0x6677aa)).lerp(C(0xcfe2ff), day);
  hemi.groundColor.copy(C(0x1a2210)).lerp(C(0x4a6b3a), day);
  if (elev > -0.05) { sun.intensity = 2.6 * day + 0.2; sun.color.copy(C(0xffffff)).lerp(tmpC.set(0xff9a55), glow * 0.8); }
  else { sun.intensity = 0.35; sun.color.set(0x6f8cff); }
  scene.environmentIntensity = 0.06 + 0.5 * day;
  renderer.toneMappingExposure = 0.95;
  lampMat.emissiveIntensity = nightF * 4;
  headMat.emissiveIntensity = 0.4 + nightF * 4;
  for (const m of winMats) m.emissiveIntensity = nightF * 1.4;
  (stars.material as THREE.PointsMaterial).opacity = nightF;
  cloudMat.color.setScalar(0.12 + 0.88 * day);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- world ----------
const RING_R = 200;
const ROAD_W = 16;
const RUNWAY_HALF_LEN = 150;
const RUNWAY_W = 30;

interface Obstacle { x: number; z: number; r: number; h: number }
const obstacles: Obstacle[] = [];

function mat(color: number, roughness = 0.85, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function speckle(base: string, shades: string[], n: number, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) {
    g.fillStyle = shades[(Math.random() * shades.length) | 0];
    g.globalAlpha = 0.25 + Math.random() * 0.5;
    const r = 1 + Math.random() * 2.2;
    g.fillRect(Math.random() * size, Math.random() * size, r, r);
  }
  return c;
}
function tex(canvas: HTMLCanvasElement, rx: number, ry: number) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const grassCv = speckle('#4d8a38', ['#3c7229', '#5fa044', '#6aa84f', '#356b27'], 3500);
const asphaltCv = speckle('#3b3b40', ['#2c2c30', '#4a4a50', '#55555b', '#222226'], 2500);
const matGround = new THREE.MeshStandardMaterial({ map: tex(grassCv, 2000, 2000), roughness: 0.95 });
const matRoad = new THREE.MeshStandardMaterial({ map: tex(asphaltCv, 140, 140), roughness: 0.9 });
const matRunway = new THREE.MeshStandardMaterial({ map: tex(asphaltCv, 8, 75), roughness: 0.9 });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), matGround);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const road = new THREE.Mesh(new THREE.RingGeometry(RING_R - ROAD_W / 2, RING_R + ROAD_W / 2, 160), matRoad);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.15;
road.receiveShadow = true;
scene.add(road);

// dashed centre line
const dashMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
for (let i = 0; i < 96; i++) {
  const a = (i / 96) * Math.PI * 2;
  const d = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 4), dashMat);
  d.rotation.set(-Math.PI / 2, 0, 0);
  d.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.PI - a);
  d.position.set(Math.cos(a) * RING_R, 0.22, Math.sin(a) * RING_R);
  scene.add(d);
}

const runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY_W, RUNWAY_HALF_LEN * 2), matRunway);
runway.rotation.x = -Math.PI / 2;
runway.position.y = 0.15;
runway.receiveShadow = true;
scene.add(runway);
for (let z = -RUNWAY_HALF_LEN + 10; z < RUNWAY_HALF_LEN - 10; z += 20) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 8), dashMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.22, z);
  scene.add(m);
}

// solid white edge lines
for (const r of [RING_R - ROAD_W / 2 + 0.6, RING_R + ROAD_W / 2 - 0.6]) {
  const e = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r + 0.12, 160), dashMat);
  e.rotation.x = -Math.PI / 2; e.position.y = 0.2;
  scene.add(e);
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const rnd = rand(7);

// street lights along the ring
const poleMat = mat(0x555a60, 0.5, 0.6);
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * Math.PI * 2;
  const r = RING_R + ROAD_W / 2 + 1.5;
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 8, 8), poleMat); pole.position.y = 4; pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.4), poleMat); arm.position.set(0, 8, -1.1);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.9), lampMat); bulb.position.set(0, 7.9, -2.2);
  g.add(pole, arm, bulb);
  g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  g.rotation.y = Math.PI / 2 - a; // arm points toward the road centre
  scene.add(g);
  obstacles.push({ x: g.position.x, z: g.position.z, r: 0.3, h: 8 });
}

// facade textures: windows (lit ones glow at night via emissive map)
function facade(): { map: HTMLCanvasElement; emi: HTMLCanvasElement } {
  const W = 128, H = 128;
  const map = document.createElement('canvas'); map.width = W; map.height = H;
  const emi = document.createElement('canvas'); emi.width = W; emi.height = H;
  const m = map.getContext('2d')!, e = emi.getContext('2d')!;
  m.fillStyle = '#d9dce0'; m.fillRect(0, 0, W, H);
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const wx = x * 32 + 6, wy = y * 32 + 7;
    m.fillStyle = '#26394f'; m.fillRect(wx, wy, 20, 17);
    m.fillStyle = '#5d7a99'; m.fillRect(wx, wy, 20, 4);
    if (Math.random() < 0.45) { e.fillStyle = Math.random() < 0.7 ? '#ffd88a' : '#bcd8ff'; e.fillRect(wx, wy, 20, 17); }
  }
  return { map, emi };
}
const facades = [facade(), facade(), facade()];

// buildings (outside the ring)
for (let i = 0; i < 70; i++) {
  const a = rnd() * Math.PI * 2;
  const d = RING_R + 40 + rnd() * 500;
  const w = 12 + rnd() * 20, h = 10 + rnd() * 70, dep = 12 + rnd() * 20;
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  const f = facades[i % facades.length];
  const rx = Math.max(1, Math.round(w / 9)), ry = Math.max(1, Math.round(h / 9));
  const bm = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.08 + rnd() * 0.12, 0.12, 0.55 + rnd() * 0.3),
    roughness: 0.7, map: tex(f.map, rx, ry), emissive: 0xffffff, emissiveMap: tex(f.emi, rx, ry), emissiveIntensity: 0,
  });
  winMats.push(bm);
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), bm);
  b.position.set(x, h / 2, z);
  b.castShadow = b.receiveShadow = true;
  scene.add(b);
  obstacles.push({ x, z, r: Math.max(w, dep) * 0.55, h });
}

// trees
const trunkGeo = new THREE.CylinderGeometry(0.4, 0.5, 3, 6);
const leafGeo = new THREE.ConeGeometry(2.6, 7, 7);
const trunkMat = mat(0x5a3a22), leafMat = mat(0x1f6b2e);
for (let i = 0; i < 400; i++) {
  const a = rnd() * Math.PI * 2;
  const d = rnd() * 900;
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  const rr = Math.hypot(x, z);
  if (Math.abs(rr - RING_R) < ROAD_W / 2 + 4) continue;
  if (Math.abs(x) < RUNWAY_W / 2 + 6 && Math.abs(z) < RUNWAY_HALF_LEN + 30) continue;
  const t = new THREE.Group();
  const tr = new THREE.Mesh(trunkGeo, trunkMat); tr.position.y = 1.5;
  const lf = new THREE.Mesh(leafGeo, leafMat); lf.position.y = 6;
  tr.castShadow = lf.castShadow = true;
  t.add(tr, lf);
  t.position.set(x, 0, z);
  scene.add(t);
  obstacles.push({ x, z, r: 0.9, h: 10 });
}

// far mountains
for (let i = 0; i < 24; i++) {
  const a = (i / 24) * Math.PI * 2 + rnd() * 0.2;
  const h = 150 + rnd() * 250;
  const m = new THREE.Mesh(new THREE.ConeGeometry(120 + rnd() * 120, h, 6), mat(0x6e7a86));
  m.position.set(Math.cos(a) * 1700, h / 2, Math.sin(a) * 1700);
  scene.add(m);
}

// clouds
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
for (let i = 0; i < 40; i++) {
  const c = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), cloudMat);
  c.scale.set(40 + rnd() * 60, 10 + rnd() * 8, 25 + rnd() * 30);
  c.position.set((rnd() - 0.5) * 3000, 220 + rnd() * 250, (rnd() - 0.5) * 3000);
  scene.add(c);
}

// ---------- vehicle models ----------
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function wheel(r: number, w: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), mat(0x141414, 0.9));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.04, 14), mat(0xb8bcc4, 0.3, 0.9));
  m.add(rim);
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function extrudeProfile(pts: [number, number][], width: number, material: THREE.Material) {
  const sh = new THREE.Shape();
  pts.forEach(([u, v], i) => (i ? sh.lineTo(u, v) : sh.moveTo(u, v)));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -width / 2);
  const m = new THREE.Mesh(geo, material);
  m.rotation.y = -Math.PI / 2; // profile u axis -> vehicle z (front = -z)
  m.castShadow = true;
  return m;
}

function buildCar(body = 0xd62828) {
  const g = new THREE.Group();
  g.add(extrudeProfile(
    [[2.2, 0.32], [2.28, 0.85], [1.7, 0.95], [0.95, 1.42], [-0.45, 1.42], [-1.15, 0.95], [-2.1, 0.82], [-2.28, 0.6], [-2.2, 0.32]],
    1.9, mat(body, 0.28, 0.6)));
  g.add(extrudeProfile([[1.5, 0.98], [0.9, 1.38], [-0.4, 1.38], [-1.0, 0.98]], 2.08, mat(0x0b1620, 0.08, 0.9)));
  const tail = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1010, emissiveIntensity: 0.6 });
  g.userData.tail = tail;
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.08), headMat); hl.position.set(sx * 0.68, 0.7, -2.36);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.08), tail); tl.position.set(sx * 0.68, 0.8, 2.36);
    g.add(hl, tl);
    for (const z of [-1.4, 1.4]) g.add(wheel(0.34, 0.24, sx * 0.96, 0.34, z));
  }
  g.add(box(1.95, 0.12, 0.2, 0x1a1a1a, 0, 0.36, -2.3), box(1.95, 0.12, 0.2, 0x1a1a1a, 0, 0.36, 2.3));
  return g;
}
function buildBike() {
  const g = new THREE.Group();
  const lean = new THREE.Group(); // leans on turns
  lean.name = 'lean';
  g.add(lean);
  lean.add(wheel(0.45, 0.18, 0, 0.45, -1), wheel(0.45, 0.18, 0, 0.45, 1));
  lean.add(box(0.25, 0.4, 1.4, 0x2255cc, 0, 0.9, 0));
  lean.add(box(0.3, 0.2, 0.7, 0x111111, 0, 1.15, 0.5));
  lean.add(box(1, 0.08, 0.08, 0x222222, 0, 1.4, -0.8));
  const rider = box(0.45, 0.8, 0.35, 0xffaa00, 0, 1.65, 0.2); rider.rotation.x = 0.4;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(0xeeeeee)); head.position.set(0, 2.2, -0.05);
  lean.add(rider, head);
  const bhl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.12), headMat); bhl.position.set(0, 1.25, -1.05);
  lean.add(bhl);
  return g;
}
function buildPlane() {
  const g = new THREE.Group();
  g.add(box(1.2, 1.2, 6, 0xeeeeee, 0, 0, 0));
  g.add(box(11, 0.15, 1.8, 0xdd3333, 0, -0.1, -0.2));
  g.add(box(4, 0.12, 1.1, 0xdd3333, 0, 0.1, 2.7));
  g.add(box(0.15, 1.5, 1.1, 0xdd3333, 0, 0.9, 2.7));
  g.add(box(0.9, 0.5, 1.4, 0x7ec8ff, 0, 0.75, -0.8));
  const prop = box(0.1, 2.6, 0.2, 0x222222, 0, 0, -3.1); prop.name = 'prop';
  g.add(prop);
  g.add(wheel(0.3, 0.2, -0.8, -0.9, -0.6), wheel(0.3, 0.2, 0.8, -0.9, -0.6), wheel(0.2, 0.15, 0, -0.8, 2.4));
  return g;
}

// ---------- input ----------
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Digit1') select('car');
  if (e.code === 'Digit2') select('bike');
  if (e.code === 'Digit3') select('plane');
  if (e.code === 'KeyR') respawn();
  if (e.code === 'KeyC') camMode = (camMode + 1) % 3;
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyT') hour = (hour + 4) % 24;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  startAudio();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const down = (...c: string[]) => c.some((k) => keys.has(k));
const axis = (neg: string[], pos: string[]) => (down(...pos) ? 1 : 0) - (down(...neg) ? 1 : 0);

// ---------- state ----------
interface Vehicle {
  kind: Kind;
  model: THREE.Group;
  pos: THREE.Vector3;
  heading: number; // ground vehicles
  speed: number; // m/s along forward
  steer: number;
  lean: number;
  quat: THREE.Quaternion; // plane
  throttle: number; // plane throttle / ground throttle input
  onGround: boolean;
  vx: number; vz: number; yawRate: number; gear: number; rpm: number; pitch: number; prevVf: number; braking: boolean;
}

const vehicles: Record<Kind, Vehicle> = {
  car: mk('car', buildCar()),
  bike: mk('bike', buildBike()),
  plane: mk('plane', buildPlane()),
};
function mk(kind: Kind, model: THREE.Group): Vehicle {
  model.visible = false;
  scene.add(model);
  return { kind, model, pos: new THREE.Vector3(), heading: 0, speed: 0, steer: 0, lean: 0, quat: new THREE.Quaternion(), throttle: 0, onGround: true, vx: 0, vz: 0, yawRate: 0, gear: 1, rpm: 900, pitch: 0, prevVf: 0, braking: false };
}

let cur: Vehicle = vehicles.car;
let camMode = 0; // 0 chase, 1 far chase, 2 hood/cockpit
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
let camInit = false;

const fwd = new THREE.Vector3();

function placeOnRoad(v: Vehicle, offset: number) {
  v.pos.set(RING_R + offset, 0, 0);
  v.heading = 0; // facing -Z = tangent direction of the ring at angle 0
  v.speed = 0;
  v.steer = 0;
  v.lean = 0;
  v.vx = v.vz = v.yawRate = v.pitch = v.prevVf = 0;
  v.gear = 1;
  v.rpm = 900;
}

function respawn() {
  const v = cur;
  if (v.kind === 'plane') {
    v.pos.set(0, 1.0, RUNWAY_HALF_LEN - 20);
    v.quat.identity();
    v.speed = 0;
    v.throttle = 0;
    v.onGround = true;
  } else {
    placeOnRoad(v, v.kind === 'car' ? 0 : 3);
  }
  camInit = false;
}

function select(kind: Kind) {
  cur.model.visible = false;
  cur = vehicles[kind];
  cur.model.visible = true;
  respawn();
  updateHelp();
  document.querySelectorAll<HTMLButtonElement>('#top button').forEach((b) => b.classList.toggle('on', b.dataset.v === kind));
}

document.querySelectorAll<HTMLButtonElement>('#top button').forEach((b) =>
  b.addEventListener('click', () => { select(b.dataset.v as Kind); b.blur(); }),
);

// ---------- touch controls ----------
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const touchEl = document.getElementById('touch')!;
type Btn = [label: string, code: string, side: 'l' | 'r', col: number, row: number];
function touchLayout(kind: Kind): Btn[] {
  if (kind === 'plane') return [
    ['◀', 'KeyA', 'l', 0, 0], ['▶', 'KeyD', 'l', 1, 0], ['Q', 'KeyQ', 'l', 0, 1], ['E', 'KeyE', 'l', 1, 1],
    ['PITCH ▲', 'ArrowDown', 'r', 0, 0], ['PITCH ▼', 'ArrowUp', 'r', 1, 0], ['THR +', 'KeyW', 'r', 0, 1], ['THR −', 'KeyS', 'r', 1, 1],
  ];
  return [
    ['◀', 'KeyA', 'l', 0, 0], ['▶', 'KeyD', 'l', 1, 0],
    ['BRAKE', 'KeyS', 'r', 0, 0], ['GAS', 'KeyW', 'r', 1, 0], ['HAND\nBRAKE', 'Space', 'r', 0, 1],
  ];
}
function buildTouch(kind: Kind) {
  if (!IS_TOUCH) return;
  document.body.classList.add('touch');
  touchEl.innerHTML = '<div class="grp l"></div><div class="grp r"></div><div class="mini"><button data-k="R">⟲ Reset</button><button data-k="C">📷</button><button data-k="T">🌙</button></div>';
  for (const [label, code, side, col, row] of touchLayout(kind)) {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.gridColumn = String(col + 1);
    b.style.gridRow = String(row + 1);
    const press = (e: Event) => { e.preventDefault(); keys.add(code); b.classList.add('p'); startAudio(); };
    const release = (e: Event) => { e.preventDefault(); keys.delete(code); b.classList.remove('p'); };
    b.addEventListener('pointerdown', press);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    touchEl.querySelector('.' + side)!.appendChild(b);
  }
  touchEl.querySelectorAll<HTMLButtonElement>('.mini button').forEach((b) =>
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (b.dataset.k === 'R') respawn(); else if (b.dataset.k === 'T') hour = (hour + 4) % 24; else camMode = (camMode + 1) % 3; startAudio(); }),
  );
}

function updateHelp() {
  buildTouch(cur.kind);
  const common = '<b>1/2/3</b> switch vehicle · <b>R</b> reset · <b>C</b> camera · <b>T</b> time of day · <b>M</b> mute<br>';
  const help = document.getElementById('help')!;
  if (IS_TOUCH) { help.innerHTML = cur.kind === 'plane' ? 'Hold THR + to speed up, then PITCH ▲ at ~80 km/h to take off.' : 'Stay on the tarmac — grass slows you down.'; return; }
  if (cur.kind === 'plane') {
    help.innerHTML = common + '<b>W/S</b> throttle · <b>↓/↑</b> pitch up/down<br><b>A/D</b> bank &amp; turn · <b>Q/E</b> rudder<br>Take off: full throttle, pull up at ~80 km/h.';
  } else {
    help.innerHTML = common + '<b>W/↑</b> gas · <b>S/↓</b> brake/reverse<br><b>A/D</b> or <b>←/→</b> steer · <b>Space</b> handbrake<br>Stay on the tarmac — grass slows you down.';
  }
}

// ---------- physics ----------
const msg = document.getElementById('msg')!;
let msgTimer = 0;
function toast(t: string) {
  msg.textContent = t;
  msg.style.opacity = '1';
  clearTimeout(msgTimer);
  msgTimer = window.setTimeout(() => (msg.style.opacity = '0'), 1500);
}

const G = 9.81;
interface Spec { L: number; maxSteer: number; mass: number; wheelR: number; peakT: number; ratios: number[]; final: number; redline: number; idle: number; cdA: number; brake: number }
const SPEC: Record<'car' | 'bike', Spec> = {
  car: { L: 2.7, maxSteer: 0.55, mass: 1400, wheelR: 0.33, peakT: 380, ratios: [3.6, 2.1, 1.45, 1.05, 0.8], final: 4.0, redline: 6500, idle: 900, cdA: 0.7, brake: 9 },
  bike: { L: 1.45, maxSteer: 0.5, mass: 230, wheelR: 0.31, peakT: 100, ratios: [2.8, 1.9, 1.45, 1.15, 0.95, 0.8], final: 4.2, redline: 11000, idle: 1400, cdA: 0.45, brake: 8.5 },
};

// tyre smoke
const smokeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const smoke: { s: THREE.Sprite; life: number }[] = [];
for (let i = 0; i < 60; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xdddddd, transparent: true, depthWrite: false, opacity: 0 }));
  sp.visible = false; scene.add(sp);
  smoke.push({ s: sp, life: 0 });
}
let smokeIdx = 0;
function emitSmoke(x: number, z: number) {
  const p = smoke[smokeIdx++ % smoke.length];
  p.s.position.set(x, 0.35, z); p.s.scale.setScalar(1.2); p.life = 1; p.s.visible = true;
}
function updateSmoke(dt: number) {
  for (const p of smoke) {
    if (p.life <= 0) continue;
    p.life -= dt * 0.8;
    p.s.scale.addScalar(dt * 3); p.s.position.y += dt * 0.8;
    (p.s.material as THREE.SpriteMaterial).opacity = Math.max(0, p.life) * 0.28;
    if (p.life <= 0) p.s.visible = false;
  }
}

function bounce(v: Vehicle, nx: number, nz: number) {
  const vn = v.vx * nx + v.vz * nz;
  if (vn < 0) { v.vx -= 1.3 * vn * nx; v.vz -= 1.3 * vn * nz; v.vx *= 0.9; v.vz *= 0.9; }
  v.speed = v.vx * -Math.sin(v.heading) + v.vz * -Math.cos(v.heading);
}

function stepGround(v: Vehicle, dt: number) {
  const isBike = v.kind === 'bike';
  const sp = isBike ? SPEC.bike : SPEC.car;
  const tIn = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
  const steerIn = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']); // + = left
  const hb = down('Space');

  const rr = Math.hypot(v.pos.x, v.pos.z);
  const onRoad = Math.abs(rr - RING_R) < ROAD_W / 2 + 0.5 || (Math.abs(v.pos.x) < RUNWAY_W / 2 && Math.abs(v.pos.z) < RUNWAY_HALF_LEN);
  const mu = onRoad ? 1.0 : 0.55;

  const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
  const lx = -Math.cos(v.heading), lz = Math.sin(v.heading);
  let vf = v.vx * fx + v.vz * fz; // forward speed
  let vl = v.vx * lx + v.vz * lz; // sideways slip speed

  // automatic gearbox
  const total = () => sp.ratios[v.gear - 1] * sp.final;
  const rpmOf = () => Math.max(sp.idle, ((Math.abs(vf) / sp.wheelR) * total() * 60) / (2 * Math.PI));
  let rpm = rpmOf();
  if (rpm > sp.redline * 0.9 && v.gear < sp.ratios.length) { v.gear++; rpm = rpmOf(); }
  else if (rpm < sp.redline * 0.33 && v.gear > 1) { v.gear--; rpm = rpmOf(); }
  if (tIn > 0 && v.gear === 1) rpm = Math.max(rpm, sp.redline * 0.4); // clutch slip on launch
  v.rpm += (rpm - v.rpm) * Math.min(1, dt * 12);
  const torque = rpm >= sp.redline ? 0 : sp.peakT * THREE.MathUtils.clamp(1 - ((rpm / sp.redline - 0.65) / 0.75) ** 2, 0.35, 1);
  const traction = mu * G * 0.92;

  // longitudinal forces
  let a = 0, braking = 0, use = 0;
  v.throttle = Math.max(0, tIn);
  if (tIn > 0) {
    if (vf < -0.5) braking = sp.brake;
    else { a = Math.min((torque * total()) / sp.wheelR / sp.mass, traction) * tIn; use = a / traction; }
  } else if (tIn < 0) {
    if (vf > 0.5) braking = sp.brake;
    else if (vf > -12) a = -Math.min(4, traction);
  } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.2 * dt); // engine braking
  a -= (0.5 * 1.2 * sp.cdA * vf * Math.abs(vf) + 0.015 * sp.mass * G * Math.sign(vf) * Math.min(1, Math.abs(vf))) / sp.mass;
  vf += a * dt;
  const bAmt = (Math.min(braking, mu * G) + (hb ? 4 : 0)) * dt;
  if (bAmt > 0) vf = Math.abs(vf) <= bAmt ? 0 : vf - Math.sign(vf) * bAmt;
  v.braking = braking > 0 || hb;

  // lateral tyre friction (handbrake unloads the rear tyres -> drift)
  const muLat = mu * (hb ? (isBike ? 0.5 : 0.3) : 1);
  const cap = muLat * G * dt * (1 - 0.3 * use);
  vl = Math.abs(vl) <= cap ? 0 : vl - Math.sign(vl) * cap;

  // world velocity from the (old) body frame, then turn the vehicle
  v.vx = fx * vf + lx * vl;
  v.vz = fz * vf + lz * vl;
  v.steer += (steerIn - v.steer) * Math.min(1, dt * (isBike ? 7 : 6));
  const delta = v.steer * (sp.maxSteer / (1 + (vf / 22) ** 2));
  const wMax = ((mu * 1.05 * G) / Math.max(Math.abs(vf), 4)) * (hb ? 1.4 : 1);
  const wT = THREE.MathUtils.clamp((vf / sp.L) * Math.tan(delta), -wMax, wMax);
  v.yawRate += (wT - v.yawRate) * Math.min(1, dt * 9);
  v.heading += v.yawRate * dt;
  v.pos.x += v.vx * dt;
  v.pos.z += v.vz * dt;
  v.pos.y = 0;
  v.speed = vf;

  // static collisions
  const rad = isBike ? 0.6 : 1.3;
  for (const o of obstacles) {
    const dx = v.pos.x - o.x, dz = v.pos.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d < o.r + rad) {
      const n = (o.r + rad - d) / (d || 1);
      v.pos.x += dx * n; v.pos.z += dz * n;
      const impact = -(v.vx * dx + v.vz * dz) / (d || 1);
      if (impact > 6) bump();
      bounce(v, dx / (d || 1), dz / (d || 1));
    }
  }

  // body dynamics: pitch under accel/brake, roll / lean in corners
  const aLong = (vf - v.prevVf) / Math.max(dt, 1e-3); v.prevVf = vf;
  const latAcc = v.yawRate * vf;
  v.pitch += (THREE.MathUtils.clamp((aLong / G) * 0.05, -0.06, 0.06) - v.pitch) * Math.min(1, dt * 6);
  const targetRoll = isBike ? THREE.MathUtils.clamp(Math.atan(latAcc / G), -0.95, 0.95) : THREE.MathUtils.clamp((-latAcc / G) * 0.08, -0.1, 0.1);
  v.lean += (targetRoll - v.lean) * Math.min(1, dt * 7);
  v.model.position.copy(v.pos);
  v.model.rotation.set(v.pitch, v.heading, isBike ? 0 : v.lean, 'YXZ');
  const lean = v.model.getObjectByName('lean');
  if (lean) lean.rotation.z = v.lean;
  const tail = v.model.userData.tail as THREE.MeshStandardMaterial | undefined;
  if (tail) tail.emissiveIntensity = 0.6 + nightF * 1 + (v.braking ? 3 : 0);

  // tyre smoke while sliding / burning out
  if (Math.abs(vf) > 4 && (Math.abs(vl) > 3.5 || (hb && Math.abs(vf) > 6)) || (use > 0.97 && vf < 3 && tIn > 0)) {
    for (const sx of [-0.8, 0.8]) emitSmoke(v.pos.x - fx * 1.5 + lx * sx, v.pos.z - fz * 1.5 + lz * sx);
  }
}

const qTmp = new THREE.Quaternion();
const eTmp = new THREE.Euler();
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const vTmp = new THREE.Vector3();

function stepPlane(v: Vehicle, dt: number) {
  v.throttle = THREE.MathUtils.clamp(v.throttle + axis(['KeyS'], ['KeyW']) * 0.6 * dt, 0, 1);
  const pitchIn = axis(['ArrowUp'], ['ArrowDown']); // + = pull up
  const rollIn = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']); // + = left wing down
  const yawIn = axis(['KeyE'], ['KeyQ']); // + = nose left

  const STALL = 28, MAX = 95;
  fwd.set(0, 0, -1).applyQuaternion(v.quat);
  // thrust, drag, gravity along flight path
  v.speed += (v.throttle * 30 - v.speed * v.speed * (30 / (MAX * MAX)) - 9.8 * fwd.y) * dt;
  if (v.onGround) v.speed -= (down('Space') ? 25 : 2) * dt;
  v.speed = Math.max(0, v.speed);

  const authority = Math.min(1, v.speed / 45);
  if (v.onGround) {
    // taxi: steer on the ground, rotate only past rotation speed
    v.quat.premultiply(qTmp.setFromAxisAngle(AY, (rollIn + yawIn) * 0.6 * Math.min(1, v.speed / 10) * dt));
    const canRotate = v.speed > 30;
    if (pitchIn > 0 && canRotate) v.quat.multiply(qTmp.setFromAxisAngle(AX, pitchIn * 0.6 * dt));
  } else {
    v.quat.multiply(qTmp.setFromAxisAngle(AX, pitchIn * 1.0 * authority * dt));
    v.quat.multiply(qTmp.setFromAxisAngle(AZ, rollIn * 2.2 * authority * dt));
    v.quat.multiply(qTmp.setFromAxisAngle(AY, yawIn * 0.5 * authority * dt));
    // banked turn: lift vector tilts → heading changes
    vTmp.set(1, 0, 0).applyQuaternion(v.quat);
    v.quat.premultiply(qTmp.setFromAxisAngle(AY, vTmp.y * 0.9 * authority * dt));
    // gentle auto-level when hands off
    if (rollIn === 0) v.quat.multiply(qTmp.setFromAxisAngle(AZ, -vTmp.y * 0.8 * dt));
    // stall: nose drops
    if (v.speed < STALL) {
      const k = (STALL - v.speed) / STALL;
      fwd.set(0, 0, -1).applyQuaternion(v.quat);
      const pitchNow = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
      if (pitchNow > -1.2) v.quat.multiply(qTmp.setFromAxisAngle(AX, -k * 1.2 * dt));
    }
  }
  v.quat.normalize();

  fwd.set(0, 0, -1).applyQuaternion(v.quat);
  const sink = v.speed < STALL ? ((STALL - v.speed) / STALL) * 25 : 0;
  v.pos.addScaledVector(fwd, v.speed * dt);
  v.pos.y -= sink * dt;

  // ground
  const GROUND = 0.95;
  if (v.pos.y <= GROUND) {
    const onStrip = Math.abs(v.pos.x) < RUNWAY_W / 2 + 4 && Math.abs(v.pos.z) < RUNWAY_HALF_LEN + 10;
    const sinkRate = -fwd.y * v.speed + (v.onGround ? 0 : sink);
    const tilt = Math.abs(new THREE.Euler().setFromQuaternion(v.quat, 'YXZ').z);
    if (!v.onGround && (sinkRate > 14 || tilt > 0.6 || !onStrip && sinkRate > 8)) {
      crash(v, 'CRASHED');
      return;
    }
    v.pos.y = GROUND;
    v.onGround = true;
    // flatten onto the ground
    eTmp.setFromQuaternion(v.quat, 'YXZ');
    if (eTmp.x < 0) eTmp.x = 0;
    eTmp.z *= 0.8;
    v.quat.setFromEuler(eTmp);
    if (!onStrip) v.speed -= v.speed * 0.6 * dt;
  } else if (v.pos.y > GROUND + 0.3) {
    v.onGround = false;
  }

  for (const o of obstacles) {
    if (v.pos.y < o.h + 1 && Math.hypot(v.pos.x - o.x, v.pos.z - o.z) < o.r + 2) { crash(v, 'CRASHED'); return; }
  }
  if (v.pos.y > 1500) v.pos.y = 1500;

  v.model.position.copy(v.pos);
  v.model.quaternion.copy(v.quat);
  const prop = v.model.getObjectByName('prop');
  if (prop) prop.rotation.z += (10 + v.throttle * 60) * dt;
}

function crash(v: Vehicle, text: string) {
  toast(text);
  bump();
  respawn();
  void v;
}

// ---------- traffic & pedestrians ----------
interface TCar { m: THREE.Group; a: number; r: number; dir: 1 | -1; v: number; vmax: number; x: number; z: number }
const traffic: TCar[] = [];
const CAR_COLORS = [0x2a9d8f, 0xe9c46a, 0xf4a261, 0x457b9d, 0xeeeeee, 0x6a4c93, 0x222222, 0x8ac926];
const N_CARS = 16;
for (let i = 0; i < N_CARS; i++) {
  const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
  const r = RING_R + (dir === 1 ? -4 : 4);
  const m = buildCar(CAR_COLORS[i % CAR_COLORS.length]);
  scene.add(m);
  const a = 0.5 + (i / N_CARS) * (Math.PI * 2 - 1);
  traffic.push({ m, a, r, dir, v: 0, vmax: 11 + rnd() * 9, x: 0, z: 0 });
}

interface Ped { m: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D; tx: number; tz: number; speed: number; phase: number; state: 'walk' | 'down'; t: number; vx: number; vy: number; vz: number }
const peds: Ped[] = [];
const SHIRTS = [0xe63946, 0x457b9d, 0xf1faee, 0xffb703, 0x8338ec, 0x06d6a0, 0xff7f50];
function pickTarget(pe: Ped) {
  const a = rnd() * Math.PI * 2, r = 176 + rnd() * 48;
  pe.tx = Math.cos(a) * r; pe.tz = Math.sin(a) * r;
}
for (let i = 0; i < 45; i++) {
  const m = new THREE.Group();
  const body = box(0.5, 0.75, 0.3, SHIRTS[i % SHIRTS.length], 0, 1.15, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat(0xf0c8a0)); head.position.y = 1.75; head.castShadow = true;
  const mkLeg = (x: number) => {
    const g = new THREE.Group(); g.position.set(x, 0.8, 0);
    g.add(box(0.2, 0.8, 0.22, 0x2b3a67, 0, -0.4, 0));
    return g;
  };
  const legL = mkLeg(-0.13), legR = mkLeg(0.13);
  m.add(body, head, legL, legR);
  const a = rnd() * Math.PI * 2, r = 176 + rnd() * 48;
  m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  scene.add(m);
  const pe: Ped = { m, legL, legR, tx: 0, tz: 0, speed: 1.1 + rnd() * 0.8, phase: rnd() * 6, state: 'walk', t: 0, vx: 0, vy: 0, vz: 0 };
  pickTarget(pe);
  peds.push(pe);
}

let hitCooldown = 0;
function updateTraffic(dt: number) {
  hitCooldown = Math.max(0, hitCooldown - dt);
  const p = cur.kind !== 'plane' ? cur : null;
  for (const c of traffic) {
    const tx = -Math.sin(c.a) * c.dir, tz = Math.cos(c.a) * c.dir;
    let gap = 1e9;
    const consider = (x: number, z: number) => {
      const dx = x - c.x, dz = z - c.z;
      const f = dx * tx + dz * tz;
      const l = Math.abs(-dx * tz + dz * tx);
      if (f > 0 && l < 2.6 && f < gap) gap = f;
    };
    for (const o of traffic) if (o !== c) consider(o.x, o.z);
    if (p) consider(p.pos.x, p.pos.z);
    for (const pe of peds) consider(pe.m.position.x, pe.m.position.z);
    gap -= 4.5;
    const target = gap < 5 ? 0 : gap < 28 ? (c.vmax * (gap - 5)) / 23 : c.vmax;
    c.v += THREE.MathUtils.clamp(target - c.v, -28 * dt, 6 * dt);
    (c.m.userData.tail as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + nightF + (target < c.v - 0.5 ? 3 : 0);
    c.a += (c.dir * c.v / c.r) * dt;
    c.x = Math.cos(c.a) * c.r; c.z = Math.sin(c.a) * c.r;
    c.m.position.set(c.x, 0, c.z);
    c.m.rotation.y = c.dir === 1 ? Math.PI - c.a : -c.a;

    // collision with the player
    const dx = cur.pos.x - c.x, dz = cur.pos.z - c.z;
    const d = Math.hypot(dx, dz);
    if (p) {
      const min = 2.3 + (p.kind === 'bike' ? 0.6 : 1.3);
      if (d < min) {
        const n = (min - d) / (d || 1);
        p.pos.x += dx * n; p.pos.z += dz * n;
        if (Math.abs(p.speed) > 8 && hitCooldown === 0) { bump(); toast('CRASH!'); hitCooldown = 1; }
        bounce(p, dx / (d || 1), dz / (d || 1));
        c.v = Math.max(0, c.v - 6);
      }
    } else if (cur.pos.y < 3.5 && d < 4) { crash(cur, 'CRASHED'); return; }
  }
}

function updatePeds(dt: number) {
  const p = cur.kind !== 'plane' ? cur : null;
  for (const pe of peds) {
    const pos = pe.m.position;
    if (pe.state === 'walk') {
      const dx = pe.tx - pos.x, dz = pe.tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1) pickTarget(pe);
      else {
        pos.x += (dx / d) * pe.speed * dt; pos.z += (dz / d) * pe.speed * dt;
        pe.m.rotation.y = Math.atan2(-dx, -dz) + Math.PI; // face travel direction
      }
      pe.phase += pe.speed * 5 * dt;
      pe.legL.rotation.x = Math.sin(pe.phase) * 0.6;
      pe.legR.rotation.x = -Math.sin(pe.phase) * 0.6;
      if (p) {
        const hx = pos.x - p.pos.x, hz = pos.z - p.pos.z;
        const rad = 0.5 + (p.kind === 'bike' ? 0.6 : 1.3);
        if (Math.hypot(hx, hz) < rad && Math.abs(p.speed) > 2) {
          const f = new THREE.Vector3(-Math.sin(p.heading), 0, -Math.cos(p.heading)).multiplyScalar(Math.abs(p.speed) * 0.7);
          pe.state = 'down'; pe.t = 0; pe.vx = f.x; pe.vz = f.z; pe.vy = 3 + Math.abs(p.speed) * 0.1;
          p.vx *= 0.85; p.vz *= 0.85; p.speed *= 0.85;
          if (hitCooldown === 0) { bump(); toast('Watch the pedestrians!'); hitCooldown = 1.5; }
        }
      }
    } else {
      pe.t += dt;
      pe.vy -= 20 * dt;
      pos.x += pe.vx * dt; pos.z += pe.vz * dt; pos.y += pe.vy * dt;
      if (pos.y <= 0.3) { pos.y = 0.3; pe.vy = 0; pe.vx *= 1 - Math.min(1, 4 * dt); pe.vz *= 1 - Math.min(1, 4 * dt); }
      pe.m.rotation.x = -Math.PI / 2;
      if (pe.t > 4) { pe.state = 'walk'; pe.m.rotation.x = 0; pos.y = 0; pickTarget(pe); }
    }
  }
}

// ---------- camera ----------
function stepCamera(v: Vehicle, dt: number) {
  let dir: THREE.Vector3;
  if (v.kind === 'plane') dir = fwd.set(0, 0, -1).applyQuaternion(v.quat);
  else dir = fwd.set(-Math.sin(v.heading), 0, -Math.cos(v.heading));

  const sizes: Record<Kind, [number, number]> = { car: [9, 3.5], bike: [6.5, 3], plane: [18, 5] };
  let [back, up] = sizes[v.kind];
  if (camMode === 1) { back *= 1.8; up *= 1.8; }

  if (camMode === 2) {
    const h = v.kind === 'plane' ? 1.2 : v.kind === 'bike' ? 2.3 : 1.6;
    const fwdOff = v.kind === 'plane' ? 0.5 : 0.3;
    camera.position.copy(v.pos).addScaledVector(dir, fwdOff).add(vTmp.set(0, h, 0));
    camLook.copy(camera.position).addScaledVector(dir, 30);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    camInit = true;
    return;
  }

  const target = vTmp.copy(v.pos).addScaledVector(dir, -back);
  target.y += up;
  if (target.y < 1.5) target.y = 1.5;
  if (!camInit) { camPos.copy(target); camInit = true; }
  camPos.lerp(target, 1 - Math.exp(-dt * (v.kind === 'plane' ? 4 : 6)));
  camera.position.copy(camPos);
  camLook.copy(v.pos).addScaledVector(dir, 8);
  camera.lookAt(camLook);

  // fov kick with speed
  const fov = 65 + Math.min(20, v.speed * 0.15);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
}

// ---------- audio ----------
let actx: AudioContext | null = null;
let osc: OscillatorNode, gain: GainNode, filter: BiquadFilterNode;
let muted = false;
function startAudio() {
  if (actx) { if (actx.state === 'suspended') void actx.resume(); return; }
  try {
    actx = new AudioContext();
    osc = actx.createOscillator(); osc.type = 'sawtooth';
    filter = actx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 600;
    gain = actx.createGain(); gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(actx.destination);
    osc.start();
  } catch { actx = null; }
}
function bump() {
  if (!actx || muted) return;
  const o = actx.createOscillator(); const g = actx.createGain();
  o.type = 'square'; o.frequency.value = 70; g.gain.value = 0.2;
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.3);
  o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.3);
}
function updateAudio(v: Vehicle) {
  if (!actx) return;
  const t = actx.currentTime;
  const s = Math.abs(v.speed);
  let f: number, vol: number;
  if (v.kind === 'plane') { f = 50 + v.throttle * 60 + s * 0.2; vol = 0.05 + v.throttle * 0.08; }
  else { f = (v.rpm / 60) * (v.kind === 'bike' ? 3 : 4); vol = 0.04 + v.throttle * 0.05; }
  osc.frequency.setTargetAtTime(f, t, 0.05);
  filter.frequency.setTargetAtTime(v.kind === 'plane' ? 400 + f * 4 : 300 + v.rpm * 0.45, t, 0.05);
  gain.gain.setTargetAtTime(muted ? 0 : vol, t, 0.05);
}

// ---------- HUD ----------
const speedEl = document.getElementById('speed')!;
const altEl = document.getElementById('alt')!;
const barEl = document.querySelector<HTMLDivElement>('#bar div')!;
const clock = () => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
function updateHud(v: Vehicle) {
  const kmh = Math.round(Math.abs(v.speed) * 3.6);
  speedEl.innerHTML = `${kmh}<small> km/h</small>`;
  if (v.kind === 'plane') {
    altEl.textContent = `ALT ${Math.max(0, Math.round(v.pos.y - 1))} m · THR ${Math.round(v.throttle * 100)}%` + (v.speed < 28 && !v.onGround ? ' · STALL!' : '');
    barEl.style.width = `${v.throttle * 100}%`;
  } else {
    const sp = v.kind === 'bike' ? SPEC.bike : SPEC.car;
    altEl.textContent = `${clock()} · ${v.speed < -0.5 ? 'R' : 'D' + v.gear} · ${Math.round(v.rpm / 10) * 10} rpm`;
    barEl.style.width = `${Math.min(100, (v.rpm / sp.redline) * 100)}%`;
    barEl.style.background = v.rpm > sp.redline * 0.92 ? '#f44' : '#4f8';
  }
}

// ---------- main loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (cur.kind === 'plane') stepPlane(cur, dt); else stepGround(cur, dt);
  updateTraffic(dt);
  updatePeds(dt);
  stepCamera(cur, dt);
  hour = (hour + dt / 30) % 24;
  applyTime();
  updateSmoke(dt);
  sky.position.copy(camera.position);
  stars.position.copy(camera.position);
  const sd = sunDirV.y > -0.05 ? sunDirV : sunDirV.clone().negate();
  sun.position.copy(cur.pos).addScaledVector(sd, 700);
  sun.target.position.copy(cur.pos);
  // headlights
  if (cur.kind === 'plane') fwd.set(0, 0, -1).applyQuaternion(cur.quat); else fwd.set(-Math.sin(cur.heading), 0, -Math.cos(cur.heading));
  headlight.position.copy(cur.pos).addScaledVector(fwd, 2.2); headlight.position.y += 1;
  headlight.target.position.copy(cur.pos).addScaledVector(fwd, 60); headlight.target.position.y = cur.kind === 'plane' ? cur.pos.y - 8 : 0;
  headlight.intensity = nightF * 1500;
  updateHud(cur);
  updateAudio(cur);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

select('car');
requestAnimationFrame(frame);

// test hook
(window as unknown as { __sim: unknown }).__sim = { get v() { return cur; }, keys, select, tp: (k: 'car' | 'ped') => { const v = cur; if (k === 'car') { const c = traffic[2]; v.pos.set(c.x, 0, c.z); v.heading = c.m.rotation.y; v.pos.addScaledVector(new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading)), 14); } else { const q = peds[0]; v.pos.set(q.m.position.x, 0, q.m.position.z + 12); v.heading = 0; } v.speed = 15; v.vx = -Math.sin(v.heading) * 15; v.vz = -Math.cos(v.heading) * 15; camInit = false; }, test: () => ({ cars: traffic.map((c) => +c.v.toFixed(1)).slice(0, 6), down: peds.filter((q) => q.state === 'down').length }) };
