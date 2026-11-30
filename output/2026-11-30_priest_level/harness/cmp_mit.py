"""원래 판(dm) vs 방어 · 저항 0 판(mz) — 직업별 타당 피해 · 초당 피해 · 감소로 깎인 몫"""
import json
from pathlib import Path
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사'}
def load(tag, lv):
    d = json.loads((OUT / f'{tag}{lv:02d}.json').read_text(encoding='utf-8'))
    A, ST = d['agg'], d['stat']
    o = {}
    for c in CLS:
        g = A[c]
        o[c] = {'perHit': (g['basic'] + g['skill']) / g['hits'], 'dps': g['dealt'] / g['sec'], 'def': ST[c]['def'] / ST[c]['n'], 'res': ST[c]['res'] / ST[c]['n']}
    return o
res = {}
for lv in (5, 25, 50):
    a, z = load('dm', lv), load('mz', lv)
    res[lv] = {}
    print(f'== Lv{lv}  직업 · 타당(원래 → 감소0) · 남은 몫 · 초당(원래 → 감소0)')
    for c in CLS:
        keep = a[c]['perHit'] / z[c]['perHit']
        res[lv][c] = {'perHit': round(a[c]['perHit'], 1), 'perHit0': round(z[c]['perHit'], 1), 'keep': round(keep, 2), 'dps': round(a[c]['dps'], 1), 'dps0': round(z[c]['dps'], 1)}
        print(f"  {KR[c]:4s} {a[c]['perHit']:7.1f} → {z[c]['perHit']:7.1f}  남는몫 {keep:.2f}   {a[c]['dps']:6.1f} → {z[c]['dps']:6.1f}")
(OUT / 'mit_compare.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
