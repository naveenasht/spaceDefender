import * as THREE from 'three';
(() => {
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const LANE = 3.2, FAR = 150;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12062e);
scene.fog = new THREE.Fog(0x1a0840, 40, FAR);
const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 400);
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
scene.add(new THREE.AmbientLight(0x8060c0, 0.9));
const dl = new THREE.DirectionalLight(0xff9adf, 0.7); dl.position.set(-4, 10, 6); scene.add(dl);

function ctex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---- sun + skyline backdrop ----
{
  const sunT = ctex(256, 256, (g, w) => {
    const gr = g.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, '#ffe45e'); gr.addColorStop(0.5, '#ff5ad9'); gr.addColorStop(1, '#7a3cff');
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) g.fillRect(0, 132 + i * 17, w, 3 + i * 1.6);
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: sunT, transparent: true, fog: false }));
  sun.position.set(0, 38, -170); scene.add(sun);
  const stars = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 300; i++) sp.push(rnd(-200, 200), rnd(20, 110), -180);
  stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
}

// ---- floor (scrolling grid) ----
const gridT = ctex(256, 256, (g, w) => {
  g.fillStyle = '#10062a'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#ff3ea5'; g.lineWidth = 6; g.strokeRect(0, 0, w, w);
  g.strokeStyle = '#7a3cff55'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, w); g.moveTo(0, w / 2); g.lineTo(w, w / 2); g.stroke();
});
gridT.wrapS = gridT.wrapT = THREE.RepeatWrapping; gridT.anisotropy = 8;
const FLOOR_W = 60;
gridT.repeat.set(FLOOR_W / 8, 400 / 8);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 400), new THREE.MeshBasicMaterial({ map: gridT }));
floor.rotation.x = -Math.PI / 2; floor.position.z = -150; scene.add(floor);
// track surface + lane lines
const trackT = ctex(128, 256, (g, w, h) => {
  g.fillStyle = '#1a0d3c'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#7ef9ff'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h);
  g.fillStyle = '#ffffff44'; for (const x of [w / 3, 2 * w / 3]) for (let y = 0; y < h; y += 64) g.fillRect(x - 1.5, y, 3, 32);
});
trackT.wrapS = trackT.wrapT = THREE.RepeatWrapping; trackT.repeat.set(1, 400 / 8);
const track = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.8, 400), new THREE.MeshBasicMaterial({ map: trackT }));
track.rotation.x = -Math.PI / 2; track.position.set(0, 0.02, -150); scene.add(track);

// ---- side buildings (recycled) ----
const bldgs = [];
const winT = ctex(64, 128, (g, w, h) => { g.fillStyle = '#140a30'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) if (Math.random() < 0.5) { g.fillStyle = ['#ff5ad9', '#7ef9ff', '#ffd84a'][Math.random() * 3 | 0]; g.globalAlpha = rnd(0.5, 1); g.fillRect(x * 8 + 1, y * 8 + 1, 5, 5); g.globalAlpha = 1; } });
winT.wrapS = winT.wrapT = THREE.RepeatWrapping;
function mkBldg(z, side) {
  const w = rnd(6, 14), h = rnd(10, 46), d = rnd(8, 16);
  const t = winT.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, w / 6 | 0), Math.max(1, h / 12 | 0));
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ map: t }));
  m.position.set(side * (LANE * 1.5 + 5 + w / 2 + rnd(0, 12)), h / 2, z); scene.add(m); bldgs.push({ m, d });
}
for (let z = 20; z > -FAR - 20; z -= 14) { mkBldg(z, -1); mkBldg(z, 1); }

// ---- player ----
const player = new THREE.Group(); scene.add(player);
const bodyM = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x0090a0, roughness: 0.4, metalness: 0.3 });
const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), bodyM); body.position.y = 1.2; player.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffe0d0, emissive: 0x201010 })); head.position.y = 2.05; player.add(head);
const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.16), new THREE.MeshBasicMaterial({ color: 0xff3ea5 })); visor.position.set(0, 2.08, -0.28); player.add(visor);
const legL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), bodyM), legR = legL.clone(); legL.geometry.translate(0, -0.4, 0); legR.geometry = legL.geometry;
legL.position.set(-0.22, 0.8, 0); legR.position.set(0.22, 0.8, 0); player.add(legL, legR);
const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 0.22), bodyM); armL.geometry.translate(0, -0.35, 0); const armR = armL.clone();
armL.position.set(-0.6, 1.7, 0); armR.position.set(0.6, 1.7, 0); player.add(armL, armR);
const glow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.35, depthWrite: false }));
glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04; scene.add(glow);

