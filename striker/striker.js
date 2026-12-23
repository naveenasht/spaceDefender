import * as THREE from 'three';
(() => {
// ---------- constants ----------
const FW = 50, FH = 30;            // half pitch length / width
const GW = 7, GH = 4, GD = 4;      // goal half-width, height, depth
const BX = 54, BZ = 32;            // ball bounds
const R = 0.55;                    // ball radius
const HALF = 110;                  // seconds per half (= 45 football minutes)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const $ = id => document.getElementById(id);

const DIFFS = {
  1: { aiSpeed: 5.2, gk: 0.35, acc: 5.0, steal: 1.4, shoot: 1.2 },
  2: { aiSpeed: 6.2, gk: 0.6,  acc: 3.0, steal: 2.2, shoot: 2.0 },
  3: { aiSpeed: 7.1, gk: 0.82, acc: 1.6, steal: 3.2, shoot: 3.0 },
};
let D = DIFFS[2];

// ---------- audio ----------
let ac = null, crowd = null;
function audio() {
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.4;
    crowd = ac.createGain(); crowd.gain.value = 0.03;
    src.connect(f).connect(crowd).connect(ac.destination); src.start();
  }
  if (ac.state === 'suspended') ac.resume();
}
function tone(f, d, type = 'sine', vol = 0.15, to = 0, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sfx = {
  kick: p => tone(140 + p * 60, 0.12, 'triangle', 0.25, 50),
  whistle: () => { tone(2600, 0.5, 'sine', 0.12, 2500); tone(2650, 0.5, 'sine', 0.08, 2550); },
  goal: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.07, 0, i * 0.12)); if (crowd) { crowd.gain.value = 0.2; } },
  post: () => tone(900, 0.25, 'square', 0.08, 500),
  tackle: () => tone(90, 0.15, 'sawtooth', 0.15, 40),
};

// ---------- renderer / scene ----------
const container = $('game');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1830);
scene.fog = new THREE.Fog(0x0c1830, 120, 330);
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 600);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x2d5a30, 0.85));
const sun = new THREE.DirectionalLight(0xfff4e0, 1.25);
sun.position.set(30, 90, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 50, bottom: -50, near: 10, far: 220 });
sun.shadow.bias = -0.0004;
scene.add(sun);

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// pitch
(function buildPitch() {
  const S = 16, W = 120 * S, H = 76 * S;
  const X = x => (x + 60) * S, Z = z => (z + 38) * S;
  const tex = canvasTex(W, H, g => {
    for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#2e8b3a' : '#37a044'; g.fillRect(i * 5 * S, 0, 5 * S, H); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,${60 + Math.random() * 60 | 0},0,0.07)`; g.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 0.25 * S; g.globalAlpha = 0.9;
    g.strokeRect(X(-FW), Z(-FH), 2 * FW * S, 2 * FH * S);
    g.beginPath(); g.moveTo(X(0), Z(-FH)); g.lineTo(X(0), Z(FH)); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), 9 * S, 0, 7); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), 0.45 * S, 0, 7); g.fill();
    for (const s of [-1, 1]) {
      g.strokeRect(s < 0 ? X(-FW) : X(FW - 16), Z(-20), 16 * S, 40 * S);
      g.strokeRect(s < 0 ? X(-FW) : X(FW - 6), Z(-10), 6 * S, 20 * S);
      g.beginPath(); g.arc(X(s * (FW - 11)), Z(0), 0.4 * S, 0, 7); g.fill();
      g.beginPath(); g.arc(X(s * (FW - 11)), Z(0), 9 * S, s < 0 ? -0.98 : Math.PI - 0.98, s < 0 ? 0.98 : Math.PI + 0.98); g.stroke();
      for (const z of [-1, 1]) { g.beginPath(); g.arc(X(s * FW), Z(z * FH), 1.2 * S, 0, 7); g.stroke(); }
    }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 76), new THREE.MeshLambertMaterial({ map: tex }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0x14301a }));
  out.rotation.x = -Math.PI / 2; out.position.y = -0.05; scene.add(out);
})();

// goals
const netTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
  g.strokeRect(0, 0, w, h);
}, false);
netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
function buildGoal(s) {
  const gr = new THREE.Group(); gr.position.x = s * FW;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const post = (z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, GH, 10), mat); m.position.set(0, GH / 2, z); m.castShadow = true; gr.add(m); };
  post(-GW); post(GW);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2 * GW, 10), mat);
  bar.rotation.x = Math.PI / 2; bar.position.y = GH; bar.castShadow = true; gr.add(bar);
  const nm = (w, h, rx, ry) => {
    const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(w * 2, h * 2); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.6 });
  };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * GW, GH), nm(2 * GW, GH));
  back.rotation.y = Math.PI / 2; back.position.set(s * GD, GH / 2, 0); gr.add(back);
  for (const z of [-GW, GW]) {
    const sd = new THREE.Mesh(new THREE.PlaneGeometry(GD, GH), nm(GD, GH));
    sd.position.set(s * GD / 2, GH / 2, z); gr.add(sd);
  }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(GD, 2 * GW), nm(GD, 2 * GW));
  top.rotation.x = Math.PI / 2; top.rotation.z = Math.PI / 2; top.position.set(s * GD / 2, GH, 0);
  top.rotation.set(Math.PI / 2, 0, Math.PI / 2); gr.add(top);
  scene.add(gr);
}
buildGoal(-1); buildGoal(1);

// ad boards
(function boards() {
  const tex = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#0d2145'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd84a'; g.font = 'bold 40px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('STRIKER 3D', 130, 34); g.fillStyle = '#fff'; g.fillText('★ NIGHT CUP ★', 390, 34);
  });
  tex.wrapS = THREE.RepeatWrapping;
  const mk = (len, x, z, ry) => {
    const t = tex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / 16, 1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 1.3, 0.4), new THREE.MeshLambertMaterial({ map: t }));
    m.position.set(x, 0.65, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; scene.add(m);
  };
  mk(2 * BX + 1, 0, BZ + 0.2, 0); mk(2 * BX + 1, 0, -BZ - 0.2, 0);
  for (const s of [-1, 1]) for (const z of [-1, 1]) mk(BZ - GW - 0.4, s * (BX + 0.2), z * ((BZ + GW) / 2 + 0.2), Math.PI / 2);
})();

