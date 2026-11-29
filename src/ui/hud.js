// In-game HUD for the local player: toasts, kill feed, health/ammo, minimap, objective marker.
import { shake } from '../game/vfx.js';
import { THREE } from '../engine/three.js';
import { $, coarse } from '../engine/dom.js';
import { camera } from '../engine/render.js';
import { G } from '../game/state.js';
import { world } from '../game/world.js';
import { WEAPONS } from '../game/weapons.js';
import { spreadOf } from '../game/players.js';
import { objectiveText, objectivePosFor, objectivePositions, currentObjective, inHoldZone } from '../game/mission.js';
import { sound, soundPanned } from '../engine/audio.js';
import { fxAll, isClient, inCoop } from '../net/net.js';
import { districtAt, districtState } from '../game/blackout.js';
import { liveAt } from '../game/switching.js';
import { windVec } from '../game/weather.js';
import { DETECT_FULL } from '../game/stealth.js';
import { PING_COLORS } from '../game/ping.js';
import { rumble } from '../gamepad.js';

const ui = { toastLeft: 0, hitLeft: 0, damageFlash: 0, objKey: '' };

// Radio dialogue: lines queue up and play one at a time as subtitles.
const radioQueue = [];
let radioLeft = 0;
export function radio(who, text, time) {
  fxAll({ t: 'radio', who, text, time });
  radioQueue.push({ who, text, time: time ?? Math.min(9, 1.6 + text.split(' ').length * .33) });
}
export function clearRadio() { radioQueue.length = 0; radioLeft = 0; $('radio').classList.remove('on'); }
function updateRadio(dt) {
  radioLeft -= dt;
  if (radioLeft > 0) return;
  const line = radioQueue.shift();
  if (!line) { $('radio').classList.remove('on'); return; }
  $('radioWho').textContent = line.who; $('radioText').textContent = line.text;
  $('radio').classList.add('on'); radioLeft = line.time; sound('radio', .6);
}

export function say(text, time = 3) { $('toast').textContent = text; ui.toastLeft = time; $('toast').style.opacity = 1; }
export function feed(text) { G.messages.unshift({ text, t: 4 }); if (G.messages.length > 3) G.messages.pop(); fxAll({ t: 'feed', text }); }

/** kill: true (kill), false (hit) or 'blocked' (armour/shield absorbed it). */
export function showHit(kill) {
  ui.hitLeft = .15; $('hitmarker').classList.toggle('kill', kill === true); $('hitmarker').classList.toggle('blocked', kill === 'blocked');
}
// Damage direction: up to four indicators around the crosshair, one per recent attacker. Each
// keeps pointing at where the hit came from as you turn, grows with repeated hits and fades out.
const hits = [];                      // { src: Vector3, t: seconds left, k: 0..1 intensity }
const HIT_TIME = 1.8;
export function showDamage(p, source) {
  shake(.3); rumble(.55, 140);   // runs for the local player on host and clients alike
  ui.damageFlash = .7;
  if (source) {
    let h = hits.find(x => x.t > 0 && x.src.distanceTo(source) < 4);
    if (!h) { h = hits.find(x => x.t <= 0) ?? (hits.length < 4 ? hits[hits.push({ t: 0, k: 0 }) - 1] : hits.reduce((a, b) => a.t < b.t ? a : b)); h.k = 0; }
    h.src = source.clone(); h.t = HIT_TIME; h.k = Math.min(1, h.k + .4);
  }
  $('health').textContent = Math.ceil(p.health);
}
/** For the autotest: the damage indicators currently showing, as screen angles (radians, 0 = ahead). */
export const damageIndicators = () => hits.filter(h => h.t > 0).map(h => { const d = h.src.clone().sub(G.local.pos); return Math.atan2(Math.sin(Math.atan2(d.x, -d.z) + G.local.yaw), Math.cos(Math.atan2(d.x, -d.z) + G.local.yaw)); });
function updateDamageRing(dt) {
  const p = G.local, els = $('damageRing').children;
  for (let i = 0; i < els.length; i++) {
    const h = hits[i], el = els[i];
    if (!h || h.t <= 0) { el.style.opacity = 0; continue; }
    h.t -= dt;
    const d = h.src.clone().sub(p.pos), angle = Math.atan2(d.x, -d.z) + p.yaw;
    el.style.transform = 'rotate(' + angle + 'rad) scale(' + (1 + h.k * .6).toFixed(2) + ')';
    el.style.opacity = Math.min(1, h.t / .6) * (.55 + .45 * h.k);
  }
}
export function resetHUD() { for (const h of hits) h.t = 0; ui.toastLeft = ui.hitLeft = ui.damageFlash = 0; ui.objKey = ''; ui.slotKey = ''; updateHUD(); }

