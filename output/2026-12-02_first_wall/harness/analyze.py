"""early.html 결과 집계 — python analyze.py <out 이름> [<out 이름> …]
시간 셋:
  t  = 새 게임부터 durationSec + repeat_restart_sec 누적(11-19 측정의 「깬 시각」과 같은 셈)
  e  = 원정 플레이 시간(durationSec 만 — 상단바 셈 · ADR-0514)
  보스 앞 머문 시간 = 1013 칸에서 쓴 시간(e1 - e0 · t1 - t0)
"""
import json, sys, statistics as st
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8')
OUT = Path(__file__).resolve().parent.parent / 'out'
TARGET = 1013

def q(xs, p):
    xs = sorted(xs); n = len(xs)
    return xs[min(n - 1, int(p * (n - 1) + 0.5))]

def qs(xs, scale=1.0, nd=1):
    if not xs: return '—'
    xs = [x / scale for x in xs]
    return f"p25 {q(xs, .25):.{nd}f} · 중앙 {st.median(xs):.{nd}f} · p75 {q(xs, .75):.{nd}f} · p90 {q(xs, .9):.{nd}f} · 최대 {max(xs):.{nd}f}"

def cell(r, cid): return next((c for c in r['cells'] if c['id'] == cid), None)

def block(rows, label):
    ok = [r for r in rows if cell(r, TARGET) and cell(r, TARGET).get('t1') is not None]
    stuck = [r for r in rows if r['stuck']]
    print(f'\n## {label} — 시드 {len(rows)} · 막힘(cap) {len(stuck)} {[r["stuck"] for r in stuck][:5]}')
    for cid in (1011, 1012, 1013):
        cs = [cell(r, cid) for r in rows if cell(r, cid) and cell(r, cid)['first'] is not None]
        fw = sum(c['first'] for c in cs) / len(cs)
        print(f'  {cid} 첫 도전 승 {fw:.1%} (짐 {len(cs) - sum(c["first"] for c in cs)}/{len(cs)}) · 깬 시각 t(분) {qs([c["t1"] for c in cs if c.get("t1") is not None], 60)}')
    c13 = lambda r: cell(r, TARGET)
    lose = [r for r in ok if c13(r)['first'] == 0]
    win = [r for r in ok if c13(r)['first'] == 1]
    print(f'  첫 도전까지(1013 첫 판 출발) — t(분) {qs([c13(r)["t0"] for r in ok], 60)} | 원정 플레이 e(분) {qs([c13(r)["e0"] for r in ok], 60)} | 평균 Lv {st.median(c13(r)["lv0"] for r in ok)}')
    print(f'  1013 첫 도전 짐 {len(lose)}/{len(ok)} = {len(lose) / len(ok):.1%}')
    if lose:
        print(f'   진 시드 — 판 수 {qs([c13(r)["tries"] for r in lose], 1, 0)}')
        print(f'   진 시드 — 깬 시각 t(새 게임부터 · 11-19 셈 · 분) {qs([c13(r)["t1"] for r in lose], 60)} · 11-19 식 p75 {sorted(c13(r)["t1"] for r in lose)[int(len(lose) * 0.75)] / 60:.1f}')
        print(f'   진 시드 — 보스 앞 머문 시간 원정 플레이 e1-e0(분) {qs([c13(r)["e1"] - c13(r)["e0"] for r in lose], 60)}')
        print(f'   진 시드 — 보스 앞 머문 시간 재출발 포함 t1-t0(분) {qs([c13(r)["t1"] - c13(r)["t0"] for r in lose], 60)}')
        print(f'   진 시드 — 깰 때 평균 Lv {qs([c13(r)["lv"] for r in lose], 1, 2)}')
        for lim in (30, 60, 120):
            print(f'   진 시드 중 보스 앞 원정 플레이 {lim}분 넘게 머문 시드 {sum(1 for r in lose if (c13(r)["e1"] - c13(r)["e0"]) / 60 > lim)}/{len(lose)}')
    if win:
        print(f'   이긴 시드 — 깬 시각 t(분) 중앙 {st.median(c13(r)["t1"] for r in win) / 60:.1f} · e 중앙 {st.median(c13(r)["e1"] for r in win) / 60:.1f}')
    pr = lambda r: 'priest' in r['cls']
    for name, f in (('사제 있음', pr), ('사제 없음', lambda r: not pr(r))):
        g = [r for r in ok if f(r)]
        if g: print(f'  {name} {len(g)} — 첫 도전 승 {sum(c13(r)["first"] for r in g) / len(g):.0%} · 깬 시각 t 중앙 {st.median(c13(r)["t1"] for r in g) / 60:.1f}분')
    return lose, ok

def sanity(rows):
    n = len(rows)
    print(f'\n## 기능 점검 (시드 {n}) — 선술집 지음 {sum(1 for r in rows if r["tavern"] >= 1)} · 장착 바뀐 칸 >0 {sum(1 for r in rows if r["cnt"]["equip"] > 0)} · 분해 >0 {sum(1 for r in rows if r["cnt"]["salvage"] > 0)} · 마스터리 >0 {sum(1 for r in rows if r["cnt"]["mastery"] > 0)} · 물약 사용 >0 {sum(1 for r in rows if r["cnt"]["potUsed"] > 0)}')
    print(f'   물약 사용 중앙 {st.median(r["cnt"]["potUsed"] for r in rows)} · 장착 칸 중앙 {st.median(r["cnt"]["equip"] for r in rows)} · 분해 중앙 {st.median(r["cnt"]["salvage"] for r in rows)} · 마스터리 중앙 {st.median(r["cnt"]["mastery"] for r in rows)}')
    from collections import Counter
    cl = Counter(m for r in rows for m in r['cnt']['claim'])
    print('   받은 미션', dict(cl))
    cards = Counter(str(r['cnt'].get('card')) for r in rows)
    print('   카드', dict(cards))
    lose_reasons = Counter(x[4] for r in rows for x in r['log'] if x[0] == TARGET and x[1] == 0)
    print('   1013 진 판 사유', dict(lose_reasons))

for name in sys.argv[1:]:
    d = json.loads((OUT / f'{name}.txt').read_text(encoding='utf-8'))
    rows = d['rows']
    print(f'\n# {name} · meta {json.dumps({k: v for k, v in d["meta"].items() if k not in ("bot", "assume")}, ensure_ascii=False)}')
    print('bot:', d['meta']['bot']); print('assume:', d['meta']['assume'])
    block(rows, '전체')
    half = len(rows) // 2
    block([r for r in rows if r['seed'] <= rows[half - 1]['seed']], f'앞 절반 (시드 {rows[0]["seed"]}~{rows[half - 1]["seed"]})')
    block([r for r in rows if r['seed'] > rows[half - 1]['seed']], f'뒤 절반 (시드 {rows[half]["seed"]}~{rows[-1]["seed"]})')
    sanity(rows)
