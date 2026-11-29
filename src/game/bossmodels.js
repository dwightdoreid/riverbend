// Models for the three bosses. Each is built once per fight straight into the enemy's group (no
// template: there is only ever one of each). Shapes follow the hit spheres in bosses.js, and the
// parts each boss's pose() animates are stored in g.userData under the same names as before
// (core, knees, rings, bubble, caps, beam, beamMat, pivot), plus the Warden's vent shutters.
// Model space: -z is the front, y up, metres.
import { THREE } from '../engine/three.js';
import { side, rbox, obox, turn, pin, post, seg, tube, decal, merge, lit } from '../engine/forge.js';
import { M, L, tag, eye, insulator, barrel, collectParts } from './machinemodels.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const glowStd = (color, emissive, k) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: k, roughness: .3 });
const flood = lit(0xfff1d6, 1.6);
/** A lathe-turned part standing upright: profile [[radius, height]...] from base height y. */
function upright(g, prof, m, x, y, z, n = 24) { const o = turn(g, prof, m, { x, y, n }); o.rotation.x = -Math.PI / 2; o.position.z = z; return o; }
/** A beam (box) from a to b, w wide (x) and d deep, oriented with its depth in the y-z plane. */
function beam(g, a, b, w, d, m, r = .04) {
  a = V3(...a); b = V3(...b); const Y = b.clone().sub(a), len = Y.length(); Y.normalize();
  const X = new THREE.Vector3(1, 0, 0), Z = X.clone().cross(Y).normalize(); X.copy(Y).cross(Z).normalize();
  return obox(g, a.add(b).multiplyScalar(.5), X, Y, Z, w, len, d, m, r);
}
/** A horizontal ring (torus lying flat). */
function hoop(g, x, y, z, r, t, m, n = 40) { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, n), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; }
function finish(g) { merge(g); return collectParts(g); }

// ------------------------------------------------------------------ Spillway Warden
// A four-legged dam-maintenance walker: a long armoured hull, twin cannon pods on the flanks, a
// mortar on the deck and, in a frame on its prow, the core behind sliding armour shutters.

