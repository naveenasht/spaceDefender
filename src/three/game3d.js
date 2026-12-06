// Space Attacker 3D — plain JavaScript + three.js.
// Playfield is the XZ plane: enemies fly in from -Z (far) toward the player at +Z.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  AMMO_BURST_AMOUNT, AMMO_PACK_AMOUNT, CHARACTERS, COINS_PER_DIFFICULTY, LASERS, LEVELS,
  OVERCHARGE_DAMAGE_MULT, OVERCHARGE_DURATION_MS, PLAYER_FIRE_COOLDOWN_MS, PLAYER_INVULN_MS,
  PLAYER_SPEED, PLAYER_START_AMMO, PLAYER_START_LIVES, POWERUP_SLOTS, SCORE, SHIELD_DURATION_MS,
} from "../config";
import {
  addCoins, getBestForLevel, getBestOverall, getCoins, getLastLoadout, isCharacterUnlocked,
  isLaserUnlocked, recordScore, saveLastLoadout, spendCoins, unlockCharacter, unlockLaser,
} from "../persistence";
import { audio } from "../audio";

const U = 20; // config pixels per world unit
const ARENA_X = 17;
const Z_MIN = -13, Z_MAX = 13;
const SPAWN_Z = -32, DESPAWN_Z = 18;
const RAPID_MS = 6000;
const HOMING_TURN = 4.5;
const $ = (id) => document.getElementById(id);

// ---------- renderer / scene ----------
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
scene.fog = new THREE.Fog(0x05070d, 45, 100);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
scene.add(new THREE.AmbientLight(0x6677aa, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-8, 20, 10);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x4d7cff, 1.2);
rim.position.set(10, 6, -14);
scene.add(rim);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.7);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let camScale = 1;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camScale = Math.max(1, Math.min(2.2, 1.6 / camera.aspect));
}
window.addEventListener("resize", resize);
resize();

// scrolling grid floor + starfield for a sense of motion
const grid = new THREE.GridHelper(160, 40, 0x1c4a66, 0x0f2438);
grid.position.y = -2;
scene.add(grid);
const STAR_N = 1400;
const starPos = new Float32Array(STAR_N * 3);
for (let i = 0; i < STAR_N; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 220;
  starPos[i * 3 + 1] = -20 + Math.random() * 70;
  starPos[i * 3 + 2] = -120 + Math.random() * 180;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe6ff, size: 0.12, fog: false })));

// ---------- particles ----------
const P_N = 900;
const pPos = new Float32Array(P_N * 3).fill(-999);
const pCol = new Float32Array(P_N * 3);
const pVel = new Float32Array(P_N * 3);
const pBase = new Float32Array(P_N * 3);
const pLife = new Float32Array(P_N);
const pMax = new Float32Array(P_N).fill(1);
let pNext = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
const pPoints = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
}));
pPoints.frustumCulled = false;
scene.add(pPoints);

