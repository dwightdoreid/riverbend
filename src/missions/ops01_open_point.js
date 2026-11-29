// Special Ops / Operations 1 — Open Point. Kelso Street again, after the campaign: a cable fault on
// Section 2 of Feeder A has tripped CB-A and three sections of Port Calder are dark. Isolate the
// faulted section at both ends, lock it out, prove it dead and earth both ends for the cable crew,
// then restore the healthy sections: Section 1 from Feeder A, Section 3 back-fed from Feeder B by
// closing the normally-open point (NOP). Closing anything onto the fault trips it straight back.
const JUNO = 'Juno · Valley control', MARA = 'Mara · Ops';
const WEST = [-32, -30, -18, 30], EAST = [18, -30, 32, 30], NORTH = [-18, -16, 18, -8];

export default {
  id: 'ops01',
  special: 'ops',
  number: 'OP-1',
  codename: 'OPEN POINT',
  title: 'Open Point',
  level: 'kelso',
  environment: 'night',
  loadout: ['rifle', 'shotgun', 'pistol'],
  smokes: 1,
  par: 240,

  //  GRID A ─CB-A─ SECTION 1 ─SW1─ SECTION 2 (fault) ─SW2─ SECTION 3 ─NOP─ FEEDER B
  //                                 ES-2A  test  ES-2B
  switching: {
    voice: JUNO,
    sources: ['gridA', 'fb'],
    nodes: {
      gridA: { label: 'Grid A' },
      s1: { label: 'Section 1', zone: WEST },
      s2: { label: 'Section 2', zone: NORTH, fault: true, faultAt: [0, -12] },
      s3: { label: 'Section 3', zone: EAST },
      fb: { label: 'Feeder B' },
    },
    devices: {
      'CB-A': { kind: 'breaker', prop: 'cbA', a: 'gridA', b: 's1' },
      'SW1': { kind: 'isolator', prop: 'sw1', a: 's1', b: 's2' },
      'SW2': { kind: 'isolator', prop: 'sw2', a: 's2', b: 's3' },
      'NOP': { kind: 'breaker', prop: 'nop', a: 's3', b: 'fb' },
      'ES-2A': { kind: 'earth', prop: 'es2a', a: 's2' },
      'ES-2B': { kind: 'earth', prop: 'es2b', a: 's2' },
    },
    goal: {
      closed: ['CB-A', 'NOP', 'ES-2A', 'ES-2B'], open: ['SW1', 'SW2'],
      locked: ['SW1', 'SW2', 'ES-2A', 'ES-2B'], live: ['s1', 's3'],
    },
    programme: [
      { op: 'open', dev: 'SW1' }, { op: 'lock', dev: 'SW1' },
      { op: 'open', dev: 'SW2' }, { op: 'lock', dev: 'SW2' },
      { op: 'prove', node: 's2' },
      { op: 'close', dev: 'ES-2A' }, { op: 'lock', dev: 'ES-2A' },
      { op: 'close', dev: 'ES-2B' }, { op: 'lock', dev: 'ES-2B' },
      { op: 'close', dev: 'CB-A' }, { op: 'close', dev: 'NOP' },
    ],
    faultTripText: 'That\'s the fault! Section 2 is still connected. Open SW1 and SW2 first, then restore around it.',
    faultText: 'You energised the earths on Section 2 and Kelso Street tripped. Isolate first, then earth, and leave the switches locked open.',
    dps: 30,
    diagram: {
      nodes: {
        gridA: [[40, 200, 150, 200]], s1: [[182, 200, 330, 200]],
        s2: [[380, 200, 620, 200], [430, 200, 430, 232], [570, 200, 570, 232]],
        s3: [[670, 200, 790, 200]], fb: [[832, 200, 980, 200]],
      },
      devices: { 'CB-A': [166, 200, 'h'], 'SW1': [355, 200, 'h'], 'SW2': [645, 200, 'h'], 'NOP': [816, 200, 'h'], 'ES-2A': [430, 257, 'v'], 'ES-2B': [570, 257, 'v'] },
      tests: { tp2: [490, 300] },
      labels: [['GRID A', 40, 182], ['SECTION 1', 205, 182], ['SECTION 2 · ⚡ FAULT', 410, 160], ['SECTION 3', 690, 182], ['FEEDER B', 850, 182], ['NORMALLY OPEN', 760, 240]],
      status: [['s1', 'SECTION 1'], ['s2', 'SECTION 2'], ['s3', 'SECTION 3']],
    },
  },

  briefing: {
    eyebrow: 'Special Ops / Operations 1',
    title: 'OPEN<br><span>POINT.</span>',
    lede: 'A cable fault, three dark sections, and a crew waiting to dig.',
    body: 'The valley runs on people now, not LODESTAR. Tonight a cable on Section 2 of Feeder A failed and CB-A tripped, taking Sections 1 to 3 of Port Calder with it. Isolate the faulted section at both ends, lock it out, prove it dead and earth it for the cable crew. Then get the healthy sections back: Section 1 from Feeder A, and Section 3 from Feeder B through the normally-open point. Something else is still roaming the yard.',
    stages: [
      ['01 / ISOLATE', 'Section 2, both ends', 'SW1 and SW2, locked'],
      ['02 / EARTH', 'Prove dead, then earth', 'ES-2A and ES-2B'],
      ['03 / RESTORE', 'CB-A, then the NOP', 'Back-feed Section 3'],
    ],
    tip: 'Close anything onto the faulted section and protection trips it straight back, with a flash where you stand. Isolate the fault on both sides before restoring. The mimic board by the gate shows the feeder.',
    deploy: 'Start switching',
  },
  intro: { text: 'Section 2 is faulted. Isolate it on both sides before you restore anything.', time: 7 },
  success: {
    eyebrow: 'Operation complete / Sections 1 and 3 restored',
    title: 'BACK<br><span>FED.</span>',
    text: 'Section 1 is on Feeder A, Section 3 is back-fed from Feeder B, and the cable crew has an earthed, locked-out Section 2 to dig into. Port Calder barely noticed.',
  },
  failure: { eyebrow: 'Operation failed / retry available', title: 'TRIPPED.', text: 'Open SW1 and SW2 and lock them, prove Section 2 dead, earth both ends, and only then close CB-A and the NOP.' },

  spawns: [[-2, 29, 0], [2, 29, 0], [-4, 30.5, 0], [4, 30.5, 0]],

  props: [
    { id: 'cbA', type: 'switchgear', kind: 'breaker', at: [-9, -5.6], label: 'CB-A', style: 'open' },
    { id: 'sw1', type: 'switchgear', kind: 'isolator', at: [-14.2, -5.6], label: 'SW1', style: 'closed' },
    { id: 'sw2', type: 'switchgear', kind: 'isolator', at: [14.2, -5.6], label: 'SW2', style: 'closed' },
    { id: 'nop', type: 'switchgear', kind: 'breaker', at: [12, 19], label: 'NOP', style: 'open' },
    { id: 'es2a', type: 'switchgear', kind: 'earth', at: [-12, -24], label: 'ES-2A', style: 'open' },
    { id: 'es2b', type: 'switchgear', kind: 'earth', at: [12, -24], label: 'ES-2B', style: 'open' },
    { id: 'tp2', type: 'testpoint', at: [0, -19.5], node: 's2', label: 'TEST · SECTION 2' },
    { id: 'mimic', type: 'mimic', at: [0, 23.5], yaw: Math.PI, title: 'KELSO ST · FEEDER A / B' },
    { id: 'yard', type: 'marker', at: [0, 4] },
  ],

  pickups: [[4, 28, 'ammo'], [-30, -31, 'med'], [-4, -30, 'ammo'], [30, -31, 'med'], [-8, 5, 'ammo'], [8, -5, 'med'], [16, 30, 'ammo']],

  enemies: [
    { type: 'sentry', at: [-6, 22], patrol: [8, 23] },
    { type: 'sentry', at: [6, -26], patrol: [-6, -26] },
    { type: 'bulwark', at: [-2, 6], patrol: [12, 6] },
    { type: 'spotter', at: [12, 4], patrol: [-12, 4] },
    { type: 'skimmer', at: [10, 24], patrol: [-8, 22] },
  ],

  onStart: [
    { do: 'radio', who: JUNO, text: 'Kestrel, Juno at valley control. CB-A tripped on a cable fault in Section 2. Don\'t touch CB-A until that section is cut out on both sides.' },
    { do: 'radio', who: JUNO, text: 'Your programme is top left. SW1 first, in the middle of the yard. Everything on Feeder A is dead right now, so the isolators are safe to open.' },
  ],

  objectives: [
    {
      type: 'switching', name: '01 / Isolate the fault, restore the rest',
      sub: 'Goal: Section 2 isolated, locked and earthed at both ends · Sections 1 and 3 restored',
      onComplete: [
        { do: 'radio', who: JUNO, text: 'Sections 1 and 3 are back, and Section 2 is earthed both ends for the crew. Hold the yard until they\'re on site.' },
        { do: 'checkpoint', name: 'Sections restored' },
      ],
    },
    {
      type: 'survive', name: '02 / Hold until the cable crew arrives', sub: 'Crew on the way', time: 30,
      onStart: [{ do: 'spawn', alert: 'yard', feed: 'Rogue machines converge on the yard', enemies: [
        { type: 'sentry', at: [12, 31] }, { type: 'sentry', at: [-8, 31] }, { type: 'skimmer', at: [4, 31] }, { type: 'lineman', at: [-4, -31] }, { type: 'bulwark', at: [0, -31] },
      ] }],
      onComplete: [
        { do: 'radio', who: MARA, text: 'Cable crew\'s through the gate. Nice switching, Kestrel.' },
        { do: 'wait', time: 2 },
        { do: 'win' },
      ],
    },
  ],

  triggers: [
    { id: 'sw1-locked', when: { locked: 'SW1' }, do: [
      { do: 'radio', who: JUNO, text: 'One end isolated. SW2 next, the other side of the yard.' },
      { do: 'spawn', alert: 'sw1', feed: 'Machines through the north fence', enemies: [{ type: 'skimmer', at: [-10, -31] }, { type: 'sentry', at: [-6, -31] }] },
    ] },
    { id: 'sw2-locked', when: { locked: 'SW2' }, do: [
      { do: 'radio', who: JUNO, text: 'Section 2 is isolated. Prove it dead at the test point by the north bays, then earth both ends.' },
      { do: 'spawn', alert: 'sw2', feed: 'Skimmers over the east fence', enemies: [{ type: 'skimmer', at: [16, -31] }, { type: 'skimmer', at: [12, -31] }, { type: 'lineman', at: [8, -31] }] },
    ] },
    { id: 's2-proven', when: { style: ['tp2', 'dead'] }, do: [
      { do: 'spawn', alert: 'tp2', feed: 'A Spotter over the north yard', enemies: [{ type: 'spotter', at: [0, -30] }, { type: 'sentry', at: [4, -31] }] },
    ] },
    { id: 's2-earthed', when: { locked: 'ES-2B' }, do: [
      { do: 'radio', who: JUNO, text: 'Earthed and locked both ends. Now you can restore: CB-A for Section 1, then the NOP by the gate for Section 3.' },
      { do: 'spawn', alert: 'es2b', feed: 'A Bulwark at the west gate', enemies: [{ type: 'bulwark', at: [-24, 30] }, { type: 'skimmer', at: [-12, 31] }] },
    ] },
    { id: 's1-live', when: { live: ['s1', true] }, do: [
      { do: 'radio', who: MARA, text: 'Section 1 is live: the west lane is hot again. Stay out of it.' },
    ] },
  ],
};
