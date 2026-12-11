import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const wrapAng = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const rnd = (a, b) => a + Math.random() * (b - a);
let seed = 1337; const srnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 3000);
function resize() { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize();

const FOGC = 0xc9dcef;
scene.fog = new THREE.FogExp2(FOGC, 0.0013);
scene.background = new THREE.Color(FOGC);

// ------------------------------------------------------------------ sky + light
const SUN = new THREE.Vector3(-0.55, 0.4, -0.72).normalize();
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sun;
      void main(){
        vec3 d = normalize(vP); float h = clamp(d.y, 0.0, 1.0);
        vec3 top = vec3(0.10, 0.30, 0.72), mid = vec3(0.42, 0.66, 0.95), hor = vec3(0.80, 0.87, 0.95);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h)); c = mix(c, top, smoothstep(0.2, 0.9, h));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0, 0.82, 0.55) * pow(s, 6.0) * 0.30 + vec3(1.0, 0.95, 0.85) * pow(s, 700.0) * 3.0;
        if (d.y < 0.0) c = hor * 0.92;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), skyMaterial());
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial()));
  scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
}
scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x6b7a4a, 0.55));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.8);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);

// ------------------------------------------------------------------ textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function speckle(g, w, h, n, lo, hi, a) {
  for (let i = 0; i < n; i++) { const v = lo + srnd() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(srnd() * w, srnd() * h, 1.6, 1.6); }
}
const asphaltTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#3a3a3e'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 14000, 20, 110, 0.5);
  g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(w * 0.27, 0, w * 0.1, h); g.fillRect(w * 0.63, 0, w * 0.1, h);
  g.fillStyle = '#ececec'; g.fillRect(w * 0.03, 0, w * 0.014, h); g.fillRect(w * 0.956, 0, w * 0.014, h);
  g.fillRect(w * 0.4955, 0, w * 0.009, h * 0.28);
});
const kerbTex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8281e'; g.fillRect(0, 0, w, h / 2); });
const gravelTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#a89b82'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 90, 210, 0.6); });
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4c7a2e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) { const l = 28 + srnd() * 22 | 0; g.fillStyle = `hsla(${85 + srnd() * 25},50%,${l}%,0.55)`; g.fillRect(srnd() * w, srnd() * h, 2, 3); }
});
const checkerTex = canvasTex(128, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 8, y * 8, 8, 8); } });
const bannerTex = canvasTex(512, 96, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#12233a'); gr.addColorStop(1, '#3a1a08'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ff9a4d'; g.font = 'bold 56px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAVISH GAMES', w / 2, h / 2 + 3);
});
grassTex.repeat.set(230, 230);

// ------------------------------------------------------------------ track
const HALF = 7.5, KERB = 1.2, WALL = 11.2;
const CTRL = []; const NC = 18;
for (let i = 0; i < NC; i++) {
  const a = i / NC * TAU, r = 230 + 62 * Math.sin(3 * a + 1) + 38 * Math.sin(5 * a + 0.4) + 20 * Math.sin(2 * a);
  CTRL.push(new THREE.Vector3(Math.cos(a) * r * 1.15, 7 * Math.sin(2 * a + 0.5) + 4 * Math.sin(3 * a + 2), Math.sin(a) * r * 0.9));
}
const curve = new THREE.CatmullRomCurve3(CTRL, true, 'centripetal');
const M = 1100;
const PTS = curve.getSpacedPoints(M); PTS.pop();      // M unique samples
const S = new Float32Array(M + 1), TX = new Float32Array(M), TZ = new Float32Array(M), PX = new Float32Array(M), PY = new Float32Array(M), PZ = new Float32Array(M), K = new Float32Array(M);
for (let i = 0; i < M; i++) { PX[i] = PTS[i].x; PY[i] = PTS[i].y; PZ[i] = PTS[i].z; }
for (let i = 0; i < M; i++) {
  const j = (i + 1) % M; S[i + 1] = S[i] + Math.hypot(PX[j] - PX[i], PY[j] - PY[i], PZ[j] - PZ[i]);
}
const LEN = S[M];
for (let i = 0; i < M; i++) {
  const a = (i + M - 1) % M, b = (i + 1) % M; let dx = PX[b] - PX[a], dz = PZ[b] - PZ[a]; const l = Math.hypot(dx, dz); TX[i] = dx / l; TZ[i] = dz / l;
}
for (let i = 0; i < M; i++) {
  const a = (i + M - 4) % M, b = (i + 4) % M;
  const h0 = Math.atan2(TX[a], TZ[a]), h1 = Math.atan2(TX[b], TZ[b]);
  let ds = S[b] - S[a]; if (ds <= 0) ds += LEN; K[i] = wrapAng(h1 - h0) / ds;
}
// left normal N = (tz, -tx)
const NXa = (i) => TZ[i], NZa = (i) => -TX[i];

