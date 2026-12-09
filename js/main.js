// Page choreography: loader, smooth scroll, scroll-driven reveals, touch & cursor FX,
// GitHub archive, skill sphere. The 3D scene lives in scene.js and is optional:
// if WebGL or a CDN fails, the content still renders and scrolls normally.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const body = document.body;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const isTouch = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth <= 900;
if (isTouch) body.classList.add('is-touch');
const hasGSAP = !!(window.gsap && window.ScrollTrigger);
if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

let scene = null;
let lenis = null;

/* ================= text splitting ================= */
$$('.split').forEach(el => {
  const txt = el.textContent;
  el.textContent = '';
  for (const c of txt) {
    const s = document.createElement('span');
    s.className = 'ch';
    s.textContent = c === ' ' ? ' ' : c;
    el.appendChild(s);
  }
});
// statement: words, keeping <em> highlights
const statement = $('#statement');
if (statement) {
  const wrapWords = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement('span'); w.className = 'w'; w.textContent = part; frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) wrapWords(n);
    });
  };
  wrapWords(statement);
}

/* ================= loader + scene boot ================= */
const loadCount = $('#loadCount'), loadBar = $('#loadBar');
let shown = 0, targetPct = 30;
const loaderTick = setInterval(() => {
  shown += Math.max(1, (targetPct - shown) * 0.12);
  if (shown > targetPct) shown = targetPct;
  loadCount.textContent = Math.floor(shown);
  loadBar.style.width = shown + '%';
}, 30);
setTimeout(() => { targetPct = Math.max(targetPct, 70); }, 300);

async function boot() {
  try {
    const mod = await Promise.race([
      import('./scene.js'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('scene load timeout')), 4500)),
    ]);
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]);
    scene = mod.createScene($('#webgl'), { mobile: isTouch || narrow(), reduced, theme: currentTheme() });
    window.__scene = scene;
  } catch (e) {
    console.warn('3D scene unavailable, continuing without it:', e);
    body.classList.add('no-webgl');
  }
  targetPct = 100;
  await new Promise(r => { const c = setInterval(() => { if (shown >= 99.5) { clearInterval(c); r(); } }, 40); setTimeout(r, 1500); });
  clearInterval(loaderTick);
  loadCount.textContent = '100'; loadBar.style.width = '100%';
  setTimeout(start, 250);
}

/* ================= start: everything after the loader ================= */
let started = false;
function start() {
  if (started) return; started = true;
  body.classList.remove('is-loading');
  body.classList.add('is-ready');
  initSmoothScroll();
  initIntro();
  initScrollFX();
  initNav();
  initPointerFX();
  initTilt();
  initMagnetic();
  initFlipCards();
  initRoles();
  initScramble();
  initClock();
  initGitHub();
  initSphere();
  initMisc();
  initTheme();
  if (hasGSAP) setTimeout(() => ScrollTrigger.refresh(), 400);
}
boot();
setTimeout(start, 5200); // hard stop: never block the page

/* ================= smooth scroll ================= */
function initSmoothScroll() {
  if (window.Lenis && !reduced && !isTouch) {
    lenis = new Lenis({ duration: 1.15, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    window.__lenis = lenis;
    if (hasGSAP) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(time => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    }
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    const el = id.length > 1 ? $(id) : null;
    if (!el && id !== '#hero') return;
    e.preventDefault();
    body.classList.remove('menu-open');
    $('#burger').setAttribute('aria-expanded', 'false');
    const target = el || $('#hero');
    if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.6 });
    else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }));
}

