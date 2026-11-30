// Gamepad support (standard mapping: Xbox / PlayStation layouts), polled once per frame.
//
//   Left stick   move (analog); click: sprint       Right stick  look; click: flashlight
//   RT / LT      fire / aim (hold)                  A            interact (hold)
//   B            crouch                             X            reload
//   Y            next weapon                        LB / RB      frag grenade / ping
//   D-pad        up: next weapon, left: smoke, right: EMP, down: turret
//   Start        pause / resume
//
// In menus the D-pad or left stick moves between buttons, A presses, B goes back, Start deploys
// or resumes. Movement is merged with the keyboard in input.js (sampleInput); look is applied here.
import { THREE } from './engine/three.js';
import { $ } from './engine/dom.js';
import { G } from './game/state.js';
import { reload, throwGrenade, switchWeapon, WEAPONS } from './game/weapons.js';
import { deployTurret } from './game/turrets.js';
import { pause, resume } from './game/flow.js';
import { ping } from './game/ping.js';
import { say } from './ui/hud.js';
import { menuView, showMainMenu } from './ui/menu.js';

const DEAD = .18;                    // stick dead zone
const LOOK = 2.8;                    // radians per second at full deflection (times sensitivity)
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

/** What the pad is asking for this frame; input.js merges it with the keyboard. */
export const pad = { active: false, forward: 0, side: 0, sprint: false, use: false, sensitivity: 1, invertY: false };
let prev = [], sprintLatch = false, told = false, menuHeld = 0;

const playing = () => G.status === 'playing' && !G.overlay;
const stick = v => Math.abs(v) < DEAD ? 0 : Math.sign(v) * (Math.abs(v) - DEAD) / (1 - DEAD);

function firstPad() {
  const list = navigator.getGamepads?.() ?? [];
  for (const g of list) if (g && g.connected !== false && g.buttons?.length >= 12) return g;
  return null;
}

/** A short rumble (when hurt), if the pad supports it. */
export function rumble(strength = .5, ms = 120) {
  const g = firstPad(); if (!g || !pad.active) return;
  try { g.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * .6 }); } catch { /* unsupported */ }
}

// ------------------------------------------------------------------ menus

function menuButtons() {
  return [...document.querySelectorAll('#screen button:not([disabled])')].filter(b => b.offsetParent !== null);
}
function moveFocus(dx, dy) {
  const list = menuButtons(); if (!list.length) return;
  const cur = list.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { (document.getElementById('startBtn') ?? list[0]).focus(); return; }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best = null, bestScore = Infinity;
  for (const b of list) {
    if (b === cur) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
    const along = x * dx + y * dy, across = Math.abs(x * dy - y * dx);
    if (along <= 4) continue;
    const score = along + across * 2.5;
    if (score < bestScore) { best = b; bestScore = score; }
  }
  if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); }
}
function menuInput(g, pressed, dt) {
  const ax = stick(g.axes[0] ?? 0), ay = stick(g.axes[1] ?? 0);
  let dx = (g.buttons[B.RIGHT]?.pressed ? 1 : 0) - (g.buttons[B.LEFT]?.pressed ? 1 : 0) + (Math.abs(ax) > .5 ? Math.sign(ax) : 0);
  let dy = (g.buttons[B.DOWN]?.pressed ? 1 : 0) - (g.buttons[B.UP]?.pressed ? 1 : 0) + (Math.abs(ay) > .5 ? Math.sign(ay) : 0);
  dx = Math.sign(dx); dy = Math.sign(dy);
  if (dx || dy) { menuHeld -= dt; if (menuHeld <= 0) { moveFocus(dx, dy); menuHeld = menuHeld < -1 ? .12 : .28; } }   // repeat while held
  else menuHeld = 0;
  if (pressed(B.A)) { const f = document.activeElement; if (f?.matches?.('#screen button')) f.click(); else moveFocus(0, 1); }
  if (pressed(B.START)) { if (G.status === 'paused' || G.overlay) resume(); else document.getElementById('startBtn')?.click(); }
  if (pressed(B.B)) { const back = ['missionList', 'coopPanel'].map(id => $(id)).find(el => el && !el.classList.contains('hidden')); if (back) back.classList.add('hidden'), $('briefing').classList.toggle('hidden', G.status !== 'briefing'); else if (G.status === 'paused') resume(); else if (G.status === 'briefing' && menuView() === 'briefing') showMainMenu(); }
}