// ---- obstacles / coins ----
const objs = [];       // {type,m,lane,z,w,h,len}
const coins = [];
const matBar = new THREE.MeshStandardMaterial({ color: 0xff3ea5, emissive: 0xaa1070, roughness: 0.5 });
const matWall = new THREE.MeshStandardMaterial({ color: 0x7a3cff, emissive: 0x3a1a99, roughness: 0.5 });
const matHigh = new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0x997700, roughness: 0.5 });
const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 18).rotateX(Math.PI / 2), coinMat = new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0xcc9900, metalness: 0.7, roughness: 0.3 });
function addObj(type, lane, z) {
  let m, h, len = 1, w = LANE * 0.85;
  if (type === 'low') { h = 1.1; m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.8), matBar); m.position.y = h / 2; }       // jump over
  else if (type === 'high') { h = 2.6; m = new THREE.Group(); const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.8), matHigh); top.position.y = 2.15; m.add(top); for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 0.5), matHigh); p.position.set(x, 1.3, 0); m.add(p); } }  // slide under
  else { h = 3.4; len = rnd(2, 5); m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), matWall); m.position.y = h / 2; }       // block
  const g = new THREE.Group(); g.add(m); m.position.x = 0; g.position.set(lane * LANE, 0, z); scene.add(g);
  if (type === 'wall') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xc9b0ff })); e.position.copy(m.position); g.add(e); }
  objs.push({ type, g, lane, z, w, h, len });
}
function addCoin(lane, z, y = 1.2) { const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(lane * LANE, y, z); scene.add(m); coins.push({ m, z, lane, y }); }

// ---- state ----
const S = { mode: 'menu', speed: 22, dist: 0, coins: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, t: 0, nextZ: -40, shake: 0, pause: false, dead: false, best: +(localStorage.getItem('neonrush.best') || 0), invuln: 0 };
$('best').textContent = S.best;
function clearWorld() { for (const o of objs) scene.remove(o.g); for (const c of coins) scene.remove(c.m); objs.length = coins.length = 0; }
function newRun() {
  clearWorld(); Object.assign(S, { mode: 'play', speed: 22, dist: 0, coins: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, t: 0, nextZ: -45, shake: 0, pause: false, dead: false, invuln: 1.0 });
  $('menu').style.display = 'none'; $('over').style.display = 'none'; document.querySelectorAll('.hud').forEach(h => h.style.display = 'block'); $('pb').style.display = 'flex'; say('GO!', 0.8);
  while (S.nextZ > -FAR) spawn();
}
let lastPattern = -1;
function spawn() {
  const z = S.nextZ, diff = clamp(S.dist / 1500, 0, 1);
  const r = Math.random();
  const lanes = [-1, 0, 1];
  let gap = lerp(24, 15, diff) + rnd(0, 6);
  if (r < 0.28) {                                   // single low barrier, or two lanes
    const free = lanes[Math.random() * 3 | 0]; for (const l of lanes) if (l !== free || Math.random() < diff * 0.3) addObj('low', l, z);
    addCoin(free, z + 0.0, 1.2); addCoin(free, z - 2.5, 1.2);
  } else if (r < 0.5) {                             // overhead bars
    const n = Math.random() < 0.5 + diff * 0.3 ? 2 : 1, ls = lanes.slice().sort(() => Math.random() - 0.5).slice(0, n); for (const l of ls) addObj('high', l, z);
    for (const l of lanes) if (!ls.includes(l)) { addCoin(l, z, 1.2); }
  } else if (r < 0.75) {                            // blocks (switch lanes)
    const ls = lanes.slice().sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.4 + diff * 0.3 ? 2 : 1);
    for (const l of ls) addObj('wall', l, z - 1);
    for (const l of lanes) if (!ls.includes(l)) for (let i = 0; i < 5; i++) addCoin(l, z - i * 2.2, 1.2);
  } else if (r < 0.9) {                             // coin arc over a low barrier
    const l = lanes[Math.random() * 3 | 0]; addObj('low', l, z);
    for (let i = -3; i <= 3; i++) addCoin(l, z + i * 1.6, 1.3 + (1 - Math.abs(i) / 3) * 2.2);
  } else {                                          // coin line
    const l = lanes[Math.random() * 3 | 0]; for (let i = 0; i < 8; i++) addCoin(l, z - i * 2, 1.2); gap = 16;
  }
  S.nextZ -= gap;
}

