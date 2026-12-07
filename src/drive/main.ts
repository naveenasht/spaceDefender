import * as THREE from 'three';

type Kind = 'car' | 'bike' | 'plane';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = 0x8ec9ff;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 200, 1600);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.6, 4000);

scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(300, 500, 200);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 1200 });
scene.add(sun, sun.target);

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

function mat(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), mat(0x4f8f3a));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const road = new THREE.Mesh(new THREE.RingGeometry(RING_R - ROAD_W / 2, RING_R + ROAD_W / 2, 128), mat(0x333338));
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

const runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY_W, RUNWAY_HALF_LEN * 2), mat(0x2b2b30));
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

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const rnd = rand(7);

// buildings (outside the ring)
for (let i = 0; i < 70; i++) {
  const a = rnd() * Math.PI * 2;
  const d = RING_R + 40 + rnd() * 500;
  const w = 12 + rnd() * 20, h = 10 + rnd() * 70, dep = 12 + rnd() * 20;
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dep), mat(new THREE.Color().setHSL(0.6, 0.08, 0.45 + rnd() * 0.3).getHex()));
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
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), mat(0x111111));
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function buildCar(body = 0xd62828) {
  const g = new THREE.Group();
  g.add(box(2, 0.6, 4.4, body, 0, 0.7, 0));
  g.add(box(1.7, 0.55, 2.1, 0x9ad0ff, 0, 1.25, 0.2));
  g.add(box(2.05, 0.15, 0.4, 0x222222, 0, 0.55, -2.1));
  for (const sx of [-1, 1]) for (const z of [-1.4, 1.4]) g.add(wheel(0.42, 0.3, sx * 1.05, 0.42, z));
  const hl = box(0.4, 0.2, 0.1, 0xffffaa, 0.6, 0.8, -2.22); const hr = hl.clone(); hr.position.x = -0.6;
  g.add(hl, hr);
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
  throttle: number; // plane
  onGround: boolean;
}

const vehicles: Record<Kind, Vehicle> = {
  car: mk('car', buildCar()),
  bike: mk('bike', buildBike()),
  plane: mk('plane', buildPlane()),
};
function mk(kind: Kind, model: THREE.Group): Vehicle {
  model.visible = false;
  scene.add(model);
  return { kind, model, pos: new THREE.Vector3(), heading: 0, speed: 0, steer: 0, lean: 0, quat: new THREE.Quaternion(), throttle: 0, onGround: true };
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
  touchEl.innerHTML = '<div class="grp l"></div><div class="grp r"></div><div class="mini"><button data-k="R">⟲ Reset</button><button data-k="C">📷</button></div>';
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
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (b.dataset.k === 'R') respawn(); else camMode = (camMode + 1) % 3; startAudio(); }),
  );
}