/* ================= intro ================= */
function initIntro() {
  if (!hasGSAP) return;
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from('.hero__title .ch', { yPercent: 120, rotate: 12, opacity: 0, duration: 1.4, stagger: 0.035 }, 0.2)
    .from('.hero .eyebrow, .hero__role', { y: 30, opacity: 0, duration: 1, stagger: 0.1 }, 0.6)
    .from('.hero__lede, .hero__ctas > *', { y: 40, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.8)
    .from('.hero__top > *, .hero__hint, .scroll-cue', { opacity: 0, y: -10, duration: 1, stagger: 0.08 }, 1)
    .from('.nav > *', { y: -30, opacity: 0, duration: 1, stagger: 0.06 }, 0.5);
  if (scene) setTimeout(() => scene.ripple(0.35, 0, isTouch ? 0.5 : 1.4), 500);
}

/* ================= scroll-driven FX ================= */
function initScrollFX() {
  const progress = $('#progress');
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  if (!hasGSAP) { // fallback: morph via IntersectionObserver, show everything
    $$('.statement .w').forEach(w => w.classList.add('on'));
    $$('[data-count]').forEach(el => el.textContent = el.dataset.count + (el.dataset.suffix || ''));
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && scene && scene.morphTo(e.target.dataset.shape)), { threshold: 0.4 });
    $$('[data-shape]').forEach(s => io.observe(s));
    return;
  }

  // scene morph per section
  $$('[data-shape]').forEach(sec => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 60%', end: 'bottom 40%',
      onToggle: self => { if (self.isActive && scene) scene.morphTo(sec.dataset.shape); },
    });
  });
  // velocity -> particle jitter
  let lastY = scrollY, lastT = performance.now();
  gsap.ticker.add(() => {
    const now = performance.now(), v = (scrollY - lastY) / Math.max(now - lastT, 1) * 16;
    lastY = scrollY; lastT = now;
    if (scene) scene.setVelocity(v / (isTouch ? 24 : 6));
  });

  // hero parallax out
  gsap.to('.hero__title', { yPercent: -18, opacity: .25, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.marquee:not(.marquee--small)', { xPercent: -8, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });

  // section titles
  $$('.section__title, .contact__title').forEach(t => {
    gsap.from($$('.ch', t), { yPercent: 110, opacity: 0, rotate: 8, stagger: 0.03, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: t, start: 'top 88%' } });
  });
  $$('.section__ghost').forEach(g => {
    gsap.fromTo(g, { xPercent: 10 }, { xPercent: -25, ease: 'none', scrollTrigger: { trigger: g.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  // statement word-by-word highlight
  const words = $$('.statement .w');
  if (words.length) {
    ScrollTrigger.create({
      trigger: '#statement', start: 'top 80%', end: 'bottom 45%', scrub: true,
      onUpdate: self => { const n = Math.round(self.progress * words.length); words.forEach((w, i) => w.classList.toggle('on', i < n)); },
    });
  }

  // counters
  $$('[data-count]').forEach(el => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to(o, { v: end, duration: 2.2, ease: 'expo.out', onUpdate: () => { el.textContent = o.v.toFixed(dec) + suf; } }),
    });
  });

  // generic reveals
  const batchReveal = (sel, from) => {
    gsap.set(sel, from);
    ScrollTrigger.batch(sel, { start: 'top 92%', once: true, onEnter: b => gsap.to(b, { y: 0, x: 0, opacity: 1, scale: 1, rotateX: 0, duration: 1.1, stagger: 0.08, ease: 'expo.out', overwrite: true }) });
  };
  batchReveal('.stat', { y: 60, opacity: 0 });
  batchReveal('.pillar', { y: 80, opacity: 0, rotateX: -25 });
  batchReveal('.job', { x: 60, opacity: 0 });
  batchReveal('.milestone', { y: 50, opacity: 0, scale: .94 });
  batchReveal('.skillset', { y: 50, opacity: 0 });
  batchReveal('.cert', { y: 40, opacity: 0 });
  batchReveal('.statement', { y: 30, opacity: 0 });
  batchReveal('.contact__mail, .social', { y: 40, opacity: 0 });
  batchReveal('.archive__stat, .archive__filters', { y: 30, opacity: 0 });

  // timeline rail
  gsap.to('#railFill', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 70%', scrub: true } });

  // horizontal projects (desktop) / swipe carousel (mobile)
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    const track = $('#hTrack');
    const dist = () => track.scrollWidth - innerWidth;
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.projects', pin: '.projects__pin', start: 'top top', end: () => '+=' + dist(), scrub: 1, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    // cards lean into the motion
    $$('.card', track).forEach(c => {
      gsap.fromTo(c, { rotateY: -18, z: -120, opacity: .5 }, { rotateY: 0, z: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: c, containerAnimation: tween, start: 'left 100%', end: 'left 55%', scrub: true } });
    });
  });
  mm.add('(max-width: 900px)', () => {
    gsap.from('.card', { y: 60, opacity: 0, stagger: 0.08, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.projects', start: 'top 75%' } });
  });
}

/* ================= nav ================= */
function initNav() {
  const nav = $('#nav'), burger = $('#burger');
  let last = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('is-scrolled', y > 40);
    nav.classList.toggle('is-hidden', y > last && y > 400 && !body.classList.contains('menu-open'));
    last = y;
  }, { passive: true });
  burger.addEventListener('click', () => {
    const open = body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    $('#menu').setAttribute('aria-hidden', !open);
    if (lenis) open ? lenis.stop() : lenis.start();
  });
  const links = $$('.nav__links a');
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(l => l.classList.toggle('is-active', l.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section').forEach(s => io.observe(s));
}

/* ================= pointer / touch FX on the particles ================= */
function initPointerFX() {
  const fx = $('#touchFx');
  const ndc = (x, y) => [x / innerWidth * 2 - 1, -(y / innerHeight * 2 - 1)];
  const spawn = (x, y, cls = '') => {
    const s = document.createElement('span');
    if (cls) s.className = cls;
    s.style.left = x + 'px'; s.style.top = y + 'px';
    fx.appendChild(s);
    setTimeout(() => s.remove(), 950);
  };
  const interactive = el => el.closest('a, button, input, .card, .sphere-wrap, [data-tilt]');

  // mouse
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !scene) return;
    scene.setPointer(...ndc(e.clientX, e.clientY));
  }, { passive: true });
  document.addEventListener('mouseleave', () => scene && scene.releasePointer());
  addEventListener('pointerdown', e => {
    if (!scene) return;
    const [nx, ny] = ndc(e.clientX, e.clientY);
    if (e.pointerType === 'mouse') { if (!interactive(e.target)) { scene.ripple(nx, ny, 1.2); spawn(e.clientX, e.clientY); } return; }
    // touch / pen: one gentle ripple, nothing else
    scene.ripple(nx, ny, 0.6);
  }, { passive: true });

  // touch drag (keeps tracking while the page scrolls)
  addEventListener('touchmove', e => {
    const t = e.touches[0]; if (!t) return;
    if (scene && !isTouch) scene.setPointer(...ndc(t.clientX, t.clientY));
  }, { passive: true });
  const release = () => scene && scene.releasePointer();
  addEventListener('touchend', release, { passive: true });
  addEventListener('touchcancel', release, { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); }, { passive: true });

  // custom cursor
  if (!isTouch) {
    body.classList.add('has-cursor');
    const cur = $('.cursor'), dot = $('.cursor__dot'), ring = $('.cursor__ring'), label = $('.cursor__label');
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate(${mx}px,${my}px)`; }, { passive: true });
    const loop = () => { rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18; ring.style.transform = `translate(${rx}px,${ry}px)`; requestAnimationFrame(loop); };
    loop();
    document.addEventListener('pointerover', e => {
      const t = e.target.closest('a, button, [data-cursor], .card, .tag');
      cur.classList.toggle('is-hover', !!t && !t.dataset.cursor);
      cur.classList.toggle('has-label', !!(t && t.dataset.cursor));
      label.textContent = t && t.dataset.cursor ? t.dataset.cursor : '';
    });
  }

  // device tilt (gyro)
  const onOrient = e => {
    if (!scene || e.gamma == null) return;
    const x = Math.max(-1, Math.min(1, e.gamma / 35)), y = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
    scene.setTilt(x, y);
  };
  if (false && isTouch && window.DeviceOrientationEvent) { // tilt disabled on phones: too busy
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      body.classList.add('has-gyro-prompt');
      $('#tiltBtn').addEventListener('click', async () => {
        try {
          const r = await DeviceOrientationEvent.requestPermission();
          if (r === 'granted') { addEventListener('deviceorientation', onOrient); toast('Tilt your phone ✦'); }
        } catch (_) {}
        body.classList.remove('has-gyro-prompt');
      });
    } else addEventListener('deviceorientation', onOrient);
  }
}

/* ================= 3D tilt cards (mouse + touch) ================= */
function initTilt() {
  if (reduced || isTouch) return;
  $$('[data-tilt]').forEach(el => {
    const g = document.createElement('span'); g.className = 'glare'; el.appendChild(g);
    const max = el.classList.contains('stat') ? 10 : 7;
    const apply = (x, y) => {
      const r = el.getBoundingClientRect();
      const px = (x - r.left) / r.width, py = (y - r.top) / r.height;
      clearTimeout(clr); el.style.transition = 'transform .15s ease-out';
      el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg) translateZ(0)`;
      el.style.setProperty('--gx', px * 100 + '%'); el.style.setProperty('--gy', py * 100 + '%');
    };
    let clr;
    const reset = () => { el.style.transition = 'transform .6s cubic-bezier(.16,1,.3,1)'; el.style.transform = ''; el.classList.remove('is-touched'); clearTimeout(clr); clr = setTimeout(() => { el.style.transition = ''; }, 650); };
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') apply(e.clientX, e.clientY); });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') reset(); });
    // touch: lean toward the finger, glow, then settle
    let tm;
    const touchAt = (x, y) => { el.classList.add('is-touched'); apply(x, y); clearTimeout(tm); tm = setTimeout(reset, 900); };
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') touchAt(e.clientX, e.clientY); });
    el.addEventListener('touchmove', e => { const t = e.touches[0]; if (t) touchAt(t.clientX, t.clientY); }, { passive: true });
  });
}

