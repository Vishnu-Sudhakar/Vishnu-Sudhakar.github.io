// Particle universe: one GPU point cloud that morphs between shapes per section,
// reacts to mouse / touch (repel + shockwave ripples) and device tilt.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- shape generators (each returns Float32Array N*3) ---------- */
function shapeSphere(N, R) {
  const a = new Float32Array(N * 3), g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const shell = i % 7 === 0 ? 0.45 + R() * 0.35 : 1; // inner neural core
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = g * i;
    const n = 1 + 0.08 * Math.sin(th * 3.0) * Math.cos(y * 9.0) + (R() - 0.5) * 0.05;
    const rad = 2.35 * shell * n;
    a[i * 3] = Math.cos(th) * r * rad; a[i * 3 + 1] = y * rad; a[i * 3 + 2] = Math.sin(th) * r * rad;
  }
  return a;
}
function shapeHelix(N, R) {
  const a = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const t = R(), y = (t - 0.5) * 7.2, ang = t * Math.PI * 7;
    const kind = R();
    let x, z;
    if (kind < 0.78) { // two strands
      const s = kind < 0.39 ? 0 : Math.PI, rr = 1.25 + (R() - 0.5) * 0.18;
      x = Math.cos(ang + s) * rr; z = Math.sin(ang + s) * rr;
    } else { // rungs
      const step = Math.round(t * 46) / 46, ang2 = step * Math.PI * 7, u = R() * 2 - 1;
      x = Math.cos(ang2) * 1.25 * u; z = Math.sin(ang2) * 1.25 * u;
      a[i * 3 + 1] = (step - 0.5) * 7.2; a[i * 3] = x; a[i * 3 + 2] = z; continue;
    }
    a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
  }
  return a;
}
function shapeKnot(N, R) {
  const a = new Float32Array(N * 3), p = 2, q = 3;
  for (let i = 0; i < N; i++) {
    const t = R() * Math.PI * 2, r = 1.55 + 0.6 * Math.cos(q * t);
    const cx = r * Math.cos(p * t), cy = r * Math.sin(p * t), cz = 0.6 * Math.sin(q * t) * 1.6;
    const u = R() * Math.PI * 2, tube = 0.28 * Math.sqrt(R());
    a[i * 3] = cx + Math.cos(u) * tube; a[i * 3 + 1] = cy + Math.sin(u) * tube; a[i * 3 + 2] = cz + Math.cos(u * 1.3) * tube;
  }
  return a;
}
function shapeCandles(N, R) {
  // 34 candlesticks over a floor grid: the quant section
  const a = new Float32Array(N * 3), C = 34, candles = [];
  let price = 0;
  for (let c = 0; c < C; c++) {
    const o = price, cl = price + (R() - 0.46) * 0.9;
    const hi = Math.max(o, cl) + R() * 0.35, lo = Math.min(o, cl) - R() * 0.35;
    candles.push({ o, cl, hi, lo }); price = cl;
  }
  const minP = Math.min(...candles.map(c => c.lo)), maxP = Math.max(...candles.map(c => c.hi));
  const sc = 4.2 / (maxP - minP);
  for (let i = 0; i < N; i++) {
    const k = R();
    if (k < 0.22) { // floor grid
      const gx = (Math.round(R() * 24) / 24 - 0.5) * 8, gz = (R() - 0.5) * 4;
      const swap = R() < 0.5;
      a[i * 3] = swap ? (R() - 0.5) * 8 : gx; a[i * 3 + 1] = -2.6; a[i * 3 + 2] = swap ? Math.round(gz * 2) / 2 : gz;
      continue;
    }
    const c = Math.floor(R() * C), cd = candles[c], x = (c / (C - 1) - 0.5) * 7.6;
    const wick = R() < 0.25;
    const yA = ((wick ? cd.lo : Math.min(cd.o, cd.cl)) - minP) * sc - 2.1;
    const yB = ((wick ? cd.hi : Math.max(cd.o, cd.cl)) - minP) * sc - 2.1;
    const w = wick ? 0.015 : 0.085;
    a[i * 3] = x + (R() - 0.5) * w * 2; a[i * 3 + 1] = yA + R() * Math.max(yB - yA, 0.06); a[i * 3 + 2] = (R() - 0.5) * w * 2;
  }
  return a;
}
function shapeGalaxy(N, R) {
  const a = new Float32Array(N * 3), arms = 4;
  for (let i = 0; i < N; i++) {
    const r = Math.pow(R(), 1.6) * 3.6, arm = (i % arms) / arms * Math.PI * 2;
    const spin = r * 1.25, sp = Math.pow(R(), 3) * (R() < 0.5 ? 1 : -1) * 0.6;
    a[i * 3] = Math.cos(arm + spin) * r + sp; a[i * 3 + 1] = (R() - 0.5) * 0.35 * (1.2 - r / 3.6) + sp * 0.4; a[i * 3 + 2] = Math.sin(arm + spin) * r + sp;
  }
  return a;
}
function shapeText(N, R, text) {
  const cv = document.createElement('canvas'), W = 600, H = 260;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 220px "Syne", "Arial Black", sans-serif';
  ctx.fillText(text, W / 2, H / 2 + 8);
  const d = ctx.getImageData(0, 0, W, H).data, pts = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 128) pts.push(x, y);
  const a = new Float32Array(N * 3), n = pts.length / 2;
  for (let i = 0; i < N; i++) {
    if (!n) { a[i * 3] = (R() - 0.5) * 6; continue; }
    const j = Math.floor(R() * n);
    a[i * 3] = (pts[j * 2] / W - 0.5) * 7.2; a[i * 3 + 1] = -(pts[j * 2 + 1] / H - 0.5) * 3.1; a[i * 3 + 2] = (R() - 0.5) * 0.5;
  }
  return a;
}

