// Campaign progress saved in this browser: which missions are unlocked and best times.
// Storage can be unavailable (private windows, blocked site data), so every access is guarded
// and the game works without it.
const KEY = 'riverbend.progress.v1';

// DEV: every mission is selectable for playtesting. Set to false to restore normal unlocking.
// It only changes what the mission list shows; saved progress is untouched. The autotest ignores it
// so it still checks the real unlock flow.
const DEV_UNLOCK_ALL = false;
const AUTOTEST = typeof location !== 'undefined' && new URLSearchParams(location.search).has('autotest');

function load() {
  try { return { unlocked: 1, best: {}, medals: {}, logs: [], ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; }
  catch { return { unlocked: 1, best: {}, medals: {}, logs: [] }; }
}
let progress = load();

function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* not persisted */ } }

/** Special Ops open once the whole campaign (20 missions) is done. */
export const specialUnlocked = () => unlockedCount() > 20;
export const unlockedCount = () => DEV_UNLOCK_ALL && !AUTOTEST ? Infinity : progress.unlocked;
export const bestTime = id => progress.best[id]?.time ?? null;

export const medalsFor = id => progress.medals?.[id] ?? [];
/** Real campaign progress (ignores DEV_UNLOCK_ALL): missions completed, and where to continue. */
export const campaignDone = () => Math.min(20, progress.unlocked - 1);
export const continueIndex = () => Math.min(19, progress.unlocked - 1);
export const medalCount = () => Object.values(progress.medals ?? {}).reduce((n, l) => n + l.length, 0);

/** LODESTAR log fragments found (mission ids). */
export const logsFound = () => progress.logs ?? [];
export function recordLog(id) { progress.logs ??= []; if (progress.logs.includes(id)) return false; progress.logs.push(id); save(); return true; }

/** Records a win; returns the medals that are new for this mission. */
export function recordWin(index, missionId, time, medals = []) {
  progress.medals ??= {};
  const had = progress.medals[missionId] ?? [], fresh = medals.filter(m => !had.includes(m));
  progress.medals[missionId] = [...had, ...fresh];
  if (index < 20) progress.unlocked = Math.max(progress.unlocked, index + 2);   // campaign missions unlock the next; Special Ops don't
  const prev = progress.best[missionId]?.time;
  if (prev === undefined || time < prev) progress.best[missionId] = { time };
  save();
  return fresh;
}

/** For testing: forget all progress (saved and in memory). */
export function resetProgress() { progress = { unlocked: 1, best: {}, medals: {}, logs: [] }; save(); }

/** For testing and for a future "unlock all" option. */
export function unlockAll(n) { progress.unlocked = Math.max(progress.unlocked, n); save(); }
