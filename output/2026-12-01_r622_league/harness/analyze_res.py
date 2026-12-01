"""저항 고정 실험 — 모든 영웅의 화염 · 냉기 · 전기 저항 = 값 (rNN · 물약 · 표준) vs 원래(lp)"""
import json
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = dict(warrior='전사', knight='기사', archer='궁수', mage='마법사', priest='사제')
def lg(tag, lv):
    f = OUT / f'{tag}{lv:02d}.json'
    if not f.exists(): return None
    d = json.loads(f.read_text(encoding='utf-8')); M = d['meta']; W = np.array(d['win'])
    cls = {c: float(W[[k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]].mean()) * 100 for c in CLS}
    cnt = {n: float(W[[k for k, m in enumerate(M) if sum(h[0] == 'mage' for h in m['h']) == n]].mean()) * 100 for n in (0, 1, 2, 3)}
    return {'class': cls, 'mage': cnt, 'to': d['timeouts']}
res = {}
for lv in (25, 35, 50):
    res[lv] = {}
    for tag in ('lp', 'r50', 'r55', 'r60', 'r65', 'r70', 'r75'):
        x = lg(tag, lv)
        if x: res[lv][tag] = x
    print(f'== Lv{lv}')
    print('조건 | ' + ' | '.join(KR[c] for c in CLS) + ' | 마법사 0 · 1 · 2 · 3명')
    for tag, x in res[lv].items():
        mark = lambda v: f'{v:.1f}' + ('*' if not 45 <= v <= 55 else '')
        print(('원래' if tag == 'lp' else tag[1:] + '%'), '|', ' | '.join(mark(x['class'][c]) for c in CLS), '|', ' · '.join(f"{x['mage'][n]:.0f}" for n in (0, 1, 2, 3)))
(OUT / 'res_sweep.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
