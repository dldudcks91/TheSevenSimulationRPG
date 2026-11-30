# -*- coding: utf-8 -*-
"""For every battle cut, count how long the same source frame is held in the 60fps output (= visible stutter)."""
import json, os, bisect
HERE = os.path.dirname(os.path.abspath(__file__))
base = os.path.join(HERE, '..', 'rec', 'clips')
C = json.load(open(os.path.join(HERE, 'cuts_en.json')))
cuts = [tuple(c) for c in C['hook']] + [tuple(C['party'])] + [(b, t, 2.4) for b, t in C['montage']] + [(b, t, 2.4) for b, t in C['climax']]
fps = 60
holds = []; worst = []
for b, ts, d in cuts:
    fr = json.load(open(f'{base}/{b}_en/frames.json')); t0 = fr[0]['t']; tt = [f['t'] - t0 for f in fr]
    idx = [max(0, bisect.bisect_right(tt, ts + k / fps) - 1) for k in range(int(d * fps))]
    run = 1; mx = 1
    for a, c in zip(idx, idx[1:]):
        if a == c: run += 1
        else: holds.append(run); mx = max(mx, run); run = 1
    holds.append(run); mx = max(mx, run)
    worst.append((b, ts, mx))
tot = sum(holds)
print(f'battle output frames {tot} · distinct source frames {len(holds)} ({100 * len(holds) / tot:.0f}%) · holds of 3+ frames (>=50ms): {sum(h >= 3 for h in holds)}')
print('longest hold per cut (frames @60fps):', worst)
