// Par-time autopilot. Loaded by src/main.js when the URL has ?partimes=mNN (see tools/par_times.py).
// Plays one mission through the real game at walking speed: follows nav paths to the current
// objective, holds E on objective interactions, waits out holds, timers and escorts. Fights are
// not simulated: a machine that engages, hunts or harasses within 30 m (or that an objective needs
// dead) is removed instantly and counted, so par_times.py can add a fight allowance per kill.
// Writes a JSON report into <pre id="partimes-result"> and sets document.title to PARTIMES DONE.
import { G } from '../src/game/state.js';
import { CAMPAIGN } from '../src/missions/index.js';
import { world, moveBlocked } from '../src/game/world.js';
import { objectivePosFor, currentObjective, objectiveTargets } from '../src/game/mission.js';
import { damageEnemy } from '../src/game/combat.js';
import { damageProp } from '../src/game/props.js';
import { canvas } from '../src/engine/render.js';
import * as flow from '../src/game/flow.js';
import { isClosed } from '../src/game/switching.js';

const ID = new URLSearchParams(location.search).get('partimes');
const frame = () => new Promise(r => requestAnimationFrame(r));
const key = (type, k) => canvas.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
const held = new Set();
function hold(k, on) {
  if (on && !held.has(k)) { key('keydown', k); held.add(k); }
  if (!on && held.has(k)) { key('keyup', k); held.delete(k); }
}
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Breaker order that solves a switching objective (from the mission's briefing rules).
const SWITCH_ORDER = { m08: ['A', 'C', 'D', 'B'] };
const STALL = 240;
/** A point along the escort route at distance s (the vehicle sits at G.escort.s). */
function escortPoint(s) {
  const { pts, cum } = G.escort; s = Math.max(0, Math.min(s, cum[cum.length - 1]));
  let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const t = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
}   // game seconds without objective progress before giving up

// Our own pathfinding on a 0.5 m grid against the player's real collision (the enemy nav grid is
// 1 m and can miss thin walls). Rebuilt every few seconds, since doors open and vehicles move.
const CELL = .5, R = .34;
const grid = { w: 0, h: 0, ox: 0, oz: 0, cells: null };
function buildGrid() {
  const b = world.bounds;
  Object.assign(grid, { ox: -b.x, oz: -b.z, w: Math.floor(2 * b.x / CELL) + 1, h: Math.floor(2 * b.z / CELL) + 1 });
  grid.cells = new Uint8Array(grid.w * grid.h);
  for (let j = 0; j < grid.h; j++) for (let i = 0; i < grid.w; i++) grid.cells[j * grid.w + i] = moveBlocked(grid.ox + i * CELL, grid.oz + j * CELL, R) ? 1 : 0;
}
const ci = x => Math.round((x - grid.ox) / CELL), cj = z => Math.round((z - grid.oz) / CELL);
const openCell = (i, j) => i >= 0 && j >= 0 && i < grid.w && j < grid.h && !grid.cells[j * grid.w + i];
function nearestOpen(i, j) {
  if (openCell(i, j)) return [i, j];
  for (let r = 1; r < 16; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++)
    if (Math.max(Math.abs(di), Math.abs(dj)) === r && openCell(i + di, j + dj)) return [i + di, j + dj];
  return null;
}
const clear = (a, b) => { const d = flat(a, b), n = Math.ceil(d / .2); for (let k = 1; k <= n; k++) { const t = k / n; if (moveBlocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, R - .04)) return false; } return true; };
function findPath(from, to) {
  const s = nearestOpen(ci(from.x), cj(from.z)), g = nearestOpen(ci(to.x), cj(to.z));
  if (!s || !g) return null;
  const W = grid.w, n = W * grid.h, gs = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const start = s[1] * W + s[0], goal = g[1] * W + g[0];
  const hx = c => Math.hypot(c % W - g[0], Math.floor(c / W) - g[1]);
  const heap = [[hx(start), start]]; gs[start] = 0;
  const push = (f, c) => { heap.push([f, c]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  let found = false;
  while (heap.length) {
    const [, c] = pop(); if (done[c]) continue; done[c] = 1;
    if (c === goal) { found = true; break; }
    const x = c % W, z = Math.floor(c / W);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, nz = z + dz; if (!openCell(nx, nz) || (dx && dz && (!openCell(x + dx, z) || !openCell(x, z + dz)))) continue;
      const nc = nz * W + nx, t = gs[c] + Math.hypot(dx, dz);
      if (t < gs[nc]) { gs[nc] = t; came[nc] = c; push(t + hx(nc), nc); }
    }
  }
  if (!found) return null;
  const pts = []; for (let c = goal; c !== -1; c = came[c]) pts.push({ x: grid.ox + (c % W) * CELL, z: grid.oz + Math.floor(c / W) * CELL });
  pts.reverse();
  // String-pull: keep only the corners a straight walk can't skip.
  const out = []; let a = { x: from.x, z: from.z }, k = 0;
  while (k < pts.length - 1) { let far = k + 1; while (far + 1 < pts.length && clear(a, pts[far + 1])) far++; out.push(pts[far]); a = pts[far]; k = far; }
  return out.length ? out : [pts[pts.length - 1]];
}

async function run() {
  const i = CAMPAIGN.findIndex(m => m.id === ID);
  const q = document.getElementById('quality'); q.value = 'low'; q.dispatchEvent(new Event('change'));
  G.simSteps = 4;
  flow.selectMission(i); for (let k = 0; k < 3; k++) await frame();
  document.getElementById('startBtn').click(); for (let k = 0; k < 3; k++) await frame();
  const P = G.local, out = { id: ID, splits: [], kills: {}, killHp: 0, log: [], result: null, stall: null };
  let gridAt = 0, swStep = 0, swStart = (SWITCH_ORDER[ID] ?? []).map(id => isClosed(id)), gridFor = -1, rawGoal = null, goalFree = null, path = null, pathGoal = null, pathAt = -99, lastObj = -1, lastProgress = 0, stuckPos = P.pos.clone(), stuckAt = 0, dodge = 0;

  const kill = e => {
    if (e.dead) return;
    const hp = e.hp; damageEnemy(e, 1e7, false, P, { explosive: 'he' });
    if (!e.dead) { e.hp = 0; damageEnemy(e, 1e7, false, P); }
    if (e.dead) {
      out.kills[e.type.name] = (out.kills[e.type.name] ?? 0) + 1; out.killHp += hp;
      // Kills during timed phases (survive, hold, sync, uplink) cost no extra time: the clock runs anyway.
      out.log.push([currentObjective()?.type ?? 'interact', e.type.name, Math.round(hp)]);
    }
  };

  while (G.status === 'playing' || G.status === 'paused') {
    if (G.status === 'paused') flow.resume();
    await frame();
    P.health = 1e6;
    const o = currentObjective();
    if (G.objective !== lastObj) { out.splits.push({ n: G.objective, name: o?.name ?? 'end', t: +G.elapsed.toFixed(1) }); lastObj = G.objective; lastProgress = G.elapsed; }
    if (G.elapsed - lastProgress > STALL) { out.stall = { objective: o?.name, type: o?.type ?? 'interact' }; break; }

    // Fights: machines that come for the player (or the things being defended) are dealt with.
    const tags = o?.type === 'kill' ? o.tag : null;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = flat(e.pos, P.pos), needed = (tags && e.def.tag === tags) || o?.type === 'eliminate';
      if ((needed && d < 40) || (d < 30 && (e.state === 'engage' || e.hunt || e.def.harass))) kill(e);
    }
    // Escorts stop while machines are near the vehicle: clear them.
    if (o?.type === 'escort' && G.escort) {
      const v = G.props[G.escort.cfg.prop].pos, rr = (G.escort.cfg.contactRadius ?? 9) + 4;
      for (const e of G.enemies) if (!e.dead && flat(e.pos, v) < rr) kill(e);
    }
    if (o?.type === 'destroy') for (const id of o.targets) { const p = G.props[id]; if (p.style !== 'wrecked' && flat(p.pos, P.pos) < 25) { out.log.push(['destroy', 'target:' + id, Math.round(p.hp)]); damageProp(p, 1e7); } }

    // Interactions the objective needs (objective holds, or 'use' props it points at).
    const it = P.interaction, ids = o ? objectiveTargets(o) : [];
    let raw = objectivePosFor(P), breaker = null;
    if (o?.type === 'switching') {
      const order = SWITCH_ORDER[ID] ?? [];
      while (swStep < order.length && isClosed(order[swStep]) !== swStart[swStep]) swStep++;
      breaker = order[swStep] ?? null;
      raw = breaker ? G.props[G.mission.switching.breakers[breaker].panel].pos : null;
    }
    if (o?.type === 'escort' && G.escort) raw = escortPoint(G.escort.s - 4.5);   // walk behind the vehicle, never in its way
    const wanted = it && (it.type === 'objective' || (it.type === 'use' && ids.includes(it.obj?.id)) || (it.type === 'breaker' && it.obj === breaker));
    hold('e', !!wanted);

    // Movement: follow a nav path to the free spot nearest the objective point (targets often sit
    // inside a solid: a panel, a terminal, a machine), until the interaction prompt shows up.
    if (G.objective !== gridFor || G.elapsed - gridAt > 3) { buildGrid(); gridFor = G.objective; gridAt = G.elapsed; path = null; }   // doors and vehicles move
    if (raw && (!rawGoal || flat(rawGoal, raw) > .5)) { rawGoal = { x: raw.x, z: raw.z }; const c = nearestOpen(ci(raw.x), cj(raw.z)); goalFree = c ? { x: grid.ox + c[0] * CELL, z: grid.oz + c[1] * CELL } : raw; path = null; }
    const goal = raw ? goalFree : null;
    const near = wanted || (goal && flat(goal, P.pos) < .6);
    if (goal && !near) {
      if (!path || !pathGoal || flat(pathGoal, goal) > 1.5 || G.elapsed - pathAt > 2) { path = findPath(P.pos, goal) ?? [{ x: goal.x, z: goal.z }]; pathGoal = { x: goal.x, z: goal.z }; pathAt = G.elapsed; }
      while (path.length > 1 && flat(path[0], P.pos) < .5) path.shift();
      const wp = path[0] ?? goal;
      P.yaw = Math.atan2(-(wp.x - P.pos.x), -(wp.z - P.pos.z)); P.pitch = 0;
      // Unstick: if we haven't moved in a while, sidestep for a moment.
      if (G.elapsed - stuckAt > 2.5) { if (flat(stuckPos, P.pos) < .5) dodge = .6; stuckPos.copy(P.pos); stuckAt = G.elapsed; }
      dodge -= .05 * G.simSteps;
      hold('w', true); hold(Math.floor(G.elapsed) % 2 ? 'a' : 'd', dodge > 0); if (dodge <= 0) { hold('a', false); hold('d', false); }
    } else { hold('w', false); hold('a', false); hold('d', false); }
  }
  for (const k of [...held]) hold(k, false);
  out.result = G.status; out.time = +G.elapsed.toFixed(1);
  const pre = document.createElement('pre'); pre.id = 'partimes-result'; pre.textContent = JSON.stringify(out); document.body.append(pre);
  document.title = 'PARTIMES DONE';
}
run().catch(e => {
  const pre = document.createElement('pre'); pre.id = 'partimes-result'; pre.textContent = JSON.stringify({ id: ID, crash: String(e.stack || e) }); document.body.append(pre);
  document.title = 'PARTIMES DONE';
});