function ribbon(offA, offB, yA, yB, vScale, mat) {
  const vs = LEN / Math.max(1, Math.round(LEN / vScale)); const pos = [], uv = [], idx = [];
  for (let i = 0; i <= M; i++) {
    const k = i % M, nx = NXa(k), nz = NZa(k);
    pos.push(PX[k] + nx * offA, PY[k] + yA, PZ[k] + nz * offA, PX[k] + nx * offB, PY[k] + yB, PZ[k] + nz * offB);
    uv.push(0, S[i] / vs, 1, S[i] / vs);
    if (i < M) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
}
function wall(off, h, mat) {
  const pos = [], idx = [];
  for (let i = 0; i <= M; i++) { const k = i % M; pos.push(PX[k] + NXa(k) * off, PY[k] + 0.05, PZ[k] + NZa(k) * off, PX[k] + NXa(k) * off, PY[k] + h, PZ[k] + NZa(k) * off); if (i < M) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; scene.add(m);
}
const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const gravMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 1 });
const railMat = new THREE.MeshStandardMaterial({ color: 0xaeb4bb, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide });
gravelTex.repeat.set(1, 1); roadMat.map.repeat.set(1, 1);
ribbon(HALF, -HALF, 0.04, 0.04, 12, roadMat);
ribbon(HALF + KERB, HALF, 0.045, 0.045, 4, kerbMat);
ribbon(-HALF, -HALF - KERB, 0.045, 0.045, 4, kerbMat);
ribbon(12, HALF + KERB, 0.02, 0.02, 8, gravMat);
ribbon(-HALF - KERB, -12, 0.02, 0.02, 8, gravMat);
wall(WALL, 0.95, railMat); wall(-WALL, 0.95, railMat);
{ // guardrail posts
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1, 0.12), new THREE.MeshStandardMaterial({ color: 0x777c82, metalness: 0.5, roughness: 0.6 }), Math.ceil(M / 3) * 2);
  const m4 = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < M; i += 3) for (const sd of [1, -1]) { const nx = NXa(i), nz = NZa(i); m4.makeTranslation(PX[i] + nx * (WALL + 0.1) * sd, PY[i] + 0.5, PZ[i] + nz * (WALL + 0.1) * sd); post.setMatrixAt(n++, m4); }
  post.castShadow = true; scene.add(post);
}

// nearest-point lookup (local when a hint is given)
const NR = { i: 0, d: 0, y: 0, s: 0, along: 0 };
function nearest(x, z, hint) {
  let best = 1e18, bi = 0;
  if (hint >= 0) { for (let o = -45; o <= 45; o++) { const i = (hint + o + M) % M, dx = x - PX[i], dz = z - PZ[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; } } }
  if (hint < 0 || best > 900) { best = 1e18; for (let i = 0; i < M; i += 2) { const dx = x - PX[i], dz = z - PZ[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; } } for (let i = bi - 3; i <= bi + 3; i++) { const k = (i + M) % M, dx = x - PX[k], dz = z - PZ[k], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = k; } } }
  const dx = x - PX[bi], dz = z - PZ[bi];
  const along = dx * TX[bi] + dz * TZ[bi];
  NR.i = bi; NR.d = dx * NXa(bi) + dz * NZa(bi); NR.along = along;
  const seg = (S[bi + 1] - S[bi]) || 1.7;
  if (along >= 0) { const j = (bi + 1) % M; NR.y = lerp(PY[bi], PY[j], clamp(along / seg, 0, 1)); }
  else { const j = (bi + M - 1) % M; NR.y = lerp(PY[bi], PY[j], clamp(-along / seg, 0, 1)); }
  NR.s = S[bi] + along;
  return NR;
}

// terrain
function hills(x, z) { return 3 + 5 * Math.sin(x * 0.011) * Math.cos(z * 0.013) + 3 * Math.sin(x * 0.027 + z * 0.019) + Math.pow(Math.hypot(x, z) / 520, 2) * 38; }
function coarseNearest(x, z) { let best = 1e18, bi = 0; for (let i = 0; i < M; i += 3) { const dx = x - PX[i], dz = z - PZ[i], d2 = dx * dx + dz * dz; if (d2 < best) { best = d2; bi = i; } } return [Math.sqrt(best), bi]; }
function groundY(x, z) {
  const [d, i] = coarseNearest(x, z); const w = smooth(12, 50, d);
  return lerp(PY[i] - lerp(0.5, 0.02, smooth(7.5, 12.5, d)), hills(x, z), w);
}
{
  const SZ = 1500, SEG = 300;
  const g = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let v = 0; v < p.count; v++) p.setY(v, groundY(p.getX(v), p.getZ(v)));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })); m.receiveShadow = true; scene.add(m);
}
// distant hills
{
  const mat = new THREE.MeshStandardMaterial({ color: 0x6b7f96, roughness: 1, flatShading: true });
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + rnd(-0.08, 0.08), r = rnd(900, 1150), h = rnd(70, 190); const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(140, 260), h, 7), mat); m.position.set(Math.cos(a) * r, h / 2 - 10, Math.sin(a) * r); scene.add(m); }
}
// trees
{
  const N = 700, trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.4, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 1 }), N);
  const f1 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.3, 6.2, 8), new THREE.MeshStandardMaterial({ color: 0x1f5a2a, roughness: 1 }), N);
  const f2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 5, 8), new THREE.MeshStandardMaterial({ color: 0x2a6e34, roughness: 1 }), N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(); let n = 0, tries = 0;
  while (n < N && tries++ < 6000) {
    const x = rnd(-650, 650), z = rnd(-650, 650), [d] = coarseNearest(x, z); if (d < 18) continue;
    const y = groundY(x, z), s = rnd(0.8, 1.7);
    sc.set(s, s, s); ps.set(x, y + 1.2 * s, z); m4.compose(ps, q, sc); trunk.setMatrixAt(n, m4);
    ps.set(x, y + 5.0 * s, z); m4.compose(ps, q, sc); f1.setMatrixAt(n, m4);
    ps.set(x, y + 8.0 * s, z); m4.compose(ps, q, sc); f2.setMatrixAt(n, m4); n++;
  }
  for (const m of [trunk, f1, f2]) { m.count = n; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
}
// start line + gantry
{
  const i0 = 0, nx = NXa(i0), nz = NZa(i0), ang = Math.atan2(TX[i0], TZ[i0]);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.6), new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  line.rotation.set(-Math.PI / 2, 0, 0); const holder = new THREE.Group(); holder.position.set(PX[i0], PY[i0] + 0.06, PZ[i0]); holder.rotation.y = ang; holder.add(line); line.rotation.z = Math.PI / 2; line.rotation.set(-Math.PI / 2, 0, 0);
  scene.add(holder);
  const gantry = new THREE.Group(); gantry.position.set(PX[i0], PY[i0], PZ[i0]); gantry.rotation.y = ang;
  const metal = new THREE.MeshStandardMaterial({ color: 0x30363d, metalness: 0.6, roughness: 0.5 });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8, 0.7), metal); p.position.set(sx * (HALF + 1.4), 4, 0); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 3.2, 1.8, 0.6), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: 0.35 })); beam.position.set(0, 7.9, 0); beam.castShadow = true; gantry.add(beam);
  scene.add(gantry);
}

