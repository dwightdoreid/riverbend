// Mission 08 — Live Wire. Kelso Street Switching Station: move Feeder 7 off the Bus 1 that Halvard
// controls, and isolate, lock out and earth Bus 1, by real switching practice: breakers before
// isolators, prove dead before earthing, lock & tag what Halvard could close remotely.
// Introduces: the switching network (src/game/switching.js), live zones that hurt players and
// machines alike, the station mimic board, lock & tag, proving dead.
const MARA = 'Mara · Ops', JUNO = 'Juno · Halvard dispatch';

// Yard sections (see src/levels/kelso.js SECTIONS).
const WEST = [-32, -30, -18, 30], EAST = [18, -30, 32, 30], NORTH = [-18, -16, 18, -8], SOUTH = [-18, 8, 18, 16];

export default {
  id: 'm08',
  number: '08',
  codename: 'LIVE WIRE',
  title: 'Live Wire',
  level: 'kelso',
  environment: 'night',
  loadout: ['rifle', 'shotgun', 'pistol'],
  smokes: 1,

  //  GRID 1 ─CB-IN1─ (Incomer 1 bay) ─ISO-IN1─ BUS 1 ─┬─ test point, ES-B1 earth
  //                                                  └─ISO 7-1─┐
  //                                                            ├─ CB7 ─ FEEDER 7 → Port Calder North
  //  GRID 2 ─(CB-IN2)─ BUS 2 ─────────────────────────ISO 7-2─┘
  switching: {
    sources: ['grid1', 'bus2'],
    nodes: {
      grid1: { label: 'Grid 1' },
      in1: { label: 'Incomer 1 bay', zone: NORTH, stub: true },
      bus1: { label: 'Bus 1', zone: WEST },
      bus2: { label: 'Bus 2', zone: EAST },
      s7: { label: 'Feeder 7 bay stub', stub: true },
      f7: { label: 'Feeder 7', zone: SOUTH },
    },
    devices: {
      'CB-IN1': { kind: 'breaker', prop: 'cbIn1', a: 'grid1', b: 'in1' },
      'ISO-IN1': { kind: 'isolator', prop: 'isoIn1', a: 'in1', b: 'bus1' },
      'ISO 7-1': { kind: 'isolator', prop: 'iso71', a: 'bus1', b: 's7' },
      'ISO 7-2': { kind: 'isolator', prop: 'iso72', a: 'bus2', b: 's7' },
      'CB7': { kind: 'breaker', prop: 'cb7', a: 's7', b: 'f7' },
      'ES-B1': { kind: 'earth', prop: 'esB1', a: 'bus1' },
    },
    goal: {
      closed: ['ISO 7-2', 'CB7', 'ES-B1'], open: ['CB-IN1', 'ISO-IN1', 'ISO 7-1'],
      locked: ['CB-IN1', 'ISO-IN1', 'ISO 7-1', 'ES-B1'], live: ['f7'],
    },
    // Juno's switching programme (shown below Lineman): isolate Bus 1 on both sides, prove it dead,
    // earth it, then bring Feeder 7 back from Bus 2.
    programme: [
      { op: 'open', dev: 'CB-IN1' }, { op: 'lock', dev: 'CB-IN1' },
      { op: 'open', dev: 'ISO-IN1' }, { op: 'lock', dev: 'ISO-IN1' },
      { op: 'open', dev: 'ISO 7-1' }, { op: 'lock', dev: 'ISO 7-1' },
      { op: 'prove', node: 'bus1' },
      { op: 'close', dev: 'ES-B1' }, { op: 'lock', dev: 'ES-B1' },
      { op: 'close', dev: 'ISO 7-2' }, { op: 'close', dev: 'CB7' },
    ],
    remote: {
      device: 'CB-IN1', every: 30, warn: 9, who: JUNO,
      warning: 'Halvard\'s control room is reaching for CB-IN1. If it isn\'t locked out, they\'ll close it on you!',
      blocked: 'Halvard just tried to close CB-IN1 remotely. Your lock held. That\'s what it\'s for.',
      closed: 'Halvard closed CB-IN1 remotely! The incomer bay is live again. Open it and lock it this time.',
    },
    faultText: 'That was the earths! Something energised Bus 1 with your earth on it, and the whole station tripped. Lock it out, isolate both sides, then earth.',
    dps: 30,
    // Mimic board layout (canvas 1024x512).
    diagram: {
      nodes: {
        grid1: [[110, 150, 184, 150]], in1: [[216, 150, 305, 150]],
        bus1: [[355, 150, 640, 150], [560, 150, 560, 225], [440, 150, 440, 170]],
        s7: [[560, 275, 560, 345], [560, 320, 694, 320]],
        bus2: [[110, 420, 640, 420], [560, 420, 560, 395]],
        f7: [[726, 320, 930, 320]],
      },
      devices: { 'CB-IN1': [200, 150, 'h'], 'ISO-IN1': [330, 150, 'h'], 'ISO 7-1': [560, 250, 'v'], 'ISO 7-2': [560, 370, 'v'], 'CB7': [710, 320, 'h'], 'ES-B1': [440, 195, 'v'] },
      fixed: [[200, 420, 'CB-IN2']],
      tests: { tpB1: [500, 182] },
      labels: [['GRID 1', 24, 156], ['GRID 2', 24, 426], ['BUS 1', 380, 134], ['BUS 2', 380, 404], ['FEEDER 7', 760, 304], ['→ PORT CALDER N.', 760, 350]],
      status: [['f7', 'FEEDER 7'], ['bus1', 'BUS 1']],
    },
  },

  briefing: {
    eyebrow: 'Kelso Street / mission 08',
    title: 'LIVE<br><span>WIRE.</span>',
    lede: 'Halvard owns half of Kelso Street. Take it back, the way a switching engineer would.',
    body: 'Feeder 7 powers Port Calder North: the trams, Fernhill\'s city clinic and forty thousand homes. It hangs off Bus 1, and Halvard\'s control room has remote control of Bus 1\'s incomer. Move Feeder 7 over to Bus 2, then isolate Bus 1, lock it out, prove it dead and earth it, so nobody can use it against the crews. Juno will read you the switching programme.',
    stages: [
      ['01 / ISOLATE', 'Bus 1, both sides', 'Breaker first, then isolators'],
      ['02 / EARTH', 'Prove dead, then earth', 'Lock & tag everything'],
      ['03 / RESTORE', 'Feeder 7 from Bus 2', 'Then hold the yard'],
    ],
    tip: 'New: real switching. Breakers make and break current; isolators must not (open the breaker first) and must never tie two live sections together. Earths go on only after the test point proves a section dead, and anything that energises an earth trips the station. Lock & tag devices at their yellow lock box so Halvard can\'t close them remotely. Blue sections are live and burn anyone inside, machines included. The mimic board by the gate shows the whole station.',
    deploy: 'Enter the yard',
  },
  intro: { text: 'Follow Juno\'s programme (top left). Blue sections are live. The mimic board shows the station.', time: 8 },
  success: {
    eyebrow: 'Mission complete / Feeder 7 live',
    title: 'NORTH SIDE<br><span>ONLINE.</span>',
    text: 'Forty thousand homes and the tram network have power, and Bus 1 is locked out and earthed for the crews. Halvard\'s story that LODESTAR is to blame for the blackouts just fell apart on every street in Port Calder North.',
  },
  failure: { eyebrow: 'Mission incomplete / retry available', title: 'ARC<br><span>FLASH.</span>', text: 'Breakers before isolators. Isolate both sides, lock them out, prove dead, then earth. And never close anything onto an earthed section.' },

  spawns: [[-2, 29, 0], [2, 29, 0], [-4, 30.5, 0], [4, 30.5, 0]],

  props: [
    { id: 'cbIn1', type: 'switchgear', kind: 'breaker', at: [-9, -5.6], label: 'CB-IN1', style: 'closed' },
    { id: 'isoIn1', type: 'switchgear', kind: 'isolator', at: [-14.2, -5.6], label: 'ISO-IN1', style: 'closed' },
    { id: 'iso71', type: 'switchgear', kind: 'isolator', at: [-12, 19], label: 'ISO 7-1', style: 'closed' },
    { id: 'iso72', type: 'switchgear', kind: 'isolator', at: [12, 19], label: 'ISO 7-2', style: 'open' },
    { id: 'cb7', type: 'switchgear', kind: 'breaker', at: [5, 19], label: 'CB7', style: 'open' },
    { id: 'esB1', type: 'switchgear', kind: 'earth', at: [-15, 26], label: 'ES-B1', style: 'open' },
    { id: 'tpB1', type: 'testpoint', at: [-11, 25.5], node: 'bus1', label: 'TEST · BUS 1' },
    { id: 'mimic', type: 'mimic', at: [0, 23.5], yaw: Math.PI, title: 'KELSO ST · 132/11 kV MIMIC' },
    { id: 'yard', type: 'marker', at: [0, 4] },
  ],

  pickups: [[4, 28, 'ammo'], [-30, -31, 'med'], [-4, -30, 'ammo'], [30, -31, 'med'], [-8, 5, 'ammo'], [8, -5, 'med'], [16, 30, 'ammo']],

  enemies: [
    { type: 'sentry', at: [-6, 22], patrol: [8, 23] },           // south yard, by the gate
    { type: 'sentry', at: [6, -24], patrol: [-6, -24] },          // north yard
    { type: 'lineman', at: [0, 12], patrol: [-14, 12] },          // in the Feeder 7 bay: fried if it lingers once CB7 closes
    { type: 'bulwark', at: [-2, 6], patrol: [12, 6] },
    { type: 'spotter', at: [12, 4], patrol: [-12, 4] },
    { type: 'skimmer', at: [10, 24], patrol: [-8, 22] },
  ],

  onStart: [
    { do: 'radio', who: JUNO, text: 'Kestrel, Juno. Everything on the mimic board by the gate: Bus 1 and Bus 2 are live, Feeder 7 is tripped. Your programme is top left.' },
    { do: 'radio', who: JUNO, text: 'First, kill Bus 1 at its incomer: CB-IN1 in the middle of the yard. Breaker first, always. Then lock it before Halvard closes it again.' },
  ],

  objectives: [
    {
      type: 'switching', name: '01 / Switch Kelso Street', sub: 'Goal: Feeder 7 live from Bus 2 · Bus 1 isolated, locked out and earthed',
      onComplete: [
        { do: 'radio', who: JUNO, text: 'Feeder 7 is back, on Bus 2, and Bus 1 is earthed and locked out. Textbook. It needs forty seconds to pick up the load. Don\'t let them trip it.' },
        { do: 'checkpoint', name: 'Station switched' },
      ],
    },
    {
      type: 'survive', name: '02 / Hold the yard', sub: 'Feeder 7 picking up load', time: 40,
      // Three waves, mostly from where the yard is safe to cross (the south fence and the dead,
      // earthed west lane), so they reach you instead of frying in the live Feeder 7 bay.
      onStart: [{ do: 'spawn', alert: 'cb7', feed: 'Halvard is sending everything at Kelso Street', enemies: [
        { type: 'sentry', at: [12, 31] }, { type: 'sentry', at: [-8, 31] }, { type: 'skimmer', at: [4, 31] }, { type: 'lineman', at: [-27, -20] },
      ] }],
      onComplete: [
        { do: 'radio', who: MARA, text: 'Feeder 7 is carrying the north side. Port Calder North has power.' },
        { do: 'wait', time: 2 },
        { do: 'win' },
      ],
    },
  ],

  triggers: [
    { id: 'in1-open', when: { breaker: ['CB-IN1', false] }, do: [
      { do: 'radio', who: JUNO, text: 'CB-IN1 is open: Bus 1 and the incomer bay are dead. Now lock it, then open ISO-IN1 next to it. Isolators only once the breaker\'s open.' },
      { do: 'spawn', alert: 'cbIn1', feed: 'Skimmers over the north fence', enemies: [{ type: 'skimmer', at: [-10, -31] }, { type: 'skimmer', at: [-6, -31] }] },
    ] },
    { id: 'in1-isolated', when: { locked: 'ISO-IN1' }, do: [
      { do: 'radio', who: JUNO, text: 'Incomer side isolated. Bus 1 still connects to Feeder 7\'s bay through ISO 7-1, down by the gate. Open that and lock it, or your earth will reach further than you think.' },
      { do: 'spawn', alert: 'isoIn1', feed: 'Machines through the north fence', enemies: [{ type: 'sentry', at: [6, -31] }, { type: 'lineman', at: [10, -31] }, { type: 'skimmer', at: [2, -31] }] },
    ] },
    { id: 'iso71-open', when: { breaker: ['ISO 7-1', false] }, do: [
      { do: 'spawn', alert: 'iso71', feed: 'Skimmers at the south-east fence', enemies: [{ type: 'skimmer', at: [14, 31] }, { type: 'skimmer', at: [10, 31] }, { type: 'sentry', at: [12, 30] }] },
    ] },
    { id: 'b1-proven', when: { style: ['tpB1', 'dead'] }, do: [
      { do: 'spawn', alert: 'tpB1', feed: 'Spotter over the north yard', enemies: [{ type: 'spotter', at: [0, -30] }, { type: 'sentry', at: [-4, -31] }] },
    ] },
    { id: 'b1-earthed', when: { breaker: ['ES-B1', true] }, do: [
      { do: 'radio', who: JUNO, text: 'Earth on Bus 1. Lock it on. Then ISO 7-2 and CB7 bring Feeder 7 back from Bus 2.' },
      { do: 'spawn', alert: 'esB1', feed: 'Sentries at the west gate', enemies: [{ type: 'sentry', at: [-30, 30] }, { type: 'lineman', at: [-28, 30] }] },
    ] },
    { id: 'hold-2', when: { hold: 12 }, do: [
      { do: 'spawn', alert: 'cb7', feed: 'Bulwark at the south-west gate', enemies: [{ type: 'bulwark', at: [-24, 30] }, { type: 'skimmer', at: [-12, 31] }, { type: 'skimmer', at: [14, 30] }] },
    ] },
    { id: 'hold-3', when: { hold: 25 }, do: [
      { do: 'radio', who: MARA, text: 'Last push. Fifteen seconds and Feeder 7 is carrying the load on its own. Hold!' },
      { do: 'spawn', alert: 'cb7', feed: 'More machines down the west lane', enemies: [{ type: 'spotter', at: [-25, -10] }, { type: 'lineman', at: [-28, -4] }, { type: 'sentry', at: [-26, 2] }, { type: 'bulwark', at: [6, 31] }] },
    ] },
    { id: 'iso72-closed', when: { breaker: ['ISO 7-2', true] }, do: [
      { do: 'spawn', alert: 'iso72', feed: 'Bulwark at the north-east fence', enemies: [{ type: 'bulwark', at: [14, -31] }, { type: 'skimmer', at: [10, -31] }, { type: 'skimmer', at: [6, -31] }] },
    ] },
    { id: 'f7-live', when: { live: ['f7', true] }, do: [
      { do: 'radio', who: MARA, text: 'Feeder 7 is energised. The south bay is live now; stay out of it, and let them walk into it.' },
      { do: 'spawn', alert: 'cb7', feed: 'Bulwark at the east fence', enemies: [{ type: 'bulwark', at: [16, -31] }, { type: 'skimmer', at: [16, 31] }] },
    ] },
  ],
};
