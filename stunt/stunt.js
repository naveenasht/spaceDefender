import * as THREE from 'three';
(() => {
'use strict';
const W = 960, H = 540, Z = 1.5;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const MOBILE = /[?&]mobile=1/.test(location.search) || (!/[?&]mobile=0/.test(location.search) && (matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)));
let portraitBlock = false, quality = MOBILE ? 1 : 2;     // 2 full, 1 reduced, 0 minimum
document.body.classList.toggle('mobile', MOBILE);
const fsEl = document.documentElement, canFs = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
if (MOBILE && canFs) document.body.classList.add('canfs');
function checkOrient() { portraitBlock = MOBILE && innerHeight > innerWidth; document.body.classList.toggle('portrait', portraitBlock); if (portraitBlock) for (const k in keys) keys[k] = false; }
const toggleFs = () => { try { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { const p = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl); if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } } catch (e) {} };
document.getElementById('fs').addEventListener('pointerdown', e => { e.preventDefault(); toggleFs(); });
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('isfs', !!document.fullscreenElement));
document.addEventListener('contextmenu', e => e.preventDefault());

// ---------- physics constants ----------
const WB = 56, R = 16, G = 1800, DT = 1 / 120;
const ACC = 1700, VMAX = 640, LEAN_G = 2300, LEAN_A = 2900;

// ---------- levels ----------
const THEMES = [
  { name:'Sunny Meadow',  skyT:'#5ab8ff', skyB:'#d8f1ff', far:'#9cc7e8', mid:'#6fb27a', top:'#4cb04a', fill:'#8a5a34', dark:'#6e4526', deco:'tree',  night:false },
  { name:'Desert Dunes',  skyT:'#ff9a4d', skyB:'#ffe2a8', far:'#e8a46a', mid:'#d98e55', top:'#e9c46a', fill:'#c9853f', dark:'#a56a2e', deco:'cactus',night:false },
  { name:'Frozen Peaks',  skyT:'#7fa6d8', skyB:'#eaf4ff', far:'#c5d6ea', mid:'#a9bfd8', top:'#ffffff', fill:'#8da4bd', dark:'#6f87a1', deco:'pine',  night:false },
  { name:'Midnight Forest',skyT:'#0a0f2c',skyB:'#2b3a6b', far:'#1c2850', mid:'#14203e', top:'#2f8f5a', fill:'#3a2a24', dark:'#2a1d19', deco:'pine',  night:true  },
  { name:'Volcano Rush',  skyT:'#3a0d0d', skyB:'#d9531e', far:'#6b2418', mid:'#4a1912', top:'#5b5b5b', fill:'#3b2a2a', dark:'#2a1d1d', deco:'dead',  night:true  },
  { name:'Autumn Ridge',  skyT:'#e07a3a', skyB:'#ffe0b0', far:'#c98a5a', mid:'#b8742f', top:'#c8782a', fill:'#7a4a2a', dark:'#5a3520', deco:'tree',  night:false },
  { name:'Canyon Run',    skyT:'#d9663a', skyB:'#ffd7a0', far:'#b5563a', mid:'#9c4a30', top:'#d98a52', fill:'#a8502e', dark:'#7a3820', deco:'cactus',night:false },
  { name:'Neon Night',    skyT:'#10002b', skyB:'#5a189a', far:'#3c096c', mid:'#240046', top:'#00e0b0', fill:'#1a1030', dark:'#10081f', deco:'pine',  night:true  },
  { name:'Glacier Pass',  skyT:'#5a8fd0', skyB:'#dff0ff', far:'#a8c4e6', mid:'#8fb0d6', top:'#f4fbff', fill:'#6f8fb0', dark:'#547394', deco:'pine',  night:false },
  { name:'Inferno Gauntlet',skyT:'#1a0000',skyB:'#c0280a', far:'#4a1008', mid:'#330c08', top:'#7a2a1a', fill:'#2a1414', dark:'#1a0c0c', deco:'dead',  night:true  },
];
function buildLevel(idx) {
  let x = 0, y = 0; const pts = [[-600, 0], [0, 0]], cps = [], pits = [];
  const P = (px, py) => { x = px; y = py; pts.push([x, y]); };
  const c = {
    flat: w => P(x + w, y),
    slope: (w, dy) => P(x + w, y + dy),
    hill(w, h) { const n = Math.max(2, Math.ceil(w / 14)), x0 = x, y0 = y; for (let i = 1; i <= n; i++) P(x0 + w * i / n, y0 - h * (1 - Math.cos(2 * Math.PI * i / n)) / 2); },
    dip(w, h) { c.hill(w, -h); },
    bumps(n, w, h) { w = Math.max(w, 76); h = Math.min(h, w * 0.18); for (let i = 0; i < n; i++) c.hill(w, h); },
    box(w, h) { const sw = Math.max(26, h * 1.5); P(x + sw, y - h); P(x + Math.max(w, sw + 20), y - h); P(x + Math.max(w, sw + 20) + 14, y); },
    jump(rw, rh, gap, drop) { c.flat(150); drop = Math.max(drop, 10); rh = Math.round(rw * 0.5); gap = Math.round(gap * 0.4); const lx = x, ly = y - rh; c.slope(rw, -rh); P(x + 3, ly + 420); const ex = lx + rw + gap; P(ex - 3, ly + 420); P(ex, ly + drop); pits.push({ x0: lx + rw - 10, x1: ex + 10, yMin: Math.max(ly, ly + drop) + 110, ty: Math.min(ly, ly + drop), fy: ly + 420 }); },
    cp() { cps.push(x); },
  };
  const L = [
    // 1 Meadow
    () => { c.flat(500); c.bumps(4, 70, 9); c.flat(260); c.cp(); c.hill(380, 60); c.flat(180); c.slope(260, -50); c.flat(120); c.jump(110, 36, 150, 0); c.flat(300); c.cp(); c.bumps(6, 58, 13); c.flat(200); c.box(70, 14); c.flat(160); c.hill(400, 70); c.flat(220); c.cp(); c.jump(120, 40, 180, 10); c.flat(380); },
    // 2 Desert
    () => { c.flat(400); c.hill(420, 80); c.flat(60); c.hill(440, 95); c.flat(60); c.hill(460, 110); c.flat(160); c.cp(); c.box(60, 16); c.flat(120); c.box(60, 18); c.flat(200); c.jump(130, 46, 220, 0); c.flat(260); c.cp(); c.bumps(8, 54, 15); c.flat(180); c.slope(300, -90); c.jump(120, 40, 200, 40); c.flat(300); c.cp(); c.hill(360, 110); c.dip(320, 50); c.jump(130, 50, 250, 20); c.flat(420); },
    // 3 Frozen peaks
    () => { c.flat(380); c.slope(400, -180); c.flat(120); c.slope(300, 150); c.cp(); c.flat(100); c.box(60, 20); c.box(60, 20); c.flat(140); c.slope(380, -230); c.flat(100); c.jump(140, 56, 240, 70); c.flat(260); c.cp(); c.bumps(5, 80, 22); c.flat(140); c.slope(500, 260); c.flat(120); c.cp(); c.jump(120, 40, 200, -20); c.hill(360, 90); c.jump(130, 50, 260, 0); c.flat(440); },
    // 4 Night forest
    () => { c.flat(300); c.bumps(5, 50, 14); c.jump(110, 40, 170, 0); c.flat(110); c.jump(110, 40, 190, 0); c.flat(220); c.cp(); c.box(50, 20); c.flat(80); c.box(50, 24); c.flat(140); c.hill(400, 110); c.flat(80); c.jump(120, 46, 230, 30); c.flat(200); c.cp(); c.bumps(9, 46, 18); c.flat(120); c.slope(300, -140); c.jump(130, 50, 250, 60); c.flat(180); c.cp(); c.jump(110, 42, 200, 0); c.flat(90); c.jump(110, 42, 220, 0); c.flat(440); },
    // 5 Volcano
    () => { c.flat(300); c.hill(380, 120); c.box(54, 24); c.flat(80); c.box(54, 26); c.flat(80); c.jump(130, 52, 260, 0); c.flat(180); c.cp(); c.slope(280, -160); c.bumps(5, 56, 24); c.slope(240, 190); c.jump(120, 46, 230, 40); c.flat(160); c.cp(); c.box(48, 28); c.flat(60); c.box(48, 30); c.flat(60); c.box(48, 32); c.flat(160); c.jump(140, 58, 300, 0); c.flat(140); c.cp(); c.hill(380, 130); c.jump(130, 52, 280, 20); c.flat(100); c.jump(130, 52, 300, 10); c.flat(500); },
    // 6 Autumn
    () => { c.flat(380); c.bumps(5, 64, 12); c.flat(160); c.cp(); c.hill(420, 90); c.flat(100); c.jump(120, 44, 200, 20); c.flat(220); c.box(60, 18); c.flat(100); c.box(60, 20); c.flat(160); c.cp(); c.slope(300, -110); c.jump(125, 48, 230, 30); c.flat(200); c.bumps(7, 56, 16); c.flat(180); c.cp(); c.hill(400, 100); c.jump(130, 50, 250, 0); c.flat(120); c.jump(120, 46, 220, 0); c.flat(450); },
    // 7 Canyon
    () => { c.flat(320); c.jump(120, 44, 220, 0); c.flat(120); c.jump(125, 46, 240, 20); c.flat(200); c.cp(); c.slope(260, 120); c.flat(80); c.slope(300, -170); c.box(54, 22); c.flat(100); c.box(54, 26); c.flat(160); c.cp(); c.bumps(8, 52, 17); c.flat(140); c.jump(130, 50, 270, 40); c.flat(180); c.hill(380, 120); c.cp(); c.dip(300, 60); c.jump(135, 54, 280, 10); c.flat(130); c.jump(130, 52, 290, 0); c.flat(480); },
    // 8 Neon
    () => { c.flat(300); c.bumps(6, 48, 15); c.jump(110, 42, 190, 0); c.flat(100); c.jump(110, 42, 210, 10); c.flat(100); c.jump(115, 44, 230, 20); c.flat(200); c.cp(); c.hill(360, 130); c.box(50, 26); c.flat(70); c.box(50, 28); c.flat(70); c.box(50, 30); c.flat(160); c.cp(); c.slope(280, -180); c.jump(130, 52, 280, 70); c.flat(160); c.bumps(8, 46, 20); c.flat(120); c.cp(); c.jump(120, 46, 240, 0); c.flat(80); c.jump(120, 46, 250, 0); c.flat(80); c.jump(125, 48, 270, 20); c.flat(460); },
    // 9 Glacier
    () => { c.flat(340); c.slope(420, -210); c.flat(100); c.slope(360, 190); c.cp(); c.flat(100); c.jump(125, 48, 250, 60); c.flat(220); c.slope(420, -200); c.flat(120); c.box(52, 22); c.flat(140); c.cp(); c.bumps(5, 80, 20); c.flat(140); c.slope(520, 200); c.flat(100); c.jump(130, 52, 280, -20); c.flat(200); c.cp(); c.hill(380, 130); c.jump(135, 54, 300, 0); c.flat(120); c.jump(135, 54, 300, 20); c.flat(480); },
    // 10 Inferno
    () => { c.flat(300); c.hill(420, 110); c.flat(100); c.box(50, 24); c.flat(80); c.box(50, 26); c.flat(80); c.jump(130, 52, 280, 0); c.flat(140); c.cp(); c.slope(260, -170); c.bumps(6, 56, 26); c.slope(240, 200); c.jump(130, 52, 280, 40); c.flat(120); c.jump(135, 54, 300, 0); c.flat(140); c.cp(); c.hill(340, 140); c.dip(300, 70); c.jump(140, 58, 310, 20); c.flat(110); c.box(48, 34); c.flat(60); c.box(48, 36); c.flat(140); c.cp(); c.jump(135, 54, 300, 10); c.flat(90); c.jump(135, 54, 310, 0); c.flat(90); c.jump(140, 56, 320, 0); c.flat(520); },
  ];
  L[idx](); c.cp(); c.flat(200); L[idx]();
  const finishX = x - 260; if (x < finishX + 300) c.flat(300);
  pts.push([x + 4000, y]);
  return { pts, xs: pts.map(p => p[0]), ys: pts.map(p => p[1]), cps, pits, finishX, theme: THEMES[idx], idx };
}

