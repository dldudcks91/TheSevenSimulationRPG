"""camp_*.txt → 장별 중앙값(시간당) · 시드 앞/뒤 절반. 사용: python analyze.py [out_dir]"""
import json, sys, statistics as S
from pathlib import Path
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'out'
runs = []
for f in sorted(OUT.glob('camp_[a-d].txt')):
    t = f.read_text(encoding='utf-8').strip()
    if t: runs += json.loads(t)['out']
med = lambda xs: S.median(xs) if xs else float('nan')
def per_hour(r, v): return v / max(r['min'], 1e-9) * 60
def table(rs, tag):
    res = {}
    for c in '12345':
        rows = [o['ch'][c] for o in rs if c in o['ch']]
        if not rows: continue
        ps = [r['heroN'] / max(r['runs'], 1) for r in rows]
        d = {
            'n': len(rows), 'min': med([r['min'] for r in rows]), 'runs': med([r['runs'] for r in rows]),
            'lvStart': med([r['lvStart'] for r in rows]), 'lvEnd': med([r['lvEnd'] for r in rows]),
            'kill_h': med([per_hour(r, r['kill']) for r in rows]), 'comm_h': med([per_hour(r, r['comm']) for r in rows]),
            'sale_h': med([per_hour(r, r['sale']) for r in rows]), 'mission_h': med([per_hour(r, r['mission']) for r in rows]),
            'kills_h': med([per_hour(r, r['kills']) for r in rows]), 'drops_h': med([per_hour(r, r['drops']) for r in rows]),
            'xp_hero_h': med([per_hour(r, r['xpSum'] / p) for r, p in zip(rows, ps)]),
            'lv_hero_h': med([per_hour(r, r['lvEnd'] - r['lvStart']) for r in rows]),
            'book_drop_h': med([per_hour(r, r['bookDrop']) for r in rows]), 'book_innate_h': med([per_hour(r, r['bookInnate']) for r in rows]),
            'book_class_h': med([per_hour(r, r['bookClass']) for r in rows]),
            'book_top1_h': med([per_hour(r, max(r['bookIds'].values()) if r['bookIds'] else 0) for r in rows]),
            'book_distinct': med([r['bookDistinct'] for r in rows]),
            'book_level': med([r['bookLevel'] for r in rows]), 'book_mission': med([r['bookMission'] for r in rows]),
            'salv_items_h': med([per_hour(r, r['salvN']) for r in rows]),
        }
        for k in ('iron_ore', 'timber', 'herb', 'dust'):
            d[f'salv_{k}_h'] = med([per_hour(r, r['matSalvage'].get(k, 0)) for r in rows])
            d[f'miss_{k}'] = med([r['matMission'].get(k, 0) for r in rows])
            d[f'comm_{k}'] = med([r['matComm'].get(k, 0) for r in rows])
        res[c] = d
    return res
seeds = sorted(o['seed'] for o in runs)
half = len(seeds) // 2
A = [o for o in runs if o['seed'] in seeds[:half]]
Bh = [o for o in runs if o['seed'] in seeds[half:]]
full, a, b = table(runs, 'all'), table(A, 'A'), table(Bh, 'B')
json.dump({'seeds': seeds, 'all': full, 'A': a, 'B': b}, open(OUT / 'camp_summary.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
keys = ['n', 'min', 'runs', 'lvStart', 'lvEnd', 'kill_h', 'comm_h', 'sale_h', 'mission_h', 'kills_h', 'drops_h', 'xp_hero_h', 'lv_hero_h',
        'book_drop_h', 'book_innate_h', 'book_class_h', 'book_top1_h', 'book_distinct', 'book_level', 'book_mission', 'salv_items_h',
        'salv_iron_ore_h', 'salv_timber_h', 'salv_herb_h', 'salv_dust_h', 'miss_iron_ore', 'miss_timber', 'miss_herb', 'comm_iron_ore', 'comm_timber']
print('seeds', seeds)
print('key | ' + ' | '.join(f'ch{c} all (A/B)' for c in full))
for k in keys:
    cells = []
    for c in full:
        f = lambda t: (f"{t[c][k]:.2f}" if isinstance(t.get(c, {}).get(k), float) and abs(t[c][k]) < 10 else f"{t.get(c, {}).get(k, float('nan')):.0f}")
        cells.append(f"{f(full)} ({f(a)}/{f(b)})")
    print(k, '|', ' | '.join(cells))
