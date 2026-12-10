import * as THREE from 'three';

/* ============================================================
   RAINBOW OBBY — a colourful 3D obstacle course
   ============================================================ */

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
{
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3a8bff');
  grad.addColorStop(0.55, '#8fd3ff');
  grad.addColorStop(0.85, '#ffe3f1');
  grad.addColorStop(1, '#fff1c9');
  g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
}
scene.fog = new THREE.Fog(0xcdeaff, 140, 620);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);

scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa6ff, 1.25));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- audio (tiny synth) ----------
let ac = null;
function tone(f, d = 0.12, type = 'square', vol = 0.05, slide = 0) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, ac.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), ac.currentTime + d);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
  o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + d);
}
const sfx = {
  jump: () => tone(380, 0.14, 'square', 0.04, 320),
  land: () => tone(120, 0.08, 'triangle', 0.06, -40),
  die: () => tone(300, 0.4, 'sawtooth', 0.06, -250),
  gem: () => { tone(880, 0.1, 'triangle', 0.07); setTimeout(() => tone(1320, 0.16, 'triangle', 0.07), 70); },
  cp: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.07), i * 90)),
  boing: () => tone(200, 0.35, 'sine', 0.09, 700),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.08), i * 110)),
};

// ---------- course building ----------
const PAL = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#7bd957', '#2ec4b6', '#4cc9f0', '#4361ee', '#9d4edd', '#f72585'];
let colorI = 0;
const pick = () => PAL[colorI++ % PAL.length];

const world = new THREE.Group();
scene.add(world);
const solids = [], hazards = [], movers = [], crumbles = [], bars = [], gems = [], flags = [];
const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 });

function setBox(s) {
  s.min.set(s.c.x - s.hw, s.c.y - s.hh, s.c.z - s.hd);
  s.max.set(s.c.x + s.hw, s.c.y + s.hh, s.c.z + s.hd);
}

function box(x, top, z, w, d, o = {}) {
  const h = o.h ?? 1.2;
  const color = o.color ?? pick();
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.42, metalness: 0.04,
    emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  const c = new V3(x, top - h / 2, z);
  mesh.position.copy(c);
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
  world.add(mesh);
  const s = {
    mesh, mat, c, base: c.clone(), top, hw: w / 2, hh: h / 2, hd: d / 2,
    min: new V3(), max: new V3(), delta: new V3(), active: true,
    type: o.type ?? 'solid', move: o.move, cp: o.cp, finish: !!o.finish, state: 0, t: 0, color,
  };
  setBox(s);
  if (s.type === 'lava') hazards.push(s); else solids.push(s);
  if (s.move) movers.push(s);
  if (s.type === 'crumble') crumbles.push(s);
  if (s.cp !== undefined) addFlag(s);
  if (o.gem) addGem(x, top + 1.6, z);
  return s;
}

function addFlag(s) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.y = 1.8; pole.castShadow = true;
  const fm = new THREE.MeshStandardMaterial({ color: 0x888888, side: THREE.DoubleSide, emissive: 0x000000 });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), fm);
  flag.position.set(0.9, 3.0, 0);
  g.add(pole, flag);
  g.position.set(s.c.x - s.hw + 0.8, s.top, s.c.z - s.hd + 0.8);
  world.add(g);
  s.flagMat = fm; s.flagMesh = flag;
  flags.push(s);
}

let Z = 0;
function seg(x, top, w, d, gap, o) {
  Z -= gap;
  const zc = Z - d / 2;
  const s = box(x, top, zc, w, d, o);
  Z = zc - d / 2;
  return s;
}

function addGem(x, y, z) {
  const m = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.5),
    new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffa800, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.5 }),
  );
  m.position.set(x, y, z); m.castShadow = true;
  world.add(m);
  gems.push({ m, y, got: false, ph: Math.random() * 6 });
}