// ---------- state ----------
const keys = { gas:false, brake:false, left:false, right:false, nitro:false };
checkOrient(); addEventListener('resize', checkOrient); addEventListener('orientationchange', () => setTimeout(checkOrient, 120));
const SAVE = 'stuntBikeHero3D.v1';
let save = { best: [0,0,0,0,0,0,0,0,0,0] };
try { const s = JSON.parse(localStorage.getItem(SAVE)); if (s && Array.isArray(s.best)) save = s; } catch (e) {}
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) {} };
let mode = 'menu', sel = 0, t = 0, muted = false;
let lv, bike, cam, time, crashes, crashT, lastCp, rag, winInfo, shake;
let rivals = [], phase = 'countdown', cd = 3.4, finishCount = 0;
let nitro = 0.5, nitroOn = false, nitroFx = 0, nitroPickups = [];
const NITRO_MULT = 1.4;
const RIVAL_DEFS = [ { name: 'ACE', body: 0x1d6fe0, shirt: 0x9ad0ff, z: -48 }, { name: 'BOLT', body: 0x2fb344, shirt: 0xd0ffd8, z: -24 }, { name: 'DASH', body: 0x8e44ec, shirt: 0xe3ccff, z: 24 }, { name: 'FLASH', body: 0xf08a1c, shirt: 0xffe2b8, z: 48 } ];
const NL = THEMES.length;
const unlocked = i => i === 0 || save.best[i - 1] > 0;

function ground(x) {
  const xs = lv.xs, ys = lv.ys; if (x <= xs[0]) return ys[0]; if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0, hi = xs.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  const u = (x - xs[lo]) / (xs[hi] - xs[lo]); return ys[lo] + (ys[hi] - ys[lo]) * u;
}
const slopeAt = x => (ground(x + 7) - ground(x - 7)) / 14;

function newBikeState(x) {
  for (const p of lv.pits) if (x > p.x0 - 90 && x < p.x1 + 90) x = p.x1 + 110;
  const g = x0 => ground(x0), s = slopeAt(x), len = Math.hypot(1, s);
  const rx = x - WB / 2, ry = g(rx) - R - 1;
  const bike = { r: { x: rx, y: ry, px: rx, py: ry, c: false, nx: 0, ny: -1, ws: 0 },
           f: { x: rx + WB / len, y: ry + WB * s / len, px: rx + WB / len, py: ry + WB * s / len, c: false, nx: 0, ny: -1, ws: 0 },
           dead: false, flipT: 0, lean: 0, wr: 0, wf: 0 };
  if (x > 100) for (const w of [bike.r, bike.f]) w.px = w.x - 330 * DT * (1 / len);
  return bike;
}
function spawn(x) { bike = newBikeState(x); rag = null; }
function startLevel(i) {
  lv = buildLevel(i); sel = i; time = 0; crashes = 0; crashT = 0; lastCp = 0; winInfo = null; shake = 0;
  spawn(40); cam = { x: 40, y: ground(40) - 40 }; phase = 'countdown'; cd = 3.4; finishCount = 0; nitro = 0.5; nitroOn = false; nitroFx = 0; genNitros();
  rivals = RIVAL_DEFS.map((d, k) => ({ ...d, b: newBikeState(40), inp: { gas: false, brake: false, left: false, right: false }, dead: false, deadT: 0, rag: null, nitro: 1, nitroOn: false, fin: 0, finT: 0, stuckT: 0, stuckX: 0, stuckN: 0, repeat: 0, lastCrashX: -9999, skill: Math.min(1.0, 0.9 + lv.idx * 0.012) + k * 0.012 + Math.random() * 0.02 }));
  buildScene(); mode = 'play';
}

