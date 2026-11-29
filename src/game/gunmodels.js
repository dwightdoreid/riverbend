// First-person weapon models and the gloved hands that hold them.
// Model space: -z is forward (muzzle), +y up, +x right; the origin sits at the top of the grip.
// Each model's userData tells the viewmodel how to use it:
//   sightY   height of the sight line (aiming lines the camera up with it)
//   muzzle   [y, z] of the muzzle (flash position)
//   counter  optional ammo readout (mesh.userData.set(n))
//   left     the support arm group (moved by the reload animation)
//   glow     materials that pulse when the weapon fires (arc coils)
import { THREE } from '../engine/three.js';
import { pbr, lit, side, rbox, obox, turn, pin, post, seg, tube, decal, counter } from '../engine/forge.js';

// ------------------------------------------------------------------ materials

const M = {
  metal: pbr({ color: 0x4a5258, metal: .85, rough: .36, wear: 7 }),          // machined receiver parts
  black: pbr({ color: 0x26292d, metal: .7, rough: .4, wear: 8 }),          // dark anodised
  steel: pbr({ color: 0x8d969c, metal: 1, rough: .28, wear: 12 }),          // barrels, bolts, pins
  poly: pbr({ color: 0x31373b, metal: 0, rough: .58, wear: 5 }),            // polymer furniture
  paint: pbr({ color: 0x3b5953, metal: .3, rough: .5, wear: 5 }),           // Kestrel teal-grey cerakote
  sand: pbr({ color: 0x7d7461, metal: .25, rough: .55, wear: 5 }),          // launcher furniture
  orange: pbr({ color: 0xc06a32, metal: .2, rough: .5, wear: 6 }),
  grip: pbr({ color: 0x282d31, metal: 0, rough: .85, wear: 0, normal: 'stipple', normalRep: 28, normalScale: .9 }),
  rubber: pbr({ color: 0x131517, rough: .95, wear: 0 }),
  hole: new THREE.MeshBasicMaterial({ color: 0x050607 }),
  brass: pbr({ color: 0xb8913f, metal: 1, rough: .3, wear: 10 }),
  shell: pbr({ color: 0x8e2d22, metal: .1, rough: .45, wear: 0 }),
  glass: pbr({ color: 0x0f2a33, metal: .2, rough: .03, wear: 0, transparent: true, opacity: .32, env: 2.2 }),
  lens: pbr({ color: 0x0b1b26, metal: .7, rough: .05, wear: 0, emissive: 0x18506e, glow: .7, env: 2 }),
  glove: pbr({ color: 0x3b3833, metal: 0, rough: .88, wear: 0, normal: 'fabric', normalRep: 55, normalScale: .7 }),
  palm: pbr({ color: 0x4a443c, metal: 0, rough: .8, wear: 0, normal: 'stipple', normalRep: 40, normalScale: .5 }),
  sleeve: pbr({ color: 0x4a5a52, metal: 0, rough: .92, wear: 0, normal: 'fabric', normalRep: 18, normalScale: .8 }),
  plate: pbr({ color: 0x3d4f4b, metal: .4, rough: .42, wear: 6 }),
};
const GLOW = { teal: lit(0x5fffe0, 1.4), amber: lit(0xffb347, 1.4), red: lit(0xff4a3a, 2), blue: lit(0x8fd8ff, 1.6) };

// ------------------------------------------------------------------ shared parts

