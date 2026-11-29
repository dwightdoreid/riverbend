// Third-person bodies for the other players in a co-op game, with floating name tags.
import { THREE } from '../engine/three.js';
import { pbr, lit, rbox, seg, turn, merge } from '../engine/forge.js';
import { thirdPersonGun } from './gunmodels.js';
import { scene } from '../engine/render.js';
import { G } from './state.js';

const SLOT_COLORS = [0x5cc8a8, 0x8fc6f0, 0xf3ba65, 0xe07a6a];
const avatars = new Map();   // player id -> { root, body, tag, lamp, name }

function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1f26cc'; ctx.beginPath(); ctx.roundRect(4, 8, 248, 48, 10); ctx.fill();
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0'); ctx.fillRect(4, 8, 6, 48);
  ctx.fillStyle = '#eaf1eb'; ctx.font = '600 28px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 132, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.3, .325, 1); s.renderOrder = 10;
  return s;
}

// Kestrel Team kit: fabric suit, armour plates, plate carrier with pouches, a pack with a status
// strip, and a helmet with a dark visor, all trimmed in the player's slot colour.
const W = { view: false };
const MAT = {
  suit: pbr({ color: 0x3d4e48, rough: .9, wear: 0, normal: 'fabric', normalRep: 9, normalScale: .7, ...W }),
  armor: pbr({ color: 0x4d5f58, metal: .35, rough: .48, wear: 4, ...W }),
  dark: pbr({ color: 0x24292c, metal: .3, rough: .6, wear: 4, ...W }),
  boot: pbr({ color: 0x2b2824, rough: .85, wear: 3, ...W }),
  glove: pbr({ color: 0x3b3833, rough: .88, wear: 0, normal: 'fabric', normalRep: 30, ...W }),
  pouch: pbr({ color: 0x59594a, rough: .88, wear: 0, normal: 'fabric', normalRep: 14, ...W }),
  visor: pbr({ color: 0x0b1820, metal: .85, rough: .06, wear: 0, env: 1.6, ...W }),
};
const accents = new Map();
const accent = color => { if (!accents.has(color)) accents.set(color, { paint: pbr({ color, metal: .3, rough: .45, wear: 4, ...W }), glow: lit(color, 1.3) }); return accents.get(color); };

const UPPER = .3, FORE = .29;                   // arm bone lengths
const v = (x, y, z) => new THREE.Vector3(x, y, z);
/** A capsule bone along +y from its origin, so it can be re-aimed each frame. */
function bone(parent, len, r, m) {
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 10), m); o.geometry.translate(0, len / 2, 0);
  o.userData.bone = true; parent.add(o); return o;
}