// ------------------------------------------------------------------ car model
const CAR_COLORS = [{ n: 'RED', c: 0xd62828 }, { n: 'BLUE', c: 0x1f5fd6 }, { n: 'YELLOW', c: 0xf2b705 }, { n: 'WHITE', c: 0xe9edf2 }];
const RIVAL_COLORS = [0x2b2d42, 0x2a9d8f, 0xf4722b, 0x8d99ae, 0x9b2fae, 0x70e000, 0xe5e5e5, 0x14213d];
const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc4c8d0, metalness: 0.9, roughness: 0.25 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1218, metalness: 0.2, roughness: 0.04, clearcoat: 1 });
function buildCar(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 });
  const sh = new THREE.Shape();
  sh.moveTo(-2.15, 0.28); sh.lineTo(2.2, 0.28); sh.lineTo(2.27, 0.55); sh.lineTo(1.95, 0.78); sh.lineTo(1.1, 0.92); sh.lineTo(-1.0, 0.96); sh.lineTo(-1.9, 0.93); sh.lineTo(-2.22, 0.72); sh.closePath();
  const lg = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 1 });
  lg.rotateY(-Math.PI / 2); lg.translate(0.8, 0, 0);
  const low = new THREE.Mesh(lg, paint); body.add(low);
  const cs = new THREE.Shape(); cs.moveTo(-1.2, 0.93); cs.lineTo(-0.72, 1.4); cs.lineTo(0.3, 1.42); cs.lineTo(1.1, 0.96); cs.closePath();
  const cg = new THREE.ExtrudeGeometry(cs, { depth: 1.3, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 1 });
  cg.rotateY(-Math.PI / 2); cg.translate(0.65, 0, 0);
  const cab = new THREE.Mesh(cg, glassMat); body.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.95), paint); roof.position.set(0, 1.47, -0.2); body.add(roof);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.36), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 })); spoiler.position.set(0, 1.12, -2.05); body.add(spoiler);
  for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.2), spoiler.material); st.position.set(sx * 0.55, 0.99, -2.0); body.add(st); }
  const under = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 4.3), new THREE.MeshStandardMaterial({ color: 0x0b0b0b })); under.position.set(0, 0.24, 0); body.add(under);
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1.6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.6 });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.06), head); hl.position.set(sx * 0.62, 0.62, 2.28); body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.06), tail); tl.position.set(sx * 0.62, 0.74, -2.27); body.add(tl);
  }
  const wheels = [];
  for (const [sx, sz, front] of [[-1, 1.38, 1], [1, 1.38, 1], [-1, -1.38, 0], [1, -1.38, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.93, 0.34, sz); const spin = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 24), tireMat); t.rotation.z = Math.PI / 2;
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.27, 14), rimMat); r.rotation.z = Math.PI / 2;
    spin.add(t, r); pivot.add(spin); g.add(pivot); wheels.push({ pivot, spin, front });
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { body, wheels, tail };
  g.rotation.order = 'YXZ';
  return g;
}

// ------------------------------------------------------------------ race state
const LAPS = 3, NCARS = 8;
const keys = { left: 0, right: 0, gas: 0, brake: 0, hb: 0, nos: 0 };
let nitro = 1, nitroOn = false, nitroFx = 0;
let carSel = 0, state = 'menu', prevState = 'race';
let player = null, rivals = [], playerModel = null;
let raceT = 0, countT = 3, lapStart = 0, bestLap = 0, finishRank = 0, finishTime = 0, camMode = 0, finished = false;
const AB = 9.0;

// AI speed profile
const VA = new Float32Array(M);
{
  const vc = new Float32Array(M);
  for (let i = 0; i < M; i++) vc[i] = clamp(Math.sqrt(9 / Math.max(1e-4, Math.abs(K[i]))), 18, 66);
  for (let i = 0; i < M; i++) VA[i] = vc[i];
  for (let pass = 0; pass < 2 * M; pass++) { const i = (M - 1 - (pass % M)), j = (i + 1) % M; const ds = Math.max(0.1, S[j == 0 ? M : j] - S[i]); VA[i] = Math.min(VA[i], Math.sqrt(VA[j] * VA[j] + 2 * AB * ds)); }
}

function slotPos(slot) { return -(8 + slot * 9); } // metres behind the line

function trackPoint(s, o, out) {
  s = ((s % LEN) + LEN) % LEN;
  let lo = 0, hi = M; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid] <= s) lo = mid; else hi = mid; }
  const i = lo % M, j = (i + 1) % M, f = clamp((s - S[i]) / ((S[i + 1] - S[i]) || 1), 0, 1);
  const x = lerp(PX[i], PX[j], f), y = lerp(PY[i], PY[j], f), z = lerp(PZ[i], PZ[j], f);
  const tx = lerp(TX[i], TX[j], f), tz = lerp(TZ[i], TZ[j], f), l = Math.hypot(tx, tz) || 1;
  const nx = tz / l, nz = -tx / l;
  out.x = x + nx * o; out.z = z + nz * o; out.y = y; out.psi = Math.atan2(tx, tz); out.i = i; out.v = lerp(VA[i], VA[j], f); return out;
}
const tmp = {};

