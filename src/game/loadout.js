// Loadout choice on the briefing screen. Each mission has as many gun slots as its default
// loadout; each slot takes any gun the player has unlocked (one that appears in a mission they
// have reached). A gun a mission introduces stays fixed in its slot there, since the mission is
// built around it (the P12-S in 15, the LR-40 in 16...). Throwables stay as each mission sets them.
// Choices are saved per mission in this browser. In co-op each player picks their own: clients
// send theirs to the host (net.js), which checks it before using it.
import { CAMPAIGN } from '../missions/index.js';
import { WEAPONS, DEFAULT_LOADOUT } from './weapons.js';
import { unlockedCount } from './progress.js';

const KEY = 'riverbend.loadouts';
const defaultOf = m => m.loadout ?? DEFAULT_LOADOUT;

// The first mission each gun appears in: that's where it unlocks. Built on first use, since the
// modules this one imports may still be loading when it's evaluated.
let firstUse = null, ORDER = null;
function table() {
  if (firstUse) return;
  firstUse = {};
  CAMPAIGN.forEach((m, i) => defaultOf(m).forEach(w => { firstUse[w] ??= i; }));
  ORDER = Object.keys(firstUse).sort((a, b) => firstUse[a] - firstUse[b]);
}

function read() { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } }
function write(all) { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* not persisted */ } }

/** Guns available when briefing mission index mi: every gun from the missions reached so far. */
export function unlockedGuns(mi) {
  table();
  const reach = Math.max(mi, Math.min(unlockedCount(), CAMPAIGN.length) - 1);
  return ORDER.filter(w => firstUse[w] <= reach);
}

/** Slot indices that are fixed in mission m (guns it introduces). */
export function fixedSlots(m) {
  table();
  const mi = CAMPAIGN.indexOf(m);
  return defaultOf(m).map((w, i) => firstUse[w] === mi ? i : -1).filter(i => i >= 0);
}

/** Is list a legal loadout for mission m? (allowed: the guns a player may use there) */
export function validLoadout(m, list, allowed = Object.keys(WEAPONS)) {
  const def = defaultOf(m);
  return Array.isArray(list) && list.length === def.length && new Set(list).size === list.length
    && list.every(w => WEAPONS[w] && w !== 'grenade' && allowed.includes(w))
    && fixedSlots(m).every(i => list[i] === def[i]);
}

/** The local player's loadout for mission m: their saved choice if it's still valid, else the default. */
export function chosenLoadout(m) {
  const saved = read()[m.id];
  return validLoadout(m, saved, unlockedGuns(CAMPAIGN.indexOf(m))) ? [...saved] : [...defaultOf(m)];
}

/** Cycles slot `slot` of mission m to the next unlocked gun not in another slot. Returns the new loadout. */
export function cycleSlot(m, slot, dir = 1) {
  const list = chosenLoadout(m);
  if (fixedSlots(m).includes(slot)) return list;
  const pool = unlockedGuns(CAMPAIGN.indexOf(m)), start = Math.max(0, pool.indexOf(list[slot]));
  for (let k = 1; k <= pool.length; k++) {
    const w = pool[(start + dir * k + pool.length * k) % pool.length];
    if (w === list[slot] || !list.includes(w)) { list[slot] = w; break; }
  }
  const all = read(); all[m.id] = list; write(all);
  return list;
}

/** Resets mission m to its default loadout. */
export function resetLoadout(m) { const all = read(); delete all[m.id]; write(all); return [...defaultOf(m)]; }

/** The loadout player p uses in mission m (host side: a client's own choice if it checks out). */
export function loadoutFor(p, m) {
  if (p.local) return chosenLoadout(m);
  return validLoadout(m, p.netLoadout) ? [...p.netLoadout] : [...defaultOf(m)];
}
