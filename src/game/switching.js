// Substation switching, modelled as a network. A mission describes nodes (busbars, line sections,
// short stubs between devices), sources (always live) and devices that join two nodes:
//
//   switching: {
//     sources: ['grid1', 'grid2'],
//     nodes: { bus1: { label: 'Bus 1', zone: [x0, z0, x1, z1] }, s1: { stub: true }, f7: { label: 'Feeder 7', zone: [...] } },
//     devices: {
//       'CB-IN1': { kind: 'breaker', prop: 'cbIn1', a: 'grid1', b: 's1' },
//       'ISO-IN1': { kind: 'isolator', prop: 'isoIn1', a: 's1', b: 'bus1' },
//       'ES-B1': { kind: 'earth', prop: 'esB1', a: 'bus1' },
//     },
//     goal: { closed: [...], open: [...], locked: [...], live: ['f7'] },
//     programme: [{ op: 'open' | 'close' | 'lock', dev }, { op: 'prove', node }],   // shown below Lineman
//     remote: { device: 'CB-IN1', every: 30, warn: 9, who, warning, blocked, closed },   // Halvard's SCADA
//     dps: 30,
//   }
//
// What's live is worked out from the network: every node joined to a source through closed
// breakers and isolators. The rules follow real practice:
//   - Breakers make and break current: always allowed (except closing onto earths).
//   - Isolators must not make or break current: operating one may charge or drain a stub, but must
//     not change whether a busbar or line is live, and must not tie two separately-live parts
//     together. Otherwise: arc flash, damage, and the isolator jams for a while.
//   - Earth switches only go on a section that has just been proven dead at its test point.
//   - Anything that energises an earthed section is a fault that trips the station: mission failed.
//   - A node can carry a fault (nodes: { id: { fault: true, faultAt: [x, z] } }, e.g. a damaged cable):
//     closing anything that would energise it trips: a flash at the device, which stays open (an
//     isolator also jams). Isolate the fault first, then restore around it.
//   - Lock & tag: an open breaker or isolator (or an applied earth) can be locked; locked devices
//     can't be operated by anyone, Halvard's remote control included.
//   - A proof of dead is voided by any operation on a device touching that section.
//
// Device states live in their props' styles ('open' / 'closed' / 'locked'; a locked earth is
// applied), test points in theirs ('idle' / 'dead' / 'live'), so checkpoints and co-op sync carry
// them. Live zones hurt players and machines alike.
import { THREE } from '../engine/three.js';
import { G } from './state.js';
import { hurt, damageEnemy, explosionFx, burst } from './combat.js';
import { isActive } from './players.js';
import { sfxAt } from './fx.js';
import { feed, radio } from '../ui/hud.js';
import { fxAll, isClient } from '../net/net.js';
import { runEvents } from './mission.js';

const JAM = 20;                 // seconds an isolator stays jammed after an arc flash
const REACH = { handle: 1.25, lock: 1.05, test: 1.4 };
const TIME = { breaker: 1.4, isolator: 2.2, earth: 2, lock: 1.2, test: 1.8 };
const voice = () => cfg()?.voice ?? 'Juno · Halvard dispatch';   // who talks you through it

const cfg = () => G.mission?.switching;
const dev = id => cfg().devices[id];
const propOf = id => G.props[dev(id).prop];
export const isLocked = id => propOf(id)?.style === 'locked';
export const isClosed = id => { const s = propOf(id)?.style; return s === 'closed' || (dev(id).kind === 'earth' && s === 'locked'); };
const nodeLabel = n => cfg().nodes[n]?.label ?? n;
const testPointFor = n => Object.values(G.props).find(q => q.type === 'testpoint' && q.def.node === n);
const proven = n => testPointFor(n)?.style === 'dead';

// ---------------------------------------------------------------- the network