// stands, floodlights
(function stadium() {
  const crowd = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#222a3a'; g.fillRect(0, 0, w, h);
    const cols = ['#d63a3a', '#1f5fd6', '#f2f2f2', '#ffd84a', '#3aa655', '#ff8c2a', '#7a4bd6'];
    for (let i = 0; i < 1100; i++) { g.fillStyle = cols[Math.random() * cols.length | 0]; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2.4, 0, 7); g.fill(); }
  });
  const mat = new THREE.MeshLambertMaterial({ map: crowd });
  const stand = (w, px, pz, ry) => {
    const gr = new THREE.Group();
    for (let s = 0; s < 8; s++) {
      const h = (s + 1) * 1.4;
      const t = crowd.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 20, h / 4);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.4), new THREE.MeshLambertMaterial({ map: t }));
      m.position.set(0, h / 2, s * 2.4); gr.add(m);
    }
    gr.position.set(px, 0, pz); gr.rotation.y = ry; scene.add(gr);
  };
  stand(124, 0, 36, 0); stand(124, 0, -36, Math.PI);
  stand(80, 60, 0, Math.PI / 2); stand(80, -60, 0, -Math.PI / 2);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x555b66 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 34, 8), poleMat); p.position.set(sx * 68, 17, sz * 46); scene.add(p);
    const l = new THREE.Mesh(new THREE.BoxGeometry(7, 3.5, 1), lampMat); l.position.set(sx * 68, 35, sz * 46); l.lookAt(0, 10, 0); scene.add(l);
  }
})();

// ---------- ball ----------
const ballTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#111';
  const pts = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) pts.push([(i + (j % 2) * 0.5) * w / 6 + 40, (j + 0.5) * h / 3]);
  for (const [x, y] of pts) { g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); } g.closePath(); g.fill(); }
});
const ball = {
  pos: new THREE.Vector3(0, R, 0), vel: new THREE.Vector3(), owner: null, lastKicker: null,
  mesh: new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.45 })),
};
ball.mesh.castShadow = true; scene.add(ball.mesh);

// ---------- players ----------
const TEAMS = [
  { shirt: 0x1f5fd6, shorts: 0xffffff, keeper: 0xffd84a, dir: 1 },
  { shirt: 0xd63a3a, shorts: 0x222222, keeper: 0x35c46a, dir: -1 },
];
const ROLES = [['gk', -47, 0], ['def', -33, -23], ['def', -33, -8], ['def', -33, 8], ['def', -33, 23],
  ['mid', -14, -24], ['mid', -14, -8], ['mid', -14, 8], ['mid', -14, 24], ['fwd', 6, -8], ['fwd', 6, 8]];
const skin = new THREE.MeshLambertMaterial({ color: 0xe0ac86 });
const sockMat = [new THREE.MeshLambertMaterial({ color: 0x1f5fd6 }), new THREE.MeshLambertMaterial({ color: 0xd63a3a })];
const players = [];

function makePlayerMesh(team, gk) {
  const T = TEAMS[team];
  const g = new THREE.Group();
  const shirt = new THREE.MeshLambertMaterial({ color: gk ? T.keeper : T.shirt });
  const shorts = new THREE.MeshLambertMaterial({ color: gk ? 0x222222 : T.shorts });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.48), shirt); body.position.y = 1.55; g.add(body);
  const sh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.46), shorts); sh.position.y = 0.95; g.add(sh);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), skin); head.position.y = 2.25; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: [0x2a1a10, 0x111111, 0xb8892e, 0x5a3a1a][Math.random() * 4 | 0] }));
  hair.position.y = 2.28; hair.rotation.x = -0.25; g.add(hair);
  const leg = (x) => {
    const p = new THREE.Group(); p.position.set(x, 0.85, 0);
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.32), skin); up.position.y = -0.2; p.add(up);
    const lo = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.32), sockMat[team]); lo.position.y = -0.62; p.add(lo);
    p.children.forEach(c => c.castShadow = true); g.add(p); return p;
  };
  const arm = (x) => {
    const p = new THREE.Group(); p.position.set(x, 1.95, 0);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.24), gk ? shirt : skin); a.position.y = -0.4; a.castShadow = true; p.add(a); g.add(p); return p;
  };
  const parts = { legL: leg(-0.22), legR: leg(0.22), armL: arm(-0.55), armR: arm(0.55) };
  [body, sh, head, hair].forEach(m => m.castShadow = true);
  scene.add(g);
  return { g, ...parts };
}

for (let team = 0; team < 2; team++) {
  ROLES.forEach(([role, hx, hz]) => {
    const dir = TEAMS[team].dir;
    const m = makePlayerMesh(team, role === 'gk');
    players.push({
      team, role, hx, hz, homeX: dir * hx, homeZ: dir * hz * (team ? -1 : 1),
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), face: new THREE.Vector3(dir, 0, 0),
      cd: 0, slideT: 0, slideCd: 0, kickAnim: 0, phase: Math.random() * 6, hold: 0, jump: 0, think: 0, m,
    });
  });
}
const teamPlayers = t => players.filter(p => p.team === t);
const keeperOf = t => players.find(p => p.team === t && p.role === 'gk');

// controlled marker
const marker = new THREE.Group();
const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 32), new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; marker.add(ring);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4), new THREE.MeshBasicMaterial({ color: 0xffd84a }));
arrow.rotation.x = Math.PI; arrow.position.y = 3.3; marker.add(arrow);
scene.add(marker);
const marker2 = marker.clone(true);
marker2.traverse(o => { if (o.isMesh) o.material = o.material.clone(), o.material.color.set(0xff5252); });
scene.add(marker2);
const arrow2 = marker2.children[1], ring2 = marker2.children[0];

// ---------- game state ----------
const S = { two: false, mode: 'menu', timer: HALF, half: 1, rs: null, halfT: 0, score: [0, 0], countdown: 0, goalT: 0, paused: false, scorer: 0, msgT: 0, endT: 0 };
let ctrl = null, ctrl2 = null, camAng = 0;
const isCtrl = p => p === ctrl || p === ctrl2;
const keys = new Set();
const CH = [{ on: false, v: 0 }, { on: false, v: 0 }];
const SCH = [
  { L: ['KeyA'], R: ['KeyD'], U: ['KeyW'], D: ['KeyS'], sp: ['ShiftLeft'], act: 'Space', pass: 'KeyF' },
  { L: ['ArrowLeft'], R: ['ArrowRight'], U: ['ArrowUp'], D: ['ArrowDown'], sp: ['ShiftRight'], act: 'Enter', pass: 'Slash' }];
