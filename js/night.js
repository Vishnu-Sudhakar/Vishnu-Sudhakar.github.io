// Night edition (21:00–09:00 local) — motion engine v2.
//
// Everything in the 3D scene is a pure function of the (Lenis-smoothed) scroll
// position: the page is a list of keyframes ("scatter" → "vortex" → "wall" → list
// formations → "off" → "orbit"), and between two keyframes every card travels
// along its own curved, staggered path. A light frame-rate-independent spring on
// top removes any jitter. One instanced draw call renders all cards from a poster
// atlas, sorted back-to-front each frame so the RGB-split fringes blend properly.
import * as THREE from 'three';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const isTouch = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasGSAP = !!(window.gsap && window.ScrollTrigger);
if (hasGSAP) gsap.registerPlugin(ScrollTrigger);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------- mount ---------- */
document.body.appendChild($('#nightTpl').content.cloneNode(true));
document.body.classList.remove('is-loading');
document.body.classList.add('is-ready');
document.title = 'Vishnu Sudhakar · Night edition';

/* ---------- smooth scroll ---------- */
let lenis = null;
if (window.Lenis && !isTouch && !reduced) {
  lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
  window.__lenis = lenis;
  if (hasGSAP) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
  else { const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
}
const scrollY0 = () => (lenis ? lenis.animatedScroll : window.scrollY);
$$('.n a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 2, easing: ease }) : t.scrollIntoView({ behavior: 'smooth' });
}));

/* =================== renderer =================== */
const POSTERS = ['p-rag', 'p-quant', 'p-forensics', 'p-o9', 'p-sentiment', 'p-testai', 'p-blink', 'p-qr', 'p-clock', 'p-supply',
  'x-lead', 'x-hypercare', 'x-api', 'x-award', 's-python', 's-o9', 's-langchain', 's-sql', 's-powerbi', 's-n8n', 's-neo4j', 's-figma'];
const canvas = $('#nightGL');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
camera.position.set(0, 0, 12);

let W = 1, H = 1, halfW = 1, halfH = 1, narrow = false;
function resize() {
  W = innerWidth; H = innerHeight; narrow = W <= 900;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  halfH = Math.tan(THREE.MathUtils.degToRad(17.5)) * 12; halfW = halfH * camera.aspect;
}
resize();

/* ---------- poster atlas (one texture, one draw call) ---------- */
const COLS = 6, ROWS = 4, CELL_W = isTouch ? 300 : 420, CELL_H = Math.round(CELL_W * 4 / 3);
const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = COLS * CELL_W; atlasCanvas.height = ROWS * CELL_H;
const actx = atlasCanvas.getContext('2d');
actx.fillStyle = '#e4e4e7'; actx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);
const atlas = new THREE.CanvasTexture(atlasCanvas);
atlas.colorSpace = THREE.SRGBColorSpace;
atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
POSTERS.forEach((n, k) => {
  const img = new Image();
  img.onload = () => { actx.drawImage(img, (k % COLS) * CELL_W, Math.floor(k / COLS) * CELL_H, CELL_W, CELL_H); atlas.needsUpdate = true; };
  img.src = `assets/posters/${n}.svg`;
});

/* ---------- card material ---------- */
const PAD = 1.2, CW = 1.05, CH = 1.4, TAPS = isTouch ? 3 : 6;
const VERT = /* glsl */`
attribute vec2 aCell; attribute vec2 aVel; attribute float aBend; attribute float aOpac;
varying vec2 vUv; varying vec2 vCell; varying vec2 vVel; varying float vOpac; varying float vShade;
uniform float uTime;
void main(){
  vUv = uv; vCell = aCell; vVel = aVel; vOpac = aOpac;
  vec3 p = position;
  float th = 0.;
  if (abs(aBend) > 1e-4) { th = p.x * aBend; p.x = sin(th) / aBend; p.z += (cos(th) - 1.) / aBend; }
  float speed = length(aVel);
  p.z += sin(uv.x * 6.2832 + uTime * 5. + aCell.x * 1.7) * speed * .9;      // paper flutter when moving fast
  vShade = 1. - min(abs(th), 1.2) * .12;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */`