// ------------------------------------------------------------------ play

/** Polls the pad once per frame: look and one-shot actions here; movement into `pad`. */
export function pollGamepad(dt) {
  const g = firstPad();
  if (!g) { pad.active = false; pad.forward = pad.side = 0; pad.use = pad.sprint = false; prev = []; return; }
  const btn = i => !!g.buttons[i]?.pressed || (g.buttons[i]?.value ?? 0) > .5;
  const pressed = i => btn(i) && !prev[i], released = i => !btn(i) && prev[i];
  const anyInput = g.buttons.some((b, i) => b?.pressed && !prev[i]) || g.axes.some(a => Math.abs(a) > .5);
  if (anyInput && !pad.active) { pad.active = true; if (!told) { told = true; say('Controller connected', 2.5); } $('tapResume').style.display = 'none'; }
  if (!pad.active) { prev = g.buttons.map((_, i) => btn(i)); return; }

  const p = G.local;
  if (!playing() || !p) {
    pad.forward = pad.side = 0; pad.use = pad.sprint = false;
    menuInput(g, pressed, dt);
    prev = g.buttons.map((_, i) => btn(i)); return;
  }

  // Movement and look.
  pad.side = stick(g.axes[0] ?? 0); pad.forward = -stick(g.axes[1] ?? 0);
  if (pressed(B.LS)) sprintLatch = !sprintLatch;
  if (Math.hypot(pad.forward, pad.side) < .3) sprintLatch = false;
  pad.sprint = sprintLatch; pad.use = btn(B.A);
  const lx = stick(g.axes[2] ?? 0), ly = stick(g.axes[3] ?? 0);
  if (lx || ly) {
    const zoom = (WEAPONS[p.weapon]?.zoom ?? 21) / 78, k = LOOK * pad.sensitivity * dt * (1 - p.aimBlend * zoom * 1.1);
    p.yaw -= Math.sign(lx) * lx * lx * k;   // squared response: fine aim near the centre
    p.pitch = THREE.MathUtils.clamp(p.pitch - Math.sign(ly) * ly * ly * k * .75 * (pad.invertY ? -1 : 1), -1.3, 1.3);
  }

  // Triggers.
  if (pressed(B.RT)) { p.input.trigger = true; p.input.semi = true; }
  if (released(B.RT)) p.input.trigger = false;
  if (pressed(B.LT)) p.aiming = true;
  if (released(B.LT)) p.aiming = false;

  // One-shot actions.
  if (pressed(B.X)) reload(p);
  if (pressed(B.B)) p.crouched = !p.crouched;
  if (pressed(B.Y) || pressed(B.UP)) {
    const slots = [...p.loadout, 'grenade'], i = slots.indexOf(p.weapon);
    switchWeapon(p, slots[(i + 1) % slots.length]);
  }
  if (pressed(B.LB)) throwGrenade(p);
  if (pressed(B.RB)) ping(p);
  if (pressed(B.RS)) { p.flashlight = !p.flashlight; $('lightBtn').classList.toggle('primary', p.flashlight); }
  if (pressed(B.LEFT)) throwGrenade(p, 'smoke');
  if (pressed(B.RIGHT)) throwGrenade(p, 'emp');
  if (pressed(B.DOWN)) deployTurret(p);
  if (pressed(B.START)) pause();
  prev = g.buttons.map((_, i) => btn(i));
}