/* ================= magnetic buttons ================= */
function initMagnetic() {
  if (isTouch || reduced || !hasGSAP) {
    $$('[data-magnetic]').forEach(el => {
      el.addEventListener('pointerdown', () => { el.style.transition = 'transform .15s'; el.style.transform = 'scale(.94)'; });
      const up = () => { el.style.transform = ''; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    });
    return;
  }
  $$('[data-magnetic]').forEach(el => {
    const xTo = gsap.quickTo(el, 'x', { duration: .6, ease: 'elastic.out(1,.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: .6, ease: 'elastic.out(1,.4)' });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.35);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

/* ================= flip cards ================= */
function initFlipCards() {
  $$('.card[data-flip]').forEach(c => {
    c.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      if (!isTouch && matchMedia('(hover: hover)').matches) return; // desktop flips on hover
      c.classList.toggle('is-flipped');
    });
  });
}

/* ================= typing role rotator ================= */
function initRoles() {
  const el = $('#roleText'); if (!el) return;
  const roles = [
    'I build o9 supply chain systems',
    'I ship agentic AI workflows',
    'I turn 3 hours of work into 20 minutes',
    'I backtest 22 years of gold prices',
    'I write IBPL, Python & R plug-ins',
    'I chat with documents through RAG',
  ];
  let i = 0;
  const type = async () => {
    const text = roles[i];
    for (let k = el.textContent.length; k >= 0; k--) { el.textContent = el.textContent.slice(0, k); await sleep(18); }
    for (let k = 1; k <= text.length; k++) { el.textContent = text.slice(0, k); await sleep(38); }
    i = (i + 1) % roles.length;
    setTimeout(type, 2200);
  };
  setTimeout(type, 2600);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ================= scramble on hover ================= */
function initScramble() {
  const chars = '!<>-_\\/[]{}—=+*^?#01';
  $$('[data-scramble]').forEach(el => {
    const orig = el.textContent; let raf;
    el.addEventListener('pointerenter', () => {
      let f = 0; cancelAnimationFrame(raf);
      const run = () => {
        el.textContent = orig.split('').map((c, i) => i < f / 2 ? c : chars[Math.floor(Math.random() * chars.length)]).join('');
        if (f++ < orig.length * 2) raf = requestAnimationFrame(run); else el.textContent = orig;
      };
      run();
    });
  });
}

/* ================= clock ================= */
function initClock() {
  const c1 = $('#clock'), c2 = $('#clock2');
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const tick = () => { const t = fmt.format(new Date()); c1.textContent = `BLR · ${t} IST`; c2.textContent = t.slice(0, 5); };
  tick(); setInterval(tick, 1000);
  $('#year').textContent = new Date().getFullYear();
}

/* ================= GitHub archive ================= */
const LANG_COLORS = { Python: '#3572A5', JavaScript: '#f1e05a', HTML: '#e34c26', CSS: '#563d7c', TypeScript: '#3178c6', 'Jupyter Notebook': '#DA5B0B', 'C++': '#f34b7d', VBA: '#867db1' };
const FALLBACK_REPOS = [
  { name: 'TestAI', language: 'HTML', description: 'Chatbot using a state of the art LLM', fork: false, updated_at: '2026-10-13' },
  { name: 'Telegram-LLM-Bot-With-Custom-Dataset', language: 'Python', description: '', fork: false, updated_at: '2025-12-26' },
  { name: 'AI-tampered-image-checker', language: 'Python', description: 'Analyzes images to detect whether they are AI-generated or real using metadata inspection, statistical analysis, frequency-domain forensics (DCT/DWT), and heuristic scoring.', fork: false, updated_at: '2025-11-27' },
  { name: 'time', language: 'CSS', description: '', fork: false, updated_at: '2025-03-29' },
  { name: 'Vishnu-Sudhakar.github.io', language: 'HTML', description: '', fork: false, updated_at: '2024-08-19' },
  { name: 'TempConverter', language: 'Python', description: 'F to C', fork: false, updated_at: '2024-07-25' },
  { name: 'BlinkCount', language: 'Python', description: '', fork: false, updated_at: '2024-02-18' },
  { name: 'Analog-clock', language: 'JavaScript', description: 'JS Analog clock', fork: false, updated_at: '2023-12-26' },
  { name: 'QR-Code-Generator', language: 'CSS', description: '', fork: false, updated_at: '2023-12-26' },
  { name: 'VBA', language: null, description: 'Visual Basics for Applications', fork: false, updated_at: '2023-07-14' },
  { name: 'ml.javascript.info', language: null, description: 'Modern JavaScript Tutorial in Malayalam', fork: true, updated_at: '2021-09-03' },
  { name: 'Random-Quote-Gen', language: null, description: '', fork: false, updated_at: '2021-06-04' },
  { name: 'City-Details', language: 'CSS', description: 'Enter city to get its details', fork: false, updated_at: '2021-05-29' },
  { name: 'ChangeColor', language: 'HTML', description: '', fork: false, updated_at: '2021-05-29' },
  { name: 'Breathefresh_2', language: null, description: 'Air Quality Prediction Web', fork: true, updated_at: '2021-05-25' },
  { name: 'Real-Time-Voice-Cloning', language: null, description: 'Clone a voice in 5 seconds to generate arbitrary speech in real-time', fork: true, updated_at: '2020-07-30' },
  { name: 'Face-Detection-JavaScript', language: null, description: '', fork: true, updated_at: '2020-04-04' },
  { name: 'tdesktop', language: null, description: 'Telegram Desktop messaging app', fork: true, updated_at: '2020-01-31' },
  { name: 'code-hacktober', language: null, description: 'Hacktoberfest starter project for first-time contributors', fork: true, updated_at: '2019-06-12' },
];
const DESC_OVERRIDES = { // short, plain descriptions for repos without one
  'Telegram-LLM-Bot-With-Custom-Dataset': 'RAG over your own PDF/DOCX files: FastAPI, ChromaDB and Gemini behind a Telegram bot.',
  'time': 'Live digital clock with day and date, in HTML, CSS & JavaScript.',
  'Vishnu-Sudhakar.github.io': 'This website: Three.js particles, GSAP choreography, touch FX.',
  'TempConverter': 'Fahrenheit ⇄ Celsius converter in Python.',
  'BlinkCount': 'Counts eye blinks from the webcam (OpenCV + dlib eye-aspect-ratio) to fight screen fatigue.',
  'QR-Code-Generator': 'QR code generator in HTML, CSS & JavaScript.',
  'Face-Detection-JavaScript': 'Face detection in the browser with JavaScript (fork).',
  'Breathefresh_2': 'Air quality prediction web app (fork).',
};
async function initGitHub() {
  const box = $('#repos');
  let repos = FALLBACK_REPOS, since = 2018;
  try {
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 5000);
    const [r, u] = await Promise.all([
      fetch('https://api.github.com/users/Vishnu-Sudhakar/repos?per_page=100&sort=updated', { signal: ctrl.signal }),
      fetch('https://api.github.com/users/Vishnu-Sudhakar', { signal: ctrl.signal }),
    ]);
    if (r.ok) { const d = await r.json(); if (Array.isArray(d) && d.length) repos = d; }
    if (u.ok) { const d = await u.json(); if (d.created_at) since = new Date(d.created_at).getFullYear(); }
  } catch (_) { /* fallback list is fine */ }
  repos = [...repos].sort((a, b) => (a.fork - b.fork) || (new Date(b.updated_at) - new Date(a.updated_at)));
  const langs = new Set(repos.map(r => r.language).filter(Boolean));
  $('#ghRepos').textContent = repos.length; $('#ghSince').textContent = since; $('#ghLangs').textContent = Math.max(langs.size, 1);
  const featured = new Set(['Telegram-LLM-Bot-With-Custom-Dataset', 'AI-tampered-image-checker']);
  box.innerHTML = repos.map(r => {
    const desc = DESC_OVERRIDES[r.name] || r.description || (r.fork ? 'Forked to study and contribute.' : 'Small experiment, open source.');
    const date = new Date(r.updated_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    const col = LANG_COLORS[r.language] || '#8b5cff';
    return `<a class="repo${featured.has(r.name) ? ' repo--feature' : ''}" data-fork="${r.fork ? 1 : 0}" href="https://github.com/Vishnu-Sudhakar/${r.name}" target="_blank" rel="noopener" data-tilt>
      <div class="repo__top"><span class="repo__name">${esc(r.name)}</span>${r.fork ? '<span class="repo__fork">fork</span>' : '<span class="mono" style="color:var(--cyan)">↗</span>'}</div>
      <p class="repo__desc">${esc(desc)}</p>
      <div class="repo__meta">${r.language ? `<span class="repo__lang"><i style="background:${col}"></i>${esc(r.language)}</span>` : '<span class="repo__lang"><i style="background:#5d6488"></i>Mixed</span>'}<span>Updated ${date}</span></div>
    </a>`;
  }).join('');
  // filters
  $$('#ghFilters button').forEach(b => b.addEventListener('click', () => {
    $$('#ghFilters button').forEach(x => x.classList.toggle('is-on', x === b));
    const f = b.dataset.f;
    $$('.repo', box).forEach(el => el.classList.toggle('is-hidden', f === 'own' ? el.dataset.fork === '1' : f === 'fork' ? el.dataset.fork === '0' : false));
    if (hasGSAP) { gsap.fromTo($$('.repo:not(.is-hidden)', box), { y: 20, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.03, duration: .6, ease: 'expo.out' }); ScrollTrigger.refresh(); }
  }));
  // tilt + reveal for injected cards
  initTiltOn($$('.repo', box));
  if (hasGSAP) {
    gsap.set('.repo', { y: 50, opacity: 0 });
    ScrollTrigger.batch('.repo', { start: 'top 95%', once: true, onEnter: b => gsap.to(b, { y: 0, opacity: 1, stagger: 0.05, duration: 1, ease: 'expo.out' }) });
    ScrollTrigger.refresh();
  }
}
function initTiltOn(els) {
  if (reduced || isTouch) return;
  els.forEach(el => {
    const g = document.createElement('span'); g.className = 'glare'; el.appendChild(g);
    el.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1), border-color .4s';
    const apply = (x, y) => { const r = el.getBoundingClientRect(), px = (x - r.left) / r.width, py = (y - r.top) / r.height; el.style.transform = `perspective(800px) rotateX(${(0.5 - py) * 8}deg) rotateY(${(px - 0.5) * 8}deg)`; el.style.setProperty('--gx', px * 100 + '%'); el.style.setProperty('--gy', py * 100 + '%'); };
    let tm;
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') apply(e.clientX, e.clientY); });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { el.classList.add('is-touched'); apply(e.clientX, e.clientY); clearTimeout(tm); tm = setTimeout(() => { el.classList.remove('is-touched'); el.style.transform = ''; }, 800); } });
  });
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ================= draggable 3D skill sphere ================= */
function initSphere() {
  const wrap = $('.sphere-wrap'), box = $('#tagSphere'); if (!box || isTouch) return;
  const skills = ['o9 Solutions', 'Graph Cube', 'IBPL', 'Python', 'SQL', 'LangChain', 'RAG', 'GPT-4o', 'Gemini', 'Claude', 'Ollama', 'DeepSeek', 'N8N', 'ChromaDB', 'FastAPI', 'SSIS', 'Power BI', 'DAX', 'Neo4j', 'Node.js', 'TypeScript', 'R', 'VBA', 'AWS', 'GCP', 'Docker', 'Git', 'Jira', 'UiPath', 'Blue Prism', 'Power Automate', 'Figma', 'MQL5', 'MetaTrader 5', 'Supply Planning', 'UAT', 'Prompt Eng.', 'Agentic AI', 'LangFlow', 'Excel'];
  const N = skills.length, els = [], pts = [];
  skills.forEach((s, i) => {
    const el = document.createElement('span'); el.className = 'tag'; el.textContent = s; box.appendChild(el); els.push(el);
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = Math.PI * (3 - Math.sqrt(5)) * i;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    el.addEventListener('click', () => {
      els.forEach(x => x.classList.remove('is-on')); el.classList.add('is-on');
      vy += 0.04; vx += 0.02;
      if (scene) { const b = el.getBoundingClientRect(); scene.ripple((b.left + b.width / 2) / innerWidth * 2 - 1, -((b.top + b.height / 2) / innerHeight * 2 - 1), 1.2); }
    });
  });
  let ax = 0.3, ay = 0, vx = 0.0, vy = 0.004, dragging = false, lx = 0, ly = 0, visible = false;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(wrap);
  wrap.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    vy = dx * 0.0025; if (e.pointerType === 'mouse') vx = -dy * 0.0025;
  }, { passive: true });
  const stop = () => { dragging = false; };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  const render = () => {
    requestAnimationFrame(render);
    if (!visible) return;
    if (!dragging) { vy += (0.003 - vy) * 0.02; vx += (0 - vx) * 0.04; }
    ay += vy; ax += vx; ax = Math.max(-1.2, Math.min(1.2, ax));
    const R = Math.min(wrap.clientWidth, wrap.clientHeight) * 0.4;
    const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    for (let i = 0; i < N; i++) {
      let [x, y, z] = pts[i];
      let x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      let y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const sc = (z2 + 2) / 3, el = els[i];
      el.style.transform = `translate(-50%,-50%) translate3d(${x1 * R}px,${y1 * R}px,0) scale(${0.55 + sc * 0.6})`;
      el.style.opacity = (0.15 + sc * 0.85).toFixed(2);
      el.style.zIndex = Math.round(sc * 100);
      el.style.filter = z2 < -0.3 ? 'blur(1.5px)' : 'none';
    }
  };
  render();
}

/* ================= theme toggle ================= */
function currentTheme() { return document.documentElement.dataset.theme === 'lux' ? 'lux' : 'cosmic'; }
function initTheme() {
  const btn = $('#themeToggle'), label = $('#themeLabel');
  const sync = () => { const lux = currentTheme() === 'lux'; label.textContent = lux ? 'Cosmic' : 'Gold'; btn.setAttribute('aria-label', lux ? 'Switch to cosmic theme' : 'Switch to gold theme'); };
  sync();
  btn.addEventListener('click', () => {
    const next = currentTheme() === 'lux' ? 'cosmic' : 'lux';
    const apply = () => {
      if (next === 'lux') document.documentElement.dataset.theme = 'lux'; else delete document.documentElement.dataset.theme;
      try { localStorage.setItem('vs-theme', next); } catch (_) {}
      sync();
    };
    if (document.startViewTransition && !reduced) document.startViewTransition(apply); else apply();
    if (scene) { scene.setTheme(next); scene.ripple(0, 0, isTouch ? 0.5 : 1.2); }
    if (hasGSAP) setTimeout(() => ScrollTrigger.refresh(), 300);
  });
}

/* ================= misc ================= */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('is-on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('is-on'), 2200);
}
function initMisc() {
  $('#copyMail').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('vishnusudhakar097@gmail.com'); toast('Email copied ✓'); }
    catch (_) { toast('vishnusudhakar097@gmail.com'); }
  });
}
