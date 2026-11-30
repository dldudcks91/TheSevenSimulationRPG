"""Lv50 — 원래(lg50 · dm50) vs 모든 영웅 저항 상한(rf50 · rd50)"""
import json
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제'}
res = {}
for tag, name in (('lg', '원래'), ('rh', '저항 50'), ('rf', '풀 저항')):
    d = json.loads((OUT / f'{tag}50.json').read_text(encoding='utf-8'))
    M, W = d['meta'], np.array(d['win'])
    se = lambda ix: float(np.std(W[ix], ddof=1) / np.sqrt(len(ix))) * 100
    row = {}
    for c in CLS:
        ix = [k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]
        row[c] = (round(float(W[ix].mean()) * 100, 1), round(se(ix), 1))
    mc = {n: round(float(W[[k for k, m in enumerate(M) if sum(h[0] == 'mage' for h in m['h']) == n]].mean()) * 100, 1) for n in (0, 1, 2, 3)}
    adv = {}
    for k, m in enumerate(M):
        for h in m['h']:
            if h[0] == 'mage' and h[3]: adv.setdefault(h[3], []).append(k)
    advw = {a: round(float(W[ix].mean()) * 100, 1) for a, ix in adv.items()}
    res[tag] = {'name': name, 'class': row, 'mageCount': mc, 'mageAdv': advw}
    print(name, {KR[c]: v for c, v in row.items()}, '마법사 0/1/2/3:', mc, '갈래:', advw)
for tag in ('dm', 're', 'rd'):
    d = json.loads((OUT / f'{tag}50.json').read_text(encoding='utf-8'))
    A = d['agg']
    g = A['mage']
    print(tag, '마법사 초당', round(g['dealt'] / g['sec'], 1), '타당', round((g['basic'] + g['skill']) / g['hits'], 1), '| 전사 초당', round(A['warrior']['dealt'] / A['warrior']['sec'], 1), '궁수 초당', round(A['archer']['dealt'] / A['archer']['sec'], 1), '| 마법사 피해 종류', {k: round(v / g['dealt'] * 100) for k, v in g['byType'].items()})
    res[tag] = {'mageDps': round(g['dealt'] / g['sec'], 1), 'magePerHit': round((g['basic'] + g['skill']) / g['hits'], 1), 'warriorDps': round(A['warrior']['dealt'] / A['warrior']['sec'], 1), 'archerDps': round(A['archer']['dealt'] / A['archer']['sec'], 1)}
(OUT / 'res_levels_compare.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
