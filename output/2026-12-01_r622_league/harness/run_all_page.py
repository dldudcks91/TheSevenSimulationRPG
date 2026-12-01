"""레벨 여럿을 동시에 n 개씩 — python run_all.py <r> <par> <lv,lv,...> [t1max] [tag] [extra]"""
import subprocess, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
r, par = sys.argv[1], int(sys.argv[2])
lvs = sys.argv[3].split(',')
t1max = sys.argv[4] if len(sys.argv) > 4 else '30'
tag = sys.argv[5] if len(sys.argv) > 5 else 'lv'
extra = sys.argv[6] if len(sys.argv) > 6 else ''
page = sys.argv[7] if len(sys.argv) > 7 else 'priest_lv.html'
todo = list(lvs); live = []
t0 = time.time()
while todo or live:
    while todo and len(live) < par:
        lv = todo.pop(0)
        live.append((lv, subprocess.Popen([sys.executable, str(HERE / 'dump_one.py'), lv, r, t1max, tag, extra, page], stdout=open(HERE / 'out' / f'log_{tag}{int(lv):02d}.txt', 'w'), stderr=subprocess.STDOUT)))
    time.sleep(5)
    for x in live[:]:
        if x[1].poll() is not None:
            live.remove(x)
            print('done lv', x[0], 'rc', x[1].returncode, round(time.time() - t0), flush=True)
print('ALL', round(time.time() - t0), flush=True)
