import json, sys, statistics as S
from pathlib import Path
H = Path(__file__).resolve().parent
d = json.loads((H.parent / 'out' / 'gall.txt').read_text(encoding='utf-8'))
out = d['out']
MISSION = {1: 9500, 2: 1000, 3: 1800, 4: 1000, 5: 1500}
med = lambda xs: S.median(xs) if xs else 0
print('seeds', len(out), 'finished normal', sum(1 for o in out if o['ch'].get('5', {}).get('endMin')))
print('ch | n | min | kill | comm(n) | sale | mission(csv) | bot mission | lvEnd')
for c in range(1, 6):
    rows = [o['ch'][str(c)] for o in out if str(c) in o['ch'] and o['ch'][str(c)].get('endMin') is not None]
    print(c, len(rows), round(med([r['min'] for r in rows])), round(med([r['kill'] for r in rows])),
          f"{med([r['comm'] for r in rows]):.0f}({med([r['commN'] for r in rows]):.0f})",
          round(med([r['sale'] for r in rows])), MISSION[c], med([r['mission'] for r in rows]),
          round(med([r['lvEnd'] for r in rows]), 1))