const SCH1P = { L: ['KeyA', 'ArrowLeft'], R: ['KeyD', 'ArrowRight'], U: ['KeyW', 'ArrowUp'], D: ['KeyS', 'ArrowDown'], sp: ['ShiftLeft', 'ShiftRight'], act: 'Space', pass: 'KeyF' };
const scheme = team => team === 1 ? SCH[1] : (S.two ? SCH[0] : SCH1P);
const camPos = new THREE.Vector3(0, 40, 70), camLook = new THREE.Vector3();

function say(html, t = 1.6) { const m = $('msg'); m.innerHTML = html; m.classList.add('on'); S.msgT = t; }

function resetPositions(conceded) {
  for (const p of players) {
    p.pos.set(p.homeX, 0, p.homeZ); p.vel.set(0, 0, 0); p.face.set(TEAMS[p.team].dir, 0, 0);
    p.cd = 0.3; p.slideT = 0; p.kickAnim = 0; p.hold = 0;
  }
  const dir = TEAMS[conceded].dir;
  for (const p of players) {
    const d = TEAMS[p.team].dir;
    if (p.pos.x * d > -2) p.pos.x = -d * 2.5;
    if (p.team !== conceded && Math.hypot(p.pos.x, p.pos.z) < 10.5) p.pos.x = -d * 10.5;
  }
  const fw = players.filter(p => p.team === conceded && p.role === 'fwd');
  fw[0].pos.set(-dir * 1.8, 0, 0); fw[1].pos.set(-dir * 3, 0, 5);
  ball.pos.set(0, R, 0); ball.vel.set(0, 0, 0); ball.owner = null; ball.lastKicker = null;
  ctrl = ctrl2 = null;
}

function startMatch(diff) {
  D = DIFFS[diff];
  S.score = [0, 0]; S.timer = HALF; S.half = 1; S.rs = null; S.paused = false;
  resetPositions(0);
  S.mode = 'kickoff'; S.countdown = 2.6;
  $('menu').style.display = 'none'; $('end').style.display = 'none';
  $('score').style.display = 'flex'; $('radar').style.display = 'block'; $('help').style.display = 'block';
  updateScoreHud(true);
  audio(); sfx.whistle();
}

// ---------- ball control ----------
function kick(p, dx, dz, power, lift) {
  const l = Math.hypot(dx, dz) || 1;
  ball.vel.set(dx / l * power, lift, dz / l * power);
  ball.pos.x = p.pos.x + dx / l * 1.0; ball.pos.z = p.pos.z + dz / l * 1.0;
  if (ball.pos.y < R) ball.pos.y = R;
  ball.owner = null; ball.lastKicker = p; p.cd = 0.4; p.kickAnim = 1;
  if (S.rs && S.rs.p === p) S.rs = null;
  p.face.set(dx / l, 0, dz / l);
  sfx.kick(power / 40);
}

function bestPass(p, prefDir) {
  let best = null, bs = -1e9;
  for (const q of players) {
    if (q.team !== p.team || q === p) continue;
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d < 4) continue;
    let sc = -d * 0.12;
    if (prefDir) sc += (dx * prefDir.x + dz * prefDir.z) / d * 10;
    else sc += (dx * TEAMS[p.team].dir) / d * 4 + (q.role === 'fwd' ? 2 : 0);
    if (prefDir && (dx * prefDir.x + dz * prefDir.z) / d < 0.35) continue;
    // penalise if an opponent is near the lane
    for (const o of players) if (o.team !== p.team) {
      const t = clamp(((o.pos.x - p.pos.x) * dx + (o.pos.z - p.pos.z) * dz) / (d * d), 0, 1);
      const cx = p.pos.x + dx * t - o.pos.x, cz = p.pos.z + dz * t - o.pos.z;
      if (Math.hypot(cx, cz) < 2.2) sc -= 6;
    }
    if (sc > bs) { bs = sc; best = q; }
  }
  return best;
}

function doPass(p, prefDir) {
  const q = bestPass(p, prefDir);
  if (!q) { const f = prefDir || p.face; kick(p, f.x, f.z, 17, 0); return; }
  const d = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
  const power = clamp(d * 1.25 + 7, 12, 30);
  const lead = d / power;
  kick(p, q.pos.x + q.vel.x * lead * 0.8 - p.pos.x, q.pos.z + q.vel.z * lead * 0.8 - p.pos.z, power, d > 22 ? 3 : 0.3);
}

function aiShoot(p) {
  const dir = TEAMS[p.team].dir, gk = keeperOf(1 - p.team);
  const side = gk.pos.z > 0 ? -1 : 1;
  const tz = side * rnd(3, 5.5) + rnd(-1, 1) * D.acc;
  kick(p, dir * FW - p.pos.x, tz - p.pos.z, rnd(24, 33), rnd(0.5, 3.5));
}

// ---------- movement ----------
function steer(p, desx, desz, dt, accel = 34) {
  p.vel.x += clamp(desx - p.vel.x, -accel * dt, accel * dt);
  p.vel.z += clamp(desz - p.vel.z, -accel * dt, accel * dt);
}
function moveTo(p, tx, tz, speed, dt) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.2) { steer(p, 0, 0, dt); return; }
  const s = speed * Math.min(1, d / 1.6);
  steer(p, dx / d * s, dz / d * s, dt);
}
function nearestOpp(p) {
  let best = null, bd = 1e9;
  for (const o of players) if (o.team !== p.team) { const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z); if (d < bd) { bd = d; best = o; } }
  return { o: best, d: bd };
}