function spinner(x, bottom, z, len, speed, o = {}) {
  const h = o.h ?? 0.75, th = o.th ?? 1.0;
  const g = new THREE.Group();
  g.position.set(x, bottom + h / 2, z);
  const color = o.color ?? pick();
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(len, h, th),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.35 }),
  );
  bar.castShadow = true;
  bar.add(new THREE.LineSegments(new THREE.EdgesGeometry(bar.geometry), new THREE.LineBasicMaterial({ color: 0xffffff })));
  g.add(bar);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, h + 0.5, 16), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  post.castShadow = true;
  g.add(post);
  g.rotation.y = o.angle ?? 0;
  world.add(g);
  bars.push({ g, x, z, y0: bottom, y1: bottom + h, len, th, speed, angle: o.angle ?? 0 });
}

function buildCourse() {
  const T0 = 0;
  // ---- Stage 1: Rainbow Road ----
  box(0, 0, 0, 14, 14, { cp: 0, color: '#ffd60a', h: 1.6 });
  Z = -7;
  for (let i = 0; i < 6; i++) seg(i % 2 ? 3 : -3, T0, 4, 4, 2 + i * 0.25, { gem: i === 5 });
  let top = 0;
  for (let k = 1; k <= 6; k++) { top += 1.2; seg(k % 2 ? -1.5 : 1.5, top, 5, 3, 1.2, { gem: k === 6 }); }
  const T = top; // 7.2
  seg(-2.5, T, 3.6, 3.6, 3);
  seg(2.5, T, 3.6, 3.6, 3.2);
  seg(0, T, 13, 13, 3, { cp: 1, h: 1.6 });

  // ---- Stage 2: Beam Me Up ----
  seg(0, T, 1.6, 16, 2);
  seg(0, T, 5, 5, 0);
  [-1.6, 1.6, -1.6, 1.6].forEach((x) => seg(x, T, 1.5, 5, 2.6));
  seg(0, T, 5, 5, 2.6, { gem: true });
  seg(0, T, 1.0, 20, 0);
  seg(0, T, 5, 5, 0);
  seg(3, T, 1.2, 8, 2.4);
  seg(-3, T, 1.2, 8, 2.6);
  seg(0, T, 13, 13, 2.6, { cp: 2, h: 1.6 });

  // ---- Stage 3: Lava Lake ----
  const lavaStart = Z;
  seg(0, T, 4, 4, 2.6, { move: { ax: 'x', amp: 5, sp: 1.2, ph: 0 } });
  seg(0, T, 8, 6, 2.6, { gem: true });
  seg(-3, T, 4, 4, 3.4, { move: { ax: 'z', amp: 1.6, sp: 1.3, ph: 0 } });
  seg(3, T, 4, 4, 3.4, { move: { ax: 'z', amp: 1.6, sp: 1.3, ph: Math.PI } });
  seg(0, T, 8, 6, 3.2);
  for (let i = 0; i < 4; i++) seg(i % 2 ? 2.6 : -2.6, T, 2.6, 2.6, 3.6, { gem: i === 3 });
  seg(0, T, 4, 4, 3, { move: { ax: 'x', amp: 6, sp: 1.5, ph: 0 } });
  seg(0, T, 4, 4, 2.4, { move: { ax: 'x', amp: 6, sp: 1.5, ph: Math.PI } });
  seg(0, T, 7, 5, 2.6);
  const lavaEnd = Z;
  seg(0, T, 13, 13, 2.6, { cp: 3, h: 1.6 });
  const lava = box(0, T - 2.6, (lavaStart + lavaEnd) / 2 - 1, 54, lavaStart - lavaEnd + 4, {
    type: 'lava', h: 1, color: '#ff3d00', emissive: '#ff5a00', ei: 0.9,
  });
  lava.isLava = true;

  // ---- Stage 4: Spin Cycle ----
  let p = seg(0, T, 18, 18, 3.2);
  spinner(p.c.x, T, p.c.z, 16, 1.7);
  seg(0, T, 3.2, 6, 2.6);
  p = seg(0, T, 18, 18, 2.6, { gem: true });
  spinner(p.c.x, T, p.c.z, 16, -1.4);
  spinner(p.c.x, T, p.c.z, 16, -1.4, { angle: Math.PI / 2, color: pick() });
  seg(0, T, 3.2, 6, 2.6);
  p = seg(0, T, 18, 18, 2.6);
  spinner(p.c.x, T, p.c.z, 16, 2.2);
  spinner(p.c.x, T + 1.6, p.c.z, 16, -1.3, { angle: 0.6, h: 0.5, th: 0.8 });
  seg(0, T, 13, 13, 3, { cp: 4, h: 1.6 });

  // ---- Stage 5: Crumble Crunch ----
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < 9; r++) {
    Z -= 1.9 + (r % 3 === 2 ? 0.8 : 0);
    const zc = Z - 1.6;
    const xs = [-3.6, 0, 3.6];
    let keep = xs.filter(() => rnd() < 0.72);
    while (keep.length < 2) keep = xs.filter(() => rnd() < 0.8);
    keep.forEach((x, i) => box(x, T, zc, 3.2, 3.2, { type: 'crumble', gem: r === 4 && i === 0 }));
    Z = zc - 1.6;
  }
  seg(0, T, 13, 13, 2.2, { cp: 5, h: 1.6 });

  // ---- Stage 6: Bounce House ----
  let curTop = T;
  let cur = solids[solids.length - 1];
  for (let i = 0; i < 3; i++) {
    const pad = box(cur.c.x, curTop + 0.06, cur.c.z - cur.hd + 2.4, 3.4, 3.4, { type: 'bounce', h: 0.5, color: '#ff2e93', emissive: '#ff2e93', ei: 0.5 });
    pad.mesh.userData.pad = true;
    curTop += 6.4;
    const last = i === 2;
    const size = last ? 13 : 9;
    const nz = pad.c.z - 12.3 - (size - 9) / 2;
    cur = box(0, curTop, nz, size, size, last ? { cp: 6, h: 1.6 } : { gem: true });
  }
  Z = cur.c.z - cur.hd;
  const T6 = curTop;

  // ---- Stage 7: Victory Lap ----
  let t = T6;
  for (let i = 0; i < 12; i++) {
    t -= 0.9;
    const mv = i % 4 === 3 ? { ax: 'x', amp: 3.2, sp: 1.3, ph: i } : undefined;
    seg(i % 2 ? 3 : -3, t, 3.8, 3.8, 3 + (i % 3) * 0.4, { move: mv, gem: i === 5 || i === 10 });
  }
  const fin = seg(0, t, 24, 24, 3.2, { finish: true, h: 1.8, color: '#ffd60a' });
  buildFinishDecor(fin);
}