function initRace() {
  seed = 99;
  for (const r of rivals) scene.remove(r.model);
  if (playerModel) scene.remove(playerModel);
  playerModel = buildCar(CAR_COLORS[carSel].c); scene.add(playerModel);
  const slots = [...Array(NCARS).keys()]; const pslot = 5;
  rivals = [];
  const lanes = [-3.2, 3.2];
  slots.forEach((slot) => {
    const o = lanes[slot % 2];
    if (slot === pslot) {
      trackPoint(slotPos(slot) + LEN, o, tmp);
      player = { x: tmp.x, z: tmp.z, y: tmp.y, psi: tmp.psi, vx: 0, vy: 0, r: 0, steer: 0, gear: 0, rpm: 1000, reverse: false, slip: 0, hint: tmp.i, total: slotPos(slot), prevS: ((slotPos(slot) % LEN) + LEN) % LEN, lat: 0, ax: 0, ay: 0, pitch: 0, roll: 0, sq: 0, grav: 0, thr: 0, brk: 0 };
    } else {
      const col = RIVAL_COLORS[rivals.length % RIVAL_COLORS.length], m = buildCar(col); scene.add(m);
      rivals.push({ model: m, total: slotPos(slot), o, o2: o, v: 0, skill: rnd(0.66, 0.78), color: col, hint: 0, spin: 0 });
    }
  });
  raceT = 0; countT = 3.2; lapStart = 0; finishRank = 0; finished = false; lastLap = 0;
  camInit = false;
}
let camInit = false, lastLap = 0;

// ------------------------------------------------------------------ physics
const CAR = { m: 1300, Iz: 2100, a: 1.2, b: 1.4, L: 2.6, g: 9.81, wr: 0.32 };
const GEARS = [3.5, 2.35, 1.75, 1.37, 1.11, 0.92], FINAL = 3.45, REV = 3.3;
function torque(rpm) { return Math.max(110, 330 * (1 - Math.pow((rpm - 4800) / 5200, 2))); }
let evImpact = 0;

function stepPlayer(dt) {
  const P = player;
  const racing = state === 'race' || (state === 'finish');
  let gas = racing && !finished ? keys.gas : 0, brake = racing && !finished ? keys.brake : 0, hb = racing && !finished ? keys.hb : 0;
  if (finished) brake = 0.5;
  if (state === 'count') { gas = 0; brake = 1; hb = 0; }
  const vSign = P.vx >= 0 ? 1 : -1;
  // reverse logic
  if (!P.reverse && brake && !gas && P.vx < 0.8 && state === 'race') P.reverse = true;
  if (P.reverse && gas && !brake && P.vx > -0.8) P.reverse = false;
  const thr = P.reverse ? brake : gas, brk = P.reverse ? gas : brake;
  nitroOn = racing && !finished && keys.nos && nitro > 0.01 && thr > 0 && !P.reverse;
  if (nitroOn) nitro = Math.max(0, nitro - dt * 0.22); else if (racing) nitro = Math.min(1, nitro + dt * 0.03);
  nitroFx += ((nitroOn ? 1 : 0) - nitroFx) * Math.min(1, dt * 6);
  P.thr = thr; P.brk = brk;
  // steering
  const target = keys.left - keys.right, v = Math.abs(P.vx);
  if (state !== 'race' && state !== 'finish') { /* centred */ }
  const rate = target === 0 ? 9 : lerp(6.5, 4.2, clamp(v / 50, 0, 1));
  const tv = (state === 'race' || state === 'finish') && !finished ? target : 0;
  P.steer += clamp(tv - P.steer, -rate * dt, rate * dt);
  const maxD = 0.55 / (1 + Math.pow(v / 32, 1.5));
  const delta = P.steer * maxD;

  const N = nearest(P.x, P.z, P.hint); P.hint = N.i; P.lat = N.d;
  const al = Math.abs(N.d);
  const mu = al < HALF ? 1.18 : al < HALF + KERB ? 1.05 : 0.72;
  const rollRes = al < HALF + KERB ? 0.015 : 0.09;

  const subs = 4, h = dt / subs;
  for (let n = 0; n < subs; n++) {
    const vx = P.vx;
    const ratio = (P.reverse ? REV : GEARS[P.gear]) * FINAL;
    const wheelRpm = Math.abs(vx) / CAR.wr * 60 / TAU;
    let rpm = Math.max(1000, wheelRpm * ratio);
    if (!P.reverse) {
      if (rpm > 7000 && P.gear < 5) { P.gear++; }
      else if (P.gear > 0 && wheelRpm * GEARS[P.gear] * FINAL < 3000) { P.gear--; }
    }
    if (thr > 0 && rpm < 1800 && vx < 4) rpm = 1800;
    P.rpm = rpm;
    const Nf = CAR.m * CAR.g * CAR.b / CAR.L, Nr = CAR.m * CAR.g * CAR.a / CAR.L;
    const muF = mu * 0.97, muR = hb ? mu * 0.3 : mu;
    const dir = P.reverse ? -1 : 1;
    let Fd = dir * torque(rpm) * (rpm > 7700 ? 0 : 1) * thr * ratio * 0.88 / CAR.wr * (nitroOn ? 1.7 : 1);
    const capD = 0.75 * (hb ? mu : muR) * Nr * (nitroOn ? 1.35 : 1); Fd = clamp(Fd, -capD, capD);
    const sg = vx >= 0 ? 1 : -1;
    let Fb = brk * mu * CAR.m * CAR.g * 0.95 * Math.min(1, Math.abs(vx) / 0.6);
    if (hb) Fb += 0.25 * mu * CAR.m * CAR.g * Math.min(1, Math.abs(vx) / 0.6);
    const drag = 0.54 * vx * Math.abs(vx), roll = rollRes * CAR.m * CAR.g * Math.min(1, Math.abs(vx) / 0.5) * sg;
    const eng = thr > 0 ? 0 : Math.min(1200, rpm * 0.11) * Math.min(1, Math.abs(vx) / 1) * sg;
    const Fx = Fd - sg * Fb - drag - roll - eng;

    const vxs = Math.abs(vx) < 0.6 ? 0.6 * (vx >= 0 ? 1 : -1) : vx;
    const aF = Math.atan2(P.vy + CAR.a * P.r, Math.abs(vxs)) - delta * (vxs >= 0 ? 1 : -1);
    const aR = Math.atan2(P.vy - CAR.b * P.r, Math.abs(vxs));
    const useR = Math.min(0.97, Math.abs(Fd) / (muR * Nr));
    const capR = muR * Nr * Math.sqrt(Math.max(0.6, 1 - 0.55 * useR * useR));
    const brkUse = Math.min(0.95, Fb / (mu * CAR.m * CAR.g));
    const capF = muF * Nf * Math.sqrt(Math.max(0.45, 1 - 0.6 * brkUse * brkUse));
    const Ff = -capF * Math.tanh(7.5 * aF), Fr = -capR * Math.tanh(7.5 * aR);
    P.slip = Math.max(Math.abs(aF), Math.abs(aR)) * Math.min(1, Math.abs(vx) / 8);

    const ax = (Fx - Ff * Math.sin(delta)) / CAR.m + P.r * P.vy;
    const ay = (Ff * Math.cos(delta) + Fr) / CAR.m - P.r * vx;
    const rd = (CAR.a * Ff * Math.cos(delta) - CAR.b * Fr) / CAR.Iz;
    let nvx = vx + ax * h;
    if (nvx * vx < 0 && Math.abs(Fd) < 1) nvx = 0;
    P.vx = nvx; P.vy += ay * h; P.r += rd * h;
    // low-speed stabilisation
    const w = Math.max(0, 1 - Math.abs(P.vx) / 5);
    if (w > 0) { const rK = P.vx * Math.tan(delta) / CAR.L; P.r = lerp(P.r, rK, w * Math.min(1, h * 12)); P.vy *= 1 - w * Math.min(1, h * 10); }
    P.r *= 1 - Math.min(0.5, h * 0.35);
    P.psi += P.r * h;
    const sP = Math.sin(P.psi), cP = Math.cos(P.psi);
    P.x += (P.vx * sP + P.vy * cP) * h; P.z += (P.vx * cP - P.vy * sP) * h;
    P.ax = ax; P.ay = ay;
  }
  // wall + surface
  const N2 = nearest(P.x, P.z, P.hint); P.hint = N2.i; P.lat = N2.d;
  if (Math.abs(N2.d) > WALL - 1.0) {
    const sd = N2.d > 0 ? 1 : -1, push = Math.abs(N2.d) - (WALL - 1.0), nx = NXa(N2.i) * sd, nz = NZa(N2.i) * sd;
    P.x -= nx * push; P.z -= nz * push;
    const sP = Math.sin(P.psi), cP = Math.cos(P.psi);
    let wx = P.vx * sP + P.vy * cP, wz = P.vx * cP - P.vy * sP;
    const vn = wx * nx + wz * nz;
    if (vn > 0) { wx -= nx * vn * 1.18; wz -= nz * vn * 1.18; evImpact = Math.max(evImpact, vn); }
    wx *= 0.985; wz *= 0.985;
    P.vx = wx * sP + wz * cP; P.vy = wx * cP - wz * sP; P.r *= 0.92;
  }
  P.grav = Math.abs(P.lat) > HALF + KERB ? 1 : 0;
  // y + attitude
  const fx = Math.sin(P.psi), fz = Math.cos(P.psi);
  const yF = nearest(P.x + fx * 2, P.z + fz * 2, P.hint).y, yB = nearest(P.x - fx * 2, P.z - fz * 2, P.hint).y; nearest(P.x, P.z, P.hint);
  const yc = NR.y;
  P.y = lerp(P.y, yc, 0.6);
  P.pitch = lerp(P.pitch, Math.atan2(yF - yB, 4), 0.25);
  P.roll = lerp(P.roll, clamp(-P.ay * 0.011, -0.07, 0.07), 0.12);
  P.pitchB = lerp(P.pitchB || 0, clamp(P.ax * 0.004, -0.05, 0.05), 0.12);

  // progress
  let ds = N2.s - P.prevS; if (ds > LEN / 2) ds -= LEN; if (ds < -LEN / 2) ds += LEN;
  P.total += ds; P.prevS = ((N2.s % LEN) + LEN) % LEN;
}

