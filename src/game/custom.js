// Custom missions: players write a mission as JSON (docs/CUSTOM_MISSIONS.md, sample in
// docs/custom-missions/) and import it from Special Ops > Custom. It's checked against the game's
// levels, environments, weapons, prop and enemy types, objective types, event verbs and trigger
// conditions; problems come back as readable errors. Valid missions are saved in this browser and
// added to the mission list. In co-op the host sends the mission to clients with the briefing.
import { LEVELS } from '../levels/index.js';
import { ENEMY_TYPES } from './bots.js';
import { WEAPONS } from './weapons.js';
import { ENV_PRESETS } from '../engine/render.js';
import { ALL, SPECIAL } from '../missions/index.js';
import { eventNames, conditionNames } from './mission.js';
import { propTypeNames } from './props.js';

const KEY = 'riverbend.custom';
const OBJECTIVES = ['interact', 'collect', 'destroy', 'reach', 'hold', 'survive', 'kill', 'eliminate'];
// Props that work on their own (no mission-specific systems behind them).
const PROPS = ['terminal', 'extraction', 'survivor', 'panel', 'floodlight', 'generator', 'barricade', 'door', 'marker', 'beacon', 'payphone', 'drive', 'relay', 'camera', 'keypanel', 'cable'];
// Event verbs and trigger conditions that work without mission-specific systems (stealth,
// switching, escorts, the grid meter...). Checked against the game's own tables too.
const EVENTS = ['say', 'radio', 'feed', 'noise', 'investigate', 'propStyle', 'spawn', 'checkpoint', 'giveTurrets', 'clearEnemies', 'wait', 'win', 'fail'];
const CONDITIONS = ['time', 'enter', 'near', 'hold', 'collected', 'destroyed', 'enemyHp', 'enemiesLeft', 'style', 'propHp'];
const MAX = { props: 60, enemies: 40, objectives: 12, triggers: 30, events: 40, text: 600 };

const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'mission';
const str = (v, max = 120) => typeof v === 'string' && v.length > 0 && v.length <= max;
const num = v => typeof v === 'number' && Number.isFinite(v);

