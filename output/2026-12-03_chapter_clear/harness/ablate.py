"""갈래 비교 — python -I harness/ablate.py > out/ablate.md
장 끝 누적 h 중앙 · 장마다 첫 도전 승(일반 I·II / III / 챕터보스) · 상자 · 책 · 노말 끝을 갈래마다.
Q = 책 + 메인미션 · B0 = 책 + 메인미션(상자 안 깜) · M0 = 책 · 메인미션 안 받음(상자 0) · P = 메인미션 · 책 안 읽음 · 11-06 = 책 안 읽음 · 첫 클리어 상자.
같은 시드끼리 짝 비(갈래 / Q)의 중앙도 낸다. 시드 앞 / 뒤 절반을 같이 낸다."""
import glob, json, math, statistics as st, sys
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8')
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'out'
OLD = HERE.parents[1] / '2026-11-06_normal_verify' / 'out'
INF = math.inf

def load(tag, d):
    rows, meta = [], None
    for f in glob.glob(str(d / f'{tag}_*-*.txt')):
        t = Path(f).read_text(encoding='utf-8').strip()
        if not t: continue
        j = json.loads(t); meta = meta or j['meta']; rows += j['rows']
    rows.sort(key=lambda r: r['seed'])
    for r in rows: r['cm'] = {c['id']: c for c in r['cells']}
    return rows, meta

def q(xs, p):
    xs = sorted(xs)
    if not xs: return None
    k = (len(xs) - 1) * p; lo, hi = math.floor(k), math.ceil(k)
    if xs[hi] == INF: return INF if (k - lo > 0 or xs[lo] == INF) else xs[lo]
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)
med = lambda xs: q(xs, .5)
hm = lambda v: '-' if v is None else ('못 닿음' if v == INF else f'{v / 3600:.1f}')
pct = lambda xs: f'{100 * st.mean(xs):.0f}' if xs else '-'
def endh(r, sid):
    c = r['cm'].get(sid)
    return INF if c is None or c.get('ec') is None else c['ec']
def first(rows, ss): return [r['cm'][s]['first'] for r in rows for s in ss if s in r['cm'] and r['cm'][s].get('first') is not None]

SETS = [('Q', OUT, 'Q 책 + 메인미션'), ('B0', OUT, 'B0 책 + 메인미션 · 상자 안 깜'), ('M0', OUT, 'M0 책 · 메인미션 안 받음'),
        ('P', OUT, 'P 메인미션 · 책 안 읽음'), ('X0', OUT, 'X0 Q 에서 마스터리 안 찍음'), ('A0', OUT, 'A0 Q 에서 능력치 스킬 계수 0(R622 끔)'),
        ('P', OLD, '11-06 책 안 읽음 · 첫 클리어 상자')]
ONLY = sys.argv[1].split(',') if len(sys.argv) > 1 else None   # 예: Q,X0,A0 — 공통 시드를 이 갈래들로만 맞춘다
if ONLY: SETS = [s for s in SETS if s[0] in ONLY or s[1] == OLD]
data = [(nm, *load(tag, d)) for tag, d, nm in SETS]
data = [x for x in data if x[1]]
# 지금 갈래들은 모두 끝난 시드만(묶음이 덜 돈 갈래가 있으면 공통 시드로 맞춘다) · 11-06 은 600시드 그대로
common = set.intersection(*[{r['seed'] for r in rows} for nm, rows, meta in data if not nm.startswith('11-06')])
data = [(nm, rows if nm.startswith('11-06') else [r for r in rows if r['seed'] in common], meta) for nm, rows, meta in data]
print(f'지금 갈래 공통 시드 {len(common)}개 ({min(common)} ~ {max(common)})\n')
order = data[0][2]['order']; CH = sorted({s // 1000 for s in order})
boss = {c: [s for s in order if s // 1000 == c and s % 100 == 51][0] for c in CH}
nor = {c: [s for s in order if s // 1000 == c and s % 100 != 51 and s % 10 in (1, 2)] for c in CH}
iii = {c: [s for s in order if s // 1000 == c and s % 100 != 51 and s % 10 == 3] for c in CH}
base = {r['seed']: r for r in data[0][1]}

print('## 장 끝 누적 h 중앙 (앞 / 뒤 절반)\n')
print('| 갈래 | 시드 | ' + ' | '.join(f'{c}장' for c in CH) + ' | 노말 끝 완주 | 상자 | 책 배움 / 올림 | 메인미션 받음 |')
print('|---|---:|' + '---:|' * len(CH) + '---:|---:|---|---:|')
for nm, rows, meta in data:
    hf = len(rows) // 2
    cells = []
    for c in CH:
        a = [endh(r, boss[c]) for r in rows]
        h0 = [endh(r, boss[c]) for r in rows[:hf]]; h1 = [endh(r, boss[c]) for r in rows[hf:]]
        cells.append(f'{hm(med(a))} ({hm(med(h0))} / {hm(med(h1))})')
    cm = lambda k: med([r['cnt'].get(k, 0) for r in rows])
    print(f"| {nm} | {len(rows)} | " + ' | '.join(cells) +
          f" | {sum(1 for r in rows if r.get('done'))}/{len(rows)} | {cm('box')} | {cm('bookLearn')} / {cm('bookUp')} | {cm('mmClaim')} |")

print('\n## 같은 시드 짝 비 — 장 끝 누적 h (갈래 / Q) 중앙 · 둘 다 닿은 짝만\n')
print('| 갈래 | ' + ' | '.join(f'{c}장' for c in CH) + ' |')
print('|---|' + '---:|' * len(CH))
for nm, rows, meta in data[1:]:
    if nm.startswith('11-06'): continue
    cells = []
    for c in CH:
        rs = [endh(r, boss[c]) / endh(base[r['seed']], boss[c]) for r in rows if r['seed'] in base and endh(r, boss[c]) < INF and endh(base[r['seed']], boss[c]) < INF and endh(base[r['seed']], boss[c]) > 0]
        cells.append(f'{med(rs):.2f}' if rs else '-')
    print(f'| {nm} | ' + ' | '.join(cells) + ' |')

print('\n## 첫 도전 승 % — 일반 I·II / III / 챕터보스\n')
print('| 갈래 | ' + ' | '.join(f'{c}장' for c in CH) + ' |')
print('|---|' + '---|' * len(CH))
for nm, rows, meta in data:
    print(f'| {nm} | ' + ' | '.join(f'{pct(first(rows, nor[c]))} / {pct(first(rows, iii[c]))} / {pct(first(rows, [boss[c]]))}' for c in CH) + ' |')

print('\n## 챕터보스에 처음 닿을 때 파티 Lv 중앙 · 장비 ilvl 은 결과에 없어 Lv 만\n')
print('| 갈래 | ' + ' | '.join(f'{c}장' for c in CH) + ' |')
print('|---|' + '---:|' * len(CH))
for nm, rows, meta in data:
    print(f'| {nm} | ' + ' | '.join(f"{med([r['cm'][boss[c]]['lvA'] for r in rows if boss[c] in r['cm']]):.1f}" for c in CH) + ' |')
