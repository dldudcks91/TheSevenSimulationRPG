import json, sys, statistics as st
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8')
d = json.loads((Path(__file__).resolve().parent / 'out' / f'{sys.argv[1]}.txt').read_text(encoding='utf-8'))
rows = d['rows']
def q(xs):
    xs = sorted(xs); n = len(xs)
    f = lambda p: xs[min(n - 1, int(p * (n - 1) + 0.5))]
    return f(0.1), f(0.25), st.median(xs), f(0.75), f(0.9)
print('meta', d['meta'], '시드', len(rows), '막힘', sum(1 for r in rows if r['stuck']), [r['stuck'] for r in rows if r['stuck']][:5])
ok = [r for r in rows if not r['stuck']]
for cid in (1011, 1012, 1013):
    t1 = [next(c for c in r['cells'] if c['id'] == cid)['t1'] / 60 for r in ok]
    tries = [next(c for c in r['cells'] if c['id'] == cid)['tries'] for r in ok]
    first = [next(c for c in r['cells'] if c['id'] == cid)['first'] for r in ok]
    lv = [next(c for c in r['cells'] if c['id'] == cid)['lv'] for r in ok]
    p10, p25, md, p75, p90 = q(t1)
    print(f'{cid} 깬 시각(분, 누적) p10 {p10:.1f} · p25 {p25:.1f} · 중앙 {md:.1f} · p75 {p75:.1f} · p90 {p90:.1f} | 판 중앙 {st.median(tries)} · 첫 도전 승 {sum(first)/len(first):.0%} · Lv {st.median(lv)}')
    a = [x for r, x in zip(ok, t1) if r['seed'] <= 100]; b = [x for r, x in zip(ok, t1) if r['seed'] > 100]
    print(f'      앞/뒤 중앙 {st.median(a):.1f} / {st.median(b):.1f}')
print('총 판 중앙', st.median(r['n'] for r in ok), '· 전투만(분) 중앙', round(st.median(r['e'] for r in ok) / 60, 1), '· 선술집 지음', sum(1 for r in ok if r['tavern'] >= 1))
for r in rows[:3]:
    print(r['seed'], r['cls'], [(c['id'], c['tries'], c['t1']) for c in r['cells']], r['log'][:12])