function burst(x, y, z, color, count, speed) {
  const c = new THREE.Color(color);
  for (let n = 0; n < count; n++) {
    const i = pNext++ % P_N;
    const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    pVel[i * 3] = Math.cos(a) * Math.cos(b) * s;
    pVel[i * 3 + 1] = Math.sin(b) * s;
    pVel[i * 3 + 2] = Math.sin(a) * Math.cos(b) * s;
    pBase[i * 3] = c.r * 2; pBase[i * 3 + 1] = c.g * 2; pBase[i * 3 + 2] = c.b * 2;
    pMax[i] = pLife[i] = 0.4 + Math.random() * 0.5;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < P_N; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; continue; }
    pLife[i] -= dt;
    const f = Math.max(0, pLife[i] / pMax[i]);
    for (let k = 0; k < 3; k++) {
      pPos[i * 3 + k] += pVel[i * 3 + k] * dt;
      pCol[i * 3 + k] = pBase[i * 3 + k] * f;
    }
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ---------- model builders ----------
function mat(color, emissive = 0.3) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emissive, metalness: 0.4, roughness: 0.4 });
}
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}
/** Ships point toward -Z. */
function buildShip(ch) {
  const g = new THREE.Group();
  const body = mat(ch.color), edge = mat(ch.edgeColor, 0.3);
  const nose = new THREE.ConeGeometry(0.55, 2.6, 6).rotateX(-Math.PI / 2);
  if (ch.id === "vanguard") {
    g.add(mesh(new THREE.BoxGeometry(1.5, 0.7, 2.2), body));
    g.add(mesh(nose, edge, 0, 0, -1.8));
    g.add(mesh(new THREE.BoxGeometry(3.2, 0.2, 1.1), edge, 0, -0.1, 0.4));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.5, 1.6), body, -1.6, 0, 0.2));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.5, 1.6), body, 1.6, 0, 0.2));
  } else if (ch.id === "striker") {
    g.add(mesh(new THREE.ConeGeometry(0.4, 3.2, 5).rotateX(-Math.PI / 2), body, 0, 0, -0.4));
    const wing = new THREE.BoxGeometry(2.2, 0.08, 0.8);
    const l = mesh(wing, edge, -1.0, 0, 0.7), r = mesh(wing, edge, 1.0, 0, 0.7);
    l.rotation.y = 0.5; r.rotation.y = -0.5;
    g.add(l, r);
  } else {
    g.add(mesh(nose, body, 0, 0, -0.4));
    g.add(mesh(new THREE.BoxGeometry(2.8, 0.12, 1.2), edge, 0, 0, 0.6));
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.7, 0.8), body, 0, 0.35, 0.9));
  }
  g.add(mesh(new THREE.SphereGeometry(0.3, 12, 8), mat(0xffffff, 0.9), 0, 0.35, -0.2));
  const glow = mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(ch.color).multiplyScalar(3) }), 0, 0, 1.5);
  glow.name = "engine";
  g.add(glow);
  return g;
}
const ENEMY = {
  enemy: { color: 0xff4d5d, hp: 1, speed: 90, amp: 30, r: 0.9, score: SCORE.enemy },
  shooter: { color: 0xff9a3d, hp: 2, speed: 70, amp: 30, r: 1.2, score: SCORE.shooter },
  extra: { color: 0xb84dff, hp: 3, speed: 110, amp: 60, r: 1.4, score: SCORE.extra },
};
function buildEnemy(kind) {
  const c = ENEMY[kind].color;
  const g = new THREE.Group();
  if (kind === "enemy") {
    g.add(mesh(new THREE.ConeGeometry(0.8, 1.8, 4).rotateX(Math.PI / 2), mat(c)));
    g.add(mesh(new THREE.BoxGeometry(2, 0.1, 0.6), mat(c, 0.3), 0, 0, -0.3));
  } else if (kind === "shooter") {
    g.add(mesh(new THREE.BoxGeometry(1.6, 0.8, 1.6), mat(c)));
    g.add(mesh(new THREE.BoxGeometry(2.8, 0.15, 0.7), mat(c, 0.3), 0, 0, -0.4));
    g.add(mesh(new THREE.SphereGeometry(0.35, 8, 8), mat(0xffffff, 1), 0, 0.5, 0.3));
  } else {
    g.add(mesh(new THREE.IcosahedronGeometry(1.2, 0), mat(c, 0.7)));
    g.add(mesh(new THREE.TorusGeometry(1.7, 0.08, 6, 24).rotateX(Math.PI / 2), mat(0xe9c8ff, 0.8)));
  }
  return g;
}
const PICKUP = {
  ammo: { color: 0x4dffa0, geo: () => new THREE.BoxGeometry(1.1, 1.1, 1.1) },
  bomb: { color: 0xff5d5d, geo: () => new THREE.SphereGeometry(0.75, 14, 10) },
  shield: { color: 0x4da6ff, geo: () => new THREE.TorusGeometry(0.65, 0.22, 8, 18) },
  random: { color: 0xd77cff, geo: () => new THREE.DodecahedronGeometry(0.8) },
  power: { color: 0xffcf5c, geo: () => new THREE.OctahedronGeometry(0.85) },
};
const boltGeo = new THREE.BoxGeometry(0.16, 0.16, 1.7);
const boltMats = new Map();
function boltMat(color) {
  if (!boltMats.has(color)) boltMats.set(color, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) }));
  return boltMats.get(color);
}
const shieldFx = mesh(
  new THREE.SphereGeometry(2, 20, 14),
  new THREE.MeshBasicMaterial({ color: 0x4da6ff, transparent: true, opacity: 0.25, wireframe: true }),
);
shieldFx.visible = false;
scene.add(shieldFx);