function build(p) {
  const color = SLOT_COLORS[p.id % SLOT_COLORS.length], acc = accent(color);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); scene.add(root);
  const pelvis = new THREE.Group(); pelvis.position.y = .95; body.add(pelvis);
  rbox(pelvis, 0, 0, 0, .34, .16, .22, MAT.suit, .05);
  rbox(pelvis, 0, .02, 0, .36, .05, .24, MAT.dark, .015);                 // belt
  rbox(pelvis, .19, -.05, .02, .05, .14, .1, MAT.pouch, .02);             // leg pouch
  // legs: hip -> knee -> boot
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * .1, -.04, 0); pelvis.add(hip);
    seg(hip, [0, 0, 0], [0, -.42, 0], .085, MAT.suit);
    const knee = new THREE.Group(); knee.position.y = -.44; hip.add(knee);
    rbox(knee, 0, .01, -.07, .1, .12, .04, MAT.armor, .015);              // knee pad
    seg(knee, [0, 0, 0], [0, -.38, 0], .07, MAT.suit);
    rbox(knee, 0, -.2, -.06, .08, .2, .03, MAT.armor, .01);               // shin plate
    rbox(knee, 0, -.44, -.035, .12, .1, .27, MAT.boot, .03);
    rbox(knee, 0, -.485, -.035, .13, .02, .28, MAT.dark, .008);           // sole
    legs.push({ hip, knee });
  }
  // torso (pitches a little with the look direction)
  const spine = new THREE.Group(); spine.position.y = .05; pelvis.add(spine);
  seg(spine, [0, 0, 0], [0, .25, 0], .15, MAT.suit);
  rbox(spine, 0, .38, 0, .42, .36, .27, MAT.armor, .05);                  // plate carrier
  rbox(spine, 0, .44, -.14, .36, .05, .02, acc.paint, .01);               // slot-colour band
  for (const x of [-.12, 0, .12]) rbox(spine, x, .27, -.15, .1, .12, .05, MAT.pouch, .02);
  rbox(spine, 0, .4, .2, .34, .38, .14, MAT.dark, .04);                   // pack
  rbox(spine, -.172, .4, .2, .003, .24, .02, acc.glow, .001);
  seg(spine, [.12, .56, .24], [.15, .95, .3], .008, MAT.dark);             // antenna
  for (const s of [-1, 1]) rbox(spine, s * .24, .54, 0, .14, .06, .18, MAT.armor, .025);   // shoulder plates
  // head
  const head = new THREE.Group(); head.position.y = .62; spine.add(head);
  seg(head, [0, 0, 0], [0, .06, 0], .06, MAT.suit);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.105, 16, 12), MAT.dark); skull.position.y = .13; head.add(skull);
  turn(head, [[0, .14], [.1, .13], [.135, .07], [.14, -.02], [.13, -.1], [0, -.1]], MAT.armor, { y: .17, n: 22 }).rotation.x = -Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.138, .012, 6, 24), acc.paint); rim.rotation.x = Math.PI / 2; rim.position.y = .12; head.add(rim);
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(.118, .112, .075, 18, 1, true, Math.PI * .62, Math.PI * .76), MAT.visor); visor.position.y = .135; head.add(visor);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 0 });
  const lamp = rbox(head, .09, .22, -.11, .05, .035, .04, lampMat, .01); lamp.userData.keep = true;
  // arms: bones re-aimed every frame to reach the weapon's grips
  const arms = [-1, 1].map(s => {
    const upper = bone(spine, UPPER, .062, MAT.suit), fore = bone(spine, FORE, .052, MAT.suit);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), MAT.glove); hand.userData.bone = true; spine.add(hand);
    const pad = rbox(upper, 0, .16, 0, .09, .14, .09, MAT.armor, .02);
    return { side: s, shoulder: v(s * .22, .5, 0), upper, fore, hand, pad };
  });
  // the held weapon (swapped to match the player's)
  const aim = new THREE.Group(); spine.add(aim);
  merge(pelvis);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const tag = nameTag(p.name, color); tag.position.y = 2.25; root.add(tag);
  return { root, body, pelvis, spine, head, legs, arms, aim, gun: null, gunType: null, tag, lamp, name: p.name, gait: 0, last: p.pos.clone() };
}

const tv = new THREE.Vector3(), tw = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
/** Points a +y bone from a to b (spine space). */
function aimBone(b, a, to) { b.position.copy(a); b.quaternion.setFromUnitVectors(UPV, tv.copy(to).sub(a).normalize()); }
/** Two-bone reach: shoulder S to hand target H, elbow bent outward and down. */
function reach(arm, H) {
  const S = arm.shoulder, d = tv.copy(H).sub(S), dist = Math.min(d.length(), UPPER + FORE - .001);
  const dir = d.normalize().clone(), hand = S.clone().addScaledVector(dir, dist);
  const a = Math.acos(THREE.MathUtils.clamp((UPPER * UPPER + dist * dist - FORE * FORE) / (2 * UPPER * dist), -1, 1));
  const pole = tw.set(arm.side * .6, -1, .2).addScaledVector(dir, -tw.dot(dir)).normalize();
  const elbow = S.clone().addScaledVector(dir, Math.cos(a) * UPPER).addScaledVector(pole, Math.sin(a) * UPPER);
  aimBone(arm.upper, S, elbow); aimBone(arm.fore, elbow, hand); arm.hand.position.copy(hand);
}

