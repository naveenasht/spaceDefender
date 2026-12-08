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
const lampMat = new THREE.MeshStandardMaterial({ color: 0xf2e6c0, emissive: 0xffe3a0, emissiveIntensity: 0 });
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
  for (const m of winMats) m.emissiveIntensity = nightF * 0.9;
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

interface Obstacle { x: number; z: number; r: number; h: number; planeOnly?: boolean }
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

// ---------- enterable buildings (walk in, take the lift between floors) ----------
const FLOOR_H = 4;
const SLAB_TOP = 0.16;
const floorY = (k: number) => k * FLOOR_H + SLAB_TOP;
interface Box2 { x0: number; x1: number; z0: number; z1: number }
interface Enterable {
  cx: number; cz: number; theta: number; W: number; D: number; F: number;
  walls: Box2[][]; // local-space collision boxes per floor
  group: THREE.Group;
  noLift?: boolean;
  g?: number; // index of the ground floor (basement below it)
  stairs?: { x0: number; x1: number; z0: number; z1: number; zLow: number; zHigh: number; lower: number; upper: number }[];
}
const enterables: Enterable[] = [];
const solids: { minX: number; maxX: number; minZ: number; maxZ: number; fence?: boolean }[] = [];

function wallCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d6d9de'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#b9bdc4'; g.fillRect(0, 60, 64, 4);
  g.clearRect(6, 14, 52, 30); // open window (see-through via alphaTest)
  g.fillStyle = '#d6d9de'; g.fillRect(30, 14, 4, 30);
  g.fillStyle = '#c2c6cd'; g.fillRect(4, 44, 56, 3);
  return c;
}
function woodCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = ['#8b6b4a', '#7d5f40', '#94744f', '#86683f'][i % 4];
    g.fillRect(0, i * 16, 128, 16);
    g.fillStyle = '#00000033'; g.fillRect(0, i * 16, 128, 1);
    g.fillRect(((i * 53) % 128), i * 16, 1, 16);
  }
  return c;
}
function signCanvas(text: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const g = c.getContext('2d')!;
  g.fillStyle = '#052b14'; g.fillRect(0, 0, 256, 48);
  g.fillStyle = '#4dff88'; g.font = 'bold 30px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 26);
  return c;
}
const wallTex = tex(wallCanvas(), 1, 1);
const woodTex = tex(woodCanvas(), 1, 1);
const plainWall = new THREE.MeshStandardMaterial({ color: 0xd6d9de, roughness: 0.85, side: THREE.DoubleSide });
const ceilMat = mat(0xeeeeee, 0.9);
const roofMat = mat(0x44464b, 0.9);
const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: 2 });
const liftGlow = new THREE.MeshStandardMaterial({ color: 0x113344, emissive: 0x33ccff, emissiveIntensity: 1.6 });
const metalMat = mat(0x9aa3ad, 0.35, 0.8);
const furn = [0x3b6ea5, 0xa5523b, 0x4c8b5a, 0x7b5ea7, 0xc9a227, 0x555a63].map((c) => mat(c, 0.7));
const darkWood = mat(0x4a3322, 0.6);
const leafMat2 = mat(0x2e7d32, 0.8), potMat = mat(0x8d5a3b, 0.8);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
function wallPlane(parent: THREE.Object3D, len: number, h: number, x: number, y: number, z: number, rotY: number, windows: boolean, color?: number) {
  let m: THREE.Material = plainWall;
  if (windows) {
    const t = wallTex.clone(); t.needsUpdate = true; t.repeat.set(len / 4, h / 4);
    m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, ...(color !== undefined ? { color } : {}) });
  } else if (color !== undefined) m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, h), m);
  mesh.position.set(x, y, z); mesh.rotation.y = rotY;
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
}
function bx(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = false) {
  const mesh = new THREE.Mesh(unitBox, m);
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z); mesh.castShadow = shadow;
  parent.add(mesh);
  return mesh;
}

function makeEnterable(cx: number, cz: number, nx: number, nz: number, W: number, D: number, F: number, seed: number) {
  const r = rand(seed);
  const theta = Math.atan2(nx, nz); // local +Z (door side) -> world (nx,nz)
  const H = F * FLOOR_H;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = theta;
  scene.add(g);

  // shell
  wallPlane(g, W, H, 0, H / 2, -D / 2, 0, true);
  wallPlane(g, D, H, -W / 2, H / 2, 0, Math.PI / 2, true);
  wallPlane(g, D, H, W / 2, H / 2, 0, Math.PI / 2, true);
  const seg = (W - 4) / 2;
  wallPlane(g, seg, FLOOR_H, -(2 + seg / 2), FLOOR_H / 2, D / 2, 0, true);
  wallPlane(g, seg, FLOOR_H, 2 + seg / 2, FLOOR_H / 2, D / 2, 0, true);
  wallPlane(g, 4, 0.8, 0, 3.6, D / 2, 0, false);
  if (F > 1) wallPlane(g, W, H - FLOOR_H, 0, (FLOOR_H + H) / 2, D / 2, 0, true);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.66), new THREE.MeshBasicMaterial({ map: tex(signCanvas('ENTRANCE'), 1, 1), toneMapped: false }));
  sign.position.set(0, 3.6, D / 2 + 0.04); g.add(sign);

  // slabs: wood floor on top, plain ceiling below, dark roof on the last one
  const ft = woodTex.clone(); ft.needsUpdate = true; ft.repeat.set(W / 3, D / 3);
  const floorMat = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.55 });
  for (let k = 0; k <= F; k++) {
    const slabMats = [plainWall, plainWall, k === F ? roofMat : floorMat, ceilMat, plainWall, plainWall];
    const slab = new THREE.Mesh(unitBox, slabMats);
    slab.scale.set(W + 0.5, 0.3, D + 0.5);
    slab.position.set(0, k * FLOOR_H + SLAB_TOP - 0.15, 0);
    slab.receiveShadow = true; slab.castShadow = true;
    g.add(slab);
  }

  // ceiling lights (instanced) on every floor
  const px: [number, number, number][] = [];
  for (let k = 0; k < F; k++) for (let x = -W / 2 + 4; x < W / 2 - 2; x += 7) for (let z = -D / 2 + 4; z < D / 2 - 2; z += 7) px.push([x, k * FLOOR_H + 3.78, z]);
  const panels = new THREE.InstancedMesh(unitBox, panelMat, px.length);
  const mtx = new THREE.Matrix4();
  px.forEach((p, i) => { mtx.compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion(), new THREE.Vector3(1.4, 0.06, 1.4)); panels.setMatrixAt(i, mtx); });
  g.add(panels);

  // collision boxes (local), per floor + furniture
  const walls: Box2[][] = [];
  for (let k = 0; k < F; k++) {
    const b: Box2[] = [
      { x0: -W / 2 - 0.3, x1: W / 2 + 0.3, z0: -D / 2 - 0.3, z1: -D / 2 + 0.15 },
      { x0: -W / 2 - 0.3, x1: -W / 2 + 0.15, z0: -D / 2, z1: D / 2 },
      { x0: W / 2 - 0.15, x1: W / 2 + 0.3, z0: -D / 2, z1: D / 2 },
    ];
    if (k === 0) b.push({ x0: -W / 2 - 0.3, x1: -2, z0: D / 2 - 0.15, z1: D / 2 + 0.3 }, { x0: 2, x1: W / 2 + 0.3, z0: D / 2 - 0.15, z1: D / 2 + 0.3 });
    else b.push({ x0: -W / 2 - 0.3, x1: W / 2 + 0.3, z0: D / 2 - 0.15, z1: D / 2 + 0.3 });
    walls.push(b);
  }

  // lift (back wall) and furniture on each floor
  const liftZ = -D / 2 + 2.5;
  for (let k = 0; k < F; k++) {
    const y0 = floorY(k);
    bx(g, 2.6, 3, 0.2, metalMat, 0, y0 + 1.5, -D / 2 + 0.25);
    bx(g, 1.6, 0.08, 0.05, liftGlow, 0, y0 + 2.7, -D / 2 + 0.38);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.04, 28), liftGlow);
    pad.position.set(0, y0 + 0.03, liftZ); g.add(pad);
    const taken: Box2[] = [{ x0: -3.2, x1: 3.2, z0: -D / 2, z1: -D / 2 + 5.5 }];
    if (k === 0) taken.push({ x0: -2.8, x1: 2.8, z0: -D / 2, z1: D / 2 }); // keep the entrance aisle clear
    const tryPlace = (w: number, d: number): { x: number; z: number } | null => {
      for (let n = 0; n < 25; n++) {
        const x = (r() - 0.5) * (W - 5), z = (r() - 0.5) * (D - 5);
        const bb = { x0: x - w / 2 - 0.5, x1: x + w / 2 + 0.5, z0: z - d / 2 - 0.5, z1: z + d / 2 + 0.5 };
        if (!taken.some((t) => bb.x0 < t.x1 && bb.x1 > t.x0 && bb.z0 < t.z1 && bb.z1 > t.z0)) { taken.push(bb); return { x, z }; }
      }
      return null;
    };
    const n = 4 + Math.floor((W * D) / 220);
    for (let i = 0; i < n; i++) {
      const t = r();
      const col = furn[Math.floor(r() * furn.length)];
      if (t < 0.35) { // desk + chair
        const p = tryPlace(1.8, 1.9); if (!p) continue;
        bx(g, 1.8, 0.07, 0.9, darkWood, p.x, y0 + 0.76, p.z);
        bx(g, 1.7, 0.7, 0.8, col, p.x, y0 + 0.35, p.z);
        bx(g, 0.5, 0.08, 0.5, metalMat, p.x, y0 + 0.5, p.z + 1.0);
        bx(g, 0.5, 0.55, 0.08, metalMat, p.x, y0 + 0.8, p.z + 1.25);
        walls[k].push({ x0: p.x - 0.9, x1: p.x + 0.9, z0: p.z - 0.45, z1: p.z + 0.45 });
      } else if (t < 0.6) { // couch
        const p = tryPlace(2.2, 1); if (!p) continue;
        bx(g, 2.2, 0.45, 0.9, col, p.x, y0 + 0.25, p.z);
        bx(g, 2.2, 0.55, 0.22, col, p.x, y0 + 0.65, p.z - 0.4);
        walls[k].push({ x0: p.x - 1.1, x1: p.x + 1.1, z0: p.z - 0.5, z1: p.z + 0.5 });
      } else if (t < 0.85) { // plant
        const p = tryPlace(0.8, 0.8); if (!p) continue;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 10), potMat); pot.position.set(p.x, y0 + 0.25, p.z); g.add(pot);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), leafMat2); leaf.position.set(p.x, y0 + 1.0, p.z); g.add(leaf);
        walls[k].push({ x0: p.x - 0.4, x1: p.x + 0.4, z0: p.z - 0.4, z1: p.z + 0.4 });
      } else { // shelf against the left or right wall
        const side = r() < 0.5 ? -1 : 1;
        const z = (r() - 0.5) * (D - 6);
        const bb = { x0: side * (W / 2 - 1.2) - 0.6, x1: side * (W / 2 - 1.2) + 0.6, z0: z - 1, z1: z + 1 };
        if (taken.some((tk) => bb.x0 < tk.x1 && bb.x1 > tk.x0 && bb.z0 < tk.z1 && bb.z1 > tk.z0)) continue;
        taken.push(bb);
        bx(g, 0.5, 2.1, 1.8, darkWood, side * (W / 2 - 0.5), y0 + 1.05, z);
        walls[k].push({ x0: side * (W / 2 - 0.5) - 0.3, x1: side * (W / 2 - 0.5) + 0.3, z0: z - 0.9, z1: z + 0.9 });
        taken[taken.length - 1] = { x0: side * (W / 2 - 0.5) - 0.8, x1: side * (W / 2 - 0.5) + 0.8, z0: z - 1.3, z1: z + 1.3 };
      }
    }
    if (k === 0) { // reception counter in the lobby
      bx(g, 4, 1.1, 0.9, darkWood, -7, y0 + 0.55, 1);
      walls[0].push({ x0: -9, x1: -5, z0: 0.55, z1: 1.45 });
    }
  }

  // footprint for vehicles (world axis-aligned) and plane obstacle
  const swap = Math.abs(Math.sin(theta)) > 0.5;
  const ex = (swap ? D : W) / 2 + 0.6, ez = (swap ? W : D) / 2 + 0.6;
  solids.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez });
  obstacles.push({ x: cx, z: cz, r: Math.max(W, D) * 0.62, h: H + 3, planeOnly: true });
  enterables.push({ cx, cz, theta, W, D, F, walls, group: g });

  // paved path from the door to the ring road
  const door = new THREE.Vector3(cx + nx * (D / 2), 0, cz + nz * (D / 2));
  const along = nx !== 0 ? Math.abs(door.x) : Math.abs(door.z);
  const tOff = nx !== 0 ? door.z : door.x;
  const cross = Math.sqrt((RING_R + ROAD_W / 2) ** 2 - tOff * tOff);
  const L = along - cross;
  if (L > 1) {
    const pg = new THREE.Group();
    const mid = door.clone().addScaledVector(new THREE.Vector3(nx, 0, nz), L / 2);
    pg.position.set(mid.x, 0.12, mid.z); pg.rotation.y = theta;
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(9, L), pathMat);
    pm.rotation.x = -Math.PI / 2; pm.receiveShadow = true; pg.add(pm);
    scene.add(pg);
  }
}
const pathMat = new THREE.MeshStandardMaterial({ map: tex(speckle('#9b9b97', ['#85857f', '#aeaea8', '#777771'], 1800), 3, 3), roughness: 0.9 });

