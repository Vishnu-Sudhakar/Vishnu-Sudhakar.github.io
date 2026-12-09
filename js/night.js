// Night edition (21:00–09:00 local): light studio page, poster cards flying in 3D
// with RGB-split motion blur, re-forming into vortex / wall / ring / grid / roll /
// field / trail / stack as you scroll.
import * as THREE from 'three';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const isTouch = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasGSAP = !!(window.gsap && window.ScrollTrigger);
if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

/* ---------- mount the night markup ---------- */
document.body.appendChild($('#nightTpl').content.cloneNode(true));
document.body.classList.remove('is-loading');
document.body.classList.add('is-ready');
document.title = 'Vishnu Sudhakar · Night edition';

/* ---------- smooth scroll ---------- */
let lenis = null;
if (window.Lenis && !isTouch && !reduced) {
  lenis = new Lenis({ duration: 1.1, smoothWheel: true });
  window.__lenis = lenis;
  if (hasGSAP) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
}
$$('.n a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 1.6 }) : t.scrollIntoView({ behavior: 'smooth' });
}));

/* =================== 3D poster cards =================== */
const POSTERS = ['p-rag', 'p-quant', 'p-forensics', 'p-o9', 'p-sentiment', 'p-testai', 'p-blink', 'p-qr', 'p-clock', 'p-supply',
  'x-lead', 'x-hypercare', 'x-api', 'x-award', 's-python', 's-o9', 's-langchain', 's-sql', 's-powerbi', 's-n8n', 's-neo4j', 's-figma'];

const canvas = $('#nightGL');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 12);

let W = 1, H = 1, halfW = 1, halfH = 1, narrow = false;
function resize() {
  W = innerWidth; H = innerHeight; narrow = W <= 900;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  halfH = Math.tan(THREE.MathUtils.degToRad(17.5)) * 12; halfW = halfH * camera.aspect;
}
resize(); addEventListener('resize', resize);

const loader = new THREE.TextureLoader();
const textures = POSTERS.map(n => {
  const t = loader.load(`assets/posters/${n}.svg`);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
});

const PAD = 1.18; // geometry is larger than the card so the RGB fringe can spill past its edge
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAG = `
uniform sampler2D uTex; uniform vec2 uVel; uniform float uOpacity; uniform vec2 uSize;
varying vec2 vUv;
float box(vec2 uv){ vec2 p = (uv - .5) * uSize; vec2 q = abs(p) - uSize * .5 + .06; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .06; return smoothstep(.006, -.006, d); }
vec4 tex(vec2 uv){ return texture2D(uTex, clamp(uv, .001, .999)); }
void main(){
  vec2 uv = (vUv - .5) * ${PAD.toFixed(2)} + .5;
  vec2 o = uVel;
  float aR = 0., aG = 0., aB = 0.; vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    float f = float(i) / 3.;
    vec2 uR = uv + o * (1. + f), uG = uv + o * f * .5, uB = uv - o * (1. + f);
    float mR = box(uR), mG = box(uG), mB = box(uB);
    c += vec3(tex(uR).r * mR, tex(uG).g * mG, tex(uB).b * mB);
    aR += mR; aG += mG; aB += mB;
  }
  c *= .25; aR *= .25; aG *= .25; aB *= .25;
  float a = max(max(aR, aG), aB);
  if (a < .003) discard;
  // composite each channel over white so fringes read as red / blue on the light page
  vec3 col = vec3(c.r + (1. - aR), c.g + (1. - aG), c.b + (1. - aB));
  gl_FragColor = vec4(col, a * uOpacity);
  #include <colorspace_fragment>
}`;

const N = isTouch || narrow ? 16 : 30;
const cw = 1.05, ch = 1.4;
const geo = new THREE.PlaneGeometry(cw * PAD, ch * PAD);
const rnd = mulberry(9);
const cards = [];
for (let i = 0; i < N; i++) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTex: { value: textures[i % textures.length] }, uVel: { value: new THREE.Vector2() }, uOpacity: { value: 0 }, uSize: { value: new THREE.Vector2(cw, ch) } },
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = i;
  scene.add(m);
  const seed = { a: rnd(), b: rnd(), c: rnd(), d: rnd(), e: rnd(), f: rnd() };
  m.position.set((seed.a - .5) * 30, (seed.b - .5) * 20, -20);
  cards.push({ m, seed, prev: new THREE.Vector3().copy(m.position), vel: new THREE.Vector2(), k: 0.045 + seed.c * 0.035, o: 0 });
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- formations: each returns position, rotation (Euler), scale, opacity ---------- */
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const T = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, o: 1 };
function set(x, y, z, rx, ry, rz, s = 1, o = 1) { T.p.set(x, y, z); _e.set(rx, ry, rz); T.q.setFromEuler(_e); T.s = s; T.o = o; return T; }
function grouped(local, gEuler, offset, rx, ry, rz, s = 1, o = 1) { // place a card in a rotated group
  _q.setFromEuler(gEuler); _v.copy(local).applyQuaternion(_q).add(offset);
  _e.set(rx, ry, rz); T.q.setFromEuler(_e).premultiply(_q); T.p.copy(_v); T.s = s; T.o = o; return T;
}
const listCenter = () => narrow ? new THREE.Vector3(0, halfH * 0.42, 0) : new THREE.Vector3(halfW * 0.45, 0, 0);
const S = () => narrow ? 0.62 : 1;

