import * as THREE from 'three';
(() => {
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const PR = 480;                       // arena radius (walled)
const K = PR / 170;                   // scale vs. the original small plaza

// ---------- cars ----------
const CARS = [
  { name: 'STREET', tag: 'Easy to slide, forgiving', color: 0xd62f3a, power: 24, grip: 7.0, top: 38, turn: 1.0, stats: [3, 4, 5], spoiler: false },
  { name: 'TUNER', tag: 'Fast, sharp, nervous', color: 0x2e7bff, power: 28, grip: 6.2, top: 43, turn: 1.12, stats: [4, 5, 3], spoiler: true },
  { name: 'MUSCLE', tag: 'Big power, big angles', color: 0x1b1b1f, stripe: 0xff8a1f, power: 33, grip: 5.0, top: 47, turn: 0.95, stats: [5, 3, 2], spoiler: false },
];
CARS.push(
  { name: 'HATCH', tag: 'Light and playful, slides on a whim', color: 0x39b36b, power: 22, grip: 6.4, top: 36, turn: 1.15, stats: [2, 3, 5], len: 3.9, wid: 1.85, cabH: 0.62, cabLen: 2.3 },
  { name: 'RALLY', tag: 'Planted, then snaps sideways', color: 0xf2f2f6, stripe: 0x1f4fd8, power: 29, grip: 6.8, top: 42, turn: 1.1, stats: [4, 4, 4], spoiler: true, wid: 2.0 },
  { name: 'SUPERCAR', tag: 'Low, wide and savagely fast', color: 0xf4c20d, power: 38, grip: 5.8, top: 54, turn: 1.0, stats: [5, 5, 2], len: 4.7, wid: 2.15, cabH: 0.38, cabLen: 1.7, spoiler: true },
  { name: 'DRIFT KING', tag: 'Built to hang the tail out', color: 0xe0489e, stripe: 0x6a2cff, power: 31, grip: 4.4, top: 44, turn: 1.2, stats: [4, 4, 5], spoiler: true },
  { name: 'PICKUP', tag: 'Heavy, torquey, big sideways fun', color: 0x2f6b3a, power: 30, grip: 5.2, top: 36, turn: 0.9, stats: [2, 5, 3], len: 5.0, wid: 2.1, cabH: 0.7, cabLen: 1.6, truck: true },
);
let carSel = 0;
const carsEl = $('cars');
CARS.forEach((c, i) => {
  const d = document.createElement('div'); d.className = 'car' + (i === 0 ? ' sel' : '');
  d.innerHTML = `<b>${c.name}</b><small>${c.tag}</small><div class="sw" style="background:#${c.color.toString(16).padStart(6, '0')}${c.stripe ? `;box-shadow:inset 0 0 0 3px #${c.stripe.toString(16)}` : ''}"></div>` +
    ['SPEED', 'POWER', 'CONTROL'].map((n, k) => `<div class="st"><span>${n}</span><i style="width:${c.stats[k] * 16}px"></i></div>`).join('');
  d.onclick = () => { carSel = i; [...carsEl.children].forEach((x, j) => x.classList.toggle('sel', j === i)); buildCar(); };
  carsEl.appendChild(d);
});

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const FOG = 0x1a1530;
scene.fog = new THREE.Fog(FOG, 150, 1100);
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 3200);
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0x8c7bd0, 0x2a2438, 0.9));
const sun = new THREE.DirectionalLight(0xffa56a, 0.9); sun.position.set(-120, 60, -80); scene.add(sun);

// sky dome (dusk gradient)
{
  const g = new THREE.SphereGeometry(2400, 24, 16), col = [];
  const top = new THREE.Color(0x0e0b24), mid = new THREE.Color(0x6a2f6e), hor = new THREE.Color(0xff8a4a);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = clamp(pos.getY(i) / 2400, -0.1, 1), c = new THREE.Color();
    if (h < 0.18) c.copy(hor).lerp(mid, clamp(h / 0.18, 0, 1)); else c.copy(mid).lerp(top, clamp((h - 0.18) / 0.5, 0, 1));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(dome);
  const stars = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 400; i++) { const a = Math.random() * 6.283, h = rnd(0.25, 1), r = Math.sqrt(1 - h * h) * 2350; sp.push(Math.cos(a) * r, h * 2350, Math.sin(a) * r); }
  stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
}

