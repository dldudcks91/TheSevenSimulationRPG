# -*- coding: utf-8 -*-
"""Pick fx-dense windows from battle clips; write picks.json + contact sheets."""
import os, sys, json, bisect
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
REC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'rec')
lang = sys.argv[1] if len(sys.argv) > 1 else 'en'
WIN = 2.4; S = 1.5
CROP = (960 - 700, 600 - 394, 960 + 700, 600 + 394)

def load(clip):
    d = os.path.join(REC, 'clips', clip)
    fr = json.load(open(os.path.join(d, 'frames.json'))); lg = json.load(open(os.path.join(d, 'fxlog.json')))
    t0 = fr[0]['t']
    return d, fr, [e['t'] - t0 for e in lg], fr[-1]['t'] - t0

picks = {}
for b in ['b1', 'b2', 'b3', 'b4', 'b5']:
    clip = f'{b}_{lang}'
    d, fr, ev, dur = load(clip)
    ev.sort()
    cands = []
    t = 1.5
    while t + WIN < dur - 0.5:
        # density with a bias toward events in the first 60% of the window (cast visible early)
        n = sum(1 for e in ev if t + 0.1 <= e <= t + WIN * 0.7)
        cands.append((n, round(t, 2)))
        t += 0.1
    cands.sort(reverse=True)
    chosen = []
    for n, t in cands:
        if all(abs(t - c) >= WIN + 0.6 for _, c in chosen): chosen.append((n, t))
        if len(chosen) >= 5: break
    chosen.sort(key=lambda x: x[1])
    picks[b] = [{'t': t, 'n': n} for n, t in chosen]
    # contact sheet: for each window 3 frames (start, mid, end) cropped
    ts = [f['t'] - fr[0]['t'] for f in fr]
    rows = []
    for c in chosen:
        row = []
        for k in (0.15, 0.5, 0.85):
            i = min(len(ts) - 1, bisect.bisect_left(ts, c[1] + WIN * k))
            im = Image.open(os.path.join(d, fr[i]['file'])).crop(tuple(int(v * S) for v in CROP)).resize((480, 270))
            row.append(im)
        rows.append(row)
    sh = Image.new('RGB', (480 * 3, 270 * len(rows)))
    for r, row in enumerate(rows):
        for k, im in enumerate(row): sh.paste(im, (k * 480, r * 270))
    sh.save(os.path.join(REC, 'shots', f'pick_{clip}.png'))
    print(b, round(dur, 1), picks[b])
json.dump(picks, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'picks_{lang}.json'), 'w'), indent=1)