function carCollisions() {
  const P = player, sP = Math.sin(P.psi), cP = Math.cos(P.psi);
  const pc = [[P.x + sP * 1.0, P.z + cP * 1.0], [P.x - sP * 1.0, P.z - cP * 1.0]];
  for (const r of rivals) {
    const m = r.model, rs = Math.sin(m.rotation.y), rc = Math.cos(m.rotation.y);
    if (Math.hypot(m.position.x - P.x, m.position.z - P.z) > 6) continue;
    const rcs = [[m.position.x + rs, m.position.z + rc], [m.position.x - rs, m.position.z - rc]];
    for (const a of pc) for (const b of rcs) {
      const dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz), min = 1.95;
      if (d < min && d > 0.001) {
        const nx = dx / d, nz = dz / d, pen = min - d;
        P.x += nx * pen * 0.8; P.z += nz * pen * 0.8; r.o += -(nx * NXa(0) * 0) ;
        const wx = P.vx * sP + P.vy * cP, wz = P.vx * cP - P.vy * sP, vn = wx * nx + wz * nz;
        // rival velocity (along its heading)
        const rvx = rs * r.v, rvz = rc * r.v, rel = (wx - rvx) * nx + (wz - rvz) * nz;
        if (rel < 0) { const j = -(1 + 0.2) * rel * 0.55; const nwx = wx + nx * j, nwz = wz + nz * j; P.vx = nwx * sP + nwz * cP; P.vy = nwx * cP - nwz * sP; r.v = Math.max(0, r.v - j * 0.5 * 0.7); evImpact = Math.max(evImpact, -rel); }
        void vn;
      }
    }
  }
}

