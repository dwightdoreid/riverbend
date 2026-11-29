// Graphics setting: Auto (the default), Low, Medium or High, saved in this browser.
//
// Auto picks a starting preset for the device, then runs a frame-rate safety net while playing:
// every 2 s it averages the frame time, and if the game runs under ~45 fps it steps one rung down
// the LADDER (render resolution first, then the preset). It climbs back only within the same
// preset (resolution only), because changing preset recompiles shaders and would cause a hitch
// every time it flipped. A preset picked by hand is left alone.
//
// G.quality is always the preset in effect (vfx.js scales particle counts by it).
// Add ?fps=1 to the URL for an on-screen frame-rate readout.
import { G } from './state.js';
import { renderer, setQuality, setRenderScale } from '../engine/render.js';
import { $ } from '../engine/dom.js';
import { say } from '../ui/hud.js';

const KEY = 'riverbend.quality';
const MODES = ['auto', 'low', 'medium', 'high'];
const LABEL = { low: 'Low', medium: 'Medium', high: 'High' };

// Rungs from best to cheapest: [preset, resolution scale].
const LADDER = [
  ['high', 1], ['high', .85],
  ['medium', 1], ['medium', .85], ['medium', .7],
  ['low', 1], ['low', .85], ['low', .7], ['low', .6],
];
const WINDOW = 2;            // seconds of frames per average
const SLOW = 1 / 45;         // average frame time above this steps down
const FAST = 1 / 57;         // ...below this, three windows in a row, steps back up
const WARMUP = 3;            // seconds ignored after deploying (shader compiles, streaming)
const SETTLE = 1;            // seconds ignored after each change
const HITCH = .25;           // a single frame this long is a hitch (tab switch, GC), not the steady rate

let mode = 'auto', rung = 2;
const net = { t: 0, frames: 0, settle: WARMUP, fast: 0, told: false };

function stored() { try { return localStorage.getItem(KEY); } catch { return null; } }
function store(v) { try { localStorage.setItem(KEY, v); } catch { /* not persisted */ } }

/** The starting preset Auto picks for this device. */
export function detectPreset() {
  const mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
  let gpu = '';
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; } catch { /* unknown */ }
  if (/swiftshader|llvmpipe|software|microsoft basic render/i.test(gpu)) return 'low';   // no GPU at all
  if ((mem && mem <= 2) || (cores && cores <= 2)) return 'low';
  return 'medium';
}

function applyRung(i) {
  rung = i;
  const [preset, scale] = LADDER[i];
  if (G.quality !== preset) { G.quality = preset; setQuality(preset); }
  setRenderScale(scale);
  updateNote();
}

/** Sets the Graphics option ('auto', 'low', 'medium' or 'high'), as the settings menu does. */
export function setGraphics(v) {
  mode = MODES.includes(v) ? v : 'auto';
  store(mode);
  applyRung(LADDER.findIndex(([p]) => p === (mode === 'auto' ? detectPreset() : mode)));
  net.t = net.frames = net.fast = 0; net.settle = WARMUP;
  if ($('quality').value !== mode) $('quality').value = mode;
}

function updateNote() {
  const [preset, scale] = LADDER[rung], el = $('qualityNote');
  if (el) el.textContent = mode === 'auto' ? LABEL[preset] + (scale < 1 ? ' · ' + Math.round(scale * 100) + '%' : '') : '';
}

function step(dir) {
  const next = rung + dir;
  if (next < 0 || next >= LADDER.length) return false;
  if (dir < 0 && LADDER[next][0] !== LADDER[rung][0]) return false;   // climb only within a preset
  applyRung(next);
  net.settle = SETTLE;
  return true;
}

/** Called every frame with the real (unclamped) frame time in seconds. */
export function updateGraphics(rawDt) {
  updateMeter(rawDt);
  if (mode !== 'auto' || G.status !== 'playing' || document.hidden) { net.t = net.frames = 0; net.settle = WARMUP; return; }
  if (rawDt > HITCH) { net.t = net.frames = 0; return; }
  if (net.settle > 0) { net.settle -= rawDt; return; }
  net.t += rawDt; net.frames++;
  if (net.t < WINDOW) return;
  const avg = net.t / net.frames; net.t = net.frames = 0;
  if (avg > SLOW) {
    net.fast = 0;
    if (step(1) && !net.told) { net.told = true; say('Graphics lowered to keep the frame rate up', 3); }
  } else if (avg < FAST) {
    if (++net.fast >= 3) { net.fast = 0; step(-1); }
  } else net.fast = 0;
}

/** For the autotest: Auto, starting from the given preset instead of the detected one. */
export function startAuto(preset) { setGraphics('auto'); applyRung(LADDER.findIndex(([p]) => p === preset)); }
/** For the autotest: the current mode and rung. */
export const graphicsState = () => ({ mode, preset: LADDER[rung][0], scale: LADDER[rung][1], rung });

// ------------------------------------------------------------------ ?fps=1 readout

const meter = new URLSearchParams(location.search).has('fps') ? { t: 0, n: 0, el: null } : null;
function updateMeter(dt) {
  if (!meter) return;
  if (!meter.el) {
    meter.el = document.createElement('div');
    meter.el.style.cssText = 'position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:60;font:9px/1.2 ui-monospace,monospace;color:#cfe;background:#0009;padding:1px 6px;border-radius:0 0 4px 4px;white-space:nowrap;pointer-events:none';
    document.body.append(meter.el);
  }
  meter.t += dt; meter.n++;
  if (meter.t < .5) return;
  const [preset, scale] = LADDER[rung], info = renderer.info.render;
  meter.el.textContent = Math.round(meter.n / meter.t) + ' fps · ' + (meter.t / meter.n * 1000).toFixed(1) + ' ms · ' + preset + ' ' + Math.round(scale * 100) + '% · ' + info.calls + ' calls' + (mode === 'auto' ? '' : ' (fixed)') + (G.local && G.status !== 'briefing' ? ' · x ' + G.local.pos.x.toFixed(1) + ' z ' + G.local.pos.z.toFixed(1) : '');
  meter.t = meter.n = 0;
}

export function setupGraphics() {
  $('quality').onchange = e => setGraphics(e.target.value);
  setGraphics(stored() ?? 'auto');
}