/** Live and earthed nodes, and connected components, for a given set of closed devices. */
function solve(closed) {
  const c = cfg(), names = Object.keys(c.nodes), adj = Object.fromEntries(names.map(n => [n, []]));
  for (const [id, d] of Object.entries(c.devices)) if (d.kind !== 'earth' && closed(id)) { adj[d.a].push(d.b); adj[d.b].push(d.a); }
  const comp = {}; let k = 0;
  for (const n of names) {
    if (comp[n] !== undefined) continue;
    const stack = [n]; comp[n] = k;
    while (stack.length) for (const m of adj[stack.pop()]) if (comp[m] === undefined) { comp[m] = k; stack.push(m); }
    k++;
  }
  const liveComp = new Set(c.sources.map(s => comp[s]));
  const earthComp = new Set(Object.entries(c.devices).filter(([id, d]) => d.kind === 'earth' && closed(id)).map(([, d]) => comp[d.a]));
  return { comp, live: new Set(names.filter(n => liveComp.has(comp[n]))), earthed: new Set(names.filter(n => earthComp.has(comp[n]))) };
}
let net = null;
const refresh = () => { net = cfg() ? solve(isClosed) : null; };
export const nodeLive = n => { if (!net) refresh(); return !!net?.live.has(n); };
export const nodeEarthed = n => { if (!net) refresh(); return !!net?.earthed.has(n); };

const inRect = (pos, [x0, z0, x1, z1]) => pos.x >= x0 && pos.x < x1 && pos.z >= z0 && pos.z < z1;
/** Is this point inside a live section of the yard? */
export function liveAt(pos) {
  const c = cfg(); if (!c) return false;
  if (!net) refresh();
  return Object.entries(c.nodes).some(([n, nd]) => nd.zone && net.live.has(n) && inRect(pos, nd.zone));
}

export function goalReached(goal = cfg().goal) {
  return (goal.closed ?? []).every(isClosed) && (goal.open ?? []).every(id => !isClosed(id))
    && (goal.locked ?? []).every(isLocked) && (goal.live ?? []).every(nodeLive);
}

// ---------------------------------------------------------------- operating devices

const jam = () => (G.switching ??= { jam: {}, step: 0, remoteT: null, warned: false, told: false }).jam;
const jammedFor = id => Math.max(0, (jam()[id] ?? 0) - G.elapsed);

function arcFlash(at, text) {
  explosionFx(at); fxAll({ t: 'boom', p: [at.x, at.y, at.z] });
  burst(at.clone().setY(2), 0x9fd6ff, 40, 7);
  for (const p of G.players) if (isActive(p) && p.pos.distanceTo(at) < 5) hurt(p, 35, at);
  radio(voice(), text);
}

function stationFault(id) {
  const at = propOf(id).pos.clone();
  explosionFx(at); fxAll({ t: 'boom', p: [at.x, at.y, at.z] });
  burst(at.clone().setY(2.5), 0xffffff, 70, 10);
  for (const p of G.players) if (isActive(p) && p.pos.distanceTo(at) < 7) hurt(p, 60, at);
  feed('FAULT · ' + id + ' closed onto earths · Kelso Street tripped');
  G.fault = id;
  runEvents([
    { do: 'radio', who: voice(), text: cfg().faultText ?? 'That was the earths! You energised an earthed section and the whole station tripped.' },
    { do: 'wait', time: 2.5 }, { do: 'fail' },
  ]);
}

/** Closing onto a faulted section: protection trips it straight back open. */
function faultTrip(id, n, remote) {
  const d = dev(id), nd = cfg().nodes[n];
  if (d.kind === 'isolator' && !remote) jam()[id] = G.elapsed + JAM;
  if (nd.faultAt) { const at = new THREE.Vector3(nd.faultAt[0], .5, nd.faultAt[1]); explosionFx(at); fxAll({ t: 'boom', p: [at.x, at.y, at.z] }); }
  feed('FAULT · ' + id + ' closed onto the fault in ' + nodeLabel(n) + ' · protection tripped');
  arcFlash(propOf(id).pos.clone(), cfg().faultTripText ?? ('That\'s the fault! ' + nodeLabel(n) + ' is still connected. Isolate it on both sides before you restore anything.'));
}

