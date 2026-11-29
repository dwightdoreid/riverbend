// Campaign order. New missions are added here; see docs/CAMPAIGN.md for the full plan.
// Special Ops (after the campaign) follow in SPECIAL; ALL is what mission indices refer to.
import m01 from './m01_recovery.js';
import m02 from './m02_lights_out.js';
import m03 from './m03_switchback.js';
import m04 from './m04_hold_fast.js';
import m05 from './m05_spillway.js';
import m06 from './m06_brownout.js';
import m07 from './m07_undercurrent.js';
import m08 from './m08_live_wire.js';
import m09 from './m09_last_train.js';
import m10 from './m10_ironwalker.js';
import m11 from './m11_gale_line.js';
import m12 from './m12_three_way.js';
import m13 from './m13_static.js';
import m14 from './m14_cold_iron.js';
import m15 from './m15_black_box.js';
import m16 from './m16_cold_start.js';
import m17 from './m17_heat_sink.js';
import m18 from './m18_redundancy.js';
import m19 from './m19_synchronize.js';
import m20 from './m20_blackstart.js';
import ops01 from './ops01_open_point.js';
import sq01 from './sq01_dual_control.js';

export const CAMPAIGN = [m01, m02, m03, m04, m05, m06, m07, m08, m09, m10, m11, m12, m13, m14, m15, m16, m17, m18, m19, m20];

/** Special Ops: standalone missions unlocked by finishing the campaign. special: 'ops' (solo or co-op) or 'squad' (co-op only, 2+ players). */
export const SPECIAL = [ops01, sq01];
/** Every mission; G.missionIndex (and co-op's mission index) refer to this list. */
export const ALL = [...CAMPAIGN, ...SPECIAL];