const VERT = /* glsl */`
uniform float uTime, uMix, uSize, uMouseStrength, uAspect, uVel, uSwirl;
uniform vec2 uMouse;
uniform vec4 uRipples[6];
attribute vec3 aPosB;
attribute vec3 aRand;
varying float vRand; varying float vGlow; varying float vDepth;
void main(){
  float m = smoothstep(0., 1., clamp(uMix * 1.5 - aRand.x * 0.5, 0., 1.));
  vec3 p = mix(position, aPosB, m);
  float mid = sin(m * 3.14159);
  p += normalize(p + 0.0001) * mid * (0.4 + aRand.y * 1.2) * uSwirl;
  float ph = aRand.z * 6.2831;
  p += 0.06 * vec3(sin(uTime * .7 + ph + p.y), cos(uTime * .6 + ph + p.x), sin(uTime * .5 + ph + p.z));
  p += (aRand - 0.5) * uVel;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec4 clip = projectionMatrix * mv;
  vec2 ndc = clip.xy / clip.w;
  vec2 d = (ndc - uMouse) * vec2(uAspect, 1.);
  float dist = length(d);
  float f = smoothstep(0.42, 0., dist) * uMouseStrength;
  vec2 off = (d / (dist + 1e-4)) * f * 0.55;
  float glow = f;
  for (int i = 0; i < 6; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (age > 0. && age < 2.6) {
      vec2 rd = (ndc - r.xy) * vec2(uAspect, 1.);
      float rl = length(rd);
      float w = exp(-pow((rl - age * 1.05) * 7., 2.)) * (1. - age / 2.6) * r.w;
      off += (rd / (rl + 1e-4)) * w * 0.35;
      glow += w;
    }
  }
  mv.xy += off * (-mv.z) * 0.5;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.45 + aRand.y * 1.1) * (1. + glow * 1.6) / (-mv.z);
  vRand = aRand.x; vGlow = clamp(glow, 0., 1.5); vDepth = -mv.z;
}`;
const FRAG = /* glsl */`
uniform vec3 uColA, uColB, uColC;
uniform float uAlpha;
varying float vRand; varying float vGlow; varying float vDepth;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = pow(smoothstep(0.5, 0.0, d), 1.7);
  vec3 col = mix(uColA, uColB, smoothstep(0.0, 0.7, vRand));
  col = mix(col, uColC, smoothstep(0.82, 1.0, vRand) + vGlow * 0.7);
  float fade = smoothstep(16., 6., vDepth);
  gl_FragColor = vec4(col * (1.0 + vGlow * 1.8), a * uAlpha * fade);
}`;