// 4 sides x 3 buildings, doors facing the ring road
{
  const dirs: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let seed = 100;
  dirs.forEach(([ox, oz]) => {
    for (const off of [-85, 0, 85]) {
      const W = [28, 36][Math.floor(rnd() * 2)], D = [20, 24, 28][Math.floor(rnd() * 3)], F = 3 + Math.floor(rnd() * 4);
      const c = RING_R + 48 + D / 2;
      const cx = ox * c + (oz !== 0 ? off : 0) * 1, cz = oz * c + (ox !== 0 ? off : 0) * 1;
      makeEnterable(cx, cz, -ox, -oz, W, D, F, seed++);
    }
  });
}

// ---------- estate location (built further down) ----------
const ESTATE = { x: -390, z: -300 }; // mansion centre
const EST = { x0: ESTATE.x - 62, x1: ESTATE.x + 76, z0: ESTATE.z - 62, z1: ESTATE.z + 62 };
const EST_A = { x: EST.x1 + 40, z: ESTATE.z };
function distSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
const nearEstate = (x: number, z: number, pad: number) => {
  const ang = Math.atan2(EST_A.z, EST_A.x), r0 = RING_R + ROAD_W / 2 + 1;
  return (x > EST.x0 - pad && x < EST.x1 + pad && z > EST.z0 - pad && z < EST.z1 + pad)
    || distSeg(x, z, Math.cos(ang) * r0, Math.sin(ang) * r0, EST_A.x, EST_A.z) < 12 + pad
    || distSeg(x, z, EST_A.x, EST_A.z, EST.x1, ESTATE.z) < 12 + pad;
};

// ---------- downtown skyscrapers ----------
const DOWNTOWN = { x: 452, z: 452 };
const DT_R = 250;
const beaconMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 0 });
const towerTrim = mat(0x2c3138, 0.4, 0.7);
const towerBase = mat(0x585d66, 0.8);

// curtain-wall glass: 8x8 panes per tile, lit panes (emissive) glow at night
const glassTints: [number, number, number][] = [[70, 120, 170], [60, 140, 150], [110, 120, 130], [150, 125, 95], [80, 100, 160]];
function glassTile(tint: [number, number, number]) {
  const S = 32, N = 8;
  const map = document.createElement('canvas'); map.width = map.height = S * N;
  const emi = document.createElement('canvas'); emi.width = emi.height = S * N;
  const m = map.getContext('2d')!, e = emi.getContext('2d')!;
  m.fillStyle = '#1d222a'; m.fillRect(0, 0, S * N, S * N);
  e.fillStyle = '#000'; e.fillRect(0, 0, S * N, S * N);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const j = (Math.random() - 0.5) * 26;
    m.fillStyle = `rgb(${tint[0] + j},${tint[1] + j},${tint[2] + j})`;
    m.fillRect(c * S + 2, r * S + 2, S - 4, S - 4);
    m.fillStyle = 'rgba(255,255,255,0.14)'; m.fillRect(c * S + 2, r * S + 2, S - 4, 5);
    if (Math.random() < 0.38) { e.fillStyle = Math.random() < 0.75 ? '#ffd9a0' : '#cfe6ff'; e.fillRect(c * S + 2, r * S + 2, S - 4, S - 4); }
  }
  return { map, emi };
}
const glassTiles = glassTints.map(glassTile);
function glassMat(variant: number, width: number, height: number) {
  const t = glassTiles[variant % glassTiles.length];
  const rx = Math.max(1, Math.round(width / 28.8)), ry = Math.max(1, Math.round(height / 28.8));
  const m = new THREE.MeshStandardMaterial({
    map: tex(t.map, rx, ry), emissive: 0xffffff, emissiveMap: tex(t.emi, rx, ry), emissiveIntensity: 0,
    metalness: 0.55, roughness: 0.16,
  });
  winMats.push(m);
  return m;
}
function slab3(parent: THREE.Object3D, w: number, h: number, d: number, variant: number, x: number, y0: number, z: number) {
  const gx = glassMat(variant, d, h), gz = glassMat(variant, w, h);
  const mesh = new THREE.Mesh(unitBox, [gx, gx, towerTrim, towerTrim, gz, gz]);
  mesh.scale.set(w, h, d); mesh.position.set(x, y0 + h / 2, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function spire(parent: THREE.Object3D, x: number, y: number, z: number, len: number) {
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.7, len, 8), towerTrim);
  s.position.set(x, y + len / 2, z); s.castShadow = true; parent.add(s);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), beaconMat);
  b.position.set(x, y + len + 0.6, z); parent.add(b);
}
function crownStrip(parent: THREE.Object3D, w: number, d: number, y: number, x = 0, z = 0) {
  const s = new THREE.Mesh(unitBox, lampMat);
  s.scale.set(w + 0.6, 1.2, d + 0.6); s.position.set(x, y, z); parent.add(s);
}

