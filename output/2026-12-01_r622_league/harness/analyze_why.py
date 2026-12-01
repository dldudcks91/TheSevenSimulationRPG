"""왜 마법사가 높고 궁수가 낮나 — dm(원래) · mz(방어·저항 0) 피해 분해 + 승률 실험(lp · xm · xn · xb)"""
import json, sys
from pathlib import Path
import numpy as np
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = dict(warrior='전사', knight='기사', archer='궁수', mage='마법사', priest='사제')
def dm(tag, lv):
    d = json.loads((OUT / f'{tag}{lv:02d}.json').read_text(encoding='utf-8'))
    A, ST = d['agg'], d['stat']; o = {}
    for c in CLS:
        g = A[c]; s = ST[c]; n = s['n']
        hits = g['hits']
        o[c] = dict(dps=g['dealt'] / g['sec'], perHit=(g['basic'] + g['skill']) / hits if hits else 0,
                    miss=g['miss'] / (hits + g['miss']) if hits + g['miss'] else 0, hitsPerSec=hits / g['sec'],
                    front=g['toFront'] / g['dealt'] if g['dealt'] else 0, tgtDef=g['physTgtDef'] / g['physHits'] if g['physHits'] else None,
                    phys=g['physDmg'] / g['dealt'] if g['dealt'] else 0, extra=g['extra'] / g['dealt'] if g['dealt'] else 0,
                    dot=g['dot'] / g['dealt'] if g['dealt'] else 0, died=g['died'] / g['units'], won=g['won'] / g['units'],
                    hp=s['hp'] / n, defn=s['def'] / n, res=s['res'] / n, crit=g['crit'] / hits if hits else 0,
                    top=sorted(((v['dmg'] / g['dealt'], k, v['casts'], v['hits']) for k, v in g['sk'].items()), reverse=True)[:5])
    return o
def lg(tag, lv):
    d = json.loads((OUT / f'{tag}{lv:02d}.json').read_text(encoding='utf-8'))
    M = d['meta']; W = np.array(d['win'])
    return {c: float(W[[k for k, m in enumerate(M) if any(h[0] == c for h in m['h'])]].mean()) * 100 for c in CLS}
res = {'dmg': {}, 'league': {}}
for lv in (15, 25, 35, 50):
    a, z = dm('dm', lv), dm('mz', lv)
    res['dmg'][lv] = {c: {**{k: v for k, v in a[c].items() if k != 'top'}, 'dps0': z[c]['dps'], 'perHit0': z[c]['perHit'], 'keep': a[c]['perHit'] / z[c]['perHit'] if z[c]['perHit'] else None, 'top': a[c]['top']} for c in CLS}
    print(f'== Lv{lv}')
    print('직업 | 초당 | 감소0 초당 | 남는몫 | 빗나감 | 초당타수 | 전열에 간 몫 | 물리 맞은쪽 방어 | 광역(첫 대상 밖) | 도트 | 죽음 | HP · 방어 · 저항')
    for c in CLS[:4]:
        x = res['dmg'][lv][c]
        print(f"{KR[c]} | {x['dps']:.0f} | {x['dps0']:.0f} | {x['keep']:.2f} | {x['miss']*100:.0f}% | {x['hitsPerSec']:.2f} | {x['front']*100:.0f}% | {x['tgtDef'] or 0:.0f} | {x['extra']*100:.0f}% | {x['dot']*100:.0f}% | {x['died']*100:.0f}% | {x['hp']:.0f} · {x['defn']:.0f} · {x['res']*100:.0f}%")
    for c in ('archer', 'mage'):
        print('   ', KR[c], [(k, f'{p*100:.0f}%', ca, round(h / ca, 2) if ca else None) for p, k, ca, h in res['dmg'][lv][c]['top']])
for lv in (25, 50):
    res['league'][lv] = {t: lg(t, lv) for t in ('lp', 'xm', 'xn', 'xb')}
    print(f'== 승률 Lv{lv} (원래 · 방어저항0 · 마법도 빗나감 · 둘 다)')
    for c in CLS:
        print(KR[c], ' · '.join(f"{res['league'][lv][t][c]:.1f}" for t in ('lp', 'xm', 'xn', 'xb')))
(OUT / 'why_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1, default=float), encoding='utf-8')