// ---------- state ----------
const sel = { char: 0, laser: 0, level: 0 };
const last = getLastLoadout();
if (last) {
  sel.char = Math.max(0, CHARACTERS.findIndex((c) => c.id === last.characterId));
  sel.laser = Math.max(0, LASERS.findIndex((l) => l.id === last.laserId));
}
let mode = "menu"; // menu | hangar | play | pause | over
let showcase = null;
let G = null; // active game
const keys = new Set();
const mouse = { x: 0, y: 0, down: false };
const touch = { move: null, aim: null, enabled: window.matchMedia("(pointer: coarse)").matches };
const camPos = new THREE.Vector3(0, 3.5, 11), camLook = new THREE.Vector3(0, 0, 0);

function showScreen(id) {
  for (const s of document.querySelectorAll(".screen")) s.classList.toggle("on", s.id === id);
  $("hud").classList.toggle("on", mode === "play" || mode === "pause");
  $("banner").textContent = "";
}
function setShowcase() {
  if (showcase) scene.remove(showcase);
  showcase = buildShip(CHARACTERS[sel.char]);
  showcase.position.set(0, 0, 0);
  scene.add(showcase);
}
function toMenu() {
  endGame();
  mode = "menu";
  setShowcase();
  $("bestline").textContent = getBestOverall() ? `BEST SCORE: ${getBestOverall()}` : "";
  showScreen("menu");
}
function toHangar() {
  endGame();
  mode = "hangar";
  setShowcase();
  buildHangar();
  showScreen("hangar");
}

// ---------- hangar UI ----------
function bar(v, max, color) {
  return `<div class="bar" style="--c:${color}"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div>`;
}
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
function buildHangar() {
  $("hcoins").textContent = `COINS: ${getCoins()}`;
  const costTag = (cost, ok) => (ok ? "" : `<br><span class="gold">🔒 ${cost} coins</span>`);
  $("ships").innerHTML = CHARACTERS.map((c, i) => {
    const ok = isCharacterUnlocked(c.id, c.coinCost);
    return `<div class="card ${i === sel.char ? "sel" : ""} ${ok ? "" : "locked"}" data-k="char" data-i="${i}" style="--c:${hex(c.color)}">
      <b style="color:${hex(c.color)}">${c.name}</b>${c.tagline}${costTag(c.coinCost, ok)}
      SPD${bar(c.speedMult, 1.3, hex(c.color))}FIRE${bar(1 / c.fireCooldownMult, 1.5, hex(c.color))}HULL${bar(PLAYER_START_LIVES + c.livesDelta, 4, hex(c.color))}</div>`;
  }).join("");
  $("lasers").innerHTML = LASERS.map((l, i) => {
    const ok = isLaserUnlocked(l.id, l.coinCost);
    return `<div class="card ${i === sel.laser ? "sel" : ""} ${ok ? "" : "locked"}" data-k="laser" data-i="${i}" style="--c:${hex(l.color)}">
      <b style="color:${hex(l.color)}">${l.name}</b>${l.tagline}${costTag(l.coinCost, ok)}
      <br>DMG${bar(l.damage, 2, hex(l.color))}RATE${bar(1 / l.fireCooldownMult, 1, hex(l.color))}</div>`;
  }).join("");
  $("levels").innerHTML = LEVELS.map((l, i) =>
    `<div class="card ${i === sel.level ? "sel" : ""}" data-k="level" data-i="${i}">
      <b>${l.name}</b>${l.tagline}<br>${"★".repeat(l.difficulty)}${"☆".repeat(5 - l.difficulty)} · ${l.survivalTargetMs / 60000}min<br>
      <span class="dim">best ${getBestForLevel(l.id)}</span></div>`).join("");
}
document.addEventListener("click", (e) => {
  const card = e.target.closest?.(".card");
  if (!card || mode !== "hangar") return;
  audio.resume();
  const k = card.dataset.k, i = +card.dataset.i;
  if (k === "char" || k === "laser") {
    const def = (k === "char" ? CHARACTERS : LASERS)[i];
    const isOk = k === "char" ? isCharacterUnlocked : isLaserUnlocked;
    if (!isOk(def.id, def.coinCost)) {
      if (spendCoins(def.coinCost)) {
        (k === "char" ? unlockCharacter : unlockLaser)(def.id);
        audio.purchase();
      } else {
        audio.denied();
        card.classList.add("shake");
        return;
      }
    } else audio.uiConfirm();
  } else audio.uiMove();
  sel[k] = i;
  if (k === "char") setShowcase();
  buildHangar();
});

