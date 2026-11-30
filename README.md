# Riverbend

A browser FPS built on Three.js. A campaign of about 20 missions is planned, with optional online co-op ([docs/CAMPAIGN.md](docs/CAMPAIGN.md)).

**Play online:** https://dwightdoreid.github.io/riverbend/ (share the link and a room code to play co-op).

## Run it locally

The game uses JavaScript modules, so it has to be served over HTTP. Opening the file directly won't work.

```bash
cd FPS_Test
python3 -m http.server 8000
# then open http://localhost:8000
```

No build step, no npm. Three.js r160 is bundled in `vendor/`.

## Test it

```bash
python3 tools/smoke_test.py                  # 473 scripted solo checks (missions 01–20, phase 4–6 features, menus + spawn safety) in headless Chrome
python3 tools/smoke_test.py --url-args "&only=m11"   # just one mission's checks (m03–m20), much faster
python3 tools/smoke_test.py --url-args "&only=spawns" # every mission: spawns clear + player can walk away
python3 tools/coop_test.py                   # 51 co-op checks: host + client windows
python3 tools/smoke_test.py --screenshot shot.png
python3 tools/par_times.py                   # measure every mission with an autopilot and suggest par times (~15 min); or name ids, e.g. ops01
```

The test opens `index.html?autotest=1`, which loads `tools/autotest.js`. That script plays both missions through the real input paths and menu buttons:
- shooting, reloading, weapon swaps, grenades and movement
- interact, collect and hold objectives, waves and floodlights
- checkpoint retry, mission unlock and next mission
- pause, resume and death

It also fails if any runtime error appears. A final check holds the right mouse button and clicks the left, using real mouse input sent through Chrome DevTools.

## Layout

```
index.html            page shell and HUD markup
css/style.css
vendor/               three.min.js, peerjs.min.js and their licenses
src/
  main.js             boot and frame loop: step() runs the simulation for every player
  input.js            keyboard, mouse and touch, written into G.local.input
  engine/             renderer, mesh builders, audio, DOM helpers
                      forge.js: kit for detailed models (bevelled profiles, lathe parts, procedural textures, merging)
                      envmap.js: reflection maps (per-mission sky map; studio map for the held weapon)
  game/
    state.js          the shared state object G (players[], enemies, props...)
    world.js          collision footprints, solids, raycasts, line of sight
    players.js        player entities, movement, per-player ammo and health
    weapons.js        weapon definitions plus fire, reload, swap and grenade
    combat.js         projectiles, grenades, damage, hit effects
    bots.js           enemy types and AI that targets any living player
    props.js          mission props (terminals, extraction) and pickups
    mission.js        level loading, objectives, scripted events, interaction
    flow.js           mission select, deploy, pause, checkpoint retry, win, lose
    progress.js       unlocked missions and best times (saved in the browser)
    fx.js             routes sounds and toasts to the player they concern
    graphics.js       Graphics setting (Auto / Low / Medium / High) and the frame-rate safety net
    viewmodel.js      first-person camera and held weapon
    gunmodels.js      weapon models with gloved hands (and hands-free copies for teammates)
    machinemodels.js  machine models (templates cloned per machine), walking legs, wheels, damage smoke
    bossmodels.js     boss models: Warden shutters, Ironwalker legs and kneel, Core rings and pylons
    nav.js            walkability grid + A* pathfinding for machines (includes mission props; rebuilt when doors,
                      barricades or vehicles change; straightened routes must clear a machine's body)
    avatars.js        teammates' jointed bodies (walk, crouch, aim, downed) and name tags
    turrets.js        deployable auto-turrets
    blackout.js       rolling-blackout districts (lit/dark schedule, visibility)
    switching.js      substation switching network: breakers, isolators, earths, prove dead, lock & tag, live zones
    weather.js        wind, lightning strikes, rain
    bosses.js         boss enemy types (Spillway Warden, Ironwalker, LODESTAR Core), mortar shells and warning rings
  net/net.js          co-op session: lobby, snapshots, events, host/client roles
  net/transport.js    PeerJS (online) and BroadcastChannel (same-browser) connections
  ui/hud.js, menu.js  HUD, team panel, minimap, objective marker, menus, co-op lobby
  levels/             level geometry (riverbend, switchback, fernhill, calder, portcalder, tunnels, kelso, viaduct, railyard (+ snow variant), galeline, ridge, office, peaker, caverns, datahalls, control, corechamber) and reusable pieces (kit.js).
                      Levels may define `zones` (water: slow, noisy wading) and `map.rects` (minimap floor areas).
                      Lights added inside a level's build() are kept (e.g. Calder's turbine-hall lamps).
  missions/           mission definitions plus the campaign order (index.js)
tools/                smoke_test.py (solo), coop_test.py (two-browser co-op)
substation_fps.html   the original single-file version, kept for reference
```

