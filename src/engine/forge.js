// Kit for detailed hard-surface models (the first-person weapons and hands):
//  - side(): a 2D side profile extruded across the model's width, with bevelled edges (receivers,
//    stocks, grips, magazines), optionally with holes;  rbox(): a bevelled box built the same way.
//  - turn(): a lathe-turned part along the model's z axis (barrels, brakes, scopes, suppressors).
//  - seg(): a capsule between two points (fingers, forearms, cables);  obox(): a bevelled box
//    oriented by a basis (palms, plates on arms).
//  - decal() / counter(): text markings and a live digital readout drawn on canvases.
//  - Procedural textures made once on canvases: a wear map (roughness variation), grip stipple
//    and fabric weave (normal maps). Extruded and lathe parts get UVs in metres, so textures tile
//    at a consistent real-world size.
import { THREE } from './three.js';

// ------------------------------------------------------------------ procedural textures

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; }
function texture(c, srgb = false) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Normal map from a tiling height field (Float32Array n*n, 0..1). */
function normalMap(h, n, strength) {
  const [c, x] = canvas(n), img = x.createImageData(n, n), at = (i, j) => h[((j + n) % n) * n + (i + n) % n];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = (at(i - 1, j) - at(i + 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1), o = (j * n + i) * 4;
    img.data[o] = (dx / l * .5 + .5) * 255; img.data[o + 1] = (dy / l * .5 + .5) * 255; img.data[o + 2] = (1 / l * .5 + .5) * 255; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); return texture(c);
}
const TEX = {};
/** Roughness variation: soft blotches and fine grain (multiplies a material's roughness). */
TEX.wear = () => {
  const n = 256, [c, x] = canvas(n); x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) {
    const r = 4 + rnd() * 22, px = rnd() * n, py = rnd() * n, v = 150 + rnd() * 105 | 0;
    for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
      const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},.22)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      x.fillStyle = gr; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2);
    }
  }
  const img = x.getImageData(0, 0, n, n);
  for (let i = 0; i < img.data.length; i += 4) { const d = (rnd() - .5) * 26; for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, img.data[i + k] + d)); }
  x.putImageData(img, 0, 0); return texture(c);
};
/** Grip stipple: a field of small raised dots. */
TEX.stipple = () => {
  const n = 128, h = new Float32Array(n * n);
  for (let k = 0; k < 900; k++) {
    const cx = rnd() * n, cy = rnd() * n, r = 1.4 + rnd() * 1.6;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const d = Math.hypot(i, j) / r; if (d < 1) { const id = ((Math.floor(cy) + j + n) % n) * n + (Math.floor(cx) + i + n) % n; h[id] = Math.max(h[id], Math.cos(d * Math.PI / 2)); }
    }
  }
  return normalMap(h, n, 2.2);
};
/** Fabric: a basket weave. */
TEX.fabric = () => {
  const n = 128, h = new Float32Array(n * n), p = 8;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const cell = ((i / p | 0) + (j / p | 0)) % 2, fx = (i % p) / p, fy = (j % p) / p;
    h[j * n + i] = (cell ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI)) * .8 + rnd() * .2;
  }
  return normalMap(h, n, 1.6);
};
/** Hazard stripes (a colour map): amber and near-black diagonals. */
TEX.hazard = () => {
  const n = 128, [c, x] = canvas(n); x.fillStyle = '#1b1c1d'; x.fillRect(0, 0, n, n); x.fillStyle = '#d99a2b';
  for (let k = -n; k < n * 2; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 32, 0); x.lineTo(k + 32 - n, n); x.lineTo(k - n, n); x.fill(); }
  return texture(c, true);
};
const texCache = {};
const tex = (name, rep) => { const base = (texCache[name] ??= TEX[name]()), t = base.clone(); t.colorSpace = base.colorSpace; t.needsUpdate = true; t.repeat.set(rep, rep); return t; };
/** The shared wear map, for materials made elsewhere (e.g. each machine's body). */
export const wearMap = (rep = 4) => tex('wear', rep);

// ------------------------------------------------------------------ materials

/** Materials for the first-person weapon, so the viewmodel can scale reflections with the mission's light. */
export const forged = [];
/** opts: color, metal, rough, wear (tiles per metre, 0 = none), normal ('stipple' | 'fabric'),
 *  normalRep, normalScale, map ('hazard'), mapRep, emissive, glow (emissive intensity),
 *  env (reflection strength), view (false: a world material, not lit with the weapon). */
export function pbr({ color = 0xffffff, metal = 0, rough = .6, wear = 6, normal = null, normalRep = 20, normalScale = .6, map = null, mapRep = 4, emissive = 0, glow = 0, env = 1, view = true, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: glow, ...rest });
  if (wear) m.roughnessMap = tex('wear', wear);
  if (normal) { m.normalMap = tex(normal, normalRep); m.normalScale.set(normalScale, normalScale); }
  if (map) m.map = tex(map, mapRep);
  m.userData.env = env; if (view) forged.push(m); return m;
}
/** An unlit glowing material (LEDs, coils, reticles): not affected by light or tone mapping. */
export function lit(color, k = 1) {
  const c = new THREE.Color(color).multiplyScalar(k);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
}

// ------------------------------------------------------------------ shapes

const V = (a) => a.isVector3 ? a : new THREE.Vector3(...a);
function add(g, geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; }