function updateHelp() {
  buildTouch(cur.kind);
  const common = '<b>1/2/3</b> switch vehicle · <b>R</b> reset · <b>C</b> camera · <b>M</b> mute<br>';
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

function stepGround(v: Vehicle, dt: number) {
  const isBike = v.kind === 'bike';
  const maxFwd = isBike ? 75 : 62;
  const accel = isBike ? 30 : 22;
  const throttle = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
  const steerIn = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']); // + = left
  const handbrake = down('Space');

  const rr = Math.hypot(v.pos.x, v.pos.z);
  const onRoad = Math.abs(rr - RING_R) < ROAD_W / 2 + 0.5 || (Math.abs(v.pos.x) < RUNWAY_W / 2 && Math.abs(v.pos.z) < RUNWAY_HALF_LEN);
  const cap = onRoad ? maxFwd : maxFwd * 0.45;

  if (throttle > 0) v.speed += (v.speed < 0 ? accel * 2.5 : accel * (1 - Math.max(0, v.speed) / (cap * 1.15))) * dt;
  else if (throttle < 0) v.speed -= (v.speed > 0 ? 45 : 12) * dt;
  // drag + rolling resistance
  v.speed -= Math.sign(v.speed) * (1.2 + Math.abs(v.speed) * (onRoad ? 0.012 : 0.08)) * dt;
  if (handbrake) v.speed -= Math.sign(v.speed) * 40 * dt;
  if (Math.abs(v.speed) < 0.2 && throttle === 0) v.speed = 0;
  v.speed = Math.max(-14, v.speed);
  if (v.speed > cap) v.speed -= (v.speed - cap) * 1.5 * dt;

  v.steer += (steerIn - v.steer) * Math.min(1, dt * (isBike ? 8 : 6));
  const grip = Math.min(1, Math.abs(v.speed) / 6) / (1 + Math.abs(v.speed) / (isBike ? 55 : 38));
  const turnRate = v.steer * (isBike ? 2.6 : 2.0) * grip * (handbrake ? 1.5 : 1) * Math.sign(v.speed || 1);
  v.heading += turnRate * dt;

  v.pos.x += -Math.sin(v.heading) * v.speed * dt;
  v.pos.z += -Math.cos(v.heading) * v.speed * dt;
  v.pos.y = 0;

  // collisions
  const rad = isBike ? 0.6 : 1.3;
  for (const o of obstacles) {
    const dx = v.pos.x - o.x, dz = v.pos.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d < o.r + rad) {
      const n = (o.r + rad - d) / (d || 1);
      v.pos.x += dx * n; v.pos.z += dz * n;
      if (Math.abs(v.speed) > 12) bump();
      v.speed *= -0.25;
    }
  }

  // visuals
  v.model.position.copy(v.pos);
  v.model.rotation.set(0, v.heading, 0);
  const lean = v.model.getObjectByName('lean');
  const targetLean = -v.steer * Math.min(1, Math.abs(v.speed) / 25) * 0.6;
  v.lean += (targetLean - v.lean) * Math.min(1, dt * 6);
  if (lean) lean.rotation.z = v.lean;
  else v.model.rotation.z = -v.steer * Math.min(1, Math.abs(v.speed) / 40) * 0.03;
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
        p.speed *= -0.3;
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
          p.speed *= 0.85;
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
  else if (v.kind === 'bike') { f = 60 + (s % 18) * 6 + s * 1.5; vol = 0.05 + Math.min(0.06, s * 0.002); }
  else { f = 45 + (s % 16) * 4 + s * 1.2; vol = 0.05 + Math.min(0.05, s * 0.002); }
  osc.frequency.setTargetAtTime(f, t, 0.05);
  filter.frequency.setTargetAtTime(400 + f * 4, t, 0.05);
  gain.gain.setTargetAtTime(muted ? 0 : vol, t, 0.05);
}

// ---------- HUD ----------
const speedEl = document.getElementById('speed')!;
const altEl = document.getElementById('alt')!;
const barEl = document.querySelector<HTMLDivElement>('#bar div')!;
function updateHud(v: Vehicle) {
  const kmh = Math.round(Math.abs(v.speed) * 3.6);
  speedEl.innerHTML = `${kmh}<small> km/h</small>`;
  if (v.kind === 'plane') {
    altEl.textContent = `ALT ${Math.max(0, Math.round(v.pos.y - 1))} m · THR ${Math.round(v.throttle * 100)}%` + (v.speed < 28 && !v.onGround ? ' · STALL!' : '');
    barEl.style.width = `${v.throttle * 100}%`;
  } else {
    altEl.textContent = '';
    barEl.style.width = `${Math.min(100, (Math.abs(v.speed) / (v.kind === 'bike' ? 75 : 62)) * 100)}%`;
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
  sun.position.set(cur.pos.x + 300, 500, cur.pos.z + 200);
  sun.target.position.copy(cur.pos);
  updateHud(cur);
  updateAudio(cur);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

select('car');
requestAnimationFrame(frame);

// test hook
(window as unknown as { __sim: unknown }).__sim = { get v() { return cur; }, keys, select, tp: (k: 'car' | 'ped') => { const v = cur; if (k === 'car') { const c = traffic[2]; v.pos.set(c.x, 0, c.z); v.heading = c.m.rotation.y; v.pos.addScaledVector(new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading)), 14); } else { const q = peds[0]; v.pos.set(q.m.position.x, 0, q.m.position.z + 12); v.heading = 0; } v.speed = 15; camInit = false; }, test: () => ({ cars: traffic.map((c) => +c.v.toFixed(1)).slice(0, 6), down: peds.filter((q) => q.state === 'down').length }) };