function makeSkyscraper(x: number, z: number, w: number, d: number, h: number, kind: number, variant: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  if (kind === 0) { // slab with podium + mechanical crown + antenna
    const pod = 14;
    const base = new THREE.Mesh(unitBox, towerBase); base.scale.set(w * 1.5, pod, d * 1.5); base.position.y = pod / 2; base.castShadow = base.receiveShadow = true; g.add(base);
    slab3(g, w, h - pod, d, variant, 0, pod, 0);
    bx(g, w * 0.5, h * 0.03, d * 0.5, towerTrim, 0, h + h * 0.015, 0, true);
    crownStrip(g, w, d, h - 1);
    spire(g, 0, h + h * 0.03, 0, h * 0.14);
  } else if (kind === 1) { // stepped tiers
    const t1 = h * 0.55, t2 = h * 0.3, t3 = h * 0.15;
    slab3(g, w, t1, d, variant, 0, 0, 0);
    slab3(g, w * 0.76, t2, d * 0.76, variant, 0, t1, 0);
    slab3(g, w * 0.5, t3, d * 0.5, variant + 1, 0, t1 + t2, 0);
    crownStrip(g, w * 0.5, d * 0.5, h - 1);
    spire(g, 0, h, 0, h * 0.18);
  } else if (kind === 2) { // round tower with dome
    const r = Math.min(w, d) * 0.55;
    const gm = glassMat(variant, Math.PI * 2 * r, h);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.94, h, 36), [gm, towerTrim, towerTrim]);
    cyl.position.y = h / 2; cyl.castShadow = cyl.receiveShadow = true; g.add(cyl);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), towerTrim);
    dome.position.y = h; dome.castShadow = true; g.add(dome);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.5, 6, 36), lampMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = h - 0.5; g.add(ring);
    spire(g, 0, h + r * 0.95, 0, h * 0.1);
  } else if (kind === 3) { // twin towers with sky bridge
    const tw = w * 0.42, gap = w * 0.16;
    for (const sx of [-1, 1]) {
      const tx = sx * (tw / 2 + gap / 2);
      slab3(g, tw, h, d, variant, tx, 0, 0);
      crownStrip(g, tw, d, h - 1, tx, 0);
      spire(g, tx, h, 0, h * 0.08);
    }
    bx(g, gap + 0.4, 9, d * 0.5, towerTrim, 0, h * 0.62, 0, true);
  } else { // pyramid-crowned shaft
    slab3(g, w, h, d, variant, 0, 0, 0);
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2, h * 0.14, 4), towerTrim);
    pyr.rotation.y = Math.PI / 4; pyr.scale.set(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414);
    pyr.position.y = h + h * 0.07; pyr.castShadow = true; g.add(pyr);
    spire(g, 0, h + h * 0.14, 0, h * 0.1);
  }
  obstacles.push({ x, z, r: Math.hypot(w, d) * 0.5, h: h * 1.25 });
  return g;
}

{
  // plaza + avenue from the ring road
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(DT_R, 48), new THREE.MeshStandardMaterial({ map: tex(speckle('#8e8e8a', ['#7a7a75', '#9f9f9a', '#6c6c68'], 1800), 120, 120), roughness: 0.9 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(DOWNTOWN.x, 0.1, DOWNTOWN.z); plaza.receiveShadow = true;
  scene.add(plaza);
  const dist = Math.hypot(DOWNTOWN.x, DOWNTOWN.z), ang = Math.atan2(DOWNTOWN.z, DOWNTOWN.x);
  const r0 = RING_R + ROAD_W / 2 - 1, r1 = dist - DT_R * 0.55, L = r1 - r0;
  const ave = new THREE.Group();
  ave.position.set(Math.cos(ang) * (r0 + L / 2), 0.14, Math.sin(ang) * (r0 + L / 2));
  ave.rotation.y = Math.PI / 2 - ang; // local +Z along the radial direction
  const at = tex(asphaltCv, 4, L / 4);
  const am = new THREE.Mesh(new THREE.PlaneGeometry(16, L), new THREE.MeshStandardMaterial({ map: at, roughness: 0.9 }));
  am.rotation.x = -Math.PI / 2; am.receiveShadow = true; ave.add(am);
  for (let s = -L / 2 + 8; s < L / 2 - 4; s += 14) {
    const dd = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 6), dashMat);
    dd.rotation.x = -Math.PI / 2; dd.position.set(0, 0.04, s); ave.add(dd);
  }
  scene.add(ave);

  // the towers: tallest in the centre, shorter toward the edge
  const spots: [number, number][] = [];
  for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) {
    const px = gx * 62 + (rnd() - 0.5) * 14, pz = gz * 62 + (rnd() - 0.5) * 14;
    if (Math.hypot(px, pz) < DT_R - 45) spots.push([px, pz]);
  }
  spots.forEach(([px, pz], i) => {
    const near = 1 - Math.hypot(px, pz) / (DT_R - 40);
    const w = 30 + rnd() * 18, d = 30 + rnd() * 18;
    const h = 110 + near * 220 * (0.75 + rnd() * 0.25);
    makeSkyscraper(DOWNTOWN.x + px, DOWNTOWN.z + pz, w, d, h, i % 5, Math.floor(rnd() * 5));
  });
}

// buildings (outside the ring)
for (let i = 0; i < 70; i++) {
  const a = rnd() * Math.PI * 2;
  const d = RING_R + 40 + rnd() * 500;
  const w = 12 + rnd() * 20, h = 10 + rnd() * 70, dep = 12 + rnd() * 20;
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  if (enterables.some((e) => Math.hypot(e.cx - x, e.cz - z) < 70) || Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) < DT_R + 30 || nearEstate(x, z, 70)) continue;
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
  if (Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) < DT_R + 10 || nearEstate(x, z, 8)) continue;
  if (enterables.some((e) => {
    const dx = x - e.cx, dz = z - e.cz, c = Math.cos(e.theta), sn = Math.sin(e.theta);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    return (Math.abs(lx) < e.W / 2 + 8 && Math.abs(lz) < e.D / 2 + 8) || (Math.abs(lx) < 8 && lz > 0 && lz < e.D / 2 + 80);
  })) continue;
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

// ---------- the mansion estate ----------
const rugMat = mat(0x7a1f2b, 0.95);
const marble = mat(0xe8e6e0, 0.3);
const stoneMat = mat(0x9a968c, 0.9);
const creamMat = mat(0xf0e6d0, 0.85);
const hedgeMat = mat(0x24602b, 0.95);
const roofSlate = mat(0x3b4350, 0.6);
const graniteMat = mat(0x2a2d33, 0.3, 0.2);
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2aa8d8, roughness: 0.05, metalness: 0.1, emissive: 0x0a3a55, emissiveIntensity: 0.5 });
const goldMat = mat(0xc9a227, 0.35, 0.8);

function worldAABB(cx: number, cz: number, theta: number, x0: number, x1: number, z0: number, z1: number) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]);
  return { minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])), minZ: Math.min(...pts.map((p) => p[1])), maxZ: Math.max(...pts.map((p) => p[1])) };
}
function roadBetween(ax: number, az: number, bx: number, bz: number, w: number, m: THREE.Material, y = 0.14, dashes = false) {
  const L = Math.hypot(bx - ax, bz - az);
  const g = new THREE.Group();
  g.position.set((ax + bx) / 2, y, (az + bz) / 2);
  g.rotation.y = Math.atan2(bx - ax, bz - az);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, L), m);
  mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true; g.add(mesh);
  if (dashes) for (let s = -L / 2 + 8; s < L / 2 - 4; s += 14) {
    const dd = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 6), dashMat);
    dd.rotation.x = -Math.PI / 2; dd.position.set(0, 0.04, s); g.add(dd);
  }
  scene.add(g);
}

