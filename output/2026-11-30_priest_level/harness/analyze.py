"""레벨 단위 사제 진단 요약 — out/lvNN.json → out/summary.json + 표 출력"""
import json, statistics as st
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent / 'out'
HEALS = ('pri_cure', 'pri_heal', 'pri_regen', 'pri_purify', 'pri_atonement')
NM = {'pri_cure': '힐', 'pri_heal': '힐링라이트', 'pri_judgment': '심판', 'pri_grace': '그레이스', 'pri_haste': '헤이스트', 'pri_regen': '프레이어',
      'pri_penitence': '페니턴스', 'pri_bind': '바인드', 'pri_doom': '둠'}
res = {}
for f in sorted(OUT.glob('lv*.json')):
    d = json.loads(f.read_text(encoding='utf-8'))
    lv = d['lv']; V = d['variants']; cols = d['cols']; rows = d['rows']; A = d['acts']
    c = {k: i for i, k in enumerate(cols)}
    arr = {v: np.array([r[c[v]] for r in rows]) for v in V}
    win = {v: round(float(arr[v].mean()), 3) for v in V}
    dA = arr['as_is'] - arr['archer']; dM = arr['as_is'] - arr['mage']; dS = arr['as_is'] - arr['scarecrow']; aS = arr['archer'] - arr['scarecrow']
    se = lambda x: round(float(x.std(ddof=1) / np.sqrt(len(x))) * 100, 1)
    share = round(float(dS.mean() / aS.mean()), 2) if aS.mean() > 0 else None
    # 빌드 — 고유 + 책(순서 없이)
    by = defaultdict(list)
    for i, r in enumerate(rows):
        key = '+'.join(sorted([NM.get(r[c['innate']], r[c['innate']])] + ([NM.get(r[c['book']], r[c['book']])] if r[c['book']] else [])))
        by[key].append(i)
    builds = {k: {'n': len(ix), 'vsArcher': round(float(dA[ix].mean()) * 100, 1), 'se': se(dA[ix]) if len(ix) > 1 else None, 'vsScare': round(float(dS[ix].mean()) * 100, 1)} for k, ix in sorted(by.items(), key=lambda kv: -len(kv[1]))}
    # 회복을 든 사제(힐 · 힐링라이트 중 하나라도) vs 안 든 사제
    hasHeal = np.array([bool({r[c['innate']], r[c['book']]} & {'pri_cure', 'pri_heal'}) for r in rows])
    heal = {'with': {'n': int(hasHeal.sum()), 'vsArcher': round(float(dA[hasHeal].mean()) * 100, 1) if hasHeal.any() else None},
            'without': {'n': int((~hasHeal).sum()), 'vsArcher': round(float(dA[~hasHeal].mean()) * 100, 1) if (~hasHeal).any() else None}}
    adv = defaultdict(list)
    for i, r in enumerate(rows):
        if r[c['adv']]: adv[r[c['adv']]].append(i)
    advs = {k: {'n': len(ix), 'vsArcher': round(float(dA[ix].mean()) * 100, 1)} for k, ix in adv.items()}
    # 활동 — 그대로 판
    eff = sum(a['healEff'] for a in A); over = sum(a['healOver'] for a in A); taken = sum(a['teamTaken'] for a in A)
    allS = sorted({s for a in A for s in a['casts']})
    rowOf = lambda a: rows[a['t']]
    holds = lambda a, s: s in (rowOf(a)[c['innate']], rowOf(a)[c['book']], rowOf(a)[c['advSkill']])
    castRate = {NM.get(s, s): round(float(np.mean([a['casts'].get(s, 0) for a in A if holds(a, s)])), 2) for s in allS if any(holds(a, s) for a in A)}
    res[lv] = {
        'force': d['force'], 'kit': d['kit'], 'nTeams': len(rows), 'nFights': d['nFights'], 'ms': d['ms'],
        'win': win, 'vsArcher': round(float(dA.mean()) * 100, 1), 'vsArcherSE': se(dA), 'vsMage': round(float(dM.mean()) * 100, 1), 'vsScare': round(float(dS.mean()) * 100, 1),
        'archerVsScare': round(float(aS.mean()) * 100, 1), 'share': share,
        'secMed': round(st.median([a['sec'] for a in A]), 1), 'timeout': round(float(np.mean([a['to'] for a in A])) * 100, 1),
        'healOverPct': round(over / (eff + over) * 100, 1) if eff + over else None, 'healOfTakenPct': round(eff / taken * 100, 1) if taken else None,
        'priestDiesPct': round(float(np.mean([a['dieAt'] is not None for a in A])) * 100, 1),
        'priestFirstDeathPct': round(float(np.mean([a['firstDeath'] == 'priest' for a in A if a['firstDeath']])) * 100, 1),
        'priestDmgPerFight': round(float(np.mean([a['dmg'] for a in A])), 0),
        'castRate': castRate, 'builds': builds, 'heal': heal, 'adv': advs,
    }
(OUT / 'summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print('lv  T1  팀  그대로 허수 궁수 마법  -궁수(±se) -마법  몫   판초 넘침% 회복/받은% 사제죽음% 판당딜')
for lv, r in sorted(res.items()):
    w = r['win']
    print(f"{lv:2d}  {'Y' if r['force'] else '-'}  {r['nTeams']:3d}  {w['as_is']:.3f} {w['scarecrow']:.3f} {w['archer']:.3f} {w['mage']:.3f}  {r['vsArcher']:+5.1f}({r['vsArcherSE']:.1f}) {r['vsMage']:+5.1f}  {r['share']}  {r['secMed']:4.1f} {r['healOverPct']}  {r['healOfTakenPct']}  {r['priestDiesPct']}  {r['priestDmgPerFight']:.0f}")
for lv, r in sorted(res.items()):
    print(f"== lv{lv} builds", {k: (v['n'], v['vsArcher'], v['se']) for k, v in list(r['builds'].items())[:8]})
    print(f"   heal", r['heal'], 'adv', r['adv'])
    print(f"   casts", r['castRate'])