function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// ground: asphalt plaza
{
  const S = 4096, M = PR * 2 + 10;
  const tex = canvasTex(S, S, (g, w) => {
    g.fillStyle = '#34353e'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 200000; i++) { const v = 30 + Math.random() * 36 | 0; g.fillStyle = `rgba(${v},${v},${v + 6},0.35)`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
    const X = x => (x / M + 0.5) * w, Z = z => (z / M + 0.5) * w, L = m => m / M * w;
    // old tyre smears
    for (let i = 0; i < 320; i++) {
      const a = rnd(0, 6.28), r = rnd(10, 150) * K, len = rnd(0.3, 1.3), cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      g.strokeStyle = `rgba(8,8,10,${rnd(0.12, 0.3)})`; g.lineWidth = L(rnd(0.5, 1.1));
      g.beginPath(); g.arc(X(cx), Z(cz), L(rnd(10, 40) * K * 0.7), a, a + len); g.stroke();
    }
    g.strokeStyle = '#e9e9ee'; g.fillStyle = '#e9e9ee';
    for (const r0 of [28, 62, 100, 138]) { const r = r0 * K; g.lineWidth = L(0.55); g.setLineDash([L(5), L(4)]); g.beginPath(); g.arc(X(0), Z(0), L(r), 0, 7); g.stroke(); }
    g.setLineDash([]); g.lineWidth = L(0.7); g.beginPath(); g.arc(X(0), Z(0), L(PR - 2.5), 0, 7); g.stroke();
    g.strokeStyle = '#f2c230'; g.lineWidth = L(0.5); g.setLineDash([L(6), L(5)]);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.moveTo(X(Math.cos(a) * 8), Z(Math.sin(a) * 8)); g.lineTo(X(Math.cos(a) * 150 * K), Z(Math.sin(a) * 150 * K)); g.stroke(); }
    g.setLineDash([]); g.lineWidth = L(1); g.strokeStyle = '#f2c230'; g.beginPath(); g.arc(X(0), Z(0), L(6), 0, 7); g.stroke();
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(M / 2 * 0.99, 160), new THREE.MeshLambertMaterial({ map: tex, emissive: 0x9a9aa8, emissiveMap: tex }));
  // circle UVs span the bounding square, matching the canvas mapping
  m.rotation.x = -Math.PI / 2; scene.add(m);
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshLambertMaterial({ color: 0x1b1822 }));
  dirt.rotation.x = -Math.PI / 2; dirt.position.y = -0.06; scene.add(dirt);
}

// outer wall (concrete barrier ring) + skyline
{
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(PR + 0.6, PR + 0.6, 2.2, 192, 1, true),
    new THREE.MeshLambertMaterial({ color: 0x8d8f99, side: THREE.BackSide }));
  wall.position.y = 1.1; scene.add(wall);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(PR + 0.55, PR + 0.55, 0.5, 192, 1, true),
    new THREE.MeshBasicMaterial({ map: canvasTex(512, 8, (g, w, h) => { for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? '#e8e8e8' : '#d62f3a'; g.fillRect(i * w / 32, 0, w / 32, h); } }), side: THREE.BackSide }));
  stripe.material.map.wrapS = THREE.RepeatWrapping; stripe.material.map.repeat.set(8, 1);
  stripe.position.y = 1.5; scene.add(stripe);
  // buildings
  const winTex = (cols, rows) => canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#12101c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (Math.random() < 0.55) { g.fillStyle = Math.random() < 0.8 ? '#ffd98a' : '#8fd2ff'; g.globalAlpha = rnd(0.5, 1); g.fillRect(x * 8 + 1, y * 8 + 1, 5, 5); g.globalAlpha = 1; }
  });
  for (let i = 0; i < 300; i++) {
    const a = Math.random() * 6.283, r = rnd(PR + 40, PR + 520), w = rnd(14, 34), d = rnd(14, 34), h = rnd(18, 80) * (1 + (r - PR) / 300);
    const t = winTex(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, w / 14), Math.max(1, h / 22));
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ map: t, color: 0xb0a8c8 }));
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); m.rotation.y = a; scene.add(m);
  }
  // street lamps along the wall
  const poleG = new THREE.CylinderGeometry(0.12, 0.16, 9, 6), headM = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
  const glowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,225,160,0.9)'); gr.addColorStop(1, 'rgba(255,225,160,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * 6.283, x = Math.cos(a) * (PR - 1.2), z = Math.sin(a) * (PR - 1.2);
    const p = new THREE.Mesh(poleG, new THREE.MeshLambertMaterial({ color: 0x40414a })); p.position.set(x, 4.5, z); scene.add(p);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), headM); hd.position.set(x, 9.1, z); scene.add(hd);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gl.scale.set(14, 14, 1); gl.position.copy(hd.position); scene.add(gl);
  }
}