## Adding a mission

Missions are plain data. Copy a file in `src/missions/`, change its contents, then add it to `CAMPAIGN` in `src/missions/index.js`. Mission 02, `m02_lights_out.js`, uses most of the features listed below.

**Mission-level fields**
- **level**: an id from `src/levels/index.js`. **environment**: `day`, `dusk`, `night`, `storm`, `snow` or `underground` (`ENV_PRESETS` in `engine/render.js`).
- **blackout**: `{ period, litFraction, offsets: { districtId: seconds } }` runs rolling blackouts on levels that define districts (Port Calder). Lit districts expose players; dark ones hide them.
- **reinforcements**: `[[x, z]...]`, the points Spotters call Skimmers from.
- **switching**: a substation network. `{ sources: [node], nodes: { id: { label, zone: [x0, z0, x1, z1], stub } }, devices: { id: { kind: 'breaker' | 'isolator' | 'earth', prop, a, b } }, goal: { closed, open, locked, live }, programme: [{ op: 'open' | 'close' | 'lock', dev } | { op: 'prove', node }], remote: { device, every, warn, who, warning, blocked, closed }, diagram, dps }`. Live nodes are those joined to a source through closed breakers and isolators; live zones hurt players and machines. Rules follow real practice: breakers can always be operated; isolators must not change whether a non-stub node is live, nor tie two live parts together (arc flash, 20 s jam); earth switches need a proof of dead from the node's `testpoint`; energising an earthed node trips the station (mission failed). Open devices (or an applied earth) can be locked & tagged at their lock box, which also blocks `remote` closes (Halvard's SCADA). The `programme` is shown step by step (with the objective marker) below Lineman; Lineman gets only the objective's `sub`. Device and test-point states live in prop styles, so checkpoints and co-op carry them.
- **weather**: `{ wind: { dir, base, gust }, lightning: { every: [min, max], radius, damage, tall: [[x, z]...] }, rain: true, snow: true }`. Wind pushes grenades, smoke and moving players. Lightning strikes after a warning ring.
- **empHud**: `true` takes the HUD aids offline (no minimap, marker or compass). The objective pings in stereo from its direction instead.
- **emps**: EMP grenades per player (X). They stun every machine within 8 m for 4.5 s.
- **smokes**: smoke grenades per player (V). The cloud blocks machines' line of sight.
- **turrets**: how many auto-turrets each player carries (T to deploy). The `giveTurrets` event hands out more.
- **loadout**: guns available, in key order. Defaults to `['rifle', 'pistol']`; the options are `rifle`, `shotgun`, `dmr`, `arc` (stuns and chains between machines) and `pistol`.
- **spawns**: `[x, z, yaw]`, one per co-op slot.
- **props**: named objects. Types: `terminal`, `extraction`, `survivor`, `panel`, `floodlight`, `camera` (stealth missions), `gasTurbine`, `vent`, `valve`, `heatZone`, `mirrorNode`, `controlPoint`, `truck`, `train`, `battery` (a wagon shunted to `to` once coupled), `turbine`, `relay`, `beacon` (light column landmark), `barricade`, `lever`, `door` (`open` clears it), `drive`, `payphone`, `cable`, `mimic` (the switching network's live single-line diagram), `switchgear` (`kind: breaker | isolator | earth`, styles `open` / `closed` / `locked`), `testpoint` (`node`; styles `idle` / `dead` / `live`) and `marker` (an invisible target point). Each has a `style` that events can change (`gone` removes a truck or barricade). There's also a `generator` type.
- **Prop health:** any prop with a collision body can take `hp`. Machine fire damages it, players hold E next to it to repair it (`repairable`, default true), and `onDestroyed` events run when it's lost. `label` names it in the HUD. With `downStyle` (e.g. `'offline'`) and `upStyle`, zero health knocks the prop out instead of destroying it, and players hold E next to it to reboot it at half health.
- **escort**: `{ prop, path: [[x, z]...], speed, radius, contactRadius, blockAhead, hp, onDestroyed }`. The vehicle drives the path during `escort` objectives.
- **pickups**: `[x, z, 'ammo' | 'med']`.
- **enemies**: `{ type, at, patrol, harass? }`, where `type` is a key of `ENEMY_TYPES` in `bots.js` (`sentry`, `skimmer`, `bulwark`, `spotter`, `mender` (Repair drone: heals the most damaged ally in range), `hauler` (armoured, weak rear radiator), `lobber` (Arc lobber: electric shells that leave damaging fields), `lineman` (with `ceiling: true` it hangs from the ceiling until a player passes under it), `tallyman`, and the bosses `warden` and `ironwalker`).
  - **Factions:** Tallymen belong to `halvard`; everything else is `lodestar` (override with `faction`). Machines target players and machines of the other faction, their rounds hit the other faction, and they turn on whatever shoots them. `tag` names an enemy for `kill` objectives. With `harass: propId` (or a list of ids), an enemy attacks that prop, or the nearest one still up, when no player is in sight.
- **onStart**: events that run when play begins.
- **triggers**: `{ id, when, do: [events], objective? }`.

**Objective types** (`type`)
- `interact` (default): hold E at the `target` prop.
- `collect`: hold E at each of several `targets`. Supports `onEach` and per-target `onTarget` events.
- `reach`: get within `radius` of the target.
- `hold`: stay within `radius` for `time` seconds while waves come in.
- `eliminate`: destroy every machine.
- `switching`: operate the station (hold E at a device's handle, lock box or a test point) until the objective's `goal` (default: the mission's) is reached.
- `kill`: destroy the enemies with a given `tag`, such as a boss. The objective marker follows them.
- `survive`: last `time` seconds anywhere. With `guard: [propIds]`, the objective box shows those props' health.
- `uplink`: keep the `targets` props in their online style for `time` seconds. Progress scales with how many are online.
- `escort`: drive the mission's escort vehicle up to waypoint `until`. It moves only while a player is within `radius` and no machine is within `contactRadius`.
- Any objective can set `reach` to change the interact distance (default 2.6 m).
- Any objective can set `timeLimit` (seconds) with `onTimeout` events (default: fail). The countdown shows in the objective box.

Each objective can have `onStart` and `onComplete` events.

**Events** (`{ do: ..., ... }`): `say`, `radio`, `feed`, `noise`, `investigate`, `propStyle`, `spawn` (enemy waves), `checkpoint`, `giveTurrets`, `wait`, `win` and `fail`. New ones go in the `EVENTS` table in `game/mission.js`. A `checkpoint` saves every scripted event still to come, including the rest of the list it's in. A retry replays them, so a countdown, wave or purge scheduled just after a checkpoint still happens.

**Trigger conditions** (`when`): `time`, `enter: [x, z, r]`, `near: [prop, r]`, `hold: seconds`, `collected: n`, `enemiesLeft: n`, `escort: waypointIndex`, `destroyed: [[propIds], n]`, `breaker: [id, closed]` (any switching device), `locked: id`, `live: [node, on]` and `enemyHp: [tag, fraction]`. `hold` also counts time in `survive` objectives.

## Co-op (1–4 players)

1. One player opens **Co-op → Host a game** and shares the 5-letter room code.
2. Friends open the game, choose **Co-op**, type the code and press **Join game**.
3. The host picks a mission and presses **Deploy squad**. Everyone loads in together.

**How it works**
- **Connection:** browsers connect directly with WebRTC. The public PeerJS server (`vendor/peerjs.min.js`) is only used to introduce them.
- **Host-authoritative:** the host's browser runs the enemies, damage, objectives and mission script. It sends a snapshot 20 times a second, plus reliable one-off events such as radio, waves, hit markers and explosions.
- **Clients run their own player:** each player's browser moves its own player and handles its weapon locally, so it feels instant. Shots and grenades are sent to the host, which decides what they hit.
- **Downed and revive:** a player whose health hits zero goes down and has 30 s for a teammate to revive them (hold E). If they bleed out, they're back in after 20 s next to a teammate. The mission fails only when nobody is left standing. Solo players get one auto-stim per checkpoint instead.
- **Scaling:** enemy health rises 40% per extra player, and wave size rises 50%.
- **Joining late:** players who join mid-mission drop in at the next checkpoint.
- **Pause:** the menu opens over the running game and doesn't pause it.

**Known limits**
- The host's tab must stay open and in front, because browsers slow background tabs.
- Some strict networks (symmetric NAT, some corporate or mobile networks) block direct WebRTC connections. Fixing that needs a TURN relay server, which isn't set up.
- Clients are trusted with their own position and ammo. That's fine for friends, but it isn't cheat-proof.

**Testing co-op on one machine:** open two tabs with `index.html?net=local`. They connect through the browser itself, with no internet needed. `python3 tools/coop_test.py` does this automatically and runs 36 checks covering:
- lobby, deploy, and position sync both ways
- client shots, damage, downed and revive
- objectives, waves, grenades, turrets and generator health
- mission end, next mission, leaving, and dropping in at a checkpoint

### Stealth (mission 15)
A mission opts in with `stealth: { onAlarm: [events], waves: { every, events } }`. Cameras (`camera` props)
and guards (enemies with `guard: true`) fill a detection meter; when full, the alarm is raised for good
(also via the `alarm` event). Until the alarm, guards that haven't spotted anyone see 60° either side
(not the usual ~84°), and a glimpse builds per-guard suspicion instead of an instant engage: the
guard stops and stares (yellow cone, SUSPICIOUS readout), searches where it saw you once you break
sight, and calms down after a few seconds. Suspicion fills in ~3 s at the edge of its reach, ~0.8 s up
close, faster if you're lit; full suspicion engages, and an engaged guard fills the meter. Guards pause
for 2.6 s at each end of their beat. Camera cones are clipped to walls and the floor ray by ray.
The `intrusion` event (`{ at, delay, reason, quiet: [events], loud: [events] }`) rewards staying
hidden: with the alarm already up it runs `loud`; otherwise it's a silent alert (`quiet`, a
SILENT ALERT countdown on the readout). Guards turn wary (suspicion builds 1.75x faster) and search
toward `at`, and the alarm follows after `delay` seconds, or at once if you're spotted. The countdown
survives checkpoint retries.
Hold E behind an unaware machine for a silent takedown. Props can carry an
optional action: `use: { action, time, events }`. The `spistol` weapon is suppressed (per-weapon `noise`).

### Launcher and staged power-up (mission 16)
`launcher` (LR-40) fires impact-fused HE rounds (`spawnBomb` kind `'he'`): they arm after 4 m, burst on
walls, ground or machines, and ignore Hauler armour. An `uplink` objective takes `gauge` (the label for
its progress) and `onlineStyle`; give machine props `hp`, `downStyle: 'tripped'`, `upStyle: 'running'`
so raiders can trip them and players restart them with E. Triggers take `objective: n` to arm only
during one objective.

### Heat hazards (mission 17)
`vent` props blast steam on a shared clock (`period`, `phase`, `on`, `warn`, radius `r`), scalding
players and machines inside. A `heatZone` prop (`rect`, `valves`, `dps`) scalds players in proportion
to how many of its valves are still closed (`valve` props, styles `closed`/`open`). Damage runs on
the host in `src/game/heat.js`.

### Destroy objectives and rerouting (mission 18)
`type: 'destroy'` completes when every prop in `targets` is wrecked, running `onEach`/`onTarget` as each
falls. Props with `hp` and `shootable: true` take damage from players' rounds and blasts instead of
machine fire. Doors never close on anyone standing in them. A `heatZone` with `kind: 'halon'` and no
valves is switched with styles `on`/`off`. Triggers can watch `propHp: [id, fraction]`.

### Control points and grid frequency (mission 19)
A mission with `sync: { points, band, failBelow, onCollapse }` gets capturable `controlPoint` props:
players standing in a ring capture it, machines alone in it take it back (raiders with `harass` walk
into points instead of shooting them). Objective `capture` completes when all are held; `sync` runs
the grid frequency (it sags for every point not held) and only progresses inside the band. The
`loadStep` event dips the frequency. Logic in `src/game/sync.js`; the meter is synced to co-op clients.

### Finale and endings (mission 20)
The `core` boss (LODESTAR Core) is stationary (`fixed: true` spawns it exactly in place, even on its
own solid plinth): four capacitor parts power a shield; with all four down the core is exposed, then it
recharges stronger. Its arc sweep runs on the shared clock (`coreBeam(t)`), so co-op clients draw it in
step; crouching or cover avoids it. A `controlPoint` with `faction` only counts that faction's machines
(Halvard's override port). `{ do: 'win', ending: 'id' }` picks `mission.endings[id]` for the finish
screen (sent to co-op clients too); `clearEnemies` stands everything down; triggers can watch
`style: [propId, style]`.

### Difficulty and medals (phase 4a)
`src/game/difficulty.js`: Recruit / Operator / Lineman scale damage taken, machine health and accuracy,
and auto-stims per checkpoint. The briefing has the picker; in co-op the host's choice is sent with the
briefing and start messages. `src/game/medals.js`: Swift (under par, `mission.par` or the PAR table),
Marksman (50%+ accuracy, 20+ shots), Untouched (under 100 damage), Hardened (won on Lineman). Medals are
kept in campaign progress and shown on the briefing, the scorecard and the mission list. Checkpoints
store player stats so a retry can't wipe the damage taken. `&only=p4a` runs these checks alone.

### Loading and doors (fixes)
- `sw.js`, a tiny service worker, makes every same-origin request revalidate (`cache: 'no-cache'`), so a
  browser can't pair freshly updated modules with stale cached ones after an update. If loading
  ever fails, the loading screen shows the underlying error after "Details:".
- Door props take `lastExit: { room, others }`: when every other door out of `room` is closed, the door
  stays (or reopens) open while a player is inside, so a reroute or checkpoint restore can't seal
  anyone in (mission 18's hall W).

### Music and audio (phase 4b)
All procedural Web Audio, no files. `src/engine/audio.js` has sfx / music / ambience buses (volumes
saved; Audio and Music sliders in settings), a reverb send, stereo position and distance muffling for
world sounds, and footsteps, ricochets and explosion rumble. `src/game/soundtrack.js` is an adaptive
sequencer: pad, bass, arpeggio, hats, drums and a boss lead cross-fade with intensity (calm, tension,
combat, boss) in a mood per environment (key, scale, tempo, timbre; `mission.music` overrides), with
stingers for checkpoints, the alarm, wins and losses. Ambience beds: wind, rain, the 50 Hz grid hum
near equipment, cave drips; reverb per level. `&only=p4b` runs these checks alone.

### Effects (phase 4c)
`src/game/vfx.js` (cosmetic, every machine, frame rate): tracers, sparks off machines and metal, dust
off the ground, fireballs with debris, smoke and scorch marks, charred machine wrecks that fall,
smoke and sink away (also on co-op clients), camera shake, a muzzle-flash light (created once at
startup so the light count never changes) and ejected casings. Counts scale with the Graphics
setting (Low: about 40%, no casings). `&only=p4c` runs these checks alone.

### Main menu
The game opens on a main menu (`showMainMenu` in `src/ui/menu.js`) showing campaign progress, medals
and LODESTAR logs. Its buttons are Continue (your furthest mission), Campaign, Special Ops, Logs and
Co-op. Every briefing has a Main menu button (Esc or the controller's B does the same), the
scorecard has one, and the pause menu has Quit to main menu, which needs a second click to confirm
because the run since the last checkpoint is lost. Co-op clients get "Leave and quit" instead.

### Special Ops (after the campaign)
Finishing mission 20 unlocks **Special Ops** in the menu (`SPECIAL` in `src/missions/index.js`; `ALL` =
campaign + Special Ops, which is what mission indices refer to). These missions don't unlock campaign
missions or have a "next mission". The campaign stays fully solo-playable.
- **Operations** (solo or co-op). **OP-1 Open Point** (`ops01_open_point.js`, Kelso Street): a cable
  fault on Section 2 of Feeder A. Isolate it at both ends (SW1, SW2, locked), prove it dead, earth both
  ends, then restore Section 1 (CB-A) and back-feed Section 3 from Feeder B through the normally-open
  point. Switching nodes can carry a `fault`: closing onto it trips back open with a flash (an isolator
  also jams). A second earth may go on an already-earthed section.
- **Squad Ops** (co-op only, 2–4 players; deploy is locked in solo). **SQ-1 Dual Control**
  (`sq01_dual_control.js`, control floor): the `twokey` objective, where two *different* players hold E at
  a pair's two `keypanel` props at the same time for `time` seconds; letting go unwinds it. The three
  pairs are at opposite ends, the north bays, and the master console.
- **Custom**: JSON missions imported from a file, checked by `src/game/custom.js` (see
  [docs/CUSTOM_MISSIONS.md](docs/CUSTOM_MISSIONS.md) and the sample in `docs/custom-missions/`). They're
  saved in the browser, and in co-op the host sends them to clients with the briefing (`cm` and `mid` in
  the brief/start/welcome messages). The `?fps=1` readout shows your x, z for authoring.
`&only=p6` runs these checks alone.

### Controller
`src/gamepad.js` polls the first standard-mapping gamepad once per frame. Left stick moves (analog;
click to sprint), right stick looks (squared response, slowed when aiming; click for the light), RT
fires, LT aims, A interacts (hold), B crouches, X reloads, Y cycles weapons, LB throws a frag, RB
pings, and the D-pad is next weapon / smoke / EMP / turret. Start pauses. In menus the D-pad or stick
moves focus, A presses, B goes back, and Start deploys or resumes. Hits rumble the pad. Look speed
uses the Look setting; Invert Y is in settings. Controller players skip mouse capture.

### Squad features (phase 5)
- **Damage direction** (`src/ui/hud.js`): up to four red indicators around the crosshair, one per recent
  attacker. Each keeps pointing at where the hit came from as you turn, grows with repeated hits and fades
  after 1.8 s.
- **Loadout** (`src/game/loadout.js`): the briefing shows one button per gun slot. Clicking cycles it
  through the guns you have unlocked, meaning those from missions you have reached; right-click goes back.
  A gun a mission introduces stays fixed there and is tagged NEW. Choices are saved per mission. In co-op
  each player picks their own: clients send it to the host, which checks it with `validLoadout`.
  Throwables stay as each mission sets them.
- **Ping** (`src/game/ping.js`): Z, middle mouse, or the PING touch button (shown in co-op). It marks the
  machine under the crosshair (the marker follows it until it dies) or the spot you're looking at. Each
  player has one ping at a time, lasting 8 s, in their colour, on screen and on the minimap. Clients
  route pings through the host.
- **LODESTAR logs** (`src/missions/logs.js`, `src/game/logs.js`): one hidden log fragment per mission (a
  glowing shard, hold E). It plays over the radio, is saved in progress (in co-op, for everyone), and can
  be replayed. Mission cards show ▣ LOG, and the menu has a Logs panel.
- **Ending vote** (`vote` objective, used by mission 20): each player votes at a console and can change
  their vote. It's decided when everyone has voted or `window` seconds after the first vote. Majority
  wins; a tie goes to the first vote. Solo: your vote decides.
`&only=p5` runs these checks alone.

### Par times (phase 4e)
The Swift medal's par times (`PAR` in `src/game/medals.js`) are measured, not guessed.
`tools/par_times.py` loads `index.html?partimes=mNN`, and `tools/partimes.js` plays the mission
through the real game. It walks (no sprinting) along its own 0.5 m pathfinding grid to each
objective, holds E on objective interactions, and waits out timers, holds and escorts. It solves the
mission 8 switching programme. Fights aren't simulated: machines that come for it, block an
escort, or that an objective needs dead are removed and logged. Par = (walking time + fight
allowance) × 1.5, rounded up to 15 s. A kill outside a timed phase adds 3 s + hp/70 s, a boss
hp/35 + 20 s, and a shootable target hp/70 + 5 s. Mission 15's walking time is doubled for
crouching. Rerun it after changing a mission's layout or script, and copy the suggested values in.

### Performance (phase 4d)
`src/game/graphics.js`: the Graphics setting is saved in the browser and defaults to **Auto**.
Auto starts on Medium, or Low on weak or software-rendered devices. While playing, it averages
frame time every 2 s. Under about 45 fps it steps down a ladder: Medium at 100%, 85% and 70%
render resolution, then Low (no shadows or reflection maps) at 100%, 85%, 70% and 60%. Above about
57 fps for 6 s it raises resolution again, but never the preset, because a preset change
recompiles shaders. The first 3 s after deploying, single long frames and paused time are
ignored. Picking Low, Medium or High by hand turns the safety net off. Add `?fps=1` to the URL for
a frame-rate readout (fps, frame time, preset, resolution, draw calls). `&only=p4d` runs these
checks alone.
