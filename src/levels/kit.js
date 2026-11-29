// Reusable gameplay level pieces: they add geometry, a walk footprint and a solid volume.
import { THREE } from '../engine/three.js';
import { box } from '../engine/builders.js';
import { block, addSolid } from '../game/world.js';

export function cover(w, x, z, wd = 4, d = 1.1, h = 1.35) {
  box(w, x, h / 2 + .15, z, wd, h, d, 'cover'); box(w, x, h + .12, z, wd, .12, d * .75, 'concrete');
  for (const a of [-1, 1]) box(w, x + a * wd * .35, .2, z, .6, .3, d * 1.6, 'edge');
  block(x, z, wd, d); addSolid(x - wd / 2, 0, z - d / 2, x + wd / 2, h + .2, z + d / 2);
}

export function crate(w, x, z, wd = 2.6, h = 2.2) {
  box(w, x, h / 2 + .2, z, wd, h, 2.2, 'crate');
  for (const dx of [-wd / 2 + .1, wd / 2 - .1]) box(w, x + dx, h / 2 + .2, z, .12, h, 2.35, 'edge');
  box(w, x, h / 2 + .2, z + 1.12, wd * .9, .1, .06, 'amber');
  block(x, z, wd, 2.2); addSolid(x - wd / 2, 0, z - 1.1, x + wd / 2, h + .2, z + 1.1);
}

// Light spill for fixtures that have no real light (strip lights, lamps): a soft additive glow on
// the surfaces around them. Cheap: pools sharing a colour and strength merge into one draw call.
let poolTex = null;
const poolMats = new Map();
function poolMat(color, k) {
  const key = color + '|' + k;
  if (!poolMats.has(key)) {
    if (!poolTex) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, `rgba(255,255,255,${((1 - t) ** 2).toFixed(3)})`); }
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      poolTex = new THREE.CanvasTexture(c); poolTex.colorSpace = THREE.SRGBColorSpace;
    }
    poolMats.set(key, new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  return poolMats.get(key);
}
/** Adds one pool to `group`: centred at (x, y, z), size a * b, facing 'up' (floor), 'down'
 *  (ceiling) or a yaw in radians (a wall; 0 faces +z). Merge the group (forge.js merge) when done. */
export function lightPool(group, x, y, z, a, b, color, k, facing = 'up') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), poolMat(color, k));
  m.position.set(x, y, z);
  if (facing === 'up') m.rotation.x = -Math.PI / 2; else if (facing === 'down') m.rotation.x = Math.PI / 2; else m.rotation.y = facing;
  m.renderOrder = 1; group.add(m); return m;
}
