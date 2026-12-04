"""챕터보스 첫 도전 승 % 를 도착 파티 Lv 구간별로 — 갈래 · 11-06 나란히. argv[1] = chapter_clear 폴더"""
import glob, json, sys, statistics as st
from pathlib import Path
from collections import defaultdict
sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(sys.argv[1])
OUT = ROOT / 'out'; OLD = ROOT.parent / '2026-11-06_normal_verify' / 'out'

def load(tag, d):
    rows = []
    for f in glob.glob(str(d / f'{tag}_*-*.txt')):
        t = Path(f).read_text(encoding='utf-8').strip()
        if t: rows += json.loads(t)['rows']
    return rows

SETS = [('S', OUT, 'S 책 하나 · 스킬 Lv1'), ('Q', OUT, 'Q 책'),('X0', OUT, 'X0 책 · 마스터리 끔'), ('P', OUT, 'P 책 안 읽음'), ('P', OLD, '11-06 책 안 읽음')]
data = [(nm, load(t, d)) for t, d, nm in SETS]
for ch in (1, 3, 4, 5):
    sid = ch * 1000 + 51
    print(f'\n## {ch}장 보스 — 도착 Lv 구간: 첫 승 % (판 수)\n')
    tab = {}
    for nm, rows in data:
        b = defaultdict(list)
        for r in rows:
            c = next((c for c in r['cells'] if c['id'] == sid), None)
            if c is None or c.get('first') is None: continue
            b[int(c['lvA'])].append(c['first'])
        tab[nm] = b
    lvs = sorted({k for b in tab.values() for k in b})
    print('| Lv | ' + ' | '.join(nm for nm, _ in data) + ' |')
    print('|---|' + '---:|' * len(data))
    for lv in lvs:
        cells = []
        for nm, _ in data:
            xs = tab[nm].get(lv, [])
            cells.append(f'{100 * st.mean(xs):.0f} ({len(xs)})' if len(xs) >= 8 else (f'· ({len(xs)})' if xs else ''))
        print(f'| {lv} | ' + ' | '.join(cells) + ' |')