function healthDisplay(p) {
  $('health').textContent = Math.ceil(p.health); $('healthFill').style.width = p.health + '%';
  $('healthFill').style.background = p.health < 30 ? '#f48c72' : '#b7d7bf';
  $('lowhealth').style.boxShadow = 'inset 0 0 95px ' + (p.health < 30 ? '#a33b2233' : '#a33b2200');
}

export function updateHUD() {
  const p = G.local; if (!p) return;
  setObjectiveText();
  $('aimBtn').classList.toggle('primary', p.aiming); $('crouchBtn').classList.toggle('primary', p.crouched); $('lightBtn').classList.toggle('primary', !!p.flashlight);
  healthDisplay(p);
  const w = WEAPONS[p.weapon], a = p.ammo[p.weapon];
  $('weaponName').textContent = w ? w.name : 'FRAG / GRENADE';
  $('ammoBig').innerHTML = w ? a.mag + ' <span>/ ' + a.reserve + '</span>' : p.grenades + ' <span>THROWABLES</span>';
  $('weaponInfo').textContent = (w ? w.mode : 'TIMED FUSE') + ' · GRENADES ' + p.grenades + (G.mission?.turrets ? ' · TURRETS ' + (p.turrets ?? 0) : '') + (G.mission?.smokes ? ' · SMOKE ' + (p.smokes ?? 0) : '') + (G.mission?.emps ? ' · EMP ' + (p.emps ?? 0) : '');
  $('empBtn').style.display = G.mission?.emps ? '' : 'none';
  $('smokeBtn').style.display = G.mission?.smokes ? '' : 'none';
  $('turretBtn').style.display = G.mission?.turrets ? '' : 'none';
  $('pingBtn').style.display = inCoop() ? '' : 'none';
  const slots = [...p.loadout, 'grenade'], key = slots.join();
  if (ui.slotKey !== key) {
    ui.slotKey = key;
    $('weapons').innerHTML = slots.map((w, i) => '<button data-weapon="' + w + '">' + (i + 1) + ' ' + (w === 'grenade' ? 'FRAG' : WEAPONS[w].short.toUpperCase()) + '</button>').join('');
  }
  document.querySelectorAll('[data-weapon]').forEach(b => b.classList.toggle('active', b.dataset.weapon === p.weapon));
}

function setObjectiveText() {
  const t = objectiveText(); if (!t) return;
  const key = t.name + '|' + t.sub; if (key === ui.objKey) return;
  ui.objKey = key; $('objectiveTitle').textContent = t.name; $('objectiveSub').textContent = t.sub;
}

export function updateInteractUI(p) {
  const c = p.interaction;
  if (!c && inHoldZone(p)) {
    const o = currentObjective();
    $('interact').style.display = 'block'; $('useBtn').style.display = 'none';
    $('interactText').textContent = o.holdText ?? 'Holding position · stay in the zone';
    $('interactFill').style.width = Math.min(100, G.objState.hold / o.time * 100) + '%';
    return;
  }
  $('interact').style.display = c ? 'block' : 'none';
  $('useBtn').style.display = c && coarse ? 'block' : 'none';
  if (!c) return;
  $('interactText').textContent = (coarse ? 'Hold INTERACT' : 'Hold E') + ' · ' + c.name;
  $('interactFill').style.width = Math.min(100, p.interactTime / c.time * 100) + '%';
}

