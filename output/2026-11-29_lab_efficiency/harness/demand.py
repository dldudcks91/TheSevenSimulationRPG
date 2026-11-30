"""수요 쪽 — CSV 만 읽어 합을 낸다 (연구소 효율 측정 2026-11-29). 사용: python demand.py <repo>"""
import csv, sys, math, json
from pathlib import Path
R = Path(sys.argv[1]) / 'src' / 'data'
B = {r['key']: r['value'] for r in csv.DictReader(open(R / 'balance.csv', encoding='utf-8'))}
f = lambda k: float(B[k])
out = {}
# 스킬 업그레이드 사다리
lad = [int(B[f'skillbook_upgrade_books_{n}']) for n in range(1, int(B['skillbook_upgrade_max']) + 1)]
cum = [sum(lad[:i]) for i in range(1, len(lad) + 1)]
out['skill_ladder'] = {'per_step': lad, 'cum_to_lv': {f'Lv{i+2}': c for i, c in enumerate(cum)}}
# 레벨 경험치
lx = {int(r['level']): int(r['xp_need']) for r in csv.DictReader(open(R / 'level_xp.csv', encoding='utf-8'))}
cx = lambda a, b: sum(lx[l] for l in range(a, b))
out['xp_cum'] = {f'1->{b}': cx(1, b) for b in (10, 20, 25, 28, 30, 40, 45, 50)}
out['xp_need'] = {l: lx[l] for l in (5, 10, 15, 20, 25, 28, 30, 35, 40, 45, 49)}
# 건물 비용
rows = list(csv.DictReader(open(R / 'building_rank.csv', encoding='utf-8')))
def parse(c):
    d = {}
    if c and c != '-':
        for p in c.split('|'):
            k, v = p.split(':'); d[k] = d.get(k, 0) + int(v)
    return d
bt = {}
for r in rows:
    for k, v in parse(r['cost']).items():
        bt.setdefault(r['require'], {}).setdefault(k, 0)
        bt[r['require']][k] += v
tot = {}
for r in rows:
    for k, v in parse(r['cost']).items(): tot[k] = tot.get(k, 0) + v
out['building_total'] = tot
# 장(문턱)별 — stage:1051 = 1장 끝 · chapter:N = N장
def gate_ch(req):
    if req.startswith('stage:'): return int(req.split(':')[1][0]) + 1   # 1051 깨면 2장에 쓴다
    if req.startswith('chapter:'):
        p = req.split(':'); return f"{p[1]}{'N' if len(p) > 2 else ''}"
    if req.startswith('hero:'): return 1
    return 1
bych = {}
for r in rows:
    ch = gate_ch(r['require'])
    for k, v in parse(r['cost']).items():
        bych.setdefault(str(ch), {}).setdefault(k, 0); bych[str(ch)][k] += v
out['building_by_chapter'] = dict(sorted(bych.items()))
# 연구소 지점 연구 비용 — 레벨 lv→lv+1 = cost_gold × growth^lv (+ 약초 = 3 × cost_mat_hours × growth^lv) · 장(랭크)별
mats = {r['post']: float(r['yield_per_hour']) for r in csv.DictReader(open(R / 'lab_material.csv', encoding='utf-8'))}
herb_y = mats['gather']
ln = list(csv.DictReader(open(R / 'lab_node.csv', encoding='utf-8')))
lab = {}
for r in ln:
    g, gr, mh = float(r['cost_gold']), float(r['cost_growth']), float(r['cost_mat_hours'])
    for lv in range(int(r['max_lv'])):
        rank = max(int(r['unlock_rank']), lv + 1)
        gold = math.ceil(g * gr ** lv - 1e-9)
        herb = math.ceil(herb_y * mh * gr ** lv - 1e-9) if mh > 0 else 0
        mins = float(r['research_min']) * float(r['research_growth']) ** lv
        e = lab.setdefault(r['line'], {}).setdefault(rank, {'gold': 0, 'herb': 0, 'min': 0})
        e['gold'] += gold; e['herb'] += herb; e['min'] += mins
out['lab_research_by_line_rank'] = lab
labtot = {}
for line, d in lab.items():
    for rank, e in d.items():
        t = labtot.setdefault(rank, {'gold': 0, 'herb': 0, 'min': 0})
        for k in t: t[k] += e[k]
out['lab_research_by_rank'] = dict(sorted(labtot.items()))
# 강화 한 번의 재료 · 골드 — 아이템 레벨 구간 · 단계
band = int(f('equip_upgrade_mat_ilvl_band'))
up = {}
for ilvl in (5, 15, 25, 35, 45):
    bands = 1 + (ilvl - 1) // band
    for u in range(0, 9):
        mat = (f('equip_upgrade_mat_base') + f('equip_upgrade_mat_step') * u) * bands
        dust = (f('equip_upgrade_dust_base') + f('equip_upgrade_dust_step') * u) * bands
        gold = math.ceil(f('equip_upgrade_gold_base') * f('equip_upgrade_gold_growth') ** u * f('equip_upgrade_gold_ilvl_growth') ** (ilvl - 1))
        up.setdefault(ilvl, []).append({'up': u, 'mat': mat, 'dust': dust, 'gold': gold})
out['upgrade_cost'] = up
# 손 담금질 판돈 = 부위 재료 개수(그 강화) · 단계 = 아이템 레벨 구간 + 등급 가산 → 최하급 환산 5^(단계−1) + 합성 골드
syn = {r['material_id']: (r['from_id'], int(r['need']) if r['need'] not in ('-', '') else 0, int(r['gold']) if r['gold'] not in ('-', '') else 0)
       for r in csv.DictReader(open(R / 'material_synth.csv', encoding='utf-8'))}
def lowest_equiv(tier):   # 단계 tier 한 개 = 최하급 몇 개 + 합성 골드
    n, g = 1, 0
    for t in range(tier, 1, -1):
        g += n * syn[f'timber_{t}'][2]; n *= syn[f'timber_{t}'][1]
    return n, g
ta = {}
for r in csv.DictReader(open(R / 'temper_action.csv', encoding='utf-8')):
    ta.setdefault(r['action'], {})[int(r['tier'])] = float(r['value'])
out['temper_values'] = ta
tem = {}
for ilvl in (5, 15, 25, 35, 45):
    bands = 1 + (ilvl - 1) // band
    for rar in ('magic', 'rare', 'epic', 'legendary'):
        tier = max(1, bands + int(f(f'equip_temper_tier_{rar}')))
        tier = min(tier, 5)
        for u in (0, 3, 6):
            need = (f('equip_upgrade_mat_base') + f('equip_upgrade_mat_step') * u) * bands
            n, g = lowest_equiv(tier)
            tem.setdefault(f'ilvl{ilvl}', {}).setdefault(rar, []).append({'up': u, 'tier': tier, 'need': need, 'lowest_equiv': need * n, 'synth_gold': need * g})
out['manual_temper'] = tem
print(json.dumps(out, ensure_ascii=False, indent=1))