// ---- input ----
function moveLane(d) { if (S.mode !== 'play' || S.pause) return; S.lane = clamp(S.lane + d, -1, 1); }
function jump() { if (S.mode !== 'play' || S.pause) return; if (S.y <= 0.02) { S.vy = 11.5; S.slide = 0; au && sfx(520, 0.12, 'square', 0.07); } }
function slide() { if (S.mode !== 'play' || S.pause) return; S.slide = 0.75; if (S.y > 0.1) S.vy = Math.min(S.vy, -14); }
function togglePause() { if (S.mode !== 'play') return; S.pause = !S.pause; $('pb').textContent = S.pause ? '▶' : 'II'; if (S.pause) say('PAUSED', 9999); else $('msg').classList.remove('on'); }
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; audioInit();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') moveLane(-1);
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') moveLane(1);
  else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') jump();
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') slide();
  else if (e.code === 'KeyP') togglePause();
  else if (e.code === 'Enter') { if (S.mode === 'menu') $('start').click(); else if (S.mode === 'over') $('again').click(); }
});
$('pb').addEventListener('pointerdown', e => { e.stopPropagation(); togglePause(); });
let sw = null;
addEventListener('pointerdown', e => { if (e.target.closest('button,#pb,.overlay')) return; audioInit(); sw = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }; });
addEventListener('pointermove', e => {
  if (!sw || sw.id !== e.pointerId || sw.done) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y, T = 28;
  if (Math.abs(dx) < T && Math.abs(dy) < T) return;
  sw.done = true; if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1); else dy < 0 ? jump() : slide();
});
addEventListener('pointerup', e => { if (sw && sw.id === e.pointerId) { if (!sw.done && S.mode === 'play') jump(); sw = null; } });
addEventListener('pointercancel', () => { sw = null; });
const padPrev = {};
function pollPad() {
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(x => x && x.connected) : null; if (!g) return;
  const B = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
  const ev = (k, now, f) => { if (now && !padPrev[k]) f(); padPrev[k] = now; };
  ev('l', B(14) || ax < -0.6, () => moveLane(-1)); ev('r', B(15) || ax > 0.6, () => moveLane(1));
  ev('u', B(12) || B(0) || ay < -0.6, jump); ev('d', B(13) || B(1) || ay > 0.6, slide);
  ev('s', B(9), () => { if (S.mode === 'menu') $('start').click(); else if (S.mode === 'over') $('again').click(); else togglePause(); });
}