const timeText = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export { timeText };

export function updateUI(dt) {
  const p = G.local;
  ui.toastLeft = Math.max(0, ui.toastLeft - dt); $('toast').style.opacity = ui.toastLeft > 0 ? 1 : 0;
  ui.hitLeft = Math.max(0, ui.hitLeft - dt); $('hitmarker').style.opacity = ui.hitLeft > 0 ? 1 : 0;
  ui.damageFlash = Math.max(0, ui.damageFlash - dt * 1.5); $('damage').style.opacity = ui.damageFlash; updateDamageRing(dt); updatePingMarkers();
  $('timer').textContent = timeText(G.elapsed);
  const yaw = (Math.round(-p.yaw * 180 / Math.PI) % 360 + 360) % 360, card = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(yaw / 45) % 8];
  $('compass').textContent = card + ' · ' + String(yaw).padStart(3, '0');
  const hot = G.enemies.filter(e => !e.dead && e.visible).length, search = G.enemies.some(e => !e.dead && e.memory > 0);
  $('threat').textContent = hot ? 'CONTACT ×' + hot : search ? 'SEARCHING' : 'QUIET'; $('threat').classList.toggle('hot', !!hot);
  $('reloadProgress').style.display = p.reloadLeft > 0 ? 'block' : 'none';
  if (p.reloadLeft > 0) $('reloadProgress').textContent = 'RELOADING ' + p.reloadLeft.toFixed(1) + 's';
  for (const m of G.messages) m.t -= dt;
  while (G.messages.length && G.messages.at(-1).t <= 0) G.messages.pop();
  $('feed').innerHTML = G.messages.map(x => '<div>' + x.text + '</div>').join('');
  healthDisplay(p);
  $('crosshair').style.setProperty('--gap', (5 + spreadOf(p) * 600) + 'px');
  $('crosshair').classList.toggle('aimed', p.aimBlend > .75);
  $('stance').textContent = p.downed ? 'DOWNED' : !p.alive ? 'OUT' : p.sprinting ? 'SPRINTING' : p.crouched ? 'CROUCHED' : p.aiming ? 'AIMING' : 'STANDING';
  $('sprintFill').style.width = p.stamina + '%';
  updateInteractUI(p);
  setObjectiveText();
  updateRadio(dt);
  $('flashState').textContent = p.flashlight ? 'LIGHT ON' : '';
  updateDownedUI(p);
  // EMP storm: no minimap, marker, compass or threat readout. The objective pings instead,
  // panned toward its direction and louder as you get closer.
  const emp = !!G.mission?.empHud;
  document.body.classList.toggle('emp', emp);
  if (emp) {
    const glyphs = '▒░▓∷·';
    $('compass').textContent = Array.from({ length: 5 }, () => glyphs[Math.floor(Math.random() * glyphs.length)]).join('');
    $('threat').textContent = 'NO SIGNAL'; $('threat').classList.remove('hot');
    ui.pingT = (ui.pingT ?? 1) - dt;
    const target = objectivePosFor(p);
    if (ui.pingT <= 0 && target) {
      const dx = target.x - p.pos.x, dz = target.z - p.pos.z, d = Math.hypot(dx, dz), rel = Math.atan2(dx, -dz) + p.yaw;
      ui.pingT = THREE.MathUtils.clamp(d / 30, .6, 2.4);
      soundPanned('radio', Math.max(.15, 1 - d / 90), Math.sin(rel));
    }
  }
  const fm = $('freqMeter'), gr = G.grid;
  fm.classList.toggle('on', !!gr?.active);
  if (gr?.active) {
    const dev = gr.f - 50, danger = gr.f < 49.1;
    $('freqHz').textContent = gr.f.toFixed(2) + ' Hz';
    $('freqNeedle').style.left = Math.max(0, Math.min(100, 50 + dev / 1.25 * 50)) + '%';     // scale spans ±1.25 Hz
    $('freqState').textContent = danger ? 'UNDER-FREQUENCY · GRID AT RISK' : gr.inBand ? 'IN SYNC' : 'OUT OF SYNC';
    fm.classList.toggle('out', !gr.inBand && !danger); fm.classList.toggle('danger', danger);
  }
  const sp = $('stealthPill'), st = G.stealth;
  sp.classList.toggle('on', !!st);
  if (st) {
    const sus = !st.alarm && G.enemies.some(e => !e.dead && e.susp > .02 && e.state === 'investigate');
    sp.classList.toggle('alarm', st.alarm);
    sp.classList.toggle('detect', !st.alarm && (st.meter > .02 || sus || st.alert > 0));
    sp.textContent = st.alarm ? 'ALARM' : st.meter > .02 ? 'DETECTED ' + Math.round(st.meter / DETECT_FULL * 100) + '%'
      : st.alert > 0 ? 'SILENT ALERT · ' + Math.ceil(st.alert) + 's' : sus ? 'SUSPICIOUS' : 'UNDETECTED';
  }
  $('liveWarn').classList.toggle('on', p.alive && !p.downed && liveAt(p.pos));
  // Wind readout: arrow shows where the wind blows, relative to where you're facing.
  const wv = windVec(), ws = wv.length();
  $('windPill').classList.toggle('on', !!G.mission?.weather?.wind);
  if (G.mission?.weather?.wind) {
    $('windSpeed').textContent = 'WIND ' + Math.round(ws) + ' m/s';
    $('windArrow').style.transform = 'rotate(' + (Math.atan2(wv.x, -wv.z) + p.yaw) + 'rad)';
  }
  // Rolling-blackout readout for the district the player is in.
  const dist = G.mission?.blackout ? districtAt(p.pos) : null, ds = districtState(dist);
  $('gridPill').classList.toggle('on', !!ds);
  if (ds) { $('gridPill').textContent = dist.label.toUpperCase() + ' · ' + (ds.lit ? 'LIT ' : 'DARK ') + Math.ceil(ds.left) + 's'; $('gridPill').classList.toggle('lit', ds.lit); }
  const boss = G.enemies.find(e => e.type.boss && !e.dead);
  $('bossBar').classList.toggle('on', !!boss);
  if (boss) {
    $('bossName').textContent = boss.type.name + (boss.type.status?.(boss) ?? '');
    $('bossBar').dataset.weak = boss.type.weakLabel ?? 'VENTS OPEN';
    $('bossFill').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
    $('bossBar').classList.toggle('exposed', !!boss.exposed);
  }
  if (G.frame % 10 === 0) updateTeam();
}

