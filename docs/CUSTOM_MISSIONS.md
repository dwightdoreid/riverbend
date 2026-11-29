# Custom missions

You can write your own Riverbend mission as a JSON file and play it, solo or in co-op. In the game, open
**Special Ops → Custom → Import mission file**. (Special Ops unlocks when you finish the campaign.) The game
checks the file and lists any problems. A valid mission is saved in your browser and added to the list. In
co-op the host's mission is sent to everyone, so friends don't need the file.

Start from [`custom-missions/sample_mission.json`](custom-missions/sample_mission.json). It's a complete
mission: collect three drives, then hold the gate.

**Finding coordinates:** play the level with `?fps=1` on the URL. The readout at the top shows your
position as `x … z …`. Positions are `[x, z]` in metres, and the yaw in a spawn is in radians.

## The mission object

| Field | Required | Meaning |
|---|---|---|
| `title` | yes | 1–40 characters. It also sets the mission's id (`cu-<title>`), so re-importing a mission with the same title replaces it. |
| `level` | yes | One of the level ids below. |
| `environment` | | `day` (default), `night`, `underground`, `snow`, `dusk` or `storm` |
| `author`, `description`, `briefing`, `tip`, `success`, `failure` | | Text shown on the briefing and end screens. |
| `loadout` | | 1–3 different guns. Default `["rifle", "pistol"]`. |
| `smokes`, `emps`, `turrets` | | Throwables and deployable turrets per player. |
| `par` | | Seconds for the Swift medal (30–3600). Default 600. |
| `spawns` | yes | 1–4 `[x, z, yaw]`, one per co-op player. |
| `props` | | Up to 60 `{ "id", "type", "at": [x, z], "style"?, "label"? }` |
| `pickups` | | `[x, z, "ammo" \| "med"]` |
| `enemies` | | Up to 40 `{ "type", "at": [x, z], "patrol"?: [x, z], "tag"? }` |
| `onStart` | | Events run when the mission starts. |
| `objectives` | yes | 1–12, played in order. The mission is won when the last one completes, or by a `win` event. |
| `triggers` | | Up to 30 `{ "id", "when": { condition }, "do": [events] }`. Each fires once. |

### Levels

| id | Level | Size (x ±, z ±) | Used by |
|---|---|---|---|
| `riverbend` | Riverbend Substation | 42, 36.5 | 01, 02 |
| `switchback` | Switchback Pass | 33, 82 | 03 |
| `fernhill` | Fernhill General | 33, 29 | 04 |
| `calder` | Calder Dam | 40, 34 | 05 |
| `portcalder` | Port Calder | 45, 45 | 06 |
| `tunnels` | Undercurrent Tunnels | 40, 40 | 07 |
| `kelso` | Kelso Street Switching Station | 32, 32 | 08 |
| `viaduct` | Port Calder Elevated | 9.4, 84 | 09 |
| `railyard` | Port Calder Freight Yard | 44, 36 | 10 |
| `railyardSnow` | Kelda Junction Freight Yard | 44, 36 | 14 |
| `galeline` | Gale Line Wind Farm | 47, 47 | 11 |
| `ridge` | Relay Ridge | 58, 26 | 12, 13 |
| `office` | Halvard Kelda Town Office | 40, 31 | 15 |
| `peaker` | Harrow Point Peaker Plant | 46, 36 | 16 |
| `caverns` | LODESTAR Cooling Caverns | 34, 50 | 17 |
| `datahalls` | LODESTAR Datacenter Halls | 40, 32 | 18 |
| `control` | Grid Control Floor | 36, 28 | 19 |
| `corechamber` | LODESTAR Core Chamber | 32, 42 | 20 |

### Guns, machines and props

- **Guns:** `rifle`, `pistol`, `shotgun`, `dmr`, `spistol` (suppressed), `launcher`, `arc`
- **Machines** (health on Operator): `sentry` 90, `skimmer` 45, `spotter` 60 (calls in Skimmers), `lineman` 75, `bulwark` 340
  (front shield), `tallyman` 120 (fights LODESTAR's machines too), `lobber` 130, `mender` 70 (repairs others), `hauler` 620
  (weak at the back). Bosses aren't available.
- **Props:** `terminal`, `extraction`, `survivor`, `panel`, `floodlight`, `generator`, `barricade`, `door`, `marker`
  (invisible target point), `beacon`, `payphone`, `drive`, `relay`, `camera`, `keypanel`, `cable`

### Objectives

| `type` | Fields | Done when |
|---|---|---|
| `interact` (default) | `target` (prop id), `time`, `action` | A player holds E at the target for `time` s. |
| `collect` | `targets` (prop ids), `time`, `action` | Every target has been collected (hold E). |
| `destroy` | `targets` | Every target prop is wrecked. Props need `"hp"` and `"shootable": true`. |
| `reach` | `target` (prop id or `[x, z]`), `radius` | A player gets within `radius` (default 3 m). |
| `hold` | `target`, `radius`, `time` | Players stay in the zone for `time` s in total. |
| `survive` | `time` | `time` seconds pass. |
| `kill` | `tag` | Every machine with that `tag` is destroyed. |
| `eliminate` | | No machines are left. |

Every objective takes `name` (on the HUD), `sub`, `onStart`, `onComplete`, and optionally `timeLimit` (seconds)
with `onTimeout` events. Without `onTimeout`, running out of time fails the mission.

### Events (`{ "do": … }`)

| `do` | Fields |
|---|---|
| `radio` | `who`, `text`, `time`? |
| `say` / `feed` | `text` (centre toast / kill-feed line) |
| `spawn` | `enemies` (1–12, like the enemies list), `alert` (prop id or `[x, z]`: they come hunting from there), `feed` |
| `propStyle` | `prop`, `style` (e.g. `"open"` on a door, `"gone"` on a barricade, `"on"` on a floodlight) |
| `noise` / `investigate` | `at`, `radius`? (machines go to look) |
| `checkpoint` | `name`. Retrying restarts here, and anything still scheduled replays. |
| `giveTurrets` | `n` |
| `clearEnemies` | (removes every machine) |
| `wait` | `time`. Pauses the rest of this list. |
| `win` / `fail` | Ends the mission. |

### Trigger conditions (`"when"`)

`time` (seconds), `enter: [x, z, r]`, `near: [propId, r]`, `hold` (seconds into a hold or survive objective),
`collected` (count), `destroyed: [[propIds], n]`, `enemyHp: [tag, fraction]`, `enemiesLeft` (n or fewer),
`style: [propId, style]`, `propHp: [propId, fraction]`.

## Limits

These keep missions playable and safe to share: up to 60 props, 40 machines, 12 objectives, 30 triggers and
40 events per list. Texts are up to 600 characters, and positions must be inside the level. Custom missions
can't use the campaign's special systems (stealth, switching, escorts, the grid meter) or bosses.
