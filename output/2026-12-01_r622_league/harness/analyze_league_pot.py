"""리그 요약 — out/lgNN.json → out/league_summary_pot.json + 표
직업 승률 = 그 직업이 든 팀(1명 이상)의 평균 승률 · 리그 전체 평균 = 50%"""
import json, statistics as st
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제',
      'pri_cure': '힐', 'pri_heal': '힐링라이트', 'pri_judgment': '심판', 'bishop': '비숍', 'black_priest': '검은사제', 'monk': '몽크'}
res = {}
for f in sorted(OUT.glob('lp*.json')):
    d = json.loads(f.read_text(encoding='utf-8'))
    lv = d['lv']; M = d['meta']; W = np.array(d['win'])
    se = lambda x: float(np.std(x, ddof=1) / np.sqrt(len(x))) * 100 if len(x) > 1 else None
    cls = {}
    for c in CLS:
        ix = [k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]
        cls[c] = {'n': len(ix), 'win': round(float(W[ix].mean()) * 100, 1), 'se': round(se(W[ix]), 1)}
    # 직업별 인원수(0 · 1 · 2 · 3)
    cnt = {}
    for c in CLS:
        cnt[c] = {}
        for n in (0, 1, 2, 3):
            ix = [k for k, m in enumerate(M) if sum(h[0] == c for h in m['h']) == n]
            if ix: cnt[c][n] = round(float(W[ix].mean()) * 100, 1)
    # 사제 빌드 · 전직
    pb, pa = defaultdict(list), defaultdict(list)
    for k, m in enumerate(M):
        for h in m['h']:
            if h[0] != 'priest': continue
            pb['+'.join(sorted(KR.get(s, s) for s in (h[1], h[2]) if s))].append(k)
            if h[3]: pa[KR.get(h[3], h[3])].append(k)
    builds = {b: {'n': len(ix), 'win': round(float(W[ix].mean()) * 100, 1), 'se': round(se(W[ix]), 1) if len(ix) > 1 else None} for b, ix in sorted(pb.items())}
    advs = {b: {'n': len(ix), 'win': round(float(W[ix].mean()) * 100, 1), 'se': round(se(W[ix]), 1) if len(ix) > 1 else None} for b, ix in sorted(pa.items())}
    # 조합 승률 — 사제 든 조합
    comp = defaultdict(list)
    for k, m in enumerate(M): comp[m['comp']].append(k)
    comps = {c: round(float(W[ix].mean()) * 100, 1) for c, ix in comp.items()}
    res[lv] = {'force': d['force'], 'N': d['N'], 'K': d['K'], 'nFights': d['nFights'], 'timeouts': d['timeouts'], 'ms': d['ms'], 'secMed': round(st.median(d['secs']), 1),
               'kit': d['kit'], 'class': cls, 'count': cnt, 'priestBuilds': builds, 'priestAdv': advs, 'comps': comps}
(OUT / 'league_summary_pot.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print('lv  ' + '  '.join(f'{KR[c]}' for c in CLS) + '   (그 직업이 든 팀 승률 % · ±se)   판초')
for lv, r in sorted(res.items()):
    print(f"{lv:2d}  " + '  '.join(f"{r['class'][c]['win']:4.1f}±{r['class'][c]['se']:.1f}" for c in CLS) + f"   {r['secMed']}  to{r['timeouts']}")
print('\n사제 0명 / 1명 팀 승률')
for lv, r in sorted(res.items()):
    print(lv, r['count']['priest'], ' 마법사 0/1/2:', r['count']['mage'], ' 궁수:', r['count']['archer'])
print('\n사제 빌드 · 전직')
for lv, r in sorted(res.items()):
    print(lv, {k: (v['n'], v['win'], v['se']) for k, v in r['priestBuilds'].items()}, {k: (v['n'], v['win'], v['se']) for k, v in r['priestAdv'].items()})
print('\n사제 든 조합')
for lv, r in sorted(res.items()):
    print(lv, sorted(((v, c) for c, v in r['comps'].items() if 'priest' in c), reverse=True))