/** Picatinny-style rail with teeth, from z0 to z1 on top of y. */
function rail(g, z0, z1, y, w = .046) {
  const pts = [[z1, y]];
  for (let z = z1; z > z0 + .012; z -= .02) pts.push([z, y + .016], [z - .01, y + .016], [z - .01, y + .009], [z - .02, y + .009]);
  pts.push([z0, y + .009], [z0, y]);
  side(g, pts, w, M.black, { bevel: .002 });
}
/** Holographic sight centred at z with its reticle at height sy. */
function holo(g, z, sy, base) {
  rbox(g, 0, base + .01, z, .046, .02, .09, M.black, .004);
  const top = sy + .024, bot = base + .02, h = top - bot;
  for (const s of [-1, 1]) side(g, [[z - .045, bot], [z + .025, bot], [z + .025, bot + h * .45], [z - .02, top], [z - .045, top]], .005, M.metal,
    { x: s * .0225, bevel: .0018, holes: [[[z - .036, bot + .008], [z + .014, bot + .008], [z + .014, bot + h * .38], [z - .036, top - .012]]] });
  rbox(g, 0, top + .002, z - .03, .05, .006, .034, M.metal, .0025);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(.04, h - .004), M.glass); glass.position.set(0, (top + bot) / 2, z - .03); g.add(glass);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(.0018, 12), GLOW.red); dot.position.set(0, sy, z - .029); g.add(dot);
  pin(g, .027, base + .012, z + .02, .007, .008, M.steel);     // brightness knob
  rbox(g, -.0235, base + .012, z + .02, .003, .008, .02, GLOW.teal, .001);
}
/** Pistol grip: top front at (y0, z0), raked back by `rake` over height h. */
function pistolGrip(g, y0, z0, h = .2, rake = .04, w = .074) {
  const b = y0 - h;
  side(g, [[z0 - .006, y0], [z0 + .062, y0], [z0 + .07, y0 - .02], [z0 + .07 + rake, b + .015], [z0 + .06 + rake, b], [z0 + rake + .002, b], [z0 + rake - .006, b + .015],
    [z0 + rake * .6 - .004, y0 - h * .4], [z0 + rake * .35, y0 - h * .3], [z0 + rake * .2 - .006, y0 - h * .18], [z0, y0 - .03]], w, M.grip, { bevel: .009 });
  rbox(g, 0, b + .004, z0 + .033 + rake, w + .004, .012, .072, M.black, .004);      // base cap
}
function triggerGroup(g, y, z, wide = .012) {
  side(g, [[z - .055, y], [z + .03, y], [z + .03, y - .05], [z - .03, y - .05], [z - .055, y - .03]], wide, M.black,
    { bevel: .003, holes: [[[z - .045, y - .008], [z + .02, y - .008], [z + .02, y - .041], [z - .026, y - .041], [z - .045, y - .026]]] });
  side(g, [[z - .004, y], [z + .006, y], [z + .003, y - .025], [z - .012, y - .036], [z - .016, y - .032], [z - .006, y - .02]], .007, M.steel, { bevel: .002 });
}

// ------------------------------------------------------------------ hands

const v3 = a => new THREE.Vector3(...a);
/** A gloved hand closed around a part, and the forearm back to an elbow off screen.
 *  at: centre of the grip in the hand;  axis: the gripped part's long axis (the fingers stack along it,
 *  index finger at the +axis end);  palm: direction from the axis to the palm;  R: the part's radius;
 *  left: a left hand (fingers curl the other way);  trigger: [x,y,z] the index finger reaches for. */