function updateDownedUI(p) {
  const el = $('downed');
  const timer = isClient() ? p.netTimer ?? 0 : p.downed ? p.bleed : p.respawnAt - G.elapsed;
  if (p.downed) {
    const rescue = isClient() ? p.reviveProgress : G.players.find(q => q.interaction?.type === 'revive' && q.interaction.obj === p)?.interactTime / 3;
    el.innerHTML = '<b>DOWNED</b> · bleeding out in ' + Math.ceil(timer) + 's<span>' + (rescue > 0 ? 'Being revived… ' + Math.round(rescue * 100) + '%' : 'A teammate can revive you: hold E next to you') + '</span>';
    el.classList.add('on');
  } else if (!p.alive && inCoop()) {
    el.innerHTML = '<b>OUT</b> · back in ' + Math.max(0, Math.ceil(timer)) + 's<span>You\'ll rejoin next to a teammate</span>';
    el.classList.add('on');
  } else el.classList.remove('on');
}

function updateTeam() {
  const el = $('team');
  const mates = inCoop() ? G.players.filter(q => !q.local).length : 0;
  $('feed').style.top = mates ? (118 + mates * 31 + 8) + 'px' : '';
  if (!mates) { el.innerHTML = ''; return; }
  el.innerHTML = G.players.filter(q => !q.local).map(q => {
    const state = q.downed ? 'DOWN' : !q.alive ? 'OUT' : Math.ceil(q.health);
    const pct = q.alive && !q.downed ? Math.min(100, q.health) : 0;
    return '<div class="mate' + (q.downed ? ' down' : '') + '"><span>' + q.name.replace(/[<&]/g, '') + '</span><i style="width:' + pct + '%"></i><b>' + state + '</b></div>';
  }).join('');
}

