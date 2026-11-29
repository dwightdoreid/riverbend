import { THREE } from './three.js';
import { $, coarse } from './dom.js';
import { skyEnvironment, studioEnvironment, SKY_SHARE } from './envmap.js';

export const canvas = $('world');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.3 : 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, .08, 450);
camera.rotation.order = 'YXZ';

export const hemi = new THREE.HemisphereLight(0xc5daee, 0x555b4c, 1.9); scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffd6a0, 2.8);
sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
sun.shadow.bias = -.0003; sun.shadow.normalBias = .07;
scene.add(sun); scene.add(sun.target);

// Player flashlight. It always exists (intensity 0 when off) so toggling it never forces a
// shader recompile; three.js recompiles materials when the number of lights changes.
scene.add(camera);
export const flashlight = new THREE.SpotLight(0xfff1d6, 0, 55, .5, .55, 1.4);
flashlight.position.set(.18, -.12, 0); flashlight.target.position.set(0, -.08, -1);
camera.add(flashlight); camera.add(flashlight.target);
export const FLASHLIGHT_INTENSITY = 95;

/** Lighting presets a mission can apply on top of its level's own environment. */
export const ENV_PRESETS = {
  day: {},
  night: {
    sky: '#0a121b', fog: [18, 95], hemi: [0x3a4d66, 0x0b0e12, .3], exposure: 1.15,
    sun: { color: 0x9fb6ff, intensity: .16, pos: [35, 60, -45] }, dark: true, sightScale: .55,
  },
  // Below ground: no sky or sun; level lights and the flashlight do the work.
  underground: {
    // Tuned by measurement: unlit rooms ~8/255 (shapes just visible), lit junction pools ~45, and the
    // flashlight adds +40-50, so it matters (the night yard in mission 02 sits at ~15).
    sky: '#06090b', fog: [10, 48], hemi: [0x9aaab6, 0x5a6268, .1], exposure: 1.2,
    sun: { color: 0x000000, intensity: 0, pos: [0, 60, 0] }, dark: true, sightScale: .6,
  },
  snow: {
    sky: '#c9d6e0', fog: [35, 170], hemi: [0xe6eef5, 0x9aa6ae, 1.8], exposure: 1,
    sun: { color: 0xdfe8f2, intensity: 1.3, pos: [-40, 50, 30] }, sightScale: .85,
  },
  dusk: {
    sky: '#d9a98a', fog: [70, 240], hemi: [0xf0cdb2, 0x4a4038, 1.25], exposure: 1,
    sun: { color: 0xffb27a, intensity: 2.3, pos: [-70, 26, -45] }, sightScale: .9,
  },
  storm: {
    sky: '#3c4750', fog: [30, 140], hemi: [0xa4b3bf, 0x4a4e4f, 1.9], exposure: 1.1,
    sun: { color: 0xd6e0e8, intensity: 1.25, pos: [-35, 70, -45] }, sightScale: .8,
  },
};

// The weapon is rendered in a separate scene, so its near plane never clips through the world.
export const weaponScene = new THREE.Scene();
export const viewCamera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .01, 5);
const gunHemi = new THREE.HemisphereLight(0xcfe2ef, 0x69716b, 1.7); weaponScene.add(gunHemi);
const gunLight = new THREE.DirectionalLight(0xffe8c5, 2); gunLight.position.set(-2, 4, 3); weaponScene.add(gunLight);
weaponScene.environment = studioEnvironment(renderer);
/** How brightly the held weapon is lit (0..1), from the mission's light. The viewmodel adds the flashlight. */
export const view = { light: 1 };
/** Lights the weapon scene: k scales its lights, and each material's reflections (userData.env). */
export function setViewLight(k, materials) {
  gunHemi.intensity = 1.7 * k; gunLight.intensity = 2 * k;
  for (const m of materials) m.envMapIntensity = (m.userData.env ?? 1) * k;
}

let ibl = true, lastEnv = null, skyRT = null;
const lum = (hex, k) => { const c = new THREE.Color(hex); return (c.r * .2126 + c.g * .7152 + c.b * .0722) * k; };
const DAY_LUM = lum(0xc5daee, 1.9) + lum(0xffd6a0, 2.8) * .35;

/** Applies a level's sky, fog, light and shadow settings. */
export function applyEnvironment(env) {
  renderer.toneMappingExposure = env.exposure ?? 1.05;
  scene.background = new THREE.Color(env.sky);
  scene.fog = new THREE.Fog(env.sky, env.fog[0], env.fog[1]);
  lastEnv = env;
  hemi.color.set(env.hemi?.[0] ?? 0xc5daee); hemi.groundColor.set(env.hemi?.[1] ?? 0x555b4c); hemi.intensity = (env.hemi?.[2] ?? 1.9) * (ibl ? 1 - SKY_SHARE : 1);
  // Reflections: part of the hemisphere light moves into a sky map built from the same colours.
  skyRT?.dispose(); skyRT = ibl ? skyEnvironment(renderer, env) : null; scene.environment = skyRT?.texture ?? null;
  const l = lum(env.hemi?.[0] ?? 0xc5daee, env.hemi?.[2] ?? 1.9) + lum(env.sun?.color ?? 0xffd6a0, env.sun?.intensity ?? 2.8) * .35;
  view.light = THREE.MathUtils.clamp(Math.sqrt(l / DAY_LUM), .3, 1);
  sun.color.set(env.sun?.color ?? 0xffd6a0); sun.intensity = env.sun?.intensity ?? 2.8;
  sun.position.set(...(env.sun?.pos ?? [-48, 53, 30])); sun.target.position.set(0, 0, 0);
  const s = env.shadowExtent ?? 83;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: env.shadowFar ?? 210 });
  sun.shadow.camera.updateProjectionMatrix();
}

// Pixel-ratio cap per preset, times a resolution scale (0.6..1) that the frame-rate safety net in
// src/game/graphics.js lowers when frames run slow.
const PIXEL_CAP = { low: 1, medium: coarse ? 1.15 : 1.35, high: 1.75 };
let preset = 'medium', resScale = 1;
const applyPixelRatio = () => renderer.setPixelRatio(Math.min(devicePixelRatio, PIXEL_CAP[preset]) * resScale);
export function setRenderScale(f) { if (f === resScale) return; resScale = f; applyPixelRatio(); }

export function setQuality(v) {
  // Low quality skips the reflection maps (the hemisphere light takes back their share).
  const want = v !== 'low'; if (want !== ibl) { ibl = want; if (lastEnv) applyEnvironment(lastEnv); }
  preset = v; applyPixelRatio();
  renderer.shadowMap.enabled = v !== 'low';
  sun.shadow.mapSize.set(v === 'high' ? 2048 : 1024, v === 'high' ? 2048 : 1024);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.needsUpdate = true;
}

export function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = viewCamera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); viewCamera.updateProjectionMatrix();
}

renderer.info.autoReset = false;   // renderer.info then totals the whole frame (shadows, world, weapon)
export function renderFrame(withWeapon) {
  renderer.info.reset(); renderer.clear(); renderer.render(scene, camera);
  if (withWeapon) { renderer.clearDepth(); renderer.render(weaponScene, viewCamera); }
}