let trophy;
function buildFinishDecor(fin) {
  // rainbow arch
  const cols = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#7bd957', '#4cc9f0', '#4361ee', '#9d4edd'];
  cols.forEach((c, i) => {
    const r = 9 - i * 0.7;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.4, 12, 48, Math.PI), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 }));
    m.position.set(fin.c.x, fin.top, fin.c.z - 6);
    m.castShadow = true;
    world.add(m);
  });
  trophy = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa200, emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.2 });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.2, 24), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  ped.position.y = 0.6;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.2), gold);
  star.position.y = 2.8;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.12, 8, 40), gold);
  ring.position.y = 2.8; ring.rotation.x = Math.PI / 2;
  trophy.add(ped, star, ring);
  trophy.userData = { star, ring };
  trophy.position.set(fin.c.x, fin.top, fin.c.z - 1);
  trophy.traverse((o) => { o.castShadow = true; });
  world.add(trophy);
}

buildCourse();
const courseEndZ = Z;
const totalGems = gems.length;

// ---------- scenery ----------
const sceneryItems = [];
(function buildScenery() {
  const rand = (a, b) => a + Math.random() * (b - a);
  const geos = [
    new THREE.SphereGeometry(1, 20, 14), new THREE.BoxGeometry(1.6, 1.6, 1.6),
    new THREE.TorusGeometry(1, 0.35, 12, 28), new THREE.ConeGeometry(1, 2, 20), new THREE.IcosahedronGeometry(1.1, 0),
  ];
  for (let i = 0; i < 110; i++) {
    const c = new THREE.Color(PAL[i % PAL.length]);
    const m = new THREE.Mesh(geos[i % geos.length], new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.12 }));
    const side = Math.random() < 0.5 ? -1 : 1;
    m.position.set(side * rand(34, 130), rand(-25, 70), rand(40, courseEndZ - 40));
    const s = rand(2, 9); m.scale.setScalar(s);
    m.userData.spin = new V3(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.2, 0.2));
    m.userData.bob = rand(0, 6);
    sceneryItems.push(m);
    scene.add(m);
  }
  // clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25, transparent: true, opacity: 0.93 });
  for (let i = 0; i < 70; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(rand(4, 8), 14, 10), cloudMat);
      b.position.set(k * 5 - 10 + rand(-2, 2), rand(-1.5, 2), rand(-3, 3));
      b.scale.y = 0.6; g.add(b);
    }
    g.position.set(rand(-260, 260), i < 40 ? rand(-60, -30) : rand(40, 110), rand(120, courseEndZ - 160));
    scene.add(g);
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: 0xf4fbff, fog: true }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -72;
  scene.add(sea);
})();

