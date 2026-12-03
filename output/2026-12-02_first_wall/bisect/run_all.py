"""사본마다 early.html?seeds=<범위> 를 돌린다 — 동시에 N 개 · 결과 = ../out/bis_<번호>_<커밋>.txt
사용: python run_all.py <seeds> <동시 수> <포트> [번호,...]
"""
import subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
HERE = Path(__file__).resolve().parent
seeds, par, port = sys.argv[1], int(sys.argv[2]), sys.argv[3]
tags = sorted(p.name for p in (HERE / 'src').iterdir() if p.is_dir())
if len(sys.argv) > 4:
    want = set(sys.argv[4].split(','))
    tags = [t for t in tags if t.split('_')[0] in want]
RUN = HERE.parent / 'harness' / 'run_page.py'
def one(tag):
    t0 = time.time()
    r = subprocess.run(['python', str(RUN), 'bis_' + tag, f'{tag}/dev/early.html?seeds={seeds}', 'DONE,FAIL', '#sim', port, '1500'],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    return tag, round(time.time() - t0), r.stdout.strip().splitlines()[-1:] , r.stderr.strip()[-300:]
with ThreadPoolExecutor(par) as ex:
    for res in ex.map(one, tags):
        print(*res, flush=True)