function hand(g, { at, axis, palm, R = .04, left = false, trigger = null, elbow, spread = .021, thumb = 1 }) {
  const O = v3(at), A = v3(axis).normalize(), D = v3(palm); D.addScaledVector(A, -D.dot(A)).normalize();
  const C = new THREE.Vector3().crossVectors(D, A), K = C.clone().multiplyScalar(left ? 1 : -1);   // K: way the fingers curl
  const P = (deg, h, r = R + .011) => { const a = deg * Math.PI / 180; return O.clone().addScaledVector(A, h).addScaledVector(D, Math.cos(a) * r).addScaledVector(K, Math.sin(a) * r); };
  // palm and back of the hand
  obox(g, O.clone().addScaledVector(D, R + .014).addScaledVector(A, -.012), D, A, C, .024, .088, .078, M.glove, .01);
  const back = O.clone().addScaledVector(D, R + .029).addScaledVector(A, -.008);
  obox(g, back, D, A, C, .01, .064, .06, M.plate, .004);
  const led = new THREE.Mesh(new THREE.CircleGeometry(.0035, 10), GLOW.teal);
  led.position.copy(back).addScaledVector(D, .0055).addScaledVector(A, -.018); led.lookAt(led.position.clone().add(D)); g.add(led);
  // fingers: three segments curling round the part, index at the top
  for (let i = 0; i < 4; i++) {
    const h = spread * 1.5 - i * spread, r = .0098 - i * .0006;
    if (i === 0 && trigger) {
      const t = v3(trigger), a = P(40, h);
      seg(g, a, a.clone().lerp(t, .55).addScaledVector(D, -.004), r, M.glove); seg(g, a.clone().lerp(t, .55).addScaledVector(D, -.004), t, r * .95, M.glove);
      continue;
    }
    const pts = [P(38, h), P(100, h), P(160, h), P(205, h, R + .009)];
    for (let k = 0; k < 3; k++) seg(g, pts[k], pts[k + 1], r - k * .0006, M.glove);
    obox(g, P(70, h, R + .021), C.clone().multiplyScalar(-1), A, D, .004, .016, .014, M.plate, .002);   // knuckle guard
  }
  // thumb wraps the other way, a little above the index finger
  const th = spread * 1.5 + .012 * thumb;
  const t0 = P(-30, th - .02, R + .016), t1 = P(-85, th, R + .012), t2 = P(-135, th + .004, R + .01);
  seg(g, t0, t1, .0115, M.glove); seg(g, t1, t2, .0105, M.glove);
  // forearm: glove cuff, sleeve and an armour plate with a status strip
  const W = O.clone().addScaledVector(D, R + .012).addScaledVector(A, -.06), E = v3(elbow), F = E.clone().sub(W).normalize();
  seg(g, W, W.clone().addScaledVector(F, .05), .036, M.glove);
  seg(g, W.clone().addScaledVector(F, .045), E, .043, M.sleeve);
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(F, -F.y).normalize(), Z = new THREE.Vector3().crossVectors(up, F);
  const len = Math.min(.22, E.distanceTo(W) * .6), mid = W.clone().addScaledVector(F, .08 + len / 2).addScaledVector(up, .038);
  obox(g, mid, up, F, Z, .012, len, .07, M.plate, .005);
  obox(g, mid.clone().addScaledVector(up, .0065).addScaledVector(Z, left ? .022 : -.022), up, F, Z, .002, len * .7, .006, GLOW.teal, .001);
}
/** Builds a hand into its own group (so the reload animation can move the support arm). */
function arm(g, opts) { const a = new THREE.Group(); g.add(a); hand(a, opts); return a; }

const RIGHT_ELBOW = [.13, -.36, .46], LEFT_ELBOW = [-.34, -.42, .02];

// ------------------------------------------------------------------ weapons

