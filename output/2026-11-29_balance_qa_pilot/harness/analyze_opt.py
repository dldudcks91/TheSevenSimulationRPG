"""맞춘 장비 짝 비교 — comp_<tier>.txt(무작위 장비) 와 comp_opt_<tier>.txt(맞춘 장비 · 같은 팀 · 같은 시드)를 나란히. 사용: python analyze_opt.py"""
import json, statistics as st
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
LV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
SINS = ['wrath', 'envy', 'greed', 'sloth', 'gluttony', 'lust', 'pride']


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
        pts[i] += a; pts[j] += 1 - a; pts[j] += b; pts[i] += 1 - b
        games[i] += 2; games[j] += 2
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
    Xs = np.array([[sum(1 for h in m['heroes'] if h['sin'] == s) for s in SINS] for m in meta], float)
    sbeta, *_ = np.linalg.lstsq(Xs, wr, rcond=None)
    branches = sorted({h['adv'] for m in meta for h in m['heroes'] if h['adv']})
    adv = None
    if branches:
        Xb = np.array([[sum(1 for h in m['heroes'] if h['adv'] == b) for b in branches] for m in meta], float)
        bb, *_ = np.linalg.lstsq(Xb, wr, rcond=None)
        adv = {b: round(float(v), 3) for b, v in zip(branches, bb)}
    return {
        'wr': wr, 'cw': cw, 'comps': comps,
        'secMed': round(st.median(secs), 1), 'timeout': round(tos / len(secs), 4),
        'attackerWin': round(float(np.mean(att)), 4), 'sideIndependent': round(same / len(F), 3),
        'compShare': round(between / float(np.var(wr)), 3), 'splitHalfR': round(float(np.corrcoef(h1, h2)[0, 1]), 3),
        'compSpread': [round(min(cw.values()), 3), round(max(cw.values()), 3)],
        'beta': {c: round(float(b), 3) for c, b in zip(CLS, beta)},
        'sinBeta': {s: round(float(b), 3) for s, b in zip(SINS, sbeta)},
        'adv': adv, 'classes': CLS,
    }


res = {}
rates = {'base': {}, 'opt': {}}
for t in TIERS:
    pb, po = OUT / f'comp_{t}.txt', OUT / f'comp_opt_{t}.txt'
    if not (pb.exists() and po.exists()):
        continue
    db = json.loads(pb.read_text(encoding='utf-8')); do = json.loads(po.read_text(encoding='utf-8'))
    # 같은 팀인지 — 직업 · 죄종 · 고유 · 책 · 갈래가 같아야 짝 비교다
    keys = lambda m: [(h['cls'], h['sin'], h['innate'], h['book'], h['adv']) for h in m['heroes']]
    mism = sum(1 for a, b in zip(db['meta'], do['meta']) if sorted(keys(a)) != sorted(keys(b)))
    Lb, Lo = league(db), league(do)
    rates['base'][t] = [Lb['cw'][c] for c in Lb['comps']]
    rates['opt'][t] = [Lo['cw'][c] for c in Lo['comps']]
    CLS = Lo['classes']
    # 장비 상승 — 직업별 HP · 초당 데미지 비 (맞춘 ÷ 무작위) · 제 죄종 장비 수 · 죄종 마스터리 T2+ 랭크
    H = [h for m in do['meta'] for h in m['heroes']]
    up = {}
    for c in CLS:
        hs = [h for h in H if h['cls'] == c]
        up[c] = {'hp': round(float(np.mean([h['hp'] / h['hp0'] for h in hs])), 3), 'dps': round(float(np.mean([h['dps'] / h['dps0'] for h in hs if h['dps0'] > 0])), 3)}
    own = {'base': round(float(np.mean([h['own0'] for h in H])), 2), 'opt': round(float(np.mean([h['own'] for h in H])), 2),
           'opt6': round(float(np.mean([h['own'] >= 6 for h in H])), 3), 'base6': round(float(np.mean([h['own0'] >= 6 for h in H])), 3)}
    ownBySin = {s: round(float(np.mean([h['own'] for h in H if h['sin'] == s])), 2) for s in SINS}
    sinR = {'base': round(float(np.mean([h['sinRanks0'] for h in H])), 2), 'opt': round(float(np.mean([h['sinRanks'] for h in H])), 2)}
    # 조합 승률 변화 — 같은 조합의 맞춘 − 무작위
    dComp = {c: round(Lo['cw'][c] - Lb['cw'][c], 3) for c in Lo['comps']}
    res[t] = {
        'lv': LV[t], 'mismatchTeams': mism, 'nFights': do['nFights'], 'fightMs': do['fightMs'], 'buildMs': do['buildMs'],
        'base': {k: v for k, v in Lb.items() if k not in ('wr', 'cw', 'comps', 'classes')},
        'opt': {k: v for k, v in Lo.items() if k not in ('wr', 'cw', 'comps', 'classes')},
        'compRankBaseVsOpt': round(spearman(rates['base'][t], rates['opt'][t]), 3),
        'gearUp': up, 'ownSin': own, 'ownBySin': ownBySin, 'sinRanks': sinR,
        'compMoveTop': sorted(((v, c) for c, v in dComp.items()), reverse=True)[:5],
        'compMoveBottom': sorted(((v, c) for c, v in dComp.items()))[:5],
        'optTop': sorted(((round(v, 3), c) for c, v in Lo['cw'].items()), reverse=True)[:5],
        'optBottom': sorted(((round(v, 3), c) for c, v in Lo['cw'].items()))[:5],
    }
ts = [t for t in TIERS if t in res]
res['_rankStability'] = {k: {f'{a}->{b}': round(spearman(rates[k][a], rates[k][b]), 3) for a, b in zip(ts, ts[1:])} for k in ('base', 'opt')}
for k in ('base', 'opt'):
    if 'bronze' in rates[k] and 'champion' in rates[k]:
        res['_rankStability'][k]['bronze->champion'] = round(spearman(rates[k]['bronze'], rates[k]['champion']), 3)
(OUT / 'summary_opt.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for t in ts:
    r = res[t]
    print(f"== {t} Lv{r['lv']}  mismatch {r['mismatchTeams']}  fights {r['nFights']}  rankBvO {r['compRankBaseVsOpt']}")
    for k in ('base', 'opt'):
        s = r[k]
        print(f"  {k}: sec {s['secMed']} to {s['timeout']} att {s['attackerWin']} sideInd {s['sideIndependent']} compShare {s['compShare']} splitR {s['splitHalfR']} spread {s['compSpread']}")
        print(f"     beta {s['beta']}")
        print(f"     sinBeta {s['sinBeta']}")
        if s['adv']:
            print(f"     adv {s['adv']}")
    print('  gearUp', r['gearUp'])
    print('  ownSin', r['ownSin'], 'bySin', r['ownBySin'], 'sinRanks', r['sinRanks'])
    print('  move+', r['compMoveTop'][:3], 'move-', r['compMoveBottom'][:3])
print('rank', res['_rankStability'])