function makeMansion(cx: number, cz: number, nx: number, nz: number) {
  const W = 68, D = 40, F = 3, G = 1, H = 8; // levels: 0 basement, 1 ground, 2 first floor
  const theta = Math.atan2(nx, nz);
  const g = new THREE.Group();
  g.position.set(cx, 0, cz); g.rotation.y = theta;
  scene.add(g);
  const cream = 0xf0e6d0;
  const LY = (k: number) => floorY(k - G); // local height of level k's floor
  const walls: Box2[][] = [[], [], []];
  const conc = new THREE.MeshStandardMaterial({ color: 0x8d8b84, roughness: 0.95, side: THREE.DoubleSide });
  const feltMat = mat(0x1b6b3a, 0.9);
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x7fb0ff, emissiveIntensity: 1.3 });

  // --- shell: cream walls with real window openings above ground, concrete below; 4 m double-door gap
  wallPlane(g, W, H, 0, H / 2, -D / 2, 0, true, cream);
  wallPlane(g, D, H, -W / 2, H / 2, 0, Math.PI / 2, true, cream);
  wallPlane(g, D, H, W / 2, H / 2, 0, Math.PI / 2, true, cream);
  wallPlane(g, 32, FLOOR_H, -18, FLOOR_H / 2, D / 2, 0, true, cream);
  wallPlane(g, 32, FLOOR_H, 18, FLOOR_H / 2, D / 2, 0, true, cream);
  wallPlane(g, 4, 0.8, 0, 3.6, D / 2, 0, false, cream);
  wallPlane(g, W, FLOOR_H, 0, FLOOR_H * 1.5, D / 2, 0, true, cream);
  for (const [len, x, z, ry] of [[W, 0, -D / 2, 0], [D, -W / 2, 0, Math.PI / 2], [D, W / 2, 0, Math.PI / 2], [W, 0, D / 2, 0]] as number[][]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, FLOOR_H), conc);
    m.position.set(x, -FLOOR_H / 2, z); m.rotation.y = ry; g.add(m);
  }
  for (let k = 0; k < F; k++) {
    walls[k].push(
      { x0: -W / 2 - 0.3, x1: W / 2 + 0.3, z0: -D / 2 - 0.3, z1: -D / 2 + 0.15 },
      { x0: -W / 2 - 0.3, x1: -W / 2 + 0.15, z0: -D / 2, z1: D / 2 },
      { x0: W / 2 - 0.15, x1: W / 2 + 0.3, z0: -D / 2, z1: D / 2 },
    );
    if (k === 1) walls[1].push({ x0: -W / 2 - 0.3, x1: -2, z0: D / 2 - 0.15, z1: D / 2 + 0.3 }, { x0: 2, x1: W / 2 + 0.3, z0: D / 2 - 0.15, z1: D / 2 + 0.3 });
    else walls[k].push({ x0: -W / 2 - 0.3, x1: W / 2 + 0.3, z0: D / 2 - 0.15, z1: D / 2 + 0.3 });
  }

  // --- slabs: basement floor, ground (opening for the basement stairs), first floor (opening for the grand stairs), roof
  const mkFloor = (w: number, d: number) => {
    const t = woodTex.clone(); t.needsUpdate = true; t.repeat.set(w / 3, d / 3);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
  };
  const slabPiece = (w: number, d: number, x: number, z: number, k: number, top?: THREE.Material) => {
    const m = new THREE.Mesh(unitBox, [plainWall, plainWall, top ?? mkFloor(w, d), ceilMat, plainWall, plainWall]);
    m.scale.set(w, 0.3, d); m.position.set(x, LY(k) - 0.15, z);
    m.receiveShadow = true; m.castShadow = true; g.add(m);
  };
  const SX0 = -W / 2 - 0.25, SX1 = W / 2 + 0.25, SZ0 = -D / 2 - 0.25, SZ1 = D / 2 + 0.25;
  const slabWithHole = (k: number, hx0: number, hx1: number, hz0: number, hz1: number) => {
    slabPiece(hx0 - SX0, SZ1 - SZ0, (SX0 + hx0) / 2, (SZ0 + SZ1) / 2, k);
    slabPiece(SX1 - hx1, SZ1 - SZ0, (hx1 + SX1) / 2, (SZ0 + SZ1) / 2, k);
    slabPiece(hx1 - hx0, SZ1 - hz1, (hx0 + hx1) / 2, (hz1 + SZ1) / 2, k);
    slabPiece(hx1 - hx0, hz0 - SZ0, (hx0 + hx1) / 2, (SZ0 + hz0) / 2, k);
  };
  slabPiece(SX1 - SX0, SZ1 - SZ0, 0, 0, 0);
  const BX0 = 4.6, BX1 = 8.2;
  slabWithHole(1, BX0, BX1, -11, -3);
  slabWithHole(2, -3.2, 3.2, -15, -3);
  slabPiece(SX1 - SX0, SZ1 - SZ0, 0, 0, 3, roofMat);

  // --- partitions: central hall, three rooms per wing on every level
  const part = (k: number, x0: number, x1: number, z0: number, z1: number) => {
    const m = new THREE.Mesh(unitBox, creamMat);
    m.scale.set(x1 - x0, FLOOR_H - 0.35, z1 - z0); m.position.set((x0 + x1) / 2, LY(k) + (FLOOR_H - 0.35) / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true; g.add(m);
    walls[k].push({ x0, x1, z0, z1 });
  };
  for (let k = 0; k < F; k++) {
    for (const sx of [-9, 9]) for (const [a, b] of [[-20, -15], [-12, -1.5], [1.5, 12], [15, 20]] as [number, number][]) part(k, sx - 0.15, sx + 0.15, a, b);
    for (const sz of [-7, 7]) { part(k, -W / 2, -9, sz - 0.15, sz + 0.15); part(k, 9, W / 2, sz - 0.15, sz + 0.15); }
  }

  // --- grand staircase (ground -> first floor)
  for (let i = 0; i < 20; i++) {
    const h = 0.2 * (i + 1);
    const st = new THREE.Mesh(unitBox, marble); st.scale.set(6, h, 0.6); st.position.set(0, LY(1) + h / 2, -3 - 0.6 * (i + 0.5));
    st.castShadow = st.receiveShadow = true; g.add(st);
  }
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(unitBox, darkWood); rail.scale.set(0.2, 0.9, 12); rail.position.set(sx * 3.2, LY(1) + 2.4, -9); g.add(rail);
    for (const k of [1, 2]) walls[k].push({ x0: sx * 3.2 - 0.2, x1: sx * 3.2 + 0.2, z0: -15, z1: -3 });
  }
  walls[2].push({ x0: -3.4, x1: 3.4, z0: -3.2, z1: -2.8 });
  // --- basement staircase (ground -> basement), beside the foyer
  for (let i = 0; i < 19; i++) {
    const top = LY(1) - 0.2 * (i + 1), h = top - LY(0);
    const st = new THREE.Mesh(unitBox, marble); st.scale.set(3.2, h, 0.4); st.position.set(6.4, LY(0) + h / 2, -3 - 0.4 * (i + 0.5));
    st.receiveShadow = true; g.add(st);
  }
  for (const [x0, x1] of [[BX0 - 0.2, BX0 + 0.2], [BX1 - 0.2, BX1 + 0.2]]) {
    const rail = new THREE.Mesh(unitBox, darkWood); rail.scale.set(0.2, 0.9, 8); rail.position.set((x0 + x1) / 2, LY(1) + 0.55, -7); g.add(rail);
    for (const k of [0, 1]) walls[k].push({ x0, x1, z0: -11, z1: -3 });
  }
  walls[1].push({ x0: BX0 - 0.2, x1: BX1 + 0.2, z0: -11.2, z1: -10.8 });

  // --- furniture helpers (axis-aligned, collide)
  const item = (k: number, w: number, h: number, d: number, m: THREE.Material, x: number, z: number, y = 0, collide = true) => {
    const mesh = new THREE.Mesh(unitBox, m);
    mesh.scale.set(w, h, d); mesh.position.set(x, LY(k) + y + h / 2, z); g.add(mesh);
    if (collide) walls[k].push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  };
  const plant = (k: number, x: number, z: number) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.55, 10), potMat); pot.position.set(x, LY(k) + 0.28, z); g.add(pot);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), leafMat2); leaf.position.set(x, LY(k) + 1.15, z); g.add(leaf);
    walls[k].push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  };
  const chandelier = (k: number, x: number, z: number) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), panelMat); s.position.set(x, LY(k) + 3.2, z); g.add(s);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.07, 6, 20), goldMat); r.rotation.x = Math.PI / 2; r.position.set(x, LY(k) + 3.0, z); g.add(r);
    const panel = new THREE.Mesh(unitBox, panelMat); panel.scale.set(1.4, 0.06, 1.4); panel.position.set(x, LY(k) + 3.86, z); g.add(panel);
  };
  const barrel = (x: number, z: number) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), darkWood); b.position.set(x, LY(0) + 0.55, z); g.add(b);
    walls[0].push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 });
  };
  const bed = (k: number, x: number, z: number, headX: number) => {
    item(k, 2.4, 0.55, 2.2, furn[1], x, z); item(k, 0.25, 1.4, 2.4, darkWood, headX, z);
    item(k, 0.7, 0.55, 0.7, darkWood, x, z - 1.9); item(k, 0.7, 0.55, 0.7, darkWood, x, z + 1.9);
  };
  const [sofa, sofa2, sofa3] = [furn[0], furn[1], furn[4]];

  // GROUND FLOOR — foyer, living room, dining room, ballroom, library, kitchen, pantry
  item(1, 4, 0.02, 20, rugMat, 0, 10, 0, false);
  for (const [px, pz] of [[-7.5, 18.5], [7.5, 18.5], [-7.5, -18.5], [7.5, -18.5]]) plant(1, px, pz);
  chandelier(1, 0, 13); chandelier(1, 0, 1);
  item(1, 1.4, 1.6, 6, stoneMat, -33.2, 13.5); item(1, 1.8, 0.15, 6.4, darkWood, -33, 13.5, 1.6, false);
  item(1, 10, 0.02, 8, rugMat, -24, 13.5, 0, false);
  item(1, 4.2, 0.5, 1.2, sofa, -24, 18.4); item(1, 4.2, 0.6, 0.28, sofa, -24, 18.95, 0.5, false);
  item(1, 4.2, 0.5, 1.2, sofa2, -24, 8.6); item(1, 4.2, 0.6, 0.28, sofa2, -24, 8.05, 0.5, false);
  item(1, 2.6, 0.4, 1.2, darkWood, -24, 13.5); item(1, 1.1, 0.55, 1.1, sofa3, -29.5, 13.5); item(1, 1.1, 0.55, 1.1, sofa3, -18.5, 13.5);
  for (const [px, pz] of [[-10.5, 19], [-10.5, 8], [-33, 19], [-33, 8]]) plant(1, px, pz);
  chandelier(1, -29, 13.5); chandelier(1, -19, 13.5);
  item(1, 12, 0.8, 1.8, darkWood, -21.5, 0);
  for (let i = 0; i < 6; i++) for (const sz of [-1.6, 1.6]) item(1, 0.6, 0.95, 0.6, sofa3, -26.5 + i * 2, sz);
  item(1, 6, 1.1, 0.6, darkWood, -21.5, -6.4); plant(1, -33, 6); plant(1, -10.5, -6);
  chandelier(1, -27, 0); chandelier(1, -16, 0);
  item(1, 2.4, 0.9, 1.5, graniteMat, -30, -13.5); item(1, 2.2, 0.08, 1.1, graniteMat, -30, -13.5, 0.9, false);
  for (const bxx of [-31, -26, -21, -16]) item(1, 2.6, 0.5, 0.7, sofa2, bxx, -19.3);
  plant(1, -33, -8); plant(1, -10.5, -8); plant(1, -10.5, -19);
  chandelier(1, -28, -13.5); chandelier(1, -21.5, -13.5); chandelier(1, -15, -13.5);
  for (const z of [8.9, 12.3, 15.7]) item(1, 0.6, 2.8, 3.4, darkWood, 33.3, z);
  item(1, 14, 2.8, 0.6, darkWood, 22, 19.4);
  item(1, 2.8, 0.8, 1.2, darkWood, 15, 9.2); item(1, 0.6, 0.9, 0.6, sofa, 15, 10.4);
  item(1, 1.3, 0.55, 1.3, furn[3], 24, 13); item(1, 1.3, 0.55, 1.3, furn[3], 28, 13); item(1, 6, 0.02, 4, rugMat, 26, 13, 0, false);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), goldMat); globe.position.set(15.7, LY(1) + 1.05, 9.2); g.add(globe);
  chandelier(1, 21.5, 13.5);
  item(1, 18, 0.95, 0.7, graniteMat, 21.5, 6.3); item(1, 0.7, 0.95, 10, graniteMat, 33.3, 0);
  item(1, 6, 0.95, 1.8, graniteMat, 22, 0); for (let i = 0; i < 4; i++) item(1, 0.5, 0.75, 0.5, furn[5], 19.5 + i * 1.7, 1.9);
  item(1, 1.2, 2.1, 1, metalMat, 32.9, -5.5);
  chandelier(1, 15, 0); chandelier(1, 22, 0); chandelier(1, 28, 0);
  item(1, 18, 2.2, 0.6, darkWood, 21.5, -19.4); item(1, 0.6, 2.2, 10, darkWood, 33.3, -13.5);
  for (const [px, pz] of [[15, -12], [17, -14], [26, -12]]) item(1, 1.2, 1, 1.2, darkWood, px, pz);
  chandelier(1, 21.5, -13.5);

  // FIRST FLOOR — landing and six bedrooms/studies
  chandelier(2, 0, 13); chandelier(2, 0, 1);
  item(2, 6, 0.5, 1, sofa, 0, 17); plant(2, -7.5, 18.5); plant(2, 7.5, 18.5); plant(2, -7.5, -18.5); plant(2, 7.5, -18.5);
  bed(2, -31, 13.5, -33.2); item(2, 8, 0.02, 6, rugMat, -24, 13.5, 0, false);
  for (const wx of [-28, -23, -18]) item(2, 3.4, 2.4, 0.7, darkWood, wx, 19.5);
  item(2, 3.4, 0.5, 1.1, sofa, -20, 9); item(2, 1.8, 0.8, 0.8, darkWood, -12, 19.4); chandelier(2, -24, 13.5);
  bed(2, -31, 0, -33.2); item(2, 3.4, 2.4, 0.7, darkWood, -20, 6.4); item(2, 2.4, 0.8, 1.1, darkWood, -14, -6.3); chandelier(2, -22, 0);
  bed(2, -31, -13.5, -33.2); item(2, 3.4, 2.4, 0.7, darkWood, -20, -7.6); item(2, 2.4, 0.8, 1.1, darkWood, -14, -19.3); chandelier(2, -22, -13.5);
  bed(2, 31, 13.5, 33.2); for (const wx of [20, 25]) item(2, 3.4, 2.4, 0.7, darkWood, wx, 19.5);
  item(2, 7, 0.02, 5, rugMat, 24, 13.5, 0, false); chandelier(2, 22, 13.5);
  item(2, 3, 0.8, 1.3, darkWood, 24, 0); item(2, 0.6, 0.9, 0.6, sofa, 24, 1.4);
  for (const z of [-4, -1, 2]) item(2, 0.6, 2.8, 2.6, darkWood, 33.3, z);
  item(2, 3.4, 0.5, 1.1, sofa3, 16, -5); chandelier(2, 22, 0);
  bed(2, 31, -13.5, 33.2); item(2, 3.4, 2.4, 0.7, darkWood, 20, -19.4); chandelier(2, 22, -13.5);

  // BASEMENT — cinema, wine cellar, gym, games room, indoor pool, server room
  item(0, 3, 0.02, 36, rugMat, 0, 0, 0, false);
  chandelier(0, 0, 14); chandelier(0, 0, 4); chandelier(0, 0, -14);
  const scr = new THREE.Mesh(unitBox, screenMat); scr.scale.set(0.2, 6, 11); scr.position.set(-33.6, LY(0) + 3.3, 13.5); g.add(scr);
  for (const sx of [-14, -18, -22]) for (const sz of [9.5, 11.8, 14.2, 16.5]) item(0, 1.2, 1, 1.3, furn[0], sx, sz);
  chandelier(0, -24, 13.5);
  item(0, 25, 2.4, 0.8, darkWood, -21.5, -6.4); item(0, 25, 2.4, 0.8, darkWood, -21.5, 6.4); item(0, 0.8, 2.4, 10, darkWood, -33.5, 0);
  item(0, 3.2, 0.9, 1.6, darkWood, -21, 0); for (const sz of [-1.6, 1.6]) item(0, 0.5, 0.7, 0.5, furn[5], -21, sz);
  barrel(-12, 3.5); barrel(-12, -3.5); barrel(-12, 0); chandelier(0, -24, 0); chandelier(0, -15, 0);
  for (const tx of [-30, -27, -24, -21]) item(0, 0.9, 1.3, 2.2, metalMat, tx, -18.4);
  item(0, 2.4, 0.5, 1, darkWood, -16, -13); item(0, 6, 1.4, 0.7, metalMat, -22, -7.9); item(0, 10, 0.02, 6, graniteMat, -22, -13, 0, false);
  chandelier(0, -25, -13.5); chandelier(0, -16, -13.5);
  item(0, 3.8, 0.9, 2.1, feltMat, 20, 13.5); item(0, 4.2, 0.25, 2.5, darkWood, 20, 13.5, 0.65, false);
  item(0, 12, 1.1, 0.9, darkWood, 24, 19.2); for (let i = 0; i < 5; i++) item(0, 0.5, 0.8, 0.5, furn[5], 19 + i * 2, 17.9);
  for (const [i, z] of [[0, 9], [1, 11], [2, 13]]) { item(0, 1, 2, 0.9, furn[i], 33.2, z); item(0, 0.05, 0.7, 0.6, screenMat, 32.7, z, 1.1, false); }
  item(0, 3.4, 0.5, 1.1, sofa, 14, 9); chandelier(0, 22, 13.5); chandelier(0, 14, 13.5);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), waterMat); pool.rotation.x = -Math.PI / 2; pool.position.set(22, LY(0) + 0.13, 0); g.add(pool);
  for (const [px, pz, pw, pd] of [[22, 4.2, 18.8, 0.4], [22, -4.2, 18.8, 0.4], [12.8, 0, 0.4, 8.8], [31.2, 0, 0.4, 8.8]]) item(0, pw, 0.14, pd, creamMat, px, pz, 0, false);
  walls[0].push({ x0: 12.9, x1: 31.1, z0: -4.1, z1: 4.1 });
  for (const px of [16, 22, 28]) item(0, 2, 0.4, 0.8, creamMat, px, 5.8); item(0, 2, 0.4, 0.8, creamMat, 16, -5.8);
  chandelier(0, 22, 5.8); chandelier(0, 14, 0);
  for (let px = 14; px <= 32; px += 3) { item(0, 1.1, 2.2, 0.9, metalMat, px, -19.4); const gl = new THREE.Mesh(unitBox, liftGlow); gl.scale.set(0.7, 0.1, 0.05); gl.position.set(px, LY(0) + 1.6, -18.9); g.add(gl); }
  item(0, 1.6, 1.8, 1.6, metalMat, 33, -13.5); item(0, 1.2, 1, 1.2, darkWood, 15, -12); item(0, 1.2, 1, 1.2, darkWood, 17.2, -13.4);
  chandelier(0, 22, -13.5); chandelier(0, 14, -13.5);

  // --- exterior: portico, steps, roof, chimneys, corner turrets
  const ZP = D / 2 + 6.4;
  for (const sx of [-13, -9, -5, 5, 9, 13]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 5.4, 16), marble); col.position.set(sx, 2.8, ZP); col.castShadow = true; g.add(col);
    walls[1].push({ x0: sx - 0.6, x1: sx + 0.6, z0: ZP - 0.6, z1: ZP + 0.6 });
  }
  bx(g, 30, 0.5, 8.5, creamMat, 0, 5.7, D / 2 + 4.25, true);
  for (let i = 0; i < 3; i++) bx(g, 28 - i * 0.8, 0.12, 1.2, stoneMat, 0, 0.14 - i * 0.04, D / 2 + 8.2 + i * 0.5);
  for (const sx of [-2.8, 2.8]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), lampMat); l.position.set(sx, 2.8, D / 2 + 0.25); g.add(l); }
  const prof = new THREE.Shape();
  prof.moveTo(-(D / 2 + 1.6), 0); prof.lineTo(D / 2 + 1.6, 0); prof.lineTo(0, 8); prof.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(prof, { depth: W + 3, bevelEnabled: false });
  roofGeo.translate(0, 0, -(W + 3) / 2);
  const roof = new THREE.Mesh(roofGeo, roofSlate); roof.rotation.y = Math.PI / 2; roof.position.y = H + 0.3; roof.castShadow = roof.receiveShadow = true; g.add(roof);
  for (const [chx, chz] of [[-24, -9], [24, 9], [-8, -14], [10, 14]]) bx(g, 2, 7, 2, stoneMat, chx, H + 4.5, chz, true);
  const ped = new THREE.Shape(); ped.moveTo(-15, 0); ped.lineTo(15, 0); ped.lineTo(0, 4.6); ped.closePath();
  const pedMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 0.6, bevelEnabled: false }), creamMat);
  pedMesh.position.set(0, 5.95, D / 2 + 8.2); pedMesh.castShadow = true; g.add(pedMesh);
  const wc = Math.cos(theta), ws = Math.sin(theta);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * (W / 2 + 3.2), lz = sz * (D / 2);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.2, H + 3, 20), creamMat); tw.position.set(lx, (H + 3) / 2, lz); tw.castShadow = true; g.add(tw);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.8, 4.5, 20), roofSlate); cap.position.set(lx, H + 3 + 2.25, lz); cap.castShadow = true; g.add(cap);
    obstacles.push({ x: cx + lx * wc + lz * ws, z: cz - lx * ws + lz * wc, r: 3.4, h: H + 7 });
  }

  // register (footprint + portico for vehicles; no lift, two staircases instead)
  solids.push(worldAABB(cx, cz, theta, -W / 2 - 0.6, W / 2 + 0.6, -D / 2 - 0.6, D / 2 + 0.6));
  solids.push(worldAABB(cx, cz, theta, -16, 16, D / 2, D / 2 + 9));
  obstacles.push({ x: cx, z: cz, r: Math.hypot(W, D) * 0.55, h: H + 8, planeOnly: true });
  enterables.push({
    cx, cz, theta, W, D, F, g: G, walls, group: g, noLift: true,
    stairs: [
      { x0: -3, x1: 3, z0: -15, z1: -3, zLow: -3, zHigh: -15, lower: 1, upper: 2 },
      { x0: BX0 + 0.2, x1: BX1 - 0.2, z0: -11, z1: -3, zLow: -11, zHigh: -3, lower: 0, upper: 1 },
    ],
  });
}