export function createScene(canvas, { mobile = false, reduced = false, theme = 'cosmic' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  const DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 9.5);

  const N = mobile ? 5500 : 22000;
  const R = mulberry32(7);
  const shapes = {
    sphere: shapeSphere(N, R), helix: shapeHelix(N, R), knot: shapeKnot(N, R),
    candles: shapeCandles(N, R), galaxy: shapeGalaxy(N, R), text: shapeText(N, R, 'VS'),
  };
  const layouts = { // where the cloud sits beside the content (desktop) and how it spins
    sphere:  { x: 2.4,  y: 0,    s: 1,    spin: 0.12, tiltX: 0.15, my: 2.5, ms: 0.85 },
    helix:   { x: 2.9,  y: 0,    s: 0.95, spin: 0.35, tiltX: 0.0 },
    knot:    { x: -3.0, y: 0,    s: 0.9,  spin: 0.18, tiltX: 0.4 },
    candles: { x: 0,    y: 0.4,  s: 0.95, spin: 0.0,  tiltX: 0.25 },
    galaxy:  { x: 2.6,  y: 0,    s: 1.05, spin: 0.22, tiltX: 0.9 },
    text:    { x: 0,    y: 0.9,  s: 1.0,  spin: 0.0,  tiltX: 0.0, my: 2.2, ms: 0.75 },
  };

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(shapes.sphere), posB = new Float32Array(shapes.sphere);
  const rnd = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) rnd[i] = R();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPosB', new THREE.BufferAttribute(posB, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

  const ripples = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
  const uniforms = {
    uTime: { value: 0 }, uMix: { value: 1 }, uSize: { value: (mobile ? 26 : 34) * DPR },
    uMouse: { value: new THREE.Vector2(9, 9) }, uMouseStrength: { value: 0 }, uAspect: { value: 1 },
    uVel: { value: 0 }, uSwirl: { value: reduced ? 0.2 : (mobile ? 0.35 : 1) }, uRipples: { value: ripples },
    uColA: { value: new THREE.Color('#2de2ff') }, uColB: { value: new THREE.Color('#8b5cff') },
    uColC: { value: new THREE.Color('#ffc857') }, uAlpha: { value: mobile ? 0.55 : 0.9 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  // distant dust for depth
  const dustN = mobile ? 700 : 1800, dpos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) { dpos[i * 3] = (R() - 0.5) * 40; dpos[i * 3 + 1] = (R() - 0.5) * 24; dpos[i * 3 + 2] = -R() * 20 - 3; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0x6f7cff, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // wireframe "core" orbiting rings
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x2de2ff, wireframe: true, transparent: true, opacity: mobile ? 0.035 : 0.08 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.01, 6, 160), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.01, 6, 160), ringMat.clone());
  ring2.material.color.set(0x8b5cff);
  group.add(ring, ring2);

  let composer = null, bloom = null;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), mobile ? 0.35 : 0.95, 0.55, 0.05);

  /* ---------- themes ---------- */
  const baseAlpha = uniforms.uAlpha.value;
  const THEMES = {
    cosmic: { a: '#2de2ff', b: '#8b5cff', c: '#ffc857', r1: '#2de2ff', r2: '#8b5cff', dust: '#6f7cff', alpha: baseAlpha, bloom: mobile ? 0.35 : 0.95, thr: 0.05, gold: 0 },
    lux:    { a: '#9c7426', b: '#e9c870', c: '#fff3d1', r1: '#d4af37', r2: '#8c6828', dust: '#c9a24a', alpha: baseAlpha * 0.8, bloom: mobile ? 0.25 : 0.45, thr: 0.6, gold: 1 },
  };
  const tgt = { a: new THREE.Color(), b: new THREE.Color(), c: new THREE.Color(), r1: new THREE.Color(), r2: new THREE.Color(), dust: new THREE.Color(), alpha: baseAlpha, bloom: 0.95, thr: 0.05, gold: 0 };
  let themeName = 'cosmic';
  function setTheme(name, instant = false) {
    const t = THEMES[name] || THEMES.cosmic; themeName = THEMES[name] ? name : 'cosmic';
    ['a', 'b', 'c', 'r1', 'r2', 'dust'].forEach(k => tgt[k].set(t[k]));
    tgt.alpha = t.alpha; tgt.bloom = t.bloom; tgt.thr = t.thr; tgt.gold = t.gold;
    if (instant) {
      uniforms.uColA.value.copy(tgt.a); uniforms.uColB.value.copy(tgt.b); uniforms.uColC.value.copy(tgt.c);
      ring.material.color.copy(tgt.r1); ring2.material.color.copy(tgt.r2); dust.material.color.copy(tgt.dust);
      uniforms.uAlpha.value = tgt.alpha; bloom.strength = tgt.bloom; bloom.threshold = tgt.thr;
    }
  }

  /* ---------- the gold object (lux theme) ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc49a45, metalness: 1, roughness: 0.3, envMap: envTex, envMapIntensity: 0.85 });
  const goldObj = new THREE.Mesh(new THREE.TorusKnotGeometry(0.95, 0.27, mobile ? 140 : 260, mobile ? 18 : 36, 2, 3), goldMat);
  const keyLight = new THREE.DirectionalLight(0xfff1cc, 1.6); keyLight.position.set(3, 4, 6);
  scene.add(keyLight);
  goldObj.scale.setScalar(0.001); goldObj.visible = false;
  group.add(goldObj);
  let goldScale = 0;
  setTheme(theme, true);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let W = 1, H = 1, isNarrow = false;
  function resize() {
    W = window.innerWidth; H = window.innerHeight; isNarrow = W < 900;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    if (bloom) bloom.resolution.set(W * (mobile ? 0.35 : 0.5), H * (mobile ? 0.35 : 0.5));
    camera.aspect = W / H;
    camera.position.z = isNarrow ? 12.5 : 9.5;
    camera.updateProjectionMatrix();
    uniforms.uAspect.value = W / H;
  }
  resize();
  window.addEventListener('resize', resize);

  /* ---------- morphing ---------- */
  let current = 'sphere', morphTween = null;
  const target = { ...layouts.sphere };
  function snapshot() { // freeze the in-between positions so a new morph starts from where we are
    const m = uniforms.uMix.value;
    if (m >= 1) { pos.set(posB); return; }
    for (let i = 0; i < N; i++) {
      let k = Math.min(Math.max(m * 1.5 - rnd[i * 3] * 0.5, 0), 1); k = k * k * (3 - 2 * k);
      for (let j = 0; j < 3; j++) pos[i * 3 + j] += (posB[i * 3 + j] - pos[i * 3 + j]) * k;
    }
  }
  function morphTo(name) {
    if (!shapes[name] || name === current) return;
    current = name;
    snapshot();
    posB.set(shapes[name]);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aPosB.needsUpdate = true;
    uniforms.uMix.value = 0;
    morphStart = clock.elapsedTime; morphing = true;
    Object.assign(target, layouts[name]);
  }
  let morphStart = 0, morphing = false;
  const MORPH_DUR = reduced ? 1.2 : 2.4;

  /* ---------- interaction ---------- */
  const mouse = new THREE.Vector2(9, 9), mouseTarget = new THREE.Vector2(9, 9);
  let mouseActive = 0, rippleIdx = 0, vel = 0, tilt = { x: 0, y: 0 }, burst = 0;
  function setPointer(nx, ny, active = true) { mouseTarget.set(nx, ny); if (active) mouseActive = 1; }
  function releasePointer() { mouseActive = 0; }
  function ripple(nx, ny, strength = 1) {
    ripples[rippleIdx].set(nx, ny, clock.elapsedTime, strength);
    rippleIdx = (rippleIdx + 1) % ripples.length;
    burst = 1;
  }
  function setVelocity(v) { vel = v; }
  function setTilt(x, y) { tilt.x = x; tilt.y = y; }

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  let running = true, rotY = 0, strength = 0;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    uniforms.uTime.value = t;
    if (morphing) {
      const k = Math.min((t - morphStart) / MORPH_DUR, 1);
      uniforms.uMix.value = 1 - Math.pow(1 - k, 3);
      if (k >= 1) morphing = false;
    }
    mouse.lerp(mouseTarget, 0.18);
    uniforms.uMouse.value.copy(mouse);
    strength += ((mouseActive ? 1 : 0) - strength) * 0.08;
    uniforms.uMouseStrength.value = strength;
    uniforms.uVel.value += (Math.min(Math.abs(vel), 3) * 0.12 - uniforms.uVel.value) * 0.1;
    burst *= 0.94;

    const tx = isNarrow ? 0 : target.x, ty = isNarrow ? (target.my ?? target.y * 0.5) : target.y;
    group.position.x += (tx - group.position.x) * 0.045;
    group.position.y += (ty - group.position.y) * 0.045;
    const s = (isNarrow ? (target.ms ?? target.s) : target.s) * (1 + burst * 0.04);
    group.scale.setScalar(group.scale.x + (s - group.scale.x) * 0.06);
    if (target.spin === 0) { // face the camera: ease to the nearest full turn
      const home = Math.round(rotY / (Math.PI * 2)) * Math.PI * 2;
      rotY += (home - rotY) * 0.04;
    } else rotY += dt * (reduced ? target.spin * 0.3 : target.spin) + vel * 0.0006;
    group.rotation.y = rotY + mouse.x * 0.25 * (mouse.x < 5 ? 1 : 0) + tilt.x * 0.6;
    group.rotation.x += ((target.tiltX + tilt.y * 0.5) - group.rotation.x) * 0.05;
    ring.rotation.set(t * 0.13, t * 0.21, 0); ring2.rotation.set(-t * 0.09, t * 0.05, t * 0.1);
    // theme crossfade
    const k = 0.05;
    uniforms.uColA.value.lerp(tgt.a, k); uniforms.uColB.value.lerp(tgt.b, k); uniforms.uColC.value.lerp(tgt.c, k);
    ring.material.color.lerp(tgt.r1, k); ring2.material.color.lerp(tgt.r2, k); dust.material.color.lerp(tgt.dust, k);
    uniforms.uAlpha.value += (tgt.alpha - uniforms.uAlpha.value) * k;
    bloom.strength += (tgt.bloom - bloom.strength) * k; bloom.threshold += (tgt.thr - bloom.threshold) * k;
    const wantGold = tgt.gold && (current === 'sphere' || current === 'galaxy' || current === 'helix') ? (current === 'helix' ? 0.6 : 1) : 0;
    goldScale += (wantGold - goldScale) * 0.04;
    goldObj.visible = goldScale > 0.01;
    if (goldObj.visible) {
      goldObj.scale.setScalar(goldScale * (isNarrow ? 0.55 : 1.0)); goldObj.position.y = isNarrow ? 0.85 : 0;
      goldObj.rotation.set(t * 0.18 + mouse.y * 0.2 * (mouse.y < 5 ? 1 : 0), -rotY + t * 0.27, t * 0.07);
    }
    dust.rotation.y = t * 0.01;
    camera.position.x += ((mouse.x < 5 ? mouse.x * 0.35 : 0) + tilt.x * 0.8 - camera.position.x) * 0.04;
    camera.position.y += ((mouse.y < 5 ? mouse.y * 0.25 : 0) + tilt.y * 0.5 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else if (!running) { running = true; clock.getDelta(); requestAnimationFrame(frame); }
  });

  return { morphTo, setPointer, releasePointer, ripple, setVelocity, setTilt, setTheme, get theme() { return themeName; }, get shape() { return current; }, particleCount: N };
}