// ---------- player ----------
const HW = 0.4, H = 2.0;
const SPEED = 10, JUMP = 15.5, GRAV = 40, BOUNCE = 31;

const player = new THREE.Group();
const legs = [], arms = [];
let body;
(function makeChar() {
  const M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 });
  const add = (m) => { m.castShadow = true; return m; };
  body = new THREE.Group();
  const torso = add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.48), M(0xff6b35)));
  torso.position.y = 1.2; body.add(torso);
  const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), M(0xffd9a0)));
  head.position.y = 1.95; body.add(head);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0x1b1b2f }));
    eye.position.set(sx * 0.14, 2.0, 0.32); body.add(eye);
  }
  const hat = add(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 16), M(0x9d4edd)));
  hat.position.y = 2.5; body.add(hat);
  const pom = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), M(0xffe14d)));
  pom.position.y = 2.82; body.add(pom);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.22, 0.72, 0);
    const lm = add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.34), M(0x2e7bff))); lm.position.y = -0.36; leg.add(lm);
    const shoe = add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.5), M(0xff2e93))); shoe.position.set(0, -0.66, 0.06); leg.add(shoe);
    body.add(leg); legs.push(leg);
    const arm = new THREE.Group(); arm.position.set(sx * 0.58, 1.6, 0);
    const am = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.8, 0.28), M(0xffd9a0))); am.position.y = -0.34; arm.add(am);
    body.add(arm); arms.push(arm);
  }
  player.add(body);
  scene.add(player);
})();

const pos = new V3(0, 0, 2);
let vx = 0, vy = 0, vz = 0;
let ground = null, jumped = false, coyote = 0, jumpBuf = 0, facing = 0, walkPh = 0, squash = 0;
let spawn = new V3(0, 0, 2), cpIndex = 0;
let T = 0;           // world time
let started = false, finished = false, runTime = 0, deaths = 0, gemCount = 0;

// ---------- input ----------
const keys = {};
let jumpHeld = false;
const stick = { x: 0, y: 0 };
let yaw = 0, pitch = 0.5, dist = 13;

