// Full-screen menu states: briefing, mission select, co-op lobby, pause, and the scorecard.
import { $ } from '../engine/dom.js';
import { G } from '../game/state.js';
import { timeText, resetHUD } from './hud.js';
import { CAMPAIGN, SPECIAL, ALL } from '../missions/index.js';
import { unlockedCount, bestTime, medalsFor } from '../game/progress.js';
import { DIFFICULTIES, diff, setDifficulty } from '../game/difficulty.js';
import { MEDALS, parFor } from '../game/medals.js';
import { deploy, resume, restart, retry, selectMission, nextMission, hasNextMission } from '../game/flow.js';
import { net, isHost, isClient, inCoop, hostGame, joinGame, leave, onNetChange, broadcastBrief, sendLoadout } from '../net/net.js';
import { chosenLoadout, cycleSlot, fixedSlots, unlockedGuns } from '../game/loadout.js';
import { LOGS } from '../missions/logs.js';
import { LOG_COUNT, logTitle } from '../game/logs.js';
import { logsFound, specialUnlocked, campaignDone, continueIndex, medalCount } from '../game/progress.js';
import { registerCustom, removeCustom } from '../game/custom.js';
import { WEAPONS } from '../game/weapons.js';

const transportKind = new URLSearchParams(location.search).get('net') === 'local' ? 'local' : 'peer';
let lastMenu = null;   // re-render function for the current menu state
let view = 'main';     // which screen the menu shows: main, briefing, pause, finish
export const menuView = () => view;

function showScreen() {
  document.body.classList.remove('playing');
  $('screen').classList.remove('hidden');
  $('tapResume').style.display = 'none';
  $('missionList').classList.add('hidden');
}

/** Renders the menu's action buttons. The first primary button gets id="startBtn". */
function buttons(list) {
  const box = $('menuButtons'); box.innerHTML = '';
  let primaryDone = false;
  for (const b of list.filter(Boolean)) {
    const el = document.createElement('button');
    el.textContent = b.label;
    if (b.primary) { el.classList.add('primary'); if (!primaryDone) { el.id = 'startBtn'; primaryDone = true; } }
    if (b.id) el.id = b.id;
    if (b.disabled) el.disabled = true;
    el.onclick = b.onClick;
    box.append(el);
  }
}