const FORMS = {
  scatter(i, c, t) { // sparse: a column between the two halves of the headline + a low band
    const s = c.seed;
    if (i >= (narrow ? 9 : 14)) return set((s.a - .5) * halfW * 3, (s.b - .5) * halfH * 3, -16, 0, 0, 0, .5, 0);
    let x, y;
    if (i % 2 === 0) { x = (s.a - .5) * halfW * 0.7; y = halfH * (0.05 + s.b * 0.75); }
    else { x = (s.a < .5 ? -1 : 1) * halfW * (0.5 + s.c * 0.42); y = -halfH * (0.25 + s.b * 0.6); }
    if (narrow) { x = (s.a - .5) * halfW * 1.6; y = i % 2 ? halfH * (0.0 + s.b * 0.45) : -halfH * (0.55 + s.b * 0.35); }
    x += Math.sin(t * .4 + s.d * 6) * .12; y += Math.cos(t * .35 + s.e * 6) * .12;
    return set(x, y, -1.5 - s.d * 5 + Math.sin(t * .3 + s.f * 6) * .4, (s.e - .5) * 1.1, (s.f - .5) * 1.4, (s.a - .5) * .7, (0.75 + s.b * 0.35) * S());
  },
  vortex(i, c, t, p) { // two counter-rotating carousel tiers
    const top = i % 3 === 0, idx = top ? Math.floor(i / 3) : i - Math.floor(i / 3) - 1;
    const count = top ? Math.ceil(N / 3) : N - Math.ceil(N / 3);
    const R = (top ? 2.3 : 3.3) * S(), y = (top ? 1.9 : -0.55) * (narrow ? 0.8 : 1);
    const a = idx / count * Math.PI * 2 + (top ? -1 : 1) * (p * Math.PI * 2.2 + t * 0.06);
    return grouped(_v.set(Math.sin(a) * R, y, Math.cos(a) * R), new THREE.Euler(0.32, 0, 0), new THREE.Vector3(0, 0.2, -3.5), 0, a, 0, (top ? 0.62 : 0.95) * S());
  },
  wall(i, c, t, p) { // tilted poster wall on the left, drifting up with scroll
    const cols = 5, col = i % cols, row = Math.floor(i / cols), rows = Math.ceil(N / cols);
    const local = new THREE.Vector3((col - 2) * 1.22, (row - rows / 2) * 1.6 + p * 3.2 - 0.6, 0);
    const off = narrow ? new THREE.Vector3(0, halfH * 0.35, -2.5) : new THREE.Vector3(-halfW * 0.48, 0, -1.6);
    return grouped(local, new THREE.Euler(-0.42, 0.62, 0.32), off, 0, 0, 0, narrow ? 0.7 : 1);
  },
  carousel(i, c, t) {
    const C = listCenter(), a = i / N * Math.PI * 2 + t * 0.25, R = 2.1 * S();
    C.z -= 2.2;
    return grouped(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R), new THREE.Euler(0.18, 0, 0), C, 0, a, 0, .62 * S());
  },
  ring(i, c, t) {
    const C = listCenter(), outer = i % 3 !== 0, idx = outer ? i - Math.floor(i / 3) - 1 : Math.floor(i / 3);
    const count = outer ? N - Math.ceil(N / 3) : Math.ceil(N / 3);
    const R = (outer ? 2.0 : 1.15) * S(), a = idx / count * Math.PI * 2 + t * (outer ? .12 : -.18);
    return set(C.x + Math.cos(a) * R, C.y + Math.sin(a) * R, 0, 0, 0, a - Math.PI / 2, (outer ? .42 : .34) * S());
  },
  grid(i, c, t) {
    const C = listCenter(), cols = narrow ? 4 : 6, col = i % cols, row = Math.floor(i / cols), rows = Math.ceil(N / cols);
    const local = new THREE.Vector3((col - (cols - 1) / 2) * 0.62 * S(), ((rows - 1) / 2 - row) * 0.82 * S(), 0);
    return grouped(local, new THREE.Euler(0.12, -0.32, 0.04), C, 0, 0, 0, .5 * S());
  },
  roll(i, c, t) {
    const C = listCenter(), cols = 3, col = i % cols, idx = Math.floor(i / cols), count = Math.ceil(N / cols);
    const a = idx / count * Math.PI * 2 + t * .35 + col * .3, R = 1.7 * S();
    return set(C.x + (col - 1) * .78 * S(), C.y + Math.sin(a) * R, Math.cos(a) * R - 1.5, -a, 0, 0, .5 * S());
  },
  field(i, c, t) {
    const C = listCenter(), cols = 5, col = i % cols, row = Math.floor(i / cols);
    const z = 1.2 - row * 1.25 + ((t * .25) % 1.25);
    return set(C.x + (col - 2) * 0.95 * S(), C.y - 1.2 * S(), z, -1.15, 0, 0, .62 * S(), THREE.MathUtils.clamp((z + 7) / 4, 0, 1));
  },
  trail(i, c, t) {
    const C = listCenter(), k = i / (N - 1), a = (k - .5) * 2.4 + Math.sin(t * .5) * .08, R = 2.6 * S();
    return set(C.x + Math.sin(a) * R, C.y + Math.cos(a) * R - 1.7 * S(), -k * .4, 0, 0, -a, .52 * S());
  },
  stack(i, c, t) {
    const C = listCenter(), s = c.seed, k = i / N, fan = (k - .5) * 1.1;
    return set(C.x + Math.sin(fan) * 1.2 * S() + (s.a - .5) * .1, C.y - Math.cos(fan) * .3 + (s.b - .5) * .1, k * .5, 0, 0, -fan * .6 + (s.c - .5) * .12, .7 * S());
  },
  off(i, c) { const s = c.seed; return set((s.a - .5) * halfW * 2, -halfH * 2.4 - s.b * 3, -2 - s.c * 3, (s.d - .5), (s.e - .5), (s.f - .5), .8, 0); },
  fall(i, c, t) { // contact: posters drift around the rim
    const s = c.seed, a = s.b * Math.PI * 2 + t * 0.05;
    const r = 0.92 + s.c * 0.15;
    return set(Math.cos(a) * halfW * r, Math.sin(a) * halfH * (narrow ? .8 : .88) * r, -2 - s.d * 3, (s.e - .5) * .9, (s.f - .5) * 1.2, t * .1 * (s.a - .5) + (s.a - .5), .7 * S());
  },
};

