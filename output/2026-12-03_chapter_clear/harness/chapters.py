"""챕터별 완료 — python -I harness/chapters.py > out/chapters.md
장마다: 완주(그 장 챕터보스를 깬 시드 %) · 머문 원정 플레이 시간(장 첫 칸 도착 → 챕터보스 깸) 중앙 · p90 · 장 끝 누적 h ·
일반 칸(I · II) · 장소 보스 칸(III) · 챕터보스 첫 도전 승 · 가장 어려운 장소.
Q = 책 배움(본 결과 · 12-03 지시 「10레벨 이상 검증은 무조건 스킬을 배운다」) · P = 책 안 읽음(참고) · 11-06 P(책 안 읽음 · 메인미션 없음 · 첫 클리어 상자 · 참고).
시드 앞 절반 / 뒤 절반을 같이 낸다(같은 방향인 것만 결론)."""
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
hm = lambda v, nd=1: '-' if v is None else ('못 닿음' if v == INF else f'{v / 3600:.{nd}f}')
mn = lambda v: '-' if v is None else ('못 닿음' if v == INF else f'{v / 60:.0f}')
pct = lambda xs: f'{100 * st.mean(xs):.0f}%' if xs else '-'

def chap(order, c): return [s for s in order if s // 1000 == c]
def stay(r, sids):
    c0 = r['cm'].get(sids[0])
    if c0 is None: return None
    cl = r['cm'].get(sids[-1])
    return INF if cl is None or cl.get('ec') is None else cl['ec'] - c0['e0']
def endh(r, sids):
    cl = r['cm'].get(sids[-1])
    return INF if cl is None or cl.get('ec') is None else cl['ec']
def first(rows, ss): return [r['cm'][s]['first'] for r in rows for s in ss if s in r['cm'] and r['cm'][s].get('first') is not None]
def cleared(r, s): return s in r['cm'] and r['cm'][s].get('ec') is not None

SETS = [('S', OUT, '지금 · Lv10 책 스킬 하나 · 스킬 레벨 1 (12-03 사본 · 메인미션 받기 + 상자)'),
        ('Q', OUT, '참고 — 지금 · 책 배움 + 같은 책으로 스킬 레벨 올림'),
        ('P', OUT, '참고 — 지금 · 책 안 읽음 (메인미션 받기 + 상자)'),
        ('P', OLD, '참고 — 11-06 P (책 안 읽음 · 첫 클리어 상자)')]
for tag, d, nm in SETS:
    rows, meta = load(tag, d)
    if not rows: print(f'\n## {nm} — 결과 없음'); continue
    order = meta['order']; CH = sorted({s // 1000 for s in order})
    hf = len(rows) // 2; halves = (rows[:hf], rows[hf:])
    print(f'\n## {nm} · {len(rows)}시드\n')
    print('| 장 | 완주 | 머문 h 중앙 (앞 / 뒤) | p90 | 장 끝 누적 h | 일반 칸 I·II 첫 승 | 장소 보스 III 첫 승 | 챕터보스 첫 승 | 가장 어려운 장소 (III 첫 승) |')
    print('|---|---:|---|---:|---:|---:|---:|---:|---|')
    for c in CH:
        cs = chap(order, c)
        boss = [s for s in cs if s % 100 == 51]
        nor = [s for s in cs if s % 100 != 51 and s % 10 in (1, 2)]
        iii = [s for s in cs if s % 100 != 51 and s % 10 == 3]
        done = [1 if cleared(r, boss[0]) else 0 for r in rows]
        xs = [v for v in (stay(r, cs) for r in rows) if v is not None]
        hx = [[v for v in (stay(r, cs) for r in h) if v is not None] for h in halves]
        eh = [endh(r, cs) for r in rows]
        worst = min(iii, key=lambda s: st.mean(first(rows, [s]) or [1]))
        print(f'| {c}장 | {100 * st.mean(done):.1f}% | {hm(med(xs))} ({hm(med(hx[0]))} / {hm(med(hx[1]))}) | {hm(q(xs, .9))} | {hm(med(eh))} | '
              f'{pct(first(rows, nor))} | {pct(first(rows, iii))} ({pct(first(halves[0], iii))} / {pct(first(halves[1], iii))}) | '
              f'{pct(first(rows, boss))} ({pct(first(halves[0], boss))} / {pct(first(halves[1], boss))}) | {worst // 1000}-{(worst // 10) % 100} ({pct(first(rows, [worst]))}) |')
    done_all = [1 if r.get('done') else 0 for r in rows]
    tot = [r['e'] if r.get('done') else INF for r in rows]
    print(f'\n노말 끝 — 완주 {sum(done_all)}/{len(rows)} · 원정 플레이 시간 중앙 {hm(med(tot))}h (사분위 {hm(q(tot, .25))} ~ {hm(q(tot, .75))}) · 끝 Lv 중앙 {med([r["lv"] for r in rows if r.get("done")])}')
    stuck = [r['stuck'] for r in rows if r.get('stuck')]
    if stuck: print(f'멈춤 {len(stuck)} — ' + ', '.join(f"{s['why']}@{s['stageId']}" for s in stuck[:12]))
    if any('bookLearn' in r['cnt'] for r in rows):
        print(f"책 — 배움 중앙 {med([r['cnt'].get('bookLearn', 0) for r in rows])} · 올림 중앙 {med([r['cnt'].get('bookUp', 0) for r in rows])} · "
              f"끝에 배운 칸이 빈 영웅(Lv10 넘음) {sum(r.get('noBook', 0) for r in rows)}명 / {sum(1 for r in rows if r.get('noBook'))}시드"
              + (f" · 판 사이에 Lv10 넘고 칸이 빈 채 남은 횟수 {sum(r['cnt']['bookMiss'] for r in rows)}" if any('bookMiss' in r['cnt'] for r in rows) else ''))
    print('\n장소별 첫 도전 승 I / II / III · 장소에 머문 분 중앙:')
    for c in CH:
        cs = chap(order, c); parts = []
        for k in sorted({s // 10 for s in cs}):
            ss = [s for s in cs if s // 10 == k]
            lab = f'{k // 100}-{k % 100}' + ('B' if k % 100 == 5 else '')
            fs = ' / '.join(pct(first(rows, [s])) for s in ss)
            sx = [v for v in (stay(r, ss) for r in rows) if v is not None]
            parts.append(f'{lab} {fs} · {mn(med(sx))}분')
        print(f'- {c}장: ' + ' | '.join(parts))
    print(f"\n봇: {meta['bot']}")