const mc = $('map').getContext('2d'), MW = 296, MH = 272;
export function drawMap() {
  const p = G.local, map = G.level.map;
  // Keep the map's proportions. Small levels fit entirely; big ones scroll with the player.
  const W = map.max[0] - map.min[0], H = map.max[1] - map.min[1], fit = Math.min(MW / W, MH / H), sc = Math.max(fit, 2.4);
  const follow = (lo, hi, span, v) => span * sc <= (lo === map.min[0] ? MW : MH) ? (lo + hi) / 2 : THREE.MathUtils.clamp(v, lo + (lo === map.min[0] ? MW : MH) / 2 / sc, hi - (lo === map.min[0] ? MW : MH) / 2 / sc);
  const cx = follow(map.min[0], map.max[0], W, p.pos.x), cz = follow(map.min[1], map.max[1], H, p.pos.z);
  const mx = x => MW / 2 + (x - cx) * sc, mz = z => MH / 2 + (z - cz) * sc;
  mc.clearRect(0, 0, MW, MH); mc.fillStyle = '#172d35'; mc.fillRect(0, 0, MW, MH);
  const [[ox0, oz0], [ox1, oz1]] = map.outline;
  mc.strokeStyle = '#607a7d'; mc.lineWidth = 1; mc.strokeRect(mx(ox0), mz(oz0), mx(ox1) - mx(ox0), mz(oz1) - mz(oz0));
  // Levels can describe walkable areas as rectangles (tunnels); draw those as the "floor".
  if (map.rects) { mc.fillStyle = '#2c4a52'; for (const [x0, z0, x1, z1] of map.rects) mc.fillRect(mx(x0), mz(z0), mx(x1) - mx(x0), mz(z1) - mz(z0)); }
  mc.fillStyle = '#435852';
  if (!map.rects) for (const b of world.solids) if ((b.max.x - b.min.x) > 2 && (b.max.z - b.min.z) > 1) mc.fillRect(mx(b.min.x), mz(b.min.z), mx(b.max.x) - mx(b.min.x), mz(b.max.z) - mz(b.min.z));
  mc.strokeStyle = '#6b8178'; mc.lineWidth = map.lineWidth ?? 1;
  for (const [x0, z0, x1, z1] of map.lines ?? []) { mc.beginPath(); mc.moveTo(mx(x0), mz(z0)); mc.lineTo(mx(x1), mz(z1)); mc.stroke(); }
  for (const op of objectivePositions()) {
    mc.fillStyle = '#f3ba65'; mc.save(); mc.translate(mx(op.x), mz(op.z)); mc.rotate(Math.PI / 4); mc.fillRect(-4, -4, 8, 8); mc.restore();
  }
  for (const e of G.enemies) if (!e.dead && (e.visible || G.elapsed - e.seenAt < 3)) {
    mc.fillStyle = '#f48c72'; mc.beginPath(); mc.arc(mx(e.pos.x), mz(e.pos.z), 3.5, 0, Math.PI * 2); mc.fill();
  }
  for (const g of G.pings.values()) {           // pings: a ring in the pinger's colour
    mc.strokeStyle = PING_COLORS[g.slot % PING_COLORS.length]; mc.lineWidth = 2;
    mc.beginPath(); mc.arc(mx(g.pos.x), mz(g.pos.z), 5 + Math.sin(G.elapsed * 8) * 1.5, 0, Math.PI * 2); mc.stroke();
  }
  for (const q of G.players) {
    if (!q.alive) continue;
    mc.save(); mc.translate(mx(q.pos.x), mz(q.pos.z)); mc.rotate(-q.yaw);
    mc.fillStyle = q === p ? '#b6edd6' : '#8fc6f0';
    mc.beginPath(); mc.moveTo(0, -7); mc.lineTo(4, 5); mc.lineTo(-4, 5); mc.closePath(); mc.fill(); mc.restore();
  }
}