const missionsButton = () => !isClient() && { label: 'Missions', id: 'missionsBtn', onClick: () => toggleMissionList() };
const specialButton = () => !isClient() && specialUnlocked() && { label: 'Special Ops', id: 'specialBtn', onClick: () => toggleSpecial() };
// Special Ops: Operations (solo or co-op) and Squad Ops (co-op only), unlocked after the campaign.
function toggleSpecial() {
  const list = $('missionList');
  $('coopPanel').classList.add('hidden');
  if (!list.classList.contains('hidden') && list.dataset.view === 'special') { list.classList.add('hidden'); $('briefing').classList.toggle('hidden', G.status !== 'briefing'); return; }
  list.dataset.view = 'special'; list.innerHTML = '';
  const section = (title, note, kind) => {
    const head = document.createElement('div'); head.className = 'list-head'; head.innerHTML = '<strong>' + title + '</strong>' + note; list.append(head);
    const ms = SPECIAL.filter(m => m.special === kind);
    if (!ms.length) { const none = document.createElement('div'); none.className = 'list-note'; none.textContent = kind === 'custom' ? 'No custom missions yet. Import a mission file below.' : 'Coming soon.'; list.append(none); }
    for (const m of ms) {
      const i = ALL.indexOf(m), best = bestTime(m.id), el = document.createElement('button');
      el.className = 'mission-card' + (i === G.missionIndex ? ' current' : ''); el.dataset.mission = m.id;
      el.innerHTML = '<strong>' + m.number + ' / ' + m.codename + '</strong>' + m.title
        + '<small>' + (best !== null ? 'Best ' + timeText(best) : kind === 'squad' ? 'Co-op · 2+ players' : 'Not completed') + '</small>'
        + '<small class="pips">' + MEDALS.map(d => medalsFor(m.id).includes(d.id) ? '◆' : '◇').join('') + '</small>';
      el.onclick = () => selectMission(i);
      if (kind === 'custom') {
        const del = document.createElement('span'); del.className = 'card-del'; del.textContent = '✕'; del.title = 'Remove this custom mission';
        del.onclick = e => { e.stopPropagation(); removeCustom(m.id); list.classList.add('hidden'); toggleSpecial(); };
        el.append(del);
      }
      list.append(el);
    }
  };
  section('OPERATIONS', ' · solo or co-op', 'ops');
  section('SQUAD OPS', ' · co-op only, 2–4 players', 'squad');
  section('CUSTOM', ' · imported mission files (docs/CUSTOM_MISSIONS.md)', 'custom');
  // Import: pick a .json file; errors are listed under the button.
  const row = document.createElement('div'); row.className = 'custom-row';
  row.innerHTML = '<button id="importBtn">Import mission file</button><a href="docs/custom-missions/sample_mission.json" download>Sample mission</a><input id="importFile" type="file" accept=".json,application/json" hidden><div id="importErrors" class="import-errors"></div>';
  list.append(row);
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = importCustomText(await f.text());
    if (!r.errors) { list.classList.add('hidden'); toggleSpecial(); }
  };
  list.classList.remove('hidden'); $('briefing').classList.add('hidden'); $('scorecard').classList.add('hidden');
}
/** Imports a custom mission from JSON text: lists errors under the import button, or adds it. */
export function importCustomText(text) {
  const r = registerCustom(text), box = $('importErrors');
  if (box) box.innerHTML = r.errors ? '<strong>That mission has problems:</strong><ul>' + r.errors.slice(0, 12).map(e => '<li>' + e.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]) + '</li>').join('') + '</ul>' + (r.errors.length > 12 ? '…and ' + (r.errors.length - 12) + ' more' : '') : '';
  return r;
}
const logsButton = () => !isClient() && logsFound().length > 0 && { label: 'Logs (' + logsFound().length + '/' + LOG_COUNT + ')', id: 'logsBtn', onClick: () => toggleLogs() };
// The Logs panel: every LODESTAR log found so far, in mission order.
function toggleLogs() {
  const list = $('missionList');
  $('coopPanel').classList.add('hidden');
  if (!list.classList.contains('hidden') && list.dataset.view === 'logs') { list.classList.add('hidden'); $('briefing').classList.toggle('hidden', G.status !== 'briefing'); return; }
  list.dataset.view = 'logs'; list.innerHTML = '';
  const found = logsFound();
  for (const m of CAMPAIGN) {
    if (!LOGS[m.id]) continue;
    const el = document.createElement('div'); el.className = 'log-card' + (found.includes(m.id) ? '' : ' missing');
    el.innerHTML = found.includes(m.id) ? '<strong>' + logTitle(m.id) + '</strong>' + LOGS[m.id].text : '<strong>' + m.number + ' / ' + m.codename + '</strong>Not found yet';
    list.append(el);
  }
  list.classList.remove('hidden'); $('briefing').classList.add('hidden'); $('scorecard').classList.add('hidden');
}
const coopButton = () => ({ label: inCoop() ? 'Co-op room' + (net.roster.length ? ' (' + net.roster.length + ')' : '') : 'Co-op', id: 'coopBtn', onClick: () => toggleCoop() });
// Difficulty: a three-way selector on the briefing. The host (or solo player) picks; clients see
// the host's choice, locked.
function difficultyPicker() {
  return '<div class="difficulty" role="radiogroup" aria-label="Difficulty">' + Object.entries(DIFFICULTIES).map(([k, d]) =>
    '<button role="radio" data-difficulty="' + k + '" aria-checked="' + (G.difficulty === k) + '"' + (isClient() ? ' disabled' : '') + (G.difficulty === k ? ' class="on"' : '') + '>' + d.label + '</button>').join('')
    + '</div><p class="difficulty-note">' + diff().note + '</p>';
}
function bindDifficulty() {
  for (const el of document.querySelectorAll('[data-difficulty]')) el.onclick = () => { setDifficulty(el.dataset.difficulty); if (isHost()) broadcastBrief(); showBriefing(G.mission); };
}
// Loadout: one button per gun slot; clicking cycles it through the unlocked guns (right-click
// goes back). Guns the mission introduces are fixed (NEW). Everyone picks their own in co-op.
function loadoutPicker(m) {
  const list = chosenLoadout(m), fixed = fixedSlots(m), pool = unlockedGuns(CAMPAIGN.indexOf(m)), spare = pool.length > list.length;
  return '<div class="loadout" aria-label="Loadout"><span class="loadout-label">LOADOUT</span>' + list.map((w, i) =>
    '<button data-slot="' + i + '"' + (fixed.includes(i) || !spare ? ' disabled' : '') + ' title="' + WEAPONS[w].name + '">' + (i + 1) + ' ' + WEAPONS[w].short.toUpperCase()
    + (fixed.includes(i) ? ' <em>NEW</em>' : spare ? ' <em>▸</em>' : '') + '</button>').join('') + '</div>';
}
function bindLoadout(m) {
  for (const el of document.querySelectorAll('[data-slot]')) {
    const go = dir => { cycleSlot(m, +el.dataset.slot, dir); if (isClient()) sendLoadout(chosenLoadout(m)); showBriefing(m); };
    el.onclick = () => go(1);
    el.oncontextmenu = e => { e.preventDefault(); go(-1); };
  }
}
/** A row of medal badges: earned ones lit, new ones flagged. */
function medalRow(m, earned, fresh = []) {
  return '<div class="medals">' + MEDALS.map(d => '<div class="medal' + (earned.includes(d.id) ? ' got' : '') + (fresh.includes(d.id) ? ' new' : '') + '"><b>' + d.label + '</b><span>' + d.hint(parFor(m)) + '</span></div>').join('') + '</div>';
}
const waitingButton = { label: 'Waiting for host…', primary: true, disabled: true, id: 'waitBtn' };