// ---------- audio ----------
let ac, eng, engGain;
function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    eng = ac.createOscillator(); eng.type = 'sawtooth';
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    engGain = ac.createGain(); engGain.gain.value = 0; eng.connect(f); f.connect(engGain); engGain.connect(ac.destination); eng.start();
  } catch (e) {}
}
function tone(f0, f1, dur, type = 'square', vol = 0.12) {
  if (!ac || muted) return;
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
function engineSound() {
  if (!eng) return;
  const sp = mode === 'play' && bike && !bike.dead ? Math.abs(bike.r.ws) * R / VMAX : 0;
  eng.frequency.setTargetAtTime(48 + sp * 120 + (keys.gas ? 25 : 0) + nitroFx * 70, ac.currentTime, 0.06);
  engGain.gain.setTargetAtTime(muted || mode !== 'play' || bike.dead ? 0 : 0.04 + sp * 0.04 + (keys.gas ? 0.02 : 0), ac.currentTime, 0.08);
}

// ---------- physics ----------
function addAcc(w, ax, ay) { w.px -= ax * DT * DT; w.py -= ay * DT * DT; }
function collide(w) {
  let best = 0, bnx = 0, bny = -1;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, sx = w.x + Math.cos(a) * R, sy = w.y + Math.sin(a) * R, d = sy - ground(sx);
    if (d > best) { best = d; const s = slopeAt(sx), l = Math.hypot(s, 1); bnx = s / l; bny = -1 / l; }
  }
  if (best <= 0) return false;
  const push = Math.min(best, 24);
  let vx = w.x - w.px, vy = w.y - w.py;
  w.x += bnx * push; w.y += bny * push;
  const vn = vx * bnx + vy * bny;
  if (vn < 0) { vx -= bnx * vn * 1.04; vy -= bny * vn * 1.04; }
  w.px = w.x - vx; w.py = w.y - vy; w.c = true; w.nx = bnx; w.ny = bny; return true;
}
function rod() {
  const r = bike.r, f = bike.f;
  for (let i = 0; i < 6; i++) {
    const dx = f.x - r.x, dy = f.y - r.y, d = Math.hypot(dx, dy) || 1, k = (d - WB) / d * 0.5;
    r.x += dx * k; r.y += dy * k; f.x -= dx * k; f.y -= dy * k;
  }
}
function frameVec() {
  const r = bike.r, f = bike.f, dx = f.x - r.x, dy = f.y - r.y, d = Math.hypot(dx, dy) || 1;
  return { ux: dx / d, uy: dy / d, mx: (r.x + f.x) / 2, my: (r.y + f.y) / 2, ang: Math.atan2(dy, dx) };
}
let vcap = VMAX;
function step(inp = keys, go = true, boost = false) {
  const cap = boost ? VMAX * NITRO_MULT : vcap;
  const r = bike.r, f = bike.f, live = !bike.dead && mode === 'play' && go;
  const gas = live && inp.gas, brake = live && inp.brake;
  const lean = live ? (inp.left ? -1 : 0) + (inp.right ? 1 : 0) : 0;
  const { ux, uy } = frameVec();
  // drive
  const fwd = r.c ? ((r.x - r.px) * -r.ny + (r.y - r.py) * r.nx) / DT : 0;
  if (r.c) {
    const tx = -r.ny, ty = r.nx;
    if (gas && fwd < cap) addAcc(r, tx * ACC * (boost ? 2.1 : 1), ty * ACC * (boost ? 2.1 : 1));
    else if (brake && fwd < 30 && fwd > -180) addAcc(r, -tx * ACC * 0.55, -ty * ACC * 0.55);
    if (!gas && !brake) { r.px += (r.x - r.px) * 0.4 * DT; r.py += (r.y - r.py) * 0.4 * DT; }
  }
  if (r.c && fwd > cap * 1.12) for (const w of [r, f]) if (w.c) { w.px += (w.x - w.px) * 2.2 * DT; w.py += (w.y - w.py) * 2.2 * DT; }
  if (brake && fwd > 30) for (const w of [r, f]) if (w.c) { w.px += (w.x - w.px) * 4.5 * DT; w.py += (w.y - w.py) * 4.5 * DT; }
  // lean (torque as opposing forces on the wheels)
  if (lean) {
    const T = (r.c || f.c) ? LEAN_G : LEAN_A, px = -uy, py = ux;   // px,py: perpendicular, "down" of the frame
    addAcc(f, px * T * lean, py * T * lean); addAcc(r, -px * T * lean, -py * T * lean);
    // lean-back means front up (-perp): so invert sign: lean=-1 => front up
  }
  // integrate
  for (const w of [r, f]) {
    const vx = (w.x - w.px) * 0.9996, vy = (w.y - w.py) * 0.9996;
    w.px = w.x; w.py = w.y; w.x += vx; w.y += vy + G * DT * DT; w.c = false;
  }
  for (let i = 0; i < 3; i++) { rod(); collide(r); collide(f); }
  rod();
  // air rotation damping
  if (!r.c && !f.c && !lean) {
    const m = frameVec(); const wx = (f.x - f.px) - (r.x - r.px), wy = (f.y - f.py) - (r.y - r.py);
    const pr = wx * -m.uy + wy * m.ux; f.px += -m.uy * pr * 0.012; f.py += m.ux * pr * 0.012; r.px -= -m.uy * pr * 0.012; r.py -= m.ux * pr * 0.012;
  }
  // wheel spin
  for (const w of [r, f]) {
    if (w.c) w.ws = (((w.x - w.px) * -w.ny + (w.y - w.py) * w.nx) / DT) / R;
    else w.ws += ((w === r && gas ? 40 : 0) - w.ws) * DT * (w === r && gas ? 3 : 0.4);
  }
  bike.wr += r.ws * DT; bike.wf += f.ws * DT;
  bike.lean += (lean - bike.lean) * Math.min(1, DT * 9);
}
function headPos() {
  const m = frameVec(), upx = m.uy, upy = -m.ux, l = bike.lean;
  return { x: m.mx + upx * 50 + m.ux * (-4 + l * 10), y: m.my + upy * 50 + m.uy * (-4 + l * 10), m, upx, upy };
}
function checkCrash() {
  if (bike.dead) return;
  const h = headPos(), m = h.m;
  const torso = { x: m.mx + h.upx * 30, y: m.my + h.upy * 30 };
  let why = '';
  if (ground(h.x) < h.y + 8) why = 'HEAD HIT';
  else if (ground(torso.x) < torso.y + 4) why = 'WIPEOUT';
  for (const p of lv.pits) if (m.mx > p.x0 && m.mx < p.x1 && m.my > p.yMin) why = 'FELL IN';
  if (h.upy > 0.35 && (bike.r.c || bike.f.c)) { bike.flipT += DT; if (bike.flipT > 0.7) why = 'UPSIDE DOWN'; } else bike.flipT = 0;
  stuckT += DT; if (stuckT > 0.5) { stuckT = 0; const d = Math.abs(m.mx - stuckX); stuckX = m.mx; stuckN = d < 4 && keys.gas ? stuckN + 1 : 0; if (stuckN >= 6) { stuckN = 0; why = 'STUCK'; } }
  if (m.mx < -30) { bike.r.x = bike.r.px = -30 - WB / 2; }
  if (why) crash(why, h);
}
function crash(why, h) {
  if (MOBILE && navigator.vibrate) navigator.vibrate(120);
  bike.dead = true; crashes++; crashT = 1.3; shake = 1; tone(140, 30, 0.35, 'sawtooth', 0.25); crash.why = why; (window.__cl = window.__cl || []).push([why, h.x | 0, h.y | 0, ground(h.x) | 0, bike.r.x | 0, bike.r.y | 0, bike.f.x | 0, bike.f.y | 0, h.m.mx | 0, h.m.my | 0, +h.m.ang.toFixed(2), Math.round(Math.hypot(bike.r.x - bike.r.px, bike.r.y - bike.r.py) / DT)]);
  const vx = (bike.r.x - bike.r.px + bike.f.x - bike.f.px) / 2 / DT, vy = (bike.r.y - bike.r.py + bike.f.y - bike.f.py) / 2 / DT;
  rag = { x: h.x, y: h.y + 6, vx: vx * 0.9 + 60, vy: vy - 180, a: 0, w: 7 + Math.random() * 4, on: false };
}
function update(dt) {
  t += dt;
  if (mode === 'play') {
    if (phase === 'countdown') { const pv = Math.ceil(cd); cd -= dt; if (Math.ceil(cd) !== pv && cd > 0) tone(440, 440, 0.15); if (cd <= 0) { phase = 'race'; tone(880, 880, 0.4); } }
    const go = phase === 'race';
    nitroOn = go && !winInfo && !bike.dead && keys.nitro && keys.gas && nitro > 0.02;
    if (nitroOn) nitro = Math.max(0, nitro - dt * 0.28); else if (go) nitro = Math.min(1, nitro + dt * 0.035);
    nitroFx += ((nitroOn ? 1 : 0) - nitroFx) * Math.min(1, dt * 6);
    if (!bike.dead && !winInfo) { const pm = frameVec(); for (const n of nitroPickups) if (!n.got && Math.abs(pm.mx - n.x) < 60 && Math.abs(pm.my - n.y) < 60) { n.got = true; nitro = Math.min(1, nitro + 0.4); tone(700, 1500, 0.25, 'sine', 0.14); } }
    let n = 0; acc += dt; while (acc >= DT && n++ < 12) { acc -= DT; step(keys, go && !winInfo, nitroOn); if (!winInfo && go) checkCrash(); for (const rv of rivals) stepRival(rv, go); }
    for (const rv of rivals) tickRival(rv, dt);
    if (go && !winInfo) time += dt;
    if (!bike.dead && !winInfo) {
      const m = frameVec(); while (lastCp < lv.cps.length && m.mx > lv.cps[lastCp]) { lastCp++; tone(660, 990, 0.18, 'square', 0.08); }
      if (m.mx > lv.finishX) win();
    }
    if (bike.dead) {
      crashT -= dt;
      if (rag) tickRag(rag, dt);
      if (crashT <= 0) { const cx = lastCp > 0 ? lv.cps[lastCp - 1] : 40; spawn(Math.max(40, cx - 170)); }
    }
    const m = frameVec(), tx = m.mx + Math.max(-120, Math.min(220, (bike.r.x - bike.r.px) / DT * 0.35)), ty = m.my - 30;
    cam.x += (tx - cam.x) * Math.min(1, dt * 4); cam.y += (ty - cam.y) * Math.min(1, dt * 3);
    shake = Math.max(0, shake - dt * 2.5);
  }
  engineSound();
}
let acc = 0, stuckT = 0, stuckX = 0, stuckN = 0;
function tickRag(rg, dt) { rg.vy += G * dt; rg.x += rg.vx * dt; rg.y += rg.vy * dt; rg.a += rg.w * dt; const g = ground(rg.x); if (rg.y > g - 6) { rg.y = g - 6; rg.vy *= -0.3; rg.vx *= 0.8; rg.w *= 0.8; } }
function racers() {
  const list = [{ name: 'YOU', me: true, x: frameVec().mx, fin: winInfo ? winInfo.place : 0, col: '#ffcc00' }];
  for (const rv of rivals) { const x = (rv.b.r.x + rv.b.f.x) / 2; list.push({ name: rv.name, x, fin: rv.fin, col: '#' + rv.body.toString(16).padStart(6, '0') }); }
  return list.sort((a, b) => (a.fin && b.fin) ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.x - a.x);
}
const ordinal = n => n + (['TH', 'ST', 'ND', 'RD'][n] || 'TH');
function win() {
  const place = ++finishCount, medal = place === 1 ? 3 : place === 2 ? 2 : place === 3 ? 1 : 0;
  const idx = lv.idx; let nb = false;
  if (place <= 3) { nb = !save.best[idx] || time < save.best[idx]; if (nb) save.best[idx] = time; }
  save.medals = save.medals || []; save.medals[idx] = Math.max(save.medals[idx] || 0, medal); persist();
  winInfo = { medal, place, nb, unlock: place <= 3 }; tone(660, 1320, 0.5, 'square', 0.12); mode = 'play';
}