// ---------- gameplay ----------
function startGame() {
  endGame();
  const ch = CHARACTERS[sel.char], laser = LASERS[sel.laser], level = LEVELS[sel.level];
  saveLastLoadout(ch.id, laser.id);
  if (showcase) { scene.remove(showcase); showcase = null; }
  const ship = buildShip(ch);
  ship.position.set(0, 0, Z_MAX - 2);
  scene.add(ship);
  const lives = Math.max(1, PLAYER_START_LIVES + ch.livesDelta);
  G = {
    ch, laser, level, ship, now: 0, score: 0, over: false,
    enemies: [], bolts: [], pickups: [], rings: [],
    spawnT: 0, pickT: 0, lastFire: -1e9, invulnUntil: 0, shieldUntil: 0, rapidUntil: 0, overUntil: 0,
    shake: 0, aimAngle: 0, lives, maxLives: lives, ammo: Math.round(PLAYER_START_AMMO * ch.ammoMult),
    powerups: [], speed: PLAYER_SPEED * ch.speedMult / U,
    cooldown: PLAYER_FIRE_COOLDOWN_MS * ch.fireCooldownMult * laser.fireCooldownMult,
  };
  mode = "play";
  showScreen(null);
  $("hud").classList.add("on", ...(touch.enabled ? ["touch"] : []));
  $("hud").classList.toggle("touch", touch.enabled);
  $("stickL").classList.toggle("on", touch.enabled);
  $("stickR").classList.toggle("on", touch.enabled);
  audio.resume();
  audio.startMusic();
  $("mute").textContent = audio.isMuted() ? "🔇" : "🔊";
}
function endGame() {
  if (!G) return;
  scene.remove(G.ship);
  for (const o of [...G.enemies, ...G.bolts, ...G.pickups, ...G.rings]) scene.remove(o.mesh);
  shieldFx.visible = false;
  G = null;
}
const fmt = (n) => Math.max(0, n);
const shielded = () => G.now < G.shieldUntil;
const invulnerable = () => G.now < G.invulnUntil || shielded();