/* ---------- state from scroll ---------- */
const state = { form: 'scatter', p: { vortex: 0, wall: 0 }, list: 'carousel' };
const mouse = new THREE.Vector2(), mouseT = new THREE.Vector2();
if (!isTouch) addEventListener('pointermove', e => mouseT.set(e.clientX / W * 2 - 1, -(e.clientY / H * 2 - 1)), { passive: true });

const ndcA = new THREE.Vector3(), ndcB = new THREE.Vector3(), tq = new THREE.Quaternion();
const clock = new THREE.Clock();
let running = true;
function frame() {
  if (!running) return;
  const t = clock.getElapsedTime();
  mouse.lerp(mouseT, 0.06);
  camera.position.x = mouse.x * 0.35; camera.position.y = mouse.y * 0.22; camera.lookAt(0, 0, 0);
  const formName = state.form === 'list' ? state.list : state.form;
  const fn = FORMS[formName] || FORMS.scatter;
  const pr = state.p[state.form] || 0;
  for (let i = 0; i < N; i++) {
    const c = cards[i], m = c.m;
    const tg = fn(i, c, t, pr);
    const k = reduced ? 0.2 : c.k;
    c.prev.copy(m.position);
    m.position.lerp(tg.p, k);
    tq.copy(tg.q); m.quaternion.slerp(tq, k);
    const s = m.scale.x + (tg.s - m.scale.x) * k; m.scale.setScalar(s);
    c.o += (tg.o - c.o) * k;
    // screen-space velocity → chromatic smear
    ndcA.copy(m.position).project(camera); ndcB.copy(c.prev).project(camera);
    const vx = (ndcA.x - ndcB.x), vy = (ndcA.y - ndcB.y);
    c.vel.x += (THREE.MathUtils.clamp(-vx * 1.6, -.07, .07) - c.vel.x) * 0.3;
    c.vel.y += (THREE.MathUtils.clamp(-vy * 1.6, -.07, .07) - c.vel.y) * 0.3;
    const u = m.material.uniforms; u.uVel.value.copy(c.vel); u.uOpacity.value = c.o;
    m.visible = c.o > 0.01;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__night = { state, cards, camera };
document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else if (!running) { running = true; requestAnimationFrame(frame); } });