function stepRivals(dt) {
  const go = state === 'race' || state === 'finish';
  for (const r of rivals) {
    const tp = trackPoint(r.total, r.o, tmp);
    const gap = player.total - r.total;
    const sk = r.skill * (1 + clamp(gap / 700, -0.12, 0.02));
    // lookahead target: use the min allowed speed over the next stretch
    let tv = go ? tp.v * sk : 0;
    // avoidance: find slower car ahead in the same lane
    let near = null, nd = 1e9;
    const others = rivals.concat([{ total: player.total, o: player.lat, v: Math.max(0, player.vx), isP: true }]);
    for (const q of others) { if (q === r) continue; let d = q.total - r.total; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; if (d > 0 && d < 28 && Math.abs(q.o - r.o) < 2.6 && d < nd) { nd = d; near = q; } }
    let tgt = r.o2;
    if (near) { tgt = near.o > r.o ? clamp(near.o - 3.1, -5.6, 5.6) : clamp(near.o + 3.1, -5.6, 5.6); if (nd < 9) tv = Math.min(tv, near.v * 0.95); }
    else if (Math.abs(r.o - r.o2) < 0.05 && Math.random() < 0.003) r.o2 = rnd(-4.5, 4.5);
    r.o += clamp(tgt - r.o, -2.4 * dt, 2.4 * dt);
    const a = tv > r.v ? 7.5 : -14;
    r.v = clamp(r.v + clamp(tv - r.v, -14 * dt, 7.5 * dt) * 1, 0, 95); void a;
    r.total += r.v * dt;
    const tp2 = trackPoint(r.total, r.o, tmp);
    const m = r.model;
    const yaw = tp2.psi - Math.atan2(r.o - (r.oPrev ?? r.o), Math.max(1, r.v * dt)) * 0; // path heading
    m.position.set(tp2.x, tp2.y, tp2.z);
    const dyaw = wrapAng(yaw - m.rotation.y); m.rotation.y += dyaw * Math.min(1, dt * 14);
    r.oPrev = r.o;
    const slope = Math.atan2(trackPoint(r.total + 2, r.o, {}).y - trackPoint(r.total - 2, r.o, {}).y, 4);
    m.rotation.x = -slope; m.rotation.z = clamp(K[tp2.i] * r.v * 0.05, -0.06, 0.06);
    const ud = m.userData; for (const w of ud.wheels) w.spin.rotation.x += r.v / CAR.wr * dt;
    for (const w of ud.wheels) if (w.front) w.pivot.rotation.y = clamp(K[tp2.i] * 2.6, -0.4, 0.4);
  }
}

function rankNow() { let r = 1; for (const q of rivals) if (q.total > player.total) r++; return r; }

// ------------------------------------------------------------------ HUD
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const hudEls = document.querySelectorAll('.hud');
function showHud(on) { hudEls.forEach((e) => e.classList.toggle('on', on)); }
const mini = $('mini'), mg = mini.getContext('2d');
let mb = null;
{
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < M; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  const sc = 120 / Math.max(x1 - x0, z1 - z0); mb = { x0, z0, sc, ox: 75 - (x1 - x0) * sc / 2, oz: 75 - (z1 - z0) * sc / 2 };
}
const mx = (x) => (x - mb.x0) * mb.sc + mb.ox, mz = (z) => (z - mb.z0) * mb.sc + mb.oz;
function drawMini() {
  mg.clearRect(0, 0, 150, 150);
  mg.strokeStyle = '#ffffffcc'; mg.lineWidth = 4; mg.beginPath();
  for (let i = 0; i <= M; i += 6) { const k = i % M; if (i === 0) mg.moveTo(mx(PX[k]), mz(PZ[k])); else mg.lineTo(mx(PX[k]), mz(PZ[k])); } mg.closePath(); mg.stroke();
  for (const r of rivals) { mg.fillStyle = '#' + r.color.toString(16).padStart(6, '0'); mg.beginPath(); mg.arc(mx(r.model.position.x), mz(r.model.position.z), 3, 0, TAU); mg.fill(); }
  mg.fillStyle = '#ff9a4d'; mg.beginPath(); mg.arc(mx(player.x), mz(player.z), 4.5, 0, TAU); mg.fill(); mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; mg.stroke();
}
function updateHud() {
  const P = player, lap = clamp(Math.floor(P.total / LEN) + 1, 1, LAPS);
  $('pos').textContent = (state === 'finish' ? finishRank : rankNow()) + '/' + NCARS;
  $('lap').textContent = lap + '/' + LAPS;
  $('time').textContent = fmt(state === 'finish' ? finishTime : Math.max(0, raceT));
  $('best').textContent = bestLap ? 'BEST LAP ' + fmt(bestLap) : '';
  $('spd').textContent = Math.round(Math.abs(P.vx) * 3.6);
  $('gear').textContent = P.reverse ? 'R' : Math.abs(P.vx) < 0.3 && !P.thr ? 'N' : String(P.gear + 1);
  $('nos').firstElementChild.style.width = nitro * 100 + '%'; $('nos').firstElementChild.style.background = nitroOn ? '#ffffff' : '#35a7ff';
  $('rpm').firstElementChild.style.width = clamp((P.rpm - 1000) / 6800, 0, 1) * 100 + '%';
  $('rpm').firstElementChild.style.background = P.rpm > 6700 ? '#ff4d4d' : '#4dffa0';
  const m = $('msg');
  if (state === 'count') { m.textContent = countT > 2 ? '3' : countT > 1 ? '2' : countT > 0 ? '1' : 'GO!'; }
  else if (state === 'race' && raceT < 0.9) { m.textContent = 'GO!'; m.style.color = '#4dffa0'; }
  else if (state === 'finish') { m.textContent = 'FINISH!'; m.style.color = '#4dffa0'; }
  else m.textContent = '';
  if (state === 'count') m.style.color = '#ffcf5c';
  $('sub').textContent = state === 'race' && Math.abs(P.lat) > HALF + KERB ? 'OFF TRACK' : '';
  drawMini();
}