// ---------- world props ----------
const pillars = [];     // immovable
{
  const mat = new THREE.MeshLambertMaterial({ color: 0x9a9ca6 }), mat2 = new THREE.MeshLambertMaterial({ color: 0xd9552b });
  const base = [[60, 20], [66, 30], [54, 34], [-70, -30], [-62, -42], [-78, -42], [20, -90], [32, -96], [8, -98], [-40, 90], [-28, 98], [-52, 98]];
  const spots = base.map(([x, z]) => [x * K, z * K]);
  for (let i = 0; i < 40; i++) { const a = rnd(0, 6.283), r = rnd(60, PR - 40); spots.push([Math.cos(a) * r, Math.sin(a) * r]); }
  spots.forEach(([x, z], i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 4, 12), i % 3 === 0 ? mat2 : mat);
    m.position.set(x, 2, z); scene.add(m); pillars.push({ x, z, r: 1.7 });
  });
}
const cones = [];
{
  const g = new THREE.ConeGeometry(0.45, 1.1, 10), m = new THREE.MeshLambertMaterial({ color: 0xff7a1a });
  const base = new THREE.BoxGeometry(1, 0.1, 1), bm = new THREE.MeshLambertMaterial({ color: 0x333333 });
  const add = (x, z) => {
    const grp = new THREE.Group(); const c = new THREE.Mesh(g, m); c.position.y = 0.6; grp.add(c); const b = new THREE.Mesh(base, bm); b.position.y = 0.05; grp.add(b);
    grp.position.set(x, 0, z); scene.add(grp); cones.push({ g: grp, x, z, vx: 0, vz: 0, y: 0, vy: 0, sp: 0, hx: x, hz: z });
  };
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; add(Math.cos(a) * 28, Math.sin(a) * 28); }
  for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283; add(Math.cos(a) * 28 * K, Math.sin(a) * 28 * K); }
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; add(Math.cos(a) * 62, Math.sin(a) * 62); }
  for (let i = 0; i < 50; i++) { const a = i / 50 * 6.283; add(Math.cos(a) * 62 * K, Math.sin(a) * 62 * K); }
  for (let k = 0; k < 6; k++) { const a0 = rnd(0, 6.283), r0 = rnd(150, PR - 60); for (let i = 0; i < 16; i++) add(Math.cos(a0) * r0 + Math.cos(a0 + 1.57) * (i - 8) * 5, Math.sin(a0) * r0 + Math.sin(a0 + 1.57) * (i - 8) * 5); }
  for (let i = 0; i < 12; i++) add(-30 + i * 5, 118);
}
// drift zones
const zones = [{ x: 0, z: 0, r: 18 }, { x: 95, z: 40, r: 16 }, { x: -85, z: 55, r: 16 }, { x: 10, z: -110, r: 16 }, { x: -60, z: -80, r: 14 },
  { x: 260, z: 150, r: 26 }, { x: -300, z: 120, r: 26 }, { x: 80, z: -330, r: 26 }, { x: -240, z: -260, r: 24 }, { x: 330, z: -220, r: 26 }, { x: -60, z: 350, r: 24 }, { x: 150, z: 330, r: 22 }, { x: 0, z: -230, r: 22 }];
const zoneMats = [];
zones.forEach(z => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.7, z.r, 64), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(z.x, 0.04, z.z); scene.add(ring); zoneMats.push(ring.material);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r - 0.7, 48), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.08, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(z.x, 0.03, z.z); scene.add(disc);
});