function rifle(g) {
  side(g, [[-.2, .075], [.13, .075], [.17, .06], [.19, .03], [.19, -.02], [-.2, -.02]], .1, M.metal, { bevel: .006 });               // upper receiver
  side(g, [[-.17, -.02], [.14, -.02], [.14, -.06], [.03, -.078], [-.035, -.078], [-.055, -.108], [-.14, -.108], [-.17, -.07]], .09, M.poly, { bevel: .007 });   // lower + magwell
  side(g, [[-.63, .058], [-.6, .074], [-.21, .074], [-.21, -.05], [-.585, -.05], [-.63, -.02]], .104, M.paint, { bevel: .009 });   // handguard
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) rbox(g, s * .051, .012, -.29 - i * .06, .006, .026, .04, M.hole, .004);
  rbox(g, -.0525, -.032, -.42, .003, .005, .3, GLOW.teal, .001);                       // light strip
  rail(g, -.6, .16, .074);
  turn(g, [[0, -.6], [.016, -.6], [.016, -.785], [0, -.785]], M.steel, { y: .035 });
  turn(g, [[0, -.775], [.021, -.775], [.024, -.79], [.024, -.86], [.019, -.885], [.01, -.888], [0, -.888]], M.black, { y: .035 });   // muzzle brake
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) rbox(g, s * .021, .035, -.805 - k * .022, .008, .014, .011, M.hole, .002);
  rbox(g, 0, .035, -.625, .05, .05, .03, M.black, .006);                                // gas block
  holo(g, -.03, .135, .09);
  side(g, [[.19, .055], [.40, .045], [.44, .04], [.455, .02], [.455, -.12], [.43, -.135], [.36, -.1], [.26, -.04], [.19, -.035]], .068, M.poly,
    { bevel: .008, holes: [[[.27, .015], [.38, .01], [.40, -.02], [.40, -.075], [.33, -.042], [.28, -.012]]] });   // skeleton stock
  rbox(g, 0, -.045, .462, .072, .18, .02, M.rubber, .007);
  pistolGrip(g, -.055, .04);
  triggerGroup(g, -.06, -.005);
  side(g, [[-.14, -.105], [-.06, -.105], [-.072, -.29], [-.155, -.282]], .066, M.poly, { bevel: .006 });       // magazine (curved forward)
  rbox(g, 0, -.29, -.113, .074, .016, .092, M.black, .004);
  rbox(g, -.0335, -.18, -.1, .002, .1, .012, GLOW.teal, .001);                          // round-count window
  for (const [y, z] of [[-.04, .08], [-.04, -.1], [.03, .12]]) pin(g, 0, y, z, .006, .094, M.steel);
  rbox(g, .03, .085, .14, .03, .012, .035, M.black, .004);                              // charging handle
  g.userData.counter = counter(g, -.0512, .03, .075, .07, .03);
  decal(g, 'AR-30  ·  KESTREL', -.0535, -.02, -.36, .2, .022);
  hand(g, { at: [0, -.12, .085], axis: [0, .98, -.2], palm: [.55, 0, .85], R: .038, trigger: [0, -.085, .002], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [0, .01, -.36], axis: [0, 0, -1], palm: [-1, -.25, 0], R: .057, left: true, elbow: LEFT_ELBOW });
  Object.assign(g.userData, { sightY: .135, muzzle: [.035, -.9] });
}

function pistol(g, suppressed) {
  side(g, [[-.215, .074], [.08, .074], [.095, .06], [.095, -.004], [-.205, -.004], [-.215, .012]], .084, M.metal, { bevel: .005 });   // slide
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) rbox(g, s * .0415, .035, .04 + i * .0075, .003, .05, .003, M.black, .001);   // serrations
  rbox(g, 0, .0745, -.11, .03, .002, .1, M.black, .001);                                // top flat
  side(g, [[-.2, -.004], [.07, -.004], [.07, -.03], [-.19, -.03], [-.2, -.02]], .078, M.poly, { bevel: .006 });   // frame
  rail(g, -.19, -.1, -.03 - .016, .03);
  turn(g, [[0, -.205], [.012, -.205], [.012, -.225], [0, -.225]], M.steel, { y: .035 });
  if (suppressed) {
    turn(g, [[0, -.22], [.026, -.22], [.03, -.235], [.03, -.42], [.025, -.43], [.006, -.432], [0, -.432]], M.black, { y: .035, n: 24 });
    for (let k = 0; k < 4; k++) turn(g, [[.0305, -.26 - k * .045], [.0315, -.262 - k * .045], [.0315, -.27 - k * .045], [.0305, -.272 - k * .045]], M.metal, { y: .035, n: 24 });
  }
  triggerGroup(g, -.03, -.05, .03);
  pistolGrip(g, -.03, .02, .2, .045, .076);
  side(g, [[.07, -.004], [.1, -.004], [.1, -.03], [.07, -.03]], .07, M.black, { bevel: .004 });      // beavertail
  rbox(g, 0, .084, .075, .036, .02, .016, M.black, .003); rbox(g, 0, .082, -.195, .007, .016, .012, M.black, .002);   // sights
  for (const x of [-.009, .009]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.0022, 10), GLOW.teal); d.position.set(x, .088, .0835); g.add(d); }
  { const d = new THREE.Mesh(new THREE.CircleGeometry(.0024, 10), GLOW.amber); d.position.set(0, .088, -.1885); g.add(d); }
  rbox(g, -.0395, -.017, -.07, .002, .004, .2, GLOW.teal, .001);
  decal(g, suppressed ? 'P12-S' : 'P12', -.0425, .045, -.1, .08, .016);
  hand(g, { at: [0, -.08, .065], axis: [0, .97, -.22], palm: [.55, 0, .85], R: .036, trigger: [0, -.055, -.048], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [-.004, -.13, .06], axis: [0, .97, -.22], palm: [-.85, -.1, -.1], R: .05, left: true, elbow: LEFT_ELBOW, spread: .018, thumb: -1 });
  Object.assign(g.userData, { sightY: .09, muzzle: [.035, suppressed ? -.44 : -.23], hip: [.2, -.17] });
}

