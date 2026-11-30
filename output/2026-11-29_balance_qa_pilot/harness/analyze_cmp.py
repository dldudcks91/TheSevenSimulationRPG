"""두 리그 비교 — 사용: python analyze_cmp.py <앞 접두> <뒤 접두> <출력 이름>  (예: comp_opt_ comp_opt1p_ summary_opt1p)
뒤 리그의 조합이 앞 리그의 부분집합일 때 — 같은 조합의 승률 변화 · 직업 · 죄종 · 갈래 몫 · 순위 안정."""
import json, sys, statistics as st
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
LV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
SINS = ['wrath', 'envy', 'greed', 'sloth', 'gluttony', 'lust', 'pride']
A_PRE, B_PRE, NAME = sys.argv[1], sys.argv[2], sys.argv[3]


def score(won, to):
    return 0.5 if to else float(won)


def spearman(a, b):
    ra = np.argsort(np.argsort(a)); rb = np.argsort(np.argsort(b))
    return float(np.corrcoef(ra, rb)[0, 1])


def league(d):
    N, meta, F, CLS = d['N'], d['meta'], d['fights'], d['classes']
    pts = np.zeros(N); games = np.zeros(N); att = []; secs = []; tos = 0; same = 0
    for i, j, iw, im, s1, to1, jw, jm, s2, to2, idl, jdl in F:
        a = score(iw, to1); b = score(jw, to2)
        pts[i] += a + 1 - b; pts[j] += 1 - a + b; games[i] += 2; games[j] += 2
        att += [a, b]; secs += [s1, s2]; tos += to1 + to2
        same += 1 if (a > 0.5) != (b > 0.5) else 0
    wr = pts / games
    comps = sorted({m['comp'] for m in meta}, key=lambda c: min(x['ci'] for x in meta if x['comp'] == c))
    byComp = {c: [k for k, m in enumerate(meta) if m['comp'] == c] for c in comps}
    cw = {c: float(np.mean(wr[ix])) for c, ix in byComp.items()}
    h1 = [float(np.mean(wr[[k for k in ix if meta[k]['r'] < 4]])) for ix in byComp.values()]
    h2 = [float(np.mean(wr[[k for k in ix if meta[k]['r'] >= 4]])) for ix in byComp.values()]
    grand = float(np.mean(wr))
    between = float(np.mean([(cw[meta[k]['comp']] - grand) ** 2 for k in range(N)]))
    X = np.array([[sum(1 for h in m['heroes'] if h['cls'] == c) for c in CLS] for m in meta], float)
    beta, *_ = np.linalg.lstsq(X, wr, rcond=None)
    pres = {c: [round(float(np.mean(wr[X[:, i] > 0])), 3), round(float(np.mean(wr[X[:, i] == 0])), 3)] for i, c in enumerate(CLS)}
    Xs = np.array([[sum(1 for h in m['heroes'] if h['sin'] == s) for s in SINS] for m in meta], float)
    sbeta, *_ = np.linalg.lstsq(Xs, wr, rcond=None)
    branches = sorted({h['adv'] for m in meta for h in m['heroes'] if h['adv']})
    adv = None
    if branches:
        Xb = np.array([[sum(1 for h in m['heroes'] if h['adv'] == b) for b in branches] for m in meta], float)
        bb, *_ = np.linalg.lstsq(Xb, wr, rcond=None)
        adv = {b: round(float(v), 3) for b, v in zip(branches, bb)}
    return {'cw': cw, 'comps': comps, 'N': N, 'nComps': len(comps),
            'secMed': round(st.median(secs), 1), 'timeout': round(tos / len(secs), 4),
            'attackerWin': round(float(np.mean(att)), 4), 'sideIndependent': round(same / len(F), 3),
            'compShare': round(between / float(np.var(wr)), 3), 'splitHalfR': round(float(np.corrcoef(h1, h2)[0, 1]), 3),
            'compSpread': [round(min(cw.values()), 3), round(max(cw.values()), 3)],
            'beta': {c: round(float(b), 3) for c, b in zip(CLS, beta)}, 'presence': pres,
            'sinBeta': {s: round(float(b), 3) for s, b in zip(SINS, sbeta)}, 'adv': adv}


res = {}; rates = {}
for t in TIERS:
    pa, pb = OUT / f'{A_PRE}{t}.txt', OUT / f'{B_PRE}{t}.txt'
    if not (pa.exists() and pb.exists()):
        continue
    La = league(json.loads(pa.read_text(encoding='utf-8'))); Lb = league(json.loads(pb.read_text(encoding='utf-8')))
    common = [c for c in Lb['comps'] if c in La['cw']]
    rates[t] = [Lb['cw'][c] for c in Lb['comps']]
    dByP = defaultdict(list)
    for c in common:
        dByP[c.split('+').count('priest')].append(Lb['cw'][c] - La['cw'][c])
    res[t] = {
        'lv': LV[t],
        'A': {k: v for k, v in La.items() if k not in ('cw', 'comps')},
        'B': {k: v for k, v in Lb.items() if k not in ('cw', 'comps')},
        'rankAvsB': round(spearman([La['cw'][c] for c in common], [Lb['cw'][c] for c in common]), 3),
        'deltaByPriestCount': {k: round(float(np.mean(v)), 3) for k, v in sorted(dByP.items())},
        'Btop': sorted(((round(v, 3), c) for c, v in Lb['cw'].items()), reverse=True)[:6],
        'Bbottom': sorted(((round(v, 3), c) for c, v in Lb['cw'].items()))[:6],
        'BcompAll': {c: round(v, 3) for c, v in Lb['cw'].items()},
    }
ts = [t for t in TIERS if t in res]
res['_rankStabilityB'] = {f'{a}->{b}': round(spearman(rates[a], rates[b]), 3) for a, b in zip(ts, ts[1:])}
if 'bronze' in rates and 'champion' in rates:
    res['_rankStabilityB']['bronze->champion'] = round(spearman(rates['bronze'], rates['champion']), 3)
(OUT / f'{NAME}.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for t in ts:
    r = res[t]
    print(f"== {t} Lv{r['lv']}  comps {r['A']['nComps']}->{r['B']['nComps']}  rankAvsB {r['rankAvsB']}  dByPriest {r['deltaByPriestCount']}")
    for k in ('A', 'B'):
        s = r[k]
        print(f"  {k}: sec {s['secMed']} to {s['timeout']} att {s['attackerWin']} sideInd {s['sideIndependent']} compShare {s['compShare']} splitR {s['splitHalfR']} spread {s['compSpread']}")
        print(f"     beta {s['beta']}")
        print(f"     presence {s['presence']}")
        print(f"     sinBeta {s['sinBeta']}")
        if s['adv']:
            print(f"     adv {s['adv']}")
    print('  Btop', r['Btop'])
    print('  Bbottom', r['Bbottom'])
print('rankB', res['_rankStabilityB'])