// ---------- car mesh ----------
const carGroup = new THREE.Group(); scene.add(carGroup);
let carBody, frontWheels = [], allWheels = [], tailMats = [];
const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; carGroup.add(blob);
function buildCar() {
  for (const c of [...carGroup.children]) if (c !== blob) carGroup.remove(c);
  const C = CARS[carSel];
  const paint = new THREE.MeshStandardMaterial({ color: C.color, roughness: 0.35, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.1, metalness: 0.8 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x15151a });
  carBody = new THREE.Group(); carGroup.add(carBody);
  const add = (geo, mat, x, y, z, parent = carBody) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const L = C.len || 4.5, W = C.wid || 2.0, cabH = C.cabH || 0.5, cabLen = C.cabLen || 2.1, hl2 = L / 2, k = L / 4.5;
  const cabY = 0.87 + cabH / 2, cabZ = C.truck ? 0.5 : -0.25 * k;
  add(new THREE.BoxGeometry(W, 0.6, L), paint, 0, 0.62, 0);
  add(new THREE.BoxGeometry(W - 0.2, cabH, cabLen), glass, 0, cabY, cabZ);
  add(new THREE.BoxGeometry(W - 0.3, 0.08, cabLen - 0.2), paint, 0, cabY + cabH / 2 + 0.04, cabZ);
  add(new THREE.BoxGeometry(W - 0.05, 0.25, 1.1 * k), paint, 0, 0.98, hl2 - 0.8 * k).rotation.x = 0.1;
  if (C.truck) { add(new THREE.BoxGeometry(W - 0.1, 0.5, 2.0), dark, 0, 1.0, -1.3); add(new THREE.BoxGeometry(W - 0.4, 0.2, 1.8), paint, 0, 1.15, -1.3); }
  add(new THREE.BoxGeometry(W + 0.05, 0.3, 0.25), dark, 0, 0.42, hl2 - 0.05);
  add(new THREE.BoxGeometry(W + 0.05, 0.3, 0.25), dark, 0, 0.42, -hl2 + 0.05);
  if (C.stripe) for (const x of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.22, 0.02, L + 0.02), new THREE.MeshBasicMaterial({ color: C.stripe }), x, 0.935, 0);
  if (C.spoiler) { add(new THREE.BoxGeometry(W, 0.08, 0.5), dark, 0, 1.45, -hl2 + 0.2); for (const x of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.08, 0.4, 0.3), dark, x, 1.25, -hl2 + 0.2); }
  const hl = new THREE.MeshBasicMaterial({ color: 0xfff2cc }); tailMats = [new THREE.MeshBasicMaterial({ color: 0x802020 })];
  for (const x of [-0.7, 0.7]) { add(new THREE.BoxGeometry(0.5, 0.18, 0.08), hl, x * W / 2, 0.72, hl2 + 0.02); add(new THREE.BoxGeometry(0.5, 0.18, 0.08), tailMats[0], x * W / 2, 0.72, -hl2 - 0.02); }
  frontWheels = []; allWheels = [];
  const wg = new THREE.CylinderGeometry(0.4, 0.4, 0.32, 16).rotateZ(Math.PI / 2), wm = new THREE.MeshLambertMaterial({ color: 0x111114 }), rim = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: 0.9, roughness: 0.3 });
  for (const sx of [-1, 1]) for (const sz of [hl2 - 0.8, -hl2 + 0.85]) {
    const piv = new THREE.Group(); piv.position.set(sx * (W / 2 + 0.05), 0.4, sz); carBody.add(piv);
    const w = new THREE.Mesh(wg, wm); piv.add(w);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 8).rotateZ(Math.PI / 2), rim); w.add(r);
    allWheels.push(w); if (sz > 0) frontWheels.push(piv);
  }
}
buildCar();

// ---------- state ----------
const car = { x: 0, z: 40, yaw: Math.PI, vx: 0, vz: 0, steer: 0, thr: 0, brk: 0, rpm: 0, wheelRot: 0, nitro: 0.5, bodyRoll: 0, bodyPitch: 0 };
const G = { mode: 'menu', pend: 0, pendT: 0, driftT: 0, graceT: 0, mult: 1, bank: 0, best: +(localStorage.getItem('driftworld.best') || 0), msgT: 0, inZone: false, cam: 0, camYaw: Math.PI, camMode: 0, shake: 0, muted: false };
$('best').textContent = G.best;
function resetCar() { car.x = 0; car.z = 60; car.yaw = Math.PI; car.vx = car.vz = 0; car.steer = 0; G.pend = 0; G.driftT = 0; G.graceT = 0; G.camYaw = car.yaw; }
resetCar();

// ---------- input ----------
const keys = new Set(), touch = { L: 0, R: 0, G: 0, B: 0, H: 0, N: 0 };
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code); audioInit();
  if (e.code === 'KeyR' && G.mode === 'play') { G.pend = 0; resetCar(); say('RESET', 0.8); }
  if (e.code === 'KeyC') G.camMode = (G.camMode + 1) % 3;
  if (e.code === 'KeyM') { G.muted = !G.muted; if (au) au.master.gain.value = G.muted ? 0 : 1; }
  if (e.code === 'Enter' && G.mode === 'menu') $('start').click();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
for (const [id, k] of [['tL', 'L'], ['tR', 'R'], ['tG', 'G'], ['tB', 'B'], ['tH', 'H'], ['tN', 'N']]) {
  const el = $(id); const on = v => e => { e.preventDefault(); touch[k] = v; el.classList.toggle('on', !!v); audioInit(); };
  el.addEventListener('pointerdown', on(1)); el.addEventListener('pointerup', on(0)); el.addEventListener('pointercancel', on(0)); el.addEventListener('pointerleave', on(0));
}
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
const padPrev = {};
function readInput() {
  const k = c => keys.has(c);
  let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + touch.R - touch.L;
  let thr = (k('KeyW') || k('ArrowUp') ? 1 : 0) + touch.G, brk = (k('KeyS') || k('ArrowDown') ? 1 : 0) + touch.B;
  let hb = k('Space') || !!touch.H, nit = k('ShiftLeft') || k('ShiftRight') || !!touch.N;
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null;
  if (gp) {
    const ax = Math.abs(gp.axes[0]) > 0.12 ? gp.axes[0] : 0; if (ax) steer = ax;
    thr = Math.max(thr, gp.buttons[7] ? gp.buttons[7].value : 0); brk = Math.max(brk, gp.buttons[6] ? gp.buttons[6].value : 0);
    if (gp.buttons[0] && gp.buttons[0].pressed) hb = true; if (gp.buttons[5] && gp.buttons[5].pressed) hb = true;
    if (gp.buttons[1] && gp.buttons[1].pressed) nit = true;
    const st = gp.buttons[9] && gp.buttons[9].pressed; if (st && !padPrev.s && G.mode === 'menu') $('start').click(); padPrev.s = st;
    const rs = gp.buttons[3] && gp.buttons[3].pressed; if (rs && !padPrev.r && G.mode === 'play') { G.pend = 0; resetCar(); } padPrev.r = rs;
  }
  return { steer: clamp(steer, -1, 1), thr: clamp(thr, 0, 1), brk: clamp(brk, 0, 1), hb, nit };
}

