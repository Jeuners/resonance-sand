// Settings panel on the right edge: collapsible (tab, P key or Esc), persisted in localStorage.
import { PALETTES } from './sand.js';

export const DEFAULTS = {
  grains: 0,        // 0 = automatic by device, otherwise 128 / 256 / 384 (texture edge)
  palette: 'desert',
  base: 0.22,       // resting vibration after the intro
  jump: 0.11,       // how far a grain jumps per step
  size: 1,          // grain size
  glow: 1,          // how bright sand heaps up on node lines
  mouse: 1,         // pointer strength
  radius: 0.14,     // pointer radius
  scroll: 1,        // how much scrolling shakes the sand
  fade: 1.2,        // seconds to cross-fade between patterns
  volume: 0.5,
  bells: 0.6,       // bell density
  follow: true,     // pattern follows the section in view
  n: 1, m: 2,
};
const KEY = 'resonanceSand.settings';
const PALETTE_LABELS = { desert: 'Desert', moonsand: 'Moon sand', ember: 'Ember', emerald: 'Emerald', sapphire: 'Sapphire' };

export function loadSettings(initial = {}) {
  try { return { ...DEFAULTS, ...initial, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS, ...initial }; }
}
const save = (cfg) => localStorage.setItem(KEY, JSON.stringify(cfg));

const SLIDERS = [
  ['Volume', 'volume', 0, 1, 0.01, 'Sound volume. Sound only starts with the Sound button in the header.'],
  ['Bells', 'bells', 0, 1, 0.01, 'How often bells fall. More sand movement means more notes.'],
  ['Resting vibration', 'base', 0, 1, 0.01, 'How strongly the sand keeps vibrating after the intro.'],
  ['Jump distance', 'jump', 0.02, 0.3, 0.005, 'How far a grain jumps per step. Larger settles faster.'],
  ['Grain size', 'size', 0.5, 3, 0.05, 'Size of each grain.'],
  ['Glow on lines', 'glow', 0, 2, 0.05, 'How bright the sand heaps up on node lines.'],
  ['Pointer strength', 'mouse', 0, 1.5, 0.05, 'How strongly the pointer excites the sand.'],
  ['Pointer radius', 'radius', 0.04, 0.4, 0.01, 'Reach of the pointer.'],
  ['Scroll effect', 'scroll', 0, 1.5, 0.05, 'How much scrolling shakes the sand.'],
  ['Pattern fade (s)', 'fade', 0.3, 3, 0.1, 'Seconds to cross-fade between two patterns.'],
];
const PRESETS = [[1, 2], [3, 5], [4, 7], [2, 9], [6, 6], [1, 1]];

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...children); return e;
};

/** @param api { apply(), setMode(n,m), reload() } */
export function buildPanel(cfg, api) {
  const panel = $('#panel'), tab = $('#panel-tab'), body = panel.querySelector('.panel__body');
  const inputs = {};
  const set = (key, value, apply = true) => { cfg[key] = value; save(cfg); if (apply) api.apply(); };

  for (const [label, key, min, max, step, hint] of SLIDERS) {
    const id = `s-${key}`;
    const out = el('output', { for: id });
    const input = el('input', { type: 'range', id, min, max, step, value: cfg[key], title: hint });
    const show = () => { out.textContent = String(+(+input.value).toFixed(3)); };
    input.addEventListener('input', () => { set(key, +input.value); show(); });
    show(); inputs[key] = { input, show };
    body.append(el('div', { class: 'field' }, el('label', { for: id }, label), out, input));
  }

  const palette = el('select', { id: 's-palette' }, ...Object.keys(PALETTES).map((k) => el('option', { value: k }, PALETTE_LABELS[k] || k)));
  palette.value = cfg.palette;
  palette.addEventListener('change', () => set('palette', palette.value));
  body.prepend(el('div', { class: 'field' }, el('label', { for: 's-palette' }, 'Sand colour'), palette));

  const grains = el('select', { id: 's-grains' },
    el('option', { value: 0 }, 'Automatic'), el('option', { value: 128 }, '16,000 (light)'),
    el('option', { value: 256 }, '65,000'), el('option', { value: 384 }, '147,000 (strong GPU)'));
  grains.value = String(cfg.grains);
  grains.addEventListener('change', () => { set('grains', +grains.value, false); api.reload(); });
  body.prepend(el('div', { class: 'field' }, el('label', { for: 's-grains' }, 'Grains (reloads page)'), grains));

  const follow = el('input', { type: 'checkbox', id: 's-follow' }); follow.checked = cfg.follow;
  follow.addEventListener('change', () => set('follow', follow.checked, false));
  const nIn = el('input', { type: 'number', id: 's-n', min: 1, max: 12, value: cfg.n, 'aria-label': 'Pattern n' });
  const mIn = el('input', { type: 'number', id: 's-m', min: 1, max: 12, value: cfg.m, 'aria-label': 'Pattern m' });
  const clamp = (v) => Math.max(1, Math.min(12, +v || 1));
  const changeMode = () => { cfg.n = clamp(nIn.value); cfg.m = clamp(mIn.value); save(cfg); api.setMode(cfg.n, cfg.m); };
  nIn.addEventListener('change', changeMode); mIn.addEventListener('change', changeMode);
  const presets = el('div', { class: 'presets' }, ...PRESETS.map(([a, b], i) =>
    el('button', { type: 'button', title: `Key ${i + 1}`, onclick: () => { nIn.value = a; mIn.value = b; changeMode(); } }, `${a}, ${b}`)));
  body.append(
    el('div', { class: 'field field--mode' }, el('span', { class: 'lab' }, 'Pattern n, m'), nIn, mIn, presets),
    el('div', { class: 'field field--check' }, follow, el('label', { for: 's-follow' }, 'Pattern follows scrolling')),
  );

  body.append(el('button', { type: 'button', class: 'reset', onclick: () => {
    const hadGrains = cfg.grains; Object.assign(cfg, DEFAULTS); save(cfg);
    for (const [, key] of SLIDERS) { inputs[key].input.value = cfg[key]; inputs[key].show(); }
    palette.value = cfg.palette; grains.value = '0'; follow.checked = true; nIn.value = cfg.n; mIn.value = cfg.m;
    api.apply(); api.setMode(cfg.n, cfg.m);
    if (hadGrains !== 0) api.reload();
  } }, 'Reset to defaults'));

  const open = (on) => {
    panel.classList.toggle('open', on);
    tab.setAttribute('aria-expanded', String(on));
    panel.toggleAttribute('inert', !on);
    localStorage.setItem('resonanceSand.panelOpen', on ? '1' : '0');
  };
  tab.addEventListener('click', () => open(!panel.classList.contains('open')));
  panel.querySelector('.panel__close').addEventListener('click', () => { open(false); tab.focus(); });
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select, textarea')) return;
    if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.altKey) open(!panel.classList.contains('open'));
    if (e.key === 'Escape' && panel.classList.contains('open')) open(false);
  });
  open(localStorage.getItem('resonanceSand.panelOpen') === '1' || location.search.includes('panel'));

  return { syncMode(a, b) { nIn.value = a; mIn.value = b; } };
}