function fire() {
  const cd = G.now < G.rapidUntil ? G.cooldown * 0.35 : G.cooldown;
  if (G.now < G.lastFire + cd || G.ammo < G.laser.ammoCost) return;
  G.lastFire = G.now;
  G.ammo -= G.laser.ammoCost;
  audio.playerFire();
  const L = G.laser, n = L.spreadCount, p = G.ship.position;
  const overcharged = G.now < G.overUntil;
  const color = overcharged ? 0xff3d5c : G.now < G.rapidUntil ? 0xffcf5c : L.color;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -((n - 1) / 2) + i;
    const a = G.aimAngle + THREE.MathUtils.degToRad(L.spreadAngleDeg * t);
    const lat = (L.spreadOffsetPx / U) * t;
    const m = new THREE.Mesh(boltGeo, boltMat(color));
    m.position.set(p.x - Math.sin(G.aimAngle) * 1.6 + Math.cos(G.aimAngle) * lat, 0, p.z - Math.cos(G.aimAngle) * 1.6 - Math.sin(G.aimAngle) * lat);
    m.rotation.y = a;
    scene.add(m);
    G.bolts.push({ mesh: m, a, life: 1.6, pierce: L.pierceCount, hit: new Set(), dmg: overcharged ? L.damage * OVERCHARGE_DAMAGE_MULT : L.damage, homing: L.homing });
  }
}
function spawnEnemy() {
  const w = G.level.weights, r = Math.random();
  const kind = r < w.extra ? "extra" : r < w.extra + w.shooter ? "shooter" : "enemy";
  const d = ENEMY[kind], m = buildEnemy(kind);
  const baseX = (Math.random() * 2 - 1) * (ARENA_X - 1.5);
  m.position.set(baseX, 0, SPAWN_Z);
  scene.add(m);
  G.enemies.push({ mesh: m, kind, hp: d.hp, baseX, phase: Math.random() * 6.28, speed: d.speed / U, amp: d.amp / U, r: d.r, flash: 0 });
}
function spawnPickup(kind, x, z) {
  if (!kind) {
    const r = Math.random();
    kind = r > 0.88 ? "power" : r > 0.73 ? "shield" : r > 0.55 ? "random" : r > 0.4 ? "bomb" : "ammo";
  }
  const d = PICKUP[kind];
  const m = mesh(d.geo(), mat(d.color, 0.8));
  m.position.set(x ?? (Math.random() * 2 - 1) * (ARENA_X - 1.5), 0, z ?? SPAWN_Z);
  scene.add(m);
  G.pickups.push({ mesh: m, kind });
}
function killEnemy(e, noScore) {
  const i = G.enemies.indexOf(e);
  if (i < 0) return;
  G.enemies.splice(i, 1);
  scene.remove(e.mesh);
  const p = e.mesh.position;
  burst(p.x, 0, p.z, ENEMY[e.kind].color, e.kind === "extra" ? 36 : 22, 9);
  audio.explosion();
  if (!noScore) {
    G.score += ENEMY[e.kind].score;
    if (e.kind === "extra") spawnPickup(["ammo", "shield", "bomb", "random", "power"][Math.floor(Math.random() * 5)], p.x, p.z);
  }
}
function addPowerup(t) { if (G.powerups.length < POWERUP_SLOTS) G.powerups.push(t); }
function collect(kind) {
  if (kind === "ammo") G.ammo += AMMO_PACK_AMOUNT;
  else if (kind === "bomb" || kind === "shield") addPowerup(kind);
  else if (kind === "power") addPowerup("overcharge");
  else {
    const r = Math.random();
    if (r < 0.3) G.ammo += AMMO_BURST_AMOUNT;
    else addPowerup(r < 0.5 ? "rapidFire" : r < 0.65 ? "overcharge" : r < 0.85 ? "shield" : "bomb");
  }
}
function usePowerup() {
  const t = G.powerups.shift();
  if (!t) return;
  audio.powerupUse();
  if (t === "bomb") {
    for (const e of [...G.enemies]) killEnemy(e);
    const ring = mesh(new THREE.TorusGeometry(1, 0.15, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true }));
    ring.position.copy(G.ship.position);
    scene.add(ring);
    G.rings.push({ mesh: ring, t: 0 });
    G.shake = 1;
  } else if (t === "shield") G.shieldUntil = G.now + SHIELD_DURATION_MS;
  else if (t === "rapidFire") G.rapidUntil = G.now + RAPID_MS;
  else G.overUntil = G.now + OVERCHARGE_DURATION_MS;
}
function finish(outcome) {
  if (G.over) return;
  G.over = true;
  const p = G.ship.position;
  const res = recordScore(G.level.id, G.score);
  let coins = 0;
  if (outcome === "cleared") {
    audio.levelCleared();
    coins = G.level.difficulty * COINS_PER_DIFFICULTY;
    addCoins(coins);
  } else {
    audio.gameOver();
    burst(p.x, 0, p.z, 0x4dc9ff, 80, 14);
    G.ship.visible = false;
  }
  setTimeout(() => {
    if (!G || mode === "menu") return;
    mode = "over";
    $("otitle").textContent = outcome === "cleared" ? "SECTOR CLEARED!" : "GAME OVER";
    $("otitle").style.color = outcome === "cleared" ? "#4dffa0" : "#ff5d5d";
    $("oscore").textContent = `SCORE ${G.score}`;
    $("obest").textContent = res.isNewLevelBest || res.isNewOverallBest ? "NEW BEST!" : `Best here: ${getBestForLevel(G.level.id)}`;
    $("ocoins").textContent = coins ? `+${coins} coins (total ${getCoins()})` : "";
    showScreen("over");
  }, 900);
}

// aiming: project the mouse onto the y=0 plane
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPt = new THREE.Vector3();
function aimFromMouse() {
  ray.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), camera);
  if (!ray.ray.intersectPlane(plane, hitPt)) return;
  const p = G.ship.position;
  const dx = hitPt.x - p.x, dz = hitPt.z - p.z;
  if (dx * dx + dz * dz > 0.01) G.aimAngle = Math.atan2(-dx, -dz);
}

