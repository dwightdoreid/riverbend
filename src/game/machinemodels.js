// Models for the regular machines (the bosses are in bossmodels.js and share the materials here).
// Each type's model is built once as a template, merged to a few draw calls, then cloned per
// machine; the clone gets its own body material (hit flash and stun flicker) and its own copies of
// any material it animates. Shapes follow each type's hit spheres in bots.js, so what you see is
// what you can hit. Model space: -z is the machine's front, y up, metres.
//
// LODESTAR's fleet: grid-maintenance hardware with armour bolted on (insulators, cable conduits,
// hazard stripes, unit markings), lit by amber and red sensor bars. Halvard's Tallymen: sleek white
// shells with blue light.
//
// Tagged parts (userData.role): 'rotor' spins, 'head' scans while patrolling, 'leg' walks
// (userData.side, .phase), 'stride' swings fore and aft (and 'foot' stays level), 'wheel' rolls, 'beacon' and 'beam' are driven by the type's pose().
import { THREE } from '../engine/three.js';
import { pbr, lit, side, rbox, turn, pin, post, seg, tube, decal, merge, rr } from '../engine/forge.js';
import { smoke, sparks } from './vfx.js';
import { G } from './state.js';

const W = { view: false };
export const M = {
  frame: pbr({ color: 0x343b40, metal: .8, rough: .42, wear: 4, ...W }),
  joint: pbr({ color: 0x1f2326, metal: .6, rough: .5, wear: 5, ...W }),
  steel: pbr({ color: 0x8e979c, metal: 1, rough: .3, wear: 6, ...W }),
  tread: pbr({ color: 0x1a1c1e, metal: .2, rough: .9, wear: 3, ...W }),
  hazard: pbr({ metal: .3, rough: .55, wear: 4, map: 'hazard', mapRep: 3, ...W }),
  ceramic: pbr({ color: 0x6b4f3a, metal: .1, rough: .3, wear: 0, ...W }),     // insulators
  plate: pbr({ color: 0x5c6159, metal: .5, rough: .5, wear: 4, ...W }),
  white: pbr({ color: 0xe8ebee, metal: .1, rough: .28, wear: 5, ...W }),
  blue: pbr({ color: 0x2f6fb0, metal: .3, rough: .3, wear: 0, ...W }),
  lens: pbr({ color: 0x0c1a24, metal: .7, rough: .05, wear: 0, ...W }),
  hole: new THREE.MeshBasicMaterial({ color: 0x060707 }),
};
export const L = {
  amber: lit(0xffa040, 1.3), red: lit(0xff3a2a, 1.6), blue: lit(0x7fd0ff, 1.5), green: lit(0x6dffa0, 1.4), orange: lit(0xff8a3a, 1.4),
};

// ------------------------------------------------------------------ shared parts

export const tag = (o, role, extra = {}) => { o.userData = { role, ...extra }; return o; };
/** A glowing bar (sensor eye) facing -z. */
export function eye(g, x, y, z, w, h, m) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = Math.PI; g.add(o); return o; }
/** A ducted rotor: a static duct ring plus a spinning blade hub (tagged 'rotor'). */
function rotor(g, x, y, z, r, duct = M.frame) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * .1, 8, 28), duct); ring.rotation.x = Math.PI / 2; ring.position.set(x, y, z); g.add(ring);
  const hub = tag(new THREE.Group(), 'rotor'); hub.position.set(x, y, z); g.add(hub);
  for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) { const b = rbox(hub, 0, 0, 0, r * .92, .01, r * .22, M.steel, .004); b.position.set(Math.cos(a) * r * .46, 0, Math.sin(a) * r * .46); b.rotation.y = -a; }
  post(hub, 0, 0, 0, r * .16, .05, M.joint, 10);
  return hub;
}
/** A stack of insulator discs (grid hardware) standing from (x, y, z). */
export function insulator(g, x, y, z, h = .3, r = .07) {
  post(g, x, y + h / 2, z, r * .45, h, M.ceramic, 10);
  for (let i = 0; i < 4; i++) post(g, x, y + .04 + i * (h - .06) / 3, z, r, .018, M.ceramic, 14);
}
/** A track unit from z0 to z1 (side profile), centred at x, with road wheels (tagged 'wheel'). */
function track(g, x, z0, z1, h, w, wheels) {
  side(g, rr(z0, 0, z1, h, h * .48), w, M.tread, { x, bevel: .03 });
  for (let i = 0; i < wheels; i++) {
    const z = z0 + h * .5 + i * (z1 - z0 - h) / Math.max(1, wheels - 1);
    const wh = tag(new THREE.Group(), 'wheel'); wh.position.set(x + Math.sign(x) * (w / 2 + .005), h * .5, z); g.add(wh);
    pin(wh, 0, 0, 0, h * .36, .04, M.steel, 14); for (const a of [0, Math.PI / 3, Math.PI * 2 / 3]) { const s = rbox(wh, Math.sign(x) * .022, 0, 0, .01, h * .62, .03, M.joint, .004); s.rotation.x = a; }
  }
}
/** Gun barrel along -z with a slotted brake. */
export function barrel(g, x, y, z0, z1, r, m = M.joint) {
  turn(g, [[0, z0], [r, z0], [r, z1 + r * 3], [r * 1.35, z1 + r * 3], [r * 1.35, z1], [0, z1]], m, { x, y, n: 14 });
  const bore = new THREE.Mesh(new THREE.CircleGeometry(r * .6, 12), M.hole); bore.position.set(x, y, z1 - .002); bore.rotation.y = Math.PI; g.add(bore);
}