uniform sampler2D uAtlas; uniform vec2 uGrid; uniform vec2 uSize;
varying vec2 vUv; varying vec2 vCell; varying vec2 vVel; varying float vOpac; varying float vShade;
float box(vec2 uv){ vec2 p = (uv - .5) * uSize; vec2 q = abs(p) - uSize * .5 + .07; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .07; return smoothstep(.005, -.005, d); }
vec3 tex(vec2 uv){ uv = clamp(uv, vec2(.003), vec2(.997)); return texture2D(uAtlas, vec2((vCell.x + uv.x) / uGrid.x, (uGrid.y - vCell.y - 1. + uv.y) / uGrid.y)).rgb; }
void main(){
  vec2 uv = (vUv - .5) * ${PAD.toFixed(2)} + .5;
  vec2 o = vVel;
  float aR = 0., aG = 0., aB = 0.; vec3 c = vec3(0.);
  for (int i = 0; i < ${TAPS}; i++) {
    float f = float(i) / ${(TAPS - 1).toFixed(1)};
    vec2 uR = uv + o * (.35 + f), uG = uv + o * f * .5, uB = uv - o * (.35 + f);
    float mR = box(uR), mG = box(uG), mB = box(uB);
    c += vec3(tex(uR).r * mR, tex(uG).g * mG, tex(uB).b * mB);
    aR += mR; aG += mG; aB += mB;
  }
  float k = 1. / ${TAPS.toFixed(1)};
  c *= k; aR *= k; aG *= k; aB *= k;
  float a = max(max(aR, aG), aB) * vOpac;
  if (a < .004) discard;
  vec3 col = vec3(c.r + (1. - aR), c.g + (1. - aG), c.b + (1. - aB));
  if (!gl_FrontFacing) col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), .4) * .9;
  gl_FragColor = vec4(col * vShade, a);
  #include <colorspace_fragment>
}`;

const N = isTouch || narrow ? 30 : 64;
// hero slots: [x, y] in screen units (-1..1), depth, scale — the headline corners stay clear
const SLOTS = [[-.06, .52, -1, 1], [.13, .2, -4, .8], [-.46, .02, -2, .85], [-.9, -.18, -.4, 1.1], [.55, .02, -2.5, .9], [.97, .97, .4, 1],
  [-.3, -.55, -1.5, .95], [.24, -.74, -.8, 1], [.76, -.55, -2, .9], [-.7, -.76, -3, .8], [.02, -.12, -7, .7], [-.2, .92, -6, .6],
  [.46, .66, -9, .6], [-.6, .62, -10, .6], [1.02, -.16, -1, 1], [-1.02, .96, .3, 1], [.58, -.98, .5, 1.1], [-.05, -.94, -4, .75]];
const SLOTS_M = [[.72, .7, -1.5, .85], [-.5, .32, -2, .9], [.36, .24, -3.5, .8], [.96, .08, -.2, 1], [-.05, .48, -6, .7],
  [.86, -.42, -1, .9], [-.99, .18, -.5, .95], [.62, -1, .3, 1.05], [-.98, -1.04, 0, 1], [.46, .52, -8, .55]];
const geo = new THREE.PlaneGeometry(CW * PAD, CH * PAD, 24, 1);
const attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
const aCell = attr(2), aVel = attr(2), aBend = attr(1), aOpac = attr(1);
geo.setAttribute('aCell', aCell); geo.setAttribute('aVel', aVel); geo.setAttribute('aBend', aBend); geo.setAttribute('aOpac', aOpac);
const uniforms = { uAtlas: { value: atlas }, uGrid: { value: new THREE.Vector2(COLS, ROWS) }, uSize: { value: new THREE.Vector2(CW, CH) }, uTime: { value: 0 } };
const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
const mesh = new THREE.InstancedMesh(geo, mat, N);
mesh.frustumCulled = false;
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(mesh);

/* ---------- cards ---------- */
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry(11);
const cards = [];
for (let i = 0; i < N; i++) {
  const seed = { a: rnd(), b: rnd(), c: rnd(), d: rnd(), e: rnd(), f: rnd() };
  const poster = (i * 7) % POSTERS.length;
  cards.push({
    i, seed, poster, cell: [poster % COLS, Math.floor(poster / COLS)],
    // the stagger delay runs as a wave through the deck, with a little noise
    d: clamp((i / N) * 0.75 + seed.a * 0.25),
    arc: new THREE.Vector3((seed.b - .5) * 3.2, (seed.c - .5) * 2.2, 2.2 + seed.d * 3.5),
    axis: new THREE.Vector3(seed.e - .5, 1, seed.f - .5).normalize(),
    tumble: (seed.a - .5) * 2.4,
    flutter: (seed.c - .5) * 0.9,
    pos: new THREE.Vector3((seed.a - .5) * 30, (seed.b - .5) * 18, -40 - seed.c * 20),
    q: new THREE.Quaternion(), s: 0.001, b: 0, o: 0,
    ndc: null, vel: new THREE.Vector2(), viewZ: 0, imp: new THREE.Vector3(), spinImp: 0,
  });
}

/* =================== formations =================== */
// Each writes a target pose into `out`: position, quaternion, scale, bend (1/radius in card space), opacity.
const mk = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, b: 0, o: 1 });
const A = mk(), B = mk(), T = mk();
const _e = new THREE.Euler(), _e2 = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
function put(o, x, y, z, rx, ry, rz, s = 1, b = 0, op = 1) { o.p.set(x, y, z); _e.set(rx, ry, rz); o.q.setFromEuler(_e); o.s = s; o.b = b; o.o = op; return o; }
function grouped(o, lx, ly, lz, gx, gy, gz, ox, oy, oz, rx, ry, rz, s = 1, b = 0, op = 1) {
  _e2.set(gx, gy, gz); _q2.setFromEuler(_e2);
  o.p.set(lx, ly, lz).applyQuaternion(_q2).add(_v2.set(ox, oy, oz));
  _e.set(rx, ry, rz); o.q.setFromEuler(_e).premultiply(_q2);
  o.s = s; o.b = b; o.o = op; return o;
}
const ctx = { t: 0, pv: 0, pw: 0, pl: 0, spin: 0 };
const S = () => (narrow ? 0.62 : 1);
const LC = () => (narrow ? [0, halfH * 0.4, 0] : [halfW * 0.44, 0, 0]);
function park(c, o) { const s = c.seed, [cx, cy] = LC(); return put(o, cx + (s.a - .5) * 3, cy + (s.b - .5) * 2.4, -16 - s.c * 6, (s.d - .5) * 2, (s.e - .5) * 2, 0, .45, 0, 0); }

const F = {
  scatter(c, o) { // hero: hand-placed slots at different depths; the rest wait far back
    const s = c.seed, i = c.i, t = ctx.t, slots = narrow ? SLOTS_M : SLOTS;
    if (i >= slots.length) return put(o, (s.a - .5) * halfW * 2.6, (s.b - .5) * halfH * 2.6, -26 - s.c * 14, (s.d - .5) * 2, (s.e - .5) * 2, 0, .7, 0, 0);
    const [nx, ny, z0, sc] = slots[i];
    const z = z0 + Math.sin(t * .3 + s.f * 6.3) * .35;
    const hh = Math.tan(THREE.MathUtils.degToRad(17.5)) * (12 - z), hw = hh * camera.aspect;
    const x = nx * hw + Math.sin(t * .42 + s.d * 6.3) * .12, y = ny * hh + Math.cos(t * .36 + s.e * 6.3) * .15;
    return put(o, x, y, z, (s.e - .5) * 1.0 + Math.sin(t * .5 + s.a * 6) * .1, (s.f - .5) * 1.4 + Math.cos(t * .4 + s.b * 6) * .14, (s.a - .5) * .6,
      sc * (narrow ? .78 : 1), (s.f - .5) * .45, 1);
  },
  vortex(c, o) { // one dense carousel that unwinds into a rising helix
    const P = ctx.pv, h = smooth(0.25, 0.85, P), k = c.i / N;
    const a = k * Math.PI * 2 * (1 + h * 1.5) + ctx.spin + P * Math.PI * 1.8 + ctx.t * 0.05;
    const R = (3.0 + h * 0.5) * S(), y = (k - .5) * 3.1 * h * (narrow ? .8 : 1);
    const sc = (0.7 - h * 0.08) * S();
    return grouped(o, Math.sin(a) * R, y, Math.cos(a) * R, 0.24 + h * .1, 0, 0, 0, 0.1 + h * .45, -3.4, 0, a, 0, sc, sc / R, 1);
  },
  wall(c, o) { // tilted poster wall flowing diagonally, with a slow wave running through it
    const P = ctx.pw, t = ctx.t, cols = narrow ? 5 : 8, col = c.i % cols, row = Math.floor(c.i / cols), rows = Math.ceil(N / cols);
    const wave = Math.sin(col * .55 + row * .42 - t * .9);
    const lx = (col - (cols - 1) / 2) * 1.18, ly = ((rows - 1) / 2 - row) * 1.55 + P * 4.4 - 1.2, lz = wave * .16;
    const [ox, oy, oz] = narrow ? [0, halfH * .36, -3] : [-halfW * .44, 0, -2];
    return grouped(o, lx, ly, lz, -0.48, 0.64, 0.34, ox, oy, oz, 0, 0, 0, narrow ? .72 : 1, wave * .1, 1);
  },
  carousel(c, o) {
    if (c.i >= 26) return park(c, o);
    const [cx, cy] = LC(), k = c.i / 26, a = k * Math.PI * 2 + ctx.t * .22, R = 2.0 * S(), sc = .6 * S();
    return grouped(o, Math.sin(a) * R, 0, Math.cos(a) * R, .2, 0, 0, cx, cy, -2.3, 0, a, 0, sc, sc / R, 1);
  },
  ring(c, o) {
    if (c.i >= 32) return park(c, o);
    const [cx, cy] = LC(), outer = c.i < 20, idx = outer ? c.i : c.i - 20, cnt = outer ? 20 : 12;
    const R = (outer ? 2.05 : 1.2) * S(), a = idx / cnt * Math.PI * 2 + ctx.t * (outer ? .14 : -.2);
    return put(o, cx + Math.cos(a) * R, cy + Math.sin(a) * R, Math.sin(a * 3 + ctx.t) * .15, 0, 0, a - Math.PI / 2, (outer ? .42 : .34) * S(), 0, 1);
  },
  grid(c, o) {
    if (c.i >= 30) return park(c, o);
    const [cx, cy] = LC(), cols = narrow ? 5 : 6, col = c.i % cols, row = Math.floor(c.i / cols), rows = Math.ceil(30 / cols);
    const gx = col - (cols - 1) / 2, gy = (rows - 1) / 2 - row, dist = Math.hypot(gx, gy);
    const ripple = Math.sin(dist * 1.6 - ctx.t * 2.4);
    return grouped(o, gx * .62 * S(), gy * .82 * S(), ripple * .2, .14, -.34, .04, cx, cy, 0, 0, 0, 0, .5 * S(), ripple * .12, 1);
  },
  roll(c, o) {
    if (c.i >= 24) return park(c, o);
    const [cx, cy] = LC(), col = c.i % 3, idx = Math.floor(c.i / 3);
    const a = idx / 8 * Math.PI * 2 + ctx.t * .35 + col * .4, R = 1.85 * S();
    return put(o, cx + (col - 1) * .78 * S(), cy + Math.sin(a) * R, Math.cos(a) * R - 1.6, -a, 0, 0, .5 * S(), 0, 1);
  },
  field(c, o) {
    if (c.i >= 40) return park(c, o);
    const [cx, cy] = LC(), col = c.i % 5, row = Math.floor(c.i / 5), step = 1.3;
    const z = 1.6 - row * step + ((ctx.t * .5) % step);
    return put(o, cx + (col - 2) * .95 * S(), cy - 1.25 * S() + Math.sin(col + ctx.t) * .05, z, -1.18, 0, 0, .62 * S(), 0, clamp((z + 8.5) / 4));
  },
  trail(c, o) {
    if (c.i >= 30) return park(c, o);
    const [cx, cy] = LC(), k = c.i / 29, a = (k - .5) * 2.4 + Math.sin(ctx.t * .5) * .08;
    const R = 2.6 * S() + Math.sin(k * 9 - ctx.t * 2.2) * .14;
    return put(o, cx + Math.sin(a) * R, cy + Math.cos(a) * R - 1.7 * S(), -k * .4, 0, 0, -a, .52 * S(), 0, 1);
  },
  stack(c, o) {
    if (c.i >= 24) return park(c, o);
    const [cx, cy] = LC(), s = c.seed, k = c.i / 24, spread = 1.1 + Math.sin(ctx.t * .8) * .14, fan = (k - .5) * spread;
    return put(o, cx + Math.sin(fan) * 1.2 * S() + (s.a - .5) * .1, cy - Math.cos(fan) * .3 + (s.b - .5) * .1, k * .5, 0, 0, -fan * .6 + (s.c - .5) * .12, .7 * S(), 0, 1);
  },
  off(c, o) { // blown up and away while the solid panels are on screen
    const s = c.seed;
    return put(o, (s.a - .5) * halfW * 2.4, halfH * 1.8 + s.b * 4, -3 - s.c * 7, (s.d - .5) * 2.4, (s.e - .5) * 3, (s.f - .5) * 2, .72 * S(), (s.a - .5) * .6, 0);
  },
  orbit(c, o) { // contact: posters orbit the headline; on desktop the first ones chase the cursor
    if (c.i >= 30) return park(c, o);
    const s = c.seed, k = c.i / 30, a = k * Math.PI * 2 + ctx.t * .09;
    const rx = halfW * (narrow ? .92 : .86), ry = halfH * (narrow ? .86 : .84);
    put(o, Math.cos(a) * rx, Math.sin(a) * ry, -Math.sin(a) * 1.4 - 1.6, (s.e - .5) * .5, -Math.cos(a) * .6, Math.sin(a + ctx.t) * .3, (narrow ? .78 : .58) * S(), (s.f - .5) * .4, 1);
    if (trail.w > .001 && c.i < TRAIL_N) {
      const h = trail.pts[Math.min(trail.pts.length - 1, c.i * 3)];
      if (h) { o.p.lerp(_v.set(h.x, h.y, 1 - c.i * .12), trail.w); o.s += (.5 - o.s) * trail.w; }
    }
    return o;
  },
};

/* =================== scroll keyframes =================== */
let keys = [], ranges = {}, listSeg = 1, listTop = 0, listForms = [];
function topOf(el) { return el.getBoundingClientRect().top + window.scrollY; }
function buildKeys() {
  const vh = innerHeight, K = [];
  const push = (y, f, amp = 1) => K.push({ y, f, amp });
  const vor = $('.n-vortex'), spl = $('.n-split'), lst = $('.n-list'), car = $('.n-career'), con = $('.n-contact');
  push(0, 'scatter'); push(vh * 0.1, 'scatter');
  const vT = topOf(vor), vH = vor.offsetHeight;
  push(vT + vh * 0.3, 'vortex', 1.15); push(vT + vH - vh * 1.1, 'vortex');
  const sT = topOf(spl), sH = spl.offsetHeight;
  push(sT + vh * 0.12, 'wall', 1); push(sT + sH - vh * 0.85, 'wall');
  const lT = topOf(lst), lH = lst.offsetHeight, items = $$('#nList li');
  listTop = lT; listSeg = (lH - vh) / items.length; listForms = items.map(li => li.dataset.form);
  items.forEach((li, i) => { const a = lT + listSeg * i; push(i === 0 ? a + vh * 0.05 : a, li.dataset.form, i === 0 ? 1 : .5); push(a + listSeg * .62, li.dataset.form); });
  const cT = topOf(car); push(cT + vh * 0.2, 'off', .8);
  const ctT = topOf(con); push(ctT - vh * 0.35, 'off'); push(ctT + vh * 0.1, 'orbit', 1); push(1e9, 'orbit');
  for (let k = 1; k < K.length; k++) if (K[k].y <= K[k - 1].y) K[k].y = K[k - 1].y + 1;
  keys = K;
  ranges = { vortex: [vT, vT + vH - vh], wall: [sT - vh, sT + sH] };
}
const prog = (y, [a, b]) => clamp((y - a) / Math.max(b - a, 1));

/* =================== interaction =================== */
const mouse = new THREE.Vector2(0, 0), mouseT = new THREE.Vector2(0, 0);
let mouseIn = false, lastMove = 0;
const TRAIL_N = isTouch ? 0 : 14;
const trail = { pts: [], w: 0 };
let dragVel = 0, dragging = false, dragX = 0;
if (!isTouch) {
  addEventListener('pointermove', e => {
    mouseT.set(e.clientX / W * 2 - 1, -(e.clientY / H * 2 - 1)); mouseIn = true; lastMove = performance.now();
    if (dragging) { dragVel += (e.clientX - dragX) * 0.0009; dragX = e.clientX; }
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouseIn = false; });
  addEventListener('pointerdown', e => { if (state.inVortex && !e.target.closest('a,button,input')) { dragging = true; dragX = e.clientX; document.body.classList.add('n-grabbing'); } });
  addEventListener('pointerup', () => { dragging = false; document.body.classList.remove('n-grabbing'); });
}
const state = { inVortex: false, heroW: 1 };
const dragHint = $('#nDrag');
// hero: click / tap empty space and the posters burst away from that point, then drift home
addEventListener('pointerdown', e => {
  if (state.heroW < .5 || e.target.closest('a,button,input,form')) return;
  const px = e.clientX / W * 2 - 1, py = -(e.clientY / H * 2 - 1);
  cards.forEach(c => {
    if (c.o < .3) return;
    ndc.copy(c.pos).project(camera);
    const dx = (ndc.x - px) * camera.aspect, dy = ndc.y - py, d = Math.hypot(dx, dy) + .05;
    const f = Math.min(1.6, .9 / d) * (isTouch ? .6 : 1);
    c.imp.add(_v.set(dx / d * f * 1.6, dy / d * f * 1.6, f * 1.2));
    c.spinImp += (c.seed.e - .5) * 3 * f;
  });
});

/* =================== frame =================== */
const clock = new THREE.Clock();
const m4 = new THREE.Matrix4(), _s = new THREE.Vector3(), ndc = new THREE.Vector3();
const order = Array.from({ length: N }, (_, i) => i);
let running = true, first = true;

function pose(c, Y) {
  // locate the keyframe segment for this scroll position
  let k = 0; while (k < keys.length - 2 && keys[k + 1].y <= Y) k++;
  const K0 = keys[k], K1 = keys[k + 1];
  const u = clamp((Y - K0.y) / (K1.y - K0.y));
  F[K0.f](c, A);
  if (K0.f === K1.f || u <= 0) return copy(T, A);
  F[K1.f](c, B);
  const st = 0.6;
  const e = ease(clamp(u * (1 + st) - c.d * st));
  const lift = Math.sin(Math.PI * e) * K1.amp;
  T.p.lerpVectors(A.p, B.p, e).addScaledVector(c.arc, lift);
  T.q.slerpQuaternions(A.q, B.q, e);
  if (lift) T.q.multiply(_q.setFromAxisAngle(c.axis, lift * c.tumble));
  T.s = A.s + (B.s - A.s) * e;
  T.b = A.b + (B.b - A.b) * e + lift * c.flutter;
  T.o = A.o + (B.o - A.o) * e;
  return T;
}
function copy(o, src) { o.p.copy(src.p); o.q.copy(src.q); o.s = src.s; o.b = src.b; o.o = src.o; return o; }

function frame() {
  if (!running) return;
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  ctx.t = t; uniforms.uTime.value = t;
  const Y = scrollY0();
  ctx.pv = prog(Y, ranges.vortex); ctx.pw = prog(Y, ranges.wall);
  // drag spin with inertia
  ctx.spin += dragVel; dragVel *= Math.exp(-dt * 2.6);
  // cursor trail (contact section)
  const inContact = keys.length && Y >= keys[keys.length - 2].y;
  trail.w += ((inContact && mouseIn && performance.now() - lastMove < 1600 ? 1 : 0) - trail.w) * (1 - Math.exp(-dt * 3));
  if (TRAIL_N) {
    trail.pts.unshift({ x: mouse.x * halfW * 1.2, y: mouse.y * halfH * 1.2 });
    if (trail.pts.length > TRAIL_N * 3 + 2) trail.pts.pop();
  }
  // which formation are we in? (for drag + hero cursor repel)
  let k = 0; while (k < keys.length - 2 && keys[k + 1].y <= Y) k++;
  state.inVortex = keys[k].f === 'vortex' || keys[k + 1].f === 'vortex' && Y > keys[k].y + (keys[k + 1].y - keys[k].y) * .5;
  dragHint.classList.toggle('is-on', !isTouch && state.inVortex && ctx.pv > .05 && ctx.pv < .9);
  const heroW = state.heroW = keys[k].f === 'scatter' ? 1 - clamp((Y - keys[k].y) / (keys[k + 1].y - keys[k].y)) * (keys[k + 1].f === 'scatter' ? 0 : 1) : 0;

  mouse.lerp(mouseT, 1 - Math.exp(-dt * 4));
  camera.position.x = mouse.x * 0.35; camera.position.y = mouse.y * 0.22 - ctx.pv * 0.4 * (state.inVortex ? 1 : 0);
  camera.lookAt(0, 0, -1);
  camera.updateMatrixWorld();

  const lam = reduced ? 30 : first ? 3.2 : 9;
  for (let i = 0; i < N; i++) {
    const c = cards[i];
    const tg = pose(c, Y);
    // hero: cards lean away from the cursor
    if (heroW > 0 && mouseIn && tg.o > .5) {
      ndc.copy(tg.p).project(camera);
      const dx = (ndc.x - mouse.x) * camera.aspect, dy = ndc.y - mouse.y, dd = Math.hypot(dx, dy);
      if (dd < .45) {
        const f = (1 - dd / .45) ** 2 * heroW;
        tg.p.x += dx / (dd + 1e-4) * f * 1.1; tg.p.y += dy / (dd + 1e-4) * f * 1.1; tg.p.z += f * .8;
        tg.q.multiply(_q.setFromEuler(_e.set(-dy * f * 1.5, dx * f * 1.5, 0)));
      }
    }
    if (c.spinImp || c.imp.lengthSq() > 1e-6) {
      tg.p.add(c.imp); tg.q.multiply(_q.setFromAxisAngle(c.axis, c.spinImp));
      const dmp = Math.exp(-dt * 1.8); c.imp.multiplyScalar(dmp); c.spinImp *= dmp; if (Math.abs(c.spinImp) < 1e-4) c.spinImp = 0;
    }
    const kk = 1 - Math.exp(-dt * (lam * (first ? (0.6 + c.seed.b * 0.8) : 1)));
    c.pos.lerp(tg.p, kk); c.q.slerp(tg.q, kk);
    c.s += (tg.s - c.s) * kk; c.b += (tg.b - c.b) * kk; c.o += (tg.o - c.o) * kk;
    // screen-space velocity → chromatic smear + flutter
    ndc.copy(c.pos).project(camera);
    if (!c.ndc) c.ndc = new THREE.Vector2(ndc.x, ndc.y);
    const norm = 1 / Math.max(dt * 60, .25);
    const vx = (ndc.x - c.ndc.x) * norm, vy = (ndc.y - c.ndc.y) * norm;
    c.ndc.set(ndc.x, ndc.y);
    c.vel.x += (clamp(-vx * 1.5, -.09, .09) - c.vel.x) * .35;
    c.vel.y += (clamp(-vy * 1.5, -.09, .09) - c.vel.y) * .35;
    c.viewZ = _v.copy(c.pos).applyMatrix4(camera.matrixWorldInverse).z;
  }
  if (first && t > 2.2) first = false;
  // back-to-front so transparent fringes blend correctly
  order.sort((a, b) => cards[a].viewZ - cards[b].viewZ);
  for (let slot = 0; slot < N; slot++) {
    const c = cards[order[slot]];
    m4.compose(c.pos, c.q, _s.setScalar(Math.max(c.s, 1e-4)));
    mesh.setMatrixAt(slot, m4);
    aCell.setXY(slot, c.cell[0], c.cell[1]);
    aVel.setXY(slot, c.vel.x, c.vel.y);
    aBend.setX(slot, c.b);
    aOpac.setX(slot, clamp(c.o));
  }
  mesh.instanceMatrix.needsUpdate = true;
  aCell.needsUpdate = aVel.needsUpdate = aBend.needsUpdate = aOpac.needsUpdate = true;
  renderer.render(scene, camera);
  updateDom(Y, dt);
  requestAnimationFrame(frame);
}

/* =================== DOM motion =================== */
// split text into letters (keeps <br>, <em>, <b>), so headings can fade in letter by letter
function splitChars(el) {
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(w => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
        const word = document.createElement('span'); word.className = 'n-w';
        for (const ch of w) { const s = document.createElement('span'); s.className = 'n-c'; s.textContent = ch; word.appendChild(s); }
        frag.appendChild(word);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
  });
  walk(el);
  return $$('.n-c', el);
}
const heroChars = $$('.n-hero__title > span > span').map(splitChars);
const scrubHeads = $$('.n-split h2, .n-contact h2, .n-foot__line').map(h => ({ el: h, chars: splitChars(h) }));

const listEl = $('#nList'), listItems = $$('#nList li'), listDesc = $('#nListDesc');
let listIdx = -1;
const ruler = $('.n-ruler__ticks'), mark = $('.n-ruler__mark');
let docH = 1;
function updateDom(Y) {
  // list picker: the active line sits on a fixed baseline and the list slides under it
  if (listItems.length) {
    const vh = innerHeight, local = (Y - listTop) / listSeg;
    const i0 = clamp(Math.floor(local), 0, listItems.length - 1);
    const within = local - Math.floor(local);
    const f = local < 0 ? 0 : clamp(i0 + (i0 < listItems.length - 1 ? ease(clamp((within - .62) / .38)) : 0), 0, listItems.length - 1);
    const ih = listItems[0].offsetHeight || 80;
    listEl.style.transform = `translate3d(0, ${(vh * (narrow ? .62 : .42) - ih * .5 - f * ih).toFixed(1)}px, 0)`;
    const gap = narrow ? 70 : 78; // room under the active line for its description
    listItems.forEach((li, i) => {
      const d = Math.abs(i - f);
      li.style.transform = `translate3d(0, ${(gap * clamp(i - f)).toFixed(1)}px, 0)`;
      li.style.opacity = (1 - Math.min(d, 3) * .3).toFixed(3);
      li.style.color = d < .5 ? '#1d1d1f' : '';
      li.classList.toggle('is-on', d < .5);
    });
    const idx = Math.round(f), frac = Math.abs(f - idx);
    if (idx !== listIdx) { listIdx = idx; listDesc.textContent = listItems[idx].querySelector('p').textContent; }
    const vis = 1 - clamp(frac * 3.2);
    listDesc.style.opacity = vis.toFixed(3);
    listDesc.style.transform = `translate3d(0, ${((1 - vis) * 14).toFixed(1)}px, 0)`;
  }
  // scroll ruler on the right edge
  ruler.style.backgroundPositionY = `${(-Y * .35).toFixed(1)}px`;
  mark.style.transform = `translateY(${(clamp(Y / docH) * (innerHeight - 40)).toFixed(1)}px)`;
}

function setupGSAP() {
  if (!hasGSAP) { heroChars.flat().forEach(c => { c.style.opacity = 1; }); return; }
  // intro: headline letters rise, cards fly in from deep space (in the frame loop)
  gsap.from(heroChars.flat(), { yPercent: 110, rotate: 6, opacity: 0, duration: 1.4, stagger: .025, ease: 'expo.out', delay: .15 });
  gsap.from('.n-note, .n-scroll', { y: 24, opacity: 0, duration: 1.2, stagger: .1, ease: 'expo.out', delay: .7 });
  gsap.from('.n-nav', { y: -30, opacity: 0, duration: 1.2, ease: 'expo.out', delay: .3 });
  // hero headline halves part as the cards rush in
  gsap.timeline({ scrollTrigger: { trigger: '.n-hero', start: 'top top', end: 'bottom top', scrub: true } })
    .to('.n-hero__l', { xPercent: -45, opacity: 0, filter: 'blur(10px)', ease: 'power2.in' }, 0)
    .to('.n-hero__r', { xPercent: 45, opacity: 0, filter: 'blur(10px)', ease: 'power2.in' }, 0)
    .to('.n-note, .n-scroll', { y: -60, opacity: 0, stagger: .05, ease: 'power1.in' }, 0);
  // headings darken letter by letter while scrolling
  scrubHeads.forEach(({ el, chars }) => {
    gsap.fromTo(chars, { opacity: .12 }, { opacity: 1, stagger: .04, ease: 'none', scrollTrigger: { trigger: el, start: 'top 85%', end: 'top 35%', scrub: true } });
  });
  // vortex caption + counter
  const cnt = $('#nCount'), co = { v: 0 };
  gsap.fromTo('.n-vortex__cap', { opacity: 0, y: 40 }, { opacity: 1, y: 0, ease: 'none', scrollTrigger: { trigger: '.n-vortex', start: 'top 70%', end: 'top 20%', scrub: true } });
  ScrollTrigger.create({ trigger: '.n-vortex', start: 'top 50%', end: 'bottom bottom', onUpdate: s => { co.v = Math.round(clamp(s.progress * 2.2) * POSTERS.length); cnt.textContent = co.v; } });
  gsap.from('.n-split__notes p, .n-split .n-pill', { y: 50, opacity: 0, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.n-split', start: 'top 60%', end: 'top 15%', scrub: true } });
  // list block slides in
  gsap.fromTo('.n-list__pin', { opacity: 0 }, { opacity: 1, ease: 'none', scrollTrigger: { trigger: '.n-list', start: 'top 80%', end: 'top 30%', scrub: true } });
  // career panel tilts up into place
  gsap.fromTo('.n-app', { rotateX: 22, y: 140, scale: .92, opacity: 0, transformPerspective: 1400, transformOrigin: '50% 100%' },
    { rotateX: 0, y: 0, scale: 1, opacity: 1, ease: 'none', scrollTrigger: { trigger: '.n-career', start: 'top 95%', end: 'top 30%', scrub: true } });
  const head = $('#nPlayhead');
  ScrollTrigger.create({
    trigger: '.n-career', start: 'top 60%', end: 'bottom 40%', scrub: true,
    onUpdate: s => {
      const pct = 30 + s.progress * 68;
      head.style.left = `calc(46px + (100% - 56px) * ${pct / 100})`;
      const role = pct > 83 && pct < 90 ? 3 : pct >= 70 ? 0 : pct >= 55 ? 1 : 2;
      if (role !== currentRole) selectRole(role);
    },
  });
  ScrollTrigger.create({ trigger: '.n-career', start: 'top 70%', once: true, onEnter: () => scrambleIn($('#nScr')) });
  // skills posters deal in like cards
  gsap.fromTo('.n-skills__grid figure', { y: 160, rotate: (i) => (i % 2 ? 8 : -8), opacity: 0 },
    { y: 0, rotate: 0, opacity: 1, stagger: .06, ease: 'none', scrollTrigger: { trigger: '.n-skills', start: 'top 85%', end: 'top 20%', scrub: true } });
  ScrollTrigger.create({ trigger: '.n-skills', start: 'top 70%', once: true, onEnter: runChat });
  gsap.fromTo('.n-contact .n-pill', { y: 60, opacity: 0, scale: .9 }, { y: 0, opacity: 1, scale: 1, ease: 'none', scrollTrigger: { trigger: '.n-contact', start: 'top 60%', end: 'top 20%', scrub: true } });
  gsap.fromTo('.n-foot__mark span', { yPercent: 70 }, { yPercent: 12, ease: 'none', scrollTrigger: { trigger: '.n-foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  gsap.fromTo('.n-foot__mark img', { rotate: -14, yPercent: 60 }, { rotate: 0, yPercent: 18, ease: 'none', scrollTrigger: { trigger: '.n-foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}

/* ---------- magnetic pills + tilting skill posters ---------- */
if (!isTouch && hasGSAP) {
  $$('.n-pill').forEach(el => {
    const xTo = gsap.quickTo(el, 'x', { duration: .6, ease: 'elastic.out(1,.45)' }), yTo = gsap.quickTo(el, 'y', { duration: .6, ease: 'elastic.out(1,.45)' });
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * .3); yTo((e.clientY - r.top - r.height / 2) * .4); });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
  $$('.n-skills__grid figure').forEach(fg => {
    const img = $('img', fg);
    fg.addEventListener('pointermove', e => {
      const r = fg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      img.style.transform = `perspective(700px) rotateY(${px * 18}deg) rotateX(${-py * 18}deg) translateZ(20px)`;
    });
    fg.addEventListener('pointerleave', () => { img.style.transform = ''; });
  });
}

/* ---------- career roles ---------- */
const ROLES = [
  { poster: 'x-lead', title: 'Software Developer II · Config Lead', meta: 'UST · Oct 2023 – present', pts: ['Automated Data Readiness Checks before data loads into the o9 tenant', 'AI agents and prompt templates for internal tools', 'Python & VBA automation: one workflow went from 3 hrs to 20 mins', 'o9 Academy certifications'] },
  { poster: 'x-hypercare', title: 'Software Developer I · Supply Chain Developer', meta: 'UST · Sony programme · Jul 2022 – Oct 2023', pts: ['Led 3 consultants through Hypercare after go-live', 'IBPL, JavaScript & Python: action buttons, procedures, active rules, plug-ins', '30+ functional defects fixed, Jira incidents closed within 2 days', 'SSIS lineage into the Graph Cube'] },
  { poster: 'x-api', title: 'Associate Software Developer · Backend', meta: 'UST · NetApp · Jul 2021 – Jul 2022', pts: ['REST APIs in Node.js & TypeScript for performance monitoring tools', '3 major release cycles delivered on time', 'AWS-based backend workflows'] },
  { poster: 'x-award', title: 'Sony Spotlight Award', meta: 'Dec 2024', pts: ['Recognised for outstanding contributions to automation and workflow optimisation'] },
];
let currentRole = -1;
function selectRole(i) {
  const prev = currentRole; currentRole = i;
  const r = ROLES[i], img = $('#nPoster');
  if (prev >= 0) {
    img.classList.add('is-swap');
    setTimeout(() => { img.src = `assets/posters/${r.poster}.svg`; img.classList.remove('is-swap'); }, 260);
  }
  $('#nInspect').innerHTML = `<span class="n-app__label">Inspector</span><h4>${r.title}</h4><span class="n-meta">${r.meta}</span><ul>${r.pts.map(p => `<li>${p}</li>`).join('')}</ul>`;
  $$('.n-role').forEach(b => b.classList.toggle('is-on', +b.dataset.role === i));
  $$('.n-clip[data-role]').forEach(b => b.classList.toggle('is-on', +b.dataset.role === i));
}
selectRole(0);
$$('.n-role, .n-clip[data-role]').forEach(b => b.addEventListener('click', () => selectRole(+b.dataset.role)));

function scrambleIn(el) {
  const txt = el.textContent, glyphs = 'abcdefghijklmnopqrstuvwxyz';
  let f = 0;
  const run = () => {
    el.innerHTML = txt.split('').map((ch, i) => (ch === ' ' ? ' ' : i < f / 3 ? ch : `<span class="s-off">${glyphs[Math.floor(Math.random() * glyphs.length)]}</span>`)).join('');
    if (f++ < txt.length * 3) requestAnimationFrame(run); else el.textContent = txt;
  };
  run();
}

/* ---------- scripted chat ---------- */
const CHAT = [
  ['q', 'What do you actually do?'],
  ['a', 'I configure and extend the o9 platform for supply chain planning teams, and build AI agents that automate the boring parts.'],
  ['q', "What's in your stack?"],
  ['a', 'o9 · IBPL · Python · R · SQL · SSIS · LangChain · N8N · Power BI · Neo4j · Figma.'],
  ['q', 'Something you shipped that you like?'],
  ['a', 'A RAG bot that answers questions over my own documents from Telegram, with sources cited. Plus a backtester over 22 years of gold data.'],
];
let chatStarted = false;
async function runChat() {
  if (chatStarted) return; chatStarted = true;
  const log = $('#nChat');
  const add = (who, text, typing) => { const d = document.createElement('div'); d.className = `n-msg n-msg--${who}${typing ? ' n-msg--typing' : ''}`; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  for (const [who, text] of CHAT) {
    if (who === 'a') { const ty = add('a', '···', true); await wait(reduced ? 0 : 700); ty.remove(); }
    add(who, text); await wait(reduced ? 0 : who === 'q' ? 500 : 900);
  }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
$('#nAsk').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#nAskInput').value.trim(); if (!q) return;
  location.href = `mailto:vishnusudhakar097@gmail.com?subject=${encodeURIComponent('Question from your site')}&body=${encodeURIComponent(q)}`;
});

/* ---------- boot ---------- */
function relayout() { resize(); buildKeys(); docH = Math.max(1, document.documentElement.scrollHeight - innerHeight); }
relayout();
setupGSAP();
addEventListener('resize', () => { relayout(); if (hasGSAP) ScrollTrigger.refresh(); });
if (hasGSAP) ScrollTrigger.addEventListener('refresh', () => { buildKeys(); docH = Math.max(1, document.documentElement.scrollHeight - innerHeight); });
addEventListener('load', () => { relayout(); if (hasGSAP) ScrollTrigger.refresh(); });
if (document.fonts) document.fonts.ready.then(() => { relayout(); if (hasGSAP) ScrollTrigger.refresh(); });
requestAnimationFrame(frame);
window.__night = { cards, keys: () => keys, ctx, state };
document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else if (!running) { running = true; clock.getDelta(); requestAnimationFrame(frame); } });