// ------------------------------------------------------------------ main menu

/** The main menu: title, campaign progress, and the way into everything else. */
export function showMainMenu() {
  view = 'main';
  showScreen();
  for (const id of ['missionList', 'coopPanel', 'scorecard']) $(id).classList.add('hidden');
  $('menuEyebrow').textContent = 'Calder Valley · field recovery';
  $('menuTitle').innerHTML = 'RIVERBEND<br><span>BLACKSTART.</span>';
  $('menuText').textContent = 'Take the valley\'s power back from LODESTAR, and from whoever is really behind it.';
  const done = campaignDone(), next = CAMPAIGN[continueIndex()];
  $('briefing').innerHTML = '<div class="progress-row"><div><b>' + done + ' / 20</b><span>CAMPAIGN</span></div><div><b>' + medalCount() + ' / 80</b><span>MEDALS</span></div><div><b>' + logsFound().length + ' / ' + LOG_COUNT + '</b><span>LODESTAR LOGS</span></div></div>'
    + (specialUnlocked() ? '<p class="difficulty-note">Special Ops unlocked: Operations, Squad Ops and custom missions.</p>' : '');
  $('briefing').classList.remove('hidden');
  lastMenu = () => buttons([
    isClient() ? waitingButton : { label: done === 0 ? 'Start campaign' : done >= 20 ? 'Campaign complete · replay ' + next.number : 'Continue · ' + next.number + ' ' + next.title, primary: true, id: 'continueBtn', onClick: () => selectMission(continueIndex()) },
    !isClient() && { label: 'Campaign', id: 'missionsBtn', onClick: () => toggleMissionList() },
    specialButton(), logsButton(), coopButton(),
  ]);
  lastMenu();
}
/** Leave whatever's happening (a mission, a scorecard) and go to the main menu. */
export function toMainMenu() {
  if (G.status !== 'briefing' && !isClient()) selectMission(G.missionIndex);   // ends the run; the level stays as the backdrop
  else if (isClient() && G.status !== 'briefing') { G.status = 'briefing'; G.overlay = false; }
  showMainMenu();
}
const mainMenuButton = () => ({ label: '‹ Main menu', id: 'mainMenuBtn', onClick: toMainMenu });

export function showBriefing(m) {
  view = 'briefing';
  const b = m.briefing;
  showScreen();
  $('menuEyebrow').textContent = b.eyebrow;
  $('menuTitle').innerHTML = b.title;
  $('menuText').textContent = b.lede;
  $('briefing').innerHTML = '<p>' + b.body + '</p><div class="stages">'
    + b.stages.map(([head, line1, line2]) => '<div class="stage"><strong>' + head + '</strong>' + line1 + '<br>' + line2 + '</div>').join('')
    + '</div><p>' + b.tip + '</p>'
    + difficultyPicker() + loadoutPicker(m) + medalRow(m, medalsFor(m.id));
  bindDifficulty(); bindLoadout(m);
  if (isClient()) sendLoadout(chosenLoadout(m));
  if ($('coopPanel').classList.contains('hidden')) $('briefing').classList.remove('hidden');
  $('scorecard').classList.add('hidden');
  lastMenu = () => buttons([
    isClient() ? waitingButton
      : m.special === 'squad' && !(isHost() && net.roster.length >= 2) ? { label: 'Squad Op: host a co-op game (2+ players)', primary: true, disabled: true, id: 'startBtn' }
      : { label: isHost() ? 'Deploy squad (' + net.roster.length + ')' : (b.deploy ?? 'Deploy'), primary: true, onClick: deploy },
    mainMenuButton(), missionsButton(), coopButton(),
  ]);
  lastMenu();
}

