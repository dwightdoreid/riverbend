// Ping: mark a machine or a place for the squad (Z, middle mouse, or the PING touch button in
// co-op). Looking roughly at a visible machine marks it (the marker follows it until it dies);
// otherwise the spot under the crosshair is marked. One ping per player, 8 s, in that player's
// colour, on screen (with distance, and an edge arrow when off-screen) and on the minimap.
// Clients send pings to the host, which shares them with everyone (net.js 'ping').
import { THREE } from '../engine/three.js';
import { G } from './state.js';
import { camera } from '../engine/render.js';
import { castSolid, los } from './world.js';
import { isClient, fxAll, sendPing } from '../net/net.js';
import { sound } from '../engine/audio.js';

export const PING_TIME = 8;
export const PING_COLORS = ['#5cc8a8', '#8fc6f0', '#f3ba65', '#e07a6a'];   // same order as the avatars
const RANGE = 90, CONE = Math.cos(THREE.MathUtils.degToRad(4));

G.pings = new Map();   // player id -> { name, pos: Vector3, enemy: index | -1, t }

/** What player p (the local player) is pinging: [x, y, z] and an enemy index, or null. */
function aim() {
  const eye = camera.getWorldPosition(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3());
  let best = -1, bestDot = CONE;
  G.enemies.forEach((e, i) => {
    if (e.dead) return;
    const c = e.pos.clone().setY(e.type.centerY ?? 1), to = c.clone().sub(eye), d = to.length();
    if (d > RANGE) return;
    const dot = to.normalize().dot(dir);
    if (dot > bestDot && los(eye, c)) { best = i; bestDot = dot; }
  });
  if (best >= 0) { const e = G.enemies[best]; return { at: [e.pos.x, e.type.centerY ?? 1, e.pos.z], enemy: best }; }
  const hit = castSolid(eye, dir, RANGE);
  let pt = hit?.point;
  if (!pt) { const t = dir.y < -.01 ? -eye.y / dir.y : RANGE; pt = eye.clone().addScaledVector(dir, Math.min(t, RANGE)); }
  return { at: [pt.x, Math.max(.3, pt.y), pt.z], enemy: -1 };
}

/** Host/solo: record a ping and share it. */
export function addPing(p, at, enemy = -1) {
  if (!at?.every?.(Number.isFinite)) return;
  const e = enemy >= 0 && G.enemies[enemy] && !G.enemies[enemy].dead ? enemy : -1;
  G.pings.set(p.id, { name: p.local ? 'You' : p.name, pos: new THREE.Vector3(...at), enemy: e, t: PING_TIME, slot: p.id });
  fxAll({ t: 'ping', by: p.id, n: p.name, p: at.map(v => Math.round(v * 100) / 100), e });
  if (p.local) sound('click', .9); else sound('click', .6);
}

/** Client: a ping the host shared. */
export function applyPing(ev) {
  const mine = ev.by === G.local.id;
  G.pings.set(ev.by, { name: mine ? 'You' : ev.n, pos: new THREE.Vector3(...ev.p), enemy: ev.e ?? -1, t: PING_TIME, slot: ev.by });
  sound('click', mine ? .9 : .6);
}

/** The local player pings what they're looking at. */
export function ping(p) {
  if (!p || !p.alive || p.downed) return;
  const { at, enemy } = aim();
  if (isClient()) sendPing(at, enemy); else addPing(p, at, enemy);
}

/** Ages pings; enemy pings follow their machine and end when it dies. */
export function updatePings(dt) {
  for (const [id, g] of G.pings) {
    g.t -= dt;
    const e = g.enemy >= 0 ? G.enemies[g.enemy] : null;
    if (e) { if (e.dead) g.t = Math.min(g.t, .4); else g.pos.set(e.pos.x, e.type.centerY ?? 1, e.pos.z); }
    if (g.t <= 0) G.pings.delete(id);
  }
}
export const clearPings = () => G.pings.clear();