let lastT = performance.now();
/** Poses one teammate: walk cycle, crouch, aim or low ready, downed, and arms on the weapon. */
function pose(a, p, dt) {
  const speed = dt > 0 ? Math.min(7, tv.copy(p.pos).sub(a.last).setY(0).length() / dt) : 0; a.last.copy(p.pos);
  const walk = Math.min(1, speed / 3) * (p.downed ? 0 : 1);
  a.gait += speed * dt * 2.6;
  const crouch = p.crouched && !p.downed ? 1 : 0;
  a.pelvis.position.y = .95 - crouch * .34 + Math.abs(Math.sin(a.gait)) * .03 * walk;
  for (const [i, l] of a.legs.entries()) {
    const ph = a.gait + i * Math.PI, sw = Math.sin(ph) * .55 * walk;
    l.hip.rotation.x = crouch ? (i ? 1.25 : .55) + sw * .4 : sw;
    l.knee.rotation.x = crouch ? (i ? -2.1 : -1.0) : -Math.max(0, Math.cos(ph)) * .9 * walk - .05;
  }
  const pitch = THREE.MathUtils.clamp(p.pitch ?? 0, -.8, .8);
  a.spine.rotation.x = pitch * .35 + crouch * .15; a.head.rotation.x = pitch * .5;
  // weapon: shouldered when aiming, low ready otherwise
  if (a.gunType !== p.weapon) {
    a.gun?.removeFromParent(); a.gun = thirdPersonGun(p.weapon); a.gun.traverse(o => { if (o.isMesh) o.castShadow = true; }); a.aim.add(a.gun); a.gunType = p.weapon;
  }
  const g = a.gun, pistol = p.weapon === 'pistol' || p.weapon === 'spistol', nade = p.weapon === 'grenade';
  const ready = p.aiming ? 1 : 0;
  a.aimT = THREE.MathUtils.damp(a.aimT ?? 0, ready, 10, dt);
  if (pistol) { a.aim.position.set(.06, .42 + .08 * a.aimT, -.36 - .08 * a.aimT); a.aim.rotation.set(pitch * .6 - .5 * (1 - a.aimT), 0, 0); }
  else if (nade) { a.aim.position.set(.24, .3, -.25); a.aim.rotation.set(0, 0, 0); }
  else { a.aim.position.set(.13, .5 - .06 * (1 - a.aimT), -.48 * .85); a.aim.rotation.set(pitch * .6 - .55 * (1 - a.aimT), -.08 * (1 - a.aimT), 0); }
  g.scale.setScalar(pistol || nade ? 1 : .85);
  g.visible = !p.downed;
  // arms reach for the grips (spine space)
  a.root.updateMatrixWorld(true);
  const grips = g.userData.grips ?? {}, toSpine = q => a.spine.worldToLocal(g.localToWorld(tw.set(...q)).clone());
  const [left, right] = a.arms;
  if (p.downed) { reach(right, v(.2, .3, -.15)); reach(left, v(-.15, .32, -.18)); }
  else {
    reach(right, grips.R ? toSpine(grips.R) : v(.28, .05, -.1));
    reach(left, grips.L ? toSpine(grips.L) : pistol && grips.R ? toSpine(grips.R).add(v(-.05, -.03, .02)) : v(-.3, .08, -.05));
  }
  // downed: on their back, one knee up
  if (p.downed) {
    a.body.rotation.x = Math.PI / 2; a.body.position.set(0, .16, -.95);
    a.legs[0].hip.rotation.x = .9; a.legs[0].knee.rotation.x = -1.4; a.legs[1].hip.rotation.x = .1; a.legs[1].knee.rotation.x = -.2;
  } else { a.body.rotation.x = 0; a.body.position.set(0, 0, 0); }
}

export function updateAvatars() {
  const now = performance.now(), dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
  const seen = new Set();
  for (const p of G.players) {
    if (p.local) continue;
    seen.add(p.id);
    let a = avatars.get(p.id);
    if (a && a.name !== p.name) { a.root.removeFromParent(); a = null; }
    if (!a) { a = build(p); avatars.set(p.id, a); }
    const show = G.status !== 'briefing' && (p.alive || p.downed);
    a.root.visible = show;
    if (!show) continue;
    a.root.position.copy(p.pos); a.root.rotation.y = p.yaw;
    pose(a, p, dt);
    a.tag.position.y = p.downed ? .9 : p.crouched ? 1.75 : 2.25;
    a.tag.material.color.set(p.downed ? 0xff8a70 : 0xffffff);
    a.lamp.material.emissiveIntensity = p.flashlight ? 3 : 0;
  }
  for (const [id, a] of avatars) if (!seen.has(id)) { a.root.removeFromParent(); avatars.delete(id); }
}
export const avatarCount = () => avatars.size;
