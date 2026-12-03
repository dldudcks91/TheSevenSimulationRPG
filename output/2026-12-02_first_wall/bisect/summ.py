"""bis_*.txt 를 한 표로 — 1-1 III(1013) 첫 도전 짐 · 사제 있음/없음 · 첫 도전 때 평균 레벨 · 1-1 I · II 첫 도전 승 · 물약 사용
사용: python -I summ.py [접두=bis_]
"""
import json, sys
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8')
OUT = Path(__file__).resolve().parent.parent / 'out'
pre = sys.argv[1] if len(sys.argv) > 1 else 'bis_'
print('ver | n | 1013 첫짐 | 사제O 짐 | 사제X 짐 | 첫도전 Lv | 1011·1012 첫승 | 물약 중앙')
for f in sorted(OUT.glob(pre + '*.txt')):
    try: d = json.loads(f.read_text(encoding='utf-8'))
    except Exception as e: print(f.stem, 'ERR', e); continue
    rows = d['rows']
    def cell(r, cid): return next((c for c in r['cells'] if c['id'] == cid), None)
    first = [(r, cell(r, 1013)) for r in rows]
    first = [(r, c) for r, c in first if c and c['first'] is not None]
    lose = [r for r, c in first if c['first'] == 0]
    pri = [(r, c) for r, c in first if 'priest' in r['cls']]
    npri = [(r, c) for r, c in first if 'priest' not in r['cls']]
    pl = sum(1 for r, c in pri if c['first'] == 0); nl = sum(1 for r, c in npri if c['first'] == 0)
    lv = sorted(c['lv0'] for r, c in first if c.get('lv0') is not None)
    w11 = sum(1 for r in rows if (cell(r, 1011) or {}).get('first') == 1); w12 = sum(1 for r in rows if (cell(r, 1012) or {}).get('first') == 1)
    pots = sorted(r['cnt']['potUsed'] for r in rows)
    print(f"{f.stem[len(pre):]} | {len(rows)} | {len(lose)} = {100*len(lose)/max(1,len(first)):.1f}% | {pl}/{len(pri)} | {nl}/{len(npri)} | {lv[len(lv)//2] if lv else '-'} | {w11} · {w12} | {pots[len(pots)//2]}")
