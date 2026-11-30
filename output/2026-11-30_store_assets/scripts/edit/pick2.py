# -*- coding: utf-8 -*-
"""Pick fx-dense, stall-free windows inside given ranges; print CUTS."""
import json, os, sys
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rec', 'clips')
lang = sys.argv[1] if len(sys.argv) > 1 else 'en'
data = {}
for b in ['b1', 'b2', 'b3', 'b4', 'b5']:
    fr = json.load(open(f'{base}/{b}_{lang}/frames.json')); lg = json.load(open(f'{base}/{b}_{lang}/fxlog.json'))
    t0 = fr[0]['t']; t = [f['t'] - t0 for f in fr]
    data[b] = (sorted(e['t'] - t0 for e in lg), [(a, c) for a, c in zip(t, t[1:]) if c - a > 0.06])
used = {b: [] for b in data}
def pick(b, lo, hi, d):
    ev, gaps = data[b]
    best = None; t = lo
    while t + d <= hi:
        ok = all(not (a < t + d and c > t) for a, c in gaps) and all(abs(t - u) >= max(d, du) + 0.3 for u, du in used[b])
        if ok:
            n = sum(1 for e in ev if t + 0.1 <= e <= t + d * 0.7)
            if best is None or n > best[0]: best = (n, round(t, 1))
        t += 0.1
    used[b].append((best[1], d)); return best[1]
BOSS = {'b1': (0.4, 12.5), 'b2': (0.6, 15.0), 'b3': (0.6, 13.0), 'b4': (0.6, 27.5), 'b5': (0.6, 26.0)}
LATE = {'b1': (19, 40), 'b2': (23, 45), 'b3': (19, 45), 'b4': (33, 50), 'b5': (33, 50)}
cuts = {}
cuts['hook'] = [('b5', pick('b5', *BOSS['b5'], 2.4), 2.4), ('b4', pick('b4', *BOSS['b4'], 1.8), 1.8), ('b1', pick('b1', *BOSS['b1'], 1.8), 1.8)]
used['b2'].append((0.2, 4.8)); cuts['party'] = ('b2', 0.2, 4.8)
cuts['montage'] = [('b3', pick('b3', *BOSS['b3'], 2.4)), ('b5', pick('b5', *BOSS['b5'], 2.4)), ('b4', pick('b4', *LATE['b4'], 2.4)),
                   ('b1', pick('b1', *LATE['b1'], 2.4)), ('b2', pick('b2', *LATE['b2'], 2.4)), ('b3', pick('b3', *LATE['b3'], 2.4)), ('b4', pick('b4', *BOSS['b4'], 2.4))]
cuts['climax'] = [('b5', pick('b5', 16, 26, 2.4)), ('b4', pick('b4', *BOSS['b4'], 2.4))]
# crazy: reuse the strongest boss moments
cuts['crazy'] = [cuts['hook'][0][:2], (cuts['hook'][1][0], cuts['hook'][1][1]), cuts['montage'][0], cuts['montage'][3], cuts['montage'][4], cuts['montage'][2], cuts['climax'][0]]
# party window stall check
ev, gaps = data['b2']
print('party stalls:', [(round(a, 2), round((c - a) * 1000)) for a, c in gaps if a < 5.0])
print(json.dumps(cuts))
json.dump(cuts, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'cuts_{lang}.json'), 'w'), indent=1)