function updateHuman(p, dt, team) {
  const sc = scheme(team), any = a => a.some(c => keys.has(c));
  const L = any(sc.L), Rr = any(sc.R), U = any(sc.U), Dn = any(sc.D);
  let ix = (Rr ? 1 : 0) - (L ? 1 : 0), iz = (Dn ? 1 : 0) - (U ? 1 : 0);
  const l = Math.hypot(ix, iz);
  const sprint = any(sc.sp);
  const sp = sprint ? 10 : 7.4;
  if (p.slideT > 0) { /* committed */ }
  else if (l > 0) { ix /= l; iz /= l; steer(p, ix * sp, iz * sp, dt, 44); p.face.x += (ix - p.face.x) * Math.min(1, dt * 14); p.face.z += (iz - p.face.z) * Math.min(1, dt * 14); p.face.normalize(); }
  else steer(p, 0, 0, dt, 40);
  p.input = l > 0; p.sprint = sprint;
  if (S.rs && S.rs.p === p && l > 0 && S.rs.t <= 0) S.rs = null;
  if (CH[team].on) CH[team].v = Math.min(1, CH[team].v + dt / 0.9);
}

function humanShoot(team) {
  const p = team ? ctrl2 : ctrl; if (!p) return;
  const near = Math.hypot(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.4;
  if (!(ball.owner === p || (!ball.owner && near))) return;
  const dir = TEAMS[team].dir, gk = keeperOf(1 - team);
  const tg = new THREE.Vector3(dir * FW - p.pos.x, 0, 0); // toward goal centre
  let aim;
  const tgN = new THREE.Vector3(tg.x, 0, (gk.pos.z > 0 ? -3.8 : 3.8) - p.pos.z).normalize();
  if (p.input && p.face.dot(tgN) < 0.82) aim = p.face.clone(); else aim = tgN;
  const charge = CH[team].v;
  kick(p, aim.x, aim.z, 14 + 24 * charge, 0.8 + 9 * charge * charge);
}

// ---------- AI ----------
function chaserFor(team) {
  let best = null, bd = 1e9;
  const px = ball.pos.x + ball.vel.x * 0.3, pz = ball.pos.z + ball.vel.z * 0.3;
  for (const p of players) {
    if (p.team !== team || p.role === 'gk' || isCtrl(p)) continue;
    const d = Math.hypot(p.pos.x - px, p.pos.z - pz) + (p.role === 'def' ? 3 : 0);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function updateAI(p, dt, chaser) {
  const dir = TEAMS[p.team].dir, sp = D.aiSpeed;
  if (p.slideT > 0) return;
  if (p.role === 'gk') return updateKeeper(p, dt);
  if (ball.owner === p) {
    if (S.rs && S.rs.p === p) { steer(p, 0, 0, dt, 40); if (S.rs.t > 0) return; const k = S.rs.kind; S.rs = null; aiRestart(p, k); return; }
    let tx = dir * FW, tz = clamp(p.pos.z, -18, 18) * 0.55;
    const { o, d } = nearestOpp(p);
    if (d < 7 && (o.pos.x - p.pos.x) * dir > -1) tz = p.pos.z + (p.pos.z >= o.pos.z ? 1 : -1) * 9;
    moveTo(p, tx, tz, sp * 0.95, dt);
    const dg = Math.abs(dir * FW - p.pos.x);
    if ((dg < 22 && Math.random() < dt * (dg < 13 ? 5 : 1.6) * D.shoot / 2) || dg < 4) aiShoot(p);
    else if (d < 3.6 && Math.random() < dt * 3.5) doPass(p, null);
    else if (Math.random() < dt * 0.25) doPass(p, null);
    return;
  }
  const owner = ball.owner;
  let tx, tz, spd = sp;
  if (chaser === p && !(owner && owner.team === p.team)) {
    tx = ball.pos.x + ball.vel.x * 0.25; tz = ball.pos.z + ball.vel.z * 0.25; spd = sp * 1.08;
    if (owner && owner.role === 'gk') { tx = p.homeX; tz = p.homeZ; spd = sp; }
  } else if (owner && owner.team === p.team) {
    tx = owner.pos.x + dir * (p.role === 'fwd' ? 14 : p.role === 'mid' ? 7 : 0) + (p.role === 'def' ? -dir * 6 : 0);
    tz = p.homeZ * 1.2 + (p.role === 'fwd' ? -owner.pos.z * 0.3 : 0);
    if (p.role === 'def') tx = owner.pos.x - dir * 12;
  } else {
    tx = p.homeX + (ball.pos.x - p.homeX) * 0.45; tz = p.homeZ + (ball.pos.z - p.homeZ) * 0.35;
    if (owner && p.role === 'def') { tx = Math.min(Math.max(tx, -dir * FW * 0.9), dir * 0); if (dir < 0) tx = Math.max(Math.min(p.homeX + (ball.pos.x - p.homeX) * 0.45, FW * 0.9), 0); }
  }
  tx = clamp(tx, -FW + 4, FW - 4); tz = clamp(tz, -FH + 2, FH - 2);
  moveTo(p, tx, tz, spd, dt);
}

function updateKeeper(p, dt) {
  const dir = TEAMS[p.team].dir, gl = -dir * FW;      // own goal line x
  const toward = ball.vel.x * -dir;                    // >0 = moving toward our goal
  const dx = Math.abs(ball.pos.x - gl);
  if (ball.owner === p) {
    p.hold -= dt; moveTo(p, gl + dir * 4, p.pos.z, 3, dt);
    if (p.hold <= 0) kick(p, dir, rnd(-0.6, 0.6), rnd(20, 26), rnd(5, 8));
    return;
  }
  let tx = gl + dir * 2.0, tz = clamp(ball.pos.z * 0.35, -4.5, 4.5), spd = 8;
  if (toward > 3 && dx < 30) {
    const t = Math.abs(gl + dir * 1.5 - ball.pos.x) / Math.max(toward, 1);
    tz = clamp(ball.pos.z + ball.vel.z * t, -GW + 0.6, GW - 0.6); spd = 9 + 8 * D.gk;
    if (dx < 18) tx = gl + dir * 1.2;
  } else if (dx < 28) tx = gl + dir * clamp(2 + (28 - dx) * 0.12, 2, 4.5);
  if (!ball.owner && dx < 13 && Math.abs(ball.pos.z) < 13 && ball.vel.length() < 9) { tx = ball.pos.x; tz = ball.pos.z; spd = 9; }
  moveTo(p, tx, tz, spd, dt);
}

function keeperContact(p) {
  if (ball.owner || p.cd > 0) return;
  const dx = ball.pos.x - p.pos.x, dz = ball.pos.z - p.pos.z, d = Math.hypot(dx, dz);
  if (d > 2.0 || ball.pos.y > 3.4) return;
  const dir = TEAMS[p.team].dir, sp = ball.vel.length();
  const chance = D.gk + 0.25 - sp / 70;
  if (Math.random() < chance && sp < 33) { ball.owner = p; p.hold = rnd(0.8, 1.4); sfx.tackle(); }
  else { ball.vel.set(dir * rnd(5, 12), rnd(2, 5), rnd(-9, 9)); p.cd = 0.6; ball.lastKicker = p; sfx.post(); }
  p.kickAnim = 1;
}

// ---------- update ----------
function updateBall(dt) {
  if (ball.owner) ball.lastKicker = ball.owner;
  if (ball.owner) {
    const o = ball.owner;
    const k = 1 - Math.exp(-22 * dt);
    const reach = o.role === 'gk' ? 0.3 : (isCtrl(o) && o.sprint ? 1.25 : 0.95);
    ball.pos.x += (o.pos.x + o.face.x * reach - ball.pos.x) * k;
    ball.pos.z += (o.pos.z + o.face.z * reach - ball.pos.z) * k;
    ball.pos.y = o.role === 'gk' ? 1.5 : R;
    ball.vel.copy(o.vel); ball.vel.y = 0;
    // opponents try to win it
    for (const p of players) {
      if (p.team === o.team || p.cd > 0 || o.role === 'gk' || S.rs) continue;
      const d = Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z);
      const rr = 1.5 + (p.slideT > 0 ? 1.1 : 0);
      if (d < rr) {
        const rate = p.slideT > 0 ? 22 : (isCtrl(p) ? 4 : D.steal);
        if (Math.random() < rate * dt) {
          if (p.slideT > 0 && S.mode === 'play') {
            const behind = p.face.x * o.face.x + p.face.z * o.face.z > 0.2;
            if (Math.random() < (behind ? 0.7 : 0.22)) { foul(p, o); break; }
          }
          o.cd = 0.7; o.vel.multiplyScalar(0.3); ball.owner = p; p.cd = 0; sfx.tackle(); break;
        }
      }
    }
  } else {
    ball.vel.y -= 26 * dt;
    ball.pos.addScaledVector(ball.vel, dt);
    const air = Math.exp(-0.1 * dt); ball.vel.x *= air; ball.vel.z *= air;
    if (ball.pos.y <= R) {
      ball.pos.y = R;
      if (ball.vel.y < -2) ball.vel.y = -ball.vel.y * 0.55; else ball.vel.y = 0;
      const f = Math.exp(-0.75 * dt); ball.vel.x *= f; ball.vel.z *= f;
    }
    // pickup
    if (S.mode === 'play') {
      const sp = Math.hypot(ball.vel.x, ball.vel.z);
      let best = null, bd = 1.25;
      for (const p of players) {
        if (p.cd > 0 || p.role === 'gk') continue;
        const d = Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z);
        if (d < bd && ball.pos.y < 1.5 && sp < 26) { bd = d; best = p; }
      }
      if (best) ball.owner = best;
      for (const p of players) if (p.role === 'gk') keeperContact(p);
    }
  }
  // goals / bounds
  if (S.mode === 'play' && !ball.owner) {
    if (Math.abs(ball.pos.x) > FW + 0.5 && Math.abs(ball.pos.z) < GW - 0.2 && ball.pos.y < GH - 0.2) {
      scoreGoal(ball.pos.x > 0 ? 0 : 1);
    }
    // crossbar & posts
    if (Math.abs(Math.abs(ball.pos.x) - FW) < 0.5) {
      if (ball.pos.y > GH - 0.45 && ball.pos.y < GH + 0.4 && Math.abs(ball.pos.z) < GW + 0.2 && Math.abs(ball.vel.x) > 1) { ball.vel.x *= -0.55; ball.vel.y = Math.abs(ball.vel.y) * 0.5 + 2; ball.pos.x += Math.sign(ball.vel.x) * 0.6; sfx.post(); }
      else if (ball.pos.y < GH && Math.abs(Math.abs(ball.pos.z) - GW) < 0.5 && Math.abs(ball.vel.x) > 1) { ball.vel.x *= -0.6; ball.vel.z += Math.sign(ball.pos.z) * 4; ball.pos.x += Math.sign(ball.vel.x) * 0.6; sfx.post(); }
    }
  }
  if (S.mode === 'play' && !ball.owner) {
    const ax = Math.abs(ball.pos.x), az = Math.abs(ball.pos.z), lk = ball.lastKicker;
    if (az > FH + 0.3) setPiece('throw', lk ? 1 - lk.team : 0, clamp(ball.pos.x, -FW + 2, FW - 2), Math.sign(ball.pos.z) * FH, 'THROW-IN');
    else if (ax > FW + 0.8 && !(az < GW - 0.2 && ball.pos.y < GH - 0.2)) {
      const sx = Math.sign(ball.pos.x), defT = sx > 0 ? 1 : 0;
      if (lk && lk.team === defT) setPiece('corner', 1 - defT, sx * (FW - 0.4), Math.sign(ball.pos.z) * (FH - 0.4), 'CORNER');
      else setPiece('goalkick', defT, sx * (FW - 6), 0, 'GOAL KICK');
    }
  }
  const inNet = S.mode === 'goal';
  const bx = BX - R * 0.2;
  if (ball.pos.x > bx) { ball.pos.x = bx; ball.vel.x *= -0.4; }
  if (ball.pos.x < -bx) { ball.pos.x = -bx; ball.vel.x *= -0.4; }
  const bz = inNet && Math.abs(ball.pos.x) > FW ? GW - R : BZ - 0.3;
  if (ball.pos.z > bz) { ball.pos.z = bz; ball.vel.z *= -0.55; }
  if (ball.pos.z < -bz) { ball.pos.z = -bz; ball.vel.z *= -0.55; }
  if (ball.pos.y > 14) { ball.pos.y = 14; ball.vel.y = -Math.abs(ball.vel.y); }
  if (inNet) { ball.vel.x *= Math.exp(-2 * dt); ball.vel.z *= Math.exp(-2 * dt); }
  // visual
  ball.mesh.position.copy(ball.pos);
  const sp = Math.hypot(ball.vel.x, ball.vel.z);
  if (sp > 0.05) {
    const axis = new THREE.Vector3(ball.vel.z, 0, -ball.vel.x).normalize();
    ball.mesh.rotateOnWorldAxis(axis, sp * dt / R);
  }
}

// ---------- set pieces (throw-ins, corners, goal kicks, free kicks, penalties) ----------
function setPiece(kind, team, x, z, msg) {
  const dir = TEAMS[team].dir;
  let p;
  if (kind === 'goalkick') p = keeperOf(team);
  else if (kind === 'penalty') p = players.filter(q => q.team === team && q.role === 'fwd').sort((a, b) => Math.hypot(a.pos.x - x, a.pos.z - z) - Math.hypot(b.pos.x - x, b.pos.z - z))[0];
  else { let bd = 1e9; for (const q of players) if (q.team === team && q.role !== 'gk') { const d = Math.hypot(q.pos.x - x, q.pos.z - z); if (d < bd) { bd = d; p = q; } } }
  let fx = dir, fz = 0;
  if (kind === 'throw') { fx = 0; fz = -Math.sign(z); }
  else if (kind === 'corner') { fx = -Math.sign(x) * 0.7; fz = -Math.sign(z) * 0.7; }
  const l = Math.hypot(fx, fz); p.face.set(fx / l, 0, fz / l);
  const reach = p.role === 'gk' ? 0.3 : 0.95;
  p.pos.set(x - p.face.x * reach, 0, z - p.face.z * reach); p.vel.set(0, 0, 0); p.cd = 0; p.slideT = 0;
  ball.vel.set(0, 0, 0); ball.pos.set(x, R, z); ball.owner = p; ball.lastKicker = p;
  if (kind === 'goalkick') p.hold = 1.3;
  if (kind === 'penalty') { const gk = keeperOf(1 - team); gk.pos.set(dir * FW - dir * 1, 0, 0); gk.vel.set(0, 0, 0); }
  S.rs = { p, kind, team, t: 1.4, x, z, r: { throw: 0, corner: 7, goalkick: 15, free: 9, penalty: 16 }[kind] };
  say(msg, 1.4); sfx.whistle();
}
function foul(tackler, victim) {
  tackler.cards = (tackler.cards || 0) + 1;
  const ownGoalX = -TEAMS[tackler.team].dir * FW;
  const inBox = Math.abs(victim.pos.x - ownGoalX) < 16 && Math.abs(victim.pos.z) < 20;
  const card = tackler.cards >= 2 ? 'SECOND YELLOW' : 'YELLOW CARD';
  const note = `FOUL!<small>${card} · ${tackler.team ? 'Red' : 'Blue'}</small>`;
  if (inBox) setPiece('penalty', victim.team, ownGoalX - Math.sign(ownGoalX) * 11, 0, 'PENALTY!');
  else setPiece('free', victim.team, victim.pos.x, victim.pos.z, 'FREE KICK');
  if (inBox) say('PENALTY!<small>' + card + '</small>', 1.8); else say(note, 1.8);
}
function aiRestart(p, kind) {
  const dir = TEAMS[p.team].dir;
  if (kind === 'corner') kick(p, dir * (FW - 9) - p.pos.x, rnd(-4, 4) - p.pos.z, 24, 8);
  else if (kind === 'penalty') aiShoot(p);
  else if (kind === 'free' && Math.abs(dir * FW - p.pos.x) < 28) aiShoot(p);
  else doPass(p, null);
}

function scoreGoal(team) {
  S.score[team]++; S.mode = 'goal'; S.goalT = 3.2; S.scorer = team;
  updateScoreHud(true);
  say(`GOAL!<small>${team === 0 ? 'Blue' : 'Red'} scores · ${S.score[0]} – ${S.score[1]}</small>`, 3);
  sfx.goal(); sfx.whistle();
  ball.owner = null;
}

function updatePlayers(dt) {
  const play = S.mode === 'play';
  if (S.rs && S.rs.t > 0) S.rs.t -= dt;
  if (S.rs && play && (!ball.owner || ball.owner !== S.rs.p)) S.rs = null;
  // controlled player selection
  if (play) {
    const pick = (team, cur) => {
      if (ball.owner && ball.owner.team === team && ball.owner.role !== 'gk') return ball.owner;
      let best = null, bd = 1e9;
      const px = ball.pos.x + ball.vel.x * 0.25, pz = ball.pos.z + ball.vel.z * 0.25;
      for (const p of players) if (p.team === team && p.role !== 'gk') {
        const d = Math.hypot(p.pos.x - px, p.pos.z - pz) - (p === cur ? 3 : 0);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    ctrl = pick(0, ctrl);
    ctrl2 = S.two ? pick(1, ctrl2) : null;
    if (ctrl) ctrl.isHuman = true;
    if (ctrl2) ctrl2.isHuman = true;
  }
  const chasers = [chaserFor(0), chaserFor(1)];
  for (const p of players) {
    if (p.cd > 0) p.cd -= dt;
    if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt * 4);
    if (p.slideT > 0) { p.slideT -= dt; if (p.slideT <= 0) p.cd = Math.max(p.cd, 0.2); }
    if (p.slideCd > 0) p.slideCd -= dt;
    if (play && S.rs && p !== S.rs.p && p.role !== 'gk' && S.rs.r > 0 && Math.hypot(p.pos.x - S.rs.x, p.pos.z - S.rs.z) < S.rs.r && (p.team !== S.rs.team || S.rs.kind === 'penalty') && !isCtrl(p)) {
      const dx = p.pos.x - S.rs.x, dz = p.pos.z - S.rs.z, d = Math.hypot(dx, dz) || 1;
      steer(p, dx / d * 8, dz / d * 8, dt, 40);
    } else if (play) {
      if (p === ctrl) updateHuman(p, dt, 0);
      else if (p === ctrl2) updateHuman(p, dt, 1);
      else updateAI(p, dt, chasers[p.team]);
    } else if (S.mode === 'goal') {
      steer(p, 0, 0, dt, 10);
    } else steer(p, 0, 0, dt, 40);
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
    p.pos.x = clamp(p.pos.x, -BX + 1, BX - 1); p.pos.z = clamp(p.pos.z, -BZ + 1, BZ - 1);
    // keepers stay in the area-ish
    if (p.role === 'gk' && !ball.owner) { const dir = TEAMS[p.team].dir; const gl = -dir * FW; if ((p.pos.x - gl) * dir > 12) p.pos.x = gl + dir * 12; p.pos.z = clamp(p.pos.z, -12, 12); }
    const spd = Math.hypot(p.vel.x, p.vel.z);
    if (spd > 0.6 && p.slideT <= 0 && !isCtrl(p)) { p.face.x += (p.vel.x / spd - p.face.x) * Math.min(1, dt * 10); p.face.z += (p.vel.z / spd - p.face.z) * Math.min(1, dt * 10); p.face.normalize(); }
    p.phase += spd * dt * 1.5;
  }
  // separation
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i], b = players[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d < 1.2 && d > 0.001) { const push = (1.2 - d) * 0.5; a.pos.x -= dx / d * push; a.pos.z -= dz / d * push; b.pos.x += dx / d * push; b.pos.z += dz / d * push; }
  }
}