/** Voids proofs of dead on the sections a device touches. */
function voidProofs(d) {
  for (const n of [d.a, d.b]) { const tp = n && testPointFor(n); if (tp && tp.style !== 'idle') tp.setStyle('idle'); }
}

/** Opens or closes device id. by: the player (null for Halvard's remote control). Returns true if it moved. */
export function operate(id, by, remote = false) {
  const d = dev(id), prop = propOf(id), closing = !isClosed(id);
  if (isLocked(id)) return false;
  if (jammedFor(id) > 0) return false;
  refresh();
  if (d.kind === 'earth') {
    if (closing && ((!proven(d.a) && !net.earthed.has(d.a)) || net.live.has(d.a))) {   // a second earth may go on an earthed section
      radio(voice(), 'Not until ' + nodeLabel(d.a) + ' is proven dead. Use the test point first.');
      return false;
    }
  } else {
    const after = solve(x => x === id ? closing : isClosed(x));
    if (closing && [...after.earthed].some(n => after.live.has(n))) { voidProofs(d); prop.setStyle('closed'); refresh(); stationFault(id); return true; }
    const faulted = closing && Object.keys(cfg().nodes).find(n => cfg().nodes[n].fault && after.live.has(n) && !net.live.has(n));
    if (faulted) { faultTrip(id, faulted, remote); return false; }
    if (d.kind === 'isolator' && !remote) {
      const c = cfg(), stub = n => c.nodes[n].stub;
      const changed = Object.keys(c.nodes).find(n => !stub(n) && net.live.has(n) !== after.live.has(n));
      const parallel = closing && net.live.has(d.a) && net.live.has(d.b) && net.comp[d.a] !== net.comp[d.b];
      if (changed || parallel) {
        jam()[id] = G.elapsed + JAM;
        feed('ARC FLASH · ' + id + (parallel ? ' closed between two live sections' : closing ? ' made load current' : ' broke load current'));
        arcFlash(prop.pos.clone(), parallel
          ? 'Arc flash! ' + id + ' tied two live sections together. Isolators can\'t do that: open the other side first.'
          : closing ? 'Arc flash! ' + id + ' would have energised ' + nodeLabel(changed) + '. Isolators don\'t make load: use the breaker.'
            : 'Arc flash! ' + id + ' was carrying current. Open the breaker first, then the isolator.');
        return false;
      }
    }
  }
  voidProofs(d);
  prop.setStyle(closing ? 'closed' : 'open');
  refresh();
  feed((remote ? 'REMOTE · ' : '') + id + (d.kind === 'earth' ? (closing ? ' earth applied' : ' earth removed') : closing ? ' closed' : ' opened'));
  sfxAt(prop.pos, 'reload', 1.2, 40);
  return true;
}

function toggleLock(id) {
  const d = dev(id), prop = propOf(id);
  if (isLocked(id)) { prop.setStyle(d.kind === 'earth' ? 'closed' : 'open'); feed(id + ' lock removed'); return true; }
  const lockable = d.kind === 'earth' ? isClosed(id) : !isClosed(id);
  if (!lockable) return false;
  prop.setStyle('locked'); feed(id + ' locked & tagged'); sfxAt(prop.pos, 'pickup', .8, 20);
  return true;
}

function proveDead(tp) {
  refresh();
  const n = tp.def.node, live = net.live.has(n);
  tp.setStyle(live ? 'live' : 'dead');
  feed(nodeLabel(n) + (live ? ' tests LIVE' : ' proven dead'));
  if (live) radio(voice(), nodeLabel(n) + ' is still live. Find what\'s feeding it before you go near the earth.');
  sfxAt(tp.pos, live ? 'hit' : 'pickup', 1, 20);
}

// ---------------------------------------------------------------- interaction

const opText = (id, d) => d.kind === 'earth' ? (isClosed(id) ? 'Remove earth ' : 'Apply earth ') + id : (isClosed(id) ? 'Open ' : 'Close ') + id;