function shotgun(g) {
  side(g, [[-.17, .07], [.15, .07], [.17, .05], [.17, -.05], [-.17, -.05]], .098, M.metal, { bevel: .007 });   // receiver
  rail(g, -.15, .12, .07, .04);
  turn(g, [[0, -.17], [.02, -.17], [.02, -.73], [.023, -.735], [.023, -.75], [0, -.75]], M.steel, { y: .035 });
  rbox(g, 0, .062, -.45, .012, .008, .52, M.black, .002);                               // vent rib
  turn(g, [[0, -.17], [.019, -.17], [.019, -.63], [.016, -.645], [0, -.645]], M.black, { y: -.03 });   // magazine tube
  rbox(g, 0, -.03, -.37, .072, .066, .2, M.poly, .02);                                  // pump
  for (let k = 0; k < 7; k++) rbox(g, 0, -.03, -.29 - k * .026, .078, .072, .009, M.poly, .004);
  for (const s of [-1, 1]) rbox(g, s * .037, -.03, -.37, .004, .01, .17, M.orange, .002);
  side(g, [[.17, .05], [.38, .03], [.42, .025], [.43, 0], [.43, -.12], [.4, -.13], [.25, -.07], [.17, -.05]], .066, M.poly, { bevel: .008 });   // stock
  rbox(g, 0, -.05, .44, .07, .16, .022, M.rubber, .007);
  pistolGrip(g, -.05, .03);
  triggerGroup(g, -.05, -.02);
  for (let k = 0; k < 4; k++) {                                                         // side saddle shells
    const z = -.05 + k * .03;
    post(g, -.062, .005, z, .0098, .055, M.shell, 14); post(g, -.062, -.03, z, .0102, .016, M.brass, 14);
  }
  rbox(g, -.053, -.005, -.005, .006, .07, .13, M.black, .004);
  // compact reflex sight
  rbox(g, 0, .094, -.02, .04, .02, .06, M.black, .004);
  side(g, [[-.04, .104], [.0, .104], [.0, .118], [-.035, .172], [-.04, .172]], .046, M.metal, { bevel: .003, holes: [[[-.034, .118], [-.008, .118], [-.03, .16], [-.034, .16]]] });
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(.03, .045), M.glass); gl.position.set(0, .14, -.03); g.add(gl);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(.002, 12), GLOW.red); dot.position.set(0, .15, -.029); g.add(dot);
  decal(g, 'SG-8', -.0505, .01, -.1, .08, .02);
  hand(g, { at: [0, -.115, .075], axis: [0, .98, -.2], palm: [.55, 0, .85], R: .038, trigger: [0, -.075, -.022], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [0, -.03, -.37], axis: [0, 0, -1], palm: [-.8, -.6, 0], R: .046, left: true, elbow: LEFT_ELBOW });
  Object.assign(g.userData, { sightY: .15, muzzle: [.035, -.76] });
}