export function wardenModel(g, body) {
  // hull (hit sphere y 2.3 r 1.75)
  side(g, [[-1.42, 1.3], [1.25, 1.3], [1.45, 1.65], [1.4, 3.2], [1.0, 3.38], [-1.05, 3.38], [-1.42, 3.05]], 3.0, body, { bevel: .1 });
  for (const s of [-1, 1]) {
    side(g, [[-1.32, 1.5], [1.1, 1.5], [1.25, 1.8], [1.2, 3.0], [-1.1, 3.08], [-1.38, 2.8]], .22, M.plate, { x: s * 1.6, bevel: .04 });
    rbox(g, s * 1.715, 1.62, -.1, .02, .12, 2.3, M.hazard, .005);
    for (const z of [-1.0, -.2, .6]) for (const y of [1.85, 2.8]) pin(g, s * 1.72, y, z, .035, .03, M.steel);
  }
  decal(g, 'LODESTAR · SW-1', -1.717, 2.2, -.2, 1.4, .2, { view: false, color: '#2a2a24' });
  decal(g, 'SPILLWAY MAINT.', 1.717, 2.2, .2, 1.3, .16, { rotY: Math.PI / 2, view: false, color: '#2a2a24' });
  // prow frame around the core (weak spot: hit sphere z -1.85 y 2.45 r .55)
  rbox(g, 0, 3.12, -1.68, 1.9, .2, .55, M.frame, .04); rbox(g, 0, 1.8, -1.68, 1.9, .2, .55, M.frame, .04);
  for (const s of [-1, 1]) rbox(g, s * .85, 2.46, -1.68, .2, 1.5, .55, M.frame, .04);
  rbox(g, 0, 1.74, -1.97, 1.9, .07, .02, M.hazard, .005);
  const back = new THREE.Mesh(new THREE.CircleGeometry(.75, 24), M.hole); back.position.set(0, 2.45, -1.43); back.rotation.y = Math.PI; g.add(back);
  const core = glowStd(0xff9a4a, 0xff6a1a, .3);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.42, 20, 14), core); ball.position.set(0, 2.45, -1.52); g.add(ball);
  const cage = new THREE.Mesh(new THREE.TorusGeometry(.52, .05, 8, 28), M.joint); cage.position.set(0, 2.45, -1.5); g.add(cage);
  for (const a of [0, Math.PI / 2]) { const c = new THREE.Mesh(new THREE.TorusGeometry(.48, .025, 6, 28), M.joint); c.position.set(0, 2.45, -1.5); c.rotation.set(0, Math.PI / 2, a); g.add(c); }
  const doors = [];
  for (const s of [-1, 1]) {                                     // sliding shutters (pose() opens them)
    const d = tag(new THREE.Group(), 'door', { side: s }); d.position.set(s * .38, 2.45, -1.99); g.add(d);
    rbox(d, 0, 0, 0, .76, 1.12, .06, M.plate, .015);
    for (const y of [-.36, 0, .36]) rbox(d, 0, y, -.035, .62, .05, .02, M.joint, .005);
    rbox(d, -s * .34, 0, -.04, .04, 1.0, .02, M.hazard, .004);
    doors.push(d);
  }
  // sensor bar on the prow and a light bar on the deck
  rbox(g, 0, 3.32, -1.7, 1.1, .2, .45, M.frame, .04);
  rbox(g, 0, 3.32, -1.93, .9, .1, .02, M.lens, .01); eye(g, 0, 3.32, -1.942, .8, .04, L.amber);
  rbox(g, 0, 3.48, -1.05, .9, .14, .14, L.amber, .02);
  // twin-barrel cannon pods on the flanks (muzzle x 1.6 y 2.6)
  for (const s of [-1, 1]) {
    rbox(g, s * 1.6, 2.6, -1.05, .5, .55, 1.0, M.frame, .06);
    for (const y of [2.7, 2.5]) barrel(g, s * 1.6, y, -1.5, -2.2, .065);
    rbox(g, s * 1.6, 2.6, -1.62, .38, .4, .2, M.joint, .03);
    tube(g, [[s * 1.6, 2.9, -.7], [s * 1.45, 3.25, -.4], [s * 1.1, 3.4, -.2]], .05, M.tread);
    eye(g, s * 1.6, 2.83, -1.552, .2, .03, L.red);
  }
  // deck: mortar turret, exhaust stacks, conduits
  rbox(g, 0, 3.5, .25, 2.2, .3, 1.8, M.frame, .06);
  upright(g, [[0, 0], [.75, 0], [.8, .12], [.65, .3], [0, .3]], M.joint, 0, 3.62, .7, 24);
  const mortar = new THREE.Group(); mortar.position.set(0, 3.9, .75); mortar.rotation.x = -.5; g.add(mortar);
  post(mortar, 0, .55, 0, .3, 1.2, M.joint, 18, .36);
  hoop(mortar, 0, 1.15, 0, .3, .05, M.steel, 24);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(.25, 18), M.hole); bore.rotation.x = -Math.PI / 2; bore.position.y = 1.16; mortar.add(bore);
  for (const s of [-1, 1]) { rbox(g, s * .42, 4.0, .75, .12, .6, .5, M.frame, .02); pin(g, s * .42, 4.1, .75, .1, .16, M.steel); }
  for (const s of [-1, 1]) {
    post(g, s * .75, 3.95, 1.0, .1, .7, M.joint, 12);
    const top = new THREE.Mesh(new THREE.CircleGeometry(.08, 12), M.hole); top.rotation.x = -Math.PI / 2; top.position.set(s * .75, 4.31, 1.0); g.add(top);
    insulator(g, s * .85, 3.65, -.4, .26, .06);
  }
  // rear: service hatch, radiator louvres, hazard edge and tail lights
  rbox(g, 0, 2.45, 1.45, 1.9, 1.2, .06, M.plate, .03);
  for (let y = 2.0; y <= 2.91; y += .15) rbox(g, -.35, y, 1.49, .9, .05, .04, M.joint, .01);
  rbox(g, .6, 2.45, 1.49, .4, .9, .04, M.frame, .02); pin(g, .6, 2.45, 1.52, .05, .3, M.steel);
  rbox(g, 0, 1.75, 1.47, 2.6, .12, .03, M.hazard, .006);
  for (const s of [-1, 1]) rbox(g, s * 1.2, 3.0, 1.43, .25, .1, .05, L.red, .01);
  // four walking legs, swung from the hips (front-left with back-right)
  let k = 0;
  for (const z of [-.85, .55]) for (const s of [-1, 1]) {
    const leg = tag(new THREE.Group(), 'stride', { phase: ((k++ + (z > 0 ? 1 : 0)) % 2) * Math.PI, amp: .22 });
    leg.position.set(s * 1.15, 1.45, z); g.add(leg);
    pin(leg, 0, 0, 0, .24, .6, M.joint, 16);
    beam(leg, [s * .05, 0, 0], [s * .28, -.62, -.08], .32, .38, body, .04);
    pin(leg, s * .28, -.62, -.08, .17, .48, M.steel, 14);
    beam(leg, [s * .28, -.62, -.08], [s * .2, -1.22, .04], .26, .3, M.frame, .03);
    seg(leg, [s * -.05, -.1, .28], [s * .22, -.9, .14], .05, M.steel);
    seg(leg, [s * -.05, -.1, .28], [s * .08, -.5, .22], .08, M.joint);
    const foot = tag(new THREE.Group(), 'foot'); foot.position.set(s * .2, -1.24, .04); leg.add(foot);
    side(foot, [[-.55, -.21], [.45, -.21], [.5, -.1], [.35, .02], [-.4, .02], [-.6, -.08]], .8, M.tread, { bevel: .03 });
    rbox(foot, 0, .02, 0, .5, .08, .5, M.frame, .02);
  }
  Object.assign(g.userData, { core, doors });
  return finish(g);
}