function genNitros() {
  nitroPickups = [];
  for (let x = 520; x < lv.finishX - 250; x += 640) { if (lv.pits.some(p => x > p.x0 - 160 && x < p.x1 + 160)) continue; nitroPickups.push({ x, y: ground(x) - 36, got: false }); }
  for (const p of lv.pits) nitroPickups.push({ x: (p.x0 + p.x1) / 2, y: Math.min(ground(p.x0), ground(p.x1)) - 95, got: false });
}
// ---------- rivals ----------
function stepRival(rv, go) {
  const sv = bike; bike = rv.b;
  if (!rv.dead) {
    const r = bike.r, a = frameVec().ang, vx = (r.x - r.px) / DT, air = !r.c && !bike.f.c, i = rv.inp, mx = frameVec().mx;
    const gap = (sv.r.x + sv.f.x) / 2 - mx;
    const tgt = VMAX * (rv.skill + Math.max(-0.05, Math.min(0.07, gap / 3000)));
    rv.nitroOn = go && !rv.fin && !air && rv.nitro > 0.03 && gap > 250;
    if (rv.nitroOn) rv.nitro = Math.max(0, rv.nitro - DT * 0.28); else rv.nitro = Math.min(1, rv.nitro + DT * 0.05);
    i.gas = !rv.fin && vx < tgt * (rv.nitroOn ? NITRO_MULT : 1); i.brake = false;
    i.left = (air ? a > 0.35 : a > 0.6); i.right = (air ? a < -0.35 : a < -0.6);
    vcap = gap > 500 ? VMAX * 1.07 : VMAX; step(i, go, rv.nitroOn); vcap = VMAX;
    // crash check
    const h = headPos(), m = h.m; let why = '';
    if (ground(h.x) < h.y + 8) why = 1; else if (ground(m.mx + h.upx * 30) < m.my + h.upy * 30 + 4) why = 1;
    for (const p of lv.pits) if (m.mx > p.x0 && m.mx < p.x1 && m.my > p.yMin) why = 1;
    if (h.upy > 0.35 && (bike.r.c || bike.f.c)) { bike.flipT += DT; if (bike.flipT > 0.7) why = 1; } else bike.flipT = 0;
    if (go && !rv.fin) { rv.stuckT += DT; if (rv.stuckT > 0.5) { rv.stuckT = 0; const d = Math.abs(m.mx - rv.stuckX); rv.stuckX = m.mx; rv.stuckN = d < 4 ? rv.stuckN + 1 : 0; if (rv.stuckN >= 5) { rv.stuckN = 0; why = 1; } } }
    if (m.mx < -30) { bike.r.x = bike.r.px = -30 - WB / 2; }
    if (!rv.fin && m.mx > lv.finishX) { rv.fin = ++finishCount; rv.finT = time; }
    if (why && !rv.fin) {
      rv.dead = true; rv.deadT = 1.1; rv.crashX = m.mx;
      const cvx = (bike.r.x - bike.r.px + bike.f.x - bike.f.px) / 2 / DT, cvy = (bike.r.y - bike.r.py + bike.f.y - bike.f.py) / 2 / DT;
      rv.rag = { x: h.x, y: h.y + 6, vx: cvx * 0.9 + 60, vy: cvy - 180, a: 0, w: 7 + Math.random() * 4 };
    }
  } else step(rv.inp, false);
  bike = sv;
}
function tickRival(rv, dt) {
  if (!rv.dead) return;
  rv.deadT -= dt; if (rv.rag) tickRag(rv.rag, dt);
  if (rv.deadT <= 0) {
    rv.repeat = Math.abs(rv.crashX - rv.lastCrashX) < 400 ? rv.repeat + 1 : 0; rv.lastCrashX = rv.crashX;
    rv.b = newBikeState(Math.max(40, rv.crashX - 160 + rv.repeat * 140)); rv.dead = false; rv.rag = null; rv.stuckN = 0;
  }
}

// ---------- input ----------
const km = { ArrowUp:'gas', w:'gas', W:'gas', ArrowDown:'brake', s:'brake', S:'brake', ArrowLeft:'left', a:'left', A:'left', ArrowRight:'right', d:'right', D:'right', Shift:'nitro', ' ':'nitro', x:'nitro', X:'nitro', n:'nitro', N:'nitro' };
function menuStart() { if (unlocked(sel)) startLevel(sel); }
addEventListener('keydown', e => {
  audioInit();
  if (e.key === 'm' || e.key === 'M') { muted = !muted; return; }
  if (mode === 'menu') {
    if (e.key === 'ArrowLeft' || e.key === 'a') sel = (sel + NL - 1) % NL;
    else if (e.key === 'ArrowRight' || e.key === 'd') sel = (sel + 1) % NL;
    else if (e.key === 'Enter' || e.key === ' ') menuStart();
    else if (/^[1-9]$/.test(e.key)) { sel = +e.key - 1; menuStart(); }
    e.preventDefault(); return;
  }
  if (e.key === 'Escape') { mode = 'menu'; return; }
  if (e.key === 'r' || e.key === 'R') { startLevel(lv.idx); return; }
  if (winInfo && (e.key === 'Enter' || e.key === ' ')) { if (lv.idx < NL - 1 && winInfo.unlock) startLevel(lv.idx + 1); else mode = 'menu'; e.preventDefault(); return; }
  const k = km[e.key]; if (k) { keys[k] = true; e.preventDefault(); }
});
addEventListener('keyup', e => { const k = km[e.key]; if (k) keys[k] = false; });
const cardRect = i => ({ x: 60 + (i % 5) * 172, y: 150 + Math.floor(i / 5) * 160, w: 152, h: 142 });
function canvasPt(e) { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height }; }
cv.addEventListener('pointerdown', e => {
  audioInit(); const p = canvasPt(e);
  if (mode === 'menu') { for (let i = 0; i < NL; i++) { const c = cardRect(i); if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) { sel = i; menuStart(); } } return; }
  if (winInfo) { if (p.x < W / 2) startLevel(lv.idx); else if (lv.idx < NL - 1 && winInfo.unlock) startLevel(lv.idx + 1); else mode = 'menu'; }
  else if (p.x > W - 90 && p.y < 60) mode = 'menu';
});
document.querySelectorAll('.btn').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); keys[k] = true; b.classList.add('on'); });
  const off = e => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
});