function dmr(g) {
  side(g, [[-.22, .07], [.18, .07], [.2, .05], [.2, -.03], [-.22, -.03]], .098, M.black, { bevel: .006 });   // receiver
  side(g, [[-.6, .055], [-.57, .07], [-.22, .07], [-.22, -.048], [-.56, -.048], [-.6, -.02]], .096, M.metal, { bevel: .008 });   // handguard
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) rbox(g, s * .047, .01, -.27 - i * .05, .006, .05, .016, M.hole, .006);
  turn(g, [[0, -.6], [.018, -.6], [.018, -.86], [0, -.86]], M.steel, { y: .03 });
  for (let k = 0; k < 6; k++) rbox(g, 0, .03, -.64 - k * .035, .039, .039, .018, M.steel, .004);   // fluting collars
  turn(g, [[0, -.85], [.022, -.85], [.025, -.87], [.025, -.93], [.016, -.94], [0, -.94]], M.black, { y: .03 });
  for (let k = 0; k < 2; k++) for (const s of [-1, 1]) rbox(g, s * .022, .03, -.885 - k * .025, .008, .014, .012, M.hole, .002);
  rail(g, -.4, .17, .07, .046);
  // scope
  turn(g, [[0, .13], [.036, .13], [.038, .1], [.024, .07], [.023, -.13], [.03, -.17], [.042, -.21], [.042, -.26], [0, -.26]], M.black, { y: .14, n: 28 });
  const eye = new THREE.Mesh(new THREE.CircleGeometry(.032, 24), M.lens); eye.position.set(0, .14, .131); g.add(eye);
  const obj = new THREE.Mesh(new THREE.CircleGeometry(.038, 24), M.lens); obj.position.set(0, .14, -.261); obj.rotation.y = Math.PI; g.add(obj);
  post(g, 0, .175, -.03, .014, .028, M.metal, 16); post(g, .036, .14, -.03, .014, .028, M.metal, 16).rotation.z = Math.PI / 2;
  for (const z of [-.1, .05]) rbox(g, 0, .105, z, .05, .05, .022, M.metal, .006);
  side(g, [[.2, .055], [.42, .05], [.45, .035], [.45, -.12], [.42, -.135], [.3, -.07], [.2, -.03]], .07, M.poly, { bevel: .008 });   // stock
  rbox(g, 0, .07, .33, .05, .03, .16, M.poly, .01);                                     // cheek riser
  rbox(g, 0, -.045, .46, .074, .18, .02, M.rubber, .007);
  pistolGrip(g, -.03, .06);
  triggerGroup(g, -.03, .02);
  side(g, [[-.13, -.03], [-.04, -.03], [-.045, -.23], [-.135, -.23]], .06, M.poly, { bevel: .006 });   // magazine
  for (const s of [-1, 1]) seg(g, [s * .02, -.05, -.5], [s * .03, -.06, -.28], .008, M.black); // folded bipod
  g.userData.counter = counter(g, -.0495, .02, .09, .06, .028);
  decal(g, 'DMR-14', -.049, -.02, -.4, .12, .022);
  hand(g, { at: [0, -.095, .105], axis: [0, .98, -.2], palm: [.55, 0, .85], R: .038, trigger: [0, -.055, .017], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [0, .01, -.36], axis: [0, 0, -1], palm: [-1, -.25, 0], R: .053, left: true, elbow: LEFT_ELBOW });
  Object.assign(g.userData, { sightY: .14, muzzle: [.03, -.95] });
}