{
  const gz = ESTATE.z;
  // lawn, walls and gate
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(EST.x1 - EST.x0, EST.z1 - EST.z0), new THREE.MeshStandardMaterial({ map: tex(speckle('#3f8f3d', ['#2f7a2f', '#56a64a', '#6bb55a', '#2a6e2c'], 3500), 34, 31), roughness: 0.95 }));
  lawn.rotation.x = -Math.PI / 2; lawn.position.set((EST.x0 + EST.x1) / 2, 0.08, (EST.z0 + EST.z1) / 2); lawn.receiveShadow = true; scene.add(lawn);
  const wall = (x0: number, x1: number, z0: number, z1: number) => {
    bx(scene, x1 - x0, 2.6, z1 - z0, stoneMat, (x0 + x1) / 2, 1.3, (z0 + z1) / 2, true);
    solids.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, fence: true });
  };
  wall(EST.x0, EST.x1, EST.z0 - 0.4, EST.z0 + 0.4); wall(EST.x0, EST.x1, EST.z1 - 0.4, EST.z1 + 0.4);
  wall(EST.x0 - 0.4, EST.x0 + 0.4, EST.z0, EST.z1);
  wall(EST.x1 - 0.4, EST.x1 + 0.4, EST.z0, gz - 4.5); wall(EST.x1 - 0.4, EST.x1 + 0.4, gz + 4.5, EST.z1);
  for (const sz of [-5.2, 5.2]) {
    bx(scene, 1.6, 5.4, 1.6, stoneMat, EST.x1, 2.7, gz + sz, true);
    solids.push({ minX: EST.x1 - 0.8, maxX: EST.x1 + 0.8, minZ: gz + sz - 0.8, maxZ: gz + sz + 0.8, fence: true });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), lampMat); lamp.position.set(EST.x1, 5.9, gz + sz); scene.add(lamp);
  }
  bx(scene, 0.5, 0.5, 10.4, goldMat, EST.x1, 5.3, gz, true);
  const gsign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.2), new THREE.MeshBasicMaterial({ map: tex(signCanvas('THE MANOR'), 1, 1), toneMapped: false, side: THREE.DoubleSide }));
  gsign.rotation.y = Math.PI / 2; gsign.position.set(EST.x1 + 0.3, 4.6, gz); scene.add(gsign);

  // avenue from the ring road, driveway, roundabout with fountain
  const asphalt = (w: number, L: number) => new THREE.MeshStandardMaterial({ map: tex(asphaltCv, w / 4, L / 4), roughness: 0.9 });
  const gravel = (w: number, L: number) => new THREE.MeshStandardMaterial({ map: tex(speckle('#b5ab94', ['#a39a83', '#c6bda6', '#8f8670'], 2200), w / 4, L / 4), roughness: 0.95 });
  const a1 = EST_A, p0x = Math.cos(Math.atan2(a1.z, a1.x)) * (RING_R + ROAD_W / 2 + 1), p0z = Math.sin(Math.atan2(a1.z, a1.x)) * (RING_R + ROAD_W / 2 + 1);
  roadBetween(p0x, p0z, a1.x, a1.z, 14, asphalt(14, Math.hypot(a1.x - p0x, a1.z - p0z)), 0.14, true);
  roadBetween(a1.x, gz, EST.x1 + 1, gz, 14, asphalt(14, a1.x - EST.x1), 0.14, true);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 24), asphalt(18, 18)); disc.rotation.x = -Math.PI / 2; disc.position.set(a1.x, 0.14, gz); scene.add(disc);
  const FX = ESTATE.x + 45;
  roadBetween(EST.x1, gz, FX + 10, gz, 9, gravel(9, EST.x1 - FX), 0.12);
  const rbRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 10.5, 40), gravel(20, 20)); rbRing.rotation.x = -Math.PI / 2; rbRing.position.set(FX, 0.125, gz); rbRing.receiveShadow = true; scene.add(rbRing);
  roadBetween(FX - 10, gz, ESTATE.x + 29, gz, 9, gravel(9, FX - 10 - ESTATE.x), 0.12);
  // fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4, 0.8, 28), stoneMat); basin.position.set(FX, 0.4, gz); basin.castShadow = true; scene.add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.05, 28), waterMat); water.position.set(FX, 0.8, gz); scene.add(water);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 2.4, 12), stoneMat); pillar.position.set(FX, 1.9, gz); pillar.castShadow = true; scene.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.7, 0.4, 20), stoneMat); bowl.position.set(FX, 2.9, gz); scene.add(bowl);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.05, 20), waterMat); top.position.set(FX, 3.12, gz); scene.add(top);
  obstacles.push({ x: FX, z: gz, r: 4.2, h: 4 });

  // garage with two parked cars, open to the south side of the drive
  const GX = ESTATE.x + 8, GZ = ESTATE.z + 46;
  roadBetween(FX - 3, gz + 10, GX + 10, GZ - 0.5, 7, gravel(7, 40), 0.12);
  bx(scene, 16, 0.2, 12, stoneMat, GX + 8, 0.1, GZ + 6);
  bx(scene, 16.6, 0.5, 12.6, creamMat, GX + 8, 5.25, GZ + 6, true);
  for (const [x, z, w, d] of [[GX + 8, GZ + 12.2, 16.6, 0.4], [GX - 0.2, GZ + 6, 0.4, 12.6], [GX + 16.2, GZ + 6, 0.4, 12.6]] as number[][]) {
    bx(scene, w, 5, d, creamMat, x, 2.5, z, true);
    solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }
  for (const [cxg, colr] of [[GX + 4, 0x15151a], [GX + 12, 0xc9a227]] as [number, number][]) {
    const car = buildCar(colr); car.position.set(cxg, 0.15, GZ + 7); scene.add(car);
  }

  // pool behind the house (west side)
  const PX = ESTATE.x - 41;
  bx(scene, 24, 0.1, 15, stoneMat, PX, 0.13, gz);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), waterMat); pool.rotation.x = -Math.PI / 2; pool.position.set(PX, 0.2, gz); scene.add(pool);
  for (const sz of [-6, -5.1, 5.1, 6]) bx(scene, 1.6, 0.35, 0.6, creamMat, PX - 5 + (sz > 0 ? 0 : 3), 0.3, gz + sz * 1.0);

  // garden: trimmed hedges along the drive, topiary, lamp posts, trees
  for (const sz of [-8, 8]) {
    bx(scene, 20, 1.3, 1.1, hedgeMat, ESTATE.x + 56, 0.75, gz + sz, true);
    solids.push({ minX: ESTATE.x + 46, maxX: ESTATE.x + 66, minZ: gz + sz - 0.55, maxZ: gz + sz + 0.55, fence: true });
  }
  for (const [tx, tz] of [[-26, -24], [-26, 24], [33, -27], [34, 27], [60, -30], [60, 40], [-50, 40], [-50, -40], [10, -40], [40, -45]]) {
    const t = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, trunkMat); tr.position.y = 1.5; const lf = new THREE.Mesh(leafGeo, leafMat); lf.position.y = 6;
    tr.castShadow = lf.castShadow = true; t.add(tr, lf); t.position.set(ESTATE.x + tx, 0, gz + tz); scene.add(t);
    obstacles.push({ x: ESTATE.x + tx, z: gz + tz, r: 0.9, h: 10 });
  }
  for (const [tx, tz] of [[30, -5.5], [30, 5.5], [46, -13], [46, 13]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8), poleMat); post.position.set(ESTATE.x + tx, 0.9, gz + tz); scene.add(post);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampMat); b.position.set(ESTATE.x + tx, 1.95, gz + tz); scene.add(b);
  }
  makeMansion(ESTATE.x, ESTATE.z, 1, 0);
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
  if (e.code === 'KeyF') action();
  if (e.code === 'KeyH') spawnMansion();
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
  onFoot = false; person.m.visible = false; indoor.intensity = 0;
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
  onFoot = false; person.m.visible = false;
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
function touchLayout(kind: Kind | 'foot'): Btn[] {
  if (kind === 'foot') return [
    ['◀', 'KeyA', 'l', 0, 0], ['▶', 'KeyD', 'l', 1, 0],
    ['BACK', 'KeyS', 'r', 0, 0], ['WALK', 'KeyW', 'r', 1, 0], ['RUN', 'ShiftLeft', 'r', 0, 1],
  ];
  if (kind === 'plane') return [
    ['◀', 'KeyA', 'l', 0, 0], ['▶', 'KeyD', 'l', 1, 0], ['Q', 'KeyQ', 'l', 0, 1], ['E', 'KeyE', 'l', 1, 1],
    ['PITCH ▲', 'ArrowDown', 'r', 0, 0], ['PITCH ▼', 'ArrowUp', 'r', 1, 0], ['THR +', 'KeyW', 'r', 0, 1], ['THR −', 'KeyS', 'r', 1, 1],
  ];
  return [
    ['◀', 'KeyA', 'l', 0, 0], ['▶', 'KeyD', 'l', 1, 0],
    ['BRAKE', 'KeyS', 'r', 0, 0], ['GAS', 'KeyW', 'r', 1, 0], ['HAND\nBRAKE', 'Space', 'r', 0, 1],
  ];
}
function buildTouch(kind: Kind | 'foot') {
  if (!IS_TOUCH) return;
  document.body.classList.add('touch');
  touchEl.innerHTML = '<div class="grp l"></div><div class="grp r"></div><div class="mini"><button data-k="R">⟲ Reset</button><button data-k="C">📷</button><button data-k="H">🏠</button><button data-k="F">🚪 F</button><button data-k="T">🌙</button></div>';
  for (const [label, code, side, col, row] of touchLayout(kind)) {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.gridColumn = String(col + 1);
    b.style.gridRow = String(row + 1);
    const press = (e: Event) => { e.preventDefault(); if (code === 'KeyF') { action(); return; } keys.add(code); b.classList.add('p'); startAudio(); };
    const release = (e: Event) => { e.preventDefault(); keys.delete(code); b.classList.remove('p'); };
    b.addEventListener('pointerdown', press);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    touchEl.querySelector('.' + side)!.appendChild(b);
  }
  touchEl.querySelectorAll<HTMLButtonElement>('.mini button').forEach((b) =>
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (b.dataset.k === 'R') respawn(); else if (b.dataset.k === 'F') action(); else if (b.dataset.k === 'H') spawnMansion(); else if (b.dataset.k === 'T') hour = (hour + 4) % 24; else camMode = (camMode + 1) % 3; startAudio(); }),
  );
}

