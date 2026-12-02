"""집계 — out/sw_*NN.json · lgNN.json → out/summary.json + 표
승률 차 = 같은 팀 · 같은 상대 · 같은 시드에서 (바꾼 팀 − 그대로) 평균 %p · se = 짝 차이의 표준오차"""
import json, sys
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent / 'out'
STD = Path(__file__).resolve().parents[2] / '2026-12-01_r622_league' / 'harness' / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제', 'leader': '리더'}
SKR = {'str': '힘', 'agi': '민첩', 'int': '지능', 'vit': '건강', 'luck': '운', 'cha': '매력', 'ldr': '통솔'}
res = {}
for f in sorted(OUT.glob('sw_*.json')):
    if not f.read_text(encoding='utf-8').strip():
        continue
    d = json.loads(f.read_text(encoding='utf-8'))
    lv, c = d['lv'], d['cls']
    base = np.array(d['rows'][0]['scores'])
    rows = {}
    for r in d['rows'][1:]:
        x = np.array(r['scores']) - base
        mv = np.array(r['moved'], dtype=float)
        rows[f"{r['stat']}{r['d']:+d}"] = {'dwin': round(float(x.mean()) * 100, 2), 'se': round(float(x.std(ddof=1) / np.sqrt(len(x))) * 100, 2),
                                         'moved': round(float(mv.mean()), 2), 'n': len(x),
                                         'perPt': round(float(x.mean() * 100 / mv.mean()), 2) if mv.mean() else None}
    # 전직별 — 레벨 50 만 의미(전직 Lv30~)
    adv = {}
    for a in sorted({s['adv'] for s in d['subjects'] if s['adv']}):
        ix = [i for i, s in enumerate(d['subjects']) if s['adv'] == a]
        adv[a] = {'n': len(ix)}
        for r in d['rows'][1:]:
            x = (np.array(r['scores'])[ix] - base[ix])
            adv[a][f"{r['stat']}{r['d']:+d}"] = round(float(x.mean()) * 100, 1)
    st = {k: round(float(np.mean([s['stats'][k] for s in d['subjects']])), 1) for k in d['subjects'][0]['stats']}
    res.setdefault(lv, {})[c] = {'n': len(base), 'baseWin': round(float(base.mean()) * 100, 1), 'meanStats': st,
                                 'crit': round(float(np.mean([s['crit'] for s in d['subjects']])), 3), 'rows': rows, 'adv': adv,
                                 'timeouts': [r['timeouts'] for r in d['rows']], 'ms': d['ms']}
league = {}
for f in sorted(OUT.glob('lg*.json')):
    if not f.read_text(encoding='utf-8').strip():
        continue
    d = json.loads(f.read_text(encoding='utf-8'))
    W = np.array(d['win']); M = d['meta']
    row = {}
    for c in CLS:
        ix = [k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]
        row[c] = round(float(W[ix].mean()) * 100, 1)
    std = STD / f"lp{d['lv']:02d}.json"
    if std.exists():
        s = json.loads(std.read_text(encoding='utf-8'))
        SW, SM = np.array(s['win']), s['meta']
        row['standard'] = {c: round(float(SW[[k for k, m in enumerate(SM) if any(h[0] == c for h in m['h'])]].mean()) * 100, 1) for c in CLS}
    row['timeouts'] = d['timeouts']; row['nFights'] = d['nFights']
    league[d['lv']] = row
(OUT / 'summary.json').write_text(json.dumps({'sweep': res, 'league': league}, ensure_ascii=False, indent=1), encoding='utf-8')

for lv in sorted(league):
    r = league[lv]
    print(f"\n[Lv{lv}] 리그 직업 승률 — 카드 · 도감 넣음 (표준 12-01 물약판)")
    for c in CLS:
        print(f"  {KR[c]} {r[c]:5.1f}" + (f"  (표준 {r['standard'][c]:5.1f})" if 'standard' in r else ''))
for lv in sorted(res):
    print(f"\n[Lv{lv}] 능력치 ±5 → 승률 차 %p (± se)")
    stats = ['str', 'agi', 'int', 'vit', 'luck', 'cha']
    print('       ' + ''.join(f"{KR[c]:>16}" for c in CLS if c in res[lv]))
    for s in stats:
        for dd in ('+5', '-5'):
            key = s + dd
            print(f"{SKR[s]:>3}{dd} " + ''.join(f"{res[lv][c]['rows'][key]['dwin']:+7.1f}±{res[lv][c]['rows'][key]['se']:.1f}({res[lv][c]['rows'][key]['moved']:+.1f})" if c in res[lv] and key in res[lv][c]['rows'] else ' ' * 16 for c in CLS))
    if 'leader' in res[lv]:
        L = res[lv]['leader']['rows']
        print('리더 통솔 ' + '  '.join(f"{k} {v['dwin']:+.1f}±{v['se']:.1f}({v['moved']:+.1f})" for k, v in L.items()))
    print('평균 능력치 ' + ' | '.join(f"{KR[c]} " + ' '.join(f"{SKR[k]}{v}" for k, v in res[lv][c]['meanStats'].items()) for c in CLS if c in res[lv]))