function wake() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* ignore */ } }
}
addEventListener('keydown', (e) => {
  wake();
  if (e.repeat) { e.preventDefault(); return; }
  keys[e.code] = true;
  if (e.code === 'Space') { jumpBuf = 0.12; jumpHeld = true; hideIntro(); e.preventDefault(); }
  if (e.code === 'KeyR' && !finished) die(true);
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Space') jumpHeld = false;
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; jumpHeld = false; });

let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  wake(); hideIntro();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  yaw -= (e.clientX - drag.x) * 0.006;
  pitch = clamp(pitch + (e.clientY - drag.y) * 0.005, 0.05, 1.45);
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);
renderer.domElement.addEventListener('wheel', (e) => { dist = clamp(dist + e.deltaY * 0.01, 6, 26); e.preventDefault(); }, { passive: false });

// touch controls
const stickEl = $('stick'), knob = $('knob'), jumpBtn = $('jumpBtn');
let stickId = null, stickC = { x: 0, y: 0 };
stickEl.addEventListener('pointerdown', (e) => {
  wake(); hideIntro();
  stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId);
  const r = stickEl.getBoundingClientRect(); stickC = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  moveStick(e);
});
function moveStick(e) {
  let dx = (e.clientX - stickC.x) / 55, dy = (e.clientY - stickC.y) / 55;
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  stick.x = dx; stick.y = -dy;
  knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
}
stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
const stickEnd = (e) => { if (e.pointerId === stickId) { stickId = null; stick.x = stick.y = 0; knob.style.transform = ''; } };
stickEl.addEventListener('pointerup', stickEnd); stickEl.addEventListener('pointercancel', stickEnd);
jumpBtn.addEventListener('pointerdown', (e) => { wake(); hideIntro(); jumpBuf = 0.12; jumpHeld = true; e.preventDefault(); });
jumpBtn.addEventListener('pointerup', () => { jumpHeld = false; });
jumpBtn.addEventListener('pointercancel', () => { jumpHeld = false; });
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');

// ---------- HUD / UI ----------
const NAMES = ['Rainbow Road', 'Beam Me Up', 'Lava Lake', 'Spin Cycle', 'Crumble Crunch', 'Bounce House', 'Victory Lap'];
function hideIntro() { $('intro').classList.add('hidden'); if (!started) { started = true; } }
function toast(txt, sub) {
  const t = $('toast');
  t.innerHTML = `${txt}<small>${sub || ''}</small>`;
  t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function hud() {
  $('stage').textContent = `STAGE ${Math.min(cpIndex + 1, 7)}/7 · ${NAMES[Math.min(cpIndex, 6)]}`;
  $('time').textContent = fmt(runTime);
  $('gems').textContent = `${gemCount}/${totalGems}`;
  $('deaths').textContent = deaths;
}

// ---------- particles ----------
const parts = [];
const pGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
function burst(p, n, speed, colors, life = 0.9) {
  for (let i = 0; i < n; i++) {
    const c = colors[i % colors.length];
    const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: c }));
    m.position.copy(p);
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 0.3;
    parts.push({ m, v: new V3(Math.cos(a) * speed * Math.random(), u * speed * 0.7 + speed * 0.4, Math.sin(a) * speed * Math.random()), life, max: life });
    scene.add(m);
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); parts.splice(i, 1); continue; }
    p.v.y -= 22 * dt;
    p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5;
    p.m.scale.setScalar(Math.min(1, (p.life / p.max) * 2));
  }
}

// ---------- game logic ----------
function respawn() {
  pos.copy(spawn); vx = vy = vz = 0; ground = null;
  facing = Math.PI; // model faces +z; course runs toward -z
}
function die(manual) {
  if (finished) return;
  if (!manual) deaths++;
  sfx.die();
  burst(pos.clone().add(new V3(0, 1, 0)), 36, 8, ['#ff4d6d', '#ff9f1c', '#ffd60a', '#ffffff']);
  const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  respawn();
}

