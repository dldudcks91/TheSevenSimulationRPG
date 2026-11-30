"""카드 예비 측정 분석 — card_<tier>_<lo>.txt 를 모아 카드 × 진형 Δ 승률 · 진형 기준 승률. 사용: python analyze_cards.py"""
import json
from pathlib import Path
from collections import defaultdict
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'out'
res = {}
for tier in ['gold', 'champion']:
    rows = []
    for p in sorted(OUT.glob(f'card_{tier}_*.txt')):
        d = json.loads(p.read_text(encoding='utf-8'))
        rows += d['rows']
    if not rows:
        continue
    base = {(ci, f): w for ci, comp, f, card, w in rows if card == ''}
    delta = defaultdict(list)          # (card, front) → Δ
    zero = defaultdict(int); tot = defaultdict(int)
    for ci, comp, f, card, w in rows:
        if card == '':
            continue
        dlt = w - base[(ci, f)]
        delta[(card, f)].append(dlt)
        tot[(card, f)] += 1
        if abs(dlt) < 1e-9:
            zero[(card, f)] += 1
    cards = sorted({c for c, _ in delta}, key=lambda c: [r[3] for r in rows].index(c))
    mat = {c: {f: round(float(np.mean(delta[(c, f)])), 4) for f in [3, 2, 1, 0]} for c in cards}
    same = {c: {f: round(zero[(c, f)] / tot[(c, f)], 3) for f in [3, 2, 1, 0]} for c in cards}
    # 진형 기준(카드 없음) — 조합 평균 · 앞줄 직업 수로 나눠
    FRONT = {'warrior', 'knight'}
    fb = defaultdict(list); fbg = defaultdict(list)
    for (ci, f), w in base.items():
        comp = next(r[1] for r in rows if r[0] == ci)
        nfc = sum(1 for c in comp.split('+') if c in FRONT)
        fb[f].append(w); fbg[(nfc, f)].append(w)
    res[tier] = {'n': len(rows), 'cards': cards, 'delta': mat, 'sameAsBase': same,
                 'formBase': {f: round(float(np.mean(v)), 3) for f, v in sorted(fb.items())},
                 'formBaseByFrontClasses': {f'{k[0]}|{k[1]}': round(float(np.mean(v)), 3) for k, v in sorted(fbg.items())}}
(OUT / 'cards_summary.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
for t, r in res.items():
    print(t, r['n'], 'formBase', r['formBase'])
    print(' byFrontClasses', r['formBaseByFrontClasses'])
    for c in r['cards']:
        print(f"  {c:18s}", ' '.join(f"{r['delta'][c][f]:+.3f}({r['sameAsBase'][c][f]:.2f})" for f in [3, 2, 1, 0]))