// ---------- drawing ----------
const hash = n => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
let noScale = false;
const txt = (s, x, y, size, col = '#fff', align = 'left') => {
  if (MOBILE && size < 40 && !noScale) size = Math.round(size * 1.22);
  ctx.font = `bold ${size}px 'Courier New', monospace`; ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(s, x + 2, y + 2); ctx.fillStyle = col; ctx.fillText(s, x, y);
};
const fmt = s => { const m = Math.floor(s / 60); return m + ':' + (s % 60).toFixed(2).padStart(5, '0'); };
// ---------- 3D scene ----------
const glCanvas = document.getElementById('gl'), stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
function resize() { const w = stage.clientWidth || W; renderer.setPixelRatio(Math.min([1, 1.5, 2][quality], window.devicePixelRatio || 1)); renderer.setSize(w, Math.round(w * 9 / 16), false); }
addEventListener('resize', resize); resize();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, 5, 7000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x667788, 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -360, right: 360, top: 300, bottom: -300, near: 10, far: 1400 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const TW = 70; // half width of the track
const col = c => new THREE.Color(c);
const mix = (a, b, k) => col(a).lerp(col(b), k);
let levelGroup = null, bikeG = null, ragG = null, cpMats = [], skyBodies = null, stars = null;
let B = {};   // player's bike parts

function gSmooth(x) {
  for (const p of lv.pits) if (x >= p.x0 && x <= p.x1) { const a = ground(p.x0), b = ground(p.x1), u = (x - p.x0) / (p.x1 - p.x0); return a + (b - a) * u; }
  return ground(x);
}
const FRONT = [[70, 0], [140, -30], [300, -110], [520, -200]], BACK = [[-70, 0], [-260, -14], [-720, -70], [-1600, -70]];
function offAt(z) { const rows = z >= 0 ? FRONT : BACK, a = Math.abs(z); if (a <= 70) return 0;
  for (let i = 1; i < rows.length; i++) { const r0 = rows[i - 1], r1 = rows[i], z0 = Math.abs(r0[0]), z1 = Math.abs(r1[0]); if (a <= z1) return r0[1] + (r1[1] - r0[1]) * (a - z0) / (z1 - z0); }
  return rows[rows.length - 1][1]; }
const landY = (x, z) => z >= 0 ? -(gSmooth(x) + 6) + offAt(z) : -(gSmooth(x) - 6 + offAt(z));   // three-space y (up)

function gradTex(top, bot) { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function checkerTex() { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#111'; g.fillRect(i * 8, j * 8, 8, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function signTex(text, bg, fg) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 96); g.fillStyle = fg; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

function stripGeo(xs, rows, yFn, cFn) {   // rows: z values; yFn(x, zi)->y ; cFn(x, zi)->Color
  const pos = [], cols = [], idx = [], nr = rows.length;
  xs.forEach((x, i) => rows.forEach((z, j) => { pos.push(x, yFn(x, j), z); const c = cFn(x, j); cols.push(c.r, c.g, c.b); }));
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < nr - 1; j++) {
    const a = i * nr + j, b = (i + 1) * nr + j, c = i * nr + j + 1, d = (i + 1) * nr + j + 1; idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function limb(r, color) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.7 })); m.castShadow = true; return m; }
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function setLimb(m, ax, ay, az, bx, by, bz) { _a.set(ax, ay, az); _b.set(bx, by, bz); _d.subVectors(_b, _a); const len = _d.length() || 0.001; m.position.copy(_a).addScaledVector(_d, 0.5); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(_up, _d.normalize()); }
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.2 }, o));
function box(w, h, d, m, x, y, z, parent) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; }

function makeBike(bodyCol = 0xe63946, shirtCol = 0xffb703, helmCol = 0xe63946) {
  const P = {}, g = new THREE.Group(), body = std(bodyCol), dark = std(0x23262d), grey = std(0xaab2bd, { metalness: 0.7, roughness: 0.3 });
  const wheel = () => { const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 4, 4, 10, 24), std(0x15151a, { roughness: 0.9, metalness: 0 })); tyre.castShadow = true; w.add(tyre);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R - 5, R - 5, 3, 20), std(0xc9ced6, { metalness: 0.8 })); rim.rotation.x = Math.PI / 2; w.add(rim);
    for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(2 * (R - 5), 1.6, 5), std(0x555b66)); s.rotation.z = k * Math.PI / 3; w.add(s); }
    return w; };
  P.wr = wheel(); P.wr.position.set(-WB / 2, 0, 0); P.wf = wheel(); P.wf.position.set(WB / 2, 0, 0); g.add(P.wr, P.wf);
  box(30, 11, 12, body, -2, 16, 0, g); box(22, 11, 13, body, 7, 25, 0, g).rotation.z = -0.15; box(26, 5, 11, dark, -15, 24, 0, g);
  box(14, 13, 14, dark, -2, 7, 0, g);
  for (const s of [-1, 1]) { box(24, 3.5, 3.5, grey, -17, 3, s * 6, g);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 44, 8), grey); f.position.set(22.5, 20, s * 6); f.rotation.z = 0.25; f.castShadow = true; g.add(f); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 34, 8), dark); bar.rotation.x = Math.PI / 2; bar.position.set(17, 42, 0); g.add(bar);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10), std(0xfff6c0, { emissive: 0xfff2a0, emissiveIntensity: 0.6 })); hl.position.set(25, 34, 0); g.add(hl);
  const fend = box(22, 2, 11, body, 28, 24, 0, g); fend.rotation.z = -0.2;
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.2, 28, 10), grey); ex.rotation.z = Math.PI / 2 + 0.1; ex.position.set(-22, 10, -9); g.add(ex);
  P.flame = new THREE.Group(); const fm1 = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, fog: false }), fm2 = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, fog: false });
  const fo = new THREE.Mesh(new THREE.ConeGeometry(5, 34, 10), fm1), fi = new THREE.Mesh(new THREE.ConeGeometry(2.5, 20, 8), fm2); fo.rotation.z = fi.rotation.z = Math.PI / 2; fo.position.x = -17; fi.position.x = -10; P.flame.add(fo, fi); P.flame.position.set(-36, 10, -9); P.flame.visible = false; g.add(P.flame);
  // rider
  const rider = new THREE.Group(); g.add(rider); P.rider = rider;
  const cj = 0x1d3557, cs = shirtCol, ca = 0xffd166;
  P.legs = [-1, 1].map(s => ({ s, up: limb(3.6, cj), lo: limb(3.2, cj) })); P.legs.forEach(l => rider.add(l.up, l.lo));
  P.torso = limb(6, cs); P.arms = [-1, 1].map(s => ({ s, up: limb(2.8, ca), lo: limb(2.5, ca) })); P.arms.forEach(a => rider.add(a.up, a.lo)); rider.add(P.torso);
  P.head = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), std(helmCol, { roughness: 0.3 })); P.head.castShadow = true; rider.add(P.head);
  P.visor = box(6, 5, 11, std(0x111111, { roughness: 0.2 }), 0, 0, 0, rider);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, P };
}
function poseRider(P, l) {
  const hip = [-8 + l * 3, 30], knee = [8, 29], foot = [2, 13], sh = [4 + l * 9, 60], hand = [17, 43], el = [(sh[0] + hand[0]) / 2 + 2, (sh[1] + hand[1]) / 2 - 8];
  P.legs.forEach(L => { const z = L.s * 6; setLimb(L.up, hip[0], hip[1], z, knee[0], knee[1], z * 1.1); setLimb(L.lo, knee[0], knee[1], z * 1.1, foot[0], foot[1], z * 1.25); });
  setLimb(P.torso, hip[0], hip[1], 0, sh[0], sh[1], 0);
  P.arms.forEach(A => { const z = A.s * 11; setLimb(A.up, sh[0], sh[1] - 2, A.s * 6, el[0], el[1], z); setLimb(A.lo, el[0], el[1], z, hand[0], hand[1], A.s * 14); });
  P.head.position.set(sh[0] + 5, sh[1] + 11, 0); P.visor.position.set(sh[0] + 11, sh[1] + 10, 0);
}
function makeRagdoll() {
  const g = new THREE.Group(); const mk = (r, c, a, b) => { const m = limb(r, c); setLimb(m, ...a, ...b); g.add(m); };
  mk(6, 0xffb703, [0, 4, 0], [0, -20, 0]); mk(3.6, 0x1d3557, [0, -20, 0], [-10, -38, 4]); mk(3.6, 0x1d3557, [0, -20, 0], [12, -36, -4]);
  mk(2.8, 0xffd166, [0, -2, 6], [-16, -12, 8]); mk(2.8, 0xffd166, [0, -2, -6], [16, 6, -8]);
  const h = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 10), std(0xe63946)); h.position.set(0, 12, 0); g.add(h); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}