// ------------------------------------------------------------------ the fleet

const MODELS = {
  sentry(g, body) {
    // body (hit sphere y 1.2 r .61): an armoured shell with a hazard band
    side(g, [[-.2, .92], [.25, .9], [.27, 1.0], [.27, 1.42], [.2, 1.5], [-.16, 1.5], [-.27, 1.36], [-.27, 1.02]], .74, body, { bevel: .05 });
    rbox(g, 0, 1.0, -.236, .64, .07, .04, M.hazard, .01);
    decal(g, 'LDS · S-07', -.372, 1.3, .02, .22, .05, { view: false, color: '#20262a' });
    // shoulder pods: sensor pack (left), gun (right)
    for (const s of [-1, 1]) {
      rbox(g, s * .52, 1.35, .02, .26, .28, .56, M.frame, .05);
      turn(g, [[0, .2], [.17, .2], [.19, .1], [.19, -.1], [.17, -.2], [0, -.2]], M.joint, { x: s * .55, y: 1.12, n: 16 });
      rbox(g, s * .52, 1.5, .02, .2, .02, .4, M.plate, .008);
    }
    barrel(g, .3, 1.2, -.15, -.7, .05);
    rbox(g, .3, 1.2, -.18, .14, .14, .14, M.frame, .02);
    eye(g, -.55, 1.12, -.201, .14, .05, L.amber);
    tube(g, [[.2, 1.45, .2], [.32, 1.55, .15], [.45, 1.48, .1]], .02, M.tread);
    tube(g, [[-.2, 1.45, .2], [-.32, 1.55, .15], [-.45, 1.48, .1]], .02, M.tread);
    // hover skirt and thruster ring
    turn(g, [[.2, .26], [.26, .24], [.26, -.24], [.2, -.26]], M.frame, { y: .86, n: 18 }).rotation.x = Math.PI / 2;
    turn(g, [[0, .02], [.27, .02], [.27, -.02], [0, -.02]], M.joint, { y: .74, n: 20 }).rotation.x = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .022, 8, 28), L.amber); ring.rotation.x = Math.PI / 2; ring.position.y = .71; g.add(ring);
    for (const a of [0, 2.1, 4.2]) { const f = rbox(g, Math.sin(a) * .25, .68, Math.cos(a) * .25, .02, .16, .14, M.frame, .006); f.rotation.y = a; }
    // head (hit sphere y 1.75 r .31): scans while patrolling
    const head = tag(new THREE.Group(), 'head'); head.position.y = 1.56; g.add(head);
    post(head, 0, .03, 0, .1, .08, M.joint, 12);
    side(head, [[-.2, .08], [.2, .08], [.22, .14], [.22, .3], [.15, .38], [-.14, .38], [-.22, .28], [-.22, .12]], .5, M.frame, { bevel: .03 });
    rbox(head, 0, .22, -.215, .4, .09, .03, M.lens, .012);
    eye(head, 0, .22, -.232, .32, .04, L.amber);
    insulator(head, .14, .38, .12, .14, .04);
    seg(head, [-.15, .38, .1], [-.18, .62, .16], .008, M.steel);
  },

  bulwark(g, body) {
    track(g, -.5, -.6, .8, .62, .36, 4); track(g, .5, -.6, .8, .62, .36, 4);
    // hull (hit sphere y 1.3 r .9)
    side(g, [[-.38, .62], [.62, .62], [.66, 1.0], [.6, 1.95], [-.2, 1.95], [-.4, 1.7]], 1.18, body, { bevel: .06 });
    for (const s of [-1, 1]) rbox(g, s * .6, 1.3, .2, .04, .7, .7, M.plate, .02);
    for (const s of [-1, 1]) { post(g, s * .35, 2.15, .52, .07, .4, M.joint, 12); const glow = new THREE.Mesh(new THREE.CircleGeometry(.05, 12), L.orange); glow.rotation.x = -Math.PI / 2; glow.position.set(s * .35, 2.351, .52); g.add(glow); }
    // front shield (frontal hits stop here)
    side(g, [[-.62, .4], [-.5, .4], [-.5, 2.1], [-.58, 2.14], [-.62, 2.1]], 1.7, M.plate, { bevel: .03 });
    rbox(g, 0, 1.96, -.63, 1.6, .1, .02, M.hazard, .006); rbox(g, 0, .55, -.63, 1.6, .1, .02, M.hazard, .006);
    for (const s of [-1, 1]) for (const y of [.75, 1.75]) pin(g, s * .72, y, -.63, .022, .02, M.steel).rotation.set(Math.PI / 2, 0, 0);
    rbox(g, 0, 1.55, -.635, .5, .05, .02, M.hole, .01);                                  // vision slit
    eye(g, 0, 1.55, -.646, .4, .025, L.amber);
    decal(g, 'LODESTAR', 0, 1.2, -.636, .5, .09, { rotY: Math.PI, view: false, color: '#262b2e', align: 'center' });
    // cannon through a port in the shield
    barrel(g, .75, 1.5, .1, -.82, .085);
    rbox(g, .75, 1.5, .05, .3, .3, .5, M.frame, .04);
    // sensor dome above the shield (hit sphere y 2.35 r .3)
    turn(g, [[0, .2], [.26, .2], [.28, .05], [.24, -.15], [.12, -.22], [0, -.22]], M.frame, { y: 2.3, n: 20 });
    rbox(g, 0, 2.38, -.205, .28, .07, .04, M.lens, .015);
    eye(g, 0, 2.38, -.227, .22, .03, L.amber);
    insulator(g, -.2, 2.45, .1, .18, .04);
  },

  spotter(g, body) {
    // saucer body (hit sphere y 5.2 r .62)
    turn(g, [[0, .17], [.3, .17], [.52, .1], [.56, 0], [.5, -.1], [.3, -.16], [0, -.16]], body, { y: 5.2, n: 28 }).rotation.x = Math.PI / 2;
    const band = new THREE.Mesh(new THREE.TorusGeometry(.555, .02, 8, 36), M.hazard); band.rotation.x = Math.PI / 2; band.position.y = 5.2; g.add(band);
    turn(g, [[0, .14], [.2, .14], [.26, .02], [.2, -.06], [0, -.06]], M.frame, { y: 5.42, n: 20 }).rotation.x = Math.PI / 2;
    const beacon = tag(new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff3a3a, emissive: 0xff2020, emissiveIntensity: .9 })), 'beacon', { unique: true });
    beacon.position.set(0, 5.58, .1); g.add(beacon);
    seg(g, [0, 5.45, .25], [0, 6.1, .45], .012, M.steel);
    // camera eye (hit sphere z -.5, y 5.05 r .25)
    turn(g, [[0, -.25], [.2, -.25], [.24, -.4], [.24, -.6], [.2, -.63], [0, -.63]], M.frame, { y: 5.05, n: 24 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.17, 24), M.lens); lens.position.set(0, 5.05, -.632); lens.rotation.y = Math.PI; g.add(lens);
    const iris = new THREE.Mesh(new THREE.RingGeometry(.05, .085, 24), L.blue); iris.position.set(0, 5.05, -.634); iris.rotation.y = Math.PI; g.add(iris);
    // side nacelles with ducted rotors
    for (const s of [-1, 1]) {
      seg(g, [s * .45, 5.22, 0], [s * .78, 5.3, 0], .045, M.frame);
      rotor(g, s * .85, 5.32, 0, .4);
      eye(g, s * .85, 5.32, -.42, .06, .03, L.red);
    }
    post(g, 0, 4.98, .15, .1, .1, M.joint, 12);                                                // underside sensor
    decal(g, 'LDS · SPOT', -.505, 5.22, .1, .3, .06, { view: false, color: '#1c2226' });
  },

  lineman(g, body) {
    // segmented crawler body (hit sphere y .55 r .62)
    side(g, [[-.5, .42], [.52, .42], [.56, .55], [.48, .72], [-.4, .74], [-.54, .6]], .62, body, { bevel: .06 });
    for (const z of [-.28, .05, .36]) side(g, [[z - .2, .7], [z + .14, .7], [z + .16, .78], [z - .16, .8]], .58, M.plate, { bevel: .02 });
    for (const s of [-1, 1]) tube(g, [[s * .2, .74, -.4], [s * .28, .8, 0], [s * .2, .76, .4]], .02, M.tread);
    // head (hit sphere z -.55 y .62 r .24): wedge with eyes and cutting mandibles
    side(g, [[-.78, .58], [-.7, .7], [-.48, .76], [-.44, .5], [-.62, .48]], .4, M.frame, { bevel: .03 });
    for (const s of [-1, 1]) { eye(g, s * .09, .66, -.755, .07, .03, L.red); seg(g, [s * .14, .52, -.7], [s * .06, .47, -.92], .016, M.steel); }
    // tail arcing over the back to a glowing cutter
    const tail = [[0, .68, .45], [0, .85, .65], [0, 1.02, .8], [0, 1.1, .93]];
    for (let i = 0; i < 3; i++) seg(g, tail[i], tail[i + 1], .05 - i * .008, i % 2 ? M.joint : M.frame);
    rbox(g, 0, 1.1, 1.0, .05, .2, .12, M.hazard, .01);
    const tip = side(g, [[.95, 1.0], [1.12, 1.08], [.95, 1.2]], .02, L.amber, { bevel: .004 }); tip.position.y = -.01;
    // six legs that walk (pivots at the hips)
    let k = 0;
    for (const z of [-.35, 0, .35]) for (const s of [-1, 1]) {
      const leg = tag(new THREE.Group(), 'leg', { side: s, phase: (k++ % 2) * Math.PI + (z > 0 ? 0 : z < 0 ? Math.PI : 0) });
      leg.position.set(s * .3, .55, z); g.add(leg);
      seg(leg, [0, 0, 0], [s * .45, .25, -.1], .045, M.frame);
      seg(leg, [s * .45, .25, -.1], [s * .65, -.53, -.2], .033, M.joint);
      seg(leg, [s * .65, -.53, -.2], [s * .67, -.56, -.24], .02, M.steel);
      post(leg, s * .45, .25, -.1, .055, .07, M.joint, 10).rotation.z = Math.PI / 2;
    }
  },

  tallyman(g, body) {
    // egg-shaped shell (hit sphere y 1.9 r .62), Halvard white with a blue band
    turn(g, [[0, .5], [.2, .48], [.36, .36], [.42, .12], [.4, -.15], [.3, -.38], [.14, -.5], [0, -.52]], body, { y: 1.9, n: 28 }).rotation.x = -Math.PI / 2;
    const band = new THREE.Mesh(new THREE.TorusGeometry(.42, .03, 10, 36), M.blue); band.rotation.x = Math.PI / 2; band.position.y = 1.92; g.add(band);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(.425, .008, 6, 36), L.blue); glow.rotation.x = Math.PI / 2; glow.position.y = 1.95; g.add(glow);
    decal(g, 'HALVARD', 0, 1.72, -.405, .32, .07, { rotY: Math.PI, view: false, color: '#2f6fb0', align: 'center' });
    // head (hit sphere y 2.45 z -.15 r .26)
    turn(g, [[0, .2], [.16, .19], [.22, .08], [.22, -.06], [.16, -.18], [0, -.2]], body, { y: 2.45, n: 24 }).position.z = -.12;
    side(g, [[-.34, 2.4], [-.3, 2.52], [-.18, 2.54], [-.18, 2.38]], .3, M.lens, { bevel: .02 });
    eye(g, 0, 2.47, -.345, .22, .025, L.blue);
    // gun arms
    for (const s of [-1, 1]) {
      seg(g, [s * .32, 1.98, 0], [s * .48, 1.96, -.1], .05, M.joint);
      turn(g, [[0, .1], [.08, .08], [.09, -.1], [.07, -.38], [0, -.4]], M.white, { x: s * .5, y: 1.95, n: 16 });
      barrel(g, s * .5, 1.95, -.38, -.82, .025, M.steel);
      eye(g, s * .5, 1.95, -.405, .05, .012, L.blue);
    }
    // thruster
    turn(g, [[0, .05], [.16, .05], [.2, -.06], [.12, -.12], [0, -.12]], M.joint, { y: 1.33, n: 20 }).rotation.x = -Math.PI / 2;
    const jet = new THREE.Mesh(new THREE.CircleGeometry(.11, 20), L.blue); jet.rotation.x = Math.PI / 2; jet.position.y = 1.205; g.add(jet);
  },

  lobber(g, body) {
    track(g, -.55, -.7, .7, .55, .3, 3); track(g, .55, -.7, .7, .55, .3, 3);
    // hull (hit sphere y 1.3 r .8) with insulator stacks on the shoulders
    side(g, [[-.62, .5], [.62, .5], [.66, .8], [.6, 1.45], [-.5, 1.45], [-.66, 1.1]], 1.1, body, { bevel: .06 });
    rbox(g, 0, .62, -.6, 1.0, .1, .04, M.hazard, .01);
    for (const s of [-1, 1]) for (const z of [-.25, .25]) insulator(g, s * .45, 1.45, z, .32, .07);
    rbox(g, 0, 1.3, -.665, .44, .16, .03, M.lens, .02);
    eye(g, 0, 1.3, -.682, .36, .05, L.blue);
    decal(g, 'LDS · ARC', -.552, 1.0, .1, .3, .07, { view: false, color: '#1f2528' });
    // coil tower (hit sphere y 2.5 r .35): base, glowing coil rings and the terminal
    turn(g, [[0, .36], [.36, .36], [.4, .2], [.36, -.34], [0, -.34]], M.frame, { y: 1.78, n: 20 }).rotation.x = -Math.PI / 2;
    const coil = tag(new THREE.Group(), 'coil'); g.add(coil);
    const cm = new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x3fa8ff, emissiveIntensity: 1.6 });
    post(g, 0, 2.4, 0, .1, .6, M.ceramic, 14);
    for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.26 - k * .035, .025, 8, 28), cm); t.rotation.x = Math.PI / 2; t.position.y = 2.16 + k * .14; g.add(t); }
    const top = new THREE.Mesh(new THREE.TorusGeometry(.22, .08, 12, 28), M.steel); top.rotation.x = Math.PI / 2; top.position.y = 2.75; g.add(top);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), cm); orb.position.y = 2.78; g.add(orb);
  },

  hauler(g, body) {
    track(g, -1.45, -2.45, 2.45, 1.1, .55, 5); track(g, 1.45, -2.45, 2.45, 1.1, .55, 5);
    // hull (hit spheres y 1.3-1.4, r 1.2-1.5 along z)
    side(g, [[-2.4, .55], [2.35, .55], [2.4, 1.75], [-1.5, 1.8], [-2.4, 1.2]], 2.6, body, { bevel: .08 });
    for (const s of [-1, 1]) { rbox(g, s * 1.75, 1.25, 0, .08, .55, 4.6, M.plate, .03); rbox(g, s * 1.79, .99, 0, .02, .07, 4.4, M.hazard, .005); }
    rbox(g, 0, 1.0, -2.16, 2.3, .12, .3, M.hazard, .02);
    decal(g, 'LODESTAR  HL-2', -1.315, 1.63, -.4, 1.4, .18, { view: false, color: '#23282b' });
    // deck: cable drum (grid maintenance) and exhausts
    post(g, 0, 2.2, 1.5, .42, 1.0, M.tread, 20).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) post(g, s * .45, 2.2, 1.5, .52, .06, M.frame, 24).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) post(g, s * 1.0, 2.1, 1.9, .1, .7, M.joint, 12);
    // turret with cannon
    side(g, [[-1.2, 1.8], [.6, 1.8], [.6, 2.6], [-.9, 2.65], [-1.25, 2.3]], 1.6, M.plate, { bevel: .05 });
    barrel(g, 0, 2.35, -1.1, -3.15, .14);
    rbox(g, 0, 2.35, -1.2, .55, .5, .3, M.frame, .05);
    // sensor cupola (hit sphere y 2.55 z -.3 r .42)
    side(g, [[-.7, 2.6], [.1, 2.6], [.1, 2.95], [-.55, 2.95], [-.72, 2.8]], .7, M.frame, { bevel: .04 });
    eye(g, 0, 2.78, -.726, .5, .06, L.amber);
    insulator(g, .25, 2.95, -.2, .22, .05);
    seg(g, [-.25, 2.95, 0], [-.3, 3.6, .1], .015, M.steel);
    // rear radiator: the glowing weak spot
    const rad = new THREE.MeshStandardMaterial({ color: 0xff9a4a, emissive: 0xff6a1a, emissiveIntensity: 1.8 });
    rbox(g, 0, 1.3, 2.38, 1.8, .8, .06, rad, .02);
    for (let x = -.75; x <= .75; x += .25) rbox(g, x, 1.3, 2.43, .05, .84, .05, M.joint, .01);
  },

  mender(g, body) {
    // body (hit sphere y 2.7 r .52)
    turn(g, [[0, .16], [.25, .16], [.42, .06], [.42, -.05], [.3, -.15], [0, -.15]], body, { y: 2.7, n: 28 }).rotation.x = -Math.PI / 2;
    const cross = new THREE.Group(); cross.position.y = 2.87; g.add(cross);
    rbox(cross, 0, 0, 0, .3, .02, .08, L.green, .006); rbox(cross, 0, 0, 0, .08, .02, .3, L.green, .006);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.42, .015, 6, 32), L.green); band.rotation.x = Math.PI / 2; band.position.y = 2.7; g.add(band);
    // emitter below (the heal beam starts at y 2.48)
    turn(g, [[0, .08], [.12, .08], [.16, 0], [.08, -.12], [0, -.14]], M.frame, { y: 2.5, n: 18 }).rotation.x = -Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 8), L.green); tip.position.y = 2.36; g.add(tip);
    for (const s of [-1, 1]) {                                                               // folded manipulator arms
      seg(g, [s * .2, 2.58, -.1], [s * .28, 2.38, -.22], .022, M.joint);
      seg(g, [s * .28, 2.38, -.22], [s * .16, 2.3, -.32], .016, M.steel);
    }
    for (const [x, z] of [[-.58, 0], [.58, 0], [0, -.58], [0, .58]]) { seg(g, [x * .6, 2.72, z * .6], [x * .88, 2.76, z * .88], .03, M.frame); rotor(g, x, 2.8, z, .24); }
    const beam = tag(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffa8, transparent: true, opacity: .55, depthWrite: false })), 'beam', { unique: true });
    beam.visible = false; g.add(beam);
  },

  skimmer(g, body) {
    // body (hit sphere y 2.1 r .58): a low teardrop
    side(g, [[-.48, 2.08], [-.3, 2.2], [.3, 2.24], [.48, 2.14], [.42, 2.0], [-.36, 1.98]], .5, body, { bevel: .08 });
    rbox(g, 0, 2.27, .18, .1, .12, .25, M.hazard, .03);                                     // tail fin
    side(g, [[-.5, 2.06], [-.4, 2.18], [-.32, 2.04]], .2, M.lens, { bevel: .02 });
    eye(g, 0, 2.11, -.493, .14, .035, L.red);
    barrel(g, 0, 1.96, -.2, -.56, .028);
    for (const [x, z] of [[-.62, -.55], [.62, -.55], [-.62, .55], [.62, .55]]) {
      seg(g, [x * .3, 2.1, z * .3], [x * .8, 2.15, z * .8], .03, M.frame);
      rotor(g, x, 2.18, z, .28);
    }
  },
};