function arc(g) {
  const coil = new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x3fa8ff, emissiveIntensity: 1.4, metalness: .3, roughness: .3 });
  side(g, [[-.26, .08], [.12, .08], [.2, .045], [.2, -.06], [-.05, -.06], [-.12, -.03], [-.26, -.03]], .12, M.paint, { bevel: .012 });   // body
  side(g, [[.12, .065], [.32, .05], [.36, .02], [.36, -.12], [.3, -.135], [.2, -.06]], .1, M.poly, { bevel: .01 });   // rear body / stock
  rbox(g, 0, -.04, .37, .09, .14, .02, M.rubber, .007);
  rail(g, -.2, .1, .08, .044);
  turn(g, [[0, -.26], [.024, -.26], [.024, -.6], [.03, -.61], [.03, -.64], [0, -.64]], M.black, { y: .03 });   // emitter
  for (let k = 0; k < 5; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.043, .011, 10, 28), coil); t.position.set(0, .03, -.3 - k * .065); g.add(t); }
  for (let k = 0; k < 3; k++) {                                                          // emitter prongs
    const a = k / 3 * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * .036, y = .03 + Math.sin(a) * .036;
    seg(g, [x * .7, .03 + (y - .03) * .7, -.6], [x * 1.25, .03 + (y - .03) * 1.25, -.68], .006, M.metal);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.008, 10, 8), GLOW.blue); tip.position.set(x * 1.3, .03 + (y - .03) * 1.3, -.685); g.add(tip);
  }
  turn(g, [[0, .1], [.03, .1], [.03, -.16], [0, -.16]], M.metal, { x: -.075, y: .01 });  // capacitor
  rbox(g, -.106, .01, -.03, .003, .022, .18, coil, .002);
  tube(g, [[-.075, .03, -.16], [-.07, .05, -.22], [-.03, .06, -.27], [0, .055, -.29]], .007, M.rubber);
  tube(g, [[-.075, -.01, -.16], [-.06, -.03, -.22], [-.03, -.01, -.28]], .006, M.rubber);
  holo(g, -.06, .14, .096);
  pistolGrip(g, -.06, .05);
  triggerGroup(g, -.06, .005);
  rbox(g, 0, -.13, -.13, .07, .14, .07, M.poly, .01);                                   // battery cell
  rbox(g, -.036, -.13, -.13, .003, .1, .03, coil, .002);
  g.userData.counter = counter(g, -.061, .03, .06, .07, .03, { color: '#8fd8ff' });
  decal(g, 'ARC-3', -.061, -.03, -.13, .1, .022);
  hand(g, { at: [0, -.125, .095], axis: [0, .98, -.2], palm: [.55, 0, .85], R: .038, trigger: [0, -.085, .007], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [0, .01, -.2], axis: [0, 0, -1], palm: [-1, -.25, 0], R: .064, left: true, elbow: LEFT_ELBOW });
  Object.assign(g.userData, { sightY: .14, muzzle: [.03, -.7], glow: [coil] });
}

function launcher(g) {
  turn(g, [[0, -.06], [.05, -.06], [.05, -.5], [.054, -.52], [.06, -.56], [.044, -.565], [0, -.565]], M.paint, { y: .02, n: 28 });   // barrel tube
  const bore = new THREE.Mesh(new THREE.CircleGeometry(.04, 24), M.hole); bore.position.set(0, .02, -.5655); bore.rotation.y = Math.PI; g.add(bore);
  for (let k = 0; k < 3; k++) turn(g, [[.0505, -.15 - k * .1], [.054, -.155 - k * .1], [.054, -.17 - k * .1], [.0505, -.175 - k * .1]], M.black, { y: .02, n: 28 });
  turn(g, [[0, -.03], [.07, -.03], [.078, -.01], [.078, .14], [.07, .16], [0, .16]], M.black, { y: -.005, n: 28 });   // revolver drum
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, c = new THREE.Mesh(new THREE.CircleGeometry(.017, 14), k === 1 ? M.brass : M.hole);
    c.position.set(Math.cos(a) * .046, -.005 + Math.sin(a) * .046, -.031); c.rotation.y = Math.PI; g.add(c);
    rbox(g, Math.cos(a) * .078, -.005 + Math.sin(a) * .078, .065, .006, .006, .14, M.metal, .002).rotation.z = a;
  }
  side(g, [[-.06, .075], [.2, .075], [.22, .05], [.22, -.06], [.16, -.075], [-.06, -.075]], .03, M.sand, { x: .05, bevel: .006 });   // frame (right)
  side(g, [[-.06, .075], [.2, .075], [.22, .05], [.22, -.06], [.16, -.075], [-.06, -.075]], .03, M.sand, { x: -.05, bevel: .006 });   // frame (left)
  side(g, [[.18, .05], [.38, .04], [.4, .02], [.4, -.12], [.37, -.13], [.25, -.07], [.18, -.06]], .07, M.sand, { bevel: .009 });   // stock
  rbox(g, 0, -.04, .41, .075, .17, .022, M.rubber, .007);
  rail(g, -.05, .17, .075, .042);
  holo(g, .02, .135, .091);
  pistolGrip(g, -.075, .12);
  triggerGroup(g, -.075, .08);
  // vertical foregrip
  side(g, [[-.33, -.03], [-.27, -.03], [-.275, -.17], [-.32, -.17]], .05, M.grip, { bevel: .01 });
  rbox(g, 0, -.04, -.3, .05, .02, .1, M.black, .004);
  rbox(g, -.0655, .0, .05, .002, .006, .18, GLOW.amber, .001);
  decal(g, 'LR-40  HE', -.066, .03, .06, .14, .022);
  hand(g, { at: [0, -.135, .165], axis: [0, .98, -.2], palm: [.55, 0, .85], R: .038, trigger: [0, -.1, .077], elbow: RIGHT_ELBOW });
  g.userData.left = arm(g, { at: [0, -.1, -.3], axis: [0, 1, 0], palm: [-.4, 0, .9], R: .03, left: true, elbow: LEFT_ELBOW });
  Object.assign(g.userData, { sightY: .135, muzzle: [.02, -.58] });
}

