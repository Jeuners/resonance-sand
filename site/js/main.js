import config from '../config.js';
import { Sand } from './sand.js';
import { loadSettings, buildPanel } from './panel.js';
import { Sound } from './audio.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#sand'), intro = $('#intro'), stone = $('#stone');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEYS = [[1, 2], [3, 5], [4, 7], [2, 9], [6, 6], [1, 1]];   // keys 1-6 jump to these patterns
const HOLD_SECONDS = 1.8;
const cfg = loadSettings({ palette: config.palette });

if (!config.panel) { $('#panel').remove(); $('#panel-tab').remove(); }
if (!config.sound) $('#sound').remove();
if (!config.intro) intro.remove();

const sound = new Sound();
let sand;
try {
  const small = Math.min(innerWidth, innerHeight) < 700;
  sand = new Sand(canvas, cfg.grains || (small ? 128 : 256));
} catch (e) {
  console.warn('WebGL sand unavailable, falling back to a static background:', e);
  document.body.classList.add('no-sand');
}

let amp = 0, target = 0;
let hold = 0, holding = false, introActive = !!config.intro;
let rest = reduced || localStorage.getItem('resonanceSand.rest') === '1';
const baseAmp = () => (rest ? 0 : cfg.base);
let panelApi;

function setMode(n, m) {
  sand?.setMode(n, m, cfg.fade);
  sound.setMode(n, m);
  panelApi?.syncMode(n, m);
}

function apply() {
  sound.setVolume(cfg.volume);
  sound.density = rest ? 0 : cfg.bells;
  if (!sand) return;
  sand.u.uStep.value = cfg.jump;
  sand.u.uRadius.value = cfg.radius;
  sand.mat.uniforms.uSize.value = cfg.size;
  sand.mat.uniforms.uGlow.value = cfg.glow;
  sand.setPalette(cfg.palette);
  if (!introActive) target = baseAmp();
}
apply();
if (config.panel) {
  panelApi = buildPanel(cfg, {
    apply,
    setMode: (n, m) => setMode(n, m),
    reload: () => { sessionStorage.setItem('resonanceSand.intro', '1'); location.reload(); },
  });
}
setMode(cfg.n, cfg.m);
if (!introActive) { amp = target; sand?.warmup(reduced ? 0 : 240, 1.0); }   // intro disabled in config

// ---------- Intro: hold the stone ----------
function startHold(e) { if (introActive) { holding = true; e?.preventDefault?.(); } }
const stopHold = () => { holding = false; };
stone?.addEventListener('pointerdown', (e) => { stone.setPointerCapture(e.pointerId); startHold(e); });
stone?.addEventListener('pointerup', stopHold);
stone?.addEventListener('pointercancel', stopHold);
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) return;
  if (introActive && e.code === 'Space') { e.preventDefault(); startHold(); }
  else if (introActive && e.key === 'Escape') enter(false);
  else if (!introActive && /^[1-6]$/.test(e.key)) { [cfg.n, cfg.m] = KEYS[+e.key - 1]; setMode(cfg.n, cfg.m); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') stopHold(); });
$('#skip')?.addEventListener('click', () => enter(false));

function enter(animated) {
  if (!introActive) return;
  introActive = false; holding = false;
  if (!animated && intro) intro.style.transition = 'none';   // entering quietly: no slide
  intro?.classList.add('gone');
  intro?.setAttribute('inert', '');
  sessionStorage.setItem('resonanceSand.intro', '1');
  target = baseAmp();
  if (!animated) { amp = target; sand?.warmup(reduced ? 0 : 240, 1.0); }   // skipped: pattern is there immediately
}
if (introActive && (sessionStorage.getItem('resonanceSand.intro') === '1' || reduced || location.search.includes('skip'))) enter(false);

// ---------- Rest switch ----------
const restBtn = $('#rest');
restBtn.setAttribute('aria-pressed', String(rest));
restBtn.addEventListener('click', () => {
  rest = !rest; localStorage.setItem('resonanceSand.rest', rest ? '1' : '0');
  restBtn.setAttribute('aria-pressed', String(rest));
  sound.density = rest ? 0 : cfg.bells;
  if (!introActive) target = baseAmp();
});

// ---------- Sound switch (needs a click, never autoplays) ----------
const soundBtn = $('#sound');
async function toggleSound(on) {
  if (on) await sound.start(); else sound.stop();
  soundBtn?.setAttribute('aria-pressed', String(on));
}
soundBtn?.addEventListener('click', () => toggleSound(!sound.an));
if (location.search.includes('sound')) toggleSound(true);   // for testing with autoplay allowed

// ---------- Scroll: pattern per section, speed raises the amplitude ----------
const io = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting && !introActive && cfg.follow) {
    [cfg.n, cfg.m] = en.target.dataset.mode.split(',').map(Number); setMode(cfg.n, cfg.m);
  }
}, { threshold: 0.55 });
document.querySelectorAll('[data-mode]').forEach((s) => io.observe(s));
let lastY = scrollY, scrollBoost = 0;
addEventListener('scroll', () => {
  const v = Math.min(Math.abs(scrollY - lastY) / 80, 1); lastY = scrollY;
  scrollBoost = Math.max(scrollBoost, v * 0.5 * cfg.scroll);
}, { passive: true });

// ---------- Pointer excites the sand locally ----------
let px = 0.5, py = 0.5, pStrength = 0, pActive = false;
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;                  // touch: scrolling stays free
  if (e.target.closest?.('#panel, #panel-tab')) return;   // no excitation over the panel
  px = e.clientX / innerWidth; py = 1 - e.clientY / innerHeight; pActive = true;
  pStrength = Math.min(pStrength + 0.15 * cfg.mouse, 0.6 * cfg.mouse);
});

// ---------- Loop ----------
let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  if (document.hidden || !sand) return;
  const dt = Math.min((t - last) / 1000, 0.05); last = t;

  if (introActive) {
    hold = Math.max(0, Math.min(1, hold + (holding ? dt / HOLD_SECONDS : -dt / 0.6)));
    stone?.style.setProperty('--p', hold.toFixed(3));
    target = hold;
    if (hold >= 1) enter(true);
  }
  scrollBoost *= Math.pow(0.02, dt); pStrength *= Math.pow(0.05, dt);
  const effective = rest && !introActive ? 0 : target + scrollBoost;
  amp += (effective - amp) * Math.min(dt * 3, 1);
  sand.u.uAmp.value = amp;
  sound.amp = amp;
  sand.setPointer(px, py, pActive && !rest ? pStrength : 0);
  sand.step(dt);
}
requestAnimationFrame(loop);
addEventListener('resize', () => sand?.resize());
