"""예비 측정 분석 — comp_<tier>.txt 여섯을 읽어 요약 JSON 하나로. 사용: python analyze.py"""
import json, statistics as st
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
LV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
FRONT = {'warrior', 'knight'}


def score(won, to):
    """공격 쪽 점수 — 시간 초과 = 0.5"""
    return 0.5 if to else float(won)


def spearman(a, b):
    ra = np.argsort(np.argsort(a)); rb = np.argsort(np.argsort(b))
    return float(np.corrcoef(ra, rb)[0, 1])


summary = {}
compRates = {}
for t in TIERS:
    p = OUT / f'comp_{t}.txt'
    if not p.exists():
        continue
    d = json.loads(p.read_text(encoding='utf-8'))
    N, meta, F, CLS = d['N'], d['meta'], d['fights'], d['classes']
    pts = np.zeros(N); games = np.zeros(N)
    marg = np.zeros(N)
    att = []; secs = []; tos = 0; same = 0
    share = {c: [] for c in CLS}
    for i, j, iw, im, s1, to1, jw, jm, s2, to2, idl, jdl in F:
        a = score(iw, to1); b = score(jw, to2)
        pts[i] += a; pts[j] += 1 - a; games[i] += 1; games[j] += 1
        pts[j] += b; pts[i] += 1 - b; games[j] += 1; games[i] += 1
        marg[i] += im - jm; marg[j] += jm - im
        att += [a, b]; secs += [s1, s2]; tos += to1 + to2
        same += 1 if (a > 0.5) != (b > 0.5) else 0   # i 가 공격해 이기고 j 가 공격해 지면 = 자리 무관 같은 승자
        for dl, side in ((idl, i), (jdl, j)):
            tot = sum(dl) or 1
            for h, v in zip(meta[side]['heroes'], dl):
                share[h['cls']].append(v / tot)
    wr = pts / games
    mg = marg / games
    # 조합별
    comps = sorted({m['comp'] for m in meta}, key=lambda c: min(x['ci'] for x in meta if x['comp'] == c))
    byComp = {c: [k for k, m in enumerate(meta) if m['comp'] == c] for c in comps}
    cw = {c: float(np.mean(wr[ix])) for c, ix in byComp.items()}
    half1 = [float(np.mean(wr[[k for k in ix if meta[k]['r'] < 4]])) for c, ix in byComp.items()]
    half2 = [float(np.mean(wr[[k for k in ix if meta[k]['r'] >= 4]])) for c, ix in byComp.items()]
    compRates[t] = [cw[c] for c in comps]
    # 분산 나누기 — 팀 승률 분산 중 조합이 설명하는 몫
    grand = float(np.mean(wr))
    between = float(np.mean([(cw[meta[k]['comp']] - grand) ** 2 for k in range(N)]))
    total = float(np.var(wr))
    # 직업 몫 — 팀 승률 = Σ 직업 수 × β (절편 없음)
    X = np.array([[sum(1 for h in m['heroes'] if h['cls'] == c) for c in CLS] for m in meta], float)
    beta, *_ = np.linalg.lstsq(X, wr, rcond=None)
    # 직업 있음 / 없음
    presence = {}
    for ci, c in enumerate(CLS):
        has = X[:, ci] > 0
        presence[c] = [float(np.mean(wr[has])), float(np.mean(wr[~has]))]
    # 전열 수
    frontN = {}
    for k, m in enumerate(meta):
        f = sum(1 for h in m['heroes'] if h['cls'] in FRONT)
        frontN.setdefault(f, []).append(wr[k])
    # 전직 갈래 몫 (Lv30 이상)
    adv = None
    branches = sorted({h['adv'] for m in meta for h in m['heroes'] if h['adv']})
    if branches:
        Xb = np.array([[sum(1 for h in m['heroes'] if h['adv'] == b) for b in branches] for m in meta], float)
        bb, *_ = np.linalg.lstsq(Xb, wr, rcond=None)
        # 같은 직업 안 갈래 차 — 갈래 하나를 든 영웅 수로 가중한 단순 평균도
        adv = {b: {'beta': round(float(v), 3), 'n': int(Xb[:, i].sum())} for i, (b, v) in enumerate(zip(branches, bb))}
    # 고유 스킬 몫 — 직업 안에서 고유별 영웅 평균 팀 승률 − 그 직업 평균
    innate = {}
    for c in CLS:
        rows = [(h['innate'], wr[k]) for k, m in enumerate(meta) for h in m['heroes'] if h['cls'] == c]
        base = float(np.mean([v for _, v in rows]))
        ids = sorted({i for i, _ in rows})
        innate[c] = {i: [round(float(np.mean([v for x, v in rows if x == i])) - base, 3), sum(1 for x, _ in rows if x == i)] for i in ids}
    summary[t] = {
        'lv': LV[t], 'N': N, 'nFights': d['nFights'], 'fps': round(d['nFights'] / d['fightMs'] * 1000, 1),
        'secMed': round(st.median(secs), 1), 'secP90': round(float(np.percentile(secs, 90)), 1), 'timeout': tos / len(secs),
        'attackerWin': round(float(np.mean(att)), 4), 'sideIndependent': round(same / len(F), 3),
        'teamWr': {'p10': round(float(np.percentile(wr, 10)), 3), 'p50': round(float(np.median(wr)), 3), 'p90': round(float(np.percentile(wr, 90)), 3)},
        'compShare': round(between / total, 3),
        'splitHalfR': round(float(np.corrcoef(half1, half2)[0, 1]), 3),
        'beta': {c: round(float(b), 3) for c, b in zip(CLS, beta)},
        'presence': {c: [round(x, 3) for x in v] for c, v in presence.items()},
        'frontN': {k: round(float(np.mean(v)), 3) for k, v in sorted(frontN.items())},
        'dealtShare': {c: round(float(np.mean(v)), 3) for c, v in share.items() if v},
        'compTop': sorted(((round(v, 3), c) for c, v in cw.items()), reverse=True)[:5],
        'compBottom': sorted(((round(v, 3), c) for c, v in cw.items()))[:5],
        'compAll': {c: round(v, 3) for c, v in cw.items()},
        'compSpread': [round(min(cw.values()), 3), round(max(cw.values()), 3)],
        'adv': adv, 'innate': innate,
    }

ts = [t for t in TIERS if t in compRates]
rank = {f'{a}->{b}': round(spearman(compRates[a], compRates[b]), 3) for a, b in zip(ts, ts[1:])}
if 'bronze' in compRates and 'champion' in compRates:
    rank['bronze->champion'] = round(spearman(compRates['bronze'], compRates['champion']), 3)
summary['_rankStability'] = rank
(OUT / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding='utf-8')
for t in ts:
    s = summary[t]
    print(t, s['lv'], 'fps', s['fps'], 'sec', s['secMed'], 'to', round(s['timeout'], 4), 'att', s['attackerWin'], 'sideInd', s['sideIndependent'],
          'compShare', s['compShare'], 'splitR', s['splitHalfR'], 'spread', s['compSpread'])
    print('  beta', s['beta'])
    print('  presence', s['presence'])
    print('  frontN', s['frontN'], 'dealtShare', s['dealtShare'])
    print('  top', s['compTop'][:3], 'bottom', s['compBottom'][:3])
    if s['adv']:
        print('  adv', s['adv'])
print('rank', rank)