function toggleMissionList() {
  const list = $('missionList');
  $('coopPanel').classList.add('hidden');
  if (!list.classList.contains('hidden') && list.dataset.view !== 'logs') { list.classList.add('hidden'); $('briefing').classList.toggle('hidden', G.status !== 'briefing'); return; }
  list.dataset.view = 'missions';
  const unlocked = unlockedCount();
  list.innerHTML = '';
  CAMPAIGN.forEach((m, i) => {
    const el = document.createElement('button'), locked = i >= unlocked, best = bestTime(m.id);
    el.className = 'mission-card' + (locked ? ' locked' : '') + (i === G.missionIndex ? ' current' : '');
    el.dataset.mission = m.id;
    el.innerHTML = '<strong>' + m.number + ' / ' + m.codename + '</strong>' + m.title
      + '<small>' + (locked ? 'Locked · complete the previous mission' : best !== null ? 'Best ' + timeText(best) : 'Not completed') + '</small>'
      + (locked ? '' : '<small class="pips">' + MEDALS.map(d => medalsFor(m.id).includes(d.id) ? '◆' : '◇').join('') + (LOGS[m.id] ? '<span class="logpip' + (logsFound().includes(m.id) ? ' got' : '') + '" title="LODESTAR log">' + (logsFound().includes(m.id) ? ' ▣ LOG' : ' ▢ LOG') + '</span>' : '') + '</small>');
    el.disabled = locked;
    el.onclick = () => selectMission(i);
    list.append(el);
  });
  list.classList.remove('hidden');
  $('briefing').classList.add('hidden');
  $('scorecard').classList.add('hidden');
}

// ------------------------------------------------------------------ co-op panel

function storedName() {
  try { return localStorage.getItem('riverbend.name') || ''; } catch { return ''; }
}
function playerName() {
  const n = $('coopName').value.trim().slice(0, 16) || 'Operator';
  try { localStorage.setItem('riverbend.name', n); } catch { /* not persisted */ }
  return n;
}

function toggleCoop(force) {
  const panel = $('coopPanel'), open = force ?? panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  $('missionList').classList.add('hidden');
  $('briefing').classList.toggle('hidden', open || G.status !== 'briefing');
  $('scorecard').classList.toggle('hidden', open || !(G.status === 'won' || G.status === 'lost'));
  renderCoop();
}

function renderCoop() {
  if (!$('coopName').value) $('coopName').value = storedName() || 'Operator-' + Math.floor(Math.random() * 90 + 10);
  $('coopIdle').classList.toggle('hidden', inCoop());
  $('coopRoom').classList.toggle('hidden', !inCoop());
  $('coopName').disabled = inCoop();
  $('roomCode').textContent = net.code ?? '';
  $('roster').innerHTML = net.roster.map(r => '<li><span>' + r.name.replace(/[<&]/g, '') + (r.id === net.myId ? ' (you)' : '') + '</span><small>'
    + (r.id === 0 ? 'host' : r.active ? 'in squad' : 'joins at next checkpoint') + '</small></li>').join('');
  $('coopStatus').textContent = net.status;
}