/** The switching action within reach of player p, as an interaction candidate. */
export function switchCandidate(p) {
  const c = cfg(); if (!c) return null;
  let best = null, bestD = Infinity;
  const consider = (key, pos, reach) => { const dd = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z); if (dd < reach && dd < bestD) { best = key; bestD = dd; } };
  for (const [id, d] of Object.entries(c.devices)) { const q = propOf(id); if (!q) continue; consider(id + '|handle', q.handle, REACH.handle); consider(id + '|lock', q.lockAt, REACH.lock); }
  for (const q of Object.values(G.props)) if (q.type === 'testpoint') consider(q.id + '|test', q.pos, REACH.test);
  if (!best) return null;
  const [id, part] = best.split('|'), never = 1e9;
  if (part === 'test') return { type: 'switch', obj: best, name: 'Prove ' + nodeLabel(G.props[id].def.node) + ' dead', time: TIME.test };
  const d = dev(id);
  if (part === 'lock') {
    if (isLocked(id)) return { type: 'switch', obj: best, name: 'Remove lock & tag · ' + id, time: TIME.lock };
    const lockable = d.kind === 'earth' ? isClosed(id) : !isClosed(id);
    return { type: 'switch', obj: best, name: lockable ? 'Lock & tag · ' + id : 'Lock & tag: ' + (d.kind === 'earth' ? 'apply the earth first' : id + ' must be open'), time: lockable ? TIME.lock : never };
  }
  const j = jammedFor(id);
  if (j > 0) return { type: 'switch', obj: best, name: id + ' jammed after the arc flash · ' + Math.ceil(j) + ' s', time: never };
  if (isLocked(id)) return { type: 'switch', obj: best, name: id + ' is locked out', time: never };
  return { type: 'switch', obj: best, name: opText(id, d), time: TIME[d.kind] };
}

export function switchAction(key, p) {
  const [id, part] = key.split('|');
  if (part === 'test') proveDead(G.props[id]);
  else if (part === 'lock') toggleLock(id);
  else operate(id, p);
  refresh();
}

// ---------------------------------------------------------------- switching programme

const stepDone = s => s.op === 'prove' ? proven(s.node) : s.op === 'lock' ? isLocked(s.dev) : s.op === 'open' ? !isClosed(s.dev) : isClosed(s.dev);
function stepText(s) {
  if (s.op === 'prove') return 'Prove ' + nodeLabel(s.node) + ' dead (test point)';
  const d = dev(s.dev);
  if (s.op === 'lock') return 'Lock & tag ' + s.dev;
  if (d.kind === 'earth') return (s.op === 'close' ? 'Apply earth ' : 'Remove earth ') + s.dev;
  return (s.op === 'open' ? 'Open ' : 'Close ') + s.dev;
}
const stepPos = s => s.op === 'prove' ? testPointFor(s.node)?.pos : s.op === 'lock' ? propOf(s.dev)?.lockAt : propOf(s.dev)?.handle;

/** Is the written programme shown? (Lineman works from the goal and the mimic board alone.) */
export const programmeShown = () => !!cfg()?.programme && G.difficulty !== 'lineman';

/** The programme step the player is on: { n, total, text, pos, key } or null when finished. */
export function programmeStep() {
  const c = cfg(); if (!c?.programme) return null;
  const S = G.switching ??= { jam: {}, step: 0, remoteT: null, warned: false, told: false };
  while (S.step < c.programme.length && stepDone(c.programme[S.step])) S.step++;
  const s = c.programme[S.step]; if (!s) return null;
  const key = s.op === 'prove' ? testPointFor(s.node)?.id + '|test' : s.dev + '|' + (s.op === 'lock' ? 'lock' : 'handle');
  return { n: S.step + 1, total: c.programme.length, text: stepText(s), pos: stepPos(s), key };
}

// ---------------------------------------------------------------- live-zone visuals, damage, Halvard