// ------------------------------------------------------------------ audio
let ac = null, o1, o2, eg, lp, nz, ng, nb2, wg;
function startAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; eg = ac.createGain(); eg.gain.value = 0;
    o1 = ac.createOscillator(); o1.type = 'sawtooth'; o2 = ac.createOscillator(); o2.type = 'square';
    const g2 = ac.createGain(); g2.gain.value = 0.35; o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(eg); eg.connect(ac.destination); o1.start(); o2.start();
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    nz = ac.createBufferSource(); nz.buffer = buf; nz.loop = true;
    nb2 = ac.createBiquadFilter(); nb2.type = 'bandpass'; nb2.frequency.value = 1600; nb2.Q.value = 1.2; ng = ac.createGain(); ng.gain.value = 0;
    nz.connect(nb2); nb2.connect(ng); ng.connect(ac.destination);
    const nl = ac.createBiquadFilter(); nl.type = 'lowpass'; nl.frequency.value = 400; wg = ac.createGain(); wg.gain.value = 0; nz.connect(nl); nl.connect(wg); wg.connect(ac.destination);
    nz.start();
  } catch (e) { ac = null; }
}
let muted = false;
function audio() {
  if (!ac) return; const P = player, on = !muted && (state === 'race' || state === 'count' || state === 'finish');
  const f = P.rpm / 60 * 2;
  o1.frequency.value = f; o2.frequency.value = f * 2;
  lp.frequency.value = 600 + P.thr * 1400 + P.rpm * 0.12;
  eg.gain.value = on ? 0.04 + P.thr * 0.045 : 0;
  ng.gain.value = on ? clamp((P.slip - 0.1) * 1.2, 0, 0.12) : 0;
  wg.gain.value = on ? (P.grav ? 0.14 : 0) * Math.min(1, Math.abs(P.vx) / 20) + Math.abs(P.vx) * 0.0008 : 0;
  if (evImpact > 2 && on) { thump(clamp(evImpact / 25, 0.05, 0.4)); } evImpact = 0;
}
function thump(v) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(120, ac.currentTime); o.frequency.exponentialRampToValueAtTime(40, ac.currentTime + 0.25);
  g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3); o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.32);
}

// ------------------------------------------------------------------ camera
let camA = 0; const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt) {
  const P = player; const sP = Math.sin(P.psi), cP = Math.cos(P.psi);
  const wvx = P.vx * sP + P.vy * cP, wvz = P.vx * cP - P.vy * sP, sp = Math.hypot(P.vx, P.vy);
  let tgtA = P.psi; if (sp > 6 && P.vx > 0) tgtA = P.psi + wrapAng(Math.atan2(wvx, wvz) - P.psi) * 0.4;
  if (!camInit) { camA = tgtA; camInit = true; }
  camA += wrapAng(tgtA - camA) * Math.min(1, dt * 5);
  const fx = Math.sin(camA), fz = Math.cos(camA);
  let want;
  if (camMode === 1) { camPos.set(P.x + sP * 0.3, P.y + 1.2, P.z + cP * 0.3); camLook.set(P.x + sP * 30, P.y + 0.9, P.z + cP * 30); camera.position.copy(camPos); camera.lookAt(camLook); }
  else {
    const dist = (camMode === 2 ? 12 : 7.4) + sp * 0.018, hgt = camMode === 2 ? 4.6 : 2.5;
    want = new THREE.Vector3(P.x - fx * dist, P.y + hgt, P.z - fz * dist);
    camPos.lerp(want, Math.min(1, dt * 9)); camera.position.copy(camPos);
    camLook.set(P.x + fx * 6, P.y + 1.15, P.z + fz * 6); camera.lookAt(camLook);
  }
  const fov = 60 + nitroFx * 10 + clamp(sp * 0.22, 0, 20) - (camMode === 1 ? 0 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 0.1); camera.updateProjectionMatrix(); }
  // keep above ground
  const gy = groundY(camera.position.x, camera.position.z); if (camera.position.y < gy + 0.6) camera.position.y = gy + 0.6;
}

// ------------------------------------------------------------------ flow
function begin() {
  initRace(); nitro = 1; state = 'count'; showScreen(null); showHud(true); startAudio();
  prevState = 'race'; camPos.set(player.x, player.y + 3, player.z);
}
function showScreen(id) { for (const s of ['menu', 'end', 'pause']) $(s).classList.toggle('on', s === id); }
function togglePause() {
  if (state === 'pause') { state = prevState; showScreen(null); }
  else if (state === 'race' || state === 'count') { prevState = state; state = 'pause'; showScreen('pause'); }
}
function resetToTrack() {
  const P = player, N = nearest(P.x, P.z, -1); trackPoint(N.s, 0, tmp);
  P.x = tmp.x; P.z = tmp.z; P.psi = tmp.psi; P.vx = 0; P.vy = 0; P.r = 0; P.hint = tmp.i; P.steer = 0; P.reverse = false; P.gear = 0; camInit = false;
}
const bestKey = 'tavish-car3d-best';
function getBest() { try { return parseFloat(localStorage.getItem(bestKey)) || 0; } catch (e) { return 0; } }
function setBest(v) { try { localStorage.setItem(bestKey, String(v)); } catch (e) { /* ignore */ } }
function showEnd() {
  if (state !== 'finish') return;
  const best = getBest(); let nb = false;
  if (finishRank === 1 && (!best || finishTime < best)) { setBest(finishTime); nb = true; }
  $('endTitle').textContent = finishRank === 1 ? 'YOU WIN!' : finishRank <= 3 ? 'PODIUM!' : 'RACE OVER';
  $('endPos').textContent = 'Position ' + finishRank + ' of ' + NCARS;
  $('endTime').textContent = 'Time ' + fmt(finishTime) + (bestLap ? '  ·  Best lap ' + fmt(bestLap) : '');
  const b2 = getBest(); $('endBest').textContent = b2 ? (nb ? 'NEW BEST WIN TIME!' : 'Best winning time ' + fmt(b2)) : 'Win a race to set a best time';
  showHud(false); showScreen('end');
}

