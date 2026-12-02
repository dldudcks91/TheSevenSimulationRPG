"""작업 여럿을 동시에 par 개씩 — python run_all.py <par> <r> <lv,lv> [k]
작업 = 레벨마다 리그 1 + 직업 5 스윕 + 리더 통솔 1 · 태그 = lg · sw_<직업> · sw_leader"""
import subprocess, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent
par, r = int(sys.argv[1]), sys.argv[2]
lvs = sys.argv[3].split(',')
k = sys.argv[4] if len(sys.argv) > 4 else '60'
jobs = []
for lv in lvs:
    for c in ['warrior', 'knight', 'archer', 'mage', 'priest', 'leader']:
        jobs.append((lv, f'sw_{c}_', f'part=sweep&cls={c}&k={k}'))
    jobs.append((lv, 'lg', f'part=league&k={k}'))
todo = list(jobs); live = []
t0 = time.time()
while todo or live:
    while todo and len(live) < par:
        lv, tag, extra = todo.pop(0)
        log = open(HERE / 'out' / f'log_{tag}{int(lv):02d}.txt', 'w')
        live.append(((lv, tag), subprocess.Popen([sys.executable, str(HERE / 'run_one.py'), lv, r, '50', tag, extra, 'stat_sweep.html'], stdout=log, stderr=subprocess.STDOUT)))
    time.sleep(5)
    for x in live[:]:
        if x[1].poll() is not None:
            live.remove(x)
            print('done', x[0], 'rc', x[1].returncode, round(time.time() - t0), flush=True)
print('ALL', round(time.time() - t0), flush=True)
