"""리그 실험 비교 — 태그별(lg 원래 · xm 방어저항0 · xn 마법사 빗나감 · xb 둘 다) 직업이 든 팀 승률 · 마법사 인원별"""
import json
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제'}
TAGS = [('lg', '원래'), ('xm', '방어·저항 0'), ('xn', '마법사 빗나감'), ('xb', '둘 다')]
res = {}
for lv in (25, 50):
    res[lv] = {}
    print(f'== Lv{lv}   ' + '  '.join(KR[c] for c in CLS) + '   | 마법사 0/1/2/3명 팀')
    for tag, name in TAGS:
        d = json.loads((OUT / f'{tag}{lv:02d}.json').read_text(encoding='utf-8'))
        M, W = d['meta'], np.array(d['win'])
        row = {c: round(float(W[[k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]].mean()) * 100, 1) for c in CLS}
        mc = {n: round(float(W[[k for k, m in enumerate(M) if sum(h[0] == 'mage' for h in m['h']) == n]].mean()) * 100, 1) for n in (0, 1, 2, 3)}
        res[lv][tag] = {'name': name, 'class': row, 'mageCount': mc}
        print(f"  {name:10s} " + '  '.join(f'{row[c]:4.1f}' for c in CLS) + f"   | {mc[0]} / {mc[1]} / {mc[2]} / {mc[3]}")
(OUT / 'league_experiments.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