function updateGame(dt) {
  const ms = dt * 1000;
  G.now += ms;
  const p = G.ship.position;

  // input
  let vx = 0, vz = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) vx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) vx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) vz -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) vz += 1;
  let wantFire = false;
  if (touch.enabled) {
    if (touch.move) { vx = touch.move.x; vz = touch.move.y; }
    if (touch.aim && Math.hypot(touch.aim.x, touch.aim.y) > 0.15) {
      G.aimAngle = Math.atan2(-touch.aim.x, -touch.aim.y);
      wantFire = true;
    }
  } else {
    aimFromMouse();
    wantFire = mouse.down || keys.has("Space");
  }
  const len = Math.hypot(vx, vz);
  if (len > 0) {
    const k = Math.min(1, len) / len;
    p.x += vx * k * G.speed * dt;
    p.z += vz * k * G.speed * dt;
  }
  p.x = THREE.MathUtils.clamp(p.x, -ARENA_X, ARENA_X);
  p.z = THREE.MathUtils.clamp(p.z, Z_MIN, Z_MAX);
  G.ship.rotation.y = G.aimAngle;
  G.ship.rotation.z = THREE.MathUtils.lerp(G.ship.rotation.z, -vx * 0.35, 0.15);
  G.ship.position.y = Math.sin(G.now / 400) * 0.12;
  G.ship.visible = !G.over && (!invulnerable() || shielded() || Math.floor(G.now / 90) % 2 === 0);
  if (!G.over && wantFire) fire();

  // thrust trail
  if (!G.over && Math.random() < 0.7) {
    burst(p.x + Math.sin(G.aimAngle) * 1.5, 0, p.z + Math.cos(G.aimAngle) * 1.5, G.ch.color, 1, 2);
  }

  // spawns
  G.spawnT += ms; G.pickT += ms;
  while (G.spawnT >= G.level.enemySpawnMs) { G.spawnT -= G.level.enemySpawnMs; if (!G.over) spawnEnemy(); }
  while (G.pickT >= G.level.pickupSpawnMs) { G.pickT -= G.level.pickupSpawnMs; if (!G.over) spawnPickup(); }

  // bolts
  for (let i = G.bolts.length - 1; i >= 0; i--) {
    const b = G.bolts[i], bp = b.mesh.position;
    if (b.homing) {
      let best = null, bd = 1e9;
      for (const e of G.enemies) {
        const d = e.mesh.position.distanceToSquared(bp);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        const want = Math.atan2(-(best.mesh.position.x - bp.x), -(best.mesh.position.z - bp.z));
        let diff = ((want - b.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const step = HOMING_TURN * dt;
        b.a += Math.max(-step, Math.min(step, diff));
        b.mesh.rotation.y = b.a;
      }
    }
    const sp = 650 / U * dt;
    bp.x -= Math.sin(b.a) * sp;
    bp.z -= Math.cos(b.a) * sp;
    b.life -= dt;
    let dead = b.life <= 0 || Math.abs(bp.x) > 30 || bp.z < -40 || bp.z > 22;
    if (!dead) {
      for (const e of [...G.enemies]) {
        if (b.hit.has(e)) continue;
        const ep = e.mesh.position, rr = e.r + 0.4;
        if ((ep.x - bp.x) ** 2 + (ep.z - bp.z) ** 2 < rr * rr) {
          b.hit.add(e);
          audio.enemyHit();
          e.hp -= b.dmg;
          if (e.hp <= 0) killEnemy(e);
          else { e.flash = 0.08; burst(bp.x, 0, bp.z, 0xffffff, 5, 5); }
          if (--b.pierce <= 0) { dead = true; break; }
        }
      }
    }
    if (dead) { scene.remove(b.mesh); G.bolts.splice(i, 1); }
  }

  // enemies
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i], ep = e.mesh.position;
    e.phase += dt * 2;
    ep.z += e.speed * dt;
    ep.x = e.baseX + Math.sin(e.phase) * e.amp;
    e.mesh.rotation.y += dt * (e.kind === "extra" ? 2.5 : 0.8);
    if (e.kind === "enemy") e.mesh.rotation.y = Math.sin(e.phase) * 0.4;
    e.mesh.scale.setScalar(e.flash > 0 ? 1.18 : 1);
    e.flash -= dt;
    if (ep.z > DESPAWN_Z) { scene.remove(e.mesh); G.enemies.splice(i, 1); continue; }
    if (!G.over && (ep.x - p.x) ** 2 + (ep.z - p.z) ** 2 < (e.r + 0.9) ** 2) {
      const wasHit = !invulnerable();
      if (wasHit) {
        G.lives--; G.invulnUntil = G.now + PLAYER_INVULN_MS; G.shake = 0.8;
        audio.playerHit();
        burst(p.x, 0, p.z, 0xff5d5d, 24, 8);
      }
      killEnemy(e, !wasHit);
      if (wasHit && G.lives <= 0) finish("died");
    }
  }

  // pickups
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i], kp = k.mesh.position;
    kp.z += (70 / U) * dt;
    k.mesh.rotation.y += dt * 2;
    k.mesh.rotation.x += dt * 0.8;
    kp.y = Math.sin(G.now / 300 + i) * 0.3;
    if (kp.z > DESPAWN_Z) { scene.remove(k.mesh); G.pickups.splice(i, 1); continue; }
    if (!G.over && (kp.x - p.x) ** 2 + (kp.z - p.z) ** 2 < 1.9 * 1.9) {
      audio.pickup();
      burst(kp.x, 0, kp.z, PICKUP[k.kind].color, 14, 6);
      collect(k.kind);
      scene.remove(k.mesh); G.pickups.splice(i, 1);
    }
  }

  // bomb shockwaves
  for (let i = G.rings.length - 1; i >= 0; i--) {
    const r = G.rings[i];
    r.t += dt;
    r.mesh.scale.setScalar(1 + r.t * 40);
    r.mesh.material.opacity = Math.max(0, 1 - r.t * 1.6);
    if (r.t > 0.65) { scene.remove(r.mesh); G.rings.splice(i, 1); }
  }

  shieldFx.visible = shielded() && !G.over;
  shieldFx.position.copy(p);
  shieldFx.rotation.y += dt * 2;

  if (!G.over && G.now >= G.level.survivalTargetMs) finish("cleared");
  updateHud();
}