// ---- audio ----
let au = null;
function audioInit() { if (au) { if (au.state === 'suspended') au.resume(); return; } try { au = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { au = null; } }
function sfx(f, d, type = 'sine', v = 0.08, f2) { if (!au) return; const t = au.currentTime, o = au.createOscillator(), g = au.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(au.destination); o.start(t); o.stop(t + d); }
let musicT = 0;
function music(dt) { if (!au || S.mode !== 'play' || S.pause) return; musicT -= dt; if (musicT <= 0) { musicT = 0.24 / (S.speed / 22); const n = [55, 55, 82.4, 55, 65.4, 55, 98, 73.4][(S.t * 4 | 0) % 8]; sfx(n, 0.2, 'sawtooth', 0.04); } }

function say(t, d = 1.2) { const m = $('msg'); m.textContent = t; m.classList.add('on'); S.msgT = d; }

// ---- main loop ----
let last = performance.now(), tAcc = 0, hitFlash = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; tAcc += dt;
  pollPad();
  if (S.mode === 'play' && !S.pause) step(dt);
  // animation
  const run = S.mode === 'play' && !S.pause ? S.t * 12 : tAcc * 2;
  legL.rotation.x = Math.sin(run) * 0.9 * (S.y > 0.05 ? 0.3 : 1); legR.rotation.x = -legL.rotation.x; armL.rotation.x = -legL.rotation.x * 0.9; armR.rotation.x = legL.rotation.x * 0.9;
  const sl = S.slide > 0;
  player.rotation.x = sl ? -0.9 : 0; player.scale.y = sl ? 0.62 : 1; player.position.set(S.x, S.y, 0); glow.position.set(S.x, 0.04, 0); glow.scale.setScalar(1 - Math.min(S.y, 3) * 0.15);
  gridT.offset.y = (gridT.offset.y - (S.mode === 'play' && !S.pause ? S.speed * dt / 8 : dt * 0.6)) % 1; trackT.offset.y = gridT.offset.y;
  for (const c of coins) c.m.rotation.y += dt * 4;
  // camera
  const tx = S.x * 0.6, tgt = new THREE.Vector3(tx, 4.4 - (sl ? 0.4 : 0) + S.y * 0.35, 8.2);
  camera.position.lerp(tgt, Math.min(1, dt * 7));
  if (S.shake > 0) { S.shake = Math.max(0, S.shake - dt * 3); camera.position.x += rnd(-1, 1) * S.shake * 0.5; camera.position.y += rnd(-1, 1) * S.shake * 0.4; }
  camera.lookAt(S.x * 0.3, 1.6, -10);
  camera.fov = lerp(camera.fov, 66 + clamp((S.speed - 22) / 35, 0, 1) * 14, Math.min(1, dt * 3)); camera.updateProjectionMatrix();
  if (S.msgT > 0 && S.mode === 'play' && !S.pause) { S.msgT -= dt; if (S.msgT <= 0) $('msg').classList.remove('on'); }
  renderer.render(scene, camera);
}
function step(dt) {
  S.t += dt; S.speed = Math.min(58, 22 + S.dist * 0.018); S.invuln = Math.max(0, S.invuln - dt);
  const v = S.speed * dt; S.dist += v;
  // lane / jump physics
  S.x = lerp(S.x, S.lane * LANE, Math.min(1, dt * 14));
  S.vy -= 34 * dt; S.y += S.vy * dt; if (S.y <= 0) { S.y = 0; S.vy = 0; }
  if (S.slide > 0) S.slide -= dt;
  // world scroll
  for (const o of objs) { o.z += v; o.g.position.z = o.z; }
  for (const c of coins) { c.z += v; c.m.position.z = c.z; }
  S.nextZ += v;
  for (const b of bldgs) { b.m.position.z += v; if (b.m.position.z > 30) { b.m.position.z -= FAR + 50 + rnd(0, 10); } }
  while (S.nextZ > -FAR) spawn();
  // cleanup
  for (let i = objs.length - 1; i >= 0; i--) if (objs[i].z > 14) { scene.remove(objs[i].g); objs.splice(i, 1); }
  for (let i = coins.length - 1; i >= 0; i--) if (coins[i].z > 14) { scene.remove(coins[i].m); coins.splice(i, 1); }
  // collisions (player occupies z ~ 0, half-depth 0.4)
  const px = S.x, top = S.y + (S.slide > 0 ? 1.0 : 2.3), bot = S.y;
  for (const c of coins) if (!c.got && Math.abs(c.z) < 0.9 && Math.abs(c.m.position.x - px) < 1.0 && c.m.position.y > bot - 0.2 && c.m.position.y < top + 0.2) { c.got = true; scene.remove(c.m); c.z = 99; S.coins++; sfx(880 + Math.min(S.coins % 8, 7) * 90, 0.1, 'sine', 0.08); }
  if (S.invuln <= 0) for (const o of objs) {
    const half = o.type === 'wall' ? o.len / 2 : 0.4;
    if (o.z - half > 0.4 || o.z + half < -0.4) continue;
    if (Math.abs(o.g.position.x - px) > o.w / 2 + 0.3) continue;
    let hit = false;
    if (o.type === 'low') hit = bot < 1.1;
    else if (o.type === 'high') hit = top > 1.7;
    else hit = bot < 3.4;
    if (hit) { crash(); return; }
  }
  $('sv').textContent = Math.floor(S.dist); $('cv').textContent = S.coins; $('spv').textContent = (S.speed / 22).toFixed(1);
}
function crash() {
  S.mode = 'over'; S.shake = 1; sfx(140, 0.5, 'sawtooth', 0.2, 40);
  const score = Math.floor(S.dist) + S.coins * 10; const nb = score > S.best; if (nb) { S.best = score; localStorage.setItem('neonrush.best', score); }
  $('fd').textContent = Math.floor(S.dist); $('fc').textContent = S.coins; $('fs').textContent = score; $('nb').textContent = nb ? '★ NEW BEST! ★' : 'BEST ' + S.best; $('best').textContent = S.best;
  document.querySelectorAll('.hud').forEach(h => h.style.display = 'none'); $('pb').style.display = 'none'; $('msg').classList.remove('on');
  setTimeout(() => { if (S.mode === 'over') $('over').style.display = 'flex'; }, 700);
}
$('start').addEventListener('click', () => { audioInit(); newRun(); });
$('again').addEventListener('click', () => { audioInit(); newRun(); });
window.__neon = { S, objs, coins, newRun };
requestAnimationFrame(frame);
})();
