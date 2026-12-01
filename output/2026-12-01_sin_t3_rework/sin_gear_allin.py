# 한 옵션을 장비로 모두 챙겼을 때 — 아이템 레벨 50 · 칸마다 그 stat 을 가진 가장 센 행 · 평균(단어 6:3:1) ~ 최고(맨 위 단 위끝)
import csv, sys
ROOT = sys.argv[1]
ILVL = 50
def rd(n):
    with open(f'{ROOT}/src/data/{n}', encoding='utf-8-sig') as f: return list(csv.DictReader(f))
W, A, C = rd('weapon_sin_option.csv'), rd('armor_sin_option.csv'), rd('accessory_sin_option.csv')
for r in W: r['slot'] = 'weapon'
bands = [(0.6, 1.0), (0.8, 1.2), (1.0, 1.4)]; ws = [6, 3, 1]; TOP = 1.4
growth = 1.06 ** (ILVL - 1)
mid = 6.68
units = {1: .57, 2: 1.03, 3: 1.94, 4: 3.64, 5: 6.83}
for n in range(2, ILVL + 1): mid += units[min(5, (n - 1) // 10 + 1)]
def val(r, roll):
    s = r['scale']
    if s == 'growth': return max(1, round(roll * growth))
    if s == 'band':
        p = r.get('per_ilvl'); p = float(p) if p not in (None, '', '-') else 0
        return max(1, round(roll + ILVL * p))
    if s == 'wdmg': return max(1, round(roll * mid))
    if s == 'tenth': return max(1, round(roll * 10)) / 10
    k = 1000 if s == 'fine' else 100
    return max(1 / k, round(roll * k) / k)
def avg(r):
    mx = float(r['max']); t = 0
    for (lo, hi), w in zip(bands, ws):
        t += w * sum(val(r, mx * (lo + (i + .5) / 400 * (hi - lo))) for i in range(400)) / 400
    return t / 10
def top(r): return val(r, float(r['max']) * TOP)
POS = ['weapon', 'armor', 'helmet', 'gloves', 'boots', 'ring', 'ring', 'amulet']
ALL = W + A + C
def allin(stats, kind='physical', per_level=False):
    sa = st = 0; used = []
    for p in POS:
        rows = [r for r in ALL if r['slot'] == p and r['stat'] in stats and (p != 'weapon' or r['applies_to'] in ('all', kind))]
        if not rows: continue
        b = max(rows, key=avg)
        a, t = avg(b), top(b)
        if per_level: a, t = a * ILVL, t * ILVL
        sa += a; st += t; used.append(f"{p}:{b['sin']}")
    return sa, st, used
Q = [
 ('fhr', ['fhr']), ('crit_rate', ['crit_rate']), ('crit_damage', ['crit_damage']),
 ('def_ignore', ['def_ignore']), ('res_reduction(magic)', None), ('res_all', ['res_all']), ('stagger', ['stagger_dur_pct']),
 ('magic_find', ['magic_find']), ('gold_find', ['gold_find']),
 ('buff_dur(phys)', ['buff_dur_pct']), ('cdr', ['cooldown_reduction']),
 ('dr_flat', ['dr_flat']), ('hp_regen', ['hp_regen']), ('hp_recovery', ['hp_recovery_pct']), ('life_steal', ['life_steal']),
 ('weapon_atk_pct', ['weapon_atk_pct']),
 ('vs_elite_dr', ['vs_elite_dr']),
]
for name, stats in Q:
    if stats is None:
        rs = ['res_reduction', 'res_reduction_fire']
        a, t, u = allin(rs, 'magic'); print(f'{name:22s} {a:.4f} ~ {t:.4f} {u}'); continue
    a, t, u = allin(stats); print(f'{name:22s} {a:.4f} ~ {t:.4f} {u}')
a, t, u = allin(['buff_dur_pct'], 'magic'); print(f'buff_dur(magic)        {a:.4f} ~ {t:.4f} {u}')
# 오만 레벨당
for s in ['hp_per_level', 'def_per_level', 'dmg_max_per_level', 'dmg_min_per_level', 'aspd_per_level_pct', 'res_all_per_level']:
    a, t, u = allin([s], per_level=True); print(f'{s:22s} {a:.4f} ~ {t:.4f} {u}')
for s in ['dmg_max_flat', 'dmg_min_flat']:
    a, t, u = allin([s]); print(f'{s:22s} {a:.4f} ~ {t:.4f} {u}')
# 특성 — 잘린 정규분포 가운데 = 범위 가운데
print('gauntlet DR trait', 0.075, '~', 0.10, ' greaves dr_flat', round(1.0 * growth), '~', round(1.25 * growth))
# 발동 줄
for r in ALL:
    if r['stat'].startswith('proc_'): print('proc', r['slot'], r['sin'], r['stat'], r['scale'], r['min'], r['max'], 'avg', round(avg(r), 4), 'top', top(r))