function disposeGroup(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); }
function buildScene() {
  if (levelGroup) { scene.remove(levelGroup); disposeGroup(levelGroup); }
  const th = lv.theme, grp = new THREE.Group(); levelGroup = grp; scene.add(grp);
  scene.background = gradTex(th.skyT, th.skyB); scene.fog = new THREE.Fog(th.skyB, 700, 3200);
  hemi.color.set(th.night ? 0x7788cc : 0xffffff); hemi.groundColor.set(th.night ? 0x222233 : 0x778899); hemi.intensity = th.night ? 0.75 : 1.05;
  sun.color.set(th.night ? (th.name === 'Volcano Rush' ? 0xff8a4a : 0x8fa0ff) : 0xfff0d8); sun.intensity = th.night ? 1.0 : 1.6;
  const xEnd = lv.finishX + 1500, set = new Set(); for (const x of lv.xs) if (x > -600 && x < xEnd) set.add(x);
  for (let x = -600; x <= xEnd; x += 10) set.add(x); const xs = [...set].sort((a, b) => a - b);
  const stripe = x => (Math.floor(x / 70) % 2 ? 0.93 : 1.04);
  const topC = col(th.top), fillC = col(th.fill), darkC = col(th.dark), landC = mix(th.mid, th.top, 0.35);
  // track surface (the part you ride on)
  const track = new THREE.Mesh(stripGeo(xs, [-TW, TW], x => -ground(x), x => topC.clone().multiplyScalar(stripe(x))), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  track.receiveShadow = true; grp.add(track);
  // landscape either side
  const landMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const lx = xs.filter((_, i) => i % 2 === 0 || true);
  const front = new THREE.Mesh(stripGeo(lx, FRONT.map(r => r[0]), (x, j) => landY(x, FRONT[j][0]), (x, j) => landC.clone().multiplyScalar((j ? 0.9 : 1) * stripe(x))), landMat);
  const back = new THREE.Mesh(stripGeo(lx, BACK.map(r => r[0]).reverse(), (x, j) => landY(x, BACK[BACK.length - 1 - j][0]), (x, j) => landC.clone().multiplyScalar(0.92 * stripe(x))), landMat);
  front.receiveShadow = back.receiveShadow = true; grp.add(front, back);
  // curb walls between track and land (also form the trench walls at pits)
  for (const s of [-1, 1]) {
    const pos = [], cols = [], idx = []; const c1 = fillC, c2 = darkC;
    xs.forEach((x, i) => { const yt = -ground(x), yl = landY(x, s * 71); pos.push(x, yt, s * TW, x, yl, s * TW); cols.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.receiveShadow = true; grp.add(m);
  }
  // pit floors (and lava)
  for (const p of lv.pits) { const w = p.x1 - p.x0, pm = new THREE.Mesh(new THREE.PlaneGeometry(w, TW * 2), new THREE.MeshBasicMaterial({ color: th.name === 'Volcano Rush' ? 0xff5a1a : 0x06060b })); pm.rotation.x = -Math.PI / 2; pm.position.set((p.x0 + p.x1) / 2, -p.fy + 2, 0); grp.add(pm); }
  // roadside posts
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 22, 5), new THREE.MeshLambertMaterial({ color: 0xffd23f }), 400), d = new THREE.Object3D(); let pc = 0;
  for (let x = 60; x < lv.finishX + 600 && pc < 398; x += 120) { if (lv.pits.some(p => x > p.x0 - 20 && x < p.x1 + 20)) continue; for (const s of [-1, 1]) { d.position.set(x, -ground(x) + 11, s * (TW + 4)); d.updateMatrix(); post.setMatrixAt(pc++, d.matrix); } }
  post.count = pc; post.castShadow = true; grp.add(post);
  // scenery
  const items = [];
  for (let i = -4; i * 140 < xEnd; i++) for (const side of [-1, 1]) {
    const h1 = hash(i * 2 + (side > 0 ? 1 : 0) + lv.idx * 500); if (h1 < (side < 0 ? (MOBILE ? 0.4 : 0.12) : 0.88)) continue;
    const x = i * 140 + hash(i * 7 + side + lv.idx) * 110, z = side < 0 ? -(95 + hash(i * 5 + side) * 520) : (150 + hash(i * 3 + 9) * 150);
    items.push({ x, z, s: 0.8 + hash(i * 11 + side) * 0.9, y: landY(x, z) });
  }
  const parts = DECO[th.deco](th), n = items.length;
  for (const p of parts) { const im = new THREE.InstancedMesh(p.geo, p.mat, n); items.forEach((it, k) => { d.position.set(it.x + p.pos[0] * it.s, it.y + p.pos[1] * it.s, it.z + p.pos[2] * it.s); d.rotation.set(0, 0, 0); if (p.rot) d.rotation.set(...p.rot); d.scale.setScalar(it.s * (p.sc || 1)); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }); im.castShadow = true; im.receiveShadow = true; grp.add(im); }
  d.rotation.set(0, 0, 0);
  // mountains
  const mm = new THREE.MeshLambertMaterial({ color: th.far, flatShading: true });
  for (let i = -2; i * 520 < xEnd; i++) { const hv = hash(i * 13 + lv.idx * 7), x = i * 520 + hv * 300, r = 320 + hash(i * 3) * 360, hgt = 380 + hash(i * 5 + 2) * 620;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 6 + (i & 1)), mm); cone.position.set(x, -gSmooth(Math.max(-500, x)) - 190 + hgt / 2, -1500 - hash(i * 17) * 800); cone.rotation.y = hv * 6; grp.add(cone);
    if (th.name === 'Frozen Peaks') { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, hgt * 0.32, 6), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })); cap.position.set(x, cone.position.y + hgt * 0.34, cone.position.z); cap.rotation.y = cone.rotation.y; grp.add(cap); } }
  // checkpoints + finish
  cpMats = [];
  const poleM = new THREE.MeshLambertMaterial({ color: 0xdddddd });
  const gate = (x, bannerMat) => { const y0 = -ground(x); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 130, 8), poleM); p.position.set(x, y0 + 65, s * (TW + 2)); p.castShadow = true; grp.add(p); }
    const ban = new THREE.Mesh(new THREE.BoxGeometry(6, 26, TW * 2 + 4), bannerMat); ban.position.set(x, y0 + 120, 0); ban.castShadow = true; grp.add(ban); };
  lv.cps.forEach(x => { const m = new THREE.MeshLambertMaterial({ color: 0xffd23f }); cpMats.push(m); gate(x, m); });
  const ft = checkerTex(); ft.wrapS = THREE.RepeatWrapping; gate(lv.finishX, new THREE.MeshLambertMaterial({ map: ft }));
  // start sign
  const sg = new THREE.Mesh(new THREE.BoxGeometry(4, 60, 90), new THREE.MeshLambertMaterial({ map: signTex('GO ►', '#c28a52', '#3a2410') })); sg.position.set(110, -ground(110) + 40, -TW - 16); grp.add(sg);
  // nitro canisters
  pickG = new THREE.Group(); grp.add(pickG);
  const cm = new THREE.MeshStandardMaterial({ color: 0x2fa8ff, emissive: 0x2fa8ff, emissiveIntensity: 0.9, roughness: 0.3 }), rm = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.55, fog: false });
  nitroPickups.forEach(n => { const o = new THREE.Group(); const can = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 24, 14), cm); const cap = new THREE.Mesh(new THREE.CylinderGeometry(4, 7, 5, 14), std(0xdddddd)); cap.position.y = 14; const ring = new THREE.Mesh(new THREE.TorusGeometry(20, 1.8, 8, 28), rm);
    o.add(can, cap, ring); o.position.set(n.x, -n.y, 0); o.rotation.z = 0.5; n.mesh = o; n.ring = ring; pickG.add(o); });
  // sun/moon + stars follow the camera
  if (skyBodies) { scene.remove(skyBodies); skyBodies.traverse(o => o.geometry && o.geometry.dispose()); }
  skyBodies = new THREE.Group(); const disc = new THREE.Mesh(new THREE.SphereGeometry(150, 20, 14), new THREE.MeshBasicMaterial({ color: th.night ? (th.name === 'Volcano Rush' ? 0xffb347 : 0xf4f1d0) : 0xfff3b0, fog: false })); disc.position.set(900, 1100, -4500); skyBodies.add(disc);
  if (th.night) { const sp = [], r = () => (Math.random() - 0.5); for (let i = 0; i < 400; i++) { const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.0; sp.push(Math.cos(a) * Math.cos(e) * 5000, Math.sin(e) * 4000 - 300, -Math.abs(Math.sin(a)) * Math.cos(e) * 5000 - 800); void r; }
    const sg2 = new THREE.BufferGeometry(); sg2.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); skyBodies.add(new THREE.Points(sg2, new THREE.PointsMaterial({ color: 0xffffff, size: 7, sizeAttenuation: false, fog: false }))); }
  scene.add(skyBodies);
  // bike + rider
  if (bikeG) { scene.remove(bikeG); disposeGroup(bikeG); } rivalG.forEach(o => { scene.remove(o.g, o.rag); disposeGroup(o.g); disposeGroup(o.rag); }); rivalG = []; if (ragG) { scene.remove(ragG); disposeGroup(ragG); ragG = null; }
  const mbk = makeBike(); bikeG = mbk.g; B = mbk.P; scene.add(bikeG);
  rivalG = rivals.map(rv => { const o = makeBike(rv.body, rv.shirt, rv.body), rg = makeRagdoll(); rg.visible = false; scene.add(o.g, rg); return { g: o.g, P: o.P, rag: rg }; }); ragG = makeRagdoll(); ragG.visible = false; scene.add(ragG);
  camSnap = true;
}
const DECO = {
  tree: () => [ { geo: new THREE.CylinderGeometry(4, 6, 50, 8), mat: new THREE.MeshLambertMaterial({ color: 0x6b4423 }), pos: [0, 25, 0] },
                { geo: new THREE.IcosahedronGeometry(30, 1), mat: new THREE.MeshLambertMaterial({ color: 0x2f9e44, flatShading: true }), pos: [0, 70, 0] },
                { geo: new THREE.IcosahedronGeometry(20, 1), mat: new THREE.MeshLambertMaterial({ color: 0x3bb356, flatShading: true }), pos: [14, 52, 6] } ],
  cactus: () => { const m = new THREE.MeshLambertMaterial({ color: 0x3c8d4f }); return [ { geo: new THREE.CapsuleGeometry(7, 70, 4, 10), mat: m, pos: [0, 45, 0] },
                { geo: new THREE.CapsuleGeometry(4.5, 24, 4, 8), mat: m, pos: [-20, 55, 0] }, { geo: new THREE.CapsuleGeometry(4.5, 20, 4, 8), mat: m, pos: [18, 42, 0] } ]; },
  pine: th => [ { geo: new THREE.CylinderGeometry(3, 4, 24, 8), mat: new THREE.MeshLambertMaterial({ color: 0x4a3322 }), pos: [0, 12, 0] },
                { geo: new THREE.ConeGeometry(30, 50, 9), mat: new THREE.MeshLambertMaterial({ color: th.night ? 0x16483a : 0x2c6b4f, flatShading: true }), pos: [0, 45, 0] },
                { geo: new THREE.ConeGeometry(23, 44, 9), mat: new THREE.MeshLambertMaterial({ color: th.night ? 0x1b5a47 : 0x34805e, flatShading: true }), pos: [0, 75, 0] },
                { geo: new THREE.ConeGeometry(15, 36, 9), mat: new THREE.MeshLambertMaterial({ color: th.night ? 0x226b54 : 0xffffff, flatShading: true }), pos: [0, 100, 0] } ],
  dead: () => { const m = new THREE.MeshLambertMaterial({ color: 0x1b1212 }); return [ { geo: new THREE.CylinderGeometry(3, 5, 70, 6), mat: m, pos: [0, 35, 0] },
                { geo: new THREE.CylinderGeometry(1.8, 2.6, 40, 6), mat: m, pos: [12, 62, 0], rot: [0, 0, -0.9] }, { geo: new THREE.CylinderGeometry(1.6, 2.4, 34, 6), mat: m, pos: [-11, 50, 0], rot: [0, 0, 0.9] },
                { geo: new THREE.DodecahedronGeometry(16, 0), mat: new THREE.MeshLambertMaterial({ color: 0x4a3030, flatShading: true }), pos: [30, 8, 10] } ]; },
};