function updateHelp() {
  buildTouch(onFoot ? 'foot' : cur.kind);
  const common = '<b>1/2/3</b> switch vehicle · <b>R</b> reset · <b>C</b> camera · <b>T</b> time of day · <b>H</b> spawn in mansion · <b>M</b> mute<br>';
  const help = document.getElementById('help')!;
  if (onFoot) { help.innerHTML = IS_TOUCH ? 'Drag the screen to look. Walk into a building with a green ENTRANCE sign; step on the cyan lift pad and tap 🚪 F.' : '<b>W/S</b> walk · <b>A/D</b> turn · <b>Q/E</b> strafe · <b>Shift</b> run<br>Drag the mouse to look around<br><b>F</b> get back in / use the lift (cyan pad)<br>Enter buildings with a green ENTRANCE sign.'; return; }
  if (IS_TOUCH) { help.innerHTML = cur.kind === 'plane' ? 'Hold THR + to speed up, then PITCH ▲ at ~80 km/h to take off.' : 'Stay on the tarmac — grass slows you down.'; return; }
  if (cur.kind === 'plane') {
    help.innerHTML = common + '<b>W/S</b> throttle · <b>↓/↑</b> pitch up/down<br><b>A/D</b> bank &amp; turn · <b>Q/E</b> rudder<br>Take off: full throttle, pull up at ~80 km/h.';
  } else {
    help.innerHTML = common + '<b>W/↑</b> gas · <b>S/↓</b> brake/reverse<br><b>A/D</b> or <b>←/→</b> steer · <b>Space</b> handbrake<br><b>F</b> get out (when slow) — walk into buildings!';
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
  for (const q of solids) {
    const cx = Math.max(q.minX, Math.min(v.pos.x, q.maxX)), cz = Math.max(q.minZ, Math.min(v.pos.z, q.maxZ));
    let dx = v.pos.x - cx, dz = v.pos.z - cz, d = Math.hypot(dx, dz);
    if (d < rad) {
      if (d < 1e-6) { dx = -v.pos.x; dz = -v.pos.z; d = Math.hypot(dx, dz) || 1; }
      const n = (rad - d) / d;
      v.pos.x += dx * n; v.pos.z += dz * n;
      if (-(v.vx * dx + v.vz * dz) / d > 6) bump();
      bounce(v, dx / d, dz / d);
    }
  }
  for (const o of obstacles) {
    if (o.planeOnly) continue;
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
  const p = !onFoot && cur.kind !== 'plane' ? cur : null;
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
    else if (onFoot) { consider(walker.x, walker.z); if (cur.kind !== 'plane') consider(cur.pos.x, cur.pos.z); }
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
    } else if (!onFoot && cur.pos.y < 3.5 && d < 4) { crash(cur, 'CRASHED'); return; }
  }
}

