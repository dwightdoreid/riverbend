// Image-based lighting: reflection maps that give metal and glossy surfaces something to reflect.
//  - skyEnvironment(): built per mission from its own hemisphere and sun settings (a sky-to-ground
//    gradient with a bright horizon and a sun disc). It takes over part of the hemisphere light's
//    job instead of adding light, so dark missions stay as dark as they were tuned.
//  - studioEnvironment(): a neutral studio (soft boxes over a dark floor) for the first-person
//    weapon, which is rendered in its own scene.
import { THREE } from './three.js';

let pmrem = null;
const gen = renderer => (pmrem ??= new THREE.PMREMGenerator(renderer));

/** A gradient sky dome: colours for zenith, horizon and ground (linear, may exceed 1). */
function dome(scene, zenith, horizon, ground) {
  const geo = new THREE.SphereGeometry(10, 48, 24), pos = geo.attributes.position, col = [];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y >= 0) c.copy(horizon).lerp(zenith, Math.pow(y, .55));
    else c.copy(horizon).lerp(ground, Math.min(1, -y * 6)).lerp(ground, Math.min(1, -y));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
}

/** Share of the hemisphere light that the sky map replaces (the rest stays as the light). */
export const SKY_SHARE = .5;

/** env: { hemi: [sky, ground, intensity], sun: { color, intensity, pos } } (the mission environment). */
export function skyEnvironment(renderer, env) {
  const s = new THREE.Scene();
  const I = env.hemi?.[2] ?? 1.9, k = I * SKY_SHARE / Math.PI * .78;   // radiance for that share of hemi irradiance (trimmed by measurement: specular adds the rest)
  const sky = new THREE.Color(env.hemi?.[0] ?? 0xc5daee).multiplyScalar(k);
  const ground = new THREE.Color(env.hemi?.[1] ?? 0x555b4c).multiplyScalar(k);
  dome(s, sky.clone().multiplyScalar(.85), sky.clone().multiplyScalar(1.15), ground);
  const sunI = env.sun?.intensity ?? 2.8;
  if (sunI > 0) {
    const dir = new THREE.Vector3(...(env.sun?.pos ?? [-48, 53, 30])).normalize();
    const disc = new THREE.Mesh(new THREE.SphereGeometry(.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(env.sun?.color ?? 0xffd6a0).multiplyScalar(sunI * 2) }));
    disc.position.copy(dir.multiplyScalar(9)); s.add(disc);
  }
  const rt = gen(renderer).fromScene(s, .02);
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt;
}

let studio = null;
/** Soft boxes over a dark floor, for the weapon scene. Built once. */
export function studioEnvironment(renderer) {
  if (studio) return studio;
  const s = new THREE.Scene();
  dome(s, new THREE.Color(.42, .46, .5), new THREE.Color(.3, .31, .32), new THREE.Color(.05, .05, .05));
  const box = (w, h, x, y, z, k, tint = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(6, 2.2, -3, 7, 3, 3.2, 0xfff0dc);     // key, above and to the left
  box(2.5, 6, 7, 2, -2, 1.6, 0xdce8ff);     // cool fill from the right
  box(8, 1, 0, 3, -8, 1.2);                 // strip ahead, for a long highlight along barrels
  studio = gen(renderer).fromScene(s, .03).texture;
  s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return studio;
}
