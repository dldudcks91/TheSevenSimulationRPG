import json, sys, statistics as S, collections, csv
from pathlib import Path
H = Path(__file__).resolve().parent
d = json.loads((H.parent / 'out' / (sys.argv[1] + '.txt')).read_text(encoding='utf-8'))
out = d['out']
med = lambda xs: S.median(xs) if xs else 0
q = lambda xs, p: sorted(xs)[int(len(xs) * p)] if xs else 0
fin = [o for o in out if o['endMin'] is not None]
w = open(H.parent / 'out' / (sys.argv[1] + '_report.txt'), 'w', encoding='utf-8')
P = lambda *a: print(*a, file=w)
P('seeds', len(out), 'ch1 cleared', len(fin))
P('ch1 min median', round(med([o['endMin'] for o in fin]), 1), 'p25-p75', round(q([o['endMin'] for o in fin], .25), 1), round(q([o['endMin'] for o in fin], .75), 1), 'lvEnd', round(med([o['lvEnd'] for o in fin]), 1))
tot = lambda o, k: sum(r[k] for r in o['st'].values())
for k in ('kill', 'sale', 'kills', 'drops'):
    xs = [tot(o, k) for o in fin]
    P(f'progress {k}: median {med(xs):.0f} p25 {q(xs,.25):.0f} p75 {q(xs,.75):.0f}')
for k in ('comm', 'commN', 'mission', 'potion', 'goldLeft'):
    xs = [o[k] for o in fin]
    P(f'{k}: median {med(xs):.0f} p25 {q(xs,.25):.0f} p75 {q(xs,.75):.0f}')
P('boss 1051 runs median', med([o['st']['1051']['runs'] for o in fin]), 'boss min', round(med([o['st']['1051']['min'] for o in fin]), 1))
P('time excl boss losses: min', round(med([o['endMin'] - o['st']['1051']['min'] for o in fin]), 1))
P()
P('== progress per stage (first pass): runs | min | kill gold | kills | gold/kill | sale')
for sid in sorted(fin[0]['st'].keys()):
    rows = [o['st'][sid] for o in fin if sid in o['st']]
    P(sid, med([r['runs'] for r in rows]), round(med([r['min'] for r in rows]), 2), med([r['kill'] for r in rows]), med([r['kills'] for r in rows]),
      round(med([r['kill'] / max(r['kills'], 1) for r in rows]), 2), med([r['sale'] for r in rows]))
P()
P('== farm after ch1 boss: per stage per run | win% | min/run | kill/run | kill/h | sale/run | sale/h | drops/run | ilvl')
for sid in sorted(fin[0]['farm'].keys()):
    rows = [o['farm'][sid] for o in fin if sid in o['farm'] and o['farm'][sid]['runs']]
    if not rows:
        P(sid, 'no runs', collections.Counter(o['farm'][sid].get('err') for o in fin)); continue
    P(sid, f"{100*sum(r['wins'] for r in rows)/sum(r['runs'] for r in rows):.0f}%",
      round(med([r['min'] / r['runs'] for r in rows]), 2),
      round(med([r['kill'] / r['runs'] for r in rows]), 1), round(med([r['kill'] / r['min'] * 60 for r in rows])),
      round(med([r['sale'] / r['runs'] for r in rows]), 1), round(med([r['sale'] / r['min'] * 60 for r in rows])),
      round(med([r['drops'] / r['runs'] for r in rows]), 2), round(med([r['ilvlSum'] / max(r['drops'], 1) for r in rows]), 1))
# sale by grade across farm
by = collections.Counter(); nb = collections.Counter()
for o in fin:
    for r in o['farm'].values():
        for g, v in (r.get('saleBy') or {}).items(): by[g] += v
        for g, v in (r.get('nBy') or {}).items(): nb[g] += v
P('farm sale per item by grade:', {g: round(by[g] / nb[g]) for g in nb}, 'count share', {g: round(nb[g] / sum(nb.values()), 3) for g in nb})
P()
cards = collections.Counter()
for o in fin:
    for c in o['cards']:
        cards[(c[0], c[3], c[4])] += 1
P('== commission cards claimed (kind, need, gold): count')
for k, v in cards.most_common(25): P(k, v)
P('cards per seed median', med([len(o['cards']) for o in fin]), 'gold per card median', med([c[4] for o in fin for c in o['cards']]))
w.close()