function overlaps(s, shrink = 0) {
  return pos.x + HW > s.min.x + shrink && pos.x - HW < s.max.x - shrink &&
    pos.y + H > s.min.y + shrink && pos.y < s.max.y - shrink &&
    pos.z + HW > s.min.z + shrink && pos.z - HW < s.max.z - shrink;
}

function resolveH(axis) {
  for (const s of solids) {
    if (!s.active || !overlaps(s) || pos.y >= s.max.y - 0.1) continue;
    if (axis === 'x') { pos.x = pos.x < s.c.x ? s.min.x - HW : s.max.x + HW; vx = 0; }
    else { pos.z = pos.z < s.c.z ? s.min.z - HW : s.max.z + HW; vz = 0; }
  }
}

function step(dt) {
  T += dt;
  if (started && !finished) runTime += dt;

  // moving platforms
  for (const s of movers) {
    const m = s.move, o = Math.sin(T * m.sp + m.ph) * m.amp;
    const px = s.c.x, pz = s.c.z;
    s.c.copy(s.base); s.c[m.ax] += o;
    s.delta.set(s.c.x - px, 0, s.c.z - pz);
    s.mesh.position.copy(s.c); setBox(s);
  }
  if (ground && ground.move) { pos.x += ground.delta.x; pos.z += ground.delta.z; }

  // crumbling tiles
  for (const s of crumbles) {
    if (s.state === 0) { s.mesh.position.copy(s.c); }
    else if (s.state === 1) {
      s.t += dt;
      s.mesh.position.set(s.c.x + (Math.random() - 0.5) * 0.12, s.c.y, s.c.z + (Math.random() - 0.5) * 0.12);
      s.mat.emissive.set('#ffffff'); s.mat.emissiveIntensity = 0.25 + 0.25 * Math.sin(s.t * 40);
      if (s.t > 0.65) { s.state = 2; s.t = 0; s.active = false; sfx.land(); }
    } else if (s.state === 2) {
      s.t += dt;
      s.mesh.position.y = s.c.y - s.t * s.t * 30;
      s.mesh.rotation.x += dt * 2;
      if (s.t > 1.3) s.mesh.visible = false;
      if (s.t > 3.2) {
        s.state = 0; s.t = 0; s.active = true; s.mesh.visible = true;
        s.mesh.rotation.set(0, 0, 0); s.mesh.position.copy(s.c);
        s.mat.emissive.set('#000000'); s.mat.emissiveIntensity = 1;
      }
    }
  }

  // input
  let ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x;
  let iy = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + stick.y;
  const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  if (il > 0.05) started = true;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const tvx = (fx * iy + rx * ix) * SPEED, tvz = (fz * iy + rz * ix) * SPEED;
  const acc = (ground ? (il > 0.05 ? 90 : 70) : 34) * dt;
  vx = approach(vx, tvx, acc); vz = approach(vz, tvz, acc);

  coyote = ground ? 0.12 : coyote - dt;
  jumpBuf -= dt;
  if (jumpBuf > 0 && coyote > 0) { vy = JUMP; jumped = true; jumpBuf = 0; coyote = 0; ground = null; sfx.jump(); }
  if (jumped && !jumpHeld && vy > 5) vy -= 55 * dt;
  vy = Math.max(vy - GRAV * dt, -52);

  // move + collide
  pos.x += vx * dt; resolveH('x');
  pos.z += vz * dt; resolveH('z');
  const prevY = pos.y, wasGround = ground, preVy = vy;
  pos.y += vy * dt;
  ground = null;
  let best = -Infinity;
  for (const s of solids) {
    if (!s.active || !overlaps(s)) continue;
    if (vy <= 0 && prevY >= s.max.y - 0.25) { if (s.max.y > best) { best = s.max.y; ground = s; } }
    else if (vy > 0 && prevY + H <= s.min.y + 0.25) { pos.y = s.min.y - H; vy = 0; }
  }
  if (ground) {
    pos.y = ground.max.y; vy = 0; jumped = false;
    if (!wasGround && preVy < -9) { squash = 0.18; sfx.land(); burst(pos.clone(), 5, 3, [ground.color, '#ffffff'], 0.4); }
    if (ground.type === 'bounce') {
      vy = BOUNCE; jumped = false; ground = null; squash = 0.25; sfx.boing();
      burst(pos.clone(), 14, 5, ['#ff2e93', '#ffd60a', '#4cc9f0'], 0.6);
    } else if (ground.type === 'crumble' && ground.state === 0) { ground.state = 1; ground.t = 0; }
    else if (ground.cp !== undefined && ground.cp > cpIndex) {
      cpIndex = ground.cp;
      spawn.set(ground.c.x, ground.top, ground.c.z);
      ground.flagMat.color.set('#4cff6a'); ground.flagMat.emissive.set('#1fbf3a');
      sfx.cp(); toast(`Checkpoint ${cpIndex}/6`, `Next up: ${NAMES[Math.min(cpIndex, 6)]}`);
      burst(pos.clone().add(new V3(0, 2, 0)), 30, 7, PAL, 1.1);
    } else if (ground.finish && !finished) win();
  }

  // hazards
  for (const s of hazards) if (overlaps(s, 0.15)) { die(); break; }
  for (const b of bars) {
    const dx = pos.x - b.x, dz = pos.z - b.z, c = Math.cos(b.angle), sn = Math.sin(b.angle);
    const lx = c * dx - sn * dz, lz = sn * dx + c * dz;
    if (Math.abs(lx) < b.len / 2 + HW * 0.7 && Math.abs(lz) < b.th / 2 + HW * 0.7 && pos.y + H > b.y0 && pos.y < b.y1) { die(); break; }
  }
  if (pos.y < spawn.y - 32) die();

  // gems
  for (const g of gems) {
    if (g.got) continue;
    const dx = g.m.position.x - pos.x, dy = g.m.position.y - (pos.y + 1.1), dz = g.m.position.z - pos.z;
    if (dx * dx + dy * dy + dz * dz < 2.2) {
      g.got = true; g.m.visible = false; gemCount++; sfx.gem();
      burst(g.m.position, 12, 5, ['#ffe14d', '#ffffff'], 0.6);
    }
  }

  // character animation
  const sp = Math.hypot(vx, vz);
  if (sp > 0.6) {
    const target = Math.atan2(vx, vz);
    let d = target - facing; d = Math.atan2(Math.sin(d), Math.cos(d));
    facing += d * Math.min(1, dt * 16);
  }
  walkPh += sp * dt * 1.15;
  const sw = ground ? Math.min(1, sp / 6) : 0;
  legs[0].rotation.x = Math.sin(walkPh) * 0.95 * sw + (ground ? 0 : 0.5);
  legs[1].rotation.x = -Math.sin(walkPh) * 0.95 * sw + (ground ? 0 : -0.4);
  const armT = ground ? 0 : -2.6;
  arms[0].rotation.x += ((ground ? -Math.sin(walkPh) * 0.9 * sw : armT) - arms[0].rotation.x) * Math.min(1, dt * 14);
  arms[1].rotation.x += ((ground ? Math.sin(walkPh) * 0.9 * sw : armT) - arms[1].rotation.x) * Math.min(1, dt * 14);
  squash = Math.max(0, squash - dt);
  const sq = squash > 0 ? Math.sin((squash / 0.25) * Math.PI) * 0.22 : 0;
  const st = ground ? 0 : clamp(vy * 0.006, -0.1, 0.1);
  body.scale.set(1 + sq - st, 1 - sq + st * 1.5, 1 + sq - st);
  body.rotation.y = facing;
  player.position.copy(pos);
}