let rivalG = [], camSnap = true, pickG = null; const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function render3d() {
  const m = frameVec();
  bikeG.position.set(m.mx, -m.my, 0); bikeG.rotation.z = -m.ang;
  B.flame.visible = nitroFx > 0.15; if (B.flame.visible) { const fl = 0.8 + Math.random() * 0.6; B.flame.scale.set(fl * (0.6 + nitroFx), 1 + Math.random() * 0.3, 1 + Math.random() * 0.3); }
  for (const n of nitroPickups) if (n.mesh) { n.mesh.visible = !n.got; n.mesh.rotation.y = t * 2.2; n.ring.rotation.x = t * 1.3; n.mesh.position.y = -n.y + Math.sin(t * 3 + n.x) * 4; }
  B.wr.rotation.z = -bike.wr; B.wf.rotation.z = -bike.wf; B.rider.visible = !bike.dead; if (!bike.dead) poseRider(B, bike.lean);
  ragG.visible = !!rag; if (rag) { ragG.position.set(rag.x, -rag.y, 0); ragG.rotation.z = -rag.a; }
  rivals.forEach((rv, k) => { const o = rivalG[k]; if (!o) return; const sv = bike; bike = rv.b; const fm = frameVec(); bike = sv; const b2 = rv.b;
    o.g.position.set(fm.mx, -fm.my, rv.z); o.g.rotation.z = -fm.ang; o.P.flame.visible = rv.nitroOn; if (rv.nitroOn) o.P.flame.scale.set(0.8 + Math.random() * 0.6, 1, 1); o.P.wr.rotation.z = -b2.wr; o.P.wf.rotation.z = -b2.wf; o.P.rider.visible = !rv.dead; if (!rv.dead) poseRider(o.P, b2.lean);
    o.rag.visible = !!(rv.dead && rv.rag); if (rv.rag) { o.rag.position.set(rv.rag.x, -rv.rag.y, rv.z); o.rag.rotation.z = -rv.rag.a; } });
  cpMats.forEach((mt, i) => mt.color.set(i < lastCp ? 0x5cd65c : 0xffd23f));
  const sp = Math.min(1, Math.abs(bike.r.ws) * R / VMAX);
  const tx = cam.x + 95, ty = -cam.y + 12, wantP = new THREE.Vector3(cam.x - 30, ty + 125, 335), wantL = new THREE.Vector3(tx, ty, 0);
  if (camSnap) { camPos.copy(wantP); camLook.copy(wantL); camSnap = false; } else { camPos.lerp(wantP, 0.25); camLook.lerp(wantL, 0.25); }
  camera.position.copy(camPos); if (nitroFx > 0.2) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 2.5 * nitroFx, (Math.random() - 0.5) * 2 * nitroFx, 0)); if (shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake * 9, (Math.random() - 0.5) * shake * 7, 0));
  camera.lookAt(camLook); camera.fov = 48 + sp * 7 + nitroFx * 9; camera.updateProjectionMatrix();
  sun.position.set(m.mx - 160, -m.my + 380, 230); sun.target.position.set(m.mx, -m.my, 0); sun.target.updateMatrixWorld();
  skyBodies.position.set(camera.position.x, 0, 0);
  renderer.render(scene, camera);
}

