"""out/dump50.json → 읽기 쉬운 표 (2026-12-01 예시)"""
import json, re, csv, sys
from pathlib import Path
H = Path(__file__).resolve().parent; S = H / 'snap' / 'src'
d = json.loads((H / 'out' / (sys.argv[1] if len(sys.argv) > 1 else 'dump50.json')).read_text(encoding='utf-8'))
mock = (S / 'ui' / 'mock.js').read_text(encoding='utf-8')
LAB = {m[0]: (m[1], m[2]) for m in re.findall(r"(\w+): \{ ko: '([^']*)', en: '[^']*', zh: '[^']*', fmt: '(\w+)'", mock)}
for r in csv.DictReader(open(S / 'data' / 'combat_stat.csv', encoding='utf-8')):
    LAB.setdefault(r['stat_id'], (r['stat_kr'], r['fmt']))
SK = {r['skill_id']: r['name_kr'] for r in csv.DictReader(open(S / 'data' / 'skill.csv', encoding='utf-8'))}
ADV = {r['advance_id']: r.get('name_kr', r['advance_id']) for r in csv.DictReader(open(S / 'data' / 'advance.csv', encoding='utf-8'))}
CLS = {'warrior': '전사', 'knight': '기사', 'archer': '궁수', 'mage': '마법사', 'priest': '사제'}
SIN = {'wrath': '분노', 'envy': '시기', 'greed': '탐욕', 'sloth': '나태', 'gluttony': '폭식', 'lust': '색욕', 'pride': '오만'}
SLOT = {'weapon': '무기', 'helmet': '투구', 'armor': '갑옷', 'gloves': '장갑', 'boots': '신발', 'amulet': '목걸이', 'ring': '반지'}
RAR = {'normal': '일반', 'magic': '매직', 'rare': '레어'}
def val(stat, v):
    lab, f = LAB.get(stat, (stat, 'n'))
    if f in ('pct', 'p') or (isinstance(v, float) and abs(v) < 3 and f != 'n'):
        return f'{lab} {v*100:+.0f}%' if abs(v) >= 0.01 else f'{lab} {v*100:+.1f}%'
    return f'{lab} +{v:g}' if isinstance(v, (int, float)) else f'{lab} {v}'
k = d['kit']
print(f"## Lv{d['lv']} 차림 — 희귀도 일반/매직/레어 {k['rarityWeights']} · 강화 +{k['up']} · 스킬 업그레이드 {k['skillUp']} · 물약 {k['potion']} ×{k['potionSlots']}\n")
for t in d['teams']:
    print(f"### 팀 {t['comp']}\n")
    for h in t['heroes']:
        own = sum(h['sin'] in (g.get('sins') or []) for g in h['gear'])
        c = h['combat']
        print(f"**{CLS[h['cls']]} ({ADV.get(h['adv'], h['adv'])}) · {SIN[h['sin']]} · {'전열' if h['rank']==0 else '후열'}** — 스킬 {SK.get(h['innate'])} · {SK.get(h['book'])} · {SK.get(h['advSkill'])} · 자기 죄종 장비 {own}/8")
        print(f"HP {c['hp_max']:.0f} · 방어 {c['defense']:.0f} · 저항 화 {c['res_fire']*100:.0f}% 냉 {c['res_cold']*100:.0f}% 전 {c['res_lightning']*100:.0f}% · 치명 {c['crit_rate']*100:.0f}% · 피해 감소 {c['damage_reduction']*100:.0f}%\n")
        print('| 부위 | 아이템 | 옵션 |\n|---|---|---|')
        for g in h['gear']:
            opts = [val(a['stat'], a['v']) for a in ([g['implicit']] if g.get('implicit') else []) + g['affixes']]
            up = f" +{g['up']}" if g.get('up') else ''
            sins = '·'.join(SIN[s] for s in g.get('sins') or [])
            print(f"| {SLOT[g['slot']]} | {RAR[g['rarity']]}{up} {g['name']['ko']} ({sins}) | {' · '.join(opts)} |")
        print()