/* =================== page choreography =================== */
if (hasGSAP) {
  // intro
  gsap.from('.n-hero__title > span > span', { yPercent: 60, opacity: 0, duration: 1.3, stagger: .08, ease: 'expo.out', delay: .1 });
  gsap.from('.n-note, .n-scroll, .n-nav', { y: 20, opacity: 0, duration: 1.2, stagger: .08, ease: 'expo.out', delay: .4 });

  // which formation is live
  $$('.n [data-form]').forEach(sec => {
    if (sec.tagName === 'LI') return;
    ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 45%', onToggle: self => { if (self.isActive) state.form = sec.dataset.form; } });
  });
  ScrollTrigger.create({ trigger: '.n-vortex', start: 'top bottom', end: 'bottom top', onUpdate: s => { state.p.vortex = s.progress; } });
  ScrollTrigger.create({ trigger: '.n-split', start: 'top bottom', end: 'bottom top', onUpdate: s => { state.p.wall = s.progress; } });

  // vortex counter
  const cnt = $('#nCount'), co = { v: 0 };
  ScrollTrigger.create({ trigger: '.n-vortex', start: 'top 60%', once: true, onEnter: () => gsap.to(co, { v: POSTERS.length, duration: 2, ease: 'expo.out', onUpdate: () => { cnt.textContent = Math.round(co.v); } }) });

  // split text
  gsap.from('.n-split h2, .n-split__notes p, .n-split .n-pill', { y: 50, opacity: 0, stagger: .08, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.n-split', start: 'top 55%' } });

  // list: active item from scroll progress
  const items = $$('#nList li');
  const setActive = idx => {
    items.forEach((li, i) => { li.classList.toggle('is-on', i === idx); li.classList.toggle('is-near', Math.abs(i - idx) === 1); });
    state.list = items[idx].dataset.form;
  };
  setActive(0);
  ScrollTrigger.create({ trigger: '.n-list', start: 'top top', end: 'bottom bottom', onUpdate: s => setActive(Math.min(items.length - 1, Math.floor(s.progress * items.length))) });
  items.forEach((li, i) => li.addEventListener('click', () => {
    const st = ScrollTrigger.getAll().find(x => x.trigger === $('.n-list') && x.vars.onUpdate);
    const y = st.start + (st.end - st.start) * ((i + .5) / items.length);
    lenis ? lenis.scrollTo(y, { duration: 1.2 }) : scrollTo({ top: y, behavior: 'smooth' });
  }));

  // career: playhead scrubs the timeline and selects the role under it
  const head = $('#nPlayhead');
  ScrollTrigger.create({
    trigger: '.n-career', start: 'top 70%', end: 'bottom 40%', scrub: true,
    onUpdate: s => {
      const pct = 30 + s.progress * 68; // 2020 → 2026
      head.style.left = `calc(46px + (100% - 56px) * ${pct / 100})`;
      const role = pct > 83 && pct < 90 ? 3 : pct >= 70 ? 0 : pct >= 55 ? 1 : 2;
      if (role !== currentRole) selectRole(role);
    },
  });
  ScrollTrigger.create({ trigger: '.n-career', start: 'top 70%', once: true, onEnter: () => scrambleIn($('#nScr')) });
  gsap.from('.n-app', { y: 80, opacity: 0, rotateX: 8, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.n-career', start: 'top 75%' } });
  gsap.from('.n-skills__grid figure', { y: 60, opacity: 0, stagger: .06, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.n-skills', start: 'top 70%' } });
  ScrollTrigger.create({ trigger: '.n-skills', start: 'top 70%', once: true, onEnter: runChat });
  gsap.from('.n-contact h2, .n-contact .n-pill', { y: 60, opacity: 0, stagger: .1, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '.n-contact', start: 'top 65%' } });
  gsap.from('.n-foot__mark span', { yPercent: 60, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.n-foot', start: 'top 80%' } });
} else {
  runChat();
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
  currentRole = i;
  const r = ROLES[i], img = $('#nPoster');
  img.classList.add('is-swap');
  setTimeout(() => { img.src = `assets/posters/${r.poster}.svg`; img.classList.remove('is-swap'); }, 220);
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
    el.innerHTML = txt.split('').map((ch, i) => {
      if (ch === ' ') return ' ';
      if (i < f / 3) return ch;
      return `<span class="s-off">${glyphs[Math.floor(Math.random() * glyphs.length)]}</span>`;
    }).join('');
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
  for (const [who, text] of CHAT) {
    if (who === 'a') {
      const typing = addMsg('a', '···', true); await wait(reduced ? 0 : 700); typing.remove();
    }
    addMsg(who, text); await wait(reduced ? 0 : who === 'q' ? 500 : 900);
  }
  function addMsg(who, text, typing) { const d = document.createElement('div'); d.className = `n-msg n-msg--${who}${typing ? ' n-msg--typing' : ''}`; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
$('#nAsk').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('#nAskInput').value.trim(); if (!q) return;
  location.href = `mailto:vishnusudhakar097@gmail.com?subject=${encodeURIComponent('Question from your site')}&body=${encodeURIComponent(q)}`;
});
