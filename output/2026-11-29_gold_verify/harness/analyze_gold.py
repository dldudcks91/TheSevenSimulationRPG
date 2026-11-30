import re, json, html, os, sys, statistics as S
T = os.environ.get('TEMP') or os.environ.get('TMP')
out = []
for k in sys.argv[1:] or ['a', 'b']:
    s = open(os.path.join(T, f'dom_gold_{k}.html'), encoding='utf-8').read()
    d = json.loads(html.unescape(re.search(r'<pre id="sim">(.*?)</pre>', s, re.S).group(1)))
    out += d['out']
MISSION = {1: 10500, 2: 1000, 3: 1800, 4: 1000, 5: 1500}   # main_mission.csv 장 합
BUILD = {1: 6600, 2: 27000, 3: 54000, 4: 84000, 5: 96000}
LAB = {1: 2500, 2: 7500, 3: 18400, 4: 42097, 5: 28350}
med = lambda xs: S.median(xs) if xs else 0
print('seeds', len(out), 'finished normal', sum(1 for o in out if o['ch'].get('5', {}).get('endMin')), 'total min median', round(med([o['t'] for o in out])))
print('ch | min | kill | sale | comm(n) | mission | kill/h | sale/h | comm/h | ilvl | drops/h | lvEnd')
cum = {'kill': 0, 'sale': 0, 'comm': 0, 'mission': 0, 'build': 0, 'lab': 0}
for c in range(1, 6):
    rows = [o['ch'][str(c)] for o in out if str(c) in o['ch']]
    m = med([r['min'] for r in rows]); kl = med([r['kill'] for r in rows]); sl = med([r['sale'] for r in rows]); cm = med([r['comm'] for r in rows])
    cn = med([r['commN'] for r in rows])
    rate = lambda key: med([r[key] / max(r['min'], 1e-9) * 60 for r in rows])
    il = med([r['ilvlSum'] / max(r['drops'], 1) for r in rows]); dh = rate('drops')
    lv = med([r['lvEnd'] for r in rows if r['lvEnd'] is not None])
    print(f"{c} | {m:.0f} | {kl:.0f} | {sl:.0f} | {cm:.0f}({cn:.0f}) | {MISSION[c]} | {rate('kill'):.0f} | {rate('sale'):.0f} | {rate('comm'):.0f} | {il:.1f} | {dh:.1f} | {lv:.1f}")
    for key, v in (('kill', kl), ('sale', sl), ('comm', cm), ('mission', MISSION[c]), ('build', BUILD[c]), ('lab', LAB[c])):
        cum[key] += v
    inc_nosale = cum['kill'] + cum['comm'] + cum['mission']
    print(f"   누적 수입(판매 뺌) {inc_nosale:.0f} · 판매 넣음 {inc_nosale + cum['sale']:.0f} · 누적 건물 {cum['build']} · 건물+연구 {cum['build'] + cum['lab']:.0f}")