function animatePlayers(dt) {
  const t = performance.now() / 1000;
  for (const p of players) {
    const m = p.m, spd = Math.hypot(p.vel.x, p.vel.z), k = Math.min(1, spd / 6);
    let y = 0;
    if (S.mode === 'goal' && p.team === S.scorer) y = Math.abs(Math.sin(t * 7 + p.phase)) * 0.9;
    m.g.position.set(p.pos.x, y, p.pos.z);
    m.g.rotation.y = Math.atan2(p.face.x, p.face.z);
    if (p.slideT > 0) {
      m.g.rotation.x = -1.2; m.g.position.y = 0.55;
      m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    } else {
      m.g.rotation.x = 0;
      const sw = Math.sin(p.phase) * 0.9 * k;
      m.legL.rotation.x = sw; m.legR.rotation.x = -sw - p.kickAnim * 1.4;
      m.armL.rotation.x = -sw * 0.8; m.armR.rotation.x = sw * 0.8;
      if (p.role === 'gk') { m.armL.rotation.z = m.armR.rotation.z = 0; if (ball.owner === p) { m.armL.rotation.x = m.armR.rotation.x = -1.4; } }
      if (S.mode === 'goal' && p.team === S.scorer) m.armL.rotation.x = m.armR.rotation.x = -2.7;
    }
  }
  if (ctrl && S.mode !== 'goal') { marker.visible = true; marker.position.set(ctrl.pos.x, 0, ctrl.pos.z); arrow.position.y = 3.3 + Math.sin(t * 6) * 0.15; ring.rotation.z += dt * 2; }
  else marker.visible = false;
  if (ctrl2 && S.mode !== 'goal') { marker2.visible = true; marker2.position.set(ctrl2.pos.x, 0, ctrl2.pos.z); arrow2.position.y = 3.3 + Math.sin(t * 6 + 1) * 0.15; ring2.rotation.z += dt * 2; }
  else marker2.visible = false;
}