// ---------- audio ----------
let au = null;
function audioInit() {
  if (au) { if (au.ctx.state === 'suspended') au.ctx.resume(); return; }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), master = ctx.createGain(); master.gain.value = G.muted ? 0 : 1; master.connect(ctx.destination);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; const eg = ctx.createGain(); eg.gain.value = 0.0;
    o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master); o1.start(); o2.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 2.5;
    const sg = ctx.createGain(); sg.gain.value = 0; ns.connect(bp); bp.connect(sg); sg.connect(master); ns.start();
    au = { ctx, master, o1, o2, lp, eg, sg, bp };
  } catch (e) { au = null; }
}
function audioUpdate(rpm, thr, slip) {
  if (!au) return; const t = au.ctx.currentTime, f = 48 + rpm * 190;
  au.o1.frequency.setTargetAtTime(f, t, 0.05); au.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  au.lp.frequency.setTargetAtTime(300 + rpm * 1500 + thr * 400, t, 0.05); au.eg.gain.setTargetAtTime(G.mode === 'play' ? 0.05 + thr * 0.05 : 0.02, t, 0.08);
  au.sg.gain.setTargetAtTime(clamp(slip, 0, 1) * 0.16, t, 0.05); au.bp.frequency.setTargetAtTime(1000 + slip * 900, t, 0.1);
}
function thud(v) { if (!au || G.muted) return; const t = au.ctx.currentTime, o = au.ctx.createOscillator(), g = au.ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25); g.gain.setValueAtTime(clamp(v / 30, 0.1, 0.7), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(au.master); o.start(t); o.stop(t + 0.3); }
function chime() { if (!au || G.muted) return; [660, 880, 1100].forEach((f, i) => { const t = au.ctx.currentTime + i * 0.07, o = au.ctx.createOscillator(), g = au.ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(au.master); o.start(t); o.stop(t + 0.3); }); }

// ---------- skid marks & smoke ----------
const SK = 1800; let skI = 0, skT = 0;
const skid = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 1.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SK);
skid.frustumCulled = false; scene.add(skid);
const dummy = new THREE.Object3D(); dummy.scale.set(0, 0, 0); dummy.updateMatrix();
for (let i = 0; i < SK; i++) skid.setMatrixAt(i, dummy.matrix);
const smokeTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(235,235,245,0.85)'); gr.addColorStop(1, 'rgba(235,235,245,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const smoke = []; for (let i = 0; i < 90; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false, fog: true })); s.visible = false; scene.add(s); smoke.push({ s, life: 0, vx: 0, vz: 0, vy: 0, max: 1 }); }
let smI = 0;
function puff(x, z, vx, vz) { const p = smoke[smI++ % smoke.length]; p.s.visible = true; p.s.position.set(x, 0.4, z); p.life = p.max = rnd(0.9, 1.6); p.vx = vx * 0.3 + rnd(-1, 1); p.vz = vz * 0.3 + rnd(-1, 1); p.vy = rnd(0.8, 1.8); p.s.scale.setScalar(rnd(1.8, 2.6)); }

// ---------- minimap ----------
const mm = $('mm'), mg = mm.getContext('2d');
function drawMap() {
  const W = mm.width, c = W / 2, sc = (W / 2 - 4) / PR;
  mg.clearRect(0, 0, W, W);
  mg.fillStyle = 'rgba(10,13,24,0.7)'; mg.beginPath(); mg.arc(c, c, c - 2, 0, 7); mg.fill();
  mg.strokeStyle = '#ffffff66'; mg.lineWidth = 2; mg.stroke();
  mg.fillStyle = '#ffd84a'; for (const z of zones) { mg.globalAlpha = 0.85; mg.beginPath(); mg.arc(c + z.x * sc, c + z.z * sc, Math.max(3, z.r * sc), 0, 7); mg.fill(); }
  mg.globalAlpha = 1;
  mg.save(); mg.translate(c + car.x * sc, c + car.z * sc); mg.rotate(-car.yaw + Math.PI);
  mg.fillStyle = '#ff3b30'; mg.beginPath(); mg.moveTo(0, -8); mg.lineTo(5.5, 6); mg.lineTo(-5.5, 6); mg.closePath(); mg.fill(); mg.restore();
}
// ---------- HUD helpers ----------
function say(t, dur = 1.4) { const m = $('msg'); m.innerHTML = t; m.classList.add('on'); G.msgT = dur; }
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