/** A rounded rectangle in the (z, y) profile plane, as a point list. */
export function rr(z0, y0, z1, y1, r) {
  r = Math.min(r, (z1 - z0) / 2, (y1 - y0) / 2); const pts = [], k = 4;
  const corner = (cz, cy, a0) => { for (let i = 0; i <= k; i++) { const a = a0 + i / k * Math.PI / 2; pts.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(z1 - r, y1 - r, 0); corner(z0 + r, y1 - r, Math.PI / 2); corner(z0 + r, y0 + r, Math.PI); corner(z1 - r, y0 + r, Math.PI * 1.5);
  return pts;
}
/** Extrudes a side profile [[z, y]...] across width w (centred on x), with bevelled edges. */
export function sideGeo(pts, w, bevel = .004, holes = []) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
  const b = Math.max(0, Math.min(bevel, w / 2 - .0006));
  const geo = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 6 });
  geo.rotateY(-Math.PI / 2); geo.translate(w / 2 - b, 0, 0);
  return geo;
}
export function side(g, pts, w, m, { x = 0, bevel = .004, holes = [] } = {}) { return add(g, sideGeo(pts, w, bevel, holes), m, x); }
/** A bevelled box centred at (x, y, z), sized w (x) * h (y) * d (z). */
export function rbox(g, x, y, z, w, h, d, m, r = .004) {
  const o = add(g, sideGeo(rr(-d / 2, -h / 2, d / 2, h / 2, r), w, r), m); o.position.set(x, y, z); return o;
}
/** A bevelled box at `center` whose width/height/depth run along unit vectors X, Y, Z (right-handed). */
export function obox(g, center, X, Y, Z, w, h, d, m, r = .004) {
  const o = rbox(g, 0, 0, 0, w, h, d, m, r);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); o.position.copy(center); return o;
}
/** A lathe-turned part along the z axis: profile [[radius, z]...] (ends at radius 0 to close it). */
export function turn(g, prof, m, { x = 0, y = 0, n = 20 } = {}) {
  const geo = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-4), -z)), n);
  geo.rotateX(-Math.PI / 2);
  return add(g, geo, m, x, y, 0);
}
/** A cylinder along the x axis (pins, screws, turret knobs). */
export function pin(g, x, y, z, r, len, m, n = 10) { const o = add(g, new THREE.CylinderGeometry(r, r, len, n), m, x, y, z); o.rotation.z = Math.PI / 2; return o; }
/** A cylinder along the y axis. */
export function post(g, x, y, z, r, h, m, n = 12, r2 = r) { return add(g, new THREE.CylinderGeometry(r, r2, h, n), m, x, y, z); }
/** A capsule from a to b. */
export function seg(g, a, b, r, m) {
  a = V(a); b = V(b); const d = b.clone().sub(a), len = d.length();
  const o = add(g, new THREE.CapsuleGeometry(r, Math.max(.0001, len), 3, 10), m);
  o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o;
}
/** A tube through points (cables). */
export function tube(g, pts, r, m) {
  const curve = new THREE.CatmullRomCurve3(pts.map(V));
  return add(g, new THREE.TubeGeometry(curve, 24, r, 8, false), m);
}

// ------------------------------------------------------------------ markings and displays

/** Text markings on a small plane (pass rotY to face it; -PI/2 faces the -x side). */
const decalMats = new Map();
export function decal(g, text, x, y, z, w, h, { rotY = -Math.PI / 2, color = '#b9c4c0', font = '700 40px "Inter", system-ui, sans-serif', align = 'left', view = true } = {}) {
  const key = [text, w, h, color, font, align, view].join('|');
  if (decalMats.has(key)) { const o = add(g, new THREE.PlaneGeometry(w, h), decalMats.get(key), x, y, z); o.rotation.y = rotY; return o; }
  const [c, cx] = canvas(512); c.height = Math.max(16, Math.round(512 * h / w));
  cx.fillStyle = color; cx.font = font; cx.textBaseline = 'middle'; cx.textAlign = align;
  cx.fillText(text, align === 'left' ? 8 : c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  if (view) forged.push(m); m.userData.env = 1; decalMats.set(key, m);
  const o = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z); o.rotation.y = rotY; return o;
}
/** A small glowing digital readout. Returns the mesh; mesh.userData.set(n) redraws it when n changes. */
export function counter(g, x, y, z, w, h, { rotY = -Math.PI / 2, color = '#5fffe0', digits = 2 } = {}) {
  const c = document.createElement('canvas'); c.width = 128; c.height = Math.round(128 * h / w); const cx = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const o = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z); o.rotation.y = rotY;
  let last = null;
  o.userData.set = (n, low = false) => {
    if (n === last) return; last = n;
    cx.fillStyle = '#071311'; cx.fillRect(0, 0, c.width, c.height);
    cx.font = `700 ${c.height * .78}px ui-monospace, "DejaVu Sans Mono", monospace`; cx.textAlign = 'right'; cx.textBaseline = 'middle';
    cx.fillStyle = 'rgba(95,255,224,.1)'; cx.fillText('8'.repeat(digits), c.width - 8, c.height * .54);
    cx.fillStyle = low ? '#ffb45a' : color; cx.fillText(String(n).padStart(digits, '0'), c.width - 8, c.height * .54);
    t.needsUpdate = true;
  };
  o.userData.set(0);
  return o;
}

// ------------------------------------------------------------------ draw-call merging

/** Merges a group's direct meshes that share a material into one mesh each (one draw call per
 *  material instead of one per part). Meshes with userData (counters, animated or tagged parts)
 *  are left alone; sub-groups are merged on their own. */
export function merge(g) {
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
