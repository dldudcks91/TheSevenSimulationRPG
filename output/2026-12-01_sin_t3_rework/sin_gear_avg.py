# 죄종 장비 6개 평균 옵션 — Lv50 · 아이템 레벨 50 · 줄 하나 = 그 죄종 메인 줄
import csv, sys, math
from collections import defaultdict

ROOT = sys.argv[1]
KIND = sys.argv[2] if len(sys.argv) > 2 else 'physical'   # physical | magic
ILVL = int(sys.argv[3]) if len(sys.argv) > 3 else 50
HERO_LV = ILVL

def rd(name):
    with open(f'{ROOT}/src/data/{name}', encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

weapon = rd('weapon_sin_option.csv')
armor = rd('armor_sin_option.csv')
acc = rd('accessory_sin_option.csv')

# 단어 범위 — tier k: hi = 1 + (k-3)*0.2, lo = hi - 0.4 · 메인 후보 = 열린 단 위 셋 6:3:1
TIERS = [(1, 1), (2, 10), (3, 30), (4, 40), (5, 50)]
W = [6, 3, 1]
open_t = [t for t, m in TIERS if m <= ILVL] or [1]
main_t = open_t[-3:]
ws = W[:len(main_t)]
bands = [((1 + (t - 3) * 0.2) - 0.4, 1 + (t - 3) * 0.2) for t in main_t]

growth = 1.06 ** (max(1, ILVL) - 1)
units = {1: 0.57, 2: 1.03, 3: 1.94, 4: 3.64, 5: 6.83, 6: 6.83, 7: 6.83, 8: 6.83}
mid = 6.68
for n in range(2, ILVL + 1):
    mid += units[min(8, (n - 1) // 10 + 1)]

def value(row, roll):
    s = row['scale']
    if s == 'growth': return max(1, round(roll * growth))
    if s == 'band':
        per = float(row.get('per_ilvl') or 0) if row.get('per_ilvl') not in (None, '-', '') else 0
        return max(1, round(roll + ILVL * per))
    if s == 'wdmg': return max(1, round(roll * mid))
    if s == 'tenth': return max(1, round(roll * 10)) / 10
    if s == 'level': return max(1, round(roll))
    k = 1000 if s == 'fine' else 100
    return max(1 / k, round(roll * k) / k)

def expect(row):
    mx = float(row['max'])
    N = 400
    tot = 0
    for (lo, hi), w in zip(bands, ws):
        acc_ = 0
        for i in range(N):
            u = (i + 0.5) / N
            acc_ += value(row, mx * (lo + u * (hi - lo)))
        tot += w * acc_ / N
    return tot / sum(ws)

# 장갑 — 물리 = 가죽(공속) · 마법 = 가죽(캐속)
def gloves_ok(r):
    if r['sin'] == 'envy':
        return r['stat'] == 'def_ignore' if KIND == 'physical' else r['stat'].startswith('res_reduction_')
    if r['sin'] == 'pride':
        return r['stat'] == ('aspd_per_level_pct' if KIND == 'physical' else 'cast_speed_per_level_pct')
    return True

positions = []
positions.append(('weapon', [r for r in weapon if r['applies_to'] in ('all', KIND)]))
for slot in ('armor', 'helmet', 'gloves', 'boots'):
    rows = [r for r in armor if r['slot'] == slot]
    if slot == 'gloves': rows = [r for r in rows if gloves_ok(r)]
    positions.append((slot, rows))
for slot in ('ring', 'ring', 'amulet'):
    positions.append((slot, [r for r in acc if r['slot'] == slot]))

SHARE = 6 / 8
SINS = ['wrath', 'envy', 'greed', 'sloth', 'gluttony', 'lust', 'pride']

def merge(stat):
    for p in ('res_max_', 'res_reduction_'):
        if stat.startswith(p): return p.rstrip('_')
    if stat in ('fire_dmg_pct', 'cold_dmg_pct', 'lightning_dmg_pct'): return 'elem_dmg_pct'
    return stat

for sin in SINS:
    out = defaultdict(float)
    for slot, rows in positions:
        mine = [r for r in rows if r['sin'] == sin]
        if not mine: continue
        opts = defaultdict(list)
        for r in mine: opts[r['option']].append(r)
        po = 1 / len(opts)
        for o, vars_ in opts.items():
            pv = 1 / len(vars_)
            for r in vars_:
                ev = expect(r)
                if r['stat'].endswith('per_level') or r['stat'].endswith('per_level_pct'):
                    ev *= HERO_LV
                if r['scale'] == 'level':
                    out[r['stat'] + '@lv'] += SHARE * po * pv * ev
                    out[r['stat'] + '@p'] += SHARE * po * pv
                    continue
                out[merge(r['stat'])] += SHARE * po * pv * ev
    print(f'== {sin}')
    for k, v in sorted(out.items(), key=lambda kv: -kv[1]):
        print(f'  {k:28s} {v:.4f}')
print('weaponMid', round(mid, 2), 'growth', round(growth, 2), 'bands', bands, ws)