function updatePeds(dt: number) {
  const p = !onFoot && cur.kind !== 'plane' ? cur : null;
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

// ---------- on foot ----------
let onFoot = false;
function personModel(shirt: number) {
  const m = new THREE.Group();
  const body = box(0.5, 0.75, 0.3, shirt, 0, 1.15, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(0xf0c8a0)); head.position.y = 1.75; head.castShadow = true;
  const mkLeg = (x: number) => { const g = new THREE.Group(); g.position.set(x, 0.8, 0); g.add(box(0.2, 0.8, 0.22, 0x2b3a67, 0, -0.4, 0)); return g; };
  const legL = mkLeg(-0.13), legR = mkLeg(0.13);
  m.add(body, head, legL, legR);
  m.scale.setScalar(1.05);
  m.visible = false;
  scene.add(m);
  return { m, legL, legR };
}
const person = personModel(0x1e90ff);
const walker = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, floor: 0, phase: 0, moving: 0, b: null as Enterable | null };
const indoor = new THREE.PointLight(0xfff0dd, 0, 30, 1.2);
scene.add(indoor);
const promptEl = document.getElementById('prompt')!;

const fy = (b: Enterable, k: number) => floorY(k - (b.g ?? 0));
const floorText = (b: Enterable, k: number) => b.g === undefined ? `floor ${k + 1}/${b.F}` : k < b.g ? (b.g - k > 1 ? `basement ${b.g - k}` : 'basement') : k === b.g ? 'ground floor' : `floor ${k - b.g}`;
const toLocal = (b: Enterable, x: number, z: number): [number, number] => {
  const dx = x - b.cx, dz = z - b.cz, c = Math.cos(b.theta), s = Math.sin(b.theta);
  return [dx * c - dz * s, dx * s + dz * c];
};
const toWorld = (b: Enterable, lx: number, lz: number): [number, number] => {
  const c = Math.cos(b.theta), s = Math.sin(b.theta);
  return [b.cx + lx * c + lz * s, b.cz - lx * s + lz * c];
};
function nearLift(b: Enterable) {
  if (b.noLift) return false;
  const [lx, lz] = toLocal(b, walker.x, walker.z);
  return Math.hypot(lx, lz - (-b.D / 2 + 2.5)) < 2.4;
}

function stepWalker(dt: number) {
  const fIn = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
  const turn = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
  const sIn = axis(['KeyQ'], ['KeyE']);
  const run = down('ShiftLeft', 'ShiftRight');
  const w = walker;
  w.heading += turn * 2.2 * dt;
  const sp = run ? 5.5 : 2.4;
  const fx = -Math.sin(w.heading), fz = -Math.cos(w.heading);
  const rx = Math.cos(w.heading), rz = -Math.sin(w.heading); // right
  const mx = fx * fIn + rx * sIn, mz = fz * fIn + rz * sIn;
  const ml = Math.hypot(mx, mz) || 1;
  const moving = fIn !== 0 || sIn !== 0;
  if (moving) { w.x += (mx / ml) * sp * dt; w.z += (mz / ml) * sp * dt; }
  w.moving = moving ? sp : 0;

  // which building are we inside?
  let inside: Enterable | null = null;
  for (const b of enterables) {
    const [lx, lz] = toLocal(b, w.x, w.z);
    if (Math.abs(lx) < b.W / 2 - 0.1 && Math.abs(lz) < b.D / 2 - 0.1) { inside = b; break; }
  }
  if (!inside) w.floor = -1; else if (w.floor < 0) w.floor = inside.g ?? 0;
  w.b = inside;

  // collisions
  const R = 0.4;
  if (!inside) {
    for (const q of solids) {
      if (!q.fence) continue;
      const qx = Math.max(q.minX, Math.min(w.x, q.maxX)), qz = Math.max(q.minZ, Math.min(w.z, q.maxZ));
      const dx = w.x - qx, dz = w.z - qz, d = Math.hypot(dx, dz);
      if (d < R && d > 1e-6) { const n = (R - d) / d; w.x += dx * n; w.z += dz * n; }
    }
    for (const o of obstacles) {
      if (o.planeOnly) continue;
      const dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz);
      if (d < o.r + R) { const n = (o.r + R - d) / (d || 1); w.x += dx * n; w.z += dz * n; }
    }
  }
  for (const b of enterables) {
    let [lx, lz] = toLocal(b, w.x, w.z);
    if (Math.abs(lx) > b.W / 2 + 4 || Math.abs(lz) > b.D / 2 + 4) continue;
    for (const bb of b.walls[w.floor < 0 ? (b.g ?? 0) : Math.min(w.floor, b.F - 1)]) {
      const cx = Math.max(bb.x0, Math.min(lx, bb.x1)), cz = Math.max(bb.z0, Math.min(lz, bb.z1));
      let dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz);
      if (d < R) {
        if (d < 1e-6) { dx = 0; dz = 1; d = 1; }
        const n = (R - d) / d; lx += dx * n; lz += dz * n;
      }
    }
    [w.x, w.z] = toWorld(b, lx, lz);
  }
  let ty = inside ? fy(inside, w.floor) : 0;
  if (inside && inside.stairs) {
    const [slx, slz] = toLocal(inside, w.x, w.z);
    for (const st of inside.stairs) {
      if (slx > st.x0 && slx < st.x1 && slz > st.z0 && slz < st.z1) {
        const t = THREE.MathUtils.clamp((slz - st.zLow) / (st.zHigh - st.zLow), 0, 1);
        ty = fy(inside, st.lower) + t * FLOOR_H; w.floor = t > 0.5 ? st.upper : st.lower;
        break;
      }
    }
  }
  w.y += (ty - w.y) * Math.min(1, dt * 14);

  // model
  person.m.position.set(w.x, w.y, w.z);
  person.m.rotation.y = w.heading;
  w.phase += w.moving * 2 * dt;
  const sw = w.moving ? Math.sin(w.phase) * 0.7 : 0;
  person.legL.rotation.x = sw; person.legR.rotation.x = -sw;

  // indoor light follows the player
  if (inside) {
    indoor.position.set(w.x, w.y + 2.9, w.z);
    indoor.intensity = 40 + 220 * nightF;
  } else indoor.intensity = 0;
}