// ------------------------------------------------------------------ Ironwalker
// A two-legged construction walker: a cab with a slanted windscreen, a lattice crane boom over the
// top, a rivet gun on the right shoulder, and glowing knee actuators (the targets) in each leg.

const HIP = [1.5, 4.4, .3], KNEE = [1.7, 2.7, -.3], FOOT = [1.6, .5, .5];
export function ironwalkerModel(g, body) {
  // cab (hit sphere y 5.4 r 2.1)
  side(g, [[-1.82, 4.35], [-1.55, 4.08], [1.6, 4.08], [1.85, 4.35], [1.85, 6.5], [1.5, 6.75], [-1.1, 6.75], [-1.85, 6.0]], 3.9, body, { bevel: .1 });
  side(g, [[-1.9, 5.98], [-1.13, 6.76], [-1.07, 6.7], [-1.84, 5.92]], 2.7, M.lens, { bevel: .01 });
  for (const s of [-1, 1]) beam(g, [s * 1.4, 5.97, -1.9], [s * 1.4, 6.75, -1.12], .1, .1, M.frame, .02);
  rbox(g, 0, 4.25, -1.86, 3.6, .22, .06, M.hazard, .01);
  for (const s of [-1, 1]) {
    rbox(g, s * 1.97, 5.4, 0, .1, 1.8, 3.0, M.plate, .03);
    for (const z of [-1.2, 0, 1.2]) for (const y of [4.7, 6.1]) pin(g, s * 2.03, y, z, .04, .04, M.steel);
  }
  decal(g, 'RIVERBEND WORKS', -2.03, 5.75, 0, 2.2, .26, { view: false, color: '#2b2618', align: 'center' });
  decal(g, 'IW-04', -2.03, 5.2, 0, 1.6, .5, { view: false, color: '#2b2618', align: 'center' });
  decal(g, 'IW-04', 2.03, 5.4, .6, 1.4, .44, { rotY: Math.PI / 2, view: false, color: '#2b2618', align: 'center' });
  // core in an armoured ring below the windscreen (weak spot: hit sphere y 5 z -2.35 r .75)
  const core = glowStd(0xffd08a, 0xff9a3a, .3);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.68, 22, 16), core); ball.position.set(0, 5.0, -1.95); g.add(ball);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.8, .13, 10, 32), M.joint); ring.position.set(0, 5.0, -1.9); g.add(ring);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = rbox(g, Math.cos(a) * .8, 5.0 + Math.sin(a) * .8, -2.02, .16, .16, .12, M.frame, .02); c.rotation.z = a; }
  for (const s of [-1, 1]) {                                              // LODESTAR's sensor bar, bolted on
    rbox(g, s * 1.2, 5.0, -1.92, .7, .16, .1, M.frame, .02); eye(g, s * 1.2, 5.0, -1.975, .56, .05, L.amber);
    rbox(g, s * 1.45, 6.88, -.9, .34, .26, .22, M.frame, .03); eye(g, s * 1.45, 6.88, -1.015, .26, .16, flood);  // work lights
  }
  // roof, crane boom (lattice), hook
  rbox(g, 0, 6.85, .4, 2.6, .25, 2.4, M.frame, .05);
  rbox(g, 0, 7.2, 1.2, 1.0, .6, .8, M.frame, .06); pin(g, 0, 7.3, 1.2, .16, 1.2, M.steel);
  const base = V3(0, 7.3, 1.2), tipP = V3(0, 11.5, -3.8), up = V3(0, .736, .677);
  const chord = (t, k) => { const w = .34 * (1 - t * .55), p = base.clone().lerp(tipP, t); return k === 2 ? p.addScaledVector(up, .5 * (1 - t * .55)) : p.add(V3(k ? w : -w, 0, 0)); };
  for (const k of [0, 1, 2]) seg(g, chord(0, k), chord(1, k), .07, body);
  const N = 8;
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    seg(g, chord(t0, 0), chord(t1, 1), .03, body); seg(g, chord(t1, 0), chord(t1, 1), .03, body);
    seg(g, chord(t0, i % 2), chord(t1, 2), .03, body); seg(g, chord(t1, 2), chord(t1, (i + 1) % 2), .03, body);
  }
  pin(g, 0, 11.5, -3.8, .2, .4, M.joint, 14);
  seg(g, [0, 11.3, -3.8], [0, 8.65, -3.8], .025, M.steel);
  rbox(g, 0, 8.42, -3.8, .55, .45, .38, M.hazard, .04);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(.18, .05, 8, 16, Math.PI * 1.3), M.steel); hook.position.set(0, 8.0, -3.8); hook.rotation.set(0, Math.PI / 2, Math.PI * .85); g.add(hook);
  seg(g, [0, 7.7, 1.75], chord(.55, 2), .025, M.steel);                   // luffing cable
  // rivet gun on the right shoulder (muzzle x 2.2 y 5.4)
  rbox(g, 2.25, 5.4, -.45, .72, .72, 1.2, M.frame, .08);
  barrel(g, 2.25, 5.4, -1.0, -2.3, .13);
  rbox(g, 2.25, 5.4, -1.25, .5, .5, .3, M.joint, .04);
  pin(g, 2.25, 6.02, -.2, .3, .44, M.joint, 18);
  tube(g, [[2.25, 5.8, -.45], [2.32, 5.95, -.65], [2.25, 5.78, -.85]], .06, M.tread);
  eye(g, 2.25, 5.66, -1.055, .3, .03, L.red);
  // folded manipulator on the left shoulder
  pin(g, -2.15, 5.6, -.1, .22, .3, M.joint, 14);
  seg(g, [-2.2, 5.6, -.1], [-2.4, 4.7, -.7], .14, body);
  seg(g, [-2.4, 4.7, -.7], [-2.3, 4.15, -1.45], .1, M.frame);
  for (const s of [-1, 1]) seg(g, [-2.3, 4.15, -1.45], [-2.3 + s * .12, 3.95, -1.7], .04, M.steel);
  // engine pack, stacks and beacons at the back
  rbox(g, 0, 5.2, 1.98, 3.0, 1.6, .5, M.frame, .06);
  for (let x = -1.2; x <= 1.21; x += .3) rbox(g, x, 5.2, 2.24, .06, 1.3, .04, M.joint, .01);
  for (const s of [-1, 1]) {
    post(g, s * .7, 7.3, 1.75, .14, 1.3, M.joint, 12);
    const top = new THREE.Mesh(new THREE.CircleGeometry(.11, 12), M.hole); top.rotation.x = -Math.PI / 2; top.position.set(s * .7, 7.96, 1.75); g.add(top);
    rbox(g, s * 1.2, 7.0, 1.4, .3, .3, .3, L.amber, .04);
  }
  // legs: a hip joint, a thigh beam with a ram, the knee actuator, and a shin with the foot that
  // swings about the knee (and folds back when the walker kneels)
  const knees = {};
  for (const s of [-1, 1]) {
    const hip = [s * HIP[0], HIP[1], HIP[2]], knee = [s * KNEE[0], KNEE[1], KNEE[2]];
    pin(g, hip[0], hip[1], hip[2], .48, .9, M.joint, 18);
    beam(g, hip, knee, .55, .75, body, .06);
    rbox(g, hip[0], 3.6, -.05, .6, .5, .82, M.plate, .03);
    seg(g, [s * 1.95, 4.5, -.55], [s * 1.95, 3.1, -.75], .1, M.steel); seg(g, [s * 1.95, 4.5, -.55], [s * 1.95, 3.8, -.65], .16, M.joint);
    const km = glowStd(0xffb24a, 0xff8a1a, 1.6);
    const kb = new THREE.Mesh(new THREE.SphereGeometry(.62, 16, 12), km); kb.position.set(...knee); g.add(kb);
    knees[s < 0 ? 'kneeL' : 'kneeR'] = km;
    const kr = new THREE.Mesh(new THREE.TorusGeometry(.66, .1, 8, 28), M.joint); kr.position.set(...knee); kr.rotation.y = Math.PI / 2; g.add(kr);
    const shin = tag(new THREE.Group(), 'stride', { phase: s < 0 ? 0 : Math.PI, amp: .16 }); shin.position.set(...knee); g.add(shin);
    const f = [s * (FOOT[0] - KNEE[0]), FOOT[1] - KNEE[1], FOOT[2] - KNEE[2]];
    beam(shin, [0, -.4, .05], f, .5, .62, body, .06);
    rbox(shin, s * .03, -1.3, .32, .44, .9, .06, M.hazard, .01);
    seg(shin, [s * .3, -.6, .25], [s * .25, -1.8, .6], .07, M.steel);
    const foot = tag(new THREE.Group(), 'foot'); foot.position.set(...f); shin.add(foot);
    pin(foot, 0, 0, 0, .26, .7, M.joint, 14);
    side(foot, [[-1.15, -.5], [1.0, -.5], [1.1, -.3], [.8, -.1], [-.6, -.05], [-1.2, -.28]], 1.3, M.frame, { bevel: .05 });
    rbox(foot, 0, -.46, -.1, 1.36, .1, 2.2, M.tread, .03);
    for (const x of [-.4, 0, .4]) side(foot, [[-1.15, -.5], [-1.45, -.45], [-1.3, -.3]], .3, M.tread, { x, bevel: .02 });
  }
  Object.assign(g.userData, { core, knees });
  return finish(g);
}

