"""영웅별 저항 · 방어 분포 — out/stNN.json → out/res_summary.json + 표
마법 깎임 = 원소마다 min(저항, 상한) 의 평균(마법사 피해가 세 원소에 고루 나간다 — 실측 화염 31~35 · 냉기 26~31 · 전기 36~42%)
물리 깎임 = 방어 / (방어 + K)"""
import json
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
EL = ['fire', 'cold', 'lightning']
res = {}
print('Lv | 원소 저항: 평균 · 중앙 · 0인 비율 · 50%↑ 비율 · 상한 | 마법 깎임 | 방어 평균(전열/후열) · 물리 깎임(전열/후열) | 피해감소')
for f in sorted(OUT.glob('st*.json'), key=lambda p: int(p.stem[2:])):
    d = json.loads(f.read_text(encoding='utf-8')); c = {k: i for i, k in enumerate(d['cols'])}; R = d['rows']; cap0 = d['resCap']; K = d['defK']
    vals, cut = [], []
    for r in R:
        for e, me in zip(EL, ['maxF', 'maxC', 'maxL']):
            v = r[c[e]]; cap = min(0.95, cap0 + r[c['resMaxBonus']] + r[c[me]])
            vals.append(v); cut.append(min(max(v, 0), cap))
    vals = np.array(vals); cut = np.array(cut)
    front = [r for r in R if r[c['cls']] in ('warrior', 'knight')]; back = [r for r in R if r[c['cls']] not in ('warrior', 'knight')]
    dcut = lambda rs: float(np.mean([r[c['def']] / (r[c['def']] + K) for r in rs]))
    o = {'resMean': round(float(vals.mean()) * 100, 1), 'resMedian': round(float(np.median(vals)) * 100, 1), 'zeroPct': round(float((vals <= 0).mean()) * 100),
         'ge50Pct': round(float((vals >= 0.5).mean()) * 100), 'capPct': round(float((cut >= cap0 - 1e-9).mean()) * 100), 'magicCut': round(float(cut.mean()) * 100, 1),
         'defFront': round(float(np.mean([r[c['def']] for r in front]))), 'defBack': round(float(np.mean([r[c['def']] for r in back]))),
         'physCutFront': round(dcut(front) * 100, 1), 'physCutBack': round(dcut(back) * 100, 1), 'dr': round(float(np.mean([r[c['dr']] for r in R])) * 100, 1)}
    # 영웅 한 명의 세 원소 중 가장 높은 · 낮은 저항
    per = np.array([[r[c[e]] for e in EL] for r in R])
    o['heroMaxMean'] = round(float(per.max(1).mean()) * 100, 1); o['heroMinMean'] = round(float(per.min(1).mean()) * 100, 1)
    res[d['lv']] = o
    print(f"{d['lv']:2d} | {o['resMean']:5.1f} · {o['resMedian']:5.1f} · {o['zeroPct']:3d}% · {o['ge50Pct']:3d}% · {o['capPct']:3d}% | {o['magicCut']:5.1f}% | {o['defFront']}/{o['defBack']} · {o['physCutFront']}%/{o['physCutBack']}% | {o['dr']}%  (영웅별 최고 {o['heroMaxMean']} · 최저 {o['heroMinMean']})")
(OUT / 'res_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
