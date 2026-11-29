// Special Ops / Squad Ops 1 — Dual Control (co-op only, 2-4 players). The grid control floor after
// the campaign: the valley's new grid code needs two-person authorisation for every operation on
// the 400 kV tie-line, and Halvard's last Tallymen still hold the floor. Three pairs of key panels,
// each turned by two different players at the same time (the 'twokey' objective); the first pair
// is at opposite ends of the floor, so the squad has to split up and cover each other.
const JUNO = 'Juno · Valley control', MARA = 'Mara · Ops';
const tally = (x, z) => ({ type: 'tallyman', at: [x, z] });

export default {
  id: 'sq01',
  special: 'squad',
  number: 'SQ-1',
  codename: 'DUAL CONTROL',
  title: 'Dual Control',
  level: 'control',
  environment: 'night',
  loadout: ['rifle', 'dmr', 'shotgun'],
  smokes: 1,
  par: 210,

  briefing: {
    eyebrow: 'Special Ops / Squad Ops 1 · co-op, 2+ players',
    title: 'DUAL<br><span>CONTROL.</span>',
    lede: 'Two keys, two people, one tie-line.',
    body: 'The valley rewrote the grid code after LODESTAR: no single person can switch the 400 kV tie-line any more. Every step takes two keys turned at the same moment, at panels built too far apart for one pair of hands. Halvard\'s last Tallymen are dug in on the control floor and would like the tie-line to stay dead.',
    stages: [
      ['01 / ISOLATORS', 'West and east keys', 'Split up: 56 m apart'],
      ['02 / PROTECTION', 'North bay keys', 'Cover each other'],
      ['03 / MASTER', 'Both master keys', 'Side by side, under fire'],
    ],
    tip: 'Squad Op: a key only turns while another player holds the other key of the pair. Let go and it unwinds. Ping (Z / RB) where you need cover.',
    deploy: 'Deploy squad',
  },
  intro: { text: 'Two players, one at each key. Hold E together.', time: 7 },
  success: {
    eyebrow: 'Squad Op complete / tie-line live',
    title: 'TWO<br><span>KEYS.</span>',
    text: 'Three pairs of keys, turned together under fire. The 400 kV tie-line is live and nobody did it alone, which was the point.',
  },
  failure: { eyebrow: 'Squad Op failed / retry available', title: 'ONE<br><span>KEY SHORT.</span>', text: 'Split up for the first pair and hold both keys at once. If one of you gets pushed off, the turn unwinds; cover each other.' },

  spawns: [[0, 25, 0], [-2, 25, 0], [2, 25, 0], [0, 26.5, 0]],

  props: [
    { id: 'kW', type: 'keypanel', at: [-28, 7], label: 'ISOLATOR W' },
    { id: 'kE', type: 'keypanel', at: [28, 7], label: 'ISOLATOR E' },
    { id: 'kNW', type: 'keypanel', at: [-14, -14.5], label: 'PROTECTION A' },
    { id: 'kNE', type: 'keypanel', at: [14.5, -15], label: 'PROTECTION B' },
    { id: 'kM1', type: 'keypanel', at: [-3, 6], label: 'MASTER 1' },
    { id: 'kM2', type: 'keypanel', at: [3, 6], label: 'MASTER 2' },
    { id: 'floor', type: 'marker', at: [0, 4] },
  ],

  pickups: [[-24, 12, 'ammo'], [24, 12, 'ammo'], [-10, -10, 'med'], [10, -10, 'med'], [0, 18, 'ammo'], [-30, -20, 'med'], [30, -20, 'med']],

  enemies: [
    tally(-26, -2), tally(26, -2),
    { type: 'sentry', at: [-12, -20], patrol: [12, -20] },
    { type: 'bulwark', at: [0, -6], patrol: [0, -2] },
  ],

  onStart: [
    { do: 'radio', who: JUNO, text: 'Squad, Juno. Isolator keys first: one of you at the west end, one at the east. Turn them together and hold.' },
  ],

  objectives: [
    {
      type: 'twokey', name: '01 / Turn the isolator keys', sub: 'One player west, one east', pair: ['kW', 'kE'], time: 3,
      onStart: [{ do: 'spawn', alert: 'floor', feed: 'Tallymen moving on both ends of the floor', enemies: [tally(-30, -24), tally(30, -24), { type: 'skimmer', at: [0, -26] }] }],
      onComplete: [
        { do: 'radio', who: JUNO, text: 'Isolators confirmed. Protection override next, the two north bays.' },
        { do: 'checkpoint', name: 'Isolators' },
      ],
    },
    {
      type: 'twokey', name: '02 / Override protection', sub: 'The two north bays', pair: ['kNW', 'kNE'], time: 3.5,
      onStart: [{ do: 'spawn', alert: 'kNW', feed: 'A Hauler grinds onto the floor', enemies: [{ type: 'hauler', at: [0, -26] }, tally(-30, 20), tally(30, 20), { type: 'mender', at: [4, -26] }] }],
      onComplete: [
        { do: 'radio', who: JUNO, text: 'Protection overridden. Master keys at the central console, side by side. They\'ll throw everything at you.' },
        { do: 'checkpoint', name: 'Protection' },
      ],
    },
    {
      type: 'twokey', name: '03 / Turn the master keys', sub: 'Central console', pair: ['kM1', 'kM2'], time: 4,
      onStart: [{ do: 'spawn', alert: 'kM1', feed: 'Everything Halvard has left', enemies: [tally(-30, -24), tally(30, -24), tally(-30, 20), tally(30, 20), { type: 'bulwark', at: [-10, -26] }, { type: 'bulwark', at: [10, -26] }, { type: 'skimmer', at: [0, -26] }] }],
      onComplete: [
        { do: 'radio', who: MARA, text: 'Tie-line\'s live. Two keys at a time. Good work, squad.' },
        { do: 'wait', time: 2 },
        { do: 'win' },
      ],
    },
  ],
};