// ------------------------------------------------------------------ templates and instances

const templates = new Map();
const TEMPLATE_BODY = new THREE.MeshStandardMaterial();
/** True when this enemy type has a model here. */
export const hasModel = type => !!MODELS[type];
/** A fresh model for one machine: { g, rotors }. body: its own body material (flash, stun). */
export function machineModel(type, body) {
  let tpl = templates.get(type);
  if (!tpl) {
    tpl = new THREE.Group(); MODELS[type](tpl, TEMPLATE_BODY); merge(tpl);
    tpl.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    templates.set(type, tpl);
  }
  const g = tpl.clone(true), eyes = [], LIGHTS = Object.values(L);
  g.traverse(o => {
    if (o.material === TEMPLATE_BODY) o.material = body;
    if (o.userData.unique) o.material = o.material.clone();
    // Sensor lights get their own material per machine, so each can show its alert state.
    else if (LIGHTS.includes(o.material)) { o.material = o.material.clone(); o.userData.base = o.material.color.clone(); eyes.push(o); }
  });
  g.userData.eyes = eyes;
  return collectParts(g);
}
/** Finds a model's tagged parts and stores them in g.userData.parts (and .beacon, .beam). */
export function collectParts(g) {
  const parts = { rotors: [], legs: [], wheels: [], strides: [], feet: [], head: null };
  g.traverse(o => {
    const r = o.userData.role;
    if (r === 'rotor') parts.rotors.push(o); else if (r === 'leg') parts.legs.push(o); else if (r === 'wheel') parts.wheels.push(o);
    else if (r === 'stride') parts.strides.push(o); else if (r === 'foot') parts.feet.push(o);
    else if (r === 'head') parts.head = o; else if (r === 'beacon') g.userData.beacon = o.material; else if (r === 'beam') g.userData.beam = o;
  });
  g.userData.parts = parts;
  return g;
}
/** A machine body material with surface wear (each machine has its own, for the hit flash). */
export function bodyMaterial(color, wear) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: .55, roughness: .48 });
  m.roughnessMap = wear; return m;
}

