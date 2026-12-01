"""사제 초반 · 궁수 후반 — d2(피해 + 회복 분해) · a25 · a50(궁수 방어 관통) vs lp"""
import json
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = dict(warrior='전사', knight='기사', archer='궁수', mage='마법사', priest='사제')
SKR = {'pri_cure': '힐', 'pri_heal': '힐링 라이트', 'pri_judgment': '심판'}
res = {'diag': {}, 'arc': {}}
for lv in (5, 10, 15, 25, 35, 50):
    f = OUT / f'd2{lv:02d}.json'
    if not f.exists(): continue
    d = json.loads(f.read_text(encoding='utf-8')); A, ST = d['agg'], d['stat']
    row = {}
    for c in CLS:
        g = A[c]; s = ST[c]; n = s['n']
        heal = g['healEff']; tot = heal + g['healOver']
        row[c] = dict(dps=g['dealt'] / g['sec'], hps=heal / g['sec'], over=g['healOver'] / tot if tot else 0, back=heal / g['allyTaken'] if g['allyTaken'] else 0,
                      died=g['died'] / g['units'], dieAt=g['dieAt'] / g['dieN'] if g['dieN'] else None, pot=g['potEff'] / g['sec'], hp=s['hp'] / n, defn=s['def'] / n,
                      healSk={SKR.get(k, k): v / heal for k, v in sorted(g['healSk'].items(), key=lambda x: -x[1])[:4]} if heal else {},
                      top=[(SKR.get(k, k), round(v['dmg'] / g['dealt'] * 100) if g['dealt'] else 0, v['casts']) for k, v in sorted(g['sk'].items(), key=lambda x: -x[1]['casts'])[:5]])
    res['diag'][lv] = row
    print(f'== Lv{lv} 사제 진단 (물약 · 표준)')
    print('직업 | 초당 피해 | 초당 회복(실제) | 넘친 몫 | 팀 받은 피해 중 되돌림 | 죽음 · 시점 | HP · 방어')
    for c in CLS:
        x = row[c]
        print(f"{KR[c]} | {x['dps']:.1f} | {x['hps']:.1f} | {x['over']*100:.0f}% | {x['back']*100:.1f}% | {x['died']*100:.0f}% · {(x['dieAt'] or 0)*100:.0f}% | {x['hp']:.0f} · {x['defn']:.0f}")
    print('   사제 회복 몫', {k: f'{v*100:.0f}%' for k, v in row['priest']['healSk'].items()}, '시전 상위', row['priest']['top'])
def lg(tag, lv):
    f = OUT / f'{tag}{lv:02d}.json'
    if not f.exists(): return None
    d = json.loads(f.read_text(encoding='utf-8')); M = d['meta']; W = np.array(d['win'])
    return {c: float(W[[k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]].mean()) * 100 for c in CLS}
print('== 궁수 방어 관통 (원래 · +25% · +50%)')
for lv in (5, 15, 25, 35, 50):
    r = {t: lg(t, lv) for t in ('lp', 'a25', 'a50')}
    res['arc'][lv] = r
    if r['a25']:
        print(f'Lv{lv}', ' | '.join(f"{KR[c]} " + ' → '.join(f"{r[t][c]:.1f}" for t in ('lp', 'a25', 'a50') if r[t]) for c in CLS))
pb = json.loads((OUT / 'league_summary_pot.json').read_text(encoding='utf-8'))
res['priestBuilds'] = {lv: pb[lv]['priestBuilds'] for lv in pb}
for lv in ('5', '10', '15', '25'):
    print('사제 빌드 Lv' + lv, pb[lv]['priestBuilds'])
(OUT / 'pa_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1, default=float), encoding='utf-8')