let visuals = null;
export function setupSwitching() {
  visuals = null; net = null;
  G.switching = { jam: {}, step: 0, remoteT: null, warned: false, told: false };
  G.fault = null;
  const c = cfg(); if (!c) return;
  visuals = {};
  for (const [name, nd] of Object.entries(c.nodes)) {
    if (!nd.zone) continue;
    const [x0, z0, x1, z1] = nd.zone, w = x1 - x0, d = z1 - z0;
    const mat = new THREE.MeshStandardMaterial({ color: 0x6fc4ff, emissive: 0x3f9cff, emissiveIntensity: 0, transparent: true, opacity: 0, depthWrite: false });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), mat); floor.position.set((x0 + x1) / 2, .12, (z0 + z1) / 2); G.dynRoot.add(floor);
    const arcs = [];
    for (let i = 0; i < Math.max(3, Math.round(w * d / 60)); i++) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(.06, 1, .06), new THREE.MeshBasicMaterial({ color: 0xd8f0ff }));
      a.visible = false; G.dynRoot.add(a); arcs.push(a);
    }
    visuals[name] = { floor, mat, arcs, rect: nd.zone };
  }
}

/** For checkpoints: the parts of the switching state that aren't in prop styles. */
export const switchingSnapshot = () => G.switching ? { step: G.switching.step, remoteT: G.switching.remoteT } : null;
export function restoreSwitching(s) { if (s && G.switching) Object.assign(G.switching, s, { jam: {}, warned: false }); refresh(); }

function updateRemote(dt) {
  const r = cfg().remote, S = G.switching; if (!r || G.status !== 'playing') return;
  if (S.remoteT === null) { if (!isClosed(r.device)) S.remoteT = r.every; return; }   // starts once it's first opened
  S.remoteT -= dt;
  if (!S.warned && S.remoteT <= r.warn && !isLocked(r.device) && !isClosed(r.device)) { S.warned = true; radio(r.who ?? voice(), r.warning); }
  if (S.remoteT > 0) return;
  S.remoteT = r.every; S.warned = false;
  if (isClosed(r.device)) return;
  if (isLocked(r.device)) { feed('REMOTE · close ' + r.device + ' refused: locked out'); if (!S.told) { S.told = true; radio(r.who ?? voice(), r.blocked); } return; }
  if (operate(r.device, null, true)) radio(r.who ?? voice(), r.closed);
}

export function updateSwitching(dt) {
  const c = cfg(); if (!c || !visuals) return;
  refresh();
  for (const [name, v] of Object.entries(visuals)) {
    const on = net.live.has(name), [x0, z0, x1, z1] = v.rect;
    v.mat.opacity = on ? .42 + Math.random() * .12 : 0; v.mat.emissiveIntensity = on ? 2.6 : 0;
    for (const a of v.arcs) {
      a.visible = on && Math.random() < .35;
      if (a.visible) { const h = 2 + Math.random() * 5; a.position.set(x0 + Math.random() * (x1 - x0), h / 2, z0 + Math.random() * (z1 - z0)); a.scale.y = h; a.rotation.z = (Math.random() - .5) * .5; }
    }
  }
  // Faulted cable: the odd spark where it's damaged.
  for (const nd of Object.values(c.nodes)) if (nd.fault && nd.faultAt && Math.random() < dt * .8) burst(new THREE.Vector3(nd.faultAt[0], .4, nd.faultAt[1]), 0xffc070, 6, 2.5);
  // A proof of dead doesn't survive the section going live.
  for (const q of Object.values(G.props)) if (q.type === 'testpoint' && q.style === 'dead' && net.live.has(q.def.node)) q.setStyle('idle');
  if (isClient()) return;
  updateRemote(dt);
  // Damage ticks (host): players and machines standing in live zones.
  G.zoneTick = (G.zoneTick ?? 0) - dt;
  if (G.zoneTick > 0) return;
  G.zoneTick = .25;
  const dps = c.dps ?? 30;
  for (const p of G.players) if (isActive(p) && liveAt(p.pos)) { hurt(p, dps * .25, p.pos.clone().add(new THREE.Vector3(0, -1, 0))); sfxAt(p.pos, 'hit', .5, 20); }
  for (const e of G.enemies) if (!e.dead && liveAt(e.pos)) damageEnemy(e, dps * 1.5 * .25, false, null, { explosive: true });
}