function update(dt) {
  if (state === 'count') { countT -= dt; if (countT <= 0) { state = 'race'; raceT = 0; lapStart = 0; } }
  else if (state === 'race' || state === 'finish') { if (state === 'race') raceT += dt; }
  stepPlayer(dt);
  stepRivals(dt);
  carCollisions();
  if (state === 'race') {
    const lapNow = Math.floor(player.total / LEN);
    if (lapNow > lastLap && lapNow >= 1 && lapNow < LAPS) { const lt = raceT - lapStart; lapStart = raceT; if (!bestLap || lt < bestLap) bestLap = lt; }
    lastLap = Math.max(lastLap, lapNow);
    if (player.total >= LAPS * LEN) {
      const lt = raceT - lapStart; if (lt > 20 && (!bestLap || lt < bestLap)) bestLap = lt;
      state = 'finish'; finished = true; finishRank = rankNow(); finishTime = raceT; setTimeout(showEnd, 2200);
    }
  }
  // sync visuals
  const P = player, m = playerModel;
  m.position.set(P.x, P.y, P.z); m.rotation.y = P.psi; m.rotation.x = -P.pitch;
  m.userData.body.rotation.z = P.roll; m.userData.body.rotation.x = -P.pitchB;
  for (const w of m.userData.wheels) { w.spin.rotation.x += P.vx / CAR.wr * dt; if (w.front) w.pivot.rotation.y = P.steer * 0.5 / (1 + Math.pow(Math.abs(P.vx) / 24, 1.5)); }
  m.userData.tail.emissiveIntensity = P.brk > 0.1 ? 2.8 : 0.6;
  sun.position.set(P.x + SUN.x * 160, P.y + SUN.y * 160, P.z + SUN.z * 160); sun.target.position.set(P.x, P.y, P.z);
}

// ------------------------------------------------------------------ input / ui
const map = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'gas', w: 'gas', W: 'gas', ArrowDown: 'brake', s: 'brake', S: 'brake', ' ': 'hb', Shift: 'nos', n: 'nos', N: 'nos' };
window.addEventListener('keydown', (e) => {
  if (map[e.key]) { keys[map[e.key]] = 1; e.preventDefault(); }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
  if (e.key === 'm' || e.key === 'M') muted = !muted;
  if ((e.key === 'c' || e.key === 'C') && !e.repeat) camMode = (camMode + 1) % 3;
  if ((e.key === 'r' || e.key === 'R') && player && (state === 'race')) resetToTrack();
  if (e.key === 'Enter' && (state === 'menu' && $('start').style.display !== 'none' || state === 'finish')) begin();
});
window.addEventListener('keyup', (e) => { if (map[e.key]) keys[map[e.key]] = 0; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
const touch = $('touch');
if ('ontouchstart' in window || (window.matchMedia && matchMedia('(pointer:coarse)').matches)) touch.classList.add('on');
touch.querySelectorAll('button').forEach((b) => {
  const k = b.getAttribute('data-k');
  const on = (e) => { if (k === 'cam') { camMode = (camMode + 1) % 3; } else keys[k] = 1; b.classList.add('on'); e.preventDefault(); };
  const off = (e) => { if (k !== 'cam') keys[k] = 0; b.classList.remove('on'); e.preventDefault(); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});
CAR_COLORS.forEach((c, i) => {
  const el = document.createElement('button'); el.className = 'car' + (i === carSel ? ' sel' : ''); el.style.setProperty('--c', '#' + c.c.toString(16).padStart(6, '0'));
  el.innerHTML = '<i></i>' + c.n;
  el.onclick = () => { carSel = i; [...$('cars').children].forEach((x, j) => x.classList.toggle('sel', j === i)); };
  $('cars').appendChild(el);
});
$('start').onclick = begin; $('again').onclick = begin; $('resume').onclick = togglePause;
$('change').onclick = () => { state = 'menu'; showScreen('menu'); showHud(false); };

// ------------------------------------------------------------------ main
carSel = 0;
initRace();
$('loading').style.display = 'none'; $('start').style.display = '';
{ // menu camera
  camera.position.set(player.x + 9, player.y + 3, player.z + 7); camera.lookAt(player.x, player.y + 0.8, player.z);
}
let last = performance.now(), acc = 0, orbit = 0;
const STEP = 1 / 60;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
  if (state === 'menu') {
    orbit += dt * 0.4; const P = player;
    camera.position.set(P.x + Math.sin(orbit) * 8, P.y + 2.6, P.z + Math.cos(orbit) * 8); camera.lookAt(P.x, P.y + 0.8, P.z);
    playerModel.position.set(P.x, P.y, P.z); playerModel.rotation.y = P.psi;
    if (carSel !== menuCar) { menuCar = carSel; scene.remove(playerModel); playerModel = buildCar(CAR_COLORS[carSel].c); scene.add(playerModel); }
    acc = 0;
  } else {
    while (acc >= STEP) { if (state !== 'pause') update(STEP); acc -= STEP; }
    if (state !== 'pause') { updateCamera(dt); updateHud(); audio(); }
  }
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
let menuCar = 0;
requestAnimationFrame(frame);
window.__car = {
  get state() { return state; }, get nitro() { return nitro; }, begin, keys, get P() { return player; }, get LEN() { return LEN; }, rankNow,
  warp() { player.total = LAPS * LEN - 60; },
  look(ahead) { const N = nearest(player.x, player.z, player.hint); const tp = trackPoint(N.s + ahead, 0, {}); return { lat: N.d, hErr: wrapAng(tp.psi - player.psi), pp: wrapAng(Math.atan2(tp.x - player.x, tp.z - player.z) - player.psi), k: K[N.i], v: tp.v }; }
};