// ---------- HUD ----------
const SLOT_ICON = { bomb: "💣", shield: "🛡", rapidFire: "⏩", overcharge: "⚡" };
const slotRow = $("slotrow");
slotRow.innerHTML = '<span></span>'.repeat(POWERUP_SLOTS);
function updateHud() {
  $("ammo").textContent = `AMMO: ${fmt(G.ammo)}`;
  $("score").textContent = `SCORE: ${G.score}`;
  const f = fmt(G.lives) / G.maxLives;
  const hull = $("hull");
  hull.style.width = f * 100 + "%";
  hull.style.background = f > 0.66 ? "#4dffa0" : f > 0.33 ? "#ffcf5c" : "#ff5d5d";
  $("surv").style.width = Math.min(100, (G.now / G.level.survivalTargetMs) * 100) + "%";
  const rem = Math.max(0, Math.ceil((G.level.survivalTargetMs - G.now) / 1000));
  $("clear").textContent = `SECTOR CLEAR IN ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, "0")}`;
  let buffs = "";
  if (G.now < G.rapidUntil) buffs += `<span style="color:#ffcf5c">RAPID FIRE ${Math.ceil((G.rapidUntil - G.now) / 1000)}s</span><br>`;
  if (G.now < G.overUntil) buffs += `<span style="color:#ff3d5c">OVERCHARGE ${Math.ceil((G.overUntil - G.now) / 1000)}s</span><br>`;
  if (G.now < G.shieldUntil) buffs += `<span style="color:#4da6ff">SHIELD ${Math.ceil((G.shieldUntil - G.now) / 1000)}s</span>`;
  $("buffs").innerHTML = buffs;
  [...slotRow.children].forEach((s, i) => { s.textContent = SLOT_ICON[G.powerups[i]] ?? ""; });
}