function hud() {
  const rk = racers(), myPlace = rk.findIndex(r => r.me) + 1;
  txt(lv.theme.name.toUpperCase() + `  (${lv.idx + 1}/${NL})`, 20, 32, 20);
  txt(fmt(time), 20, 62, 30, winInfo ? '#7dff7d' : '#fff');
  txt(`CRASHES ${crashes}`, 20, 88, 16, '#ffb4b4');
  txt(String(myPlace), 20, 168, 84, myPlace === 1 ? '#ffd23f' : '#fff'); txt(ordinal(myPlace).replace(/^\d+/, '') + ' / ' + rk.length, 20 + String(myPlace).length * 50 + 6, 168, 24, '#fff');
  // nitro meter
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.roundRect(20, 186, 170, 20, 6); ctx.fill();
  ctx.fillStyle = nitroOn ? '#9fe4ff' : nitro > 0.25 ? '#2fa8ff' : '#ff8a3d'; ctx.beginPath(); ctx.roundRect(23, 189, 164 * nitro, 14, 4); ctx.fill();
  txt('NITRO', 24, 224, 14, '#9fe4ff'); txt(MOBILE ? 'tap NITRO' : 'SHIFT / SPACE', 100, 224, 12, '#cfe');
  if (nitroFx > 0.2) { ctx.strokeStyle = `rgba(200,235,255,${0.5 * nitroFx})`; ctx.lineWidth = 2; for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, r0 = 260 + Math.random() * 180; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.6); ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 90), H / 2 + Math.sin(a) * (r0 + 90) * 0.6); ctx.stroke(); } }
  // progress bar with rivals
  const m = frameVec(), bx = W / 2 - 160, by = 18, pf = x => Math.max(0, Math.min(1, x / lv.finishX));
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(bx, by, 320, 10); ctx.fillStyle = '#fff'; lv.cps.forEach(x => ctx.fillRect(bx + 320 * x / lv.finishX - 1, by - 3, 3, 16));
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx, by, 320 * pf(m.mx), 10);
  for (const r of rk) { if (r.me) continue; ctx.fillStyle = r.col; ctx.beginPath(); ctx.arc(bx + 320 * pf(r.x), by + 5, 6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx + 320 * pf(m.mx), by + 5, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.arc(bx + 320 * pf(m.mx), by + 5, 6, 0, 7); ctx.fill();
  txt('MENU', W - 20, 32, 18, '#cfe', 'right');
  // standings
  ctx.fillStyle = 'rgba(0,0,0,.4)'; const pw = MOBILE ? 150 : 134, ph = MOBILE ? 26 : 22; ctx.beginPath(); ctx.roundRect(W - pw - 16, 48, pw, 12 + rk.length * ph, 8); ctx.fill();
  rk.forEach((r, i) => { ctx.fillStyle = r.col; ctx.fillRect(W - pw - 6, 62 + i * ph, 10, 10); txt(`${i + 1}. ${r.name}`, W - pw + 10, 72 + i * ph, 16, r.me ? '#ffd23f' : '#fff'); });
  if (bike.dead) { txt(crash.why || 'CRASHED', W / 2, H * 0.3, 64, '#ff6b6b', 'center'); }
  if (phase === 'countdown') { const c = Math.ceil(cd - 0.4); txt(c > 0 ? String(c) : 'GO!', W / 2, H * 0.4, 130, c > 0 ? '#fff' : '#7dff7d', 'center'); txt(MOBILE ? 'Beat 4 rivals to the flag!   Hold GAS to rev' : 'Beat 4 rivals to the flag!   Hold ↑ to rev', W / 2, H * 0.52, 22, '#fff', 'center'); }
  else if (phase === 'race' && time < 1.2) txt('GO!', W / 2, H * 0.4, 130, '#7dff7d', 'center');
  else if (mode === 'play' && !winInfo && time < 5 && !bike.dead) txt(MOBILE ? 'GAS go · ↶ ↷ lean · ⚡ boost' : '↑ gas   ↓ brake   ← → lean   SHIFT nitro   R restart', W / 2, MOBILE ? 78 : H - 28, 18, '#fff', 'center');
  if (winInfo) {
    ctx.fillStyle = 'rgba(8,10,28,.72)'; ctx.fillRect(0, 0, W, H);
    txt('RACE FINISHED', W / 2, 90, 44, '#fff', 'center');
    txt(ordinal(winInfo.place) + ' PLACE', W / 2, 180, 84, winInfo.place === 1 ? '#ffd23f' : winInfo.place <= 3 ? '#c0d0ff' : '#fff', 'center');
    txt(['', '🥉 BRONZE', '🥈 SILVER', '🥇 GOLD'][winInfo.medal] || '', W / 2, 235, 34, '#fff', 'center');
    txt(`Time ${fmt(time)}   Crashes ${crashes}${winInfo.nb ? '   NEW BEST!' : ''}`, W / 2, 275, 22, '#cfe', 'center');
    rk.forEach((r, i) => txt(`${i + 1}. ${r.name}${r.fin ? '' : '  …'}`, W / 2, 312 + i * 22, 17, r.me ? '#ffd23f' : '#cfe', 'center'));
    txt(winInfo.unlock ? (lv.idx < NL - 1 ? 'Next track unlocked!' : 'All tracks cleared!') : 'Finish top 3 to unlock the next track', W / 2, 438, 20, winInfo.unlock ? '#7dff7d' : '#ffb4b4', 'center');
    txt(MOBILE ? 'TAP LEFT: race again' : 'R / tap left: race again', W / 2 - 180, 490, 20, '#fff', 'center'); txt(lv.idx < NL - 1 && winInfo.unlock ? (MOBILE ? 'TAP RIGHT: next track' : 'ENTER / tap right: next track') : (MOBILE ? 'TAP RIGHT: menu' : 'ENTER / tap right: menu'), W / 2 + 200, 490, 20, '#fff', 'center');
  }
}
function drawMenu() { noScale = true; try { drawMenu0(); } finally { noScale = false; } }
function drawMenu0() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16213e'); g.addColorStop(1, '#e0527a'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d1226'; ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 10) ctx.lineTo(x, H - 50 - 30 * Math.sin(x * 0.01 + t * 0.4) - 15 * Math.sin(x * 0.03)); ctx.lineTo(W, H); ctx.fill();
  txt('STUNT BIKE RACE 3D', W / 2, 90, 60, '#ffd23f', 'center'); txt('Race 4 rivals to the flag — finish top 3 to unlock the next track', W / 2, 124, 20, '#fff', 'center');
  for (let i = 0; i < NL; i++) {
    const c = cardRect(i), th = THEMES[i], lock = !unlocked(i), s = i === sel;
    ctx.save(); ctx.translate(0, s ? -8 : 0);
    const cg = ctx.createLinearGradient(0, c.y, 0, c.y + c.h); cg.addColorStop(0, th.skyT); cg.addColorStop(0.65, th.skyB); cg.addColorStop(0.65, th.fill); cg.addColorStop(1, th.dark);
    ctx.fillStyle = cg; ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 14); ctx.fill(); ctx.lineWidth = s ? 5 : 2; ctx.strokeStyle = s ? '#ffd23f' : 'rgba(255,255,255,.5)'; ctx.stroke();
    if (lock) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 14); ctx.fill(); txt('🔒', c.x + c.w / 2, c.y + 78, 36, '#fff', 'center'); }
    txt(String(i + 1), c.x + 14, c.y + 36, 30, '#fff'); txt(th.name, c.x + c.w / 2, c.y + c.h - 52, 14, '#fff', 'center');
    if (!lock) { const b = save.best[i]; txt(b ? 'BEST ' + fmt(b) : 'NOT CLEARED', c.x + c.w / 2, c.y + c.h - 30, 13, '#ffe9a8', 'center'); const md = (save.medals || [])[i]; if (md) txt(['', '🥉', '🥈', '🥇'][md], c.x + c.w - 26, c.y + 34, 24, '#fff', 'center'); }
    ctx.restore();
  }
  txt(MOBILE ? 'Tap a track to race!' : '← → choose   ENTER / click to ride   1-9 quick start   M mute', W / 2, 484, 18, '#fff', 'center');
  if (Math.floor(t * 2) % 2 === 0) txt('Podium finish (top 3) unlocks the next track', W / 2, 514, 18, '#ffd23f', 'center');
}
function render() { if (mode === 'menu') drawMenu(); else { render3d(); ctx.clearRect(0, 0, W, H); hud(); } }

// ---------- loop ----------
let last = performance.now();
let qEMA = 16, qLow = 0, ncPrev = false;
function applyQuality() { resize(); if (quality === 0) { sun.castShadow = false; } }
function frame(now) {
  const raw = now - last, dt = Math.min(0.05, raw / 1000); last = now;
  if (mode === 'play' && !portraitBlock && raw < 250) { qEMA += (raw - qEMA) * 0.05; if (qEMA > 30 && ++qLow > 150 && quality > 0) { quality--; qLow = 0; qEMA = 16; applyQuality(); } else if (qEMA <= 30) qLow = 0; }
  if (!portraitBlock) update(dt);
  const nc = mode === 'menu' || !!winInfo; if (nc !== ncPrev) { ncPrev = nc; document.body.classList.toggle('noctl', nc); if (nc) for (const k in keys) keys[k] = false; }
  render(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__hero = { scene, camera, rv: () => rivals.map(r => [r.fin, r.b.r.x | 0]), get nitro() { return nitro; }, get pickups() { return nitroPickups.filter(n => n.got).length + '/' + nitroPickups.length; }, dbg: () => [camera.position.toArray().map(v=>v|0), camLook.toArray().map(v=>v|0), frameVec().mx|0, -frameVec().my|0, cam.x|0, cam.y|0], g: x => ground(x), slope: x => slopeAt(x), sim(sec, pilot) { for (let i = 0; i < sec * 60; i++) { pilot(); update(1 / 60); if (winInfo) break; } }, keys, start: i => startLevel(i), get mode() { return mode; }, get win() { return winInfo; }, get crashes() { return crashes; },
  get mx() { return bike ? frameVec().mx : 0; }, get my() { return bike ? frameVec().my : 0; }, get ang() { return bike ? frameVec().ang : 0; }, get fin() { return lv ? lv.finishX : 0; }, get dead() { return bike && bike.dead; }, get time() { return time; },
  get air() { return bike && !bike.r.c && !bike.f.c; } };
})();
