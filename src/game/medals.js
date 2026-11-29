// Mission medals, awarded on a win and kept in campaign progress:
//   Swift      finish under the mission's par time
//   Marksman   hit accuracy of 50% or better (at least 20 shots fired)
//   Untouched  take less than 100 damage over the mission
//   Hardened   complete it on Lineman difficulty
// Par times (phase 4e) come from tools/par_times.py: an autopilot plays each mission at walking
// pace on the best route (all scripted waits, timers and escorts included), plus a fight allowance
// for every machine it had to deal with outside timed phases, times 1.5, rounded up to 15 s.
// So Swift takes a clean, purposeful run: usually a replay, once you know the route.
import { G } from './state.js';

export const MEDALS = [
  { id: 'swift', label: 'Swift', hint: p => 'Under ' + Math.floor(p / 60) + ':' + String(p % 60).padStart(2, '0') },
  { id: 'marksman', label: 'Marksman', hint: () => '50%+ accuracy' },
  { id: 'untouched', label: 'Untouched', hint: () => 'Under 100 damage taken' },
  { id: 'hardened', label: 'Hardened', hint: () => 'Win on Lineman' },
];
export const PAR = {
  m01: 90, m02: 210, m03: 255, m04: 405, m05: 375, m06: 210, m07: 270, m08: 195, m09: 240, m10: 270,
  m11: 225, m12: 210, m13: 195, m14: 225, m15: 150, m16: 270, m17: 195, m18: 165, m19: 285, m20: 255,
};
export const parFor = m => m.par ?? PAR[m.id] ?? 480;

/** Medals earned by player p for the mission just won. */
export function earnedMedals(p = G.local) {
  const s = p.stats, out = [];
  if (G.elapsed <= parFor(G.mission)) out.push('swift');
  if (s.shots >= 20 && s.hits / s.shots >= .5) out.push('marksman');
  if (s.damage < 100) out.push('untouched');
  if (G.difficulty === 'lineman') out.push('hardened');
  return out;
}