const confettiCols = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#7bd957', '#4cc9f0', '#9d4edd'];
function win() {
  finished = true; sfx.win();
  for (let i = 0; i < 6; i++) setTimeout(() => burst(pos.clone().add(new V3((Math.random() - 0.5) * 12, 6 + Math.random() * 4, (Math.random() - 0.5) * 12)), 60, 9, confettiCols, 1.8), i * 250);
  $('res-time').textContent = fmt(runTime);
  $('res-gems').textContent = `${gemCount}/${totalGems}`;
  $('res-deaths').textContent = deaths;
  setTimeout(() => $('win').classList.remove('hidden'), 1200);
}
function reset() {
  for (const s of crumbles) { s.state = 0; s.t = 0; s.active = true; s.mesh.visible = true; s.mesh.rotation.set(0, 0, 0); s.mat.emissive.set('#000000'); s.mat.emissiveIntensity = 1; }
  for (const g of gems) { g.got = false; g.m.visible = true; }
  for (const s of flags) { s.flagMat.color.set('#888888'); s.flagMat.emissive.set('#000000'); }
  spawn.set(0, 0, 2); cpIndex = 0; runTime = 0; deaths = 0; gemCount = 0; finished = false; started = false;
  respawn(); yaw = 0; pitch = 0.5;
  $('win').classList.add('hidden'); $('intro').classList.remove('hidden');
}
$('again').addEventListener('click', reset);
addEventListener('keydown', (e) => { if (e.code === 'Enter' && finished) reset(); });