// ------------------------------------------------------------------ LODESTAR Core
// The final boss: a glowing sphere in a cage on a stepped plinth, wrapped in turning rings, fed by
// four capacitor pylons. The arc sweep fires from an emitter that circles the plinth wall.

export function coreModel(g, body, { caps: CAPS, beam: BEAM }) {
  // plinth with a glowing emitter channel at the beam's height
  upright(g, [[0, 0], [4.1, 0], [4.1, .35], [3.85, .45], [3.85, 1.15], [3.75, 1.2], [3.75, 1.4], [3.85, 1.45], [3.85, 1.65], [3.5, 1.8], [3.4, 2.05], [2.3, 2.15], [1.7, 2.6], [0, 2.6]], body, 0, 0, 0, 40);
  hoop(g, 0, BEAM.y, 0, 3.77, .05, L.blue, 64);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = rbox(g, Math.cos(a) * 3.9, .8, Math.sin(a) * 3.9, .14, .6, .3, M.frame, .02); r.rotation.y = -a; }
  for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * Math.PI * 2; decal(g, 'LODESTAR', Math.cos(a) * 3.865, 1.0, Math.sin(a) * 3.865, 1.2, .2, { rotY: Math.PI / 2 - a, view: false, color: '#8fb8cc', align: 'center' }); }
  // socket, struts, crown
  upright(g, [[0, 0], [1.7, 0], [1.5, .8], [.9, 1.4], [0, 1.45]], M.frame, 0, 2.6, 0, 32);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    seg(g, [c * 3.0, 2.15, s * 3.0], [c * 1.45, 4.5, s * 1.45], .16, M.frame);
    post(g, c * 3.0, 2.2, s * 3.0, .24, .2, M.joint, 12);
  }
  upright(g, [[0, 0], [1.0, 0], [1.15, .25], [.75, .6], [.3, .95], [0, 1.0]], M.frame, 0, 7.95, 0, 32);
  post(g, 0, 9.15, 0, .08, .5, M.steel, 8);
  const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), L.blue); tipGlow.position.y = 9.45; g.add(tipGlow);
  // the core and its cage
  const coreMat = glowStd(0xbfe8ff, 0x3fa8ff, 1.2);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 24), coreMat); ball.position.y = 6; g.add(ball);
  hoop(g, 0, 6, 0, 2.27, .07, M.joint, 48);
  for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.TorusGeometry(2.27, .045, 6, 48), M.joint); m.position.y = 6; m.rotation.y = k * Math.PI / 4; g.add(m); }
  // turning rings, each with clamps
  const ringMat = glowStd(0x9fe0ff, 0x3fa8ff, 1.4), rings = [];
  for (let i = 0; i < 3; i++) {
    const r = 3 + i * .45, grp = new THREE.Group(); grp.position.y = 6; g.add(grp);
    grp.add(tag(new THREE.Mesh(new THREE.TorusGeometry(r, .09, 8, 64), ringMat), 'ring'));
    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2, c = rbox(grp, Math.cos(a) * r, Math.sin(a) * r, 0, .26, .26, .32, M.frame, .04); c.rotation.z = a; }
    rings.push(grp);
  }
  const shield = new THREE.MeshBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide });
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(3.9, 32, 20), shield); bubble.position.y = 6; g.add(bubble);
  // capacitor pylons (targets: hit spheres y 3.2 r .95)
  const caps = {};
  for (const [id, [x, z]] of Object.entries(CAPS)) {
    upright(g, [[0, 0], [.95, 0], [.95, .25], [.65, .35], [.55, 2.15], [.75, 2.3], [.75, 2.4], [0, 2.4]], M.frame, x, 0, z, 20);
    post(g, x, .62, z, .64, .22, M.hazard, 20);
    hoop(g, x, .38, z, .97, .03, L.blue, 32);
    for (let i = 0; i < 3; i++) post(g, x, 1.1 + i * .3, z, .66, .05, M.ceramic, 20);
    const m = glowStd(0x9fe0ff, 0x5fc4ff, 2);
    const ball2 = new THREE.Mesh(new THREE.SphereGeometry(.8, 18, 12), m); ball2.position.set(x, 3.2, z); g.add(ball2); caps[id] = m;
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; seg(g, [x + Math.cos(a) * .9, 2.4, z + Math.sin(a) * .9], [x + Math.cos(a) * .9, 4.05, z + Math.sin(a) * .9], .045, M.steel); }
    upright(g, [[0, 0], [1.0, 0], [.9, .14], [.4, .3], [0, .32]], M.frame, x, 4.05, z, 20);
    insulator(g, x, 4.35, z, .4, .1);
    tube(g, [[x, 4.7, z], [x * .62, 6.2, z * .62], [x * .3, 6.0, z * .3]], .08, M.tread);
  }
  // the arc emitter, circling the plinth wall with the beam
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: .8, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const beamMesh = new THREE.Mesh(new THREE.BoxGeometry(.25, .25, BEAM.len), beamMat); beamMesh.geometry.translate(0, 0, -BEAM.len / 2 - 2.5);
  const pivot = new THREE.Group(); pivot.position.y = BEAM.y; pivot.add(beamMesh); g.add(pivot);
  rbox(pivot, 0, 0, -3.95, .9, .5, .35, M.frame, .05);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(.16, 16), L.blue); mouth.position.z = -4.13; mouth.rotation.y = Math.PI; pivot.add(mouth);
  Object.assign(g.userData, { coreMat, rings, bubble, caps, beam: beamMesh, beamMat, pivot });
  return finish(g);
}