// ---------- input ----------
window.addEventListener("keydown", (e) => {
  audio.resume();
  keys.add(e.code);
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (mode === "play") {
    if (e.code === "KeyF") usePowerup();
    if (e.code === "KeyP" || e.code === "Escape") pause();
  } else if (mode === "pause" && (e.code === "KeyP" || e.code === "Escape")) resume();
  else if (mode === "menu" && (e.code === "Space" || e.code === "Enter")) toHangar();
  else if (mode === "hangar" && e.code === "Enter") startGame();
  else if (mode === "hangar" && e.code === "Backspace") toMenu();
  else if (mode === "over" && e.code === "KeyM") toMenu();
  else if (mode === "over" && e.code === "KeyR") startGame();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => { keys.clear(); mouse.down = false; if (mode === "play") pause(); });
canvas.addEventListener("pointermove", (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});
canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") { mouse.down = true; audio.resume(); } });
window.addEventListener("pointerup", () => { mouse.down = false; });

function pause() { if (mode !== "play" || G.over) return; mode = "pause"; showScreen("pause"); $("hud").classList.add("on"); }
function resume() { mode = "play"; showScreen(null); $("hud").classList.add("on"); }

function stick(zoneId, knobId, key) {
  const zone = $(zoneId), knob = $(knobId);
  let id = null, ox = 0, oy = 0;
  zone.addEventListener("pointerdown", (e) => {
    audio.resume();
    id = e.pointerId; ox = e.clientX; oy = e.clientY;
    zone.setPointerCapture(id);
    knob.style.display = "block";
    knob.style.left = ox + "px"; knob.style.top = oy + "px";
    touch[key] = { x: 0, y: 0 };
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    let dx = (e.clientX - ox) / 50, dy = (e.clientY - oy) / 50;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    touch[key] = { x: dx, y: dy };
    knob.firstElementChild.style.transform = `translate(${dx * 50}px, ${dy * 50}px)`;
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; touch[key] = null; knob.style.display = "none";
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
}
stick("stickL", "knobL", "move");
stick("stickR", "knobR", "aim");

$("play").onclick = () => { audio.resume(); audio.startMusic(); audio.uiConfirm(); toHangar(); };
$("back").onclick = toMenu;
$("launch").onclick = startGame;
$("resume").onclick = resume;
$("quit").onclick = toMenu;
$("retry").onclick = startGame;
$("tohangar").onclick = toHangar;
$("tomenu").onclick = toMenu;
$("pausebtn").onclick = pause;
$("usebtn").onclick = () => G && mode === "play" && usePowerup();
$("mute").onclick = () => { $("mute").textContent = audio.toggleMuted() ? "🔇" : "🔊"; };

// ---------- main loop ----------
const clock = new THREE.Clock();
const tmp = new THREE.Vector3(), tmpLook = new THREE.Vector3();
let scroll = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (mode === "play" || mode === "over") {
    if (G) updateGame(mode === "over" ? 0.0001 : dt);
  }
  const moving = mode !== "pause";
  if (moving) {
    scroll += dt * 8;
    grid.position.z = scroll % 4;
    for (let i = 0; i < STAR_N; i++) {
      starPos[i * 3 + 2] += dt * 6 * (1 + (i % 5) * 0.3);
      if (starPos[i * 3 + 2] > 60) starPos[i * 3 + 2] = -120;
    }
    starGeo.attributes.position.needsUpdate = true;
    updateParticles(dt);
  }
  if (showcase) {
    showcase.rotation.y = t * 0.6;
    showcase.position.y = Math.sin(t * 1.5) * 0.2;
  }

  // camera target
  if (G && (mode === "play" || mode === "pause" || mode === "over")) {
    const sx = G.ship.position.x * 0.25;
    tmp.set(sx, 30 * camScale, 20 * camScale + G.ship.position.z * 0.1);
    tmpLook.set(sx, 0, -2);
  } else {
    tmp.set(0, 2.8, 9);
    tmpLook.set(0, 0, 0);
  }
  camPos.lerp(tmp, 1 - Math.exp(-dt * 3));
  camLook.lerp(tmpLook, 1 - Math.exp(-dt * 3));
  camera.position.copy(camPos);
  if (G && G.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * G.shake;
    camera.position.y += (Math.random() - 0.5) * G.shake;
    G.shake = Math.max(0, G.shake - dt * 2.5);
  }
  camera.lookAt(camLook);
  composer.render();
}

toMenu();
frame();
window.__game = { get state() { return G; }, get mode() { return mode; }, startGame, toHangar };
