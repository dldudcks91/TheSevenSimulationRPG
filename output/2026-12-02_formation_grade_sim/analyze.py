import csv, glob, math, sys, collections
rows = []
for f in glob.glob(sys.argv[1] if len(sys.argv) > 1 else 'out/s*.csv'):
    rows += list(csv.DictReader(open(f, encoding='utf-8')))
# key per (seed, comp) for pairing
cell = collections.defaultdict(dict)
for r in rows:
    w, l, d = int(r['win']), int(r['loss']), int(r['draw'])
    k = (r['f'], r['card'], r['p1'], r['p2'])
    cell[(r['seed'], r['comp'])][k] = ((w + 0.5 * d), w + l + d)
forms = ['front', '2-1', '1-2', 'back']
keys = sorted({k for c in cell.values() for k in c}, key=lambda k: (forms.index(k[0]), k[1], k[2], k[3]))
print('formation card p1 p2 | winrate | uplift_pp +- se')
for f in forms:
    base = (f, 'base', '', '')
    tot = sum(c[base][1] for c in cell.values() if base in c)
    if not tot: continue
    bw = sum(c[base][0] for c in cell.values() if base in c) / tot
    print(f'{f:6} base                    {bw*100:5.1f}%  (n={tot})')
    for k in keys:
        if k[0] != f or k[1] == 'base':
            continue
        diffs = []
        for c in cell.values():
            if k in c and base in c:
                diffs.append((c[k][0] - c[base][0]) / c[k][1])
        n = len(diffs)
        m = sum(diffs) / n
        sd = math.sqrt(sum((x - m) ** 2 for x in diffs) / (n - 1))
        wr = bw + m
        print(f'{f:6} {k[1]:17} p1={k[2]:6} p2={k[3]:4} {wr*100:5.1f}%  {m*100:+5.1f} +- {sd/math.sqrt(n)*100:.1f}')
