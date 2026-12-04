"""normal.html 을 시드 묶음으로 나눠 동시에 돌린다 — 결과 ../out/<tag>_<a>-<b>.txt
사용: python run_chunks.py <tag> <첫 시드> <끝 시드> <묶음 크기> <동시 수> <포트> "<추가 질의>"
예: python run_chunks.py P 1 400 20 8 8872 "farm=10&patience=10&pcap=60"
"""
import subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
HERE = Path(__file__).resolve().parent
tag, a, b, size, par, port, extra = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6], sys.argv[7]
chunks = [(s, min(b, s + size - 1)) for s in range(a, b + 1, size)]
def one(c):
    name = f'{tag}_{c[0]}-{c[1]}'
    if (HERE.parent / 'out' / (name + '.done')).exists() and 'DONE' in (HERE.parent / 'out' / (name + '.done')).read_text(encoding='utf-8'):
        return name, 'skip'
    t0 = time.time()
    for k in range(3):   # 요청이 걸려 끊긴 묶음(HARNESS STALL)은 두 번까지 다시 연다 (12-04)
        r = subprocess.run(['python', str(HERE / 'run_page.py'), name, f'dev/normal.html?seeds={c[0]}-{c[1]}&{extra}', 'DONE,FAIL', '#sim', port, '5400'],
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
        last = (r.stdout.strip().splitlines() or [''])[-1]
        if 'HARNESS STALL' not in last: break
    return name, round(time.time() - t0), f'try {k + 1}', last, r.stderr.strip()[-300:]
with ThreadPoolExecutor(par) as ex:
    for res in ex.map(one, chunks):
        print(*res, flush=True)
