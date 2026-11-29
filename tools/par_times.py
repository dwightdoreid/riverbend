"""Measures each mission's fastest walking-pace completion with tools/partimes.js (headless Chrome).

    python3 tools/par_times.py              # all missions, 4 at a time
    python3 tools/par_times.py m05 m12      # just these
    python3 tools/par_times.py -j 2         # 2 at a time

Prints each mission's raw autopilot report (JSON), then a table of suggested par times:

    base = autopilot time + fight allowance;  par = base x SLACK, rounded up to 15 s

Fights aren't simulated (machines in the way are removed and logged), so each kill outside a timed
phase (survive, hold, sync, uplink: the clock runs anyway) adds OVERHEAD + hp / DPS seconds; bosses
use BOSS_DPS + BOSS_OVERHEAD, and shootable objective targets hp / DPS + 5. Mission 15 is stealth:
its walking time is doubled for crouching. Copy the suggested values into PAR in src/game/medals.js.
"""
import json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('RB_WINDOW', '320,180')   # tiny window: rendering is the slow part on CPU
import smoke_test as st

SLACK, DPS, OVERHEAD, BOSS_DPS, BOSS_OVERHEAD = 1.5, 70, 3, 35, 20
TIMED = {'survive', 'hold', 'sync', 'uplink'}
BOSSES = {'Spillway Warden', 'Ironwalker', 'LODESTAR Core'}
STEALTH = {'m15'}

def suggest(r):
    fights = 0
    for typ, name, hp in r['log']:
        if name in BOSSES: fights += hp / BOSS_DPS + BOSS_OVERHEAD
        elif typ in TIMED: continue
        elif name.startswith('target:'): fights += hp / DPS + 5
        else: fights += OVERHEAD + hp / DPS
    floor = r['time'] * (2 if r['id'] in STEALTH else 1)
    return floor, fights, int(math.ceil((floor + fights) * SLACK / 15) * 15)

def measure(httpd, mid, timeout=1500):
    proc, profile, cdp = st.launch(f'http://127.0.0.1:{httpd.server_address[1]}/index.html?partimes={mid}')
    try:
        end = time.time() + timeout
        while time.time() < end:
            try:
                if cdp.eval('document.title') == 'PARTIMES DONE':
                    return json.loads(cdp.eval("document.getElementById('partimes-result').textContent"))
            except Exception:
                pass
            time.sleep(2)
        return {'id': mid, 'crash': 'timed out'}
    finally:
        proc.kill()

def main():
    args = sys.argv[1:]
    jobs = 4
    if '-j' in args:
        k = args.index('-j'); jobs = int(args[k + 1]); del args[k:k + 2]
    ids = args or [f'm{n:02d}' for n in range(1, 21)]
    httpd = st.serve()
    results = []
    with ThreadPoolExecutor(jobs) as ex:
        for r in ex.map(lambda m: measure(httpd, m), ids):
            print(json.dumps(r), flush=True); results.append(r)
    mmss = lambda s: f'{int(s) // 60}:{int(s) % 60:02d}'
    print(f'\n{"mission":8} {"walk":>6} {"fights":>6} {"par":>6}')
    for r in results:
        if r.get('result') != 'won': print(f'{r["id"]:8} did not finish: {r.get("stall") or r.get("crash")}'); continue
        floor, fights, par = suggest(r)
        print(f'{r["id"]:8} {mmss(floor):>6} {mmss(fights):>6} {mmss(par):>6}   ({par} s)')

if __name__ == '__main__':
    main()