export function setupCoopPanel() {
  $('hostBtn').onclick = async () => {
    try { await hostGame(playerName(), transportKind); } catch (e) { net.status = 'Could not open a room: ' + e.message; }
    renderCoop(); lastMenu?.();
  };
  $('joinBtn').onclick = async () => {
    const code = $('joinCode').value.trim();
    if (code.length < 5) { net.status = 'Enter the 5-letter room code.'; renderCoop(); return; }
    try { await joinGame(code, playerName(), transportKind); } catch { /* status already set */ }
    renderCoop(); lastMenu?.();
  };
  $('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('leaveBtn').onclick = () => leave();
  onNetChange(() => { renderCoop(); if (G.status !== 'playing' || G.overlay) lastMenu?.(); });
}

// ------------------------------------------------------------------ other states

export function showPlaying() {
  document.body.classList.add('playing');
  $('missionTag').textContent = 'Riverbend / ' + G.mission.codename.toLowerCase();
  $('hud').style.display = 'block';
  $('screen').classList.add('hidden');
  $('coopPanel').classList.add('hidden');
  $('tapResume').style.display = 'none';
  resetHUD();
}

export function showPause() {
  view = 'pause';
  showScreen();
  $('coopPanel').classList.add('hidden');
  $('menuEyebrow').textContent = G.mission.briefing.eyebrow + (inCoop() ? ' / menu' : ' / paused');
  $('menuTitle').innerHTML = inCoop() ? 'SQUAD<br><span>MENU.</span>' : 'HOLDING<br><span>POSITION.</span>';
  $('menuText').textContent = inCoop() ? 'The mission keeps running while this menu is open.' : 'Resume when you are ready.';
  $('briefing').classList.add('hidden');
  $('scorecard').classList.add('hidden');
  lastMenu = () => buttons([
    { label: 'Resume mission', primary: true, onClick: resume },
    !isClient() && G.checkpoint && { label: 'Last checkpoint', id: 'retryBtn', onClick: retry },
    !isClient() && { label: 'Restart mission', id: 'restartBtn', onClick: restart },
    quitButton(),
    inCoop() && coopButton(),
  ]);
  lastMenu();
}
// Quitting mid-mission loses the run, so it takes a second click to confirm.
let quitArmed = false;
function quitButton() {
  return {
    label: quitArmed ? (isClient() ? 'Leave the squad and quit? Click again' : 'Quit? Progress since the checkpoint is lost. Click again') : (isClient() ? 'Leave and quit to main menu' : 'Quit to main menu'),
    id: 'quitBtn',
    onClick: () => {
      if (!quitArmed) { quitArmed = true; lastMenu(); setTimeout(() => { if (quitArmed) { quitArmed = false; if (view === 'pause') lastMenu?.(); } }, 4000); return; }
      quitArmed = false;
      if (isClient()) leave().then(() => showMainMenu()); else toMainMenu();
    },
  };
}

export function showFinish(won) {
  view = 'finish';
  const m = G.mission, r = won ? (m.endings?.[G.ending] ?? m.success) : m.failure, p = G.local, s = p.stats, total = m.objectives.length;
  const kills = G.players.reduce((n, q) => n + q.stats.kills, 0);
  showScreen();
  $('coopPanel').classList.add('hidden');
  $('menuEyebrow').textContent = r.eyebrow;
  $('menuTitle').innerHTML = r.title;
  $('menuText').textContent = r.text;
  $('briefing').classList.add('hidden');
  const values = [
    [timeText(G.elapsed), 'MISSION TIME'],
    [(inCoop() ? 'You ' + s.kills + ' · Team ' + kills : kills) + ' / ' + G.enemies.length, 'MACHINES DISABLED'],
    [(s.shots ? Math.round(s.hits / s.shots * 100) : 0) + '%', 'HIT ACCURACY'],
    [s.shots, 'ROUNDS FIRED'],
    [s.grenades, 'GRENADES THROWN'],
    [(won ? total : G.objective) + ' / ' + total, 'OBJECTIVES'],
  ];
  $('scorecard').innerHTML = values.map(([v, k]) => '<div><b>' + v + '</b><span>' + k + '</span></div>').join('')
    + (won ? medalRow(m, G.medals ?? [], G.newMedals ?? []) + '<p class="difficulty-note">Difficulty · ' + diff().label + '</p>' : '');
  $('scorecard').classList.remove('hidden');
  lastMenu = () => {
    if (isClient()) buttons([waitingButton, coopButton()]);
    else if (won) buttons([
      hasNextMission() && { label: 'Next mission', primary: true, id: 'nextBtn', onClick: nextMission },
      { label: 'Replay mission', primary: !hasNextMission(), id: 'replayBtn', onClick: restart },
      mainMenuButton(), missionsButton(), inCoop() && coopButton(),
    ]);
    else buttons([
      G.checkpoint && { label: 'Retry from checkpoint', primary: true, id: 'retryBtn', onClick: retry },
      { label: 'Restart mission', primary: !G.checkpoint, id: 'restartBtn', onClick: restart },
      mainMenuButton(), missionsButton(), inCoop() && coopButton(),
    ]);
  };
  lastMenu();
}
