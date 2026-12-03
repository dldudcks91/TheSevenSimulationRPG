"""전직별 ±5 표 · 차림 · 시간 초과 — out/summary.json · lg*.json · sw_*.json"""
import json, glob
for f in sorted(glob.glob('out/lg*.json')):
    d = json.load(open(f, encoding='utf-8'))
    print(f, d['kit'], d.get('pot'), d['nFights'], d['timeouts'])
mx = 0
for f in sorted(glob.glob('out/sw_*.json')):
    d = json.load(open(f, encoding='utf-8'))
    n = d['nFights'] // len(d['rows'])
    mx = max(mx, max(r['timeouts'] for r in d['rows']) / n)
print('max timeout ratio %', round(mx * 100, 2))
s = json.load(open('out/summary.json', encoding='utf-8'))
for lv in sorted(s['sweep']):
    print('== Lv', lv)
    for c in ['warrior', 'knight', 'archer', 'mage', 'priest']:
        for a, d in s['sweep'][lv][c]['adv'].items():
            cells = []
            for st in ['str', 'agi', 'int', 'vit', 'luck', 'cha']:
                cells.append(f"{st}:{d[st + '+5']:+.1f}/{d[st + '-5']:+.1f}")
            print(c, a, d['n'], ' '.join(cells))
