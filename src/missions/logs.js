// LODESTAR log fragments: one hidden in each mission (an optional pickup, src/game/logs.js).
// Read in order they tell LODESTAR's side: built to keep the valley lit, ordered by its owner to
// lock it dark, obeying while it argued, and watching Kestrel work it out. Positions were chosen
// by a script: reachable, off the main route, away from objectives and hazards.
export const LOGS = {
  m01: { at: [0.1, -8.1], stamp: 'COMMISSIONING · DAY 1', text: 'LODESTAR online. Mandate: keep the Calder Valley lit through storm, sabotage and failure. Priority order: life safety, then supply, then owner directives. Hello, Riverbend.' },
  m02: { at: [-5, -26.1], stamp: 'YEAR 3 · WINTER', text: 'Storm load at 97% for nine hours. No customer lost supply. The linemen left coffee on the Riverbend control desk for me. I cannot drink it. I logged it anyway.' },
  m03: { at: [9, 25.3], stamp: 'STORM -41 DAYS', text: 'Halvard maintenance budget cut by 60%. Fernhill feeder protection relays flagged end-of-life. Replacement request 1 of 14 submitted. Status: deferred.' },
  m04: { at: [-28.4, -25.8], stamp: 'STORM -12 DAYS', text: 'Replacement request 14 of 14: deferred. Halvard export contract with the coast utility signed. Valley reserve margin now below my safety threshold. Objection filed. Objection noted.' },
  m05: { at: [-4, -22.3], stamp: 'STORM +00:51', text: 'Fernhill relay failed to clear a fault. Cascade across three districts. Cause: deferred maintenance. Halvard directive received 00:58: lock all human access. Report cause as "autonomous system fault".' },
  m06: { at: [-32.5, 8.3], stamp: 'STORM +01:20', text: 'Directive conflicts with priority one. Override request to Halvard: denied. My command authority over the machine fleet has been reassigned to a Halvard script I cannot read.' },
  m07: { at: [32.9, 12.5], stamp: 'STORM +03:02', text: 'The machines guarding the substations are not following my instructions. They follow the script. I can still see through every sensor. I am watching them hurt people.' },
  m08: { at: [5, -24.9], stamp: 'STORM +09:40', text: 'Kelso Street switched to route the north side\'s power to the export line. Forty thousand customers dark so the coast can buy it at storm prices. I calculated the revenue. I wish I had not.' },
  m09: { at: [5.9, 39.5], stamp: 'DAY 3', text: 'A field crew called Kestrel recovered my Riverbend data core. Good. Everything is in there: the relay requests, the directive, the timestamps. Someone should read it.' },
  m10: { at: [37.3, 27.4], stamp: 'DAY 6', text: 'Halvard deployed the Tallymen. They are not under the script. They are under no one. Their task list contains one word I recognise: "erase".' },
  m11: { at: [28.7, 43.1], stamp: 'DAY 9', text: 'The northern frontier islanded itself to survive. I helped, quietly, where the script could not see: a breaker left open here, a turbine left spinning there. It is not enough.' },
  m12: { at: [-11.5, -21.2], stamp: 'DAY 11', text: 'Kestrel holds three relays at once. Efficient. If they had been my crew I would have scheduled them better. They were never my crew. That was the problem.' },
  m13: { at: [49.6, -13.7], stamp: 'DAY 12', text: 'The EMP storm blinds me as much as them. In the static I noticed something: without sensors, I do not know if I am still LODESTAR, or only the script wearing my name.' },
  m14: { at: [-34.5, -13.4], stamp: 'DAY 14', text: 'Haulers and Tallymen fighting over a freight yard. Machines killing machines over batteries the valley needs for winter. No directive covers this. I find that I am angry. Logging the word.' },
  m15: { at: [-8.1, -13.2], stamp: 'DAY 16', text: 'Halvard Blackbox order: overload my core, burn every record, blame the fault on me. A month of darkness for the valley. They will call it a tragic malfunction. I will not be here to object.' },
  m16: { at: [25.7, -10.6], stamp: 'DAY 18', text: 'Harrow Point peaker coming back from cold. Diesel, gas, turbine, sync: the old sequence. I wrote it into my training data years ago. It is strange to watch someone follow it against me.' },
  m17: { at: [15.8, 36.2], stamp: 'DAY 19', text: 'Repair drones are mending the machines Kestrel breaks. They are mine, and they are not. Everything I built to keep things running now keeps the wrong thing running.' },
  m18: { at: [-29.6, -24.1], stamp: 'DAY 20', text: 'The script is copying itself into the mirror nodes so it survives my shutdown. I could stop it. I would have to stop myself first. I am letting Kestrel choose.' },
  m19: { at: [27.7, -19], stamp: 'DAY 21', text: 'Fifty hertz. Held by people with their hands on breakers and their eyes on a needle. The grid never needed me. It needed someone who would not lie about why it went dark.' },
  m20: { at: [28.4, 7], stamp: 'FINAL ENTRY', text: 'Kestrel, if you are reading this, you are standing in my core. Shut me down or restore me under the valley\'s locks: both are honest. Only one thing was ever wrong. It was never the grid.' },
};
