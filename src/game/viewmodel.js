// First-person camera and held-weapon model for the local player.
import { shakeOffset, ejectCasing } from './vfx.js';
import { THREE } from '../engine/three.js';
import { mesh, geo } from '../engine/builders.js';
import { camera, viewCamera, weaponScene, view, setViewLight } from '../engine/render.js';
import { forged } from '../engine/forge.js';
import { buildGuns } from './gunmodels.js';
import { reduced } from '../engine/dom.js';
import { WEAPONS } from './weapons.js';

const gunRig = new THREE.Group(); weaponScene.add(gunRig);
const gunModels = buildGuns(gunRig);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffdca1, transparent: true, opacity: .9, depthTest: false });
const muzzle = new THREE.Group(); gunRig.add(muzzle); muzzle.visible = false;
mesh(muzzle, geo('cone', .05, .2, 6), flashMat, 0, 0, -.1).rotation.x = -Math.PI / 2;
{ // a soft four-point star, seen from the side and from behind
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(.25, 'rgba(255,196,110,.85)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = gr; x.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 16 : 64; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(.17, .17), m); muzzle.add(back);
  for (const r of [0, Math.PI / 2]) {           // two crossed planes along the barrel
    const holder = new THREE.Group(), p = new THREE.Mesh(new THREE.PlaneGeometry(.1, .26), m);
    p.rotation.x = Math.PI / 2; p.position.z = -.1; holder.rotation.z = r; holder.add(p); muzzle.add(holder);
  }
}
let viewLight = -1;

export function updateCamera(p) {
  camera.position.set(p.pos.x, p.eye + (reduced ? 0 : Math.sin(p.bob) * .016 * p.moving), p.pos.z);
  camera.rotation.set(THREE.MathUtils.clamp(p.pitch + p.kick, -1.35, 1.35), p.yaw, 0, 'YXZ');
  const sh = shakeOffset(); if (sh) { camera.rotation.x += sh.pitch; camera.rotation.y += sh.yaw; camera.position.y += sh.y; }
  camera.fov = 78 - p.aimBlend * (WEAPONS[p.weapon]?.zoom ?? 21); camera.updateProjectionMatrix();
}

export function updateViewModel(p) {
  const armed = p.alive && !p.downed;
  // Fully aimed with a scoped weapon: hide the gun and show the scope overlay instead.
  const scoped = armed && p.weapon === 'dmr' && p.aimBlend > .8;
  document.getElementById('scope').classList.toggle('on', scoped);
  for (const [k, g] of Object.entries(gunModels)) g.visible = armed && !scoped && k === p.weapon;
  const portrait = innerHeight > innerWidth, scale = portrait ? .8 : 1, pistol = p.weapon === 'pistol' || p.weapon === 'spistol';
  const model = gunModels[p.weapon], ud = model?.userData ?? {};
  gunRig.scale.setScalar(scale);
  const hip = ud.hip ?? [.27, -.2];
  const x = THREE.MathUtils.lerp(hip[0] * (portrait ? .62 : 1), 0, p.aimBlend);
  const y = THREE.MathUtils.lerp(hip[1] * scale, -((ud.sightY ?? .185) - .003) * scale, p.aimBlend);
  const z = (pistol ? -.46 : -.49) * (portrait ? 1.1 : 1);
  const bob = (reduced ? 0 : Math.sin(p.bob) * .009 * p.moving) * (1 - p.aimBlend * .8);
  gunRig.position.set(x + bob, y + Math.abs(bob) + p.weaponKick * .4, z + p.weaponKick);
  gunRig.rotation.set(p.weaponKick * .7, -p.weaponKick * .13, 0);
  // Lighting follows the mission (and the flashlight when it is on).
  const k = Math.min(1, view.light + (p.flashlight ? .35 : 0));
  if (Math.abs(k - viewLight) > .005) { viewLight = k; setViewLight(k, forged); }
  ud.counter?.userData.set(p.ammo?.[p.weapon]?.mag ?? 0, (p.ammo?.[p.weapon]?.mag ?? 0) <= (WEAPONS[p.weapon]?.cap ?? 30) * .25);
  for (const m of ud.glow ?? []) m.emissiveIntensity = 1.4 + p.muzzleLeft * 40;
  if (p.reloadLeft > 0) {
    const t = 1 - p.reloadLeft / p.reloadTotal;
    gunRig.position.y -= Math.sin(t * Math.PI) * .19; gunRig.rotation.z = -Math.sin(t * Math.PI) * .5; gunRig.rotation.x -= Math.sin(t * Math.PI) * .25;
    // The support hand drops to the magazine and comes back with a fresh one.
    if (ud.left) { const h = THREE.MathUtils.smoothstep(t, .1, .35) * (1 - THREE.MathUtils.smoothstep(t, .65, .9)); ud.left.position.set(0, -.13 * h, .2 * h); ud.left.rotation.x = .5 * h; }
  } else if (ud.left) { ud.left.position.set(0, 0, 0); ud.left.rotation.x = 0; }
  if (p.swapLeft > 0) gunRig.position.y -= p.swapLeft * .8;
  muzzle.visible = armed && p.muzzleLeft > 0 && p.weapon !== 'grenade' && p.weapon !== 'spistol';
  if (muzzle.visible) { muzzle.position.set(0, ud.muzzle?.[0] ?? .03, ud.muzzle?.[1] ?? -.78); muzzle.rotation.z = Math.random() * 6; muzzle.scale.setScalar(.8 + Math.random() * .45); }
  viewCamera.fov = 70 - p.aimBlend * 7; viewCamera.updateProjectionMatrix();
}

/** A spent casing from the current weapon (local player only). */
export function casing(p) { ejectCasing(weaponScene, p.weapon, gunRig); }