/** Ping markers: on screen over the pinged point (clamped to the edges, with an arrow when behind). */
export function updatePingMarkers() {
  const box = $('pings'), p = G.local;
  while (box.children.length < 4) { const d = document.createElement('div'); d.className = 'ping'; d.innerHTML = '<b></b><span></span>'; box.append(d); }
  const list = [...G.pings.values()];
  [...box.children].forEach((el, i) => {
    const g = list[i]; if (!g) { el.style.display = 'none'; return; }
    el.style.display = '';
    const pt = g.pos.clone().setY(g.pos.y + (g.enemy >= 0 ? 1.1 : .5)), v = pt.clone().project(camera), dir = pt.clone().sub(camera.position), front = dir.dot(camera.getWorldDirection(new THREE.Vector3())) > 0;
    let x = (v.x * .5 + .5) * innerWidth, y = (-v.y * .5 + .5) * innerHeight;
    if (!front) { x = innerWidth / 2 + (dir.x * Math.cos(p.yaw) - dir.z * Math.sin(p.yaw) > 0 ? 1 : -1) * (innerWidth / 2 - 40); y = innerHeight * .45; }
    x = THREE.MathUtils.clamp(x, 28, innerWidth - 28); y = THREE.MathUtils.clamp(y, 110, innerHeight - 150);
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = PING_COLORS[g.slot % PING_COLORS.length];
    el.style.opacity = Math.min(1, g.t / .8);
    el.querySelector('b').textContent = !front ? '›' : g.enemy >= 0 ? '◎' : '▼';
    el.querySelector('span').textContent = g.name + (g.enemy >= 0 ? ' · CONTACT ' : ' · ') + Math.round(Math.hypot(p.pos.x - g.pos.x, p.pos.z - g.pos.z)) + ' m';
  });
}

export function updateMarker() {
  const p = G.local, op = objectivePosFor(p), m = $('objectiveMarker');
  m.style.display = op ? '' : 'none'; if (!op) return;
  const pt = op.clone().add(new THREE.Vector3(0, 1, 0)), v = pt.clone().project(camera);
  const dir = pt.clone().sub(camera.position), front = dir.dot(camera.getWorldDirection(new THREE.Vector3())) > 0;
  let x = (v.x * .5 + .5) * innerWidth, y = (-v.y * .5 + .5) * innerHeight;
  if (!front) { x = innerWidth / 2 + (dir.x * Math.cos(p.yaw) - dir.z * Math.sin(p.yaw) > 0 ? 1 : -1) * (innerWidth / 2 - 40); y = innerHeight * .45; }
  x = THREE.MathUtils.clamp(x, 28, innerWidth - 28); y = THREE.MathUtils.clamp(y, 135, innerHeight - 150);
  m.style.left = x + 'px'; m.style.top = y + 'px';
  m.querySelector('b').textContent = front ? '◇' : '›';
  m.querySelector('span').textContent = Math.round(Math.hypot(p.pos.x - op.x, p.pos.z - op.z)) + ' m';
}