// ---------- camera ----------
function updateCamera(dt) {
  let tp, tl;
  if (S.mode === 'menu') {
    camAng += dt * 0.12;
    tp = new THREE.Vector3(Math.sin(camAng) * 85, 38, Math.cos(camAng) * 85); tl = new THREE.Vector3(0, 0, 0);
  } else if (S.mode === 'goal') {
    const gx = ball.pos.x > 0 ? 1 : -1;
    tp = new THREE.Vector3(gx * 30, 7, 15); tl = new THREE.Vector3(gx * 51, 1.8, 0);
  } else if (S.mode === 'over') {
    camAng += dt * 0.2; tp = new THREE.Vector3(Math.sin(camAng) * 70, 30, Math.cos(camAng) * 70); tl = new THREE.Vector3(0, 0, 0);
  } else {
    const fx = ball.pos.x * 0.75 + (ctrl ? ctrl.pos.x : ball.pos.x) * 0.25;
    const fz = (ball.pos.z * 0.75 + (ctrl ? ctrl.pos.z : ball.pos.z) * 0.25);
    const cx = clamp(fx, -36, 36);
    tp = new THREE.Vector3(cx, 27, fz * 0.55 + 32); tl = new THREE.Vector3(cx, 0, fz * 0.7 - 1);
  }
  const k = 1 - Math.exp(-(S.mode === 'goal' ? 2.2 : 3.2) * dt);
  camPos.lerp(tp, k); camLook.lerp(tl, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}

// ---------- HUD ----------
let lastClock = '';
function updateScoreHud(force) {
  $('s0').textContent = S.score[0]; $('s1').textContent = S.score[1];
  const el = (S.half - 1) * 45 + (1 - Math.max(0, S.timer) / HALF) * 45, c = (S.half === 1 ? '1H ' : '2H ') + Math.min(90, Math.floor(el) + 1) + "'";
  if (c !== lastClock || force) { $('clock').textContent = c; lastClock = c; }
}
const radar = $('radar'), rg = radar.getContext('2d');
function drawRadar() {
  const w = radar.width, h = radar.height, sx = w / 116, sz = h / 72;
  const X = x => (x + 58) * sx, Z = z => (z + 36) * sz;
  rg.clearRect(0, 0, w, h);
  rg.fillStyle = 'rgba(40,130,60,0.55)'; rg.fillRect(X(-FW), Z(-FH), 2 * FW * sx, 2 * FH * sz);
  rg.strokeStyle = 'rgba(255,255,255,0.6)'; rg.lineWidth = 2;
  rg.strokeRect(X(-FW), Z(-FH), 2 * FW * sx, 2 * FH * sz);
  rg.beginPath(); rg.moveTo(X(0), Z(-FH)); rg.lineTo(X(0), Z(FH)); rg.stroke();
  for (const p of players) {
    rg.fillStyle = p.team ? '#ff5252' : '#4d8dff'; rg.beginPath(); rg.arc(X(p.pos.x), Z(p.pos.z), isCtrl(p) ? 8 : 6, 0, 7); rg.fill();
    if (isCtrl(p)) { rg.strokeStyle = '#ffd84a'; rg.lineWidth = 3; rg.stroke(); }
  }
  rg.fillStyle = '#fff'; rg.beginPath(); rg.arc(X(ball.pos.x), Z(ball.pos.z), 5, 0, 7); rg.fill();
}

// ---------- input ----------
window.addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); audio();
  if (e.code === 'KeyP' && (S.mode === 'play' || S.paused)) { S.paused = !S.paused; if (S.paused) say('PAUSED', 9999); else $('msg').classList.remove('on'); }
  if (S.mode === 'menu' && (e.code === 'Enter')) $('start').click();
  if (S.mode === 'over' && e.code === 'Enter') $('again').click();
  if (S.mode !== 'play' || S.paused) return;
  for (const team of [0, 1]) {
    if (team === 1 && !S.two) continue;
    const c = team ? ctrl2 : ctrl; if (!c) continue;
    const sc = scheme(team);
    if (e.code === sc.act) {
      const near = Math.hypot(ball.pos.x - c.pos.x, ball.pos.z - c.pos.z) < 2.4;
      if (ball.owner === c || (!ball.owner && near)) { CH[team].on = true; CH[team].v = 0; $(team ? 'bar2' : 'bar').style.opacity = 1; }
      else if (c.slideCd <= 0) {
        c.slideT = 0.45; c.slideCd = 1.1;
        c.vel.set(c.face.x * 13, 0, c.face.z * 13); sfx.tackle();
      }
    }
    if (e.code === sc.pass && (ball.owner === c || (!ball.owner && Math.hypot(ball.pos.x - c.pos.x, ball.pos.z - c.pos.z) < 2.4))) {
      const pref = c.input ? c.face.clone() : null; doPass(c, pref);
    }
  }
});
window.addEventListener('keyup', e => {
  keys.delete(e.code);
  for (const team of [0, 1]) if (e.code === scheme(team).act && CH[team].on) {
    CH[team].on = false; $(team ? 'bar2' : 'bar').style.opacity = 0;
    if (S.mode === 'play' && !S.paused && !(team === 1 && !S.two)) humanShoot(team);
    CH[team].v = 0;
  }
});
function clearBars() { CH[0].on = CH[1].on = false; $('bar').style.opacity = 0; $('bar2').style.opacity = 0; }
window.addEventListener('blur', () => { keys.clear(); clearBars(); });
let diffSel = 2;
document.querySelectorAll('#diffs button').forEach(b => b.addEventListener('click', () => {
  diffSel = +b.dataset.d; document.querySelectorAll('#diffs button').forEach(x => x.classList.toggle('sel', x === b));
}));
let modeSel = 1;
const HELP1 = $('help').innerHTML;
function applyMode() {
  S.two = modeSel === 2;
  document.querySelectorAll('#modes button').forEach(x => x.classList.toggle('sel', +x.dataset.m === modeSel));
  $('keys1').style.display = S.two ? 'none' : 'inline-block'; $('keys2').style.display = S.two ? 'inline-block' : 'none';
  $('diffs').style.opacity = S.two ? 0.5 : 1;
  $('help').innerHTML = S.two ? '<b style="color:#4d8dff">BLUE</b> <kbd>WASD</kbd> <kbd>Shift</kbd> <kbd>Space</kbd> <kbd>F</kbd> &nbsp;·&nbsp; <b style="color:#ff5252">RED</b> <kbd>Arrows</kbd> <kbd>R-Shift</kbd> <kbd>Enter</kbd> <kbd>/</kbd> &nbsp;·&nbsp; <kbd>P</kbd> pause' : HELP1;
}
document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => { modeSel = +b.dataset.m; applyMode(); }));
applyMode();
$('start').addEventListener('click', () => startMatch(diffSel));
$('again').addEventListener('click', () => startMatch(diffSel));

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.paused) { renderer.render(scene, camera); return; }
  if (S.msgT > 0 && S.msgT < 9000) { S.msgT -= dt; if (S.msgT <= 0) $('msg').classList.remove('on'); }
  if (crowd && crowd.gain.value > 0.031) crowd.gain.value = Math.max(0.03, crowd.gain.value - dt * 0.06);

  if (S.mode === 'kickoff') {
    const prev = Math.ceil(S.countdown); S.countdown -= dt;
    const n = Math.ceil(S.countdown);
    if (n !== prev && n > 0) say(String(n), 0.9);
    if (S.countdown <= 0) { S.mode = 'play'; say('GO!', 0.8); sfx.whistle(); }
  } else if (S.mode === 'play') {
    S.timer -= dt; updateScoreHud();
    if (CH[0].on && ctrl) $('bar').firstElementChild.style.width = (CH[0].v * 100) + '%';
    if (CH[1].on && ctrl2) $('bar2').firstElementChild.style.width = (CH[1].v * 100) + '%';
    if (S.timer <= 0) periodEnd();
  } else if (S.mode === 'half') {
    S.halfT -= dt;
    if (S.halfT <= 0) { resetPositions(1); S.mode = 'kickoff'; S.countdown = 2.2; $('msg').classList.remove('on'); sfx.whistle(); }
  } else if (S.mode === 'goal') {
    S.goalT -= dt;
    if (S.goalT <= 0) {
      if (S.timer <= 0) periodEnd();
      else { resetPositions(S.scorer === 0 ? 1 : 0); S.mode = 'kickoff'; S.countdown = 1.8; $('msg').classList.remove('on'); }
    }
  }
  updatePlayers(dt);
  updateBall(dt);
  animatePlayers(dt);
  updateCamera(dt);
  if (S.mode !== 'menu') drawRadar();
  renderer.render(scene, camera);
}

function periodEnd() {
  if (S.half === 1) {
    S.half = 2; S.timer = HALF; S.mode = 'half'; S.halfT = 4.5; S.rs = null; clearBars();
    say(`HALF TIME<small>${S.score[0]} – ${S.score[1]}</small>`, 4.5); sfx.whistle(); updateScoreHud(true);
  } else endMatch();
}
function endMatch() {
  S.mode = 'over'; clearBars(); sfx.whistle();
  $('final').textContent = `${S.score[0]} – ${S.score[1]}`;
  $('verdict').textContent = S.score[0] > S.score[1] ? (S.two ? '🏆 Blue wins!' : '🏆 You win!') : S.score[0] < S.score[1] ? (S.two ? '🏆 Red wins!' : 'Red wins — rematch?') : 'A draw';
  $('msg').classList.remove('on');
  setTimeout(() => { if (S.mode === 'over') $('end').style.display = 'flex'; }, 900);
}

// initial layout for menu backdrop
resetPositions(0);
camPos.set(0, 40, 85);
window.__game = { get ctrl2() { return ctrl2; }, S, players, ball, startMatch, keys, get ctrl() { return ctrl; } };
requestAnimationFrame(frame);
})();