// ---------- main loop ----------
const camTarget = new V3(0, 1.5, 2);
const clock = new THREE.Clock();
respawn();
camTarget.set(pos.x, pos.y + 1.5, pos.z);

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const n = Math.max(1, Math.ceil(dt / (1 / 90)));
  for (let i = 0; i < n; i++) step(dt / n);

  // camera keys
  yaw -= ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0) + (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0)) * 2.0 * dt;
  pitch = clamp(pitch + ((keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)) * 1.2 * dt, 0.05, 1.45);

  camTarget.x += (pos.x - camTarget.x) * (1 - Math.exp(-14 * dt));
  camTarget.z += (pos.z - camTarget.z) * (1 - Math.exp(-14 * dt));
  camTarget.y += (pos.y + 1.6 - camTarget.y) * (1 - Math.exp(-6 * dt));
  const cp = Math.cos(pitch);
  camera.position.set(camTarget.x + Math.sin(yaw) * cp * dist, camTarget.y + Math.sin(pitch) * dist, camTarget.z + Math.cos(yaw) * cp * dist);
  camera.lookAt(camTarget);

  sun.position.set(pos.x + 25, pos.y + 55, pos.z + 20);
  sun.target.position.copy(pos);

  // animated bits
  for (const b of bars) { b.angle += b.speed * dt; b.g.rotation.y = b.angle; }
  for (const g of gems) if (!g.got) { g.m.rotation.y += dt * 2.5; g.m.position.y = g.y + Math.sin(T * 2.5 + g.ph) * 0.2; }
  for (const s of flags) if (s.cp <= cpIndex && s.cp > 0) s.flagMesh.rotation.y = Math.sin(T * 4 + s.cp) * 0.25;
  for (const m of sceneryItems) {
    m.rotation.x += m.userData.spin.x * dt; m.rotation.y += m.userData.spin.y * dt; m.rotation.z += m.userData.spin.z * dt;
    m.position.y += Math.sin(T * 0.6 + m.userData.bob) * 0.01;
  }
  for (const h of hazards) { h.mat.emissiveIntensity = 0.7 + 0.3 * Math.sin(T * 3); }
  if (trophy) { trophy.userData.star.rotation.y += dt * 2; trophy.userData.ring.rotation.z += dt * 1.5; }
  updateParts(dt);
  hud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug / test hook
window.__obby = { pos, solids, get cpIndex() { return cpIndex; }, get deaths() { return deaths; }, get gemCount() { return gemCount; }, get finished() { return finished; }, teleport: (x, y, z) => { pos.set(x, y, z); vx = vy = vz = 0; } };
