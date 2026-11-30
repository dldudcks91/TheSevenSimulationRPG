"""직업별 피해 쪼개기 요약 — out/dmNN.json → out/dmg_summary.json + 표"""
import json
from pathlib import Path
OUT = Path(__file__).resolve().parent / 'out'
CLS = ['warrior', 'knight', 'archer', 'mage', 'priest']
KR = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제'}
res = {}
for f in sorted(OUT.glob('dm*.json')):
    d = json.loads(f.read_text(encoding='utf-8')); lv = d['lv']; A = d['agg']; ST = d['stat']
    row = {}
    for c in CLS:
        g = A[c]; s = ST[c]; n = s['n']
        sk = sorted(((v['dmg'], k, v) for k, v in g['sk'].items()), reverse=True)
        row[c] = {
            'dps': round(g['dealt'] / g['sec'], 1),
            'basicPct': round(g['basic'] / g['dealt'] * 100) if g['dealt'] else 0,
            'skillPct': round(g['skill'] / g['dealt'] * 100) if g['dealt'] else 0,
            'dotPct': round(g['dot'] / g['dealt'] * 100) if g['dealt'] else 0,
            'missPct': round(g['miss'] / (g['hits'] + g['miss']) * 100, 1) if g['hits'] + g['miss'] else None,
            'critPct': round(g['crit'] / g['hits'] * 100, 1) if g['hits'] else None,
            'hitsPerSec': round(g['hits'] / g['sec'], 2),
            'castsPerSec': round(g['casts'] / g['sec'], 2),
            'dmgPerHit': round((g['basic'] + g['skill']) / g['hits'], 1) if g['hits'] else None,
            'takenPerSec': round(g['taken'] / g['sec'], 1),
            'diedPct': round(g['died'] / g['units'] * 100, 1),
            'winPct': round(g['won'] / g['units'] * 100, 1),
            'hp': round(s['hp'] / n), 'def': round(s['def'] / n), 'res': round(s['res'] / n * 100, 1), 'dr': round(s['dr'] / n * 100, 1), 'period': round(s['period'] / n, 2),
            'byType': {k: round(v / g['dealt'] * 100) for k, v in g['byType'].items()} if g['dealt'] else {},
            'topSkills': [(k, round(dm / g['dealt'] * 100), v['casts'], round(v['hits'] / v['casts'], 2) if v['casts'] else None) for dm, k, v in sk[:6]],
        }
    res[lv] = {'secPerFight': None, 'row': row}
(OUT / 'dmg_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for lv, r in sorted(res.items()):
    print(f'== Lv{lv}')
    print('직업    초당딜  평타/스킬/도트%  빗나감%  치명%  초당타수 타당딜  받은초당  죽음%   HP   방어  저항%  피감%  주기')
    for c in CLS:
        x = r['row'][c]
        print(f"{KR[c]:4s} {x['dps']:7.1f}  {x['basicPct']:3d}/{x['skillPct']:3d}/{x['dotPct']:3d}   {x['missPct']}  {x['critPct']}  {x['hitsPerSec']}  {x['dmgPerHit']}  {x['takenPerSec']}  {x['diedPct']}  {x['hp']} {x['def']} {x['res']} {x['dr']} {x['period']}")
    for c in CLS:
        print('  ', KR[c], r['row'][c]['byType'], r['row'][c]['topSkills'])