// ---------- sim ----------
const WB = 2.7;
let skidAcc = 0, smokeAcc = 0, slipAmt = 0;
function step(dt, inp) {
  const C = CARS[carSel];
  car.steer += clamp(inp.steer - car.steer, -dt * (inp.steer === 0 ? 8 : 5.5), dt * (inp.steer === 0 ? 8 : 5.5));
  car.thr += clamp(inp.thr - car.thr, -dt * 6, dt * 6); car.brk = inp.brk;
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), rx = Math.cos(car.yaw), rz = -Math.sin(car.yaw);
  let vf = car.vx * fx + car.vz * fz, vl = car.vx * rx + car.vz * rz;
  const sp = Math.hypot(car.vx, car.vz);
  // engine / brake
  let a = 0;
  const nitroOn = inp.nit && car.nitro > 0.02 && inp.thr > 0.2;
  if (car.thr > 0) a = C.power * car.thr * (1 - Math.pow(clamp(vf / (C.top * (nitroOn ? 1.25 : 1)), 0, 1), 1.6));
  if (nitroOn) { a *= 1.7; car.nitro = Math.max(0, car.nitro - dt * 0.22); }
  if (car.brk > 0) { if (vf > 1.2) a -= 38 * car.brk; else a -= 14 * car.brk; }
  if (vf < -14) a = Math.max(a, 0);
  car.vx += fx * a * dt; car.vz += fz * a * dt;
  // rolling drag
  const drag = Math.exp(-(0.06 + (car.thr === 0 && car.brk === 0 ? 0.18 : 0)) * dt); car.vx *= drag; car.vz *= drag;
  // lateral grip
  let grip = C.grip;
  if (inp.hb) grip *= 0.12;
  else if (car.thr > 0.5 && sp > 12) grip *= lerp(1, 0.28, clamp(Math.abs(car.steer) * 1.4, 0, 1));
  const dvl = vl * (1 - Math.exp(-grip * dt));
  car.vx -= rx * dvl; car.vz -= rz * dvl;
  // friction pushes the car toward its heading (keeps speed in a slide)
  const keep = (car.thr > 0.3 ? 0.5 : 0.22) * Math.abs(dvl) * (vf >= -0.5 ? 1 : -1);
  car.vx += fx * keep; car.vz += fz * keep;
  if (inp.hb) { const s2 = Math.exp(-0.55 * dt); car.vx *= s2; car.vz *= s2; }
  // steering
  const spd = Math.hypot(car.vx, car.vz), dirSign = vf >= -0.5 ? 1 : -1;
  const lock = (0.7 - 0.3 * clamp(spd / 45, 0, 1)) * C.turn;
  let yawRate = car.steer * lock * clamp(spd / WB, 0, 1) * (spd / (spd + 7)) * 1.5 * dirSign;
  if (inp.hb) yawRate *= 1.6;
  else if (car.thr > 0.5 && spd > 14) yawRate *= 1.3;
  // self-aligning when sliding hard with no steering input
  const sliding = Math.abs(vl) > 3;
  if (sliding && Math.abs(car.steer) < 0.1 && car.thr > 0.2) yawRate += -Math.sign(vl) * Math.min(0.9, Math.abs(vl) * 0.04) * -1;
  car.yaw += yawRate * dt;
  car.x += car.vx * dt; car.z += car.vz * dt;
  // wall
  const r = Math.hypot(car.x, car.z);
  if (r > PR - 1.9) {
    const nx = car.x / r, nz = car.z / r, vn = car.vx * nx + car.vz * nz;
    car.x = nx * (PR - 1.9); car.z = nz * (PR - 1.9);
    if (vn > 0) { car.vx -= nx * vn * 1.4; car.vz -= nz * vn * 1.4; car.vx *= 0.85; car.vz *= 0.85; hit(vn); }
  }
  for (const p of pillars) {
    const dx = car.x - p.x, dz = car.z - p.z, d = Math.hypot(dx, dz), rr = p.r + 1.3;
    if (d < rr) { const nx = dx / d, nz = dz / d, vn = car.vx * nx + car.vz * nz; car.x = p.x + nx * rr; car.z = p.z + nz * rr; if (vn < 0) { car.vx -= nx * vn * 1.5; car.vz -= nz * vn * 1.5; car.vx *= 0.8; car.vz *= 0.8; hit(-vn); } }
  }
  for (const c of cones) {
    const dx = c.x - car.x, dz = c.z - car.z, d = Math.hypot(dx, dz);
    if (d < 1.9 && c.y < 0.6) { const rel = Math.hypot(car.vx, car.vz); c.vx = car.vx * 1.1 + rnd(-3, 3); c.vz = car.vz * 1.1 + rnd(-3, 3); c.vy = 5 + rel * 0.2; c.sp = rnd(-9, 9); car.vx *= 0.985; car.vz *= 0.985; if (rel > 6) { thud(rel * 0.5); G.score2 = (G.score2 || 0); } }
  }
  // ----- drift scoring -----
  const vang = spd > 1 ? Math.acos(clamp((car.vx * fx + car.vz * fz) / spd, -1, 1)) : 0;
  const drifting = spd > 9 && vang > 0.2 && vang < 1.9 && (car.vx * fx + car.vz * fz) > -2;
  slipAmt = drifting || (inp.hb && spd > 8) ? clamp(spd / 30, 0.2, 1) : clamp((Math.abs(vl) - 2) / 8, 0, 0.6);
  G.inZone = zones.some(z => Math.hypot(car.x - z.x, car.z - z.z) < z.r);
  if (drifting) {
    G.driftT += dt; G.graceT = 0;
    G.mult = Math.min(10, 1 + Math.floor(G.driftT / 1.6)) * (G.inZone ? 2 : 1);
    G.pend += spd * vang * 6 * G.mult * dt;
    car.nitro = Math.min(1, car.nitro + dt * 0.07);
  } else if (G.pend > 0) {
    G.graceT += dt;
    if (G.graceT > 0.85) bankDrift();
  } else { G.driftT = 0; G.mult = 1; }
  G.vang = vang; G.drifting = drifting;
  car.rpm = clamp(Math.abs(Math.hypot(car.vx, car.vz)) / C.top * 1.1 + car.thr * 0.25, 0, 1);
  // visuals feed
  G.vl = vl; G.vf = vf; G.fx = fx; G.fz = fz; G.rx = rx; G.rz = rz; G.spd = spd;
  // marks / smoke at rear wheels
  if (slipAmt > 0.3 && spd > 6) {
    skidAcc += dt;
    if (skidAcc > 0.022) {
      skidAcc = 0;
      for (const sx of [-1, 1]) {
        const wx = car.x + rx * sx * 1.0 - fx * 1.4, wz = car.z + rz * sx * 1.0 - fz * 1.4, ang = Math.atan2(car.vx, car.vz);
        dummy.position.set(wx, 0.035, wz); dummy.rotation.set(0, ang, 0); dummy.scale.set(1, 1, clamp(spd * 0.04, 0.6, 2)); dummy.updateMatrix(); skid.setMatrixAt(skI++ % SK, dummy.matrix);
      }
      skid.instanceMatrix.needsUpdate = true;
    }
    smokeAcc += dt;
    if (smokeAcc > 0.045 && slipAmt > 0.45) { smokeAcc = 0; for (const sx of [-1, 1]) puff(car.x + rx * sx - fx * 1.4, car.z + rz * sx - fz * 1.4, car.vx, car.vz); }
  }
}
function bankDrift() {
  if (G.pend > 40) { G.bank += G.pend; say(`+${fmt(G.pend)}<small style="display:block;font-size:20px">${G.mult > 1 ? '×' + G.mult + ' combo' : 'nice drift'}</small>`, 1.6); chime(); if (G.bank > G.best) { G.best = G.bank; localStorage.setItem('driftworld.best', Math.round(G.best)); } }
  G.pend = 0; G.driftT = 0; G.mult = 1; G.graceT = 0;
}
function hit(v) {
  thud(v); G.shake = clamp(v / 25, 0.15, 1);
  if (G.pend > 0 && v > 4) { say('CRASHED<small style="display:block;font-size:20px;color:#ff8a8a">drift lost</small>', 1.4); G.pend = 0; G.driftT = 0; G.graceT = 0; G.mult = 1; }
}

