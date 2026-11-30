"""저항 몰빵 분석 — mres_<tier>.txt. 사용: python analyze_mres.py"""
import json
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
LV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
MAGE_BR = ('fire_mage', 'frost_mage', 'thunder_mage')
res = {}
for t in TIERS:
    p = OUT / f'mres_{t}.txt'
    if not p.exists():
        continue
    d = json.loads(p.read_text(encoding='utf-8'))
    A, B, C = d['A'], d['B'], d['C']
    rA = np.array(d['rowsA'], float); rC = np.array(d['rowsC'], float)
    resAvg = lambda key: round(float(np.mean([np.mean(list(h.values())) for b in B for h in b[key]])), 1)
    resMin = lambda key: round(float(np.mean([min(h.values()) for b in B for h in b[key]])), 1)
    ratio = lambda a, b: round(float(np.mean([x / y for bb in B for x, y in zip(bb[a], bb[b]) if y > 0])), 3)
    # A 승률 (B 보통 · B 저항) — 행의 점수는 두 판 합
    aN, aX = float(rA[:, 2].mean() / 2), float(rA[:, 3].mean() / 2)
    cN, cX = float(rC[:, 2].mean() / 2), float(rC[:, 3].mean() / 2)
    byA = defaultdict(lambda: [[], []])
    for si, bi, n, x in d['rowsA']:
        byA[A[int(si)]['comp']][0].append(n / 2); byA[A[int(si)]['comp']][1].append(x / 2)
    # 갈래별 — A 팀의 마법사 갈래 묶음
    byBr = defaultdict(lambda: [[], []])
    for si, bi, n, x in d['rowsA']:
        brs = sorted(b for b in A[int(si)]['adv'] if b in MAGE_BR)
        if brs:
            byBr['+'.join(brs)][0].append(n / 2); byBr['+'.join(brs)][1].append(x / 2)
    # B 쪽 — 마법사를 가진 B 인가
    byBm = defaultdict(lambda: [[], []])
    for si, bi, n, x in d['rowsA']:
        k = 'B에 마법사' if 'mage' in B[int(bi)]['comp'].split('+') else 'B에 마법사 없음'
        byBm[k][0].append(1 - n / 2); byBm[k][1].append(1 - x / 2)
    res[t] = {
        'lv': LV[t], 'nA': len(A), 'nB': len(B), 'nC': len(C), 'nFights': d['nFights'], 'ms': d['ms'],
        'resAvg': {'normal': resAvg('resN'), 'stack': resAvg('resX')}, 'resMin': {'normal': resMin('resN'), 'stack': resMin('resX')},
        'hpRatio': ratio('hpX', 'hpN'), 'dpsRatio': ratio('dpsX', 'dpsN'),
        'A_vs_B': {'normal': round(aN, 3), 'stack': round(aX, 3)},
        'C_vs_B': {'normal': round(cN, 3), 'stack': round(cX, 3)},
        'byAcomp': {k: [round(float(np.mean(v[0])), 3), round(float(np.mean(v[1])), 3)] for k, v in byA.items()},
        'byBranch': {k: [round(float(np.mean(v[0])), 3), round(float(np.mean(v[1])), 3), len(v[0]) // len(B)] for k, v in sorted(byBr.items())},
        'B_vs_A_byBmage': {k: [round(float(np.mean(v[0])), 3), round(float(np.mean(v[1])), 3)] for k, v in byBm.items()},
    }
(OUT / 'mres_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for t, r in res.items():
    print(f"== {t} Lv{r['lv']}  A{r['nA']} B{r['nB']} C{r['nC']} fights {r['nFights']}")
    print('  res avg', r['resAvg'], 'min', r['resMin'], 'hp x', r['hpRatio'], 'dps x', r['dpsRatio'])
    print('  A vs B', r['A_vs_B'], '  C vs B', r['C_vs_B'])
    print('  byAcomp', r['byAcomp'])
    print('  byBranch', r['byBranch'])
    print('  B_vs_A_byBmage', r['B_vs_A_byBmage'])
