// LODESTAR log fragments: one optional pickup per mission (positions and text in
// src/missions/logs.js). Hold E at the glowing shard to play the log over the radio; it's saved in
// campaign progress, and found ones can be replayed in the field or reread from the Logs menu.
// In co-op the host runs the pickup and every player gets the log.
import { G } from './state.js';
import { LOGS } from '../missions/logs.js';
import { CAMPAIGN } from '../missions/index.js';
import { recordLog, logsFound } from './progress.js';
import { radio, feed } from '../ui/hud.js';
import { fxAll } from '../net/net.js';

export const LOG_COUNT = CAMPAIGN.filter(m => LOGS[m.id]).length;
export const logNumber = id => CAMPAIGN.findIndex(m => m.id === id) + 1;
export const logTitle = id => 'LODESTAR log ' + String(logNumber(id)).padStart(2, '0') + '/' + LOG_COUNT + ' · ' + LOGS[id].stamp;

/** The prop def for mission m's log, if it has one (added to the mission's props). */
export function logProp(m) {
  const L = LOGS[m.id];
  return L ? [{ id: 'logFragment', type: 'logfragment', at: L.at, style: logsFound().includes(m.id) ? 'found' : 'new' }] : [];
}

/** Host/solo: player p recovered (or replays) this mission's log. */
export function collectLog(p) {
  const id = G.mission.id, prop = G.props.logFragment; if (!prop) return;
  radio(logTitle(id), LOGS[id].text, 10);
  if (prop.style !== 'found') {
    prop.setStyle('found');
    recordLog(id);
    feed((p.local ? 'You' : p.name) + ' recovered a LODESTAR log (' + logsFound().length + '/' + LOG_COUNT + ')');
  }
  fxAll({ t: 'log', id });
}

/** Client: the host says this mission's log was recovered. */
export function applyLog(id) { recordLog(id); }