/** Parses and checks a mission's JSON text. Returns { mission } or { errors: [...] }. */
export function checkCustom(text) {
  let raw;
  try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { errors: ['Not valid JSON: ' + e.message] }; }
  const errors = [], err = (path, msg) => errors.push(path + ': ' + msg);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { errors: ['The file must contain one JSON object (a mission).'] };
  if (!str(raw.title, 40)) err('title', 'needs a title (1-40 characters)');
  const level = LEVELS[raw.level];
  if (!level) err('level', 'unknown level "' + raw.level + '". Use one of: ' + Object.keys(LEVELS).join(', '));
  const env = raw.environment ?? 'day';
  if (!ENV_PRESETS[env]) err('environment', 'unknown "' + env + '". Use one of: ' + Object.keys(ENV_PRESETS).join(', '));
  const b = level?.bounds ?? { x: 999, z: 999 };
  const point = (path, p, allowYaw = false) => {
    if (!Array.isArray(p) || p.length < 2 || p.length > (allowYaw ? 3 : 2) || !p.every(num)) return err(path, 'needs [x, z]' + (allowYaw ? ' or [x, z, yaw]' : '') + ' numbers'), false;
    if (Math.abs(p[0]) > b.x || Math.abs(p[1]) > b.z) return err(path, 'is outside the level (±' + b.x + ', ±' + b.z + ')'), false;
    return true;
  };
  // Spawns, loadout, pickups.
  if (!Array.isArray(raw.spawns) || !raw.spawns.length || raw.spawns.length > 4) err('spawns', 'needs 1-4 spawn points [x, z, yaw]');
  else raw.spawns.forEach((s, i) => point('spawns[' + i + ']', s, true));
  const loadout = raw.loadout ?? ['rifle', 'pistol'];
  if (!Array.isArray(loadout) || !loadout.length || loadout.length > 3 || new Set(loadout).size !== loadout.length || !loadout.every(w => WEAPONS[w]))
    err('loadout', '1-3 different guns from: ' + Object.keys(WEAPONS).join(', '));
  (raw.pickups ?? []).forEach((k, i) => { if (!Array.isArray(k) || k.length !== 3 || !['ammo', 'med'].includes(k[2])) err('pickups[' + i + ']', 'needs [x, z, "ammo" | "med"]'); else point('pickups[' + i + ']', k.slice(0, 2)); });
  // Props.
  const props = raw.props ?? [], ids = new Set(), known = propTypeNames();
  if (!Array.isArray(props) || props.length > MAX.props) err('props', 'up to ' + MAX.props + ' props');
  else props.forEach((q, i) => {
    const path = 'props[' + i + ']';
    if (!q || !str(q.id, 32)) return err(path + '.id', 'needs a unique id');
    if (ids.has(q.id)) err(path + '.id', 'duplicate id "' + q.id + '"');
    ids.add(q.id);
    if (!PROPS.includes(q.type) || !known.includes(q.type)) err(path + '.type', 'unsupported "' + q.type + '". Use one of: ' + PROPS.join(', '));
    point(path + '.at', q.at);
  });
  // Enemies (bosses need their own arenas, so they're left out).
  const tags = new Set();
  const enemy = (path, e) => {
    const T = ENEMY_TYPES[e?.type];
    if (!T || T.boss) return err(path + '.type', 'unknown or unsupported "' + e?.type + '". Use one of: ' + Object.keys(ENEMY_TYPES).filter(k => !ENEMY_TYPES[k].boss).join(', '));
    point(path + '.at', e.at);
    if (e.patrol !== undefined) point(path + '.patrol', e.patrol);
    if (e.tag !== undefined) { if (!str(e.tag, 24)) err(path + '.tag', 'must be a short string'); else tags.add(e.tag); }
  };
  if (!Array.isArray(raw.enemies ?? []) || (raw.enemies ?? []).length > MAX.enemies) err('enemies', 'up to ' + MAX.enemies + ' machines');
  else (raw.enemies ?? []).forEach((e, i) => enemy('enemies[' + i + ']', e));
  // Event lists (also checks waves).
  const verbs = EVENTS.filter(v => v === 'wait' || eventNames().includes(v)), target = (path, t) => typeof t === 'string' ? (ids.has(t) || err(path, 'no prop "' + t + '"')) : point(path, t);
  const events = (path, list) => {
    if (list === undefined) return;
    if (!Array.isArray(list) || list.length > MAX.events) return err(path, 'must be a list of up to ' + MAX.events + ' events');
    list.forEach((ev, i) => {
      const p = path + '[' + i + ']';
      if (!ev || !verbs.includes(ev.do)) return err(p + '.do', 'unknown event "' + ev?.do + '". Use one of: ' + verbs.join(', '));
      if (['say', 'radio', 'feed'].includes(ev.do) && !str(ev.text, MAX.text)) err(p + '.text', 'needs text');
      if (ev.do === 'wait' && !(num(ev.time) && ev.time >= 0 && ev.time <= 600)) err(p + '.time', 'needs seconds (0-600)');
      if (ev.do === 'propStyle' && !ids.has(ev.prop)) err(p + '.prop', 'no prop "' + ev.prop + '"');
      if (ev.do === 'spawn') { if (!Array.isArray(ev.enemies) || !ev.enemies.length || ev.enemies.length > 12) err(p + '.enemies', 'needs 1-12 machines'); else ev.enemies.forEach((e, k) => enemy(p + '.enemies[' + k + ']', e)); if (ev.alert !== undefined) target(p + '.alert', ev.alert); }
      if (['noise', 'investigate'].includes(ev.do)) target(p + '.at', ev.at);
    });
  };
  events('onStart', raw.onStart);
  // Objectives.
  const objs = raw.objectives;
  if (!Array.isArray(objs) || !objs.length || objs.length > MAX.objectives) err('objectives', 'needs 1-' + MAX.objectives + ' objectives');
  else objs.forEach((o, i) => {
    const path = 'objectives[' + i + ']', type = o?.type ?? 'interact';
    if (!OBJECTIVES.includes(type)) return err(path + '.type', 'unsupported "' + type + '". Use one of: ' + OBJECTIVES.join(', '));
    if (!str(o.name, 60)) err(path + '.name', 'needs a name (shown on the HUD)');
    if (type === 'interact' || type === 'hold' || type === 'reach') target(path + '.target', o.target);
    if (type === 'interact' && !(num(o.time) && o.time > 0 && o.time <= 30)) err(path + '.time', 'needs a hold time in seconds (0-30)');
    if (type === 'collect' || type === 'destroy') { if (!Array.isArray(o.targets) || !o.targets.length) err(path + '.targets', 'needs a list of prop ids'); else o.targets.forEach((t, k) => ids.has(t) || err(path + '.targets[' + k + ']', 'no prop "' + t + '"')); }
    if (type === 'collect' && !(num(o.time) && o.time > 0 && o.time <= 30)) err(path + '.time', 'needs a hold time in seconds (0-30)');
    if ((type === 'hold' || type === 'survive') && !(num(o.time) && o.time > 0 && o.time <= 900)) err(path + '.time', 'needs seconds (0-900)');
    if (type === 'kill' && !str(o.tag, 24)) err(path + '.tag', 'needs the tag of the machines to destroy');
    if (o.timeLimit !== undefined && !(num(o.timeLimit) && o.timeLimit > 0 && o.timeLimit <= 1800)) err(path + '.timeLimit', 'must be seconds (up to 1800)');
    events(path + '.onStart', o.onStart); events(path + '.onComplete', o.onComplete); events(path + '.onTimeout', o.onTimeout);
  });
  if (Array.isArray(objs)) objs.forEach((o, i) => { if (o?.type === 'kill' && o.tag && !tags.has(o.tag)) err('objectives[' + i + '].tag', 'no machine has tag "' + o.tag + '"'); });
  // Triggers.
  const conds = CONDITIONS.filter(c => conditionNames().includes(c)), trig = raw.triggers ?? [];
  if (!Array.isArray(trig) || trig.length > MAX.triggers) err('triggers', 'up to ' + MAX.triggers + ' triggers');
  else trig.forEach((t, i) => {
    const path = 'triggers[' + i + ']';
    if (!str(t?.id, 32)) err(path + '.id', 'needs an id');
    const keys = Object.keys(t?.when ?? {});
    if (!keys.length) err(path + '.when', 'needs a condition: ' + conds.join(', '));
    for (const k of keys) if (!conds.includes(k)) err(path + '.when.' + k, 'unknown condition. Use: ' + conds.join(', '));
    events(path + '.do', t?.do);
  });
  for (const k of ['description', 'briefing', 'tip', 'success', 'failure']) if (raw[k] !== undefined && !str(raw[k], MAX.text)) err(k, 'must be text (up to ' + MAX.text + ' characters)');
  if (raw.par !== undefined && !(num(raw.par) && raw.par >= 30 && raw.par <= 3600)) err('par', 'must be seconds (30-3600)');
  if (errors.length) return { errors };

  const title = raw.title.trim();
  return { mission: {
    id: 'cu-' + slug(title), special: 'custom', custom: true, source: JSON.stringify(raw),
    number: 'CU', codename: title.toUpperCase(), title, level: raw.level, environment: env,
    loadout, smokes: raw.smokes | 0, emps: raw.emps | 0, turrets: raw.turrets | 0, par: raw.par ?? 600,
    briefing: { eyebrow: 'Custom mission' + (raw.author ? ' · by ' + String(raw.author).slice(0, 30) : ''), title: title.toUpperCase(), lede: raw.description ?? '', body: raw.briefing ?? '', stages: [], tip: raw.tip ?? '', deploy: 'Deploy' },
    success: { eyebrow: 'Custom mission complete', title: 'MISSION<br><span>COMPLETE.</span>', text: raw.success ?? 'Well done.' },
    failure: { eyebrow: 'Custom mission failed / retry available', title: 'MISSION<br><span>FAILED.</span>', text: raw.failure ?? 'Try again.' },
    spawns: raw.spawns, props: props.map(q => ({ ...q })), pickups: raw.pickups ?? [], enemies: raw.enemies ?? [],
    onStart: raw.onStart ?? [], objectives: objs, triggers: raw.triggers ?? [],
  } };
}

function stored() { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* not persisted */ } }

/** Adds (or replaces) a checked mission in the mission lists; returns it. persist: save it in this browser. */
export function registerCustom(text, persist = true) {
  const r = checkCustom(text); if (r.errors) return r;
  const m = r.mission, old = ALL.findIndex(x => x.id === m.id);
  if (old >= 0) { ALL[old] = m; SPECIAL[SPECIAL.findIndex(x => x.id === m.id)] = m; } else { ALL.push(m); SPECIAL.push(m); }
  if (persist) { const list = stored().filter(s => { try { return 'cu-' + slug(JSON.parse(s).title) !== m.id; } catch { return false; } }); list.push(m.source); save(list); }
  return r;
}
export function removeCustom(id) {
  save(stored().filter(s => { try { return 'cu-' + slug(JSON.parse(s).title) !== id; } catch { return false; } }));
  const i = SPECIAL.findIndex(x => x.id === id); if (i >= 0) SPECIAL.splice(i, 1);
  // ALL keeps its entry so mission indices stay stable this session.
}
/** Loads the missions saved in this browser (at startup). */
export function loadStoredCustom() { for (const s of stored()) registerCustom(s, false); }