const tmp = new THREE.Vector3();
/** Per-frame motion for the modelled parts: walking legs, rolling wheels, a scanning head, and
 *  smoke and sparks once a machine is badly damaged. */
// Sensor lights show what a machine knows, on every difficulty: their own colour while patrolling,
// yellow while suspicious or searching, red once it has a target. (Sensor cones, which also show
// where it's looking, are a Recruit-only aid; see bots.js.)
const ALERT = { investigate: 0xffd23a, search: 0xffd23a, engage: 0xff2a1a };
function updateEyes(e) {
  const eyes = e.g.userData.eyes; if (!eyes?.length) return;
  const want = e.dead ? null : ALERT[e.state] ?? null;
  if (e.eyeState === want) return;
  e.eyeState = want;
  for (const o of eyes) { if (want === null) o.material.color.copy(o.userData.base); else o.material.color.setHex(want).multiplyScalar(1.7); }
}

export function animateMachine(e, dt) {
  updateEyes(e);
  const parts = e.g.userData.parts; if (!parts) return;
  const last = e.lastPose ??= e.pos.clone(), speed = dt > 0 ? Math.min(8, tmp.copy(e.pos).sub(last).setY(0).length() / dt) : 0; last.copy(e.pos);
  e.gait = (e.gait ?? 0) + speed * dt * (e.type.gait ?? 4.5);
  for (const leg of parts.legs) {
    const k = Math.min(1, speed / 2), a = e.gait + leg.userData.phase;
    leg.rotation.y = Math.sin(a) * .35 * k * leg.userData.side; leg.rotation.z = Math.max(0, Math.cos(a)) * .25 * k * leg.userData.side;
  }
  // Big walkers: legs swing fore and aft about the hip (or knee) around a base angle set by the
  // type's pose(), with the feet kept level.
  for (const s of parts.strides) s.rotation.x = (s.userData.base ?? 0) + Math.sin(e.gait + s.userData.phase) * (s.userData.amp ?? .2) * Math.min(1, speed / .6);
  for (const f of parts.feet) f.rotation.x = -f.parent.rotation.x;
  for (const w of parts.wheels) w.rotation.x -= speed * dt / .3;
  if (parts.head) parts.head.rotation.y = e.state === 'patrol' ? Math.sin(G.elapsed * .9 + e.id) * .6 : THREE.MathUtils.damp(parts.head.rotation.y, 0, 8, dt);
  // Badly damaged: trailing smoke and the odd spark.
  if (!e.dead && e.hp < e.maxHp * .35) {
    e.smokeIn = (e.smokeIn ?? 0) - dt;
    if (e.smokeIn <= 0) {
      e.smokeIn = .35 + Math.random() * .3;
      const y = ((e.elev ?? 0) > 1 ? e.elev : e.type.centerY) + .25;
      smoke(e.g.position.clone().setY(y), 1, .4);
      if (Math.random() < .35) sparks(e.g.position.clone().setY(y), 4, 0xffc070, 3);
    }
  }
}
