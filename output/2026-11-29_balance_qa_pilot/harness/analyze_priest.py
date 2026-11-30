"""사제 진단 분석 — priest_<tier>.txt. 사용: python analyze_priest.py"""
import json, statistics as st
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion']
LV = {'bronze': 5, 'silver': 15, 'gold': 25, 'platinum': 35, 'diamond': 45, 'champion': 50}
HEALS = ('pri_cure', 'pri_heal', 'pri_regen', 'pri_purify', 'pri_atonement')
res = {}
for t in TIERS:
    p = OUT / f'priest_{t}.txt'
    if not p.exists():
        continue
    d = json.loads(p.read_text(encoding='utf-8'))
    V = d['variants']; rows = d['rows']; A = d['acts']
    col = {v: 6 + i for i, v in enumerate(V)}
    mean = {v: round(float(np.mean([r[col[v]] for r in rows])), 3) for v in V}
    # 스킬별 — 그 스킬을 고유 · 책 · 전직 스킬로 든 사제 팀의 (그대로 − 허수아비) · (그대로 − 궁수) 평균
    by = defaultdict(lambda: {'n': 0, 'vsScare': [], 'vsArcher': [], 'vsMage': []})
    skillsOf = defaultdict(set)
    for a in A:
        pass
    for r in rows:
        ci, comp, rr, innate, book, adv = r[:6]
        for slot, sid in (('innate', innate), ('book', book)):
            if not sid:
                continue
            k = f'{slot}:{sid}'
            by[k]['n'] += 1
            by[k]['vsScare'].append(r[col['as_is']] - r[col['scarecrow']])
            by[k]['vsArcher'].append(r[col['as_is']] - r[col['archer']])
            by[k]['vsMage'].append(r[col['as_is']] - r[col['mage']])
        if adv:
            k = f'adv:{adv}'
            by[k]['n'] += 1
            by[k]['vsScare'].append(r[col['as_is']] - r[col['scarecrow']])
            by[k]['vsArcher'].append(r[col['as_is']] - r[col['archer']])
            by[k]['vsMage'].append(r[col['as_is']] - r[col['mage']])
    bySkill = {k: {'n': v['n'], 'vsScare': round(float(np.mean(v['vsScare'])), 3), 'vsArcher': round(float(np.mean(v['vsArcher'])), 3), 'vsMage': round(float(np.mean(v['vsMage'])), 3)} for k, v in sorted(by.items())}
    # 그대로 판의 활동
    secs = [a['sec'] for a in A]
    casts = defaultdict(list)
    for a in A:
        for s in set(list(a['casts'].keys())):
            pass
    allS = sorted({s for a in A for s in a['casts']})
    castRate = {s: round(float(np.mean([a['casts'].get(s, 0) for a in A if s in (a['innate'], a['book'], a['advSkill'])])), 2) for s in allS}
    heal = [a for a in A if any(s in HEALS for s in (a['innate'], a['book'], a['advSkill']))]
    eff = sum(a['healEff'] for a in heal); over = sum(a['healOver'] for a in heal)
    taken = sum(a['teamTaken'] for a in heal)
    perSkillEff = defaultdict(float)
    for a in heal:
        for s, v in a['healBySkill'].items():
            perSkillEff[s] += v
    # 회복 한 번이 아군 최대 HP 합의 몇 % 를 채우나 (실제 채운 양 · 시전 수로 나눔)
    perCast = {}
    for s in HEALS:
        hs = [a for a in A if s in (a['innate'], a['book'], a['advSkill']) and a['casts'].get(s)]
        if hs:
            perCast[s] = {'effPerCastPctTeam': round(float(np.mean([a['healBySkill'].get(s, 0) / a['casts'][s] / a['allyHpMax'] for a in hs])) * 100, 1),
                          'castsPerFight': round(float(np.mean([a['casts'][s] for a in hs])), 2)}
    lost = [a for a in A if not a['won']]
    res[t] = {
        'lv': LV[t], 'nTeams': len(rows), 'nFights': d['nFights'], 'ms': d['ms'],
        'winRate': mean,
        'secMed': round(st.median(secs), 1),
        'healOverPct': round(over / (eff + over) * 100, 1) if eff + over else None,
        'healOfTakenPct': round(eff / taken * 100, 1) if taken else None,
        'perCast': perCast,
        'priestDiesPct': round(float(np.mean([a['dieAt'] is not None for a in A])) * 100, 1),
        'priestFirstDeathPct': round(float(np.mean([a['firstDeath'] == 'priest' for a in A if a['firstDeath']])) * 100, 1),
        'priestDieAtMed': round(st.median([a['dieAt'] for a in A if a['dieAt'] is not None]), 1) if any(a['dieAt'] is not None for a in A) else None,
        'priestDmgPerFight': round(float(np.mean([a['dmg'] for a in A])), 0),
        'castRate': castRate,
        'bySkill': bySkill,
    }
(OUT / 'priest_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for t, r in res.items():
    print(f"== {t} Lv{r['lv']} teams {r['nTeams']} fights {r['nFights']} sec {r['secMed']}")
    print('  win', r['winRate'])
    print('  healOver%', r['healOverPct'], 'healOfTaken%', r['healOfTakenPct'], 'perCast', r['perCast'])
    print('  priestDies%', r['priestDiesPct'], 'firstDeath%', r['priestFirstDeathPct'], 'dieAtMed', r['priestDieAtMed'], 'dmg/fight', r['priestDmgPerFight'])
    print('  castRate', r['castRate'])
    for k, v in r['bySkill'].items():
        print(f"   {k:28s} n{v['n']:3d}  vsScare {v['vsScare']:+.3f}  vsArcher {v['vsArcher']:+.3f}  vsMage {v['vsMage']:+.3f}")