// ---------- start / loop ----------
$('start').addEventListener('click', () => {
  G.mode = 'play'; $('menu').style.display = 'none'; document.querySelectorAll('.hud').forEach(h => h.style.display = 'block'); audioInit(); resetCar(); G.bank = 0; say('GO DRIFT!', 1.2);
});
const camPos = new THREE.Vector3(0, 8, 90), camLook = new THREE.Vector3();
let last = performance.now(), tAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; tAcc += dt;
  const inp = G.mode === 'play' ? readInput() : { steer: 0, thr: 0, brk: 0, hb: false, nit: false };
  const n = 2; for (let i = 0; i < n; i++) step(dt / n, inp);
  // cones
  for (const c of cones) {
    if (c.vy !== 0 || c.y > 0 || c.vx || c.vz) {
      c.vy -= 30 * dt; c.y += c.vy * dt; c.x += c.vx * dt; c.z += c.vz * dt;
      if (c.y <= 0) { c.y = 0; if (c.vy < -2) c.vy = -c.vy * 0.35; else c.vy = 0; const f = Math.exp(-3 * dt); c.vx *= f; c.vz *= f; c.sp *= f; }
      if (Math.abs(c.vx) < 0.05 && Math.abs(c.vz) < 0.05 && c.y === 0) { c.vx = c.vz = 0; }
      c.g.position.set(c.x, c.y, c.z); c.g.rotation.z += c.sp * dt; c.g.rotation.x += c.sp * 0.6 * dt;
    }
  }
  // car mesh
  carGroup.position.set(car.x, 0, car.z); carGroup.rotation.y = car.yaw;
  const latG = clamp((G.vl || 0) * 0.012, -0.12, 0.12);
  car.bodyRoll += (latG - car.bodyRoll) * Math.min(1, dt * 8); car.bodyPitch += (clamp(-(car.thr - car.brk) * 0.025, -0.04, 0.04) - car.bodyPitch) * Math.min(1, dt * 6);
  carBody.rotation.z = car.bodyRoll; carBody.rotation.x = car.bodyPitch;
  car.wheelRot += (G.vf || 0) * dt / 0.4; for (const w of allWheels) w.rotation.x = car.wheelRot;
  for (const p of frontWheels) p.rotation.y = car.steer * 0.5;
  tailMats[0].color.setHex(car.brk > 0.1 ? 0xff2020 : 0x802020);
  // smoke
  for (const p of smoke) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; } const k = p.life / p.max; p.s.position.x += p.vx * dt; p.s.position.z += p.vz * dt; p.s.position.y += p.vy * dt * 0.4; p.s.material.opacity = k * 0.5; p.s.scale.multiplyScalar(1 + dt * 0.9); }
  // zones pulse
  const pulse = 0.55 + 0.35 * Math.sin(tAcc * 3); zoneMats.forEach(m => m.opacity = pulse);
  // camera
  const spd = G.spd || 0;
  const velAng = spd > 4 ? Math.atan2(car.vx, car.vz) : car.yaw;
  let dAng = velAng - car.yaw; dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
  const targetYaw = car.yaw + clamp(dAng, -0.9, 0.9) * 0.55;
  let dy = targetYaw - G.camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); G.camYaw += dy * Math.min(1, dt * 3.2);
  const dist = G.camMode === 1 ? 6.5 : G.camMode === 2 ? 15 : 10.5, hgt = G.camMode === 1 ? 2.6 : G.camMode === 2 ? 7 : 4.3;
  const tp = new THREE.Vector3(car.x - Math.sin(G.camYaw) * dist, hgt, car.z - Math.cos(G.camYaw) * dist);
  if (G.mode === 'menu') { const a = tAcc * 0.25; tp.set(Math.sin(a) * 16, 4.5, 60 + Math.cos(a) * 16); camLook.set(0, 1, 60); } else camLook.set(car.x + (G.fx || 0) * 4, 1.2, car.z + (G.fz || 0) * 4);
  camPos.lerp(tp, G.mode === 'menu' ? 0.1 : Math.min(1, dt * 9));
  camera.position.copy(camPos); G.shake = Math.max(0, G.shake - dt * 2.5);
  if (G.shake > 0) camera.position.add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 0.4));
  camera.lookAt(camLook);
  camera.fov = lerp(camera.fov, 62 + clamp(spd / 60, 0, 1) * 16 + (inp.nit && car.nitro > 0.02 ? 8 : 0), Math.min(1, dt * 4)); camera.updateProjectionMatrix();
  // HUD
  if (G.mode === 'play') {
    $('sv').textContent = Math.round(spd * 3.6);
    $('rpm').firstElementChild.style.width = (car.rpm * 100) + '%'; $('nit').firstElementChild.style.width = (car.nitro * 100) + '%';
    const pe = $('pend'); pe.textContent = fmt(G.pend); pe.classList.toggle('on', G.pend > 0);
    $('combo').textContent = G.pend > 0 ? `×${G.mult}  ·  ${(G.vang * 57.3) | 0}°` : '';
    $('bank').textContent = fmt(G.bank); $('best').textContent = fmt(G.best);
    $('zone').classList.toggle('on', G.inZone);
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').classList.remove('on'); }
  }
  if (G.mode === 'play') drawMap();
  audioUpdate(car.rpm, car.thr, slipAmt);
  renderer.render(scene, camera);
}
window.__drift = { car, G, CARS, zones, pillars, cones, get slip() { return slipAmt; }, resetCar };
requestAnimationFrame(frame);
})();