function stepWalkerCamera(dt: number) {
  const w = walker;
  fwd.set(-Math.sin(w.heading), 0, -Math.cos(w.heading));
  if (Math.abs(camera.fov - 72) > 0.05) { camera.fov = 72; camera.updateProjectionMatrix(); }
  if (w.b) { // first person inside buildings
    person.m.visible = false;
    camera.position.set(w.x, w.y + 1.65, w.z);
    camLook.set(w.x + fwd.x * Math.cos(w.pitch), w.y + 1.65 + Math.sin(w.pitch), w.z + fwd.z * Math.cos(w.pitch));
    camera.lookAt(camLook);
    camInit = false;
  } else {
    person.m.visible = true;
    const target = vTmp.set(w.x - fwd.x * 4.2, w.y + 2.1 + w.pitch * 3, w.z - fwd.z * 4.2);
    if (!camInit) { camPos.copy(target); camInit = true; }
    camPos.lerp(target, 1 - Math.exp(-dt * 8));
    camera.position.copy(camPos);
    camLook.set(w.x + fwd.x * 2, w.y + 1.4, w.z + fwd.z * 2);
    camera.lookAt(camLook);
  }
}

function action() {
  if (onFoot) {
    const b = walker.b;
    if (b && nearLift(b)) {
      walker.floor = (walker.floor + 1) % b.F;
      walker.y = fy(b, walker.floor);
      toast(`FLOOR ${walker.floor + 1} / ${b.F}`);
      return;
    }
    const d = Math.hypot(walker.x - cur.pos.x, walker.z - cur.pos.z);
    if (!b && d < (cur.kind === 'plane' ? 9 : 5)) {
      onFoot = false; person.m.visible = false; camInit = false;
      updateHelp();
    } else toast(b ? 'Find the lift pad (cyan circle)' : 'No vehicle nearby');
    return;
  }
  const slow = cur.kind === 'plane' ? cur.onGround && cur.speed < 4 : Math.abs(cur.speed) < 5;
  if (!slow) { toast('Slow down first'); return; }
  let h: number;
  if (cur.kind === 'plane') { fwd.set(0, 0, -1).applyQuaternion(cur.quat); h = Math.atan2(-fwd.x, -fwd.z); cur.speed = 0; cur.throttle = 0; }
  else { h = cur.heading; cur.vx = cur.vz = 0; cur.speed = 0; }
  const side = cur.kind === 'plane' ? 6.5 : 2.4;
  walker.x = cur.pos.x - Math.cos(h) * side;
  walker.z = cur.pos.z + Math.sin(h) * side;
  walker.heading = h; walker.pitch = 0; walker.floor = -1; walker.y = 0; walker.b = null;
  onFoot = true; person.m.visible = true; camInit = false;
  updateHelp();
}

// look around by dragging (mouse or finger)
{
  let drag = false, lx = 0, ly = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointerup', () => (drag = false));
  addEventListener('pointermove', (e) => {
    if (!drag || !onFoot) return;
    walker.heading -= (e.clientX - lx) * 0.006;
    walker.pitch = THREE.MathUtils.clamp(walker.pitch - (e.clientY - ly) * 0.004, -1.2, 1.2);
    lx = e.clientX; ly = e.clientY;
  });
}

// spawn point inside the mansion foyer (H key / 🏠 button / #mansion in the URL)
function spawnMansion() {
  const m = enterables[enterables.length - 1];
  if (cur.kind === 'plane') select('car');
  const w = walker;
  [w.x, w.z] = toWorld(m, 0, 9);
  w.heading = m.theta; w.pitch = 0; w.floor = m.g ?? 0; w.y = fy(m, w.floor); w.b = m; w.moving = 0;
  // park the vehicle on the gravel drive in front of the portico, facing the house
  const v = cur;
  [v.pos.x, v.pos.z] = toWorld(m, 0, m.D / 2 + 11);
  v.pos.y = 0; v.heading = m.theta; v.vx = v.vz = v.speed = v.steer = v.yawRate = 0; v.gear = 1;
  v.model.position.copy(v.pos); v.model.rotation.set(0, v.heading, 0);
  onFoot = true; person.m.visible = false; camInit = false;
  updateHelp();
  toast('Welcome to The Manor');
}

function promptText(): string {
  if (onFoot) {
    const b = walker.b;
    if (b && nearLift(b)) return `F — take the lift to floor ${((walker.floor + 1) % b.F) + 1}`;
    if (!b && Math.hypot(walker.x - cur.pos.x, walker.z - cur.pos.z) < (cur.kind === 'plane' ? 9 : 5)) return 'F — get back in';
    return '';
  }
  const slow = cur.kind === 'plane' ? cur.onGround && cur.speed < 4 : Math.abs(cur.speed) < 5;
  return slow ? 'F — get out' : '';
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
  if (onFoot) { gain.gain.setTargetAtTime(0, t, 0.05); return; }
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
  if (onFoot) {
    speedEl.innerHTML = `${Math.round(walker.moving * 3.6)}<small> km/h</small>`;
    altEl.textContent = `${clock()} · ON FOOT${walker.b ? ` · ${floorText(walker.b, walker.floor)}` : ''}`;
    barEl.style.width = '0%';
    return;
  }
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
  if (onFoot) stepWalker(dt); else if (cur.kind === 'plane') stepPlane(cur, dt); else stepGround(cur, dt);
  updateTraffic(dt);
  updatePeds(dt);
  if (onFoot) stepWalkerCamera(dt); else stepCamera(cur, dt);
  hour = (hour + dt / 30) % 24;
  beaconMat.emissiveIntensity = (0.5 + nightF * 3) * (Math.sin(now / 450) > 0 ? 1 : 0.1);
  applyTime();
  if (onFoot && walker.b && walker.b.g !== undefined && walker.floor < walker.b.g) { hemi.intensity *= 0.2; scene.environmentIntensity *= 0.15; }
  updateSmoke(dt);
  sky.position.copy(camera.position);
  stars.position.copy(camera.position);
  const sd = sunDirV.y > -0.05 ? sunDirV : sunDirV.clone().negate();
  const focus = onFoot ? vTmp.set(walker.x, 0, walker.z) : cur.pos;
  sun.position.copy(focus).addScaledVector(sd, 700);
  sun.target.position.copy(focus);
  // headlights
  if (cur.kind === 'plane') fwd.set(0, 0, -1).applyQuaternion(cur.quat); else fwd.set(-Math.sin(cur.heading), 0, -Math.cos(cur.heading));
  headlight.position.copy(cur.pos).addScaledVector(fwd, 2.2); headlight.position.y += 1;
  headlight.target.position.copy(cur.pos).addScaledVector(fwd, 60); headlight.target.position.y = cur.kind === 'plane' ? cur.pos.y - 8 : 0;
  headlight.intensity = onFoot ? 0 : nightF * 1500;
  const pt = promptText();
  if (promptEl.textContent !== pt) { promptEl.textContent = pt; promptEl.style.opacity = pt ? '1' : '0'; }
  updateHud(cur);
  updateAudio(cur);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

select('car');
if (location.hash === '#mansion') spawnMansion();
addEventListener('hashchange', () => { if (location.hash === '#mansion') spawnMansion(); });
requestAnimationFrame(frame);

// test hook
(window as unknown as { __sim: unknown }).__sim = { get v() { return cur; }, keys, select, action, spawnMansion, walker, enterables, get onFoot() { return onFoot; }, tp: (k: 'car' | 'ped') => { const v = cur; if (k === 'car') { const c = traffic[2]; v.pos.set(c.x, 0, c.z); v.heading = c.m.rotation.y; v.pos.addScaledVector(new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading)), 14); } else { const q = peds[0]; v.pos.set(q.m.position.x, 0, q.m.position.z + 12); v.heading = 0; } v.speed = 15; v.vx = -Math.sin(v.heading) * 15; v.vz = -Math.cos(v.heading) * 15; camInit = false; }, test: () => ({ cars: traffic.map((c) => +c.v.toFixed(1)).slice(0, 6), down: peds.filter((q) => q.state === 'down').length }) };