function grenade(g) {
  turn(g, [[0, -.05], [.022, -.048], [.035, -.035], [.039, -.01], [.039, .01], [.035, .035], [.022, .048], [0, .05]], M.paint, { n: 24 }).rotation.x = Math.PI / 2;
  for (const y of [-.02, 0, .02]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.039, .003, 6, 28), M.black); t.position.y = y; t.rotation.x = Math.PI / 2; g.add(t); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(.0395, .0025, 6, 28), GLOW.amber); band.position.y = .03; band.rotation.x = Math.PI / 2; g.add(band);
  post(g, 0, .062, 0, .014, .03, M.metal, 14);
  side(g, [[-.012, .078], [.008, .078], [.018, .07], [.035, .02], [.04, -.03], [.034, -.032], [.028, .015], [.012, .066], [-.012, .068]], .02, M.steel, { bevel: .002 });   // spoon
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.014, .0025, 6, 20), M.steel); ring.position.set(-.022, .072, 0); ring.rotation.y = Math.PI / 2; g.add(ring);
  hand(g, { at: [0, -.005, 0], axis: [0, 1, 0], palm: [.4, 0, .9], R: .04, elbow: RIGHT_ELBOW, spread: .02 });
  Object.assign(g.userData, { sightY: .185, muzzle: [0, -.1], hip: [.24, -.17] });
}

/** Merges a group's direct meshes that share a material into one mesh each (one draw call per
 *  material instead of one per part). Meshes with their own userData (counters) and sub-groups
 *  (the support arm, which animates) are left alone; sub-groups are merged on their own. */
function merge(g) {
  const byMat = new Map();
  for (const o of [...g.children]) {
    if (o.isGroup) { merge(o); continue; }
    if (!o.isMesh || Object.keys(o.userData).length) continue;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(o);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const parts = list.map(o => { o.updateMatrix(); const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); o.removeFromParent(); return q; });
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const size = parts[0].attributes[name].itemSize, out = new Float32Array(parts.reduce((n, q) => n + q.attributes[name].count * size, 0));
      let off = 0; for (const q of parts) { out.set(q.attributes[name].array, off); off += q.attributes[name].array.length; }
      geo.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    parts.forEach(q => q.dispose());
    g.add(new THREE.Mesh(geo, mat));
  }
}

/** Builds every weapon's model into `rig`. Returns { type: Group }. */
export function buildGuns(rig) {
  const models = {};
  const make = (type, fn) => { const g = new THREE.Group(); fn(g); merge(g); g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); rig.add(g); models[type] = g; };
  make('rifle', rifle); make('pistol', g => pistol(g, false)); make('spistol', g => pistol(g, true)); make('shotgun', shotgun);
  make('dmr', dmr); make('arc', arc); make('launcher', launcher); make('grenade', grenade);
  return models;
}
